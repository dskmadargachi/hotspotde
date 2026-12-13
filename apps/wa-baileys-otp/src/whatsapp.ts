import fs from 'node:fs';
import makeWASocket, {
  DisconnectReason,
  fetchLatestBaileysVersion,
  isJidBroadcast,
  isJidNewsletter,
  useMultiFileAuthState,
  type WASocket,
} from '@whiskeysockets/baileys';
import type { Logger } from 'pino';
import qrcode from 'qrcode-terminal';
import { maskPhone } from './logger';

export type WhatsAppState = 'disconnected' | 'connecting' | 'open' | 'logged_out';

export class WhatsAppNotConnectedError extends Error {
  constructor() {
    super('WhatsApp is not connected');
    this.name = 'WhatsAppNotConnectedError';
  }
}

export class NotOnWhatsAppError extends Error {
  constructor() {
    super('Phone number is not registered on WhatsApp');
    this.name = 'NotOnWhatsAppError';
  }
}

const MAX_RECONNECT_DELAY_MS = 60_000;
const BASE_RECONNECT_DELAY_MS = 1_000;

/**
 * Owns the single Baileys socket for the dedicated Hotspot De number.
 *
 * - Persists the session with useMultiFileAuthState(AUTH_DIR), so the QR
 *   code is scanned once and restarts reconnect silently.
 * - Prints a QR code in the terminal whenever WhatsApp asks to pair.
 * - Auto-reconnects with exponential backoff + jitter on disconnect,
 *   except after an explicit logout (DisconnectReason.loggedOut), which
 *   needs a human to clear AUTH_DIR and re-pair.
 */
export class WhatsAppManager {
  private sock: WASocket | null = null;
  private state: WhatsAppState = 'disconnected';
  private reconnectAttempts = 0;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private watchdogTimer: NodeJS.Timeout | null = null;
  private heartbeatTimer: NodeJS.Timeout | null = null;
  private stopping = false;
  private pairingRequested = false;

  constructor(
    private readonly authDir: string,
    private readonly logger: Logger,
  ) {}

  get connected(): boolean {
    return this.state === 'open' && this.sock !== null;
  }

  get status(): WhatsAppState {
    return this.state;
  }

  async start(): Promise<void> {
    this.stopping = false;
    await this.connect();
  }

  async stop(): Promise<void> {
    this.stopping = true;
    for (const t of [this.reconnectTimer, this.watchdogTimer, this.heartbeatTimer]) {
      if (t) clearTimeout(t);
    }
    this.reconnectTimer = this.watchdogTimer = this.heartbeatTimer = null;
    if (this.sock) {
      try {
        // end() closes the WebSocket without logging out, so the saved
        // session in AUTH_DIR stays valid for the next start.
        this.sock.end(undefined);
      } catch (err) {
        this.logger.warn({ err }, 'Error while closing WhatsApp socket');
      }
      this.sock = null;
    }
    this.state = 'disconnected';
  }

  private async connect(): Promise<void> {
    if (this.stopping) return;
    this.state = 'connecting';

    // useMultiFileAuthState creates files but not necessarily the folder
    // on every version; make sure it exists with private permissions.
    fs.mkdirSync(this.authDir, { recursive: true, mode: 0o700 });

    const { state, saveCreds } = await useMultiFileAuthState(this.authDir);

    let version: [number, number, number] | undefined;
    try {
      const latest = await fetchLatestBaileysVersion();
      version = latest.version;
      this.logger.info({ waVersion: version.join('.') }, 'Using WhatsApp Web version');
    } catch (err) {
      this.logger.warn({ err }, 'Could not fetch latest Baileys version; using bundled default');
    }

    const sock = makeWASocket({
      ...(version ? { version } : {}),
      auth: state,
      // Baileys is chatty and can echo message content; keep it quiet.
      logger: this.logger.child({ component: 'baileys' }, { level: 'warn' }) as never,
      printQRInTerminal: false, // we render the QR ourselves below
      browser: ['Hotspot De OTP', 'Chrome', '1.0.0'],
      markOnlineOnConnect: false,
      // Keep the WebSocket warm on flaky mobile networks / Termux doze:
      keepAliveIntervalMs: 10_000,
      connectTimeoutMs: 30_000,
      retryRequestDelayMs: 500,
      maxMsgRetryCount: 3,
      syncFullHistory: false,
      // OTP sender only: ignore status/broadcast/newsletter traffic, whose
      // decrypt/retry handling is a common source of Boom 'bad-request'
      // crashes inside Baileys.
      shouldIgnoreJid: (jid) =>
        Boolean(isJidBroadcast(jid) || isJidNewsletter(jid) || jid === 'status@broadcast'),
      // We don't store sent messages; returning undefined makes Baileys
      // skip retry-resend instead of failing in assertSessions.
      getMessage: async () => undefined,
    });
    this.sock = sock;
    // Watchdog: if we sit in 'connecting' too long (half-open socket after
    // network switch/doze), tear down and reconnect instead of wedging.
    if (this.watchdogTimer) clearTimeout(this.watchdogTimer);
    this.watchdogTimer = setTimeout(() => {
      if (!this.stopping && this.state === 'connecting' && this.sock === sock) {
        this.logger.warn('WhatsApp stuck connecting for 90s; forcing reconnect');
        try { sock.end(undefined); } catch { /* ignore */ }
        if (this.sock === sock) this.sock = null;
        this.scheduleReconnect();
      }
    }, 90_000);

    sock.ev.on('creds.update', () => {
      Promise.resolve(saveCreds()).catch((err) =>
        this.logger.warn({ err }, 'Failed to persist WhatsApp credentials'),
      );
    });

    // Incoming messages are irrelevant for an OTP sender; swallow events
    // (and any decrypt errors surfaced through them) so they can't crash us.
    sock.ev.on('messages.upsert', () => {});

    sock.ev.on('connection.update', (update) => {
      try {
        this.handleConnectionUpdate(sock, state, update);
      } catch (err) {
        this.logger.error({ err }, 'Error handling WhatsApp connection update (ignored)');
      }
    });
  }

  private handleConnectionUpdate(
    sock: WASocket,
    state: Awaited<ReturnType<typeof useMultiFileAuthState>>['state'],
    update: Partial<import('@whiskeysockets/baileys').ConnectionState>,
  ): void {
    {
      const { connection, lastDisconnect, qr } = update;

      if (qr) {
        // Pairing-code alternative to QR (QR rotates fast on a phone terminal):
        // set WA_PHONE=91XXXXXXXXXX; code is requested once, on first QR.
        const pairPhone = (process.env.WA_PHONE ?? '').replace(/\D/g, '');
        if (pairPhone && !state.creds.registered && !this.pairingRequested) {
          this.pairingRequested = true;
          sock
            .requestPairingCode(pairPhone)
            .then((code) => {
              const pretty = code.match(/.{1,4}/g)?.join('-') ?? code;
              this.logger.info(
                `WhatsApp pairing code: ${pretty} — enter it NOW in WhatsApp > Settings > ` +
                  'Linked devices > Link with phone number instead',
              );
            })
            .catch((err) => this.logger.warn({ err }, 'Could not request pairing code; use QR'));
        }
        this.logger.info(
          'WhatsApp pairing QR received — scan it with the dedicated Hotspot De number: ' +
            'WhatsApp > Settings > Linked devices > Link a device',
        );
        qrcode.generate(qr, { small: true });
      }

      if (connection === 'open') {
        this.state = 'open';
        this.reconnectAttempts = 0;
        if (this.watchdogTimer) { clearTimeout(this.watchdogTimer); this.watchdogTimer = null; }
        this.logger.info('WhatsApp connected and ready to send OTPs');
        // Heartbeat: a light presence ping every 30s keeps NAT/doze from
        // silently killing the socket; failures surface via close event.
        if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
        this.heartbeatTimer = setInterval(() => {
          if (this.state === 'open' && this.sock === sock) {
            sock.sendPresenceUpdate('available').catch((err) =>
              this.logger.warn({ err }, 'WhatsApp heartbeat failed'));
          }
        }, 30_000);
      }

      if (connection === 'close') {
        this.state = 'disconnected';
        if (this.heartbeatTimer) { clearInterval(this.heartbeatTimer); this.heartbeatTimer = null; }
        if (this.sock === sock) this.sock = null;

        const statusCode = (
          lastDisconnect?.error as { output?: { statusCode?: number } } | undefined
        )?.output?.statusCode;

        if (this.stopping) return;

        if (statusCode === DisconnectReason.loggedOut) {
          this.state = 'logged_out';
          this.logger.error(
            'WhatsApp session was logged out. Stop the service, delete the contents of ' +
              'AUTH_DIR, restart, and scan the new QR code with the dedicated number.',
          );
          return;
        }

        // restartRequired (515) / connectionReplaced etc: reconnect now.
        // Transient drops (408/428/500...): exponential backoff.
        const reason = statusCode !== undefined
          ? (DisconnectReason[statusCode] ?? String(statusCode)) : 'unknown';
        this.logger.warn({ statusCode, reason }, 'WhatsApp connection closed');
        if (statusCode === DisconnectReason.restartRequired) {
          this.reconnectAttempts = 0;
        }
        this.scheduleReconnect(statusCode);
      }
    }
  }

  private scheduleReconnect(statusCode?: number): void {
    this.reconnectAttempts += 1;
    const exponential = Math.min(
      MAX_RECONNECT_DELAY_MS,
      BASE_RECONNECT_DELAY_MS * 2 ** (this.reconnectAttempts - 1),
    );
    const delayMs = exponential + Math.floor(Math.random() * 1_000);
    this.logger.warn(
      { statusCode, attempt: this.reconnectAttempts, delayMs },
      'WhatsApp disconnected; scheduling reconnect',
    );
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.connect().catch((err) => {
        this.logger.error({ err }, 'WhatsApp reconnect attempt failed');
        if (!this.stopping) this.scheduleReconnect();
      });
    }, delayMs);
    // Deliberately ref'd: a pending reconnect must not be dropped.
  }

  /**
   * Send a text message to a JID (91XXXXXXXXXX@s.whatsapp.net).
   * Throws WhatsAppNotConnectedError / NotOnWhatsAppError for the
   * HTTP layer to map to 503 / 422. Never logs the message body
   * (it contains the OTP) or the full phone number.
   */
  async sendText(jid: string, text: string): Promise<string | null> {
    if (!this.connected || !this.sock) {
      throw new WhatsAppNotConnectedError();
    }
    const masked = maskPhone(jid.split('@')[0] ?? '');

    const results = await this.sock.onWhatsApp(jid);
    const result = results?.[0] as
      | { exists?: boolean; jid?: string; lid?: string }
      | undefined;
    if (!result?.exists) {
      this.logger.warn({ phone: masked }, 'Recipient is not on WhatsApp; OTP not sent');
      throw new NotOnWhatsAppError();
    }

    // WhatsApp now routes many accounts via LID; sending to the raw phone
    // JID can fail with bad-request in assertSessions. Prefer the LID /
    // canonical JID returned by onWhatsApp.
    const target = result.lid ?? result.jid ?? jid;
    const sent = await this.sock.sendMessage(target, { text });
    const messageId = sent?.key?.id ?? null;
    this.logger.info({ phone: masked, messageId }, 'WhatsApp OTP message sent');
    return messageId;
  }
}
