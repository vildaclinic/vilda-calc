import { readFileSync } from 'node:fs';
import { priorSyncImportSource } from '../../tools/sync-import-source-delta.mjs';

// The last v1 writer (published in 43e41fe6). Reconstruct it even in shallow CI checkouts.
const hashes = {
  'vilda_crypto.js': 'f00569b3b90bb3a62cd31eccb851d5a2d6a43421867439dbe0029927e61ee9ee',
  'vilda_vault.js': '64b439a9ab4c554d6da4edb5597c56f6437e9b8030122862b3570caaf4d916f2',
};

export function publishedWiwV1Source(file) {
  const current = readFileSync(new URL('../../' + file, import.meta.url), 'utf8');
  return priorSyncImportSource(file, current, hashes[file]);
}
