import { navigateAsFictionalAccount } from '../support/unlock-fictional-account.mjs';
import { expect, test } from '../support/test-czas.mjs';
import { withPreviousHomeRelease } from '../support/home-rollout-server.mjs';
import { otworzPomiaryWzrostu, wczytajWizyteWzrostowa } from '../support/gabinet-gh-wzrost.mjs';
import { loadPatient } from '../support/centile-live-fixture.mjs';

// P-HISTORIA-ZWIJANA (decyzje właściciela 2026-09-29) — lista „Poprzednie pomiary” w karcie
// „Zaawansowane obliczenia wzrostowe” zwija się przyciskiem z licznikiem; stan jest per
// pacjent, synchronizowany, domyślnie rozwinięty. Czyste funkcje i drogę preferencji między
// urządzeniami sprawdza tests/unit/historia-pomiarow-zwijanie.test.mjs; tu jest to, co widać
// na stronie, i to, czego zwinięcie NIE może ruszyć: wyników, zbioru pomiarów, stanu zapisu.
test.use({ serviceWorkers: 'block' });

const HASLO = 'E2e#Historia!26aa';
const NBSP = ' ';

const SZESC = [
  ['4', '0', '101.5', '15.8'],
  ['5', '0', '107.9', '17.6'],
  ['6', '0', '113.8', '19.9'],
  ['7', '0', '119.4', '22.1'],
  ['8', '0', '124.6', '24.6'],
  ['9', '0', '129.1', '27.0'],
];

async function otworz(page) {
  page.on('dialog', (d) => d.accept());
  await page.addInitScript(() => {
    try {
      window.localStorage.setItem(
        'vilda-terms-accepted-v1',
        JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() }),
      );
      // Baner zgody na analitykę leży na dole ekranu i przechwytuje kliknięcia w kartę.
      window.localStorage.setItem('analyticsConsent', 'denied');
    } catch (_) { /* brak storage — pomiń */ }
  });
  await page.goto('/index.html', { waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.VildaVault));
  await page.evaluate(
    async (pw) => window.VildaVault.createUser(pw, { label: 'e2e', iterations: 10000 }),
    HASLO,
  );
  await navigateAsFictionalAccount(page, HASLO, () => page.reload({ waitUntil: 'load' }));
  await page.waitForFunction(() => Boolean(window.VildaVault) && window.VildaVault.isUnlocked());
  await page.waitForFunction(
    () => !document.documentElement.classList.contains('vilda-auth-locked'),
  );
  await page.waitForFunction(() => Boolean(window.VildaAdvHistoryCollapse && window.VildaProAccess));
  // Karta jest funkcją PRO w trybie profesjonalnym: updateAdvancedGrowthAccess() chowa ją przy
  // każdym zapisie i czyszczeniu, gdy dostępu nie ma. Dostęp podmieniamy jak w innych testach
  // (wymaga podpisanego tokenu), tryb profesjonalny włączamy tak, jak robi to użytkownik.
  await page.evaluate(() => {
    window.VildaProAccess.hasAccess = () => true;
    document.dispatchEvent(new CustomEvent('vildaProAccessChanged', { detail: { plan: 'pro' } }));
    const tryb = document.getElementById('resultsModeToggle');
    if (tryb && !tryb.checked) {
      tryb.checked = true;
      tryb.dispatchEvent(new Event('change', { bubbles: true }));
    }
  });
}

// Odsłonięcie karty przyciskiem sekcji. Ponawiane, bo przycisk podpina się leniwie, a sekcja
// bywa chwilę ukryta, zanim formularz główny przeliczy dane (updateAdvancedGrowthAccess).
async function pokazKarte(page) {
  await expect.poll(() => page.evaluate(() => {
    const t = document.getElementById('toggleAdvancedGrowth');
    const f = document.getElementById('advancedGrowthForm');
    if (f && getComputedStyle(f).display === 'none' && t) { t.disabled = false; t.click(); }
    return Boolean(f) && f.getClientRects().length > 0;
  }), { message: 'karta zaawansowana odsłonięta' }).toBe(true);
}

// Prawdziwe kliknięcie (zaufane zdarzenie, jak u użytkownika) w odsłoniętą kartę. Jedno — klik
// „Dodaj kolejny pomiar” nie jest idempotentny, więc nie wolno go ponawiać.
async function kliknij(page, selektor) {
  await pokazKarte(page);
  await page.locator(selektor).click();
}

// Karta zaawansowana podpina uchwyt przycisku LENIWIE i dopiero wtedy tworzy pierwszy wiersz —
// czekamy na znacznik, który aplikacja sama stawia w DOM (wzór: hv-sds-trzy-miejsca.spec.mjs).
async function pacjent(page, { nazwisko, imie, pomiary }) {
  await page.fill('#lastName', nazwisko);
  await page.fill('#firstName', imie);
  await page.evaluate(() => {
    const set = (id, v) => {
      const e = document.getElementById(id);
      e.value = v;
      e.dispatchEvent(new Event('input', { bubbles: true }));
      e.dispatchEvent(new Event('change', { bubbles: true }));
    };
    set('age', '10'); set('ageMonths', '0'); set('sex', 'F');
    set('height', '135'); set('weight', '30');
    if (typeof window.update === 'function') window.update();
  });
  await page.evaluate(() => new Promise((r) => { requestAnimationFrame(() => { requestAnimationFrame(r); }); }));
  await page.waitForSelector(
    '#toggleAdvancedGrowth[data-vilda-advanced-growth-toggle-attached="true"]',
    { state: 'attached' },
  );
  await pokazKarte(page);
  await page.waitForSelector('#advMeasurements .measure-row');
  // Wiersze dokłada prawdziwy przycisk: dodaje parę wierszy (karta zaawansowana + karta
  // spożycia). Samo window.addAdvMeasurementRow() zostawia wiersz bez pary, a synchronizacja
  // kart usuwa go przy pierwszym wpisie — tak jest też na gałęzi bazowej, bez tego modułu.
  const wiersze = page.locator('#advMeasurements > .measure-row');
  for (let i = 0; i < pomiary.length; i++) {
    if (i > 0) await kliknij(page, '#advAddMeasurementBtn');
    await expect(wiersze).toHaveCount(i + 1);
    const w = wiersze.nth(i);
    await w.locator('.adv-age-years').fill(pomiary[i][0]);
    await w.locator('.adv-age-months').fill(pomiary[i][1]);
    await w.locator('.adv-height').fill(pomiary[i][2]);
    await w.locator('.adv-weight').fill(pomiary[i][3]);
  }
  await page.evaluate(() => window.calculateGrowthAdvanced());
  if (pomiary.length) {
    await expect(page.locator('#advHistoryCount')).toHaveText(new RegExp(`^${pomiary.length} pomiar`));
  }
}

function stan(page) {
  return page.evaluate(() => {
    const t = document.getElementById('advHistoryToggle');
    const pods = document.getElementById('advHistorySummary');
    const rows = [...document.querySelectorAll('#advMeasurements > .measure-row')];
    return {
      przelacznik: !t.hidden,
      rozwiniete: t.getAttribute('aria-expanded'),
      licznik: document.getElementById('advHistoryCount').textContent,
      akcja: document.getElementById('advHistoryAction').textContent,
      podsumowanie: pods.hidden ? null : pods.textContent,
      naglowek: !document.getElementById('advHistoryHeading').hidden,
      dolny: !document.getElementById('advHistoryCollapseBottom').hidden,
      wiersze: rows.length,
      widoczne: rows.filter((r) => getComputedStyle(r).display !== 'none').length,
    };
  });
}

// Wpis mapy: chwila przełączenia i znacznik zwinięcia (scalanie per wpis w sejfie, uwaga Codex do #479).
const ZWINIETA = { z: 1, updatedAtISO: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/) };

const mapa = (page) => page.evaluate(
  () => window.VildaPersistence.readPreferenceJSON('advHistoryCollapsed', {}),
);

async function zapisz(page, poprzedni) {
  await page.locator('#saveDataBtnSidebar').click();
  let id = null;
  await expect.poll(async () => {
    id = await page.evaluate(() => window._vildaCurrentPatientId || null);
    return Boolean(id) && id !== poprzedni;
  }, { message: 'zapis nadał identyfikator pacjenta' }).toBe(true);
  await expect.poll(
    () => page.evaluate(() => window.VildaSaveStatusIndicator.getState()),
    { message: 'wskaźnik zapisu uspokojony po zapisie' },
  ).toBe('saved');
  await pokazKarte(page);
  return id;
}

test.describe('Cofnięcie wydania — poprzednie pomiary ze zwijanym licznikiem', () => {
  test.use({ baseURL: withPreviousHomeRelease });
  test('zwinięcie chowa wiersze, a zbiór pomiarów i wyniki karty zostają te same', async ({ page }) => {
    await otworz(page);
    await pacjent(page, { nazwisko: 'Testowa', imie: 'Anna', pomiary: SZESC });

    let s = await stan(page);
    expect(s).toMatchObject({
      przelacznik: true, rozwiniete: 'true', licznik: '6 pomiarów', akcja: 'Zwiń',
      podsumowanie: null, naglowek: false, dolny: true, wiersze: 6, widoczne: 6,
    });
    const przed = await page.evaluate(() => {
      window.calculateGrowthAdvanced();
      return {
        zbior: JSON.stringify(window.collectAdvancedMeasurements()),
        wyniki: document.getElementById('advResults').innerText,
      };
    });
    expect(przed.wyniki.length, 'karta coś policzyła — inaczej porównanie jest puste').toBeGreaterThan(50);

    await kliknij(page, '#advHistoryToggle');
    s = await stan(page);
    expect(s).toMatchObject({ rozwiniete: 'false', akcja: 'Rozwiń', dolny: false, wiersze: 6, widoczne: 0 });
    expect(s.podsumowanie).toBe(`wiek 4${NBSP}l. – 9${NBSP}l. · najnowszy: 129,1${NBSP}cm · 27,0${NBSP}kg`);

    const po = await page.evaluate(() => {
      window.calculateGrowthAdvanced();
      return {
        zbior: JSON.stringify(window.collectAdvancedMeasurements()),
        wyniki: document.getElementById('advResults').innerText,
      };
    });
    expect(po.zbior, 'obliczenia czytają także zwinięte wiersze').toBe(przed.zbior);
    expect(po.wyniki, 'wynik karty bez zmian').toBe(przed.wyniki);

    await kliknij(page, '#advHistoryToggle');
    expect(await stan(page)).toMatchObject({ rozwiniete: 'true', widoczne: 6, podsumowanie: null });
  });

  test('przełączanie listy nie oznacza pacjenta jako zmienionego', async ({ page }) => {
    await otworz(page);
    await pacjent(page, { nazwisko: 'Testowa', imie: 'Anna', pomiary: SZESC.slice(0, 3) });
    await zapisz(page, null);

    for (let i = 0; i < 3; i++) await kliknij(page, '#advHistoryToggle');
    expect((await stan(page)).rozwiniete).toBe('false');
    // Wskaźnik zapisu przelicza stan z opóźnieniem 400 ms — dajemy mu wyraźnie więcej.
    await page.waitForTimeout(1200);
    expect(await page.evaluate(() => window.VildaSaveStatusIndicator.getState())).toBe('saved');
  });

  test('stan jest per pacjent, przeżywa wczytanie i F5 i jedzie w payloadzie synchronizacji', async ({ page }) => {
    test.setTimeout(150_000);
    await otworz(page);
    await pacjent(page, { nazwisko: 'Testowa', imie: 'Anna', pomiary: SZESC.slice(0, 3) });
    const anna = await zapisz(page, null);
    await kliknij(page, '#advHistoryToggle');
    expect(await mapa(page)).toEqual({ [anna]: ZWINIETA });

    const wPayloadzie = await page.evaluate(async () => {
      const pl = await window.VildaVault.exportSyncPayload();
      return (pl.userPreferences || {}).advHistoryCollapsed || null;
    });
    expect(wPayloadzie, 'stan listy jest w payloadzie synchronizacji').toBeTruthy();
    expect(JSON.parse(wPayloadzie.value)).toEqual({ [anna]: ZWINIETA });

    // Drugi pacjent zaczyna od stanu domyślnego (rozwinięta lista).
    await page.evaluate(() => window.clearAllData());
    await pacjent(page, { nazwisko: 'Próbny', imie: 'Jan', pomiary: SZESC.slice(0, 2) });
    expect((await stan(page)).rozwiniete, 'nowy pacjent — domyślnie rozwinięte').toBe('true');
    const jan = await zapisz(page, anna);
    expect(await mapa(page), 'lista Jana nie była przełączana — brak wpisu').toEqual({ [anna]: ZWINIETA });
    const wersje = () => page.evaluate(ids => Promise.all(ids.map(async id =>
      (await window.VildaVault.getPatient(id)).snapshots.map(row => row.snapshotId))), [anna, jan]);
    const zapisaneWersje = await wersje();
    expect(zapisaneWersje.map(lista => lista.length)).toEqual([1, 1]);

    // W PR1 wybór kartoteki poprzedza osobną decyzję o wizycie. Odtworzenie zapisu
    // zachowuje poprzednie pomiary; rozpoczęcie kolejnego pomiaru dopisałoby bieżące dane.
    await loadPatient(page, anna, 'restore');
    await expect.poll(async () => (await stan(page)).rozwiniete).toBe('false');
    expect(await stan(page)).toMatchObject({ licznik: '3 pomiary', widoczne: 0 });

    await loadPatient(page, jan, 'restore');
    await expect.poll(async () => (await stan(page)).rozwiniete).toBe('true');
    expect(await stan(page)).toMatchObject({ licznik: '2 pomiary', widoczne: 2 });

    await loadPatient(page, anna, 'restore');
    await expect.poll(async () => (await stan(page)).rozwiniete).toBe('false');
    await navigateAsFictionalAccount(page, HASLO, () => page.reload({ waitUntil: 'load' }));
    await page.waitForFunction(() => Boolean(window.VildaAdvHistoryCollapse));
    await expect.poll(async () => {
      const x = await stan(page);
      return `${x.licznik}|${x.rozwiniete}|${x.widoczne}`;
    }, { message: 'po F5 lista Anny nadal zwinięta' }).toBe('3 pomiary|false|0');
    expect(await page.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBe(anna);
    expect(await mapa(page)).toEqual({ [anna]: ZWINIETA });
    expect(await wersje()).toEqual(zapisaneWersje);
  });

  test('pacjent niezapisany: stan w pamięci strony, przy zapisie przechodzi pod nadany identyfikator', async ({ page }) => {
    await otworz(page);
    await pacjent(page, { nazwisko: 'Testowa', imie: 'Ewa', pomiary: SZESC.slice(0, 3) });
    await kliknij(page, '#advHistoryToggle');
    expect((await stan(page)).rozwiniete).toBe('false');
    expect(await mapa(page), 'bez identyfikatora nic nie trafia do preferencji konta').toEqual({});

    const ewa = await zapisz(page, null);
    expect(await mapa(page)).toEqual({ [ewa]: ZWINIETA });
    expect((await stan(page)).rozwiniete, 'zapis nie przestawia listy').toBe('false');
  });

  test('pomiar dopisany przy zwiniętej liście zostaje widoczny z etykietą „Nowy pomiar”', async ({ page }) => {
    await otworz(page);
    await pacjent(page, { nazwisko: 'Testowa', imie: 'Anna', pomiary: SZESC.slice(0, 3) });
    await kliknij(page, '#advHistoryToggle');
    await kliknij(page, '#advAddMeasurementBtn');

    let s = await stan(page);
    expect(s).toMatchObject({ wiersze: 4, widoczne: 1, licznik: '3 pomiary' });
    expect(s.podsumowanie).toMatch(/ · nowy pomiar poniżej$/);
    const etykieta = await page.evaluate(() => {
      const r = document.querySelector('#advMeasurements > .measure-row[data-adv-history="nowy"]');
      return r ? getComputedStyle(r, '::before').content : null;
    });
    expect(etykieta).toBe('"Nowy pomiar"');

    const nowy = page.locator('#advMeasurements > .measure-row[data-adv-history="nowy"]');
    await nowy.locator('.adv-age-years').fill('10');
    await nowy.locator('.adv-height').fill('135');
    await expect(page.locator('#advHistoryCount')).toHaveText('4 pomiary');
    expect((await stan(page)).widoczne, 'wpisywany pomiar nie znika spod ręki').toBe(1);
    expect(await page.evaluate(() => window.collectAdvancedMeasurements().length)).toBe(4);

    await kliknij(page, '#advHistoryToggle');
    await kliknij(page, '#advHistoryToggle');
    expect(await stan(page), 'kolejne zwinięcie chowa także nowy pomiar')
      .toMatchObject({ rozwiniete: 'false', widoczne: 0 });
  });

  test('pole poza zakresem w ukrytym wierszu daje znacznik „Do poprawy”', async ({ page }) => {
    await otworz(page);
    await pacjent(page, { nazwisko: 'Testowa', imie: 'Anna', pomiary: SZESC.slice(0, 3) });
    await page.evaluate(() => {
      const rows = document.querySelectorAll('#advMeasurements > .measure-row');
      rows[1].querySelector('.adv-height').value = '1138';
      // Krok pola to 0,1 — dwie cyfry po przecinku nie są błędem i nie mogą dawać znacznika.
      rows[2].querySelector('.adv-height').value = '113.85';
    });
    await kliknij(page, '#advHistoryToggle');
    await expect(page.locator('#advHistoryInvalid')).toBeVisible();
    await expect(page.locator('#advHistoryInvalidText')).toHaveText('Do poprawy: 1');

    await kliknij(page, '#advHistoryToggle');
    await expect(page.locator('#advHistoryInvalid'), 'po rozwinięciu wiersz widać, znacznik zbędny').toBeHidden();
  });

  test('dolny przycisk zwija długą listę i oddaje fokus nagłówkowi', async ({ page }) => {
    await otworz(page);
    await pacjent(page, { nazwisko: 'Testowa', imie: 'Anna', pomiary: SZESC.slice(0, 2) });
    expect((await stan(page)).dolny, 'przy dwóch pomiarach drugi przycisk jest zbędny').toBe(false);
    await kliknij(page, '#advAddMeasurementBtn');
    const rows = page.locator('#advMeasurements > .measure-row');
    await rows.nth(2).locator('.adv-age-years').fill('6');
    await rows.nth(2).locator('.adv-height').fill('113.8');
    await expect(page.locator('#advHistoryCollapseBottom')).toBeVisible();

    await kliknij(page, '#advHistoryCollapseBottom');
    expect(await stan(page)).toMatchObject({ rozwiniete: 'false', widoczne: 0, dolny: false });
    expect(await page.evaluate(() => document.activeElement && document.activeElement.id))
      .toBe('advHistoryToggle');
  });

  test('bez pomiarów zostaje dotychczasowy nagłówek, bez przełącznika', async ({ page }) => {
    await otworz(page);
    await pacjent(page, { nazwisko: 'Testowa', imie: 'Anna', pomiary: [] });
    await expect(page.locator('#advHistoryHeading')).toBeVisible();
    await expect(page.locator('#advHistoryHeading')).toHaveText('Wprowadź poprzednie pomiary');
    await expect(page.locator('#advHistoryToggle')).toBeHidden();
  });
});

test.describe('Cofnięcie wydania — poprzednie pomiary na telefonie', () => {
  test.use({ viewport: { width: 390, height: 844 }, baseURL: withPreviousHomeRelease });

  test('nagłówek mieści się w szerokości ekranu w obu stanach', async ({ page }) => {
    await otworz(page);
    await pacjent(page, { nazwisko: 'Testowa', imie: 'Anna', pomiary: SZESC });
    const miesci = () => page.evaluate(() => {
      const t = document.getElementById('advHistoryToggle');
      const r = t.getBoundingClientRect();
      return {
        wEkranie: r.left >= 0 && r.right <= document.documentElement.clientWidth,
        bezPrzewijania: t.scrollWidth <= t.clientWidth + 1,
        wysokosc: Math.round(r.height),
      };
    });
    expect(await miesci()).toMatchObject({ wEkranie: true, bezPrzewijania: true });
    await kliknij(page, '#advHistoryToggle');
    const z = await miesci();
    expect(z).toMatchObject({ wEkranie: true, bezPrzewijania: true });
    expect(z.wysokosc, 'cel dotykowy').toBeGreaterThanOrEqual(44);
  });
});

const pomiaryGabinetu = SZESC.map(([lata, miesiace, wzrost, masa]) => ({
  ageYears: Number(lata), ageMonths: Number(lata) * 12 + Number(miesiace), height: Number(wzrost), weight: Number(masa),
}));

async function wizytaZHistoria(page, measurements = pomiaryGabinetu) {
  await otworz(page);
  const name = 'Testowa Anna';
  const measuredAtISO = await page.evaluate(() => new Date().toISOString().slice(0, 10));
  return wczytajWizyteWzrostowa(page, {
    name,
    user: { lastName: 'Testowa', firstName: 'Anna', age: 10, ageMonths: 0, sex: 'F', height: 135, weight: 30, measuredAtISO },
    advanced: { name, data: { name, sex: 'F', currentAgeMonths: 120, currentHeight: 135, currentWeight: 30, measurements } },
  });
}

async function widocznePomiary(dialog) {
  return dialog.locator('[data-growth-row]').evaluateAll(rows => rows.map(row => {
    const values = Array.from(row.querySelectorAll('[data-growth-history-field]'), input => Number(input.value));
    return { ageMonths: values[0] * 12 + values[1], height: values[2], weight: values[3] };
  }).sort((a, b) => a.ageMonths - b.ageMonths));
}

const trio = ({ ageMonths, height, weight }) => ({ ageMonths, height, weight });

for (const width of [390, 1440]) {
  test(`Gabinet ${width} px: otwieranie historii zachowuje sześć pomiarów, stan zapisu i wyniki analizy`, async ({ page }) => {
    test.setTimeout(180000);
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    const id = await wizytaZHistoria(page);
    const read = () => page.evaluate(async patientId => ({
      saved: await window.VildaVault.getPatient(patientId),
      measurements: window.collectAdvancedMeasurements(),
      status: window.VildaSaveStatusIndicator.getState(),
    }), id);
    const initial = await read();
    const open = page.locator('[data-growth-open="data"]');
    const dialog = await otworzPomiaryWzrostu(page);
    const expected = pomiaryGabinetu.map(trio);
    expect(await widocznePomiary(dialog)).toEqual(expected);
    // Restoring the visit can announce the active results mode again. The
    // native source rows still belong to this open doctor's dialog.
    const sourceRows = await page.evaluateHandle(() => [...document.querySelectorAll('#advMeasurements .measure-row')]);
    await page.locator('#resultsModeToggle').evaluate(toggle => {
      toggle.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await page.evaluate(() => new Promise(done => {
      requestAnimationFrame(() => requestAnimationFrame(done));
    }));
    expect(await sourceRows.evaluate(rows => rows.length === 6 && rows.every(row => row.isConnected))).toBe(true);
    await sourceRows.dispose();
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('#vhomeGrowthHistoryCount')).toContainText('Wcześniejsze pomiary: 6');
    const geometry = await dialog.locator('#vhomeGrowthHistoryTitle').evaluate(node => {
      const rect = node.getBoundingClientRect();
      return rect.left >= 0 && rect.right <= window.innerWidth && document.documentElement.scrollWidth <= innerWidth;
    });
    expect(geometry).toBe(true);
    await dialog.getByRole('tab', { name: 'Analiza', exact: true }).click();
    const analysis = dialog.getByRole('tabpanel', { name: 'Analiza', exact: true });
    const before = await analysis.innerText();
    expect(before.length).toBeGreaterThan(50);
    await dialog.getByRole('button', { name: 'Zamknij zaawansowane obliczenia wzrostowe' }).click();
    await expect(page.locator('#vhomeGrowthExpand')).toBeFocused();
    await open.click();
    expect(await widocznePomiary(dialog)).toEqual(expected);
    await dialog.getByRole('tab', { name: 'Analiza', exact: true }).click();
    expect(await analysis.innerText()).toBe(before);
    expect(await read()).toEqual(initial);

    // A genuine edit of the source history is different: it must reach the
    // advanced table and invalidate the open editor, without saving a visit.
    const firstHeight = page.locator('#basicGrowthMeasurements .bg-height').first();
    await expect(firstHeight).toHaveValue('101.5');
    await firstHeight.evaluate(field => {
      field.value = '102.5';
      field.dispatchEvent(new Event('input', { bubbles: true }));
      field.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await expect(page.locator('#advMeasurements .adv-height').first()).toHaveValue('102.5');
    await expect(dialog).toBeHidden();
    expect(await page.evaluate(patientId => window.VildaVault.getPatient(patientId), id)).toEqual(initial.saved);
  });
}

test('Gabinet: niedozwolony wzrost pozostaje do poprawy, a po zatwierdzeniu rzeczywista wizyta przechowuje wszystkie wiersze', async ({ page }) => {
  test.setTimeout(180000);
  const id = await wizytaZHistoria(page, []);
  const dialog = await otworzPomiaryWzrostu(page);
  expect((await widocznePomiary(dialog)).filter(row => row.height)).toEqual([]);
  await dialog.getByRole('button', { name: '+ Dodaj pomiar', exact: true }).click();
  const row = dialog.locator('[data-growth-row^="new-"]').last();
  const height = row.locator('[data-growth-history-field="2"]');
  for (const [i, value] of ['9', '6', '-1', '28.5'].entries()) {
    await row.locator(`[data-growth-history-field="${i}"]`).fill(value);
  }
  const apply = dialog.getByRole('button', { name: 'Zastosuj dane', exact: true });
  await apply.click();
  await expect(dialog).toBeVisible();
  expect(await height.evaluate(el => el.validity.rangeUnderflow)).toBe(true);
  await expect(height).toBeFocused();
  await height.fill('132.2');
  await apply.click();
  await expect(dialog).toBeHidden();
  const patient = () => page.evaluate(id => window.VildaVault.getPatient(id), id);
  const before = await patient();
  await page.locator('#vhomeGabinetHeader').getByRole('button', { name: 'Zakończ wizytę', exact: true }).click();
  await expect.poll(async () => (await patient()).snapshots[0].rev, { timeout: 30000 }).toBe(before.snapshots[0].rev + 1);
  const { snapshots } = await patient();
  expect(snapshots).toHaveLength(1);
  expect(snapshots[0].snapshotId).toBe(before.snapshots[0].snapshotId);
  const measurements = snapshots[0].payload.advanced.data.measurements;
  expect(measurements.filter(row => row.ageMonths === 114).map(trio)).toEqual([{ ageMonths: 114, height: 132.2, weight: 28.5 }]);
});
