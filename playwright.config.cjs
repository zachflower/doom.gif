const { defineConfig } = require('@playwright/test');
module.exports = defineConfig({
  testDir: './tests', timeout: 60000, workers: 1,
  use: { baseURL: 'http://127.0.0.1:8731', video: 'on' },
  projects: ['chromium', 'firefox', 'webkit'].map(browserName => ({ name: browserName, use: { browserName } })),
  webServer: { command: 'python3 -m http.server 8731 --bind 127.0.0.1', url: 'http://127.0.0.1:8731', reuseExistingServer: false }
});
