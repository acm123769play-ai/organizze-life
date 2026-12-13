import { createApp } from './app.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { startScheduler, stopScheduler } from './jobs/scheduler.js';

const app = createApp();

const server = app.listen(env.PORT, () => {
  logger.info(`API Organizze Life rodando na porta ${env.PORT}`, {
    docs: `http://localhost:${env.PORT}/api/v1/docs`,
    health: `http://localhost:${env.PORT}/api/v1/health`,
  });
});

if (env.ENABLE_JOBS) {
  startScheduler([
    {
      name: 'heartbeat-automacoes',
      intervalMs: 15 * 60_000,
      run: () => {
        logger.info('Ciclo de verificacao de automacoes executado');
      },
    },
  ]);
}

const shutdown = () => {
  stopScheduler();
  server.close(() => process.exit(0));
};

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
