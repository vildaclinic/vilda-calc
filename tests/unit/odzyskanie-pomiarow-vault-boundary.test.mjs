import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { applyGrowthRecoveryVaultDelta, restoreGrowthRecoveryVaultBaseline } from '../../tools/growth-recovery-vault-delta.mjs';
import { applySessionRestoreVaultDelta, restoreSessionRestoreVaultBaseline } from '../../tools/session-restore-vault-delta.mjs';

const read = path => readFileSync(new URL('../../' + path, import.meta.url), 'utf8');
const digest = value => createHash('sha256').update(value).digest('hex');
const vault = read('vilda_vault.js');
const manifest = JSON.parse(read('runtime/clinical-workspace-v1/manifest.json'));
const native = source => source.slice(source.indexOf('BEGIN VILDA CLINICAL WORKSPACE NATIVE V1'),
  source.indexOf('END VILDA CLINICAL WORKSPACE NATIVE V1'));

describe('P-PRO-HISTORY • warstwa sejfu „Odzyskanie pomiarów z wcześniejszej wizyty” nad P-GH-PUNKT-DWA-URZADZENIA', () => {
  it('odtwarza poprzedni obraz bajt w bajt i nie zmienia fragmentu natywnego', () => {
    const base = restoreGrowthRecoveryVaultBaseline(vault);
    expect(digest(vault)).toBe(manifest.publicVaultSHA256);
    expect(digest(base)).toBe('c86f3d52bc410262191efc033bf8e365f5a5eb83ffce07291def01c488dd2d0a');
    expect(base).not.toContain('GrowthRecover');
    expect(base).toContain('P-GH-PUNKT-DWA-URZADZENIA');
    expect(restoreGrowthRecoveryVaultBaseline(base)).toBe(base);
    expect(applyGrowthRecoveryVaultDelta(base)).toBe(vault);
    expect(native(vault)).toBe(native(base));
    expect(native(vault).length).toBeGreaterThan(1000);
  });

  it('łańcuch warstw zdejmuje ją pierwszą i nakłada ostatnią', () => {
    const base = restoreSessionRestoreVaultBaseline(vault);
    expect(digest(base)).toBe('bbdd6e0c1e53df91647d7a2bc67ee8978aaa536b1d6404612afc784058191c29');
    expect(applySessionRestoreVaultDelta(base)).toBe(vault);
  });

  it('odrzuca zmienione wejście, zmieniony tekst warstwy i podwójne nałożenie', () => {
    const base = restoreGrowthRecoveryVaultBaseline(vault);
    expect(() => applyGrowthRecoveryVaultDelta(base + '\n')).toThrow();
    expect(() => applyGrowthRecoveryVaultDelta(vault)).toThrow();
    for (const altered of [vault + '\n', vault.replace("if (MeasurementMode() !== 'pro') return null;", '')]) {
      expect(altered).not.toBe(vault);
      expect(() => restoreGrowthRecoveryVaultBaseline(altered)).toThrow();
    }
  });
});
