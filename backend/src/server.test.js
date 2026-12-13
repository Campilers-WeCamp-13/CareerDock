import { createRequire } from 'module';
import { describe, it, expect, vi, beforeEach } from 'vitest';

const require = createRequire(import.meta.url);
const prisma = require('./shared/config/prisma');
const logger = require('./shared/utils/logger');
const env = require('./shared/config/env');
const { getSafeDatabaseTarget, checkDatabaseConnection } = require('./server');

describe('server startup checks', () => {
  const originalDatabaseUrl = env.databaseUrl;

  beforeEach(() => {
    vi.clearAllMocks();
    env.databaseUrl = originalDatabaseUrl;
  });

  it('extracts safe database target without credentials', () => {
    const target = getSafeDatabaseTarget(
      'postgresql://postgres:super-secret@localhost:5432/careerdock'
    );

    expect(target).toBe('localhost:5432/careerdock');
    expect(target).not.toContain('super-secret');
  });

  it('logs connected PostgreSQL target when SELECT 1 succeeds', async () => {
    env.databaseUrl = 'postgresql://postgres:secret@localhost:5432/careerdock';
    vi.spyOn(prisma, '$queryRawUnsafe').mockResolvedValueOnce([{ '?column?': 1 }]);
    const infoSpy = vi.spyOn(logger, 'info').mockImplementation(() => {});

    const ok = await checkDatabaseConnection();

    expect(ok).toBe(true);
    expect(infoSpy).toHaveBeenCalledWith(
      'PostgreSQL connected (localhost:5432/careerdock)'
    );
  });

  it('logs error when PostgreSQL check fails', async () => {
    env.databaseUrl = 'postgresql://postgres:secret@localhost:5432/careerdock';
    vi.spyOn(prisma, '$queryRawUnsafe').mockRejectedValueOnce(
      new Error('Connection refused')
    );
    const errorSpy = vi.spyOn(logger, 'error').mockImplementation(() => {});

    const ok = await checkDatabaseConnection();

    expect(ok).toBe(false);
    expect(errorSpy).toHaveBeenCalledWith(
      'PostgreSQL connection failed (localhost:5432/careerdock)',
      expect.objectContaining({ err: expect.any(Error) })
    );
  });
});
