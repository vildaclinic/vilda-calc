import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { applyTempoGhCopyVaultDelta, restoreTempoGhCopyVaultBaseline } from '../../tools/tempo-gh-kopia-vault-delta.mjs';
import { restoreIntakeCopyVaultBaseline } from '../../tools/intake-copy-correction-vault-delta.mjs';
import { restoreBoneAgeWriteVaultBaseline } from '../../tools/wiek-kostny-zapis-vault-delta.mjs';
import { restoreMeasurementPairVaultBaseline } from '../../tools/para-pomiaru-vault-delta.mjs';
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
import { restoreSessionRestoreVaultBaseline } from '../../tools/session-restore-vault-delta.mjs';

const read = path => readFileSync(new URL('../../' + path, import.meta.url), 'utf8');
const digest = value => createHash('sha256').update(value).digest('hex');
const published = read('vilda_vault.js');
// Nad tą warstwą leżą późniejsze: poprawka pomiaru w Karcie i jego kopia w historii spożycia, a potem
// P-WIEK-KOSTNY-ZAPIS, P-PARA-POMIARU, P-ZGODNA-KOPIA, P-BRAMA-WIEK-DZIEN, P-LACZENIE-POMIAROW,
// P-ODCZYT-PLAN, P-WIEK-KOSTNY-ODCZYT, P-GH-KOREKTA-WIZYTY i P-BRAMA-DWA-OKNA.
const vault = restoreIntakeCopyVaultBaseline(restoreBoneAgeWriteVaultBaseline(restoreMeasurementPairVaultBaseline(
  restoreMatchingCopyVaultBaseline(restoreMeasurementAgeDayVaultBaseline(restoreMeasurementMergeVaultBaseline(restoreCardReadPlanVaultBaseline(restoreBoneAgeReadVaultBaseline(
  restoreGhVisitCorrectionVaultBaseline(restoreMeasurementTwoWindowsVaultBaseline(restoreDeletionTraceVaultBaseline(restoreTreatmentPointVaultBaseline(restoreGrowthRecoveryVaultBaseline(restoreRecoveryWaitVaultBaseline(published))))))))))))));
const previous = read('tools/tempo-vault-history.fragment.txt');
const current = read('tools/tempo-gh-kopia-vault.fragment.txt');
const manifest = JSON.parse(read('runtime/clinical-workspace-v1/manifest.json'));
const native = source => source.slice(source.indexOf('BEGIN VILDA CLINICAL WORKSPACE NATIVE V1'),
  source.indexOf('END VILDA CLINICAL WORKSPACE NATIVE V1'));

describe('P-TEMPO-GH-KOPIA • warstwa sejfu nad przywracaniem sesji', () => {
  it('zastępuje tylko readable fragment tempoMeasurements i odtwarza poprzedni obraz bajt w bajt', () => {
    const base = restoreTempoGhCopyVaultBaseline(vault);
    expect(digest(published)).toBe(manifest.publicVaultSHA256);
    expect(digest(vault)).toBe('9130a999038107e1c05c3ebd94b4e931fa4adc8d7e958d4ae3ef1169e315a922');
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
