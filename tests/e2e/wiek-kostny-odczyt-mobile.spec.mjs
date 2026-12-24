// P-WIEK-KOSTNY-ODCZYT na telefonie, w powłoce app.html z dolnym menu: ostrzeżenia o dwóch wiekach kostnych jednego pomiaru
// (okno „Dane i pomiary”, lista „Punkty leczenia”, Historia), kafel „Wiek kostny (ost.)” i pole w „Edytuj” z Historii zawijają
// się w szerokości ekranu i nie zasłaniają przycisków ani pól. Treści i liczenie: wiek-kostny-odczyt.spec.mjs.
// Wszystkie osoby, pomiary i punkty leczenia są fikcyjne; sejf efemeryczny.
import { expect, test } from '../support/test-czas.mjs';
import { createFictionalAccount, fictionalPatient } from '../support/centile-live-fixture.mjs';
import { openPatientOverview, openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { BLOCK, GH, HEADER, finishVisit, point, quiet, showGhBlock } from '../support/gh-punkty-karta-r3.mjs';
import { czekajNaHistorie, wybierzZakladkeKarty } from '../support/karta-czekanie.mjs';

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' }, chwila: '2026-06-17T10:00:00Z' });
test.setTimeout(300_000);
test.beforeEach(async ({ page }) => {
  await page.route(url => url.protocol.startsWith('http') && url.hostname !== '127.0.0.1', route => route.abort());
});

// Dziewczynka ur. 10.12.2014, zapisana wizyta 17.03.2026 (11 lat 3 mies.). Pomiar z 11 l. 0 mies.: wiersz historii z wiekiem
// kostnym 9 l., a jego punkt leczenia GH z 9,5 l.
const PUNKTY = [point('fikc-1', 'start', 10, 0, 25, 128.0, 0.7), point('fikc-2', 'continue', 10, 6, 26.5, 131.5, 0.75),
  point('fikc-3', 'continue', 11, 0, 28, 134.8, 0.8, { boneAge: 9.5 })].map((p, i) => ({ ...p, measurementUid: 'm-fikc-' + (i + 1) }));
function pacjentka() {
  const r = fictionalPatient({ firstName: 'Ela', sex: 'F', age: 11, height: 136.4, weight: 28.8 });
  r.name = r.advanced.name = 'Testowa Ela';
  Object.assign(r.user, { lastName: 'Testowa', firstName: 'Ela', ageMonths: 3, dobISO: '2014-12-10', measuredAtISO: '2026-03-17' });
  Object.assign(r.advanced.data, { name: r.name, currentAgeMonths: 135, currentHeight: 136.4, currentWeight: 28.8,
    measurements: PUNKTY.map(p => ({ ageMonths: p.ageYears * 12 + p.ageMonths, height: p.height, weight: p.weight, uid: p.measurementUid,
      ...(p.boneAge ? { boneAgeYears: 9 } : {}) })) });
  r.ghTherapyPoints = PUNKTY;
  delete r.chartCreator;
  return r;
}

const zaklad = (frame, nazwa) => frame.locator(HEADER).getByRole('tab', { name: nazwa, exact: true });
async function leczenie(frame, zakladka) {
  await zaklad(frame, 'Przegląd').click();
  await wybierzZakladkeKarty(frame, 'treatment');
  await showGhBlock(frame, zakladka);
}
async function historia(frame) {
  await zaklad(frame, 'Przegląd').click();
  await wybierzZakladkeKarty(frame, 'timeline');
  await czekajNaHistorie(frame);
  return frame.locator('.vilda-patient-timeline-list');
}

/**
 * Tekst mieści się w szerokości ekranu i swojego pudełka, a strona i okno nie przewijają się w bok. Tekst nie zachodzi na
 * żaden widoczny przycisk, pole ani odnośnik (poza elementami przyklejonymi do ekranu, pod którymi treść się przewija).
 */
async function sprawdzUklad(frame, tekst) {
  await expect(tekst).toHaveCount(1);
  await tekst.scrollIntoViewIfNeeded();
  await expect(tekst).toBeVisible();
  const uklad = await tekst.evaluate(node => {
    const zakres = document.createRange();
    zakres.selectNodeContents(node);
    const linie = [...zakres.getClientRects()].filter(r => r.width && r.height), okno = node.closest('dialog, [role="dialog"], .vilda-quick-measure-overlay');
    const przyklejony = el => { for (let e = el; e && e !== okno; e = e.parentElement) if (['fixed', 'sticky'].includes(getComputedStyle(e).position)) return true; return false; };
    const zaslania = [...(okno || document).querySelectorAll('button, input, select, textarea, a[href], [role="tab"]')]
      .filter(el => el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden' && !el.contains(node) && !przyklejony(el))
      .filter(el => { const b = el.getBoundingClientRect();
        return linie.some(r => Math.min(r.right, b.right) - Math.max(r.left, b.left) > 1 && Math.min(r.bottom, b.bottom) - Math.max(r.top, b.top) > 1); })
      .map(el => el.getAttribute('aria-label') || el.textContent.trim() || el.id || el.className);
    const wBok = [], uciety = [];
    for (let e = node; e && e !== document.documentElement; e = e.parentElement) {
      const przepelnienie = getComputedStyle(e).overflowX, b = e.getBoundingClientRect();
      if (przepelnienie === 'visible' || !e.clientWidth) continue;
      if (['auto', 'scroll'].includes(przepelnienie) && e.scrollWidth > e.clientWidth + 1) wBok.push(e.id || e.className || e.tagName);
      if (linie.some(r => r.left < b.left - 0.5 || r.right > b.right + 0.5)) uciety.push(e.id || e.className || e.tagName);
    }
    return { lewa: Math.min(...linie.map(r => r.left)), prawa: Math.max(...linie.map(r => r.right)), ekran: innerWidth,
      strona: document.documentElement.scrollWidth, zaslania, wBok, uciety };
  });
  expect(uklad.lewa).toBeGreaterThanOrEqual(0);
  expect(uklad.prawa).toBeLessThanOrEqual(uklad.ekran + 0.5);
  expect(uklad.strona, 'strona bez przewijania w bok').toBeLessThanOrEqual(uklad.ekran + 1);
  expect(uklad.wBok, 'nic wokół tekstu nie przewija się w bok').toEqual([]);
  expect(uklad.uciety, 'żadne pudełko nie ucina tekstu').toEqual([]);
  expect(uklad.zaslania, 'tekst nie zachodzi na przyciski i pola').toEqual([]);
}

const OKNO = 'Dwa różne wieki kostne tego pomiaru: tutaj 9,0 l., w punkcie leczenia GH 9,5 l. Obliczenia korzystają z 9,0 l. Sprawdź wynik badania i popraw błędną wartość.';
const LISTA = 'Wiek 11 l. 0 mies. Punkt leczenia ma wiek kostny 9,5 l., a historia pomiarów 9,0 l. Obliczenia korzystają z 9,0 l. Sprawdź wynik badania i popraw błędną wartość.';
const HISTORIA = '⚠ Różne wieki kostne tego pomiaru: 9,0 l. i 9,5 l. Sprawdź wynik badania.';

for (const szerokosc of [390, 320]) test(`telefon ${szerokosc} px: ostrzeżenia o wieku kostnym zawijają się bez przewijania w bok i nie zasłaniają przycisków`, async ({ page }) => {
  await page.setViewportSize({ width: szerokosc, height: szerokosc === 390 ? 760 : 568 });
  const frame = await createFictionalAccount(page, { shell: true, waitForAccountReadyBeforeReload: true });
  const id = await frame.evaluate(async data => {
    data.visit = window.VildaVisitContext.create({ clinicalDateISO: data.user.measuredAtISO });
    return (await window.VildaVault.savePatient(data, { dedup: false })).patientId;
  }, pacjentka());
  await openPatientOverview(frame, id);
  await openVisitAnalysis(frame, 'new');
  await quiet(frame, id);
  await frame.locator('#height').fill('138');
  await frame.locator('#weight').fill('29.5');
  await frame.locator('#weight').blur();
  await quiet(frame, id);

  await frame.locator('[data-growth-open="data"]').click();
  const okno = frame.locator('#vhomeGrowthDialog'), ostrzezenie = okno.locator('[data-growth-bone-conflict]:not(:empty)');
  await expect(ostrzezenie).toHaveText(OKNO);
  await sprawdzUklad(frame, ostrzezenie);
  // Pole, którego dotyczy ostrzeżenie, da się poprawić; ostrzeżenie znika od razu, a „Anuluj” zostawia dane bez zmian.
  const wpis = okno.locator('.vhome-growth-entry').filter({ has: frame.locator('[data-growth-bone-conflict]:not(:empty)') });
  await wpis.locator('[data-growth-history-field="4"]').fill('9.5');
  await expect(ostrzezenie).toHaveCount(0);
  page.once('dialog', pytanie => pytanie.accept());  // „Odrzucić niezastosowane dane obliczeń wzrostowych?”
  await okno.locator('.vhome-dialog-cancel').click();
  await expect(okno).toBeHidden();

  await leczenie(frame, 'Punkty leczenia');
  const nadLista = frame.locator(`${BLOCK} [data-gh-points-bone-age-differs]`), przyPunkcie = frame.locator(`${BLOCK} tr[data-gh-point-id="fikc-3"] .vpt-ghp-dop-warn:visible`);
  await expect(nadLista).toHaveText(LISTA);
  await sprawdzUklad(frame, nadLista);
  await expect(przyPunkcie).toHaveText('w historii pomiarów 9,0 l.');
  await sprawdzUklad(frame, przyPunkcie);
  await leczenie(frame, 'Analiza');
  const kafel = frame.locator(`${GH} .vilda-gha-tile:visible`).filter({ has: frame.getByText('Wiek kostny (ost.)', { exact: true }) });
  await expect(kafel).toContainText('z wieku 11 l. 0 mies. · z historii pomiarów');
  await sprawdzUklad(frame, kafel);
  await finishVisit(frame, id);

  const lista = await historia(frame), wHistorii = lista.locator('.vilda-timeline-bone-warning');
  await expect(wHistorii).toHaveText(HISTORIA);
  await sprawdzUklad(frame, wHistorii);
  const pomiar = lista.getByRole('button', { name: 'Akcje dla pomiaru', exact: true }).locator('..').filter({ hasText: 'Wzrost 134.8 cm' });
  await pomiar.getByRole('button', { name: 'Akcje dla pomiaru', exact: true }).click();
  await frame.locator('.vilda-timeline-measure-menu').getByRole('button', { name: 'Edytuj', exact: true }).click();
  const edycja = frame.locator('.vilda-quick-measure-overlay'), pole = edycja.getByLabel('Wiek kostny (lata)', { exact: true });
  await expect(pole).toHaveValue('9');
  await sprawdzUklad(frame, edycja.locator('#vildaQuickMeasureBoneAgeHint'));
  await pole.fill('9,5');
  const zapisz = edycja.getByRole('button', { name: 'Zapisz korektę', exact: true });
  await zapisz.scrollIntoViewIfNeeded();
  await expect(zapisz).toBeInViewport({ ratio: 1 });
  await zapisz.click();
  await expect(edycja).toBeHidden();
  await expect(wHistorii).toHaveCount(0);
  await expect(pomiar).toContainText('Wiek kostny 9,5 l.');
});
