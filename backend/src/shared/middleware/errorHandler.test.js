import { createRequire } from 'module';
import { describe, it, expect, vi, beforeEach } from 'vitest';

const require = createRequire(import.meta.url);
const errorHandler = require('./errorHandler');
const logger = require('../utils/logger');

function createMockRes() {
  const res = {};
  res.status = vi.fn().mockReturnValue(res);
  res.json = vi.fn().mockReturnValue(res);
  return res;
}

describe('errorHandler', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns 400 with VALIDATION_ERROR and field errors array', () => {
    const req = { id: 'req-1', method: 'POST', originalUrl: '/api/applications' };
    const res = createMockRes();
    const warnSpy = vi.spyOn(logger, 'warn').mockImplementation(() => {});

    const err = Object.assign(new Error('Validation failed'), {
      status: 400,
      errors: [{ field: 'companyName', message: 'Company name is required' }],
    });

    errorHandler(err, req, res, vi.fn());

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({
      code: 'VALIDATION_ERROR',
      message: 'Validation failed',
      errors: [{ field: 'companyName', message: 'Company name is required' }],
    });
    expect(warnSpy).toHaveBeenCalledTimes(1);
  });

  it('uses custom error code when provided (e.g. INVALID_CREDENTIALS)', () => {
    const req = { id: 'req-2', method: 'POST', originalUrl: '/api/auth/login' };
    const res = createMockRes();
    vi.spyOn(logger, 'warn').mockImplementation(() => {});

    const err = Object.assign(new Error('Invalid username or password'), {
      status: 401,
      code: 'INVALID_CREDENTIALS',
    });

    errorHandler(err, req, res, vi.fn());

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({
      code: 'INVALID_CREDENTIALS',
      message: 'Invalid username or password',
    });
  });

  it('logs 500 errors via logger.error and returns INTERNAL_ERROR', () => {
    const req = { id: 'req-3', method: 'GET', originalUrl: '/api/applications' };
    const res = createMockRes();
    const errorSpy = vi.spyOn(logger, 'error').mockImplementation(() => {});

    const err = new Error('Unexpected database failure');
    errorHandler(err, req, res, vi.fn());

    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith({
      code: 'INTERNAL_ERROR',
      message: 'Unexpected database failure',
    });
    expect(errorSpy).toHaveBeenCalledTimes(1);
  });
});
