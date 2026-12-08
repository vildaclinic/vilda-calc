// Reviewed application changes over the prior, independently verified clinical
// artifacts. Each replacement and both complete file hashes are checked.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { NOTEBOOK_VAULT_IMAGES, applyNotebookVaultDelta, restoreNotebookVaultBaseline } from './notebook-vault-delta.mjs';
import { transformSource } from './source-byte-delta.mjs';

// The Notebook write-access layer of the Vault (tools/notebook-vault-delta.mjs) is one link of the chain: it sits over
// the unreadable-patient calendar image (P-PRZYPOMNIENIA-STAN) and under the live Vault session layer.
const NOTEBOOK = { 'vilda_vault.js': Object.assign({ notebook: true }, NOTEBOOK_VAULT_IMAGES) };
const revisions = ['sync-import-source-delta.json', 'card-import-source-delta.json', 'sync-december-source-delta.json',
  'sync-retry-source-delta.json', 'sync-envelope-wiw-source-delta.json', 'account-card-source-delta.json',
  'epoch-pull-source-delta.json', 'wiw-integrity-source-delta.json', 'record-binding-source-delta.json',
  'brama-zrodlo-wizyty-source-delta.json', 'qr-pairing-source-delta.json', 'sync-cadence-source-delta.json',
  'workspace-recovery-source-delta.json', 'przypomnienia-nieczytelna-kartoteka-source-delta.json', NOTEBOOK,
  'live-vault-session-source-delta.json']
  .map(name => typeof name === 'string' ? JSON.parse(readFileSync(new URL('../tests/fixtures/' + name, import.meta.url), 'utf8')) : name);

const digest = source => createHash('sha256').update(source).digest('hex');

function layersFor(file) {
  return revisions.map(revision => revision[file]).filter(Boolean);
}

function step(source, reverse, layer) {
  if (!layer.notebook) return transformSource(source, reverse, layer);
  if (digest(source) !== (reverse ? layer.integratedSHA256 : layer.baseSHA256)) throw new Error('Unexpected source input image.');
  return reverse ? restoreNotebookVaultBaseline(source) : applyNotebookVaultDelta(source);
}

export function priorSyncImportSource(file, source, targetSHA256) {
  for (const layer of layersFor(file).reverse()) {
    const current = digest(source);
    if (current === targetSHA256) return source;
    if (current === layer.integratedSHA256) source = step(source, true, layer);
  }
  if (targetSHA256 && digest(source) !== targetSHA256) throw new Error('Missing reviewed image for ' + file);
  return source;
}

// A deployed file must match its latest layer, then each earlier reviewed image.
export function reviewedSyncImportBase(file, source) {
  return layersFor(file).reduceRight((image, layer) => step(image, true, layer), source);
}

export function applySyncImportSource(file, source) {
  const layers = layersFor(file);
  if (!layers.length) throw new Error('No reviewed source layer for ' + file);
  return layers.reduce((image, layer) => step(image, false, layer), source);
}
