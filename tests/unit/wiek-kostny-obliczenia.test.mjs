// P-WIEK-KOSTNY-ODCZYT w karcie „Zaawansowane obliczenia wzrostowe”: prognozy, wejścia silników, odcisk obliczenia, przeliczenie po
// zmianie punktu leczenia GH i zdanie w PDF. Pacjenci fikcyjni, wiek wizyty 11 lat 6 mies., jeśli test nie mówi inaczej.
import { describe, expect, it } from 'vitest';
import { badanie, formularz, kontekst, kopia, punkt, wiersz } from '../support/formularz-wzrastania.mjs';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

const tejWizyty = (id, boneAge) => punkt(id, 138, boneAge, { height: 138, weight: 29.5 });
const otwarty = (ctx, pomiary = [], opcje = {}) => formularz({ silniki: true, ...opcje }).wczytaj(ctx, pomiary, { restore: true });
const prognozaBP = h => h.licz().bayleyPinneau?.predictedAdultHeightCm ?? null;
const zmianaPunktow = (h, source = 'gh') => {
  h.doc.dispatchEvent({ type: 'vilda:therapy-points-changed', detail: { source } });
  return Promise.resolve();
};

describe('prognoza korzysta z najnowszego badania o znanym czasie', () => {
  it('badanie z wiersza historii albo punktu leczenia GH', () => {
    expect(prognozaBP(otwarty(kontekst(), [wiersz(118, 8.5)].map(({ boneAgeYears, ...bez }) => bez)))).toBeNull();
    expect(prognozaBP(otwarty(kontekst(), [wiersz(130, 10)]))).toBe(158.5);
    expect(prognozaBP(otwarty(kontekst(), [], { punkty: [punkt('g', 130, 10)] }))).toBe(158.5);
    expect(prognozaBP(otwarty(kontekst(null, badanie(9, 126)), []))).toBe(164.6);
    expect(prognozaBP(otwarty(kontekst(null, badanie(9, 126)), [wiersz(130, 10)]))).toBe(158.5);
  });

  it('tryb Free: norma tempa jak dotąd bierze najpóźniejszą wartość z wierszy historii', () => {
    const norma = opcje => {
      const h = otwarty(kontekst(), [wiersz(120, 8), wiersz(126, 9)], opcje), { analyze } = h.win.VildaTrajectoryAnalysis;
      let wynik;
      h.win.VildaTrajectoryAnalysis.analyze = dane => { wynik = dane.context.boneAge; return analyze(dane); };
      h.licz();
      return wynik;
    };
    for (const opcje of [{ free: true }, { bezReguly: true }, {}]) expect(norma(opcje)).toEqual({ baMonths: 108, atAgeMonths: 126 });
  });

  it('wartość bez daty nie wchodzi do prognozy i nie zasłania badania o znanym czasie', () => {
    const bezDaty = badanie(12, 133, 'legacy');
    expect(prognozaBP(otwarty(kontekst(null, bezDaty), []))).toBeNull();
    expect(prognozaBP(otwarty(kontekst(null, bezDaty), [wiersz(126, 8)]))).toBe(172.2);
  });

  it('niepewne badanie: brak prognozy i brak normy tempa według wieku kostnego', () => {
    const h = otwarty(kontekst(null, badanie(12, 133, 'legacy')), [wiersz(126, 9), wiersz(130, 9), wiersz(130, 10, { uid: 'm-inny', height: 132.7 })]);
    const normy = [], { analyze } = h.win.VildaTrajectoryAnalysis;
    h.win.VildaTrajectoryAnalysis.analyze = dane => { normy.push(dane.context.boneAge); return analyze(dane); };
    const dane = h.licz();
    expect(normy).toEqual([null]);
    expect(dane.boneAgeMonths).toBeNull();
    expect(dane.bayleyPinneau?.available).not.toBe(true);
  });
});

describe('wejścia silników: wiek z dnia badania', () => {
  const wejscia = (h) => {
    const w = {};
    const podsluch = (obiekt, nazwa, klucz) => {
      const oryginal = obiekt[nazwa];
      obiekt[nazwa] = dane => { w[klucz] = dane; return oryginal.call(obiekt, dane); };
    };
    h.win.selectTW2HeightIncrement ||= () => null;
    h.win.advGrowthCalculateReinehrCdgpPrediction ||= () => null;
    podsluch(h.win, 'selectTW2HeightIncrement', 'tw2');
    podsluch(h.win.VildaPubertyProfile, 'ocenProfil', 'profil');
    podsluch(h.win, 'advGrowthBuildKowdProfileModel', 'kowd');
    podsluch(h.win, 'advGrowthCalculateReinehrCdgpPrediction', 'reinehr');
    h.licz();
    return w;
  };

  it('badanie sprzed wizyty, tej wizyty, bez daty i tryb bez reguły', () => {
    const chlopiec = { pola: { sex: 'M' } };
    let w = wejscia(otwarty(kontekst(null, badanie(9, 126)), [], chlopiec));
    expect(w.tw2).toMatchObject({ currentBoneAgeYears: 9, currentBoneAgeAtMonths: 126, currentAgeMonths: 138 });
    expect(w.profil).toMatchObject({ wiekKostnyLat: 9, wiekKostnyMies: 126 });
    expect(w.kowd.boneAgeDelayYears).toBeCloseTo(1.5, 10);
    expect(w.reinehr.boneAgeDelayYears).toBeCloseTo(1.5, 10);

    w = wejscia(otwarty(kontekst(badanie(9, 138)), [], chlopiec));
    expect(w.tw2).toMatchObject({ currentBoneAgeYears: 9, currentBoneAgeAtMonths: 138 });
    expect(w.kowd.boneAgeDelayYears).toBeCloseTo(2.5, 10);

    w = wejscia(otwarty(kontekst(null, badanie(9, 126, 'legacy')), [], chlopiec));
    expect(w.profil).toMatchObject({ wiekKostnyLat: 9, wiekKostnyMies: null });
    expect([w.tw2.currentBoneAgeYears, w.kowd.boneAgeYears, w.reinehr.boneAgeYears]).toEqual([null, null, null]);

    // Badanie starsze niż 12 miesięcy: profil pokwitania, który ma własne okno między badaniami, nadal je widzi.
    w = wejscia(otwarty(kontekst(null, badanie(9, 125)), [], chlopiec));
    expect(w.profil).toMatchObject({ wiekKostnyLat: 9, wiekKostnyMies: 125 });
    expect([w.tw2.currentBoneAgeYears, w.kowd.boneAgeYears, w.reinehr.boneAgeYears]).toEqual([null, null, null]);

    w = wejscia(otwarty(kontekst(null, badanie(9, 126)), [], { ...chlopiec, bezReguly: true }));
    expect(w.tw2.currentBoneAgeAtMonths).toBeUndefined();
    expect(w.profil.wiekKostnyMies).toBeUndefined();
    expect(w.reinehr.boneAgeDelayYears).toBeCloseTo(2.5, 10);
  });

  it('wiek kostny przy menarche: tylko badanie wykonane najwyżej rok od menarche i nie starsze niż 12 miesięcy', () => {
    const menarche = ctx => {
      const h = otwarty(ctx, [wiersz(138, null, { height: 146, weight: 38 })], { pola: { age: 12, ageMonths: 6, height: 150, weight: 42 } });
      h.win.VildaPubertalStatus = { dane: () => ({ wiekMenarcheLat: 12 }) };
      const dane = h.licz();
      return [dane.menarche?.predictedAdultHeightCm, dane.puberty?.boneAgeAtMenarcheSource ?? null];
    };
    const bezBadania = menarche(kontekst());
    expect(menarche(kontekst(null, badanie(8, 96)))).toEqual(bezBadania);
    expect(menarche(kontekst(null, badanie(12, 144, 'legacy')))).toEqual(bezBadania);
    expect(menarche(kontekst(null, badanie(12, 138)))[1]).toBe('current');
    expect(menarche(kontekst(null, badanie(12, 137)))).toEqual(bezBadania);
    expect(menarche(kontekst(badanie(12, 150)))[1]).toBe('current');
  });
});

describe('wartość bez czasu oznaczenia przepisana do wierszy historii', () => {
  // Dziewczynka 12 lat 6 mies., 150 cm, po menarche. Badanie tej wizyty: 13,5 roku. Dawna wartość 12 lat stoi w dwóch wierszach.
  const wyniki = (last, wartosc, opcje) => {
    const wiersze = [wiersz(126, wartosc, { height: 139 }), wiersz(138, wartosc, { height: 144.5 })];
    const h = otwarty(kontekst(badanie(13.5, 150), last), wiersze, { pola: { age: 12, ageMonths: 6, height: 150, weight: 42 }, ...opcje });
    h.win.VildaPubertalStatus = { dane: () => ({ wiekMenarcheLat: 12 }) };
    ['vilda_prediction_drift.js', 'vilda_patient_narrative_ui.js'].forEach(plik => loadBrowserScript(plik, h.win));
    const dane = h.licz();
    const dryf = h.win.VildaPatientNarrativeUI.buildInput(dane, { sex: 'F', metrics: [{ metric: 'height', last: { ageMonths: 150, value: 150 } }] }).predictionDrift;
    return { tw2: dane.tw2.predictedAdultHeightCm, przyrost: dane.tw2.boneAgeIncrementYearsPerYear, tempo: dane.pubertyProfile.tempo,
      dBAdCA: dane.pubertyProfile.wskazniki.dBAdCA, dryf: dryf && dryf.points.map(p => p.ageMonths), zapis: dane.measurements.map(m => m.boneAgeYears ?? null) };
  };
  const bezCzasu = badanie(12, 138, 'legacy');

  it('TW2, profil pokwitania i przebieg prognozy nie biorą jej za badanie', () => {
    const przepisane = wyniki(bezCzasu, 12);
    expect(przepisane).toEqual({ tw2: 154.8, przyrost: null, tempo: 'wolne', dBAdCA: null, dryf: null, zapis: [12, 12] });
    expect({ ...przepisane, zapis: null }).toEqual({ ...wyniki(bezCzasu, null), zapis: null });
  });

  it('te same liczby jako badania z historii i tryb Free: wynik bez zmian', () => {
    const datowane = { tw2: 153.9, przyrost: 1.5, tempo: 'szybkie', dBAdCA: 1.5, dryf: [126, 138, 150], zapis: [12, 12] };
    expect(wyniki(null, 12)).toEqual(datowane);
    expect(wyniki(bezCzasu, 12, { free: true })).toEqual(datowane);
  });
});

describe('opóźnienie w profilu KOWD-like i w modelu Reinehra', () => {
  // Chłopiec 13 lat 6 mies., 145 cm.
  const wyniki = (ctx, opcje) => {
    const h = otwarty(ctx, [], { pola: { sex: 'M', age: 13, ageMonths: 6, height: 145, weight: 36 }, ...opcje });
    loadBrowserScript('reinehr_cdgp_data.js', h.win);
    globalThis.reinehrCdgpData = h.win.reinehrCdgpData;
    try {
      const dane = h.licz(), profil = dane.predictionProfile;
      return { stan: profil.statusKey, opoznienie: profil.boneAgeDelayYears, zdanie: profil.evidenceItems.find(z => z.startsWith('Wiek kostny')) ?? null,
        reinehr: dane.reinehr.available ? [dane.reinehr.predictedAdultHeightCm, dane.reinehr.boneAgeDelayYears] : null, pokazany: !!dane.reinehr.displayBlock,
        pdf: h.win.VildaAdvancedGrowth.advGrowthBuildClinicalContextLines(dane, null, null).find(z => z.startsWith('Wiek kostny')) ?? null };
    } finally { delete globalThis.reinehrCdgpData; }
  };

  it('badanie o znanym czasie: oba liczą opóźnienie w dniu badania, tak jak PDF', () => {
    expect(wyniki(kontekst(null, badanie(12.5, 150)))).toEqual({ stan: 'standard', opoznienie: 0, zdanie: 'Wiek kostny opóźniony o 0,00 roku/lata.',
      reinehr: null, pokazany: false, pdf: 'Wiek kostny: 12 lat 6 mies., oznaczony w wieku 12 lat 6 mies. (12 mies. temu) — wówczas zgodny z metrykalnym' });
    expect(wyniki(kontekst(null, badanie(12, 150)))).toMatchObject({ stan: 'standard', opoznienie: 0.5, reinehr: null, pokazany: false });
    expect(wyniki(kontekst(null, badanie(10.5, 150)))).toMatchObject({ stan: 'possible', opoznienie: 2, reinehr: [178.8, 2],
      pdf: 'Wiek kostny: 10 lat 6 mies., oznaczony w wieku 12 lat 6 mies. (12 mies. temu) — wówczas opóźniony o 24 mies.' });
    expect(wyniki(kontekst(badanie(11, 162)))).toMatchObject({ stan: 'possible', opoznienie: 2.5, zdanie: 'Wiek kostny opóźniony o 2,50 roku/lata.', reinehr: [175.5, 2.5] });
  });

  it('badanie starsze niż 12 miesięcy i wartość bez daty nie wchodzą do żadnego z nich, a PDF to mówi', () => {
    const bez = { stan: 'standard', opoznienie: null, zdanie: null, reinehr: null, pokazany: false };
    expect(wyniki(kontekst(null, badanie(10.5, 149)))).toEqual({ ...bez,
      pdf: 'Wiek kostny: 10 lat 6 mies., oznaczony w wieku 12 lat 5 mies. (13 mies. temu) — wówczas opóźniony o 23 mies. Nie wchodzi do prognozy wzrostu (starszy niż 12 mies.).' });
    expect(wyniki(kontekst(null, badanie(11, 150, 'legacy')))).toEqual({ ...bez,
      pdf: 'Wiek kostny: 11 lat 0 mies. (czas oznaczenia nieznany). Nie wchodzi do prognozy wzrostu.' });
    expect(wyniki(kontekst())).toMatchObject({ stan: 'standard', opoznienie: null, zdanie: null, reinehr: null });
  });

  it('tryb Free i wywołanie bez pola opóźnienia: wiek wizyty minus wiek kostny, zdanie bez dopisku', () => {
    for (const ctx of [kontekst(null, badanie(11, 150)), kontekst(badanie(11, 162))]) {
      expect(wyniki(ctx, { free: true })).toMatchObject({ stan: 'possible', opoznienie: 2.5, zdanie: 'Wiek kostny opóźniony o 2,50 roku/lata.', reinehr: [175.5, 2.5] });
    }
    const win = loadBrowserScript('advanced_growth_kowd.js', { reinehrCdgpData: loadBrowserScript('reinehr_cdgp_data.js', {}).reinehrCdgpData });
    globalThis.reinehrCdgpData = win.reinehrCdgpData;
    try {
      const dane = { sex: 'M', chronologicalAgeYears: 13.5, chronologicalAgeMonths: 162, boneAgeYears: 11, currentHeightCm: 145 };
      const profil = win.advGrowthBuildKowdProfileModel(dane);
      expect([profil.boneAgeDelayYears, profil.evidenceItems[0]]).toEqual([2.5, 'Wiek kostny opóźniony o 2,50 roku/lata.']);
      expect(win.advGrowthCalculateReinehrCdgpPrediction({ ...dane, profileModel: profil })).toMatchObject({ boneAgeDelayYears: 2.5, predictedAdultHeightCm: 175.5 });
    } finally { delete globalThis.reinehrCdgpData; }
  });
});

describe('odcisk obliczenia i przeliczenie', () => {
  it('zmieniony, usunięty albo unieważniony punkt leczenia GH tej wizyty unieważnia obliczenie', () => {
    const h = otwarty(kontekst(), [wiersz(126)], { punkty: [tejWizyty('g', 9.5)] });
    h.licz();
    expect(h.aktualne()).toBe(true);
    h.win.ghTherapyPoints[0].boneAge = 11;
    expect(h.aktualne()).toBe(false);
    h.win.ghTherapyPoints[0].boneAge = 9.5;
    expect(h.aktualne()).toBe(true);
    h.win.ghTherapyPoints[0].invalidatedAtISO = '2026-01-01';
    expect(h.aktualne()).toBe(false);
    h.win.ghTherapyPoints = [];
    expect(h.aktualne()).toBe(false);
  });

  it('po odtworzeniu z JSON niezmienione obliczenie jest aktualne, a wykonane przed tą regułą nie', () => {
    const h = otwarty(kontekst(null, badanie(9, 123)), [wiersz(126)]);
    h.win.advancedGrowthData = kopia(h.licz());
    expect(h.aktualne()).toBe(true);
    const pola = h.win.advancedGrowthData.calculationFingerprint.split('~');
    expect(pola.slice(0, 5)).toEqual(['F', '11', '6', '138', '29.5']);
    expect(JSON.parse(pola.pop())).toEqual(['wiek-kostny-odczyt-2', [9, 123, 'wczesniejsza-wizyta'], false, null]);
    h.win.advancedGrowthData.calculationFingerprint = pola.join('~');
    expect(h.aktualne()).toBe(false);
  });

  it('w trybie Free odcisk zostaje bez zmian', () => {
    const h = otwarty(kontekst(null, badanie(9, 123)), [wiersz(126)], { free: true });
    expect(h.licz().calculationFingerprint).not.toContain('wiek-kostny-odczyt');
    expect(h.aktualne()).toBe(true);
  });

  it('zmiana punktu leczenia GH przelicza kartę od razu, zdarzenie bez zmiany nie', async () => {
    const h = otwarty(kontekst(), [wiersz(126)], { punkty: [tejWizyty('g', 9.5)] });
    let przeliczenia = 0;
    h.win.calculateGrowthAdvanced = () => { przeliczenia += 1; h.licz(); };
    await zmianaPunktow(h);
    expect(przeliczenia).toBe(0);
    h.licz();
    await zmianaPunktow(h);
    expect(przeliczenia).toBe(0);
    h.win.ghTherapyPoints = [tejWizyty('g', 11)];
    await zmianaPunktow(h, 'obesity');
    expect(przeliczenia).toBe(0);
    await zmianaPunktow(h);
    expect(przeliczenia).toBe(1);
    expect(h.win.advancedGrowthData.boneAgeMonths).toBe(132);
    expect(h.aktualne()).toBe(true);
    h.win.ghTherapyPoints = [];
    h.win.__vildaPersistRestoring = true;
    await zmianaPunktow(h);
    expect(przeliczenia).toBe(1);
  });

  it('usunięcie wiersza w tabeli wzrastania i w tabeli spożycia zabiera „ostatni znany” wiek kostny tego wiersza', () => {
    for (const funkcja of ['handleAdvancedIntakeAdvancedMeasurementRowRemove', 'handleAdvancedIntakeHistoryRowRemove']) {
      const h = otwarty(kontekst(null, badanie(9, 126)), [wiersz(120, 8), wiersz(126, 9)]);
      h.licz();
      const zrodlo = h.wiersze[1], lustro = { dataset: {}, remove() {}, getAttribute: () => null, querySelector: () => null };
      zrodlo.remove = () => { h.wiersze = h.wiersze.filter(w => w !== zrodlo); };
      let przyPrzeliczeniu;
      h.win.VildaAdvancedGrowth[funkcja](funkcja.includes('History') ? lustro : zrodlo, {
        document: h.doc, findAdvancedRowBySyncId: () => zrodlo, findIntakeHistoryRowBySyncId: () => lustro,
        calculateGrowthAdvanced: () => { przyPrzeliczeniu = h.kosc.effective(); }
      });
      expect(h.wiersze).toHaveLength(1);
      expect(h.kosc.capture().last).toBeNull();
      expect(h.kosc.effective()).toMatchObject({ years: 8, atAgeMonths: 120 });
      if (przyPrzeliczeniu !== undefined) expect(przyPrzeliczeniu).toMatchObject({ years: 8 });
    }
  });

  it('wiek poprawiony w tabeli spożycia przechodzi na „ostatni znany” wiek kostny sparowanego wiersza przed przeliczeniem', () => {
    const h = otwarty(kontekst(null, badanie(9, 126)), [wiersz(126, 9)]);
    h.licz();
    const pola = { '.intake-ageY': '10', '.intake-ageM': '3', '.intake-ht': '131.5', '.intake-wt': '26.5' };
    const spozycie = { dataset: {}, getAttribute: () => null, setAttribute() {}, removeAttribute() {}, querySelector: s => pola[s] == null ? null : { value: pola[s] } };
    let przyPrzeliczeniu = null;
    h.win.VildaAdvancedGrowth.syncAdvancedIntakeHistoryRowToAdvancedRow(spozycie, { document: h.doc, targetRow: h.wiersze[0], skipPairing: true,
      onAfterSync: () => { przyPrzeliczeniu = h.kosc.capture().last; } });
    expect(przyPrzeliczeniu).toEqual(badanie(9, 123));
  });
});

describe('zdanie o wieku kostnym w PDF', () => {
  const zdania = h => { h.licz(); return h.win.VildaAdvancedGrowth.advGrowthBuildClinicalContextLines(h.win.advancedGrowthData, null, null).filter(z => z.startsWith('Wiek kostny')); };

  it('badanie sprzed wizyty opisuje w wieku, w którym je wykonano', () => {
    expect(zdania(otwarty(kontekst(null, badanie(9, 123))))).toEqual(['Wiek kostny: 9 lat 0 mies., oznaczony w wieku 10 lat 3 mies. (15 mies. temu) — wówczas opóźniony o 15 mies. Nie wchodzi do prognozy wzrostu (starszy niż 12 mies.).']);
    expect(zdania(otwarty(kontekst(null, badanie(12, 126))))).toEqual(['Wiek kostny: 12 lat 0 mies., oznaczony w wieku 10 lat 6 mies. (12 mies. temu) — wówczas przyspieszony o 18 mies.']);
    expect(zdania(otwarty(kontekst(), [wiersz(130, 10.5)]))).toEqual(['Wiek kostny: 10 lat 6 mies., oznaczony w wieku 10 lat 10 mies. (8 mies. temu) — wówczas zgodny z metrykalnym']);
  });

  it('badanie tej wizyty: dotychczasowe zdanie; bez daty: bez opóźnienia; niepewne: bez zdania', () => {
    const tejWizytyZdanie = ['Wiek kostny: 9 lat 0 mies. wobec metrykalnego 11 lat 6 mies. — opóźniony o 30 mies.'];
    expect(zdania(otwarty(kontekst(badanie(9, 138))))).toEqual(tejWizytyZdanie);
    expect(zdania(otwarty(kontekst(), [], { punkty: [tejWizyty('g', 9)] }))).toEqual(tejWizytyZdanie);
    expect(zdania(otwarty(kontekst(null, badanie(12, 133, 'legacy'))))).toEqual(['Wiek kostny: 12 lat 0 mies. (czas oznaczenia nieznany). Nie wchodzi do prognozy wzrostu.']);
    expect(zdania(otwarty(kontekst(null, badanie(12, 133, 'legacy')), [wiersz(130, 9), wiersz(130, 10, { uid: 'm-inny' })]))).toEqual([]);
  });

  it('tryb Free: dotychczasowe zdanie', () => {
    expect(zdania(otwarty(kontekst(null, badanie(9, 123)), [], { free: true }))).toEqual(['Wiek kostny: 9 lat 0 mies. wobec metrykalnego 11 lat 6 mies. — opóźniony o 30 mies.']);
  });
});
