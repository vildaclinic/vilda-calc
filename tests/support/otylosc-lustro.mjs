// P-OTYLOSC-DO-KARTY, etap 4, PR B: wspólne kroki testów leczenia otyłości w wizycie (otylosc-kontynuacja-wizyta, wyloguj-pytanie-okna).
// Sejf efemeryczny, osoby i wpisy WYŁĄCZNIE fikcyjne.
import { expect } from '@playwright/test';
import { runCardAction } from './gabinet-visit-navigation.mjs';
import { SEKCJA, WEGOVY, leczenie } from './otylosc-sekcja.mjs';

export const KONTYNUACJA = { type: 'continue', dateISO: '2026-12-01', weightSource: 'pacjent', heightSource: 'pacjent' };

/** Wpis dodany prawdziwym dziennikiem (jak „+ Kontynuacja” albo inne urządzenie). */
export const wpis = (frame, id, dane) => frame.evaluate(async ({ pid, d }) => {
  const D = window.VildaDziennikOtylosci, n = await window.VildaVault.getNewestSnapshot(pid);
  const plan = D.planNowego(await D.wczytaj(pid, n ? n.payload.obesityTherapyPoints : []), pid, d);
  if (!plan.ok) throw new Error(JSON.stringify(plan.bledy));
  await D.zapisz(pid, plan.wersje);
}, { pid: id, d: { ageYears: 13, ageMonths: 5, weight: 68, height: 151, dose: '2,4 mg / tydz.', ...WEGOVY, ...dane } });
/** Wszystkie wizyty: data, rewizja, chwila zapisu, masa i lista; `leczony` — pacjent na liście „aktualnie leczeni”. */
export const wSejfie = (frame, id) => frame.evaluate(async (pid) => {
  const V = window.VildaVault, wizyty = await V.getPatientVisits(pid);
  return { wizyty: wizyty.map((w) => ({ data: w.clinicalDateISO, rev: w.rev || 0, savedAtISO: w.savedAtISO, masa: w.payload.user?.weight,
    lista: (w.payload.obesityTherapyPoints || []).map((p) => `${p.type} ${p.dateISO}`) })).sort((a, b) => (a.data < b.data ? -1 : 1)),
    leczony: (await V.previewPatientListRule({ type: 'obesity', drugKey: '', scope: 'active' })).patientIds.includes(pid) };
}, id);
export async function tryb(frame, id, mode) {
  await expect.poll(() => frame.evaluate((i) => { const s = window.VildaHomeEncounter.state(i); return s.busy ? 'zajęta' : s.mode; }, id), { timeout: 30_000 }).toBe(mode);
}
/** Zakładka „Leczenie” Karty w Gabinecie z sekcją „Leczenie otyłości”. */
export async function doLeczenia(frame) {
  await leczenie(frame);
  await expect(frame.locator(SEKCJA)).toBeVisible();
}
/** Karta gotowa na następne działanie (jak openVisitAnalysis): zakończona wizyta wczytuje pacjenta jeszcze raz. */
export const gotowa = (frame, id) => frame.waitForFunction((i) => !window.VildaHomeEncounter.state(i).busy && window.VildaSaveStatusIndicator.getCurrentDecision()?.ready
  && !window.VildaDataImportExport.getPatientLoadPresentation(), id);
export async function otworzOstatnia(frame, id) { await gotowa(frame, id); await runCardAction(frame, 'edit'); await tryb(frame, id, 'edit'); }
// Kliknięcie w chwili, gdy otwierana wizyta jeszcze się wczytuje, nie kończy jej (także przed etapem 4), więc najpierw gotowa Karta.
export async function zakoncz(frame, id) { await gotowa(frame, id); await runCardAction(frame, 'finish'); await tryb(frame, id, 'browse'); }
/** Widok karty: Przegląd | Wpisy | Analiza (kolejność zakładek wg data-widok). */
export const widok = (frame, nazwa) => frame.locator(`${SEKCJA} .vilda-ko-seg [data-widok="${nazwa}"]`);
