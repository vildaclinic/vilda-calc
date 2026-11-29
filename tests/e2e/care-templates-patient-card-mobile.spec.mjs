import { test } from '../support/test-czas.mjs';
import { withPreviousHomeRelease } from '../support/home-rollout-server.mjs';
import { saveTemplateThroughPatientCard } from '../support/care-templates-patient-card-fixture.mjs';

test.use({ chwila: '2026-10-31T10:00:00+01:00', serviceWorkers: 'block', reducedMotion: 'reduce' });

test('care templates: patient-card wizard keeps footer navigation and save usable in the mobile shell', async ({ page }) => {
  test.setTimeout(180_000);
  await saveTemplateThroughPatientCard(page);
});

test('care templates: the standalone mobile patient card saves a two-stage template', async ({ page }) => {
  test.setTimeout(180_000);
  await saveTemplateThroughPatientCard(page, { shell: false });
});

const previousHome = test.extend({ baseURL: withPreviousHomeRelease });
previousHome('rollback: mobile wizard footer remains operable while the old modal hides the page footer', async ({ page }) => {
  previousHome.setTimeout(180_000);
  await saveTemplateThroughPatientCard(page, { previousRelease: true });
});
