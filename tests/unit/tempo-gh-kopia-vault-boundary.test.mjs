import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { applyTempoGhCopyVaultDelta, restoreTempoGhCopyVaultBaseline } from '../../tools/tempo-gh-kopia-vault-delta.mjs';
import { restoreSessionRestoreVaultBaseline } from '../../tools/session-restore-vault-delta.mjs';

const read = path => readFileSync(new URL('../../' + path, import.meta.url), 'utf8');
const digest = value => createHash('sha256').update(value).digest('hex');
const vault = read('vilda_vault.js');
const previous = read('tools/tempo-vault-history.fragment.txt');
const current = read('tools/tempo-gh-kopia-vault.fragment.txt');
const manifest = JSON.parse(read('runtime/clinical-workspace-v1/manifest.json'));
const native = source => source.slice(source.indexOf('BEGIN VILDA CLINICAL WORKSPACE NATIVE V1'),
  source.indexOf('END VILDA CLINICAL WORKSPACE NATIVE V1'));

describe('P-TEMPO-GH-KOPIA • warstwa sejfu nad przywracaniem sesji', () => {
  it('zastępuje tylko readable fragment tempoMeasurements i odtwarza poprzedni obraz bajt w bajt', () => {
    const base = restoreTempoGhCopyVaultBaseline(vault);
    expect(digest(vault)).toBe(manifest.publicVaultSHA256);
    expect(digest(base)).toBe('aef299c5de3501166c51c7de92916f15081d31ab0c611532d5915d4ba93b6a05');
    expect(vault.split(current)).toHaveLength(2);
    expect(vault.split(previous)).toHaveLength(1);
    expect(base.split(previous)).toHaveLength(2);
    expect(base).not.toContain('P-TEMPO-GH-KOPIA');
    expect(restoreTempoGhCopyVaultBaseline(base)).toBe(base);
    expect(applyTempoGhCopyVaultDelta(base)).toBe(vault);
    expect(native(vault)).toBe(native(base));
    expect(native(vault).length).toBeGreaterThan(1000);
  });

  it('starsze warstwy nadal odtwarzają swoje zatwierdzone obrazy', () => {
    expect(digest(restoreSessionRestoreVaultBaseline(vault)))
      .toBe('bbdd6e0c1e53df91647d7a2bc67ee8978aaa536b1d6404612afc784058191c29');
  });

  it('odrzuca zmienione wejście, zmieniony fragment i podwójne nałożenie', () => {
    const base = restoreTempoGhCopyVaultBaseline(vault);
    expect(() => applyTempoGhCopyVaultDelta(base + '\n')).toThrow();
    expect(() => applyTempoGhCopyVaultDelta(vault)).toThrow();
    for (const altered of [vault + '\n', vault.replace('<= 0.11', '<= 0.2'), vault.replace(current, previous + '//')]) {
      expect(altered).not.toBe(vault);
      expect(() => applyTempoGhCopyVaultDelta(restoreTempoGhCopyVaultBaseline(altered))).toThrow();
    }
  });
});
