import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';

// P-GH-DO-KARTY 5b (decyzja właściciela 2026-12-13): odbiornik skoku z Karty pacjenta do DocPro ma własny plik,
// żeby skok do leczenia otyłości działał także bez monitora GH, który etap 5b zdejmuje ze strony.
//
// Tu: miejsce odbiornika i to, co go budzi (jedyny kod napisany przy przenosinach). Reguły samego odbioru wykonują na
// przeniesionych funkcjach gh-obesity-owned-import, gh-startup-restore, skok-gh-rozgloszenie i notatki-pacjenta-integralnosc,
// a skok w przeglądarce bez monitora GH — tests/e2e/otylosc-skok-docpro.spec.mjs (SK-6).

const korzen = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const zrodlo = (n) => fs.readFileSync(path.join(korzen, n), 'utf8');
const ODBIORNIK = zrodlo('vilda_skok_docpro.js');

// Cały plik w oknie bez monitora GH i bez monitora otyłości. Pusty sessionStorage: odbiór kończy się na odczycie wpisu,
// więc liczba odczytów mówi, ile razy odbiornik się obudził.
function strona({ zInit = true, stan = 'complete', hash = '' } = {}) {
  const okno = new EventTarget(), dokument = new EventTarget();
  dokument.readyState = stan;
  const naGotowosc = [], opoznienia = [];
  const odczyty = vi.fn(() => null);
  Object.assign(okno, { sessionStorage: { getItem: odczyty } });
  if (zInit) okno.vildaOnReady = (nazwa, fn, ...reszta) => { naGotowosc.push({ nazwa, fn, reszta }); };
  const zegar = (fn, ms) => { opoznienia.push(ms); fn(); };
  new Function('window', 'document', 'setTimeout', 'location', ODBIORNIK)(okno, dokument, zegar, { hash });
  const zdarzenie = (cel, typ, pola = {}) => {
    opoznienia.length = 0; odczyty.mockClear();
    cel.dispatchEvent(Object.assign(new Event(typ), pola));
    return { opoznienia: opoznienia.slice(), odczyty: odczyty.mock.calls.map(([klucz]) => klucz) };
  };
  return { okno, dokument, naGotowosc, opoznienia, odczyty, zdarzenie };
}
const OBUDZONY = (ms) => ({ opoznienia: [ms], odczyty: ['vilda:gh-jump'] });
const SPI = { opoznienia: [], odczyty: [] };

describe('P-GH-DO-KARTY 5b: odbiornik skoku ma własny plik', () => {
  it('ładuje go tylko DocPro, raz i po transporcie zamiaru; monitor GH go już nie zawiera', () => {
    const skrypty = (strona_) => [...zrodlo(strona_).matchAll(/<script\b[^>]*\bsrc="([^"?]+)[^"]*"/g)].map((m) => m[1]);
    const docpro = skrypty('docpro.html');
    expect(docpro.filter((s) => s === 'vilda_skok_docpro.js')).toHaveLength(1);
    expect(docpro.indexOf('vilda_skok_docpro.js')).toBeGreaterThan(docpro.indexOf('vilda_ui_intents.js'));
    // Każda inna strona: dzieli z powłoką sessionStorage, więc jej odbiornik mógłby zabrać zamiar przed DocPro.
    const inne = fs.readdirSync(korzen).filter((n) => n.endsWith('.html') && n !== 'docpro.html');
    expect(inne).toEqual(expect.arrayContaining(['app.html', 'index.html', 'ustawienia.html']));
    for (const inna of inne) expect(zrodlo(inna), inna).not.toContain('vilda_skok_docpro.js');
    const monitor = zrodlo('gh_therapy_monitor.js');
    for (const slad of ['vilda:gh-jump', 'ghJump', '_consumeGhJump', 'vildaGhJumpConsumeSoon']) {
      expect(monitor, slad).not.toContain(slad);
    }
  });

  it('budzą go start strony, wczytanie pacjenta, zalogowanie, zmiana zakładki na DocPro i wpis z innej ramki', () => {
    const s = strona({ hash: '#/docpro' });
    // Bez warunku „po” (trzeci argument): start zależny od monitora GH nie ruszyłby na stronie bez niego.
    expect(s.naGotowosc.map(({ nazwa, reszta }) => [nazwa, reszta])).toEqual([['gh-jump:consume', []]]);
    expect(s.odczyty, 'przed gotowością strony nic').not.toHaveBeenCalled();
    s.naGotowosc[0].fn();
    expect(s.opoznienia).toEqual([700]);
    expect(s.odczyty).toHaveBeenCalledExactlyOnceWith('vilda:gh-jump');

    expect(s.zdarzenie(s.dokument, 'vilda:patient-loaded')).toEqual(OBUDZONY(350));
    expect(s.zdarzenie(s.dokument, 'vilda:auth-boot-settled')).toEqual(OBUDZONY(700));
    expect(s.zdarzenie(s.okno, 'hashchange')).toEqual(OBUDZONY(700));
    expect(s.zdarzenie(s.okno, 'storage', { key: 'vilda:gh-jump' })).toEqual(OBUDZONY(700));
    expect(s.zdarzenie(s.okno, 'storage', { key: 'ghTherapyPoints' }), 'inne klucze czyta monitor').toEqual(SPI);
    expect(s.zdarzenie(s.okno, 'storage', { key: null }), 'wyczyszczony storage').toEqual(SPI);

    // Karta otwarta nad DocPro: przycisk skoku budzi odbiornik wprost (vilda_cykle_leczenia.js).
    s.opoznienia.length = 0; s.odczyty.mockClear();
    s.okno.vildaGhJumpConsumeSoon();
    expect(s.odczyty).toHaveBeenCalledExactlyOnceWith('vilda:gh-jump');

    const start = strona({ hash: '#/start' });
    expect(start.zdarzenie(start.okno, 'hashchange'), 'inna zakładka').toEqual(SPI);
    expect(start.zdarzenie(start.dokument, 'vilda:patient-loaded'), 'kontrola: ta strona też słucha').toEqual(OBUDZONY(350));
  });

  it('bez vilda_init.js rusza na DOMContentLoaded, a na gotowej stronie od razu', () => {
    const wczesna = strona({ zInit: false, stan: 'loading' });
    expect(wczesna.odczyty).not.toHaveBeenCalled();
    expect(wczesna.zdarzenie(wczesna.dokument, 'DOMContentLoaded')).toEqual(OBUDZONY(700));
    expect(wczesna.zdarzenie(wczesna.dokument, 'DOMContentLoaded'), 'tylko raz').toEqual(SPI);

    const gotowa = strona({ zInit: false });
    expect(gotowa.opoznienia).toEqual([700]);
    expect(gotowa.odczyty).toHaveBeenCalledOnce();
  });

  it('dawny skok do punktu GH idzie do monitora, a bez monitora nic nie robi', () => {
    const poczatek = ODBIORNIK.indexOf('  function _scrollToGhPoint('), koniec = ODBIORNIK.indexOf('  // A GH navigation intent');
    expect(poczatek).toBeGreaterThan(0);
    const okno = {};
    const przewin = new Function('window', ODBIORNIK.slice(poczatek, koniec) + 'return _scrollToGhPoint;')(okno);
    expect(przewin('fikcyjny-punkt')).toBe(false);
    okno.ghTherapyMonitorSkok = vi.fn(() => true);
    expect(przewin('fikcyjny-punkt')).toBe(true);
    expect(okno.ghTherapyMonitorSkok).toHaveBeenCalledExactlyOnceWith('fikcyjny-punkt');
    // Monitor wystawia dojście do wiersza pod tą nazwą.
    expect(zrodlo('gh_therapy_monitor.js')).toContain('window.ghTherapyMonitorSkok = _scrollToGhPoint;');
  });
});
