import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ustawZegar } from '../support/flota-dziennika.mjs';
import { dziennikZWylaczonaLista } from '../support/przelacznik-listy-otylosci.mjs';
import { BEZ_LEKU, dane, dodaj, gabinet, kopia, najnowsza, nieprzyjete, opis, punkt, stan, strona, WEGOVY, wiersz, wizyta, wykonaj } from '../support/wizyta-listy-otylosci.mjs';

// P-OTYLOSC-DO-KARTY, etap 4, PR B: wizyta otwiera się i zapisuje z listą leczenia z dziennika (vilda_home_encounter.js).
// Prawdziwy sejf, dziennik i przebieg wizyty; atrapą jest tylko formularz. Dane wyłącznie FIKCYJNE.

const START = punkt('dawny-start', 'start', '2026-01-10', 80), STARA = '2026-10-01', OSTATNIA = '2026-11-01';
const wPunkcie = (w) => ({ rev: w.rev, savedAtISO: w.savedAtISO, lista: opis(w.payload.obesityTherapyPoints), masa: w.payload.user.weight });
const TRZY = ['start 2026-01-10 80', 'continue 2026-03-10 77'];

beforeEach(ustawZegar);
afterEach(() => vi.useRealTimers());

/** Dwie wizyty; w dzienniku jest Kontynuacja, a obie listy ją znają. `wpis` — wpis dodany potem poza wizytą. */
async function karta({ wpis = null, D } = {}) {
  const U = await gabinet(), pid = await wizyta(U, STARA, [START]);
  const id = await dodaj(U, pid, dane('continue', '2026-03-10', 77));
  await wizyta(U, OSTATNIA, kopia((await stan(U, pid)).punkty), pid);
  if (wpis) await dodaj(U, pid, wpis);
  return { U, pid, id, S: await strona(U, D === undefined ? {} : { D: D && D(U) }) };
}
const PACJENT = dane('continue', '2026-05-10', 75, { weightSource: 'pacjent', heightSource: 'pacjent' }), KONIEC = dane('end', '2026-05-10', 75);

describe('otwarcie wizyty', () => {
  it('pusta nowa wizyta ma listę z dziennika, a mimo to nie ma czego zapisać; po wpisaniu masy lista zapisuje się z nią', async () => {
    const { U, pid, S } = await karta({ wpis: KONIEC });
    expect(await S.nowa(pid)).toBe(true);
    expect(opis(S.lista())).toEqual([...TRZY, 'end 2026-05-10 75']);
    expect(S.stan()).toBe('saved');
    expect(S.H.manualSaveReason(pid)).toBe('Uzupełnij dane nowej wizyty przed zapisem.');
    expect(await S.H.finish(pid)).toBe(false);
    expect(S.zapisy).toBe(0);
    S.masa(70);
    expect(await S.H.finish(pid)).toBe(true);
    expect(wPunkcie(await wiersz(U, pid, '2026-11-24'))).toMatchObject({ lista: [...TRZY, 'end 2026-05-10 75'], masa: 70 });
    expect(wPunkcie(await wiersz(U, pid, OSTATNIA)).lista, 'dawna wizyta bez zmian').toEqual(TRZY);
  });

  it('nowa wizyta z innej wizyty niż najpóźniej zapisana zachowuje jej dawne Zakończenie (L1)', async () => {
    const U = await gabinet(), koniec = punkt('dawny-koniec', 'end', '2026-09-10', 70), pid = await wizyta(U, OSTATNIA, [START, koniec]);
    await wizyta(U, STARA, [START], pid);
    await dodaj(U, pid, dane('continue', '2026-03-10', 77));
    const S = await strona(U);
    await S.nowa(pid); S.masa(70);
    expect(await S.H.finish(pid)).toBe(true);
    expect(wPunkcie(await wiersz(U, pid, '2026-11-24')).lista).toEqual([...TRZY, 'end 2026-09-10 70']);
  });

  it('edycja najpóźniej zapisanej bierze listę z dziennika bez „zmieniony”, a zapisany wiersz się nie zmienia; starszej — nie', async () => {
    const { U, pid, S } = await karta({ wpis: PACJENT }), przed = kopia(await U.vault.getPatientVisits(pid));
    await S.edytuj(pid, OSTATNIA);
    expect(opis(S.lista())).toEqual([...TRZY, 'continue 2026-05-10 75']);
    expect(S.stan()).toBe('saved');
    await S.edytuj(pid, STARA);
    expect(opis(S.lista())).toEqual(['start 2026-01-10 80']);
    expect(await U.vault.getPatientVisits(pid)).toEqual(przed);
  });

  it('podgląd zapisanej wizyty pokazuje jej własną listę', async () => {
    const { U, pid, S } = await karta({ wpis: KONIEC });
    expect(await S.H.load(pid, 'restore', await wiersz(U, pid, OSTATNIA))).toBe(true);
    expect(opis(S.lista())).toEqual(TRZY);
  });

  it('konflikt korekt: punkt znany tylko z wybranej wersji zostaje', async () => {
    const { U, pid, S } = await karta(), w = await wiersz(U, pid, OSTATNIA), dawny = punkt('dawny-b', 'continue', '2026-08-10', 73);
    const odczyt = U.vault.getPatientVisits.bind(U.vault), druga = { ...kopia(w.payload), obesityTherapyPoints: [...kopia(w.payload.obesityTherapyPoints), dawny] };
    S.win.VildaHomeVisitHistory = { reviewCorrections: async () => 1 };
    S.win.VildaVault = U.vault;
    const spy = vi.spyOn(U.vault, 'getPatientVisits').mockImplementation(async (id) => (await odczyt(id)).map((x) => (x.snapshotId === w.snapshotId
      ? { ...x, payload: { ...x.payload, _visitCorrection: { alternatives: [{ payload: druga }] } } } : x)));
    expect(await S.H.load(pid, 'edit', w)).toBe(true);
    spy.mockRestore();
    expect(opis(S.lista())).toEqual([...TRZY, 'continue 2026-08-10 73']);
  });
});

describe('„Zakończ wizytę” bez zmian w formularzu (ustalenie 5)', () => {
  it('Kontynuacja „Pacjent” nie zmienia list: bez nowej wersji, także po F5 i gdy wpis powstał w trakcie', async () => {
    for (const [f5, wTrakcie] of [[false, false], [true, false], [false, true]]) {
      const { U, pid, S } = await karta({ wpis: wTrakcie ? null : PACJENT }), przed = kopia(await wiersz(U, pid, OSTATNIA));
      await S.edytuj(pid, OSTATNIA);
      if (wTrakcie) await dodaj(U, pid, PACJENT);
      const T = f5 ? await S.f5() : S;
      expect(T.stan()).toBe('saved');
      expect(await T.H.finish(pid)).toBe(true);
      expect(T.zapisy, JSON.stringify({ f5, wTrakcie })).toBe(0);
      expect(await wiersz(U, pid, OSTATNIA)).toEqual(przed);
    }
  });

  it.each([['przed edycją', false, false], ['w trakcie', true, false], ['w trakcie, a potem F5', true, true]])('Zakończenie dodane %s: jedna nowa wersja z listą, pomiary i chwila zapisu bez zmian', async (_, wTrakcie, f5) => {
    const { U, pid, S } = await karta({ wpis: wTrakcie ? null : KONIEC }), przed = wPunkcie(await wiersz(U, pid, OSTATNIA));
    await S.edytuj(pid, OSTATNIA);
    if (wTrakcie) await dodaj(U, pid, KONIEC);
    const T = f5 ? await S.f5() : S;
    expect(await T.H.finish(pid)).toBe(true);
    expect(T.zapisy).toBe(1);
    expect(wPunkcie(await wiersz(U, pid, OSTATNIA))).toEqual({ ...przed, rev: przed.rev + 1, lista: [...TRZY, 'end 2026-05-10 75'] });
    await T.edytuj(pid, OSTATNIA);
    expect(await T.H.finish(pid)).toBe(true);
    expect(T.zapisy, 'drugi raz nie ma czego zapisać').toBe(1);
  });

  it('starsza wizyta: bez zapisu, a przy zmianie masy zapisuje swoją listę', async () => {
    const { U, pid, S } = await karta({ wpis: KONIEC }), przed = kopia(await wiersz(U, pid, STARA));
    await S.edytuj(pid, STARA);
    expect(await S.H.finish(pid)).toBe(true);
    expect(await wiersz(U, pid, STARA)).toEqual(przed);
    await S.edytuj(pid, STARA); S.masa(81);
    expect(await S.H.finish(pid)).toBe(true);
    expect(wPunkcie(await wiersz(U, pid, STARA))).toMatchObject({ masa: 81, lista: ['start 2026-01-10 80'] });
  });

  it('nieudany zapis: listy bez zmian, ponowienie zapisuje', async () => {
    const { U, pid, S } = await karta({ wpis: KONIEC }), przed = kopia(await wiersz(U, pid, OSTATNIA));
    await S.edytuj(pid, OSTATNIA);
    S.bladZapisu = true;
    expect(await S.H.finish(pid)).toBe(false);
    expect(await wiersz(U, pid, OSTATNIA)).toEqual(przed);
    S.bladZapisu = null;
    expect(await S.H.finish(pid)).toBe(true);
    expect(wPunkcie(await wiersz(U, pid, OSTATNIA)).lista).toEqual([...TRZY, 'end 2026-05-10 75']);
  });
});

describe('odświeżenie listy przed zapisem', () => {
  it('„Zapisz zmiany” i zapis ze zmianą masy biorą wpis dodany w trakcie wizyty', async () => {
    for (const jak of ['save', 'finish']) {
      const { U, pid, S } = await karta();
      await S.edytuj(pid, OSTATNIA);
      await dodaj(U, pid, PACJENT);
      if (jak === 'finish') S.masa(73);
      expect(await S.H[jak](pid)).toBe(true);
      expect(wPunkcie(await wiersz(U, pid, OSTATNIA)).lista).toEqual([...TRZY, 'continue 2026-05-10 75']);
    }
  });

  it('wszystkie wpisy wycofane: zapis ma pustą listę i pusty moduł, stara lista nie wraca', async () => {
    const { U, pid, S } = await karta();
    for (const _ of TRZY) { const s = await stan(U, pid); await wykonaj(U, pid, U.D.planUsuniecia(s, pid, s.wpisy.find((x) => x.punkt).entryId)); }
    await S.edytuj(pid, OSTATNIA);
    expect(await S.H.finish(pid)).toBe(true);
    expect([S.lista(), S.modul(), (await wiersz(U, pid, OSTATNIA)).payload.obesityTherapyPoints]).toEqual([[], [], []]);
    await S.nowa(pid); S.masa(70);
    expect(await S.H.finish(pid)).toBe(true);
    expect((await wiersz(U, pid, '2026-11-24')).payload.obesityTherapyPoints).toEqual([]);
  });

  it('wycofane w trakcie wizyty: pustej listy nie dopełnia moduł zapisu', async () => {
    for (const oknoPuste of [false, true]) {
      const { U, pid, S } = await karta();
      await S.edytuj(pid, OSTATNIA);
      for (const _ of TRZY) { const s = await stan(U, pid); await wykonaj(U, pid, U.D.planUsuniecia(s, pid, s.wpisy.find((x) => x.punkt).entryId)); }
      if (oknoPuste) S.win.obesityTherapyPoints = [];
      expect(await S.H.finish(pid)).toBe(true);
      expect((await wiersz(U, pid, OSTATNIA)).payload.obesityTherapyPoints).toEqual([]);
    }
  });

  it('nowe Zakończenie z DocPro, którego dziennik jeszcze nie przyjął, zostaje w zapisie (L2)', async () => {
    const { U, pid, S } = await karta();
    await S.edytuj(pid, OSTATNIA);
    S.win.obesityTherapyPoints = await nieprzyjete(U, pid, kopia(S.lista()), (s) => U.D.planNowego(s, pid, KONIEC));
    expect(await S.H.finish(pid)).toBe(true);
    expect(wPunkcie(await wiersz(U, pid, OSTATNIA)).lista).toEqual([...TRZY, 'end 2026-05-10 75']);
  });

  it('lek z „Ustaw” zostaje po zapisie, zakończeniu i w nowej wizycie (L4)', async () => {
    const U = await gabinet(), pid = await wizyta(U, STARA, [{ ...START, ...BEZ_LEKU }]);
    await dodaj(U, pid, dane('continue', '2026-03-10', 77, BEZ_LEKU));
    const S = await strona(U);
    await S.edytuj(pid, STARA);
    S.win.obesityTherapyPoints = S.lista().map((p) => ({ ...p, ...WEGOVY }));
    expect(await S.H.finish(pid)).toBe(true);
    await S.nowa(pid); S.masa(70);
    expect(await S.H.finish(pid)).toBe(true);
    for (const dzien of [STARA, '2026-11-24']) expect((await wiersz(U, pid, dzien)).payload.obesityTherapyPoints.map((p) => p.drug)).toEqual([WEGOVY.drug, WEGOVY.drug]);
  });

  it.each(['edycja', 'nowa'])('„Ustaw” na dawnych punktach, potem pierwszy wpis w Karcie i „Zakończ wizytę”: lek zostaje (L4), %s', async (rodzaj) => {
    const U = await gabinet(), pid = await wizyta(U, STARA, [{ ...START, ...BEZ_LEKU }, punkt('dawna-kont', 'continue', '2026-03-10', 78, BEZ_LEKU)]);
    const S = await strona(U), dzien = rodzaj === 'nowa' ? '2026-11-24' : STARA;
    await (rodzaj === 'nowa' ? S.nowa(pid) : S.edytuj(pid, STARA));
    S.win.obesityTherapyPoints = S.lista().map((p) => ({ ...p, ...WEGOVY }));
    await dodaj(U, pid, dane('continue', '2026-10-05', 74, { ...BEZ_LEKU, weightSource: 'pacjent' }));
    if (rodzaj === 'nowa') S.masa(73);
    expect(await S.H.finish(pid)).toBe(true);
    expect((await wiersz(U, pid, dzien)).payload.obesityTherapyPoints.map((p) => [p.weight, p.drug])).toEqual([[80, WEGOVY.drug], [78, WEGOVY.drug], [74, '']]);
  });

  it('usunięcie z DocPro, którego dziennik nie przyjął: zapis na Start zostawia wpis, tak jak Karta (znane ograniczenie L2)', async () => {
    const { U, pid, S } = await karta();
    await S.edytuj(pid, OSTATNIA);
    S.win.obesityTherapyPoints = await nieprzyjete(U, pid, kopia(S.lista()), (s) => U.D.planDzialania(s, pid, { rodzaj: 'usun', id: s.punkty[1].id }));
    expect(opis(S.lista())).toEqual([TRZY[0]]);
    expect(await S.H.save(pid)).toBe(true);
    expect(wPunkcie(await wiersz(U, pid, OSTATNIA)).lista).toEqual(TRZY);
  });

  it('po F5 niezapisana zmiana listy (sama dawka) nie uchodzi za listę z otwarcia wizyty', async () => {
    const { U, pid, id, S } = await karta();
    await S.edytuj(pid, OSTATNIA);
    S.win.obesityTherapyPoints = await nieprzyjete(U, pid, kopia(S.lista()), (s) => U.D.planPoprawki(s, pid, id, dane('continue', '2026-03-10', 77, { dose: '2,4 mg / tydz.' })));
    S.zapisany = null;
    const T = await S.f5();
    T.zapisany = T.tekst(); // nawet gdy wskaźnik mówi „zapisane”
    expect(T.stan()).toBe('saved');
    expect(await T.H.finish(pid)).toBe(true);
    expect((await wiersz(U, pid, OSTATNIA)).payload.obesityTherapyPoints[1].dose).toBe('2,4 mg / tydz.');
  });

  it('inne urządzenie zapisało potem inną wizytę: lista otwartej zostaje, zakończenie niczego nie zapisuje', async () => {
    const { U, pid, S } = await karta();
    await S.edytuj(pid, OSTATNIA);
    await wizyta(U, '2026-11-10', kopia(S.lista()), pid);
    await dodaj(U, pid, KONIEC);
    const przed = kopia(await wiersz(U, pid, OSTATNIA));
    expect(await S.H.finish(pid)).toBe(true);
    expect(await wiersz(U, pid, OSTATNIA)).toEqual(przed);
  });

  it('DocPro: jego listy nie podmieniamy; „Zakończ” zapisuje dopiero wtedy, gdy niesie ona zmianę list', async () => {
    const { U, pid, S } = await karta({ wpis: KONIEC }), docpro = Object.create(S.win);
    docpro.document = Object.assign(new EventTarget(), { activeElement: null });
    S.win.parent = { VildaShell: { captureHomeVisitWriter: (win) => ({ win, home: S.win, isCurrent: () => true, showSavedHistory: async () => true }) } };
    for (const [ile, zapisy, lista] of [[2, 0, TRZY], [3, 1, [...TRZY, 'end 2026-05-10 75']]]) {
      await S.edytuj(pid, OSTATNIA);
      S.win.obesityTherapyPoints = kopia(S.lista()).slice(0, ile);
      await S.H.finish(pid, docpro); // powrót do „Start” po zakończeniu wymaga powłoki, więc sam wynik sprawdza test w przeglądarce
      expect(opis(S.lista()), 'okna DocPro nie podmieniamy').toEqual(lista);
      expect([S.zapisy, wPunkcie(await wiersz(U, pid, OSTATNIA)).lista]).toEqual([zapisy, lista]);
    }
  });
});

describe('dziennika nie da się odczytać', () => {
  it('przy otwarciu: wizyta otwiera się z dotychczasową listą, a zapis bierze listę z ponownego odczytu', async () => {
    for (const jak of ['nowa', 'edytuj']) {
      const { U, pid, S } = await karta({ wpis: KONIEC }), blad = vi.spyOn(U.vault, 'getNewestSnapshot').mockRejectedValueOnce(new Error('fikcyjny błąd'));
      expect(await (jak === 'nowa' ? S.nowa(pid) : S.edytuj(pid, OSTATNIA))).toBe(true);
      expect(blad).toHaveBeenCalled();
      expect(opis(S.lista())).toEqual(TRZY);
      expect(S.stan()).toBe('saved');
      if (jak === 'nowa') S.masa(70);
      expect(await S.H.finish(pid)).toBe(true);
      expect(wPunkcie(await wiersz(U, pid, jak === 'nowa' ? '2026-11-24' : OSTATNIA)).lista).toEqual([...TRZY, 'end 2026-05-10 75']);
    }
  });

  it('także przed zapisem: wizyta zapisuje się z listą z formularza, nigdy z pustą', async () => {
    const { U, pid, S } = await karta({ wpis: KONIEC });
    vi.spyOn(U.vault, 'getNewestSnapshot').mockRejectedValue(new Error('fikcyjny błąd'));
    await S.edytuj(pid, OSTATNIA); S.masa(73);
    expect(await S.H.finish(pid)).toBe(true);
    expect(wPunkcie(await wiersz(U, pid, OSTATNIA))).toMatchObject({ lista: TRZY, masa: 73 });
  });
});

describe('bez dziennika i z wyłączonym przełącznikiem — jak przed PR B', () => {
  const przebieg = async (S, U, pid) => {
    const wynik = [];
    for (const [co, dzien, kg] of [['edytuj', OSTATNIA], ['edytuj', OSTATNIA, 73], ['edytuj', STARA, 81], ['nowa', '2026-11-24', 70]]) {
      expect(await S[co](pid, dzien)).toBe(true);
      wynik.push(opis(S.lista()), S.stan());
      if (kg) S.masa(kg);
      wynik.push(await S.H.finish(pid), S.zapisy);
      const w = await wiersz(U, pid, dzien);
      wynik.push(w.rev, w.payload.user.weight, opis(w.payload.obesityTherapyPoints));
    }
    return wynik;
  };

  it('przełącznik wyłączony daje to samo co strona bez modułu dziennika, a wpis z wizyty nie zmienia formularza', async () => {
    const wyl = await karta({ wpis: KONIEC, D: (U) => dziennikZWylaczonaLista(U.win) }), brak = await karta({ wpis: KONIEC, D: null });
    const a = await przebieg(wyl.S, wyl.U, wyl.pid), b = await przebieg(brak.S, brak.U, brak.pid);
    expect(a).toEqual(b);
    expect(a.flat()).not.toContain('end 2026-05-10 75');
    for (const x of [wyl, brak]) {
      await x.S.edytuj(x.pid, '2026-11-24');
      expect(await x.S.H.applyObesityEntry(x.pid, x.S.H.state(x.pid).visitId)).toBe(false);
      expect(x.S.stan()).toBe('saved');
    }
  });

  it('pacjent bez dziennika: moduł niczego nie zmienia', async () => {
    const wyniki = [];
    for (const D of [undefined, null]) {
      const U = await gabinet(), pid = await wizyta(U, STARA, [START]);
      await wizyta(U, OSTATNIA, [START, punkt('dawny-b', 'continue', '2026-08-10', 73)], pid);
      wyniki.push(await przebieg(await strona(U, D === undefined ? {} : { D }), U, pid));
    }
    expect(wyniki[0]).toEqual(wyniki[1]);
  });
});

describe('applyObesityEntry — wpis z pomiarem otwartej wizyty', () => {
  it('dołącza wpis do formularza ostatniej i nowej wizyty; zapisuje go dopiero zapis wizyty', async () => {
    for (const jak of ['nowa', 'edytuj']) {
      const { U, pid, S } = await karta();
      await (jak === 'nowa' ? S.nowa(pid) : S.edytuj(pid, OSTATNIA));
      const visitId = S.H.state(pid).visitId;
      expect(await S.H.ensureRecorded(pid, visitId)).toBe(true);
      const { rev } = await najnowsza(U, pid);
      await dodaj(U, pid, PACJENT);
      expect(await S.H.applyObesityEntry(pid, visitId)).toBe(true);
      expect([opis(S.lista()), opis(S.modul()), S.stan()]).toEqual([[...TRZY, 'continue 2026-05-10 75'], [...TRZY, 'continue 2026-05-10 75'], 'dirty']);
      expect((await najnowsza(U, pid)).rev).toBe(rev);
      expect(await S.H.save(pid)).toBe(true);
      expect(opis((await najnowsza(U, pid)).payload.obesityTherapyPoints)).toEqual([...TRZY, 'continue 2026-05-10 75']);
    }
  });

  it('starsza wizyta, inna wizyta, brak otwartej i błąd odczytu: false i formularz bez zmian', async () => {
    const { U, pid, S } = await karta({ wpis: KONIEC });
    expect(await S.H.applyObesityEntry(pid, 'x')).toBe(false);
    await S.edytuj(pid, STARA);
    expect(await S.H.applyObesityEntry(pid, S.H.state(pid).visitId)).toBe(false);
    expect([opis(S.lista()), S.stan()]).toEqual([['start 2026-01-10 80'], 'saved']);
    vi.spyOn(U.vault, 'listPatientNotesForPatient').mockRejectedValue(new Error('fikcyjny błąd'));
    await S.edytuj(pid, OSTATNIA);
    expect(await S.H.applyObesityEntry(pid, S.H.state(pid).visitId)).toBe(false);
    expect([opis(S.lista()), S.stan()]).toEqual([TRZY, 'saved']);
    vi.restoreAllMocks();
    expect(await S.H.applyObesityEntry(pid, 'inna')).toBe(false);
    expect(opis(S.lista())).toEqual(TRZY);
  });

  it('w trakcie zapisu czeka na jego koniec i dołącza wpis do formularza; po zakończeniu wizyty — false', async () => {
    for (const jak of ['save', 'finish']) {
      const { U, pid, S } = await karta();
      await S.edytuj(pid, OSTATNIA); S.masa(73);
      const { visitId } = S.H.state(pid), zapis = S.H[jak](pid);
      await dodaj(U, pid, KONIEC);
      const wpis = S.H.applyObesityEntry(pid, visitId);
      expect(await zapis).toBe(true);
      expect(await wpis).toBe(jak === 'save');
      expect((await wiersz(U, pid, OSTATNIA)).payload.user.weight).toBe(73);
      if (jak === 'save') expect(opis(S.lista())).toEqual([...TRZY, 'end 2026-05-10 75']);
    }
  });
});
