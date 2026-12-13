import type { Server } from 'node:http';
import { loadConfig } from './config';
import { createLogger } from './logger';
import { createApp } from './server';
import { WhatsAppManager } from './whatsapp';

async function main(): Promise<void> {
  const config = loadConfig();
  const logger = createLogger(config.logLevel);

  // Baileys can throw asynchronously from deep inside its message-retry /
  // decrypt machinery (e.g. Boom 'bad-request' in assertSessions via
  // sendRetryRequest) with no caller to catch it. Such errors must never
  // kill the OTP service: log and keep running; the socket reconnect
  // logic and /health state handle recovery. Truly fatal startup errors
  // (bad config, port in use) still exit explicitly below.
  process.on('unhandledRejection', (reason) => {
    logger.error({ err: reason }, 'Unhandled promise rejection (ignored, service continues)');
  });
  process.on('uncaughtException', (err) => {
    logger.error({ err }, 'Uncaught exception (ignored, service continues)');
  });

  const whatsapp = new WhatsAppManager(config.authDir, logger);
  const app = createApp(config, whatsapp, logger);

  const server: Server = app.listen(config.port, () => {
    logger.info(
      { port: config.port, authDir: config.authDir },
      'wa-baileys-otp listening (expose only via tunnel, never directly)',
    );
    // Start WhatsApp in the background: /health and 503s work while pairing,
    // and a QR code is printed to this terminal on first run.
    whatsapp.start().catch((err) => {
      logger.error({ err }, 'Failed to start WhatsApp connection');
    });
  });
  server.on('error', (err: NodeJS.ErrnoException) => {
    if (err.code === 'EADDRINUSE') {
      logger.error(
        `Port ${config.port} is already in use — an older copy of this service is ` +
          'still running in another Termux session. That copy is the one serving ' +
          'OTP requests; do not start a second one. To restart cleanly, stop the ' +
          'old session first (Ctrl+C there), then run this again.',
      );
    } else {
      logger.error({ err }, 'Server failed to start');
    }
    process.exit(1);
  });

  let shuttingDown = false;
  const shutdown = (signal: string): void => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info({ signal }, 'Shutting down gracefully');

    const forceExit = setTimeout(() => {
      logger.error('Graceful shutdown timed out; exiting');
      process.exit(1);
    }, 10_000);
    forceExit.unref();

    server.close(() => {
      whatsapp
        .stop()
        .catch((err) => logger.warn({ err }, 'Error stopping WhatsApp during shutdown'))
        .finally(() => {
          clearTimeout(forceExit);
          logger.info('Shutdown complete');
          process.exit(0);
        });
    });
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

main().catch((err) => {
  // Config errors land here before a logger exists.
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
