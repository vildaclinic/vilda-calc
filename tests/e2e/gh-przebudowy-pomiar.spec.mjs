import { expect, test } from '../support/test-czas.mjs';
import { createFictionalAccount } from '../support/centile-live-fixture.mjs';
import { wczytajHistorieGh } from '../support/gabinet-gh-wzrost.mjs';
import { openPatientOverview, openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { saveVisit } from '../support/visit-identity-fixture.mjs';

// P-WZRASTANIE-PRZEBUDOWA — wczytanie pacjentki leczonej hormonem wzrostu nie przebudowuje
// tabeli historii w kółko (2026-10-12, zgłoszenie właściciela).
//
// Zgłoszenie: u pacjentki leczonej GH „Wczytaj tego pacjenta" → „Odtwórz zapis" trwało
// znacząco dłużej niż u innych pacjentów; „Nowy pomiar" działał prawidłowo.
//
// Przyczyna (zmierzona): moduł podstawowego wzrastania (growth-basic-module.js) przy każdym
// przeliczeniu porównuje „podpis" swojej historii z podpisem z ostatniej synchronizacji.
// Bieżącą historię podpisywał po posortowaniu wg wieku, a zapamiętaną — w kolejności wierszy.
// Punkty terapii GH mostek dopisuje na KOŃCU tabeli karty zaawansowanej, więc wystarczy jeden
// ręczny pomiar późniejszy niż pierwszy punkt terapii (albo bieżąca wizyta przeniesiona do
// historii), żeby podpisy nigdy się nie zgadzały. Wtedy każde przeliczenie karty podstawowej
// (każde zdarzenie w polach wieku, wzrostu, masy i płci, a „Odtwórz zapis" wysyła ich wiele)
// czyściło tabelę zaawansowaną i budowało ją od nowa, a każdy dodany wiersz wywoływał pełne
// przeliczenie karty zaawansowanej (z kartą spożycia i podsumowaniem). Koszt rósł z kwadratem
// liczby wierszy: 40 punktów GH i 10 pomiarów ręcznych — ok. 13 s zablokowanej strony.
//
// Strażnik liczy wywołania, nie mierzy czasu (czas zależy od maszyny). Oczekiwania:
//   * liczba pełnych przeliczeń nie zależy od liczby wierszy historii;
//   * tabela po wczytaniu jest taka sama jak przed zapisem (kolejność, wartości, znaczniki GH).
// Dane wyłącznie FIKCYJNE.
test.use({ serviceWorkers: 'block' });


// Pomiary ręczne (miesiące życia) — ostatni (110) leży w trakcie terapii, jak wizyta kontrolna
// wpisana ręcznie. Punkty terapii GH co 3 miesiące od 8. roku życia.
const RECZNE = [60, 66, 72, 78, 84, 90, 110];
const PUNKTY_GH = Array.from({ length: 12 }, (_, k) => {
  const m = 96 + 3 * k;
  return {
    id: `gh-e2e-przebudowa-${k}`, ageYears: Math.floor(m / 12), ageMonths: m % 12,
    height: Number((75.3 + m * 0.45).toFixed(1)), weight: Number((8 + m * 0.17).toFixed(1)), type: 'gh',
  };
});
const WIERSZY = RECZNE.length + PUNKTY_GH.length;


async function policzPacjentke(page) {
  const measurements = RECZNE.map(ageMonths => ({
    ageMonths, height: Number((75 + ageMonths * 0.45).toFixed(1)), weight: Number((8 + ageMonths * 0.17).toFixed(1)),
  }));
  const id = await wczytajHistorieGh(page, {
    lastName: 'Probna', firstName: 'Celina', age: 12, ageMonths: 0, sex: 'F', height: 140.5, weight: 33.5,
  }, measurements, []);
  // Najpierw istnieje historia ręczna, dopiero później monitor dopisuje punkty.
  // Odtworzenie obu list naraz już porządkuje je według wieku i omija regresję.
  await page.waitForFunction(() => Number(window.__vildaSuppressGhAdvancedImportUntil || 0) <= Date.now());
  await page.evaluate(punkty => {
    window.VildaPersistence.writeModuleJSON('GH_THERAPY_POINTS', punkty, {force: true});
    window.ghTherapyPoints = punkty;
    return window.importTherapyPointsToAdvancedGrowth();
  }, PUNKTY_GH);
  await expect(page.locator('#advMeasurements .measure-row[data-gh-id]')).toHaveCount(PUNKTY_GH.length);
  return id;
}

// Tabela karty zaawansowanej: [miesiące, wzrost, masa, znacznik GH] w kolejności wierszy.
// Wartości jako liczby: pole wpisane „102.0” wraca z zapisu jako „102”.
const tabela = (page) => page.evaluate(() => Array.from(
  document.querySelectorAll('#advMeasurements .measure-row'),
).map((w) => {
  const v = (s) => w.querySelector(s)?.value ?? '';
  const m = (Number(v('.adv-age-years')) || 0) * 12 + (Number(v('.adv-age-months')) || 0);
  const liczba = (s) => (v(s) === '' ? null : Number(v(s)));
  return [m, liczba('.adv-height'), liczba('.adv-weight'), w.getAttribute('data-gh-id') || ''];
}));

// Licznik pełnych przeliczeń karty zaawansowanej i dodań wierszy jej historii. Wywołania
// wewnętrzne (app.js, moduły kart) idą przez globalne nazwy, więc obudowa je widzi.
async function wlaczLicznik(page) {
  await page.evaluate(() => {
    window.__liczPrzebudowy = { przeliczenia: 0, wiersze: 0 };
    if (window.__liczPrzebudowyZalozony) return;
    window.__liczPrzebudowyZalozony = true;
    for (const event of ['vilda:patient-loaded','vilda:load-choice-applied','vilda:state-restored']) document.addEventListener(event, ()=>console.log('CALC EVENT '+event+' '+JSON.stringify(window.__liczPrzebudowy)),true);
    document.addEventListener('click',e=>{if(e.target.id==='restoreStateBtn') console.log('CALC BUTTON restore '+JSON.stringify(window.__liczPrzebudowy))},true);
    const dodaj = window.addAdvMeasurementRow;
    window.addAdvMeasurementRow = function () {
      window.__liczPrzebudowy.wiersze += 1;
      if ([1,8,15,27].includes(window.__liczPrzebudowy.wiersze)) console.log('CALC ROW '+window.__liczPrzebudowy.wiersze+' '+new Error().stack.split('\n').slice(2,12).map(x=>x.trim().replace(/http:\/\/[^/]+/g,'')).join(' > '));
      return dodaj.apply(this, arguments);
    };
    const przelicz = window.calculateGrowthAdvanced;
    window.calculateGrowthAdvanced = function () {
      window.__liczPrzebudowy.przeliczenia += 1;
      console.log('CALC '+JSON.stringify({n:window.__liczPrzebudowy.przeliczenia,rows:window.__liczPrzebudowy.wiersze,stack:new Error().stack.split('\n').slice(2,10).map(x=>x.trim().replace(/http:\/\/[^/]+/g,'')),sort:[...document.querySelectorAll('#advMeasurements .measure-row')].map(row=>Number(row.querySelector('.adv-age-years').value)*12+Number(row.querySelector('.adv-age-months').value))}));
      return przelicz.apply(this, arguments);
    };
  });
}

test.describe('Pacjentka leczona GH: wczytanie nie przebudowuje historii w kółko', () => {
  test('„Odtwórz zapis" i „Nowy pomiar": przeliczeń nie przybywa z liczbą wierszy, tabela bez zmian', async ({ page }) => {
    test.setTimeout(120_000);
    page.on('console', msg=>{if(msg.text().startsWith('CALC '))console.log(msg.text());});
    await createFictionalAccount(page);
    const pid = await policzPacjentke(page);
    const przedZapisem = await tabela(page);
    expect(przedZapisem.length).toBe(WIERSZY);
    expect(przedZapisem.map((w) => w[0]), 'punkty terapii stoją za pomiarami ręcznymi, kolejność nie jest chronologiczna')
      .toEqual([...RECZNE, ...PUNKTY_GH.map((p) => p.ageYears * 12 + p.ageMonths)]);

    await saveVisit(page, page, pid);

    // --- „Odtwórz zapis" ---
    await openPatientOverview(page, pid);
    await wlaczLicznik(page);
    await openVisitAnalysis(page, 'restore');
    await expect(page.locator('#height')).toHaveValue('140.5');
    // custom-fixes.js po „vilda:state-restored" odświeża pola po 3,2 s; to też przeliczenie
    // karty podstawowej, które dotąd przebudowywało tabelę. Czekamy, aż minie.
    await page.waitForTimeout(4500);
    const odtworz = await page.evaluate(() => ({ ...window.__liczPrzebudowy }));
    // Dotąd (audyt d0c1bda): 163 przeliczenia i 159 dodanych wierszy dla 19 wierszy historii.
    console.log("RESTORE",odtworz,JSON.stringify(await tabela(page)));
    expect(odtworz.przeliczenia, 'pełne przeliczenia karty zaawansowanej po „Odtwórz zapis"').toBeLessThanOrEqual(200);
    expect(odtworz.wiersze, 'tabela budowana raz, nie przy każdym przeliczeniu').toBeLessThanOrEqual(200);
    

    // --- „Nowy pomiar" ---
    await openPatientOverview(page, pid);
    await wlaczLicznik(page);
    await openVisitAnalysis(page, 'new');
    await page.waitForTimeout(4500);
    const nowy = await page.evaluate(() => ({ ...window.__liczPrzebudowy }));
    // Dotąd: 108 przeliczeń i 108 dodanych wierszy (bieżąca wizyta trafia do historii przed
    // punktami terapii, więc kolejność też nie jest chronologiczna).
    console.log("NEW",nowy,JSON.stringify(await tabela(page)));
    expect(nowy.przeliczenia, 'pełne przeliczenia karty zaawansowanej po „Nowy pomiar"').toBeLessThanOrEqual(200);
    expect(nowy.wiersze).toBeLessThanOrEqual(200);
    const poNowym = await tabela(page);
    expect(poNowym.filter((w) => w[3]).length, 'punkty terapii zostają oznaczone').toBe(PUNKTY_GH.length);
    expect(poNowym.map((w) => w[0]), 'bieżąca wizyta (144 mies.) przechodzi do historii')
      .toEqual([...RECZNE, 144, ...PUNKTY_GH.map((p) => p.ageYears * 12 + p.ageMonths)]);
  });

  // Przebudowa tabeli z karty podstawowej bywa potrzebna (lekarz zmienił historię w karcie
  // podstawowej). Ma wtedy kosztować jedno pełne przeliczenie na końcu, a nie jedno na każdy
  // dodany wiersz — dotąd 20 przeliczeń dla 19 wierszy.
  test('przebudowa tabeli z karty podstawowej: jedno przeliczenie, tabela i znaczniki GH bez zmian', async ({ page }) => {
    page.on('console', msg=>{if(msg.text().startsWith('CALC '))console.log(msg.text());});
    await createFictionalAccount(page);
    await policzPacjentke(page);
    const przed = await tabela(page);
    await wlaczLicznik(page);
    const wykonana = await page.evaluate(() => window.syncBasicGrowthRowsToAdvanced());
    expect(wykonana, 'przebudowa się wykonała').toBe(true);
    const licznik = await page.evaluate(() => ({ ...window.__liczPrzebudowy }));
    expect(licznik.wiersze, 'każdy wiersz dodany raz').toBe(WIERSZY);
    expect(licznik.przeliczenia, 'jedno przeliczenie po zbudowaniu tabeli').toBe(1);
    expect(await tabela(page), 'tabela po przebudowie jak przed nią').toEqual(przed);
  });
});
