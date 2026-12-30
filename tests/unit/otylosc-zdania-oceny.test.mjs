import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';
import { atrapaDokumentu } from '../support/atrapa-dom-lekka.mjs';

// P-OTYLOSC-ZDANIA-OCENY (Z40, Z42, Z43, Z44 b, c, e, Z45; przyjęte przez właściciela 2026-12-30): zdania obok oceny w Karcie i w „Postępach”.
// Prawdziwe Kl_leczenie i Ob_dawkaWykresu z vilda_auth_ui.js, scalSerie → analizuj, buildHtml i buildDokument. Dane wyłącznie FIKCYJNE.
// Numery ZO-…: ALGORITHMS.md. Zmienna ZO_WYPISZ=1 wypisuje wartości (do tabeli „było – będzie”).

const korzen = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const AUTH = fs.readFileSync(path.join(korzen, 'vilda_auth_ui.js'), 'utf8');
function fragment(od, doTekstu) {
  const i = AUTH.indexOf(od), j = AUTH.indexOf(doTekstu, i + od.length);
  expect(i, `vilda_auth_ui.js: nie znaleziono ${od}`).toBeGreaterThan(-1);
  expect(j, `vilda_auth_ui.js: nie znaleziono końca po ${od}`).toBeGreaterThan(i);
  return AUTH.slice(i, j);
}
const KOD = [
  fragment('function e(t,a,n){', 'function un('),
  fragment('function Tt(', 'function Pl('),
  fragment('function Pl(', '/* P-GH-DO-KARTY 5a (decyzja E5 9'),
  fragment('function bi(', 'function ro('),
].join('\n');
const doc = atrapaDokumentu(), proto = Object.getPrototypeOf(doc.createElement('div'));
if (!Object.getOwnPropertyDescriptor(proto, 'firstElementChild')) Object.defineProperty(proto, 'firstElementChild', { get() { return this.children[0] || null; } });
if (!Object.getOwnPropertyDescriptor(proto, 'childNodes')) Object.defineProperty(proto, 'childNodes', { get() { return this.children; } });
doc.createTextNode = (t) => { const n = doc.createElement('#text'); n.textContent = t; return n; };
doc.head = doc.documentElement;
const okno = { document: doc }, bledy = [];
loadBrowserScript('vilda_cykle_leczenia.js', okno); // + obesity_response_criteria.js (zależność)
const { Kl_leczenie, Ob_dawkaWykresu } = new Function('i', 'jt', 'Ot', 'oe', `${KOD}\nreturn { Kl_leczenie, Ob_dawkaWykresu };`)(okno, () => null, (g, b) => bledy.push(`${g}: ${b && b.message}`), () => {});
const tekst = (el) => (el ? el.textContent : null);

function karta(punkty, dzis) {
  bledy.length = 0;
  const r = Kl_leczenie({ patientId: 'pacjent-fikcyjny', rekord: { obesityTherapyPoints: punkty }, plec: 'F', zaawansowane: {}, siatka: null, notatki: [], user: {}, zakladka: '<span></span>', dzis: dzis || punkty[punkty.length - 1].dateISO });
  expect(bledy, 'Karta nie zgłasza błędów rysunku').toEqual([]);
  const kafel = (n) => { const k = r.tresc.querySelectorAll('.vilda-ko-k').find((x) => x.textContent === n); return k ? tekst(k.parentNode).slice(n.length) : null; };
  const wynik = { tytul: tekst(r.tresc.querySelector('.vilda-oba-vt')), opis: tekst(r.tresc.querySelector('.vilda-oba-vd')), dawka: kafel('Aktualna dawka'), bmi: kafel('BMI'), calosc: tekst(r.tresc) };
  return wynik;
}

const zCyklami = loadBrowserScript('vilda_postepy_doroslego_wydruk.js', {});
const zloz = (w) => (w == null ? '' : typeof w !== 'object' ? String(w)
  : (Array.isArray(w) ? w : [w.text, w.stack, w.columns, w.content, w.table && w.table.body]).map(zloz).join(' ').replace(/\s+/g, ' '));
function postepy(punkty, wiekMies) {
  const { VildaPostepyDoroslego: P, VildaPostepyDoroslegoUI: U, VildaPostepyDoroslegoWydruk: D } = zCyklami;
  const ser = P.scalSerie({ pomiary: [], punktyLeczenia: punkty });
  const m = P.analizuj({ wiekMies, punktyLeczenia: punkty, pomiary: ser.pomiary.map((c) => ({ ageMonthsTotal: c.wiekMies, weight: c.masa, height: c.wzrost, dateISO: c.dateISO })) });
  const kartka = (wariant) => zloz(D.buildDokument(m, { wariant, pacjent: 'Fikcyjna Osoba', wiekLat: Math.floor(wiekMies / 12), dataWydruku: '2026-12-24' }).content);
  const panel = U.buildHtml(m).replace(/<svg[\s\S]*?<\/svg>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&quot;/g, '"').replace(/\s+/g, ' ');
  return { m, zdanieOceny: m.punktDecyzyjny && m.punktDecyzyjny.zdanieOceny, panel, dokumentacja: kartka('kliniczny'), pacjent: kartka('pacjent') };
}

const LEKI = { saxenda: 'Saxenda (liraglutyd) – s.c. 1×/dobę', wegovy: 'Wegovy (semaglutyd) – s.c. 1×/tydz.', mysimba: 'Mysimba (naltrekson/bupropion) – p.o.', mounjaro: 'Mounjaro (tirzepatyd) – s.c. 1×/tydz.' };
/** Cykl z wpisów [data, dawka, masa, wzrost, typ?]. `wiek` — miesiące przy pierwszym wpisie (styczeń 2026). */
const cykl = (lek, wiek, wpisy) => wpisy.map(([dateISO, dose, weight, height = 165, type], j) => {
  const m = wiek + Number(dateISO.slice(5, 7)) - 1;
  return { id: `zo-${j}`, type: type || (j ? 'continue' : 'start'), dateISO, ageYears: Math.floor(m / 12), ageMonths: m % 12, weight, height, drug: LEKI[lek], substance: '', dose, comment: '' };
});
const L14 = 168, L17 = 204, L17_11 = 215, L40 = 480;
const wypisz = (nr, x) => { if (process.env.ZO_WYPISZ) console.log(`${nr}\t${JSON.stringify(x)}`); };

describe('P-OTYLOSC-ZDANIA-OCENY: przerwa w leczeniu (Z44 b, c, e)', () => {
  it('ZO-1: Mysimba w przerwie przed 16. tygodniem — tytuł jak dotąd, a w opisie zdanie o przerwie', () => {
    const k = karta(cykl('mysimba', L40, [['2026-01-05', '1 tabl.', 100], ['2026-02-02', '4 tabl.', 99], ['2026-03-02', '0 mg', 98]]));
    wypisz('ZO-1', [k.tytul, k.opis, k.dawka]);
    expect(k.tytul).toBe('Przed oknem oceny — oceń po 16 tyg.');
    expect(k.opis).toMatch(/^Obecnie 8\. tydz\. .* Leczenie przerwane we wpisach od 02\.03\.2026\.$/);
    expect(k.dawka).toBe('0 mgod 02.03.2026');
  });

  it.each(['0 mg', 'odstawiono', '0 tabl.'])('ZO-2: „%s” — to samo zdanie dla każdego zapisu przerwy, kafelek bez częstości', (dawka) => {
    const k = karta(cykl('saxenda', L40, [['2026-01-05', '0,6 mg', 100], ['2026-02-02', '3,0 mg', 99], ['2026-05-04', '3,0 mg', 94], ['2026-06-01', dawka, 93]]));
    wypisz('ZO-2', [dawka, k.tytul, k.opis, k.dawka]);
    expect(k.opis.endsWith(' Leczenie przerwane we wpisach od 01.06.2026.'), k.opis).toBe(true);
    expect(k.dawka).not.toContain('×/');
    expect(karta(cykl('saxenda', L40, [['2026-01-05', '0,6 mg', 100], ['2026-02-02', '3,0 mg', 99]])).dawka).toContain('1×/dobę');
  });

  it('ZO-3: wykres nie pokazuje dawki zastąpionej tego samego dnia przez „0 mg”', () => {
    const rysuj = (wpisy) => { const p = cykl('saxenda', L40, wpisy); return p.map((x, j) => Ob_dawkaWykresu(x, j, p)); };
    const start = [['2026-01-05', '0,6 mg', 100], ['2026-02-02', '3,0 mg', 99]];
    expect(rysuj([...start, ['2026-05-04', '3,0 mg', 97], ['2026-05-04', '0 mg', 97]])).toEqual([0.6, 3, null, 0]);
    expect(rysuj([...start, ['2026-05-04', '0 mg', 97], ['2026-05-04', '3,0 mg', 97]])).toEqual([0.6, 3, null, 3]);
    expect(rysuj([...start, ['2026-05-04', '3,0 mg', 97], ['2026-05-04', '', 97]])).toEqual([0.6, 3, 3, null]);
    expect(rysuj([...start, ['2026-05-04', '3,0 mg', 97], ['2026-05-04', '0 mg', 97, 165, 'end']])[2]).toBe(3); // Zakończenie — jak dotąd
    expect(rysuj([...start, ['2026-05-04', '3,0 mg', 97], ['2026-05-05', '0 mg', 97]])).toEqual([0.6, 3, 3, 0]);
  });
});

describe('P-OTYLOSC-ZDANIA-OCENY: dawka większa niż 2,4 mg (Z45)', () => {
  it('ZO-4: zdanie o młodzieży tylko, gdy przy ostatnim wpisie pacjent nie miał 18 lat', () => {
    const wpisy = [['2026-01-05', '0,25 mg', 100], ['2026-04-27', '2,4 mg', 98], ['2026-07-27', '7,2 mg', 94]], zdanie = 'ChPL nie zaleca u młodzieży dawek większych niż 2,4 mg na tydzień.';
    const mlody = karta(cykl('wegovy', L14, wpisy)), dorosly = karta(cykl('wegovy', L17_11, wpisy)), tuzPrzed = karta(cykl('wegovy', 209, wpisy)), rowno18 = karta(cykl('wegovy', 210, wpisy));
    wypisz('ZO-4', [dorosly.tytul, dorosly.opis]);
    expect([mlody, tuzPrzed, rowno18, dorosly].map((k) => k.opis.includes(zdanie))).toEqual([true, true, false, false]);
    expect(dorosly.tytul).toBe(mlody.tytul);
  });
});

describe('P-OTYLOSC-ZDANIA-OCENY: brakujący pomiar i rady po Zakończeniu (Z40)', () => {
  const mys = (kg0, kg, typ) => cykl('mysimba', L40, [['2026-01-05', '1 tabl.', kg0], ['2026-02-02', '4 tabl.', 99], ['2026-06-01', '4 tabl.', kg, 165, typ]]);
  it('ZO-5: brak masy — zdanie po polsku zamiast nazwy z programu; po Zakończeniu bez rady', () => {
    for (const p of [mys(null, 95), mys(100, null)]) {
      const k = karta(p);
      wypisz('ZO-5', [k.tytul, k.opis]);
      expect([k.tytul, k.opis]).toEqual(['Za mało danych do oceny', 'Brakuje masy ciała przy Włączeniu albo na wizycie. Uzupełnij daty wizyt i pomiary w monitorze DocPro.']);
    }
    const po = karta(mys(null, 95, 'end'));
    wypisz('ZO-5 end', [po.tytul, po.opis]);
    expect(po.opis).toContain('Brakuje masy ciała przy Włączeniu albo na wizycie.');
    expect(po.opis).not.toMatch(/Uzupełnij|massPct/);
  });

  it('ZO-6: lek poza wskazaniem — po Zakończeniu bez „Sprawdź lek…”', () => {
    const p = (typ) => cykl('mysimba', L14, [['2026-01-05', '1 tabl.', 100], ['2026-06-01', '4 tabl.', 95, 165, typ]]);
    const trwa = karta(p()), po = karta(p('end'));
    wypisz('ZO-6', [trwa.opis, po.opis]);
    expect(trwa.opis).toContain('Sprawdź lek w punktach terapii (monitor DocPro).');
    expect(po.opis).toContain('ocena automatyczna niedostępna.');
    expect(po.opis).not.toContain('Sprawdź lek');
    const bez = (typ) => p(typ).map((x, j) => (j ? x : { ...x, type: 'continue' }));
    expect(karta(bez()).opis).toContain('Sprawdź lek i punkty terapii');
    expect(karta(bez('end')).opis).not.toContain('Sprawdź lek');
  });

  const WEG = [['2026-01-05', '0,25 mg', 100], ['2026-04-27', '2,4 mg', 99], ['2026-07-27', '2,4 mg', 94]];
  it('ZO-7: w nowszym wpisie jest wzrost, a nie ma masy — Karta nie pisze o braku wzrostu', () => {
    const k = karta(cykl('wegovy', L14, [...WEG, ['2026-08-24', '2,4 mg', null, 166]]));
    wypisz('ZO-7', [k.tytul, k.opis, k.bmi, k.calosc.match(/ostatni wpis bez [^0-9]{5,12}/g)]);
    expect(k.opis).toContain('Ocena z wpisu 27.07.2026 — ostatniego z masą i wzrostem; w nowszych brakuje jednego z nich.');
    expect(k.calosc).toContain(' · ostatni wpis bez masy ciała');
    expect(k.bmi).toContain('brak masy ciała w ostatnim wpisie');
    expect(k.calosc).not.toContain('bez wzrostu');
    const bezWzrostu = karta(cykl('wegovy', L14, [...WEG, ['2026-08-24', '2,4 mg', 93, null]]));
    expect(bezWzrostu.calosc).toContain(' · ostatni wpis bez wzrostu');
  });

  it('ZO-8: niższa dawka i wynik pełnego okresu — nazwany jest ten pomiar, którego brakuje', () => {
    const nizsza = (kg, cm) => karta(cykl('wegovy', L14, [['2026-01-05', '0,25 mg', 100], ['2026-03-30', '1,7 mg', 99], ['2026-09-14', '1,7 mg', kg, cm]]));
    wypisz('ZO-8', [nizsza(null, 166).opis, nizsza(97, null).opis]);
    expect(nizsza(null, 166).opis).toMatch(/zmiany BMI nie da się policzyć, bo ostatni wpis nie ma masy ciała\. .* Uzupełnij ostatni wpis w monitorze DocPro/);
    expect(nizsza(97, null).opis).toMatch(/zmiany BMI nie da się policzyć, bo ostatni wpis nie ma wzrostu\. .* Poproś pacjenta o pomiar wzrostu/);
    const pelny = (kg, cm) => karta(cykl('wegovy', L14, [['2026-01-05', '0,25 mg', 100], ['2026-04-27', '2,4 mg', 99], ['2026-08-24', '1,7 mg', kg, cm], ['2026-09-21', '1,7 mg', 99, 166]]));
    wypisz('ZO-8b', [pelny(null, 166).opis, pelny(97, null).opis]);
    expect(pelny(null, 166).opis).toContain('ale brak pomiaru masy ciała z tego czasu');
    expect(pelny(97, null).opis).toContain('ale brak pomiaru wzrostu z tego czasu');
  });

  it('ZO-9: brak masy na wizycie oceny albo przy Włączeniu — Karta nie prosi o wzrost, który jest', () => {
    const wizyta = (typ) => karta(cykl('wegovy', L14, [WEG[0], WEG[1], ['2026-07-27', '2,4 mg', null, 166, typ]])), start = (typ) => karta(cykl('wegovy', L14, [['2026-01-05', '0,25 mg', null], WEG[1], [...WEG[2], 165, typ]]));
    wypisz('ZO-9', [wizyta().tytul, wizyta().opis, start().tytul, start().opis]);
    expect(wizyta().tytul).toBe('Potrzebna masa ciała do oceny ChPL');
    expect(wizyta().opis).toContain('Ostatni wpis nie ma masy ciała. Uzupełnij go w monitorze DocPro');
    expect(start().tytul).toBe('Potrzebna masa ciała przy Włączeniu do oceny ChPL');
    expect(start().opis).toContain('nie ma masy ciała — brak BMI odniesienia. Uzupełnij Włączenie w monitorze DocPro');
    for (const k of [wizyta('end'), start('end')]) expect(k.opis).not.toMatch(/Uzupełnij/);
  });
});

describe('P-OTYLOSC-ZDANIA-OCENY: „Postępy” i kartka do dokumentacji (Z42, Z43)', () => {
  const SAX = [['2026-01-05', '0,6 mg', 110, 172], ['2026-02-02', '3,0 mg', 109, 173], ['2026-05-04', '3,0 mg', 108, 175]];
  it('ZO-10: Włączenie przed 18. urodzinami — wiek, kryterium i zmiana BMI w %', () => {
    const x = postepy(cykl('saxenda', L17_11, SAX), 219), uwaga = 'Kryterium według wieku przy Włączeniu (17 l.).';
    wypisz('ZO-10', [/BMI dzisiaj.{40}/.exec(x.panel)?.[0], /Dla tego pacjenta.{420}/.exec(x.panel)?.[0], x.dokumentacja.slice(-620)]);
    expect(x.panel).toMatch(/Młodzież 12–17 lat: .* ChPL, pkt 4\.1\. Kryterium według wieku przy Włączeniu \(17 l\.\)\./);
    expect(x.panel).toContain('−1,9 kg/m² (−5,2 %)');
    expect(x.dokumentacja).toContain(uwaga);
    expect(x.dokumentacja).toContain('Młodzież 12–17 lat: leczenie należy przerwać');
    expect(x.dokumentacja).toContain('−1,9 kg/m² (−5,2 %)');
    expect(x.pacjent).not.toMatch(/Kryterium według|Młodzież|kg\/m² \(/);
  });

  it('ZO-11: Włączenie po 18. urodzinach — bez zmian', () => {
    const x = postepy(cykl('saxenda', 216, SAX), 221);
    expect(x.m.uwagaKryterium).toBe('');
    for (const t of [x.panel, x.dokumentacja]) expect(t).not.toMatch(/Kryterium według|Przy Włączeniu pacjent|kg\/m² \(/);
  });

  it('ZO-12: niższa dawka — zdanie o maksymalnej tolerowanej zamiast „Ocena po 12 tyg. … 2,4 mg”', () => {
    const wpisy = [['2026-01-05', '0,25 mg', 100], ['2026-03-30', '1,7 mg', 99], ['2026-08-24', '1,7 mg', 97]];
    const zdanie = 'Jeśli niższa dawka jest maksymalną tolerowaną, ChPL każe ocenić leczenie po 12 tyg. jej stosowania — decyduje lekarz.';
    const x = postepy(cykl('wegovy', L17_11, wpisy), 222);
    wypisz('ZO-12', x.zdanieOceny);
    expect(x.zdanieOceny).toBe(`Punktu oceny wg ChPL nie postawiono: we wpisach nie ma dawki 2,4 mg (ostatnia: 1,7 mg). ${zdanie}`);
    expect(x.dokumentacja).toContain(zdanie);
    // Zmniejszona i brana 12 tygodni: Karta pisze „ocenia lekarz”, więc „Postępy” nie odsyłają do powrotu do 2,4 mg.
    const zmn = postepy(cykl('wegovy', L17_11, [['2026-01-05', '0,25 mg', 100], ['2026-04-27', '2,4 mg', 99], ['2026-05-25', '1,7 mg', 98], ['2026-08-24', '1,7 mg', 97]]), 222);
    wypisz('ZO-12b', zmn.zdanieOceny);
    expect(zmn.zdanieOceny).toBe(`Punktu oceny wg ChPL nie postawiono: dawkę 2,4 mg zmniejszono (ostatnia: 1,7 mg). ${zdanie}`);
    // Przerwa i Zakończenie — bez tego zdania; dorosły na Saxendzie — jak dotąd.
    expect(postepy(cykl('wegovy', L17_11, [...wpisy, ['2026-09-21', '0 mg', 97]]), 223).zdanieOceny).not.toContain(zdanie);
    expect(postepy(cykl('wegovy', L17_11, [wpisy[0], wpisy[1], ['2026-08-24', '1,7 mg', 97, 165, 'end']]), 222).zdanieOceny).not.toContain('Jeśli niższa');
    expect(postepy(cykl('saxenda', L40, [['2026-01-05', '0,6 mg', 100], ['2026-03-30', '1,8 mg', 99], ['2026-08-24', '1,8 mg', 97]]), 487).zdanieOceny).toMatch(/Ocena po 12 tyg\. stosowania dawki 3,0 mg\.$/);
  });

  it('ZO-13: Mysimba i Mounjaro włączone przed 18. urodzinami — dlaczego nie ma kryterium', () => {
    for (const lek of ['mysimba', 'mounjaro']) {
      const x = postepy(cykl(lek, L17, [['2026-01-05', '1', 100], ['2026-08-24', '2', 95]]), 220), zdanie = 'Przy Włączeniu pacjent miał 17 l., poza wskazaniem ChPL w otyłości — kryterium nie podano.';
      wypisz('ZO-13', [x.m.punktDecyzyjny, /Dla tego pacjenta.{200}/.exec(x.panel)?.[0]]);
      expect(x.m.punktDecyzyjny).toBeNull();
      expect(x.panel).toContain(zdanie);
      expect(x.dokumentacja).toContain(zdanie);
      expect(x.pacjent).not.toContain('poza wskazaniem');
    }
  });

  it('ZO-14: cykl bez Włączenia — wiek z pierwszego wpisu, jak w Karcie; Włączenie bez wieku — jak dotąd', () => {
    const p = cykl('saxenda', L17_11, SAX).map((x, j) => (j ? x : { ...x, type: 'continue' }));
    const x = postepy(p, 219);
    wypisz('ZO-14', [x.m.punktDecyzyjny.progPct, x.m.punktDecyzyjny.metryka, x.m.uwagaKryterium]);
    expect(x.m.punktDecyzyjny).toMatchObject({ progPct: 4, metryka: 'bmiPctOrZscore' });
    expect(karta(p).calosc).toContain('Saxenda 12–17 l.');
    expect(x.panel).toContain('Kryterium według wieku w pierwszym wpisie cyklu (17 l.).');
    const bez = cykl('saxenda', L17_11, SAX);
    Object.assign(bez[0], { ageYears: 0, ageMonths: 0 });
    expect(postepy(bez, 219).m).toMatchObject({ punktDecyzyjny: { progPct: 5 }, uwagaKryterium: '' });
  });
});
