import { expect, test } from '../support/test-czas.mjs';

// P-GH-PUNKTY-TESTY (T2): punkty terapii GH na prawdziwym DocPro — edycja i usuwanie po id, sygnały zapisu
// (zdarzenie `vilda:therapy-points-changed`, pamięć modułu, kanał `gh-therapy-sync` z tabId karty, echo
// odbiornika app.js) oraz powiązanie wizyty kontrolnej z ostatnim punktem (od P-GH-WZNOWIENIE, część 2 — wg wieku).
// Test charakteryzujący: opisuje
// DZISIEJSZE zachowanie monitora, zanim zapis punktów przejdzie do wspólnego API, także tam, gdzie zachowanie
// czeka na decyzję właściciela (w nazwie „stan obecny — do decyzji”). Punkty zmieniamy przyciskami monitora;
// listę startową zasiewamy w pamięci modułu, jak inne testy GH.
// Dane wyłącznie FIKCYJNE; własne konto sejfu w efemerycznym profilu.
// 5a (E5 3–4): monitor GH i karta GH w DocPro są tylko do odczytu; testy A–D, F i G zmieniają punkty przyciskami monitora
// i dodają wizytę kontrolną do Terminarza z karty GH (droga cofnięcia do etapu 5b), więc biegną w trybie edycji DocPro.
// Test E (odbiornik app.js) punktów nie zmienia przyciskami i zostaje w trybie produkcyjnym (blok niżej).
test.use({ serviceWorkers: 'block', ghDocProTrybEdycji: true });

const HASLO = 'E2e#GhPunkty!2026t';

const P3 = {
  id: 'gh-e2e-p3', type: 'continue', ageYears: 9, ageMonths: 0, weight: 29, height: 128.4, boneAge: null,
  dose: 0.9 / 29, doseUnit: 'mg/kg/d', drug: 'Omnitrope 10 mg', program: 'SNP',
  igf1: null, igf1Unit: 'ng/mL', igf1DaysSinceDose: null, doseAbs: 0.9,
};
// Okno kontrolne PO spełnieniu warunku: echo przychodzi ok. 20 ms po zapisie; tu sprawdzamy już tylko,
// że nic więcej nie dochodzi.
const OKNO_KONTROLNE_MS = 400;

async function zaloguj(page) {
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
}

// Jak w gh-dawka-podawana: karta GH/IGF-1 z monitorem siedzi na DocPro w ukrytej sekcji modułów,
// więc do klikania jak lekarz przenosimy ją na wierzch strony.
async function otworzDocPro(page) {
  await zaloguj(page);
  await page.goto('/docpro.html', { waitUntil: 'load' });
  await page.waitForFunction(() => typeof window.refreshGHTherapyMonitor === 'function'
    && Boolean(window.vildaGhIgfPersistApi) && Boolean(window.VildaGhDawka), null, { timeout: 60000 });
  await page.waitForTimeout(2500); // odtworzenie stanu DocPro biegnie do ~1,5 s po starcie strony
  await page.evaluate(() => {
    window.vildaGhIgfPersistApi.ensureMounted();
    const k = document.getElementById('ghIgfTherapyCard');
    const pudlo = document.createElement('div');
    pudlo.style.cssText = 'position:relative;z-index:99999;background:#fff;padding:8px';
    document.body.prepend(pudlo);
    pudlo.appendChild(k);
    k.style.display = 'block';
  });
}

// Dane pacjenta i wybór programu/preparatu — jak z formularza (zdarzenia input/change).
async function ustaw(page, masa) {
  await page.evaluate((m) => {
    const set = (id, v) => {
      const e = document.getElementById(id);
      e.value = v;
      e.dispatchEvent(new Event('input', { bubbles: true }));
      e.dispatchEvent(new Event('change', { bubbles: true }));
    };
    set('age', '9'); set('ageMonths', '0'); set('sex', 'M'); set('height', '130'); set('weight', String(m));
    if (typeof window.update === 'function') window.update();
    set('therProg', 'SNP'); set('therDrug', 'Omnitrope 10 mg');
    document.getElementById('name').value = 'Fikcyjny Test Punktow';
  }, masa);
}

const punkty = (page) => page.evaluate(() => JSON.stringify(window.ghTherapyPoints));
const tabId = (page) => page.evaluate(() => window.VildaPersistence.getTabId());

// Dziennik sygnałów w kolejności wystąpienia:
// E — zdarzenie `vilda:therapy-points-changed` (z adnotacją, czy window jest wtedy zgodne z pamięcią modułu);
// M — zapis listy do pamięci modułu (VildaPersistence jest zamrożony, więc słuchamy zapisu do storage);
// BC — komunikat wysłany na kanał `gh-therapy-sync`; R — odświeżenie monitora (wywołuje je odbiornik app.js);
// | — koniec synchronicznej części kliknięcia.
async function dziennikSygnalow(page) {
  await page.evaluate(() => {
    window.__sygnaly = [];
    const zgodne = () => JSON.stringify(window.VildaPersistence.readModuleJSON('GH_THERAPY_POINTS', []))
      === JSON.stringify(window.ghTherapyPoints);
    document.addEventListener('vilda:therapy-points-changed', (e) => {
      window.__sygnaly.push(`E:${e.detail && e.detail.source}:${zgodne() ? 'zgodne' : 'ROZNE'}`);
    });
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (klucz, wartosc) {
      if (/ghTherapyPoints/.test(String(klucz))) {
        window.__sygnaly.push(`M:${wartosc === JSON.stringify(window.ghTherapyPoints) ? 'lista' : 'INNA'}`);
      }
      return setItem.apply(this, arguments);
    };
    const postMessage = BroadcastChannel.prototype.postMessage;
    BroadcastChannel.prototype.postMessage = function (m) {
      if (this.name === 'gh-therapy-sync') {
        const t = m && m.tabId === window.VildaPersistence.getTabId() ? 'tabId' : JSON.stringify(m && m.tabId);
        window.__sygnaly.push(`BC:${m && m.type}:${t}`);
      }
      return postMessage.apply(this, arguments);
    };
    const odswiez = window.refreshGHTherapyMonitor;
    window.refreshGHTherapyMonitor = function () {
      window.__sygnaly.push('R');
      return odswiez.apply(this, arguments);
    };
  });
}
async function sygnalyPo(page, oczekiwane) {
  await expect.poll(() => page.evaluate(() => window.__sygnaly.slice())).toEqual(oczekiwane);
  await page.waitForTimeout(OKNO_KONTROLNE_MS);
  expect(await page.evaluate(() => window.__sygnaly.splice(0))).toEqual(oczekiwane);
}

// 5a: odbiornik app.js nie korzysta z przycisków zmian punktów monitora — test sprawdza tryb produkcyjny DocPro
// (tylko do odczytu); po odświeżeniu z pamięci modułu wiersz punktu ma przycisk „Edytuj” (w trybie odczytu nieaktywny).
test.describe('odbiornik app.js w trybie produkcyjnym DocPro (tylko do odczytu)', () => {
  test.use({ ghDocProTrybEdycji: false });

  test('E: odbiornik app.js — komunikat z tabId tej karty odświeża monitor z pamięci modułu (typ bez znaczenia); z obcym, pustym albo bez tabId jest ignorowany', async ({ page }) => {
    test.setTimeout(120_000);
    await otworzDocPro(page);
    await ustaw(page, 32);
    await page.evaluate(() => window.ghActivateTab('mon'));
    // Zmiana pamięci modułu z pominięciem monitora: w tym samym dokumencie nie ma zdarzenia storage,
    // więc monitor jej nie widzi, dopóki nie dostanie sygnału.
    await page.evaluate((p) => window.VildaPersistence.writeModuleJSON('GH_THERAPY_POINTS', [p], { force: true }), P3);
    expect(await punkty(page)).toBe('[]');
    await dziennikSygnalow(page);

    // Komunikaty z jednego nadawcy dochodzą do odbiornika w kolejności wysłania, więc gdy przyjdzie
    // odświeżenie po ostatnim (z własnym tabId), cztery wcześniejsze są już obsłużone.
    const tab = await tabId(page);
    await page.evaluate((t) => {
      const nadawca = new BroadcastChannel('gh-therapy-sync');
      nadawca.postMessage({ type: 'update', tabId: 'karta-obca-e2e' });
      nadawca.postMessage({ type: 'update' });
      nadawca.postMessage({ type: 'update', tabId: '' });
      nadawca.postMessage({ type: 'clear' });
      nadawca.postMessage({ type: 'clear', tabId: t });
    }, tab);
    // BC — wysłane przez test; jedno odświeżenie i jedno zdarzenie, mimo typu „clear” lista z modułu zostaje.
    await sygnalyPo(page, [
      'BC:update:"karta-obca-e2e"', 'BC:update:undefined', 'BC:update:""', 'BC:clear:undefined', 'BC:clear:tabId',
      'R', 'E:gh:zgodne',
    ]);
    expect(await punkty(page)).toBe(JSON.stringify([P3]));
    await expect(page.locator('#ghTherapyTbody .edit-gh-pt-btn[data-id="gh-e2e-p3"]')).toHaveCount(1);
  });
});

// ---- Wizyta kontrolna z karty GH/IGF-1 → Terminarz: powiązanie z punktem przez ghPointId ----

