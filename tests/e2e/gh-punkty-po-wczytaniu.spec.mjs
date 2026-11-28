import { expect, test } from '../support/test-czas.mjs';
import { openPatientOverview, openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { wczytajWizyteWzrostowa } from '../support/gabinet-gh-wzrost.mjs';

// GROWTH-HV-UI6 — punkty terapii GH a tempo wzrastania po wczytaniu pacjenta (2026-09-10).
//
// Zgłoszenie właściciela: u pacjentki leczonej hormonem wzrostu Karta pacjenta pokazywała
// „Prędkość wzrastania 9,4 cm/rok" i „SDS tempa +1,5", a „Podsumowanie wyników" zaraz po
// „Wczytaj tego pacjenta" → „Odtwórz zapis" — „Tempo wzrastania: 8,2 cm/rok (obliczono jako
// średnią z ostatnich 3 lat)" i „SDS tempa: nie policzono". Po odświeżeniu strony liczby
// wracały do 9,4 i +1,5.
//
// Przyczyna nie leży w samym SDS, tylko w zestawie pomiarów, z którego liczone jest tempo:
//   * zapis pacjenta CELOWO nie przechowuje wierszy pochodzących z monitora terapii GH
//     (collectUserData odsiewa measurements z ghSync === true) — źródłem prawdy jest moduł
//     terapii, a nie kopia w rekordzie;
//   * odtworzenie zapisu przywraca więc tylko wiersze „ręczne”, a mostek importu punktów
//     terapii (importTherapyPointsToAdvancedGrowth) nie był na tej ścieżce wołany;
//   * dodatkowo czyszczenie formularza ustawia __vildaSuppressGhAdvancedImportUntil na
//     4 sekundy, więc nawet import wywołany z zewnątrz w tym oknie nic nie robił.
// Efekt: najbliższy punkt sprzed 11 miesięcy znikał, a tempo liczyło się z punktu sprzed
// trzech lat — poza oknem norm, stąd „nie policzono”.
test.use({ serviceWorkers: 'block' });

const HASLO = 'E2e#GhPkt!26aa';

async function otworz(page) {
  await page.addInitScript(() => {
    try {
      window.localStorage.setItem(
        'vilda-terms-accepted-v1',
        JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() }),
      );
    } catch (_) { /* brak storage — pomiń */ }
  });
  await page.goto('/index.html', { waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.VildaVault));
  await page.evaluate(
    async (pw) => window.VildaVault.createUser(pw, { label: 'e2e', iterations: 10000 }),
    HASLO,
  );
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.VildaVault) && window.VildaVault.isUnlocked());
  await page.waitForFunction(
    () => !document.documentElement.classList.contains('vilda-auth-locked'),
  );
  await page.waitForFunction(() => Boolean(window.VildaProAccess));
  // Scenariusz dotyczy danych terapii, nie zakupu PRO. Karta wymaga jawnego
  // trybu profesjonalnego; odblokowanie samego przycisku nie spełnia warunku.
  await page.evaluate(() => {
    window.VildaProAccess.hasAccess = () => true;
    document.dispatchEvent(new CustomEvent('vildaProAccessChanged', { detail: { plan: 'pro' } }));
    const tryb = document.getElementById('resultsModeToggle');
    if (tryb && !tryb.checked) {
      tryb.checked = true;
      tryb.dispatchEvent(new Event('change', { bubbles: true }));
    }
  });
}

// Dziewczynka, 14 lat, 148,5 cm.
//   * wiersz ręczny: 11 lat, 123,9 cm → odstęp 36 mies., tempo 8,2 cm/rok (poza oknem norm);
//   * punkt terapii GH: 13 lat 1 mies., 139,9 cm → odstęp 11 mies., tempo 9,4 cm/rok, SDS +2,5.
// Dokładnie te dwie liczby widział właściciel po obu stronach rozjazdu.
const PUNKT_GH = { id: 'gh-e2e-1', ageYears: 13, ageMonths: 1, height: 139.9, weight: 45, type: 'gh' };

async function policzPacjentke(page) {
  const name = 'Probna Alicja';
  await wczytajWizyteWzrostowa(page, {
    name, user: { lastName: 'Probna', firstName: 'Alicja', age: 14, ageMonths: 0, sex: 'F', height: 148.5, weight: 50.5 },
    advanced: { name, data: { name, sex: 'F', currentAgeMonths: 168, currentHeight: 148.5, currentWeight: 50.5,
      measurements: [{ ageMonths: 132, height: 123.9, weight: 35 }] } }, ghTherapyPoints: [PUNKT_GH],
  });
  await page.waitForFunction(
    () => Number(window.advancedGrowthData && window.advancedGrowthData.growthVelocityGapM) === 11,
  );
}

const linie = (page) => page.evaluate(() => String(window.generateMetabolicSummary() || '')
  .split('\n').map((t) => t.trim()).filter(Boolean));

// Identyfikator zapisanego pacjenta — czytany w JEDNYM kroku i z ponawianiem.
//
// Rozbicie na „poczekaj, aż lista ma jeden wpis" i osobny odczyt `[0].patientId` to wyścig:
// między tymi dwoma wywołaniami sejf potrafi jeszcze raz sięgnąć do IndexedDB i przez chwilę
// oddać pustą listę. Pod obciążeniem trafiało to prosto w odczyt — „Cannot read properties of
// undefined (reading 'patientId')". Złapane przy zrównoleglaniu zestawu; wyścig był tu od
// początku, tylko jeden wątek nigdy go nie przegrywał.
async function idZapisanegoPacjenta(page) {
  let id = null;
  await expect
    .poll(
      async () => {
        id = await page.evaluate(async () => {
          const lista = await window.VildaVault.listPatients();
          return Array.isArray(lista) && lista.length === 1 && lista[0] ? lista[0].patientId : null;
        });
        return typeof id === 'string' && id.length > 0;
      },
      { message: 'sejf ma dokładnie jednego zapisanego pacjenta' },
    )
    .toBe(true);
  return id;
}

async function zapiszIOtworzKarte(page) {
  const pid = await idZapisanegoPacjenta(page);
  const zapis = page.locator('#vhomeGabinetHeader').getByRole('button', { name: 'Zapisz zmiany', exact: true });
  await zapis.click();
  await page.waitForFunction(id => {
    const state = window.VildaHomeEncounter.state(id);
    return state.mode === 'browse' && !state.busy;
  }, pid);
  await openPatientOverview(page, pid);
  const kafelek = page.locator('#vhomePatientOverview .vhv-tile');
  await expect(kafelek).toBeVisible();
  await expect(kafelek, 'kafelek Karty pacjenta niesie liczbę z punktu terapii').toContainText('+2,5');
}

test.describe('Punkty terapii GH wracają do historii po wczytaniu pacjenta', () => {
  test('„Odtwórz zapis”: tempo liczy się z punktu terapii, a nie sprzed trzech lat', async ({ page }) => {
    await otworz(page);
    await policzPacjentke(page);
    await zapiszIOtworzKarte(page);

    await openVisitAnalysis(page, 'restore');
    await expect(page.locator('#height'), 'odtworzenie przywraca ostatni pomiar').toHaveValue('148.5');

    await page.waitForFunction(
      () => Number(window.advancedGrowthData && window.advancedGrowthData.growthVelocityGapM) === 11,
      undefined,
      { timeout: 15_000 },
    );
    const wiersz = await page.evaluate(() => Array.from(
      document.querySelectorAll('#advMeasurements .measure-row[data-gh-sync="true"]'),
    ).map((r) => r.querySelector('.adv-height')?.value));
    expect(wiersz, 'wiersz punktu terapii wrócił do historii').toEqual(['139.9']);

    const l = await linie(page);
    const tempo = l.find((t) => /tempo wzrastania/i.test(t));
    expect(tempo, 'tempo z ostatnich 11 mies., nie średnia z trzech lat').toContain('9,4 cm/rok');
    expect(tempo).not.toMatch(/obliczono jako średnią/);
    const hv = l.find((t) => /^SDS tempa/.test(t));
    expect(hv, 'zdanie o SDS tempa jest, bez odświeżania strony').toBeTruthy();
    expect(hv).toContain('+2,5');
    expect(hv).not.toMatch(/nie policzono/);

    // Zgłoszenie właściciela po pierwszej wersji poprawki: w formularzu głównym zostawał
    // przycisk „Odtwórz zapisany stan", który po odtworzeniu nie ma już czego odtwarzać
    // (klik powtarzał tę samą operację, więc na ekranie nic się nie zmieniało). Powodem był
    // porządek wywołań: mostek punktów terapii startował PRZED tym, jak odtworzenie chowa
    // ten przycisk, więc zapamiętywał go jako widoczny i po imporcie przywracał. Odczekanie
    // jest tu celowe — import kończy się asynchronicznie i to właśnie jego koniec pokazywał
    // przycisk z powrotem.
    await page.waitForTimeout(1500);
    await expect(
      page.locator('#restoreStateBtn'),
      'po odtworzeniu nie ma po co proponować odtworzenia jeszcze raz',
    ).toBeHidden();
  });

  test('„Nowy pomiar”: punkt terapii zostaje w historii, nie trzeba rozwijać karty', async ({ page }) => {
    await otworz(page);
    await policzPacjentke(page);
    await zapiszIOtworzKarte(page);

    // Druga gałąź modalu. Tu tempo policzy się z ostatniej wizyty (moduł dokłada ją do
    // historii), więc mierzymy to, co na tej ścieżce naprawdę ginęło: sam wiersz punktu
    // terapii. Bez niego wykres, trajektoria i prognozy widzą pacjentkę bez roku leczenia.
    await openVisitAnalysis(page, 'new');
    await expect
      .poll(() => page.evaluate(() => Array.from(
        document.querySelectorAll('#advMeasurements .measure-row[data-gh-sync="true"]'),
      ).map((r) => r.querySelector('.adv-height')?.value)), { timeout: 15_000 })
      .toEqual(['139.9']);
  });
});
