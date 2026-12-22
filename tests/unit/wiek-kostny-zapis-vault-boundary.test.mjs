import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { applyBoneAgeWriteVaultDelta, restoreBoneAgeWriteVaultBaseline } from '../../tools/wiek-kostny-zapis-vault-delta.mjs';
import { applyTempoGhCopyVaultDelta, restoreTempoGhCopyVaultBaseline } from '../../tools/tempo-gh-kopia-vault-delta.mjs';

const read = path => readFileSync(new URL('../../' + path, import.meta.url), 'utf8');
const digest = value => createHash('sha256').update(value).digest('hex');
const vault = read('vilda_vault.js');
const manifest = JSON.parse(read('runtime/clinical-workspace-v1/manifest.json'));
const native = source => source.slice(source.indexOf('BEGIN VILDA CLINICAL WORKSPACE NATIVE V1'),
  source.indexOf('END VILDA CLINICAL WORKSPACE NATIVE V1'));

describe('P-WIEK-KOSTNY-ZAPIS • warstwa sejfu nad P-TEMPO-GH-KOPIA', () => {
  it('odtwarza poprzedni obraz bajt w bajt i nie zmienia fragmentu natywnego', () => {
    const base = restoreBoneAgeWriteVaultBaseline(vault);
    expect(digest(vault)).toBe(manifest.publicVaultSHA256);
    expect(digest(base)).toBe('9130a999038107e1c05c3ebd94b4e931fa4adc8d7e958d4ae3ef1169e315a922');
    expect(base).not.toContain('P-WIEK-KOSTNY-ZAPIS');
    expect(restoreBoneAgeWriteVaultBaseline(base)).toBe(base);
    expect(applyBoneAgeWriteVaultDelta(base)).toBe(vault);
    expect(native(vault)).toBe(native(base));
    expect(native(vault).length).toBeGreaterThan(1000);
  });

  it('niższa warstwa nakłada ją i zdejmuje sama', () => {
    const base = restoreTempoGhCopyVaultBaseline(vault);
    expect(digest(base)).toBe('aef299c5de3501166c51c7de92916f15081d31ab0c611532d5915d4ba93b6a05');
    expect(applyTempoGhCopyVaultDelta(base)).toBe(vault);
  });

  it('odrzuca zmienione wejście, zmieniony tekst warstwy i podwójne nałożenie', () => {
    const base = restoreBoneAgeWriteVaultBaseline(vault);
    expect(() => applyBoneAgeWriteVaultDelta(base + '\n')).toThrow();
    expect(() => applyBoneAgeWriteVaultDelta(vault)).toThrow();
    for (const altered of [vault + '\n', vault.replace('boneAgeYears:bone}', 'boneAgeYears:null}')]) {
      expect(altered).not.toBe(vault);
      expect(() => restoreBoneAgeWriteVaultBaseline(altered)).toThrow();
    }
  });
});
