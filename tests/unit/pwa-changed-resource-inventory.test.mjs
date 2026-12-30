import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { changedResources, NON_PRECACHE_DIAGNOSTICS, NOT_LOADED_YET, precacheUrls } from '../support/pwa-changed-resource-inventory.mjs';

let directory, baselineTree, currentTree;
function write(tree, name, value) { fs.writeFileSync(path.join(tree, name), value); }
beforeEach(() => {
  directory = fs.mkdtempSync(path.join(os.tmpdir(), 'pwa-resource-inventory-test-'));
  baselineTree = path.join(directory, 'baseline'); currentTree = path.join(directory, 'current');
  fs.mkdirSync(baselineTree); fs.mkdirSync(currentTree);
  write(baselineTree, 'service-worker-kalorii.js', "const PRECACHE_URLS = ['/old.js?v=1'];");
  write(currentTree, 'service-worker-kalorii.js', "const PRECACHE_URLS = ['/old.js?v=1', '/old.js?v=2', '/new.js?v=1'];");
  write(baselineTree, 'old.js', 'previous production bytes');
  write(currentTree, 'old.js', 'reviewed current bytes');
  write(currentTree, 'new.js', 'newly introduced production bytes');
});
afterEach(() => fs.rmSync(directory, { recursive: true, force: true }));

describe('PWA upgrade inventory — changed existing files and genuine additions', () => {

});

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
