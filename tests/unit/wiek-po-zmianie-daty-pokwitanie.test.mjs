import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

// P-WIEK-PO-ZMIANIE-DATY: wcześniejsze oceny pokwitania z dniem (decyzja właściciela 2026-12-29). Dane fikcyjne.
const DZIS = '2026-12-21';
const ocena = (stage, ageMonths, observedAtISO, reszta = {}) => ({ stage, sex: 'M', observedAtISO, ageMonths, source: 'clinician-entry', ...reszta });
const badanie = observations => ({ version: 1, sex: 'M', observations: { G: null, Th: null, P: null, ...observations } });
const miesiace = (win, dob, dzien) => { const [r, m, d] = dzien.split('-').map(Number); return win.VildaDobAge.ageFromDobISO(dob, new Date(r, m - 1, d))?.totalMonths ?? null; };

function moduly() {
  const win = {};
  for (const plik of ['vilda_dob_age.js', 'vilda_puberty_assessment.js', 'vilda_visit_context.js']) loadBrowserScript(plik, win);
  return win;
}
const zapis = (user = {}, reszta = {}) => ({ name: 'Fikcyjny Kontrolny', user: { firstName: 'Kontrolny', lastName: 'Fikcyjny', sex: 'M', age: 11, ageMonths: 0,
  height: 143, weight: 43, measuredAtISO: '2026-06-20', pubertyAssessment: badanie({ G: ocena(2, 132, '2026-06-20') }), ...user }, ...reszta });
function szkic(payload, dobISO, win = moduly()) {
  const przed = JSON.stringify(payload), draft = win.VildaVisitContext.profileDraft(payload, { user: { ...payload.user, dobISO } });
  expect(JSON.stringify(payload)).toBe(przed); // zapisana wizyta bez zmian
  const wynik = win.VildaVisitContext.ageRecalculation(draft);
  return { win, draft, wynik, oceny: draft.user.pubertyAssessment?.observations, tekst: win.VildaDobAge.measurementNotice(wynik) };
}
const etap = (win, user, months = 150) => win.VildaPubertyAssessment.gonadalContext(user, { scope: 'growth', sex: 'M', currentAgeMonths: months, measuredAtISO: DZIS });

describe('szkic nowej wizyty', () => {
  it('G2 z 20.06.2026: 132 → 144 mies., etap zostaje w normie tempa', () => {
    const p = zapis(), { win, oceny, tekst } = szkic(p, '2014-06-15');
    expect(oceny.G).toEqual({ ...p.user.pubertyAssessment.observations.G, ageMonths: 144 });
    expect(etap(win, p.user).stage).toBeNull(); // z dawnym wiekiem ocena wypada z 12 miesięcy
    expect(etap(win, { pubertyAssessment: badanie(oceny) })).toMatchObject({ stage: 2, ageMonths: 144, reason: 'historical' });
    expect(tekst).toEqual({ check: '', info: 'Wiek przy pomiarach z podanym dniem przeliczono według daty urodzenia 15-06-2014. Liczba pomiarów: 1. Sprawdź wyniki. '
      + 'Wiek przy wcześniejszych ocenach pokwitania przeliczono według daty urodzenia 15-06-2014. Liczba ocen: 1. Sprawdź wyniki.' });
  });

  it('każda oś osobno: z dniem, bez dnia i sprzed urodzenia', () => {
    const p = zapis({ pubertyAssessmentVisit: { version: 1, visitId: 'w', currentAxes: [], ownerPatientId: null, reference: {} },
      pubertyAssessment: badanie({ G: ocena(2, 126, '2025-12-15'), P: ocena(1, 100, null), Th: ocena(1, 90, '2014-01-10') }) });
    const { oceny, wynik, tekst } = szkic(p, '2014-06-15');
    expect(['G', 'P', 'Th'].map(os => oceny[os].ageMonths)).toEqual([138, 100, 90]);
    expect(wynik).toMatchObject({ przeliczone: 1, bezDnia: 0, przedUrodzeniem: 0, oceny: 1, ocenyBezDnia: 1, ocenyPrzedUrodzeniem: 1 });
    expect(tekst.check).toBe('Sprawdź wiek przy ocenach pokwitania bez podanego dnia (liczba: 1). Aplikacja go nie zmieniła. '
      + 'Dzień oceny pokwitania jest wcześniejszy niż data urodzenia (liczba ocen: 1). Wieku nie przeliczono. Sprawdź obie daty.');
  });

  it.each([
    // osie zbadane na wizycie, dzień wizyty, wiek oceny → wiek, oceny bez dnia
    [['G'], 'explicit', 132, 144, 0], [null, 'explicit', 132, 144, 0], [[], 'explicit', 132, 132, 1],
    [['G'], 'legacy-inferred', 132, 132, 1], [['G'], 'explicit', 120, 120, 1],
  ])('ocena bez dnia, zbadane %j, dzień wizyty %s, wiek %i → %i', (currentAxes, origin, wiek, oczekiwany, ocenyBezDnia) => {
    const p = zapis({ dobISO: '2015-06-15', measuredAtISO: undefined, pubertyAssessment: badanie({ G: ocena(2, wiek, null) }),
      ...(currentAxes && { pubertyAssessmentVisit: { version: 1, visitId: 'w', currentAxes, ownerPatientId: null, reference: {} } }) },
    { visit: { origin, clinicalDateISO: '2026-06-20' } });
    const { oceny, wynik } = szkic(p, '2014-06-15');
    expect(oceny.G).toEqual({ ...p.user.pubertyAssessment.observations.G, ageMonths: oczekiwany });
    expect(wynik).toMatchObject({ ocenyBezDnia });
  });

  it.each([null, { version: 9, observations: { G: ocena(2, 1, '2026-06-20') } }, badanie({}), badanie({ G: ocena(2, null, '2026-06-20'), P: ocena(2, null, null) })])(
    'brak ocen, nowszy zapis albo ocena bez wieku: bez zmian %#', raw => {
      const { draft, wynik } = szkic(zapis({ pubertyAssessment: raw }), '2014-06-15');
      expect(draft.user.pubertyAssessment).toEqual(raw);
      expect(wynik).toMatchObject({ oceny: 0, ocenyBezDnia: 0, ocenyPrzedUrodzeniem: 0 });
    });

  it('losowo: data dodana później daje te same oceny i etap co data od początku; bez zmiany daty nic się nie zmienia', () => {
    let ziarno = 20261229; const los = n => (ziarno = (ziarno * 1103515245 + 12345) % 2147483648) % n;
    const dzien = (r1, r2) => `${r1 + los(r2 - r1 + 1)}-${String(1 + los(12)).padStart(2, '0')}-${String(1 + los(28)).padStart(2, '0')}`;
    const win = moduly();
    for (let i = 0; i < 300; i += 1) {
      const nowa = dzien(2012, 2016), stara = los(3) ? dzien(2011, 2017) : undefined, wizyta = dzien(2026, 2026).replace(/-1[12]-/, '-10-');
      const dni = { G: dzien(2025, 2025), P: dzien(2024, 2025) }, reczny = los(12);
      const zapisz = dob => zapis({ dobISO: dob, measuredAtISO: wizyta, ...wiekPol(dob ? miesiace(win, dob, wizyta) : 120 + reczny),
        pubertyAssessment: badanie(Object.fromEntries(Object.entries(dni).map(([os, d]) => [os, ocena(2, dob ? miesiace(win, dob, d) : 108 + reczny, d)]))) });
      const odRazu = zapisz(nowa), pozniej = szkic(zapisz(stara), nowa, win);
      expect(pozniej.draft.user.pubertyAssessment, `${i} ${stara} → ${nowa}`).toEqual(odRazu.user.pubertyAssessment);
      const teraz = miesiace(win, nowa, DZIS);
      expect(etap(win, pozniej.draft.user, teraz)).toEqual(etap(win, odRazu.user, teraz));
      expect(szkic(odRazu, nowa, win).draft.user).toEqual(odRazu.user);
    }
    function wiekPol(m) { return { age: Math.floor(m / 12), ageMonths: m % 12 }; }
  });
});

// Formularz: prawdziwe zdarzenia pola daty i prawdziwy nośnik ocen, bez przeglądarki.
function zdarzenia() {
  const s = {};
  return { addEventListener: (t, f) => { (s[t] ||= []).push(f); }, removeEventListener() {}, dispatchEvent: e => { (s[e.type] || []).forEach(f => f(e)); return true; } };
}
function formularz(raw, { dob = '', wizyta } = {}) {
  const pola = {}, pamiec = new Map([['vildaCurrentPatientId', 'fikcyjny']]);
  for (const id of ['dobInput', 'age', 'ageMonths', 'sex', 'height', 'weight']) pola[id] = { ...zdarzenia(), id, value: '', dataset: {}, style: {}, setAttribute() {}, removeAttribute() {} };
  const document = { ...zdarzenia(), readyState: 'complete', getElementById: id => pola[id] || null, querySelector: () => null, querySelectorAll: () => [] };
  class Zdarzenie { constructor(type, o) { Object.assign(this, { type }, o); } }
  const win = { ...zdarzenia(), document, Event: Zdarzenie, CustomEvent: Zdarzenie, setTimeout: () => 0, clearTimeout() {},
    sessionStorage: { getItem: k => pamiec.get(k) ?? null, setItem: (k, v) => pamiec.set(k, String(v)), removeItem: k => pamiec.delete(k) } };
  win.window = win.parent = win.top = win;
  pola.dobInput.value = dob; pola.sex.value = 'M'; pola.age.value = '11';
  for (const plik of ['vilda_dob_age.js', 'vilda_puberty_assessment.js', 'vilda_puberty_assessment_state.js']) {
    new Function('window', 'globalThis', 'document', 'setTimeout', 'clearTimeout', 'Event', fs.readFileSync(new URL(`../../${plik}`, import.meta.url), 'utf8'))(
      win, win, document, win.setTimeout, win.clearTimeout, Zdarzenie);
  }
  win.VildaPubertyAssessmentState.load({ user: { sex: 'M', pubertyAssessment: raw, ...(wizyta && { pubertyAssessmentVisit: wizyta }) } });
  const zdarz = typ => pola.dobInput.dispatchEvent(new Zdarzenie(typ, { target: pola.dobInput }));
  return { win, stan: win.VildaPubertyAssessmentState, wiek: () => ['G', 'Th', 'P'].map(os => win.VildaPubertyAssessmentState.capture().raw.observations[os]?.ageMonths),
    skup() { zdarz('focus'); }, zakoncz() { zdarz('change'); },
    pisz(tekst) { pola.dobInput.value = tekst; zdarz('input'); }, wpisz(tekst) { this.skup(); for (let i = 1; i <= tekst.length; i += 1) this.pisz(tekst.slice(0, i)); this.zakoncz(); } };
}

describe('otwarty formularz', () => {
  const raw = () => badanie({ G: ocena(2, 132, '2026-06-20'), P: ocena(1, 120, null) });
  it('liczy po końcu wpisu; ocena bez dnia, stadium i dzień zostają', () => {
    const f = formularz(raw());
    f.skup();
    for (const tekst of ['1', '15-06-20', '15-06-2014']) { f.pisz(tekst); expect(f.wiek()).toEqual([132, undefined, 120]); }
    f.zakoncz();
    const { observations } = f.stan.capture().raw;
    expect(observations).toEqual({ ...raw().observations, G: { ...raw().observations.G, ageMonths: 144 } });
  });
  it('powrót do poprzedniej daty przywraca wiek ręczny, także przez trzecią datę', () => {
    const reczny = raw(); reczny.observations.G.ageMonths = 128; // z dnia i 15.06.2015 wynika 132
    const f = formularz(reczny, { dob: '15-06-2015' });
    f.wpisz('15-06-2014'); expect(f.wiek()[0]).toBe(144);
    f.wpisz('15-06-2013'); expect(f.wiek()[0]).toBe(156);
    f.wpisz('15-06-2015');
    expect(JSON.stringify(f.stan.capture().raw)).toBe(JSON.stringify(reczny));
    f.wpisz('15-06-2014'); expect(f.wiek()[0]).toBe(144);
  });
  it('inny pacjent nie dostaje wieku zapamiętanego przy poprzednim', () => {
    const f = formularz(raw(), { dob: '15-06-2015' });
    f.wpisz('15-06-2014');
    f.win.document.dispatchEvent({ type: 'vilda:patient-loaded', detail: { patientId: 'fikcyjny' } });
    const inny = raw(); inny.observations.G.ageMonths = 144;
    f.stan.load({ user: { sex: 'M', pubertyAssessment: inny } });
    f.wpisz('15-06-2015');
    expect(f.wiek()[0]).toBe(132);
  });
  it('ocena z tej wizyty idzie za wiekiem wizyty, a nie za tą regułą', () => {
    const f = formularz(raw());
    expect(f.stan.editObservation('G', 3)).toEqual({ ok: true });
    const pytane = [];
    f.stan.recalculateHistoricalAges((os, o) => { pytane.push(os); return o.ageMonths; });
    expect(pytane).toEqual(['P']);
  });
  it('zapis z nowszej wersji zostaje nietknięty', () => {
    const nowszy = { version: 9, observations: { G: ocena(2, 1, '2026-06-20') } }, f = formularz(nowszy);
    f.wpisz('15-06-2014');
    expect(f.stan.capture().raw).toEqual(nowszy);
  });
});

describe('prośby po ręcznej poprawce wieku', () => {
  const dawne = { historia: 2, punktyGh: 1, punktyOtylosci: 3, punktyBisfosfonianow: 4, oceny: 1 };
  const tekst = (ile, free) => { const win = moduly(); win.VildaGrowthMode = { free: () => free, pro: () => !free }; return win.VildaDobAge.measurementNotice({ dawne: ile }).check; };
  const OCENY = 'Sprawdź wiek wcześniejszych ocen pokwitania (liczba: 1).';
  const Z_DNIEM = ' Ocen z podanym dniem nie usuwaj: ich wiek przeliczy nowa wizyta, gdy dodasz datę urodzenia w „Edytuj pacjenta”.';
  it('każdy rodzaj danych ma własną liczbę i miejsce poprawy', () => {
    expect(tekst(dawne, false)).toBe('Zmieniono tylko wiek bieżącego pomiaru, więc tempo wzrastania może być błędne. '
      + 'Popraw wiek wcześniejszych pomiarów (liczba: 2) w Gabinecie, w „Dane i pomiary”. '
      + 'Popraw wiek punktów leczenia GH (liczba: 1) w Karcie pacjenta, w „Punkty leczenia”. '
      + 'Popraw wiek punktów leczenia otyłości (liczba: 3) w DocPro, w „Leczenie otyłości”. Sprawdź wiek punktów leczenia bisfosfonianami (liczba: 4). ' + OCENY);
  });
  it('Free nie odsyła do Gabinetu, DocPro ani do edycji punktów GH', () => {
    expect(tekst({ ...dawne, punktyBisfosfonianow: 0 }, true)).toBe('Zmieniono tylko wiek bieżącego pomiaru, więc tempo wzrastania może być błędne. '
      + 'Popraw wiek wcześniejszych pomiarów (liczba: 2). Sprawdź wiek punktów leczenia GH (liczba: 1). Sprawdź wiek punktów leczenia otyłości (liczba: 3). ' + OCENY);
  });
  it('przy ocenie z dniem prośba ostrzega przed usunięciem; przy ocenie bez dnia i na Free nie obiecuje przeliczenia', () => {
    expect(tekst({ oceny: 1, ocenyZDniem: 1 }, false)).toBe('Zmieniono tylko wiek bieżącego pomiaru. ' + OCENY + Z_DNIEM);
    expect(tekst({ oceny: 1, ocenyZDniem: 1 }, true)).toBe('Zmieniono tylko wiek bieżącego pomiaru. ' + OCENY);
    expect(tekst({ oceny: 1, ocenyZDniem: 0 }, false)).toBe('Zmieniono tylko wiek bieżącego pomiaru. ' + OCENY);
  });
  it('same oceny pokwitania nie mówią o tempie; bez dawnych danych nie ma prośby', () => {
    expect(tekst({ oceny: 1 }, false)).toBe('Zmieniono tylko wiek bieżącego pomiaru. ' + OCENY);
    expect(tekst({ historia: 0, punktyGh: 0, oceny: 0 }, false)).toBe('');
  });
});
