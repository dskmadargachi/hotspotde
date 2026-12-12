import { createHash, timingSafeEqual } from 'node:crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import type { Logger } from 'pino';
import { z } from 'zod';
import type { Config } from './config';
import { maskPhone } from './logger';
import { buildOtpMessage, normalizeIndianPhoneToJid } from './phone';
import {
  NotOnWhatsAppError,
  WhatsAppNotConnectedError,
  type WhatsAppManager,
} from './whatsapp';

const sendOtpSchema = z
  .object({
    phone: z.string().trim().min(10).max(20),
    otp: z
      .string()
      .trim()
      .regex(/^\d{4,8}$/, 'otp must be 4-8 digits')
      .optional(),
    message: z.string().trim().min(1).max(1000).optional(),
  })
  .refine((body) => Boolean(body.otp || body.message), {
    message: 'Either otp or message is required',
  });

/** Constant-time secret comparison (hash first so lengths always match). */
function secretMatches(provided: string | undefined, expected: string): boolean {
  if (!provided) return false;
  const a = createHash('sha256').update(provided).digest();
  const b = createHash('sha256').update(expected).digest();
  return timingSafeEqual(a, b);
}

export function createApp(config: Config, whatsapp: WhatsAppManager, logger: Logger) {
  const app = express();
  const startedAt = Date.now();

  app.disable('x-powered-by');
  // Behind Cloudflare Tunnel the socket peer is cloudflared on localhost.
  // Trust one proxy hop so express-rate-limit sees a sane client IP,
  // without trusting arbitrary X-Forwarded-For chains from the internet
  // (this service must never be exposed directly — tunnel only).
  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(express.json({ limit: '10kb' }));

  // No secret required, no sensitive data: safe for tunnel/uptime checks.
  app.get('/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      whatsappConnected: whatsapp.connected,
      whatsappState: whatsapp.status,
      uptime: Math.floor((Date.now() - startedAt) / 1000),
    });
  });

  const sendOtpLimiter = rateLimit({
    windowMs: 60_000,
    // The only legitimate caller is the Cloudflare Worker (one egress
    // identity through the tunnel), so this is a global abuse ceiling,
    // not a per-guest limit — per-number OTP throttling lives in the Worker.
    limit: 120,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { ok: false, error: 'rate_limited' },
  });

  const requireApiSecret = (req: Request, res: Response, next: NextFunction): void => {
    const provided = req.header('x-api-secret');
    if (!secretMatches(provided, config.apiSecret)) {
      logger.warn({ ip: req.ip }, 'Rejected /send-otp with missing or invalid x-api-secret');
      res.status(401).json({ ok: false, error: 'unauthorized' });
      return;
    }
    next();
  };

  app.post(
    '/send-otp',
    sendOtpLimiter,
    requireApiSecret,
    async (req: Request, res: Response) => {
      const parsed = sendOtpSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          ok: false,
          error: 'invalid_request',
          details: parsed.error.issues.map((i) => ({
            field: i.path.join('.'),
            message: i.message,
          })),
        });
        return;
      }

      const { phone, otp, message } = parsed.data;
      const jid = normalizeIndianPhoneToJid(phone);
      if (!jid) {
        res.status(400).json({
          ok: false,
          error: 'invalid_phone',
          message: 'Expected a 10-digit Indian mobile number (optionally 91-prefixed)',
        });
        return;
      }

      if (!whatsapp.connected) {
        res.status(503).json({ ok: false, error: 'whatsapp_not_connected' });
        return;
      }

      const text = message ?? buildOtpMessage(otp as string);
      try {
        const messageId = await whatsapp.sendText(jid, text);
        res.json({ ok: true, messageId });
      } catch (err) {
        if (err instanceof WhatsAppNotConnectedError) {
          res.status(503).json({ ok: false, error: 'whatsapp_not_connected' });
          return;
        }
        if (err instanceof NotOnWhatsAppError) {
          res.status(422).json({ ok: false, error: 'not_on_whatsapp' });
          return;
        }
        // Never log the OTP/message body or the full number.
        logger.error({ err, phone: maskPhone(phone) }, 'Failed to send WhatsApp OTP');
        res.status(502).json({ ok: false, error: 'whatsapp_send_failed' });
      }
    },
  );

  app.use((_req: Request, res: Response) => {
    res.status(404).json({ ok: false, error: 'not_found' });
  });

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    // Malformed JSON etc. — respond generically, don't echo the body back.
    const status =
      err && typeof err === 'object' && 'status' in err && typeof err.status === 'number'
        ? err.status
        : 500;
    if (status >= 500) logger.error({ err }, 'Unhandled server error');
    res.status(status).json({ ok: false, error: status === 400 ? 'invalid_json' : 'internal_error' });
  });

  return app;
}
