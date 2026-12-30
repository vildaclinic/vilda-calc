// Leczenie GH w Karcie na wąskich telefonach (plansze W2–W6 makiety, decyzje właściciela W 1–6 z 2026-12-22): przy 320, 344,
// 360, 375 i 390 px liczby, daty i napisy przycisków mieszczą się w swoich polach, a przyciski unieważniania są na ekranie
// także na niskim telefonie (320 × 568). Osoby i punkty są fikcyjne;
// sejf efemeryczny.
import { devices } from '@playwright/test';
import { expect, test } from '../support/test-czas.mjs';
import { openPatientOverview, openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { createFictionalVault, fictionalPatient } from '../support/centile-live-fixture.mjs';
import { DIALOG, GH, HEADER, NATIVE, openEdit, point, quiet, showGhBlock } from '../support/gh-punkty-karta-r3.mjs';

const { defaultBrowserType: _browser, ...iphone } = devices['iPhone 15 Pro'] || devices['iPhone 14 Pro'] || devices['iPhone 13'];
test.use({ ...iphone, serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' }, chwila: '2026-12-03T10:00:00Z' });
test.setTimeout(240_000);

const SZEROKOSCI = [320, 344, 360, 375, 390];
const GW = `${GH} .vpt-gw`;
const KONTROLA = '.vpt-gw-dialog';
// Miesiące dwucyfrowe — najszerszy wiek w tabeli.
const LECZENIE = [point('fikc-wt-1', 'start', 8, 11, 26, 130, 0.8), point('fikc-wt-2', 'continue', 10, 10, 29, 136, 0.9),
  point('fikc-wt-3', 'continue', 11, 11, 33, 142, 1.0), point('fikc-wt-4', 'continue', 12, 10, 38, 155, 1.1)];
// Zakończony kurs z trzech punktów i obecny kurs — „Unieważnij cały kurs (3 punkty)”.
const DWA_KURSY = [point('fikc-w7', 'start', 7, 0, 21, 115, 0.6), point('fikc-k8', 'continue', 8, 0, 23, 121, 0.7),
  point('fikc-z9', 'end', 9, 0, 25, 126, 0.7), point('fikc-w10', 'start', 10, 0, 28, 131, 0.8), point('fikc-k11', 'continue', 11, 0, 31, 137, 0.9)];

async function setup(page, punkty) {
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    return url.hostname === '127.0.0.1' || ['data:', 'blob:'].includes(url.protocol) ? route.continue() : route.abort();
  });
  const { frame } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true });
  const patient = fictionalPatient({ firstName: 'Waski-Telefon', age: 13, height: 158, weight: 46 });
  patient.ghTherapyPoints = punkty;
  const id = await frame.evaluate(async value => (await window.VildaVault.savePatient(value, { dedup: false })).patientId, patient);
  await openPatientOverview(frame, id);
  await openVisitAnalysis(frame, 'new');
  await quiet(frame, id);
  for (const [field, value] of [['#weight', '47.6'], ['#height', '160.4']]) {
    await frame.locator(field).fill(value); await frame.locator(field).dispatchEvent('change');
  }
  await frame.locator('#height').blur();
  await quiet(frame, id);
  await frame.locator(HEADER).getByRole('tab', { name: 'Przegląd', exact: true }).click();
  await expect(frame.locator(NATIVE)).toBeVisible();
  await frame.locator(`${NATIVE} .vhome-b1-mobile-select`).selectOption('treatment');
  return frame;
}
/** Dla każdej szerokości ekranu: wynik pomiaru `pomiar()` po ustawieniu układu. */
async function naSzerokosciach(page, frame, pomiar, szerokosci = SZEROKOSCI) {
  const wyniki = {};
  for (const width of szerokosci) {
    await page.setViewportSize({ width, height: 780 });
    await expect.poll(() => frame.evaluate(() => window.innerWidth)).toBe(width);
    wyniki[width] = await pomiar(width);
  }
  return wyniki;
}
const kazda = (wynik, szerokosci = SZEROKOSCI) => Object.fromEntries(szerokosci.map(width => [width, wynik]));
/** Przyciski w `korzen`, których napis wychodzi poza przycisk albo które wychodzą poza `korzen`. */
const napisyPoza = (frame, korzen, selektor = 'button') => frame.evaluate(([korzen, selektor]) => {
  const blok = document.querySelector(korzen), ramka = blok.getBoundingClientRect();
  return [...blok.querySelectorAll(selektor)].filter(node => node.getClientRects().length).filter(node => {
    const zakres = document.createRange(); zakres.selectNodeContents(node);
    const przycisk = node.getBoundingClientRect(), napis = zakres.getBoundingClientRect();
    return napis.left < przycisk.left || napis.right > przycisk.right || napis.top < przycisk.top || napis.bottom > przycisk.bottom
      || przycisk.left < ramka.left - 1 || przycisk.right > ramka.right + 1;
  }).map(node => node.textContent.trim());
}, [korzen, selektor]);
/** Miejsce na tekst pola minus szerokość tekstu (px); `zapas` — ikona albo strzałka rysowana przez przeglądarkę. */
const luz = (locator, tekst, zapas) => locator.evaluate((node, [tekst, zapas]) => {
  const styl = getComputedStyle(node), plotno = document.createElement('canvas').getContext('2d');
  plotno.font = `${styl.fontWeight} ${styl.fontSize} ${styl.fontFamily}`;
  return node.clientWidth - parseFloat(styl.paddingLeft) - parseFloat(styl.paddingRight) - zapas - plotno.measureText(tekst).width;
}, [tekst, zapas]);
const wBok = frame => frame.evaluate(() => document.scrollingElement.scrollWidth > document.scrollingElement.clientWidth);

test('W 1–2: „Wydanie leku” i okno kontroli — całe liczby, cała data, całe napisy przycisków', async ({ page }) => {
  const frame = await setup(page, LECZENIE);
  await showGhBlock(frame, 'Wydanie leku');
  const gw = frame.locator(GW);
  await gw.locator('[data-gw="okres-inny"]').tap();
  await gw.locator('[data-gw="dni"]').fill('120');
  for (const preparat of ['Omnitrope 10 mg', 'Ngenla 24 mg']) {
    await gw.locator('[data-gw="preparat"]').selectOption(preparat);
    await expect(gw.locator('[data-gw="kg"]')).toHaveValue(preparat.startsWith('Ngenla') ? '0,66' : '0,025');
    const wyniki = await naSzerokosciach(page, frame, async () => ({
      ciasne: await gw.locator('.vpt-gw-input').evaluateAll(pola => pola.filter(p => p.getClientRects().length && p.scrollWidth > p.clientWidth).map(p => p.dataset.gw)),
      // Cała data z rokiem obok ikony kalendarza (obcięcia w polu daty nie widać w scrollWidth).
      data: await luz(gw.locator('[data-gw="data"]'), '28.08.2028', 20) >= 0,
      napisy: await napisyPoza(frame, GW), ostatniPunkt: await napisyPoza(frame, GW, '.vpt-gw-last-point'), wBok: await wBok(frame),
    }));
    expect(wyniki).toEqual(kazda({ ciasne: [], data: true, napisy: [], ostatniPunkt: [], wBok: false }));
    await expect(gw.locator('.vpt-gw-last-point')).toHaveText('Ostatni punkt leczenia (12 l. 10 mies.): 1,1 mg/d · 0,029 mg/kg/d');
  }
  await gw.locator('[data-gw="preparat"]').selectOption('Omnitrope 10 mg');
  await gw.getByRole('button', { name: 'Zaplanuj kontrolę' }).tap();
  await expect(frame.locator(KONTROLA).getByRole('button', { name: 'Dodaj do Terminarza' })).toBeVisible();
  expect(await naSzerokosciach(page, frame, () => napisyPoza(frame, KONTROLA, '.vpt-ghp-dfoot button'))).toEqual(kazda([]));
});

/** Część elementu (0–1) widoczna dla lekarza: w jego środkowej pionowej linii nic go nie zasłania ani nie obcina. */
const widocznaCzesc = locator => locator.evaluate(node => {
  const r = node.getBoundingClientRect(), x = r.left + r.width / 2, n = Math.floor(r.height);
  return Array.from({ length: n }, (_, i) => r.top + i + 0.5).filter(y => { const e = document.elementFromPoint(x, y); return !!e && (e === node || node.contains(e)); }).length / n;
});

test('W 3: unieważnienie (punkt) na ekranie 320 × 568 — przyciski i pole opisu zawsze na ekranie', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const frame = await setup(page, DWA_KURSY);
  await showGhBlock(frame);
  await openEdit(frame, 'fikc-k11');
  const okno = frame.locator(DIALOG), pasek = okno.locator('.vpt-ghp-invalidate');
  await okno.getByRole('button', { name: 'Unieważnij punkt' }).tap();
  await expect(pasek).toBeVisible();
  const cofnij = pasek.getByRole('button', { name: 'Nie unieważniaj' }), uniewaznij = pasek.getByRole('button', { name: 'Unieważnij punkt' });
  // Bez cienia ogólnych styli `fieldset` — przewijana treść ucinałaby go równą linią nad przyciskami.
  await expect(pasek.locator('.vpt-ghp-reasons').first()).toHaveCSS('box-shadow', 'none');
  const naEkranie = async () => {
    expect(await napisyPoza(frame, '.vpt-ghp-invalidate', '.vpt-ghp-inv-buttons button')).toEqual([]);
    for (const przycisk of [cofnij, uniewaznij]) await expect.poll(() => widocznaCzesc(przycisk)).toBeGreaterThan(0.95);
  };
  await naEkranie();
  const inna = pasek.locator('.vpt-ghp-reason', { hasText: 'Inna przyczyna' }), opis = pasek.locator('[data-gh-reason-text]');
  await inna.tap();
  // Pole opisu jest w całości nad przyciskami bez przewijania przez lekarza: po wyborze, po odmowie i podczas pisania.
  await expect.poll(() => widocznaCzesc(opis)).toBeGreaterThan(0.95);
  await naEkranie();
  await uniewaznij.tap();
  await expect(okno.getByText('opisz przyczynę unieważnienia', { exact: false })).toBeVisible();
  await expect(opis).toBeFocused();
  await expect.poll(() => widocznaCzesc(opis)).toBeGreaterThan(0.95);
  await naEkranie();
  await page.keyboard.type('Fikcyjna pomyłka');
  await expect(opis).toHaveValue('Fikcyjna pomyłka');
  await expect.poll(() => widocznaCzesc(opis)).toBeGreaterThan(0.95);
  // Klawiatura: poprzednie pole z fokusem też nie chowa się pod przyciskami.
  await page.keyboard.press('Shift+Tab');
  await expect(pasek.locator('[data-gh-reason]:checked')).toBeFocused();
  await expect.poll(() => widocznaCzesc(inna)).toBeGreaterThan(0.95);
  await cofnij.tap();
  await expect(pasek).toHaveCount(0);
  await expect(okno).toBeVisible();
});
