import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { applyMatchingCopyVaultDelta, restoreMatchingCopyVaultBaseline } from '../../tools/zgodna-kopia-vault-delta.mjs';
import { restoreBoneAgeReadVaultBaseline } from '../../tools/wiek-kostny-odczyt-vault-delta.mjs';
import { restoreGhVisitCorrectionVaultBaseline } from '../../tools/gh-korekta-wizyty-vault-delta.mjs';
import { restoreDeletionTraceVaultBaseline } from '../../tools/slad-usuniecia-vault-delta.mjs';
import { restoreTreatmentPointVaultBaseline } from '../../tools/gh-punkt-dwa-urzadzenia-vault-delta.mjs';
import { restoreMeasurementTwoWindowsVaultBaseline } from '../../tools/measurement-two-windows-vault-delta.mjs';
import { restoreGrowthRecoveryVaultBaseline } from '../../tools/growth-recovery-vault-delta.mjs';
import { restoreRecoveryWaitVaultBaseline } from '../../tools/recovery-wait-vault-delta.mjs';
import { restoreMeasurementAgeDayVaultBaseline } from '../../tools/measurement-age-day-vault-delta.mjs';
import { restoreCardReadPlanVaultBaseline } from '../../tools/odczyt-plan-vault-delta.mjs';
import { restoreMeasurementMergeVaultBaseline } from '../../tools/laczenie-pomiarow-vault-delta.mjs';
import { applySessionRestoreVaultDelta, restoreSessionRestoreVaultBaseline } from '../../tools/session-restore-vault-delta.mjs';

const read = path => readFileSync(new URL('../../' + path, import.meta.url), 'utf8');
const digest = value => createHash('sha256').update(value).digest('hex');
// Nad tą warstwą leżą późniejsze: P-BRAMA-WIEK-DZIEN, P-LACZENIE-POMIAROW,
// P-ODCZYT-PLAN, P-WIEK-KOSTNY-ODCZYT, P-GH-KOREKTA-WIZYTY i P-BRAMA-DWA-OKNA.
const published = read('vilda_vault.js');
const vault = restoreMeasurementAgeDayVaultBaseline(restoreMeasurementMergeVaultBaseline(restoreCardReadPlanVaultBaseline(restoreBoneAgeReadVaultBaseline(
  restoreGhVisitCorrectionVaultBaseline(restoreMeasurementTwoWindowsVaultBaseline(restoreDeletionTraceVaultBaseline(restoreTreatmentPointVaultBaseline(restoreGrowthRecoveryVaultBaseline(restoreRecoveryWaitVaultBaseline(published))))))))));
const manifest = JSON.parse(read('runtime/clinical-workspace-v1/manifest.json'));
const native = source => source.slice(source.indexOf('BEGIN VILDA CLINICAL WORKSPACE NATIVE V1'),
  source.indexOf('END VILDA CLINICAL WORKSPACE NATIVE V1'));
// VildaGrowthHistory: od reguły przeglądu do odpowiedzi lekarza, czyli review, pending i clinical.
const zakres = source => source.slice(source.indexOf('  // Only an unambiguous linked observation'), source.indexOf('  function resolve(payload,choices) {'));
const brama = source => source.slice(source.indexOf('function BbaDawny('), source.indexOf('// Pomiar samej wizyty z glowy:'));
const pending = source => source.slice(source.indexOf('  function pending(payload) {'), source.indexOf('  function clinical(payload) {'));

describe('P-ZGODNA-KOPIA • warstwa sejfu nad P-PARA-POMIARU', () => {
  it('odtwarza poprzedni obraz bajt w bajt i zmienia tylko przegląd i odczyt historii oraz rozpoznanie dawnego wiersza w bramie zapisu', () => {
    const base = restoreMatchingCopyVaultBaseline(vault);
    expect(digest(published)).toBe(manifest.publicVaultSHA256);
    expect(digest(base)).toBe('8f3666a0300665151b706bfc0c10313c49a1c04be10896751a42dc0fafd885ce');
    expect(base).not.toContain('P-ZGODNA-KOPIA');
    expect(base).toContain('P-PARA-POMIARU');
    expect(restoreMatchingCopyVaultBaseline(base)).toBe(base);
    expect(applyMatchingCopyVaultDelta(base)).toBe(vault);
    expect(zakres(vault)).not.toBe(zakres(base));
    expect(vault.replace(zakres(vault), () => zakres(base)).replace(brama(vault), () => brama(base))).toBe(base);
    expect(brama(base)).toMatch(/return null;\n}\n$/);
    expect(pending(vault)).toBe(pending(base));
    expect(pending(base).length).toBeGreaterThan(100);
    expect(native(vault)).toBe(native(base));
    expect(native(vault).length).toBeGreaterThan(1000);
  });

  it('łańcuch warstw zdejmuje ją i nakłada w swoim miejscu', () => {
    const base = restoreSessionRestoreVaultBaseline(published);
    expect(digest(base)).toBe('bbdd6e0c1e53df91647d7a2bc67ee8978aaa536b1d6404612afc784058191c29');
    expect(applySessionRestoreVaultDelta(base)).toBe(published);
  });

  it('odrzuca zmienione wejście, zmieniony tekst warstwy i podwójne nałożenie', () => {
    const base = restoreMatchingCopyVaultBaseline(vault);
    expect(() => applyMatchingCopyVaultDelta(base + '\n')).toThrow();
    expect(() => applyMatchingCopyVaultDelta(vault)).toThrow();
    for (const altered of [vault + '\n', vault.replace('agrees(row,twin) && !therapy(row)', '!therapy(row)')]) {
      expect(altered).not.toBe(vault);
      expect(() => restoreMatchingCopyVaultBaseline(altered)).toThrow();
    }
  });
});
