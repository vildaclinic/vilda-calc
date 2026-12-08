import { expect, test } from '../support/test-czas.mjs';
import { CLEAR_ACCOUNT_PASSWORD, loadPatient, openFictionalClearAccount, prepareDocProUserFlow, readyClearPage } from '../support/clear-current-state-fixture.mjs';
import { shellFrame } from '../support/centile-live-fixture.mjs';
import { exposeFictionalPlan } from '../support/fictional-pro-fixture.mjs';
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
//   4. Logowanie zaraz po starcie zablokowanego dokumentu (poprawka 2, ghJumpWaitForTabRestore): zamiar czeka na
//      koniec odroczonego odtworzenia sesji głównej i układu DocPro (vilda:main-session-restored), a dopiero potem
//      ląduje. Bez poprawki ładował wcześniej i odtworzenie zamykało kartę GH z powrotem (zamiar już zużyty).
//   5. Karta bez sesji głównej do odtworzenia (poprawka 1b): na Starcie nie ma wczytanego pacjenta, a skok prowadzi
//      do pacjentki z sejfu. Po zalogowaniu przychodzi vilda:tab-work-restored i od razu vilda:session-changed
//      {loggedIn:true}, bez vilda:main-session-restored; skok wczytuje pacjentkę i ląduje jak na audyt. Bez
//      poprawki zamiar wisiał niezużyty, a karta zostawała bez pacjenta.
//   6. Powłoka app.html#/docpro: zamiar skoku zatwierdzony w karcie, zanim dokument go zużył (na przykład F5 zaraz
//      po kliknięciu punktu GH), przechodzi przez F5. Zablokowana powłoka czeka 5 s, potem logowanie; ramka DocPro
//      zużywa zamiar i ląduje, a odtworzenie układu DocPro tego nie cofa. Kartę GH w ramce buduje odtworzony układ
//      DocPro (docpro_state_persist.js); bez niego skok pokazywał sam monitor zamiast karty z zakładką
//      „Monitorowanie”. Na audyt ramka DocPro zużywała zamiar po F5, po pierwszym odtworzeniu, z tym samym wynikiem.
//
// Lekarz loguje się po chwili, nie natychmiast: natychmiastowe logowanie programowe ukrywa błędy kolejności zdarzeń.
// Wyjątkiem jest test 4, który właśnie tę kolejność sprawdza: logowanie zaraz po starcie zablokowanego dokumentu.
// Skok nie otwiera okien (ani natywnych, ani „Co chcesz zrobić?”), nie zapisuje i nie oznacza danych jako zmienionych.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' });
test.describe.configure({ timeout: 240_000 });

const ZABLOKOWANY_MS = 3000;
const ZABLOKOWANA_POWLOKA_MS = 5000;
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

// Lądowanie w dokumencie, w którym karta „Leczenie hormonem wzrostu / IGF-1” nie powstała: sam monitor leczenia GH.
async function skokWyladowalWMonitorze(page) {
  await expect(page.locator('#ghTherapyMonitorCard'), 'monitor leczenia GH widoczny').toBeVisible();
  await expect(wierszPunktu(page), 'wiersz punktu w widoku').toBeInViewport();
}

// Bierny zapis zdarzeń zalogowania w bieżącym (zablokowanym) dokumencie: tylko nazwy, bez danych.
const ZDARZENIA = ['vilda:tab-work-restored', 'vilda:main-session-restored', 'vilda:session-changed'];
const zapisujZdarzenia = page => page.evaluate(typy => {
  const lista = window.__skokGhZdarzenia = [];
  for (const typ of typy) {
    document.addEventListener(typ, event => {
      const zalogowany = event.detail && event.detail.loggedIn;
      lista.push(typ.replace('vilda:', '') + (typeof zalogowany === 'boolean' ? ':' + zalogowany : ''));
    });
  }
}, ZDARZENIA);
const zdarzenia = page => page.evaluate(() => (window.__skokGhZdarzenia || []).slice());

// Koniec odroczonego odtworzenia po zalogowaniu: sesja główna i układ DocPro.
const odtworzenieZakonczone = page => page.waitForFunction(() => !window.__vildaPersistRestoring
  && !window.VildaDataImportExport?.isMainSessionRestorePending?.()
  && !window.VildaDocproStatePersistence?.isRestoring?.(), null, { polling: 100 });

// Zatwierdza zamiar „gh-jump” w zakresie wywołującego, bez żadnego wyzwalacza, który by go zużył w tym dokumencie.
const zatwierdzZamiar = (frame, patientId) => frame.evaluate(async ({ patientId, ghPointId }) => {
  const transport = window.VildaUiIntents;
  const scope = transport.captureCallerScope();
  try {
    const receipt = await transport.prepare('gh-jump', { patientId, ghPointId, ts: Date.now() }, scope);
    return receipt.current();
  } finally { scope.dispose(); }
}, { patientId, ghPointId: PUNKT.id });

// Lekarz otwiera i zamyka kartę GH w DocPro: układ DocPro zapamiętuje kartę zamkniętą — to ten zapis odtwarzanie
// po zalogowaniu przywraca.
async function zamknietaKartaGh(frame) {
  await frame.waitForTimeout(1500);
  await frame.locator('#toggleIgfTests').click();
  await expect(frame.locator('#ghIgfTherapyCard')).toBeVisible();
  await frame.waitForTimeout(800);
  await frame.locator('#toggleIgfTests').click();
  await expect(frame.locator('#ghIgfTherapyCard')).toBeHidden();
  await frame.waitForTimeout(2500);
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
// i stamtąd skacze do punktu. Po dojściu: kilka sekund na zablokowanym dokumencie (zablokowanyMs), potem logowanie.
async function skokPoZalogowaniu(page, context, { zablokowanyMs = ZABLOKOWANY_MS } = {}) {
  const okna = [];
  page.on('dialog', dialog => { okna.push(dialog.message()); dialog.dismiss().catch(() => {}); });
  const { owner } = await openFictionalClearAccount(page, context, { pro: true });
  const patientId = await zapiszPacjenta(owner, PACJENTKA_SKOKU);
  await loadPatient(owner, patientId, 'restore');
  const userId = await page.evaluate(() => window.VildaVault.getCurrentUser().userId);

  await navigateAsFictionalAccount(page, CLEAR_ACCOUNT_PASSWORD, () => page.goto('/docpro.html', { waitUntil: 'load' }));
  await readyClearPage(page);
  await prepareDocProUserFlow(page);
  await zamknietaKartaGh(page);

  await navigateAsFictionalAccount(page, CLEAR_ACCOUNT_PASSWORD, () => page.goto('/index.html', { waitUntil: 'load' }));
  await readyClearPage(page);
  await page.waitForTimeout(1500);
  await skokZeStartu(page, patientId);

  // Zablokowany dokument nie zna pacjenta, a zamiar jest jeszcze w zaszyfrowanej kopercie karty.
  expect(await stan(page)).toMatchObject({ zablokowany: true, pacjent: null, zamiar: null });
  await zapisujZdarzenia(page);
  if (zablokowanyMs > 0) await page.waitForTimeout(zablokowanyMs);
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
    expect(await zatwierdzZamiar(owner, pacjentkaSkoku)).toBe(true);
    expect((await stan(owner)).zamiar, 'zamiar czeka w karcie').not.toBeNull();

    await loadPatient(owner, wybrana, 'restore');
    for (let ms = 0; ms <= 5000; ms += 1000) {
      expect(await stan(owner), `+${ms} ms po wczytaniu wybranej pacjentki`).toMatchObject({ pacjent: wybrana, waga: '22' });
      if (ms < 5000) await owner.waitForTimeout(1000);
    }
    expect((await stan(owner)).zamiar, 'pozostawiony zamiar wycofany').toBeNull();
    expect(okna, 'bez okien natywnych').toEqual([]);
  });

  test('logowanie zaraz po starcie zablokowanego dokumentu: skok ląduje po odtworzeniu sesji głównej i układu DocPro, które go nie cofa', async ({ page, context }) => {
    const { patientId, okna } = await skokPoZalogowaniu(page, context, { zablokowanyMs: 0 });

    // Odroczone odtworzenie po zalogowaniu (sesja główna i układ DocPro) jest za nami.
    await expect.poll(() => zdarzenia(page), { message: 'odtworzenie sesji głównej po zalogowaniu', timeout: 15_000 })
      .toContain('main-session-restored');
    await odtworzenieZakonczone(page);
    await expect.poll(async () => (await stan(page)).zamiar, { message: 'zamiar skoku zużyty po zalogowaniu', timeout: 15_000 })
      .toBeNull();
    await skokWyladowal(page);
    expect(await stan(page)).toMatchObject({ pacjent: patientId, waga: '27' });

    await page.waitForTimeout(3000);
    await skokWyladowal(page);
    const po = await stan(page);
    expect(po).toMatchObject({ pacjent: patientId, zamiar: null, waga: '27' });
    expect(po.zapis, 'skok nie oznacza danych jako zmienionych').not.toBe('dirty');
    expect(okna, 'bez okien natywnych').toEqual([]);
    await expect(page.locator('.vug-backdrop'), 'bez okna strażnika niezapisanych zmian').toHaveCount(0);
  });

  test('karta bez sesji głównej do odtworzenia: skok do pacjentki z sejfu wczytuje ją po zalogowaniu i ląduje', async ({ page, context }) => {
    const okna = [];
    page.on('dialog', dialog => { okna.push(dialog.message()); dialog.dismiss().catch(() => {}); });
    // Konto PRO na Starcie, bez wczytanego pacjenta; pacjentka z punktem GH jest tylko w sejfie.
    await openFictionalClearAccount(page, context, { pro: true });
    const patientId = await zapiszPacjenta(page, PACJENTKA_SKOKU);
    const userId = await page.evaluate(() => window.VildaVault.getCurrentUser().userId);
    expect((await stan(page)).pacjent, 'karta bez pacjenta').toBeNull();
    await skokZeStartu(page, patientId);

    expect(await stan(page)).toMatchObject({ zablokowany: true, pacjent: null, zamiar: null });
    await zapisujZdarzenia(page);
    await page.waitForTimeout(ZABLOKOWANY_MS);
    await unlockFictionalAccount(page, CLEAR_ACCOUNT_PASSWORD, userId);
    await readyClearPage(page);

    await expect.poll(async () => (await stan(page)).zamiar, { message: 'zamiar skoku zużyty po zalogowaniu', timeout: 15_000 })
      .toBeNull();
    await expect.poll(async () => (await stan(page)).pacjent, { message: 'pacjentka skoku wczytana', timeout: 15_000 })
      .toBe(patientId);
    // Dokument nie miał karty GH w układzie, więc skok pokazuje sam monitor leczenia GH — tak samo na audyt.
    await skokWyladowalWMonitorze(page);

    await page.waitForTimeout(3000);
    await skokWyladowalWMonitorze(page);
    expect(await stan(page)).toMatchObject({ pacjent: patientId, zamiar: null, zapis: 'saved' });
    // Warunek scenariusza: po zalogowaniu nie było sesji głównej do odtworzenia.
    const lista = await zdarzenia(page);
    expect(lista, 'praca karty zwrócona po zalogowaniu').toContain('tab-work-restored');
    expect(lista, 'zalogowanie ogłoszone').toContain('session-changed:true');
    expect(lista, 'bez odtworzenia sesji głównej').not.toContain('main-session-restored');
    expect(okna, 'bez okien natywnych').toEqual([]);
    await expect(page.locator('.vug-backdrop'), 'bez okna strażnika niezapisanych zmian').toHaveCount(0);
  });

  test('powłoka app.html#/docpro: zamiar skoku zatwierdzony przed F5 dochodzi do skutku po zalogowaniu po 5 s, a odtworzenie układu DocPro go nie cofa', async ({ page, context }) => {
    const okna = [];
    page.on('dialog', dialog => {
      // F5 w tym scenariuszu pyta o opuszczenie strony, tak samo na audyt (tego plik nie przypina); przepuszczamy pytanie.
      if (dialog.type() !== 'beforeunload') okna.push(`${dialog.type()}:${dialog.message()}`);
      (dialog.type() === 'beforeunload' ? dialog.accept() : dialog.dismiss()).catch(() => {});
    });
    // Powłoka z kontem PRO: pacjentka z punktem GH wczytana na Start, potem DocPro z menu powłoki.
    const { owner: start } = await openFictionalClearAccount(page, context, { shell: true, pro: true });
    const patientId = await zapiszPacjenta(start, PACJENTKA_SKOKU);
    await loadPatient(start, patientId, 'restore');
    const userId = await start.evaluate(() => window.VildaVault.getCurrentUser().userId);
    await page.evaluate(() => window.VildaShell.navigate('docpro'));
    const owner = await shellFrame(page, 'DocPro');
    await owner.waitForFunction(id => sessionStorage.getItem('vildaCurrentPatientId') === id && window._vildaCurrentPatientId === id,
      patientId, { polling: 100 });
    await prepareDocProUserFlow(owner);
    await zamknietaKartaGh(owner);

    // Zamiar zatwierdzony w ramce DocPro, której dokument nie zdążył go zużyć — potem od razu F5 powłoki.
    expect(await zatwierdzZamiar(owner, patientId)).toBe(true);
    expect((await stan(owner)).zamiar, 'zamiar czeka w karcie przed F5').not.toBeNull();
    await page.reload({ waitUntil: 'load' });
    expect(page.url(), 'F5 zostaje na DocPro w powłoce').toMatch(/\/app\.html#\/docpro$/);
    // Fikcyjny plan PRO nie ma podpisu, więc każdy nowy dokument wybiera go jawnie (fictional-pro-fixture.mjs).
    // Ramka DocPro robi to jeszcze na zablokowanym dokumencie; dostęp daje dopiero zalogowanie tego konta.
    const zablokowana = await shellFrame(page, 'DocPro');
    await zablokowana.evaluate(exposeFictionalPlan);
    await zablokowana.waitForFunction(() => Boolean(window.VildaProAccess), null, { polling: 100 });
    expect(await zablokowana.evaluate(() => window.useFictionalPlan(window.VildaProAccess).hasAccess()), 'bez dostępu przed zalogowaniem')
      .toBe(false);
    await page.waitForTimeout(ZABLOKOWANA_POWLOKA_MS);
    // Zablokowana powłoka nie zna pacjenta, a zamiar jest w zaszyfrowanej kopercie karty.
    expect(await page.evaluate(() => ({
      zablokowany: document.documentElement.classList.contains('vilda-auth-locked'),
      pacjent: sessionStorage.getItem('vildaCurrentPatientId') || null,
      zamiar: sessionStorage.getItem('vilda:gh-jump'),
    }))).toEqual({ zablokowany: true, pacjent: null, zamiar: null });

    await unlockFictionalAccount(page, CLEAR_ACCOUNT_PASSWORD, userId);
    const doc = await shellFrame(page, 'DocPro');
    await expect.poll(() => doc.evaluate(() => window.VildaProAccess.hasAccess()), { message: 'plan PRO konta po zalogowaniu' })
      .toBe(true);
    await readyClearPage(doc);
    await expect.poll(async () => (await stan(doc)).zamiar, { message: 'zamiar skoku zużyty po zalogowaniu', timeout: 20_000 })
      .toBeNull();
    await odtworzenieZakonczone(doc);
    await skokWyladowal(doc);
    expect(await stan(doc)).toMatchObject({ pacjent: patientId, waga: '27' });

    await doc.waitForTimeout(3000);
    await skokWyladowal(doc);
    const po = await stan(doc);
    expect(po).toMatchObject({ pacjent: patientId, zamiar: null, waga: '27' });
    expect(po.zapis, 'skok nie oznacza danych jako zmienionych').not.toBe('dirty');
    expect(okna, 'bez okien (także przy F5)').toEqual([]);
    await expect(doc.locator('.vug-backdrop'), 'bez okna strażnika niezapisanych zmian').toHaveCount(0);
  });
});
