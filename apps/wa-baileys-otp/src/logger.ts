import pino, { type Logger } from 'pino';

export function createLogger(level: string): Logger {
  return pino({
    level,
    base: { service: 'wa-baileys-otp' },
    // Defence in depth: never let secrets / OTPs / phone numbers reach logs,
    // even if some future code path logs a request object.
    redact: {
      paths: [
        'req.headers["x-api-secret"]',
        'headers["x-api-secret"]',
        'otp',
        'phone',
        'body.otp',
        'body.phone',
        'apiSecret',
        'API_SECRET',
      ],
      censor: '[redacted]',
    },
  });
}

/** Mask an Indian number for logs: keep only the last 2 digits. */
export function maskPhone(digits: string): string {
  const clean = digits.replace(/\D/g, '');
  return clean.length <= 2 ? '**' : `+91******${clean.slice(-2)}`;
}
