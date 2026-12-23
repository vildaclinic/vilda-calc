import { expect } from '@playwright/test';
import { createFictionalVault, fictionalPatient, NOTE_B, readyForPatient, shellFrame } from './centile-live-fixture.mjs';
import { openPatientOverview, openVisitAnalysis } from './gabinet-visit-navigation.mjs';
import { visibleChromeMenu } from './chrome-menu-fixture.mjs';
import { MASA, POMIAR_ZEWNETRZNY, WZROST, pacjentka, tylkoLokalnie } from './docpro-zapisz-i-zamknij.mjs';

// P-SPOZYCIE-SESJA (decyzja właściciela 2026-12-14): sesja główna dostaje historię spożycia
// policzoną przez Start po wpisie pomiaru —
// A: powłoka kończy zaplanowane obliczenie Startu przed zapisem przy przejściu do innego panelu;
// B: aktywny Start po zatwierdzonym obliczeniu planuje zwykły zapis sesji, gdy jej historia się różni.
// Ukryty Start nadal niczego nie zapisuje (P-SESJA-AKTYWNY-AUTOR).
// Wyłącznie fikcyjne dane (Fikcyjna Celina z P-DOCPRO-ZAPISZ-ZAMKNIJ), efemeryczny sejf,
// sieć tylko do 127.0.0.1.

const obserwacje = rows => (rows || []).map(row => [row.ageMonths, row.height, row.weight]);

// Każdy zapis sesji głównej w każdej ramce: która ramka, czy była ukryta, czy niósł historię spożycia.
// Do tego chwile wczytania pacjenta i ponowienia „change” 3,2 s po nim (custom-fixes.js, lustro pól).
// Tylko obserwacja (oryginalny setItem wykonuje się zawsze).
async function rejestratorZapisow(page) {
  await page.addInitScript(() => {
    const top = window.top;
    if (!top.__zapisySesji) top.__zapisySesji = [];
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === 'vildaMainSessionV1' && this === window.sessionStorage) {
        let historia = 'nieczytelna';
        try { const h = JSON.parse(value)?.intake?.history; historia = Array.isArray(h) ? h.length : String(h); } catch {}
        top.__zapisySesji.push({ ramka: window.frameElement?.title || 'powloka', ukryta: !!window.frameElement?.hidden, historia, czas: Date.now() });
      }
      return setItem.apply(this, arguments);
    };
    window.__wczytania = [];
    window.__powtorkiLustra = [];
    // Na oknie, nie na dokumencie: ramka zachowuje okno pustego dokumentu startowego.
    for (const typ of ['vilda:patient-loaded', 'vilda:state-restored']) window.addEventListener(typ, () => window.__wczytania.push(Date.now()), true);
    window.addEventListener('change', event => {
      if (!event.isTrusted && event.target?.id === 'sex') window.__powtorkiLustra.push(Date.now());
    }, true);
  });
}
const zapisy = page => page.evaluate(() => window.__zapisySesji.slice());
const znacznik = page => page.evaluate(() => window.__zapisySesji.length);

async function nowaWizyta(page) {
  await tylkoLokalnie(page);
  await rejestratorZapisow(page);
  const dialogi = [];
  page.on('dialog', dialog => { dialogi.push(dialog.message()); dialog.dismiss().catch(() => {}); });
  const { frame: start, ids } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true }, {
    a: pacjentka(),
    b: fictionalPatient({ firstName: 'Beata', sex: 'F', age: 12, height: 150, weight: 41, note: NOTE_B }),
  });
  await openPatientOverview(start, ids.a);
  await openVisitAnalysis(start, 'new');
  await start.waitForFunction(() => window.VildaDataImportExport.getSaveReadiness().ready && !window.__vildaPersistRestoring);
  return { start, ids, dialogi };
}

// Historia w sesji głównej jest tą, którą policzył Start: z pomiarem zewnętrznym i bieżącym, z wynikiem kcal/d.
async function sesjaMaHistorieStartu(owner, start) {
  const sesja = await owner.evaluate(() => window.VildaPersistence.readMainSession()?.intake ?? null);
  expect(Array.isArray(sesja?.history), 'sesja główna ma historię spożycia (nie null)').toBe(true);
  expect(obserwacje(sesja.history)).toContainEqual([POMIAR_ZEWNETRZNY.ageMonths, POMIAR_ZEWNETRZNY.height, POMIAR_ZEWNETRZNY.weight]);
  expect(obserwacje(sesja.history).some(([, height, weight]) => height === Number(WZROST) && weight === Number(MASA)),
    'historia z bieżącym pomiarem').toBe(true);
  const live = await start.evaluate(() => ({ history: window.intakeHistory, kcal: window.intakeEstimatedKcalPerDay }));
  expect(sesja.history, 'sesja = historia kalkulatora Startu').toEqual(live.history);
  expect(Number.isFinite(sesja.estKcalPerDay)).toBe(true);
  expect(sesja.estKcalPerDay).toBe(live.kcal);
}

// A: wpis pomiaru i przejście do DocPro w jednym zadaniu przeglądarki (wariant „natychmiast”
// z P-DOCPRO-ZAPISZ-ZAMKNIJ). Przed P-SPOZYCIE-SESJA jedyny zapis przy przejściu miał
// intake.history: null, a ukryty Start nie odświeżał już sesji.
export async function przejscieDoDocProZarazPoWpisie(page) {
  const { start, dialogi } = await nowaWizyta(page);
  const odWpisu = await znacznik(page);
  const target = await (await visibleChromeMenu(page)).locator('a[href="docpro.html"]').elementHandle();
  const wTymSamymZadaniu = await page.evaluate(([element, masa, wzrost]) => {
    const pane = [...document.querySelectorAll('iframe.app-pane')].find(el => el.title === 'Start').contentWindow;
    for (const [id, value] of [['weight', masa], ['height', wzrost]]) {
      const field = pane.document.getElementById(id);
      field.value = value;
      field.dispatchEvent(new pane.Event('input', { bubbles: true }));
      field.dispatchEvent(new pane.Event('change', { bubbles: true }));
    }
    // Warunek wyścigu: wynik wyzerowany, obliczenie dopiero w kolejce.
    const czeka = pane.intakeHistory === null;
    element.click();
    return czeka;
  }, [target, MASA, WZROST]);
  expect(wTymSamymZadaniu, 'w chwili przejścia historia Startu była wyzerowana').toBe(true);
  const docpro = await shellFrame(page, 'DocPro');
  await readyForPatient(docpro);
  await expect(page.locator('iframe.app-pane[title="Start"]')).toBeHidden();
  const poWpisie = (await zapisy(page)).slice(odWpisu);
  const zeStartu = poWpisie.filter(row => row.ramka === 'Start');
  expect(zeStartu.length, 'Start zapisał sesję przy przejściu').toBeGreaterThan(0);
  expect(zeStartu.filter(row => row.ukryta), 'ukryty Start nic nie zapisuje (P-SESJA-AKTYWNY-AUTOR)').toEqual([]);
  expect(zeStartu.map(row => row.historia), 'zapis przy przejściu niesie policzoną historię').not.toContain('null');
  await sesjaMaHistorieStartu(docpro, start);
  // DocPro odtworzył tę samą historię (ten sam magazyn sesji) i Start w tle już jej nie zmienia.
  await page.waitForTimeout(1500);
  await sesjaMaHistorieStartu(docpro, start);
  expect((await zapisy(page)).slice(odWpisu).filter(row => row.ramka === 'Start' && row.ukryta)).toEqual([]);
  expect(dialogi).toEqual([]);
}

// B: widoczny Start. Pod obciążeniem ostatni zapis sesji (wskaźnik stanu zapisu,
// compareStatusAfterPersist → saveMainSessionNow z force) trafia w chwilę, gdy obliczenie
// spożycia czeka w kolejce, i kasuje odłożony zapis po zdarzeniu. Od P-SPOZYCIE-F5 taki zapis
// niesie wiersze z tabeli (wcześniej: null), ale nadal bez wyniku kcal/d.
// Test ustawia ten układ deterministycznie: ten sam zapis wykonuje się tuż przed obliczeniem
// (jednorazowe opakowanie calcEstimatedIntake). Przed P-SPOZYCIE-SESJA nic później nie
// zapisywało wyniku.
export async function zapisSesjiPrzedKoncemObliczenia(page) {
  const { start, dialogi } = await nowaWizyta(page);
  // Lekarz wpisuje pomiar po ponowieniu „change” 3,2 s po wczytaniu wizyty: to ponowienie planuje
  // zwykły zapis sesji i przypadkiem dopisywało wynik, gdy wpis trafiał przed nie.
  await start.waitForFunction(() => {
    const wczytanie = Math.max(0, ...window.__wczytania);
    return wczytanie > 0 && window.__powtorkiLustra.some(czas => czas >= wczytanie);
  }, null, { timeout: 15_000 });
  const powtorka = await start.evaluate(() => Math.max(...window.__powtorkiLustra));
  await expect.poll(async () => (await zapisy(page)).some(row => row.ramka === 'Start' && row.czas >= powtorka),
    { timeout: 10_000, message: 'zapis sesji po ponowieniu „change” zakończony' }).toBe(true);
  const odWpisu = await znacznik(page);
  await start.evaluate(([masa, wzrost]) => {
    const oblicz = window.calcEstimatedIntake;
    window.calcEstimatedIntake = function () {
      window.calcEstimatedIntake = oblicz;
      const zapisano = window.VildaDataImportExport.saveMainSessionNow({ force: true });
      window.__zapisPrzedObliczeniem = { wynikPrzed: window.intakeHistory, zapisano,
        sesja: window.VildaPersistence.readMainSession()?.intake ?? null };
      return oblicz.apply(this, arguments);
    };
    for (const [id, value] of [['weight', masa], ['height', wzrost]]) {
      const field = document.getElementById(id);
      field.value = value;
      field.dispatchEvent(new Event('input', { bubbles: true }));
      field.dispatchEvent(new Event('change', { bubbles: true }));
    }
  }, [MASA, WZROST]);
  await start.waitForFunction(() => window.__zapisPrzedObliczeniem && Array.isArray(window.intakeHistory));
  const przed = await start.evaluate(() => window.__zapisPrzedObliczeniem);
  expect(przed, 'zapis sesji w czasie, gdy obliczenie czeka: bez wyniku kcal/d')
    .toMatchObject({ wynikPrzed: null, zapisano: true, sesja: { estKcalPerDay: null } });
  expect(przed.sesja.history, 'wiersze z tabeli są już tymi, które zatwierdzi obliczenie')
    .toEqual(await start.evaluate(() => window.intakeHistory));
  await expect.poll(() => start.evaluate(() => window.VildaPersistence.readMainSession()?.intake?.estKcalPerDay ?? null),
    { timeout: 10_000, message: 'Start uzupełnił sesję główną wynikiem obliczenia' }).toBeGreaterThan(0);
  await sesjaMaHistorieStartu(start, start);
  const poWpisie = (await zapisy(page)).slice(odWpisu);
  expect(poWpisie.every(row => row.ramka === 'Start' && !row.ukryta), 'zapisy tylko z aktywnego Startu').toBe(true);
  expect(dialogi).toEqual([]);
}
