import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(3002),
  API_SECRET: z
    .string()
    .min(16, 'API_SECRET must be at least 16 characters (use `openssl rand -hex 32`)'),
  AUTH_DIR: z.string().min(1).default('./auth_info'),
  LOG_LEVEL: z
    .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
    .default('info'),
});

export interface Config {
  port: number;
  apiSecret: string;
  authDir: string;
  logLevel: string;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const parsed = envSchema.safeParse(env);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((i) => `${i.path.join('.')}: ${i.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${issues}. See .env.example.`);
  }
  return {
    port: parsed.data.PORT,
    apiSecret: parsed.data.API_SECRET,
    authDir: parsed.data.AUTH_DIR,
    logLevel: parsed.data.LOG_LEVEL,
  };
}
