import { describe, it, expect } from 'vitest';
import logger from './logger';

describe('logger', () => {
  it('redacts sensitive fields recursively including nested objects and arrays', () => {
    const input = {
      email: 'anh@example.com',
      password: 'plain-password',
      apiKey: 'brevo-secret-key',
      otp: '123456',
      nested: {
        accessToken: 'jwt-secret',
        databaseUrl: 'postgresql://user:pass@host/db',
      },
      headers: [{ authorization: 'Bearer abc' }],
    };

    const result = logger.redact(input);

    expect(result).toEqual({
      email: 'anh@example.com',
      password: '[REDACTED]',
      apiKey: '[REDACTED]',
      otp: '[REDACTED]',
      nested: {
        accessToken: '[REDACTED]',
        databaseUrl: '[REDACTED]',
      },
      headers: [{ authorization: '[REDACTED]' }],
    });
  });

  it('handles circular references safely during redaction', () => {
    const obj = { name: 'safe' };
    obj.self = obj;

    const result = logger.redact(obj);

    expect(result.name).toBe('safe');
    expect(result.self).toBe('[Circular]');
  });

  it('formats readable dev output with requestId, metadata, and error stack', () => {
    const err = new Error('DB timeout');
    const output = logger.formatDevOutput(
      'error',
      'POST /api/applications -> 500',
      { requestId: 'req-99', userId: 42, password: 'secret', err },
      false
    );

    expect(output).toContain('ERROR [req-99] POST /api/applications -> 500');
    expect(output).toContain('userId: 42');
    expect(output).toContain('password: [REDACTED]');
    expect(output).toContain('Error: DB timeout');
  });
});
