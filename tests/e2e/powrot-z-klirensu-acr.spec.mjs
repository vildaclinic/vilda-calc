import { expect, test } from '@playwright/test';
import { TYTUL, OSOBA, DZIECKO, przejdz, wpisz, osobaNaStarcie, badanie, szkic, odswiez, wracaBezStrat, dataUrodzenia } from '../support/powrot-z-klirensu.mjs';

// P-POWROT-SZKIC: osoba wpisana na Starcie bez karty (konto Free, a od „Nowej osoby” także PRO). Z „Klirensu” i DocPro da się wrócić na Start
// (także po F5), a szkic innej osoby nadal zatrzymuje przejście. Prawdziwe pozycje menu, tylko dane fikcyjne.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce', actionTimeout: 15_000 });
test.setTimeout(150_000);

// Wzór ACR z wpisanymi wynikami: wiek w ułamku, bez wieku i z daty urodzenia.
const CIALO = { ...OSOBA, height: '120', weight: '22' };
for (const [nazwa, dane, zData] of [['wiek 6,5', { ...CIALO, age: '6.5' }], ['bez wieku', CIALO], ['data urodzenia', CIALO, true]])
  for (const poF5 of ['', 'klirens', 'start']) test(`ACR, ${nazwa}: Klirens → ${poF5 ? `F5 (${TYTUL[poF5]}) → ` : ''}Start`, async ({ page }) => {
    const start = await osobaNaStarcie(page, dane);
    if (zData) { await dataUrodzenia(start); await start.waitForTimeout(1200); }
    const klirens = await przejdz(page, 'klirens');
    await badanie(klirens, 'ACR');
    await wpisz(klirens, { U_Alb: '45', Ucr_spot: '100' });
    const przed = await szkic(page);
    expect(przed.albumina).toBe('45');
    if (poF5 === 'klirens') await odswiez(page, 'klirens');
    if (poF5 === 'start') {
      await page.evaluate(() => history.replaceState(null, '', '#/start'));
      await odswiez(page, 'start');
    }
    await wracaBezStrat(page, dane, przed);
  });

test('wzrost rodziców wpisany na Starcie nie blokuje powrotu z „Klirensu”', async ({ page }) => {
  const start = await osobaNaStarcie(page, DZIECKO);
  await start.evaluate(() => {
    for (const [id, wartosc] of [['advMotherHeight', '165'], ['advFatherHeight', '180']]) {
      const pole = document.getElementById(id);
      pole.value = wartosc;
      for (const typ of ['input', 'change']) pole.dispatchEvent(new Event(typ, { bubbles: true }));
    }
  });
  await start.waitForTimeout(1500);
  await badanie(await przejdz(page, 'klirens'), 'ckid_u25', '0.5');
  const przed = await szkic(page);
  expect(przed.rodzice).toEqual([165, 180]);
  await odswiez(page, 'klirens');
  await wracaBezStrat(page, DZIECKO, przed);
});
