// P-OTYLOSC-DO-KARTY, etap 4, PR B: wspólne kroki testów żółtej linii i listy leczenia w wizycie (home-otylosc-lustro*.spec.mjs).
// Sejf efemeryczny, osoby i wpisy WYŁĄCZNIE fikcyjne.
import { expect } from '@playwright/test';
import { runCardAction } from './gabinet-visit-navigation.mjs';
import { SEKCJA, WEGOVY, leczenie } from './otylosc-sekcja.mjs';

export const POZA = 'Listy pacjentów zobaczą zmianę po zapisie wizyty z 24.11.2026 albo nowej wizyty.';
export const TA = 'Listy pacjentów zobaczą zmianę po zapisie tej wizyty.';
export const STARSZA = 'Zapis tej wizyty nie zmieni list pacjentów. Zmieni je zapis wizyty z 24.11.2026 albo nowej wizyty.';
export const W_KOSZU = 'Bez zapisanej wizyty pacjenta nie ma na listach leczenia otyłości. Wróci na nie po zapisie nowej wizyty albo przywróceniu wizyty z kosza.';
export const TLO = 'rgb(255, 247, 228)', RAMKA = 'rgb(227, 189, 109)';
export const LINIA = `${SEKCJA} .vdo-listy`;
export const linia = (frame) => frame.locator(LINIA);
export const KONTYNUACJA = { type: 'continue', dateISO: '2026-12-01', weightSource: 'pacjent', heightSource: 'pacjent' };
export const ZAKONCZENIE = { type: 'end', dateISO: '2026-12-01', weightSource: 'gabinet', heightSource: 'gabinet' };

/** Wpis dodany prawdziwym dziennikiem (jak „+ Kontynuacja” albo inne urządzenie). */
export const wpis = (frame, id, dane) => frame.evaluate(async ({ pid, d }) => {
  const D = window.VildaDziennikOtylosci, n = await window.VildaVault.getNewestSnapshot(pid);
  const plan = D.planNowego(await D.wczytaj(pid, n ? n.payload.obesityTherapyPoints : []), pid, d);
  if (!plan.ok) throw new Error(JSON.stringify(plan.bledy));
  await D.zapisz(pid, plan.wersje);
}, { pid: id, d: { ageYears: 13, ageMonths: 5, weight: 68, height: 151, dose: '2,4 mg / tydz.', ...WEGOVY, ...dane } });
export const wycofajWszystkie = (frame, id) => frame.evaluate(async (pid) => {
  const D = window.VildaDziennikOtylosci, stan = async () => D.wczytaj(pid, (await window.VildaVault.getNewestSnapshot(pid)).payload.obesityTherapyPoints);
  for (const { entryId } of (await stan()).wpisy) await D.zapisz(pid, D.planUsuniecia(await stan(), pid, entryId, {}).wersje);
}, id);
/** Wszystkie wizyty: data, rewizja, chwila zapisu, masa i lista; `leczony` — pacjent na liście „aktualnie leczeni”. */
export const wSejfie = (frame, id) => frame.evaluate(async (pid) => {
  const V = window.VildaVault, wizyty = await V.getPatientVisits(pid);
  return { wizyty: wizyty.map((w) => ({ data: w.clinicalDateISO, rev: w.rev || 0, savedAtISO: w.savedAtISO, masa: w.payload.user?.weight,
    lista: (w.payload.obesityTherapyPoints || []).map((p) => `${p.type} ${p.dateISO}`) })).sort((a, b) => (a.data < b.data ? -1 : 1)),
    leczony: (await V.previewPatientListRule({ type: 'obesity', drugKey: '', scope: 'active' })).patientIds.includes(pid) };
}, id);
export const wskaznik = (frame) => frame.evaluate(() => window.VildaSaveStatusIndicator.getCurrentDecision()?.state);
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
export async function otworzZDnia(frame, id, dzien) {
  await gotowa(frame, id);
  expect(await frame.evaluate(async ({ pid, d }) => window.VildaHomeEncounter.load(pid, 'edit',
    (await window.VildaVault.getPatientVisits(pid)).find((w) => w.clinicalDateISO === d)), { pid: id, d: dzien })).toBe(true);
  await tryb(frame, id, 'edit');
}
/** „Zapisz zmiany” bez zmian w formularzu — zawsze nowa rewizja. */
export async function zapisz(frame, id) {
  const przed = (await frame.evaluate((i) => window.VildaVault.getNewestSnapshot(i), id)).rev || 0;
  await frame.waitForFunction((i) => !window.VildaHomeEncounter.state(i).busy && window.VildaSaveStatusIndicator.getCurrentDecision()?.ready && window.VildaDataImportExport.getSaveReadiness().ready, id);
  const wynik = await frame.evaluate((i) => window.VildaHomeEncounter.save(i), id);
  expect({ wynik, rev: (await frame.evaluate((i) => window.VildaVault.getNewestSnapshot(i), id)).rev }).toEqual({ wynik: true, rev: przed + 1 });
}
// Kliknięcie w chwili, gdy otwierana wizyta jeszcze się wczytuje, nie kończy jej (także przed etapem 4), więc najpierw gotowa Karta.
export async function zakoncz(frame, id) { await gotowa(frame, id); await runCardAction(frame, 'finish'); await tryb(frame, id, 'browse'); }
/** Starsza wizyta tego samego pacjenta (18.09.2026), zapisana przed ostatnią. */
export const starszaWizyta = async (pid) => {
  const V = window.VildaVault, n = await V.getNewestSnapshot(pid), p = n.payload;
  const zapisz = (dzien, masa, lista) => V.savePatient({ ...p, visit: window.VildaVisitContext.create({ patientId: pid, clinicalDateISO: dzien }),
    user: { ...p.user, weight: masa, measuredAtISO: dzien }, obesityTherapyPoints: lista }, { patientId: pid, dedup: false });
  await zapisz('2026-09-18', 68.9, p.obesityTherapyPoints);
  await zapisz('2026-12-02', 68.2, p.obesityTherapyPoints);
};
/** Widok karty: Przegląd | Wpisy | Analiza (kolejność zakładek wg data-widok). */
export const widok = (frame, nazwa) => frame.locator(`${SEKCJA} .vilda-ko-seg [data-widok="${nazwa}"]`);
/** Linia w każdym widoku karty: ten sam tekst, kolory z makiety, miejsce nad zakładkami; karta nie wystaje poza ekran. */
export async function sprawdzLinie(frame, tekst, sekcja = SEKCJA) {
  const l = frame.locator(`${sekcja} .vdo-listy`), wybrany = frame.locator(`${sekcja} .vilda-ko-seg [aria-selected="true"]`);
  await expect(l).toHaveText(tekst);
  const przed = await wybrany.getAttribute('data-widok');
  for (const nazwa of ['przeglad', 'wpisy', 'analiza']) {
    await frame.locator(`${sekcja} .vilda-ko-seg [data-widok="${nazwa}"]`).click();
    await expect(l).toBeVisible();
    await expect(l).toHaveText(tekst);
    await expect(l).toHaveCSS('background-color', TLO);
    await expect(l).toHaveCSS('border-top-color', RAMKA);
    // Karta może się jeszcze rysować po nowym wpisie: pomiar na zdjętym elemencie powtarzamy.
    const uklad = () => l.evaluate((el) => {
      const karta = el.parentElement; if (!karta) return null;
      const r = el.getBoundingClientRect(), g = karta.querySelector('.vilda-gh-summary-head').getBoundingClientRect(), z = karta.querySelector('.vilda-ko-seg').getBoundingClientRect();
      return { nadZakladkami: r.top >= g.bottom - 1 && r.bottom <= z.top + 1, odstep: Math.round(z.top - r.bottom), szerzej: document.documentElement.scrollWidth > innerWidth, wystaje: el.scrollWidth > el.clientWidth };
    });
    await expect.poll(uklad).toEqual({ nadZakladkami: true, odstep: 10, szerzej: false, wystaje: false });
  }
  await frame.locator(`${sekcja} .vilda-ko-seg [data-widok="${przed}"]`).click();
}
