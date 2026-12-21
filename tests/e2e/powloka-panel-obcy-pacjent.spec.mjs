import { expect, test } from '../support/test-czas.mjs';
import { acceptPatientInForm, activeShellFrame as ramka } from '../support/accepted-patient-load.mjs';
import { renewFictionalPlan, shellFrame, useSavedFixturePlan } from '../support/centile-live-fixture.mjs';
import { expectWorkingVisit, openPatientOverview, openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';

// P-POWLOKA-OBCY (2026-10-06) — panel powłoki nie może po cichu przejąć innego pacjenta.
//
// Panele Start i DocPro to osobne dokumenty w ramkach powłoki app.html; każdy trzyma w pamięci własny formularz,
// a migawka sesji, stan wspólny i identyfikator pacjenta są wspólne dla karty przeglądarki. Gdy jeden panel
// wczytywał innego pacjenta, drugi (ukryty) dalej trzymał poprzedniego: lustro formularza wpisywało mu nazwisko
// i płeć nowego pacjenta, a autozapis utrwalał migawkę-hybrydę (nazwisko Y, dane kliniczne X); przy powrocie
// powłoka przejmowała sam identyfikator i nakładała hybrydę — „Zapisz” dopisywało do rekordu Y punkty terapii,
// rodziców i pomiary X. Niezależnie od wyścigu wzrost rodziców X wracał do pustych pól Y ze stanu wspólnego.
//
// Każdy test chodzi wyłącznie przez prawdziwą powłokę i interfejs (lista pacjentów, Terminarz, skok do punktu GH,
// „Zapisz” w panelu bocznym) i sprawdza dane kliniczne, a nie tylko nazwisko na ekranie.
//
// 5a (P-GH-DO-KARTY, decyzje E5 9 i 5A 8–9): skok z notatki do punktu GH nie wczytuje już pacjenta do DocPro — otwiera
// Kartę pacjenta na „Leczeniu”: w Gabinecie (Start), gdy powłoka go ma, a bez Gabinetu w oknie Karty nad Terminarzem;
// bez zamiaru „gh-jump”. Testy skoku sprawdzają więc, że skok kończy się w Karcie i niczego nie miesza. Obcy panel
// Start w tle (dawniej po skoku do DocPro) sprawdza osobny test, w którym Y wczytuje sam DocPro.
//
// Dane wyłącznie FIKCYJNE, własne konto sejfu w efemerycznym profilu przeglądarki.
test.use({ serviceWorkers: 'block' });

const HASLO = 'E2e#PanelObcy!26';

const X_PAY = {
  version: 1, name: 'Fikcyjny Pierwszy',
  user: { lastName: 'Fikcyjny', firstName: 'Pierwszy', sex: 'M', age: 8, ageMonths: 0, height: 126, weight: 25 },
  ghTherapyPoints: [{ id: 'gh-x1', type: 'start', ageYears: 8, ageMonths: 0, height: 126, weight: 25, dose: 0.03, drug: 'Genotropin', program: 'GHD' }],
  obesityTherapyPoints: [{ id: 'ob-x1', type: 'start', ageYears: 8, ageMonths: 0, dose: '0,6 mg', drug: 'Saxenda – liraglutyd', substance: 'liraglutyd' }],
  perinatal: { gestationalWeeks: 34, gestationalDays: 2, birthWeightG: 1650, birthLengthCm: 41, birthHeadCircCm: 29 },
  advanced: {
    name: 'Fikcyjny Pierwszy', motherHeight: 158, fatherHeight: 171,
    data: { measurements: [{ ageMonths: 72, ageYears: 6, height: 112, weight: 19 }, { ageMonths: 96, ageYears: 8, height: 126, weight: 25 }] },
  },
};

/* Y bez własnego GH (wtedy przeciekał punkt GH X); wariant „oby” ma własny punkt otyłości (ginął przy odtworzeniu). */
function yPay(wariant) {
  const p = { version: 1, name: 'Fikcyjna Druga', user: { lastName: 'Fikcyjna', firstName: 'Druga', sex: 'F', age: 11, ageMonths: 0, height: 141, weight: 36 } };
  if (wariant === 'oby') {
    p.obesityTherapyPoints = [{ id: 'ob-y1', type: 'start', ageYears: 11, ageMonths: 0, dose: '1,0 mg', drug: 'Fikcyjny lek Y', substance: 'fikcyjna' }];
  }
  return p;
}

/* Znaczniki pacjenta X w dowolnym zapisie formularza (migawka, payload snapshotu). */
function znacznikiX(p) {
  if (!p || typeof p !== 'object') return [];
  const out = [];
  const ids = (a) => (Array.isArray(a) ? a.map((x) => x && x.id) : []);
  if (ids(p.ghTherapyPoints).includes('gh-x1')) out.push('gh-x1');
  if (ids(p.obesityTherapyPoints).includes('ob-x1')) out.push('ob-x1');
  const adv = p.advanced || {};
  if (Number(adv.motherHeight) === 158 || Number(adv.fatherHeight) === 171) out.push('rodzice');
  const pomiary = (adv.data && adv.data.measurements) || [];
  if (pomiary.some((m) => m && Number(m.height) === 112)) out.push('pomiar-112');
  const per = p.perinatal || p.birth || {};
  if (Number(per.birthWeightG) === 1650) out.push('okoloporodowe');
  const f = p.foods || {};
  if ([...(f.snacks || []), ...(f.meals || [])].some((r) => r && Number(r.qty) === 7)) out.push('pokarmy');
  return out;
}

async function przygotujStrone(page) {
  await page.addInitScript(() => {
    try {
      window.localStorage.setItem('vilda-terms-accepted-v1',
        JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() }));
      // Wizyta Y jest „na dziś” — wyciszone przypomnienia, żeby okno przypomnień nie zasłaniało kliknięć.
      const d = new Date();
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      window.localStorage.setItem('vilda-reminders-shown-v1', `${iso}|${Date.now()}`);
      window.localStorage.setItem('vilda-reminders-closed-v1', `${iso}|${Date.now()}`);
    } catch { /* brak storage — pomiń */ }
  });
}

async function powlokaZKontem(page) {
  await przygotujStrone(page);
  await page.goto('/app.html', { waitUntil: 'load' });
  let start = await shellFrame(page); // przy zakładaniu fikcyjnego konta formularz jest jeszcze zasłonięty
  await start.evaluate(async (pw) => window.VildaVault.createUser(pw, { label: 'e2e', iterations: 10000 }), HASLO);
  await page.reload({ waitUntil: 'load' });
  start = await ramka(page, 'Start');
  await start.waitForFunction(() => window.VildaVault.isUnlocked() && typeof window.saveUserData === 'function');
  await page.waitForTimeout(1500);
  const zgoda = page.locator('#consent-decline');
  if (await zgoda.isVisible().catch(() => false)) await zgoda.click();
  return start;
}

const zalozPacjentow = (start, wariant) => start.evaluate(async ({ x, y }) => {
  // Pokarm X (7 porcji) z danych samej aplikacji — sekcja pokarmów jest tylko na Start (kanał 8b).
  const dane = window.VildaFoodData || window.vildaFoodData || {};
  const klucz = Object.keys(dane.snacks || {})[0];
  if (klucz) x.foods = { snacks: [{ key: klucz, qty: 7 }], meals: [] };
  const a = await window.VildaVault.savePatient(JSON.parse(JSON.stringify(x)), { dedup: false });
  const b = await window.VildaVault.savePatient(JSON.parse(JSON.stringify(y)), { dedup: false });
  return { x: a.patientId, y: b.patientId };
}, { x: X_PAY, y: yPay(wariant) });

/* Wizyta Y w Terminarzu z przyciskiem skoku do punktu GH (pola jak _tzSaveVisit() w gh_igf_therapy.js). Notatka ma
   ghPointId, więc od 5a przycisk to „↗ Pokaż punkt leczenia” (dawniej „↗ Trend dawki / punkt GH”). */
const zalozWizyteY = (start, idY) => start.evaluate(async (pid) => {
  const d = new Date();
  const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const w = await window.VildaVault.savePatientNote({
    patientId: pid, category: 'treatment', title: 'Leczenie rhGH',
    body: 'Kontrola leczenia hormonem wzrostu.\nPreparat: Omnitrope.\nDawka: 0,025 mg/kg/d.',
    dueDateISO: iso, durationMin: 20, dueTime: '10:30',
    medication: { action: 'change', doseNum: 0.025, doseUnit: 'mg/kg/d', freq: 'dzień' },
    linkedAgeMonths: 132, ghPointId: 'gh-y0',
  });
  return Boolean(w && w.id);
}, idY);

/* Od P-PRZEJECIE-MODULY (#553, 2026-10-06) wskaźnik zapisu w panelu, który odtworzył albo przejął pacjenta karty
   wczytanego w innej ramce, bywa „dirty” bez żadnej zmiany w formularzu, a strażnik pyta przed wczytaniem innego
   pacjenta („Zapisać zmiany przed wczytaniem?”). Przed #553 tego okna w tych scenariuszach nie było; zgłoszone
   właścicielowi osobno. Odpowiadamy jak lekarz, który niczego nie zmieniał („Odrzuć zmiany i wczytaj”), i zostawiamy
   adnotację w raporcie testu. */
const STRAZNIK = '.vug-backdrop';
async function odpowiedzStraznikowi(ctx, gdzie) {
  test.info().annotations.push({ type: 'strażnik niezapisanych zmian (#553)', description: gdzie });
  await ctx.locator('.vug-btn.vug-danger').click();
  await ctx.waitForSelector(STRAZNIK, { state: 'detached', timeout: 10000 }).catch(() => {});
}

/* Gabinet: przed otwarciem innej karty pyta strażnik otwartej wizyty X (P-WIZYTA-ZMIANA-PACJENTA). Lekarz, który
   niczego nie zmieniał, zamyka szkic albo kończy wizytę bez zapisu. Inne pytanie obsługuje odpowiedzStraznikowi. */
async function odpowiedzStraznikowiWizyty(ctx, gdzie) {
  const wizyta = ctx.getByRole('dialog', { name: 'Najpierw zakończ otwartą wizytę', exact: true });
  if (!await wizyta.isVisible()) return odpowiedzStraznikowi(ctx, gdzie);
  test.info().annotations.push({ type: 'strażnik otwartej wizyty', description: gdzie });
  await wizyta.getByRole('button', { name: /^(Zamknij szkic i przejdź|Zakończ wizytę i przejdź)$/ }).click();
  await ctx.waitForSelector(STRAZNIK, { state: 'detached', timeout: 10000 }).catch(() => {});
}

/* Lista pacjentów → karta → „Wczytaj tego pacjenta” → wybór wizyty (tak jak lekarz). */
async function wczytajZListy(page, ctx, nazwa, wybor) {
  await page.locator('#patientsListBtnSidebar').click();
  await ctx.locator('.pt-row', { hasText: nazwa }).first().locator('.pt-row-open').click();
  await expect.poll(() => ctx.evaluate(() => window.VildaSaveStatusIndicator.getCurrentDecision().ready)).toBe(true);
  await ctx.getByRole('button', { name: 'Wczytaj tego pacjenta' }).click();
  await ctx.waitForSelector(`#vildaLoadChoiceModal, ${STRAZNIK}`, { state: 'visible', timeout: 10000 });
  if (await ctx.locator(STRAZNIK).isVisible()) await odpowiedzStraznikowi(ctx, `wczytanie ${nazwa} z listy`);
  await ctx.waitForSelector('#vildaLoadChoiceModal', { state: 'visible', timeout: 10000 });
  await ctx.click(wybor === 'restore' ? '#vildaLcmRestore' : '#vildaLcmNew');
  await ctx.waitForSelector('#vildaLoadChoiceModal', { state: 'detached', timeout: 10000 }).catch(() => {});
  await page.waitForTimeout(2000);
}

/* Wczytanie przez zatwierdzoną operację source:"pick". Po przyjęciu identyfikatora
   DocPro w powłoce pokazuje kartę także bez PRO. Wybór nowej wizyty należy do Startu,
   a bez otwartej wizyty DocPro nie przyznaje prawa do edycji (#1346). */
async function wczytajWRamce(page, ctx, patientId) {
  const zGabinetem = await ctx.evaluate(() => window.parent.VildaShell.hasHomePatientNavigation());
  await acceptPatientInForm(ctx, patientId);
  await ctx.waitForFunction((pid) => window._vildaCurrentPatientId === pid, patientId, { timeout: 10000 });
  expect(await ctx.evaluate(() => window.VildaDataImportExport.usesHomeVisitForm())).toBe(true);
  await expect(ctx.locator('html')).toHaveAttribute('data-docpro-visit-mode', 'browse', { timeout: 30000 });
  await expect(ctx.locator('#vildaLoadChoiceModal')).toBeHidden();
  await page.waitForTimeout(2000);
  return zGabinetem;
}

/* Terminarz → wizyta Y → „Edytuj” → „↗ Pokaż punkt leczenia”. Do 5a „↗ Trend dawki / punkt GH”, a skok wczytywał Y
   w DocPro; od 5a (E5 9) kończy się w Karcie Y (patrz oczekujKartyWOknie, oczekujKartyWGabinecie). Zwraca ramkę
   Terminarza i długość historii tuż przed kliknięciem. */
async function kliknijSkokGH(page) {
  await page.locator('a.sidebar-link[href="terminarz.html"]').click();
  const t = await ramka(page, 'Terminarz');
  await t.waitForSelector('.tz-row', { state: 'visible', timeout: 15000 });
  await t.locator('.tz-row', { hasText: 'Fikcyjna Druga' }).first().locator('button[data-act="edit"]').click();
  const skok = t.locator('.vilda-pne button', { hasText: 'Pokaż punkt leczenia' });
  await skok.waitFor({ state: 'visible', timeout: 10000 });
  await expect(skok, '5a: przycisk notatki z punktem GH').toHaveText('↗ Pokaż punkt leczenia');
  const historia = await page.evaluate(() => window.history.length);
  await skok.click();
  return { t, historia };
}

/* 5a, powłoka bez Gabinetu: Karta Y w oknie w ramce Terminarza, na „Leczeniu”; arkusz notatki zamknięty, bez pytań. */
async function oczekujKartyWOknie(t, nazwa) {
  const karta = t.locator('.vilda-auth-card[role="dialog"]')
    .filter({ has: t.getByRole('heading', { name: 'Karta pacjenta', level: 2, exact: true }) });
  await expect(karta, `skok otworzył Kartę pacjenta: ${nazwa}`).toBeVisible({ timeout: 20000 });
  await expect(karta).toContainText(nazwa);
  await expect(karta.locator('.vilda-patient-tabs .vilda-patient-tab[data-tab="leczenie"]'), 'Karta na „Leczeniu”')
    .toHaveClass(/\bvilda-patient-tab--active\b/, { timeout: 20000 });
  await expect(karta.locator('.vilda-patient-tab-content[data-tab="leczenie"]')).toBeVisible();
  await expect(t.locator('.vilda-pne'), 'arkusz notatki zamknięty').toHaveCount(0);
  await expect(t.locator(STRAZNIK), 'skok o nic nie pyta').toHaveCount(0);
  return karta;
}

/* 5a, powłoka z Gabinetem: Karta Y w Gabinecie (ramka Start), sekcja „Leczenie” wybrana i widoczna. */
async function oczekujKartyWGabinecie(start, idY) {
  await start.waitForFunction((y) => sessionStorage.getItem('vildaCurrentPatientId') === y
    && Boolean(document.querySelector('#vhomePatientOverview .vhome-native-patient-card')), idY, { timeout: 30000 });
  const karta = start.locator('#vhomePatientOverview');
  await expect(karta.getByRole('tab', { name: 'Leczenie', exact: true }), 'Karta Y na „Leczeniu”')
    .toHaveAttribute('aria-selected', 'true', { timeout: 20000 });
  await expect(karta.locator('.vilda-patient-tab-content[data-tab="treatment"]')).toBeVisible();
  return karta;
}

/* Karta przeglądarki: bieżący pacjent, klucze zamiaru skoku w sessionStorage (od 5a żadnych) i adres powłoki. */
const kartaPrzegladarki = (page) => page.evaluate(() => ({
  pacjent: window.sessionStorage.getItem('vildaCurrentPatientId'),
  zamiary: Object.keys(window.sessionStorage).filter((k) => /gh-?jump|ghJump/i.test(k)),
  hash: String(window.location.hash || ''),
}));

/* Migawki sesji karty próbkowane przez czas paczek lustra (180/1000/2600 ms) i zapisów z debounce. */
async function probkujMigawki(page, ms) {
  const wyniki = [];
  const koniec = Date.now() + ms;
  while (Date.now() < koniec) {
    wyniki.push(await page.evaluate(() => {
      try { return JSON.parse(window.sessionStorage.getItem('vildaMainSessionV1') || 'null'); } catch { return null; }
    }));
    await page.waitForTimeout(300);
  }
  return wyniki;
}

/* Stan panelu w pamięci i w polach: to, co „Zapisz” weźmie do rekordu. */
const stanPanelu = (ctx) => ctx.evaluate(() => {
  const v = (id) => { const el = document.getElementById(id); return el ? el.value : null; };
  const ids = (a) => (Array.isArray(a) ? a.map((x) => x && x.id) : []);
  const adv = window.advancedGrowthData || {};
  const pomiary = Array.isArray(adv.measurements) ? adv.measurements
    : (adv.data && Array.isArray(adv.data.measurements) ? adv.data.measurements : []);
  return {
    nazwisko: v('lastName'),
    gh: ids(window.ghTherapyPoints),
    otylosc: ids(window.obesityTherapyPoints),
    rodzice: [v('advMotherHeight'), v('advFatherHeight')],
    wzrostyHistorii: pomiary.map((m) => Number(m && m.height)),
    porcje: [...document.querySelectorAll('.food-row input[type="number"]')].map((el) => Number(el.value)),
    id: window._vildaCurrentPatientId || null,
  };
});

/* Start: prawdziwe pisanie w polu. DocPro trzyma formularz podstawowy zwinięty (pole jest, ale niewidoczne) —
   tam wartość i zdarzenia input/change, jak w pozostałych testach DocPro. */
async function wpiszPomiar(ctx, masa, wzrost, wiek = null) {
  const pola = [['weight', masa], ['height', wzrost]];
  if (wiek != null) pola.unshift(['age', wiek]);
  for (const [id, val] of pola) {
    const pole = ctx.locator(`#${id}`);
    if (await pole.isVisible()) {
      await pole.fill(String(val));
      await pole.dispatchEvent('change');
    } else {
      await ctx.evaluate(([i, v]) => {
        const el = document.getElementById(i);
        el.value = String(v);
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
      }, [id, val]);
    }
  }
  await ctx.waitForTimeout(900);
}

const rekordy = (ctx, ids) => ctx.evaluate(async (I) => {
  const o = {};
  for (const [k, id] of Object.entries(I)) {
    const p = await window.VildaVault.getPatient(id);
    o[k] = { n: p.snapshotCount, najnowszy: p.snapshots[0].payload, historia: p.snapshots };
  }
  return o;
}, ids);

/* Wpis pól jak w tozsamosc-pacjenta-duplikaty.spec.mjs: formularz ustala się asynchronicznie, więc wpis jest
   powtarzany, dopóki kolektor (collectUserData) nie zobaczy oczekiwanego stanu. */
const wpiszPola = (ctx, pola) => ctx.evaluate((p) => {
  Object.keys(p).forEach((id) => {
    const el = document.getElementById(id);
    if (!el) throw new Error('brak pola ' + id);
    el.value = p[id];
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  });
}, pola);
async function wpiszIPotwierdz(ctx, pola, warunek, opis) {
  let ostatnie = null;
  for (let proba = 0; proba < 15; proba += 1) {
    await wpiszPola(ctx, pola);
    ostatnie = await ctx.evaluate(() => { const d = window.collectUserData() || {}; return { name: d.name || null, user: d.user || {} }; });
    if (warunek(ostatnie)) return ostatnie;
    await ctx.waitForTimeout(200);
  }
  throw new Error(`formularz nie ustalił się na: ${opis} (ostatnio: ${JSON.stringify(ostatnie)})`);
}

function bezZnacznikowX(stan) {
  return {
    gh: stan.gh.includes('gh-x1'),
    otylosc: stan.otylosc.includes('ob-x1'),
    rodzice: stan.rodzice[0] === '158' || stan.rodzice[1] === '171',
    pomiar112: stan.wzrostyHistorii.includes(112),
    pokarmy: stan.porcje.includes(7),
  };
}
const CZYSTO = { gh: false, otylosc: false, rodzice: false, pomiar112: false, pokarmy: false };

/* Mini-podsumowanie (wiek, masa, wzrost…) rysowane przez Start na pasku powłoki (≥ 1400 px, bramka PRO). */
const mini = (page) => page.evaluate(() => {
  const m = document.querySelector('#vildaShellDecor #miniSummary');
  return m ? m.textContent.replace(/\s+/g, ' ').trim() : '';
});

/* Znacznik dokumentu ramki: znika, gdy ramka zostanie przeładowana. */
const oznacz = (ctx, wartosc) => ctx.evaluate((v) => { window.__e2eDokument = v; }, wartosc);
const znacznik = (ctx) => ctx.evaluate(() => window.__e2eDokument || null);

test.describe('panel powłoki z innym pacjentem', () => {
  test.setTimeout(300_000);

  test('Start: przy formularzu bez karty nawet jedyne dopasowanie Y wymaga decyzji przed zapisem', async ({ page }) => {
    const start = await powlokaZKontem(page);
    const ids = await zalozPacjentow(start, 'nogh');
    const przed = await rekordy(start, ids);
    // P-SPOJNOSC-PACJENTA (#1283): nazwa i pomiar wpisane ręcznie, bez wyboru osoby z listy.
    await wpiszIPotwierdz(start, { firstName: 'Druga', lastName: 'Fikcyjna', sex: 'F' },
      (s) => s.name === 'Fikcyjna Druga', 'nazwisko Y');
    await wpiszPomiar(start, 36.8, 142.1, 11);
    expect(await start.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBeNull();
    await page.locator('#saveDataBtnSidebar').click();
    const okno = start.getByRole('alertdialog', { name: 'Który to pacjent?' });
    await expect(okno).toBeVisible({ timeout: 15000 });
    const kandydat = okno.locator('.vilda-auth-kandydat');
    await expect(kandydat, 'jeden kandydat').toHaveCount(1);
    await expect(kandydat, 'kandydatem jest Y').toContainText('Fikcyjna Druga');
    await expect(kandydat, 'X nie jest kandydatem').not.toContainText('Fikcyjny Pierwszy');
    expect(await rekordy(start, ids)).toEqual(przed);
    await kandydat.click();
    await expect(okno).toHaveCount(0);
    await expect.poll(async () => (await rekordy(start, ids)).y.n, { timeout: 15000 }).toBe(przed.y.n + 1);
    const po = await rekordy(start, ids);
    expect(po.x).toEqual(przed.x);
    expect(po.y.najnowszy.visit.patientId).toBe(ids.y);
    expect(po.y.najnowszy.user).toMatchObject({ age: 11, weight: 36.8, height: 142.1 });
    expect(po.y.historia.slice(1)).toEqual(przed.y.historia);
  });

  for (const [wariant, wybor] of [['nogh', 'new'], ['oby', 'restore']]) {
    test(`Start z X → DocPro wczytuje Y → powrót → „Zapisz”: rekord Y bez danych X (Y ${wariant}, X „${wybor}”)`, async ({ page }) => {
      const natywne = [];
      page.on('dialog', (d) => { natywne.push(d.message()); d.dismiss().catch(() => {}); });
      const start = await powlokaZKontem(page);
      const ids = await zalozPacjentow(start, wariant);

      await wczytajZListy(page, start, 'Fikcyjny Pierwszy', wybor);
      await expect(start.locator('#lastName')).toHaveValue('Fikcyjny');
      const stanX = await stanPanelu(start);
      expect(stanX.porcje, 'warunek wstępny: pokarm X (7 porcji) na Start').toContain(7);
      const przed = await rekordy(start, ids);
      // Mini-podsumowanie powłoki (bramka PRO podmieniona jak w mini-podsumowanie-wyczysc.spec.mjs). Pomiar X jest
      // w formularzu tylko przy „Odtwórz zapis” — „Nowy pomiar” czyści masę i wzrost wizyty.
      await start.evaluate(() => {
        window.VildaProAccess.hasAccess = () => true;
        document.dispatchEvent(new CustomEvent('vildaProAccessChanged', { detail: { plan: 'pro' } }));
      });
      if (wybor === 'restore') await expect.poll(() => mini(page), { timeout: 10000 }).toMatch(/Waga.*25,0.*Wzrost.*126,0/);
      await oznacz(start, 'start-x');

      // Drugi panel wczytuje Y, a Start z X zostaje w tle. Do 5a robił to skok GH z Terminarza (wczytywał Y w DocPro);
      // od 5a (E5 9) skok kończy się w Karcie pacjenta (testy niżej), więc Y wczytuje sam DocPro — ścieżką source:"pick",
      // jak w pozostałych testach tego pliku. Strażnik w DocPro (jak przy dawnym skoku) nie dochodzi tu do głosu.
      await page.evaluate(() => window.VildaShell.navigate('docpro'));
      const docpro = await ramka(page, 'DocPro');
      await page.waitForTimeout(2000);
      expect(await wczytajWRamce(page, docpro, ids.y), 'powłoka z Gabinetem: wybór wizyty należy do Gabinetu').toBe(true);
      await expect(docpro.locator('#vildaLoadChoiceModal'), 'DocPro nie pyta „Co chcesz zrobić?”').toHaveCount(0);
      await expect(docpro.locator('#lastName'), 'DocPro wczytał Y').toHaveValue('Fikcyjna');
      expect(await docpro.evaluate(() => [window._vildaCurrentPatientId, window.VildaPanelPacjent.nieaktualny()]),
        'DocPro trzyma Y i jest jego właścicielem').toEqual([ids.y, false]);
      expect(await docpro.evaluate(() => [document.getElementById('weight').value, document.getElementById('height').value]),
        'DocPro z Y z pustymi polami wizyty (jak po dawnym skoku GH)').toEqual(['', '']);
      const migawki = await probkujMigawki(page, 4500);
      const hybrydy = migawki.filter((m) => m && /Fikcyjna/.test(String(m.name || '')) && znacznikiX(m).length);
      expect(hybrydy.map(znacznikiX), 'migawka sesji karty nigdy nie łączy nazwiska Y z danymi X').toEqual([]);

      // (c) W tle Start jest bezczynny: nie przeładowuje się, nie przejmuje Y i nie przyjmuje lustra.
      expect(await znacznik(start), 'Start w tle nie jest przeładowywany').toBe('start-x');
      expect(await start.evaluate(() => [document.getElementById('lastName').value, window.VildaPanelPacjent.nieaktualny()]))
        .toEqual(['Fikcyjny', true]);
      // Pasek powłoki przy DocPro z Y nie pokazuje pomiarów X ze Startu: nieaktualny Start rysuje go ze stanu wspólnego
      // karty (pacjent Y; jego pomiary wizyty bywają tam w tej chwili puste — wtedy pasek jest pusty, i to też jest Y).
      await expect.poll(() => mini(page), { message: 'mini-podsumowanie bez pomiarów X', timeout: 10000 })
        .not.toMatch(/25,0|126,0/);
      await page.waitForTimeout(1500);
      expect(await mini(page), 'mini-podsumowanie nadal bez pomiarów X').not.toMatch(/25,0|126,0/);

      const historiaPrzed = await page.evaluate(() => window.history.length);
      await page.locator('a.sidebar-link[href="index.html"]').click();
      const s2 = await ramka(page, 'Start');
      await expect(s2.locator('#lastName'), 'Start pokazuje Y').toHaveValue('Fikcyjna', { timeout: 20000 });
      await page.waitForTimeout(2500);
      // (b) Przy pokazaniu: świeży dokument (przeładowanie), bez dodatkowego wpisu w historii.
      expect(await znacznik(s2), 'Start przeładowany przy pokazaniu').toBe(null);
      expect(await page.evaluate(() => window.history.length), 'przeładowanie nie dodaje wpisu w historii')
        .toBeLessThanOrEqual(historiaPrzed + 1);
      const stan = await stanPanelu(s2);
      expect(stan.id, 'tożsamość ramki Start = Y').toBe(ids.y);
      expect(stan.nazwisko, 'formularz Startu z nazwiskiem Y').toBe('Fikcyjna');
      expect(bezZnacznikowX(stan), `Start po powrocie nie trzyma danych X: ${JSON.stringify(stan)}`).toEqual(CZYSTO);
      if (wariant === 'oby') expect(stan.otylosc, 'własny punkt otyłości Y zostaje').toContain('ob-y1');

      // DocPro otworzył nową wizytę Y bez daty urodzenia: lekarz podaje też wiek.
      expect(await s2.evaluate(() => window.VildaPersistence.readMainSession().visit.patientId)).toBe(ids.y);
      await wpiszPomiar(s2, 36.8, 142.1, 11);
      await page.locator('#saveDataBtnSidebar').click();
      // Operacja potwierdzona w DocPro przekazała kartę Y razem z wizytą.
      // Wariant bez powiązania, wymagający jawnej decyzji, jest sprawdzany oddzielnie.
      await expect.poll(async () => (await rekordy(s2, ids)).y.n, { timeout: 15000 }).toBe(przed.y.n + 1);
      await expect(s2.getByRole('alertdialog', { name: 'Który to pacjent?' })).toHaveCount(0);
      const po = await rekordy(s2, ids);
      expect(znacznikiX(po.y.najnowszy), 'najnowszy zapis Y bez danych X').toEqual([]);
      expect(po.y.najnowszy.name).toBe('Fikcyjna Druga');
      expect(po.y.najnowszy.user).toMatchObject({ age: 11, ageMonths: 0, weight: 36.8, height: 142.1 });
      if (wariant === 'oby') {
        expect((po.y.najnowszy.obesityTherapyPoints || []).map((x) => x.id), 'zapis Y zachowuje własny punkt otyłości').toContain('ob-y1');
      }
      expect(po.x, 'historia X bez zmian').toEqual(przed.x);
      expect(po.y.najnowszy.visit.patientId).toBe(ids.y);
      expect(po.y.historia.slice(1)).toEqual(przed.y.historia);
      expect(natywne, 'bez okien natywnych').toEqual([]);
    });
  }

  for (const [wariant, wybor] of [['nogh', 'new'], ['oby', 'restore']]) {
    test(`Start z X → skok GH do Y (Karta Y w Gabinecie) → „Zapisz” nowej wizyty Y: rekord Y bez danych X (Y ${wariant}, X „${wybor}”)`, async ({ page }) => {
      const natywne = [];
      page.on('dialog', (d) => { natywne.push(d.message()); d.dismiss().catch(() => {}); });
      const start = await powlokaZKontem(page);
      // Gabinet wymaga PRO. Od #1362 zmiana planu w otwartym dokumencie blokuje szkic wzrastania
      // („growth-plan-changed”, P-PRO-HISTORY), więc dawna podmiana bramki PRO po wczytaniu X w Free zatrzymywała
      // Start. Plan PRO obowiązuje od początku, jak w teście „kierunek odwrotny”, a X lekarz otwiera z Bazy pacjentów.
      await renewFictionalPlan(page);
      await useSavedFixturePlan(start);
      const ids = await zalozPacjentow(start, wariant);
      expect(await zalozWizyteY(start, ids.y), 'wizyta Y w Terminarzu').toBe(true);

      await openPatientOverview(start, ids.x);
      await openVisitAnalysis(start, wybor === 'restore' ? 'restore' : 'new');
      await expect(start.locator('#lastName')).toHaveValue('Fikcyjny');
      const stanX = await stanPanelu(start);
      expect(stanX.porcje, 'warunek wstępny: pokarm X (7 porcji) na Start').toContain(7);
      const przed = await rekordy(start, ids);
      // Mini-podsumowanie powłoki (PRO). Pomiar X jest w formularzu tylko przy edycji zapisanej wizyty — nowa wizyta
      // czyści masę i wzrost.
      if (wybor === 'restore') await expect.poll(() => mini(page), { timeout: 10000 }).toMatch(/Waga.*25,0.*Wzrost.*126,0/);
      await oznacz(start, 'start-x');

      // 5a (E5 9): skok nie prowadzi już do DocPro. Z bramką PRO powłoka ma Gabinet: przechodzi do Startu i otwiera tam
      // Kartę Y na „Leczeniu”. Start trzyma X z niezapisanym formularzem, więc najpierw pyta strażnik — w tym samym
      // dokumencie i zanim cokolwiek się wczyta (formularz X nie przepada bez decyzji lekarza).
      const { historia } = await kliknijSkokGH(page);
      await expect(page.locator('iframe.app-pane[title="Start"]'), 'skok prowadzi do Gabinetu (Start)').toBeVisible({ timeout: 20000 });
      await expect.poll(async () => await start.locator(STRAZNIK).isVisible()
        || await start.evaluate((y) => sessionStorage.getItem('vildaCurrentPatientId') === y, ids.y), { timeout: 30000 }).toBe(true);
      if (await start.locator(STRAZNIK).isVisible()) {
        expect(await kartaPrzegladarki(page), 'przed odpowiedzią strażnikowi nic się nie wczytuje').toMatchObject({ pacjent: ids.x, zamiary: [] });
        expect(await znacznik(start), 'strażnik pyta w tym samym dokumencie Startu').toBe('start-x');
        expect(await start.evaluate(() => [document.getElementById('lastName').value, window._vildaCurrentPatientId]),
          'formularz X nietknięty do decyzji').toEqual(['Fikcyjny', ids.x]);
        await odpowiedzStraznikowiWizyty(start, 'skok GH do Karty Y w Gabinecie');
      }
      const karta = await oczekujKartyWGabinecie(start, ids.y);
      await expect(page.locator('iframe.app-pane[title="DocPro"]'), '5a: skok nie otwiera DocPro').toHaveCount(0);
      expect(await kartaPrzegladarki(page), '5a: Karta Y bez zamiaru skoku').toEqual({ pacjent: ids.y, zamiary: [], hash: '#/start' });
      expect(await page.evaluate(() => window.history.length), 'przejście do Karty dodaje najwyżej jeden wpis w historii')
        .toBeLessThanOrEqual(historia + 1);
      const migawki = await probkujMigawki(page, 4500);
      const hybrydy = migawki.filter((m) => m && /Fikcyjna/.test(String(m.name || '')) && znacznikiX(m).length);
      expect(hybrydy.map(znacznikiX), 'migawka sesji karty nigdy nie łączy nazwiska Y z danymi X').toEqual([]);

      // Start po wczytaniu Y w Gabinecie (do 5a: Start nieaktualny w tle, przeładowany przy powrocie): właściciel Y,
      // formularz i pamięć bez danych X, a Karta pokazuje leczenie Y, nie X.
      const stan = await stanPanelu(start);
      expect(stan.id, 'tożsamość ramki Start = Y').toBe(ids.y);
      expect(stan.nazwisko, 'formularz Startu z nazwiskiem Y, nie X').toBe('Fikcyjna');
      expect(await start.evaluate(() => [window.VildaPanelPacjent.nieaktualny(), window.VildaPanelPacjent.wlasciciel()]),
        'Start jest właścicielem Y, nie panelem nieaktualnym').toEqual([false, ids.y]);
      expect(bezZnacznikowX(stan), `Start po skoku nie trzyma danych X: ${JSON.stringify(stan)}`).toEqual(CZYSTO);
      if (wariant === 'oby') expect(stan.otylosc, 'własny punkt otyłości Y zostaje').toContain('ob-y1');
      const leczenie = karta.locator('.vilda-patient-tab-content[data-tab="treatment"]');
      await expect(leczenie, 'Karta pokazuje leczenie Y')
        .toContainText(wariant === 'oby' ? 'Leczenie otyłości — Fikcyjny lek Y' : 'Nie zapisano jeszcze leczenia.');
      // Leczenie X: Genotropin (GH) i Saxenda – liraglutyd 0,6 mg (otyłość). Samo „Saxenda” występuje też w stałym
      // tekście pomocy oceny leczenia otyłości („Nie rozpoznano leku (Wegovy/Saxenda/…)”), więc szukamy danych X.
      await expect(leczenie, 'Karta Y bez leczenia X (GH i otyłość)').not.toContainText(/Genotropin|liraglutyd|0,6 mg/);
      // Pasek powłoki przy Karcie Y nie pokazuje pomiarów X.
      await expect.poll(() => mini(page), { message: 'mini-podsumowanie bez pomiarów X', timeout: 10000 })
        .not.toMatch(/25,0|126,0/);
      await page.waitForTimeout(1500);
      expect(await mini(page), 'mini-podsumowanie nadal bez pomiarów X').not.toMatch(/25,0|126,0/);

      // „Zapisz”: Karta po skoku jest tylko do odczytu — lekarz zaczyna w Gabinecie nową wizytę Y (bez daty urodzenia,
      // więc podaje też wiek) i zapisuje ją przyciskiem w panelu bocznym.
      await openVisitAnalysis(start, 'new');
      await wpiszPomiar(start, 36.8, 142.1, 11);
      await page.locator('#saveDataBtnSidebar').click();
      await expect.poll(async () => (await rekordy(start, ids)).y.n, { timeout: 15000 }).toBe(przed.y.n + 1);
      const po = await rekordy(start, ids);
      expect(znacznikiX(po.y.najnowszy), 'najnowszy zapis Y bez danych X').toEqual([]);
      expect(po.y.najnowszy.name).toBe('Fikcyjna Druga');
      expect(po.y.najnowszy.user).toMatchObject({ age: 11, ageMonths: 0, weight: 36.8, height: 142.1 });
      if (wariant === 'oby') {
        expect((po.y.najnowszy.obesityTherapyPoints || []).map((x) => x.id), 'zapis Y zachowuje własny punkt otyłości').toContain('ob-y1');
      }
      expect(po.x, 'historia X bez zmian').toEqual(przed.x);
      expect(po.y.najnowszy.visit.patientId).toBe(ids.y);
      expect(po.y.historia.slice(1)).toEqual(przed.y.historia);
      expect(natywne, 'bez okien natywnych').toEqual([]);
    });
  }

  test('kierunek odwrotny: DocPro z X w tle, Start wczytuje Y → DocPro i zapis z DocPro bez danych X', async ({ page }) => {
    const start = await powlokaZKontem(page);
    // Tylko ten kierunek kończy się zapisem z DocPro. Wymaga PRO we wszystkich
    // trzech dokumentach i nowej wizyty wybranej w Gabinecie.
    await renewFictionalPlan(page);
    await useSavedFixturePlan(start);
    const ids = await zalozPacjentow(start, 'nogh');

    await page.evaluate(() => window.VildaShell.navigate('docpro'));
    const docpro = await ramka(page, 'DocPro');
    await useSavedFixturePlan(docpro);
    await page.waitForTimeout(2000);
    await wczytajWRamce(page, docpro, ids.x);
    await expect(docpro.locator('#lastName')).toHaveValue('Fikcyjny');
    await oznacz(docpro, 'docpro-x');

    await page.locator('a.sidebar-link[href="index.html"]').click();
    const s = await ramka(page, 'Start');
    await page.waitForTimeout(1500);
    await useSavedFixturePlan(s);
    await openPatientOverview(s, ids.y);
    await openVisitAnalysis(s, 'new');
    await expectWorkingVisit(s, ids.y, 'new');
    await expect(s.locator('#lastName')).toHaveValue('Fikcyjna');
    const przed = await rekordy(s, ids);
    await page.waitForTimeout(3000);
    expect(await znacznik(docpro), 'DocPro w tle nie jest przeładowywany').toBe('docpro-x');
    expect(await docpro.evaluate(() => document.getElementById('lastName').value), 'DocPro w tle nie przejmuje Y').toBe('Fikcyjny');

    await page.evaluate(() => window.VildaShell.navigate('docpro'));
    const d2 = await ramka(page, 'DocPro');
    await useSavedFixturePlan(d2);
    await expect(d2.locator('html')).toHaveAttribute('data-docpro-visit-mode', 'edit', { timeout: 30000 });
    await expect(d2.locator('#lastName'), 'DocPro pokazuje Y').toHaveValue('Fikcyjna', { timeout: 20000 });
    await page.waitForTimeout(2500);
    expect(await znacznik(d2), 'DocPro przeładowany przy pokazaniu').toBe(null);
    const stan = await stanPanelu(d2);
    expect(stan.id).toBe(ids.y);
    expect(bezZnacznikowX(stan), `DocPro po powrocie nie trzyma danych X: ${JSON.stringify(stan)}`).toEqual(CZYSTO);

    // „Nowy pomiar” pacjentki bez daty urodzenia: wiek, masa i wzrost wpisuje lekarz (tak samo na Start).
    await wpiszPomiar(d2, 36.9, 142.2, 11);
    await page.locator('#saveDataBtnSidebar').click();
    await expect.poll(async () => (await rekordy(d2, ids)).y.n, { timeout: 15000 }).toBe(przed.y.n + 1);
    const po = await rekordy(d2, ids);
    expect(znacznikiX(po.y.najnowszy), 'zapis Y z DocPro bez danych X').toEqual([]);
    expect(po.y.najnowszy.user).toMatchObject({ age: 11, ageMonths: 0, weight: 36.9, height: 142.2 });
    expect(po.x).toEqual(przed.x);
    expect(po.y.najnowszy.visit.patientId).toBe(ids.y);
    expect(po.y.historia.slice(1)).toEqual(przed.y.historia);
  });

  test('wzrost rodziców X nie wraca do pustych pól Y po wczytaniu Y w tym samym panelu', async ({ page }) => {
    const start = await powlokaZKontem(page);
    const ids = await zalozPacjentow(start, 'nogh');
    await page.evaluate(() => window.VildaShell.navigate('docpro'));
    const docpro = await ramka(page, 'DocPro');
    // Widoczny dokument z wyprzedzającego ładowania może jeszcze zostać
    // wymieniony. Pacjentów wybieramy kolejno w tej samej aktywnej ramce.
    await docpro.waitForFunction(() => window.parent.VildaShell.captureSessionWriter(window)
      && window.VildaSaveStatusIndicator.getCurrentDecision().ready
      && !window.VildaDataImportExport.isMainSessionRestorePending(), null, { timeout: 30000 });
    await oznacz(docpro, 'rodzice-x-y');
    await wczytajWRamce(page, docpro, ids.x);
    await expect(docpro.locator('#advMotherHeight')).toHaveValue('158');
    await wczytajWRamce(page, docpro, ids.y);
    await expect(docpro.locator('#lastName')).toHaveValue('Fikcyjna');
    await page.waitForTimeout(3000); // odświeżenie paneli w tle (ping vilda:sharedLoadSeq → vildaPersistRestoreAll)
    const rodzice = await docpro.evaluate(() => [
      document.getElementById('advMotherHeight').value, document.getElementById('advFatherHeight').value]);
    expect(rodzice, 'Y nie ma rodziców w rekordzie — pola zostają puste').toEqual(['', '']);
    expect(await znacznik(docpro), 'oba wczytania w tym samym dokumencie DocPro').toBe('rodzice-x-y');
    expect(ids.y).toBeTruthy();
  });

  test('kontrola: ten sam pacjent w obu panelach — ciepła ramka DocPro nie jest przeładowywana', async ({ page }) => {
    const start = await powlokaZKontem(page);
    const ids = await zalozPacjentow(start, 'nogh');
    await wczytajZListy(page, start, 'Fikcyjny Pierwszy', 'new');
    const przed = await rekordy(start, ids);
    await page.evaluate(() => window.VildaShell.navigate('docpro'));
    const docpro = await ramka(page, 'DocPro');
    await expect(docpro.locator('#lastName')).toHaveValue('Fikcyjny', { timeout: 15000 });
    await docpro.evaluate(() => { window.__e2eTenSamDokument = 'tak'; });

    await page.locator('a.sidebar-link[href="index.html"]').click();
    const s = await ramka(page, 'Start');
    // Także X bez daty urodzenia wymaga wieku bieżącego, nowego pomiaru.
    await wpiszPomiar(s, 25.4, 126.8, 8);
    await page.locator('#saveDataBtnSidebar').click();
    // Nowy pomiar ma ten sam wiek co archiwalny punkt X. Jeśli natywny
    // strażnik chroni ten punkt, przyjmujemy go z bazy i zachowujemy historię.
    const konflikt = s.getByRole('alertdialog', { name: 'Ktoś inny zmienił ten rekord po wczytaniu danych', exact: true });
    await expect.poll(async () => await konflikt.isVisible()
      || (await rekordy(s, ids)).x.n === przed.x.n + 1).toBe(true);
    if (await konflikt.isVisible()) {
      await expect(konflikt).toContainText('wiek 8 lat, wzrost 126 cm, masa 25 kg');
      await konflikt.getByRole('button', { name: 'Przyjmij dane z bazy', exact: true }).click();
    }
    await expect.poll(async () => (await rekordy(s, ids)).x.n, { timeout: 15000 }).toBe(przed.x.n + 1);
    const po = await rekordy(s, ids);
    expect(po.x.najnowszy.user).toMatchObject({ age: 8, ageMonths: 0, weight: 25.4, height: 126.8 });
    expect(po.x.najnowszy.advanced.data.measurements).toEqual(expect.arrayContaining([
      expect.objectContaining({ ageMonths: 96, ageYears: 8, height: 126, weight: 25 }),
    ]));
    expect(po.y, 'rekord drugiego pacjenta pozostaje bez zmian').toEqual(przed.y);
    await page.waitForTimeout(3500);

    await page.evaluate(() => window.VildaShell.navigate('docpro'));
    const d2 = await ramka(page, 'DocPro');
    await page.waitForTimeout(2000);
    expect(await d2.evaluate(() => window.__e2eTenSamDokument || null), 'ten sam dokument DocPro').toBe('tak');
    await expect(d2.locator('#lastName')).toHaveValue('Fikcyjny');
  });
  test('nowe dziecko zapisane na Start: ciepły DocPro z tym samym dzieckiem nie jest przeładowywany (nadanie identyfikatora)', async ({ page }) => {
    const start = await powlokaZKontem(page);
    await wpiszIPotwierdz(start, { firstName: 'Nowy', lastName: 'Fikcyjny-Nowy', sex: 'M' },
      (s) => String(s.name || '').includes('Fikcyjny-Nowy'), 'nazwisko nowego dziecka');
    await wpiszIPotwierdz(start, { age: '7', ageMonths: '0', weight: '23', height: '121' },
      (s) => s.user.weight === 23 && s.user.age === 7, 'pomiar nowego dziecka');
    await page.waitForTimeout(1000);
    await page.evaluate(() => window.VildaShell.navigate('docpro'));
    const docpro = await ramka(page, 'DocPro');
    await expect(docpro.locator('#lastName')).toHaveValue('Fikcyjny-Nowy', { timeout: 15000 });
    await oznacz(docpro, 'docpro-nowy');

    await page.locator('a.sidebar-link[href="index.html"]').click();
    const s = await ramka(page, 'Start');
    // Sama obecność API nie oznacza końca odtwarzania po powrocie do Start.
    // Klikamy rzeczywisty przycisk dopiero, gdy aplikacja zezwoli na zapis.
    const zapisz = page.locator('aside.sidebar-v2 #saveDataBtnSidebar');
    await expect(zapisz).not.toHaveAttribute('aria-disabled', 'true');
    await expect(zapisz).toBeEnabled();
    await zapisz.click();
    await expect.poll(() => s.evaluate(() => window.sessionStorage.getItem('vildaCurrentPatientId')), { timeout: 20000 }).not.toBeNull();
    const id = await s.evaluate(() => window.sessionStorage.getItem('vildaCurrentPatientId'));
    const zapis = await s.evaluate(pid => window.VildaVault.getPatient(pid), id);
    expect(zapis.snapshotCount).toBe(1);
    expect(zapis.snapshots[0].payload.user).toMatchObject({
      firstName: 'Nowy', lastName: 'Fikcyjny-Nowy', sex: 'M', age: 7, ageMonths: 0, weight: 23, height: 121,
    });
    await page.waitForTimeout(1500);

    await page.evaluate(() => window.VildaShell.navigate('docpro'));
    const d2 = await ramka(page, 'DocPro');
    await page.waitForTimeout(2000);
    expect(await znacznik(d2), 'ten sam dokument DocPro (bez przeładowania)').toBe('docpro-nowy');
    expect(await d2.evaluate(() => [window.VildaPanelPacjent.nieaktualny(), window.VildaPanelPacjent.wlasciciel()]))
      .toEqual([false, id]);
    await expect(d2.locator('#lastName')).toHaveValue('Fikcyjny-Nowy');
  });

  test('skok GH przy nieaktualnym DocPro (DocPro z X, Start z Y): Karta Y w oknie, DocPro w tle nietknięty; przy pokazaniu przeładowany, z Y bez danych X', async ({ page }) => {
    const start = await powlokaZKontem(page);
    const ids = await zalozPacjentow(start, 'nogh');
    expect(await zalozWizyteY(start, ids.y)).toBe(true);
    await page.evaluate(() => window.VildaShell.navigate('docpro'));
    const docpro = await ramka(page, 'DocPro');
    await page.waitForTimeout(2000);
    await wczytajWRamce(page, docpro, ids.x);
    await oznacz(docpro, 'docpro-x');

    await page.locator('a.sidebar-link[href="index.html"]').click();
    const s = await ramka(page, 'Start');
    await page.waitForTimeout(1500);
    await wczytajZListy(page, s, 'Fikcyjna Druga', 'new');
    await expect(s.locator('#lastName')).toHaveValue('Fikcyjna');

    // 5a (E5 9): do 5a skok pokazywał nieaktualny DocPro i wczytywał w nim Y. Teraz (powłoka bez Gabinetu) otwiera Kartę
    // Y w oknie nad Terminarzem — DocPro zostaje w tle: nieprzeładowany, nieaktualny i z X, a karta przeglądarki przy Y.
    const { t } = await kliknijSkokGH(page);
    await oczekujKartyWOknie(t, 'Fikcyjna Druga');
    await page.waitForTimeout(2500);
    await expect(page.locator('iframe.app-pane[title="DocPro"]'), 'skok nie pokazuje DocPro').toBeHidden();
    expect(await kartaPrzegladarki(page), '5a: skok bez wczytania, bez zamiaru i bez nawigacji')
      .toEqual({ pacjent: ids.y, zamiary: [], hash: '#/terminarz' });
    expect(await znacznik(docpro), 'DocPro w tle nie jest przeładowywany przez skok').toBe('docpro-x');
    expect(await docpro.evaluate(() => [document.getElementById('lastName').value, window.VildaPanelPacjent.nieaktualny()]),
      'DocPro w tle nie przejmuje Y').toEqual(['Fikcyjny', true]);

    // Lekarz przechodzi do DocPro: nieaktualny panel jest przeładowany przy pokazaniu i pokazuje Y bez danych X.
    await page.evaluate(() => window.VildaShell.navigate('docpro'));
    const d2 = await ramka(page, 'DocPro');
    await expect(d2.locator('#lastName'), 'DocPro pokazuje Y').toHaveValue('Fikcyjna', { timeout: 20000 });
    await page.waitForTimeout(2500);
    expect(await znacznik(d2), 'DocPro przeładowany przy pokazaniu').toBe(null);
    expect(bezZnacznikowX(await stanPanelu(d2)), 'DocPro po pokazaniu bez danych X').toEqual(CZYSTO);
    // Do 5a tu sprawdzaliśmy, że DocPro skonsumował zamiar „vilda:gh-jump”. Od 5a skok go nie tworzy — sprawdza to
    // kartaPrzegladarki zaraz po skoku (zamiary: []), więc osobnej asercji tu nie ma.
  });
});
