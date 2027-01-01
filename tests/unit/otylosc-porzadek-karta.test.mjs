// Pasek porządkowania zapisu w Karcie i okna napraw (etap 6, PR 6c; docs/OTYLOSC_ETAP6_USTALENIA.md § 2, § 4, § 5). Karta niczego nie
// poprawia sama: pasek otwiera okno, a zmianę zapisuje lekarz. PRODUKCYJNE moduły i prawdziwy sejf. Dane wyłącznie FIKCYJNE.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { krok, ustawZegar } from '../support/flota-dziennika.mjs';
import { DZIEN, kartaZdarzen } from '../support/karta-zdarzen-otylosci.mjs';
import { BEZ_LEKU, opis, punkt } from '../support/wizyta-listy-otylosci.mjs';

beforeEach(ustawZegar);
afterEach(() => { vi.useRealTimers(); });

const SAX = { drug: 'Saxenda (liraglutyd) – s.c. 1×/dobę', substance: 'Liraglutyd (agonista receptora GLP‑1)', dose: '3,0 mg / dobę' };
const MOU = { drug: 'Mounjaro (tirzepatyd) – s.c. 1×/tydz.', substance: 'Tirzepatyd (agonista receptorów GIP i GLP‑1)', dose: '5 mg / tydz.' };
const W1 = punkt('fikc-1', 'start', '2026-03-10', 80, { dose: '0,5 mg / tydz.' }), K1 = punkt('fikc-2', 'continue', '2026-06-09', 78);
const w = (d, kg, inne) => punkt('fikc-3', 'start', d, kg, inne), k = (d, kg, inne) => punkt('fikc-3', 'continue', d, kg, inne), z = (d, kg, inne) => punkt('fikc-3', 'end', d, kg, inne);
const M14 = [W1, K1, w('2026-07-14', 77, SAX)], ZMIANA = [W1, K1, k('2026-07-14', 77, SAX)], DWA = [W1, K1, w('2026-07-14', 77)];
const KTO = 'Fikcyjna Lustrzana', ZAPIS = 'Zapisze się też cała ta wizyta.', GOTOWE = 'Zapis uporządkowany.';
const karta = (lista, inne = {}, gdzie = 'edycja') => kartaZdarzen(gdzie, { lista, naKarcie: true, ...inne });
const ZMIENIONE = 'Wpisy zmieniły się na innym urządzeniu albo w innej karcie. Otwórz okno ponownie.';
const zapisz = async (X) => { X.zapisz(); await X.koniec(); };
/** Każdy wpis: [rodzaj, data, masa, lek, dawka]. */
const pelne = async (X) => (await X.stan()).punkty.map((p) => [p.type, p.dateISO, p.weight, X.w.VildaCykleLeczenia.nazwaLeku(p), p.dose]);
const wiersz = (typ, d, kg, lek, dawka) => [typ, d, kg, lek, dawka];
const PRZED = [wiersz('start', '2026-03-10', 80, 'Wegovy', '0,5 mg / tydz.'), wiersz('continue', '2026-06-09', 78, 'Wegovy', '1 mg / tydz.')];

describe('pasek: jedno zdanie i jeden przycisk', () => {
  it.each([
    ['dwa Włączenia, ten sam lek', DWA, ['Wegovy włączono dwa razy: 10.03.2026 i 14.07.2026.', 'Zmień drugie na Kontynuację', 'Była przerwa w leczeniu']],
    ['ten sam dzień: bez drugiego wyjścia', [W1, w('2026-03-10', 79)], ['Wegovy włączono dwa razy tego samego dnia: 10.03.2026.', 'Zmień drugie na Kontynuację']],
    ['pierwsze Włączenie bez leku: nazwa z drugiego', [{ ...W1, ...BEZ_LEKU }, w('2026-07-14', 77)], ['Wegovy włączono dwa razy: 10.03.2026 i 14.07.2026.', 'Zmień drugie na Kontynuację', 'Była przerwa w leczeniu']],
    ['oba bez leku', [{ ...W1, ...BEZ_LEKU }, w('2026-07-14', 77, BEZ_LEKU)], ['Leczenie włączono dwa razy: 10.03.2026 i 14.07.2026.', 'Zmień drugie na Kontynuację', 'Była przerwa w leczeniu']],
    ['inny lek (M14)', M14, ['14.07.2026 włączono Saxendę, a Wegovy nie zakończono.', 'Dopisz Zakończenie Wegovy']],
    ['leczenie bez Włączenia, potem Włączenie innego leku', M14.slice(1), ['14.07.2026 włączono Saxendę, a Wegovy nie zakończono.', 'Dopisz Zakończenie Wegovy']],
    ['Kontynuacja z innym lekiem', ZMIANA, ['Od 14.07.2026 jest Saxenda, a zmiany leku nie zapisano.', 'Zapisz zmianę leku', 'To pomyłka w leku']],
    ['kilka takich Kontynuacji: bez „To pomyłka”', [...ZMIANA, punkt('fikc-4', 'continue', '2026-08-11', 76, SAX)], ['Od 14.07.2026 jest Saxenda, a zmiany leku nie zapisano.', 'Zapisz zmianę leku']],
    ['zmiana leku w połowie', [W1, z('2026-07-14', 77), punkt('fikc-4', 'continue', '2026-07-14', 77, SAX)], ['14.07.2026 zakończono Wegovy, a Włączenia Saxendy nie zapisano.', 'Zmień wpis na Włączenie']],
    ['inny lek, potem znów poprzedni', [...ZMIANA, punkt('fikc-4', 'continue', '2026-08-11', 76)], ['Wpis z 14.07.2026 ma inny lek: Saxenda zamiast Wegovy.', 'Popraw lek']],
    ['Zakończenie z innym lekiem', [W1, z('2026-08-11', 77, SAX)], ['Zakończenie z 11.08.2026 ma inny lek: Saxenda zamiast Wegovy.', 'Popraw lek']],
    ['wpis przed Włączeniem', [punkt('fikc-0', 'continue', '2026-02-10', 81), W1], ['Przed Włączeniem z 10.03.2026 jest wpis z 10.02.2026.', 'Popraw wpis z 10.02.2026']],
    ['wcześniejsze Zakończenie bez leczenia', [z('2026-01-10', 82), W1], ['Zakończenie z 10.01.2026 nie należy do żadnego leczenia.', 'Unieważnij']],
    ['to samo przy wyłączonym unieważnianiu', [z('2026-01-10', 82), W1], ['Zakończenie z 10.01.2026 nie należy do żadnego leczenia.', 'Edytuj w DocPro →'], { uniewaznianie: false }],
    ['Włączenie bez daty', [{ ...W1, dateISO: '' }, K1], ['Włączenie nie ma daty.', 'Uzupełnij datę']],
    ['trzy Włączenia: żadnej naprawy reguły nie przyjmą', [W1, w('2026-06-09', 78), punkt('fikc-4', 'start', '2026-07-14', 77)], ['Wegovy włączono 3 razy: 10.03.2026, 09.06.2026 i 14.07.2026.']],
    ['trzy Włączenia różnych leków', [W1, w('2026-06-09', 78, SAX), punkt('fikc-4', 'start', '2026-07-14', 77)], ['Leczenie włączono 3 razy: 10.03.2026, 09.06.2026 i 14.07.2026.']],
  ])('%s', async (_n, lista, oczekiwany, inne) => {
    const X = await karta(lista, inne);
    expect(X.pasek()).toEqual(oczekiwany);
    expect(X.karta.porzadek.wpisy.length).toBeGreaterThan(0);
    expect((await X.wersje()).length).toBe(0); // samo pokazanie niczego nie zapisuje
  });

  it('zalecanej naprawy reguły nie przyjmą: stoi tylko druga', async () => {
    const X = await karta([punkt('1768000000001-b', 'start', '2026-03-10', 80), punkt('1768000000000-a', 'continue', '2026-03-10', 80, SAX)]);
    expect(X.pasek()).toEqual(['Od 10.03.2026 jest Saxenda, a zmiany leku nie zapisano.', 'To pomyłka w leku']);
    expect(X.napraw('To pomyłka w leku')[0]).toBe('Popraw Kontynuację');
    await zapisz(X);
    X.wOknie('Zapisz mimo to').click(); await X.koniec();
    expect([X.komunikat(), X.pasek()]).toEqual([GOTOWE, null]);
  });

  it('zapis bez problemów: paska nie ma', async () => {
    const X = await karta([W1, K1]);
    expect([X.pasek(), X.karta.porzadek]).toEqual([null, null]);
  });

  it('wpis z dwiema wersjami ma pierwszeństwo: jego pasek zamiast porządkowania', async () => {
    const X = await karta([W1, K1]);
    const numer = await X.dopisz({ ...X.D.normalizuj(w('2026-07-14', 77, SAX)).dane, weightSource: 'gabinet', heightSource: 'gabinet' });
    expect(X.pasek()[1]).toBe('Dopisz Zakończenie Wegovy');
    const s = await X.stan();
    const plany = [76.5, 76.8].map((weight) => X.D.planPoprawki(s, X.pid, numer, { ...X.D.normalizuj(s.punkty[2]).dane, weight }));
    for (const p of plany) { krok(); await X.U.D.zapisz(X.pid, p.wersje, { vault: X.prawdziwy }); }
    krok(); await X.rysuj();
    expect([X.pasek(), X.karta.porzadek]).toEqual([null, null]);
    expect(X.karta.sekcja.querySelector('.vdo-wersje').textContent).toContain('Wpis z 14.07.2026 ma dwie różne wersje');
  });
});

describe('kiedy przyciski nie zapisują', () => {
  const LATER = 'Zapis uporządkujesz w nowej albo ostatnio założonej wizycie.';
  it.each([['starsza', 'gabinet'], ['bez', 'gabinet'], ['edycja', 'okno']])('%s wizyta, %s: zdanie zamiast przycisku', async (gdzie, prezentacja) => {
    const X = await karta(M14, { prezentacja }, gdzie);
    expect(X.pasek()).toEqual(['14.07.2026 włączono Saxendę, a Wegovy nie zakończono.', LATER]);
  });

  it('nie wiadomo, która wizyta jest ostatnia: przycisk nieaktywny, po odczycie działa; komunikat o zajętej wizycie nad zakładkami', async () => {
    const X = await karta(M14, { bezOdczytu: true });
    expect(X.pasek()[1]).toBe('Dopisz Zakończenie Wegovy (nieaktywny)');
    delete X.awaria.getNewestSnapshot;
    X.Wi.poznajNajnowsza(X.pid);
    await vi.waitFor(() => expect(X.pasek()[1]).toBe('Dopisz Zakończenie Wegovy'));
    X.wiazanie = () => ({ blocked: true });
    expect([X.napraw('Dopisz Zakończenie Wegovy'), X.komunikat()]).toEqual([null, 'Wizyta jest właśnie zapisywana. Poczekaj chwilę i spróbuj ponownie.']);
  });

  it('pasek z otwartej wizyty po przejściu do starszej: niczego nie otwiera, zdanie zamiast przycisku', async () => {
    const X = await karta(M14);
    await X.S.edytuj(X.pid, '2026-10-20');
    expect(X.napraw('Dopisz Zakończenie Wegovy')).toBe(null);
    expect(X.pasek()[1]).toBe(LATER);
  });

  it('w trakcie zapisu innego wpisu przyciski paska są zablokowane', async () => {
    const X = await karta(M14);
    let pusc; const stoi = new Promise((r) => { pusc = r; });
    X.awaria.savePatientNoteOnce = async (f, ...a) => { await stoi; return f(...a); };
    X.napraw('Dopisz Zakończenie Wegovy'); X.zapisz();
    await vi.waitFor(() => expect(X.Wi.trwaZdarzenie(X.pid)).toBeTruthy());
    expect(X.karta.sekcja.querySelector('.vdo-porzadek button').disabled).toBe(true);
    pusc(); await X.koniec();
    expect([X.pasek(), X.komunikat()]).toEqual([null, GOTOWE]);
  });
});

describe('„Dopisz Zakończenie”', () => {
  it('data, pomiar i jego źródło z drugiego Włączenia, lek i ostatnia dawka z leczenia; listy pacjentów od razu', async () => {
    const X = await karta(M14);
    expect([await X.leczony(), await X.leczony('saxenda')]).toEqual([true, true]);
    expect(X.napraw('Dopisz Zakończenie Wegovy')).toEqual(['Dopisz Zakończenie Wegovy', KTO]);
    expect([X.teksty('vdo-stale'), X.pola()]).toEqual([['LekWegovy · 1 mg / tydz.'], ['vdoNote']]);
    expect(X.okno().textContent).toContain('14.07.2026');
    expect(X.okno().textContent).toContain('77 kg · 163 cm');
    await zapisz(X);
    expect([X.okno(), X.komunikat(), X.pasek()]).toEqual([null, GOTOWE, null]);
    expect(await pelne(X)).toEqual([...PRZED, wiersz('end', '2026-07-14', 77, 'Wegovy', '1 mg / tydz.'), wiersz('start', '2026-07-14', 77, 'Saxenda', '3,0 mg / dobę')]);
    expect([await X.lista(), await X.leczony(), await X.leczony('wegovy'), await X.leczony('saxenda')]).toEqual([opis((await X.stan()).punkty), true, false, true]);
    expect((await X.wersje()).length).toBe(1); // dopisany jeden wpis; Włączenia nikt nie zmienił
  });

  it('dawka tylko kończonego leku: gdy go nie zapisano z dawką, Zakończenie jej nie ma; komentarz Włączenia zostaje przy Włączeniu', async () => {
    const KS = punkt('fikc-2', 'continue', '2026-06-09', 78, { ...SAX, dose: '' });
    const X = await karta([W1, KS]);
    await X.dopisz({ ...X.D.normalizuj(w('2026-07-14', 77, MOU)).dane, weightSource: 'gabinet', heightSource: 'gabinet', comment: 'fikcyjna kontrola' });
    X.napraw('Dopisz Zakończenie Saxendy');
    expect(X.teksty('vdo-stale')).toEqual(['LekSaxenda']);
    await zapisz(X);
    const { punkty } = await X.stan();
    expect(punkty.filter((p) => p.type === 'end').map((p) => [p.drug.split(' ')[0], p.dose || '', p.comment || ''])).toEqual([['Saxenda', '', '']]);
    expect(punkty.at(-1).comment).toBe('fikcyjna kontrola');
    expect(X.pasek()[1]).toBe('Zapisz zmianę leku'); // następny problem: Wegovy → Saxenda
    X.napraw(X.pasek()[1]);
    expect(X.teksty('vdo-stale')).toEqual(['Dotychczasowy lekWegovy · 0,5 mg / tydz.Nowy lekSaxenda']);
  });

  it('dawka z wpisu bez nazwy leku należy do leku wpisu przed nim', async () => {
    const bezNazwy = (id, d) => punkt(id, 'continue', d, 78, { ...BEZ_LEKU, dose: '1,7 mg / tydz.' }), KS = punkt('fikc-5', 'continue', '2026-06-20', 78, { ...SAX, dose: '' });
    const X = await karta([W1, bezNazwy('fikc-2', '2026-06-09'), KS, w('2026-07-14', 77, MOU)]);
    X.napraw('Dopisz Zakończenie Saxendy');
    expect(X.teksty('vdo-stale')).toEqual(['LekSaxenda']);
    const Y = await karta([W1, bezNazwy('fikc-2', '2026-06-09'), w('2026-07-14', 77, MOU)]);
    Y.napraw('Dopisz Zakończenie Wegovy');
    expect(Y.teksty('vdo-stale')).toEqual(['LekWegovy · 1,7 mg / tydz.']);
  });

  it('leczenie bez Włączenia: kończy się, a pasek znika', async () => {
    const X = await karta(M14.slice(1));
    X.napraw('Dopisz Zakończenie Wegovy'); await zapisz(X);
    expect([X.komunikat(), X.pasek(), await X.wpisy()]).toEqual([GOTOWE, null, ['continue 2026-06-09 78', 'end 2026-07-14 77', 'start 2026-07-14 77']]);
  });

  it('„Inna data lub pomiar”: pola z wartościami Włączenia; data spoza leczenia odrzucona', async () => {
    const X = await karta(M14);
    X.napraw('Dopisz Zakończenie Wegovy');
    X.wOknie('Inna data lub pomiar').click();
    expect(['vdoDate', 'vdoW', 'vdoH'].map((p) => X.pole(p).value)).toEqual(['2026-07-14', '77', '163']);
    X.wpisz({ vdoDate: '2026-05-01' }); await zapisz(X);
    expect(X.bledy()).toBe('Ostatni wpis jest z 09.06.2026. Podaj tę datę albo późniejszą.');
    X.wpisz({ vdoDate: '2026-08-01' }); await zapisz(X);
    expect(X.bledy()).toBe('Następne leczenie zaczyna się 14.07.2026. Podaj tę datę albo wcześniejszą.');
    X.wpisz({ vdoDate: '2026-07-01', vdoW: '77,5' }); await zapisz(X);
    expect([X.komunikat(), (await X.wpisy())[2]]).toEqual([GOTOWE, 'end 2026-07-01 77.5']);
  });

  it('drugie Włączenie zapisane z pomiarem tej wizyty: Zakończenie też jest z nią powiązane', async () => {
    const X = await karta([W1, K1]);
    await X.dopisz({ ...X.D.normalizuj(w(DZIEN, 74, SAX)).dane, weightSource: 'gabinet', heightSource: 'gabinet' });
    X.napraw('Dopisz Zakończenie Wegovy'); await zapisz(X);
    const s = await X.stan(), wpis = s.wpisy.find((x) => x.punkt?.type === 'end');
    expect([X.komunikat(), wpis.punkt.weight, X.D.wizytaWpisu(wpis)?.visitId === X.wiazanie().visitContext.visitId]).toEqual([GOTOWE, 74, true]);
  });

  it('dwa Włączenia u dziecka bez wzrostu: okno od razu ma puste pole wzrostu i bez niego nie zapisze', async () => {
    const X = await karta([W1, K1, w('2026-07-14', 77, { ...SAX, height: null, bmi: null })]);
    X.napraw('Dopisz Zakończenie Wegovy');
    expect([X.pola().includes('vdoH'), X.pole('vdoH').value]).toEqual([true, '']);
    await zapisz(X);
    expect([X.bledy(), (await X.wersje()).length]).toEqual(['Zakończenie u dziecka wymaga wzrostu. Wpisz go w cm, np. 163,5.', 0]);
    X.wpisz({ vdoH: '163' }); await zapisz(X);
    expect((await X.wpisy())[2]).toBe('end 2026-07-14 77');
  });
});

describe('„Była przerwa w leczeniu”', () => {
  it('datę, masę i źródło podaje lekarz; pod datą stoją granice', async () => {
    const X = await karta(DWA);
    expect(X.napraw('Była przerwa w leczeniu')).toEqual(['Dopisz Zakończenie Wegovy', KTO]);
    expect(['vdoDate', 'vdoW', 'vdoH'].map((p) => X.pole(p).value)).toEqual(['', '', '']);
    expect(X.okno().textContent).toContain('Między 09.06.2026 a 14.07.2026.');
    await zapisz(X);
    expect([X.okno() !== null, (await X.wersje()).length]).toEqual([true, 0]);
    X.wpisz({ vdoDate: '2026-06-30', vdoW: '77,2', vdoH: '163' });
    await zapisz(X);
    expect(X.bledy()).toBe('Zaznacz, skąd jest pomiar.');
    X.skad('pacjent'); await zapisz(X);
    expect([X.komunikat(), X.pasek(), await X.wpisy()]).toEqual([GOTOWE, null, ['start 2026-03-10 80', 'continue 2026-06-09 78', 'end 2026-06-30 77.2', 'start 2026-07-14 77']]);
    const koniec = (await X.stan()).punkty[2];
    expect([koniec.weightSource, koniec.ageYears, koniec.ageMonths]).toEqual(['pacjent', 13, 5]);
  });

  it('wzrost dorosłego jest opcjonalny od otwarcia okna, a dziecka wymagany; tak samo w Zakończeniu bez daty', async () => {
    const napis = (X) => X.okno().querySelectorAll('label').find((x) => x.getAttribute('for') === 'vdoH').textContent;
    const DOROSLY = { urodzenie: '1979-02-03' }, dorosle = (lista) => lista.map((p) => ({ ...p, ageYears: 47, ageMonths: 1 }));
    const X = await karta(dorosle(DWA), DOROSLY), Y = await karta(DWA);
    X.napraw('Była przerwa w leczeniu'); Y.napraw('Była przerwa w leczeniu');
    expect([napis(X), napis(Y)]).toEqual(['Wzrost (opcjonalnie)', 'Wzrost']);
    X.wpisz({ vdoDate: '2026-06-30', vdoW: '77,2' });
    expect(napis(X)).toBe('Wzrost (opcjonalnie)');
    const bezDaty = [W1, K1, z('', 77)], Z = await karta(dorosle(bezDaty), DOROSLY), V = await karta(bezDaty);
    Z.napraw('Uzupełnij datę'); V.napraw('Uzupełnij datę');
    expect([napis(Z), napis(V)]).toEqual(['Wzrost (opcjonalnie)', 'Wzrost']);
  });

  it('wiek jak w etapie 5: gdy nie wiadomo go z daty urodzenia ani z wpisów — puste, wymagane pole', async () => {
    const X = await karta(DWA.map((p) => ({ ...p, ageYears: 0, ageMonths: 0 })), { urodzenie: '' });
    X.napraw('Była przerwa w leczeniu'); X.skad('pacjent');
    X.wpisz({ vdoDate: '2026-06-30', vdoW: '77,2', vdoH: '163' });
    await zapisz(X);
    expect([X.bledy(), (await X.wersje()).length]).toEqual(['Podaj wiek: lata i miesiące (0–11).', 0]);
  });
});

describe('małe okna zmiany rodzaju', () => {
  it('drugie Włączenie → Kontynuacja: nic poza rodzajem się nie zmienia; „Wróć” niczego nie zapisuje', async () => {
    const X = await karta(DWA);
    const OKNO = ['Zmienić Włączenie z 14.07.2026 na Kontynuację?', `${KTO} · Wegovy`, 'Leczenie policzy się od 10.03.2026.'];
    expect(X.napraw('Zmień drugie na Kontynuację')).toEqual(OKNO);
    X.wOknie('Wróć').click();
    expect([X.okno(), (await X.wersje()).length]).toEqual([null, 0]);
    X.napraw('Zmień drugie na Kontynuację'); X.wOknie('Zmień').click(); await X.koniec();
    expect([X.komunikat(), X.pasek(), await pelne(X)]).toEqual([GOTOWE, null, [...PRZED, wiersz('continue', '2026-07-14', 77, 'Wegovy', '1 mg / tydz.')]]);
    expect(await X.leczony('wegovy')).toBe(true);
  });

  it('dwa Włączenia z jednego dnia i z tą samą masą: zmiana rodzaju nie pyta o powtórkę', async () => {
    const X = await karta([W1, w('2026-03-10', 80)]);
    X.napraw('Zmień drugie na Kontynuację'); X.wOknie('Zmień').click(); await X.koniec();
    expect([X.komunikat(), await X.wpisy()]).toEqual([GOTOWE, ['start 2026-03-10 80', 'continue 2026-03-10 80']]);
  });

  it('połowa zmiany leku: Kontynuacja → Włączenie, brakujący wzrost ze źródłem z Zakończenia z tego dnia', async () => {
    const X = await karta([W1, K1]);
    await X.dopisz({ ...X.D.normalizuj(z('2026-07-14', 77)).dane, weightSource: 'pacjent', heightSource: 'pacjent' });
    await X.dopisz({ ...X.D.normalizuj(k('2026-07-14', 77, { ...SAX, height: null, bmi: null })).dane, weightSource: 'gabinet' });
    expect(X.napraw('Zmień wpis na Włączenie')).toEqual(['Zmienić Kontynuację z 14.07.2026 na Włączenie?', `${KTO} · Saxenda`, 'Leczenie policzy się od 14.07.2026.']);
    X.wOknie('Zmień').click(); await X.koniec();
    const p = (await X.stan()).punkty[3];
    expect([X.komunikat(), p.type, p.height, p.heightSource]).toEqual([GOTOWE, 'start', 163, 'pacjent']);
    expect(await X.leczony('saxenda')).toBe(true);
  });

  it('połowa zmiany leku, wzrostu nie ma nigdzie: okno z pustym polem wzrostu', async () => {
    const X = await karta([W1, z('2026-07-14', 77, { height: null, bmi: null }), punkt('fikc-4', 'continue', '2026-07-14', 77, { ...SAX, height: null, bmi: null })]);
    expect(X.napraw('Zmień wpis na Włączenie')[0]).toBe('Zmień wpis na Włączenie');
    await zapisz(X);
    expect(X.bledy()).toBe('Włączenie wymaga wzrostu. Wpisz go w cm, np. 163,5.');
    X.wpisz({ vdoH: '163' }); await zapisz(X);
    expect([X.komunikat(), (await X.stan()).punkty[2].type]).toEqual([GOTOWE, 'start']);
  });
});

describe('„Zapisz zmianę leku”', () => {
  const PO = [...PRZED, wiersz('end', '2026-07-14', 77, 'Wegovy', '1 mg / tydz.'), wiersz('start', '2026-07-14', 77, 'Saxenda', '3,0 mg / dobę')];
  it('najpierw Zakończenie, potem Kontynuacja staje się Włączeniem; listy „lek X” od razu', async () => {
    const X = await karta(ZMIANA), kolejnosc = [];
    X.awaria.savePatientNoteOnce = async (f, n, ...a) => { const v = X.D.odkoduj(n); if (v) kolejnosc.push(v.dane?.type); return f(n, ...a); };
    expect(X.napraw('Zapisz zmianę leku')).toEqual(['Zmień lek', KTO]);
    expect([X.teksty('vdo-stale'), X.wOknie('Zapisz zmianę leku') !== undefined]).toEqual([['Dotychczasowy lekWegovy · 1 mg / tydz.Nowy lekSaxenda · 3,0 mg / dobę'], true]);
    await zapisz(X);
    expect([kolejnosc.slice(-2), X.komunikat(), X.pasek(), await pelne(X)]).toEqual([['end', 'start'], GOTOWE, null, PO]);
    expect([await X.leczony('wegovy'), await X.leczony('saxenda')]).toEqual([false, true]);
  });

  it('inna data i masa zmieniają oba wpisy', async () => {
    const X = await karta(ZMIANA);
    X.napraw('Zapisz zmianę leku'); X.wOknie('Inna data lub pomiar').click();
    X.wpisz({ vdoDate: '2026-07-10', vdoW: '77,4' }); await zapisz(X);
    expect((await X.wpisy()).slice(2)).toEqual(['end 2026-07-10 77.4', 'start 2026-07-10 77.4']);
  });

  it('data późniejsza niż wpis nowego leku: odmowa z nazwą i datą tego wpisu, niczego nie zapisano', async () => {
    for (const lista of [ZMIANA, [...ZMIANA, punkt('fikc-4', 'continue', '2026-08-11', 76, SAX)]]) {
      const X = await karta(lista);
      X.napraw('Zapisz zmianę leku'); X.wOknie('Inna data lub pomiar').click();
      for (const data of ['2026-07-16', '2026-09-01']) {
        X.wpisz({ vdoDate: data }); await zapisz(X);
        expect([X.bledy(), X.dom.activeElement.id, (await X.wersje()).length]).toEqual(['Wpis Saxendy jest z 14.07.2026. Podaj tę datę albo wcześniejszą.', 'vdoDate', 0]);
      }
    }
  });

  /** Drugi wpis się nie zapisuje: pewna odmowa sejfu. */
  async function polowa() {
    const X = await karta(ZMIANA); let koniec = false;
    X.awaria.savePatientNoteOnce = async (f, n, ...a) => { const typ = X.D.odkoduj(n)?.dane?.type; if (koniec && typ === 'start') throw Object.assign(new Error('fikcyjna odmowa'), { code: 'VAULT_LOCKED' }); koniec = koniec || typ === 'end'; return f(n, ...a); };
    X.napraw('Zapisz zmianę leku'); await zapisz(X);
    return X;
  }

  it('przerwane w połowie: „Dokończ” zapisuje brakującą część bez powtórzenia pierwszej', async () => {
    const X = await polowa();
    expect(X.bledy()).toContain('Zapisano tylko Zakończenie Wegovy.');
    expect([X.wOknie('Zamknij') !== undefined, (await X.wpisy()).slice(2)]).toEqual([true, ['end 2026-07-14 77', 'continue 2026-07-14 77']]);
    delete X.awaria.savePatientNoteOnce;
    X.wOknie('Dokończ').click(); await X.koniec();
    expect([X.okno(), X.komunikat(), await pelne(X)]).toEqual([null, GOTOWE, PO]);
  });

  it('przerwane i odświeżona strona: pasek sam rozpoznaje połowę i ją kończy', async () => {
    const X = await polowa();
    delete X.awaria.savePatientNoteOnce;
    const Y = await X.f5();
    expect(Y.pasek()).toEqual(['14.07.2026 zakończono Wegovy, a Włączenia Saxendy nie zapisano.', 'Zmień wpis na Włączenie']);
    Y.napraw('Zmień wpis na Włączenie'); Y.wOknie('Zmień').click(); await Y.koniec();
    expect([Y.komunikat(), Y.pasek(), await pelne(Y)]).toEqual([GOTOWE, null, PO]);
  });

  it('drugie urządzenie zmieniło wpis przy otwartym oknie: niczego nie zapisano; po ponownym otwarciu okno ma nowe dane', async () => {
    const X = await karta([W1, K1]);
    const numer = await X.dopisz({ ...X.D.normalizuj(k('2026-07-14', 77, SAX)).dane, weightSource: 'gabinet', heightSource: 'gabinet' });
    X.napraw('Zapisz zmianę leku');
    const s = await X.stan(), plan = X.D.planPoprawki(s, X.pid, numer, { ...X.D.wpisPoId(s, numer).biezaca.dane, weight: 76.1 });
    expect(plan.ok).toBe(true);
    await X.U.D.zapisz(X.pid, plan.wersje, { vault: X.prawdziwy }); krok();
    const ile = (await X.wersje()).length;
    await zapisz(X);
    expect([(await X.wersje()).length, X.bledy()]).toEqual([ile, ZMIENIONE]);
    expect(await X.wpisy()).toEqual(['start 2026-03-10 80', 'continue 2026-06-09 78', 'continue 2026-07-14 76.1']);
    X.wOknie('Zamknij').click(); await X.rysowanie;
    X.napraw('Zapisz zmianę leku');
    expect(X.okno().textContent).toContain('76,1 kg');
  });

  it('drugie urządzenie dopisało już to samo Zakończenie: drugiego nie ma', async () => {
    const X = await karta(M14);
    X.napraw('Dopisz Zakończenie Wegovy');
    const s = await X.stan(), plan = X.D.planNowego(s, X.pid, { ...X.D.normalizuj(z('2026-07-14', 77)).dane, weightSource: 'gabinet', heightSource: 'gabinet' });
    expect(plan.ok).toBe(true);
    await X.U.D.zapisz(X.pid, plan.wersje, { vault: X.prawdziwy }); krok();
    const ile = (await X.wersje()).length;
    await zapisz(X);
    expect([(await X.wersje()).length, X.bledy() !== '', (await X.wpisy()).filter((x) => x.startsWith('end')).length]).toEqual([ile, true, 1]);
  });
});

describe('„Popraw lek” i daty', () => {
  it('Kontynuacja z innym lekiem: lek leczenia ustawiony, dawka pusta i z fokusem; nowa dawka zapisana', async () => {
    const X = await karta([...ZMIANA, punkt('fikc-4', 'continue', '2026-08-11', 76)]);
    expect(X.napraw('Popraw lek')[0]).toBe('Popraw Kontynuację');
    expect([X.pole('vdoLek').value, X.pola().includes('vdoLek')]).toEqual(['wegovy', true]);
    await vi.waitFor(() => expect(X.dom.activeElement.id).toMatch(/^vdo(Dawka|Dose|Inna)/));
    expect(X.dom.activeElement.value).toBe('');
    X.wpisz({ [X.dom.activeElement.id]: X.dom.activeElement.tagName === 'SELECT' ? '1 mg / tydz.' : '1 mg / tydz.' }); await zapisz(X);
    expect([X.komunikat(), X.pasek(), (await pelne(X))[2]]).toEqual([GOTOWE, null, wiersz('continue', '2026-07-14', 77, 'Wegovy', '1 mg / tydz.')]);
    expect(await X.leczony('saxenda')).toBe(false);
  });

  it('dwa inne leki z rzędu: po jednym; „Zapis uporządkowany.” dopiero na końcu', async () => {
    const X = await karta([W1, punkt('fikc-3', 'continue', '2026-06-09', 78, SAX), punkt('fikc-4', 'continue', '2026-07-14', 77, SAX), punkt('fikc-5', 'continue', '2026-08-11', 76)]);
    const komunikaty = [];
    while (X.pasek()) {
      X.napraw('Popraw lek');
      const pole = X.pola().find((p) => /^vdo(Dawka|Dose|Inna)/.test(p));
      X.wpisz({ [pole]: '1 mg / tydz.' }); await zapisz(X);
      komunikaty.push(X.komunikat());
    }
    expect(komunikaty).toEqual(['Poprawiono Kontynuację z 09.06.2026.', GOTOWE]);
  });

  it('Zakończenie z innym lekiem: po poprawce Saxendy nie ma na liście', async () => {
    const X = await karta([W1, z('2026-08-11', 77, SAX)]);
    expect(X.napraw('Popraw lek')[0]).toBe('Popraw Zakończenie');
    const pole = X.pola().find((p) => /^vdo(Dawka|Dose|Inna)/.test(p));
    X.wpisz({ [pole]: '1 mg / tydz.' }); await zapisz(X);
    expect([X.komunikat(), (await pelne(X))[1]]).toEqual([GOTOWE, wiersz('end', '2026-08-11', 77, 'Wegovy', '1 mg / tydz.')]);
  });

  it('wpis przed Włączeniem: fokus na dacie, nowa data w leczeniu', async () => {
    const X = await karta([punkt('fikc-0', 'continue', '2026-02-10', 81), W1]);
    expect(X.napraw('Popraw wpis z 10.02.2026')[0]).toBe('Popraw Kontynuację');
    await vi.waitFor(() => expect(X.dom.activeElement.id).toBe('vdoDate'));
    X.wpisz({ vdoDate: '2026-04-10' }); await zapisz(X);
    expect([X.komunikat(), await X.wpisy()]).toEqual([GOTOWE, ['start 2026-03-10 80', 'continue 2026-04-10 81']]);
  });

  it('dwa wpisy przed Włączeniem: prawdziwa data z dnia Włączenia przechodzi, a pasek nie wraca do tego samego wpisu; wcześniejsza data nic by nie zmieniła', async () => {
    const X = await karta([punkt('fikc-00', 'continue', '2026-01-10', 83), punkt('fikc-0', 'continue', '2026-02-10', 81), W1]);
    X.napraw('Popraw wpis z 10.02.2026'); X.wpisz({ vdoDate: '2026-02-20' }); await zapisz(X);
    expect([X.bledy(), X.dom.activeElement.id, (await X.wersje()).length]).toEqual(['Włączenie jest z 10.03.2026. Podaj tę datę albo późniejszą.', 'vdoDate', 0]);
    X.wpisz({ vdoDate: '2026-03-10' }); await zapisz(X);
    expect([X.komunikat(), X.pasek()]).toEqual(['Poprawiono Kontynuację z 10.03.2026.', ['Przed Włączeniem z 10.03.2026 jest wpis z 10.01.2026.', 'Popraw wpis z 10.01.2026']]);
    X.napraw('Popraw wpis z 10.01.2026'); X.wpisz({ vdoDate: '2026-04-10' }); await zapisz(X);
    expect([X.komunikat(), X.pasek(), await X.wpisy()]).toEqual([GOTOWE, null, ['start 2026-03-10 80', 'continue 2026-03-10 81', 'continue 2026-04-10 83']]);
  });

  it('inny wpis bez daty ustawia wszystko według wieku: późniejsza data z tego samego miesiąca nic by nie zmieniła, więc odmowa', async () => {
    const wMarcu = { ageMonths: 2 }, X = await karta([punkt('1768000000000-a', 'continue', '2026-01-10', 83), punkt('1768000000001-b', 'continue', '2026-03-05', 81, wMarcu), { ...W1, ...wMarcu, id: '1768000000002-c' }, { ...K1, dateISO: '', ageMonths: 2, id: '1768000000003-d' }]);
    expect(X.pasek()[1]).toBe('Popraw wpis z 05.03.2026');
    X.napraw('Popraw wpis z 05.03.2026'); X.wpisz({ vdoDate: '2026-03-12' }); await zapisz(X);
    expect([X.bledy(), (await X.wersje()).length]).toEqual(['Najpierw uzupełnij datę wpisu, który jej nie ma.', 0]);
  });

  it('„Popraw lek” z tym samym błędnym lekiem: odmowa, bo problem by został', async () => {
    const X = await karta([...ZMIANA, punkt('fikc-4', 'continue', '2026-08-11', 76)]);
    X.napraw('Popraw lek'); X.pole('vdoLek').value = 'saxenda'; X.pole('vdoLek').dispatch('change'); await zapisz(X);
    expect([X.bledy(), (await X.wersje()).length]).toEqual(['Wybierz Wegovy.', 0]);
  });

  it('Zakończenie bez daty z za niskim wiekiem: reguły nie przyjmą daty po następnym wpisie, a odmowa nie nazywa go nowym leczeniem', async () => {
    const X = await karta([W1, K1, { ...z('', 77), ageYears: W1.ageYears, ageMonths: W1.ageMonths }]);
    X.napraw('Uzupełnij datę'); X.wpisz({ vdoDate: '2026-08-10' }); await zapisz(X);
    expect([X.bledy(), (await X.wersje()).length]).toEqual(['Po tym Zakończeniu stoi już wpis z 09.06.2026, dlatego nie można zapisać późniejszej daty.', 0]);
  });

  it('Włączenie bez daty: data uzupełniona, leczenie liczy się od niej', async () => {
    const X = await karta([{ ...W1, dateISO: '' }, K1]);
    X.napraw('Uzupełnij datę');
    expect([X.pole('vdoDate').value, X.pole('vdoW').value]).toEqual(['', '80']);
    X.wpisz({ vdoDate: '2026-03-10' }); await zapisz(X);
    if (X.pytanie()) await zapisz(X);
    expect([X.komunikat(), X.pasek(), (await X.wpisy())[0]]).toEqual([GOTOWE, null, 'start 2026-03-10 80']);
  });
});

describe('kilka problemów i nieudane zapisy', () => {
  it('po naprawie zostaje następny: zwykłe zdanie, a pasek pokazuje resztę', async () => {
    const X = await karta([punkt('fikc-0', 'end', '2026-01-10', 82), ...M14]);
    expect(X.pasek()[0]).toBe('Zakończenie z 10.01.2026 nie należy do żadnego leczenia.');
    const Y = await karta([W1, K1, k('2026-07-14', 77, SAX), punkt('fikc-4', 'continue', '2026-08-11', 76, MOU)]);
    Y.napraw('Zapisz zmianę leku'); await zapisz(Y);
    expect([Y.komunikat(), Y.pasek()[0]]).toEqual(['Zapisano zmianę leku.', 'Od 11.08.2026 jest Mounjaro, a zmiany leku nie zapisano.']);
    Y.napraw('Zapisz zmianę leku'); await zapisz(Y);
    expect([Y.komunikat(), Y.pasek(), await Y.leczony('mounjaro'), await Y.leczony('saxenda')]).toEqual([GOTOWE, null, true, false]);
  });

  it('wizyta się nie zapisała: naprawa zostaje, zdanie każe zapisać wizytę', async () => {
    const X = await karta(M14);
    X.S.bladZapisu = true;
    X.napraw('Dopisz Zakończenie Wegovy'); await zapisz(X);
    expect([X.okno(), X.komunikat().includes('Użyj „Zapisz zmiany”'), X.pasek()]).toEqual([null, true, null]);
  });

  it('niezapisane zmiany wizyty: okno mówi, że zapisze się cała', async () => {
    const X = await karta(DWA, {}, 'nowa');
    expect(X.napraw('Zmień drugie na Kontynuację')).toContain(ZAPIS);
  });

  it('Zakończenie bez leczenia: dodane w tej wizycie — „Usuń”, wcześniejsze — „Unieważnij”', async () => {
    const X = await karta([W1, z('2026-06-09', 78)]);
    // Reguły nie dopuszczają takiego wpisu w Karcie; powstaje, gdy drugie urządzenie dopisze swoje Zakończenie.
    const s = await X.stan(), plan = X.D.planNowego({ ...s, punkty: s.punkty.slice(0, 1) }, X.pid, { ...X.D.normalizuj(z(DZIEN, 74)).dane, weightSource: 'gabinet', heightSource: 'gabinet' }, { wizyta: { ...X.wiazanie().visitContext, pomiar: false } });
    expect(plan.ok, JSON.stringify(plan.bledy)).toBe(true);
    await X.U.D.zapisz(X.pid, plan.wersje, { vault: X.prawdziwy }); krok(); await X.rysuj();
    expect(X.pasek()).toEqual([`Zakończenie z 28.10.2026 nie należy do żadnego leczenia.`, 'Usuń']);
    expect(X.napraw('Usuń')).toEqual(['Usunąć Zakończenie z 28.10.2026?', `${KTO} · Wegovy`, 'Tego nie można cofnąć.']); // reguły nie przyjęłyby go z powrotem
    X.wOknie('Usuń').click(); await X.koniec();
    expect([X.komunikat(), X.pasek(), X.cofnij()]).toEqual(['Usunięto Zakończenie z 28.10.2026.', null, null]);
    const Y = await karta([z('2026-01-10', 82), W1]);
    expect(Y.pasek()).toEqual(['Zakończenie z 10.01.2026 nie należy do żadnego leczenia.', 'Unieważnij']);
    Y.napraw('Unieważnij'); Y.pole('vdoPrzyczyna-omylkowy').dispatch('change'); Y.wOknie('Unieważnij').click(); await Y.koniec();
    expect([Y.komunikat(), Y.pasek(), await Y.wpisy()]).toEqual(['Unieważniono Zakończenie z 10.01.2026.', null, ['start 2026-03-10 80']]);
  });
});

describe('usterki z drugiej kontroli PR 6c', () => {
  const zapiszDo = async (X, stan, dane, wizyta = {}) => {
    const plan = X.D.planNowego(stan, X.pid, X.D.normalizuj(dane).dane, wizyta);
    await X.U.D.zapisz(X.pid, plan.wersje, { vault: X.prawdziwy }); krok();
  };
  /** Wegovy, zmiana leku na Saxendę z dnia `d`, a potem z innego urządzenia wcześniejsze Zakończenie Wegovy. */
  async function osierocona(inne, d, { wTejWizycie, dalej }) {
    const X = await karta([W1], inne), wizyta = wTejWizycie ? { wizyta: { ...X.wiazanie().visitContext, pomiar: false } } : {};
    await zapiszDo(X, await X.stan(), punkt('', 'end', d, 74), wizyta);
    await zapiszDo(X, await X.stan(), punkt('', 'start', d, 74, SAX), wizyta);
    if (dalej) await zapiszDo(X, await X.stan(), punkt('', 'continue', d, 73, SAX), wizyta);
    await zapiszDo(X, await X.stan(), punkt('', 'end', '2026-08-09', 77));
    await X.rysuj();
    return X;
  }

  it.each([['bez dalszych wpisów', false], ['z dalszym wpisem nowego leku', true]])('Zakończenie bez leczenia ze zmiany leku, %s: „Usuń” zostawia Włączenie nowego leku', async (_n, dalej) => {
    const X = await osierocona({}, DZIEN, { wTejWizycie: true, dalej });
    expect(X.pasek()).toEqual(['Zakończenie z 28.10.2026 nie należy do żadnego leczenia.', 'Usuń']);
    const przed = await X.wpisy(), okno = X.napraw('Usuń');
    expect(okno[0]).toBe('Usunąć Zakończenie z 28.10.2026?');
    expect(okno.join(' ')).not.toContain('Saxend');
    X.wOknie('Usuń').click(); await X.koniec();
    expect(await X.wpisy()).toEqual(przed.filter((x) => x !== `end ${DZIEN} 74`));
    expect([X.komunikat(), X.pasek(), await X.leczony('saxenda')]).toEqual(['Usunięto Zakończenie z 28.10.2026.', null, true]);
  });

  it('to samo przy „Unieważnij”: unieważnia się tylko Zakończenie', async () => {
    const X = await osierocona({}, '2026-09-20', { wTejWizycie: false });
    expect(X.pasek()).toEqual(['Zakończenie z 20.09.2026 nie należy do żadnego leczenia.', 'Unieważnij']);
    const okno = X.napraw('Unieważnij');
    expect(okno[0]).toBe('Unieważnić Zakończenie z 20.09.2026?');
    expect(okno.join(' ')).not.toContain('Saxend');
  });

  it('brak dat w dwóch leczeniach: ocena czeka w obu, choć pasek pokazuje jedno; leczenie bez problemu liczy się dalej', async () => {
    const stare = [punkt('fikc-a', 'start', '2025-01-05', 90, { ageYears: 12 }), { ...punkt('fikc-b', 'end', '2025-08-05', 84, { ageYears: 12 }), dateISO: '' }];
    const nowe = [{ ...punkt('fikc-c', 'start', '2026-03-10', 80, SAX), dateISO: '' }, punkt('fikc-d', 'continue', '2026-06-09', 78, SAX)];
    const X = await karta([...stare, ...nowe]), maja = async (Y, dni) => { const ps = (await Y.stan()).punkty; return dni.map((kg) => Y.karta.porzadek.wpisy.includes(ps.find((p) => p.weight === kg).id)); };
    expect(X.pasek()).toEqual(['Zakończenie nie ma daty.', 'Uzupełnij datę']);
    expect(await maja(X, [90, 84, 80, 78])).toEqual([true, true, true, true]);
    const Y = await karta([...stare, punkt('fikc-c', 'start', '2026-03-10', 80, SAX), nowe[1]]);
    expect(await maja(Y, [90, 84, 80, 78])).toEqual([true, true, false, false]);
  });

  it('masa wizyty zmieniona podczas ostatniego odczytu dziennika: nic się nie zapisuje', async () => {
    const X = await karta([W1]);
    await zapiszDo(X, await X.stan(), punkt('', 'start', DZIEN, 74, SAX), { wizyta: { ...X.wiazanie().visitContext, pomiar: true } });
    await X.rysuj();
    const przed = await X.wpisy();
    X.napraw('Dopisz Zakończenie Wegovy');
    let n = 0;
    X.awaria.listPatientNotesForPatient = async (f, ...a) => { const r = await f(...a); if ((n += 1) === 2) X.pomiar(70); return r; };
    await zapisz(X);
    expect(n).toBeGreaterThanOrEqual(2);
    expect(await X.wpisy()).toEqual(przed);
    expect(X.okno()).not.toBe(null);
  });

  // Zakończenie przepisuje pomiar z drugiego Włączenia, a lek i dawkę z wcześniejszych wpisów. Nowy wpis nie ma własnych „widzianych” wersji.
  const poprawObok = async (X, kg, inne) => {
    const s = await X.stan(), wpis = s.wpisy.find((x) => (x.punkt || {}).weight === kg);
    const plan = X.D.planZmian(s, X.pid, [{ rodzaj: 'popraw', id: wpis.entryId || wpis.punkt.id, dane: { ...wpis.punkt, ...inne } }]);
    expect(plan.ok).toBe(true);
    await X.U.D.zapisz(X.pid, plan.wersje, { vault: X.prawdziwy }); krok();
  };
  it.each([
    ['„Dopisz Zakończenie”: masa drugiego Włączenia', 'Dopisz Zakończenie Wegovy', () => M14, 77, { weight: 76.1 }],
    ['„Dopisz Zakończenie”: dawka kończonego leku', 'Dopisz Zakończenie Wegovy', () => M14, 78, { dose: '1,7 mg / tydz.' }],
    ['„Zapisz zmianę leku”: dawka dotychczasowego leku', 'Zapisz zmianę leku', () => [W1, K1, k('2026-07-14', 77, SAX)], 78, { dose: '1,7 mg / tydz.' }],
  ])('drugie urządzenie poprawiło wpis, z którego przepisuje naprawa — %s: niczego nie zapisano', async (_n, napis, lista, kg, inne) => {
    const X = await karta(lista());
    X.napraw(napis);
    await poprawObok(X, kg, inne);
    const ile = (await X.wersje()).length;
    await zapisz(X);
    expect([(await X.wersje()).length, X.bledy()]).toEqual([ile, ZMIENIONE]);
  });

  it('drugie urządzenie poprawiło wzrost w Zakończeniu, z którego bierze go „Zmień wpis na Włączenie”: niczego nie zapisano', async () => {
    const X = await karta([W1, z('2026-07-14', 77), k('2026-07-14', 77.5, { ...SAX, height: null })]);
    X.napraw('Zmień wpis na Włączenie');
    await poprawObok(X, 77, { height: 165 });
    const ile = (await X.wersje()).length;
    X.wOknie('Zmień').click(); await X.koniec();
    expect((await X.wersje()).length).toBe(ile);
    expect(X.okno().textContent).toContain(ZMIENIONE);
  });
});
