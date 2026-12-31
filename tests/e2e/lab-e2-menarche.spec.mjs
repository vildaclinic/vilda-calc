import { expect, test } from '../support/test-czas.mjs';
import { otworzBadania, pasekHistorii, sekcjaBadan } from '../support/lab-historia-dane.mjs';
import { kartaPakietu, tekst, utworzPakiet } from '../support/lab-pakiet-dane.mjs';
import {
  CIAZA,
  FAZY,
  NAGLOWEK_NIELETNIA,
  R1,
  R1_ZMIEN,
  R2_BRAK,
  WARIANTY_NIELETNIA,
  daneGoscia,
  otworzGoscia,
  otworzPanel,
  otworzPrzelicznik,
  r2Ponizej,
  stan,
  wczytajOsobe,
  wybierzBadanie,
  wybierzEstradiol,
  wykresHormonow,
  zapisaneDane
} from '../support/lab-e2-menarche.mjs';

// P-E2-MENARCHE (decyzje właściciela 2026-11-19): estradiol u dziewczynki poniżej 18 lat — zakresy dorosłej kobiety
// dopiero po 5 latach od menarche; wcześniej (albo bez wpisanego wieku menarche) zakres jak dotąd, a zwykłe fazy cyklu
// są niedostępne. „Postmenopauza” nie jest proponowana poniżej 18 lat w żadnym badaniu. Tytuł każdego testu:
// wejście → oczekiwany wynik. Prawdziwy, fikcyjny sejf; wiek menarche w kształcie payload.puberty.menarcheAgeYears
// (tests/support/lab-e2-menarche.mjs); zegar stron 17.06.2026. Dane wyłącznie FIKCYJNE.
test.use({ serviceWorkers: 'block' });

const A = { imie: 'Anna', lata: 15, th: 5, menarche: 10 };
const C = { imie: 'Celina', lata: 13, th: 4, menarche: 12 };
const D = { imie: 'Dorota', lata: 16, th: 5, menarche: null };
const NIEZNANA_NIELETNIA = ['(nieznana)', ...FAZY, ...CIAZA];
const NIEZNANA_NIELETNIA_BEZ_FAZ = ['(nieznana)', ...FAZY.map((faza) => faza + ' [wyłączona]'), ...CIAZA];

async function start(page, osoba, wartosc, opcje) {
  await otworzPrzelicznik(page);
  const patientId = await wczytajOsobe(page, osoba, opcje);
  await wybierzEstradiol(page, wartosc);
  await otworzPanel(page);
  return patientId;
}

test('B: 15 lat, Th V, menarche 10,0, faza lutealna, E2 450 pmol/L → zakres dorosłej 200–770 pmol/L, „w zakresie normy”, wiersz o menarche bez wskazówki', async ({ page }) => {
  await start(page, A, 450);
  await page.locator('#labOverrideCycle').selectOption('luteal');
  expect(await stan(page)).toMatchObject({
    opis: 'Kobieta · 15 lat · wiek dziecięcy/młodzieńczy · Th V · faza lutealna · nadpisanie lokalne', wiersz: R1,
    faza: 'luteal', nota: null, reset: true, status: '✓ w zakresie normy', zakres: 'zakres: 200–770 pmol/L', warianty: [],
  });
  // Pozostałe fazy: te same wiersze co u dorosłej; powrót do „nieznana” przywraca trzy warianty.
  for (const [faza, zakres] of [['follicular', 'zakres: 70–290 pmol/L'], ['ovulation', 'zakres: 380–1460 pmol/L']]) {
    await page.locator('#labOverrideCycle').selectOption(faza);
    await expect(page.locator('#labResultSourceLine')).toContainText(zakres.replace('zakres: ', ''));
  }
  await page.locator('#labOverrideCycle').selectOption('');
  expect(await stan(page)).toMatchObject({ wiersz: R1_ZMIEN, warianty: WARIANTY_NIELETNIA, status: '' });
});

test('G: pacjentka D + wpis „11,0” w polu „Wiek menarche [lata]” → trzy warianty jak u dorosłej, opis „… · menarche 11,0 · nadpisanie lokalne”; wpis nie trafia do żadnych zapisanych danych', async ({ page }) => {
  const patientId = await start(page, D, 250);
  // Przed porównaniem całych magazynów pasek musi już wskazywać tę samą pacjentkę co przelicznik.
  await expect(page.locator('#vildaPatientValue')).toHaveText('Fikcyjna Dorota');
  await expect.poll(() => page.evaluate(() => JSON.parse(sessionStorage.getItem('vildaChromeUiSnapV1'))?.hasPatient)).toBe(true);
  const przed = await zapisaneDane(page, patientId);
  const pole = page.locator('#labOverrideMenarcheAge');
  await pole.fill('11,0');
  expect(await stan(page)).toMatchObject({
    opis: 'Kobieta · 16 lat · wiek dziecięcy/młodzieńczy · Th V · menarche 11,0 · nadpisanie lokalne', wiersz: R1_ZMIEN,
    opcje: NIEZNANA_NIELETNIA, wpis: '11,0', bledny: false, nota: null, reset: true,
    status: '', naglowek: NAGLOWEK_NIELETNIA, warianty: WARIANTY_NIELETNIA,
  });
  // Kropka zamiast przecinka daje to samo; wartość z danych nie jest potrzebna.
  await pole.fill('11.0');
  await expect(page.locator('#labPatientText')).toContainText('menarche 11,0 · nadpisanie lokalne');
  await page.locator('#labOverrideCycle').selectOption('luteal');
  expect(await stan(page)).toMatchObject({
    opis: 'Kobieta · 16 lat · wiek dziecięcy/młodzieńczy · Th V · menarche 11,0 · faza lutealna · nadpisanie lokalne', wiersz: R1,
    status: '✓ w zakresie normy', zakres: 'zakres: 200–770 pmol/L',
  });
  // Wpis 12,5 (3,5 roku od menarche): poniżej progu — zakres jak dotąd, nota z liczbą lat, wybrana faza wraca do „nieznana”.
  await pole.fill('12,5');
  await pole.blur();
  expect(await stan(page)).toMatchObject({
    opis: 'Kobieta · 16 lat · wiek dziecięcy/młodzieńczy · Th V · menarche 12,5 · nadpisanie lokalne', wiersz: null,
    opcje: NIEZNANA_NIELETNIA_BEZ_FAZ, faza: '', nota: r2Ponizej('3,5'), zakres: 'zakres: 0–290 pmol/L',
  });
  // Wpis lokalny żyje tylko w tym sprawdzeniu: rekord sejfu, dane wspólne, sesja formularza i magazyny bez zmian.
  await pole.fill('11,0');
  await pole.blur();
  await expect(page.locator('#labClinicalHint')).toContainText('Od menarche: 5,0 lat');
  expect(await zapisaneDane(page, patientId)).toBe(przed);
  const zapisane = JSON.parse(przed);
  expect(zapisane.wersje).toHaveLength(1);
  expect([zapisane.wersje[0].puberty, zapisane.sesja.puberty, zapisane.wspolne.puberty]).toEqual([undefined, undefined, undefined]);
  expect(przed).not.toMatch(/menarcheAge|menarche_age/);
});

test('granica: menarche 10,0 — 14 lat 11 mies. → zakres jak dotąd i nota „(4,9)”; 15 lat 0 mies. → obsługa jak u dorosłej', async ({ page }) => {
  await otworzPrzelicznik(page);
  await wczytajOsobe(page, { imie: 'Bogna', lata: 14, miesiace: 11, th: 5, menarche: 10 });
  await wybierzEstradiol(page, 250);
  await otworzPanel(page);
  expect(await stan(page)).toMatchObject({
    opis: 'Kobieta · 14.9 lat · wiek dziecięcy/młodzieńczy · Th V', wiersz: null, opcje: NIEZNANA_NIELETNIA_BEZ_FAZ,
    placeholder: '(z danych: 10,0)', nota: r2Ponizej('4,9'), status: '✓ w zakresie normy', zakres: 'zakres: 0–290 pmol/L',
  });
  await wczytajOsobe(page, { imie: 'Bogna', lata: 15, miesiace: 0, th: 5, menarche: 10 });
  await wybierzEstradiol(page, 250);
  expect(await stan(page)).toMatchObject({
    opis: 'Kobieta · 15 lat · wiek dziecięcy/młodzieńczy · Th V', wiersz: R1_ZMIEN, opcje: NIEZNANA_NIELETNIA,
    nota: null, status: '', warianty: WARIANTY_NIELETNIA,
  });
  // 17 lat 11 mies. po progu i 18 lat: wybrana faza daje ten sam zakres — bez skoku w dniu 18. urodzin.
  for (const [osoba, opis] of [[{ imie: 'Hanna', lata: 17, miesiace: 11, th: 5, menarche: 12 }, 'Kobieta · 17.9 lat'], [{ imie: 'Hanna', lata: 18, miesiace: 0, th: 5, menarche: 12 }, 'Kobieta · 18 lat']]) {
    await wczytajOsobe(page, osoba);
    await wybierzEstradiol(page, 250);
    await page.locator('#labOverrideCycle').selectOption('luteal');
    await expect(page.locator('#labPatientText')).toContainText(opis);
    expect(await stan(page), opis).toMatchObject({ status: '✓ w zakresie normy', zakres: 'zakres: 200–770 pmol/L' });
  }
});

test('czyszczenie: „Resetuj do danych pacjenta”, zmiana pacjentki, płeć „Mężczyzna” i „Wyczyść wszystkie pola” → lokalny wiek menarche znika', async ({ page }) => {
  await start(page, D, 250);
  const pole = page.locator('#labOverrideMenarcheAge');
  const wpisz = async () => {
    await pole.fill('11');
    await expect(page.locator('#labPatientText')).toContainText('menarche 11,0 · nadpisanie lokalne');
  };
  const bezWpisu = async (osoba = 'Kobieta · 16 lat · wiek dziecięcy/młodzieńczy · Th V') => {
    await expect(pole).toHaveValue('');
    expect(await stan(page)).toMatchObject({ opis: osoba, wiersz: null, nota: R2_BRAK, zakres: 'zakres: 0–290 pmol/L', reset: false });
  };
  // 1. „Resetuj do danych pacjenta”.
  await wpisz();
  await page.locator('#labOverrideReset').click();
  await bezWpisu();
  // 2. Płeć „Mężczyzna”: pole i selektor fazy znikają, wpis jest czyszczony; powrót do „(z danych)” go nie wskrzesza.
  await wpisz();
  await page.locator('#labOverrideSex').selectOption('M');
  await expect(page.locator('#labOverrideMenarcheWrap')).toBeHidden();
  await expect(page.locator('#labOverrideCycleWrap')).toBeHidden();
  await expect(pole).toHaveValue('');
  await page.locator('#labOverrideSex').selectOption('');
  await bezWpisu();
  // 3. Zmiana pacjentki: wpis nie przechodzi na inną osobę.
  await wpisz();
  await wczytajOsobe(page, C);
  await wybierzEstradiol(page, 150);
  await expect(pole).toHaveValue('');
  expect(await stan(page)).toMatchObject({ opis: 'Kobieta · 13 lat · wiek dziecięcy/młodzieńczy · Th IV', placeholder: '(z danych: 12,0)', nota: r2Ponizej('1,0') });
  // 4. „Wyczyść wszystkie pola”.
  await wczytajOsobe(page, D);
  await wybierzEstradiol(page, 250);
  await wpisz();
  await page.locator('#labClearBtn').click();
  await expect(pole).toHaveValue('');
  await expect(page.locator('#labSubstance')).toHaveValue('');
  await wybierzEstradiol(page, 250);
  await bezWpisu();
});

test('klik w wynik zaraz po polu liczbowym panelu („Wiek [lata]”, „Wiek [mies.]”, „Wiek menarche [lata]”; bez wpisu i po wpisie) → pierwszy klik kopiuje wartość: „Skopiowano: 0,45 nmol/L”', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.setViewportSize({ width: 1280, height: 3000 });
  await start(page, A, 450);
  const wszystkie = page.locator('#labShowAllToggle');
  if (await wszystkie.isVisible()) await wszystkie.click();
  const komorka = page.locator('#labResultsBody td.lab-value').first();
  await expect(komorka).toBeVisible();
  const powiadomienie = page.locator('#labToast');
  // Prawdziwy klik myszą w miejscu komórki: naciśnięcie zabiera fokus polu (blur), puszczenie musi trafić w tę samą komórkę.
  const kliknij = async (opis) => {
    await page.evaluate(() => { document.getElementById('labToast').textContent = ''; });
    const b = await komorka.boundingBox();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await page.mouse.down();
    await page.mouse.up();
    await expect(powiadomienie, opis).toHaveText('Skopiowano: 0,45 nmol/L');
  };
  await kliknij('klik bez wcześniejszego fokusu w panelu');
  for (const pole of ['#labOverrideAge', '#labOverrideAgeMonths', '#labOverrideMenarcheAge']) {
    await page.locator(pole).focus();
    await expect(page.locator(pole)).toBeFocused();
    await kliknij(`fokus w ${pole}, bez wpisu`);
  }
  // Po wpisie: wynik przelicza się w trakcie wpisywania, a wyjście z pola (klik w wynik) już go nie rysuje ponownie.
  for (const [pole, wpis] of [['#labOverrideAgeMonths', '3'], ['#labOverrideMenarcheAge', '10,2'], ['#labOverrideAge', '15']]) {
    await page.locator(pole).focus();
    await page.keyboard.type(wpis);
    await kliknij(`wpis „${wpis}” w ${pole}`);
  }
  await expect(page.locator('#labPatientText')).toHaveText('Kobieta · 15.3 lat · wiek dziecięcy/młodzieńczy · Th V · menarche 10,2 · nadpisanie lokalne');
});

test('zmiana płci w danych tej samej osoby (K → M → K, bez sejfu): lokalny wiek menarche i wybrana faza porzuconego kontekstu nie wracają → pole puste, zakres jak bez wpisu', async ({ page }) => {
  await otworzGoscia(page);
  await daneGoscia(page, { lata: 16 });
  await wybierzEstradiol(page, 250);
  await otworzPanel(page);
  const pole = page.locator('#labOverrideMenarcheAge');
  expect(await stan(page)).toMatchObject({ opis: 'Kobieta · 16 lat · wiek dziecięcy/młodzieńczy', pole: true, nota: R2_BRAK, zakres: 'zakres: 0–290 pmol/L' });
  await pole.fill('11');
  await pole.blur();
  await page.locator('#labOverrideCycle').selectOption('luteal');
  expect(await stan(page)).toMatchObject({ opis: 'Kobieta · 16 lat · wiek dziecięcy/młodzieńczy · menarche 11,0 · faza lutealna · nadpisanie lokalne', zakres: 'zakres: 200–770 pmol/L' });
  // Płeć poprawiona w danych na „M” (ta sama osoba): pole i selektor fazy znikają.
  await daneGoscia(page, { lata: 16, plec: 'M' });
  await expect(page.locator('#labPatientText')).toContainText('Mężczyzna · 16 lat · wiek dziecięcy/młodzieńczy');
  await expect(page.locator('#labOverrideMenarcheWrap')).toBeHidden();
  await expect(page.locator('#labOverrideCycleWrap')).toBeHidden();
  await expect(pole).toHaveValue('');
  await expect(page.locator('#labOverrideCycle')).toHaveValue('');
  // Płeć wraca na „K”: nic z porzuconego kontekstu nie ożywa.
  await daneGoscia(page, { lata: 16 });
  await expect(page.locator('#labPatientText')).toHaveText('Kobieta · 16 lat · wiek dziecięcy/młodzieńczy');
  await expect(pole).toHaveValue('');
  expect(await stan(page)).toMatchObject({ faza: '', wpis: '', pole: true, nota: R2_BRAK, reset: false, opcje: NIEZNANA_NIELETNIA_BEZ_FAZ, zakres: 'zakres: 0–290 pmol/L' });
});

test('inhibina B i LH (własny formularz, selektor fazy schowany): postmenopauza wybrana u 40-latki w prolaktynie, potem dane tej samej osoby zmieniają się na 12 lat → schowany wybór skasowany; inhibina B 40 ng/L na karcie „Hormony w ciągu życia” jak u świeżo otwartej 12-latki', async ({ page }) => {
  await otworzGoscia(page);
  const gotowa = () => page.waitForFunction(() => window.VildaPersistence && window.LabUnitConverter && window.VildaHormoneLifespanRuntime);
  const wybor = () => page.locator('#labOverrideCycle').inputValue();
  // Ta sama osoba (tryb bez sejfu): 40 lat i postmenopauza wybrana w prolaktynie, potem badanie z własnym formularzem.
  const poZmianieDanych = async (badanie, szukaj, wartosc) => {
    await page.reload({ waitUntil: 'load' });
    await gotowa();
    await daneGoscia(page, { lata: 40 });
    await wybierzBadanie(page, 'prolactin', 'Prolaktyna', 300);
    await otworzPanel(page);
    await page.locator('#labOverrideCycle').selectOption('postmenopause');
    await expect(page.locator('#labPatientText')).toHaveText('Kobieta · 40 lat · postmenopauza · nadpisanie lokalne');
    await wybierzBadanie(page, badanie, szukaj);
    // U dorosłej wybór zostaje (selektor jest schowany, ale karta z niego korzysta).
    expect(await wybor()).toBe('postmenopause');
    await daneGoscia(page, { lata: 12 });
    await page.locator('#labValue').fill(String(wartosc));
    await expect.poll(() => wykresHormonow(page)).toContain('12 lat');
  };
  await poZmianieDanych('inhibin_b', 'Inhibina B', 40);
  await expect.poll(() => wykresHormonow(page)).toContain('40 ng/L');
  const poWyborze = await wykresHormonow(page);
  expect(await wybor()).toBe('');
  expect(poWyborze).toContain('40 ng/L Mediana ≈43 ng/L');
  expect(poWyborze).not.toContain('Brak odrębnego odniesienia dla ciąży lub okresu po menopauzie');
  // Świeżo otwarta 12-latka, bez wcześniejszych 40 lat i bez żadnego wyboru: ta sama karta.
  await page.reload({ waitUntil: 'load' });
  await gotowa();
  await daneGoscia(page, { lata: 12 });
  await wybierzBadanie(page, 'inhibin_b', 'Inhibina B', 40);
  await expect.poll(() => wykresHormonow(page)).toContain('40 ng/L');
  expect(await wykresHormonow(page)).toBe(poWyborze);
  // LH: ten sam schowany wybór jest kasowany. (Karty LH nie porównujemy: zapamiętuje etap życia z pierwszego rysowania.)
  await poZmianieDanych('lh', 'LH', 5);
  expect(await wybor()).toBe('');
  // Powrót do badania z widocznym selektorem: 12-latka nie ma ani wyboru, ani opcji „Postmenopauza”.
  await wybierzBadanie(page, 'prolactin', 'Prolaktyna', 300);
  expect(await stan(page)).toMatchObject({ opis: 'Kobieta · 12 lat · wiek dziecięcy/młodzieńczy', faza: '', opcje: ['(domyślnie)', ...FAZY, ...CIAZA], reset: false });
});

test('F: pakiet Estradiol + TSH, pacjentka A (15 lat, menarche 10,0), E2 450 pmol/L → karta bez oceny, dwie noty i łącze do pojedynczego badania; wiersz „Pokwitanie” nie wymienia Estradiolu', async ({ page }) => {
  await otworzPrzelicznik(page);
  await wczytajOsobe(page, A);
  await page.locator('#labModePackage').click();
  await utworzPakiet(page, 'Kontrola (fikcyjna)', ['estradiol', 'tsh']);
  await expect(page.locator('#labPkgPatient')).toContainText('Kobieta · 15 lat');
  await page.locator('#labPkgValue-estradiol').fill('450');
  await page.locator('#labPkgValue-tsh').fill('2,1');
  const karta = kartaPakietu(page).locator('.lab-pkg-card[data-analyte="estradiol"]');
  await expect(karta.locator('.lab-range-status')).toHaveText('bez oceny względem zakresu');
  expect(await karta.locator('.lab-pkg-card-note').evaluateAll((noty) => noty.map((n) => n.textContent.replace(/\u00a0/g, ' ')))).toEqual([
    'Ocena wymaga kontekstu badania (np. fazy cyklu) — wybierzesz go w pojedynczym badaniu.', R1,
  ]);
  expect(await tekst(karta)).toBe('Estradiol 450 pmol/L bez oceny względem zakresu Ocena wymaga kontekstu badania (np. fazy cyklu) — wybierzesz go w pojedynczym badaniu. '
    + R1 + ' Oceń Estradiol w pojedynczym badaniu →');
  await expect(karta.locator('.lab-pkg-bar')).toHaveCount(0);
  await expect(karta.locator('.lab-pkg-card-norm')).toHaveCount(0);
  // Stadium nie dobiera już normy żadnego badania tego pakietu: wiersz „Pokwitanie” jest schowany.
  await expect(page.locator('#labPkgPuberty')).toBeHidden();
  expect(await tekst(kartaPakietu(page).locator('.lab-pkg-card[data-analyte="tsh"]'))).toBe('TSH 2,1 mIU/L w zakresie normy Norma · Młodzież 11–19 lat: 0,5–4,3 mIU/L');
  // Łącze prowadzi do pojedynczego badania z estradiolem i tym samym wierszem o menarche.
  await karta.getByRole('button', { name: 'Oceń Estradiol w pojedynczym badaniu →' }).click();
  await expect(page.locator('#labFormPane')).toBeVisible();
  await expect(page.locator('#labSubstance')).toHaveValue('Estradiol (E2)');
  await expect(page.locator('#labClinicalHint')).toHaveText(R1_ZMIEN.replace('(≥ 5)', '(≥ 5)'));
});

test('przypięcie: 15 lat, menarche 10,0, faza lutealna, E2 450 pmol/L → zapis z użytym zakresem dorosłej; historia czyta go z zapisu, a dawny zapis pediatryczny „powyżej 0–290” zostaje bez zmian', async ({ page }) => {
  const patientId = await start(page, A, 450);
  // Dawny wpis tej pacjentki sprzed reguły: zakres pediatryczny Tanner V i kategoria „powyżej” zapisane z wynikiem.
  await page.evaluate(async (pid) => {
    const converter = window.LabUnitConverter, e2 = converter.find('estradiol');
    const row = e2.reference_ranges_si.find((entry) => entry.id === 'e2_F_tanner5');
    const range = { id: row.id, low: row.low, high: row.high, context_pl: row.context_pl, source_ids: row.source_ids.slice(), no_interpretation: false, matched: true, is_default: false };
    const patient = { sex: 'F', age: 15, life_stage: 'pediatric', tanner: 5 };
    const dawny = window.VildaLabRangeSnapshot.create({
      analyte: 'estradiol', range, when: row.when, patient,
      evaluation: { ok: true, substanceId: 'estradiol', value: 450, unit: 'pmol/L', siValue: 450, siUnit: 'pmol/L', low: row.low, high: row.high,
        context_pl: row.context_pl, status: 'above' },
      factorToSi: 1, measurement: { raw: '450', sourceUnit: 'pmol/L' },
      sources: row.source_ids.map((id) => ({ id, label: converter.findSource(id).label_short, citation: converter.findSource(id).full_cite, url: converter.findSource(id).url })),
      versions: { engine: 'LabUnitConverter 2.0.3', data: 'LabUnitsData 2.0.2' }, capturedAtISO: '2026-05-20T10:00:00.000Z',
    });
    if (dawny.status !== 'recorded') throw new Error('Nie udało się zbudować dawnego zapisu: ' + JSON.stringify(dawny.reasonCodes));
    await window.VildaVault.savePatientNote({ patientId: pid, title: 'Fikcyjny estradiol', body: '', category: 'wynik-badania', clinicalDateISO: '2026-05-20',
      labResult: { test: 'Estradiol (E2)', testKey: 'estradiol', value: '450 pmol/L', valueNum: 450, unit: 'pmol/L', range: dawny } });
  }, patientId);
  await page.locator('#labOverrideCycle').selectOption('luteal');
  await expect(page.locator('#labResultStatus')).toContainText('w zakresie normy');
  await page.locator('#labPinResultBtn').click();
  expect(await tekst(page.locator('#labPinRange'))).toBe('Zapisze się z wynikiem: w zakresie 200–770 pmol/L Kobiety, faza lutealna · dobrano dla: dziewczynka, 15 l, Tanner V (ustawione w przeliczniku) · Tietz 2018');
  await page.locator('#labPinDate').fill('2026-06-17');
  await page.locator('#labPinSave').click();
  await expect(page.locator('#labPinOverlay')).toHaveCount(0);
  const zapisy = () => page.evaluate(async (pid) => (await window.VildaVault.listPatientNotesForPatient(pid))
    .filter((n) => n.labResult && n.labResult.testKey === 'estradiol').sort((a, b) => a.clinicalDateISO.localeCompare(b.clinicalDateISO))
    .map((n) => ({ data: n.clinicalDateISO, range: n.labResult.range })), patientId);
  const [dawny, nowy] = await zapisy();
  expect(nowy).toMatchObject({ data: '2026-06-17', range: { status: 'recorded', classification: 'within', analyte: 'estradiol',
    context: { sex: 'F', ageYears: 15, lifeStage: 'pediatric', tanner: 5, cyclePhase: 'luteal', localOverride: true },
    range: { id: 'e2_female_luteal', low: 200, high: 770, context: 'Kobiety, faza lutealna', when: { sex: 'F', life_stage: 'adult', cycle_phase: 'luteal' } },
    versions: { engine: 'LabUnitConverter 2.0.4' } } });
  // Format zapisu bez zmian: te same pola kontekstu co w dawnym wpisie (podstawa „lata od menarche” nie jest zapisywana).
  expect(Object.keys(nowy.range.context)).toEqual(Object.keys(dawny.range.context));
  expect(dawny).toMatchObject({ data: '2026-05-20', range: { status: 'recorded', classification: 'above', range: { id: 'e2_F_tanner5', low: 0, high: 290 } } });
  // Pasek poprzednich wyników w przeliczniku czyta zapis: dawny wpis nadal ze strzałką, nowy bez.
  await expect(pasekHistorii(page).locator('button.lab-strip-chip[data-note-id] .lab-strip-chip-v')).toHaveText(['450↑', '450']);
  // Zakładka „Badania”: oba wpisy czytane z zapisu — nowy w zakresie dorosłej, dawny nadal „↑” względem 0–290 (bez ponownej oceny).
  await otworzBadania(page, patientId);
  const wiersze = sekcjaBadan(page).locator('.vilda-lab-hist-result-row[data-series="estradiol"]');
  await expect(wiersze).toHaveCount(2);
  expect(await wiersze.evaluateAll((rows) => rows.map((r) => r.innerText.replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim())))
    .toEqual(['Estradiol 450 pmol/L 200–770 pmol/L ›', 'Estradiol 450 pmol/L ↑ 0–290 pmol/L ›']);
  await wiersze.first().click();
  const szczegoly = page.locator('.vilda-lab-hist-result-details');
  await szczegoly.locator('.vilda-lab-hist-result-sources > summary').click();
  expect(await tekst(szczegoly.locator('.vilda-lab-hist-status.is-range .vilda-lab-hist-status-text'))).toBe('w zapisanym zakresie · 200–770 pmol/L');
  await expect(szczegoly.locator('.vilda-lab-hist-status.is-range .vilda-lab-hist-status-context'))
    .toHaveText('Kobiety, faza lutealna · dziewczynka, 15 l, Tanner V (ustawione w przeliczniku) · Tietz 2018');
  // Odczyt historii niczego nie przelicza ani nie przepisuje w zapisanych wpisach.
  expect(await zapisy()).toEqual([dawny, nowy]);
});
