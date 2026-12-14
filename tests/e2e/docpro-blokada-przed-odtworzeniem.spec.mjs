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
  expect(przed.czeka, 'DocPro czeka na pierwsze odtworzenie sesji').toBe(true);
  expect(przed.tryb).toBe('preparing');
  for (const lista of ['gh', 'otylosc', 'bisfosfoniany']) {
    expect(przed[lista].length, lista).toBeGreaterThan(1);
    expect(przed[lista], lista).toEqual(przed[lista].map(() => ({ wylaczony: true, blokada: true })));
  }

  // Koniec startu uwierzytelniania ramki (to samo zdarzenie, które wysyła prawdziwy start): DocPro odtwarza sesję
  // i przyciski znów działają.
  await page.evaluate(() => { window.__e2eWstrzymajDocPro = false; });
  await docpro.evaluate(() => document.dispatchEvent(new Event('vilda:auth-boot-settled')));
  await expect.poll(() => kontrolki(docpro), { timeout: 15000 }).toMatchObject({ czeka: false, tryb: 'calculator' });
  const po = await kontrolki(docpro);
  // Blokada zdjęta ze wszystkich; „Dodaj” i pola masy działają (pozostałe przyciski mogą mieć własne warunki).
  for (const lista of ['gh', 'otylosc', 'bisfosfoniany']) {
    expect(po[lista].map((k) => k.blokada), lista).toEqual(po[lista].map(() => false));
    expect(po[lista].filter((k) => !k.wylaczony).length, lista).toBeGreaterThan(0);
  }
  expect(await docpro.evaluate(() => window.VildaPersistence.readModuleJSON('GH_THERAPY_POINTS', null))).toEqual([punkt]);
  expect(bledy, bledy.join('\n')).toEqual([]);
});
