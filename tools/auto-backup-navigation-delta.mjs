// Rebuild the save-event scheduler independently of the sealed clinical routing layer.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const before = '2c4849a7fb3b19450b4fb9c99ec359641bbc9e6eeac813c223ffd592db74a632';
const after = 'cad47dbf8ba275b45c179a784eb9a8ab131139df73c601945c0a0e3ad56283ef';
const hash = source => createHash('sha256').update(source).digest('hex');
const original = String.raw`function O(){if(x)return;const e=u();if(!e||typeof e.onPatientSaved!="function"){B("VildaVault niedost\u0119pny \u2014 pomijam wpi\u0119cie auto-eksportu.");return}e.onPatientSaved(function(n){if(!(!n||!n.patientId)){if(m)try{o.clearTimeout(m)}catch{}m=o.setTimeout(function(){m=null,Promise.resolve().then(function(){return K()}).catch(function(t){P("auto-vault-backup failed",t)})},Y)}}),x=!0}`;
const scheduler = readFileSync(new URL('./auto-backup-navigation-fragment.txt', import.meta.url), 'utf8').trimEnd();
const changes = [
  ['let x=!1,g=null,m=null;', 'let x=!1,g=null;'],
  [original, scheduler],
];

function transform(source, reverse) {
  if (hash(source) !== (reverse ? after : before)) throw new Error('Unexpected auto-backup source revision');
  for (const [oldValue, newValue] of changes) {
    const [from, to] = reverse ? [newValue, oldValue] : [oldValue, newValue];
    if (source.split(from).length !== 2) throw new Error('Ambiguous auto-backup scheduler anchor');
    source = source.replace(from, () => to);
  }
  if (hash(source) !== (reverse ? before : after)) throw new Error('Auto-backup reconstruction differs');
  return source;
}

export function restoreBeforeAutoBackupScheduling(source) { return transform(source, true); }
export function applyAutoBackupScheduling(source) { return transform(source, false); }

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [, , option, input, output] = process.argv;
  if (option !== '--rebuild' || !input || !output || process.argv.length !== 5) throw new Error('Usage: --rebuild BASE_FILE OUTPUT_FILE');
  writeFileSync(output, applyAutoBackupScheduling(readFileSync(input, 'utf8')));
}
