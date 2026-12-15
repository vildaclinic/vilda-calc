// Pomocniki e2e P-GH-PUNKTY-KARTA, rata 3 (punkt wsteczny, edycja i usuwanie punktu w Karcie pacjenta w Gabinecie).
// Wszystkie osoby i punkty leczenia są fikcyjne; sejf efemeryczny. Wzorce: tests/e2e/home-gabinet-gh-punkty.spec.mjs (rata 2).
import fs from 'node:fs';
import { expect } from './test-czas.mjs';
import { openPatientOverview, openVisitAnalysis, runCardAction } from './gabinet-visit-navigation.mjs';
import { createFictionalVault, fictionalPatient, shellFrame } from './centile-live-fixture.mjs';

export const HEADER = '#vhomeGabinetHeader';
export const NATIVE = '.vhome-native-patient-card';
export const TREATMENT = `${NATIVE} [data-treatment-root]`;
export const GH = `${TREATMENT} [data-treatment-module="gh-igf"]`;
export const BLOCK = `${GH} .vpt-ghp`;
export const DIALOG = '#vhomeGhPointDialog';

export const point = (id, type, ageYears, ageMonths, weight, height, mgPerDay, extra = {}) => ({ id, type, ageYears, ageMonths,
  weight, height, boneAge: null, dose: mgPerDay / weight, doseUnit: 'mg/kg/d', drug: 'Omnitrope 10 mg', program: 'SNP', igf1: null,
  igf1Unit: 'ng/mL', igf1DaysSinceDose: null, doseAbs: mgPerDay, ...extra });

// Moduł bloku z podmienionym przełącznikiem decyzji (wariant alternatywny do testu, jak rata 2 dla Q1) — plik z dysku
// (albo `zrodlo` — kolejny przełącznik w tym samym wariancie), tylko w odpowiedzi tego testu.
const MODUL = new URL('../../vilda_gh_punkty_karta.js', import.meta.url);
export function modulZDecyzja(klucz, wartosc, zrodlo = fs.readFileSync(MODUL, 'utf8')) {
  const wzor = new RegExp(`(\\b${klucz}: )(true|false)`);
  if (!wzor.test(zrodlo)) throw new Error('brak przełącznika ' + klucz);
  return zrodlo.replace(wzor, `$1${wartosc}`);
}

// Monitor GH DocPro (gh_therapy_monitor.js) w wariancie usuwania jak przed krokiem 3 (R-02): punkt z wcześniejszej wizyty
// usuwa się „Usuń” w otwartej wizycie (GH_UNIEWAZNIANIE_WCZESNIEJSZYCH = false). Dla testów zapisu wizyty po usunięciu
// w DocPro: `route` — obsługa page.route (zwraca true, gdy odpowiedziała).
const MONITOR = new URL('../../gh_therapy_monitor.js', import.meta.url);
export function monitorBezUniewaznien() {
  const zrodlo = fs.readFileSync(MONITOR, 'utf8'), wzor = /(const GH_UNIEWAZNIANIE_WCZESNIEJSZYCH = )true;/;
  if (!wzor.test(zrodlo)) throw new Error('brak przełącznika GH_UNIEWAZNIANIE_WCZESNIEJSZYCH');
  const body = zrodlo.replace(wzor, '$1false;');
  return route => {
    if (!new URL(route.request().url()).pathname.endsWith('/gh_therapy_monitor.js')) return false;
    route.fulfill({ status: 200, contentType: 'text/javascript; charset=utf-8', body });
    return true;
  };
}

// older — starsze wizyty pierwszej osoby: [dzień, wiek (lata), wzrost, masa, liczba pierwszych punktów listy] (porównanie wizyt
// w Analizie ma wtedy poprzednią wizytę; wzorzec sondy przeładowania).
// kanalPoprawki — R-01 (zasady dokumentacji medycznej, decyzja właściciela 2026-12-07): bez otwartej wizyty Karta nie zmienia
// punktów (DECYZJE.zmianyPozaWizyta = false). Kanał „poprawka” raty 3 zostaje w kodzie, nieosiągalny z interfejsu (decyzja 3 A);
// jego testy działają na wariancie modułu z przełącznikiem true.
// usuwanieWczesniejszych — krok 3 (R-02, decyzje właściciela 2026-12-08): w otwartej wizycie punkt z wcześniejszej wizyty
// (w fiksturze: każdy punkt zapisany przed testem) się unieważnia, nie usuwa. Testy mechaniki usuwania na takich punktach
// działają na wariancie modułu z DECYZJE.uniewaznianieWczesniejszych = false (usuwanie jak przed krokiem 3).
export async function setup(page, { points = [], firstName = 'Punkty-Wsteczny', shell = false, age = 13, height = 158,
  weight = 46, others = [], modul = null, older = [], kanalPoprawki = false, usuwanieWczesniejszych = false } = {}) {
  if (kanalPoprawki && !modul) modul = modulZDecyzja('zmianyPozaWizyta', 'true');
  if (usuwanieWczesniejszych) modul = modulZDecyzja('uniewaznianieWczesniejszych', 'false', modul || undefined);
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (!(url.hostname === '127.0.0.1' || ['data:', 'blob:'].includes(url.protocol))) return route.abort();
    if (modul && url.pathname.endsWith('/vilda_gh_punkty_karta.js')) {
      return route.fulfill({ status: 200, contentType: 'text/javascript; charset=utf-8', body: modul });
    }
    // 5a: fallback, nie continue — trasa strony ma pierwszeństwo przed trasami kontekstu, a przełącznik
    // test.use({ ghDocProTrybEdycji: true }) podaje monitor i kartę GH DocPro trasą kontekstu (gh-docpro-tryb.mjs).
    return route.fallback();
  });
  const fixture = await createFictionalVault(page, { shell, waitForAccountReadyBeforeReload: true });
  const records = [{ firstName, age, height, weight, points }, ...others].map(spec => {
    const record = fictionalPatient({ firstName: spec.firstName, sex: spec.sex, age: spec.age ?? 13, height: spec.height ?? 158,
      weight: spec.weight ?? 46 });
    record.ghTherapyPoints = spec.points || [];
    return record;
  });
  const ids = await fixture.frame.evaluate(async list => {
    const out = [];
    for (const record of list) out.push((await window.VildaVault.savePatient(record, { dedup: false })).patientId);
    return out;
  }, records);
  if (older.length) {
    await fixture.frame.evaluate(async ({ patientId, older }) => {
      const saved = (await window.VildaVault.getPatient(patientId)).snapshots[0].payload;
      for (const [day, years, h, m, n] of older) {
        const visit = structuredClone(saved);
        visit.visit = window.VildaVisitContext.create({ patientId, clinicalDateISO: day });
        visit.user = { ...visit.user, measuredAtISO: day, age: years, ageMonths: 0, height: h, weight: m };
        visit.ghTherapyPoints = (saved.ghTherapyPoints || []).slice(0, n);
        await window.VildaVault.savePatient(visit, { patientId, dedup: false });
      }
    }, { patientId: ids[0], older });
  }
  await openPatientOverview(fixture.frame, ids[0]);
  return { ...fixture, id: ids[0], ids };
}
export async function measure(frame, height, weight) {
  await frame.locator('#weight').fill(weight); await frame.locator('#weight').dispatchEvent('change');
  await frame.locator('#height').fill(height); await frame.locator('#height').dispatchEvent('change');
  await frame.locator('#height').blur();
  await frame.waitForFunction(() => window.VildaDataImportExport.getSaveReadiness().ready);
}
// Zakładka karty leczenia GH w Gabinecie (decyzje właściciela 2026-12-09): „Przegląd”, „Wydanie leku”, „Punkty leczenia”,
// „Trend dawki”, „Analiza”. Pacjent bez karty GH (bez zapisanych punktów) ma bloki pod nagłówkiem sekcji, bez zakładek.
export const ghTab = (frame, name) => frame.locator(`${GH} .vilda-kg-seg`).getByRole('tab', { name, exact: true });
export async function chooseGhTab(frame, name) {
  const tab = ghTab(frame, name);
  await tab.click();
  await expect(tab).toHaveAttribute('aria-selected', 'true');
}
// Karta → Leczenie; blok punktów w zakładce „Punkty leczenia” (o ile karta GH ma zakładki).
export async function openTreatment(frame, { tab = 'Punkty leczenia' } = {}) {
  await frame.locator(HEADER).getByRole('tab', { name: 'Przegląd', exact: true }).click();
  await expect(frame.locator(NATIVE)).toBeVisible();
  await frame.locator(`${NATIVE} .vhome-b1-nav [data-tab="treatment"]`).click();
  await showGhBlock(frame, tab);
}
// Pokazuje blok zakładki (tab) karty GH; bez zakładek blok punktów stoi pod nagłówkiem sekcji.
export async function showGhBlock(frame, tab = 'Punkty leczenia') {
  const target = ghTab(frame, tab);
  await expect.poll(async () => await target.isVisible() || await frame.locator(BLOCK).isVisible(), { timeout: 30_000 }).toBe(true);
  if (await target.isVisible()) {
    if (await target.getAttribute('aria-selected') !== 'true') await chooseGhTab(frame, tab);
  }
  if (tab === 'Punkty leczenia') await expect(frame.locator(BLOCK)).toBeVisible();
}
export async function analysis(frame) {
  const tab = frame.locator(HEADER).getByRole('tab', { name: 'Analiza', exact: true });
  await tab.click();
  await expect(tab).toHaveAttribute('aria-selected', 'true');
}
export const encounter = (frame, id) => frame.evaluate(patientId => window.VildaHomeEncounter.state(patientId), id);
export async function quiet(frame, id) {
  await frame.waitForFunction(patientId => {
    const state = window.VildaHomeEncounter.state(patientId);
    return !state.busy && !window.__vildaPersistRestoring && !(window.VildaDobAge && window.VildaDobAge.restorePending())
      && window.VildaDataImportExport.getSaveReadiness().ready && window.VildaPanelPacjent.wlasciciel() === patientId;
  }, id, { timeout: 60_000 });
}
// Nowa wizyta z pomiarem (Analiza), potem Karta → Leczenie.
export async function newVisit(frame, id, height = '160.4', weight = '47.6', options = {}) {
  await openVisitAnalysis(frame, 'new');
  await quiet(frame, id);
  await measure(frame, height, weight);
  await quiet(frame, id);
  const visitId = (await encounter(frame, id)).visitId;
  await openTreatment(frame, options);
  return visitId;
}
// Punkt „z tej wizyty” dodany oknem Karty (kanał „wizyta”). Reguła V (decyzje właściciela 2026-12-10): odznaka „ta wizyta”,
// ostrzeżenie o innym pomiarze i dymek „Ta wizyta ma już punkt…” tylko przy punkcie DODANYM w tej wizycie — punkt zapisany
// w fiksturze (wcześniejsza wizyta) ich nie dostaje.
export async function addVisitPoint(frame, dose = '1,2') {
  const block = frame.locator(BLOCK);
  await block.getByRole('button', { name: 'Dodaj punkt z tej wizyty' }).click();
  const dialog = frame.locator(DIALOG);
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Dalej', exact: true }).click();
  await dialog.getByLabel('Dawka podawana (mg/dobę)').fill(dose);
  await dialog.getByRole('button', { name: 'Zapisz punkt', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(block.locator('tbody tr.is-this-visit')).toHaveCount(1, { timeout: 30_000 });
}
// „Edytuj wizytę z …” z nagłówka Gabinetu (menu „Opcje”), jak robi to lekarz: notka bloku nie ma linków „Nowa wizyta”
// ani „Edytuj wizytę z …” (decyzja właściciela 2026-12-05, odstępstwo od makiety R5/R6). Nagłówek otwiera Analizę.
export async function editVisitFromHeader(frame, label) {
  const header = frame.locator(HEADER);
  await header.getByRole('button', { name: 'Opcje', exact: true }).click();
  await header.getByRole('button', { name: label, exact: true }).click();
}
// Edycja wizyty z historii (domyślnie najnowszej) — „restore”, potem Karta → Leczenie.
export async function editVisit(frame, id, visitId = undefined, options = {}) {
  await openVisitAnalysis(frame, 'restore', visitId);
  await expect.poll(async () => (await encounter(frame, id)).mode, { timeout: 30_000 }).toBe('edit');
  await quiet(frame, id);
  await openTreatment(frame, options);
}
export const visitRows = (frame, id) => frame.evaluate(async patientId => (await window.VildaVault.getPatientVisits(patientId))
  .map(row => ({ visitId: row.visitId, snapshotId: row.snapshotId, rev: row.rev,
    points: (row.payload.ghTherapyPoints || []).map(p => ({ id: p.id, type: p.type, age: [p.ageYears, p.ageMonths], weight: p.weight,
      height: p.height, boneAge: p.boneAge, drug: p.drug, program: p.program, doseAbs: p.doseAbs, igf1: p.igf1,
      igf1DaysSinceDose: p.igf1DaysSinceDose })) })), id);
export const visitRow = async (frame, id, visitId) => (await visitRows(frame, id)).find(row => row.visitId === visitId) || null;
export const rowIds = frame => frame.locator(`${BLOCK} tbody tr`).evaluateAll(rows => rows.map(row => row.dataset.ghPointId));
export const working = frame => frame.evaluate(() => window.VildaGhPunkty.wczytaj().map(p => p.id));
export async function finishVisit(frame, id) {
  await runCardAction(frame, 'finish');
  await frame.waitForFunction(patientId => {
    const state = window.VildaHomeEncounter.state(patientId);
    return state.mode === 'browse' && !state.busy && window.VildaSaveStatusIndicator.getCurrentDecision().ready;
  }, id, { timeout: 60_000 });
}
// Zapisy wizyty (VildaVault.savePatient i updateSnapshotPayload) od tej chwili — licznik w oknie ramki.
export const countVisitSaves = frame => frame.evaluate(() => {
  const V = window.VildaVault;
  window.__ghpZapisyWizyty = 0;
  for (const name of ['savePatient', 'updateSnapshotPayload']) {
    const original = V[name];
    if (typeof original !== 'function' || original.__ghpLicznik) continue;
    const wrapped = function (...args) { window.__ghpZapisyWizyty += 1; return original.apply(this, args); };
    wrapped.__ghpLicznik = true;
    try { V[name] = wrapped; } catch (_) { /* zamrożony obiekt — licznik niedostępny */ }
  }
  return Object.isFrozen(V) ? null : true;
});
export const visitSaves = frame => frame.evaluate(() => window.__ghpZapisyWizyty);
// Obserwator stanu bloku: każda wartość data-gh-points-state od tej chwili (także chwilowa, przez MutationObserver).
export const watchStates = frame => frame.evaluate(() => {
  const seen = window.__ghpStany = [];
  const record = () => {
    const block = document.querySelector('.vhome-native-patient-card [data-treatment-module="gh-igf"] .vpt-ghp');
    const state = block ? block.dataset.ghPointsState : 'brak';
    if (seen[seen.length - 1] !== state) seen.push(state);
  };
  record();
  window.__ghpStanyObserwator?.disconnect();
  const observer = window.__ghpStanyObserwator = new MutationObserver(record);
  observer.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-gh-points-state'] });
});
export const seenStates = frame => frame.evaluate(() => window.__ghpStany.slice());
// Dziennik dostarczeń komunikatów do czytnika (wzorzec raty 2, home-gabinet-gh-punkty.spec.mjs): fokus na elemencie
// z tekstem, zmiana treści widocznego regionu live, który był już w dokumencie, wstawienie alertu z treścią. Region pod oknem
// modalnym (innym niż jego własne) się nie liczy.
export const startDeliveryLog = frame => frame.evaluate(() => {
  const LIVE = '[role="status"],[role="alert"],[aria-live]:not([aria-live="off"])', t0 = performance.now(), log = [];
  const known = new WeakSet(document.querySelectorAll(LIVE));
  const heard = region => {
    const modal = document.querySelector('dialog:modal');
    return region.isConnected && region.getClientRects().length > 0 && !(modal && !modal.contains(region))
      && window.top.document.hasFocus();
  };
  window.__ghpDeliveries = log;
  document.addEventListener('focusin', event => log.push({ t: Math.round(performance.now() - t0), via: 'focus',
    text: (event.target.textContent || '').trim() }), true);
  new MutationObserver(records => {
    const changed = new Set(), alerts = new Set();
    for (const record of records) {
      record.addedNodes.forEach(added => {
        if (added.nodeType !== 1) return;
        [added, ...added.querySelectorAll('[role="alert"]')].forEach(node => { if (node.matches('[role="alert"]') && !known.has(node)) alerts.add(node); });
      });
      const node = record.target.nodeType === 1 ? record.target : record.target.parentElement;
      const region = node && node.closest(LIVE);
      if (region && known.has(region) && heard(region)) changed.add(region);
    }
    const t = Math.round(performance.now() - t0);
    changed.forEach(region => { if (region.textContent.trim()) log.push({ t, via: 'live', role: region.getAttribute('role'), text: region.textContent.trim() }); });
    alerts.forEach(region => { if (heard(region) && region.textContent.trim()) log.push({ t, via: 'alert', text: region.textContent.trim() }); });
    document.querySelectorAll(LIVE).forEach(region => known.add(region));
  }).observe(document.documentElement, { subtree: true, childList: true, characterData: true });
});
export const deliveries = async (frame, text) => (await frame.evaluate(() => window.__ghpDeliveries)).filter(entry => entry.text.includes(text));

// Pola okna punktu wstecznego i edycji (etykiety R9/R10; telefon — „Dawka mg/d”).
export async function fill(dialog, values) {
  const labels = { lata: 'Wiek: lata', miesiace: 'miesiące', wzrost: 'Wzrost (cm)', masa: 'Masa (kg)', wiekKostny: 'Wiek kostny' };
  for (const [key, value] of Object.entries(values)) {
    if (key === 'typ') { await dialog.getByLabel('Rodzaj punktu').selectOption(value); continue; }
    if (key === 'program') { await dialog.getByLabel('Program', { exact: true }).selectOption(value); continue; }
    if (key === 'preparat') { await dialog.getByLabel('Preparat', { exact: true }).selectOption(value); continue; }
    const field = key === 'dawka' ? dialog.locator('[data-gh-field="podawana"]') : (key === 'igf1' || key === 'dniIgf')
      ? dialog.locator(`[data-gh-field="${key}"]`) : dialog.getByLabel(labels[key], { exact: true });
    await field.fill(value);
  }
}
export const fieldValues = dialog => dialog.evaluate(node => Object.fromEntries([...node.querySelectorAll('[data-gh-field]')]
  .map(field => [field.dataset.ghField, field.value])));
export const invalidFields = dialog => dialog.evaluate(node => [...node.querySelectorAll('[data-gh-field][aria-invalid="true"]')]
  .map(field => field.dataset.ghField));
export async function openRetro(frame) {
  await frame.locator(BLOCK).getByRole('button', { name: 'Dodaj punkt wsteczny' }).click();
  const dialog = frame.locator(DIALOG);
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveAttribute('data-gh-point-dialog', 'wsteczny');
  return dialog;
}
// „Edytuj” punktu o tym identyfikatorze (po rozwinięciu listy, gdy trzeba).
export async function openEdit(frame, pointId) {
  const block = frame.locator(BLOCK);
  // Blok po zapisie wizyty przebudowuje się kilka razy: czekanie na wiersz punktu (lista rozwinięta, gdy trzeba) i na
  // aktywne „Edytuj”. Wiersz po data-gh-point-id porównanym w stronie (identyfikator może mieć cudzysłów — bez selektora).
  let index = -1;
  await expect.poll(async () => {
    const all = block.getByRole('button', { name: /^Pokaż wszystkie/ });
    if (await all.count().catch(() => 0)) await all.click().catch(() => null);
    index = await block.locator('tbody tr').evaluateAll((rows, wanted) => rows.findIndex(row => {
      const edit = row.dataset.ghPointId === wanted ? row.querySelector('[data-treatment-action="gh-edit"]') : null;
      return !!edit && !edit.disabled && edit.getAttribute('aria-disabled') !== 'true';
    }), pointId).catch(() => -1);
    return index;
  }, { timeout: 15_000, message: 'wiersz punktu ' + pointId + ' z aktywnym „Edytuj”' }).toBeGreaterThanOrEqual(0);
  await block.locator('tbody tr').nth(index).locator('[data-treatment-action="gh-edit"]').click();
  const dialog = frame.locator(DIALOG);
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveAttribute('data-gh-point-dialog', 'edycja');
  return dialog;
}

// ---- Kanał „poprawka” („Tylko odczyt” najnowszej wizyty) i „Wybierz z historii pomiarów” (rata 3, K5/K6) ----

// Kopie listy punktów w stronie: okno (window.ghTherapyPoints), pamięć modułu (GH_THERAPY_POINTS), zrzut formularza i sesja
// główna — identyfikatory punktów (wzorzec sondy K1).
export const copies = frame => frame.evaluate(() => {
  const ids = l => Array.isArray(l) ? l.map(p => p && p.id) : (l == null ? null : String(l));
  const P = window.VildaPersistence;
  let session, module, capture;
  try { const s = P.readMainSession(); session = s && typeof s === 'object' ? ids(s.ghTherapyPoints) : null; } catch (_) { session = 'błąd'; }
  try { module = ids(P.readModuleJSON('GH_THERAPY_POINTS', null)); } catch (_) { module = 'błąd'; }
  try { capture = ids(window.VildaDataImportExport.captureCurrentUserDataReadOnly().ghTherapyPoints); } catch (_) { capture = 'błąd'; }
  return { window: ids(window.ghTherapyPoints), module, capture, session, working: ids(window.VildaGhPunkty?.wczytaj?.()) };
});
// Stan bloku od tej chwili: każda zmiana aria-busy bloku i tekstu statusu (także chwilowa — MutationObserver).
export const watchBlock = frame => frame.evaluate(() => {
  const seen = window.__ghpBlok = [];
  const record = () => {
    const block = document.querySelector('.vhome-native-patient-card [data-treatment-module="gh-igf"] .vpt-ghp');
    const entry = block ? { busy: block.getAttribute('aria-busy') === 'true', status: block.querySelector('.vpt-ghp-status')?.textContent || '',
      state: block.dataset.ghPointsState } : { busy: null, status: null, state: 'brak' };
    const last = seen[seen.length - 1];
    if (!last || last.busy !== entry.busy || last.status !== entry.status || last.state !== entry.state) seen.push(entry);
  };
  record();
  window.__ghpBlokObserwator?.disconnect();
  const observer = window.__ghpBlokObserwator = new MutationObserver(record);
  observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true,
    attributeFilter: ['aria-busy', 'data-gh-points-state'] });
});
export const blockLog = frame => frame.evaluate(() => window.__ghpBlok.slice());
// Porównanie wizyt w Analizie (karta #vhomeVisitComparison): liczba metryk; potem z powrotem Karta → Leczenie.
export async function comparison(frame) {
  await analysis(frame);
  let result = null;
  await expect.poll(async () => {
    result = await frame.evaluate(() => {
      const card = document.getElementById('vhomeVisitComparison');
      return card ? { hidden: card.hidden, metrics: card.querySelectorAll('.vcomp-metric').length } : null;
    });
    return result && !result.hidden ? result.metrics : 0;
  }, { timeout: 20_000 }).toBeGreaterThan(0);
  await openTreatment(frame);
  return result;
}
// Pokazanie zapisanej wizyty (np. starszej) w „Tylko odczyt” — jak wybór w Historii wizyt (VildaHomeEncounter.load 'restore').
export async function showSavedVisit(frame, id, visitId) {
  const ok = await frame.evaluate(async ({ patientId, visitId }) => {
    const row = (await window.VildaVault.getPatientVisits(patientId)).find(r => r.visitId === visitId);
    return window.VildaHomeEncounter.load(patientId, 'restore', { visitId: row.visitId, snapshotId: row.snapshotId, rev: row.rev }, () => true);
  }, { patientId: id, visitId });
  expect(ok).toBe(true);
  await quiet(frame, id);
  await openTreatment(frame);
}
// Zmiana najnowszej wizyty prosto w sejfie strony (jak poprawka z innej karty albo urządzenia): append — punkt dopisany na
// końcu listy, weight — inna masa pomiaru wizyty (lista bez zmian).
export const correctInVault = (frame, id, change) => frame.evaluate(async ({ patientId, change }) => {
  const rows = await window.VildaVault.getPatientVisits(patientId);
  const row = window.VildaHomeVisitComparisonModel.latest(patientId, rows), payload = structuredClone(row.payload);
  if (change.append) payload.ghTherapyPoints = [...(payload.ghTherapyPoints || []), change.append];
  if (change.weight) payload.user = { ...payload.user, weight: change.weight };
  const receipt = await window.VildaVault.updateSnapshotPayload(patientId, row.snapshotId, payload,
    { expectedVisit: { patientId, snapshotId: row.snapshotId, visitId: row.visitId, revision: row.rev,
      contentDigest: await window.VildaVault.visitContentDigest(row.payload), isCurrent: () => true } });
  return receipt.visitRevision;
}, { patientId: id, change });
export const historyRows = dialog => dialog.locator('.vpt-ghp-history-row').evaluateAll(rows => rows.map(row => ({ text: row.textContent,
  disabled: row.disabled, why: row.getAttribute('aria-describedby') ? document.getElementById(row.getAttribute('aria-describedby'))?.textContent : null })));

// ---- Wybór osoby w bazie pacjentów w powłoce (zmiana pacjenta) ----

export const PYTANIE_PRZED_WCZYTANIEM = /^Zapisać (wpisane dane|zmiany) przed wczytaniem/;
export const ODRZUC_I_WCZYTAJ = /^Odrzuć ((wpisane dane|dane|zmiany) i wczytaj|dane i obliczenie, wczytaj)/;
// P-WIZYTA-ZMIANA-PACJENTA: przy otwartej wizycie Start pyta jednym oknem o jej zakończenie.
export const PYTANIE_O_WIZYTE = /^(Najpierw zakończ otwartą wizytę|Zakończ wizytę, zanim otworzysz innego pacjenta)$/;
const ZAKONCZ_BEZ_ZAPISU = /^(Odrzuć zmiany i przejdź|Zakończ wizytę i przejdź|Zamknij szkic i przejdź)$/;
// Odpowiedź `akcja` z pytania o niezapisane dane w oknie zakończenia wizyty: zapis albo zakończenie bez zapisu.
async function odpowiedzWizyty(dialog, akcja) {
  const zapis = /^\^?Zapisz/.test(typeof akcja === 'string' ? akcja : akcja.source);
  const zapisz = dialog.getByRole('button', { name: 'Zapisz, zakończ wizytę i przejdź', exact: true });
  await (zapis && await zapisz.isVisible() ? zapisz : dialog.getByRole('button', { name: ZAKONCZ_BEZ_ZAPISU })).click({ timeout: 15_000 });
}
// Stan powłoki po kliknięciu wiersza osoby `id` w bazie pacjentów: 'pytanie:<tytuł ramki>' — pytanie o niezapisane dane
// w widocznej ramce (DocPro albo Start) z aktywnymi przyciskami; 'blad:<tekst>' — pytanie z komunikatem błędu (np. zapis się
// nie udał); 'wczytana' — Start ma tę osobę jako bieżącą, panel pacjenta należy do niej, baza zamknięta i wczytywanie
// zakończone; 'czeka' — nic z tego jeszcze albo odpowiedź w toku (przyciski pytania nieaktywne, „Zapisywanie…”).
const stanWyboru = (page, id) => page.evaluate(patientId => {
  const panes = [...document.querySelectorAll('iframe.app-pane')];
  const visible = (doc, selector) => !!doc?.querySelector(selector)?.getClientRects().length;
  for (const pane of panes) {
    if (pane.hidden || !visible(pane.contentDocument, '.vug-backdrop')) continue;
    const guard = pane.contentDocument.querySelector('.vug-backdrop'), error = guard.querySelector('.vug-err.show');
    if (error && error.textContent.trim()) return 'blad:' + error.textContent.trim();
    return [...guard.querySelectorAll('.vug-actions button')].some(button => !button.hidden && !button.disabled)
      ? 'pytanie:' + pane.title : 'czeka';
  }
  const start = panes.find(pane => pane.title === 'Start'), win = start && !start.hidden ? start.contentWindow : null;
  try {
    return win && win.sessionStorage.getItem('vildaCurrentPatientId') === patientId && win.VildaPanelPacjent.wlasciciel() === patientId
      && !visible(win.document, '.vilda-patient-database') && !win.VildaHomeEncounter.state(patientId).busy
      && !win.VildaDataImportExport.getPatientLoadPresentation() && !win.VildaDataImportExport.isMainSessionRestorePending()
      && win.VildaSaveStatusIndicator.getCurrentDecision().ready && !win.__vildaPersistRestoring ? 'wczytana' : 'czeka';
  } catch (_) { return 'czeka'; }
}, id);
// Po kliknięciu wiersza osoby w bazie pacjentów czeka na rzeczywisty stan, nie na upływ czasu. Każde pytanie o niezapisane
// dane (DocPro albo Start; Start pyta też sam, gdy przejmuje wczytanie z DocPro albo gdy bieżąca osoba ma niezapisaną wizytę —
// zwykle ok. 0,5 s po kliknięciu) dostaje odpowiedź `akcja`. Koniec, gdy wybrana osoba jest wczytana na Starcie: pytanie dla
// tego wyboru pada przed wczytaniem, więc później już się nie pojawi. Wynik — tytuły ramek, w których padło pytanie.
// `komunikaty` — tablica natywnych komunikatów strony zbieranych przez test (page.on('dialog')): komunikat w trakcie wyboru
// (np. „Formularz zmienił się. Wykonaj tę czynność ponownie.” — wybór anulowany) kończy czekanie od razu porażką z jego treścią.
export async function poWyborzeOsoby(page, id, akcja, { timeout = 90_000, komunikaty = null } = {}) {
  const pytania = [], odKomunikatu = komunikaty ? komunikaty.length : 0;
  const nowyKomunikat = () => (komunikaty && komunikaty.length > odKomunikatu ? 'komunikat:' + komunikaty.slice(odKomunikatu).join(' | ') : null);
  for (;;) {
    let stan = 'czeka';
    await expect.poll(async () => (stan = nowyKomunikat() || await stanWyboru(page, id)), { timeout,
      message: 'pytanie o niezapisane dane albo wczytana wybrana osoba' }).not.toBe('czeka');
    expect(stan, 'natywny komunikat strony w trakcie wyboru osoby').not.toMatch(/^komunikat:/);
    if (stan === 'wczytana') return pytania;
    expect(stan, 'błąd w pytaniu o niezapisane dane').not.toMatch(/^blad:/);
    const ramka = stan.slice('pytanie:'.length), frame = await shellFrame(page, ramka);
    expect(pytania.length, 'pytania o niezapisane dane: ' + [...pytania, ramka].join(', ')).toBeLessThan(3);
    const wizyta = frame.getByRole('dialog', { name: PYTANIE_O_WIZYTE });
    if (await wizyta.isVisible()) await odpowiedzWizyty(wizyta, akcja);
    else await frame.getByRole('dialog', { name: PYTANIE_PRZED_WCZYTANIEM }).getByRole('button', { name: akcja }).click({ timeout: 15_000 });
    await expect(frame.locator('.vug-backdrop')).toHaveCount(0, { timeout });
    pytania.push(ramka);
  }
}

// K5-7 (2026-12-12): legenda grupy przyczyn w zwykłym przepływie — nad pierwszą opcją, bez nachodzenia na nią.
// Globalny `legend` ze style.css ustawia legendę absolutnie; w pasku unieważnienia i w oknie „Połącz punkty” nie może.
export async function legendLayout(group) {
  return group.evaluate(fs => {
    const lg = fs.querySelector(':scope > legend');
    const input = fs.querySelector('input[type="radio"]');
    const first = input.closest('label') || input;
    const a = lg.getBoundingClientRect(), b = first.getBoundingClientRect();
    return { position: getComputedStyle(lg).position, overlap: a.bottom - b.top > 0.5 };
  });
}
