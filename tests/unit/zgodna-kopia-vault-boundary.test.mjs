import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { applyMatchingCopyVaultDelta, restoreMatchingCopyVaultBaseline } from '../../tools/zgodna-kopia-vault-delta.mjs';
import { applySessionRestoreVaultDelta, restoreSessionRestoreVaultBaseline } from '../../tools/session-restore-vault-delta.mjs';

const read = path => readFileSync(new URL('../../' + path, import.meta.url), 'utf8');
const digest = value => createHash('sha256').update(value).digest('hex');
const vault = read('vilda_vault.js');
const manifest = JSON.parse(read('runtime/clinical-workspace-v1/manifest.json'));
const native = source => source.slice(source.indexOf('BEGIN VILDA CLINICAL WORKSPACE NATIVE V1'),
  source.indexOf('END VILDA CLINICAL WORKSPACE NATIVE V1'));
const review = source => source.slice(source.indexOf('  function review(payload) {'), source.indexOf('  function pending(payload) {'));

describe('P-ZGODNA-KOPIA • warstwa sejfu nad P-PARA-POMIARU', () => {
  it('odtwarza poprzedni obraz bajt w bajt i zmienia tylko VildaGrowthHistory.review', () => {
    const base = restoreMatchingCopyVaultBaseline(vault);
    expect(digest(vault)).toBe(manifest.publicVaultSHA256);
    expect(digest(base)).toBe('8f3666a0300665151b706bfc0c10313c49a1c04be10896751a42dc0fafd885ce');
    expect(base).not.toContain('P-ZGODNA-KOPIA');
    expect(base).toContain('P-PARA-POMIARU');
    expect(restoreMatchingCopyVaultBaseline(base)).toBe(base);
    expect(applyMatchingCopyVaultDelta(base)).toBe(vault);
    expect(review(vault)).not.toBe(review(base));
    expect(vault.replace(review(vault), () => review(base))).toBe(base);
    expect(native(vault)).toBe(native(base));
    expect(native(vault).length).toBeGreaterThan(1000);
  });

  it('łańcuch warstw zdejmuje ją pierwszą i nakłada ostatnią', () => {
    const base = restoreSessionRestoreVaultBaseline(vault);
    expect(digest(base)).toBe('bbdd6e0c1e53df91647d7a2bc67ee8978aaa536b1d6404612afc784058191c29');
    expect(applySessionRestoreVaultDelta(base)).toBe(vault);
  });

  it('odrzuca zmienione wejście, zmieniony tekst warstwy i podwójne nałożenie', () => {
    const base = restoreMatchingCopyVaultBaseline(vault);
    expect(() => applyMatchingCopyVaultDelta(base + '\n')).toThrow();
    expect(() => applyMatchingCopyVaultDelta(vault)).toThrow();
    for (const altered of [vault + '\n', vault.replace('equal(row,twin) && !therapy(row)', '!therapy(row)')]) {
      expect(altered).not.toBe(vault);
      expect(() => restoreMatchingCopyVaultBaseline(altered)).toThrow();
    }
  });
});
