// P-OTYLOSC-DO-KARTY, etap 4, PR C: wspólne kroki testów „+ Kontynuacja” z pomiarem wizyty (otylosc-kontynuacja-wizyta.spec.mjs).
// Sejf efemeryczny, osoby i wpisy WYŁĄCZNIE fikcyjne.
import { expect } from '@playwright/test';
import { runCardAction } from './gabinet-visit-navigation.mjs';
import { doLeczenia, tryb } from './otylosc-lustro.mjs';
import { SEKCJA } from './otylosc-sekcja.mjs';
import { fillMeasurement } from './visit-identity-fixture.mjs';

export const okno = (frame) => frame.locator('.vdo-dialog');
export const sekcja = (frame) => frame.locator(SEKCJA);
export const wiersz = (frame, data) => frame.locator(`${SEKCJA} .vdo-list:not(.vdo-list-deleted) > .vdo-item[data-date="${data}"]`);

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
export async function zapiszOkno(frame, napis = 'Zapisz wpis') {
  await okno(frame).getByRole('button', { name: napis, exact: true }).click();
  await expect(okno(frame)).toHaveCount(0, { timeout: 30_000 });
}
