// P-OTYLOSC-SDS-POPULACJA: sekcja „Leczenie otyłości” liczy BMI-SDS na siatce pacjenta, którego Karta jest otwarta, a nie pacjenta
// wczytanego na stronie. Dwie pacjentki z tymi samymi pomiarami: jedna z kodem Q90.9 (Zemel 2015), druga bez rozpoznania.
// Reguły bez przeglądarki: tests/unit/otylosc-sds-populacja.test.mjs. Sejf efemeryczny, osoby i wpisy WYŁĄCZNIE fikcyjne.
import { expect, test } from '../support/test-czas.mjs';
import { createFictionalVault, readyForPatient, shellFrame } from '../support/centile-live-fixture.mjs';
import { openPatientOverview } from '../support/gabinet-visit-navigation.mjs';
import { CHWILA } from '../support/otylosc-sekcja.mjs';

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' }, chwila: CHWILA });
test.setTimeout(180_000);

const NOTA = 'BMI-SDS wg siatki dla zespołu Downa (Zemel 2015)';
const DS = { wpisy: ['+1,29', '+1,52'], analiza: ['+1,52', '+1,29', '−0,23'] };
const OGOLNA = { wpisy: ['+2,31', '+2,45'], analiza: ['+2,45', '+2,31', '−0,14'] };
const wpis = (id, type, dateISO, ageMonths, weight, height) => ({ id, type, dateISO, ageYears: 13, ageMonths, weight, height, bmi: +(weight / (height / 100) ** 2).toFixed(1),
  dose: '3,0 mg / dobę', drug: 'Saxenda (liraglutyd) – s.c. 1×/dobę', substance: 'Liraglutyd (agonista receptora GLP‑1)' });
function pacjentka(firstName, clinical) {
  const name = `Fikcyjna ${firstName}`;
  return { version: 1, name, user: { lastName: 'Fikcyjna', firstName, sex: 'F', age: 13, ageMonths: 5, height: 153, weight: 71, dobISO: '2013-06-17', measuredAtISO: '2026-11-24' },
    zscore: { resultsMode: true, dataSource: 'OLAF' },
    advanced: { name, data: { name, sex: 'F', currentAgeMonths: 161, currentHeight: 153, currentWeight: 71, measurements: [{ ageMonths: 144, height: 146, weight: 63 }] } },
    obesityTherapyPoints: [wpis('fikc-p-1', 'start', '2026-06-17', 0, 72, 151), wpis('fikc-p-2', 'continue', '2026-11-24', 5, 71, 153)], ...(clinical && { clinical }) };
}

/** Karta pacjentki `id`: „Wpisy”, „Analiza”, nazwa siatki DS w trzech widokach i na pasku widocznym w zakładce „Status”. */
async function sprawdzKarte(page, id, { wpisy, analiza }, nota) {
  await page.evaluate((pid) => window.VildaAuthUI.showPatientCard(pid, null, null, { activeTab: 'leczenie' }), id);
  const karta = page.locator('.vilda-auth-patient-card .vilda-ob-dz'), widok = (nazwa) => karta.locator(`.vilda-ko-seg [data-widok="${nazwa}"]`);
  const zNota = () => expect(karta.locator('.vilda-ob-siatka-ds').filter({ visible: true })).toHaveText(nota ? [NOTA] : []);
  await widok('wpisy').click();
  await expect(karta.locator('.vdo-sds')).toHaveText(wpisy);
  await zNota();
  await widok('analiza').click();
  const kafel = (nazwa) => karta.locator('.vilda-gha-tile').filter({ has: page.getByText(nazwa, { exact: true }) });
  await expect(kafel('Masa przy włączeniu')).toContainText(`bmiSDS ${analiza[0]}`);
  await expect(kafel('Masa ostatnia')).toContainText(`bmiSDS ${analiza[1]}`);
  await expect(kafel('Odpowiedź (ΔBMI-SDS)').locator('.vilda-gha-v')).toHaveText(analiza[2]);
  await zNota();
  await widok('przeglad').click();
  await zNota();
  const okno = page.locator('.vilda-auth-patient-card');
  await okno.locator('.vilda-patient-tab[data-tab="antro"]').click();
  await expect(karta).toBeHidden();
  await expect(okno.locator('.vilda-kl-pasek[data-leczenie="ob"] .vilda-kl-pasek-t')).toHaveText(new RegExp(`ΔbmiSDS ${analiza[2]}${nota ? ' \\(Zemel\\)' : ''}$`));
}

async function bezSieci(page) {
  page.on('dialog', (d) => d.accept());
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    return url.hostname === '127.0.0.1' || ['data:', 'blob:'].includes(url.protocol) ? route.fallback() : route.abort();
  });
}

test('Karta innej pacjentki niż wczytana: „Wpisy” i „Analiza” na siatce z jej rozpoznania, siatka DS nazwana w każdym widoku', async ({ page }) => {
  await bezSieci(page);
  let { frame, ids } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true },
    { a: pacjentka('Ada-Down', { growthReferenceIcd10: 'Q90.9' }), b: pacjentka('Beata-Bez') });

  /** Pacjentka `kto` (a — z zespołem Downa, b — bez) wczytana na stronie samodzielnego DocPro. */
  async function docpro(kto, populacja) {
    if (!frame) { await page.goto('/app.html'); frame = await shellFrame(page); await readyForPatient(frame); }
    await openPatientOverview(frame, ids[kto]);
    await page.goto('/docpro.html');
    frame = null;
    await page.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaAuthUI?.isBootReady());
    await expect.poll(() => page.evaluate(() => window.VildaPopulacjaPacjenta())).toBe(populacja);
  }
  const sprawdz = (kto, liczby, nota) => sprawdzKarte(page, ids[kto], liczby, nota);

  await docpro('b', 'OGOLNA');
  await sprawdz('a', DS, true);
  await sprawdz('b', OGOLNA, false);
  await docpro('a', 'DS');
  await sprawdz('b', OGOLNA, false);
  await sprawdz('a', DS, true);
});

// Zaznaczenie zespołu Downa zapisuje kartoteka, a wizyta sprzed zaznaczenia go nie ma. Klirens i plan Free czytają kartotekę, więc cała
// Karta stoi tam na siatce DS; w PRO decyduje pokazana wizyta (P-DS-ICD10).
for (const pro of [true, false]) {
  test(`zespół Downa zaznaczony tylko w kartotece, PRO=${pro}: sekcja na tej samej siatce co „Status”`, async ({ page }) => {
    await bezSieci(page);
    const { frame, ids } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true, pro },
      { a: pacjentka('Ada-Down', { growthReferenceIcd10: 'Q90.9' }), b: pacjentka('Beata-Bez') });
    await frame.evaluate(async (id) => {
      const vault = window.VildaVault, { profile } = await vault.getPatient(id);
      await vault.savePatientProfile({ patientId: id, expectedRevisionId: profile.revisionId, data: { ...profile.data, clinical: { downSyndrome: true } } });
      if ((await vault.getPatient(id)).snapshots.some((x) => x.payload.clinical)) throw new Error('wizyta ma własne rozpoznanie');
    }, ids.b);
    await page.evaluate((id) => sessionStorage.setItem('vildaCurrentPatientId', id), ids.b);
    for (const [strona, ds] of [['docpro.html', !pro], ['kalkulator-klirens.html', true]]) {
      await page.goto(`/${strona}`);
      await page.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaAuthUI?.isBootReady());
      await expect.poll(() => page.evaluate(() => window.VildaPopulacjaPacjenta())).toBe(ds ? 'DS' : 'OGOLNA');
      await sprawdzKarte(page, ids.b, ds ? DS : OGOLNA, ds);
      await expect(page.locator('.vilda-auth-patient-card .vilda-patient-stats-grid').first()).toContainText(ds ? '97. centyl' : '12. centyl');
    }
  });
}
