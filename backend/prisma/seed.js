const prisma = require('../src/shared/config/prisma');
const logger = require('../src/shared/utils/logger');

async function main() {
  // Demo seed data for local development goes here.
  logger.info('Seed completed (no seed records defined yet).');
}

main()
  .catch((err) => {
    logger.error('Seed failed', { err });
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
