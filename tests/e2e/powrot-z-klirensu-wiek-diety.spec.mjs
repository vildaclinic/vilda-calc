import { expect, test } from '@playwright/test';
import { OSOBA, DOROSLY, DZIECKO, przejdz, wpisz, osobaNaStarcie, badanie, szkic, odswiez, wracaBezStrat } from '../support/powrot-z-klirensu.mjs';

// P-POWROT-SZKIC: osoba wpisana na Starcie bez karty (konto Free, a od „Nowej osoby” także PRO). Z „Klirensu” i DocPro da się wrócić na Start
// (także po F5), a szkic innej osoby nadal zatrzymuje przejście. Prawdziwe pozycje menu, tylko dane fikcyjne.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce', actionTimeout: 15_000 });
test.setTimeout(150_000);

for (const [wiek, height, weight] of [['0', '50', '3.4'], ['2', '87', '12.5']])
  for (const poF5 of [false, true]) test(`wiek ${wiek} r.ż.: Klirens → ${poF5 ? 'F5 → ' : ''}Start`, async ({ page }) => {
    const dane = { ...OSOBA, age: wiek, ageMonths: '0', height, weight };
    await osobaNaStarcie(page, dane);
    await przejdz(page, 'klirens');
    const przed = await szkic(page);
    if (poF5) await odswiez(page, 'klirens');
    await wracaBezStrat(page, dane, przed);
  });

test('PAL 1,8 z „Zaleceń dietetycznych”: DocPro → F5 → Start', async ({ page }) => {
  const start = await osobaNaStarcie(page, DOROSLY);
  await start.locator('#dietRecommendationsBtn').click();
  await start.getByRole('button', { name: '1,8', exact: true }).filter({ visible: true }).first().click();
  await expect(start.locator('#palFactor')).toHaveValue('1.8');
  await start.waitForTimeout(1500);
  await przejdz(page, 'docpro');
  const przed = await szkic(page);
  expect(przed.pal).toEqual([1.8, true]);
  await odswiez(page, 'docpro');
  const powrot = await wracaBezStrat(page, DOROSLY, przed);
  await expect(powrot.locator('#palFactor')).toHaveValue('1.8');
});

// „Klirens” nie ma pól planu. PAL i dieta wybrane na Starcie nie zatrzymują tam nikogo i zostają w szkicu.
const NASTOLATEK = { ...OSOBA, age: '13', ageMonths: '0', height: '158', weight: '70' };
for (const [nazwa, dane, wybor, wzor] of [
  ['35 lat, PAL 1,8', DOROSLY, 'pal', 'egfr'],
  ['13 lat, PAL 1,8', NASTOLATEK, 'pal', 'ckid_u25'],
  ['35 lat, wybrana dieta', DOROSLY, 'dieta', 'egfr'],
]) for (const poF5 of [false, true]) test(`„Zalecenia dietetyczne”, ${nazwa}: Klirens → ${poF5 ? 'F5 → ' : ''}Start`, async ({ page }) => {
  const start = await osobaNaStarcie(page, dane);
  await start.locator('#dietRecommendationsBtn').click();
  await start.waitForTimeout(500);
  const przycisk = wybor === 'pal' ? start.getByRole('button', { name: '1,8', exact: true }) : start.getByRole('button', { name: /^intensywna/ });
  await przycisk.filter({ visible: true }).first().click();
  await start.waitForTimeout(500);
  const klirens = await przejdz(page, 'klirens');
  const wybrane = await szkic(page);
  if (wybor === 'pal') expect(wybrane.pal).toEqual([1.8, true]);
  else expect(wybrane.dieta).toEqual(['intense', true]);
  await badanie(klirens, wzor, '0.8');
  const przed = await szkic(page);
  expect(przed).toEqual({ ...wybrane, kreatynina: '0.8' });
  if (poF5) await odswiez(page, 'klirens');
  await wracaBezStrat(page, dane, przed);
  await przejdz(page, 'docpro');
  await przejdz(page, 'start');
  expect(await szkic(page)).toEqual(przed);
});

// Przy wolnym ładowaniu strona pokazuje inny wynik wyliczony niż szkic. Wpisana kreatynina jest ta sama.
for (const [nazwa, wzor] of [['wzór niedostępny w tym wieku', 'cg'], ['wzór dostępny', 'ckid_u25']])
  test(`Klirens → F5 z opóźnionymi skryptami → Start: ${nazwa}`, async ({ page }) => {
    await osobaNaStarcie(page, DZIECKO);
    const klirens = await przejdz(page, 'klirens');
    await badanie(klirens, wzor);
    await wpisz(klirens, { Scr: '0.5' });
    const przed = await szkic(page);
    expect(przed.kreatynina).toBe('0.5');
    await page.route(/clcr_ui_workflow\.js/, async route => { await new Promise(gotowe => { setTimeout(gotowe, 300); }); await route.continue(); });
    await odswiez(page, 'klirens');
    await wracaBezStrat(page, DZIECKO, przed);
  });
