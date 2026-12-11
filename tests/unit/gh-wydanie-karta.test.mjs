// P-GH-DO-KARTY etap 3: blok „Dawka i wydanie leku” Karty pacjenta. Na prawdziwych plikach:
// - Karta (vilda_patient_treatment_ui.js) ładuje blok na żądanie: najpierw moduł punktów (program i preparat kursu),
//   potem model (vilda_gh_wydanie.js), potem widok (vilda_gh_wydanie_karta.js); błąd usuwa skrypt i pozwala ponowić,
//   moduł innej wersji nie jest używany. Funkcje ładowania wycięte z pliku (espree), jak gh-punkty-karta-ladowanie.
// - „Dodaj punkt z tej wizyty” → Kontynuacja bierze program, preparat i dawkę z obliczenia wizyty (decyzja właściciela
//   2026-12-06, plansza E3); obliczenie innego programu, preparatu spoza programu albo innego schematu — jak bez obliczenia.
// - Dane wizyty kontrolnej („Zaplanuj kontrolę”): punkt zgodny z obliczeniem → wizyta linkuje punkt; inaczej wizyta
//   z obliczenia bez punktu przy komplecie pomiaru; bez kompletu — null (jak _tzOpenVisitModal w gh_igf_therapy.js).
// Dane wyłącznie FIKCYJNE.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { parse } from 'espree';
import { describe, expect, it, vi } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

const ZRODLO = readFileSync(new URL('../../vilda_patient_treatment_ui.js', import.meta.url), 'utf8');
function funkcja(nazwa) {
  const drzewo = parse(ZRODLO, { ecmaVersion: 'latest', range: true }), znalezione = [];
  (function odwiedz(wezel) {
    if (!wezel || typeof wezel !== 'object') return;
    if (wezel.type === 'FunctionDeclaration' && wezel.id?.name === nazwa) znalezione.push(wezel);
    for (const v of Object.values(wezel)) {
      if (Array.isArray(v)) v.forEach(odwiedz); else if (v && typeof v === 'object') odwiedz(v);
    }
  })(drzewo);
  if (znalezione.length !== 1) throw new Error('Niejednoznaczna funkcja: ' + nazwa);
  return ZRODLO.slice(...znalezione[0].range);
}
const stala = (nazwa) => new RegExp(nazwa + " = ('[^']*'|\\d+)").exec(ZRODLO)[1];

class Element {
  constructor(tag) { this.tagName = tag.toUpperCase(); this.children = []; this.listeners = {}; this.parent = null; }
  appendChild(c) { c.parent = this; this.children.push(c); return c; }
  remove() { if (this.parent) { this.parent.children = this.parent.children.filter((x) => x !== this); this.parent = null; } }
  addEventListener(t, f) { (this.listeners[t] ||= []).push(f); }
  emit(t) { (this.listeners[t] || []).forEach((f) => f({ type: t })); }
}
function srodowisko({ punkty = true } = {}) {
  const head = new Element('head'), timery = [];
  const d = { head, documentElement: new Element('html'), createElement: (t) => new Element(t) };
  const w = {
    setTimeout: (f, ms) => { timery.push({ f, ms }); return timery.length; },
    clearTimeout: (i) => { if (timery[i - 1]) timery[i - 1].f = null; },
  };
  const loadGhPoints = vi.fn(() => Promise.resolve(punkty));
  const kontekst = vm.createContext({ w, d, Promise, ghWydanieLoading: null, loadGhPoints,
    GH_WYDANIE_SRC: eval(stala('GH_WYDANIE_SRC')), GH_WYDANIE_UI_SRC: eval(stala('GH_WYDANIE_UI_SRC')),
    GH_WYDANIE_VERSION: Number(stala('GH_WYDANIE_VERSION')) });
  for (const nazwa of ['ghWydanieApi', 'loadScript', 'loadGhWydanie']) vm.runInContext(funkcja(nazwa), kontekst);
  const skrypty = () => head.children.filter((c) => c.tagName === 'SCRIPT');
  return { w, kontekst, timery, skrypty, loadGhPoints };
}
const czekaj = () => new Promise((r) => { setTimeout(r, 0); });

describe('Karta ładuje blok „Dawka i wydanie leku” na żądanie', () => {
  it('adresy z ?v= w napisach JS (paczka wizyt i strażnik precache je widzą); oczekiwana wersja widoku 1', () => {
    expect(eval(stala('GH_WYDANIE_SRC'))).toBe('vilda_gh_wydanie.js?v=1');
    expect(eval(stala('GH_WYDANIE_UI_SRC'))).toBe('vilda_gh_wydanie_karta.js?v=2');
    expect(Number(stala('GH_WYDANIE_VERSION'))).toBe(1);
    const w = { document: { readyState: 'complete', addEventListener() {} }, addEventListener() {} };
    for (const plik of ['vilda_gh_wydanie.js', 'vilda_gh_wydanie_karta.js']) loadBrowserScript(plik, w);
    expect(w.VildaGhWydanie.wersja).toBe(1);
    expect(w.VildaGhWydanieKarta.wersja).toBe(1);
  });

  it('kolejność: moduł punktów → model → widok; jedna obietnica; po load widoku blok gotowy', async () => {
    const { w, kontekst, skrypty, loadGhPoints } = srodowisko();
    const a = kontekst.loadGhWydanie(), b = kontekst.loadGhWydanie();
    expect(a).toBe(b);
    await czekaj();
    expect(loadGhPoints).toHaveBeenCalledTimes(1);
    expect(skrypty().map((s) => s.src)).toEqual(['vilda_gh_wydanie.js?v=1']);
    expect(skrypty()[0].async).toBe(false);
    w.VildaGhWydanie = { wersja: 1 };
    skrypty()[0].emit('load');
    await czekaj();
    expect(skrypty().map((s) => s.src)).toEqual(['vilda_gh_wydanie.js?v=1', 'vilda_gh_wydanie_karta.js?v=2']);
    w.VildaGhWydanieKarta = { wersja: 1, renderInto() {} };
    skrypty()[1].emit('load');
    await expect(a).resolves.toBe(true);
    expect(kontekst.ghWydanieApi()).toBe(w.VildaGhWydanieKarta);
  });

  it('bez modułu punktów nic się nie wczytuje; błąd skryptu usuwa go i pozwala ponowić', async () => {
    const bez = srodowisko({ punkty: false });
    await expect(bez.kontekst.loadGhWydanie()).resolves.toBe(false);
    expect(bez.skrypty()).toHaveLength(0);

    const { w, kontekst, skrypty } = srodowisko();
    const a = kontekst.loadGhWydanie();
    await czekaj();
    skrypty()[0].emit('error');
    await expect(a).resolves.toBe(false);
    expect(skrypty()).toHaveLength(0);
    const b = kontekst.loadGhWydanie();
    expect(b).not.toBe(a);
    await czekaj();
    w.VildaGhWydanie = { wersja: 1 };
    skrypty()[0].emit('load');
    await czekaj();
    w.VildaGhWydanieKarta = { wersja: 1, renderInto() {} };
    skrypty()[1].emit('load');
    await expect(b).resolves.toBe(true);
  });

  it('limit 15 s usuwa skrypt; widok innej wersji nie jest używany (Karta prosi o odświeżenie)', async () => {
    const { w, kontekst, timery, skrypty } = srodowisko();
    const a = kontekst.loadGhWydanie();
    await czekaj();
    expect(timery.at(-1).ms).toBe(15000);
    timery.at(-1).f();
    await expect(a).resolves.toBe(false);
    expect(skrypty()).toHaveLength(0);
    w.VildaGhWydanie = { wersja: 1 };
    w.VildaGhWydanieKarta = { wersja: 2, renderInto() {} };
    expect(kontekst.ghWydanieApi()).toBeNull();
    await expect(kontekst.loadGhWydanie()).resolves.toBe(false);
  });
});

// ---------- model: punkt z obliczenia (E3) i wizyta kontrolna ----------
const PLIKI = ['vilda_gh_opakowania_dane.js', 'vilda_gh_dawka_dane.js', 'vilda_gh_dawka.js', 'vilda_gh_punkty.js',
  'vilda_trajectory_analysis.js', 'vilda_gh_programy_dane.js', 'vilda_gh_punkt_z_wiersza.js', 'vilda_bone_age.js'];
function okno({ wydanie = true } = {}) {
  const w = {
    document: { readyState: 'complete', getElementById: () => null, querySelector: () => null, addEventListener() {} },
    addEventListener() {},
  };
  for (const plik of PLIKI) loadBrowserScript(plik, w);
  if (wydanie) loadBrowserScript('vilda_gh_wydanie.js', w);
  loadBrowserScript('vilda_gh_punkty_karta.js', w);
  return w;
}
const w = okno(), M = w.VildaGhPunktyKarta.model, W = w.VildaGhWydanie;
const punkt = (id, type, ageYears, ageMonths, weight, height, mgPerDay, extra = {}) => ({ id, type, ageYears, ageMonths, weight,
  height, boneAge: null, dose: mgPerDay / weight, doseUnit: 'mg/kg/d', drug: 'Omnitrope 10 mg', program: 'SNP', igf1: null,
  igf1Unit: 'ng/mL', igf1DaysSinceDose: null, doseAbs: mgPerDay, ...extra });
const KURS = [punkt('fikc-w1', 'start', 9, 3, 26, 130, 0.8), punkt('fikc-w2', 'continue', 10, 3, 29, 136, 0.9),
  punkt('fikc-w3', 'continue', 12, 3, 38, 149, 1.1)];
const obliczenie = (extra = {}) => ({ version: 1, program: 'SNP', drug: 'Omnitrope 10 mg', schedule: 'dobowy', doseText: '1,4 mg/d',
  weightKg: 47.6, perDayMg: 1.4, perWeekMg: 9.8, mgKgDay: 1.4 / 47.6, mgKgWeek: 9.8 / 47.6, days: 90,
  supplyText: '≈ 126 mg → wkładów: 13; opakowań: 3 (po 5 wkładów)', ...extra });

describe('E3: Kontynuacja z obliczenia wizyty', () => {
  it('program, preparat i dawka z obliczenia (bez obliczenia — jak dotąd z ostatniego punktu kursu)', () => {
    expect(M.domyslneFormularza(KURS, 'continue')).toMatchObject({ preparat: 'Omnitrope 10 mg', podawana: 1.1 });
    expect(M.domyslneFormularza(KURS, 'continue', obliczenie())).toEqual({ program: 'SNP', preparat: 'Omnitrope 10 mg',
      podawana: 1.4, ostatni: KURS[2], powodPustej: null, zObliczenia: true });
    expect(M.domyslneFormularza(KURS, 'continue', obliczenie({ drug: 'Genotropin 12 mg', perDayMg: 1.3 })))
      .toMatchObject({ preparat: 'Genotropin 12 mg', podawana: 1.3, zObliczenia: true });
  });
  it('Ngenla: dawka tygodniowa; Increlex: dawka na podanie (połowa dobowej)', () => {
    expect(M.domyslneFormularza(KURS, 'continue', obliczenie({ drug: 'Ngenla 60 mg', schedule: 'tygodniowy', perWeekMg: 20,
      perDayMg: 20 / 7 }))).toMatchObject({ preparat: 'Ngenla 60 mg', podawana: 20 });
    const igf = [punkt('fikc-i1', 'start', 9, 0, 27, 130, 1.6, { drug: 'Increlex 40 mg', program: 'IGF-1' })];
    expect(M.domyslneFormularza(igf, 'continue', obliczenie({ program: 'IGF-1', drug: 'Increlex 40 mg', schedule: 'naPodanie',
      perDayMg: 2.4 }))).toMatchObject({ program: 'IGF-1', preparat: 'Increlex 40 mg', podawana: 1.2 });
  });
  it('obliczenie nie pasuje (inny program, preparat spoza programu, inny schemat, wersja) albo inny rodzaj → bez obliczenia', () => {
    const bez = M.domyslneFormularza(KURS, 'continue');
    for (const zle of [obliczenie({ program: 'XYZ' }), obliczenie({ drug: 'Increlex 40 mg' }), obliczenie({ schedule: 'tygodniowy' }),
      obliczenie({ version: 2 }), null, 'tekst']) {
      expect(M.domyslneFormularza(KURS, 'continue', zle)).toEqual(bez);
    }
    expect(M.domyslneFormularza(KURS, 'end', obliczenie()).podawana).toBe(1.1);
    expect(M.domyslneFormularza(KURS, 'start', obliczenie()).podawana).toBeNull();
  });
  it('bez modelu bloku (vilda_gh_wydanie.js) Kontynuacja jak dotąd', () => {
    const x = okno({ wydanie: false });
    expect(x.VildaGhPunktyKarta.model.domyslneFormularza(KURS, 'continue', obliczenie()))
      .toMatchObject({ podawana: 1.1, powodPustej: null });
    expect(x.VildaGhPunktyKarta.model.domyslneFormularza(KURS, 'continue', obliczenie()).zObliczenia).toBeUndefined();
  });
  it('programPozaEdycji w modelu: program i preparat bieżącego kursu (źródło preparatu bloku)', () => {
    expect(M.programPozaEdycji(KURS)).toMatchObject({ program: 'SNP', lek: 'Omnitrope 10 mg' });
  });
});

describe('„Zaplanuj kontrolę”: dane wizyty kontrolnej', () => {
  const stan = (masa, mgKg) => {
    const s = W.nowy({ program: 'SNP', lek: 'Omnitrope 10 mg', masa });
    W.wpisz(s, 'kg', String(mgKg), true);
    W.przelicz(s);
    return s;
  };
  const pomiar = { age: '13', ageMonths: '5', height: '160.4', weight: '47.6' };
  // P-GH-KONTROLA-DOWIAZANIE (decyzja właściciela 2026-12-09, pytanie 13, makieta P1): ta sama dawka na kg nie wystarcza —
  // punkt musi mieć też tę samą masę i dawkę w mg/d.
  it('ostatni punkt z tą samą dawką na kg, ale inną masą i mg/d (1,1 mg/d przy 38 kg) → wizyta z obliczenia bez punktu', () => {
    const s = stan(47.6, 0.029);
    expect(s.obliczenie.mgKgDay.toFixed(3)).toBe(KURS[2].dose.toFixed(3));
    expect(W.wizytaKontrolna(s, pomiar, KURS)).toMatchObject({ ghPointId: null, pointType: null, weight: 47.6, height: 160.4,
      ageMonths: 161, mgDay: expect.closeTo(1.4, 9) });
  });
  it('ostatni punkt zgodny z obliczeniem (preparat, program, dawka na kg, masa, mg/d) → wizyta linkuje punkt', () => {
    const s = stan(47.6, 0.029);
    const kurs = [...KURS, punkt('fikc-w4', 'continue', 13, 5, 47.6, 160.4, 1.4)];
    expect(W.wizytaKontrolna(s, pomiar, kurs)).toMatchObject({ ghPointId: 'fikc-w4', pointType: 'continue', mgDay: 1.4, weight: 47.6 });
    // Masa inna o 0,1 kg albo dawka inna o 0,1 mg/d — już bez punktu.
    expect(W.wizytaKontrolna(s, pomiar, [...KURS, punkt('fikc-w5', 'continue', 13, 5, 47.7, 160.4, 1.4)]).ghPointId).toBeNull();
    expect(W.wizytaKontrolna(s, pomiar, [...KURS, punkt('fikc-w6', 'continue', 13, 5, 47.6, 160.4, 1.38)]).ghPointId).toBeNull();
  });
  it('inna dawka → wizyta z obliczenia bez punktu (pomiar tej wizyty); bez kompletu pomiaru → null', () => {
    const s = stan(47.6, 0.025);
    expect(W.wizytaKontrolna(s, pomiar, KURS)).toMatchObject({ ghPointId: null, pointType: null, drug: 'Omnitrope 10 mg',
      program: 'SNP', weight: 47.6, height: 160.4, ageMonths: 161, mgDay: expect.closeTo(1.2, 9) });
    expect(W.wizytaKontrolna(s, { ...pomiar, height: '' }, KURS)).toBeNull();
    expect(W.wizytaKontrolna(s, { ...pomiar, age: '', ageMonths: '' }, [])).toBeNull();
  });
  it('bez obliczenia albo bez modułu Terminarza → null', () => {
    expect(W.wizytaKontrolna(W.nowy({ program: 'SNP', lek: 'Omnitrope 10 mg', masa: null }), pomiar, KURS)).toBeNull();
    expect(W.wizytaKontrolna(null, pomiar, KURS)).toBeNull();
  });
  it('Increlex: dawka na podanie w Terminarzu (fmtNaPodanie), inne preparaty — null', () => {
    expect(typeof W.fmtNaPodanie('Increlex 40 mg')).toBe('function');
    expect(W.fmtNaPodanie('Omnitrope 10 mg')).toBeNull();
  });
});
