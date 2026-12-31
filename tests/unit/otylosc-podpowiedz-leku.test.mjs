// Tabela przypadków klinicznych P-OTYLOSC-KONTYNUACJA (docs/clinical/ALGORITHMS.md): jaki lek i dawkę podpowiada okno „+ Kontynuacja”
// dla daty pomiaru i co zapisuje „Zapisz wpis”. PRODUKCYJNE okno i dziennik na PRAWDZIWYM sejfie. Dane wyłącznie FIKCYJNE.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { krok, urzadzenie, ustawZegar } from '../support/flota-dziennika.mjs';
import { loadBrowserScript } from '../support/load-browser-script.mjs';
import { D, SAXENDA, dopisz, karta, notatki, nowaWizyta, punkt } from '../support/karta-wpisow-otylosci.mjs';

beforeEach(ustawZegar);

const p = (dateISO, dose, nad = {}) => punkt(`fikc-${dateISO}-${nad.type || 'k'}`, dateISO, { dose, ...nad });
const SAX = { drug: SAXENDA };
const LISTA = [p('2026-01-17', '0,25 mg / tydz.', { type: 'start' }), p('2026-06-17', '1,7 mg / tydz.'), p('2026-09-17', '2,4 mg / tydz.')];
const DWA = [p('2025-02-10', '0,6 mg / dobę', { type: 'start', ...SAX }), p('2025-05-12', '3,0 mg / dobę', SAX), p('2025-08-12', '3,0 mg / dobę', { type: 'end', ...SAX }), ...LISTA];
const TEGO_DNIA = [...LISTA, p('2026-10-05', '2,4 mg / tydz.', { type: 'end' }), p('2026-10-17', '0,6 mg / dobę', { type: 'start', ...SAX }), p('2026-11-05', '1,2 mg / dobę', SAX)];
const BEZ_LEKU = LISTA.map((x) => ({ ...x, drug: '', dose: '1 mg' }));

/** [nr, opis, lista, data pomiaru, lek w oknie, dawka w oknie, co zapisano — lek | dawka albo odmowa]. */
const PRZYPADKI = [
  ['1', 'pomiar po ostatnim wpisie', LISTA, '2026-11-01', 'Wegovy', '2,4 mg / tydz.', 'Wegovy | 2,4 mg / tydz.'],
  ['2', 'pomiar między wpisami', LISTA, '2026-08-01', 'Wegovy', '1,7 mg / tydz.', 'Wegovy | 1,7 mg / tydz.'],
  ['3', 'starsza wizyta 18.09, a jest już późniejszy wpis 05.11 z 1,7 mg', [...LISTA, p('2026-11-05', '1,7 mg / tydz.', { weightSource: 'pacjent' })], '2026-09-18', 'Wegovy', '2,4 mg / tydz.', 'Wegovy | 2,4 mg / tydz.'],
  ['4', 'pomiar z dnia ostatniej Kontynuacji', LISTA, '2026-09-17', 'Wegovy', '1,7 mg / tydz.', 'Wegovy | 1,7 mg / tydz.'],
  ['5', 'pomiar z dnia Włączenia', LISTA, '2026-01-17', 'Wegovy', '0,25 mg / tydz.', 'Wegovy | 0,25 mg / tydz.'],
  ['6', 'pomiar z dnia Włączenia nowego leku', TEGO_DNIA, '2026-10-17', 'Saxenda', '0,6 mg / dobę', 'Saxenda | 0,6 mg / dobę'],
  ['7', 'pomiar z wcześniejszego cyklu z innym lekiem', DWA, '2025-07-10', 'Saxenda', '3,0 mg / dobę', 'Saxenda | 3,0 mg / dobę'],
  ['8', 'pomiar sprzed pierwszego wpisu', LISTA, '2026-01-05', 'Wegovy', '', 'Data 05.01.2026 jest wcześniej niż Włączenie (17.01.2026). Wizyta sprzed Włączenia nie należy do cyklu leczenia — popraw datę albo zapisz ją jako Włączenie.'],
  ['8b', 'to samo u pacjenta bez Włączenia w dzienniku', LISTA.slice(1), '2026-06-01', 'Wegovy', '', 'Ten wpis zaczyna leczenie albo zmienia lek. Dodasz go w Gabinecie, w otwartej wizycie.'],
  ['8b', 'to samo w otwartej wizycie, wcześniejszy pomiar z gabinetu', LISTA.slice(1), '2026-06-01', 'Wegovy', '', 'Wegovy | brak', 'wizyta'],
  ['9', 'wpisy bez leku, z samą dawką', BEZ_LEKU, '2026-08-01', '—', '1 mg', 'brak | 1 mg'],
];

describe('lek i dawka podpowiadane dla daty pomiaru — tabela z ALGORITHMS.md', () => {
  it.each(PRZYPADKI)('%s. %s', async (_nr, _opis, lista, data, lek, dawka, zapisano, gdzie = 'bez') => {
    const U = await urzadzenie('A'), w = await nowaWizyta(U, '2026-11-10', undefined, undefined, lista), k = await karta(U, w.pid, gdzie, w.wizyta, { lista0: lista, urodzenieISO: '2013-04-10' });
    k.doc.documentElement.querySelectorAll('button').find((b) => b.textContent.endsWith('Kontynuacja')).click();
    if (gdzie === 'wizyta') k.wDialogu('Wcześniejszy z gabinetu').click();
    k.wpisz({ vdoDate: data, vdoW: '77,7' });
    const okno = [k.okno().querySelectorAll('.vdo-value').at(-1).textContent, k.pole('vdoDose').value];
    expect(k.okno().textContent.match(/Wpis z tego dnia ma dawkę [^.]*\./)?.[0]).toBe(_nr === '4' ? 'Wpis z tego dnia ma dawkę 2,4 mg / tydz.' : undefined);
    k.okno().dispatch('submit');
    const wynik = async () => {
      const n = (await notatki(U, w.pid)).map(D.odkoduj).find((v) => v.op === 'zapis' && v.dane.weight === 77.7);
      return n ? `${(n.dane.drug || 'brak').split(' ')[0]} | ${n.dane.dose || 'brak'}` : k.bladOkna();
    };
    await vi.waitFor(async () => expect(await wynik()).toBeTruthy());
    expect([...okno, await wynik()]).toEqual([lek, dawka, zapisano]);
  });
});

describe('zdanie o dawce z tego samego dnia', () => {
  const okno = async (lista, data) => {
    const U = await urzadzenie('A'), w = await nowaWizyta(U, '2026-11-10', undefined, undefined, lista), k = await karta(U, w.pid, 'bez', w.wizyta, { lista0: lista });
    k.przycisk('+\u00a0Kontynuacja').click();
    k.wpisz({ vdoDate: data });
    expect(k.okno().textContent).not.toContain('..');
    return k.okno().textContent.match(/Wpis z tego dnia ma dawkę [^.]*\./)?.[0] || null;
  };
  it.each([
    ['ta sama dawka', [...LISTA, p('2026-10-10', '2,4 mg / tydz.')], '2026-10-10', null],
    ['zapis z kropką to ta sama dawka', [...LISTA, p('2026-10-10', '2.4 mg / tydz.')], '2026-10-10', null],
    ['wpis bez dawki', [...LISTA, p('2026-10-10', '')], '2026-10-10', null],
    ['Zakończenie tego dnia', [...LISTA, p('2026-10-10', '1,7 mg / tydz.', { type: 'end' }), p('2026-10-12', '0,25 mg / tydz.', { type: 'start' })], '2026-10-10', null],
    ['Kontynuacja w dniu Włączenia', [LISTA[0], p('2026-01-17', '0,5 mg / tydz.')], '2026-01-17', 'Wpis z tego dnia ma dawkę 0,5 mg / tydz.'],
    ['pierwszy wpis pacjenta bez Włączenia: podpowiedzi nie ma, zdanie jest', LISTA.slice(1), '2026-06-17', 'Wpis z tego dnia ma dawkę 1,7 mg / tydz.'],
  ])('%s', async (_opis, lista, data, zdanie) => { expect(await okno(lista, data)).toBe(zdanie); });
});

it('„Popraw” wpisu bez leku w otwartej wizycie: okno też nie ma leku i poprawka go nie dodaje', async () => {
  const lista = [p('2026-05-10', '', { type: 'start', drug: '' })], U = await urzadzenie('A'), w = await nowaWizyta(U, '2026-11-10', undefined, undefined, lista);
  await dopisz(U, w.pid, { drug: '', dose: '' }, { ...w.wizyta, pomiar: true }, lista);
  const k = await karta(U, w.pid, 'wizyta', w.wizyta, { lista0: lista, pomiar: { weight: 74.1, height: 163 } });
  k.przycisk('Popraw', '2026-11-10').click();
  expect([k.pole('vdoLek').value, k.pole('vdoLek').children[0].textContent]).toEqual(['', 'Wybierz lek']); // można uzupełnić, ale nie trzeba
  k.zapiszZmiany();
  const ostatni = async () => D.zloz(await notatki(U, w.pid), lista).punkty.at(-1);
  await vi.waitFor(async () => expect((await ostatni()).weight).toBe(74.1));
  expect((await ostatni()).drug || '').toBe('');
});

describe('4a. z dnia otwartej wizyty jest już wpis z wyższą dawką — tabela z ALGORITHMS.md', () => {
  const w0 = {};
  loadBrowserScript('obesity_response_criteria.js', w0); loadBrowserScript('vilda_cykle_leczenia.js', w0);
  /** [rodzaj ostatniej dawki, dawka, początek okna oceny] ostatniego cyklu. */
  const ocena = (punkty) => {
    const K = w0.ObesityResponseCriteria, c = w0.VildaCykleLeczenia.podziel(punkty).cykle.at(-1), r = K.punktOceny(K.getCriterion(c.wlaczenie.drug, '', c.wlaczenie.ageYears), c.punkty);
    return [r.okno.ostatniaDawka.rodzaj, D.dawkaPL(c.punkty.at(-1).dose), r.oknoOdISO];
  };
  // Dziecko: dorosłym ChPL Wegovy nie wyznacza okna oceny. Kolejność w dniu to kolejność zapisu, bez względu na źródło pomiaru.
  it.each(['pacjent', 'gabinet'])('wpis z 2,4 mg — %s: okno „Z tej wizyty” podpowiada 1,7 mg; po zapisie to obecna dawka, bez okna oceny, i następna podpowiedź', async (zrodlo) => {
    const lista = [p('2026-05-10', '0,25 mg / tydz.', { type: 'start' })], U = await urzadzenie('A'), w = await nowaWizyta(U, '2026-11-10', undefined, undefined, lista);
    await dopisz(U, w.pid, { dateISO: '2026-07-10', dose: '1,7 mg / tydz.' }, undefined, lista);
    await dopisz(U, w.pid, { dateISO: '2026-11-10', dose: '2,4 mg / tydz.', weight: 75, weightSource: zrodlo, heightSource: zrodlo }, undefined, lista);
    const punkty = async () => D.zloz(await notatki(U, w.pid), lista).punkty, k = await karta(U, w.pid, 'wizyta', w.wizyta, { lista0: lista, pomiar: { weight: 74.6, height: 163 } });
    expect(ocena(await punkty())).toEqual(['podtrzymujaca', '2,4 mg / tydz.', '2027-02-02']);
    krok();
    k.przycisk('+\u00a0Kontynuacja').click();
    expect(k.pole('vdoDose').value).toBe('1,7 mg / tydz.');
    expect(k.okno().textContent).toContain('Podpowiedziana z wpisu z 10.07.2026. Wpis z tego dnia ma dawkę 2,4 mg / tydz.');
    k.wpisz({ vdoDose: '2,4 mg / tydz.' }); // poprawiona dawka: zdania już nie ma
    expect(k.okno().textContent).not.toContain('Wpis z tego dnia');
    k.wpisz({ vdoDose: '2,0 mg / tydz.' }); // inna ręczna: zostaje samo zdanie o tym dniu
    expect([k.okno().textContent.includes('Podpowiedziana'), k.okno().textContent.includes('Wpis z tego dnia ma dawkę 2,4 mg / tydz.')]).toEqual([false, true]);
    k.wpisz({ vdoDose: '1,7 mg / tydz.' });
    k.okno().dispatch('submit');
    if (k.bladOkna()) k.wDialogu('Zapisz mimo to').click();
    await vi.waitFor(() => expect(k.dialog()).toBeNull());
    expect(ocena(await punkty())).toEqual(['inna', '1,7 mg / tydz.', null]);
    await k.rysuj();
    k.przycisk('+\u00a0Kontynuacja').click();
    k.wpisz({ vdoDate: '' });
    expect(k.pole('vdoDose').value).toBe('1,7 mg / tydz.');
  });
});
