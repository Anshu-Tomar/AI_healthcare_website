import { defineConfig } from '@playwright/test';

// These tests start the real API and the real website, on their own ports and with their own database.
const database = process.env['E2E_DATABASE_URL'] ?? '';
if (!/(test|e2e)[^/]*$/.test(database)) {
  throw new Error(
    'Set E2E_DATABASE_URL to a PostgreSQL database with "test" or "e2e" in its name.',
  );
}

// To run two groups of tests at the same time, give each its own database and its own E2E_PORT.
const port = Number(process.env['E2E_PORT'] ?? 4300);
export const apiUrl = `http://localhost:${port + 1}`;
export const brokenSite = `http://localhost:${port + 2}`;
export const admin = { email: 'admin@example.com', password: 'only for browser tests' };

const website = (sitePort: number, api: string, siteUrl = '') => ({
  command: 'node dist/frontend/server/server.mjs',
  url: `http://localhost:${sitePort}/robots.txt`,
  env: {
    PORT: String(sitePort),
    API_URL: api,
    SITE_URL: siteUrl,
    RAILWAY_ENVIRONMENT_ID: 'like on Railway',
  },
});

export default defineConfig({
  testDir: 'e2e',
  workers: 1, // all tests share one database
  forbidOnly: !!process.env['CI'],
  reporter: 'list',
  use: {
    baseURL: `http://localhost:${port}`,
    viewport: { width: 360, height: 640 },
    isMobile: true,
    hasTouch: true,
  },
  webServer: [
    {
      command: `${process.env['E2E_PYTHON'] ?? '.venv/bin/python'} -m tests.serve_e2e`,
      cwd: '../backend',
      url: `${apiUrl}/api/health`,
      env: {
        PORT: String(port + 1),
        DATABASE_URL: database,
        APP_ENV: 'development',
        E2E_ADMIN_EMAIL: admin.email,
        E2E_ADMIN_PASSWORD: admin.password,
      },
    },
    website(port, apiUrl),
    // No API there, to test what visitors see when it is down. This one also has a public address.
    website(port + 2, 'http://localhost:9', 'www.example.com'),
  ],
});
