import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { applyGhVisitCorrectionVaultDelta, restoreGhVisitCorrectionVaultBaseline } from '../../tools/gh-korekta-wizyty-vault-delta.mjs';
import { restoreDeletionTraceVaultBaseline } from '../../tools/slad-usuniecia-vault-delta.mjs';
import { restoreTreatmentPointVaultBaseline } from '../../tools/gh-punkt-dwa-urzadzenia-vault-delta.mjs';
import { restoreMeasurementTwoWindowsVaultBaseline } from '../../tools/measurement-two-windows-vault-delta.mjs';
import { restoreGrowthRecoveryVaultBaseline } from '../../tools/growth-recovery-vault-delta.mjs';
import { restoreRecoveryWaitVaultBaseline } from '../../tools/recovery-wait-vault-delta.mjs';
import { applySessionRestoreVaultDelta, restoreSessionRestoreVaultBaseline } from '../../tools/session-restore-vault-delta.mjs';

const read = path => readFileSync(new URL('../../' + path, import.meta.url), 'utf8');
const digest = value => createHash('sha256').update(value).digest('hex');
const published = read('vilda_vault.js');
// Nad tą warstwą leży późniejsza: P-BRAMA-DWA-OKNA.
const vault = restoreMeasurementTwoWindowsVaultBaseline(restoreDeletionTraceVaultBaseline(restoreTreatmentPointVaultBaseline(restoreGrowthRecoveryVaultBaseline(restoreRecoveryWaitVaultBaseline(published)))));
const manifest = JSON.parse(read('runtime/clinical-workspace-v1/manifest.json'));
const between = (source, from, to) => source.slice(source.indexOf(from), source.indexOf(to, source.indexOf(from)));

describe('P-GH-KOREKTA-WIZYTY • warstwa sejfu nad P-WIEK-KOSTNY-ODCZYT', () => {
  it('odtwarza poprzedni obraz bajt w bajt', () => {
    const base = restoreGhVisitCorrectionVaultBaseline(vault);
    expect(digest(published)).toBe(manifest.publicVaultSHA256);
    expect(digest(base)).toBe('21260adf0960f1bce22580aa0e1f212d5a312e6df21b87ce996c278d3608db08');
    expect(base).not.toContain('P-GH-KOREKTA-WIZYTY');
    expect(restoreGhVisitCorrectionVaultBaseline(base)).toBe(base);
    expect(applyGhVisitCorrectionVaultDelta(base)).toBe(vault);
  });

  it('nie zmienia części natywnej, liczenia pomiarów ani dotychczasowych pytań bramy', () => {
    const base = restoreGhVisitCorrectionVaultBaseline(vault);
    for (const [from, to] of [['BEGIN VILDA CLINICAL WORKSPACE NATIVE V1', 'END VILDA CLINICAL WORKSPACE NATIVE V1'],
      ['  function tempoMeasurements(', '  return Object.freeze('], ['function BbaWizyta(', '\n}\n'],
      ['function MeasurementForeignChange(', 'async function Bb6(']]) {
      expect(between(base, from, to).length).toBeGreaterThan(100);
      expect(between(vault, from, to)).toBe(between(base, from, to));
    }
  });

  it('łańcuch warstw odtwarza bazę i opublikowany sejf', () => {
    const base = restoreSessionRestoreVaultBaseline(published);
    expect(digest(base)).toBe('bbdd6e0c1e53df91647d7a2bc67ee8978aaa536b1d6404612afc784058191c29');
    expect(applySessionRestoreVaultDelta(base)).toBe(published);
  });

  it('odrzuca zmienione wejście, zmieniony tekst warstwy i podwójne nałożenie', () => {
    const base = restoreGhVisitCorrectionVaultBaseline(vault), altered = vault.replace('MeasurementVisitRows(a,p,e,n)', 'MeasurementVisitRows(a,p,e)');
    expect(altered).not.toBe(vault);
    expect(() => applyGhVisitCorrectionVaultDelta(base + '\n')).toThrow();
    expect(() => applyGhVisitCorrectionVaultDelta(vault)).toThrow();
    expect(() => restoreGhVisitCorrectionVaultBaseline(altered)).toThrow();
  });
});
