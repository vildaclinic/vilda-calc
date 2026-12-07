import { navigateAsFictionalAccount } from '../support/unlock-fictional-account.mjs';
import { expect, test } from '../support/test-czas.mjs';
import { czekajNaOdtworzenieSesji } from '../support/sesja-czekanie.mjs';

// P-DOCPRO-POKWITANIE (zgłoszenie właściciela 2026-09-14) — DocPro ma kartę „Zaawansowane
// obliczenia wzrostowe", ale nie miał ANI JEDNEGO pola pokwitaniowego. Pierwsza poprawka
// brała etap i jądra z rekordu. P-TOZSAMOSC (2026-09-15): właściciel zobaczył, że tempo na
// docpro nadal liczy wg wieku kostnego (rekord nie zawsze dochodzi, np. po przejściu ze strony
// głównej bez `vilda:patient-loaded`) i zlecił IDENTYCZNY formularz główny — docpro ma dziś ten
// sam panel „Dane pokwitaniowe". Reguła „pole albo rekord" zostaje dla stron bez panelu.
//
// Ten plik mierzy to, czego nie da się zmierzyć testem jednostkowym: czy wartości z rekordu
// naprawdę dochodzą do KARTY, a nie tylko do modułu statusu. Obserwujemy zatwierdzony
// wynik karty (`window.advancedGrowthData`), a nie stan pośredni.
//
// Test zakłada WŁASNE, fikcyjne konto sejfu w efemerycznym profilu przeglądarki. Nie dotyka
// żadnego prawdziwego sejfu ani prawdziwych danych. Wszystkie dane są jednoznacznie fikcyjne.
test.use({ serviceWorkers: 'block' });

const HASLO = 'E2e#DocProPokwit!26a';

const REKORD = {
  name: 'Fikcyjny Dokprowy',
  user: {
    firstName: 'Dokprowy', lastName: 'Fikcyjny', sex: 'M',
    age: 12, ageMonths: 0, height: 141, weight: 34, tannerStage: '5',
    pubertyAssessment: { version: 1, sex: 'M', observations: {
      G: { stage: 3, observedAtISO: '2026-06-17', ageMonths: 144, source: 'fictional-exam' },
      Th: null, P: null,
    } },
  },
  // Sekcja faktów trwałych — rekord ma ją niezależnie od „stanu na dziś". Dzięki niej
  // testy mogą poczekać na odczyt z sejfu tym samym sposobem przed zmianą i po niej.
  puberty: { onsetAgeYears: 11 },
  advanced: {
    name: 'Fikcyjny Dokprowy',
    boneAgeYears: 10.5, motherHeight: 163, fatherHeight: 180,
    testicularVolume: '4to6', familyDelayedPuberty: 'yes', growthExclusion: 'no',
    data: {
      measurements: [
        { ageMonths: 120, ageYears: 10, height: 132, weight: 29 },
        { ageMonths: 144, ageYears: 12, height: 141, weight: 34 },
      ],
    },
  },
};

async function otworzZKontem(page, url) {
  await page.addInitScript(() => {
    try {
      window.localStorage.setItem('vilda-terms-accepted-v1',
        JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() }));
    } catch (_) { /* brak storage — pomiń */ }
  });
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.VildaVault));
  await page.evaluate(
    async (pw) => window.VildaVault.createUser(pw, { label: 'e2e', iterations: 10000 }), HASLO,
  );
  await navigateAsFictionalAccount(page, HASLO, () => page.reload({ waitUntil: 'load' }));
  await page.waitForFunction(() => Boolean(window.VildaVault) && window.VildaVault.isUnlocked());
  await page.waitForFunction(() => typeof window.applyLoadedData === 'function'
    && typeof window.collectUserData === 'function');
  // Startowe odtworzenie sesji karty idzie dwie klatki po DOMContentLoaded i woła
  // applyLoadedData z migawką — wczytany pacjent i zmienione pola nie mogą go wyprzedzić.
  await czekajNaOdtworzenieSesji(page);
}

/* Wczytanie pacjenta dokładnie tą drogą, którą chodzi Karta Pacjenta: rekord ląduje w sejfie,
   formularz dostaje payload, a moduł źródłowy budzi się na `vilda:patient-loaded`. */
async function wczytajPacjenta(page) {
  const pid = await page.evaluate(async (r) => {
    const zapis = await window.VildaVault.savePatient(JSON.parse(JSON.stringify(r)), { dedup: false });
    window.applyLoadedData(JSON.parse(JSON.stringify(r)));
    document.dispatchEvent(new CustomEvent('vilda:patient-loaded',
      { detail: { patientId: zapis.patientId } }));
    return zapis.patientId;
  }, REKORD);
  // Odczyt z sejfu jest asynchroniczny — czekamy, aż moduł źródłowy zapamięta rekord.
  // Czekamy na sekcję faktów trwałych, nie na nową pamięć stanu: drugi test ma być
  // strażnikiem BRAKU zmiany na stronie głównej, więc musi dać się uruchomić także
  // przeciw wersji sprzed tej poprawki.
  await page.waitForFunction(() => Boolean(window.VildaPubertySource
    && window.VildaPubertySource.zKartyPacjenta()));
  if (new URL(page.url()).pathname === '/index.html') {
    await expect(page.locator('#vildaLoadChoiceModal')).toBeVisible();
    await page.locator('#vildaLcmNew').click();
    await expect(page.locator('#vildaLoadChoiceModal')).toHaveCount(0);
  }
  return pid;
}

const gonadal = (page, n) => page.locator('.vpa-segments [data-puberty-axis="G"][data-puberty-stage="' + (n ?? '') + '"]');

function policz(page) {
  return page.evaluate(() => {
    window.calculateGrowthAdvanced();
    const a = window.advancedGrowthData || {};
    return {
      testicularVolume: a.testicularVolume,
      familyDelayedPuberty: a.familyDelayedPuberty,
      growthExclusion: a.growthExclusion,
      profilJest: Boolean(a.pubertyProfile),
    };
  });
}

test('docpro.html: wspólny panel zachowuje G i jądra, karta korzysta z jawnej oceny G', async ({ page }) => {
  test.setTimeout(120_000);
  await otworzZKontem(page, '/docpro.html');

  // P-TOZSAMOSC (zlecenie właściciela 2026-09-15): docpro ma TEN SAM panel „Dane pokwitaniowe",
  // co strona główna — formularz główny obu stron jest identyczny. Reguła „pole albo rekord"
  // zostaje (tests/unit/docpro-dziedziczy-pokwitanie.test.mjs) jako zabezpieczenie dla stron
  // bez panelu; tutaj mierzymy, że pole naprawdę jest i naprawdę wygrywa.
  const polaIstnieja = await page.evaluate(() => ['tannerStage', 'advTesticularVolume', 'tannerToggleBtn',
    'pubertyOnsetAge', 'pubertyCdgp'].map((id) => Boolean(document.getElementById(id))));
  expect(polaIstnieja).toEqual([true, true, true, true, true]);

  await wczytajPacjenta(page);

  const pola = await page.evaluate(() => ({
    etap: document.getElementById('tannerStage').value,
    jadra: document.getElementById('advTesticularVolume').value,
    onset: document.getElementById('pubertyOnsetAge').value,
    panelOtwarty: document.getElementById('tannerStageWrap').style.display !== 'none',
    przycisk: document.getElementById('tannerToggleBtn').textContent,
  }));
  expect(pola.etap, 'stary numer zachowany wyłącznie do zgodności importu').toBe('5');
  await expect(page.locator('#tannerStage')).toBeHidden();
  expect(await page.evaluate(() => window.VildaPubertyAssessmentState.read().assessment.observations.G.stage)).toBe(3);
  expect(pola.jadra).toBe('4to6');
  expect(pola.onset, 'fakt trwały z sekcji puberty').toBe('11');
  // P-PANEL-ZWINIETY (decyzja właściciela 2026-09-16): panel zostaje zwinięty także z danymi.
  expect(pola.panelOtwarty, 'panel nie odsłania się sam').toBe(false);
  expect(pola.przycisk, 'przycisk sygnalizuje wpisane dane').toBe('+ Dane pokwitaniowe (wpisane)');

  const status = await page.evaluate(() => window.VildaPubertalStatus.dane({ plec: 'M', wiekLat: 12 }));
  expect(status.etap).toBe(3);
  expect(status.etapZrodlo, 'zapisana jawna G pozostaje wcześniejszą oceną; odczyt nie potwierdza jej na nowo').toBe('rekord');
  expect(status.jadra).toBe('4to6');

  const wynik = await policz(page);
  expect(wynik.testicularVolume, 'karta dostaje objętość jąder').toBe('4to6');
  expect(wynik.familyDelayedPuberty, 'wywiad rodzinny nadal z rekordu (pola nie ma w formularzu głównym)').toBe('yes');
  expect(wynik.growthExclusion).toBe('no');
  expect(wynik.profilJest, 'profil pokwitania powstaje, a nie jest pomijany').toBe(true);
});

test('index.html: pole opróżnione przez lekarza nadal wygrywa z rekordem', async ({ page }) => {
  test.setTimeout(120_000);
  await otworzZKontem(page, '/index.html');

  // Kontrola pozytywna: na stronie głównej te pola istnieją.
  const polaIstnieja = await page.evaluate(() => ['tannerStage', 'advTesticularVolume',
    'advFamilyDelayedPuberty', 'advGrowthExclusion'].map((id) => Boolean(document.getElementById(id))));
  expect(polaIstnieja).toEqual([true, true, true, true]);

  await wczytajPacjenta(page);

  await page.locator('#tannerToggleBtn').click();
  await gonadal(page, null).click();
  await page.evaluate(() => {
    for (const id of ['advTesticularVolume', 'advFamilyDelayedPuberty',
      'advGrowthExclusion']) {
      const el = document.getElementById(id);
      if (el) { el.value = ''; el.dispatchEvent(new Event('change', { bubbles: true })); }
    }
  });

  const status = await page.evaluate(() => window.VildaPubertalStatus.dane({ plec: 'M', wiekLat: 12 }));
  expect(status.etap, 'nieocenione G wygrywa ze starszym rekordem i ogólnym Tannerem').toBeNull();
  expect(await page.evaluate(() => window.collectUserData().user.pubertyAssessment.observations.G)).toBeNull();
  await expect(page.locator('#tannerStage')).toHaveValue('5');
  expect(status.jadra).toBe('');

  const wynik = await policz(page);
  expect(wynik.testicularVolume, 'rekord nie wskrzesza wyczyszczonego pola').toBe('');
  expect(wynik.familyDelayedPuberty).toBe('');
  expect(wynik.growthExclusion).toBe('');
});
