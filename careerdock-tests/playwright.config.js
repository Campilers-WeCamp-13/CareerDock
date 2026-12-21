// Playwright settings for the CareerDock tests.
// Two groups ("projects"):
//   api = HTTP requests only, no browser (tests/api)
//   ui  = real browser clicks on the web app (tests/ui)
const { defineConfig } = require('@playwright/test');

const API_URL = process.env.API_URL || 'http://localhost:3000';
const UI_URL = process.env.UI_URL || 'http://localhost:5173';

module.exports = defineConfig({
  // Show results in the terminal, and also make an HTML report.
  reporter: [['list'], ['html', { open: 'never' }]],

  projects: [
    {
      name: 'api',
      testDir: './tests/api',
      use: { baseURL: API_URL },
    },
    {
      name: 'ui',
      testDir: './tests/ui',
      use: {
        baseURL: UI_URL,
        // Keep a screenshot and a trace when a UI test fails. Very useful for bug reports.
        screenshot: 'only-on-failure',
        trace: 'retain-on-failure',
        // Set PW_CHANNEL=chrome to use your installed Google Chrome.
        ...(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {}),
      },
    },
  ],
});
