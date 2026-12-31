// Włączenie, dopisane Włączenie i Zakończenie z Karty (P-OTYLOSC-DO-KARTY, etap 5, PR 5c; teksty i układ: docs/OTYLOSC_ETAP5_USTALENIA.md).
// PRODUKCYJNE moduły i prawdziwy sejf (karta-zdarzen-otylosci.mjs). Układ i zachowanie w przeglądarce — testy e2e. Dane wyłącznie FIKCYJNE.
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { atrapaDokumentu } from '../support/atrapa-dom-lekka.mjs';
import { krok, urzadzenie, ustawZegar } from '../support/flota-dziennika.mjs';
import { karta, nowaWizyta, punkt as punktKarty } from '../support/karta-wpisow-otylosci.mjs';
import { DZIEN, POPRZEDNIA, kartaZdarzen, widoczny } from '../support/karta-zdarzen-otylosci.mjs';
import { loadBrowserScript } from '../support/load-browser-script.mjs';
import { BEZ_LEKU, WEGOVY, dane, opis, punkt } from '../support/wizyta-listy-otylosci.mjs';

beforeEach(ustawZegar);
afterEach(() => { vi.useRealTimers(); });

const plik = (nazwa) => readFileSync(new URL(`../../${nazwa}`, import.meta.url), 'utf8');
const TRWA = [punkt('fikc-1', 'start', '2026-03-10', 80), punkt('fikc-2', 'continue', '2026-06-10', 76)];
const KONIEC = [...TRWA, punkt('fikc-3', 'end', '2026-08-10', 75)];
const BEZ_WLACZENIA = [punkt('fikc-2', 'continue', '2026-06-10', 76)];
const DRUGI_BEZ_WLACZENIA = [...KONIEC, punkt('fikc-4', 'continue', '2026-09-10', 78)];
const MOUNJARO = 'Mounjaro (tirzepatyd) – s.c. 1×/tydz.';
const zeruj = (l) => l.map((p) => ({ ...p, ageYears: 0, ageMonths: 0 }));

describe('przyciski w nagłówku', () => {
  it.each([
    ['nowa', TRWA, ['+ Kontynuacja', 'Więcej'], ''],
    ['edycja', TRWA, ['+ Kontynuacja', 'Więcej'], ''],
    ['nowa', KONIEC, ['+ Włączenie'], ''],
    ['bez', TRWA, ['+ Kontynuacja'], ''],
    ['bez', KONIEC, [], ''],
    ['starsza', TRWA, ['+ Kontynuacja', 'Więcej (nieaktywny)'], 'Lek zmienisz i leczenie zakończysz w nowej albo ostatnio założonej wizycie.'],
    ['starsza', KONIEC, ['+ Włączenie (nieaktywny)'], 'Włączenie dodasz w nowej albo ostatnio założonej wizycie.'],
  ])('wizyta: %s', async (gdzie, lista, przyciski, powod) => {
    const X = await kartaZdarzen(gdzie, { lista });
    expect([X.przyciski(), X.powod()]).toEqual([przyciski, powod]);
    expect(widoczny(X.karta.sekcja.querySelector('.vdo-zdarzenia'))).toBe(przyciski.length > 0);
    const nieaktywny = X.karta.sekcja.querySelector('.vdo-zdarzenia').querySelectorAll('button').find((b) => b.getAttribute('aria-disabled') === 'true');
    if (powod) { expect(X.dom.getElementById(nieaktywny.getAttribute('aria-describedby')).textContent).toBe(powod); nieaktywny.click(); expect(X.okno()).toBeNull(); }
  });

  it.each([[TRWA, 'Lek zmienisz i leczenie zakończysz w Gabinecie, w otwartej wizycie.'], [KONIEC, 'Włączenie dodasz w Gabinecie, w otwartej wizycie.']])('Karta w oknie: nieaktywne z powodem', async (lista, powod) => {
    const X = await kartaZdarzen('nowa', { lista, prezentacja: 'okno' });
    expect([X.przyciski().at(-1), X.powod()]).toEqual([lista === TRWA ? 'Więcej (nieaktywny)' : '+ Włączenie (nieaktywny)', powod]);
  });

  it('„Więcej”: bez Włączenia dochodzi „Dopisz Włączenie”; Esc zwija i oddaje fokus, zmiana wizyty przebudowuje', async () => {
    const X = await kartaZdarzen('nowa', { lista: BEZ_WLACZENIA }), guzik = X.przycisk('Więcej');
    guzik.click();
    expect([X.przyciski(), guzik.getAttribute('aria-expanded')]).toEqual([['+ Kontynuacja', 'Więcej', 'Dopisz Włączenie', 'Zmień lek', 'Zakończ leczenie'], 'true']);
    expect(X.dom.getElementById(guzik.getAttribute('aria-controls')).children).toHaveLength(3);
    const esc = Object.assign(new Event('keydown', { cancelable: true }), { key: 'Escape' });
    X.w.document.dispatchEvent(esc);
    expect([esc.defaultPrevented, guzik.getAttribute('aria-expanded'), X.dom.activeElement === guzik, X.przyciski()]).toEqual([true, 'false', true, ['+ Kontynuacja', 'Więcej']]);
    guzik.click();
    X.przycisk('Zakończ leczenie').click();
    expect([guzik.getAttribute('aria-expanded'), X.okno() !== null]).toEqual(['false', true]);
    X.wOknie('Anuluj').click();
    expect(X.dom.activeElement).toBe(guzik);
    // Zapis tej wizyty w innym oknie: otwarta przestaje być najnowszą.
    X.awaria.getNewestSnapshot = async (f, ...a) => ({ ...(await f(...a)), savedAtISO: '2099-01-01T00:00:00.000Z' });
    X.Wi.poznajNajnowsza(X.pid);
    await vi.waitFor(() => expect(X.przyciski()).toEqual(['+ Kontynuacja', 'Więcej (nieaktywny)']));
    expect(X.powod()).toBe('Ostatnia wizyta ma późniejszą godzinę zapisu niż ten komputer. Sprawdź datę i godzinę.');
  });

  it.each([['nowa', 'Z ostatniego wpisu. Zmiana leku: przycisk „Więcej”.'], ['starsza', 'Z ostatniego wpisu.'], ['bez', 'Z ostatniego wpisu.']])('okno „+ Kontynuacja” mówi o „Więcej” tylko tam, gdzie działa: %s', async (gdzie, zdanie) => {
    const X = await kartaZdarzen(gdzie, { lista: TRWA });
    X.przycisk('+ Kontynuacja').click();
    expect(X.teksty('vdo-hint').filter((t) => t.startsWith('Z ostatniego'))).toEqual([zdanie]);
  });

  it.each([['nowa', 'Użyj „Więcej” albo „+ Włączenie”.'], ['starsza', 'Dodasz go w nowej albo ostatnio założonej wizycie.'], ['bez', 'Dodasz go w Gabinecie, w otwartej wizycie.']])('„+ Kontynuacja” od pacjenta sprzed pierwszego wpisu: odmowa mówi, gdzie to zrobić; wizyta: %s', async (gdzie, rada) => {
    const X = await kartaZdarzen(gdzie, { lista: BEZ_WLACZENIA });
    X.przycisk('+ Kontynuacja').click();
    X.wOknie('Od pacjenta')?.click();
    X.wpisz({ vdoDate: '2026-06-01', vdoW: '77' });
    X.okno().querySelector('form').dispatch('submit');
    await vi.waitFor(() => expect(X.bledy()).toBe(`Ten wpis zaczyna leczenie albo zmienia lek. ${rada}`));
    expect(await X.wersje()).toEqual([]);
  });

  it('nieudany pierwszy odczyt: przycisk nieaktywny bez powodu, kliknięcie czyta jeszcze raz', async () => {
    const X = await kartaZdarzen('nowa', { lista: TRWA, bezOdczytu: true });
    await new Promise((r) => { setTimeout(r, 20); });
    expect([X.przyciski().at(-1), X.powod()]).toEqual(['Więcej (nieaktywny)', '']);
    delete X.awaria.getNewestSnapshot;
    X.przycisk('Więcej').click();
    await vi.waitFor(() => expect(X.przyciski()).toEqual(['+ Kontynuacja', 'Więcej']));
  });

  it('Karta narysowana ponownie, gdy stan wizyty jest już znany: przyciski są od razu', async () => {
    const X = await kartaZdarzen('nowa', { lista: TRWA });
    await X.rysuj();
    expect(X.przyciski()).toEqual(['+ Kontynuacja', 'Więcej']);
  });

  it('wizyta właśnie zapisywana: przycisk działa i mówi, co robić', async () => {
    const X = await kartaZdarzen('nowa', { lista: KONIEC }), prawdziwe = X.wiazanie;
    X.wiazanie = () => ({ blocked: true });
    X.przycisk('+ Włączenie').click();
    expect([X.okno(), X.komunikat()]).toEqual([null, 'Wizyta jest właśnie zapisywana. Poczekaj chwilę i spróbuj ponownie.']);
    X.wiazanie = prawdziwe;
    expect(await X.otworz('Włączenie')).not.toBeNull();
  });
});

describe('okno „Włączenie leczenia”', () => {
  it('z pomiarem wizyty: lek i dawka z tabeli, data i pomiar jako tekst; wpis, wizyta i listy pacjentów', async () => {
    const X = await kartaZdarzen('nowa');
    await X.otworz('Włączenie');
    expect(X.pola()).toEqual(['vdoLek', 'vdoDawka', 'vdoNieznana', 'vdoNote']);
    expect(X.teksty('vdo-krotka')).toEqual(['28.10.2026', '74 kg · 163 cm']);
    expect(X.teksty('vdo-cala')).toEqual(['Zapisze się też cała ta wizyta.']);
    expect(X.pole('vdoDawka').disabled).toBe(true);
    X.wpisz({ vdoLek: 'wegovy' });
    expect(X.pole('vdoDawka').children.map((o) => o.textContent)).toEqual(['Wybierz dawkę', '0,25 mg / tydz.', '0,5 mg / tydz.', '1,0 mg / tydz.', '1,7 mg / tydz.', '2,4 mg / tydz.', '7,2 mg / tydz.', 'Inna dawka…']);
    X.wpisz({ vdoDawka: '0,25 mg / tydz.', vdoNote: 'fikcyjna uwaga' });
    X.zapisz();
    await X.koniec();
    expect([X.okno(), X.komunikat(), await X.lista(), await X.leczony('wegovy')]).toEqual([null, 'Zapisano Włączenie: Wegovy.', [`start ${DZIEN} 74`], true]);
    const [v] = await X.wersje();
    expect(v.dane).toMatchObject({ type: 'start', dateISO: DZIEN, ageYears: 13, ageMonths: 9, weight: 74, weightSource: 'gabinet', height: 163, heightSource: 'gabinet', ...WEGOVY, dose: '0,25 mg / tydz.', comment: 'fikcyjna uwaga' });
    expect(v.wizyta).toEqual({ visitId: X.S.H.state(X.pid).visitId, clinicalDateISO: DZIEN, pomiar: true });
    expect(X.przyciski()).toEqual(['+ Kontynuacja', 'Więcej']);
  });

  it('odmowy po kolei, przy polu i z fokusem; Enter nie zapisuje', async () => {
    const X = await kartaZdarzen('nowa');
    await X.otworz('Włączenie');
    X.zapisz();
    expect([X.bledy(), X.dom.activeElement === X.pole('vdoLek'), X.pole('vdoLek').getAttribute('aria-invalid')]).toEqual(['Wybierz lek.', true, 'true']);
    X.wpisz({ vdoLek: 'wegovy' });
    expect(X.bledy()).toBe('');
    X.zapisz();
    expect(X.bledy()).toBe('Nie podano dawki. Zapisać bez niej?');
    X.wpisz({ vdoDawka: '*', vdoInna: 'dwa' });
    X.zapisz();
    expect(X.bledy()).toBe('Wpisz samą liczbę, np. 7,5.');
    X.wpisz({ vdoInna: '0.4' });
    X.wOknie('Inna data lub pomiar').click();
    X.zapisz();
    expect(X.bledy()).toBe('Zaznacz, skąd jest pomiar.');
    X.skad('wczesniejszy');
    X.zapisz();
    expect(X.bledy()).toBe('Podaj datę włączenia.');
    X.wpisz({ vdoDate: DZIEN });
    X.zapisz();
    expect(X.bledy()).toBe('Wcześniejszy pomiar musi być sprzed tej wizyty. Podaj wcześniejszą datę albo wybierz „Z tej wizyty”.');
    X.wpisz({ vdoDate: '2012-05-01' });
    X.zapisz();
    expect(X.bledy()).toBe('Data jest sprzed urodzenia pacjenta. Popraw ją.');
    X.wpisz({ vdoDate: '2026-09-01' });
    X.zapisz();
    expect(X.bledy()).toBe('Podaj masę ciała w kg, np. 74,3.');
    X.wpisz({ vdoW: '77,5' });
    X.zapisz();
    expect(X.bledy()).toBe('Włączenie wymaga wzrostu. Wpisz go w cm, np. 163,5.');
    X.wpisz({ vdoH: '1630' });
    X.zapisz();
    expect(X.bledy()).toBe('Wzrost: wpisz liczbę w cm, np. 163,5.');
    const enter = X.pole('vdoH').dispatch('keydown');
    expect(enter.domyslneZatrzymane).toBe(false); // zwykły klawisz
    const forma = X.okno().querySelector('form'), ev = { key: 'Enter', target: X.pole('vdoH'), preventDefault: vi.fn() };
    forma.sluchacze.get('keydown')[0](ev);
    expect([ev.preventDefault.mock.calls.length, forma.dispatch('submit').domyslneZatrzymane, (await X.wersje()).length]).toEqual([1, true, 0]);
    X.wpisz({ vdoH: '162,5' });
    X.zapisz();
    await X.koniec();
    const [v] = await X.wersje();
    expect(v.dane).toMatchObject({ dateISO: '2026-09-01', weight: 77.5, height: 162.5, weightSource: 'gabinet', dose: '0,4 mg / tydz.' });
    expect(v.wizyta.pomiar).toBeUndefined();
  });

  it('data z przyszłości i brak dawki: zgoda gaśnie po zmianie pola', async () => {
    const X = await kartaZdarzen('nowa', { masa: null, wzrost: null });
    await X.otworz('Włączenie');
    expect(X.pola()).toEqual(['vdoLek', 'vdoDawka', 'vdoDate', 'vdoW', 'vdoH', 'vdoNieznana', 'vdoNote']);
    expect([X.pole('vdoDate').value, X.okno().querySelector('[data-skad="wizyta"]')]).toEqual([X.D.dzisISO(), null]);
    X.wpisz({ vdoLek: 'saxenda', vdoDate: '2099-01-05', vdoW: '77', vdoH: '163' });
    X.zapisz();
    X.wOknie('Zapisz bez dawki').click();
    expect(X.bledy()).toBe('Data (05.01.2099) jest z przyszłości. Zapisać mimo to?');
    X.wpisz({ vdoDate: '2099-01-06' });
    X.zapisz();
    expect(X.bledy()).toBe('Nie podano dawki. Zapisać bez niej?');
    expect(await X.wersje()).toEqual([]);
  });

  it('„Nie znam daty włączenia”: Kontynuacja, wzrost nieobowiązkowy, zdanie o dopisaniu', async () => {
    const X = await kartaZdarzen('nowa', { wzrost: null });
    await X.otworz('Włączenie');
    X.wpisz({ vdoLek: 'wegovy', vdoDawka: '1,0 mg / tydz.' });
    expect(X.bledy()).toBe('Włączenie wymaga wzrostu. Wpisz go w Analizie.');
    X.wpisz({ vdoNieznana: true });
    expect([X.bledy(), X.wOknie('Zapisz Kontynuację') !== undefined, X.teksty('vdo-info')]).toEqual(['', true, ['Zapisze się Kontynuacja. Ocena leczenia ruszy, gdy dopiszesz Włączenie.']]);
    expect(X.teksty('vdo-label')).toContain('Data pomiaru');
    X.zapisz();
    await X.koniec();
    expect([X.komunikat(), await X.lista()]).toEqual(['Zapisano Kontynuację. Gdy poznasz datę włączenia: „Więcej” › „Dopisz Włączenie”.', [`continue ${DZIEN} 74`]]);
    X.przycisk('Więcej').click();
    expect(X.przyciski()).toContain('Dopisz Włączenie');
  });

  it('ponowne Włączenie: numer cyklu i dzień końca poprzedniego leczenia', async () => {
    const X = await kartaZdarzen('nowa', { lista: KONIEC });
    await X.otworz('Włączenie');
    expect(X.teksty('vdo-dialog-sub')).toEqual(['Fikcyjna Lustrzana · cykl 2']);
    X.wpisz({ vdoLek: 'mounjaro', vdoDawka: '2,5 mg / tydz.' });
    X.wOknie('Inna data lub pomiar').click();
    X.skad('pacjent');
    X.wpisz({ vdoDate: '2026-07-01', vdoW: '77', vdoH: '163' });
    X.zapisz();
    expect(X.bledy()).toBe('Poprzednie leczenie trwało do 10.08.2026. Podaj tę datę albo późniejszą.');
    X.wpisz({ vdoNieznana: true, vdoDate: '2026-08-10' });
    X.zapisz();
    expect(X.bledy()).toBe('Poprzednie leczenie trwało do 10.08.2026. Podaj późniejszą datę.');
    X.wpisz({ vdoNieznana: false });
    X.zapisz();
    await X.koniec();
    expect(await X.lista()).toEqual([...opis(KONIEC), 'start 2026-08-10 77']);
    expect((await X.wersje()).at(-1).dane).toMatchObject({ drug: MOUNJARO, weightSource: 'pacjent', heightSource: 'pacjent' });
  });
});

describe('leki i wiek tylko z pliku danych', () => {
  it('zmieniona tabela zmienia listę, dawki, jednostkę i ostrzeżenie o wieku', async () => {
    const leki = { leki: [{ klucz: 'fikcyjny', nazwa: 'Fikcyjan (próbnik) – s.c. 1×/tydz.', substancjaNazwa: 'Próbnik', czestosc: '1×/tydz.', wiekMinLata: 14, dawki: [{ etykieta: 'Tyg. 1', dawka: '3 mg', uwaga: 'tylko na próbę' }, { etykieta: 'Dalej', dawka: '5 lub 9 mg', uwaga: '' }] }] };
    const X = await kartaZdarzen('nowa', { leki });
    await X.otworz('Włączenie');
    expect(X.pole('vdoLek').children.map((o) => o.textContent)).toEqual(['Wybierz lek', 'Fikcyjan']);
    X.wpisz({ vdoLek: 'fikcyjny' });
    expect(X.teksty('vdo-info')).toEqual([expect.stringMatching(/^(Pacjent ma|W dniu włączenia pacjent miał) 13 lat\. Ten lek jest zarejestrowany od 14 lat\.$/)]);
    X.wpisz({ vdoDawka: '3 mg / tydz.' });
    expect(X.teksty('vdo-hint')).toContain('tylko na próbę');
    X.wpisz({ vdoDawka: '*' });
    expect([X.teksty('vdo-hint'), X.teksty('vdo-unit')]).toEqual([expect.arrayContaining(['Dalej: 5 lub 9 mg.']), ['mg / tydz.']]);
  });
  it('inna dawka z jednostką obok: same cyfry z częścią po przecinku albo kropce', async () => {
    const X = await kartaZdarzen('nowa');
    await X.otworz('Włączenie');
    X.wpisz({ vdoLek: 'wegovy', vdoDawka: '*' });
    for (const zla of ['1e2', '2,5 mg', '0', '-1', '+1', '1.', '0x5']) {
      X.wpisz({ vdoInna: zla });
      X.zapisz();
      expect([zla, X.bledy()]).toEqual([zla, 'Wpisz samą liczbę, np. 7,5.']);
    }
    X.wpisz({ vdoInna: ' 2.5 ' });
    X.zapisz();
    await X.koniec();
    expect((await X.wersje()).map((v) => v.dane.dose)).toEqual(['2,5 mg / tydz.']);
  });
  it('Mysimba: dawki bez wspólnej jednostki — inna dawka jako tekst; dawka początkowa bez uwagi', async () => {
    const X = await kartaZdarzen('nowa');
    await X.otworz('Włączenie');
    X.wpisz({ vdoLek: 'mysimba', vdoDawka: '*' });
    expect(X.teksty('vdo-unit')).toEqual([]);
    X.wpisz({ vdoLek: 'saxenda', vdoDawka: '0,6 mg / dobę' });
    expect(X.okno().querySelector('#vdoDawkaInfo').hidden).toBe(true);
  });
  it('brak danych leków: zdanie zamiast okna bez leków', async () => {
    const X = await kartaZdarzen('nowa', { lista: KONIEC, leki: { leki: [] } });
    X.przycisk('+ Włączenie').click();
    expect([X.okno(), X.komunikat()]).toEqual([null, 'Nie wczytano listy leków. Odśwież stronę.']);
  });
  it('w kodzie okien nie ma nazw leków ani wieku ze wskazań', () => {
    const kod = plik('vilda_cykle_leczenia.js'), okna = kod.slice(kod.indexOf('// ── Okna zdarzeń przebiegu'), kod.indexOf('// ── Usunięcie, cofnięcie, konflikt'));
    expect(okna.length).toBeGreaterThan(10000);
    expect(okna).not.toMatch(/wegovy|saxenda|mysimba|mounjaro|semaglut|liraglut|tirzepat|naltrekson/i);
  });
});

describe('okno „Dopisz Włączenie”', () => {
  it('lek cyklu na stałe, zakres dat, źródło bez zaznaczenia; Kontynuacje zostają', async () => {
    const X = await kartaZdarzen('nowa', { lista: DRUGI_BEZ_WLACZENIA });
    await X.otworz('Dopisz Włączenie');
    expect([X.teksty('vdo-dialog-sub'), X.teksty('vdo-krotka'), X.pole('vdoDate').value]).toEqual([['Fikcyjna Lustrzana · cykl 2'], ['Wegovy'], '']);
    // Dzień wizyty jest po pierwszym wpisie cyklu, więc „Z tej wizyty” nie ma.
    expect(X.okno().querySelectorAll('.vdo-chip').map((b) => [b.getAttribute('data-skad'), b.getAttribute('aria-checked')])).toEqual([['pacjent', 'false'], ['wczesniejszy', 'false']]);
    expect(X.teksty('vdo-hint')).toContain('Od 10.08.2026 do 10.09.2026.');
    X.wpisz({ vdoDawka: '0,25 mg / tydz.', vdoW: '79', vdoH: '163' });
    X.skad('wczesniejszy');
    expect(X.pole('vdoW').value).toBe('79');
    for (const dzien of ['2026-08-09', '2026-09-11']) {
      X.wpisz({ vdoDate: dzien });
      X.zapisz();
      expect(X.bledy()).toBe('Podaj datę od 10.08.2026 do 10.09.2026.');
    }
    X.wpisz({ vdoDate: '2026-08-20' });
    expect(X.teksty('vdo-hint')).toContain('Podaj masę z tego dnia albo najbliższą.');
    X.zapisz();
    await X.koniec();
    expect([X.komunikat(), await X.lista()]).toEqual(['Zapisano Włączenie: Wegovy.', [...opis(KONIEC), 'start 2026-08-20 79', 'continue 2026-09-10 78']]);
    expect(X.przyciski()).toEqual(['+ Kontynuacja', 'Więcej']);
  });
  it('pierwszy cykl: sama data najpóźniejsza; dawny lek spoza tabeli — dawka jako tekst', async () => {
    const X = await kartaZdarzen('nowa', { lista: [{ ...BEZ_WLACZENIA[0], drug: 'Ozempic (semaglutyd)', substance: 'Semaglutyd' }] });
    await X.otworz('Dopisz Włączenie');
    expect(X.teksty('vdo-hint')).toContain('Najpóźniej 10.06.2026, dzień pierwszego wpisu.');
    expect([X.pola().includes('vdoDawka'), X.pola().includes('vdoInna'), X.teksty('vdo-krotka')]).toEqual([false, true, ['Ozempic']]);
    X.skad('pacjent');
    X.wpisz({ vdoInna: '0,5 mg', vdoDate: '2026-06-11', vdoW: '79', vdoH: '163' });
    X.zapisz();
    expect(X.bledy()).toBe('Podaj datę nie późniejszą niż 10.06.2026.');
    X.wpisz({ vdoDate: '2026-05-01' });
    X.zapisz();
    await X.koniec();
    expect((await X.wersje()).at(-1).dane).toMatchObject({ type: 'start', drug: 'Ozempic (semaglutyd)', dose: '0,5 mg' });
  });
  it('dawny cykl z różnymi lekami: lek pierwszego wpisu, bo tylko taki przyjmą reguły; Zakończenie bierze lek ostatniego', async () => {
    const saxenda = { drug: 'Saxenda (liraglutyd) – s.c. 1×/dobę', substance: 'Liraglutyd (agonista receptora GLP‑1)', dose: '3 mg / dobę' };
    const X = await kartaZdarzen('nowa', { lista: [...BEZ_WLACZENIA, punkt('fikc-3', 'continue', '2026-08-10', 75, saxenda)] });
    await X.otworz('Zakończ leczenie');
    expect(X.teksty('vdo-krotka')[0]).toBe('Saxenda · 3 mg / dobę');
    X.wOknie('Anuluj').click();
    await X.otworz('Dopisz Włączenie');
    expect(X.teksty('vdo-krotka')).toEqual(['Wegovy']);
    X.skad('pacjent');
    X.wpisz({ vdoDawka: '0,25 mg / tydz.', vdoDate: '2026-05-10', vdoW: '79', vdoH: '163' });
    X.zapisz();
    await X.koniec();
    expect([X.komunikat(), (await X.lista())[0]]).toEqual(['Zapisano Włączenie: Wegovy.', 'start 2026-05-10 79']);
  });
  it('dzień wizyty jest dniem pierwszego wpisu: „Z tej wizyty” wolno wybrać, dalej nic nie jest zaznaczone', async () => {
    const X = await kartaZdarzen('nowa', { lista: [punkt('fikc-9', 'continue', DZIEN, 74)] });
    await X.otworz('Dopisz Włączenie');
    expect(X.okno().querySelectorAll('.vdo-chip').map((b) => b.getAttribute('aria-checked'))).toEqual(['false', 'false', 'false']);
    X.skad('wizyta');
    expect([X.pola().includes('vdoDate'), X.teksty('vdo-krotka')]).toEqual([false, ['Wegovy', '28.10.2026', '74 kg · 163 cm']]);
  });
});

describe('okno „Zakończ leczenie”', () => {
  it('lek i dawka cyklu jako tekst; po zapisie „+ Włączenie” i komunikat', async () => {
    const X = await kartaZdarzen('edycja', { lista: TRWA });
    await X.otworz('Zakończ leczenie');
    expect([X.pola(), X.teksty('vdo-krotka'), X.pole('vdoNote').getAttribute('placeholder')]).toEqual([['vdoNote'], ['Wegovy · 1 mg / tydz.', '28.10.2026', '74 kg · 163 cm'], 'np. powód zakończenia']);
    await vi.waitFor(() => expect(X.dom.activeElement.textContent).toBe('Zakończ leczenie'));
    expect(X.dom.activeElement.tagName).toBe('H2');
    X.zapisz();
    await X.koniec();
    expect([X.komunikat(), await X.lista(), await X.leczony(), X.przyciski()]).toEqual(['Zakończono leczenie: Wegovy.', [...opis(TRWA), `end ${DZIEN} 74`], false, ['+ Włączenie']]);
    await vi.waitFor(() => expect(X.dom.activeElement.className).toContain('vdo-msg'));
    expect([X.dom.activeElement.getAttribute('tabindex'), X.dom.activeElement.isConnected]).toEqual(['-1', true]);
  });
  it('lekarz, który od razu po zapisie otwiera „Więcej”, nie traci fokusu na rzecz komunikatu, więc lista się nie zwija', async () => {
    const X = await kartaZdarzen('nowa'), d = X.w.document, sluchacze = new Map(), dodaj = d.addEventListener, zdejmij = d.removeEventListener;
    d.addEventListener = (typ, f, ...r) => { if (typ === 'mousedown') sluchacze.set(f, true); return dodaj?.call(d, typ, f, ...r); };
    d.removeEventListener = (typ, f, ...r) => { if (typ === 'mousedown') sluchacze.delete(f); return zdejmij?.call(d, typ, f, ...r); };
    await X.otworz('Włączenie');
    X.wpisz({ vdoLek: 'wegovy', vdoDawka: '1,0 mg / tydz.' });
    X.zapisz();
    await X.koniec();
    await vi.waitFor(() => expect(X.dom.activeElement.className).toContain('vdo-msg'));
    expect(sluchacze.size).toBe(1);
    const guzik = X.przycisk('Więcej');
    [...sluchacze.keys()].forEach((f) => f({ target: guzik }));
    guzik.focus();
    guzik.click();
    await new Promise((ok) => { setTimeout(ok, 700); }); // trzy następne próby ustawienia fokusu
    expect([X.dom.activeElement === guzik, guzik.getAttribute('aria-expanded')]).toEqual([true, 'true']);
  });
  it('Karta narysowana od nowa przy otwartym „Więcej” zostawia listę otwartą, z fokusem; zamknięta zostaje zamknięta', async () => {
    const X = await kartaZdarzen('edycja', { lista: TRWA }), otwarta = () => X.przycisk('Więcej').getAttribute('aria-expanded');
    X.przycisk('Więcej').focus();
    X.przycisk('Więcej').click();
    const dawny = X.przycisk('Więcej');
    X.przycisk('Zakończ leczenie').focus();
    const listaWiecej = X.karta.sekcja.querySelector('.vdo-wiecej-lista');
    listaWiecej.sluchacze.get('focusin').forEach((f) => f({ target: X.przycisk('Zakończ leczenie') })); // atrapa DOM sama go nie wysyła
    await X.rysuj();
    expect([X.przycisk('Więcej') === dawny, otwarta(), X.przyciski()]).toEqual([false, 'true', ['+ Kontynuacja', 'Więcej', 'Zmień lek', 'Zakończ leczenie']]);
    await vi.waitFor(() => expect(X.dom.activeElement).toBe(X.przycisk('Zakończ leczenie')));
    X.przycisk('Więcej').click();
    await X.rysuj();
    expect(otwarta()).toBe('false');
  });
  it('data przed ostatnim wpisem; dziecko bez wzrostu; cykl bez leku', async () => {
    const X = await kartaZdarzen('nowa', { lista: TRWA.map((p) => ({ ...p, ...BEZ_LEKU, dose: '' })), wzrost: null });
    await X.otworz('Zakończ leczenie');
    expect([X.teksty('vdo-krotka')[0], X.bledy()]).toEqual(['lek nie zapisany', 'Zakończenie u dziecka wymaga wzrostu. Wpisz go w Analizie.']);
    X.wOknie('Inna data lub pomiar').click();
    X.skad('pacjent');
    X.wpisz({ vdoDate: '2026-06-01', vdoW: '75', vdoH: '163' });
    X.zapisz();
    expect(X.bledy()).toBe('Ostatni wpis jest z 10.06.2026. Podaj tę datę albo późniejszą.');
    X.wpisz({ vdoDate: '2026-07-01', vdoH: '' });
    X.zapisz();
    expect(X.bledy()).toBe('Zakończenie u dziecka wymaga wzrostu. Wpisz go w cm, np. 163,5.');
    X.wpisz({ vdoH: '163' });
    X.zapisz();
    await X.koniec();
    expect(X.komunikat()).toBe('Zakończono leczenie.');
  });
  it('dorosły: wzrost ukryty w wizycie bez pomiaru, nieobowiązkowy obok pomiaru wizyty', async () => {
    const dorosly = TRWA.map((p) => ({ ...p, ageYears: 30 })), nad = { lista: dorosly, urodzenie: '1996-01-05' };
    const A = await kartaZdarzen('nowa', { ...nad, masa: null, wzrost: null });
    A.otworz('Zakończ leczenie');
    expect(A.pola()).toEqual(['vdoDate', 'vdoW', 'vdoNote']);
    const B = await kartaZdarzen('nowa', nad);
    B.otworz('Zakończ leczenie');
    B.wOknie('Inna data lub pomiar').click();
    expect([B.pola(), B.teksty('vdo-label').includes('Wzrost (opcjonalnie)')]).toEqual([['vdoDate', 'vdoW', 'vdoH', 'vdoNote'], true]);
  });
});

describe('czytnik ekranu', () => {
  it('jeden region statusu od otwarcia okna; ostrzeżenie o wieku i pytanie trafiają do niego raz', async () => {
    const X = await kartaZdarzen('nowa', { leki: { leki: [{ klucz: 'fikcyjny', nazwa: 'Fikcyjan (próbnik) – s.c. 1×/tydz.', substancjaNazwa: 'Próbnik', czestosc: '1×/tydz.', wiekMinLata: 14, dawki: [{ etykieta: 'Tyg. 1', dawka: '3 mg', uwaga: '' }] }] } });
    await X.otworz('Włączenie');
    const regiony = X.okno().querySelectorAll('[role="status"]'), region = regiony[0], slychac = [];
    expect([regiony.length, widoczny(region), region.textContent, X.pole('vdoLek').getAttribute('aria-describedby')]).toEqual([1, true, '', 'vdoLekErr']);
    let tekst = region.textContent;
    Object.defineProperty(region, 'textContent', { configurable: true, get: () => tekst, set: (t) => { tekst = t; if (t) slychac.push(t.replace(/\u00a0/g, ' ')); } });
    const chwila = () => new Promise((ok) => { setTimeout(ok, 150); });
    X.wpisz({ vdoLek: 'fikcyjny' });
    await chwila();
    X.wpisz({ vdoNote: 'fikcyjna uwaga' });
    X.wOknie('Zapisz Włączenie').click();
    await chwila();
    X.wOknie('Zapisz Włączenie').click();
    await chwila();
    expect(slychac).toEqual([expect.stringMatching(/13 lat\. Ten lek jest zarejestrowany od 14 lat\.$/), 'Nie podano dawki. Zapisać bez niej?', 'Nie podano dawki. Zapisać bez niej?']);
  });
});

describe('odmowa reguł → zdanie: rozstrzyga porównanie dat', () => {
  it.each([
    ['wlacz', 'dwa-wlaczenia', { dateISO: '2026-07-01' }, 'data', 'Poprzednie leczenie trwało do 10.08.2026. Podaj tę datę albo późniejszą.'],
    ['wlacz', 'inny-cykl', { dateISO: '2026-07-01' }, 'data', 'Poprzednie leczenie trwało do 10.08.2026. Podaj tę datę albo późniejszą.'],
    ['wlacz', 'zmiana-substancji', { dateISO: '2026-08-10', nieznana: true }, 'data', 'Poprzednie leczenie trwało do 10.08.2026. Podaj późniejszą datę.'],
    ['wlacz', 'brak-wzrostu', { dateISO: '2026-09-01', zWizyty: true }, 'wzrost', 'Włączenie wymaga wzrostu. Wpisz go w Analizie.'],
    ['wlacz', 'inny-cykl', { dateISO: '2026-09-01' }, 'data', 'Ten wpis trafiłby do innego leczenia. Popraw datę.'],
    ['wlacz', 'inny-kod', { dateISO: '2026-09-01', komunikat: 'Zdanie reguł.' }, null, 'Zdanie reguł.'],
    ['zakoncz', 'zakonczenie-bez-wizyt', { dateISO: '2026-05-01' }, 'data', 'Ostatni wpis jest z 10.06.2026. Podaj tę datę albo późniejszą.'],
    ['zakoncz', 'brak-wzrostu', { dateISO: '2026-07-01' }, 'wzrost', 'Zakończenie u dziecka wymaga wzrostu. Wpisz go w cm, np. 163,5.'],
    ['zmien', 'zakonczenie-nie-ostatnie', { dateISO: '2026-05-01' }, 'data', 'Ostatni wpis jest z 10.06.2026. Podaj tę datę albo późniejszą.'],
    ['zmien', 'brak-wzrostu', { dateISO: '2026-07-01', zWizyty: true }, 'wzrost', 'Zmiana leku wymaga wzrostu. Wpisz go w Analizie.'],
    ['dopisz', 'wlaczenie-w-trakcie', { dateISO: '2026-06-20' }, 'data', 'Podaj datę od 10.08.2026 do 10.03.2026.'],
  ])('%s, %s', (co, kod, nad, pole, tekst) => {
    const w = {};
    loadBrowserScript('vilda_cykle_leczenia.js', w);
    const { odmowaZdarzenia } = w.VildaDziennikOtylosciUI._internal;
    expect(odmowaZdarzenia(co, kod, { przebieg: { koniec: '2026-08-10', pierwszy: '2026-03-10', ostatni: '2026-06-10' }, ...nad })).toEqual({ pole, tekst });
    expect(odmowaZdarzenia(co, null, { dateISO: '', przebieg: { koniec: '2026-08-10', pierwszy: '2026-03-10', ostatni: '2026-06-10' } })).toBeNull();
  });
});

describe('zapis: co widać, gdy coś się nie uda', () => {
  const doZapisu = async (X) => { await X.otworz('Zakończ leczenie'); X.zapisz(); };

  it('w trakcie: pola i przyciski zablokowane, „Wyloguj się” czeka, potem „Zapisywanie…” zamiast żółtej linii', async () => {
    const X = await kartaZdarzen('edycja', { lista: TRWA });
    let pusc, puscWizyte;
    X.awaria.savePatientNoteOnce = async (f, ...a) => { if (!pusc) await new Promise((r) => { pusc = r; }); return f(...a); };
    const zapisz = X.w.VildaDataImportExport.saveUserDataWithReceipt;
    X.w.VildaDataImportExport.saveUserDataWithReceipt = async (...a) => { await new Promise((r) => { puscWizyte = r; }); return zapisz(...a); };
    await doZapisu(X);
    await vi.waitFor(() => expect(pusc).toBeDefined());
    expect([X.okno().vildaUnsaved(), X.pole('vdoNote').disabled, X.przycisk('Więcej').disabled, X.wOknie('Zapisywanie…').disabled]).toEqual([true, true, true, true]);
    expect([X.Wi.trwaZdarzenie(X.pid), X.Wi.zapisBezOkna(X.pid)]).toEqual([true, null]);
    const czeka = X.Wi.trwajacyZapis();
    X.przycisk('Więcej').click();
    X.wOknie('Anuluj').click();
    expect(X.okno()).not.toBeNull();
    pusc();
    await vi.waitFor(() => expect(X.komunikat()).toBe('Zapisywanie…'));
    expect([X.okno(), X.karta.sekcja.querySelector('.vdo-msg').hasAttribute('data-zamiast-linii')]).toEqual([null, true]);
    await vi.waitFor(() => expect(puscWizyte).toBeDefined());
    puscWizyte();
    expect(await czeka).toBe(true);
    await X.koniec();
    expect([X.komunikat(), X.karta.sekcja.querySelector('.vdo-msg').hasAttribute('data-zamiast-linii'), X.przycisk('+ Włączenie').disabled]).toEqual(['Zakończono leczenie: Wegovy.', false, false]);
  });

  it('wizyta się nie zapisała: ostrzeżenie zamiast żółtej linii', async () => {
    const X = await kartaZdarzen('edycja', { lista: TRWA });
    X.S.bladZapisu = true;
    await doZapisu(X);
    await X.koniec();
    expect(X.komunikat()).toBe('Wpis zapisano, ale wizyty nie. Użyj „Zapisz zmiany”, żeby listy pacjentów były aktualne.');
    const m = X.karta.sekcja.querySelector('.vdo-msg-warn');
    expect([m.hasAttribute('data-zamiast-linii'), (await X.wersje()).at(-1).dane.type]).toEqual([true, 'end']);
  });

  it('pewne „nie zapisano”: okno zostaje z danymi, pola wolne, a ponowienie to nowa akcja', async () => {
    const X = await kartaZdarzen('edycja', { lista: TRWA });
    X.awaria.savePatientNoteOnce = async () => { throw new Error('fikcyjna awaria'); };
    await X.otworz('Zakończ leczenie');
    X.wpisz({ vdoNote: 'fikcyjny powód' });
    X.zapisz();
    await X.koniec();
    await vi.waitFor(() => expect(X.bledy()).toMatch(/Spróbuj ponownie\.$/));
    expect([X.pole('vdoNote').value, X.pole('vdoNote').disabled, X.wOknie('Zakończ leczenie').disabled]).toEqual(['fikcyjny powód', false, false]);
    delete X.awaria.savePatientNoteOnce;
    krok();
    X.zapisz();
    await X.koniec();
    expect([X.komunikat(), (await X.wersje()).filter((v) => v.dane.type === 'end')]).toEqual(['Zakończono leczenie: Wegovy.', [expect.objectContaining({ dane: expect.objectContaining({ comment: 'fikcyjny powód' }) })]]);
  });

  it('nie wiadomo, czy się zapisało: pola zablokowane, ta sama akcja nie dubluje wpisu', async () => {
    const X = await kartaZdarzen('edycja', { lista: TRWA });
    X.awaria.savePatientNoteOnce = async (f, ...a) => { await f(...a); X.awaria.listPatientNotesForPatient = async () => { throw new Error('odczyt'); }; throw new Error('połączenie'); };
    await doZapisu(X);
    await vi.waitFor(() => expect(X.bledy()).toBe('Nie wiadomo, czy wpis się zapisał. Spróbuj ponownie.'));
    expect([X.pole('vdoNote').disabled, X.wOknie('Inna data lub pomiar').disabled, X.okno().vildaUnsaved()]).toEqual([true, true, true]);
    Object.keys(X.awaria).forEach((k) => delete X.awaria[k]);
    krok();
    X.zapisz();
    await X.koniec();
    expect([X.komunikat(), (await X.wersje()).filter((v) => v.dane.type === 'end').length]).toEqual(['Zakończono leczenie: Wegovy.', 1]);
  });

  it('napis „Zamknij” po niepewnym zapisie; „Anuluj” wraca, gdy ponowienie pokaże, że wpisu na pewno nie ma', async () => {
    const X = await kartaZdarzen('edycja', { lista: TRWA }), napisy = () => ['Anuluj', 'Zamknij'].filter((x) => X.wOknie(x));
    X.awaria.savePatientNoteOnce = async () => { X.awaria.listPatientNotesForPatient = async () => { throw new Error('odczyt'); }; throw new Error('połączenie'); };
    await doZapisu(X);
    await vi.waitFor(() => expect(X.bledy()).toBe('Nie wiadomo, czy wpis się zapisał. Spróbuj ponownie.'));
    expect(napisy()).toEqual(['Zamknij']);
    delete X.awaria.listPatientNotesForPatient;
    X.awaria.savePatientNoteOnce = async () => { throw new Error('fikcyjna awaria'); };
    X.zapisz();
    await X.koniec();
    await vi.waitFor(() => expect(napisy()).toEqual(['Anuluj']));
    expect((await X.wersje()).some((v) => v.dane.type === 'end')).toBe(false);
  });

  it('nie wiadomo, czy się zapisało, a lekarz zamyka okno: rozstrzyga dziennik', async () => {
    for (const jest of [true, false]) {
      const X = await kartaZdarzen('edycja', { lista: TRWA });
      X.awaria.savePatientNoteOnce = async (f, nota, ...a) => { if (X.D.odkoduj(nota).dane?.type !== 'end') return f(nota, ...a); if (jest) await f(nota, ...a); X.awaria.listPatientNotesForPatient = async () => { throw new Error('odczyt'); }; throw new Error('połączenie'); };
      await doZapisu(X);
      await vi.waitFor(() => expect(X.bledy()).toBe('Nie wiadomo, czy wpis się zapisał. Spróbuj ponownie.'));
      Object.keys(X.awaria).forEach((k) => delete X.awaria[k]);
      krok();
      X.wOknie('Zamknij').click();
      await X.koniec();
      expect([X.okno(), X.komunikat(), await X.leczony(), X.przyciski(), X.wyjscia.size]).toEqual(jest ? [null, 'Zakończono leczenie: Wegovy.', false, ['+ Włączenie'], 0]
        : [null, 'Zmiany nie zapisano.', true, ['+ Kontynuacja', 'Więcej'], 0]);
    }
    // Dziennika nadal nie da się odczytać: Karta nie twierdzi, że zmiany nie ma.
    const X = await kartaZdarzen('edycja', { lista: TRWA });
    X.awaria.savePatientNoteOnce = async () => { X.awaria.listPatientNotesForPatient = async () => { throw new Error('odczyt'); }; throw new Error('połączenie'); };
    await doZapisu(X);
    await vi.waitFor(() => expect(X.wOknie('Zamknij')).toBeTruthy());
    X.wOknie('Zamknij').click();
    await X.koniec();
    expect([X.okno(), X.komunikat()]).toEqual([null, '']);
  });

  it('drugie okno zmieniło dawkę: okno pokazuje nową i prosi o ponowny zapis', async () => {
    const X = await kartaZdarzen('edycja', { lista: TRWA });
    await X.otworz('Zakończ leczenie');
    const stan = X.D.zloz(await X.prawdziwy.listPatientNotesForPatient(X.pid), TRWA);
    for (const v of X.D.planNowego(stan, X.pid, dane('continue', '2026-08-01', 75, { dose: '2,4 mg / tydz.' })).wersje) await X.prawdziwy.savePatientNoteOnce(X.D.zakoduj(X.pid, v));
    krok();
    X.zapisz();
    await X.koniec();
    await vi.waitFor(() => expect(X.bledy()).toBe('Lek albo dawka się zmieniły. Sprawdź dane w oknie i zapisz ponownie.'));
    expect([X.teksty('vdo-krotka')[0], (await X.wersje()).some((v) => v.dane.type === 'end')]).toEqual(['Wegovy · 2,4 mg / tydz.', false]);
    X.zapisz();
    await X.koniec();
    expect([X.komunikat(), (await X.wersje()).find((v) => v.dane.type === 'end').dane.dose]).toEqual(['Zakończono leczenie: Wegovy.', '2,4 mg / tydz.']);
  });

  it('drugie okno zakończyło leczenie: zdanie z dzisiejszych dat, bez zapisu', async () => {
    const X = await kartaZdarzen('nowa', { lista: TRWA });
    await X.otworz('Zakończ leczenie');
    const D = X.D, stan = D.zloz(await X.prawdziwy.listPatientNotesForPatient(X.pid), TRWA);
    for (const v of D.planNowego(stan, X.pid, dane('end', '2026-10-25', 74)).wersje) await X.prawdziwy.savePatientNoteOnce(D.zakoduj(X.pid, v));
    krok();
    const przed = (await X.wersje()).length;
    X.zapisz();
    await X.koniec();
    await vi.waitFor(() => expect(X.bledy()).not.toBe(''));
    expect([X.okno() !== null, (await X.wersje()).length]).toEqual([true, przed]);
  });

  it('„Nie znam daty włączenia”, a drugie okno zapisało już Włączenie tego leku: zdanie nie każe go dopisać', async () => {
    const X = await kartaZdarzen('nowa');
    await X.otworz('Włączenie');
    X.wpisz({ vdoLek: 'wegovy', vdoDawka: '0,25 mg / tydz.', vdoNieznana: true });
    const D = X.D, stan = D.zloz(await X.prawdziwy.listPatientNotesForPatient(X.pid), []);
    for (const v of D.planNowego(stan, X.pid, dane('start', '2026-10-25', 74.5, WEGOVY)).wersje) await X.prawdziwy.savePatientNoteOnce(D.zakoduj(X.pid, v));
    krok();
    X.zapisz();
    await X.koniec();
    expect([X.komunikat(), await X.lista()]).toEqual(['Zapisano Kontynuację.', ['start 2026-10-25 74.5', `continue ${DZIEN} 74`]]);
    X.przycisk('Więcej').click();
    expect(X.przyciski()).toEqual(['+ Kontynuacja', 'Więcej', 'Zmień lek', 'Zakończ leczenie']);
  });

  it('nowa wizyta się nie zapisała: „Nie zapisano.”, bo nie ma ani wizyty, ani wpisu', async () => {
    const X = await kartaZdarzen('nowa', { lista: TRWA });
    await X.otworz('Zakończ leczenie');
    X.S.bladZapisu = true;
    X.zapisz();
    await X.koniec();
    await vi.waitFor(() => expect(X.bledy()).toBe('Nie zapisano. Spróbuj ponownie.'));
    expect((await X.wersje()).filter((v) => v.dane.type === 'end')).toEqual([]);
    // Ta sama odmowa przy pustym polu wieku w formularzu wizyty nazywa brak; z wiekiem — zdanie ogólne.
    const wiek = X.dom.createElement('input');
    wiek.id = 'age';
    wiek.value = '';
    X.dom.body.appendChild(wiek);
    X.zapisz();
    await vi.waitFor(() => expect(X.bledy()).toBe('Nie zapisano. Uzupełnij wiek w formularzu wizyty i spróbuj ponownie.'));
    wiek.value = '47';
    X.zapisz();
    await vi.waitFor(() => expect(X.bledy()).toBe('Nie zapisano. Spróbuj ponownie.'));
  });

  it('pomiar wizyty zmienił się przy otwartym oknie: najpierw nowe dane, potem zapis', async () => {
    const X = await kartaZdarzen('nowa', { lista: TRWA });
    await X.otworz('Zakończ leczenie');
    X.pomiar(73.2);
    X.zapisz();
    expect([X.bledy(), X.teksty('vdo-krotka').at(-1)]).toEqual(['Pomiar wizyty się zmienił. Sprawdź dane w oknie i zapisz ponownie.', '73,2 kg · 163 cm']);
    X.zapisz();
    await X.koniec();
    expect((await X.wersje()).at(-1).dane.weight).toBe(73.2);
  });

  it('formularz się jeszcze wczytuje: bez pól, z tekstem; potem okno samo się układa', async () => {
    const X = await kartaZdarzen('nowa', { lista: TRWA });
    X.formularzGotowy(false);
    await X.otworz('Zakończ leczenie');
    expect([X.pola(), X.bledy()]).toEqual([['vdoNote'], X.Wi.POMIAR_NIEGOTOWY]);
    X.formularzGotowy(true);
    await vi.waitFor(() => expect(X.teksty('vdo-krotka')).toHaveLength(3), { timeout: 3000 });
    expect([X.bledy(), X.okno().vildaUnsaved()]).toEqual(['', false]);
  });

  it('okno pyta o niezapisane dopiero po zmianie', async () => {
    const X = await kartaZdarzen('nowa');
    await X.otworz('Włączenie');
    expect(X.okno().vildaUnsaved()).toBe(false);
    X.wpisz({ vdoLek: 'wegovy' });
    expect(X.okno().vildaUnsaved()).toBe(true);
    X.wpisz({ vdoLek: '' });
    expect(X.okno().vildaUnsaved()).toBe(false);
  });
});

describe('wiek, gdy nie ma daty urodzenia', () => {
  it('okno Włączenia pyta o wiek i zapisuje go; z datą urodzenia pola nie ma', async () => {
    const X = await kartaZdarzen('nowa', { lista: zeruj(KONIEC), urodzenie: '' });
    await X.otworz('Włączenie');
    expect(X.pola()).toEqual(['vdoLek', 'vdoDawka', 'vdoLata', 'vdoMies', 'vdoNieznana', 'vdoNote']);
    X.wpisz({ vdoLek: 'wegovy', vdoDawka: '0,25 mg / tydz.', vdoLata: '11', vdoMies: '12' });
    X.zapisz();
    expect([X.bledy(), X.dom.activeElement === X.pole('vdoLata')]).toEqual(['Podaj wiek: lata i miesiące (0–11).', true]);
    X.wpisz({ vdoMies: '4' });
    expect(X.teksty('vdo-info')[0]).toContain('11 lat. Ten lek jest zarejestrowany od 12 lat.');
    X.zapisz();
    await X.koniec();
    expect((await X.wersje()).at(-1).dane).toMatchObject({ ageYears: 11, ageMonths: 4 });
  });

  it('„+ Kontynuacja”: to samo pole', async () => {
    const start = { ...punktKarty('fikcyjny-1', '2026-05-10', { type: 'start' }), ageYears: 0, ageMonths: 0 }, U = await urzadzenie('A'), w = await nowaWizyta(U, '2026-11-10', undefined, undefined, [start]);
    const k = await karta(U, w.pid, 'bez', w.wizyta, { lista0: [start] });
    k.przycisk('+\u00a0Kontynuacja').click();
    k.wpisz({ vdoDate: '2026-11-05', vdoW: '71' });
    expect([widoczny(k.pole('vdoLata')), k.teksty('vdo-label')]).toEqual([true, expect.arrayContaining(['Wiek w dniu pomiaru'])]);
    expect(k.podpowiedzi().concat(k.teksty('vdo-hint')).join(' ')).toContain('„0 mg” albo „odstawiono”');
    k.okno().dispatch('submit');
    expect([k.pole('vdoLataErr').textContent, k.doc.activeElement === k.pole('vdoLata')]).toEqual(['Podaj wiek: lata i miesiące (0–11).', true]);
    k.wpisz({ vdoLata: '13', vdoMies: '7' });
    k.okno().dispatch('submit');
    const D = k.w.VildaDziennikOtylosci;
    await vi.waitFor(async () => expect((await U.vault.listPatientNotesForPatient(w.pid)).map(D.odkoduj).find((v) => v?.op === 'zapis')?.dane).toMatchObject({ dateISO: '2026-11-05', ageYears: 13, ageMonths: 7 }));
  });
});

describe('znak wizyty przy zdarzeniu z pomiarem od pacjenta', () => {
  it('wpis z otwartej wizyty ma znak „dodano w tej wizycie” mimo źródła „pacjent”', async () => {
    const X = await kartaZdarzen('nowa');
    await X.otworz('Włączenie');
    X.wpisz({ vdoLek: 'wegovy', vdoDawka: '0,25 mg / tydz.' });
    X.wOknie('Inna data lub pomiar').click();
    X.skad('pacjent');
    X.wpisz({ vdoDate: POPRZEDNIA, vdoW: '77', vdoH: '163' });
    X.zapisz();
    await X.koniec();
    await X.rysuj();
    expect(X.karta.sekcja.querySelectorAll('.vdo-znak').map((x) => x.textContent)).toEqual(['dodano w tej wizycie']);
  });
});

describe('pusta sekcja', () => {
  async function pusta(gdzie, nad = {}) {
    const X = await kartaZdarzen(gdzie, nad), bledy = [], zmiany = [];
    const o = { patientId: X.pid, prezentacja: X.prezentacja, captureVisitBinding: () => X.wiazanie(), homeContext: null, onZmiana: (z) => zmiany.push(z), blad: (t) => bledy.push(t) };
    return { X, o, bledy, zmiany, UI: X.w.VildaDziennikOtylosciUI };
  }
  it('powód nieaktywnego przycisku', async () => {
    for (const [gdzie, nad, tekst] of [['nowa', {}, ''], ['bez', {}, 'Włączenie dodasz w otwartej wizycie.'], ['starsza', {}, 'Włączenie dodasz w nowej albo ostatnio założonej wizycie.'], ['nowa', { prezentacja: 'okno' }, 'Włączenie dodasz w Gabinecie, w otwartej wizycie.']]) {
      const P = await pusta(gdzie, nad);
      expect(P.UI.powodWlaczenia(P.o).tekst).toBe(tekst);
    }
  });
  it('okno ma nazwę pacjenta i wiek z zapisanej wizyty, a zapis działa bez narysowanej karty', async () => {
    const P = await pusta('nowa');
    await P.UI.wlaczenie(P.o);
    expect([P.X.teksty('vdo-dialog-sub'), P.X.pola().includes('vdoLata')]).toEqual([['Fikcyjna Lustrzana'], false]);
    P.X.wpisz({ vdoLek: 'wegovy', vdoDawka: '0,25 mg / tydz.' });
    P.X.zapisz();
    await P.X.koniec();
    expect([P.zmiany, await P.X.lista(), P.X.Wi.komunikat(P.X.pid).tekst]).toEqual([[{ nowy: true }], [`start ${DZIEN} 74`], 'Zapisano Włączenie: Wegovy.']);
  });
  it('leczenie już trwa (wpis z drugiego okna): bez okna, sekcja czyta od nowa; błąd odczytu i zajęta wizyta mówią dlaczego', async () => {
    const P = await pusta('nowa', { lista: TRWA });
    expect(await P.UI.wlaczenie(P.o)).toBeNull();
    expect([P.X.okno(), P.zmiany]).toEqual([null, [{}]]);
    P.X.awaria.getNewestSnapshot = async () => { throw new Error('fikcyjna awaria'); };
    await P.UI.wlaczenie(P.o);
    P.X.wiazanie = () => ({ blocked: true });
    await P.UI.wlaczenie(P.o);
    expect(P.bledy).toEqual(['Nie udało się odczytać wpisów leczenia. Spróbuj ponownie.', 'Wizyta jest właśnie zapisywana. Poczekaj chwilę i spróbuj ponownie.']);
  });

  it('podwójne kliknięcie otwiera jedno okno, a po zamknięciu można je otworzyć znowu', async () => {
    const P = await pusta('nowa'), ile = () => P.X.dom.documentElement.querySelectorAll('.vdo-dialog').length;
    await Promise.all([P.UI.wlaczenie(P.o), P.UI.wlaczenie(P.o)]);
    expect(ile()).toBe(1);
    P.X.wOknie('Anuluj').click();
    expect(ile()).toBe(0);
    await P.UI.wlaczenie(P.o);
    expect(ile()).toBe(1);
  });
  it('zapis otwartej wizyty: do nowego odczytu nie wiadomo, potem przycisk działa bez żółtej linii', async () => {
    const P = await pusta('nowa'), stany = [], powod = () => P.UI.powodWlaczenia(P.o).blokada;
    P.X.Wi.naOdczyt(P.X.pid, 'pusta', () => stany.push(powod()));
    expect(powod()).toBeNull();
    expect(await P.X.wiazanie().ensureRecorded()).toBe(true);
    await vi.waitFor(() => expect(stany.at(-1)).toBeNull());
    expect([stany.includes('nie-wiadomo'), stany.includes('starsza'), powod()]).toEqual([true, false, null]);
  });

  it('leczenie tylko z notatek: „+ Włączenie”, gdy wiadomo, że wpisów nie ma; inaczej ostrzeżenie, a po błędzie „Spróbuj ponownie”', () => {
    const dom = atrapaDokumentu(), node = (tag, klasa, tekst) => Object.assign(dom.createElement(tag), { className: klasa || '', textContent: tekst || '' });
    const sekcja = new Function('node', 'button', 'slotEvents', 'slotTexts', 'renderSlotEvent', `${fragment('  function slotRetry(', '  function renderSlotEmpty(')} ${fragment('  function notesStart(', '  // „+ Włączenie”; nieaktywny')}
      return (state) => { const view = { slotCheck: { state } }; return notesStart(view, { notes: true }) ? renderSlotNotes(view) : null; };`)(
      node, (_v, tekst) => node('button', '', tekst), () => true, teksty(), (_v, _b, actions) => actions.appendChild(node('button', '', '+ Włączenie')));
    const widac = (state) => { const s = sekcja(state); return s && [s.querySelectorAll('button').map((b) => b.textContent), /Nie dodawaj/.test(s.textContent)]; };
    expect(['reading', 'empty', 'other', 'error', 'hidden', 'newest'].map(widac)).toEqual([null, [['+ Włączenie'], false], [['+ Włączenie'], false],
      [['Spróbuj ponownie'], true], [['Spróbuj ponownie'], true], [[], true]]);
  });

  const KARTA = plik('vilda_patient_treatment_ui.js');
  const fragment = (od, doTekstu) => { const i = KARTA.indexOf(od), j = KARTA.indexOf(doTekstu, i); if (i < 0 || j < 0) throw new Error(`nie znaleziono ${od}`); return KARTA.slice(i, j); };
  function teksty() {
    const w = { VildaOtyloscKartaUI: {}, VildaDziennikOtylosci: { ZDARZENIA_W_KARCIE: true } };
    return new Function('w', `var dateLabel = (d) => d.split('-').reverse().join('.'), obesityApi = () => ({ wlaczenie() {} }); ${fragment('  function slotEvents(', '  function slotHost(')} ${fragment('  function slotTexts(', '  function renderSlotEmpty(')} return slotTexts;`)(w);
  }
  it('bez wpisów zostaje sam nagłówek; wpisy w innej wizycie: najpierw je sprawdź', () => {
    const nowe = teksty();
    expect(nowe({ state: 'empty' })).toEqual(['Nie zapisano jeszcze wpisów leczenia.', '']);
    expect(nowe({ state: 'other', date: '2026-10-20' })[1]).toBe('Wpisy są w wizycie z\u00a020.10.2026. Sprawdź je, zanim dodasz Włączenie.');
  });
});

describe('„Ostatnia dawka” po zakończonym leczeniu', () => {
  it('kafel zmienia nazwę tylko po Zakończeniu', () => {
    const auth = plik('vilda_auth_ui.js'), i = auth.indexOf('Ko_kafel(pods.zakonczone && '), wyrazenie = auth.slice(i + 'Ko_kafel('.length, auth.indexOf(',', i));
    expect(auth.split('Ko_kafel(pods.zakonczone && ')).toHaveLength(2);
    const nazwa = (zakonczone) => new Function('pods', 'i', `return ${wyrazenie};`)({ zakonczone }, { VildaDziennikOtylosci: { ZDARZENIA_W_KARCIE: true } });
    expect([nazwa(true), nazwa(false)]).toEqual(['Ostatnia dawka', 'Aktualna dawka']);
  });
});
