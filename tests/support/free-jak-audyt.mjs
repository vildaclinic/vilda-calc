// Konto Free ma działać tak jak przed P-BRAMA-DWA-OKNA (decyzja właściciela 2026-12-28). Test uruchamia
// ten sam układ na dwóch sejfach: dzisiejszym i na tym samym bez tej warstwy, czyli bajt w bajt sprzed niej.
import { readFileSync } from 'node:fs';
import { expect } from 'vitest';
import { loadBrowserScript } from './load-browser-script.mjs';
import { restoreDeletionTraceVaultBaseline } from '../../tools/slad-usuniecia-vault-delta.mjs';
import { restoreTreatmentPointVaultBaseline } from '../../tools/gh-punkt-dwa-urzadzenia-vault-delta.mjs';
import { restoreGrowthRecoveryVaultBaseline } from '../../tools/growth-recovery-vault-delta.mjs';
import { restoreRecoveryWaitVaultBaseline } from '../../tools/recovery-wait-vault-delta.mjs';
import { restoreMeasurementTwoWindowsVaultBaseline } from '../../tools/measurement-two-windows-vault-delta.mjs';

let kod;
// Opcja `zrodla` dla urzadzenie() i utworzUrzadzenie().
export const SEJF_Z_AUDYT = { 'vilda_vault.js': win => {
  kod ||= new Function('window', 'globalThis', restoreMeasurementTwoWindowsVaultBaseline(restoreDeletionTraceVaultBaseline(restoreTreatmentPointVaultBaseline(restoreGrowthRecoveryVaultBaseline(restoreRecoveryWaitVaultBaseline(readFileSync(new URL('../../vilda_vault.js', import.meta.url), 'utf8')))))));
  for (const plik of ['vilda_init.js', 'vilda_sync_epoch.js', 'vilda_patient_record_crypto.js', 'vilda_patient_record_history.js']) loadBrowserScript(plik, win);
  kod(win, win);
} };

// Losowe identyfikatory dostają numery w kolejności wystąpienia, a chwile zapisu i liczony z nich skrót przypięcia jeden
// znak. Reszta musi być równa.
export function slad(...dane) {
  const numery = new Map();
  return JSON.stringify(dane, null, 1)
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|\b[0-9a-f]{64}\b/g, id => {
      if (!numery.has(id)) numery.set(id, '#' + numery.size);
      return numery.get(id);
    }).replace(/\d{4}-\d\d-\d\dT[\d:.]+Z/g, 'T')
    .replace(/("h": )"[0-9a-z]+\.[0-9a-z]+"/g, '$1"H"');
}

export const ODPOWIEDZI = ['scal', 'nadpisz', 'anuluj', 'bez okna'];
// `zapisz` testu bramy: te same pytania, ten sam wynik i ten sam zapis po każdej odpowiedzi. Zwraca rodzaje pytań.
export async function freeJakNaAudyt(zapisz, dane, odpowiedzi = ODPOWIEDZI) {
  const rodzaje = [];
  for (const decyzja of odpowiedzi) {
    const [dzis, audyt] = await Promise.all([{}, { zrodla: SEJF_Z_AUDYT }].map(async sejf => {
      const { pytania, wynik, zapisane } = await zapisz({ ...dane, plan: 'free', decyzja, sejf });
      if (!(wynik instanceof Error)) expect(wynik.patientId).toBeTruthy();
      rodzaje.push(...pytania.flat().map(item => item.rodzaj));
      return slad(pytania, wynik instanceof Error ? [wynik.code, wynik.message] : wynik.przyjeteZBazy, zapisane);
    }));
    expect([decyzja, dzis]).toEqual([decyzja, audyt]);
  }
  return rodzaje;
}
