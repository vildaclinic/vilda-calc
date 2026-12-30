import { describe, expect, it } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

// Native source with controlled vault replies. All identities are fictional.
function setup({optIn = false, visitSource = false, isolateDs = false} = {}) {
  const requests = [], locks = [], signals = [];
  const values = new Map();
  let unlocked = true;
  const win = new EventTarget();
  win.document = new EventTarget();
  win.document.readyState = 'loading';
  win.CustomEvent = CustomEvent;
  win.sessionStorage = { getItem: key => values.get(key) || null };
  win.VildaVault = {
    isUnlocked: () => unlocked,
    onLock: callback => locks.push(callback),
    getPatient: id => new Promise((resolve, reject) => { requests.push({ id, resolve, reject }); }),
  };
  win.document.addEventListener('vilda:ds-source-state', event => signals.push(event.detail));
  if (optIn) win.__VILDA_HOME_GABINET_PREVIEW__ = true;
  if (visitSource) {
    const document = win.document;
    // Share the real guarded reader. An isolated DS test subscribes only DS
    // to patient-loaded so its vault requests can be counted independently.
    if (isolateDs) win.document = undefined;
    loadBrowserScript('vilda_perinatal_source.js', win);
    win.document = document;
  }
  loadBrowserScript('vilda_ds_source.js', win);
  const source = win.VildaDsSource;
  return {
    win, source, requests, signals, values,
    load(id) {
      values.set('vildaCurrentPatientId', id);
      win.document.dispatchEvent(new CustomEvent('vilda:patient-loaded', { detail: { patientId: id } }));
    },
    refresh() { win.document.dispatchEvent(new Event('vilda:sync-status-changed')); },
    clear() { values.delete('vildaCurrentPatientId'); win.dispatchEvent(new Event('vilda:user-state-cleared')); },
    lock() { unlocked = false; locks.forEach(callback => callback()); },
    unlock() { unlocked = true; },
  };
}
const record = (id, ds) => ({ patientId: id, snapshots: [{ payload: { clinical: { downSyndrome: ds } } }] });
const settle = async () => { for (let turn = 0; turn < 6; turn += 1) await Promise.resolve(); };
async function ready(e, id, ds) {
  e.load(id);
  e.requests.at(-1).resolve(record(id, ds));
  await settle();
}

describe('DS source — owned asynchronous readiness', () => {
  it.each([true, false])('publishes pending then ready for the first fictional patient (DS=%s)', async ds => {
    const e = setup();
    e.load('fictional-a');
    expect(e.source.getState()).toMatchObject({ patientId: 'fictional-a', status: 'pending' });
    e.requests[0].resolve(record('fictional-a', ds));
    await settle();
    expect(e.source.getState()).toEqual({ patientId: 'fictional-a', status: 'ready', population: ds ? 'DS' : 'OGOLNA' });
    expect(e.signals.map(state => state.status)).toEqual(['pending', 'ready']);
  });

  it.each([[true, false], [false, true], [true, true], [false, false]])('new owner closes readiness and completes even for %s → %s', async (first, second) => {
    const e = setup();
    await ready(e, 'fictional-a', first);
    e.signals.length = 0;
    e.load('fictional-b');
    expect(e.source.getState()).toMatchObject({ patientId: 'fictional-b', status: 'pending' });
    e.requests.at(-1).resolve(record('fictional-b', second));
    await settle();
    expect(e.source.getState()).toEqual({ patientId: 'fictional-b', status: 'ready', population: second ? 'DS' : 'OGOLNA' });
    expect(e.signals.map(state => [state.patientId, state.status])).toEqual([
      ['fictional-b', 'pending'], ['fictional-b', 'ready'],
    ]);
  });

  it('same-owner background read retains the accepted population and emits no redundant state', async () => {
    const e = setup();
    await ready(e, 'fictional-a', true);
    e.signals.length = 0;
    e.refresh();
    expect(e.source.getState()).toEqual({ patientId: 'fictional-a', status: 'ready', population: 'DS' });
    expect(e.signals).toEqual([]);
    e.requests.at(-1).resolve(record('fictional-a', true));
    await settle();
    expect(e.signals).toEqual([]);
  });

  it('accepted same-owner change is published atomically without a pending flash', async () => {
    const e = setup();
    await ready(e, 'fictional-a', true);
    e.signals.length = 0;
    e.refresh();
    e.requests.at(-1).resolve(record('fictional-a', false));
    await settle();
    expect(e.signals).toEqual([{ patientId: 'fictional-a', status: 'ready', population: 'OGOLNA' }]);
  });

  it('a failed background refresh preserves the known population for the same owner', async () => {
    const e = setup();
    await ready(e, 'fictional-a', true);
    e.refresh();
    e.requests.at(-1).reject(new Error('fictional read failure'));
    await settle();
    expect(e.source.getState()).toEqual({ patientId: 'fictional-a', status: 'ready', population: 'DS' });
  });

  it('a failed new-owner read is an error; retry reads that owner and becomes ready', async () => {
    const e = setup();
    await ready(e, 'fictional-a', true);
    e.load('fictional-b');
    e.requests.at(-1).reject(new Error('fictional read failure'));
    await settle();
    expect(e.source.getState()).toMatchObject({ patientId: 'fictional-b', status: 'error' });
    e.source.retry();
    expect(e.requests.at(-1).id).toBe('fictional-b');
    expect(e.source.getState()).toMatchObject({ patientId: 'fictional-b', status: 'pending' });
    e.requests.at(-1).resolve(record('fictional-b', false));
    await settle();
    expect(e.source.getState()).toEqual({ patientId: 'fictional-b', status: 'ready', population: 'OGOLNA' });
  });

  it('late A cannot replace B after out-of-order native reads', async () => {
    const e = setup();
    e.load('fictional-a'); e.load('fictional-b');
    e.requests[1].resolve(record('fictional-b', false)); await settle();
    e.requests[0].resolve(record('fictional-a', true)); await settle();
    expect(e.source.getState()).toEqual({ patientId: 'fictional-b', status: 'ready', population: 'OGOLNA' });
    expect(e.win.VildaPopulacjaPacjenta()).toBe('OGOLNA');
  });

  it.each(['clear', 'lock'])('%s invalidates an in-flight read so it cannot restore the outgoing diagnosis', async action => {
    const e = setup();
    e.load('fictional-a');
    e[action]();
    if (action === 'lock') e.unlock();
    e.requests[0].resolve(record('fictional-a', true)); await settle();
    expect(e.source.getState()).toEqual({ patientId: null, status: 'idle', population: 'OGOLNA' });
    expect(e.win.VildaPopulacjaPacjenta()).toBe('OGOLNA');
  });

  it('rejects a vault response labelled with a different patient', async () => {
    const e = setup();
    e.load('fictional-a');
    e.requests[0].resolve(record('fictional-b', true)); await settle();
    expect(e.source.getState()).toMatchObject({ patientId: 'fictional-a', status: 'error' });
    expect(e.win.VildaPopulacjaPacjenta()).toBe('OGOLNA');
  });

  it('uses the selected record for a free account even when the rollout also loads the visit reader', async () => {
    const e = setup({optIn:true, visitSource:true, isolateDs:true});
    e.win.VildaProAccess = {hasAccess: () => false};
    e.load('fictional-a');
    expect(e.requests.map(request => request.id)).toEqual(['fictional-a']);
    const patient = record('fictional-a', false);
    patient.profile = {status:'ready', data:{clinical:{downSyndrome:true}}};
    e.requests[0].resolve(patient);
    await settle();
    expect(e.source.getState()).toEqual({patientId:'fictional-a', status:'ready', population:'DS'});
    e.win.document.dispatchEvent(new Event('vilda:patient-profile-changed'));
    expect(e.requests.map(request => request.id)).toEqual(['fictional-a', 'fictional-a']);
    e.requests[1].resolve({...patient, profile:{status:'conflict', data:null}});
    await settle();
    expect(e.source.getState()).toMatchObject({patientId:'fictional-a', status:'error'});
    expect(e.source.maFlage()).toBe(false);
    e.load('fictional-b');
    expect(e.requests.map(request => request.id)).toEqual(['fictional-a', 'fictional-a', 'fictional-b']);
    e.requests[2].resolve(record('fictional-b', false));
    await settle();
    expect(e.source.getState()).toEqual({patientId:'fictional-b', status:'ready', population:'OGOLNA'});
  });

  it.each([true, false])('keeps the active visit population (DS=%s) without reading the newest technical snapshot', ds => {
    const e = setup({optIn:true, visitSource:true});
    e.win.VildaPanelPacjent = {nieaktualny:() => false, wlasciciel:() => 'fictional-a'};
    e.win.lastLoadedData = {visit:{patientId:'fictional-a'}, clinical:{downSyndrome:ds}};
    e.load('fictional-a');
    e.refresh();
    expect(e.requests).toHaveLength(0);
    expect(e.source.getState()).toEqual({patientId:'fictional-a', status:'ready', population:ds ? 'DS' : 'OGOLNA'});
    // A new visit explicitly receives its own current profile-derived payload.
    e.win.lastLoadedData = {visit:{patientId:'fictional-a', visitId:'fictional-new'}, clinical:{downSyndrome:!ds}};
    e.win.document.dispatchEvent(new Event('vilda:data-applied'));
    expect(e.requests).toHaveLength(0);
    expect(e.source.getState()).toEqual({patientId:'fictional-a', status:'ready', population:ds ? 'OGOLNA' : 'DS'});
    expect(e.signals.at(-1)).toEqual(e.source.getState());
  });

  it('never reuses a scoped visit diagnosis after readiness or the exact visit owner is lost', () => {
    const e = setup({optIn:true, visitSource:true});
    let stale = false;
    e.win.VildaPanelPacjent = {nieaktualny:() => stale, wlasciciel:() => 'fictional-a'};
    e.win.lastLoadedData = {visit:{patientId:'fictional-a'}, clinical:{downSyndrome:true}};
    e.load('fictional-a');
    expect(e.source.maFlage()).toBe(true);
    stale = true;
    expect(e.source.getState()).toEqual({patientId:'fictional-a', status:'pending', population:'OGOLNA'});
    expect(e.source.maFlage()).toBe(false);
    e.win.document.dispatchEvent(new Event('vilda:data-applied'));
    stale = false;
    e.win.lastLoadedData.visit.patientId = 'fictional-b';
    e.refresh();
    expect(e.source.getState()).toEqual({patientId:'fictional-a', status:'pending', population:'OGOLNA'});
    e.win.lastLoadedData.visit.patientId = 'fictional-a';
    e.refresh();
    expect(e.source.maFlage()).toBe(true);
    e.lock();
    expect(e.source.getState()).toEqual({patientId:null, status:'idle', population:'OGOLNA'});
    expect(e.requests).toHaveLength(0);
  });

  it('retains the legacy vault path when the opt-in panel has no guarded visit reader', async () => {
    const e = setup({optIn:true});
    await ready(e, 'fictional-a', true);
    e.win.document.dispatchEvent(new Event('vilda:data-applied'));
    expect(e.requests).toHaveLength(1);
    expect(e.source.getState()).toEqual({patientId:'fictional-a', status:'ready', population:'DS'});
  });
});

// P-OTYLOSC-SDS-POPULACJA: ta sama reguła rekordu co wczytaj(), ale dla pacjenta podanego przez Kartę, nie pacjenta strony.
describe('DS source — population of the patient whose chart is open', () => {
  const chart = (status, clinical) => ({ profile: { status, data: { clinical } }, snapshots: [{ payload: {} }] });
  const flag = { downSyndrome: true }, coded = { clinical: { growthReferenceIcd10: 'Q90.9' } };

  it.each([false, true])('outside visit scope: flag from the chart, code from the visit (perinatal reader: %s)', visitSource => {
    const { win, source, requests } = setup({ optIn: true, visitSource });
    win.VildaProAccess = { hasAccess: () => false };
    expect(source.populacjaKarty(chart('ready', flag), {})).toBe('DS');
    expect(source.populacjaKarty(chart('legacy', flag), {})).toBe('DS');
    expect(source.populacjaKarty(chart('ready', undefined), coded)).toBe('DS');
    expect(source.populacjaKarty(chart('ready', undefined), {})).toBe('OGOLNA');
    expect(source.populacjaKarty(chart('ready', { downSyndrome: false }), { clinical: flag })).toBe('OGOLNA'); // zdjęte w kartotece
    expect(source.populacjaKarty(chart('conflict', flag), {})).toBe('OGOLNA'); // nieczytelna kartoteka — wizyta
    expect(source.populacjaKarty(chart('conflict', undefined), { clinical: flag })).toBe('DS');
    expect(source.populacjaKarty(null, { clinical: flag })).toBe('DS');
    expect(requests).toHaveLength(0);
  });

  it('in visit scope only the displayed visit decides', () => {
    const { win, source } = setup({ optIn: true, visitSource: true });
    win.VildaProAccess = { hasAccess: () => true };
    expect(source.populacjaKarty(chart('ready', flag), {})).toBe('OGOLNA');
    expect(source.populacjaKarty(chart('ready', undefined), { clinical: flag })).toBe('DS');
    expect(source.populacjaKarty(chart('ready', undefined), coded)).toBe('DS');
  });
});

describe('DS source from coded diagnoses', () => {
  const owner = 'fictional-a';
  const coded = (code, extra = {}) => ({ id: `${code}:${extra.dateISO || ''}`, patientId: owner,
    treatmentContext: { schemaVersion: 1, kind: 'diagnosis', name: 'Fikcyjne rozpoznanie',
      code, status: 'active', dateISO: '2026-11-28', ...extra } });

  it.each(['Q90', 'Q90.0', 'Q90.1', 'Q90.2', 'Q90.9'])('accepts canonical %s and pins it without changing the manual flag', code => {
    const { win, source } = setup();
    loadBrowserScript('runtime/patient-treatment-v1/model.js', win);
    expect(source.diagnosisCodeFromNotes([coded(code)], owner)).toBe(code);
    const visit = { clinical: { downSyndrome: false } };
    source.applyDiagnosisToVisit(visit, code);
    expect(source.usesZemel(visit)).toBe(true);
    expect(visit.clinical.downSyndrome).toBe(false);
    const next = { ...visit };
    source.applyDiagnosisToVisit(next, null);
    expect(source.usesZemel(next)).toBe(false);
    expect(source.diagnosisCode(visit)).toBe(code);
    expect(source.usesZemel({ clinical: { downSyndrome: true } })).toBe(true);
  });

  it('retains a closed diagnosis and rejects family lookalikes, free text, and another patient', () => {
    const { win, source } = setup();
    loadBrowserScript('runtime/patient-treatment-v1/model.js', win);
    const unrelated = [coded('Q90.3'), coded('Q90.90'), coded('Q91'), coded('Q900'),
      coded('', { name: 'Zespół Downa' }), { ...coded('Q90'), patientId: 'fictional-b' }];
    expect(source.diagnosisCodeFromNotes(unrelated, owner)).toBeNull();
    expect(source.diagnosisCodeFromNotes([...unrelated, coded('Q90.2', { status: 'closed' })], owner)).toBe('Q90.2');
  });

  it('reads a pinned ICD diagnosis only from the accepted visit of the current patient', () => {
    const e = setup({ optIn: true, visitSource: true });
    e.win.VildaPanelPacjent = { nieaktualny: () => false, wlasciciel: () => owner };
    const generalVisit = { visit: { patientId: owner, visitId: 'fictional-old' } };
    const codedVisit = { visit: { patientId: owner, visitId: 'fictional-new' },
      clinical: { growthReferenceIcd10: 'Q90.9' } };
    e.win.lastLoadedData = codedVisit;
    e.load(owner);
    expect(e.source.getState()).toMatchObject({ patientId: owner, status: 'ready', population: 'DS' });
    e.win.lastLoadedData = generalVisit;
    e.win.document.dispatchEvent(new Event('vilda:data-applied'));
    expect(e.source.getState()).toEqual({ patientId: owner, status: 'ready', population: 'OGOLNA' });
    expect(e.requests).toHaveLength(0);
  });
});
