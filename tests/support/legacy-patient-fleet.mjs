import {readFileSync} from 'node:fs';
import {priorSyncImportSource} from '../../tools/sync-import-source-delta.mjs';

// Exact patient vault at 47791a93, immediately before authenticated patient records.
// Used only to characterize direct exchanges in the already-released fleet.
const file = 'vilda_vault.js';
const digest = '380ea052ef7990f5899380c5ec525ee3453ac3fc0fa2a476595f01e19b341fb7';
let run;
export function loadLegacyPatientFleetVault(win) {
  if (!run) {
    const current = readFileSync(new URL('../../' + file, import.meta.url), 'utf8');
    run = new Function('window', 'globalThis', priorSyncImportSource(file, current, digest));
  }
  run(win, win);
}
export const legacyPatientFleetSources = { [file]: loadLegacyPatientFleetVault };
