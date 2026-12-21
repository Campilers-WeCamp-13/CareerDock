// CDK-35: Register, Login, Logout in the browser (F01 Auth).
// Expected texts come from the PRD (v12 exact messages, updated 15/12).
const { test, expect } = require('@playwright/test');
const { RegisterPage, LoginPage } = require('../../pages/AuthPages');
const { ApplicationsPage } = require('../../pages/ApplicationsPage');
const { createUser, createApplication, uniqueName } = require('../../helpers/api');
const { newUserLoggedIn } = require('../../helpers/ui');

// Helper: generate a unique username of exact length (between 3 and 30 chars)
function uniqueUsernameOfLength(length) {
  const suffix = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
  const raw = `qa_${suffix}`;
  if (raw.length >= length) {
    return `u${raw.slice(-(length - 1))}`;
  }
  return raw.padEnd(length, 'a');
}

test.describe('Register', () => {
  test('TC-REG-001 register with valid data -> Login view + toast', { tag: '@smoke' }, async ({ page }) => {
    const registerPage = new RegisterPage(page);
    await registerPage.open();
    await registerPage.register('Tran Ngoc Bao Tram', uniqueName('jen'), 'Passw0rd!');

    // PRD REG-01 (bug CDK-70, to be fixed in the app): toast "Account created. Sign in to continue." and the Login view shows.
    await expect(page.getByText('Account created. Sign in to continue.')).toBeVisible();
    await expect(page).toHaveURL(/\/login$/);
  });

  test('TC-REG-002 user is not logged in automatically after register', async ({ page }) => {
    // Arrange & Act: register a new account
    const registerPage = new RegisterPage(page);
    await registerPage.open();
    await registerPage.register('Jen Test', uniqueName('reg002'), 'Passw0rd!');
    await expect(registerPage.successHeading).toBeVisible();

    // Assert: visiting protected /applications redirects to /login (not auto-logged in)
    await page.goto('/applications');
    await expect(page).toHaveURL(/\/login$/);
  });

  test('TC-REG-003 full name blank -> required error', async ({ page }) => {
    const registerPage = new RegisterPage(page);
    await registerPage.open();
    await registerPage.register('', uniqueName('reg003'), 'Passw0rd!');

    await expect(page.getByText('Full name is required.')).toBeVisible();
    await expect(page).toHaveURL(/\/register$/);
  });

  test('TC-REG-004 full name whitespace only -> required error', async ({ page }) => {
    const registerPage = new RegisterPage(page);
    await registerPage.open();
    await registerPage.register('   ', uniqueName('reg004'), 'Passw0rd!');

    await expect(page.getByText('Full name is required.')).toBeVisible();
    await expect(page).toHaveURL(/\/register$/);
  });

  test('TC-REG-005 full name 1 character (below min) -> length error', async ({ page }) => {
    const registerPage = new RegisterPage(page);
    await registerPage.open();
    await registerPage.register('A', uniqueName('reg005'), 'Passw0rd!');

    await expect(page.getByText('Full name must be between 2 and 100 characters.')).toBeVisible();
    await expect(page).toHaveURL(/\/register$/);
  });

  test('TC-REG-006 full name 2 characters (min) -> account created', async ({ page }) => {
    const registerPage = new RegisterPage(page);
    await registerPage.open();
    await registerPage.register('An', uniqueName('reg006'), 'Passw0rd!');

    // Note: App currently shows "Account created successfully!" on /register due to known bug CDK-70
    await expect(registerPage.successHeading).toBeVisible();
  });

  test('TC-REG-007 full name 100 characters (max) -> account created', async ({ page }) => {
    const registerPage = new RegisterPage(page);
    await registerPage.open();
    await registerPage.register('A'.repeat(100), uniqueName('reg007'), 'Passw0rd!');

    await expect(registerPage.successHeading).toBeVisible();
  });

  test('TC-REG-008 full name 101 characters (above max) -> length error', async ({ page }) => {
    const registerPage = new RegisterPage(page);
    await registerPage.open();
    await registerPage.register('A'.repeat(101), uniqueName('reg008'), 'Passw0rd!');

    await expect(page.getByText('Full name must be between 2 and 100 characters.')).toBeVisible();
    await expect(page).toHaveURL(/\/register$/);
  });

  test('TC-REG-009 full name is trimmed before length check', async ({ page }) => {
    const registerPage = new RegisterPage(page);
    await registerPage.open();
    // "  A  " becomes "A" (1 char) after trim -> fails min length 2
    await registerPage.register('  A  ', uniqueName('reg009'), 'Passw0rd!');

    await expect(page.getByText('Full name must be between 2 and 100 characters.')).toBeVisible();
    await expect(page).toHaveURL(/\/register$/);
  });

  test('TC-REG-010 username blank -> required error', async ({ page }) => {
    const registerPage = new RegisterPage(page);
    await registerPage.open();
    await registerPage.register('Jen Test', '', 'Passw0rd!');

    await expect(page.getByText('Username is required.')).toBeVisible();
    await expect(page).toHaveURL(/\/register$/);
  });

  test('TC-REG-011 username 2 characters (below min) -> length error', async ({ page }) => {
    const registerPage = new RegisterPage(page);
    await registerPage.open();
    await registerPage.register('Jen Test', 'ab', 'Passw0rd!');

    await expect(page.getByText('Username must be between 3 and 30 characters.')).toBeVisible();
    await expect(page).toHaveURL(/\/register$/);
  });

  test('TC-REG-012 username 3 characters (min) -> account created', async ({ page }) => {
    const registerPage = new RegisterPage(page);
    await registerPage.open();
    const shortUsername = uniqueUsernameOfLength(3);
    await registerPage.register('Jen Test', shortUsername, 'Passw0rd!');

    await expect(registerPage.successHeading).toBeVisible();
  });

  test('TC-REG-013 username 30 characters (max) -> account created', async ({ page }) => {
    const registerPage = new RegisterPage(page);
    await registerPage.open();
    const maxUsername = uniqueUsernameOfLength(30);
    await registerPage.register('Jen Test', maxUsername, 'Passw0rd!');

    await expect(registerPage.successHeading).toBeVisible();
  });

  test('TC-REG-014 username 31 characters (above max) -> length error', async ({ page }) => {
    const registerPage = new RegisterPage(page);
    await registerPage.open();
    const tooLongUsername = uniqueUsernameOfLength(31);
    await registerPage.register('Jen Test', tooLongUsername, 'Passw0rd!');

    await expect(page.getByText('Username must be between 3 and 30 characters.')).toBeVisible();
    await expect(page).toHaveURL(/\/register$/);
  });

  test('TC-REG-015 username with a dot -> character error', async ({ page }) => {
    const registerPage = new RegisterPage(page);
    await registerPage.open();
    await registerPage.register('Jen Test', 'user.name', 'Passw0rd!');

    await expect(page.getByText('Username can only contain letters, numbers and underscores.')).toBeVisible();
    await expect(page).toHaveURL(/\/register$/);
  });

  test('TC-REG-016 username with hyphen -> character error', async ({ page }) => {
    const registerPage = new RegisterPage(page);
    await registerPage.open();
    await registerPage.register('Jen Test', 'user-name', 'Passw0rd!');

    await expect(page.getByText('Username can only contain letters, numbers and underscores.')).toBeVisible();
    await expect(page).toHaveURL(/\/register$/);
  });

  test('TC-REG-017 username with space inside -> character error', async ({ page }) => {
    const registerPage = new RegisterPage(page);
    await registerPage.open();
    await registerPage.register('Jen Test', 'user name', 'Passw0rd!');

    await expect(page.getByText('Username can only contain letters, numbers and underscores.')).toBeVisible();
    await expect(page).toHaveURL(/\/register$/);
  });

  test('TC-REG-018 username with uppercase is normalized to lowercase', async ({ page }) => {
    const registerPage = new RegisterPage(page);
    await registerPage.open();
    const mixedUsername = `Jen_Upper_${Date.now()}`;
    await registerPage.register('Jen Test', mixedUsername, 'Passw0rd!');
    await expect(registerPage.successHeading).toBeVisible();

    // Sign in with lowercase username works
    const loginPage = new LoginPage(page);
    await loginPage.open();
    await loginPage.login(mixedUsername.toLowerCase(), 'Passw0rd!');
    await expect(page).toHaveURL(/\/applications$/);
  });

  test('TC-REG-019 username leading/trailing spaces are trimmed', async ({ page }) => {
    const registerPage = new RegisterPage(page);
    await registerPage.open();
    const cleanUsername = uniqueName('jen_trim');
    await registerPage.register('Jen Test', `  ${cleanUsername}  `, 'Passw0rd!');
    await expect(registerPage.successHeading).toBeVisible();

    // Sign in without spaces works
    const loginPage = new LoginPage(page);
    await loginPage.open();
    await loginPage.login(cleanUsername, 'Passw0rd!');
    await expect(page).toHaveURL(/\/applications$/);
  });

  test('TC-REG-020 duplicate username (same case) -> duplicate error', async ({ page, request }) => {
    const existing = await createUser(request);
    const registerPage = new RegisterPage(page);
    await registerPage.open();
    await registerPage.register('Another Person', existing.username, 'Passw0rd!');

    await expect(page.getByText('This username is already taken.')).toBeVisible();
    await expect(page).toHaveURL(/\/register$/);
  });

  test('TC-REG-021 duplicate username (case-only variant)', async ({ page, request }) => {
    const existing = await createUser(request);
    const registerPage = new RegisterPage(page);
    await registerPage.open();
    await registerPage.register('Another Person', existing.username.toUpperCase(), 'Passw0rd!');

    // Text updated 15/12 (BA decision)
    await expect(page.getByText('This username is already taken.')).toBeVisible();
  });

  test('TC-REG-022 password 7 characters (below min) -> length error', async ({ page }) => {
    const registerPage = new RegisterPage(page);
    await registerPage.open();
    await registerPage.register('Jen Test', uniqueName('reg022'), '1234567');

    await expect(page.getByText('Password must be between 8 and 72 characters.')).toBeVisible();
    await expect(page).toHaveURL(/\/register$/);
  });

  test('TC-REG-023 password 8 characters (min) -> account created', async ({ page }) => {
    const registerPage = new RegisterPage(page);
    await registerPage.open();
    await registerPage.register('Jen Test', uniqueName('reg023'), '12345678');

    await expect(registerPage.successHeading).toBeVisible();
  });

  test('TC-REG-024 password 72 characters (max) -> account created', async ({ page }) => {
    const registerPage = new RegisterPage(page);
    await registerPage.open();
    await registerPage.register('Jen Test', uniqueName('reg024'), 'a'.repeat(72));

    await expect(registerPage.successHeading).toBeVisible();
  });

  test('TC-REG-025 password 73 characters (above max) -> length error', async ({ page }) => {
    const registerPage = new RegisterPage(page);
    await registerPage.open();
    await registerPage.register('Jen Test', uniqueName('reg025'), 'a'.repeat(73));

    await expect(page.getByText('Password must be between 8 and 72 characters.')).toBeVisible();
    await expect(page).toHaveURL(/\/register$/);
  });

  test('TC-REG-026 password is not trimmed', async ({ page }) => {
    const registerPage = new RegisterPage(page);
    await registerPage.open();
    const username = uniqueName('reg026');
    // Register with leading and trailing spaces in password
    await registerPage.register('Jen Test', username, ' pass1234 ');
    await expect(registerPage.successHeading).toBeVisible();

    // Sign in without spaces fails because spaces were preserved
    const loginPage = new LoginPage(page);
    await loginPage.open();
    await loginPage.login(username, 'pass1234');
    await expect(loginPage.errorBanner).toHaveText('Invalid username or password.');
  });

  test('TC-REG-027 all fields invalid -> all error messages show', async ({ page }) => {
    const registerPage = new RegisterPage(page);
    await registerPage.open();
    await registerPage.register('A', 'ab', '123');

    // Texts updated 15/12: BA decided the PRD follows the app text.
    // expect.soft = check all three, even if one fails. The report lists every difference.
    await expect.soft(page.getByText('Full name must be between 2 and 100 characters.')).toBeVisible();
    await expect.soft(page.getByText('Username must be between 3 and 30 characters.')).toBeVisible();
    await expect.soft(page.getByText('Password must be between 8 and 72 characters.')).toBeVisible();
    // Still on the Register page: no account was created
    await expect(page).toHaveURL(/\/register$/);
  });

  test('TC-REG-028 two fields invalid -> only invalid field errors show', async ({ page }) => {
    const registerPage = new RegisterPage(page);
    await registerPage.open();
    await registerPage.register('A', uniqueName('valid_user'), '123');

    await expect.soft(page.getByText('Full name must be between 2 and 100 characters.')).toBeVisible();
    await expect.soft(page.getByText('Password must be between 8 and 72 characters.')).toBeVisible();
    await expect(page.getByText(/Username must be|Username is required|Username can only/)).toHaveCount(0);
    await expect(page).toHaveURL(/\/register$/);
  });
});

test.describe('Login', () => {
  test('TC-LOG-001 both fields blank', async ({ page }) => {
    const loginPage = new LoginPage(page);
    await loginPage.open();
    await loginPage.submit.click();

    await expect(page.getByText('Username is required.')).toBeVisible();
    await expect(page.getByText('Password is required.')).toBeVisible();
  });

  test('TC-LOG-002 password blank -> required error', async ({ page }) => {
    const loginPage = new LoginPage(page);
    await loginPage.open();
    await loginPage.login('some_user', '');

    await expect(page.getByText('Password is required.')).toBeVisible();
    await expect(page).toHaveURL(/\/login$/);
  });

  test('TC-LOG-003 username blank -> required error', async ({ page }) => {
    const loginPage = new LoginPage(page);
    await loginPage.open();
    await loginPage.login('', 'Passw0rd!');

    await expect(page.getByText('Username is required.')).toBeVisible();
    await expect(page).toHaveURL(/\/login$/);
  });

  test('TC-LOG-004 unknown username -> general error banner', async ({ page }) => {
    const loginPage = new LoginPage(page);
    await loginPage.open();
    await loginPage.login(uniqueName('not_exist'), 'Passw0rd!');

    await expect(loginPage.errorBanner).toHaveText('Invalid username or password.');
    await expect(page).toHaveURL(/\/login$/);
  });

  test('TC-LOG-005 wrong password -> general error banner', { tag: '@smoke' }, async ({ page, request }) => {
    const user = await createUser(request);
    const loginPage = new LoginPage(page);
    await loginPage.open();
    await loginPage.login(user.username, 'WrongPass1');

    await expect(loginPage.errorBanner).toHaveText('Invalid username or password.');
    await expect(page).toHaveURL(/\/login$/);
  });

  test('TC-LOG-006 valid login -> workspace', { tag: '@smoke' }, async ({ page, request }) => {
    await newUserLoggedIn(page, request);
    await expect(page.getByRole('heading', { name: 'Application tracker' })).toBeVisible();
  });

  test('TC-LOG-007 user sees only own records', async ({ page, request }) => {
    // Arrange: User A has 1 application, User B has 1 different application
    const userA = await createUser(request);
    await createApplication(request, userA, { companyName: 'UserA Corp', jobTitle: 'QA A' });

    const userB = await createUser(request);
    await createApplication(request, userB, { companyName: 'UserB Inc', jobTitle: 'QA B' });

    // Act: User B signs in through UI
    const loginPage = new LoginPage(page);
    await loginPage.open();
    await loginPage.login(userB.username, userB.password);
    await expect(page).toHaveURL(/\/applications$/);

    // Assert: Only User B's application is visible
    const appsPage = new ApplicationsPage(page);
    await expect(appsPage.rows).toHaveCount(1);
    await expect(appsPage.row('UserB Inc')).toBeVisible();
    await expect(appsPage.row('UserA Corp')).toHaveCount(0);
  });

  test('TC-LOG-008 username with spaces and uppercase -> login works', async ({ page, request }) => {
    const user = await createUser(request);
    const loginPage = new LoginPage(page);
    await loginPage.open();
    await loginPage.login(`  ${user.username.toUpperCase()}  `, user.password);

    await expect(page).toHaveURL(/\/applications$/);
  });

  test('TC-LOG-009 password with extra space fails -> general error banner', async ({ page, request }) => {
    const user = await createUser(request);
    const loginPage = new LoginPage(page);
    await loginPage.open();
    await loginPage.login(user.username, `${user.password} `);

    await expect(loginPage.errorBanner).toHaveText('Invalid username or password.');
    await expect(page).toHaveURL(/\/login$/);
  });

  test('TC-LOG-010 username whitespace only -> required error', async ({ page }) => {
    const loginPage = new LoginPage(page);
    await loginPage.open();
    await loginPage.login('   ', 'Passw0rd!');

    await expect(page.getByText('Username is required.')).toBeVisible();
    await expect(page).toHaveURL(/\/login$/);
  });
});

test.describe('Logout', () => {
  test('TC-OUT-001 logout -> Login view', { tag: '@smoke' }, async ({ page, request }) => {
    await newUserLoggedIn(page, request);
    await new ApplicationsPage(page).logoutButton.click();

    // Updated 15/12: BA removed the "You have been logged out." message from the PRD.
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole('heading', { name: 'Welcome back!' })).toBeVisible();
  });

  test('TC-OUT-002 token is removed after logout', async ({ page, request }) => {
    await newUserLoggedIn(page, request);

    // Verify token exists before logout
    const tokenBefore = await page.evaluate(() => window.sessionStorage.getItem('careerdock.auth.session'));
    expect(tokenBefore).not.toBeNull();

    await new ApplicationsPage(page).logoutButton.click();
    await expect(page).toHaveURL(/\/login$/);

    // Verify token is removed from sessionStorage after logout
    const tokenAfter = await page.evaluate(() => window.sessionStorage.getItem('careerdock.auth.session'));
    expect(tokenAfter).toBeNull();
  });

  test('TC-OUT-003 browser Back after logout -> stays on Login, no private data', async ({ page, request }) => {
    const user = await newUserLoggedIn(page, request);
    await createApplication(request, user, { companyName: 'SecretCompany', jobTitle: 'QA' });
    await page.reload();

    // Navigate to /board so browser history has a protected route to go back to
    await page.goto('/board');
    await new ApplicationsPage(page).logoutButton.click();
    await expect(page).toHaveURL(/\/login$/);

    // Press browser Back button -> protected route redirects back to /login
    await page.goBack();
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByText('SecretCompany')).toHaveCount(0);
  });

  test('TC-OUT-004 open protected URL after logout -> Login', async ({ page, request }) => {
    await newUserLoggedIn(page, request);
    await new ApplicationsPage(page).logoutButton.click();
    await expect(page).toHaveURL(/\/login$/);

    await page.goto('/applications');
    await expect(page).toHaveURL(/\/login$/);
  });
});