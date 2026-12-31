// P-OTYLOSC-WPISY-WIDOK: „Popraw”, „Usuń”, „Edytuj w DocPro →”, wzrost, źródło i cały komentarz wpisu są po dotknięciu wiersza.
import { expect } from '@playwright/test';

/** Otwiera wiersz wpisu tak jak lekarz (jeżeli nie jest otwarty) i zwraca jego szczegóły. Karta może się w tym czasie przerysować. */
export async function rozwin(wiersz) {
  const guzik = wiersz.locator('.vdo-rozwin');
  await expect(async () => {
    if (await guzik.getAttribute('aria-expanded', { timeout: 5_000 }) !== 'true') await guzik.click({ timeout: 5_000 });
    await expect(guzik).toHaveAttribute('aria-expanded', 'true', { timeout: 2_000 });
  }).toPass({ timeout: 20_000 });
  const szczegoly = wiersz.locator('.vdo-szcz');
  await expect(szczegoly).toBeVisible();
  return szczegoly;
}

/**
 * Zakończenie leczenia pacjenta usunięte w dzienniku. Przy nim Karta w oknie ma jeszcze przejście do monitora DocPro
 * („Dodaj ponownie w DocPro →”); przy zapisanych wpisach poza otwartą wizytą nie ma już żadnych przycisków (etap 6, PR 6b).
 */
export const usunZakonczenie = (page, patientId) => page.evaluate(async (id) => {
  const D = window.VildaDziennikOtylosci, V = window.VildaVault;
  const stan = async () => D.zloz(await V.listPatientNotesForPatient(id), (await V.getNewestSnapshot(id)).payload.obesityTherapyPoints);
  await D.zapisz(id, D.planMigracji(await stan(), id));
  const s = await stan(), plan = D.planUsuniecia(s, id, s.wpisy.find((x) => x.punkt.type === 'end').entryId, {});
  if (!plan.ok) throw new Error(plan.bledy.join());
  await D.zapisz(id, plan.wersje);
  // Jak „Usuń” w Karcie: zapisana wizyta też nie ma już tego wpisu (inaczej następny zapis pyta o zmianę „gdzie indziej”).
  const w = await V.getNewestSnapshot(id);
  await V.updateSnapshotPayload(id, w.snapshotId, { ...w.payload, obesityTherapyPoints: w.payload.obesityTherapyPoints.filter((x) => x.type !== 'end') }, { preserveSavedAt: true });
}, patientId);
/** Karta na „Wpisach”: „Dodaj ponownie w DocPro →” przy usuniętym Zakończeniu. */
export async function dodajPonownie(page) {
  await page.getByRole('button', { name: /^Usunięte wpisy/ }).click();
  await page.locator('.vdo-list-deleted').getByRole('button', { name: 'Dodaj ponownie w DocPro →' }).click();
}
