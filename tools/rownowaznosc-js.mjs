// Dowód równoważności dwóch plików JS: czy czytelne źródło robi dokładnie to samo co zminifikowany artefakt.
//
//   node tools/rownowaznosc-js.mjs --esbuild <ścieżka do esbuild> <A> <B>
//   node tools/rownowaznosc-js.mjs --bez-minifikacji <A.min.js> <B.min.js>
//
// <A> i <B> to plik albo <rewizja>:<plik> z gita (np. b25896637:obesity_therapy.js). Kod wyjścia: 0 — równoważne,
// 1 — różne (wypisuje pierwsze różnice), 2 — brak wyniku: złe użycie albo błąd (brak pliku, rewizji lub esbuild, błąd
// składni, kod nie do porównania).
//
// Oba pliki przechodzą przez ten sam `esbuild --minify`, a potem porównywane są ich drzewa składni: struktura, literały
// (także treść wyrażeń regularnych) i operatory muszą być identyczne, a każdy identyfikator musi wskazywać to samo
// wiązanie (deklarację). Nazwy lokalne mogą się różnić; nazwy globalne, klucze właściwości i etykiety — nie.
// Granice: komentarze, nazwy funkcji widoczne w stosie błędów i `Function.name` nie są porównywane. Bezpośredni `eval` i
// `with` kończą się błędem, bo nazw nie da się tam powiązać z deklaracjami. Wynik nie jest dowodem dla lokalnej zmiennej
// o nazwie `arguments` ani dla różnic, które usuwa sam esbuild (np. odczyt zmiennej przed jej deklaracją).
// Skrót `{__proto__}` i zapis `{__proto__: __proto__}` są uznawane za to samo. `--bez-minifikacji` zakłada tryb ścisły.
//
// esbuild NIE jest zależnością repozytorium (decyzja właściciela: D5 planu GH, DO9 b planu otyłości) — instaluje się go
// w katalogu roboczym poza repozytorium. Parser i analiza zakresów pochodzą z eslint, który w repozytorium już jest.
// Opis użycia i wyniki: docs/ZRODLA_ARTEFAKTOW.md. Test: tests/unit/rownowaznosc-js.test.mjs.

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const zEslint = createRequire(createRequire(import.meta.url).resolve('eslint/package.json'));
const { parse } = zEslint('espree');
const { analyze } = zEslint('eslint-scope');

const czyWezel = (x) => Boolean(x) && typeof x === 'object' && typeof x.type === 'string';
const POMIJANE = new Set(['type', 'start', 'end', 'range', 'loc', 'raw', 'name', 'regex', 'bigint', 'operator', 'kind',
  'shorthand', 'directive']);
// `value` bywa wartością literału (pisana osobno) albo węzłem: wartość pola obiektu, metoda klasy.
const klucze = (wezel) => Object.keys(wezel).filter((k) => !POMIJANE.has(k) && (k !== 'value' || czyWezel(wezel.value))).sort();

const liczba = (n) => n.type === 'Literal' && typeof n.value === 'number';
const DZIALANIA = { '+': (a, b) => a + b, '-': (a, b) => a - b, '*': (a, b) => a * b, '/': (a, b) => a / b };
const negacja = (n) => n && n.type === 'UnaryExpression' && n.operator === '!';

// Zapisy o tym samym znaczeniu, które różne wersje minifikatora i ręczne poprawki artefaktu zostawiają w różnej postaci.
function ujednolic(wezel) {
  // Funkcja przed szablonem (np. String.raw) widzi tekst sprzed zamiany \n na znak nowej linii.
  if (wezel.type === 'TaggedTemplateExpression') for (const q of wezel.quasi.quasis) q.surowy = q.value.raw;
  for (const k of Object.keys(wezel)) {
    const x = wezel[k];
    if (Array.isArray(x)) wezel[k] = x.map((y) => (czyWezel(y) ? ujednolic(y) : y));
    else if (czyWezel(x)) wezel[k] = ujednolic(x);
  }
  // 60 * 1000 = 60000
  if (wezel.type === 'BinaryExpression' && DZIALANIA[wezel.operator] && liczba(wezel.left) && liczba(wezel.right)) {
    return { type: 'Literal', value: DZIALANIA[wezel.operator](wezel.left.value, wezel.right.value) };
  }
  // !!!x = !x
  if (negacja(wezel) && negacja(wezel.argument) && negacja(wezel.argument.argument)) return wezel.argument.argument;
  // `tekst` bez wstawek = "tekst"
  if (wezel.type === 'TemplateLiteral' && wezel.expressions.length === 0 && !('surowy' in wezel.quasis[0])) return { type: 'Literal', value: wezel.quasis[0].value.cooked };
  // if (a) { b } = if (a) b
  if (wezel.type === 'IfStatement') {
    for (const k of ['consequent', 'alternate']) {
      const x = wezel[k];
      if (x && x.type === 'BlockStatement' && x.body.length === 1 && !deklaracja(x.body[0])) wezel[k] = x.body[0];
    }
  }
  return wezel;
}
const deklaracja = (n) => n.type === 'VariableDeclaration' || n.type === 'FunctionDeclaration' || n.type === 'ClassDeclaration';

function odwiedz(wezel, robota) {
  robota(wezel);
  for (const k of klucze(wezel)) {
    for (const x of Array.isArray(wezel[k]) ? wezel[k] : [wezel[k]]) if (czyWezel(x)) odwiedz(x, robota);
  }
}

/** Kod jako ciąg znaczników, w którym nazwy lokalne zastąpiono numerami deklaracji. */
export function znaczniki(kod) {
  const drzewo = parse(kod, { ecmaVersion: 'latest', sourceType: 'script', range: true });
  const wiazania = new Map(); // Identifier → zmienna z analizy zakresów
  const globalne = new Set(); // Identifier w deklaracji globalnej
  for (const zakres of analyze(drzewo, { ecmaVersion: 2022, sourceType: 'script' }).scopes) {
    for (const zmienna of zakres.variables) {
      if (!zmienna.identifiers.length) continue; // `arguments` — dosłownie
      if (zakres.type === 'global') for (const id of zmienna.identifiers) globalne.add(id);
      // Klasa ma tę samą nazwę w dwóch zakresach (na zewnątrz i w sobie) — to jedno wiązanie.
      const [pierwszy] = zmienna.identifiers;
      if (globalne.has(pierwszy)) continue; // nazwy globalne — dosłownie
      const wiazanie = wiazania.get(pierwszy) ?? zmienna;
      for (const id of zmienna.identifiers) wiazania.set(id, wiazanie);
      for (const odwolanie of zmienna.references) wiazania.set(odwolanie.identifier, wiazanie);
    }
  }
  const korzen = ujednolic(drzewo);
  const numery = new Map();
  odwiedz(korzen, (n) => {
    if (n.type === 'WithStatement' || (n.type === 'CallExpression' && n.callee.type === 'Identifier' && n.callee.name === 'eval')) {
      throw new Error('eval albo with — nie da się porównać');
    }
    const zmienna = n.type === 'Identifier' ? wiazania.get(n) : null;
    if (zmienna && !numery.has(zmienna)) numery.set(zmienna, numery.size);
  });

  const wynik = [];
  (function pisz(n) {
    wynik.push(n.type);
    if (n.type === 'Identifier' || n.type === 'PrivateIdentifier') {
      const zmienna = wiazania.get(n);
      if (zmienna && !numery.has(zmienna)) throw new Error(`identyfikator bez numeru: ${n.name}`); // luka w przejściu drzewa
      wynik.push(zmienna ? '#' + numery.get(zmienna) : '$' + n.name);
    } else if (n.type === 'Literal') {
      if (n.regex) wynik.push(`/${n.regex.pattern}/${n.regex.flags}`);
      else if (n.bigint != null) wynik.push(`${n.bigint}n`);
      else if (typeof n.value === 'number') wynik.push(Object.is(n.value, -0) ? '-0' : String(n.value)); // także Infinity i NaN
      else wynik.push(JSON.stringify(n.value));
    } else if (n.type === 'TemplateElement') {
      wynik.push(JSON.stringify(n.value.cooked));
    }
    if (n.operator) wynik.push(n.operator);
    if (n.kind) wynik.push(n.kind);
    for (const k of klucze(n)) {
      const x = n[k];
      if (Array.isArray(x)) {
        wynik.push(k + '[');
        for (const y of x) { if (czyWezel(y)) pisz(y); else wynik.push(String(y)); } // null — dziura w tablicy
        wynik.push(']');
      } else if (czyWezel(x)) { wynik.push(k + ':'); pisz(x); }
      else wynik.push(`${k}=${x}`);
    }
  })(korzen);
  return wynik;
}

/** Porównanie dwóch kodów po minifikacji. `roznice` — do `limit` pierwszych miejsc z otoczeniem. */
export function porownaj(kodA, kodB, limit = 5) {
  const a = znaczniki(kodA), b = znaczniki(kodB), roznice = [];
  for (let i = 0; i < Math.max(a.length, b.length) && roznice.length < limit; i += 1) {
    if (a[i] === b[i]) continue;
    const okno = (t) => t.slice(Math.max(0, i - 12), i + 6).join(' ');
    roznice.push({ miejsce: i, a: okno(a), b: okno(b) });
    if (a.length !== b.length) break; // po wstawieniu albo usunięciu reszta jest przesunięta — dalsze miejsca nic nie mówią
  }
  return { rownowazne: roznice.length === 0, znacznikow: a.length, roznice };
}

function wczytaj(wskazanie) {
  if (fs.existsSync(wskazanie)) return fs.readFileSync(wskazanie, 'utf8');
  if (/^[\w@][\w.@^~{}/-]*:[^:]+$/.test(wskazanie)) return execFileSync('git', ['show', wskazanie], { encoding: 'utf8', maxBuffer: 1 << 28 });
  throw new Error(`nie ma pliku ani rewizji: ${wskazanie}`);
}

function uruchom(argumenty) {
  const [tryb, ...reszta] = argumenty;
  const esbuild = tryb === '--esbuild' ? reszta.shift() : null;
  if ((!esbuild && tryb !== '--bez-minifikacji') || reszta.length !== 2) {
    console.error('Użycie: node tools/rownowaznosc-js.mjs --esbuild <ścieżka do esbuild> <A> <B>\n'
      + '        node tools/rownowaznosc-js.mjs --bez-minifikacji <A.min.js> <B.min.js>\n'
      + '<A> i <B>: plik albo <rewizja>:<plik>');
    return 2;
  }
  // Artefakt przeszedł już kiedyś przez minifikację, a drugie przejście potrafi skrócić to, co pierwsze dopiero odsłoniło
  // (np. stała wstawiona w warunek). Dlatego oba pliki minifikujemy do skutku — aż kolejne przejście zmienia najwyżej
  // nazwy lokalne (te esbuild potrafi zamieniać miejscami bez końca).
  const minifikuj = (kod) => {
    if (!esbuild) return kod;
    let poprzednie = null;
    for (let i = 0; i < 20; i += 1) {
      kod = execFileSync(esbuild, ['--minify', '--charset=utf8', '--loader=js'], { input: kod, encoding: 'utf8', maxBuffer: 1 << 28 });
      const biezace = znaczniki(kod).join('\n');
      if (biezace === poprzednie) return kod;
      poprzednie = biezace;
    }
    throw new Error('minifikacja się nie ustabilizowała');
  };
  const wynik = porownaj(...reszta.map((w) => minifikuj(wczytaj(w))));
  for (const r of wynik.roznice) console.log(`Różnica przy znaczniku ${r.miejsce}\n  A: ${r.a}\n  B: ${r.b}`);
  console.log(wynik.rownowazne ? `RÓWNOWAŻNE (${wynik.znacznikow} znaczników)` : 'RÓŻNE');
  return wynik.rownowazne ? 0 : 1;
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { process.exitCode = uruchom(process.argv.slice(2)); } catch (blad) { console.error(blad.message); process.exitCode = 2; }
}
