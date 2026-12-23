import { describe, expect, it } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

// P-GH-PUNKT-WIEK-KOSTNY-WIZYTY (G10). Punkt GH dodany z bieżącej wizyty nie zatrzymuje wieku kostnego, który lekarz
// wpisał w tej wizycie PO dodaniu punktu. „Nowy pomiar” (`_ensureCurrentMeasurementInHistory`) nie dopisuje pomiaru,
// z którego powstał punkt (P-GH-NOWY-POMIAR), ale tylko wtedy, gdy nic nie ginie.
// Prawdziwe vilda_bone_age.js i vilda_data_import_export.js na atrapie okna. Dane wyłącznie FIKCYJNE.
const clone = value => JSON.parse(JSON.stringify(value));
const WIZYTA = '11111111-1111-4111-8111-111111111111';
const studium = (years, atAgeMonths, extra = {}) => ({ years, atAgeMonths, dateISO: null, source: 'measured', ...extra });
const kontekst = (current, last = null) => ({ version: 1, current, last });

function okno({ pro = true } = {}) {
  const doc = {
    readyState: 'complete', addEventListener() {}, removeEventListener() {}, dispatchEvent: () => true,
    getElementById: () => null, querySelector: () => null, querySelectorAll: () => [],
  };
  const magazyn = () => ({ getItem: () => null, setItem() {}, removeItem() {} });
  const win = {
    document: doc, addEventListener() {}, removeEventListener() {}, dispatchEvent: () => true, setTimeout, clearTimeout,
    localStorage: magazyn(), sessionStorage: magazyn(), location: { pathname: '/index.html' }, crypto: globalThis.crypto,
    VildaGrowthMode: { pro: () => pro, free: () => !pro, pending: () => false },
  };
  win.window = win; win.self = win; win.globalThis = win;
  loadBrowserScript('vilda_bone_age.js', win);
  loadBrowserScript('vilda_vault.js', win); // VildaGrowthHistory: kiedy wiersz i punkt GH to jeden pomiar
  loadBrowserScript('vilda_data_import_export.js', win);
  return win.VildaDataImportExport;
}
// Chłopiec 10 l. 3 mies. (123 mies.), 141 cm, 32 kg.
function wizyta(boneAgeContext, punkty, zmiany = {}) {
  return {
    name: 'Fikcyjny Test G10', visit: { version: 1, visitId: WIZYTA },
    user: { sex: 'M', age: 10, ageMonths: 3, height: 141, weight: 32, measuredAtISO: '2026-03-05' },
    advanced: { boneAgeYears: boneAgeContext?.current?.years ?? null, boneAgeContext,
      data: { boneAgeContext: clone(boneAgeContext ?? null), measurements: [] } },
    ghTherapyPoints: punkty, ...zmiany,
  };
}
const punkt = (zmiany = {}) => ({ id: 'gh-1', type: 'continue', ageYears: 10, ageMonths: 3, height: 141, weight: 32,
  boneAge: null, measurementUid: 'm-visit-' + WIZYTA, dateISO: '2026-03-05', ...zmiany });
const wiersze = payload => payload.advanced.data.measurements.map(r => [r.ageMonths, r.boneAgeYears ?? null, r.uid ?? null]);

describe('P-GH-NOWY-POMIAR — wiek kostny wizyty wpisany po dodaniu punktu GH z tej wizyty', () => {
  it('punkt bez wieku kostnego: pomiar z wiekiem kostnym wizyty trafia do historii', () => {
    const api = okno(), p = wizyta(kontekst(studium(9, 123)), [punkt()]);
    const przed = clone(p.ghTherapyPoints);
    api._ensureCurrentMeasurementInHistory(p);
    expect(wiersze(p)).toEqual([[123, 9, 'm-visit-' + WIZYTA]]);
    expect(p.ghTherapyPoints).toEqual(przed);
  });

  it('wiek kostny zmieniony po dodaniu punktu: wiersz ma wartość wizyty, punkt swoją', () => {
    const api = okno(), p = wizyta(kontekst(studium(9.5, 123)), [punkt({ boneAge: 9 })]);
    api._ensureCurrentMeasurementInHistory(p);
    expect(wiersze(p)).toEqual([[123, 9.5, 'm-visit-' + WIZYTA]]);
    expect(p.ghTherapyPoints[0].boneAge).toBe(9);
  });

  it('dawny punkt bez identyfikatora i dnia: także zostaje wiersz z wiekiem kostnym wizyty', () => {
    const api = okno(), p = wizyta(kontekst(studium(9, 123)), [punkt({ measurementUid: undefined, dateISO: undefined })]);
    api._ensureCurrentMeasurementInHistory(p);
    expect(wiersze(p)).toEqual([[123, 9, 'm-visit-' + WIZYTA]]);
  });

  it('wiersz niesie dzień wizyty, wymiary i komentarz przy pomiarze', () => {
    const api = okno(), p = wizyta(kontekst(studium(9, 123)), [punkt()]);
    Object.assign(p.advanced.data, { currentArrowEnabled: true, currentArrowComment: 'Fikcyjny komentarz' });
    api._ensureCurrentMeasurementInHistory(p);
    expect(p.advanced.data.measurements).toHaveLength(1);
    expect(p.advanced.data.measurements[0]).toMatchObject({ dateISO: '2026-03-05', height: 141, weight: 32, arrowEnabled: true, arrowComment: 'Fikcyjny komentarz' });
  });

  it('ponowna archiwizacja tej samej wizyty (ten sam zapis i jego kopia) nie dodaje wiersza', () => {
    const api = okno(), p = wizyta(kontekst(studium(9, 123)), [punkt()]);
    api._ensureCurrentMeasurementInHistory(p);
    api._ensureCurrentMeasurementInHistory(p);
    const kopia = clone(p);
    api._ensureCurrentMeasurementInHistory(kopia);
    expect(wiersze(kopia)).toEqual([[123, 9, 'm-visit-' + WIZYTA]]);
  });

  // P-GH-NOWY-POMIAR bez zmian: nic nie ginie, więc pomiar pokazuje sam punkt.
  it.each([
    ['ten sam wiek kostny w punkcie', kontekst(studium(9.5, 123)), punkt({ boneAge: 9.5 })],
    ['ten sam wiek kostny zapisany w punkcie jako tekst', kontekst(studium(9.5, 123)), punkt({ boneAge: '9,5' })],
    ['wizyta bez wieku kostnego, znane wcześniejsze badanie', kontekst(null, studium(8.5, 117)), punkt()],
    ['wiek kostny wizyty wyczyszczony po dodaniu punktu', kontekst(null), punkt({ boneAge: 9 })],
    ['badanie z innego miesiąca wieku', kontekst(studium(8.5, 117)), punkt()],
    // Zasada 4 (22.12.2026): dawna wartość bez czasu badania nie należy do żadnego pomiaru, więc nie tworzy wiersza.
    ['dawna wartość bez czasu badania w kontekście', kontekst(studium(9, 123, { source: 'legacy' })), punkt()],
  ])('%s: bez dodatkowego wiersza', (_, kontekstWizyty, p1) => {
    const api = okno(), p = wizyta(kontekstWizyty, [p1]), przed = clone(p.ghTherapyPoints);
    api._ensureCurrentMeasurementInHistory(p);
    expect(wiersze(p)).toEqual([]);
    expect(p.ghTherapyPoints).toEqual(przed);
  });

  it('dawny zapis bez kontekstu badania: bez dodatkowego wiersza', () => {
    const api = okno(), p = wizyta(null, [punkt()]);
    p.advanced.boneAgeYears = 9;
    api._ensureCurrentMeasurementInHistory(p);
    expect(wiersze(p)).toEqual([]);
  });

  it('dwa dawne punkty tego miesiąca: wystarczy jeden z wiekiem kostnym wizyty; gdy żaden go nie ma, zostaje wiersz', () => {
    const api = okno(), a = punkt({ id: 'a', measurementUid: undefined, dateISO: undefined }), b = { ...a, id: 'b' };
    const jeden = wizyta(kontekst(studium(9, 123)), [a, { ...b, boneAge: 9 }]);
    api._ensureCurrentMeasurementInHistory(jeden);
    expect(wiersze(jeden)).toEqual([]);
    const zaden = wizyta(kontekst(studium(9, 123)), [a, b]);
    api._ensureCurrentMeasurementInHistory(zaden);
    expect(wiersze(zaden)).toEqual([[123, 9, 'm-visit-' + WIZYTA]]);
  });

  // Wiersz powstaje tylko wtedy, gdy czytniki nadal liczą jeden pomiar (P-TEMPO-GH-KOPIA). Drugi równy pomiar
  // miesiąca bez różnych dni odebrałby dziecku tempo na następnej wizycie.
  describe('drugi równy pomiar tego miesiąca', () => {
    const dawny = zmiany => punkt({ measurementUid: undefined, dateISO: undefined, ...zmiany });
    const rowny = zmiany => ({ ageYears: 10.25, ageMonths: 123, height: 141, weight: 32, ...zmiany });
    const INNA = 'm-visit-33333333-3333-4333-8333-333333333333';
    // Rok później: 11 l. 3 mies., 148,2 cm. Wcześniej 9 l. 9 mies., 137,5 cm.
    const rokPozniej = (p, dzis = { ageMonths: 135, height: 148.2, dateISO: '2027-03-05' }) => {
      const win = {};
      loadBrowserScript('vilda_vault.js', Object.assign(win, { crypto: globalThis.crypto, VildaGrowthMode: { pro: () => true, free: () => false, pending: () => false } }));
      loadBrowserScript('vilda_tempo_wzrastania.js', win);
      const pomiary = win.VildaGrowthHistory.tempoMeasurements({ advanced: p.advanced, ghTherapyPoints: p.ghTherapyPoints });
      const wynik = win.VildaTempoWzrastania.policz(pomiary, { ...dzis, uid: 'm-dzis' }, 'M', {});
      return { ile: pomiary.filter(m => m.ageMonths === 123).length, tempo: wynik?.cmPerYear ?? null };
    };
    it.each([
      ['dawny punkt i równy wiersz bez identyfikatora: wiersz dostaje wiek kostny wizyty', [dawny()], rowny(), [[123, 9, null]]],
      ['dawny punkt i równy wiersz z tym samym wiekiem kostnym: bez zmian', [dawny()], rowny({ boneAgeYears: 9 }), [[123, 9, null]]],
      ['dawny punkt i równy wiersz z innym wiekiem kostnym: zostaje wartość wiersza', [dawny()], rowny({ boneAgeYears: 8.5 }), [[123, 8.5, null]]],
      ['dawny punkt i równy wiersz innej wizyty: jak dotąd, bez nowego wiersza', [dawny()], rowny({ uid: INNA, dateISO: '2026-03-01' }), [[123, null, INNA]]],
      ['punkt z identyfikatorem równego wiersza innej wizyty, bez dni: jak dotąd', [punkt({ measurementUid: INNA, dateISO: undefined })], rowny({ uid: INNA }), [[123, null, INNA]]],
      ['punkt z obcym identyfikatorem: jak dotąd', [punkt({ measurementUid: INNA, dateISO: undefined })], null, []],
    ])('%s', (_, punkty, wiersz, oczekiwane) => {
      const api = okno(), p = wizyta(kontekst(studium(9, 123)), punkty);
      p.advanced.data.measurements = [{ ageYears: 9.75, ageMonths: 117, height: 137.5, weight: 30, dateISO: '2025-09-05' }, ...(wiersz ? [wiersz] : [])];
      const przed = rokPozniej(p);
      expect(przed.ile).toBe(1);
      expect(Math.abs(przed.tempo - 7.2)).toBeLessThan(0.1); // po dniach albo po miesiącach wieku
      api._ensureCurrentMeasurementInHistory(p);
      expect(wiersze(p).slice(1)).toEqual(oczekiwane);
      expect(rokPozniej(p)).toEqual(przed);
    });
    it('w tym miesiącu jest też inny pomiar bez dnia: wiek kostny dostaje równy wiersz, trzeci pomiar nie powstaje', () => {
      const api = okno(), p = wizyta(kontekst(studium(9, 123)), [dawny()]);
      p.advanced.data.measurements = [rowny(), rowny({ height: 140.4, weight: 31.6 })];
      expect(rokPozniej(p).ile).toBe(2);
      api._ensureCurrentMeasurementInHistory(p);
      expect(p.advanced.data.measurements.map(r => [r.height, r.boneAgeYears ?? null, r.uid ?? null])).toEqual([[141, 9, null], [140.4, null, null]]);
      expect(rokPozniej(p).ile).toBe(2);
    });
    // Wpływ kliniczny opisany w P-WIEK-KOSTNY-ZAPIS: dawny punkt nie ma dnia, a wiersz ma dzień wizyty, więc odstęp liczy się z dni.
    it('jedyny wcześniejszy pomiar sprzed 6 miesięcy wieku, ale 176 dni: z dniem wizyty tempa jeszcze nie ma, od pół roku jest', () => {
      const p = wizyta(kontekst(studium(9, 123)), [dawny()]), dni176 = { ageMonths: 129, height: 144, dateISO: '2026-08-28' };
      expect(rokPozniej(p, dni176).tempo).toBeCloseTo(6, 6);
      okno()._ensureCurrentMeasurementInHistory(p);
      expect(rokPozniej(p, dni176)).toEqual({ ile: 1, tempo: null });
      expect(rokPozniej(p, { ...dni176, dateISO: '2026-09-05' }).tempo).toBeCloseTo(6, 0);
      const bezPunktu = wizyta(kontekst(studium(9, 123)), []);
      okno()._ensureCurrentMeasurementInHistory(bezPunktu);
      expect(rokPozniej(bezPunktu, dni176).tempo, 'tak samo jak u pacjenta bez leczenia GH').toBeNull();
    });
    it('dwie wizyty z różnych dni: obie w historii, tempo zostaje', () => {
      const api = okno(), p = wizyta(kontekst(studium(9, 123)), [punkt({ measurementUid: INNA, dateISO: '2026-03-01' })]);
      p.advanced.data.measurements = [rowny({ uid: INNA, dateISO: '2026-03-01' })];
      api._ensureCurrentMeasurementInHistory(p);
      expect(wiersze(p)).toEqual([[123, null, INNA], [123, 9, 'm-visit-' + WIZYTA]]);
      expect(rokPozniej(p).ile).toBe(2);
      expect(rokPozniej(p).tempo).toBeCloseTo(7.2, 1);
    });
  });

  it('kalkulator podstawowy (Free): historia growthBasic z wiekiem kostnym jak dotąd, karta zaawansowana bez zmian', () => {
    for (const p1 of [punkt(), punkt({ boneAge: 9 })]) {
      const api = okno({ pro: false }), p = wizyta(kontekst(studium(9, 123)), [p1]);
      api._ensureCurrentMeasurementInHistory(p);
      expect(p.growthBasic.data.measurements.map(r => [r.ageMonths, r.boneAgeYears])).toEqual([[123, 9]]);
      expect(p.advanced.data.measurements).toEqual([]);
    }
  });

  it('kontrola: ta sama wizyta bez punktu GH zachowuje wiek kostny', () => {
    const api = okno(), p = wizyta(kontekst(studium(9, 123)), []);
    api._ensureCurrentMeasurementInHistory(p);
    expect(wiersze(p)).toEqual([[123, 9, 'm-visit-' + WIZYTA]]);
  });
});
