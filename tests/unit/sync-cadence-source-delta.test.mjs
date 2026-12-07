import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { transformSource } from '../../tools/source-byte-delta.mjs';
import { priorSyncImportSource } from '../../tools/sync-import-source-delta.mjs';

const read = file => readFileSync(new URL('../../' + file, import.meta.url), 'utf8');
const layers = JSON.parse(read('tests/fixtures/sync-cadence-source-delta.json'));
const hash = text => createHash('sha256').update(text).digest('hex');

// Public Pages release c4618dbb, immediately before the change.
const previous = {
  'inline_ustawienia_04.js': 'f149c3a7fba8510936df6291404a6899ad2fe98c2e9b149e523ffaf7051fd341',
  'vilda_sync.js': 'e99d944c0b99bf762409f72aa20d28ed982ea77c04f9ba38b82f570518fc4092',
  'vilda_sync_integration.js': 'f44954996fd863d19c98654154ea3c52e48dbb671ed830244d8e0ea829a0718d',
  'vilda_epoch_sync.js': '8b4279f6bb0dd95f273131886bd6c0833f21f3ca3480ddbf97bc8375c86e7871',
  'vilda_chrome.js': '7d5cd6c5de2d35ce216adf1f31a7d6784bbcac5ec5188c28447802ba18e27250',
};

it('records the public baseline of the affected scripts', () => {
  expect(Object.keys(layers).sort()).toEqual(Object.keys(previous).sort());
  for (const [file, digest] of Object.entries(previous)) expect(layers[file].baseSHA256).toBe(digest);
});

it.each(['vilda_sync.js', 'vilda_sync_integration.js', 'inline_ustawienia_04.js'])('replays the reviewed changes in %s in both directions', file => {
  const layer = layers[file];
  const deployed = priorSyncImportSource(file, read(file), layer.integratedSHA256);
  const baseline = transformSource(deployed, true, layer);
  expect(hash(baseline)).toBe(previous[file]);
  expect(transformSource(baseline, false, layer)).toBe(deployed);
});

it('reconstructs the deployed V4 client from the previous and new offline packs', () => {
  const file = 'vilda_epoch_sync.js', layer = layers[file];
  function releasedSource(packName) {
    const pack = JSON.parse(read('runtime/visit-ui-precache/' + packName + '.json'));
    return pack.files.find(entry => entry.path.split('?')[0] === file);
  }
  const before = releasedSource('precache-f4edf7cc32eb');
  const after = releasedSource('precache-e8af58486527');
  expect(before.sha256).toBe(layer.baseSHA256);
  expect(after.sha256).toBe(layer.integratedSHA256);
  expect(transformSource(before.source, false, layer)).toBe(after.source);
  expect(transformSource(after.source, true, layer)).toBe(before.source);
});

it('reproduces the original delivery tracker and status text in the header', () => {
  const source = read('vilda_chrome.js');
  const start = source.indexOf('var Ch_deliveryOwner=');
  const end = source.indexOf('function Ch_bindVault(', start);
  expect(start).toBeGreaterThanOrEqual(0);
  expect(end).toBeGreaterThan(start);
  const tracker = source.slice(start, end);

  // Absolute byte offsets refer to the deployed file at c4618dbb. The
  // surrounding shell and its lazy asset URLs can change independently.
  const baseStart = 32283, baseLength = 9073;
  const changes = layers['vilda_chrome.js'].changes.map(change => {
    const offset = change.offset - baseStart;
    expect(offset).toBeGreaterThanOrEqual(0);
    expect(offset + Buffer.byteLength(change.before)).toBeLessThanOrEqual(baseLength);
    return { ...change, offset };
  });
  const trackerLayer = {
    baseSHA256: '9164b64b1cec8afbc2ee5bdd1c61bc7e97fb03ab97b967aff01598005bc3d058',
    integratedSHA256: hash(tracker),
    changes,
  };
  const baseline = transformSource(tracker, true, trackerLayer);
  expect(Buffer.byteLength(baseline)).toBe(baseLength);
  expect(transformSource(baseline, false, trackerLayer)).toBe(tracker);
});
