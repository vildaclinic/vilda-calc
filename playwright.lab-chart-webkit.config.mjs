import { defineConfig, devices } from '@playwright/test';
import shared from './playwright.config.mjs';
import { zmienionePlikiE2E } from './tests/support/odlamki-e2e.mjs';

// Chart geometry, M1, mobile results/dock and the key home workspace saves run in WebKit.
// The Gabinet project keeps a short set of visit and documentation flows.
// The regular suite keeps its Chromium projects and shard count. A local
// Chromium executable override must not be inherited by this separate browser.
const use = { ...shared.use };
delete use.launchOptions;

// W Safari zostają tylko najważniejsze zapisy i odtworzenia, oznaczone @workspace-webkit.
// Na PR-ze sprawdzamy zapis notatki pacjenta oraz zmienione specy obsługiwane przez ten
// projekt. Pełny przebieg używa wszystkich jego plików.
const workspace = /(?:^|\/)home-workspace-(?:growth|diet|patient)\.spec\.mjs$/;
const baza = process.env.BAZA_WEBKIT_PR;
const workspacePR = baza && new Set([
  'home-workspace-patient.spec.mjs',
  ...zmienionePlikiE2E(baza).filter((plik) => workspace.test(plik))
]);

export default defineConfig({
  ...shared,
  workers: 1,
  // Each case opens every saved entry after checking four rendered charts.
  // WebKit's real vault setup and rendering exceed the regular 60 s budget.
  timeout: 120_000,
  use,
  projects: [
    {
      name: 'lab-chart-webkit-desktop',
      testMatch: /lab-chart-(?:geometry|m1)\.spec\.mjs/,
      use: { ...devices['Desktop Safari'], browserName: 'webkit', viewport: { width: 1440, height: 1000 } },
    },
    {
      name: 'lab-chart-webkit-mobile',
      testMatch: [
        /lab-chart-(?:geometry|m1)-mobile\.spec\.mjs/,
        /mobile-lab-layout-mobile\.spec\.mjs/,
      ],
      use: { ...devices['iPhone 13'], browserName: 'webkit' },
    },
    {
      name: 'home-workspace-webkit',
      testMatch: workspacePR ? [...workspacePR].map((plik) => '**/' + plik) : workspace,
      grep: /@workspace-webkit\b/,
      use: { ...devices['Desktop Safari'], browserName: 'webkit', viewport: { width: 1440, height: 1000 } },
    },
    {
      name: 'home-gabinet-webkit',
      testMatch: [
        /home-(?:gabinet-[a-z-]+|docpro-readonly)\.spec\.mjs$/,
        '**/standalone-docpro-visit-navigation.spec.mjs',
        '**/docpro-visit-gh-checkpoint.spec.mjs',
      ],
      grep: /@gabinet-webkit\b/,
      use: { ...devices['Desktop Safari'], browserName: 'webkit', viewport: { width: 1440, height: 1000 } },
    },
  ],
});
