// Porządkowanie zapisu leczenia otyłości (etap 6, PR 6c; docs/OTYLOSC_ETAP6_USTALENIA.md § 4): który problem Karta pokaże i jaka
// naprawa go usuwa. PRODUKCYJNE reguły i dziennik; tu bez sejfu i Karty — okna sprawdza otylosc-porzadek-karta.test.mjs. Dane FIKCYJNE.
import { describe, expect, it } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

const w = {};
loadBrowserScript('vilda_cykle_leczenia.js', w); loadBrowserScript('obesity_response_criteria.js', w);
const D = w.VildaDziennikOtylosci, C = w.VildaCykleLeczenia;
const LEK = { W: ['Wegovy (semaglutyd)', 'Semaglutyd'], S: ['Saxenda (liraglutyd)', 'Liraglutyd'], M: ['Mounjaro (tirzepatyd)', 'Tirzepatyd'], O: ['Lek fikcyjny', ''], '-': ['', ''] };
const TYP = { w: 'start', k: 'continue', z: 'end' };

/** „wW 2026-03-10” → punkt; bez daty — kolejne miesiące; „-” — brak daty. */
function punkty(...opisy) {
  return opisy.map((o, i) => {
    const [t, data = `2026-0${i + 1}-10`] = o.split(' ');
    return { id: `17000000${String(i).padStart(5, '0')}-a${i}`, type: TYP[t[0]], dateISO: data === '-' ? '' : data, ageYears: 40, ageMonths: i, weight: 100 - i, height: 165, drug: LEK[t[1]][0], substance: LEK[t[1]][1], dose: '1 mg' };
  });
}
const stan = (ps, inne = {}) => ({ punkty: ps, konflikty: [], wpisy: ps.map((p) => ({ stan: 'ok', entryId: p.id, punkt: p, liscie: [], wersje: [], brakuje: [], biezaca: { dane: p } })), ...inne });
const nr = (ps, p) => (p ? ps.findIndex((x) => x.id === p.id) : null);
/** [kod, a, b, naprawa] problemu z paska; a i b to numery wpisów. */
const pasek = (...o) => { const ps = punkty(...o), x = D.porzadekZapisu(stan(ps)); return x && [x.kod, nr(ps, x.a), nr(ps, x.b), x.naprawa]; };
const opis = (ps) => ps.map((p) => ({ start: 'w', continue: 'k', end: 'z' })[p.type] + ({ Wegovy: 'W', Saxenda: 'S', Mounjaro: 'M' }[C.nazwaLeku(p)] || '-')).join(' ');
/** Naprawy z paska aż do końca: [układ po każdej]. `reka` — data podana w oknie przy problemach z datą. */
function napraw(ps, reka) {
  const kroki = [];
  for (let i = 0; i < 12; i += 1) {
    const x = D.porzadekZapisu(stan(ps));
    if (!x) return kroki;
    if (!x.naprawa) return [...kroki, 'bez przycisku'];
    const p = ps.find((q) => q.id === x.wpis), k = x.kroki || [{ rodzaj: 'popraw', id: p.id, dane: { ...p, dateISO: reka(ps, x) } }], r = D.sprawdzZmiany(stan(ps), k);
    expect(r.ok, `${opis(ps)} ${x.kod}`).toBe(true);
    ps = C.ulozListe(r.punkty, null);
    kroki.push(opis(ps));
  }
  throw new Error(`pętla: ${kroki.join(' > ')}`);
}

describe('każdy problem z tabeli § 4', () => {
  it.each([
    ['dwa Włączenia tego samego leku', ['wW', 'kW', 'wW'], ['drugie-wlaczenie', 0, 2, true], ['wW kW kW']],
    ['to samo w zakończonym leczeniu', ['wW', 'wW', 'zW'], ['drugie-wlaczenie', 0, 1, true], ['wW kW zW']],
    ['jedno z dwóch bez leku', ['w-', 'wW'], ['drugie-wlaczenie', 0, 1, true], ['w- kW']],
    ['dwa Włączenia, inny lek (M14)', ['wW', 'wS'], ['bez-zakonczenia', 0, 1, true], ['wW zW wS']],
    ['leczenie bez Włączenia, potem Włączenie innego leku', ['kW', 'wS'], ['bez-zakonczenia', 0, 1, true], ['kW zW wS']],
    ['inny lek wpisany wcześniej: kończy się lek ostatniego wpisu', ['wW', 'kS', 'wM'], ['bez-zakonczenia', 1, 2, true], ['wW kS zS wM', 'wW zW wS zS wM']],
    ['Kontynuacja z innym lekiem, dalej ten sam nowy', ['wW', 'kS', 'kS'], ['zmiana-leku', 0, 1, true], ['wW zW wS kS']],
    ['dwie zmiany leku: jedna po drugiej', ['wW', 'kS', 'kM'], ['zmiana-leku', 0, 1, true], ['wW zW wS kM', 'wW zW wS zS wM']],
    ['zmiana leku w połowie', ['wW', 'zW 2026-05-10', 'kS 2026-05-10', 'kS 2026-06-10'], ['polowa-zmiany', 1, 2, true], ['wW zW wS kS']],
    ['połowa, a nowy lek ma już Zakończenie', ['wW', 'zW 2026-05-10', 'kS 2026-05-10', 'zS 2026-06-10'], ['polowa-zmiany', 1, 2, true], ['wW zW wS zS']],
    ['inny lek, potem znów poprzedni', ['wW', 'kS', 'kW'], ['inny-lek', 2, 1, true], ['wW kW kW']],
    ['kilka innych z rzędu, po jednym', ['wW', 'kS', 'kS', 'kW'], ['inny-lek', 3, 1, true], ['wW kW kS kW', 'wW kW kW kW']],
    ['dwa różne inne leki, potem poprzedni: pojedynczej poprawki leku reguły nie przyjmą, więc kolejne zmiany leku', ['wW', 'kS', 'kM', 'kW'], ['zmiana-leku', 2, 3, true], ['wW kS kM zM wW', 'wW zW wS kM zM wW', 'wW zW wS zS wM zM wW']],
    ['inny lek, a potem osobne Włączenie nowego', ['wW', 'kS', 'wS'], ['inny-lek', 0, 1, true], ['wW kW wS', 'wW kW zW wS']],
    ['Zakończenie z innym lekiem', ['wW', 'zS'], ['inny-lek', 0, 1, true], ['wW zW']],
    ['Zakończenie bez leczenia', ['zW', 'wW'], ['bez-leczenia', 0, null, true], ['wW']],
  ])('%s', (_n, uklad, oczekiwany, kroki) => {
    expect(pasek(...uklad)).toEqual(oczekiwany);
    expect(napraw(punkty(...uklad))).toEqual(kroki);
  });

  it('wpisy przed Włączeniem: od najbliższego, po podaniu daty; dalszego jako pierwszego reguły nie przyjmą', () => {
    const ps = punkty('kW', 'kW', 'wW'), reka = (_l, x) => (x.wpis === ps[1].id ? '2026-03-11' : '2026-03-12');
    expect(pasek('kW', 'kW', 'wW')).toEqual(['przed-wlaczeniem', 2, 1, true]);
    expect(napraw(ps, reka)).toEqual(['kW wW kW', 'wW kW kW']);
    expect(D.sprawdzZmiany(stan(ps), [{ rodzaj: 'popraw', id: ps[0].id, dane: { ...ps[0], dateISO: '2026-03-12' } }]).ok).toBe(false);
  });

  it('data taka jak Włączenie: wpis stanie za nim po poprawieniu wcześniejszych, więc pasek przechodzi do nich i nie wraca do dobrej daty', () => {
    const uklady = [['kW 2026-01-10', 'kW 2026-01-15', 'kW 2026-01-20', 'wW 2026-02-10'], ['kW 2026-01-10', 'kW 2026-01-20', 'wW 2026-02-10', 'zW 2026-04-10'], ['kW 2026-01-10', 'kW 2026-02-10', 'wW 2026-02-10']];
    expect(uklady.map((u) => napraw(punkty(...u), () => '2026-02-10'))).toEqual([['kW kW kW wW', 'kW kW kW wW', 'wW kW kW kW'], ['kW kW wW zW', 'wW kW kW zW'], ['wW kW kW']]);
    expect(pasek(...uklady[2])).toEqual(['przed-wlaczeniem', 2, 0, true]);
    // Sam wpis z dnia Włączenia (układ, którego odczyt dziennika nie daje): samo zdanie, bo innej daty nie wolno podpowiedzieć.
    expect(pasek('kW 2026-02-10', 'wW 2026-02-10')).toEqual(['przed-wlaczeniem', 1, 0, false]);
  });

  it('brak daty: Włączenie i Zakończenie; Kontynuacja dopiero, gdy jej daty wymaga naprawa', () => {
    expect([pasek('wW -', 'kW'), pasek('wW', 'zW -')]).toEqual([['brak-daty', 0, null, true], ['brak-daty', 1, null, true]]);
    expect(pasek('wW', 'kW -')).toBe(null);
    expect(pasek('wW', 'kS -')).toEqual(['brak-daty', 1, null, true]);
  });
});

describe('co wolno podpowiedzieć', () => {
  it('różny lek nigdy nie dostaje „Zmień na Kontynuację”, także lek, którego reguły nie rozpoznają', () => {
    for (const [a, b] of ['WS', 'SW', 'WO', 'OW', 'MO']) expect(pasek(`w${a}`, `w${b}`)[0], a + b).toBe('bez-zakonczenia');
  });

  it('drugie wyjście: „Była przerwa” nie w tym samym dniu, „To pomyłka w leku” tylko przy jednym wpisie nowego leku', () => {
    const drugi = (...o) => { const x = D.porzadekZapisu(stan(punkty(...o))); return x.drugi && x.drugi.map((k) => [k.rodzaj, k.dane.type, C.nazwaLeku(k.dane), k.dane.dateISO]); };
    expect(drugi('wW', 'wW')).toEqual([['dodaj', 'end', 'Wegovy', '2026-02-10']]);
    expect(drugi('w-', 'wW')).toEqual([['dodaj', 'end', 'Wegovy', '2026-02-10']]);
    expect(drugi('wW 2026-03-10', 'wW 2026-03-10')).toBe(null);
    expect(drugi('wW', 'kS')).toEqual([['popraw', 'continue', 'Wegovy', '2026-02-10']]);
    expect(drugi('wW', 'kS', 'kS')).toBe(null);
  });

  it('gdy zalecanej naprawy reguły nie przyjmą, pasek daje drugą: Włączenie i starszy wpis innego leku z tego samego dnia', () => {
    const ps = C.ulozListe(punkty('kM 2026-01-05', 'wW 2026-01-05'), null), x = D.porzadekZapisu(stan(ps));
    expect([opis(ps), x.kod, x.naprawa, D.sprawdzZmiany(stan(ps), x.kroki).ok, D.sprawdzZmiany(stan(ps), x.drugi).ok]).toEqual(['wW kM', 'zmiana-leku', 'drugi', false, true]);
  });

  it('dziecko bez wzrostu: pasek pokazuje naprawę, ale liczby zastępczej w krokach nie ma', () => {
    const ps = punkty('wW', 'kS').map((p) => ({ ...p, ageYears: 13 })); ps[1].height = null;
    const x = D.porzadekZapisu(stan(ps));
    expect([x.naprawa, x.kroki.map((k) => k.dane.height), D.sprawdzZmiany(stan(ps), x.kroki).odmowa.kod]).toEqual([true, [null, null], 'brak-wzrostu']);
  });

  it('trzy Włączenia: samo zdanie, bo reguły nie przyjmą żadnej pojedynczej naprawy', () => {
    const x = D.porzadekZapisu(stan(punkty('wW', 'wW', 'wW')));
    expect([x.kod, x.naprawa, x.drugi, x.wlaczenia.length]).toEqual(['drugie-wlaczenie', false, null, 3]);
    expect(pasek('wW', 'wS', 'wM')).toEqual(['bez-zakonczenia', 0, 1, false]);
  });

  it('dawny niepełny zapis: samo zdanie, bo takiego wpisu nie da się poprawić', () => {
    const ps = punkty('wW', 'wW'); ps[1].weight = null;
    const s = stan(ps); s.wpisy[1] = { ...s.wpisy[1], stan: 'migawka' };
    expect(D.porzadekZapisu(s)).toMatchObject({ kod: 'drugie-wlaczenie', naprawa: false });
  });

  it('dwie wersje wpisu mają pierwszeństwo; brakująca wersja wstrzymuje naprawę, gdy sama może usunąć problem', () => {
    const ps = punkty('wW', 'kW', 'wW'), s = stan(ps), wersja = (dane) => ({ dane: { ...ps[2], ...dane }, retracted: false });
    expect(D.porzadekZapisu({ ...s, konflikty: [s.wpisy[2]] })).toBe(null);
    s.wpisy[2] = { ...s.wpisy[2], liscie: [wersja({})], brakuje: [wersja({ type: 'continue' })] };
    expect([D.porzadekZapisu(s), D.zapisUporzadkowany(s)]).toEqual([null, false]);
    s.wpisy[2] = { ...s.wpisy[2], brakuje: [wersja({ weight: 97.5 })] };
    expect(D.porzadekZapisu(s).kod).toBe('drugie-wlaczenie');
    s.wpisy[2] = { ...s.wpisy[2], brakuje: [{ nieznana: true }] };
    expect(D.porzadekZapisu(s)).toBe(null);
  });

  it('„uporządkowany” tylko bez problemów, konfliktów i brakujących wersji', () => {
    const zdrowy = stan(punkty('wW', 'kW', 'zW', 'wS'));
    expect([D.zapisUporzadkowany(zdrowy), D.porzadekZapisu(zdrowy), D.zapisUporzadkowany(stan(punkty('wW', 'wS')))]).toEqual([true, null, false]);
    zdrowy.wpisy[1].brakuje = [{ nieznana: true }];
    expect(D.zapisUporzadkowany(zdrowy)).toBe(false);
  });
});

it('wszystkie układy do czterech wpisów (Wegovy, Saxenda): naprawy się kończą, a bez przycisku zostają tylko leczenia z trzema Włączeniami', () => {
  const tok = ['wW', 'kW', 'zW', 'wS', 'kS', 'zS'], licz = { zdrowe: 0, naprawione: 0, bez: 0 };
  // Wpis sprzed Włączenia trafia w dzień zaraz po nim: każdy w inny.
  const reka = (l, x) => x.a.dateISO.slice(0, 8) + String(10 + l.length - l.findIndex((p) => p.id === x.wpis)).padStart(2, '0');
  (function idz(a) {
    if (a.length) {
      const k = napraw(punkty(...a), reka);
      if (!k.length) licz.zdrowe += 1;
      else if (k.at(-1) !== 'bez przycisku') licz.naprawione += 1;
      else { licz.bez += 1; expect((k.length > 1 ? k.at(-2) : a.join(' ')).match(/w./g).length, a.join(' ')).toBeGreaterThan(2); }
    }
    if (a.length < 4) tok.forEach((x) => idz([...a, x]));
  }([]));
  expect(licz.zdrowe + licz.naprawione + licz.bez).toBe(6 + 36 + 216 + 1296);
  expect(licz.naprawione).toBeGreaterThan(1000);
});
