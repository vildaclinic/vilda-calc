import { expect, test } from '../support/test-czas.mjs';
import { createFictionalVault, fictionalPatient, useSavedFixturePlan } from '../support/centile-live-fixture.mjs';
import { openPatientOverview, openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';

// P-GH-INCRELEX-MASA (2026-12-01). Karta „Leczenie hormonem wzrostu / IGF-1” w DocPro, program IGF-1, Increlex 40 mg:
// dawka na podanie 2× na dobę, krok 0,1 mg, nie więcej niż 0,12 mg/kg na podanie — po zaokrągleniu w dół do kroku
// (P-GH-INCRELEX-PODANIE). Reguła: wpis lekarza (mg na podanie albo mg/kg na podanie × masa przy wpisie) ustala dawkę
// podawaną; zmiana masy jej nie zmienia, ale limit 0,12 mg/kg na podanie obowiązuje przy każdej masie i liczy się od
// wpisu lekarza — nie od pola, do którego karta sama wpisuje wynik limitu. Zapis stanu karty niesie wpis lekarza,
// a odtworzenie po F5 przywraca go jako wpis.
// Liczby: limit 0,12 mg/kg × 33 kg = 3,96 → 3,9 mg; × 40 kg = 4,8 mg; × 45 kg = 5,4 mg; × 13 kg = 1,56 → 1,5 mg;
// × 4 kg (pierwsza cyfra masy „40” albo „45”) = 0,48 → 0,4 mg. Wpis 2,6 mg mieści się w limicie przy 33, 40 i 45 kg.
//
// ZMIERZONE przed zmianą (`audyt` 1f84b28f), te same kroki w przeglądarce:
// - 33 kg, wpis 2,6 mg na podanie, potem masa „40” cyfra po cyfrze: 0,4 mg na podanie (0,8 mg/d, 0,010 mg/kg na podanie)
//   zamiast 2,6 mg — przy „4” limit 0,48 → 0,4 mg trafiał do pola dawki, a przy „40” limit liczył się już z tego pola;
//   potem masa „13”: 0,1 mg na podanie (0,2 mg/d), bez komunikatu „Zaokrąglono w dół”; potem „33”: 0,1 mg na podanie;
// - wpis 0,08 mg/kg na podanie przy 33 kg (2,6 mg), potem masa „40”: 0,4 mg na podanie;
// - wpis 2,6 mg przy 33 kg, masa „40”: 0,4 mg; po F5 przy 40 kg: 0,4 mg; po F5 masa „45”: 0,4 mg; masa „13”, F5,
//   masa „33”: 0,1 mg na podanie.
// Częściowe wersje poprawki (mutanty): bez wpisu lekarza — M1, M2 i M3 czerwone; bez zapisu wpisu w stanie karty — M3
// czerwony (po F5 przy 13 kg zapis niósł 1,5 mg: brak komunikatu, a przy „33” 1,5 mg); bez odtworzenia wpisu — M3 czerwony
// (po F5 masa „45” daje 0,4 mg); bez wpisu w komunikacie — M1 i M3 czerwone (po zmianie masy i po F5 przy 13 kg
// komunikat „Najbliższy krok to 2,6 mg” zamiast „Wpisano 2,6 mg”).
// Masa i dawki wpisywane z klawiatury (zdarzenia zaufane), program wybierany strzałkami jak przez lekarza.
// Dane wyłącznie FIKCYJNE; własne konto sejfu w efemerycznym profilu.
test.use({ serviceWorkers: 'block' });

const MODUL_GH = 'Leczenie hormonem wzrostu / IGF-1';
const ZNACZNIK = 'E2E-GH-INCRELEX-MASA';

const pacjent = (imie) => fictionalPatient({ firstName: imie, sex: 'M', age: 9, height: 135, weight: 33, note: ZNACZNIK });

const stan = (page) => page.evaluate(() => {
  const a = document.getElementById('therDailyDoseAbs');
  const nota = document.getElementById('therPenNote');
  const widac = Boolean(nota && !nota.hidden && nota.style.display !== 'none' && nota.textContent.trim());
  const c = window.ghTherapyCalc;
  return {
    masa: document.getElementById('weight').value,
    lek: document.getElementById('therDrug').value,
    podawana: a.value,
    naKgPodanie: document.getElementById('therDoseKgPod').value,
    kotwica: a.dataset.vildaDawka || '',
    mgNaDobe: c ? Number(c.perDayMg.toFixed(4)) : null,
    // Komunikat wstrzykiwacza: tytuł | treść (np. „Zaokrąglono w dół | …”).
    komunikat: widac
      ? ['strong', 'span'].map((sel) => document.querySelector(`#therPenNote [role="status"] > ${sel}`))
        .map((x) => (x ? x.textContent.replace(/\s+/g, ' ').trim() : '')).join(' | ')
      : '',
  };
});

async function docProGotowe(page, id) {
  // Od P-PRO-HISTORY (#1362) DocPro odtwarza sesję dopiero przy potwierdzonym planie i na ten czas wstrzymuje zapis
  // stanu kart. Plan ustawiamy przed czekaniem, żeby wpis testu nie trafił w to okno (jak gh-kalkulator-zmiana-pacjenta).
  await useSavedFixturePlan(page);
  await page.waitForFunction((pid) => document.readyState === 'complete'
    && sessionStorage.getItem('vildaCurrentPatientId') === pid
    && !window.VildaPanelPacjent?.nieaktualny()
    && window.VildaDocproStatePersistence?.isReady()
    && window.VildaDataImportExport && !window.VildaDataImportExport.isMainSessionRestorePending()
    && !window.VildaPersistence.isAutosaveSuppressed() && !window.VildaPersistence.isClearInProgress()
    && !window.__vildaPersistRestoring, id, { timeout: 60_000 });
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
  await page.goto('/docpro.html', { waitUntil: 'load' });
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

// Program IGF-1 (Increlex 40 mg to jedyny preparat programu) — strzałkami, jak lekarz.
async function kartaIncrelex(page) {
  await pokazKarte(page);
  await wybierz(page, '#therProg', 'IGF-1');
  await wybierz(page, '#therDrug', 'Increlex 40 mg');
}

// F5 dopiero po zapisie: masa w sesji wizyty i stan karty DocPro taki, jaki karta oddaje teraz (captureState).
async function poZapisie(page, masa) {
  await expect.poll(() => page.evaluate(() => {
    const opis = (s) => (s ? [s.program, s.drug, s.dailyDose, s.dailyDoseAbs].join(' · ') : null);
    return {
      masa: window.VildaPersistence.readMainSession()?.user?.weight ?? null,
      zapisanyJakTeraz: opis(window.VildaPersistence.readDocproUi()?.moduleStates?.ghTherapy)
        === opis(window.vildaGhIgfPersistApi.captureState()),
    };
  }), { message: `zapis przed F5 przy ${masa} kg`, timeout: 15_000 }).toEqual({ masa, zapisanyJakTeraz: true });
}

async function odswiez(page, id) {
  await page.reload({ waitUntil: 'load' });
  await docProGotowe(page, id);
  await pokazKarte(page);
}

// Każdy krok sprawdzany osobno (miękko): raport pokazuje wszystkie kroki niezgodne z regułą, nie tylko pierwszy.
const miekko = expect.configure({ soft: true });
const oczekuj = (page, krok, wzor) => miekko.poll(() => stan(page), { message: krok, timeout: 10_000 }).toMatchObject(wzor);

// Limit przy 13 kg: wpis 2,6 mg to 0,2 mg/kg na podanie — w dół do 1,5 mg, z komunikatem.
const LIMIT_13_KG = expect.stringMatching(
  /^Zaokrąglono w dół \| Wpisano 2,6 mg, czyli 0,2 mg\/kg na podanie — więcej niż największa dawka 0,12 mg\/kg na podanie .*Dawka na podanie: 1,5 mg \(0,115 mg\/kg na podanie\)\.$/);

test('M1: wpis 2,6 mg na podanie przy 33 kg zostaje po wpisaniu masy „40” cyfra po cyfrze; przy 13 kg limit 1,5 mg, przy 33 kg znów 2,6 mg', async ({ page }) => {
  test.setTimeout(120_000);
  await docProZPacjentem(page, 'Cyfry');
  await kartaIncrelex(page);
  // Propozycja programu: 0,04 mg/kg na podanie × 33 kg = 1,32 → 1,3 mg.
  await oczekuj(page, 'Increlex 40 mg, 33 kg — propozycja programu', {
    masa: '33', lek: 'Increlex 40 mg', podawana: '1.3', kotwica: 'kg', mgNaDobe: 2.6,
  });

  await wpisz(page, '#therDailyDoseAbs', '2.6');
  await oczekuj(page, 'wpis 2,6 mg na podanie przy 33 kg', {
    podawana: '2.6', kotwica: 'podawana', naKgPodanie: '0.079', mgNaDobe: 5.2, komunikat: '',
  });

  // „4” (limit 0,48 → 0,4 mg), potem „40” (limit 4,8 mg): wpis lekarza 2,6 mg wraca.
  await wpisz(page, '#weight', '40');
  await oczekuj(page, 'wpis 2,6 mg, potem masa „40” cyfra po cyfrze', {
    masa: '40', podawana: '2.6', kotwica: 'podawana', naKgPodanie: '0.065', mgNaDobe: 5.2, komunikat: '',
  });

  await wpisz(page, '#weight', '13');
  await oczekuj(page, 'masa „13” — limit 0,12 mg/kg × 13 kg = 1,56 → 1,5 mg', {
    masa: '13', podawana: '1.5', kotwica: 'podawana', naKgPodanie: '0.115', mgNaDobe: 3, komunikat: LIMIT_13_KG,
  });

  await wpisz(page, '#weight', '33');
  await oczekuj(page, 'masa „33” — znów wpis lekarza 2,6 mg', {
    masa: '33', podawana: '2.6', kotwica: 'podawana', naKgPodanie: '0.079', mgNaDobe: 5.2, komunikat: '',
  });
});

test('M2: wpis 0,08 mg/kg na podanie przy 33 kg (2,6 mg) zostaje po wpisaniu masy „40”', async ({ page }) => {
  test.setTimeout(120_000);
  await docProZPacjentem(page, 'NaKg');
  await kartaIncrelex(page);
  await oczekuj(page, 'Increlex 40 mg, 33 kg — propozycja programu', { masa: '33', podawana: '1.3', kotwica: 'kg' });

  // 0,08 × 33 = 2,64 → krok 0,1 mg = 2,6 mg (0,079 mg/kg na podanie).
  await wpisz(page, '#therDoseKgPod', '0.08');
  await oczekuj(page, 'wpis 0,08 mg/kg na podanie przy 33 kg', {
    podawana: '2.6', kotwica: 'podawana', naKgPodanie: '0.079', mgNaDobe: 5.2,
  });

  await wpisz(page, '#weight', '40');
  await oczekuj(page, 'wpis 0,08 mg/kg na podanie, potem masa „40” cyfra po cyfrze', {
    masa: '40', podawana: '2.6', kotwica: 'podawana', naKgPodanie: '0.065', mgNaDobe: 5.2, komunikat: '',
  });
});

test('M3: wpis 2,6 mg na podanie przeżywa F5 — przy 40 kg i przy 13 kg (limit 1,5 mg); po F5 masa „45” i „33” daje 2,6 mg', async ({ page }) => {
  test.setTimeout(180_000);
  const id = await docProZPacjentem(page, 'Odswiez');
  await kartaIncrelex(page);
  await wpisz(page, '#therDailyDoseAbs', '2.6');
  await oczekuj(page, 'wpis 2,6 mg na podanie przy 33 kg', { podawana: '2.6', kotwica: 'podawana', mgNaDobe: 5.2 });
  await wpisz(page, '#weight', '40');
  await oczekuj(page, 'masa „40” przed F5', { masa: '40', podawana: '2.6', kotwica: 'podawana', mgNaDobe: 5.2 });

  await poZapisie(page, 40);
  await odswiez(page, id);
  await oczekuj(page, 'po F5 przy 40 kg', {
    masa: '40', lek: 'Increlex 40 mg', podawana: '2.6', kotwica: 'podawana', naKgPodanie: '0.065', mgNaDobe: 5.2,
  });

  // „4” (limit 0,4 mg), potem „45” (limit 5,4 mg): odtworzony wpis 2,6 mg wraca.
  await wpisz(page, '#weight', '45');
  await oczekuj(page, 'po F5 masa „45” cyfra po cyfrze', {
    masa: '45', podawana: '2.6', kotwica: 'podawana', naKgPodanie: '0.058', mgNaDobe: 5.2, komunikat: '',
  });

  // F5 przy masie, przy której obowiązuje limit: zapis niesie wpis lekarza (2,6 mg), nie wynik limitu (1,5 mg).
  await wpisz(page, '#weight', '13');
  await oczekuj(page, 'masa „13” przed F5 — limit 1,5 mg', {
    masa: '13', podawana: '1.5', kotwica: 'podawana', mgNaDobe: 3, komunikat: LIMIT_13_KG,
  });
  await poZapisie(page, 13);
  await odswiez(page, id);
  await oczekuj(page, 'po F5 przy 13 kg — limit 1,5 mg', {
    masa: '13', lek: 'Increlex 40 mg', podawana: '1.5', kotwica: 'podawana', mgNaDobe: 3, komunikat: LIMIT_13_KG,
  });
  await wpisz(page, '#weight', '33');
  await oczekuj(page, 'po F5 przy 13 kg masa „33” — wpis lekarza 2,6 mg', {
    masa: '33', podawana: '2.6', kotwica: 'podawana', naKgPodanie: '0.079', mgNaDobe: 5.2, komunikat: '',
  });
});
