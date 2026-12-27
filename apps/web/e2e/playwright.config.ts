import { defineConfig } from '@playwright/test';

/** Another port lets two groups run at once. */
const port = Number(process.env.E2E_PORT ?? 8788), url = `http://127.0.0.1:${port}`;

/** Real browsers against the real Worker, on this computer. */
export default defineConfig({
  testDir: '.',
  outputDir: '../test-results',
  timeout: 120_000,
  workers: 3,
  fullyParallel: true,
  reporter: 'list',
  use: { baseURL: url, screenshot: 'only-on-failure' },
  webServer: { command: `pnpm exec wrangler dev --port ${port} --inspector-port ${port + 1000} --persist-to .wrangler/e2e-${port}`, cwd: '..', url, reuseExistingServer: false, timeout: 60_000, env: { WRANGLER_SEND_METRICS: 'false', CLOUDFLARE_CF_FETCH_ENABLED: 'false' } },
});
