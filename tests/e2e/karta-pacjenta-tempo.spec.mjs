import { expect, test } from '../support/test-czas.mjs';
import { fixturePreferences, readyForPatient } from '../support/centile-live-fixture.mjs';
import { openPatientOverview } from '../support/gabinet-visit-navigation.mjs';
import { startAnonymousMeasurement } from '../support/gabinet-patient-fixture.mjs';

// P-TEMPO etap 3 — Karta pacjenta i Historia mówią o tempie tym samym modelem, co karta
// wzrostowa. Audyt 2026-09-15: kafelek „Prędkość wzrastania" pokazywał liczbę zamrożoną
// przy zapisie bez odstępu, kafelek „SDS tempa" liczył z osi czasu sejfu (inny zestaw
// punktów), a Historia miała własny silnik (> kwartał wstecz) i heurystykę „spadek o 20%".
// Tu patrzymy wyłącznie na to, co realnie trafia na ekran Karty.
test.use({ serviceWorkers: 'block' });

const HASLO = 'E2e#KartaTempo!26aa';

async function otworz(page) {
  await fixturePreferences(page);
  await page.goto('/index.html', { waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.VildaVault));
  await page.evaluate(async (pw) => window.VildaVault.createUser(pw, { label: 'e2e', iterations: 10000 }), HASLO);
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.VildaVault) && window.VildaVault.isUnlocked());
  await page.waitForFunction(() => !document.documentElement.classList.contains('vilda-auth-locked'));
  await page.waitForFunction(() => Boolean(window.VildaTempoWzrastania) && Boolean(window.VildaAuthUI));
  await page.waitForFunction(() => Boolean(window.VildaProAccess));
  // Dane karty powstają z obliczeń w trybie profesjonalnym. Samo usunięcie
  // disabled nie włączało trybu, a kontrola dostępu ponownie chowała formularz.
  await page.evaluate(() => {
    window.VildaProAccess.hasAccess = () => true;
    document.dispatchEvent(new CustomEvent('vildaProAccessChanged', { detail: { plan: 'pro' } }));
    const tryb = document.getElementById('resultsModeToggle');
    if (!tryb.checked) {
      tryb.checked = true;
      tryb.dispatchEvent(new Event('change', { bubbles: true }));
    }
  });
  await expect(page.locator('#resultsModeToggle')).toBeChecked();
  await readyForPatient(page);
  await startAnonymousMeasurement(page);
}

/* Dziewczynka 9 lat, `wzrost` cm; jeden wiersz historii: 8 lat, 128 cm. Zapis przez
 * przycisk aplikacji, żeby rekord powstał dokładnie tak, jak u lekarza. */
async function policzIZapisz(page, wzrost) {
  await page.fill('#lastName', 'Probna');
  await page.fill('#firstName', 'Ola');
  await page.evaluate((h) => {
    const set = (id, v) => {
      const e = document.getElementById(id);
      e.value = v;
      e.dispatchEvent(new Event('input', { bubbles: true }));
      e.dispatchEvent(new Event('change', { bubbles: true }));
    };
    set('age', '9'); set('ageMonths', '0'); set('sex', 'F');
    set('height', String(h)); set('weight', '30');
    if (typeof window.update === 'function') window.update();
  }, wzrost);
  await page.locator('[data-growth-open="data"]').click();
  const dialog = page.getByRole('dialog', { name: 'Zaawansowane obliczenia wzrostowe' });
  const row = dialog.locator('[data-growth-row]').first();
  for (const [index, value] of ['8', '0', '128', '27'].entries()) {
    await row.locator(`[data-growth-history-field="${index}"]`).fill(value);
  }
  await dialog.getByRole('button', { name: 'Zastosuj dane' }).click();
  await expect(dialog).toBeHidden();
  await page.waitForFunction(() => Number(window.advancedGrowthData?.growthVelocityGapM) === 12);
  await page.locator('#vhomeGabinetAnalysis').getByRole('button', { name: 'Zapisz pacjenta', exact: true }).click();
  let id = null;
  await expect.poll(async () => {
    id = await page.evaluate(async () => {
      const lista = await window.VildaVault.listPatients();
      return Array.isArray(lista) && lista.length === 1 && lista[0] ? lista[0].patientId : null;
    });
    return typeof id === 'string' && id.length > 0;
  }, { message: 'sejf ma dokładnie jednego zapisanego pacjenta' }).toBe(true);
  return id;
}

async function otworzKarte(page, id) {
  await openPatientOverview(page, id);
  await expect(page.locator('.vhome-native-patient-card')).toHaveAttribute('data-home-patient-id', id);
  await expect(page.locator('.vhv-tile')).toBeVisible();
}

// Kafelki widocznej zakładki, każdy rozłożony na części. Od P-STATUS-KAFLE-ROWNE (decyzja
// właściciela 2026-11-23) kafelek tempa ma w dużej czcionce samą wartość, a odstęp i flagę
// w osobnych wierszach pod nią — dlatego wartość i podpisy sprawdzamy osobno. `podpisy` to
// wszystko, co stoi w kafelku poza etykietą i wartością, w kolejności dokumentu (kafelek
// układa wiersze w kolumnie, więc to także kolejność na ekranie).
const kafelki = (page) => page.evaluate(() => {
  const pane = [...document.querySelectorAll('.vilda-patient-tab-content')]
    .find((x) => !x.classList.contains('vilda-patient-tab-content--hidden'));
  const tekst = (e) => ((e && e.textContent) || '').replace(/\s+/g, ' ').trim();
  return [...pane.querySelectorAll('.vilda-patient-stat')].map((t) => {
    const etykieta = t.querySelector(':scope > .vilda-patient-stat-label');
    const wartosc = t.querySelector(':scope > .vilda-patient-stat-value');
    return {
      tekst: tekst(t),
      etykieta: tekst(etykieta),
      wartosc: tekst(wartosc),
      podpisy: [...t.children].filter((d) => d !== etykieta && d !== wartosc).map(tekst),
    };
  });
});

async function historia(page) {
  await page.locator('.vhome-b1-nav [data-tab="timeline"]').click();
  const pane = page.locator('.vilda-patient-tab-content[data-tab="timeline"]');
  await expect(pane).toBeVisible();
  await expect(pane).toContainText('cm/rok');
  return (await pane.innerText()).replace(/\s+/g, ' ');
}

test.describe('Karta pacjenta — tempo z jednego modelu', () => {
  test('w normie: kafelek z odstępem, SDS na tym samym odstępie, wiersz Historii bez „Prędkości", bez obserwacji', async ({ page }) => {
    test.setTimeout(300_000);
    await otworz(page);
    // 135 cm; rok wcześniej 128 cm → 7,0 cm/rok z 12 mies., norma 5–10 lat ≥5 cm/rok.
    const id = await policzIZapisz(page, 135);
    await otworzKarte(page, id);

    const k = await kafelki(page);
    const tempo = k.find((t) => t.etykieta === 'Tempo wzrastania');
    expect(tempo, 'kafelek nazywa się „Tempo wzrastania", nie „Prędkość"').toBeTruthy();
    expect(tempo.wartosc, 'w dużej czcionce sama wartość').toBe('7,0 cm/rok');
    expect(tempo.podpisy, 'odstęp oraz potwierdzona podstawa pomiarów').toEqual(['z 12 mies. · wg wieku']);
    expect(tempo.tekst).not.toMatch(/⚠/);
    expect(k.some((t) => /Prędkość wzrastania/.test(t.tekst))).toBe(false);

    await page.locator('.vhv-tile').click();
    const panel = page.locator('.vhv-panel');
    await expect(panel).toBeVisible();
    await expect(panel, 'SDS liczony z tego samego odstępu, co kafelek obok').toContainText('Odstęp pomiarów: 12 mies.');
    await expect(panel).toContainText('Tempo: 7,0 cm/rok');

    const h = await historia(page);
    expect(h).toContain('Tempo 7,0 cm/rok (z 12 mies.)');
    expect(h).not.toMatch(/Prędkość/);
    expect(h, 'tempo w normie — bez automatycznego ostrzeżenia').not.toMatch(/Spowolnienie wzrastania|Zatrzymanie wzrastania/);
  });

  test('poniżej normy: kafelek z flagą, a Historia ze „Spowolnieniem" w brzmieniu karty', async ({ page }) => {
    test.setTimeout(300_000);
    await otworz(page);
    // 132 cm; rok wcześniej 128 cm → 4,0 cm/rok z 12 mies., poniżej normy ≥5 cm/rok.
    const id = await policzIZapisz(page, 132);
    await otworzKarte(page, id);

    const k = await kafelki(page);
    const tempo = k.find((t) => t.etykieta === 'Tempo wzrastania');
    expect(tempo, 'kafelek „Tempo wzrastania" jest w Statusie').toBeTruthy();
    expect(tempo.wartosc, 'w dużej czcionce sama wartość').toBe('4,0 cm/rok');
    expect(tempo.podpisy, 'odstęp w podpisie, bez nawiasów; flaga pod nim')
      .toEqual(['z 12 mies. · wg wieku', '⚠ tempo poniżej normy']);

    const h = await historia(page);
    expect(h).toContain('Tempo 4,0 cm/rok (z 12 mies.)');
    expect(h).toContain('Spowolnienie wzrastania');
    expect(h, 'werdykt karty słowo w słowo, nie procenty spadku').toContain('Tempo wzrastania 4,0 cm/rok (z 12 mies.) — poniżej normy dla wieku (norma ≥5 cm/rok)');
    expect(h).not.toMatch(/Prędkość spadła o/);
  });
});

test('Status i Historia odtwarzają tempo z dni pomiarów, nawet gdy zapisany model się zdezaktualizował', async ({page}) => {
  test.setTimeout(180_000);
  await otworz(page);
  const id = await page.evaluate(async () => {
    const patientId = crypto.randomUUID();
    const name = 'Anna Próbna';
    await window.VildaVault.savePatient({
      version:1,name,
      user:{firstName:'Anna',lastName:'Próbna',sex:'F',dobISO:'2014-08-07',age:11,ageMonths:4,
        height:149,weight:40,measuredAtISO:'2025-12-18'},
      visit:window.VildaVisitContext.create({patientId,clinicalDateISO:'2025-12-21'}),
      zscore:{resultsMode:true,dataSource:'OLAF'},
      advanced:{name,data:{name,sex:'F',currentAgeMonths:136,currentHeight:149,currentWeight:40,
        measurements:[{uid:'m-first',ageMonths:127,height:141,weight:36,dateISO:'2025-03-16'}],
        tempo:window.VildaTempoWzrastania.ocenWartosc(1,12,136,'F'),growthVelocity:1,
      }},
    }, {patientId,dedup:false});
    return patientId;
  });
  await otworzKarte(page,id);
  const tile = (await kafelki(page)).find(t => t.etykieta === 'Tempo wzrastania');
  expect(tile.wartosc).toBe('10,5 cm/rok');
  expect(tile.podpisy).toEqual(['z 9 mies. · 277 dni']);
  await expect(page.locator('.vilda-patient-stat').filter({ hasText: 'Tempo wzrastania' })).toHaveAttribute('title','16.03.2025 – 18.12.2025 · 277 dni');
  await page.locator('.vhv-tile').click();
  await expect(page.locator('.vhv-panel')).toContainText('Tempo: 10,5 cm/rok');
  await expect(page.locator('.vhv-panel')).toContainText('16.03.2025 – 18.12.2025 · 277 dni');
  const text = await historia(page);
  expect(text).toContain('Tempo 10,5 cm/rok');
  expect(text).toContain('16.03.2025 – 18.12.2025 · 277 dni');
  expect(text).not.toContain('Spowolnienie wzrastania');

  await page.locator('.vhome-b1-nav [data-tab="traj"]').click();
  await page.getByRole('button', {name:'Porównaj pomiary',exact:true}).click({timeout:10_000});
  const charts = page.locator('.vilda-siatka-charts svg.vilda-patient-chart');
  const index = await charts.evaluateAll(items => items.findIndex(svg => svg._vildaScale.metric === 'height'));
  expect(index).toBeGreaterThanOrEqual(0);
  const height = charts.nth(index);
  for (const value of [141,149]) {
    const position = await height.evaluate((svg,num) => {
      const scale = svg._vildaScale, point = scale.pts.find(p => p.val === num);
      const screen = new DOMPoint(point.x,scale.toY(point.val)).matrixTransform(svg.getScreenCTM());
      const rect = svg.getBoundingClientRect();
      return {x:screen.x-rect.left,y:screen.y-rect.top};
    },value);
    await height.click({position});
  }
  const panel = page.locator('.vilda-cmp-panel');
  await expect(panel).toContainText('16.03.2025 – 18.12.2025 · 277 dni');
  await expect(panel).toContainText('10,5 cm/rok');
});
