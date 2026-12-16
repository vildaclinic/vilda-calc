import { expect, test } from '../support/test-czas.mjs';
import { czekajNaPacjentow, czekajNaZnikniecieRekordu } from '../support/sejf-czekanie.mjs';
import { shellFrame } from '../support/centile-live-fixture.mjs';

// P-SCALANIE-SEKCJE (przegląd „trzy wady”, wada 3; przypadek T17 krytyka) — prawdziwy formularz index.html.
//
// Karta Y zapisana „Zapisz dane” bez dotykania planu: collectUserData zapisuje plan jako obiekt z PAL domyślnym
// (palWybrany:false), nie null. Karta X tego samego dziecka ma PAL 1,8 wybrany przez lekarza w #palFactor. Przed zmianą
// (audyt 2df41a8) „Zostaw ten, scal pozostałe” na Y trzymało domyślny plan Y, a wybrany PAL karty X znikał po cichu
// z bieżącej wersji — po wczytaniu Y formularz wracał do PAL z reguły wieku. Po zmianie: plan bez danych karty
// docelowej jest zastępowany w całości planem karty dołączonej; wczytanie Y daje plan X z PAL 1,8 jako wyborem lekarza.
//
// Własne, fikcyjne konto sejfu w efemerycznym profilu przeglądarki; dane wyłącznie FIKCYJNE.
test.use({ serviceWorkers: 'block' });

const HASLO = 'E2e#ScalSekcje!26aa';

async function przygotujKarte(page) {
  page.on('dialog', (d) => d.accept());
  await page.addInitScript(() => {
    try {
      window.localStorage.setItem('vilda-terms-accepted-v1', JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() }));
      // Baner zgody na analitykę leży na dole ekranu i przechwytuje kliknięcia.
      window.localStorage.setItem('analyticsConsent', 'denied');
    } catch (_) { /* brak storage — pomiń */ }
  });
}

async function gotowa(page) {
  await page.waitForFunction(() => Boolean(window.VildaVault) && window.VildaVault.isUnlocked());
  await page.waitForFunction(() => !document.documentElement.classList.contains('vilda-auth-locked'));
  await page.waitForFunction(() => Boolean(window.VildaAuthUI) && typeof window.update === 'function'
    && typeof window.collectUserData === 'function' && typeof window.applyLoadedData === 'function'
    && typeof window.VildaVault.mergePatients === 'function');
  await page.waitForTimeout(1200); // kaskady odtwarzania po starcie strony
}

async function otworzZKontem(page) {
  await przygotujKarte(page);
  await page.goto('/index.html', { waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.VildaVault));
  await page.evaluate(async (pw) => window.VildaVault.createUser(pw, { label: 'e2e', iterations: 10000 }), HASLO);
  await page.reload({ waitUntil: 'load' });
  await gotowa(page);
}

/** Nowa karta przeglądarki (świeży stan formularza), sejf otwarty tym samym fikcyjnym hasłem. */
async function nowaKarta(context) {
  const page = await context.newPage();
  await przygotujKarte(page);
  await page.goto('/index.html', { waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.VildaVault));
  await page.evaluate(async (pw) => {
    const u = await window.VildaVault.listUsers();
    await window.VildaVault.unlockUser(u[0].userId, pw);
  }, HASLO);
  await page.reload({ waitUntil: 'load' });
  await gotowa(page);
  return page;
}

const planGlowy = (page, id) => page.evaluate(async (pid) => (await window.VildaVault.getPatient(pid)).snapshots[0].payload.plan, id);

test.describe('P-SCALANIE-SEKCJE — „Scal pacjentów” z prawdziwym zapisem formularza', () => {
  test('„Zostaw ten, scal pozostałe”: plan z PAL wybranym w karcie dołączonej trafia do karty docelowej i do wczytanego formularza', async ({ page, context }) => {
    test.setTimeout(180_000);
    await otworzZKontem(page);

    // Y: lekarz wpisuje tylko pacjenta i pomiar, planu nie dotyka; „Zapisz dane”.
    await page.fill('#lastName', 'Testowy');
    await page.fill('#firstName', 'Jan');
    await page.evaluate(() => {
      const ustaw = (id, v) => {
        const e = document.getElementById(id);
        e.value = v;
        e.dispatchEvent(new Event('input', { bubbles: true }));
        e.dispatchEvent(new Event('change', { bubbles: true }));
      };
      ustaw('age', '4'); ustaw('ageMonths', '6'); ustaw('sex', 'M'); ustaw('height', '104'); ustaw('weight', '17');
      window.update();
    });
    await expect.poll(() => page.evaluate(() => window.collectUserData().plan), { message: 'plan Y: PAL domyślny z reguły wieku' })
      .toMatchObject({ palFactor: 1.6, palWybrany: false });
    await page.locator('#saveDataBtnSidebar').click();
    await czekajNaPacjentow(page, 1);
    const y = await page.evaluate(async () => (await window.VildaVault.listPatients())[0].patientId);
    expect(await planGlowy(page, y), 'kontrola: zapis Y niesie plan-obiekt z wartością domyślną').toMatchObject({ palFactor: 1.6, palWybrany: false });

    // X: jawnie skonfigurowany zapis z wybranym PAL 1,8. Ten test sprawdza scalanie
    // danych, więc ustawiamy znacznik wyboru zamiast udawać zaufane zdarzenie UI.
    await page.evaluate(() => {
      const s = document.getElementById('palFactor');
      window.__vildaPlanPalTouched = true;
      s.value = '1.8';
    });
    const zapisX = await page.evaluate(() => window.collectUserData());
    expect(zapisX.plan, 'kontrola: wybór lekarza w zapisie X').toMatchObject({ palFactor: 1.8, palWybrany: true });
    // Formularz nadal jest przypisany do Y. Nawet forceNew nie może przenieść
    // tej wizyty do nowej kartoteki. Sprawdź odmowę przed utworzeniem X.
    expect(zapisX.visit.patientId).toBe(y);
    const przed = await page.evaluate(id => window.VildaVault.getPatient(id), y);
    expect(await page.evaluate(async z => {
      try { await window.VildaVault.savePatient(z, { dedup: false, forceNew: true }); }
      catch (error) { return error.code; }
      return null;
    }, zapisX)).toBe('PATIENT_RECORD_INVALID');
    expect(await page.evaluate(id => window.VildaVault.getPatient(id), y)).toEqual(przed);
    expect(await page.evaluate(async () => (await window.VildaVault.listPatients()).length)).toBe(1);
    const x = await page.evaluate(async (z) => {
      z.user.dobISO = '2022-01-10';
      z.visit = window.VildaVisitContext.create({ clinicalDateISO: z.visit.clinicalDateISO });
      return (await window.VildaVault.savePatient(z, { dedup: false, forceNew: true })).patientId;
    }, zapisX);
    await czekajNaPacjentow(page, 2);
    expect(x).not.toBe(y);
    const wizytaX = await page.evaluate(async id => (await window.VildaVault.getPatient(id)).snapshots[0].payload.visit, x);
    expect(wizytaX.patientId).toBe(x);
    expect(wizytaX.visitId).not.toBe(zapisX.visit.visitId);

    // Pacjenci → Duplikaty → „Zostaw ten, scal pozostałe” na Y (wiersz bez daty urodzenia).
    await page.evaluate(() => window.VildaAuthUI.showPatientsList(() => {}));
    const przejrzyj = page.locator('.pt-dupbar button', { hasText: 'Przejrzyj' });
    await expect(przejrzyj, 'pasek duplikatów widoczny').toBeVisible({ timeout: 15000 });
    await przejrzyj.click();
    await expect(page.locator('.pt-dupgrp .pt-duprow')).toHaveCount(2);
    await page.locator('.pt-dupgrp .pt-duprow').filter({ hasNotText: 'ur.' }).locator('.pt-merge-btn--base').click();
    const arkusz = page.locator('.vilda-auth-sheet-conflict[aria-label="Scalić w jeden rekord?"]');
    await expect(arkusz).toBeVisible();
    await arkusz.locator('button', { hasText: 'Scal w jeden rekord' }).click();
    await czekajNaZnikniecieRekordu(page, x);
    await czekajNaPacjentow(page, 1);
    await expect.poll(() => planGlowy(page, y), { message: 'głowa Y: plan karty dołączonej w całości' }).toEqual(zapisX.plan);

    // Wczytanie Y jak u lekarza w świeżej karcie: Karta pacjenta → „Wczytaj tego pacjenta” → „Nowy pomiar”.
    const druga = await nowaKarta(context);
    await druga.evaluate((id) => window.VildaAuthUI.showPatientCard(id, (rekord) => {
      if (rekord) window.applyLoadedData(rekord);
    }, null), y);
    await expect.poll(() => druga.evaluate(() => window.VildaSaveStatusIndicator.getCurrentDecision().ready)).toBe(true);
    await druga.getByRole('button', { name: 'Wczytaj tego pacjenta' }).click();
    await expect(druga.locator('#vildaLoadChoiceModal')).toBeVisible();
    await druga.locator('#vildaLcmNew').click();
    await expect(druga.locator('#vildaLoadChoiceModal')).toHaveCount(0);
    await druga.waitForFunction((id) => window._vildaCurrentPatientId === id, y);
    await druga.waitForTimeout(1500); // kaskada zerowania pól wizyty i przeliczeń
    // Formularz wczytuje plan karty dołączonej (przed zmianą: domyślny plan Y, PAL niewybrany).
    expect(await druga.evaluate(() => (window.lastLoadedData || {}).plan), 'wczytany plan Y').toEqual(zapisX.plan);
    expect(await druga.evaluate(() => window.__vildaPlanPalTouched), 'PAL z rekordu jest wyborem lekarza (P-PAL-ZAPIS)').toBe(true);
    // Wartości selecta #palFactor tu nie sprawdzamy: w świeżej karcie select nie ma jeszcze opcji, gdy applyLoadedData
    // ustawia PAL, i po przeliczeniu pokazuje 1,4 — zmierzone 2026-10-14 także dla karty BEZ scalania (wczytanie
    // z Karty pacjenta, „Nowy pomiar” i „Odtwórz zapis”). To osobna wada ścieżki wczytania, poza P-SCALANIE-SEKCJE.
  });
});

// Recenzja końcowa P-SCALANIE-SEKCJE (uwaga U1) — prawdziwy kalkulator-klirens.html. Lekarz ma w karcie przeglądarki
// wczytaną starą kartę X z sesją klirensu (Scr 0,9 wpisana z jednostką µmol/L — pomyłka) i poprawia jednostkę na mg/dl;
// w drugiej karcie X zostaje scalona z Y. Po powrocie na Start „Zapisz” daje odmowę, drugi zapis idzie do Y. Poprawiona
// jednostka ma trafić do głowy Y (strona przy 'umol' liczy h/88,4). Test sprawdza też przesłankę reguły porównania:
// odtworzenie zapisanej sesji na stronie zmienia w inputs tylko antropometrię karty pacjenta, a zmiana jednostki —
// tylko ScrUnit.
const ANTROPOMETRIA_KLIRENSU = ['fullName', 'age', 'ageMonths', 'ageDays', 'sex', 'weight', 'height'];

async function gotowyKlirens(page) {
  await page.waitForFunction(() => Boolean(window.VildaVault) && window.VildaVault.isUnlocked());
  await page.waitForFunction(() => !document.documentElement.classList.contains('vilda-auth-locked'));
  await page.waitForFunction(() => typeof window.saveUserData === 'function' && typeof window.collectUserData === 'function'
    && Boolean(window.VildaAuthUI) && typeof window.applyLoadedData === 'function'
    && typeof window.applyClcrSessionSnapshot === 'function');
  await page.waitForTimeout(1500); // odtwarzanie sesji klirensu po starcie strony
}

const ustawPole = (page, id, wartosc) => page.evaluate(([i, w]) => {
  const e = document.getElementById(i);
  e.value = w;
  e.dispatchEvent(new Event('input', { bubbles: true }));
  e.dispatchEvent(new Event('change', { bubbles: true }));
}, [id, wartosc]);

const rozneKlucze = (a, b) => [...new Set(Object.keys(a).concat(Object.keys(b)))]
  .filter((k) => JSON.stringify(a[k] === undefined ? null : a[k]) !== JSON.stringify(b[k] === undefined ? null : b[k]))
  .filter((k) => !ANTROPOMETRIA_KLIRENSU.includes(k))
  .sort();

async function otworzFormularzWizyty(karta, x, y, sesjaX) {
  await karta.bringToFront();
  const przed = await karta.evaluate(async id => window.VildaVault.getPatient(id), y);
  const sprawdzany = await karta.evaluate(() => {
    const { Scr, ScrUnit, height, weight } = window.collectUserData().clcr.inputs;
    return { Scr, ScrUnit, height, weight };
  });
  // Zwykły zapis wizyty w Klirensie jest niedostępny. Zapis Badania także
  // nie może przypisać wyniku z otwartego formularza X nowemu właścicielowi.
  expect(await karta.evaluate(() => window.saveUserData())).toBeNull();
  expect(await karta.evaluate(id => window.ClcrVisitSave.saveActiveResultToCard({ patientId: id }), y))
    .toMatchObject({ ok: false, reason: 'patient-mismatch', saved: 0 });
  expect(await karta.evaluate(id => window.VildaVault.getPatient(id), y)).toEqual(przed);

  await karta.locator('aside a[href="index.html"]').click();
  await karta.waitForURL('**/app.html#/start');
  const start = await shellFrame(karta, 'Start');
  await expect.poll(() => start.evaluate(() => ({
    gotowy: window.VildaAuthUI?.isBootReady(), odblokowany: window.VildaVault?.isUnlocked(),
    pacjent: sessionStorage.getItem('vildaCurrentPatientId'), zapis: window.VildaDataImportExport?.getSaveReadiness(),
  })), { message: 'odtworzony formularz Start należy do X i może przyjąć próbę zapisu', timeout: 20_000 })
    .toMatchObject({ gotowy: true, odblokowany: true, pacjent: x, zapis: { ready: true } });
  await expect(start.locator('#height')).toHaveValue(sprawdzany.height);
  const zrodla = await start.evaluate(() => [
    window.VildaPersistence.readClcrSession(), window.VildaPersistence.readMainSession().clcr,
    window.collectUserData().clcr,
  ].map(sesja => sesja?.inputs));
  for (const pola of zrodla) expect(pola).toMatchObject(sprawdzany);
  // Sejf rozpoznaje cel scalenia po wcześniej odczytanym identyfikatorze wersji.
  // Sprawdzamy oryginalny pomiar X, kiedy rekord nadal należy do X.
  const rekordX = await start.evaluate(id => window.VildaVault.getPatient(id), x);
  expect(rekordX.snapshots[0].payload.clcr).toEqual(sesjaX);
  return start;
}

async function odmowaPoScaleniu(karta, start, y) {
  const przed = await start.evaluate(id => window.VildaVault.getPatient(id), y);
  expect(przed.snapshots).toHaveLength(3);
  const zapisz = karta.locator('aside .chrome-menu-save');
  await expect(zapisz).toBeVisible();
  await expect(zapisz).toBeEnabled();
  await zapisz.press('Enter');
  await expect(karta.locator('#vildaSaveFeedback')).toContainText('tego pacjenta scalono z kartą „Testowy Jan”');
  expect(await start.evaluate(id => window.VildaVault.getPatient(id), y)).toEqual(przed);
  return zapisz;
}

async function ponowZapisWizytyNaStarcie(karta, start, y) {
  const zapisz = await odmowaPoScaleniu(karta, start, y);
  await zapisz.press('Enter');
  await expect(karta.locator('#vildaSaveFeedback')).toHaveAttribute('data-state', 'saved');
  await expect.poll(() => start.evaluate(async id => (await window.VildaVault.getPatient(id)).snapshots.length, y),
    { message: 'ponowienie dopisało wersję do Y' }).toBe(4);
  await expect.poll(() => start.evaluate(async id => {
    const main = window.VildaPersistence.readMainSession();
    const saved = (await window.VildaVault.getPatient(id)).snapshots[0].payload;
    return { selected: sessionStorage.getItem('vildaCurrentPatientId'), patient: main.visit?.patientId,
      sameVisit: main.visit?.visitId === saved.visit?.visitId, source: !!main._vildaClcrSource || !!saved._vildaClcrSource };
  }, y)).toEqual({ selected: y, patient: y, sameVisit: true, source: false });
}

async function sprawdzHistoriePoScaleniu(start, y, liczbaWersji) {
  const pomiary = [[48, 100, 16], [54, 104, 17]];
  await expect.poll(() => start.evaluate(async id => {
    const api = window.VildaDataImportExport;
    const decyzja = window.VildaSaveStatusIndicator?.getCurrentDecision();
    if (!decyzja?.ready || !api?.getSaveReadiness().ready || window.__vildaPersistRestoring) return null;
    const sesja = window.VildaPersistence.readMainSession();
    const formularz = api.captureCurrentUserDataReadOnly({ base: sesja });
    const { snapshots } = await window.VildaVault.getPatient(id);
    const zapis = snapshots[0].payload;
    const historia = dane => dane?.growthBasic?.data?.measurements?.map(p => [p.ageMonths, p.height, p.weight]);
    const pola = [...document.querySelectorAll('#basicGrowthMeasurements .measure-row')]
      .map(row => ['.bg-age-years', '.bg-age-months', '.bg-height', '.bg-weight'].map(s => row.querySelector(s).value))
      .filter(values => values.some(Boolean));
    return {
      pacjent: sessionStorage.getItem('vildaCurrentPatientId'), wlasciciel: window.VildaPanelPacjent.wlasciciel(),
      taSamaWizyta: !!zapis.visit?.visitId && [sesja, formularz, zapis].every(dane =>
        dane?.visit?.patientId === id && dane.visit.visitId === zapis.visit.visitId),
      status: decyzja.state, wskaznik: window.VildaSaveStatusIndicator.getState(), liczbaWersji: snapshots.length,
      sesja: historia(sesja), formularz: historia(formularz), zapis: historia(zapis), pola,
      jednostka: zapis.clcr?.inputs?.ScrUnit,
    };
  }, y), { timeout: 20_000, message: 'Oba pomiary X i Y są w tabeli, sesji i zapisanej wizycie Y' }).toEqual({
    pacjent: y, wlasciciel: y, taSamaWizyta: true, status: 'saved', wskaznik: 'saved', liczbaWersji,
    sesja: pomiary, formularz: pomiary, zapis: pomiary, jednostka: 'mg/dl',
    pola: [['4', '0', '100', '16'], ['4', '6', '104', '17']],
  });
}

test.describe('P-SCALANIE-SEKCJE — kalkulator klirensu: ponowienie zapisu po scaleniu', () => {
  for (const changed of [false, true]) test(changed
    ? 'po zmianie profilu Y między odmową a ponowieniem żadna karta nie dostaje wyniku'
    : 'poprawiona jednostka Scr w formularzu starej karty trafia do karty docelowej przy ponowieniu (U1)', async ({ page, context }) => {
    test.setTimeout(180_000);
    await przygotujKarte(page);
    await page.goto('/kalkulator-klirens.html', { waitUntil: 'load' });
    await page.waitForFunction(() => Boolean(window.VildaVault));
    await page.evaluate(async (pw) => window.VildaVault.createUser(pw, { label: 'e2e', iterations: 10000 }), HASLO);
    await page.reload({ waitUntil: 'load' });
    await gotowyKlirens(page);

    // X: sesja zbudowana przez prawdziwą stronę (Scr 0,9 z jednostką µmol/L); Y: to samo dziecko z index (klirens null).
    for (const [id, w] of [['age', '4'], ['ageMonths', '6'], ['height', '104'], ['weight', '17'], ['ScrUnit', 'umol'], ['Scr', '0.9']]) {
      await ustawPole(page, id, w);
    }
    await page.waitForTimeout(600);
    const { x, y } = await page.evaluate(async () => {
      const V = window.VildaVault;
      const zx = window.collectUserData();
      zx.name = 'Testowy Jan';
      zx.user = Object.assign({}, zx.user, { lastName: 'Testowy', firstName: 'Jan', sex: 'M' });
      zx.growthBasic = { data: { measurements: [{ ageMonths: 54, ageYears: 4.5, height: 104, weight: 17 }] } };
      const a = await V.savePatient(zx, { dedup: false });
      const zy = { name: 'Testowy Jan', user: { lastName: 'Testowy', firstName: 'Jan', sex: 'M', age: 4, ageMonths: 0, height: 100, weight: 16 },
        growthBasic: { data: { measurements: [{ ageMonths: 48, ageYears: 4, height: 100, weight: 16 }] } }, clcr: null };
      const b = await V.savePatient(zy, { dedup: false });
      return { x: a.patientId, y: b.patientId };
    });
    const sesjaX = await page.evaluate(async (id) => (await window.VildaVault.getPatient(id)).snapshots[0].payload.clcr, x);
    expect([sesjaX.inputs.Scr, sesjaX.inputs.ScrUnit], 'kontrola: sesja X ze strony').toEqual(['0.9', 'umol']);

    // Karta A: świeża karta przeglądarki; X wczytana z Karty pacjenta, zapisana sesja odtworzona do formularza.
    const A = await context.newPage();
    await przygotujKarte(A);
    await A.goto('/kalkulator-klirens.html', { waitUntil: 'load' });
    await A.waitForFunction(() => Boolean(window.VildaVault));
    await A.evaluate(async (pw) => {
      const u = await window.VildaVault.listUsers();
      await window.VildaVault.unlockUser(u[0].userId, pw);
    }, HASLO);
    await A.reload({ waitUntil: 'load' });
    await gotowyKlirens(A);
    await A.evaluate((id) => window.VildaAuthUI.showPatientCard(id, (r) => { if (r) window.applyLoadedData(r); }, null), x);
    await expect.poll(() => A.evaluate(() => window.VildaSaveStatusIndicator.getCurrentDecision().ready)).toBe(true);
    await A.getByRole('button', { name: 'Wczytaj tego pacjenta' }).click();
    await A.waitForTimeout(800);
    if (await A.locator('#vildaLoadChoiceModal').count()) await A.locator('#vildaLcmNew').click();
    await A.waitForFunction((id) => window._vildaCurrentPatientId === id, x);
    await A.waitForTimeout(1500);
    expect(await A.evaluate(() => window.applyClcrSessionSnapshot(window.lastLoadedData.clcr, { source: 'json-restore', update: true,
      hideLoadedSummary: true, showPlaceholder: false, hideRestoreButton: true, dispatchEvents: false, writeSession: true })),
    'odtworzenie zapisanej sesji X').toBe(true);
    for (const [id, w] of [['fullName', 'Testowy Jan'], ['age', '6'], ['ageMonths', '0'], ['weight', '20'], ['height', '112']]) {
      await ustawPole(A, id, w); // pola wymagane do zapisu
    }
    await A.waitForTimeout(600);
    const poOdtworzeniu = await A.evaluate(() => window.collectUserData().clcr.inputs);
    expect(rozneKlucze(poOdtworzeniu, sesjaX.inputs), 'odtworzona sesja różni się od zapisanej tylko antropometrią').toEqual([]);
    await ustawPole(A, 'ScrUnit', 'mg/dl'); // lekarz poprawia jednostkę; strona nie przelicza wartości
    await A.waitForTimeout(600);
    const poPoprawie = await A.evaluate(() => window.collectUserData().clcr.inputs);
    expect(rozneKlucze(poPoprawie, sesjaX.inputs), 'zmiana jednostki zmienia w sesji tylko ScrUnit').toEqual(['ScrUnit']);
    expect([poPoprawie.Scr, poPoprawie.ScrUnit]).toEqual(['0.9', 'mg/dl']);

    const start = await otworzFormularzWizyty(A, x, y, sesjaX);
    // Karta B: X scalona z Y — głowa Y dostaje sesję X (Y nie miała klirensu; tak samo na audyt).
    await page.evaluate(async (ids) => window.VildaVault.mergePatients(ids.x, ids.y), { x, y });
    expect((await page.evaluate(async (id) => (await window.VildaVault.getPatient(id)).snapshots[0].payload.clcr, y)).inputs.ScrUnit,
      'kontrola: głowa Y po scaleniu').toBe('umol');

    if (changed) {
      const retry = await odmowaPoScaleniu(A, start, y);
      const before = await page.evaluate(async patientId => {
        const vault = window.VildaVault, { profile } = await vault.getPatient(patientId);
        const data = structuredClone(profile.data);
        data.user.firstName = 'FikcyjnaZmiana';
        await vault.savePatientProfile({ patientId, expectedRevisionId: profile.revisionId, data });
        return vault.getPatient(patientId);
      }, y);
      expect(before.profile.data.user.firstName).toBe('FikcyjnaZmiana');
      await retry.press('Enter');
      await expect(A.locator('#vildaSaveFeedback')).toContainText('Kartoteka zmieniła się');
      expect(await page.evaluate(id => window.VildaVault.getPatient(id), y)).toEqual(before);
      expect(await page.evaluate(async () => (await window.VildaVault.listPatients()).map(p => p.patientId))).toEqual([y]);
      const state = await start.evaluate(() => {
        const base = window.VildaPersistence.readMainSession();
        const form = window.VildaDataImportExport.captureCurrentUserDataReadOnly({ base });
        // The rejected chart is no longer active. Only the detached draft
        // may carry its result, never a calculator session for another card.
        return { unit: base?.clcr?.inputs?.ScrUnit, carried: form.clcr?.inputs?.ScrUnit,
          active: sessionStorage.getItem('vildaCurrentPatientId'), renal: window.VildaPersistence.readClcrSession()?.inputs?.ScrUnit ?? null };
      });
      expect(state).toEqual({ unit: 'mg/dl', carried: 'mg/dl', active: null, renal: null });
      return;
    }
    await ponowZapisWizytyNaStarcie(A, start, y);
    const wynik = await A.evaluate(async (id) => {
      const V = window.VildaVault;
      const c = (await V.getPatient(id)).snapshots[0].payload.clcr;
      return { Scr: c.inputs.Scr, ScrUnit: c.inputs.ScrUnit, karty: (await V.listPatients()).length };
    }, y);
    expect(wynik, 'głowa Y po ponowieniu: poprawiona jednostka').toEqual({ Scr: '0.9', ScrUnit: 'mg/dl', karty: 1 });
    // Po F5 nie ma już w pamięci listy pomiarów przejętych przez sejf przy scaleniu.
    // Kolejny zapis z pustej tabeli usuwałby oba wiersze z najnowszej wersji Y.
    await sprawdzHistoriePoScaleniu(start, y, 4);
    await A.reload({ waitUntil: 'load' });
    const poF5 = await shellFrame(A, 'Start');
    await sprawdzHistoriePoScaleniu(poF5, y, 4);
    const zapisz = A.locator('aside .chrome-menu-save');
    await expect(zapisz).toBeEnabled();
    await zapisz.press('Enter');
    await expect(A.locator('#vildaSaveFeedback')).toHaveAttribute('data-state', 'saved');
    await sprawdzHistoriePoScaleniu(poF5, y, 5);
  });
});

// Recenzja końcowa 2 P-SCALANIE-SEKCJE (uwaga R1) — prawdziwy kalkulator-klirens.html. Sesja X zapisana z literówką we
// wzroście (140 cm zamiast 104): strona policzyła BSA 0,79 m² i CKiD U25 eGFRcr 129. Lekarz ma X wczytaną w karcie A
// i poprawia wzrost na 104 cm (strona przelicza: eGFRcr 96). W karcie B X zostaje scalona z Y, która nie miała klirensu,
// więc głowa Y ma dokładnie sesję X (tak samo na audyt). Ponowienie zapisu ma dać to samo co zwykły zapis tej wizyty:
// głowa Y z poprawionym wzrostem i eGFR 96. Na 24ba6975 i bec4d9d1 głowa Y zostawała z sesją „140 cm, eGFR 129”
// obok user.height 104, a karta „Ostatni pomiar (klirens/eGFR)” i „Odtwórz” pokazywały eGFR 129.
async function kartaKlirensu(context) {
  const karta = await context.newPage();
  await przygotujKarte(karta);
  await karta.goto('/kalkulator-klirens.html', { waitUntil: 'load' });
  await karta.waitForFunction(() => Boolean(window.VildaVault));
  await karta.evaluate(async (pw) => {
    const u = await window.VildaVault.listUsers();
    await window.VildaVault.unlockUser(u[0].userId, pw);
  }, HASLO);
  await karta.reload({ waitUntil: 'load' });
  await gotowyKlirens(karta);
  return karta;
}

async function wczytajZKartyPacjenta(karta, id) {
  await karta.evaluate((pid) => window.VildaAuthUI.showPatientCard(pid, (r) => { if (r) window.applyLoadedData(r); }, null), id);
  await expect.poll(() => karta.evaluate(() => window.VildaSaveStatusIndicator.getCurrentDecision().ready)).toBe(true);
  await karta.getByRole('button', { name: 'Wczytaj tego pacjenta' }).click();
  await karta.waitForTimeout(800);
  if (await karta.locator('#vildaLoadChoiceModal').count()) await karta.locator('#vildaLcmNew').click();
  await karta.waitForFunction((pid) => window._vildaCurrentPatientId === pid, id);
  await karta.waitForTimeout(1500);
}

const odtworzSesje = (karta) => karta.evaluate(() => window.applyClcrSessionSnapshot(window.lastLoadedData.clcr, {
  source: 'json-restore', update: true, hideLoadedSummary: true, showPlaceholder: false, hideRestoreButton: true,
  dispatchEvents: false, writeSession: true,
}));

// Wariant B zapisuje liczbę w wierszu pacjenta, a metodę w osobnym wierszu Szczegółów.
// Pełny prefiks obejmuje G1 przy jawnych założeniach i odróżnia wynik od normy/tabeli.
const EGFR_129 = 'Wynik pacjenta G1129mL/min/1,73 m²';
const EGFR_96 = 'Wynik pacjenta G196mL/min/1,73 m²';
const EGFR_METHOD = 'Metoda: CKiD U25 eGFRcr (2021)';
// Strona składa wynik z twardymi spacjami — porównujemy teksty ze zwykłymi spacjami.
const tekstySummary = (sesja) => sesja.summary.clcr.map((l) => String(l.text).replace(/\s+/g, ' '));

test.describe('P-SCALANIE-SEKCJE — kalkulator klirensu: ponowienie, gdy głowa karty docelowej = kopia wczytana', () => {
  test('T56 (R1) poprawiony wzrost w formularzu starej karty trafia przy ponowieniu do karty docelowej razem z przeliczonym eGFR — jak zwykły zapis', async ({ page, context }) => {
    test.setTimeout(180_000);
    await przygotujKarte(page);
    await page.goto('/kalkulator-klirens.html', { waitUntil: 'load' });
    await page.waitForFunction(() => Boolean(window.VildaVault));
    await page.evaluate(async (pw) => window.VildaVault.createUser(pw, { label: 'e2e', iterations: 10000 }), HASLO);
    await page.reload({ waitUntil: 'load' });
    await gotowyKlirens(page);

    // X: sesja zbudowana przez prawdziwą stronę ze wzrostem 140 cm (literówka), Scr 0,4 mg/dl; Y: klirens null.
    // Badamy zapis i odtworzenie jawnie wybranego U25, więc wybieramy go prawdziwym workflow przed wpisaniem danych.
    await page.waitForFunction(() => typeof window.ClcrUiWorkflow?.selectFormula === 'function');
    await page.evaluate(() => window.ClcrUiWorkflow.selectFormula('ckid_u25'));
    await page.waitForFunction(() => window.ClcrUiWorkflow.state.activeFormulaId === 'ckid_u25'
      && document.getElementById('formulaPicker').value === 'ckid_u25' && window.clcrIsResetting !== true);
    for (const [id, w] of [['age', '4'], ['ageMonths', '6'], ['sex', 'M'], ['height', '140'], ['weight', '17'], ['Scr', '0.4']]) {
      await ustawPole(page, id, w);
    }
    await page.waitForTimeout(600);
    const { x, y } = await page.evaluate(async () => {
      const V = window.VildaVault;
      const zx = window.collectUserData();
      zx.name = 'Testowy Jan';
      zx.user = Object.assign({}, zx.user, { lastName: 'Testowy', firstName: 'Jan', sex: 'M' });
      zx.growthBasic = { data: { measurements: [{ ageMonths: 54, ageYears: 4.5, height: 104, weight: 17 }] } };
      const a = await V.savePatient(zx, { dedup: false });
      const zy = { name: 'Testowy Jan', user: { lastName: 'Testowy', firstName: 'Jan', sex: 'M', age: 4, ageMonths: 0, height: 100, weight: 16 },
        growthBasic: { data: { measurements: [{ ageMonths: 48, ageYears: 4, height: 100, weight: 16 }] } }, clcr: null };
      const b = await V.savePatient(zy, { dedup: false });
      return { x: a.patientId, y: b.patientId };
    });
    const sesjaX = await page.evaluate(async (id) => (await window.VildaVault.getPatient(id)).snapshots[0].payload.clcr, x);
    expect(sesjaX.inputs.height, 'kontrola: sesja X z literówką').toBe('140');
    expect(sesjaX.inputs.creatinineState, 'założenie nie dopisuje potwierdzonej stabilności').toBe('unknown');
    expect(sesjaX.inputs.ScrAssay, 'założenie nie dopisuje metody oznaczenia').toBe('');
    expect([sesjaX.selectedFormula, sesjaX.inputs.formulaPicker], 'kontrola: sesja X wskazuje wybrany U25').toEqual(['ckid_u25', 'ckid_u25']);
    expect(tekstySummary(sesjaX), 'kontrola: strona policzyła eGFR ze wzrostu 140 cm').toContainEqual(expect.stringContaining(EGFR_129));
    expect(tekstySummary(sesjaX), 'kontrola: zapisana metoda w osobnych Szczegółach').toContainEqual(expect.stringContaining(EGFR_METHOD));

    // Karta A: X wczytana z Karty pacjenta, sesja odtworzona; lekarz poprawia wzrost na 104 cm.
    const A = await kartaKlirensu(context);
    await wczytajZKartyPacjenta(A, x);
    expect(await odtworzSesje(A), 'odtworzenie zapisanej sesji X').toBe(true);
    // fullName pozostaje ukrytym kluczem sesji; to przygotowanie danych kanonicznych,
    // jak wcześniej, a nie wypełnianie usuniętego pytania w interfejsie.
    for (const [id, w] of [['fullName', 'Testowy Jan'], ['age', '4'], ['ageMonths', '6'], ['sex', 'M'], ['weight', '17'], ['height', '104']]) {
      await ustawPole(A, id, w);
    }
    await A.waitForTimeout(800);
    const formularz = await A.evaluate(() => window.collectUserData().clcr);
    expect(formularz.inputs.height).toBe('104');
    expect(formularz.selectedFormula, 'odtworzony formularz zachowuje wybraną formułę X').toBe(sesjaX.selectedFormula);
    expect(tekstySummary(formularz), 'strona przeliczyła eGFR po poprawce wzrostu').toContainEqual(expect.stringContaining(EGFR_96));
    expect(tekstySummary(formularz), 'poprawka wzrostu zachowuje metodę CKiD U25 w Szczegółach').toContainEqual(expect.stringContaining(EGFR_METHOD));
    expect(rozneKlucze(formularz.inputs, sesjaX.inputs), 'sesja formularza różni się od zapisanej tylko antropometrią').toEqual([]);

    const start = await otworzFormularzWizyty(A, x, y, sesjaX);
    // Karta B: X scalona z Y — głowa Y ma dokładnie sesję X.
    await page.evaluate(async (ids) => window.VildaVault.mergePatients(ids.x, ids.y), { x, y });
    expect(await page.evaluate(async (id) => (await window.VildaVault.getPatient(id)).snapshots[0].payload.clcr, y),
      'kontrola: głowa Y po scaleniu = sesja X').toEqual(sesjaX);

    await ponowZapisWizytyNaStarcie(A, start, y);
    const glowaY = await A.evaluate(async (id) => {
      const V = window.VildaVault;
      const p = (await V.getPatient(id)).snapshots[0].payload;
      return { userHeight: p.user && p.user.height, clcr: p.clcr, karty: (await V.listPatients()).length };
    }, y);
    expect(glowaY.karty).toBe(1);
    expect(glowaY.clcr.selectedFormula, 'ponowienie zachowuje wybraną formułę formularza').toBe(formularz.selectedFormula);
    expect([glowaY.userHeight, glowaY.clcr.inputs.height, glowaY.clcr.inputs.weight], 'głowa Y: poprawiony wzrost w danych i w sesji').toEqual([104, '104', '17']);
    expect(tekstySummary(glowaY.clcr), 'głowa Y: wynik policzony z poprawionego wzrostu').toEqual(tekstySummary(formularz));
    expect(tekstySummary(glowaY.clcr)).not.toContainEqual(expect.stringContaining(EGFR_129));

    // Karta C: lekarz wczytuje Y — karta poprzedniego klirensu i „Odtwórz” pokazują eGFR z poprawionego wzrostu.
    const C = await kartaKlirensu(context);
    await wczytajZKartyPacjenta(C, y);
    await expect(C.locator('#prevClcrCard'), 'karta poprzedniego pomiaru jest widoczna').toBeVisible();
    const poprzedni = await C.evaluate(() => {
      const d = document.getElementById('prevClcrCard');
      return d ? d.textContent.replace(/\s+/g, ' ') : '';
    });
    expect(poprzedni, 'karta „Ostatni pomiar (klirens/eGFR)”').toContain(EGFR_96);
    expect(poprzedni).not.toContain(EGFR_129);
    expect(poprzedni, 'karta poprzedniego pomiaru zachowuje również metodę').toContain(EGFR_METHOD);
    expect(await odtworzSesje(C), 'odtworzenie zapisanej sesji Y').toBe(true);
    await C.waitForTimeout(800);
    expect(await C.evaluate(() => document.getElementById('height').value), '„Odtwórz”: wzrost').toBe('104');
    expect(await C.evaluate(() => window.collectUserData().clcr.selectedFormula), '„Odtwórz”: wybrana formuła Y').toBe(glowaY.clcr.selectedFormula);
    const wynikU25 = C.locator('.clcr-result-card[data-clcr-series="ckid_u25"]');
    await expect(wynikU25, '„Odtwórz”: dokładnie jeden wynik U25').toHaveCount(1);
    await expect(wynikU25, '„Odtwórz”: wynik jest widoczny').toBeVisible();
    await expect(wynikU25.locator('.clcr-result-value'), '„Odtwórz”: wynik pacjenta').toHaveText('96');
    await expect(wynikU25.locator('.clcr-result-unit'), '„Odtwórz”: jednostka').toHaveText('mL/min/1,73 m²');
    await expect(wynikU25, '„Odtwórz”: kategoria oszacowania przy jawnych założeniach').toHaveAttribute('data-clcr-category', 'G1');
    await expect(wynikU25).toHaveAttribute('data-clcr-display-label', 'CKiD U25 eGFRcr (2021)');
    await expect(C.locator('.clcr-result-details[data-clcr-formula="ckid_u25"]'), '„Odtwórz”: metoda w Szczegółach').toContainText(EGFR_METHOD);
    await expect(C.locator('.clcr-result-card[data-clcr-series="ckid_u25"][data-clcr-display-value="129"]'), '„Odtwórz”: brak starego wyniku').toHaveCount(0);

    const przedBadaniem = await C.evaluate(id => window.VildaVault.getPatient(id), y);
    await C.locator('#clcrVisitDate').fill('2026-10-14');
    await C.locator('#clcrVisitSaveBtn').click();
    await expect(C.locator('#clcrVisitStatus')).toContainText('Zapisano');
    const badania = await C.evaluate(id => window.VildaVault.listPatientNotesForPatient(id), y);
    expect(badania).toHaveLength(1);
    expect(badania[0]).toMatchObject({ patientId: y, clinicalDateISO: '2026-10-14', category: 'wynik-klirens',
      labResult: { test: 'eGFR — dzieci i młodzież 1–25 lat (kreatynina)', unit: 'mL/min/1,73 m²' } });
    expect(Math.round(badania[0].labResult.valueNum)).toBe(96);
    const zapisane = await C.evaluate(note => window.ClcrSavedCalculation.readSaved(note), badania[0]);
    expect(zapisane).toMatchObject({ valid: true, snapshot: { formulaId: 'ckid_u25', binding: { patientId: y },
      values: { height: '104', Scr: '0.4', ScrUnit: 'mg/dl' } } });
    expect(await C.evaluate(id => window.VildaVault.getPatient(id), y)).toEqual(przedBadaniem);
  });
});
