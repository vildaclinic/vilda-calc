// P-WSTECZ-PO-WYLOGOWANIU — „Wstecz” po „Wyloguj się” a strona przechowana w całości w pamięci przeglądarki.
// Taka strona wracała z otwartą bazą pacjentów, bez hasła. Teraz zamyka się i wczytuje od nowa: ekran logowania,
// a gdy w tej karcie pracuje już ktoś inny — jego konto, z nietkniętą pracą.
//
// Pamięć stron wymaga pełnego Chromium (channel: 'chromium') bez domyślnego argumentu Playwrighta
// --disable-back-forward-cache; opcje uruchomienia są na poziomie workera, więc osobny plik. Strony z blokadą
// zapisu (vilda_tab_guard.js: powłoka, DocPro…) trafiają do pamięci tylko wtedy, gdy blokadę trzyma inna karta.
// Każdy test sprawdza dziennikiem PAMIEC, że strona naprawdę wróciła z pamięci. Dane wyłącznie fikcyjne.
import { expect, test } from '@playwright/test';
import konfiguracja from '../../playwright.config.mjs';
import { createFictionalVault, fictionalPatient, FICTIONAL_VAULT_PASSWORD, readyForPatient, shellFrame } from '../support/centile-live-fixture.mjs';
import { signOutDiscarding } from '../support/wylogowanie.mjs';

test.use({ channel: 'chromium', serviceWorkers: 'block', reducedMotion: 'reduce',
  launchOptions: { ...(konfiguracja.use?.launchOptions || {}), ignoreDefaultArgs: ['--disable-back-forward-cache'] } });
test.setTimeout(120_000);

const SESJA = 'vilda-vault-session-v2';
const PAMIEC = '__e2ePamiec';
const DANE_A = /Antoni|Beata/;
const pytania = new WeakMap();

// Dziennik powrotów z pamięci: pierwszy nasłuch w dokumencie, przed kodem aplikacji. Znacznik dokumentu odróżnia
// stronę przywróconą od wczytanej na nowo.
async function przygotuj(page, { bezKanalu = false, poLimicie = false } = {}) {
  const pytano = [];
  pytania.set(page, pytano);
  page.on('dialog', dialog => { pytano.push(dialog.type()); dialog.accept().catch(() => {}); });
  await page.addInitScript(({ klucz, bezKanalu, poLimicie }) => {
    // Chromium usuwa z pamięci stronę, do której przyszła wiadomość BroadcastChannel (nowe logowanie, a na Starcie
    // także czyszczenie formularza przy wylogowaniu, jeśli zdąży przed wczytaniem aplikacji od nowa).
    // Inna przeglądarka może ją zostawić.
    if (bezKanalu) delete window.BroadcastChannel;
    // Strona, której ramka właśnie się wczytuje, nie trafia do pamięci, a powłoka otwiera w tle kolejne panele.
    // Przy oszczędzaniu danych tego nie robi.
    if (navigator.connection) Object.defineProperty(navigator.connection, 'saveData', { configurable: true, value: true });
    window.__e2eDokument = Math.random().toString(36).slice(2);
    if (window !== window.top) return;
    let schowana = false;
    window.addEventListener('pagehide', () => {
      schowana = true;
      // Dla schowanej strony minęło 25 minut; pozostałe strony mają zwykły zegar.
      const teraz = Date.now.bind(Date);
      if (poLimicie) Date.now = () => teraz() + 25 * 60_000;
    });
    // Chromium najpierw zgłasza, że strona jest widoczna, a dopiero potem powrót.
    const powrot = () => {
      if (!schowana || document.visibilityState !== 'visible') return;
      schowana = false;
      const dziennik = JSON.parse(sessionStorage.getItem(klucz) || '[]');
      dziennik.push({ strona: location.pathname, dokument: window.__e2eDokument, otwarty: window.VildaVault?.isUnlocked?.() === true });
      sessionStorage.setItem(klucz, JSON.stringify(dziennik));
    };
    document.addEventListener('visibilitychange', powrot, true);
    window.addEventListener('pageshow', powrot, true);
  }, { klucz: PAMIEC, bezKanalu, poLimicie });
}

const gotowe = page => page.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaAuthUI?.isBootReady()
  && !document.documentElement.classList.contains('vilda-auth-locked'));
// Przejście zleca protokół DevTools, a nie page.evaluate. Po każdym page.evaluate rejestrator śladu (włączony w CI) robi
// migawkę ramek, także tej, która właśnie znika. W CI przeglądarka podawała „JavaScriptExecution” (skrypt uruchomiony na
// stronie odłożonej do pamięci) i wczytywała stronę od nowa, więc test nie sprawdzał powrotu z pamięci. Lokalnie tego
// nie odtworzono; polecenie protokołu nie wywołuje migawki, więc usuwa jedyny skrypt, który test sam tam wysyłał.
async function przejdz(page, adres) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Runtime.evaluate', { expression: `window.location.href = ${JSON.stringify(adres)}` });
  await page.waitForURL(url => url.pathname === adres.replace(/[?#].*$/, ''));
  await gotowe(page);
  // Strona opuszczona zaraz po wczytaniu kończy rozruch już w pamięci i Chromium czasem ją usuwa. Pomiar w CI na
  // Notatniku: wyjście od razu 14 z 288 stron usuniętych, po tej przerwie 0 z 288.
  await page.waitForTimeout(2000);
}
// Ekran logowania pokazuje się dopiero po ponownym wczytaniu strony; w CI trwało to ponad 4 s.
const pytanieOKonto = page => expect(page.getByText('Wybierz profil')).toBeVisible({ timeout: 20_000 });
// „Wyloguj się” z menu strony; koniec sesji karty i ekran logowania.
async function wyloguj(page, { szkic = false } = {}) {
  // Niezapisany szkic tej karty: „Wyloguj się” pyta (P-WYLOGUJ-PYTANIE), a lekarz go odrzuca.
  if (szkic) await signOutDiscarding(page);
  else await page.locator('aside.sidebar-v2 .sidebar-inner [data-menu-logout]').click();
  await page.waitForFunction(klucz => sessionStorage.getItem(klucz) === null, SESJA);
  await pytanieOKonto(page);
}
const dokument = page => page.evaluate(() => window.__e2eDokument);
// Powroty z pamięci albo, gdy ich nie było, powód podany przez przeglądarkę. Strona widzi często tylko „masked”,
// a dokładną nazwę i adres ramki podaje protokół DevTools.
const powroty = (page, powody) => page.evaluate(klucz => JSON.parse(sessionStorage.getItem(klucz)), PAMIEC)
  .then(dziennik => dziennik || { brakPowrotuZPamieci: powody });
// Powrót: strona wróciła z pamięci z otwartym sejfem (punkt wyjścia testu), a potem wczytała się od nowa.
async function wstecz(page, strona, poprzedni) {
  const powody = [], cdp = await page.context().newCDPSession(page);
  const zbierz = wezel => wezel && [...wezel.explanations.map(({ type, reason, context }) => ({ adres: wezel.url, type, reason, context })),
    ...wezel.children.flatMap(zbierz)];
  cdp.on('Page.backForwardCacheNotUsed', event => powody.push(...(zbierz(event.notRestoredExplanationsTree) || event.notRestoredExplanations)));
  await cdp.send('Page.enable');
  await page.goBack({ waitUntil: 'commit' });
  await page.waitForURL(url => url.pathname === strona, { waitUntil: 'commit' });
  await expect.poll(() => powroty(page, powody).catch(() => null), { timeout: 20_000 }).toEqual([{ strona, dokument: poprzedni, otwarty: true }]);
  await expect.poll(() => dokument(page).catch(() => poprzedni), { timeout: 20_000 }).not.toBe(poprzedni);
}
async function ekranLogowania(page) {
  await pytanieOKonto(page);
  const stan = await page.evaluate(klucz => ({ sesja: sessionStorage.getItem(klucz),
    otwarte: [window, ...Array.from({ length: window.frames.length }, (_, index) => window.frames[index])]
      .filter(okno => { try { return okno.VildaVault?.isUnlocked(); } catch { return false; } }).length }), SESJA);
  expect(stan).toEqual({ sesja: null, otwarte: 0 });
  for (const frame of page.frames()) expect(await frame.locator('body').innerText()).not.toMatch(DANE_A);
}
// Chromium usuwa z pamięci stronę, w której po odłożeniu wykonał się jeszcze kod (JavaScriptExecution). Na obciążonym
// komputerze robiła to automatyczna kopia konta: powłoka zaczyna oczekującą kopię przy opuszczaniu strony. Oba zapisy
// w kontoA() idą jeden po drugim, więc kopia jest jedna; test wychodzi ze strony dopiero po jej zapisaniu.
async function kopiaGotowa(frame) {
  await expect.poll(() => frame.evaluate(async () => {
    const stan = await window.VildaFileExport.getAutoBackupStatus();
    const { held = [], pending = [] } = await navigator.locks.query();
    return !!stan?.lastBackupAtISO && ![...held, ...pending].some(lock => lock.name === 'vilda-wiw-file-export-v1');
  }), { timeout: 30_000 }).toBe(true);
}
async function kontoA(page, opcje) {
  const { frame, ids } = await createFictionalVault(page, opcje);
  await kopiaGotowa(frame);
  return ids;
}
// Aplikacja i Start trafiają do pamięci przeglądarki tylko wtedy, gdy blokadę zapisu trzyma inna karta.
async function drugaKarta(context) {
  const inna = await context.newPage();
  await inna.goto('/index.html');
  await expect.poll(() => inna.evaluate(async () => (await navigator.locks.query()).held.map(lock => lock.name))).toContain('vilda-writer-lock');
}
async function formularzStartu(page) {
  const start = await shellFrame(page);
  // Start przywraca szkic dopiero, gdy zna plan konta; pomocnik podaje fikcyjny plan temu dokumentowi.
  await readyForPatient(start);
  return start;
}
const SZKIC = { lastName: 'Roboczy', firstName: 'Dariusz', height: '141' };
const pola = start => start.evaluate(nazwy => Object.fromEntries(nazwy.map(id => [id, document.getElementById(id).value])), Object.keys(SZKIC));
// Niezapisany szkic wizyty na Starcie w aplikacji, zapisany już w pamięci karty.
async function wpiszSzkic(page) {
  const start = await formularzStartu(page);
  // Przeglądarka pyta „Opuścić stronę?” tylko wtedy, gdy ktoś naprawdę klikał na tej stronie.
  await page.mouse.click(640, 16);
  await start.evaluate(wpisy => {
    for (const [id, value] of Object.entries(wpisy)) {
      const pole = document.getElementById(id);
      pole.value = value;
      for (const type of ['input', 'change']) pole.dispatchEvent(new Event(type, { bubbles: true }));
    }
  }, SZKIC);
  // Sesja jednorazowa trzyma szkic pod tą samą nazwą z przedrostkiem.
  await expect.poll(() => page.evaluate(() => {
    const klucz = Object.keys(sessionStorage).find(nazwa => nazwa.endsWith('vildaMainSessionV1'));
    return JSON.parse(sessionStorage.getItem(klucz) || '{}').user?.lastName;
  })).toBe(SZKIC.lastName);
}

test('Notatnik otwarty osobno: po „Wyloguj się” w aplikacji „Wstecz” pokazuje ekran logowania', async ({ page }) => {
  await przygotuj(page);
  await kontoA(page);
  await przejdz(page, '/notatki.html');
  await page.locator('#notesSearch').fill('Antoni');
  const przed = await dokument(page);
  await przejdz(page, '/app.html');
  await wyloguj(page);
  await wstecz(page, '/notatki.html', przed);
  await ekranLogowania(page);
  // Po zalogowaniu na tej stronie sesja karty działa jak zwykle: następna strona nie pyta o hasło.
  const login = page.locator('#vilda-auth-ui-root');
  await login.getByRole('button', { name: /Fikcyjny sejf testu panelu siatek/ }).click();
  await login.locator('input[type=password]').fill(FICTIONAL_VAULT_PASSWORD);
  await login.getByRole('button', { name: 'Zaloguj się', exact: true }).click();
  await gotowe(page);
  await przejdz(page, '/terminarz.html');
  expect(await page.evaluate(async () => (await window.VildaVault.listPatients()).length)).toBe(2);
});

test('Cała aplikacja: po wylogowaniu na innej stronie „Wstecz” wraca do Startu z ekranem logowania', async ({ context, page }) => {
  await drugaKarta(context);
  await przygotuj(page);
  await kontoA(page, { shell: true });
  await wpiszSzkic(page);
  const przed = await dokument(page);
  await przejdz(page, '/instrukcja.html');
  expect(pytania.get(page)).toEqual(['beforeunload']);
  await wyloguj(page, { szkic: true });
  pytania.get(page).length = 0;
  await wstecz(page, '/app.html', przed);
  await page.waitForFunction(() => document.readyState === 'complete' && window.VildaAuthUI?.isBootReady());
  expect(new URL(page.url()).hash).toBe('#/start');
  await ekranLogowania(page);
  // Szkic wizyty na starej stronie nie wywołuje pytania „Opuścić stronę?”.
  expect(pytania.get(page)).toEqual([]);
});

test('Niezapisana notatka na starej stronie: „Wstecz” o nic nie pyta i niczego nie pokazuje', async ({ context, page }) => {
  await drugaKarta(context);
  await przygotuj(page, { bezKanalu: true });
  const ids = await kontoA(page);
  await przejdz(page, '/index.html');
  await page.evaluate(id => window.VildaAuthUI.showPatientNoteEditor({ patientId: id }), ids.a);
  const tresc = page.locator('.vilda-patient-note-editor-overlay textarea').first();
  await tresc.click();
  await page.keyboard.type('Fikcyjna notatka');
  await expect(tresc).toHaveValue('Fikcyjna notatka');
  const przed = await dokument(page);
  await przejdz(page, '/app.html');
  expect(pytania.get(page)).toEqual(['beforeunload']);
  await wyloguj(page);
  pytania.get(page).length = 0;
  await wstecz(page, '/index.html', przed);
  await ekranLogowania(page);
  expect(pytania.get(page)).toEqual([]);
});

test('Zamykana strona nie pyta „Opuścić stronę?”, choć ktoś na niej pisał', async ({ page }) => {
  // Po prawdziwym powrocie z pamięci Chromium samo nie pokazuje tego pytania, dopóki nikt nie kliknie. Tu strona nie
  // odchodzi: dostaje zgłoszenie powrotu, gdy karta nie ma już jej sesji.
  await przygotuj(page);
  const ids = await kontoA(page);
  await page.evaluate(id => window.VildaAuthUI.showPatientNoteEditor({ patientId: id }), ids.a);
  const tresc = page.locator('.vilda-patient-note-editor-overlay textarea').first();
  await tresc.click();
  await page.keyboard.type('Fikcyjna notatka');
  await expect(tresc).toHaveValue('Fikcyjna notatka');
  const przed = await dokument(page);
  await page.evaluate(klucz => {
    window.addEventListener('beforeunload', event => { event.preventDefault(); event.returnValue = ''; });
    sessionStorage.removeItem(klucz);
    setTimeout(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })), 50);
  }, SESJA);
  await expect.poll(() => dokument(page).catch(() => przed), { timeout: 20_000 }).not.toBe(przed);
  await ekranLogowania(page);
  expect(pytania.get(page)).toEqual([]);
});

for (const [opis, { jednorazowo = false, poLimicie = false }] of [
  ['Inne konto zalogowane w tej samej karcie', {}],
  ['Inne konto zalogowane jednorazowo', { jednorazowo: true }],
  ['Inne konto, a stara strona po limicie bezczynności', { poLimicie: true }],
]) test(opis + ': „Wstecz” pokazuje jego dane i nie rusza jego pracy', async ({ page }) => {
  await przygotuj(page, { bezKanalu: true, poLimicie });
  await kontoA(page);
  await przejdz(page, '/notatki.html');
  const przed = await dokument(page);
  await przejdz(page, '/app.html');
  await wyloguj(page);
  const kontoB = await page.evaluate(async ({ pacjent, jednorazowo }) => {
    if (jednorazowo) window.VildaVault.setEphemeralMode(true);
    const konto = await window.VildaVault.createUser('E2e#InneKonto!2026', { label: 'Fikcyjne drugie konto', iterations: 10000 });
    await window.VildaVault.savePatient(pacjent, { dedup: false });
    return konto.userId;
  }, { pacjent: fictionalPatient({ firstName: 'Cezary' }), jednorazowo });
  await gotowe(page);
  await wpiszSzkic(page);
  const sesja = await page.evaluate(klucz => JSON.parse(sessionStorage.getItem(klucz)).loginId, SESJA);
  await wstecz(page, '/notatki.html', przed);
  await gotowe(page);
  expect(await page.evaluate(async klucz => {
    const vault = window.VildaVault, pacjenci = await Promise.all((await vault.listPatients()).map(p => vault.getPatient(p.patientId)));
    return { konto: vault.getCurrentUser().userId, sesja: JSON.parse(sessionStorage.getItem(klucz)).loginId, pacjenci: pacjenci.map(p => p.snapshots[0].payload.name) };
  }, SESJA)).toEqual({ konto: kontoB, sesja, pacjenci: ['Fikcyjny Cezary'] });
  // Szkic drugiego konta czeka na Starcie, bez logowania.
  await przejdz(page, '/app.html');
  const start = await formularzStartu(page);
  await expect.poll(() => pola(start)).toEqual(SZKIC);
});

test('Bez wylogowania „Wstecz” działa jak dotąd: ta sama strona, od razu, z otwartym kontem', async ({ page }) => {
  await przygotuj(page);
  await kontoA(page);
  await przejdz(page, '/notatki.html');
  await page.locator('#notesSearch').fill('wpis');
  const przed = await dokument(page);
  await przejdz(page, '/app.html');
  await page.goBack({ waitUntil: 'commit' });
  // Strona z pamięci nie wysyła ponownie zdarzenia „load”.
  await page.waitForURL(url => url.pathname === '/notatki.html', { waitUntil: 'commit' });
  await expect.poll(() => powroty(page)).toEqual([{ strona: '/notatki.html', dokument: przed, otwarty: true }]);
  // Przeładowanie zaczęłoby się w tym samym zdarzeniu; krótka chwila wystarcza, żeby je zobaczyć.
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => ({ dokument: window.__e2eDokument, otwarty: window.VildaVault.isUnlocked(), pole: document.getElementById('notesSearch').value })))
    .toEqual({ dokument: przed, otwarty: true, pole: 'wpis' });
});
