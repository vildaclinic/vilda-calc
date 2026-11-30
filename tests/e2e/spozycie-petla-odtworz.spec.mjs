import { expect, test } from '../support/test-czas.mjs';

// P-SPOZYCIE-PETLA — „Odtwórz zapis” nie wpada w rekurencję karty „Szacowane spożycie energii”
// (2026-10-12, zgłoszenie właściciela: pacjentka leczona GH wczytuje się kilkanaście sekund,
// „Nowy pomiar” działa prawidłowo; poprawka P-WZRASTANIE-PRZEBUDOWA nie pomogła).
//
// Przyczyna (zmierzona): karta spożycia rozwija się sama, gdy BMI dziecka wskazuje nadwagę,
// Cole ≥ 110% albo jest alert spożycia (np. spadek masy). Rozwinięcie — i() w app.js — paruje
// tabelę spożycia z historią karty zaawansowanej. Parowanie dobudowuje wiersz i przelicza kartę
// zaawansowaną, a to przeliczenie znów woła rozwinięcie karty spożycia. Gdy bieżący pomiar ma
// własny punkt terapii GH (punkt dodany w monitorze na tej wizycie), parowanie się nie stabilizuje:
// wiersz-lustro punktu jest dobudowywany i przycinany na zmianę. Rekurencja kończyła się dopiero
// przepełnieniem stosu: ok. 4,6 tys. parowań i pełnych przeliczeń, 42–62 s zablokowanej strony.
// „Nowy pomiar” czyści bieżący pomiar, więc karta się nie rozwija i pętli nie ma.
//
// Przy okazji (P4): monitor GH w DocPro budował lustro punktów w ukrytej karcie zaawansowanej
// z pełnym przeliczeniem karty po każdym punkcie — w powłoce app.html także w tle, na wspólnym
// wątku z Start. Teraz jedno przeliczenie na końcu, stan karty bez zmian.
//
// Strażnicy liczą wywołania, nie mierzą czasu. Dane wyłącznie FIKCYJNE.
import { createFictionalAccount } from '../support/centile-live-fixture.mjs';
import { otworzPomiaryWzrostu, wczytajHistorieGh } from '../support/gabinet-gh-wzrost.mjs';
import { openPatientOverview, openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { patientRecord, saveVisit } from '../support/visit-identity-fixture.mjs';

test.use({ serviceWorkers: 'block' });


// Dziewczynka 12 l. 0 m., 150 cm. Pomiary ręczne przed terapią; punkty terapii GH co 6 mies.,
// ostatni NA BIEŻĄCEJ WIZYCIE (wiek, wzrost i masa jak w formularzu).
const RECZNE = [[96, 100, 30], [102, 103, 31.8], [108, 106, 33.6]];
const WIEK_PUNKTOW = [120, 126, 132, 138, 144];
const WARIANTY = [
  // 52 kg przy 150 cm: Cole ok. 128% — karta spożycia rozwija się z powodu nadwagi.
  { nazwa: 'nadwaga (Cole ≥ 110%)', masa: 52, masyPunktow: [40, 43, 46, 49] },
  // 40 kg: Cole ok. 98%, ale masa spada z 49 kg na poprzedniej wizycie — alert spożycia.
  { nazwa: 'spadek masy (alert spożycia)', masa: 40, masyPunktow: [40, 43, 46, 49] },
];


const punktyGh = (wariant) => WIEK_PUNKTOW.map((m, k) => {
  const biezacy = k === WIEK_PUNKTOW.length - 1;
  return {
    id: `gh-e2e-petla-${k}`, type: k === 0 ? 'start' : 'continue',
    ageYears: Math.floor(m / 12), ageMonths: m % 12,
    height: biezacy ? 150 : 138 + k * 3, weight: biezacy ? wariant.masa : wariant.masyPunktow[k],
  };
});

async function policzPacjentke(page, wariant, { skorygujWzrost = false } = {}) {
  const points = punktyGh(wariant);
  const pomiary = RECZNE.map(([ageMonths, height, weight]) => ({ ageMonths, height, weight }));
  const poprawionyWzrost = pomiary[0].height;
  if (skorygujWzrost) pomiary[0].height -= 0.5;
  const id = await wczytajHistorieGh(page, { lastName: 'Probna', firstName: 'Dorota', sex: 'F', age: 12, ageMonths: 0,
    height: 150, weight: wariant.masa }, pomiary, points);
  if (skorygujWzrost) {
    const dialog = await otworzPomiaryWzrostu(page);
    const wzrost = dialog.locator('[data-growth-source-index="0"] [data-growth-history-field="2"]');
    await expect(wzrost).toHaveValue(String(pomiary[0].height));
    await wzrost.fill(String(poprawionyWzrost));
    await dialog.getByRole('button', { name: 'Zastosuj dane', exact: true }).click();
    await expect(dialog).toBeHidden();
  }
  expect(await page.evaluate(() => window.ghTherapyPoints.map(point => point.id))).toEqual(points.map(point => point.id));
  // The point at the current visit may already be represented by today's
  // measurement; all four earlier therapy points must have a native mirror.
  await expect.poll(() => page.locator('#advMeasurements .measure-row[data-gh-id]').count()).toBeGreaterThanOrEqual(points.length - 1);
  return id;
}

// Tabela karty zaawansowanej: [miesiące, wzrost, masa, znacznik GH] w kolejności wierszy.
const tabela = (page) => page.evaluate(() => Array.from(
  document.querySelectorAll('#advMeasurements .measure-row'),
).map((w) => {
  const v = (s) => w.querySelector(s)?.value ?? '';
  const liczba = (s) => (v(s) === '' ? null : Number(v(s)));
  const m = (Number(v('.adv-age-years')) || 0) * 12 + (Number(v('.adv-age-months')) || 0);
  return [m, liczba('.adv-height'), liczba('.adv-weight'), w.getAttribute('data-gh-id') || ''];
}));

// Liczniki parowania karty spożycia z historią i pełnych przeliczeń karty zaawansowanej.
// Wywołania wewnętrzne idą przez globalne nazwy, więc obudowa je widzi.
async function wlaczLicznik(page) {
  await page.evaluate(() => {
    window.__liczPetli = { parowania: 0, przeliczenia: 0 };
    if (window.__liczPetliZalozony) return;
    window.__liczPetliZalozony = true;
    const paruj = window.vildaEnsureAdvancedIntakePairing;
    window.vildaEnsureAdvancedIntakePairing = function () {
      window.__liczPetli.parowania += 1;
      return paruj.apply(this, arguments);
    };
    const przelicz = window.calculateGrowthAdvanced;
    window.calculateGrowthAdvanced = function () {
      window.__liczPetli.przeliczenia += 1;
      return przelicz.apply(this, arguments);
    };
  });
}

const licznik = (page) => page.evaluate(() => ({ ...window.__liczPetli }));

test.describe('„Odtwórz zapis” u pacjentki z punktem GH na bieżącej wizycie i rozwiniętą kartą spożycia', () => {
  for (const wariant of WARIANTY) {
    test(`${wariant.nazwa}: bez rekurencji parowania, tabela jak przed zapisem`, async ({ page }) => {
      // Dotąd jedno „Odtwórz zapis” trwało tu kilkadziesiąt sekund — limit pozwala zmierzyć
      // czerwień na kodzie sprzed poprawki zamiast przerwać test w połowie pętli.
      test.setTimeout(240_000);
      await createFictionalAccount(page);
      const pid = await policzPacjentke(page, wariant, { skorygujWzrost: true });
      const przedZapisem = await tabela(page);
      const zapis = await saveVisit(page, page, pid);
      expect(zapis.payload.advanced.data.measurements[0].height).toBe(RECZNE[0][1]);

      await openPatientOverview(page, pid);
      await wlaczLicznik(page);
      await openVisitAnalysis(page, 'restore');
      await expect(page.locator('#weight')).toHaveValue(String(wariant.masa));
      // custom-fixes.js odświeża pola 3,2 s po 'vilda:state-restored' — to też przeliczenie.
      await page.waitForTimeout(4500);
      const odtworz = await licznik(page);

      expect(
        await page.evaluate(() => getComputedStyle(document.getElementById('intakeCard')).display),
        'warunek scenariusza: karta spożycia rozwinęła się sama',
      ).not.toBe('none');
      // Dotąd (audyt d002f96): ok. 4,6 tys. parowań i tyle samo pełnych przeliczeń.
      expect(odtworz.parowania, 'parowanie karty spożycia z historią po „Odtwórz zapis”').toBeLessThanOrEqual(60);
      expect(odtworz.przeliczenia, 'pełne przeliczenia karty zaawansowanej po „Odtwórz zapis”').toBeLessThanOrEqual(30);
      expect(await tabela(page), 'tabela po „Odtwórz zapis” jak przed zapisem').toEqual(przedZapisem);
      await expect(page.locator('#restoreStateBtn'), 'po odtworzeniu nie ma czego odtwarzać').toBeHidden();

      // „Nowy pomiar” pozostaje szybki również przy przejściu z aktywnej edycji.
      await openPatientOverview(page, pid);
      await wlaczLicznik(page);
      await openVisitAnalysis(page, 'new');
      await page.waitForTimeout(1500);
      const nowy = await licznik(page);
      expect(nowy.parowania).toBeLessThanOrEqual(10);
      expect(nowy.przeliczenia).toBeLessThanOrEqual(10);
    });
  }
});

// Stan ukrytej karty zaawansowanej w DocPro: lustro punktów GH, wszystkie wiersze, wynik karty
// i pomiary w advancedGrowthData.
const stanDocPro = (page) => page.evaluate(() => {
  const wiersze = Array.from(document.querySelectorAll('#advMeasurements .measure-row')).map((w) => {
    const v = (s) => w.querySelector(s)?.value ?? '';
    const liczba = (s) => (v(s) === '' ? null : Number(v(s)));
    const m = (Number(v('.adv-age-years')) || 0) * 12 + (Number(v('.adv-age-months')) || 0);
    return [m, liczba('.adv-height'), liczba('.adv-weight'), w.getAttribute('data-gh-id') || '', w.getAttribute('data-gh-sync') || ''];
  });
  return {
    wiersze,
    lustro: wiersze.filter((w) => w[4] === 'true').map((w) => w.slice(0, 4)),
    wynik: (document.getElementById('advResults')?.innerText || '').trim(),
    pomiary: JSON.stringify((window.advancedGrowthData && window.advancedGrowthData.measurements) || []),
  };
});

test.describe('Monitor GH w DocPro buduje lustro punktów jednym przeliczeniem', () => {
  // Monitor GH w DocPro buduje w ukrytej karcie zaawansowanej lustro punktów (ue()). W powłoce
  // app.html robi to w tle przy każdym wczytaniu i odtworzeniu — na wspólnym wątku z Start.
  test('monitor GH w DocPro: odświeżenie monitora to jedno przeliczenie karty', async ({ page }) => {
    test.setTimeout(180_000);
    await createFictionalAccount(page);
    const patientId = await policzPacjentke(page, WARIANTY[0]);
    const rekordPrzedZakonczeniem = await patientRecord(page, patientId);
    await page.getByRole('button', { name: 'Zakończ wizytę', exact: true }).click();
    await expect.poll(() => page.evaluate(id => {
      const stan = window.VildaHomeEncounter.state(id);
      const zapis = window.VildaSaveStatusIndicator.getCurrentDecision();
      return !stan.busy && zapis.ready && { tryb: stan.mode, zapis: zapis.state };
    }, patientId), { timeout: 30_000 }).toEqual({ tryb: 'browse', zapis: 'saved' });
    expect(await patientRecord(page, patientId), 'Samo zakończenie zachowuje cały archiwalny rekord pacjenta')
      .toEqual(rekordPrzedZakonczeniem);
    await page.goto('/docpro.html', { waitUntil: 'load' });
    await page.waitForFunction(() => typeof window.refreshGHTherapyMonitor === 'function', null, { timeout: 60000 });
    // Odtworzenie stanu DocPro biegnie w przebiegach do 1,5 s po starcie strony (+350 ms na zapis).
    await page.waitForTimeout(2500);
    // Trajectory renders after the restored measurements have been analysed.
    // Include the full baseline result in the comparison with the refreshed card.
    await expect(page.locator('#advResults .vtap')).toBeAttached();
    await expect.poll(() => page.evaluate(() => {
      const { ready, state } = window.VildaSaveStatusIndicator.getCurrentDecision();
      return ready && state;
    }), { message: 'Po zakończeniu wizyty odtworzenie jej w DocPro zachowuje stan zapisany' }).toBe('saved');
    const przed = await stanDocPro(page);
    expect(przed.lustro.length, 'lustro punktów GH w ukrytej karcie DocPro').toBeGreaterThanOrEqual(WIEK_PUNKTOW.length - 1);
    // Wiersze lustra niosą wartości punktów z monitora (pominięte przeliczenie pośrednie nie może
    // zostawić pustego ani przesuniętego wiersza).
    const oczekiwane = Object.fromEntries(punktyGh(WARIANTY[0]).map((p) => [p.id, [p.ageYears * 12 + p.ageMonths, p.height, p.weight]]));
    for (const [m, cm, kg, id] of przed.lustro) expect([m, cm, kg], `wiersz punktu ${id}`).toEqual(oczekiwane[id]);

    await wlaczLicznik(page);
    await page.evaluate(() => window.refreshGHTherapyMonitor());
    const odswiezenie = await licznik(page);
    // Dotąd: jedno przeliczenie na każdy punkt plus jedno na końcu.
    expect(odswiezenie.przeliczenia, 'pełne przeliczenia na jedno odświeżenie monitora').toBeLessThanOrEqual(2);
    expect(await stanDocPro(page), 'tabela, wyniki i dane karty po odświeżeniu monitora bez zmian').toEqual(przed);
  });
});
