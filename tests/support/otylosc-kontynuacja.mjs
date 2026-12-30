// P-OTYLOSC-DO-KARTY, etap 4, PR C: wspólne kroki testów „+ Kontynuacja” z pomiarem wizyty (otylosc-kontynuacja-wizyta*.spec.mjs).
// Sejf efemeryczny, osoby i wpisy WYŁĄCZNIE fikcyjne.
import { expect } from '@playwright/test';
import { runCardAction } from './gabinet-visit-navigation.mjs';
import { doLeczenia, tryb } from './otylosc-lustro.mjs';
import { SEKCJA } from './otylosc-sekcja.mjs';
import { fillMeasurement } from './visit-identity-fixture.mjs';

export const okno = (frame) => frame.locator('.vdo-dialog');
export const sekcja = (frame) => frame.locator(SEKCJA);
export const wiersz = (frame, data) => frame.locator(`${SEKCJA} .vdo-list:not(.vdo-list-deleted) > .vdo-item[data-date="${data}"]`);
/** Komunikat i ostrzeżenie nad listą wpisów (widok „Wpisy”). */
export const komunikaty = (frame) => frame.locator(`${SEKCJA} .vdo-karta > .vdo-msg:visible`);
export const niezapisane = (frame) => okno(frame).evaluate((el) => el.vildaUnsaved());
export const numerRewizji = (frame, id) => frame.evaluate(async (i) => (await window.VildaVault.getNewestSnapshot(i)).rev || 0, id);

/** Stan otwartej wizyty: mode zostaje 'new' także po jej pierwszym zapisie; zapisaną poznaje się po numerze zapisu. */
export const zapisana = (frame, id) => expect.poll(() => frame.evaluate((i) => { const s = window.VildaHomeEncounter.state(i); return !s.busy && !!s.snapshotId; }, id), { timeout: 30_000 }).toBe(true);
/** „Zakończ wizytę”. Gdy wyniki liczą się jeszcze w trakcie zapisu, wizyta zostaje otwarta z prośbą o sprawdzenie — wtedy drugi raz. */
export async function zakonczPoZmianie(frame, id) {
  const mode = () => frame.evaluate((i) => window.VildaHomeEncounter.state(i).mode, id);
  await expect(async () => {
    if (await mode() !== 'browse') await runCardAction(frame, 'finish');
    await expect.poll(mode, { timeout: 10_000 }).toBe('browse');
  }).toPass({ timeout: 60_000 });
  await tryb(frame, id, 'browse');
}

export async function doAnalizy(frame) {
  await frame.locator('#vhomeGabinetHeader').getByRole('tab', { name: 'Analiza', exact: true }).click();
}
export async function pomiar(frame, weight, height) {
  await doAnalizy(frame);
  await fillMeasurement(frame, { height, weight });
}
/** Nowa wizyta (10.12.2026) z masą i wzrostem albo bez; kończy na „Leczenie”. */
export async function nowaWizyta(frame, id, masa, wzrost) {
  await runCardAction(frame, 'start');
  await tryb(frame, id, 'new');
  if (masa) await pomiar(frame, masa, wzrost);
  await doLeczenia(frame);
}
export async function dodaj(frame) {
  await sekcja(frame).getByRole('button', { name: /Kontynuacja/ }).first().click();
  await expect(okno(frame)).toBeVisible();
}
/** Komunikat okna z tym tekstem widać w całości: jest nad paskiem przycisków i nic go nie zasłania. */
export async function komunikatNaWierzchu(frame, tekst) {
  const msg = okno(frame).locator('form .vdo-msg');
  await expect(msg).toContainText(tekst, { timeout: 30_000 });
  expect(await msg.evaluate((el) => { const r = el.getBoundingClientRect(), x = (r.left + r.right) / 2;
    return [r.top + 3, (r.top + r.bottom) / 2, r.bottom - 3].map((y) => { const p = document.elementFromPoint(x, y); return !!p && el.contains(p); }); })).toEqual([true, true, true]);
}
export async function zapiszOkno(frame, napis = 'Zapisz wpis') {
  await okno(frame).getByRole('button', { name: napis, exact: true }).click();
  await expect(okno(frame)).toHaveCount(0, { timeout: 30_000 });
}
