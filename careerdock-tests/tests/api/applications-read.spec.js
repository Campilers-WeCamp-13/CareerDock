// CDK-38: Read applications (GET /api/applications, GET /api/applications/:id)
const { test, expect } = require('@playwright/test');
const { createUser, createApplication, dateInVietnam } = require('../../helpers/api');

test.describe('Read applications', () => {
  test('API-APP-012 each user gets only own list', { tag: '@smoke' }, async ({ request }) => {
    // Arrange: two users, each with one record
    const userA = await createUser(request);
    const userB = await createUser(request);
    const recordA = await createApplication(request, userA, { companyName: 'AlphaCorp' });
    const recordB = await createApplication(request, userB, { companyName: 'BetaCorp' });

    // Act
    const listA = await (await request.get('/api/applications', { headers: userA.headers })).json();
    const listB = await (await request.get('/api/applications', { headers: userB.headers })).json();

    // Assert: A sees only A1, B sees only B1
    const idsA = listA.items.map((item) => item.id);
    const idsB = listB.items.map((item) => item.id);
    expect(idsA).toEqual([recordA.id]);
    expect(idsB).toEqual([recordB.id]);
  });

  test('API-APP-013 userId in query is ignored', async ({ request }) => {
    const userA = await createUser(request);
    const userB = await createUser(request);
    const recordB = await createApplication(request, userB);

    // User A tries to read B's list by sending B's id. We do not know B's
    // user id, so we try many small numbers. None may return B's record.
    for (let userId = 1; userId <= 20; userId += 1) {
      const response = await request.get(`/api/applications?userId=${userId}`, { headers: userA.headers });
      if (response.status() === 200) {
        const ids = (await response.json()).items.map((item) => item.id);
        expect(ids).not.toContain(recordB.id);
      }
    }
  });

  test('APP-R-05 default order: newest applied date first', async ({ request }) => {
    const user = await createUser(request);
    await createApplication(request, user, { companyName: 'Two days ago', appliedDate: dateInVietnam(-2) });
    await createApplication(request, user, { companyName: 'Today', appliedDate: dateInVietnam(0) });
    await createApplication(request, user, { companyName: 'Yesterday', appliedDate: dateInVietnam(-1) });

    const list = await (await request.get('/api/applications', { headers: user.headers })).json();
    expect(list.items.map((item) => item.companyName)).toEqual(['Today', 'Yesterday', 'Two days ago']);
  });

  test('API-APP-014 detail of non-existent id -> 404', async ({ request }) => {
    const user = await createUser(request);
    const response = await request.get('/api/applications/999999', { headers: user.headers });
    expect(response.status()).toBe(404);
    expect((await response.json()).code).toBe('NOT_FOUND');
  });

  test('API-APP-015 detail of another user\'s record -> 404, no data', async ({ request }) => {
    const userA = await createUser(request);
    const userB = await createUser(request);
    const recordB = await createApplication(request, userB, { companyName: 'SecretCorp' });

    const response = await request.get(`/api/applications/${recordB.id}`, { headers: userA.headers });
    expect(response.status()).toBe(404);
    expect(await response.text()).not.toContain('SecretCorp');
  });

  // Not decided yet (OQ-20). fixme = Playwright skips it and marks it "to fix".
  test.fixme('API-APP-025 non-numeric id -> not-found', async ({ request }) => {
    const user = await createUser(request);
    const response = await request.get('/api/applications/abc', { headers: user.headers });
    expect(response.status()).toBe(404);
  });
});
