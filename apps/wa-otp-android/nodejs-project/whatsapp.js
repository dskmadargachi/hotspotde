'use strict';
/**
 * Baileys manager for the Android app — ported from
 * apps/wa-baileys-otp/src/whatsapp.ts (same reconnect/backoff, watchdog,
 * LID-preferred send, pairing-code flow), minus terminal QR rendering.
 * Status changes are reported via the onStatus callback so main.js can
 * write status.json for the Kotlin UI. OTPs/full numbers never logged.
 */
const fs = require('fs');
const makeWASocket = require('@whiskeysockets/baileys').default;
const {
  DisconnectReason,
  fetchLatestBaileysVersion,
  isJidBroadcast,
  isJidNewsletter,
  useMultiFileAuthState,
} = require('@whiskeysockets/baileys');

function maskPhone(digits) {
  const d = String(digits || '').replace(/\D/g, '');
  return d.length >= 4 ? `${d.slice(0, 2)}******${d.slice(-4)}` : '****';
}

/** 10-digit Indian mobile (optionally 91/0-prefixed) -> JID, else null. */
function normalizeIndianPhoneToJid(input) {
  let digits = String(input || '').replace(/\D/g, '');
  if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  if (digits.length === 10) digits = `91${digits}`;
  if (!/^91[6-9]\d{9}$/.test(digits)) return null;
  return `${digits}@s.whatsapp.net`;
}

class WhatsAppNotConnectedError extends Error {}
class NotOnWhatsAppError extends Error {}

const MAX_RECONNECT_DELAY_MS = 60000;
const BASE_RECONNECT_DELAY_MS = 1000;

class WhatsAppManager {
  constructor({ authDir, pairPhone, logger, onStatus }) {
    this.authDir = authDir;
    this.pairPhone = String(pairPhone || '').replace(/\D/g, '');
    this.logger = logger;
    this.onStatus = onStatus || (() => {});
    this.sock = null;
    this.state = 'disconnected';
    this.pairingCode = null;
    this.reconnectAttempts = 0;
    this.reconnectTimer = null;
    this.watchdogTimer = null;
    this.heartbeatTimer = null;
    this.stopping = false;
    this.pairingRequested = false;
  }

  get connected() { return this.state === 'open' && this.sock !== null; }
  get status() { return this.state; }

  emitStatus(extra = {}) {
    this.onStatus({ whatsappState: this.state, pairingCode: this.pairingCode, ...extra });
  }

  async start() {
    this.stopping = false;
    await this.connect();
  }

  async connect() {
    if (this.stopping) return;
    this.state = 'connecting';
    this.emitStatus();
    fs.mkdirSync(this.authDir, { recursive: true, mode: 0o700 });
    const { state, saveCreds } = await useMultiFileAuthState(this.authDir);

    let version;
    try {
      version = (await fetchLatestBaileysVersion()).version;
    } catch (err) {
      this.logger.warn({ err }, 'Could not fetch latest Baileys version; using bundled default');
    }

    const sock = makeWASocket({
      ...(version ? { version } : {}),
      auth: state,
      logger: this.logger.child({ component: 'baileys' }, { level: 'warn' }),
      printQRInTerminal: false,
      browser: ['Hotspot De OTP', 'Chrome', '1.0.0'],
      markOnlineOnConnect: false,
      keepAliveIntervalMs: 10000,
      connectTimeoutMs: 30000,
      retryRequestDelayMs: 500,
      maxMsgRetryCount: 3,
      syncFullHistory: false,
      shouldIgnoreJid: (jid) =>
        Boolean(isJidBroadcast(jid) || isJidNewsletter(jid) || jid === 'status@broadcast'),
      getMessage: async () => undefined,
    });
    this.sock = sock;

    if (this.watchdogTimer) clearTimeout(this.watchdogTimer);
    this.watchdogTimer = setTimeout(() => {
      if (!this.stopping && this.state === 'connecting' && this.sock === sock) {
        this.logger.warn('WhatsApp stuck connecting for 90s; forcing reconnect');
        try { sock.end(undefined); } catch { /* ignore */ }
        if (this.sock === sock) this.sock = null;
        this.scheduleReconnect();
      }
    }, 90000);

    sock.ev.on('creds.update', () => {
      Promise.resolve(saveCreds()).catch((err) =>
        this.logger.warn({ err }, 'Failed to persist WhatsApp credentials'));
    });
    // OTP sender only: swallow inbound events/decrypt errors.
    sock.ev.on('messages.upsert', () => {});
    sock.ev.on('connection.update', (update) => {
      try {
        this.handleConnectionUpdate(sock, state, update);
      } catch (err) {
        this.logger.error({ err }, 'Error handling WhatsApp connection update (ignored)');
      }
    });
  }

  handleConnectionUpdate(sock, state, update) {
    const { connection, lastDisconnect, qr } = update;
    if (qr && this.pairPhone && !state.creds.registered && !this.pairingRequested) {
      this.pairingRequested = true;
      sock.requestPairingCode(this.pairPhone)
        .then((code) => {
          this.pairingCode = code.match(/.{1,4}/g)?.join('-') ?? code;
          this.logger.info('WhatsApp pairing code ready (shown in app UI)');
          this.emitStatus();
        })
        .catch((err) => this.logger.warn({ err }, 'Could not request pairing code'));
    }
    if (connection === 'open') {
      this.state = 'open';
      this.pairingCode = null;
      this.reconnectAttempts = 0;
      if (this.watchdogTimer) { clearTimeout(this.watchdogTimer); this.watchdogTimer = null; }
      this.logger.info('WhatsApp connected and ready to send OTPs');
      this.emitStatus();
      if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = setInterval(() => {
        if (this.state === 'open' && this.sock === sock) {
          sock.sendPresenceUpdate('available').catch((err) =>
            this.logger.warn({ err }, 'WhatsApp heartbeat failed'));
        }
      }, 30000);
    }
    if (connection === 'close') {
      this.state = 'disconnected';
      if (this.heartbeatTimer) { clearInterval(this.heartbeatTimer); this.heartbeatTimer = null; }
      if (this.sock === sock) this.sock = null;
      const statusCode = lastDisconnect?.error?.output?.statusCode;
      this.emitStatus();
      if (this.stopping) return;
      if (statusCode === DisconnectReason.loggedOut) {
        this.state = 'logged_out';
        this.pairingRequested = false;
        this.logger.error('WhatsApp session logged out; use Reset link in the app and re-pair');
        this.emitStatus();
        return;
      }
      this.logger.warn({ statusCode }, 'WhatsApp connection closed');
      if (statusCode === DisconnectReason.restartRequired) this.reconnectAttempts = 0;
      this.scheduleReconnect();
    }
  }

  scheduleReconnect() {
    this.reconnectAttempts += 1;
    const exponential = Math.min(
      MAX_RECONNECT_DELAY_MS,
      BASE_RECONNECT_DELAY_MS * 2 ** (this.reconnectAttempts - 1),
    );
    const delayMs = exponential + Math.floor(Math.random() * 1000);
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.connect().catch((err) => {
        this.logger.error({ err }, 'WhatsApp reconnect attempt failed');
        if (!this.stopping) this.scheduleReconnect();
      });
    }, delayMs);
  }

  /** Send text to a JID. Never logs body (OTP) or full number. */
  async sendText(jid, text) {
    if (!this.connected || !this.sock) throw new WhatsAppNotConnectedError('not connected');
    const masked = maskPhone(jid.split('@')[0]);
    const results = await this.sock.onWhatsApp(jid);
    const result = results && results[0];
    if (!result || !result.exists) {
      this.logger.warn({ phone: masked }, 'Recipient is not on WhatsApp; OTP not sent');
      throw new NotOnWhatsAppError('not on whatsapp');
    }
    // Prefer LID/canonical JID (raw phone JID can bad-request in assertSessions).
    const target = result.lid ?? result.jid ?? jid;
    const sent = await this.sock.sendMessage(target, { text });
    const messageId = (sent && sent.key && sent.key.id) || null;
    this.logger.info({ phone: masked, messageId }, 'WhatsApp OTP message sent');
    return messageId;
  }
}

module.exports = {
  WhatsAppManager,
  WhatsAppNotConnectedError,
  NotOnWhatsAppError,
  normalizeIndianPhoneToJid,
  maskPhone,
};
