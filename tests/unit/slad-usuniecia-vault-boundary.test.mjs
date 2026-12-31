import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { applyDeletionTraceVaultDelta, restoreDeletionTraceVaultBaseline } from '../../tools/slad-usuniecia-vault-delta.mjs';
import { restoreTreatmentPointVaultBaseline } from '../../tools/gh-punkt-dwa-urzadzenia-vault-delta.mjs';
import { restoreGrowthRecoveryVaultBaseline } from '../../tools/growth-recovery-vault-delta.mjs';
import { restoreRecoveryWaitVaultBaseline } from '../../tools/recovery-wait-vault-delta.mjs';
import { applySessionRestoreVaultDelta, restoreSessionRestoreVaultBaseline } from '../../tools/session-restore-vault-delta.mjs';

const read = path => readFileSync(new URL('../../' + path, import.meta.url), 'utf8');
const digest = value => createHash('sha256').update(value).digest('hex');
const published = read('vilda_vault.js'), vault = restoreTreatmentPointVaultBaseline(restoreGrowthRecoveryVaultBaseline(restoreRecoveryWaitVaultBaseline(published))); // pod P-GH-PUNKT-DWA-URZADZENIA
const between = (source, from, to) => source.slice(source.indexOf(from), source.indexOf(to, source.indexOf(from)));

describe('P-SLAD-USUNIECIA • warstwa sejfu nad P-BRAMA-DWA-OKNA', () => {
  it('odtwarza poprzedni obraz bajt w bajt', () => {
    const base = restoreDeletionTraceVaultBaseline(vault);
    expect(digest(vault)).toBe('37eb637f519c9dd1aa36cbefa92dae9d72b0503ad3fc0c61515d9111c958fce2');
    expect(digest(base)).toBe('0e6d543c4cb173d3f4f26c74eaf91aa751839da3f6cdc3372656ffcea54e14b9');
    expect(base).not.toContain('P-SLAD-USUNIECIA');
    expect(restoreDeletionTraceVaultBaseline(base)).toBe(base);
    expect(applyDeletionTraceVaultDelta(base)).toBe(vault);
  });

  it('nie zmienia części natywnej, liczenia pomiarów ani porównania dopisanych i poprawionych pomiarów', () => {
    const base = restoreDeletionTraceVaultBaseline(vault);
    for (const [from, to] of [['BEGIN VILDA CLINICAL WORKSPACE NATIVE V1', 'END VILDA CLINICAL WORKSPACE NATIVE V1'],
      ['  function tempoMeasurements(', '  return Object.freeze('], ['function MeasurementForeignChange(', '\n}\n'], ['function MeasurementFormerKey(', '\n}\n']]) {
      expect(between(base, from, to).length).toBeGreaterThan(100);
      expect(between(vault, from, to)).toBe(between(base, from, to));
    }
  });

  it('łańcuch warstw odtwarza opublikowany sejf', () => {
    expect(applySessionRestoreVaultDelta(restoreSessionRestoreVaultBaseline(published))).toBe(published);
  });

  it('odrzuca zmienione wejście i podwójne nałożenie', () => {
    const base = restoreDeletionTraceVaultBaseline(vault);
    expect(() => applyDeletionTraceVaultDelta(base + '\n')).toThrow();
    expect(() => applyDeletionTraceVaultDelta(vault)).toThrow();
    expect(() => restoreDeletionTraceVaultBaseline(vault + '\n')).toThrow();
  });
});
