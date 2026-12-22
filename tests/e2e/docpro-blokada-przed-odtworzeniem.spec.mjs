import { expect, test } from '../support/test-czas.mjs';

// Decyzja właściciela GT 3 (2026-12-14). Świeżo otwarty DocPro w powłoce app.html do swojego pierwszego odtworzenia
// sesji nie zapisuje sesji głównej karty. Gdyby lekarz zmienił wtedy listę punktów GH, otyłości albo bisfosfonianów,
// przejście na Start cofnęłoby zmianę. Nie może tego zrobić, bo do końca odtworzenia blokada wizyty
// (vilda_docpro_visit_guard.js, tryb „preparing”) wyłącza przyciski tych list i pola formularzy. Ten test pilnuje
// blokady. Chwila przed odtworzeniem jest wstrzymana: wstawka w docpro.html zgłasza VildaAuthUI.isBootReady() === false,
// dopóki okno powłoki ma flagę __e2eWstrzymajDocPro. Gdy DocPro stanie się tylko stroną do liczenia, bez zapisu dla
// pacjenta (kierunek właściciela, 2026-12-14), test odejdzie razem z zapisem w DocPro.
// Dane wyłącznie FIKCYJNE; własne konto sejfu w efemerycznym profilu.
test.use({ serviceWorkers: 'block' });

const HASLO = 'E2e#DocProBlokada!26';

function wstrzymanieOdtworzeniaDocPro() {
  if (window.__e2eWstrzymanieZalozone) return;
  window.__e2eWstrzymanieZalozone = true;
  let prawdziwe;
  Object.defineProperty(window, 'VildaAuthUI', {
    configurable: true,
    enumerable: true,
    get() { return prawdziwe; },
    set(v) {
      prawdziwe = v;
      if (v && typeof v.isBootReady === 'function' && !v.__e2eOwiniete) {
        const oryg = v.isBootReady;
        v.isBootReady = function () {
          let wstrzymaj = false;
          try { wstrzymaj = window.top.__e2eWstrzymajDocPro === true; } catch (_) { /* bez wstrzymania */ }
          return wstrzymaj ? false : oryg.apply(this, arguments);
        };
        v.__e2eOwiniete = true;
      }
    },
  });
}

async function ramka(page, tytul) {
  await page.waitForFunction((n) => {
    const f = [...document.querySelectorAll('iframe.app-pane')].find((x) => x.title === n);
    return Boolean(f && f.contentWindow && f.contentWindow.VildaPersistence);
  }, tytul, { timeout: 30000 });
  return (await page.$(`iframe.app-pane[title="${tytul}"]`)).contentFrame();
}

// Stan przycisków i pól, które zmieniają listy punktów (GH, otyłość, bisfosfoniany).
const kontrolki = (docpro) => docpro.evaluate(() => {
  const opis = (e) => ({ wylaczony: e.disabled || e.readOnly, blokada: e.hasAttribute('data-docpro-visit-readonly') });
  const wszystkie = (sel) => [...document.querySelectorAll(sel)].map(opis);
  return {
    tryb: document.documentElement.dataset.docproVisitMode || null,
    czeka: window.VildaDataImportExport.isMainSessionRestorePending(),
    // Wynik pierwszego odtworzenia sesji; null, dopóki się nie zakończyło.
    odtworzenie: window.VildaDataImportExport.getInitialMainSessionRestoreState(),
    gh: wszystkie('#btnGhStart, #btnGhContinue, #btnGhEnd, #btnGhRetro, .edit-gh-pt-btn, .delete-gh-pt-btn'),
    otylosc: wszystkie('button[onclick*="obesityAddTherapyPoint"], #obesityWeight'),
    bisfosfoniany: wszystkie('button[onclick*="bisphosAddTherapyPoint"], #bisphosMonWeight'),
  };
});

test('DocPro w powłoce: do pierwszego odtworzenia sesji przyciski list punktów GH, otyłości i bisfosfonianów są nieaktywne', async ({ page }) => {
  test.setTimeout(180_000);
  const bledy = [];
  page.on('pageerror', (e) => bledy.push(String(e && e.message)));
  const wstawka = '<script>(' + wstrzymanieOdtworzeniaDocPro.toString() + ')();</script>';
  await page.context().route(/\/docpro\.html(?:\?[^/]*)?$/, async (trasa) => {
    const odp = await trasa.fetch();
    const html = (await odp.text()).replace(/<head[^>]*>/i, (m) => m + wstawka);
    await trasa.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: html, headers: { 'cache-control': 'no-store' } });
  });
  await page.addInitScript(() => {
    if (window !== window.top) return;
    window.__e2eWstrzymajDocPro = true;
    try {
      window.localStorage.setItem('vilda-terms-accepted-v1', JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() }));
    } catch (_) { /* brak storage — pomiń */ }
  });

  // Konto sejfu i punkt GH zapisany w Karcie na Start (bez pacjenta z sejfu), zanim DocPro się otworzy.
  await page.goto('/app.html#/start', { waitUntil: 'load' });
  let start = await ramka(page, 'Start');
  await start.waitForFunction(() => Boolean(window.VildaVault));
  await start.evaluate(async (pw) => window.VildaVault.createUser(pw, { label: 'e2e', iterations: 10000 }), HASLO);
  await page.reload({ waitUntil: 'load' });
  start = await ramka(page, 'Start');
  await start.waitForFunction(() => window.VildaVault && window.VildaVault.isUnlocked() && Boolean(window.VildaGhPunkty)
    && !document.documentElement.classList.contains('vilda-auth-locked'));
  const punkt = await start.evaluate(() => {
    const A = window.VildaGhPunkty;
    const r = A.polaZPodawanej({ typ: 'start', lata: '12', miesiace: '0', masa: '40', wzrost: '141', wiekKostny: '',
      podawana: '1.1', preparat: 'Omnitrope 10 mg', program: 'SNP', igf1: '', dniIgf: '' }, 'wsteczny');
    if (!r.ok) throw new Error('pola punktu: ' + JSON.stringify(r));
    const p = A.punkt(A.noweId(), r.pola);
    if (!A.zapisz([p]).modul) throw new Error('zapis punktu nieudany');
    return p;
  });

  // DocPro otwarty pierwszy raz: odtworzenie sesji wstrzymane.
  await page.evaluate(() => window.VildaShell.navigate('docpro'));
  const docpro = await ramka(page, 'DocPro');
  await docpro.waitForFunction((id) => typeof window.ghAddTherapyPoint === 'function'
    && Boolean(document.querySelector(`.edit-gh-pt-btn[data-id="${id}"]`))
    && Boolean(document.querySelector('button[onclick*="obesityAddTherapyPoint"]'))
    && Boolean(document.querySelector('button[onclick*="bisphosAddTherapyPoint"]')), punkt.id, { timeout: 30000 });
  await page.waitForTimeout(1000);
  const przed = await kontrolki(docpro);
  // Od #1362 (P-PRO-HISTORY) szkic sesji ma znacznik planu i adapter odczytuje go dopiero po ustaleniu
  // planu (VildaGrowthMode). Przy wstrzymanym starcie uwierzytelniania plan jest nieustalony i wtedy
  // isMainSessionRestorePending() może dawać false, choć pierwsze odtworzenie się nie odbyło. To otwarte
  // pytanie: czy tak ma być, czeka na decyzję właściciela, a test celowo tego nie rozstrzyga (nie sprawdza
  // tu `czeka`). Warunkiem wstępnym jest brak wyniku pierwszego odtworzenia przy trwającej blokadzie wizyty.
  expect(przed.odtworzenie, 'DocPro czeka na pierwsze odtworzenie sesji').toBeNull();
  expect(przed.tryb).toBe('preparing');
  for (const lista of ['gh', 'otylosc', 'bisfosfoniany']) {
    expect(przed[lista].length, lista).toBeGreaterThan(1);
    expect(przed[lista], lista).toEqual(przed[lista].map(() => ({ wylaczony: true, blokada: true })));
  }

  // Koniec startu uwierzytelniania ramki (to samo zdarzenie, które wysyła prawdziwy start): DocPro odtwarza sesję
  // i przyciski znów działają.
  await page.evaluate(() => { window.__e2eWstrzymajDocPro = false; });
  await docpro.evaluate(() => document.dispatchEvent(new Event('vilda:auth-boot-settled')));
  await expect.poll(() => kontrolki(docpro), { timeout: 15000 })
    .toMatchObject({ czeka: false, tryb: 'calculator', odtworzenie: { ready: true } });
  const po = await kontrolki(docpro);
  // Blokada zdjęta ze wszystkich; „Dodaj” i pola masy działają (pozostałe przyciski mogą mieć własne warunki).
  for (const lista of ['gh', 'otylosc', 'bisfosfoniany']) {
    expect(po[lista].map((k) => k.blokada), lista).toEqual(po[lista].map(() => false));
    expect(po[lista].filter((k) => !k.wylaczony).length, lista).toBeGreaterThan(0);
  }
  expect(await docpro.evaluate(() => window.VildaPersistence.readModuleJSON('GH_THERAPY_POINTS', null))).toEqual([punkt]);
  expect(bledy, bledy.join('\n')).toEqual([]);
});

// Prawdziwy DOM i produkcyjny strażnik. Powłoka testowa udostępnia tylko fikcyjną
// tożsamość i przełącznik prawa do edycji, bez zapisu i bez bazy pacjentów.
test('DocPro sprawdza zmienione kontrolki bez ponownych skanów całego formularza i ponownie sprawdza prawo przy kliknięciu', async ({ page }) => {
  await page.route('**/__test-docpro', route => route.fulfill({ contentType: 'text/html', body: `
    <script>window.VildaShell = { captureHomeVisitWriter: () => ({ isCurrent: () => window.edit === true }) };</script>
    <iframe class="app-pane" src="/docpro.html"></iframe>` }));
  await page.route('**/docpro.html', route => route.fulfill({ contentType: 'text/html', body: `
    <script>
      window.__VILDA_HOME_GABINET_PREVIEW__ = true;
      window.VildaAuthUI = { isBootReady: () => true };
      window.VildaDataImportExport = { isMainSessionRestorePending: () => false };
      window.VildaDocproStatePersistence = { isReady: () => true };
      sessionStorage.setItem('vildaCurrentPatientId', 'fikcyjny-pacjent');
    </script>
    <script defer src="/vilda_docpro_visit_guard.js"></script>
    <main class="main-content"><span></span><dialog></dialog>
      <button id="restoreStateBtn" onclick="this.textContent += '!'">Restore</button>
      <input id="native" readonly><div id="ghDeleteOverlay"><button>A</button></div>
    </main>` }));
  await page.goto('/__test-docpro');
  const frame = await (await page.$('iframe')).contentFrame();
  await expect(frame.locator('html')).toHaveAttribute('data-docpro-visit-mode', 'browse');
  await frame.evaluate(() => {
    const query = document.querySelectorAll;
    window.scans = 0;
    document.querySelectorAll = function (selector) {
      // Playwright też wyszukuje pojedyncze elementy w tej ramce.
      if (selector.includes('.main-content input')) window.scans++;
      return query.call(this, selector);
    };
    const main = document.querySelector('main');
    for (let i = 0; i < 30; i++) {
      main.querySelector('span').textContent = String(i);
      window.VildaDocproVisitGuard.refresh();
    }
    main.insertAdjacentHTML('beforeend', '<section><input id="new"><select></select></section>');
    document.querySelector('#ghDeleteOverlay').insertAdjacentHTML('beforeend', '<button>B</button>');
  });
  const field = frame.locator('#new');
  await expect(field).toHaveJSProperty('readOnly', true);
  await expect(frame.locator('select')).toBeDisabled();
  await expect(frame.locator('#ghDeleteOverlay button').first()).toBeEnabled();
  await expect(frame.locator('#ghDeleteOverlay button').last()).toBeDisabled();
  await frame.evaluate(() => {
    document.querySelector('#native').readOnly = false;
    document.querySelector('select').setAttribute('disabled', 'native');
    document.querySelector('dialog').append(document.querySelector('section'));
  });
  await expect(field).toHaveJSProperty('readOnly', false);
  await expect(frame.locator('#native')).toHaveJSProperty('readOnly', true);
  await frame.evaluate(() => document.querySelector('main').append(document.querySelector('section')));
  await expect(field).toHaveJSProperty('readOnly', true);
  await page.evaluate(() => { window.edit = true; });
  await frame.evaluate(() => window.VildaDocproVisitGuard.refresh());
  await expect(field).toHaveJSProperty('readOnly', false);
  await expect(frame.locator('#native')).toHaveJSProperty('readOnly', false);
  await expect(frame.locator('select')).toBeDisabled();
  expect(await frame.evaluate(() => window.scans)).toBe(0);
  // Utrata prawa bez zdarzenia powłoki. Klik użytkownika wstrzymany, natywne przywracanie działa.
  await page.evaluate(() => { window.edit = false; });
  await frame.locator('#restoreStateBtn').click();
  await expect(frame.locator('#restoreStateBtn')).toHaveText('Restore');
  await expect(field).toHaveJSProperty('readOnly', true);
  expect(await frame.evaluate(() => window.scans)).toBe(1);
  await frame.evaluate(() => document.getElementById('restoreStateBtn').click());
  await expect(frame.locator('#restoreStateBtn')).toHaveText('Restore!');
});
