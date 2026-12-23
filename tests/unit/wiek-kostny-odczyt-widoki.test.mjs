import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { atrapaDokumentu, teksty } from '../support/atrapa-dom-lekka.mjs';
import { fictionalEpicrisis } from '../support/fictional-epicrisis.mjs';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

// P-WIEK-KOSTNY-ODCZYT w opisach i widokach: opóźnienie wieku kostnego liczy się od dnia BADANIA, starsze badanie ma
// podany wiek w dniu oznaczenia, a wartość bez czasu oznaczenia nie ma opóźnienia. Dawna wartość z przyjętą datą badania
// ma dopisek „daty badania nie zapisano”. Dane wyłącznie fikcyjne.
const korzen = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
// Odczyt karty otwartej: VildaBoneAge.normContextFor należy do innego modułu, tu liczy się tylko jego wynik.
const odczyt = (years, atAgeMonths, przyjete) => ({ normContextFor: () => (years == null ? null :
  { baMonths: Math.round(years * 12), atAgeMonths, ...(przyjete && { przyjete }) }) });
const NOTA = 'daty badania nie zapisano';

describe('Epikryza', () => {
  const api = fictionalEpicrisis();
  // Kolektor Te() jest wewnątrz vilda_epicrisis_ui.js: wycinamy jego prawdziwy tekst i wykonujemy
  // (konwencja z epikryza-przedzial-prognozy.test.mjs).
  const zrodlo = fs.readFileSync(path.join(korzen, 'vilda_epicrisis_ui.js'), 'utf8');
  function funkcja(naglowek) {
    const start = zrodlo.indexOf(naglowek);
    let i = zrodlo.indexOf('{', start), glebokosc = 0;
    for (; i < zrodlo.length; i += 1) {
      if (zrodlo[i] === '{') glebokosc += 1;
      if (zrodlo[i] === '}' && (glebokosc -= 1) === 0) break;
    }
    return zrodlo.slice(start, i + 1);
  }
  const kolektor = new Function('s', 'document', funkcja('function X(e){') + funkcja('function Te(){') + ';return Te();');
  const zbierz = (wiekMies, lata, kiedy, przyjete) => kolektor({ VildaBoneAge: odczyt(lata, kiedy, przyjete),
    advancedGrowthData: { sex: 'M', currentAgeMonths: wiekMies, boneAgeMonths: lata == null ? null : lata * 12 } }, { getElementById: () => null });
  const opis = (wiekMies, lata, kiedy, odpowiedzi = {}, przyjete = false) => api.generate(zbierz(wiekMies, lata, kiedy, przyjete), odpowiedzi).text;

  it('9 lat oznaczone w wieku 10 lat 3 mies., wizyta 11 lat 6 mies.: opóźnienie z dnia badania, nie z dnia wizyty', () => {
    expect(zbierz(138, 9, 123).boneAgeDelay).toBeCloseTo(1.25, 6);
    const t = opis(138, 9, 123);
    expect(t).toMatch(/Wiek kostny oceniono na 9 lat[^.;]* w wieku 10 lat i 3 miesięcy; był on wówczas opóźniony o 1,5 roku w stosunku do wieku metrykalnego\./);
    expect(t).not.toContain('opóźniony o 2,5 roku');
  });

  it('badanie zgodne w swoim dniu nie staje się opóźnione z upływem czasu ani argumentem za KOWD', () => {
    const kowd = { diagnosis: 'kowd', familyDelayedPuberty: 'no' };
    const stare = opis(162, 11.5, 138, kowd);
    expect(stare).toMatch(/w wieku 11 lat i 6 miesięcy; był on wówczas zgodny z wiekiem metrykalnym\./);
    expect(stare).not.toContain('opóźnienie wieku kostnego');
    // Kontrola: ta sama liczba oznaczona przy tej wizycie jest opóźniona o 2 lata i jest argumentem.
    expect(opis(162, 11.5, 162, kowd)).toContain('jest on opóźniony o 2 lata');
    expect(opis(162, 11.5, 162, kowd)).toContain('(opóźnienie wieku kostnego o 2 lata)');
    // Opóźnienie stwierdzone w starszym badaniu nadal jest argumentem, z wiekiem w dniu badania.
    expect(opis(138, 9, 123, kowd)).toContain('(opóźnienie wieku kostnego o 1,5 roku w wieku 10 lat i 3 miesięcy)');
  });

  it('wartość bez czasu oznaczenia: bez opóźnienia, z dopiskiem', () => {
    expect(zbierz(138, 9, null)).toMatchObject({ boneAge: 9, boneAgeDelay: null, boneAgeAtAgeMonths: null });
    const t = opis(138, 9, null, { diagnosis: 'kowd' });
    expect(t).toMatch(/Wiek kostny oceniono na 9 lat[^.;]*; czas oznaczenia nieznany\./);
    expect(t).not.toMatch(/opóźniony o|opóźnienie wieku kostnego/);
  });

  it('dawna wartość z przyjętą datą: opóźnienie z tego dnia i dopisek po wieku', () => {
    expect(opis(138, 9, 123, {}, true))
      .toMatch(/ w wieku 10 lat i 3 miesięcy \(daty badania nie zapisano\); był on wówczas opóźniony o 1,5 roku w stosunku do wieku metrykalnego\./);
    // Przyjęto tę wizytę: zdanie nie podaje wieku oznaczenia, ale dopisek ma.
    expect(opis(138, 9, 138, {}, true)).toContain(`(${NOTA})`);
  });

  it('badanie z datą i wartość bez czasu oznaczenia nie mają dopisku o dacie', () => {
    for (const kiedy of [123, 138, null]) expect(opis(138, 9, kiedy)).not.toContain(NOTA);
  });

  it('badanie z tej wizyty i dane bez nowego pola: zdanie jak dotąd', () => {
    const t = opis(138, 9, 138);
    expect(t).toContain('; jest on opóźniony o 2,5 roku w stosunku do wieku metrykalnego.');
    expect(t).not.toContain('wówczas');
    const dawne = { ...zbierz(138, 9, 138) };
    delete dawne.boneAgeAtAgeMonths;
    expect(api.generate(dawne, {}).text).toBe(t);
  });
});

describe('Opis pacjenta — zdanie o wieku kostnym', () => {
  function zdanie(lata, kiedy, przyjete) {
    const win = { document: null, navigator: {}, VildaBoneAge: odczyt(lata, kiedy, przyjete) };
    for (const plik of ['vilda_patient_narrative.js', 'vilda_patient_narrative_ui.js']) loadBrowserScript(plik, win);
    const model = { sex: 'M', metrics: [{ metric: 'height', first: { ageMonths: 126, value: 133 }, last: { ageMonths: 138, value: 138, sd: -1.2, c: 12 }, segments: [] }] };
    const opis = win.VildaPatientNarrative.compose(model, win.VildaPatientNarrativeUI.buildInput({ boneAgeMonths: lata * 12, measurements: [] }, model));
    return opis.sentences.find((z) => z.id === 'wiekKostny').text;
  }
  it.each([
    ['przyjęty wcześniejszy pomiar', [9, 123, true], `9 lat przy wieku metrykalnym 10 lat i 3 miesięcy (${NOTA}); był on opóźniony o 1 rok i 3 miesiące.`],
    ['przyjęta ta wizyta', [9, 138, true], `9 lat przy wieku metrykalnym 11 lat i 6 miesięcy (${NOTA}); jest on opóźniony o 2 lata i 6 miesięcy.`],
    ['badanie z datą: bez dopisku', [9, 123], '9 lat przy wieku metrykalnym 10 lat i 3 miesięcy; był on opóźniony o 1 rok i 3 miesiące.'],
    ['bez czasu oznaczenia: bez wieku i bez dopisku o dacie', [9, null], '9 lat; czas oznaczenia nieznany.'],
  ])('%s', (_, badanie, tekst) => expect(zdanie(...badanie)).toBe('Wiek kostny oceniono na ' + tekst));
});

describe('Opis pacjenta — rozjazd prognozy', () => {
  function analiza(lata, kiedy) {
    const analyze = vi.fn(() => null), win = { document: null, navigator: {}, VildaBoneAge: odczyt(lata, kiedy),
      VildaPredictionDrift: { analyze }, advGrowthComputeBayleyPinneau: () => ({ available: false }) };
    loadBrowserScript('vilda_patient_narrative_ui.js', win);
    const measurements = [{ ageMonths: 123, height: 131, boneAgeYears: 9 }];
    win.VildaPatientNarrativeUI.buildInput({ boneAgeMonths: lata * 12, measurements },
      { sex: 'M', metrics: [{ metric: 'height', last: { ageMonths: 138, value: 138 } }] });
    expect(analyze).toHaveBeenCalledOnce();
    expect(analyze.mock.calls[0][0].measurements).toEqual(measurements);
    return analyze.mock.calls[0][0].current;
  }
  it('dzisiejszy wzrost łączy się tylko z badaniem z tej wizyty', () => {
    expect(analiza(9, 123)).toBeNull();
    expect(analiza(9, null)).toBeNull();
    expect(analiza(10, 138)).toEqual({ ageMonths: 138, height: 138, boneAgeYears: 10 });
  });
});

describe('Ściąga B.64', () => {
  function kryterium(lata, kiedy, przyjete) {
    const doc = atrapaDokumentu(), win = { document: doc, VildaBoneAge: odczyt(lata, kiedy, przyjete),
      advancedGrowthTrajectory: { sex: 'M', source: 'OLAF', metrics: [{ metric: 'height', last: { value: 130, sd: -2.3, c: 1, ageMonths: 138 } }] },
      advancedGrowthData: { boneAgeMonths: lata * 12 } };
    loadBrowserScript('vilda_b64_checklist.js', win);
    loadBrowserScript('vilda_b64_checklist_ui.js', win);
    const we = win.VildaB64ChecklistUI.zbierz();
    return win.VildaB64Checklist.evaluate(we).kryteria.find((p) => p.nr === 5);
  }
  it.each([
    ['starsze badanie: wiek w dniu oznaczenia', 9, 123, '9,0 roku, oznaczony w wieku 10 lat 3 mies. (próg 16 lat)'],
    ['bez czasu oznaczenia', 9, null, '9,0 roku, czas oznaczenia nieznany (próg 16 lat)'],
    ['badanie z tej wizyty: jak dotąd', 9, 138, '9,0 roku (próg 16 lat)'],
    ['przyjęty wcześniejszy pomiar', 9, 123, `9,0 roku, oznaczony w wieku 10 lat 3 mies., ${NOTA} (próg 16 lat)`, true],
    ['przyjęta ta wizyta', 9, 138, `9,0 roku, ${NOTA} (próg 16 lat)`, true],
  ])('%s', (_, lata, kiedy, tekst, przyjete) => expect(kryterium(lata, kiedy, przyjete).szczegol).toBe(tekst));

  it('próg się nie zmienia: 16,5 roku nie spełnia kryterium także bez czasu oznaczenia', () => {
    expect(kryterium(16.5, null).stan).toBe('niespelnione');
    expect(kryterium(15.5, 123).stan).toBe('spelnione');
  });
});

// Atrapa DOM z metodami, których używają widoki Gabinetu.
function dokument() {
  const doc = Object.assign(atrapaDokumentu(), { removeEventListener() {} }), proto = Object.getPrototypeOf(doc.createElement('div'));
  const wezel = (x) => (typeof x === 'object' ? x : Object.assign(doc.createElement('span'), { textContent: x }));
  const szukaj = proto.querySelectorAll;
  Object.assign(proto, {
    append(...dzieci) { dzieci.forEach((x) => this.appendChild(wezel(x))); },
    replaceChildren(...dzieci) { this.textContent = ''; this.append(...dzieci); },
    matches() { return false; }, hasChildNodes() { return this.children.length > 0; }, showModal() { this.open = true; }, close() { this.open = false; },
    querySelectorAll(selektor) { return /:/.test(selektor) ? [] : szukaj.call(this, selektor); },
  });
  Object.defineProperty(proto, 'dataset', { configurable: true, get() { return (this.dane ||= {}); } });
  Object.defineProperty(proto, 'childElementCount', { configurable: true, get() { return this.children.length; } });
  return doc;
}

describe('Gabinet — wykresy i prognozy', () => {
  function widok(tab, lata, kiedy) {
    const doc = dokument(), win = { __VILDA_HOME_WORKSPACE_PREVIEW__: true, document: doc, VildaBoneAge: odczyt(lata, kiedy),
      ResizeObserver: class { observe() {} } };
    loadBrowserScript('vilda_home_growth_views.js', win);
    const native = doc.createElement('div');
    const blok = native.appendChild(doc.createElement('div'));
    if (tab === 'analysis') {
      blok.className = 'adv-growth-result-block--trajectory';
      blok.setAttribute('data-vhome-trajectory', JSON.stringify({ metrics: [], points: [] }));
      blok.appendChild(doc.createElement('div')).className = 'vtap-main';
    } else {
      blok.className = 'vgcc';
      blok.appendChild(doc.createElement('div')).className = 'vgcc-hero';
    }
    const panel = doc.body.appendChild(doc.createElement('div'));
    win.VildaHomeGrowthViews.render({ tab, native, panel, copy: (x) => x,
      data: { currentAgeMonths: 138, boneAgeMonths: lata == null ? null : lata * 12 } });
    return panel;
  }
  it.each([
    ['starsze badanie', 9, 123, '11,5 / 9 lat (kostny: oznaczony w wieku 10 lat 3 mies.)'],
    ['bez czasu oznaczenia', 9, null, '11,5 / 9 lat (kostny: czas oznaczenia nieznany)'],
    ['badanie z tej wizyty: jak dotąd', 9, 138, '11,5 / 9 lat'],
    ['brak wieku kostnego: jak dotąd', null, null, '11,5 / — lat'],
  ])('prognozy, %s', (_, lata, kiedy, tekst) => {
    expect(teksty(widok('forecasts', lata, kiedy), '.vhome-a2-bone')).toEqual(['Wiek metrykalny / kostny: ' + tekst]);
  });
  it.each([
    ['starsze badanie', 9, 123, ['Wiek kostny', '9 lat', 'oznaczony w wieku 10 lat 3 mies.']],
    ['bez czasu oznaczenia', 9, null, ['Wiek kostny', '9 lat', 'czas oznaczenia nieznany']],
    ['badanie z tej wizyty: jak dotąd', 9, 138, ['Wiek kostny', '9 lat']],
    ['brak wieku kostnego: jak dotąd', null, null, ['Wiek kostny', '—']],
  ])('analiza, %s', (_, lata, kiedy, wiersz) => {
    const wiersze = widok('analysis', lata, kiedy).querySelectorAll('.vhome-a2-context-row').map((r) => r.children.map((x) => x.textContent));
    expect(wiersze.find((r) => r[0] === 'Wiek kostny')).toEqual(wiersz);
  });
});

describe('Zapisana wizyta', () => {
  const VID = '11111111-2222-4333-8444-555555555555', UID = 'm-visit-' + VID;
  const st = (years, source = 'measured') => ({ years, atAgeMonths: 138, dateISO: null, source });
  const gh = (boneAge) => ({ id: 'n', type: 'continue', ageYears: 11, ageMonths: 6, height: 138, weight: 29.5, boneAge, measurementUid: UID });
  const payload = (advanced = {}, points = []) => ({
    visit: { version: 1, visitId: VID, patientId: null, clinicalDateISO: '2026-06-17', createdAtISO: '2026-06-17T08:00:00.000Z', origin: 'explicit' },
    user: { sex: 'F', age: 11, ageMonths: 6, height: 138, weight: 29.5, measuredAtISO: '2026-06-17' },
    advanced: { data: { measurements: [] }, ...advanced }, ghTherapyPoints: points,
  });
  function okno(free) {
    const win = loadBrowserScript('vilda_vault.js', { VildaGrowthMode: { pro: () => !free, free: () => free, pending: () => false } });
    loadBrowserScript('vilda_tempo_wzrastania.js', win);
    return Object.assign(win, { document: dokument(), addEventListener() {}, removeEventListener() {}, cancelAnimationFrame() {} });
  }
  function podglad(p, free = false) {
    const win = okno(free);
    loadBrowserScript('vilda_home_visit_detail.js', win);
    win.VildaHomeVisitDetail.open({ rows: [{ payload: p, ageMonths: 138, metrics: [] }] });
    const wiersz = win.document.body.querySelectorAll('dt').find((x) => x.textContent === 'Zapisany wiek kostny');
    return wiersz ? wiersz.nextSibling.textContent : null;
  }
  async function historia(p, free = false) {
    const win = okno(free);
    win.VildaVault = { isUnlocked: () => true, getCurrentUser: () => ({ userId: 'fikcyjny-lekarz' }), captureSyncOperationSession: () => ({}),
      assertSyncOperationSession() {}, onLock() {}, listCarePlans: async () => [],
      getPatientVisits: async () => [{ patientId: 'p-fikc', visitId: VID, clinicalDateISO: '2026-06-17', origin: 'explicit',
        savedAtISO: '2026-06-17T10:00:00.000Z', revisionCount: 1, payload: p }] };
    loadBrowserScript('vilda_visit_history_ui.js', win);
    await win.VildaVisitHistory.open('p-fikc', { patientName: 'Pacjent fikcyjny', isCurrent: () => true });
    const wiersz = win.document.body.querySelectorAll('dt').find((x) => x.textContent === 'Zapisany wiek kostny');
    const tekst = wiersz ? wiersz.nextSibling.textContent : null;
    win.VildaVisitHistory.close();
    return tekst;
  }
  const ctx = (current, last = null) => ({ boneAgeContext: { version: 1, current, last } });
  // Dawna wartość 10 lat: przepisana z wiersza sprzed roku, w historii do sprawdzenia, skasowana w tym wierszu, a zostawiona w polu.
  const wiersz = (ageMonths, boneAgeYears) => ({ uid: 'm-' + ageMonths, ageMonths, height: 133.5, weight: 27, dateISO: null, ...(boneAgeYears && { boneAgeYears }) });
  const zWierszem = (p, boneAgeYears) => { p.advanced.data.measurements = [wiersz(126, boneAgeYears)]; return p; };
  const doSprawdzenia = (p) => ({ ...p, growthHistoryReviewRequired: true });
  const pierwszy = { uid: 'm-126', atAgeMonths: 126 };
  const skasowana = { boneAgeContext: { version: 1, current: st(10, 'legacy'), last: null,
    undated: [{ years: 10, atAgeMonths: 138, copies: [pierwszy, { uid: UID, atAgeMonths: 138 }], first: [pierwszy], named: [] }] }, boneAgeYears: 10 };
  const DAWNA = { bez: { boneAgeYears: 10 }, w: { ...ctx(st(10, 'legacy')), boneAgeYears: 10 } };
  const przypadki = [
    ['pole tej wizyty: jak dotąd', payload({ ...ctx(st(9.5)), boneAgeYears: '9.5' }), '9,5 lat'],
    ['dawna wartość bez kontekstu, zapisana tylko tu', payload(DAWNA.bez), '10 lat'],
    ['dawna wartość w kontekście, zapisana tylko tu', payload(DAWNA.w), '10 lat'],
    ['dawna wartość bez kontekstu, przepisana z wcześniejszego pomiaru', zWierszem(payload(DAWNA.bez), 10), '10 lat (z wcześniejszego badania)'],
    ['dawna wartość w kontekście, przepisana z wcześniejszego pomiaru', zWierszem(payload(DAWNA.w), 10), '10 lat (z wcześniejszego badania)'],
    ['dawna wartość bez kontekstu, historia do sprawdzenia', doSprawdzenia(payload(DAWNA.bez)), '10 lat (czas oznaczenia nieznany)'],
    ['dawna wartość w kontekście, historia do sprawdzenia', doSprawdzenia(payload(DAWNA.w)), '10 lat (czas oznaczenia nieznany)'],
    ['dawna wartość skasowana przy pierwszym pomiarze', zWierszem(payload(skasowana)), '10 lat (czas oznaczenia nieznany)'],
    ['punkt leczenia GH tej wizyty', payload(ctx(null), [gh(9.5)]), '9,5 lat'],
    ['pole z dawną wartością przed punktem leczenia GH', payload(DAWNA.bez, [gh(9.5)]), '10 lat'],
    ['punkt leczenia GH obok kopii dawnej wartości', zWierszem(payload(DAWNA.bez, [gh(9.5)]), 10), '9,5 lat; 10 lat (z wcześniejszego badania)'],
    ['punkt leczenia GH obok wartości bez czasu', zWierszem(payload(skasowana, [gh(9.5)])), '9,5 lat; 10 lat (czas oznaczenia nieznany)'],
    ['pole przed punktem leczenia', payload({ ...ctx(st(9)), boneAgeYears: 9 }, [gh(9.5)]), '9 lat'],
    ['starsze badanie nie jest wynikiem tej wizyty', payload(ctx(null, { ...st(9), atAgeMonths: 123 })), null],
  ];
  it.each(przypadki)('podgląd w Gabinecie, %s', (_, p, tekst) => expect(podglad(p)).toBe(tekst));
  it.each(przypadki)('Historia wizyt, %s', async (_, p, tekst) => expect(await historia(p)).toBe(tekst));

  it('tryb Free i brak wspólnego modułu: zapisana liczba jak dotąd; odczyt nie zmienia zapisu', async () => {
    const p = payload({ boneAgeYears: 10 }), przed = structuredClone(p);
    expect(podglad(p, true)).toBe('10 lat');
    expect(await historia(p, true)).toBe('10 lat');
    await historia(p); podglad(p);
    expect(p).toEqual(przed);
  });
});
