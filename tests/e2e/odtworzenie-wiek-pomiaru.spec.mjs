import { expect, test } from '../support/test-czas.mjs';
import { loadPatient, renewFictionalPlan, useSavedFixturePlan } from '../support/centile-live-fixture.mjs';
import { prepareDobRestoreGate } from '../support/dob-restore-gate.mjs';
import { odrzucZgodeAnalityki } from '../support/atrapa-synchronizacji.mjs';

// P-ODTWORZ-WIEK (zgłoszenie właściciela 2026-10-08). Pacjent z datą urodzenia zapisany w wieku
// 16 lat 10 mies. i wczytany miesiąc później przez „Odtwórz zapis": formularz główny pokazywał
// „Wiek na dzień dzisiejszej wizyty: 16 lat 11 mies.", pola wieku 16/11, a centyle liczyły stary
// wzrost i masę w dzisiejszym wieku. Karta Pacjenta (Rata B) liczyła poprawnie, w wieku pomiaru.
//
// Zmierzone przed poprawką na tej stronie (zapis 17-06-2026, odtworzenie 10-07-2026): przed zapisem
// „Waga: 26 centyl, Wzrost: 21 centyl", po odtworzeniu „Waga: 25 centyl, Wzrost: 20 centyl"; to samo
// po F5 i na DocPro. Żaden wcześniejszy test tego nie widział — wszystkie zapisują i odtwarzają
// tego samego dnia, więc wiek z zapisu i wiek „na dziś" są równe. Tu zegar strony przesuwamy
// o miesiąc między zapisem a odtworzeniem. Dane wyłącznie FIKCYJNE.
test.use({ serviceWorkers: 'block' });

const HASLO = 'E2e#OdtworzWiek!26';
const ZAPIS = '2026-06-17T13:00:00Z'; // chwila startu z tests/support/czas.mjs
const MIESIAC_POZNIEJ = '2026-07-10T10:00:00Z';

async function otworz(page) {
  await page.addInitScript(() => {
    try { window.localStorage.setItem('vilda-terms-accepted-v1', JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() })); } catch (_) { /* brak storage */ }
  });
  await page.goto('/index.html', { waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.VildaVault));
  await page.evaluate(async (pw) => window.VildaVault.createUser(pw, { label: 'e2e', iterations: 10000 }), HASLO);
  await page.reload({ waitUntil: 'load' });
  await gotowa(page);
}

const gotowa = async (page) => {
  await page.waitForFunction(() => Boolean(window.VildaVault) && window.VildaVault.isUnlocked()
    && !document.documentElement.classList.contains('vilda-auth-locked')
    && typeof window.saveUserData === 'function' && Boolean(window.VildaDobAge));
  await page.waitForTimeout(1500);
};

async function zalogujPoSkokuZegara(page) {
  // Miesiąc później sesja logowania wygasła także dla nowych ramek powłoki.
  // Usuwamy stare ramki PRZED skokiem czasu: ich ping wygaszenia sesji może
  // przeładować rodzica, przerywając nawet pierwszą nawigację na index.html.
  // Pusta strona nie ma timerów logowania; zapisane konto i sesja pozostają,
  // więc nowy index.html nadal musi obsłużyć rzeczywiście wygasłą sesję.
  // Logujemy fikcyjne konto na samodzielnej stronie, a świeża powłoka odtwarza
  // gotową sesję zwykłą ścieżką boot. Poprzednie uchwyty Frame już nie obowiązują.
  await page.goto('about:blank', { waitUntil: 'load' });
  await page.clock.setSystemTime(new Date(MIESIAC_POZNIEJ));
  await page.goto('/index.html', { waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.VildaVault));
  await page.evaluate(async (pw) => {
    const [uzytkownik] = await window.VildaVault.listUsers();
    await window.VildaVault.unlockUser(uzytkownik.userId, pw);
  }, HASLO);
  await gotowa(page);
  await page.goto('/app.html#/start', { waitUntil: 'load' });
  const start = await ramka(page, 'Start');
  await gotowa(start);
  return start;
}

const wpisz = (page, pola) => page.evaluate((p) => {
  Object.keys(p).forEach((id) => {
    const el = document.getElementById(id);
    if (!el) throw new Error('brak pola ' + id);
    el.value = p[id];
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  });
  if (typeof window.update === 'function') window.update();
}, pola);

/* Stan formularza i wyniki liczone PRAWDZIWYMI funkcjami strony. */
const stan = (page, { wzrost, masa, plec }) => page.evaluate(({ h, m, s }) => {
  const q = (id) => document.getElementById(id);
  const widoczny = (el) => !!(el && !el.hidden);
  const wiekLat = (parseFloat(q('age').value) || 0) + (parseFloat(q('ageMonths').value) || 0) / 12;
  const wyniki = (q('results') ? q('results').innerText : '').replace(/\s+/g, ' ');
  const centyle = (wyniki.match(/Waga:[\s\S]*?centyl[\s\S]*?Wzrost:[\s\S]*?centyl/) || [''])[0];
  const pct = (st) => (st && typeof st.percentile === 'number' ? Number(st.percentile.toFixed(4)) : null);
  return {
    age: q('age').value,
    ageMonths: q('ageMonths').value,
    tygodnie: widoczny(q('ageWeeksRow')) ? q('ageWeeks').value : null,
    dob: q('dobInput').value,
    notka: widoczny(q('dobNote')) ? q('dobNote').textContent : '',
    dokladny: window.VildaDobAge.readExactAge(),
    centyle,
    wzrostHT: pct(window.calcPercentileStats(h, s, wiekLat, 'HT')),
    masaWT: pct(window.calcPercentileStats(m, s, wiekLat, 'WT')),
    wiekDS: typeof window.__ds_readAgeYears === 'function' ? Number(window.__ds_readAgeYears().toFixed(6)) : null,
  };
}, { h: wzrost, m: masa, s: plec });

async function zapiszPacjenta(page, pola) {
  await wpisz(page, pola);
  await page.waitForTimeout(800);
  // Na wolnej maszynie odtworzenie daty urodzenia trwa dłużej; aplikacja odmawia wtedy zapisu (dob-restore-pending).
  await page.waitForFunction(() => window.VildaDataImportExport.getSaveReadiness().ready, null, { timeout: 10_000 });
  expect(await page.evaluate(async () => Boolean(await window.saveUserData()))).toBe(true);
  let pid = null;
  await expect.poll(async () => {
    pid = await page.evaluate(async () => { const l = await window.VildaVault.listPatients(); return l && l.length === 1 ? l[0].patientId : null; });
    return typeof pid === 'string';
  }, { message: 'sejf ma jednego zapisanego pacjenta' }).toBe(true);
  return pid;
}

/* Jak u lekarza: Karta Pacjenta → „Wczytaj tego pacjenta" → okno „Co chcesz zrobić?". */
async function otworzWybor(page, pid) {
  await page.waitForFunction(() => Boolean(window.VildaVault) && window.VildaVault.isUnlocked()
    && !document.documentElement.classList.contains('vilda-auth-locked')
    && typeof window.applyLoadedData === 'function' && Boolean(window.VildaAuthUI));
  await page.evaluate((id) => window.VildaAuthUI.showPatientCard(id, (r) => { if (r) window.applyLoadedData(r); }, null), pid);
  const wczytajBtn = page.getByRole('button', { name: 'Wczytaj tego pacjenta' });
  await expect(wczytajBtn).toBeVisible({ timeout: 15000 });
  await expect.poll(() => page.evaluate(() => window.VildaSaveStatusIndicator.getCurrentDecision().ready)).toBe(true);
  await wczytajBtn.click();
  await expect(page.locator('#vildaLoadChoiceModal')).toBeVisible();
}

async function wczytaj(page, pid, wybor) {
  await otworzWybor(page, pid);
  await page.locator(wybor === 'nowy' ? '#vildaLcmNew' : '#vildaLcmRestore').click();
  await expect(page.locator('#vildaLoadChoiceModal')).toHaveCount(0);
  await page.waitForTimeout(1500);
}

const NASTOLATEK = { lastName: 'Fikcyjny', firstName: 'Testowy', sex: 'M', dobInput: '20-07-2009', height: '172', weight: '60' };
const POMIAR_NASTOLATKA = { wzrost: 172, masa: 60, plec: 'M' };
const NOTKA_ODTWORZENIA = 'Z kartoteki. Pomiar z 17-06-2026 — wiek w dniu pomiaru: 16 lat 10 mies. (aktualnie pacjent ma 16 lat 11 mies.). '
  + 'Wiek na dziś liczy „Nowy pomiar”. Zmiana daty w Karcie Pacjenta.';

test('„Odtwórz zapis" miesiąc po wizycie: wiek, notka i centyle z dnia pomiaru — także po F5 i na DocPro; „Nowy pomiar" liczy na dziś', async ({ page }) => {
  test.setTimeout(240_000);
  await page.clock.setSystemTime(new Date(ZAPIS));
  await otworz(page);
  const pid = await zapiszPacjenta(page, NASTOLATEK);
  const wizyta = await stan(page, POMIAR_NASTOLATKA);
  expect([wizyta.age, wizyta.ageMonths]).toEqual(['16', '10']);
  expect(wizyta.centyle, 'wyniki centylowe widoczne w formularzu').toMatch(/Waga: \d+ centyl.*Wzrost: \d+ centyl/);

  await page.evaluate(() => window.clearAllData());
  await page.clock.setSystemTime(new Date(MIESIAC_POZNIEJ));
  await wczytaj(page, pid, 'odtworz');

  const odtworzony = await stan(page, POMIAR_NASTOLATKA);
  expect([odtworzony.age, odtworzony.ageMonths], 'dotąd 16/11 — wiek z daty urodzenia na dziś').toEqual(['16', '10']);
  expect(odtworzony.notka).toBe(NOTKA_ODTWORZENIA);
  expect(odtworzony.centyle, 'te same centyle, co w dniu wizyty').toBe(wizyta.centyle);
  expect(odtworzony.wzrostHT, 'calcPercentileStats wzrostu: dokładny wiek z doby pomiaru').toBe(wizyta.wzrostHT);
  expect(odtworzony.masaWT).toBe(wizyta.masaWT);
  expect(odtworzony.dokladny).toEqual(wizyta.dokladny);
  expect(odtworzony.wiekDS, 'karta zespołu Downa czyta ten sam wiek').toBe(wizyta.wiekDS);
  expect(await page.evaluate(() => { const u = window.collectUserData().user; return [u.age, u.ageMonths, u.measuredAtISO]; }), 'ponowny zapis niesie wiek i datę pomiaru')
    .toEqual([16, 10, '2026-06-17']);

  // F5 — sesja i moduł daty odtwarzają się od nowa.
  await page.reload({ waitUntil: 'load' });
  await gotowa(page);
  await page.waitForTimeout(1500);
  const poF5 = await stan(page, POMIAR_NASTOLATKA);
  expect([poF5.age, poF5.ageMonths, poF5.notka, poF5.centyle]).toEqual(['16', '10', NOTKA_ODTWORZENIA, wizyta.centyle]);

  // DocPro — ten sam formularz główny, inna strona.
  await page.goto('/docpro.html', { waitUntil: 'load' });
  await gotowa(page);
  await expect.poll(() => page.evaluate(() => [document.getElementById('age').value, document.getElementById('ageMonths').value, document.getElementById('dobNote').textContent]))
    .toEqual(['16', '10', NOTKA_ODTWORZENIA]);

  // KONTROLA: „Nowy pomiar" to dzisiejsza wizyta — wiek z daty urodzenia na dziś.
  await page.goto('/index.html', { waitUntil: 'load' });
  await gotowa(page);
  await page.evaluate(() => window.clearAllData());
  await wczytaj(page, pid, 'nowy');
  const nowy = await page.evaluate(() => [document.getElementById('age').value, document.getElementById('ageMonths').value, document.getElementById('dobNote').textContent]);
  expect(nowy).toEqual(['16', '11', 'Z kartoteki. Wiek na dzień dzisiejszej wizyty: 16 lat 11 mies. Zmiana daty w Karcie Pacjenta.']);
});

test('niemowlę w 29. dobie życia odtworzone po miesiącu: 0 mies., 4 tygodnie i ten sam centyl co w dniu pomiaru (DOB-AGE-4)', async ({ page }) => {
  test.setTimeout(180_000);
  await page.clock.setSystemTime(new Date(ZAPIS));
  await otworz(page);
  // 19-05-2026 → 17-06-2026: 29. doba życia. Przy wierszu ukończonego miesiąca (0) takie dziecko
  // wychodziło wysoko ponad swój centyl — dlatego dokładny wiek musi być z doby POMIARU.
  const pid = await zapiszPacjenta(page, { lastName: 'Fikcyjna', firstName: 'Testowa', sex: 'F', dobInput: '19-05-2026', height: '53.5', weight: '4.2' });
  const pomiar = { wzrost: 53.5, masa: 4.2, plec: 'F' };
  const wizyta = await stan(page, pomiar);
  expect([wizyta.age, wizyta.ageMonths, wizyta.tygodnie]).toEqual(['0', '0', '4']);
  expect(wizyta.dokladny.days).toBe(29);

  await page.evaluate(() => window.clearAllData());
  await page.clock.setSystemTime(new Date('2026-07-20T10:00:00Z')); // dziś 2 mies. z daty urodzenia
  await wczytaj(page, pid, 'odtworz');

  const odtworzony = await stan(page, pomiar);
  expect([odtworzony.age, odtworzony.ageMonths, odtworzony.tygodnie]).toEqual(['0', '0', '4']);
  expect(odtworzony.dokladny, 'doba pomiaru, nie dzisiejsza').toEqual(wizyta.dokladny);
  expect(odtworzony.wzrostHT).toBe(wizyta.wzrostHT);
  expect(odtworzony.masaWT).toBe(wizyta.masaWT);
  expect(odtworzony.centyle).toBe(wizyta.centyle);
  expect(odtworzony.notka).toContain('wiek w dniu pomiaru: 0 lat 0 mies. (aktualnie pacjentka ma 0 lat 2 mies.)');
  expect(await page.evaluate(() => window.collectUserData().user.ageWeeks), 'tygodnie do ponownego zapisu z dnia pomiaru').toBe(4);
});

const NIEMOWLE = { lastName: 'Fikcyjna', firstName: 'Testowa', sex: 'F', dobInput: '19-05-2026', height: '53.5', weight: '4.2' };
const POMIAR_NIEMOWLECIA = { wzrost: 53.5, masa: 4.2, plec: 'F' };

test('okno wyboru zamknięte Escape, potem sam przycisk „Odtwórz zapisany stan": przeliczenia odtwarzania już w wieku pomiaru', async ({ page }) => {
  test.setTimeout(180_000);
  await page.clock.setSystemTime(new Date(ZAPIS));
  await otworz(page);
  const pid = await zapiszPacjenta(page, NIEMOWLE);
  const wizyta = await stan(page, POMIAR_NIEMOWLECIA);

  await page.evaluate(() => window.clearAllData());
  await page.clock.setSystemTime(new Date('2026-07-20T10:00:00Z'));
  await otworzWybor(page, pid);
  await page.keyboard.press('Escape');
  await expect(page.locator('#vildaLoadChoiceModal')).toHaveCount(0);
  await expect(page.locator('#restoreStateBtn')).toBeVisible();

  // Klik i odczyt w JEDNYM zadaniu strony: to, co restoreLoadedState przelicza synchronicznie,
  // zanim późniejsze, odroczone przeliczenie zdąży cokolwiek nadpisać. Dotąd wybór „restore"
  // stawał dopiero na końcu odtwarzania, więc te przeliczenia szły jeszcze w wieku na dziś
  // (zmierzone: „Waga: 97 centyl Wzrost: >99 centyla").
  const odRazu = await page.evaluate(() => {
    window.confirm = () => true;
    document.getElementById('restoreStateBtn').click();
    const wyniki = (document.getElementById('results').innerText || '').replace(/\s+/g, ' ');
    return {
      centyle: (wyniki.match(/Waga:[\s\S]*?centyl[\s\S]*?Wzrost:[\s\S]*?centyl/) || [''])[0],
      dokladny: window.VildaDobAge.readExactAge(),
      wybor: window.sessionStorage.getItem('vildaLoadChoiceV1'),
    };
  });
  expect(odRazu.wybor).toBe('restore');
  expect(odRazu.dokladny, 'dokładny wiek z doby pomiaru już w trakcie odtwarzania').toEqual(wizyta.dokladny);
  expect(odRazu.centyle, 'synchroniczne przeliczenie odtwarzania = wizyta').toBe(wizyta.centyle);

  await expect(page.locator('#restoreStateBtn')).toBeHidden();
  await page.waitForTimeout(1500);
  const odtworzony = await stan(page, POMIAR_NIEMOWLECIA);
  expect([odtworzony.age, odtworzony.ageMonths, odtworzony.tygodnie]).toEqual(['0', '0', '4']);
  expect(odtworzony.centyle).toBe(wizyta.centyle);
  expect(odtworzony.wzrostHT).toBe(wizyta.wzrostHT);
});

for (const poEscape of [false, true]) {
  const przycisk = poEscape ? 'po Escape' : 'w oknie wyboru';
  test(`„Odtwórz zapis” ${przycisk}: niemowlę ma dokładny wiek z dnia pomiaru przed odroczonym przyjęciem DOB`, async ({ page }) => {
    test.setTimeout(180_000);
    await page.addInitScript(prepareDobRestoreGate);
    await page.clock.setSystemTime(new Date(ZAPIS));
    await otworz(page);
    const pid = await zapiszPacjenta(page, NIEMOWLE);
    const wizyta = await stan(page, POMIAR_NIEMOWLECIA);
    expect(wizyta.dokladny).toMatchObject({ days: 29, totalMonths: 0 });
    expect(wizyta.centyle).toBe('Waga: 54 centyl Wzrost: 51 centyl');
    const wizyty = () => page.evaluate(id => window.VildaVault.getPatientVisits(id), pid);
    const zapis = await wizyty();
    expect(zapis).toHaveLength(1);

    await page.evaluate(() => window.clearAllData());
    await page.clock.setSystemTime(new Date('2026-07-20T10:00:00Z'));
    await page.evaluate(() => window.__vildaDobRestoreGate.pause());
    await otworzWybor(page, pid);
    if (poEscape) {
      await page.keyboard.press('Escape');
      await expect(page.locator('#vildaLoadChoiceModal')).toHaveCount(0);
    }
    const akcja = page.locator(poEscape ? '#restoreStateBtn' : '#vildaLcmRestore');
    await expect(akcja).toBeVisible();
    await expect(akcja).toBeEnabled();
    await expect.poll(() => page.evaluate(() => window.__vildaDobRestoreGate.pending())).toBeGreaterThan(0);

    // Dwa odczyty przy zatrzymanym tylko przyjęciu daty. Najpierw w tym
    // samym zadaniu co kliknięcie, następnie po odmalowaniu strony.
    const odczyty = await akcja.evaluate(async button => {
      const odczyt = () => ({
        wybor: sessionStorage.getItem('vildaLoadChoiceV1'),
        pacjent: sessionStorage.getItem('vildaCurrentPatientId'),
        data: window.VildaDobAge.readExactAge(),
        wToku: window.VildaDobAge.restorePending(),
        zapis: window.VildaDataImportExport.getSaveReadiness().reason,
        widoczny: !!document.querySelector('#results')?.checkVisibility({ checkVisibilityCSS: true }),
        centyle: document.querySelector('#whResult')?.innerText.replace(/\s+/g, ' '),
        masa: window.lastWeightPercentile,
        wzrost: window.lastHeightPercentile,
      });
      const potwierdzenie = window.confirm;
      try {
        window.confirm = () => true;
        button.click();
      } finally { window.confirm = potwierdzenie; }
      const odRazu = odczyt();
      await new Promise(resolve => { requestAnimationFrame(() => requestAnimationFrame(resolve)); });
      return [odRazu, odczyt()];
    });
    for (const odczyt of odczyty) {
      expect(odczyt).toMatchObject({
        wybor: 'restore', pacjent: pid, data: wizyta.dokladny, wToku: true, zapis: 'dob-restore-pending',
        widoczny: true,
      });
      expect(odczyt.centyle).toContain(wizyta.centyle);
      expect(odczyt.masa).toBeCloseTo(wizyta.masaWT, 3);
      expect(odczyt.wzrost).toBeCloseTo(wizyta.wzrostHT, 3);
    }
    await expect(page.locator('#vildaLoadChoiceModal')).toHaveCount(0);
    await expect(page.locator('#restoreStateBtn')).toBeHidden();
    await expect(page.locator('#whResult')).toBeVisible();
    expect(await wizyty()).toEqual(zapis);

    // Test nie wywołuje update ani zdarzeń input po przyjęciu daty.
    expect(await page.evaluate(() => window.__vildaDobRestoreGate.release())).toBeGreaterThan(0);
    await expect.poll(() => page.evaluate(() => window.VildaDobAge.restorePending())).toBe(false);
    await expect(page.locator('#whResult')).toBeVisible();
    await expect.poll(() => page.evaluate(() => window.VildaDataImportExport.getSaveReadiness().ready)).toBe(true);
    const wynik = await stan(page, POMIAR_NIEMOWLECIA);
    expect(wynik).toMatchObject({
      age: '0', ageMonths: '0', tygodnie: '4', dob: '19-05-2026', dokladny: wizyta.dokladny,
      centyle: wizyta.centyle, masaWT: wizyta.masaWT, wzrostHT: wizyta.wzrostHT,
    });
    const [masa, wzrost] = await page.evaluate(() => [window.lastWeightPercentile, window.lastHeightPercentile]);
    expect(masa).toBeCloseTo(wizyta.masaWT, 3);
    expect(wzrost).toBeCloseTo(wizyta.wzrostHT, 3);
    await expect.poll(() => page.evaluate(() => window.VildaSaveStatusIndicator.getState())).toBe('saved');
    expect(await wizyty()).toEqual(zapis);
  });
}

test('ponowny zapis odtworzonej wizyty w tym samym miesiącu nie przesuwa doby pomiaru — także po F5 i kolejnym wczytaniu', async ({ page }) => {
  test.setTimeout(240_000);
  // Dziewczynka ur. 01-06-2026, pomiar 11-06-2026 (10. doba, 1 tydzień). Odtworzona i zapisana
  // ponownie 26-06-2026 — nadal 0 ukończonych miesięcy, ale już 25. doba i 3 tygodnie.
  await page.clock.setSystemTime(new Date('2026-06-11T10:00:00Z'));
  await otworz(page);
  const pomiar = { wzrost: 51, masa: 3.6, plec: 'F' };
  const pid = await zapiszPacjenta(page, { lastName: 'Fikcyjna', firstName: 'Testowa', sex: 'F', dobInput: '01-06-2026', height: '51', weight: '3.6' });
  const wizyta = await stan(page, pomiar);
  expect([wizyta.tygodnie, wizyta.dokladny.days]).toEqual(['1', 10]);
  expect(wizyta.centyle).toBe('Waga: 54 centyl Wzrost: 58 centyl');

  await page.evaluate(() => window.clearAllData());
  await page.clock.setSystemTime(new Date('2026-06-26T10:00:00Z'));
  await wczytaj(page, pid, 'odtworz');
  expect(await stan(page, pomiar)).toMatchObject({ tygodnie: '1', dokladny: wizyta.dokladny, centyle: wizyta.centyle });

  // „Zapisz" bez zmian pomiaru (np. po dopisaniu czegoś do wizyty)
  expect(await page.evaluate(async () => Boolean(await window.saveUserData()))).toBe(true);
  await page.waitForTimeout(1500);
  const poZapisie = await stan(page, pomiar);
  expect(poZapisie.tygodnie, 'dotąd 3 — tygodnie z dnia zapisu').toBe('1');
  expect(poZapisie.dokladny).toEqual(wizyta.dokladny);
  expect(poZapisie.centyle, 'dotąd „Waga: 22 centyl Wzrost: 17 centyl"').toBe(wizyta.centyle);
  expect(poZapisie.wzrostHT).toBe(wizyta.wzrostHT);
  expect(await page.evaluate(() => [window.lastLoadedData.user.measuredAtISO, window.lastLoadedData.user.ageWeeks])).toEqual(['2026-06-11', 1]);

  await page.reload({ waitUntil: 'load' });
  // Free montuje formularz po odblokowaniu. Samo pojawienie się wieku
  // nie oznacza jeszcze, że zakończyło się odtwarzanie całej wizyty.
  await page.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaGrowthMode?.free()
    && !document.documentElement.classList.contains('vilda-auth-locked')
    && typeof window.saveUserData === 'function' && window.VildaDobAge && window.VildaDataImportExport);
  expect(await page.evaluate(() => window.VildaDataImportExport.whenInitialMainSessionRestoreSettled()))
    .toMatchObject({ ready: true });
  await page.waitForFunction(() => !window.VildaDobAge.restorePending() &&
    window.VildaSaveStatusIndicator.getCurrentDecision().ready);
  await expect(page.locator('#results')).toContainText('Wzrost: 58 centyl');
  expect(await stan(page, pomiar)).toMatchObject({ tygodnie: '1', dokladny: wizyta.dokladny, centyle: wizyta.centyle });

  // Kolejna wizyta w karcie: ten sam zapis odtworzony jeszcze raz
  await page.evaluate(() => window.clearAllData());
  await page.clock.setSystemTime(new Date('2026-07-20T10:00:00Z'));
  await wczytaj(page, pid, 'odtworz');
  const znowu = await stan(page, pomiar);
  expect(znowu).toMatchObject({ age: '0', ageMonths: '0', tygodnie: '1', dokladny: wizyta.dokladny, centyle: wizyta.centyle });
  expect(znowu.notka).toContain('Pomiar z 11-06-2026 — wiek w dniu pomiaru: 0 lat 0 mies.');
});

test('odtworzona wizyta, potem nowy wzrost i masa: to nowy pomiar — wiek na dziś, jak przed zmianą', async ({ page }) => {
  test.setTimeout(180_000);
  await page.clock.setSystemTime(new Date(ZAPIS));
  await otworz(page);
  const pid = await zapiszPacjenta(page, NASTOLATEK);
  await page.evaluate(() => window.clearAllData());
  await page.clock.setSystemTime(new Date(MIESIAC_POZNIEJ));
  await wczytaj(page, pid, 'odtworz');
  expect((await stan(page, POMIAR_NASTOLATKA)).ageMonths).toBe('10');

  await page.locator('#height').fill('174');
  await page.locator('#weight').fill('61');
  await page.waitForTimeout(800);
  const nowy = await stan(page, { wzrost: 174, masa: 61, plec: 'M' });
  expect([nowy.age, nowy.ageMonths]).toEqual(['16', '11']);
  expect(nowy.notka).toBe('Z kartoteki. Wiek na dzień dzisiejszej wizyty: 16 lat 11 mies. Zmiana daty w Karcie Pacjenta.');
  expect(nowy.dokladny.totalMonths).toBe(203);
  expect(await page.evaluate(() => { const u = window.collectUserData().user; return [u.age, u.ageMonths, u.measuredAtISO]; }))
    .toEqual([16, 11, '2026-07-10']);
});

const glowa = (page, pid) => page.evaluate(async (id) => {
  const r = await window.VildaVault.getPatient(id);
  const s = r.snapshots[0];
  const u = (s.payload && s.payload.user) || {};
  return { snapshotId: s.snapshotId, savedAtISO: s.savedAtISO, age: u.age, ageMonths: u.ageMonths, measuredAtISO: u.measuredAtISO };
}, pid);

test('data pomiaru przeżywa ponowny zapis; Karta „Popraw pomiar", karta porównania i raport podają dzień pomiaru', async ({ page }) => {
  test.setTimeout(240_000);
  await page.clock.setSystemTime(new Date(ZAPIS));
  await otworz(page);
  const pid = await zapiszPacjenta(page, NASTOLATEK);
  expect(await glowa(page, pid), 'wizyta z wiekiem z daty urodzenia zapisuje swój dzień').toMatchObject({ age: 16, ageMonths: 10, measuredAtISO: '2026-06-17' });

  await page.evaluate(() => window.clearAllData());
  await page.clock.setSystemTime(new Date(MIESIAC_POZNIEJ));
  await wczytaj(page, pid, 'odtworz');
  // Raport po wizycie: dzień pomiaru, nie dzisiejszy — formularz liczy wiek właśnie na ten dzień.
  expect(await page.evaluate(() => window.patientReportBuildDateChips().measurementLabel)).toBe('17.06.2026');
  expect(await page.evaluate(async () => Boolean(await window.saveUserData()))).toBe(true);
  await page.waitForTimeout(1500);
  const poZapisie = await glowa(page, pid);
  expect(poZapisie).toMatchObject({ age: 16, ageMonths: 10, measuredAtISO: '2026-06-17' });
  expect(poZapisie.savedAtISO.slice(0, 10), 'migawka zapisana dziś').toBe('2026-07-10');

  // Karta Pacjenta → Historia → „Edytuj" tego pomiaru: data i wiek pomiaru, nie dnia zapisu.
  await page.evaluate(({ id, snap }) => window.VildaAuthUI.showQuickMeasureModal(id, { mode: 'edit', snapshotId: snap, rowValues: { ageMonths: 202, height: 172, weight: 60 } }), { id: pid, snap: poZapisie.snapshotId });
  const okno = page.locator('.vilda-quick-measure-overlay');
  await expect(okno).toBeVisible();
  await expect(okno.locator('input[type="date"]')).toHaveValue('2026-06-17');
  await expect(okno).toContainText('16 lat 10 mies.');
  await page.evaluate(() => document.querySelectorAll('.vilda-quick-measure-overlay').forEach((el) => el.remove()));

  // Kolejna wizyta („Nowy pomiar"): karta porównania podaje dzień poprzedniego POMIARU.
  await page.evaluate(() => window.clearAllData());
  await page.clock.setSystemTime(new Date('2026-09-01T10:00:00Z'));
  await wczytaj(page, pid, 'nowy');
  await expect.poll(() => page.evaluate(() => [...document.querySelectorAll('#prevSummaryCard .porownanie-chip')].map((c) => c.textContent.trim())), { timeout: 10000 })
    .toContain('Poprzedni pomiar: 17 czerwca 2026');
});

/* Przejście na inną stronę konta testowego (fikcyjne hasło z tego pliku): po nawigacji sejf bywa
   zablokowany, a odblokowanie wymaga przeładowania strony. */
async function przejdz(page, url) {
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.VildaVault));
  await page.waitForTimeout(800);
  const zablokowany = await page.evaluate(async (pw) => {
    if (window.VildaVault.isUnlocked()) return false;
    const konta = await window.VildaVault.listUsers();
    await window.VildaVault.unlockUser(konta[0].userId, pw);
    return true;
  }, HASLO);
  if (zablokowany) await page.reload({ waitUntil: 'load' });
}

async function zapiszPoPowrocieZKlirensu(page, pid) {
  const przed = await glowa(page, pid);
  expect(await page.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBe(pid);
  expect(await page.evaluate(() => window.saveUserData()), 'samodzielny Klirens nie zapisuje wizyty').toBeNull();
  expect(await glowa(page, pid), 'odmowa zapisu zachowuje migawkę pacjenta').toEqual(przed);

  await przejdz(page, '/index.html');
  await gotowa(page);
  await expect(page.locator('#height')).toBeVisible();
  expect(await page.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBe(pid);
  expect(await page.evaluate(() => window.collectUserData().user.measuredAtISO)).toBe('2026-06-03');
  await expect.poll(() => page.evaluate(() => window.VildaSaveStatusIndicator.getCurrentDecision().ready)).toBe(true);
  await page.locator('#heartRate').fill('120');
  await page.getByRole('button', { name: 'Zapisz dane bieżącego formularza' }).click();
  await expect.poll(() => glowa(page, pid)).toMatchObject({
    savedAtISO: expect.stringMatching(/^2026-06-28T/), measuredAtISO: '2026-06-03', age: 0, ageMonths: 4,
  });
  const rekord = await page.evaluate(async id => (await window.VildaVault.getPatient(id)).snapshots[0].payload.bp.heartRate, pid);
  expect(Number(rekord), 'ten sam pacjent ma również nowo wpisane tętno').toBe(120);
}

test('po odtworzeniu w Klirensie formularz wizyty zapisuje pierwotną datę pomiaru', async ({ page }) => {
  test.setTimeout(300_000);
  // Chłopiec ur. 01-02-2026, pomiar 03-06-2026 (122. doba, 4 mies.).
  await page.clock.setSystemTime(new Date('2026-06-03T10:00:00Z'));
  await otworz(page);
  const pomiar = { wzrost: 63.5, masa: 6.9, plec: 'M' };
  const pid = await zapiszPacjenta(page, { lastName: 'Fikcyjny', firstName: 'Klirensowy', sex: 'M', dobInput: '01-02-2026', height: '63.5', weight: '6.9' });
  const wizyta = await stan(page, pomiar);
  expect(wizyta.dokladny.days).toBe(122);
  await page.evaluate(() => window.clearAllData());

  // 28-06: ta sama wizyta odtworzona na stronie klirensu, zapisana po powrocie do formularza.
  await page.clock.setSystemTime(new Date('2026-06-28T10:00:00Z'));
  await przejdz(page, '/kalkulator-klirens.html');
  await page.waitForFunction(() => Boolean(window.VildaVault) && window.VildaVault.isUnlocked()
    && !document.documentElement.classList.contains('vilda-auth-locked') && Boolean(window.VildaAuthUI), null, { timeout: 30000 });
  await page.waitForTimeout(1500);
  // P-ODTWORZ-WIEK-2 (G5): moduł działa tu jako samo API dla kolektora — bez pola daty urodzenia.
  expect(await page.evaluate(() => [typeof window.VildaDobAge, Boolean(document.getElementById('dobInput'))]), 'strona klirensu: API modułu daty, bez pola')
    .toEqual(['object', false]);
  await page.evaluate((id) => window.VildaAuthUI.showPatientCard(id, (r) => { if (r) window.applyLoadedData(r); }, null), pid);
  const wczytajBtn = page.getByRole('button', { name: 'Wczytaj tego pacjenta' });
  await expect(wczytajBtn).toBeVisible({ timeout: 15000 });
  await expect.poll(() => page.evaluate(() => window.VildaSaveStatusIndicator.getCurrentDecision().ready)).toBe(true);
  await wczytajBtn.click();
  await page.waitForTimeout(1500);
  await page.evaluate(() => { window.confirm = () => true; window.restoreLoadedState(); });
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => window.sessionStorage.getItem('vildaLoadChoiceV1'))).toBe('restore');
  expect(await page.evaluate(() => window.collectUserData().user.measuredAtISO), 'dotąd zapis z klirensu gubił datę').toBe('2026-06-03');
  await zapiszPoPowrocieZKlirensu(page, pid);

  // 20-07: ta sama wizyta w formularzu głównym — doba pomiaru 03-06, nie dzień ponownego zapisu.
  await page.clock.setSystemTime(new Date('2026-07-20T10:00:00Z'));
  await przejdz(page, '/index.html');
  await gotowa(page);
  await page.evaluate(() => window.clearAllData());
  await wczytaj(page, pid, 'odtworz');
  const znowu = await stan(page, pomiar);
  expect(znowu.dokladny).toEqual(wizyta.dokladny);
  expect(znowu.centyle).toBe(wizyta.centyle);
  expect(znowu.notka).toContain('Pomiar z 03-06-2026');
});

/* Powłoka app.html: DocPro w ramce dostaje stan z panelu Start (vilda:persist-restored). */
async function ramka(page, tytul) {
  await page.waitForFunction((n) => {
    const f = [...document.querySelectorAll('iframe.app-pane')].find((x) => x.title === n);
    return Boolean(f && f.contentWindow && f.contentWindow.VildaVault);
  }, tytul, { timeout: 30000 });
  const uchwyt = await page.$(`iframe.app-pane[title="${tytul}"]`);
  return uchwyt.contentFrame();
}

test('powłoka: „Odtwórz zapis" na Start i przejście na DocPro — DocPro też w wieku pomiaru', async ({ page }) => {
  test.setTimeout(240_000);
  await page.clock.setSystemTime(new Date(ZAPIS));
  await page.addInitScript(() => {
    try { window.localStorage.setItem('vilda-terms-accepted-v1', JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() })); } catch (_) { /* brak storage */ }
  });
  await page.goto('/app.html', { waitUntil: 'load' });
  let start = await ramka(page, 'Start');
  await start.evaluate(async (pw) => window.VildaVault.createUser(pw, { label: 'e2e', iterations: 10000 }), HASLO);
  await page.reload({ waitUntil: 'load' });
  start = await ramka(page, 'Start');
  await gotowa(start);
  const pid = await zapiszPacjenta(start, NASTOLATEK);
  await start.evaluate(() => window.clearAllData());

  start = await zalogujPoSkokuZegara(page);
  await odrzucZgodeAnalityki(page);
  await wczytaj(start, pid, 'odtworz');
  await expect.poll(() => start.evaluate(() => [document.getElementById('age').value, document.getElementById('ageMonths').value])).toEqual(['16', '10']);

  await page.evaluate(() => window.VildaShell.navigate('docpro'));
  const docpro = await ramka(page, 'DocPro');
  await expect.poll(() => docpro.evaluate(() => [
    document.getElementById('dobInput').value, document.getElementById('age').value, document.getElementById('ageMonths').value, document.getElementById('dobNote').textContent,
  ]), { timeout: 15000, message: 'DocPro: data z kartoteki i wiek pomiaru' }).toEqual(['20-07-2009', '16', '10', NOTKA_ODTWORZENIA]);
  // Start nic nie traci po przełączeniu.
  expect(await start.evaluate(() => [document.getElementById('age').value, document.getElementById('ageMonths').value])).toEqual(['16', '10']);
});

/* ------------------------------------------------------------------------------------------
 * P-ODTWORZ-WIEK-2 (trzeci przegląd adwersaryjny po #589). Każdy scenariusz zmierzony
 * czerwony na origin/audyt 3676f0d; wartości „dotąd" w komunikatach to wyniki z bazy.
 * ---------------------------------------------------------------------------------------- */

const stanZapisu = (page) => page.evaluate(() => window.VildaSaveStatusIndicator.getState());

async function zgodneCentyleIDane(page, pomiar) {
  const wynik = await stan(page, pomiar);
  expect(wynik.dokladny).toMatchObject({ totalMonths: 203, days: 6208, exactMonths: 203.95893223819303 });
  expect(wynik.wzrostHT).toBe(29.2082);
  expect(wynik.masaWT).toBe(32.5085);
  expect(wynik.centyle, 'DOM po odtworzeniu DOB zgadza się ze świeżą funkcją produkcyjną')
    .toBe(`Waga: ${Math.round(wynik.masaWT)} centyl Wzrost: ${Math.round(wynik.wzrostHT)} centyl`);
  const globals = await page.evaluate(() => [window.lastWeightPercentile, window.lastHeightPercentile]);
  expect(globals[0]).toBeCloseTo(wynik.masaWT, 3);
  expect(globals[1]).toBeCloseTo(wynik.wzrostHT, 3);
  expect([wynik.age, wynik.ageMonths]).toEqual(['16', '11']);
  const { dane, tekst } = await page.evaluate(() => {
    const rekord = window.collectUserData();
    return { dane: rekord.user, tekst: window.VildaPatientSummaryCopy.buildSummaryTextFromPayload(rekord) };
  });
  expect(dane).toMatchObject({ dobISO: '2009-07-20', age: 16, ageMonths: 11, measuredAtISO: '2026-07-19', height: 174, weight: 62 });
  expect(tekst).toMatch(/Waga:[^\n]*33 centyl/);
  expect(tekst).toMatch(/Wzrost:[^\n]*29 centyl/);
}

async function zgodneCentylePoPrzyjeciuDob(page, pomiar) {
  await expect.poll(() => page.evaluate(() => window.VildaDobAge.restorePending())).toBe(false);
  await zgodneCentyleIDane(page, pomiar);
  await expect.poll(() => page.evaluate(() => window.VildaDataImportExport.getSaveReadiness().ready)).toBe(true);
  // Przyjęcie DOB i publikacja stanu zapisu kończą się osobno. Czekamy na
  // gotową decyzję; poniższa asercja nadal wykrywa niepoprawny stan „dirty”.
  await expect.poll(() => page.evaluate(() => window.VildaSaveStatusIndicator.getCurrentDecision().ready)).toBe(true);
  await expect.poll(() => stanZapisu(page)).not.toBe('hidden');
  expect(await stanZapisu(page), 'przyjęcie kontekstu DOB nie jest edycją pomiaru').toBe('saved');
}

for (const odtworzenie of ['rekord', 'sesja po F5']) {
  test(`regresja: opóźnione przyjęcie DOB odświeża centyle przy niezmienionych latach/miesiącach — ${odtworzenie}`, async ({ page }) => {
    test.setTimeout(240_000);
    await page.addInitScript(prepareDobRestoreGate);
    await page.clock.setSystemTime(new Date(ZAPIS));
    await otworz(page);
    const pid = await zapiszPacjenta(page, NASTOLATEK);
    await page.evaluate(() => window.clearAllData());
    await page.clock.setSystemTime(new Date('2026-07-19T21:55:00Z'));
    await wczytaj(page, pid, 'nowy');
    await page.locator('#height').fill('174');
    await page.locator('#weight').fill('62');
    await page.waitForTimeout(1000);
    expect(await page.evaluate(async () => Boolean(await window.saveUserData()))).toBe(true);
    await expect.poll(() => stanZapisu(page)).toBe('saved');
    const pomiar = { wzrost: 174, masa: 62, plec: 'M' };
    await zgodneCentylePoPrzyjeciuDob(page, pomiar);

    await page.clock.setSystemTime(new Date('2026-07-19T22:03:00Z'));
    await page.locator('#weight').fill('62');
    await expect.poll(() => stanZapisu(page)).toBe('saved');
    const zapisPrzed = await page.evaluate(async (id) => window.VildaVault.getPatient(id), pid);

    if (odtworzenie === 'rekord') {
      // Zatrzymujemy wyłącznie przyjmijIOglos. Potwierdzone odtworzenie
      // zna już datę pomiaru, mimo że zapis musi jeszcze zaczekać.
      await page.evaluate(() => {
        window.clearAllData();
        window.__vildaDobRestoreGate.pause();
      });
      await wczytaj(page, pid, 'odtworz');
      await expect.poll(() => page.evaluate(() => window.__vildaDobRestoreGate.pending())).toBeGreaterThan(0);
      expect(await page.evaluate(() => window.VildaDataImportExport.getSaveReadiness()))
        .toMatchObject({ ready: false, reason: 'dob-restore-pending' });
      await zgodneCentyleIDane(page, pomiar);
    } else {
      // Dokładnie ścieżka R1/G4: zapisana wizyta „Nowy pomiar”, ta sama masa po
      // północy i F5. Bramka opóźnia produkcyjne callbacki; synchroniczne
      // setFromSession/session-recalc zachowują swój zwykły kontrakt.
      await page.evaluate(() => window.__vildaDobRestoreGate.pause());
      await page.reload({ waitUntil: 'load' });
      await gotowa(page);
      await expect.poll(() => page.evaluate(() => window.__vildaDobRestoreGate.pending())).toBeGreaterThan(0);
      const sesjaPrzedCallbackiem = await stan(page, pomiar);
      expect([sesjaPrzedCallbackiem.age, sesjaPrzedCallbackiem.ageMonths]).toEqual(['16', '11']);
    }
    expect(await page.evaluate(() => window.__vildaDobRestoreGate.release())).toBeGreaterThan(0);
    // Nie wywołujemy update ani input po zwolnieniu: widok musi odświeżyć produkcja.
    await zgodneCentylePoPrzyjeciuDob(page, pomiar);
    expect(await page.evaluate(async (id) => window.VildaVault.getPatient(id), pid), 'samo przeliczenie nie zmienia zapisanej historii')
      .toEqual(zapisPrzed);

    // Rzeczywiście nowa masa kończy odtworzoną wizytę i rozpoczyna pomiar po urodzinach.
    await page.locator('#weight').fill('63');
    await expect.poll(() => page.evaluate(() => { const u = window.collectUserData().user; return [u.age, u.ageMonths, u.measuredAtISO]; }))
      .toEqual([17, 0, '2026-07-20']);
    await expect.poll(() => stanZapisu(page)).toBe('dirty');
  });
}

test('R1/G4: wizyta „Nowy pomiar" zapisana przed północą — po północy i po F5 nadal ta sama wizyta, bez „Niezapisanych zmian"', async ({ page }) => {
  test.setTimeout(240_000);
  await page.clock.setSystemTime(new Date(ZAPIS));
  await otworz(page);
  const pid = await zapiszPacjenta(page, NASTOLATEK);
  await page.evaluate(() => window.clearAllData());

  // 19-07-2026, 23:55 w Warszawie: dzień przed 17. urodzinami (ur. 20-07-2009).
  await page.clock.setSystemTime(new Date('2026-07-19T21:55:00Z'));
  await wczytaj(page, pid, 'nowy');
  await page.locator('#height').fill('174');
  await page.locator('#weight').fill('62');
  await page.waitForTimeout(1000);
  expect(await page.evaluate(async () => Boolean(await window.saveUserData()))).toBe(true);
  await page.waitForTimeout(1500);
  const pomiar = { wzrost: 174, masa: 62, plec: 'M' };
  const wizyta = await stan(page, pomiar);
  expect([wizyta.age, wizyta.ageMonths]).toEqual(['16', '11']);
  expect(await stanZapisu(page)).toBe('saved');
  expect(await page.evaluate(() => [window.sessionStorage.getItem('vildaLoadChoiceV1'), window.lastLoadedData.user.measuredAtISO]))
    .toEqual(['new', '2026-07-19']);

  // 00:03 następnego dnia, karta nadal otwarta: lekarz tylko przepisuje tę samą masę.
  await page.clock.setSystemTime(new Date('2026-07-19T22:03:00Z'));
  await page.locator('#weight').fill('62');
  await page.waitForTimeout(1500);
  expect(await stanZapisu(page), 'dotąd „dirty" — data pomiaru przeskakiwała na 20-07').toBe('saved');
  expect(await page.evaluate(() => { const u = window.collectUserData().user; return [u.age, u.ageMonths, u.measuredAtISO]; }))
    .toEqual([16, 11, '2026-07-19']);

  // F5 po północy: zapisana wizyta pokazuje wiek w dniu pomiaru.
  const historyczna = await page.evaluate(async id => (await VildaVault.getPatient(id)).snapshots[0], pid);
  await page.evaluate(() => sessionStorage.setItem('e2e-opoznij-glowna-sesje', '1'));
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('e2e-opoznij-glowna-sesje')) return;
    sessionStorage.removeItem('e2e-opoznij-glowna-sesje');
    // Zatrzymaj wyłącznie start pełnej sesji. Zegar, uwierzytelnienie, zwykłe
    // odtworzenie pól, RAF interfejsu i faktyczne callbacki aplikacji działają.
    Object.defineProperty(window, 'vildaAppOnReady', {
      configurable: true,
      set(original) {
        Object.defineProperty(window, 'vildaAppOnReady', {
          configurable: true, writable: true,
          value(name, callback, ...args) {
            if (name !== 'app:main-session-restore-init') return original.call(this, name, callback, ...args);
            return original.call(this, name, () => { window.__e2ePrzywrocSesje = callback; }, ...args);
          },
        });
      },
    });
  });
  await page.reload({ waitUntil: 'load' });
  await gotowa(page);
  await page.waitForFunction(() => typeof window.__e2ePrzywrocSesje === 'function');

  const poF5 = await stan(page, pomiar);
  expect([poF5.age, poF5.ageMonths], 'dotąd 17/0 — wiek z nowego dnia').toEqual(['16', '11']);
  expect(poF5.notka).toContain('Pomiar z 19-07-2026 — wiek w dniu pomiaru: 16 lat 11 mies. (aktualnie pacjent ma 17 lat 0 mies.)');
  expect(poF5.dokladny).toEqual(wizyta.dokladny);
  expect(poF5.centyle).toBe(wizyta.centyle);
  expect(await page.evaluate(() => window.collectUserData().user.measuredAtISO), 'dotąd 2026-07-20').toBe('2026-07-19');

  // KONTROLA: nowe wartości to już nowy pomiar — wiek i data na dziś.
  await page.locator('#weight').fill('63');
  await page.evaluate(() => window.__e2ePrzywrocSesje());
  await expect.poll(() => stanZapisu(page)).toBe('dirty');
  await expect(page.locator('#weight')).toHaveValue('63');
  expect(await page.evaluate(() => { const u = window.collectUserData().user; return [u.age, u.ageMonths, u.measuredAtISO]; }))
    .toEqual([17, 0, '2026-07-20']);

  // Drugi F5 przed zapisem ma odtworzyć edycję lekarza jako bieżący szkic.
  await page.reload({ waitUntil: 'load' });
  await gotowa(page);
  await expect.poll(() => stanZapisu(page)).toBe('dirty');
  await expect(page.locator('#weight')).toHaveValue('63');
  await page.locator('aside.sidebar-v2 #saveDataBtnSidebar').click();
  await expect.poll(() => glowa(page, pid)).toMatchObject({ age: 17, ageMonths: 0, measuredAtISO: '2026-07-20' });
  const migawki = await page.evaluate(async id => (await VildaVault.getPatient(id)).snapshots, pid);
  expect(migawki[0].snapshotId).not.toBe(historyczna.snapshotId);
  expect(migawki[0].payload.user).toMatchObject({ height: 174, weight: 63 });
  expect(migawki.find(m => m.snapshotId === historyczna.snapshotId)?.payload).toEqual(historyczna.payload);
  expect(historyczna.payload.user).toMatchObject({ height: 174, weight: 62, age: 16, ageMonths: 11, measuredAtISO: '2026-07-19' });

  await page.reload({ waitUntil: 'load' });
  await gotowa(page);
  await expect.poll(() => stanZapisu(page)).toBe('saved');
  await expect(page.locator('#weight')).toHaveValue('63');
  expect(await page.evaluate(() => { const u = window.collectUserData().user; return [u.age, u.ageMonths, u.measuredAtISO]; }))
    .toEqual([17, 0, '2026-07-20']);
});

test('R0: usunięcie bieżącego pomiaru w Karcie — awansowana wizyta wraca ze swoją datą pomiaru, nie z datą usuniętej', async ({ page }) => {
  test.setTimeout(240_000);
  // Wizyta 1: 10-05-2026, 16 lat 9 mies., 170 cm / 58 kg.
  await page.clock.setSystemTime(new Date('2026-05-10T10:00:00Z'));
  await otworz(page);
  const pid = await zapiszPacjenta(page, { ...NASTOLATEK, height: '170', weight: '58' });
  expect(await glowa(page, pid)).toMatchObject({ age: 16, ageMonths: 9, measuredAtISO: '2026-05-10' });
  await page.evaluate(() => window.clearAllData());

  // Wizyta 2: 17-06-2026 przez „Nowy pomiar" — błędna, lekarz ją usuwa.
  await page.clock.setSystemTime(new Date(ZAPIS));
  await wczytaj(page, pid, 'nowy');
  await page.locator('#height').fill('172');
  await page.locator('#weight').fill('60');
  await page.waitForTimeout(1000);
  expect(await page.evaluate(async () => Boolean(await window.saveUserData()))).toBe(true);
  await page.waitForTimeout(1500);
  expect(await glowa(page, pid)).toMatchObject({ age: 16, ageMonths: 10, measuredAtISO: '2026-06-17' });
  await page.evaluate(() => window.clearAllData());

  await page.evaluate(async (id) => window.VildaVault.deleteMeasurementRow(id, { key: '202|172.00|60.00' }), pid);
  const poUsunieciu = await page.evaluate(async (id) => {
    const r = await window.VildaVault.getPatient(id);
    const p = r.snapshots[0].payload;
    return { age: p.user.age, ageMonths: p.user.ageMonths, height: p.user.height, weight: p.user.weight, measuredAtISO: p.user.measuredAtISO, ts: p.timestampISO };
  }, pid);
  expect(poUsunieciu).toMatchObject({ age: 16, ageMonths: 9, height: 170, weight: 58 });
  expect(poUsunieciu.measuredAtISO, 'dotąd 2026-06-17 — data usuniętej wizyty').toBe('2026-05-10');
  expect(poUsunieciu.ts.slice(0, 10)).toBe('2026-05-10');

  // „Odtwórz zapis" miesiąc później: wizyta z 10-05, nie z 17-06.
  await page.clock.setSystemTime(new Date(MIESIAC_POZNIEJ));
  await wczytaj(page, pid, 'odtworz');
  const odtworzony = await stan(page, { wzrost: 170, masa: 58, plec: 'M' });
  expect([odtworzony.age, odtworzony.ageMonths]).toEqual(['16', '9']);
  expect(odtworzony.notka).toContain('Pomiar z 10-05-2026 — wiek w dniu pomiaru: 16 lat 9 mies.');
  expect(await page.evaluate(() => window.collectUserData().user.measuredAtISO)).toBe('2026-05-10');
});

test('G2: ponowny zapis odtworzonej wizyty bez daty urodzenia nie przesuwa dnia pomiaru', async ({ page }) => {
  test.setTimeout(240_000);
  // 03-06-2026: chłopiec bez daty urodzenia, wiek wpisany ręcznie 0 lat 4 mies.
  await page.clock.setSystemTime(new Date('2026-06-03T10:00:00Z'));
  await otworz(page);
  const pid = await zapiszPacjenta(page, { lastName: 'Fikcyjny', firstName: 'Bezdaty', sex: 'M', age: '0', ageMonths: '4', height: '63.5', weight: '6.9' });
  const pierwsza = await page.evaluate(async (id) => (await window.VildaVault.getPatient(id)).snapshots[0].payload.timestampISO, pid);
  expect(pierwsza.slice(0, 10)).toBe('2026-06-03');
  await page.evaluate(() => window.clearAllData());

  // 28-06: ta sama wizyta odtworzona i zapisana ponownie (np. po dopisaniu ciśnienia).
  await page.clock.setSystemTime(new Date('2026-06-28T10:00:00Z'));
  await wczytaj(page, pid, 'odtworz');
  expect(await page.evaluate(async () => Boolean(await window.saveUserData()))).toBe(true);
  await page.waitForTimeout(1500);
  const glowaPoZapisie = await page.evaluate(async (id) => { const s = (await window.VildaVault.getPatient(id)).snapshots[0]; return { ts: s.payload.timestampISO, savedAtISO: s.savedAtISO, m: s.payload.user.measuredAtISO }; }, pid);
  expect(glowaPoZapisie.ts, 'dotąd 2026-06-28 — dzień pomiaru szedł za dniem zapisu').toBe(pierwsza);
  expect(glowaPoZapisie.savedAtISO.slice(0, 10), 'wersja zapisana dziś').toBe('2026-06-28');
  expect(glowaPoZapisie.m, 'bez daty urodzenia data pomiaru nie jest pewna').toBeUndefined();
  await page.evaluate(() => window.clearAllData());

  // 20-07: odtworzenie i dopisana data urodzenia 01-02-2026 — dokładny wiek z 03-06 (122. doba).
  await page.clock.setSystemTime(new Date('2026-07-20T10:00:00Z'));
  await wczytaj(page, pid, 'odtworz');
  await page.locator('#dobInput').fill('01-02-2026');
  await page.locator('#dobInput').dispatchEvent('change');
  await page.waitForTimeout(1000);
  const dokladny = await page.evaluate(() => window.VildaDobAge.readExactAge());
  expect(dokladny && dokladny.days, 'dotąd 147 — doba z dnia ponownego zapisu').toBe(122);
  expect(await page.evaluate(() => window.patientReportBuildDateChips().measurementLabel)).toBe('03.06.2026');

  // P-ODTWORZ-WIEK-3: ścieżka zapasowa kolektora (strona bez modułu daty urodzenia) też zachowuje
  // timestampISO niezmienionej zapisanej wizyty; nowa masa to nowy pomiar ze świeżym znacznikiem czasu.
  const zapasowa = await page.evaluate(() => {
    delete window.VildaDobAge;
    const przed = window.collectUserData().timestampISO;
    const masa = document.getElementById('weight');
    masa.value = '7.1';
    masa.dispatchEvent(new Event('input', { bubbles: true }));
    return [przed, window.collectUserData().timestampISO];
  });
  expect(zapasowa[0], 'bez modułu: timestampISO rekordu').toBe(pierwsza);
  expect(zapasowa[1].slice(0, 10), 'nowa masa: świeży timestampISO').toBe('2026-07-20');
});

test('G5: wizyta sprzed wdrożenia (bez measuredAtISO) zachowuje dzień pomiaru po odtworzeniu w Klirensie i zapisie w formularzu wizyty', async ({ page }) => {
  test.setTimeout(300_000);
  // 03-06-2026: zapis jak przed #589 — rekord bez user.measuredAtISO.
  await page.clock.setSystemTime(new Date('2026-06-03T10:00:00Z'));
  await otworz(page);
  await page.evaluate(() => { window.VildaDobAge.readMeasuredAtISO = () => null; });
  const pomiar = { wzrost: 63.5, masa: 6.9, plec: 'M' };
  const pid = await zapiszPacjenta(page, { lastName: 'Fikcyjny', firstName: 'Archiwalny', sex: 'M', dobInput: '01-02-2026', height: '63.5', weight: '6.9' });
  const wizyta = await stan(page, pomiar);
  expect(wizyta.dokladny.days).toBe(122);
  expect(await glowa(page, pid)).toMatchObject({ age: 0, ageMonths: 4, measuredAtISO: undefined });
  await page.evaluate(() => window.clearAllData());

  // 28-06: stary zapis odtworzony w Klirensie, następnie zapisany w formularzu wizyty.
  await page.clock.setSystemTime(new Date('2026-06-28T10:00:00Z'));
  await przejdz(page, '/kalkulator-klirens.html');
  await page.waitForFunction(() => Boolean(window.VildaVault) && window.VildaVault.isUnlocked()
    && !document.documentElement.classList.contains('vilda-auth-locked') && Boolean(window.VildaAuthUI), null, { timeout: 30000 });
  await page.waitForTimeout(1500);
  await page.evaluate((id) => window.VildaAuthUI.showPatientCard(id, (r) => { if (r) window.applyLoadedData(r); }, null), pid);
  const wczytajBtn = page.getByRole('button', { name: 'Wczytaj tego pacjenta' });
  await expect(wczytajBtn).toBeVisible({ timeout: 15000 });
  await expect.poll(() => page.evaluate(() => window.VildaSaveStatusIndicator.getCurrentDecision().ready)).toBe(true);
  await wczytajBtn.click();
  await page.waitForTimeout(1500);
  await page.evaluate(() => { window.confirm = () => true; window.restoreLoadedState(); });
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => window.collectUserData().user.measuredAtISO), 'dotąd brak daty i świeży timestampISO').toBe('2026-06-03');
  await zapiszPoPowrocieZKlirensu(page, pid);

  // 20-07: formularz główny — doba pomiaru 03-06 (122.), nie 28-06 (147.).
  await page.clock.setSystemTime(new Date('2026-07-20T10:00:00Z'));
  await przejdz(page, '/index.html');
  await gotowa(page);
  await page.evaluate(() => window.clearAllData());
  await wczytaj(page, pid, 'odtworz');
  const znowu = await stan(page, pomiar);
  expect(znowu.dokladny, 'dotąd 147. doba').toEqual(wizyta.dokladny);
  expect(znowu.centyle, 'dotąd „Waga: 26 centyl Wzrost: 16 centyl"').toBe(wizyta.centyle);
  expect(znowu.notka).toContain('Pomiar z 03-06-2026');
});

test('G3/G6: poprawka odtworzonej wizyty w Karcie („Historia → Edytuj") trafia do formularza — wiek, data i centyle nadal z dnia pomiaru', async ({ page }) => {
  test.setTimeout(240_000);
  await page.clock.setSystemTime(new Date(ZAPIS));
  await otworz(page);
  const pid = await zapiszPacjenta(page, NASTOLATEK);
  await page.evaluate(() => window.clearAllData());
  await page.clock.setSystemTime(new Date(MIESIAC_POZNIEJ));
  await wczytaj(page, pid, 'odtworz');
  expect((await stan(page, POMIAR_NASTOLATKA)).ageMonths).toBe('10');

  // Literówka we wzroście poprawiona w Karcie: 172 → 172,5 (data pomiaru bez zmian).
  const snap = (await glowa(page, pid)).snapshotId;
  await page.evaluate(({ id, s }) => window.VildaAuthUI.showQuickMeasureModal(id, {
    mode: 'edit', snapshotId: s, rowRef: { uid: null, key: '202|172.00|60.00' }, rowValues: { ageMonths: 202, height: 172, weight: 60 },
  }), { id: pid, s: snap });
  const okno = page.locator('.vilda-quick-measure-overlay');
  await expect(okno).toBeVisible();
  await expect(okno.locator('input[type="date"]')).toHaveValue('2026-06-17');
  // Pola okna korekty są puste, stara wartość stoi w podpowiedzi (placeholder); okno wymaga obu.
  await okno.getByRole('textbox', { name: '172', exact: true }).fill('172.5');
  await okno.getByRole('textbox', { name: '60', exact: true }).fill('60');
  // Pisanie w oknie Karty samo podnosi globalną flagę edycji (słuchacz input/change w app.js, bez
  // zmian tutaj; „change" pada przy utracie fokusu). Po nim zerujemy flagę, by sprawdzić, że wpis
  // poprawki do formularza głównego jej nie podnosi.
  await page.keyboard.press('Tab');
  await page.evaluate(() => { window.hasUserModifiedAfterLoad = false; });
  await okno.getByRole('button', { name: 'Zapisz korektę' }).click();
  await expect(okno).toHaveCount(0, { timeout: 15000 });
  await page.waitForTimeout(2000);

  const poprawiony = await stan(page, { wzrost: 172.5, masa: 60, plec: 'M' });
  expect(await page.evaluate(() => document.getElementById('height').value), 'dotąd 172 — formularz zostawał przy starej wartości').toBe('172.5');
  expect([poprawiony.age, poprawiony.ageMonths], 'dotąd 16/11 — wiek na dziś').toEqual(['16', '10']);
  expect(poprawiony.notka).toContain('Pomiar z 17-06-2026 — wiek w dniu pomiaru: 16 lat 10 mies.');
  expect(await page.evaluate(() => { const u = window.collectUserData().user; return [u.height, u.age, u.ageMonths, u.measuredAtISO]; }), 'dotąd [172, 16, 11, "2026-07-10"]')
    .toEqual([172.5, 16, 10, '2026-06-17']);
  expect(await page.evaluate(() => window.hasUserModifiedAfterLoad), 'wpis programowy to nie edycja lekarza').toBeFalsy();
  // „Zapisz" z formularza nie cofa poprawki z Karty i nie stempluje dzisiejszej daty.
  expect(await page.evaluate(async () => Boolean(await window.saveUserData()))).toBe(true);
  await page.waitForTimeout(1500);
  expect(await page.evaluate(async (id) => { const u = (await window.VildaVault.getPatient(id)).snapshots[0].payload.user; return [u.height, u.age, u.ageMonths, u.measuredAtISO]; }, pid),
    'dotąd [172, 16, 11, "2026-07-10"]').toEqual([172.5, 16, 10, '2026-06-17']);

  // Po F5 to samo.
  await page.reload({ waitUntil: 'load' });
  await gotowa(page);
  expect(await page.evaluate(() => [document.getElementById('height').value, document.getElementById('age').value, document.getElementById('ageMonths').value]))
    .toEqual(['172.5', '16', '10']);
});

/* ------------------------------------------------------------------------------------------
 * P-ODTWORZ-WIEK-3 (przegląd adwersaryjny scalonego #592). Dane wyłącznie FIKCYJNE.
 * ---------------------------------------------------------------------------------------- */

test('P-ODTWORZ-WIEK-3: powłoka — poprawka w Karcie na Start dochodzi do DocPro; zapis z DocPro jej nie cofa', async ({ page }) => {
  test.setTimeout(300_000);
  await page.clock.setSystemTime(new Date(ZAPIS));
  await page.addInitScript(() => {
    try { window.localStorage.setItem('vilda-terms-accepted-v1', JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() })); } catch (_) { /* brak storage */ }
  });
  await page.goto('/app.html', { waitUntil: 'load' });
  let start = await ramka(page, 'Start');
  await start.evaluate(async (pw) => window.VildaVault.createUser(pw, { label: 'e2e', iterations: 10000 }), HASLO);
  await page.reload({ waitUntil: 'load' });
  start = await ramka(page, 'Start');
  await gotowa(start);
  const pid = await zapiszPacjenta(start, NASTOLATEK);
  await start.evaluate(() => window.clearAllData());

  start = await zalogujPoSkokuZegara(page);
  await odrzucZgodeAnalityki(page);
  await wczytaj(start, pid, 'odtworz');
  // DocPro otwarty przed poprawką i widoczny dłużej niż ok. 3,2 s — wtedy custom-fixes.js rozsyła
  // jego pola i własne lustro DocPro trzyma stare wartości. Dopiero w takim tempie (realnym dla
  // lekarza) błąd był widoczny; szybkie przełączenie dawało przypadkiem dobry wynik.
  await page.evaluate(() => window.VildaShell.navigate('docpro'));
  const docpro = await ramka(page, 'DocPro');
  await page.waitForTimeout(4000);
  expect(await docpro.evaluate(() => [document.getElementById('height').value, document.getElementById('ageMonths').value])).toEqual(['172', '10']);
  await page.evaluate(() => window.VildaShell.navigate('start'));
  await page.waitForTimeout(1500);

  // Karta na Start: „Historia → Edytuj", wzrost 172 → 172,5, data bez zmian.
  const snap = (await glowa(start, pid)).snapshotId;
  await start.evaluate(({ id, s }) => window.VildaAuthUI.showQuickMeasureModal(id, {
    mode: 'edit', snapshotId: s, rowRef: { uid: null, key: '202|172.00|60.00' }, rowValues: { ageMonths: 202, height: 172, weight: 60 },
  }), { id: pid, s: snap });
  const okno = start.locator('.vilda-quick-measure-overlay');
  await expect(okno).toBeVisible();
  await okno.getByRole('textbox', { name: '172', exact: true }).fill('172.5');
  await okno.getByRole('textbox', { name: '60', exact: true }).fill('60');
  await okno.getByRole('button', { name: 'Zapisz korektę' }).click();
  await expect(okno).toHaveCount(0, { timeout: 15000 });
  await expect.poll(() => start.evaluate(() => [document.getElementById('height').value, document.getElementById('ageMonths').value]), { timeout: 10000 })
    .toEqual(['172.5', '10']);
  await page.waitForTimeout(3000);

  // Stan DocPro PO ustaleniu się (4 s), nie pierwsza chwilowa wartość.
  await page.evaluate(() => window.VildaShell.navigate('docpro'));
  await page.waitForTimeout(4000);
  const bezCofnieciaKorekty = async () => {
    expect(await docpro.evaluate(() => [
      document.getElementById('height').value, document.getElementById('age').value, document.getElementById('ageMonths').value,
    ]), 'dotąd DocPro: 172 i 16/11 (wiek na dziś)').toEqual(['172.5', '16', '10']);
    expect(await docpro.evaluate(() => document.getElementById('dobNote').textContent)).toContain('Pomiar z 17-06-2026');
    expect(await docpro.evaluate(() => { const u = window.collectUserData().user; return [u.height, u.age, u.ageMonths, u.measuredAtISO]; }))
      .toEqual([172.5, 16, 10, '2026-06-17']);
  };
  await bezCofnieciaKorekty();
  // W klasycznej karcie korekta już została zapisana. Samo odtworzenie
  // pomiaru na koncie FREE nie daje prawa do zapisu wizyty z DocPro.
  const wizyty = () => docpro.evaluate(id => window.VildaVault.getPatientVisits(id), pid);
  const poKorekcie = await wizyty();
  expect(poKorekcie).toHaveLength(1);
  expect(poKorekcie[0].payload.user).toMatchObject({ height: 172.5, age: 16, ageMonths: 10, measuredAtISO: '2026-06-17' });
  await expect(docpro.locator('html')).toHaveAttribute('data-docpro-visit-mode', 'browse');
  expect(await docpro.evaluate(() => ({
    plan: window.VildaProAccess.getDisplayState(),
    zapis: !!window.parent.VildaShell.captureHomeVisitWriter(window)?.isCurrent(),
    odmowa: !!window.VildaDataImportExport.getHomeVisitSaveAction()?.reason,
  }))).toEqual({ plan: 'free', zapis: false, odmowa: true });
  expect(await docpro.evaluate(async () => Boolean(await window.saveUserData()))).toBe(false);
  expect(await wizyty()).toEqual(poKorekcie);
  await page.evaluate(() => window.VildaShell.navigate('start'));
  await expect(page.locator('iframe.app-pane[title="Start"]')).toBeVisible();
  expect(await start.evaluate(() => [document.getElementById('height').value, document.getElementById('ageMonths').value])).toEqual(['172.5', '10']);

  // Po zweryfikowaniu korekty w sejfie zamykamy formularz Free przyciskiem,
  // który czyści też tę samą, ukrytą ramkę DocPro. Samo przejście na PRO nie
  // może przenieść roboczych danych żadnej z ramek do płatnej wersji.
  await start.waitForFunction(id => window.VildaPanelPacjent.wlasciciel() === id
    && window.VildaSaveStatusIndicator.getCurrentDecision().ready, pid);
  await start.locator('#clearAllDataBtn').click();
  const potwierdzWyczyszczenie = start.getByRole('dialog', { name: 'Zapisać zmiany przed wyczyszczeniem?', exact: true });
  await expect.poll(async () => await potwierdzWyczyszczenie.isVisible() || await start.locator('#height').inputValue() === '').toBe(true);
  if (await potwierdzWyczyszczenie.isVisible()) {
    await potwierdzWyczyszczenie.getByRole('button', { name: 'Odrzuć zmiany i wyczyść', exact: true }).click();
    await expect(potwierdzWyczyszczenie).toHaveCount(0);
  }
  await expect(start.locator('#height')).toHaveValue('');
  await expect(docpro.locator('#height')).toHaveValue('');
  // Zapis wymaga uprawnień PRO i jawnego otwarcia tej samej, już
  // skorygowanej wizyty do edycji. DocPro nadal jest tą samą ramką.
  await renewFictionalPlan(page);
  await useSavedFixturePlan(start, docpro);
  for (const owner of [start, docpro]) {
    await owner.waitForFunction(() => !window.VildaPersistence.isClearInProgress());
    expect(await owner.evaluate(() => window.VildaPersistence.isGrowthSessionBlocked())).toBe(false);
  }
  await start.waitForFunction(() => window.VildaHomeGabinet?.isAvailable());
  await loadPatient(start, pid, 'restore');
  await page.evaluate(() => window.VildaShell.navigate('docpro'));
  await expect(page.locator('iframe.app-pane[title="DocPro"]')).toBeVisible();
  const potwierdzenie = docpro.locator('#professionalConfirmBtn');
  if (await potwierdzenie.isVisible()) await potwierdzenie.click();
  await expect(docpro.locator('html')).toHaveAttribute('data-docpro-visit-mode', 'edit', { timeout: 20_000 });
  await expect.poll(() => docpro.evaluate(() => {
    const akcja = window.VildaDataImportExport.getHomeVisitSaveAction();
    return {
      pacjent: akcja?.patientId, wizyta: akcja?.visitId, przyczyna: akcja?.reason,
      zapis: window.parent.VildaShell.captureHomeVisitWriter(window)?.isCurrent(),
    };
  }), { timeout: 20_000 }).toEqual({ pacjent: pid, wizyta: poKorekcie[0].visitId, przyczyna: null, zapis: true });
  await bezCofnieciaKorekty();
  expect(await docpro.evaluate(async () => Boolean(await window.saveUserData()))).toBe(true);
  await page.waitForTimeout(1500);
  expect(await docpro.evaluate(async (id) => { const u = (await window.VildaVault.getPatient(id)).snapshots[0].payload.user; return [u.height, u.age, u.ageMonths, u.measuredAtISO]; }, pid),
    'dotąd zapis z DocPro: [172, 16, 11, "2026-07-10"] — poprawka cofnięta').toEqual([172.5, 16, 10, '2026-06-17']);

  const poZapisie = await wizyty();
  expect(poZapisie).toHaveLength(1);
  expect(poZapisie[0].visitId).toBe(poKorekcie[0].visitId);

  // Powrót na Start niczego nie cofa (dotąd Start też wracał do 172 i 16/11).
  await page.evaluate(() => window.VildaShell.navigate('start'));
  await page.waitForTimeout(2500);
  expect(await start.evaluate(() => [document.getElementById('height').value, document.getElementById('ageMonths').value])).toEqual(['172.5', '10']);
});

test('P-ODTWORZ-WIEK-3: „Data zapisu" ostatniego pomiaru klirensu z czasu zapisu klirensu (clcr.savedAtISO), nie z timestampISO wizyty', async ({ page }) => {
  test.setTimeout(180_000);
  await page.clock.setSystemTime(new Date('2026-07-20T10:00:00Z'));
  await otworz(page);
  await przejdz(page, '/kalkulator-klirens.html');
  await page.waitForFunction(() => typeof window.__renderPrevClcrSummary === 'function' && Boolean(document.getElementById('clcrForm')), null, { timeout: 30000 });
  // Produkcyjna funkcja karty (vilda_summary_cards.js) na fikcyjnym rekordzie: wizyta z 03-06 zapisana
  // ponownie (G2 zachowuje jej timestampISO), klirens policzony 28-06.
  const meta = (rekord) => page.evaluate((r) => {
    window.__renderPrevClcrSummary(r);
    const el = document.querySelector('#prevClcrCard .prev-clcr-meta');
    return el ? el.textContent : null;
  }, rekord);
  const rekord = {
    fullName: 'Fikcyjny Nerkowy', timestampISO: '2026-06-03T10:00:00.000Z', user: { age: 16, weight: 58, height: 170 },
    clcr: { savedAtISO: '2026-06-28T10:00:00.000Z', summary: { clcr: ['eGFR (fikcyjny wynik): 95 ml/min/1,73 m²'] } },
  };
  expect(await meta(rekord), 'dotąd „Data zapisu: 3.06.2026" — dzień wizyty zamiast dnia klirensu').toContain('Data zapisu: 28.06.2026');
  const bezCzasuKlirensu = JSON.parse(JSON.stringify(rekord));
  delete bezCzasuKlirensu.clcr.savedAtISO;
  expect(await meta(bezCzasuKlirensu), 'KONTROLA: bez clcr.savedAtISO jak dotąd — timestampISO').toContain('Data zapisu: 3.06.2026');
});

/* ------------------------------------------------------------------------------------------
 * P-ODTWORZ-WIEK-4 (przegląd adwersaryjny scalonego #631). Dane wyłącznie FIKCYJNE.
 * ---------------------------------------------------------------------------------------- */

test('P-ODTWORZ-WIEK-4: powłoka — poprawka w Karcie na Start, DocPro nieodwiedzony po poprawce, potem F5: wiek i data pomiaru zostają', async ({ page }) => {
  test.setTimeout(300_000);
  await page.clock.setSystemTime(new Date(ZAPIS));
  await page.addInitScript(() => {
    try { window.localStorage.setItem('vilda-terms-accepted-v1', JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() })); } catch (_) { /* brak storage */ }
  });
  await page.goto('/app.html', { waitUntil: 'load' });
  let start = await ramka(page, 'Start');
  await start.evaluate(async (pw) => window.VildaVault.createUser(pw, { label: 'e2e', iterations: 10000 }), HASLO);
  await page.reload({ waitUntil: 'load' });
  start = await ramka(page, 'Start');
  await gotowa(start);
  const pid = await zapiszPacjenta(start, NASTOLATEK);
  await start.evaluate(() => window.clearAllData());

  start = await zalogujPoSkokuZegara(page);
  await odrzucZgodeAnalityki(page);
  await wczytaj(start, pid, 'odtworz');
  // DocPro otwarty na chwilę (jego ramka zostaje w tle ze swoją bazą), potem powrót na Start.
  await page.evaluate(() => window.VildaShell.navigate('docpro'));
  const docpro = await ramka(page, 'DocPro');
  await page.waitForTimeout(1000);
  await page.evaluate(() => window.VildaShell.navigate('start'));
  await page.waitForTimeout(1500);

  const snap = (await glowa(start, pid)).snapshotId;
  await start.evaluate(({ id, s }) => window.VildaAuthUI.showQuickMeasureModal(id, {
    mode: 'edit', snapshotId: s, rowRef: { uid: null, key: '202|172.00|60.00' }, rowValues: { ageMonths: 202, height: 172, weight: 60 },
  }), { id: pid, s: snap });
  const okno = start.locator('.vilda-quick-measure-overlay');
  await expect(okno).toBeVisible();
  await okno.getByRole('textbox', { name: '172', exact: true }).fill('172.5');
  await okno.getByRole('textbox', { name: '60', exact: true }).fill('60');
  await okno.getByRole('button', { name: 'Zapisz korektę' }).click();
  await expect(okno).toHaveCount(0, { timeout: 15000 });

  // Ukryty DocPro: nowa baza i wiek pomiaru (dotąd 172,5 przy starej bazie → 16/11 i dzisiejsza data).
  // Lustro wzrostu może wyprzedzić odszyfrowanie poprawionej migawki przez ukrytą ramkę.
  await docpro.waitForFunction(() => window.lastLoadedData?.user?.height === 172.5 && !window.VildaDobAge.restorePending());
  expect(await docpro.evaluate(() => [
    document.getElementById('height').value, document.getElementById('ageMonths').value,
    window.lastLoadedData && window.lastLoadedData.user && window.lastLoadedData.user.height, window.collectUserData().user.measuredAtISO,
  ]), 'ukryty DocPro').toEqual(['172.5', '10', 172.5, '2026-06-17']);

  // F5 całej powłoki: autozapis paneli przy zamknięciu nie wnosi wieku na dziś.
  await page.reload({ waitUntil: 'load' });
  start = await ramka(page, 'Start');
  await gotowa(start);
  await page.waitForTimeout(1500);
  expect(await start.evaluate(() => [document.getElementById('height').value, document.getElementById('age').value, document.getElementById('ageMonths').value]),
    'dotąd po F5: 172.5 i 16/11 („Wiek na dzień dzisiejszej wizyty")').toEqual(['172.5', '16', '10']);
  expect(await start.evaluate(() => document.getElementById('dobNote').textContent)).toContain('Pomiar z 17-06-2026');
  // Pola mogą być już odtworzone, gdy końcowy etap przywracania nadal trwa.
  // Zapis uruchamiamy po tej samej publicznej bramce, której używa aplikacja.
  await start.waitForFunction(() => window.VildaDataImportExport.getSaveReadiness().ready);
  expect(await start.evaluate(async () => Boolean(await window.saveUserData()))).toBe(true);
  await page.waitForTimeout(1500);
  expect(await start.evaluate(async (id) => { const u = (await window.VildaVault.getPatient(id)).snapshots[0].payload.user; return [u.height, u.age, u.ageMonths, u.measuredAtISO]; }, pid),
    'dotąd zapis po F5: [172.5, 16, 11, "2026-07-10"]').toEqual([172.5, 16, 10, '2026-06-17']);
});

test('P-ODTWORZ-WIEK-4 (przegląd): ukryty DocPro ze starszą bazą nie nadpisuje niezapisanego wieku lekarza po zmianie w Karcie', async ({ page }) => {
  test.setTimeout(300_000);
  await page.clock.setSystemTime(new Date(ZAPIS));
  await page.addInitScript(() => {
    try { window.localStorage.setItem('vilda-terms-accepted-v1', JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() })); } catch (_) { /* brak storage */ }
  });
  await page.goto('/app.html', { waitUntil: 'load' });
  let start = await ramka(page, 'Start');
  await start.evaluate(async (pw) => window.VildaVault.createUser(pw, { label: 'e2e', iterations: 10000 }), HASLO);
  await page.reload({ waitUntil: 'load' });
  start = await ramka(page, 'Start');
  await gotowa(start);
  // Wizyta A (17-06): bez daty urodzenia, wiek wpisany ręcznie 16 l. 10 m.
  const pid = await zapiszPacjenta(start, { lastName: 'Fikcyjny', firstName: 'Bezdaty', sex: 'M', age: '16', ageMonths: '10', height: '172', weight: '60' });
  await start.evaluate(() => window.clearAllData());

  // 10-07: „Nowy pomiar"; DocPro otwarty na chwilę (zostaje w tle z bazą A), powrót na Start.
  start = await zalogujPoSkokuZegara(page);
  await wczytaj(start, pid, 'nowy');
  await page.evaluate(() => window.VildaShell.navigate('docpro'));
  const docpro = await ramka(page, 'DocPro');
  await page.waitForTimeout(1500);
  await page.evaluate(() => window.VildaShell.navigate('start'));
  await page.waitForTimeout(1500);
  // Wizyta B: ta sama masa i wzrost, 16 l. 11 m. — zapis z formularza nie odświeża bazy DocPro.
  await start.locator('#height').fill('172');
  await start.locator('#weight').fill('60');
  await start.locator('#age').fill('16');
  await start.locator('#ageMonths').fill('11');
  await page.waitForTimeout(1000);
  expect(await start.evaluate(async () => Boolean(await window.saveUserData()))).toBe(true);
  await page.waitForTimeout(2000);
  expect(await docpro.evaluate(() => window.lastLoadedData && window.lastLoadedData.user && window.lastLoadedData.user.ageMonths), 'ukryty DocPro z bazą A').toBe(10);

  // Lekarz poprawia wiek w formularzu (bez zapisu), potem w Karcie zmienia tylko datę STARSZEGO wiersza.
  await start.locator('#ageMonths').fill('9');
  await page.waitForTimeout(1500);
  const poprawDate = day => start.evaluate(async ({ id, day }) => {
    const vault = window.VildaVault;
    const history = await vault.listPatientTimelineEvents(id);
    const rows = history.filter(e => e.type === 'measurement' && e.rowKey === '202|172.00|60.00');
    if (rows.length !== 1) throw new Error('Oczekiwano jednego wpisu pomiaru A, widocznych wpisów: ' + rows.length);
    // Tak jak Karta, użyj odwołania do wiersza w wyświetlonej wersji wizyty.
    const ref = rows[0].rowRef;
    const before = (await vault.getPatient(id)).snapshots;
    const result = await vault.updateMeasurementRow(id, ref, { ageMonths: 202, height: 172, weight: 60, dateISO: day });
    const after = (await vault.getPatient(id)).snapshots;
    const copies = snapshot => ['advanced', 'growthBasic'].map(key =>
      (snapshot.payload[key]?.data?.measurements || []).filter(row => row.ageMonths === 202)
        .map(row => [row.uid, row.dateISO || null, row.height, row.weight]));
    return { free:window.VildaGrowthMode.free(), uid: ref.uid, before: copies(before[0]), after: copies(after[0]), wasCurrent: result.wasCurrent,
      olderUnchanged: JSON.stringify(before.slice(1)) === JSON.stringify(after.slice(1)) };
  }, { id: pid, day });
  const korekta = await poprawDate('2026-06-16');
  expect(korekta.free).toBe(true);
  expect(korekta.uid).toMatch(/^m-.+/);
  expect(korekta.before).toEqual([[], [[korekta.uid, null, 172, 60]]]);
  expect(korekta.after).toEqual([[], [[korekta.uid, '2026-06-16', 172, 60]]]);
  expect(korekta).toMatchObject({ wasCurrent: false, olderUnchanged: true });
  const datyKopii = () => start.evaluate(() => {
    const current = window.collectUserData();
    return ['advanced', 'growthBasic'].map(key =>
      (current[key]?.data?.measurements || []).filter(row => row.ageMonths === 202).map(row => row.dateISO || null));
  });
  await expect.poll(datyKopii).toEqual([[], ['2026-06-16']]);
  // Kolejna korekta przed zapisem wieku nadal dotyczy tego samego pomiaru.
  const ostatnia = await poprawDate('2026-06-15');
  expect(ostatnia).toMatchObject({ uid: korekta.uid, before: korekta.after, wasCurrent: false, olderUnchanged: true });
  expect(ostatnia.after).toEqual([[], [[korekta.uid, '2026-06-15', 172, 60]]]);
  await expect.poll(datyKopii).toEqual([[], ['2026-06-15']]);
  await page.waitForTimeout(3000);

  expect(await start.evaluate(() => [document.getElementById('age').value, document.getElementById('ageMonths').value]),
    'dotąd 16/11 — DocPro na starej bazie wpisał całą wizytę, a lustro przeniosło ją na Start').toEqual(['16', '9']);
  expect(await docpro.evaluate(() => window.lastLoadedData.user.ageMonths), 'baza DocPro odświeżona').toBe(11);
  expect(await start.evaluate(async () => Boolean(await window.saveUserData()))).toBe(true);
  await page.waitForTimeout(1500);
  expect(await start.evaluate(async (id) => { const u = (await window.VildaVault.getPatient(id)).snapshots[0].payload.user; return [u.age, u.ageMonths]; }, pid))
    .toEqual([16, 9]);
  const poZapisie = await start.evaluate(async id => {
    const {payload} = (await window.VildaVault.getPatient(id)).snapshots[0];
    return ['advanced', 'growthBasic'].map(key => (payload[key]?.data?.measurements || []).filter(row => row.ageMonths === 202)
      .map(row => [row.uid, row.dateISO || null, row.height, row.weight]));
  }, pid);
  expect(poZapisie, 'zapis wieku nie może wycofać potwierdzonej korekty daty starszego pomiaru').toEqual(ostatnia.after);
});

test('Samodzielny DocPro na koncie Free zapisuje każdy pomiar raz w historii podstawowej', async ({ page }) => {
  test.setTimeout(150_000);
  await page.clock.setSystemTime(new Date(ZAPIS));
  await otworz(page);
  const pid = await zapiszPacjenta(page, { lastName: 'Fikcyjny', firstName: 'Pomiar', sex: 'M', age: '16', ageMonths: '10', height: '172', weight: '60' });
  await page.goto('/docpro.html', { waitUntil: 'load' });
  await gotowa(page);
  const wpiszPomiar = async (months, day, height) => {
    await page.evaluate(id => window.VildaAuthUI.showQuickMeasureModal(id), pid);
    const dialog = page.locator('.vilda-quick-measure-overlay');
    await expect(dialog).toBeVisible();
    await dialog.locator('input[type=date]').first().fill(day);
    await dialog.locator('input[inputmode=decimal]').nth(0).fill(height);
    await dialog.locator('input[inputmode=decimal]').nth(1).fill('60');
    await dialog.locator('input[inputmode=numeric]').nth(1).fill(months);
    await dialog.getByRole('button', { name: 'Zapisz pomiar', exact: true }).click();
    await expect(dialog).toBeHidden();
  };
  const historia = () => page.evaluate(async id => {
    const { payload } = (await window.VildaVault.getPatient(id)).snapshots[0];
    const rows = key => (payload[key]?.data?.measurements || []).map(row => [row.uid, row.ageMonths, row.dateISO || null, row.height]);
    return { free:window.VildaGrowthMode.free(), advanced: rows('advanced'), basic: rows('growthBasic'), current: payload.user.ageMonths };
  }, pid);
  // Wpis historyczny nie przestawia pomiaru bieżącego.
  await wpiszPomiar('9', '2026-05-17', '171');
  const wczesniejszy = await historia();
  expect(wczesniejszy.current).toBe(10);
  expect(wczesniejszy.free).toBe(true);
  expect(wczesniejszy.basic).toEqual([[expect.stringMatching(/^m-.+/), 201, '2026-05-17', 171]]);
  expect(wczesniejszy.advanced).toEqual([]);
  // Następny pomiar archiwizuje dotychczasowy, nie przypisując mu daty wizyty.
  await wpiszPomiar('11', '2026-06-17', '173');
  const kolejny = await historia();
  expect(kolejny.current).toBe(11);
  expect(kolejny.basic).toEqual([...wczesniejszy.basic, [expect.stringMatching(/^m-.+/), 202, null, 172]]);
  expect(kolejny.advanced).toEqual([]);
  expect(kolejny.basic[0][0]).not.toBe(kolejny.basic[1][0]);
});

test('rzeczywista edycja po ustaleniu zapisanej wersji w pauzie odtwarzania kończy się niezapisanymi zmianami', async ({ page }) => {
  test.setTimeout(120_000);
  await otworz(page);
  await zapiszPacjenta(page, NASTOLATEK);
  // Publikacja referencji ma 150 ms. Najpierw kończymy ten etap życia zapisu,
  // a następnie symulujemy krótką pauzę, którą może przedłużyć odtwarzanie.
  await page.clock.runFor(300);
  await expect.poll(() => stanZapisu(page)).toBe('saved');
  await page.evaluate(() => { window.__vildaPersistPauseUntil = Date.now() + 1200; });
  await page.locator('#weight').fill('60');
  await page.clock.runFor(1600);
  await expect.poll(() => stanZapisu(page)).toBe('saved');
  await page.evaluate(() => { window.__vildaPersistPauseUntil = Date.now() + 1200; });
  await page.locator('#weight').fill('63');
  await expect.poll(() => stanZapisu(page)).toBe('dirty');
  expect(await page.evaluate(() => window.collectUserData().user.weight)).toBe(63);
});
