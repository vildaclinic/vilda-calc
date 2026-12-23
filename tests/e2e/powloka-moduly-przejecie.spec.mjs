import { expect, test } from '../support/test-czas.mjs';
import { acceptPatientInForm, activeShellFrame as ramka } from '../support/accepted-patient-load.mjs';
import { createFictionalVault, fictionalPatient, NOTE_B, shellFrame, useSavedFixturePlan } from '../support/centile-live-fixture.mjs';
import { openAnonymousForm, openPatientOverview } from '../support/gabinet-visit-navigation.mjs';
import { clearFromMenu, CLOSE_PATIENT, prepareDocProUserFlow } from '../support/clear-current-state-fixture.mjs';
import { openPatientDocuments } from '../support/patient-documents-ui.mjs';

// P-PRZEJECIE-MODULY (zlecenie właściciela 2026-10-06): moduły paneli powłoki nadążają za pacjentem przejętym z sesji
// karty.
//
// Panel powłoki app.html przejmuje pacjenta wczytanego w innej ramce w vildaPersistRestoreAll (P-POWLOKA-ID): bierze go
// z sesji karty, odtwarza formularz i kończy zdarzeniem `vilda:persist-restored`. `vilda:patient-loaded` dostaje tylko
// ramka, która pacjenta wczytała. Zmierzone na `audyt` `8aa4150` w prawdziwej powłoce (dane fikcyjne):
// - Klirens: formularz pokazuje C, a cel zapisu wyników „do karty” to dalej A;
// - DocPro, monitory otyłości i bisfosfonianów: wczytanie C na Start (punkty C = []) uruchamiało w DocPro zapasowy
//   odczyt punktów pacjenta A i zapis ich do wspólnego stanu C; DocPro pokazywał punkty A przy C;
// - DocPro, terapia otyłości: podpowiedź „Z notatek pacjenta: Wegovy” (lek A) zostawała przy C z przyciskiem „Ustaw”;
// - Start, generator epikryzy: krok „Dane urodzeniowe” wypełniony danymi A po przejęciu C — i po „Wyczyść” (czyszczenie
//   leci na window, moduł słuchał tylko na document);
// - Start, pytanie o podział imienia i nazwiska rekordu A zostawało otwarte przy formularzu C;
// - DocPro, wskaźnik zapisu: nazwa i numer zapisu A przy C.
//
// Własne, fikcyjne konto sejfu w efemerycznym profilu przeglądarki; dane wyłącznie fikcyjne.
test.use({ serviceWorkers: 'block' });

const HASLO = 'E2e#PrzejecieModuly!26';

async function powlokaZKontem(page) {
  await page.addInitScript(() => {
    try {
      window.localStorage.setItem('vilda-terms-accepted-v1',
        JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() }));
    } catch { /* brak storage — pomiń */ }
  });
  await page.goto('/app.html', { waitUntil: 'load' });
  let start = await shellFrame(page); // przy zakładaniu fikcyjnego konta formularz jest jeszcze zasłonięty
  await start.evaluate(async (pw) => window.VildaVault.createUser(pw, { label: 'e2e', iterations: 10000 }), HASLO);
  await page.reload({ waitUntil: 'load' });
  start = await ramka(page, 'Start');
  await start.waitForFunction(() => window.VildaVault.isUnlocked() && typeof window.applyLoadedData === 'function');
  await page.waitForTimeout(2000);
  return start;
}

// Ten sam format co collectUserData(). Odtworzenie w innej ramce
// przyjmuje jako punkt odniesienia tylko rekord z oznaczeniem wersji.
const zaloz = (ctx, payload) => ctx.evaluate(async (p) =>
  (await window.VildaVault.savePatient({ version: 1, ...p }, { dedup: false })).patientId, payload);

/* Wczytanie tak, jak robi to lista pacjentów (ścieżka source:"pick" z vilda_auth_ui.js). */
async function wczytaj(ctx, pid) {
  await acceptPatientInForm(ctx, pid);
  await ctx.waitForTimeout(1800); // kaskada zerowania pól i modal „Co chcesz zrobić?"
  if (await ctx.evaluate(() => Boolean(document.getElementById('vildaLcmNew')))) {
    await ctx.evaluate(() => document.getElementById('vildaLcmNew').click());
    await ctx.waitForTimeout(400);
  }
}

async function panel(page, trasa, tytul) {
  await page.evaluate((t) => window.VildaShell.navigate(t), trasa);
  await expect.poll(() => page.evaluate(() => location.hash)).toBe(`#/${trasa}`);
  const r = await ramka(page, tytul);
  await r.waitForFunction(() => window.VildaVault.isUnlocked() && typeof window.applyLoadedData === 'function');
  await page.waitForTimeout(2000);
  return r;
}

const user = (ln, fn, extra = {}) => ({ lastName: ln, firstName: fn, sex: 'M', age: 12, ageMonths: 0, height: 150, weight: 60, ...extra });
const C = { name: 'Probny Cezary', user: user('Probny', 'Cezary') };

/* Pierwszy krok „Dalej” otwiera dane urodzeniowe w kreatorze PRO. */
async function epikryzaUrodzenie(ctx, patientId) {
  await ctx.waitForFunction(() => window.VildaDataImportExport.getSaveReadiness().ready, null, { timeout: 20000 });
  expect(await ctx.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBe(patientId);
  if (patientId) {
    await ctx.waitForFunction(() => window.VildaHomeGrowth.canOpenEpicrisis(), null, { timeout: 15000 });
    const docs = await openPatientDocuments(ctx.page());
    await docs.locator('[data-patient-documents-epicrisis]').click();
  } else {
    expect(await ctx.evaluate(() => window.VildaEpicrisisUI.show())).toBe(true);
  }
  const wizard = ctx.locator('#vilda-epicrisis-overlay');
  await expect(wizard).toBeVisible();
  const next = wizard.getByRole('button', { name: /Dalej/ });
  await next.click();
  await expect(wizard.locator('#epi-gest-weeks')).toBeVisible();
  const pola = await ctx.evaluate(() => ['epi-gest-weeks', 'epi-gest-days', 'epi-birth-weight']
    .map((id) => document.getElementById(id).value).join('|'));
  for (let krok = 0; krok < 3; krok++) await next.click();
  await wizard.getByRole('button', { name: /Generuj epikryzę/ }).click();
  const tekst = await wizard.locator('textarea').inputValue();
  expect(tekst.trim().length).toBeGreaterThan(0);
  await ctx.evaluate(() => window.VildaEpicrisisUI.close());
  await expect(wizard).toHaveCount(0);
  return { pola, zawieraMaseA: tekst.includes('1650') };
}

test('Klirens: cel zapisu wyników „do karty” to pacjent przejęty z sesji karty, nie poprzedni', async ({ page }) => {
  test.setTimeout(200_000);
  const start = await powlokaZKontem(page);
  const idA = await zaloz(start, { name: 'Testowy Adam', user: user('Testowy', 'Adam') });
  const idC = await zaloz(start, C);
  const k = await panel(page, 'klirens', 'Kalkulator klirensu');
  await wczytaj(k, idA);
  const cel = () => k.evaluate(() => window.ClcrVisitSave.resolveCurrentPatientId());
  expect(await cel(), 'kontrola: Klirens z A zapisuje do A').toBe(idA);

  await panel(page, 'start', 'Start');
  await wczytaj(await ramka(page, 'Start'), idC);
  await panel(page, 'klirens', 'Kalkulator klirensu');
  await expect(k.locator('#patientName')).toHaveText('Probny Cezary', { timeout: 15000 });
  await expect.poll(cel, { timeout: 10000, message: 'formularz C — cel zapisu C' }).toBe(idC);
  // Sprawdzamy także rzeczywisty zapis z kalkulatora po zmianie osoby.
  const wyniki = id => k.evaluate(pid => window.VildaVault.listPatientNotesForPatient(pid), id);
  expect(await wyniki(idA)).toEqual([]);
  expect(await wyniki(idC)).toEqual([]);
  await k.evaluate(() => window.ClcrUiWorkflow.selectFormula('ckid_u25'));
  await k.waitForFunction(() => window.ClcrUiWorkflow.state.activeFormulaId === 'ckid_u25' && window.clcrIsResetting !== true);
  await k.evaluate(() => {
    const pola = { age: '12', ageMonths: '0', height: '150', Scr: '0.60',
      ScrUnit: 'mg/dl', ScrAssay: 'enzymatic_idms', creatinineState: 'stable' };
    for (const [id, value] of Object.entries(pola)) {
      const field = document.getElementById(id);
      field.value = value;
      field.dispatchEvent(new Event('change', { bubbles: true }));
    }
    window.clcrUpdate();
  });
  await expect(k.locator('#clcrVisitSaveBtn')).toBeEnabled();
  await k.locator('#clcrVisitSaveBtn').click({ timeout: 10000 });
  await expect(k.locator('#clcrVisitStatus')).toContainText('Zapisano', { timeout: 15000 });
  expect(await wyniki(idC)).toMatchObject([{ patientId: idC, category: 'wynik-klirens',
    labResult: { test: 'eGFR — dzieci i młodzież 1–25 lat (kreatynina)' } }]);
  expect(await wyniki(idA)).toEqual([]);
});

test('DocPro: monitory otyłości i bisfosfonianów nie przenoszą punktów A do C; podpowiedź leku A znika', async ({ page }) => {
  test.setTimeout(200_000);
  const start = await powlokaZKontem(page);
  const punkt = (type, dateISO, weight) => ({
    type, ageYears: 12, ageMonths: 0, weight, height: 150, bmi: +(weight / 2.25).toFixed(1), dose: '2,4 mg / tydz.', dateISO,
    drug: 'Wegovy (semaglutyd) – s.c. 1×/tydz.', substance: 'semaglutide',
  });
  const idA = await zaloz(start, {
    name: 'Testowy Adam', user: user('Testowy', 'Adam'),
    obesityTherapyPoints: [punkt('start', '2026-01-10', 70), punkt('continue', '2026-04-10', 66)],
    bisphosTherapyPoints: [{ type: 'start', dateISO: '2026-02-01', ageYears: 12, ageMonths: 0, weight: 60, drug: 'Pamidronian', dose: '1 mg/kg' }],
  });
  const idC = await zaloz(start, C);
  await start.evaluate(async (id) => window.VildaVault.savePatientNote({
    patientId: id, title: 'Wegovy', body: 'Włączenie.', category: 'treatment', medication: { name: 'Wegovy', action: 'start', dose: '0,25 mg' },
  }), idA);

  const d = await panel(page, 'docpro', 'DocPro');
  await wczytaj(d, idA);
  const docpro = () => d.evaluate(() => {
    const p = document.getElementById('obesityMonDrugSuggest');
    return {
      otylosc: (window.obesityTherapyPoints || []).length,
      bisfosfoniany: (window.bisphosTherapyPoints || []).length,
      podpowiedz: p && p.style.display !== 'none' ? p.textContent.replace(/\s+/g, ' ').slice(0, 40) : null,
    };
  });
  await expect.poll(docpro, { timeout: 10000, message: 'kontrola: DocPro z A' })
    .toEqual({ otylosc: 2, bisfosfoniany: 1, podpowiedz: 'Z notatek pacjenta: Wegovy (ostatnia daw' });

  await panel(page, 'start', 'Start');
  const s = await ramka(page, 'Start');
  await wczytaj(s, idC);
  await page.waitForTimeout(2500); // dłużej niż opóźniony zapasowy odczyt z sejfu w ramce DocPro
  // Wspólny stan karty przeglądarki (moduły zapisują punkty przez adapter VildaPersistence).
  expect(await s.evaluate(() => ['OBESITY_THERAPY_POINTS', 'BISPHOS_THERAPY_POINTS'].map((k) => {
    const v = window.sessionStorage.getItem(k) ?? window.localStorage.getItem(k);
    return v ? JSON.parse(v).length : 0;
  })), 'wspólny stan C bez punktów A').toEqual([0, 0]);

  await panel(page, 'docpro', 'DocPro');
  await expect(d.locator('#lastName')).toHaveValue('Probny', { timeout: 15000 });
  await page.waitForTimeout(1500);
  expect(await docpro(), 'DocPro z C: bez punktów i bez podpowiedzi leku A').toEqual({ otylosc: 0, bisfosfoniany: 0, podpowiedz: null });
});

test.describe('Start: epikryza i podział nazwiska po zmianie osoby z DocPro', () => {
  test('dane urodzeniowe i tekst dokumentu po powrocie do A i „Wyczyść”', async ({ page }) => {
    test.setTimeout(240_000);
    const { frame: start, ids } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true }, {
      // Dokumenty wymagają aktualnego wyniku analizy wzrostu również w podglądzie wizyty.
      a: { ...fictionalPatient(), perinatal: { gestationalWeeks: 34, gestationalDays: 2, birthWeightG: 1650, birthLengthCm: 41 } },
      b: fictionalPatient({ firstName: 'Beata', sex: 'F', age: 12, height: 150, weight: 41, note: NOTE_B }),
    });
    const historia = () => start.evaluate(ids => Promise.all(Object.values(ids).map(async id =>
      (await window.VildaVault.getPatient(id)).snapshots)), ids);
    const przed = await historia();
    const daneA = { pola: '34|2|1650', zawieraMaseA: true };
    const bezA = { pola: '||', zawieraMaseA: false };
    await openPatientOverview(start, ids.a);
    expect(await epikryzaUrodzenie(start, ids.a), 'kontrola: epikryza A').toEqual(daneA);

    const docpro = await panel(page, 'docpro', 'DocPro');
    // Nowy dokument DocPro odtwarza wizytę konta PRO dopiero po potwierdzeniu
    // planu w tym dokumencie (P-PRO-HISTORY, #1362).
    await useSavedFixturePlan(docpro);
    await prepareDocProUserFlow(docpro);
    await expect(docpro.locator('#firstName')).toHaveValue('Antoni');
    // Wywołanie bazy z DocPro prowadzi w Gabinecie do wyboru karty na Start.
    await openPatientOverview(start, ids.b);
    await expect(page.locator('iframe.app-pane[title="Start"]')).toBeVisible();
    await expect(start.locator('#firstName')).toHaveValue('Beata');
    expect(await epikryzaUrodzenie(start, ids.b), 'epikryza B bez danych urodzeniowych A').toEqual(bezA);
    await openPatientOverview(start, ids.a);
    expect(await epikryzaUrodzenie(start, ids.a), 'kontrola: znów A').toEqual(daneA);

    await clearFromMenu(page, CLOSE_PATIENT);
    await expect(start.locator('[data-vhome-screen="office"]')).toBeVisible({ timeout: 20000 });
    await expect(start.locator('#lastName')).toHaveValue('');
    expect(await start.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBeNull();
    await start.locator('#gbEntryHeader').getByRole('button', { name: 'Start' }).click();
    await expect(start.locator('#vhomeGabinetStart [data-entry="rapid"]')).toBeVisible();
    await openAnonymousForm(start);
    expect(await epikryzaUrodzenie(start, null), 'po „Wyczyść” bez danych urodzeniowych A').toEqual(bezA);
    expect(await historia()).toEqual(przed);
  });

  test('pytanie o podział nazwiska A znika po przejęciu C z DocPro', async ({ page }) => {
    test.setTimeout(200_000);
    const start = await powlokaZKontem(page);
    const idA = await zaloz(start, { name: 'Adam Testowy', user: { sex: 'M', age: 12, ageMonths: 0, height: 150, weight: 60 } });
    const idC = await zaloz(start, C);
    // W bieżącym Gabinecie wybór zachowuje tożsamość z wizyty. Pytanie
    // o stary rekord jednopolowy należy do formularza sprzed włączenia Gabinetu.
    // Ćwiczymy jego ścieżkę zgodności w ramce Start z pełnym zatwierdzeniem.
    await start.evaluate(() => { window.__VILDA_HOME_GABINET_PREVIEW__ = false; });
    await wczytaj(start, idA);
    await expect(start.locator('#vnfFix')).toBeVisible();
    await expect(start.locator('#vnfFix')).toContainText('Testowy');
    await wczytaj(await panel(page, 'docpro', 'DocPro'), idC);
    const s = await panel(page, 'start', 'Start');
    await expect(s.locator('#lastName')).toHaveValue('Probny', { timeout: 15000 });
    await expect(s.locator('#firstName')).toHaveValue('Cezary');
    expect(await s.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBe(idC);
    await expect(s.locator('#vnfFix'), 'pytanie A nie zostaje przy C').toBeHidden();
  });
});

test('DocPro: wskaźnik zapisu po powrocie „Wstecz” pokazuje pacjenta C, nie A', async ({ page }) => {
  test.setTimeout(200_000);
  const start = await powlokaZKontem(page);
  const idA = await zaloz(start, { name: 'Testowy Adam', user: user('Testowy', 'Adam') });
  const idC = await zaloz(start, C);
  const d = await panel(page, 'docpro', 'DocPro');
  await wczytaj(d, idA);
  const nazwa = () => d.evaluate(() => window.VildaSaveStatusIndicator.getLastPatientName());
  expect(await nazwa(), 'kontrola: wskaźnik z A').toBe('Testowy Adam');

  await panel(page, 'start', 'Start');
  await wczytaj(await ramka(page, 'Start'), idC);
  await page.evaluate(() => window.history.back());
  await expect(page).toHaveURL(/#\/docpro$/);
  await expect(page.locator('iframe.app-pane[title="DocPro"]')).toBeVisible();
  await expect(d.locator('#lastName')).toHaveValue('Probny', { timeout: 15000 });
  await expect.poll(nazwa, { timeout: 10000 }).toBe('Probny Cezary');
});
