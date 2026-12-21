// Helpers for UI tests.
const { expect } = require('@playwright/test');
const { createUser } = require('./api');
const { LoginPage } = require('../pages/AuthPages');

// Make a new user through the API (fast), then log in through the UI.
// The UI test then starts on the Applications page.
async function newUserLoggedIn(page, request) {
  const user = await createUser(request);
  const loginPage = new LoginPage(page);
  await loginPage.open();
  await loginPage.login(user.username, user.password);
  await expect(page).toHaveURL(/\/applications$/);
  return user;
}

module.exports = { newUserLoggedIn };
