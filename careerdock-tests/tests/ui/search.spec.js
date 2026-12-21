// CDK-43: Search, filter and pagination in the browser (F03 Search Filter).
// Test data is made through the API first (fast), then checked in the UI.
const { test, expect } = require('@playwright/test');
const { ApplicationsPage } = require('../../pages/ApplicationsPage');
const { createUser, createApplication, dateInVietnam } = require('../../helpers/api');
const { LoginPage } = require('../../pages/AuthPages');

// The same 4 records as in the Excel file (F03 sheet, precondition)
const DATA = [
  {
    companyName: 'Google',
    jobTitle: 'Automation Tester',
    status: 'APPLIED',
    appliedDate: dateInVietnam(-10),
    platform: 'LINKEDIN',
    location: 'HCMC',
    notes: 'SecretKeywordInNotes',
  },
  {
    companyName: 'Grab',
    jobTitle: 'QA Engineer',
    status: 'INTERVIEW',
    appliedDate: dateInVietnam(-5),
    location: 'Hanoi',
  },
  {
    companyName: 'Shopee',
    jobTitle: 'Data Analyst',
    status: 'OFFER',
    appliedDate: dateInVietnam(-2),
  },
  {
    companyName: 'NAB',
    jobTitle: 'Software Tester',
    status: 'REJECTED',
    appliedDate: dateInVietnam(0),
  },
];

test.describe('Search and filter (UI)', () => {
  let apps;
  let user;

  test.beforeEach(async ({ page, request }) => {
    user = await createUser(request);
    for (const record of DATA) {
      await createApplication(request, user, record);
    }
    const loginPage = new LoginPage(page);
    await loginPage.open();
    await loginPage.login(user.username, user.password);
    apps = new ApplicationsPage(page);
    await expect(apps.rows).toHaveCount(4);
  });

  // =========================================================================
  // 1. KEYWORD SEARCH (TC-KEY-001 .. TC-KEY-008)
  // =========================================================================
  test('TC-KEY-001 search by part of company name', { tag: '@smoke' }, async () => {
    await apps.search.fill('goo');
    await expect(apps.rows).toHaveCount(1);
    await expect(apps.row('Google')).toBeVisible();
  });

  test('TC-KEY-002 search by part of job title', async () => {
    await apps.search.fill('tester');
    await expect(apps.rows).toHaveCount(2); // Google + NAB
  });

  test('TC-KEY-003 search is case-insensitive', async () => {
    await apps.search.fill('gOoGlE');
    await expect(apps.rows).toHaveCount(1);
    await expect(apps.row('Google')).toBeVisible();
  });

  test('TC-KEY-004 substring in the middle', async () => {
    await apps.search.fill('tomat'); // from "Automation Tester"
    await expect(apps.rows).toHaveCount(1);
    await expect(apps.row('Google')).toBeVisible();
  });

  test('TC-KEY-005 spaces only = no keyword', async () => {
    await apps.search.fill('   ');
    await expect(apps.rows).toHaveCount(4);
  });

  test('TC-KEY-006 keyword is trimmed', async () => {
    await apps.search.fill('  Google  ');
    await expect(apps.rows).toHaveCount(1);
    await expect(apps.row('Google')).toBeVisible();
  });

  test('TC-KEY-007 no match -> no-results texts', async ({ page }) => {
    await apps.search.fill('zzzz');
    await expect(apps.rows).toHaveCount(0);
    // Texts updated 15/12: BA decided the PRD follows the app text.
    await expect(page.getByRole('heading', { name: 'No applications found' })).toBeVisible();
    await expect(page.getByText('Try changing your search or filters.')).toBeVisible();
  });

  test('TC-KEY-008 notes, platform, location are not searched', async () => {
    await apps.search.fill('SecretKeywordInNotes');
    await expect(apps.rows).toHaveCount(0);

    await apps.search.fill('LinkedIn');
    await expect(apps.rows).toHaveCount(0);

    await apps.search.fill('Hanoi');
    await expect(apps.rows).toHaveCount(0);
  });

  // =========================================================================
  // 2. STATUS FILTER (TC-SF-001 .. TC-SF-005)
  // =========================================================================
  test('TC-SF-001 filter by each status', async ({ page, request }) => {
    // Add 1 IN_PROGRESS record so all 5 statuses exist
    await createApplication(request, user, {
      companyName: 'Tiki',
      jobTitle: 'Backend Dev',
      status: 'IN_PROGRESS',
      appliedDate: dateInVietnam(-1),
    });
    await page.reload();
    await expect(apps.rows).toHaveCount(5);

    const cases = [
      { label: 'Applied', expectedCompany: 'Google' },
      { label: 'In Progress', expectedCompany: 'Tiki' },
      { label: 'Interview', expectedCompany: 'Grab' },
      { label: 'Rejected', expectedCompany: 'NAB' },
      { label: 'Offer', expectedCompany: 'Shopee' },
    ];

    for (const c of cases) {
      await apps.statusFilter.selectOption({ label: c.label });
      await expect(apps.rows).toHaveCount(1);
      await expect(apps.row(c.expectedCompany)).toBeVisible();
    }
  });

  test('TC-SF-002 All statuses = no filter', async () => {
    await apps.statusFilter.selectOption({ label: 'Interview' });
    await expect(apps.rows).toHaveCount(1);

    await apps.statusFilter.selectOption({ label: 'All statuses' });
    await expect(apps.rows).toHaveCount(4);
  });

  test('TC-SF-003 keyword AND status', async () => {
    await apps.search.fill('tester');
    await apps.statusFilter.selectOption({ label: 'Rejected' });
    await expect(apps.rows).toHaveCount(1);
    await expect(apps.row('NAB')).toBeVisible();
  });

  test('TC-SF-004 clear status keeps keyword and date', async () => {
    await apps.search.fill('tester');
    await apps.appliedFrom.fill(dateInVietnam(-10));
    await apps.statusFilter.selectOption({ label: 'Rejected' });
    await expect(apps.rows).toHaveCount(1);

    await apps.statusFilter.selectOption({ label: 'All statuses' });
    await expect(apps.search).toHaveValue('tester');
    await expect(apps.appliedFrom).toHaveValue(dateInVietnam(-10));
    await expect(apps.rows).toHaveCount(2); // Google + NAB
  });

  test('TC-SF-005 status filter options', async () => {
    const options = await apps.statusFilter.locator('option').allTextContents();
    expect(options).toEqual(['All statuses', 'Applied', 'In Progress', 'Interview', 'Rejected', 'Offer']);
  });

  // =========================================================================
  // 3. DATE FILTER (TC-DT-001 .. TC-DT-007)
  // =========================================================================
  test('TC-DT-001 Applied From only (inclusive)', async () => {
    await apps.appliedFrom.fill(dateInVietnam(-5));
    await expect(apps.rows).toHaveCount(3); // Grab (-5), Shopee (-2), NAB (0)
  });

  test('TC-DT-002 Applied To only (inclusive)', async () => {
    await apps.appliedTo.fill(dateInVietnam(-5));
    await expect(apps.rows).toHaveCount(2); // Google (-10), Grab (-5)
  });

  test('TC-DT-003 date range is inclusive', { tag: '@smoke' }, async () => {
    await apps.appliedFrom.fill(dateInVietnam(-5));
    await apps.appliedTo.fill(dateInVietnam(-2));
    await expect(apps.rows).toHaveCount(2); // Grab + Shopee
  });

  test('TC-DT-004 From = To', async () => {
    await apps.appliedFrom.fill(dateInVietnam(-5));
    await apps.appliedTo.fill(dateInVietnam(-5));
    await expect(apps.rows).toHaveCount(1);
    await expect(apps.row('Grab')).toBeVisible();
  });

  test('TC-DT-005 From later than To -> error', async ({ page }) => {
    await apps.appliedFrom.fill(dateInVietnam(0));
    await apps.appliedTo.fill(dateInVietnam(-5));
    await expect(page.getByText('Applied From must be on or before Applied To.')).toBeVisible();
  });

  test('TC-DT-006 future date cannot be selected', async () => {
    const today = dateInVietnam(0);
    await expect(apps.appliedFrom).toHaveAttribute('max', today);
    await expect(apps.appliedTo).toHaveAttribute('max', today);
  });

  test('TC-DT-007 keyword AND status AND date', async () => {
    await apps.search.fill('tester');
    await apps.statusFilter.selectOption({ label: 'Applied' });
    await apps.appliedFrom.fill(dateInVietnam(-10));
    await apps.appliedTo.fill(dateInVietnam(-5));

    await expect(apps.rows).toHaveCount(1);
    await expect(apps.row('Google')).toBeVisible();
  });

  // =========================================================================
  // 4. CLEAR FILTERS (TC-CLR-001 .. TC-CLR-003)
  // =========================================================================
  test('TC-CLR-001 reset all filters', async ({ page }) => {
    await apps.search.fill('tester');
    await apps.statusFilter.selectOption({ label: 'Rejected' });
    await expect(apps.rows).toHaveCount(1);

    // Button label updated 15/12: BA decided the PRD follows the app ("Reset filters").
    const resetButton = page.getByRole('region', { name: 'Search and filter applications' }).getByRole('button', { name: 'Reset filters' });
    await resetButton.click();

    await expect(apps.search).toHaveValue('');
    await expect(apps.rows).toHaveCount(4);
  });

  test('TC-CLR-002 clear keyword only', async () => {
    await apps.search.fill('tester');
    await apps.statusFilter.selectOption({ label: 'Applied' });
    await expect(apps.rows).toHaveCount(1);

    await apps.search.fill('');
    await expect(apps.statusFilter).toHaveValue('APPLIED');
    await expect(apps.rows).toHaveCount(1);
    await expect(apps.row('Google')).toBeVisible();
  });

  test('TC-CLR-003 clear from no-results state', async ({ page }) => {
    await apps.search.fill('zzzz');
    await expect(page.getByRole('heading', { name: 'No applications found' })).toBeVisible();

    const resetButton = page.getByRole('region', { name: 'Search and filter applications' }).getByRole('button', { name: 'Reset filters' });
    await resetButton.click();

    await expect(apps.search).toHaveValue('');
    await expect(apps.rows).toHaveCount(4);
  });
});

// =========================================================================
// 5. PAGINATION (TC-PG-001 .. TC-PG-009)
// =========================================================================
test.describe('Pagination (UI)', () => {
  async function loginWithRecords(page, request, count, extraFn) {
    const user = await createUser(request);
    for (let i = 1; i <= count; i += 1) {
      const extra = extraFn ? extraFn(i) : {};
      await createApplication(request, user, {
        companyName: `Company_${String(i).padStart(2, '0')}`,
        jobTitle: 'QA Engineer',
        ...extra,
      });
    }
    const loginPage = new LoginPage(page);
    await loginPage.open();
    await loginPage.login(user.username, user.password);
    return new ApplicationsPage(page);
  }

  test('TC-PG-001 5 records: one page', async ({ page, request }) => {
    const apps = await loginWithRecords(page, request, 5);
    await expect(apps.rows).toHaveCount(5);
    await expect(page.getByRole('button', { name: /next/i })).toHaveCount(0);
  });

  test('TC-PG-002 6 records -> page 1 has 5 rows, page 2 has 1', async ({ page, request }) => {
    const apps = await loginWithRecords(page, request, 6);
    await expect(apps.rows).toHaveCount(5);
    await page.getByRole('button', { name: /next/i }).click();
    await expect(apps.rows).toHaveCount(1);
  });

  test('TC-PG-003 Previous disabled on first page', async ({ page, request }) => {
    const apps = await loginWithRecords(page, request, 6);
    await expect(apps.rows).toHaveCount(5);
    await expect(page.getByRole('button', { name: /previous/i })).toBeDisabled();
  });

  test('TC-PG-004 Next disabled on last page', async ({ page, request }) => {
    const apps = await loginWithRecords(page, request, 6);
    await page.getByRole('button', { name: /next/i }).click();
    await expect(apps.rows).toHaveCount(1);
    await expect(page.getByRole('button', { name: /next/i })).toBeDisabled();
  });

  test('TC-PG-005 max 3 page buttons, window moves', async ({ page, request }) => {
    // 25 records -> 5 pages (5 per page)
    await loginWithRecords(page, request, 25);

    const pageButtons = page.getByRole('button', { name: /^Page \d+$|^\d+$/ });
    await expect(pageButtons).toHaveCount(3);
    await expect(pageButtons.nth(0)).toHaveText('1');
    await expect(pageButtons.nth(1)).toHaveText('2');
    await expect(pageButtons.nth(2)).toHaveText('3');

    // Move to page 3 -> window shifts to 2, 3, 4
    await pageButtons.nth(2).click();
    await expect(pageButtons).toHaveCount(3);
    await expect(pageButtons.nth(0)).toHaveText('2');
    await expect(pageButtons.nth(1)).toHaveText('3');
    await expect(pageButtons.nth(2)).toHaveText('4');
  });

  test('TC-PG-006 new filter resets to page 1', async ({ page, request }) => {
    const apps = await loginWithRecords(page, request, 10);
    await page.getByRole('button', { name: /next/i }).click();
    await expect(page.getByRole('button', { name: /previous/i })).toBeEnabled();

    await apps.search.fill('Company_');
    await expect(page.getByRole('button', { name: /previous/i })).toBeDisabled();
  });

  test('TC-PG-007 filter reduces pages below current page', async ({ page, request }) => {
    const apps = await loginWithRecords(page, request, 10, (i) => ({
      status: i === 1 ? 'OFFER' : 'APPLIED',
    }));
    await page.getByRole('button', { name: /next/i }).click();
    await expect(page.getByRole('button', { name: /previous/i })).toBeEnabled();

    // Filter to Offer -> only 1 record exists (1 page total)
    await apps.statusFilter.selectOption({ label: 'Offer' });
    await expect(apps.rows).toHaveCount(1);
    await expect(apps.row('Company_01')).toBeVisible();
  });

  test('TC-PG-008 no pagination for empty result', async ({ page, request }) => {
    const apps = await loginWithRecords(page, request, 6);
    await apps.search.fill('DoesNotExistCorp');

    await expect(apps.rows).toHaveCount(0);
    await expect(page.getByRole('button', { name: /next/i })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /previous/i })).toHaveCount(0);
  });

  test('TC-PG-009 filters stay when changing page', async ({ page, request }) => {
    const apps = await loginWithRecords(page, request, 7, () => ({
      status: 'INTERVIEW',
    }));
    await apps.statusFilter.selectOption({ label: 'Interview' });
    await expect(apps.rows).toHaveCount(5);

    await page.getByRole('button', { name: /next/i }).click();
    await expect(apps.rows).toHaveCount(2);
    await expect(apps.statusFilter).toHaveValue('INTERVIEW');
  });
});