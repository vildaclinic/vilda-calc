import { describe, expect, it } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

// P-ZGODNA-KOPIA. Zgłoszenie właściciela z 24.12.2026: „w tych pomiarach nie ma żadnej różnicy, to przecież wiadomo,
// że to ten sam pomiar, po co o to pytać lekarza”. Prawdziwe VildaGrowthHistory i silnik tempa. Dane wyłącznie fikcyjne.
const mode = { pro: () => true, free: () => false, pending: () => false };
const win = loadBrowserScript('vilda_vault.js', { VildaGrowthMode: mode, crypto: globalThis.crypto });
loadBrowserScript('vilda_tempo_wzrastania.js', win);
const { VildaGrowthHistory: historia, VildaTempoWzrastania: silnik } = win;

// Układ jak w zgłoszeniu, liczby zmyślone: sześć pomiarów bez daty i bez identyfikatora, wiek kostny tylko w PRO.
const SERIA = [[80, 114, 20, 5], [104, 125, 25, 7], [126, 134, 31, 9], [150, 148, 40, 11.5], [172, 160, 48, 13.5], [198, 167, 56, 15.5]];
const pro = () => SERIA.map(([ageMonths, height, weight, boneAgeYears]) => ({ ageMonths, height, weight, boneAgeYears }));
const dawne = () => pro().map(({ boneAgeYears, ...row }) => row);
const karta = (advanced, basic, extra = {}) => ({
  name: 'Fikcyjny Tadeusz',
  user: { firstName: 'Tadeusz', lastName: 'Fikcyjny', sex: 'M', age: 17, ageMonths: 6, height: 169, weight: 58 },
  visit: { version: 1, visitId: 'wizyta-fikcyjna', clinicalDateISO: '2026-12-17', origin: 'explicit' },
  advanced: { data: { measurements: advanced } },
  growthBasic: { data: { measurements: basic } },
  ...extra,
});
const wiersze = payload => payload.advanced.data.measurements;
const pytania = (advanced, basic, extra) => historia.review(karta(advanced, basic, extra)).map(item => item.source?.ageMonths ?? null);
const bezUid = rows => rows.map(({ uid, ...row }) => row);
const DNI = SERIA.map((_, k) => `20${16 + 2 * k}-06-17`);
const zmien = (rows, index, change) => rows.map((row, k) => k === index ? { ...row, ...change } : row);

describe('P-ZGODNA-KOPIA: ten sam pomiar w obu tabelach', () => {
  it('zgłoszony pacjent: zero pytań, sześć pomiarów z wiekiem kostnym, dane źródłowe bez zmian', () => {
    const dane = karta(pro(), dawne()), przed = JSON.stringify(dane);
    expect(historia.review(dane)).toEqual([]);
    expect(historia.pending(dane)).toBe(false);
    const widok = historia.clinical(dane);
    expect(widok).not.toHaveProperty('growthHistoryReviewRequired');
    expect(widok).not.toHaveProperty('growthBasic');
    expect(bezUid(wiersze(widok))).toEqual(pro());
    expect(JSON.stringify(dane)).toBe(przed);
    // Oryginał nadal ma dane dawnego kalkulatora, więc pierwsza korekta odłoży go do archiwum.
    expect(historia.hasLegacy(dane)).toBe(true);
  });

  it('tempo wzrastania liczy się od razu i jest takie samo jak po odpowiedzi „To jeden pomiar”', () => {
    const tempo = payload => {
      const punkty = historia.tempoMeasurements(payload);
      expect(punkty.map(p => [p.ageMonths, p.height, p.weight, p.boneAgeYears])).toEqual(SERIA);
      return silnik.policz(punkty, { ageMonths: 210, height: 169, weight: 58, uid: 'biezacy' }, 'M');
    };
    const bezPytania = tempo(historia.clinical(karta(pro(), dawne())));
    // Rok przed wizytą: 198 mies., 167 cm → 2 cm/rok.
    expect(bezPytania.cmPerYear).toBe(2);
    // Sprzeczne identyfikatory wymuszają pytania o te same liczby.
    const sporne = karta(pro().map((r, k) => ({ ...r, uid: 'm-pro-' + k })), dawne().map((r, k) => ({ ...r, uid: 'm-dawny-' + k })));
    expect(historia.tempoMeasurements(historia.clinical(sporne))).toEqual([]);
    const items = historia.review(sporne);
    expect(items).toHaveLength(6);
    const po = tempo(historia.resolve(sporne, items.map(item => ({ action: 'one', target: item.candidates[0].index }))));
    expect(po.cmPerYear).toBe(bezPytania.cmPerYear);
  });

  it('kolejność wierszy i zapis wieku tylko w latach nie mają znaczenia', () => {
    expect(pytania(pro().reverse(), dawne())).toEqual([]);
    expect(pytania(pro(), dawne().map(({ ageMonths, ...row }) => ({ ...row, ageYears: ageMonths / 12 })))).toEqual([]);
  });

  it('identyfikator lub dzień zapisany przy parze nie przeszkadza, gdy jest zgodny', () => {
    expect(pytania(pro().map((r, k) => ({ ...r, uid: 'm-' + k })), dawne())).toEqual([]);
    expect(pytania(pro(), dawne().map((r, k) => ({ ...r, uid: 'm-' + k })))).toEqual([]);
    expect(pytania(zmien(pro(), 2, { dateISO: '2020-06-17' }), zmien(dawne(), 2, { dateISO: '2020-06-17' }))).toEqual([]);
  });

  it.each([
    ['inna masa', d => zmien(d, 2, { weight: 31.1 })],
    ['inny wzrost', d => zmien(d, 2, { height: 134.1 })],
    ['brak masy w dawnym zapisie', d => zmien(d, 2, { weight: null })],
    ['inny wiek kostny', d => zmien(d, 2, { boneAgeYears: 8.5 })],
    ['dzień badania tylko w dawnym zapisie', d => zmien(d, 2, { dateISO: '2020-06-17' })],
    ['wpis z leczenia GH', d => zmien(d, 2, { ghId: 'gh-1', ghSync: true })],
    ['inna wizyta źródłowa', d => zmien(d, 2, { visitId: 'inna-wizyta' })],
  ])('%s: pyta tylko o ten jeden pomiar', (_, change) => {
    expect(pytania(pro(), change(dawne()))).toEqual([126]);
  });

  it('wiek kostny albo dzień badania tylko w dawnym zapisie i dwa różne dni nadal wymagają odpowiedzi', () => {
    const { boneAgeYears, ...bez } = pro()[2];
    expect(pytania(pro().with(2, bez), zmien(dawne(), 2, { boneAgeYears }))).toEqual([126]);
    expect(pytania(pro(), dawne().map((r, k) => ({ ...r, dateISO: DNI[k] })))).toHaveLength(6);
    expect(pytania(zmien(pro(), 2, { dateISO: '2020-06-17' }), zmien(dawne(), 2, { dateISO: '2020-06-18' }))).toEqual([126]);
    expect(pytania(zmien(pro(), 2, { dateISO: '2020-02-31' }), dawne())).toEqual([126]);
  });

  // Decyzja właściciela z 24.12.2026: „Łącz także pary z datą badania tylko w PRO”.
  it('dzień badania tylko w PRO: zero pytań, dzień i wiek kostny zostają, tempo jak po „Zachowaj tę wersję PRO”', () => {
    const zDniem = pro().map((r, k) => ({ ...r, dateISO: DNI[k] }));
    for (const brak of [{}, { dateISO: null }, { dateISO: '' }]) expect(pytania(zDniem, dawne().map(r => ({ ...r, ...brak })))).toEqual([]);
    const widok = historia.clinical(karta(zDniem, dawne()));
    expect(bezUid(wiersze(widok))).toEqual(zDniem);
    const biezacy = { ageMonths: 210, height: 169, weight: 58, uid: 'biezacy', dateISO: '2027-06-17' };
    const tempo = payload => silnik.policz(historia.tempoMeasurements(payload), biezacy, 'M');
    const sporne = karta(zDniem.map((r, k) => ({ ...r, uid: 'm-pro-' + k })), dawne().map((r, k) => ({ ...r, uid: 'm-dawny-' + k })));
    const items = historia.review(sporne);
    expect(items).toHaveLength(6);
    const po = tempo(historia.resolve(sporne, items.map(item => ({ action: 'keep', target: item.candidates[0].index }))));
    expect(po.cmPerYear).toBeGreaterThan(0);
    expect(tempo(widok).cmPerYear).toBe(po.cmPerYear);
  });

  it('wspólny identyfikator i dzień tylko w PRO: ta sama para także przy drugim wpisie w miesiącu', () => {
    const zDniem = zmien(pro(), 2, { uid: 'm-a', dateISO: '2020-06-17' }), dawny = zmien(dawne(), 2, { uid: 'm-a' });
    expect(pytania(zDniem, dawny)).toEqual([]);
    expect(pytania([...zDniem, { ...pro()[2], uid: 'm-b', height: 135 }], dawny)).toEqual([]);
    expect(pytania(zmien(zDniem, 2, { weight: 31.1 }), dawny)).toEqual([126]);
    expect(pytania(zmien(zDniem, 2, { deletedAtISO: '2026-12-17' }), dawny)).toEqual([126]);
    expect(pytania(zDniem, [...dawny, { ...dawny[2] }])).toEqual([126, 126]);
    expect(pytania([...zDniem, { ...zDniem[2] }], dawny)).toEqual([126]);
  });

  it('wiersze dostają identyfikator jak po odpowiedzi, ten sam przy każdym odczycie i na każdym urządzeniu', () => {
    const wizyta = patientId => ({ visit: { version: 1, visitId: 'wizyta-fikcyjna', patientId, clinicalDateISO: '2026-12-17', origin: 'explicit' } });
    const dane = [...pro(), { ageMonths: 90, height: 119, weight: 22 }, { ageMonths: 90, height: 119, weight: 22 }, { ...pro()[0], ageMonths: 60, ghId: 'gh-1' }];
    const odczyt = (rows, id = 'osoba-1') => wiersze(historia.clinical(karta(rows, dawne(), wizyta(id)))).map(r => r.uid);
    const uid = odczyt(dane);
    // Także wiersze tylko z PRO, w tym dwa takie same. Wiersz z leczenia GH ma własny identyfikator.
    expect(uid.slice(0, 8).every(x => /^m-para-[a-f0-9]{16}$/.test(x))).toBe(true);
    expect(new Set(uid.slice(0, 8)).size).toBe(8);
    expect(uid[8]).toBeUndefined();
    expect(odczyt(structuredClone(dane))).toEqual(uid);
    expect(odczyt(dane, 'osoba-2').some(x => uid.includes(x) && x)).toBe(false);
    // Własny identyfikator zostaje, a nadany nigdy go nie powtarza.
    const zajety = odczyt([{ ...pro()[0], ageMonths: 61, uid: uid[0] }, ...pro()]);
    expect(zajety[0]).toBe(uid[0]);
    expect(new Set(zajety).size).toBe(7);
    // Gdy coś jeszcze czeka na odpowiedź, identyfikatory nada dopiero ona.
    const czeka = historia.clinical(karta(pro(), zmien(dawne(), 2, { weight: 31.1 })));
    expect(czeka.growthHistoryReviewRequired).toBe(true);
    expect(wiersze(czeka)).toEqual(pro());
  });

  it('para z leczenia GH bez numeru punktu i nieczytelny wiek kostny w PRO nadal wymagają odpowiedzi', () => {
    const gh = { ghSync: true };
    expect(historia.review(karta(zmien(pro(), 2, gh), zmien(dawne(), 2, gh)))).toMatchObject([{ protected: true, candidates: [] }]);
    for (const boneAgeYears of ['9', -9]) expect(pytania(zmien(pro(), 2, { boneAgeYears }), dawne())).toEqual([126]);
  });

  it('drugi wpis w tym samym miesiącu, także niepełny lub z leczenia, pozostawia pytanie', () => {
    const drugi = pro()[2];
    for (const row of [{ ...drugi }, { ...drugi, height: 135 }, { ageMonths: 126 }, { ageMonths: 126, height: -1 }, { ...drugi, ghSync: true, ghId: 'gh-1' }]) {
      expect(pytania([...pro(), row], dawne()), JSON.stringify(row)).toEqual([126]);
    }
    expect(pytania(pro(), [...dawne(), { ...dawne()[2] }])).toEqual([126, 126]);
    expect(pytania(pro(), [...dawne(), { ageMonths: 126, height: 135, weight: 31 }])).toEqual([126, 126]);
  });

  it('usunięty wiersz PRO albo wiersz innej osoby nie zastępuje dawnego pomiaru', () => {
    const wizyta = { visit: { version: 1, visitId: 'wizyta-fikcyjna', patientId: 'osoba-1', clinicalDateISO: '2026-12-17', origin: 'explicit' } };
    for (const change of [{ deletedAtISO: '2026-12-17' }, { invalidatedAtISO: '2026-12-17' }, { voidedAtISO: '2026-12-17' }, { patientId: 'osoba-2' }]) {
      expect(pytania(zmien(pro(), 2, change), dawne(), wizyta), JSON.stringify(change)).toEqual([126]);
    }
    expect(pytania(zmien(pro(), 2, { patientId: 'osoba-1' }), dawne(), wizyta)).toEqual([]);
  });

  it('sprzeczny lub powtórzony identyfikator nadal wymaga odpowiedzi', () => {
    expect(pytania(zmien(pro(), 2, { uid: 'm-a' }), zmien(dawne(), 2, { uid: 'm-b' }))).toEqual([126]);
    // Identyfikator wiersza PRO ma w dawnym zapisie inny pomiar, a dawny identyfikator się powtarza.
    expect(pytania(zmien(pro(), 2, { uid: 'm-a' }), zmien(dawne(), 1, { uid: 'm-a' }))).toEqual([104, 126]);
    expect(pytania(pro(), zmien(zmien(dawne(), 1, { uid: 'm-a' }), 2, { uid: 'm-a' }))).toEqual([104, 126]);
    expect(pytania(zmien(zmien(pro(), 1, { uid: 'm-a' }), 2, { uid: 'm-a' }), dawne())).toEqual([104, 126]);
  });

  it('pomiar tylko w dawnym zapisie i wpis nieczytelny nie znikają po cichu', () => {
    expect(pytania(pro().slice(1), dawne())).toEqual([80]);
    expect(pytania([], dawne())).toHaveLength(6);
    expect(pytania(pro(), [...dawne(), { ageMonths: 90, height: 'sto', weight: 30 }])).toEqual([null]);
    expect(historia.review(karta(pro(), 'uszkodzone'))).toMatchObject([{ protected: true }]);
  });
});
