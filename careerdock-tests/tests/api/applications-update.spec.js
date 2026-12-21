// CDK-38: Update application and status (PATCH /api/applications/:id)
const { test, expect } = require('@playwright/test');
const { createUser, createApplication, errorFields } = require('../../helpers/api');

test.describe('Update application', () => {
  let user;
  let record;

  test.beforeEach(async ({ request }) => {
    user = await createUser(request);
    record = await createApplication(request, user, { location: 'Ho Chi Minh City' });
  });

  test('API-APP-016 update own record', { tag: '@smoke' }, async ({ request }) => {
    const response = await request.patch(`/api/applications/${record.id}`, {
      headers: user.headers,
      data: { jobTitle: 'QA Engineer' },
    });
    expect(response.status()).toBe(200);
    const updated = await response.json();
    expect(updated.jobTitle).toBe('QA Engineer');
    // updatedAt must be newer than before
    expect(new Date(updated.updatedAt).getTime()).toBeGreaterThan(new Date(record.updatedAt).getTime());
    // createdAt must not change
    expect(updated.createdAt).toBe(record.createdAt);
  });

  test('API-APP-017 omitted optional fields stay', async ({ request }) => {
    await request.patch(`/api/applications/${record.id}`, {
      headers: user.headers,
      data: { jobTitle: 'QA Engineer' }, // no location in the body
    });
    const detail = await (await request.get(`/api/applications/${record.id}`, { headers: user.headers })).json();
    expect(detail.location).toBe('Ho Chi Minh City');
  });

  test('API-APP-018 invalid update is rejected, record unchanged', async ({ request }) => {
    const response = await request.patch(`/api/applications/${record.id}`, {
      headers: user.headers,
      data: { companyName: '' },
    });
    expect(response.status()).toBe(400);
    expect(errorFields(await response.json())).toContain('companyName');

    const detail = await (await request.get(`/api/applications/${record.id}`, { headers: user.headers })).json();
    expect(detail.companyName).toBe('Google');
  });

  test('API-APP-019 update another user\'s record -> 404, unchanged', async ({ request }) => {
    const otherUser = await createUser(request);
    const response = await request.patch(`/api/applications/${record.id}`, {
      headers: otherUser.headers,
      data: { jobTitle: 'Hacked' },
    });
    expect(response.status()).toBe(404);

    const detail = await (await request.get(`/api/applications/${record.id}`, { headers: user.headers })).json();
    expect(detail.jobTitle).toBe('Automation Tester');
  });

  test('API-APP-020 change status only', { tag: '@smoke' }, async ({ request }) => {
    const response = await request.patch(`/api/applications/${record.id}`, {
      headers: user.headers,
      data: { status: 'INTERVIEW' },
    });
    expect(response.status()).toBe(200);
    const updated = await response.json();
    expect(updated.status).toBe('INTERVIEW');
    // Other fields stay the same
    expect(updated.companyName).toBe(record.companyName);
    expect(updated.jobTitle).toBe(record.jobTitle);
    expect(updated.location).toBe(record.location);
  });

  test('API-APP-021 invalid status value is rejected', async ({ request }) => {
    const response = await request.patch(`/api/applications/${record.id}`, {
      headers: user.headers,
      data: { status: 'DONE' },
    });
    expect(response.status()).toBe(400);

    const detail = await (await request.get(`/api/applications/${record.id}`, { headers: user.headers })).json();
    expect(detail.status).toBe('APPLIED');
  });

  test('API-APP-027 empty body is rejected', async ({ request }) => {
    const response = await request.patch(`/api/applications/${record.id}`, {
      headers: user.headers,
      data: {},
    });
    expect(response.status()).toBe(400);
  });

  test('TC-UPD-007 null clears an optional field', async ({ request }) => {
    const response = await request.patch(`/api/applications/${record.id}`, {
      headers: user.headers,
      data: { location: null },
    });
    expect(response.status()).toBe(200);
    expect((await response.json()).location).toBeNull();
  });

  test('API-APP-030 PATCH ignores userId in body', async ({ request }) => {
    const otherUser = await createUser(request);
    await request.patch(`/api/applications/${record.id}`, {
      headers: user.headers,
      data: { jobTitle: 'Still mine', userId: 1 },
    });
    // The other user still cannot see the record
    const response = await request.get(`/api/applications/${record.id}`, { headers: otherUser.headers });
    expect(response.status()).toBe(404);
  });

  // Not decided yet (OQ-17).
  test.fixme('API-APP-029 OTHER -> LINKEDIN clears platformOtherName', async ({ request }) => {
    const other = await createApplication(request, user, { platform: 'OTHER', platformOtherName: 'Glints' });
    const updated = await (await request.patch(`/api/applications/${other.id}`, {
      headers: user.headers,
      data: { platform: 'LINKEDIN' },
    })).json();
    expect(updated.platformOtherName).toBeNull();
  });
});
