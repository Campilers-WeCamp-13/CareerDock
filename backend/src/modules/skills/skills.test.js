import { createRequire } from 'module';
import { describe, it, expect } from 'vitest';
import request from 'supertest';

const require = createRequire(import.meta.url);
const app = require('../../app');

describe('skills routes (backlog placeholder)', () => {
  it('GET /api/skills requires authentication (401)', async () => {
    const res = await request(app).get('/api/skills');

    expect(res.status).toBe(401);
    expect(res.body.code).toBe('AUTHENTICATION_REQUIRED');
  });

  it('DELETE /api/skills/:id requires authentication (401)', async () => {
    const res = await request(app).delete('/api/skills/1');

    expect(res.status).toBe(401);
    expect(res.body.code).toBe('AUTHENTICATION_REQUIRED');
  });
});
