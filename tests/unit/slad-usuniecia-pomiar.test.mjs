import { afterEach, describe, expect, it } from 'vitest';
import { freeJakNaAudyt } from '../support/free-jak-audyt.mjs';
import { otworzZrodlo, poprawWizyte } from '../support/popraw-wizyte.mjs';
import { sprzatnij, urzadzenie, wytnijFunkcje, zrodlo } from './sesja-zapisu-uprzaz.mjs';

// P-SLAD-USUNIECIA (docs/clinical/ALGORITHMS.md): pomiar usunięty w drugim oknie po otwarciu formularza wracał po cichu
// z zapisem. Usunięcie zostawia w rekordzie ślad i tylko wtedy zapis pyta. Tylko PRO, Free bez zmian. Prawdziwy sejf, „Usuń pomiar” z Karty pacjenta (deleteMeasurementRow). Dane fikcyjne.
afterEach(sprzatnij);
const mode = name => ({ pro: () => name === 'pro', free: () => name === 'free', pending: () => false });
const copy = value => structuredClone(value), tidy = value => JSON.parse(JSON.stringify(value));
const UID = 'm-fikcyjny-150', DZIEN = '2025-12-17';
const inny = { ageMonths: 120, ageYears: 10, height: 141, weight: 33 };
const wiersz = (zmiany = {}) => {
  const row = { ageMonths: 150, height: 155, weight: 43, ...zmiany };
  return tidy({ ...row, ageYears: row.ageMonths / 12 });
};
const wizyta = clinicalDateISO => ({ version: 1, visitId: globalThis.crypto.randomUUID(), clinicalDateISO,
  createdAtISO: '2026-09-20T10:00:00.000Z', origin: 'explicit' });
const karta = (measurements, history = measurements, data = '2026-09-20') => copy({ name: 'Testowy Jan', visit: wizyta(data),
  user: { firstName: 'Jan', lastName: 'Testowy', sex: 'M', age: 13, ageMonths: 3, height: 160, weight: 48,
    dobISO: '2013-06-17', measuredAtISO: '2026-09-20' },
  advanced: { data: { measurements } }, intake: { pal: '1.6', estKcalPerDay: 2100, history } });
const widok = rows => rows.map(({ ageMonths, height, weight, dateISO }) => [ageMonths, height, weight, dateISO ?? null]);
const klucz = row => `${row.ageMonths}|${row.height.toFixed(2)}|${row.weight.toFixed(2)}`;
// Karta mówi lekarzowi, że kopia w „Szacowanym spożyciu energii” też zniknie (intakeCopy).
const usun = (row, current = false) => (v, id) => v.deleteMeasurementRow(id, tidy({ key: klucz(row), uid: row.uid, dateISO: row.dateISO ?? null,
  current: current || undefined, intakeCopy: 'copy' }));
const chwila = () => new Promise(resolve => { setTimeout(resolve, 5); });
const wersja = poprawWizyte;
async function zapisz({ plan = 'pro', zapis, drugie, formularz = copy, decyzja = 'scal', baza = copy, bezOkna, sejf, zrodlo = plan === 'pro' }) {
  const d = await urzadzenie({ krypto: false, ...sejf }), { v } = d;
  d.win.VildaGrowthMode = mode(plan);
  const { patientId } = await v.savePatient(copy(zapis), { dedup: false });
  const wczytane = (await v.getLatestSnapshot(patientId)).payload, zrodloZ = zrodlo ? await otworzZrodlo(v, patientId) : null;
  if (drugie) await drugie(v, patientId);
  await chwila();
  const pytania = [];
  v.setSaveConflictResolver(decyzja === 'bez okna' ? null : async pytanie => {
    pytania.push(pytanie.foreign);
    if (decyzja === 'błąd okna') throw new Error('fikcyjny błąd okna');
    return decyzja;
  });
  const payload = formularz(copy(wczytane));
  payload.visit = wizyta('2026-12-20');
  const wynik = await v.savePatient(payload, { patientId, baselinePayload: baza(wczytane), ...zrodloZ?.(payload),
    ...(bezOkna && { przyjeteZBazy: { patientId: null, wiersze: [], bezOkna } }) }).catch(error => error);
  const zapisane = (await v.getLatestSnapshot(patientId)).payload;
  return { v, patientId, pytania, wynik, zapisane, wiersze: widok(zapisane.advanced.data.measurements), spozycie: widok(zapisane.intake.history) };
}
const rodzaje = pytania => pytania.flat().map(item => item.rodzaj);

describe('P-SLAD-USUNIECIA • pomiar usunięty w drugim oknie', () => {
  it.each([['z identyfikatorem', { uid: UID, dateISO: DZIEN }], ['dawny, bez identyfikatora', {}]])(
    'pomiar %s: pytanie, a każdy przycisk robi to, co opisuje', async (_, pola) => {
      const row = wiersz(pola), dane = { zapis: karta([inny, row]), drugie: usun(row) };
      const przyjete = await zapisz(dane);
      expect(przyjete.pytania).toEqual([[expect.objectContaining({ gdzie: 'advanced', rodzaj: 'usuniety' })]]);
      expect(widok([przyjete.pytania[0][0].pomiar])).toEqual(widok([row]));
      expect(przyjete.wiersze).toEqual(widok([inny]));
      // Pewna kopia znika razem z pomiarem, a wynik policzony z niej jest nieaktualny.
      expect([przyjete.spozycie, przyjete.zapisane.intake.estKcalPerDay]).toEqual([widok([inny]), null]);
      expect(przyjete.wynik.przyjeteZBazy[0].kopia).toMatchObject({ przed: row, po: null });
      const wlasne = await zapisz({ ...dane, decyzja: 'nadpisz' });
      expect([wlasne.pytania.length, wlasne.wiersze, wlasne.spozycie]).toEqual([1, widok([inny, row]), widok([inny, row])]);
      const anulowane = await zapisz({ ...dane, decyzja: 'anuluj' });
      expect([anulowane.wynik.vildaSaveAborted, anulowane.wiersze]).toEqual([true, widok([inny])]);
    });

  // Nowy pomiar (z identyfikatorem) wpisany w drugim oknie po usunięciu dawnego: ten sam miesiąc i masa, inny wzrost. Poprawka
  // wpisana tutaj w usuniętym pomiarze nie trafia do nowego.
  it.each([
    ['masa', { dateISO: DZIEN }, DZIEN, { weight: 45 }],
    ['wiek', { dateISO: DZIEN }, DZIEN, { ageMonths: 151, ageYears: 151 / 12 }],
    ['masa i nadany identyfikator, pomiar bez dnia', {}, '2025-12-28', { weight: 45, uid: 'm-earlier-nadany' }]
  ])('usunięty, a potem wpisany tam podobny nowy; tutaj poprawiono usunięty (%s): dwa pomiary, nigdy jeden z wartościami obu', async (_, pola, dzien, poprawka) => {
    const dawny = wiersz(pola), nowy = wiersz({ height: 150, uid: 'm-fikcyjny-nowy', dateISO: dzien }), tutaj = { ...dawny, ...poprawka };
    const dane = { zapis: karta([inny, dawny]), formularz: p => { Object.assign(p.advanced.data.measurements[1], poprawka); return p; },
      drugie: async (v, id) => { await usun(dawny)(v, id); await chwila(); await wersja(rows => { rows.push(copy(nowy)); })(v, id); } };
    const lista = rows => widok(rows).map(String).sort();
    for (const [decyzja, zostaje] of [['scal', [inny, nowy]], ['nadpisz', [inny, tutaj]], ['błąd okna', [inny, nowy, tutaj]]]) {
      const x = await zapisz({ ...dane, decyzja });
      expect([decyzja, rodzaje(x.pytania), x.wiersze.map(String).sort()]).toEqual([decyzja, ['dodany', 'usuniety'], lista(zostaje)]);
      await sprzatnij();
    }
  });

  it.each([
    ['z dniem', { dateISO: DZIEN }, {}, {}], ['bez dnia, tam wpisany z dniem', {}, {}, {}],
    ['z dniem, tutaj nadany identyfikator', { dateISO: DZIEN }, { uid: 'm-earlier-nadany' }, {}],
    ['z dniem, tam z wiekiem kostnym', { dateISO: DZIEN }, {}, { boneAgeYears: 11 }]
  ])('usunięty i wpisany tam poprawnie, a tutaj poprawiony tak samo (%s): zostaje raz', async (_, pola, tutaj, tam) => {
    const dawny = wiersz(pola), dane = { zapis: karta([inny, dawny]),
      formularz: p => { Object.assign(p.advanced.data.measurements[1], { height: 156, ...tutaj }); return p; },
      drugie: async (v, id) => { await usun(dawny)(v, id); await chwila();
        await wersja(rows => { rows.push(wiersz({ height: 156, uid: 'm-fikcyjny-nowy', dateISO: DZIEN, ...tam })); })(v, id); } };
    for (const decyzja of ['scal', 'nadpisz', 'błąd okna', 'bez okna']) {
      const x = await zapisz({ ...dane, decyzja });
      expect([decyzja, rodzaje(x.pytania).filter(r => r !== 'zmieniony'), x.wiersze.map(w => w.slice(0, 3))]).toEqual([decyzja, [], [[120, 141, 33], [150, 156, 43]]]);
      await sprzatnij();
    }
  });

  // Trzy formularze otwarte z tym samym pomiarem: w drugim lekarz zostawił go z poprawką mimo usunięcia.
  it.each([
    ['ta sama masa', { weight: 45 }, [], [150, 155, 45]], ['inna masa', { weight: 44 }, ['zmieniony'], [150, 155, 45]], ['wzrost', { height: 156 }, ['zmieniony'], [150, 156, 45]]
  ])('usunięty, a w drugim formularzu zostawiony z poprawką; tutaj %s: jeden pomiar, bez mowy o usunięciu', async (_, poprawka, pytania, wynik) => {
    for (const pola of [{}, { dateISO: DZIEN }, { uid: UID, dateISO: DZIEN }]) {
      const dawny = wiersz(pola);
      const x = await zapisz({ zapis: karta([inny, dawny]), formularz: p => { Object.assign(p.advanced.data.measurements[1], poprawka); return p; },
        drugie: async (v, id) => {
          const otwarty = copy((await v.getLatestSnapshot(id)).payload), zrodloY = await otworzZrodlo(v, id);
          await usun(dawny)(v, id); await chwila();
          v.setSaveConflictResolver(async () => 'nadpisz');
          const y = copy(otwarty); y.advanced.data.measurements[1].weight = 45; y.visit = wizyta('2026-12-10');
          await v.savePatient(y, { patientId: id, baselinePayload: otwarty, ...zrodloY(y) });
          expect((await v.getLatestSnapshot(id)).payload.removedMeasurements.map(s => s.step % 2)).toEqual([0]);
        } });
      expect([rodzaje(x.pytania), x.wiersze.map(w => w.slice(0, 3))]).toEqual([pytania, [[120, 141, 33], wynik]]);
      await sprzatnij();
    }
  });

  it.each([['bez dnia', {}], ['z dniem', { dateISO: DZIEN }]])('usunięcie przyjęte w zapisie z dopisanym podobnym pomiarem dalej działa (%s)', async (_, pola) => {
    const dawny = wiersz(pola), nowy = wiersz({ height: 150, uid: 'm-fikcyjny-nowy', dateISO: DZIEN });
    const x = await zapisz({ zapis: karta([inny, dawny]), drugie: async (v, id) => {
      const otwarty = copy((await v.getLatestSnapshot(id)).payload), zrodloY = await otworzZrodlo(v, id);
      await usun(dawny)(v, id); await chwila();
      v.setSaveConflictResolver(async () => 'scal');
      const y = copy(otwarty); y.advanced.data.measurements.push(copy(nowy)); y.visit = wizyta('2026-12-10');
      await v.savePatient(y, { patientId: id, baselinePayload: otwarty, ...zrodloY(y) });
      const { payload } = await v.getLatestSnapshot(id);
      expect([widok(payload.advanced.data.measurements), payload.removedMeasurements.map(s => s.step % 2)]).toEqual([widok([inny, nowy]), [1]]);
      await usun(nowy)(v, id);
    } });
    expect([rodzaje(x.pytania), x.wiersze]).toEqual([['usuniety'], widok([inny])]);
  });

  // Poprawiony dawny pomiar bez identyfikatora obok działającego śladu, jak po wyborze tej wersji w „Konflikcie korekt wizyty”.
  it('w bazie jest poprawiona wersja bez identyfikatora: jeden pomiar i obie poprawki', async () => {
    const dawny = wiersz({ dateISO: DZIEN });
    const x = await zapisz({ zapis: karta([inny, dawny]), formularz: p => { p.advanced.data.measurements[1].height = 156; return p; },
      drugie: async (v, id) => { await usun(dawny)(v, id); await chwila(); await wersja(rows => { rows.push({ ...dawny, weight: 45 }); })(v, id); } });
    expect([rodzaje(x.pytania), x.wiersze]).toEqual([['zmieniony'], widok([inny, { ...dawny, height: 156, weight: 45 }])]);
  });

  // Nowy pomiar z innego dnia, wpisany tutaj, nie jest poprawioną wersją usuniętego.
  it.each([['inna masa', { weight: 44, dateISO: '2025-12-28' }], ['inny wzrost', { height: 156, dateISO: '2025-12-28' }], ['inny miesiąc', { ageMonths: 149, dateISO: '2025-11-20' }]])(
    'usunięty tam i tutaj, a tutaj wpisany nowy (%s): bez pytania, nowy zostaje, a usunięcie działa dalej', async (_, pola) => {
      const dawny = wiersz({ dateISO: DZIEN }), nowy = wiersz({ uid: 'm-fikcyjny-nowy', ...pola });
      for (const decyzja of ['scal', 'nadpisz', 'błąd okna', 'bez okna']) {
        const x = await zapisz({ zapis: karta([inny, dawny]), drugie: usun(dawny), decyzja,
          formularz: p => { p.advanced.data.measurements.splice(1, 1, copy(nowy)); return p; } });
        expect([decyzja, x.pytania, x.wiersze, x.zapisane.removedMeasurements.map(s => s.step % 2)]).toEqual([decyzja, [], widok([inny, nowy]), [1]]);
        await sprzatnij();
      }
    });

  it.each([['bez dnia', {}], ['z dniem', { dateISO: DZIEN }]])('usunięty tam, a tutaj obok niego wpisany taki sam nowy (%s): pytanie tylko o usunięty', async (_, pola) => {
    const dawny = wiersz(pola), nowy = wiersz({ uid: 'm-fikcyjny-nowy' });
    const x = await zapisz({ zapis: karta([inny, dawny]), drugie: usun(dawny), formularz: p => { p.advanced.data.measurements.push(copy(nowy)); return p; } });
    expect([rodzaje(x.pytania), x.wiersze]).toEqual([['usuniety'], widok([inny, nowy])]);
  });

  // Dwa podobne nowe pomiary: żaden nie jest pewną wersją usuniętego, więc okno nie pyta i oba zostają.
  it.each([['bez dnia', {}], ['z dniem usuniętego', { dateISO: DZIEN }]])('usunięty tam i tutaj, a tutaj wpisane dwa nowe, drugi %s: oba zostają', async (_, pola) => {
    const dawny = wiersz({ dateISO: DZIEN }), nowe = [wiersz({ weight: 44, dateISO: '2025-12-28', uid: 'm-fikcyjny-n1' }), wiersz({ height: 156, uid: 'm-fikcyjny-n2', ...pola })];
    for (const decyzja of ['scal', 'nadpisz', 'błąd okna']) {
      const x = await zapisz({ zapis: karta([inny, dawny]), drugie: usun(dawny), decyzja, formularz: p => { p.advanced.data.measurements.splice(1, 1, ...copy(nowe)); return p; } });
      expect([decyzja, x.pytania, x.wiersze.map(String).sort(), x.zapisane.removedMeasurements.map(s => s.step)]).toEqual([decyzja, [], widok([inny, ...nowe]).map(String).sort(), [1]]);
      await sprzatnij();
    }
  });

  // W obu miejscach zamiast usuniętego wpisano nowy: dwa różne pomiary, bez wspólnego wiersza.
  it.each([['masa', { weight: 44 }], ['wzrost', { height: 150 }], ['miesiąc', { ageMonths: 149 }]])('nowy pomiar tam (inny: %s) i inny nowy tutaj, z innego dnia: zostają oba', async (_, pola) => {
    const dawny = wiersz({ dateISO: DZIEN }), tam = wiersz({ dateISO: DZIEN, uid: 'm-fikcyjny-tam', ...pola }), tu = wiersz({ weight: 46, dateISO: '2025-12-28', uid: 'm-fikcyjny-tu' });
    const x = await zapisz({ zapis: karta([inny, dawny]), formularz: p => { p.advanced.data.measurements.splice(1, 1, copy(tu)); return p; },
      drugie: async (v, id) => { await usun(dawny)(v, id); await chwila(); await wersja(rows => { rows.push(copy(tam)); })(v, id); } });
    expect([rodzaje(x.pytania), x.wiersze.map(String).sort()]).toEqual([['dodany'], widok([inny, tam, tu]).map(String).sort()]);
  });

  it.each([['masa', { weight: 44 }], ['wzrost', { height: 150 }], ['miesiąc', { ageMonths: 149 }]])(
    'nowy pomiar tam (inny: %s), a tutaj poprawiony dzień usuniętego: nowy zostaje cały', async (_, pola) => {
      const dawny = wiersz({ dateISO: DZIEN }), tam = wiersz({ dateISO: DZIEN, uid: 'm-fikcyjny-tam', ...pola });
      const x = await zapisz({ zapis: karta([inny, dawny]), drugie: async (v, id) => { await usun(dawny)(v, id); await chwila(); await wersja(rows => { rows.push(copy(tam)); })(v, id); },
        formularz: p => { Object.assign(p.advanced.data.measurements[1], { dateISO: '2025-12-28', uid: 'm-earlier-nadany' }); return p; } });
      expect([rodzaje(x.pytania), x.wiersze]).toEqual([['dodany', 'usuniety'], widok([inny, tam])]);
    });

  it('usunięty tam, a tutaj poprawiony tylko dzień: okno pyta, a odpowiedź działa', async () => {
    const dawny = wiersz({ dateISO: DZIEN }), tutaj = { ...dawny, dateISO: '2025-12-28', uid: 'm-earlier-nadany' };
    const dane = { zapis: karta([inny, dawny]), drugie: usun(dawny), formularz: p => { Object.assign(p.advanced.data.measurements[1], tutaj); return p; } };
    for (const [decyzja, zostaje, krok] of [['scal', [inny], 1], ['nadpisz', [inny, tutaj], 0]]) {
      const x = await zapisz({ ...dane, decyzja });
      expect([decyzja, rodzaje(x.pytania), x.wiersze, x.zapisane.removedMeasurements.map(s => s.step % 2)]).toEqual([decyzja, ['usuniety'], widok(zostaje), [krok]]);
      await sprzatnij();
    }
  });

  it.each([['bez dnia', {}], ['z dniem', { dateISO: DZIEN }]])('dwa takie same dawne pomiary usunięte tam, jeden ma tu nadany identyfikator (%s): przyjęcie usuwa oba', async (_, pola) => {
    const dawny = wiersz(pola);
    const x = await zapisz({ zapis: karta([inny, dawny, copy(dawny)]), drugie: wersja(rows => { rows.splice(1, 2); }),
      formularz: p => { Object.assign(p.advanced.data.measurements[2], { uid: 'm-earlier-nadany', boneAgeYears: 11 }); return p; } });
    expect([rodzaje(x.pytania), x.wiersze, x.zapisane.removedMeasurements.map(s => s.step % 2)]).toEqual([['usuniety', 'usuniety'], widok([inny]), [1]]);
  });

  it('„Anuluj zapis”, a potem przyjęte usunięcie z tym samym ładunkiem: ślad działa', async () => {
    const dawny = wiersz({ uid: UID, dateISO: DZIEN }), { v, win } = await urzadzenie({ krypto: false });
    win.VildaGrowthMode = mode('pro');
    const { patientId } = await v.savePatient(karta([inny, dawny]), { dedup: false }), baza = (await v.getLatestSnapshot(patientId)).payload;
    const zrodloZ = await otworzZrodlo(v, patientId);
    await usun(dawny)(v, patientId); await chwila();
    const f = Object.assign(copy(baza), { visit: wizyta('2026-12-20') }), opcje = { patientId, baselinePayload: baza, ...zrodloZ(f) };
    v.setSaveConflictResolver(async () => 'anuluj');
    await expect(v.savePatient(f, opcje)).rejects.toMatchObject({ vildaSaveAborted: true });
    v.setSaveConflictResolver(async () => 'scal');
    await v.savePatient(f, opcje);
    expect((await v.getLatestSnapshot(patientId)).payload.removedMeasurements.map(s => s.step)).toEqual([1]);
  });

  it('usunięty gdzie indziej, a poprawiony tutaj: pytanie pokazuje obie wersje', async () => {
    const row = wiersz({ uid: UID, dateISO: DZIEN });
    const { pytania, wiersze } = await zapisz({ zapis: karta([inny, row]), drugie: usun(row), decyzja: 'nadpisz',
      formularz: dane => { dane.advanced.data.measurements[1].weight = 45; return dane; } });
    expect(widok([pytania[0][0].pomiar, pytania[0][0].wZapisie])).toEqual(widok([row, { ...row, weight: 45 }]));
    expect(wiersze).toEqual(widok([inny, { ...row, weight: 45 }]));
  });

  // Sejf przyjmuje dane z bazy także wtedy, gdy nie mógł zapytać. Usunięcia bez odpowiedzi lekarza nie przyjmuje.
  it.each(['bez okna', 'błąd okna'])('%s: pomiar zostaje w zapisie', async decyzja => {
    const row = wiersz({ uid: UID, dateISO: DZIEN });
    expect((await zapisz({ zapis: karta([inny, row]), drugie: usun(row), decyzja })).wiersze).toEqual(widok([inny, row]));
  });

  it('po przyjęciu następny zapis nie pyta, a pomiar nie wraca', async () => {
    const row = wiersz({ uid: UID, dateISO: DZIEN }), { v, patientId, pytania, zapisane } = await zapisz({ zapis: karta([inny, row]), drugie: usun(row) });
    const dalej = copy(zapisane);
    dalej.user.weight = 49;
    await chwila();
    await v.savePatient(dalej, { patientId, baselinePayload: zapisane });
    expect(pytania).toHaveLength(1);
    expect(widok((await v.getLatestSnapshot(patientId)).payload.advanced.data.measurements)).toEqual(widok([inny]));
  });
});

describe('P-SLAD-USUNIECIA • który pomiar usunięto', () => {
  const row = wiersz({ uid: UID, dateISO: DZIEN });

  it('kopia, która w bazie została, zostaje też po przyjęciu', async () => {
    const { pytania, wiersze, spozycie, zapisane } = await zapisz({ zapis: karta([inny, row]), drugie: wersja(rows => { rows.splice(1, 1); }) });
    expect([rodzaje(pytania), wiersze]).toEqual([['usuniety'], widok([inny])]);
    expect([spozycie, zapisane.intake.estKcalPerDay]).toEqual([widok([inny, row]), 2100]);
  });

  it('dwa takie same dawne pomiary usunięte tam, a jeden z nich także tutaj: jedna pozycja na jeden wiersz formularza', async () => {
    const para = [wiersz(), wiersz()];
    const { pytania, wiersze } = await zapisz({ zapis: karta([inny, ...para], [inny]), drugie: wersja(rows => { rows.splice(1, 2); }),
      formularz: dane => { dane.advanced.data.measurements.splice(2, 1); return dane; } });
    expect([rodzaje(pytania), wiersze]).toEqual([['usuniety'], widok([inny])]);
  });

  // Bez identyfikatorów dwa pomiary z jednego miesiąca mają jeden klucz: okno mówi wtedy o poprawce, jak przed tą regułą (granica).
  it.each([['z identyfikatorami', ['m-a', 'm-b']]])(
    'dwa pomiary z jednego miesiąca %s: usunięty jeden z nich', async (_, [a, b]) => {
      const pierwszy = wiersz({ uid: a, height: 151, weight: 39 }), drugi = wiersz({ uid: b });
      for (const [i, usuwany, zostaje] of [[1, pierwszy, drugi], [2, drugi, pierwszy]]) {
        const { pytania, wiersze } = await zapisz({ zapis: karta([inny, pierwszy, drugi], [inny]), drugie: wersja(rows => { rows.splice(i, 1); }) });
        expect(pytania.flat().map(item => [item.rodzaj, ...widok([item.pomiar])])).toEqual([['usuniety', ...widok([usuwany])]]);
        expect(wiersze).toEqual(widok([inny, zostaje]));
      }
    });

  it.each([
    ['identyfikator nadany tutaj', { uid: 'm-earlier-tutaj', weight: 45 }],
    ['masa zmieniona tutaj', { weight: 45 }],
  ])('dawny pomiar poprawiony tutaj także w kluczu: %s', async (_, tutaj) => {
    const wczytany = wiersz({ dateISO: DZIEN }), dane = { zapis: karta([inny, wczytany], [inny]), drugie: wersja(rows => { rows.splice(1, 1); }),
      formularz: item => { Object.assign(item.advanced.data.measurements[1], tutaj); return item; } };
    const { pytania, wiersze } = await zapisz(dane), wlasny = { ...wczytany, ...tutaj };
    expect(pytania.flat().map(item => [item.rodzaj, ...widok([item.pomiar, item.wZapisie])])).toEqual([['usuniety', ...widok([wczytany, wlasny])]]);
    expect(wiersze).toEqual(widok([inny]));
    expect((await zapisz({ ...dane, decyzja: 'nadpisz' })).wiersze).toEqual(widok([inny, wlasny]));
  });

  // Usunięty tam i zastąpiony tutaj innym: nowy pomiar nie może zniknąć.
  it('inny pomiar wpisany tutaj w jego miejsce zostaje bez pytania', async () => {
    for (const pola of [{ uid: UID }, {}]) {
      const wczytany = wiersz(pola), nowy = wiersz({ height: 161, weight: 52 });
      const { pytania, wiersze } = await zapisz({ zapis: karta([inny, wczytany], [inny]), drugie: wersja(rows => { rows.splice(1, 1); }),
        formularz: item => { item.advanced.data.measurements.splice(1, 1, nowy); return item; } });
      expect([pytania, wiersze]).toEqual([[], widok([inny, nowy])]);
    }
  });

  it('jeden pomiar usunięty tam, a drugi tam poprawiony: jedno okno z dwiema pozycjami', async () => {
    const drugi = wiersz({ uid: 'm-drugi', ageMonths: 144, height: 151, weight: 39 });
    const dane = { zapis: karta([inny, drugi, row]), drugie: wersja((rows, payload) => { for (const lista of [rows, payload.intake.history]) { lista[1].weight = 40; lista.splice(2, 1); } }) };
    const { pytania, wiersze, spozycie } = await zapisz(dane);
    expect(pytania.map(items => items.map(item => item.rodzaj))).toEqual([['zmieniony', 'usuniety']]);
    expect(wiersze).toEqual(widok([inny, { ...drugi, weight: 40 }]));
    expect(spozycie).not.toContainEqual(widok([row])[0]);
    expect((await zapisz({ ...dane, decyzja: 'nadpisz' })).wiersze).toEqual(widok([inny, drugi, row]));
    // Bez odpowiedzi poprawka wchodzi jak dotąd, a usunięcie nie.
    expect((await zapisz({ ...dane, decyzja: 'bez okna' })).wiersze).toEqual(widok([inny, { ...drugi, weight: 40 }, row]));
  });

  // Ten sam pomiar przywrócono gdzie indziej po przyjęciu usunięcia: to nowa zmiana, więc okno pyta od nowa.
  it('przyjęte usunięcie nie jest pomiarem przyjętym z bazy', async () => {
    const { v, patientId, wynik, pytania } = await zapisz({ zapis: karta([inny, row]), drugie: usun(row) });
    const wczytane = (await v.getLatestSnapshot(patientId)).payload;
    await wersja(rows => { rows.push(row); })(v, patientId);
    await chwila();
    await v.savePatient(copy(wczytane), { patientId, baselinePayload: wczytane, przyjeteZBazy: { patientId, wiersze: wynik.przyjeteZBazy } });
    expect(rodzaje(pytania)).toEqual(['usuniety', 'dodany']);
  });

  // Wyniki z „Jednostek lab.” zapisują wizytę, której formularza nie ma na ekranie: nie ma gdzie zapytać.
  it('zapis bez formularza na ekranie niczego nie zapisuje', async () => {
    const { pytania, wynik, wiersze } = await zapisz({ zapis: karta([inny, row]), drugie: usun(row), bezOkna: true });
    expect([pytania, wynik.code, wiersze]).toEqual([[], 'MEASUREMENTS_CHANGED_ELSEWHERE', widok([inny])]);
  });
});

describe('P-SLAD-USUNIECIA • bez fałszywych pytań', () => {
  const row = wiersz({ uid: UID, dateISO: DZIEN });
  it.each([
    ['nikt niczego nie zmienił', undefined, copy],
    ['w drugim oknie zmieniono inne dane', wersja((_rows, payload) => { payload.lab = { TSH: [1, 2] }; }), copy],
    ['pomiar usunięto w obu oknach', usun(row), dane => { dane.advanced.data.measurements.splice(1, 1); return dane; }],
    ['pomiar dopisany tylko w formularzu', undefined, dane => { dane.advanced.data.measurements.push(wiersz({ uid: 'm-nowy', ageMonths: 155 })); return dane; }],
    ['pomiar stał się punktem leczenia GH', wersja(rows => { rows[1] = { ...rows[1], uid: undefined, ghSync: true, ghId: 'gh-fikcyjny' }; }), copy],
  ])('%s', async (_, drugie, formularz) => {
    const { pytania } = await zapisz({ zapis: karta([inny, row]), drugie, formularz });
    expect(rodzaje(pytania)).toEqual([]);
  });

  it('poprawiony dawny pomiar bez identyfikatora nie jest usunięty', async () => {
    const dawny = wiersz(), popraw = (v, id) => v.updateMeasurementRow(id, { key: klucz(dawny), dateISO: null }, { ageMonths: 149, height: 155, weight: 43, dateISO: '2025-11-20' });
    expect(rodzaje((await zapisz({ zapis: karta([inny, dawny]), drugie: popraw })).pytania)).toEqual(['zmieniony']);
  });

  // „Nowa wizyta” ma pomiar poprzedniej wizyty w historii, a rekord ma go w danych tamtej wizyty. Po usunięciu bieżącego
  // pomiaru w Karcie jego miejsce zajmuje najnowszy pomiar historii: ten nie jest usunięty.
  it('pomiar ostatniej wizyty: bez zmian nie pyta, a usunięty w Karcie daje jedno pytanie tylko o niego', async () => {
    const zPomiarem = dane => {
      dane.advanced.data.measurements.push({ uid: 'm-visit-' + dane.visit.visitId, ageMonths: 159, ageYears: 13.25, height: 160, weight: 48, dateISO: '2026-09-20' });
      return dane;
    };
    const dane = { zapis: karta([inny, row]), formularz: zPomiarem, baza: item => zPomiarem(copy(item)) };
    expect((await zapisz({ ...dane, drugie: wersja((_rows, payload) => { payload.lab = { TSH: [1, 2] }; }) })).pytania).toEqual([]);
    const { pytania, wiersze } = await zapisz({ ...dane, drugie: async (v, id) => {
      const { visit } = (await v.getLatestSnapshot(id)).payload;
      await usun({ ageMonths: 159, height: 160, weight: 48, uid: 'm-visit-' + visit.visitId, dateISO: '2026-09-20' }, true)(v, id);
    } });
    expect(pytania.flat().map(item => [item.rodzaj, ...widok([item.pomiar])[0]])).toEqual([['usuniety', 159, 160, 48, '2026-09-20']]);
    expect(wiersze).toEqual(widok([inny, row]));
  });

  // Starsza wersja aplikacji gubiła u dorosłych całą tabelę pomiarów z dzieciństwa. „Przyjmij dane z bazy” usunęłoby wtedy wszystkie.
  it('najnowszy zapis bez całej tabeli pomiarów niczego nie dowodzi', async () => {
    const zapis = karta([inny, wiersz({ uid: UID, dateISO: DZIEN })]);
    Object.assign(zapis.user, { age: 18, ageMonths: 6, dobISO: '2008-03-17' });
    const { pytania, wiersze } = await zapisz({ zapis, drugie: async (v, id) => {
      const payload = { ...copy((await v.getLatestSnapshot(id)).payload), advanced: null, visit: wizyta('2026-10-01') };
      await v.savePatient(payload, { patientId: id, skipAdvancedAntiClobber: true });
    } });
    expect(pytania).toEqual([]);
    expect(wiersze).toEqual(widok([inny, wiersz({ uid: UID, dateISO: DZIEN })]));
  });

  // Wcześniejsza wizyta zmieniona później jest najnowszym zapisem, ale nie ma późniejszych pomiarów.
  it('najnowszy zapis to wcześniejsza wizyta: jej brak pomiaru niczego nie dowodzi', async () => {
    const { pytania } = await zapisz({ zapis: karta([inny, row]), drugie: async (v, id) => {
      const wczesniejsza = karta([inny], [inny], '2025-10-01');
      await v.savePatient(wczesniejsza, { patientId: id });
    } });
    expect(rodzaje(pytania)).toEqual([]);
  });
});

// Decyzja właściciela 2026-12-28: na koncie Free nie ma tej ochrony. Pomiar usunięty w drugim oknie wraca bez pytania, jak przed tą regułą.
describe('P-SLAD-USUNIECIA • Free bez zmian', () => {
  const row = wiersz({ uid: UID, dateISO: DZIEN }), bez = (i, ile = 1) => wersja(rows => { rows.splice(i, ile); });
  const masa = (i, weight) => dane => { dane.advanced.data.measurements[i].weight = weight; return dane; };
  it.each([
    ['usunięty w Karcie', { zapis: karta([inny, row]), drugie: usun(row) }],
    ['dawny, usunięty w Karcie', { zapis: karta([inny, wiersz()]), drugie: usun(wiersz()) }],
    ['usunięty tam, a poprawiony tutaj', { zapis: karta([inny, row]), drugie: usun(row), formularz: masa(1, 45) }],
    ['jedyny pomiar w tabeli', { zapis: karta([row]), drugie: usun(row) }],
    ['oba pomiary z jednego miesiąca', { zapis: karta([inny, wiersz(), wiersz({ height: 151, weight: 39 })], [inny]), drugie: bez(1, 2) }],
  ])('%s: pomiar zostaje bez pytania', async (_, dane) => {
    expect(await freeJakNaAudyt(zapisz, dane)).toEqual([]);
    const { wiersze } = await zapisz({ ...dane, plan: 'free' });
    expect(wiersze).toHaveLength(dane.zapis.advanced.data.measurements.length);
  });
  it('jeden z dwóch pomiarów z jednego miesiąca: te same pytania i zapis co dotąd', async () => {
    for (const i of [1, 2]) expect(await freeJakNaAudyt(zapisz, { zapis: karta([inny, wiersz({ height: 151, weight: 39 }), wiersz()], [inny]), drugie: bez(i) })).not.toContain('usuniety');
  });
});

describe('P-SLAD-USUNIECIA • treść okna', () => {
  const src = zrodlo('vilda_auth_ui.js');
  const linie = Function(['conflictDay', 'conflictMonths', 'conflictMeasurement', 'conflictList', 'conflictDetails', 'conflictLines', 'Gh4', 'Gh1', 'Le', 'GhBa', 'GhL']
    .map(name => wytnijFunkcje(src, name)).join('\n') + '\nvar wiekLataMianownik=n=>n===1?"rok":n%10>1&&n%10<5&&(n%100<12||n%100>14)?"lata":"lat";return conflictLines')();
  it('nazywa skutek obu przycisków', () => {
    const row = wiersz({ dateISO: DZIEN });
    expect(linie([{ gdzie: 'advanced', rodzaj: 'usuniety', pomiar: row, wZapisie: row }])).toEqual([[
      'usunięty gdzie indziej: wiek 12 lat 6 mies., wzrost 155 cm, masa 43 kg, dzień pomiaru 17.12.2025 (wzrastanie, tryb zaawansowany)',
      'Po „Przyjmij dane z bazy” ten pomiar zniknie.', 'Po „Zapisz to, co w formularzu” ten pomiar zostanie.'].join('\n')]);
  });

  it('pokazuje też wartości zmienione w formularzu', () => {
    expect(linie([{ gdzie: 'advanced', rodzaj: 'usuniety', pomiar: wiersz(), wZapisie: wiersz({ weight: 45 }) }])[0]).toContain(
      'masa 43 kg (wzrastanie, tryb zaawansowany) — w formularzu: wiek 12 lat 6 mies., wzrost 155 cm, masa 45 kg\nPo „Przyjmij');
  });
});
