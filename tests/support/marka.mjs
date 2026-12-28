// Nazwa produktu na stronach HTML i w manifest.json: czyste funkcje bez zapisu na dysk (zasady: docs/MARKA.md).
// Rejestr (tools/marka/miejsca.json) wskazuje miejsca po otoczeniu, np. „<title>Notatnik – {{nazwa}}</title>”, nigdy po
// numerze linii. Zwykła spacja we wzorcu pasuje też do twardej spacji, &nbsp; i złamania wiersza.
const ODSTEP = '(?:\\s|&nbsp;|&#160;|&#[xX][aA]0;|\\\\u00[aA]0)+';
const doRegex = (tekst) => tekst.split(/\s+/).map((c) => c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join(ODSTEP);
const ZAPIS = {
  html: (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'),
  json: (t) => JSON.stringify(t).slice(1, -1).replace(/</g, '\\u003c'),
};
const POLA = ['nazwa', 'krotka', 'etykieta', 'program', 'planPro'];
const linia = (tresc, i) => tresc.slice(0, i).split('\n').length;

/** Wartości wszystkich pól. Wystarczy podać „nazwa”: puste pola biorą nazwę, a plan — nazwę z dopiskiem PRO. */
export function wartosciMarki({ wartosci = {} }) {
  const { nazwa } = wartosci;
  const wynik = { nazwa, krotka: nazwa, etykieta: nazwa, program: nazwa, planPro: `${nazwa} PRO`, ...wartosci };
  for (const pole of POLA) {
    if (typeof wynik[pole] !== 'string' || !wynik[pole] || wynik[pole] !== wynik[pole].trim()) throw new Error(`marka.json: pole „${pole}” jest puste albo ma zbędne spacje.`);
  }
  return wynik;
}

/** Każda nazwa, którą aplikacja ma albo miała: po niej rozpoznajemy miejsca i wpisy spoza rejestru. */
function znaneNazwy(marka) {
  const teraz = wartosciMarki(marka);
  return Object.fromEntries(POLA.map((p) => [p, [...new Set([teraz[p], ...(marka.znane?.[p] || [])])].sort((a, b) => b.length - a.length)]));
}

const razPlik = (wpis, plik) => (Object.hasOwn(wpis.pliki, plik) ? wpis.pliki[plik] : 0);

function znajdzMiejsca(tresc, plik, miejsca, znane, bledy) {
  const znalezione = new Map();
  for (const wpis of miejsca) {
    const ile = razPlik(wpis, plik);
    if (!ile) continue;
    const zapis = ZAPIS[wpis.zapis || 'html'];
    const pola = [];
    const wzor = wpis.wzor.split(/(\{\{\w+\}\})/).map((c) => {
      const pole = c.match(/^\{\{(\w+)\}\}$/)?.[1];
      // Odstęp na brzegu fragmentu ma zostać odstępem, więc nie przycinamy.
      if (!pole) return doRegex(c);
      if (!znane[pole]) throw new Error(`miejsca.json: nieznane pole {{${pole}}} we wzorcu „${wpis.wzor}”.`);
      pola.push(pole);
      return `(${znane[pole].map((n) => doRegex(zapis(n))).join('|')})`;
    }).join('');
    const trafienia = [...tresc.matchAll(new RegExp(wzor, 'gd'))];
    if (trafienia.length !== ile) bledy.push(`${plik}: wzorzec „${wpis.wzor}” występuje ${trafienia.length} raz(y), rejestr podaje ${ile}. Popraw tools/marka/miejsca.json albo przywróć tekst.`);
    for (const t of trafienia) pola.forEach((pole, i) => {
      const [a, b] = t.indices[i + 1];
      const stare = znalezione.get(a);
      if (stare && (stare.b !== b || stare.pole !== pole)) bledy.push(`${plik}:${linia(tresc, a)}: dwa wpisy rejestru opisują to samo miejsce inaczej.`);
      znalezione.set(a, { a, b, pole, zapis });
    });
  }
  return [...znalezione.values()].sort((x, y) => x.a - y.a);
}

/** Wystąpienia nazwy widoczne dla czytelnika: bez komentarzy HTML, adresów, identyfikatorów i nazwy operatora (Vilda Clinic). */
export function wystapieniaNazwy(tresc, marka) {
  const czysta = tresc.replace(/<!--[\s\S]*?-->/g, (m) => ' '.repeat(m.length));
  const nazwy = [...new Set(Object.values(znaneNazwy(marka)).flat().flatMap((n) => [n, ZAPIS.html(n), ZAPIS.json(n)]))].sort((a, b) => b.length - a.length);
  const odmiana = nazwy.includes('Vilda') ? '|Vild(?:y|zie|ę|ą|o)' : '';
  const re = new RegExp(`(?:(?<=\\\\[nrt])|(?<![\\p{L}\\p{N}_$.@/-]))(?:${nazwy.map(doRegex).join('|')}${odmiana})(?![\\p{L}\\p{N}_-])(?!${ODSTEP}Clinic)`, 'gu');
  return [...czysta.matchAll(re)].map((m) => ({ a: m.index, b: m.index + m[0].length, tekst: m[0] }));
}

/** Wpisuje nazwę do treści jednego pliku. Zwraca { tresc, bledy }; przy błędach treść jest oryginalna. */
export function wpiszMarke({ plik, tresc, marka, miejsca, wyjatki }) {
  const bledy = [];
  const teraz = wartosciMarki(marka);
  const trafienia = znajdzMiejsca(tresc, plik, miejsca, znaneNazwy(marka), bledy);
  const chronione = [];
  for (const w of wyjatki) {
    const ile = razPlik(w, plik);
    if (!ile) continue;
    const t = [...tresc.matchAll(new RegExp(doRegex(w.tekst), 'g'))];
    if (t.length !== ile) bledy.push(`${plik}: wyjątek „${w.tekst}” występuje ${t.length} raz(y), wyjatki.json podaje ${ile}.`);
    chronione.push(...t.map((m) => ({ a: m.index, b: m.index + m[0].length })));
  }
  for (const t of trafienia) if (chronione.some((c) => t.a < c.b && c.a < t.b)) bledy.push(`${plik}:${linia(tresc, t.a)}: miejsce jest naraz w rejestrze i w wyjątkach.`);
  for (const w of wystapieniaNazwy(tresc, marka)) {
    if ([...trafienia, ...chronione].some((z) => z.a <= w.a && w.b <= z.b)) continue;
    bledy.push(`${plik}:${linia(tresc, w.a)}: nazwa „${w.tekst}” spoza rejestru. Dopisz ją do tools/marka/miejsca.json z otoczeniem, np. ${JSON.stringify(tresc.slice(Math.max(0, w.a - 25), w.b + 10))}, albo do wyjatki.json z powodem.`);
  }
  if (bledy.length) return { tresc, bledy };
  let wynik = '';
  let od = 0;
  for (const { a, b, pole, zapis } of trafienia) {
    const nowa = zapis(teraz[pole]);
    // Ta sama nazwa z twardą spacją zostaje co do bajtu.
    if (new RegExp(`^${doRegex(nowa)}$`).test(tresc.slice(a, b))) continue;
    wynik += tresc.slice(od, a) + nowa;
    od = b;
  }
  return { tresc: wynik + tresc.slice(od), bledy };
}

/** Wszystkie pliki naraz: Map(plik → treść) → { zmiany: Map, bledy }. Jeden błąd oznacza brak jakichkolwiek zmian. */
export function wpiszMarkeWszedzie({ pliki, marka, miejsca, wyjatki }) {
  const bledy = [];
  const zmiany = new Map();
  for (const pole of POLA) if (!marka.znane?.[pole]?.includes(wartosciMarki(marka)[pole])) bledy.push(`marka.json: dopisz „${wartosciMarki(marka)[pole]}” do znane.${pole} (starych nazw nie usuwaj).`);
  for (const w of [...miejsca, ...wyjatki]) for (const p of Object.keys(w.pliki)) if (!pliki.has(p)) bledy.push(`${p}: rejestr wskazuje plik, którego nie ma.`);
  for (const [plik, tresc] of pliki) {
    const w = wpiszMarke({ plik, tresc, marka, miejsca, wyjatki });
    bledy.push(...w.bledy);
    if (w.tresc !== tresc) zmiany.set(plik, w.tresc);
  }
  return bledy.length ? { zmiany: new Map(), bledy } : { zmiany, bledy };
}
