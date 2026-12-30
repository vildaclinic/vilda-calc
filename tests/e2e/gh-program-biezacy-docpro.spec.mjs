import { expect, test } from '../support/test-czas.mjs';
import { acceptPatientInForm } from '../support/accepted-patient-load.mjs';
import { zaloguj } from '../support/gh-wznowienie.mjs';
import { G_DO_I, I_DO_G } from '../support/karta-leczenie.mjs';

// P-GH-PROGRAM-BIEZACY (decyzja właściciela 2026-11-23: „popraw program w formularzu monitora DocPro”;
// docs/clinical/ALGORITHMS.md) — komputer. PRAWDZIWE DocPro: pole „Program terapeutyczny” (#therProg, zablokowane przy
// punktach) i wiersz „Program terapeutyczny: …” nad tabelą biorą program bieżący kursu (jak Karta pacjenta), nie program
// Włączenia; lista preparatów, podpowiedź dawki, nowy punkt z karty, formularz wsteczny i wizyta kontrolna w Terminarzu
// idą za polem. Dotąd (audyt e163b85a) po Włączeniu Increlex (IGF-1) i Kontynuacjach Genotropin (SNP) — IGF-1.
// Listę punktów zasiewamy w pamięci modułu, jak inne testy GH. Dane wyłącznie FIKCYJNE; własne konto sejfu.
// P-GH-PROGRAM-EDYCJA (decyzja właściciela 2026-11-23: „popraw edycję punktu (pytanie 17)”): przy edycji punktu pole
// i program zapisany edycją = program edytowanego punktu (bez programu — program bieżący kursu z chwili punktu), nie
// program Włączenia — GPB-9, GPB-10 i zmienione GPB-7. Dotąd (audyt 77cb60dc) edycja Kontynuacji Genotropin po I→G
// zapisywała IGF-1. Po przeglądzie (2026-11-23) — GPB-11: punkt bez programu bierze rodzaj z preparatu wybranego
// w formularzu edycji, a formularz wsteczny otwarty w trakcie edycji — program i lek bieżący kursu.
test.use({ serviceWorkers: 'block' });

// 5a (E5 3–4): GH w DocPro tylko do odczytu — Włączenie, Kontynuacja, Wsteczny punkt, Edytuj i Usuń w monitorze oraz
// „Dodaj wizytę kontrolną do Terminarza” w karcie GH nic nie zmieniają. Testy, które dodają, poprawiają albo usuwają
// punkt w monitorze DocPro albo dodają z karty wizytę kontrolną (GPB-1–3, GPB-6–7, GPB-9–11), działają w trybie edycji
// DocPro (droga cofnięcia 5a do etapu 5b, tests/support/gh-docpro-tryb.mjs). GPB-4, GPB-5 i GPB-8 tylko czytają pole
// i wiersz programu, więc zostają w trybie produkcyjnym.
test.describe('GPB-1–3 w trybie edycji DocPro: Kontynuacja z karty, formularz wsteczny, wizyta w Terminarzu, edycja punktu', () => {
  test.use({ ghDocProTrybEdycji: true });

});

test('GPB-5 I→G z sejfu: wczytanie pacjenta na DocPro, karta i „Monitorowanie” — SNP; po odświeżeniu strony (F5) dalej SNP z listą SNP', async ({ page }) => {
  test.setTimeout(150_000);
  await zaloguj(page);
  const pid = await page.evaluate(async (r) => (await window.VildaVault.savePatient(r, { dedup: false })).patientId, I_DO_G);
  await page.goto('/docpro.html', { waitUntil: 'load' });
  await page.waitForFunction(() => typeof window.refreshGHTherapyMonitor === 'function' && Boolean(window.vildaGhIgfPersistApi)
    && typeof window.applyLoadedData === 'function', null, { timeout: 60000 });
  await acceptPatientInForm(page, pid);
  await expect.poll(() => page.evaluate(() => (window.ghTherapyPoints || []).length)).toBe(3);
  await page.evaluate(() => {
    window.vildaGhIgfPersistApi.ensureMounted();
    document.getElementById('ghIgfTherapyCard').style.display = 'block';
    window.ghActivateTab('mon');
  });
  await expect(page.locator('#ghTherapyTbody tr.gh-program-row')).toHaveText('Program terapeutyczny: SNP');
  const pole = () => page.evaluate(() => ({
    program: document.getElementById('therProg').value, zablokowane: document.getElementById('therProg').disabled,
    lekNaLiscie: [...document.getElementById('therDrug').options].some((o) => o.value === 'Genotropin 12 mg'),
  }));
  expect(await pole()).toEqual({ program: 'SNP', zablokowane: true, lekNaLiscie: true });
  await page.waitForTimeout(800); // zapis stanu DocPro (z opóźnieniem po zmianie)
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => typeof window.refreshGHTherapyMonitor === 'function' && Boolean(window.vildaGhIgfPersistApi), null, { timeout: 60000 });
  await page.waitForTimeout(2500); // odtworzenie stanu DocPro
  await expect.poll(() => page.evaluate(() => (window.ghTherapyPoints || []).length)).toBe(3);
  expect(await pole()).toEqual({ program: 'SNP', zablokowane: true, lekNaLiscie: true });
  await expect(page.locator('#ghTherapyTbody tr.gh-program-row')).toHaveText('Program terapeutyczny: SNP');
});

// 5a (E5 3–4): Kontynuacja z karty i edycja punktu w monitorze — tryb edycji DocPro (opis nad GPB-1–3).
test.describe('GPB-6–7 w trybie edycji DocPro: Kontynuacja z karty i edycja punktu', () => {
  test.use({ ghDocProTrybEdycji: true });

});

// Zdarzenie „load” nie znaczy, że nowy dokument wznowił już zalogowaną sesję. Do tego czasu sejf odmawia
// odczytu („Zaloguj się, by pobrać pacjenta.”), więc test czeka przed pierwszym `getPatient`.
const czekajNaKonto = (page) => page.waitForFunction(() => window.VildaAuthUI?.isBootReady() && window.VildaVault?.isUnlocked()
  && window.VildaDataImportExport?.getSaveReadiness().ready);

test('DocPro: samo zdarzenie o wczytaniu pacjenta nie potwierdza zapisu jego kopii', async ({ page }) => {
  test.setTimeout(150_000);
  await zaloguj(page);
  const pid = await page.evaluate(async r => (await window.VildaVault.savePatient(r, { dedup: false })).patientId, G_DO_I);
  await page.goto('/docpro.html', { waitUntil: 'load' });
  await czekajNaKonto(page);
  await page.evaluate(() => window.VildaDataImportExport.whenInitialMainSessionRestoreSettled());
  const przed = await page.evaluate(async id => {
    const patient = await window.VildaVault.getPatient(id);
    const snapshot = patient.snapshots[0];
    // Symulacja starego nadawcy, który nie przekazuje potwierdzenia z operacji wczytania.
    window.applyLoadedData(structuredClone(snapshot.payload));
    document.dispatchEvent(new CustomEvent('vilda:patient-loaded', {
      detail: { patientId: id, savedAtISO: snapshot.savedAtISO, snapshotCount: patient.snapshotCount, source: 'pick' },
    }));
    return patient.snapshots;
  }, pid);
  await expect.poll(() => page.evaluate(() => ({
    punkty: window.ghTherapyPoints?.length,
    niepotwierdzony: window.VildaDataImportExport.hasUnconfirmedMainSessionWrite(),
    stan: window.VildaSaveStatusIndicator.getState(),
  }))).toEqual({ punkty: 2, niepotwierdzony: true, stan: 'dirty' });
  expect(await page.evaluate(async id => (await window.VildaVault.getPatient(id)).snapshots, pid)).toEqual(przed);
});

test('DocPro: odrzuca inną osobę w wizycie i spóźniony odczyt A po zmianie osoby lub konta', async ({ page }) => {
  test.setTimeout(150_000);
  await zaloguj(page);
  const ids = await page.evaluate(async records => {
    const result = [];
    for (const record of records) result.push((await window.VildaVault.savePatient(record, { dedup: false })).patientId);
    return result;
  }, [I_DO_G, G_DO_I]);
  const [a, b] = ids;
  expect(a).not.toBe(b);
  await page.goto('/docpro.html', { waitUntil: 'load' });
  await czekajNaKonto(page);
  const historia = () => page.evaluate(ids => Promise.all(ids.map(async id => (await window.VildaVault.getPatient(id)).snapshots)), ids);
  const przed = await historia();
  await acceptPatientInForm(page, a);

  // Odczyt rozpoczęty dla A. Zachowujemy w tym dokumencie rzeczywiste uprawnienie
  // do dokończenia wczytania, z danymi z sejfu, bez ich stosowania w formularzu.
  const rozpocznij = () => page.evaluateHandle(async id => {
    const api = window.VildaDataImportExport;
    const token = api.captureAcceptedPatientLoad({ patientId: id });
    const data = (await window.VildaVault.getPatient(id)).snapshots[0].payload;
    if (!api.isAcceptedPatientLoadCurrent(token)) throw new Error('Nie rozpoczęto wczytywania A');
    return other => {
      const payload = other ? { ...data, visit: { ...data.visit, patientId: other } } : data;
      const calls = [];
      const ok = api.runAcceptedPatientLoad(token, payload, {
        apply: () => calls.push('apply'), publish: () => calls.push('publish'),
      });
      return { ok, calls };
    };
  }, a);
  const odrzucony = { ok: false, calls: [] };
  const bledny = await rozpocznij();
  expect(await bledny.evaluate((finish, id) => finish(id), b)).toEqual(odrzucony);

  const opozniony = await rozpocznij();
  await acceptPatientInForm(page, b);
  expect(await opozniony.evaluate(finish => finish())).toEqual(odrzucony);
  await expect(page.locator('#firstName')).toHaveValue('Gerwazy');
  expect(await page.evaluate(() => window.ghTherapyPoints.map(point => point.id))).toEqual(['gi-s', 'gi-c']);
  await acceptPatientInForm(page, a);
  expect(await opozniony.evaluate(finish => finish())).toEqual(odrzucony);
  await expect(page.locator('#firstName')).toHaveValue('Ignacy');
  expect(await page.evaluate(() => window.ghTherapyPoints.map(point => point.id))).toEqual(['ig-s', 'ig-c1', 'ig-c2']);
  expect(await historia()).toEqual(przed);

  const poprzednieKonto = await rozpocznij();
  const konto = await page.evaluate(() => window.VildaVault.getCurrentUser().userId);
  await page.evaluate(() => window.VildaVault.createUser('DrugieFikcyjne#2026', { label: 'Drugie konto testowe', iterations: 10000 }));
  expect(await page.evaluate(() => window.VildaVault.getCurrentUser().userId)).not.toBe(konto);
  expect(await poprzednieKonto.evaluate(finish => finish())).toEqual(odrzucony);
});

// 5a (E5 3–4): edycja i usuwanie punktów w monitorze, formularz wsteczny — tryb edycji DocPro (opis nad GPB-1–3).
test.describe('GPB-9–11 w trybie edycji DocPro: edycja i usuwanie punktu, formularz wsteczny w trakcie edycji', () => {
  test.use({ ghDocProTrybEdycji: true });

  // Punkt bez programu i punkt niespójny (fikcyjne zapisy w starym kształcie).
  const BEZ_PROGRAMU = [I_DO_G.ghTherapyPoints[0], I_DO_G.ghTherapyPoints[1], { ...I_DO_G.ghTherapyPoints[2], program: null }];

});
