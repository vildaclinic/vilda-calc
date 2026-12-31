import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { applyRecoveryWaitVaultDelta, restoreRecoveryWaitVaultBaseline } from '../../tools/recovery-wait-vault-delta.mjs';
import { applySessionRestoreVaultDelta, restoreSessionRestoreVaultBaseline } from '../../tools/session-restore-vault-delta.mjs';

const read = path => readFileSync(new URL('../../' + path, import.meta.url), 'utf8');
const digest = value => createHash('sha256').update(value).digest('hex');
const vault = read('vilda_vault.js');
const native = source => source.slice(source.indexOf('BEGIN VILDA CLINICAL WORKSPACE NATIVE V1'), source.indexOf('END VILDA CLINICAL WORKSPACE NATIVE V1'));

describe('P-ODZYSKIWANIE-Z-OCZEKIWANIEM • warstwa sejfu', () => {
  it('odtwarza poprzedni obraz bajt w bajt i nie zmienia fragmentu natywnego', () => {
    const base = restoreRecoveryWaitVaultBaseline(vault);
    expect(digest(vault)).toBe(JSON.parse(read('runtime/clinical-workspace-v1/manifest.json')).publicVaultSHA256);
    expect(base).not.toContain('X-Recovery-Case');
    expect(base).toContain('function GrowthRecover(');
    expect(restoreRecoveryWaitVaultBaseline(base)).toBe(base);
    expect(applyRecoveryWaitVaultDelta(base)).toBe(vault);
    expect(native(vault)).toBe(native(base));
    expect(native(vault).length).toBeGreaterThan(1000);
  });
  it('łańcuch warstw zdejmuje ją pierwszą i nakłada ostatnią', () => {
    expect(applySessionRestoreVaultDelta(restoreSessionRestoreVaultBaseline(vault))).toBe(vault);
  });
  it('odrzuca zmienione wejście, zmieniony tekst warstwy i podwójne nałożenie', () => {
    expect(() => applyRecoveryWaitVaultDelta(vault)).toThrow();
    expect(() => applyRecoveryWaitVaultDelta(restoreRecoveryWaitVaultBaseline(vault) + '\n')).toThrow();
    const altered = vault.replace("if(!number || error.code!=='SYNC_RECOVERY_DEVICE_REFUSED') throw error;", '');
    expect(altered).not.toBe(vault);
    expect(() => restoreRecoveryWaitVaultBaseline(altered)).toThrow();
  });
  it('P-OSTRZEZENIE-KODU: ograniczone urządzenie dostaje odmowę, zanim powstanie nowy kod', () => {
    const prepare = vault.slice(vault.indexOf('async function SyncEpochPrepare('), vault.indexOf('async function SyncEpochStatus('));
    expect(prepare.indexOf('SyncEpochFullDevice(await SyncEpochContext())')).toBeGreaterThan(0);
    expect(prepare.indexOf('SyncEpochFullDevice(')).toBeLessThan(prepare.indexOf('VildaSyncEpoch.prepare(account)'));
  });
});
