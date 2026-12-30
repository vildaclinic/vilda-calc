import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';
import { zaladujZalecenia, zrodloZalecen } from '../support/zalecenia-otylosci.mjs';

// P-OTYLOSC-LEKI-DANE (plan docs/OTYLOSC_DO_KARTY_PLAN.md, etap 3, kroki 2a i 2b; decyzja właściciela DO10, 2026-12-16).
// Tabela czterech leków jest w vilda_otylosc_leki_dane.js, a obesity_therapy.js buduje z niej katalog „Zaleceń”. Do kroku
// 2b tabela miała drugą kopię w obesity_therapy.js; dziś jej treść zamraża TABELA niżej, przepisana z tamtej kopii.
// Druga część porównuje tabelę z liczbami przepisanymi z ChPL (EMA, pobrane 2026-12-23; wersje w ALGORITHMS.md,
// P-OTYLOSC-LEKI-DANE), trzecia — z kopiami częstości, nazw i wieku w innych plikach (kopii nie scalamy — DO10), a
// czwarta sprawdza „Zalecenia” i listę leków monitora bez tabeli albo bez jednego leku. Bez danych pacjentów.

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const czytaj = (plik) => fs.readFileSync(path.join(ROOT, plik), 'utf8');

const DANE = loadBrowserScript('vilda_otylosc_leki_dane.js', {}).VildaOtyloscLekiDane;
const lek = (klucz) => DANE.leki.find((l) => l.klucz === klucz);

// Katalog wykonany z produkcyjnego obesity_therapy.js.
const katalogZalecen = () => zaladujZalecenia().OBESITY_THERAPIES;

// Zamrożona treść tabeli: zmiana słowa, liczby albo kolejności w pliku danych to zmiana kliniczna (AGENTS.md § 3) i wymaga
// świadomej zmiany także tutaj. Wiersze dawek: [etykieta, dawka, uwaga].
const TABELA = [
  { klucz: 'wegovy', nazwa: 'Wegovy (semaglutyd) – s.c. 1×/tydz.', substancja: 'semaglutide',
    substancjaNazwa: 'Semaglutyd (agonista receptora GLP‑1)', czestosc: '1×/tydz.', wiekMinLata: 12, dawki: [
      ['Tyg. 1–4', '0,25 mg', 'dawka początkowa'],
      ['Tyg. 5–8', '0,5 mg', ''],
      ['Tyg. 9–12', '1,0 mg', ''],
      ['Tyg. 13–16', '1,7 mg', ''],
      ['Tyg. 17+', '2,4 mg', 'dawka podtrzymująca'],
      ['Opcjonalnie', '7,2 mg', 'tylko dorośli z wyjściowym BMI ≥30 kg/m², po co najmniej 4 tyg. stosowania dawki 2,4 mg'],
    ] },
  { klucz: 'saxenda', nazwa: 'Saxenda (liraglutyd) – s.c. 1×/dobę', substancja: 'liraglutide',
    substancjaNazwa: 'Liraglutyd (agonista receptora GLP‑1)', czestosc: '1×/dobę', wiekMinLata: 6, dawki: [
      ['Tydz. 1', '0,6 mg / dobę', 'dawka początkowa'],
      ['Tydz. 2', '1,2 mg / dobę', ''],
      ['Tydz. 3', '1,8 mg / dobę', ''],
      ['Tydz. 4', '2,4 mg / dobę', ''],
      ['Tydz. 5+', '3,0 mg / dobę', 'dawka podtrzymująca'],
    ] },
  { klucz: 'mysimba', nazwa: 'Mysimba (naltrekson/bupropion) – p.o.', substancja: 'naltrexone_bupropion',
    substancjaNazwa: 'Naltrekson + bupropion', czestosc: 'wg titracji', wiekMinLata: 18, dawki: [
      ['Tydz. 1', '1 tabl. rano', ''],
      ['Tydz. 2', '1 tabl. rano + 1 tabl. wieczorem', ''],
      ['Tydz. 3', '2 tabl. rano + 1 tabl. wieczorem', ''],
      ['Tydz. 4+', '2 tabl. rano + 2 tabl. wieczorem', 'maks. 4 tabl./dobę'],
    ] },
  { klucz: 'mounjaro', nazwa: 'Mounjaro (tirzepatyd) – s.c. 1×/tydz.', substancja: 'tirzepatide',
    substancjaNazwa: 'Tirzepatyd (agonista receptorów GIP/GLP‑1)', czestosc: '1×/tydz.', wiekMinLata: 18, dawki: [
      ['Tyg. 1–4', '2,5 mg', 'dawka początkowa'],
      ['Tyg. 5–8', '5 mg', ''],
      ['Dalej (w razie potrzeby)', '+2,5 mg co ≥4 tyg.', 'zwiększanie nie częściej niż co 4 tygodnie'],
      ['Podtrzymująco', '5, 10 lub 15 mg', 'maks. 15 mg 1×/tydz.'],
    ] },
].map((l) => ({ ...l, dawki: l.dawki.map(([etykieta, dawka, uwaga]) => ({ etykieta, dawka, uwaga })) }));

// Wersje dokumentów, z którymi porównano tabelę — te same co w tabeli źródeł w ALGORITHMS.md: [data dokumentu, SHA-256].
const WERSJE_CHPL = {
  wegovy: ['26.10.2026', 'dc0cd95ae66bc6a3'],
  saxenda: ['31.07.2025', 'd700a92c3e546ebd'],
  mysimba: ['07.10.2026', '5eb3ba68613ff7b1'],
  mounjaro: ['16.12.2026', '50ce2053f212a5bb'],
};

// Droga podania i źródła stoją w obesity_therapy.js, ale przechodzą przez składanie katalogu.
const EMA = 'https://www.ema.europa.eu/en/';
const DROGA_I_ZRODLA = {
  wegovy: ['s.c.', ['https://www.novonordisk.pl/content/dam/nncorp/pl/pl/pdfs/products/wegovy-chpl.pdf', `${EMA}medicines/human/EPAR/wegovy`]],
  saxenda: ['s.c.', ['https://www.novonordisk.pl/content/dam/nncorp/pl/pl/pdfs/products/saxenda-chpl.pdf', `${EMA}medicines/human/EPAR/saxenda`]],
  mysimba: ['p.o.', [`${EMA}documents/product-information/mysimba-epar-product-information_en.pdf`,
    'https://urpl.gov.pl/pl/produkty-lecznicze/mysimba-naltreksonu-hydrochlorideum-bupropionu-hydrochlorideum']],
  mounjaro: ['s.c.', [`${EMA}documents/product-information/mounjaro-epar-product-information_en.pdf`, `${EMA}medicines/human/EPAR/mounjaro`]],
};

describe('VildaOtyloscLekiDane — treść tabeli i katalog „Zaleceń”, który z niej powstaje', () => {
  it('treść tabeli jest zamrożona: leki, kolejność, nazwy, wiek, częstość i wiersze dawek', () => {
    expect(DANE.leki.map(({ zrodlo: _zrodlo, ...reszta }) => reszta)).toEqual(TABELA);
  });

  it('te same leki w tej samej kolejności, z tymi samymi nazwami, wiekiem, częstością i dawkami', () => {
    const zKatalogu = [];
    for (const [substancja, s] of Object.entries(katalogZalecen())) {
      for (const p of Object.values(s.products)) {
        zKatalogu.push({
          klucz: p.key,
          nazwa: p.label,
          substancja,
          substancjaNazwa: s.substanceLabel,
          czestosc: p.frequency,
          wiekMinLata: s.minAge,
          dawki: p.dosing.escalation.map((w) => ({ etykieta: w.label, dawka: w.dose, uwaga: w.note })),
        });
      }
    }
    const zDanych = DANE.leki.map(({ zrodlo: _zrodlo, ...reszta }) => reszta);
    expect(zKatalogu).toHaveLength(4);
    expect(zDanych).toEqual(zKatalogu);
    expect(zKatalogu).toEqual(TABELA);
  });

  it('kształt katalogu, droga podania i źródła są takie jak przed krokiem 2b', () => {
    for (const [substancja, s] of Object.entries(katalogZalecen())) {
      expect(Object.keys(s), substancja).toEqual(['key', 'substanceLabel', 'minAge', 'products', 'eligibility']);
      expect(s.key).toBe(substancja);
      for (const [klucz, p] of Object.entries(s.products)) {
        expect(Object.keys(p), klucz).toEqual(['key', 'label', 'route', 'frequency', 'dosing', 'info', 'sources']);
        expect(p.key).toBe(klucz);
        expect(Object.keys(p.dosing), klucz).toEqual(['escalation', 'missedDose']);
        for (const w of p.dosing.escalation) expect(Object.keys(w), klucz).toEqual(['label', 'dose', 'note']);
        expect([p.route, p.sources.map((z) => z.url)], klucz).toEqual(DROGA_I_ZRODLA[klucz]);
      }
    }
  });

  it('tabela nie ma w obesity_therapy.js drugiej kopii: żadna nazwa, częstość, etykieta ani dawka nie stoi tam jako osobny tekst', () => {
    const kod = zrodloZalecen().replace(/^\s*\/\/.*$/gm, '');
    for (const l of DANE.leki) {
      for (const tekst of [l.nazwa, l.substancjaNazwa, l.czestosc, ...l.dawki.flatMap((w) => [w.etykieta, w.dawka])]) {
        for (const cudzyslow of ["'", '"', '`']) expect(kod, tekst).not.toContain(cudzyslow + tekst + cudzyslow);
      }
    }
  });

  it('podpowiedzi dawek monitora z danych są takie same jak z katalogu', () => {
    const D = loadBrowserScript('vilda_cykle_leczenia.js', {}).VildaDziennikOtylosci;
    const C = katalogZalecen();
    for (const l of DANE.leki) {
      const p = C[l.substancja].products[l.klucz];
      const wiersze = l.dawki.map((w) => ({ label: w.etykieta, dose: w.dawka, note: w.uwaga }));
      const zDanych = D.podpowiedziDawek(wiersze, l.czestosc);
      expect(zDanych.dawki.length, l.klucz).toBeGreaterThan(0);
      expect(zDanych, l.klucz).toEqual(D.podpowiedziDawek(p.dosing.escalation, p.frequency));
    }
  });

  it('dane są zamrożone, a każdy lek ma źródło z wersją dokumentu', () => {
    expect(DANE.wersja).toBe(1);
    expect(DANE.populacja).toContain('Unia Europejska');
    expect(Object.isFrozen(DANE) && Object.isFrozen(DANE.leki)).toBe(true);
    for (const l of DANE.leki) {
      expect(Object.isFrozen(l) && Object.isFrozen(l.dawki) && l.dawki.every(Object.isFrozen), l.klucz).toBe(true);
      expect(Object.isFrozen(l.zrodlo), l.klucz).toBe(true);
      expect([l.zrodlo.dataDokumentu, l.zrodlo.sha256], l.klucz).toEqual(WERSJE_CHPL[l.klucz]);
      expect(l.zrodlo.pobrano, l.klucz).toBe('2026-12-23');
      expect(l.zrodlo.punkty, l.klucz).toContain('4.2');
      expect(l.zrodlo.url, l.klucz).toContain(`/${l.klucz}-epar-product-information_pl.pdf`);
    }
  });
});

// Liczby przepisane z ChPL, a nie z kodu: [pierwszy tydzień, ostatni tydzień (null = dalej), dawka].
const CHPL_MG = {
  // Wegovy 4.2, Tabela 2: tygodnie 1–4, 5–8, 9–12, 13–16, dawka podtrzymująca 2,4 mg raz na tydzień.
  wegovy: [[1, 4, 0.25], [5, 8, 0.5], [9, 12, 1], [13, 16, 1.7], [17, null, 2.4]],
  // Saxenda 4.2, Tabela 3: po tygodniu na 0,6 / 1,2 / 1,8 / 2,4 mg, dawka podtrzymująca 3,0 mg raz na dobę.
  saxenda: [[1, 1, 0.6], [2, 2, 1.2], [3, 3, 1.8], [4, 4, 2.4], [5, null, 3]],
  // Mounjaro 4.2: 2,5 mg raz w tygodniu, po 4 tygodniach 5 mg; dalej co najmniej 4 tygodnie na każdej dawce.
  mounjaro: [[1, 4, 2.5], [5, 8, 5]],
};
// Mysimba 4.2: tabletki rano i wieczorem w I, II, III oraz IV i następnych tygodniach.
const CHPL_MYSIMBA = [[1, 1, 1, 0], [2, 2, 1, 1], [3, 3, 2, 1], [4, null, 2, 2]];

function tygodnie(etykieta) {
  const m = /^Ty(?:g|dz)\. (\d+)(?:–(\d+)|(\+))?$/.exec(etykieta);
  if (!m) return null;
  return [Number(m[1]), m[3] ? null : Number(m[2] || m[1])];
}
const mg = (dawka) => Number(/^(\d+(?:,\d+)?) mg/.exec(dawka)[1].replace(',', '.'));

describe('VildaOtyloscLekiDane — zgodność z ChPL (pkt 4.1 i 4.2)', () => {
  it.each(Object.entries(CHPL_MG))('%s: tygodnie i miligramy jak w ChPL', (klucz, oczekiwane) => {
    const wiersze = lek(klucz).dawki.filter((w) => tygodnie(w.etykieta));
    expect(wiersze.map((w) => [...tygodnie(w.etykieta), mg(w.dawka)])).toEqual(oczekiwane);
  });

  it('Wegovy: 7,2 mg to osobny, opcjonalny wiersz tylko dla dorosłych z BMI ≥30 po co najmniej 4 tygodniach 2,4 mg', () => {
    const poza = lek('wegovy').dawki.filter((w) => !tygodnie(w.etykieta));
    expect(poza).toHaveLength(1);
    expect(mg(poza[0].dawka)).toBe(7.2);
    for (const warunek of ['tylko dorośli', 'BMI ≥30 kg/m²', 'co najmniej 4 tyg.', '2,4 mg']) {
      expect(poza[0].uwaga).toContain(warunek);
    }
  });

  it('Mysimba: tabletki rano i wieczorem jak w ChPL, najwyżej 4 na dobę', () => {
    const wiersze = lek('mysimba').dawki.map((w) => {
      const rano = /(\d) tabl\. rano/.exec(w.dawka);
      const wieczorem = /(\d) tabl\. wieczorem/.exec(w.dawka);
      return [...tygodnie(w.etykieta), Number(rano[1]), wieczorem ? Number(wieczorem[1]) : 0];
    });
    expect(wiersze).toEqual(CHPL_MYSIMBA);
    expect(lek('mysimba').dawki.at(-1).uwaga).toBe('maks. 4 tabl./dobę');
  });

  it('Mounjaro: zwiększanie o 2,5 mg nie częściej niż co 4 tygodnie, podtrzymująco 5, 10 lub 15 mg, najwyżej 15 mg', () => {
    const [dalej, podtrzymujaco] = lek('mounjaro').dawki.filter((w) => !tygodnie(w.etykieta));
    expect(dalej.dawka).toBe('+2,5 mg co ≥4 tyg.');
    expect(podtrzymujaco.dawka).toBe('5, 10 lub 15 mg');
    expect(podtrzymujaco.uwaga).toContain('maks. 15 mg');
  });

  it('najniższy wiek i częstość jak we wskazaniu kontroli masy ciała', () => {
    expect(DANE.leki.map((l) => [l.klucz, l.wiekMinLata, l.czestosc])).toEqual([
      ['wegovy', 12, '1×/tydz.'],
      ['saxenda', 6, '1×/dobę'],
      ['mysimba', 18, 'wg titracji'],
      ['mounjaro', 18, '1×/tydz.'],
    ]);
  });
});

// Leki na liście monitora w znacznikach docpro.html: [klucz, substancja, nazwa].
const opcjeZeStrony = () => {
  const lista = /<select id="obesityMonDrug"[^>]*>([\s\S]*?)<\/select>/.exec(czytaj('docpro.html'))[1];
  return [...lista.matchAll(/<option value="([^"]+)" data-substance="([^"]*)">([^<]*)<\/option>/g)].map((m) => m.slice(1));
};

describe('VildaOtyloscLekiDane — zgodność z kopiami w innych plikach', () => {
  it('lista leków monitora w docpro.html ma te same klucze, substancje i nazwy', () => {
    expect(opcjeZeStrony()).toEqual(DANE.leki.map((l) => [l.klucz, l.substancjaNazwa, l.nazwa]));
  });

  it('kryteria odpowiedzi: te same leki, najniższy wiek grup i czas dojścia do dawki podtrzymującej', () => {
    const K = loadBrowserScript('obesity_response_criteria.js', {}).ObesityResponseCriteria;
    for (const l of DANE.leki) {
      const kryteria = K.resolveDrug(l.nazwa, l.substancjaNazwa);
      expect(kryteria && kryteria.drugKey, l.klucz).toBe(l.klucz);
      expect(kryteria.substanceKey, l.klucz).toBe(l.substancja);
      expect(Math.min(...kryteria.groups.map((g) => g.ageMin)), l.klucz).toBe(l.wiekMinLata);
      const podtrzymujaca = l.dawki.find((w) => w.uwaga === 'dawka podtrzymująca');
      for (const g of kryteria.groups.filter((x) => x.titrationWeeksNominal != null)) {
        expect(g.titrationWeeksNominal, g.id).toBe(tygodnie(podtrzymujaca.etykieta)[0] - 1);
      }
    }
  });

  it('częstość w Karcie i na osiach czasu jest taka sama; Mysimba bez częstości', () => {
    const doPokazania = (l) => (l.czestosc.startsWith('1×/') ? l.czestosc : '');
    const karta = czytaj('vilda_auth_ui.js');
    const zapis = /var Ko_CZESTOSC = (\{[^}]*\});/.exec(karta);
    expect(zapis, 'Ko_CZESTOSC w vilda_auth_ui.js').not.toBeNull();
    const kopia = new Function(`return ${zapis[1]};`)();
    for (const l of DANE.leki) expect(kopia[l.klucz] || '', l.klucz).toBe(doPokazania(l));

    // Ta sama reguła wzorców stoi w osi czasu Karty (vilda_auth_ui.js) i sejfu (vilda_vault.js).
    const wzor = /return ?(\/liragluty\|saxenda\/\.test\(q\) ?\? ?"[^"]*" ?: ?\/semagluty\|wegovy\|tirzepaty\|mounjaro\/\.test\(q\) ?\? ?"[^"]*" ?: ?"")/;
    for (const plik of ['vilda_auth_ui.js', 'vilda_vault.js']) {
      const regula = wzor.exec(czytaj(plik));
      expect(regula, plik).not.toBeNull();
      const czestosc = new Function('q', `return ${regula[1]};`);
      for (const l of DANE.leki) {
        expect(czestosc(`${l.nazwa} ${l.substancjaNazwa}`.toLowerCase()), `${plik}: ${l.klucz}`).toBe(doPokazania(l));
      }
    }
  });
});

// Mała strona dla funkcji startowej modułu: elementy z docpro.html, które czyta init(), bez działającego DOM-u.
function strona({ dane, wiek = '' } = {}) {
  const element = (value = '') => ({ value, style: {}, dataset: {}, dzieci: [], atrybuty: {}, textContent: '',
    classList: { add() {}, remove() {}, toggle() {} }, addEventListener() {},
    appendChild(d) { this.dzieci.push(d); }, setAttribute(n, v) { this.atrybuty[n] = v; } });
  const elementy = {};
  const dokument = { body: element(), addEventListener() {}, createElement: () => element(),
    getElementById: (id) => (elementy[id] ??= element(id === 'age' ? wiek : '')) };
  const start = [], dziennik = vi.fn();
  const okno = { addEventListener() {}, sessionStorage: { getItem: () => null }, vildaOnReady: (_nazwa, fn) => start.push(fn),
    ...(dane && { VildaOtyloscLekiDane: dane }) };
  // Lista leków monitora: `options` ze znaczników docpro.html, `dzieci` — opcje, które dołożył init().
  const zeStrony = opcjeZeStrony().map(([klucz, substancja, nazwa]) => Object.assign(element(klucz), { textContent: nazwa, atrybuty: { 'data-substance': substancja } }));
  Object.assign(dokument.getElementById('obesityMonDrug'), { options: [element(''), ...zeStrony], textContent: 'lista ze znaczników strony' });
  new Function('window', 'document', 'globalThis', 'setInterval', zrodloZalecen())(okno, dokument, { vildaLogSwallowedCatch: dziennik }, () => 0);
  for (const fn of start) fn();
  return { wynik: elementy.obesityResult.textContent, lista: elementy.obesityMonDrug, zeStrony, substancje: elementy.obesitySubstance, dziennik };
}

describe('„Zalecenia” i tabela leków — start strony, braki i próg wieku', () => {
  it('bez tabeli: brak leków i zapasowych dawek, komunikat o odświeżeniu, lista monitora bez zmian, jeden wpis w dzienniku', () => {
    const { OBESITY_THERAPIES, buildPlan } = zaladujZalecenia({}, { dane: null });
    expect(OBESITY_THERAPIES).toEqual({});
    for (const l of DANE.leki) {
      expect(buildPlan(l.substancja, l.klucz, { ageYears: 40, weightKg: 120, heightCm: 200, bmi: 30 }), l.klucz).toBeNull();
    }
    for (const wiek of ['', '40', '5']) {
      const s = strona({ wiek });
      expect(s.wynik).toContain('Nie wczytano tabeli leków');
      expect(s.wynik).toContain('Odśwież stronę');
      expect(s.substancje.dzieci).toEqual([]);
      expect([s.lista.textContent, s.lista.dzieci]).toEqual(['lista ze znaczników strony', []]);
      expect(s.dziennik).toHaveBeenCalledTimes(1);
      expect(s.dziennik.mock.calls[0][0]).toBe('obesity_therapy.js');
      expect(s.dziennik.mock.calls[0][1].message).toContain('vilda_otylosc_leki_dane.js');
    }
  });

  it('z tabelą: zwykła podpowiedź, cztery leki na obu listach i nic w dzienniku', () => {
    const s = strona({ dane: DANE });
    expect(s.wynik).toContain('Wybierz substancję czynną oraz preparat, aby wygenerować zalecenia.');
    expect(s.substancje.dzieci.map((o) => [o.value, o.textContent])).toEqual(TABELA.map((l) => [l.substancja, l.substancjaNazwa]));
    expect(s.lista.dzieci.map((o) => [o.value, o.textContent, o.atrybuty['data-substance'], o.atrybuty['data-czestosc']]))
      .toEqual(TABELA.map((l) => [l.klucz, l.nazwa, l.substancjaNazwa, l.czestosc]));
    expect(s.lista.dzieci.map((o) => JSON.parse(o.atrybuty['data-dawki'])))
      .toEqual(TABELA.map((l) => l.dawki.map((w) => ({ label: w.etykieta, dose: w.dawka, note: w.uwaga }))));
    expect(s.dziennik).not.toHaveBeenCalled();
  });

  // Na liście monitora lek zostaje: bez jego opcji poprawka wpisu z tym lekiem zapisałaby lek wybrany wcześniej.
  it.each(TABELA.map((l) => [l.klucz, l.substancja]))('bez leku %s w tabeli: nie ma go w „Zaleceniach”, pozostałe bez zmian; lista monitora ma go ze strony, bez dawek', (klucz, substancja) => {
    const ctx = { ageYears: 40, weightKg: 120, heightCm: 200, bmi: 30 };
    const dane = { ...DANE, leki: DANE.leki.filter((l) => l.klucz !== klucz) };
    const pelny = zaladujZalecenia(), niepelny = zaladujZalecenia({}, { dane });
    expect(Object.keys(niepelny.OBESITY_THERAPIES)).toEqual(Object.keys(pelny.OBESITY_THERAPIES).filter((k) => k !== substancja));
    expect(niepelny.buildPlan(substancja, klucz, ctx)).toBeNull();
    for (const l of DANE.leki.filter((x) => x.klucz !== klucz)) {
      expect(niepelny.buildPlan(l.substancja, l.klucz, ctx), l.klucz).toEqual(pelny.buildPlan(l.substancja, l.klucz, ctx));
    }
    const s = strona({ dane });
    expect(s.wynik).toContain('Wybierz substancję czynną oraz preparat');
    expect(s.substancje.dzieci.map((o) => o.value)).toEqual(dane.leki.map((l) => l.substancja));
    expect(s.lista.dzieci.map((o) => [o.value, 'data-dawki' in o.atrybuty])).toEqual([...dane.leki.map((l) => [l.klucz, true]), [klucz, false]]);
    expect(s.lista.dzieci.at(-1)).toBe(s.zeStrony.find((o) => o.value === klucz));
    expect(s.dziennik).toHaveBeenCalledTimes(1);
    expect(s.dziennik.mock.calls[0][1].message).toMatch(new RegExp(`vilda_otylosc_leki_dane\\.js.*: ${klucz}$`));
  });

  // Próg wieku stoi w dwóch miejscach: wiekMinLata w tabeli (podział listy, pytanie o lek poza ChPL) i warunek
  // w eligibility leku (uwagi kwalifikacyjne).
  it.each(TABELA.map((l) => [l.klucz, l.substancja]))('%s: próg wieku z tabeli jest też progiem uwag kwalifikacyjnych', (klucz, substancja) => {
    const { eligibility } = katalogZalecen()[substancja];
    const prog = lek(klucz).wiekMinLata;
    const zaMlody = (ageYears) => eligibility({ ageYears, weightKg: 80, bmi: 32 })
      .some((u) => /nie jest zarejestrowany do leczenia otyłości|nie należy stosować poniżej/.test(u));
    for (const wiek of [0, prog - 1, prog - 0.01]) expect(zaMlody(wiek), `${wiek} l.`).toBe(true);
    for (const wiek of [prog, prog + 0.01, prog + 1, 40]) expect(zaMlody(wiek), `${wiek} l.`).toBe(false);
  });

  it('docpro.html ładuje tabelę raz, bezpośrednio przed obesity_therapy.js, obie z defer; strony z Kartą — raz, bezpośrednio przed vilda_cykle_leczenia.js', () => {
    const skrypty = (html) => [...html.replace(/<!--[\s\S]*?-->/g, '').matchAll(/<script\b([^>]*)\bsrc="([^"?]+)(?:\?v=\d+)?"([^>]*)>/g)]
      .map((m) => [m[2], (m[1] + m[3]).trim()]);
    const docpro = skrypty(czytaj('docpro.html'));
    const nazwy = docpro.map(([plik]) => plik);
    const i = nazwy.indexOf('vilda_otylosc_leki_dane.js');
    expect(docpro.slice(i, i + 2)).toEqual([['vilda_otylosc_leki_dane.js', 'defer'], ['obesity_therapy.js', 'defer']]);
    expect(nazwy.filter((n) => n === 'vilda_otylosc_leki_dane.js' || n === 'obesity_therapy.js')).toHaveLength(2);
    const inne = fs.readdirSync(ROOT).filter((n) => n.endsWith('.html') && n !== 'docpro.html');
    expect(inne).toEqual(expect.arrayContaining(['app.html', 'index.html']));
    for (const n of inne) {
      expect(czytaj(n), n).not.toMatch(/\bsrc=["']obesity_therapy\.js/);
      const strona = skrypty(czytaj(n)), zKarta = strona.findIndex(([plik]) => plik === 'vilda_cykle_leczenia.js');
      expect(strona.filter(([plik]) => plik === 'vilda_otylosc_leki_dane.js'), n).toHaveLength(zKarta < 0 ? 0 : 1);
      if (zKarta >= 0) expect(strona[zKarta - 1], n).toEqual(['vilda_otylosc_leki_dane.js', 'defer']);
    }
    const zDziennikiem = inne.filter((n) => skrypty(czytaj(n)).some(([plik]) => plik === 'vilda_cykle_leczenia.js'));
    expect(zDziennikiem.sort()).toEqual(['app.html', 'index.html', 'kalkulator-klirens.html', 'notatki.html', 'subskrypcja.html', 'terminarz.html', 'ustawienia.html']);
  });
});
