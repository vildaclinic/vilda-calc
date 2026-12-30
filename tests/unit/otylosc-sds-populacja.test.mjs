import { beforeAll, describe, expect, it } from 'vitest';
import { atrapaDokumentu } from '../support/atrapa-dom-lekka.mjs';
import { loadBrowserScript } from '../support/load-browser-script.mjs';
import { modul } from '../support/otylosc-wpisy.mjs';
import { oknoZSilnikiem, zrodlo } from '../support/silnik-bmi.mjs';

// P-OTYLOSC-SDS-POPULACJA: BMI-SDS sekcji „Leczenie otyłości” liczy się na siatce pacjenta, którego Karta jest otwarta (rozpoznanie
// z jego rekordu), a nie pacjenta wczytanego na stronie. PRODUKCYJNE funkcje Karty (Kl_leczenie z vilda_auth_ui.js), sekcja „Wpisy”,
// tabela, kryteria ChPL, moduł rozpoznań i silnik BMI z prawdziwymi tablicami; atrapą jest tylko DOM. Dane wyłącznie FIKCYJNE.
const AUTH = zrodlo('vilda_auth_ui.js');
function fragment(od, doTekstu) {
  const i = AUTH.indexOf(od), j = AUTH.indexOf(doTekstu, i + od.length);
  expect(i, `vilda_auth_ui.js: nie znaleziono ${od}`).toBeGreaterThan(-1);
  expect(j, `vilda_auth_ui.js: nie znaleziono końca po ${od}`).toBeGreaterThan(i);
  return AUTH.slice(i, j);
}
const SAXENDA = { drug: 'Saxenda (liraglutyd) – s.c. 1×/dobę', substance: 'Liraglutyd (agonista receptora GLP‑1)', dose: '3,0 mg / dobę' };
const p = (id, type, dateISO, ageMonths, weight, height) => ({ id, type, dateISO, ageYears: 13, ageMonths, weight, height, ...SAXENDA });
const WPISY = [p('f1', 'start', '2026-06-17', 0, 72, 151), p('f2', 'continue', '2026-11-24', 5, 71, 153)];
const WZROST_BMI = [WPISY[0], p('f2', 'continue', '2026-11-24', 5, 75, 153)];
const KOD_Q90 = { growthReferenceIcd10: 'Q90.9' }, FLAGA = { downSyndrome: true };
const OGOLNA = { wpisy: ['+2,31', '+2,45'], analiza: ['+2,45', '+2,31', '−0,14'], nota: 0 };
const DS = { wpisy: ['+1,29', '+1,52'], analiza: ['+1,52', '+1,29', '−0,23'], nota: 1 };
const NOTA = 'BMI-SDS wg siatki dla zespołu Downa (Zemel 2015)';

let w, Kl_leczenie, Ob_populacja, populacjaStrony;
beforeAll(() => {
  w = oknoZSilnikiem();
  const doc = atrapaDokumentu(), proto = Object.getPrototypeOf(doc.createElement('div'));
  if (!Object.getOwnPropertyDescriptor(proto, 'firstElementChild')) Object.defineProperty(proto, 'firstElementChild', { get() { return this.children[0] || null; } });
  if (!Object.getOwnPropertyDescriptor(proto, 'childNodes')) Object.defineProperty(proto, 'childNodes', { get() { return this.children; } });
  doc.createTextNode = (t) => { const n = doc.createElement('#text'); n.textContent = t; return n; };
  doc.head = doc.documentElement;
  doc.addEventListener = () => {};
  Object.assign(w, { document: doc, setTimeout() {}, clearTimeout() {} });
  loadBrowserScript('vilda_cykle_leczenia.js', w); // + obesity_response_criteria.js (zależność)
  loadBrowserScript('vilda_ds_source.js', w);
  modul(w); // tabela „Wpisów”
  w.VildaPopulacjaPacjenta = () => populacjaStrony; // pacjent wczytany na stronie — ktoś inny niż pacjent Karty
  const kod = [fragment('function e(t,a,n){', 'function un('), fragment('function Tt(', 'function Pl('),
    fragment('function Pl(', '/* P-GH-DO-KARTY 5a (decyzja E5 9'), fragment('function bi(', 'function ro(')].join('\n');
  ({ Kl_leczenie, Ob_populacja } = new Function('i', 'jt', 'Ot', 'oe', `${kod}\nreturn { Kl_leczenie, Ob_populacja };`)(w, () => null, (gdzie, b) => { throw new Error(`${gdzie}: ${b && b.message}`); },
    () => {}));
});

/** Karta pacjenta z polem clinical w rekordzie, gdy na stronie wczytano pacjenta z populacji `strona`. */
function karta(clinical, strona, { punkty = WPISY, ds = w.VildaDsSource, kartoteka } = {}) {
  const modulDs = w.VildaDsSource;
  populacjaStrony = strona;
  w.VildaDsSource = ds;
  try {
    const rekord = { name: 'Fikcyjna Osoba', user: {}, obesityTherapyPoints: punkty, ghTherapyPoints: [], ...(clinical && { clinical }) };
    // showPatientCard liczy populację raz dla całej Karty (P-KARTA-POPULACJA) i podaje ją zakładce „Leczenie”.
    const { tresc, paski } = Kl_leczenie({ patientId: 'pacjent-fikcyjny', populacja: Ob_populacja(rekord, kartoteka), rekord,
      plec: 'F', zaawansowane: {}, siatka: 'OLAF', notatki: [], user: {}, zakladka: '<span></span>', dzis: '2026-11-24' });
    const kafle = Object.fromEntries(tresc.querySelectorAll('.vilda-gha-tile').map((k) => [k.children[0].textContent, k]));
    const sds = (nazwa) => (/bmiSDS (\S+)/.exec(kafle[nazwa].children[2].textContent) || [])[1] || '—';
    const delta = kafle['Odpowiedź (ΔBMI-SDS)'], noty = tresc.querySelectorAll('.vilda-ob-siatka-ds');
    noty.forEach((n) => expect(n.textContent).toBe(NOTA));
    return {
      wpisy: tresc.querySelectorAll('.vdo-item').map((x) => (x.querySelector('.vdo-sds') || { textContent: '—' }).textContent),
      analiza: [sds('Masa przy włączeniu'), sds('Masa ostatnia'), delta ? delta.children[1].textContent : '—'],
      nota: noty.length, ocena: tresc.querySelector('.vilda-oba-vt').textContent, przeglad: tresc.querySelector('.vilda-ko-werdykt').textContent,
      wykres: tresc.querySelectorAll('[data-p]').map((x) => x.getAttribute('data-p')), wezel: tresc,
      pasek: [paski.querySelector('.vilda-kl-pasek-t').textContent, paski.querySelector('.vilda-kl-pasek').title || ''],
    };
  } finally { w.VildaDsSource = modulDs; }
}

describe('P-OTYLOSC-SDS-POPULACJA: siatka BMI-SDS z rekordu pacjenta Karty', () => {
  it.each([
    ['kod Q90.9, wczytany pacjent bez zespołu Downa', KOD_Q90, 'OGOLNA', DS],
    ['zaznaczenie w kartotece, wczytany pacjent bez zespołu Downa', FLAGA, 'OGOLNA', DS],
    ['bez rozpoznania, wczytany pacjent z zespołem Downa', null, 'DS', OGOLNA],
    ['zespół Downa po obu stronach', KOD_Q90, 'DS', DS],
    ['bez rozpoznania po obu stronach', null, 'OGOLNA', OGOLNA],
  ])('%s', (_nazwa, clinical, strona, oczekiwane) => {
    expect(karta(clinical, strona)).toMatchObject(oczekiwane);
  });

  it('zaznaczenie tylko w kartotece: poza trybem wizyty liczy się na siatce DS, w trybie wizyty decyduje pokazana wizyta', () => {
    const kartoteka = (ds, status = 'ready') => ({ profile: { status, data: { clinical: { downSyndrome: ds } } }, snapshots: [{ payload: {} }] });
    w.__VILDA_HOME_GABINET_PREVIEW__ = true;
    try {
      for (const strona of ['OGOLNA', 'DS']) {
        expect(karta(null, strona, { kartoteka: kartoteka(true) })).toMatchObject(DS); // Klirens: bez modułu danych urodzeniowych
        expect(karta(null, strona, { kartoteka: kartoteka(false) })).toMatchObject(OGOLNA);
      }
      let zakres = false;
      w.VildaPerinatalSource = { visitPayload: () => null, usesVisitData: () => zakres, patientCardData: (r) => r.profile.data }; // DocPro
      expect(karta(null, 'OGOLNA', { kartoteka: kartoteka(true) })).toMatchObject(DS); // plan Free
      zakres = true;
      expect(karta(null, 'DS', { kartoteka: kartoteka(true) })).toMatchObject(OGOLNA); // PRO
    } finally { delete w.__VILDA_HOME_GABINET_PREVIEW__; delete w.VildaPerinatalSource; }
  });

  it('pasek nad zakładkami: ΔbmiSDS z siatki DS ma przy sobie jej nazwę, z ogólnej i BMI w % — nie', () => {
    expect(karta(KOD_Q90, 'OGOLNA').pasek).toEqual([expect.stringMatching(/ΔbmiSDS −0,23 \(Zemel\)$/), NOTA]);
    expect(karta(null, 'DS').pasek).toEqual([expect.stringMatching(/ΔbmiSDS −0,14$/), '']);
    const spadek = [WPISY[0], p('f2', 'continue', '2026-11-24', 5, 65, 153)];
    expect(karta(KOD_Q90, 'OGOLNA', { punkty: spadek }).pasek).toEqual([expect.stringMatching(/BMI −\d+,\d%$/), '']);
  });

  it('wykres „Dawka a przebieg leczenia”: ΔBMI-SDS ostatniego punktu z siatki pacjenta Karty', () => {
    const wykres = (clinical, strona) => {
      const { wezel } = karta(clinical, strona);
      wezel.querySelectorAll('[data-p]').find((x) => x.getAttribute('data-p') === 'sds').click();
      return wezel.querySelector('.vilda-oba-chartbox').textContent;
    };
    expect(wykres(KOD_Q90, 'OGOLNA')).toBe(wykres(KOD_Q90, 'DS'));
    expect(wykres(null, 'DS')).toBe(wykres(null, 'OGOLNA'));
    expect(wykres(KOD_Q90, 'DS')).not.toBe(wykres(null, 'OGOLNA'));
  });

  it('Saxenda, BMI +1,5%: bmiSDS na siatce DS spada, na ogólnej rośnie — ocena zależy od rozpoznania pacjenta Karty, nie strony', () => {
    const ODSTAWIC = 'Odpowiedź niewystarczająca — wg ChPL odstawić i ponownie ocenić';
    const KLINICZNA = 'Próg BMI (%) nieosiągnięty, ale bmiSDS spada — ocena kliniczna (ChPL: „BMI lub BMI z-score”)';
    for (const [clinical, strona, tytul] of [[KOD_Q90, 'OGOLNA', KLINICZNA], [KOD_Q90, 'DS', KLINICZNA], [null, 'DS', ODSTAWIC], [null, 'OGOLNA', ODSTAWIC]]) {
      const k = karta(clinical, strona, { punkty: WZROST_BMI });
      expect([k.ocena, k.przeglad.includes(tytul)]).toEqual([tytul, true]);
    }
  });

  it('bez modułu rozpoznań: BMI-SDS nie ma, zamiast liczby z siatki pacjenta strony', () => {
    for (const strona of ['OGOLNA', 'DS']) {
      const k = karta(KOD_Q90, strona, { ds: null });
      expect(k).toMatchObject({ wpisy: ['—', '—'], analiza: ['—', '—', '—'], nota: 0 });
      expect(k.wykres).not.toContain('sds');
      expect(k.wezel.querySelectorAll('.vdo-item').map((x) => /71|72/.test(x.textContent))).toEqual([true, true]); // masa zostaje
    }
  });

  it('Ob_populacja: brak rekordu — bez populacji; rekord bez rozpoznania — ogólna (P-DS-4)', () => {
    expect([null, undefined, 'tekst'].map((r) => Ob_populacja(r))).toEqual([null, null, null]);
    expect([{}, { clinical: {} }, { clinical: { growthReferenceIcd10: 'J45.9' } }, { clinical: KOD_Q90 }, { clinical: FLAGA }].map((r) => Ob_populacja(r))).toEqual(['OGOLNA', 'OGOLNA', 'OGOLNA', 'DS', 'DS']);
  });

  it('„Wpisy” bez populacji w opcjach sekcji: kolumna pusta, nie z pacjenta strony', () => {
    populacjaStrony = 'DS';
    const sds = (nad) => w.VildaDziennikOtylosciUI.sekcja({ patientId: 'pacjent-fikcyjny', stan: w.VildaDziennikOtylosci.zloz([], WPISY), uklad: 'karta', wyjscie: {}, plec: 'F', siatka: 'OLAF', ...nad })
      .querySelectorAll('.vdo-sds').map((x) => x.textContent);
    expect([sds({}), sds({ populacja: 'OGOLNA' }), sds({ populacja: 'DS' })]).toEqual([[], OGOLNA.wpisy, DS.wpisy]);
  });
});
