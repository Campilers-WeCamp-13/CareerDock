// CDK-38: Create application (POST /api/applications)
// Each test name starts with the TC ID from the Excel file.
const { test, expect } = require('@playwright/test');
const { createUser, validApplication, dateInVietnam, errorFields } = require('../../helpers/api');

test.describe('Create application', () => {
  let user;

  // Before each test: make a new user, so tests do not share data.
  test.beforeEach(async ({ request }) => {
    user = await createUser(request);
  });

  test('API-APP-001 create with required fields', { tag: '@smoke' }, async ({ request }) => {
    // Arrange: a valid body
    const body = validApplication();

    // Act: send the request
    const response = await request.post('/api/applications', { headers: user.headers, data: body });

    // Assert: check the status code and the saved data
    expect(response.status()).toBe(201);
    const saved = await response.json();
    expect(saved.id).toBeGreaterThan(0);
    expect(saved.companyName).toBe('Google');
    expect(saved.jobTitle).toBe('Automation Tester');
    expect(saved.createdAt).toBeTruthy();
    expect(saved.updatedAt).toBeTruthy();
  });

  test('API-APP-002 status omitted -> APPLIED', async ({ request }) => {
    const response = await request.post('/api/applications', {
      headers: user.headers,
      data: validApplication(), // no status in the body
    });
    expect(response.status()).toBe(201);
    expect((await response.json()).status).toBe('APPLIED');
  });

  test('API-APP-003 invalid status is rejected', async ({ request }) => {
    const response = await request.post('/api/applications', {
      headers: user.headers,
      data: validApplication({ status: 'HIRED' }),
    });
    expect(response.status()).toBe(400);
    expect(errorFields(await response.json())).toContain('status');
  });

  test('API-APP-004 invalid platform is rejected', async ({ request }) => {
    const response = await request.post('/api/applications', {
      headers: user.headers,
      data: validApplication({ platform: 'FACEBOOK' }),
    });
    expect(response.status()).toBe(400);
    expect(errorFields(await response.json())).toContain('platform');
  });

  test('API-APP-005 blank companyName is rejected', async ({ request }) => {
    const response = await request.post('/api/applications', {
      headers: user.headers,
      data: validApplication({ companyName: '   ' }),
    });
    expect(response.status()).toBe(400);
    expect(errorFields(await response.json())).toContain('companyName');
  });

  // Boundary values: 150 is the max, 151 is just above it.
  test('TC-CRE-007/008 companyName 150 OK, 151 rejected', async ({ request }) => {
    const ok = await request.post('/api/applications', {
      headers: user.headers,
      data: validApplication({ companyName: 'C'.repeat(150) }),
    });
    expect(ok.status()).toBe(201);

    const tooLong = await request.post('/api/applications', {
      headers: user.headers,
      data: validApplication({ companyName: 'C'.repeat(151) }),
    });
    expect(tooLong.status()).toBe(400);
  });

  test('API-APP-006 javascript: URL is rejected', async ({ request }) => {
    const response = await request.post('/api/applications', {
      headers: user.headers,
      data: validApplication({ jobUrl: 'javascript:alert(1)' }),
    });
    expect(response.status()).toBe(400);
    expect(errorFields(await response.json())).toContain('jobUrl');
  });

  test('API-APP-007 future appliedDate is rejected', async ({ request }) => {
    const response = await request.post('/api/applications', {
      headers: user.headers,
      data: validApplication({ appliedDate: dateInVietnam(1) }), // tomorrow
    });
    expect(response.status()).toBe(400);
    expect(errorFields(await response.json())).toContain('appliedDate');
  });

  test('API-APP-008 salary without currency is rejected', async ({ request }) => {
    const response = await request.post('/api/applications', {
      headers: user.headers,
      data: validApplication({ salary: 1000 }),
    });
    expect(response.status()).toBe(400);
    expect(errorFields(await response.json())).toContain('salaryCurrency');
  });

  test('API-APP-009 OTHER without platformOtherName is rejected', async ({ request }) => {
    const response = await request.post('/api/applications', {
      headers: user.headers,
      data: validApplication({ platform: 'OTHER' }),
    });
    expect(response.status()).toBe(400);
    expect(errorFields(await response.json())).toContain('platformOtherName');
  });

  test('API-APP-026 currency other than VND/USD is rejected', async ({ request }) => {
    const response = await request.post('/api/applications', {
      headers: user.headers,
      data: validApplication({ salary: 1000, salaryCurrency: 'XYZ' }),
    });
    // PRD: ISO currency code such as VND/USD. See OQ-19.
    expect(response.status()).toBe(400);
  });

  test('API-APP-028 salary with 13 digits is rejected', async ({ request }) => {
    const response = await request.post('/api/applications', {
      headers: user.headers,
      data: validApplication({ salary: 1234567890123, salaryCurrency: 'USD' }),
    });
    expect(response.status()).toBe(400);
    expect(errorFields(await response.json())).toContain('salary');
  });
});
