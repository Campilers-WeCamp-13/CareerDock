// CDK-38: Delete application (DELETE /api/applications/:id)
const { test, expect } = require('@playwright/test');
const { createUser, createApplication } = require('../../helpers/api');

test.describe('Delete application', () => {
  test('API-APP-022 delete own record', { tag: '@smoke' }, async ({ request }) => {
    const user = await createUser(request);
    const record = await createApplication(request, user);

    const response = await request.delete(`/api/applications/${record.id}`, { headers: user.headers });
    expect(response.status()).toBe(204);

    // The record is gone from detail and list
    const detail = await request.get(`/api/applications/${record.id}`, { headers: user.headers });
    expect(detail.status()).toBe(404);
    const list = await (await request.get('/api/applications', { headers: user.headers })).json();
    expect(list.items.map((item) => item.id)).not.toContain(record.id);
  });

  test('API-APP-023 delete another user\'s record -> 404, record stays', async ({ request }) => {
    const owner = await createUser(request);
    const otherUser = await createUser(request);
    const record = await createApplication(request, owner);

    const response = await request.delete(`/api/applications/${record.id}`, { headers: otherUser.headers });
    expect(response.status()).toBe(404);

    const detail = await request.get(`/api/applications/${record.id}`, { headers: owner.headers });
    expect(detail.status()).toBe(200);
  });

  test('API-APP-024 delete non-existent id -> 404, others not affected', async ({ request }) => {
    const user = await createUser(request);
    const record = await createApplication(request, user);

    const response = await request.delete('/api/applications/999999', { headers: user.headers });
    expect(response.status()).toBe(404);

    const detail = await request.get(`/api/applications/${record.id}`, { headers: user.headers });
    expect(detail.status()).toBe(200);
  });
});
