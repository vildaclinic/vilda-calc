import { expect, test } from '../support/test-czas.mjs';
import { czekajNaPlanKonta } from '../support/sesja-czekanie.mjs';

// P-STATUS-DOROSLY na PRAWDZIWEJ stronie: zakładka „Status" Karty pacjenta u dorosłego.
//
// Testy jednostkowe pilnują silnika i dwóch funkcji widoku. Ten test pilnuje tego, co lekarz
// naprawdę zobaczy — bo zgłoszenie właściciela (2026-09-20) dotyczyło właśnie widoku:
// kafelek wagi 112 kg świecił na turkusowo, czyli „ok".
//
// Dane pacjentów wyłącznie FIKCYJNE; sejf zakładany na potrzeby testu.
test.use({ serviceWorkers: 'block' });

const HASLO = 'E2e#Status!26a';

async function otworzZKontem(page) {
  await page.addInitScript(() => {
    try {
      window.localStorage.setItem('vilda-terms-accepted-v1',
        JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() }));
    } catch (_) { /* brak storage — pomiń */ }
  });
  await page.goto('/index.html', { waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.VildaVault));
  await page.evaluate(async (pw) => window.VildaVault.createUser(pw, { label: 'e2e', iterations: 10000 }), HASLO);
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.VildaVault) && window.VildaVault.isUnlocked());
  await page.waitForFunction(() => !document.documentElement.classList.contains('vilda-auth-locked'));
  await czekajNaPlanKonta(page);
  await page.waitForFunction(() => Boolean(window.VildaAuthUI) && Boolean(window.VildaBmi)
    && Boolean(window.VildaSdsWzrostu));
}

async function zalozIOtworz(page, dane) {
  const pid = await page.evaluate(async (d) => {
    const wynik = await window.VildaVault.savePatient({
      name: `Testowy ${d.imie}`,
      user: {
        lastName: 'Testowy', firstName: d.imie, sex: d.plec,
        age: d.wiekLat, ageMonths: 0, height: d.wzrost, weight: d.masa,
      },
      zscore: { dataSource: d.zrodlo || 'OLAF' },
      // UWAGA: wzrost rodziców Karta czyta z `advanced.motherHeight`, NIE z `advanced.data`.
      // Przy `data` kafelek MPH w ogóle się nie liczy, więc kontrola negatywna przechodziłaby
      // z niewłaściwego powodu — MPH nie znikałby, tylko nigdy by się nie pojawił.
      advanced: Object.assign({ data: {} }, d.rodzice || {}),
    }, { dedup: false });
    return wynik.patientId;
  }, dane);
  await page.evaluate((id) => window.VildaAuthUI.showPatientCard(id), pid);
  await expect(page.locator('.vilda-patient-tab-content[data-tab="antro"]')).toBeVisible();
  return pid;
}

/** Kafelek po etykiecie — etykieta jest pierwszym dzieckiem kafelka. */
const kafelek = (page, etykieta) => page
  .locator('.vilda-patient-stat', { has: page.locator('.vilda-patient-stat-label', { hasText: etykieta }) });

test.describe('P-STATUS-DOROSLY — Status dorosłego w Karcie pacjenta', () => {
  test('STATUS-1: waga i BMI niosą kolor, wzrost jest neutralny', async ({ page }) => {
    await otworzZKontem(page);
    // BMI 40,3 — otyłość III stopnia. Wzrost 167 cm u mężczyzny to ok. 3. centyla
    // na siatce 18-latków, czyli dokładnie przypadek, w którym kolor byłby fałszywym alarmem.
    await zalozIOtworz(page, { imie: 'Status-A', plec: 'M', wiekLat: 47, wzrost: 167, masa: 112.4 });

    const waga = kafelek(page, 'Waga');
    await expect(waga, 'waga przy otyłości nie może być turkusowa („ok")')
      .not.toHaveClass(/vilda-patient-stat--ok/);
    await expect(waga, 'waga dziedziczy alarm po kategorii BMI')
      .toHaveClass(/vilda-patient-stat--alert/);
    await expect(waga).toContainText('ocena wg BMI');

    const bmi = kafelek(page, 'BMI');
    await expect(bmi).toHaveClass(/vilda-patient-stat--alert/);
    await expect(bmi, 'stopień otyłości wprost w kafelku').toContainText('Otyłość III stopnia');

    const wzrost = kafelek(page, 'Wzrost');
    await expect(wzrost, 'wzrost dorosłego bez werdyktu').not.toHaveClass(/vilda-patient-stat--/);
    await expect(wzrost, 'centyl podany').toContainText('centyl');
    await expect(wzrost, 'z nazwaną populacją odniesienia').toContainText('18-latkowie, OLAF');
  });

  test('STATUS-7: wzrost dorosłego liczy się na OLAF także przy rekordzie na WHO', async ({ page }) => {
    // Poprawka 2026-09-20. Pierwsza wersja brała siatkę z `zscore.dataSource`, więc pacjent
    // z ustawieniem WHO widział centyl wobec siatki WHO. Właściciel wskazał OLAF jako
    // populację odniesienia dla dorosłego i to jest wiążące.
    //
    // 186 cm u mężczyzny: OLAF daje 87. centyl, WHO 91. — liczby są różne, więc test
    // odróżnia „liczymy na OLAF" od „liczymy na czymkolwiek".
    await otworzZKontem(page);
    await zalozIOtworz(page, {
      imie: 'Status-G', plec: 'M', wiekLat: 44, wzrost: 186, masa: 115, zrodlo: 'WHO',
    });

    const wzrost = kafelek(page, 'Wzrost');
    await expect(wzrost).toContainText('87. centyl');
    await expect(wzrost).toContainText('odniesienie: 18-latkowie, OLAF');
    await expect(wzrost, 'siatka z rekordu nie może tu przeciekać').not.toContainText('WHO');

    const skale = kafelek(page, 'Skale odniesienia');
    await expect(skale).toContainText('siatki OLAF (18 lat)');
    await expect(skale).not.toContainText('WHO');
  });

});
