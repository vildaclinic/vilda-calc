import { expect, test } from '../support/test-czas.mjs';
import { odrzucZgodeAnalityki } from '../support/atrapa-synchronizacji.mjs';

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
  await start.waitForSelector('#toggleAdvancedGrowth[data-vilda-advanced-growth-toggle-attached="true"]', { state: 'attached' });
  await start.evaluate(() => {
    const t = document.getElementById('toggleAdvancedGrowth');
    const f = document.getElementById('advancedGrowthForm');
    if (f && getComputedStyle(f).display !== 'none') return;
    if (t) { t.disabled = false; t.click(); }
  });
  await start.waitForSelector('#advMeasurements .measure-row', { state: 'attached', timeout: 10000 });
  await start.evaluate(() => {
    const w = document.querySelector('#advMeasurements .measure-row');
    const set = (sel, v) => { const e = w.querySelector(sel); if (e) { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); } };
    set('.adv-age-years', '11'); set('.adv-age-months', '0'); set('.adv-height', '123.9'); set('.adv-weight', '35');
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
    o[k] = { liczba: p.snapshots.length, nazwisko: p.snapshots[0] && p.snapshots[0].payload && p.snapshots[0].payload.name };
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

test('DocPro otwarty przy innym pacjencie, na Start „Odtwórz zapis” pacjentki B: DocPro przejmuje B — bez porównania z zapisów A, zapis trafia do B', async ({ page }) => {
  test.setTimeout(180_000);
  const start = await otworzPowloke(page);
  const { pidA, pidB, docpro } = await docProPrzyA(page, start);

  await wczytajZKarty(page, start, pidB, 'odtworz');
  await expect.poll(() => stan(start).then((s) => s.h)).toBe('149.2');
  const PELNY = await pelny(start);
  await page.waitForTimeout(3500);
  await page.evaluate(() => window.VildaShell.navigate('docpro'));
  // The foreground switch replaces A's document. A locator follows that reload
  // and requires B's own identity before sampling the complete clinical form.
  await expect(docpro.locator('#lastName')).toHaveValue('Probna');
  await expect.poll(() => stan(docpro), { timeout: 8000, message: 'DocPro: formularz B, podsumowanie z BMI, bez karty porównania' })
    .toMatchObject({ dob: PELNY.dob, sex: 'F', h: PELNY.h, w: PELNY.w, name: PELNY.name, podsumowanieBMI: true, baza: true, porownanie: false });
  expect(await docpro.evaluate(() => window._vildaCurrentPatientId), 'DocPro przejął pacjenta z sesji karty').toBe(pidB);

  // Podczas asynchronicznych odczytów z sejfu panel może ponownie odtwarzać
  // dane. Kończymy je przed sprawdzeniem gotowości i cofnięciem identyfikatora.
  const przed = await zapisy(start, { A: pidA, B: pidB });
  const probaZapisu = await docpro.evaluate(id => new Promise((resolve, reject) => {
    const deadline = performance.now() + 5000;
    function zapiszGdyGotowe() {
      try {
        if (!window.VildaDataImportExport.getSaveReadiness().ready) {
          if (performance.now() >= deadline) return reject(new Error('DocPro nie zakończył przywracania przed próbą zapisu'));
          requestAnimationFrame(zapiszGdyGotowe);
          return;
        }
        // Gotowość, celowo nieaktualny identyfikator A i natywny zapis są
        // w jednym przebiegu JS. Zapis wykonujemy raz; odmowy nie ponawiamy.
        window._vildaCurrentPatientId = id;
        const identyfikatory = [window._vildaCurrentPatientId, window.sessionStorage.getItem('vildaCurrentPatientId')];
        Promise.resolve(window.saveUserData()).then(result => resolve({ identyfikatory, zapisano: Boolean(result) }), reject);
      } catch (error) { reject(error); }
    }
    zapiszGdyGotowe();
  }), pidA);
  expect(probaZapisu.identyfikatory, 'bezpośrednio przed zapisem zmienna panelu nadal wskazuje A, a sesja B').toEqual([pidA, pidB]);
  expect(probaZapisu.zapisano).toBe(true);
  await expect.poll(() => zapisy(start, { A: pidA, B: pidB }), { message: 'zapis z DocPro w rekordzie B, rekord A nietknięty' })
    .toEqual({ A: przed.A, B: { liczba: przed.B.liczba + 1, nazwisko: 'Probna Alicja' } });
});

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

// The native restore may finish while an unrelated image still delays iframe load.
// Its same-document writer must survive that one expected lifecycle transition.
test('Zapis odtworzonej pacjentki B pozostaje dostępny po load tego samego dokumentu DocPro', async ({ page }) => {
  let barrierTarget = null, heldRoute, heldResolve;
  const held = new Promise(resolve => { heldResolve = resolve; });
  const finish = route => route.fulfill({status:200,contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jI5kAAAAASUVORK5CYII=','base64')});
  await page.route('**/__native_owner_load_barrier.png?*', async route => {
    if (new URL(route.request().url()).searchParams.get('patient') === barrierTarget) { heldRoute = route; heldResolve(); }
    else await finish(route);
  });
  await page.addInitScript(() => {
    if (!location.pathname.endsWith('/docpro.html')) return;
    document.addEventListener('DOMContentLoaded', () => {
      const image = document.createElement('img'); image.hidden = true;
      image.src='/__native_owner_load_barrier.png?patient='+encodeURIComponent(sessionStorage.getItem('vildaCurrentPatientId')||'');
      document.body.appendChild(image);
    }, {once:true});
  });

  test.setTimeout(180_000);
  const start = await otworzPowloke(page);
  const { pidA, pidB, docpro } = await docProPrzyA(page, start);
  barrierTarget=pidB;

  await wczytajZKarty(page, start, pidB, 'odtworz');
  await expect.poll(() => stan(start).then((s) => s.h)).toBe('149.2');
  const PELNY = await pelny(start);
  await page.waitForTimeout(3500);
  await page.evaluate(() => window.VildaShell.navigate('docpro'));
  // The foreground switch replaces A's document. A locator follows that reload
  // and requires B's own identity before sampling the complete clinical form.
  await expect(docpro.locator('#lastName')).toHaveValue('Probna');
  await expect.poll(() => stan(docpro), { timeout: 8000, message: 'DocPro: formularz B, podsumowanie z BMI, bez karty porównania' })
    .toMatchObject({ dob: PELNY.dob, sex: 'F', h: PELNY.h, w: PELNY.w, name: PELNY.name, podsumowanieBMI: true, baza: true, porownanie: false });
  expect(await docpro.evaluate(() => window._vildaCurrentPatientId), 'DocPro przejął pacjenta z sesji karty').toBe(pidB);

  // Podczas asynchronicznych odczytów z sejfu panel może ponownie odtwarzać
  // dane. Kończymy je przed sprawdzeniem gotowości i cofnięciem identyfikatora.
  await held;
  await docpro.waitForFunction(() => window.VildaDataImportExport.getSaveReadiness().ready);
  const beforeLoad = await docpro.evaluate(() => {
    window.__nativeOriginalDoc = document;
    window.__nativeOriginalTicket = window.VildaPanelPacjent.captureWriteAuthority();
    return { readyState:document.readyState, authority:window.VildaPanelPacjent.isWriteAuthorityCurrent(window.__nativeOriginalTicket), sequence:window.VildaDataImportExport.getApplyLoadedDataSequence() };
  });
  await finish(heldRoute);
  await docpro.waitForLoadState('load');
  const afterLoad = await docpro.evaluate(() => ({sameDocument:window.__nativeOriginalDoc===document, readyState:document.readyState, authority:window.VildaPanelPacjent.isWriteAuthorityCurrent(window.__nativeOriginalTicket), sequence:window.VildaDataImportExport.getApplyLoadedDataSequence()}));
  expect(beforeLoad).toMatchObject({readyState:'interactive',authority:true});
  expect(afterLoad).toEqual({sameDocument:true,readyState:'complete',authority:true,sequence:beforeLoad.sequence});
  const przed = await zapisy(start, { A: pidA, B: pidB });
  const probaZapisu = await docpro.evaluate(id => new Promise((resolve, reject) => {
    const deadline = performance.now() + 5000;
    function zapiszGdyGotowe() {
      try {
        if (!window.VildaDataImportExport.getSaveReadiness().ready) {
          if (performance.now() >= deadline) return reject(new Error('DocPro nie zakończył przywracania przed próbą zapisu'));
          requestAnimationFrame(zapiszGdyGotowe);
          return;
        }
        // Gotowość, celowo nieaktualny identyfikator A i natywny zapis są
        // w jednym przebiegu JS. Zapis wykonujemy raz; odmowy nie ponawiamy.
        window._vildaCurrentPatientId = id;
        const identyfikatory = [window._vildaCurrentPatientId, window.sessionStorage.getItem('vildaCurrentPatientId')];
        Promise.resolve(window.saveUserData()).then(result => resolve({ identyfikatory, zapisano: Boolean(result) }), reject);
      } catch (error) { reject(error); }
    }
    zapiszGdyGotowe();
  }), pidA);
  expect(probaZapisu.identyfikatory, 'bezpośrednio przed zapisem zmienna panelu nadal wskazuje A, a sesja B').toEqual([pidA, pidB]);
  expect(probaZapisu.zapisano).toBe(true);
  await expect.poll(() => zapisy(start, { A: pidA, B: pidB }), { message: 'zapis z DocPro w rekordzie B, rekord A nietknięty' })
    .toEqual({ A: przed.A, B: { liczba: przed.B.liczba + 1, nazwisko: 'Probna Alicja' } });
});
