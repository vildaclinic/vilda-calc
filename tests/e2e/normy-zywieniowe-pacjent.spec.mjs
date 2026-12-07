import { navigateAsFictionalAccount } from '../support/unlock-fictional-account.mjs';
import { expect, test } from '../support/test-czas.mjs';
import { FICTIONAL_VAULT_PASSWORD, createFictionalVault, fictionalPatient, loadPatient, readyForPatient, shellFrame } from '../support/centile-live-fixture.mjs';
import { showRestoredAnalysis } from '../support/gabinet-patient-fixture.mjs';
import { clickSave, fillMeasurement } from '../support/visit-identity-fixture.mjs';

// P-NORMY-PACJENT — ustawienia narzędzia „Normy żywieniowe” nie przechodzą na następnego pacjenta
// (2026-12-01). Wybór PAL, podsumowanie wyników i wariant żelaza 10–12 lat żyły tylko w stanie
// modułów (`window.nutritionNormsUiState`, wariant w `nutrition_micros.js`) i w DOM karty. Nie ma
// ich w rekordzie ani w kopii roboczej, więc F5 wracało do ustawień domyślnych, ale wczytanie
// innego pacjenta bez odświeżenia je zostawiało: energia pacjentki B liczyła się z PAL wybranego u A.
//
// Kontrakt: wczytanie rekordu i „Wyczyść” dają ustawienia świeżej strony (to samo co F5).
// Kontrola: ten sam pacjent zachowuje swój wybór przy dalszej pracy i zapisie wizyty.
// Zegar testów 17.06.2026: obie pacjentki mają 11–12 lat, więc widzą wybór wariantu żelaza.
// Dane wyłącznie FIKCYJNE.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' });
test.setTimeout(240_000);

const A = fictionalPatient({ firstName: 'Alicja', sex: 'F', age: 11, height: 146, weight: 38 });
const B = fictionalPatient({ firstName: 'Beata', sex: 'F', age: 12, height: 150, weight: 41, note: 'E2E-LIVE-B' });
const DOMYSLNE = { palSelector: 'inherit', bodyMode: 'actual', includeInSummary: false };
const WYBOR_A = { palSelector: '1.4', bodyMode: 'actual', includeInSummary: true };
const ZELAZO_A = 'pre_menarche';

async function przygotuj(page) {
  await page.route(url => url.hostname !== '127.0.0.1', route => route.abort());
  page.on('dialog', dialog => { dialog.accept().catch(() => {}); });
  const { frame, ids } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true }, { a: A, b: B });
  await loadPatient(frame, ids.a, 'restore');
  await readyForPatient(frame);
  return { frame, ids };
}

async function otworzNarzedzie(frame) {
  const toggle = frame.locator('#vhomeOtherToolsToggle');
  if (await toggle.getAttribute('aria-expanded') === 'false') await toggle.click();
  await frame.locator('[data-home-tool="nutrition"]').click();
  const dialog = frame.locator('#vhomeToolDialog');
  await expect(dialog).toBeVisible();
  const draft = dialog.frameLocator('iframe[data-home-tool-draft]');
  await expect(draft.locator('#nutritionNormsPalSelect')).toBeVisible();
  return { dialog, draft };
}

// Pole „Energia” w karcie norm: w oknie narzędzia albo w karcie dokumentu Start (`#nutritionNormsMount`).
const energia = (root, karta = '') => root.locator(`${karta} .nutrition-norms-box`.trim())
  .filter({ has: root.locator('strong', { hasText: /^Energia$/ }) }).first().locator('.nutrition-norms-value');

async function zakladka(draft, nazwa) {
  const tab = draft.locator(`#vhomeNutrition-${nazwa}`);
  await tab.click();
  await expect(tab).toHaveAttribute('aria-selected', 'true');
}

// To, co lekarz widzi w narzędziu: PAL, podsumowanie, energia i wariant żelaza.
async function odczytajNarzedzie(draft) {
  const pal = draft.locator('#nutritionNormsPalSelect');
  const wynik = {
    pal: await pal.inputValue(),
    palEtykieta: (await pal.locator('option:checked').textContent()).trim(),
    podsumowanie: await draft.locator('#nutritionNormsSummaryToggle').isChecked(),
    energia: (await energia(draft).textContent()).trim(),
  };
  await zakladka(draft, 'micros');
  await expect(draft.locator('#microsIronVariant')).toBeVisible();
  wynik.zelazo = await draft.locator('#microsIronVariant').inputValue();
  await zakladka(draft, 'macros');
  return wynik;
}

async function zamknij(dialog) {
  await dialog.getByRole('button', { name: 'Anuluj', exact: true }).click();
  await expect(dialog).toBeHidden();
}

async function pokazNarzedzie(frame) {
  const { dialog, draft } = await otworzNarzedzie(frame);
  const wynik = await odczytajNarzedzie(draft);
  await zamknij(dialog);
  return wynik;
}

// Pacjentka A: PAL 1,4, podsumowanie włączone i wariant żelaza, potem „Zastosuj dane”.
async function wybierzUstawieniaA(frame) {
  const { dialog, draft } = await otworzNarzedzie(frame);
  const domyslne = await odczytajNarzedzie(draft);
  expect(domyslne, 'warunek scenariusza: A zaczyna od ustawień domyślnych').toMatchObject({
    pal: 'inherit', podsumowanie: false, zelazo: '',
  });
  await draft.locator('#nutritionNormsPalSelect').selectOption('1.4');
  await draft.locator('label.nutrition-norms-switch').click();
  await expect(draft.locator('#nutritionNormsSummaryToggle')).toBeChecked();
  await zakladka(draft, 'micros');
  await draft.locator('#microsIronVariant').selectOption(ZELAZO_A);
  await zakladka(draft, 'macros');
  const wybrane = await odczytajNarzedzie(draft);
  expect(wybrane).toMatchObject({ pal: '1.4', podsumowanie: true, zelazo: ZELAZO_A });
  expect(wybrane.energia, 'warunek scenariusza: PAL 1,4 zmienia energię A').not.toBe(domyslne.energia);
  await dialog.getByRole('button', { name: 'Zastosuj dane', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect.poll(() => stanModulow(frame)).toEqual({ ui: WYBOR_A, zelazo: ZELAZO_A, kartaPal: '1.4', kartaPodsumowanie: true });
  return wybrane;
}

// Stan właścicieli i karty w dokumencie Start (poza oknem narzędzia).
const stanModulow = frame => frame.evaluate(() => ({
  ui: JSON.parse(JSON.stringify(window.VildaNutritionNorms.getUiState())),
  zelazo: document.getElementById('microsIronVariant')?.value ?? null,
  kartaPal: document.getElementById('nutritionNormsPalSelect')?.value ?? null,
  kartaPodsumowanie: document.getElementById('nutritionNormsSummaryToggle')?.checked ?? null,
}));

// Linie norm w „Podsumowaniu wyników” (karta podsumowania, tekst do skopiowania do dokumentacji).
const liniePodsumowania = frame => frame.evaluate(async () => {
  await window.VildaPatientReportLoader.ensure();
  return window.patientReportBuildNutritionSummaryLines();
});

test.describe('Normy żywieniowe: ustawienia należą do bieżącego pacjenta', () => {
  test('nowa wizyta innej pacjentki bez odświeżania: ustawienia i wynik jak na świeżej stronie', async ({ page }) => {
    const { frame, ids } = await przygotuj(page);
    await wybierzUstawieniaA(frame);

    await loadPatient(frame, ids.b, 'new');
    await readyForPatient(frame);
    const poWczytaniu = await stanModulow(frame);
    expect(poWczytaniu.ui, 'B zaraz po wczytaniu: domyślne ustawienia norm').toEqual(DOMYSLNE);
    expect(poWczytaniu.zelazo ?? '', 'B zaraz po wczytaniu: bez wariantu żelaza A').toBe('');

    await fillMeasurement(frame, { height: '150', weight: '41' });
    const bezOdswiezenia = await pokazNarzedzie(frame);
    // Dotąd (audyt cfcf45a9): PAL 1,4 i podsumowanie A, energia B z PAL 1,4, wariant żelaza A.
    expect(bezOdswiezenia).toMatchObject({
      pal: 'inherit', palEtykieta: expect.stringMatching(/^Jak w planie/), podsumowanie: false, zelazo: '',
    });
    expect(await liniePodsumowania(frame), '„Podsumowanie wyników” B bez norm włączonych u A').toEqual([]);

    // Świeża strona: F5 odtwarza tę samą wizytę B bez stanu modułów.
    await navigateAsFictionalAccount(page, FICTIONAL_VAULT_PASSWORD, () => page.reload({ waitUntil: 'load' }));
    const poF5 = await shellFrame(page);
    await readyForPatient(poF5);
    await showRestoredAnalysis(poF5);
    await expect(poF5.locator('#weight')).toHaveValue('41');
    expect(await pokazNarzedzie(poF5), 'B bez odświeżania = B po F5').toEqual(bezOdswiezenia);
    expect((await stanModulow(poF5)).ui).toEqual(DOMYSLNE);
  });

  test('„Wyczyść” wraca do ustawień domyślnych od razu, bez kontrolek poprzedniego pacjenta', async ({ page }) => {
    const { frame } = await przygotuj(page);
    await wybierzUstawieniaA(frame);
    // Synchronicznie, w tym samym zadaniu co „Wyczyść” — bez czekania na przeliczenie.
    const poWyczysc = await frame.evaluate(() => {
      window.clearAllData();
      return {
        ui: JSON.parse(JSON.stringify(window.VildaNutritionNorms.getUiState())),
        kontrolkiKarty: document.querySelectorAll('#nutritionNormsMount select, #nutritionNormsMount input').length,
        zelazo: document.getElementById('microsIronVariant')?.value ?? null,
        model: window.nutritionNormsLastModel ?? null,
      };
    });
    expect(poWyczysc).toEqual({ ui: DOMYSLNE, kontrolkiKarty: 0, zelazo: null, model: null });
  });

  test('kontrola: ta sama pacjentka zachowuje swój wybór przy dalszej pracy i zapisie wizyty', async ({ page }) => {
    const { frame, ids } = await przygotuj(page);
    const wybrane = await wybierzUstawieniaA(frame);

    await fillMeasurement(frame, { height: '146', weight: '40' });
    const przed = await frame.evaluate(id => window.VildaHomeEncounter.state(id), ids.a);
    expect(przed.mode, 'warunek scenariusza: otwarta wizyta A').toBe('edit');
    await clickSave(page);
    await expect.poll(() => frame.evaluate(id => {
      const stan = window.VildaHomeEncounter.state(id);
      return stan.busy ? null : stan.revision;
    }, ids.a), { message: 'sejf potwierdził zapis wizyty A', timeout: 30_000 }).toBe(przed.revision + 1);

    expect(await stanModulow(frame)).toEqual({ ui: WYBOR_A, zelazo: ZELAZO_A, kartaPal: '1.4', kartaPodsumowanie: true });
    const poZapisie = await pokazNarzedzie(frame);
    expect(poZapisie).toMatchObject({ pal: '1.4', podsumowanie: true, zelazo: ZELAZO_A });
    // Masa 40 kg: energia liczona od nowa z PAL 1,4, tak samo jak w karcie dokumentu Start.
    expect(poZapisie.energia).not.toBe(wybrane.energia);
    expect(poZapisie.energia).toBe((await energia(frame, '#nutritionNormsMount').textContent()).trim());
    const linie = await liniePodsumowania(frame);
    expect(linie, 'podsumowanie włączone u A: normy w „Podsumowaniu wyników”').toHaveLength(2);
    expect(linie[0]).toContain(poZapisie.energia);
  });
});
