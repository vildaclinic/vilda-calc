import { describe, expect, it } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

// P-ODSWIEZENIE (zgłoszenie właściciela 2026-09-15), część 4: linia bazowa wczytanego pacjenta
// podąża za rekordem, gdy ten sam lekarz zmienia go gdzie indziej w tej samej karcie (ekran
// „Edytuj", szybki pomiar, korekta nazwiska). Sejf i dokument podstawione atrapami; moduł jest
// czytelny i wołany wprost. Dane wyłącznie fikcyjne.

function atrapaPola(value) {
  return { value: value || '', readOnly: false, dataset: {}, options: null, dispatchEvent() { return true; } };
}

function srodowisko(opcje) {
  const o = opcje || {};
  const pola = {
    name: atrapaPola(o.name || ''), lastName: atrapaPola(''), firstName: atrapaPola(''),
    sex: Object.assign(atrapaPola(''), { options: [{ value: 'M' }, { value: 'K' }] }),
    dobInput: atrapaPola(''),
  };
  const listeners = [];
  const win = {
    document: { readyState: 'complete', getElementById: (id) => pola[id] || null, dispatchEvent() { return true; } },
    CustomEvent: function (typ, init) { this.type = typ; this.detail = init && init.detail; },
    Event: function (typ) { this.type = typ; },
    sessionStorage: { getItem: () => null },
    _vildaCurrentPatientId: o.pid || null,
    lastLoadedData: o.baza || null,
    __vildaOstatniWlasnyZapis: o.wlasny || null,
    flushe: 0,
    vildaPersistFlushNow() { win.flushe += 1; },
    VildaVault: {
      onPatientSaved: (cb) => listeners.push(cb),
      normalizePatientName: (n) => String(n || '').toLowerCase().replace(/\s+/g, ' ').trim(),
      getPatient: async (pid) => (o.rekordy && o.rekordy[pid]) || null,
    },
    VildaDobAge: {
      ustawione: [],
      setFromRecord(iso) { win.VildaDobAge.ustawione.push(iso); pola.dobInput.value = iso; pola.dobInput.readOnly = true; pola.dobInput.dataset.dobSource = 'record'; return true; },
      refresh() { return null; },
      clearAll() { pola.dobInput.value = ''; },
    },
  };
  loadBrowserScript('vilda_baseline_pacjenta.js', win);
  return { win, pola, powiadom: (info) => Promise.all(listeners.map((cb) => cb(info))) };
}

const REKORD = (payload) => ({ snapshots: [{ snapshotId: 's2', payload }], snapshotCount: 2 });
const tick = () => new Promise((r) => { setTimeout(r, 20); });

describe('Linia bazowa podąża za rekordem', () => {
  it('montuje się na sejfie i po zmianie wczytanego pacjenta czyta głowę rekordu', async () => {
    const payload = { name: 'Fikcyjna Ola', user: { lastName: 'Fikcyjna', firstName: 'Ola', dobISO: '2021-05-05', sex: 'K' } };
    const s = srodowisko({ pid: 'p1', name: 'Fikcyjna Ola', baza: { name: 'Fikcyjna Ola', user: {} }, rekordy: { p1: REKORD(payload) } });
    expect(s.win.VildaBaselinePacjenta.mount()).toBe(true);
    await s.powiadom({ patientId: 'p1', snapshotId: 's2', isUpdate: true });
    await tick();
    expect(s.win.lastLoadedData.user.dobISO).toBe('2021-05-05');
    expect(s.win.lastLoadedData).not.toBe(payload); // klon, nie ta sama referencja
    expect(s.win.VildaDobAge.ustawione).toEqual(['2021-05-05']);
    expect(s.pola.dobInput.readOnly).toBe(true);
    expect(s.pola.lastName.value).toBe('Fikcyjna');
    expect(s.pola.firstName.value).toBe('Ola');
    expect(s.pola.sex.value).toBe('K');
    expect(s.win.flushe, 'kopia w persistence odświeżona').toBe(1);
  });

  it('zachowuje bazę wybranej wizyty historycznej podczas zapisu korekty', async () => {
    const older = { name: 'Fikcyjna Ola', user: { weight: 31 } };
    const latest = { name: 'Fikcyjna Ola', user: { weight: 42 } };
    const s = srodowisko({ pid: 'p1', name: 'Fikcyjna Ola', baza: older, rekordy: { p1: REKORD(latest) } });
    s.win.__VILDA_HOME_GABINET_PREVIEW__ = true;
    s.win.VildaHomeEncounter = { state: () => ({ mode: 'edit' }) };
    s.win.VildaBaselinePacjenta.mount();
    await s.powiadom({ patientId: 'p1', snapshotId: 'historyczna', isUpdate: true });
    await tick();
    expect(s.win.lastLoadedData).toEqual(older);
  });

  it.each([
    [{ mode: 'edit' }, { mode: 'browse', busy: false }],
    [{ mode: 'browse', busy: false }, { mode: 'browse', busy: true }],
  ])('chroni bazę wizyty podczas przejścia z %j do %j', async (start, end) => {
    const corrected = { name: 'Fikcyjna Ola', user: { weight: 92.5 }, visit: { visitId: 'october' } };
    const latest = { name: 'Fikcyjna Ola', user: { weight: 91.5 }, visit: { visitId: 'november' } };
    const s = srodowisko({ pid: 'p1', name: 'Fikcyjna Ola', baza: corrected });
    s.win.__VILDA_HOME_GABINET_PREVIEW__ = true;
    let state = start;
    s.win.VildaHomeEncounter = { state: () => state };
    let resolveHead;
    const head = new Promise(resolve => { resolveHead = resolve; });
    s.win.VildaVault.getPatient = () => head;
    const refresh = s.win.VildaBaselinePacjenta.refreshFromHead('p1', { isUpdate: true });
    state = end;
    s.win.lastLoadedData = latest;
    resolveHead(REKORD(corrected));
    expect(await refresh).toBe(false);
    expect(s.win.lastLoadedData).toBe(latest);
    expect(s.win.flushe).toBe(0);
  });

  it.each([['edit', '2026-06-17'], ['new', '2026-10-16']])('DocPro zachowuje pomiar własnej otwartej wizyty (%s)', async (mode, date) => {
    const saved = {name: 'Fikcyjna Ola', user: {weight: 47}, visit: {visitId: 'poranna', clinicalDateISO: date}};
    const latest = {name: 'Fikcyjna Ola', user: {weight: 58}, visit: {visitId: 'popoludniowa', clinicalDateISO: '2026-10-16'}};
    const s = srodowisko({pid: 'p1', baza: saved, rekordy: {p1: REKORD(latest)}});
    s.win.__VILDA_HOME_GABINET_PREVIEW__ = true;
    s.win.frameElement = {title: 'DocPro'};
    s.win.parent = {VildaShell: {captureHomeVisitWriter: () => ({encounter: {
      state: () => ({mode, visitId: 'poranna', snapshotId: 's1', revision: 1}),
    }})}};
    expect(await s.win.VildaBaselinePacjenta.refreshFromHead('p1', {isUpdate: true})).toBe(false);
    expect(s.win.lastLoadedData).toBe(saved);
    expect(s.win.flushe).toBe(0);
  });

  it('potwierdzenie własnej rewizji i podgląd starszej wizyty nie wczytują nowszej do formularza', async () => {
    const corrected = {name: 'Fikcyjna Ola', user: {weight: 47}, visit: {visitId: 'poranna'}};
    const latest = {name: 'Fikcyjna Ola', user: {weight: 58}, visit: {visitId: 'popoludniowa'}};
    const s = srodowisko({pid: 'p1', baza: corrected, rekordy: {p1: REKORD(latest)}});
    expect(await s.win.VildaBaselinePacjenta.refreshFromHead('p1', {isUpdate: true, snapshotId: 's1', visitRevision: 1})).toBe(false);
    s.win.__VILDA_HOME_GABINET_PREVIEW__ = true;
    s.win.VildaHomeEncounter = {state: () => ({mode: 'browse', snapshotId: 's1', revision: 1})};
    expect(await s.win.VildaBaselinePacjenta.refreshFromHead('p1', {isUpdate: true})).toBe(false);
    expect(s.win.lastLoadedData).toBe(corrected);
    expect(s.win.flushe).toBe(0);
  });

  it('nie reaguje na zmianę INNEGO pacjenta niż wczytany', async () => {
    const s = srodowisko({ pid: 'p1', baza: { name: 'A' }, rekordy: { p2: REKORD({ name: 'B', user: { dobISO: '2020-01-01' } }) } });
    await s.powiadom({ patientId: 'p2', snapshotId: 's2', isUpdate: true });
    await tick();
    expect(s.win.lastLoadedData).toEqual({ name: 'A' });
    expect(s.win.VildaDobAge.ustawione).toEqual([]);
  });

  it('echo własnego „Zapisz" z formularza (ta sama wersja przez savePatient) jest pomijane', async () => {
    const s = srodowisko({ pid: 'p1', baza: { name: 'A' }, wlasny: { patientId: 'p1', snapshotId: 's2', kiedy: Date.now() }, rekordy: { p1: REKORD({ name: 'A', user: { dobISO: '2020-01-01' } }) } });
    await s.powiadom({ patientId: 'p1', snapshotId: 's2', isNew: false });
    await tick();
    expect(s.win.lastLoadedData).toEqual({ name: 'A' });
    expect(s.win.flushe).toBe(0);
  });

  // Ekran „Edytuj" i korekta nazwiska aktualizują W MIEJSCU tę samą wersję, którą przed chwilą
  // zapisał formularz — równy snapshotId nie może uchodzić za echo. To była pierwsza wersja
  // bezpiecznika i przez nią data z Karty Pacjenta przepadała.
  it('aktualizacja w miejscu (isUpdate) tej samej wersji NIE jest echem własnego zapisu', async () => {
    const s = srodowisko({ pid: 'p1', name: 'A', baza: { name: 'A' }, wlasny: { patientId: 'p1', snapshotId: 's2', kiedy: Date.now() }, rekordy: { p1: REKORD({ name: 'A', user: { dobISO: '2020-01-01' } }) } });
    await s.powiadom({ patientId: 'p1', snapshotId: 's2', isUpdate: true });
    await tick();
    expect(s.win.lastLoadedData.user.dobISO).toBe('2020-01-01');
  });

  it('gdy lekarz wpisał już INNE dziecko, baza się odświeża, ale tożsamości w polach nie podmienia', async () => {
    const s = srodowisko({ pid: 'p1', name: 'Inny Pacjent', baza: { name: 'Fikcyjna Ola' }, rekordy: { p1: REKORD({ name: 'Fikcyjna Ola', user: { lastName: 'Fikcyjna', firstName: 'Ola', dobISO: '2021-05-05' } }) } });
    await s.powiadom({ patientId: 'p1', snapshotId: 's3', isUpdate: true });
    await tick();
    expect(s.win.lastLoadedData.name).toBe('Fikcyjna Ola');
    expect(s.pola.name.value).toBe('Inny Pacjent');
    expect(s.win.VildaDobAge.ustawione).toEqual([]);
  });

  it('rekord, który stracił datę, zdejmuje blokadę z pola daty', async () => {
    const s = srodowisko({ pid: 'p1', name: 'A', baza: { name: 'A', user: { dobISO: '2020-01-01' } }, rekordy: { p1: REKORD({ name: 'A', user: {} }) } });
    s.pola.dobInput.value = '01-01-2020'; s.pola.dobInput.readOnly = true; s.pola.dobInput.dataset.dobSource = 'record';
    await s.powiadom({ patientId: 'p1', snapshotId: 's3', isUpdate: true });
    await tick();
    expect(s.pola.dobInput.readOnly).toBe(false);
    expect(s.pola.dobInput.dataset.dobSource).toBeUndefined();
    expect(s.win.lastLoadedData.user.dobISO).toBeUndefined();
  });

  it('bez sejfu z powiadomieniami moduł jest bezpiecznym no-op', () => {
    const win = { document: { readyState: 'complete', getElementById: () => null } };
    loadBrowserScript('vilda_baseline_pacjenta.js', win);
    expect(win.VildaBaselinePacjenta.mount()).toBe(false);
  });
});
