// Okno „Zmień lek” (P-OTYLOSC-DO-KARTY, etap 5, PR 5d; teksty i układ: docs/OTYLOSC_ETAP5_USTALENIA.md). Jeden zapis daje Zakończenie
// dotychczasowego i Włączenie nowego leku. PRODUKCYJNE moduły i prawdziwy sejf (karta-zdarzen-otylosci.mjs). Dane wyłącznie FIKCYJNE.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { krok, ustawZegar } from '../support/flota-dziennika.mjs';
import { DZIEN, kartaZdarzen } from '../support/karta-zdarzen-otylosci.mjs';
import { BEZ_LEKU, WEGOVY, dane, opis, punkt } from '../support/wizyta-listy-otylosci.mjs';

beforeEach(ustawZegar);
afterEach(() => { vi.useRealTimers(); });

const TRWA = [punkt('fikc-1', 'start', '2026-03-10', 80), punkt('fikc-2', 'continue', '2026-06-10', 76)];
const PO_ZMIANIE = [...opis(TRWA), `end ${DZIEN} 74`, `start ${DZIEN} 74`], PO_POLOWIE = PO_ZMIANIE.slice(0, 3);
const MOUNJARO = { vdoLek: 'mounjaro', vdoDawka: '2,5 mg / tydz.' };
const POLOWA = 'Zapisano tylko zakończenie Wegovy. Mounjaro jeszcze nie.';
const BEZ_NOWEGO = 'Leczenie Wegovy zakończone, nowego leku nie zapisano. Dodaj go przez „+ Włączenie”.';

async function zmien(gdzie = 'edycja', nad = {}) {
  const X = await kartaZdarzen(gdzie, { lista: TRWA, ...nad });
  await X.otworz('Zmień lek');
  return X;
}
/** Sejf odmawia od drugiego nowego wpisu akcji (`potem` — jeszcze coś po odmowie); zwraca naprawę. */
function psujDrugi(X, potem = () => {}) {
  X.awaria.savePatientNoteOnce = async (f, nota, ...r) => {
    const v = X.D.odkoduj(nota);
    if (v.op === 'zapis' && v.dane.type === 'start') { potem(); throw new Error('fikcyjna awaria'); }
    return f(nota, ...r);
  };
  return () => { Object.keys(X.awaria).forEach((k) => delete X.awaria[k]); krok(); };
}
async function polowa(X) {
  const napraw = psujDrugi(X);
  X.wpisz(MOUNJARO);
  X.zapisz();
  await X.koniec();
  await vi.waitFor(() => expect(X.bledy()).toBe(POLOWA));
  return napraw;
}
/** Wpis zapisany w tym czasie przez drugie okno. */
async function drugieOkno(X, ...wpis) {
  const stan = X.D.zloz(await X.prawdziwy.listPatientNotesForPatient(X.pid), TRWA);
  for (const v of X.D.planNowego(stan, X.pid, dane(...wpis)).wersje) await X.prawdziwy.savePatientNoteOnce(X.D.zakoduj(X.pid, v));
  krok();
}
const nowe = async (X) => (await X.wersje()).filter((v) => v.dane.dateISO === DZIEN);

describe('okno', () => {
  it('dotychczasowy lek z dawką, pozostałe leki bez podpowiedzi, data i pomiar z wizyty; fokus na liście leków', async () => {
    const X = await zmien();
    expect(X.pola()).toEqual(['vdoLek', 'vdoDawka', 'vdoNote']);
    expect(X.teksty('vdo-krotka')).toEqual(['Wegovy · 1 mg / tydz.', '28.10.2026', '74 kg · 163 cm']);
    expect(X.teksty('vdo-label')).toEqual(['Dotychczasowy lek', 'Nowy lek (cykl 2)', 'Dawka', 'Data zmiany leku', 'Pomiar', 'Komentarz (opcjonalnie)']);
    expect([X.teksty('vdo-dialog-title'), X.teksty('vdo-dialog-sub')]).toEqual([['Zmień lek'], ['Fikcyjna Lustrzana']]);
    expect(X.pole('vdoLek').children.map((o) => o.textContent)).toEqual(['Wybierz lek', 'Saxenda', 'Mysimba', 'Mounjaro']);
    expect([X.pole('vdoLek').value, X.pole('vdoDawka').disabled, X.pole('vdoNote').getAttribute('placeholder')]).toEqual(['', true, 'np. powód zmiany']);
    await vi.waitFor(() => expect(X.dom.activeElement).toBe(X.pole('vdoLek')));
    X.zapisz();
    expect(X.bledy()).toBe('Wybierz lek.');
    X.wpisz({ vdoLek: 'mounjaro' });
    X.zapisz();
    expect(X.bledy()).toBe('Nie podano dawki. Zapisać bez niej?');
    expect(await X.wersje()).toEqual([]);
  });

  it('jeden zapis, dwa wpisy: ta sama data i pomiar, dawka starego leku tylko w Zakończeniu, komentarz tylko we Włączeniu; podwójne kliknięcie', async () => {
    const X = await zmien('nowa');
    X.wpisz({ ...MOUNJARO, vdoNote: 'fikcyjny powód' });
    X.zapisz();
    X.zapisz();
    await X.koniec();
    expect([X.okno(), X.komunikat(), await X.lista()]).toEqual([null, 'Zmieniono lek: Wegovy → Mounjaro.', PO_ZMIANIE]);
    const [koniec, start, ...reszta] = await nowe(X), pomiar = { dateISO: DZIEN, weight: 74, height: 163, weightSource: 'gabinet', heightSource: 'gabinet', ageYears: 13, ageMonths: 9 };
    expect(reszta).toEqual([]);
    expect(koniec.dane).toMatchObject({ ...pomiar, type: 'end', ...WEGOVY, dose: '1 mg / tydz.', comment: '' });
    expect(start.dane).toMatchObject({ ...pomiar, type: 'start', drug: 'Mounjaro (tirzepatyd) – s.c. 1×/tydz.', dose: '2,5 mg / tydz.', comment: 'fikcyjny powód' });
    expect([koniec.wizyta, await X.leczony('wegovy'), await X.leczony('mounjaro')]).toEqual([start.wizyta, false, true]);
    expect(X.przyciski()).toEqual(['+ Kontynuacja', 'Więcej']);
  });

  it('bez dawki po zgodzie: nowy lek nie dostaje dawki dotychczasowego', async () => {
    const X = await zmien();
    X.wpisz({ vdoLek: 'mounjaro' });
    X.zapisz();
    X.wOknie('Zapisz bez dawki').click();
    await X.koniec();
    expect((await nowe(X)).map((v) => v.dane.dose || '')).toEqual(['1 mg / tydz.', '']);
  });

  it('inna data: odmowy przed ostatnim wpisem i bez wzrostu, potem oba wpisy od pacjenta', async () => {
    const X = await zmien();
    X.wpisz(MOUNJARO);
    X.wOknie('Inna data lub pomiar').click();
    X.skad('pacjent');
    X.zapisz();
    expect(X.bledy()).toBe('Podaj datę zmiany leku.');
    X.wpisz({ vdoDate: '2026-06-09', vdoW: '75' });
    X.zapisz();
    expect(X.bledy()).toBe('Ostatni wpis jest z 10.06.2026. Podaj tę datę albo późniejszą.');
    X.wpisz({ vdoDate: '2026-07-01' });
    X.zapisz();
    expect(X.bledy()).toBe('Zmiana leku wymaga wzrostu. Wpisz go w cm, np. 163,5.');
    X.wpisz({ vdoH: '162' });
    X.zapisz();
    await X.koniec();
    expect(await X.lista()).toEqual([...opis(TRWA), 'end 2026-07-01 75', 'start 2026-07-01 75']);
    expect((await X.wersje()).slice(-2).map((v) => [v.dane.weightSource, v.wizyta.pomiar])).toEqual([['pacjent', undefined], ['pacjent', undefined]]);
  });

  it('brak wzrostu w wizycie: odmowa od razu, u dziecka i u dorosłego', async () => {
    for (const nad of [{}, { lista: TRWA.map((p) => ({ ...p, ageYears: 30 })), urodzenie: '1996-01-05' }]) {
      const X = await zmien('nowa', { ...nad, wzrost: null });
      expect([X.bledy(), X.pola()]).toEqual(['Zmiana leku wymaga wzrostu. Wpisz go w Analizie.', ['vdoLek', 'vdoDawka', 'vdoNote']]);
    }
  });

  it('wizyta bez pomiaru: pola od razu, od pacjenta, z dzisiejszą datą i wzrostem', async () => {
    const X = await zmien('nowa', { masa: null, wzrost: null });
    expect([X.pola(), X.pole('vdoDate').value]).toEqual([['vdoLek', 'vdoDawka', 'vdoDate', 'vdoW', 'vdoH', 'vdoNote'], X.D.dzisISO()]);
    expect(X.okno().querySelector('[data-skad="pacjent"]').getAttribute('aria-checked')).toBe('true');
    X.wpisz({ ...MOUNJARO, vdoDate: DZIEN, vdoW: '74', vdoH: '163' });
    X.zapisz();
    await X.koniec();
    expect([X.komunikat(), await X.lista()]).toEqual(['Zmieniono lek: Wegovy → Mounjaro.', PO_ZMIANIE]);
  });

  it('bez daty urodzenia: podany wiek trafia do obu wpisów', async () => {
    const X = await zmien('nowa', { lista: TRWA.map((p) => ({ ...p, ageYears: 0, ageMonths: 0 })), urodzenie: '' });
    expect(X.teksty('vdo-label')).toContain('Wiek w dniu zmiany leku');
    X.wpisz(MOUNJARO);
    X.zapisz();
    expect(X.bledy()).toBe('Podaj wiek: lata i miesiące (0–11).');
    X.wpisz({ vdoLata: '13', vdoMies: '9' });
    X.zapisz();
    await X.koniec();
    expect((await nowe(X)).map((v) => [v.dane.type, v.dane.ageYears, v.dane.ageMonths])).toEqual([['end', 13, 9], ['start', 13, 9]]);
  });

  it('leczenie bez Włączenia i dawny cykl z różnymi lekami: kończy się lek ostatniego wpisu, z jego dawką', async () => {
    const saxenda = { drug: 'Saxenda (liraglutyd) – s.c. 1×/dobę', substance: 'Liraglutyd (agonista receptora GLP‑1)', dose: '3 mg / dobę' };
    const X = await zmien('edycja', { lista: [TRWA[1], punkt('fikc-3', 'continue', '2026-08-10', 75, saxenda)] });
    expect([X.teksty('vdo-krotka')[0], X.pole('vdoLek').children.map((o) => o.textContent)]).toEqual(['Saxenda · 3 mg / dobę', ['Wybierz lek', 'Wegovy', 'Mysimba', 'Mounjaro']]);
    X.wpisz(MOUNJARO);
    X.zapisz();
    await X.koniec();
    expect([X.komunikat(), (await nowe(X)).map((v) => [v.dane.type, v.dane.dose])]).toEqual(['Zmieniono lek: Saxenda → Mounjaro.', [['end', '3 mg / dobę'], ['start', '2,5 mg / tydz.']]]);
  });

  it('dawny lek nie zapisany: cała lista leków i zdanie bez jego nazwy', async () => {
    const X = await zmien('edycja', { lista: TRWA.map((p) => ({ ...p, ...BEZ_LEKU, dose: '' })) });
    expect([X.teksty('vdo-krotka')[0], X.pole('vdoLek').children.length]).toEqual(['lek nie zapisany', 5]);
    X.wpisz(MOUNJARO);
    X.zapisz();
    await X.koniec();
    expect(X.komunikat()).toBe('Zmieniono lek na Mounjaro.');
  });
});

describe('gdy coś się nie uda', () => {
  it('połowa: okno zostaje z zablokowanymi polami, „Zapisz Mounjaro” kończy ten sam plan', async () => {
    const X = await zmien(), napraw = await polowa(X);
    expect([X.wOknie('Zapisz Mounjaro').disabled, X.pole('vdoLek').disabled, X.wOknie('Inna data lub pomiar').disabled, X.okno().vildaUnsaved()]).toEqual([false, true, true, true]);
    expect([X.wOknie('Zamknij').disabled, X.wOknie('Anuluj')], 'Zakończenia zamknięcie okna nie cofa').toEqual([false, undefined]);
    expect((await nowe(X)).map((v) => v.dane.type)).toEqual(['end']);
    X.zapisz(); // sejf nadal odmawia
    await X.koniec();
    await vi.waitFor(() => expect(X.bledy()).toBe(POLOWA));
    napraw();
    X.zapisz();
    await X.koniec();
    expect([X.okno(), X.komunikat(), await X.lista(), (await nowe(X)).length]).toEqual([null, 'Zmieniono lek: Wegovy → Mounjaro.', PO_ZMIANIE, 2]);
  });

  it('zamknięcie po połowie: wizyta się zapisuje, listy znają zakończenie, nowy lek dodaje „+ Włączenie”', async () => {
    const X = await zmien(), napraw = await polowa(X);
    X.wOknie('Zamknij').click();
    expect(X.Wi.trwaZdarzenie(X.pid)).toBe(true);
    await X.koniec();
    expect([X.okno(), X.komunikat(), await X.lista(), await X.leczony(), X.przyciski(), X.wyjscia.size]).toEqual([null, BEZ_NOWEGO, PO_POLOWIE, false, ['+ Włączenie'], 0]);
    napraw();
    await X.otworz('Włączenie');
    X.wpisz(MOUNJARO);
    X.zapisz();
    await X.koniec();
    expect([X.komunikat(), await X.lista()]).toEqual(['Zapisano Włączenie: Mounjaro.', PO_ZMIANIE]);
  });

  it('zamknięcie po połowie i nieudany zapis wizyty: to samo zdanie, a żółta linia zostaje widoczna', async () => {
    const X = await zmien();
    await polowa(X);
    X.S.bladZapisu = true;
    X.wOknie('Zamknij').click();
    await X.koniec();
    expect([X.komunikat(), X.karta.sekcja.querySelector('.vdo-msg-warn').hasAttribute('data-zamiast-linii')]).toEqual([BEZ_NOWEGO, false]);
  });

  it('po połowie drugie okno włączyło lek: ponowienie nie dubluje leczenia i nie każe go dodawać', async () => {
    const X = await zmien(), napraw = await polowa(X);
    napraw();
    await drugieOkno(X, 'start', DZIEN, 74, WEGOVY);
    X.zapisz();
    await X.koniec();
    expect([X.okno(), X.komunikat(), (await nowe(X)).map((v) => v.dane.type).sort()]).toEqual([null, 'Zakończono leczenie: Wegovy.', ['end', 'start']]);
  });

  it('po połowie zmienił się pomiar wizyty: ponowienie nic nie da, więc okno się zamyka', async () => {
    const X = await zmien(), napraw = await polowa(X);
    napraw();
    X.pomiar(73);
    X.zapisz();
    await X.koniec();
    expect([X.okno(), X.komunikat(), (await nowe(X)).length]).toEqual([null, BEZ_NOWEGO, 1]);
  });

  it('nie wiadomo, czy zapisało się Zakończenie, a lekarz zamyka okno: wizyta się zapisuje i Karta mówi, że nowego leku nie ma', async () => {
    const X = await zmien();
    X.awaria.savePatientNoteOnce = async (f, nota, ...r) => {
      const wynik = await f(nota, ...r), v = X.D.odkoduj(nota);
      if (v.op !== 'zapis' || v.dane.type !== 'end') return wynik;
      X.awaria.listPatientNotesForPatient = async () => { throw new Error('odczyt'); };
      throw new Error('połączenie');
    };
    X.wpisz(MOUNJARO);
    X.zapisz();
    await vi.waitFor(() => expect(X.bledy()).toBe('Nie wiadomo, czy wpis się zapisał. Spróbuj ponownie.'));
    Object.keys(X.awaria).forEach((k) => delete X.awaria[k]);
    X.wOknie('Zamknij').click();
    await X.koniec();
    expect([X.komunikat(), await X.lista(), await X.leczony(), X.przyciski()]).toEqual([BEZ_NOWEGO, PO_POLOWIE, false, ['+ Włączenie']]);
  });

  it('drugie okno zmieniło dawkę i lek: nowa lista leków, a Zakończenie dostaje to, co jest w dzienniku', async () => {
    const X = await zmien();
    await drugieOkno(X, 'continue', '2026-08-01', 75, { drug: 'Saxenda (liraglutyd) – s.c. 1×/dobę', substance: 'Liraglutyd (agonista receptora GLP‑1)', dose: '3 mg / dobę' });
    X.wpisz(MOUNJARO);
    X.zapisz();
    await X.koniec();
    await vi.waitFor(() => expect(X.bledy()).toBe('Lek albo dawka się zmieniły. Sprawdź dane w oknie i zapisz ponownie.'));
    expect([X.teksty('vdo-krotka')[0], X.pole('vdoLek').value, X.pole('vdoLek').children.map((o) => o.textContent), await nowe(X)])
      .toEqual(['Saxenda · 3 mg / dobę', '', ['Wybierz lek', 'Wegovy', 'Mysimba', 'Mounjaro'], []]);
    X.wpisz(MOUNJARO);
    X.zapisz();
    await X.koniec();
    expect([X.komunikat(), (await nowe(X)).map((v) => v.dane.dose)]).toEqual(['Zmieniono lek: Saxenda → Mounjaro.', ['3 mg / dobę', '2,5 mg / tydz.']]);
  });

  it('nie wiadomo, czy nowy lek się zapisał: po zamknięciu rozstrzyga dziennik', async () => {
    const X = await zmien();
    X.awaria.savePatientNoteOnce = async (f, nota, ...r) => {
      const wynik = await f(nota, ...r), v = X.D.odkoduj(nota);
      if (v.op !== 'zapis' || v.dane.type !== 'start') return wynik;
      X.awaria.listPatientNotesForPatient = async () => { throw new Error('odczyt'); };
      throw new Error('połączenie');
    };
    X.wpisz(MOUNJARO);
    X.zapisz();
    await vi.waitFor(() => expect(X.bledy()).toBe('Nie wiadomo, czy wpis się zapisał. Spróbuj ponownie.'));
    Object.keys(X.awaria).forEach((k) => delete X.awaria[k]);
    X.wOknie('Zamknij').click();
    await X.koniec();
    expect([X.komunikat(), await X.lista()]).toEqual(['Zmieniono lek: Wegovy → Mounjaro.', PO_ZMIANIE]);
  });

  it('drugie okno zmieniło dziennik przed zapisem: odmowa z dzisiejszą datą i żadnego z dwóch wpisów', async () => {
    const X = await zmien();
    await drugieOkno(X, 'continue', '2026-11-02', 73);
    X.wpisz(MOUNJARO);
    X.zapisz();
    await X.koniec();
    await vi.waitFor(() => expect(X.bledy()).toBe('Ostatni wpis jest z 02.11.2026. Podaj tę datę albo późniejszą.'));
    expect(await nowe(X)).toEqual([]);
  });
});
