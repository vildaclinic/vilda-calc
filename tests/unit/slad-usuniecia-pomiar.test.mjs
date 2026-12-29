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
    ['identyfikator nadany tutaj', { uid: 'm-tutaj', weight: 45 }],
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
  const linie = Function(['conflictDay', 'conflictMonths', 'conflictMeasurement', 'conflictDetails', 'conflictLines', 'Gh4', 'Gh1', 'Le', 'GhBa', 'GhL']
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
