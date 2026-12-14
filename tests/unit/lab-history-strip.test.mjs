import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';
import { atrapaDokumentu, teksty } from '../support/atrapa-dom-lekka.mjs';

// LAB-HISTORIA PR3: pasek „Poprzednie wyniki pacjenta” (lab_history_strip.js) w przeliczniku jednostek —
// produkcyjny moduł z autostartem na atrapie strony, z prawdziwym modelem (vilda_lab_history.js), prawdziwym
// konwerterem i prawdziwym parserem normy wpisu (Dl z vilda_auth_ui.js). Sejf, sesja i powłoka są atrapami.
// Dane wyłącznie FIKCYJNE. Zegar: 17.06.2026 (tylko Date; timery prawdziwe).
const auth = readFileSync(new URL('../../vilda_auth_ui.js', import.meta.url), 'utf8');
const between = (from, to) => auth.slice(auth.indexOf(from), auth.indexOf(to, auth.indexOf(from)));
const Dl = new Function(`${between('function Dl(', 'function Ol(')};return Dl;`)();

const PID = 'fikcyjny-pacjent-a';
const PID_B = 'fikcyjny-pacjent-b';
const nota = (pid, id, date, lab, extra = {}) => ({ id, patientId: pid, title: `Fikcyjny ${id}`, body: '', category: 'wynik-badania', clinicalDateISO: date, labResult: lab, ...extra });
const punkt = (note, extra = {}) => ({ noteId: note.id, dateISO: note.clinicalDateISO, valueNum: note.labResult.valueNum, unit: note.labResult.unit, ...extra });
const tsh = (pid, id, date, value, unit, extra = {}, lab = {}) => nota(pid, id, date,
  { test: 'TSH (tyreotropina)', testKey: 'tsh', value: String(value).replace('.', ','), valueNum: value, unit, ...lab }, extra);

function daneA() {
  const notes = [
    tsh(PID, 'tsh-1', '2025-11-05', 0.01, 'μIU/mL', {}, { norm: '0,27–4,2 μIU/mL' }),
    tsh(PID, 'tsh-2', '2026-01-14', 0.01, 'mIU/L', { body: 'rozpoznanie' }, { norm: '0,27–4,2 mIU/L' }),
    tsh(PID, 'tsh-3', '2026-02-25', 0.02, 'mIU/L', { body: '= 0,02 mIU/L\nredukcja do 20 mg\nNorma: 0,27–4,2 mIU/L', linkedAgeMonths: 143 }, { norm: '0,27–4,2 mIU/L' }),
    tsh(PID, 'tsh-4', '2026-03-18', 0.04, 'μIU/mL', {}, { norm: '0,27–4,2 μIU/mL' }),
    tsh(PID, 'tsh-5', '2026-04-08', 0.05, 'mIU/L', {}, { norm: '0,27–4,2 mIU/L' }),
    tsh(PID, 'tsh-6', '2026-06-02', 0.12, 'mIU/L', { body: 'kontrola po redukcji' }, { norm: '0,27–4,2 mIU/L' }),
    nota(PID, 'tsh-7', '2026-05-12', { test: 'TSH (tyreotropina)', testKey: 'tsh', value: '<0,01 mIU/L', unit: 'mIU/L' }),
  ];
  const series = [{ testKey: 'tsh', test: 'TSH (tyreotropina)', points: notes.filter((n) => n.labResult.valueNum != null).map((n) => punkt(n, n.linkedAgeMonths ? { ageMonths: n.linkedAgeMonths } : {})) }];
  return { notes, series, patient: { patientId: PID, header: { name: 'Fikcyjna Anna' } } };
}
function daneB() {
  const notes = [tsh(PID_B, 'b-tsh-1', '2026-05-20', 3.1, 'mIU/L')];
  return { notes, series: [{ testKey: 'tsh', test: 'TSH (tyreotropina)', points: notes.map((n) => punkt(n)) }], patient: { patientId: PID_B, header: { name: 'Fikcyjny Bartek' } } };
}

function sejf(opcje = {}) {
  const pacjenci = { [PID]: daneA(), [PID_B]: daneB() };
  const nasluchy = [], blokady = [];
  const vault = {
    odczyty: 0, odblokowany: true,
    isUnlocked: () => vault.odblokowany,
    listPatientLabSeries: async (pid) => {
      vault.odczyty += 1;
      if (opcje.opoznienie) await opcje.opoznienie(pid, vault.odczyty);
      return structuredClone(pacjenci[pid] ? pacjenci[pid].series : []);
    },
    listPatientNotesForPatient: async (pid) => structuredClone(pacjenci[pid] ? pacjenci[pid].notes : []),
    getPatient: async (pid) => structuredClone(pacjenci[pid] ? pacjenci[pid].patient : null),
    getPatientNote: async (id) => structuredClone(Object.values(pacjenci).flatMap((p) => p.notes).find((n) => n.id === id) || null),
    onPatientNoteChanged: (fn) => nasluchy.push(fn),
    onLock: (fn) => blokady.push(fn),
    dodaj: (pid, note, extra = {}) => { pacjenci[pid].notes.push(note); if (note.labResult.valueNum != null) pacjenci[pid].series[0].points.push(punkt(note, extra)); },
    zmiana: (zdarzenie) => nasluchy.forEach((fn) => fn(zdarzenie)),
    zablokuj: () => { vault.odblokowany = false; blokady.forEach((fn) => fn()); },
  };
  return vault;
}

function pole(doc, parent, tag, id, wartosc = '') {
  const el = parent.appendChild(doc.createElement(tag));
  el.id = id;
  el.value = wartosc;
  return el;
}

function strona(opcje = {}) {
  const doc = atrapaDokumentu();
  const karta = doc.body.appendChild(doc.createElement('div'));
  const pola = {
    substancja: pole(doc, karta, 'input', 'labSubstance', 'TSH (tyreotropina)'),
    wartosc: pole(doc, karta, 'input', 'labValue', opcje.wartosc ?? '0,38'),
    jednostka: pole(doc, karta, 'select', 'labUnit', opcje.jednostka ?? 'mIU/L'),
  };
  const sekcja = pole(doc, karta, 'div', 'labResultSection');
  sekcja.className = opcje.wartosc === '' ? 'lab-result-section is-empty' : 'lab-result-section';
  pole(doc, sekcja, 'div', 'labResultBig');
  const amh = pole(doc, karta, 'div', 'labAmhAgeReference');
  const pamiec = new Map([['vildaCurrentPatientId', opcje.pid === undefined ? PID : opcje.pid]].filter(([, v]) => v));
  const okno = new Map();
  const stan = { substancja: opcje.substancja === undefined ? 'tsh' : opcje.substancja, pacjent: opcje.bezPacjenta ? null : { name: 'Fikcyjna Anna' } };
  const win = {
    document: doc, setTimeout, clearTimeout,
    sessionStorage: { getItem: (k) => (pamiec.has(k) ? pamiec.get(k) : null), setItem: (k, v) => pamiec.set(k, String(v)) },
    addEventListener: (typ, fn) => { if (!okno.has(typ)) okno.set(typ, []); okno.get(typ).push(fn); },
    zdarzenie: (typ, dane = {}) => (okno.get(typ) || []).forEach((fn) => fn({ type: typ, ...dane })),
    VildaSession: { getPatient: () => stan.pacjent, ensureAuthLoaded: vi.fn(async () => true) },
    VildaVault: opcje.vault || sejf(),
    VildaLabConverterRuntime: { getSubstanceId: () => stan.substancja },
    __vildaLabTrend: { parseNorm: Dl },
  };
  win.parent = win;
  for (const plik of ['lab_units_data.js', 'lab_unit_converter.js', 'vilda_lab_range_snapshot.js', 'vilda_lab_history.js', 'lab_history_strip.js']) loadBrowserScript(plik, win);
  return { doc, win, pola, sekcja, amh, karta, pamiec, stan };
}

const pasek = (env) => env.doc.getElementById('labHistoryStrip');
const txt = (el) => (el ? el.textContent.replace(/\u00a0/g, ' ') : null);
const widoczny = (env) => vi.waitFor(() => {
  const el = pasek(env);
  expect(el && el.classList.contains('is-on')).toBe(true);
  expect(el.querySelector('.lab-strip-title')).not.toBeNull();
}, { timeout: 2000 });
const ukryty = (env) => vi.waitFor(() => {
  const el = pasek(env);
  expect(!el || !el.classList.contains('is-on')).toBe(true);
  if (el) expect(el.children.length).toBe(0);
}, { timeout: 2000 });
const czekaj = (ms) => new Promise((r) => { setTimeout(r, ms); });
const txtS = (s) => s.replace(/\u00a0/g, ' ');
const odswiez = (env) => { env.win.VildaLabHistoryStrip.refresh(); };

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 5, 17, 12));
});
afterEach(() => { vi.useRealTimers(); });

describe('pasek „Poprzednie wyniki”: zawartość z zapisu', () => {
  it('nagłówek, pozycja za sekcją wyniku, 5 ostatnich chipów, strzałka tylko z normy wpisu, chip przeliczony bez strzałki', async () => {
    const env = strona();
    await widoczny(env);
    const el = pasek(env);
    // Za sekcją wyniku (i za wierszem przypięcia, gdy jest), przed sekcjami hormonów.
    expect(env.karta.children.indexOf(el)).toBe(env.karta.children.indexOf(env.sekcja) + 1);
    expect(env.karta.children.indexOf(env.amh)).toBe(env.karta.children.indexOf(el) + 1);
    expect(el.getAttribute('aria-label')).toBe('Poprzednie wyniki pacjenta: TSH');
    expect(txt(el.querySelector('.lab-strip-title'))).toBe('Poprzednie wyniki pacjenta · TSH · w mIU/L');
    // LAB-HISTORIA 6.39: nagłówek bez podpisu z nazwiskiem i liczbą wyników — tytuł i odnośnik do karty w jednej linii.
    expect(el.querySelector('.lab-strip-head').children.map((c) => c.className)).toEqual(['lab-strip-title', 'lab-strip-link']);
    expect(teksty(el, 'button.lab-strip-link')).toEqual(['Badania w karcie →']);
    expect(teksty(el, '.lab-strip-more')).toEqual(['+2 wcześniejsze']);
    const chipy = el.querySelectorAll('button.lab-strip-chip[data-note-id]');
    expect(chipy.map((c) => c.getAttribute('data-note-id'))).toEqual(['tsh-3', 'tsh-4', 'tsh-5', 'tsh-7', 'tsh-6']);
    expect(chipy.map((c) => txt(c))).toEqual(['25.02.260,02↓', '18.03.260,04', '08.04.260,05↓', '12.05.26<0,01', '02.06.260,12↓']);
    // Zapis w μIU/mL przeliczony na jednostkę formularza: bez strzałki z normy zapisanej w innej jednostce (K26).
    expect(chipy[1].querySelector('.lab-strip-flag')).toBeNull();
    expect(txtS(chipy[1].getAttribute('title'))).toBe('zapisano: 0,04 μIU/mL · norma z wpisu: 0,27–4,2 μIU/mL');
    expect(chipy[0].querySelector('.lab-strip-flag').getAttribute('aria-label')).toBe('poniżej normy z wpisu');
    // Chip „teraz” bez dopisku „niezapisany” (czy wynik jest w karcie, mówi wiersz przypięcia, 6.39).
    expect(txt(el.querySelector('.lab-strip-now'))).toBe('teraz0,38');
    expect(el.querySelector('.lab-strip-now').getAttribute('title')).toBe('bieżący wynik z formularza, bez daty');
    // Bez linii różnicy, panelu szczegółów, przycisku wykresu i stopki: nagłówek, chipy, wykres (6.39).
    expect(el.querySelector('.lab-strip-diff')).toBeNull();
    expect(el.children.map((c) => c.className)).toEqual(['lab-strip-head', 'lab-strip-chips', 'lab-strip-chart']);
    // Telefon: piąty chip zostałby sam w rzędzie siatki przed „teraz” — wypełnia rząd.
    expect(el.querySelectorAll('button.lab-strip-chip.is-wide').map((c) => c.getAttribute('data-note-id'))).toEqual(['tsh-6']);
    // Rozwinięcie wcześniejszych wyników.
    el.querySelector('.lab-strip-more').click();
    expect(pasek(env).querySelectorAll('button.lab-strip-chip[data-note-id]')).toHaveLength(7);
    expect(teksty(pasek(env), '.lab-strip-more')).toEqual(['zwiń wcześniejsze']);
    // Siedem chipów za „zwiń” (pełny rząd): siódmy sam w rzędzie.
    expect(pasek(env).querySelectorAll('button.lab-strip-chip.is-wide').map((c) => c.getAttribute('data-note-id'))).toEqual(['tsh-6']);
  });

  it('zmiana jednostki formularza: wszystkie wyniki przeliczone, żadnej strzałki (K26), nagłówek w nowej jednostce', async () => {
    const env = strona({ jednostka: 'μIU/mL' });
    await widoczny(env);
    const el = pasek(env);
    expect(txt(el.querySelector('.lab-strip-title'))).toBe('Poprzednie wyniki pacjenta · TSH · w μIU/mL');
    // tsh-4 zapisany w μIU/mL nie jest przeliczany, więc jego norma wpisu daje strzałkę; reszta przeliczona — bez.
    const flagi = el.querySelectorAll('button.lab-strip-chip[data-note-id]').map((c) => [c.getAttribute('data-note-id'), !!c.querySelector('.lab-strip-flag')]);
    expect(flagi).toEqual([['tsh-3', false], ['tsh-4', true], ['tsh-5', false], ['tsh-7', false], ['tsh-6', false]]);
    env.pola.jednostka.value = 'mU/L';
    odswiez(env);
    await vi.waitFor(() => expect(txt(pasek(env).querySelector('.lab-strip-title'))).toBe('Poprzednie wyniki pacjenta · TSH · w mU/L'));
    expect(pasek(env).querySelectorAll('.lab-strip-flag')).toHaveLength(0);
  });

  // LAB-HISTORIA 6.39: bez panelu szczegółów — klik chipu tylko zaznacza chip i jego punkt; norma wpisu i komentarz
  // są w podpowiedzi chipu, pełny wpis w karcie („Badania w karcie →”).
  it('klik chipa: zaznaczenie chipu i punktu bez panelu szczegółów; norma wpisu i komentarz bez linii aplikacji w podpowiedzi; drugi klik odznacza', async () => {
    const env = strona();
    await widoczny(env);
    pasek(env).querySelector('button.lab-strip-chip[data-note-id="tsh-3"]').click();
    const el = pasek(env);
    expect(el.querySelector('button.lab-strip-chip[data-note-id="tsh-3"]').getAttribute('aria-pressed')).toBe('true');
    expect(el.querySelector('.lab-strip-detail')).toBeNull();
    const podpowiedz = txtS(el.querySelector('button.lab-strip-chip[data-note-id="tsh-3"]').getAttribute('title'));
    expect(podpowiedz).toBe('zapisano: 0,02 mIU/L · norma z wpisu: 0,27–4,2 mIU/L · komentarz: redukcja do 20 mg');
    expect(podpowiedz).not.toMatch(/= 0,02|Norma:/);
    expect(teksty(el, 'button.lab-strip-link')).toEqual(['Badania w karcie →']);
    // Punkt wybrany w chipach jest wyróżniony na wykresie.
    expect(el.querySelectorAll('g.lab-strip-pt.is-selected').map((g) => g.getAttribute('data-note-id'))).toEqual(['tsh-3']);
    el.querySelector('button.lab-strip-chip[data-note-id="tsh-3"]').click();
    expect(pasek(env).querySelector('button.lab-strip-chip[data-note-id="tsh-3"]').getAttribute('aria-pressed')).toBe('false');
    expect(pasek(env).querySelectorAll('g.lab-strip-pt.is-selected')).toHaveLength(0);
  });

  it('wynik przeliczony i wynik z operatorem w podpowiedzi chipu: wartość jak zapisano, opis bez porównania', async () => {
    const env = strona();
    await widoczny(env);
    const chip = (id) => pasek(env).querySelector(`button.lab-strip-chip[data-note-id="${id}"]`);
    // Przeliczony: chip w jednostce nagłówka (mIU/L), zapis w jednostce wpisu; punkt z obwódką przeliczenia.
    expect(txt(chip('tsh-4').querySelector('.lab-strip-chip-v'))).toBe('0,04');
    expect(txtS(chip('tsh-4').getAttribute('title'))).toContain('zapisano: 0,04 μIU/mL');
    expect(pasek(env).querySelectorAll('g.lab-strip-pt[data-note-id="tsh-4"] circle.lab-strip-dot.is-conv')).toHaveLength(1);
    expect(pasek(env).querySelectorAll('g.lab-strip-pt[data-note-id="tsh-5"] circle.lab-strip-dot.is-conv')).toHaveLength(0);
    expect(txtS(chip('tsh-7').getAttribute('title'))).toBe('wynik tekstowy — jak zapisano, bez porównania · zapisano: <0,01 mIU/L');
  });

  it('podpowiedzi pozostałych rodzajów wpisu: termin zlecenia, jednostka nierozpoznana, ocena do ponownej oceny i niedostępna', async () => {
    const vault = sejf();
    vault.dodaj(PID, tsh(PID, 'tsh-t', null, 0.09, 'mIU/L', { dueDateISO: '2026-06-05' }), { dateISO: '2026-06-05' });
    vault.dodaj(PID, tsh(PID, 'tsh-u', '2026-06-08', 1.5, 'jedn./ml'));
    vault.dodaj(PID, tsh(PID, 'tsh-i', '2026-06-10', 0.2, 'mIU/L'),
      { assessment: { schemaVersion: 1, status: 'invalidated', reasonCodes: ['result_or_clinical_date_changed'], evaluation: null } });
    vault.dodaj(PID, tsh(PID, 'tsh-n', '2026-06-12', 0.3, 'mIU/L'),
      { assessment: { schemaVersion: 1, status: 'unavailable', reasonCodes: ['snapshot_helper_unavailable'], evaluation: null } });
    const env = strona({ vault });
    await widoczny(env);
    pasek(env).querySelector('.lab-strip-more').click();
    const chip = (id) => pasek(env).querySelector(`button.lab-strip-chip[data-note-id="${id}"]`);
    const tytul = (id) => txtS(chip(id).getAttribute('title'));
    expect(txt(chip('tsh-t').querySelector('.lab-strip-chip-d'))).toBe('termin 05.06.26');
    expect(tytul('tsh-t')).toBe('termin zlecenia (brak daty badania) · zapisano: 0,09 mIU/L');
    expect(tytul('tsh-u')).toBe('jednostka nierozpoznana albo brak jednostki — wynik jak zapisano, bez porównania · zapisano: 1,5 jedn./ml');
    expect(tytul('tsh-i')).toBe('zapisano: 0,2 mIU/L · wymaga ponownej oceny (zmieniono wynik lub datę badania)');
    expect(tytul('tsh-n')).toBe('zapisano: 0,3 mIU/L · ocena niedostępna');
    // Żadna podpowiedź bez „undefined”/„null” i bez podwójnych separatorów.
    const wszystkie = pasek(env).querySelectorAll('button.lab-strip-chip[data-note-id]').map((c) => txtS(c.getAttribute('title')));
    expect(wszystkie.filter((t) => /undefined|null| · · |^ · | · $/.test(t))).toEqual([]);
  });

  it('bez wartości w formularzu: bez chipa „teraz”, bez linii różnicy, wykres bez pasa „teraz”', async () => {
    const env = strona({ wartosc: '' });
    await widoczny(env);
    const el = pasek(env);
    expect(el.querySelector('.lab-strip-now')).toBeNull();
    expect(el.querySelector('.lab-strip-diff')).toBeNull();
    expect(el.querySelector('.lab-strip-lane')).toBeNull();
    expect(el.children.map((c) => c.className)).toEqual(['lab-strip-head', 'lab-strip-chips', 'lab-strip-chart']);
  });
});

describe('pasek: wykres lekkiego renderera (decyzje 6.21, 6.22)', () => {
  it('wartość przy każdym punkcie bez strzałek, kreski do osi, bieżący wynik w osobnym pasie bez daty, bez pasma norm', async () => {
    const env = strona();
    await widoczny(env);
    const svg = pasek(env).querySelector('svg.lab-strip-svg');
    expect(svg).not.toBeNull();
    expect(svg.getAttribute('viewBox')).toBe('0 0 660 200');
    // Sześć wyników liczbowych; „<0,01” (tekstowy) poza wykresem, bez zera.
    expect(svg.querySelectorAll('g.lab-strip-pt').map((g) => g.getAttribute('data-note-id'))).toEqual(['tsh-1', 'tsh-2', 'tsh-3', 'tsh-4', 'tsh-5', 'tsh-6']);
    expect(svg.querySelectorAll('circle.lab-strip-dot.is-conv')).toHaveLength(2);
    expect(svg.querySelectorAll('line.lab-strip-drop')).toHaveLength(7);
    const wartosci = teksty(svg, 'text.lab-strip-val');
    expect(wartosci.every((t) => !/[↑↓]/.test(t))).toBe(true);
    expect(wartosci).toContain('0,12');
    expect(wartosci).toContain('0,38');
    expect(teksty(svg, 'text.lab-strip-now-label')).toEqual(['teraz']);
    expect(teksty(svg, 'text.lab-strip-now-sub')).toEqual(['bez daty']);
    expect(svg.querySelectorAll('rect.lab-strip-lane')).toHaveLength(1);
    expect(svg.getAttribute('aria-label')).toMatch(/^Poprzednie wyniki pacjenta, TSH w mIU\/L, bez pasma norm: 05\.11\.25 0,01; .*; bieżący, niezapisany wynik 0,38 w osobnym pasie bez daty$/);
    // Linia łączy tylko zapisane wyniki (sześć punktów); bieżący wynik nie jest z nią połączony.
    expect(svg.querySelector('polyline.lab-strip-line').getAttribute('points').split(' ')).toHaveLength(6);
    // Bez objaśnienia pod wykresem i bez pionowego podpisu jednostki: jednostka jest w nagłówku paska (6.39).
    expect(pasek(env).querySelector('.lab-strip-chart-note')).toBeNull();
    expect(svg.querySelectorAll('text.lab-strip-unit')).toHaveLength(0);
  });

  it('wykres zawsze widoczny, bez „Ukryj wykres” (6.39); klik punktu zaznacza punkt i jego chip, bez panelu szczegółów', async () => {
    const env = strona();
    await widoczny(env);
    expect(pasek(env).querySelector('button.lab-strip-toggle')).toBeNull();
    // Jedyny przycisk poza chipami to odnośnik do karty.
    expect(pasek(env).querySelectorAll('button').map((b) => b.className).filter((c) => !/lab-strip-chip/.test(c))).toEqual(['lab-strip-link']);
    expect(pasek(env).querySelector('#labHistoryStripChart').hidden).not.toBe(true);
    expect(pasek(env).querySelector('#labHistoryStripChart svg.lab-strip-svg')).not.toBeNull();
    pasek(env).querySelector('g.lab-strip-pt[data-note-id="tsh-6"]').click();
    expect(pasek(env).querySelector('button.lab-strip-chip[data-note-id="tsh-6"]').getAttribute('aria-pressed')).toBe('true');
    expect(pasek(env).querySelectorAll('g.lab-strip-pt.is-selected').map((g) => g.getAttribute('data-note-id'))).toEqual(['tsh-6']);
    expect(pasek(env).querySelector('.lab-strip-detail')).toBeNull();
  });

  it('układ: oś od zera z krokiem 1–2–2,5–5, punkty po dacie, pas „teraz” po prawej', () => {
    const { _internal: w } = loadStrip();
    expect([0.38, 17.8, 2.4, 1, 0.012, 250].map(w.niceStep)).toEqual([0.1, 5, 1, 0.25, 0.005, 100]);
    const punkty = [['2026-04-14', 0.01], ['2026-05-26', 0.02], ['2026-07-07', 0.05], ['2026-09-02', 0.12]].map(([d, v], i) => ({ noteId: `p${i}`, dateISO: d, v }));
    const L = w.chartLayout(punkty, 0.38, 0);
    expect(L.ticks.map((t) => t.value)).toEqual([0, 0.1, 0.2, 0.3, 0.4]);
    expect(L.ticks[0].y).toBe(L.axisY);
    expect(L.points[0].x).toBe(L.plotLeft);
    expect(L.points[3].x).toBe(L.plotRight);
    expect(L.now.x).toBeGreaterThan(L.now.sepX);
    expect(L.now.sepX).toBeGreaterThan(L.plotRight);
    expect(L.points.every((p, i) => i === 0 || p.y < L.points[i - 1].y)).toBe(true);
    const jeden = w.chartLayout([punkty[0]], null, 0);
    expect(jeden.points[0].x).toBe((jeden.plotLeft + jeden.plotRight) / 2);
    expect(jeden.dateLabels.map((d) => d.index)).toEqual([0]);
  });

  it('telefon (320–390 px): najwyżej trzy daty, prostokąty etykiet bez nakładania; desktop: bez nakładania', () => {
    const { _internal: w } = loadStrip();
    const dni = ['2026-01-14', '2026-01-20', '2026-02-25', '2026-03-03', '2026-04-08', '2026-05-12', '2026-06-01', '2026-06-02'];
    const punkty = dni.map((d, i) => ({ noteId: `p${i}`, dateISO: d, v: 0.01 * (i + 1) }));
    for (const szerokosc of [195, 265, 342]) {
      const L = w.chartLayout(punkty, 0.38, szerokosc);
      expect(L.narrow).toBe(true);
      expect(L.width).toBe(szerokosc);
      expect(L.dateLabels.length).toBeLessThanOrEqual(3);
      expect(L.dateLabels.map((d) => d.index)).toContain(punkty.length - 1);
      bezNakladania(L.dateLabels, 6);
      expect(L.dateLabels.every((d) => d.from >= L.left - 1 && d.to <= L.now.sepX + 1)).toBe(true);
    }
    const D = w.chartLayout(punkty, 0.38, 0);
    expect(D.narrow).toBe(false);
    bezNakladania(D.dateLabels, 12);
    expect(D.dateLabels[0]).toMatchObject({ index: 0, anchor: 'start' });
    // Dwa wyniki tego samego dnia: jedna etykieta daty.
    const L2 = w.chartLayout([{ noteId: 'a', dateISO: '2026-05-01', v: 1 }, { noteId: 'b', dateISO: '2026-05-01', v: 2 }], null, 342);
    expect(L2.dateLabels).toHaveLength(1);
  });

  it('etykiety wartości: od najnowszej, bez zachodzenia na siebie', () => {
    const { _internal: w } = loadStrip();
    const laid = [{ x: 100, y: 100 }, { x: 110, y: 101 }, { x: 200, y: 100 }];
    // Zachodzące podpisy: zostaje podpis nowszego wyniku.
    expect(w.valueLabelIndexes(laid, () => 24)).toEqual([1, 2]);
    expect(w.valueLabelIndexes([{ x: 100, y: 100 }, { x: 110, y: 60 }], () => 24)).toEqual([0, 1]);
  });
});

describe('pasek: kiedy jest ukryty (decyzja 6.9) i tożsamość pacjenta', () => {
  it.each([
    ['bez wybranego badania', { substancja: null }],
    ['badanie bez wyników pacjenta', { substancja: 'ft3' }],
    ['bez pacjenta w formularzu', { bezPacjenta: true }],
    ['bez identyfikatora pacjenta karty', { pid: null }],
  ])('%s: pasek ukryty bez komunikatu', async (_nazwa, opcje) => {
    const env = strona(opcje);
    await czekaj(300);
    await ukryty(env);
  });

  it('sejf zablokowany: ukryty; blokada sejfu i reset stanu użytkownika czyszczą widoczny pasek', async () => {
    const zamkniety = sejf(); zamkniety.odblokowany = false;
    const env0 = strona({ vault: zamkniety });
    await czekaj(300);
    await ukryty(env0);

    const env = strona();
    await widoczny(env);
    env.win.VildaVault.zablokuj();
    await ukryty(env);

    const env2 = strona();
    await widoczny(env2);
    env2.win.zdarzenie('vilda:user-state-cleared');
    expect(pasek(env2).classList.contains('is-on')).toBe(false);
    expect(env2.win.VildaLabHistoryStrip).toBeTruthy();
  });

  it('zmiana pacjenta w trakcie odczytu: na pasku tylko dane nowego pacjenta (nazwisko stoi w wierszu przypięcia, 6.39)', async () => {
    let zwolnij;
    const blokada = new Promise((r) => { zwolnij = r; });
    const vault = sejf({ opoznienie: (pid) => (pid === PID ? blokada : null) });
    const env = strona({ vault });
    await vi.waitFor(() => expect(vault.odczyty).toBe(1), { timeout: 2000 });
    env.win._vildaCurrentPatientId = PID; // Opóźniona kopia ID w uśpionej ramce.
    env.pamiec.set('vildaCurrentPatientId', PID_B);
    env.win.zdarzenie('storage', { key: 'vildaCurrentPatientId' });
    await vi.waitFor(() => expect(pasek(env) && pasek(env).querySelectorAll('button.lab-strip-chip[data-note-id]').map((c) => c.getAttribute('data-note-id'))).toEqual(['b-tsh-1']), { timeout: 2000 });
    zwolnij();
    await czekaj(300);
    expect(txt(pasek(env).querySelector('button.lab-strip-chip[data-note-id] .lab-strip-chip-d'))).toBe('20.05.26');
    expect(pasek(env).textContent).not.toContain('Fikcyjn');
    expect(pasek(env).querySelectorAll('button.lab-strip-chip[data-note-id]').map((c) => c.getAttribute('data-note-id'))).toEqual(['b-tsh-1']);
  });
});

// LAB-HISTORIA 6.38 (P-PRZYPIETY-WYNIK): stan „wynik formularza jest już w karcie” liczy moduł przypięcia
// (lab_pin_result.js, VildaLabPinResult.pinned()); pasek go tylko czyta i odświeża się po zdarzeniu
// „vilda:lab-pin-state-changed”. Tu moduł jest atrapą o tym samym kształcie stanu i z tym samym zdarzeniem.
const PIN_EVENT = 'vilda:lab-pin-state-changed';
function przypiecie(env, poczatkowy = null) {
  const modul = { stan: poczatkowy };
  modul.pinned = vi.fn(() => modul.stan);
  env.win.VildaLabPinResult = { pinned: modul.pinned };
  modul.ustaw = (stan) => { modul.stan = stan; env.doc.dispatchEvent({ type: PIN_EVENT, detail: stan }); };
  return modul;
}
// Domyślnie: TSH 0,12 mIU/L z formularza = wpis tsh-6 (02.06.26), ostatni w serii pacjenta A.
const stanPrzypiecia = (zmiana = {}) => ({ patientId: PID, testKey: 'tsh', unit: 'mIU/L', raw: '0,12', noteId: 'tsh-6', dateISO: '2026-06-02', source: 'session', ...zmiana });
const idNotatki = (el) => el.getAttribute('data-note-id');
const chipyNotatek = (el) => el.querySelectorAll('button.lab-strip-chip[data-note-id]').map(idNotatki);
const przypieteChipy = (el) => el.querySelectorAll('button.lab-strip-chip.is-pinned').map(idNotatki);

describe('pasek: przypięcie i karta pacjenta', () => {
  it('stan modułu przypięcia po zapisie tego samego wyniku: nowy chip w serii wyróżniony tłem, bez „teraz”; inna wartość — znowu „teraz”', async () => {
    const env = strona();
    const modul = przypiecie(env);
    await widoczny(env);
    expect(txt(pasek(env).querySelector('.lab-strip-now'))).toBe('teraz0,38');
    const vault = env.win.VildaVault;
    const nowa = tsh(PID, 'tsh-8', '2026-06-17', 0.38, 'mIU/L');
    vault.dodaj(PID, nowa);
    vault.zmiana({ id: 'tsh-8', patientId: PID, action: 'save' });
    // Moduł przypięcia po zapisie z tej strony: stan „już w karcie” i zdarzenie (jak lab_pin_result.js).
    modul.ustaw({ patientId: PID, testKey: 'tsh', unit: 'mIU/L', raw: '0,38', noteId: 'tsh-8', dateISO: '2026-06-17', source: 'session' });
    await vi.waitFor(() => expect(przypieteChipy(pasek(env))).toEqual(['tsh-8']), { timeout: 2000 });
    expect(pasek(env).querySelector('.lab-strip-now')).toBeNull();
    expect(pasek(env).querySelector('.lab-strip-diff')).toBeNull();
    expect(chipyNotatek(pasek(env)).slice(-1)).toEqual(['tsh-8']);
    // Przypięty chip: ta sama treść co pozostałe (data i wartość), bez znacznika „✓ z formularza” (6.39).
    expect(teksty(pasek(env).querySelector('button.lab-strip-chip.is-pinned'), 'span').map(txtS)).toEqual(['17.06.26', '0,38']);
    // Inna wartość w formularzu: moduł zeruje stan; znowu chip „teraz”.
    env.pola.wartosc.value = '0,5';
    modul.ustaw(null);
    await vi.waitFor(() => expect(txt(pasek(env).querySelector('.lab-strip-now'))).toBe('teraz0,5'));
    expect(pasek(env).querySelector('.lab-strip-now').getAttribute('title')).toBe('bieżący wynik z formularza, bez daty');
    expect(pasek(env).querySelector('button.lab-strip-chip.is-pinned')).toBeNull();
    expect(pasek(env).querySelectorAll('rect.lab-strip-lane')).toHaveLength(1);
  });

  it('wynik formularza jest już w karcie (ostatni wpis serii): chip notatki wyróżniony tłem, punkt obwódką, bez chipu i pasa „teraz”', async () => {
    const env = strona({ wartosc: '0,12' });
    const modul = przypiecie(env, stanPrzypiecia());
    await widoczny(env);
    const el = pasek(env);
    expect(modul.pinned).toHaveBeenCalled();
    expect(el.querySelector('.lab-strip-now')).toBeNull();
    expect(el.querySelector('.lab-strip-sep')).toBeNull();
    expect(teksty(el, '.lab-strip-more')).toEqual(['+2 wcześniejsze']);
    const chipy = el.querySelectorAll('button.lab-strip-chip[data-note-id]');
    expect(chipy.map(idNotatki)).toEqual(['tsh-3', 'tsh-4', 'tsh-5', 'tsh-7', 'tsh-6']);
    expect(chipy.map((c) => c.classList.contains('is-pinned'))).toEqual([false, false, false, false, true]);
    const chip = el.querySelector('button.lab-strip-chip.is-pinned');
    expect(idNotatki(chip)).toBe('tsh-6');
    // Treść chipu jak bez przypięcia: data i wartość, bez znacznika „✓ z formularza” (6.39).
    expect(chip.children.map((c) => c.className)).toEqual(['lab-strip-chip-d', 'lab-strip-chip-v']);
    expect(txt(chip.querySelector('.lab-strip-chip-d'))).toBe('02.06.26');
    expect(chip.querySelector('.lab-strip-chip-pin')).toBeNull();
    expect(txt(chip.querySelector('.lab-strip-chip-v'))).toBe('0,12↓');
    expect(chip.querySelector('.lab-strip-chip-v .lab-strip-flag').getAttribute('aria-label')).toBe('poniżej normy z wpisu');
    // Podpowiedź: zapis, norma i komentarz wpisu (dawniej panel szczegółów), na końcu „już w karcie”.
    expect(txtS(chip.getAttribute('title'))).toBe('zapisano: 0,12 mIU/L · norma z wpisu: 0,27–4,2 mIU/L · komentarz: kontrola po redukcji · wynik z formularza — już w karcie');
    // Żaden chip bez opakowania daty i znacznika; cztery zwykłe chipy przed przypiętym wypełniają dwa rzędy.
    expect(el.querySelectorAll('.lab-strip-chip-top')).toHaveLength(0);
    expect(el.querySelectorAll('.lab-strip-chip-pin')).toHaveLength(0);
    expect(chipy.map((c) => txt(c))).toEqual(['25.02.260,02↓', '18.03.260,04', '08.04.260,05↓', '12.05.26<0,01', '02.06.260,12↓']);
    expect(el.querySelectorAll('.is-wide')).toHaveLength(0);
    // Bez linii różnicy i bez stopki; widoczny tekst paska nie mówi „z formularza” (to robi wiersz przypięcia).
    expect(el.querySelector('.lab-strip-diff')).toBeNull();
    expect(el.textContent).not.toContain('z formularza');
    expect(el.querySelector('.lab-strip-delta')).toBeNull();
    expect(el.querySelector('.lab-strip-foot')).toBeNull();

    // Wykres: bez pasa „teraz”; punkt notatki z obwódką i podpisem wartości wyżej, bez podpisu pod datą.
    const svg = el.querySelector('svg.lab-strip-svg');
    const punkty = svg.querySelectorAll('g.lab-strip-pt');
    expect(punkty.map(idNotatki)).toEqual(['tsh-1', 'tsh-2', 'tsh-3', 'tsh-4', 'tsh-5', 'tsh-6']);
    expect(svg.querySelectorAll('line.lab-strip-drop')).toHaveLength(punkty.length);
    expect(svg.querySelectorAll('rect.lab-strip-lane')).toHaveLength(0);
    expect(svg.querySelectorAll('circle.lab-strip-now-dot')).toHaveLength(0);
    expect(svg.querySelectorAll('text.lab-strip-now-label')).toHaveLength(0);
    expect(svg.querySelectorAll('text.lab-strip-now-sub')).toHaveLength(0);
    expect(svg.querySelectorAll('line.lab-strip-sepline')).toHaveLength(0);
    expect(svg.querySelectorAll('g.lab-strip-pt.is-pinned').map(idNotatki)).toEqual(['tsh-6']);
    const g6 = svg.querySelector('g.lab-strip-pt[data-note-id="tsh-6"]');
    expect(g6.getAttribute('class')).toBe('lab-strip-pt is-pinned');
    const pierscien = svg.querySelectorAll('circle.lab-strip-pin-ring');
    expect(pierscien).toHaveLength(1);
    expect(g6.querySelectorAll('circle.lab-strip-pin-ring')).toHaveLength(1);
    const kropka = g6.querySelector('circle.lab-strip-dot');
    expect([pierscien[0].getAttribute('r'), pierscien[0].getAttribute('cx'), pierscien[0].getAttribute('cy')])
      .toEqual(['9', kropka.getAttribute('cx'), kropka.getAttribute('cy')]);
    const wartosci = svg.querySelectorAll('text.lab-strip-val');
    expect(wartosci.filter((t) => t.textContent === '0,12')).toHaveLength(1);
    const wartosc = wartosci.find((t) => t.textContent === '0,12');
    expect(Number(wartosc.getAttribute('y'))).toBeCloseTo(Number(kropka.getAttribute('cy')) - 14, 6);
    // Bez podpisu „✓ z formularza” pod datą punktu (6.39): wyróżnia go sama obwódka.
    expect(svg.querySelectorAll('text.lab-strip-pin-sub')).toHaveLength(0);
    expect(svg.querySelectorAll('text').map((t) => t.textContent).filter((t) => /formularza/.test(t))).toEqual([]);
    expect(svg.querySelector('polyline.lab-strip-line').getAttribute('points').split(' ')).toHaveLength(6);
    expect(svg.getAttribute('aria-label')).toMatch(/^Poprzednie wyniki pacjenta, TSH w mIU\/L, bez pasma norm: 05\.11\.25 0,01; .*; 02\.06\.26 0,12; wynik z formularza 02\.06\.26 jest już w karcie$/);
    expect(svg.getAttribute('aria-label')).not.toContain('niezapisany');

    // Klik przypiętego chipu zaznacza go jak każdy inny (bez panelu szczegółów); wyróżnienie zostaje.
    chip.click();
    expect(pasek(env).querySelector('.lab-strip-detail')).toBeNull();
    expect(pasek(env).querySelector('button.lab-strip-chip.is-pinned').getAttribute('aria-pressed')).toBe('true');
    expect(pasek(env).querySelectorAll('g.lab-strip-pt.is-selected').map((g) => g.getAttribute('class'))).toEqual(['lab-strip-pt is-selected is-pinned']);
  });

  it.each([
    ['inny pacjent', { patientId: PID_B }],
    ['inne badanie', { testKey: 'ft4' }],
    ['inna wartość niż w polu wyniku', { raw: '0,13' }],
    ['ta sama liczba w innym zapisie niż w polu wyniku', { raw: '0,120' }],
    ['inna jednostka', { unit: 'μIU/mL' }],
    ['notatka spoza serii', { noteId: 'tsh-brak' }],
    ['bez identyfikatora notatki', { noteId: null }],
  ])('stan przypięcia niepasujący do formularza (%s): chip i pas „teraz”, bez wyróżnienia', async (_nazwa, zmiana) => {
    const env = strona({ wartosc: '0,12' });
    const modul = przypiecie(env, stanPrzypiecia(zmiana));
    await widoczny(env);
    const el = pasek(env);
    expect(modul.pinned).toHaveBeenCalled();
    expect(txt(el.querySelector('.lab-strip-now'))).toBe('teraz0,12');
    expect(el.querySelectorAll('.lab-strip-sep')).toHaveLength(1);
    expect(el.querySelectorAll('.is-pinned')).toHaveLength(0);
    expect(el.querySelectorAll('.lab-strip-chip-pin')).toHaveLength(0);
    expect(el.querySelectorAll('circle.lab-strip-now-dot')).toHaveLength(1);
    expect(el.querySelectorAll('rect.lab-strip-lane')).toHaveLength(1);
    expect(el.querySelectorAll('circle.lab-strip-pin-ring')).toHaveLength(0);
    expect(el.querySelectorAll('text.lab-strip-pin-sub')).toHaveLength(0);
  });

  it('stan przypięcia ze spacjami wokół wartości i jednostki oraz „µ” (znak mikro) zamiast „μ”: ten sam wynik', async () => {
    const env = strona({ wartosc: '0,04', jednostka: 'μIU/mL' });
    przypiecie(env, stanPrzypiecia({ raw: ' 0,04 ', unit: ' µIU/mL ', noteId: 'tsh-4', dateISO: '2026-03-18', source: 'card' }));
    await widoczny(env);
    const el = pasek(env);
    expect(przypieteChipy(el)).toEqual(['tsh-4']);
    expect(el.querySelector('.lab-strip-now')).toBeNull();
    expect(txt(el.querySelector('button.lab-strip-chip.is-pinned .lab-strip-chip-d'))).toBe('18.03.26');
  });

  it('bez modułu przypięcia: zapis tego samego wyniku w sejfie (dawna ścieżka paska) nie oznacza przypięcia — chip „teraz”', async () => {
    const env = strona();
    await widoczny(env);
    const vault = env.win.VildaVault;
    const odczytNotatki = vi.spyOn(vault, 'getPatientNote');
    vault.dodaj(PID, tsh(PID, 'tsh-8', '2026-06-17', 0.38, 'mIU/L'));
    vault.zmiana({ id: 'tsh-8', patientId: PID, action: 'save' });
    await vi.waitFor(() => expect(chipyNotatek(pasek(env)).slice(-1)).toEqual(['tsh-8']), { timeout: 2000 });
    await czekaj(300);
    const el = pasek(env);
    expect(env.win.VildaLabPinResult).toBeUndefined();
    expect(odczytNotatki).not.toHaveBeenCalled();
    expect(txt(el.querySelector('.lab-strip-now'))).toBe('teraz0,38');
    expect(el.querySelectorAll('.is-pinned')).toHaveLength(0);
    expect(el.querySelectorAll('circle.lab-strip-now-dot')).toHaveLength(1);
    expect(el.querySelectorAll('rect.lab-strip-lane')).toHaveLength(1);
    expect(el.querySelectorAll('circle.lab-strip-pin-ring')).toHaveLength(0);
  });

  it('moduł przypięcia bez pinned() albo z błędem w pinned(): pasek bez wyróżnienia, chip „teraz”', async () => {
    const env = strona({ wartosc: '0,12' });
    env.win.VildaLabPinResult = {};
    await widoczny(env);
    expect(txt(pasek(env).querySelector('.lab-strip-now'))).toBe('teraz0,12');
    const blad = vi.fn(() => { throw new Error('fikcyjny błąd modułu przypięcia'); });
    env.win.VildaLabPinResult = { pinned: blad };
    // Nowa wartość w formularzu wymaga nowego rysunku: błąd w pinned() go nie zatrzymuje.
    env.pola.wartosc.value = '0,13';
    env.doc.dispatchEvent({ type: PIN_EVENT, detail: null });
    await vi.waitFor(() => expect(txt(pasek(env).querySelector('.lab-strip-now'))).toBe('teraz0,13'), { timeout: 2000 });
    expect(blad).toHaveBeenCalled();
    expect(pasek(env).querySelectorAll('.is-pinned')).toHaveLength(0);
    expect(pasek(env).querySelectorAll('rect.lab-strip-lane')).toHaveLength(1);
  });

  it('przypięty wpis wśród wcześniejszych (schowanych): chip widoczny mimo to, „+N” o jeden mniej; po rozwinięciu bez dubla', async () => {
    const env = strona({ wartosc: '0,01' });
    przypiecie(env, stanPrzypiecia({ raw: '0,01', noteId: 'tsh-2', dateISO: '2026-01-14' }));
    await widoczny(env);
    const el = pasek(env);
    expect(teksty(el, '.lab-strip-more')).toEqual(['+1 wcześniejszy']);
    expect(chipyNotatek(el)).toEqual(['tsh-2', 'tsh-3', 'tsh-4', 'tsh-5', 'tsh-7', 'tsh-6']);
    expect(przypieteChipy(el)).toEqual(['tsh-2']);
    const chip = el.querySelector('button.lab-strip-chip.is-pinned');
    expect(txt(chip.querySelector('.lab-strip-chip-d'))).toBe('14.01.26');
    expect(txt(chip.querySelector('.lab-strip-chip-v'))).toBe('0,01↓');
    expect(el.querySelector('.lab-strip-now')).toBeNull();
    // Za przypiętym (pełny rząd) pięć zwykłych chipów: ostatni sam w rzędzie.
    expect(el.querySelectorAll('button.lab-strip-chip.is-wide').map(idNotatki)).toEqual(['tsh-6']);
    // Rozwinięcie: wszystkie wpisy w kolejności dat, przypięty jeden raz; zwinięcie — znowu „+1”.
    el.querySelector('.lab-strip-more').click();
    expect(teksty(pasek(env), '.lab-strip-more')).toEqual(['zwiń wcześniejsze']);
    expect(chipyNotatek(pasek(env))).toEqual(['tsh-1', 'tsh-2', 'tsh-3', 'tsh-4', 'tsh-5', 'tsh-7', 'tsh-6']);
    expect(przypieteChipy(pasek(env))).toEqual(['tsh-2']);
    pasek(env).querySelector('.lab-strip-more').click();
    expect(teksty(pasek(env), '.lab-strip-more')).toEqual(['+1 wcześniejszy']);
    expect(chipyNotatek(pasek(env))).toEqual(['tsh-2', 'tsh-3', 'tsh-4', 'tsh-5', 'tsh-7', 'tsh-6']);
  });

  it('jedyny schowany wpis jest przypięty: sześć chipów, bez przycisku „+N” (nigdy „+0”)', async () => {
    const vault = sejf();
    [['b-tsh-2', '2026-05-27', 2.8], ['b-tsh-3', '2026-06-03', 2.5], ['b-tsh-4', '2026-06-08', 2.2], ['b-tsh-5', '2026-06-12', 2], ['b-tsh-6', '2026-06-16', 1.9]]
      .forEach(([id, data, wartosc]) => vault.dodaj(PID_B, tsh(PID_B, id, data, wartosc, 'mIU/L')));
    const env = strona({ vault, pid: PID_B, wartosc: '3,1' });
    przypiecie(env, stanPrzypiecia({ patientId: PID_B, raw: '3,1', noteId: 'b-tsh-1', dateISO: '2026-05-20' }));
    await widoczny(env);
    const el = pasek(env);
    expect(txt(el.querySelectorAll('button.lab-strip-chip[data-note-id]').at(-1).querySelector('.lab-strip-chip-d'))).toBe('16.06.26');
    expect(el.querySelectorAll('.lab-strip-more')).toHaveLength(0);
    expect(chipyNotatek(el)).toEqual(['b-tsh-1', 'b-tsh-2', 'b-tsh-3', 'b-tsh-4', 'b-tsh-5', 'b-tsh-6']);
    expect(przypieteChipy(el)).toEqual(['b-tsh-1']);
    expect(el.querySelectorAll('button.lab-strip-chip.is-wide').map(idNotatki)).toEqual(['b-tsh-6']);
  });

  it('przypięty wpis nie jest ostatnim wynikiem serii: chip z datą wyniku z formularza, bez linii różnicy; punkt w środku osi z obwódką', async () => {
    const env = strona({ wartosc: '0,05' });
    przypiecie(env, stanPrzypiecia({ raw: '0,05', noteId: 'tsh-5', dateISO: '2026-04-08', source: 'card' }));
    await widoczny(env);
    const el = pasek(env);
    expect(el.querySelector('.lab-strip-diff')).toBeNull();
    expect(txt(el.querySelector('button.lab-strip-chip.is-pinned .lab-strip-chip-d'))).toBe('08.04.26');
    expect(el.querySelector('.lab-strip-delta')).toBeNull();
    expect(el.querySelector('.lab-strip-now')).toBeNull();
    expect(przypieteChipy(el)).toEqual(['tsh-5']);
    expect(txtS(el.querySelector('button.lab-strip-chip.is-pinned').getAttribute('title'))).toBe('zapisano: 0,05 mIU/L · norma z wpisu: 0,27–4,2 mIU/L · wynik z formularza — już w karcie');
    const svg = el.querySelector('svg.lab-strip-svg');
    expect(svg.querySelectorAll('g.lab-strip-pt.is-pinned').map(idNotatki)).toEqual(['tsh-5']);
    expect(svg.querySelectorAll('rect.lab-strip-lane')).toHaveLength(0);
    expect(svg.querySelectorAll('text.lab-strip-pin-sub')).toHaveLength(0);
    expect(svg.getAttribute('aria-label')).toMatch(/; 02\.06\.26 0,12; wynik z formularza 08\.04\.26 jest już w karcie$/);
  });

  it('przypięty najstarszy wpis: „+N wcześniejsze” za nim, przed późniejszymi schowanymi; rozwinięte — bez „zwiń”, gdy nic się nie schowa', async () => {
    const env = strona({ wartosc: '0,01', jednostka: 'μIU/mL' });
    przypiecie(env, stanPrzypiecia({ raw: '0,01', unit: 'μIU/mL', noteId: 'tsh-1', dateISO: '2025-11-05' }));
    await widoczny(env);
    const wiersz = (el) => el.querySelectorAll('.lab-strip-chips .lab-strip-chip').map((c) => idNotatki(c) || txt(c));
    // tsh-2 (14.01.26) jest późniejszy niż przypięty tsh-1 (05.11.25): przycisk stoi między nimi.
    expect(wiersz(pasek(env))).toEqual(['tsh-1', '+1 wcześniejszy', 'tsh-3', 'tsh-4', 'tsh-5', 'tsh-7', 'tsh-6']);
    pasek(env).querySelector('.lab-strip-more').click();
    expect(wiersz(pasek(env))).toEqual(['zwiń wcześniejsze', 'tsh-1', 'tsh-2', 'tsh-3', 'tsh-4', 'tsh-5', 'tsh-7', 'tsh-6']);

    // Pacjent B: sześć wyników, rozwinięte przed przypięciem; po przypięciu jedynego schowanego — bez „zwiń”.
    const vault = sejf();
    [['b-tsh-2', '2026-05-27', 2.8], ['b-tsh-3', '2026-06-03', 2.5], ['b-tsh-4', '2026-06-08', 2.2], ['b-tsh-5', '2026-06-12', 2], ['b-tsh-6', '2026-06-16', 1.9]]
      .forEach(([id, data, wartosc]) => vault.dodaj(PID_B, tsh(PID_B, id, data, wartosc, 'mIU/L')));
    const envB = strona({ vault, pid: PID_B, wartosc: '3,1' });
    const modul = przypiecie(envB, null);
    await widoczny(envB);
    expect(teksty(pasek(envB), '.lab-strip-more')).toEqual(['+1 wcześniejszy']);
    pasek(envB).querySelector('.lab-strip-more').click();
    expect(teksty(pasek(envB), '.lab-strip-more')).toEqual(['zwiń wcześniejsze']);
    modul.ustaw(stanPrzypiecia({ patientId: PID_B, raw: '3,1', noteId: 'b-tsh-1', dateISO: '2026-05-20' }));
    await vi.waitFor(() => expect(przypieteChipy(pasek(envB))).toEqual(['b-tsh-1']));
    expect(pasek(envB).querySelectorAll('.lab-strip-more')).toHaveLength(0);
  });

  it('zapis w innej ramce albo karcie (sygnał sejfu bez notatki): pasek czyta serię od nowa, jak moduł przypięcia', async () => {
    const vault = sejf();
    const env = strona({ vault, wartosc: '0,38' });
    const modul = przypiecie(env, null);
    await widoczny(env);
    expect(txt(pasek(env).querySelector('.lab-strip-now'))).toBe('teraz0,38');
    const odczyty = vault.odczyty;
    // Notatka dopisana poza tą ramką: bez onPatientNoteChanged (vault.zmiana) w tej instancji sejfu.
    vault.dodaj(PID, tsh(PID, 'tsh-8', '2026-06-17', 0.38, 'mIU/L'));
    env.win.zdarzenie('storage', { key: 'vilda-note-changed-ping-v1' });
    await vi.waitFor(() => expect(chipyNotatek(pasek(env))).toContain('tsh-8'));
    expect(vault.odczyty).toBeGreaterThan(odczyty);
    // Stan modułu przypięcia po jego własnym odczycie karty: pasek pokazuje ten wpis jako wynik z formularza.
    modul.ustaw(stanPrzypiecia({ raw: '0,38', noteId: 'tsh-8', dateISO: '2026-06-17', source: 'card' }));
    await vi.waitFor(() => expect(przypieteChipy(pasek(env))).toEqual(['tsh-8']));
    expect(pasek(env).querySelector('.lab-strip-now')).toBeNull();
    // Zmiana stanu przypięcia sama też odświeża serię: notatka usunięta gdzie indziej znika z paska.
    const przed = vault.odczyty;
    env.win.zdarzenie('focus');
    await vi.waitFor(() => expect(vault.odczyty).toBeGreaterThan(przed));
  });

  it('ponowny odczyt tych samych danych (sygnał sejfu, powrót fokusu) nie przebudowuje paska; zmiana danych — przebudowuje', async () => {
    const vault = sejf();
    const env = strona({ vault, wartosc: '0,38' });
    await widoczny(env);
    const chip = pasek(env).querySelector('button.lab-strip-chip[data-note-id="tsh-6"]');
    const przed = vault.odczyty;
    env.win.zdarzenie('storage', { key: 'vilda-note-changed-ping-v1' });
    await vi.waitFor(() => expect(vault.odczyty).toBeGreaterThan(przed));
    env.win.zdarzenie('focus');
    await vi.waitFor(() => expect(vault.odczyty).toBeGreaterThan(przed + 1));
    await new Promise((r) => { setTimeout(r, 200); });
    expect(pasek(env).querySelector('button.lab-strip-chip[data-note-id="tsh-6"]')).toBe(chip);
    vault.dodaj(PID, tsh(PID, 'tsh-9', '2026-06-16', 0.2, 'mIU/L'));
    env.win.zdarzenie('focus');
    await vi.waitFor(() => expect(chipyNotatek(pasek(env))).toContain('tsh-9'));
    expect(pasek(env).querySelector('button.lab-strip-chip[data-note-id="tsh-6"]')).not.toBe(chip);
  });

  it('przypięta notatka bez daty badania (data usunięta w karcie): chip i podpowiedź mówią o dacie wpisu, nie o dacie badania', async () => {
    const vault = sejf();
    vault.dodaj(PID, tsh(PID, 'tsh-8', null, 0.07, 'mIU/L'), { dateISO: '2026-06-10' });
    const env = strona({ vault, wartosc: '0,07' });
    przypiecie(env, stanPrzypiecia({ raw: '0,07', noteId: 'tsh-8', dateISO: null }));
    await widoczny(env);
    await vi.waitFor(() => expect(przypieteChipy(pasek(env))).toEqual(['tsh-8']));
    expect(txt(pasek(env).querySelector('button.lab-strip-chip.is-pinned .lab-strip-chip-d'))).toBe('wpis 10.06.26');
    expect(txtS(pasek(env).querySelector('button.lab-strip-chip.is-pinned').getAttribute('title'))).toBe('data wpisu (brak daty badania) · zapisano: 0,07 mIU/L · wynik z formularza — już w karcie');
  });

  it('zapis notatki innego pacjenta nie zmienia paska', async () => {
    const env = strona();
    await widoczny(env);
    const vault = env.win.VildaVault;
    const przed = vault.odczyty;
    vault.zmiana({ id: 'b-tsh-1', patientId: PID_B, action: 'save' });
    await czekaj(300);
    expect(vault.odczyty).toBe(przed);
    expect(txt(pasek(env).querySelector('.lab-strip-now'))).toBe('teraz0,38');
  });

  it('„Badania w karcie →”: powłoka (lokalna albo rodzica) z {activeTab: "lab"}; poza powłoką auth UI po ensureAuthLoaded', async () => {
    const env = strona();
    await widoczny(env);
    const lokalna = vi.fn();
    env.win.VildaShell = { openPatientCardInStart: lokalna };
    pasek(env).querySelector('button.lab-strip-link').click();
    expect(lokalna).toHaveBeenCalledExactlyOnceWith(PID, { activeTab: 'lab' });

    delete env.win.VildaShell;
    const rodzic = vi.fn();
    env.win.parent = { VildaShell: { openPatientCardInStart: rodzic } };
    pasek(env).querySelector('button.lab-strip-link').click();
    expect(rodzic).toHaveBeenCalledExactlyOnceWith(PID, { activeTab: 'lab' });

    env.win.parent = env.win;
    const karta = vi.fn();
    env.win.VildaAuthUI = { showPatientCard: karta };
    pasek(env).querySelector('button.lab-strip-link').click();
    await vi.waitFor(() => expect(karta).toHaveBeenCalledExactlyOnceWith(PID, null, null, { activeTab: 'lab' }));
    expect(env.win.VildaSession.ensureAuthLoaded).toHaveBeenCalled();
  });

  it('identyfikator z sessionStorage w chwili kliknięcia; inny pacjent niż na pasku — bez otwierania karty', async () => {
    const env = strona();
    await widoczny(env);
    const lokalna = vi.fn();
    env.win.VildaShell = { openPatientCardInStart: lokalna };
    const przycisk = pasek(env).querySelector('button.lab-strip-link');
    env.pamiec.set('vildaCurrentPatientId', PID_B);
    przycisk.click();
    expect(lokalna).not.toHaveBeenCalled();
  });
});

function bezNakladania(etykiety, odstep) {
  const posortowane = etykiety.slice().sort((a, b) => a.from - b.from);
  for (let i = 1; i < posortowane.length; i++) expect(posortowane[i].from - posortowane[i - 1].to).toBeGreaterThanOrEqual(odstep);
}

function loadStrip() {
  const win = {};
  loadBrowserScript('lab_history_strip.js', win);
  return win.VildaLabHistoryStrip;
}

// LAB-HISTORIA PR5a (decyzje 6.24–6.25): IGF-1 z notatki leczenia GH w pasku — chip „kontrola”, źródło
// w podpowiedzi i szczegółach, bez strzałki. Dane fikcyjne.
describe('pasek: IGF-1 z notatki leczenia GH', () => {
  function sejfIgf() {
    const igf = nota(PID, 'igf-1', '2026-04-08', { test: 'IGF-1 (insulinopodobny czynnik wzrostu 1)', testKey: 'igf1', value: '245', valueNum: 245, unit: 'ng/mL' });
    const gh = { id: 'gh-1', patientId: PID, title: 'Leczenie rhGH', body: 'Kontrola leczenia hormonem wzrostu / IGF-1.', category: 'treatment',
      dueDateISO: '2026-06-01', medication: { action: 'change', doseNum: 0.03, doseUnit: 'mg/kg/d' }, igf1: { value: 280, unit: 'ng/ml' } };
    return {
      isUnlocked: () => true,
      listPatientLabSeries: async () => [{ testKey: 'igf1', test: igf.labResult.test, points: [punkt(igf)] }],
      listPatientNotesForPatient: async () => structuredClone([igf, gh]),
      getPatient: async () => ({ patientId: PID, header: { name: 'Fikcyjna Anna' } }),
      getPatientNote: async () => null,
      onPatientNoteChanged: () => {}, onLock: () => {},
    };
  }

  it('chip z datą kontroli i źródłem w podpowiedzi; bieżący wynik w ng/mL jako „teraz”; bez panelu szczegółów i linii różnicy', async () => {
    const env = strona({ vault: sejfIgf(), substancja: 'igf1', jednostka: 'ng/mL', wartosc: '300' });
    await widoczny(env);
    const el = pasek(env);
    expect(txt(el.querySelector('.lab-strip-title'))).toBe('Poprzednie wyniki pacjenta · IGF-1 · w ng/mL');
    const chip = el.querySelector('button.lab-strip-chip[data-note-id="gh-1"]');
    expect(teksty(chip, 'span').map(txtS)).toEqual(['kontrola 01.06.26', '280']);
    expect(txtS(chip.getAttribute('title'))).toBe('data kontroli GH (brak daty badania) · z notatki leczenia GH (pole „IGF-1 (wynik z kontroli)”), bez normy i bez oceny · zapisano: 280 ng/ml');
    expect(chip.querySelector('.lab-strip-flag')).toBeNull();
    chip.click();
    await vi.waitFor(() => expect(pasek(env).querySelector('button.lab-strip-chip[data-note-id="gh-1"]').getAttribute('aria-pressed')).toBe('true'));
    expect(pasek(env).querySelector('.lab-strip-detail')).toBeNull();
    expect(txt(pasek(env).querySelector('.lab-strip-now'))).toBe('teraz300');
    expect(pasek(env).querySelector('.lab-strip-diff')).toBeNull();
    expect(txtS(pasek(env).querySelector('button.lab-strip-chip[data-note-id="gh-1"]').getAttribute('title'))).not.toContain('komentarz');
  });
});

// Decyzja 6.3: zakres zapisany z wynikiem przy przypięciu. Kopertę tworzy prawdziwy przelicznik (selectRange + evaluate)
// w osobnym oknie „producenta”; pasek tylko ją czyta.
describe('pasek: zakres zapisany przy przypięciu (decyzja 6.3)', () => {
  it('chip ze strzałką z zapisu; podpowiedź z granicami, dla kogo i źródłem (bez panelu szczegółów, 6.39)', async () => {
    const producer = {};
    for (const plik of ['lab_units_data.js', 'lab_unit_converter.js', 'vilda_lab_range_snapshot.js']) loadBrowserScript(plik, producer);
    const Conv = producer.LabUnitConverter, patient = { sex: 'F', age: 12, life_stage: 'pediatric' };
    const note = tsh(PID, 'tsh-z', '2026-06-10', 5.1, 'mIU/L');
    const captured = producer.VildaLabRangeSnapshot.create({ analyte: 'tsh', evaluation: Conv.evaluate('tsh', { value: '5,1', unit: 'mIU/L', patient }),
      range: Conv.selectRange(Conv.find('tsh'), patient), patient, factorToSi: 1, measurement: { raw: '5,1', sourceUnit: 'mIU/L' },
      sources: [{ id: 'mayo_test_tsh', label: 'Mayo Test 8939 — TSH' }], versions: { engine: 'e', data: 'd' }, capturedAtISO: '2026-06-10T10:00:00.000Z' });
    const range = producer.VildaLabRangeSnapshot.reconcile(null, Object.assign({}, note.labResult, { range: captured }), null, '2026-06-10').range;
    const vault = sejf();
    vault.dodaj(PID, note, { range });
    const env = strona({ vault });
    await widoczny(env);
    const chip = pasek(env).querySelector('button.lab-strip-chip[data-note-id="tsh-z"]');
    expect(txt(chip.querySelector('.lab-strip-flag'))).toBe('↑');
    expect(txtS(chip.getAttribute('title'))).toBe('zapisano: 5,1 mIU/L · powyżej zapisanego zakresu 0,5–4,3 mIU/L · Młodzież 11–19 lat · dziewczynka, 12 l · Mayo Test 8939 — TSH');
    chip.click();
    expect(pasek(env).querySelector('button.lab-strip-chip[data-note-id="tsh-z"]').getAttribute('aria-pressed')).toBe('true');
    expect(pasek(env).querySelector('.lab-strip-detail')).toBeNull();
  });

  // Decyzja 6.30: zakres ogólny (wiersz domyślny przelicznika) u dziecka — bez strzałki, granice i populacja z zapisu.
  it('zakres ogólny u dziecka: chip bez strzałki; podpowiedź „zakres ogólny — bez oceny dla dziecka” z granicami i populacją', async () => {
    const producer = {};
    for (const plik of ['lab_units_data.js', 'lab_unit_converter.js', 'vilda_lab_range_snapshot.js']) loadBrowserScript(plik, producer);
    const Conv = producer.LabUnitConverter, patient = { sex: 'F', age: null, tanner: 2, life_stage: 'pediatric' };
    const note = tsh(PID, 'tsh-o', '2026-06-10', 5.1, 'mIU/L');
    const captured = producer.VildaLabRangeSnapshot.create({ analyte: 'tsh', evaluation: Conv.evaluate('tsh', { value: '5,1', unit: 'mIU/L', patient }),
      range: Conv.selectRange(Conv.find('tsh'), patient), patient, factorToSi: 1, measurement: { raw: '5,1', sourceUnit: 'mIU/L' },
      sources: [{ id: 'mayo_test_tsh', label: 'Mayo Test 8939 — TSH' }], versions: { engine: 'e', data: 'd' }, capturedAtISO: '2026-06-10T10:00:00.000Z' });
    expect(captured).toMatchObject({ classification: 'above', range: { id: 'tsh_default', isDefault: true } });
    const range = producer.VildaLabRangeSnapshot.reconcile(null, Object.assign({}, note.labResult, { range: captured }), null, '2026-06-10').range;
    const vault = sejf();
    vault.dodaj(PID, note, { range });
    const env = strona({ vault });
    await widoczny(env);
    const chip = pasek(env).querySelector('button.lab-strip-chip[data-note-id="tsh-o"]');
    expect(chip.querySelector('.lab-strip-flag')).toBeNull();
    expect(txtS(chip.getAttribute('title'))).toBe('zapisano: 5,1 mIU/L · zakres ogólny — bez oceny dla dziecka 0,3–4,2 mIU/L · Zakres ogólny dorosły (domyślnie) · dziewczynka, Tanner II · Mayo Test 8939 — TSH');
    chip.click();
    expect(pasek(env).querySelector('.lab-strip-detail')).toBeNull();
    expect(pasek(env).querySelector('button.lab-strip-chip[data-note-id="tsh-o"]').getAttribute('aria-pressed')).toBe('true');
  });
});
