import { expect, test } from '../support/test-czas.mjs';
import { createFictionalVault, fictionalPatient } from '../support/centile-live-fixture.mjs';

// P-BRAMA-DWA-OKNA na telefonie: długie okno pytania otwiera się od tytułu i porównania wartości, a nie od przycisków.
// Pytanie zadaje prawdziwy sejf. Komputer: tests/e2e/brama-p14-dwa-okna.spec.mjs. Dane fikcyjne.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce', chwila: '2026-11-18T13:00:00Z' });
test.setTimeout(120_000);

test('telefon: okno pytania otwiera się od tytułu, a przycisk główny ma fokus', async ({ page }) => {
  const wiersz = (ageMonths, height, weight) => ({ ageMonths, ageYears: ageMonths / 12, height, weight, uid: 'm-fikc-' + ageMonths, dateISO: '2025-12-17' });
  const dane = fictionalPatient();
  dane.advanced.data.measurements = [wiersz(144, 152, 41), wiersz(150, 155, 43)];
  const { frame, ids } = await createFictionalVault(page, undefined, { a: dane, b: fictionalPatient({ firstName: 'Beata', sex: 'F' }) });
  // Zapis z formularza otwartego przed poprawką zrobioną w drugim oknie.
  await frame.evaluate(async id => {
    const vault = window.VildaVault, baza = (await vault.getLatestSnapshot(id)).payload;
    const wersja = masa => { const p = structuredClone(baza); for (const row of p.advanced.data.measurements) row.weight += masa; return p; };
    await vault.savePatient(wersja(1), { patientId: id });
    window.fikcyjnyZapis = vault.savePatient(wersja(2), { patientId: id, baselinePayload: structuredClone(baza) }).catch(error => !!error.vildaSaveAborted);
  }, ids.a);
  const okno = frame.getByRole('alertdialog', { name: 'Ktoś inny zmienił ten rekord po wczytaniu danych' });
  await expect(okno.locator('li')).toHaveCount(2);
  await expect(okno.getByRole('heading')).toBeInViewport({ ratio: 1 });
  await expect(okno.getByText('W bazie: ').first()).toBeInViewport();
  await expect(okno.getByRole('button', { name: 'Przyjmij dane z bazy', exact: true })).toBeFocused();
  // Okno jest dłuższe niż ekran, więc bez tej reguły otwierałoby się przewinięte.
  expect(await okno.evaluate(node => [node, node.parentElement].some(box => box.scrollHeight > box.clientHeight + 20))).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
  if (process.env.ZRZUT) await page.screenshot({ path: process.env.ZRZUT });
  await okno.getByRole('button', { name: 'Anuluj zapis', exact: true }).click();
  expect(await frame.evaluate(() => window.fikcyjnyZapis)).toBe(true);
});
