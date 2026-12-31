// „Usuń”, „Cofnij” i „Przywróć” w Karcie (etap 6, PR 6b; docs/OTYLOSC_ETAP6_USTALENIA.md § 2, § 5, § 7). Usunięcie dopisuje wycofanie:
// żadna wersja nie znika z dziennika. PRODUKCYJNE moduły i prawdziwy sejf (karta-zdarzen-otylosci.mjs). Dane wyłącznie FIKCYJNE.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { krok, ustawZegar } from '../support/flota-dziennika.mjs';
import { DZIEN, kartaZdarzen } from '../support/karta-zdarzen-otylosci.mjs';
import { dane, opis, punkt } from '../support/wizyta-listy-otylosci.mjs';

beforeEach(ustawZegar);
afterEach(() => { vi.useRealTimers(); });

const SAXENDA = { drug: 'Saxenda (liraglutyd 3 mg, 1 × dziennie)', substance: 'Liraglutyd (agonista receptora GLP‑1)', dose: '0,6 mg / dobę' };
const WL = punkt('fikc-1', 'start', '2026-03-10', 80), KO = punkt('fikc-2', 'continue', '2026-06-10', 76), TRWA = [WL, KO];
const D28 = '28.10.2026', ZAPIS = 'Zapisze się też cała ta wizyta.';

/** Dzień zegara testu: rośnie między testami i potrafi przejść przez północ. */
const dzis = () => { const d = new Date(); return `${String(d.getDate()).padStart(2, '0')}.${d.getMonth() + 1}.${d.getFullYear()}`; };
/** Usunięcie przez małe okno, do końca zapisu. */
async function usun(X, nazwa) { const okno = X.usun(nazwa); X.wOknie('Usuń').click(); await X.koniec(); return okno; }
async function zmienLek(X) {
  await X.otworz('Zmień lek');
  X.wpisz({ vdoLek: 'mounjaro', vdoDawka: '2,5 mg / tydz.' });
  X.zapisz(); await X.koniec();
}
async function zakoncz(X) { await X.otworz('Zakończ leczenie'); X.zapisz(); await X.koniec(); }
const wszystkie = async (X) => (await X.prawdziwy.listPatientNotesForPatient(X.pid)).length;

describe('od wpisu do wpisu: usunięcie, „Cofnij” i listy pacjentów od razu', () => {
  it('Zakończenie: leczenie znowu trwa, lista „aktualnie leczeni” zna to od razu; „Cofnij” oddaje', async () => {
    const X = await kartaZdarzen('edycja', { lista: TRWA });
    await zakoncz(X);
    expect([await X.leczony(), X.akcje(DZIEN)]).toEqual([false, ['Popraw', 'Usuń']]);
    const przed = await wszystkie(X);
    expect(await usun(X, `Zakończenie z ${D28}`)).toEqual([`Usunąć Zakończenie z ${D28}?`, 'Fikcyjna Lustrzana · Wegovy', 'Leczenie Wegovy będzie znowu aktywne.']);
    expect([X.okno(), X.komunikat(), await X.wpisy(), await X.lista(), await X.leczony()]).toEqual([null, `Usunięto Zakończenie z ${D28}.`, opis(TRWA), opis(TRWA), true]);
    expect(await wszystkie(X)).toBe(przed + 1); // dopisane wycofanie; nic nie zniknęło
    await vi.waitFor(() => expect(X.dom.activeElement).toBe(X.cofnij()));
    X.cofnij().click(); await X.koniec();
    expect([X.komunikat(), X.cofnij(), await X.lista(), await X.leczony()]).toEqual([`Przywrócono Zakończenie z ${D28}.`, null, [...opis(TRWA), `end ${DZIEN} 74`], false]);
  });

  it('zmiana leku: jedno okno, jeden wiersz w „Usuniętych”, listy „lek X”; z każdego z dwóch wpisów to samo', async () => {
    for (const nazwa of ['Zakończenie', 'Włączenie']) {
      const X = await kartaZdarzen('edycja', { lista: TRWA });
      await zmienLek(X);
      expect([await X.leczony('wegovy'), await X.leczony('mounjaro')]).toEqual([false, true]);
      expect(await usun(X, `${nazwa} z ${D28}`)).toEqual([`Usunąć zmianę leku z ${D28}?`, 'Fikcyjna Lustrzana', 'Usunie się Zakończenie Wegovy i Włączenie Mounjaro.', 'Leczenie Wegovy będzie znowu aktywne.']);
      expect([X.komunikat(), await X.lista(), await X.leczony('wegovy'), await X.leczony('mounjaro')]).toEqual([`Usunięto zmianę leku z ${D28}.`, opis(TRWA), true, false]);
      expect(await X.usuniete()).toEqual([[`${D28} · Zmiana leku: Wegovy → Mounjaro — usunięto ${dzis()}`, 'Przywróć']]);
      X.przywroc(); await X.koniec();
      expect([X.komunikat(), await X.lista(), await X.leczony('wegovy'), await X.leczony('mounjaro')]).toEqual([`Przywrócono zmianę leku z ${D28}.`, [...opis(TRWA), `end ${DZIEN} 74`, `start ${DZIEN} 74`], false, true]);
      expect(await X.usuniete()).toEqual([]);
    }
  });

  it('jedyny wpis leczenia: sekcja zostaje z „Cofnij” i „+ Włączenie”; po cofnięciu leczenie trwa', async () => {
    const X = await kartaZdarzen('nowa', { lista: [] });
    await X.otworz('Włączenie');
    X.wpisz({ vdoLek: 'wegovy', vdoDawka: '0,25 mg / tydz.' });
    X.zapisz(); await X.koniec();
    expect(await usun(X, `Włączenie z ${D28}`)).toEqual([`Usunąć Włączenie z ${D28}?`, 'Fikcyjna Lustrzana · Wegovy']);
    expect([X.cofnij().textContent, X.przyciski(), await X.lista(), await X.leczony()]).toEqual(['Cofnij', ['+ Włączenie'], [], false]);
    X.cofnij().click(); await X.koniec();
    expect([await X.lista(), await X.leczony()]).toEqual([[`start ${DZIEN} 74`], true]);
  });
});

describe('układ po usunięciu jedynego wpisu i dawne „Cofnij”', () => {
  it('„Cofnij” zaraz pod nagłówkiem, potem „+ Włączenie”, zwinięte objaśnienia i „Usunięte wpisy”', async () => {
    const X = await kartaZdarzen('nowa', { lista: [] });
    await X.otworz('Włączenie');
    X.wpisz({ vdoLek: 'wegovy', vdoDawka: '0,25 mg / tydz.' });
    X.zapisz(); await X.koniec();
    await usun(X, `Włączenie z ${D28}`);
    const czesci = X.karta.sekcja.children.filter((x) => !x.hidden && x.textContent).map((x) => x.className.split(' ')[0]);
    expect(czesci).toEqual(['vdo-title', 'vdo-cofnij', 'vdo-head-actions', 'vdo-jak-blok', 'vdo-more']);
    expect([X.karta.sekcja.querySelector('.vdo-jak').getAttribute('aria-expanded'), X.karta.sekcja.querySelector('.vdo-jak-tresc').hidden]).toEqual(['false', true]);
  });

  it('otwarcie okna wpisu, którego nie da się cofnąć, i „Wróć” zostawiają dawne „Cofnij”; usunięcie je zdejmuje', async () => {
    const X = await kartaZdarzen('edycja', { lista: [] });
    await X.dopisz(dane('start', '2026-09-01', 80)); await X.dopisz(dane('end', '2026-09-01', 80));
    await X.dopisz(dane('continue', '2026-10-01', 78), false); await X.dopisz(dane('continue', '2026-10-05', 77), false);
    await usun(X, 'Kontynuację z 05.10.2026');
    expect(X.usun('Zakończenie z 01.09.2026')).toContain('Tego nie można cofnąć.');
    X.wOknie('Wróć').click(); await X.rysuj();
    expect(X.cofnij()?.textContent).toBe('Cofnij');
    await usun(X, 'Zakończenie z 01.09.2026');
    expect([!!X.cofnij(), X.komunikat()]).toEqual([false, 'Usunięto Zakończenie z 01.09.2026.']);
  });
});

describe('zdania okna i odwracalność (skutekUsuniecia)', () => {
  const pusta = () => kartaZdarzen('edycja', { lista: TRWA });
  const skutek = async (X, id) => { const s = await X.stan(); return X.w.VildaDziennikOtylosciUI._internal.skutekUsuniecia(s, X.D.wpisPoId(s, id), X.wiazanie().visitContext.visitId); };
  it('Włączenie z dalszymi wpisami: ocena się wstrzyma; Kontynuacja: bez zdania', async () => {
    const X = await kartaZdarzen('edycja', { lista: [] });
    await X.dopisz(dane('start', '2026-09-01', 80)); await X.dopisz(dane('continue', '2026-10-01', 78));
    expect(X.usun('Włączenie z 01.09.2026').slice(2)).toEqual(['Bez Włączenia ocena leczenia się wstrzyma.']);
    X.wOknie('Wróć').click();
    expect(X.usun('Kontynuację z 01.10.2026')).toEqual(['Usunąć Kontynuację z 01.10.2026?', 'Fikcyjna Lustrzana · Wegovy']);
  });

  it('Zakończenie z dnia Włączenia rozdziela jedno leczenie: po usunięciu nie ma powrotu, więc nie ma „Cofnij”', async () => {
    const X = await kartaZdarzen('edycja', { lista: [] });
    await X.dopisz(dane('start', '2026-09-01', 80)); await X.dopisz(dane('end', '2026-09-01', 80)); await X.dopisz(dane('continue', '2026-10-01', 78), false);
    expect((await usun(X, 'Zakończenie z 01.09.2026')).slice(2)).toEqual(['Oba cykle połączą się w jedno leczenie. Ocena policzy się od 01.09.2026.', 'Tego nie można cofnąć.']);
    expect([X.cofnij(), X.komunikat(), await X.wpisy()]).toEqual([null, 'Usunięto Zakończenie z 01.09.2026.', ['start 2026-09-01 80', 'continue 2026-10-01 78']]);
    const [wiersz] = await X.usuniete();
    expect(wiersz.slice(0, 2)).toEqual([`01.09.2026 · Zakończenie · 80 kg — usunięto ${dzis()}`, 'Przywróć (nieaktywny)']);
    expect(wiersz[2]).toMatch(/^Nie można przywrócić: /);
  });

  it('Włączenie nowego leku tego samego dnia, ale nie para (inna wizyta): poprzednie pozostaje zakończone', async () => {
    const X = await pusta();
    await X.dopisz(dane('end', '2026-10-01', 75), false);
    const nowe = await X.dopisz(dane('start', '2026-10-01', 75, SAXENDA));
    expect(await skutek(X, nowe)).toMatchObject({ ok: true, para: null, czego: 'Włączenie z 01.10.2026', zdania: ['Leczenie Wegovy pozostanie zakończone.'], odwracalne: true });
  });

  it('nieaktywne „Usuń” z powodem: dalsze wpisy nowego leku, następne leczenie, rada tylko wtedy, gdy pomoże', async () => {
    const X = await pusta();
    await zmienLek(X);
    await X.dopisz({ ...dane('continue', '2026-10-30', 73), drug: 'Mounjaro (tirzepatyd) – s.c. 1×/tydz.', substance: 'Tirzepatyd (agonista receptorów GIP i GLP‑1)' }, false);
    for (const r of ['Zakończenie', 'Włączenie']) {
      expect(X.akcje(DZIEN, r)).toEqual(['Popraw', 'Usuń (nieaktywny)', 'Najpierw usuń późniejsze wpisy Mounjaro.']);
      X.przyWpisie(`Usuń ${r} z ${D28}`).click();
      expect(X.okno()).toBe(null);
    }
    const Y = await pusta(); // Zakończenie z tej wizyty, a po nim leczenie dodane poza nią
    const koniec = await Y.dopisz(dane('end', '2026-10-01', 75));
    await Y.dopisz(dane('start', '2026-10-20', 75, SAXENDA), false);
    expect(await skutek(Y, koniec)).toEqual({ ok: false, para: null, powod: 'Po tym Zakończeniu jest następne leczenie, dlatego nie można go usunąć.' });
    const Z = await pusta(); // nowy lek tego samego dnia, ale zapisany poza tą wizytą: nie para
    const k2 = await Z.dopisz(dane('end', '2026-10-01', 75));
    const w2 = await Z.dopisz(dane('start', '2026-10-01', 75, SAXENDA), false);
    expect((await skutek(Z, k2)).powod).toBe('Po tym Zakończeniu jest następne leczenie, dlatego nie można go usunąć.'); // Włączenia z DocPro Karta nie usunie, więc rady nie daje
    expect((await skutek(Z, w2)).ok).toBe(true);
    const V = await pusta(); // ten sam lek od nowa tego samego dnia: nie para, ale oba z tej wizyty
    const k3 = await V.dopisz(dane('end', '2026-10-01', 75));
    const w3 = await V.dopisz(dane('start', '2026-10-01', 75));
    expect(await skutek(V, k3)).toEqual({ ok: false, para: null, powod: 'Najpierw usuń Włączenie Wegovy z tego dnia.' });
    expect((await skutek(V, w3)).ok).toBe(true);
    const R = await pusta(); // jak wyżej, ale nowe leczenie trwa dalej: po usunięciu Włączenia reguły i tak nie puszczą Zakończenia
    const k4 = await R.dopisz(dane('end', '2026-10-01', 75));
    const w4 = await R.dopisz(dane('start', '2026-10-01', 75)); await R.dopisz(dane('continue', '2026-10-20', 74), false);
    expect([(await skutek(R, k4)).powod, (await skutek(R, w4)).ok]).toEqual(['Po tym Zakończeniu jest następne leczenie, dlatego nie można go usunąć.', true]);
  });

  it('Kontynuacja, która zaczyna leczenie: „Cofnij” oddaje ją; z innym lekiem niż dalsze wpisy powrotu nie ma i okno to mówi', async () => {
    const X = await kartaZdarzen('edycja', { lista: [] });
    await X.dopisz(dane('continue', '2026-05-10', 78)); await X.dopisz(dane('continue', '2026-06-10', 76), false);
    expect((await usun(X, 'Kontynuację z 10.05.2026')).slice(2)).toEqual([]);
    X.cofnij().click(); await X.koniec();
    expect(await X.lista()).toEqual(['continue 2026-05-10 78', 'continue 2026-06-10 76']);
    const Y = await kartaZdarzen('edycja', { lista: [] });
    await Y.dopisz({ ...dane('continue', '2026-05-10', 78), ...SAXENDA }); await Y.dopisz(dane('continue', '2026-06-10', 76), false);
    expect((await usun(Y, 'Kontynuację z 10.05.2026')).slice(2)).toEqual(['Tego nie można cofnąć.']);
    expect([Y.cofnij(), Y.komunikat(), await Y.lista()]).toEqual([null, 'Usunięto Kontynuację z 10.05.2026.', ['continue 2026-06-10 76']]);
  });

  it('niezapisane zmiany wizyty: okno mówi, że zapisze się cała', async () => {
    const X = await kartaZdarzen('edycja', { lista: TRWA });
    await zakoncz(X);
    X.pomiar(73.5);
    expect(X.usun(`Zakończenie z ${D28}`).slice(2)).toEqual(['Leczenie Wegovy będzie znowu aktywne.', ZAPIS]);
  });
});

describe('okno: klawiatura i zamknięcie', () => {
  it('fokus na „Wróć”; „Wróć” i zamknięcie niczego nie zapisują, fokus wraca do przycisku', async () => {
    const X = await kartaZdarzen('edycja', { lista: TRWA });
    await zakoncz(X);
    const ile = await wszystkie(X), guzik = X.przyWpisie(`Usuń Zakończenie z ${D28}`);
    guzik.focus();
    X.usun(`Zakończenie z ${D28}`);
    await vi.waitFor(() => expect(X.dom.activeElement).toBe(X.wOknie('Wróć')));
    expect([X.okno().getAttribute('role'), X.okno().getAttribute('aria-describedby')]).toEqual(['dialog', 'vdoMaleT']);
    X.wOknie('Wróć').click();
    expect([X.okno(), await wszystkie(X), X.dom.activeElement === guzik]).toEqual([null, ile, true]);
  });
});

describe('„Przywróć” po odświeżeniu strony i poza wizytą', () => {
  it('ta sama otwarta wizyta: przycisk jest dalej, zmiana leku nadal jednym wierszem; „Cofnij” już nie', async () => {
    const X = await kartaZdarzen('edycja', { lista: TRWA });
    await zmienLek(X);
    await usun(X, `Włączenie z ${D28}`);
    const Y = await X.f5();
    expect([Y.w === X.w, Y.cofnij(), await Y.usuniete()]).toEqual([false, null, [[`${D28} · Zmiana leku: Wegovy → Mounjaro — usunięto ${dzis()}`, 'Przywróć']]]);
    Y.przywroc(); await Y.koniec();
    expect([await Y.lista(), await Y.leczony('mounjaro'), await Y.leczony('wegovy')]).toEqual([[...opis(TRWA), `end ${DZIEN} 74`, `start ${DZIEN} 74`], true, false]);
  });

  it('otwarta następna wizyta: zostaje „Dodaj ponownie w DocPro →”, bez „Cofnij”', async () => {
    const X = await kartaZdarzen('edycja', { lista: TRWA });
    await zakoncz(X);
    await usun(X, `Zakończenie z ${D28}`);
    expect(X.cofnij().textContent).toBe('Cofnij');
    const opisWiersza = expect.stringMatching(/^28\.10\.2026 · Zakończenie · 74 kg — usunięto \d\d\.11\.2026$/);
    const dawna = X.wiazanie().visitContext.visitId;
    await X.S.nowa(X.pid);
    expect([!!X.wiazanie().visitContext.visitId, X.wiazanie().visitContext.visitId === dawna]).toEqual([true, false]);
    await X.rysuj();
    expect([X.cofnij(), await X.usuniete()]).toEqual([null, [[opisWiersza, 'Dodaj ponownie w DocPro →']]]);
  });

  it('starsza wizyta i Karta w oknie: zdarzenia nie da się tam przywrócić ani przyciskiem, ani wprost', async () => {
    const X = await kartaZdarzen('edycja', { lista: TRWA });
    await zakoncz(X);
    await usun(X, `Zakończenie z ${D28}`);
    const id = (await X.stan()).wpisy.find((x) => x.stan === 'usuniety').entryId, ile = await wszystkie(X);
    X.prezentacja = 'okno';
    await X.rysuj();
    expect((await X.usuniete())[0][1]).toBe('Dodaj ponownie w DocPro →');
    const s = await X.stan(), ctx = { patientId: X.pid, stan: s, migawka: [], prezentacja: 'okno', homeContext: null, captureVisitBinding: X.wiazanie };
    await expect(X.w.VildaDziennikOtylosciUI._internal.przywroc(ctx, [id])).rejects.toThrow('Zmienisz w nowej albo ostatnio założonej wizycie.');
    expect(await wszystkie(X)).toBe(ile);
  });

  it('przywrócenie, którego reguły już nie przyjmą: nieaktywne z powodem', async () => {
    const X = await kartaZdarzen('edycja', { lista: TRWA });
    await zakoncz(X);
    await usun(X, `Zakończenie z ${D28}`);
    await X.dopisz(dane('end', DZIEN, 73.8), false);
    const [w0] = await X.usuniete();
    expect([X.cofnij(), w0[1]]).toEqual([null, 'Przywróć (nieaktywny)']);
    expect(w0[2]).toMatch(/^Nie można przywrócić: /);
  });
});

describe('gdy coś się nie uda', () => {
  it('nic nie zapisano: okno zostaje i mówi to; druga próba kończy pracę', async () => {
    const X = await kartaZdarzen('edycja', { lista: TRWA });
    await zakoncz(X);
    const ile = await wszystkie(X);
    X.awaria.savePatientNoteOnce = async () => { throw new Error('fikcyjna awaria'); };
    X.usun(`Zakończenie z ${D28}`); X.wOknie('Usuń').click(); await X.koniec();
    expect([X.bledy(), await wszystkie(X), X.wOknie('Usuń').disabled]).toEqual(['Nie zapisano. Spróbuj ponownie.', ile, false]);
    delete X.awaria.savePatientNoteOnce;
    X.wOknie('Usuń').click(); await X.koniec();
    expect([X.okno(), await X.lista(), await wszystkie(X)]).toEqual([null, opis(TRWA), ile + 1]);
  });

  it('nie wiadomo, czy się zapisało: „Spróbuj ponownie” idzie tym samym planem, bez drugiego wycofania', async () => {
    const X = await kartaZdarzen('edycja', { lista: TRWA });
    await zakoncz(X);
    const ile = await wszystkie(X);
    X.awaria.savePatientNoteOnce = async (f, ...a) => { await f(...a); X.awaria.listPatientNotesForPatient = async () => { throw new Error('fikcyjna awaria'); }; throw new Error('fikcyjna awaria'); };
    X.usun(`Zakończenie z ${D28}`); X.wOknie('Usuń').click(); await X.koniec();
    expect([X.bledy(), !!X.wOknie('Zamknij'), !!X.wOknie('Spróbuj ponownie')]).toEqual(['Nie wiadomo, czy zmiana się zapisała. Spróbuj ponownie.', true, true]);
    delete X.awaria.savePatientNoteOnce; delete X.awaria.listPatientNotesForPatient;
    X.wOknie('Spróbuj ponownie').click(); await X.koniec();
    expect([X.okno(), await X.lista(), await wszystkie(X), X.komunikat()]).toEqual([null, opis(TRWA), ile + 1, `Usunięto Zakończenie z ${D28}.`]);
  });

  const NIEPEWNE = 'Nie wiadomo, czy zmiana się zapisała. Spróbuj ponownie.';
  it.each([['Cofnij', 1], ['Przywróć', 1], ['Cofnij', 99], ['Przywróć', 99]])('niepewne „%s” (dziennik nie odpowiada %i razy): bez drugiej wersji, wizyta i lista na końcu aktualne', async (czym, ile) => {
    const X = await kartaZdarzen('edycja', { lista: TRWA });
    await zakoncz(X);
    await usun(X, `Zakończenie z ${D28}`);
    if (czym === 'Przywróć') await X.usuniete();
    const przed = await wszystkie(X), klik = () => (czym === 'Cofnij' ? X.cofnij().click() : X.przywroc());
    let bledow = 0;
    X.awaria.savePatientNoteOnce = async (f, ...a) => {
      await f(...a);
      X.awaria.listPatientNotesForPatient = async (g, ...b) => { bledow += 1; if (bledow > ile) return g(...b); throw new Error('fikcyjna awaria'); };
      throw new Error('fikcyjna awaria');
    };
    klik(); await X.koniec();
    delete X.awaria.savePatientNoteOnce; delete X.awaria.listPatientNotesForPatient; krok();
    if (ile > 1) {
      expect([X.komunikat().includes(NIEPEWNE), await X.lista()]).toEqual([true, opis(TRWA)]);
      klik(); await X.koniec(); // ta sama akcja: dziennik ma już ten wpis, zostaje zapis wizyty
    }
    expect([X.komunikat(), await wszystkie(X), await X.lista(), await X.leczony(), X.cofnij()]).toEqual([`Przywrócono Zakończenie z ${D28}.`, przed + 1, [...opis(TRWA), `end ${DZIEN} 74`], false, null]);
  });

  it('niepewne „Cofnij”, a wpisu w dzienniku nie ma: „Zmiany nie zapisano.” i przycisk działa dalej', async () => {
    const X = await kartaZdarzen('edycja', { lista: TRWA });
    await zakoncz(X);
    await usun(X, `Zakończenie z ${D28}`);
    let raz = true;
    X.awaria.savePatientNoteOnce = async () => { throw new Error('fikcyjna awaria'); };
    X.awaria.listPatientNotesForPatient = async (g, ...b) => { const r = await g(...b); if (!raz || !X.po) return r; raz = false; throw new Error('fikcyjna awaria'); };
    const zapisana = X.awaria.savePatientNoteOnce; X.awaria.savePatientNoteOnce = async (...a) => { X.po = true; return zapisana(...a); };
    X.cofnij().click(); await X.koniec();
    expect([raz, X.komunikat().includes('Zmiany nie zapisano.'), !!X.cofnij()]).toEqual([false, true, true]);
    Object.keys(X.awaria).forEach((k) => delete X.awaria[k]);
    X.cofnij().click(); await X.koniec();
    expect([X.komunikat(), await X.leczony()]).toEqual([`Przywrócono Zakończenie z ${D28}.`, false]);
  });

  /** Zapis numer `ktory` trafia do dziennika, ale zwraca błąd, a potem dziennik nie odpowiada. */
  function urwij(X, ktory = 1) {
    let n = 0;
    X.awaria.savePatientNoteOnce = async (f, ...a) => {
      n += 1;
      const wynik = await f(...a);
      if (n < ktory) return wynik;
      X.awaria.listPatientNotesForPatient = async () => { throw new Error('fikcyjna awaria'); };
      throw new Error('fikcyjna awaria');
    };
  }
  const napraw = (X) => { delete X.awaria.savePatientNoteOnce; delete X.awaria.listPatientNotesForPatient; krok(); };
  const PO_ZMIANIE = 'Zmianę zapisano, ale wizyty nie. Użyj „Zapisz zmiany”, żeby listy pacjentów były aktualne.';

  it('niepewne „Cofnij”, a Karta narysowała się od nowa: bez „Spróbuj ponownie”, zostaje zapis wizyty; ponowne „Usuń” i „Cofnij” działają naprawdę', async () => {
    const X = await kartaZdarzen('edycja', { lista: TRWA });
    await zakoncz(X);
    await usun(X, `Zakończenie z ${D28}`);
    urwij(X); X.cofnij().click(); await X.koniec(); napraw(X);
    expect(X.komunikat()).toContain(NIEPEWNE);
    await X.rysuj();
    expect([X.komunikat(), X.cofnij(), await X.wpisy()]).toEqual([PO_ZMIANIE, null, [...opis(TRWA), `end ${DZIEN} 74`]]);
    await usun(X, `Zakończenie z ${D28}`);
    X.cofnij().click(); await X.koniec();
    expect([X.komunikat(), await X.wpisy(), await X.lista(), await X.leczony()])
      .toEqual([`Przywrócono Zakończenie z ${D28}.`, [...opis(TRWA), `end ${DZIEN} 74`], [...opis(TRWA), `end ${DZIEN} 74`], false]);
  });

  it('niepewny drugi wpis przy „Cofnij” zmiany leku: nie „jeszcze nie”, tylko „Nie wiadomo”; ten sam przycisk kończy bez drugiej wersji', async () => {
    const X = await kartaZdarzen('edycja', { lista: TRWA });
    await zmienLek(X);
    await usun(X, `Zakończenie z ${D28}`);
    const przed = await wszystkie(X), guzik = X.cofnij();
    urwij(X, 2); guzik.click(); await X.koniec(); napraw(X);
    expect(X.komunikat()).toContain(NIEPEWNE);
    guzik.click(); await X.koniec();
    expect([X.komunikat(), await wszystkie(X), await X.lista()]).toEqual([`Przywrócono zmianę leku z ${D28}.`, przed + 2, await X.wpisy()]);
    expect(await X.wpisy()).toHaveLength(TRWA.length + 2);
  });

  it('wizyta się nie zapisała: usunięcie zostaje, zdanie mówi o wizycie, pasek „Cofnij” nie zasłania go', async () => {
    const X = await kartaZdarzen('edycja', { lista: TRWA });
    await zakoncz(X);
    X.S.bladZapisu = true;
    await usun(X, `Zakończenie z ${D28}`);
    expect(await X.wpisy()).toEqual(opis(TRWA));
    expect(X.komunikat()).toBe('Zmianę zapisano, ale wizyty nie. Użyj „Zapisz zmiany”, żeby listy pacjentów były aktualne.');
  });

  it('połowa zmiany leku: „Dokończ” kończy, „Zamknij” zapisuje to, co jest; drugi wpis usuwa się wtedy osobno', async () => {
    const POL = 'Usunięto tylko Włączenie Mounjaro. Zakończenie Wegovy jeszcze nie.';
    for (const dalej of ['Dokończ', 'Zamknij']) {
      const X = await kartaZdarzen('edycja', { lista: TRWA });
      await zmienLek(X);
      let n = 0;
      X.awaria.savePatientNoteOnce = async (f, ...a) => { n += 1; if (n > 1) throw new Error('fikcyjna awaria'); return f(...a); };
      X.usun(`Włączenie z ${D28}`); X.wOknie('Usuń').click(); await X.koniec();
      expect([X.bledy(), !!X.wOknie('Zamknij'), await X.wpisy()]).toEqual([POL, true, [...opis(TRWA), `end ${DZIEN} 74`]]); // dziennik bez niezgodności
      delete X.awaria.savePatientNoteOnce; krok();
      X.wOknie(dalej).click(); await X.koniec();
      expect(X.okno()).toBe(null);
      if (dalej === 'Dokończ') expect([await X.lista(), X.komunikat()]).toEqual([opis(TRWA), `Usunięto zmianę leku z ${D28}.`]);
      else {
        expect([await X.lista(), X.komunikat(), X.akcje(DZIEN), await X.leczony()]).toEqual([[...opis(TRWA), `end ${DZIEN} 74`], POL, ['Popraw', 'Usuń'], false]);
        expect((await X.usuniete())[0]).toEqual([expect.stringMatching(/^28\.10\.2026 · Włączenie · 74 kg — usunięto \d\d\.11\.2026$/), 'Przywróć']);
      }
    }
  });

  it('drugie urządzenie poprawiło ten wpis: bez usunięcia i bez nadpisania, okno każe otworzyć je ponownie', async () => {
    const X = await kartaZdarzen('edycja', { lista: TRWA });
    await zakoncz(X);
    X.usun(`Zakończenie z ${D28}`);
    const s = await X.stan(), wpis = s.wpisy.find((x) => x.punkt?.type === 'end'), plan = X.D.planPoprawki(s, X.pid, wpis.entryId, { ...X.D.normalizuj(wpis.punkt).dane, weight: 73.1 });
    for (const v of plan.wersje) await X.prawdziwy.savePatientNoteOnce(X.D.zakoduj(X.pid, v));
    krok();
    X.wOknie('Usuń').click(); await X.koniec();
    expect([X.bledy(), X.wOknie('Usuń').disabled]).toEqual(['Wpisy zmieniły się na innym urządzeniu albo w innej karcie. Otwórz okno ponownie.', true]);
    X.wOknie('Zamknij').click(); await X.rysowanie;
    expect([await X.wpisy(), X.usun(`Zakończenie z ${D28}`)[0]]).toEqual([[...opis(TRWA), `end ${DZIEN} 73.1`], `Usunąć Zakończenie z ${D28}?`]);
  });
});
