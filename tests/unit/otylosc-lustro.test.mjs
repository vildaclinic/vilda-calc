import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { krok, urzadzenie, ustawZegar, wyslij } from '../support/flota-dziennika.mjs';
import { loadBrowserScript } from '../support/load-browser-script.mjs';
import { dziennikZWylaczonaLista, LINIA_PRZELACZNIKA, trescZWylaczonaLista } from '../support/przelacznik-listy-otylosci.mjs';

// P-OTYLOSC-DO-KARTY, etap 4, PR B: lista leczenia w zapisie wizyty powstaje z dziennika, a tego, co zna tylko lista, nie
// usuwa po cichu (reguły L1–L4 w vilda_cykle_leczenia.js). PRODUKCYJNY moduł na PRAWDZIWYM sejfie; „starsza” to fikstura
// sejfu 221 albo 276. Dane wyłącznie FIKCYJNE.

const WEGOVY = 'Wegovy (semaglutyd) – s.c. 1×/tydz.', SEMA = 'Semaglutyd (agonista receptora GLP‑1)';
const P = (id, type, dateISO, weight, inne = {}) => ({ id, type, dateISO, ageYears: 13, ageMonths: +dateISO.slice(5, 7) - 1, weight, height: 163,
  bmi: +(weight / 1.63 ** 2).toFixed(1), drug: WEGOVY, substance: SEMA, dose: '1 mg / tydz.', ...inne });
const bez = { drug: '', substance: '' };
const kopia = (x) => JSON.parse(JSON.stringify(x));
const opis = (l) => l.map((p) => `${p.type} ${p.dateISO} ${p.weight}`);
const START = P('dawny-start', 'start', '2026-01-10', 80);
const dane = (type, dateISO, weight, inne = {}) => ({ ...P('', type, dateISO, weight), weightSource: 'gabinet', heightSource: 'gabinet', ...inne });

beforeEach(ustawZegar);
afterEach(() => vi.useRealTimers());

async function wizyta(U, dzien, lista, pid, inne = {}) {
  krok();
  const r = await U.vault.savePatient({ name: 'Fikcyjna Lustrzana Próbna', visit: { version: 1, visitId: crypto.randomUUID(), patientId: null, createdAtISO: new Date().toISOString(), clinicalDateISO: dzien, origin: 'explicit' },
    user: { firstName: 'Lustrzana', lastName: 'Fikcyjna Próbna', sex: 'F', dobISO: '2013-01-05', measuredAtISO: dzien, height: 163, weight: 74 }, obesityTherapyPoints: lista, ...inne },
  pid ? { patientId: pid, dedup: false } : { dedup: false });
  krok();
  return r.patientId;
}
const notatki = (U, pid) => U.vault.listPatientNotesForPatient(pid);
const stanZ = async (U, pid, lista) => U.D.zloz(await notatki(U, pid), lista);
const odczyt = (U, pid, inne = {}) => U.D.listaDoZapisu(pid, { vault: U.vault, ...inne });
const zapiszPlan = (U, pid, plan) => { expect(plan.ok, JSON.stringify(plan.bledy)).toBe(true); return U.D.zapisz(pid, plan.wersje, { vault: U.vault }); };
async function dodaj(U, pid, lista, d) {
  krok();
  const plan = U.D.planNowego(await stanZ(U, pid, lista), pid, d);
  await zapiszPlan(U, pid, plan);
  return plan.entryId;
}
/** Zmiana w DocPro, której dziennik jeszcze nie przyjął: projekcja z wersją, a notatki nie ma. */
async function nieprzyjete(U, pid, lista, zaplanuj) {
  krok();
  const n = await notatki(U, pid), stan = U.D.zloz(n, lista), plan = zaplanuj(stan);
  expect(plan.ok, JSON.stringify(plan.bledy)).toBe(true);
  return { plan, lista: U.D.zloz([...plan.wersje.map((v) => U.D.zakoduj(pid, v)), ...n], lista).punkty };
}
const brakuje = (stan) => stan.wpisy.flatMap((x) => x.brakuje.map((v) => (v.nieznana ? 'bez treści' : `${v.dane.weight} ${v.dane.dose}`)));
/** Ponowne złożenie z tej samej listy niczego nie zmienia; wejście też zostaje. */
async function stale(U, pid, l) {
  const przed = JSON.stringify(l), n = await notatki(U, pid);
  expect(U.D.lustro(U.D.zloz(n, l), l)).toEqual(l);
  expect(JSON.stringify(l)).toBe(przed);
}

describe('lustro bez rozbieżności', () => {
  it('pacjent bez dziennika: brak lustra, także ze szkicem i formularzem', async () => {
    const U = await urzadzenie('A'), pid = await wizyta(U, '2026-10-01', [START]);
    const r = await odczyt(U, pid, { szkic: [P('b', 'end', '2026-09-10', 70)], formularz: [START] });
    expect(r.lustro).toBeNull();
    expect(r.zapisane).toEqual([START]);
    expect(U.D.lustro(null, [])).toBeNull();
  });

  it('wpis z dziennika wchodzi na listę; ponowne złożenie daje to samo', async () => {
    const U = await urzadzenie('A'), pid = await wizyta(U, '2026-10-01', [START]);
    await dodaj(U, pid, [START], dane('continue', '2026-03-10', 77));
    const r = await odczyt(U, pid);
    expect(opis(r.lustro)).toEqual(['start 2026-01-10 80', 'continue 2026-03-10 77']);
    expect(r.lustro).toEqual(kopia(r.stan.punkty));
    await wizyta(U, '2026-11-01', r.lustro, pid);
    const po = await odczyt(U, pid);
    expect(po.lustro).toEqual(po.zapisane);
    await stale(U, pid, r.lustro);
  });

  it('wszystkie wpisy wycofane: pusta lista, a nie brak listy; stara nie wraca ze szkicu ani z formularza', async () => {
    const U = await urzadzenie('A'), pid = await wizyta(U, '2026-10-01', []);
    const id = await dodaj(U, pid, [], dane('continue', '2026-03-10', 77));
    const stara = (await stanZ(U, pid, [])).punkty;
    await wizyta(U, '2026-10-02', stara, pid);
    krok();
    await zapiszPlan(U, pid, U.D.planUsuniecia(await stanZ(U, pid, stara), pid, id));
    for (const inne of [{}, { szkic: stara }, { formularz: stara }]) expect((await odczyt(U, pid, inne)).lustro).toEqual([]);
  });

  it('punkty bez masy i o nieznanym rodzaju zostają', async () => {
    const bezMasy = { id: 'bm', type: 'continue', dateISO: '2026-02-10', ageYears: 13, ageMonths: 1, drug: WEGOVY };
    const inny = { id: 'in', type: 'inny', dateISO: '2026-04-10', dodatek: { a: 1 } }, bezRodzaju = { weight: 70, uwaga: 'fikcyjna' };
    const lista = [START, bezMasy, inny, bezRodzaju], U = await urzadzenie('A'), pid = await wizyta(U, '2026-10-01', lista);
    await dodaj(U, pid, lista, dane('continue', '2026-03-10', 77));
    const { lustro } = await odczyt(U, pid);
    expect(lustro).toHaveLength(5);
    expect(lustro).toContainEqual(inny);
    expect(lustro).toContainEqual(bezRodzaju);
    expect(lustro.find((p) => p.id === 'bm')).toMatchObject(bezMasy);
    await stale(U, pid, lustro);
    const nowa = await odczyt(U, pid, { szkic: [{ ...inny, id: 'in-2' }, inny, bezRodzaju], formularz: lustro });
    expect(nowa.lustro.map((p) => p.id)).toEqual([...lustro.map((p) => p.id), 'in-2']);
  });
});

describe('L1 — nowa wizyta z listy innej wizyty niż najpóźniej zapisana', () => {
  async function wsteczna() {
    const U = await urzadzenie('A'), koniec = P('dawny-koniec', 'end', '2026-09-10', 70);
    const pid = await wizyta(U, '2026-11-01', [START, koniec]);
    await wizyta(U, '2026-06-01', [START], pid);
    await dodaj(U, pid, [START], dane('continue', '2026-03-10', 77));
    return { U, pid, szkic: [START, koniec] };
  }

  it('dawne Zakończenie dołącza raz, a baza bez szkicu go nie zna; wycofane nie wraca', async () => {
    const { U, pid, szkic } = await wsteczna();
    expect(opis((await odczyt(U, pid)).lustro)).toEqual(['start 2026-01-10 80', 'continue 2026-03-10 77']);
    const r = await odczyt(U, pid, { szkic });
    expect(opis(r.lustro)).toEqual(['start 2026-01-10 80', 'continue 2026-03-10 77', 'end 2026-09-10 70']);
    expect((await odczyt(U, pid, { formularz: r.lustro })).lustro, 'odświeżenie przed zapisem').toEqual(r.lustro);
    krok();
    await zapiszPlan(U, pid, U.D.planDzialania(r.stan, pid, { rodzaj: 'usun', id: 'dawny-koniec' }));
    for (const inne of [{ szkic }, { szkic, formularz: r.lustro }]) {
      expect(opis((await odczyt(U, pid, inne)).lustro)).toEqual(['start 2026-01-10 80', 'continue 2026-03-10 77']);
    }
  });

  it('wpis dziennika z tamtej wizyty, którego nie znają notatki ani baza, dołącza raz', async () => {
    const { U, pid } = await wsteczna(), obcy = P('otyl-mi5zzzzz-obcy', 'end', '2026-09-10', 70, { dziennik: { entryId: 'otyl-mi5zzzzz-obcy', versionId: 'otyl-mi5zzzzz-obcy', konflikt: false } });
    const { lustro } = await odczyt(U, pid, { szkic: [START, obcy] });
    expect(opis(lustro).filter((t) => t.startsWith('end'))).toEqual(['end 2026-09-10 70']);
    await stale(U, pid, lustro);
  });

  it('nieznana wersja znanego wpisu dołącza, gdy baza nie ma własnej; dawna treść dawnego punktu — nie', async () => {
    const { U, pid } = await wsteczna(), znany = (await odczyt(U, pid)).lustro.find((p) => p.type === 'continue');
    const nowsza = { ...znany, weight: 76, dziennik: { ...znany.dziennik, versionId: 'otyl-mi5zzzzz-nowa' } };
    expect(opis((await odczyt(U, pid, { szkic: [{ ...START, weight: 81 }, nowsza] })).lustro)).toEqual(['start 2026-01-10 80', 'continue 2026-03-10 76']);
  });

  it('punkt bez identyfikatora stoi na dwóch listach w innych miejscach, a wchodzi raz', async () => {
    const { id: _, ...bezId } = START, inny = P('b', 'continue', '2026-02-10', 79), U = await urzadzenie('A');
    const pid = await wizyta(U, '2026-06-01', [bezId]);
    await U.vault.savePatientNoteOnce(U.D.zakoduj(pid, U.D.planNowego(U.D.zloz([], []), pid, dane('continue', '2026-03-10', 77)).wersje[0]));
    expect(opis((await odczyt(U, pid, { szkic: [inny, bezId] })).lustro)).toEqual(['start 2026-01-10 80', 'continue 2026-02-10 79', 'continue 2026-03-10 77']);
  });
});

describe('L2 — zmiana z DocPro, której dziennik jeszcze nie przyjął', () => {
  async function zDziennikiem() {
    const U = await urzadzenie('A'), pid = await wizyta(U, '2026-10-01', [START]);
    const id = await dodaj(U, pid, [START], dane('continue', '2026-03-10', 77));
    const { lustro } = await odczyt(U, pid);
    await wizyta(U, '2026-11-01', lustro, pid);
    return { U, pid, id, lista: lustro };
  }

  it('nowe Zakończenie zostaje, a po przyjęciu jest raz i bez „brakuje”', async () => {
    const { U, pid, lista } = await zDziennikiem();
    const n = await nieprzyjete(U, pid, lista, (s) => U.D.planNowego(s, pid, dane('end', '2026-10-20', 70)));
    const przed = await odczyt(U, pid, { formularz: n.lista });
    expect(opis(przed.lustro)).toEqual(['start 2026-01-10 80', 'continue 2026-03-10 77', 'end 2026-10-20 70']);
    expect(opis((await odczyt(U, pid)).lustro), 'bez formularza — sama baza').toHaveLength(2);
    await zapiszPlan(U, pid, n.plan);
    const po = await odczyt(U, pid, { formularz: n.lista });
    expect(opis(po.lustro)).toEqual(opis(przed.lustro));
    expect(brakuje(po.stan)).toEqual([]);
  });

  it('poprawka zostaje zamiast wersji z bazy, a po przyjęciu jest raz', async () => {
    const { U, pid, id, lista } = await zDziennikiem();
    const n = await nieprzyjete(U, pid, lista, (s) => U.D.planPoprawki(s, pid, id, dane('continue', '2026-03-11', 76)));
    const oczekiwane = ['start 2026-01-10 80', 'continue 2026-03-11 76'];
    const przed = await odczyt(U, pid, { formularz: n.lista });
    expect(opis(przed.lustro)).toEqual(oczekiwane);
    await wizyta(U, '2026-11-02', przed.lustro, pid);
    expect(brakuje((await odczyt(U, pid)).stan)).toEqual(['76 1 mg / tydz.']);
    await zapiszPlan(U, pid, n.plan);
    const po = await odczyt(U, pid);
    expect(opis(po.lustro)).toEqual(oczekiwane);
    expect(brakuje(po.stan)).toEqual([]);
  });

  it('poprawka dawnego punktu, którego baza ma jeszcze bez dziennika', async () => {
    const U = await urzadzenie('A'), pid = await wizyta(U, '2026-10-01', [START]);
    const n = await nieprzyjete(U, pid, [START], (s) => U.D.planDzialania(s, pid, { rodzaj: 'popraw', id: START.id, dane: dane('start', '2026-01-10', 82) }));
    const { lustro } = await odczyt(U, pid, { formularz: n.lista });
    expect(opis(lustro)).toEqual(['start 2026-01-10 82']);
    await stale(U, pid, lustro);
  });

  it('usunięcie, którego dziennik nie przyjął, cofa się: sama lista nie odróżnia go od starszego formularza (znane ograniczenie)', async () => {
    const { U, pid, lista } = await zDziennikiem();
    const usuniete = lista.filter((p) => p.type !== 'continue');
    expect(usuniete.length).toBeLessThan(lista.length);
    const { lustro, stan } = await odczyt(U, pid, { formularz: usuniete });
    expect(opis(lustro)).toEqual(opis(lista));
    expect(opis(stan.punkty), 'tak samo jak w Karcie').toEqual(opis(lista));
    // Zna je już dziennik: znika.
    krok();
    await zapiszPlan(U, pid, U.D.planUsuniecia(await stanZ(U, pid, lista), pid, lista.find((p) => p.type === 'continue').dziennik.entryId));
    expect(opis((await odczyt(U, pid, { formularz: usuniete })).lustro)).toEqual(opis(usuniete));
  });

  it('wpis tymczasem usunięty na innym urządzeniu: niezapisana poprawka zostaje do „Wybierz wersję”', async () => {
    const { U, pid, id, lista } = await zDziennikiem();
    const n = await nieprzyjete(U, pid, lista, (s) => U.D.planPoprawki(s, pid, id, dane('continue', '2026-03-10', 76)));
    krok();
    await zapiszPlan(U, pid, U.D.planUsuniecia(await stanZ(U, pid, lista), pid, id));
    const r = await odczyt(U, pid, { formularz: n.lista });
    expect(opis(r.lustro)).toEqual(['start 2026-01-10 80', 'continue 2026-03-10 76']);
    expect(r.stan.konflikty.map((x) => x.entryId)).toEqual([id]);
    await stale(U, pid, r.lustro);
  });

  it('formularz sprzed późniejszej nieznanej wersji w bazie: zostają obie treści', async () => {
    const { U, pid, id, lista } = await zDziennikiem();
    const zWersja = (weight, versionId) => lista.map((p) => (p.id === id ? { ...p, weight, dziennik: { ...p.dziennik, versionId } } : p));
    await wizyta(U, '2026-11-02', zWersja(75, 'otyl-mi5zzzzz-b'), pid);
    const r = await odczyt(U, pid, { formularz: zWersja(76, 'otyl-mi5aaaaa-a') });
    expect(opis(r.lustro).slice(1).sort()).toEqual(['continue 2026-03-10 75', 'continue 2026-03-10 76']);
    await stale(U, pid, r.lustro);
    expect(opis((await odczyt(U, pid, { formularz: zWersja(76, 'otyl-mi6zzzzz-a') })).lustro).slice(1)).toEqual(['continue 2026-03-10 76']);
  });
});

describe('L3 — treść brakującej wersji', () => {
  async function trzyWpisy() {
    const U = await urzadzenie('A'), lista = [START, P('dawny-b', 'continue', '2026-03-10', 78)];
    const pid = await wizyta(U, '2026-10-01', lista);
    await dodaj(U, pid, lista, dane('continue', '2026-05-10', 75));
    return { U, pid, punkty: (await stanZ(U, pid, lista)).punkty };
  }

  it.each([['ta sama wersja', null], ['sejf 221', '221'], ['sejf 276', '276']])('lista poprawiona starszą aplikacją (%s): treść zostaje, „Popraw” dopisuje „Poprzednio”', async (_, starsza) => {
    const { U, pid, punkty } = await trzyWpisy(), stara = kopia(punkty);
    Object.assign(stara[1], { weight: 71, dose: '2,4 mg / tydz.' });
    const S = starsza ? await urzadzenie('S', starsza) : U;
    if (starsza) await wyslij(U, S);
    await wizyta(S, '2026-11-01', stara, pid);
    // Synchronizacji ze starszego sejfu aplikacja już nie przyjmuje; jego zapis dociera z potwierdzonego pliku.
    if (starsza) await U.vault.mergeVaultBackup(await S.vault.exportVaultBackup(), S.haslo, { confirmBackupReview: () => true });
    const r = await odczyt(U, pid);
    expect(opis(r.zapisane), 'zapis starszej aplikacji dotarł').toEqual(opis(stara));
    expect(r.lustro[1], 'punkt z listy bez zmian').toEqual(r.zapisane[1]);
    expect(U.D.zgodneListy(r.zapisane, r.lustro), 'żółtej linii nie ma').toBe(true);
    await stale(U, pid, r.lustro);
    await wizyta(U, '2026-11-02', r.lustro, pid);
    const po = await odczyt(U, pid), x = po.stan.wpisy.find((y) => y.punkt.dateISO === '2026-03-10');
    expect(brakuje(po.stan), 'treść dalej czytelna po zapisie wizyty').toEqual(['71 2,4 mg / tydz.']);
    const plan = U.D.planPoprawki(po.stan, pid, x.entryId, { ...x.punkt, weight: 77 });
    expect(U.D.zakoduj(pid, plan.wersje.at(-1)).body).toMatch(/Poprzednio \(z listy w zapisie wizyty\).*71 kg/);
    await zapiszPlan(U, pid, plan);
    expect(opis((await odczyt(U, pid)).lustro), 'po „Popraw” decyduje dziennik').toEqual(['start 2026-01-10 80', 'continue 2026-03-10 77', 'continue 2026-05-10 75']);
  });

  it('dotarła sama wizyta, bez notatek: punkty zostają, a komentarz i źródła z nimi', async () => {
    const A = await urzadzenie('A'), B = await urzadzenie('B'), lista = [START], pid = await wizyta(A, '2026-10-01', lista);
    await dodaj(A, pid, lista, dane('continue', '2026-05-10', 75, { weightSource: 'pacjent', comment: 'Fikcyjny komentarz' }));
    const { lustro } = await odczyt(A, pid), naB = await wizyta(B, '2026-10-01', lustro), r = await odczyt(B, naB);
    expect(r.lustro).toEqual(lustro);
    expect(r.lustro[1]).toMatchObject({ weightSource: 'pacjent', comment: 'Fikcyjny komentarz' });
  });

  it('wersja, której notatka jeszcze nie dotarła: zostaje; po notatce jest raz', async () => {
    const { U, pid, punkty } = await trzyWpisy();
    const n = await nieprzyjete(U, pid, punkty, (s) => U.D.planPoprawki(s, pid, punkty[2].id, dane('continue', '2026-05-10', 70)));
    await wizyta(U, '2026-11-01', n.lista, pid);
    const przed = await odczyt(U, pid);
    expect(przed.lustro[2]).toEqual(n.lista[2]);
    expect(U.D.zgodneListy(przed.zapisane, przed.lustro)).toBe(true);
    await zapiszPlan(U, pid, n.plan);
    const po = await odczyt(U, pid);
    expect(opis(po.lustro)[2]).toBe('continue 2026-05-10 70');
    expect(brakuje(po.stan)).toEqual([]);
  });

  it('brakująca wersja z inną datą staje na liście według swojej daty', async () => {
    const { U, pid, punkty } = await trzyWpisy();
    const n = await nieprzyjete(U, pid, punkty, (s) => U.D.planPoprawki(s, pid, punkty[1].dziennik.entryId, dane('continue', '2026-06-10', 72)));
    await wizyta(U, '2026-11-01', n.lista, pid);
    const { lustro } = await odczyt(U, pid);
    expect(opis(lustro)).toEqual(['start 2026-01-10 80', 'continue 2026-05-10 75', 'continue 2026-06-10 72']);
    await stale(U, pid, lustro);
  });

  it('brakująca wersja różni się samym komentarzem: komentarz też zostaje', async () => {
    const { U, pid, punkty } = await trzyWpisy();
    const n = await nieprzyjete(U, pid, punkty, (s) => U.D.planPoprawki(s, pid, punkty[2].id, dane('continue', '2026-05-10', 75, { comment: 'Fikcyjna uwaga' })));
    await wizyta(U, '2026-11-01', n.lista, pid);
    const r = await odczyt(U, pid);
    expect(r.lustro[2]).toMatchObject({ weight: 75, comment: 'Fikcyjna uwaga' });
    await stale(U, pid, r.lustro);
  });

  it('dwie wersje znane tylko z listy (np. po „Scal pacjentów”): zostają obie', async () => {
    const U = await urzadzenie('A'), id = 'otyl-mi5zzzzz-x', w = (weight, versionId) => P(id, 'continue', '2026-05-10', weight, { dziennik: { entryId: id, versionId, konflikt: false } });
    const pid = await wizyta(U, '2026-10-01', [w(75, id), w(74, 'otyl-mi6zzzzz-y'), w(73, 'otyl-mi6zzzzz-z')]);
    const { lustro } = await odczyt(U, pid);
    expect(opis(lustro)).toEqual(['continue 2026-05-10 74', 'continue 2026-05-10 73']); // 75 to pierwsza wersja, zastąpiona
    await stale(U, pid, lustro);
  });
});

describe('losowe listy i notatki (stałe ziarno): nic nie ginie po cichu', () => {
  it('każda treść z bazy i formularza jest na liście, w notatkach albo zastąpiła ją późniejsza z formularza', () => {
    const okno = {}; loadBrowserScript('vilda_cykle_leczenia.js', okno);
    const D = okno.VildaDziennikOtylosci, PID = 'fikcyjny-losowy';
    let ziarno = 11; const r = (n) => { ziarno = (ziarno * 1103515245 + 12345) % 2147483648; return Math.floor(ziarno / 65536) % n; };
    const klucz = (p) => JSON.stringify([p.type, p.dateISO, p.weight]);
    let sprawdzone = 0;
    for (let proba = 0; proba < 1500; proba++) {
      let notatki = [], lista = Array.from({ length: r(3) }, (_, i) => P(`dawny-${i}`, i ? 'continue' : 'start', `2026-0${i + 1}-10`, 80 - i, r(3) ? {} : bez));
      const stany = [lista];
      for (let k = 0, n = 1 + r(5); k < n; k++) {
        krok();
        const stan = D.zloz(notatki, lista), cel = stan.punkty[r(Math.max(1, stan.punkty.length))], los = r(4), nowe = dane('continue', `2026-0${1 + r(8)}-1${r(3)}`, 60 + r(200) / 10);
        if (stan.konflikty.length) break;
        const plan = los === 0 && cel ? D.planDzialania(stan, PID, { rodzaj: 'usun', id: cel.id }) : los === 1 && cel ? D.planDzialania(stan, PID, { rodzaj: 'popraw', id: cel.id, dane: { ...nowe, dateISO: cel.dateISO, type: cel.type } }) : D.planNowego(stan, PID, nowe);
        if (!plan.ok) continue;
        const zapis = plan.wersje.map((v) => ({ ...D.zakoduj(PID, v), createdAtISO: new Date().toISOString() }));
        lista = D.zloz([...zapis, ...notatki], lista).punkty.map((p) => (r(8) ? p : { ...p, weight: p.weight + 0.5 })); // czasem zmiana starszej aplikacji
        if (r(3)) notatki = [...zapis, ...notatki]; // czasem notatki nie ma: nieprzyjęta albo jeszcze nie dotarła
        stany.push(kopia(lista));
      }
      const baza = stany[r(stany.length)], szkic = r(2) ? stany[r(stany.length)] : undefined, formularz = r(2) ? stany.at(-1) : undefined;
      const wejscie = JSON.stringify([notatki, baza, szkic, formularz]);
      const wyj = D.listaWyjsciowa(notatki, baza, { szkic, formularz }), stan = D.zloz(notatki, wyj), lustro = D.lustro(stan, wyj, formularz);
      expect(JSON.stringify([notatki, baza, szkic, formularz])).toBe(wejscie);
      if (!lustro) { expect(stan.maDziennik).toBe(false); continue; }
      const znane = new Set(notatki.map(D.odkoduj).flatMap((v) => [v.id, ...v.parents, ...(v.widziane || [])]));
      const jest = new Set(lustro.map(klucz)), opis2 = JSON.stringify({ baza, szkic, formularz, lustro }, null, 1);
      for (const [skad, l] of [['baza', baza], ['formularz', formularz || []]]) {
        for (const p of l) {
          const wersja = p.dziennik?.versionId, wpis = p.dziennik?.entryId;
          if (wersja ? znane.has(wersja) : notatki.map(D.odkoduj).some((v) => v.legacyPointId === p.id || v.entryId.endsWith(`-${p.id}`))) continue; // o tej wersji mówi dziennik
          if (skad === 'baza' && (formularz || []).some((q) => (wpis && q.dziennik?.entryId === wpis) || (!wpis && q.dziennik && q.dziennik.entryId?.endsWith(p.id)))) continue;
          sprawdzone++;
          if (!jest.has(klucz(p))) expect.fail(`${skad}: zniknął ${klucz(p)}\n${opis2}`);
        }
      }
      const drugi = D.lustro(D.zloz(notatki, lustro), lustro);
      if (JSON.stringify(drugi) !== JSON.stringify(lustro)) expect(drugi, opis2).toEqual(lustro);
      const wpisy = lustro.map((p) => p.dziennik?.entryId).filter(Boolean);
      if (new Set(wpisy).size !== wpisy.length) expect(lustro.length, 'dwa punkty wpisu tylko wtedy, gdy obie treści zna sama lista').toBeGreaterThan(stan.punkty.length);
    }
    expect(sprawdzone).toBeGreaterThan(500);
  });
});

describe('L4 — lek z przycisku „Ustaw”', () => {
  // Prawdziwa funkcja monitora DocPro, wycięta z pliku: jedyna zależność to I(), czyli bieżąca lista.
  const zrodlo = readFileSync(new URL('../../obesity_therapy_monitor.js', import.meta.url), 'utf8');
  const wyciete = zrodlo.match(/^function Dzlek\(punkty\) \{[\s\S]*?^\}$/gm);
  const Dzlek = (punkty, lista) => new Function('I', `${wyciete[0]}\nreturn Dzlek;`)(() => lista)(punkty);

  it('lekZListy działa jak Dzlek monitora', () => {
    expect(wyciete).toHaveLength(1);
    const okno = {}; loadBrowserScript('vilda_cykle_leczenia.js', okno);
    const { lekZListy } = okno.VildaDziennikOtylosci;
    const w = (id, versionId, inne) => ({ id, ...inne, ...(versionId === undefined ? {} : { dziennik: { versionId } }) });
    const pola = [bez, {}, { drug: WEGOVY }, { substance: SEMA }, { drug: WEGOVY, substance: SEMA }, { drug: 'Lek Fikcyjny', substance: '' }];
    const punkty = ['a', 'b'].flatMap((id) => [undefined, null, 'v1', 'v2'].flatMap((v) => pola.map((p) => w(id, v, p))));
    let ile = 0;
    for (let i = 0; i < punkty.length; i++) {
      for (const lista of [[punkty[i]], [punkty[i], punkty[(i * 7 + 3) % punkty.length]], [null, punkty[i]], []]) {
        const wynik = lekZListy(punkty, lista);
        expect(wynik).toEqual(Dzlek(punkty, lista));
        ile += wynik.filter((p, k) => p !== punkty[k]).length;
      }
    }
    expect(ile).toBeGreaterThan(50);
  });

  async function bezLeku() {
    const U = await urzadzenie('A'), lista = [{ ...START, ...bez }], pid = await wizyta(U, '2026-10-01', lista);
    const id = await dodaj(U, pid, lista, dane('continue', '2026-03-10', 77, bez));
    const { lustro } = await odczyt(U, pid);
    await wizyta(U, '2026-11-01', lustro, pid);
    return { U, pid, id, ustawione: lustro.map((p) => ({ ...p, drug: WEGOVY, substance: SEMA })) };
  }

  it('„Ustaw” w tej wizycie i w zapisie zostaje; fakty są równe', async () => {
    const { U, pid, ustawione } = await bezLeku();
    expect((await odczyt(U, pid, { formularz: ustawione })).lustro).toEqual(ustawione);
    await wizyta(U, '2026-11-02', ustawione, pid);
    const r = await odczyt(U, pid);
    expect(r.lustro).toEqual(ustawione);
    expect(U.D.zgodneListy(r.zapisane, r.lustro)).toBe(true);
    expect((await odczyt(U, pid, { formularz: ustawione.map((p) => ({ ...p, ...bez })) })).lustro, 'starszy formularz leku nie zabiera').toEqual(ustawione);
  });

  it('wpis zmieniony potem w dzienniku i nowa Kontynuacja bez leku: decyduje dziennik (ustalenie 11), fakty się różnią', async () => {
    const { U, pid, id, ustawione } = await bezLeku();
    await wizyta(U, '2026-11-02', ustawione, pid);
    krok();
    await zapiszPlan(U, pid, U.D.planPoprawki(await stanZ(U, pid, ustawione), pid, id, dane('continue', '2026-03-10', 76, bez)));
    const r = await odczyt(U, pid);
    expect(r.lustro.map((p) => p.drug)).toEqual([WEGOVY, '']);
    expect(U.D.zgodneListy(r.zapisane, r.lustro)).toBe(false);
  });

  it('„Ustaw” przy dawnym punkcie na jednym urządzeniu, a na drugim przeniesiono go bez leku', async () => {
    const { U, pid } = await bezLeku();
    await wizyta(U, '2026-11-02', [{ ...START }], pid);
    const { lustro } = await odczyt(U, pid);
    expect(lustro.map((p) => p.drug)).toEqual([WEGOVY, '']);
    await stale(U, pid, lustro);
  });

  it('„Ustaw” na dawnych punktach w formularzu, a dopiero potem wpis w Karcie przenosi je do dziennika bez leku', async () => {
    const U = await urzadzenie('A'), lista = [{ ...START, ...bez }, P('dawna-kont', 'continue', '2026-03-10', 78, bez)], pid = await wizyta(U, '2026-10-01', lista);
    const formularz = lista.map((p) => ({ ...p, drug: WEGOVY, substance: SEMA }));
    await dodaj(U, pid, lista, dane('continue', '2026-06-10', 75, bez));
    const { lustro } = await odczyt(U, pid, { formularz });
    expect(lustro.map((p) => [p.weight, p.drug])).toEqual([[80, WEGOVY], [78, WEGOVY], [75, '']]);
    await stale(U, pid, lustro);
    // Po poprawce w dzienniku to już inna wersja: leku ze starego formularza nie dostaje.
    const s = await stanZ(U, pid, lista);
    krok();
    await zapiszPlan(U, pid, U.D.planPoprawki(s, pid, s.punkty[1].id, dane('continue', '2026-03-10', 77.5, bez)));
    expect((await odczyt(U, pid, { formularz })).lustro.map((p) => [p.weight, p.drug])).toEqual([[80, WEGOVY], [77.5, ''], [75, '']]);
  });

  it('nowa wizyta: lek zna tylko wizyta źródłowa, a najpóźniej zapisana ma ten sam punkt bez leku', async () => {
    const zLekiem = [START, P('dawna-kont', 'continue', '2026-03-10', 78)], bezNiego = zLekiem.map((p) => ({ ...p, ...bez }));
    const leki = [[80, WEGOVY], [78, WEGOVY], [75, '']], wynik = (l) => l.map((p) => [p.weight, p.drug]);
    // Dawne punkty jeszcze poza dziennikiem: wpis przyszedł z urządzenia, które tej listy nie znało.
    const A = await urzadzenie('A'), a = await wizyta(A, '2026-10-01', zLekiem);
    await wizyta(A, '2026-09-01', bezNiego, a);
    await dodaj(A, a, [], dane('continue', '2026-06-10', 75, bez));
    expect(wynik((await odczyt(A, a, { szkic: zLekiem })).lustro)).toEqual(leki);
    expect(wynik((await odczyt(A, a)).lustro)).toEqual(leki.map(([kg]) => [kg, '']));
    // Punkty już w dzienniku bez leku, a najpóźniej zapisana wizyta ma je pod numerami wpisów.
    const B = await urzadzenie('B'), b = await wizyta(B, '2026-10-01', zLekiem);
    await wizyta(B, '2026-09-01', bezNiego, b);
    await dodaj(B, b, bezNiego, dane('continue', '2026-06-10', 75, bez));
    expect(wynik((await odczyt(B, b, { szkic: zLekiem })).lustro)).toEqual(leki);
    await wizyta(B, '2026-08-01', (await odczyt(B, b)).lustro, b);
    const { lustro } = await odczyt(B, b, { szkic: zLekiem });
    expect(wynik(lustro)).toEqual(leki);
    await stale(B, b, lustro);
  });
});

describe('listaDoZapisu', () => {
  it('opisuje najpóźniej zapisaną wizytę; po Koszu jedynej wizyty jej nie ma', async () => {
    const U = await urzadzenie('A'), pid = await wizyta(U, '2026-10-01', [START]);
    await dodaj(U, pid, [START], dane('continue', '2026-03-10', 77));
    const [w] = await U.vault.getPatientVisits(pid), r = await odczyt(U, pid);
    expect(r.najnowsza).toEqual({ snapshotId: w.snapshotId, visitId: w.visitId, rev: w.rev, savedAtISO: w.savedAtISO });
    krok();
    await U.vault.moveVisitToTrash(pid, w.visitId, { snapshotId: w.snapshotId, revision: w.rev, contentDigest: U.vault.visitContentDigest(w.payload), isCurrent: () => true });
    const po = await odczyt(U, pid);
    expect(po).toMatchObject({ najnowsza: null, zapisane: [] });
    expect(opis(po.lustro)).toEqual(['start 2026-01-10 80', 'continue 2026-03-10 77']);
  });

  it('błąd odczytu, nieczytelny zapis i zmiana pacjenta odrzucają obietnicę — nigdy pusta lista', async () => {
    const okno = {}; loadBrowserScript('vilda_cykle_leczenia.js', okno);
    const L = okno.VildaDziennikOtylosci.listaDoZapisu, dobry = { getNewestSnapshot: async () => null, listPatientNotesForPatient: async () => [], savePatientNoteOnce() {} };
    const z = (inne, o = {}) => L('fikcyjny', { vault: { ...dobry, ...inne }, ...o });
    await expect(z({})).resolves.toMatchObject({ najnowsza: null, lustro: null, zapisane: [] });
    await expect(z({ getNewestSnapshot: async () => { throw new Error('odczyt'); } })).rejects.toThrow('odczyt');
    await expect(z({ getNewestSnapshot: async () => ({ snapshotId: 's', payload: null }) })).rejects.toThrow('ostatniego zapisu');
    await expect(z({ listPatientNotesForPatient: async () => { throw new Error('notatki'); } })).rejects.toThrow('notatki');
    await expect(z({ listPatientNotesForPatient: async () => null })).rejects.toThrow('dziennika');
    await expect(L('fikcyjny')).rejects.toThrow('dziennika');
    for (const ile of [0, 1]) { let n = 0; await expect(z({}, { isCurrent: () => n++ < ile })).rejects.toMatchObject({ kod: 'nieaktualne' }); }
  });
});

describe('ustawListe', () => {
  it('zapisuje listę okna i moduł naraz, także pustą; wejścia nie dzieli', () => {
    const okno = {}; loadBrowserScript('vilda_cykle_leczenia.js', okno);
    const wywolania = [], cel = { VildaPersistence: { writeModuleJSON: (...a) => { wywolania.push(kopia(a)); return true; } } }, lista = [kopia(START)];
    expect(okno.VildaDziennikOtylosci.ustawListe(cel, lista)).toBe(true);
    lista[0].weight = 1;
    expect(cel.obesityTherapyPoints).toEqual([START]);
    expect(okno.VildaDziennikOtylosci.ustawListe(cel, [])).toBe(true);
    expect(cel.obesityTherapyPoints).toEqual([]);
    expect(wywolania).toEqual([['OBESITY_THERAPY_POINTS', [START], { force: true }], ['OBESITY_THERAPY_POINTS', [], { force: true }]]);
    expect(okno.VildaDziennikOtylosci.ustawListe({}, [START])).toBe(false);
    expect(okno.VildaDziennikOtylosci.ustawListe(cel, null)).toBe(false);
  });
});

describe('przełącznik LISTA_WIZYTY_Z_DZIENNIKA', () => {
  it('wyłączony: lustra nie ma, reszta odczytu bez zmian', async () => {
    const U = await urzadzenie('A'), pid = await wizyta(U, '2026-10-01', [START]);
    await dodaj(U, pid, [START], dane('end', '2026-03-10', 77));
    const W = dziennikZWylaczonaLista(U.win), wl = await odczyt(U, pid), wyl = await W.listaDoZapisu(pid, { vault: U.vault });
    expect([U.D.LISTA_WIZYTY_Z_DZIENNIKA, W.LISTA_WIZYTY_Z_DZIENNIKA]).toEqual([true, false]);
    expect(wl.lustro).toHaveLength(2);
    expect(wyl).toEqual({ ...wl, lustro: null });
    expect(Object.isFrozen(U.D)).toBe(true);
  });

  it('podmiana w teście wymaga dokładnie jednej linii', () => {
    expect(() => trescZWylaczonaLista('')).toThrow('0 razy');
    expect(() => trescZWylaczonaLista(LINIA_PRZELACZNIKA.repeat(2))).toThrow('2 razy');
  });
});

describe('dwa urządzenia', () => {
  it('po synchronizacji lustro jest na obu takie samo i nic nie ginie', async () => {
    const A = await urzadzenie('A'), pid = await wizyta(A, '2026-10-01', [START]), B = await urzadzenie('B');
    await dodaj(A, pid, [START], dane('continue', '2026-03-10', 77));
    await wizyta(A, '2026-11-01', (await odczyt(A, pid)).lustro, pid);
    await wyslij(A, B);
    expect((await odczyt(B, pid)).lustro).toEqual((await odczyt(A, pid)).lustro);
  });
});
