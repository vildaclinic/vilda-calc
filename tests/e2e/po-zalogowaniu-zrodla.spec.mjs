import { expect, test } from '../support/test-czas.mjs';
import { CLEAR_ACCOUNT_PASSWORD, loadPatient, openFictionalClearAccount, prepareDocProUserFlow, readyClearPage } from '../support/clear-current-state-fixture.mjs';
import { navigateAsFictionalAccount } from '../support/unlock-fictional-account.mjs';

// Źródła danych pacjenta po zimnym dokumencie (#1217) — PRAWDZIWE strony, dane FIKCYJNE.
//
// Od #1217 klucz sejfu żyje tylko w pamięci bieżącego dokumentu. Każda pełna nawigacja (przejście
// na inną stronę, F5) zaczyna nowy dokument ZABLOKOWANY i bez pacjenta: vilda:persist-restored
// i vilda:auth-hidden przychodzą, zanim karta zna pacjenta. Dopiero po zalogowaniu lekarza
// aplikacja odtwarza pracę karty: ustawia pacjenta sesji karty (sessionStorage
// vildaCurrentPatientId) i ogłasza to zdarzeniem vilda:tab-work-restored. Nie ma przy tym
// vilda:patient-loaded ani vilda:state-restored, a vilda:main-session-restored przychodzi tylko
// na stronach z odtwarzaniem sesji głównej.
//
// Na audyt pacjent był w karcie od początku dokumentu, więc oba moduły źródeł wczytywały rekord
// przy vilda:auth-hidden. Ten plik przypina to samo zachowanie po zimnym zalogowaniu:
//
//   1. vilda_ds_source.js — pacjent z zespołem Downa (rekord clinical.downSyndrome) liczy się
//      z siatki DS (Zemel 2015) w Kalkulatorze klirensu i na stronie Start (konto bez PRO).
//      Bez ponownego wczytania VildaPopulacjaPacjenta() zwracała populację ogólną, a Start
//      pokazywał centyl BMI z siatki populacyjnej.
//   2. vilda_perinatal_source.js — karta SGA w DocPro otwartym bez przełączników nowej strony
//      głównej (stary SW bez znacznika data-vilda-home-worker albo wycofanie PR 2 przy #1217)
//      pokazuje ostrzeżenie „Dane urodzeniowe różnią się między kartami” (2700 g w karcie SGA,
//      2100 g w Karcie Pacjenta), jak na audyt.
//
// Lekarz loguje się po chwili, nie natychmiast: natychmiastowe logowanie programowe ukrywa część
// błędów kolejności zdarzeń, więc każdy scenariusz czeka kilka sekund na zablokowanym dokumencie.
// Poprawka tylko ponownie czyta rekord: nie zapisuje, nie oznacza zmian, nie wczytuje innego
// pacjenta i nie otwiera okien dialogowych.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' });
test.describe.configure({ timeout: 240_000 });

const ZABLOKOWANY_MS = 4000;

const PACJENT_DS = {
  version: 1, name: 'Fikcyjny Dawid Zrodla',
  user: { lastName: 'Fikcyjny', firstName: 'Dawid Zrodla', sex: 'M', age: 10, ageMonths: 0, height: 130, weight: 30 },
  clinical: { downSyndrome: true },
};

const PACJENTKA_SGA = {
  version: 1, name: 'Fikcyjna Urszula Zrodla',
  user: { lastName: 'Fikcyjna', firstName: 'Urszula Zrodla', sex: 'F', age: 6, ageMonths: 2, height: 112, weight: 18 },
  perinatal: { gestationalWeeks: 38, gestationalDays: 0, birthWeightG: 2100, birthLengthCm: 48 },
  birth: { sourceChoice: 'niklasson', sourceKeys: ['niklasson'], sex: 'female', weeks: '38', days: '0', weight: '2700', length: '48', head: '', hasComputed: false },
};

async function zalozIWczytaj(owner, rekord) {
  const patientId = await owner.evaluate(async rec => (await window.VildaVault.savePatient(rec, { dedup: false })).patientId, rekord);
  await loadPatient(owner, patientId, 'restore');
  return patientId;
}

// Pełna nawigacja, kilka sekund na zablokowanym dokumencie, potem logowanie tego samego fikcyjnego konta.
async function wejdzIZaloguj(page, sciezka, przedZalogowaniem) {
  await navigateAsFictionalAccount(page, CLEAR_ACCOUNT_PASSWORD, async () => {
    await page.goto(sciezka, { waitUntil: 'load' });
    await page.waitForTimeout(ZABLOKOWANY_MS);
    if (przedZalogowaniem) await przedZalogowaniem();
  });
  await readyClearPage(page);
}

const pacjentKarty = page => page.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'));
const imieWFormularzu = page => page.evaluate(() => (document.getElementById('fullName') || document.getElementById('name'))?.value ?? null);
const decyzjaZapisu = page => page.evaluate(() => {
  const d = window.VildaSaveStatusIndicator.getCurrentDecision();
  return { ready: d.ready, state: d.state };
});
const zrodloDs = page => page.evaluate(() => ({
  flaga: window.VildaDsSource.maFlage(),
  populacja: window.VildaPopulacjaPacjenta(),
  status: window.VildaDsSource.getState().status,
}));

// Wspólny przebieg dla stron z flagą DS: pacjent wczytany na Start, pełna nawigacja, logowanie po chwili.
async function dsPoZimnymZalogowaniu(page, context, sciezka) {
  const okna = [];
  page.on('dialog', dialog => { okna.push(dialog.message()); dialog.dismiss().catch(() => {}); });
  const { owner } = await openFictionalClearAccount(page, context, { pro: false });
  const patientId = await zalozIWczytaj(owner, PACJENT_DS);
  await expect.poll(() => zrodloDs(owner)).toEqual({ flaga: true, populacja: 'DS', status: 'ready' });
  okna.length = 0;

  await wejdzIZaloguj(page, sciezka, async () => {
    // Zablokowany dokument nie zna pacjenta: rozpoznanie nie może jeszcze obowiązywać.
    expect(await pacjentKarty(page)).toBeNull();
    expect(await zrodloDs(page)).toMatchObject({ flaga: false, populacja: 'OGOLNA' });
  });
  expect(await pacjentKarty(page)).toBe(patientId);
  await expect.poll(() => imieWFormularzu(page), { timeout: 15_000 }).toBe('Fikcyjny Dawid Zrodla');
  await expect.poll(() => zrodloDs(page), { timeout: 10_000 }).toEqual({ flaga: true, populacja: 'DS', status: 'ready' });
  return {
    async bezSkutkowUbocznych() {
      // Flaga zostaje po odtworzeniu sesji głównej, a ponowne wczytanie niczego nie zmienia ani nie zapisuje.
      await page.waitForTimeout(3000);
      expect(await zrodloDs(page)).toEqual({ flaga: true, populacja: 'DS', status: 'ready' });
      expect(await pacjentKarty(page)).toBe(patientId);
      expect(await imieWFormularzu(page)).toBe('Fikcyjny Dawid Zrodla');
      expect(await decyzjaZapisu(page)).toEqual({ ready: true, state: 'saved' });
      expect(okna).toEqual([]);
    },
  };
}

test('zespół Downa po zimnym zalogowaniu: Kalkulator klirensu bierze populację DS pacjenta odtworzonego w karcie', async ({ page, context }) => {
  const przebieg = await dsPoZimnymZalogowaniu(page, context, '/kalkulator-klirens.html');
  await przebieg.bezSkutkowUbocznych();
});

test('zespół Downa po zimnym zalogowaniu: Start pokazuje centyl BMI z siatki DS (Zemel 2015), nie z siatki populacyjnej', async ({ page, context }) => {
  const przebieg = await dsPoZimnymZalogowaniu(page, context, '/index.html');
  // To, co widzi lekarz: centyl BMI nazwany siatką DS, jak na audyt (37. centyl DS, nie 60. populacyjny).
  await expect(page.locator('#bmiCard')).toContainText(
    /BMI: 17,8 kg\/m² – 37 centyl[^\n]*wg siatki dla zespołu Downa \(Zemel 2015\)/, { timeout: 10_000 });
  await przebieg.bezSkutkowUbocznych();
});

test('karta SGA w DocPro bez przełączników nowej strony głównej: po zimnym zalogowaniu wraca ostrzeżenie o rozbieżności danych urodzeniowych', async ({ page, context }) => {
  const okna = [];
  page.on('dialog', dialog => { okna.push(dialog.message()); dialog.dismiss().catch(() => {}); });
  const { owner } = await openFictionalClearAccount(page, context, { pro: true });
  const patientId = await zalozIWczytaj(owner, PACJENTKA_SGA);
  okna.length = 0;
  // Wejście jak przy starym SW bez znacznika data-vilda-home-worker: docpro.html bez obu przypisań przełączników.
  await page.route(/\/docpro\.html(\?[^#]*)?$/, async route => {
    const response = await route.fetch();
    const przed = await response.text();
    const body = przed
      .replace('window.__VILDA_HOME_WORKSPACE_PREVIEW__ = true;', '')
      .replace('window.__VILDA_HOME_GABINET_PREVIEW__ = true;', '');
    if (body === przed) throw new Error('Nie znaleziono przełączników nowej strony głównej w docpro.html.');
    await route.fulfill({ response, body });
  });

  await wejdzIZaloguj(page, '/docpro.html', async () => {
    expect(await page.evaluate(() => [window.__VILDA_HOME_WORKSPACE_PREVIEW__, window.__VILDA_HOME_GABINET_PREVIEW__]))
      .toEqual([undefined, undefined]);
    expect(await pacjentKarty(page)).toBeNull();
  });
  expect(await pacjentKarty(page)).toBe(patientId);
  await expect.poll(() => imieWFormularzu(page), { timeout: 15_000 }).toBe('Fikcyjna Urszula Zrodla');
  await prepareDocProUserFlow(page);

  // Karta SGA stoi w module lekarskim; tryb profesjonalny i przycisk karty jak w urodzeniowe-rozbieznosc.spec.mjs.
  await page.evaluate(() => {
    const tryb = document.getElementById('resultsModeToggle');
    if (tryb && !tryb.checked) { tryb.checked = true; tryb.dispatchEvent(new Event('change', { bubbles: true })); }
  });
  if (!(await page.locator('#sgaBirthCard').isVisible())) await page.locator('#toggleSgaBirth').click();
  await expect(page.locator('#sgaBirthCard')).toBeVisible();
  await expect(page.locator('#sgaBirthWeight')).toHaveValue('2700', { timeout: 10_000 });

  const ostrzezenie = page.locator('#sgaBirthRozbieznosc .vilda-ur');
  await expect(ostrzezenie).toBeVisible({ timeout: 10_000 });
  await expect(ostrzezenie.locator('.vilda-ur__tytul')).toHaveText('Dane urodzeniowe różnią się między kartami');
  const wiersze = () => page.evaluate(() => [...document.querySelectorAll('#sgaBirthRozbieznosc .vilda-ur__wiersz')]
    .map(w => [...w.children].map(c => c.textContent.replace(/\u00a0/g, ' '))));
  expect(await wiersze()).toEqual([
    ['Pole', 'Ta karta SGA', 'Karta Pacjenta'],
    ['Masa urodzeniowa', '2700 g', '2100 g'],
    ['SDS masy · Niklasson', '−1,21', '−3,20'],
  ]);
  await expect(page.locator('#sgaBirthCard .vilda-ur-podpis')).toHaveText('Karta Pacjenta: 2100 g');

  // Ostrzeżenie tylko pokazuje: dane karty SGA, pacjent karty i stan zapisu bez zmian.
  await page.waitForTimeout(3000);
  await expect(page.locator('#sgaBirthWeight')).toHaveValue('2700');
  expect(await pacjentKarty(page)).toBe(patientId);
  expect(await decyzjaZapisu(page)).toEqual({ ready: true, state: 'saved' });
  expect(okna).toEqual([]);
});
