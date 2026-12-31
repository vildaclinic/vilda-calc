// Reviewed application changes over the prior, independently verified clinical
// artifacts. Each replacement and both complete file hashes are checked.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { applyNotebookVaultDelta, restoreNotebookVaultBaseline } from './notebook-vault-delta.mjs';
import { transformSource } from './source-byte-delta.mjs';

const revisions = ['sync-import-source-delta.json', 'card-import-source-delta.json', 'sync-december-source-delta.json',
  'sync-retry-source-delta.json', 'sync-envelope-wiw-source-delta.json', 'account-card-source-delta.json',
  'epoch-pull-source-delta.json', 'wiw-integrity-source-delta.json', 'record-binding-source-delta.json',
  'brama-zrodlo-wizyty-source-delta.json', 'qr-pairing-source-delta.json', 'sync-cadence-source-delta.json',
  'workspace-recovery-source-delta.json', 'przypomnienia-nieczytelna-kartoteka-source-delta.json',
  'plany-odczyt-source-delta.json', 'przypomnienia-karta-source-delta.json', 'rapid-identity-source-delta.json',
  'sync-newer-snapshot-source-delta.json', 'sync-disable-source-delta.json', 'pro-growth-crypto-source-delta.json', 'cloud-copy-source-delta.json', 'recovery-key-source-delta.json',
  'cloud-warning-header-source-delta.json',
  'qr-login-source-delta.json',
  'session-publication-source-delta.json', 'recovery-notice-source-delta.json', 'relink-source-delta.json', 'code-change-source-delta.json',
  'older-versions-source-delta.json']
  .map(name => JSON.parse(readFileSync(new URL('../tests/fixtures/' + name, import.meta.url), 'utf8')));

function layersFor(file) {
  return revisions.map(revision => revision[file]).filter(Boolean);
}

export function priorSyncImportSource(file, source, targetSHA256) {
  if (file === 'vilda_vault.js') {
    if (targetSHA256 === createHash('sha256').update(source).digest('hex')) return source;
    source = restoreNotebookVaultBaseline(source);
  }
  for (const layer of layersFor(file).reverse()) {
    const digest = createHash('sha256').update(source).digest('hex');
    if (digest === targetSHA256) return source;
    if (digest === layer.integratedSHA256) source = transformSource(source, true, layer);
  }
  if (targetSHA256 && createHash('sha256').update(source).digest('hex') !== targetSHA256) throw new Error('Missing reviewed image for ' + file);
  return source;
}

// A deployed file must match its latest layer, then each earlier reviewed image.
export function reviewedSyncImportBase(file, source) {
  if (file === 'vilda_vault.js') source = restoreNotebookVaultBaseline(source);
  return layersFor(file).reduceRight((image, layer) => transformSource(image, true, layer), source);
}

export function applySyncImportSource(file, source) {
  const layers = layersFor(file);
  if (!layers.length) throw new Error('No reviewed source layer for ' + file);
  const image = layers.reduce((image, layer) => transformSource(image, false, layer), source);
  return file === 'vilda_vault.js' ? applyNotebookVaultDelta(image) : image;
}
