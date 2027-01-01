import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { atrapaDokumentu, teksty } from '../support/atrapa-dom-lekka.mjs';
import { dziennik, krok, urzadzenie, ustawZegar, wyslij } from '../support/flota-dziennika.mjs';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

// P-OTYLOSC-DO-KARTY, etap 4, PR A (docs/OTYLOSC_DO_KARTY_PLAN.md, „Etap 4”): wizyta przy wersji wpisu — sam odczyt i droga
// zapisu, z której skorzysta dopiero okno „+ Kontynuacja”. Testy wołają PRODUKCYJNY moduł na PRAWDZIWYM sejfie. „Dawny” to
// moduł sprzed tej zmiany (tests/fixtures/otylosc-dziennik-przed-wizyta.js.txt, vilda_cykle_leczenia.js z 3dae35b2e): tak
// czyta i poprawia wpisy urządzenie, którego jeszcze nie zaktualizowano. Dane wyłącznie FIKCYJNE.

const DAWNY = readFileSync(new URL('../fixtures/otylosc-dziennik-przed-wizyta.js.txt', import.meta.url), 'utf8');
function dawnyModul(okno) {
  const win = Object.create(okno); // dziedziczy sejf i kryteria, własne ma tylko moduły dziennika
  new Function('window', DAWNY)(win);
  return win.VildaDziennikOtylosci;
}
const oknoModulu = {};
loadBrowserScript('vilda_cykle_leczenia.js', oknoModulu);
const D = oknoModulu.VildaDziennikOtylosci, S = dawnyModul(oknoModulu);

const DZIEN = 86400e3;
const WEGOVY = 'Wegovy (semaglutyd) – s.c. 1×/tydz.';
const dane = (nad = {}) => ({
  type: 'continue', dateISO: '2026-11-10', ageYears: 13, ageMonths: 7, weight: 74.6, weightSource: 'gabinet',
  height: 163, heightSource: 'gabinet', drug: WEGOVY, dose: '1 mg / tydz.', ...nad,
});
/** Dawny punkt: stoi tylko w zapisie wizyty, sprzed dziennika. */
const LISTA = [{ id: 'fikcyjny-1', type: 'start', dateISO: '2026-05-10', ageYears: 13, ageMonths: 1, weight: 80, height: 160, drug: WEGOVY, dose: '0,25 mg / tydz.' }];
const PID = 'fikcyjny-pacjent-1';
const V1 = '11111111-1111-4111-8111-111111111111', V2 = '22222222-2222-4222-8222-222222222222';
const V3 = '33333333-3333-4333-8333-333333333333', V4 = '44444444-4444-4444-8444-444444444444';
const wizytaZ = (visitId, pomiar) => ({ visitId, clinicalDateISO: '2026-11-10', ...(pomiar ? { pomiar: true } : {}) });

beforeEach(ustawZegar);
afterEach(() => vi.useRealTimers());

async function nowaWizyta(U, dzien, patientId) {
  krok();
  const visit = { version: 1, visitId: crypto.randomUUID(), patientId: null, createdAtISO: `${dzien}T10:00:00.000Z`, clinicalDateISO: dzien, origin: 'explicit' };
  const r = await U.vault.savePatient({ name: 'Fikcyjna Zofia Próbna', visit, user: { firstName: 'Zofia', lastName: 'Fikcyjna Próbna', sex: 'F',
    dobISO: '2013-04-10', measuredAtISO: dzien, height: 163, weight: 74.6 }, obesityTherapyPoints: LISTA }, { dedup: false, patientId });
  return { pid: r.patientId, visitId: visit.visitId, wizyta: { visitId: visit.visitId, clinicalDateISO: dzien } };
}
const wiersz = async (U, w) => (await U.vault.getPatientVisits(w.pid)).find((x) => x.visitId === w.visitId);
async function doKosza(U, w) {
  krok();
  const x = await wiersz(U, w);
  return U.vault.moveVisitToTrash(w.pid, w.visitId, { snapshotId: x.snapshotId, revision: x.rev, contentDigest: U.vault.visitContentDigest(x.payload), isCurrent: () => true });
}
const notatki = (U, pid) => U.vault.listPatientNotesForPatient(pid);
const wpisZ = (stan, entryId) => stan.wpisy.find((x) => x.entryId === entryId);
/** Działanie w dzienniku modułem M (domyślnie bieżący): plan na świeżym odczycie i zapis w prawdziwym sejfie. */
async function dzialaj(U, pid, akcja, wizyta, M = U.D, opcje = {}) {
  krok();
  const stan = M.zloz(await notatki(U, pid), LISTA);
  const plan = akcja.rodzaj === 'przywroc' ? M.planPrzywrocenia(stan, pid, akcja.id, { wizyta }) : M.planDzialania(stan, pid, akcja, { wizyta });
  expect(plan.ok, JSON.stringify(plan.bledy)).toBe(true);
  await M.zapisz(pid, plan.wersje, { vault: U.vault, ...opcje });
  return plan.entryId;
}
const bladOd = (p) => p.then(() => { throw new Error('zapis miał się nie udać'); }, (e) => e);

describe('wpisy bez wizyty zapisują się bajt w bajt jak przed zmianą', () => {
  const o = () => ({ teraz: new Date('2026-11-18T09:00:00.000Z'), urzadzenie: 'komputer', id: 'otyl-fikcyjny-1' });
  const chwila = (n) => ({ ...n, createdAtISO: '2026-11-18T09:00:00.000Z', updatedAtISO: '2026-11-18T09:00:00.000Z' });
  const ZRODLA = { gabinet: {}, pacjent: { weightSource: 'pacjent', heightSource: 'pacjent' }, mieszany: { heightSource: 'pacjent' },
    'bez wzrostu, z komentarzem': { height: null, comment: 'Fikcyjny komentarz' } };

  it.each(Object.keys(ZRODLA))('dodanie, poprawka, usunięcie, przywrócenie i przeniesiony dawny punkt: %s', (nazwa) => {
    let notatkiTu = [];
    for (const [i, zaplanuj] of [
      (M, s) => M.planDzialania(s, PID, { rodzaj: 'dodaj', dane: dane(ZRODLA[nazwa]) }, o()),
      (M, s) => M.planPoprawki(s, PID, 'otyl-fikcyjny-1', dane({ ...ZRODLA[nazwa], weight: 74.1 }), { ...o(), id: 'otyl-fikcyjny-2' }),
      (M, s) => M.planUsuniecia(s, PID, 'otyl-fikcyjny-1', { ...o(), id: 'otyl-fikcyjny-3' }),
      (M, s) => M.planPrzywrocenia(s, PID, 'otyl-fikcyjny-1', { ...o(), id: 'otyl-fikcyjny-4' }),
    ].entries()) {
      const nowe = zaplanuj(D, D.zloz(notatkiTu, LISTA)), dawne = zaplanuj(S, S.zloz(notatkiTu, LISTA));
      expect(nowe.ok).toBe(true);
      const zapis = nowe.wersje.map((v) => D.zakoduj(PID, v));
      expect(JSON.stringify(zapis)).toBe(JSON.stringify(dawne.wersje.map((v) => S.zakoduj(PID, v))));
      expect(zapis.map((n) => n.id.slice(0, 6))).toEqual(i ? ['otyl-f'] : ['otylm-', 'otyl-f']);
      expect(JSON.stringify(zapis)).not.toMatch(/wizyta"|visitContext/);
      notatkiTu = zapis.map(chwila).concat(notatkiTu);
    }
  });

  it('dawny punkt przenoszony razem z wpisem z wizyty zostaje bez oznaczenia; także podłożonego nikt nie odczyta', () => {
    const plan = D.planDzialania(D.zloz([], LISTA), PID, { rodzaj: 'dodaj', dane: dane() }, { wizyta: wizytaZ(V1, true) });
    expect(plan.wersje.map((v) => [v.op, v.wizyta])).toEqual([['migracja', undefined], ['zapis', wizytaZ(V1, true)]]);
    const migracja = D.zakoduj(PID, plan.wersje[0]);
    expect(JSON.stringify(migracja)).toBe(JSON.stringify(S.zakoduj(PID, S.planMigracji(S.zloz([], LISTA), PID)[0])));
    expect(D.odkoduj({ ...migracja, visitContext: { version: 1, ...wizytaZ(V1) } }).wizyta).toBeNull();
  });

  it('do sejfu idzie to samo wywołanie co dotąd: bez drugiego argumentu, a z wizytą — z wymogiem otwartej wizyty', async () => {
    const wywolania = [];
    const vault = { listPatientNotesForPatient: async () => [], savePatientNoteOnce: async (...a) => { wywolania.push(a); return { saved: true }; } };
    const zapisz = (wizyta) => D.zapisz(PID, D.planDzialania(D.zloz([], LISTA), PID, { rodzaj: 'dodaj', dane: dane() }, { wizyta }).wersje, { vault, isCurrent });
    const isCurrent = () => true;
    await zapisz(null);
    await zapisz(wizytaZ(V1));
    expect(wywolania.map((a) => [a[0].id.slice(0, 6), a.length, a[1]])).toEqual([
      ['otylm-', 1, undefined], ['otyl-m', 1, undefined], ['otylm-', 1, undefined], ['otyl-m', 2, { requireActiveVisit: true, isCurrent }]]);
  });
});

describe('zapis z wizytą w prawdziwym sejfie', () => {
  it('wizyta jest w notatce i w metadanych; ponowienie nie tworzy drugiej notatki', async () => {
    const U = await urzadzenie('A'), w = await nowaWizyta(U, '2026-11-10');
    const plan = U.D.planDzialania(U.D.zloz([], LISTA), w.pid, { rodzaj: 'dodaj', dane: dane() }, { wizyta: { ...w.wizyta, pomiar: true } });
    const zapisz = () => U.D.zapisz(w.pid, plan.wersje, { vault: U.vault, isCurrent: () => true });
    const wynik = await zapisz();
    krok();
    expect(await zapisz()).toEqual(wynik);
    const n = await notatki(U, w.pid);
    expect(n).toHaveLength(2);
    const nowa = n.find((x) => x.id === plan.entryId);
    expect(nowa.visitContext).toEqual({ version: 1, ...w.wizyta });
    expect(U.D.odkoduj(nowa).wizyta).toEqual({ ...w.wizyta, pomiar: true });
    expect(n.find((x) => x.id !== plan.entryId).visitContext).toBeUndefined();
    const stan = await dziennik(U, w.pid, LISTA);
    expect(U.D.wizytaWpisu(wpisZ(stan, plan.entryId))).toEqual({ ...w.wizyta, pomiar: true });
    expect(stan.punkty.every((p) => !('wizyta' in p) && !('wizyta' in p.dziennik))).toBe(true);
  });

  it('pomiar z innego dnia niż wizyta: sejf przyjmuje, bo sprawdza datę wizyty, nie datę wpisu', async () => {
    const U = await urzadzenie('A'), w = await nowaWizyta(U, '2026-11-10');
    const id = await dzialaj(U, w.pid, { rodzaj: 'dodaj', dane: dane({ dateISO: '2026-08-10', ageMonths: 4 }) }, w.wizyta);
    expect(U.D.wizytaWpisu(wpisZ(await dziennik(U, w.pid, LISTA), id))).toEqual(w.wizyta);
  });

  it.each([
    ['zła data wizyty', (w) => ({ ...w.wizyta, clinicalDateISO: '2026-11-09' }), {}, 'VISIT_DOCUMENT_STALE'],
    ['nieistniejąca wizyta', (w) => ({ ...w.wizyta, visitId: V1 }), {}, 'VISIT_DOCUMENT_STALE'],
    ['wizyta w Koszu', (w) => w.wizyta, { kosz: true }, 'VISIT_DOCUMENT_STALE'],
    ['isCurrent = false', (w) => w.wizyta, { isCurrent: () => false }, 'TREATMENT_STALE'],
    ['oznaczenie, którego sejf nie przyjmuje', (w) => ({ ...w.wizyta, visitId: 'wizyta-1' }), {}, 'VISIT_DOCUMENT_INVALID'],
  ])('odmowa: %s — wpisu nie ma, dawne punkty przeniesione jak dotąd', async (_nazwa, wizyta, { kosz, isCurrent = () => true }, kod) => {
    const U = await urzadzenie('A'), w = await nowaWizyta(U, '2026-11-10');
    if (kosz) await doKosza(U, w);
    const plan = U.D.planDzialania(U.D.zloz([], LISTA), w.pid, { rodzaj: 'dodaj', dane: dane() }, { wizyta: wizyta(w) });
    const blad = await bladOd(U.D.zapisz(w.pid, plan.wersje, { vault: U.vault, isCurrent }));
    expect(blad.code).toBe(kod);
    expect(blad.zapisane).toEqual([plan.wersje[0].id]);
    expect((await notatki(U, w.pid)).map((n) => n.id)).toEqual([plan.wersje[0].id]);
    // Wpis bez wizyty (od pacjenta) nie zależy od wizyty ani od isCurrent.
    await dzialaj(U, w.pid, { rodzaj: 'dodaj', dane: dane({ weightSource: 'pacjent', heightSource: 'pacjent' }) }, null, U.D, { isCurrent });
    expect(await notatki(U, w.pid)).toHaveLength(2);
  });

  it('poprawka w DocPro (bez wizyty) i w innej wizycie nie zmienia wizyty, w której wpis dodano; wpis z DocPro jej nie dostaje', async () => {
    const U = await urzadzenie('A'), w = await nowaWizyta(U, '2026-11-10'), w2 = await nowaWizyta(U, '2026-11-15', w.pid);
    const zKarty = await dzialaj(U, w.pid, { rodzaj: 'dodaj', dane: dane() }, { ...w.wizyta, pomiar: true });
    await dzialaj(U, w.pid, { rodzaj: 'popraw', id: zKarty, dane: dane({ weight: 74.1 }) }, null);
    await dzialaj(U, w.pid, { rodzaj: 'popraw', id: zKarty, dane: dane({ weight: 73.9 }) }, w2.wizyta);
    const zDocPro = await dzialaj(U, w.pid, { rodzaj: 'dodaj', dane: dane({ dateISO: '2026-11-12' }) }, null);
    await dzialaj(U, w.pid, { rodzaj: 'popraw', id: zDocPro, dane: dane({ dateISO: '2026-11-12', weight: 73 }) }, w2.wizyta);
    const stan = await dziennik(U, w.pid, LISTA);
    expect(wpisZ(stan, zKarty).wersje.map((v) => v.wizyta && v.wizyta.visitId)).toEqual([w.visitId, null, w2.visitId]);
    expect(U.D.wizytaWpisu(wpisZ(stan, zKarty))).toEqual({ ...w.wizyta, pomiar: true });
    expect(U.D.wizytaWpisu(wpisZ(stan, zDocPro))).toBeNull();
    expect(U.D.wpisyWizyty(stan, w.visitId).map((x) => x.entryId)).toEqual([zKarty]);
    expect(U.D.wpisyWizyty(stan, w2.visitId)).toEqual([]);
  });

  it.each(['221', '276'])('visitContext zgubiony przez starszy sejf (%s): wizyta z treści notatki', async (sejf) => {
    const U = await urzadzenie('A'), w = await nowaWizyta(U, '2026-11-10');
    const id = await dzialaj(U, w.pid, { rodzaj: 'dodaj', dane: dane() }, { ...w.wizyta, pomiar: true });
    const B = await urzadzenie('B', sejf);
    await wyslij(U, B);
    const uB = (await notatki(B, w.pid)).find((n) => n.id === id);
    expect(uB.visitContext).toBeUndefined();
    expect(U.D.odkoduj(uB).wizyta).toEqual({ ...w.wizyta, pomiar: true });
    expect(U.D.wizytaWpisu(wpisZ(U.D.zloz(await notatki(B, w.pid), LISTA), id))).toEqual({ ...w.wizyta, pomiar: true });
  });
});

describe('dawny moduł na notatkach z wizytą', () => {
  it('ta sama projekcja, „Popraw” i „Usuń” działają, a po powrocie nowy moduł zna wizytę dodania', async () => {
    const U = await urzadzenie('A'), w = await nowaWizyta(U, '2026-11-10'), stary = dawnyModul(U.win);
    const id = await dzialaj(U, w.pid, { rodzaj: 'dodaj', dane: dane() }, { ...w.wizyta, pomiar: true });
    const usuwany = await dzialaj(U, w.pid, { rodzaj: 'dodaj', dane: dane({ dateISO: '2026-10-10', ageMonths: 6 }) }, w.wizyta);
    const porownaj = async () => {
      const n = await notatki(U, w.pid), nowy = U.D.zloz(n, LISTA), dawny = stary.zloz(n, LISTA);
      expect(dawny.nieczytelne).toEqual([]);
      expect(JSON.stringify(dawny.punkty)).toBe(JSON.stringify(nowy.punkty));
      expect(dawny.wpisy.map((x) => [x.entryId, x.stan])).toEqual(nowy.wpisy.map((x) => [x.entryId, x.stan]));
      return nowy;
    };
    await porownaj();
    await dzialaj(U, w.pid, { rodzaj: 'popraw', id, dane: dane({ weight: 74.1 }) }, null, stary);
    await dzialaj(U, w.pid, { rodzaj: 'usun', id: usuwany }, null, stary);
    const po = await porownaj();
    expect(wpisZ(po, id).punkt.weight).toBe(74.1);
    expect(wpisZ(po, usuwany).stan).toBe('usuniety');
    expect(U.D.wizytaWpisu(wpisZ(po, id))).toEqual({ ...w.wizyta, pomiar: true });
    expect(U.D.wizytaWpisu(wpisZ(po, usuwany))).toEqual(w.wizyta);
    await dzialaj(U, w.pid, { rodzaj: 'przywroc', id: usuwany }, w.wizyta);
    expect((await porownaj()).konflikty).toEqual([]);
  });
});

describe('funkcje czyste', () => {
  let nr = 0;
  /** Notatki kolejnych działań: [rodzaj, id wpisu albo null, wizyta, zmiany danych]; bez sejfu. */
  const N = (zebrane, rodzaj, id, wizyta, zmiany) => {
    nr += 1;
    const stan = D.zloz(zebrane, []), o = { wizyta, id: `otyl-fikcyjny-n${nr}`, teraz: new Date(Date.parse('2026-11-18T09:00:00.000Z') + nr * 60e3), urzadzenie: 'komputer' };
    const plan = rodzaj === 'przywroc' ? D.planPrzywrocenia(stan, PID, id, o) : D.planDzialania(stan, PID, { rodzaj, id, dane: dane(zmiany) }, o);
    expect(plan.ok, JSON.stringify(plan.bledy)).toBe(true);
    zebrane.unshift(...plan.wersje.map((v) => ({ ...D.zakoduj(PID, v), createdAtISO: v.createdAtISO, updatedAtISO: v.createdAtISO })));
    return plan.entryId;
  };

  it('odPacjenta: wystarcza jedna wartość „pacjent”; bez źródeł — gabinet', () => {
    const z = (weightSource, heightSource, height = 163) => D.odPacjenta({ weight: 70, height, weightSource, heightSource });
    expect([z('gabinet', 'gabinet'), z('pacjent', 'pacjent'), z('gabinet', 'pacjent'), z('pacjent', 'gabinet')]).toEqual([false, true, true, true]);
    expect([z('gabinet', 'pacjent', null), z('pacjent', null, null), z(undefined, undefined), D.odPacjenta(null)]).toEqual([false, true, false, false]);
  });

  it('uszkodzone oznaczenie: wizyta = null, a wpis nadal czytelny', () => {
    const n = [];
    const id = N(n, 'dodaj', null, wizytaZ(V1, true));
    const zTrescia = (wizyta) => ({ ...n[0], visitContext: undefined, body: n[0].body.replace(/"wizyta":\{[^}]*\}/, `"wizyta":${JSON.stringify(wizyta)}`) });
    for (const zla of [null, 7, 'x', [], {}, { visitId: V1 }, { visitId: 'wizyta-1', clinicalDateISO: '2026-11-10' }, { visitId: V1, clinicalDateISO: '2026-02-30' }]) {
      const v = D.odkoduj(zTrescia(zla));
      expect(v.wizyta).toBeNull();
      expect([v.entryId, v.dane.weight]).toEqual([id, 74.6]);
    }
    expect(D.odkoduj({ ...zTrescia({}), visitContext: { version: 1, ...wizytaZ(V2) } }).wizyta).toEqual(wizytaZ(V2)); // zapasowo visitContext
    expect(D.odkoduj({ ...n[0], visitContext: { version: 1, ...wizytaZ(V2) } }).wizyta).toEqual(wizytaZ(V1, true)); // treść ma pierwszeństwo
  });

  it('wpisyWizyty: tylko żywe, dodane w tej wizycie, także od pacjenta', () => {
    const n = [];
    const zywy = N(n, 'dodaj', null, wizytaZ(V1, true));
    const usuniety = N(n, 'dodaj', null, wizytaZ(V1), { dateISO: '2026-10-01' });
    N(n, 'usun', usuniety, wizytaZ(V1));
    const odPacjenta = N(n, 'dodaj', null, wizytaZ(V1), { dateISO: '2026-09-01', heightSource: 'pacjent' });
    N(n, 'dodaj', null, null, { dateISO: '2026-08-01', weightSource: 'pacjent', heightSource: 'pacjent' });
    const inna = N(n, 'dodaj', null, wizytaZ(V2), { dateISO: '2026-07-01' });
    N(n, 'popraw', inna, wizytaZ(V1), { dateISO: '2026-07-01', weight: 70 });
    const stan = D.zloz(n, LISTA);
    expect(D.wpisyWizyty(stan, V1).map((x) => x.entryId)).toEqual([odPacjenta, zywy]);
    expect(D.wpisyWizyty(stan, V2).map((x) => x.entryId)).toEqual([inna]);
    expect([D.wpisyWizyty(stan, V3), D.wpisyWizyty(null, V1)]).toEqual([[], []]);
    // Dwie wersje do wyboru: wpis nadal się liczy.
    const rownolegle = [70.1, 70.2].map((weight, i) => D.zakoduj(PID, D.planPoprawki(stan, PID, zywy, dane({ weight }), { id: `otyl-fikcyjny-k${i}` }).wersje.at(-1)));
    const konflikt = D.zloz(rownolegle.concat(n), []);
    expect(konflikt.konflikty).toHaveLength(1);
    expect(D.wpisyWizyty(konflikt, V1).map((x) => [x.entryId, x.stan])).toEqual([[odPacjenta, 'ok'], [zywy, 'konflikt']]);
  });

  it('pozycjeWizyty: co zrobiono w tej wizycie, treść z tej wizyty, niezależnie od kolejności notatek', () => {
    const n = [], d = { dateISO: '2026-11-24', weight: 68.5, height: 151, dose: '2.4 mg / tydz.', comment: 'Recepta wysłana.' };
    const id = N(n, 'dodaj', null, wizytaZ(V1, true), d);
    N(n, 'popraw', id, wizytaZ(V2), { ...d, weight: 69 });
    const poPoprawce = n.slice();
    N(n, 'usun', id, wizytaZ(V3));
    N(n, 'przywroc', id, wizytaZ(V3));
    N(n, 'usun', id, wizytaZ(V4));
    for (const kolejnosc of [n, n.slice().reverse()]) {
      expect(D.pozycjeWizyty(kolejnosc, V1)).toEqual([{ entryId: id, rodzaj: 'dodano',
        tytul: 'Kontynuacja z 24.11.2026 · Wegovy 2,4\u00a0mg\u00a0/\u00a0tydz.', tresc: '68,5 kg · 151 cm (gabinet)\nRecepta wysłana.' }]);
      expect(D.pozycjeWizyty(kolejnosc, V2)).toEqual([{ entryId: id, rodzaj: 'poprawka', tytul: 'Poprawka: Kontynuacja z 24.11.2026', tresc: '69 kg · 151 cm (gabinet)\nRecepta wysłana.' }]);
      expect(D.pozycjeWizyty(kolejnosc, V3)).toEqual([{ entryId: id, rodzaj: 'przywrocono', tytul: 'Przywrócono: Kontynuacja z 24.11.2026', tresc: '69 kg · 151 cm (gabinet)\nRecepta wysłana.' }]);
      expect(D.pozycjeWizyty(kolejnosc, V4)).toEqual([{ entryId: id, rodzaj: 'usunieto', tytul: 'Usunięto: Kontynuacja z 24.11.2026', tresc: '' }]);
    }
    expect(D.pozycjeWizyty(poPoprawce, V1)).toEqual(D.pozycjeWizyty(n, V1));
    expect([D.pozycjeWizyty([{ category: 'observation', body: 'x' }, { ...n[0], body: 'uszkodzona' }, null], V4), D.pozycjeWizyty(null, V1)]).toEqual([[], []]);
  });

  it('pozycjeWizyty: dodanie i zmiana w jednej wizycie to jedna pozycja; bez leku, bez dawki, bez wzrostu i różne źródła', () => {
    const n = [];
    const id = N(n, 'dodaj', null, wizytaZ(V1), { drug: '– wybierz –', dose: '' });
    N(n, 'popraw', id, wizytaZ(V1), { drug: '– wybierz –', dose: '', weight: 74, height: null });
    N(n, 'dodaj', null, wizytaZ(V1), { dateISO: '2026-10-01', dose: '', heightSource: 'pacjent' });
    N(n, 'dodaj', null, wizytaZ(V1), { dateISO: '2026-09-01', drug: '' });
    expect(D.pozycjeWizyty(n, V1).map((p) => [p.rodzaj, p.tytul, p.tresc])).toEqual([
      ['dodano', 'Kontynuacja z 10.11.2026', '74 kg (gabinet)'],
      ['dodano', 'Kontynuacja z 01.10.2026 · Wegovy', '74,6 kg (gabinet) · 163 cm (pacjent)'],
      ['dodano', 'Kontynuacja z 01.09.2026 · 1\u00a0mg\u00a0/\u00a0tydz.', '74,6 kg · 163 cm (gabinet)'],
    ]);
  });
});

describe('stanyWizyt i znaki w Karcie', () => {
  it('prawdziwy sejf: jest, w koszu, usunięta po 30 dniach, nieznana na tym urządzeniu', async () => {
    const U = await urzadzenie('A'), jest = await nowaWizyta(U, '2026-11-10');
    const druga = await nowaWizyta(U, '2026-11-12', jest.pid);
    const stany = async () => Object.fromEntries(await U.D.stanyWizyt(jest.pid, [jest.visitId, druga.visitId, V1, V1], { vault: U.vault }));
    expect(await stany()).toEqual({ [jest.visitId]: 'jest', [druga.visitId]: 'jest', [V1]: 'brak' });
    await doKosza(U, druga);
    expect(await stany()).toEqual({ [jest.visitId]: 'jest', [druga.visitId]: 'kosz', [V1]: 'brak' });
    krok(31 * DZIEN);
    expect(await stany()).toEqual({ [jest.visitId]: 'jest', [druga.visitId]: 'usunieta', [V1]: 'brak' });
  });

  it('błąd odczytu = nie wiadomo (bez klucza); bez wizyt sejf nie jest pytany', async () => {
    const sejf = (nad) => ({ getPatientVisits: vi.fn(async () => [{ visitId: V1 }]), listTrashedVisits: vi.fn(async () => [{ visitId: V2 }]),
      isVisitIdInTrash: vi.fn(async () => false), ...nad });
    const blad = async () => { throw new Error('fikcyjny błąd odczytu'); };
    const stany = async (vault, ids = [V1, V2, V3]) => Object.fromEntries(await D.stanyWizyt(PID, ids, { vault }));
    expect(await stany(sejf())).toEqual({ [V1]: 'jest', [V2]: 'kosz', [V3]: 'brak' });
    expect(await stany(sejf({ getPatientVisits: blad }))).toEqual({});
    expect(await stany(sejf({ listTrashedVisits: blad }))).toEqual({ [V1]: 'jest' });
    expect(await stany(sejf({ isVisitIdInTrash: blad }))).toEqual({ [V1]: 'jest', [V2]: 'kosz' });
    expect(await stany({})).toEqual({});
    const v = sejf();
    expect(await stany(v, [])).toEqual({});
    expect(v.getPatientVisits).not.toHaveBeenCalled();
    await stany(v, [V1]);
    expect([v.listTrashedVisits, v.isVisitIdInTrash].map((f) => f.mock.calls.length)).toEqual([0, 0]);
  });

  /** Sekcja „Wpisy leczenia” z prawdziwego modułu; `stany` — odpowiedzi sejfu, `vault` — do policzenia odczytów. */
  function karta(moduly) {
    const doc = atrapaDokumentu();
    doc.createTextNode = (t) => { const x = doc.createElement('#text'); x.textContent = t; return x; };
    const vault = { getPatientVisits: vi.fn(async () => [{ visitId: V1 }]), listTrashedVisits: vi.fn(async () => [{ visitId: V2 }]), isVisitIdInTrash: vi.fn(async (_p, id) => id === V3) };
    const okno = { document: doc, setTimeout() {}, VildaVault: vault };
    moduly(okno);
    return { okno, vault, narysuj: (stan) => okno.VildaDziennikOtylosciUI.sekcja({ patientId: PID, stan, uklad: 'karta' }) };
  }
  const nowaKarta = () => karta((okno) => loadBrowserScript('vilda_cykle_leczenia.js', okno));
  const notatka = (nr, wizyta, zmiany) => D.zakoduj(PID, D.planNowego(D.zloz([], []), PID, dane(zmiany), { id: `otyl-fikcyjny-u${nr}`, wizyta, teraz: new Date('2026-11-18T09:00:00.000Z') }).wersje[0]);

  it('znak tylko przy wpisie, którego wizyty nie ma; po błędzie odczytu znika', async () => {
    const k = nowaKarta();
    const stan = D.zloz([notatka(1, wizytaZ(V1), { dateISO: '2026-11-05' }), notatka(2, wizytaZ(V2), { dateISO: '2026-11-04' }), notatka(3, wizytaZ(V3), { dateISO: '2026-11-03' }),
      notatka(4, wizytaZ(V4), { dateISO: '2026-11-02' }), notatka(5, wizytaZ(V2), { dateISO: '2026-11-01', heightSource: 'pacjent' })], []);
    const daty = (s) => s.querySelectorAll('.vdo-item').map((x) => [...teksty(x, '.vdo-date'), ...teksty(x, '.vdo-znak').filter(Boolean)].join(' '));
    const sekcja = k.narysuj(stan);
    expect(daty(sekcja)).toEqual(['05.11.2026', '04.11.2026', '03.11.2026', '02.11.2026', '01.11.2026']);
    const zeZnakami = ['05.11.2026', '04.11.2026 wizyta w koszu', '03.11.2026 wizyta usunięta', '02.11.2026 wizyty nie ma na tym urządzeniu', '01.11.2026 wizyta w koszu'];
    await vi.waitFor(() => expect(daty(sekcja)).toEqual(zeZnakami));
    // Następne rysowanie ma znaki od razu, a potem i tak pyta sejf jeszcze raz.
    k.vault.getPatientVisits.mockImplementation(async () => { throw new Error('fikcyjny błąd odczytu'); });
    const druga = k.narysuj(stan);
    expect(daty(druga)).toEqual(zeZnakami);
    await vi.waitFor(() => expect(daty(druga)).toEqual(['05.11.2026', '04.11.2026', '03.11.2026', '02.11.2026', '01.11.2026']));
  });

  it('bez oznaczonych wpisów Karta wygląda jak przed zmianą i nie czyta wizyt', () => {
    // Od PR C etapu 4 w otwartej wizycie (tylko w niej zmienia się wpisy z gabinetu) inne są trzy rzeczy: dwa zdania „Jak działa
    // dziennik leczenia” (drugie od PR 5d), pusty, ukryty element na ostrzeżenie o pomiarze i pusty komunikat, który ogłasza sekcja leczenia (bez role). Reszta porównuje się bez wyjątków.
    const zdanie = (t) => t.replace('Wpis z pomiarem z gabinetu dodajesz w otwartej wizycie i jest z nią powiązany.', 'Dziennik leczenia jest oddzielony od wizyt w gabinecie.')
      .replace('Włączenie, Zakończenie i zmianę leku dodajesz w Gabinecie, w otwartej wizycie: „+\u00a0Włączenie” albo „Więcej”. Każdy wpis poprawisz i usuniesz po dotknięciu jego wiersza.', 'Włączenie, Zakończenie i zmianę leku edytujesz w monitorze DocPro — „Edytuj w DocPro →” przy wpisie otwiera go od razu na tym wpisie. Tu — Kontynuacje.');
    const html = (x) => [x.tagName, x.className, [...x.atrybuty].map(String), zdanie(x.wlasnyTekst), x.hidden, x.children.map(html)];
    const n = [notatka(1, null), notatka(2, null, { dateISO: '2026-11-02', weightSource: 'pacjent', comment: 'Fikcyjny komentarz' })];
    const nowa = nowaKarta(), dawna = karta((okno) => { loadBrowserScript('obesity_response_criteria.js', okno); new Function('window', DAWNY)(okno); });
    Object.assign(nowa.okno, { addEventListener() {}, VildaHomeEncounter: { state: () => ({ mode: 'edit', snapshotId: 'fikcyjny-zapis', visitId: V1 }) } });
    loadBrowserScript('vilda_otylosc_karta_ui.js', nowa.okno);
    const sekcja = nowa.okno.VildaDziennikOtylosciUI.sekcja({ patientId: PID, stan: D.zloz(n, LISTA), uklad: 'karta', prezentacja: 'gabinet', captureVisitBinding: () => ({}) });
    // Od etapu 6 (PR 6b) stoi tam też pusty pasek „Cofnij”; pusty jest niewidoczny (vilda_auth_ui.css, `.vdo-cofnij:empty`).
    const pasek = sekcja.children[1];
    expect([pasek.className, pasek.textContent, pasek.children.length]).toEqual(['vdo-cofnij', '', 0]);
    pasek.remove();
    const ostrzezenie = sekcja.children[2];
    expect([ostrzezenie.className, ostrzezenie.hidden, ostrzezenie.textContent]).toEqual(['vdo-msg', true, '']);
    ostrzezenie.remove();
    const komunikat = sekcja.children.find((x) => x.getAttribute('data-po-dzialaniu') === ''), przed = dawna.narysuj(S.zloz(n, LISTA)), dawny = przed.children[sekcja.children.indexOf(komunikat)];
    expect([komunikat, dawny].map((x) => [x.getAttribute('hidden'), x.textContent, x.children.length])).toEqual([['', '', 0], ['', '', 0]]);
    komunikat.remove(); dawny.remove();
    // Lista ma od P-OTYLOSC-WPISY-WIDOK nowy wygląd (tabela, szczegóły po dotknięciu wiersza), a treść wpisów została cała.
    const [lista, dawnaLista] = [sekcja.children.find((x) => x.className === 'vdo-cykle'), przed.children.find((x) => x.className === 'vdo-list')];
    const pary = (x) => Object.fromEntries(x.querySelectorAll('.vdo-para').map((p) => p.children.map((c) => c.textContent)));
    const jeden = (x, s) => teksty(x, s).join('');
    const wierszeNowe = lista.querySelectorAll('.vdo-item').map((x) => { const p = pary(x); return {
      id: [x.getAttribute('data-entry'), x.getAttribute('data-date')], data: jeden(x, '.vdo-date'), rodzaj: p.Rodzaj || jeden(x, '.vdo-type'), dawka: jeden(x, '.vdo-dawka'),
      masa: jeden(x, '.vdo-meas').replace(',0', ''), wzrost: p['Wzrost'].split(' · ')[0], bmi: p['Wzrost'].split(' · ')[1],
      zrodla: /–/.test(p.Pomiar) ? p.Pomiar.match(/(?<=– )\w+/g) : Array(2).fill(p.Pomiar.split(' ')[0]), komentarz: jeden(x, '.vdo-comment'), przyciski: teksty(x.querySelector('.vdo-szcz'), 'button'), etykiety: x.querySelector('.vdo-szcz').querySelectorAll('button').map((b) => b.getAttribute('aria-label')) }; });
    const twarda = (t) => t.replace(/ (?=kg|cm)/g, '\u00a0').replace(/BMI /, 'BMI\u00a0').trim();
    const wierszeDawne = dawnaLista.querySelectorAll('.vdo-item').map((x) => { const [masa, wzrost] = x.querySelectorAll('.vdo-meas'), [rodzaj, ...dawka] = jeden(x, '.vdo-type').split(' · '); return {
      id: [x.getAttribute('data-entry'), x.getAttribute('data-date')], data: jeden(x, '.vdo-date'), rodzaj, dawka: dawka.join(' · '),
      masa: twarda(masa.children[0].textContent), wzrost: twarda(wzrost.children[0].textContent), bmi: twarda(jeden(x, '.vdo-bmi')),
      zrodla: [masa, wzrost].map((m) => jeden(m, '.vdo-src')), komentarz: jeden(x, '.vdo-comment'), przyciski: teksty(x, 'button'), etykiety: x.querySelectorAll('button').map((b) => b.getAttribute('aria-label')) }; });
    expect(wierszeNowe).toHaveLength(3);
    // Etap 6: nazwa przycisku mówi, jaki to wpis, a wcześniejsze Włączenie ma w otwartej wizycie „Popraw” i „Unieważnij” zamiast DocPro.
    const zPopraw = (x) => (x.rodzaj === 'Włączenie' ? { ...x, przyciski: ['Popraw', ...x.przyciski.map((b) => (b === 'Edytuj w DocPro →' ? 'Unieważnij' : b))], etykiety: [`Popraw Włączenie z ${x.data}`, `Unieważnij Włączenie z ${x.data}`] }
      : { ...x, etykiety: x.etykiety.map((e) => e && e.replace(' wpis z ', ' Kontynuację z ')) });
    expect(wierszeNowe).toEqual(wierszeDawne.map(zPopraw));
    lista.remove(); dawnaLista.remove();
    expect(html(sekcja)).toEqual(html(przed));
    expect(nowa.vault.getPatientVisits).not.toHaveBeenCalled();
  });
});
