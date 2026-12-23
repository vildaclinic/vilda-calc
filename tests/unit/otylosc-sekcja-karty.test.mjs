import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import { atrapaDokumentu } from '../support/atrapa-dom-lekka.mjs';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

// P-OTYLOSC-DO-KARTY, etap 2 (DO7; makieta przyjęta 2026-12-23): skrót leczenia dla listy leczeń Karty
// (VildaDziennikOtylosciUI.leczenie). Lista i nagłówek sekcji mają mówić to samo co karta otyłości pod nimi, dlatego test
// rysuje PRAWDZIWĄ kartę funkcjami wyciętymi z produkcyjnego vilda_auth_ui.js (konwencja karta-leczenie.test.mjs)
// i porównuje jej nagłówek ze skrótem. Dane wyłącznie FIKCYJNE.
const korzen = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const AUTH = fs.readFileSync(path.join(korzen, 'vilda_auth_ui.js'), 'utf8');
function fragment(od, doTekstu) {
  const i = AUTH.indexOf(od), j = AUTH.indexOf(doTekstu, i + od.length);
  expect(i, `vilda_auth_ui.js: nie znaleziono ${od}`).toBeGreaterThan(-1);
  expect(j, `vilda_auth_ui.js: nie znaleziono końca po ${od}`).toBeGreaterThan(i);
  return AUTH.slice(i, j);
}
const PID = 'pacjent-fikcyjny', WEGOVY = 'Wegovy (semaglutyd) – s.c. 1×/tydz.', SAXENDA = 'Saxenda (liraglutyd) – s.c. 1×/dobę';
let w, D, UI, rysuj;

beforeAll(() => {
  const doc = atrapaDokumentu(), proto = Object.getPrototypeOf(doc.createElement('div'));
  if (!Object.getOwnPropertyDescriptor(proto, 'firstElementChild')) Object.defineProperty(proto, 'firstElementChild', { get() { return this.children[0] || null; } });
  if (!Object.getOwnPropertyDescriptor(proto, 'childNodes')) Object.defineProperty(proto, 'childNodes', { get() { return this.children; } });
  doc.createTextNode = t => { const n = doc.createElement('#text'); n.textContent = t; return n; };
  doc.head = doc.documentElement;
  w = { document: doc, WeakMap, setTimeout, clearTimeout };
  for (const plik of ['vilda_cykle_leczenia.js', 'vilda_tempo_wzrastania.js', 'vilda_gh_wskazniki.js', 'vilda_gh_response_b64.js', 'vilda_trajectory_analysis.js']) loadBrowserScript(plik, w);
  D = w.VildaDziennikOtylosci; UI = w.VildaDziennikOtylosciUI;
  const kod = [fragment('function e(t,a,n){', 'function un('), fragment('function Tt(', 'function Pl('),
    fragment('function Pl(', '/* P-GH-DO-KARTY 5a (decyzja E5 9'), fragment('function bi(', 'function ro(')].join('\n');
  const bledy = [];
  const K = new Function('i', 'jt', 'Ot', 'oe', `${kod}\nreturn { Kl_leczenie };`)(w, () => null, (gdzie, b) => bledy.push(`${gdzie}: ${b && b.message}`),
    t => { if (!t) return; while (t.firstChild) t.removeChild(t.firstChild); });
  rysuj = (punkty, notatki = []) => {
    bledy.length = 0;
    const r = K.Kl_leczenie({ patientId: PID, rekord: { name: 'Fikcyjna Osoba', user: {}, obesityTherapyPoints: punkty, ghTherapyPoints: [] }, plec: 'F', zaawansowane: {},
      siatka: null, notatki, user: {}, zakladka: '<span></span>' });
    expect(bledy).toEqual([]);
    const panel = r && r.tresc.querySelector('.vilda-ob-dz'), wezel = panel && panel.querySelector('.vdo');
    const glowa = panel && panel.querySelector('.vilda-gh-summary-head');
    return { skrot: wezel ? UI.leczenie(wezel) : null, wezel,
      karta: glowa && { nazwa: glowa.querySelector('.vilda-gh-summary-badge').textContent, znaczniki: glowa.querySelectorAll('.vilda-gh-summary-chip').map(n => n.textContent) } };
  };
});

const P = (id, type, dateISO, drug = WEGOVY, weight = 80) => ({ id, type, dateISO, ageYears: 15, ageMonths: 0, weight, height: 165, drug, dose: '1 mg' });
const zapisz = (notatki, plan) => plan.wersje.map(v => D.zakoduj(PID, v)).concat(notatki);

describe('skrót leczenia otyłości dla listy leczeń Karty', () => {
  it('leczenie w toku: lek bez opisu podania, Włączenie, ostatni wpis, liczba wpisów', () => {
    const { skrot } = rysuj([P('a', 'start', '2026-01-17'), P('b', 'continue', '2026-06-17'), P('c', 'continue', '2026-09-17')]);
    expect(skrot).toEqual({ stan: 'aktywny', lek: 'Wegovy', wlaczenie: true, wlaczenieISO: '2026-01-17', zakonczenieISO: '', ostatniISO: '2026-09-17', zmianaLeku: false,
      cykl: 1, zCykli: 1, wpisy: 3, usuniete: 0, konflikty: 0 });
    expect(Object.isFrozen(skrot)).toBe(true);
  });

  it('zakończone i ponownie włączone: stan, lek i daty bieżącego cyklu', () => {
    const pierwszy = [P('a', 'start', '2025-02-10', SAXENDA), P('b', 'end', '2025-08-12', SAXENDA)];
    expect(rysuj(pierwszy).skrot).toMatchObject({ stan: 'zakonczony', lek: 'Saxenda', wlaczenieISO: '2025-02-10', zakonczenieISO: '2025-08-12', cykl: 1, zCykli: 1 });
    expect(rysuj([...pierwszy, P('c', 'start', '2026-01-17')]).skrot).toMatchObject({ stan: 'aktywny', lek: 'Wegovy', wlaczenieISO: '2026-01-17', zakonczenieISO: '', cykl: 2, zCykli: 2, wpisy: 3 });
  });

  it('bez Włączenia i bez leku: nic nie zgaduje', () => {
    expect(rysuj([P('a', 'continue', '2026-06-17', '– wybierz –')]).skrot).toMatchObject({ stan: 'aktywny', lek: '', wlaczenie: false, wlaczenieISO: '', ostatniISO: '2026-06-17' });
  });

  it('ostatni wpis bez daty (dawny zapis): nie podaje daty wcześniejszego wpisu', () => {
    const starszy = { ...P('c', 'continue', '', WEGOVY, 68), ageYears: 15, ageMonths: 6 };
    expect(rysuj([P('a', 'start', '2026-01-17'), P('b', 'continue', '2026-06-17'), starszy]).skrot).toMatchObject({ stan: 'aktywny', ostatniISO: '', wpisy: 3 });
    expect(rysuj([P('a', 'start', '2026-01-17'), { ...starszy, type: 'end' }]).skrot).toMatchObject({ stan: 'zakonczony', wlaczenieISO: '2026-01-17', zakonczenieISO: '', ostatniISO: '' });
  });

  it('zmiana substancji w trakcie cyklu (dawny zapis) jest oznaczona, nowy cykl z innym lekiem — nie', () => {
    expect(rysuj([P('a', 'start', '2026-01-17', SAXENDA), P('b', 'continue', '2026-06-17', SAXENDA), P('c', 'continue', '2026-09-17')]).skrot)
      .toMatchObject({ lek: 'Wegovy', wlaczenieISO: '2026-01-17', zmianaLeku: true, zCykli: 1 });
    expect(rysuj([P('a', 'start', '2025-02-10', SAXENDA), P('b', 'end', '2025-08-12', SAXENDA), P('c', 'start', '2026-01-17')]).skrot).toMatchObject({ lek: 'Wegovy', zmianaLeku: false, zCykli: 2 });
  });

  it('same usunięte wpisy: brak stanu leczenia', () => {
    let notatki = zapisz([], D.planNowego(D.zloz([], []), PID, { ...P('', 'start', '2026-06-17'), id: undefined }, {}));
    const stan = D.zloz(notatki, []);
    notatki = zapisz(notatki, D.planUsuniecia(stan, PID, stan.wpisy[0].entryId, {}));
    const { skrot, karta } = rysuj([], notatki);
    expect(karta).toBeNull();
    expect(skrot).toMatchObject({ stan: null, lek: '', wpisy: 0, usuniete: 1, cykl: 0, zCykli: 0 });
  });

  it('wpis poprawiony na dwóch urządzeniach naraz: konflikt', () => {
    const notatki = zapisz([], D.planNowego(D.zloz([], []), PID, { ...P('', 'start', '2026-06-17'), id: undefined }, {}));
    const stan = D.zloz(notatki, []), wpis = stan.wpisy[0];
    const [a, b] = [79, 81].map(weight => D.planPoprawki(stan, PID, wpis.entryId, { ...wpis.punkt, weight }, {}));
    expect(rysuj([], zapisz(zapisz(notatki, a), b)).skrot).toMatchObject({ stan: 'aktywny', konflikty: 1 });
  });

  it('nieznany węzeł nie ma skrótu', () => {
    expect(UI.leczenie(null)).toBeNull();
    expect(UI.leczenie(w.document.createElement('section'))).toBeNull();
  });

  it('losowe przebiegi: lista mówi to samo co nagłówek prawdziwej karty', () => {
    let ziarno = 777;
    const los = k => { ziarno = (ziarno * 1103515245 + 12345) & 0x7fffffff; return Math.floor(ziarno / 65536) % k; };
    const LEKI = [WEGOVY, SAXENDA, '– wybierz –', '', 'Wegovy - s.c.'];
    const punkt = (id, k) => ({ ...P(id, ['start', 'continue', 'continue', 'end'][los(4)], `2026-${String(1 + los(11)).padStart(2, '0')}-${String(1 + los(28)).padStart(2, '0')}`, LEKI[los(5)], 90 - k), ageMonths: los(11) });
    const ile = { zKarta: 0, zakonczone: 0, wieleCykli: 0, zDziennikiem: 0, usuniete: 0 };
    for (let i = 0; i < 400; i += 1) {
      const lista = Array.from({ length: los(5) }, (_, k) => punkt(`${i}-m${k}`, k));
      let notatki = [];
      for (let k = los(4); k > 0; k -= 1) {
        const plan = D.planNowego(D.zloz(notatki, lista), PID, { ...punkt('', k), id: undefined }, {});
        if (plan.wersje) notatki = zapisz(notatki, plan);
      }
      if (los(4) === 0) {
        const stan = D.zloz(notatki, lista), wpis = stan.wpisy.find(x => x.punkt), plan = wpis && D.planUsuniecia(stan, PID, wpis.entryId, {});
        if (plan && plan.wersje) { notatki = zapisz(notatki, plan); ile.usuniete += 1; }
      }
      if (!D.zloz(notatki, lista).wpisy.length) continue;
      const { skrot, karta } = rysuj(lista, notatki);
      if (!karta) { expect(skrot.stan).toBeNull(); continue; }
      ile.zKarta += 1; if (notatki.length) ile.zDziennikiem += 1; if (skrot.zCykli > 1) ile.wieleCykli += 1; if (skrot.stan === 'zakonczony') ile.zakonczone += 1;
      expect({ nazwa: `Leczenie otyłości${skrot.lek ? ` — ${skrot.lek}` : ''}`, stan: skrot.stan === 'zakonczony' ? 'leczenie zakończone' : 'aktywne',
        cykl: skrot.zCykli > 1 ? `cykl ${skrot.cykl} z ${skrot.zCykli}` : undefined })
        .toEqual({ nazwa: karta.nazwa, stan: karta.znaczniki[0], cykl: karta.znaczniki[1] });
    }
    // Losowanie naprawdę obejmuje te przypadki.
    expect(ile.zKarta).toBeGreaterThan(250);
    for (const klucz of ['zakonczone', 'wieleCykli', 'zDziennikiem', 'usuniete']) expect(ile[klucz], klucz).toBeGreaterThan(30);
  });
});
