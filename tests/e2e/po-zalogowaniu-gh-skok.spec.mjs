import { expect, test } from '../support/test-czas.mjs';
import { CLEAR_ACCOUNT_PASSWORD, loadPatient, openFictionalClearAccount, prepareDocProUserFlow, readyClearPage } from '../support/clear-current-state-fixture.mjs';
import { navigateAsFictionalAccount, unlockFictionalAccount } from '../support/unlock-fictional-account.mjs';

// Skok do punktu GH ze strony bez monitora (Start) na docpro.html po zimnym dokumencie (#1217) — PRAWDZIWE strony,
// dane FIKCYJNE.
//
// Karta pacjenta na samodzielnym Starcie nie ma monitora GH (gh_therapy_monitor.js jest tylko na docpro.html), więc
// przycisk punktu GH (Gr() w vilda_auth_ui.js) zapisuje zaszyfrowany zamiar „vilda:gh-jump” (VildaUiIntents) i przechodzi
// na docpro.html. Monitor zużywa zamiar po dojściu: karta „Leczenie hormonem wzrostu / IGF-1” otwarta, zakładka
// „Monitorowanie”, wiersz punktu przewinięty do widoku i podświetlony.
//
// Od #1217 klucz sejfu żyje tylko w pamięci bieżącego dokumentu. docpro.html startuje ZABLOKOWANY i bez pacjenta,
// a zamiar leży wtedy w zaszyfrowanej kopercie karty. Po zalogowaniu lekarza vilda:tab-work-restored zwraca zamiar
// i pacjenta karty (pola formularza jeszcze puste), a odroczone odtworzenie sesji głównej i układu DocPro kończy się
// sekundy później, zdarzeniem vilda:main-session-restored. Nie ma vilda:patient-loaded ani hashchange, a
// auth-boot-settled i start strony minęły na zablokowanym dokumencie. Bez poprawki zamiar wisiał więc niezużyty,
// a karta GH zostawała zamknięta.
// Przy bardzo szybkim logowaniu skok lądował przed odtworzeniem, które go cofało (karta znów zamknięta, zamiar zużyty).
// Na audyt pacjent i pola były w dokumencie od początku, a zamiar zużywał się zaraz po pierwszym odtworzeniu.
//
// Ten plik przypina zachowanie z audyt po zimnym zalogowaniu:
//
//   1. Skok dochodzi do skutku po kilku sekundach na zablokowanym dokumencie: karta GH widoczna, zakładka
//      „Monitorowanie” wybrana, wiersz punktu w widoku, zamiar zużyty — i tak zostaje, nic go później nie cofa.
//   2. Pacjentka wczytana przez lekarza 2 s po zalogowaniu zostaje (5 s obserwacji): skok nie wraca.
//   3. Obrona dodatkowa (poprawka 3): zamiar skoku do INNEJ pacjentki, który przetrwał do wczytania pacjentki przez
//      lekarza, jest wycofywany, a nie wykonywany. Na audyt zamiar nie przeżywa dojścia na DocPro, więc ten stan nie
//      ma tam odpowiednika; test buduje go jawnie na żywym dokumencie DocPro.
//
// Lekarz loguje się po chwili, nie natychmiast: natychmiastowe logowanie programowe ukrywa błędy kolejności zdarzeń.
// Skok nie otwiera okien (ani natywnych, ani „Co chcesz zrobić?”), nie zapisuje i nie oznacza danych jako zmienionych.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' });
test.describe.configure({ timeout: 240_000 });

const ZABLOKOWANY_MS = 3000;
const PUNKT = {
  id: 'skok-gh-po-zalogowaniu-1', type: 'start', ageYears: 8, ageMonths: 6, height: 127, weight: 25,
  dose: 0.033, doseUnit: 'mg/kg/d', doseAbs: 0.8, drug: 'Omnitrope 5 mg', program: 'SNP',
};
const PACJENTKA_SKOKU = {
  version: 1, name: 'Fikcyjna Ola Skokowa',
  user: { lastName: 'Fikcyjna', firstName: 'Ola Skokowa', sex: 'F', age: 9, ageMonths: 0, height: 131, weight: 27 },
  ghTherapyPoints: [PUNKT],
};
const PACJENTKA_WYBRANA = {
  version: 1, name: 'Fikcyjna Ewa Wybrana',
  user: { lastName: 'Fikcyjna', firstName: 'Ewa Wybrana', sex: 'F', age: 7, ageMonths: 0, height: 120, weight: 22 },
};

const zapiszPacjenta = (page, rekord) =>
  page.evaluate(async rec => (await window.VildaVault.savePatient(rec, { dedup: false })).patientId, rekord);

const stan = page => page.evaluate(() => ({
  zablokowany: document.documentElement.classList.contains('vilda-auth-locked'),
  pacjent: sessionStorage.getItem('vildaCurrentPatientId') || null,
  zamiar: sessionStorage.getItem('vilda:gh-jump'),
  waga: document.getElementById('weight')?.value ?? null,
  zapis: window.VildaSaveStatusIndicator?.getState?.() ?? null,
}));

const wierszPunktu = page => page.locator('#ghTherapyTbody tr').filter({ has: page.locator(`[data-id="${PUNKT.id}"]`) });

async function skokWyladowal(page) {
  await expect(page.locator('#ghIgfTherapyCard'), 'karta GH otwarta').toBeVisible();
  await expect(page.locator('#ghTabMonBtn'), 'zakładka „Monitorowanie” wybrana').toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('#ghTabMonPanel'), 'panel „Monitorowanie” widoczny').toBeVisible();
  await expect(wierszPunktu(page), 'wiersz punktu w widoku').toBeInViewport();
}

// Ta sama sekwencja co Gr() w vilda_auth_ui.js na samodzielnej stronie bez monitora GH: zamiar „gh-jump” zatwierdzony
// przez VildaUiIntents w zakresie wywołującego, potem pełne przejście na docpro.html. Nawigacja rusza w osobnym zadaniu,
// żeby wynik oceny wrócił przed zniszczeniem dokumentu; zamiar jest wtedy już zapisany.
async function skokZeStartu(page, patientId) {
  const wynik = await page.evaluate(async ({ patientId, ghPointId }) => {
    const transport = window.VildaUiIntents;
    const scope = transport.captureCallerScope();
    try {
      const receipt = await transport.prepare('gh-jump', { patientId, ghPointId, ts: Date.now() }, scope);
      if (!receipt.current()) { receipt.discardExact(); return { zapisany: false }; }
      const monitor = typeof window.refreshGHTherapyMonitor === 'function';
      setTimeout(() => { window.location.href = 'docpro.html'; }, 0);
      return { zapisany: true, monitor };
    } finally { scope.dispose(); }
  }, { patientId, ghPointId: PUNKT.id });
  expect(wynik, 'zamiar zapisany na stronie bez monitora GH').toEqual({ zapisany: true, monitor: false });
  await page.waitForURL(/\/docpro\.html$/);
  await page.waitForLoadState('load');
  await page.waitForFunction(() => window.VildaAuthUI?.isBootReady?.(), null, { polling: 100 });
}

// Konto PRO, pacjentka z punktem GH wczytana w karcie. W DocPro lekarz otwiera i zamyka kartę GH (układ DocPro
// zapamiętuje kartę zamkniętą — to ten zapis odtwarzanie po zalogowaniu przywraca), potem wraca na Start
// i stamtąd skacze do punktu. Po dojściu: kilka sekund na zablokowanym dokumencie, potem logowanie.
async function skokPoZalogowaniu(page, context) {
  const okna = [];
  page.on('dialog', dialog => { okna.push(dialog.message()); dialog.dismiss().catch(() => {}); });
  const { owner } = await openFictionalClearAccount(page, context, { pro: true });
  const patientId = await zapiszPacjenta(owner, PACJENTKA_SKOKU);
  await loadPatient(owner, patientId, 'restore');
  const userId = await page.evaluate(() => window.VildaVault.getCurrentUser().userId);

  await navigateAsFictionalAccount(page, CLEAR_ACCOUNT_PASSWORD, () => page.goto('/docpro.html', { waitUntil: 'load' }));
  await readyClearPage(page);
  await prepareDocProUserFlow(page);
  await page.waitForTimeout(1500);
  await page.locator('#toggleIgfTests').click();
  await expect(page.locator('#ghIgfTherapyCard')).toBeVisible();
  await page.waitForTimeout(800);
  await page.locator('#toggleIgfTests').click();
  await expect(page.locator('#ghIgfTherapyCard')).toBeHidden();
  await page.waitForTimeout(2500);

  await navigateAsFictionalAccount(page, CLEAR_ACCOUNT_PASSWORD, () => page.goto('/index.html', { waitUntil: 'load' }));
  await readyClearPage(page);
  await page.waitForTimeout(1500);
  await skokZeStartu(page, patientId);

  // Zablokowany dokument nie zna pacjenta, a zamiar jest jeszcze w zaszyfrowanej kopercie karty.
  expect(await stan(page)).toMatchObject({ zablokowany: true, pacjent: null, zamiar: null });
  await page.waitForTimeout(ZABLOKOWANY_MS);
  await unlockFictionalAccount(page, CLEAR_ACCOUNT_PASSWORD, userId);
  await readyClearPage(page);
  return { patientId, okna };
}

test.describe('skok do punktu GH ze Startu na DocPro po zalogowaniu (#1217)', () => {
  test('skok dochodzi do skutku po kilku sekundach na zablokowanym dokumencie: karta GH, „Monitorowanie”, wiersz punktu w widoku, zamiar zużyty', async ({ page, context }) => {
    const { patientId, okna } = await skokPoZalogowaniu(page, context);

    await expect.poll(async () => (await stan(page)).zamiar, { message: 'zamiar skoku zużyty po zalogowaniu', timeout: 15_000 })
      .toBeNull();
    await skokWyladowal(page);
    expect(await stan(page)).toMatchObject({ pacjent: patientId, waga: '27' });

    // Nic później nie cofa lądowania (odtworzenie sesji głównej i układu DocPro jest już za nami).
    await page.waitForTimeout(3000);
    await skokWyladowal(page);
    const po = await stan(page);
    expect(po).toMatchObject({ pacjent: patientId, zamiar: null, waga: '27' });
    expect(po.zapis, 'skok nie oznacza danych jako zmienionych').not.toBe('dirty');
    expect(okna, 'bez okien natywnych').toEqual([]);
    await expect(page.locator('.vug-backdrop'), 'bez okna strażnika niezapisanych zmian').toHaveCount(0);
  });

  test('pacjentka wczytana przez lekarza 2 s po zalogowaniu zostaje: skok nie przywraca pacjentki skoku', async ({ page, context }) => {
    const { patientId, okna } = await skokPoZalogowaniu(page, context);
    await page.waitForTimeout(2000);

    const wybrana = await zapiszPacjenta(page, PACJENTKA_WYBRANA);
    await loadPatient(page, wybrana, 'restore');
    for (let ms = 0; ms <= 5000; ms += 1000) {
      expect(await stan(page), `+${ms} ms po wczytaniu wybranej pacjentki`).toMatchObject({ pacjent: wybrana, zamiar: null, waga: '22' });
      if (ms < 5000) await page.waitForTimeout(1000);
    }
    await expect(page.locator('#vildaPatientValue'), 'chip pacjenta: wybrana pacjentka').toHaveText('Fikcyjna Ewa Wybrana');
    expect(await page.evaluate(id => window._vildaCurrentPatientId === id, patientId), 'pacjentka skoku nie wraca').toBe(false);
    expect(okna, 'bez okien natywnych').toEqual([]);
  });

  test('zamiar skoku do innej pacjentki, który przetrwał do wczytania pacjentki przez lekarza, jest wycofywany', async ({ page, context }) => {
    const okna = [];
    page.on('dialog', dialog => { okna.push(dialog.message()); dialog.dismiss().catch(() => {}); });
    const { owner } = await openFictionalClearAccount(page, context, { path: '/docpro.html', pro: true });
    const pacjentkaSkoku = await zapiszPacjenta(owner, PACJENTKA_SKOKU);
    const wybrana = await zapiszPacjenta(owner, PACJENTKA_WYBRANA);
    await loadPatient(owner, pacjentkaSkoku, 'restore');

    // Pozostawiony zamiar: zapisany w tej karcie, bez żadnego wyzwalacza, który by go zużył w tym dokumencie.
    const zapisany = await owner.evaluate(async ({ patientId, ghPointId }) => {
      const transport = window.VildaUiIntents;
      const scope = transport.captureCallerScope();
      try {
        const receipt = await transport.prepare('gh-jump', { patientId, ghPointId, ts: Date.now() }, scope);
        return receipt.current();
      } finally { scope.dispose(); }
    }, { patientId: pacjentkaSkoku, ghPointId: PUNKT.id });
    expect(zapisany).toBe(true);
    expect((await stan(owner)).zamiar, 'zamiar czeka w karcie').not.toBeNull();

    await loadPatient(owner, wybrana, 'restore');
    for (let ms = 0; ms <= 5000; ms += 1000) {
      expect(await stan(owner), `+${ms} ms po wczytaniu wybranej pacjentki`).toMatchObject({ pacjent: wybrana, waga: '22' });
      if (ms < 5000) await owner.waitForTimeout(1000);
    }
    expect((await stan(owner)).zamiar, 'pozostawiony zamiar wycofany').toBeNull();
    expect(okna, 'bez okien natywnych').toEqual([]);
  });
});
