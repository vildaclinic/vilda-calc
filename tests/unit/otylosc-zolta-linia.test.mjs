import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { krok, urzadzenie, ustawZegar } from '../support/flota-dziennika.mjs';
import { loadBrowserScript } from '../support/load-browser-script.mjs';
import { dziennikZWylaczonaLista } from '../support/przelacznik-listy-otylosci.mjs';

// P-OTYLOSC-DO-KARTY, etap 4, PR B: żółta linia o nieaktualnych listach pacjentów. Teksty dosłownie z makiety przyjętej
// 2026-12-28 (cztery treści i dwa rzadkie warianty); wariant bez pewnej daty wizyty jest spoza makiety. Dane FIKCYJNE.

const okno = {};
loadBrowserScript('vilda_cykle_leczenia.js', okno);
const D = okno.VildaDziennikOtylosci;
const lokalnie = (d, g, m) => new Date(2026, 10, d, g, m).toISOString();
const NAJNOWSZA = { snapshotId: 's-nowa', visitId: 'v-nowa', savedAtISO: lokalnie(24, 14, 32), data: '2026-11-24' };
const linia = (inne = {}) => D.trescLinii({ fakty: { zapisane: 'x', lustro: 'y' }, najnowsza: NAJNOWSZA, otwarta: null, teraz: Date.parse(lokalnie(25, 9, 5)), ...inne });
const NOWA = { mode: 'new', snapshotId: null }, STARSZA = { mode: 'edit', snapshotId: 's-dawna' }, OSTATNIA = { mode: 'edit', snapshotId: 's-nowa' };
const A = { kod: 'a', tekst: 'Listy pacjentów zobaczą zmianę po zapisie tej wizyty.' };

describe('cztery treści', () => {
  it.each([
    ['nowa wizyta', { otwarta: NOWA }, A],
    ['edycja najpóźniej zapisanej', { otwarta: OSTATNIA }, A],
    ['nowa wizyta zapisana przed chwilą', { otwarta: { mode: 'new', snapshotId: 's-nowa' } }, A],
    ['otwarta wizyta, żadnej zapisanej', { otwarta: NOWA, najnowsza: null }, A],
    ['starsza wizyta', { otwarta: STARSZA }, { kod: 'b', tekst: 'Zapis tej wizyty nie zmieni list pacjentów. Zmieni je zapis wizyty z 24.11.2026 albo nowej wizyty.' }],
    ['nowa, po której zapisano inną', { otwarta: { mode: 'new', snapshotId: 's-dawna' } }, { kod: 'b', tekst: 'Zapis tej wizyty nie zmieni list pacjentów. Zmieni je zapis wizyty z 24.11.2026 albo nowej wizyty.' }],
    ['żadna nie jest otwarta', {}, { kod: 'c', tekst: 'Listy pacjentów zobaczą zmianę po zapisie wizyty z 24.11.2026 albo nowej wizyty.' }],
    ['wizyta tylko do odczytu', { otwarta: { mode: 'browse', snapshotId: 's-dawna' } }, { kod: 'c', tekst: 'Listy pacjentów zobaczą zmianę po zapisie wizyty z 24.11.2026 albo nowej wizyty.' }],
    ['jedyna wizyta w Koszu', { najnowsza: null, wKoszu: true }, { kod: 'd', tekst: 'Bez zapisanej wizyty pacjenta nie ma na listach leczenia otyłości. Wróci na nie po zapisie nowej wizyty albo przywróceniu wizyty z kosza.' }],
    ['żadnej wizyty i pusty Kosz', { najnowsza: null }, { kod: 'd', tekst: 'Bez zapisanej wizyty pacjenta nie ma na listach leczenia otyłości. Wróci na nie po zapisie nowej wizyty.' }],
  ])('%s', (_, inne, oczekiwane) => expect(linia(inne)).toEqual(oczekiwane));
});

describe('warianty', () => {
  it('zegar innego urządzenia się spieszy: bez „albo nowej wizyty”, a zapis nowej list nie zmieni', () => {
    const teraz = NAJNOWSZA.savedAtISO;
    expect(linia({ teraz }).tekst).toBe('Listy pacjentów zobaczą zmianę po zapisie wizyty z 24.11.2026.');
    expect(linia({ teraz, otwarta: NOWA })).toEqual({ kod: 'b', tekst: 'Zapis tej wizyty nie zmieni list pacjentów. Zmieni je zapis wizyty z 24.11.2026.' });
    expect(linia({ teraz, otwarta: OSTATNIA })).toEqual(A);
  });

  it('dwie wizyty z tą samą datą: z godziną zapisu', () => {
    expect(linia({ taSamaData: true }).tekst).toBe('Listy pacjentów zobaczą zmianę po zapisie wizyty z 24.11.2026, zapisanej o 14:32 albo nowej wizyty.');
    expect(linia({ taSamaData: true, otwarta: STARSZA, teraz: new Date(lokalnie(24, 14, 0)) }).tekst)
      .toBe('Zapis tej wizyty nie zmieni list pacjentów. Zmieni je zapis wizyty z 24.11.2026, zapisanej o 14:32.');
  });

  it('wizyta bez pewnej daty: z datą i godziną zapisu', () => {
    for (const data of [null, '', 'nie data']) {
      expect(linia({ najnowsza: { ...NAJNOWSZA, data } }).tekst).toBe('Listy pacjentów zobaczą zmianę po zapisie wizyty zapisanej 24.11.2026 o 14:32 albo nowej wizyty.');
    }
  });

  it('nie ma linii, gdy fakty są równe, lustra nie ma albo nic nie odczytano', () => {
    for (const fakty of [{ zapisane: 'x', lustro: 'x' }, { zapisane: 'x', lustro: null }, { zapisane: 'x' }, null]) {
      expect(linia({ fakty })).toBeNull();
      expect(linia({ fakty, najnowsza: null, otwarta: NOWA })).toBeNull();
    }
    expect(D.trescLinii(null)).toBeNull();
  });
});

describe('wlasciwa', () => {
  const teraz = Date.parse(lokalnie(25, 9, 5));
  it.each([[NOWA, true], [OSTATNIA, true], [STARSZA, false], [{ mode: 'edit', snapshotId: null }, false], [{ mode: 'browse', snapshotId: 's-nowa' }, false], [null, false]])('%j → %s', (otwarta, wynik) => {
    expect(D.wlasciwa(otwarta, NAJNOWSZA, teraz)).toBe(wynik);
  });
  it('chwila jako liczba, data i tekst ISO znaczy to samo', () => {
    for (const t of [teraz, new Date(teraz), new Date(teraz).toISOString()]) expect(D.wlasciwa(NOWA, NAJNOWSZA, t)).toBe(true);
  });
});

describe('na prawdziwym sejfie, w obu położeniach przełącznika', () => {
  beforeEach(ustawZegar);
  afterEach(() => vi.useRealTimers());

  it('Zakończenie w dzienniku daje linię, zapis lustra ją usuwa, a po Koszu jedynej wizyty jest treść d', async () => {
    const U = await urzadzenie('A'), W = dziennikZWylaczonaLista(U.win), lek = { drug: 'Wegovy (semaglutyd) – s.c. 1×/tydz.', substance: '' };
    const lista = [{ id: 'dawny', type: 'start', dateISO: '2026-01-10', ageYears: 13, ageMonths: 0, weight: 80, height: 160, ...lek }];
    const zapisz = async (l, pid) => {
      krok();
      return (await U.vault.savePatient({ name: 'Fikcyjna Linia', visit: { version: 1, visitId: '11111111-1111-4111-8111-111111111111', patientId: null, createdAtISO: '2026-11-10T10:00:00.000Z', clinicalDateISO: '2026-11-10', origin: 'explicit' },
        user: { firstName: 'Linia', lastName: 'Fikcyjna', sex: 'F', dobISO: '2013-01-05', measuredAtISO: '2026-11-10', height: 163, weight: 74 }, obesityTherapyPoints: l },
      pid ? { patientId: pid, dedup: false } : { dedup: false })).patientId;
    };
    const tresc = async (M, pid, wKoszu = false) => {
      const o = await M.listaDoZapisu(pid, { vault: U.vault });
      return M.trescLinii({ fakty: { zapisane: M.faktyList(o.zapisane), lustro: o.lustro && M.faktyList(o.lustro) }, wKoszu, najnowsza: o.najnowsza && { ...o.najnowsza, data: '2026-11-10' }, otwarta: null, teraz: Date.now() });
    };
    const pid = await zapisz(lista);
    expect(await tresc(U.D, pid), 'pacjent bez dziennika').toBeNull();
    krok();
    const plan = U.D.planNowego(U.D.zloz([], lista), pid, { ...lista[0], type: 'end', dateISO: '2026-11-01', ageMonths: 9, weight: 70 });
    await U.D.zapisz(pid, plan.wersje, { vault: U.vault });
    krok();
    expect(await tresc(U.D, pid)).toEqual({ kod: 'c', tekst: 'Listy pacjentów zobaczą zmianę po zapisie wizyty z 10.11.2026 albo nowej wizyty.' });
    expect(await tresc(W, pid)).toBeNull();
    await zapisz((await U.D.listaDoZapisu(pid, { vault: U.vault })).lustro, pid);
    krok();
    expect(await tresc(U.D, pid)).toBeNull();
    for (const w of await U.vault.getPatientVisits(pid)) {
      krok();
      await U.vault.moveVisitToTrash(pid, w.visitId, { snapshotId: w.snapshotId, revision: w.rev, contentDigest: U.vault.visitContentDigest(w.payload), isCurrent: () => true });
    }
    expect((await tresc(U.D, pid, true)).kod).toBe('d');
    expect(await tresc(W, pid, true)).toBeNull();
  });
});
