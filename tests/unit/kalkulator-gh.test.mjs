// Kalkulator „Dawka GH / IGF-1” bez pacjenta (P-GH-KALKULATOR, decyzje właściciela 5B 1–3 z 2026-12-22): ten sam blok co
// „Wydanie leku” Karty (vilda_gh_wydanie_karta.js), z prawdziwym modelem i danymi, na lekkiej atrapie DOM. Dane fikcyjne.
// Plan PRO sprawdza kalkulator-gh-plan.test.mjs, a stronę w przeglądarce tests/e2e/kalkulator-gh*.spec.mjs.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { atrapaDokumentu } from '../support/atrapa-dom-lekka.mjs';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

// Lekka atrapa uzupełniona o to, czego używa blok dawki.
function dokument() {
  const doc = atrapaDokumentu(), P = Object.getPrototypeOf(doc.body);
  const wezel = (x) => (typeof x === 'object' ? x : doc.createTextNode(x));
  doc.createTextNode = (t) => Object.assign(doc.createElement('#text'), { wlasnyTekst: String(t) });
  if (P.append) return doc;
  Object.assign(P, {
    append(...x) { x.forEach((n) => this.appendChild(wezel(n))); },
    replaceChildren(...x) { this.textContent = ''; this.append(...x); },
    after(n) { this.parentNode.insertBefore(n, this.nextSibling); },
    closest(s) { let n = this; while (n?.parentNode && !n.parentNode.querySelectorAll(s).includes(n)) n = n.parentNode; return n?.parentNode ? n : null; },
    getClientRects() { for (let n = this; n; n = n.parentNode) if (n.hidden) return []; return [1]; },
  });
  Object.defineProperty(P, 'dataset', { get() {
    const nazwa = (n) => 'data-' + n.replace(/[A-Z]/g, (z) => '-' + z.toLowerCase());
    return new Proxy({}, { get: (_, n) => (this.hasAttribute(nazwa(n)) ? this.getAttribute(nazwa(n)) : undefined),
      set: (_, n, v) => { this.setAttribute(nazwa(n), v); return true; } });
  } });
  return doc;
}
function blok(ctx, okno = {}) {
  const doc = dokument(), kopie = [];
  const w = { document: doc, addEventListener() {}, setTimeout, clearTimeout, AbortController, sessionStorage: { getItem: () => ctx.patientId || null }, ...okno };
  for (const plik of ['vilda_gh_wydanie.js', 'vilda_gh_wydanie_karta.js']) loadBrowserScript(plik, w);
  w.VildaSchowek = { kopiuj: (t) => { kopie.push(t); return Promise.resolve(); } };
  const slot = doc.body.appendChild(doc.createElement('div'));
  const api = w.VildaGhWydanieKarta.renderInto(slot, { zakladka: true, points: () => ({ lista: [] }), isCurrent: () => true, ...ctx });
  const q = (n) => slot.querySelector(`[data-gw="${n}"]`), widac = (e) => !!e && e.getClientRects().length > 0;
  const teksty = (klasa) => slot.querySelectorAll('.vpt-gw-' + klasa).filter(widac).map((e) => e.textContent);
  const wartosc = (n) => (widac(q(n)) ? q(n).value : null);
  return { w, doc, api, kopie, q, wartosc, teksty, kopiuj: () => q('kopiuj').click(), mozeKopiowac: () => widac(q('kopiuj')),
    // Jak lekarz: wejście do pola, znak po znaku, wyjście z pola.
    pisz(n, tekst) {
      const pole = q(n);
      pole.focus(); pole.dispatch('focusin');
      for (let i = 0; i <= tekst.length; i++) { pole.value = tekst.slice(0, i); pole.dispatch('input'); }
      pole.dispatch('change'); doc.activeElement = doc.body; pole.dispatch('focusout');
    },
    wybierz(n, v) { if (q(n).value !== v) { q(n).value = v; q(n).dispatch('change'); } },
    widok: () => ({ pola: ['podawana', 'kg', 'kgNaPodanie'].map(wartosc),
      ...Object.fromEntries(['line', 'warn', 'notes', 'pen', 'perr', 'supply', 'control', 'start', 'chpl'].map((k) => [k, teksty(k)])) }) };
}
const kalkulator = (okno) => blok({ presentation: 'kalkulator', patientId: '' }, okno);
const INNA_MASA = (dawka, masa) => `Dawka ${dawka} była ustalona dla masy ${masa} kg. Jeśli liczysz dla innego pacjenta, kliknij „Wyczyść pola”.`;
const BLEDNA = 'Sprawdź masę ciała (2–300 kg).';

beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-22T10:00:00Z')); });
afterEach(() => { vi.useRealTimers(); });

describe('pola kalkulatora bez pacjenta', () => {
  it.each([
    ['dawka na kg wpisana przed masą idzie za masą', [['kg', '0,03'], ['masa', '33'], ['masa', '40']], ['1,2', '0,030'], []],
    ['mg zostają, a zdanie podaje masę, dla której je ustalono', [['podawana', '1,4'], ['masa', '40,2'], ['masa', '32']], ['1,4', '0,044'], [INNA_MASA('1,4 mg/d', '40,2')]],
    ['po powrocie do tej masy zdanie znika', [['podawana', '1,4'], ['masa', '40,2'], ['masa', '32'], ['masa', '40,2']], ['1,4', '0,035'], []],
    ['preparat tygodniowy: mg/tydz w zdaniu', [['preparat', 'Ngenla 24 mg'], ['masa', '40,2'], ['podawana', '24'], ['masa', '32']], ['24', '0,750'],
      [INNA_MASA('24 mg/tydz', '40,2'), 'Ngenla: zalecana dawka to 0,66 mg/kg/tydz (u pacjenta: 0,75 mg/kg/tydz).']],
    ['IGF-1: mg na podanie w zdaniu', [['program', 'IGF-1'], ['masa', '32'], ['podawana', '1,6'], ['masa', '40,2']], ['1,6', null], [INNA_MASA('1,6 mg na podanie', '32')]],
    ['preparat zmieniony bez masy zostawia wpisane mg', [['podawana', '1,4'], ['preparat', 'Genotropin 5,3 mg']], ['1,4', ''], []],
    ['preparat zmieniony bez masy zostawia wpisaną dawkę na kg', [['kg', '0,03'], ['preparat', 'Genotropin 5,3 mg'], ['masa', '33']], ['1,00', '0,030'], []],
    ['inna jednostka: od zalecanej dawki nowego preparatu', [['podawana', '1,4'], ['preparat', 'Ngenla 24 mg']], ['', '0,66'], []],
    ['dawka na kg wpisana przed masą zostaje po „Zmień na …”', [['preparat', 'Genotropin 5,3 mg'], ['kg', '0,045'], ['masa', '60'], ['zmien']], ['2,70', '0,045'], []],
    ['także w preparacie tygodniowym', [['preparat', 'Ngenla 24 mg'], ['kg', '0,5'], ['masa', '60'], ['zmien']], ['30', '0,500'],
      ['Ngenla: zalecana dawka to 0,66 mg/kg/tydz (u pacjenta: 0,5 mg/kg/tydz).']],
    ['po zmianie preparatu dalej idzie za masą', [['kg', '0,035'], ['masa', '40,2'], ['preparat', 'Genotropin 5,3 mg'], ['masa', '20']], ['0,70', '0,035'], []],
    ['i nie zaokrągla się dwa razy', [['kg', '0,03'], ['masa', '78'], ['preparat', 'Genotropin 12 mg']], ['2,40', '0,031'], []],
    ['zdanie podaje dawkę dla tamtej masy, nie zmniejszoną do limitu', [['program', 'IGF-1'], ['masa', '20'], ['podawana', '2,4'], ['masa', '10']], ['1,2', null], [INNA_MASA('2,4 mg na podanie', '20')]],
    ['ani zaokrągloną do nowego preparatu', [['masa', '40,2'], ['podawana', '1,4'], ['masa', '32'], ['preparat', 'Genotropin 12 mg']], ['1,35', '0,042'], [INNA_MASA('1,4 mg/d', '40,2')]],
    ['dawka zaokrąglona do 0 mg nie zostaje: nowa masa zaczyna od zalecanej', [['preparat', 'Genotropin 12 mg'], ['masa', '2'], ['kg', '0,03'], ['masa', '45']], ['1,20', '0,027'], []],
    ['300 kg to jeszcze poprawna masa', [['masa', '300']], ['7,5', '0,025'], []],
    ['300,1 kg już nie', [['masa', '300,1']], ['', '0,025'], [BLEDNA]],
    ['1,9 kg też nie', [['masa', '1,9']], ['', '0,025'], [BLEDNA]],
  ])('%s', (_, kroki, pola, ostrzezenia) => {
    const k = kalkulator();
    for (const [n, v] of kroki) if (n === 'zmien') k.q('pen-zmien').click(); else if (n === 'program' || n === 'preparat') k.wybierz(n, v); else k.pisz(n, v);
    expect([k.wartosc('podawana'), k.wartosc('kg')]).toEqual(pola);
    expect(k.teksty('warn').map((t) => t.replace(/\u00a0/g, ' '))).toEqual(ostrzezenia);
    expect(k.mozeKopiowac()).toBe(pola[0] !== '' && kroki.some(([n]) => n === 'masa'));
    expect(k.q('zaplanuj')).toBeNull();
  });
});

describe('ten sam blok co w Karcie pacjenta', () => {
  const karta = (masa) => {
    const obliczenia = [];
    const k = blok({ presentation: 'gabinet', patientId: 'fikcyjny' }, {
      VildaGhPunktyKarta: { model: { programPozaEdycji: () => ({}) } },
      VildaHomeEncounter: { state: () => ({ mode: 'new', visitId: 'fikcyjna-w', date: '2026-12-22' }) },
      VildaDataImportExport: { getSaveReadiness: () => ({ ready: true }), getVisitGhCalculation: () => null,
        setVisitGhCalculation: (o) => { obliczenia.push(o); return true; },
        captureCurrentUserDataReadOnly: () => ({ user: { weight: String(masa) }, visit: { visitId: 'fikcyjna-w' } }) } });
    return Object.assign(k, { obliczenia });
  };
  const KROKI = [() => {}, (b, lek) => b.pisz('podawana', /Ngenla/.test(lek) ? '20' : '1,1'), (b) => b.q('okres-180').click(),
    (b) => { if (b.wartosc('kg') !== null) b.pisz('kg', '0,03'); },
    (b) => { b.q('okres-inny').click(); b.pisz('dni', '60'); }, (b) => b.pisz('data', '2027-02-15')];
  // Wszystkie widoczne teksty i skopiowane zalecenia po każdym kroku; zwraca opisy różnic.
  function porownaj(program, lek, masa, masaKarty = masa) {
    const k = kalkulator(), wKarcie = karta(masaKarty), roznice = [];
    k.pisz('masa', String(masa).replace('.', ','));
    for (const b of [k, wKarcie]) { b.wybierz('program', program); b.wybierz('preparat', lek); }
    KROKI.forEach((krok, i) => {
      for (const b of [k, wKarcie]) { krok(b, lek); b.kopiuj(); }
      if (JSON.stringify([k.widok(), k.kopie]) !== JSON.stringify([wKarcie.widok(), wKarcie.kopie])) roznice.push(`${program} | ${lek} | ${masa} kg | krok ${i}`);
    });
    expect(k.kopie).toHaveLength(KROKI.length);
    expect(wKarcie.obliczenia.length).toBeGreaterThan(0);
    return roznice;
  }
  it('każdy program, preparat i masa: te same pola, ostrzeżenia, wydanie leku i zalecenia', () => {
    const M = kalkulator().w.VildaGhWydanie, roznice = [];
    for (const program of M.programy()) for (const lek of M.preparatyProgramu(program)) for (const masa of [12.4, 40.2, 78]) roznice.push(...porownaj(program, lek, masa));
    expect(roznice).toEqual([]);
  });
  // Kolejność wpisów nie zmienia wyniku: w kalkulatorze dawka przed masą, w Karcie masa jest znana od początku. Dawka na kg
  // zostaje podstawą także po zmianie preparatu, więc w Karcie odpowiada jej ten sam wpis dla nowego preparatu.
  it('dawka wpisana przed masą: te same pola, notki i zalecenia, także po każdej zmianie preparatu', () => {
    const M = kalkulator().w.VildaGhWydanie, roznice = [];
    for (const program of M.programy()) for (const lek of M.preparatyProgramu(program)) for (const masa of [8.5, 40.2, 78]) {
      const naKg = program === 'IGF-1' ? 'kgNaPodanie' : 'kg';
      for (const [pole, dawka] of [[naKg, /Ngenla/.test(lek) ? '0,5' : '0,047'], ['podawana', /Ngenla/.test(lek) ? '20,3' : '1,13']]) {
        const k = kalkulator(), wKarcie = karta(masa);
        for (const b of [k, wKarcie]) { b.wybierz('program', program); b.wybierz('preparat', lek); b.pisz(pole, dawka); }
        k.pisz('masa', String(masa).replace('.', ','));
        let zostaje = pole === naKg;
        for (const inny of [lek, ...M.preparatyProgramu(program)]) {
          for (const b of [k, wKarcie]) b.wybierz('preparat', inny);
          zostaje &&= /Ngenla/.test(inny) === /Ngenla/.test(lek);
          if (zostaje) wKarcie.pisz(pole, dawka);
          for (const b of [k, wKarcie]) b.kopiuj();
          if (JSON.stringify([k.widok(), k.kopie]) !== JSON.stringify([wKarcie.widok(), wKarcie.kopie])) roznice.push(`${program} | ${lek} → ${inny} | ${pole} ${dawka} | ${masa} kg`);
        }
      }
    }
    expect(roznice).toEqual([]);
  });
  it('kontrola dodatnia: inna masa w Karcie daje różnicę', () => {
    expect(porownaj('SNP', 'Omnitrope 10 mg', 40.2, 47.6)).not.toEqual([]);
  });
});

it('przy otwartej wizycie pacjenta kalkulator nie pyta o jego dane i niczego nie zapisuje', async () => {
  const uzyte = [];
  const slad = (nazwa) => new Proxy({}, { get: (_, funkcja) => (...x) => { uzyte.push(`${nazwa}.${String(funkcja)}(${x.length})`); return null; } });
  const nazwy = ['VildaHomeEncounter', 'VildaDataImportExport', 'VildaVault', 'VildaPersistence', 'VildaGhTerminarz', 'VildaGhPunktyKarta', 'sessionStorage', 'localStorage'];
  const k = kalkulator(Object.fromEntries(nazwy.map((n) => [n, slad(n)])));
  k.pisz('masa', '40,2'); k.pisz('podawana', '1,4'); k.q('okres-180').click(); k.kopiuj();
  for (const type of ['vilda:patient-loaded', 'vilda:home-encounter-changed', 'vilda:main-session-restored', 'vilda:visit-gh-calculation-changed']) k.doc.dispatchEvent({ type });
  await Promise.resolve();
  expect([k.wartosc('masa'), k.wartosc('podawana'), k.kopie.length]).toEqual(['40,2', '1,4', 1]);
  expect(uzyte).toEqual([]);
});
