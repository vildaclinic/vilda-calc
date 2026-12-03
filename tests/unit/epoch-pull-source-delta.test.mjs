import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { transformSource } from '../../tools/source-byte-delta.mjs';

// Read two immutable release packs, so shallow checkouts can compare both actual
// versions of each client module even after the working tree moves to a later one.
const read = path => JSON.parse(readFileSync(new URL('../../' + path, import.meta.url), 'utf8'));
const before = read('runtime/visit-ui-precache/precache-af647024f4ae.json'); // fa66b971
const after = read('runtime/visit-ui-precache/precache-b8727bae6653.json');
const layers = read('tests/fixtures/epoch-pull-source-delta.json');
const modules = ['vilda_sync_epoch.js', 'vilda_epoch_sync.js'];

it.each(modules)('reconstructs both published versions of %s from the full-state sync delta', file => {
  const entry = pack => pack.files.find(item => item.path.split('?')[0] === file);
  const previous = entry(before), next = entry(after), layer = layers[file];
  expect(layer.baseSHA256).toBe(previous.sha256);
  expect(layer.integratedSHA256).toBe(next.sha256);
  expect(transformSource(previous.source, false, layer)).toBe(next.source);
  expect(transformSource(next.source, true, layer)).toBe(previous.source);
});
