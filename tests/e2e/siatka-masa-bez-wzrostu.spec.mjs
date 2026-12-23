// P-SIATKA-MASA-BEZ-WZROSTU (zgłoszenie właściciela 2026-12-08): w Karcie pacjenta, zakładka „Siatki centylowe”,
// masa z wizyty bez wzrostu (np. masa przysłana przez rodziców i wpisana w nowej wizycie) trafiała na siatce wagi
// w wiek POPRZEDNIEJ wizyty — dwa punkty masy w jednym wieku. Lista wizyt Karty ma tylko pomiary ze wzrostem, a wiek
// bieżącego pomiaru brano z niej. Teraz bieżący pomiar bez wzrostu stoi w wieku swojego zapisu.
//   MB-1 Gabinet: nowa wizyta → Leczenie → „+ Kontynuacja” (Wegovy) → masa w formularzu wizyty (bez wzrostu) →
//        „Zakończ wizytę” → siatka wagi: masa w wieku tej wizyty, jeden punkt na wiek; wzrost i BMI bez zmian;
//        to samo w zakresie „6 mies.”.
//   MB-2 Karta bez dziennika leczenia: ostatni zapis z samą masą — punkt w wieku zapisu, nie poprzedniej wizyty.
//   MB-3 kontrola: ostatni zapis ze wzrostem — jak dotąd (bieżący pomiar raz, w wieku wizyty).
// P-SIATKI-SAMA-MASA (prośba właściciela 2026-12-08): starsza wizyta z samą masą (nie ostatnia) też jest na siatce wagi
// Karty i w analizie trajektorii; wzrost i BMI nie mają w niej punktu.
//   MB-4 wizyta z samą masą między wizytami ze wzrostem — punkt na siatce wagi i pomiar w analizie trajektorii.
//   MB-5 dymek w tej wizycie: zmierzona masa, wzrost z linii z „~” (jak przy rombie od pacjenta); „Porównaj 2 pomiary”:
//        wzrost i BMI „brak pomiaru w tym punkcie” (bez różnic liczonych z linii).
// P-DYMEK-Z-WYKRESU (decyzja właściciela 2026-12-08): w MB-5 wzrost i BMI odczytane z linii mają dopisek „z wykresu”,
// także BMI „≥97c” bez „~”; zmierzona masa i wizyta ze wzrostem — bez dopisku.
// Dane pacjentów wyłącznie FIKCYJNE; sejf zakładany na potrzeby testu.
import { expect, test } from '../support/test-czas.mjs';
import { openPatientOverview, openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { createFictionalVault } from '../support/centile-live-fixture.mjs';
import { czekajNaPlanKonta } from '../support/sesja-czekanie.mjs';

const HEADER = '#vhomeGabinetHeader';
const NATIVE = '.vhome-native-patient-card';

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' }, chwila: '2026-12-08T10:00:00Z' });

// Fikcyjna dziewczynka ur. 20.08.2013: wizyty 12 l. 9 mies. (153), 13 l. 0 mies. (156, Włączenie Wegovy)
// i 13 l. 1 mies. (157, ostatni zapis ze wzrostem); dziś (08.12.2026) ma 13 l. 3 mies. (159).
const DOB = '2013-08-20';
const WEG = { drug: 'Wegovy (semaglutyd) – s.c. 1×/tydz.', substance: 'Semaglutyd (agonista receptora GLP‑1)' };
const HISTORIA = [{ ageMonths: 153, height: 158, weight: 83.5 }, { ageMonths: 156, height: 160, weight: 84.5 }];
const PACJENTKA = {
  version: 1, name: 'Fikcyjna Waga',
  user: { lastName: 'Fikcyjna', firstName: 'Waga', sex: 'F', age: 13, ageMonths: 1, height: 160.5, weight: 84, dobISO: DOB, measuredAtISO: '2026-10-01' },
  advanced: { data: { measurements: HISTORIA } },
  zscore: { resultsMode: true, dataSource: 'OLAF' },
};
const Z_WEGOVY = { ...PACJENTKA, obesityTherapyPoints: [{ id: 'mb-start', type: 'start', dateISO: '2026-09-01', ageYears: 13, ageMonths: 0, weight: 84.5, height: 160, ...WEG, dose: '0,25 mg' }] };
const WAGA_DOTAD = [[153, 83.5], [156, 84.5], [157, 84]];
const WZROST_DOTAD = [[153, 158], [156, 160], [157, 160.5]];
const BMI_DOTAD = [[153, 33.4], [156, 33], [157, 32.6]];

/** Punkty siatek Karty: [wiek w mies. (0,01), wartość] z _vildaScale — to samo, co czyta dymek i porównanie. */
const punkty = (frame) => frame.evaluate(() => Object.fromEntries([...document.querySelectorAll('.vilda-siatka-charts svg')]
  .filter((s) => s._vildaScale).map((s) => {
    const c = s._vildaScale;
    const wiek = (x) => c.ageStart + (x - c.padL) / (c.W - c.padL - c.padR) * (c.ageEnd - c.ageStart);
    return [c.metric, c.pts.map((p) => [+wiek(p.x).toFixed(2), +p.val.toFixed(1)])];
  })));

/** Pełne (ostatnie z gabinetu) kółko siatki wagi: [wiek, masa]. */
const pelneKolko = (frame) => frame.evaluate(() => {
  const s = [...document.querySelectorAll('.vilda-siatka-charts svg')].find((x) => x._vildaScale?.metric === 'weight');
  const c = s._vildaScale, k = s.querySelector('circle[r="5"]');
  const x = Number(k.getAttribute('cx')), y = Number(k.getAttribute('cy'));
  const wiek = c.ageStart + (x - c.padL) / (c.W - c.padL - c.padR) * (c.ageEnd - c.ageStart);
  const masa = c.valMin + (1 - (y - c.padT) / (c.H - c.padT - c.padB)) * (c.valMax - c.valMin);
  return [Math.round(wiek), Math.round(masa)];
});

test.describe('Masa bez wzrostu na siatkach Karty pacjenta stoi w wieku swojego pomiaru', () => {
  test('MB-1: Gabinet — nowa wizyta z samą masą i „+ Kontynuacja” Wegovy', async ({ page }) => {
    test.setTimeout(240_000);
    await page.route('**/*', (route) => {
      const url = new URL(route.request().url());
      return url.hostname === '127.0.0.1' || ['data:', 'blob:'].includes(url.protocol) ? route.continue() : route.abort();
    });
    const { frame } = await createFictionalVault(page, { shell: false, waitForAccountReadyBeforeReload: true });
    const id = await frame.evaluate(async (value) => (await window.VildaVault.savePatient(value, { dedup: false })).patientId, Z_WEGOVY);
    await openPatientOverview(frame, id);
    await openVisitAnalysis(frame, 'new');

    // „+ Kontynuacja” w Karcie otwartej wizyty: masa przysłana przez rodziców (dziennik leczenia, poza wizytą).
    await frame.locator(HEADER).getByRole('tab', { name: 'Przegląd', exact: true }).click();
    await expect(frame.locator(NATIVE)).toBeVisible();
    await frame.locator(`${NATIVE} .vhome-b1-nav [data-tab="treatment"]`).click();
    const karta = frame.locator('.vilda-ko-karta');
    await karta.getByRole('button', { name: 'Kontynuacja' }).click();
    const okno = frame.getByRole('dialog', { name: /Nowy wpis leczenia/ });
    await okno.locator('#vdoDate').fill('2026-12-07');
    await okno.locator('#vdoW').fill('79');
    await okno.getByRole('button', { name: 'Zapisz wpis' }).click();
    await expect(okno).toBeHidden();

    // Ta sama masa w formularzu wizyty, bez wzrostu — dopiero wtedy wizytę da się zakończyć.
    await frame.locator(HEADER).getByRole('tab', { name: 'Analiza', exact: true }).click();
    await frame.locator('#weight').fill('79');
    await frame.locator('#weight').dispatchEvent('change');
    await frame.locator('#weight').blur();
    await frame.locator(HEADER).getByRole('button', { name: 'Zakończ wizytę', exact: true }).click();
    await frame.waitForFunction((patientId) => {
      const state = window.VildaHomeEncounter.state(patientId);
      return state.mode === 'browse' && !state.busy;
    }, id);
    const zapis = await frame.evaluate(async (pid) => (await window.VildaVault.getPatient(pid)).snapshots[0].payload.user, id);
    expect(zapis).toMatchObject({ age: 13, ageMonths: 3, weight: 79, height: null });

    await frame.locator(HEADER).getByRole('tab', { name: 'Przegląd', exact: true }).click();
    await frame.locator(`${NATIVE} .vhome-b1-nav [data-tab="traj"]`).click();
    await expect(frame.locator('.vilda-siatka-charts svg.vilda-patient-chart').first()).toBeVisible();
    const p = await punkty(frame);
    expect(p.weight, 'masa 79 kg w wieku tej wizyty (159), nie poprzedniej (157)').toEqual([...WAGA_DOTAD, [159, 79]]);
    expect(p.height).toEqual(WZROST_DOTAD);
    expect(p.bmi).toEqual(BMI_DOTAD);
    expect(await pelneKolko(frame), 'pełne kółko — ostatni pomiar z gabinetu').toEqual([159, 79]);

    // Zakres „6 mies.” (jak na zrzucie zgłoszenia) rysuje siatki od nowa — z tym samym wiekiem.
    await frame.locator('.vilda-siatka-range-btn', { hasText: '6 mies.' }).click();
    await expect.poll(async () => (await punkty(frame)).weight.filter(([wiek]) => wiek >= 153)).toEqual([...WAGA_DOTAD, [159, 79]]);
    expect(await pelneKolko(frame)).toEqual([159, 79]);
  });

  async function karta(page) {
    await page.addInitScript(() => {
      try {
        window.localStorage.setItem('vilda-terms-accepted-v1', JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() }));
      } catch (_) { /* brak storage — pomiń */ }
    });
    await page.goto('/index.html', { waitUntil: 'load' });
    await page.waitForFunction(() => Boolean(window.VildaVault));
    await page.evaluate(async () => window.VildaVault.createUser('E2e#MasaBezWzrostu!26', { label: 'e2e', iterations: 10000 }));
    await page.reload({ waitUntil: 'load' });
    await page.waitForFunction(() => Boolean(window.VildaVault) && window.VildaVault.isUnlocked());
    await page.waitForFunction(() => !document.documentElement.classList.contains('vilda-auth-locked'));
    await czekajNaPlanKonta(page);
    await page.waitForFunction(() => Boolean(window.VildaAuthUI));
  }

  /** Dwa zapisy jednej pacjentki: wizyta 157 ze wzrostem, potem wizyta 159 z `biezacy` (historia z wizytą 157). */
  async function dwieWizyty(page, biezacy) {
    return page.evaluate(async ({ pierwsza, biezacy: user }) => {
      const { patientId } = await window.VildaVault.savePatient(pierwsza, { dedup: false });
      const historia = [...pierwsza.advanced.data.measurements, { ageMonths: 157, height: 160.5, weight: 84 }];
      await window.VildaVault.savePatient({ ...pierwsza, user: { ...pierwsza.user, ...user }, advanced: { data: { measurements: historia } } },
        { patientId, dedup: false });
      return patientId;
    }, { pierwsza: PACJENTKA, biezacy });
  }

  async function siatki(page, pid) {
    await page.evaluate((id) => window.VildaAuthUI.showPatientCard(id), pid);
    await page.locator('.vilda-patient-tab[data-tab="traj"]').click();
    await expect(page.locator('.vilda-siatka-charts svg.vilda-patient-chart').first()).toBeVisible();
  }

  test('MB-2: Karta bez dziennika — ostatni zapis z samą masą stoi w wieku zapisu', async ({ page }) => {
    test.setTimeout(120_000);
    await karta(page);
    const pid = await dwieWizyty(page, { age: 13, ageMonths: 3, height: null, weight: 79, measuredAtISO: '2026-12-08' });
    await siatki(page, pid);
    const p = await punkty(page);
    expect(p.weight).toEqual([...WAGA_DOTAD, [159, 79]]);
    expect(p.height).toEqual(WZROST_DOTAD);
    expect(p.bmi).toEqual(BMI_DOTAD);
    expect(await pelneKolko(page)).toEqual([159, 79]);
  });

  test('MB-3: kontrola — ostatni zapis ze wzrostem jak dotąd', async ({ page }) => {
    test.setTimeout(120_000);
    await karta(page);
    const pid = await dwieWizyty(page, { age: 13, ageMonths: 3, height: 161, weight: 79, measuredAtISO: '2026-12-08' });
    await siatki(page, pid);
    const p = await punkty(page);
    expect(p.weight).toEqual([...WAGA_DOTAD, [159, 79]]);
    expect(p.height).toEqual([...WZROST_DOTAD, [159, 161]]);
    expect(p.bmi).toEqual([...BMI_DOTAD, [159, 30.5]]);
    expect(await pelneKolko(page)).toEqual([159, 79]);
  });

  // Trzy zapisy: wizyta 157 ze wzrostem, wizyta 158 z samą masą (81 kg), dziś (159) 161 cm / 79 kg. Historia zapisu
  // zawiera wiersz bez wzrostu — tak, jak zapisuje go formularz wizyty.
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

  /** Środek punktu nr `k` siatki `metryka` w pikselach okna, gdy siatka przestała się przewijać. */
  async function srodek(page, metryka, k) {
    await page.evaluate((m) => [...document.querySelectorAll('.vilda-siatka-charts svg')]
      .find((x) => x._vildaScale?.metric === m).scrollIntoView({ block: 'center' }), metryka);
    let poprzednia = null, stoi = 0;
    await expect.poll(async () => {
      const teraz = await page.evaluate(({ m, n }) => {
        const s = [...document.querySelectorAll('.vilda-siatka-charts svg')].find((x) => x._vildaScale?.metric === m);
        const c = s._vildaScale, p = c.pts[n], q = s.createSVGPoint();
        q.x = p.x; q.y = c.toY(p.val);
        const e = q.matrixTransform(s.getScreenCTM());
        return { x: e.x, y: e.y, h: innerHeight };
      }, { m: metryka, n: k });
      const rowno = poprzednia && Math.abs(teraz.y - poprzednia.y) < 0.5 && Math.abs(teraz.x - poprzednia.x) < 0.5 && teraz.y > 0 && teraz.y < teraz.h;
      stoi = rowno ? stoi + 1 : 0;
      poprzednia = teraz;
      return stoi >= 3;
    }, { intervals: [100] }).toBe(true);
    return poprzednia;
  }

  test('MB-4: starsza wizyta z samą masą — na siatce wagi i w analizie trajektorii', async ({ page }) => {
    test.setTimeout(120_000);
    await karta(page);
    const pid = await wizytaZSamaMasaPomiedzy(page);
    const os = await page.evaluate(async (id) => (await window.VildaVault.listPatientTimelineEvents(id))
      .filter((e) => e.type === 'measurement').map((e) => [e.ageMonths, e.height, e.weight]), pid);
    expect(os, 'sejf ma wizytę z samą masą na osi czasu').toContainEqual([158, null, 81]);
    await siatki(page, pid);
    const p = await punkty(page);
    expect(p.weight, 'masa 81 kg z wizyty 158 na siatce wagi').toEqual([...WAGA_DOTAD, [158, 81], [159, 79]]);
    expect(p.height, 'wzrost bez punktu w 158').toEqual([...WZROST_DOTAD, [159, 161]]);
    expect(p.bmi, 'BMI bez punktu w 158').toEqual([...BMI_DOTAD, [159, 30.5]]);
    expect(await pelneKolko(page)).toEqual([159, 79]);
    // Analiza trajektorii liczy 5 pomiarów (dotąd 4 — bez wizyty 158).
    await expect(page.locator('.vtap .vtap-meta')).toContainText('5 pomiarów');
  });

  test('MB-5: dymek i „Porównaj 2 pomiary” w wizycie z samą masą', async ({ page }) => {
    test.setTimeout(120_000);
    await karta(page);
    const pid = await wizytaZSamaMasaPomiedzy(page);
    await siatki(page, pid);

    const pt = await srodek(page, 'weight', 3);
    await page.mouse.move(pt.x - 20, pt.y, { steps: 4 });
    await page.mouse.move(pt.x, pt.y, { steps: 4 });
    const dymek = page.locator('.vilda-siatka-tip');
    // Masa zmierzona w tej wizycie; wzrost jak przy rombie od pacjenta — wartość z linii między wizytami
    // (160,5 → 161 cm), centyl z „~” jak każda pozycja między pomiarami, i dopisek „z wykresu” (P-DYMEK-Z-WYKRESU).
    await expect(dymek).toContainText('81,0 kg');
    const wiersz = (nazwa) => dymek.locator('.vilda-tip-r').filter({ hasText: nazwa }).locator('span').nth(1);
    await expect(wiersz('Wzrost')).toHaveText('161 cm ~57c z wykresu');
    // BMI z linii ma centyl ≥97 — bez „~”; tylko dopisek mówi, że to nie pomiar.
    await expect(wiersz('BMI')).toHaveText(/^\d+,\d \S+ ≥97c z wykresu$/);
    await expect(wiersz('Waga')).toHaveText(/^81,0 kg (≥97c|\d+c)$/);
    await expect(dymek.locator('.vilda-tip-zw')).toHaveCount(2);
    // Kontrola: w wizycie ze wzrostem (157) wzrost zmierzony — centyl bez „~”, bez dopisku.
    const wizyta = await srodek(page, 'weight', 2);
    await page.mouse.move(wizyta.x, wizyta.y, { steps: 4 });
    await expect(dymek).toContainText('84,0 kg');
    await expect(wiersz('Wzrost')).toHaveText(/^161 cm \d+c$/);
    await expect(dymek.locator('.vilda-tip-zw')).toHaveCount(0);

    await page.getByRole('button', { name: /Porównaj 2 pomiary/ }).click();
    const a = await srodek(page, 'weight', 2);
    await page.mouse.click(a.x, a.y);
    const b = await srodek(page, 'weight', 3);
    await page.mouse.click(b.x, b.y);
    const panel = page.locator('.vilda-cmp-panel');
    await expect(panel).toContainText('Porównanie pomiarów');
    await expect(panel).toContainText('81,0');
    const karty = panel.locator('.vilda-cmp-kpi');
    await expect(karty.filter({ hasText: 'Wzrost' })).toContainText('— brak pomiaru w tym punkcie');
    await expect(karty.filter({ hasText: 'BMI' })).toContainText('— brak pomiaru w tym punkcie');
    await expect(karty.filter({ hasText: 'Waga' })).not.toContainText('brak pomiaru');
  });
});
