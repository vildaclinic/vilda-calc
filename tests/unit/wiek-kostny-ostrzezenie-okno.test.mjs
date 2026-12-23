import {describe, expect, it} from 'vitest';
import {readFileSync} from 'node:fs';
import {loadBrowserScript} from '../support/load-browser-script.mjs';
import {funkcjaZ} from '../support/silnik-bmi.mjs';

// P-WIEK-KOSTNY-ODCZYT: ostrzeżenie o dwóch różnych wartościach wieku kostnego jednego pomiaru w oknie „Dane i pomiary”
// (pod wierszem historii i pod polem „Wiek kostny tej wizyty”). Całe produkcyjne okno vilda_home_growth.js z prawdziwymi
// vilda_bone_age.js, vilda_advanced_growth.js i vilda_tempo_wzrastania.js. Dane wyłącznie fikcyjne.

// ── Mały DOM: tyle, ile potrzebuje to okno (repozytorium nie ma jsdom). ──
const kebab = nazwa => 'data-' + nazwa.replace(/[A-Z]/g, z => '-' + z.toLowerCase());
class Tekst { constructor(t) { this.textContent = String(t); } remove() { this.parentElement?.usun(this); } }
class El {
  constructor(tag) {
    Object.assign(this, {tagName:tag.toUpperCase(), childNodes:[], attrs:new Map(), sluchacze:[], style:{}, open:false, parentElement:null, wartosc:''});
    this.dataset = new Proxy({}, {get:(_, n) => this.getAttribute(kebab(String(n))) ?? undefined, set:(_, n, v) => (this.setAttribute(kebab(n), v), true)});
    const el = this, lista = () => (el.attrs.get('class') || '').split(' ').filter(Boolean);
    this.classList = {contains:n => lista().includes(n), add:(...n) => { el.className = [...new Set([...lista(), ...n])].join(' '); },
      remove:(...n) => { el.className = lista().filter(x => !n.includes(x)).join(' '); }};
  }
  setAttribute(n, v) { this.attrs.set(n, String(v)); }
  getAttribute(n) { return this.attrs.get(n) ?? null; }
  hasAttribute(n) { return this.attrs.has(n); }
  removeAttribute(n) { this.attrs.delete(n); }
  get attributes() { return [...this.attrs].map(([name, value]) => ({name, value})); }
  get children() { return this.childNodes.filter(x => x instanceof El); }
  get childElementCount() { return this.children.length; }
  get nextElementSibling() { const x = this.parentElement.children; return x[x.indexOf(this) + 1] ?? null; }
  get firstChild() { return this.childNodes[0] ?? null; }
  get isConnected() { return this.tagName === 'HTML' || !!this.parentElement?.isConnected; }
  get options() { return this.children; }
  get value() { return this.tagName === 'OPTION' ? this.getAttribute('value') ?? '' : this.wartosc; }
  set value(v) { if (this.tagName === 'OPTION') this.setAttribute('value', v); else this.wartosc = String(v); }
  get textContent() { return this.childNodes.map(x => x.textContent).join(''); }
  set textContent(t) { this.replaceChildren(...(t === '' ? [] : [new Tekst(t)])); }
  usun(x) { this.childNodes = this.childNodes.filter(y => y !== x); x.parentElement = null; }
  wstaw(i, wezly) { for (const x of wezly) { const w = typeof x === 'string' ? new Tekst(x) : x; w.remove(); w.parentElement = this; this.childNodes.splice(i++, 0, w); } }
  append(...x) { this.wstaw(this.childNodes.length, x); }
  appendChild(x) { this.append(x); return x; }
  prepend(...x) { this.wstaw(0, x); }
  insertBefore(x, przed) { x.remove(); this.wstaw(przed ? this.childNodes.indexOf(przed) : this.childNodes.length, [x]); return x; }
  replaceChildren(...x) { [...this.childNodes].forEach(y => this.usun(y)); this.append(...x); }
  after(...x) { this.parentElement.wstaw(this.parentElement.childNodes.indexOf(this) + 1, x); }
  replaceWith(...x) { this.after(...x); this.remove(); }
  remove() { this.parentElement?.usun(this); }
  contains(x) { for (let y = x; y; y = y.parentElement) if (y === this) return true; return false; }
  potomkowie() { return this.children.flatMap(x => [x, ...x.potomkowie()]); }
  matches(selektor) {
    return selektor.split(',').some(s => {
      const [ostatni, ...reszta] = s.trim().split(/\s+/).reverse();
      if (!pasuje(this, ostatni)) return false;
      let przodek = this.parentElement;
      for (let i = 0; i < reszta.length; i++) {
        if (reszta[i] === '>') { if (!przodek || !pasuje(przodek, reszta[++i])) return false; } else {
          while (przodek && !pasuje(przodek, reszta[i])) przodek = przodek.parentElement;
          if (!przodek) return false;
        }
        przodek = przodek.parentElement;
      }
      return true;
    });
  }
  closest(s) { for (let x = this; x; x = x.parentElement) if (x.matches(s)) return x; return null; }
  querySelectorAll(s) { return this.potomkowie().filter(x => x.matches(s)); }
  querySelector(s) { return this.querySelectorAll(s)[0] ?? null; }
  addEventListener(typ, fn) { this.sluchacze.push([typ, fn]); }
  removeEventListener() {}
  // Faza przechwytywania tylko na dokumencie: tak słucha vilda_bone_age.js.
  dispatchEvent(e) {
    const przodkowie = []; for (let x = this; x; x = x.parentElement) przodkowie.push(x);
    e.target = this;
    [przodkowie.at(-1).przechwyt || [], ...przodkowie.map(x => x.sluchacze)].forEach(lista => lista.filter(([t]) => t === e.type).forEach(([, fn]) => fn(e)));
    return true;
  }
  click() { this.dispatchEvent({type:'click', preventDefault() {}, stopImmediatePropagation() {}}); }
  cloneNode() { const x = new El(this.tagName); x.wartosc = this.wartosc; this.attrs.forEach((v, n) => x.setAttribute(n, v));
    x.append(...this.childNodes.map(y => y instanceof El ? y.cloneNode(true) : new Tekst(y.textContent))); return x; }
  focus() {}
  add(opcja) { this.append(opcja); }
  checkValidity() { return true; }
  showModal() { this.open = true; }
  close() { this.open = false; }
}
for (const [pole, atrybut] of [['id', 'id'], ['className', 'class'], ['type', 'type'], ['title', 'title']])
  Object.defineProperty(El.prototype, pole, {get() { return this.getAttribute(atrybut) ?? ''; }, set(v) { this.setAttribute(atrybut, v); }});
for (const pole of ['hidden', 'disabled', 'inert'])
  Object.defineProperty(El.prototype, pole, {get() { return this.hasAttribute(pole); }, set(v) { if (v) this.setAttribute(pole, ''); else this.removeAttribute(pole); }});
function pasuje(el, s) {
  return (s.match(/:not\([^)]*\)|:[a-z]+|\[[^\]]+\]|[.#]?[\w-]+/g) || []).every(c => {
    if (c.startsWith(':not(')) return !pasuje(el, c.slice(5, -1));
    if (c[0] === ':') return c === ':checked' ? !!el.checked : !el.disabled;
    if (c[0] === '.') return el.classList.contains(c.slice(1));
    if (c[0] === '#') return el.id === c.slice(1);
    if (c[0] !== '[') return el.tagName === c.toUpperCase();
    const [, n, v] = c.match(/^\[([\w-]+)(?:=["']?([^"'\]]*)["']?)?\]$/);
    return n === 'open' ? el.open : v === undefined ? el.hasAttribute(n) : el.getAttribute(n) === v;
  });
}

const ZBIERZ = funkcjaZ(readFileSync(new URL('../../app.js', import.meta.url), 'utf8'), 'collectAdvancedMeasurements');
const VID = 'm-visit-fikc', KLASY = ['.adv-age-years', '.adv-age-months', '.adv-height', '.adv-weight', '.adv-bone-age'];
const w = (kostny = '', e = {}) => ({lata:'10', mies:'6', wzrost:'131.5', masa:'26.5', kostny, uid:'m-126', ...e});
const p = (id, boneAge, e = {}) => ({id, type:'continue', ageYears:10, ageMonths:6, height:131.5, weight:26.5, boneAge, measurementUid:'m-126', ...e});
const bezUid = {uid:''}, dawny = {measurementUid:undefined};
const WIZYTY = {ageYears:11, ageMonths:6, height:138, weight:29.5, measurementUid:VID};
const st = (years, atAgeMonths, source = 'measured') => ({years, atAgeMonths, dateISO:null, source});
const wizyty = (kostny, uid = VID) => w(kostny, {uid, lata:'11', mies:'6', wzrost:'138', masa:'29.5'});
const ROZNE = {wiersze:[w('9')], punkty:[p('a', 9.5)]};

// Dziewczynka 11 lat 6 mies., 138 cm, 29,5 kg. Wiersz historii: 10 lat 6 mies., 131,5 cm, 26,5 kg.
function okno({wiersze = [], punkty = [], pole = null, ostatni = null, free = false, doSprawdzenia = () => false} = {}) {
  const html = new El('html'); html.classList.add('vilda-home-workspace'); html.przechwyt = [];
  const body = html.appendChild(new El('body')), sluchacze = [];
  const nowy = (tag, id, rodzic = body) => { const x = rodzic.appendChild(new El(tag)); x.id = id; return x; };
  const wartosci = {age:'11', ageMonths:'6', height:'138', weight:'29.5', sex:'F', firstName:'Fikcyjna', advBoneAge:pole ? String(pole.years) : ''};
  nowy('div', 'calcForm');
  const sekcja = nowy('section', 'advancedGrowthSection'), tabela = nowy('div', 'advMeasurements', sekcja);
  ['advResults', 'tannerToggleBtn', 'toggleAdvancedGrowth', 'pubertyCdgpNote'].forEach(id => nowy('div', id));
  ['age', 'ageMonths', 'height', 'weight', 'sex', 'firstName', 'advMotherHeight', 'advFatherHeight', 'advBoneAge', 'advTesticularVolume',
    'pubertyOnsetAge', 'pubertyMenarcheAge', 'pubertyMenarcheHeight', 'pubertyMenarcheBoneAge', 'pubertyCdgp', 'pubertyGnrhaStatus', 'pubertyGnrhaStartAge', 'pubertyGnrhaStopAge']
    .forEach(id => { nowy('input', id).value = wartosci[id] ?? ''; });
  const rzad = r => {
    const x = new El('div'); x.className = 'measure-row';
    KLASY.forEach((k, i) => { const y = x.appendChild(new El('input')); y.className = k.slice(1); y.value = [r.lata, r.mies, r.wzrost, r.masa, r.kostny][i]; });
    x.appendChild(new El('button')).className = 'remove-measure';
    x.querySelector('button').addEventListener('click', () => { win.VildaBoneAge.rowRemoved(x); x.remove(); });
    if (r.uid) x.setAttribute('data-measurement-uid', r.uid);
    if (r.data) x.setAttribute('data-measurement-date', r.data);
    if (r.ghId) x.setAttribute('data-gh-id', r.ghId);
    tabela.appendChild(x); return x;
  };
  wiersze.forEach(rzad);
  const historia = {state:null, pushState(s) { this.state = s; }, replaceState(s) { this.state = s; }, back() { this.state = null; }};
  const document = {documentElement:html, body, readyState:'complete', createElement:t => new El(t), createElementNS:(_, t) => new El(t), createTextNode:t => new Tekst(t),
    getElementById:id => html.potomkowie().find(x => x.id === id) ?? null, querySelector:s => html.querySelector(s), querySelectorAll:s => html.querySelectorAll(s),
    addEventListener(typ, fn, przechwyt) { (przechwyt ? html.przechwyt : html.sluchacze).push([typ, fn]); }, removeEventListener() {}, dispatchEvent() { return true; }};
  const tak = () => true, nie = () => false;
  const win = {__VILDA_HOME_WORKSPACE_PREVIEW__:true, document, history:historia, location:{href:'http://fikcja/'}, sessionStorage:{getItem:() => null},
    ghTherapyPoints:punkty, vildaBoneAgeContext:{version:1, current:pole, last:ostatni},
    addEventListener:(typ, fn) => sluchacze.push([typ, fn]), removeEventListener() {}, setTimeout:() => 0, clearTimeout() {}, setInterval:() => 0, clearInterval() {},
    requestAnimationFrame:() => 0, getComputedStyle:() => ({display:'block'}), confirm:tak, calculateGrowthAdvanced() {}, Event:class { constructor(type) { this.type = type; } },
    MutationObserver:class { observe() {} disconnect() {} },
    VildaVault:{isUnlocked:tak, getCurrentUser:() => ({userId:'fikc-konto'})}, VildaAuthUI:{isBootReady:tak}, VildaProAccess:{hasAccess:tak},
    VildaGrowthHistory:{pending:() => doSprawdzenia()}, VildaGrowthMode:{free:() => free, pro:() => !free, pending:nie},
    VildaDobAge:{readMeasuredAtISO:() => '2026-06-17', measurementDayForVelocity:() => '2026-06-17', readISO:() => '', localToday:() => new Date('2026-06-17T12:00:00'), formatDobDisplay:x => x || '', parseDobInput:iso => ({iso})},
    VildaDataImportExport:{isMainSessionRestorePending:nie, getApplyLoadedDataSequence:() => 1, currentMeasurementUid:() => VID, saveMainSessionNow:tak, confirmManualMeasurementDay() {},
      manualMeasurementMetadata:x => ({...(x.dataset.measurementUid ? {uid:x.dataset.measurementUid} : {}), ...(x.dataset.measurementDate ? {dateISO:x.dataset.measurementDate} : {})}), newMeasurementUid:() => 'm-nowy'},
    VildaHomeWorkspace:{fitDialog() {}, createDialog({id, onApply, onClose}) {
      const x = nowy('dialog', id), przycisk = (klasa, fn) => { const y = x.appendChild(new El('button')); y.className = klasa; y.addEventListener('click', fn); };
      x.appendChild(new El('div')).className = 'vhome-dialog-body'; przycisk('vhome-dialog-cancel', onClose); przycisk('vhome-dialog-apply', onApply); return x;
    }}};
  ['vilda_tempo_wzrastania.js', 'vilda_bone_age.js', 'vilda_advanced_growth.js'].forEach(plik => loadBrowserScript(plik, win));
  win.VildaAdvancedGrowth = {...win.VildaAdvancedGrowth, advGrowthPredictionsMatchCurrentInput:tak, ensureAdvancedGrowthReportControls() {}};
  // Wiersze zbiera prawdziwa funkcja strony, a study() jest prawdziwe; licznik tylko zlicza wywołania.
  win.collectAdvancedMeasurements = new Function('document', 'globalThis', `return ${ZBIERZ}`)(document, win);
  const licznik = {study:0}, study = win.VildaBoneAge.study;
  win.VildaBoneAge.study = () => { licznik.study += 1; return study(); };
  loadBrowserScript('vilda_home_growth.js', win);
  const otworz = () => win.VildaHomeGrowth.open('data');
  expect(otworz()).toBe(true);
  const dialog = document.getElementById('vhomeGrowthDialog');
  const ostrzezenia = () => dialog.querySelectorAll('.vhome-growth-bone-conflict').filter(x => x.textContent);
  const wpisz = (kontrolka, v) => { kontrolka.value = v;
    sluchacze.filter(([t]) => t === 'input').forEach(([, fn]) => fn({type:'input', target:kontrolka, stopImmediatePropagation() {}})); };
  const poleWiersza = (i, nr = 0) => dialog.querySelectorAll('.vhome-growth-entry')[nr].querySelector('[data-growth-history-field="' + i + '"]');
  return {win, dialog, tabela, rzad, otworz, ostrzezenia, wpisz, poleWiersza, licznik, poleWizyty:id => dialog.querySelector('[data-growth-field="' + (id || 'advBoneAge') + '"]'),
    teksty:() => ostrzezenia().map(x => x.textContent), zastosuj:() => dialog.querySelector('.vhome-dialog-apply').click(),
    opisy:x => (x.getAttribute('aria-describedby') || '').split(' ').filter(Boolean).map(id => document.getElementById(id).textContent)};
}

const WIERSZ = (tu, gh, liczona = tu) => `Dwa różne wieki kostne tego pomiaru: tutaj ${tu} l., w punkcie leczenia GH ${gh} l. Obliczenia korzystają z ${liczona} l. Sprawdź wynik badania i popraw błędną wartość.`;
const POLE = gh => `Punkt leczenia GH z tej wizyty ma wiek kostny ${gh} l. Obliczenia korzystają z wartości z tego pola.`;
const PUNKTY = 'Punkty leczenia tego pomiaru mają różny wiek kostny: 9,5 l. i 8,0 l. Do czasu poprawy pomiar jest liczony bez wieku kostnego.';

describe('Ostrzeżenie w „Dane i pomiary”', () => {
  it.each([
    ['wiersz i jego punkt GH', {wiersze:[w('9')], punkty:[p('a', 9.5)]}, [WIERSZ('9,0', '9,5')]],
    ['dawny wiersz i punkt bez identyfikatora', {wiersze:[w('9', bezUid)], punkty:[p('a', '9,5', dawny)]}, [WIERSZ('9,0', '9,5')]],
    ['dwa punkty, jeden zgodny z wierszem', {wiersze:[w('9')], punkty:[p('a', 9), p('b', 9.5)]}, [WIERSZ('9,0', '9,5')]],
    ['wartości różne dopiero na drugim miejscu', {wiersze:[w('9')], punkty:[p('a', 9.04)]}, [WIERSZ('9,0', '9,04')]],
    ['dwa punkty inne niż wiersz', {wiersze:[w('9')], punkty:[p('a', 9.5), p('b', 8)]},
      ['Różne wieki kostne tego pomiaru: tutaj 9,0 l., w punktach leczenia GH 9,5 l. i 8,0 l. Obliczenia korzystają z 9,0 l. Sprawdź wynik badania i popraw błędną wartość.']],
    ['różne punkty przy pustym wierszu', {wiersze:[w()], punkty:[p('a', 9.5), p('b', 8)]}, [PUNKTY]],
    ['pole wizyty i punkt GH tej wizyty', {pole:st(11, 138), punkty:[p('n', 9.5, WIZYTY)]}, [POLE('9,5')]],
    ['pole wizyty i dwa punkty GH tej wizyty', {pole:st(11, 138), punkty:[p('n', 9.5, WIZYTY), p('m', 8, WIZYTY)]},
      ['Punkty leczenia GH z tej wizyty mają wiek kostny 9,5 l. i 8,0 l. Obliczenia korzystają z wartości z tego pola.']],
    ['pole wizyty i jej własny wiersz historii', {pole:st(11, 138), wiersze:[wizyty('9')]}, ['Wiersz historii tej wizyty ma wiek kostny 9,0 l. Obliczenia korzystają z wartości z tego pola.']],
    ['pole wizyty, jej wiersz i jej punkt GH', {pole:st(11, 138), wiersze:[wizyty('9')], punkty:[p('n', 9.5, WIZYTY)]},
      ['Wiersz historii tej wizyty ma wiek kostny 9,0 l., a punkt leczenia GH 9,5 l. Obliczenia korzystają z wartości z tego pola.']],
    ['puste pole, wiersz wizyty i jej punkt GH', {wiersze:[wizyty('9')], punkty:[p('n', 9.5, WIZYTY)]},
      ['Punkt leczenia GH z tej wizyty ma wiek kostny 9,5 l. Obliczenia korzystają z 9,0 l. z historii pomiarów.']],
    ['dawna wartość bez czasu w polu, wiersz wizyty i jej punkt GH', {pole:st(12, 138, 'legacy'), wiersze:[wizyty('9')], punkty:[p('n', 9.5, WIZYTY)]},
      ['Punkt leczenia GH z tej wizyty ma wiek kostny 9,5 l. Obliczenia korzystają z 9,0 l. z historii pomiarów.']],
    ['wiersz innego pomiaru równy pomiarowi wizyty i dawny punkt GH bez identyfikatora', {wiersze:[wizyty('11', 'm-inny')], punkty:[p('o', 9, {...WIZYTY, ...dawny})]},
      [WIERSZ('11,0', '9,0')]],
    ['różne punkty tej wizyty przy pustym polu', {punkty:[p('n', 9.5, WIZYTY), p('m', 8, WIZYTY)]}, [PUNKTY]],
    ['pole i wiersz naraz: każde przy swojej kontrolce', {pole:st(11, 138), wiersze:[w('9')], punkty:[p('n', 9.5, WIZYTY), p('a', 9.5)]}, [POLE('9,5'), WIERSZ('9,0', '9,5')]],
    ['wartość bez czasu przepisana do wiersza: liczy się punkt', {ostatni:st(12, 126, 'legacy'), wiersze:[w('12')], punkty:[p('a', 9.5)]}, [WIERSZ('12,0', '9,5', '9,5')]],
  ])('%s', (_, dane, teksty) => expect(okno(dane).teksty()).toEqual(teksty));

  it.each([
    ['ta sama wartość zapisana inaczej', {wiersze:[w('9.5')], punkty:[p('a', '9,5')]}],
    ['ta sama wartość w polu wizyty', {pole:st(9.5, 138), punkty:[p('n', '9,50', WIZYTY)]}],
    ['tylko wiersz', {wiersze:[w('9')], punkty:[p('a', null)]}],
    ['tylko punkt', {wiersze:[w()], punkty:[p('a', 9.5)]}],
    ['tylko punkt tej wizyty', {punkty:[p('n', 9.5, WIZYTY)]}],
    ['wartość spoza zakresu w punkcie', {wiersze:[w('9')], punkty:[p('a', 95)]}],
    ['wartość spoza zakresu w wierszu', {wiersze:[w('95')], punkty:[p('a', 9.5)]}],
    ['wartość bez czasu w polu wizyty', {pole:st(12, 138, 'legacy'), punkty:[p('n', 9.5, WIZYTY)]}],
    ['punkt innego pomiaru', {wiersze:[w('9', bezUid)], punkty:[p('a', 9.5, {...dawny, height:133})]}],
    ['dwa osobne pomiary jednego miesiąca', {wiersze:[w('9'), w('10', {uid:'m-inny', wzrost:'132'})]}],
    ['tryb Free', {free:true, wiersze:[w('9')], punkty:[p('a', 9.5)]}],
  ])('nie pojawia się: %s', (_, dane) => {
    const o = okno(dane);
    expect(o.teksty()).toEqual([]);
    expect(o.licznik.study).toBeGreaterThan(0);
  });

  it('nie pojawia się, gdy historia pomiarów czeka na sprawdzenie', () => {
    let czeka = false;
    const o = okno({...ROZNE, doSprawdzenia:() => czeka});
    expect(o.teksty()).toHaveLength(1);
    czeka = true;
    o.wpisz(o.poleWiersza(4), '9');
    expect(o.teksty()).toEqual([]);
  });

  it('jest opisem pola, bez regionu na żywo, a inne opisy zostają', () => {
    const o = okno({pole:st(11, 138), wiersze:[w('9')], punkty:[p('n', 9.5, WIZYTY), p('a', 9.5)]});
    const podpis = o.dialog.querySelector('#vhomeGrowthNote-advBoneAge').textContent;
    expect(podpis).not.toBe('');
    expect(o.opisy(o.poleWizyty())).toEqual([podpis, POLE('9,5')]);
    expect(o.opisy(o.poleWiersza(4))).toEqual([WIERSZ('9,0', '9,5')]);
    expect(o.ostrzezenia()[1].closest('.vhome-growth-entry').contains(o.poleWiersza(4))).toBe(true);
    for (const x of o.ostrzezenia()) expect(x.closest('[aria-live], [role="status"], [role="alert"]')).toBe(null);
    o.wpisz(o.poleWizyty(), '9.5');
    expect(o.opisy(o.poleWizyty())).toEqual([podpis]);
    o.wpisz(o.poleWiersza(4), '');
    expect(o.opisy(o.poleWiersza(4))).toEqual(['Wiek kostny z punktu leczenia GH: 9,5 (lata)']);
    o.wpisz(o.poleWiersza(4), '9');
    expect(o.opisy(o.poleWiersza(4))).toEqual([WIERSZ('9,0', '9,5')]);
  });
});

describe('Poprawka w oknie', () => {
  it('ostrzeżenie idzie za wartością wpisaną w wierszu i znika, gdy wartości są zgodne', () => {
    const o = okno(ROZNE), pole = o.poleWiersza(4);
    const kolejno = ['9.5', '10', '', '95', '9'].map(v => (o.wpisz(pole, v), o.teksty()));
    expect(kolejno).toEqual([[], [WIERSZ('10,0', '9,5')], [], [], [WIERSZ('9,0', '9,5')]]);
  });
  it('pole wizyty: różnica pojawia się i znika przy wpisywaniu, także gdy pole i punkt były zgodne', () => {
    for (const dane of [{punkty:[p('n', 9.5, WIZYTY)]}, {pole:st(9.5, 138), punkty:[p('n', 9.5, WIZYTY)]}, {punkty:[p('n', 9.5, {...WIZYTY, ...dawny})]}]) {
      const o = okno(dane), pole = o.poleWizyty();
      expect(['11', '9.5', ''].map(v => (o.wpisz(pole, v), o.teksty()))).toEqual([[POLE('9,5')], [], []]);
    }
  });
  it('różne punkty przy pustym wierszu: wpisana wartość się liczy', () => {
    const o = okno({wiersze:[w()], punkty:[p('a', 9.5), p('b', 8)]});
    o.wpisz(o.poleWiersza(4), '9.5');
    expect(o.teksty()).toEqual([WIERSZ('9,5', '8,0')]);
  });
  it('zmieniony wzrost odłącza punkt połączony samymi wartościami, a punkt z identyfikatorem wiersza nie', () => {
    const dawne = okno({wiersze:[w('9', bezUid)], punkty:[p('a', 9.5, dawny)]}), uid = okno(ROZNE);
    dawne.wpisz(dawne.poleWiersza(2), '132.5');
    expect(dawne.teksty()).toEqual([]);
    uid.wpisz(uid.poleWiersza(2), '132.5');
    expect(uid.teksty()).toEqual([WIERSZ('9,0', '9,5')]);
  });
  it('niezastosowana zmiana innego pola nie zmienia ostrzeżeń, a usunięcie wiersza zabiera jego ostrzeżenie', () => {
    const o = okno({pole:st(11, 138), wiersze:[w('12', {lata:'10', mies:'0', wzrost:'128', uid:'m-120'}), w('12')], ostatni:st(12, 126, 'legacy'),
      punkty:[p('n', 9.5, WIZYTY), p('a', 9.5), p('c', 8.5, {ageMonths:0, height:128, measurementUid:'m-120'})]});
    const przed = o.teksty();
    expect(przed).toEqual([POLE('9,5'), WIERSZ('12,0', '9,5', '9,5'), WIERSZ('12,0', '8,5', '8,5')]);
    o.wpisz(o.poleWizyty('advMotherHeight'), '164');
    expect(o.teksty()).toEqual(przed);
    o.dialog.querySelectorAll('.vhome-growth-remove')[0].click();
    expect(o.teksty()).toEqual([przed[0], przed[2]]);
  });
});

describe('Ostrzeżenie tylko informuje', () => {
  const stan = o => JSON.stringify([o.tabela.children.map(x => [x.attributes, KLASY.map(k => x.querySelector(k).value)]), o.win.vildaBoneAgeContext, o.win.ghTherapyPoints]);
  it('otwarcie niczego nie zmienia, a „Zastosuj dane” działa mimo różnicy i nie zapisuje ostrzeżenia', () => {
    const o = okno(ROZNE), przed = stan(o), zastosuj = o.dialog.querySelector('.vhome-dialog-apply');
    expect([o.teksty().length, zastosuj.disabled]).toEqual([1, true]);
    o.wpisz(o.poleWizyty('advMotherHeight'), '164');
    expect([o.teksty().length, zastosuj.disabled]).toEqual([1, false]);
    o.zastosuj();
    expect([o.dialog.open, o.win.document.getElementById('advMotherHeight').value, stan(o)]).toEqual([false, '164', przed]);
    o.otworz();
    expect(o.teksty()).toEqual([WIERSZ('9,0', '9,5')]);
  });
  it('po poprawce wiersza albo punktu GH nie ma go przy następnym otwarciu', () => {
    const wiersz = okno(ROZNE);
    expect(wiersz.teksty()).toHaveLength(1);
    wiersz.wpisz(wiersz.poleWiersza(4), '9.5'); wiersz.zastosuj(); wiersz.otworz();
    expect([wiersz.tabela.querySelector('.adv-bone-age').value, wiersz.teksty()]).toEqual(['9.5', []]);
    const punkt = okno(ROZNE);
    expect(punkt.teksty()).toHaveLength(1);
    punkt.dialog.querySelector('.vhome-dialog-cancel').click();
    punkt.win.ghTherapyPoints = [p('a', 9)]; punkt.otworz();
    expect(punkt.teksty()).toEqual([]);
  });
});

// Decyzja właściciela z 23.12.2026: dawną wartość bez daty badania lekarz może przypisać do pomiaru, z którego jest.
describe('„To badanie jest z tego pomiaru” w „Danych i pomiarach”', () => {
  const DAWNA = {ostatni:st(9, 132, 'legacy'), wiersze:[w('9', {uid:'m-120', mies:'0', wzrost:'128'}), w('9')]};
  const PRZED = 'Wiek kostny 9 l. zapisano tu bez daty badania, dlatego nie wchodzi do prognozy ani do normy tempa.';
  const pytania = o => o.dialog.querySelectorAll('[data-growth-bone-confirm]').filter(x => !x.hidden);
  const przyciski = o => pytania(o).map(x => x.querySelector('button').textContent);
  const kliknij = (o, nr) => pytania(o)[nr].querySelector('button').click();
  const badania = o => { const r = o.win.VildaBoneAge.study(); return [r.badanie && [r.badanie.lata, r.badanie.atAgeMonths], r.przepisane.map(x => x.ageMonths)]; };
  const zastosuj = o => o.dialog.querySelector('.vhome-dialog-apply');

  it('przycisk stoi przy każdym pomiarze z przepisaną wartością i tylko tam', () => {
    const o = okno({...DAWNA, wiersze:[...DAWNA.wiersze, w('8.5', {uid:'m-114', lata:'9', wzrost:'125'}), w('', {uid:'m-108', lata:'9', mies:'0', wzrost:'122'})]});
    expect(pytania(o).map(x => x.querySelector('span').textContent)).toEqual([PRZED, PRZED]);
    expect(przyciski(o)).toEqual(['To badanie jest z tego pomiaru', 'To badanie jest z tego pomiaru']);
    expect(pytania(okno({wiersze:[w('9')]}))).toEqual([]);
    expect(pytania(okno({...DAWNA, free:true}))).toEqual([]);
  });

  it('kliknięcie jest częścią szkicu: da się je cofnąć, a dane zmienia dopiero „Zastosuj dane”', () => {
    const o = okno(DAWNA), kontekst = () => JSON.stringify(o.win.VildaBoneAge.capture()), przed = kontekst();
    expect(zastosuj(o).disabled).toBe(true);
    kliknij(o, 0);
    expect(przyciski(o)).toEqual(['Cofnij', 'To badanie jest z tego pomiaru']);
    expect(pytania(o)[0].querySelector('span').textContent).toBe('Po zastosowaniu danych wiek kostny 9 l. będzie badaniem z tego pomiaru.');
    expect(zastosuj(o).disabled).toBe(false);
    kliknij(o, 0);
    expect([przyciski(o)[0], zastosuj(o).disabled, kontekst()]).toEqual(['To badanie jest z tego pomiaru', true, przed]);
    kliknij(o, 0);
    expect(kontekst()).toBe(przed);
    o.zastosuj();
    expect(badania(o)).toEqual([[9, 126], [120]]);
  });

  it('inna liczba wpisana w tym wierszu albo usunięty wiersz kończą potwierdzenie', () => {
    const o = okno(DAWNA);
    kliknij(o, 0);
    o.wpisz(o.poleWiersza(4), '10');
    expect(przyciski(o)).toEqual(['To badanie jest z tego pomiaru']);
    const u = okno(DAWNA);
    kliknij(u, 0);
    u.dialog.querySelector('.vhome-growth-remove').click();
    expect(przyciski(u)).toEqual(['To badanie jest z tego pomiaru']);
    u.zastosuj();
    expect(badania(u)).toEqual([null, [120]]);
  });

  it('wyczyszczony wiek kostny tego wiersza kończy potwierdzenie', () => {
    const o = okno(DAWNA);
    kliknij(o, 0);
    o.wpisz(o.poleWiersza(4), '');
    expect(przyciski(o)).toEqual(['To badanie jest z tego pomiaru']);
    o.zastosuj();
    expect(badania(o)).toEqual([null, [120]]);
  });

  it('po poprawie samego wieku potwierdzonego pomiaru nie pyta o niego drugi raz', () => {
    const o = okno(DAWNA);
    kliknij(o, 0); o.zastosuj(); o.otworz();
    expect(przyciski(o)).toHaveLength(1);
    o.wpisz(o.poleWiersza(1), '5');
    expect(przyciski(o)).toHaveLength(1);
    o.zastosuj();
    expect(badania(o)).toEqual([[9, 125], [120]]);
  });

  it('nowy wynik w polu wizyty zostawia pytania przy wierszach, „Cofnij” też', () => {
    const o = okno({...DAWNA, pole:st(9, 138, 'legacy')});
    expect(pytania(o)).toHaveLength(3);
    o.wpisz(o.poleWizyty(), '11');
    expect(przyciski(o)).toEqual(['To badanie jest z tego pomiaru', 'To badanie jest z tego pomiaru']);
    kliknij(o, 0); kliknij(o, 0);
    expect(przyciski(o)).toEqual(['To badanie jest z tego pomiaru', 'To badanie jest z tego pomiaru']);
    o.zastosuj();
    expect(badania(o)).toEqual([[11, 138], [120, 126]]);
  });

  it('ta sama liczba zapisana inaczej („9.0”) nie jest potwierdzeniem', () => {
    const o = okno({...DAWNA, pole:st(9, 138, 'legacy')});
    o.wpisz(o.poleWiersza(4), '9.0'); o.wpisz(o.poleWizyty(), '9.0');
    expect(pytania(o)).toHaveLength(3);
  });

  it('gdy wiersz tej wizyty jest już wskazany, pole o tę samą liczbę nie pyta', () => {
    const o = okno({pole:st(9, 138, 'legacy'), wiersze:[wizyty('9')]});
    expect(przyciski(o)).toEqual(['To badanie jest z tej wizyty', 'To badanie jest z tego pomiaru']);
    kliknij(o, 1); o.zastosuj();
    expect(badania(o)).toEqual([[9, 138], []]);
    o.otworz();
    expect(pytania(o)).toEqual([]);
  });

  it('wskazany pomiar z wiekiem późniejszym niż wizyta: wskazanie idzie za poprawionym wiekiem', () => {
    const o = okno(DAWNA);
    kliknij(o, 0);
    o.wpisz(o.poleWiersza(0), '11'); o.wpisz(o.poleWiersza(1), '9');
    expect(przyciski(o)[0]).toBe('Cofnij');
    o.zastosuj();
    expect(badania(o)).toEqual([null, [120]]);
    o.otworz();
    o.wpisz(o.poleWiersza(1), '3');
    expect(przyciski(o)).toEqual(['To badanie jest z tego pomiaru']);
    o.zastosuj();
    expect(badania(o)).toEqual([[9, 135], [120]]);
  });

  it('bez wieku pomiaru okno niczego nie obiecuje, a po jego wpisaniu pyta ponownie', () => {
    const o = okno(DAWNA);
    kliknij(o, 0);
    o.wpisz(o.poleWiersza(0), ''); o.wpisz(o.poleWiersza(1), '');
    expect(przyciski(o)).toEqual(['To badanie jest z tego pomiaru']);
    o.wpisz(o.poleWiersza(0), '10');
    expect(przyciski(o)[0]).toBe('Cofnij');
    o.wpisz(o.poleWiersza(0), '');
    o.zastosuj();
    expect(badania(o)).toEqual([null, [120]]);
    o.otworz();
    // Pomiar bez wieku stoi teraz na końcu listy.
    expect(o.poleWiersza(0, 1).value).toBe('');
    o.wpisz(o.poleWiersza(0, 1), '10'); o.wpisz(o.poleWiersza(1, 1), '6');
    o.zastosuj();
    expect(badania(o)).toEqual([null, [120, 126]]);
  });

  it.each(['', '10'])('skasowana (%j) i wpisana z powrotem liczba: okno od razu pyta, tak jak potem formularz', posrednia => {
    const o = okno({...DAWNA, punkty:[p('a', 9.5)]});
    o.wpisz(o.poleWiersza(4), posrednia); o.zastosuj(); o.otworz();
    o.wpisz(o.poleWiersza(4), '9');
    const teksty = o.teksty();
    expect(teksty.join()).toContain('Obliczenia korzystają z 9,5 l.');
    o.zastosuj();
    expect(badania(o)).toEqual([[9.5, 126], [120]]);
    o.otworz();
    expect(o.teksty()).toEqual(teksty);
    const bez = okno(DAWNA);
    bez.wpisz(bez.poleWiersza(4), posrednia); bez.zastosuj(); bez.otworz();
    bez.wpisz(bez.poleWiersza(4), '9');
    expect(przyciski(bez)).toHaveLength(2);
    kliknij(bez, 0); bez.zastosuj();
    expect(badania(bez)).toEqual([[9, 126], [120]]);
  });

  it('wartość z pola dawnej wizyty: „To badanie jest z tej wizyty”', () => {
    const o = okno({pole:st(9, 138, 'legacy')});
    expect(przyciski(o)).toEqual(['To badanie jest z tej wizyty']);
    kliknij(o, 0);
    o.zastosuj();
    expect(badania(o)).toEqual([[9, 138], []]);
  });

  it('przepisana wartość przy punkcie leczenia GH bez wiersza historii', () => {
    const o = okno({ostatni:st(9, 132, 'legacy'), wiersze:[w('9', {uid:'', ghId:'a'})], punkty:[p('a', 9, {measurementUid:undefined})]});
    expect(przyciski(o)).toEqual(['To badanie jest z tego pomiaru']);
    kliknij(o, 0);
    o.zastosuj();
    expect(badania(o)).toEqual([[9, 126], []]);
  });
});
