import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { applyMeasurementPairVaultDelta, restoreMeasurementPairVaultBaseline } from '../../tools/para-pomiaru-vault-delta.mjs';
import { restoreBoneAgeReadVaultBaseline } from '../../tools/wiek-kostny-odczyt-vault-delta.mjs';
import { restoreGhVisitCorrectionVaultBaseline } from '../../tools/gh-korekta-wizyty-vault-delta.mjs';
import { restoreDeletionTraceVaultBaseline } from '../../tools/slad-usuniecia-vault-delta.mjs';
import { restoreTreatmentPointVaultBaseline } from '../../tools/gh-punkt-dwa-urzadzenia-vault-delta.mjs';
import { restoreMeasurementTwoWindowsVaultBaseline } from '../../tools/measurement-two-windows-vault-delta.mjs';
import { restoreGrowthRecoveryVaultBaseline } from '../../tools/growth-recovery-vault-delta.mjs';
import { restoreRecoveryWaitVaultBaseline } from '../../tools/recovery-wait-vault-delta.mjs';
import { restoreMeasurementAgeDayVaultBaseline } from '../../tools/measurement-age-day-vault-delta.mjs';
import { restoreCardReadPlanVaultBaseline } from '../../tools/odczyt-plan-vault-delta.mjs';
import { restoreMeasurementMergeVaultBaseline } from '../../tools/laczenie-pomiarow-vault-delta.mjs';
import { restoreMatchingCopyVaultBaseline } from '../../tools/zgodna-kopia-vault-delta.mjs';
import { applySessionRestoreVaultDelta, restoreSessionRestoreVaultBaseline } from '../../tools/session-restore-vault-delta.mjs';

const read = path => readFileSync(new URL('../../' + path, import.meta.url), 'utf8');
const digest = value => createHash('sha256').update(value).digest('hex');
const published = read('vilda_vault.js');
// Nad tą warstwą leżą późniejsze: P-ZGODNA-KOPIA, P-BRAMA-WIEK-DZIEN, P-LACZENIE-POMIAROW,
// P-ODCZYT-PLAN, P-WIEK-KOSTNY-ODCZYT, P-GH-KOREKTA-WIZYTY i P-BRAMA-DWA-OKNA.
const vault = restoreMatchingCopyVaultBaseline(restoreMeasurementAgeDayVaultBaseline(restoreMeasurementMergeVaultBaseline(restoreCardReadPlanVaultBaseline(restoreBoneAgeReadVaultBaseline(
  restoreGhVisitCorrectionVaultBaseline(restoreMeasurementTwoWindowsVaultBaseline(restoreDeletionTraceVaultBaseline(restoreTreatmentPointVaultBaseline(restoreGrowthRecoveryVaultBaseline(restoreRecoveryWaitVaultBaseline(published)))))))))));
const manifest = JSON.parse(read('runtime/clinical-workspace-v1/manifest.json'));
const native = source => source.slice(source.indexOf('BEGIN VILDA CLINICAL WORKSPACE NATIVE V1'),
  source.indexOf('END VILDA CLINICAL WORKSPACE NATIVE V1'));

describe('P-PARA-POMIARU • warstwa sejfu nad P-WIEK-KOSTNY-ZAPIS', () => {
  it('odtwarza poprzedni obraz bajt w bajt i nie zmienia fragmentu natywnego', () => {
    const base = restoreMeasurementPairVaultBaseline(vault);
    expect(digest(published)).toBe(manifest.publicVaultSHA256);
    expect(digest(vault)).toBe('8f3666a0300665151b706bfc0c10313c49a1c04be10896751a42dc0fafd885ce');
    expect(digest(base)).toBe('c52cbcc99cc1a56c12d3efdee3a5ec445cad352d5b3dc96aae8751705f74c6ff');
    expect(base).not.toContain('P-PARA-POMIARU');
    expect(base).toContain('P-WIEK-KOSTNY-ZAPIS');
    expect(restoreMeasurementPairVaultBaseline(base)).toBe(base);
    expect(applyMeasurementPairVaultDelta(base)).toBe(vault);
    expect(native(vault)).toBe(native(base));
    expect(native(vault).length).toBeGreaterThan(1000);
  });

  it('łańcuch warstw nakłada ją i zdejmuje', () => {
    const base = restoreSessionRestoreVaultBaseline(published);
    expect(digest(base)).toBe('bbdd6e0c1e53df91647d7a2bc67ee8978aaa536b1d6404612afc784058191c29');
    expect(applySessionRestoreVaultDelta(base)).toBe(published);
  });

  it('odrzuca zmienione wejście, zmieniony tekst warstwy i podwójne nałożenie', () => {
    const base = restoreMeasurementPairVaultBaseline(vault);
    expect(() => applyMeasurementPairVaultDelta(base + '\n')).toThrow();
    expect(() => applyMeasurementPairVaultDelta(vault)).toThrow();
    for (const altered of [vault + '\n', vault.replace('if (!group || group.ambiguous) continue;', 'if (!group) continue;')]) {
      expect(altered).not.toBe(vault);
      expect(() => restoreMeasurementPairVaultBaseline(altered)).toThrow();
    }
  });
});
