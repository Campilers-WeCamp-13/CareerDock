const { Pool } = require('pg');
const { PrismaPg } = require('@prisma/adapter-pg');
const { PrismaClient } = require('@prisma/client');
const env = require('./env');

const isLocal =
  !env.databaseUrl ||
  env.databaseUrl.includes('localhost') ||
  env.databaseUrl.includes('127.0.0.1');

const pool = new Pool({
  connectionString: env.databaseUrl,
  // Local PostgreSQL runs without SSL; cloud hosts like Supabase require SSL.
  ssl: isLocal ? false : { rejectUnauthorized: false },
});

const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

module.exports = prisma;
