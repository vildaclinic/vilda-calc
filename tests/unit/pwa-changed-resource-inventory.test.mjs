import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { changedResources, NON_PRECACHE_DIAGNOSTICS, NOT_LOADED_YET, precacheUrls } from '../support/pwa-changed-resource-inventory.mjs';

// The offline upgrade specs run only at night. This check runs on every PR, so a new file without a precache entry
// is found before the merge: P-OTYLOSC-WPISY-FUNKCJE passed PR checks and would have failed only the nightly run.
describe('every production file of this repository is installed for offline use or is a documented exception', () => {
  const root = fileURLToPath(new URL('../../', import.meta.url));
  it('lists exactly the documented exceptions', () => {
    const installed = new Set(precacheUrls(root).map(url => url.split('?')[0].slice(1)));
    const files = fs.readdirSync(root).filter(name => /\.(?:html|js|css)$/u.test(name) && name !== 'service-worker-kalorii.js');
    expect(files.length).toBeGreaterThan(600);
    expect(files.filter(name => !installed.has(name)).sort()).toEqual([
      'polityka-prywatnosci.html', 'regulamin.html', // legal texts come from the network
      'obesity_migration_assist.js', // loaded by no page; its removal is a separate decision in docs/OTYLOSC_DO_KARTY_PLAN.md
      ...NON_PRECACHE_DIAGNOSTICS, ...NOT_LOADED_YET,
    ].sort());
    expect(changedResources(root, NOT_LOADED_YET).map(item => item.precached)).toEqual(NOT_LOADED_YET.map(() => false));
  });
});
