// Leczenie GH w Karcie na wąskich telefonach (plansze W2–W6 makiety, decyzje właściciela W 1–6 z 2026-12-22): przy 320, 344,
// 360, 375 i 390 px liczby, daty i napisy przycisków mieszczą się w swoich polach, tabela wskaźników pokazuje cztery kolumny
// bez przewijania w bok, a przyciski unieważniania są na ekranie także na niskim telefonie. Osoby i punkty są fikcyjne;
// sejf efemeryczny.
import { devices } from '@playwright/test';
import { expect, test } from '../support/test-czas.mjs';
import { openPatientOverview, openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { createFictionalVault, fictionalPatient } from '../support/centile-live-fixture.mjs';
import { addVisitPoint, chooseGhTab, DIALOG, GH, HEADER, NATIVE, openEdit, openRetro, point, quiet, showGhBlock } from '../support/gh-punkty-karta-r3.mjs';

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
/** Tabela wskaźników karty GH w `korzen`: przewijanie w bok, widoczne kolumny, najwięcej linii wieku. */
const tabela = (frame, korzen) => frame.evaluate(korzen => {
  const okno = document.querySelector(`${korzen} .vilda-kw-przewin`), ramka = okno.getBoundingClientRect();
  const karta = okno.closest('.vilda-kg-karta').getBoundingClientRect();
  // Zapas: o ile najwęższa możliwa tabela jest węższa od miejsca. Ten sam tekst w innej przeglądarce bywa szerszy (CI: nawet o 10 px),
  // więc tabela „na styk” (dawniej 0–2 px przy 320, 332 i 383 px) u części lekarzy przewijałaby się w bok.
  const tab = okno.querySelector('table'), styl = tab.style.cssText;
  for (const [cecha, wartosc] of [['width', 'min-content'], ['min-width', '0']]) tab.style.setProperty(cecha, wartosc, 'important');
  const zapas = Math.round((okno.clientWidth - tab.getBoundingClientRect().width) * 10) / 10;
  tab.style.cssText = styl;
  // Liczby w sąsiednich kolumnach nie mogą się zlać („+0,39” i „0,0”).
  const tekst = komorka => { const zakres = document.createRange(); zakres.selectNodeContents(komorka.firstChild || komorka); return zakres.getBoundingClientRect(); };
  const odstep = Math.round(Math.min(...[...tab.tBodies[0].rows].flatMap(w => [1, 2, 3].map(i => tekst(w.cells[i]).left - tekst(w.cells[i - 1]).right))) * 10) / 10;
  return { zapas: zapas >= 2 ? 'jest' : zapas, odstep: odstep >= 6 ? 'jest' : odstep, przewijanie: okno.scrollWidth > okno.clientWidth, wKarcie: ramka.left >= karta.left && ramka.right <= karta.right,
    kolumny: [...okno.querySelectorAll('thead th')].filter(th => th.getBoundingClientRect().right <= ramka.right + 0.5).length,
    // Liczba i jednostka wieku zostają razem: najwyżej dwie linie („12 l.” / „10 mies.”).
    wiekWDwochLiniach: Math.max(...[...okno.querySelectorAll('tbody td:first-child')].map(td => {
      const zakres = document.createRange(); zakres.selectNodeContents(td.firstChild);
      return new Set([...zakres.getClientRects()].map(r => Math.round(r.top))).size;
    })) <= 2 };
}, korzen);
const TABELA_CALA = { zapas: 'jest', odstep: 'jest', przewijanie: false, wKarcie: true, kolumny: 4, wiekWDwochLiniach: true };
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

test('W 4–5: cztery kolumny wskaźników bez przewijania, moc leku we wcześniejszym kursie, wiersz rozpoznań', async ({ page }) => {
  const frame = await setup(page, LECZENIE);
  await showGhBlock(frame, 'Przegląd');
  // „nie uzupełniono” nie nachodzi na „Dodaj rozpoznanie”, a „⋯” stoi zawsze w jednym wierszu z przyciskiem.
  const WIERSZ = [320, 344, 360, 375, 380, 381, 384, 390, 393, 402, 412, 430];
  const rozpoznania = await naSzerokosciach(page, frame, () => frame.evaluate(() => {
    const zakres = document.createRange(); zakres.selectNodeContents(document.querySelector('.vpt-dx-line .vpt-dx-none'));
    const napis = zakres.getBoundingClientRect(), przycisk = document.querySelector('.vpt-dx-line > .vpt-button').getBoundingClientRect();
    const menu = document.querySelector('.vpt-dx-line > .vpt-menu-wrap').getBoundingClientRect();
    return { nachodzi: napis.right > przycisk.left - 4 && napis.bottom > przycisk.top && przycisk.bottom > napis.top,
      menuObokPrzycisku: Math.abs((menu.top + menu.bottom) - (przycisk.top + przycisk.bottom)) <= 4, dwaWiersze: przycisk.top >= napis.bottom };
  }), WIERSZ);
  expect(rozpoznania).toEqual(Object.fromEntries(WIERSZ.map(width => [width, { nachodzi: false, menuObokPrzycisku: true, dwaWiersze: width <= 380 }])));

  const wskazniki = async () => {
    await chooseGhTab(frame, 'Analiza');
    for (const widok of ['Zmiana od włączenia', 'Zmiana od poprzedniego punktu', 'Wartości']) {
      await frame.locator(`${GH} .vilda-kw-widoki`).getByRole('button', { name: widok }).tap();
      expect(await naSzerokosciach(page, frame, async () => ({ ...await tabela(frame, GH), napisy: await napisyPoza(frame, `${GH} .vilda-kw-widoki`), wBok: await wBok(frame) })))
        .toEqual(kazda({ ...TABELA_CALA, napisy: [], wBok: false }));
    }
  };
  await wskazniki();

  // „Dodaj wcześniejszy kurs leczenia”: w liście widać moc leku.
  await chooseGhTab(frame, 'Punkty leczenia');
  const okno = await openRetro(frame);
  await okno.getByRole('button', { name: 'Dodaj wcześniejszy kurs leczenia' }).tap();
  await expect(frame.locator(DIALOG)).toHaveAttribute('data-gh-point-dialog', 'kurs-wcz');
  const preparat = frame.locator(`${DIALOG} [data-gh-field="preparat"]`).first();
  expect(await naSzerokosciach(page, frame, async () => await luz(preparat, 'Genotropin 5,3 mg', 20) >= 0)).toEqual(kazda(true));
  await frame.locator(`${DIALOG} .vpt-ghp-close`).tap();
  await expect(frame.locator(DIALOG)).toHaveCount(0);

  // Punkt z tej wizyty: odznaka „ta wizyta” pod wiekiem, dalej cztery kolumny.
  await addVisitPoint(frame);
  await chooseGhTab(frame, 'Analiza');
  await expect(frame.locator(`${GH} .vilda-kw-tab .vilda-kw-ta`)).toHaveText('ta wizyta');
  await wskazniki();
});

// Zakończony kurs — „Zakończenie” jest najdłuższym słowem pierwszej kolumny; Gabinet i Karta w oknie, wszystkie widoki.
const ZAKONCZONE = [point('fikc-wz-1', 'start', 11, 10, 38, 146, 1.0), point('fikc-wz-2', 'continue', 12, 7, 43, 154, 1.2), point('fikc-wz-3', 'end', 12, 11, 45, 157, 1.2)];
for (const [nazwa, punkty] of [['obecny kurs', LECZENIE], ['zakończony kurs', ZAKONCZONE]]) {
  test(`W 4: ${nazwa}, Gabinet i Karta w oknie — cztery kolumny wskaźników bez przewijania w każdym widoku`, async ({ page }) => {
    const frame = await setup(page, punkty);
    const SZER = [320, 333, 336, 344, 347, 349, 360, 363, 376, 390, 392, 408], OKNO = '.vilda-auth-card[role="dialog"]';
    const widoki = async korzen => {
      for (const widok of ['Zmiana od włączenia', 'Zmiana od poprzedniego punktu', 'Wartości']) {
        await frame.locator(`${korzen} .vilda-kw-widoki`).getByRole('button', { name: widok }).tap();
        expect(await naSzerokosciach(page, frame, () => tabela(frame, korzen), SZER), `${korzen}, ${widok}`).toEqual(kazda(TABELA_CALA, SZER));
      }
    };
    await showGhBlock(frame, 'Analiza');
    await widoki(GH);
    await frame.evaluate(() => window.VildaAuthUI.showPatientCard(sessionStorage.getItem('vildaCurrentPatientId'), null,
      { homePatientPresentation: true, homePatientOpenerId: 'vhomeGabinetAnalysisTab' }, { activeTab: 'treatment' }));
    await frame.locator(`${OKNO} .vilda-kg-seg`).getByRole('tab', { name: 'Analiza', exact: true }).tap();
    await expect(frame.locator(`${OKNO} .vilda-kw-tab`)).toBeVisible();
    await widoki(OKNO);
  });
}

/** Część elementu (0–1) widoczna dla lekarza: w jego środkowej pionowej linii nic go nie zasłania ani nie obcina. */
const widocznaCzesc = locator => locator.evaluate(node => {
  const r = node.getBoundingClientRect(), x = r.left + r.width / 2, n = Math.floor(r.height);
  return Array.from({ length: n }, (_, i) => r.top + i + 0.5).filter(y => { const e = document.elementFromPoint(x, y); return !!e && (e === node || node.contains(e)); }).length / n;
});

for (const [width, height] of [[320, 568], [360, 640], [375, 667], [390, 844], [667, 375]]) {
  for (const [nazwa, wpis, dzialanie] of [['kurs', 'fikc-w7', 'Unieważnij cały kurs (3 punkty)'], ['punkt', 'fikc-k11', 'Unieważnij punkt']]) {
    test(`W 3: unieważnienie (${nazwa}) na ekranie ${width} × ${height} — przyciski i pole opisu zawsze na ekranie`, async ({ page }) => {
      // Telefon poziomo: okno otwarte pionowo, potem obrót.
      const pionowo = width > height ? { width: height, height: width } : { width, height };
      await page.setViewportSize(pionowo);
      const frame = await setup(page, DWA_KURSY);
      await showGhBlock(frame);
      await openEdit(frame, wpis);
      const okno = frame.locator(DIALOG), pasek = okno.locator('.vpt-ghp-invalidate');
      await okno.getByRole('button', { name: 'Unieważnij punkt' }).tap();
      await expect(pasek).toBeVisible();
      if (width > height) {
        await page.setViewportSize({ width, height });
        await expect.poll(() => frame.evaluate(() => window.innerWidth)).toBeGreaterThan(pionowo.width);
      }
      const cofnij = pasek.getByRole('button', { name: 'Nie unieważniaj' }), uniewaznij = pasek.getByRole('button', { name: dzialanie });
      // Bez cienia ogólnych styli `fieldset` — przewijana treść ucinałaby go równą linią nad przyciskami.
      await expect(pasek.locator('.vpt-ghp-reasons').first()).toHaveCSS('box-shadow', 'none');
      // Telefon poziomo z komunikatem odmowy ma na treść paska ok. 40 px — mniej niż wysokość pola; tekst w polu widać.
      const polePoOdmowie = width > height ? 0.75 : 0.95;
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
      await expect.poll(() => widocznaCzesc(opis)).toBeGreaterThan(polePoOdmowie);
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
  }
}
