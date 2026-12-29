const app = require('./app');
const env = require('./shared/config/env');
const prisma = require('./shared/config/prisma');
const logger = require('./shared/utils/logger');
const { startInterviewReminderJob } = require('./modules/interviews/interviews.reminders');

/**
 * Extract host, port, and database name without exposing credentials.
 */
function getSafeDatabaseTarget(databaseUrl) {
  if (!databaseUrl) {
    return null;
  }

  try {
    const parsed = new URL(databaseUrl);
    const port = parsed.port || '5432';
    return `${parsed.hostname}:${port}${parsed.pathname}`;
  } catch {
    return 'configured-database';
  }
}

async function checkDatabaseConnection() {
  if (!env.databaseUrl) {
    logger.warn('PostgreSQL skipped (DATABASE_URL is not set)');
    return false;
  }

  const target = getSafeDatabaseTarget(env.databaseUrl);

  try {
    await prisma.$queryRawUnsafe('SELECT 1');
    logger.info(`PostgreSQL connected (${target})`);
    return true;
  } catch (err) {
    logger.error(`PostgreSQL connection failed (${target})`, { err });
    return false;
  }
}

async function startServer() {
  const server = app.listen(env.port, () => {
    logger.info(`API running on http://localhost:${env.port}`);
    logger.info(`Swagger UI available at http://localhost:${env.port}/api/docs`);
  });

  await checkDatabaseConnection();
  startInterviewReminderJob();
  return server;
}

if (require.main === module) {
  startServer();
}

module.exports = {
  getSafeDatabaseTarget,
  checkDatabaseConnection,
  startServer,
};
