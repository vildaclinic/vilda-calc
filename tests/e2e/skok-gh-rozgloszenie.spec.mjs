import { expect, test } from '../support/test-czas.mjs';

// P-NOTATKI rata 3d — skok z monitora GH do punktu pacjenta, na PRAWDZIWYM docpro.html.
//
// G27c: skok ustawiał `location.hash` własnego okna. Zmierzone, że ustawienie hasha na wartość,
//       którą hash JUŻ ma, nie wywołuje `hashchange` — drugi skok w obrębie dokumentu był więc
//       bezczynny, a zamiar wisiał w sessionStorage do wygaśnięcia (60 s).
// G27b: skok wczytywał pacjenta i nic o tym nie mówił — 19 aktywnych na docpro nasłuchów
//       `vilda:patient-loaded` zostawało przy poprzednim dziecku.
//
// 5a (P-GH-DO-KARTY, decyzje E5 9 i 5A 8–9): skok z notatki do punktu GH nie prowadzi już do DocPro — bez zamiaru
// `vilda:gh-jump`, bez sessionStorage, bez nawigacji i bez wczytania pacjenta do formularza. Przycisk notatki
// z punktem to „↗ Pokaż punkt leczenia”; skok otwiera Kartę pacjenta na „Leczeniu” (w samodzielnym docpro.html — Karta
// w oknie; w Gabinecie „Punkty leczenia” z podświetlonym wierszem sprawdza gh-docpro-tylko-odczyt.spec.mjs). G27b
// i G27c pilnują więc teraz, że skok niczego nie wczytuje (formularz i wszystkie nasłuchy zostają spójnie przy
// poprzednim dziecku, nie ma czego rozgłaszać), nie zostawia zamiaru, nie pyta i działa także drugi raz w tym samym
// dokumencie.
//
// Dane wyłącznie fikcyjne, własne konto sejfu w efemerycznym profilu przeglądarki.
test.use({ serviceWorkers: 'block' });

const HASLO = 'E2e#SkokGH!26a';

async function otworzZKontem(page) {
  await page.addInitScript(() => {
    try {
      window.localStorage.setItem('vilda-terms-accepted-v1',
        JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() }));
    } catch { /* brak storage — pomiń */ }
  });
  await page.goto('/docpro.html', { waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.VildaVault));
  await page.evaluate(
    async (pw) => window.VildaVault.createUser(pw, { label: 'e2e', iterations: 10000 }),
    HASLO,
  );
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.VildaVault) && window.VildaVault.isUnlocked());
  await page.waitForFunction(() => !document.documentElement.classList.contains('vilda-auth-locked'));
  await page.waitForFunction(() => typeof window.applyLoadedData === 'function' && Boolean(window.VildaAuthUI));
  await page.waitForTimeout(1200);
}

const zalozPacjenta = (page, dane) => page.evaluate(async (d) => {
  const w = await window.VildaVault.savePatient({
    name: `${d.lastName} ${d.firstName}`,
    user: {
      lastName: d.lastName, firstName: d.firstName, sex: 'M',
      age: d.age, ageMonths: 0, height: d.height, weight: d.weight,
    },
  }, { dedup: false });
  return w.patientId;
}, dane);

// Notatka, która renderuje przycisk skoku do punktu („↗ Pokaż punkt leczenia” od 5a): leczenie w mg/kg/d + ghPointId.
const zalozNotatkeGH = (page, patientId, ghPointId) => page.evaluate(async (d) => {
  const w = await window.VildaVault.savePatientNote({
    patientId: d.patientId, title: 'Somatropina', body: 'Dawka kontrolna.',
    category: 'treatment', ghPointId: d.ghPointId,
    // `action` jest obowiązkowe — bez niego sejf odrzuca cały obiekt `medication`,
    // a wtedy arkusz w ogóle nie renderuje przycisku skoku (zmierzone).
    medication: { name: 'Somatropina', action: 'start', doseUnit: 'mg/kg/d', doseNum: 0.03 },
  });
  const lista = await window.VildaVault.listPatientNotesForPatient(d.patientId);
  return lista.find((n) => n.id === w.id) || null;
}, { patientId, ghPointId });

/* Zwykłe wczytanie tak, jak robi to zakładka Pacjenci: rekord do formularza + vilda:patient-loaded. Opcjonalny
   znacznik skipLoadChoice wysyła dziś skok do leczenia otyłości w DocPro (gh_therapy_monitor.js). */
const zwykleWczytanie = (page, patientId, { skipLoadChoice = false } = {}) => page.evaluate(async ({ pid, skip }) => {
  const p = await window.VildaVault.getPatient(pid);
  const snap = p.snapshots[0];
  window.applyLoadedData(snap.payload);
  document.dispatchEvent(new CustomEvent('vilda:patient-loaded', {
    detail: {
      patientId: pid, savedAtISO: snap.savedAtISO || null, snapshotCount: p.snapshotCount || 1, source: 'pick',
      ...(skip ? { skipLoadChoice: true } : {}),
    },
  }));
}, { pid: patientId, skip: skipLoadChoice });

async function wczytaj(page, patientId) {
  await zwykleWczytanie(page, patientId);
  await page.waitForFunction((pid) => window._vildaCurrentPatientId === pid, patientId);
  await page.waitForTimeout(1500); // kaskada zerowania pól i modal „Co chcesz zrobić?"
  await zamknijModalWyboru(page);
}

// Modal „Co chcesz zrobić?" po ZWYKŁYM wczytaniu jest oczekiwany — wybieramy „Nowy pomiar",
// żeby nie blokował kliknięć w dalszej części scenariusza.
async function zamknijModalWyboru(page) {
  const jest = await page.evaluate(() => Boolean(document.getElementById('vildaLcmNew')));
  if (!jest) return;
  await page.evaluate(() => document.getElementById('vildaLcmNew').click());
  await page.waitForTimeout(400);
}

const nasluchuj = (page) => page.evaluate(() => {
  window.__skokZdarzenia = [];
  document.addEventListener('vilda:patient-loaded', (e) => {
    window.__skokZdarzenia.push({
      patientId: e.detail && e.detail.patientId,
      source: e.detail && e.detail.source,
      skipLoadChoice: Boolean(e.detail && e.detail.skipLoadChoice),
      name: e.detail && e.detail.name,
    });
  });
});

/* Otwiera arkusz notatki i klika prawdziwy przycisk skoku. 5a (E5 9): notatka z punktem ma „↗ Pokaż punkt leczenia”
   (dawne „↗ Trend dawki / punkt GH” zostaje tylko przy notatce bez punktu, 5A 9). */
async function skocz(page, patientId, note) {
  await page.evaluate((d) => window.VildaAuthUI.showPatientNoteEditor({
    patientId: d.patientId, note: d.note,
  }), { patientId, note });
  const przycisk = page.locator('.vilda-pne button', { hasText: 'Pokaż punkt leczenia' });
  await expect(przycisk, 'przycisk skoku jest w arkuszu notatki').toBeVisible();
  await expect(przycisk).toHaveText('↗ Pokaż punkt leczenia');
  await przycisk.click();
}

/* 5a (E5 9): poza Gabinetem skok kończy się w Karcie pacjenta w oknie, na zakładce „Leczenie”. Co pokazuje tam karta GH
   („Analiza” ze wskazaniem punktu albo bursztynowa linia — poprawka 15, decyzja właściciela 5A14 15), sprawdza
   gh-skok-karta-bez-gabinetu.spec.mjs; ten plik pilnuje samego otwarcia Karty bez wczytania i rozgłoszenia. */
async function oczekujKarty(page, nazwa) {
  const karta = page.locator('.vilda-auth-card[role="dialog"]')
    .filter({ has: page.getByRole('heading', { name: 'Karta pacjenta', level: 2, exact: true }) });
  await expect(karta, `skok otworzył Kartę pacjenta: ${nazwa}`).toBeVisible({ timeout: 30_000 });
  await expect(karta).toContainText(nazwa);
  await expect(karta.locator('.vilda-patient-tabs .vilda-patient-tab[data-tab="leczenie"]'), 'Karta na „Leczeniu”')
    .toHaveClass(/\bvilda-patient-tab--active\b/, { timeout: 30_000 });
  await expect(karta.locator('.vilda-patient-tab-content[data-tab="leczenie"]')).toBeVisible();
  await expect(page.locator('.vilda-pne'), 'arkusz notatki zamknięty').toHaveCount(0);
  return karta;
}

const stan = (page) => page.evaluate(() => ({
  biezacy: window._vildaCurrentPatientId || null,
  sesja: (() => { try { return window.sessionStorage.getItem('vildaCurrentPatientId'); } catch { return null; } })(),
  modalWyboru: Boolean(document.getElementById('vildaLoadChoiceModal')),
  guard: Boolean(document.querySelector('.vug')),
  zamiar: (() => { try { return window.sessionStorage.getItem('vilda:gh-jump'); } catch { return null; } })(),
  // 5a: skok nie zapisuje żadnego zamiaru skoku w sessionStorage (pod żadnym kluczem).
  zamiary: (() => { try { return Object.keys(window.sessionStorage).filter((k) => /gh-?jump|ghJump/i.test(k)); } catch { return []; } })(),
  zdarzenia: window.__skokZdarzenia || [],
  hash: String(location.hash || ''),
  sciezka: String(location.pathname || ''),
  imie: (document.getElementById('firstName') || {}).value || '',
}));

test('G27b/G27c (od 5a) — skok otwiera Kartę pacjenta, niczego nie wczytuje ani nie rozgłasza i nie pyta o nic', async ({ page }) => {
  await otworzZKontem(page);
  const idA = await zalozPacjenta(page, { lastName: 'Testowa', firstName: 'Aniela', age: 8, height: 126, weight: 25 });
  const idB = await zalozPacjenta(page, { lastName: 'Probny', firstName: 'Bartosz', age: 11, height: 141, weight: 36 });
  const notatkaB = await zalozNotatkeGH(page, idB, 'gh-fikcja-b1');
  expect(notatkaB, 'notatka leczenia dla B').toBeTruthy();

  await wczytaj(page, idA);
  const przed = await stan(page);
  expect(przed.biezacy, 'warunek wstępny: w DocPro wczytana A').toBe(idA);
  await nasluchuj(page);
  await skocz(page, idB, notatkaB);

  // 5a (E5 9): skok kończy się w Karcie pacjenta B na „Leczeniu” — nie w DocPro. Odczekujemy 2,5 s, żeby wyszło także
  // spóźnione (asynchroniczne) wczytanie albo rozgłoszenie.
  await oczekujKarty(page, 'Probny Bartosz');
  await page.waitForTimeout(2500);
  const po = await stan(page);
  expect(po.biezacy, '5a: skok nie wczytuje B do DocPro — bieżąca zostaje A').toBe(idA);
  expect(po.sesja, 'sessionStorage też nadal wskazuje A (rata 1)').toBe(idA);
  expect(po.imie, 'formularz DocPro nadal z A').toBe('Aniela');
  expect(po.zamiar, 'brak zamiaru skoku vilda:gh-jump').toBeNull();
  expect(po.zamiary, '5a: skok nie zapisuje zamiaru w sessionStorage').toEqual([]);
  expect(po.modalWyboru, 'modal „Co chcesz zrobić?" się nie pojawia').toBe(false);
  expect(po.guard, 'brak blokującego dialogu niezapisanych zmian').toBe(false);
  expect({ hash: po.hash, sciezka: po.sciezka }, '5a: skok bez nawigacji').toEqual({ hash: przed.hash, sciezka: przed.sciezka });

  // G27b od 5a: nic się nie wczytało, więc nasłuchy vilda:patient-loaded zostają (spójnie) przy A — nie ma czego rozgłaszać.
  expect(po.zdarzenia, '5a: skok nie rozgłasza vilda:patient-loaded').toEqual([]);
});

test('G27c — drugi skok z tego samego dokumentu też dochodzi do skutku', async ({ page }) => {
  // Sedno znaleziska: hash był już „#/docpro", więc jego ponowne ustawienie nie wywoływało
  // hashchange i drugi skok był bezczynny. Od 5a skok jest wywołaniem w pamięci (bez hasha) — drugi skok
  // w tym samym dokumencie musi tak samo otworzyć Kartę, tym razem pacjenta C. C nie jest wczytany w DocPro (tam A),
  // więc gdyby drugi skok jednak wczytywał pacjenta, zmieniłyby się bieżący pacjent, sesja i formularz.
  await otworzZKontem(page);
  const idA = await zalozPacjenta(page, { lastName: 'Testowa', firstName: 'Aniela', age: 8, height: 126, weight: 25 });
  const idB = await zalozPacjenta(page, { lastName: 'Probny', firstName: 'Bartosz', age: 11, height: 141, weight: 36 });
  const idC = await zalozPacjenta(page, { lastName: 'Fikcyjny', firstName: 'Cezary', age: 9, height: 131, weight: 28 });
  const notatkaB = await zalozNotatkeGH(page, idB, 'gh-fikcja-b1');
  const notatkaC = await zalozNotatkeGH(page, idC, 'gh-fikcja-c1');
  expect(notatkaC, 'notatka leczenia dla C').toBeTruthy();

  await wczytaj(page, idA);
  const przed = await stan(page);
  await skocz(page, idB, notatkaB);
  await oczekujKarty(page, 'Probny Bartosz');
  const poPierwszym = await stan(page);
  expect(poPierwszym.hash, '5a: pierwszy skok nie ustawia hasha').toBe(przed.hash);
  expect(poPierwszym.sciezka, '5a: pierwszy skok nie zmienia strony').toBe(przed.sciezka);

  await nasluchuj(page);
  await skocz(page, idC, notatkaC);
  const karta = await oczekujKarty(page, 'Fikcyjny Cezary');
  await expect(karta, 'drugi skok zastąpił Kartę B Kartą C').not.toContainText('Probny Bartosz');
  await page.waitForTimeout(2500);

  const po = await stan(page);
  expect(po.zamiar, 'drugi skok też bez zamiaru vilda:gh-jump').toBeNull();
  expect(po.zamiary, '5a: drugi skok też bez zamiaru w sessionStorage').toEqual([]);
  expect({ hash: po.hash, sciezka: po.sciezka }, '5a: drugi skok też bez nawigacji').toEqual({ hash: przed.hash, sciezka: przed.sciezka });
  expect(po.biezacy, 'bieżąca nadal A — skok niczego nie wczytuje').toBe(idA);
  expect(po.sesja, 'sessionStorage nadal wskazuje A').toBe(idA);
  expect(po.imie, 'formularz DocPro nadal z A').toBe('Aniela');
  expect(po.modalWyboru, 'modal „Co chcesz zrobić?" się nie pojawia').toBe(false);
  expect(po.guard, 'brak blokującego dialogu niezapisanych zmian').toBe(false);
  expect(po.zdarzenia, 'drugi skok też niczego nie rozgłasza').toEqual([]);
});

test('G27b — bramka jest wąska: zwykłe wczytanie nadal pyta „Co chcesz zrobić?"', async ({ page }) => {
  // Kontrola pozytywna dla WĄSKOŚCI bramki: zwykłe wczytanie, bez znacznika, nadal pokazuje modal.
  // Do 5a działanie samej bramki mierzył test pierwszy (skok rozgłaszał ze znacznikiem). Od 5a skok do punktu GH
  // niczego nie wczytuje, a znacznik skipLoadChoice wysyła skok do leczenia otyłości w DocPro — więc tutaj obie strony
  // bramki: wczytanie ze znacznikiem modalu nie pokazuje (bez bramki w custom-fixes.js modal by się pojawił — przycisk
  // „Odtwórz zapis” jest po wczytaniu widoczny), to samo wczytanie bez znacznika — pokazuje.
  await otworzZKontem(page);
  const idA = await zalozPacjenta(page, { lastName: 'Testowa', firstName: 'Aniela', age: 8, height: 126, weight: 25 });
  const idB = await zalozPacjenta(page, { lastName: 'Probny', firstName: 'Bartosz', age: 11, height: 141, weight: 36 });
  const notatkaB = await zalozNotatkeGH(page, idB, 'gh-fikcja-b1');

  await wczytaj(page, idA);
  await skocz(page, idB, notatkaB);
  await oczekujKarty(page, 'Probny Bartosz');
  expect((await stan(page)).modalWyboru, 'skok modalu nie pokazuje').toBe(false);

  // Lekarz zamyka Kartę i wczytuje B zwykłą drogą.
  await page.evaluate(() => window.VildaAuthUI.hide());
  await expect(page.locator('.vilda-auth-card[role="dialog"]')).toHaveCount(0);
  await nasluchuj(page);
  await zwykleWczytanie(page, idB, { skipLoadChoice: true });
  await page.waitForFunction((pid) => window._vildaCurrentPatientId === pid, idB);
  await page.waitForTimeout(1500); // modal zwykłego wczytania pojawia się po setTimeout(0)
  const zeZnacznikiem = await stan(page);
  expect(zeZnacznikiem.zdarzenia.filter((z) => z.patientId === idB && z.skipLoadChoice), 'wczytanie ze znacznikiem rozgłoszone')
    .toHaveLength(1);
  expect(zeZnacznikiem.modalWyboru, 'znacznik skipLoadChoice wycisza modal').toBe(false);

  // To samo wczytanie BEZ znacznika — modal musi wrócić.
  await zwykleWczytanie(page, idB);
  await expect(page.locator('#vildaLcmNew'), 'zwykłe wczytanie dostaje modal jak dotąd').toBeVisible({ timeout: 10000 });
});
