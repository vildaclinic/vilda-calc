// Pytania i odmowy przy „Popraw” w Karcie wobec PRAWDZIWEGO monitora DocPro (etap 6, PR 6b; docs/OTYLOSC_ETAP6_USTALENIA.md § 3).
// Ta sama lista i ta sama poprawka idą do uruchomionego obesity_therapy_monitor.js i do funkcji okna Karty (reguły, pytaniaPoprawki).
// Wynik obu stron to odmowa albo zbiór kodów pytań; słowa są inne celowo. Jedyne odstępstwo (pytanie 2 z § 10): o ocenę całego leczenia
// Karta pyta tylko wtedy, gdy zmiana może ją przeliczyć — warunek jest niżej, nie lista przypadków. Dane wyłącznie FIKCYJNE.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import * as W from '../support/otylosc-wpisy.mjs';

const M = W.monitor(), { VildaDziennikOtylosci: D } = M.okno;
beforeAll(() => { vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-18T12:00:00') }); });
afterAll(() => { vi.useRealTimers(); });

const wpis = (id, type, dateISO, mies, weight, height, leku = 'wegovy', dose = '2,4 mg / tydz.', lata = 13) => ({ id, type, dateISO, ageYears: lata, ageMonths: mies, weight, height, ...W.lek(leku), dose });
const S = (id, d, ...r) => wpis(id, 'start', d, 3, 80, 160, ...r), K = (id, d, ...r) => wpis(id, 'continue', d, 5, 77, 161, ...r), Z = (id, d, ...r) => wpis(id, 'end', d, 7, 75, 162, ...r);
const s = S('s1', '2026-03-10'), k = K('k1', '2026-06-09'), z = Z('z1', '2026-08-11'), s2 = S('s2', '2026-09-15'), k2 = K('k2', '2026-11-10');
const zp = Z('zp', '2026-08-11'), sp = { ...zp, id: 'sp', type: 'start', ...W.lek('saxenda'), dose: '0,6 mg / dobę' }, kp = { ...K('kp', '2026-10-13'), ...W.lek('saxenda'), dose: '1,2 mg / dobę' };

const KODY = [[/^Ten punkt jest odniesieniem/, 'odniesienie'], [/^Data wizyty .* z przyszłości/, 'przyszlosc'], [/^Usunięcie (?:dawki|wzrostu|daty)/, null], [/./, 'cykl']];
const CZESCI = [['Usunięcie dawki', 'dawka'], ['Usunięcie wzrostu', 'wzrost'], ['Usunięcie daty', 'data']];
/** Poprawka w monitorze: ołówek, zmiana pól, przycisk rodzaju; na każde pytanie „tak”. */
function wMonitorze(lista, id, zmiana, typ) {
  M.ustaw(lista); M.popraw(id); M.wpisz(zmiana);
  M.zapisz(typ || lista.find((p) => p.id === id).type, true);
  const kom = M.komunikat();
  if (M.okno.obesityTherapyPointEditingId()) return { odmowa: true, powod: kom.tekst };
  const kody = M.pytania.flatMap((t) => { const kod = KODY.find(([w]) => w.test(t))[1]; return kod ? [kod] : CZESCI.filter(([w]) => t.includes(w)).map((x) => x[1]); });
  return { kody: new Set(kody) };
}
const dane = (p, zmiana) => {
  const { id, bmi, ...d } = p, { lek, data, masa, wzrost, dawka, komentarz } = zmiana;  
  return { ...d, ...(lek === undefined ? {} : W.lek(lek)), ...(data === undefined ? {} : { dateISO: data }), ...(masa === undefined ? {} : { weight: Number(masa) }),
    ...(wzrost === undefined ? {} : { height: wzrost === '' ? null : Number(wzrost) }), ...(dawka === undefined ? {} : { dose: dawka }), ...(komentarz === undefined ? {} : { comment: komentarz }) };
};
/** Ta sama poprawka tak, jak liczy ją okno „Popraw”; `kroki` — [[id, zmiana], …]. */
function wKarcie(lista, ...kroki) {
  const stan = D.zloz([], lista), zmiany = kroki.map(([id, zmiana]) => ({ rodzaj: 'popraw', id, dane: dane(lista.find((p) => p.id === id), zmiana) }));
  const r = D.sprawdzZmiany(stan, zmiany);
  return r.ok ? { kody: new Set(D.pytaniaPoprawki(stan, zmiany).map((x) => x.kod)), teksty: D.pytaniaPoprawki(stan, zmiany).map((x) => x.tekst) } : { odmowa: true, kod: r.odmowa.kod };
}
/** Pytanie 2 z § 10: Karta pyta o ocenę całego leczenia tylko przy Włączeniu, po którym są wpisy, i tylko po zmianie, od której ocena zależy. */
function zmieniaOcene(lista, id, zmiana) {
  const cykl = M.okno.VildaCykleLeczenia.podziel(lista).cykle.find((c) => c.punkty.some((p) => p.id === id)), p = lista.find((x) => x.id === id), po = dane(p, zmiana);
  return p.type === 'start' && cykl.punkty.at(-1).id !== id && ['dateISO', 'weight', 'height', 'drug', 'dose'].some((n) => (p[n] ?? '') !== (po[n] ?? ''));
}
function porownaj(lista, id, zmiana) {
  const m = wMonitorze(lista, id, zmiana), c = wKarcie(lista, [id, zmiana]);
  if (m.odmowa || c.odmowa) { expect([!!c.odmowa, !!m.odmowa], m.powod || c.kod).toEqual([true, true]); return { odmowa: c.kod }; }
  const oczekiwane = new Set(m.kody);
  expect(m.kody.has('odniesienie')).toBe(lista.find((p) => p.id === id).type === 'start'); // monitor pyta przy każdym Włączeniu
  if (!zmieniaOcene(lista, id, zmiana)) oczekiwane.delete('odniesienie');
  const kody = new Set(c.kody); kody.delete('powtorka'); // monitor tego pytania nie ma
  expect([...kody].sort()).toEqual([...oczekiwane].sort());
  return { kody: [...c.kody], monitor: [...m.kody] };
}

describe('te same przypadki w monitorze i w Karcie', () => {
  it.each([
    ['W1 Włączenie: masa', [s, k], 's1', { masa: '81' }, ['odniesienie']],
    ['W2 Włączenie: dawka', [s, k], 's1', { dawka: '1,7 mg / tydz.' }, ['odniesienie']],
    ['W3 Włączenie: usunięta dawka', [s, k], 's1', { dawka: '' }, ['odniesienie', 'dawka']],
    ['W4 Włączenie: usunięty wzrost', [s, k], 's1', { wzrost: '' }, 'brak-wzrostu'],
    ['W6 Włączenie: wcześniejsza data', [s, k], 's1', { data: '2026-02-01' }, ['odniesienie']],
    ['W7 Włączenie: data za następnym wpisem', [s, k], 's1', { data: '2026-07-01' }, 'odmowa'],
    ['W8 drugie Włączenie przed końcem poprzedniego leczenia', [s, k, z, s2, k2], 's2', { data: '2026-07-01' }, 'odmowa'],
    ['W9 jak W8, Włączenie jest jedynym wpisem cyklu', [s, k, z, s2], 's2', { data: '2026-07-01' }, 'odmowa'],
    ['W10 drugie Włączenie w dniu Zakończenia', [s, k, z, s2, k2], 's2', { data: '2026-08-11' }, ['odniesienie']],
    ['W11 Włączenie: inny lek przy następnych wpisach', [s, k], 's1', { lek: 'saxenda' }, 'odmowa'],
    ['W12 jedyne Włączenie: inny lek (Karta nie pyta — § 10, pytanie 2)', [s], 's1', { lek: 'saxenda' }, []],
    ['W14 Włączenie bez zmian (Karta nie pyta — § 10, pytanie 2)', [s, k], 's1', {}, []],
    ['W15 jedyne Włączenie: data z przyszłości', [s], 's1', { data: '2099-01-01' }, ['przyszlosc']],
    ['Z1 Zakończenie: późniejsza data', [s, k, z, s2, k2], 'z1', { data: '2026-08-20' }, []],
    ['Z2 Zakończenie przed ostatnim wpisem', [s, k, z], 'z1', { data: '2026-05-01' }, 'odmowa'],
    ['Z3 Zakończenie za Włączeniem następnego leczenia', [s, k, z, s2, k2], 'z1', { data: '2026-10-01' }, 'odmowa'],
    ['Z4 Zakończenie za całym następnym leczeniem', [s, k, z, s2], 'z1', { data: '2026-12-01' }, 'odmowa'],
    ['Z5 Zakończenie: masa', [s, k, z], 'z1', { masa: '74' }, []],
    ['Z6 Zakończenie: usunięty wzrost dziecka', [s, k, z], 'z1', { wzrost: '' }, 'brak-wzrostu'],
    ['Z7 Zakończenie: inny lek', [s, k, z], 'z1', { lek: 'saxenda' }, 'odmowa'],
    ['Z8 Zakończenie w dniu następnego Włączenia', [s, k, z, s2, k2], 'z1', { data: '2026-09-15' }, []],
    ['K1 Kontynuacja: masa', [s, k], 'k1', { masa: '76' }, []],
    ['K2 Kontynuacja: usunięta dawka', [s, k], 'k1', { dawka: '' }, ['dawka']],
    ['K3 Kontynuacja: usunięty wzrost', [s, k], 'k1', { wzrost: '' }, ['wzrost']],
    ['K4 Kontynuacja przed Włączeniem', [s, k], 'k1', { data: '2026-01-10' }, 'odmowa'],
    ['K5 Kontynuacja po Zakończeniu', [s, k, z], 'k1', { data: '2026-10-01' }, ['cykl']],
    ['K6 Kontynuacja do następnego cyklu', [s, k, z, s2, k2], 'k1', { data: '2026-10-01' }, ['cykl']],
    ['K7 Kontynuacja w przerwie', [s, k, z, s2, k2], 'k1', { data: '2026-09-01' }, 'odmowa'],
    ['K8 Kontynuacja: inny lek', [s, k], 'k1', { lek: 'saxenda' }, 'odmowa'],
    ['K9 pierwsza Kontynuacja cyklu bez Włączenia: masa', [k, K('k3', '2026-07-07')], 'k1', { masa: '79' }, []],
    ['P4 zmiana leku: inny nowy lek, bez dalszych wpisów (Karta nie pyta — § 10, pytanie 2)', [s, k, zp, sp], 'sp', { lek: 'mounjaro' }, []],
    ['P5 jak P4 z dalszymi wpisami', [s, k, zp, sp, kp], 'sp', { lek: 'mounjaro' }, 'odmowa'],
    ['P6 nowy lek na dotychczasowy (Karta nie pyta — § 10, pytanie 2)', [s, k, zp, sp], 'sp', { lek: 'wegovy' }, []],
    ['P7 samo nowe Włączenie przed Zakończeniem', [s, k, zp, sp], 'sp', { data: '2026-08-01' }, 'odmowa'],
    ['P8 samo nowe Włączenie później (Karta nie pyta — § 10, pytanie 2)', [s, k, zp, sp], 'sp', { data: '2026-08-20' }, []],
    ['P9 samo Zakończenie po nowym Włączeniu', [s, k, zp, sp], 'zp', { data: '2026-08-20' }, 'odmowa'],
    ['P10 samo Zakończenie wcześniej', [s, k, zp, sp], 'zp', { data: '2026-08-01' }, []],
    ['P11 sama masa Zakończenia', [s, k, zp, sp], 'zp', { masa: '74' }, []],
  ])('%s', (_nazwa, lista, id, zmiana, oczekiwane) => {
    const r = porownaj(lista, id, zmiana);
    if (typeof oczekiwane !== 'string') expect([...r.kody].sort()).toEqual([...oczekiwane].sort());
    else if (oczekiwane === 'odmowa') expect(r.odmowa).toBeTruthy();
    else expect(r.odmowa).toBe(oczekiwane);
  });

  it('1500 losowych poprawek jednego wpisu', () => {
    const r = W.losownik(20261231), { los, jeden } = r, ile = { odmowa: 0, odniesienie: 0, dawka: 0, wzrost: 0, cykl: 0, przyszlosc: 0, bez: 0 };
    for (let i = 0; i < 1500; i += 1) {
      const dorosly = los(3) === 0, lista = [], dni = Array.from({ length: 2 + los(6) }, () => los(300)).sort((a, b) => a - b);
      const dzien = (n) => new Date(Date.UTC(2026, 0, 5 + n)).toISOString().slice(0, 10);
      let trwa = los(5) > 0 ? null : 'wegovy';
      dni.forEach((n, j) => {
        const mies = Math.floor(n / 30.4), lek = trwa || jeden(['wegovy', 'saxenda']), type = !trwa ? 'start' : j > 0 && los(4) === 0 ? 'end' : 'continue';
        trwa = type === 'end' ? null : lek;
        lista.push(wpis(`p${j}`, type, dzien(n), mies, 90 - j, los(6) || type !== 'continue' ? 160 + j : null, lek, los(5) ? '1 mg / tydz.' : '', dorosly ? 40 : 13));
      });
      const p = jeden(lista), zmiana = jeden([{}, { masa: '71.5' }, { data: dzien(los(300)) }, { data: dzien(los(300)) }, { data: jeden(lista).dateISO }, { data: '2027-02-01' }, { wzrost: '' }, { wzrost: '171' }, { dawka: '' },
        { dawka: '0,5 mg / tydz.' }, { lek: jeden(['wegovy', 'saxenda']) }, { masa: '70', dawka: '', data: dzien(los(300)) }]);
      const wynik = porownaj(lista, p.id, zmiana);
      if (wynik.odmowa) ile.odmowa += 1; else if (!wynik.kody.length) ile.bez += 1; else wynik.kody.forEach((x) => { ile[x] += 1; });
    }
    for (const [co, n] of Object.entries(ile)) expect(n, co).toBeGreaterThan(20);
  });
});

describe('nazwane różnice poza pytaniem 2 z § 10', () => {
  it('drugi wpis z tego samego dnia: pyta tylko Karta (§ 3)', () => {
    const lista = [s, k, K('k3', '2026-07-07')];
    expect([[...wMonitorze(lista, 'k1', { data: '2026-07-07' }).kody], wKarcie(lista, ['k1', { data: '2026-07-07' }])]).toEqual([[], { kody: new Set(['powtorka']), teksty: ['Z tego dnia jest już wpis 77 kg.'] }]);
  });
  it('wpis z przyszłą datą, zmienia się co innego: monitor pyta o datę za każdym razem, Karta tylko o zmienioną (§ 3)', () => {
    const lista = [s, K('k1', '2027-02-01')];
    expect([[...wMonitorze(lista, 'k1', {}).kody], [...wKarcie(lista, ['k1', { komentarz: 'fikcyjny' }]).kody]]).toEqual([['przyszlosc'], []]);
  });
  it('W13, Z9, Z10, K10: rodzaj wpisu zmienia tylko monitor; okno Karty tego nie daje (§ 10, pytanie 3)', () => {
    expect([...wMonitorze([s, k], 's1', {}, 'continue').kody]).toEqual(['odniesienie']);
    expect([...wMonitorze([s, k, z], 'z1', {}, 'continue').kody]).toEqual([]);
    expect(wMonitorze([s, k, z, s2], 'z1', {}, 'continue').odmowa).toBe(true);
    expect([...wMonitorze([k, K('k3', '2026-07-07')], 'k1', {}, 'start').kody]).toEqual(['odniesienie']);
  });
  it('W5: usunięcie daty Kontynuacji monitor przyjmuje z pytaniem, Karta wymaga daty', () => {
    expect([...wMonitorze([s, k], 'k1', { data: '' }).kody]).toEqual(['data']);
    expect(D.normalizuj(dane(k, { data: '' })).bledy).toContain('data');
  });
});

describe('zmiana leku jako jedna całość: pytania zbierają się z obu wpisów', () => {
  it('poprawka od strony Zakończenia pyta o ocenę nowego leczenia, które ma już dalsze wpisy — jednym zdaniem', () => {
    const masa = { masa: '74' };
    expect(wKarcie([s, k, zp, sp, kp], ['zp', masa], ['sp', masa]).teksty).toEqual(['Ocena całego leczenia policzy się od nowa.']);
    expect(wKarcie([s, k, zp, sp, kp], ['zp', masa]).teksty).toEqual([]);
    expect(wKarcie([s, k, zp, sp], ['zp', masa], ['sp', masa]).teksty).toEqual([]);
  });
  it('wspólna data za innym wpisem z tego dnia: drugi wpis pary nie jest powtórką', () => {
    expect(wKarcie([s, k, zp, sp], ['zp', { data: '2026-08-20' }], ['sp', { data: '2026-08-20' }]).teksty).toEqual([]);
  });
});
