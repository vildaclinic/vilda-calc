// P-OTYLOSC-DO-KARTY, etap 3, krok 1: siatka przypadków zakładki „💊 Zalecenia” karty „Leczenie otyłości”
// (obesity_therapy.js) z zamrożonym wynikiem.
//
// Zakładka działa w PRAWDZIWYM Chromium na minimalnej stronie wyciętej z docpro.html w czasie testu: te same znaczniki
// <script> (adres z ?v=, kolejność, atrybuty) dla plików, z których korzysta zakładka, te same pola #age, #ageMonths,
// #weight i #height oraz ten sam fragment znaczników karty — od przycisku #toggleObesityTherapy do końca panelu
// „Zalecenia”. Fragmenty są szukane po stałych kotwicach w treści docpro.html (nie po numerach wierszy); każda kotwica
// musi wystąpić dokładnie raz. Lekarz działa prawdziwymi zdarzeniami (fill, click, selectOption), a okno potwierdzenia
// leku poza ChPL dla wieku (window.confirm) jest prawdziwe — odpowiada na nie Playwright, „tak” albo „nie” według
// przypadku. Okno, którego przypadek się nie spodziewa, albo brak oczekiwanego okna to błąd przebiegu.
// Wynik zamraża to, co lekarz widzi albo może otworzyć widocznym przyciskiem: „Kopiuj” jest klikany tylko, gdy jest
// widoczny, a informacje o dawkowaniu, informacje dodatkowe i źródła mają treść tylko wtedy, gdy sekcja jest widoczna
// albo otwiera ją widoczny przycisk — inaczej null (szczegóły przy odczytajWStronie).
//
// Strona zastępuje tylko otoczenie, którego karta szuka w oknie, i niczego nie liczy:
// - navigator.clipboard.writeText — odbiera tekst przycisku „📋 Kopiuj zalecenia” (już po VildaSchowek). Siatka klika
//   ten przycisk tylko wtedy, gdy lekarz go widzi (jak siatka GH); przy ukrytym pasku akcji zapisuje, że był niewidoczny;
// - widoczny #abxButtonWrapper — pasek modułów profesjonalnych, który w docpro.html pokazuje dopiero weryfikacja PWZ;
//   obesity_therapy.js co sekundę chowa kartę, gdy tego paska nie widać.
// Moduł nie czyta daty ani strefy; zegar jest mimo to zamrożony (page.clock), a kontekst ma pl-PL i Europe/Warsaw.
// Wszystkie dane są fikcyjne.
//
// Pomocnik importuje wyłącznie moduły node:* i nic nie czyta przy imporcie: listę PLIKI ma importować reguła wyboru
// scenariuszy E2E (tests/support/odlamki-e2e.mjs), którą ładują też Vitest i konfiguracja WebKit.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const KORZEN = new URL('../../', import.meta.url);
export const PLIK_WZORCA = new URL('../fixtures/otylosc-zalecenia-wzorzec.json', import.meta.url);
export const ADRES = 'http://127.0.0.1:4173/__otylosc-zalecenia-siatka.html';
export const ADRES_DOCPRO = 'http://127.0.0.1:4173/docpro.html';

// Skrypty zakładki w kolejności i z atrybutami z docpro.html. Monitor leczenia (obesity_therapy_monitor.js) nie wchodzi:
// „Zalecenia” liczą bez niego, a siatka zamraża wyłącznie „Zalecenia”.
export const SKRYPTY = ['vilda_html.js', 'vilda_init.js', 'obesity_response_criteria.js', 'vilda_schowek.js', 'vilda_otylosc_leki_dane.js',
  'obesity_therapy.js'];
// Pliki repozytorium, od których zależy wynik siatki: skrypty strony testowej i docpro.html, z którego strona jest wycięta.
export const PLIKI = [...SKRYPTY, 'docpro.html'];

// Kotwice w docpro.html: początek i koniec fragmentu karty oraz pola danych użytkownika, które czyta obesity_therapy.js.
const KARTA_OD = '<div id="obesityButtonWrapper"';
const KARTA_DO = '</div><!-- /obesityTabRecPanel -->';
const POLA = ['age', 'ageMonths', 'weight', 'height'];

// Data dnia na zapas — moduł jej nie czyta. Wtorek 2026-12-01, 9:00 czasu polskiego.
export const DZIS = '2026-12-01T09:00:00+01:00';

// Atrapa schowka: ta sama na stronie minimalnej (skrypt w <head>) i na pełnym docpro.html (skrypt startowy kontekstu).
export const ATRAPA_SCHOWKA = `window.__siatka = { kopie: [] };
Object.defineProperty(navigator, 'clipboard', { configurable: true,
  value: { writeText(tekst) { window.__siatka.kopie.push(String(tekst)); return Promise.resolve(); } } });`;

function docpro() {
  return readFileSync(new URL('docpro.html', KORZEN), 'utf8');
}

function jedynyIndeks(html, kotwica) {
  const i = html.indexOf(kotwica);
  if (i < 0 || html.indexOf(kotwica, i + 1) >= 0) throw new Error('docpro.html: kotwica musi wystąpić dokładnie raz: ' + kotwica);
  return i;
}

export function znacznikiSkryptow(html = docpro()) {
  const znaczniki = [];
  for (const m of html.matchAll(/<script\b[^>]*\bsrc="([^"?]+)(\?v=[^"]*)?"[^>]*>\s*<\/script>/g)) {
    if (SKRYPTY.includes(m[1])) znaczniki.push(m[0]);
  }
  const brak = SKRYPTY.filter((plik) => !znaczniki.some((z) => z.includes(`src="${plik}`)));
  if (brak.length) throw new Error('docpro.html nie ładuje: ' + brak.join(', '));
  if (znaczniki.length !== SKRYPTY.length) throw new Error('docpro.html ładuje któryś skrypt zakładki więcej niż raz');
  return znaczniki;
}

export function polaDanych(html = docpro()) {
  return POLA.map((id) => {
    const znalezione = [...html.matchAll(new RegExp(`<input\\b[^>]*\\bid="${id}"[^>]*>`, 'g'))];
    if (znalezione.length !== 1) throw new Error(`docpro.html: pole #${id} musi wystąpić dokładnie raz`);
    return znalezione[0][0];
  });
}

export function fragmentKarty(html = docpro()) {
  const od = jedynyIndeks(html, KARTA_OD), koniec = jedynyIndeks(html, KARTA_DO) + KARTA_DO.length;
  if (koniec <= od) throw new Error('docpro.html: koniec panelu „Zalecenia” przed przyciskiem karty');
  // Fragment kończy się na panelu „Zalecenia”, wewnątrz #obesityCard — domykamy kartę.
  return html.slice(od, koniec) + '\n</div>';
}

export function stronaTestowa() {
  const html = docpro();
  const [wiek, miesiace, masa, wzrost] = polaDanych(html);
  return `<!doctype html><html lang="pl"><head><meta charset="utf-8"><title>Siatka „Zaleceń” leczenia otyłości</title>
<script>
${ATRAPA_SCHOWKA}
</script>
${znacznikiSkryptow(html).join('\n')}
</head><body>
<label>Wiek ${wiek}</label>
<label>Miesiące ${miesiace}</label>
<label>Masa ${masa}</label>
<label>Wzrost ${wzrost}</label>
<div id="abxButtonWrapper" class="module-btn-wrapper" style="display:flex;"></div>
${fragmentKarty(html)}
</body></html>`;
}

// ---- Siatka ----
// Wiek w latach (pole #age; puste = brak wieku). Brzegi grup wiekowych ChPL: 5|6, 11|12, 17|18.
export const WIEKI = ['', '0', '5', '6', '8', '11', '12', '14', '17', '18', '40'];
// Masa [kg] i wzrost [cm]; puste = pole niewypełnione. Braki i zero, progi masy dzieci i młodzieży (<45 kg, ≤60 kg),
// progi BMI 27 i 30 przy 200 cm (BMI 26,96 / 26,99 / 27 / 29,96 / 29,99 / 30) i brzegi zmiennoprzecinkowe przy 170 cm
// (78,02 → 26,9965; 78,03 → 27,000000000000004; 86,69 → 29,9965; 86,7 → 30,000000000000004).
export const MASA_WZROST = [
  ['', ''], ['', '170'], ['95', ''], ['120', '0'],
  ['30', '135'], ['44.9', '150'], ['45', '150'], ['60', '160'], ['60.1', '160'],
  ['107.84', '200'], ['107.96', '200'], ['108', '200'], ['119.84', '200'], ['119.96', '200'], ['120', '200'],
  ['78.02', '170'], ['78.03', '170'], ['86.69', '170'], ['86.7', '170'], ['150', '170'],
];

const pole = (selektor, wartosc) => (wartosc === '' ? [] : [['wypelnij', selektor, wartosc]]);
const dane = (wiek, masa, wzrost) => [...pole('#age', wiek), ...pole('#weight', masa), ...pole('#height', wzrost), ['kliknij', '#toggleObesityTherapy']];
const lek = (substancja, preparat) => [['wybierz', '#obesitySubstance', substancja], ['wybierz', '#obesityBrand', preparat]];

// Leki z karty: substancje i preparaty z list wyboru, wiek rejestracji z dopisku „— ChPL od N r.ż.” przy wieku 0.
// Siatka nie zakłada ich z góry; wiek rejestracji decyduje tylko o tym, czy przypadek czeka na okno potwierdzenia
// (wtedy dostaje dwa warianty: „tak” i „nie”), a sam wynik i tak jest odczytywany z karty.
export function przypadkiGlowne(leki) {
  const przypadki = [];
  for (const wiek of WIEKI) {
    for (const [masa, wzrost] of MASA_WZROST) {
      for (const { substancja, chplOdWieku, preparaty } of leki) {
        for (const preparat of preparaty) {
          const pozaChpl = wiek !== '' && Number(wiek) < chplOdWieku;
          for (const odpowiedz of pozaChpl ? ['tak', 'nie'] : [null]) {
            przypadki.push({
              id: [`wiek=${wiek || '-'}`, `masa=${masa || '-'}`, `wzrost=${wzrost || '-'}`, preparat, odpowiedz ? 'poza ChPL: ' + odpowiedz : 'bez okna'].join(' | '),
              kroki: [...dane(wiek, masa, wzrost), ...lek(substancja, preparat)], odpowiedzi: odpowiedz ? [odpowiedz] : [],
            });
          }
        }
      }
    }
  }
  return przypadki;
}

// Kilka kolejnych kroków lekarza: pamięć zgody na lek poza ChPL, zmiana danych po wyborze leku, wiek ułamkowy i ujemny,
// stan karty przed wyborem leku. S8 sprawdza stan, którego nie ma żaden przypadek główny (każdy wybiera lek): komunikat
// zamiast zaleceń, nieaktywna lista preparatów, brak ramki kwalifikacji i ukryty pasek akcji, czyli „Kopiuj” jest
// niewidoczny i nieklikany. Gdyby przycisk pokazał się przed wyborem leku, S8 da różnicę (kopiujWidoczny, dymek).
export function przypadkiSekwencji() {
  return [
    { id: 'S1 wiek 11 l. i 11 mies. (miesiące pomijane) | wegovy | poza ChPL: tak',
      kroki: [...dane('11', '62', '160'), ['wypelnij', '#ageMonths', '11'], ...lek('semaglutide', 'wegovy')], odpowiedzi: ['tak'] },
    { id: 'S2 wiek ułamkowy 17.5 wpisany ręcznie | mysimba | poza ChPL: tak',
      kroki: [...dane('17.5', '95', '180'), ...lek('naltrexone_bupropion', 'mysimba')], odpowiedzi: ['tak'] },
    { id: 'S3 saxenda przy 40 l., potem wiek 5 bez ponownego wyboru (odmowa bez okna)',
      kroki: [...dane('40', '95', '180'), ...lek('liraglutide', 'saxenda'), ['wypelnij', '#age', '5']], odpowiedzi: [] },
    { id: 'S4 wegovy przy 11 l. — tak, potem zmiana masy (zgoda zapamiętana)',
      kroki: [...dane('11', '62', '160'), ...lek('semaglutide', 'wegovy'), ['wypelnij', '#weight', '58']], odpowiedzi: ['tak'] },
    { id: 'S5 wegovy przy 11 l. — tak, potem 14 l., potem znów 11 l. (odmowa bez okna)',
      kroki: [...dane('11', '62', '160'), ...lek('semaglutide', 'wegovy'), ['wypelnij', '#age', '14'], ['wypelnij', '#age', '11']], odpowiedzi: ['tak'] },
    { id: 'S6 wegovy przy 11 l. — nie, potem ponowny wybór preparatu — tak',
      kroki: [...dane('11', '62', '160'), ...lek('semaglutide', 'wegovy'), ['wybierz', '#obesityBrand', ''], ['wybierz', '#obesityBrand', 'wegovy']], odpowiedzi: ['nie', 'tak'] },
    { id: 'S7 saxenda przy 40 l., potem zmiana substancji na tirzepatyd',
      kroki: [...dane('40', '95', '180'), ...lek('liraglutide', 'saxenda'), ['wybierz', '#obesitySubstance', 'tirzepatide']], odpowiedzi: [] },
    { id: 'S8 karta bez wyboru leku (pasek akcji z „Kopiuj” ukryty)', kroki: [...dane('40', '95', '180')], odpowiedzi: [] },
    { id: 'S9 wiek -1 wpisany ręcznie | saxenda | poza ChPL: tak',
      kroki: [...dane('-1', '20', '110'), ...lek('liraglutide', 'saxenda')], odpowiedzi: ['tak'] },
    { id: 'S10 wiek ułamkowy 17.5 wpisany ręcznie | wegovy | bez okna (zdanie o objawach ze strony przewodu pokarmowego)',
      kroki: [...dane('17.5', '70', '170'), ...lek('semaglutide', 'wegovy')], odpowiedzi: [] },
    { id: 'S11 wiek 80 l. | mysimba | uwaga o wieku powyżej 75 lat (Z28)',
      kroki: [...dane('80', '95', '170'), ...lek('naltrexone_bupropion', 'mysimba')], odpowiedzi: [] },
    { id: 'S12 wiek 75 l. | saxenda | uwaga o wieku od 75 lat (Z28)',
      kroki: [...dane('75', '95', '170'), ...lek('liraglutide', 'saxenda')], odpowiedzi: [] },
  ];
}

// ---- Przebieg w przeglądarce ----
// Limity kroków. Bez nich krok, który nie może się wykonać (np. bramka PRO przestała pokazywać kartę albo
// obesity_therapy.js pada przy starcie), czekałby do limitu całego testu, a na CI z ponowieniem — do limitu zadania
// odłamka, bez treści błędu w logu. Pomocnik tworzy konteksty sam (browser.newContext), a próby poza Playwright Test
// też z niego korzystają, więc limity stoją przy kontekście, nie tylko w konfiguracji testu. Zwykły przypadek trwa
// poniżej sekundy, otwarcie strony — kilkaset milisekund.
export const LIMIT_KROKU = 15_000;
export const LIMIT_NAWIGACJI = 30_000;

export function ustawLimity(context) {
  context.setDefaultTimeout(LIMIT_KROKU);
  context.setDefaultNavigationTimeout(LIMIT_NAWIGACJI);
}

// Czytelny błąd przebiegu: co się działo (przypadek, krok), pierwsza linia komunikatu Playwrighta albo cały komunikat
// z dziennikiem wywołania (lokator, na który krok czekał) i błędy strony z tej chwili.
function bladPrzebiegu(gdzie, e, bledyStrony, { calyKomunikat = false } = {}) {
  const komunikat = String(e && e.message || e);
  return new Error(`${gdzie}: ${calyKomunikat ? komunikat : komunikat.split('\n')[0]}`
    + (bledyStrony.length ? ' — błędy strony: ' + bledyStrony.join(' | ') : ''), { cause: e });
}

export async function przygotujKontekst(context) {
  const strona = stronaTestowa();
  await context.route(ADRES, (route) => route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: strona }));
  await context.route('**/*', (route) => {
    const url = new URL(route.request().url());
    return url.hostname === '127.0.0.1' ? route.fallback() : route.abort();
  });
}

// Zegar Playwrighta należy do kontekstu przeglądarki: każdy równoległy pracownik ma własny kontekst.
export async function nowyKontekst(browser) {
  const context = await browser.newContext({ locale: 'pl-PL', timezoneId: 'Europe/Warsaw', serviceWorkers: 'block' });
  ustawLimity(context);
  await przygotujKontekst(context);
  return context;
}

// Błędy funkcji startowych z window.vildaOnReady (vilda_init.js): VildaInit je łapie i zapisuje (getErrors), więc nie
// przychodzą jako pageerror. page.evaluate nie ma własnego limitu, a strona z zablokowanym wątkiem (np. pętla przy
// starcie) nigdy nie odpowie — odczyt ma limit LIMIT_KROKU i wtedy oddaje opis braku odpowiedzi.
async function bledyInicjalizacji(page) {
  let zegar = null;
  const brak = new Promise((gotowe) => {
    zegar = setTimeout(() => gotowe(['(strona nie odpowiada od ' + LIMIT_KROKU / 1000
      + ' s — brak odczytu VildaInit.getErrors)']), LIMIT_KROKU);
  });
  const odczyt = page.evaluate(() => (window.VildaInit && typeof window.VildaInit.getErrors === 'function'
    ? window.VildaInit.getErrors().map((b) => b.name + ': ' + (b.error && b.error.message)) : [])).catch(() => []);
  try {
    return await Promise.race([odczyt, brak]);
  } finally {
    clearTimeout(zegar);
  }
}

// Otwarcie strony z czekaniem na gotowość zakładki. Gdy strona nie dojdzie do gotowości (np. wyjątek przy starcie
// obesity_therapy.js), wyjątek po LIMIT_KROKU niesie błędy strony i błędy inicjalizacji modułów z otwarcia; błąd
// inicjalizacji przy gotowej stronie też kończy przypadek.
// Na stronie minimalnej VildaInit ma jedną rejestrację (obesity-therapy:init). Na pełnym docpro.html (test „próbka
// równoważności”) getErrors() obejmuje funkcje startowe wszystkich modułów strony (kilkadziesiąt rejestracji z ponad
// 20 plików, m.in. app.js przez vildaAppOnReady i custom-fixes.js), więc — jak pageerror — test czerwieni błąd startu
// każdego z nich. Reguła SIATKA_ZALECEN_OTYLOSCI takich zmian nie wybiera; wykrywa je nocna regresja albo pelny_e2e.
export async function otworzStrone(page, adres = ADRES) {
  const bledyStartu = [];
  const naBlad = (blad) => bledyStartu.push(String(blad && blad.message || blad));
  page.on('pageerror', naBlad);
  let init = null;
  try {
    await page.clock.setFixedTime(new Date(DZIS));
    await page.goto(adres, { waitUntil: 'load' });
    await page.waitForFunction(() => document.readyState === 'complete'
      && Boolean(window.ObesityResponseCriteria && window.VildaSchowek && window.VildaHtml)
      && document.querySelectorAll('#obesitySubstance option').length > 1, null, { timeout: LIMIT_KROKU });
    init = await bledyInicjalizacji(page);
    if (init.length) throw new Error('błędy inicjalizacji modułów: ' + init.join(' | '));
  } catch (e) {
    // Odczyt po gotowości jest już w komunikacie; bez gotowości czytamy błędy inicjalizacji teraz.
    const dopisz = init !== null ? [] : await bledyInicjalizacji(page);
    throw bladPrzebiegu('otwarcie ' + adres, e, [...bledyStartu, ...dopisz.map((b) => 'inicjalizacja ' + b)]);
  } finally {
    page.off('pageerror', naBlad);
  }
}

// Leki z karty przy wieku 0 — wtedy każdy lek stoi w grupie „Poza ChPL dla tego wieku” z dopiskiem wieku rejestracji.
export async function lekiKarty(page, bledy) {
  const naOkno = async (okno) => { bledy.push('leki karty: nieoczekiwane okno: ' + okno.message()); await okno.dismiss(); };
  const bledyStrony = [], naBlad = (blad) => bledyStrony.push(String(blad && blad.message || blad));
  page.on('dialog', naOkno);
  try {
    await otworzStrone(page);
    page.on('pageerror', naBlad);
    await page.fill('#age', '0');
    await page.click('#toggleObesityTherapy');
    const opcje = await page.locator('#obesitySubstance option').evaluateAll((lista) => lista.filter((o) => o.value)
      .map((o) => ({ substancja: o.value, etykieta: o.textContent })));
    const leki = [];
    for (const { substancja, etykieta } of opcje) {
      const m = / — ChPL od (\d+) r\.ż\.$/.exec(etykieta);
      if (!m) bledy.push(`leki karty: przy wieku 0 brak dopisku wieku rejestracji: ${etykieta}`);
      await page.selectOption('#obesitySubstance', substancja);
      const preparaty = await page.locator('#obesityBrand option').evaluateAll((lista) => lista.map((o) => o.value).filter(Boolean));
      leki.push({ substancja, chplOdWieku: m ? Number(m[1]) : 0, preparaty });
    }
    return leki;
  } catch (e) {
    throw bladPrzebiegu('leki karty', e, bledyStrony, { calyKomunikat: true });
  } finally {
    page.off('dialog', naOkno);
    page.off('pageerror', naBlad);
  }
}

// Kroki lekarza. Na stronie minimalnej — prawdziwe zdarzenia Playwrighta. Na pełnym docpro.html karta i pola stoją za
// blokadą sejfu i bramką PRO (tych modułów siatka nie sprawdza), więc tam kroki ustawiają wartość i wysyłają te same
// zdarzenia, na które słucha obesity_therapy.js (input i change), jak tests/e2e/otylosc-kryteria-chpl.spec.mjs.
async function krokPrawdziwy(page, [akcja, selektor, wartosc]) {
  if (akcja === 'wypelnij') await page.fill(selektor, wartosc);
  else if (akcja === 'wybierz') await page.selectOption(selektor, wartosc);
  else if (akcja === 'kliknij') await page.click(selektor);
  else throw new Error('nieznany krok: ' + akcja);
}

async function krokSkryptem(page, [akcja, selektor, wartosc]) {
  await page.evaluate(([a, s, w]) => {
    const e = document.querySelector(s);
    if (a === 'kliknij') { e.click(); return; }
    e.value = w;
    e.dispatchEvent(new Event('input', { bubbles: true }));
    e.dispatchEvent(new Event('change', { bubbles: true }));
  }, [akcja, selektor, wartosc ?? '']);
}

// Wszystko, co zakładka pokazuje i kopiuje. Wykonywane w przeglądarce — funkcja nie może sięgać poza siebie.
async function odczytajWStronie() {
  const el = (id) => document.getElementById(id);
  const tekst = (e) => (e ? e.textContent.replace(/\s+/g, ' ').trim() : null);
  const widoczny = (id) => { const e = el(id); return e ? e.style.display !== 'none' && !e.hidden : null; };
  // Widoczność dla lekarza: ani element, ani żaden jego przodek w karcie nie ma display:none ani atrybutu hidden.
  // Sama karta (#obesityCard) nie wchodzi do sprawdzenia: na stronie minimalnej otwiera ją prawdziwy klik, a prawdziwe
  // kroki wymagają widocznych pól wyboru, natomiast na pełnym docpro.html chowa ją co sekundę bramka PRO, której
  // siatka nie sprawdza. To samo sprawdzenie rozstrzyga o przycisku „Kopiuj” i o sekcjach informacji.
  const widocznyWKarcie = (e) => {
    if (!e) return false;
    for (let x = e; x && x.id !== 'obesityCard'; x = x.parentElement) if (x.style.display === 'none' || x.hidden) return false;
    return true;
  };
  const punkty = (id) => Array.from(el(id)?.querySelectorAll('li') || []).map(tekst);
  const opcje = (id) => Array.from(el(id).children).map((c) => (c.tagName === 'OPTGROUP'
    ? { grupa: c.label, opcje: Array.from(c.children).map((o) => [o.value, o.textContent]) } : [c.value, c.textContent]));
  const wynik = el('obesityResult');
  const blok = wynik.querySelector(':scope > div');
  const zalecenia = wynik.querySelector('ol') ? {
    tytul: tekst(blok.querySelector(':scope > div')),
    punkty: Array.from(blok.querySelectorAll(':scope > ol > li')).map((li) => {
      const kopia = li.cloneNode(true);
      kopia.querySelectorAll('ul').forEach((ul) => ul.remove());
      return { tekst: tekst(kopia), pogrubiony: Boolean(li.querySelector(':scope > strong')),
        wypunktowania: Array.from(li.querySelectorAll(':scope > ul > li')).map(tekst) };
    }),
  } : null;
  const odczyt = {
    substancje: opcje('obesitySubstance'), wybranaSubstancja: el('obesitySubstance').value,
    preparaty: opcje('obesityBrand'), wybranyPreparat: el('obesityBrand').value, preparatWylaczony: el('obesityBrand').disabled,
    kwalifikacja: widoczny('obesityEligibilityBox') ? { naglowek: tekst(el('obesityEligibilityBox').querySelector('div')), uwagi: punkty('obesityEligibilityBox') } : null,
    zalecenia, komunikat: zalecenia ? null : tekst(wynik),
    doSchowka: el('obesityCopyRec').dataset.copyText || '',
    pasekAkcji: widoczny('obesityActionsRow'),
  };
  // „📋 Kopiuj zalecenia” klikamy tylko wtedy, gdy lekarz go widzi (widocznyWKarcie), jak przyciski w siatce GH.
  // Przycisk niewidoczny (np. ukryty pasek akcji po odmowie w oknie albo przed wyborem leku) nie jest klikany, a wynik
  // zapisuje to jawnie: kopiujWidoczny: false, skopiowano: null, dymek: null. Po kliknięciu dymek ustawia się dopiero
  // po obietnicy schowka — czekamy na niego, nie na stały czas. Dymek to pierwszy niepusty .copy-tooltip: na pełnym
  // docpro.html takie dymki tworzą też inne moduły (np. nadciśnienie), a na świeżo wczytanej stronie wszystkie są
  // puste, więc wynik nie zależy od kolejności skryptów.
  const kopiuj = el('obesityCopyRec');
  odczyt.kopiujWidoczny = widocznyWKarcie(kopiuj);
  odczyt.skopiowano = null;
  odczyt.dymek = null;
  if (odczyt.kopiujWidoczny) {
    const przed = window.__siatka.kopie.length;
    kopiuj.click();
    const dymek = () => Array.from(document.querySelectorAll('.copy-tooltip')).map(tekst).find(Boolean) || null;
    for (let i = 0; i < 400 && !dymek(); i += 1) await new Promise((r) => { setTimeout(r, 5); });
    odczyt.skopiowano = window.__siatka.kopie.length > przed ? window.__siatka.kopie[window.__siatka.kopie.length - 1] : null;
    odczyt.dymek = dymek();
  }
  // Informacje o dawkowaniu, informacje dodatkowe i źródła: treść tylko wtedy, gdy lekarz może ją zobaczyć — sekcja
  // jest widoczna albo otwiera ją widoczny przycisk. Jak w obesity_therapy.js: „Informacje o dawkowaniu”
  // (#obesityShowDosing) przełącza #obesityDoseSection, „Informacje dodatkowe i źródła” (#obesityShowExtras) —
  // #obesityInfoSection, a „Źródła” (#obesityShowSources, wewnątrz #obesityInfoSection) — #obesitySourcesSection;
  // pierwsze dwa przyciski stoją w pasku akcji. Siatka nie zakłada tego z góry: klika widoczny przycisk (jak „Kopiuj”)
  // i bierze treść tylko wtedy, gdy po kliknięciu sekcja jest widoczna. Źródła czytamy po informacjach dodatkowych,
  // bo dopiero otwarte informacje odsłaniają przycisk „Źródła”. Inaczej (ukryty pasek akcji: przed wyborem leku albo
  // preparatu, po odmowie w oknie lub bez okna) pole ma wartość null — także wtedy, gdy ukryta sekcja zachowała
  // w DOM treść z poprzedniego stanu karty.
  const otworz = (tresc, przycisk) => {
    if (widocznyWKarcie(el(tresc))) return true;
    if (!widocznyWKarcie(el(przycisk))) return false;
    el(przycisk).click();
    return widocznyWKarcie(el(tresc));
  };
  odczyt.dawkowanie = otworz('obesityDoseContent', 'obesityShowDosing') ? tekst(el('obesityDoseContent')) : null;
  odczyt.info = otworz('obesityInfoList', 'obesityShowExtras') ? punkty('obesityInfoList') : null;
  odczyt.zrodla = otworz('obesitySourcesList', 'obesityShowSources')
    ? Array.from(el('obesitySourcesList').querySelectorAll('a')).map((a) => [a.textContent, a.getAttribute('href')]) : null;
  return odczyt;
}

// Kolejność pól wyniku przypadku — ta sama dla przebiegu i dla wzorca po rozwinięciu słownika.
const POLA_WYNIKU = ['okna', 'substancje', 'wybranaSubstancja', 'preparaty', 'wybranyPreparat', 'preparatWylaczony', 'kwalifikacja',
  'zalecenia', 'komunikat', 'doSchowka', 'pasekAkcji', 'kopiujWidoczny', 'skopiowano', 'dymek', 'dawkowanie', 'info', 'zrodla'];
const uporzadkuj = (w) => Object.fromEntries(POLA_WYNIKU.map((k) => [k, w[k]]));

// Jeden przypadek na świeżej stronie: kroki lekarza z odpowiedziami w oknach potwierdzenia, potem odczyt zakładki.
// Krok, który się nie wykona (np. niewidoczny przycisk karty), kończy przypadek po LIMIT_KROKU wyjątkiem z id przypadku,
// dziennikiem wywołania Playwrighta (na co krok czekał) i błędami strony z tego przypadku.
export async function wykonaj(page, p, bledy, { adres = ADRES, kroki = 'prawdziwe' } = {}) {
  const okna = [], odpowiedzi = [...p.odpowiedzi];
  const naOkno = async (okno) => {
    if (!odpowiedzi.length) { bledy.push(`${p.id}: nieoczekiwane okno: ${okno.message()}`); await okno.dismiss(); return; }
    const odpowiedz = odpowiedzi.shift();
    okna.push({ typ: okno.type(), tekst: okno.message(), odpowiedz });
    await (odpowiedz === 'tak' ? okno.accept() : okno.dismiss());
  };
  const bledyStrony = [], naBlad = (blad) => bledyStrony.push(String(blad && blad.message || blad));
  page.on('dialog', naOkno);
  try {
    await otworzStrone(page, adres);
    page.on('pageerror', naBlad);
    for (const krok of p.kroki) await (kroki === 'prawdziwe' ? krokPrawdziwy(page, krok) : krokSkryptem(page, krok));
    if (odpowiedzi.length) bledy.push(`${p.id}: brak oczekiwanego okna potwierdzenia (${odpowiedzi.length})`);
    return uporzadkuj({ ...(await page.evaluate(odczytajWStronie)), okna });
  } catch (e) {
    throw bladPrzebiegu(p.id, e, bledyStrony, { calyKomunikat: true });
  } finally {
    page.off('dialog', naOkno);
    page.off('pageerror', naBlad);
  }
}

// Przypadki rozdzielone na równoległych pracowników; każdy ma własny kontekst przeglądarki i własną stronę.
// rownolegle = 4: siatka zajmuje do 4 rdzeni naraz. W odłamku CI (runner z 4 vCPU) dzieli je z innymi workerami
// Playwrighta, a czas z tabeli czasów E2E (suma czasów testów) tego obciążenia nie oddaje.
// Wyjątek w przypadku (np. przekroczony limit kroku) zatrzymuje pozostałych pracowników po ich bieżącym przypadku,
// a całość kończy się błędem z treścią pierwszego wyjątku — bez czekania na limit testu.
export async function wykonajWszystkie(browser, przypadki, { rownolegle = 4, przygotuj } = {}) {
  const wyniki = new Map(), bledy = [], awarie = [];
  let nastepny = 0;
  async function pracownik() {
    const context = await nowyKontekst(browser);
    try {
      if (przygotuj) await przygotuj(context);
      const page = await context.newPage();
      page.on('pageerror', (blad) => bledy.push(String(blad && blad.stack || blad)));
      while (!awarie.length && nastepny < przypadki.length) {
        const p = przypadki[nastepny++];
        wyniki.set(p.id, await wykonaj(page, p, bledy));
      }
    } catch (e) {
      awarie.push(e);
    } finally {
      await context.close();
    }
  }
  await Promise.all(Array.from({ length: rownolegle }, pracownik));
  if (awarie.length) {
    throw new Error(`Siatka „Zaleceń” przerwana (wyjątków: ${awarie.length}; wykonane przypadki: ${wyniki.size} z ${przypadki.length}). `
      + `Pierwszy: ${awarie[0].message}`, { cause: awarie[0] });
  }
  return { wyniki: Object.fromEntries(przypadki.map((p) => [p.id, wyniki.get(p.id)])), bledy };
}

// ---- Wzorzec ----
// Jeden przypadek na wiersz. Krótkie części wyniku (okna, wybór, uwagi kwalifikacyjne, komunikat, pasek akcji,
// widoczność przycisku „Kopiuj”, dymek, lista preparatów) stoją w wierszu przypadku dosłownie. Trzy długie bloki,
// wspólne dla wielu przypadków, stoją raz w słowniku pod kluczem „rodzaj-<8 znaków sha256 treści>”: lista substancji,
// tekst zaleceń (lista w karcie, tekst do schowka i tekst skopiowany) oraz informacje o dawkowaniu, informacje
// dodatkowe i źródła (null, gdy lekarz nie może ich zobaczyć ani otworzyć widocznym przyciskiem — zob.
// odczytajWStronie). Bez słownika plik miałby ok. 7 MB.
const BLOKI = {
  substancje: (w) => w.substancje,
  zalecenia: (w) => ({ zalecenia: w.zalecenia, doSchowka: w.doSchowka, skopiowano: w.skopiowano }),
  informacje: (w) => ({ dawkowanie: w.dawkowanie, info: w.info, zrodla: w.zrodla }),
};

function klucz(rodzaj, blok) {
  return rodzaj + '-' + createHash('sha256').update(JSON.stringify(blok)).digest('hex').slice(0, 8);
}

function zwin(w, slownik) {
  const odwolania = {};
  for (const [rodzaj, wytnij] of Object.entries(BLOKI)) {
    const blok = wytnij(w), k = klucz(rodzaj, blok), tekst = JSON.stringify(blok);
    if (slownik.has(k) && JSON.stringify(slownik.get(k)) !== tekst) throw new Error('kolizja klucza słownika: ' + k);
    slownik.set(k, blok);
    odwolania[rodzaj] = k;
  }
  return { okna: w.okna, wybor: [w.wybranaSubstancja, w.wybranyPreparat], preparatWylaczony: w.preparatWylaczony,
    kwalifikacja: w.kwalifikacja, komunikat: w.komunikat, pasekAkcji: w.pasekAkcji, kopiujWidoczny: w.kopiujWidoczny,
    dymek: w.dymek, preparaty: w.preparaty, ...odwolania };
}

function rozwin(z, slownik) {
  const blok = (k) => { if (!(k in slownik)) throw new Error('wzorzec: brak bloku słownika ' + k); return slownik[k]; };
  return uporzadkuj({ okna: z.okna, substancje: blok(z.substancje), wybranaSubstancja: z.wybor[0], preparaty: z.preparaty,
    wybranyPreparat: z.wybor[1], preparatWylaczony: z.preparatWylaczony, kwalifikacja: z.kwalifikacja,
    ...blok(z.zalecenia), komunikat: z.komunikat, pasekAkcji: z.pasekAkcji, kopiujWidoczny: z.kopiujWidoczny, dymek: z.dymek,
    ...blok(z.informacje) });
}

export const CZESCI = ['glowne', 'sekwencje'];

export function tekstWzorca(wynik) {
  const slownik = new Map();
  const czesci = Object.fromEntries(CZESCI.map((c) => [c, Object.entries(wynik[c]).map(([id, w]) => [id, zwin(w, slownik)])]));
  const obiekt = (wcieciePar, pary) => pary.map(([k, v], i) => `${wcieciePar}${JSON.stringify(k)}: ${JSON.stringify(v)}${i < pary.length - 1 ? ',' : ''}`);
  const wiersze = ['{', ...['opis', 'dzis', 'leki'].map((k) => ` ${JSON.stringify(k)}: ${JSON.stringify(wynik[k])},`),
    ' "slownik": {', ...obiekt('  ', [...slownik]), ' },'];
  CZESCI.forEach((c, i) => wiersze.push(` ${JSON.stringify(c)}: {`, ...obiekt('  ', czesci[c]), i < CZESCI.length - 1 ? ' },' : ' }'));
  return wiersze.join('\n') + '\n}\n';
}

// Wzorzec czytany leniwie (w teście, nie przy imporcie) i rozwinięty do pełnego wyniku każdego przypadku.
// Końce linii CRLF (checkout z core.autocrlf=true) zamieniamy na LF: generator pisze LF, a kontrola bajtowa w specu
// ma wykrywać ręczne poprawki, nie ustawienia gita. JSON.stringify zapisuje CR w treści jako \r, więc surowe CR
// w pliku to wyłącznie końce linii.
export function wczytajWzorzec() {
  const tekst = readFileSync(PLIK_WZORCA, 'utf8').replace(/\r\n/g, '\n');
  const surowy = JSON.parse(tekst);
  const rozwiniete = Object.fromEntries(CZESCI.map((c) => [c, Object.fromEntries(Object.entries(surowy[c]).map(([id, z]) => [id, rozwin(z, surowy.slownik)]))]));
  return { tekst, opis: surowy.opis, dzis: surowy.dzis, leki: surowy.leki, ...rozwiniete };
}
