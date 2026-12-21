// CDK-38: Job application CRUD in the browser (F02 Applications).
const { test, expect } = require('@playwright/test');
const { ApplicationsPage } = require('../../pages/ApplicationsPage');
const { newUserLoggedIn } = require('../../helpers/ui');
const { createUser, createApplication, dateInVietnam } = require('../../helpers/api');

// Format date as shown in UI (e.g. '14 Dec 2026')
function displayDateInVietnam(offsetDays = 0) {
  const iso = dateInVietnam(offsetDays);
  const [year, month, day] = iso.split('-').map(Number);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${day} ${months[month - 1]} ${year}`;
}

test.describe('Applications (UI)', () => {
  let apps;
  let user;

  // Before each test: new user, logged in, on the Applications page
  test.beforeEach(async ({ page, request }) => {
    user = await newUserLoggedIn(page, request);
    apps = new ApplicationsPage(page);
  });

  // =========================================================================
  // 1. CREATE (TC-CRE-001 .. TC-CRE-044)
  // =========================================================================
  test.describe('Create', () => {
    test('TC-CRE-001 create with required fields', { tag: '@smoke' }, async () => {
      await apps.createApplication('Google', 'Automation Tester');

      await expect(apps.toasts.filter({ hasText: 'Application created.' })).toBeVisible();
      await expect(apps.row('Google')).toContainText('Automation Tester');
      await expect(apps.row('Google')).toContainText('Applied');
    });

    test('TC-CRE-002 create with all fields -> detail shows every value', async ({ page }) => {
      await apps.addButton.click();
      const form = apps.form();
      await form.companyName.fill('Acme Corp');
      await form.jobTitle.fill('Senior QA');
      await form.platform.selectOption({ label: 'LinkedIn' });
      await form.jobUrl.fill('https://example.com/job');
      await form.appliedDate.fill(dateInVietnam(-1));
      await form.status.selectOption({ label: 'Interview' });
      await form.location.fill('Ho Chi Minh City');
      await form.salary.fill('1500.50');
      await form.currency.selectOption({ label: 'USD' });
      await form.notes.fill('Referral');
      await form.save.click();

      await expect(apps.toasts.filter({ hasText: 'Application created.' })).toBeVisible();
      await apps.row('Acme Corp').getByRole('link', { name: 'View Acme Corp' }).click();

      await expect(page.getByRole('definition').filter({ hasText: 'Acme Corp' })).toBeVisible();
      await expect(page.getByRole('definition').filter({ hasText: 'Senior QA' })).toBeVisible();
      await expect(page.getByRole('definition').filter({ hasText: 'LinkedIn' })).toBeVisible();
      await expect(page.getByRole('definition').filter({ hasText: displayDateInVietnam(-1) })).toBeVisible();
      await expect(page.getByRole('definition').filter({ hasText: 'Ho Chi Minh City' })).toBeVisible();
      await expect(page.getByRole('definition').filter({ hasText: /1,?500\.5/ })).toBeVisible();
      await expect(page.getByRole('definition').filter({ hasText: 'USD' })).toBeVisible();
      await expect(page.locator('a[href="https://example.com/job"]')).toBeVisible();
      await expect(page.getByText('Referral')).toBeVisible();
    });

    test('TC-CRE-003 form default values', async () => {
      await apps.addButton.click();
      const form = apps.form();
      await expect(form.companyName).toHaveValue('');
      await expect(form.appliedDate).toHaveValue(dateInVietnam());
      await expect(form.status).toHaveValue('APPLIED');
    });

    test('TC-CRE-004 form clears old values and errors when reopened', async () => {
      await apps.addButton.click();
      const form = apps.form();
      await form.jobTitle.fill('Temp Title');
      await form.save.click();
      await expect(form.dialog).toContainText('Company name is required (1–150 characters).');

      await form.cancel.click();
      await apps.addButton.click();

      await expect(form.companyName).toHaveValue('');
      await expect(form.jobTitle).toHaveValue('');
      await expect(form.dialog).not.toContainText('Company name is required (1–150 characters).');
    });

    test('TC-CRE-005 company name blank -> error', async () => {
      await apps.addButton.click();
      const form = apps.form();
      await form.jobTitle.fill('QA');
      await form.save.click();

      await expect(form.dialog).toContainText('Company name is required (1–150 characters).');
      await expect(form.dialog).toBeVisible();
    });

    test('TC-CRE-006 company name whitespace only -> error', async () => {
      await apps.addButton.click();
      const form = apps.form();
      await form.companyName.fill('   ');
      await form.jobTitle.fill('QA');
      await form.save.click();

      await expect(form.dialog).toContainText('Company name is required (1–150 characters).');
    });

    test('TC-CRE-007 company name 150 characters (max) -> created', async () => {
      const longCompany = 'C'.repeat(150);
      await apps.createApplication(longCompany, 'QA');

      await expect(apps.toasts.filter({ hasText: 'Application created.' })).toBeVisible();
    });

    test('TC-CRE-008 company name 151 characters -> error', async () => {
      await apps.addButton.click();
      const form = apps.form();
      await form.companyName.fill('C'.repeat(151));
      await form.jobTitle.fill('QA');
      await form.save.click();

      await expect(form.dialog).toContainText('Company name is required (1–150 characters).');
    });

    test('TC-CRE-009 job title blank -> error', async () => {
      await apps.addButton.click();
      const form = apps.form();
      await form.companyName.fill('Google');
      await form.save.click();

      await expect(form.dialog).toContainText('Job title is required (1–150 characters).');
    });

    test('TC-CRE-010 job title 1 character (min) -> created', async () => {
      await apps.createApplication('Google', 'Q');

      await expect(apps.toasts.filter({ hasText: 'Application created.' })).toBeVisible();
      await expect(apps.row('Google')).toContainText('Q');
    });

    test('TC-CRE-011 job title 151 characters -> error', async () => {
      await apps.addButton.click();
      const form = apps.form();
      await form.companyName.fill('Google');
      await form.jobTitle.fill('J'.repeat(151));
      await form.save.click();

      await expect(form.dialog).toContainText('Job title is required (1–150 characters).');
    });

    test('TC-CRE-012 select Other shows Other platform name field', async () => {
      await apps.addButton.click();
      const form = apps.form();
      await form.platform.selectOption({ label: 'Other' });

      await expect(form.platformOtherName).toBeVisible();
    });

    test('TC-CRE-013 change Other to LinkedIn hides the Other platform field', async () => {
      await apps.addButton.click();
      const form = apps.form();
      await form.platform.selectOption({ label: 'Other' });
      await expect(form.platformOtherName).toBeVisible();

      await form.platform.selectOption({ label: 'LinkedIn' });
      await expect(form.platformOtherName).toHaveCount(0);
    });

    test('TC-CRE-014 Other with blank platform name -> error', async () => {
      await apps.addButton.click();
      const form = apps.form();
      await form.companyName.fill('Google');
      await form.jobTitle.fill('QA');
      await form.platform.selectOption({ label: 'Other' });
      await form.save.click();

      await expect(form.dialog).toContainText('Enter an other platform name (1–80 characters).');
    });

    test('TC-CRE-015 Other platform name 80 characters (max) -> created', async () => {
      await apps.addButton.click();
      const form = apps.form();
      await form.companyName.fill('Google');
      await form.jobTitle.fill('QA');
      await form.platform.selectOption({ label: 'Other' });
      await form.platformOtherName.fill('P'.repeat(80));
      await form.save.click();

      await expect(apps.toasts.filter({ hasText: 'Application created.' })).toBeVisible();
    });

    test('TC-CRE-016 Other platform name 81 characters -> error', async () => {
      await apps.addButton.click();
      const form = apps.form();
      await form.companyName.fill('Google');
      await form.jobTitle.fill('QA');
      await form.platform.selectOption({ label: 'Other' });
      await form.platformOtherName.fill('P'.repeat(81));
      await form.save.click();

      await expect(form.dialog).toContainText('Enter an other platform name (1–80 characters).');
    });

    test('TC-CRE-017 invalid URL format -> error', async () => {
      await apps.addButton.click();
      const form = apps.form();
      await form.companyName.fill('Google');
      await form.jobTitle.fill('QA');
      await form.jobUrl.fill('htp:/bad-url');
      await form.save.click();

      await expect(form.dialog).toContainText('Enter a valid http:// or https:// URL (max 2048 characters).');
    });

    test('TC-CRE-018 javascript: URL is rejected', async () => {
      await apps.addButton.click();
      const form = apps.form();
      await form.companyName.fill('Google');
      await form.jobTitle.fill('QA');
      await form.jobUrl.fill('javascript:alert(1)');
      await form.save.click();

      await expect(form.dialog).toContainText('Enter a valid http:// or https:// URL (max 2048 characters).');
    });

    test('TC-CRE-019 job URL blank is allowed', async () => {
      await apps.addButton.click();
      const form = apps.form();
      await form.companyName.fill('Google');
      await form.jobTitle.fill('QA');
      await form.jobUrl.fill('');
      await form.save.click();

      await expect(apps.toasts.filter({ hasText: 'Application created.' })).toBeVisible();
    });

    test('TC-CRE-020 valid https URL -> created and shown on detail', async ({ page }) => {
      await apps.addButton.click();
      const form = apps.form();
      await form.companyName.fill('Google');
      await form.jobTitle.fill('QA');
      await form.jobUrl.fill('https://example.com/job/1');
      await form.save.click();

      await expect(apps.toasts.filter({ hasText: 'Application created.' })).toBeVisible();
      await apps.row('Google').getByRole('link', { name: 'View Google' }).click();
      await expect(page.locator('a[href="https://example.com/job/1"]')).toBeVisible();
    });

    test('TC-CRE-021 job URL 2048 characters (max) -> created', async () => {
      await apps.addButton.click();
      const form = apps.form();
      await form.companyName.fill('Google');
      await form.jobTitle.fill('QA');
      await form.jobUrl.fill('https://e.com/' + 'a'.repeat(2048 - 14));
      await form.save.click();

      await expect(apps.toasts.filter({ hasText: 'Application created.' })).toBeVisible();
    });

    test('TC-CRE-022 job URL 2049 characters -> error', async () => {
      await apps.addButton.click();
      const form = apps.form();
      await form.companyName.fill('Google');
      await form.jobTitle.fill('QA');
      await form.jobUrl.fill('https://e.com/' + 'a'.repeat(2049 - 14));
      await form.save.click();

      await expect(form.dialog).toContainText('Enter a valid http:// or https:// URL (max 2048 characters).');
    });

    test('TC-CRE-023 applied date in the future', async () => {
      await apps.addButton.click();
      const form = apps.form();
      await form.companyName.fill('Google');
      await form.jobTitle.fill('Tester');
      await form.appliedDate.fill(dateInVietnam(1)); // tomorrow
      await form.save.click();

      await expect(form.dialog).toContainText('Applied date cannot be in the future.');
    });

    test('TC-CRE-024 applied date blank -> required error', async () => {
      await apps.addButton.click();
      const form = apps.form();
      await form.companyName.fill('Google');
      await form.jobTitle.fill('QA');
      await form.appliedDate.fill('');
      await form.save.click();

      await expect(form.dialog).toContainText('Applied date is required.');
    });

    test('TC-CRE-025 applied date today (max) -> created', async () => {
      await apps.addButton.click();
      const form = apps.form();
      await form.companyName.fill('Google');
      await form.jobTitle.fill('QA');
      await form.appliedDate.fill(dateInVietnam(0));
      await form.save.click();

      await expect(apps.toasts.filter({ hasText: 'Application created.' })).toBeVisible();
    });

    test('TC-CRE-026 status not changed -> default Applied', async () => {
      await apps.createApplication('Google', 'QA');

      await expect(apps.row('Google')).toContainText('Applied');
    });

    test('TC-CRE-027 status dropdown has only allowed values', async () => {
      await apps.addButton.click();
      const form = apps.form();
      const options = await form.status.locator('option').allTextContents();

      expect(options).toEqual(['Applied', 'In Progress', 'Interview', 'Rejected', 'Offer']);
    });

    test('TC-CRE-028 location 120 characters (max) -> created', async () => {
      await apps.addButton.click();
      const form = apps.form();
      await form.companyName.fill('Google');
      await form.jobTitle.fill('QA');
      await form.location.fill('L'.repeat(120));
      await form.save.click();

      await expect(apps.toasts.filter({ hasText: 'Application created.' })).toBeVisible();
    });

    test('TC-CRE-029 location 121 characters -> error', async () => {
      await apps.addButton.click();
      const form = apps.form();
      await form.companyName.fill('Google');
      await form.jobTitle.fill('QA');
      await form.location.fill('L'.repeat(121));
      await form.save.click();

      await expect(form.dialog).toContainText('Location must be 120 characters or fewer.');
    });

    test('TC-CRE-030 negative salary -> error', async () => {
      await apps.addButton.click();
      const form = apps.form();
      await form.companyName.fill('Google');
      await form.jobTitle.fill('QA');
      await form.salary.fill('-100');
      await form.currency.selectOption({ label: 'USD' });
      await form.save.click();

      await expect(form.dialog).toContainText('Enter a non-negative amount with up to 2 decimal places.');
    });

    test('TC-CRE-031 alphabetic salary -> error', async () => {
      await apps.addButton.click();
      const form = apps.form();
      await form.companyName.fill('Google');
      await form.jobTitle.fill('QA');
      await form.salary.fill('abc');
      await form.save.click();

      await expect(form.dialog).toContainText('Enter a non-negative amount with up to 2 decimal places.');
    });

    test('TC-CRE-032 salary with 3 decimals -> error', async () => {
      await apps.addButton.click();
      const form = apps.form();
      await form.companyName.fill('Google');
      await form.jobTitle.fill('QA');
      await form.salary.fill('1000.123');
      await form.currency.selectOption({ label: 'VND' });
      await form.save.click();

      await expect(form.dialog).toContainText('Enter a non-negative amount with up to 2 decimal places.');
    });

    test('TC-CRE-033 salary with 2 decimals -> created', async () => {
      await apps.addButton.click();
      const form = apps.form();
      await form.companyName.fill('Google');
      await form.jobTitle.fill('QA');
      await form.salary.fill('1000.12');
      await form.currency.selectOption({ label: 'VND' });
      await form.save.click();

      await expect(apps.toasts.filter({ hasText: 'Application created.' })).toBeVisible();
    });

    test('TC-CRE-034 salary 0 -> created', async () => {
      await apps.addButton.click();
      const form = apps.form();
      await form.companyName.fill('Google');
      await form.jobTitle.fill('QA');
      await form.salary.fill('0');
      await form.currency.selectOption({ label: 'USD' });
      await form.save.click();

      await expect(apps.toasts.filter({ hasText: 'Application created.' })).toBeVisible();
    });

    test('TC-CRE-035 salary without currency -> error', async () => {
      await apps.addButton.click();
      const form = apps.form();
      await form.companyName.fill('Google');
      await form.jobTitle.fill('QA');
      await form.salary.fill('1000');
      await form.save.click();

      await expect(form.dialog).toContainText('Select a currency when salary is provided.');
    });

    test('TC-CRE-036 clear salary clears currency', async () => {
      await apps.addButton.click();
      const form = apps.form();
      await form.salary.fill('1000');
      await form.currency.selectOption({ label: 'USD' });
      await expect(form.currency).toHaveValue('USD');

      await form.salary.fill('');
      await expect(form.currency).toHaveValue('');
    });

    test('TC-CRE-037 notes 2000 characters (max) -> counter shows 2000 and created', async () => {
      await apps.addButton.click();
      const form = apps.form();
      await form.companyName.fill('Google');
      await form.jobTitle.fill('QA');
      await form.notes.fill('n'.repeat(2000));
      await expect(form.dialog).toContainText('2000 / 2000');
      await form.save.click();

      await expect(apps.toasts.filter({ hasText: 'Application created.' })).toBeVisible();
    });

    test('TC-CRE-038 notes 2001 characters -> error', async () => {
      await apps.addButton.click();
      const form = apps.form();
      await form.companyName.fill('Google');
      await form.jobTitle.fill('QA');
      await form.notes.fill('n'.repeat(2001));
      await form.save.click();

      await expect(form.dialog).toContainText('Notes must be 2000 characters or fewer.');
    });

    test('TC-CRE-039 notes live character counter updates while typing', async () => {
      await apps.addButton.click();
      const form = apps.form();
      await expect(form.dialog).toContainText('0 / 2000');

      await form.notes.fill('Hello');
      await expect(form.dialog).toContainText('5 / 2000');
    });

    test('TC-CRE-040 many invalid fields -> all errors at once', async () => {
      await apps.addButton.click();
      const form = apps.form();
      await form.jobUrl.fill('javascript:alert(1)');
      await form.salary.fill('-100');
      await form.save.click();

      await expect(form.dialog).toContainText('Company name is required (1–150 characters).');
      await expect(form.dialog).toContainText('Job title is required (1–150 characters).');
      await expect(form.dialog).toContainText('Enter a valid http:// or https:// URL (max 2048 characters).');
      await expect(form.dialog).toContainText('Enter a non-negative amount with up to 2 decimal places.');
      // The form stays open: nothing was saved
      await expect(form.dialog).toBeVisible();
    });

    test('TC-CRE-041 same company and title twice is allowed', async () => {
      await apps.createApplication('Google', 'Tester');
      await expect(apps.toasts.filter({ hasText: 'Application created.' })).toBeVisible();

      await apps.createApplication('Google', 'Tester');
      await expect(apps.rows.filter({ hasText: 'Google' })).toHaveCount(2);
    });

    test('TC-CRE-042 after create, list goes to page 1 with new record', async ({ page, request }) => {
      // Arrange: create 6 applications via API so there are 2 pages (page size = 5)
      for (let i = 1; i <= 6; i++) {
        await createApplication(request, user, {
          companyName: `OldCorp_${i}`,
          jobTitle: 'Dev',
          appliedDate: dateInVietnam(-2),
        });
      }
      await page.reload();

      // Navigate to page 2
      await page.getByRole('button', { name: /Next/i }).click();
      await expect(apps.rows).toHaveCount(1);

      // Act: create a new application via UI
      await apps.createApplication('BrandNewCorp', 'QA Lead');

      // Assert: list returns to page 1 and shows the new record at the top
      await expect(apps.row('BrandNewCorp')).toBeVisible();
      await expect(apps.rows.nth(0)).toContainText('BrandNewCorp');
    });

    test('TC-CRE-043 very large salary (13 digits) -> API error shown under Salary', async () => {
      await apps.addButton.click();
      const form = apps.form();
      await form.companyName.fill('Google');
      await form.jobTitle.fill('QA');
      await form.salary.fill('1234567890123');
      await form.currency.selectOption({ label: 'USD' });
      await form.save.click();

      // UI passes client-side regex, API rejects with 400 and field error shows in form
      await expect(form.dialog).toBeVisible();
      await expect(form.errors.filter({ hasText: /salary|12|amount|digit|number/i }).first()).toBeVisible();
    });

    test('TC-CRE-044 extra platform shortcut (Facebook) -> saved and shown on detail', async ({ page }) => {
      await apps.addButton.click();
      const form = apps.form();
      await form.companyName.fill('Meta');
      await form.jobTitle.fill('QA');
      await form.platform.selectOption({ label: 'Facebook' });
      await form.save.click();

      await expect(apps.toasts.filter({ hasText: 'Application created.' })).toBeVisible();
      await apps.row('Meta').getByRole('link', { name: 'View Meta' }).click();
      await expect(page.getByRole('definition').filter({ hasText: 'Facebook' })).toBeVisible();
    });
  });

  // =========================================================================
  // 2. READ (TC-RD-001 .. TC-RD-008)
  // =========================================================================
  test.describe('Read', () => {
    test('TC-RD-001 empty state for a new user', async ({ page }) => {
      await expect(page.getByRole('heading', { name: 'No applications yet' })).toBeVisible();
      await expect(page.getByText("Start by adding the first opportunity you're pursuing.")).toBeVisible();
      await expect(page.getByRole('button', { name: 'Add your first application' })).toBeVisible();
    });

    test('TC-RD-002 empty state button opens Add application form', async ({ page }) => {
      await page.getByRole('button', { name: 'Add your first application' }).click();
      await expect(apps.form().dialog).toBeVisible();
    });

    test('TC-RD-003 list columns match expected headers', async ({ page, request }) => {
      await createApplication(request, user, { companyName: 'Google', jobTitle: 'QA' });
      await page.reload();

      for (const col of ['Company / Position', 'Platform', 'Applied date', 'Status', 'Location', 'Actions']) {
        await expect(apps.listRegion.getByText(col, { exact: false }).first()).toBeVisible();
      }
    });

    test('TC-RD-004 detail page shows saved values', { tag: '@smoke' }, async ({ page }) => {
      await apps.createApplication('Google', 'Automation Tester');
      await apps.row('Google').getByRole('link', { name: 'View Google' }).click();

      await expect(page).toHaveURL(/\/applications\/\d+$/);
      await expect(page.getByRole('heading', { name: 'Google', level: 1 })).toBeVisible();
      await expect(page.getByRole('definition').filter({ hasText: 'Automation Tester' })).toBeVisible();
    });

    test('TC-RD-005 default order: applied date newest first', async ({ page, request }) => {
      await createApplication(request, user, { companyName: 'OldestCo', appliedDate: dateInVietnam(-2) });
      await createApplication(request, user, { companyName: 'NewestCo', appliedDate: dateInVietnam(0) });
      await createApplication(request, user, { companyName: 'MiddleCo', appliedDate: dateInVietnam(-1) });
      await page.reload();

      await expect(apps.rows.nth(0)).toContainText('NewestCo');
      await expect(apps.rows.nth(1)).toContainText('MiddleCo');
      await expect(apps.rows.nth(2)).toContainText('OldestCo');
    });

    test('TC-RD-006 same applied date: newest created first', async ({ page, request }) => {
      const sameDate = dateInVietnam(0);
      await createApplication(request, user, { companyName: 'CompanyX', appliedDate: sameDate });
      await createApplication(request, user, { companyName: 'CompanyY', appliedDate: sameDate });
      await page.reload();

      await expect(apps.rows.nth(0)).toContainText('CompanyY');
      await expect(apps.rows.nth(1)).toContainText('CompanyX');
    });

    test('TC-RD-007 User B cannot see User A record', async ({ page, request }) => {
      // User A creates a record
      const userA = await createUser(request);
      await createApplication(request, userA, { companyName: 'SecretUserACorp', jobTitle: 'QA' });

      // Current logged-in user (User B) searches for User A's company
      await apps.search.fill('SecretUserACorp');
      await expect(apps.row('SecretUserACorp')).toHaveCount(0);
    });

    test('TC-RD-008 open detail of non-existent ID shows not-found state', async ({ page }) => {
      await page.goto('/applications/999999');

      await expect(page.getByText(/not found|does not exist/i)).toBeVisible();
    });
  });

  // =========================================================================
  // 3. UPDATE (TC-UPD-001 .. TC-UPD-008)
  // =========================================================================
  test.describe('Update', () => {
    test('TC-UPD-001 edit job title', { tag: '@smoke' }, async () => {
      await apps.createApplication('Google', 'Automation Tester');
      await apps.row('Google').getByRole('button', { name: 'Edit Google' }).click();
      const form = apps.form();
      await expect(form.jobTitle).toHaveValue('Automation Tester'); // TC-UPD-002: form is prefilled
      await form.jobTitle.fill('QA Engineer');
      await form.save.click();

      await expect(apps.toasts.filter({ hasText: 'Application updated.' })).toBeVisible();
      await expect(apps.row('Google')).toContainText('QA Engineer');
    });

    test('TC-UPD-003 change one field keeps other fields unchanged', async ({ page, request }) => {
      await createApplication(request, user, {
        companyName: 'Google',
        jobTitle: 'QA Engineer',
        location: 'Hanoi',
        notes: 'Keep this note',
      });
      await page.reload();

      await apps.row('Google').getByRole('button', { name: 'Edit Google' }).click();
      const form = apps.form();
      await form.location.fill('Ho Chi Minh City');
      await form.save.click();

      await expect(apps.toasts.filter({ hasText: 'Application updated.' })).toBeVisible();
      await apps.row('Google').getByRole('link', { name: 'View Google' }).click();

      await expect(page.getByRole('definition').filter({ hasText: 'Ho Chi Minh City' })).toBeVisible();
      await expect(page.getByRole('definition').filter({ hasText: 'QA Engineer' })).toBeVisible();
      await expect(page.getByText('Keep this note')).toBeVisible();
    });

    test('TC-UPD-004 clear company name on edit -> error and record unchanged', async ({ page }) => {
      await apps.createApplication('Google', 'QA Engineer');
      await apps.row('Google').getByRole('button', { name: 'Edit Google' }).click();
      const form = apps.form();
      await form.companyName.fill('');
      await form.save.click();

      await expect(form.dialog).toContainText('Company name is required (1–150 characters).');
      await form.cancel.click();
      await expect(apps.row('Google')).toBeVisible();
    });

    test('TC-UPD-005 invalid URL on edit -> error and old URL kept', async ({ page, request }) => {
      await createApplication(request, user, {
        companyName: 'Google',
        jobTitle: 'QA',
        jobUrl: 'https://valid.example.com',
      });
      await page.reload();

      await apps.row('Google').getByRole('button', { name: 'Edit Google' }).click();
      const form = apps.form();
      await form.jobUrl.fill('htp:/x');
      await form.save.click();

      await expect(form.dialog).toContainText('Enter a valid http:// or https:// URL (max 2048 characters).');
      await form.cancel.click();

      await apps.row('Google').getByRole('link', { name: 'View Google' }).click();
      await expect(page.locator('a[href="https://valid.example.com"]')).toBeVisible();
    });

    test('TC-UPD-006 future date on edit -> error and old date kept', async ({ page, request }) => {
      await createApplication(request, user, {
        companyName: 'Google',
        jobTitle: 'QA',
        appliedDate: dateInVietnam(-1),
      });
      await page.reload();

      await apps.row('Google').getByRole('button', { name: 'Edit Google' }).click();
      const form = apps.form();
      await form.appliedDate.fill(dateInVietnam(1));
      await form.save.click();

      await expect(form.dialog).toContainText('Applied date cannot be in the future.');
      await form.cancel.click();
      await expect(apps.row('Google')).toContainText(displayDateInVietnam(-1));
    });

    test('TC-UPD-007 clear an optional field on purpose saves empty value', async ({ page, request }) => {
      await createApplication(request, user, {
        companyName: 'Google',
        jobTitle: 'QA',
        location: 'Da Nang',
      });
      await page.reload();

      await apps.row('Google').getByRole('button', { name: 'Edit Google' }).click();
      const form = apps.form();
      await form.location.fill('');
      await form.save.click();

      await expect(apps.toasts.filter({ hasText: 'Application updated.' })).toBeVisible();
      await apps.row('Google').getByRole('link', { name: 'View Google' }).click();
      await expect(page.getByRole('definition').filter({ hasText: 'Da Nang' })).toHaveCount(0);
    });

    test('TC-UPD-008 Created At does not change on edit', async ({ page, request }) => {
      const created = await createApplication(request, user, { companyName: 'Google', jobTitle: 'QA' });
      await page.goto(`/applications/${created.id}`);

      const createdTextBefore = await page
        .locator('dt', { hasText: /^Created$/ })
        .locator('+ dd')
        .textContent();

      await page.getByRole('button', { name: 'Edit application' }).click();
      const form = apps.form();
      await form.jobTitle.fill('Senior QA');
      await form.save.click();

      await expect(apps.toasts.filter({ hasText: 'Application updated.' })).toBeVisible();
      const createdTextAfter = await page
        .locator('dt', { hasText: /^Created$/ })
        .locator('+ dd')
        .textContent();

      expect(createdTextAfter).toBe(createdTextBefore);
    });
  });

  // =========================================================================
  // 4. STATUS UPDATE (TC-STA-001 .. TC-STA-004)
  // =========================================================================
  test.describe('Status update', () => {
    test('TC-STA-001 status menu options show all 5 statuses with Applied selected', async () => {
      await apps.createApplication('Google', 'Automation Tester');
      const statusSelect = apps.row('Google').getByRole('combobox', { name: /Status of Google/ });

      await expect(statusSelect).toHaveValue('APPLIED');
      const options = await statusSelect.locator('option').allTextContents();
      expect(options).toEqual(['Applied', 'In Progress', 'Interview', 'Rejected', 'Offer']);
    });

    test('TC-STA-002 change status from the list', { tag: '@smoke' }, async () => {
      await apps.createApplication('Google', 'Automation Tester');
      await apps.row('Google').getByRole('combobox', { name: /Status of Google/ }).selectOption({ label: 'Interview' });

      await expect(apps.toasts.filter({ hasText: 'Application status updated.' })).toBeVisible();
      // E2E-02: the Interview filter shows the record
      await apps.statusFilter.selectOption({ label: 'Interview' });
      await expect(apps.row('Google')).toBeVisible();
    });

    test('TC-STA-003 changing status keeps other fields unchanged', async ({ page, request }) => {
      await createApplication(request, user, {
        companyName: 'Google',
        jobTitle: 'QA Lead',
        location: 'HCMC',
        notes: 'Initial note',
      });
      await page.reload();

      await apps.row('Google').getByRole('combobox', { name: /Status of Google/ }).selectOption({ label: 'Offer' });
      await expect(apps.toasts.filter({ hasText: 'Application status updated.' })).toBeVisible();

      await apps.row('Google').getByRole('link', { name: 'View Google' }).click();
      await expect(page.getByRole('definition').filter({ hasText: 'QA Lead' })).toBeVisible();
      await expect(page.getByRole('definition').filter({ hasText: 'HCMC' })).toBeVisible();
      await expect(page.getByText('Initial note')).toBeVisible();
    });

    test('TC-STA-004 changing status updates Last updated timestamp', async ({ page, request }) => {
      const created = await createApplication(request, user, { companyName: 'Google', jobTitle: 'QA' });
      await page.reload();

      // Wait briefly so the updatedAt timestamp differs from createdAt
      await page.waitForTimeout(1100);
      await apps.row('Google').getByRole('combobox', { name: /Status of Google/ }).selectOption({ label: 'Interview' });
      await expect(apps.toasts.filter({ hasText: 'Application status updated.' })).toBeVisible();

      const updatedResp = await request.get(`/api/applications/${created.id}`, { headers: user.headers });
      const updated = await updatedResp.json();
      expect(new Date(updated.updatedAt).getTime()).toBeGreaterThan(new Date(created.updatedAt).getTime());
    });
  });

  // =========================================================================
  // 5. DELETE (TC-DEL-001 .. TC-DEL-007)
  // =========================================================================
  test.describe('Delete', () => {
    test('TC-DEL-001/002 delete with confirmation', { tag: '@smoke' }, async ({ page }) => {
      await apps.createApplication('Google', 'Automation Tester');
      await apps.row('Google').getByRole('button', { name: 'Delete Google' }).click();

      const dialog = page.getByRole('dialog', { name: 'Delete application?' });
      await expect(dialog).toContainText('Google — Automation Tester');
      await dialog.getByRole('button', { name: 'Delete application' }).click();

      await expect(apps.toasts.filter({ hasText: 'Application deleted.' })).toBeVisible();
      await expect(apps.row('Google')).toHaveCount(0);
    });

    test('TC-DEL-003 cancel delete keeps the record', async ({ page }) => {
      await apps.createApplication('Google', 'Automation Tester');
      await apps.row('Google').getByRole('button', { name: 'Delete Google' }).click();
      await page.getByRole('dialog', { name: 'Delete application?' }).getByRole('button', { name: 'Cancel' }).click();

      await expect(apps.row('Google')).toHaveCount(1);
    });

    test('TC-DEL-004 close delete dialog without choice keeps record and shows no toast', async ({ page }) => {
      await apps.createApplication('Google', 'Automation Tester');
      // Dismiss the creation toast first
      await expect(apps.toasts.filter({ hasText: 'Application created.' })).toBeVisible();

      await apps.row('Google').getByRole('button', { name: 'Delete Google' }).click();
      const dialog = page.getByRole('dialog', { name: 'Delete application?' });
      await dialog.getByRole('button', { name: 'Close' }).click();

      await expect(dialog).toHaveCount(0);
      await expect(apps.row('Google')).toHaveCount(1);
      await expect(apps.toasts.filter({ hasText: 'Application deleted.' })).toHaveCount(0);
    });

    test('TC-DEL-005 deleted record is gone from search and old detail URL', async ({ page, request }) => {
      const created = await createApplication(request, user, { companyName: 'VanishCorp', jobTitle: 'QA' });
      await page.reload();

      await apps.row('VanishCorp').getByRole('button', { name: 'Delete VanishCorp' }).click();
      await page.getByRole('dialog', { name: 'Delete application?' }).getByRole('button', { name: 'Delete application' }).click();
      await expect(apps.toasts.filter({ hasText: 'Application deleted.' })).toBeVisible();

      // Search finds nothing
      await apps.search.fill('VanishCorp');
      await expect(apps.row('VanishCorp')).toHaveCount(0);

      // Direct detail URL shows not found
      await page.goto(`/applications/${created.id}`);
      await expect(page.getByText(/not found|does not exist/i)).toBeVisible();
    });

    test('TC-DEL-006 delete from detail page returns to list and deletes record', async ({ page, request }) => {
      const created = await createApplication(request, user, { companyName: 'DetailDeleteCo', jobTitle: 'QA' });
      await page.goto(`/applications/${created.id}`);

      await page.getByRole('button', { name: 'Delete' }).click();
      const dialog = page.getByRole('dialog', { name: 'Delete application?' });
      await dialog.getByRole('button', { name: 'Delete application' }).click();

      await expect(apps.toasts.filter({ hasText: 'Application deleted.' })).toBeVisible();
      await expect(page).toHaveURL(/\/applications$/);
      await expect(apps.row('DetailDeleteCo')).toHaveCount(0);
    });

    test('TC-DEL-007 delete last record shows empty state', async ({ page }) => {
      await apps.createApplication('LastCompany', 'QA');
      await apps.row('LastCompany').getByRole('button', { name: 'Delete LastCompany' }).click();
      await page.getByRole('dialog', { name: 'Delete application?' }).getByRole('button', { name: 'Delete application' }).click();

      await expect(page.getByRole('heading', { name: 'No applications yet' })).toBeVisible();
    });
  });
});