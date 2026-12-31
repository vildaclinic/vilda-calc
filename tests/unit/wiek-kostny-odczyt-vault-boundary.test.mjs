import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { applyBoneAgeReadVaultDelta, restoreBoneAgeReadVaultBaseline } from '../../tools/wiek-kostny-odczyt-vault-delta.mjs';
import { restoreGhVisitCorrectionVaultBaseline } from '../../tools/gh-korekta-wizyty-vault-delta.mjs';
import { restoreGrowthRecoveryVaultBaseline } from '../../tools/growth-recovery-vault-delta.mjs';
import { restoreRecoveryWaitVaultBaseline } from '../../tools/recovery-wait-vault-delta.mjs';
import { applySessionRestoreVaultDelta, restoreSessionRestoreVaultBaseline } from '../../tools/session-restore-vault-delta.mjs';
import { restoreDeletionTraceVaultBaseline } from '../../tools/slad-usuniecia-vault-delta.mjs';
import { restoreTreatmentPointVaultBaseline } from '../../tools/gh-punkt-dwa-urzadzenia-vault-delta.mjs';
import { restoreMeasurementTwoWindowsVaultBaseline } from '../../tools/measurement-two-windows-vault-delta.mjs';

const read = path => readFileSync(new URL('../../' + path, import.meta.url), 'utf8');
const digest = value => createHash('sha256').update(value).digest('hex');
const published = read('vilda_vault.js');
// Nad tą warstwą leżą późniejsze: P-GH-KOREKTA-WIZYTY i P-BRAMA-DWA-OKNA.
const vault = restoreGhVisitCorrectionVaultBaseline(restoreMeasurementTwoWindowsVaultBaseline(restoreDeletionTraceVaultBaseline(restoreTreatmentPointVaultBaseline(restoreGrowthRecoveryVaultBaseline(restoreRecoveryWaitVaultBaseline(published))))));
const manifest = JSON.parse(read('runtime/clinical-workspace-v1/manifest.json'));
const native = source => source.slice(source.indexOf('BEGIN VILDA CLINICAL WORKSPACE NATIVE V1'),
  source.indexOf('END VILDA CLINICAL WORKSPACE NATIVE V1'));
// Miejsca, których ta warstwa nie zmienia: pary punkt–wiersz, wiersz dla wieku kostnego, bramka zapisu, kontekst
// i łączenie takich samych pomiarów (w `GrowthRejoin` dochodzą dwa wywołania). W `BbaWizyta` zmienia jeden wiersz: wynik usunięty z wizyty zostaje usunięty.
const between = (source, from, to) => source.slice(source.indexOf(from), source.indexOf(to, source.indexOf(from)));
const untouched = source => [['  function tempoMeasurements(', '  function boneAgeRow('], ['  function boneAgeRow(', '\n  }\n'],
  ['function BbaLata(', 'function BbaWizyta('], ['function BAK_kontekst(', '\n}\n'], ['/* P-LACZENIE-POMIAROW', 'function GrowthRejoin('],
  ['function GrowthComplete(', 'function VisitAssertExpected(']]
  .map(([from, to]) => between(source, from, to));

describe('P-WIEK-KOSTNY-ODCZYT • warstwa sejfu nad P-ODCZYT-PLAN', () => {
  it('odtwarza poprzedni obraz bajt w bajt i nie zmienia fragmentu natywnego', () => {
    const base = restoreBoneAgeReadVaultBaseline(vault);
    expect(digest(published)).toBe(manifest.publicVaultSHA256);
    expect(digest(base)).toBe('cc2f56e8f4e0afbe4076f61c4f3f7a9c16637cad252701301d30d79276a68e57');
    expect(base).not.toContain('P-WIEK-KOSTNY-ODCZYT');
    expect(base).toContain('P-ODCZYT-PLAN');
    expect(restoreBoneAgeReadVaultBaseline(base)).toBe(base);
    expect(applyBoneAgeReadVaultDelta(base)).toBe(vault);
    expect(native(vault)).toBe(native(base));
    expect(native(vault).length).toBeGreaterThan(1000);
  });

  it('nie zmienia dopasowania punktów GH do wierszy ani bramki zapisu wieku kostnego', () => {
    const parts = untouched(vault);
    for (const part of parts) expect(part.length).toBeGreaterThan(100);
    expect(parts).toEqual(untouched(restoreBoneAgeReadVaultBaseline(vault)));
    const rejoin = source => between(source, 'function GrowthRejoin(', 'function GrowthComplete(');
    expect(rejoin(vault).replace('{ now.uid = row.uid; MeasurementStudyNumbered(form.advanced, now); }', 'now.uid = row.uid;')
      .replace('  MeasurementStudyRejoined(head, same);\n', '')).toBe(rejoin(restoreBoneAgeReadVaultBaseline(vault)));
  });

  it('łańcuch warstw zdejmuje ją i nakłada w swoim miejscu', () => {
    const base = restoreSessionRestoreVaultBaseline(published);
    expect(digest(base)).toBe('bbdd6e0c1e53df91647d7a2bc67ee8978aaa536b1d6404612afc784058191c29');
    expect(applySessionRestoreVaultDelta(base)).toBe(published);
  });

  it('odrzuca zmienione wejście, zmieniony tekst warstwy i podwójne nałożenie', () => {
    const base = restoreBoneAgeReadVaultBaseline(vault);
    expect(() => applyBoneAgeReadVaultDelta(base + '\n')).toThrow();
    expect(() => applyBoneAgeReadVaultDelta(vault)).toThrow();
    for (const altered of [vault + '\n', vault.replace('MeasurementStudies(payload,visit?undefined:l)', 'MeasurementStudies(payload)')]) {
      expect(altered).not.toBe(vault);
      expect(() => restoreBoneAgeReadVaultBaseline(altered)).toThrow();
    }
  });
});
