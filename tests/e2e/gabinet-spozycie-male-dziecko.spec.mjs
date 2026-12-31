import { expect, test } from '../support/test-czas.mjs';
import { createFictionalVault, fictionalPatient } from '../support/centile-live-fixture.mjs';
import { openPatientOverview, openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { finishVisit, measure, quiet } from '../support/gh-punkty-karta-r3.mjs';

// P-RYZYKO-MALE-DZIECI (decyzja właściciela 2026-12-23): od 1. do 6. urodzin liczy się zmierzony ubytek od najwyższej
// wcześniejszej masy. 2–<5% to neutralna informacja, od 5% czerwone ostrzeżenie. Bez −15% i bez słów o zaburzeniach
// odżywiania. Rachunek ręczny (docs/clinical/ALGORITHMS.md): 1163,0 − 0,5 × 7700 / 30,4375 = 1037 kcal/d.
// Od P-SPOZYCIE-OKRES (2026-12-30) okres jednego miesiąca nie daje kcal/d (null). Ostrzeżenia i utrzymanie zostały te same.
test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' }, chwila: '2026-12-17T10:00:00Z' });
test.setTimeout(180_000);

// Karta w Gabinecie jest schowana (jej miejsce zajmuje narzędzie), więc treść czytamy ze znaczników, a nie z innerText.
const tresc = async komunikat => (await komunikat.evaluate(el => el.innerHTML.replace(/<[^>]+>/g, ' '))).replace(/&lt;/g, '<').replace(/&nbsp;|\s+/g, ' ').trim();
const stan = frame => frame.evaluate(() => {
  const wynik = document.getElementById('intakeResults'), komunikat = wynik.querySelector('#an-risk-banner');
  const plan = window.buildDietEnergyRecommendationResult?.()?.dane?.energia;
  const styl = komunikat && getComputedStyle(komunikat), opis = komunikat?.lastElementChild;
  return {
    rozwinieta: getComputedStyle(document.getElementById('intakeCard')).display !== 'none',
    kcal: window.intakeEstimatedKcalPerDay ?? null,
    utrzymanie: plan ? Math.round(plan.utrzymanieKcal) : null,
    klasa: komunikat?.className ?? null,
    alarmKarty: ['bmi-danger', 'bmi-warning'].filter(nazwa => wynik.classList.contains(nazwa)),
    kolorJakKarta: styl ? styl.color === getComputedStyle(wynik).color : null,
    gruboscTresci: opis ? getComputedStyle(opis).fontWeight : null,
  };
});
const INFORMACJA = { rozwinieta: true, kcal: null, utrzymanie: 1159, klasa: 'intake-alert info', alarmKarty: [], kolorJakKarta: true, gruboscTresci: '400' };
const CZERWONE = { rozwinieta: true, kcal: null, utrzymanie: 1137, klasa: 'intake-alert danger', alarmKarty: ['bmi-danger'], kolorJakKarta: false };

async function narzedzie(frame, sprawdz) {
  const przelacznik = frame.locator('#vhomeOtherToolsToggle');
  if (await przelacznik.getAttribute('aria-expanded') === 'false') await przelacznik.click();
  await frame.locator('[data-home-tool="intake"]').click();
  const okno = frame.locator('#vhomeToolDialog'), szkic = okno.frameLocator('iframe[data-home-tool-draft]');
  const komunikat = szkic.locator('.vhome-tool-intake-result .intake-alert');
  await expect(komunikat).toBeVisible();
  await sprawdz(komunikat, szkic.locator('.vhome-tool-result'));
  await okno.getByRole('button', { name: /^(Anuluj|Zamknij)$/ }).first().click();
  await expect(okno).toBeHidden();
}

test('dziecko 3 l. 7 mies.: 14,5 → 14,0 kg to informacja bez −15%, a 14,5 → 13,0 kg czerwone ostrzeżenie', async ({ page }) => {
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    return url.hostname === '127.0.0.1' || ['data:', 'blob:'].includes(url.protocol) ? route.fallback() : route.abort();
  });
  // Fikcyjny Tymon, ur. 17 czerwca 2023, kartoteka bez pomiarów.
  const tymon = fictionalPatient({ firstName: 'Tymon', sex: 'M', age: 3 });
  Object.assign(tymon.user, { dobISO: '2023-06-17', ageMonths: 0, height: null, weight: null });
  Object.assign(tymon.advanced.data, { currentHeight: null, currentWeight: null, measurements: [] });
  delete tymon.user.measuredAtISO;
  const { frame, ids: { a: id } } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true, pro: true },
    { a: tymon, b: fictionalPatient({ firstName: 'Beata', sex: 'F' }) });
  const pomiar = async (wzrost, masa) => { await quiet(frame, id); await measure(frame, wzrost, masa); await quiet(frame, id); };

  await openPatientOverview(frame, id);
  await openVisitAnalysis(frame, 'new');
  await pomiar('96', '14.5');
  await finishVisit(frame, id);

  await page.clock.setSystemTime(new Date('2027-01-17T10:00:00Z'));
  await openVisitAnalysis(frame, 'new');
  await pomiar('96.5', '14');
  await expect.poll(() => stan(frame), { timeout: 30_000 }).toEqual(INFORMACJA);
  const komunikat = frame.locator('#intakeResults #an-risk-banner');
  await expect(komunikat).toHaveAttribute('role', 'status');
  const informacja = await tresc(komunikat);
  expect(informacja).toContain('Dziecko waży mniej niż wcześniej – sprawdź pomiar.');
  expect(informacja).toContain('Masa ciała: wcześniej 14,5 kg (3 l. 6 mies.), ostatnio 14,0 kg (3 l. 7 mies.): mniej o 0,5 kg (3,4%).');
  expect(informacja).not.toMatch(/zaburze|15%|×/);
  await narzedzie(frame, async (wNarzedziu, wynik) => {
    await expect(wNarzedziu).toHaveClass('intake-alert info');
    expect(await tresc(wNarzedziu)).toBe(informacja);
    await expect(wynik).toHaveAttribute('data-severity', '');
  });

  await pomiar('96.5', '13');
  await expect.poll(() => stan(frame), { timeout: 30_000 }).toMatchObject(CZERWONE);
  const ostrzezenie = await tresc(komunikat);
  expect(ostrzezenie).toContain('Znaczny spadek masy ciała u małego dziecka – wymaga oceny lekarskiej.');
  expect(ostrzezenie).toContain('ostatnio 13,0 kg (3 l. 7 mies.): mniej o 1,5 kg (10,3%).');
  expect(ostrzezenie).toContain('Najpierw wyklucz odwodnienie i cukrzycę (glikemia).');
  expect(ostrzezenie).not.toMatch(/zaburze|15%|×/);
  await narzedzie(frame, async (wNarzedziu, wynik) => {
    await expect(wNarzedziu).toHaveClass('intake-alert danger');
    expect(await tresc(wNarzedziu)).toBe(ostrzezenie);
    await expect(wynik).toHaveAttribute('data-severity', 'danger');
  });

  await finishVisit(frame, id);
  const zapisane = await frame.evaluate(async id => (await window.VildaVault.getPatientVisits(id))
    .map(({ payload: { user, intake } }) => [user.weight, intake?.estKcalPerDay ?? null]).filter(([masa]) => masa), id);
  expect(zapisane).toEqual(expect.arrayContaining([[14.5, null], [13, null]]));
});

test('gość: karta z informacją rozwija się sama, a komunikat mieści się na telefonie', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('vilda-terms-accepted-v1', JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() }));
    localStorage.setItem('analyticsConsent', 'denied');
  });
  await page.goto('/index.html', { waitUntil: 'load' });
  await page.waitForFunction(() => window.VildaAuthUI?.isBootReady?.() && typeof window.update === 'function');
  const gosc = page.getByRole('button', { name: 'Korzystaj bez logowania', exact: true });
  if (await gosc.isVisible()) await gosc.click();
  await page.waitForFunction(() => window.VildaGrowthMode?.free() && !window.VildaPersistence.isAutosaveSuppressed());
  await page.locator('#sex').selectOption('M');
  for (const [id, wartosc] of Object.entries({ age: '3', ageMonths: '7', height: '96.5', weight: '14.5' })) await page.locator(`#${id}`).fill(wartosc);

  const karta = page.locator('#intakeCard'), komunikat = page.locator('#intakeResults #an-risk-banner');
  await expect(page.locator('#toggleIntakeCard')).toBeVisible();
  await page.locator('#toggleIntakeCard').click();
  await expect(karta).toBeVisible();
  await page.locator('#intakeAddRow').click();
  const wiersz = page.locator('#intakeMeasurements .measure-row-intake').last();
  for (const [klasa, wartosc] of Object.entries({ ageY: '3', ageM: '6', ht: '96', wt: '14.5' })) await wiersz.locator(`.intake-${klasa}`).fill(wartosc);
  await wiersz.locator('.intake-wt').blur();
  await expect(komunikat).toHaveCount(0);
  await page.locator('#toggleIntakeCard').click();
  await expect(karta).toBeHidden();

  await page.locator('#weight').fill('14');
  await page.locator('#weight').blur();
  await expect(komunikat).toBeVisible({ timeout: 15_000 });
  await expect(karta).toBeVisible();
  await expect.poll(() => stan(page), { timeout: 15_000 }).toEqual(INFORMACJA);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await komunikat.evaluate(el => el.scrollWidth <= el.clientWidth && el.getBoundingClientRect().right <= innerWidth)).toBe(true);

  await page.locator('#weight').fill('13');
  await page.locator('#weight').blur();
  await expect.poll(() => stan(page), { timeout: 15_000 }).toMatchObject(CZERWONE);
  await expect(komunikat).toContainText('Znaczny spadek masy ciała u małego dziecka – wymaga oceny lekarskiej.');
});
