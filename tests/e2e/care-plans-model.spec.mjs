import { test } from '@playwright/test';
import { legacyModelReadScenario } from '../support/care-plans-model-fixture.mjs';

test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' });
test.setTimeout(180000);

test('care-plan model: reading legacy parallel steps and reloading preserves encrypted records and saved patient state', async ({ page }) => {
  await legacyModelReadScenario(page);
});

