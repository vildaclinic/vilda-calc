import { expect, test } from '../support/test-czas.mjs';
import { A_BEZ_WPISU, karta, kartaOtylosci, opisKarty, otworz, sekcjaPomiaru, tresc, widokKarty, zakladki, zapiszPacjenta } from '../support/status-dziennik.mjs';

// P-STATUS-DZIENNIK: masa wpisana w Karcie od razu zmienia „Status” i ocenę, na prawdziwych siatkach OLAF. Pozostałe warianty:
// tests/unit/status-dziennik.test.mjs. Dane pacjentów wyłącznie FIKCYJNE; sejf zakładany w teście.
test.use({ serviceWorkers: 'block', chwila: '2026-11-28T12:00:00Z' });

const status = (page) => zakladki(page).filter({ hasText: 'Status' }).click();
const leczenie = (page) => zakladki(page).filter({ hasText: 'Leczenie' }).click();

const KAFELKI_A = [
  { klasa: '--ok', etykieta: 'Wzrost', wartosc: '162,9 cm', linie: ['sub: 64. centyl', 'zr: 13.10.2026 gabinet'] },
  { klasa: '--alert', etykieta: 'Waga', wartosc: '73,4 kg', linie: ['extra: 97. centyl', 'zr: 12.11.2026 pacjent', 'zr: 13.10.2026 gabinet', 'zm-v zm-v--alert: 75,2 kg · 98. centyl'] },
  { klasa: '--szac', etykieta: 'BMI', wartosc: '≈ 27,7 kg/m²', linie: ['sub: ≈ 97. centyl', 'zr: masa 12.11 · wzrost 13.10', 'zm-k: zmierzone 13.10.2026', 'zm-v zm-v--alert: 28,3 · 98. centyl'] },
  { klasa: '--szac', etykieta: "Wskaźnik Cole'a", wartosc: '≈ 144,1%', linie: ['zr: masa 12.11 · wzrost 13.10', 'zm-k: zmierzone 13.10.2026', 'zm-v zm-v--alert: 148,3%'] },
];
const KAFELKI_WIZYTY_A = [
  { klasa: '--ok', etykieta: 'Wzrost', wartosc: '162,9 cm', linie: ['sub: 64. centyl'] },
  { klasa: '--alert', etykieta: 'Waga', wartosc: '75,2 kg', linie: ['extra: 98. centyl'] },
  { klasa: '--alert', etykieta: 'BMI', wartosc: '28,3 kg/m²', linie: ['extra: 98. centyl'] },
  { klasa: '--alert', etykieta: "Wskaźnik Cole'a", wartosc: '148,3%', linie: [] },
];
const NOTA_WIZYTY_A = 'Dane z wieku 13 lat 6 mies. (aktualnie pacjent ma 13 lat 7 mies.).';

test('SD-4 „+ Kontynuacja” zmienia „Status” bez ponownego otwarcia Karty i ocenę wg ChPL', async ({ page }) => {
  test.setTimeout(180_000);
  await otworz(page);
  const pid = await zapiszPacjenta(page, A_BEZ_WPISU);
  await karta(page, pid);
  let s = await sekcjaPomiaru(page);
  expect([s.tryb, s.nota]).toEqual([null, NOTA_WIZYTY_A]);
  expect(s.kafelki).toEqual(KAFELKI_WIZYTY_A);

  await leczenie(page);
  await kartaOtylosci(page).getByRole('button', { name: 'Kontynuacja' }).click();
  const okno = page.getByRole('dialog', { name: /Nowy wpis leczenia/ });
  await expect(okno).toBeVisible();
  await okno.locator('#vdoDate').fill('2026-11-12');
  await okno.locator('#vdoW').fill('73,4');
  await okno.getByRole('button', { name: 'Zapisz wpis' }).click();
  await expect(okno).toBeHidden();
  await expect(widokKarty(page, 'wpisy')).toHaveText('Wpisy (3)');

  await status(page);
  await expect(tresc(page, 'antro').locator('.vilda-patient-stats-grid').first()).toHaveAttribute('data-pomiar', 'szacunek');
  s = await sekcjaPomiaru(page);
  expect(s.kafelki).toEqual(KAFELKI_A);
  expect(s.nota).toContain('Masa z 12.11.2026 — od pacjenta (Wpisy leczenia).');
  expect(await page.evaluate(async (id) => (await window.VildaVault.getPatient(id)).snapshots.length, pid), 'wpis nie tworzy wersji wizyty').toBe(1);

  await leczenie(page);
  await widokKarty(page, 'przeglad').click();
  const opis = await opisKarty(page);
  expect(opis.kafelki[2]).toEqual(['Masa', '73,4 kg', '−6,6 kg (−8,2%) od włączenia']);
  expect(opis.linia, 'ocena wg ChPL nie korzysta z BMI „≈”').toContain('Potrzebny pomiar wzrostu do oceny ChPL');
});
