import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { transformSource } from '../../tools/source-byte-delta.mjs';
import { priorSyncImportSource } from '../../tools/sync-import-source-delta.mjs';

const read = file => readFileSync(new URL('../../' + file, import.meta.url), 'utf8');
const layers = JSON.parse(read('tests/fixtures/sync-disable-source-delta.json'));

it.each([
  ['vilda_sync.js', '40085a55f741630d651b6ed4972c0613bf78c43ccc6ebf53b644e593e2f8d37e'],
  ['vilda_sync_integration.js', '1d6df999e4b16de722f648b883ce2902aec84c5396bcd47e83619f0048eef3a2'],
])('odtwarza %s z wydania d98d8cbd i z powrotem', (file, base) => {
  const source = read(file), layer = layers[file];
  expect(layer.baseSHA256).toBe(base);
  const old = priorSyncImportSource(file, source, base);
  const current = priorSyncImportSource(file, source, layer.integratedSHA256);
  expect(transformSource(old, false, layer)).toBe(current);
  expect(transformSource(current, true, layer)).toBe(old);
});
