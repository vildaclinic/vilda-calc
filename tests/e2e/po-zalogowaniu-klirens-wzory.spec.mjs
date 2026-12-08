import { expect, test } from '../support/test-czas.mjs';
import { CLEAR_ACCOUNT_PASSWORD, loadPatient, openFictionalClearAccount, readyClearPage } from '../support/clear-current-state-fixture.mjs';
import { shellFrame } from '../support/centile-live-fixture.mjs';
import { navigateAsFictionalAccount } from '../support/unlock-fictional-account.mjs';

// Lista wzorów Klirensu po zimnym dokumencie (#1217) — PRAWDZIWE strony, dane FIKCYJNE.
//
// Od #1217 klucz sejfu żyje tylko w pamięci bieżącego dokumentu. Każda pełna nawigacja zaczyna nowy
// dokument ZABLOKOWANY i bez pacjenta. inline_kalkulator_klirens_02.js S() dobiera listę wzorów
// (#formulaPicker, window.ALL_FORMS_SORTED) do wieku z formularza przy starcie strony i przy wpisaniu
// wieku (zdarzenie input). W zablokowanym dokumencie wiek jest pusty, więc lista obejmuje wszystkie wzory.
// Wiek wpisuje dopiero odtworzenie po zalogowaniu, bez zdarzeń input. Na audyt wiek był w formularzu już
// przy starcie strony, więc lista od razu pomijała wzory niedozwolone dla wieku pacjenta.
//
// Ten plik przypina zachowanie z audyt po zimnym zalogowaniu: lista wzorów dla dziewczynki 9 l. 3 mies.
// jest taka jak na audyt (36 wzorów, bez CKD-EPI, CKD-EPI cr-cys, Cockcroft–Gault w obu wariantach
// i wzoru noworodkowego), a wybrany wzór dozwolony dla wieku zostaje wybrany. Ponowne przeliczenie
// listy niczego nie zapisuje i nie oznacza danych jako zmienionych.
//
// Lekarz loguje się po chwili, nie natychmiast: natychmiastowe logowanie programowe ukrywa część błędów
// kolejności zdarzeń, więc każdy scenariusz czeka kilka sekund na zablokowanym dokumencie.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' });
test.describe.configure({ timeout: 240_000 });

const ZABLOKOWANY_MS = 4000;
// Dziewczynka 9 l. 3 mies., 131 cm, 27 kg.
const PACJENTKA = {
  version: 1, name: 'Fikcyjna Ola Wzorowa',
  user: { firstName: 'Ola Wzorowa', lastName: 'Fikcyjna', sex: 'F', age: 9, ageMonths: 3, height: 131, weight: 27 },
};
// Lista wzorów na audyt (4850819b) dla tej pacjentki po pełnej nawigacji na Klirens — ta sama na samodzielnej
// stronie i w ramce powłoki (sondy porównawcze audyt/PR, #1217 runda 2).
const LISTA_AUDYT = [
  'ACR', 'AGs', 'AGu_spot', 'B_Cr', 'CaCr_spot', 'Ca_Cit', 'Ca_Cr', 'Ca_mgkg', 'CitCr_spot', 'Cit_mgkg',
  'FECl_spot', 'FEHCO3_spot', 'FEK_spot', 'FENa_spot', 'KM_Cr', 'KTV', 'K_frac', 'K_mmol_d', 'Mg_Ca', 'Mg_mgkg',
  'Na_mmol_d', 'OxCr_spot', 'Ox_mgkg', 'PCR', 'PO4_Cr', 'PO4_mgkg', 'Prot_mgkg', 'TMP_GFR', 'UA_mgkg',
  'ckid_u25', 'ckid_u25_cr_cys', 'ckid_u25_cys', 'cl24', 'pH24', 'pH_spot', 'sch_idms',
].sort();

async function zalozIWczytaj(owner, rekord) {
  const patientId = await owner.evaluate(async rec => (await window.VildaVault.savePatient(rec, { dedup: false })).patientId, rekord);
  await loadPatient(owner, patientId, 'restore');
  return patientId;
}

const pacjentKarty = scope => scope.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'));
const wiek = scope => scope.evaluate(() => ({ age: document.getElementById('age').value, ageMonths: document.getElementById('ageMonths').value }));

// Lista wzorów: opcje #formulaPicker, window.ALL_FORMS_SORTED, wzory z listy niedozwolone dla wieku
// z formularza (produkcyjne ClcrClinicalSafety.formulaEligibility) oraz wybrany wzór.
const lista = scope => scope.evaluate(() => {
  const picker = document.getElementById('formulaPicker');
  const opcje = [...picker.options].map(o => o.value).filter(Boolean);
  const safety = window.ClcrClinicalSafety, wiekPacjenta = safety.readAgeFromDocument(document);
  return {
    opcje: opcje.slice().sort(),
    wszystkie: window.ALL_FORMS_SORTED.map(f => f.id).sort(),
    niedozwolone: opcje.filter(id => !safety.formulaEligibility(id, wiekPacjenta).eligible),
    wybrany: picker.value,
    aktywny: window.ClcrUiWorkflow.state.activeFormulaId,
  };
});

// Pełna nawigacja, kilka sekund na zablokowanym dokumencie, potem logowanie tego samego fikcyjnego konta.
async function wejdzIZaloguj(page, sciezka, ramka) {
  await navigateAsFictionalAccount(page, CLEAR_ACCOUNT_PASSWORD, async () => {
    await page.goto(sciezka, { waitUntil: 'load' });
    await page.waitForTimeout(ZABLOKOWANY_MS);
    // Zablokowany dokument nie zna pacjenta.
    if (!ramka) expect(await pacjentKarty(page)).toBeNull();
  });
  if (!ramka) {
    await readyClearPage(page);
    return page;
  }
  const frame = await shellFrame(page, ramka);
  await frame.waitForFunction(() => window.VildaVault?.isUnlocked?.());
  await readyClearPage(frame);
  return frame;
}

async function bezZmian(scope, opis) {
  expect(await scope.evaluate(() => window.VildaSaveStatusIndicator.getState()), opis).toBe('saved');
  await expect(scope.locator('body'), opis).not.toContainText('Niezapisane zmiany');
}

test('Klirens po zimnym zalogowaniu pokazuje wzory dozwolone dla wieku pacjentki, jak na audyt', async ({ page, context }) => {
  page.on('dialog', dialog => dialog.accept());
  const { owner } = await openFictionalClearAccount(page, context, { pro: true });
  const patientId = await zalozIWczytaj(owner, PACJENTKA);

  await wejdzIZaloguj(page, '/kalkulator-klirens.html');
  await expect.poll(() => pacjentKarty(page)).toBe(patientId);
  await expect.poll(() => wiek(page), { timeout: 15_000 }).toEqual({ age: '9', ageMonths: '3' });
  const oczekiwana = { opcje: LISTA_AUDYT, wszystkie: LISTA_AUDYT, niedozwolone: [], wybrany: '', aktywny: '' };
  await expect.poll(() => lista(page), { timeout: 15_000 }).toEqual(oczekiwana);
  // Chwila na ewentualne późne wpisy po odtworzeniu: lista i stan zapisu się nie zmieniają.
  await page.waitForTimeout(2000);
  expect(await lista(page)).toEqual(oczekiwana);
  await bezZmian(page, 'po zalogowaniu');

  // Ponowne przeliczenie listy (publiczne window.refreshClcrFormulaOptions = S) daje ten sam wynik.
  await page.evaluate(() => { window.refreshClcrFormulaOptions(); window.refreshClcrFormulaOptions(); });
  expect(await lista(page)).toEqual(oczekiwana);
  await bezZmian(page, 'po ponownym przeliczeniu');
});

test('Wzór dozwolony dla wieku zostaje wybrany po pełnej nawigacji, a lista wzorów jest jak na audyt', async ({ page, context }) => {
  page.on('dialog', dialog => dialog.accept());
  const { owner } = await openFictionalClearAccount(page, context, { pro: true });
  const patientId = await zalozIWczytaj(owner, PACJENTKA);

  await wejdzIZaloguj(page, '/kalkulator-klirens.html');
  await expect.poll(() => wiek(page), { timeout: 15_000 }).toEqual({ age: '9', ageMonths: '3' });
  await page.evaluate(() => window.selectClcrFormula('ckid_u25'));
  await expect.poll(() => page.evaluate(() => window.VildaPersistence.readClcrSession()?.selectedFormula)).toBe('ckid_u25');

  await wejdzIZaloguj(page, '/kalkulator-klirens.html');
  await expect.poll(() => pacjentKarty(page)).toBe(patientId);
  await expect.poll(() => wiek(page), { timeout: 15_000 }).toEqual({ age: '9', ageMonths: '3' });
  const oczekiwana = { opcje: LISTA_AUDYT, wszystkie: LISTA_AUDYT, niedozwolone: [], wybrany: 'ckid_u25', aktywny: 'ckid_u25' };
  await expect.poll(() => lista(page), { timeout: 15_000 }).toEqual(oczekiwana);
  await page.waitForTimeout(2000);
  expect(await lista(page)).toEqual(oczekiwana);
  await bezZmian(page, 'po pełnej nawigacji z wybranym wzorem');
});

test('Ramka Klirensu w powłoce po zimnym zalogowaniu pokazuje wzory dozwolone dla wieku pacjentki, jak na audyt', async ({ page, context }) => {
  page.on('dialog', dialog => dialog.accept());
  const { owner } = await openFictionalClearAccount(page, context, { pro: true });
  const patientId = await zalozIWczytaj(owner, PACJENTKA);

  const klirens = await wejdzIZaloguj(page, '/app.html#/klirens', 'Kalkulator klirensu');
  await expect.poll(() => pacjentKarty(klirens)).toBe(patientId);
  await expect.poll(() => wiek(klirens), { timeout: 15_000 }).toEqual({ age: '9', ageMonths: '3' });
  const oczekiwana = { opcje: LISTA_AUDYT, wszystkie: LISTA_AUDYT, niedozwolone: [], wybrany: '', aktywny: '' };
  await expect.poll(() => lista(klirens), { timeout: 15_000 }).toEqual(oczekiwana);
  await page.waitForTimeout(2000);
  expect(await lista(klirens)).toEqual(oczekiwana);
  await bezZmian(klirens, 'ramka powłoki po zalogowaniu');
  await expect(page.locator('body')).not.toContainText('Niezapisane zmiany');
});
