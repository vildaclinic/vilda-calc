import path from 'node:path';
import { fileURLToPath } from 'node:url';
export default {
  testDir: path.dirname(fileURLToPath(import.meta.url)),
  testMatch: /webkit\.spec\.mjs$/,
  workers: 1,
  retries: 0,
  reporter: 'list',
  outputDir: path.join(process.env.GITHUB_WORKSPACE, 'dowody', 'playwright'),
  use: { actionTimeout: 30_000, navigationTimeout: 45_000 },
};
