// Page object for the Applications list, the Add/Edit form and the Delete dialog.

class ApplicationsPage {
  constructor(page) {
    this.page = page;
    this.addButton = page.getByRole('button', { name: 'Add application' });
    this.listRegion = page.getByRole('region', { name: 'All applications' });
    this.rows = this.listRegion.getByRole('row').filter({ has: page.getByRole('cell') });
    this.search = page.getByRole('searchbox', { name: 'Search' });
    this.statusFilter = page.getByRole('combobox', { name: 'Status', exact: true });
    this.appliedFrom = page.getByRole('textbox', { name: 'Applied from' });
    this.appliedTo = page.getByRole('textbox', { name: 'Applied to' });
    this.logoutButton = page.getByRole('button', { name: 'Log out' });
    // Toast messages (short pop-up messages) use role="status".
    this.toasts = page.getByRole('status');
  }

  async open() {
    await this.page.goto('/applications');
  }

  // The row that contains this company name
  row(companyName) {
    return this.rows.filter({ hasText: companyName });
  }

  // --- Add / Edit form (a dialog) ---
  form() {
    const dialog = this.page.getByRole('dialog');
    return {
      dialog,
      companyName: dialog.getByLabel('Company name *'),
      jobTitle: dialog.getByLabel('Job title *'),
      platform: dialog.getByLabel('Platform *'),
      platformOtherName: dialog.getByRole('textbox', { name: /other/i }),
      jobUrl: dialog.getByLabel('Job URL'),
      appliedDate: dialog.getByLabel('Applied date *'),
      status: dialog.getByLabel('Status *'),
      location: dialog.getByLabel('Location'),
      salary: dialog.getByRole('textbox', { name: 'Salary' }),
      currency: dialog.getByRole('combobox', { name: /Currency/ }),
      notes: dialog.getByLabel('Notes'),
      save: dialog.getByRole('button', { name: /Save/ }),
      cancel: dialog.getByRole('button', { name: 'Cancel' }),
      close: dialog.getByRole('button', { name: 'Close' }),
      // All error messages shown under fields
      errors: dialog.locator('p'),
    };
  }

  // Open the Add form, fill the required fields, and save.
  async createApplication(companyName, jobTitle) {
    await this.addButton.click();
    const form = this.form();
    await form.companyName.fill(companyName);
    await form.jobTitle.fill(jobTitle);
    await form.save.click();
  }
}

module.exports = { ApplicationsPage };