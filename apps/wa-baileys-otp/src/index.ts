import type { Server } from 'node:http';
import { loadConfig } from './config';
import { createLogger } from './logger';
import { createApp } from './server';
import { WhatsAppManager } from './whatsapp';

async function main(): Promise<void> {
  const config = loadConfig();
  const logger = createLogger(config.logLevel);

  const whatsapp = new WhatsAppManager(config.authDir, logger);
  const app = createApp(config, whatsapp, logger);

  const server: Server = app.listen(config.port, () => {
    logger.info(
      { port: config.port, authDir: config.authDir },
      'wa-baileys-otp listening (expose only via Cloudflare Tunnel at wa-internal.hotspotde.in)',
    );
  });

  // Start WhatsApp in the background: /health and 503s work while pairing,
  // and a QR code is printed to this terminal on first run.
  whatsapp.start().catch((err) => {
    logger.error({ err }, 'Failed to start WhatsApp connection');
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
