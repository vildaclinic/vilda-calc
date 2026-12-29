import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';
import { atrapaDokumentu, teksty } from '../support/atrapa-dom-lekka.mjs';

// LAB-HISTORIA PR2: widok zakładki „Badania” (vilda_lab_history_tab.js) z prawdziwym modelem (vilda_lab_history.js),
// prawdziwym konwerterem i prawdziwym parserem normy wpisu (Dl z vilda_auth_ui.js) na atrapie DOM i atrapie sejfu.
// Prezentacja i wykres są rzeczywistymi modułami: zakresy pochodzą wyłącznie z utrwalonych wpisów.
// Dane wyłącznie FIKCYJNE.
const auth = readFileSync(new URL('../../vilda_auth_ui.js', import.meta.url), 'utf8');
const between = (from, to) => auth.slice(auth.indexOf(from), auth.indexOf(to, auth.indexOf(from)));
const Dl = new Function(`${between('function Dl(', 'function Ol(')};return Dl;`)();
const eo = new Function(`${between('function eo(', 'function Tl(')};return eo;`)();

const PID = 'fikcyjny-pacjent';
const nota = (id, date, lab, extra = {}) => ({ id, patientId: PID, title: `Fikcyjny ${id}`, body: '', category: 'wynik-badania', clinicalDateISO: date, labResult: lab, ...extra });
const punkt = (note, extra = {}) => ({ noteId: note.id, dateISO: note.clinicalDateISO, valueNum: note.labResult.valueNum, unit: note.labResult.unit, ...extra });

function dane() {
  const tsh1 = nota('tsh-1', '2026-04-08', { test: 'TSH (tyreotropina)', testKey: 'tsh', value: '0,05', valueNum: 0.05, unit: 'mIU/L', norm: '0,27–4,2 mIU/L' },
    { body: '= 0,05 mIU/L\nredukcja tiamazolu do 10 mg\nNorma: 0,27–4,2 mIU/L' });
  const tsh2 = nota('tsh-2', '2026-06-02', { test: 'TSH (tyreotropina)', testKey: 'tsh', value: '0,12', valueNum: 0.12, unit: 'mIU/L', norm: '0,27–4,2 mIU/L' },
    { body: 'kontrola po redukcji' });
  const ft41 = nota('ft4-1', '2026-04-08', { test: 'fT4 (wolna tyroksyna)', testKey: 'ft4', value: '1,2 ng/dL', valueNum: 1.2, unit: 'ng/dL', norm: '0,8–1,8 ng/dL' });
  const ft42 = nota('ft4-2', '2026-06-02', { test: 'fT4 (wolna tyroksyna)', testKey: 'ft4', value: '17', valueNum: 17, unit: 'pmol/L' });
  const zlecenie = { id: 'zlecenie-1', patientId: PID, title: 'Kontrola TSH', body: '', category: 'wynik-badania', dueDateISO: '2026-06-16', labResult: { testKey: 'tsh' }, updatedAtISO: '2026-06-10T09:00:00.000Z' };
  const lek = { id: 'lek-1', patientId: PID, title: 'Fikcyjny tiamazol', category: 'treatment', clinicalDateISO: '2026-05-01', medication: { name: 'Tiamazol', action: 'change', dose: '10 mg' } };
  return {
    series: [
      { testKey: 'tsh', test: 'TSH (tyreotropina)', points: [punkt(tsh1), punkt(tsh2)] },
      { testKey: 'ft4', test: 'fT4 (wolna tyroksyna)', points: [punkt(ft41), punkt(ft42)] },
    ],
    notes: [tsh1, tsh2, ft41, ft42, zlecenie, lek],
    treatment: [{ drugKey: 'tiamazol', drug: 'Tiamazol', events: [{ noteId: 'lek-1', dateISO: '2026-05-01', action: 'change', dose: '10 mg' }] }],
  };
}

function sejf(opcje = {}) {
  const d = Object.assign(dane(), opcje.dane || {});
  const sluchacze = [];
  const vault = {
    odczyty: 0,
    isUnlocked: () => opcje.zablokowany !== true,
    listPatientLabSeries: async () => {
      vault.odczyty += 1;
      if (opcje.blad) throw new Error('fikcyjny błąd odczytu');
      if (opcje.opoznienie) await opcje.opoznienie(vault.odczyty);
      return structuredClone(d.series);
    },
    listPatientNotesForPatient: async () => structuredClone(d.notes),
    listPatientTreatmentPeriods: async () => structuredClone(d.treatment),
    listPatientNotesDueByDate: async () => opcje.przypomnienia || [],
    getPatientNote: async (id) => structuredClone(d.notes.find((n) => n.id === id) || null),
    // PR5b: zamknięcie i cofnięcie zlecenia jak w sejfie (completedAtISO / null); błąd na życzenie testu.
    completePatientNote: vi.fn(async (id) => {
      if (opcje.bladZamkniecia) throw new Error('fikcyjny błąd zapisu');
      Object.assign(d.notes.find((n) => n.id === id), { completedAtISO: '2026-06-17T10:00:00.000Z', noShowAtISO: null });
    }),
    uncompletePatientNote: vi.fn(async (id) => { Object.assign(d.notes.find((n) => n.id === id), { completedAtISO: null, noShowAtISO: null }); }),
    // P-OCZEKUJACE-WYNIKI: „Opisz wynik” zapisuje operacją sejfu saveReminderOutcome (wynik opisowy + wykonanie wpisu,
    // jak „Dodaj wynik do kartoteki” w Przypomnieniach); odmowa albo błąd na życzenie testu.
    saveReminderOutcome: opcje.bezOpisu ? undefined : vi.fn(async (request) => {
      if (opcje.bladOpisu) throw new Error('fikcyjny błąd zapisu');
      if (opcje.odmowaOpisu) return { saved: false, reason: opcje.odmowaOpisu };
      Object.assign(d.notes.find((n) => n.id === request.id), { completedAtISO: '2026-06-17T10:00:00.000Z', noShowAtISO: null });
      return { saved: true, id: request.id, resultNoteId: 'rem-result-' + request.operationId };
    }),
    zmienNotatke: (id, zmiany) => Object.assign(d.notes.find((n) => n.id === id), zmiany),
    onPatientNoteChanged: (fn) => sluchacze.push(fn),
    zmiana: (zdarzenie) => sluchacze.forEach((fn) => fn(zdarzenie)),
  };
  return vault;
}

function srodowisko(opcje = {}) {
  const doc = atrapaDokumentu();
  const pamiec = new Map(opcje.pamiec || []);
  const win = {
    document: doc, setTimeout, clearTimeout,
    sessionStorage: { getItem: (k) => (pamiec.has(k) ? pamiec.get(k) : null), setItem: (k, v) => pamiec.set(k, String(v)) },
    matchMedia: () => ({ matches: !!opcje.waski }),
  };
  doc.defaultView = win;
  doc.querySelector = selector => doc.body.querySelector(selector);
  doc.querySelectorAll = selector => doc.body.querySelectorAll(selector);
  doc.removeEventListener = () => {};
  win.addEventListener = () => {};
  win.removeEventListener = () => {};
  for (const plik of ['lab_units_data.js', 'lab_unit_converter.js', 'vilda_lab_snapshot.js', 'vilda_lab_assessment_ui.js', 'vilda_lab_range_snapshot.js', 'vilda_lab_history.js', 'vilda_lab_result_presentation.js', 'vilda_lab_result_chart.js', 'vilda_lab_history_tab.js']) loadBrowserScript(plik, win);
  if (opcje.bezEksportu) delete win.VildaLabResultChart;
  const trend = opcje.bezEksportu ? null : {
    assessments: vi.fn(), parseNorm: Dl, formatAge: eo, loadConverter: (cb) => setTimeout(() => cb(true), 0),
  };
  const host = doc.body.appendChild(doc.createElement('div'));
  return { doc, win, host, pamiec, trend };
}

function otworz(env, vault, opcje = {}) {
  const wywolania = { edytor: [], przypomnienia: [], zmiany: 0 };
  const widok = env.win.VildaLabHistoryTab.render(env.host, PID, Object.assign({
    vault, trend: env.trend, now: () => new Date(2026, 5, 17, 12),
    openEditor: (o) => wywolania.edytor.push(o),
    openReminders: (lista) => wywolania.przypomnienia.push(lista),
    onChanged: () => { wywolania.zmiany += 1; },
  }, opcje));
  return { widok, wywolania };
}

const gotowe = (env) => vi.waitFor(() => {
  const sekcja = env.host.querySelector('.vilda-lab-hist');
  expect(sekcja.classList.contains('vilda-lab-hist-ready')).toBe(true);
  expect(sekcja.getAttribute('aria-busy')).toBe('false');
});
// Model łączy liczbę z jednostką twardą spacją; asercje porównują tekst ze zwykłą spacją.
const txt = (el) => el.textContent.replace(/\u00a0/g, ' ');
const przycisk = (env, tekst) => env.doc.body.querySelectorAll('button').find((b) => b.textContent === tekst);

afterEach(() => { vi.useRealTimers(); });

describe('zakładka Badania: widok z zapisanych wyników', () => {
  it('AuthUI: render poza DOM, synchroniczny mount całej karty i dokładnie jeden pierwszy odczyt', async () => {
    const env = srodowisko(), vault = sejf();
    env.doc.body.removeChild(env.host);
    otworz(env, vault);
    expect(vault.odczyty).toBe(0);
    env.doc.body.appendChild(env.host);
    await gotowe(env);
    expect(vault.odczyty).toBe(1);
    expect(env.host.querySelectorAll('.vilda-lab-hist-result-row')).toHaveLength(4);
    await Promise.resolve();
    expect(vault.odczyty).toBe(1);
  });

  it('karta zniszczona przed pierwszym mount nie czyta sejfu ani nie odtwarza widoku po append', async () => {
    const env = srodowisko(), vault = sejf();
    env.doc.body.removeChild(env.host);
    const { widok } = otworz(env, vault);
    widok.destroy();
    env.doc.body.appendChild(env.host);
    await Promise.resolve();
    await Promise.resolve();
    expect(vault.odczyty).toBe(0);
    expect(env.host.children).toHaveLength(0);
    await widok.refresh();
    expect(vault.odczyty).toBe(0);
  });

  it('refresh odpiętej aktywnej karty nie rozpoczyna nowego odczytu', async () => {
    const env = srodowisko(), vault = sejf();
    const { widok } = otworz(env, vault);
    await gotowe(env);
    env.doc.body.removeChild(env.host);
    await widok.refresh();
    expect(vault.odczyty).toBe(1);
  });
  it('prawdziwy adapter pokazuje ujemny UAG i tekst w prostym wspólnym widoku bez ponownej oceny', async () => {
    const env = srodowisko();
    loadBrowserScript('clcr_saved_results.js', env.win);
    const notes = [
      nota('fictional-uag', '2026-10-25', { test: 'Luka anionowa moczu (UAG)', value: '-15', unit: 'mmol/L' }, { category: 'wynik-klirens' }),
      nota('fictional-text', '2026-10-25', { test: 'Albumina/kreatynina — ACR', value: 'nieoznaczalne', unit: 'mg/g' }, { category: 'wynik-klirens' }),
    ];
    const evaluate = vi.spyOn(env.win.LabUnitConverter, 'evaluate');
    otworz(env, sejf({ dane: { notes, series: [], treatment: [] } }));
    await gotowe(env);
    expect(env.host.querySelectorAll('.vilda-lab-hist-card[data-source="clcr"]')).toHaveLength(2);
    expect(env.host.querySelector('.vilda-lab-result-chart-point[data-note-id="fictional-uag"][data-value="-15"]')).not.toBeNull();
    expect(env.host.querySelector('.vilda-lab-hist-latest[data-note-id="fictional-text"]').textContent).toContain('nieoznaczalne');
    expect(env.host.querySelectorAll('.vilda-lab-hist-value.tone-neutral')).toHaveLength(2);
    expect(env.host.querySelectorAll('.vilda-lab-result-chart-band')).toHaveLength(0);
    przycisk(env, 'Tabela').click();
    expect(env.host.querySelectorAll('.vilda-lab-hist-result-row[data-source="clcr"]')).toHaveLength(2);
    expect(env.host.querySelector('.vilda-lab-hist-result-row[data-note-id="fictional-uag"]').textContent).toContain('-15');
    expect(env.host.querySelector('.vilda-lab-hist-result-row[data-note-id="fictional-text"]').textContent).toContain('nieoznaczalne');
    expect(env.host.querySelectorAll('.vilda-lab-result-chart-point')).toHaveLength(0);
    expect(env.host.querySelectorAll('.vilda-clcr-history')).toHaveLength(0);
    expect(env.host.querySelector('.vilda-lab-hist-footer').textContent).not.toContain('Wykresy bez pasma norm');
    expect(env.host.querySelector('.vilda-lab-hist-footer').textContent).not.toContain('Różnica:');
    expect(evaluate).not.toHaveBeenCalled();
  });
  it('Klirens ma wspólne karty i tabelę, osobny filtr oraz zachowuje oryginalny rekord w swoich szczegółach', async () => {
    const env = srodowisko({ pamiec: [[`vilda-lab-hist-view-${PID}`, 'charts']] });
    const note = nota('fictional-clcr', '2026-10-25', { test: 'ACR (pełna metoda)', value: '45', valueNum: 45, unit: 'mg/g' }, { category: 'wynik-klirens' });
    const record = { noteId: note.id, patientId: PID, kind: 'exact', parameterKey: 'clcr:ACR', seriesKey: 'clcr:ACR|mg/g', label: note.labResult.test, method: 'Metoda (bez skrótu)', valueNum: 45, displayValue: '45', unit: 'mg/g', dateISO: note.clinicalDateISO, norm: '<30 mg/g', assessment: 'above', category: 'A2', tone: 'warning', status: 'recorded' };
    const projection = { measurements: [record], series: [{ seriesKey: record.seriesKey }], handledNoteIds: [note.id] };
    const projectPatientNotes = vi.fn(() => projection), details = vi.fn();
    const d = dane(); d.notes.push(note);
    d.series.push({ testKey: 'fictional-clcr', test: note.labResult.test, points: [punkt(note)] });
    const vault = sejf({ dane: d });
    const { wywolania } = otworz(env, vault, { clcrSavedResults: { projectPatientNotes }, openClcrResult: details });
    await gotowe(env);
    expect(teksty(env.host, '.vilda-lab-hist-heading')).toEqual(['Wyniki badań']);
    expect(env.host.querySelectorAll('.vilda-lab-hist-summary')).toHaveLength(0);
    expect(env.host.querySelectorAll('.vilda-lab-hist-card')).toHaveLength(3);
    expect(env.host.querySelectorAll('.vilda-lab-hist-card[data-source="clcr"]')).toHaveLength(1);
    const renal = env.host.querySelector('.vilda-lab-hist-card[data-parameter-key="clcr:ACR"]');
    expect(renal.querySelector('.vilda-lab-hist-card-name').textContent).toBe('ACR (pełna metoda)');
    expect(renal.querySelector('.vilda-lab-hist-series-context').textContent).toContain('Metoda (bez skrótu)');
    expect(renal.querySelectorAll('.vilda-lab-result-chart-point[data-note-id="fictional-clcr"]')).toHaveLength(1);
    renal.querySelector('.vilda-lab-hist-latest').click();
    expect(details).toHaveBeenCalledWith(expect.objectContaining({ patientId: PID, noteId: note.id, record, vault }));
    expect(details.mock.calls[0][0].record).toBe(record);
    expect(wywolania.edytor).toHaveLength(0);
    expect(projectPatientNotes.mock.calls[0][0]).toHaveLength(7);
    const filter = env.host.querySelector('.vilda-lab-hist-panel-select');
    filter.value = 'renal'; filter.dispatch('change');
    expect(env.host.querySelectorAll('.vilda-lab-hist-card[data-source="lab"]')).toHaveLength(0);
    expect(env.host.querySelectorAll('.vilda-lab-hist-card[data-source="clcr"]')).toHaveLength(1);
    przycisk(env, 'Tabela').click();
    expect(env.host.querySelectorAll('.vilda-lab-result-chart-point')).toHaveLength(0);
    expect(env.host.querySelectorAll('.vilda-lab-hist-result-row[data-note-id="fictional-clcr"]')).toHaveLength(1);
    env.host.querySelector('.vilda-lab-hist-result-row[data-note-id="fictional-clcr"]').click();
    expect(details).toHaveBeenCalledTimes(2);
    expect(details.mock.calls[1][0].record).toBe(record);
    filter.value = 'lab'; filter.dispatch('change');
    expect(env.host.querySelectorAll('.vilda-lab-hist-result-row[data-source="clcr"]')).toHaveLength(0);
    expect(env.host.querySelectorAll('.vilda-lab-hist-result-row[data-source="lab"]')).toHaveLength(4);
    filter.value = 'all'; filter.dispatch('change');
    expect(env.host.querySelectorAll('.vilda-lab-hist-result-row')).toHaveLength(5);
  });
  it.each([
    { label: 'dwa wyniki z operatorem', observations: [
      { id: 'bounded-1', date: '2026-05-01', display: '<30', value: null, comparator: '<' },
      { id: 'bounded-2', date: '2026-06-01', display: '>60', value: null, comparator: '>' },
    ] },
    { label: 'dwa wyniki bez daty', observations: [
      { id: 'undated-1', date: null, display: '45', value: 45 },
      { id: 'undated-2', date: null, display: '60', value: 60 },
    ] },
  ])('wykres bez punktów: $label pozostają dostępne jako osobne zapisy z właściwymi szczegółami', async ({ observations }) => {
    const env = srodowisko({ pamiec: [[`vilda-lab-hist-view-${PID}`, 'charts']] });
    const records = observations.map(item => ({ noteId: item.id, patientId: PID, parameterKey: 'clcr:ACR', seriesKey: 'clcr:ACR|mg/g',
      label: 'Albumina/kreatynina — ACR', kind: item.comparator ? 'censored' : 'exact', status: 'recorded',
      dateISO: item.date, displayValue: item.display, valueNum: item.value, comparator: item.comparator || null, unit: 'mg/g' }));
    const projection = { measurements: records, series: [{ seriesKey: records[0].seriesKey }], handledNoteIds: records.map(item => item.noteId) };
    const notes = observations.map(item => nota(item.id, item.date, { test: 'Albumina/kreatynina — ACR', value: item.display, unit: 'mg/g' }, { category: 'wynik-klirens' }));
    const open = vi.fn();
    const { wywolania } = otworz(env, sejf({ dane: { notes, series: [], treatment: [] } }), {
      clcrSavedResults: { projectPatientNotes: () => projection }, openClcrResult: open,
    });
    await gotowe(env);
    const card = env.host.querySelector('.vilda-lab-hist-card[data-source="clcr"]');
    expect(card).not.toBeNull();
    expect(card.querySelectorAll('svg')).toHaveLength(0);
    expect(card.querySelectorAll('.vilda-lab-result-chart-point')).toHaveLength(0);
    expect(card.querySelector('.vilda-lab-hist-no-chart')).not.toBeNull();
    const links = card.querySelectorAll('.vilda-lab-result-chart-record');
    expect(links).toHaveLength(2);
    expect(links.map(link => link.getAttribute('data-note-id')).sort()).toEqual(observations.map(item => item.id).sort());
    for (const item of observations) {
      const link = card.querySelector('.vilda-lab-result-chart-record[data-note-id="' + item.id + '"]');
      expect(txt(link.querySelector('.vilda-lab-result-chart-record-value'))).toBe(item.display + ' mg/g');
      const when = link.querySelector('.vilda-lab-result-chart-record-date');
      if (item.date) expect(when.getAttribute('datetime')).toBe(item.date);
      else { expect(when.getAttribute('datetime')).toBeNull(); expect(when.textContent).toBe('Bez daty badania'); }
      link.click();
      expect(open.mock.lastCall[0].noteId).toBe(item.id);
      expect(open.mock.lastCall[0].record).toBe(records.find(record => record.noteId === item.id));
    }
    expect(open).toHaveBeenCalledTimes(2);
    expect(wywolania.edytor).toHaveLength(0);
  });

  it('zwarta tabela: daty malejąco, kolor i norma z wpisu; różnica dopiero w szczegółach', async () => {
    const env = srodowisko();
    const d = dane();
    const undated = nota('tsh-undated', null, { test: 'TSH (tyreotropina)', testKey: 'tsh', value: '1', valueNum: 1, unit: 'mIU/L' });
    d.notes.push(undated);
    d.series[0].points.push(punkt(undated));
    otworz(env, sejf({ dane: d }));
    await gotowe(env);
    expect(teksty(env.host, '.vilda-lab-hist-heading')).toEqual(['Wyniki badań']);
    expect(env.host.querySelectorAll('.vilda-lab-hist-summary')).toHaveLength(0);
    expect(env.host.querySelectorAll('.vilda-lab-hist-result-row')).toHaveLength(5);
    expect(env.host.querySelectorAll('.vilda-lab-hist-date-group').map((g) => g.getAttribute('data-date-iso'))).toEqual(['2026-06-02', '2026-04-08', '']);
    expect(env.host.querySelectorAll('.vilda-lab-hist-date-heading').at(-1).textContent).toBe('Bez daty badania · data wpisu');
    const tsh = env.host.querySelector('.vilda-lab-hist-result-row[data-note-id="tsh-2"]');
    expect(teksty(tsh, '.vilda-lab-hist-cell-value.tone-below')).toEqual(['0,12']);
    expect(teksty(tsh, '.vilda-lab-hist-flag')).toEqual(['↓']);
    expect(txt(tsh.querySelector('.vilda-lab-hist-result-norm'))).toContain('0,27–4,2 mIU/L');
    expect(env.host.querySelector('.vilda-lab-hist-status')).toBeNull();
    tsh.click();
    const details = env.doc.body.querySelector('.vilda-lab-hist-result-details[data-note-id="tsh-2"]');
    expect(details.textContent).toContain('Zmiana: +0,07');
    expect(txt(details)).toContain('po 55 dniach');
    const ft4 = env.host.querySelector('.vilda-lab-hist-result-row[data-note-id="ft4-1"]');
    expect(teksty(ft4, '.vilda-lab-hist-cell-value.tone-neutral.is-converted')).toEqual(['15,4']);
    expect(teksty(ft4, '.vilda-lab-hist-result-norm')).toEqual(['—']);
    expect(ft4.querySelector('.vilda-lab-hist-flag')).toBeNull();
  });

  it('wykres: prawdziwy renderer rysuje wyłącznie zapisane normy i otwiera dokładny wpis bez ponownej oceny', async () => {
    const env = srodowisko({ pamiec: [[`vilda-lab-hist-view-${PID}`, 'charts']] });
    const evaluate = vi.spyOn(env.win.LabUnitConverter, 'evaluate');
    otworz(env, sejf());
    await gotowe(env);
    expect(env.host.querySelectorAll('.vilda-lab-hist-card').map((c) => c.getAttribute('data-series'))).toEqual(['tsh', 'ft4']);
    const tsh = env.host.querySelector('.vilda-lab-hist-card[data-series="tsh"]');
    expect(tsh.querySelectorAll('.vilda-lab-result-chart-point').map((p) => [p.getAttribute('data-note-id'), p.getAttribute('data-tone')])).toEqual([['tsh-1', 'below'], ['tsh-2', 'below']]);
    expect(tsh.querySelectorAll('.vilda-lab-result-chart-band')).toHaveLength(2);
    expect(tsh.querySelectorAll('.vilda-lab-result-chart-bound').map((p) => p.getAttribute('data-low'))).toEqual(['0.27', '0.27', '0.27', '0.27']);
    const ft4 = env.host.querySelector('.vilda-lab-hist-card[data-series="ft4"]');
    const values = ft4.querySelectorAll('.vilda-lab-result-chart-point').map((p) => Number(p.getAttribute('data-value')));
    expect(values[0]).toBeCloseTo(15.444, 12);
    expect(values[1]).toBe(17);
    expect(ft4.querySelectorAll('.vilda-lab-result-chart-band')).toHaveLength(0);
    expect(evaluate).not.toHaveBeenCalled();
    tsh.querySelector('.vilda-lab-result-chart-point[data-note-id="tsh-1"]').click();
    expect(env.doc.body.querySelector('.vilda-lab-hist-result-details').getAttribute('data-note-id')).toBe('tsh-1');
  });

  it('wspólne okno jest poza listą wyników i po zamknięciu zachowuje te same karty, punkt oraz przewinięcie', async () => {
    const env = srodowisko({ pamiec: [[`vilda-lab-hist-view-${PID}`, 'charts']] });
    otworz(env, sejf());
    await gotowe(env);
    const cards = env.host.querySelectorAll('.vilda-lab-hist-card');
    const anchor = cards[0].querySelector('.vilda-lab-result-chart-point[data-note-id="tsh-1"]');
    env.host.scrollTop = 93; env.host.scrollLeft = 17;
    anchor.focus(); anchor.click();
    const dialog = env.doc.body.querySelector('#labResultDetailsDialog');
    expect(dialog.hasAttribute('open')).toBe(true);
    expect(dialog.classList.contains('vilda-result-details-dialog')).toBe(true);
    expect(env.host.contains(dialog)).toBe(false);
    expect(env.host.querySelectorAll('.vilda-lab-hist-result-details')).toHaveLength(0);
    expect(env.host.querySelectorAll('.vilda-lab-hist-card')).toEqual(cards);
    expect(env.doc.body.querySelector('.vilda-lab-hist-result-details').getAttribute('data-note-id')).toBe('tsh-1');
    env.doc.body.querySelector('.vilda-lab-hist-details-close').click();
    expect(env.doc.body.querySelector('#labResultDetailsDialog')).toBeNull();
    expect(env.host.querySelectorAll('.vilda-lab-hist-card')).toEqual(cards);
    expect(env.doc.activeElement).toBe(anchor);
    expect([env.host.scrollTop, env.host.scrollLeft]).toEqual([93, 17]);
  });

  it('dotyk wybiera starszy punkt bez otwarcia okna, a stały przycisk Szczegóły otwiera dokładnie ten zapis', async () => {
    const env = srodowisko({ pamiec: [[`vilda-lab-hist-view-${PID}`, 'charts']] });
    const { wywolania } = otworz(env, sejf());
    await gotowe(env);
    const card = env.host.querySelector('.vilda-lab-hist-card[data-series="tsh"]');
    const anchor = card.querySelector('.vilda-lab-result-chart-point[data-note-id="tsh-1"]');
    const detailsButton = card.querySelector('.vilda-lab-hist-chart-details');
    const touch = type => (anchor.sluchacze.get(type) || []).forEach(listener => listener({
      type, target: anchor, pointerType: 'touch', pointerId: 7, clientX: 50, clientY: 80,
      preventDefault() {}, stopImmediatePropagation() {},
    }));
    touch('pointerdown'); touch('pointerup');
    expect(env.doc.body.querySelector('#labResultDetailsDialog')).toBeNull();
    expect(anchor.getAttribute('aria-pressed')).toBe('true');
    expect(card.querySelector('.vilda-lab-hist-chart-details')).toBe(detailsButton);
    expect(env.host.querySelectorAll('.vilda-lab-result-chart-chooser')).toHaveLength(0);
    expect(wywolania.edytor).toHaveLength(0);
    detailsButton.click();
    expect(env.doc.body.querySelector('.vilda-lab-hist-result-details').getAttribute('data-note-id')).toBe('tsh-1');
    expect(wywolania.edytor).toHaveLength(0);
  });

  it('anulowanie usunięcia zachowuje szczegóły i zapis tego samego pacjenta', async () => {
    const env = srodowisko(), vault = sejf();
    const deleted = vi.fn(async () => false);
    const { wywolania } = otworz(env, vault, { deleteNote: deleted });
    await gotowe(env);
    const anchor = env.host.querySelector('.vilda-lab-hist-result-row[data-note-id="tsh-2"]');
    anchor.focus(); anchor.click();
    const original = await vault.getPatientNote('tsh-2');
    przycisk(env, 'Usuń wpis').click();
    await vi.waitFor(() => expect(deleted).toHaveBeenCalledOnce());
    await vi.waitFor(() => expect(env.doc.body.querySelector('.vilda-lab-hist-result-details')?.getAttribute('data-note-id')).toBe('tsh-2'));
    expect(deleted).toHaveBeenCalledWith(expect.objectContaining({ note: original }));
    expect(await vault.getPatientNote('tsh-2')).toEqual(original);
    expect(wywolania.zmiany).toBe(0);
    expect(env.host.querySelectorAll('.vilda-lab-hist-result-row')).toHaveLength(4);
  });

  it('bez modułu renderera (stary artefakt w cache): karty z napisem i działająca neutralna tabela', async () => {
    const env = srodowisko({ bezEksportu: true, pamiec: [[`vilda-lab-hist-view-${PID}`, 'charts']] });
    otworz(env, sejf());
    await gotowe(env);
    expect(teksty(env.host, '.vilda-lab-hist-chart')).toEqual(['Wykres niedostępny — odśwież stronę.', 'Wykres niedostępny — odśwież stronę.']);
    expect(env.host.querySelectorAll('.vilda-lab-hist-flag')).toEqual([]);
    przycisk(env, 'Tabela').click();
    expect(env.host.querySelectorAll('.vilda-lab-hist-result-row')).toHaveLength(4);
    expect(env.host.querySelectorAll('.vilda-lab-hist-cell-value.tone-neutral')).toHaveLength(4);
  });

  it('nierozpoznana jednostka zachowuje surowy zapis bez dopisywania jednostki pozostałej serii', async () => {
    const env = srodowisko();
    const d = dane();
    const unknown = nota('tsh-unknown', '2026-06-03', { test: 'TSH (tyreotropina)', testKey: 'tsh', value: '12 umownych', valueNum: 12, unit: 'umownych' });
    d.notes.push(unknown);
    d.series[0].points.push(punkt(unknown));
    otworz(env, sejf({ dane: d }));
    await gotowe(env);
    const row = env.host.querySelector('.vilda-lab-hist-result-row[data-note-id="tsh-unknown"]');
    expect(teksty(row, '.vilda-lab-hist-cell-value.tone-neutral')).toEqual(['12 umownych']);
    expect(row.querySelectorAll('.vilda-lab-hist-result-unit')).toHaveLength(0);
    expect(row.textContent).not.toContain('mIU/L');
    expect(teksty(row, '.vilda-lab-hist-result-norm')).toEqual(['—']);
    row.click();
    const details = env.doc.body.querySelector('.vilda-lab-hist-result-details');
    expect(teksty(details, '.vilda-lab-hist-detail-value.tone-neutral')).toEqual(['12 umownych']);
    expect(details.querySelector('.vilda-lab-hist-detail-value').parentNode.querySelectorAll('.vilda-lab-hist-result-unit')).toHaveLength(0);
    przycisk(env, 'Wykresy').click();
    expect(env.host.querySelector('.vilda-lab-result-chart-point[data-note-id="tsh-unknown"]')).toBeNull();
  });

  it('komentarz i różnica w szczegółach, leczenie w osobnej zwiniętej sekcji; oryginalny zapis po konwersji zachowany', async () => {
    const env = srodowisko();
    otworz(env, sejf());
    await gotowe(env);
    expect(env.host.querySelectorAll('.vilda-lab-hist-result-row').map((r) => r.getAttribute('data-note-id'))).toEqual(['tsh-2', 'ft4-2', 'tsh-1', 'ft4-1']);
    expect(env.doc.body.querySelector('.vilda-lab-hist-result-comment')).toBeNull();
    expect(env.host.querySelector('.vilda-lab-hist-treatment').open).not.toBe(true);
    expect(env.host.querySelector('.vilda-lab-hist-treatment').textContent).toContain('Tiamazol · zmiana dawki · 10 mg');
    env.host.querySelector('.vilda-lab-hist-result-row[data-note-id="tsh-1"]').click();
    expect(teksty(env.doc.body, '.vilda-lab-hist-result-comment')).toEqual(['redukcja tiamazolu do 10 mg']);
    expect(env.doc.body.querySelector('.vilda-lab-hist-result-comment').textContent).not.toContain('Norma:');
    env.host.querySelector('.vilda-lab-hist-result-row[data-note-id="ft4-1"]').click();
    expect(txt(env.doc.body.querySelector('.vilda-lab-hist-result-details'))).toContain('Zapisano: 1,2 ng/dL');
    expect(env.host.querySelector('.vilda-lab-hist-cell-value.is-converted').textContent).toBe('15,4');
  });
});

describe('zakładka Badania: przełączniki i preferencje', () => {
  async function clampedViewport(tableHeight = () => 550) {
    const env = srodowisko(), styles = new Map(), frames = [];
    const scroll = env.doc.body.appendChild(env.doc.createElement('div'));
    scroll.appendChild(env.host);
    let top = 0;
    Object.defineProperty(scroll, 'clientHeight', { value: 500 });
    Object.defineProperty(scroll, 'scrollHeight', { get: () => (
      env.host.querySelector('.vilda-lab-hist-card') ? 1000 : tableHeight()
    ) + (parseFloat(styles.get('--vilda-lab-hist-scroll-reserve')) || 0) });
    Object.defineProperty(scroll, 'scrollTop', {
      get: () => Math.min(top, scroll.scrollHeight - scroll.clientHeight),
      set: value => { top = Math.max(0, Math.min(value, scroll.scrollHeight - scroll.clientHeight)); },
    });
    env.win.requestAnimationFrame = callback => { frames.push(callback); };
    const { widok } = otworz(env, sejf());
    await gotowe(env);
    const section = env.host.querySelector('.vilda-lab-hist');
    section.style = { setProperty: (name, value) => styles.set(name, value), removeProperty: name => styles.delete(name) };
    return { ...env, styles, scroll, section, widok, flush: () => frames.splice(0).forEach(callback => callback()) };
  }

  it('segment Tabela | Wykresy z aria-pressed; domyślnie tabela, wybór zapamiętany per pacjent', async () => {
    const env = srodowisko();
    otworz(env, sejf());
    await gotowe(env);
    const stan = () => env.host.querySelectorAll('.vilda-lab-hist-segment-btn').map((b) => [b.textContent, b.getAttribute('aria-pressed')]);
    expect(stan()).toEqual([['Tabela', 'true'], ['Wykresy', 'false']]);
    expect(env.host.querySelector('.vilda-lab-hist-segment').getAttribute('role')).toBe('group');
    przycisk(env, 'Wykresy').click();
    expect(stan()).toEqual([['Tabela', 'false'], ['Wykresy', 'true']]);
    expect(env.pamiec.get(`vilda-lab-hist-view-${PID}`)).toBe('charts');
    expect(env.host.querySelectorAll('.vilda-lab-hist-card')).toHaveLength(2);
    expect(env.host.querySelectorAll('.vilda-lab-hist-result-row')).toHaveLength(0);
  });

  it('zmiana Tabela/Wykresy i łączenia punktów zachowuje toolbar, fokus i przewinięcie przodków', async () => {
    const env = srodowisko();
    const scroll = env.doc.body.appendChild(env.doc.createElement('div'));
    scroll.appendChild(env.host);
    scroll.scrollTop = 240; scroll.scrollLeft = 7;
    env.win.scrollX = 3; env.win.scrollY = 120;
    env.win.scrollTo = (x, y) => { env.win.scrollX = x; env.win.scrollY = y; };
    const frames = [];
    env.win.requestAnimationFrame = callback => { frames.push(callback); };
    otworz(env, sejf());
    await gotowe(env);
    const toolbar = env.host.querySelector('.vilda-lab-hist-toolbar');
    const selector = env.host.querySelector('.vilda-lab-hist-panel-select');
    const search = env.host.querySelector('.vilda-lab-hist-search-input');
    const charts = przycisk(env, 'Wykresy'), table = przycisk(env, 'Tabela');
    const join = env.host.querySelector('.vilda-lab-hist-join-input');
    const joinLabel = env.host.querySelector('.vilda-lab-hist-join');
    expect(join.checked).toBe(true);
    expect(joinLabel.hidden).toBe(true);
    const results = env.host.querySelector('.vilda-lab-hist-results');
    const remove = results.removeChild.bind(results);
    results.removeChild = child => { scroll.scrollTop = 0; env.win.scrollY = 0; return remove(child); };
    charts.focus(); charts.click();
    expect(env.host.querySelector('.vilda-lab-hist-toolbar')).toBe(toolbar);
    expect(env.host.querySelector('.vilda-lab-hist-panel-select')).toBe(selector);
    expect(env.host.querySelector('.vilda-lab-hist-search-input')).toBe(search);
    expect(env.host.querySelector('.vilda-lab-hist-join-input')).toBe(join);
    expect(env.doc.activeElement).toBe(charts);
    expect(scroll.scrollTop).toBe(240); expect(scroll.scrollLeft).toBe(7);
    expect([env.win.scrollX, env.win.scrollY]).toEqual([3, 120]);
    expect(joinLabel.hidden).toBe(false);
    expect(env.host.querySelector('.vilda-lab-hist-card[data-series="tsh"]').querySelectorAll('.vilda-lab-result-chart-line')).toHaveLength(1);
    scroll.scrollTop = 0; env.win.scrollY = 0;
    frames.splice(0).forEach(callback => callback());
    expect(scroll.scrollTop).toBe(240); expect(env.win.scrollY).toBe(120);
    join.focus(); join.checked = false; join.dispatch('change');
    expect(env.doc.activeElement).toBe(join);
    expect(env.host.querySelectorAll('.vilda-lab-result-chart-line')).toHaveLength(0);
    table.focus(); table.click();
    expect(env.doc.activeElement).toBe(table);
    expect(joinLabel.hidden).toBe(true);
    charts.click();
    expect(join.checked).toBe(false);
    expect(env.host.querySelectorAll('.vilda-lab-result-chart-line')).toHaveLength(0);
  });

  it('krótsza tabela dostaje tylko brakującą rezerwę po stopce, a dłuższy wykres nie zachowuje pustego ogona', async () => {
    const env = await clampedViewport();
    const toolbar = env.host.querySelector('.vilda-lab-hist-toolbar');
    expect(env.styles.has('--vilda-lab-hist-scroll-reserve')).toBe(false);
    przycisk(env, 'Wykresy').click(); env.flush();
    env.scroll.scrollTop = 240;
    przycisk(env, 'Tabela').focus(); przycisk(env, 'Tabela').click();
    expect(env.styles.get('--vilda-lab-hist-scroll-reserve')).toBe('190px');
    expect(env.scroll.scrollTop).toBe(240);
    env.flush();
    expect(env.styles.get('--vilda-lab-hist-scroll-reserve')).toBe('190px');
    expect(env.host.querySelector('.vilda-lab-hist-toolbar')).toBe(toolbar);
    const children = env.section.children;
    expect(children.indexOf(env.host.querySelector('.vilda-lab-hist-footer')))
      .toBe(children.indexOf(env.host.querySelector('.vilda-lab-hist-results')) + 1);
    przycisk(env, 'Wykresy').click(); env.flush();
    expect(env.styles.has('--vilda-lab-hist-scroll-reserve')).toBe(false);
    expect(env.scroll.scrollTop).toBe(240);
  });

  it('utrzymuje pozycję, gdy powłoka skróci obszar przewijania klatkę po przełączeniu na tabelę', async () => {
    let tableHeight = 686;
    const env = await clampedViewport(() => tableHeight);
    przycisk(env, 'Wykresy').click();
    env.flush();
    env.flush();
    env.scroll.scrollTop = 158;
    przycisk(env, 'Tabela').click();
    env.flush();
    expect(env.scroll.scrollTop).toBe(158);
    expect(env.styles.has('--vilda-lab-hist-scroll-reserve')).toBe(false);
    tableHeight = 638;
    expect(env.scroll.scrollTop).toBe(138);
    env.flush();
    expect(env.scroll.scrollTop).toBe(158);
    expect(env.styles.get('--vilda-lab-hist-scroll-reserve')).toBe('20px');
  });

  it('zachowuje przewinięcie, gdy powłoka chowa strzałkę stopki po dwóch klatkach ramki', async () => {
    let tableHeight = 690;
    const env = await clampedViewport(() => tableHeight);
    const arrow = env.doc.body.appendChild(env.doc.createElement('button'));
    arrow.setAttribute('data-vilda-footer-scroll-top', '');
    function layoutFooter() {
      arrow.hidden = !env.host.querySelector('.vilda-lab-hist-card');
      tableHeight = arrow.hidden ? 642 : 690;
    }
    env.win.parent = { VildaShell: {}, VildaHeaderLayout: { refreshNow: layoutFooter } };
    Object.defineProperty(env.win, 'scrollY', { get: () => env.scroll.scrollTop });
    przycisk(env, 'Wykresy').click(); env.flush(); env.flush();
    env.scroll.scrollTop = 162;
    przycisk(env, 'Tabela').click(); env.flush(); env.flush();
    // W WebKit pomiar stopki w hoście może wystąpić później niż obie klatki ramki.
    layoutFooter();
    expect(arrow.hidden).toBe(true);
    expect(env.scroll.scrollTop).toBe(162);
    expect(env.styles.get('--vilda-lab-hist-scroll-reserve')).toBe('20px');
    przycisk(env, 'Wykresy').click(); env.flush(); env.flush();
    expect(arrow.hidden).toBe(false);
    expect(env.styles.has('--vilda-lab-hist-scroll-reserve')).toBe(false);
    expect(env.scroll.scrollTop).toBe(162);
  });

  it('zapytanie, filtr i odświeżenie usuwają rezerwę; spóźniona klatka przełącznika nie przywraca starego przewinięcia', async () => {
    const env = await clampedViewport();
    const shortView = () => {
      przycisk(env, 'Wykresy').click(); env.flush();
      env.scroll.scrollTop = 240;
      przycisk(env, 'Tabela').click();
      expect(env.styles.get('--vilda-lab-hist-scroll-reserve')).toBe('190px');
    };
    shortView();
    const search = env.host.querySelector('.vilda-lab-hist-search-input');
    search.value = 'TSH'; search.dispatch('input');
    expect(env.styles.has('--vilda-lab-hist-scroll-reserve')).toBe(false);
    env.flush();
    expect(env.styles.has('--vilda-lab-hist-scroll-reserve')).toBe(false);
    expect(env.scroll.scrollTop).toBe(50);
    shortView();
    const filter = env.host.querySelector('.vilda-lab-hist-panel-select');
    filter.value = 'thyroid'; filter.dispatch('change');
    env.flush();
    expect(env.styles.has('--vilda-lab-hist-scroll-reserve')).toBe(false);
    expect(env.scroll.scrollTop).toBe(50);
    shortView();
    await env.widok.refresh(); env.flush();
    expect(env.styles.has('--vilda-lab-hist-scroll-reserve')).toBe(false);
    expect(env.scroll.scrollTop).toBe(50);
  });

  it('telefon (≤480 px) bez zapisanej preferencji: domyślnie Tabela (decyzja 6.17)', async () => {
    const env = srodowisko({ waski: true });
    otworz(env, sejf());
    await gotowe(env);
    expect(przycisk(env, 'Tabela').getAttribute('aria-pressed')).toBe('true');
    expect(env.host.querySelectorAll('.vilda-lab-hist-date-group')).toHaveLength(2);
    expect(env.host.querySelectorAll('.vilda-lab-hist-result-row')).toHaveLength(4);
  });

  it('selektor panelu i wyszukiwanie filtrują te same dane; zmiana widoku zachowuje filtry', async () => {
    const env = srodowisko();
    const prolaktyna = nota('prl-1', '2026-05-20', { test: 'Prolaktyna (PRL)', testKey: 'prolactin', value: '12', valueNum: 12, unit: 'ng/mL' });
    const d = dane();
    otworz(env, sejf({ dane: { series: [...d.series, { testKey: 'prolactin', test: 'Prolaktyna (PRL)', points: [punkt(prolaktyna)] }], notes: [...d.notes, prolaktyna] } }));
    await gotowe(env);
    const selector = env.host.querySelector('.vilda-lab-hist-panel-select');
    expect(selector.querySelectorAll('option').map((o) => [o.value, o.textContent])).toEqual([['all', 'Wszystkie wyniki'], ['lab', 'Wyniki lab.'], ['thyroid', 'Tarczyca'], ['other', 'Inne'], ['renal', 'Klirens']]);
    expect(selector.querySelector('optgroup').getAttribute('label')).toBe('Wyniki laboratoryjne');
    expect(env.host.querySelector('.vilda-lab-hist-select-arrow svg').getAttribute('width')).toBe('16');
    selector.value = 'other'; selector.dispatch('change');
    expect(env.host.querySelectorAll('.vilda-lab-hist-result-row').map((r) => r.getAttribute('data-note-id'))).toEqual(['prl-1']);
    const search = env.host.querySelector('.vilda-lab-hist-search-input');
    search.value = 'TSH'; search.dispatch('input');
    expect(env.host.querySelectorAll('.vilda-lab-hist-result-row')).toHaveLength(0);
    expect(env.host.querySelector('.vilda-lab-hist-results').textContent).toContain('Brak wyników pasujących');
    selector.value = 'all'; selector.dispatch('change');
    expect(env.host.querySelectorAll('.vilda-lab-hist-result-row')).toHaveLength(2);
    przycisk(env, 'Wykresy').click();
    expect(env.host.querySelector('.vilda-lab-hist-search-input').value).toBe('TSH');
    expect(env.host.querySelectorAll('.vilda-lab-hist-card').map((c) => c.getAttribute('data-series'))).toEqual(['tsh']);
    env.host.querySelector('.vilda-lab-hist-search-clear').click();
    expect(env.host.querySelectorAll('.vilda-lab-hist-card')).toHaveLength(3);
    expect(env.host.querySelector('.vilda-lab-hist-search-input')).toBe(env.doc.activeElement);
  });
});

describe('zakładka Badania: akcje', () => {
  // P-BADANIA-WEJSCIE (decyzja właściciela 2026-11-15): nowego wyniku zakładka nie wpisuje ręcznie — taki wpis
  // zapisywał się bez oceny. Edytor zostaje dla zapisanych wpisów; jego zapis odświeża zakładkę i kartę jak dotąd.
  it('nagłówek nie ma ręcznego „+ Dodaj wynik”; zapis w edytorze (edycja wpisu) odświeża zakładkę i kartę', async () => {
    vi.useFakeTimers();
    const env = srodowisko();
    const vault = sejf();
    const { wywolania } = otworz(env, vault);
    await gotowe(env);
    expect(przycisk(env, '+ Dodaj wynik')).toBeUndefined();
    expect(env.host.querySelector('.vilda-lab-hist-add')).toBeNull();
    env.host.querySelector('.vilda-lab-hist-result-row[data-note-id="tsh-2"]').click();
    przycisk(env, 'Edytuj wpis').click();
    await vi.waitFor(() => expect(wywolania.edytor).toHaveLength(1));
    expect(wywolania.edytor[0].note.id).toBe('tsh-2');
    const przed = vault.odczyty;
    wywolania.edytor[0].onSaved();
    expect(wywolania.zmiany).toBe(1);
    await vi.runOnlyPendingTimersAsync();
    expect(vault.odczyty).toBe(przed + 1);
  });

  // P-OCZEKUJACE-WYNIKI (decyzje właściciela 2026-11-15): przy oczekującym wyniku dwie akcje; ręcznego wpisu wartości
  // w edytorze karty już nie ma. Wejście do przelicznika jak w nagłówku: odnośnik tylko dla pacjenta wczytanego.
  const akcje = (env) => env.host.querySelectorAll('.vilda-lab-hist-pending-actions').flatMap((box) => box.children.map((el) => el.textContent));
  it('oczekujący wynik, pacjent wczytany: odnośnik do Jednostek lab. z wpisem i badaniem z listy oraz „Opisz wynik”; edytor się nie otwiera', async () => {
    const env = srodowisko({ pamiec: [['vildaCurrentPatientId', PID]] });
    const { wywolania } = otworz(env, sejf());
    await gotowe(env);
    expect(teksty(env.host, '.vilda-lab-hist-pending-title')).toEqual(['Kontrola TSH · termin 16.06.26']);
    expect(akcje(env)).toEqual(['Wpisz wynik →', 'Opisz wynik']);
    const link = env.host.querySelector('a.vilda-lab-hist-pending-enter');
    // Wpis ma badanie z listy (testKey): przelicznik otworzy je od razu.
    expect(link.getAttribute('href')).toBe('przelicznik-jednostek.html?oczekujacy=zlecenie-1&badanie=tsh');
    // Poza powłoką działa zwykły odnośnik.
    expect(link.click().domyslneZatrzymane).toBe(false);
    expect(wywolania.edytor).toHaveLength(0);
    expect(teksty(env.host, '.vilda-lab-hist-pending-help')).toEqual([expect.stringContaining('„Wpisz wynik →” otwiera Jednostki lab. z tym oczekującym wynikiem')]);
  });

  it('oczekujący wynik bez badania z listy (nazwa wpisana odręcznie): odnośnik niesie tylko wpis — badania aplikacja nie zgaduje', async () => {
    const env = srodowisko({ pamiec: [['vildaCurrentPatientId', PID]] });
    const d = dane();
    d.notes.find((n) => n.id === 'zlecenie-1').labResult = null;
    otworz(env, sejf({ dane: d }));
    await gotowe(env);
    expect(env.host.querySelector('a.vilda-lab-hist-pending-enter').getAttribute('href')).toBe('przelicznik-jednostek.html?oczekujacy=zlecenie-1');
  });

  it('oczekujący wynik, pacjent niewczytany: przycisk, który najpierw wczytuje pacjenta i niesie adres wpisu; nigdy odnośnik', async () => {
    const env = srodowisko();
    const wczytania = [];
    otworz(env, sejf(), { loadPatient: (cel) => wczytania.push(cel) });
    await gotowe(env);
    expect(akcje(env)).toEqual(['Wczytaj pacjenta i wpisz wynik →', 'Opisz wynik']);
    expect(env.host.querySelectorAll('.vilda-lab-hist-pending a')).toHaveLength(0);
    przycisk(env, 'Wczytaj pacjenta i wpisz wynik →').click();
    expect(wczytania).toEqual([{ href: 'przelicznik-jednostek.html?oczekujacy=zlecenie-1&badanie=tsh' }]);
  });

  it('oczekujący wynik bez drogi wczytania: zostaje sam „Opisz wynik” z wyjaśnieniem; bez operacji sejfu — bez akcji', async () => {
    const env = srodowisko();
    otworz(env, sejf());
    await gotowe(env);
    expect(akcje(env)).toEqual(['Opisz wynik']);
    expect(teksty(env.host, '.vilda-lab-hist-pending-help')).toEqual([expect.stringContaining('Wynik liczbowy wpiszesz w Jednostkach lab. po wczytaniu tego pacjenta')]);
    const bez = srodowisko();
    otworz(bez, sejf({ bezOpisu: true }));
    await gotowe(bez);
    expect(teksty(bez.host, '.vilda-lab-hist-pending-title')).toEqual(['Kontrola TSH · termin 16.06.26']);
    expect(bez.host.querySelector('.vilda-lab-hist-pending-actions')).toBeNull();
    expect(bez.host.querySelector('.vilda-lab-hist-pending-help')).toBeNull();
  });

  it('„Przypomnienia →” ukryte przy pustej liście, widoczne i otwierające arkusz, gdy lista ma wpisy', async () => {
    const pusta = srodowisko();
    otworz(pusta, sejf());
    await gotowe(pusta);
    expect(przycisk(pusta, 'Przypomnienia →').hidden).toBe(true);
    const env = srodowisko();
    const lista = [{ patientId: PID, patientName: 'Fikcyjna', notes: [{ id: 'zlecenie-1' }] }];
    const { wywolania } = otworz(env, sejf({ przypomnienia: lista }));
    await gotowe(env);
    const link = przycisk(env, 'Przypomnienia →');
    expect(link.hidden).toBe(false);
    link.click();
    expect(wywolania.przypomnienia).toEqual([lista]);
  });

  it('klik w wynik otwiera szczegóły, dopiero „Edytuj wpis” otwiera właściwą notatkę; zamknięcie przywraca fokus', async () => {
    const env = srodowisko();
    const { wywolania } = otworz(env, sejf());
    await gotowe(env);
    const anchor = env.host.querySelector('.vilda-lab-hist-result-row[data-note-id="tsh-2"]');
    anchor.focus(); anchor.click();
    expect(env.doc.body.querySelector('.vilda-lab-hist-result-details').getAttribute('data-note-id')).toBe('tsh-2');
    expect(wywolania.edytor).toHaveLength(0);
    expect(env.doc.body.querySelector('#labResultDetailsDialog').contains(env.doc.activeElement)).toBe(true);
    env.doc.body.querySelector('.vilda-lab-hist-details-close').click();
    expect(env.doc.body.querySelector('.vilda-lab-hist-result-details')).toBeNull();
    expect(env.doc.activeElement).toBe(anchor);
    anchor.click();
    przycisk(env, 'Edytuj wpis').click();
    await vi.waitFor(() => expect(wywolania.edytor).toHaveLength(1));
    expect(wywolania.edytor[0].note.id).toBe('tsh-2');
    expect(wywolania.edytor[0].template).toBeUndefined();
    expect(env.doc.body.querySelector('.vilda-lab-hist-result-details')).toBeNull();
  });

  it('pacjent wczytany: karta badania prowadzi do przelicznika z tym badaniem (6.23); nagłówek bez badania; w powłoce przez jej trasę', async () => {
    const env = srodowisko({ pamiec: [[`vilda-lab-hist-view-${PID}`, 'charts'], ['vildaCurrentPatientId', PID]] });
    otworz(env, sejf());
    await gotowe(env);
    const karty = env.host.querySelectorAll('a.vilda-lab-hist-card-check');
    expect(karty.map((a) => [a.textContent, a.getAttribute('href')])).toEqual([
      ['Nowy wynik TSH →', 'przelicznik-jednostek.html?badanie=tsh'],
      ['Nowy wynik fT4 →', 'przelicznik-jednostek.html?badanie=ft4'],
    ]);
    const naglowek = env.host.querySelector('a.vilda-lab-hist-check');
    expect([naglowek.textContent, naglowek.getAttribute('href')]).toEqual(['Dodaj wyniki →', 'przelicznik-jednostek.html']);
    // Poza powłoką zwykły odnośnik (bez przechwycenia kliknięcia).
    expect(karty[0].click().domyslneZatrzymane).toBe(false);
    // W ramce powłoki: trasa „lab” z adresem badania; nagłówek — sama trasa.
    const navigate = vi.fn();
    env.doc.documentElement.classList.add('vilda-embedded');
    env.win.parent = { VildaShell: { navigate } };
    expect(karty[0].click().domyslneZatrzymane).toBe(true);
    naglowek.click();
    expect(navigate.mock.calls).toEqual([['lab', true, 'przelicznik-jednostek.html?badanie=tsh'], ['lab', true]]);
  });

  it('P-BADANIA-WEJSCIE: karta pacjenta niewczytanego — jeden przycisk wczytuje pacjenta drogą karty i dopiero potem otwiera przelicznik', async () => {
    // Nikt nie jest wczytany albo wczytany jest ktoś inny: wynik z przelicznika trafiłby do niewłaściwej osoby albo donikąd.
    for (const pamiec of [[], [['vildaCurrentPatientId', 'fikcyjny-inny-pacjent']]]) {
      const wczytania = [];
      const env = srodowisko({ pamiec: [[`vilda-lab-hist-view-${PID}`, 'charts'], ...pamiec] });
      otworz(env, sejf(), { loadPatient: (cel) => wczytania.push(cel) });
      await gotowe(env);
      const akcje = env.host.querySelector('.vilda-lab-hist-actions').children;
      expect(akcje.map((el) => [el.tagName, el.textContent])).toEqual([['BUTTON', 'Wczytaj pacjenta i dodaj wyniki →']]);
      expect(env.host.querySelector('a.vilda-lab-hist-check')).toBeNull();
      expect(env.host.querySelector('.vilda-lab-hist-entry-hint')).toBeNull();
      // W ramce powłoki też bez nawigacji: najpierw wczytanie, przejście robi karta po nim.
      const navigate = vi.fn();
      env.doc.documentElement.classList.add('vilda-embedded');
      env.win.parent = { VildaShell: { navigate } };
      przycisk(env, 'Wczytaj pacjenta i dodaj wyniki →').click();
      expect(wczytania).toEqual([{ href: null }]);
      // Akcja przy wykresie mówi, że wczyta pacjenta, i niesie badanie do przelicznika. To przycisk, nie <a>:
      // w ramce powłoki odnośnik do strony aplikacji przechwytuje vilda_chrome.js i od razu przełącza trasę.
      expect(env.host.querySelectorAll('a.vilda-lab-hist-card-check')).toHaveLength(0);
      const karty = env.host.querySelectorAll('button.vilda-lab-hist-card-check');
      expect(karty.map((b) => [b.textContent, b.getAttribute('href'), b.type])).toEqual([
        ['Wczytaj i dodaj TSH →', null, 'button'],
        ['Wczytaj i dodaj fT4 →', null, 'button'],
      ]);
      karty[1].click();
      expect(wczytania).toEqual([{ href: null }, { href: 'przelicznik-jednostek.html?badanie=ft4' }]);
      expect(navigate).not.toHaveBeenCalled();
    }
  });

  it('P-BADANIA-WEJSCIE: bez drogi wczytania (strona bez formularza) zakładka pacjenta niewczytanego pokazuje tylko podpowiedź', async () => {
    const env = srodowisko({ pamiec: [[`vilda-lab-hist-view-${PID}`, 'charts']] });
    otworz(env, sejf());
    await gotowe(env);
    const akcje = env.host.querySelector('.vilda-lab-hist-actions').children;
    expect(akcje.map((el) => [el.tagName, el.textContent])).toEqual([['P', 'Wyniki dodasz w Jednostkach lab. po wczytaniu tego pacjenta z Bazy pacjentów.']]);
    expect(env.host.querySelectorAll('.vilda-lab-hist-card-check')).toHaveLength(0);
    expect(env.host.querySelectorAll('.vilda-lab-hist-card')).toHaveLength(2);
  });

  it('P-BADANIA-WEJSCIE: poza powłoką stan pacjenta sprawdzany także przy kliknięciu — odnośnik narysowany dla wczytanego nie przenosi, gdy formularz ma już kogoś innego', async () => {
    const wczytania = [];
    const env = srodowisko({ pamiec: [[`vilda-lab-hist-view-${PID}`, 'charts'], ['vildaCurrentPatientId', PID]] });
    otworz(env, sejf(), { loadPatient: (cel) => wczytania.push(cel) });
    await gotowe(env);
    const naglowek = env.host.querySelector('a.vilda-lab-hist-check');
    const skrot = env.host.querySelector('a.vilda-lab-hist-package');
    // Formularz zmienił pacjenta, gdy karta była otwarta: zwykła nawigacja odnośnika jest zatrzymana.
    env.pamiec.set('vildaCurrentPatientId', 'fikcyjny-inny-pacjent');
    expect(naglowek.click().domyslneZatrzymane).toBe(true);
    expect(skrot.click().domyslneZatrzymane).toBe(true);
    expect(env.host.querySelector('a.vilda-lab-hist-card-check').click().domyslneZatrzymane).toBe(true);
    expect(wczytania).toEqual([{ href: null }, { href: 'przelicznik-jednostek.html?pakiet=tarczyca' }, { href: 'przelicznik-jednostek.html?badanie=tsh' }]);
  });

  it('LAB-PAKIETY PR1: skrót do pakietu „Tarczyca” stoi tylko w karcie pacjenta wczytanego do formularza', async () => {
    // Karta innej osoby niż wczytana (albo bez wczytanego pacjenta): bez skrótu — pakiet zapisałby wyniki nie temu pacjentowi.
    for (const pamiec of [[], [['vildaCurrentPatientId', 'fikcyjny-inny-pacjent']]]) {
      const obcy = srodowisko({ pamiec });
      otworz(obcy, sejf());
      await gotowe(obcy);
      expect(obcy.host.querySelector('a.vilda-lab-hist-package')).toBeNull();
      // P-BADANIA-WEJSCIE: bez wczytanego pacjenta nie ma też odnośnika, który przenosiłby do przelicznika „na ślepo”.
      expect(obcy.host.querySelector('a.vilda-lab-hist-check')).toBeNull();
    }
    const env = srodowisko({ pamiec: [['vildaCurrentPatientId', PID]] });
    otworz(env, sejf());
    await gotowe(env);
    const skrot = env.host.querySelector('a.vilda-lab-hist-package');
    expect([skrot.textContent, skrot.getAttribute('href')]).toEqual(['Wpisz pakiet: Tarczyca →', 'przelicznik-jednostek.html?pakiet=tarczyca']);
    // Kolejność przycisków nagłówka: pakiet, potem jedna akcja dodania wyników (przelicznik).
    expect(env.host.querySelector('.vilda-lab-hist-actions').children.map((el) => el.textContent)).toEqual(['Wpisz pakiet: Tarczyca →', 'Dodaj wyniki →']);
    // Adres skrótu wskazuje pakiet z pliku danych.
    const pakiety = createRequire(import.meta.url)('../../vilda_lab_packages.js').data;
    expect(pakiety.packages.map((p) => p.slug)).toContain(new URLSearchParams(skrot.getAttribute('href').split('?')[1]).get('pakiet'));
    // Poza powłoką zwykły odnośnik; w ramce powłoki trasa „lab” z adresem pakietu.
    expect(skrot.click().domyslneZatrzymane).toBe(false);
    const navigate = vi.fn();
    env.doc.documentElement.classList.add('vilda-embedded');
    env.win.parent = { VildaShell: { navigate } };
    expect(skrot.click().domyslneZatrzymane).toBe(true);
    expect(navigate.mock.calls).toEqual([['lab', true, 'przelicznik-jednostek.html?pakiet=tarczyca']]);
  });
});

describe('zakładka Badania: stany i odświeżanie', () => {
  function deferred() {
    let resolve, reject;
    const promise = new Promise((done, fail) => { resolve = done; reject = fail; });
    return { promise, resolve, reject };
  }
  const settledTurn = () => new Promise(resolve => { setTimeout(resolve, 0); });
  function withClcr(env, ensureEditor) {
    const d = dane();
    const note = nota('fictional-delayed-clcr', '2026-10-25', { test: 'ACR', value: '45', valueNum: 45, unit: 'mg/g' }, { category: 'wynik-klirens' });
    const record = { noteId: note.id, patientId: PID, kind: 'exact', parameterKey: 'clcr:ACR', seriesKey: 'clcr:ACR|mg/g', label: 'ACR',
      valueNum: 45, displayValue: '45', unit: 'mg/g', dateISO: note.clinicalDateISO, norm: '<30 mg/g', assessment: 'above', category: 'A2', tone: 'warning', status: 'recorded' };
    d.notes.push(note);
    env.win.location = { href: 'http://example.test/index.html' };
    env.doc.head = env.doc.documentElement.insertBefore(env.doc.createElement('head'), env.doc.body);
    env.win.ClcrRecordResources = { ensureEditor: vi.fn(ensureEditor), ensureReader: vi.fn(async () => {}) };
    return { vault: sejf({ dane: d }), record,
      clcrSavedResults: { projectPatientNotes: () => ({ measurements: [record], series: [{ seriesKey: record.seriesKey }], handledNoteIds: [note.id] }) } };
  }
  function replaceConnectedContents(host) {
    // Native replaceChildren detaches the old section while the host itself remains mounted.
    host.replaceChildren = () => { while (host.firstChild) host.removeChild(host.firstChild); };
    host.replaceChildren();
  }

  it('nowsze jawne otwarcie lab. wyprzedza oczekiwanie na moduły Klirensu', async () => {
    const env = srodowisko({ pamiec: [[`vilda-lab-hist-view-${PID}`, 'charts']] });
    const resources = deferred();
    const fixture = withClcr(env, () => resources.promise);
    const open = vi.fn(), close = vi.fn();
    env.win.ClcrResultDetails = { open, close };
    otworz(env, fixture.vault, { clcrSavedResults: fixture.clcrSavedResults });
    await gotowe(env);
    env.host.querySelector('.vilda-lab-hist-latest[data-note-id="fictional-delayed-clcr"]').click();
    await vi.waitFor(() => expect(env.win.ClcrRecordResources.ensureEditor).toHaveBeenCalledOnce());
    env.host.querySelector('.vilda-lab-hist-latest[data-note-id="tsh-2"]').click();
    const lab = env.doc.body.querySelector('#labResultDetailsDialog');
    expect(lab.querySelector('.vilda-lab-hist-result-details').getAttribute('data-note-id')).toBe('tsh-2');
    resources.resolve(); await settledTurn();
    expect(open).not.toHaveBeenCalled();
    expect(env.doc.body.querySelector('#labResultDetailsDialog')).toBe(lab);
    expect(lab.isConnected).toBe(true);
  });

  it('spóźniony błąd ładowania Klirensu nie przebudowuje wykresów ani nie dokłada komunikatu nad nowszym wynikiem lab.', async () => {
    const env = srodowisko({ pamiec: [[`vilda-lab-hist-view-${PID}`, 'charts']] });
    const resources = deferred(), fixture = withClcr(env, () => resources.promise), open = vi.fn();
    env.win.ClcrResultDetails = { open, close: vi.fn() };
    otworz(env, fixture.vault, { clcrSavedResults: fixture.clcrSavedResults });
    await gotowe(env);
    env.host.querySelector('.vilda-lab-hist-latest[data-note-id="fictional-delayed-clcr"]').click();
    await vi.waitFor(() => expect(env.win.ClcrRecordResources.ensureEditor).toHaveBeenCalledOnce());
    env.host.querySelector('.vilda-lab-hist-latest[data-note-id="tsh-2"]').click();
    const lab = env.doc.body.querySelector('#labResultDetailsDialog');
    const cards = env.host.querySelectorAll('.vilda-lab-hist-card');
    const points = env.host.querySelectorAll('.vilda-lab-result-chart-point');
    resources.reject(new Error('Fikcyjny spóźniony błąd modułu Klirensu')); await settledTurn();
    expect(open).not.toHaveBeenCalled();
    expect(env.doc.body.querySelector('#labResultDetailsDialog')).toBe(lab);
    expect(lab.isConnected).toBe(true);
    expect(lab.querySelector('.vilda-lab-hist-result-details').getAttribute('data-note-id')).toBe('tsh-2');
    expect(env.host.querySelector('.vilda-lab-hist-notice')).toBeNull();
    expect(env.host.querySelectorAll('.vilda-lab-hist-card')).toHaveLength(cards.length);
    env.host.querySelectorAll('.vilda-lab-hist-card').forEach((card, index) => { expect(card).toBe(cards[index]); });
    expect(env.host.querySelectorAll('.vilda-lab-result-chart-point')).toHaveLength(points.length);
    env.host.querySelectorAll('.vilda-lab-result-chart-point').forEach((point, index) => { expect(point).toBe(points[index]); });
  });

  it('nowszy wynik lab. zamyka Klirens czekający na odczyt wpisu, a późna odpowiedź nie zamyka nowego okna', async () => {
    const env = srodowisko({ pamiec: [[`vilda-lab-hist-view-${PID}`, 'charts']] });
    const fixture = withClcr(env, async () => {}), read = deferred();
    let oldDialog;
    const destroy = vi.fn(() => oldDialog.remove());
    const open = vi.fn(() => {
      oldDialog = env.doc.body.appendChild(env.doc.createElement('dialog'));
      oldDialog.setAttribute('id', 'detailsDialog'); oldDialog.setAttribute('open', '');
      return read.promise;
    });
    const close = vi.fn(() => { if (oldDialog) oldDialog.remove(); });
    env.win.ClcrResultDetails = { open, close };
    otworz(env, fixture.vault, { clcrSavedResults: fixture.clcrSavedResults });
    await gotowe(env);
    env.host.querySelector('.vilda-lab-hist-latest[data-note-id="fictional-delayed-clcr"]').click();
    await vi.waitFor(() => expect(open).toHaveBeenCalledOnce());
    expect(oldDialog.isConnected).toBe(true);
    env.host.querySelector('.vilda-lab-hist-latest[data-note-id="tsh-2"]').click();
    const lab = env.doc.body.querySelector('#labResultDetailsDialog');
    expect(close).toHaveBeenCalledWith({ patientId: PID, restoreFocus: false });
    expect(oldDialog.isConnected).toBe(false);
    read.resolve({ destroy }); await settledTurn();
    expect(destroy).toHaveBeenCalledExactlyOnceWith({ restoreFocus: false });
    expect(env.doc.body.querySelector('#labResultDetailsDialog')).toBe(lab);
    expect(lab.isConnected).toBe(true);
    expect(lab.querySelector('.vilda-lab-hist-result-details').getAttribute('data-note-id')).toBe('tsh-2');
  });

  it('wymiana zawartości nadal podłączonego hosta zamyka okno starej sekcji', async () => {
    const env = srodowisko();
    let mutation;
    env.win.MutationObserver = class { constructor(callback) { mutation = callback; } observe() {} disconnect() {} };
    otworz(env, sejf()); await gotowe(env);
    const section = env.host.querySelector('.vilda-lab-hist');
    env.host.querySelector('.vilda-lab-hist-result-row[data-note-id="tsh-2"]').click();
    expect(env.doc.body.querySelector('#labResultDetailsDialog')).not.toBeNull();
    replaceConnectedContents(env.host);
    expect(env.host.isConnected).toBe(true);
    expect(section.isConnected).toBe(false);
    mutation([{ type: 'childList', target: env.host }]);
    expect(env.doc.body.querySelector('#labResultDetailsDialog')).toBeNull();
  });

  it('odpięta sekcja w podłączonym hoście nie otwiera późno gotowych szczegółów Klirensu', async () => {
    const env = srodowisko({ pamiec: [[`vilda-lab-hist-view-${PID}`, 'charts']] });
    const resources = deferred(), fixture = withClcr(env, () => resources.promise), open = vi.fn();
    env.win.ClcrResultDetails = { open, close: vi.fn() };
    otworz(env, fixture.vault, { clcrSavedResults: fixture.clcrSavedResults });
    await gotowe(env);
    env.host.querySelector('.vilda-lab-hist-latest[data-note-id="fictional-delayed-clcr"]').click();
    await vi.waitFor(() => expect(env.win.ClcrRecordResources.ensureEditor).toHaveBeenCalledOnce());
    replaceConnectedContents(env.host);
    expect(env.host.isConnected).toBe(true);
    resources.resolve(); await settledTurn();
    expect(open).not.toHaveBeenCalled();
    expect(env.doc.body.querySelector('#detailsDialog')).toBeNull();
  });
  it('sejf zablokowany, błąd odczytu z ponowieniem, brak wyników', async () => {
    const zablokowany = srodowisko();
    otworz(zablokowany, sejf({ zablokowany: true }));
    await gotowe(zablokowany);
    expect(teksty(zablokowany.host, '.vilda-lab-hist-locked')).toEqual(['Sejf jest zablokowany. Odblokuj go, aby zobaczyć wyniki badań.']);

    const blad = srodowisko();
    const vault = sejf({ blad: true });
    otworz(blad, vault);
    await gotowe(blad);
    expect(blad.host.querySelector('.vilda-lab-hist-error').textContent).toBe('Nie udało się wczytać wyników badań.Spróbuj ponownie');
    przycisk(blad, 'Spróbuj ponownie').click();
    await vi.waitFor(() => expect(vault.odczyty).toBe(2));

    const pusty = srodowisko();
    otworz(pusty, sejf({ dane: { series: [], notes: [], treatment: [] } }));
    await gotowe(pusty);
    expect(pusty.host.querySelector('.vilda-lab-hist-empty p').textContent).toBe('Brak zapisanych wyników badań.');
    // P-BADANIA-WEJSCIE: pusty stan mówi, gdzie dodaje się wyniki — zależnie od tego, czy pacjent jest wczytany.
    expect(teksty(pusty.host, '.vilda-lab-hist-empty p')[1]).toBe('Wyniki dodasz w Jednostkach lab. po wczytaniu tego pacjenta z Bazy pacjentów.');
    const pustyZDroga = srodowisko();
    otworz(pustyZDroga, sejf({ dane: { series: [], notes: [], treatment: [] } }), { loadPatient: () => {} });
    await gotowe(pustyZDroga);
    expect(teksty(pustyZDroga.host, '.vilda-lab-hist-empty p')[1]).toBe('Wyniki dodasz w Jednostkach lab. po wczytaniu tego pacjenta.');
    expect(przycisk(pustyZDroga, 'Wczytaj pacjenta i dodaj wyniki →')).toBeDefined();
    const pustyWczytany = srodowisko({ pamiec: [['vildaCurrentPatientId', PID]] });
    otworz(pustyWczytany, sejf({ dane: { series: [], notes: [], treatment: [] } }));
    await gotowe(pustyWczytany);
    expect(teksty(pustyWczytany.host, '.vilda-lab-hist-empty p')[1]).toBe('Wyniki dodasz w Jednostkach lab. — pojedynczo albo pakietem badań.');
    expect(pustyWczytany.host.querySelector('a.vilda-lab-hist-check').textContent).toBe('Dodaj wyniki →');
    expect(teksty(pusty.host, '.vilda-lab-hist-footer-main')).toEqual(['Wyniki pokazane tak, jak je zapisano. Historia nie jest oceniana dzisiejszymi normami.']);
  });

  it('zmiana notatki tego pacjenta odświeża widok; innego pacjenta i po destroy — nie', async () => {
    const env = srodowisko();
    const vault = sejf();
    const { widok } = otworz(env, vault);
    await gotowe(env);
    vault.zmiana({ id: 'x', patientId: 'inny-fikcyjny', action: 'save' });
    await new Promise((resolve) => { setTimeout(resolve, 250); });
    expect(vault.odczyty).toBe(1);
    vault.zmiana({ id: 'tsh-2', patientId: PID, action: 'save' });
    await vi.waitFor(() => expect(vault.odczyty).toBe(2));
    widok.destroy();
    expect(env.host.children).toEqual([]);
    vault.zmiana({ id: 'tsh-2', patientId: PID, action: 'save' });
    await new Promise((resolve) => { setTimeout(resolve, 250); });
    expect(vault.odczyty).toBe(2);
  });

  it('sygnał po usunięciu odświeża tylko właściwego pacjenta, także po pustej projekcji', async () => {
    const env = srodowisko();
    loadBrowserScript('clcr_saved_results.js', env.win);
    loadBrowserScript('clcr_saved_results_view.js', env.win);
    const notes = [nota('fictional-clcr', '2026-10-25', { test: 'Luka anionowa moczu (UAG)', value: '-15', unit: 'mmol/L' }, { category: 'wynik-klirens' })];
    const vault = sejf({ dane: { notes, series: [], treatment: [] } });
    const { widok } = otworz(env, vault);
    await gotowe(env);
    expect(env.host.querySelectorAll('.vilda-lab-hist-latest[data-note-id="fictional-clcr"]')).toHaveLength(1);
    notes.splice(0);
    env.doc.dispatchEvent({ type: 'vilda:clcr-results-changed', detail: { patientId: 'other-fictional' } });
    await new Promise((resolve) => { setTimeout(resolve, 180); });
    expect(vault.odczyty).toBe(1);
    vault.zmiana({ patientId: PID, id: 'fictional-clcr', action: 'delete' });
    await vi.waitFor(() => expect(env.host.querySelector('.vilda-lab-hist-empty')).not.toBeNull());
    expect(vault.odczyty).toBe(2);
    widok.destroy();
    env.doc.dispatchEvent({ type: 'vilda:clcr-results-changed', detail: { patientId: PID } });
    await new Promise((resolve) => { setTimeout(resolve, 180); });
    expect(vault.odczyty).toBe(2);
  });

  it('blokada podczas oczekiwania na odczyt usuwa dane i nie pozwala starej odpowiedzi ich przywrócić', async () => {
    const env = srodowisko();
    let release, locked = false, onLock;
    const pending = new Promise((resolve) => { release = resolve; });
    const vault = sejf({ opoznienie: () => pending });
    vault.isUnlocked = () => !locked;
    vault.onLock = (callback) => { onLock = callback; };
    otworz(env, vault);
    await vi.waitFor(() => expect(vault.odczyty).toBe(1));
    locked = true; onLock(); release();
    await gotowe(env);
    expect(env.host.querySelectorAll('.vilda-lab-hist-card')).toHaveLength(0);
    expect(env.host.querySelectorAll('.vilda-lab-hist-card[data-source="clcr"]')).toHaveLength(0);
    expect(env.host.querySelector('.vilda-lab-hist-locked')).not.toBeNull();
  });

  it('opóźnione rozwinięcie źródeł starego wyniku po odświeżeniu lub blokadzie nie odtwarza oceny', async () => {
    const env = srodowisko();
    const d = dane();
    const assessment = { status: 'recorded', evaluation: { measurement: { status: 'valid', isExact: true, sourceUnit: 'mIU/L' }, summary: { title: 'Fikcyjna zapisana ocena' } } };
    d.series[0].points[1].assessment = assessment;
    let locked = false, onLock;
    const vault = sejf({ dane: d });
    vault.isUnlocked = () => !locked;
    vault.onLock = callback => { onLock = callback; };
    const { widok } = otworz(env, vault);
    await gotowe(env);
    env.host.querySelector('.vilda-lab-hist-result-row[data-note-id="tsh-2"]').click();
    const stale = env.doc.body.querySelector('.vilda-lab-hist-result-sources');
    stale.open = true;
    vault.zmienNotatke('tsh-2', { body: 'fikcyjna zmiana komentarza' });
    await widok.refresh();
    expect(stale.isConnected).toBe(false);
    expect(() => stale.dispatch('toggle')).not.toThrow();
    expect(env.trend.assessments).not.toHaveBeenCalled();
    env.host.querySelector('.vilda-lab-hist-result-row[data-note-id="tsh-2"]').click();
    const pending = env.doc.body.querySelector('.vilda-lab-hist-result-sources');
    pending.open = true;
    locked = true; onLock();
    expect(pending.isConnected).toBe(false);
    expect(() => pending.dispatch('toggle')).not.toThrow();
    expect(env.trend.assessments).not.toHaveBeenCalled();
    expect(env.host.querySelector('.vilda-lab-hist-locked')).not.toBeNull();
    expect(env.doc.body.querySelectorAll('.vilda-lab-hist-result-details')).toHaveLength(0);
  });

  // P-BADANIA-OKNO: zapis lub synchronizacja innego wpisu pacjenta nie zamyka okna szczegółów.
  const okno = env => env.doc.body.querySelector('#labResultDetailsDialog');
  const wiersz = (env, id) => env.host.querySelector(`.vilda-lab-hist-result-row[data-note-id="${id}"]`);

  it('odświeżenie bez zmiany wyniku: okno i jego treść zostają, „Edytuj wpis” działa, fokus wraca na nowy wiersz', async () => {
    const env = srodowisko(), vault = sejf();
    const { widok, wywolania } = otworz(env, vault);
    await gotowe(env);
    const anchor = wiersz(env, 'tsh-2');
    anchor.focus(); anchor.click();
    const dialog = okno(env), edytuj = przycisk(env, 'Edytuj wpis');
    await widok.refresh();
    expect(okno(env)).toBe(dialog);
    expect(dialog.hasAttribute('open')).toBe(true);
    expect(przycisk(env, 'Edytuj wpis')).toBe(edytuj);
    expect(wiersz(env, 'tsh-2')).not.toBe(anchor);
    env.doc.body.querySelector('.vilda-lab-hist-details-close').click();
    expect(okno(env)).toBeNull();
    expect(env.doc.activeElement).toBe(wiersz(env, 'tsh-2'));
    // Kliknięcie w chwili odświeżania też otwiera edytor.
    wiersz(env, 'tsh-2').click();
    przycisk(env, 'Edytuj wpis').click();
    await widok.refresh();
    await vi.waitFor(() => expect(wywolania.edytor).toHaveLength(1));
    expect(wywolania.edytor[0].note.id).toBe('tsh-2');
  });

  it('zmieniony wynik: to samo okno pokazuje aktualne dane i zachowuje rozwinięcie, przewinięcie oraz fokus', async () => {
    const env = srodowisko(), d = dane(), vault = sejf({ dane: d });
    const { widok } = otworz(env, vault);
    await gotowe(env);
    wiersz(env, 'tsh-2').click();
    const dialog = okno(env);
    dialog.querySelector('.vilda-lab-hist-result-history').open = true;
    dialog.querySelector('.vilda-result-details-body').scrollTop = 40;
    przycisk(env, 'Edytuj wpis').focus();
    d.series[0].points[1].valueNum = 0.34;
    vault.zmienNotatke('tsh-2', { labResult: { ...d.notes.find(n => n.id === 'tsh-2').labResult, value: '0,34', valueNum: 0.34 } });
    await widok.refresh();
    expect(okno(env)).toBe(dialog);
    expect(txt(dialog.querySelector('.vilda-lab-hist-detail-value'))).toBe('0,34');
    expect(dialog.querySelector('.vilda-lab-hist-result-history').open).toBe(true);
    expect(dialog.querySelector('.vilda-result-details-body').scrollTop).toBe(40);
    expect(env.doc.activeElement).toBe(przycisk(env, 'Edytuj wpis'));
    expect(env.doc.body.querySelectorAll('.vilda-lab-hist-edit-result')).toHaveLength(1);
  });

  it('zmiana nazwy badania: okno zostaje przy tym samym wpisie', async () => {
    const env = srodowisko(), d = dane(), vault = sejf({ dane: d });
    const { widok } = otworz(env, vault);
    await gotowe(env);
    wiersz(env, 'tsh-2').click();
    const [p] = d.series[0].points.splice(1, 1), lab = { test: 'Prolaktyna (PRL)', testKey: 'prolactin', value: '12', valueNum: 12, unit: 'ng/mL' };
    d.series.push({ testKey: 'prolactin', test: lab.test, points: [{ ...p, valueNum: 12, unit: 'ng/mL' }] });
    vault.zmienNotatke('tsh-2', { labResult: lab });
    await widok.refresh();
    expect(okno(env).querySelector('h2').textContent).toContain('Prolaktyna');
    expect(txt(okno(env).querySelector('.vilda-lab-hist-detail-value'))).toBe('12');
  });

  it('„Usuń wpis”: karta dowiaduje się o zamknięciu okna dopiero po zakończeniu usuwania', async () => {
    const env = srodowisko(), zwolnione = vi.fn();
    let zakoncz;
    const deleteNote = vi.fn(() => new Promise(resolve => { zakoncz = resolve; }));
    otworz(env, sejf(), { deleteNote, onDialog: () => zwolnione });
    await gotowe(env);
    wiersz(env, 'tsh-2').click();
    przycisk(env, 'Usuń wpis').click();
    await vi.waitFor(() => expect(deleteNote).toHaveBeenCalledTimes(1));
    expect(okno(env)).toBeNull();
    expect(zwolnione).not.toHaveBeenCalled();
    zakoncz(true);
    await vi.waitFor(() => expect(zwolnione).toHaveBeenCalledTimes(1));
  });

  it('wynik usunięty albo błąd odczytu: okno się zamyka', async () => {
    const env = srodowisko(), d = dane(), opcje = { dane: d }, vault = sejf(opcje);
    const { widok } = otworz(env, vault);
    await gotowe(env);
    wiersz(env, 'tsh-2').click();
    d.series[0].points.pop(); d.notes.splice(d.notes.findIndex(n => n.id === 'tsh-2'), 1);
    await widok.refresh();
    expect(okno(env)).toBeNull();
    wiersz(env, 'tsh-1').click();
    expect(okno(env)).not.toBeNull();
    opcje.blad = true;
    await widok.refresh();
    expect(okno(env)).toBeNull();
    expect(env.host.querySelector('.vilda-lab-hist-error')).not.toBeNull();
  });

  it('odczyt wyprzedzony przez nowszy nie rysuje (pokolenie)', async () => {
    const env = srodowisko();
    let pusc;
    const wstrzymany = new Promise((resolve) => { pusc = resolve; });
    const vault = sejf({ opoznienie: (n) => (n === 1 ? wstrzymany : null) });
    const { widok } = otworz(env, vault);
    await vi.waitFor(() => expect(vault.odczyty).toBe(1));
    await widok.refresh();
    expect(env.host.querySelectorAll('.vilda-lab-hist-result-row')).toHaveLength(4);
    const narysowane = env.host.querySelector('.vilda-lab-hist-head');
    pusc();
    await new Promise((resolve) => { setTimeout(resolve, 20); });
    expect(env.host.querySelector('.vilda-lab-hist-head')).toBe(narysowane);
  });

  it('kontener odpięty od dokumentu (stara karta): zdarzenie sejfu nie odświeża', async () => {
    const env = srodowisko();
    const vault = sejf();
    otworz(env, vault);
    await gotowe(env);
    env.doc.body.removeChild(env.host);
    vault.zmiana({ id: 'tsh-2', patientId: PID, action: 'save' });
    await new Promise((resolve) => { setTimeout(resolve, 250); });
    expect(vault.odczyty).toBe(1);
  });
});

describe('zakładka Badania: pomocnicze', () => {
  const env = srodowisko();
  const { plural, commentText, shortLabel } = env.win.VildaLabHistoryTab._internal;
  it('odmiana liczebników', () => {
    const formy = ['wynik', 'wyniki', 'wyników'];
    expect([1, 2, 4, 5, 12, 14, 22, 25, 112].map((n) => plural(n, formy)))
      .toEqual(['wynik', 'wyniki', 'wyniki', 'wyników', 'wyników', 'wyników', 'wyniki', 'wyników', 'wyników']);
  });
  it('komentarz wpisu bez równania przypięcia i linii normy z szablonu; etykieta bez nawiasu', () => {
    expect(commentText('= 15,4 pmol/L\nkontrola po zmianie dawki\nNorma: 12–22 pmol/L')).toBe('kontrola po zmianie dawki');
    expect(commentText('Wynik = dobry')).toBe('Wynik = dobry');
    expect(shortLabel('TSH (tyreotropina)')).toBe('TSH');
  });
});

// LAB-HISTORIA PR5a (decyzje 6.14, 6.24, 6.25): dopiski źródła w karcie, tabeli i stopce; dane fikcyjne.
describe('zakładka Badania: IGF-1 z notatek leczenia GH i wpisy dopasowane po nazwie', () => {
  function danePr5a() {
    const igf = nota('igf-1', '2026-04-08', { test: 'IGF-1 (insulinopodobny czynnik wzrostu 1)', testKey: 'igf1', value: '245', valueNum: 245, unit: 'ng/mL' });
    const gh = { id: 'gh-1', patientId: PID, title: 'Leczenie rhGH', body: 'Kontrola leczenia hormonem wzrostu / IGF-1.\nDawka: 0,030 mg/kg/d.', category: 'treatment',
      dueDateISO: '2026-06-01', medication: { action: 'change', doseNum: 0.03, doseUnit: 'mg/kg/d' }, igf1: { value: 280, unit: 'ng/ml' } };
    const t1 = nota('t-1', '2026-03-10', { test: 'Testosteron całkowity', testKey: 'testosterone_total', value: '0,8', valueNum: 0.8, unit: 'nmol/L' });
    const t2 = nota('t-2', '2026-05-10', { test: 'Testosteron całkowity', value: '1,9 nmol/L' });
    return {
      series: [
        { testKey: 'igf1', test: 'IGF-1 (insulinopodobny czynnik wzrostu 1)', points: [punkt(igf)] },
        { testKey: 'testosterone_total', test: 'Testosteron całkowity', points: [punkt(t1)] },
        { testKey: 'testosteroncalkowity', test: 'Testosteron całkowity', points: [{ noteId: 't-2', dateISO: '2026-05-10', valueNum: 1.9, unit: 'nmol/L', legacy: true }] },
      ],
      notes: [igf, gh, t1, t2],
      treatment: [],
    };
  }

  it('wykres GH: data kontroli i neutralny wynik; wartości dopasowane po nazwie w jednej serii bez dublowania', async () => {
    const env = srodowisko({ pamiec: [[`vilda-lab-hist-view-${PID}`, 'charts']] });
    otworz(env, sejf({ dane: danePr5a() }));
    await gotowe(env);
    const igf = env.host.querySelector('.vilda-lab-hist-card[data-series="igf1"]');
    expect(teksty(igf, '.vilda-lab-hist-value.tone-neutral')).toEqual(['280']);
    expect(igf.querySelector('.vilda-lab-hist-latest').getAttribute('data-note-id')).toBe('gh-1');
    expect(txt(igf.querySelector('.vilda-lab-hist-date'))).toBe('01.06.26 · data kontroli GH');
    expect(teksty(igf, '.vilda-lab-hist-result-norm')).toEqual(['—']);
    expect(igf.querySelector('.vilda-lab-hist-flag')).toBeNull();
    expect(igf.querySelector('.vilda-lab-hist-comments')).toBeNull();
    expect(igf.querySelectorAll('.vilda-lab-result-chart-point').map((p) => [p.getAttribute('data-note-id'), p.getAttribute('data-value'), p.getAttribute('data-tone')])).toEqual([['igf-1', '245', 'neutral'], ['gh-1', '280', 'neutral']]);
    expect(teksty(env.host, '.vilda-lab-hist-footer .vilda-lab-hist-muted').at(-1)).toContain('IGF-1 z notatek leczenia GH: data badania, a gdy jej brak — termin odbytej kontroli');
    igf.querySelector('.vilda-lab-hist-latest').click();
    const details = env.doc.body.querySelector('.vilda-lab-hist-result-details');
    expect(teksty(details, '.vilda-lab-hist-muted')).toContain('z notatki leczenia GH');
    expect(txt(details)).toContain('Zmiana: +35 ng/mL · po 54 dniach');
    expect(details.textContent).not.toContain('Dawka: 0,030');
    const t = env.host.querySelector('.vilda-lab-hist-card[data-series="testosterone_total"]');
    expect(t.querySelectorAll('.vilda-lab-result-chart-point').map((point) => point.getAttribute('data-note-id'))).toEqual(['t-1', 't-2']);
    expect(env.host.querySelector('.vilda-lab-hist-card[data-series="testosteroncalkowity"]')).toBeNull();
  });

  it('tabela GH: grupa z datą kontroli, znacznik źródła, neutralna norma i brak treści leczenia w głównym widoku', async () => {
    const env = srodowisko();
    otworz(env, sejf({ dane: danePr5a() }));
    await gotowe(env);
    const grupa = env.host.querySelector('.vilda-lab-hist-date-group[data-date-iso="2026-06-01"]');
    expect(grupa.querySelector('.vilda-lab-hist-date-heading').textContent).toBe('01.06.26 · data kontroli GH');
    const row = grupa.querySelector('.vilda-lab-hist-result-row[data-note-id="gh-1"]');
    expect(teksty(row, '.vilda-lab-hist-source')).toEqual(['GH']);
    expect(teksty(row, '.vilda-lab-hist-cell-value.tone-neutral')).toEqual(['280']);
    expect(teksty(row, '.vilda-lab-hist-result-norm')).toEqual(['—']);
    expect(row.querySelector('.vilda-lab-hist-flag')).toBeNull();
    expect(env.host.textContent).not.toContain('Kontrola leczenia hormonem wzrostu / IGF-1.');
    expect(env.host.querySelectorAll('.vilda-lab-hist-result-row')).toHaveLength(4);
  });

  it('mergedNote: liczba mnoga i kilka nazw', () => {
    const { mergedNote } = srodowisko().win.VildaLabHistoryTab._internal;
    expect(mergedNote([])).toBe('');
    expect(mergedNote([{ key: 'a', test: 'Kortyzol', count: 2 }, { key: 'b', test: 'Kortyzol', count: 3 }])).toBe('W tym 5 wpisów dopasowanych po nazwie badania „Kortyzol”.');
    expect(mergedNote([{ key: 'a', test: 'A', count: 1 }, { key: 'b', test: 'B', count: 1 }])).toBe('W tym 2 wpisy dopasowane po nazwie badania „A”, „B”.');
  });
});

// P-OCZEKUJACE-WYNIKI (decyzje właściciela 2026-11-15): „Opisz wynik” zapisuje wynik opisowy operacją sejfu
// saveReminderOutcome (action „result”) — tą samą co „Dodaj wynik do kartoteki” w Przypomnieniach: opis trafia do
// karty, a wpis zostaje oznaczony jako wykonany. Zastępuje ręczne „Wpisz wynik” w edytorze karty (decyzja 6.11):
// wynik liczbowy idzie przez Jednostki lab. Dane fikcyjne.
describe('zakładka Badania: „Opisz wynik” przy oczekującym wyniku', () => {
  async function otworzOpis(opcjeSejfu = {}, zmianaDanych) {
    const env = srodowisko();
    const d = dane();
    if (zmianaDanych) zmianaDanych(d);
    const vault = sejf(Object.assign({ dane: d }, opcjeSejfu));
    const { wywolania } = otworz(env, vault);
    await gotowe(env);
    przycisk(env, 'Opisz wynik').click();
    const okno = env.doc.body.querySelector('#labPendingDescribeDialog');
    return { env, vault, wywolania, okno };
  }
  const pole = (okno, selektor) => okno.querySelector(selektor);
  const blad = (okno) => pole(okno, '.vilda-lab-hist-describe-error');
  const komunikat = (env) => env.host.querySelector('.vilda-lab-hist-notice');

  async function integratedDescribe(capture, shell = false) {
    const env = srodowisko(), vault = sejf();
    env.win.__VILDA_HOME_WORKSPACE_PREVIEW__ = true;
    env.win.__VILDA_HOME_GABINET_PREVIEW__ = true;
    if (shell) env.win.VildaShell = {captureActiveHomeDocumentationBinding:capture};
    else env.win.VildaHomeGabinet = {captureDocumentationBinding:capture};
    otworz(env,vault); await gotowe(env); przycisk(env,'Opisz wynik').click();
    return {env,vault,dialog:env.doc.body.querySelector('#labPendingDescribeDialog')};
  }
  it.each([false,true])('captures documentation ownership when opening, including the native shell (%s)', async shell => {
    const first={visitContext:{version:1,visitId:'fictional-opened-visit',clinicalDateISO:'2026-06-17'},isCurrent:()=>true,ensureRecorded:vi.fn(async()=>true)};
    const capture=vi.fn(()=>first),{env,vault,dialog}=await integratedDescribe(capture,shell);
    expect(dialog).not.toBeNull();expect(capture).toHaveBeenCalledExactlyOnceWith(PID);
    capture.mockReturnValue({...first,visitContext:{...first.visitContext,visitId:'fictional-later-visit'}});
    pole(dialog,'#labPendingDescribeText').value='Fikcyjny opis.';przycisk(env,'Zapisz opis').click();
    await vi.waitFor(()=>expect(vault.saveReminderOutcome).toHaveBeenCalledOnce());
    const binding=vault.saveReminderOutcome.mock.calls[0][1];expect(binding.visitContext).toEqual(first.visitContext);
    expect(capture).toHaveBeenCalledTimes(1);expect(first.ensureRecorded).not.toHaveBeenCalled();
  });
  it('respects an authoritative general-document decision without falling back to another owner', async () => {
    const capture=vi.fn(()=>null),{env,vault,dialog}=await integratedDescribe(capture);
    env.win.VildaShell={captureActiveHomeDocumentationBinding:vi.fn(()=>({blocked:true}))};
    pole(dialog,'#labPendingDescribeText').value='Fikcyjny opis ogólny.';przycisk(env,'Zapisz opis').click();
    await vi.waitFor(()=>expect(vault.saveReminderOutcome).toHaveBeenCalledOnce());
    expect(vault.saveReminderOutcome.mock.calls[0][1]).toBeNull();
    expect(env.win.VildaShell.captureActiveHomeDocumentationBinding).not.toHaveBeenCalled();
  });
  it('keeps unavailable visit ownership blocked before opening an outcome editor', async () => {
    const {env,vault,dialog}=await integratedDescribe(vi.fn(()=>({blocked:true})));
    expect(dialog).toBeNull();expect(vault.saveReminderOutcome).not.toHaveBeenCalled();
    expect(komunikat(env).textContent).toContain('Nie można teraz potwierdzić otwartej wizyty');
  });

  it('okno: nazwa i termin wpisu, opis i data otrzymania (dziś); bez pól wartości i jednostki', async () => {
    const { okno } = await otworzOpis();
    expect(okno).not.toBeNull();
    expect(teksty(okno, '#labPendingDescribeTitle')).toEqual(['Opisz wynik']);
    expect(teksty(okno, '.vilda-lab-hist-describe-context')).toEqual(['Kontrola TSH · termin 16.06.26']);
    expect(pole(okno, '#labPendingDescribeDate').value).toBe('2026-06-17');
    expect(okno.querySelectorAll('input')).toHaveLength(1);
    expect(okno.querySelectorAll('select')).toHaveLength(0);
    expect(blad(okno).hidden).toBe(true);
  });

  it('pusty opis albo brak daty: komunikat w oknie, nic się nie zapisuje', async () => {
    const { env, vault, okno } = await otworzOpis();
    przycisk(env, 'Zapisz opis').click();
    expect(blad(okno).textContent).toBe('Wpisz opis otrzymanego wyniku.');
    expect(blad(okno).hidden).toBe(false);
    pole(okno, '#labPendingDescribeText').value = 'Fikcyjny opis wyniku.';
    pole(okno, '#labPendingDescribeDate').value = '';
    przycisk(env, 'Zapisz opis').click();
    expect(blad(okno).textContent).toBe('Podaj datę otrzymania wyniku.');
    expect(vault.saveReminderOutcome).not.toHaveBeenCalled();
    expect(komunikat(env)).toBeNull();
  });

  it('zapis: saveReminderOutcome z opisem, datą i nazwą badania; okno znika, komunikat, karta odświeżona; bez „Cofnij”', async () => {
    const { env, vault, wywolania, okno } = await otworzOpis();
    pole(okno, '#labPendingDescribeText').value = '  Fikcyjny opis: obraz prawidłowy.  ';
    pole(okno, '#labPendingDescribeDate').value = '2026-06-16';
    przycisk(env, 'Zapisz opis').click();
    await vi.waitFor(() => expect(komunikat(env)).not.toBeNull());
    expect(vault.saveReminderOutcome).toHaveBeenCalledOnce();
    const prosba = vault.saveReminderOutcome.mock.calls[0][0];
    // E3-PR0b2a: obok baseRev idzie chwila zapisu wpisu odczytanego tuż przed prośbą — sejf przy niej
    // porównuje chwilę, nie sam numer wersji.
    expect(prosba).toMatchObject({ id: 'zlecenie-1', patientId: PID, baseRev: 0, baseUpdatedAtISO: '2026-06-10T09:00:00.000Z', action: 'result', dateISO: '2026-06-16',
      text: 'Fikcyjny opis: obraz prawidłowy.', test: 'Kontrola TSH' });
    expect(prosba.operationId).toMatch(/^[A-Za-z0-9_-]{1,64}$/);
    // Zamknięcie robi sejf w tej samej operacji — zakładka nie woła osobno completePatientNote.
    expect(vault.completePatientNote).not.toHaveBeenCalled();
    expect(env.doc.body.querySelector('#labPendingDescribeDialog')).toBeNull();
    expect(komunikat(env).getAttribute('role')).toBe('status');
    expect(teksty(env.host, '.vilda-lab-hist-notice-text')).toEqual(['Opis zapisany — oczekujący wynik „Kontrola TSH” oznaczony jako wykonany.']);
    await vi.waitFor(() => expect(env.host.querySelector('.vilda-lab-hist-pending')).toBeNull());
    expect(wywolania.zmiany).toBe(1);
    expect(przycisk(env, 'Cofnij')).toBeUndefined();
    expect(wywolania.edytor).toHaveLength(0);
  });

  it.each([
    ['tytuł „Wynik: …” z Terminarza po procedurze — bez prefiksu', (d) => Object.assign(d.notes.find((n) => n.id === 'zlecenie-1'), { title: 'Wynik: Biopsja tarczycy (BACC)', labResult: null }), 'Biopsja tarczycy (BACC)'],
    ['nazwa badania zapisana we wpisie', (d) => Object.assign(d.notes.find((n) => n.id === 'zlecenie-1'), { labResult: { test: 'USG tarczycy' } }), 'USG tarczycy'],
  ])('nazwa badania wyniku opisowego: %s', async (_, zmiana, nazwa) => {
    const { env, vault, okno } = await otworzOpis({}, zmiana);
    pole(okno, '#labPendingDescribeText').value = 'Fikcyjny opis.';
    przycisk(env, 'Zapisz opis').click();
    await vi.waitFor(() => expect(vault.saveReminderOutcome).toHaveBeenCalledOnce());
    expect(vault.saveReminderOutcome.mock.calls[0][0].test).toBe(nazwa);
  });

  it.each([
    ['wykonany gdzie indziej', { completedAtISO: '2026-06-17T09:00:00.000Z' }],
    ['niestawienie', { noShowAtISO: '2026-06-17T09:00:00.000Z' }],
    ['wynik wpisany gdzie indziej', { labResult: { testKey: 'tsh', value: '0,4', valueNum: 0.4, unit: 'mIU/L' } }],
    ['wpis innego pacjenta', { patientId: 'inny-fikcyjny-pacjent' }],
  ])('wpis zmieniony po otwarciu okna (%s): komunikat w oknie, bez zapisu, opis zostaje', async (_, zmiana) => {
    const { env, vault, okno } = await otworzOpis();
    pole(okno, '#labPendingDescribeText').value = 'Fikcyjny opis.';
    vault.zmienNotatke('zlecenie-1', zmiana);
    przycisk(env, 'Zapisz opis').click();
    await vi.waitFor(() => expect(blad(okno).hidden).toBe(false));
    expect(blad(okno).textContent).toBe('Ten oczekujący wynik zmienił się albo został już zamknięty. Zamknij okno i sprawdź go w Przypomnieniach.');
    expect(vault.saveReminderOutcome).not.toHaveBeenCalled();
    expect(pole(okno, '#labPendingDescribeText').value).toBe('Fikcyjny opis.');
    expect(pole(okno, '#labPendingDescribeText').disabled).toBe(false);
    expect(komunikat(env)).toBeNull();
  });

  it('sejf odmawia (zmiana w innej karcie): komunikat, opis zostaje; ponowienie tej samej prośby niesie ten sam identyfikator operacji', async () => {
    const { env, vault, okno } = await otworzOpis({ odmowaOpisu: 'conflict' });
    pole(okno, '#labPendingDescribeText').value = 'Fikcyjny opis.';
    przycisk(env, 'Zapisz opis').click();
    await vi.waitFor(() => expect(blad(okno).hidden).toBe(false));
    expect(blad(okno).textContent).toBe('Ten wpis zmienił się w innej karcie lub na innym urządzeniu. Zachowaj wpisany opis i sprawdź wpis w Przypomnieniach.');
    przycisk(env, 'Zapisz opis').click();
    await vi.waitFor(() => expect(vault.saveReminderOutcome).toHaveBeenCalledTimes(2));
    const [pierwsza, druga] = vault.saveReminderOutcome.mock.calls.map((c) => c[0]);
    expect(druga.operationId).toBe(pierwsza.operationId);
    // Zmieniony opis to nowa prośba: nowy identyfikator.
    pole(okno, '#labPendingDescribeText').value = 'Fikcyjny opis, poprawiony.';
    przycisk(env, 'Zapisz opis').click();
    await vi.waitFor(() => expect(vault.saveReminderOutcome).toHaveBeenCalledTimes(3));
    expect(vault.saveReminderOutcome.mock.calls[2][0].operationId).not.toBe(pierwsza.operationId);
    expect(komunikat(env)).toBeNull();
  });

  it('błąd zapisu: komunikat w oknie, pola znów czynne; „Anuluj” zamyka bez zapisu', async () => {
    const { env, okno } = await otworzOpis({ bladOpisu: true });
    pole(okno, '#labPendingDescribeText').value = 'Fikcyjny opis.';
    przycisk(env, 'Zapisz opis').click();
    await vi.waitFor(() => expect(blad(okno).hidden).toBe(false));
    expect(blad(okno).textContent).toBe('Nie udało się zapisać opisu: fikcyjny błąd zapisu');
    expect(przycisk(env, 'Zapisz opis').disabled).toBe(false);
    przycisk(env, 'Anuluj').click();
    expect(env.doc.body.querySelector('#labPendingDescribeDialog')).toBeNull();
    expect(teksty(env.host, '.vilda-lab-hist-pending-title')).toEqual(['Kontrola TSH · termin 16.06.26']);
    expect(komunikat(env)).toBeNull();
  });

  it('inne zapisy z zakładki (edycja zapisanego wpisu) nie zamykają oczekujących wyników', async () => {
    const env = srodowisko();
    const vault = sejf();
    const { wywolania } = otworz(env, vault);
    await gotowe(env);
    env.host.querySelector('.vilda-lab-hist-result-row[data-note-id="tsh-2"]').click();
    przycisk(env, 'Edytuj wpis').click();
    await vi.waitFor(() => expect(wywolania.edytor).toHaveLength(1));
    vault.zmienNotatke('zlecenie-1', { labResult: { testKey: 'tsh', value: '0,4', valueNum: 0.4, unit: 'mIU/L' } });
    wywolania.edytor.forEach((o) => o.onSaved());
    await vi.waitFor(() => expect(wywolania.zmiany).toBe(1));
    expect(vault.completePatientNote).not.toHaveBeenCalled();
    expect(vault.saveReminderOutcome).not.toHaveBeenCalled();
  });
});

// Decyzja 6.3: zakres zapisany z wynikiem przy przypięciu. Koperty tworzy prawdziwy przelicznik (selectRange + evaluate,
// jak captureLabRange w przelicznik-jednostek.html) dla fikcyjnej dziewczynki 8 l; zakładka tylko je czyta.
describe('zakładka Badania: zakres zapisany przy przypięciu (decyzja 6.3)', () => {
  function zakres(win, raw, patient = { sex: 'F', age: 8, life_stage: 'pediatric' }) {
    const Conv = win.LabUnitConverter, range = Conv.selectRange(Conv.find('tsh'), patient);
    return win.VildaLabRangeSnapshot.create({ analyte: 'tsh', evaluation: Conv.evaluate('tsh', { value: raw, unit: 'mIU/L', patient }), range, patient,
      factorToSi: 1, measurement: { raw, sourceUnit: 'mIU/L' }, sources: [{ id: 'mayo_test_tsh', label: 'Mayo Test 8939 — TSH' }],
      versions: { engine: 'LabUnitConverter', data: 'LabUnitsData' }, capturedAtISO: '2026-06-10T10:00:00.000Z' });
  }
  function daneZakresu(win, ostatni, patient) {
    const stary = nota('tsh-a', '2026-03-02', { test: 'TSH (tyreotropina)', testKey: 'tsh', value: '2,9', valueNum: 2.9, unit: 'mIU/L' });
    const nowy = nota('tsh-b', '2026-06-10', { test: 'TSH (tyreotropina)', testKey: 'tsh', value: '5,1 mIU/L = 5,1 mIU/L', valueNum: 5.1, unit: 'mIU/L' });
    const range = win.VildaLabRangeSnapshot.reconcile(null, Object.assign({}, nowy.labResult, { range: zakres(win, '5,1', patient) }), null, '2026-06-10').range;
    return { series: [{ testKey: 'tsh', test: 'TSH (tyreotropina)', points: [punkt(stary), punkt(nowy, { range: ostatni ? ostatni(range) : range })] }],
      notes: [stary, nowy], treatment: [] };
  }

  it('zapisany zakres: kolor i granice w tabeli i wykresie; źródło w szczegółach, starszy wpis bez oceny', async () => {
    const env = srodowisko();
    const data = daneZakresu(env.win);
    const evaluate = vi.spyOn(env.win.LabUnitConverter, 'evaluate');
    otworz(env, sejf({ dane: data }));
    await gotowe(env);
    const nowa = env.host.querySelector('.vilda-lab-hist-result-row[data-note-id="tsh-b"]');
    expect(teksty(nowa, '.vilda-lab-hist-cell-value.tone-above')).toEqual(['5,1']);
    expect(teksty(nowa, '.vilda-lab-hist-flag')).toEqual(['↑']);
    expect(txt(nowa.querySelector('.vilda-lab-hist-result-norm'))).toContain('0,6–4,8 mIU/L');
    const stara = env.host.querySelector('.vilda-lab-hist-result-row[data-note-id="tsh-a"]');
    expect(teksty(stara, '.vilda-lab-hist-cell-value.tone-neutral')).toEqual(['2,9']);
    expect(teksty(stara, '.vilda-lab-hist-result-norm')).toEqual(['—']);
    nowa.click();
    expect(teksty(env.doc.body, '.vilda-lab-hist-status-context')).toEqual(['Dzieci 6–10 lat · dziewczynka, 8 l · Mayo Test 8939 — TSH']);
    expect(env.doc.body.querySelector('.vilda-lab-hist-result-sources').open).not.toBe(true);
    przycisk(env, 'Wykresy').click();
    const karta = env.host.querySelector('.vilda-lab-hist-card[data-series="tsh"]');
    expect(teksty(karta, '.vilda-lab-hist-value.tone-above')).toEqual(['5,1']);
    expect(karta.querySelectorAll('.vilda-lab-result-chart-band').map((n) => [n.getAttribute('data-date'), n.getAttribute('data-low'), n.getAttribute('data-high')])).toEqual([['2026-06-10', '0.6', '4.8']]);
    expect(evaluate).not.toHaveBeenCalled();
  });

  // Decyzja 6.30: wiersz domyślny przelicznika (TSH bez wieku, sam Tanner II → „Zakres ogólny dorosły”) u dziecka.
  it('zakres ogólny u dziecka: granice zachowane, tabela i wykres neutralne bez zielonego pasma', async () => {
    const env = srodowisko();
    otworz(env, sejf({ dane: daneZakresu(env.win, null, { sex: 'F', age: null, tanner: 2, life_stage: 'pediatric' }) }));
    await gotowe(env);
    const nowa = env.host.querySelector('.vilda-lab-hist-result-row[data-note-id="tsh-b"]');
    expect(nowa.querySelector('.vilda-lab-hist-flag')).toBeNull();
    expect(teksty(nowa, '.vilda-lab-hist-cell-value.tone-neutral')).toEqual(['5,1']);
    expect(txt(nowa.querySelector('.vilda-lab-hist-result-norm'))).toContain('0,3–4,2 mIU/L');
    expect(teksty(nowa, '.vilda-lab-hist-reference-note')).toEqual(['Zakres ogólny']);
    expect(nowa.querySelectorAll('.vilda-lab-hist-warning-mark')).toHaveLength(0);
    expect(nowa.querySelectorAll('.vilda-lab-hist-result-notice')).toHaveLength(0);
    nowa.click();
    expect(teksty(env.doc.body, '.vilda-lab-hist-status-context')).toEqual(['Zakres ogólny dorosły (domyślnie) · dziewczynka, Tanner II · Mayo Test 8939 — TSH']);
    expect(txt(env.doc.body.querySelector('.vilda-lab-hist-status.is-range-general'))).toContain('zakres ogólny — bez oceny dla dziecka');
    przycisk(env, 'Wykresy').click();
    const karta = env.host.querySelector('.vilda-lab-hist-card[data-series="tsh"]');
    expect(karta.querySelector('.vilda-lab-hist-flag')).toBeNull();
    expect(teksty(karta, '.vilda-lab-hist-value.tone-neutral')).toEqual(['5,1']);
    expect(karta.querySelectorAll('.vilda-lab-result-chart-band')).toHaveLength(0);
    expect(karta.querySelectorAll('.vilda-lab-result-chart-bound')).toHaveLength(2);
  });

  it('zakres nieaktualny po zmianie wyniku: bez normy i koloru, zachowany powód w szczegółach, bez pasma', async () => {
    const env = srodowisko();
    const nieaktualny = (range) => Object.assign(range, { status: 'invalidated', reasonCodes: ['result_or_clinical_date_changed'] });
    otworz(env, sejf({ dane: daneZakresu(env.win, nieaktualny) }));
    await gotowe(env);
    const row = env.host.querySelector('.vilda-lab-hist-result-row[data-note-id="tsh-b"]');
    expect(row.querySelector('.vilda-lab-hist-flag')).toBeNull();
    expect(teksty(row, '.vilda-lab-hist-cell-value.tone-neutral')).toEqual(['5,1']);
    expect(teksty(row, '.vilda-lab-hist-result-norm')).toEqual(['—']);
    expect(teksty(row, '.vilda-lab-hist-result-notice[data-warning-kind="invalidated"]')).toEqual(['Zakres nieaktualny']);
    row.click();
    expect(teksty(env.doc.body, '.vilda-lab-hist-status.is-range-invalidated.tone-muted .vilda-lab-hist-status-text')).toEqual(['zakres nieaktualny · zmieniono wynik lub datę badania']);
    przycisk(env, 'Wykresy').click();
    const karta = env.host.querySelector('.vilda-lab-hist-card[data-series="tsh"]');
    expect(teksty(karta, '.vilda-lab-hist-value.tone-neutral')).toEqual(['5,1']);
    expect(karta.querySelectorAll('.vilda-lab-result-chart-band')).toHaveLength(0);
    expect(karta.querySelectorAll('.vilda-lab-result-chart-bound')).toHaveLength(0);
  });
});
