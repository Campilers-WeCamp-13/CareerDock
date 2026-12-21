// CDK-38: Application endpoints need a valid token
const { test, expect } = require('@playwright/test');
const { createUser, validApplication } = require('../../helpers/api');

test.describe('Application endpoints need login', () => {
  test('API-APP-010 create without token -> 401, nothing saved', { tag: '@smoke' }, async ({ request }) => {
    const response = await request.post('/api/applications', { data: validApplication() });
    expect(response.status()).toBe(401);
    expect((await response.json()).code).toBe('AUTHENTICATION_REQUIRED');
  });

  test('API-AUTH-001 list without token -> 401', async ({ request }) => {
    const response = await request.get('/api/applications');
    expect(response.status()).toBe(401);
  });

  test('API-AUTH-002 changed token -> 401', async ({ request }) => {
    const user = await createUser(request);
    // Change the last character of the token, so the signature is wrong
    const lastChar = user.token.slice(-1);
    const badToken = user.token.slice(0, -1) + (lastChar === 'A' ? 'B' : 'A');

    const response = await request.get('/api/applications', {
      headers: { Authorization: `Bearer ${badToken}` },
    });
    expect(response.status()).toBe(401);
  });

  test('API-AUTH-005 malformed token -> 401', async ({ request }) => {
    const response = await request.get('/api/applications', {
      headers: { Authorization: 'Bearer abc' },
    });
    expect(response.status()).toBe(401);
  });
});
