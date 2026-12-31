import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { applyTreatmentPointVaultDelta, restoreTreatmentPointVaultBaseline } from '../../tools/gh-punkt-dwa-urzadzenia-vault-delta.mjs';
import { restoreGrowthRecoveryVaultBaseline } from '../../tools/growth-recovery-vault-delta.mjs';
import { restoreRecoveryWaitVaultBaseline } from '../../tools/recovery-wait-vault-delta.mjs';
import { applySessionRestoreVaultDelta, restoreSessionRestoreVaultBaseline } from '../../tools/session-restore-vault-delta.mjs';

const read = path => readFileSync(new URL('../../' + path, import.meta.url), 'utf8');
const digest = value => createHash('sha256').update(value).digest('hex');
const published = read('vilda_vault.js');
// Nad tą warstwą leży odzyskanie pomiarów z wcześniejszej wizyty.
const vault = restoreGrowthRecoveryVaultBaseline(restoreRecoveryWaitVaultBaseline(published));
const between = (source, from, to) => source.slice(source.indexOf(from), source.indexOf(to, source.indexOf(from)));

describe('P-GH-PUNKT-DWA-URZADZENIA • warstwa sejfu nad P-SLAD-USUNIECIA', () => {
  it('odtwarza poprzedni obraz bajt w bajt', () => {
    const base = restoreTreatmentPointVaultBaseline(vault);
    expect(digest(published)).toBe(JSON.parse(read('runtime/clinical-workspace-v1/manifest.json')).publicVaultSHA256);
    expect(digest(base)).toBe('37eb637f519c9dd1aa36cbefa92dae9d72b0503ad3fc0c61515d9111c958fce2');
    expect(base).not.toContain('P-GH-PUNKT-DWA-URZADZENIA');
    expect(restoreTreatmentPointVaultBaseline(base)).toBe(base);
    expect(applyTreatmentPointVaultDelta(base)).toBe(vault);
  });

  it('nie zmienia części natywnej, liczenia pomiarów ani porównania dopisanych i poprawionych pomiarów', () => {
    const base = restoreTreatmentPointVaultBaseline(vault);
    for (const [from, to] of [['BEGIN VILDA CLINICAL WORKSPACE NATIVE V1', 'END VILDA CLINICAL WORKSPACE NATIVE V1'],
      ['  function tempoMeasurements(', '  return Object.freeze('], ['function MeasurementForeignChange(', '\n}\n'], ['function MeasurementFormerKey(', '\n}\n']]) {
      expect(between(base, from, to).length).toBeGreaterThan(100);
      expect(between(vault, from, to)).toBe(between(base, from, to));
    }
  });

  it('łańcuch warstw zdejmuje ją i nakłada', () => {
    expect(applySessionRestoreVaultDelta(restoreSessionRestoreVaultBaseline(published))).toBe(published);
  });

  it('odrzuca zmienione wejście i podwójne nałożenie', () => {
    const base = restoreTreatmentPointVaultBaseline(vault);
    expect(() => applyTreatmentPointVaultDelta(base + '\n')).toThrow();
    expect(() => applyTreatmentPointVaultDelta(vault)).toThrow();
    expect(() => restoreTreatmentPointVaultBaseline(vault + '\n')).toThrow();
  });
});
