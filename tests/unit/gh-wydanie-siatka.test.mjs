import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

// P-GH-DO-KARTY, etap 3 — model bloku „Dawka i wydanie leku” w Karcie pacjenta (vilda_gh_wydanie.js) liczy 1:1 jak
// kalkulator DocPro. Test różnicowy: każdy przypadek zamrożonej siatki kalkulatora (tests/fixtures/gh-kalkulator-wzorzec.json,
// generator tests/e2e/gh-kalkulator-siatka.spec.mjs — prawdziwy gh_igf_therapy.js w Chromium) odtwarza te same zdarzenia
// lekarza na modelu: masa, program, preparat, wpis w polu dawki (fokus, wpis, wyjście z pola), liczba dni albo ustalona
// data kontroli. Porównujemy wszystko, co pokazywała karta: pola, etykiety, notki, ostrzeżenie, podsumowanie, linie
// zapotrzebowania, daty kontroli i dni rozpoczęcia, obiekt obliczenia (liczby co do bitu), obliczenie zapisywane w wizycie
// i teksty zaleceń po kopiowaniu (z zamianą znaków dla systemu szpitalnego), z komunikatem dla lekarza.
// Strefa Europe/Warsaw — jak przeglądarka generatora (playwright.config.mjs, timezoneId).

const TZ_PRZED = process.env.TZ;
beforeAll(() => { process.env.TZ = 'Europe/Warsaw'; });
afterAll(() => { if (TZ_PRZED === undefined) delete process.env.TZ; else process.env.TZ = TZ_PRZED; });

const w = {};
loadBrowserScript('vilda_gh_wydanie.js', w);
loadBrowserScript('vilda_schowek.js', w);
const W = w.VildaGhWydanie;
const WZORZEC = JSON.parse(readFileSync(new URL('../fixtures/gh-kalkulator-wzorzec.json', import.meta.url), 'utf8'));
const POLE = { therDailyDose: 'kg', therDailyDoseAbs: 'podawana', therDoseKgPod: 'kgNaPodanie' };
const norm = (t) => String(t == null ? '' : t).replace(/\s+/g, ' ').trim();
const krotka = (d) => `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;

// Identyfikator przypadku: program | lek | masa | dawka | dni (główne) albo data | program | lek | kontrola (daty).
function przypadek(id, glowny) {
  const c = id.split(' | ');
  if (glowny) {
    const [program, lek, masa, d, dni] = c;
    const dawka = d === 'propozycja' ? null : { pole: d.split('=')[0], wartosc: d.split('=')[1] };
    return { program, lek, masa, dawka, dni: dni === 'dni=-' ? '' : dni.slice(4), recznaData: null, dzis: WZORZEC.dzisSiatkiGlownej };
  }
  const [data, program, lek, k] = c;
  const reczna = k.slice('kontrola='.length);
  return { program, lek, masa: '33', dawka: null, dni: '', recznaData: reczna === '-' ? null : reczna,
    dzis: data + 'T09:00:00' + (/-(0[4-9]|10)-/.test(data) ? '+02:00' : '+01:00') };
}

function odtworz(p) {
  const teraz = new Date(p.dzis);
  const s = W.nowy({ program: p.program, lek: p.lek, masa: parseFloat(p.masa) });
  W.przelicz(s);
  if (p.dawka) {
    const pole = POLE[p.dawka.pole];
    W.fokus(s, pole, true); W.wpisz(s, pole, p.dawka.wartosc); W.przelicz(s);
    W.fokus(s, pole, false); W.przelicz(s);
  }
  const wynik = W.przelicz(s);
  return { s, wynik, teraz };
}

function widok(p) {
  const { s, wynik, teraz } = odtworz(p);
  const ngenla = /^Ngenla/.test(p.lek);
  const o90 = W.okres(s, { dni: 90 }, teraz), o180 = W.okres(s, { dni: 180 }, teraz);
  const oW = p.dni ? W.okres(s, { dni: Number(p.dni) }, teraz) : null;
  const oR = p.recznaData ? W.okres(s, { data: p.recznaData }, teraz) : null;
  const msg = wynik.wstrzykiwacz;
  const pod = wynik.podsumowanie;
  const ostrzezenieKopii = W.ostrzezenieKopii(s);
  const kopie = {}, dymki = [];
  for (const [klucz, o] of [['d90', o90], ['d180', o180], ['reczne', oR && !oR.blad ? oR : null]]) {
    if (!o) continue;
    kopie[klucz] = w.VildaSchowek.dlaSystemuSzpitalnego(W.tekstZalecen(s, o));
    dymki.push(ostrzezenieKopii ? { tekst: ostrzezenieKopii, ton: 'blad' } : { tekst: 'Zalecenia zostały skopiowane do schowka.', ton: '' });
  }
  return {
    pola: { mgNaKg: s.pola.kg, podawana: s.pola.podawana, mgNaKgNaPodanie: s.pola.kgNaPodanie, kotwica: s.kotwica,
      etykietaDawki: s.etykietaKg, etykietaPodawanej: s.etykietaPodawanej },
    notki: { dawka: norm(s.notatka), wstrzykiwacz: msg ? norm(msg.tytul + msg.tekst + msg.przyciski.map((b) => b.etykieta).join('')) : '',
      krok: norm(wynik.krok), zaokraglenie: norm(wynik.zaokraglenie), opakowania: norm(wynik.notkaOpakowan) },
    ostrzezenie: wynik.ostrzezenie ? norm(wynik.ostrzezenie) : null,
    podsumowanie: norm(['Pacjent:', pod.glowna].concat(pod.odznaki, pod.notka ? [pod.notka] : []).join(' ')),
    ilosci: { d90: norm(o90.linia.tekst), d180: norm(o180.linia.tekst), wlasne: oW ? [p.dni, norm(oW.linia.tekst)] : null,
      reczne: oR && !oR.blad ? [String(oR.dni), norm(oR.linia.tekst)] : null },
    zalecenia: { rozpoczecie90: ngenla ? o90.tekstRozpoczecia : '', rozpoczecie180: ngenla ? o180.tekstRozpoczecia : '',
      rozpoczecieReczne: ngenla && oR ? oR.tekstRozpoczecia : '',
      przycisk90: `Wydanie leku na 90 dni, proponowana data kontroli (${krotka(o90.dataKontroli)}) – kliknij i skopiuj`,
      przycisk180: `Wydanie leku na 180 dni, proponowana data kontroli (${krotka(o180.dataKontroli)}) – kliknij i skopiuj`,
      przyciskReczny: oR && !oR.blad ? `Wydanie leku na ${oR.dni} dni, ustalona data kontroli (${krotka(oR.dataKontroli)}) – kliknij i skopiuj` : null },
    obliczenie: wynik.obliczenie,
    zapisWizyty: W.obliczenieWizyty(s, wynik, oW),
    kopie, dymki
  };
}

function oczekiwane(z) {
  const { zapisow, ...reszta } = z;
  return reszta;
}

describe('VildaGhWydanie = kalkulator DocPro (siatka kalkulatora)', () => {
  it('model jest gotowy i zna te same programy i preparaty co karta DocPro', () => {
    expect(W.gotowy()).toBe(true);
    const preparaty = Object.fromEntries(W.programy().map((p) => [p, W.preparatyProgramu(p)]));
    expect(preparaty).toEqual(WZORZEC.preparatyProgramow);
  });

  for (const [nazwa, glowny] of [['glowne', true], ['daty', false]]) {
    it(`${nazwa}: każdy przypadek siatki daje ten sam wynik`, () => {
      const ids = Object.keys(WZORZEC[nazwa]);
      expect(ids.length).toBe(glowny ? 570 : 81);
      const roznice = [];
      for (const id of ids) {
        const a = widok(przypadek(id, glowny)), b = oczekiwane(WZORZEC[nazwa][id]);
        for (const klucz of Object.keys(b)) {
          if (JSON.stringify(a[klucz]) !== JSON.stringify(b[klucz])) {
            roznice.push(`${id} → ${klucz}\n  model:   ${JSON.stringify(a[klucz])}\n  wzorzec: ${JSON.stringify(b[klucz])}`);
          }
        }
      }
      expect(roznice.slice(0, 12).join('\n'), `${roznice.length} różnic`).toBe('');
    });
  }

  // Kalkulator bez pacjenta (etap 5b, vilda_gh_wydanie_karta.js, widok „kalkulator”) zaczyna bez masy. Wynik zależy
  // tylko od tego, co wpisano, a nie od kolejności: masa podana później liczy tak samo jak podana na początku.
  it('masa podana po programie i preparacie daje ten sam wynik co masa podana na początku', () => {
    const teraz = new Date(WZORZEC.dzisSiatkiGlownej), roznice = [];
    const wynik = (s) => { W.przelicz(s); return JSON.stringify([s.pola, s.notatka, W.przelicz(s), W.okres(s, { dni: 90 }, teraz)]); };
    for (const program of W.programy()) {
      for (const lek of W.preparatyProgramu(program)) {
        const bez = W.nowy({ program, lek, masa: null });
        expect(W.przelicz(bez).brakMasy, `${program} | ${lek}`).toBe(true);
        for (const masa of [2.5, 12, 33, 40.2, 78]) {
          const pozniej = W.nowy({ program, lek, masa: null });
          W.przelicz(pozniej); W.ustawMase(pozniej, masa);
          if (wynik(pozniej) !== wynik(W.nowy({ program, lek, masa }))) roznice.push(`${program} | ${lek} | ${masa}`);
        }
      }
    }
    expect(roznice).toEqual([]);
  });
});
