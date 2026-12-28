import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { applyCardReadPlanVaultDelta, restoreCardReadPlanVaultBaseline } from '../../tools/odczyt-plan-vault-delta.mjs';
import { restoreBoneAgeReadVaultBaseline } from '../../tools/wiek-kostny-odczyt-vault-delta.mjs';
import { restoreMeasurementTwoWindowsVaultBaseline } from '../../tools/measurement-two-windows-vault-delta.mjs';
import { restoreMeasurementRemovedVaultBaseline } from '../../tools/measurement-removed-vault-delta.mjs';
import { applySessionRestoreVaultDelta, restoreSessionRestoreVaultBaseline } from '../../tools/session-restore-vault-delta.mjs';

const read = path => readFileSync(new URL('../../' + path, import.meta.url), 'utf8');
const digest = value => createHash('sha256').update(value).digest('hex');
const published = read('vilda_vault.js');
// Nad tą warstwą leżą późniejsze: P-WIEK-KOSTNY-ODCZYT, P-BRAMA-DWA-OKNA i P-BRAMA-USUNIETY.
const vault = restoreBoneAgeReadVaultBaseline(
  restoreMeasurementTwoWindowsVaultBaseline(restoreMeasurementRemovedVaultBaseline(published)));
const manifest = JSON.parse(read('runtime/clinical-workspace-v1/manifest.json'));
const native = source => source.slice(source.indexOf('BEGIN VILDA CLINICAL WORKSPACE NATIVE V1'),
  source.indexOf('END VILDA CLINICAL WORKSPACE NATIVE V1'));
const wytnij = (source, od, po) => source.slice(source.indexOf(od), source.indexOf(po, source.indexOf(od)));
// Odczyt karty, odczyt karty w operacji złożonej, przypięcie wersji i publiczny odczyt karty z profilem.
const zakresy = source => [wytnij(source, 'async function ct(', 'async function hr('),
  wytnij(source, 'async function Bpz_czytaj(', '\n}\n'), wytnij(source, 'async function Bzw_przypnij(', '/* P-RETENCJA-NAGROBKI'),
  wytnij(source, 'async function VisitTrashPublicPatient(', '\n}\n'), wytnij(source, 'async function ProfileReadCard(', '\n}\n'),
  wytnij(source, 'async function ProfilePublicPatient(', '\n}\n')];

describe('P-ODCZYT-PLAN • warstwa sejfu nad P-LACZENIE-POMIAROW', () => {
  it('odtwarza poprzedni obraz bajt w bajt i zmienia tylko odczyt karty', () => {
    const base = restoreCardReadPlanVaultBaseline(vault);
    expect(digest(published)).toBe(manifest.publicVaultSHA256);
    expect(digest(base)).toBe('db6a5adc292b1dbfd3bf1609fafa2087b5d26f05a41a257bd6e74c519f714108');
    expect(base).not.toContain('P-ODCZYT-PLAN');
    expect(base).toContain('P-LACZENIE-POMIAROW');
    expect(restoreCardReadPlanVaultBaseline(base)).toBe(base);
    expect(applyCardReadPlanVaultDelta(base)).toBe(vault);
    const dawne = zakresy(base);
    expect(zakresy(vault).reduce((source, zakres, nr) => {
      expect(zakres).not.toBe(dawne[nr]);
      return source.replace(zakres, () => dawne[nr]);
    }, vault)).toBe(base);
    expect(native(vault)).toBe(native(base));
    expect(native(vault).length).toBeGreaterThan(1000);
  });

  it('łańcuch warstw zdejmuje ją i nakłada w swoim miejscu', () => {
    const base = restoreSessionRestoreVaultBaseline(published);
    expect(digest(base)).toBe('bbdd6e0c1e53df91647d7a2bc67ee8978aaa536b1d6404612afc784058191c29');
    expect(applySessionRestoreVaultDelta(base)).toBe(published);
  });

  it('odrzuca zmienione wejście, zmieniony tekst warstwy i podwójne nałożenie', () => {
    const base = restoreCardReadPlanVaultBaseline(vault);
    expect(() => applyCardReadPlanVaultDelta(base + '\n')).toThrow();
    expect(() => applyCardReadPlanVaultDelta(vault)).toThrow();
    for (const altered of [vault + '\n', vault.replace('&&Bses_zmieniona(readSession)', '')]) {
      expect(altered).not.toBe(vault);
      expect(() => restoreCardReadPlanVaultBaseline(altered)).toThrow();
    }
  });
});
