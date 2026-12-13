import { createRequire } from 'module';
import { describe, it, expect } from 'vitest';

const require = createRequire(import.meta.url);
const AppError = require('./AppError');

describe('AppError', () => {
  it('stores status, code, message, and optional field errors', () => {
    const errors = [{ field: 'username', message: 'Username is required' }];
    const err = new AppError(400, 'VALIDATION_ERROR', 'Validation failed', errors);

    expect(err).toBeInstanceOf(Error);
    expect(err.name).toBe('AppError');
    expect(err.status).toBe(400);
    expect(err.code).toBe('VALIDATION_ERROR');
    expect(err.message).toBe('Validation failed');
    expect(err.errors).toEqual(errors);
  });

  it('omits errors property when not provided', () => {
    const err = new AppError(404, 'NOT_FOUND', 'Application not found');

    expect(err.errors).toBeUndefined();
  });
});
