// P-OTYLOSC-ZDARZENIA, etap 5: wspólne kroki testów okien „Włączenie leczenia”, „Dopisz Włączenie”, „Zmień lek” i „Zakończ leczenie”. Dane WYŁĄCZNIE fikcyjne.
import { expect } from '@playwright/test';
import { readyForPatient, shellFrame } from './centile-live-fixture.mjs';
import { ROOT } from './leczenie-wariant-a.mjs';
import { treatmentAdd } from './leczenie-dzialania.mjs';
import { doAnalizy, okno, pomiar } from './otylosc-kontynuacja.mjs';
import { openPatientOverview, runCardAction } from './gabinet-visit-navigation.mjs';
import { tryb } from './otylosc-lustro.mjs';
import { SEKCJA, leczenie, nastolatek, otworz, wOknie } from './otylosc-sekcja.mjs';

export const DZIS = '2026-12-10';
/** Dorosły bez wpisów leczenia; `user` nadpisuje dane, np. dobISO: ''. */
export function dorosly(otylosc = [], user = {}) {
  const b = nastolatek(), name = 'Fikcyjny Marek';
  return { ...b, name, user: { ...b.user, firstName: 'Marek', dobISO: '1979-04-12', age: 47, ageMonths: 5, height: 178, weight: 121.8, measuredAtISO: '2026-09-15', ...user },
    advanced: { name, data: { name, sex: 'M', currentAgeMonths: 569, currentHeight: 178, currentWeight: 121.8, measurements: [] } }, obesityTherapyPoints: structuredClone(otylosc) };
}
export async function strona(page, pacjent, opcje) {
  page.on('dialog', (d) => d.accept());
  const bledy = [];
  page.on('pageerror', (e) => bledy.push(e.message));
  return { ...await otworz(page, pacjent, opcje), bledy };
}
export const sekcja = (frame) => frame.locator(SEKCJA);
/** Przyciski leczenia w kolejności na ekranie; nieaktywny z dopiskiem. */
export const przyciski = (frame, gdzie = sekcja(frame)) => gdzie.evaluate((s) => [...s.querySelectorAll('.vdo-head-buttons button, .vpt-slot-actions button')].filter((b) => b.getClientRects().length)
  .map((b) => b.textContent.replace(/\s+/g, ' ').trim() + (b.getAttribute('aria-disabled') === 'true' ? ' [nieaktywny]' : '')));
/** Nowa wizyta pacjenta bez wpisów leczenia (nie ma jeszcze sekcji); `wiek` [lata, miesiące] — do formularza bez daty urodzenia. */
export async function nowaBezWpisow(frame, id, masa, wzrost, wiek) {
  await runCardAction(frame, 'start');
  await tryb(frame, id, 'new');
  if (wiek) {
    await doAnalizy(frame);
    await frame.locator('#age').fill(wiek[0]);
    await frame.locator('#ageMonths').fill(wiek[1]);
  }
  await pomiar(frame, masa, wzrost);
  await leczenie(frame);
}
export async function pustaSekcja(frame) {
  await treatmentAdd(frame, ROOT, 'new-therapy');
  await wOknie(frame).click();
  await expect(sekcja(frame).locator('.vpt-slot-empty')).toBeVisible();
}
/** Karta i wizyta gotowe na następne działanie. */
export const spokojna = (frame, id) => frame.waitForFunction((i) => !window.VildaHomeEncounter.state(i).busy && !window.VildaOtyloscKartaUI.trwajacyZapis() && window.VildaSaveStatusIndicator.getCurrentDecision()?.ready
  && window.VildaDataImportExport.getSaveReadiness().ready, id);
/** Ta sama Karta po odświeżeniu strony, na „Leczeniu”. */
export async function poOdswiezeniu(page, id) {
  await page.reload({ waitUntil: 'load' });
  const frame = await shellFrame(page);
  await readyForPatient(frame);
  await openPatientOverview(frame, id);
  await leczenie(frame);
  await spokojna(frame, id);
  return frame;
}
export const wiecej = (frame) => sekcja(frame).locator('.vdo-wiecej');
export async function otworzOkno(frame, nazwa) {
  if (nazwa === '+ Włączenie') await sekcja(frame).getByRole('button', { name: /Włączenie$/ }).click();
  else { await wiecej(frame).click(); await sekcja(frame).getByRole('button', { name: nazwa, exact: true }).click(); }
  await expect(okno(frame)).toBeVisible();
}
export const klik = (frame, nazwa) => okno(frame).getByRole('button', { name: nazwa, exact: true }).click();
/** Wypełnia widoczne pola okna: lek, dawka, inna (dawka), data, masa, wzrost, zrodlo, lata, komentarz. */
export async function wypelnij(frame, dane) {
  const o = okno(frame), pola = { inna: '#vdoInna', data: '#vdoDate', masa: '#vdoW', wzrost: '#vdoH', lata: '#vdoLata', miesiace: '#vdoMies', komentarz: '#vdoNote' };
  if (dane.lek) await o.locator('#vdoLek').selectOption({ label: dane.lek });
  if (dane.dawka) await o.locator('#vdoDawka').selectOption({ label: dane.dawka });
  if (dane.zrodlo) await o.getByRole('radio', { name: dane.zrodlo }).click();
  for (const [k, sel] of Object.entries(pola)) if (dane[k] !== undefined) await o.locator(sel).fill(dane[k]);
}
/** Jedyne zdanie odmowy albo pytania w oknie. */
export const odmowa = (frame) => okno(frame).locator('.vdo-err:visible, .vdo-msg:visible');
/** Zdanie o wyniku nad listą wpisów. */
export const wynik = (frame) => sekcja(frame).locator('.vdo-karta > .vdo-msg:visible');
export async function poZapisie(frame, id, tekst) {
  await expect(okno(frame)).toHaveCount(0, { timeout: 30_000 });
  await expect(wynik(frame)).toHaveText(tekst, { timeout: 40_000 });
  await spokojna(frame, id);
}
/** Listy pacjentów: „aktualnie leczeni” i „lek X”. */
export const listy = (frame, id) => frame.evaluate(async (pid) => {
  const jest = [];
  for (const [nazwa, drugKey] of [['leczeni', ''], ['wegovy', 'wegovy'], ['saxenda', 'saxenda'], ['mounjaro', 'mounjaro']]) {
    if ((await window.VildaVault.previewPatientListRule({ type: 'obesity', drugKey, scope: 'active' })).patientIds.includes(pid)) jest.push(nazwa);
  }
  return jest;
}, id);
/** Wpisy dziennika (bez skasowanych wersji) i lista w najpóźniejszej wizycie. */
export const zapisane = (frame, id) => frame.evaluate(async (pid) => {
  const V = window.VildaVault, D = window.VildaDziennikOtylosci, n = await V.getNewestSnapshot(pid), stan = await D.wczytaj(pid, n.payload.obesityTherapyPoints);
  const opis = (p) => `${p.type} ${p.dateISO}`;
  return { dziennik: stan.punkty.map(opis), wizyta: (n.payload.obesityTherapyPoints || []).map(opis), notatek: (await V.listPatientNotesForPatient(pid)).length,
    ostatni: stan.punkty.map((p) => ({ type: p.type, dateISO: p.dateISO, wiek: [p.ageYears, p.ageMonths], masa: p.weight, wzrost: p.height ?? null, zrodlo: p.weightSource, dawka: p.dose, komentarz: p.comment || '' })).at(-1) };
}, id);
export const fokus = (frame) => frame.evaluate(() => { const a = document.activeElement; return !a.classList.contains('vdo-dialog-title') && a.id || (a.textContent || '').replace(/\s+/g, ' ').trim(); });
/** Pomiar układu: przewijanie w bok, elementy poza ekranem i cele dotyku niższe niż 44 px. */
export const uklad = (frame, sel) => frame.evaluate((s) => {
  const k = document.querySelector(s), widac = (e) => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
  return { bok: Math.max(0, document.documentElement.scrollWidth - innerWidth), bokOkna: Math.max(0, k.scrollWidth - k.clientWidth),
    poza: [...k.querySelectorAll('.vdo-zdarzenia *, .vpt-slot-actions *, form *, .vdo-dialog-title')].filter((e) => { const r = e.getBoundingClientRect(); return widac(e) && r.width > 1 && (r.right > innerWidth + .5 || r.left < -.5); }).map((e) => e.className || e.tagName),
    male: [...k.querySelectorAll('.vdo-zdarzenia button, .vpt-slot-actions button, form button, form select, form input, form textarea, .vdo-dialog-head button')].filter(widac)
      .map((e) => [e.id || e.textContent.trim(), Math.round((e.type === 'checkbox' ? e.closest('label') : e).getBoundingClientRect().height)]).filter((x) => x[1] < 44) };
}, sel);
export const W_UKLADZIE = { bok: 0, bokOkna: 0, poza: [], male: [] };
