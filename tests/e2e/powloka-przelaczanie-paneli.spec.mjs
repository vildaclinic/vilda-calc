import { expect, test } from '../support/test-czas.mjs';
import { odrzucZgodeAnalityki } from '../support/atrapa-synchronizacji.mjs';
import { createFictionalVault, fictionalPatient, readyForPatient, shellFrame, useSavedFixturePlan } from '../support/centile-live-fixture.mjs';
import { openPatientOverview, openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';

// P-POWLOKA-PANELE (zgłoszenie właściciela 2026-09-28): po wczytaniu pacjenta na Start i przejściu na
// DocPro w powłoce app.html formularz główny DocPro był pusty albo tylko częściowo wypełniony (raz tylko
// data urodzenia, wiek i płeć, raz sześć pól bez daty), więc „Podsumowanie wyników” liczyło się z niepełnych
// danych; „często” pojawiała się też karta „Porównanie z poprzednim pomiarem”.
//
// Zmierzone przed poprawką (haki na prawdziwej powłoce): panel Start zapisywał sesję główną dopiero ~3,9 s po
// „Odtwórz zapis” (pierwszy zapis robiło lustro formularza timerem 3200 ms), a przełączenie paneli nie
// wywołuje pagehide. Panel DocPro utworzony 2,5 s po odtworzeniu zostawał PUSTY przez całe 7 s obserwacji;
// utworzony 8 s później wypełniał się w całości. Panel otwarty wcześniej dostawał tylko lustro formularza
// (nazwisko, wiek, masa, wzrost, płeć) — bez daty urodzenia i bez lastLoadedData.
//
// Po poprawce: sesja główna jest zapisywana z force na końcu applyLoadedData / restoreLoadedState, powłoka
// przed przełączeniem wymusza zapis panelu źródłowego, a panel docelowy (o ile sesja zmieniła się od jego
// ostatniego odtworzenia) odtwarza wspólny stan i sesję główną ponownie. Dane wyłącznie FIKCYJNE.
test.use({ serviceWorkers: 'block' });

const HASLO = 'E2e#PowlokaPanele!26';
const PUNKT_GH = { id: 'gh-e2e-panele', ageYears: 13, ageMonths: 1, height: 139.9, weight: 45, type: 'gh' };

// Zegar e2e jest zamrożony przez test-czas, więc datę urodzenia (14 lat i 1 mies. przed „dziś" strony)
// liczymy w przeglądarce, a nie w Node.
const dataUr = (fr) => fr.evaluate(() => {
  const d = new Date();
  const u = new Date(d.getFullYear() - 14, d.getMonth() - 1, 5);
  const z = (n) => String(n).padStart(2, '0');
  return `${z(u.getDate())}-${z(u.getMonth() + 1)}-${u.getFullYear()}`;
});

async function ramka(page, tytul) {
  await page.waitForFunction((n) => {
    const f = [...document.querySelectorAll('iframe.app-pane')].find((x) => x.title === n);
    return Boolean(f && f.contentWindow && f.contentWindow.VildaVault);
  }, tytul, { timeout: 30000 });
  const uchwyt = await page.$(`iframe.app-pane[title="${tytul}"]`);
  return uchwyt.contentFrame();
}

const gotowa = (fr) => fr.waitForFunction(() => window.VildaVault.isUnlocked()
  && typeof window.saveUserData === 'function' && Boolean(window.VildaDobAge) && typeof window.applyLoadedData === 'function'
  && !document.documentElement.classList.contains('vilda-auth-locked'));

const stan = (fr) => fr.evaluate(() => {
  const g = (id) => { const e = document.getElementById(id); return e ? String(e.value) : null; };
  const sc = document.getElementById('currentSummaryContent');
  const txt = sc ? (sc.textContent || '').replace(/\s+/g, ' ').trim() : '';
  const pc = document.getElementById('prevSummaryCard'); const pw = document.getElementById('prevSummaryWrap');
  const vis = (el) => !!el && getComputedStyle(el).display !== 'none';
  return {
    dob: g('dobInput'), age: g('age'), ageM: g('ageMonths'), sex: g('sex'), h: g('height'), w: g('weight'), name: g('name'),
    podsumowanieBMI: /BMI/.test(txt), baza: Boolean(window.lastLoadedData), porownanie: vis(pc) || vis(pw),
  };
});

const wpisz = (fr, pola) => fr.evaluate((p) => {
  Object.keys(p).forEach((id) => {
    const el = document.getElementById(id);
    if (!el) throw new Error('brak pola ' + id);
    el.value = p[id];
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  });
}, pola);

async function otworzPowloke(page) {
  await page.addInitScript(() => {
    try {
      window.localStorage.setItem('vilda-terms-accepted-v1', JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() }));
    } catch (_) { /* brak storage — pomiń */ }
  });
  await page.goto('/app.html', { waitUntil: 'load' });
  let start = await ramka(page, 'Start');
  await start.evaluate(async (pw) => window.VildaVault.createUser(pw, { label: 'e2e', iterations: 10000 }), HASLO);
  await page.reload({ waitUntil: 'load' });
  start = await ramka(page, 'Start');
  await gotowa(start);
  await page.waitForTimeout(1500);
  await odrzucZgodeAnalityki(page);
  return start;
}

// Dziewczynka 14 lat z datą urodzenia, dwie wizyty (149,2 cm / 51,4 kg ostatnia), wiersz ręczny i punkt GH.
async function pacjentkaWSejfie(page, start) {
  await wpisz(start, { lastName: 'Probna', firstName: 'Alicja', dobInput: await dataUr(start), sex: 'F', height: '148.5', weight: '50.5' });
  // Konto Free: od #1363 tempo i kafel SDS tempa na Karcie pacjenta liczą się wyłącznie z formularza
  // wzrastania Free (growthBasic), więc wiersz ręczny wpisujemy tam, a nie w wymuszony formularz PRO.
  await start.waitForFunction(() => window.VildaGrowthMode?.free() && typeof window.addBasicGrowthMeasurementRow === 'function');
  await start.evaluate(() => {
    const f = document.getElementById('growthCalculationsForm');
    if (f && getComputedStyle(f).display === 'none') document.getElementById('toggleGrowthCalculations').click();
    if (!document.querySelector('#basicGrowthMeasurements .measure-row')) window.addBasicGrowthMeasurementRow();
  });
  await start.waitForSelector('#basicGrowthMeasurements .measure-row', { state: 'attached', timeout: 10000 });
  await start.evaluate(() => {
    const w = document.querySelector('#basicGrowthMeasurements .measure-row');
    const set = (sel, v) => { const e = w.querySelector(sel); if (e) { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); } };
    set('.bg-age-years', '11'); set('.bg-age-months', '0'); set('.bg-height', '123.9'); set('.bg-weight', '35');
  });
  await start.evaluate((p) => {
    window.VildaPersistence.writeModuleJSON('GH_THERAPY_POINTS', [p], { force: true });
    window.ghTherapyPoints = [p];
  }, PUNKT_GH);
  await start.evaluate(() => window.importTherapyPointsToAdvancedGrowth());
  await page.waitForTimeout(1200);
  expect(await start.evaluate(async () => Boolean(await window.saveUserData()))).toBe(true);
  await expect.poll(() => start.evaluate(async () => (await window.VildaVault.listPatients()).length)).toBe(1);
  await page.waitForTimeout(1000);
  await wpisz(start, { height: '149.2', weight: '51.4' });
  await page.waitForTimeout(600);
  expect(await start.evaluate(async () => Boolean(await window.saveUserData()))).toBe(true);
  await page.waitForTimeout(1200);
  await start.evaluate(() => window.clearAllData());
  await page.waitForTimeout(800);
  return (await start.evaluate(async () => (await window.VildaVault.listPatients()).map((p) => p.patientId)))[0];
}

// Wczytanie z Karty pacjenta jak u lekarza: „Wczytaj tego pacjenta” → wybór w modalu.
async function wczytajZKarty(page, start, pid, wybor) {
  // Powrót do Start może przeładować ramkę; karta wymaga zakończonego odblokowania sejfu.
  await gotowa(start);
  await start.evaluate((id) => window.VildaAuthUI.showPatientCard(id, (r) => { if (r) window.applyLoadedData(r); }, null), pid);
  await start.waitForSelector('.vhv-tile', { state: 'visible' });
  await expect.poll(() => start.evaluate(() => window.VildaSaveStatusIndicator.getCurrentDecision().ready)).toBe(true);
  await start.getByRole('button', { name: 'Wczytaj tego pacjenta' }).click();
  await start.waitForSelector('#vildaLoadChoiceModal', { state: 'visible', timeout: 8000 });
  await start.click(wybor === 'nowy' ? '#vildaLcmNew' : '#vildaLcmRestore');
  await start.waitForSelector('#vildaLoadChoiceModal', { state: 'detached', timeout: 8000 }).catch(() => {});
}

// P-POWLOKA-WYSCIG: odczyt pacjenta z sejfu (VildaVault.getPatient: IndexedDB + odszyfrowanie) na Start trwa
// dłużej niż wybór w modalu — tak jak na obciążonym runnerze CI. Opóźnienie ustawiamy po otwarciu Karty pacjenta,
// więc dotyczy odczytu uruchamianego przez „Wczytaj tego pacjenta” (karta porównania, vilda_summary_cards.js).
const opoznijOdczytPacjenta = (fr, ms) => fr.evaluate((d) => {
  const V = window.VildaVault; const org = V.getPatient;
  V.getPatient = function () { const a = arguments, s = this; return new Promise((r) => { setTimeout(r, d); }).then(() => org.apply(s, a)); };
}, ms);

async function wczytajZKartyWolnyOdczyt(page, start, pid, wybor, ms) {
  await gotowa(start);
  await start.evaluate((id) => window.VildaAuthUI.showPatientCard(id, (r) => { if (r) window.applyLoadedData(r); }, null), pid);
  await start.waitForSelector('.vhv-tile', { state: 'visible' });
  await opoznijOdczytPacjenta(start, ms);
  await expect.poll(() => start.evaluate(() => window.VildaSaveStatusIndicator.getCurrentDecision().ready)).toBe(true);
  await start.getByRole('button', { name: 'Wczytaj tego pacjenta' }).click();
  await start.waitForSelector('#vildaLoadChoiceModal', { state: 'visible', timeout: 8000 });
  await start.click(wybor === 'nowy' ? '#vildaLcmNew' : '#vildaLcmRestore');
  await start.waitForSelector('#vildaLoadChoiceModal', { state: 'detached', timeout: 8000 }).catch(() => {});
}

// Oczekiwany stan DocPro = stan Start po wczytaniu (data, wiek z daty, płeć, ostatnia wizyta, nazwisko).
const pelny = async (start) => { const s = await stan(start); return { dob: s.dob, age: s.age, ageM: s.ageM, sex: 'F', h: '149.2', w: '51.4', name: 'Probna Alicja' }; };

test('„Odtwórz zapis” i natychmiastowe przejście na DocPro (panel tworzony dopiero teraz): formularz i podsumowanie w komplecie', async ({ page }) => {
  test.setTimeout(180_000);
  const start = await otworzPowloke(page);
  const pid = await pacjentkaWSejfie(page, start);
  await wczytajZKarty(page, start, pid, 'odtworz');
  await expect.poll(() => stan(start).then((s) => s.h)).toBe('149.2');
  const PELNY = await pelny(start);
  expect(PELNY.dob, 'Start ma datę z kartoteki').toMatch(/^\d{2}-\d{2}-\d{4}$/);

  // Zgłoszony przebieg: lekarz przechodzi na DocPro od razu. Przed poprawką panel zostawał pusty.
  await page.evaluate(() => window.VildaShell.navigate('docpro'));
  const docpro = await ramka(page, 'DocPro');
  await expect.poll(() => stan(docpro), { timeout: 8000, message: 'DocPro: pełny formularz i podsumowanie' })
    .toMatchObject({ dob: PELNY.dob, age: PELNY.age, ageM: PELNY.ageM, sex: 'F', h: PELNY.h, w: PELNY.w, name: PELNY.name, podsumowanieBMI: true, baza: true, porownanie: false });
  // Start nic nie traci
  expect(await stan(start)).toMatchObject({ dob: PELNY.dob, h: PELNY.h, w: PELNY.w, name: PELNY.name, porownanie: false });
});

test('DocPro otwarty wcześniej: po „Odtwórz zapis” na Start i szybkim przełączeniu dostaje datę urodzenia i lastLoadedData, nie tylko lustro', async ({ page }) => {
  test.setTimeout(180_000);
  const start = await otworzPowloke(page);
  const pid = await pacjentkaWSejfie(page, start);

  await page.evaluate(() => window.VildaShell.navigate('docpro'));
  const docpro = await ramka(page, 'DocPro');
  await gotowa(docpro);
  await page.waitForTimeout(1500);
  await page.evaluate(() => window.VildaShell.navigate('start'));
  await page.waitForTimeout(500);
  expect((await stan(docpro)).dob, 'przed wczytaniem DocPro jest pusty').toBe('');

  await wczytajZKarty(page, start, pid, 'odtworz');
  await expect.poll(() => stan(start).then((s) => s.h)).toBe('149.2');
  const PELNY = await pelny(start);
  await page.evaluate(() => window.VildaShell.navigate('docpro'));
  await expect.poll(() => stan(docpro), { timeout: 8000, message: 'DocPro w tle: komplet, z datą i bazą' })
    .toMatchObject({ dob: PELNY.dob, age: PELNY.age, ageM: PELNY.ageM, sex: 'F', h: PELNY.h, w: PELNY.w, name: PELNY.name, podsumowanieBMI: true, baza: true });
});

// Przebieg z czerwonego CI (E2E odłamek 2/3): DocPro otwarty wcześniej, a przełączenie dopiero po chwili — gdy
// lustro formularza i pingi wspólnego stanu już przeszły. Panel miał komplet pól, ale „Podsumowanie wyników” bez BMI:
// karta była renderowana przed przeliczeniem głównego formularza (requestAnimationFrame, w ukrytym panelu może czekać
// na widoczność) i nic jej potem nie odświeżało. Po poprawce panel docelowy odświeża kartę po przełączeniu.
test('DocPro otwarty wcześniej, przełączenie po chwili (po rozgłoszeniu lustra): podsumowanie z BMI, nie tylko komplet pól', async ({ page }) => {
  test.setTimeout(180_000);
  const start = await otworzPowloke(page);
  const pid = await pacjentkaWSejfie(page, start);

  await page.evaluate(() => window.VildaShell.navigate('docpro'));
  const docpro = await ramka(page, 'DocPro');
  await gotowa(docpro);
  await page.waitForTimeout(1500);
  await page.evaluate(() => window.VildaShell.navigate('start'));
  await page.waitForTimeout(500);

  await wczytajZKarty(page, start, pid, 'odtworz');
  await expect.poll(() => stan(start).then((s) => s.h)).toBe('149.2');
  const PELNY = await pelny(start);
  await page.waitForTimeout(3500); // lustro formularza (180/1000/2600 ms) i pingi wspólnego stanu już przeszły
  await page.evaluate(() => window.VildaShell.navigate('docpro'));
  await expect.poll(() => stan(docpro), { timeout: 8000, message: 'DocPro po zwłoce: komplet pól i podsumowanie z BMI' })
    .toMatchObject({ dob: PELNY.dob, age: PELNY.age, ageM: PELNY.ageM, sex: 'F', h: PELNY.h, w: PELNY.w, name: PELNY.name, podsumowanieBMI: true, baza: true, porownanie: false });
});

test('„Nowy pomiar” i przejście na DocPro: ten sam stan co na Start — dane pacjentki bez masy i wzrostu, karta porównania na obu panelach', async ({ page }) => {
  test.setTimeout(180_000);
  const start = await otworzPowloke(page);
  const pid = await pacjentkaWSejfie(page, start);
  await wczytajZKarty(page, start, pid, 'nowy');
  await expect.poll(() => stan(start).then((s) => s.dob)).toMatch(/^\d{2}-\d{2}-\d{4}$/);
  const naStart = await stan(start);
  expect(naStart, 'Start po „Nowy pomiar": tożsamość i data, pola nowej wizyty puste, porównanie z poprzednią wizytą widoczne')
    .toMatchObject({ sex: 'F', h: '', w: '', name: 'Probna Alicja', porownanie: true });
  expect(naStart.age, 'wiek z daty urodzenia').toMatch(/^\d+$/);

  await page.evaluate(() => window.VildaShell.navigate('docpro'));
  const docpro = await ramka(page, 'DocPro');
  await expect.poll(() => stan(docpro), { timeout: 8000, message: 'DocPro pokazuje to samo co Start' })
    .toMatchObject({ dob: naStart.dob, age: naStart.age, ageM: naStart.ageM, sex: 'F', h: '', w: '', name: 'Probna Alicja', baza: true, porownanie: true });
});

// P-POWLOKA-WYSCIG (czerwone CI odłamka 2/3 na wielu PR-ach: :147 i :172 z „podsumowanieBMI: false”, w :172 też
// „porownanie: true”). Zmierzone: odczyt pacjenta dla karty porównania (Y w vilda_summary_cards.js) kończył się po
// „Odtwórz zapis” i ustawiał z powrotem wspólny klucz vildaPrevSummaryPid, który odtworzenie właśnie usunęło. Po
// przełączeniu DocPro odświeżał monitor GH, widział klucz, pokazywał kartę porównania i czyścił podsumowanie. Na
// odblokowanej maszynie wyścig zdarzał się rzadko; opóźnienie odczytu o 3 s odtwarza go za każdym razem.
test('„Odtwórz zapis” przy wolnym odczycie z sejfu: spóźniony wynik nie przywraca karty porównania na żadnym panelu', async ({ page }) => {
  test.setTimeout(180_000);
  const start = await otworzPowloke(page);
  const pid = await pacjentkaWSejfie(page, start);

  await page.evaluate(() => window.VildaShell.navigate('docpro'));
  const docpro = await ramka(page, 'DocPro');
  await gotowa(docpro);
  await page.waitForTimeout(1500);
  await page.evaluate(() => window.VildaShell.navigate('start'));
  await page.waitForTimeout(500);

  await wczytajZKartyWolnyOdczyt(page, start, pid, 'odtworz', 3000);
  await expect.poll(() => stan(start).then((s) => s.h)).toBe('149.2');
  const PELNY = await pelny(start);
  await page.waitForTimeout(3000 + 2500); // spóźniony odczyt już wrócił
  expect(await start.evaluate(() => sessionStorage.getItem('vildaPrevSummaryPid')), 'klucz porównania po „Odtwórz zapis”').toBeNull();
  expect((await stan(start)).porownanie, 'Start bez karty porównania').toBe(false);

  await page.evaluate(() => window.VildaShell.navigate('docpro'));
  const OCZEKIWANY = { dob: PELNY.dob, age: PELNY.age, ageM: PELNY.ageM, sex: 'F', h: PELNY.h, w: PELNY.w, name: PELNY.name, podsumowanieBMI: true, baza: true, porownanie: false };
  await expect.poll(() => stan(docpro), { timeout: 8000, message: 'DocPro: komplet pól i podsumowanie z BMI' }).toMatchObject(OCZEKIWANY);
  await page.waitForTimeout(2500); // odświeżenia po przełączeniu (monitor GH, sesja) już przeszły
  expect(await stan(docpro), 'DocPro nadal z podsumowaniem, bez karty porównania').toMatchObject(OCZEKIWANY);
});

test('„Nowy pomiar” przy wolnym odczycie z sejfu: karta porównania nadal na obu panelach (kontrola poprawki wyścigu)', async ({ page }) => {
  test.setTimeout(180_000);
  const start = await otworzPowloke(page);
  const pid = await pacjentkaWSejfie(page, start);
  await wczytajZKartyWolnyOdczyt(page, start, pid, 'nowy', 3000);
  await expect.poll(() => stan(start), { timeout: 10000, message: 'Start po „Nowy pomiar”: porównanie z poprzednią wizytą widoczne' })
    .toMatchObject({ sex: 'F', h: '', w: '', name: 'Probna Alicja', porownanie: true });
  const naStart = await stan(start);

  await page.evaluate(() => window.VildaShell.navigate('docpro'));
  const docpro = await ramka(page, 'DocPro');
  await expect.poll(() => stan(docpro), { timeout: 8000, message: 'DocPro pokazuje to samo co Start' })
    .toMatchObject({ dob: naStart.dob, age: naStart.age, ageM: naStart.ageM, sex: 'F', h: '', w: '', name: 'Probna Alicja', baza: true, porownanie: true });
});

// P-POWLOKA-WYSCIG-2 (odłamek e2e 2/3 nadal czerwony na #487 po #486, :165/:190): druga droga tego samego objawu.
// DocPro otwarty wcześniej zdążył pokazać kartę porównania w oknie między „Wczytaj tego pacjenta” a „Odtwórz zapis”
// (odświeżenie monitora GH przy ustawionym kluczu). #486 chowała ją po usunięciu klucza w Start, ale karta miała
// dataset.loaded="true", a obsługa pól (vilda_data_import_export.js) na każdym input/change pokazywała ją z powrotem,
// czyszcząc podsumowanie. Tu odświeżenie w DocPro wywołujemy wprost, więc przebieg jest deterministyczny.
test('DocPro pokazał kartę porównania przed „Odtwórz zapis”: po wyborze znika na stałe, podsumowanie z BMI', async ({ page }) => {
  test.setTimeout(180_000);
  const start = await otworzPowloke(page);
  const pid = await pacjentkaWSejfie(page, start);

  await page.evaluate(() => window.VildaShell.navigate('docpro'));
  const docpro = await ramka(page, 'DocPro');
  await gotowa(docpro);
  await page.waitForTimeout(1500);
  await page.evaluate(() => window.VildaShell.navigate('start'));
  await page.waitForTimeout(500);

  await gotowa(start);
  await start.evaluate((id) => window.VildaAuthUI.showPatientCard(id, (r) => { if (r) window.applyLoadedData(r); }, null), pid);
  await start.waitForSelector('.vhv-tile', { state: 'visible' });
  await expect.poll(() => start.evaluate(() => window.VildaSaveStatusIndicator.getCurrentDecision().ready)).toBe(true);
  await start.getByRole('button', { name: 'Wczytaj tego pacjenta' }).click();
  await start.waitForSelector('#vildaLoadChoiceModal', { state: 'visible', timeout: 8000 });
  await expect.poll(() => start.evaluate(() => sessionStorage.getItem('vildaPrevSummaryPid')), { message: 'odczyt dla karty porównania wrócił' }).not.toBeNull();
  await docpro.evaluate(() => document.dispatchEvent(new Event('vilda:therapy-points-changed')));
  await expect.poll(() => stan(docpro).then((s) => s.porownanie), { message: 'DocPro pokazał kartę porównania przed wyborem' }).toBe(true);

  await start.click('#vildaLcmRestore');
  await start.waitForSelector('#vildaLoadChoiceModal', { state: 'detached', timeout: 8000 }).catch(() => {});
  await expect.poll(() => stan(start).then((s) => s.h)).toBe('149.2');
  const PELNY = await pelny(start);
  await page.waitForTimeout(3500); // lustro formularza i pingi wspólnego stanu (input/change w DocPro) już przeszły
  await page.evaluate(() => window.VildaShell.navigate('docpro'));
  const OCZEKIWANY = { dob: PELNY.dob, age: PELNY.age, ageM: PELNY.ageM, sex: 'F', h: PELNY.h, w: PELNY.w, name: PELNY.name, podsumowanieBMI: true, baza: true, porownanie: false };
  await expect.poll(() => stan(docpro), { timeout: 8000, message: 'DocPro: komplet pól i podsumowanie z BMI' }).toMatchObject(OCZEKIWANY);
  await page.waitForTimeout(2500);
  expect(await stan(docpro), 'DocPro nadal bez karty porównania').toMatchObject(OCZEKIWANY);
});

// P-POWLOKA-ID (2026-09-30): panel powłoki trzymał własny window._vildaCurrentPatientId. DocPro otwarty przy pacjencie A
// zostawał przy A, gdy Start wczytał pacjentkę B — wspólna jest tylko sesja karty (sessionStorage vildaCurrentPatientId).
// Zmierzone na 21046aa (po #486, #488 i #489): „Zapisz” w DocPro dopisywał dane B do rekordu A. Przed #486/#488 ten sam
// mechanizm rysował w DocPro kartę porównania z zapisów A obok formularza B. Dane wyłącznie FIKCYJNE.
async function drugiPacjentWczytany(page, start) {
  await wpisz(start, { lastName: 'Innyrecz', firstName: 'Adam', dobInput: await dataUr(start), sex: 'M', height: '120.0', weight: '22.0' });
  await page.waitForTimeout(600);
  expect(await start.evaluate(async () => Boolean(await window.saveUserData()))).toBe(true);
  await page.waitForTimeout(1000);
  await wpisz(start, { height: '121.0', weight: '22.5' });
  await page.waitForTimeout(600);
  expect(await start.evaluate(async () => Boolean(await window.saveUserData()))).toBe(true);
  await page.waitForTimeout(1000);
  return start.evaluate(() => window._vildaCurrentPatientId);
}

const zapisy = (start, ids) => start.evaluate(async (m) => {
  const o = {};
  for (const [k, id] of Object.entries(m)) {
    const p = await window.VildaVault.getPatient(id);
    o[k] = { migawki: p.snapshots, wizyty: await window.VildaVault.getPatientVisits(id) };
  }
  return o;
}, ids);

const poprzednio = (fr) => fr.evaluate(() => [...document.querySelectorAll('#prevSummaryCard .pt-kol-poprzednio .pt-w')]
  .map((x) => x.textContent.replace(/\s+/g, ' ').trim()).slice(0, 2));

// A zapisany na Start → DocPro otwarty (zna A) → powrót → wczytanie B → DocPro.
async function docProPrzyA(page, start) {
  const pidB = await pacjentkaWSejfie(page, start);
  const pidA = await drugiPacjentWczytany(page, start);
  expect(pidA).not.toBe(pidB);
  await page.evaluate(() => window.VildaShell.navigate('docpro'));
  const docpro = await ramka(page, 'DocPro');
  await gotowa(docpro);
  await page.waitForTimeout(1500);
  expect(await docpro.evaluate(() => window._vildaCurrentPatientId), 'DocPro otwarty przy A').toBe(pidA);
  await page.evaluate(() => window.VildaShell.navigate('start'));
  await page.waitForTimeout(500);
  return { pidA, pidB, docpro };
}

test('DocPro otwarty przy innym pacjencie, na Start „Nowy pomiar” pacjentki B: porównanie w DocPro z poprzedniego pomiaru B, nie A', async ({ page }) => {
  test.setTimeout(180_000);
  const start = await otworzPowloke(page);
  const { pidB, docpro } = await docProPrzyA(page, start);

  await wczytajZKarty(page, start, pidB, 'nowy');
  await expect.poll(() => stan(start).then((s) => s.porownanie)).toBe(true);
  const naStart = await poprzednio(start);
  expect(naStart[0], 'Start: poprzedni pomiar B').toContain('149,2');
  await page.waitForTimeout(3500);
  await page.evaluate(() => window.VildaShell.navigate('docpro'));
  // The foreground switch replaces A's document. A locator follows that reload
  // and requires B's own identity before sampling the complete clinical form.
  await expect(docpro.locator('#lastName')).toHaveValue('Probna');
  await expect.poll(() => stan(docpro), { timeout: 8000 }).toMatchObject({ name: 'Probna Alicja', porownanie: true });
  await expect.poll(() => poprzednio(docpro), { timeout: 8000, message: 'DocPro: poprzedni pomiar B (149,2 cm), nie A (120/121 cm)' }).toEqual(naStart);
  expect(await docpro.evaluate(() => window._vildaCurrentPatientId)).toBe(pidB);
});

// Po jawnej edycji wizyty PRO zapis zwiększa jej rewizję. Sam podgląd
// na koncie FREE nie przyznaje prawa zapisu nawet po odtworzeniu formularza.
async function docProPrzyAPro(page) {
  function pacjent(lastName, firstName, sex, height, weight) {
    const dane = fictionalPatient({ firstName, sex, age: 14, height, weight, note: 'E2E-LIVE-' + firstName });
    dane.name = dane.advanced.name = dane.advanced.data.name = lastName + ' ' + firstName;
    Object.assign(dane.user, { lastName, dobISO: '2012-05-05', ageMonths: 1 });
    dane.advanced.data.currentAgeMonths = 169;
    return dane;
  }
  const { frame: start, ids } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true }, {
    a: pacjent('Innyrecz', 'Adam', 'M', 120, 22),
    b: pacjent('Probna', 'Alicja', 'F', 148.5, 50.5),
  });
  await useSavedFixturePlan(start);
  // Dwa różne pomiary obu osób, żeby pomylenie karty porównania było wykrywalne.
  await start.evaluate(async ({ a, b }) => {
    for (const [patientId, height, weight] of [[a, 121, 22.5], [b, 149.2, 51.4]]) {
      const [{ payload }] = await window.VildaVault.getPatientVisits(patientId);
      payload.visit.visitId = crypto.randomUUID();
      Object.assign(payload.user, { height, weight });
      Object.assign(payload.advanced.data, { currentHeight: height, currentWeight: weight });
      await window.VildaVault.savePatient(payload, { patientId, dedup: false });
    }
  }, ids);

  await openPatientOverview(start, ids.a);
  await page.evaluate(() => window.VildaShell.navigate('docpro'));
  const docpro = await shellFrame(page, 'DocPro');
  await readyForPatient(docpro);
  const potwierdzenie = docpro.locator('#professionalConfirmBtn');
  if (await potwierdzenie.isVisible()) await potwierdzenie.click();
  await expect(docpro.locator('#lastName')).toHaveValue('Innyrecz');
  expect(await docpro.evaluate(() => window._vildaCurrentPatientId), 'DocPro otwarty przy A').toBe(ids.a);
  await page.evaluate(() => window.VildaShell.navigate('start'));
  await expect(page.locator('iframe.app-pane[title="Start"]')).toBeVisible();
  return { start, docpro, pidA: ids.a, pidB: ids.b };
}

// Opóźniamy wyłącznie obraz pacjentki B. Natywne odtworzenie i przyznanie
// uprawnienia panelu kończą się jeszcze przed load tego samego dokumentu.
async function opoznijLoad(page, pidB) {
  let przechwyc;
  const obraz = new Promise(resolve => { przechwyc = resolve; });
  await page.route('**/__native_owner_load_barrier.png', route => { przechwyc(route); });
  await page.addInitScript(id => {
    if (!location.pathname.endsWith('/docpro.html') || sessionStorage.getItem('vildaCurrentPatientId') !== id) return;
    document.addEventListener('DOMContentLoaded', () => {
      const image = document.createElement('img');
      image.hidden = true;
      image.src = '/__native_owner_load_barrier.png';
      document.body.appendChild(image);
    }, { once: true });
  }, pidB);
  return async docpro => {
    const route = await obraz;
    await docpro.waitForFunction(() => window.VildaDataImportExport.getSaveReadiness().ready);
    const przed = await docpro.evaluate(() => {
      window.__nativeOriginalDoc = document;
      window.__nativeOriginalTicket = window.VildaPanelPacjent.captureWriteAuthority();
      return {
        readyState: document.readyState,
        authority: window.VildaPanelPacjent.isWriteAuthorityCurrent(window.__nativeOriginalTicket),
        sequence: window.VildaDataImportExport.getApplyLoadedDataSequence(),
      };
    });
    await route.fulfill({
      status: 200, contentType: 'image/png',
      body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jI5kAAAAASUVORK5CYII=', 'base64'),
    });
    await docpro.waitForLoadState('load');
    const po = await docpro.evaluate(() => ({
      sameDocument: window.__nativeOriginalDoc === document, readyState: document.readyState,
      authority: window.VildaPanelPacjent.isWriteAuthorityCurrent(window.__nativeOriginalTicket),
      sequence: window.VildaDataImportExport.getApplyLoadedDataSequence(),
    }));
    expect(przed).toMatchObject({ readyState: 'interactive', authority: true });
    expect(po).toEqual({ sameDocument: true, readyState: 'complete', authority: true, sequence: przed.sequence });
  };
}

async function przejdzDoB(page, { start, docpro, pidB }, opoznienie) {
  await expect.poll(() => stan(start).then(s => s.h)).toBe('149.2');
  const oczekiwany = await pelny(start);
  const sprawdzLoad = opoznienie ? await opoznijLoad(page, pidB) : null;
  await page.waitForTimeout(3500); // po rozgłoszeniu lustra formularza
  await page.evaluate(() => window.VildaShell.navigate('docpro'));
  // Panel wymienia dokument A. Czekamy na tożsamość B w nowym dokumencie.
  await expect(docpro.locator('#lastName')).toHaveValue('Probna', { timeout: 30_000 });
  await expect.poll(() => stan(docpro), { timeout: 30_000, message: 'DocPro: formularz B, BMI, bez porównania z A' })
    .toMatchObject({ ...oczekiwany, podsumowanieBMI: true, baza: true, porownanie: false });
  expect(await docpro.evaluate(() => window._vildaCurrentPatientId), 'DocPro przejął pacjentkę B z sesji karty').toBe(pidB);
  if (sprawdzLoad) await sprawdzLoad(docpro);
}

async function zapiszZNieaktualnymId({ docpro, pidA, pidB }, visitId) {
  const proba = await docpro.evaluate(async id => {
    const api = window.VildaDataImportExport;
    const deadline = performance.now() + 5000;
    while (!api.getSaveReadiness().ready) {
      if (performance.now() >= deadline) throw new Error('DocPro nie zakończył przywracania przed próbą zapisu');
      await new Promise(resolve => { requestAnimationFrame(resolve); });
    }
    // Gotowość, cofnięcie lokalnego ID do A i jeden natywny zapis w tym
    // samym przebiegu JS. Odmowy nie ponawiamy.
    const cel = () => ({ wlasciciel: window.VildaPanelPacjent.wlasciciel(), akcja: api.getHomeVisitSaveAction() });
    const przed = cel();
    window._vildaCurrentPatientId = id;
    const identyfikatory = [window._vildaCurrentPatientId, sessionStorage.getItem('vildaCurrentPatientId')];
    const po = cel();
    const pro = window.VildaProAccess.hasAccess();
    const zapisano = Boolean(await window.saveUserData());
    return { identyfikatory, przed, po, pro, zapisano };
  }, pidA);
  expect(proba.identyfikatory, 'bezpośrednio przed zapisem zmienna panelu wskazuje A, a sesja B').toEqual([pidA, pidB]);
  expect(proba.pro).toBe(visitId !== null);
  const cel = { wlasciciel: pidB, akcja: { patientId: pidB, visitId, reason: visitId === null ? expect.any(String) : null } };
  expect(proba.przed).toMatchObject(cel);
  expect(proba.po).toMatchObject(cel);
  return proba.zapisano;
}

for (const opoznienie of [false, true]) {
  const wariant = opoznienie ? 'po opóźnionym load tego samego dokumentu' : 'po zmianie pacjenta na Start';

  test(`DocPro PRO ${wariant} zapisuje zmiany wyłącznie w edytowanej wizycie B mimo lokalnego ID A`, async ({ page }) => {
    test.setTimeout(240_000);
    const panele = await docProPrzyAPro(page);
    const { start, docpro, pidA, pidB } = panele;
    await openPatientOverview(start, pidB);
    await openVisitAnalysis(start, 'restore');
    await przejdzDoB(page, panele, opoznienie);
    await useSavedFixturePlan(docpro);
    const potwierdzenie = docpro.locator('#professionalConfirmBtn');
    if (await potwierdzenie.isVisible()) await potwierdzenie.click();
    const przed = await zapisy(start, { A: pidA, B: pidB });
    expect(przed.A.wizyty).toHaveLength(2);
    expect(przed.B.wizyty).toHaveLength(2);
    const [wizyta, starsza] = przed.B.wizyty;
    await expect(docpro.locator('html')).toHaveAttribute('data-docpro-visit-mode', 'edit', { timeout: 30_000 });
    await expect.poll(() => docpro.evaluate(() => window.VildaDataImportExport.getHomeVisitSaveAction()), { timeout: 30_000 })
      .toMatchObject({ patientId: pidB, visitId: wizyta.visitId, reason: null });
    await expect(docpro.locator('#height')).toBeEditable();
    await docpro.locator('#height').fill('149.8');
    await docpro.locator('#height').blur();
    await docpro.waitForFunction(() => window.VildaSaveStatusIndicator.getCurrentDecision().state === 'dirty');
    expect(await zapiszZNieaktualnymId(panele, wizyta.visitId)).toBe(true);
    const po = await zapisy(start, { A: pidA, B: pidB });
    expect(po.A).toEqual(przed.A);
    expect(po.B.wizyty).toHaveLength(2);
    expect(po.B.wizyty[1]).toEqual(starsza);
    expect(po.B.migawki).toHaveLength(przed.B.migawki.length);
    expect(po.B.migawki[0].payload.name).toBe('Probna Alicja');
    expect(po.B.wizyty[0]).toMatchObject({
      patientId: pidB, visitId: wizyta.visitId, snapshotId: wizyta.snapshotId, rev: wizyta.rev + 1,
      payload: {
        name: 'Probna Alicja', user: { height: 149.8, weight: 51.4, sex: 'F' },
        visit: { patientId: pidB, visitId: wizyta.visitId },
      },
    });
  });

  test(`DocPro FREE ${wariant} pozostaje w podglądzie B i odmawia zapisu mimo lokalnego ID A`, async ({ page }) => {
    test.setTimeout(180_000);
    const start = await otworzPowloke(page);
    const panele = { start, ...await docProPrzyA(page, start) };
    const { docpro, pidA, pidB } = panele;
    await wczytajZKarty(page, start, pidB, 'odtworz');
    await przejdzDoB(page, panele, opoznienie);
    await expect(docpro.locator('html')).toHaveAttribute('data-docpro-visit-mode', 'browse', { timeout: 30_000 });
    await expect(docpro.locator('#height')).not.toBeEditable();
    const przed = await zapisy(start, { A: pidA, B: pidB });
    expect(await zapiszZNieaktualnymId(panele, null)).toBe(false);
    expect(await zapisy(start, { A: pidA, B: pidB })).toEqual(przed);
  });
}
