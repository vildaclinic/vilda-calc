// P-OTYLOSC-WPISY-FUNKCJE (docs/OTYLOSC_DO_KARTY_PLAN.md, etap 3, krok 3): porównanie czystych funkcji
// vilda_otylosc_wpisy.js z PRAWDZIWYM monitorem DocPro, prawdziwą Kartą pacjenta i prawdziwymi „Postępami”.
// Atrapą jest tylko DOM (tests/support/atrapa-dom-lekka.mjs); reguły cykli, dziennik, kryteria ChPL i silnik BMI-SDS
// z tablicami są produkcyjne. Bez tablic BMI-SDS byłoby „—” po obu stronach i porównanie nic by nie mówiło.
// Dane wyłącznie FIKCYJNE.
import { atrapaDokumentu } from './atrapa-dom-lekka.mjs';
import { loadBrowserScript } from './load-browser-script.mjs';
import { funkcjaZ, oknoZSilnikiem, zrodlo } from './silnik-bmi.mjs';

export const PLIK = 'vilda_otylosc_wpisy.js';
export const kopia = (x) => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));
const J = JSON.stringify;

/** Moduł ze źródła (domyślnie produkcyjnego) w podanym oknie. Testy kontrolne podają tu źródło zepsute. */
export function modul(okno, kod = zrodlo(PLIK)) {
  new Function('window', 'globalThis', kod)(okno, okno);
  return okno.VildaOtyloscWpisy;
}

/** Źródło modułu z jedną podmianą. Fragment musi występować dokładnie raz, inaczej psulibyśmy nie to, co opisuje test. */
export function zepsuty(z, na) {
  const czesci = zrodlo(PLIK).split(z);
  if (czesci.length !== 2) throw new Error(`fragment występuje ${czesci.length - 1} razy: ${z}`);
  return czesci.join(na);
}

// ── Atrapa strony ───────────────────────────────────────────────────────────────────────────────────────────────────

const OPCJE = [...zrodlo('docpro.html').match(/<select id="obesityMonDrug"[\s\S]*?<\/select>/)[0]
  .matchAll(/<option value="([^"]*)"(?: data-substance="([^"]*)")?>([^<]*)</g)].map(([, value, substance = '', text]) => ({ value, substance, text }));
const WYBIERZ = '– wybierz –';
/** Leki spoza listy monitora: inny preparat i dawne wpisy z pustą pozycją listy (samą albo z rozpoznaną substancją). */
const LEKI_SPOZA_LISTY = { orlistat: { drug: 'Orlistat', substance: '' }, 'wybierz-nic': { drug: WYBIERZ, substance: WYBIERZ },
  wybierz: { drug: WYBIERZ, substance: 'Liraglutyd (agonista receptora GLP‑1)' } };
/** Lek z listy monitora w docpro.html, zapisany tak jak we wpisie; '' — brak leku. */
export function lek(v) {
  if (LEKI_SPOZA_LISTY[v]) return { ...LEKI_SPOZA_LISTY[v] };
  const o = v ? OPCJE.find((x) => x.value === v) : null;
  return o ? { drug: o.text, substance: o.substance } : { drug: '', substance: '' };
}

/** Dokument atrapy z polami formularza: `value`, `style`, `dataset`, dispatchEvent i getElementById z pamięcią (id są stałe). */
function dokument({ zPamieci = true } = {}) {
  const doc = atrapaDokumentu();
  const rozszerz = (tworz) => (...a) => {
    const e = tworz(...a);
    return Object.assign(e, { value: '', style: {}, dataset: {}, dispatchEvent: (z) => { e.dispatch(z.type); return true; } });
  };
  doc.createElement = rozszerz(doc.createElement);
  doc.createElementNS = rozszerz(doc.createElementNS);
  doc.createTextNode = (t) => { const w = doc.createElement('#text'); w.textContent = t; return w; };
  doc.removeEventListener = () => {};
  doc.querySelectorAll = () => [];
  doc.querySelector = () => null;
  if (!zPamieci) return doc;
  const pola = new Map();
  doc.head = doc.createElement('head');
  doc.getElementById = (id) => {
    if (id === 'vildaLoadChoiceModal') return null;
    if (!pola.has(id)) pola.set(id, Object.assign(doc.createElement('div'), { id }));
    return pola.get(id);
  };
  return doc;
}

function listaLekow(doc) {
  const l = Object.assign(doc.createElement('select'), { id: 'obesityMonDrug', selectedIndex: 0,
    options: OPCJE.map((o) => ({ value: o.value, text: o.text, getAttribute: (n) => (n === 'data-substance' ? o.substance : null) })) });
  return Object.defineProperty(l, 'value', {
    get: () => l.options[l.selectedIndex]?.value ?? '',
    set: (v) => { l.selectedIndex = l.options.findIndex((o) => o.value === String(v)); },
  });
}

/** Pole <input type="date">: tekst, który nie jest datą RRRR-MM-DD, przeglądarka zamienia na pusty. */
function poleDaty(e) {
  let v = '';
  const jestData = (t) => /^\d{4}-\d{2}-\d{2}$/.test(t) && new Date(t + 'T00:00:00Z').toJSON()?.slice(0, 10) === t;
  return Object.defineProperty(e, 'value', { get: () => v, set: (t) => { v = jestData(String(t)) ? String(t) : ''; } });
}

const POLA = { wiek: 'obesityAge', mies: 'obesityAgeMonths', masa: 'obesityWeight', wzrost: 'obesityHeight', data: 'obesityDate', dawka: 'obesityDose' };
const RODZAJE = ['start', 'continue', 'end'];
/** Pole modułu → pole formularza, na które monitor stawia fokus przy odmowie (przy braku wieku i masy nie stawia go wcale). */
const FOKUS = { wzrost: 'obesityHeight', lek: 'obesityMonDrug', data: 'obesityDate' };

/**
 * Cały produkcyjny obesity_therapy_monitor.js. Bez pacjenta (jak formularz siatki przypadków): lista żyje w oknie, więc
 * jedna strona służy wielu przypadkom. `kto({ plec, siatka })` ustawia to, co tabela czyta ze strony.
 */
export function monitor() {
  const okno = oknoZSilnikiem(), doc = dokument(), pamiec = new Map(), pytania = [];
  const guziki = Object.fromEntries(RODZAJE.map((t) => [t, doc.createElement('button')]));
  const lista = listaLekow(doc), pole = (id) => (id === 'obesityMonDrug' ? lista : pozostale(id));
  const pozostale = doc.getElementById;
  doc.getElementById = pole;
  poleDaty(pole('obesityDate'));
  doc.querySelector = (s) => { const m = /^#obesityMonitorSection \.obm-visit button\[data-typ="(\w+)"\]$/.exec(s); return m ? guziki[m[1]] : null; };
  const magazyn = { getItem: (k) => pamiec.get(k) ?? null, setItem: (k, v) => pamiec.set(k, String(v)), removeItem: (k) => pamiec.delete(k) };
  const zdarzenia = new EventTarget();
  Object.assign(okno, { document: doc, sessionStorage: magazyn, localStorage: magazyn, CustomEvent, Event, self: okno, top: okno, parent: okno,
    alert() {}, confirm: (t) => { pytania.push(t); return true; }, setTimeout: () => 0, clearTimeout() {}, innerWidth: 1440, innerHeight: 900,
    addEventListener: zdarzenia.addEventListener.bind(zdarzenia), removeEventListener: zdarzenia.removeEventListener.bind(zdarzenia),
    dispatchEvent: zdarzenia.dispatchEvent.bind(zdarzenia), _vildaCurrentPatientId: null,
    VildaPersistence: { readModuleJSON: (k, brak) => JSON.parse(pamiec.get(k) ?? 'null') ?? brak, writeModuleJSON: (k, v) => { pamiec.set(k, J(v)); return true; } } });
  loadBrowserScript('vilda_cykle_leczenia.js', okno);
  new Function('window', 'globalThis', 'document', 'CustomEvent', 'Event', 'setTimeout', 'clearTimeout', 'getComputedStyle', zrodlo('obesity_therapy_monitor.js'))(
    okno, okno, doc, CustomEvent, Event, () => 0, () => {}, (e) => ({ display: e.hidden ? 'none' : 'block', getPropertyValue: () => '' }));

  const zKlasa = (e) => { const r = e.querySelector('.obm-red'); return e.textContent + (r ? ` {${r.className}}` : ''); };
  // Komórka rodzaju: nazwa i data w osobnych elementach.
  const komorka = (td) => { const d = td.querySelector('.obm-date'); return d ? `${td.children[0].textContent} / ${d.textContent}` : zKlasa(td); };
  const komunikat = () => {
    const m = pole('obesityTherapyActionMsg');
    if (m.hidden || !m.children.length) return null;
    return { klasa: m.className, tekst: m.children[0].textContent, przyciski: m.querySelectorAll('button').map((b) => b.textContent) };
  };
  const m = { okno, pole, pytania, komunikat,
    kto({ plec = '', siatka = 'OLAF' } = {}) { pole('sex').value = plec; okno.bmiSource = siatka; },
    ustaw(punkty) { okno.obesityTherapyMonitorZakonczEdycje(); okno.obesityTherapyMonitorSetPoints(kopia(punkty)); },
    punkty: () => okno.obesityTherapyPoints,
    popraw: (id) => okno.obesityEditTherapyPoint(id),
    /** pola: { wiek, mies, masa, wzrost, data, dawka, lek } — tylko podane; potem zdarzenia, które odświeżają przydział. */
    wpisz(pola) {
      for (const [k, v] of Object.entries(pola)) { if (k === 'lek') lista.value = v; else pole(POLA[k]).value = String(v ?? ''); }
      pole('obesityDate').dispatchEvent(new Event('input'));
    },
    pola: () => ({ ...Object.fromEntries(Object.entries(POLA).map(([k, id]) => [k, String(pole(id).value)])), lek: lista.value }),
    /** Zapis przyciskiem rodzaju. Zeruje fokus i pytania, żeby skutek dotyczył tylko tej czynności. */
    zapisz(typ, poprawka) { pytania.length = 0; doc.activeElement = null; (poprawka ? okno.obesitySaveTherapyPointEdit : okno.obesityAddTherapyPoint)(typ); },
    klik(napis) { pytania.length = 0; pole('obesityTherapyActionMsg').querySelectorAll('button').find((b) => b.textContent === napis).click(); },
    fokus: () => (doc.activeElement ? doc.activeElement.id : null),
    /** Bloki tabeli tak, jak zapisuje je siatka z przeglądarki (otylosc-monitor-siatka.mjs). */
    tabela() {
      return pole('obesityTherapyTableWrap').children.map((c) => {
        if (c.className === 'obm-gap') return { przerwa: c.textContent };
        const [glowa, tab] = c.children;
        const tr = tab.querySelectorAll('tr');
        return { naglowek: glowa.children.filter((x) => x.className !== 'obm-ctoggle').map(zKlasa).join(' | '), ukryte: !!tab.hidden,
          kolumny: tr[0].children.map((x) => x.textContent).join(' | '), wiersze: tr.slice(1).map((x) => x.children.slice(0, -1).map(komorka).join(' | ')) };
      });
    },
    przydzial: () => ({ tekst: pole('obesityTherapyAssign').hidden ? null : pole('obesityTherapyAssign').textContent,
      powody: Object.fromEntries(RODZAJE.map((t) => [t, guziki[t].getAttribute('aria-disabled') === 'true' ? pole('obesityWhy-' + t).textContent : null])) }),
  };
  return m;
}

/** Pola formularza monitora jako wpis dla modułu — tak jak poda je okno Karty: liczby surowym tekstem. */
export const wpisZPol = (p, type) => ({ type, ageYears: p.wiek, ageMonths: p.mies, weight: p.masa, height: p.wzrost, dateISO: p.data, dose: p.dawka, ...lek(p.lek) });

// ── Wynik modułu zapisany tak jak wynik monitora ────────────────────────────────────────────────────────────────────

const KLASA = { spadek: ' {obm-red good}', wzrost: ' {obm-red bad}', 'bez-zmian': ' {obm-red}', null: '' };
const zmianaTekst = (z) => z.tekst + KLASA[z.ocena];

export function tabelaJakMonitor(cykle) {
  return cykle.flatMap((c) => [{
    naglowek: ['Cykl ' + c.numer, ...c.znaczniki, [c.lek, c.daty, c.czas && c.czas.tekst, c.liczba].filter(Boolean).join(' · '),
      ...(c.wynik ? [c.wynik.podpis + ' ' + zmianaTekst(c.wynik.zmiana)] : [])].join(' | '),
    ukryte: c.zwiniety,
    kolumny: ['Rodzaj wizyty', 'Wiek', 'Masa (kg)', 'Wzrost (cm)', 'BMI', 'BMI-SDS', 'Dawka',
      'Redukcja masy' + c.dopisekZmiany, 'Redukcja BMI' + c.dopisekZmiany, 'Akcje'].join(' | '),
    wiersze: c.wiersze.map((w) => [w.rodzaj + (w.data ? ' / ' + w.data : ''), w.wiek, w.masa, w.wzrost, w.bmi.tekst, w.sds.tekst, w.dawka,
      zmianaTekst(w.zmianaMasy), zmianaTekst(w.zmianaBmi)].join(' | ')),
  }, ...(c.przerwa ? [{ przerwa: c.przerwa.tekst }] : [])]);
}

export const przydzialJakMonitor = (r) => ({ tekst: (r && r.tekst) || null,
  powody: Object.fromEntries(RODZAJE.map((t) => [t, (r && r.rodzaje[t].powod) || null])) });

// ── Porównania: '' — zgodne, inaczej nazwa pierwszej różnicy ────────────────────────────────────────────────────────

export function porownajTabele(m, W, punkty, kto) {
  m.kto(kto);
  m.ustaw(punkty);
  return J(m.tabela()) === J(tabelaJakMonitor(W.tabela(m.punkty(), kto))) ? '' : 'tabela';
}

// Punkt do zapisu: bez numeru (nadaje go monitor albo okno) i bez BMI (liczy je dziennik).
const doZapisu = ({ id: _id, bmi: _bmi, ...p }) => J(Object.fromEntries(Object.entries({ ...p, drug: p.drug || '', substance: p.substance || '' }).sort()));
const poZmianie = (lista, nowy) => J(lista.map((p) => [p === nowy ? 'ten wpis' : p.id, doZapisu(p)]));
/** Numer z bieżącą chwilą, jak nadaje go monitor przed sprawdzeniem reguł (Dznumer), gdy nie ma zapisanego pacjenta. */
const numer = () => `${Date.now()}-aaaaa`;

/**
 * Jedno dodanie albo poprawka: odmowa i jej tekst, wybór i jego oba skutki, fokus, pytania, zapisany punkt, lista po zmianie.
 * Moduł dostaje listę SPRZED wczytania do monitora: ten ją wtedy czyści („– wybierz –” to brak leku), a Karta ma surową.
 */
export function porownajWpis(m, W, { lista, edytowany = null, pola, typ }, nota = () => {}) {
  m.ustaw(lista);
  if (edytowany) m.popraw(edytowany);
  m.wpisz(pola);
  const przed = kopia(m.punkty()), wpisane = m.pola(), wpis = wpisZPol(wpisane, typ);
  const w = W.sprawdzWpis(kopia(lista), kopia(wpis), { edytowany, idNowego: numer() });
  m.zapisz(typ, !!edytowany);
  const msg = m.komunikat(), po = m.punkty();
  const zapisano = edytowany ? msg === null : po.length > przed.length;
  nota((edytowany ? 'poprawka ' : 'dodanie ') + (w.ok ? 'ok' : w.kod));
  if (w.ok !== zapisano) return 'zapis';
  if (w.ok) return porownajZapis(m, w, przed, edytowany, nota);
  if (w.tekst !== msg.tekst) return 'tekst odmowy';
  if ((FOKUS[w.pola[0]] || null) !== m.fokus()) return 'pole do poprawy';
  if (msg.klasa !== (w.wybor ? 'obm-msg warn' : 'obm-msg err')) return 'rodzaj komunikatu';
  if (J(w.wybor ? [...w.wybor.map((x) => x.etykieta), 'Anuluj'] : []) !== J(msg.przyciski)) return 'przyciski';
  for (const wybrane of w.wybor || []) {
    m.ustaw(przed);
    m.wpisz(wpisane);
    m.zapisz(typ);
    m.klik(wybrane.etykieta);
    const w2 = W.sprawdzWpis(kopia(lista), { ...wpis, type: wybrane.type }, { bezWlaczenia: wybrane.bezWlaczenia, idNowego: numer() });
    const zapis2 = m.punkty().length > przed.length;
    nota(`wybór ${wybrane.type} ${zapis2 ? 'zapis' : 'odmowa'}`);
    if (w2.ok !== zapis2) return 'zapis po wyborze';
    const roznica = zapis2 ? porownajZapis(m, w2, przed, null) : w2.tekst === m.komunikat().tekst ? '' : 'tekst odmowy';
    if (roznica) return roznica + ' po wyborze';
  }
  return '';
}

function porownajZapis(m, w, przed, edytowany, nota = () => {}) {
  if (J(w.pytania.map((q) => q.tekst)) !== J(m.pytania)) return 'pytania';
  w.pytania.forEach((q) => nota('pytanie ' + q.kod + (q.czego ? ' ' + q.czego.join('+') : '')));
  const po = m.punkty(), nowy = po.find((p) => (edytowany ? p.id === edytowany : !przed.some((q) => q.id === p.id)));
  if (doZapisu(nowy) !== doZapisu(w.punkt)) return 'zapisany punkt';
  return poZmianie(po, nowy) === poZmianie(w.punkty, w.punkt) ? '' : 'lista po zmianie';
}

/** Bez `idNowego`: podgląd monitora nie zna jeszcze numeru wpisu. */
export function porownajPrzydzial(m, W, { lista, edytowany = null, pola }) {
  m.ustaw(lista);
  if (edytowany) m.popraw(edytowany);
  m.wpisz(pola);
  return J(m.przydzial()) === J(przydzialJakMonitor(W.przydzial(kopia(lista), wpisZPol(m.pola()), { edytowany }))) ? '' : 'przydział';
}

/**
 * Zrzuty prawdziwej przeglądarki z siatek monitora (otylosc-monitor*-wzorzec.json), krok po kroku: tabela, przydział, skutek
 * każdego dodania i poprawki. `przypadek` — definicja z otylosc-monitor-siatka.mjs (lista początkowa i kroki bez zrzutu),
 * `zrzuty` — jego kroki z wzorca. Zwraca opisy różnic; `nota` dostaje rodzaj każdego porównania.
 */
export function porownajZrzuty(W, przypadek, zrzuty, nota = () => {}) {
  const roznice = [], kolejne = zrzuty.slice();
  const sprawdz = (rodzaj, krok, a, b) => { nota(rodzaj); if (J(a) !== J(b)) roznice.push(`${rodzaj} po kroku ${J(krok)}: moduł ${J(a)}, przeglądarka ${J(b)}`); };
  let lista = przypadek.punkty, edycja = null, pola = {}, wybor = null, lekZWpisu = {}, rozwiniety = false;
  if (!przypadek.bezStartu) porownajZrzut(kolejne.shift());
  for (const k of przypadek.kroki) {
    if (k.bezZrzutu) lista = k.ustaw; // jedyny krok bez zrzutu: podstawienie listy
    else porownajZrzut(kolejne.shift());
  }
  return roznice;

  function porownajZrzut({ krok, okna, stan }) {
    const wybrane = krok.komunikat && (wybor || []).find((x) => x.etykieta === krok.komunikat), typ = krok.dodaj || krok.zapisz || (wybrane && wybrane.type);
    if (typ && !W_DZIENNIKU.test(stan.komunikat)) {
      const edytowany = krok.zapisz ? edycja : null;
      const w = W.sprawdzWpis(lista, { ...wpisZPol(pola, typ), ...lekZWpisu }, { edytowany, bezWlaczenia: !!(wybrane && wybrane.bezWlaczenia) });
      sprawdz(edytowany ? 'poprawka' : 'dodanie', krok, skutek(w, okna, lista), {
        odmowa: ODMOWA.test(stan.komunikat) ? stan.komunikat.replace(ODMOWA, '') : null,
        okna: okna.map((o) => o.tekst), lista: stan.punkty.map(polaWpisu) });
      wybor = w.wybor;
    }
    // Zwinięcie zakończonego cyklu porównujemy, dopóki lekarz nie rozwinie go przyciskiem albo ołówkiem.
    rozwiniety = rozwiniety || !!(krok.rozwin || krok.olowek);
    if (stan.punkty) {
      lista = stan.punkty;
      edycja = stan.edycja;
      // Lek spoza listy po „Dodaj ponownie” monitor trzyma obok pustej listy leków i pokazuje pod nią.
      const spoza = !edycja && /^Lek z wpisu: (.+) \(spoza listy\)/.exec(stan.lekWpisu || '');
      lekZWpisu = spoza ? { drug: spoza[1] } : {};
      const bloki = tabelaJakMonitor(W.tabela(lista, { plec: stan.plecFormularza, siatka: 'OLAF' }));
      const blok = (c) => [c.naglowek.replace(ZWIJANIE, ''), rozwiniety || c.ukryte, c.kolumny, c.wiersze];
      sprawdz('tabela', krok, [bloki.filter((b) => b.wiersze).map(blok), bloki.flatMap((b) => b.przerwa || [])], [stan.cykle.map(blok), stan.przerwy]);
    }
    pola = stan.pola || { ...pola, ...krok.pola };
    const p = przydzialJakMonitor(W.przydzial(lista, { ...wpisZPol(pola), ...lekZWpisu }, { edytowany: edycja }));
    sprawdz('przydział', krok, [p.tekst, ...RODZAJE.map((t) => t + ': ' + (p.powody[t] ? 'wyłączony — ' + p.powody[t] : 'aktywny'))], [stan.przydzial, ...stan.przyciski]);
  }
}

const ZWIJANIE = / \| (Pokaż punkty \(\d+\) ▾|Ukryj punkty ▴)$/;
// Po rozdzieleniu substancji monitor dopisuje do UDANEGO zapisu wskazówkę „Zakończenie zapisane. Teraz zmień wizytę…”.
const ODMOWA = /^obm-msg (?:err|warn): (?!Zakończenie zapisane\.)/;
// Odmowa samego dziennika (wpis w dwóch wersjach) — nie należy do reguł wpisu.
const W_DZIENNIKU = /W dzienniku nic nie zapisano\.$/;
const polaWpisu = (p) => ['type', 'dateISO', 'ageYears', 'ageMonths', 'weight', 'height', 'drug', 'substance', 'dose'].map((k) => p[k] ?? '').join(' | ');

function skutek(w, okna, lista) {
  const nie = okna.findIndex((o) => !o.odpowiedz), pytania = w.ok ? w.pytania.map((q) => q.tekst) : [];
  return { odmowa: w.ok ? null : [w.tekst, ...(w.wybor ? [...w.wybor.map((x) => `[${x.etykieta}]`), '[Anuluj]'] : [])].join(' '),
    okna: nie < 0 ? pytania : pytania.slice(0, nie + 1), // po odpowiedzi „nie” monitor o nic więcej nie pyta
    lista: (w.ok && nie < 0 ? w.punkty : lista).map(polaWpisu) };
}

// ── Losowe przypadki ze stałym ziarnem ──────────────────────────────────────────────────────────────────────────────

/** Generator Lehmera. Mnożnik 48271 ma pełny okres; część innych (np. 1103515245) szybko się zapętla. */
export function losownik(ziarno) {
  let z = ziarno;
  const los = (n) => (z = (z * 48271) % 2147483647) % n;
  return { los, jeden: (t) => t[los(t.length)] };
}

const dzien = (mies, d) => new Date(Date.UTC(2015, mies, d)).toISOString().slice(0, 10);
const RAZY = (n, v) => Array(n).fill(v);
/** Masy, z których wychodzą zmiany dokładnie na połówce, np. 64 → 60 kg to −6,25%. */
const NA_POLOWCE = [64, 60, 68, 52, 72, 67.5];

/** Lista do tabeli: także braki danych, zapisane BMI, daty D.M.RRRR, nieznany rodzaj, wiek dziesiętny, granice zaokrągleń. */
export function losowaTabela({ los, jeden }, i) {
  const start = 60 + (i % 2 ? los(160) : los(500)); // co druga lista to dziecko
  let mies = start;
  const punkty = Array.from({ length: 1 + los(7) }, (_, j) => {
    mies += los(4) - (los(9) === 0 ? 2 : 0);
    const d = dzien(mies - start + 6, 1 + los(28)), pl = d.split('-').reverse().join('.');
    return { id: 'p' + j, type: jeden(['start', 'continue', 'continue', 'continue', 'end', los(40) ? 'continue' : 'inny']),
      dateISO: jeden([...RAZY(6, d), i % 3 ? d : '', i % 5 ? d : pl]),
      ageYears: i % 4 ? Math.floor(mies / 12) : jeden([mies / 12, Number((mies / 12).toFixed(1)), Number((mies / 12).toFixed(2))]), ageMonths: i % 4 ? mies % 12 : 0,
      weight: i % 5 ? jeden([null, 0, ...RAZY(12, (400 + los(1100)) / 10), 99.95, 100, 100.05, 95.05, 125, 124.9375]) : jeden(NA_POLOWCE),
      height: jeden([null, null, 0, ...RAZY(12, (1000 + los(900)) / 10), 170, 170]), bmi: jeden([undefined, null, 31.25, 0]),
      drug: jeden(['', WYBIERZ, 'Wegovy (semaglutyd) – s.c. 1×/tydz.', 'Saxenda (liraglutyd) - s.c.', 'Orlistat']),
      substance: jeden(['', 'Semaglutyd (agonista receptora GLP‑1)']), dose: jeden(['', null, '0.25 mg', ' ', '2,4 mg / tydz.']),
      weightSource: jeden([undefined, 'gabinet', 'pacjent']) };
  });
  return { punkty, kto: { plec: jeden(['M', 'F', '']), siatka: jeden(['OLAF', 'WHO', 'PALCZEWSKA']) } };
}

const DATY = ['2026-01-06', '2026-02-03', '2026-03-10', '2026-04-14', '2026-06-09', '2026-09-08'];
const LEKI = ['wegovy', 'saxenda', ''];

/**
 * Numer wpisu w każdej postaci, jaka jest w danych: wpis dziennika, wpis przeniesiony, dawny punkt monitora, punkt „Migracji
 * z notatek” i numer bez chwili. Od chwili zależy kolejność wpisów z jednego dnia. `spieszy`: numer z komputera, którego
 * zegar jest przed tym.
 */
function numerWpisu({ los, jeden }, k, spieszy) {
  const t = spieszy ? Date.now() + (1 + los(9)) * 60000 : Date.UTC(2026, 8, 1) + los(50000) * 60000;
  return jeden([`p${k}`, `otyl-${t.toString(36)}-aaaaaaa${k}`, `otylm-aaaaaa${k}-${t}-bbbbb`, `${t}-cccc${k}`, `${t}-mig-${k}`]);
}

/** Lista wpisów: ok. 1/3 w kolejności losowej, połowa bez niezgodności (jeden cykl), część bez dat, z mieszanym lekiem, z jednego dnia. */
function losowaLista({ los, jeden }, cykle, dziecko) {
  const jedenLek = los(3) ? jeden([...LEKI, 'orlistat', 'wybierz', 'wybierz-nic']) : null, zDatami = los(6) > 0, spieszy = los(4) === 0, dni = los(4) ? DATY : [jeden(DATY)];
  let lista = Array.from({ length: los(6) }, (_, k) => {
    const d = jeden(dni), m = (dziecko ? 160 : 480) + DATY.indexOf(d) * 2;
    return { id: numerWpisu({ los, jeden }, k, spieszy), type: jeden(['start', 'continue', 'continue', 'end']), dateISO: zDatami || los(2) ? d : '',
      ageYears: Math.floor(m / 12), ageMonths: m % 12, weight: 80 + los(200) / 10, height: los(5) ? 160 + los(20) / 2 : jeden([null, null, 0]), bmi: null,
      ...lek(jedenLek ?? jeden([...LEKI, 'wybierz'])), dose: jeden(['', '1 mg', '0.25 mg ', '1 mg', '', WYBIERZ]), ...(los(3) ? {} : { weightSource: 'pacjent', comment: 'fikcyjny' }) };
  });
  if (los(3)) lista = cykle.ulozListe(lista);
  const podzial = cykle.podziel(lista);
  if (los(2) && podzial.niezgodnosci.length) lista = podzial.cykle[0].niezgodnosci.length ? [lista[0]] : podzial.cykle[0].punkty.slice();
  return lista;
}

export function losowyWpis(r, cykle) {
  const { los, jeden } = r, dziecko = los(2) === 1, lista = losowaLista(r, cykle, dziecko);
  const p = lista.length && los(2) ? jeden(lista) : null, pola = {}, lata = dziecko ? '13' : '40';
  // Poprawka zmienia tylko część pól: reszta zostaje z wpisu, jak po kliknięciu ołówka.
  if (!p || !los(4)) Object.assign(pola, { wiek: jeden([lata, lata, lata, lata, '13,5', '', '0', '-1', 'abc']), mies: jeden(['', '0', '5', '14', '6,5', '-1', 'x']) });
  if (!p || !los(3)) pola.masa = jeden(['90', '75,45', ' 75,2 kg', '1 234', '88.8', '90', '95', '', '0', '-5', 'abc', '501', '0x50', '75,2,3', 'Infinity']);
  if (!p || !los(3)) pola.wzrost = jeden(['170', '163,5', '170', '165', '', ' ', '0', 'abc', '163 cm', '1,63']);
  if (!p || !los(3)) pola.data = lista.length && !los(4) ? jeden(lista).dateISO : jeden([...DATY, '2026-07-07', '2026-10-06', '2026-11-18', '2026-11-19', '2026-02-30', '3.9.2026', '', '2025-10-01']);
  if (!p || !los(3)) pola.dawka = jeden(['', ' ', '1 mg', '0,25 mg', '0']);
  if (!p || !los(4)) pola.lek = jeden(LEKI);
  return { lista, edytowany: p && p.id, pola, typ: p ? jeden([p.type, p.type, ...RODZAJE]) : jeden(RODZAJE) };
}

export function losowyPrzydzial(r, cykle) {
  const { los, jeden } = r, lista = losowaLista(r, cykle, !los(4));
  const p = lista.length && los(20) < 9 ? jeden(lista) : null;
  return { lista, edytowany: p && p.id, pola: { wiek: jeden(['40', '40', '40', '12', '', '13,5']), mies: jeden(['', '0', '5', '7', '-3']), masa: '90',
    wzrost: jeden(['170', '170', '169,5', '', '0', 'abc']), data: jeden([...DATY, '', '2025-10-01', '2026-12-31', '2026-02-30', '8.09.2026']), lek: jeden(LEKI) } };
}

// ── Karta pacjenta i „Postępy” ──────────────────────────────────────────────────────────────────────────────────────

/**
 * Nagłówek cyklu (Ob_hl) i „Analiza” (Ml) z vilda_auth_ui.js, wycięte po nazwach razem z funkcjami, z których korzystają.
 * `okno` — to samo okno co moduł, więc obie strony mają te same cykle, dziennik i silnik BMI.
 */
export function karta(okno) {
  const kod = zrodlo('vilda_auth_ui.js'), doc = dokument();
  const wlasne = ['e', 'qt', 'ra', 'be', 'fe', 'Ye', 'Da', '_n', 'Kr', 'An', 'Mn', 'Fe', 'Vr', 'ui', 'Cl', 'Ml'];
  const pominiete = ['Ob_css', 'Ob_seg', 'Ob_dz']; // styl, przełącznik widoków i sekcja „Wpisy” — poza porównaniem
  const wewnatrzMl = funkcjaZ(kod, 'Ml');
  const pomocnicze = [...new Set([...kod.matchAll(/function ((?:Ob|Ko|Kl|Sp)_\w+)\(/g)].map((x) => x[1]))]
    .filter((n) => !pominiete.includes(n) && !wewnatrzMl.includes(`function ${n}(`));
  const wytnij = (n) => (kod.slice(0, kod.indexOf(`function ${n}(`)).endsWith('async ') ? 'async ' : '') + funkcjaZ(kod, n);
  const i = { document: doc, VildaBmi: okno.VildaBmi, VildaCykleLeczenia: okno.VildaCykleLeczenia, VildaDziennikOtylosci: okno.VildaDziennikOtylosci,
    ObesityResponseCriteria: okno.ObesityResponseCriteria };
  const K = new Function('i', `var qe=[];function si(){}function di(){}function Sl(){}function Al(){return null}function Ot(){}
function Ob_css(){}function Ob_seg(){return null}
${[...wlasne, ...pomocnicze].map(wytnij).join('\n')}
return { naglowki: (l) => Ob_cy(Kr(ui(l))).map(Ob_hl), Ml: Ml };`)(i);
  return {
    /** Nagłówki cykli od najstarszego, np. „Cykl 1 · Wegovy · od 06.02.2024 · 13 tyg. · −4,0% masy”. */
    naglowki: (lista) => K.naglowki(kopia(lista)),
    /** Kafle „Analizy” bieżącego cyklu: { etykieta: { wartosc, opis } }. */
    analiza(lista, plec, siatka = 'OLAF') {
      const kafle = K.Ml(kopia(lista), plec, siatka, null, { karta: true }, undefined, 'OGOLNA').querySelectorAll('.vilda-gha-tile');
      return Object.fromEntries(kafle.map((k) => [k.children[0].textContent, { wartosc: k.children[1].textContent, opis: k.children[2] ? k.children[2].textContent : '' }]));
    },
  };
}

/**
 * „Postępy” dorosłego: punkty wykresu masy i tekst zakładki. `wizyty` — pomiary spoza dziennika. Osobne okno, bo ten plik
 * ładuje silnik BMI od nowa, bez tablic: w oknie monitora BMI-SDS zniknęłoby po cichu po obu stronach porównania.
 */
export function postepy(punkty, { wiekMies = 483, wizyty = [] } = {}) {
  const okno = loadBrowserScript('vilda_postepy_doroslego_ui.js', {});
  const P = okno.VildaPostepyDoroslego, seria = P.scalSerie({ pomiary: wizyty, punktyLeczenia: punkty });
  const a = P.analizuj({ wiekMies, punktyLeczenia: punkty,
    pomiary: seria.pomiary.map((p) => ({ ageMonthsTotal: p.wiekMies, weight: p.masa, height: p.wzrost, dateISO: p.dateISO })) });
  const html = String(okno.VildaPostepyDoroslegoUI.buildHtml(a, {}));
  return { analiza: a, tekst: html.replace(/<svg[\s\S]*?<\/svg>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ') };
}

/** Prawdziwe okno Karty „+ Kontynuacja” albo „Popraw” (VildaDziennikOtylosciUI, vilda_cykle_leczenia.js) z sejfem w pamięci. */
export async function oknoKarty(punkty, { popraw = null, urodzenieISO = null } = {}) {
  const doc = dokument({ zPamieci: false }), notatki = [];
  const okno = { document: doc, setTimeout, clearTimeout, navigator: {}, addEventListener() {}, dispatchEvent() {} };
  okno.window = okno;
  okno.VildaVault = { isUnlocked: () => true, getPatient: async () => null, listPatientNotesForPatient: async () => kopia(notatki),
    savePatientNoteOnce: async (n) => { notatki.unshift({ ...kopia(n), createdAtISO: new Date().toISOString() }); return { saved: true }; } };
  loadBrowserScript('vilda_cykle_leczenia.js', okno);
  const D = okno.VildaDziennikOtylosci, gabinet = {};
  // „Popraw” wpisu z gabinetu działa tylko w otwartej wizycie (P-OTYLOSC-DO-KARTY, etap 4, PR C) — tu fikcyjnej, już zapisanej.
  if (popraw !== null) {
    const wizyta = { version: 1, visitId: '11111111-1111-4111-8111-111111111111', clinicalDateISO: D.dzisISO() };
    okno.VildaHomeEncounter = { state: () => ({ mode: 'edit', snapshotId: 'fikcyjny-zapis', visitId: wizyta.visitId }), applyObesityEntry: async () => true };
    loadBrowserScript('vilda_otylosc_leki_dane.js', okno);
    loadBrowserScript('vilda_otylosc_karta_ui.js', okno);
    Object.assign(gabinet, { prezentacja: 'gabinet', captureVisitBinding: () => ({ visitContext: wizyta, isCurrent: () => true, ensureRecorded: async () => true }) });
  }
  doc.body.appendChild(okno.VildaDziennikOtylosciUI.sekcja({ patientId: 'fikcyjna', stan: D.zloz([], kopia(punkty)), migawka: kopia(punkty), urodzenieISO, onZmiana() {}, ...gabinet }));
  const przyciski = (napis) => doc.documentElement.querySelectorAll('button').filter((b) => b.textContent === napis);
  (popraw === null ? przyciski('+\u00a0Kontynuacja')[0] : doc.documentElement.querySelectorAll('.vdo-item').filter((x) => x.textContent.includes('Kontynuacja')).map((x) => x.querySelectorAll('button').find((b) => b.textContent === 'Popraw'))[popraw]).click();
  const formularz = doc.documentElement.querySelector('form'), pole = (id) => doc.getElementById(id);
  const ID = { data: 'vdoDate', masa: 'vdoW', wzrost: 'vdoH', dawka: 'vdoDose' };
  return {
    wpisz(pola) { for (const [k, v] of Object.entries(pola)) { pole(ID[k]).value = v; pole(ID[k]).dispatch('input'); } },
    /** { zapis } — dane wpisu z dziennika albo { bledy, komunikat, przyciski } z otwartego okna. */
    async zapisz() {
      if (popraw === null) formularz.dispatch('submit'); else formularz.querySelector('.vilda-auth-btn-primary').click(); // „Popraw” zapisuje tylko przycisk
      for (let i = 0; i < 4; i += 1) await new Promise((ok) => { setTimeout(ok, 0); });
      const zapisane = notatki.map((n) => D.odkoduj(n)).filter((x) => x && x.op !== 'migracja').map((x) => x.dane);
      if (zapisane.length) return { zapis: zapisane[0] };
      const bledy = Object.fromEntries(Object.entries({ data: 'vdoDateErr', masa: 'vdoWErr', wzrost: 'vdoHErr' })
        .filter(([, id]) => !pole(id).hidden && pole(id).textContent).map(([k, id]) => [k, pole(id).textContent]));
      const msg = formularz.querySelector('.vdo-msg');
      return { bledy, komunikat: msg.hidden ? null : msg.querySelector('.vdo-msg-t').textContent,
        przyciski: msg.hidden ? [] : msg.querySelectorAll('button').map((b) => b.textContent) };
    },
  };
}
