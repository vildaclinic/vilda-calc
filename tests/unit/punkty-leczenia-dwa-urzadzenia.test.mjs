import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { dwaUrzadzenia, klon, koniec, wiersz, zegar } from '../support/dwa-urzadzenia-wizyta.mjs';
import { funkcjaZ } from '../support/silnik-bmi.mjs';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

// P-PUNKTY-LECZENIA-DWA-URZADZENIA (docs/clinical/ALGORITHMS.md). Dane fikcyjne. Urządzenie B otworzyło następną wizytę, a na A
// zmieniono albo dodano punkt leczenia otyłości lub bisfosfonianem.
afterEach(koniec);
const OT = 'obesityTherapyPoints', BF = 'bisphosTherapyPoints';
const otylosc = (id, dateISO, dose, reszta) => ({ id, type: 'continue', dateISO, ageYears: 11, ageMonths: 5, weight: 80, height: 150, bmi: 35.6,
  drug: 'Wegovy (semaglutyd)', substance: 'Semaglutyd', dose, ...reszta });
const bisfo = (id, dateISO, dosePerKg, reszta) => ({ id, type: 'continue', dateISO, ageYears: 11, ageMonths: 5, weight: 30, indication: 'oi', drug: 'pamifos',
  dosePerKg, cycleDays: 3, infusionMin: 180, lsZ: null, tblhZ: null, fractures: null, heightSds: null, vas: null, ...reszta });
const ids = (p, t) => p[t].map(x => [x.id, x.dose ?? x.dosePerKg]);

async function przebieg(t, stan, naA, naB, { odp = 'scal', plan = 'pro' } = {}) {
  const d = await dwaUrzadzenia(p => { p[t] = klon(stan); }, plan);
  if (odp === null) d.b.setSaveConflictResolver(null); else d.odpowiadaj(odp);
  zegar(2); const nowa = await d.otworzNowa(d.b);
  zegar(3); if (naA) await d.popraw(d.a, p => naA(p[t], p)); await d.sync(d.a, d.b);
  naB?.(nowa.f[t], nowa.f);
  zegar(4); const wynik = await nowa.zapisz(), glowa = await d.glowa(d.b);
  return { d, nowa, wynik, glowa, lista: ids(glowa, t), surowe: d.pytania.b.flat(),
    pytania: d.pytania.b.flat().map(({ gdzie, rodzaj, pomiar, wZapisie, wObu, zostaje }) => [gdzie, rodzaj, pomiar.id, wZapisie?.id ?? null, !!wObu, (zostaje || []).map(x => x.id)]) };
}

for (const [t, nowy, dawki, pole] of [[OT, otylosc, ['1 mg / tydz.', '1,7 mg / tydz.', '2,4 mg / tydz.'], 'dose'], [BF, bisfo, [1, 0.8, 0.5], 'dosePerKg']])
  describe('P-PUNKTY-LECZENIA-DWA-URZADZENIA • ' + t, () => {
    const [d1, d2, d3] = dawki, stan = [nowy('p-1', '2026-05-10', d1)], zmien = l => { l[0][pole] = d2; };
    it('zmieniony gdzie indziej: okno pyta, każda odpowiedź daje swoją dawkę', async () => {
      const x = await przebieg(t, stan, zmien);
      expect([x.pytania, x.lista]).toEqual([[[t, 'zmieniony', 'p-1', 'p-1', false, []]], [['p-1', d2]]]);
      expect(x.wynik.przyjeteZBazy.find(w => w.gdzie === t).zamiast[pole]).toBe(d1);
      await koniec();
      expect((await przebieg(t, stan, zmien, null, { odp: 'nadpisz' })).lista).toEqual([['p-1', d1]]);
      await koniec();
      await expect(przebieg(t, stan, zmien, null, { odp: 'anuluj' })).rejects.toThrow('Zapis anulowany');
    });
    it('dodany gdzie indziej: nie znika, a dodany tutaj w tym samym miesiącu zostaje obok', async () => {
      const x = await przebieg(t, stan, l => { l.push(nowy('p-9', '2026-06-02', d2)); }, l => { l.push(nowy('p-5', '2026-06-28', d2)); });
      expect(x.pytania).toEqual([[t, 'dodany', 'p-9', null, false, []]]);
      expect(x.lista).toEqual([['p-1', d1], ['p-9', d2], ['p-5', d2]]);
    });
    it('dodany gdzie indziej staje tam, gdzie jest w bazie', async () => {
      const x = await przebieg(t, [nowy('p-1', '2026-05-10', d1), nowy('p-2', '2026-06-01', d1)], l => { l.splice(1, 0, nowy('p-9', '', d2)); });
      expect(x.lista).toEqual([['p-1', d1], ['p-9', d2], ['p-2', d1]]);
      await koniec();
      const y = await przebieg(t, stan, l => { l.unshift(nowy('p-0', '2026-04-01', d2)); });
      expect(y.lista).toEqual([['p-0', d2], ['p-1', d1]]);
    });
    it('w obu miejscach inna dawka: okno to mówi, a bez odpowiedzi zostaje formularz', async () => {
      const naB = l => { l[0][pole] = d3; }, x = await przebieg(t, stan, zmien, naB);
      expect([x.pytania, x.lista]).toEqual([[[t, 'zmieniony', 'p-1', 'p-1', true, []]], [['p-1', d2]]]);
      await koniec();
      expect((await przebieg(t, stan, zmien, naB, { odp: null })).lista).toEqual([['p-1', d3]]);
      await koniec();
      expect((await przebieg(t, stan, zmien, null, { odp: null })).lista).toEqual([['p-1', d2]]);
    });
    it('sama data zmieniona gdzie indziej też jest zmianą', async () => {
      const x = await przebieg(t, stan, l => { l[0].dateISO = '2026-05-17'; });
      expect([x.pytania.length, x.glowa[t][0].dateISO]).toEqual([1, '2026-05-17']);
    });
    it('ten sam rodzaj wpisu z tego samego dnia w obu miejscach to dwie wersje jednego', async () => {
      const x = await przebieg(t, stan, l => { l.push(nowy('p-9', '2026-06-02', d2)); }, l => { l.push(nowy('p-5', '2026-06-02', d3)); });
      expect([x.pytania, x.lista]).toEqual([[[t, 'zmieniony', 'p-9', 'p-5', true, []]], [['p-1', d1], ['p-9', d2]]]);
      await koniec();
      const to = await przebieg(t, stan, l => { l.push(nowy('p-9', '2026-06-02', d2)); }, l => { l.push(nowy('p-5', '2026-06-02', d2)); });
      expect([to.pytania, to.lista]).toEqual([[], [['p-1', d1], ['p-5', d2]]]);
    });
    it('bez pytania: zmiana i usunięcie tylko tutaj, usunięcie tylko tam, inny zapis tej samej treści', async () => {
      expect((await przebieg(t, stan, null, zmien)).lista).toEqual([['p-1', d2]]);
      await koniec();
      expect((await przebieg(t, stan, zmien, l => { l.pop(); })).lista).toEqual([]);
      await koniec();
      expect((await przebieg(t, stan, l => { l.pop(); })).lista).toEqual([['p-1', d1]]);
      await koniec();
      const x = await przebieg(t, stan, l => { Object.assign(l[0], { weight: String(l[0].weight), [pole]: String(l[0][pole]).replace(',', '.'), uwagi: '' }); });
      expect(x.pytania).toEqual([]);
    });
    it('strona, która nie może zapytać, nie zapisuje wizyty', async () => {
      const d = await dwaUrzadzenia(p => { p[t] = klon(stan); });
      zegar(2); const nowa = await d.otworzNowa(d.b);
      zegar(3); await d.popraw(d.a, p => zmien(p[t])); await d.sync(d.a, d.b);
      nowa.opcje.przyjeteZBazy = { patientId: d.patientId, wiersze: [], bezOkna: true };
      zegar(4); await expect(nowa.zapisz()).rejects.toMatchObject({ code: 'MEASUREMENTS_CHANGED_ELSEWHERE' });
    });
    it('formularz, który nie pokazał przyjętego punktu, nie pyta drugi raz', async () => {
      const x = await przebieg(t, stan, l => { zmien(l); l.push(nowy('p-9', '2026-06-02', d3)); });
      const f = klon(x.nowa.f); f[t] = klon(stan); delete f._visitCorrection;
      const przed = x.surowe.length;
      zegar(5);
      const H = await x.d.b.savePatient({ ...f, visit: { ...f.visit, visitId: crypto.randomUUID() } },
        { patientId: x.d.patientId, dedup: false, baselinePayload: x.nowa.opcje.baselinePayload, przyjeteZBazy: { patientId: x.d.patientId, wiersze: x.wynik.przyjeteZBazy } });
      expect(H.snapshotId).toBeTruthy();
      expect(x.d.pytania.b.flat()).toHaveLength(przed);
      expect(ids(await x.d.glowa(x.d.b), t)).toEqual([['p-1', d2], ['p-9', d3]]);
    });
    it('wersja Free bez zmian', async () => {
      const x = await przebieg(t, stan, zmien, null, { plan: 'free' });
      expect([x.pytania, x.lista]).toEqual([[], [['p-1', d1]]]);
    });
  });

describe('P-PUNKTY-LECZENIA-DWA-URZADZENIA • poprawka przez usunięcie i ponowne dodanie', () => {
  const stan = [bisfo('b-1', '2026-05-10', 1)];
  it('ten sam dzień: nowa wersja zastępuje dawną', async () => {
    const x = await przebieg(BF, stan, l => { l.splice(0, 1, bisfo('b-2', '2026-05-10', 0.5)); });
    expect([x.pytania, x.lista]).toEqual([[[BF, 'zmieniony', 'b-2', 'b-1', false, []]], [['b-2', 0.5]]]);
  });
  it('inny dzień: oba zostają, a okno wymienia dawny', async () => {
    const x = await przebieg(BF, stan, l => { l.splice(0, 1, bisfo('b-2', '2026-05-12', 1)); });
    expect([x.pytania, x.lista]).toEqual([[[BF, 'dodany', 'b-2', null, false, ['b-1']]], [['b-1', 1], ['b-2', 1]]]);
  });
  it('dwa wpisy z jednego dnia: ten sam punkt nie jest brany dwa razy', async () => {
    const x = await przebieg(BF, stan, l => { l.push(bisfo('b-3', '2026-06-02', 0.7), bisfo('b-2', '2026-06-02', 0.5)); }, l => { l.push(bisfo('b-5', '2026-06-02', 0.5)); });
    expect([x.pytania, x.lista]).toEqual([[[BF, 'dodany', 'b-3', null, false, []]], [['b-1', 1], ['b-3', 0.7], ['b-5', 0.5]]]);
  });
});

describe('P-PUNKTY-LECZENIA-DWA-URZADZENIA • dziennik leczenia otyłości', () => {
  const stan = [otylosc('dawny', '2026-05-10', '1 mg')], dziennik = (entryId, versionId) => ({ entryId, versionId, konflikt: false });
  it.each([
    ['inna wersja wpisu', [otylosc('otyl-1', '2026-05-10', '1 mg', { dziennik: dziennik('otyl-1', 'v1') })], l => { Object.assign(l[0], { dose: '2 mg', dziennik: dziennik('otyl-1', 'v2') }); }],
    ['dawny punkt przeniesiony do dziennika', stan, l => { Object.assign(l[0], { id: 'otylm-0nu588n-dawny', weightSource: 'gabinet', heightSource: 'gabinet', dziennik: dziennik('otylm-0nu588n-dawny', 'v1') }); }],
    ['wpis dodany do dziennika', stan, l => { l.push(otylosc('otyl-2', '2026-06-01', '2 mg', { dziennik: dziennik('otyl-2', 'v1') })); }],
  ])('%s: rozstrzyga dziennik, okno nie pyta', async (_n, przed, naA) => {
    expect((await przebieg(OT, przed, naA)).pytania).toEqual([]);
  });
  it('dawny punkt przeniesiony w formularzu, a w bazie zmieniony bez dziennika: bez pytania', async () => {
    const x = await przebieg(OT, stan, l => { l[0].dose = '2 mg'; }, l => { Object.assign(l[0], { id: 'otylm-0nu588n-dawny', dziennik: dziennik('otylm-0nu588n-dawny', 'v1') }); });
    expect(x.pytania).toEqual([]);
  });
  it('punkt oczekujący na dziennik jest porównywany jak zwykły', async () => {
    const x = await przebieg(OT, stan, l => { l[0].dose = '2 mg'; }, l => { l[0].dziennik = { entryId: null, versionId: null, konflikt: false, migawka: true }; });
    expect(x.pytania).toEqual([[OT, 'zmieniony', 'dawny', 'dawny', false, []]]);
  });
  it('dawny punkt bez preparatu jest przyjęty tak, jak trzyma go monitor', async () => {
    const x = await przebieg(OT, stan, l => { l.push({ id: 'x', type: 'end', dateISO: '02.06.2026', ageYears: 11, ageMonths: 5, weight: 78, drug: '– wybierz –' }); });
    expect(x.glowa[OT].at(-1)).toMatchObject({ id: 'x', drug: '', substance: '' });
  });
});

describe('P-GH-PUNKT-DWA-URZADZENIA • dorosły bez tabeli wzrastania', () => {
  const okno = loadBrowserScript('vilda_vault.js', { VildaGrowthMode: { pro: () => true, free: () => false }, crypto: globalThis.crypto });
  const os = p => okno.VildaGrowthHistory.tempoMeasurements(p).map(m => [m.ageMonths, m.height, m.weight].join('/'));
  async function dorosly({ wiersze = 0, rodzice, odp = 'scal', usun } = {}) {
    const d = await dwaUrzadzenia(p => {
      Object.assign(p.user, { age: 18, ageMonths: 6, dobISO: '2007-12-10', height: 160, weight: 60 });
      if (!rodzice) delete p.advanced.motherHeight;
      p.advanced.data.measurements = [wiersz(126, 131.5, 26.5), wiersz(132, 134.9, 28)].slice(0, wiersze);
      p.ghTherapyPoints[0] = { ...p.ghTherapyPoints[0], ageYears: 18, ageMonths: 6, height: 160, weight: 60 };
    });
    d.odpowiadaj(odp);
    zegar(2); const nowa = await d.otworzNowa(d.b);
    zegar(3); await d.popraw(d.a, p => { p.ghTherapyPoints[0].ageMonths = 5; usun?.(p); }); await d.sync(d.a, d.b);
    Object.assign(nowa.f.user, { age: 18, ageMonths: 9, height: 160, weight: 61 }); nowa.f.advanced.data = null;
    if (!rodzice) delete nowa.f.advanced.motherHeight;
    zegar(4); await nowa.zapisz();
    const glowa = await d.glowa(d.b);
    return { os: os(glowa), slady: glowa.removedMeasurements ?? null, pytania: d.pytania.b.flat() };
  }
  it('pomiar równy przesuniętemu punktowi zostaje na osi', async () => {
    expect(await dorosly()).toMatchObject({ os: ['222/160/60', '221/160/60'], slady: null });
    await koniec();
    expect((await dorosly({ odp: 'nadpisz' })).os).toEqual(['222/160/60']);
  });
  it('cała historia nadal wraca z bazy, bez śladów usunięcia', async () => {
    expect(await dorosly({ wiersze: 2 })).toMatchObject({ os: ['126/131.5/26.5', '132/134.9/28', '222/160/60', '221/160/60'], slady: null });
  });
  it('gdy historia z bazy nie wraca (wzrost rodziców), nie powstają fałszywe ślady usunięcia', async () => {
    expect(await dorosly({ wiersze: 2, rodzice: true })).toMatchObject({ os: ['222/160/60', '221/160/60'], slady: null });
  });
});

describe('P-PUNKTY-LECZENIA-DWA-URZADZENIA • treść okna', () => {
  const src = readFileSync(new URL('../../vilda_auth_ui.js', import.meta.url), 'utf8');
  const nazwy = ['wiekLataMianownik', 'Le', 'conflictDay', 'conflictMonths', 'conflictMeasurement', 'conflictPoint', 'conflictPointDetails', 'conflictEntry', 'conflictEntryDetails', 'conflictList', 'conflictDetails', 'conflictLines', 'Gh4', 'Gh1', 'GhBa', 'GhL'];
  const linie = new Function('i', nazwy.map(n => funkcjaZ(src, n)).join('\n') + '\nreturn conflictLines;')({});
  it('bisfosfonian: dawka, dni cyklu i tylko różniące się wyniki', () => {
    expect(linie([{ gdzie: BF, rodzaj: 'zmieniony', pomiar: bisfo('b', '2026-05-10', 0.5, { lsZ: -2.4 }), wZapisie: bisfo('b', '2026-05-10', 1) }])).toEqual([
      'punkt leczenia bisfosfonianem zmieniony gdzie indziej:\n' +
      'W bazie: Kontynuacja leczenia, 10.05.2026, wiek 11 lat 5 mies., OI, Pamifos, dawka 0,5 mg/kg × 3 dni, LS aBMD Z-score −2,4\n' +
      'W formularzu: Kontynuacja leczenia, 10.05.2026, wiek 11 lat 5 mies., OI, Pamifos, dawka 1 mg/kg × 3 dni, bez: LS aBMD Z-score\n' +
      'Po „Przyjmij dane z bazy” zostanie punkt z bazy.\nPo „Zapisz to, co w formularzu” zostanie punkt z formularza.']);
  });
  it('dodany punkt i dawny, którego nie ma już w bazie', () => {
    const [t] = linie([{ gdzie: BF, rodzaj: 'dodany', pomiar: bisfo('b', '2026-05-12', 1), zostaje: [bisfo('a', '2026-05-10', 1)] }]);
    expect(t).toMatch(/^punkt leczenia bisfosfonianem dodany gdzie indziej: Kontynuacja leczenia, 12\.05\.2026,/);
    expect(t).toContain('\nW formularzu jest też punkt, którego nie ma już w bazie: Kontynuacja leczenia, 10.05.2026,');
    expect(t).toContain('Zostanie po obu przyciskach. Jeśli to dawna wersja punktu z bazy, usuń ją po zapisie: w DocPro, w tabeli „Punkty terapii”. Potem zapisz wizytę jeszcze raz.');
    const [dwa] = linie([{ gdzie: BF, rodzaj: 'dodany', pomiar: bisfo('b', '2026-05-12', 1), zostaje: [bisfo('a', '2026-05-10', 1), bisfo('c', '2026-06-10', 1)] }]);
    expect(dwa).toContain('są też punkty, których nie ma już w bazie:');
    expect(dwa).toContain('Zostaną po obu przyciskach. Jeśli to dawne wersje punktów z bazy, usuń je po zapisie:');
  });
  it('każda różnica, o którą pyta brama, jest widoczna w oknie', () => {
    const wersje = (t, a, b) => linie([{ gdzie: t, rodzaj: 'zmieniony', pomiar: a, wZapisie: b }])[0].split('\n').slice(1, 3).map(x => x.replace(/^[^:]*: /, ''));
    const inne = { type: 'end', dateISO: '2026-05-11', ageMonths: 6, weight: 31, height: 151, drug: 'zomikos', substance: 'Inna', dose: '2 mg', comment: 'fikcyjny', indication: 'crmo',
      dosePerKg: 2, cycleDays: 1, infusionMin: 60, lsZ: -2, tblhZ: -1, fractures: 1, heightSds: -3, vas: 4 };
    for (const [t, wpis, brak] of [[BF, bisfo('b', '2026-05-10', 1), { dosePerKg: null }], [OT, otylosc('o', '2026-05-10', '1 mg'), { dose: '' }]])
      for (const podstawa of [wpis, { ...wpis, ...brak }]) for (const [pole, nowe] of Object.entries(inne)) {
        if (!(pole in wpis) && pole !== 'comment' || pole === 'comment' && t === BF) continue;
        for (const wartosc of [nowe, ...(['type', 'ageMonths'].includes(pole) || podstawa[pole] == null || podstawa[pole] === '' ? [] : [''])]) {
          const [baza, form] = wersje(t, { ...podstawa, [pole]: wartosc }, podstawa);
          expect(baza, t + ' ' + pole + '=' + wartosc).not.toBe(form);
        }
      }
  });
  it('otyłość: dawka tak, jak ją wpisano', () => {
    const [t] = linie([{ gdzie: OT, rodzaj: 'zmieniony', wObu: true, pomiar: otylosc('o', '2026-05-10', '1.7 mg / tydz.', { weight: 79.5 }), wZapisie: otylosc('o', '', '', { drug: '' }) }]);
    expect(t).toMatch(/^punkt leczenia otyłości zmieniony w obu miejscach:/);
    expect(t).toContain('W bazie: Kontynuacja leczenia, 10.05.2026, wiek 11 lat 5 mies., Wegovy (semaglutyd), dawka 1,7 mg / tydz., masa 79,5 kg\n');
    expect(t).toContain('W formularzu: Kontynuacja leczenia, bez daty, wiek 11 lat 5 mies., Semaglutyd, bez dawki, masa 80 kg\n');
  });
});
