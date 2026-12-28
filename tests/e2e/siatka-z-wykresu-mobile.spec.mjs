// P-DYMEK-Z-WYKRESU (decyzja właściciela 2026-12-08), telefon: na ekranie dotykowym wartości siatek Karty stoją
// w pasku nad siatkami (`.vilda-siatka-vbar`), nie w dymku. W punkcie pomiaru, w którym danej metryki nie
// zmierzono (tu: wizyta z samą masą), wzrost i BMI są odczytane z linii między pomiarami — pasek dopisuje
// „z wykresu”, jak dymek na komputerze. W wizycie ze wzrostem dopisku nie ma.
//   ZW-1 Karta (index.html), zakładka „Siatki centylowe”: dotknięcie wizyty z samą masą → „z wykresu” przy wzroście
//        i BMI (BMI „≥97c” bez „~”); dotknięcie wizyty ze wzrostem → bez dopisku.
//   ZW-2 przeciągnięcie palcem przez wizytę z samą masą: dopisek łamie pasek na dwie linie, ale póki odczyt trwa,
//        pasek nie maleje — siatki pod nim nie skaczą.
// Dane pacjentów wyłącznie FIKCYJNE; sejf zakładany na potrzeby testu.
import { expect, test } from '../support/test-czas.mjs';
import { czekajNaPlanKonta } from '../support/sesja-czekanie.mjs';

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' }, chwila: '2026-12-08T10:00:00Z' });

// Fikcyjna dziewczynka ur. 20.08.2013 (jak MB-5 w siatka-masa-bez-wzrostu.spec.mjs): wizyty 153, 156, 157 mies.
// ze wzrostem, 158 mies. sama masa 81,0 kg, dziś (159 mies.) 161 cm / 79,0 kg.
const PACJENTKA = {
  version: 1, name: 'Fikcyjna Waga',
  user: { lastName: 'Fikcyjna', firstName: 'Waga', sex: 'F', age: 13, ageMonths: 1, height: 160.5, weight: 84, dobISO: '2013-08-20', measuredAtISO: '2026-10-01' },
  advanced: { data: { measurements: [{ ageMonths: 153, height: 158, weight: 83.5 }, { ageMonths: 156, height: 160, weight: 84.5 }] } },
  zscore: { resultsMode: true, dataSource: 'OLAF' },
};

async function wizytaZSamaMasaPomiedzy(page) {
  return page.evaluate(async (pierwsza) => {
    const { patientId } = await window.VildaVault.savePatient(pierwsza, { dedup: false });
    const do157 = [...pierwsza.advanced.data.measurements, { ageMonths: 157, height: 160.5, weight: 84 }];
    await window.VildaVault.savePatient({ ...pierwsza,
      user: { ...pierwsza.user, age: 13, ageMonths: 2, height: null, weight: 81, measuredAtISO: '2026-11-05' },
      advanced: { data: { measurements: do157 } } }, { patientId, dedup: false });
    await window.VildaVault.savePatient({ ...pierwsza,
      user: { ...pierwsza.user, age: 13, ageMonths: 3, height: 161, weight: 79, measuredAtISO: '2026-12-08' },
      advanced: { data: { measurements: [...do157, { ageMonths: 158, height: null, weight: 81 }] } } }, { patientId, dedup: false });
    return patientId;
  }, PACJENTKA);
}

/** Środek punktu nr `k` siatki wagi w pikselach okna, gdy siatka przestała się przewijać. */
async function srodekWagi(page, k) {
  // Karta na telefonie przewija się w `.vilda-auth-root` (position: fixed), nie w oknie.
  await page.evaluate(() => {
    const s = [...document.querySelectorAll('.vilda-siatka-charts svg')].find((x) => x._vildaScale?.metric === 'weight');
    const root = s.closest('.vilda-auth-root'), r = s.getBoundingClientRect();
    root.scrollTop += r.top + r.height / 2 - innerHeight / 2;
  });
  let poprzednia = null, stoi = 0;
  await expect.poll(async () => {
    const teraz = await page.evaluate((n) => {
      const s = [...document.querySelectorAll('.vilda-siatka-charts svg')].find((x) => x._vildaScale?.metric === 'weight');
      const c = s._vildaScale, p = c.pts[n], q = s.createSVGPoint();
      q.x = p.x; q.y = c.toY(p.val);
      const e = q.matrixTransform(s.getScreenCTM());
      return { x: e.x, y: e.y, h: innerHeight };
    }, k);
    const rowno = poprzednia && Math.abs(teraz.y - poprzednia.y) < 0.5 && Math.abs(teraz.x - poprzednia.x) < 0.5 && teraz.y > 0 && teraz.y < teraz.h;
    stoi = rowno ? stoi + 1 : 0;
    poprzednia = teraz;
    return stoi >= 3;
  }, { intervals: [100] }).toBe(true);
  return poprzednia;
}

async function kartaZSiatkami(page) {
  await page.addInitScript(() => {
    try {
      window.localStorage.setItem('vilda-terms-accepted-v1', JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() }));
    } catch (_) { /* brak storage — pomiń */ }
  });
  await page.goto('/index.html', { waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.VildaVault));
  await page.evaluate(async () => window.VildaVault.createUser('E2e#ZWykresu!26', { label: 'e2e', iterations: 10000 }));
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.VildaVault) && window.VildaVault.isUnlocked());
  await page.waitForFunction(() => !document.documentElement.classList.contains('vilda-auth-locked'));
  await czekajNaPlanKonta(page);
  await page.waitForFunction(() => Boolean(window.VildaAuthUI));
  const pid = await wizytaZSamaMasaPomiedzy(page);
  await page.evaluate((id) => window.VildaAuthUI.showPatientCard(id), pid);
  await page.locator('.vilda-patient-tab[data-tab="traj"]').click();
  await expect(page.locator('.vilda-siatka-charts svg.vilda-patient-chart').first()).toBeVisible();
}

test('ZW-1: telefon — pasek wartości dopisuje „z wykresu” w wizycie z samą masą', async ({ page }) => {
  test.setTimeout(120_000);
  await kartaZSiatkami(page);
  const pasek = page.locator('.vilda-siatka-vbar');
  await expect(pasek).toBeVisible();
  const sama = await srodekWagi(page, 3);
  await page.touchscreen.tap(sama.x, sama.y);
  await expect(pasek).toHaveClass(/\bact\b/);
  await expect(pasek).toContainText('81,0 kg');
  await expect(pasek).toContainText(/161 cm ~57c z wykresu/);
  await expect(pasek).toContainText(/≥97c z wykresu/);
  await expect(pasek.locator('.vb-z')).toHaveCount(2);
  // Kontrola: wizyta ze wzrostem (157) — wartości zmierzone, bez dopisku. Wizyty 157 i 158 dzieli na siatce kilka
  // pikseli, a dotknięcie przy przypiętej linii ją zdejmuje — najpierw zdejmij odczyt 158.
  await page.touchscreen.tap(sama.x, sama.y);
  await expect(pasek).not.toHaveClass(/\bact\b/);
  const wizyta = await srodekWagi(page, 2);
  await page.touchscreen.tap(wizyta.x, wizyta.y);
  await expect(pasek).toContainText('84,0 kg');
  await expect(pasek.locator('.vb-z')).toHaveCount(0);
});

test('ZW-2: telefon — przeciągnięcie przez wizytę z samą masą nie zmniejsza paska w trakcie odczytu', async ({ page }) => {
  test.setTimeout(120_000);
  await kartaZSiatkami(page);
  const pasek = page.locator('.vilda-siatka-vbar');
  await expect(pasek).toBeVisible();
  const spoczynek = (await pasek.boundingBox()).height;
  const od = await srodekWagi(page, 2);
  const doPkt = await srodekWagi(page, 4);
  const odczyt = () => page.evaluate(() => {
    const b = document.querySelector('.vilda-siatka-vbar');
    const s = [...document.querySelectorAll('.vilda-siatka-charts svg')].find((x) => x._vildaScale?.metric === 'weight');
    return { act: b.classList.contains('act'), h: b.getBoundingClientRect().height, z: b.querySelectorAll('.vb-z').length,
      tekst: b.textContent, siatka: s.getBoundingClientRect().top };
  });
  const cdp = await page.context().newCDPSession(page);
  const x0 = od.x - 30, x1 = doPkt.x + 12, y = od.y, kroki = 24, wyniki = [];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y }] });
  for (let i = 1; i <= kroki; i += 1) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0 + (x1 - x0) * i / kroki, y }] });
    await page.evaluate(() => new Promise((r) => { requestAnimationFrame(() => requestAnimationFrame(r)); }));
    wyniki.push(await odczyt());
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
  const aktywne = wyniki.filter((w) => w.act);
  const zDopiskiem = aktywne.findIndex((w) => w.z === 2);
  expect(zDopiskiem, 'palec przeszedł przez wizytę z samą masą (dopisek przy wzroście i BMI)').toBeGreaterThanOrEqual(0);
  const max = aktywne[zDopiskiem].h;
  expect(max, 'dopisek łamie pasek na dwie linie').toBeGreaterThan(spoczynek + 4);
  const potem = aktywne.slice(zDopiskiem);
  expect(potem.some((w) => w.z === 0 && /79,0 kg/.test(w.tekst)), 'dalej wizyta 159 bez dopisku').toBe(true);
  for (const w of potem) {
    expect(w.h, 'pasek nie maleje w trakcie odczytu').toBeGreaterThanOrEqual(max - 0.5);
    expect(Math.abs(w.siatka - potem[0].siatka), 'siatka wagi nie skacze').toBeLessThan(0.5);
  }
});
