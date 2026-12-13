import { createRequire } from 'module';
import { describe, it, expect } from 'vitest';
import request from 'supertest';

const require = createRequire(import.meta.url);
const app = require('../../app');

describe('dashboard routes (Sprint 2 placeholder)', () => {
  it('GET /api/dashboard requires authentication (401)', async () => {
    const res = await request(app).get('/api/dashboard');

    expect(res.status).toBe(401);
    expect(res.body.code).toBe('AUTHENTICATION_REQUIRED');
  });
});
