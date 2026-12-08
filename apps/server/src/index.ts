import { loadConfig } from './config.js';
import { createZarkApp } from './app.js';

async function main() {
  const config = loadConfig();
  const app = await createZarkApp(config);

  const shutdown = async (signal: string) => {
    app.fastify.log.info({ signal }, 'Shutting down Zark server');
    await app.stop();
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));

  const address = await app.start();
  app.fastify.log.info({ address, publicUrl: config.publicUrl }, 'Zark server ready');
}

main().catch((err) => {
  console.error('Fatal error starting Zark server:', err);
  process.exit(1);
});
