import { expect, test } from '../support/test-czas.mjs';
import { createFictionalVault, fictionalPatient } from '../support/centile-live-fixture.mjs';
import { expectPatientChipStatus, openPatientOverview, openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { encounter, finishVisit, measure, quiet } from '../support/gh-punkty-karta-r3.mjs';

// P-SPOZYCIE-MIESIAC: dwie wizyty w tym samym miesiącu wieku. „Szacowane spożycie energii” i ostrzeżenie liczą się
// z najpóźniejszego pomiaru z miesiąca, a nie z masy poprzedniej wizyty. Tabela i zapis wizyty zachowują wszystkie pomiary.
// Oczekiwane kcal/d policzono ręcznie (docs/clinical/ALGORITHMS.md, tests/unit/spozycie-dwa-pomiary-w-miesiacu.test.mjs).
// Od P-SPOZYCIE-OKRES (2026-12-30) okres ma co najmniej 3 miesiące: w 13;7 liczy się od 13;0, a ostrzeżenie sprawdza też tę parę.
// Osoby w całości fikcyjne.
test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' } });
test.setTimeout(240_000);

const NALEZNA = 'Masa < 85% należnej dla wieku/wzrostu (EBW).';
const MEDIANA = 'Łagodne niedożywienie: 75–84% median BMI.';
const SPADEK = 'Szybki spadek masy: 0,7%/tydz. lub 2,9%/mies.';
const pomiar = (ageMonths, weight, dateISO, height = 158) => ({ ageMonths, ageYears: ageMonths / 12, height, weight, ...(dateISO && { dateISO }) });

// Dziewczynka urodzona 10 maja 2013, po wizycie w wieku 13;6. wczesniej: pomiary z tego samego miesiąca sprzed tej wizyty.
function poWizycie(masa, dzien, wczesniej = []) {
  const p = fictionalPatient({ firstName: 'Joanna', age: 13, sex: 'F', height: 158, weight: masa });
  Object.assign(p.user, { ageMonths: 6, dobISO: '2013-05-10', measuredAtISO: dzien });
  Object.assign(p.advanced.data, { currentAgeMonths: 162, measurements: [pomiar(156, 46, '2026-05-20'), ...wczesniej] });
  // „Spożycie” stawia pomiar wizyty przed wcześniejszymi pomiarami z tego samego miesiąca.
  p.intake = { pal: '1.6', history: [pomiar(132, 36, null, 147), pomiar(156, 46), pomiar(162, masa), ...wczesniej.map(x => pomiar(x.ageMonths, x.weight))] };
  return p;
}

async function nowaWizyta(page, pacjent, masa) {
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    return url.hostname === '127.0.0.1' || ['data:', 'blob:'].includes(url.protocol) ? route.fallback() : route.abort();
  });
  const { frame } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true, pro: true });
  const id = await frame.evaluate(async p => (await window.VildaVault.savePatient(p, { dedup: false })).patientId, pacjent);
  await openPatientOverview(frame, id);
  await openVisitAnalysis(frame, 'new');
  await quiet(frame, id);
  await measure(frame, '158', masa);
  await quiet(frame, id);
  return { page, frame, id, visitId: (await encounter(frame, id)).visitId };
}

// Karta „Szacowane spożycie energii”: wynik ostatniego okresu i powody ostrzeżenia.
const karta = (frame, kcal, powody) => expect.poll(() => frame.evaluate(() => ({
  kcal: window.intakeEstimatedKcalPerDay ?? null,
  powody: [...document.querySelectorAll('#intakeResults #an-risk-banner li')].map(li => li.textContent),
})), { timeout: 30_000 }).toEqual({ kcal, powody });

// Narzędzie „Szacowane spożycie” liczy na własnej kopii danych. dopisz: [lata, miesiące, wzrost, masa] dodane w narzędziu.
async function narzedzie(frame, przed, dopisz = null, po = przed) {
  const wiecej = frame.locator('#vhomeOtherToolsToggle');
  if (await wiecej.getAttribute('aria-expanded') === 'false') await wiecej.click();
  await frame.locator('[data-home-tool="intake"]').click();
  const okno = frame.locator('#vhomeToolDialog'), tresc = okno.frameLocator('iframe[data-home-tool-draft]');
  const wynik = async ({ kcal, powody }) => {
    await expect(tresc.locator('.vhome-tool-intake-kpis')).toContainText(`Szacowane spożycie${kcal} kcal/d`, { timeout: 30_000 });
    await expect(tresc.locator('.vhome-tool-intake-result .intake-alert li')).toHaveText(powody);
  };
  await wynik(przed);
  if (dopisz) {
    await tresc.getByRole('button', { name: 'Dodaj pomiar', exact: true }).click();
    const wiersz = tresc.getByRole('group', { name: 'Pomiar historyczny' }).last();
    for (const [i, pole] of ['Wiek · lata', 'Wiek · miesiące', 'Wzrost · cm', 'Masa · kg'].entries()) {
      await wiersz.getByLabel(pole, { exact: true }).fill(String(dopisz[i]));
    }
    await wynik(po);
  }
  await okno.getByRole('button', { name: dopisz ? 'Zastosuj dane' : 'Anuluj', exact: true }).click();
  await expect(okno).toBeHidden({ timeout: 30_000 });
}

// Zakończenie i ponowne otwarcie wizyty: ten sam wynik, „Zapisane” i komplet pomiarów w dotychczasowej kolejności.
async function zapisIPowrot({ page, frame, id, visitId }, kcal, powody, historia) {
  await finishVisit(frame, id);
  await expectPatientChipStatus(page, 'saved');
  await karta(frame, kcal, powody);
  const intake = await frame.evaluate(async ({ id, visitId }) =>
    (await window.VildaVault.getPatientVisits(id)).find(row => row.visitId === visitId).payload.intake, { id, visitId });
  expect(intake.history.map(row => `${row.ageMonths}|${row.weight}`)).toEqual(historia);
  expect(intake.estKcalPerDay).toBe(kcal);
  await openVisitAnalysis(frame, 'restore', visitId);
  await quiet(frame, id);
  await karta(frame, kcal, powody);
  await expectPatientChipStatus(page, 'saved');
}

test.describe('druga wizyta w tym samym miesiącu wieku (13;6)', () => {
  test.use({ chwila: '2026-11-28T10:00:00Z' });

  test('46 kg, potem 38 kg: liczy się dzisiejsza masa, 1380 kcal/d i ostrzeżenie', async ({ page }) => {
    const scena = await nowaWizyta(page, poWizycie(46, '2026-11-12'), '38'), powody = [NALEZNA, MEDIANA, SPADEK];
    await karta(scena.frame, 1380, powody);
    await narzedzie(scena.frame, { kcal: 1380, powody });
    await zapisIPowrot(scena, 1380, powody, ['132|36', '156|46', '162|38', '162|46']);
  });

  test('38 kg, potem 46 kg: 2081 kcal/d bez fałszywego ostrzeżenia', async ({ page }) => {
    const scena = await nowaWizyta(page, poWizycie(38, '2026-11-12'), '46');
    await karta(scena.frame, 2081, []);
    await narzedzie(scena.frame, { kcal: 2081, powody: [] });
    await zapisIPowrot(scena, 2081, [], ['132|36', '156|46', '162|46', '162|38']);
  });
});

test.describe('następna wizyta, miesiąc później (13;7)', () => {
  test.use({ chwila: '2026-12-22T10:00:00Z' });

  test('po wizytach 46 i 38 kg waga 37,5 kg: 1407 kcal/d zamiast −436', async ({ page }) => {
    const scena = await nowaWizyta(page, poWizycie(38, '2026-11-28', [pomiar(162, 46, '2026-11-12')]), '37.5'), powody = [NALEZNA, MEDIANA, 'Szybki spadek masy: 0,6%/tydz. lub 2,6%/mies.'];
    await karta(scena.frame, 1407, powody);
    // Dawny pomiar (10;0) dopisany w narzędziu nie zmienia ostatniego okresu ani po „Zastosuj dane”.
    await narzedzie(scena.frame, { kcal: 1407, powody }, [10, 0, 141, 33]);
    await karta(scena.frame, 1407, powody);
    await zapisIPowrot(scena, 1407, powody, ['120|33', '132|36', '156|46', '162|38', '162|46', '163|37.5']);
  });

  test('do wizyty 46 kg dopisane później 44 kg bez dnia, dziś 43,5 kg: 1972 kcal/d', async ({ page }) => {
    const scena = await nowaWizyta(page, poWizycie(46, '2026-11-12'), '43.5');
    // Samo 46 kg: 2,5 kg w miesiąc to ostrzeżenie i 1662 kcal/d z korektą. Podgląd nie zna kolejności dopisanego 44 kg, więc
    // sprawdza obie masy z 13;6 i ostrzeżenie zostaje (P-SPOZYCIE-OKRES). Po „Zastosuj dane” kolejność jest znana: ubyło 0,5 kg.
    const zMiesiaca = { kcal: 1662, powody: ['Szybka utrata masy: 5,4% w 1 miesiąc.', 'Gwałtowny spadek masy: 1,2%/tydz. lub 5,4%/mies.'] };
    await narzedzie(scena.frame, zMiesiaca, [13, 6, 158, 44], zMiesiaca);
    await karta(scena.frame, 1972, []);
    await narzedzie(scena.frame, { kcal: 1972, powody: [] });
    await zapisIPowrot(scena, 1972, [], ['132|36', '156|46', '162|46', '162|44', '163|43.5']);
  });
});
