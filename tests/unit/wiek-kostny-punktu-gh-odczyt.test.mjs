import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';
import { funkcjaZ } from '../support/silnik-bmi.mjs';

// P-TEMPO-GH-KOPIA, etap 1 wieku kostnego (decyzja właściciela 22.12.2026). Wiek kostny punktu GH, który
// reprezentuje wiersz historii, widzą obliczenia i wykres, a nie widzi go zapis. Wartość liczy się od nowa przy
// każdym zebraniu pomiarów, więc poprawiony wiersz nie trzyma wieku kostnego punktu, który już do niego nie pasuje.
// Test woła prawdziwe collectAdvancedMeasurements i _syncAdvancedGrowthMeasurementsFromDom (app.js) oraz moduły
// vilda_bone_age.js i vilda_advanced_growth.js. Dane wyłącznie fikcyjne.
const app = readFileSync(new URL('../../app.js', import.meta.url), 'utf8');
const siatka = readFileSync(new URL('../../inline_index_04.js', import.meta.url), 'utf8');
const POLA = ['.adv-age-years', '.adv-age-months', '.adv-height', '.adv-weight', '.adv-bone-age', '.adv-arrow-enable', '.adv-arrow-comment'];
const LATA = 0, MIESIACE = 1, WZROST = 2, WAGA = 3, KOSTNY = 4;
function wiersz(wartosci, attrs = {}) {
  const pola = Object.fromEntries(POLA.map((s, i) => [s, { value: wartosci[i] ?? '', checked: false }]));
  return { getAttribute: (n) => attrs[n] ?? null, querySelector: (s) => pola[s], ustaw: (i, v) => { pola[POLA[i]].value = v; } };
}
const POMIAR = ['10', '6', '131.5', '26.5'];
const punkt = (extra = {}) => ({ id: 'fikc-2', type: 'continue', ageYears: 10, ageMonths: 6, height: 131.5, weight: 26.5, boneAge: 9.5, ...extra });
function uklad(wiersze, punkty = [punkt()]) {
  const pola = { age: { value: '11' }, ageMonths: { value: '6' }, height: { value: '138' }, weight: { value: '29.5' } };
  const document = { readyState: 'complete', addEventListener() {}, removeEventListener() {}, dispatchEvent() { return true; },
    getElementById: (id) => pola[id] ?? null, querySelector: () => null, querySelectorAll: () => wiersze };
  const win = { document, addEventListener() {}, removeEventListener() {}, setTimeout, clearTimeout, ghTherapyPoints: punkty };
  loadBrowserScript('vilda_bone_age.js', win);
  loadBrowserScript('vilda_advanced_growth.js', win);
  const zbierz = new Function('document', 'globalThis', `return ${funkcjaZ(app, 'collectAdvancedMeasurements')}`)(document, win);
  const czytaj = win.VildaBoneAge.measurementsForReading;
  return { win, zbierz, czytaj, wiersze, kostne: () => czytaj(zbierz(false)).map((m) => m.boneAgeYears) };
}

describe('wiek kostny punktu GH w wierszu historii • odczyt bez zmiany zapisu', () => {
  it('zapisywany pomiar jest identyczny z pomiarem bez punktu; obliczenia dostają 9,5 roku', () => {
    const { zbierz, czytaj } = uklad([wiersz(POMIAR)]);
    const bez = uklad([wiersz(POMIAR)], []).zbierz(false);
    const zebrane = zbierz(false);
    expect(JSON.stringify(zebrane)).toBe(JSON.stringify(bez));
    expect(Object.keys(zebrane[0])).toEqual(Object.keys(bez[0]));
    expect(zebrane[0].boneAgeYears).toBeNull();
    const odczyt = czytaj(zebrane);
    expect(odczyt[0]).toMatchObject({ ageMonths: 126, height: 131.5, weight: 26.5, boneAgeYears: 9.5 });
    // Odczyt to kopia: lista do zapisu się nie zmieniła.
    expect(zebrane[0].boneAgeYears).toBeNull();
    expect(JSON.stringify(zebrane)).toBe(JSON.stringify(bez));
  });

  it('wartość wpisana w wierszu ma pierwszeństwo, a jej wyczyszczenie przywraca wartość punktu', () => {
    const { zbierz, czytaj, wiersze, kostne } = uklad([wiersz([...POMIAR, '10']), wiersz(['11', '0', '134.8', '28'])]);
    const zebrane = zbierz(false), odczyt = czytaj(zebrane);
    expect(odczyt.map((r) => r.boneAgeYears)).toEqual([10, null]);
    // Wiersz bez wartości z punktu nie zmienia się wcale: to ten sam obiekt.
    expect(odczyt[0]).toBe(zebrane[0]);
    expect(odczyt[1]).toBe(zebrane[1]);
    wiersze[0].ustaw(KOSTNY, '');
    expect(kostne()).toEqual([9.5, null]);
  });

  it.each([
    ['wzrost', WZROST, '132.5'], ['masa', WAGA, '27.5'], ['miesiące', MIESIACE, '7'], ['lata', LATA, '9'],
  ])('poprawiony wiersz (%s) nie trzyma wieku kostnego punktu; po cofnięciu wartość wraca', (_, pole, nowa) => {
    const { wiersze, kostne } = uklad([wiersz(POMIAR)]);
    expect(kostne()).toEqual([9.5]);
    wiersze[0].ustaw(pole, nowa);
    expect(kostne()).toEqual([null]);
    wiersze[0].ustaw(pole, POMIAR[pole]);
    expect(kostne()).toEqual([9.5]);
  });

  it('nowy pusty wiersz nic nie dostaje, a drugi identyczny wiersz odbiera pewność obu', () => {
    const { wiersze, kostne } = uklad([wiersz(POMIAR), wiersz([])]);
    expect(kostne()).toEqual([9.5]);
    POMIAR.forEach((v, i) => wiersze[1].ustaw(i, v));
    expect(kostne()).toEqual([null, null]);
    wiersze[1].ustaw(WZROST, '133');
    expect(kostne()).toEqual([9.5, null]);
  });

  it('zmiana, wyczyszczenie i usunięcie punktu działają od razu', () => {
    const { win, kostne } = uklad([wiersz(POMIAR)]);
    for (const [punkty, oczekiwane] of [[[punkt({ boneAge: 10 })], 10], [[punkt({ boneAge: null })], null], [[], null],
      [[punkt({ height: 132.5 })], null], [[punkt()], 9.5], [null, null]]) {
      win.ghTherapyPoints = punkty;
      expect(kostne()).toEqual([oczekiwane]);
    }
  });

  it.each([
    ['9.5', 9.5], ['9,5', 9.5], [20, 20], [95, null], ['', null], ['?', null], [0, null], [-1, null],
  ])('wiek kostny punktu zapisany jako %j czyta się jak w polu wieku kostnego', (boneAge, oczekiwany) => {
    expect(uklad([wiersz(POMIAR)], [punkt({ boneAge })]).kostne()).toEqual([oczekiwany]);
  });

  // Punkt z identyfikatorem wiersza to ten sam pomiar także po poprawce wiersza („Dane i pomiary”). Tak czyta go Karta.
  it.each([
    ['wzrost', ['10', '6', '132.4', '26.5'], {}], ['masa', ['10', '6', '131.5', '30'], {}], ['miesiąc', ['10', '3', '131.5', '26.5'], {}],
    ['dzień', POMIAR, { 'data-measurement-date': '2025-06-22' }], ['usunięta masa', ['10', '6', '131.5', ''], {}],
  ])('punkt z identyfikatorem wiersza oddaje wiek kostny także po poprawce wiersza (%s)', (_, wartosci, attrs) => {
    const w = [wiersz(wartosci, { 'data-measurement-uid': 'm-1', ...attrs }), wiersz(['11', '0', '134.8', '28'], { 'data-measurement-uid': 'm-2' })];
    expect(uklad(w, [punkt({ measurementUid: 'm-1', dateISO: '2025-06-16' })]).kostne()).toEqual([9.5, null]);
  });

  it('wiersz bez wzrostu nie zastępuje punktu, który ma wzrost', () => {
    const M1 = { 'data-measurement-uid': 'm-1' };
    expect(uklad([wiersz(['10', '6', '', '26.5'], M1)], [punkt({ measurementUid: 'm-1' })]).kostne()).toEqual([null]);
    expect(uklad([wiersz(['10', '6', '', '26.5'], M1)], [punkt({ measurementUid: 'm-1', height: null })]).kostne()).toEqual([9.5]);
  });

  it('niepewne dopasowanie i rozbieżne punkty nie dają wartości, w każdej kolejności', () => {
    const M1 = { 'data-measurement-uid': 'm-1' };
    const zUid = (id, boneAge) => punkt({ id, measurementUid: 'm-1', boneAge });
    for (const [punkty, oczekiwane] of [
      [[punkt({ id: 'a' }), punkt({ id: 'b', boneAge: 8 })], null],
      [[zUid('a', null), punkt({ id: 'b' })], null],
      [[zUid('a', 9.5), zUid('b', 8)], null],
      [[zUid('a', 9.5), zUid('b', null)], 9.5],
      [[zUid('a', 9.5), zUid('b', '9,5')], 9.5],
    ]) for (const lista of [punkty, [...punkty].reverse()]) expect(uklad([wiersz(POMIAR, M1)], lista).kostne()).toEqual([oczekiwane]);
    // Dwa wiersze z jednym UID: jak w sejfie, żaden nie dostaje wartości punktu z tym UID, a wiersz punktu nie jest trzecim pomiarem.
    const wlasny = wiersz([...POMIAR, '9.5'], { ...M1, 'data-gh-id': 'a', 'data-gh-sync': 'true' });
    for (const wiersze of [[wiersz(POMIAR, M1), wiersz(POMIAR, M1)], [wlasny, wiersz(POMIAR, M1), wiersz(POMIAR, M1)]])
      expect(uklad(wiersze, [zUid('a', 9.5)]).kostne()).toEqual([null, null]);
  });

  it('odczyt zachowuje pola niewyliczalne wiersza z archiwum i element wiersza', () => {
    const { zbierz, czytaj } = uklad([wiersz(POMIAR)]);
    const [m] = zbierz(true);
    Object.defineProperty(m, 'ageMonths', { enumerable: false });
    const [r] = czytaj([m]);
    expect(r.ageMonths).toBe(126);
    expect(r.boneAgeYears).toBe(9.5);
    expect(r.rowEl).toBe(m.rowEl);
    expect(Object.keys(r)).not.toContain('ageMonths');
  });

  it('przepisanie wierszy do advancedGrowthData zachowuje odczyt i nie dodaje niczego do zapisu', () => {
    for (const uid of [null, 'm-1']) {
      const { win, zbierz, czytaj } = uklad([wiersz(POMIAR)]);
      win.advancedGrowthData = {};
      const lista = zbierz(false);
      if (uid) lista[0].uid = uid;
      new Function('window', 'globalThis', 'collectAdvancedMeasurements',
        `return ${funkcjaZ(app, '_syncAdvancedGrowthMeasurementsFromDom')}`)(win, win, () => lista)('test');
      const zapis = win.advancedGrowthData.measurements;
      expect(JSON.stringify(zapis)).not.toContain('9.5');
      expect(czytaj(zapis)[0].boneAgeYears).toBe(9.5);
    }
  });

  // Obok wiersza historii stoi w tabeli wiersz punktu GH. To jeden pomiar: dwa wpisy z jednego miesiąca odebrałyby
  // Analizie tempo, a wykres i ocena masy potrzebują masy przy tym wzroście, także gdy zna ją tylko punkt.
  it.each([['26.5'], ['']])('wiersz historii (masa: „%s”) i wiersz jego punktu: obliczenia dostają jeden pełny pomiar, a zapis oba wiersze bez zmian', (masa) => {
    const LUSTRO = { 'data-gh-id': 'fikc-2', 'data-gh-sync': 'true' };
    for (const [attrs, extra] of [[{ 'data-measurement-uid': 'm-1' }, {}], [{ 'data-measurement-uid': 'm-1' }, { measurementUid: 'm-1' }], [{}, {}]]) {
      const wiersze = () => [wiersz(['10', '6', '131.5', masa], attrs), wiersz([...POMIAR, '9.5'], { ...LUSTRO, ...(extra.measurementUid && attrs) }), wiersz(['11', '0', '134.8', '28'])];
      for (const kolejnosc of [(l) => l, (l) => [...l].reverse()]) {
        const { zbierz, czytaj } = uklad(kolejnosc(wiersze()), [punkt(extra)]);
        const zebrane = zbierz(false), bez = uklad(kolejnosc(wiersze()), []).zbierz(false);
        expect(JSON.stringify(zebrane)).toBe(JSON.stringify(bez));
        expect(zebrane).toHaveLength(3);
        const odczyt = czytaj(zebrane);
        expect(odczyt).toHaveLength(2);
        const pomiar = odczyt.find((r) => r.ageMonths === 126);
        expect(pomiar).toMatchObject({ height: 131.5, weight: 26.5, boneAgeYears: 9.5 });
        expect(pomiar.ghId ?? null).toBeNull();
        expect(JSON.stringify(zebrane)).toBe(JSON.stringify(bez));
      }
    }
  });

  // „Scal pacjentów” potrafi zostawić dwie wersje punktu z jednym identyfikatorem (P-GH-NAPRAWA). Wiersz wskazuje punkt
  // identyfikatorem, więc wiersz drugiej wersji uchodził za powtórkę pierwszej: jej pomiar znikał z obliczeń (3,7 zamiast 6,5 cm/rok).
  it.each([
    ['inny miesiąc', { ageYears: 9, ageMonths: 9 }, '26.5'], ['inny wzrost', { height: 130.5 }, '26.5'], ['masa tylko w punkcie', { ageYears: 9, ageMonths: 9 }, ''],
  ])('dwie wersje punktu z jednym identyfikatorem (%s): kopia należy do wiersza, a druga wersja liczy się sama', (_, zmiana, masa) => {
    const inna = punkt({ ...zmiana, boneAge: 8 }), wlasny = (p) => wiersz([p.ageYears, p.ageMonths, p.height, p.weight, p.boneAge].map(String),
      { 'data-gh-id': 'fikc-2', 'data-gh-sync': 'true', 'data-measurement-uid': p.measurementUid });
    for (const uid of [{}, { measurementUid: 'm-1' }]) for (const punkty of [[punkt(uid), inna], [inna, punkt(uid)]]) {
      const historia = wiersz(['10', '6', '131.5', masa], { 'data-measurement-uid': 'm-1' }), wiersze = [historia, wlasny(inna), ...(masa ? [] : [wlasny(punkt(uid))])];
      for (const lista of [wiersze, [...wiersze].reverse()]) {
        const { zbierz, czytaj } = uklad(lista, punkty), odczyt = czytaj(zbierz(true));
        expect(odczyt.map((r) => [r.rowEl === historia, r.ageMonths, r.height, r.weight, r.boneAgeYears]).sort((a, b) => b[0] - a[0]))
          .toEqual([[true, 126, 131.5, 26.5, 9.5], [false, inna.ageYears * 12 + inna.ageMonths, inna.height, 26.5, 8]]);
      }
    }
  });

  // W Karcie to też dwa pomiary: wiersz należy do wersji z jego identyfikatorem, a dawna wersja zostaje osobno.
  it('dwie wersje punktu o tych samych wymiarach, jedna z identyfikatorem wiersza: jej wiersz to powtórka, drugiej nie', () => {
    const wlasny = (attrs, kostny) => wiersz([...POMIAR, kostny], { 'data-gh-id': 'fikc-2', 'data-gh-sync': 'true', ...attrs });
    const M1 = { 'data-measurement-uid': 'm-1' }, punkty = [punkt({ measurementUid: 'm-1' }), punkt({ boneAge: 8 })];
    for (const lista of [punkty, [...punkty].reverse()]) {
      const { zbierz, czytaj } = uklad([wiersz(['10', '6', '131.5', ''], M1), wlasny(M1, '9.5'), wlasny({}, '8')], lista);
      expect(czytaj(zbierz(false)).map((r) => [r.weight, r.boneAgeYears])).toEqual([[26.5, 9.5], [26.5, 8]]);
    }
  });

  it('punkt bez identyfikatora: jego wiersz w DocPro nie ma znacznika, a pomiar i tak liczy się raz', () => {
    const bezId = (extra) => { const { id, ...p } = punkt(extra); return p; };
    for (const extra of [{}, { measurementUid: 'm-1' }]) {
      const wiersze = [wiersz(['10', '6', '131.5', ''], { 'data-measurement-uid': 'm-1' }), wiersz([...POMIAR, '9.5'], { 'data-gh-sync': 'true', 'data-measurement-uid': extra.measurementUid }), wiersz(['11', '0', '134.8', '28'], { 'data-gh-sync': 'true' })];
      const { zbierz, czytaj } = uklad(wiersze, [bezId(extra), bezId({ ageYears: 11, ageMonths: 0, height: 134.8, weight: 28, boneAge: null })]);
      expect(czytaj(zbierz(false)).map((r) => [r.ageMonths, r.height, r.weight, r.boneAgeYears])).toEqual([[126, 131.5, 26.5, 9.5], [132, 134.8, 28, null]]);
    }
  });

  // Dawna baza bywa zapisana z masą 0. Sejf czyta 0 jako brak masy, więc Analiza też.
  it.each([['punkt z UID wiersza', { measurementUid: 'm-1' }], ['dawny punkt', {}]])('masa 0 w wierszu to brak masy: obliczenia biorą ją z punktu (%s)', (_, extra) => {
    const { win, zbierz, czytaj, wiersze } = uklad([wiersz(['10', '6', '131.5', '0'], { 'data-measurement-uid': 'm-1' }), wiersz(['11', '0', '134.8', '28'])], [punkt(extra)]);
    const zebrane = zbierz(false);
    expect(zebrane[0].weight).toBe(0);
    expect(czytaj(zebrane)[0]).toMatchObject({ weight: 26.5, boneAgeYears: 9.5 });
    const [p] = win.ghTherapyPoints, pary = win.VildaAdvancedGrowth.ghTherapyCopies([p], wiersze);
    expect(pary.get(p)).toBe(wiersze[0]);
  });

  // Raport drukował taki miesiąc dwa razy i tracił tempo, także przy bieżącym pomiarze.
  it('raport wzrastania ma jeden pełny wiersz pomiaru, którego masę zna tylko punkt', () => {
    const { win, zbierz } = uklad([wiersz(['10', '6', '131.5', ''], { 'data-measurement-uid': 'm-1' }),
      wiersz([...POMIAR, '9.5'], { 'data-gh-id': 'fikc-2', 'data-gh-sync': 'true' }), wiersz(['11', '0', '134.8', '28'])]);
    globalThis.collectAdvancedMeasurements = zbierz;
    try {
      expect(win.VildaAdvancedGrowth.advGrowthCollectHistoricalPointsForReport().map((p) => [p.ageMonths, p.height, p.weight]))
        .toEqual([[126, 131.5, 26.5], [132, 134.8, 28]]);
    } finally { delete globalThis.collectAdvancedMeasurements; }
  });

  // Wiersz bez masy poprawiony po zapisie punktu z jego identyfikatorem. Podgląd siatki rysował ten pomiar raz, a wydruk
  // i adnotacje dwa razy, także z dawnym wzrostem albo miesiącem punktu. Strzałka włączona przy wierszu punktu zostaje.
  it.each([
    ['wzrost', ['10', '6', '132.4', ''], 126, 132.4], ['miesiąc', ['10', '5', '131.5', ''], 125, 131.5],
  ])('wydruk siatki i adnotacje: pomiar poprawiony po zapisie punktu GH ma jedną kropkę, jak w podglądzie (%s)', (_, wartosci, mies, wzrost) => {
    const M1 = { 'data-measurement-uid': 'm-1' }, GH1 = { ...M1, 'data-gh-id': 'fikc-2', 'data-gh-sync': 'true' };
    const lustro = wiersz([...POMIAR, '9.5', '', 'Zmiana dawki'], GH1);
    lustro.querySelector('.adv-arrow-enable').checked = true;
    for (const lista of [[wiersz(wartosci, M1), lustro], [lustro, wiersz(wartosci, M1)]]) {
      const { win, zbierz } = uklad(lista, [punkt({ measurementUid: 'm-1' })]);
      const adv = { measurements: zbierz(false) }, przed = JSON.stringify(adv);
      const z = (nazwa) => new Function('window', `return ${funkcjaZ(siatka, nazwa)}`)(win);
      expect(z('collectPageMeasurementsInRange')(36, 216, { adv })).toEqual({
        ptsH: [{ ageMonths: mies, height: wzrost, arrowEnabled: true, arrowComment: 'Zmiana dawki' }], ptsW: [{ ageMonths: mies, weight: 26.5 }] });
      expect(z('collectAllAgesMonths')(138, adv).ages).toEqual([138, mies]);
      loadBrowserScript('vilda_publication_creator.js', win);
      const { _collectPoints: punkty, _collectArrows: strzalki } = win.VildaPublicationCreator, geom = { minX: 36, maxX: 216 };
      expect(punkty(adv, 'height', geom).map((p) => [p.ageMonths, p.value, p.enabled, p.comment])).toEqual([[mies, wzrost, true, 'Zmiana dawki']]);
      expect(punkty(adv, 'weight', geom).map((p) => [p.ageMonths, p.value])).toEqual([[mies, 26.5]]);
      expect(strzalki(adv, 'height').map((p) => [p.ageMonths, p.value, p.comment])).toEqual([[mies, wzrost, 'Zmiana dawki']]);
      expect(JSON.stringify(adv)).toBe(przed);
    }
  });

  it('masa wpisana w wierszu ma pierwszeństwo, a różne masy dwóch punktów nie dają żadnej', () => {
    const M1 = { 'data-measurement-uid': 'm-1' }, zUid = (id, weight) => punkt({ id, measurementUid: 'm-1', weight });
    const masa = (wartosci, punkty) => { const { zbierz, czytaj } = uklad([wiersz(wartosci, M1)], punkty); return czytaj(zbierz(false))[0].weight; };
    expect(masa(['10', '6', '131.5', '30'], [zUid('a', 26.5)])).toBe(30);
    expect(masa(['10', '6', '131.5', ''], [zUid('a', 26.5), zUid('b', null)])).toBe(26.5);
    expect(masa(['10', '6', '131.5', ''], [zUid('a', 26.5), zUid('b', 27)])).toBeNull();
    expect(masa(['10', '6', '131.5', ''], [])).toBeNull();
  });

  it('kopia JSON (zapis wizyty, sesja, chmura) nie niesie wieku kostnego punktu', () => {
    const { zbierz, czytaj } = uklad([wiersz(POMIAR)]);
    const kopia = JSON.parse(JSON.stringify(zbierz(false)));
    expect(czytaj(kopia)[0].boneAgeYears).toBeNull();
  });
});
