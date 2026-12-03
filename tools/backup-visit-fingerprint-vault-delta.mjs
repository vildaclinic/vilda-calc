import { priorSyncImportSource } from './sync-import-source-delta.mjs';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const previous = '8645a218496adb171a90c093ad2eb1a0edcbe78ce54d6858f63258ff3f9cd320';
const current = '916ff665a3799a231732756102ea40bca1744027b30d8efcf6c41a4bfedfcb57';
const digest = value => createHash('sha256').update(value).digest('hex');
const priorRead = 'const N=E[A],C=await Bvisit_read(await G(N.payloadCipher.iv,N.payloadCipher.data),f.patientId,N);';
const exportRead = `const N=E[A],payload=await G(N.payloadCipher.iv,N.payloadCipher.data);
// Preserve the legacy Object.assign behavior for unusual JSON field names.
// A normalized visit retains every field, including the original pin fingerprint.
const visit = payload?.visit;
const normalized = Bvisit_valid(visit) && visit.patientId === f.patientId
  && !Object.hasOwn(payload, '__proto__') && !Object.hasOwn(visit, '__proto__')
  && !(payload._pinnedState && Object.hasOwn(payload._pinnedState, '__proto__'));
const C = normalized ? payload : await Bvisit_read(payload, f.patientId, N);
`;

function replaceRead(source, input, output, from, to) {
  if (digest(source) !== input) throw new Error('Backup visit fingerprint: unexpected input image');
  if (source.split(from).length !== 2) throw new Error('Backup visit fingerprint: expected exactly one export read');
  const result = source.replace(from, () => to);
  if (digest(result) !== output) throw new Error('Backup visit fingerprint: unexpected output image');
  return result;
}

export function applyBackupVisitFingerprintDelta(source) {
  return digest(source) === current ? source : replaceRead(source, previous, current, priorRead, exportRead);
}

export function restoreBackupVisitFingerprintBaseline(source) {
  source = priorSyncImportSource('vilda_vault.js', source);
  return source.includes('const normalized = Bvisit_valid(visit)')
    ? replaceRead(source, current, previous, exportRead, priorRead) : source;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args.length === 3 && args[0] === '--rebuild') {
    writeFileSync(resolve(args[2]), applyBackupVisitFingerprintDelta(readFileSync(resolve(args[1]), 'utf8')));
  } else if (!args.length) {
    const vault = priorSyncImportSource('vilda_vault.js', readFileSync(new URL('../vilda_vault.js', import.meta.url), 'utf8'));
    if (digest(vault) !== current || applyBackupVisitFingerprintDelta(restoreBackupVisitFingerprintBaseline(vault)) !== vault) {
      throw new Error('Backup visit fingerprint: round trip differs');
    }
    process.stdout.write('Backup visit fingerprint: exact Vault revision and replay verified.\n');
  } else throw new Error('Usage: node tools/backup-visit-fingerprint-vault-delta.mjs [--rebuild BASE_FILE OUTPUT_FILE]');
}
