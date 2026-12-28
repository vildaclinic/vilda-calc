import { test as nativeTimersTest } from '@playwright/test';
import { expect, test } from '../support/test-czas.mjs';

// P-PANEL-POWROT (zgłoszenie właściciela 2026-10-12): „karta »Centyle i BMI« oraz przyciski »Podsumowanie wyników«
// i »Zalecenia dietetyczne« skaczą, jak się zmienia strony”.
//
// Zmierzone przed poprawką na prawdziwej powłoce (Start → DocPro → Start, Chromium 1440×1000 i 390×844):
//   - powłoka ukrywa nieaktywny panel przez display:none, więc po ponownym pokazaniu przeglądarka od nowa uruchamia
//     jednorazowe animacje CSS: #metabolicSummarySection (oba przyciski) w pierwszej klatce stała 12 px niżej
//     z opacity 0 i przez 0,45 s podjeżdżała; #intakeCard wjeżdżała o 18 px (ios-enter);
//   - odtworzenie sesji (Gp_p) przeliczało wyniki: #bmiResult, #whResult i #bmiJourneyMount wjeżdżały od nowa
//     z błyskiem tła, a liczba BMI odliczała się od zera (0,1 → 21,9 przez ok. 0,6 s);
//   - 87 próbek widocznych klatek z takim efektem w ciągu ok. 0,5 s (desktop), 224 na telefonie.
// Po poprawce panel pokazany ponownie przez 2 s ma klasę vilda-panel-powrot: animacje wejścia startują jako
// zakończone, liczby nie są odliczane, a po zdjęciu klasy żadna animacja nie rusza od nowa. Dane FIKCYJNE.
// Na obciążonej maszynie (pełny zestaw, 4 workery) klatki potrafią przychodzić rzadko, więc próbnik klatek służy tylko
// do wykrycia ruchu; to, że animacje po oknie działają, sprawdza odczyt w chwili wstawienia i bramka liczb.
test.use({ serviceWorkers: 'block' });

const HASLO = 'E2e#PanelPowrot!26';
const SLEDZONE = ['metabolicSummarySection', 'bmiResult', 'whResult', 'intakeCard'];
// Zgłoszone elementy: sekcja z przyciskami „Podsumowanie wyników” / „Zalecenia dietetyczne” i wyniki karty „Centyle i BMI”.
const ZGLOSZONE = ['metabolicSummarySection', 'bmiResult', 'whResult'];

async function ramka(page, tytul) {
  await page.waitForFunction((n) => {
    const f = [...document.querySelectorAll('iframe.app-pane')].find((x) => x.title === n);
    return Boolean(f && f.contentWindow && f.contentWindow.VildaVault && f.contentWindow.document.readyState === 'complete');
  }, tytul, { timeout: 30000 });
  const uchwyt = await page.$(`iframe.app-pane[title="${tytul}"]`);
  return uchwyt.contentFrame();
}

async function otworzPowloke(page) {
  await page.addInitScript(() => {
    try {
      window.localStorage.setItem('analyticsConsent', 'denied');
      window.localStorage.setItem('vilda-terms-accepted-v1', JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() }));
    } catch (_) { /* brak storage — pomiń */ }
  });
  await page.goto('/app.html', { waitUntil: 'load' });
  const start = await ramka(page, 'Start');
  await start.evaluate(async (pw) => window.VildaVault.createUser(pw, { label: 'e2e', iterations: 10000 }), HASLO);
  return odswiezStart(page);
}

async function odswiezStart(page) {
  await page.reload({ waitUntil: 'load' });
  const start = await ramka(page, 'Start');
  await start.waitForFunction(() => window.VildaVault.isUnlocked() && typeof window.update === 'function'
    && !document.documentElement.classList.contains('vilda-auth-locked'), null, { timeout: 30000 });
  await czekajNaSzkic(start);
  return start;
}

// Pusty Klirens zapisuje własny formularz. Po odświeżeniu strony Start zaczyna z tą kopią, a Klirens odtwarza ją
// przed porównaniem ze szkicem i zachowuje obok pól ich wartości domyślne.
async function odswiezZPustymKlirensem(page) {
  await page.locator('[aria-controls="chrome-sidebar-calculators"]').click();
  await page.locator('a.sidebar-link[href="kalkulator-klirens.html"]').click();
  await expect(page).toHaveURL(/#\/klirens$/);
  await czekajNaSzkic(await ramka(page, 'Kalkulator klirensu'));
  await page.locator('a.sidebar-link[href="index.html"]').click();
  await expect(page).toHaveURL(/#\/start$/);
  await czekajNaSzkic(await ramka(page, 'Start'));
  const start = await odswiezStart(page);
  expect(await start.evaluate(() => window.VildaPersistence.readClcrSession({ fieldsOnly: true }) !== null),
    'własna kopia pustego Klirensu sprzed odświeżenia').toBe(true);
  return start;
}

async function czekajNaSzkic(frame) {
  await frame.waitForFunction(() => window.VildaDataImportExport?.getSaveReadiness().ready
    && window.VildaSaveStatusIndicator?.getCurrentDecision().ready
    && window.parent.VildaShell.captureSessionWriter(window)
    && !window.VildaDataImportExport.isMainSessionRestorePending()
    && !window.VildaPersistence.isAutosaveSuppressed(), null, { timeout: 30000 });
  await frame.evaluate(() => window.VildaDataImportExport.whenInitialMainSessionRestoreSettled());
}

// Karta przeglądarki schodzi w tło, gdy ramka Klirensu nie odtworzyła jeszcze konta, więc plan jest nieustalony.
// Klirens zapisuje wtedy własny pusty formularz, a wspólne dane tracą nazwę. Odtworzenie konta czeka tylko na tę chwilę.
async function klirensWTlePrzedPlanem(page) {
  await page.route(/\/vilda_auth_ui\.js(?:\?.*)?$/, async route => {
    if (new URL(route.request().frame().url()).pathname !== '/kalkulator-klirens.html') return route.continue();
    const response = await route.fetch();
    const wTle = `{
      const przywroc = VildaVault.tryRestoreSession;
      let poPrzejsciu;
      const przejscie = new Promise(resolve => { poPrzejsciu = resolve; });
      VildaVault.tryRestoreSession = async function (...args) {
        await przejscie;
        return przywroc.apply(this, args);
      };
      const nazwa = () => JSON.parse(sessionStorage.getItem('sharedUserData') || 'null')?.name || null;
      window.addEventListener('DOMContentLoaded', () => {
        try {
          const przed = nazwa();
          Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
          document.dispatchEvent(new Event('visibilitychange'));
          delete document.visibilityState;
          window.__e2ePrzejscieWTlo = {
            nieustalony: VildaGrowthMode.pending(), odblokowany: VildaVault.isUnlocked(),
            kopia: VildaPersistence.readClcrSession({ fieldsOnly: true }) !== null, nazwa: [przed, nazwa()],
          };
        } finally {
          poPrzejsciu();
        }
      }, { once: true });
    }\n`;
    await route.fulfill({ response, body: wTle + await response.text() });
  });
}

// Na zajętym urządzeniu Klirens zdąży zapisać własny pusty formularz, zanim przejmie wizytę ze Startu.
// Tu zapisuje go przed każdą klatką, więc kolejność jest zawsze ta sama.
async function klirensZapisanyPrzedPrzejeciem(page) {
  await page.route(/\/inline_kalkulator_klirens_07\.js(?:\?.*)?$/, async route => {
    const response = await route.fetch();
    await route.fulfill({ response, body: await response.text() + `\n{
      const klatka = window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame = fn => klatka(czas => {
        if (VildaPersistence.readClcrSession({ fieldsOnly: true }) !== null && VildaClcrSessionRuntime.saveNow({ force: true }))
          window.__e2ePonowneZapisy = (window.__e2ePonowneZapisy || 0) + 1;
        fn(czas);
      });
    }` });
  });
}

// Zamknięty formularz nie jest autorem wizyty. Nadal ma widzieć ten sam
// zapis Startu, a wymuszenie zapisu nie może dopisać jego wartości domyślnych.
async function sprawdzBanerDocpro(docpro) {
  await expect(docpro.locator('#proGateBanner')).toBeVisible();
  await expect(docpro.locator('#calcForm')).toBeHidden();
  expect(await docpro.evaluate(() => {
    const api = window.VildaDataImportExport;
    const before = window.VildaPersistence.readMainSession();
    return {
      save: api.saveMainSessionNow({ force: true }),
      visit: api.captureCurrentUserDataReadOnly().visit ?? null,
      warning: api.hasUnconfirmedMainSessionWrite(),
      unchanged: JSON.stringify(before) === JSON.stringify(window.VildaPersistence.readMainSession()),
    };
  })).toEqual({ save: false, visit: null, warning: false, unchanged: true });
}

// Chłopiec 9 lat, 135 cm, 40 kg: wyniki karty „Centyle i BMI” i przyciski z #metabolicSummarySection (tryb profesjonalny).
async function pacjentNaStart(start) {
  await start.waitForFunction(() => {
    const pro = document.getElementById('resultsModeToggle');
    if (!pro) return false;
    if (!pro.checked) { pro.checked = true; pro.dispatchEvent(new Event('change', { bubbles: true })); }
    return window.professionalMode === true;
  }, null, { timeout: 15000 });
  await wpisz(start, { sex: 'M', age: '9', ageMonths: '0', weight: '40', height: '135' });
  await expect(start.locator('#metabolicSummaryBtn')).toBeVisible({ timeout: 15000 });
  await expect(start.locator('#dietRecommendationsBtn')).toBeVisible();
  await expect(start.locator('#bmiResult .result-number')).toHaveText('21,9', { timeout: 15000 });
}

const wpisz = (fr, pola) => fr.evaluate((p) => {
  Object.keys(p).forEach((id) => {
    const el = document.getElementById(id);
    if (!el) throw new Error('brak pola ' + id);
    el.value = p[id];
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  });
}, pola);

// Próbnik w ramce Start: w każdej klatce, w której ramka jest widoczna, zapisuje przezroczystość, transformację
// i położenie śledzonych elementów oraz tekst liczby BMI. Styl obliczony zawiera bieżący efekt animacji CSS.
const wlaczProbnik = (fr) => fr.evaluate((ids) => {
  if (window.__probnik) window.__probnik.stop = true;
  const P = { probki: [], liczby: [], klasa: false, stop: false };
  window.__probnik = P;
  const krok = () => {
    if (P.stop) return;
    const fe = window.frameElement;
    if (!(fe && fe.hidden)) {
      ids.forEach((id) => {
        const el = document.getElementById(id);
        if (!el || getComputedStyle(el).display === 'none') return;
        const cs = getComputedStyle(el);
        P.probki.push({ id, op: parseFloat(cs.opacity), tr: cs.transform, top: Math.round(el.getBoundingClientRect().top + window.scrollY) });
      });
      const n = document.querySelector('#bmiResult .result-number');
      if (n) P.liczby.push(n.textContent);
      if (document.documentElement.classList.contains('vilda-panel-powrot')) P.klasa = true;
    }
    requestAnimationFrame(krok);
  };
  requestAnimationFrame(krok);
}, SLEDZONE);

const zatrzymajProbnik = (fr) => fr.evaluate(() => { const P = window.__probnik; P.stop = true; return P; });

// Nowy #bmiResult odczytany w obserwatorze mutacji — w tym samym zadaniu co przebudowa wyników, zanim minie
// jakakolwiek klatka, więc odczyt nie zależy od obciążenia maszyny. Obserwator powstaje po obserwatorze app.js,
// który nadaje kafelkom `animate-in --pulse`, więc widzi już te klasy. Świeża animacja CSS stoi wtedy w chwili 0:
// zwykła daje opacity 0 (początek wjazdu), w trybie powrotu startuje jako zakończona — opacity 1, nic nie biegnie.
const wlaczStraznikaWstawien = (fr) => fr.evaluate(() => {
  if (window.__wstawienia) window.__wstawienia.mo.disconnect();
  const W = { lista: [], mo: null };
  W.mo = new MutationObserver((zmiany) => {
    zmiany.forEach((z) => z.addedNodes.forEach((n) => {
      if (n.nodeType !== 1) return;
      const el = n.id === 'bmiResult' ? n : n.querySelector('#bmiResult');
      if (!el) return;
      const cs = getComputedStyle(el);
      W.lista.push({
        klasa: document.documentElement.classList.contains('vilda-panel-powrot'),
        op: cs.opacity,
        trwajace: el.getAnimations().filter((a) => a.playState === 'running').map((a) => a.animationName),
      });
    }));
  });
  W.mo.observe(document.getElementById('results'), { childList: true, subtree: true });
  window.__wstawienia = W;
});

const odczytajWstawienia = (fr) => fr.evaluate(() => window.__wstawienia.lista);

const bezRuchu = (tr) => !tr || tr === 'none' || tr === 'matrix(1, 0, 0, 1, 0, 0)';

for (const { typ, age, weight, height, bmi, spozycie, przezLab } of [
  { typ: 'opcja rekomendowana', age: 9, weight: 40, height: 135, bmi: '21,9' },
  { typ: 'jedyna opcja', age: 48, weight: 53, height: 145, bmi: '25,2' },
  { typ: 'osobno wybrane PAL spożycia', age: 9, weight: 40, height: 135, bmi: '21,9', spozycie: '1.8' },
  { typ: 'osobno wybrane PAL spożycia przez Lab', age: 9, weight: 40, height: 135, bmi: '21,9', spozycie: '1.8', przezLab: true },
]) test(`Start → DocPro → Start zachowuje szkic bez otwartej karty i automatyczny plan (${typ})`, async ({ page }) => {
  test.setTimeout(150_000);
  const start = await otworzPowloke(page);
  await start.locator('#sex').selectOption('M');
  for (const [id, value] of Object.entries({ age, ageMonths: 0, weight, height })) {
    await start.locator('#' + id).fill(String(value));
  }
  await start.locator('#height').blur();
  await expect(start.locator('#bmiResult .result-number')).toHaveText(bmi, { timeout: 15000 });

  if (spozycie) await start.locator('#intakePal').selectOption(spozycie);
  const szkic = frame => frame.evaluate(() => {
    const api = window.VildaDataImportExport;
    const saved = window.VildaPersistence.readMainSession();
    const current = api.captureCurrentUserDataReadOnly();
    return {
      account: window.VildaVault.getCurrentUser().userId,
      patient: sessionStorage.getItem('vildaCurrentPatientId'),
      pending: api.hasUnconfirmedMainSessionWrite(), intake: saved?.intake?.pal,
      visit: current?.visit, user: current?.user, savedVisit: saved?.visit, savedUser: saved?.user, plan: saved?.plan,
    };
  });
  const user = { sex: 'M', age, ageMonths: 0, height, weight };
  const draft = { patientId: null, visitId: expect.any(String), origin: 'explicit' };
  await expect.poll(() => szkic(start), { timeout: 15000 }).toMatchObject({
    account: expect.any(String), patient: null, pending: false, visit: draft, savedVisit: draft, user, savedUser: user,
    plan: { dietLevel: 'light', dietaWybrana: false, customGoalKg: null, palWybrany: false, palFactor: 1.6 },
    intake: spozycie || '1.6',
  });
  const before = await szkic(start);
  expect(before.visit).toEqual(before.savedVisit);
  if (przezLab) {
    await page.locator('a.sidebar-link[href="przelicznik-jednostek.html"]').click();
    await expect(page).toHaveURL(/#\/lab$/);
    await ramka(page, 'Jednostki laboratoryjne');
  }
  await page.locator('a.sidebar-link[href="docpro.html"]').click();
  await expect(page).toHaveURL(/#\/docpro$/);
  const docpro = await ramka(page, 'DocPro');
  await czekajNaSzkic(docpro);
  await sprawdzBanerDocpro(docpro);
  await expect.poll(() => szkic(docpro)).toEqual({ ...before, visit: undefined });

  await page.locator('a.sidebar-link[href="index.html"]').click();
  await expect(page).toHaveURL(/#\/start$/);
  await expect(page.locator('iframe.app-pane[title="Start"]')).toBeVisible();
  await czekajNaSzkic(start);
  await expect.poll(() => szkic(start)).toEqual(before);
  await expect(start.locator('#intakePal')).toHaveValue(before.intake);
  await expect(start.locator('#palFactor')).toHaveValue('1.6');
  await expect(start.locator('#dietLevel')).toHaveValue('light');
  await expect(start.locator('#bmiResult .result-number')).toHaveText(bmi);
});

for (const { typ, age, height, weight, przezDocpro, przezLab, powrotPrzezDocpro, edycja, nazwisko, intake, wolnyProcesor, wTle, poOdswiezeniu, ponownyZapis } of [
  { typ: 'dziecko, odrębny PAL', age: 9, height: 135, weight: 40, intake: '1.8' },
  { typ: 'dorosły, edycja kreatyniny', age: 32, height: 180, weight: 72, edycja: true },
  { typ: 'dziecko po DocPro', age: 9, height: 135, weight: 40, przezDocpro: true },
  { typ: 'dziecko po DocPro FREE, odrębny PAL', age: 9, height: 135, weight: 40, intake: '1.8', przezDocpro: true },
  { typ: 'DocPro FREE i Jednostki lab. przed pierwszym otwarciem, odrębny PAL', age: 9, height: 135, weight: 40, intake: '1.8', przezDocpro: true, przezLab: true },
  { typ: 'dane osoby w jednym polu Klirensu', age: 9, height: 135, weight: 40, nazwisko: 'PróbaTestowa' },
  { typ: 'niepełne pomiary', age: 9, weight: 40 },
  { typ: 'powrót przez świeży DocPro, odrębny PAL', age: 9, height: 135, weight: 40, intake: '1.8', powrotPrzezDocpro: true },
  { typ: 'powrót przez świeży DocPro, kreatynina', age: 32, height: 180, weight: 72, edycja: true, powrotPrzezDocpro: true },
  { typ: 'procesor 4 razy wolniejszy, kreatynina', age: 32, height: 180, weight: 72, edycja: true, wolnyProcesor: true },
  { typ: 'procesor 4 razy wolniejszy, nazwisko i kreatynina', age: 32, height: 180, weight: 72, edycja: true, nazwisko: 'PróbaTestowa', wolnyProcesor: true },
  { typ: 'karta w tle przed ustaleniem planu, kreatynina', age: 32, height: 180, weight: 72, edycja: true, wTle: true },
  { typ: 'karta w tle przed ustaleniem planu, nazwisko i kreatynina', age: 32, height: 180, weight: 72, edycja: true, nazwisko: 'PróbaTestowa', wTle: true },
  { typ: 'pusty Klirens przed odświeżeniem strony, kreatynina', age: 32, height: 180, weight: 72, edycja: true, poOdswiezeniu: true },
  { typ: 'pusty Klirens zapisany ponownie tuż przed przejęciem wizyty, kreatynina', age: 32, height: 180, weight: 72, edycja: true, poOdswiezeniu: true, ponownyZapis: true },
]) test(`Klirens zachowuje wizytę ze Startu bez aktywnej karty (${typ})`, async ({ page }) => {
  test.setTimeout(120_000);
  // Wczytany w tle panel ma osobną ścieżkę odtworzenia. Opóźniamy tylko
  // odpowiedź dokumentu, aby wymusić pierwsze uruchomienie po zmianie panelu.
  let otworzKlirens;
  if (przezLab || wolnyProcesor || wTle) {
    const aktywny = new Promise(resolve => { otworzKlirens = resolve; });
    await page.route(/\/kalkulator-klirens\.html(?:\?.*)?$/, async route => {
      await aktywny;
      await route.continue();
    });
  }
  let otworzDocpro;
  if (powrotPrzezDocpro) {
    const aktywny = new Promise(resolve => { otworzDocpro = resolve; });
    await page.route(/\/docpro\.html(?:\?.*)?$/, async route => {
      await aktywny;
      await route.continue();
    });
  }
  if (wTle) await klirensWTlePrzedPlanem(page);
  if (ponownyZapis) await klirensZapisanyPrzedPrzejeciem(page);
  let start = await otworzPowloke(page);
  if (poOdswiezeniu) start = await odswiezZPustymKlirensem(page);
  if (nazwisko) await start.locator('#lastName').fill(nazwisko);
  await start.locator('#sex').selectOption('M');
  const dane = { age, ...(height ? { ageMonths: 0, weight, height } : { weight }) };
  for (const [id, value] of Object.entries(dane)) {
    await start.locator('#' + id).fill(String(value));
  }
  if (height) await expect(start.locator('#bmiResult .result-number')).toBeVisible();
  if (intake) await start.locator('#intakePal').selectOption(intake);
  const stan = frame => frame.evaluate(() => {
    const api = window.VildaDataImportExport;
    const zapis = window.VildaPersistence.readMainSession();
    return {
      account: window.VildaVault.getCurrentUser().userId,
      patient: sessionStorage.getItem('vildaCurrentPatientId'),
      pending: api.hasUnconfirmedMainSessionWrite(),
      active: api.captureCurrentUserDataReadOnly()?.visit, saved: zapis?.visit,
      user: zapis?.user, intake: zapis?.intake?.pal, plan: zapis?.plan,
    };
  });
  await expect.poll(() => stan(start), { timeout: 15000 }).toMatchObject({
    account: expect.any(String), patient: null, pending: false,
    saved: { patientId: null, visitId: expect.any(String), origin: 'explicit' },
    user: { ...dane, sex: 'M', ...(nazwisko ? { lastName: nazwisko } : {}) },
    intake: intake || expect.any(String), plan: { palFactor: expect.any(Number) },
  });
  const przed = await stan(start);
  expect(przed.active).toEqual(przed.saved);
  if (przezDocpro) {
    await page.locator('a.sidebar-link[href="docpro.html"]').click();
    const docpro = await ramka(page, 'DocPro');
    await czekajNaSzkic(docpro);
    await sprawdzBanerDocpro(docpro);
    await expect.poll(() => stan(docpro)).toEqual({ ...przed, active: undefined });
  }
  if (przezLab) {
    await page.locator('a.sidebar-link[href="przelicznik-jednostek.html"]').click();
    await expect(page).toHaveURL(/#\/lab$/);
    await ramka(page, 'Jednostki laboratoryjne');
  }
  const cdp = wolnyProcesor ? await page.context().newCDPSession(page) : null;
  await cdp?.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await page.locator('[aria-controls="chrome-sidebar-calculators"]').click();
  await page.locator('a.sidebar-link[href="kalkulator-klirens.html"]').click();
  await expect(page).toHaveURL(/#\/klirens$/);
  otworzKlirens?.();
  const klirens = await ramka(page, 'Kalkulator klirensu');
  await czekajNaSzkic(klirens);
  if (wTle) expect(await klirens.evaluate(() => window.__e2ePrzejscieWTlo)).toEqual({
    nieustalony: true, odblokowany: false, kopia: true, nazwa: [nazwisko || null, null],
  });
  await expect.poll(() => stan(klirens)).toEqual(przed);
  if (ponownyZapis) expect(await klirens.evaluate(() => window.__e2ePonowneZapisy)).toBeGreaterThan(0);
  await expect(klirens.locator('#fullName')).toHaveValue(nazwisko || '');
  if (edycja) {
    await klirens.locator('#formulaPicker').selectOption('egfr_cr_cys');
    await klirens.locator('#Scr').fill('1');
    await klirens.locator('#Scr').blur();
    // Autozapis Klirensu czeka 300 ms od ostatniej zmiany. Przy 4 razy wolniejszym procesorze jeden odczyt trwa
    // 1–2 s, więc domyślne 5 s mijało tuż przed zapisem, choć kreatynina była w polu i zapis następował.
    await expect.poll(() => klirens.evaluate(() => window.VildaPersistence.readClcrSession()?.inputs?.Scr),
      { timeout: wolnyProcesor ? 20_000 : 5_000 }).toBe('1');
  }
  if (powrotPrzezDocpro) {
    await page.locator('a.sidebar-link[href="docpro.html"]').click();
    await expect(page).toHaveURL(/#\/docpro$/);
    otworzDocpro();
    const docpro = await ramka(page, 'DocPro');
    await czekajNaSzkic(docpro);
    expect(await docpro.evaluate(() => window.VildaDataImportExport.getInitialMainSessionRestoreState().reason)).toBe('kept-form');
    await expect.poll(() => stan(docpro)).toEqual(przed);
    expect(await docpro.evaluate(() => [
      window.VildaPersistence.readMainSession()?.clcr?.inputs?.Scr,
      window.VildaPersistence.readClcrSession()?.inputs?.Scr,
    ])).toEqual(edycja ? ['1', '1'] : ['', '']);
  }
  await page.locator('a.sidebar-link[href="index.html"]').click();
  await expect(page).toHaveURL(/#\/start$/);
  await czekajNaSzkic(start);
  await expect.poll(() => stan(start)).toEqual(przed);
  if (edycja) {
    await expect.poll(() => start.evaluate(() => [
      window.VildaPersistence.readMainSession()?.clcr?.inputs?.Scr,
      window.VildaPersistence.readClcrSession()?.inputs?.Scr,
    ])).toEqual(['1', '1']);
  }
  await cdp?.send('Emulation.setCPUThrottlingRate', { rate: 1 });
});

test('powrót na Start po zmianie panelu: karta „Centyle i BMI” i przyciski podsumowania nie wjeżdżają od nowa, BMI nie odlicza się od zera', async ({ page }) => {
  test.setTimeout(150_000);
  const start = await otworzPowloke(page);
  await pacjentNaStart(start);

  await page.evaluate(() => window.VildaShell.navigate('docpro'));
  const docpro = await ramka(page, 'DocPro');
  await czekajNaSzkic(docpro);

  await wlaczStraznikaWstawien(start);
  await wlaczProbnik(start);
  const liczbyWOknie = await page.evaluate(() => {
    window.VildaShell.navigate('start');
    return document.querySelector('iframe.app-pane[title="Start"]').contentWindow.vildaShouldAnimateNumbers();
  });
  await expect(page.locator('iframe.app-pane[title="Start"]')).toBeVisible();
  // Obserwuj całe okno powrotu, łącznie z pierwszą klatką po zdjęciu klasy.
  await start.waitForFunction(() => window.__probnik.klasa
    && !document.documentElement.classList.contains('vilda-panel-powrot'), null, { timeout: 10000 });
  const P = await zatrzymajProbnik(start);

  for (const id of SLEDZONE) {
    const ruch = P.probki.filter((p) => p.id === id && (p.op < 0.999 || !bezRuchu(p.tr)));
    expect(ruch.slice(0, 3), `${id}: żadna widoczna klatka nie pokazuje wjazdu ani zanikania`).toEqual([]);
  }
  for (const id of ZGLOSZONE) {
    const gory = P.probki.filter((p) => p.id === id).map((p) => p.top);
    expect(gory.length, `${id}: próbki z widocznych klatek`).toBeGreaterThan(0);
    expect(Math.max(...gory) - Math.min(...gory), `${id}: położenie w dokumencie stałe`).toBeLessThanOrEqual(1);
  }
  expect(P.liczby.length).toBeGreaterThan(0);
  expect([...new Set(P.liczby)], 'liczba BMI od pierwszej klatki ma wartość końcową').toEqual(['21,9']);
  expect(P.klasa, 'panel pokazany ponownie jest w trybie powrotu').toBe(true);
  expect(liczbyWOknie, 'w oknie powrotu liczby nie są odliczane').toBe(false);
  for (const w of (await odczytajWstawienia(start)).filter((x) => x.klasa)) {
    expect(w, 'wynik przebudowany w oknie powrotu startuje bez animacji').toEqual({ klasa: true, op: '1', trwajace: [] });
  }

  // Po oknie uspokojenia klasa znika, a zwykła zmiana danych znów animuje wyniki — tryb powrotu niczego nie wyłącza na stałe.
  await start.waitForFunction(() => !document.documentElement.classList.contains('vilda-panel-powrot'), null, { timeout: 5000 });
  expect(await start.evaluate(() => window.vildaShouldAnimateNumbers()), 'po oknie liczby znów są odliczane').toBe(true);
  await wlaczStraznikaWstawien(start);
  await wpisz(start, { weight: '41' });
  await expect(start.locator('#bmiResult .result-number')).toHaveText('22,5', { timeout: 15000 });
  const poOknie = await odczytajWstawienia(start);
  expect(poOknie.length, 'zmiana masy przebudowała wynik').toBeGreaterThan(0);
  for (const w of poOknie) {
    expect(w.klasa, 'po oknie panel nie jest w trybie powrotu').toBe(false);
    expect(w.op, 'nowy wynik po zmianie masy wjeżdża jak dotąd: animacja startuje od opacity 0').toBe('0');
    expect(w.trwajace, 'nowy wynik po zmianie masy ma biegnącą animację wjazdu').toContain('fadeSlideUp');
  }
});

test('zdjęcie klasy trybu powrotu nie wznawia animacji: dłuższa jednorazowa animacja zaczęta w oknie zostaje zakończona', async ({ page }) => {
  test.setTimeout(150_000);
  const start = await otworzPowloke(page);
  await page.evaluate(() => window.VildaShell.navigate('ustawienia'));
  await ramka(page, 'Ustawienia');
  await page.waitForTimeout(800);
  await page.evaluate(() => window.VildaShell.navigate('start'));
  // Element z klasą .animate-in i czasem 5 s (dłuższym niż okno): w oknie startuje jako zakończony. Bez dokończenia
  // animacji przy zdjęciu klasy wróciłoby mu zwykłe opóźnienie 0 s i w połowie animacji znów byłby półprzezroczysty.
  await start.evaluate(() => {
    const el = document.createElement('div');
    el.id = 'e2ePanelPowrotProbka';
    el.className = 'animate-in';
    el.textContent = 'Próbka animacji (test e2e)';
    el.style.animationDuration = '5s';
    // Do body, nie do #results: bez danych pacjenta #results jest ukryty, a w ukrytym poddrzewie animacje nie biegną.
    document.body.appendChild(el);
  });
  expect(await start.evaluate(() => document.documentElement.classList.contains('vilda-panel-powrot'))).toBe(true);
  expect(await start.evaluate(() => getComputedStyle(document.getElementById('e2ePanelPowrotProbka')).opacity)).toBe('1');
  await start.waitForFunction(() => !document.documentElement.classList.contains('vilda-panel-powrot'), null, { timeout: 5000 });
  const stan = await start.evaluate(() => {
    const el = document.getElementById('e2ePanelPowrotProbka');
    const trwajace = el.getAnimations().filter((a) => a.playState === 'running').map((a) => a.animationName);
    return { opacity: getComputedStyle(el).opacity, trwajace };
  });
  expect(stan, 'po oknie próbka jest w stanie końcowym, bez trwającej animacji').toEqual({ opacity: '1', trwajace: [] });
});

// Rodzaj rzeczywistej nawigacji po F5 jest częścią dowodu. Zegar testowy
// w test-czas.mjs nie udostępnia PerformanceNavigationTiming.
for (const odswiez of [false, true]) nativeTimersTest(
  'DocPro FREE nie przejmuje szkicu i pozwala opuścić niezmieniony baner ' +
    (odswiez ? 'po F5 z ręcznym PAL spożycia' : 'po szybkim wpisaniu pomiarów na Starcie'),
  async ({ page }) => {
    nativeTimersTest.setTimeout(120_000);
    const start = await otworzPowloke(page);
    const user = odswiez
      ? { sex: 'M', age: 9, ageMonths: 0, weight: 40, height: 135 }
      : { sex: 'F', age: 1, ageMonths: 3, weight: 10, height: 78 };
    // Jeden obrót pętli zdarzeń. Również przy zgodnej siatce zablokowany formularz
    // nie może przejąć szkicu ani dopisać domyślnych wartości.
    await wpisz(start, user);
    if (odswiez) await start.locator('#intakePal').selectOption('1.8');
    else await expect(start.locator('#sourceWho')).toBeChecked({ timeout: 15000 });
    const sesja = frame => frame.evaluate(() => window.VildaPersistence.readMainSession());
    await expect.poll(() => sesja(start), { timeout: 15000 }).toMatchObject({
      visit: { visitId: expect.any(String), patientId: null, origin: 'explicit' }, user,
      ...(odswiez ? { intake: { pal: '1.8' }, plan: { palFactor: 1.6 } } : {}),
    });
    const przed = await sesja(start);
    await page.locator('a.sidebar-link[href="docpro.html"]').click();
    await expect(page).toHaveURL(/#\/docpro$/);
    let docpro = await ramka(page, 'DocPro');
    await czekajNaSzkic(docpro);
    if (odswiez) {
      await page.reload({ waitUntil: 'load' });
      docpro = await ramka(page, 'DocPro');
      await czekajNaSzkic(docpro);
      expect(await page.evaluate(() => performance.getEntriesByType('navigation')[0].type)).toBe('reload');
    }
    await expect(docpro.locator('#proGateBanner')).toBeVisible();
    await expect(docpro.locator('#calcForm')).toBeHidden();
    const zastany = await sesja(docpro);
    // Powłoka wymusza zapis po wybraniu DocPro. Sam wybór siatki
    // kończy się czasem już po ostatnim zaplanowanym zapisie pól.
    if (!odswiez) expect(zastany.zscore.dataSource).toBe('WHO');
    expect(zastany.visit).toEqual(przed.visit);
    await sprawdzBanerDocpro(docpro);
    expect(await sesja(docpro)).toEqual(zastany);
    await page.locator('a.sidebar-link[href="index.html"]').click();
    await expect(page).toHaveURL(/#\/start$/);
    const powrot = await ramka(page, 'Start');
    await czekajNaSzkic(powrot);
    await expect.poll(() => powrot.evaluate(() => {
      const data = window.VildaDataImportExport.captureCurrentUserDataReadOnly();
      return { visit: data.visit, user: data.user, pal: data.intake.pal, patient: sessionStorage.getItem('vildaCurrentPatientId') };
    })).toEqual({ visit: przed.visit, user: przed.user, pal: przed.intake.pal, patient: null });
    expect((await sesja(powrot)).visit).toEqual(przed.visit);
    expect(await powrot.evaluate(async () => (await window.VildaVault.listPatients()).length)).toBe(0);
  },
);
