// Page objects for the Register and Login pages.
// A page object keeps the locators of one screen in one place.
// If the developers change a label, you fix it here, not in every test.

class RegisterPage {
  constructor(page) {
    this.page = page;
    this.fullName = page.getByLabel('Full name *');
    this.username = page.getByLabel('Username *');
    this.password = page.getByLabel('Password *');
    this.submit = page.getByRole('button', { name: 'Create account' });
    this.successHeading = page.getByRole('heading', { name: 'Account created successfully!' });
    this.signInLink = page.getByRole('link', { name: 'Sign in' });
  }

  async open() {
    await this.page.goto('/register');
  }

  async register(fullName, username, password) {
    await this.fullName.fill(fullName);
    await this.username.fill(username);
    await this.password.fill(password);
    await this.submit.click();
  }
}

class LoginPage {
  constructor(page) {
    this.page = page;
    this.username = page.getByLabel('Username *');
    this.password = page.getByLabel('Password *');
    this.submit = page.getByRole('button', { name: 'Sign in' });
    this.errorBanner = page.getByRole('alert');
  }

  async open() {
    await this.page.goto('/login');
  }

  async login(username, password) {
    await this.username.fill(username);
    await this.password.fill(password);
    await this.submit.click();
  }
}

module.exports = { RegisterPage, LoginPage };