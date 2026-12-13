import { createRequire } from 'module';
import { describe, it, expect } from 'vitest';
import request from 'supertest';

const require = createRequire(import.meta.url);
const app = require('../../app');

describe('interviews routes (Sprint 2 placeholder)', () => {
  it('GET /api/applications/:id/interviews requires authentication (401)', async () => {
    const res = await request(app).get('/api/applications/1/interviews');

    expect(res.status).toBe(401);
    expect(res.body.code).toBe('AUTHENTICATION_REQUIRED');
  });

  it('PATCH /api/interviews/:id requires authentication (401)', async () => {
    const res = await request(app).patch('/api/interviews/1').send({});

    expect(res.status).toBe(401);
    expect(res.body.code).toBe('AUTHENTICATION_REQUIRED');
  });
});
