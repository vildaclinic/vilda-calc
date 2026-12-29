import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { applyDeletionTraceVaultDelta, restoreDeletionTraceVaultBaseline } from '../../tools/slad-usuniecia-vault-delta.mjs';
import { applySessionRestoreVaultDelta, restoreSessionRestoreVaultBaseline } from '../../tools/session-restore-vault-delta.mjs';

const read = path => readFileSync(new URL('../../' + path, import.meta.url), 'utf8');
const digest = value => createHash('sha256').update(value).digest('hex');
const vault = read('vilda_vault.js');
const between = (source, from, to) => source.slice(source.indexOf(from), source.indexOf(to, source.indexOf(from)));

describe('P-SLAD-USUNIECIA • warstwa sejfu nad P-GH-KOREKTA-WIZYTY', () => {
  it('odtwarza poprzedni obraz bajt w bajt', () => {
    const base = restoreDeletionTraceVaultBaseline(vault);
    expect(digest(vault)).toBe(JSON.parse(read('runtime/clinical-workspace-v1/manifest.json')).publicVaultSHA256);
    expect(digest(base)).toBe('6fad99c20b45844bd5e363eaaaedccce534df1f6869a0be9f574f91ce7ab47d8');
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

  it('łańcuch warstw zdejmuje ją pierwszą i nakłada ostatnią', () => {
    expect(applySessionRestoreVaultDelta(restoreSessionRestoreVaultBaseline(vault))).toBe(vault);
  });

  it('odrzuca zmienione wejście i podwójne nałożenie', () => {
    const base = restoreDeletionTraceVaultBaseline(vault);
    expect(() => applyDeletionTraceVaultDelta(base + '\n')).toThrow();
    expect(() => applyDeletionTraceVaultDelta(vault)).toThrow();
    expect(() => restoreDeletionTraceVaultBaseline(vault + '\n')).toThrow();
  });
});
