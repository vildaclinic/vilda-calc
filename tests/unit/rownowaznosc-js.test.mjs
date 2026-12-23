import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { porownaj } from '../../tools/rownowaznosc-js.mjs';

// Narzędzie dowodu równoważności (tools/rownowaznosc-js.mjs, DO9 d): czytelne źródło ma robić dokładnie to samo co
// zminifikowany artefakt. Tu sprawdzamy, że przepuszcza wyłącznie zmianę nazw lokalnych, a każdą zmianę działania
// wykrywa. Bez esbuild (nie jest zależnością repozytorium), więc przykłady mają już wspólny kształt.

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const WZOR = `(function(){"use strict";
  const progi={saxenda:{wiek:6,masa:45,uwaga:function(wiek,masa){const lista=[];return masa!==null&&masa<45&&lista.push("masa <45 kg"),lista}}};
  function dawka(wiersz,indeks=0){const opis=String(wiersz.dose||"").replace(/\\s*mg$/i,"");return opis+\` mg (\${wiersz.label}, \${indeks})\`}
  let suma=0;for(const klucz of Object.keys(progi)){suma+=progi[klucz].wiek}
  try{window.VildaTest=dawka}catch{console.warn(suma)}
})();`;
const zmien = (z, na) => {
  expect(WZOR.split(z).length, `wzór zawiera: ${z}`).toBeGreaterThan(1);
  return WZOR.replaceAll(z, na);
};
const rowne = (b, a = WZOR) => porownaj(a, b).rownowazne;

describe('rownowaznosc-js — przepuszcza tylko to, co nie zmienia działania', () => {
  it('ten sam kod i inne nazwy lokalne (zmienne, parametry, funkcje, zmienna pętli)', () => {
    expect(rowne(WZOR)).toBe(true);
    let b = WZOR;
    for (const [z, na] of [['lista', 'e'], ['wiersz', 'q'], ['indeks', 'w'], ['opis', 'z'], ['suma', 'x'], ['klucz', 'v'], ['dawka', 'D']]) b = b.replaceAll(z, na);
    expect(b).not.toBe(WZOR);
    expect(rowne(b)).toBe(true);
  });

  it('zapisy o tym samym znaczeniu: 60 * 1000, potrójna negacja, tekst w grawisach, klamry wokół jednej instrukcji', () => {
    expect(rowne('f(60000)', 'f(60 * 1000)')).toBe(true);
    expect(rowne('function a(b){return !b}', 'function a(b){return !!!b}')).toBe(true);
    expect(rowne('f("a\\nb")', 'f(`a\nb`)')).toBe(true);
    expect(rowne('if(a)b();else c()', 'if(a){b()}else{c()}')).toBe(true);
    expect(rowne('f({a:a})', 'f({a})')).toBe(true);
  });
});

describe('rownowaznosc-js — wykrywa każdą zmianę działania', () => {
  it.each([
    ['próg liczbowy', 'masa<45', 'masa<46'],
    ['granica nieostra', 'masa<45', 'masa<=45'],
    ['zamiana zmiennych w warunku (wewnątrz funkcji w polu obiektu)', 'masa!==null&&masa<45', 'wiek!==null&&wiek<45'],
    ['zamiana jednej zmiennej', 'masa!==null&&masa<45', 'masa!==null&&wiek<45'],
    ['tekst dla lekarza', '"masa <45 kg"', '"masa ≤45 kg"'],
    ['treść wyrażenia regularnego', '/\\s*mg$/i', '/\\s*mg/i'],
    ['flaga wyrażenia regularnego', '/\\s*mg$/i', '/\\s*mg$/'],
    ['klucz pola', 'wiek:6', 'lata:6'],
    ['odczyt innego pola', 'wiersz.dose', 'wiersz.note'],
    ['tekst w szablonie', ' mg (', ' mcg ('],
    ['kolejność wstawek szablonu', '${wiersz.label}, ${indeks}', '${indeks}, ${wiersz.label}'],
    ['wartość domyślna parametru', 'indeks=0', 'indeks=1'],
    ['nazwa globalna', 'window.VildaTest', 'window.VildaTest2'],
    ['operator', 'suma+=', 'suma-='],
    ['rodzaj deklaracji', 'let suma', 'var suma'],
    ['usunięta instrukcja', 'console.warn(suma)', ''],
    ['odczyt opcjonalny', 'wiersz.dose||', 'wiersz?.dose||'],
  ])('%s', (_opis, z, na) => {
    const wynik = porownaj(WZOR, zmien(z, na));
    expect(wynik.rownowazne).toBe(false);
    expect(wynik.roznice.length).toBeGreaterThan(0);
  });

  it('zmienna zewnętrzna przesłonięta wewnętrzną o tej samej nazwie to inne wiązanie', () => {
    const a = '(function(){const x=1;(function(){const y=2;f(x,y)})()})()';
    expect(rowne('(function(){const a=1;(function(){const b=2;f(a,b)})()})()', a)).toBe(true);
    expect(rowne('(function(){const a=1;(function(){const a=2;f(a,a)})()})()', a)).toBe(false);
  });

  it('dziura w tablicy, brak gałęzi, minus zero', () => {
    expect(rowne('f([a,,b])', 'f([a,b,,])')).toBe(false);
    expect(rowne('if(a)b();', 'if(a)b();else b();')).toBe(false);
    expect(rowne('f(-0)', 'f(0)')).toBe(false);
  });

  it('nieskończoność, NaN i null to trzy różne wartości (granica grupy wieku bez górnego końca)', () => {
    expect(rowne('f(1/0)', 'f(null)')).toBe(false);
    expect(rowne('f(-1/0)', 'f(1/0)')).toBe(false);
    expect(rowne('f(0/0)', 'f(null)')).toBe(false);
    expect(rowne('f(0/0)', 'f(1/0)')).toBe(false);
    expect(rowne('f("null")', 'f(null)')).toBe(false);
  });

  it('klasy: zamiana miejscami i nazwa klasy globalnej', () => {
    const klasy = (ciag) => `(function(){class A{m(){return 1}}class B{m(){return 2}}f(${ciag})})()`;
    expect(rowne(klasy('new A,new B'), klasy('new A,new B').replaceAll('A', 'K'))).toBe(true);
    expect(rowne(klasy('new A,new B'), klasy('new B,new A'))).toBe(false);
    expect(rowne('class A{m(){return 1}}class B{m(){return 2}}f(A)', 'class B{m(){return 1}}class A{m(){return 2}}f(A)')).toBe(false);
  });

  it('szablon z funkcją (String.raw): tekst surowy, także bez wstawek', () => {
    expect(rowne('f(String.raw`a\\nb`)', 'f(String.raw`a\nb`)')).toBe(false);
    expect(rowne('f(String.raw`a\\nb${1}`)', 'f(String.raw`a\nb${1}`)')).toBe(false);
    expect(rowne('f(`a\\nb${c}`)', 'f(`a\nb${c}`)')).toBe(true);
  });

  it('eval i with: błąd zamiast wyniku', () => {
    expect(() => porownaj('(function(){var a=1;eval("");f(a)})()', '(function(){var a=1;eval("");f(a)})()')).toThrow('nie da się porównać');
    expect(() => porownaj('with(a)f(b)', 'with(a)f(b)')).toThrow('nie da się porównać');
  });
});

describe('rownowaznosc-js — polecenie', () => {
  const uruchom = (...arg) => spawnSync(process.execPath, [path.join(ROOT, 'tools/rownowaznosc-js.mjs'), ...arg], { cwd: ROOT, encoding: 'utf8' });

  it('kod 0 dla równoważnych, 1 z miejscem różnicy dla różnych, 2 przy złym użyciu', () => {
    const katalog = fs.mkdtempSync(path.join(os.tmpdir(), 'rownowaznosc-'));
    try {
      const plik = (nazwa, tresc) => { const p = path.join(katalog, nazwa); fs.writeFileSync(p, tresc); return p; };
      const a = plik('a.js', WZOR), b = plik('b.js', WZOR.replaceAll('lista', 'e')), c = plik('c.js', WZOR.replace('masa<45', 'masa<46'));
      expect(uruchom('--bez-minifikacji', a, b)).toMatchObject({ status: 0, stdout: expect.stringContaining('RÓWNOWAŻNE') });
      const rozne = uruchom('--bez-minifikacji', a, c);
      expect(rozne.status).toBe(1);
      expect(rozne.stdout).toMatch(/Literal 45[\s\S]*Literal 46[\s\S]*RÓŻNE/);
      expect(uruchom(a, b).status).toBe(2);
      expect(uruchom('--bez-minifikacji', a, path.join(katalog, 'brak.js')).status).toBe(2);
      expect(uruchom('--esbuild', path.join(katalog, 'brak-esbuild'), a, b).status).toBe(2);
    } finally { fs.rmSync(katalog, { recursive: true, force: true }); }
  });

  it('minifikacja powtarzana do ustalenia się wyniku; bez końca — kod 2', () => {
    const katalog = fs.mkdtempSync(path.join(os.tmpdir(), 'rownowaznosc-'));
    try {
      const plik = (nazwa, tresc, tryb) => { const p = path.join(katalog, nazwa); fs.writeFileSync(p, tresc, { mode: tryb }); return p; };
      // Atrapa minifikatora: jedno przejście skraca zapis o jeden krok, więc dłuższy plik wymaga dwóch.
      const atrapa = (nazwa, krok) => plik(nazwa, `#!${process.execPath}\nlet s=require('fs').readFileSync(0,'utf8');${krok};process.stdout.write(s)\n`, 0o755);
      const a = plik('a.js', 'f(g(g(1)))'), b = plik('b.js', 'f(1)'), c = plik('c.js', 'f(2)');
      const skraca = atrapa('skraca', "s=s.replace('g(1)','1')");
      expect(uruchom('--esbuild', skraca, a, b).status).toBe(0);
      expect(uruchom('--esbuild', skraca, a, c).status).toBe(1);
      const bezKonca = uruchom('--esbuild', atrapa('bez-konca', "s+=';f()'"), b, b);
      expect(bezKonca.status).toBe(2);
      expect(bezKonca.stderr).toContain('nie ustabilizowała');
    } finally { fs.rmSync(katalog, { recursive: true, force: true }); }
  });

  it('plik z gita: <rewizja>:<plik>', () => {
    const rewizja = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();
    expect(uruchom('--bez-minifikacji', `${rewizja}:vilda_schowek.js`, `${rewizja}:vilda_schowek.js`).status).toBe(0);
  });
});
