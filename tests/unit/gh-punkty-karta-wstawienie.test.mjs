// P-GH-DO-KARTY krok 5a (decyzje właściciela E5 8–9, 5A 5–6; P-GH-DO-KARTY-5A w docs/clinical/ALGORITHMS.md): skok do
// punktu („Zobacz w Karcie pacjenta”, „↗ Pokaż punkt leczenia”) i „Dodaj punkt GH w Karcie pacjenta” czekają w bloku
// „Punkty leczenia” (vilda_gh_punkty_karta.js) do 20 s. Gdy Karta buduje się od nowa przy wczytanym już module punktów,
// blok rysuje się (renderInto → rysuj), zanim gospodarz wstawi gniazdo do strony — dokończenie skoku albo okna czeka wtedy
// na pierwszą klatkę po wstawieniu (dokonczPoWstawieniu). Test wycina produkcyjne funkcje rysuj i dokonczPoWstawieniu
// z pliku (espree) i wykonuje je w atrapie z kolejką klatek. Scenariusz w przeglądarce: tests/e2e/gh-docpro-tylko-odczyt.spec.mjs
// (Start: „Zobacz”, potem „Dodaj punkt GH”, potem kolejny „Zobacz”).
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { parse } from 'espree';
import { describe, expect, it, vi } from 'vitest';

const ZRODLO = readFileSync(new URL('../../vilda_gh_punkty_karta.js', import.meta.url), 'utf8');
function funkcja(nazwa) {
  const drzewo = parse(ZRODLO, { ecmaVersion: 'latest', range: true }), znalezione = [];
  (function odwiedz(wezel) {
    if (!wezel || typeof wezel !== 'object') return;
    if (wezel.type === 'FunctionDeclaration' && wezel.id?.name === nazwa) znalezione.push(wezel);
    for (const v of Object.values(wezel)) {
      if (Array.isArray(v)) v.forEach(odwiedz); else if (v && typeof v === 'object') odwiedz(v);
    }
  })(drzewo);
  if (znalezione.length !== 1) throw new Error('Niejednoznaczna funkcja: ' + nazwa);
  return ZRODLO.slice(...znalezione[0].range);
}

// Atrapa: klatki w kolejce (nastepnaKlatka), żądania pacjenta sterowane z testu, dokończenia jako szpiedzy.
function srodowisko() {
  const klatki = [], zadania = { skok: false, wsteczny: false }, kolejnosc = [];
  const kontekst = vm.createContext({
    nastepnaKlatka: (f) => { klatki.push(f); return klatki.length; },
    skokCzeka: vi.fn(() => zadania.skok),
    wstecznyPacjenta: vi.fn(() => (zadania.wsteczny ? { pomiar: {} } : null)),
    dokonczSkok: vi.fn(() => { kolejnosc.push('skok'); }),
    dokonczWsteczny: vi.fn(() => { kolejnosc.push('wsteczny'); }),
    rysujBlok: vi.fn(() => { kolejnosc.push('blok'); }),
  });
  for (const nazwa of ['dokonczPoWstawieniu', 'rysuj']) vm.runInContext(funkcja(nazwa), kontekst);
  const blok = (polaczony) => ({ zniszczony: false, czekaNaWstawienie: false, ctx: { patientId: 'fikc-pacjent-1' },
    slot: { isConnected: polaczony } });
  // Jedna klatka: wszystkie zaplanowane do tej chwili (kolejne trafiają do następnej).
  const klatka = () => { const teraz = klatki.splice(0); teraz.forEach((f) => f()); return teraz.length; };
  return { kontekst, klatki, zadania, kolejnosc, blok, klatka };
}

describe('Punkty leczenia GH: skok i „Dodaj punkt wsteczny” po wstawieniu bloku (5a, E5 8–9)', () => {
  it('rysuj: blok, skok, okno, potem dokończenie po wstawieniu — w tej kolejności', () => {
    const s = srodowisko(), c = s.blok(true);
    s.kontekst.rysuj(c);
    expect(s.kolejnosc).toEqual(['blok', 'skok', 'wsteczny']);
    expect(s.klatki).toHaveLength(0);
  });

  it('blok wstawiony do strony albo bez oczekującego żądania — bez klatek i bez dodatkowych dokończeń', () => {
    const s = srodowisko();
    s.zadania.wsteczny = true;
    s.kontekst.dokonczPoWstawieniu(s.blok(true));
    expect(s.klatki).toHaveLength(0);
    s.zadania.wsteczny = false;
    s.kontekst.dokonczPoWstawieniu(s.blok(false));
    expect(s.klatki).toHaveLength(0);
    expect(s.kontekst.dokonczSkok).not.toHaveBeenCalled();
    expect(s.kontekst.dokonczWsteczny).not.toHaveBeenCalled();
  });

  it('„Dodaj punkt wsteczny” przy bloku przed wstawieniem: czeka klatkami, po wstawieniu dokończenie dokładnie raz', () => {
    const s = srodowisko(), c = s.blok(false);
    s.zadania.wsteczny = true;
    s.kontekst.rysuj(c);
    expect(s.kolejnosc).toEqual(['blok', 'skok', 'wsteczny']);
    expect(s.klatki).toHaveLength(1);
    expect(c.czekaNaWstawienie).toBe(true);
    // Kolejne rysowanie w czasie oczekiwania nie zakłada drugiej pętli.
    s.kontekst.rysuj(c);
    expect(s.klatki).toHaveLength(1);
    // Klatka przed wstawieniem — następna klatka, bez dokończenia.
    expect(s.klatka()).toBe(1);
    expect(s.klatki).toHaveLength(1);
    expect(s.kolejnosc).toEqual(['blok', 'skok', 'wsteczny', 'blok', 'skok', 'wsteczny']);
    // Gospodarz wstawia gniazdo — w pierwszej klatce po wstawieniu skok i okno, potem koniec pętli.
    c.slot.isConnected = true;
    expect(s.klatka()).toBe(1);
    expect(s.kolejnosc.slice(6)).toEqual(['skok', 'wsteczny']);
    expect(s.klatki).toHaveLength(0);
    expect(c.czekaNaWstawienie).toBe(false);
  });

  it('skok przy bloku przed wstawieniem: po wstawieniu skok i okno w tej samej klatce', () => {
    const s = srodowisko(), c = s.blok(false);
    s.zadania.skok = true;
    s.kontekst.dokonczPoWstawieniu(c);
    c.slot.isConnected = true;
    s.klatka();
    expect(s.kontekst.dokonczSkok).toHaveBeenCalledTimes(1);
    expect(s.kontekst.dokonczSkok).toHaveBeenCalledWith(c);
    expect(s.kontekst.dokonczWsteczny).toHaveBeenCalledTimes(1);
    expect(s.klatki).toHaveLength(0);
  });

  it('żądanie wygasło (SKOK_MS) albo blok zniszczony przed wstawieniem — pętla kończy się bez dokończenia', () => {
    for (const koniec of ['wygaslo', 'zniszczony']) {
      const s = srodowisko(), c = s.blok(false);
      s.zadania.skok = true;
      s.kontekst.dokonczPoWstawieniu(c);
      s.klatka();
      if (koniec === 'wygaslo') s.zadania.skok = false; else c.zniszczony = true;
      s.klatka();
      expect(s.klatki).toHaveLength(0);
      expect(c.czekaNaWstawienie).toBe(false);
      expect(s.kontekst.dokonczSkok).not.toHaveBeenCalled();
      expect(s.kontekst.dokonczWsteczny).not.toHaveBeenCalled();
    }
  });

  it('błąd w dokończeniu skoku nie blokuje okna „Dodaj punkt wsteczny”', () => {
    const s = srodowisko(), c = s.blok(false);
    s.kontekst.dokonczSkok.mockImplementation(() => { throw new Error('fikcyjny błąd skoku'); });
    s.zadania.wsteczny = true;
    s.kontekst.dokonczPoWstawieniu(c);
    c.slot.isConnected = true;
    expect(() => s.klatka()).not.toThrow();
    expect(s.kontekst.dokonczWsteczny).toHaveBeenCalledTimes(1);
    expect(c.czekaNaWstawienie).toBe(false);
  });
});
