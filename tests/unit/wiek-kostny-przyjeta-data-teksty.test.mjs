import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { atrapaDokumentu, teksty } from '../support/atrapa-dom-lekka.mjs';
import { fictionalEpicrisis } from '../support/fictional-epicrisis.mjs';
import { badanie, formularz, kontekst, kopia, punkt, wiersz } from '../support/formularz-wzrastania.mjs';
import { loadBrowserScript } from '../support/load-browser-script.mjs';
import { funkcjaZ } from '../support/silnik-bmi.mjs';

// P-WIEK-KOSTNY-ODCZYT, „Przypisz do pierwszego”: datę badania dawnej wartości aplikacja przyjmuje, a nie zna. Oznaczenie tej
// daty przetrwa poprawki w otwartym formularzu, znika po wskazaniu pomiaru przez lekarza, a każde miejsce, które podaje takie
// badanie, mówi „daty badania nie zapisano”. Wszystkie teksty powstają z prawdziwego otwartego formularza albo z zapisanej
// karty. Dziewczynka fikcyjna: 11 lat 6 mies. (138 mies.), 138 cm.
const TERAZ = 138, NOTA = 'daty badania nie zapisano';
const dawna = (lata, miesiac) => badanie(lata, miesiac, 'legacy');
const otworz = (ctx, wiersze = [], opcje = {}) => {
  const h = formularz({ silniki: true, ...opcje });
  h.win.VildaDataImportExport.currentMeasurementUid = () => opcje.uid || 'm-wizyta';
  h.wczytaj(ctx, wiersze, { restore: !opcje.nastepna });
  // Punkt leczenia GH bez własnego wiersza ma w tabeli wiersz tylko do odczytu, jak w aplikacji.
  h.tabelaPunktow = () => h.tabela(...wiersze, ...(h.win.ghTherapyPoints || []).map(p => wiersz(12 * p.ageYears + p.ageMonths, p.boneAge, { ghId: p.id, uid: p.measurementUid, height: p.height })));
  if (opcje.punkty) h.tabelaPunktow();
  h.kosc.study();
  return h;
};
// Lekarz zmienia pole wiersza i z niego wychodzi.
const zmien = (h, nr, zmiany) => Object.entries(zmiany).forEach(([pole, wartosc]) => {
  h.popraw(h.wiersze[nr], { ['.adv-' + pole]: wartosc });
  h.doc.dispatchEvent({ type: 'change', target: h.wiersze[nr].querySelector('.adv-' + pole), isTrusted: true });
});
const pole = (h, id, wartosc) => {
  h.wpisz(id, wartosc);
  h.doc.dispatchEvent({ type: 'change', target: h.pola.get(id), isTrusted: true });
};
// [badanie, które się liczy; przyjęte daty; pomiary z kopią; wartość bez daty]
const stan = h => {
  const { badanie: b, kopie, przepisane, bezCzasu } = h.kosc.study();
  return [b && [b.lata, b.atAgeMonths, b.przyjete === true], kopie.filter(k => k.pierwsza).map(k => k.atAgeMonths), przepisane.map(r => r.ageMonths), bezCzasu];
};
// Ten sam wynik po zapisie wizyty i jej ponownym otwarciu.
const ponownie = h => otworz(kopia(h.kosc.applyToAdvanced({ data: {} }, TERAZ).boneAgeContext), kopia(h.win.collectAdvancedMeasurements(true)));
const sprawdz = (h, wynik) => [h, ponownie(h)].forEach((f, i) => expect(stan(f), i ? 'po ponownym otwarciu' : 'od razu').toEqual(wynik));
const UID = [['z identyfikatorem', {}], ['bez identyfikatora', { uid: undefined }]];

describe('otwarty formularz: poprawka pomiaru przy dawnej wartości bez daty', () => {
  const DAWNA = () => kontekst(null, dawna(9, TERAZ));

  describe.each(UID)('pomiary %s', (_, inne) => {
    it('kopia z wiekiem poprawionym na wcześniejszy niż badanie zostaje kopią: przy przyjętym pierwszym pomiarze i przy wskazanym', () => {
      const h = otworz(DAWNA(), [wiersz(120, 9, inne), wiersz(130, 9, inne)]);
      zmien(h, 1, { 'age-years': '9' });
      sprawdz(h, [[9, 120, true], [120], [118], null]);

      const w = otworz(DAWNA(), [wiersz(114, null, inne), wiersz(130, 9, inne)]);
      zmien(w, 0, { 'bone-age': '9' });
      expect(stan(w)).toEqual([[9, 114, false], [], [130], null]);
      // 10 l. 10 mies. → 9 l. 1 mies., po drodze 9 l. 10 mies.
      zmien(w, 1, { 'age-years': '9', 'age-months': '1' });
      sprawdz(w, [[9, 114, false], [], [109], null]);
    });

    it('przy wskazanym badaniu dawny pierwszy pomiar jest kopią także po poprawce wieku o miesiąc i z powrotem', () => {
      const h = otworz(DAWNA(), [wiersz(114, null, inne), wiersz(130, 9, inne)]);
      zmien(h, 0, { 'bone-age': '9' });
      zmien(h, 1, { 'age-months': '11' });
      sprawdz(h, [[9, 114, false], [], [131], null]);
      zmien(h, 1, { 'age-months': '10' });
      sprawdz(h, [[9, 114, false], [], [130], null]);
    });

    it.each([
      ['liczba wpisana przy wcześniejszym pomiarze, potem zmieniona', [null, 9], h => zmien(h, 0, { 'bone-age': '9' }), 0, [[9, 126, true], [126], [], null]],
      ['liczba wpisana przy wcześniejszym pomiarze, potem skasowana', [null, 9], h => zmien(h, 0, { 'bone-age': '9' }), 0, [[9, 126, true], [126], [], null], ''],
      ['pomiar wskazany przyciskiem, potem skasowana liczba', [9, 9], h => h.kosc.confirmStudy(h.wiersze[1]), 1, [[9, 120, true], [120], [], null], '']
    ])('wskazanie wygasa: %s', (_nazwa, liczby, wskaz, nr, wynik, wartosc = '8.5') => {
      const h = otworz(DAWNA(), [wiersz(120, liczby[0], inne), wiersz(126, liczby[1], inne)]);
      wskaz(h);
      expect(stan(h)[0]).toEqual([9, nr ? 126 : 120, false]);
      zmien(h, nr, { 'bone-age': wartosc });
      sprawdz(h, wynik);
    });
  });

  // Dwóch pomiarów bez identyfikatora z jednego miesiąca i z tą samą liczbą nie da się rozróżnić, więc ten przypadek jest tylko z identyfikatorem.
  it('wskazanie idzie za wiekiem wpisywanym po kolei przez miesiąc innego pomiaru z tą liczbą', () => {
    const h = otworz(DAWNA(), [wiersz(114), wiersz(126, 9)]);
    zmien(h, 0, { 'bone-age': '9', 'age-years': '10', 'age-months': '9' });
    sprawdz(h, [[9, 129, false], [126], [], null]);
  });

  it.each(UID)('wskazanie idzie za wiekiem, który po drodze jest wcześniejszy niż pierwszy pomiar (%s)', (_, inne) => {
    const h = otworz(DAWNA(), [wiersz(124, 9, inne), wiersz(135, 9, inne)]);
    h.kosc.confirmStudy(h.wiersze[1]);
    // 11 l. 3 mies. → 10 l. 7 mies., po drodze 10 l. 3 mies.
    zmien(h, 1, { 'age-years': '10', 'age-months': '7' });
    sprawdz(h, [[9, 127, false], [124], [], null]);
  });

  it.each(UID)('poprawka wieku albo dnia pierwszego pomiaru nie potwierdza badania: data zostaje przyjęta (%s)', (_, inne) => {
    for (const reszta of [[], [wiersz(132, 9, inne)]]) {
      const kopie = reszta.map(r => r.ageMonths), h = otworz(DAWNA(), [wiersz(126, 9, { dateISO: '2025-06-05', ...inne }), ...reszta]);
      h.wiersze[0].setAttribute('data-measurement-date', '2025-06-06');
      zmien(h, 0, { 'age-years': '10' });
      sprawdz(h, [[9, 126, true], [126], kopie, null]);
      zmien(h, 0, { 'age-months': '7' });
      sprawdz(h, [[9, 127, true], [127], kopie, null]);
      expect(h.kosc.normContext()).toEqual({ baMonths: 108, atAgeMonths: 127, przyjete: true });
      h.kosc.capture();
      expect(h.napis()).toContain('oznaczony przy wieku 10 lat 7 mies. (11 mies. temu). Daty badania nie zapisano, przyjęto pierwszy pomiar z tą liczbą.');
      // Potwierdza je dopiero lekarz.
      expect(h.kosc.confirmStudy(h.wiersze[0])).toBe(true);
      sprawdz(h, [[9, 127, false], [], kopie, null]);
    }
  });

  it.each(UID)('przyjęta data zostaje, gdy pierwszy pomiar po poprawce jest wcześniejszy albo późniejszy niż kopia (%s)', (_, inne) => {
    for (const [zmiany, miesiac] of [[{ 'age-years': '9' }, 114], [{ 'age-years': '11', 'age-months': '2' }, 134]]) {
      const h = otworz(DAWNA(), [wiersz(126, 9, inne), wiersz(132, 9, inne)]);
      zmien(h, 0, zmiany);
      sprawdz(h, [[9, miesiac, true], [miesiac], [132], null]);
    }
  });

  it.each([['z identyfikatorem pomiaru', id => ({ measurementUid: 'm-' + id })], ['dawny, bez identyfikatora pomiaru', () => ({})]])('to samo, gdy pierwszym pomiarem jest punkt leczenia GH %s, także po poprawce na wiek późniejszy niż kopia', (_, inne) => {
    const h = otworz(DAWNA(), [], { punkty: [punkt('a', 126, 9, inne('a')), punkt('b', 132, 9, inne('b'))] });
    loadBrowserScript('vilda_gh_punkty.js', h.win);
    h.win.VildaGhPunkty.zapisz(kopia(h.win.ghTherapyPoints).map(p => p.id === 'a' ? { ...p, ageYears: 11, ageMonths: 1 } : p));
    h.tabelaPunktow();
    expect(stan(h)).toEqual([[9, 133, true], [133], [132], null]);
  });

  it('dzień kopii poprawiony przy wskazanym badaniu nie robi z niej badania', () => {
    const h = otworz(DAWNA(), [wiersz(114), wiersz(130, 9, { dateISO: '2025-10-05' })]);
    zmien(h, 0, { 'bone-age': '9' });
    h.wiersze[1].setAttribute('data-measurement-date', '2025-10-06');
    zmien(h, 1, { 'age-months': '10' });
    sprawdz(h, [[9, 114, false], [], [130], null]);
  });

  // Dawne 9 lat ma tylko ta wizyta, a przy 10 l. 0 mies. stoi osobne badanie: 8 lat.
  describe.each([
    ['bez poprawki', () => {}, 8],
    ['po poprawce innego wyniku: 8 na 8,5', h => zmien(h, 0, { 'bone-age': '8.5' }), 8.5],
    ['po skasowaniu innego wyniku', h => zmien(h, 0, { 'bone-age': '' }), null],
    ['po usunięciu innego pomiaru', h => { h.kosc.rowRemoved(h.wiersze[0]); h.wiersze = []; }, null]
  ])('dawny wynik tylko z tej wizyty, %s', (_nazwa, zmiana, lata) => {
    const wizyta = () => { const h = otworz(kontekst(dawna(9, TERAZ)), [wiersz(120, 8)]); zmiana(h); return h; };

    it('zostaje jej badaniem: po poprawie wieku wizyty, po zapisie i na następnej wizycie; spis kopii nie powstaje', () => {
      const h = wizyta();
      sprawdz(h, [[9, TERAZ, true], [TERAZ], [], null]);
      const wiersze = kopia(h.win.collectAdvancedMeasurements(true)), zapisany = kopia(h.win.vildaBoneAgeContext);
      pole(h, 'ageMonths', '7');
      expect(stan(h)[0]).toEqual([9, TERAZ, true]);
      // Wiersz tej wizyty nie zawsze ma jej wynik.
      for (const wlasny of [[], [wiersz(TERAZ)], [wiersz(TERAZ, 9)]]) {
        const n = otworz(zapisany, [...wiersze, ...wlasny], { nastepna: true, uid: 'm-nastepna', pola: { age: 12, ageMonths: 0, height: 141, weight: 31 } });
        expect([stan(n)[0], n.kosc.forecast().years]).toEqual([[9, TERAZ, true], 9]);
      }
      expect(zapisany).not.toHaveProperty('undated');
    });

    it('zastąpiony nowym wynikiem w polu nie wraca po jego skasowaniu', () => {
      const h = wizyta();
      pole(h, 'advBoneAge', '9.5');
      expect(stan(h)[0]).toEqual([9.5, TERAZ, false]);
      pole(h, 'advBoneAge', '');
      sprawdz(h, [lata && [lata, 120, false], [], [], null]);
    });
  });
});

// Atrapa DOM z metodami, których używają widoki Gabinetu.
function dokument() {
  const doc = Object.assign(atrapaDokumentu(), { removeEventListener() {} }), proto = Object.getPrototypeOf(doc.createElement('div'));
  const wezel = x => typeof x === 'object' ? x : Object.assign(doc.createElement('span'), { textContent: x }), szukaj = proto.querySelectorAll;
  Object.assign(proto, {
    append(...dzieci) { dzieci.forEach(x => this.appendChild(wezel(x))); },
    replaceChildren(...dzieci) { this.textContent = ''; this.append(...dzieci); },
    matches() { return false; }, hasChildNodes() { return this.children.length > 0; }, showModal() { this.open = true; }, close() { this.open = false; },
    querySelectorAll(selektor) { return /:/.test(selektor) ? [] : szukaj.call(this, selektor); }
  });
  Object.defineProperty(proto, 'dataset', { configurable: true, get() { return (this.dane ||= {}); } });
  Object.defineProperty(proto, 'childElementCount', { configurable: true, get() { return this.children.length; } });
  return doc;
}

describe('miejsca, które podają badanie z otwartego formularza', () => {
  const EPIKRYZA = readFileSync(new URL('../../vilda_epicrisis_ui.js', import.meta.url), 'utf8');
  const kolektor = new Function('s', 'document', `${funkcjaZ(EPIKRYZA, 'X')}${funkcjaZ(EPIKRYZA, 'Te')};return Te();`), epikryza = fictionalEpicrisis();
  const wypis = (h, odpowiedzi = {}) => epikryza.generate(kolektor(h.win, h.doc), odpowiedzi).text;

  function gabinet(h, tab) {
    const doc = dokument(), win = { __VILDA_HOME_WORKSPACE_PREVIEW__: true, document: doc, VildaBoneAge: h.kosc, ResizeObserver: class { observe() {} } };
    loadBrowserScript('vilda_home_growth_views.js', win);
    const native = doc.createElement('div'), blok = native.appendChild(doc.createElement('div')), panel = doc.body.appendChild(doc.createElement('div'));
    blok.className = tab === 'analysis' ? 'adv-growth-result-block--trajectory' : 'vgcc';
    if (tab === 'analysis') blok.setAttribute('data-vhome-trajectory', JSON.stringify({ metrics: [], points: [] }));
    blok.appendChild(doc.createElement('div')).className = tab === 'analysis' ? 'vtap-main' : 'vgcc-hero';
    win.VildaHomeGrowthViews.render({ tab, native, panel, copy: x => x, data: h.win.advancedGrowthData });
    return panel;
  }

  function miejsca(h) {
    const dane = h.licz();
    ['vilda_patient_narrative.js', 'vilda_patient_narrative_ui.js', 'vilda_b64_checklist.js', 'vilda_b64_checklist_ui.js'].forEach(plik => loadBrowserScript(plik, h.win));
    const model = h.win.advancedGrowthTrajectory, { VildaPatientNarrative: N, VildaPatientNarrativeUI: NU, VildaB64Checklist: B, VildaB64ChecklistUI: BU } = h.win;
    return {
      epikryza: wypis(h).match(/Wiek kostny oceniono[^.]*\./)[0],
      opis: N.compose(model, NU.buildInput(dane, model)).sentences.find(z => z.id === 'wiekKostny').text,
      b64: B.evaluate(BU.zbierz()).kryteria.find(k => k.nr === 5).szczegol,
      prognozy: teksty(gabinet(h, 'forecasts'), '.vhome-a2-bone').join(),
      panel: h.win.VildaTrajectoryAnalysis.buildPatientHtml(model).match(/wiek kostny<\/span>(.*?)<\/span>/)[1],
      analiza: gabinet(h, 'analysis').querySelectorAll('.vhome-a2-context-row').map(r => r.children.map(x => x.textContent)).find(r => r[0] === 'Wiek kostny').join(' | ')
    };
  }
  // Teksty przy przyjętej dacie. Przy badaniu z datą są te same, bez dopisku.
  const TEKSTY = {
    126: {
      epikryza: `Wiek kostny oceniono na 9 lat w wieku 10 lat i 6 miesięcy (${NOTA}); był on wówczas opóźniony o 1,5 roku w stosunku do wieku metrykalnego.`,
      opis: `Wiek kostny oceniono na 9 lat przy wieku metrykalnym 10 lat i 6 miesięcy (${NOTA}); był on opóźniony o 1 rok i 6 miesięcy.`,
      b64: `9,0 roku, oznaczony w wieku 10 lat 6 mies., ${NOTA} (próg 14 lat)`,
      prognozy: `Wiek metrykalny / kostny: 11,5 / 9 lat (kostny: oznaczony w wieku 10 lat 6 mies., ${NOTA})`,
      panel: `9 lat (oznaczony w wieku 10 lat 6 mies., ${NOTA})`,
      analiza: `Wiek kostny | 9 lat | oznaczony w wieku 10 lat 6 mies., ${NOTA}`
    },
    [TERAZ]: {
      epikryza: `Wiek kostny oceniono na 9 lat (${NOTA}); jest on opóźniony o 2,5 roku w stosunku do wieku metrykalnego.`,
      opis: `Wiek kostny oceniono na 9 lat przy wieku metrykalnym 11 lat i 6 miesięcy (${NOTA}); jest on opóźniony o 2 lata i 6 miesięcy.`,
      b64: `9,0 roku, ${NOTA} (próg 14 lat)`,
      prognozy: `Wiek metrykalny / kostny: 11,5 / 9 lat (kostny: ${NOTA})`,
      panel: `9 lat (oznaczony w wieku 11 lat 6 mies., ${NOTA})`,
      analiza: `Wiek kostny | 9 lat | ${NOTA}`
    }
  };
  const bezDopisku = t => Object.fromEntries(Object.entries(t).map(([klucz, tekst]) => [klucz,
    [` (${NOTA})`, ` (kostny: ${NOTA})`, ` | ${NOTA}`, `, ${NOTA}`].reduce((wynik, dopisek) => wynik.replace(dopisek, ''), tekst)]));

  const PRZYJETE = [
    ['pierwszy pomiar z tą liczbą, dalej kopia', 126, () => otworz(kontekst(null, dawna(9, 132)), [wiersz(126, 9), wiersz(132, 9)])],
    ['pierwszy punkt leczenia GH', 126, () => otworz(kontekst(null, dawna(9, 132)), [], { punkty: [punkt('g-1', 126, 9), punkt('g-2', 132, 9)] })],
    ['wizyta, w której wpisano wynik', 126, () => otworz(kontekst(null, dawna(9, 126)), [wiersz(120)])],
    ['ta wizyta', TERAZ, () => otworz(kontekst(dawna(9, TERAZ)), [wiersz(120)])]
  ];
  const wskaz = (h, element) => { expect(h.kosc.confirmStudy(element)).toBe(true); return h; };
  const ZNANE = [
    ['badanie z datą przy pomiarze', 126, () => otworz(kontekst(), [wiersz(126, 9)])],
    ['badanie z datą z tej wizyty', TERAZ, () => otworz(kontekst(badanie(9, TERAZ)), [wiersz(120)])],
    ['dawna wartość, pomiar wskazany przez lekarza', 126, () => { const h = otworz(kontekst(null, dawna(9, 132)), [wiersz(120, 9), wiersz(126, 9), wiersz(132, 9)]); return wskaz(h, h.wiersze[1]); }],
    ['dawna wartość, liczba wpisana przy pomiarze', 126, () => { const h = otworz(kontekst(null, dawna(9, 132)), [wiersz(126), wiersz(132, 9)]); zmien(h, 0, { 'bone-age': '9' }); return h; }],
    ['dawna wartość, wskazana ta wizyta', TERAZ, () => wskaz(otworz(kontekst(dawna(9, TERAZ)), [wiersz(120)]), null)]
  ];

  it.each(PRZYJETE)('przyjęta data (%s): każde miejsce ma dopisek', (_, miesiac, przygotuj) => expect(miejsca(przygotuj())).toEqual(TEKSTY[miesiac]));
  it.each(ZNANE)('%s: żadne miejsce nie ma dopisku', (_, miesiac, przygotuj) => expect(miejsca(przygotuj())).toEqual(bezDopisku(TEKSTY[miesiac])));

  // Dzień badania jest założeniem, więc opóźnienie z niego policzone nie może wspierać rozpoznania.
  const argumenty = (h, wywiad) => { h.licz(); return wypis(h, { diagnosis: 'kowd', familyDelayedPuberty: wywiad }).match(/Całość obrazu klinicznego( \(.*?\))? przemawia za rozpoznaniem konstytucjonalnego/)?.[1] ?? null; };
  it.each(PRZYJETE)('epikryza, przyjęta data (%s): opóźnienie nie jest argumentem za KOWD, wywiad rodzinny nadal nim jest', (_, __, przygotuj) => {
    expect(['no', 'yes'].map(wywiad => argumenty(przygotuj(), wywiad))).toEqual([null, ' (dodatni wywiad rodzinny)']);
  });
  it.each(ZNANE)('epikryza, %s: opóźnienie jest argumentem za KOWD', (_, miesiac, przygotuj) => {
    const opoznienie = miesiac === TERAZ ? 'opóźnienie wieku kostnego o 2,5 roku' : 'opóźnienie wieku kostnego o 1,5 roku w wieku 10 lat i 6 miesięcy';
    expect(['no', 'yes'].map(wywiad => argumenty(przygotuj(), wywiad))).toEqual([` (${opoznienie})`, ` (${opoznienie}, dodatni wywiad rodzinny)`]);
  });

  describe('powód braku prognozy: badanie starsze niż 12 miesięcy', () => {
    const STARE = mies => `Wiek kostny 9 lat oznaczono ${mies} mies. temu. Prognoza korzysta tylko z badania nie starszego niż 12 miesięcy.`;
    const przyjeto = (skad, rada) => ` Daty badania nie zapisano, przyjęto ${skad}. Jeśli wynik jest z innego pomiaru, ${rada} w Gabinecie, w „Dane i pomiary”.`;
    const PIERWSZY = 'pierwszy pomiar z tą liczbą';
    it.each([
      ['jedyny pomiar z tą liczbą', kontekst(null, dawna(9, 132)), [wiersz(120, 9)], undefined, przyjeto(PIERWSZY, 'wpisz go przy tym pomiarze')],
      ['pierwszy punkt leczenia GH, dalej kopia', kontekst(null, dawna(9, 132)), [], [punkt('g-1', 120, 9), punkt('g-2', 132, 9)], przyjeto(PIERWSZY, 'wskaż go')],
      ['badanie z datą', kontekst(null, badanie(9, 120)), [], undefined, ''],
      ['badanie z datą, w polu kopia tej samej liczby', kontekst(dawna(9, TERAZ), badanie(9, 120)), [], undefined, '']
    ])('%s', (_, ctx, wiersze, punkty, dopisek) => {
      const h = otworz(ctx, wiersze, { punkty });
      expect(h.kosc.forecast()).toEqual({ years: null, excluded: 'stare', text: STARE(18) + dopisek });
    });

    it('po wskazaniu pomiaru sprzed ponad 12 miesięcy powód zostaje, a dopisek znika', () => {
      const h = otworz(kontekst(null, dawna(9, 132)), [wiersz(114, 9), wiersz(120, 9), wiersz(132, 9)]);
      expect(h.kosc.forecast().text).toBe(STARE(24) + przyjeto(PIERWSZY, 'wskaż go'));
      wskaz(h, h.wiersze[1]);
      expect(h.kosc.forecast().text).toBe(STARE(18));
    });
  });
});

describe('zapisana wizyta: „(z wcześniejszego badania)” przy kopii w polu', () => {
  const VID = '11111111-2222-4333-8444-555555555555';
  const karta = (ctx, wiersze, punkty = []) => ({ visit: { version: 1, visitId: VID, patientId: null, clinicalDateISO: '2026-06-17', createdAtISO: '2026-06-17T08:00:00.000Z', origin: 'explicit' },
    user: { sex: 'F', age: 11, ageMonths: 6, height: 138, weight: 29.5, measuredAtISO: '2026-06-17', measurementUid: 'm-wizyta' },
    advanced: { boneAgeContext: ctx, boneAgeYears: ctx.current.years, data: { measurements: wiersze } }, ghTherapyPoints: punkty });
  const okno = () => {
    const win = loadBrowserScript('vilda_vault.js', { VildaGrowthMode: { pro: () => true, free: () => false, pending: () => false } });
    loadBrowserScript('vilda_tempo_wzrastania.js', win);
    return Object.assign(win, { document: dokument(), addEventListener() {}, removeEventListener() {}, cancelAnimationFrame() {} });
  };
  const wynik = win => win.document.body.querySelectorAll('dt').find(x => x.textContent === 'Zapisany wiek kostny').nextSibling.textContent;
  function podglad(payload) {
    const win = okno();
    loadBrowserScript('vilda_home_visit_detail.js', win);
    win.VildaHomeVisitDetail.open({ rows: [{ payload, ageMonths: TERAZ, metrics: [] }] });
    return wynik(win);
  }
  async function historia(payload) {
    const win = okno();
    win.VildaVault = { isUnlocked: () => true, getCurrentUser: () => ({ userId: 'fikcyjny-lekarz' }), captureSyncOperationSession: () => ({}), assertSyncOperationSession() {}, onLock() {},
      listCarePlans: async () => [], getPatientVisits: async () => [{ patientId: 'p-fikc', visitId: VID, clinicalDateISO: '2026-06-17', origin: 'explicit', savedAtISO: '2026-06-17T10:00:00.000Z', revisionCount: 1, payload }] };
    loadBrowserScript('vilda_visit_history_ui.js', win);
    await win.VildaVisitHistory.open('p-fikc', { patientName: 'Testowa Kostka', isCurrent: () => true });
    const tekst = wynik(win);
    win.VildaVisitHistory.close();
    return tekst;
  }
  // Druga dawna liczba w karcie, 12 lat, nie ma ani pomiaru, ani znanej wizyty. Kopii 9 lat to nie dotyczy.
  const POZA = dawna(12, null), Z_BADANIA = '9 lat (z wcześniejszego badania)';
  const p126 = { uid: 'm-126', atAgeMonths: 126 }, p132 = { uid: 'm-132', atAgeMonths: 132 }, wizyty = { uid: 'm-wizyta', atAgeMonths: TERAZ };
  const spis = named => ({ ...kontekst(dawna(9, TERAZ)), undated: [{ years: 9, atAgeMonths: TERAZ, copies: [p126, p132, wizyty], first: [p126], named }] });
  it.each([
    ['kopia, a w karcie jest też inna wartość bez daty', kontekst(dawna(9, TERAZ), POZA), [wiersz(126, 9)], Z_BADANIA],
    ['kopia badania zapisanego z datą', kontekst(dawna(9, TERAZ), badanie(9, 126)), [], Z_BADANIA],
    ['kopia badania wskazanego przy wcześniejszym pomiarze, bez liczby przy pierwszym', spis([p132]), [wiersz(126), wiersz(132, 9)], Z_BADANIA],
    ['liczba tylko z tej wizyty, a w karcie jest też inna wartość bez daty', kontekst(dawna(9, TERAZ), POZA), [wiersz(126)], '9 lat'],
    ['kopia bez pierwszego pomiaru, wskazany pomiar jest późniejszy niż wizyta', spis([{ uid: 'm-140', atAgeMonths: 140 }]), [wiersz(126), wiersz(140, 9)], '9 lat (czas oznaczenia nieznany)'],
    ['wskazana ta wizyta', spis([wizyty]), [wiersz(126, 9), wiersz(132, 9)], '9 lat'],
    ['badanie z datą z tej wizyty, a wcześniej ta sama liczba', kontekst(badanie(9, TERAZ)), [wiersz(126, 9)], '9 lat']
  ])('%s', async (_, ctx, wiersze, tekst) => {
    const payload = karta(ctx, wiersze);
    expect([podglad(payload), await historia(payload)]).toEqual([tekst, tekst]);
  });

  // Wynik wizyty jest w jej punkcie leczenia. Drugą liczbę, z pola, podgląd podaje tylko wtedy, gdy umie powiedzieć, skąd jest.
  const gh9 = { id: 'g', type: 'continue', ageYears: 11, ageMonths: 6, height: 138, weight: 29.5, boneAge: 9, measurementUid: 'm-wizyta' };
  it.each([
    ['w polu badanie z datą sprzed wizyty', kontekst(badanie(8, 124)), [], '9 lat'],
    ['w polu kopia z wcześniejszego pomiaru', kontekst(dawna(8, TERAZ)), [wiersz(126, 8)], '9 lat; 8 lat (z wcześniejszego badania)'],
  ])('punkt leczenia GH z 9 latami, %s', async (_, ctx, wiersze, tekst) => {
    const payload = karta(ctx, wiersze, [gh9]);
    expect([podglad(payload), await historia(payload)]).toEqual([tekst, tekst]);
  });
});
