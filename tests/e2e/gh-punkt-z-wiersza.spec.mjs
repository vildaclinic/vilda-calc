import { expect, test } from '../support/test-czas.mjs';
import { withPreviousHomeRelease } from '../support/home-rollout-server.mjs';
import { readyForPatient } from '../support/centile-live-fixture.mjs';
import { openPatientOverview, openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { patientRecord, saveVisit } from '../support/visit-identity-fixture.mjs';
import { otworzPomiaryWzrostu, przyciskPunktuGh, wczytajWizyteWzrostowa } from '../support/gabinet-gh-wzrost.mjs';

// P-GH-PUNKT-Z-WIERSZA (D8). Karta „Zaawansowane obliczenia wzrostowe” na prawdziwym Start: przy wierszu ręcznym
// przycisk „Zapisz jako punkt leczenia GH” (tylko gdy jest punkt Włączenia), panel pod wierszem, zapis przez
// VildaGhPunkty (reguły punktu wstecznego), po zapisie wiersz ręczny znika, a w karcie i w tabeli spożycia jest
// wiersz punktu GH z etykietą. Dalej: odmowa bez dawki, „Anuluj”, okno blokady mostka, F5, DocPro w powłoce
// i zgodność VildaGhProgramyDane z prawdziwą kartą leczenia i monitorem. Dane wyłącznie FIKCYJNE.
test.use({ serviceWorkers: 'block' });

const HASLO = 'E2e#GhPunktZWiersza!26';
const P1 = { id: 'gh-e2e-zw-1', type: 'start', ageYears: 8, ageMonths: 0, weight: 25, height: 122, boneAge: null,
  dose: 0.028, doseUnit: 'mg/kg/d', drug: 'Omnitrope 10 mg', program: 'SNP', igf1: null, igf1Unit: 'ng/mL', igf1DaysSinceDose: null, doseAbs: 0.7 };
const P2 = { id: 'gh-e2e-zw-2', type: 'continue', ageYears: 8, ageMonths: 6, weight: 27, height: 125.5, boneAge: null,
  dose: 0.8 / 27, doseUnit: 'mg/kg/d', drug: 'Omnitrope 10 mg', program: 'SNP', igf1: 210, igf1Unit: 'ng/mL', igf1DaysSinceDose: null, doseAbs: 0.8 };
const ETYKIETA = { start: 'Punkt leczenia GH · Włączenie leczenia · poprawki w DocPro', continue: 'Punkt leczenia GH · Kontynuacja leczenia · poprawki w DocPro' };
const BEZ_DAWKI = 'Upewnij się, że wprowadziłeś poprawne, dodatnie dane: wiek, wagę, wzrost oraz dawkę.';
const ZAPISANO = '✓ Zapisano punkt leczenia GH: Kontynuacja leczenia, 9 l. 0 mies. Poprawki: DocPro → Monitorowanie leczenia GH.';

async function zaloguj(page, sciezka = '/index.html') {
  await page.addInitScript(() => {
    try {
      window.localStorage.setItem('vilda-terms-accepted-v1', JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() }));
    } catch (_) { /* brak storage — pomiń */ }
  });
  await page.goto(sciezka, { waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.VildaVault));
  await page.evaluate(async (pw) => window.VildaVault.createUser(pw, { label: 'e2e', iterations: 10000 }), HASLO);
  await page.reload({ waitUntil: 'load' });
}

async function startGotowy(page) {
  await page.waitForFunction(() => Boolean(window.VildaVault) && window.VildaVault.isUnlocked()
    && !document.documentElement.classList.contains('vilda-auth-locked') && Boolean(window.VildaProAccess)
    && Boolean(window.VildaGhPunktZWiersza));
  // Karta wymaga trybu profesjonalnego (jak w gh-wiersze-start-blokada.spec.mjs), bez usługi zewnętrznej.
  await page.evaluate(() => {
    window.VildaProAccess.hasAccess = () => true;
    document.dispatchEvent(new CustomEvent('vildaProAccessChanged', { detail: { plan: 'pro' } }));
    const t = document.getElementById('resultsModeToggle');
    if (t && !t.checked) { t.checked = true; t.dispatchEvent(new Event('change', { bubbles: true })); }
    const b = document.getElementById('consent-banner');
    if (b) b.remove();
  });
}

// Pacjentka z dwoma punktami GH i wierszem ręcznym 9 l. 0 mies. w karcie zaawansowanej.
async function pacjentka(page, punkty = [P1, P2]) {
  await page.fill('#lastName', 'Fikcyjna');
  await page.fill('#firstName', 'Zofia');
  await page.evaluate(() => {
    const set = (id, v) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); };
    set('age', '9'); set('ageMonths', '6'); set('sex', 'F'); set('height', '131.2'); set('weight', '30.4');
    if (typeof window.update === 'function') window.update();
  });
  await page.waitForSelector('#toggleAdvancedGrowth[data-vilda-advanced-growth-toggle-attached="true"]', { state: 'attached' });
  await page.evaluate(() => {
    const t = document.getElementById('toggleAdvancedGrowth');
    const f = document.getElementById('advancedGrowthForm');
    if (!(f && getComputedStyle(f).display !== 'none')) t.click();
  });
  await expect(page.locator('#advancedGrowthForm')).toBeVisible({ timeout: 10000 });
  await page.waitForSelector('#advMeasurements .measure-row', { state: 'attached', timeout: 10000 });
  await page.evaluate(() => {
    const w = document.querySelector('#advMeasurements .measure-row');
    const set = (sel, v) => { const e = w.querySelector(sel); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); };
    set('.adv-age-years', '9'); set('.adv-age-months', '0'); set('.adv-height', '128.6'); set('.adv-weight', '29.1');
    window.calculateGrowthAdvanced();
  });
  await page.evaluate((pts) => {
    window.VildaPersistence.writeModuleJSON('GH_THERAPY_POINTS', pts, { force: true });
    window.ghTherapyPoints = pts;
  }, punkty);
  await page.evaluate(() => window.importTherapyPointsToAdvancedGrowth());
  await expect(page.locator('#advMeasurements .measure-row[data-gh-id]')).toHaveCount(punkty.length);
}

// Dane zapisanej wizyty są takie same jak w przypadku ręcznego formularza.
async function pomiaryWGabinecie(page, punkty = [P1, P2]) {
  const name = 'Fikcyjna Zofia';
  const measuredAtISO = await page.evaluate(() => new Date().toISOString().slice(0, 10));
  await wczytajWizyteWzrostowa(page, {
    name,
    user: { lastName: 'Fikcyjna', firstName: 'Zofia', age: 9, ageMonths: 6, sex: 'F', height: 131.2, weight: 30.4, measuredAtISO },
    advanced: { name, data: { name, sex: 'F', currentAgeMonths: 114, currentHeight: 131.2,
      currentWeight: 30.4, measurements: [{ ageMonths: 108, height: 128.6, weight: 29.1 }] } },
    ghTherapyPoints: punkty,
  });
  await page.waitForFunction(n => document.querySelectorAll('#advMeasurements .measure-row[data-gh-id]').length === n, punkty.length);
  return otworzPomiaryWzrostu(page);
}

// W dialogu edytujemy punkt GH. Zmiana wiersza źródłowego w tle
// symuluje aktualizację z innego modułu i nie otwiera ponownie edytora.
async function zmienPomiarZrodlowy(page, pole, wartosc) {
  await reczny(page).locator(pole).evaluate((input, value) => {
    input.value = value;
    for (const type of ['input', 'change']) input.dispatchEvent(new Event(type, { bubbles: true }));
  }, wartosc);
}

const reczny = (page) => page.locator('#advMeasurements .measure-row:not([data-gh-id])').first();
const modul = (page) => page.evaluate(() => window.VildaPersistence.readModuleJSON('GH_THERAPY_POINTS', null));
// Wiersze karty z danymi (pusty wiersz do wpisania pomiaru pomijamy), posortowane.
const wiersze = (page) => page.evaluate(() => Array.from(document.querySelectorAll('#advMeasurements .measure-row'))
  .filter((r) => r.getAttribute('data-gh-id') || ['.adv-age-years', '.adv-height', '.adv-weight'].some((s) => r.querySelector(s).value !== ''))
  .map((r) => `${r.getAttribute('data-gh-id') ? 'GH' : 'ręczny'} ${r.querySelector('.adv-age-years').value}/${r.querySelector('.adv-age-months').value}`).sort());
const lustra = (page) => page.evaluate(() => Array.from(document.querySelectorAll('#intakeMeasurements .measure-row-intake'))
  .filter((r) => r.getAttribute('data-locked') !== 'true' && r.querySelector('.intake-ageY') && r.querySelector('.intake-ageY').value !== '')
  .map((r) => `${r.getAttribute('data-gh-id') ? 'GH' : 'ręczny'} ${r.querySelector('.intake-ageY').value}/${r.querySelector('.intake-ageM').value}`).sort());

async function sprawdzTrwaloscPunktu(page, dialog, lista) {
  const patientId = await page.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'));
  const stan = () => page.evaluate(id => window.VildaHomeEncounter.state(id), patientId);
  const przed = await stan();
  expect(przed.mode).toBe('edit');
  await dialog.getByRole('button', { name: 'Anuluj', exact: true }).click();
  await expect(dialog).toBeHidden();
  const zapis = await saveVisit(page, page, patientId);
  expect(zapis.payload.ghTherapyPoints).toEqual(lista);
  const odpowiadaPomiarowi = row => row.ageMonths === 108 && row.height === 128.6 && row.weight === 29.1;
  expect(zapis.payload.advanced.data.measurements.filter(odpowiadaPomiarowi)).toHaveLength(0);
  expect(zapis.payload.intake.history.filter(odpowiadaPomiarowi)).toHaveLength(1);

  await page.reload({ waitUntil: 'load' });
  await readyForPatient(page);
  await openPatientOverview(page, patientId);
  await openVisitAnalysis(page, 'restore', przed.visitId);
  expect(await stan()).toMatchObject({
    mode: 'edit', visitId: przed.visitId, snapshotId: przed.snapshotId, revision: przed.revision + 1,
  });
  const zapisPoF5 = (await patientRecord(page, patientId)).snapshots.filter(s => s.payload.visit?.visitId === przed.visitId);
  expect(zapisPoF5).toHaveLength(1);
  expect(zapisPoF5[0].payload).toEqual(zapis.payload);
  const historia = ['GH 8/0', 'GH 8/6', 'GH 9/0'];
  await expect.poll(() => modul(page)).toEqual(lista);
  await expect.poll(() => wiersze(page)).toEqual(historia);
  await expect.poll(() => lustra(page)).toEqual(historia);
  const id = lista[2].id;
  const wzrost = page.locator(`#advMeasurements [data-gh-id="${id}"]`);
  const spozycie = page.locator(`#intakeMeasurements [data-gh-id="${id}"]`);
  await expect(wzrost).toHaveCount(1);
  await expect(spozycie).toHaveCount(1);
  await expect(wzrost.locator('.adv-height')).toHaveValue('128.6');
  await expect(wzrost.locator('.adv-weight')).toHaveValue('29.1');
  await expect(spozycie.locator('.intake-ht')).toHaveValue('128.6');
  await expect(spozycie.locator('.intake-wt')).toHaveValue('29.1');
}

for (const [opis, rozmiar] of [['desktop', { width: 1280, height: 900 }], ['telefon (390 px)', { width: 390, height: 844 }]]) {
  test(`wiersz ręczny → punkt leczenia GH: przycisk, panel, odmowa bez dawki, zapis i wiersz GH — ${opis}`, async ({ page }) => {
    test.setTimeout(opis === 'desktop' ? 360_000 : 180_000);
    await page.setViewportSize(rozmiar);
    const bledy = [];
    page.on('pageerror', (e) => bledy.push(String(e && e.message)));
    await zaloguj(page);
    await startGotowy(page);
    const dialog = await pomiaryWGabinecie(page);
    const dodajPunkt = dialog.getByRole('button', { name: 'Dodaj punkt GH', exact: true });

    // Przycisk tylko przy wierszu ręcznym; etykiety przy wierszach GH.
    await expect(dodajPunkt).toHaveCount(1);
    await expect(dodajPunkt).toBeEnabled();
    await expect(dialog.getByRole('button', { name: 'Zobacz w DocPro', exact: true })).toHaveCount(2);
    await expect(page.locator(`#advMeasurements .measure-row[data-gh-id="${P1.id}"] .gh-z-wiersza-etykieta`)).toHaveText(ETYKIETA.start);
    await expect(page.locator(`#advMeasurements .measure-row[data-gh-id="${P2.id}"] .gh-z-wiersza-etykieta`)).toHaveText(ETYKIETA.continue);
    expect(await lustra(page)).toEqual(['GH 8/0', 'GH 8/6', 'ręczny 9/0']);

    // Panel: pomiar z wiersza, rodzaje (Włączenie niedostępne), program i preparat z ostatniego punktu, dawka pusta.
    await dodajPunkt.click();
    const panel = page.locator('#ghZWierszaPanel');
    await expect(panel).toBeVisible();
    await expect(panel.locator('.gh-z-wiersza-pomiar')).toHaveText('Wiek 9 l. 0 mies. · wzrost 128,6 cm · masa 29,1 kg · wiek kostny —');
    await expect(panel.locator('input[value="start"]')).toBeDisabled();
    await expect(panel.locator('input[value="continue"]')).toBeChecked();
    await expect(panel.locator('input[value="end"]')).toBeEnabled();
    await expect(page.locator('#ghZWierszaProgram')).toHaveValue('SNP');
    await expect(page.locator('#ghZWierszaPreparat')).toHaveValue('Omnitrope 10 mg');
    await expect(page.locator('#ghZWierszaDawka')).toHaveValue('');
    await expect(panel).toContainText('Dawka podawana (mg/dobę)');
    await expect(panel).toContainText('Program i preparat jak w ostatnim punkcie leczenia (8 l. 6 mies.) — można zmienić.');
    await expect(dodajPunkt).toBeHidden();

    // Bez dawki: komunikat z VildaGhPunkty, nic się nie zapisuje.
    await dialog.getByRole('button', { name: 'Zapisz punkt leczenia', exact: true }).click();
    await expect(page.locator('#ghZWierszaBlad')).toHaveText(BEZ_DAWKI);
    expect(await modul(page)).toEqual([P1, P2]);
    expect(await wiersze(page)).toEqual(['GH 8/0', 'GH 8/6', 'ręczny 9/0']);

    // Dawka 0,9 mg/d: podpowiedź przeliczenia jak w formularzu wstecznym, zapis.
    await page.fill('#ghZWierszaDawka', '0.9');
    await expect(page.locator('#ghZWierszaDawkaInfo')).toHaveText('= 0,031 mg/kg/d przy 29,1 kg');
    if (rozmiar.width <= 390) {
      const uklad = await page.evaluate(() => {
        const r = document.getElementById('ghZWierszaPanel').getBoundingClientRect();
        return { lewo: r.left, prawo: r.right, okno: window.innerWidth, przewijanie: document.documentElement.scrollWidth - document.documentElement.clientWidth };
      });
      expect(uklad.lewo).toBeGreaterThanOrEqual(0);
      expect(uklad.prawo).toBeLessThanOrEqual(uklad.okno);
      expect(uklad.przewijanie).toBeLessThanOrEqual(0);
    }
    await dialog.getByRole('button', { name: 'Zapisz punkt leczenia', exact: true }).click();

    await expect(dialog.getByRole('button', { name: 'Zobacz w DocPro', exact: true })).toHaveCount(3, { timeout: 30000 });
    await expect(page.locator('#ghZWierszaStatus')).toHaveText(ZAPISANO);
    await expect(page.locator('#ghZWierszaPanel')).toHaveCount(0);
    const lista = await modul(page);
    expect(lista.slice(0, 2)).toEqual([P1, P2]);
    expect(lista[2]).toMatchObject({ type: 'continue', ageYears: 9, ageMonths: 0, weight: 29.1, height: 128.6, boneAge: null,
      dose: 0.9 / 29.1, doseUnit: 'mg/kg/d', drug: 'Omnitrope 10 mg', program: 'SNP', igf1: null, doseAbs: 0.9 });
    await expect.poll(() => wiersze(page)).toEqual(['GH 8/0', 'GH 8/6', 'GH 9/0']);
    await expect(page.locator(`#advMeasurements .measure-row[data-gh-id="${lista[2].id}"] .gh-z-wiersza-etykieta`)).toHaveText(ETYKIETA.continue);
    await expect(dodajPunkt).toHaveCount(0);
    await expect.poll(() => lustra(page)).toEqual(['GH 8/0', 'GH 8/6', 'GH 9/0']);
    if (opis === 'desktop') await sprawdzTrwaloscPunktu(page, dialog, lista);
    expect(bledy, `pageerror:\n${bledy.join('\n')}`).toEqual([]);
  });
}

test('bez punktu Włączenia przycisku nie ma; „Anuluj” niczego nie zmienia', async ({ page }) => {
  test.setTimeout(150_000);
  await zaloguj(page);
  await startGotowy(page);
  let dialog = await pomiaryWGabinecie(page, [P2]);
  const dodajPunkt = dialog.getByRole('button', { name: 'Dodaj punkt GH', exact: true });
  await expect(dodajPunkt).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Anuluj', exact: true }).click();
  await expect(page.locator(`#advMeasurements .measure-row[data-gh-id="${P2.id}"] .gh-z-wiersza-etykieta`)).toHaveText(ETYKIETA.continue);

  // Po dopisaniu Włączenia (np. z DocPro) przycisk się pojawia; „Anuluj” zamyka panel bez zmian.
  await page.evaluate((pts) => window.VildaGhPunkty.zapisz(pts), [P1, P2]);
  await page.evaluate(() => window.importTherapyPointsToAdvancedGrowth());
  dialog = await otworzPomiaryWzrostu(page);
  await expect(dodajPunkt).toHaveCount(1);
  await dodajPunkt.click();
  await page.fill('#ghZWierszaDawka', '0.9');
  await dialog.getByRole('button', { name: 'Anuluj punkt', exact: true }).click();
  await expect(page.locator('#ghZWierszaPanel')).toHaveCount(0);
  await expect(dodajPunkt).toHaveCount(1);
  expect(await modul(page)).toEqual([P1, P2]);
  expect(await wiersze(page)).toEqual(['GH 8/0', 'GH 8/6', 'ręczny 9/0']);

  // Przeglądarka nie zapisała listy (modul: false): wiersz ręczny zostaje, lista okna jak przed zapisem, błąd w panelu.
  await dodajPunkt.click();
  await page.fill('#ghZWierszaDawka', '0.9');
  // VildaPersistence jest zamrożone — błąd pamięci przeglądarki symulujemy na Storage dla klucza listy punktów GH.
  await page.evaluate(() => {
    window.__e2eZapis = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (/ghTherapyPoints$/.test(String(k))) throw new Error('e2e: pamięć pełna');
      return window.__e2eZapis.call(this, k, v);
    };
  });
  await dialog.getByRole('button', { name: 'Zapisz punkt leczenia', exact: true }).click();
  await expect(page.locator('#ghZWierszaBlad')).toHaveText('Nie zapisano punktu leczenia: przeglądarka nie zapisała listy punktów. Spróbuj ponownie.');
  await page.evaluate(() => { Storage.prototype.setItem = window.__e2eZapis; });
  expect(await page.evaluate(() => JSON.stringify(window.ghTherapyPoints))).toBe(JSON.stringify([P1, P2]));
  expect(await modul(page)).toEqual([P1, P2]);
  expect(await wiersze(page)).toEqual(['GH 8/0', 'GH 8/6', 'ręczny 9/0']);
  await dialog.getByRole('button', { name: 'Anuluj punkt', exact: true }).click();

  // Niekompletny wiersz: przycisk nieaktywny z powodem.
  const manual = dialog.locator('[data-growth-source-index]:has([data-growth-history-field="3"]:enabled)').first();
  await manual.locator('[data-growth-history-field="3"]').fill('');
  await expect(dodajPunkt).toBeDisabled();
  // Native validation also names the missing measurement when the source
  // changes independently (as it can when the DocPro pane applies a point).
  await reczny(page).locator('.adv-weight').evaluate(input => {
    input.value = '';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await expect(reczny(page).locator('.gh-z-wiersza-btn')).toBeDisabled();
  await expect(reczny(page).locator('.gh-z-wiersza-btn')).toHaveAttribute('title', 'Uzupełnij wiek, wzrost i masę w tym wierszu.');
});

// P-GH-PUNKT-Z-WIERSZA-ZGODNOSC (recenzja #582, P1; wariant właściciela 2026-10-08: panel się odświeża). Lekarz
// poprawia wiersz przy otwartym panelu: podsumowanie, podpowiedź mg/kg i „Zapisz” idą za wierszem, a zapisuje się
// dokładnie to, co pokazuje panel. Przed poprawką panel pokazywał pomiar z chwili otwarcia (29,1 kg, 0,031 mg/kg/d),
// a zapis brał wiersz po zmianie (20 kg → 0,045 mg/kg/d w punkcie).
test('panel pokazuje bieżący pomiar wiersza: podsumowanie, mg/kg i „Zapisz” idą za wierszem; zapis = to, co widać', async ({ page }) => {
  test.setTimeout(180_000);
  const bledy = [];
  page.on('pageerror', (e) => bledy.push(String(e && e.message)));
  await zaloguj(page);
  await startGotowy(page);
  const dialog = await pomiaryWGabinecie(page);
  const panel = page.locator('#ghZWierszaPanel');
  const pomiar = panel.locator('.gh-z-wiersza-pomiar');
  const powod = page.locator('#ghZWierszaPowod');
  const zapisz = dialog.getByRole('button', { name: 'Zapisz punkt leczenia', exact: true });
  await dialog.getByRole('button', { name: 'Dodaj punkt GH', exact: true }).click();
  await page.fill('#ghZWierszaDawka', '0.9');
  await expect(page.locator('#ghZWierszaDawkaInfo')).toHaveText('= 0,031 mg/kg/d przy 29,1 kg');
  await expect(zapisz).toBeEnabled();
  await expect(powod).toBeHidden();

  // Masa w wierszu 29,1 → 20 kg: panel i podpowiedź za wierszem.
  await zmienPomiarZrodlowy(page, '.adv-weight', '20');
  await expect(pomiar).toHaveText('Wiek 9 l. 0 mies. · wzrost 128,6 cm · masa 20 kg · wiek kostny —');
  await expect(page.locator('#ghZWierszaDawkaInfo')).toHaveText('= 0,045 mg/kg/d przy 20 kg');

  // Niekompletny wiersz: „Zapisz” nieaktywny z powodem; uzupełnienie przywraca zapis.
  await zmienPomiarZrodlowy(page, '.adv-weight', '');
  await expect(pomiar).toHaveText('Wiek 9 l. 0 mies. · wzrost 128,6 cm · masa — · wiek kostny —');
  await expect(zapisz).toBeDisabled();
  await expect(powod).toHaveText('Uzupełnij wiek, wzrost i masę w tym wierszu.');
  // W spoczynku panel się nie przerysowuje: zero zmian w karcie przez sekundę (wcześniej powód wpisywany od nowa
  // był mutacją dla obserwatora karty i odświeżanie kręciło się w każdej klatce).
  expect(await page.evaluate(() => new Promise((ok) => {
    let n = 0;
    const o = new MutationObserver((ms) => { n += ms.length; });
    o.observe(document.getElementById('advMeasurements'), { childList: true, subtree: true, characterData: true });
    setTimeout(() => { o.disconnect(); ok(n); }, 1000);
  }))).toBe(0);
  await zmienPomiarZrodlowy(page, '.adv-weight', '20');
  await expect(zapisz).toBeEnabled();
  await expect(powod).toBeHidden();

  // Wiek przestawiony na miesiąc istniejącego punktu (8 l. 6 mies.): „Zapisz” nieaktywny z powodem.
  await zmienPomiarZrodlowy(page, '.adv-age-years', '8');
  await zmienPomiarZrodlowy(page, '.adv-age-months', '6');
  await expect(zapisz).toBeDisabled();
  await expect(powod).toHaveText('W tym miesiącu wieku jest już punkt leczenia GH.');
  await zmienPomiarZrodlowy(page, '.adv-age-years', '9');
  await zmienPomiarZrodlowy(page, '.adv-age-months', '0');
  await expect(zapisz).toBeEnabled();
  expect(await modul(page)).toEqual([P1, P2]);

  // Wiersz zmieniony bez zdarzenia (np. przez inny moduł) i od razu „Zapisz”: brak zapisu, panel pokazuje nowy pomiar
  // i prosi o ponowny zapis; drugi zapis bierze dokładnie pokazane 21 kg.
  await page.evaluate(() => {
    const e = document.querySelector('#advMeasurements .measure-row:not([data-gh-id]) .adv-weight');
    e.value = '21';
    document.getElementById('ghZWierszaZapisz').click();
  });
  await expect(page.locator('#ghZWierszaBlad')).toHaveText('Pomiar w wierszu się zmienił. Sprawdź dane w panelu i zapisz ponownie.');
  await expect(pomiar).toHaveText('Wiek 9 l. 0 mies. · wzrost 128,6 cm · masa 21 kg · wiek kostny —');
  await expect(page.locator('#ghZWierszaDawkaInfo')).toHaveText('= 0,043 mg/kg/d przy 21 kg');
  expect(await modul(page)).toEqual([P1, P2]);
  await zapisz.click();
  await expect(page.locator('#ghZWierszaStatus')).toHaveText(ZAPISANO);
  const lista = await modul(page);
  expect(lista).toHaveLength(3);
  expect(lista[2]).toMatchObject({ type: 'continue', ageYears: 9, ageMonths: 0, weight: 21, height: 128.6, dose: 0.9 / 21, doseAbs: 0.9 });
  expect(bledy, `pageerror:\n${bledy.join('\n')}`).toEqual([]);
});

// Uwagi z przeglądu (luki w testach): odświeżanie panelu po edycji wiersza nie kasuje komunikatu o zmianie schematu
// dawki (dawka pusta — podpowiedzi mg/kg nie ma czego liczyć), a panel zamyka się, gdy z listy zniknie Włączenie
// (warunek przycisku z decyzji D8; inaczej zostałby nieaktywny „Zapisz” z mylącym powodem).
test('odświeżanie panelu nie kasuje komunikatu o zmianie preparatu; bez Włączenia na liście panel się zamyka', async ({ page }) => {
  test.setTimeout(150_000);
  await zaloguj(page);
  await startGotowy(page);
  const dialog = await pomiaryWGabinecie(page);
  await dialog.getByRole('button', { name: 'Dodaj punkt GH', exact: true }).click();
  await page.fill('#ghZWierszaDawka', '0.9');
  await page.selectOption('#ghZWierszaPreparat', 'Ngenla 24 mg');
  const komunikat = await page.evaluate(() => window.VildaGhDawka.komunikatZmianySchematu('dobowy', 'tygodniowy', 0.9));
  await expect(page.locator('#ghZWierszaDawka')).toHaveValue('');
  await expect(page.locator('#ghZWierszaDawkaInfo')).toHaveText(komunikat);
  await zmienPomiarZrodlowy(page, '.adv-weight', '22');
  await expect(page.locator('#ghZWierszaPomiar')).toHaveText('Wiek 9 l. 0 mies. · wzrost 128,6 cm · masa 22 kg · wiek kostny —');
  await expect(page.locator('#ghZWierszaDawkaInfo')).toHaveText(komunikat);
  await page.fill('#ghZWierszaDawka', '4.9');
  await expect(page.locator('#ghZWierszaDawkaInfo')).not.toHaveText(komunikat);

  // Włączenie usunięte (np. w DocPro) przy otwartym panelu: panel znika, przycisku nie ma, lista bez nowego punktu.
  await page.evaluate((pts) => window.VildaGhPunkty.zapisz(pts), [P2]);
  await page.evaluate(() => window.importTherapyPointsToAdvancedGrowth());
  await expect(page.locator('#ghZWierszaPanel')).toHaveCount(0);
  await expect(page.locator('.gh-z-wiersza-btn')).toHaveCount(0);
  expect(await modul(page)).toEqual([P2]);
});

// P-GH-PUNKT-Z-WIERSZA-ZGODNOSC (recenzja #582, P2). Panel i komunikat „Zapisano…” dotyczą pacjenta, przy którym
// powstały. Przed poprawką komunikat o punkcie pacjenta A zostawał nad kartą pacjenta B. Trzy drogi, każda w osobnym
// teście i bez pozostałych (znacznik pacjenta karty sprawdzany wprost), żeby każdy mechanizm miał własnego strażnika.
const znacznik = (page) => page.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId') || window._vildaCurrentPatientId || null);

// Ta sama anonimowa pacjentka i ten sam wiersz co w starym formularzu.
// Pomiary lekarz wprowadza w Szybkiej ścieżce i w oknie Dane i pomiary.
async function punktWSzybkiejSciezce(page) {
  await zaloguj(page);
  await readyForPatient(page);
  await page.locator('#vhomeGabinetStart [data-entry="rapid"]').click();
  await page.locator('#lastName').fill('Fikcyjna');
  await page.locator('#firstName').fill('Zofia');
  await page.locator('#sex').selectOption('F');
  for (const [id, value] of Object.entries({ age: '9', ageMonths: '6', height: '131.2', weight: '30.4' })) {
    await page.locator('#' + id).fill(value);
  }
  await page.locator('#weight').blur();
  expect(await znacznik(page)).toBeNull();
  await page.evaluate(points => {
    window.VildaGhPunkty.zapisz(points);
    window.importTherapyPointsToAdvancedGrowth();
  }, [P1, P2]);
  let dialog = await otworzPomiaryWzrostu(page);
  await dialog.locator('[data-growth-add]').click();
  const row = dialog.locator('[data-growth-row^="new-"]').last();
  for (const [i, value] of ['9', '0', '128.6', '29.1'].entries()) {
    await row.locator(`[data-growth-history-field="${i}"]`).fill(value);
  }
  await dialog.getByRole('button', { name: 'Zastosuj dane', exact: true }).click();
  await expect.poll(() => wiersze(page)).toEqual(['GH 8/0', 'GH 8/6', 'ręczny 9/0']);
  dialog = await otworzPomiaryWzrostu(page);
  await dialog.getByRole('button', { name: 'Dodaj punkt GH', exact: true }).click();
  await dialog.locator('#ghZWierszaDawka').fill('0.9');
  await expect(dialog.locator('#ghZWierszaDawkaInfo')).toHaveText('= 0,031 mg/kg/d przy 29,1 kg');
  return dialog;
}

test('Szybka ścieżka: każde odtworzenie zamyka niezapisany edytor GH bez zmiany pacjenta ani dawki', async ({ page }) => {
  test.setTimeout(180000);
  let dialog = await punktWSzybkiejSciezce(page);
  for (const name of ['vilda:patient-loaded', 'vilda:state-restored', 'vilda:persist-restored']) {
    const closed = await page.evaluate(eventName => {
      document.dispatchEvent(new CustomEvent(eventName, { detail: { source: 'e2e' } }));
      return !document.getElementById('ghZWierszaPanel');
    }, name);
    expect(closed, name).toBe(true);
    expect(await znacznik(page), name).toBeNull();
    expect(await modul(page)).toEqual([P1, P2]);
    if (name === 'vilda:persist-restored') break;
    if (await dialog.isVisible()) await dialog.getByRole('button', { name: 'Zamknij zaawansowane obliczenia wzrostowe' }).click();
    dialog = await otworzPomiaryWzrostu(page);
    await dialog.getByRole('button', { name: 'Dodaj punkt GH', exact: true }).click();
    await dialog.locator('#ghZWierszaDawka').fill('0.9');
  }
});

test('Szybka ścieżka: zmiana samego identyfikatora w innej ramce zamyka edytor GH i nie dopisuje punktu', async ({ page }) => {
  test.setTimeout(180000);
  const dialog = await punktWSzybkiejSciezce(page);
  await page.evaluate(() => {
    sessionStorage.setItem('vildaCurrentPatientId', 'gh-e2e-znacznik-b');
    window._vildaCurrentPatientId = 'gh-e2e-znacznik-a';
  });
  await zmienPomiarZrodlowy(page, '.adv-bone-age', '9');
  await expect(dialog.locator('#ghZWierszaPanel')).toHaveCount(0);
  await expect(page.locator('#ghZWierszaStatus')).toHaveCount(0);
  expect(await modul(page)).toEqual([P1, P2]);
  expect(await page.evaluate(() => window.VildaVault.listPatients())).toEqual([]);
});

for (const save of [false, true]) {
  test(`Szybka ścieżka: ${save ? 'zapisuje punkt GH i wizytę tej samej osoby' : 'odrzucenie danych usuwa punkt i komunikat z anonimowego formularza'}`, async ({ page }) => {
    test.setTimeout(180000);
    const dialog = await punktWSzybkiejSciezce(page);
    await dialog.getByRole('button', { name: 'Zapisz punkt leczenia' }).click();
    await expect(dialog.getByRole('button', { name: 'Zobacz w DocPro', exact: true })).toHaveCount(3, { timeout: 30000 });
    const points = await modul(page);
    expect(points.slice(0, 2)).toEqual([P1, P2]);
    expect(points[2]).toMatchObject({ type: 'continue', weight: 29.1, height: 128.6, doseAbs: 0.9, dose: 0.9 / 29.1 });
    await dialog.getByRole('button', { name: 'Zamknij zaawansowane obliczenia wzrostowe' }).click();
    expect(await znacznik(page)).toBeNull();
    if (save) {
      await page.getByRole('button', { name: 'Zapisz pacjenta', exact: true }).click();
      const receipt = page.locator('[data-rapid-receipt]');
      await expect(receipt).toContainText('Utworzono kartotekę i zapisano pierwszą wizytę.');
      await receipt.getByRole('button', { name: 'Otwórz kartę pacjenta' }).click();
      const snapshot = await page.evaluate(async () => {
        const [patient] = await window.VildaVault.listPatients();
        return (await window.VildaVault.getPatient(patient.patientId)).snapshots;
      });
      expect(snapshot).toHaveLength(1);
      expect(snapshot[0].payload.ghTherapyPoints).toEqual(points);
      expect(snapshot[0].payload.user).toMatchObject({ lastName: 'Fikcyjna', firstName: 'Zofia' });
    } else {
      page.once('dialog', async prompt => {
        expect(prompt.message()).toContain('odrzucić niezapisane dane');
        await prompt.accept();
      });
      await page.locator('#gbEntryHeader').getByRole('button', { name: 'Ekran startowy' }).click();
      await expect(page.locator('#vhomeGabinetStart [data-entry="rapid"]')).toBeVisible();
      await expect(page.locator('#lastName')).toHaveValue('');
      await expect(page.locator('#ghZWierszaStatus')).toHaveCount(0);
      expect(await znacznik(page)).toBeNull();
      expect(await page.evaluate(() => window.VildaVault.listPatients())).toEqual([]);
    }
  });
}

const przedGabinetem = test.extend({ baseURL: withPreviousHomeRelease });

przedGabinetem('Cofnięcie wydania — zmiana pacjenta (1/3): odtworzenie stanu karty zamyka otwarty panel; zapis nie powstaje', async ({ page }) => {
  test.setTimeout(150_000);
  await zaloguj(page);
  await startGotowy(page);
  await pacjentka(page);
  expect(await znacznik(page)).toBeNull();
  // vilda:patient-loaded najpierw: wcześniejsze zdarzenia uruchamiają w innych modułach opóźnioną przebudowę wierszy,
  // która zamknęłaby panel niezależnie od nasłuchu tego modułu (test przepuszczałby jego usunięcie).
  for (const zdarzenie of ['vilda:patient-loaded', 'vilda:state-restored', 'vilda:persist-restored']) {
    await expect(reczny(page).locator('.gh-z-wiersza-btn')).toBeEnabled();
    await reczny(page).locator('.gh-z-wiersza-btn').click();
    await page.fill('#ghZWierszaDawka', '0.9');
    // Bez patientId: znacznik pacjenta się nie zmienia, więc panel zamyka samo zdarzenie — od razu, w chwili
    // zdarzenia (inne moduły przebudowują wiersze dopiero po kilku sekundach i to też zamknęłoby panel).
    const otwartyPo = await page.evaluate((n) => {
      document.dispatchEvent(new CustomEvent(n, { detail: { source: 'e2e' } }));
      return Boolean(document.getElementById('ghZWierszaPanel'));
    }, zdarzenie);
    expect(otwartyPo, zdarzenie).toBe(false);
    expect(await znacznik(page), zdarzenie).toBeNull();
  }
  expect(await modul(page)).toEqual([P1, P2]);
});

// Inna ramka powłoki, wczytując pacjenta, zmienia tylko WSPÓLNY sessionStorage.vildaCurrentPatientId; pamięć tej ramki
// (_vildaCurrentPatientId) zostaje stara (vilda_panel_pacjent.js). Test zmienia więc wyłącznie wspólny znacznik
// (uwaga recenzji do #590: wcześniej zmieniał pamięć okna, a moduł czytał ją pierwszą i prawdziwej zmiany nie widział).
przedGabinetem('Cofnięcie wydania — zmiana pacjenta (2/3): inny znacznik pacjenta karty bez zdarzenia (zmiana w innej ramce) zamyka panel i komunikat', async ({ page }) => {
  test.setTimeout(150_000);
  await zaloguj(page);
  await startGotowy(page);
  await pacjentka(page);
  await reczny(page).locator('.gh-z-wiersza-btn').click();
  await page.fill('#ghZWierszaDawka', '0.9');
  await page.evaluate(() => { sessionStorage.setItem('vildaCurrentPatientId', 'gh-e2e-znacznik-b'); window._vildaCurrentPatientId = 'gh-e2e-znacznik-a'; });
  await reczny(page).locator('.adv-bone-age').fill('9');
  await expect(page.locator('#ghZWierszaPanel')).toHaveCount(0);
  expect(await modul(page)).toEqual([P1, P2]);

  // Zapis przy znaczniku B, komunikat; potem znacznik C i zmiana w karcie („Dodaj kolejny pomiar”) — komunikat znika.
  await reczny(page).locator('.adv-bone-age').fill('');
  await reczny(page).locator('.gh-z-wiersza-btn').click();
  await page.fill('#ghZWierszaDawka', '0.9');
  await page.click('#ghZWierszaZapisz');
  await expect(page.locator('#ghZWierszaStatus')).toHaveText(ZAPISANO);
  await page.waitForTimeout(500);
  await expect(page.locator('#ghZWierszaStatus'), 'ten sam pacjent: komunikat zostaje').toHaveText(ZAPISANO);
  await page.evaluate(() => { sessionStorage.setItem('vildaCurrentPatientId', 'gh-e2e-znacznik-c'); });
  await page.click('#advAddMeasurementBtn');
  await expect(page.locator('#ghZWierszaStatus')).toHaveCount(0);
});

przedGabinetem('Cofnięcie wydania — zmiana pacjenta (3/3): „Wyczyść wszystkie pola” na Start usuwa komunikat „Zapisano…”', async ({ page }) => {
  test.setTimeout(150_000);
  await zaloguj(page);
  await startGotowy(page);
  await pacjentka(page);
  await reczny(page).locator('.gh-z-wiersza-btn').click();
  await page.fill('#ghZWierszaDawka', '0.9');
  await page.click('#ghZWierszaZapisz');
  await expect(page.locator('#ghZWierszaStatus')).toHaveText(ZAPISANO);
  expect(await znacznik(page)).toBeNull();
  await page.click('#clearAllDataBtn');
  const straznik = page.locator('.vug-btn.vug-danger');
  if (await straznik.isVisible({ timeout: 2000 }).catch(() => false)) await straznik.click();
  await expect(page.locator('#lastName')).toHaveValue('');
  await expect(page.locator('#ghZWierszaStatus')).toHaveCount(0);
  expect(await znacznik(page), 'pacjent bez sejfu: znacznik pusty także po „Wyczyść”').toBeNull();
});

// Uwaga z przeglądu: „Zapisz dane” wysyła vilda:patient-loaded (source: 'save') i przy pierwszym zapisie zmienia
// znacznik pacjenta z pustego na id. To ten sam pacjent — panel z wpisaną dawką i komunikat „Zapisano…” zostają.
przedGabinetem('Cofnięcie wydania — „Zapisz dane” bieżącego pacjenta nie zamyka panelu ani komunikatu (ten sam pacjent)', async ({ page }) => {
  test.setTimeout(150_000);
  await zaloguj(page);
  await startGotowy(page);
  await pacjentka(page);
  expect(await znacznik(page)).toBeNull();
  await reczny(page).locator('.gh-z-wiersza-btn').click();
  await page.fill('#ghZWierszaDawka', '0.9');
  await page.evaluate(() => window.VildaDataImportExport.saveUserData({}));
  await expect.poll(() => znacznik(page), { message: 'pierwszy zapis nadaje pacjentowi znacznik', timeout: 15000 }).not.toBeNull();
  await page.locator('#advMeasurements .measure-row[data-gh-id] .adv-bone-age').first().dispatchEvent('input');
  await page.waitForTimeout(500);
  await expect(page.locator('#ghZWierszaPanel')).toBeVisible();
  await expect(page.locator('#ghZWierszaDawka')).toHaveValue('0.9');

  await page.click('#ghZWierszaZapisz');
  await expect(page.locator('#ghZWierszaStatus')).toHaveText(ZAPISANO);
  await page.evaluate(() => window.VildaDataImportExport.saveUserData({}));
  await page.waitForTimeout(1500);
  await page.click('#advAddMeasurementBtn');
  await page.waitForTimeout(300);
  await expect(page.locator('#ghZWierszaStatus')).toHaveText(ZAPISANO);
});

test('okno blokady mostka: wiersz ręczny znika od razu, wiersz punktu GH pojawia się po końcu okna; F5 zachowuje stan', async ({ page }) => {
  test.setTimeout(180_000);
  await zaloguj(page);
  await startGotowy(page);
  const dialog = await pomiaryWGabinecie(page);
  await dialog.getByRole('button', { name: 'Dodaj punkt GH', exact: true }).click();
  await page.fill('#ghZWierszaDawka', '0.9');
  // Okno 10 s, nie 2,5 s: pod obciążeniem (pełny zestaw, 4 workery) klik, zapis i odczyt wierszy
  // trwały dłużej niż 2,5 s, okno mijało przed asercją „wiersza GH jeszcze nie ma” i test padał,
  // choć moduł działał dobrze. Czekanie na wiersz po końcu okna — z zapasem.
  await page.evaluate(() => { window.__vildaSuppressGhAdvancedImportUntil = Date.now() + 10_000; });
  await dialog.getByRole('button', { name: 'Zapisz punkt leczenia', exact: true }).click();
  await expect(page.locator('#ghZWierszaStatus')).toHaveText(ZAPISANO);
  expect(await wiersze(page)).toEqual(['GH 8/0', 'GH 8/6']);
  await expect(page.locator('.gh-z-wiersza-btn')).toHaveCount(0);
  await expect.poll(() => wiersze(page), { timeout: 25_000 }).toEqual(['GH 8/0', 'GH 8/6', 'GH 9/0']);
  const lista = await modul(page);
  expect(lista).toHaveLength(3);

  await page.waitForTimeout(1500); // zapis sesji karty
  await page.reload({ waitUntil: 'load' });
  await startGotowy(page);
  await expect.poll(() => modul(page), { timeout: 10000 }).toEqual(lista);
  await expect.poll(() => wiersze(page), { timeout: 10000 }).toEqual(['GH 8/0', 'GH 8/6', 'GH 9/0']);
});

test('powłoka: punkt zapisany z wiersza na Start jest w tabeli monitora w DocPro', async ({ page }) => {
  test.setTimeout(180_000);
  await zaloguj(page, '/app.html#/start');
  const ramka = async (tytul) => {
    await page.waitForFunction((n) => {
      const f = [...document.querySelectorAll('iframe.app-pane')].find((x) => x.title === n);
      return Boolean(f && f.contentWindow && f.contentWindow.VildaPersistence);
    }, tytul, { timeout: 30000 });
    return (await page.$(`iframe.app-pane[title="${tytul}"]`)).contentFrame();
  };
  const start = await ramka('Start');
  await startGotowy(start);
  const dialog = await pomiaryWGabinecie(start);
  await dialog.getByRole('button', { name: 'Dodaj punkt GH', exact: true }).click();
  await start.fill('#ghZWierszaDawka', '0.9');
  await dialog.getByRole('button', { name: 'Zapisz punkt leczenia', exact: true }).click();
  await expect(start.locator('#ghZWierszaStatus')).toHaveText(ZAPISANO);
  const id = (await start.evaluate(() => window.VildaPersistence.readModuleJSON('GH_THERAPY_POINTS', []))).at(-1).id;

  await expect(dialog.getByRole('button', { name: 'Zobacz w DocPro', exact: true })).toHaveCount(3);
  const source = await start.locator('#advMeasurements .measure-row').evaluateAll((rows, pointId) =>
    rows.findIndex(row => row.dataset.ghId === String(pointId)), id);
  expect(source).toBeGreaterThanOrEqual(0);
  await (await przyciskPunktuGh(dialog, source)).click();
  await dialog.getByRole('button', { name: 'Przejdź do DocPro', exact: true }).click();
  await expect(page).toHaveURL(/#\/docpro$/);
  const docpro = await ramka('DocPro');
  await expect.poll(() => docpro.evaluate(() => Array.from(document.querySelectorAll('#ghTherapyTbody .edit-gh-pt-btn'))
    .map((b) => b.getAttribute('data-id'))), { timeout: 30000 }).toEqual([P1.id, P2.id, String(id)]);
});

// Prawdziwa ścieżka powłoki (uwaga recenzji do #590): panel otwarty na Start, w DocPro lekarz wczytuje innego pacjenta
// (zapisanego w sejfie), potem wraca na Start — panelu z pomiarem poprzedniego pacjenta już nie ma, a lista punktów GH
// nowego pacjenta nie ma punktu z panelu. (Zamyka go przeładowanie nieaktualnej ramki przez powłokę albo kontrola
// wspólnego znacznika w tym module — test sprawdza wynik widoczny dla lekarza.)
test('powłoka: wczytanie innego pacjenta w DocPro przy otwartym panelu na Start — po powrocie panelu nie ma', async ({ page }) => {
  test.setTimeout(180_000);
  await zaloguj(page, '/app.html#/start');
  const ramka = async (tytul) => {
    await page.waitForFunction((n) => {
      const f = [...document.querySelectorAll('iframe.app-pane')].find((x) => x.title === n);
      return Boolean(f && f.contentWindow && f.contentWindow.VildaPersistence && typeof f.contentWindow.applyLoadedData === 'function');
    }, tytul, { timeout: 30000 });
    return (await page.$(`iframe.app-pane[title="${tytul}"]`)).contentFrame();
  };
  let start = await ramka('Start');
  await startGotowy(start);
  const idB = await start.evaluate(async () => (await window.VildaVault.savePatient({
    name: 'Fikcyjny Drugi', user: { lastName: 'Fikcyjny', firstName: 'Drugi', sex: 'M', age: 11, ageMonths: 0, height: 140, weight: 33 },
  }, { dedup: false })).patientId);
  const dialog = await pomiaryWGabinecie(start);
  await dialog.getByRole('button', { name: 'Dodaj punkt GH', exact: true }).click();
  await start.fill('#ghZWierszaDawka', '0.9');
  await expect(start.locator('#ghZWierszaPanel')).toBeVisible();

  await page.evaluate(() => window.VildaShell.navigate('docpro'));
  const docpro = await ramka('DocPro');
  await docpro.evaluate(async (pid) => {
    const p = await window.VildaVault.getPatient(pid);
    const snap = p.snapshots[0];
    window.applyLoadedData(snap.payload);
    document.dispatchEvent(new CustomEvent('vilda:patient-loaded', {
      detail: { patientId: pid, savedAtISO: snap.savedAtISO || null, snapshotCount: p.snapshotCount || 1, source: 'pick' },
    }));
  }, idB);
  const wybor = docpro.locator('#vildaLcmNew');
  if (await wybor.isVisible({ timeout: 5000 }).catch(() => false)) await wybor.click();
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId')), { timeout: 15000 }).toBe(idB);

  await page.evaluate(() => window.VildaShell.navigate('start'));
  start = await ramka('Start');
  await expect.poll(() => start.evaluate(() => Boolean(document.getElementById('ghZWierszaPanel'))), { timeout: 20000 }).toBe(false);
  expect(await start.evaluate(() => (window.VildaPersistence.readModuleJSON('GH_THERAPY_POINTS', []) || []).length)).toBe(0);
});

test('VildaGhProgramyDane = programy karty leczenia (kolejność, etykiety) i preparaty programu w monitorze (DocPro)', async ({ page }) => {
  test.setTimeout(150_000);
  await zaloguj(page, '/docpro.html');
  await page.waitForFunction(() => typeof window.ghOpenRetroForm === 'function' && Boolean(window.vildaGhIgfPersistApi), null, { timeout: 60000 });
  await page.waitForTimeout(2500);
  const wynik = await page.evaluate(async () => {
    const wczytaj = (src) => new Promise((ok, zle) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = zle; document.head.appendChild(s); });
    if (!window.VildaGhProgramyDane) await wczytaj('vilda_gh_programy_dane.js');
    window.vildaGhIgfPersistApi.ensureMounted();
    window.ghOpenRetroForm();
    const prog = document.getElementById('therProg');
    const karta = Array.from(prog.options).map((o) => ({ kod: o.value, etykieta: o.textContent }));
    const monitor = {};
    const retro = document.getElementById('ghRetroProg');
    for (const o of Array.from(retro.options)) {
      retro.value = o.value;
      window.ghRetroProgramChanged();
      monitor[o.value] = Array.from(document.getElementById('ghRetroDrug').options).map((x) => x.value).filter(Boolean);
    }
    const dane = window.VildaGhProgramyDane.programy;
    return {
      karta, monitor,
      dane: dane.map((p) => ({ kod: p.kod, etykieta: p.etykieta })),
      danePreparaty: Object.fromEntries(dane.map((p) => [p.kod, p.preparaty.slice()])),
    };
  });
  expect(wynik.dane).toEqual(wynik.karta);
  expect(wynik.danePreparaty).toEqual(wynik.monitor);
});
