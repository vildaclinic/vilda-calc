import { expect, test } from '../support/test-czas.mjs';
import { CLEAR_ACCOUNT_PASSWORD, loadPatient, openFictionalClearAccount } from '../support/clear-current-state-fixture.mjs';
import { navigateAsFictionalAccount } from '../support/unlock-fictional-account.mjs';

// Moduł „Cukrzyca” po zimnym dokumencie (#1217) — PRAWDZIWA strona cukrzyca.html, samodzielnie i jako panel
// powłoki (app.html#/cukrzyca), dane FIKCYJNE.
//
// Od #1217 każda pełna nawigacja (tu F5) zaczyna nowy dokument ZABLOKOWANY i bez pacjenta karty. Trzy części
// modułu czytają swoje dane pacjenta raz, przy starcie dokumentu:
//   - kalkulator przelicznika doposiłkowego — zapisane obliczenia dnia (DIABETES_MEAL_RATIOS),
//   - kalkulator węglowodanów i ładunku B/T — wpisane składniki (DIABETES_MACRO_BT_DRAFT),
//   - kalkulator dawki do posiłku — próg korekty i docelowa glikemia (DIABETES_DOSE_SETTINGS).
// Dane wracają do pamięci dopiero po zalogowaniu lekarza (vilda_przerwana_praca.js, vilda:tab-work-restored).
// Na audyt dokument miał je od startu, więc moduł pokazywał tabelę obliczeń, składniki i ustawienia dawki.
//
// Ten plik przypina zachowanie z audyt po zimnym zalogowaniu:
//   1. tabela obliczeń pokazuje zapisany posiłek, pola ustawień dawki mają zapisane 170/120 mg/dl (nie domyślne
//      140/130), a lista składników — zapisany składnik;
//   2. ponowne odczytanie niczego nie zapisuje i jest idempotentne (dwa kolejne zdarzenia nie zmieniają widoku
//      ani pamięci);
//   3. kolejny zapisany posiłek dopisuje się do zapisanych obliczeń dnia, a nie zastępuje ich;
//   4. kalkulator dawki liczy z zapisanym progiem: śniadanie (przelicznik 15 g/j, wrażliwość 60 mg/dl/j z kroku 3),
//      60 g, glikemia 160 mg/dl → „Tylko posiłek”, 4,00 j (próg 170 mg/dl nie jest przekroczony).
// Bez poprawki tabela była pusta, pola dawki miały wartości domyślne (ten sam przypadek: „Posiłek + korekta”,
// 4,50 j), lista składników pusty wiersz, a następny zapis posiłku nadpisywał odtworzone obliczenia dnia.
//
// Lekarz loguje się po chwili, nie natychmiast: natychmiastowe logowanie programowe ukrywa część błędów kolejności
// zdarzeń, więc każdy scenariusz czeka kilka sekund na zablokowanym dokumencie.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' });
test.describe.configure({ timeout: 300_000 });

const ZABLOKOWANY_MS = 4000;
// Dziewczynka 12 l., 152 cm, 41 kg.
const PACJENTKA = {
  version: 1, name: 'Fikcyjna Ola Cukrowa',
  user: { firstName: 'Ola Cukrowa', lastName: 'Fikcyjna', sex: 'F', age: 12, ageMonths: 0, height: 152, weight: 41 },
};

async function zalozIWczytaj(owner, rekord) {
  const patientId = await owner.evaluate(async rec => (await window.VildaVault.savePatient(rec, { dedup: false })).patientId, rekord);
  await loadPatient(owner, patientId, 'restore');
  return patientId;
}

// Ekran wyboru modułu, potem wskazany moduł.
async function otworzModul(strona, przycisk, tresc) {
  for (const wstecz of ['#calculatorBackBtn', '#doseBackBtn', '#macroBackBtn', '#moduleBackBtn']) {
    const el = strona.locator(wstecz);
    if (await el.isVisible()) await el.click();
  }
  await strona.locator(przycisk).click();
  await expect(strona.locator(tresc)).toBeVisible();
}

async function zapiszPosilek(strona, posilek) {
  await otworzModul(strona, '#calculatorLauncherBtn', '#calculatorContent');
  await strona.locator('#calcMealType').selectOption(posilek);
  await strona.locator('#calcDdi').fill('30');
  await strona.locator('#calcCarbs').fill('60');
  await strona.locator('#calcInsulinDose').fill('4');
  await strona.locator('#calcGlucoseBefore').fill('120');
  await strona.locator('#calcGlucoseAfter').fill('140');
  await strona.locator('#calcSaveBtn').click();
  await expect(strona.locator('#calcStatus')).toContainText('Zapisano');
}

async function ustawDawke(strona, prog, cel) {
  await otworzModul(strona, '#doseLauncherBtn', '#doseContent');
  if (await strona.locator('#doseSettingsContent').isHidden()) await strona.locator('#doseSettingsToggleBtn').click();
  for (const [id, wartosc] of [['#doseCorrectionThreshold', prog], ['#doseTargetGlucose', cel]]) {
    await strona.locator(id).fill(wartosc);
    await strona.locator(id).dispatchEvent('change');
  }
}

async function wpiszSkladnik(strona) {
  await otworzModul(strona, '#macroLauncherBtn', '#macroContent');
  await strona.locator('#macroIngredientList [data-field="name"]').first().fill('Fikcyjna kanapka');
  await strona.locator('#macroIngredientList [data-field="mass"]').first().fill('80');
  await strona.locator('#macroIngredientList [data-field="carbs100"]').first().fill('45');
}

// Pamięć modułu (to, co czyta i zapisuje cukrzyca.js).
const pamiec = strona => strona.evaluate(() => {
  const p = window.vildaDiabetesPersistence;
  const ratios = p.readJSON('DIABETES_MEAL_RATIOS', null), dose = p.readJSON('DIABETES_DOSE_SETTINGS', null);
  const draft = p.readJSON('DIABETES_MACRO_BT_DRAFT', null);
  return {
    posilki: ratios && ratios.days ? Object.values(ratios.days).flatMap(d => Object.keys(d.meals || {})).sort() : [],
    prog: dose ? dose.correctionThreshold : null, cel: dose ? dose.targetGlucose : null,
    skladniki: draft && Array.isArray(draft.rows) ? draft.rows.map(r => `${r.name}/${r.mass}`) : [],
  };
});

// Zapieczętowana kopia pracy karty (vilda-cold-tab-work-v1) ma już ostatnie wpisy modułu, jak po chwili przerwy
// przed F5. Ten plik sprawdza odczyt modułu po zalogowaniu, nie pieczętowanie wpisu wykonanego w chwili F5.
const kopiaKarty = strona => strona.evaluate(async () => {
  const box = JSON.parse(sessionStorage.getItem('vilda-cold-tab-work-v1'));
  if (!box) return null;
  const { scoped } = await window.VildaVault.decryptPayloadForCurrentUser(box.iv, box.data);
  const czytaj = klucz => { try { return JSON.parse(scoped[klucz]); } catch { return null; } };
  const ratios = czytaj('wagaiwzrost_cukrzyca_przeliczniki_doposilkowe_v1');
  const dose = czytaj('wagaiwzrost_cukrzyca_dawka_do_posilku_settings_v2');
  const draft = czytaj('wagaiwzrost_cukrzyca_macro_bt_draft_v1');
  return {
    posilki: ratios && ratios.days ? Object.values(ratios.days).flatMap(d => Object.keys(d.meals || {})).sort() : [],
    prog: dose ? dose.correctionThreshold : null, cel: dose ? dose.targetGlucose : null,
    skladniki: draft && Array.isArray(draft.rows) ? draft.rows.map(r => `${r.name}/${r.mass}`) : [],
  };
});

// Widok modułu (tabela obliczeń, pola ustawień dawki, wiersze składników).
const widok = strona => strona.evaluate(() => ({
  posilki: Array.from(document.querySelectorAll('#calcResultsBody .diab-calc-table__main-row th')).map(th => th.textContent.trim()),
  pustyDzien: !document.getElementById('calcEmptyState').hidden,
  prog: document.getElementById('doseCorrectionThreshold').value,
  cel: document.getElementById('doseTargetGlucose').value,
  skladniki: Array.from(document.querySelectorAll('#macroIngredientList [data-role="macro-row"]'))
    .map(r => `${r.querySelector('[data-field="name"]').value}/${r.querySelector('[data-field="mass"]').value}`),
}));

const ODTWORZONY_WIDOK = { posilki: ['Śniadanie'], pustyDzien: false, prog: '170', cel: '120', skladniki: ['Fikcyjna kanapka/80'] };
const ODTWORZONA_PAMIEC = { posilki: ['śniadanie'], prog: 170, cel: 120, skladniki: ['Fikcyjna kanapka/80'] };

// Liczy zapisy i usunięcia modułu od tej chwili.
const liczZapisy = strona => strona.evaluate(() => {
  const p = window.vildaDiabetesPersistence;
  window.__cukrzycaZapisy = [];
  for (const nazwa of ['writeJSON', 'removeKey']) {
    const oryginal = p[nazwa];
    p[nazwa] = function (klucz, ...reszta) { window.__cukrzycaZapisy.push(`${nazwa}:${klucz}`); return oryginal.call(this, klucz, ...reszta); };
  }
});

// W zablokowanym dokumencie: zapisy i usunięcia modułu wykonane w trakcie obsługi vilda:tab-work-restored
// (nasłuch w fazie przechwytywania na oknie startuje przed nasłuchami dokumentu, ostatni nasłuch dokumentu kończy).
const obserwujOdtworzenie = strona => strona.evaluate(() => {
  const p = window.vildaDiabetesPersistence;
  let trwa = false;
  window.__cukrzycaOdtworzenia = 0;
  window.__cukrzycaZapisyPrzyOdtworzeniu = [];
  window.addEventListener('vilda:tab-work-restored', () => { trwa = true; window.__cukrzycaOdtworzenia++; }, true);
  document.addEventListener('vilda:tab-work-restored', () => { trwa = false; });
  for (const nazwa of ['writeJSON', 'removeKey']) {
    const oryginal = p[nazwa];
    p[nazwa] = function (klucz, ...reszta) {
      if (trwa) window.__cukrzycaZapisyPrzyOdtworzeniu.push(`${nazwa}:${klucz}`);
      return oryginal.call(this, klucz, ...reszta);
    };
  }
});

// F5, kilka sekund na zablokowanym dokumencie, potem logowanie tego samego fikcyjnego konta.
async function odswiezIZaloguj(page, ramka) {
  await navigateAsFictionalAccount(page, CLEAR_ACCOUNT_PASSWORD, async () => {
    await page.reload({ waitUntil: 'load' });
    await page.waitForTimeout(ZABLOKOWANY_MS);
    expect(await page.evaluate(() => window.VildaVault?.isUnlocked?.() === true)).toBe(false); // [zablokowany]
    const strona = ramka ? await ramka() : page;
    expect(await strona.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBeNull(); // [zablokowany]
    await obserwujOdtworzenie(strona);
  });
}

// Widoczny panel „Cukrzyca” z załadowanym modułem; `odblokowany` — także po zalogowaniu w tym panelu.
async function ramkaCukrzycy(page, { odblokowany = true } = {}) {
  await page.waitForFunction(odblokowany => {
    const f = [...document.querySelectorAll('iframe.app-pane')].find(el => el.title === 'Cukrzyca');
    return f && !f.hidden && f.contentDocument?.readyState === 'complete' && f.contentWindow.vildaDiabetesPersistence
      && (!odblokowany || f.contentWindow.VildaVault?.isUnlocked?.() && f.contentWindow.VildaAuthUI?.isBootReady?.());
  }, odblokowany, { polling: 100, timeout: 60_000 });
  return (await page.$('iframe.app-pane[title="Cukrzyca"]')).contentFrame();
}

async function sprawdzPoZalogowaniu(strona, page) {
  await expect.poll(() => widok(strona), { timeout: 15_000 }).toEqual(ODTWORZONY_WIDOK);
  // Chwila na późne zdarzenia po odtworzeniu: widok i pamięć się nie zmieniają.
  await page.waitForTimeout(2000);
  expect(await widok(strona)).toEqual(ODTWORZONY_WIDOK);
  expect(await pamiec(strona)).toEqual(ODTWORZONA_PAMIEC);
  await expect(page.locator('body')).not.toContainText('Niezapisane zmiany');
  // Odtworzenie pracy karty dotarło do dokumentu modułu, a jego obsługa niczego nie zapisała.
  expect(await strona.evaluate(() => window.__cukrzycaOdtworzenia)).toBeGreaterThan(0); // [zablokowany]
  expect(await strona.evaluate(() => window.__cukrzycaZapisyPrzyOdtworzeniu)).toEqual([]);

  // Ponowne zdarzenie odtworzenia pracy karty niczego nie zapisuje i niczego nie zmienia.
  await liczZapisy(strona);
  await strona.evaluate(() => {
    document.dispatchEvent(new CustomEvent('vilda:tab-work-restored', { detail: {} }));
    document.dispatchEvent(new CustomEvent('vilda:tab-work-restored', { detail: {} }));
  });
  await page.waitForTimeout(500);
  expect(await strona.evaluate(() => window.__cukrzycaZapisy)).toEqual([]);
  expect(await widok(strona)).toEqual(ODTWORZONY_WIDOK);
  expect(await pamiec(strona)).toEqual(ODTWORZONA_PAMIEC);

  // Kolejny posiłek dopisuje się do obliczeń dnia; ustawienia dawki i składniki zostają.
  await zapiszPosilek(strona, 'obiad');
  expect(await pamiec(strona)).toEqual({ ...ODTWORZONA_PAMIEC, posilki: ['obiad', 'śniadanie'] });
  expect(await widok(strona)).toEqual({ ...ODTWORZONY_WIDOK, posilki: ['Śniadanie', 'Obiad'] });

  // Kalkulator dawki liczy z zapisanymi ustawieniami (prawdziwe obliczenie modułu).
  await otworzModul(strona, '#doseLauncherBtn', '#doseContent');
  await strona.locator('#doseMealType').selectOption('śniadanie');
  await expect(strona.locator('#doseRatioValue')).toHaveValue('15');
  await expect(strona.locator('#doseSensitivityValue')).toHaveValue('60');
  await strona.locator('#doseCarbs').fill('60');
  await strona.locator('#doseGlucoseBefore').fill('160');
  await strona.locator('#doseCalculateBtn').click();
  await expect(strona.locator('#doseModeBadge')).toHaveText('Tylko posiłek');
  await expect(strona.locator('#doseCorrectionDoseValue')).toHaveText('0,00 j');
  await expect(strona.locator('#doseTotalDoseValue')).toHaveText('4,00 j');
  expect(await pamiec(strona)).toEqual({ ...ODTWORZONA_PAMIEC, posilki: ['obiad', 'śniadanie'] });
}

test('Cukrzyca po zimnym zalogowaniu pokazuje zapisane obliczenia, ustawienia dawki i składniki, jak na audyt', async ({ page, context }) => {
  page.on('dialog', dialog => dialog.accept());
  const { owner } = await openFictionalClearAccount(page, context, { pro: true });
  const patientId = await zalozIWczytaj(owner, PACJENTKA);

  await navigateAsFictionalAccount(page, CLEAR_ACCOUNT_PASSWORD, async () => {
    await page.goto('/cukrzyca.html', { waitUntil: 'load' });
    await page.waitForTimeout(ZABLOKOWANY_MS);
  });
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBe(patientId);
  await zapiszPosilek(page, 'śniadanie');
  await ustawDawke(page, '170', '120');
  await wpiszSkladnik(page);
  await expect.poll(() => pamiec(page)).toEqual(ODTWORZONA_PAMIEC);
  await expect.poll(() => kopiaKarty(page)).toEqual(ODTWORZONA_PAMIEC); // [zablokowany]

  await odswiezIZaloguj(page);
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBe(patientId);
  await sprawdzPoZalogowaniu(page, page);
});

test('Cukrzyca w powłoce po zimnym zalogowaniu pokazuje zapisane obliczenia, ustawienia dawki i składniki, jak na audyt', async ({ page, context }) => {
  page.on('dialog', dialog => dialog.accept());
  const { owner } = await openFictionalClearAccount(page, context, { pro: true, shell: true });
  const patientId = await zalozIWczytaj(owner, PACJENTKA);

  await page.evaluate(() => { location.hash = '#/cukrzyca'; });
  let ramka = await ramkaCukrzycy(page);
  await expect.poll(() => ramka.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBe(patientId);
  await zapiszPosilek(ramka, 'śniadanie');
  await ustawDawke(ramka, '170', '120');
  await wpiszSkladnik(ramka);
  await expect.poll(() => pamiec(ramka)).toEqual(ODTWORZONA_PAMIEC);
  await expect.poll(() => kopiaKarty(ramka)).toEqual(ODTWORZONA_PAMIEC); // [zablokowany]

  await odswiezIZaloguj(page, () => ramkaCukrzycy(page, { odblokowany: false }));
  expect(await page.evaluate(() => location.hash)).toBe('#/cukrzyca');
  ramka = await ramkaCukrzycy(page);
  await expect.poll(() => ramka.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBe(patientId);
  await sprawdzPoZalogowaniu(ramka, page);
});
