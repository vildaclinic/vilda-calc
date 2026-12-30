import { expect, test } from '@playwright/test';
import { createFictionalVault, fictionalPatient, shellFrame } from '../support/centile-live-fixture.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';
import { openPatientOverview, openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { trescZWylaczonaLista } from '../support/przelacznik-listy-otylosci.mjs';
import { clickSave } from '../support/visit-identity-fixture.mjs';

// P-OTYLOSC-PORZADEK (docs/clinical/ALGORITHMS.md, reguła 7): monitor DocPro w powłoce app.html czyta dziennik leczenia także
// wtedy, gdy pacjent wraca do karty DocPro inną drogą niż pierwsze wczytanie:
//   • ta sama pacjentka otwarta drugi raz — powłoka wstawia do monitora listę z zapisu wizyty (z powtórkami, które zapisała
//     poprzednia wersja aplikacji), a monitor znów musi pokazać każdy pomiar raz;
//   • DocPro wczytany w tle, zanim wybrano pacjentkę — poprawka musi trafić do dziennika, a nie tylko do formularza;
//   • pacjentka zamknięta na Start, a potem inny pacjent — DocPro w tle nie może przywrócić jej punktów ani dopisać ich jemu;
//   • w nowym zapisie wizyty tej samej pacjentki doszedł dawny punkt — nie może zniknąć z listy, także gdy DocPro stoi w tle;
//   • wpis zmieniony w Karcie przy otwartym DocPro ma być na liście po powrocie, a lek z przycisku „Ustaw” (jest tylko na liście)
//     ma zostać po powrocie i po kolejnych zapisach wizyty;
//   • przejście na Start i powrót w trakcie poprawiania wpisu nie może podmienić pól wpisu na niedodaną wizytę
//     (P-OTYLOSC-MONITOR-LEK): dotąd zapis nadpisywał wtedy stary wpis masą, wzrostem, datą albo lekiem tej wizyty.
// Zegar jest PRAWDZIWY: pod zegarem testów (tests/support/test-czas.mjs) odtworzenie pacjenta kończy się w innej kolejności
// niż u lekarza i obie usterki się nie pokazują. Dane wyłącznie FIKCYJNE; sejf zakładany na potrzeby testu.
test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' } });

const WEGOVY = 'Wegovy (semaglutyd) – s.c. 1×/tydz.';
const PUNKT = (id, type, dateISO, ageMonths, weight, height) => ({
  id, type, dateISO, ageYears: 13, ageMonths, weight, height, bmi: +(weight / (height / 100) ** 2).toFixed(1),
  drug: WEGOVY, substance: '', dose: '2,4 mg / tydz.',
});
const DAWNE = [PUNKT('p-start', 'start', '2026-04-06', 0, 80, 160), PUNKT('p-sie', 'continue', '2026-08-10', 4, 77, 161), PUNKT('p-paz', 'continue', '2026-10-26', 6, 75, 161)];
const NOWY = { ...PUNKT('', 'continue', '2026-11-09', 7, 74, 161), weightSource: 'gabinet' };
const CZTERY = ['start 2026-04-06 80', 'continue 2026-08-10 77', 'continue 2026-10-26 75', 'continue 2026-11-09 74'];

/** Pacjentka z czterema wpisami dziennika i zapisem wizyty z tą samą listą; `powtorki` — wszystkie wpisy przeniesione drugi raz,
    `drug` — lek we wpisach. */
async function pacjentka(page, { powtorki = false, drug = WEGOVY } = {}) {
  const rekord = fictionalPatient({ firstName: 'Zuzanna', sex: 'F', age: 13, height: 161, weight: 74 });
  const { frame: start, ids } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true },
    { a: rekord, b: fictionalPatient({ firstName: 'Beata', sex: 'F', age: 11, height: 146, weight: 37 }) });
  await start.evaluate(async ({ id, dawne, nowy, rekord, powtorki }) => {
    const D = window.VildaDziennikOtylosci, V = window.VildaVault;
    const { wersje } = D.planNowego(D.zloz([], dawne), id, nowy);
    await D.zapisz(id, wersje);
    let lista = D.zloz(await V.listPatientNotesForPatient(id), dawne).punkty;
    if (powtorki) {
      const drugie = wersje.map((v) => {
        const nr = `${wersje[0].id.slice(0, 14)}${v.id}`; // otylm-<skrót karty>-<id wpisu>
        return { ...v, id: nr, entryId: nr, op: 'migracja', createdAtISO: null, urzadzenie: null, legacyPointId: v.id };
      });
      for (const v of drugie) await V.savePatientNoteOnce(D.zakoduj(id, v));
      lista = [...lista, ...drugie.map((v, i) => ({ ...lista[i], id: v.entryId, dziennik: { entryId: v.entryId, versionId: v.id, konflikt: false } }))];
    }
    await V.savePatient({ ...rekord, obesityTherapyPoints: lista }, { patientId: id, dedup: false });
  }, { id: ids.a, dawne: DAWNE.map((p) => ({ ...p, drug })), nowy: { ...NOWY, drug }, rekord, powtorki });
  for (const okno of [page, start]) {
    const nie = okno.locator('#consent-decline');
    if (await nie.isVisible()) await nie.click();
  }
  return { start, id: ids.a, inny: ids.b };
}

const panel = (page, nazwa) => page.locator(`iframe.app-pane[title="${nazwa}"]`);
async function przejdz(page, nazwa) {
  const menu = await visibleChromeMenu(page);
  await menu.locator(nazwa === 'DocPro' ? 'a[href="docpro.html"]' : 'a[href="index.html"]').click();
  await expect(panel(page, nazwa)).toBeVisible();
  return shellFrame(page, nazwa);
}
async function monitor(docpro) {
  const potwierdz = docpro.locator('#professionalConfirmBtn');
  const przelacznik = docpro.locator('#toggleObesityTherapy');
  await expect(potwierdz.or(przelacznik).filter({ visible: true }).first()).toBeVisible({ timeout: 30_000 });
  if (await potwierdz.isVisible()) await potwierdz.click();
  await expect(przelacznik).toBeVisible({ timeout: 30_000 });
  if (!(await docpro.locator('#obesityCard').isVisible())) await przelacznik.click();
  if (!(await docpro.locator('#obesityMonitorSection').isVisible())) await docpro.locator('#obesityTabMonBtn').click();
  await expect(docpro.locator('#obesityTherapyTableWrap')).toBeVisible();
}
const lista = (ramka) => ramka.evaluate(() => (window.obesityTherapyPoints || []).map((p) => `${p.type} ${p.dateISO} ${p.weight}`));
const wKarcie = (start, id) => start.evaluate(async (pid) => (await window.VildaDziennikOtylosci.wczytaj(pid,
  (await window.VildaVault.getPatient(pid)).snapshots[0].payload.obesityTherapyPoints)).punkty.map((p) => `${p.type} ${p.dateISO} ${p.weight}`), id);
const wWizycie = (start, id) => start.evaluate(async (pid) => (await window.VildaVault.getPatient(pid)).snapshots[0].payload.obesityTherapyPoints.map((p) => p.weight), id);
/** Plan PRO (z testów) w każdej ramce powłoki, także w DocPro wczytanym w tle. */
const planPro = (page) => page.addInitScript(() => {
  const czekaj = setInterval(() => {
    const dostep = window.VildaProAccess;
    if (!dostep || !window.VildaVault?.isUnlocked() || !window.useFictionalPlan) return;
    clearInterval(czekaj);
    window.useFictionalPlan(dostep);
    dostep.setPlan('pro', '2099-12-31T23:59:59.000Z');
  }, 10);
});
/** Zapamiętuje długość każdej listy wstawionej do monitora — wczytaniem zapisu albo przez inną ramkę powłoki („storage”). */
const zapamietujListy = (page) => page.addInitScript(() => {
  const listy = window.__listy = []; let punkty;
  Object.defineProperty(window, 'obesityTherapyPoints', { configurable: true, enumerable: true, get: () => punkty,
    set(nowe) { punkty = nowe; listy.push(Array.isArray(nowe) ? nowe.length : null); } });
});
/** Czeka, aż przez 1,5 s nikt nie wstawi do monitora innej listy. */
const spokoj = (ramka) => ramka.waitForFunction(() => {
  if (window.__ile !== window.__listy.length) { window.__ile = window.__listy.length; window.__od = performance.now(); }
  return performance.now() - window.__od > 1500;
}, null, { polling: 100, timeout: 30_000 });
const ZAPISANO = 'Zapisano w dzienniku leczenia — wpis widać w Karcie pacjenta i na innych urządzeniach.';

// Etap 4, PR B: otwarta wizyta ma listę z dziennika, więc powtórek nie ma już w tym, co powłoka wstawia do DocPro. Drugi przebieg
// (przełącznik wyłączony) pilnuje, że DocPro sam scala powtórki z listy z zapisu wizyty.
for (const zDziennika of [true, false]) test(`OP-1: pacjentka z powtórkami otwarta drugi raz${zDziennika ? '' : ' (lista wizyty z jej zapisu)'} — każdy pomiar stoi raz, a ✕ usuwa tylko ten jeden`, async ({ page }) => {
  if (!zDziennika) await page.context().route('**/vilda_cykle_leczenia.js*', (r) => r.fulfill({ contentType: 'text/javascript; charset=utf-8', body: trescZWylaczonaLista() }));
  test.setTimeout(180_000);
  page.on('dialog', (okno) => okno.accept());
  await planPro(page);
  await zapamietujListy(page);
  const { start, id } = await pacjentka(page, { powtorki: true });
  expect(await wWizycie(start, id)).toHaveLength(8);
  await openPatientOverview(start, id);
  await openVisitAnalysis(start, 'restore');
  const docpro = await przejdz(page, 'DocPro');
  await expect.poll(() => lista(docpro), { timeout: 30_000 }).toEqual(CZTERY);
  await docpro.evaluate(() => { window.__listy.length = 0; }); // liczą się listy wstawione po pierwszym odczycie dziennika
  await przejdz(page, 'Start');
  await openPatientOverview(start, id);
  await openVisitAnalysis(start, 'restore');
  await przejdz(page, 'DocPro');
  if (zDziennika) await expect.poll(() => docpro.evaluate(() => window.__listy), { timeout: 30_000, message: 'powłoka znów wstawiła listę otwartej wizyty' }).toContain(4);
  else await expect.poll(() => docpro.evaluate(() => window.__listy), { timeout: 30_000, message: 'powłoka znów wstawiła listę z zapisu wizyty' }).toContain(8);
  await spokoj(docpro);
  if (zDziennika) expect(await docpro.evaluate(() => window.__listy)).not.toContain(8);
  expect(await lista(docpro)).toEqual(CZTERY);
  await monitor(docpro);
  await expect(docpro.locator('#obesityTherapyFixBanner button')).toHaveCount(0);
  const wiersz = docpro.locator('#obesityTherapyTableWrap tr', { hasText: '09.11.2026' });
  await expect(wiersz).toHaveCount(1);
  await wiersz.locator('button.obm-del').click();
  await expect(docpro.locator('#obesityTherapyActionMsg')).toContainText(ZAPISANO);
  expect(await lista(docpro)).toEqual(CZTERY.slice(0, 3));
  expect(await wKarcie(start, id)).toEqual(CZTERY.slice(0, 3));
});

test('OP-2: DocPro wczytany w tle, zanim wybrano pacjentkę — poprawka zapisuje się w dzienniku i zostaje po „Zapisz zmiany”', async ({ page }) => {
  test.setTimeout(240_000);
  page.on('dialog', (okno) => okno.accept());
  // Powłoka wczytuje DocPro w tle tylko „online” i u konta z PRO; test nie wychodzi do sieci.
  await planPro(page);
  await page.addInitScript(() => { Object.defineProperty(Navigator.prototype, 'onLine', { configurable: true, get: () => true }); });
  const { start, id } = await pacjentka(page);
  await expect(panel(page, 'DocPro')).toHaveCount(1, { timeout: 60_000 });
  await expect(panel(page, 'DocPro')).toBeHidden();
  const docpro = await shellFrame(page, 'DocPro');
  await docpro.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaAuthUI?.isBootReady() && typeof window.obesityAddTherapyPoint === 'function');
  await page.waitForTimeout(1500); // pierwszy odczyt monitora (900 ms po starcie strony) minął bez pacjentki
  await openPatientOverview(start, id);
  await openVisitAnalysis(start, 'restore');
  await przejdz(page, 'DocPro');
  await monitor(docpro);
  await expect.poll(() => lista(docpro), { timeout: 30_000 }).toEqual(CZTERY);
  await docpro.locator('#obesityTherapyTableWrap tr', { hasText: '09.11.2026' }).locator('button:not(.obm-del)').first().click();
  await docpro.locator('#obesityWeight').fill('73,4');
  await docpro.locator('#obesityMonitorSection .obm-visit button', { hasText: /Kontynuacj|Zapisz/ }).first().click();
  await expect(docpro.locator('#obesityTherapyActionMsg')).toContainText(ZAPISANO);
  const poprawione = [...CZTERY.slice(0, 3), 'continue 2026-11-09 73.4'];
  expect(await wKarcie(start, id)).toEqual(poprawione);
  await clickSave(page);
  await expect.poll(() => wWizycie(start, id), { timeout: 30_000 }).toEqual([80, 77, 75, 73.4]);
  await expect.poll(() => lista(docpro)).toEqual(poprawione);
  expect(await wKarcie(start, id)).toEqual(poprawione);
});

test('OP-3: po „Wyczyść” i u innego pacjenta punkty poprzedniej pacjentki nie wracają', async ({ page }) => {
  test.setTimeout(240_000);
  page.on('dialog', (okno) => okno.accept());
  await planPro(page);
  const { start, id, inny } = await pacjentka(page);
  const magazyn = () => start.evaluate(() => JSON.parse(sessionStorage.getItem('OBESITY_THERAPY_POINTS')) || []);
  const wTle = async () => { // odczyt dziennika po podmianie listy (450 ms) i ponowienie (600 ms) już by się skończyły
    await page.waitForTimeout(2000);
    expect(await magazyn()).toEqual([]);
  };
  const zDocPro = async () => {
    await openPatientOverview(start, id);
    await openVisitAnalysis(start, 'restore');
    const docpro = await przejdz(page, 'DocPro');
    await expect.poll(() => lista(docpro), { timeout: 30_000 }).toEqual(CZTERY);
    expect(await magazyn()).toHaveLength(4);
    await przejdz(page, 'Start');
    return docpro;
  };
  const docpro = await zDocPro();
  await (await visibleChromeMenu(page)).getByRole('button', { name: 'Wyczyść', exact: true }).click();
  await start.getByRole('dialog', { name: 'Zamknąć kartę pacjenta?' }).getByRole('button', { name: 'Wyczyść', exact: true }).click();
  await start.waitForFunction(() => !sessionStorage.getItem('vildaCurrentPatientId'));
  await wTle();
  expect(await lista(docpro)).toEqual([]);
  await zDocPro();
  await openPatientOverview(start, inny); // tym razem bez „Wyczyść”: DocPro w tle trzyma jeszcze poprzednią pacjentkę
  await wTle();
  await openVisitAnalysis(start, 'restore');
  await przejdz(page, 'DocPro');
  await wTle();
  expect(await lista(docpro)).toEqual([]);
  expect(await start.evaluate(async (pid) => (await window.VildaVault.listPatientNotesForPatient(pid)).length, inny)).toBe(0);
  expect(await wKarcie(start, id)).toEqual(CZTERY);
});

test('OP-4: po powrocie do DocPro widać wpis zmieniony w Karcie, a lek z „Ustaw” zostaje także po dwóch zapisach wizyty', async ({ page }) => {
  test.setTimeout(240_000);
  page.on('dialog', (okno) => okno.accept());
  await planPro(page);
  const { start, id } = await pacjentka(page, { drug: '' });
  const leki = (ramka) => ramka.evaluate(() => window.obesityTherapyPoints.map((p) => p.drug));
  const lekiWizyty = () => start.evaluate(async (pid) => (await window.VildaVault.getPatient(pid)).snapshots[0].payload.obesityTherapyPoints.map((p) => p.drug), id);
  await openPatientOverview(start, id);
  await openVisitAnalysis(start, 'restore');
  const docpro = await przejdz(page, 'DocPro');
  await monitor(docpro);
  await expect.poll(() => lista(docpro), { timeout: 30_000 }).toEqual(CZTERY);
  await przejdz(page, 'Start');
  await start.evaluate(async (pid) => { // ta sama droga, co okno „Popraw” w Karcie
    const D = window.VildaDziennikOtylosci, stan = await D.wczytaj(pid, []);
    const wpis = stan.wpisy.find((w) => w.punkt.dateISO === '2026-11-09');
    await D.zapisz(pid, D.planDzialania(stan, pid, { rodzaj: 'popraw', id: wpis.entryId, dane: { ...wpis.biezaca.dane, weight: 73.4 } }).wersje);
  }, id);
  await przejdz(page, 'DocPro');
  const poprawione = [...CZTERY.slice(0, 3), 'continue 2026-11-09 73.4'];
  await expect.poll(() => lista(docpro), { timeout: 30_000 }).toEqual(poprawione);
  expect(await docpro.evaluate((lek) => window.obesityTherapyMonitorAssignDrug(lek, 'semaglutyd'), WEGOVY)).toBe(4);
  const zLekiem = Array(4).fill(WEGOVY);
  await przejdz(page, 'Start');
  await przejdz(page, 'DocPro');
  await page.waitForTimeout(2000); // odczyt dziennika po powrocie (450 ms) już się skończył
  expect(await leki(docpro)).toEqual(zLekiem);
  await clickSave(page);
  await expect.poll(lekiWizyty, { timeout: 30_000 }).toEqual(zLekiem);
  await page.waitForTimeout(2000); // po zapisie wizyty monitor czyta dziennik od nowa
  expect(await leki(docpro)).toEqual(zLekiem);
  await clickSave(page);
  await page.waitForTimeout(3000);
  expect(await lekiWizyty()).toEqual(zLekiem);
  expect(await lista(docpro)).toEqual(poprawione);
});

test('OP-5: pacjentka otwarta drugi raz z zapisu wizyty, w którym doszedł dawny punkt — punkt zostaje w DocPro i w następnym zapisie', async ({ page }) => {
  test.setTimeout(240_000);
  page.on('dialog', (okno) => okno.accept());
  await planPro(page);
  await zapamietujListy(page);
  const { start, id } = await pacjentka(page);
  await openPatientOverview(start, id);
  await openVisitAnalysis(start, 'restore');
  const docpro = await przejdz(page, 'DocPro');
  await expect.poll(() => lista(docpro), { timeout: 30_000 }).toEqual(CZTERY);
  await spokoj(docpro);
  await przejdz(page, 'Start');
  // Zapis wizyty z urządzenia z poprzednią wersją aplikacji: punkt jest w wizycie, a nie ma go w dzienniku.
  await start.evaluate(async ({ pid, punkt }) => {
    const { payload } = (await window.VildaVault.getPatient(pid)).snapshots[0];
    await window.VildaVault.savePatient({ ...payload, obesityTherapyPoints: [...payload.obesityTherapyPoints, punkt] }, { patientId: pid, dedup: false });
  }, { pid: id, punkt: PUNKT('p-wrz', 'continue', '2026-09-14', 5, 76, 161) });
  expect(await wWizycie(start, id)).toHaveLength(5);
  await docpro.evaluate(() => { window.__listy.length = 0; });
  await openPatientOverview(start, id);
  await openVisitAnalysis(start, 'restore');
  // DocPro stoi w tle z tą samą pacjentką i czyta dziennik po podmianie listy. Dotąd gubił wtedy punkt (4 z 5), a pełną listę
  // przywracała dopiero powłoka przy powrocie do DocPro.
  await expect.poll(() => docpro.evaluate(() => window.__listy), { timeout: 30_000, message: 'lista z nowego zapisu dotarła do DocPro w tle' }).toContain(5);
  await spokoj(docpro);
  const piec = [...CZTERY.slice(0, 2), 'continue 2026-09-14 76', ...CZTERY.slice(2)];
  expect(await lista(docpro)).toEqual(piec);
  await przejdz(page, 'DocPro');
  await spokoj(docpro);
  expect(await lista(docpro)).toEqual(piec);
  await monitor(docpro);
  await docpro.locator('#obesityTherapyTableWrap tr', { hasText: '09.11.2026' }).locator('button:not(.obm-del)').first().click();
  await docpro.locator('#obesityWeight').fill('73,4');
  await docpro.locator('#obesityMonitorSection .obm-visit button', { hasText: /Kontynuacj|Zapisz/ }).first().click();
  await expect(docpro.locator('#obesityTherapyActionMsg')).toContainText(ZAPISANO);
  await clickSave(page);
  await expect.poll(() => wWizycie(start, id), { timeout: 30_000 }).toEqual([80, 77, 76, 75, 73.4]);
  expect(await wKarcie(start, id)).toEqual([...piec.slice(0, 4), 'continue 2026-11-09 73.4']);
});

// Kopia robocza trzyma niedodaną wizytę, a powłoka po powrocie do DocPro wpisuje ją w pola formularza.
for (const [nazwa, drug, naLiscie, info] of [
  ['z Wegovy', WEGOVY, 'wegovy', null],
  ['bez leku', '', '', null],
  ['z Orlistatem', 'Orlistat', '', 'Lek z wpisu: Orlistat (spoza listy) – zostanie, jeśli nie wybierzesz innego.'],
]) {
  test(`OP-6: Start i powrót w trakcie poprawiania wpisu ${nazwa} — w polach dalej ten wpis, a po zapisie wraca lek niedodanej wizyty`, async ({ page }) => {
    test.setTimeout(240_000);
    page.on('dialog', (okno) => okno.accept());
    await planPro(page);
    const { start, id } = await pacjentka(page, { drug });
    await openPatientOverview(start, id);
    await openVisitAnalysis(start, 'restore');
    const docpro = await przejdz(page, 'DocPro');
    await monitor(docpro);
    await expect.poll(() => lista(docpro), { timeout: 30_000 }).toEqual(CZTERY);
    const pole = (nr) => docpro.locator(`#obesity${nr}`);
    const wPolach = () => docpro.evaluate(() => ['Age', 'AgeMonths', 'Weight', 'Height', 'Date', 'MonDrug', 'Dose']
      .map((nr) => document.getElementById(`obesity${nr}`).value));
    // Niedodana wizyta z Saxendą, zapisana już w kopii roboczej.
    for (const [nr, tekst] of [['Age', '13'], ['AgeMonths', '8'], ['Weight', '73,1'], ['Height', '163,4'], ['Date', '2026-12-14'], ['Dose', '1,8 mg / dobę']]) await pole(nr).fill(tekst);
    await pole('MonDrug').selectOption('saxenda');
    const kopia = () => docpro.evaluate(() => {
      const b = window.VildaPersistence.readSharedPersist({ ensurePersist: false })?.byId || {};
      return ['obesityMonDrug', 'obesityWeight', 'obesityDate', 'obesityDose'].map((k) => (b[k] && typeof b[k] === 'object' ? b[k].value : b[k]) ?? null);
    });
    await expect.poll(kopia, { timeout: 15_000 }).toEqual(['saxenda', '73,1', '2026-12-14', '1,8 mg / dobę']);

    await docpro.locator('#obesityTherapyTableWrap tr', { hasText: '10.08.2026' }).locator('button:not(.obm-del)').first().click();
    const wpis = ['13', '4', '77', '161', '2026-08-10', naLiscie, '2,4 mg / tydz.'];
    await expect.poll(wPolach).toEqual(wpis);
    const powrot = async () => {
      await docpro.evaluate(() => { window.__odtworzone = 0; document.addEventListener('vilda:persist-restored', () => { window.__odtworzone += 1; }); });
      await przejdz(page, 'Start');
      await przejdz(page, 'DocPro');
      await expect.poll(() => docpro.evaluate(() => window.__odtworzone), { message: 'powłoka wpisała kopię roboczą w pola' }).toBeGreaterThan(0);
      await page.waitForTimeout(1500);
    };
    await powrot();
    expect(await wPolach(), 'po powrocie w polach dalej stoi poprawiany wpis').toEqual(wpis);
    await expect(docpro.locator('#obesityEditBar')).toContainText('10.08.2026');
    if (info) await expect(docpro.locator('#obesityMonDrugInfo')).toHaveText(info);
    // To, co lekarz wpisał w trakcie poprawiania, też przeżywa powrót.
    await pole('Weight').fill('76,4');
    await powrot();
    expect(await wPolach()).toEqual([...wpis.slice(0, 2), '76,4', ...wpis.slice(3)]);
    await docpro.locator('#obesityMonitorSection .obm-visit button', { hasText: 'Kontynuacja leczenia' }).click();
    await expect(docpro.locator('#obesityTherapyActionMsg')).toContainText(ZAPISANO);
    expect(await wKarcie(start, id)).toEqual([CZTERY[0], 'continue 2026-08-10 76.4', ...CZTERY.slice(2)]);
    expect(await start.evaluate(async (pid) => (await window.VildaDziennikOtylosci.wczytaj(pid, [])).punkty.map((p) => [p.drug || '', p.dose]), id),
      'lek i dawka wpisów bez zmian').toEqual(Array(4).fill([drug, '2,4 mg / tydz.']));
    await expect(pole('MonDrug'), 'lek wybrany do niedodanej wizyty wraca na listę').toHaveValue('saxenda');
  });
}
