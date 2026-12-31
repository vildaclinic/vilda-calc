import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { applyMeasurementMergeVaultDelta, restoreMeasurementMergeVaultBaseline } from '../../tools/laczenie-pomiarow-vault-delta.mjs';
import { restoreCardReadPlanVaultBaseline } from '../../tools/odczyt-plan-vault-delta.mjs';
import { applySessionRestoreVaultDelta, restoreSessionRestoreVaultBaseline } from '../../tools/session-restore-vault-delta.mjs';
import { restoreBoneAgeReadVaultBaseline } from '../../tools/wiek-kostny-odczyt-vault-delta.mjs';
import { restoreGhVisitCorrectionVaultBaseline } from '../../tools/gh-korekta-wizyty-vault-delta.mjs';
import { restoreDeletionTraceVaultBaseline } from '../../tools/slad-usuniecia-vault-delta.mjs';
import { restoreTreatmentPointVaultBaseline } from '../../tools/gh-punkt-dwa-urzadzenia-vault-delta.mjs';
import { restoreMeasurementTwoWindowsVaultBaseline } from '../../tools/measurement-two-windows-vault-delta.mjs';
import { restoreGrowthRecoveryVaultBaseline } from '../../tools/growth-recovery-vault-delta.mjs';
import { restoreRecoveryWaitVaultBaseline } from '../../tools/recovery-wait-vault-delta.mjs';

const read = path => readFileSync(new URL('../../' + path, import.meta.url), 'utf8');
const digest = value => createHash('sha256').update(value).digest('hex');
const published = read('vilda_vault.js');
// Nad tą warstwą leżą późniejsze: P-ODCZYT-PLAN, P-WIEK-KOSTNY-ODCZYT, P-GH-KOREKTA-WIZYTY i P-BRAMA-DWA-OKNA.
const vault = restoreCardReadPlanVaultBaseline(restoreBoneAgeReadVaultBaseline(
  restoreGhVisitCorrectionVaultBaseline(restoreMeasurementTwoWindowsVaultBaseline(restoreDeletionTraceVaultBaseline(restoreTreatmentPointVaultBaseline(restoreGrowthRecoveryVaultBaseline(restoreRecoveryWaitVaultBaseline(published))))))));
const manifest = JSON.parse(read('runtime/clinical-workspace-v1/manifest.json'));
const native = source => source.slice(source.indexOf('BEGIN VILDA CLINICAL WORKSPACE NATIVE V1'),
  source.indexOf('END VILDA CLINICAL WORKSPACE NATIVE V1'));
// Warstwa zmienia tylko te miejsca: łączenie kart, zabezpieczenie zapisu i jego wywołanie,
// ponowienie zapisu po scaleniu i samą regułę.
const miejsca = source => [['function Bsc2(', 'function Bsc1('], ['function Bsc1(', '// P-SCALANIE-SEKCJE (przeglad'],
  ['async function Bb6(', '/* P-WIEK-KOSTNY-WIZYTY: kontekst v1'], ['function BAK_legacyNo(', 'async function _e('], ['function Bdo_dopisz(', '// P-ZAPIS-USUNIETEJ, poprawka po przegladzie'],
  ['Ba2=!!(m&&typeof n.baseSnapshotId=="string"', 'if(Ba2&&MeasurementUseBasic()){const Ba3=no('],
  [source.includes('P-LACZENIE-POMIAROW') ? '/* P-LACZENIE-POMIAROW' : 'function GrowthMergeKey(', 'function VisitAssertExpected(']]
  .map(([od, przed]) => source.slice(source.indexOf(od), source.indexOf(przed)));

describe('P-LACZENIE-POMIAROW • warstwa sejfu nad P-BRAMA-WIEK-DZIEN', () => {
  it('odtwarza poprzedni obraz bajt w bajt i zmienia tylko łączenie pomiarów', () => {
    const base = restoreMeasurementMergeVaultBaseline(vault);
    expect(digest(published)).toBe(manifest.publicVaultSHA256);
    expect(digest(base)).toBe('1d59720cccaa23b32260100bd3d5f601a4411b339f3dc7a3876ea5128486a1c6');
    expect(base).not.toContain('P-LACZENIE-POMIAROW');
    expect(base).toContain('P-BRAMA-WIEK-DZIEN');
    expect(restoreMeasurementMergeVaultBaseline(base)).toBe(base);
    expect(applyMeasurementMergeVaultDelta(base)).toBe(vault);
    expect(vault.split(read('tools/laczenie-pomiarow-vault.fragment.txt'))).toHaveLength(2);
    expect(vault).not.toContain('GrowthMergeKey');
    const przed = miejsca(base), po = miejsca(vault);
    for (const [i, tekst] of przed.entries()) {
      expect(tekst.length).toBeGreaterThan(100);
      expect(po[i]).not.toBe(tekst);
    }
    expect(po.reduce((tekst, miejsce, i) => tekst.replace(miejsce, () => przed[i]), vault)).toBe(base);
    expect(native(vault)).toBe(native(base));
    expect(native(vault).length).toBeGreaterThan(1000);
  });

  it('łańcuch warstw zdejmuje ją i nakłada w swoim miejscu', () => {
    const base = restoreSessionRestoreVaultBaseline(published);
    expect(digest(base)).toBe('bbdd6e0c1e53df91647d7a2bc67ee8978aaa536b1d6404612afc784058191c29');
    expect(restoreSessionRestoreVaultBaseline(restoreMeasurementMergeVaultBaseline(vault))).toBe(base);
    expect(applySessionRestoreVaultDelta(base)).toBe(published);
  });

  it('odrzuca zmienione wejście, zmieniony tekst warstwy i podwójne nałożenie', () => {
    const base = restoreMeasurementMergeVaultBaseline(vault);
    expect(() => applyMeasurementMergeVaultDelta(base + '\n')).toThrow();
    expect(() => applyMeasurementMergeVaultDelta(vault)).toThrow();
    for (const altered of [vault + '\n', vault.replace('older(item) !== older(row) :', 'true :')]) {
      expect(altered).not.toBe(vault);
      expect(() => restoreMeasurementMergeVaultBaseline(altered)).toThrow();
    }
  });
});
