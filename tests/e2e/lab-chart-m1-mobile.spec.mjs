import { test } from '../support/test-czas.mjs';
import { verifyM1 } from '../support/lab-chart-m1.mjs';
test.use({ serviceWorkers: 'block' });
test('M1 390: touch preview, exact values, viewport and unchanged records', async ({ page }) => { await verifyM1(page, 390); });
