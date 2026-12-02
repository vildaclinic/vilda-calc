// Reviewed application changes over the prior, independently verified clinical
// artifacts. Each replacement and both complete file hashes are checked.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { transformSource } from './source-byte-delta.mjs';
const layers = JSON.parse(readFileSync(new URL('../tests/fixtures/sync-import-source-delta.json', import.meta.url), 'utf8'));

export function priorSyncImportSource(file, source) {
  const layer = layers[file];
  if (!layer) return source;
  const digest = createHash('sha256').update(source).digest('hex');
  return digest === layer.integratedSHA256 ? transformSource(source, true, layer) : source;
}

// A checker for a deployed file accepts only the new complete image when a layer exists.
export function reviewedSyncImportBase(file, source) {
  const layer = layers[file];
  return layer ? transformSource(source, true, layer) : source;
}

export function applySyncImportSource(file, source) {
  return transformSource(source, false, layers[file]);
}
