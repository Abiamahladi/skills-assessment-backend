const app = require('./app');
const config = require('./config/env');
const logger = require('./config/logger');

const server = app.listen(config.port, () => {
  logger.info({
    port: config.port,
    environment: config.nodeEnv,
  }, 'Skills Assessment API started');
});

server.on('error', (err) => {
  logger.fatal({ err }, 'HTTP server error');
  process.exit(1);
});

let shuttingDown = false;

function shutdown(signal) {
  if (shuttingDown) return;

  shuttingDown = true;

  logger.info({ signal }, 'Graceful shutdown initiated');

  const timeout = setTimeout(() => {
    logger.error('Graceful shutdown timed out');
    process.exit(1);
  }, 10000);

  timeout.unref();

  server.close((err) => {
    clearTimeout(timeout);

    if (err) {
      logger.error({ err }, 'Server shutdown failed');
      process.exitCode = 1;
      return;
    }

    logger.info('HTTP server closed');
    process.exitCode = 0;
  });
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
