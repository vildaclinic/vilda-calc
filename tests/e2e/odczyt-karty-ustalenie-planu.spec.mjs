import { expect, test } from '@playwright/test';
import { createFictionalAccount, loadPatient } from '../support/centile-live-fixture.mjs';

// P-ODCZYT-PLAN. Strona czyta kartę pacjenta, zanim ustali się plan konta, a odczyt kończy się po jego ustaleniu.
// Kolejność jest wymuszona, więc test nie zależy od szybkości komputera. Wszystkie dane są fikcyjne.
test.use({ serviceWorkers: 'block', viewport: { width: 1440, height: 1000 } });
test.beforeEach(({ page }) => page.route(url => url.protocol.startsWith('http') && url.hostname !== '127.0.0.1', route => route.abort()));

const dzienPrzed = (lat, dni) => {
  const d = new Date();
  d.setFullYear(d.getFullYear() - lat);
  d.setDate(d.getDate() - dni);
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-');
};
// Dziewczynka w wieku 11 lat i około miesiąca, zapisana wizyta sprzed pół roku.
const hanna = pro => {
  const data = { name: 'Fikcyjna Hanna', motherHeight: 165, fatherHeight: 178, measurements: [
    { ageMonths: 108, ageYears: 9, height: 128, weight: 27 }, { ageMonths: 120, ageYears: 10, height: 135, weight: 31 }] };
  return {
    name: 'Fikcyjna Hanna',
    user: { firstName: 'Hanna', lastName: 'Fikcyjna', sex: 'F', age: 10, ageMonths: 7, height: 142, weight: 33, tannerStage: '3',
      dobISO: dzienPrzed(11, 40), measuredAtISO: dzienPrzed(0, 182) },
    puberty: { onsetAgeYears: 9.5 }, perinatal: { gestationalWeeks: 40, gestationalDays: 0 },
    ...(pro ? {} : { growthBasic: { data } }), advanced: { motherHeight: 165, fatherHeight: 178, data },
  };
};
async function przygotuj(page, pro) {
  await createFictionalAccount(page, { pro });
  const id = await page.evaluate(async karta => (await window.VildaVault.savePatient(karta, { dedup: false })).patientId, hanna(pro));
  await loadPatient(page, id, 'new');
  for (const [pole, wartosc] of [['#height', '144.5'], ['#weight', '36']]) {
    await page.locator(pole).fill(wartosc);
    await page.locator(pole).dispatchEvent('change');
  }
  await page.waitForFunction(() => !window.VildaPersistence.isAutosaveSuppressed() && !window.VildaDataImportExport.isMainSessionAutosavePaused());
  await page.evaluate(() => {
    window.vildaPersistFlushNow?.({ force: true });
    window.VildaDataImportExport.saveMainSessionNow();
  });
}

// Plan ustala się dopiero wtedy, gdy `czytelnik` już czyta kartę. Do tej chwili żadna karta nie zostaje odszyfrowana.
// Start strony potrafi zacząć odczyt dwa razy (odtworzenie sesji sejfu przerywa pierwszy), więc liczy się ostatni.
async function otworzZPlanemWTrakcieOdczytu(page, adres, plan, czytelnik) {
  await page.addInitScript(({ plan, czytelnik }) => {
    const stan = window.__odczytPlan = { plan: 'unknown', przed: null, wTrakcie: false, po: null };
    const tryb = () => { const g = window.VildaGrowthMode; return !g || g.pending() ? 'pending' : g.pro() ? 'pro' : 'free'; };
    const przechwyc = (nazwa, zmien) => {
      let wartosc;
      Object.defineProperty(window, nazwa, { configurable: true, get: () => wartosc, set(nowa) { wartosc = nowa; if (nowa) zmien(nowa); } });
    };
    przechwyc('VildaProAccess', dostep => {
      const pro = () => stan.plan === 'pro';
      const dane = { hasAccess: () => pro() && !!window.VildaVault?.isUnlocked(), getDisplayState: () => stan.plan, proDisplayHint: pro,
        isRenewing: () => false, ensureEntitled: async () => pro(), refreshEntitlement: async () => ({ ok: true, plan: stan.plan }) };
      for (const [nazwa, fn] of Object.entries(dane)) Object.defineProperty(dostep, nazwa, { configurable: true, get: () => fn, set() {} });
    });
    przechwyc('VildaVault', sejf => {
      const getPatient = sejf.getPatient;
      let ostatni = null;
      sejf.getPatient = function (...args) {
        const odczyt = getPatient.apply(this, args);
        if (stan.plan !== 'unknown' || !new Error().stack.includes(czytelnik)) return odczyt;
        const ten = ostatni = {};
        Object.assign(stan, { przed: tryb(), po: null });
        odczyt.then(() => 'odczytano', e => e.code || e.message).then(wynik => { if (ostatni === ten) stan.po = [wynik, tryb()]; });
        // Po tej chwili odczyt ma już zapamiętany plan i czeka na odszyfrowanie.
        setTimeout(() => {
          if (ostatni !== ten || stan.po) return;
          stan.wTrakcie = true;
          stan.plan = plan;
          document.dispatchEvent(new CustomEvent('vildaProAccessChanged', { detail: { state: plan } }));
        }, 500);
        return odczyt;
      };
    });
    const decrypt = SubtleCrypto.prototype.decrypt;
    SubtleCrypto.prototype.decrypt = async function (...args) {
      const karta = /PatientRecordOpen/.test(new Error().stack);
      const wynik = await decrypt.apply(this, args);
      if (karta) while (tryb() === 'pending') await new Promise(resolve => { setTimeout(resolve, 5); });
      return wynik;
    };
  }, { plan, czytelnik });
  await page.goto(adres, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__odczytPlan.wTrakcie && window.__odczytPlan.po);
  expect(await page.evaluate(() => window.__odczytPlan)).toMatchObject({ plan, przed: 'pending', wTrakcie: true, po: [expect.any(String), plan] });
}

for (const plan of ['free', 'pro']) test(`„Jednostki laboratoryjne”, konto ${plan}: wynik LH ma zakres dla płci i wieku pacjentki`, async ({ page }) => {
  await przygotuj(page, plan === 'pro');
  await otworzZPlanemWTrakcieOdczytu(page, '/przelicznik-jednostek.html', plan, 'vilda_puberty_source.js');
  const zgoda = page.locator('#consent-decline');
  if (await zgoda.isVisible()) await zgoda.click();
  await page.locator('#labSubstance').fill('LH');
  await page.locator('#labSubstanceDropdown [data-id="lh"]').click();
  await page.locator('#labUnit').selectOption('IU/L');
  await page.locator('#labValue').fill('3');
  await expect(page.getByText(/Dziewczynka \/ kobieta · 11 lat/).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText(/≤\s*11,7/).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText(/Dane z formularza głównego są niedostępne|Brak płci właściwej dla kryteriów/).filter({ visible: true })).toHaveCount(0);
});

test('Start, konto Free: nowa wizyta pokazuje „Porównanie z poprzednim pomiarem”', async ({ page }) => {
  await przygotuj(page, false);
  await otworzZPlanemWTrakcieOdczytu(page, '/index.html', 'free', 'vilda_summary_cards.js');
  const karta = page.locator('#prevSummaryCard');
  await expect(karta).toBeVisible();
  await expect(karta).toContainText('2,5 cm');
  await expect(karta).toContainText('3,0 kg');
});
