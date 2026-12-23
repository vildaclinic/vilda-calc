import { test as currentTest } from '@playwright/test';
import { expect, test } from '../support/test-czas.mjs';
import { withPreviousHomeRelease } from '../support/home-rollout-server.mjs';
import { createFictionalAccount, fictionalPatient, loadPatient } from '../support/centile-live-fixture.mjs';
import { openPatientOverview, openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { patientRecord } from '../support/visit-identity-fixture.mjs';
import { registerFictionalPlan } from '../support/fictional-pro-fixture.mjs';

const previousFormTest = test.extend({ baseURL: withPreviousHomeRelease });

// P-CEL-WLASNY-ZAPIS (decyzja właściciela 2026-09-30): „Cel własny” (P-DIETA-CEL-WLASNY rata C/C′) zapisuje się
// w rekordzie pacjenta (plan.customGoalKg). Wraca przy „Wczytaj → Odtwórz zapis” i po F5; „Wczytaj → Nowy pomiar”
// zaczyna wizytę BEZ celu. Dotąd cel żył tylko w polu formularza (#customGoalKg) i w autozapisie karty:
//  1. pacjentka zapisana z celem własnym i wczytana w nowej karcie wracała BEZ celu;
//  2. po „Wyczyść wszystkie pola” i wczytaniu innej pacjentki (bez celu) cel poprzedniej zostawał w polu i napędzał
//     panel oraz plan NOWEJ pacjentki („Cel własny: −3,0 kg”).
// Precedens rozwiązania: P-PAL-ZAPIS (#470) — wybór lekarza w sekcji plan rekordu.
//
// Test zakłada WŁASNE, fikcyjne konto sejfu w efemerycznym profilu przeglądarki. Dane wyłącznie FIKCYJNE:
// „Testowa Celina” F 35 lat, 164 cm, 66 kg (BMI 24,5), cel własny 62 kg (BMI 23,1);
// „Fikcyjna Beata” F 40 lat, 164 cm, 65 kg (BMI 24,2), bez celu.
test.use({ serviceWorkers: 'block' });

const HASLO = 'E2e#CelWlasnyZapis!26a';

async function przygotujKarte(page) {
  page.on('dialog', (d) => d.accept());
  await page.addInitScript(() => {
    try {
      window.localStorage.setItem('vilda-terms-accepted-v1', JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() }));
      // Baner zgody na analitykę leży na dole ekranu i przechwytuje kliknięcia.
      window.localStorage.setItem('analyticsConsent', 'denied');
    } catch (_) { /* brak storage — pomiń */ }
  });
}

async function gotowa(page) {
  await page.waitForFunction(() => Boolean(window.VildaVault) && window.VildaVault.isUnlocked());
  await page.waitForFunction(() => !document.documentElement.classList.contains('vilda-auth-locked'));
  await page.waitForFunction(() => Boolean(window.VildaProAccess && window.VildaAuthUI) && typeof window.update === 'function'
    && typeof window.applyLoadedData === 'function' && typeof window.clearAllData === 'function');
  // Pole celu jest w trybie profesjonalnym (PRO). Dostęp podmieniamy jak w innych testach (wymaga
  // podpisanego tokenu), tryb profesjonalny włączamy tak, jak robi to użytkownik.
  await page.evaluate(() => {
    window.VildaProAccess.hasAccess = () => true;
    document.dispatchEvent(new CustomEvent('vildaProAccessChanged', { detail: { plan: 'pro' } }));
    const tryb = document.getElementById('resultsModeToggle');
    if (tryb && !tryb.checked) { tryb.checked = true; tryb.dispatchEvent(new Event('change', { bubbles: true })); }
  });
}

async function otworzZKontem(page) {
  await przygotujKarte(page);
  await page.goto('/index.html', { waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.VildaVault));
  await page.evaluate(async (pw) => window.VildaVault.createUser(pw, { label: 'e2e', iterations: 10000 }), HASLO);
  await page.reload({ waitUntil: 'load' });
  await gotowa(page);
}

/**
 * DocPro z F5 w trakcie pracy: fikcyjny plan PRO od rejestracji i w każdym nowym dokumencie po odblokowaniu
 * sejfu (jak wejdzZPro w tests/support/otylosc-monitor-siatka.mjs). Szkic formularza zapisany w PRO nie wraca
 * w dokumencie, który startuje jako Free, a podmiana dostępu w gotowa() przychodzi już po odtworzeniu
 * (P-PRO-HISTORY, #1362).
 */
async function planProOdRejestracji(page) {
  await registerFictionalPlan(page.context());
  await page.addInitScript(() => {
    const activate = () => {
      if (!window.VildaVault?.isUnlocked() || !window.VildaProAccess || !window.useFictionalPlan) return;
      window.useFictionalPlan(window.VildaProAccess);
      window.VildaProAccess.setPlan('pro', '2099-12-31T23:59:59.000Z');
    };
    document.addEventListener('DOMContentLoaded', activate, { once: true });
    document.addEventListener('vilda:session-changed', activate);
    document.addEventListener('vilda:auth-boot-settled', activate, { once: true });
  });
}

async function kontoProDocPro(page) {
  await planProOdRejestracji(page);
  await przygotujKarte(page);
  await page.goto('/docpro.html', { waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.VildaVault && window.VildaProAccess));
  await page.evaluate(async (pw) => {
    await window.VildaVault.createUser(pw, { label: 'e2e', iterations: 10000 });
    const access = window.useFictionalPlan(window.VildaProAccess);
    access.setPlan('pro', '2099-12-31T23:59:59.000Z');
    if (!access.hasAccess()) throw new Error('Brak fikcyjnego planu PRO po rejestracji');
  }, HASLO);
  await page.reload({ waitUntil: 'load' });
  await gotowa(page);
}

/** Nowa karta przeglądarki (świeży stan karty), sejf otwarty tym samym fikcyjnym hasłem. */
async function nowaKarta(context) {
  const page = await context.newPage();
  await przygotujKarte(page);
  await page.goto('/index.html', { waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.VildaVault));
  await page.evaluate(async (pw) => {
    const u = await window.VildaVault.listUsers();
    await window.VildaVault.unlockUser(u[0].userId, pw);
  }, HASLO);
  await page.reload({ waitUntil: 'load' });
  await gotowa(page);
  return page;
}

async function wpiszPacjentke(page, { nazwisko, imie, wiek, masa }) {
  await page.fill('#lastName', nazwisko);
  await page.fill('#firstName', imie);
  await page.evaluate(({ w, m }) => {
    const set = (id, v) => {
      const e = document.getElementById(id);
      e.value = v;
      e.dispatchEvent(new Event('input', { bubbles: true }));
      e.dispatchEvent(new Event('change', { bubbles: true }));
    };
    set('age', w); set('ageMonths', '0'); set('sex', 'F'); set('height', '164'); set('weight', m);
    window.update();
  }, { w: wiek, m: masa });
}

/** Cel własny wpisany tak jak lekarz: segment „Cel własny” i pole „Masa docelowa” w karcie „Droga do normy BMI”. */
async function ustawCel(page, kg) {
  await expect(page.locator('#customGoalWrap')).toBeVisible();
  await page.locator('#customGoalWrap [data-cel-wlasny-choice="custom"]').click();
  await page.locator('#customGoalKg').fill(kg);
  await page.locator('#customGoalKg').dispatchEvent('change');
}

async function zapisz(page, ile) {
  await page.locator('#saveDataBtnSidebar').click();
  await expect.poll(() => page.evaluate(async () => (await window.VildaVault.listPatients()).length),
    { message: `sejf ma ${ile} pacjentów` }).toBe(ile);
  return page.evaluate(async () => (await window.VildaVault.listPatients()).map((p) => ({ id: p.patientId, nazwisko: p.header && p.header.lastName })));
}

/** Wczytanie jak u lekarza: Karta pacjenta → „Wczytaj tego pacjenta” → „Odtwórz zapis”. */
async function wczytajIOdtworz(page, pid, masa) {
  await page.evaluate((id) => window.VildaAuthUI.showPatientCard(id, (rekord) => {
    if (rekord) window.applyLoadedData(rekord);
  }, null), pid);
  await expect.poll(() => page.evaluate(() => window.VildaSaveStatusIndicator.getCurrentDecision().ready)).toBe(true);
  await page.getByRole('button', { name: 'Wczytaj tego pacjenta' }).click();
  await expect(page.locator('#vildaLoadChoiceModal')).toBeVisible();
  await page.locator('#vildaLcmRestore').click();
  await expect(page.locator('#vildaLoadChoiceModal')).toHaveCount(0);
  await expect(page.locator('#weight'), 'odtworzenie przywraca ostatni pomiar').toHaveValue(masa, { timeout: 15000 });
  await expect(page.locator('#customGoalWrap'), 'pasmo BMI 23,0–24,9: karta celu widoczna').toBeVisible();
}

/** Wczytanie z „Nowy pomiar”: tożsamość i historia pacjenta, nowa wizyta bez pomiaru i bez celu. */
async function wczytajNowyPomiar(page, pid) {
  await page.evaluate((id) => window.VildaAuthUI.showPatientCard(id, (rekord) => {
    if (rekord) window.applyLoadedData(rekord);
  }, null), pid);
  await expect.poll(() => page.evaluate(() => window.VildaSaveStatusIndicator.getCurrentDecision().ready)).toBe(true);
  await page.getByRole('button', { name: 'Wczytaj tego pacjenta' }).click();
  await expect(page.locator('#vildaLoadChoiceModal')).toBeVisible();
  await page.locator('#vildaLcmNew').click();
  await expect(page.locator('#vildaLoadChoiceModal')).toHaveCount(0);
  await expect(page.locator('#lastName')).not.toHaveValue('', { timeout: 15000 });
}

const tekst = (loc) => loc.evaluate((el) => String(el.textContent || '').replace(/[\u00A0\u202F]/g, ' ').replace(/\s+/g, ' ').trim());

test.describe('Cel własny w rekordzie pacjenta', () => {
  previousFormTest('pierwsze wyniki nie przesuwają przycisku celu między naciśnięciem a puszczeniem myszy', async ({ page }) => {
    await otworzZKontem(page);
    await wpiszPacjentke(page, { nazwisko: 'Testowa', imie: 'Celina', wiek: '35', masa: '66' });
    const wybor = page.locator('#customGoalWrap [data-cel-wlasny-choice="custom"]');
    await expect(wybor).toBeVisible();
    await wybor.evaluate((przycisk) => {
      window.__customGoalPressGeometry = [];
      for (const typ of ['pointerdown', 'pointerup']) document.addEventListener(typ, (zdarzenie) => {
        window.__customGoalPressGeometry.push({
          typ, trafiony: przycisk.contains(zdarzenie.target), y: przycisk.getBoundingClientRect().top,
        });
      }, { capture: true, once: true });
    });
    // Zwykłe przytrzymanie myszy, nie oczekiwanie na gotowość: wynik poniżej
    // formularza musi pozostać na miejscu także podczas pojawiania się podsumowania.
    await wybor.click({ delay: 80 });
    const nacisniecie = await page.evaluate(() => window.__customGoalPressGeometry);
    expect(nacisniecie.map(({ typ, trafiony }) => ({ typ, trafiony }))).toEqual([
      { typ: 'pointerdown', trafiony: true }, { typ: 'pointerup', trafiony: true },
    ]);
    expect(Math.abs(nacisniecie[1].y - nacisniecie[0].y)).toBeLessThanOrEqual(1);
    await expect(wybor).toHaveAttribute('aria-pressed', 'true');
    await page.locator('#customGoalKg').fill('62');
    await page.locator('#customGoalKg').dispatchEvent('change');
    await expect(page.locator('#bmiJourneyMount')).toContainText('Cel własny: −4,0 kg');
  });

  previousFormTest('pacjentka zapisana z celem własnym wraca z nim po wczytaniu w nowej karcie', async ({ page, context }) => {
    test.setTimeout(180_000);
    await otworzZKontem(page);
    await wpiszPacjentke(page, { nazwisko: 'Testowa', imie: 'Celina', wiek: '35', masa: '66' });
    await ustawCel(page, '62');
    await expect(page.locator('#bmiJourneyMount'), 'przed zapisem: panel drogi do celu własnego').toContainText('Cel własny: −4,0 kg');
    const [celina] = await zapisz(page, 1);

    const druga = await nowaKarta(context);
    await wczytajIOdtworz(druga, celina.id, '66');
    // Przed poprawką: karta „Droga do normy BMI” mówi tylko, że BMI „zbliża się do jej górnej granicy”, pole celu jest
    // puste, a zalecenia (i raport pacjenta) wracają do utrzymania masy — cel wyznaczony przez lekarza przepadł.
    await expect(druga.locator('#toNormCard'), 'panel drogi do celu własnego po wczytaniu').toContainText('Cel własny: −4,0 kg');
    await expect(druga.locator('#bmiJourneyMount')).toContainText('Start: 66,0 kg → Cel: 62,0 kg');
    await expect(druga.locator('#customGoalKg'), 'masa docelowa wraca z rekordu').toHaveValue('62');
    await expect.poll(() => tekst(druga.locator('#customGoalHint'))).toMatch(/^Cel własny: 62,0 kg \(BMI 23,1\)/u);
    // Zalecenia dietetyczne (to samo źródło co raport PDF pacjenta): strategia celu własnego, nie utrzymanie.
    await druga.locator('#dietRecommendationsBtn').click();
    await druga.locator('#generateEnergyDietBtn').click();
    await expect(druga.locator('#dietEnergyResult'), 'zalecenia z celem własnym').toContainText('Przyjęty cel własny to ok. 62,0 kg (BMI 23,1)');

    // F5 w tej karcie (odtworzenie sesji) nie gubi celu.
    await druga.reload({ waitUntil: 'load' });
    await gotowa(druga);
    await expect(druga.locator('#weight'), 'F5 odtwarza pomiar').toHaveValue('66', { timeout: 15000 });
    await expect(druga.locator('#toNormCard'), 'po F5 panel celu własnego zostaje').toContainText('Cel własny: −4,0 kg');
    await expect(druga.locator('#customGoalKg')).toHaveValue('62');
    await druga.close();
  });

  previousFormTest('„Wyczyść wszystkie pola” → wczytanie innej pacjentki: cel poprzedniej nie przechodzi na nową', async ({ page }) => {
    test.setTimeout(180_000);
    await otworzZKontem(page);
    // Beata — zapisana BEZ celu własnego.
    await wpiszPacjentke(page, { nazwisko: 'Fikcyjna', imie: 'Beata', wiek: '40', masa: '65' });
    await expect(page.locator('#customGoalWrap')).toBeVisible();
    await expect(page.locator('#customGoalKg')).toHaveValue('');
    const [beata] = await zapisz(page, 1);

    // Celina — z celem własnym 62 kg.
    await page.locator('#clearAllDataBtn').evaluate((b) => b.click());
    await wpiszPacjentke(page, { nazwisko: 'Testowa', imie: 'Celina', wiek: '35', masa: '66' });
    await ustawCel(page, '62');
    await expect(page.locator('#bmiJourneyMount')).toContainText('Cel własny: −4,0 kg');
    await zapisz(page, 2);

    // Lekarz czyści formularz i otwiera Beatę. „Wyczyść” czyści też pole celu.
    await page.locator('#clearAllDataBtn').evaluate((b) => b.click());
    await expect(page.locator('#weight')).toHaveValue('');
    await expect(page.locator('#customGoalKg'), '„Wyczyść” czyści cel własny').toHaveValue('');
    expect(await page.evaluate(() => window.__vildaDietGoalChoice || null), '„Wyczyść” zeruje wybór „Cel własny”').toBeNull();
    await wczytajIOdtworz(page, beata.id, '65');
    // Przed poprawką: pole zostaje z 62 kg Celiny, a karta Beaty pokazuje „Cel własny: −3,0 kg”
    // i plan redukcji do celu, którego nikt Beacie nie wyznaczył.
    await expect(page.locator('#toNormCard'), 'karta Beaty bez drogi do cudzego celu').not.toContainText('Cel własny: −');
    await expect(page.locator('#customGoalKg'), 'Beata nie dostaje celu Celiny').toHaveValue('');
    await expect(page.locator('#bmiJourneyMount'), 'brak panelu celu własnego u Beaty').toHaveCount(0);
    await expect(page.locator('#toNormInfo'), 'Beata: zwykła ocena górnej normy').toContainText('zbliża się do jej górnej granicy');
    await expect.poll(() => tekst(page.locator('#customGoalHint')), { message: 'Beata: podpowiedź bez celu' }).toMatch(/^Opcjonalnie: masa docelowa/u);

    // F5 z Beatą w formularzu: autozapis karty nie przywraca celu Celiny.
    await page.reload({ waitUntil: 'load' });
    await gotowa(page);
    await expect(page.locator('#weight'), 'F5 odtwarza pomiar Beaty').toHaveValue('65', { timeout: 15000 });
    await expect(page.locator('#customGoalWrap')).toBeVisible();
    await expect(page.locator('#toNormInfo'), 'po F5 nadal zwykła ocena górnej normy').toContainText('zbliża się do jej górnej granicy');
    await expect(page.locator('#toNormCard'), 'po F5 nadal bez cudzego celu').not.toContainText('Cel własny: −');
    await expect(page.locator('#customGoalKg')).toHaveValue('');

    // Powrót do Celiny w tej samej karcie: jej cel wraca z rekordu.
    await page.locator('#clearAllDataBtn').evaluate((b) => b.click());
    await expect(page.locator('#weight')).toHaveValue('');
    const celina = (await page.evaluate(async () => (await window.VildaVault.listPatients()).map((p) => ({ id: p.patientId, n: p.header && p.header.firstName }))))
      .find((p) => p.n === 'Celina');
    await wczytajIOdtworz(page, celina.id, '66');
    await expect(page.locator('#toNormCard')).toContainText('Cel własny: −4,0 kg');
    await expect(page.locator('#customGoalKg')).toHaveValue('62');
  });

  previousFormTest('„Wczytaj → Nowy pomiar”: nowa wizyta bez celu własnego, także po F5; „Odtwórz zapis” przywraca go', async ({ page }) => {
    test.setTimeout(180_000);
    await otworzZKontem(page);
    await wpiszPacjentke(page, { nazwisko: 'Testowa', imie: 'Celina', wiek: '35', masa: '66' });
    await ustawCel(page, '62');
    await expect(page.locator('#bmiJourneyMount')).toContainText('Cel własny: −4,0 kg');
    const [celina] = await zapisz(page, 1);
    // Ta sama karta: po „Odtwórz zapis” cel jest w polu i w autozapisie formularza.
    await page.locator('#clearAllDataBtn').evaluate((b) => b.click());
    await wczytajIOdtworz(page, celina.id, '66');
    await expect(page.locator('#customGoalKg')).toHaveValue('62');

    // Kolejna wizyta: „Nowy pomiar” — pomiar i cel poprzedniej wizyty nie przechodzą na nową.
    await page.locator('#clearAllDataBtn').evaluate((b) => b.click());
    await wczytajNowyPomiar(page, celina.id);
    await expect(page.locator('#weight'), 'nowa wizyta bez masy').toHaveValue('');
    await expect(page.locator('#customGoalKg'), '„Nowy pomiar” bez celu poprzedniej wizyty').toHaveValue('');
    expect(await page.evaluate(() => window.__vildaDietGoalChoice || null), 'wybór celu wyzerowany').toBeNull();

    // F5 nie wskrzesza celu z autozapisu formularza.
    await page.reload({ waitUntil: 'load' });
    await gotowa(page);
    await expect(page.locator('#lastName'), 'po F5 nadal Celina').toHaveValue('Testowa', { timeout: 15000 });
    await page.waitForTimeout(1500);
    await expect(page.locator('#customGoalKg'), 'po F5 nowa wizyta nadal bez celu').toHaveValue('');

    // Lekarz jednak odtwarza zapis — cel wraca z rekordu.
    await page.locator('#clearAllDataBtn').evaluate((b) => b.click());
    await wczytajIOdtworz(page, celina.id, '66');
    await expect(page.locator('#customGoalKg'), '„Odtwórz zapis” przywraca cel').toHaveValue('62');
  });

  test('docpro: skok z notatki do punktu GH Beaty przy niezapisanej Celinie z celem — po F5 i „Zapisz” Beata bez celu Celiny', async ({ page }) => {
    // Wczytanie bez „Wyczyść” (P-SESJA-OBCA, #492): pole celu i jego kopia w autozapisie formularza należą do Celiny.
    // 5a (P-GH-DO-KARTY, E5 9): skok z notatki („↗ Pokaż punkt leczenia”) nie wczytuje już Beaty — otwiera jej Kartę
    // pacjenta, a formularz z celem zostaje przy Celinie. Beatę bez „Wyczyść” wczytuje potem druga droga z P-SESJA-OBCA:
    // autouzupełnianie nazwiska z „Odrzuć dane i wczytaj”; okno „Co chcesz zrobić?” lekarz zamyka bez wyboru, jak po
    // dawnym skoku (wybór ręczny).
    test.setTimeout(180_000);
    await kontoProDocPro(page);
    await wpiszPacjentke(page, { nazwisko: 'Fikcyjna', imie: 'Beata', wiek: '40', masa: '65' });
    const [beata] = await zapisz(page, 1);
    const notatka = await page.evaluate(async (pid) => {
      const w = await window.VildaVault.savePatientNote({
        patientId: pid, title: 'Somatropina', body: 'Dawka kontrolna.', category: 'treatment', ghPointId: 'gh-fikcja-b1',
        medication: { name: 'Somatropina', action: 'start', doseUnit: 'mg/kg/d', doseNum: 0.03 },
      });
      return (await window.VildaVault.listPatientNotesForPatient(pid)).find((n) => n.id === w.id) || null;
    }, beata.id);

    await page.locator('#clearAllDataBtn').evaluate((b) => b.click());
    await page.waitForTimeout(3000); // okno blokady zapisu po „Wyczyść”
    await wpiszPacjentke(page, { nazwisko: 'Testowa', imie: 'Celina', wiek: '35', masa: '66' });
    // Na docpro karta „Droga do normy” dorosłego bywa ukryta — cel wpisujemy tak, jak robi to jej obsługa.
    await page.evaluate(() => {
      window.__vildaDietGoalChoice = 'custom';
      const e = document.getElementById('customGoalKg');
      e.value = '62';
      e.dispatchEvent(new Event('input', { bubbles: true }));
      e.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await page.waitForTimeout(1200);

    await page.evaluate((d) => window.VildaAuthUI.showPatientNoteEditor({ patientId: d.id, note: d.notatka }), { id: beata.id, notatka });
    const skok = page.locator('.vilda-pne button', { hasText: 'Pokaż punkt leczenia' });
    await expect(skok).toHaveText('↗ Pokaż punkt leczenia');
    await skok.click();
    // 5a (E5 9): Karta pacjenta Beaty na „Leczeniu” (Karta w oknie), bez okna niezapisanych zmian — skok niczego nie wczytuje.
    const karta = page.locator('.vilda-auth-card[role="dialog"]')
      .filter({ has: page.getByRole('heading', { name: 'Karta pacjenta', level: 2, exact: true }) });
    await expect(karta, '5a: skok otworzył Kartę pacjenta Beaty').toBeVisible({ timeout: 30_000 });
    await expect(karta).toContainText('Fikcyjna Beata');
    await expect(karta.locator('.vilda-patient-tabs .vilda-patient-tab[data-tab="leczenie"]'), 'Karta na „Leczeniu”')
      .toHaveClass(/\bvilda-patient-tab--active\b/, { timeout: 30_000 });
    await expect(page.getByRole('button', { name: /^Odrzuć/ }), '5a: bez okna niezapisanych zmian').toHaveCount(0);
    await page.waitForTimeout(2500);
    await expect(page.locator('#firstName'), '5a: skok nie wczytuje Beaty do formularza').toHaveValue('Celina');
    await expect(page.locator('#customGoalKg'), 'cel Celiny zostaje przy Celinie').toHaveValue('62');
    expect(await page.evaluate(async (pid) => (await window.VildaVault.getPatient(pid)).snapshots.length, beata.id),
      '5a: skok nie zmienia rekordu Beaty').toBe(1);

    // Lekarz zamyka Kartę i wczytuje Beatę bez „Wyczyść”: autouzupełnianie nazwiska, „Odrzuć dane i wczytaj”.
    await page.evaluate(() => window.VildaAuthUI.hide());
    await expect(karta).toHaveCount(0);
    await page.locator('#firstName').fill('');
    await page.locator('#lastName').fill('Fikcyjna');
    await page.getByRole('option', { name: /Beata/ }).click();
    const ochrona = page.getByRole('dialog', { name: /Zapisać .* przed wczytaniem/ });
    await expect(ochrona).toBeVisible();
    await ochrona.getByRole('button', { name: /^Odrzuć .* i wczytaj/ }).click();
    await expect(page.locator('#firstName'), 'wczytanie Beaty').toHaveValue('Beata', { timeout: 15000 });
    await expect(page.locator('#vildaLcmNew'), 'modal „Co chcesz zrobić?”').toBeVisible({ timeout: 10000 });
    await page.keyboard.press('Escape');
    await expect(page.locator('#vildaLoadChoiceModal')).toHaveCount(0);
    await page.waitForTimeout(2500);
    await expect(page.locator('#customGoalKg'), 'po wczytaniu Beata bez celu Celiny').toHaveValue('');

    await page.reload({ waitUntil: 'load' });
    await gotowa(page);
    await expect(page.locator('#firstName'), 'po F5 nadal Beata').toHaveValue('Beata', { timeout: 15000 });
    await page.waitForTimeout(2000);
    await expect(page.locator('#customGoalKg'), 'po F5 autozapis formularza nie wskrzesza celu Celiny').toHaveValue('');

    await page.evaluate(() => {
      const ustaw = (id, x) => { const e = document.getElementById(id); e.value = x; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); };
      ustaw('age', '40'); ustaw('weight', '64');
    });
    await page.waitForTimeout(800);
    await page.locator('#saveDataBtnSidebar').evaluate((b) => b.click());
    await expect.poll(() => page.evaluate(async (pid) => (await window.VildaVault.getPatient(pid)).snapshots.length, beata.id)).toBe(2);
    const cele = await page.evaluate(async (pid) => (await window.VildaVault.getPatient(pid)).snapshots
      .map((s) => (s.payload.plan && s.payload.plan.customGoalKg) ?? null), beata.id);
    expect(cele, 'rekord Beaty bez celu Celiny').toEqual([null, null]);
  });

  test('docpro: skok z Karty do leczenia otyłości Beaty („Włączenie w DocPro →”) przy niezapisanej Celinie z celem — po F5 i „Zapisz” Beata bez celu Celiny', async ({ page }) => {
    // 5a: wczytanie bez „Wyczyść” drogą dawnego skoku z notatki do punktu GH („vilda:gh-jump”, strażnik niezapisanych
    // zmian, applyLoadedData + vilda:patient-loaded) zostaje w DocPro dla skoku z Karty do leczenia otyłości
    // (P-OTYLOSC-SKOK). „Włączenie w DocPro →” zostawia okno „Co chcesz zrobić?” do wyboru lekarza — zamyka je bez wyboru.
    test.setTimeout(180_000);
    await kontoProDocPro(page);
    const WEGOVY = 'Wegovy (semaglutyd) – s.c. 1×/tydz.';
    const punkt = (id, type, dateISO, weight) => ({ id, type, dateISO, ageYears: 40, ageMonths: 0, weight, height: 164,
      bmi: +(weight / Math.pow(1.64, 2)).toFixed(1), drug: WEGOVY, substance: '', dose: '2,4 mg / tydz.' });
    const beataId = await page.evaluate(async (pts) => (await window.VildaVault.savePatient({
      name: 'Fikcyjna Beata',
      user: { lastName: 'Fikcyjna', firstName: 'Beata', sex: 'F', age: 40, ageMonths: 0, height: 164, weight: 65 },
      obesityTherapyPoints: pts,
    }, { dedup: false })).patientId, [punkt('ob-b1', 'start', '2025-03-10', 72), punkt('ob-b2', 'continue', '2025-09-09', 68),
      punkt('ob-b3', 'end', '2025-11-04', 65)]);

    await wpiszPacjentke(page, { nazwisko: 'Testowa', imie: 'Celina', wiek: '35', masa: '66' });
    await page.evaluate(() => {
      window.__vildaDietGoalChoice = 'custom';
      const e = document.getElementById('customGoalKg');
      e.value = '62';
      e.dispatchEvent(new Event('input', { bubbles: true }));
      e.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await page.waitForTimeout(1200);

    await page.evaluate((id) => window.VildaAuthUI.showPatientCard(id), beataId);
    await page.locator('.vilda-patient-tab[data-tab="leczenie"]').click();
    await page.locator('.vilda-ko-seg').getByRole('tab', { name: /^Wpisy/ }).click();
    await expect(page.locator('.vdo')).toBeVisible({ timeout: 15000 });
    // Jak w otylosc-skok-docpro.spec.mjs: Karta ma już wpis nawigacji, a monitor DocPro przyjmuje skok.
    await page.waitForFunction(() => history.state?.vildaNavSentinel === true
      && typeof window.obesityTherapyMonitorSkok === 'function' && Boolean(window.VildaDziennikOtylosciUI));
    await page.getByRole('button', { name: 'Włączenie w DocPro →' }).click();
    const ochrona = page.getByRole('dialog', { name: /Zapisać .* przed wczytaniem/ });
    await expect(ochrona, 'strażnik niezapisanych danych Celiny').toBeVisible({ timeout: 15000 });
    await ochrona.getByRole('button', { name: /^Odrzuć .* i wczytaj/ }).click();
    await expect(page.locator('#firstName'), 'skok wczytał Beatę').toHaveValue('Beata', { timeout: 15000 });
    await expect(page.locator('#vildaLcmNew'), 'okno „Co chcesz zrobić?” — wybór lekarza').toBeVisible({ timeout: 20000 });
    await page.keyboard.press('Escape');
    await expect(page.locator('#vildaLoadChoiceModal')).toHaveCount(0);
    await page.waitForTimeout(2500);
    await expect(page.locator('#customGoalKg'), 'po skoku Beata bez celu Celiny').toHaveValue('');

    await page.reload({ waitUntil: 'load' });
    await gotowa(page);
    await expect(page.locator('#firstName'), 'po F5 nadal Beata').toHaveValue('Beata', { timeout: 15000 });
    await page.waitForTimeout(2000);
    await expect(page.locator('#customGoalKg'), 'po F5 autozapis formularza nie wskrzesza celu Celiny').toHaveValue('');

    await page.evaluate(() => {
      const ustaw = (id, x) => { const e = document.getElementById(id); e.value = x; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); };
      ustaw('age', '40'); ustaw('weight', '64');
    });
    await page.waitForTimeout(800);
    await page.locator('#saveDataBtnSidebar').evaluate((b) => b.click());
    await expect.poll(() => page.evaluate(async (pid) => (await window.VildaVault.getPatient(pid)).snapshots.length, beataId)).toBe(2);
    const cele = await page.evaluate(async (pid) => (await window.VildaVault.getPatient(pid)).snapshots
      .map((s) => (s.payload.plan && s.payload.plan.customGoalKg) ?? null), beataId);
    expect(cele, 'rekord Beaty bez celu Celiny').toEqual([null, null]);
  });
});

currentTest('Gabinet zapisuje uzgodniony cel tylko w wybranej wizycie i odtwarza go po F5', async ({page}) => {
  currentTest.setTimeout(240_000);
  await createFictionalAccount(page);
  const payload = fictionalPatient({firstName:'Celina', sex:'F', age:35, height:164, weight:66});
  const control = fictionalPatient({firstName:'Beata', sex:'F', age:40, height:165, weight:64});
  const [patientId, otherId] = await page.evaluate(async records => {
    const ids = [];
    for (const data of records) ids.push((await window.VildaVault.savePatient(data, {dedup:false})).patientId);
    return ids;
  }, [payload, control]);
  const other = await patientRecord(page, otherId);
  await loadPatient(page, patientId, 'restore');
  const {visitId, snapshotId, revision} = await page.evaluate(id => window.VildaHomeEncounter.state(id), patientId);
  await page.locator('[data-home-diet-open="energy"]').click();
  const dialog = page.getByRole('dialog', {name:'Zalecenia dietetyczne', exact:true});
  await dialog.locator('[data-home-diet-field="goal"]').selectOption('custom');
  await dialog.locator('[data-home-diet-field="customGoalKg"]').fill('62');
  await dialog.getByRole('button', {name:/^(Zastosuj założenia|Zastosuj dane)$/}).click();
  await expect(page.locator('#customGoalKg')).toHaveValue('62');
  await dialog.locator('.vhome-dialog-close').click();
  await page.locator('#vhomeGabinetHeader').getByRole('button', {name:'Zakończ wizytę', exact:true}).click();
  await expect.poll(async () => (await patientRecord(page, patientId)).snapshots.map(row => ({
    patient:row.payload.visit?.patientId, visit:row.payload.visit?.visitId, snapshot:row.snapshotId,
    revision:row.rev, goal:row.payload.plan?.customGoalKg,
  })), {timeout:30_000}).toEqual([{patient:patientId, visit:visitId, snapshot:snapshotId, revision:revision + 1, goal:62}]);
  await page.reload({waitUntil:'load'});
  await expect(page.locator('#vhomeGabinetStart [data-entry="office"]')).toBeVisible({timeout:30_000});
  await openPatientOverview(page, patientId);
  await openVisitAnalysis(page, 'restore', visitId);
  await expect(page.locator('#customGoalKg')).toHaveValue('62');
  await loadPatient(page, otherId, 'restore');
  await expect(page.locator('#customGoalKg')).toHaveValue('');
  expect((await patientRecord(page, otherId)).snapshots).toEqual(other.snapshots);
  await loadPatient(page, patientId, 'new');
  await expect(page.locator('#customGoalKg')).toHaveValue('');
  await expect(page.locator('#weight')).toHaveValue('');
  expect((await patientRecord(page, patientId)).snapshots[0].payload.plan.customGoalKg).toBe(62);
});
