import { expect, test } from '@playwright/test';
import { createFictionalAccount, shellFrame } from '../support/centile-live-fixture.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';

// P-PIERWSZY-WPIS: przez ok. 0,9 s po pokazaniu Startu autozapis czeka. Dane wpisane wtedy z klawiatury oraz wartości, które
// strona z nich wylicza (wiek, nazwisko z imieniem), mają trafić do wszystkich ekranów. Tylko dane fikcyjne.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce', actionTimeout: 15_000 });
test.setTimeout(300_000);

const TYTUL = { start: 'Start', klirens: 'Kalkulator klirensu', docpro: 'DocPro', lab: 'Jednostki laboratoryjne' };
const PAUZA = 900;
async function pokaz(page, klucz) {
  await page.evaluate(k => window.VildaShell.navigate(k), klucz);
  return gotowy(page, klucz);
}
async function gotowy(page, klucz) {
  await expect(page.locator(`iframe.app-pane[title="${TYTUL[klucz]}"]`)).toBeVisible();
  const panel = await shellFrame(page, TYTUL[klucz]);
  await panel.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaAuthUI?.isBootReady?.()
    && (!window.VildaDataImportExport || window.VildaDataImportExport.getInitialMainSessionRestoreState?.()
      && !window.VildaDataImportExport.isMainSessionRestorePending()) && !window.__vildaPersistRestoring
    && !window.VildaDobAge?.restorePending?.(), null, { timeout: 60_000 });
  return panel;
}
const poPauzie = panel => panel.waitForFunction(() => !window.VildaPersistence.isAutosaveSuppressed());
async function wpisz(page, start, dane) {
  for (const [id, wartosc] of Object.entries(dane)) {
    await start.locator('#' + id).focus();
    if (id === 'sex') await page.keyboard.press(wartosc === 'F' ? 'K' : 'M');
    else {
      await page.keyboard.press('ControlOrMeta+A');
      await page.keyboard.press('Delete');
      if (wartosc) await page.keyboard.type(wartosc);
    }
    await page.keyboard.press('Tab');
  }
}
// Zegar pauzy stoi w zadanej chwili na czas pisania, więc tempo maszyny nie przesuwa wpisu poza pauzę. Potem pauza biegnie dalej.
const zatrzymajPauze = (start, chwila) => start.evaluate(([ms, pauza]) => {
  const zostalo = pauza - ms;
  Object.defineProperty(window, '__vildaPersistPauseUntil', { configurable: true, get: () => Date.now() + zostalo,
    set() {} });
  window.__puscPauze = () => Object.defineProperty(window, '__vildaPersistPauseUntil',
    { configurable: true, writable: true, value: Date.now() + zostalo });
}, [chwila, PAUZA]);
const wspolne = panel => panel.evaluate(() => {
  const w = window.VildaPersistence.readShared() || {}, pola = w._vildaPersist?.byId || {};
  return { nazwa: [w.name, pola.name], wiek: [w.age, pola.age].map(String), plec: [w.sex, pola.sex],
    masa: [w.weight, pola.weight].map(String), wzrost: [w.height, pola.height].map(String) };
});
const formularz = panel => panel.evaluate(() => {
  const pole = id => document.getElementById(id)?.value;
  return { nazwa: pole('fullName') ?? pole('name'), wiek: pole('age'), plec: pole('sex'), masa: pole('weight'), wzrost: pole('height') };
});
const razy2 = dane => Object.fromEntries(Object.entries(dane).map(([k, v]) => [k, [v, v]]));

const A = { nazwa: 'Fikcyjny Adam', wiek: '35', plec: 'M', masa: '95', wzrost: '180' };
const POLA_A = { lastName: 'Fikcyjny', firstName: 'Adam', dobInput: '', age: '35', sex: 'M', height: '180', weight: '95' };
// 60 lat i miesiąc z kawałkiem: ta sama liczba lat w polu i w opisie pacjenta w „Jednostkach laboratoryjnych”.
const lat60 = () => {
  const dzis = new Date(), dzien = new Date(dzis.getFullYear() - 60, dzis.getMonth() - 1, 1);
  return `01-${String(dzien.getMonth() + 1).padStart(2, '0')}-${dzien.getFullYear()}`;
};
const WPISY = {
  'data urodzenia': [() => ({ dobInput: lat60() }), { wiek: '60' }],
  'nazwisko i imię': [() => ({ lastName: 'Zmyślony', firstName: 'Jan' }), { nazwa: 'Zmyślony Jan' }],
  // Płeć osoby już wpisanej jest po powrocie na Start tylko do odczytu; po „Wyczyść” sprawdza ją test niżej.
  'masa i wzrost': [() => ({ weight: '70', height: '160' }), { masa: '70', wzrost: '160' }],
};
async function osobaA(page) {
  const start = await createFictionalAccount(page, { shell: true, waitForAccountReadyBeforeReload: true, pro: false });
  await start.locator('#lastName').waitFor({ state: 'visible' });
  await gotowy(page, 'start');
  await poPauzie(start);
  await wpisz(page, start, POLA_A);
  await expect.poll(() => wspolne(start)).toEqual(razy2(A));
  return start;
}
// Start pokazany ponownie, z pauzą zatrzymaną w zadanej chwili (null: po pauzie).
async function wrocNaStart(page, start, chwila) {
  await pokaz(page, 'klirens');
  await pokaz(page, 'start');
  if (chwila === null) await poPauzie(start);
  else {
    await start.evaluate(() => window.VildaPersistence.pauseAutosave());
    await zatrzymajPauze(start, chwila);
  }
}
async function sprawdzEkrany(page, oczekiwane) {
  for (const cel of ['lab', 'docpro', 'klirens', 'klirens po F5']) {
    if (cel === 'klirens po F5') await page.reload({ waitUntil: 'load' });
    const panel = cel === 'klirens po F5' ? await gotowy(page, 'klirens') : await pokaz(page, cel);
    await poPauzie(panel);
    await expect.soft.poll(() => wspolne(panel), { message: `${cel}: dane wspólne` }).toEqual(razy2(oczekiwane));
    if (cel === 'lab') await expect.soft(panel.locator('#labPatientText'), 'lab: opis pacjenta').toContainText(`${oczekiwane.wiek} lat`);
    else await expect.soft.poll(() => formularz(panel), { message: `${cel}: formularz` }).toEqual(oczekiwane);
  }
}

for (const [nazwa, [dane, zmiana]] of Object.entries(WPISY)) for (const [chwila, czekaj] of [[0], [200], [500], [850], [200, true], [null]])
  test(`${nazwa}: wpis ${chwila === null ? 'po pauzie' : `${chwila} ms po pokazaniu Startu`}, przejście ${czekaj ? 'po pauzie' : 'od razu'}`, async ({ page }) => {
    const start = await osobaA(page);
    await wrocNaStart(page, start, chwila);
    await wpisz(page, start, dane());
    await expect.poll(() => formularz(start)).toEqual({ ...A, ...zmiana });
    await start.evaluate(() => window.__puscPauze?.());
    if (czekaj) {
      await expect.soft.poll(() => wspolne(start), { message: 'start: dane wspólne' }).toEqual(razy2({ ...A, ...zmiana }));
      expect(await start.evaluate(() => window.VildaPersistence.isAutosaveSuppressed())).toBe(false);
    }
    await sprawdzEkrany(page, { ...A, ...zmiana });
  });

test('samo pokazanie Startu niczego nie kolejkuje ani nie oznacza jako zmienione', async ({ page }) => {
  const start = await osobaA(page);
  await wrocNaStart(page, start, 0);
  await start.evaluate(() => window.__puscPauze());
  await poPauzie(start);
  const migawka = () => page.evaluate(() => sessionStorage.getItem('sharedUserData') ?? localStorage.getItem('sharedUserData'));
  const przed = await migawka();
  await start.waitForTimeout(700);
  expect(await start.evaluate(() => window.vildaGetPersistAutosaveCoalescingSnapshot().hasPendingSaveTimer)).toBe(false);
  expect(await migawka()).toBe(przed);
  expect(await start.evaluate(() => !!window.hasUserModifiedAfterLoad)).toBe(false);
});

// „Wyczyść” zamyka magazyn na 2,5 s. Nowa osoba wpisana w tym czasie ma trafić do wszystkich ekranów, a poprzednia nie wraca.
for (const dalej of ['przejście od razu', 'przejście po pauzie', 'F5 od razu'])
  test(`nowa osoba wpisana zaraz po „Wyczyść”: ${dalej}`, async ({ page }) => {
    const start = await osobaA(page);
    await (await visibleChromeMenu(page)).getByRole('button', { name: 'Wyczyść', exact: true }).click();
    const odrzuc = start.getByRole('button', { name: 'Odrzuć dane i wyczyść', exact: true });
    await odrzuc.waitFor();
    // Okno ochrony i pauza nie kończą się, dopóki trwa pisanie (zawsze zostało jeszcze 5 s), a przy
    // przejściu od razu i F5 trwają do opuszczenia Startu. Otwiera je aplikacja. Zapas chroni przed wolną maszyną.
    await start.evaluate(() => {
      const przedluz = () => {
        for (const klucz of ['__vildaPersistClearUntil', '__vildaPersistPauseUntil'])
          if (window[klucz] > Date.now()) window[klucz] = Math.max(window[klucz], Date.now() + 5000);
      };
      window.addEventListener('vilda:user-state-cleared', () => {
        const zegar = setInterval(przedluz, 20);
        window.__puscPauze = () => {
          clearInterval(zegar);
          for (const klucz of ['__vildaPersistClearUntil', '__vildaPersistPauseUntil'])
            if (window[klucz] > Date.now()) window[klucz] = Date.now() + 1000;
        };
        window.__okno = window.__vildaPersistClearUntil - Date.now();
      }, { once: true });
    });
    await odrzuc.click();
    await start.waitForFunction(() => window.__okno > 0);
    await expect(start.locator('#age')).toHaveValue('');
    const nowa = { nazwa: 'Zmyślona Ewa', wiek: '60', plec: 'F', masa: '70', wzrost: '160' };
    await wpisz(page, start, { lastName: 'Zmyślona', firstName: 'Ewa', dobInput: lat60(), sex: 'F', weight: '70', height: '160' });
    await expect.poll(() => formularz(start)).toEqual(nowa);
    if (dalej === 'F5 od razu') {
      await page.reload({ waitUntil: 'load' });
      const poF5 = await gotowy(page, 'start');
      await expect.poll(() => formularz(poF5)).toEqual(nowa);
    }
    if (dalej === 'przejście po pauzie') {
      await start.evaluate(() => window.__puscPauze());
      await expect.poll(() => wspolne(start), { message: 'start: dane wspólne', timeout: 15_000 }).toEqual(razy2(nowa));
    }
    await sprawdzEkrany(page, nowa);
  });
