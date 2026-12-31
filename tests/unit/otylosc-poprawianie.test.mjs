// Okno „Popraw” każdego wpisu leczenia otyłości (etap 6, PR 6b; docs/OTYLOSC_ETAP6_USTALENIA.md § 2, § 3, § 5, § 7) i przyciski
// w wierszu wpisu. Poprawka dopisuje nową wersję. PRODUKCYJNE moduły i prawdziwy sejf (karta-zdarzen-otylosci.mjs). Dane wyłącznie FIKCYJNE.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { krok, ustawZegar } from '../support/flota-dziennika.mjs';
import { DZIEN, POPRZEDNIA, kartaZdarzen } from '../support/karta-zdarzen-otylosci.mjs';
import { BEZ_LEKU, dane, notatki, opis, punkt } from '../support/wizyta-listy-otylosci.mjs';

beforeEach(ustawZegar);
afterEach(() => { vi.useRealTimers(); });

const SAXENDA = { drug: 'Saxenda (liraglutyd 3 mg, 1 × dziennie)', substance: 'Liraglutyd (agonista receptora GLP‑1)', dose: '0,6 mg / dobę' };
const MOUNJARO = { drug: 'Mounjaro (tirzepatyd) – s.c. 1×/tydz.', substance: 'Tirzepatyd (agonista receptorów GIP i GLP‑1)', dose: '2,5 mg / tydz.' };
const WL = punkt('fikc-1', 'start', '2026-03-10', 80), KO = punkt('fikc-2', 'continue', '2026-06-10', 76), TRWA = [WL, KO];
const D28 = '28.10.2026', OCENA = 'Ocena całego leczenia policzy się od nowa.', ZAPIS = 'Zapisze się też cała ta wizyta.', ZMIENIONE = 'Wpisy zmieniły się na innym urządzeniu albo w innej karcie. Otwórz okno ponownie.';
const DOROSLY = '1986-01-05', dorosly = (l) => l.map((p) => ({ ...p, ageYears: 40 }));

/** Pola jak na ekranie: z listy — tekst wybranej pozycji. */
const wartosci = (X) => Object.fromEntries(X.pola().map((id) => { const p = X.pole(id); return [id, p.tagName === 'SELECT' ? p.children.find((o) => (o.value || o.getAttribute('value') || '') === p.value).textContent : p.value]; }));
const wersje = async (X) => (await notatki({ vault: X.prawdziwy }, X.pid)).map(X.D.odkoduj).filter(Boolean);
/** Najnowsza wersja o podanej czynności i rodzaju wpisu. */
const ostatnia = async (X, op, type) => (await wersje(X)).filter((v) => v.op === op && (!type || v.dane.type === type))[0];
async function zapisz(X, mimo) { X.zapisz(); if (mimo) X.wOknie('Zapisz mimo to').click(); await X.koniec(); }
async function zmienLek(X) { await X.otworz('Zmień lek'); X.wpisz({ vdoLek: 'mounjaro', vdoDawka: '2,5 mg / tydz.', vdoNote: 'fikcyjny powód' }); await zapisz(X); }

describe('wypełnione okno każdego rodzaju wpisu', () => {
  it('wcześniejsze Włączenie: pola z wpisu, lek pod tytułem, bez pytań o źródło; fokus na tytule', async () => {
    const X = await kartaZdarzen('edycja', { lista: [{ ...WL, comment: 'fikcyjny komentarz' }, KO] });
    await X.popraw('Włączenie z 10.03.2026');
    expect([X.teksty('vdo-dialog-title'), X.teksty('vdo-dialog-sub'), wartosci(X)]).toEqual([['Popraw Włączenie'], ['Fikcyjna Lustrzana · Wegovy'],
      { vdoDawka: '1 mg / tydz.', vdoDate: '2026-03-10', vdoW: '80', vdoH: '163', vdoNote: 'fikcyjny komentarz' }]);
    expect(X.teksty('vdo-label')).toEqual(['Dawka', 'Data włączenia', 'Masa ciała', 'Wzrost', 'Komentarz (opcjonalnie)']);
    expect([X.teksty('vdo-hint'), X.teksty('vdo-note'), X.teksty('vdo-chip'), !!X.wOknie('Anuluj'), !!X.wOknie('Zapisz zmiany')]).toEqual([[], [], [], true, true]);
    await vi.waitFor(() => expect(X.dom.activeElement.textContent).toBe('Popraw Włączenie'));
  });

  it('Zakończenie z tej wizyty: data i pomiar wizyty jako tekst, „Inna data lub pomiar” odsłania pola z wpisu; Kontynuacja: dawka tekstem i jedna podpowiedź', async () => {
    const X = await kartaZdarzen('edycja', { lista: TRWA });
    await X.otworz('Zakończ leczenie'); await zapisz(X);
    await X.popraw(`Zakończenie z ${D28}`);
    expect([X.teksty('vdo-dialog-title'), X.teksty('vdo-krotka'), X.pola(), X.teksty('vdo-hint')]).toEqual([['Popraw Zakończenie'], [D28, '74 kg · 163 cm'], ['vdoDawka', 'vdoNote'], []]);
    X.wOknie('Inna data lub pomiar').click();
    expect([wartosci(X), X.teksty('vdo-label')[1]]).toEqual([{ vdoDawka: '1 mg / tydz.', vdoDate: DZIEN, vdoW: '74', vdoH: '163', vdoNote: '' }, 'Data zakończenia']);
    X.wOknie('Anuluj').click();
    await X.popraw('Kontynuację z 10.06.2026');
    expect([X.teksty('vdo-dialog-title'), wartosci(X), X.teksty('vdo-hint')]).toEqual([['Popraw Kontynuację'], { vdoDose: '1 mg / tydz.', vdoDate: '2026-06-10', vdoW: '76', vdoH: '163', vdoNote: '' }, ['Przerwę w leczeniu wpisz jako „0 mg” albo „odstawiono”.']]);
  });

  it('kilka leczeń: „cykl 2” pod tytułem; jedyny wpis: lista leków zamiast leku pod tytułem, a zmiana leku czyści dawkę', async () => {
    const X = await kartaZdarzen('edycja', { lista: [...TRWA, punkt('fikc-3', 'end', '2026-08-04', 75), punkt('fikc-4', 'start', '2026-09-01', 77, SAXENDA)] });
    await X.popraw('Włączenie z 01.09.2026');
    expect([X.teksty('vdo-dialog-sub'), X.pole('vdoLek').value, X.pole('vdoDawka').value]).toEqual([['Fikcyjna Lustrzana · cykl 2'], 'saxenda', '0,6 mg / dobę']);
    X.wpisz({ vdoLek: 'mounjaro' });
    expect(X.pole('vdoDawka').value).toBe('');
    X.wpisz({ vdoDawka: '2,5 mg / tydz.' });
    await zapisz(X);
    expect([X.okno(), X.komunikat(), (await ostatnia(X, 'poprawka')).dane.drug, await X.leczony('mounjaro'), await X.leczony('saxenda')]).toEqual([null, 'Poprawiono Włączenie z 01.09.2026.', MOUNJARO.drug, true, false]);
  });

  it('dawka i lek spoza tabeli zostają co do znaku, gdy nikt ich nie zmienia', async () => {
    const X = await kartaZdarzen('edycja', { lista: [{ ...WL, dose: '1,3  mg co 9 dni' }, KO, punkt('fikc-3', 'end', '2026-08-04', 75), punkt('fikc-4', 'start', '2026-09-01', 77, { drug: 'Orlistat fikcyjny', substance: '', dose: '120 mg' })] });
    await X.popraw('Włączenie z 10.03.2026');
    expect(X.pole('vdoDawka').children.map((o) => o.textContent).slice(0, 2)).toEqual(['Wybierz dawkę', '1,3  mg co 9 dni']);
    X.wpisz({ vdoNote: 'dopisane' }); await zapisz(X);
    expect((await ostatnia(X, 'poprawka', 'start')).dane).toMatchObject({ dose: '1,3  mg co 9 dni', drug: WL.drug, comment: 'dopisane' });
    await X.popraw('Włączenie z 01.09.2026');
    expect([X.pole('vdoLek').children[0].textContent, X.pola()]).toEqual(['Orlistat fikcyjny', ['vdoLek', 'vdoInna', 'vdoDate', 'vdoW', 'vdoH', 'vdoNote']]);
    X.wpisz({ vdoW: '76,5' }); await zapisz(X);
    expect((await ostatnia(X, 'poprawka', 'start')).dane).toMatchObject({ dose: '120 mg', drug: 'Orlistat fikcyjny', weight: 76.5 });
  });

  it('źródło pomiaru i wiek zostają z wpisu przy tej samej dacie, także gdy data urodzenia mówi co innego', async () => {
    const X = await kartaZdarzen('edycja', { lista: [] });
    await X.dopisz(dane('start', '2026-03-10', 80, { weightSource: 'pacjent', ageYears: 12, ageMonths: 3 }), false); await X.dopisz(dane('continue', '2026-06-10', 76), false);
    await X.popraw('Włączenie z 10.03.2026');
    X.wpisz({ vdoW: '80,6' }); await zapisz(X, true);
    expect((await ostatnia(X, 'poprawka')).dane).toMatchObject({ weight: 80.6, weightSource: 'pacjent', heightSource: 'gabinet', ageYears: 12, ageMonths: 3 });
    await X.popraw('Włączenie z 10.03.2026');
    X.wpisz({ vdoDate: '2026-02-10' }); await zapisz(X, true);
    expect((await ostatnia(X, 'poprawka')).dane).toMatchObject({ dateISO: '2026-02-10', ageYears: 13, ageMonths: 1 }); // nowa data: wiek z daty urodzenia
  });

  it('dziecko bez daty urodzenia: po zmianie daty puste, wymagane pole wieku, bez wieku z innego dnia', async () => {
    const X = await kartaZdarzen('edycja', { lista: TRWA, urodzenie: '' });
    await X.popraw('Włączenie z 10.03.2026');
    expect(X.pola()).not.toContain('vdoLata');
    X.wpisz({ vdoDate: '2025-03-10' });
    const wiek = X.pola().filter((id) => !['vdoDawka', 'vdoDate', 'vdoW', 'vdoH', 'vdoNote'].includes(id));
    expect(wiek.map((id) => X.pole(id).value)).toEqual(wiek.map(() => ''));
    expect(wiek.length).toBeGreaterThan(0);
    X.zapisz();
    expect([X.bledy(), X.pytanie()]).toEqual(['Podaj wiek: lata i miesiące (0–11).', null]);
    X.wpisz({ [wiek[0]]: '12', [wiek[1]]: '2' });
    await zapisz(X, true);
    expect((await ostatnia(X, 'poprawka')).dane).toMatchObject({ dateISO: '2025-03-10', ageYears: 12, ageMonths: 2 });
  });

  it('dawny wpis bez leku w leczeniu z innymi wpisami: lek można uzupełnić, bez wyboru zostaje pusty', async () => {
    const X = await kartaZdarzen('edycja', { lista: [WL, { ...KO, ...BEZ_LEKU, dose: '' }] });
    await X.popraw('Kontynuację z 10.06.2026');
    expect(X.pole('vdoLek').value).toBe('');
    X.wpisz({ vdoDose: '1 mg / tydz.' }); X.zapisz();
    expect(X.bledy()).toBe('Wybierz lek.'); // dawka bez leku: odmowa jak w monitorze
    X.wpisz({ vdoLek: 'wegovy' }); X.wpisz({ vdoDose: '1 mg / tydz.' }); await zapisz(X);
    expect((await ostatnia(X, 'poprawka')).dane).toMatchObject({ drug: WL.drug, dose: '1 mg / tydz.', weight: 76 });
  });
});

describe('pytania i odmowy', () => {
  it('jedna ramka z kilkoma zdaniami; „Wróć” nie zapisuje; zmiana pola kasuje zgodę; „Zapisz mimo to” zapisuje i listy są od razu', async () => {
    const X = await kartaZdarzen('edycja', { lista: TRWA }), ile = (await wersje(X)).length;
    await X.popraw('Włączenie z 10.03.2026');
    X.wpisz({ vdoDawka: '', vdoW: '81' }); X.zapisz();
    expect(X.pytanie()).toBe(`${OCENA} Bez dawki wpis zniknie z osi czasu, a ocena może się przesunąć albo wstrzymać.`);
    expect(X.dom.activeElement.textContent).toBe('Wróć');
    X.wOknie('Wróć').click();
    expect([X.pytanie(), (await wersje(X)).length]).toEqual([null, ile]);
    X.zapisz(); X.wpisz({ vdoDawka: '1,7 mg / tydz.' }); X.zapisz();
    expect(X.pytanie()).toBe(OCENA);
    X.wOknie('Zapisz mimo to').click(); await X.koniec();
    expect([X.okno(), X.komunikat(), await X.lista(), await X.leczony()]).toEqual([null, 'Poprawiono Włączenie z 10.03.2026.', ['start 2026-03-10 81', opis([KO])[0]], true]);
    await vi.waitFor(() => expect(X.dom.activeElement.textContent).toBe('Poprawiono Włączenie z 10.03.2026.'));
  });

  it('komentarz i zapis bez zmian o nic nie pytają, a zapis bez zmian i tak dopisuje wersję', async () => {
    const X = await kartaZdarzen('edycja', { lista: TRWA });
    await X.popraw('Włączenie z 10.03.2026');
    await zapisz(X);
    const v = await ostatnia(X, 'poprawka');
    expect([X.okno(), X.komunikat(), v.dane.weight, v.dane.dose]).toEqual([null, 'Poprawiono Włączenie z 10.03.2026.', 80, '1 mg / tydz.']);
  });

  it('usunięty wzrost: dziecku Włączenie bez wzrostu nie przejdzie, przy Kontynuacji pytanie inne dla dziecka i dorosłego', async () => {
    const X = await kartaZdarzen('edycja', { lista: TRWA });
    await X.popraw('Włączenie z 10.03.2026');
    X.wpisz({ vdoH: '' }); X.zapisz();
    expect([X.bledy(), X.dom.activeElement === X.pole('vdoH')]).toEqual(['Włączenie wymaga wzrostu. Wpisz go w cm, np. 163,5.', true]);
    X.wOknie('Anuluj').click();
    await X.popraw('Kontynuację z 10.06.2026');
    X.wpisz({ vdoH: '' }); X.zapisz();
    expect(X.pytanie()).toBe('Bez wzrostu wpis nie będzie miał BMI-SDS i nie wejdzie do oceny leczenia.');
    const Y = await kartaZdarzen('edycja', { lista: dorosly(TRWA), urodzenie: DOROSLY });
    await Y.popraw('Kontynuację z 10.06.2026');
    Y.wpisz({ vdoH: '' }); Y.zapisz();
    expect(Y.pytanie()).toBe('Bez wzrostu wpis nie będzie miał BMI.');
  });

  it('odmowa stoi przy dacie i podaje, od kiedy albo do kiedy wolno', async () => {
    const X = await kartaZdarzen('edycja', { lista: [...TRWA, punkt('fikc-3', 'end', '2026-08-04', 75), punkt('fikc-4', 'start', '2026-09-01', 77), punkt('fikc-5', 'continue', '2026-10-06', 76)] });
    for (const [nazwa, data, tekst] of [
      ['Włączenie z 10.03.2026', '2026-07-01', 'Następny wpis jest z 10.06.2026. Podaj tę datę albo wcześniejszą.'],
      ['Włączenie z 01.09.2026', '2026-08-01', 'Poprzednie leczenie trwało do 04.08.2026. Podaj tę datę albo późniejszą.'],
      ['Zakończenie z 04.08.2026', '2026-06-01', 'Ostatni wpis jest z 10.06.2026. Podaj tę datę albo późniejszą.'],
      ['Zakończenie z 04.08.2026', '2026-09-20', 'Następne leczenie zaczyna się 01.09.2026. Podaj tę datę albo wcześniejszą.'],
      ['Kontynuację z 10.06.2026', '2026-01-10', 'Włączenie jest z 10.03.2026. Podaj tę datę albo późniejszą.'],
      ['Kontynuację z 10.06.2026', '2026-08-20', 'Tego dnia leczenie było przerwane. Popraw datę.'],
      ['Włączenie z 10.03.2026', '', 'Podaj datę włączenia.'],
      ['Włączenie z 10.03.2026', '2012-01-01', 'Data jest sprzed urodzenia pacjenta. Popraw ją.'],
    ]) {
      await X.popraw(nazwa);
      X.wpisz({ vdoDate: data }); X.zapisz();
      expect([nazwa, data, X.bledy(), X.pytanie(), X.dom.activeElement === X.pole('vdoDate')]).toEqual([nazwa, data, tekst, null, true]);
      X.wOknie('Anuluj').click();
    }
    expect((await wersje(X)).filter((v) => v.op === 'poprawka')).toEqual([]);
  });

  it('Zakończenie i nowe Włączenie z tego samego dnia z różnych wizyt: „Najpierw popraw datę…”', async () => {
    const X = await kartaZdarzen('edycja', { lista: TRWA });
    await X.dopisz(dane('end', '2026-10-01', 75), false);
    await X.dopisz(dane('start', '2026-10-01', 75, MOUNJARO));
    await X.popraw('Włączenie z 01.10.2026'); X.wpisz({ vdoDate: '2026-09-20' }); X.zapisz();
    expect(X.bledy()).toBe('Najpierw popraw datę Zakończenia Wegovy.');
    X.wOknie('Anuluj').click();
    await X.popraw('Zakończenie z 01.10.2026'); X.wpisz({ vdoDate: '2026-10-10' }); X.zapisz();
    expect(X.bledy()).toBe('Najpierw popraw datę Włączenia Mounjaro.');
  });

  it('Kontynuacja do innego cyklu, za Zakończenie, na dzień innego wpisu i w przyszłość: pytania, a zapis idzie razem z wizytą', async () => {
    const X = await kartaZdarzen('edycja', { lista: [...TRWA, punkt('fikc-3', 'end', '2026-08-04', 75)] });
    await X.popraw('Kontynuację z 10.06.2026'); X.wpisz({ vdoDate: '2026-09-15' }); X.zapisz();
    expect(X.pytanie()).toBe('Powstanie cykl 2 bez Włączenia. Jego ocena się wstrzyma.');
    X.wOknie('Zapisz mimo to').click(); await X.koniec();
    expect([X.komunikat(), await X.lista(), await X.leczony()]).toEqual(['Poprawiono Kontynuację z 15.09.2026.', ['start 2026-03-10 80', 'end 2026-08-04 75', 'continue 2026-09-15 76'], true]);
    const Y = await kartaZdarzen('edycja', { lista: [...TRWA, punkt('fikc-3', 'continue', '2026-07-10', 76)] });
    await Y.popraw('Kontynuację z 10.06.2026'); Y.wpisz({ vdoDate: '2026-07-10' }); Y.zapisz();
    expect(Y.pytanie()).toBe('Z tego dnia jest już wpis 76 kg.');
    Y.wOknie('Wróć').click();
    Y.wpisz({ vdoDate: '2099-01-02' }); Y.zapisz();
    expect(Y.pytanie()).toBe('Data (02.01.2099) jest z przyszłości.');
  });
});

describe('zmiana leku to jedna całość', () => {
  const para = (X) => X.stan().then((s) => s.punkty.slice(-2).map((p) => [p.type, p.dateISO, p.weight, p.drug.split(' ')[0], p.dose, p.comment || '', p.ageMonths]));
  it.each([['wcześniej', 'Włączenie', '2026-10-14', 9], ['później', 'Zakończenie', '2026-11-10', 10]])('wspólna data %s od strony wpisu %s: oba wpisy, jedno zdanie, leki, dawki i komentarz bez zmian', async (_k, nazwa, data, mies) => {
    const X = await kartaZdarzen('edycja', { lista: TRWA });
    await zmienLek(X);
    await X.popraw(`${nazwa} z ${D28}`);
    expect(X.teksty('vdo-razem')).toEqual([]);
    X.wOknie('Inna data lub pomiar').click();
    X.wpisz({ vdoDate: data });
    expect(X.teksty('vdo-razem')).toEqual([`Data i pomiar zmienią się też we wpisie ${nazwa === 'Włączenie' ? 'Zakończenie Wegovy' : 'Włączenie Mounjaro'}.`]);
    await zapisz(X);
    const pl = data.split('-').reverse().join('.');
    expect([X.okno(), X.komunikat(), await para(X)]).toEqual([null, `Poprawiono zmianę leku z ${pl}.`, [['end', data, 74, 'Wegovy', '1 mg / tydz.', '', mies], ['start', data, 74, 'Mounjaro', '2,5 mg / tydz.', 'fikcyjny powód', mies]]]);
    expect(await X.lista()).toEqual([...opis(TRWA), `end ${data} 74`, `start ${data} 74`]);
  });

  it('masa: oba wpisy; potem różne pomiary już się nie łączą; sama dawka i komentarz tylko w otwartym', async () => {
    const X = await kartaZdarzen('edycja', { lista: TRWA });
    await zmienLek(X);
    await X.popraw(`Zakończenie z ${D28}`);
    X.wpisz({ vdoNote: 'tylko tutaj' });
    expect(X.teksty('vdo-razem')).toEqual([]);
    X.wOknie('Inna data lub pomiar').click(); X.wpisz({ vdoW: '73,2' });
    await zapisz(X);
    expect((await para(X)).map((x) => [x[2], x[5]])).toEqual([[73.2, 'tylko tutaj'], [73.2, 'fikcyjny powód']]);
    // Drugie urządzenie poprawiło samo Włączenie: pomiary się różnią, więc każdy wpis poprawia się osobno.
    const s = await X.stan(), w0 = s.wpisy.find((x) => x.punkt.type === 'start' && x.punkt.dateISO === DZIEN), plan = X.D.planPoprawki(s, X.pid, w0.entryId, { ...X.D.normalizuj(w0.punkt).dane, weight: 72 });
    for (const v of plan.wersje) await X.prawdziwy.savePatientNoteOnce(X.D.zakoduj(X.pid, v));
    krok(); await X.rysuj();
    await X.popraw(`Zakończenie z ${D28}`);
    if (X.wOknie('Inna data lub pomiar')) X.wOknie('Inna data lub pomiar').click();
    X.wpisz({ vdoW: '74,4' });
    expect(X.teksty('vdo-razem')).toEqual([]);
    await zapisz(X);
    expect([X.komunikat().includes(`Poprawiono Zakończenie z ${D28}.`), (await para(X)).map((x) => x[2])]).toEqual([true, [74.4, 72]]);
  });

  it('zapisała się połowa: „Dokończ” kończy tym samym planem, „Zamknij” zostawia przyjęty przez reguły dziennik i zapisuje wizytę', async () => {
    for (const dalej of ['Dokończ', 'Zamknij']) {
      const X = await kartaZdarzen('edycja', { lista: TRWA });
      await zmienLek(X);
      await X.popraw(`Włączenie z ${D28}`);
      X.wOknie('Inna data lub pomiar').click(); X.wpisz({ vdoDate: '2026-10-14' });
      let n = 0;
      X.awaria.savePatientNoteOnce = async (f, ...a) => { n += 1; if (n > 1) throw new Error('fikcyjna awaria'); return f(...a); };
      await zapisz(X);
      const pol = 'Poprawiono tylko Zakończenie Wegovy. Włączenie Mounjaro jeszcze nie.';
      expect([X.bledy(), X.pole('vdoDate').disabled, await X.wpisy()]).toEqual([pol, true, [...opis(TRWA), 'end 2026-10-14 74', `start ${DZIEN} 74`]]);
      delete X.awaria.savePatientNoteOnce; krok();
      X.wOknie(dalej).click(); await X.koniec();
      expect([X.okno(), X.komunikat(), await X.lista()]).toEqual(dalej === 'Dokończ'
        ? [null, 'Poprawiono zmianę leku z 14.10.2026.', [...opis(TRWA), 'end 2026-10-14 74', 'start 2026-10-14 74']] : [null, pol, [...opis(TRWA), 'end 2026-10-14 74', `start ${DZIEN} 74`]]);
    }
  });
});

/** Wpis z drugiego urządzenia, gdy na tym stoi otwarte okno: dziennik się zmienia, Karta nie rysuje się od nowa. */
async function dopiszObok(X, d) {
  const plan = X.D.planNowego(await X.stan(), X.pid, d, {});
  krok();
  for (const v of plan.wersje) await X.prawdziwy.savePatientNoteOnce(X.D.zakoduj(X.pid, v));
  krok();
}

describe('masa poprawiona ręcznie we wpisie z tej wizyty', () => {
  const inna = async (X, nazwa, masa) => { await X.popraw(nazwa); X.wOknie('Inna data lub pomiar').click(); X.wpisz({ vdoW: masa }); await zapisz(X); };
  it('zostaje po poprawce samego komentarza; wpisany z powrotem pomiar wizyty znów jest „z tej wizyty”', async () => {
    const X = await kartaZdarzen('edycja', { lista: TRWA }), nazwa = `Zakończenie z ${D28}`;
    await X.otworz('Zakończ leczenie'); await zapisz(X);
    await inna(X, nazwa, '73,2');
    await X.popraw(nazwa);
    expect([wartosci(X).vdoW, X.teksty('vdo-krotka'), X.teksty('vdo-hint'), X.wOknie('Inna data lub pomiar')?.hidden ?? true]).toEqual(['73,2', [], [], true]);
    X.wpisz({ vdoNote: 'fikcyjny' }); await zapisz(X);
    expect([X.okno(), (await X.wpisy()).at(-1), (await ostatnia(X, 'poprawka')).dane.comment]).toEqual([null, `end ${DZIEN} 73.2`, 'fikcyjny']);
    await X.popraw(nazwa); X.wpisz({ vdoW: '74' }); await zapisz(X);
    await X.popraw(nazwa);
    expect(X.teksty('vdo-krotka')).toEqual([D28, '74 kg · 163 cm']);
  });

  it('zmiana leku: sama dawka nie zmienia masy w żadnym z dwóch wpisów', async () => {
    const X = await kartaZdarzen('edycja', { lista: TRWA }), nazwa = `Włączenie z ${D28}`;
    await zmienLek(X);
    await inna(X, nazwa, '73,2');
    await X.popraw(nazwa); X.wpisz({ vdoDawka: '5 mg / tydz.' });
    expect(X.teksty('vdo-razem')).toEqual([]);
    await zapisz(X);
    expect([(await X.wpisy()).slice(-2), (await ostatnia(X, 'poprawka', 'start')).dane.dose]).toEqual([[`end ${DZIEN} 73.2`, `start ${DZIEN} 73.2`], '5 mg / tydz.']);
  });

  it('wpis z pomiarem wizyty, który potem zmieniono w Analizie: okno nadal wstawia nowy', async () => {
    const X = await kartaZdarzen('edycja', { lista: TRWA });
    await X.otworz('Zakończ leczenie'); await zapisz(X);
    X.pomiar(73.5);
    await X.popraw(`Zakończenie z ${D28}`);
    expect([X.teksty('vdo-krotka')[1], X.teksty('vdo-roznica')]).toEqual(['73,5 kg · 163 cm', ['We wpisie jest jeszcze 74 kg. „Zapisz zmiany” wstawi pomiar z wizyty.']]);
    await zapisz(X);
    expect((await X.wpisy()).at(-1)).toBe(`end ${DZIEN} 73.5`);
  });

  it('Kontynuacja z pomiarem wizyty: masa zmieniona podczas odczytu dziennika zatrzymuje zapis, okno pokazuje nową i dopiero ją zapisuje', async () => {
    const X = await kartaZdarzen('edycja', { lista: TRWA });
    const plan = X.D.planNowego(await X.stan(), X.pid, dane('continue', DZIEN, 74), { wizyta: { ...X.wiazanie().visitContext, pomiar: true } });
    expect(plan.ok).toBe(true);
    krok(); await X.U.D.zapisz(X.pid, plan.wersje, { vault: X.prawdziwy }); krok(); await X.rysuj();
    await X.popraw(`Kontynuację z ${D28}`);
    X.wpisz({ vdoNote: 'fikcyjny' });
    let raz = true;
    X.awaria.listPatientNotesForPatient = async (f, ...a) => { const r = await f(...a); if (raz) { raz = false; X.pomiar(70); } return r; };
    await zapisz(X);
    expect([raz, X.teksty('vdo-krotka')[1], X.bledy() !== '', (await wersje(X)).filter((v) => v.op === 'poprawka')]).toEqual([false, '70 kg · 163 cm', true, []]);
    await zapisz(X);
    expect([X.okno(), (await X.wpisy()).at(-1), (await ostatnia(X, 'poprawka')).dane.comment]).toEqual([null, `continue ${DZIEN} 70`, 'fikcyjny']);
  });
});

/** Dwie równoległe poprawki tego samego wpisu z dwóch urządzeń: wpis z dwiema wersjami. */
async function dwieWersje(X, type) {
  const s = await X.stan(), w0 = s.wpisy.find((x) => x.punkt.type === type && x.punkt.dateISO === DZIEN);
  for (const comment of ['fikcyjny A', 'fikcyjny B']) {
    for (const v of X.D.planPoprawki(s, X.pid, w0.entryId, { ...X.D.normalizuj(w0.punkt).dane, comment }).wersje) await X.prawdziwy.savePatientNoteOnce(X.D.zakoduj(X.pid, v));
    krok();
  }
  await X.rysuj();
}

describe('zapis: drogi, awarie i drugie urządzenie', () => {
  it('drugi wpis zmiany leku ma dwie wersje: „Usuń” i wspólna masa każą najpierw wybrać wersję, komentarz przechodzi', async () => {
    const X = await kartaZdarzen('edycja', { lista: TRWA }), WYBIERZ = 'Najpierw wybierz wersję wpisu Włączenie Mounjaro.';
    await zmienLek(X);
    await dwieWersje(X, 'start');
    expect(X.akcje(DZIEN, 'Zakończenie')).toEqual(['Popraw', 'Usuń (nieaktywny)', WYBIERZ]);
    await X.popraw(`Zakończenie z ${D28}`);
    X.wOknie('Inna data lub pomiar').click(); X.wpisz({ vdoW: '70' });
    const ile = (await wersje(X)).length;
    await zapisz(X);
    expect([X.bledy(), (await wersje(X)).length, X.wOknie('Zapisz zmiany').disabled]).toEqual([WYBIERZ, ile, false]);
    X.wpisz({ vdoW: '74', vdoNote: 'fikcyjny' }); await zapisz(X);
    expect([X.okno(), (await ostatnia(X, 'poprawka', 'end')).dane.comment]).toEqual([null, 'fikcyjny']);
  });

  it('drugie urządzenie dodaje wpis przy otwartym oknie: zmieniony skutek zatrzymuje zapis zdarzenia i zwykłej Kontynuacji', async () => {
    // Jedyne Włączenie: okno nie pytało o ocenę całego leczenia, bo następnych wpisów nie było.
    const X = await kartaZdarzen('edycja', { lista: [WL] });
    await X.popraw('Włączenie z 10.03.2026'); X.wpisz({ vdoW: '81' });
    await dopiszObok(X, dane('continue', '2026-06-10', 76));
    await zapisz(X);
    expect([X.bledy(), await X.wpisy()]).toEqual([ZMIENIONE, opis(TRWA)]);
    // Zakończenie dopisane w innym oknie: Kontynuacja jest już w zakończonym leczeniu.
    const Y = await kartaZdarzen('edycja', { lista: TRWA });
    await Y.popraw('Kontynuację z 10.06.2026'); Y.wpisz({ vdoW: '75,8' });
    await dopiszObok(Y, dane('end', '2026-09-01', 75));
    await zapisz(Y);
    expect([Y.bledy(), await Y.wpisy()]).toEqual([ZMIENIONE, [...opis(TRWA), 'end 2026-09-01 75']]);
  });

  it('powtórka dodana w innym oknie: to samo pytanie co zwykle, a po „Zapisz mimo to” zapis', async () => {
    const X = await kartaZdarzen('edycja', { lista: [...TRWA, punkt('fikc-3', 'continue', '2026-07-10', 75)] });
    await X.popraw('Kontynuację z 10.06.2026'); X.wpisz({ vdoW: '75,8' });
    await dopiszObok(X, dane('continue', '2026-06-10', 75.8));
    await zapisz(X);
    expect([X.pytanie(), X.bledy()]).toEqual(['Z tego dnia jest już wpis 75,8 kg.', 'Z tego dnia jest już wpis 75,8 kg.']);
    X.wOknie('Zapisz mimo to').click(); await X.koniec();
    expect([X.okno(), (await X.wpisy()).filter((x) => x === 'continue 2026-06-10 75.8').length]).toEqual([null, 2]);
  });

  it('bez dozwolonej wizyty zwykła Kontynuacja nie przejdzie na datę, która zmieniłaby przebieg leczenia', async () => {
    const X = await kartaZdarzen('bez', { lista: [] });
    for (const [t, d, kg, x] of [['start', '2026-03-10', 80], ['continue', '2026-06-10', 76, { weightSource: 'pacjent', heightSource: 'pacjent' }], ['end', '2026-08-04', 75]]) await X.dopisz(dane(t, d, kg, x), false);
    await X.popraw('Kontynuację z 10.06.2026'); X.wpisz({ vdoDate: '2026-09-15' }); X.zapisz();
    expect([X.bledy(), X.pytanie(), X.dom.activeElement === X.pole('vdoDate')]).toEqual(['Ta data nie należy do aktywnego cyklu leczenia. Nowy cykl zaczyna się od Włączenia.', null, true]);
    expect((await wersje(X)).filter((v) => v.op === 'poprawka')).toEqual([]);
    X.wpisz({ vdoDate: '2026-07-01' }); await zapisz(X);
    expect((await ostatnia(X, 'poprawka')).dane.dateISO).toBe('2026-07-01');
  });

  it('zdarzenie w wizycie z niezapisanymi zmianami: okno mówi, że zapisze się cała, i tak robi; zwykła Kontynuacja nie rusza wizyty', async () => {
    const X = await kartaZdarzen('edycja', { lista: TRWA });
    X.pomiar(73);
    await X.popraw('Kontynuację z 10.06.2026');
    X.wpisz({ vdoW: '75,8' });
    expect(X.teksty('vdo-note')).toEqual([]);
    await zapisz(X);
    expect([X.S.zapisy, X.komunikat().includes('Poprawiono Kontynuację z 10.06.2026.')]).toEqual([0, true]);
    await X.popraw('Włączenie z 10.03.2026');
    X.wpisz({ vdoW: '80,2' });
    expect(X.teksty('vdo-note')).toEqual([ZAPIS]);
    await zapisz(X, true);
    expect([X.S.zapisy, await X.lista()]).toEqual([1, ['start 2026-03-10 80.2', 'continue 2026-06-10 75.8']]);
  });

  it.each(['Włączenie z 10.03.2026', 'Kontynuację z 10.06.2026'])('%s: pewne „nie zapisano” zostawia dane, niepewne blokuje pola, ponowienie nie dubluje wersji', async (nazwa) => {
    const X = await kartaZdarzen('edycja', { lista: TRWA });
    await X.popraw(nazwa); X.wpisz({ vdoNote: 'fikcyjny' });
    X.awaria.savePatientNoteOnce = async () => { throw new Error('fikcyjna awaria'); };
    await zapisz(X);
    expect([X.bledy(), X.pole('vdoNote').value, X.pole('vdoNote').disabled]).toEqual(['Nie zapisano. Spróbuj ponownie.', 'fikcyjny', false]);
    X.awaria.savePatientNoteOnce = async (f, nota, ...a) => { const r = await f(nota, ...a); if (X.D.odkoduj(nota).op !== 'poprawka') return r; X.awaria.listPatientNotesForPatient = async () => { throw new Error('fikcyjna awaria'); }; throw new Error('fikcyjna awaria'); };
    await zapisz(X);
    expect([X.bledy(), X.pole('vdoNote').disabled, !!X.wOknie('Zamknij')]).toEqual(['Nie wiadomo, czy zmiana się zapisała. Spróbuj ponownie.', true, true]);
    delete X.awaria.savePatientNoteOnce; delete X.awaria.listPatientNotesForPatient;
    X.wOknie('Spróbuj ponownie').click(); await X.koniec();
    expect([X.okno(), (await wersje(X)).filter((v) => v.op === 'poprawka').length, X.komunikat()]).toEqual([null, 1, `Poprawiono ${nazwa}.`]);
  });

  it('niepewny zapis i „Zamknij”: rozstrzyga dziennik', async () => {
    const X = await kartaZdarzen('edycja', { lista: TRWA });
    await X.popraw('Włączenie z 10.03.2026'); X.wpisz({ vdoW: '80,4' });
    X.awaria.savePatientNoteOnce = async (f, nota, ...a) => { const r = await f(nota, ...a); if (X.D.odkoduj(nota).op !== 'poprawka') return r; X.awaria.listPatientNotesForPatient = async () => { throw new Error('fikcyjna awaria'); }; throw new Error('fikcyjna awaria'); };
    await zapisz(X, true);
    Object.keys(X.awaria).forEach((k) => delete X.awaria[k]);
    X.wOknie('Zamknij').click(); await X.koniec();
    expect([X.okno(), X.komunikat(), await X.lista()]).toEqual([null, 'Poprawiono Włączenie z 10.03.2026.', ['start 2026-03-10 80.4', opis([KO])[0]]]);
  });

  it('wizyta się nie zapisała: poprawka zostaje, zdanie każe zapisać wizytę', async () => {
    const X = await kartaZdarzen('edycja', { lista: TRWA });
    X.S.bladZapisu = true;
    await X.popraw('Włączenie z 10.03.2026'); X.wpisz({ vdoW: '80,4' }); await zapisz(X, true);
    expect([X.okno(), X.komunikat(), (await X.wpisy())[0]]).toEqual([null, 'Zmianę zapisano, ale wizyty nie. Użyj „Zapisz zmiany”, żeby listy pacjentów były aktualne.', 'start 2026-03-10 80.4']);
  });

  it.each(['Włączenie z 10.03.2026', 'Kontynuację z 10.06.2026'])('%s poprawiony w tym czasie na drugim urządzeniu: bez nadpisania; po ponownym otwarciu okno ma jego dane', async (nazwa) => {
    const X = await kartaZdarzen('edycja', { lista: TRWA });
    await X.popraw(nazwa); X.wpisz({ vdoNote: 'z tego urządzenia' }); await zapisz(X); // wpis przeniesiony do dziennika
    await X.popraw(nazwa); X.wpisz({ vdoNote: 'druga poprawka' });
    const typ = nazwa.startsWith('Wł') ? 'start' : 'continue', s = await X.stan(), wpis = s.wpisy.find((x) => x.punkt.type === typ), plan = X.D.planPoprawki(s, X.pid, wpis.entryId, { ...X.D.normalizuj(wpis.punkt).dane, comment: 'z drugiego urządzenia' });
    for (const v of plan.wersje) await X.prawdziwy.savePatientNoteOnce(X.D.zakoduj(X.pid, v));
    krok();
    const ile = (await wersje(X)).length;
    await zapisz(X);
    expect([X.bledy(), X.wOknie('Zapisz zmiany').disabled, (await wersje(X)).length]).toEqual([ZMIENIONE, true, ile]);
    X.wOknie('Zamknij').click(); await X.rysowanie;
    await X.popraw(nazwa);
    expect(X.pole('vdoNote').value).toBe('z drugiego urządzenia');
  });
});

describe('przyciski w wierszu (§ 7)', () => {
  const DOCPRO = 'Edytuj w DocPro →', W_WIZYCIE = 'Zmienisz w nowej albo ostatnio założonej wizycie.', W_GABINECIE = 'Zmienisz w Gabinecie, w otwartej wizycie.';
  it.each(['nowa', 'edycja'])('%s wizyta: wcześniejsze zdarzenie — Popraw i DocPro, bez „Unieważnij”; dodane teraz i Kontynuacja — Popraw i Usuń', async (gdzie) => {
    const X = await kartaZdarzen(gdzie, { lista: TRWA });
    await X.otworz('Zakończ leczenie'); await zapisz(X);
    expect([X.akcje('2026-03-10').slice(0, 2), X.akcje('2026-06-10'), X.akcje(DZIEN)]).toEqual([['Popraw', DOCPRO], ['Popraw', 'Usuń'], ['Popraw', 'Usuń']]);
    expect(X.karta.sekcja.textContent).not.toContain('Unieważnij');
  });

  it.each([['starsza', 'gabinet', W_WIZYCIE], ['bez', 'gabinet', W_WIZYCIE], ['edycja', 'okno', W_GABINECIE]])('%s wizyta, %s: zdanie zamiast przycisków zdarzenia; stary przycisk niczego nie otwiera', async (gdzie, prezentacja, zdanie) => {
    const Y = await kartaZdarzen('edycja', { lista: TRWA }), stary = Y.przyWpisie('Popraw Włączenie z 10.03.2026');
    const X = await kartaZdarzen(gdzie, { lista: TRWA, prezentacja });
    expect(X.akcje('2026-03-10')).toEqual([zdanie]);
    expect([X.karta.sekcja.textContent.includes(DOCPRO), (await wersje(X)).length]).toEqual([false, 0]);
    if (gdzie === 'starsza') { await Y.S.edytuj(Y.pid, POPRZEDNIA); stary.click(); expect(Y.okno()).toBe(null); }
  });

  it('inna wizyta przy otwartym oknie: zapis odmawia, dane zostają', async () => {
    const X = await kartaZdarzen('edycja', { lista: TRWA });
    await X.popraw('Włączenie z 10.03.2026'); X.wpisz({ vdoNote: 'fikcyjny' });
    await X.S.edytuj(X.pid, POPRZEDNIA);
    X.zapisz(); await X.koniec();
    expect([X.bledy(), X.pole('vdoNote').value, (await wersje(X)).length]).toEqual(['Wpisu nie zapisano, bo wizyta została usunięta lub zmieniła się. Otwórz ją ponownie i zapisz wpis jeszcze raz.', 'fikcyjny', 0]);
  });

  it('nie wiadomo jeszcze, która wizyta jest ostatnia: przyciski nieaktywne, po odczycie działają, a otwarty wiersz zostaje', async () => {
    const X = await kartaZdarzen('edycja', { lista: TRWA, bezOdczytu: true });
    expect(X.akcje('2026-03-10').slice(0, 2)).toEqual(['Popraw (nieaktywny)', `${DOCPRO} (nieaktywny)`]);
    const wiersz = X.karta.sekcja.querySelectorAll('.vdo-item').find((x) => x.getAttribute('data-date') === '2026-03-10');
    wiersz.querySelector('.vdo-rozwin').click();
    delete X.awaria.getNewestSnapshot;
    X.Wi.poznajNajnowsza(X.pid);
    await vi.waitFor(() => expect(X.akcje('2026-03-10').slice(0, 2)).toEqual(['Popraw', DOCPRO]));
    expect([wiersz.isConnected, wiersz.querySelector('.vdo-rozwin').getAttribute('aria-expanded')]).toEqual([true, 'true']);
  });
});
