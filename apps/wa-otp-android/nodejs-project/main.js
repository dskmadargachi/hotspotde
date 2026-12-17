'use strict';
/**
 * Hotspot De OTP sender — Node side inside the Android app.
 *
 * Started by the Kotlin foreground service via nodejs-mobile with:
 *   node main.js <config.json path>
 * config.json (app-private storage, written by Kotlin):
 *   { workerUrl, apiSecret, pairPhone, authDir, statusFile, deviceId, appVersion }
 *
 * No inbound server. Polls the Worker for OTP jobs (outbound HTTPS),
 * sends via Baileys, acks. Writes status.json for the UI. OTPs and
 * full phone numbers are never logged or written to status.
 */
const fs = require('fs');
const crypto = require('crypto');
const pino = require('pino');
const {
  WhatsAppManager,
  WhatsAppNotConnectedError,
  NotOnWhatsAppError,
  normalizeIndianPhoneToJid,
  maskPhone,
} = require('./whatsapp');

const logger = pino({ level: 'info' });
const configPath = process.argv[2];
if (!configPath) {
  logger.error('usage: node main.js <config.json>');
  process.exit(2);
}
const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
const workerUrl = String(config.workerUrl || '').replace(/\/$/, '');
const POLL_MS = 2500;

let lastJob = null; // { at, phoneMasked, result } — masked, no OTP

function writeStatus(extra = {}) {
  const status = {
    whatsappState: whatsapp.status,
    pairingCode: whatsapp.pairingCode,
    lastJob,
    updatedAt: new Date().toISOString(),
    ...extra,
  };
  try {
    fs.writeFileSync(config.statusFile, JSON.stringify(status));
  } catch (err) {
    logger.warn({ err }, 'Could not write status file');
  }
}

const whatsapp = new WhatsAppManager({
  authDir: config.authDir,
  pairPhone: config.pairPhone,
  logger,
  onStatus: () => writeStatus(),
});

function decryptPayload(payloadEnc) {
  const key = crypto.createHash('sha256')
    .update(`hotspotde-otp-job:${config.apiSecret}`).digest();
  const bytes = Buffer.from(payloadEnc, 'base64');
  const iv = bytes.subarray(0, 12);
  const ct = bytes.subarray(12);
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  // WebCrypto appends the 16-byte GCM tag to the ciphertext.
  decipher.setAuthTag(ct.subarray(ct.length - 16));
  const plain = Buffer.concat([
    decipher.update(ct.subarray(0, ct.length - 16)),
    decipher.final(),
  ]);
  return JSON.parse(plain.toString('utf8')); // { phone, message }
}

async function workerFetch(path, body) {
  const res = await fetch(`${workerUrl}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-secret': config.apiSecret },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
  return res;
}

async function ack(jobId, payload) {
  try {
    await workerFetch(`/api/wa/jobs/${encodeURIComponent(jobId)}/ack`, payload);
  } catch (err) {
    // Lease expiry on the Worker side will requeue if unexpired.
    logger.warn({ err, jobId }, 'Ack failed');
  }
}

async function pollOnce() {
  const res = await workerFetch('/api/wa/jobs/claim', {
    deviceId: config.deviceId,
    whatsappState: whatsapp.status,
    appVersion: config.appVersion || '0.1.0',
  });
  if (res.status === 204) return; // idle; this poll was the heartbeat
  if (!res.ok) {
    logger.warn({ status: res.status }, 'Job claim failed');
    return;
  }
  const { job } = await res.json();
  if (!job || !job.id) return;

  let phone;
  let message;
  try {
    ({ phone, message } = decryptPayload(job.payloadEnc));
  } catch (err) {
    logger.error({ err, jobId: job.id }, 'Could not decrypt job payload (secret mismatch?)');
    await ack(job.id, { status: 'failed', errorCode: 'decrypt_failed' });
    return;
  }

  const jid = normalizeIndianPhoneToJid(phone);
  if (!jid) {
    await ack(job.id, { status: 'failed', errorCode: 'invalid_phone' });
    return;
  }
  try {
    const messageId = await whatsapp.sendText(jid, message);
    lastJob = { at: new Date().toISOString(), phoneMasked: maskPhone(phone), result: 'sent' };
    await ack(job.id, { status: 'sent', messageId });
  } catch (err) {
    const errorCode = err instanceof NotOnWhatsAppError
      ? 'not_on_whatsapp'
      : err instanceof WhatsAppNotConnectedError
        ? 'whatsapp_not_connected'
        : 'send_failed';
    lastJob = { at: new Date().toISOString(), phoneMasked: maskPhone(phone), result: errorCode };
    logger.warn({ jobId: job.id, phone: maskPhone(phone), errorCode }, 'OTP send failed');
    await ack(job.id, { status: 'failed', errorCode });
  }
  writeStatus();
}

async function main() {
  logger.info({ workerUrl }, 'Hotspot De OTP app Node side starting');
  writeStatus();
  await whatsapp.start();
  // Poll loop: claim only makes sense when connected, but polling while
  // disconnected is the heartbeat that lets admin see the phone is alive.
  // Jobs claimed while disconnected ack as whatsapp_not_connected only if
  // send is attempted; to avoid burning jobs during a brief reconnect,
  // skip claiming until open (heartbeat via claim with state still sent
  // every 30s by the timer below when not open).
  let tick = 0;
  setInterval(() => {
    tick += 1;
    const shouldPoll = whatsapp.connected || tick % 12 === 0; // ~30s heartbeat
    if (!shouldPoll) return;
    pollOnce().catch((err) => logger.warn({ err }, 'Poll failed (network?)'));
  }, POLL_MS);
}

process.on('uncaughtException', (err) => {
  // Baileys decrypt errors must not kill the sender (same lesson as Termux).
  logger.error({ err }, 'Uncaught exception (ignored, staying up)');
});
process.on('unhandledRejection', (err) => {
  logger.error({ err }, 'Unhandled rejection (ignored, staying up)');
});

main().catch((err) => {
  logger.error({ err }, 'Fatal startup error');
  writeStatus({ fatal: String(err && err.message || err) });
});
