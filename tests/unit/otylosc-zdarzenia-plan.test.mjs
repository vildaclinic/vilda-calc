// Zdarzenia przebiegu z Karty (P-OTYLOSC-DO-KARTY, etap 5, PR 5a): plan zmiany leku, sprawdzenie obu wpisów, powtórka i wiek.
// PRODUKCYJNE funkcje dziennika i reguł cykli; przełącznik włączony podmianą jednej linii. Dane wyłącznie FIKCYJNE.
import { describe, expect, it } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';
import { wlaczZdarzenia } from '../support/przelacznik-zdarzen-otylosci.mjs';

const D = wlaczZdarzenia({}), okno = {};
loadBrowserScript('vilda_cykle_leczenia.js', okno);
const DZIS = okno.VildaDziennikOtylosci; // przełącznik tak jak w aplikacji
const PID = 'fikcyjny-pacjent-1', WIZYTA = { visitId: '11111111-1111-4111-8111-111111111111', clinicalDateISO: '2026-12-10' };
const WEG = { drug: 'Wegovy (semaglutyd) – s.c. 1×/tydz.', substance: 'Semaglutyd', dose: '1 mg / tydz.' };
const MOU = { drug: 'Mounjaro (tirzepatyd) – s.c. 1×/tydz.', substance: 'Tirzepatyd', dose: '2,5 mg / tydz.' };
const LISTA = [
  { id: 'm1', type: 'start', dateISO: '2026-01-10', ageYears: 13, ageMonths: 3, weight: 95, height: 163, ...WEG },
  { id: 'm2', type: 'continue', dateISO: '2026-05-10', ageYears: 13, ageMonths: 7, weight: 92, height: 164, ...WEG }];
const dane = (type, nad = {}) => ({ type, dateISO: '2026-12-10', ageYears: 14, ageMonths: 2, weight: 90, height: 165, weightSource: 'gabinet', heightSource: 'gabinet', ...WEG, ...nad });
const ZMIANA = [{ dane: dane('end'), zWizyty: true, cykl: 1 }, { dane: dane('start', MOU), zWizyty: true, cykl: 2 }];
const stan = D.zloz([], LISTA), notatki = (wersje) => wersje.map((v) => D.zakoduj(PID, v));

describe('plan zmiany leku', () => {
  const plan = D.planZdarzenia(stan, PID, ZMIANA, { wizyta: WIZYTA, teraz: new Date('2026-12-10T10:00:00Z') });

  it('jeden plan: dawne punkty raz, Zakończenie, Włączenie o 1 ms później; to samo oznaczenie wizyty', () => {
    expect(plan.wersje.map((v) => [v.op, v.dane.type])).toEqual([['migracja', 'start'], ['migracja', 'continue'], ['zapis', 'end'], ['zapis', 'start']]);
    expect(new Set(plan.wersje.map((v) => v.id)).size).toBe(4);
    expect(plan.entryIds).toEqual(plan.wersje.slice(2).map((v) => v.id));
    expect(plan.wersje.slice(2).map((v) => [v.createdAtISO, v.wizyta])).toEqual(['000', '001'].map((ms) => [`2026-12-10T10:00:00.${ms}Z`, { ...WIZYTA, pomiar: true }]));
    const po = D.zloz(notatki(plan.wersje).reverse(), LISTA);
    expect(po.punkty.map((p) => [p.type, p.dateISO, p.drug.split(' ')[0]])).toEqual([
      ['start', '2026-01-10', 'Wegovy'], ['continue', '2026-05-10', 'Wegovy'], ['end', '2026-12-10', 'Wegovy'], ['start', '2026-12-10', 'Mounjaro']]);
  });

  /** Wpis zapisany wcześniej tego samego dnia (numer z chwilą, jak w aplikacji). */
  const wczesniej = (d) => D.planNowego(D.zloz([], []), PID, d, { id: D.nowyId(Date.now() - 60e3), teraz: new Date(Date.now() - 60e3), wizyta: { ...WIZYTA, pomiar: true } });
  it('cykl zaczęty w dniu zmiany leku, także Kontynuacją bez leku: zgoda i zawsze ta sama kolejność', () => {
    const BEZ = { drug: '', substance: '' };
    for (const [pierwszy, koniec] of [[dane('start'), {}], [dane('continue'), {}], [dane('continue', BEZ), BEZ]]) {
      const juz = notatki(wczesniej(pierwszy).wersje), teraz = D.zloz(juz, []);
      const zmiana = [{ dane: dane('end', koniec), zWizyty: true, cykl: 1 }, { dane: dane('start', MOU), zWizyty: true, cykl: 2 }];
      expect(D.sprawdzZdarzenie(teraz, zmiana)).toEqual({ ok: true });
      for (let i = 0; i < 40; i++) { // końcówka numeru jest losowa
        const p = D.planZdarzenia(teraz, PID, zmiana, { wizyta: WIZYTA }), n = [...notatki(p.wersje), ...juz].reverse(), po = D.zloz(n, []);
        expect(D.sprawdzZdarzenie(teraz, zmiana, p.entryIds)).toEqual({ ok: true });
        expect(po.punkty.map((x) => x.type)).toEqual([pierwszy.type, 'end', 'start']);
        expect(po.punkty.slice(1).map((x) => x.id)).toEqual(p.entryIds);
        // Szczegóły wizyty i ostrzeżenie przed Koszem mają tę samą kolejność.
        expect(D.pozycjeWizyty(n, WIZYTA.visitId).slice(1).map((x) => x.entryId)).toEqual(p.entryIds);
        expect(D.wpisyWizyty(po, WIZYTA.visitId).slice(1).map((x) => x.entryId)).toEqual(p.entryIds);
      }
    }
  });

  it('pomiar od pacjenta: oznaczenie wizyty bez „pomiar”', () => {
    const p = D.planZdarzenia(stan, PID, [{ dane: dane('end', { weightSource: 'pacjent', height: null }) }], { wizyta: WIZYTA });
    expect(p.wersje.at(-1).wizyta).toEqual(WIZYTA);
  });

  it('inna kolejność, dwa takie same, trzy albo żadnego: bez planu', () => {
    const w = (...rodzaje) => D.planZdarzenia(stan, PID, rodzaje.map((r) => ({ dane: dane(r) })), {});
    for (const zly of [w('start', 'end'), w('end', 'end'), w('end', 'start', 'end'), w()]) expect(zly).toMatchObject({ ok: false, bledy: ['zla-kolejnosc'] });
    expect(w('continue')).toMatchObject({ ok: false, bledy: ['rodzaj'] }); // zwykła Kontynuacja ma własną drogę
    expect(D.planZdarzenia(stan, PID, [{ dane: dane('continue'), bezWlaczenia: true }], {}).ok).toBe(true);
  });

  it('sprawdza oba przed zapisem: zły tylko drugi też zatrzymuje', () => {
    expect(D.sprawdzZdarzenie(stan, ZMIANA)).toEqual({ ok: true });
    const bezWzrostu = [ZMIANA[0], { dane: dane('start', { ...MOU, height: null }) }];
    expect(D.sprawdzZdarzenie(stan, bezWzrostu)).toMatchObject({ ok: false, kod: 'reguly', ktory: 1, odmowa: { kod: 'brak-wzrostu' } });
    expect(D.sprawdzZdarzenie(stan, [{ dane: dane('start', MOU) }])).toMatchObject({ kod: 'reguly', ktory: 0, odmowa: { kod: 'dwa-wlaczenia' } });
    expect(D.sprawdzZdarzenie(stan, [ZMIANA[0], { ...ZMIANA[1], cykl: 3 }])).toMatchObject({ kod: 'inny-cykl', ktory: 1 });
  });

  it('po połowie: wpis z dziennika jest pominięty, drugi sprawdzony od nowa', () => {
    const polowa = D.zloz(notatki(plan.wersje.slice(0, 3)), LISTA);
    expect(D.sprawdzZdarzenie(polowa, ZMIANA)).toMatchObject({ kod: 'reguly', odmowa: { kod: 'drugie-zakonczenie' } });
    expect(D.sprawdzZdarzenie(polowa, ZMIANA, plan.entryIds)).toEqual({ ok: true });
  });

  it('„Nie znam daty włączenia” z datą dawnego, zakończonego leczenia tym samym lekiem: inny cykl, niż pokazuje okno', () => {
    const zakonczone = D.zloz([], [...LISTA, { ...LISTA[1], id: 'm3', type: 'end', dateISO: '2026-08-10' }]);
    const w = (dateISO) => D.sprawdzZdarzenie(zakonczone, [{ dane: dane('continue', { dateISO }), bezWlaczenia: true, cykl: 2 }]);
    expect(w('2026-07-01')).toMatchObject({ ok: false, kod: 'inny-cykl' });
    expect(w('2026-12-10')).toEqual({ ok: true });
  });
});

describe('powtórka', () => {
  const zKontynuacja = D.zloz([], [...LISTA, { ...dane('continue'), id: 'm3' }]);
  it('Włączenie i Zakończenie powtarza tylko ten sam rodzaj; Kontynuację każdy, jak dotąd', () => {
    expect(D.duplikat(zKontynuacja, dane('end'))).toBeNull();
    expect(D.duplikat(zKontynuacja, dane('start'))).toBeNull();
    expect(D.duplikat(zKontynuacja, dane('continue')).punkt.id).toBe('m3');
    const zZakonczeniem = D.zloz([], [...LISTA, { ...dane('end'), id: 'm3' }]);
    expect(D.duplikat(zZakonczeniem, dane('end')).punkt.id).toBe('m3');
    expect(D.duplikat(zZakonczeniem, dane('continue')).punkt.id).toBe('m3');
    expect(D.duplikat(zZakonczeniem, dane('end'), ['inny', 'm3'])).toBeNull();
    expect(D.duplikat(zZakonczeniem, dane('end'), 'm3')).toBeNull();
    // Włączenie innego leku powtórką nie jest; ten sam lek albo wpis bez leku — tak.
    const zWlaczeniem = (lek) => D.zloz([], [{ ...dane('start', lek), id: 'm3' }]);
    expect(D.duplikat(zWlaczeniem({}), dane('start', MOU))).toBeNull();
    expect(D.duplikat(zWlaczeniem({}), dane('start')).punkt.id).toBe('m3');
    expect(D.duplikat(zWlaczeniem({ drug: '', substance: '' }), dane('start', MOU)).punkt.id).toBe('m3');
  });
});

describe('wiek', () => {
  const nowy = (wiek, M = DZIS, opcje) => M.planNowego(stan, PID, dane('continue', { ageYears: undefined, ageMonths: undefined, ...wiek }), opcje);
  it('nowy wpis bez wieku: odmowa, także przy wyłączonym przełączniku', () => {
    for (const M of [D, DZIS]) {
      for (const zly of [{}, { ageYears: null }, { ageYears: '', ageMonths: '' }, { ageYears: 'abc' }, { ageYears: 0, ageMonths: 0 }, { ageYears: 1, ageMonths: -12 }]) {
        expect([zly, nowy(zly, M)]).toEqual([zly, { ok: false, bledy: ['wiek'] }]);
      }
    }
    expect(D.planZdarzenia(stan, PID, [ZMIANA[0], { dane: dane('start', { ...MOU, ageYears: 0, ageMonths: 0 }) }])).toMatchObject({ ok: false, bledy: ['wiek'], ktory: 1 });
  });

  it('literówka „-1” w miesiącach: dziennik przyjmuje jak monitor, w którym punkt już stoi; zdarzenie z Karty odmawia', () => {
    const zMinusem = { ageYears: 14, ageMonths: -1 };
    for (const M of [D, DZIS]) expect(nowy(zMinusem, M)).toMatchObject({ ok: true, wersje: [{}, {}, { dane: { ageYears: 14, ageMonths: 0 } }] });
    expect(D.planZdarzenia(stan, PID, [{ dane: dane('end', zMinusem) }])).toMatchObject({ ok: false, bledy: ['wiek'] });
    expect([D.maWiek(zMinusem), D.maWiek({ ageYears: -1, ageMonths: 30 }), D.maWiek({ ageYears: 14, ageMonths: 2 })]).toEqual([false, false, true]);
  });

  it('pół roku i siedem miesięcy: przyjęte, jak w monitorze', () => {
    expect([nowy({ ageYears: 0.5 }).ok, nowy({ ageYears: '0,5' }).ok, nowy({ ageMonths: 7 }).ok, nowy({ ageYears: 14, ageMonths: 2 }).ok]).toEqual([true, true, true, true]);
  });

  it('dawna notatka bez wieku czyta się, przenosi i poprawia', () => {
    const dawna = nowy({}, DZIS, { bezWieku: true }), n = notatki(dawna.wersje), po = D.zloz(n, LISTA);
    expect(po.punkty.at(-1)).toMatchObject({ type: 'continue', ageYears: 0, ageMonths: 0, weight: 90 });
    expect(D.planPoprawki(po, PID, dawna.entryId, { ...po.punkty.at(-1), weight: 89 }).ok).toBe(true);
    const bezWieku = D.zloz([], [{ ...LISTA[0], ageYears: undefined, ageMonths: undefined }]);
    expect(D.planMigracji(bezWieku, PID)).toHaveLength(1);
  });

  it('wiekDoWpisu: data urodzenia, bez niej wcześniejszy wpis z wiekiem; nigdy 0 ani wiek późniejszego', () => {
    const w = (dateISO, o) => { const x = D.wiekDoWpisu(dateISO, o); return x && [x.ageYears, x.ageMonths, x.zrodlo]; };
    const punkty = stan.punkty, bez = { dateISO: '2026-07-10', ageYears: 0, ageMonths: 0 };
    expect(w('2026-12-10', { urodzenieISO: '2012-10-01', punkty })).toEqual([14, 2, 'urodzenie']);
    expect(w('2026-12-10', { punkty })).toEqual([14, 2, 'punkt']);
    expect(w('2026-12-10', { punkty: [...punkty, bez] })).toEqual([14, 2, 'punkt']);
    expect(D.wiekNaDzien('2026-12-10', { punkty: [...punkty, bez] })).toMatchObject({ ageYears: 0, ageMonths: 5 }); // „Popraw” bez zmian
    for (const [data, o] of [['2025-12-10', { punkty }], ['2026-12-10', { punkty: [bez] }], ['2026-12-10', {}], ['', { punkty }], ['2026-12-10', { urodzenieISO: '2027-01-01', punkty }], ['2026-12-10', { urodzenieISO: '2026-12-01', punkty }]]) {
      expect([data, w(data, o)]).toEqual([data, null]);
    }
  });
});
