import { expect, test } from '@playwright/test';
import { createFictionalAccount } from '../support/centile-live-fixture.mjs';
import { ADRES, OSOBA, gotowy, klik, widoczny, przejdz, wpisz, osobaNaStarcie, badanie, szkic, odswiez, pola, wracaBezStrat, dataUrodzenia, NOWA, noweBadanie, poprawiony } from '../support/powrot-z-klirensu.mjs';

// P-POWROT-SZKIC: osoba wpisana na Starcie bez karty (konto Free, a od „Nowej osoby” także PRO). Z „Klirensu” i DocPro da się wrócić na Start
// (także po F5), a szkic innej osoby nadal zatrzymuje przejście. Prawdziwe pozycje menu, tylko dane fikcyjne.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce', actionTimeout: 15_000 });
test.setTimeout(150_000);

for (const pro of [false, true]) for (const trasa of [['klirens', 'start'], ['klirens', 'F5', 'start', 'F5'], ['docpro', 'klirens', 'F5', 'docpro', 'F5', 'start']])
  test(`Nowa osoba, ${pro ? 'PRO: DocPro' : 'Free: Start'} → ${trasa.join(' → ')}`, async ({ page }) => {
    const start = await osobaNaStarcie(page, NOWA, pro);
    await dataUrodzenia(start);
    await start.waitForTimeout(1500);
    const { wizyta } = await szkic(page);
    let gdzie = pro ? 'docpro' : 'start', przed = null;
    for (const krok of trasa) {
      const panel = krok === 'F5' ? await odswiez(page, gdzie) : await przejdz(page, gdzie = krok);
      if (krok === 'klirens') {
        await noweBadanie(panel);
        przed = await szkic(page);
        expect(poprawiony(przed)).toEqual({ masa: 27, kreatynina: '0.6' });
        expect(przed.wizyta).toBe(wizyta);
      }
    }
    expect(poprawiony(await szkic(page))).toEqual({ masa: 27, kreatynina: '0.6' });
    // Start zna dzień poprawionego pomiaru i dopisuje go do szkicu.
    await przejdz(page, 'start');
    await klik(page, 'lab');
    await expect(widoczny(page, 'lab')).toBeVisible();
    await wracaBezStrat(page, { ...NOWA, weight: '27' }, await szkic(page));
    expect(await szkic(page)).toMatchObject({ wizyta, osoba: przed.osoba, urodzony: przed.urodzony, kreatynina: '0.6' });
  });

test('Nowa osoba, Free: ocena pokwitania bez daty urodzenia przechodzi przez „Klirens” i wraca', async ({ page }) => {
  const start = await osobaNaStarcie(page, { ...OSOBA, age: '13', ageMonths: '0', height: '158', weight: '46' });
  await start.evaluate(() => document.querySelector('[data-puberty-axis="G"][data-puberty-stage="3"]').click());
  await start.waitForTimeout(1500);
  const ocena = () => page.evaluate(() => {
    const { visit, user } = window.VildaPersistence.readMainSession();
    return [visit.visitId, user.pubertyAssessment?.observations?.G?.stage ?? null];
  });
  const przed = await ocena();
  expect(przed[1]).toBe(3);
  await przejdz(page, 'docpro');
  const klirens = await przejdz(page, 'klirens');
  await badanie(klirens, 'cg');
  await wpisz(klirens, { weight: '47' });
  await odswiez(page, 'klirens');
  await pola(await przejdz(page, 'start'), { weight: '47' });
  await przejdz(page, 'docpro');
  await przejdz(page, 'start');
  expect(await ocena()).toEqual(przed);
});

test('Nowa osoba, PRO: samodzielne strony DocPro i „Klirens” zachowują wizytę, masę i kreatyninę', async ({ page }) => {
  await createFictionalAccount(page, { shell: false, waitForAccountReadyBeforeReload: true, pro: true });
  const otworz = async klucz => {
    await page.goto('/' + ADRES[klucz], { waitUntil: 'load' });
    await gotowy(page);
    const lekarz = page.locator('#professionalConfirmBtn');
    if (await lekarz.isVisible()) await lekarz.click();
    return page;
  };
  const strona = await otworz('docpro');
  await wpisz(strona, NOWA);
  await dataUrodzenia(strona);
  await strona.waitForTimeout(1500);
  const { wizyta } = await szkic(page);
  await noweBadanie(await otworz('klirens'));
  for (const klucz of ['F5', 'docpro', 'F5', 'start', 'F5']) {
    if (klucz === 'F5') { await page.reload({ waitUntil: 'load' }); await gotowy(page); } else await otworz(klucz);
    expect(await page.evaluate(() => VildaDataImportExport.hasUnconfirmedMainSessionWrite()), klucz).toBe(false);
    const teraz = await szkic(page);
    expect({ wizyta: teraz.wizyta, ...poprawiony(teraz) }, klucz).toEqual({ wizyta, masa: 27, kreatynina: '0.6' });
  }
  await pola(page, { lastName: 'Fikcyjny', height: '128', weight: '27' });
});
