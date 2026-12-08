import { expect, test } from '../support/test-czas.mjs';
import { FICTIONAL_VAULT_PASSWORD, createFictionalVault, fictionalPatient, useSavedFixturePlan } from '../support/centile-live-fixture.mjs';
import { openPatientOverview, openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { navigateAsFictionalAccount } from '../support/unlock-fictional-account.mjs';

// P-GH-DAWKA-DOMYSLNA (2026-12-01). Karta „Leczenie hormonem wzrostu / IGF-1” w DocPro, wstrzykiwacze dobowe.
// Reguły (decyzje właściciela):
// - dopóki lekarz nie wpisał dawki, propozycja to dawka programu na kg × BIEŻĄCA masa, zaokrąglona do kroku
//   wstrzykiwacza — także gdy masę wpisuje się cyfra po cyfrze przy otwartej karcie;
// - po F5 nietknięta propozycja dalej idzie za masą;
// - wyczyszczenie pola dawki podawanej cofa wpis lekarza (powrót do propozycji programu dla bieżącej masy);
// - wpisana dawka podawana zostaje po zmianie masy (P-GH-DAWKA-PODAWANA, 2026-10-05).
// Liczby: SNP 0,025 mg/kg/d; Omnitrope 10 mg krok 0,1 mg: 33 kg → 0,825 → 0,8 mg/d, 40 kg → 1,0 mg/d;
// Genotropin 12 mg krok 0,15 mg: 33 kg → 0,825 → 0,90 mg/d, 85 kg → 2,125 → 2,10 mg/d.
// Masa wpisywana z klawiatury (zdarzenia zaufane), program i preparat wybierane strzałkami jak przez lekarza.
// Dane wyłącznie FIKCYJNE; własne konto sejfu w efemerycznym profilu.
test.use({ serviceWorkers: 'block' });

const MODUL_GH = 'Leczenie hormonem wzrostu / IGF-1';
const ZNACZNIK = 'E2E-GH-DAWKA-DOMYSLNA';

const pacjent = (imie) => fictionalPatient({ firstName: imie, sex: 'M', age: 9, height: 135, weight: 33, note: ZNACZNIK });

const stan = (page) => page.evaluate(() => {
  const a = document.getElementById('therDailyDoseAbs');
  const c = window.ghTherapyCalc;
  return {
    masa: document.getElementById('weight').value,
    lek: document.getElementById('therDrug').value,
    podawana: a.value,
    kotwica: a.dataset.vildaDawka || '',
    mgNaDobe: c ? Number(c.perDayMg.toFixed(4)) : null,
  };
});

async function docProGotowe(page, id) {
  await page.waitForFunction((pid) => document.readyState === 'complete'
    && sessionStorage.getItem('vildaCurrentPatientId') === pid
    && !window.VildaPanelPacjent?.nieaktualny()
    && window.VildaDocproStatePersistence?.isReady()
    && window.VildaDataImportExport && !window.VildaDataImportExport.isMainSessionRestorePending()
    && !window.VildaPersistence.isAutosaveSuppressed() && !window.VildaPersistence.isClearInProgress()
    && !window.__vildaPersistRestoring, id, { timeout: 60_000 });
  await useSavedFixturePlan(page);
  const potwierdzam = page.locator('#professionalConfirmBtn');
  if (await potwierdzam.isVisible()) await potwierdzam.click();
}

// Fikcyjny pacjent: Baza pacjentów → Nowa wizyta (masa 33 kg) → DocPro.
async function docProZPacjentem(page, imie) {
  const { ids } = await createFictionalVault(page, { shell: false, waitForAccountReadyBeforeReload: true },
    { a: pacjent(imie + 'a'), b: pacjent(imie + 'b') });
  await openPatientOverview(page, ids.a);
  await openVisitAnalysis(page, 'new');
  await page.locator('#weight').fill('33');
  await page.locator('#height').fill('135');
  await page.locator('#height').blur();
  await page.waitForTimeout(300); // zapis sesji wizyty przed przejściem do DocPro
  // Nowy dokument startuje zablokowany: to samo fikcyjne konto loguje się ponownie (#1217).
  await navigateAsFictionalAccount(page, FICTIONAL_VAULT_PASSWORD, () => page.goto('/docpro.html', { waitUntil: 'load' }));
  await docProGotowe(page, ids.a);
  await expect(page.locator('#weight')).toHaveValue('33');
  return ids.a;
}

async function pokazKarte(page) {
  if (!await page.locator('#therProg').isVisible()) await page.getByRole('button', { name: MODUL_GH, exact: true }).click();
  await expect(page.locator('#therProg')).toBeVisible();
}

async function wybierz(page, sel, wartosc) {
  const lista = page.locator(sel);
  if (await lista.inputValue() === wartosc) return;
  const i = await lista.evaluate((n, v) => [...n.options].findIndex((o) => o.value === v), wartosc);
  expect(i).toBeGreaterThanOrEqual(0);
  await lista.focus();
  await lista.press('Home');
  for (let k = 0; k < i; k += 1) await lista.press('ArrowDown');
  await expect(lista).toHaveValue(wartosc);
}

// Lekarz zaznacza pole, wpisuje wartość cyfra po cyfrze i wychodzi z pola (Tab).
async function wpisz(page, sel, tekst) {
  await page.locator(sel).click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type(tekst, { delay: 60 });
  await page.keyboard.press('Tab');
}

async function wyczysc(page, sel) {
  await page.locator(sel).click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.press('Backspace');
  await page.keyboard.press('Tab');
}

// Każdy krok sprawdzany osobno (miękko): raport pokazuje wszystkie kroki niezgodne z regułą, nie tylko pierwszy.
const miekko = expect.configure({ soft: true });
const oczekuj = (page, krok, wzor) => miekko.poll(() => stan(page), { message: krok, timeout: 10_000 }).toMatchObject(wzor);

test('masa wpisana cyfra po cyfrze przy otwartej karcie daje propozycję programu dla tej masy', async ({ page }) => {
  test.setTimeout(120_000);
  await docProZPacjentem(page, 'Cyfry');
  await pokazKarte(page);
  await wybierz(page, '#therProg', 'SNP');
  await wybierz(page, '#therDrug', 'Omnitrope 10 mg');
  await oczekuj(page, 'Omnitrope 10 mg, 33 kg przed otwarciem karty', { masa: '33', podawana: '0.8', kotwica: 'kg', mgNaDobe: 0.8 });

  // „3”, potem „33”: ta sama propozycja co dla 33 kg od początku.
  await wpisz(page, '#weight', '33');
  await oczekuj(page, 'Omnitrope 10 mg, masa „33” cyfra po cyfrze', { masa: '33', podawana: '0.8', kotwica: 'kg', mgNaDobe: 0.8 });

  await wybierz(page, '#therDrug', 'Genotropin 12 mg');
  await oczekuj(page, 'Genotropin 12 mg wybrany przy 33 kg', { lek: 'Genotropin 12 mg', podawana: '0.90', kotwica: 'kg', mgNaDobe: 0.9 });
  await wpisz(page, '#weight', '85');
  await oczekuj(page, 'Genotropin 12 mg, masa „85” cyfra po cyfrze', { masa: '85', podawana: '2.10', kotwica: 'kg', mgNaDobe: 2.1 });
});

test('po F5 nietknięta propozycja dalej idzie za masą', async ({ page }) => {
  test.setTimeout(120_000);
  const id = await docProZPacjentem(page, 'Odswiez');
  await pokazKarte(page);
  await wybierz(page, '#therProg', 'SNP');
  await wybierz(page, '#therDrug', 'Omnitrope 10 mg');
  await oczekuj(page, 'propozycja przy 33 kg przed F5', { podawana: '0.8', kotwica: 'kg' });
  // Stan karty DocPro zapisuje się chwilę po zmianie; F5 dopiero po zapisie.
  await expect.poll(() => page.evaluate(() => window.VildaPersistence.readDocproUi()?.moduleStates?.ghTherapy?.drug ?? null),
    { timeout: 15_000 }).toBe('Omnitrope 10 mg');

  // Po F5 dokument startuje zablokowany: to samo fikcyjne konto loguje się ponownie (#1217).
  await navigateAsFictionalAccount(page, FICTIONAL_VAULT_PASSWORD, () => page.reload({ waitUntil: 'load' }));
  await docProGotowe(page, id);
  await pokazKarte(page);
  await oczekuj(page, 'po F5', { masa: '33', lek: 'Omnitrope 10 mg', podawana: '0.8', kotwica: 'kg' });

  await wpisz(page, '#weight', '40');
  await oczekuj(page, 'po F5 masa „40”', { masa: '40', podawana: '1.0', kotwica: 'kg', mgNaDobe: 1 });
});

test('wpisana dawka podawana zostaje po zmianie masy; wyczyszczenie pola wraca do propozycji programu', async ({ page }) => {
  test.setTimeout(120_000);
  await docProZPacjentem(page, 'Wpis');
  await pokazKarte(page);
  await wybierz(page, '#therProg', 'SNP');
  await wybierz(page, '#therDrug', 'Omnitrope 10 mg');
  await oczekuj(page, 'propozycja przy 33 kg', { podawana: '0.8', kotwica: 'kg' });

  await wpisz(page, '#therDailyDoseAbs', '1.2');
  await oczekuj(page, 'wpis 1,2 mg/d', { podawana: '1.2', kotwica: 'podawana', mgNaDobe: 1.2 });
  await wpisz(page, '#weight', '40');
  await oczekuj(page, 'wpis 1,2 mg/d, potem masa „40”', { masa: '40', podawana: '1.2', kotwica: 'podawana', mgNaDobe: 1.2 });

  await wyczysc(page, '#therDailyDoseAbs');
  await oczekuj(page, 'wyczyszczone pole dawki podawanej przy 40 kg', { masa: '40', podawana: '1.0', kotwica: 'kg', mgNaDobe: 1 });
  await wpisz(page, '#weight', '33');
  await oczekuj(page, 'po wyczyszczeniu masa „33”', { masa: '33', podawana: '0.8', kotwica: 'kg', mgNaDobe: 0.8 });
});
