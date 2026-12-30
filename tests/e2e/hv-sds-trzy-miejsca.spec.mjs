import { expect, test } from '../support/test-czas.mjs';
import { fixturePreferences, readyForPatient } from '../support/centile-live-fixture.mjs';
import { withPreviousHomeRelease } from '../support/home-rollout-server.mjs';
import { openPatientOverview, openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';

// GROWTH-HV-3 — HV-SDS w trzech miejscach wskazanych przez właściciela (2026-09-09):
//   1. karta „Podsumowanie wyników" — jedno zdanie pod tempem wzrastania;
//   2. karta „Zaawansowane obliczenia wzrostowe" — kafelek obok wzrostu, masy i BMI;
//   3. Karta pacjenta, zakładka Status — kafelek rozwijalny o komplet opisu pomiaru.
//
// Ten plik istnieje z powodu konkretnej pomyłki: w SW 1.0.870 blok HV-SDS trafił do
// buildHtml(), czyli do gałęzi, której aplikacja nie renderuje. Testy jednostkowe były
// zielone, bo wołały tamtą funkcję wprost. Tutaj patrzymy wyłącznie na to, co realnie
// pojawia się na ekranie.
test.use({ serviceWorkers: 'block' });

const HASLO = 'E2e#HvTrzy!26aa';

// These physical positions and the former card entry are contractual in PR 1.
// The current Gabinet analysis of the same longitudinal record is exercised below.
const previousTest = test.extend({ baseURL: withPreviousHomeRelease });

async function otworz(page) {
  await fixturePreferences(page);
  await page.goto('/index.html', { waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.VildaVault));
  await page.evaluate(
    async (pw) => window.VildaVault.createUser(pw, { label: 'e2e', iterations: 10000, deferServerContact: true }),
    HASLO,
  );
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.VildaVault) && window.VildaVault.isUnlocked());
  await page.waitForFunction(
    () => !document.documentElement.classList.contains('vilda-auth-locked'),
  );
  await readyForPatient(page);
  await page.waitForFunction(() => Boolean(window.VildaProAccess));
  // Sprawdzamy treść wyników profesjonalnych, więc przygotowujemy ten tryb
  // jawnie, zamiast polegać na chwilowym odblokowaniu przycisku karty.
  await page.evaluate(() => {
    const tryb = document.getElementById('resultsModeToggle');
    if (tryb && !tryb.checked) {
      tryb.checked = true;
      tryb.dispatchEvent(new Event('change', { bubbles: true }));
    }
  });
}

previousTest.describe('Karta „Zaawansowane obliczenia wzrostowe”', () => {

});

previousTest.describe('Karta „Podsumowanie wyników”', () => {

});

previousTest.describe('Karta pacjenta, zakładka „Siatki centylowe”', () => {

});

previousTest.describe('Wynik przelicza się na żywo', () => {

});

previousTest.describe('Zdanie w podsumowaniu przeżywa niegotową globalną', () => {
});

previousTest.describe('Karta pacjenta — kafelek w zakładce Status', () => {
});

previousTest.describe('Ten sam pacjent — ta sama liczba w każdym miejscu', () => {
  // Zgłoszenie właściciela (SW 1.0.874): Karta pacjenta „+2,2 · 98,6 centyl" (dziś: 99), a „Podsumowanie
  // wyników" tego samego pacjenta „−2,5 (0,6 centyl)". Ujawnia się dopiero przy DWÓCH pomiarach
  // historycznych: zdanie podsumowania liczyło wtedy tempo z samej historii, bez pomiaru
  // dzisiejszego. Dlatego ten test ma dwa wiersze, a nie jeden jak pozostałe.
  //
  // Chłopiec 9 lat 8 mies., 129,5 cm; rok temu 122 cm (7,5 cm/rok); dwa lata temu 116 cm.
  // Na CI pierwsza wersja tej funkcji wywracała się na ukrytych wierszach pomiarowych:
  // pola wypełniane przez `fill` kolejkują opóźnione przeliczenia, a klik w przełącznik
  // karty jest PRZEŁĄCZNIKIEM — trafiony w złym momencie zamyka kartę zamiast ją otworzyć.
  // Dlatego: nazwisko i imię przez `fill` (bramka zapisu ich wymaga), reszta jak w
  // policzPacjentke — wartości plus synchroniczne update(), odczekanie dwóch klatek,
  // a po kliknięciu jawne sprawdzenie, że karta jest otwarta.
  async function policzChlopca(page) {
    await page.fill('#lastName', 'Probny');
    await page.fill('#firstName', 'Jedrek');
    await page.evaluate(() => {
      const set = (id, v) => {
        const e = document.getElementById(id);
        e.value = v;
        e.dispatchEvent(new Event('input', { bubbles: true }));
        e.dispatchEvent(new Event('change', { bubbles: true }));
      };
      set('age', '9'); set('ageMonths', '8'); set('sex', 'M');
      set('height', '129.5'); set('weight', '27.6');
      if (typeof window.update === 'function') window.update();
    });
    await page.evaluate(() => new Promise((r) => { requestAnimationFrame(() => { requestAnimationFrame(r); }); }));
    await page.waitForSelector(
      '#toggleAdvancedGrowth[data-vilda-advanced-growth-toggle-attached="true"]',
      { state: 'attached' },
    );
    await page.evaluate(() => {
      const t = document.getElementById('toggleAdvancedGrowth');
      const f = document.getElementById('advancedGrowthForm');
      if (f && getComputedStyle(f).display !== 'none') return; // już otwarta — nie zamykaj
      if (t) { t.disabled = false; t.click(); }
    });
    await expect(page.locator('#advancedGrowthForm'), 'karta zaawansowana się odsłoniła')
      .toBeVisible();
    await page.waitForSelector('#advMeasurements .measure-row');
    await page.evaluate(() => { window.addAdvMeasurementRow(); });
    await page.evaluate(() => {
      const rows = document.querySelectorAll('#advMeasurements .measure-row');
      const set = (w, sel, v) => {
        const e = w.querySelector(sel);
        if (e) { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }
      };
      set(rows[0], '.adv-age-years', '7'); set(rows[0], '.adv-age-months', '8');
      set(rows[0], '.adv-height', '116'); set(rows[0], '.adv-weight', '22');
      set(rows[1], '.adv-age-years', '8'); set(rows[1], '.adv-age-months', '8');
      set(rows[1], '.adv-height', '122'); set(rows[1], '.adv-weight', '25');
      window.calculateGrowthAdvanced();
    });
    // Czekamy na OBECNOŚĆ kafelka, nie na jego widoczność. Kafelek powstaje przy każdym
  // przeliczeniu karty zaawansowanej, niezależnie od tego, czy karta jest akurat rozwinięta —
  // a asercje niżej czytają jego tekst, do czego widoczność nie jest potrzebna. Domyślny
  // `waitForSelector` czeka na WIDOCZNOŚĆ i na CI wywrócił się z komunikatem
  // „113 × locator resolved to hidden <div class=\"vtap-card cs vtap-hvc\">": karta była
  // zwinięta, choć wynik był już policzony i poprawny.
  await page.waitForSelector('#advResults .vtap-hvc', { state: 'attached' });
  }

  const zdanie = (page) => page.evaluate(() => String(window.generateMetabolicSummary() || '')
    .split('\n').find((t) => /^SDS tempa/.test(t.trim())) || '');

});

previousTest.describe('Zdanie stoi także pod drugą gałęzią wiersza tempa', () => {
  // Zgłoszenie właściciela (SW 1.0.877): u pacjenta „Monarcha Jan" Karta pacjenta pokazywała
  // kafelek „SDS tempa +0,5 · 69 centyl · mediana 5,46 cm/rok", a „Podsumowanie wyników" tego
  // samego pacjenta nie miało tego zdania — także po odświeżeniu strony. Rozstrzygający ślad:
  // wiersz tempa brzmiał „Tempo wzrastania: 6,1 cm/rok (obliczono jako średnią z ostatnich
  // 1 lat)", czyli powstał w DRUGIEJ gałęzi, do której HV-SDS nie był dopięty.
  //
  // Odstęp 16 mies. wypada poza okno 9–15 mies. używane przez normę tempa dla wieku
  // (growthVelocityUsedLastYear = false), ale mieści się w oknie DONALD 6–18 mies., więc
  // silnik ma z czego policzyć. Dokładnie ten przypadek odtwarzamy tutaj.
  async function policzJana(page) {
    await page.fill('#lastName', 'Probny');
    await page.fill('#firstName', 'Jan');
    await page.evaluate(() => {
      const set = (id, v) => {
        const e = document.getElementById(id);
        e.value = v;
        e.dispatchEvent(new Event('input', { bubbles: true }));
        e.dispatchEvent(new Event('change', { bubbles: true }));
      };
      set('age', '11'); set('ageMonths', '10'); set('sex', 'M');
      set('height', '143.2'); set('weight', '33.3');
      if (typeof window.update === 'function') window.update();
    });
    await page.evaluate(() => new Promise((r) => { requestAnimationFrame(() => { requestAnimationFrame(r); }); }));
    await page.waitForSelector(
      '#toggleAdvancedGrowth[data-vilda-advanced-growth-toggle-attached="true"]',
      { state: 'attached' },
    );
    await page.evaluate(() => {
      const t = document.getElementById('toggleAdvancedGrowth');
      const f = document.getElementById('advancedGrowthForm');
      if (f && getComputedStyle(f).display !== 'none') return;
      if (t) { t.disabled = false; t.click(); }
    });
    await expect(page.locator('#advancedGrowthForm')).toBeVisible();
    await page.waitForSelector('#advMeasurements .measure-row');
    await page.evaluate(() => {
      const w = document.querySelector('#advMeasurements .measure-row');
      const set = (sel, v) => {
        const e = w.querySelector(sel);
        if (e) { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }
      };
      // 10 lat 6 mies. → odstęp do 11 lat 10 mies. wynosi 16 mies.
      set('.adv-age-years', '10'); set('.adv-age-months', '6');
      set('.adv-height', '135.05'); set('.adv-weight', '30');
      window.calculateGrowthAdvanced();
    });
    // Czekamy na OBECNOŚĆ kafelka, nie na jego widoczność. Kafelek powstaje przy każdym
  // przeliczeniu karty zaawansowanej, niezależnie od tego, czy karta jest akurat rozwinięta —
  // a asercje niżej czytają jego tekst, do czego widoczność nie jest potrzebna. Domyślny
  // `waitForSelector` czeka na WIDOCZNOŚĆ i na CI wywrócił się z komunikatem
  // „113 × locator resolved to hidden <div class=\"vtap-card cs vtap-hvc\">": karta była
  // zwinięta, choć wynik był już policzony i poprawny.
  await page.waitForSelector('#advResults .vtap-hvc', { state: 'attached' });
  }

  const linie = (page) => page.evaluate(() => String(window.generateMetabolicSummary() || '')
    .split('\n').map((t) => t.trim()).filter(Boolean));

});

const gabinetCases = [
  { label: 'dwa pomiary historyczne', firstName: 'Jacek', dobISO: '2016-10-17',
    age: 9, ageMonths: 8, height: 129.5, weight: 27.6,
    measurements: [[92, 116, 22], [104, 122, 25]], period: 12,
    velocity: '7,5', sds: '+2,2', centile: 99, median: '5,66' },
  { label: 'odstęp poza oknem oceny normy', firstName: 'Jan', dobISO: '2014-08-17',
    age: 11, ageMonths: 10, height: 143.2, weight: 33.3,
    measurements: [[126, 135.05, 30]], period: 16,
    velocity: '6,1', sds: '+0,5', centile: 68, median: '5,46' },
  { label: '283 dni i alarm poniżej 5 cm/rok', firstName: 'Adam', dobISO: '2018-06-05',
    age: 8, ageMonths: 0, height: 122.8, weight: 28,
    measurements: [[87, 119, 25, '2025-09-07']], period: 9, days: 283,
    velocity: '4,9', sds: '−1,5', centile: 6, median: '6,23' },
];

for (const fixture of gabinetCases) {
  test(`Gabinet: ${fixture.label} — ten sam SDS tempa w analizie i podsumowaniu`, async ({ page }) => {
    await otworz(page);
    const { patientId } = await page.evaluate(data => window.VildaVault.savePatient({
      name: 'Próbny ' + data.firstName, user: { firstName: data.firstName, lastName: 'Próbny', sex: 'M',
        age: data.age, ageMonths: data.ageMonths, height: data.height, weight: data.weight,
        dobISO: data.dobISO, measuredAtISO: '2026-06-17' },
      advanced: { data: { measurements: data.measurements.map(([ageMonths, height, weight, dateISO]) =>
        ({ ageMonths, ageYears: ageMonths / 12, height, weight, dateISO })) } },
    }, { dedup: false }), fixture);
    await openPatientOverview(page, patientId);
    await page.locator('#vhomeGabinetAnalysisTab').click();
    const summary = () => page.evaluate(() => String(window.generateMetabolicSummary() || '')
      .split('\n').map(line => line.trim()));
    await expect.poll(async () => (await summary()).find(line => /^SDS tempa/.test(line)) || '')
      .toContain(fixture.centile + ' centyl');
    const lines = await summary(), velocityIndex = lines.findIndex(line => /^Tempo wzrastania:/i.test(line));
    expect(velocityIndex).toBeGreaterThan(-1);
    expect(lines[velocityIndex]).toContain(fixture.velocity);
    if (fixture.period === 16) expect(lines[velocityIndex]).toContain('z 16 mies., poza oknem oceny normy');
    expect(lines[velocityIndex + 1]).toContain(fixture.sds);
    expect(lines[velocityIndex + 1]).toContain(fixture.centile + ' centyl');
    await page.locator('#vhomeGrowthExpand').click();
    const pace = page.locator('#vhomeGrowthPanel-analysis .vhome-a2-growth-tempo');
    await expect(pace).toBeVisible();
    await expect(pace).toContainText(fixture.velocity + ' cm/rok');
    await expect(pace).toContainText(fixture.sds + ' · ' + fixture.centile + ' c.');
    await expect(pace).toContainText('mediana ' + fixture.median + ' cm/rok');
    await expect(pace).toContainText('wg Duran i wsp., J Pediatr Endocrinol Metab 2025');
    if (fixture.days) {
      const pair = '07.09.2025 – 17.06.2026 · 283 dni';
      expect(lines[velocityIndex]).toContain('poniżej normy');
      expect(lines.join('\n')).toContain(pair);
      await expect(pace).toContainText(pair);
      expect(await page.evaluate(() => {
        const diet = window.energyChildGrowthOutlook({ ageYears: 8, sex: 'M', heightCm: 122.8 });
        const source = window.advancedGrowthData.tempo;
        return { days: source.gapDays, alarm: source.alarm, dietAlarm: diet.tempoAlarm,
          sameValue: source.cmPerYear === diet.tempoCmRok };
      })).toEqual({ days: fixture.days, alarm: true, dietAlarm: true, sameValue: true });
    }
  });
}

test('Gabinet: rzeczywista edycja Th V zmienia kwalifikację tempa przy tych samych pomiarach', async ({ page }) => {
  await otworz(page);
  const { patientId } = await page.evaluate(() => window.VildaVault.savePatient({
    name: 'Próbna Maria', user: { firstName: 'Maria', lastName: 'Próbna', sex: 'F',
      age: 10, ageMonths: 0, height: 135, weight: 30, dobISO: '2016-06-17', measuredAtISO: '2026-06-17' },
    advanced: { data: { measurements: [{ ageYears: 9, ageMonths: 108, height: 128, weight: 27 }] } },
  }, { dedup: false }));
  await openPatientOverview(page, patientId);
  await openVisitAnalysis(page, 'restore');
  const openGrowth = page.locator('#vhomeGrowthExpand');
  await openGrowth.click();
  const growth = page.locator('#vhomeGrowthDialog');
  const pace = growth.locator('.vhome-a2-growth-tempo');
  await expect(pace).toContainText('7,0 cm/rok');
  await expect(pace).toContainText('w normie');
  await growth.getByRole('button', { name: 'Anuluj', exact: true }).click();
  await page.locator('#tannerToggleBtn').click();
  const puberty = page.locator('#vhomePubertyDialog');
  await puberty.locator('[data-puberty-select-axis="Th"]').selectOption('5');
  await puberty.getByRole('button', { name: 'Zastosuj dane pokwitaniowe', exact: true }).click();
  await expect(puberty).toBeHidden();
  await expect(page.locator('#vhomePubertyShortcutStatus')).toHaveText('Th5');
  await openGrowth.click();
  await expect(pace).toContainText('7,0 cm/rok');
  await expect(pace).toContainText('Th V');
  await expect(pace).toContainText('nie potwierdza zakończenia');
  await expect(pace).not.toContainText('w normie');
});

test('Gabinet: wywiad pokwitaniowy zmienia podgrupę Kelly i interpretację KOWD przy stałym tempie', async ({ page }) => {
  await otworz(page);
  expect(await page.evaluate(() => window.VildaProAccess.hasAccess())).toBe(true);
  const { patientId } = await page.evaluate(() => window.VildaVault.savePatient({
    name: 'Próbna Agata', user: { firstName: 'Agata', lastName: 'Próbna', sex: 'F',
      age: 12, ageMonths: 0, height: 151, weight: 41, dobISO: '2014-06-17', measuredAtISO: '2026-06-17' },
  }, { dedup: false }));
  await openPatientOverview(page, patientId);
  await openVisitAnalysis(page, 'restore');
  const growth = page.locator('#vhomeGrowthDialog');
  const pace = growth.locator('.vhome-a2-growth-tempo');
  const summary = () => page.evaluate(() => String(window.generateMetabolicSummary() || '')
    .split('\n').map(line => line.trim()).find(line => line.startsWith('SDS tempa:')) || '');
  await expect(page.locator('#height')).toHaveValue('151');
  expect(await summary(), 'jeden pomiar nie wyznacza SDS tempa').toBe('');
  await page.locator('[data-growth-open="data"]').click();
  await growth.getByRole('button', { name: '+ Dodaj pomiar', exact: true }).click();
  const row = growth.locator('[data-growth-row^="new-"]').last();
  for (const [index, value] of ['11', '0', '144', '37'].entries()) {
    await row.locator(`[data-growth-history-field="${index}"]`).fill(value);
  }
  await growth.getByRole('button', { name: 'Zastosuj dane', exact: true }).click();
  await expect(growth).toBeHidden();
  await page.locator('[data-growth-open="analysis"]').click();
  await expect(pace).toContainText('7,0 cm/rok');
  await expect.poll(summary).toMatch(/centyl/);
  const fullSummary = await summary();
  expect(fullSummary).not.toMatch(/wg czasu pokwitania|KOWD/i);
  const duringRestore = await page.evaluate(() => {
    const data = window.advancedGrowthData;
    try {
      // W trakcie wczytywania tempo bywa gotowe wcześniej niż wiek i historia w obiekcie wyników.
      window.advancedGrowthData = { growthVelocity: data.growthVelocity, growthVelocityUsedLastYear: true,
        growthVelocityGapM: data.growthVelocityGapM, sex: data.sex };
      return window.generateMetabolicSummary().split('\n').map(line => line.trim()).find(line => line.startsWith('SDS tempa:'));
    } finally {
      window.advancedGrowthData = data;
    }
  });
  expect(duringRestore, 'formularz zawiera już oba pomiary i daje ten sam wynik').toBe(fullSummary);
  await growth.getByRole('tab', { name: 'Prognozy', exact: true }).click();
  const history = growth.locator('[data-growth-forecast-editor]');
  await history.getByText('Dojrzewanie i wywiad', { exact: true }).click();
  await history.locator('[data-growth-field="pubertyOnsetAge"]').fill('11.5');
  await history.locator('[data-growth-field="pubertyCdgp"]').selectOption('tak');
  await growth.getByRole('button', { name: 'Zastosuj dane', exact: true }).click();
  await expect(growth).toBeHidden();
  await expect.poll(summary).toMatch(/wg czasu pokwitania.*dzieci dojrzewające później.*KOWD — tempo .* dzieci z rozpoznanym KOWD/);
  await page.locator('[data-growth-open="analysis"]').click();
  await expect(pace).toContainText('7,0 cm/rok');
  await expect(pace).toContainText(/Wg czasu pokwitania:.*Kelly, dzieci dojrzewające później/);
});
