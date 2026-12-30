// P-KARTA-POPULACJA: cała Karta pacjenta (Status, leczenie GH, siatki, „Skopiuj podsumowanie”) liczy na siatce pacjentki, której Karta
// jest otwarta, a nie pacjentki wczytanej na stronie. Dwie pacjentki z tymi samymi pomiarami: jedna z kodem Q90.9 (Zemel 2015), druga
// bez rozpoznania. Baza pacjentów: ΔhSDS i ΔBMI-SDS z tego samego odczytu rozpoznania. Reguły bez przeglądarki:
// tests/unit/karta-populacja.test.mjs. Sejf efemeryczny, osoby i pomiary WYŁĄCZNIE fikcyjne.
import { expect, test } from '../support/test-czas.mjs';
import { createFictionalVault } from '../support/centile-live-fixture.mjs';
import { openPatientOverview } from '../support/gabinet-visit-navigation.mjs';
import { CHWILA } from '../support/otylosc-sekcja.mjs';

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' }, chwila: CHWILA });
test.setTimeout(180_000);

const NOTA = 'wg siatki dla zespołu Downa (Zemel 2015)';
const DS = { wzrost: '97. centyl', bmi: '90. centyl', cole: '134', deltaGh: '+0,38', medianaWzrost: 140.7, medianaBmi: 22.5, siatki: 'DS', schowek: 'Zemel 2015' };
const OGOLNA = { wzrost: '12. centyl', bmi: '99. centyl', cole: '159', deltaGh: '−0,12', medianaWzrost: 160.4, medianaBmi: 19, siatki: 'OLAF', schowek: null };
const lek = (id, type, dateISO, ageMonths, weight, height) => ({ id, type, dateISO, ageYears: 13, ageMonths, weight, height, bmi: +(weight / (height / 100) ** 2).toFixed(1),
  dose: '3,0 mg / dobę', drug: 'Saxenda (liraglutyd) – s.c. 1×/dobę', substance: 'Liraglutyd (agonista receptora GLP‑1)' });
const gh = (id, type, ageYears, weight, height) => ({ id, type, ageYears, ageMonths: 0, weight, height, boneAge: null, dose: 0.025, doseUnit: 'mg/kg/d', drug: 'Omnitrope 10 mg', program: 'SNP', igf1: null });
function pacjentka(firstName, clinical) {
  const name = `Fikcyjna ${firstName}`, rodzice = { motherHeight: 165, fatherHeight: 180 };
  return { version: 1, name, user: { lastName: 'Fikcyjna', firstName, sex: 'F', age: 13, ageMonths: 5, height: 153, weight: 71, dobISO: '2013-06-17', measuredAtISO: '2026-11-24' },
    zscore: { resultsMode: true, dataSource: 'OLAF' },
    advanced: { name, ...rodzice, data: { name, sex: 'F', currentAgeMonths: 161, currentHeight: 153, currentWeight: 71, ...rodzice, measurements: [{ ageMonths: 120, height: 135, weight: 50 }, { ageMonths: 144, height: 146, weight: 63 }] } },
    ghTherapyPoints: [gh('fikc-g-1', 'start', 11, 56, 140), gh('fikc-g-2', 'continue', 12, 63, 146)],
    obesityTherapyPoints: [lek('fikc-p-1', 'start', '2026-06-17', 0, 72, 151), lek('fikc-p-2', 'continue', '2026-11-24', 5, 71, 153)], ...(clinical && { clinical }) };
}
const DWIE = { a: pacjentka('Ada-Down', { growthReferenceIcd10: 'Q90.9' }), b: pacjentka('Beata-Bez') };

async function bezSieci(page) {
  page.on('dialog', (d) => d.accept());
  await page.addInitScript(() => {
    window.__schowek = [];
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t) => { window.__schowek.push(String(t)); },
      write: async (lista) => { for (const x of lista) window.__schowek.push(await (await x.getType('text/plain')).text()); } } });
  });
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    return url.hostname === '127.0.0.1' || ['data:', 'blob:'].includes(url.protocol) ? route.fallback() : route.abort();
  });
}

/** Karta pacjentki `id`: Status, MPH, leczenie GH, siatki (linia i punkt) i skopiowane podsumowanie. */
async function sprawdzKarte(page, id, oczekiwane) {
  const ds = oczekiwane === DS;
  await page.evaluate((pid) => window.VildaAuthUI.showPatientCard(pid, null, null, { activeTab: 'antro' }), id);
  const karta = page.locator('.vilda-auth-patient-card');
  const kafel = (nazwa) => karta.locator('.vilda-patient-stat').filter({ has: page.locator('.vilda-patient-stat-label', { hasText: new RegExp(`^${nazwa}`) }) }).first();
  await expect(kafel('Wzrost')).toContainText(oczekiwane.wzrost);
  await expect(kafel('BMI')).toContainText(oczekiwane.bmi);
  await expect(kafel('Wskaźnik Cole')).toContainText(oczekiwane.cole);
  await expect(kafel('Siatki centylowe')).toContainText(oczekiwane.siatki);
  if (ds) await expect(kafel('MPH')).not.toContainText('centyl'); else await expect(kafel('MPH')).toContainText('centyl');
  await page.evaluate(() => { window.__schowek.length = 0; });
  await karta.locator('.vilda-copy-summary-btn').click();
  await expect.poll(() => page.evaluate(() => window.__schowek.at(-1) || '')).toContain('153');
  const schowek = await page.evaluate(() => window.__schowek.at(-1));
  if (oczekiwane.schowek) expect(schowek).toContain(oczekiwane.schowek); else expect(schowek).not.toContain('Zemel');

  await karta.locator('.vilda-patient-tab[data-tab="leczenie"]').click();
  const odpowiedz = karta.locator('.vilda-gha-tile').filter({ has: page.getByText('Odpowiedź (ΔhSDS)', { exact: true }) });
  await expect(odpowiedz.locator('.vilda-gha-v')).toHaveText(oczekiwane.deltaGh);
  await expect(karta.locator('.vilda-gh-siatka-ds').filter({ visible: true })).toHaveText(ds ? [`hSDS ${NOTA}`] : []);

  await karta.locator('.vilda-patient-tab[data-tab="traj"]').click();
  const siatki = () => karta.evaluate((k) => Object.fromEntries([...k.querySelectorAll('.vilda-siatka-charts svg')].filter((s) => s._vildaScale)
    .map((s) => [s._vildaScale.metric, +s._vildaScale.lmsAt(161)[1].toFixed(1)])));
  await expect.poll(siatki).toMatchObject({ height: oczekiwane.medianaWzrost, bmi: oczekiwane.medianaBmi });
  // Narysowana linia 50. centyla wzrostu w wieku pomiaru leży na medianie tej samej siatki.
  const linia = await karta.evaluate((k) => {
    const s = [...k.querySelectorAll('.vilda-siatka-charts svg')].find((x) => x._vildaScale?.metric === 'height'), c = s._vildaScale, l = s.querySelector('path[data-vc="50"]'), x = c.toX(161);
    let od = 0, dokad = l.getTotalLength();
    for (let i = 0; i < 40; i++) { const m = (od + dokad) / 2; if (l.getPointAtLength(m).x < x) od = m; else dokad = m; }
    return c.valMin + (1 - (l.getPointAtLength(od).y - c.padT) / (c.H - c.padT - c.padB)) * (c.valMax - c.valMin);
  });
  expect(Math.abs(linia - oczekiwane.medianaWzrost)).toBeLessThan(1);
}

for (const [wczytana, populacja] of [['b', 'OGOLNA'], ['a', 'DS']]) {
  test(`DocPro, wczytana pacjentka z populacją ${populacja}: Karta każdej z dwóch pacjentek na jej własnej siatce`, async ({ page }) => {
    await bezSieci(page);
    const { frame, ids } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true }, DWIE);
    await openPatientOverview(frame, ids[wczytana]);
    await page.goto('/docpro.html');
    await page.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaAuthUI?.isBootReady());
    await expect.poll(() => page.evaluate(() => window.VildaPopulacjaPacjenta())).toBe(populacja);
    await sprawdzKarte(page, ids.a, DS);
    await sprawdzKarte(page, ids.b, OGOLNA);
  });
}

test('Klirens bez wczytanego pacjenta: kod Q90.9 z wizyty pacjentki Karty daje siatkę DS', async ({ page }) => {
  await bezSieci(page);
  const { ids } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true }, DWIE);
  await page.evaluate(() => sessionStorage.removeItem('vildaCurrentPatientId'));
  await page.goto('/kalkulator-klirens.html');
  await page.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaAuthUI?.isBootReady());
  await sprawdzKarte(page, ids.a, DS);
  await sprawdzKarte(page, ids.b, OGOLNA);
});

test('Gabinet: nagłówek siatek nazywa siatkę raz; dziecko z zespołem Downa przed 2. urodzinami ma BMI bez centyla, z podpisem dlaczego', async ({ page }) => {
  await bezSieci(page);
  const maly = pacjentka('Miłosz-Down', { growthReferenceIcd10: 'Q90.9' });
  Object.assign(maly.user, { sex: 'M', age: 1, ageMonths: 3, height: 74, weight: 8.6, dobISO: '2025-08-10' });
  Object.assign(maly.advanced.data, { sex: 'M', currentAgeMonths: 15, currentHeight: 74, currentWeight: 8.6, measurements: [{ ageMonths: 6, height: 63, weight: 6.4 }] });
  Object.assign(maly, { ghTherapyPoints: [], obesityTherapyPoints: [] });
  const { frame, ids } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true }, { ...DWIE, m: maly });
  const przeglad = frame.locator('#vhomePatientOverview');
  for (const [id, naglowek] of [[ids.a, 'Siatki DS (Zemel 2015)'], [ids.b, 'Siatki OLAF']]) {
    await openPatientOverview(frame, id);
    await przeglad.getByRole('tab', { name: 'Siatki centylowe', exact: true }).click();
    await expect(przeglad.locator('.vhome-b1-centile-reference')).toHaveText(naglowek);
  }
  await openPatientOverview(frame, ids.m);
  const bmi = przeglad.locator('[data-home-patient-metric="bmi"]');
  await expect(bmi).toContainText('siatka DS od 2 lat');
  await expect(bmi).toHaveAttribute('data-tone', 'neutral');
  await expect(bmi).not.toContainText(/centyl|Brak klasyfikacji/);
  await expect(przeglad.locator('[data-home-patient-metric="height"]')).toContainText('31. centyl');
});
