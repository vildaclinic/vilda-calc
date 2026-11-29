import { describe, expect, it, vi } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

const A = 'fictive-source-patient-A';
const B = 'fictive-source-patient-B';
const flush = () => new Promise(resolve => { setImmediate(resolve); });
const record = (gnrhaStatus = 'brak', stage = '2') => ({
  snapshots: [{ payload: { user: { sex: 'M', age: 14, tannerStage: stage },
    puberty: { gnrhaStatus }, advanced: { testicularVolume: '4to6' } } }]
});

function harness({ lazyVault = false, preview = false, pro = true } = {}) {
  const documentHandlers = {}, windowHandlers = {}, storage = new Map(), requests = [], notices = [];
  const lockHandlers = [], unlockHandlers = [];
  const emitDocument = (name, detail) => (documentHandlers[name] || []).forEach(handler => handler({ type: name, detail }));
  const emitWindow = (name, event = {}) => (windowHandlers[name] || []).forEach(handler => handler({ type: name, ...event }));
  let unlocked = true;
  const w = {
    document: { readyState: 'loading', getElementById: () => null,
      addEventListener(name, handler) { (documentHandlers[name] ||= []).push(handler); } },
    sessionStorage: { getItem: key => storage.get(key) ?? null },
    addEventListener(name, handler) { (windowHandlers[name] ||= []).push(handler); },
    VildaZrodlaPacjenta: { ogloszJesliInne: (name, value) => notices.push({ name, value }) },
    VildaVault: { isUnlocked: () => unlocked,
      onLock: handler => lockHandlers.push(handler), onUnlock: handler => unlockHandlers.push(handler),
      getPatient: vi.fn(id => new Promise((resolve, reject) => { requests.push({ id, resolve, reject }); })) }
  };
  const vault = w.VildaVault;
  if (lazyVault) delete w.VildaVault;
  if (preview) {
    w.__VILDA_HOME_GABINET_PREVIEW__ = true;
    w.VildaProAccess = { hasAccess: () => pro };
    loadBrowserScript('vilda_perinatal_source.js', w);
  }
  loadBrowserScript('vilda_puberty_source.js', w);
  const source = w.VildaPubertySource;
  const setId = id => {
    w._vildaCurrentPatientId = id;
    if (id) storage.set('vildaCurrentPatientId', id); else storage.delete('vildaCurrentPatientId');
  };
  const load = id => { setId(id); emitDocument('vilda:patient-loaded', { patientId: id }); };
  return { w, source, storage, requests, notices, emitDocument, emitWindow, setId, load, vault, lockHandlers, unlockHandlers,
    lock: (notify = true) => { unlocked = false; if (notify) lockHandlers.forEach(handler => handler()); },
    unlock: () => { unlocked = true; unlockHandlers.forEach(handler => handler()); },
    async resolve(index, value = record()) { requests[index].resolve(value); await flush(); },
    async reject(index) { requests[index].reject(new Error('Fictive unreadable record')); await flush(); }
  };
}

describe('Źródło pokwitania — tożsamość i generacja odczytu', () => {
  it('podgląd bierze wywiad i wiek ciążowy z otwartej wizyty do czasu jej zamknięcia', () => {
    const h = harness({ preview: true });
    h.w.VildaPanelPacjent = { wlasciciel: () => A, nieaktualny: () => false };
    h.w.lastLoadedData = { ...record('zakonczone', '3').snapshots[0].payload,
      visit: { patientId: A }, perinatal: { gestationalWeeks: 34, gestationalDays: 1 } };
    h.load(A);
    expect(h.source.kontekstPacjenta(A)).toMatchObject({ status: 'ready',
      puberty: { gnrhaStatus: 'zakonczone' }, state: { etap: '3' },
      neonatalAge: { gestationalDays: { lower: 239, upper: 239 } } });
    h.w.lastLoadedData = { ...record('brak', '4').snapshots[0].payload, visit: { patientId: A } };
    h.emitDocument('vilda:data-applied');
    expect(h.source.kontekstPacjenta(A)).toMatchObject({ status: 'ready',
      puberty: { gnrhaStatus: 'brak' }, state: { etap: '4' } });
    h.load(B);
    expect(h.source.kontekstPacjenta(B)).toMatchObject({ status: 'unavailable', puberty: null, state: null });
    expect(h.requests).toEqual([]);
  });

  it('Free uses the corrected chart history and retains observations at their original visit age', async () => {
    const h = harness({ preview: true, pro: false });
    const saved = record('brak', '2');
    saved.profile = { status: 'ready', data: { user: { sex: 'M' }, puberty: { gnrhaStatus: 'w-trakcie' } } };
    h.load(A);
    expect(h.source.kontekstPacjenta(A).status).toBe('loading');
    // The perinatal and puberty readers independently fetch this record.
    for (const request of h.requests) request.resolve(saved);
    await flush();
    expect(h.source.kontekstPacjenta(A)).toMatchObject({ status: 'ready',
      puberty: { gnrhaStatus: 'w-trakcie' }, state: { etap: '2', wiekWpisuMies: 168 } });

    h.w.VildaProAccess.hasAccess = () => true;
    h.emitDocument('vildaProAccessChanged');
    expect(h.source.kontekstPacjenta(A)).toMatchObject({ status: 'unavailable', puberty: null, state: null });
  });

  it('never reinterprets a visit assessment after a sex correction or a conflicting chart update', async () => {
    const h = harness({ preview: true, pro: false });
    const saved = record('brak', '2');
    saved.profile = { status: 'ready', data: { user: { sex: 'F' }, puberty: { menarcheAgeYears: 12 } } };
    h.load(A);
    for (const request of h.requests) request.resolve(saved);
    await flush();
    expect(h.source.kontekstPacjenta(A)).toMatchObject({ status: 'ready', sourceSex: 'F',
      puberty: { wiekMenarcheLat: 12 }, state: null });
    const readCount = h.requests.length;
    h.emitDocument('vilda:patient-profile-changed', {patientId:A});
    for (const request of h.requests.slice(readCount)) request.resolve({...saved, profile:{status:'conflict', data:null}});
    await flush();
    expect(h.source.kontekstPacjenta(A)).toMatchObject({ status: 'unavailable', sourceSex: null, puberty: null, state: null });
  });

  it('płeć źródła pozostaje częścią gotowego rekordu i nie wycieka do innej tożsamości ani loading', async () => {
    const h = harness();
    h.load(A); await h.resolve(0);
    const context = h.source.kontekstPacjenta(A);
    expect(context.sourceSex).toBe('M');
    context.sourceSex = 'F';
    expect(h.source.kontekstPacjenta(A).sourceSex).toBe('M');
    expect(h.source.kontekstPacjenta(B).sourceSex).toBeNull();
    // Jawne ponowne wczytanie czyści; ciche odświeżenie w tle: pokwitanie-odswiezenie-w-tle.test.mjs.
    h.load(A);
    expect(h.source.kontekstPacjenta(A)).toMatchObject({ status: 'loading', sourceSex: null });
    const updated = record();
    updated.snapshots[0].payload.user.sex = 'F';
    await h.resolve(1, updated);
    expect(h.source.kontekstPacjenta(A).sourceSex).toBe('F');
    h.lock(false);
    expect(h.source.kontekstPacjenta(A)).toMatchObject({ status: 'unavailable', sourceSex: null });
  });

  it.each([undefined, null, '', 'nieznana'])('brak poprawnej płci rekordu (%j) nie tworzy sourceSex', async sex => {
    const h = harness(), saved = record();
    saved.snapshots[0].payload.user.sex = sex;
    h.load(A); await h.resolve(0, saved);
    expect(h.source.kontekstPacjenta(A)).toMatchObject({ status: 'ready', sourceSex: null });
  });

  it('odczyt scoped jest bierny; synchroniczny setter bez ID zachowuje legacy bez zgadywania pacjenta', () => {
    const h = harness();
    expect(h.source.kontekstPacjenta(A)).toEqual({ patientId: A, status: 'unavailable', sourceSex: null, puberty: null, state: null });
    expect(h.requests).toHaveLength(0);
    h.source.zapamietaj(record().snapshots[0].payload);
    expect(h.source.biezace().gnrhaStatus).toBe('brak');
    expect(h.source.stanBiezacy().etap).toBe('2');
    h.setId(A);
    expect(h.source.kontekstPacjenta(A).status).toBe('unavailable');
    expect(h.source.kontekstPacjenta(null)).toEqual({ patientId: null, status: 'unavailable', sourceSex: null, puberty: null, state: null });
    expect(h.requests).toHaveLength(0);
  });

  it('zmiana A -> B natychmiast usuwa A z nowych i dotychczasowych getterów', async () => {
    const h = harness();
    h.load(A); await h.resolve(0);
    expect(h.source.kontekstPacjenta(A).status).toBe('ready');
    h.load(B);
    expect(h.source.kontekstPacjenta(B)).toEqual({ patientId: B, status: 'loading', sourceSex: null, puberty: null, state: null });
    expect(h.source.kontekstPacjenta(A).status).toBe('unavailable');
    expect(h.source.biezace()).toBeNull();
    expect(h.source.stanBiezacy()).toBeNull();
    expect(h.source.zPolaLubRekordu('tannerStage')).toBe('');
    await h.resolve(1, record('w-trakcie', '4'));
    expect(h.source.kontekstPacjenta(B)).toMatchObject({ patientId: B, status: 'ready',
      puberty: { gnrhaStatus: 'w-trakcie' }, state: { etap: '4' } });
  });

  it.each(['resolve', 'reject'])('spóźnione A (%s) nie nadpisuje B po dwóch odczytach', async completion => {
    const h = harness();
    h.load(A); h.load(B);
    await h.resolve(1, record('w-trakcie', '4'));
    const before = h.source.kontekstPacjenta(B), notices = h.notices.length;
    await h[completion](0);
    expect(h.source.kontekstPacjenta(B)).toEqual(before);
    expect(h.source.biezace().gnrhaStatus).toBe('w-trakcie');
    expect(h.notices).toHaveLength(notices);
  });

  it.each(['resolve', 'reject'])('starszy odczyt tego samego pacjenta (%s) nie nadpisuje nowszej generacji', async completion => {
    const h = harness();
    h.load(A); h.emitDocument('vilda:sync-status-changed');
    expect(h.requests.map(request => request.id)).toEqual([A, A]);
    await h.resolve(1, record('w-trakcie', '4'));
    const before = h.source.kontekstPacjenta(A);
    await h[completion](0);
    expect(h.source.kontekstPacjenta(A)).toEqual(before);
  });

  it('jawne ponowne wczytanie tego samego pacjenta czyści dane; odrzucenie nie przywraca poprzedniego wyniku', async () => {
    const h = harness();
    h.load(A); await h.resolve(0);
    h.load(A);
    expect(h.source.kontekstPacjenta(A).status).toBe('loading');
    expect(h.source.biezace()).toBeNull();
    await h.reject(1);
    expect(h.source.kontekstPacjenta(A)).toEqual({ patientId: A, status: 'unavailable', sourceSex: null, puberty: null, state: null });
  });

  it('odrzucenie odczytu B nie zachowuje danych A', async () => {
    const h = harness();
    h.load(A); await h.resolve(0);
    h.load(B); await h.reject(1);
    expect(h.source.kontekstPacjenta(B)).toEqual({ patientId: B, status: 'unavailable', sourceSex: null, puberty: null, state: null });
    expect(h.source.biezace()).toBeNull();
  });

  it.each(['throw', 'locked', 'missing-vault', 'missing-reader'])('niedostępny sejf (%s) czyści poprzedni rekord', async mode => {
    const h = harness();
    h.load(A); await h.resolve(0);
    if (mode === 'throw') h.w.VildaVault.getPatient = () => { throw new Error('Fictive failure'); };
    if (mode === 'locked') h.lock();
    if (mode === 'missing-vault') delete h.w.VildaVault;
    if (mode === 'missing-reader') delete h.w.VildaVault.getPatient;
    h.load(B);
    expect(h.source.kontekstPacjenta(B).status).toBe('unavailable');
    expect(h.source.biezace()).toBeNull();
  });

  it('ponownie sprawdza blokadę sejfu przy odpowiedzi, nawet bez zdarzenia wylogowania', async () => {
    const h = harness();
    h.load(A); h.lock(false); await h.resolve(0);
    expect(h.source.kontekstPacjenta(A).status).toBe('unavailable');
    expect(h.source.biezace()).toBeNull();
  });

  it('wylogowanie unieważnia odczyt; późna odpowiedź nie odtwarza pacjenta', async () => {
    const h = harness();
    h.load(A);
    h.emitWindow('vilda:user-state-cleared');
    expect(h.source.kontekstPacjenta(A).status).toBe('unavailable');
    // ID może być jeszcze obecny do końca obsługi logout; generacja wystarcza.
    await h.resolve(0);
    expect(h.source.kontekstPacjenta(A).status).toBe('unavailable');
    expect(h.source.biezace()).toBeNull();
  });

  it('getter odmawia danych gotowego cache już po blokadzie sejfu, przed callbackiem', async () => {
    const h = harness();
    h.load(A); await h.resolve(0);
    h.lock(false);
    expect(h.source.kontekstPacjenta(A)).toEqual({ patientId: A, status: 'unavailable', sourceSex: null, puberty: null, state: null });
    expect(h.source.biezace()).toBeNull();
    expect(h.source.stanBiezacy()).toBeNull();
  });

  it('publiczne lock -> unlock unieważnia wcześniejszą obietnicę i czyta rekord ponownie', async () => {
    const h = harness();
    h.load(A);
    h.lock(); h.unlock();
    expect(h.requests.map(request => request.id)).toEqual([A, A]);
    expect(h.source.kontekstPacjenta(A).status).toBe('loading');
    await h.resolve(0);
    expect(h.source.kontekstPacjenta(A).status).toBe('loading');
    expect(h.source.biezace()).toBeNull();
    await h.resolve(1, record('w-trakcie'));
    expect(h.source.kontekstPacjenta(A)).toMatchObject({ status: 'ready', puberty: { gnrhaStatus: 'w-trakcie' } });
  });

  it('auth-loaded podpina publiczny cykl życia leniwie doładowanego sejfu tylko raz', async () => {
    const h = harness({ lazyVault: true });
    h.setId(A);
    expect(h.lockHandlers).toHaveLength(0);
    h.w.VildaVault = h.vault;
    h.emitDocument('vilda:auth-loaded');
    expect(h.requests).toHaveLength(1);
    h.emitDocument('vilda:auth-loaded');
    expect(h.lockHandlers).toHaveLength(1);
    expect(h.unlockHandlers).toHaveLength(1);
    h.lock(); h.unlock();
    await h.resolve(0); await h.resolve(1);
    expect(h.source.kontekstPacjenta(A).status).toBe('loading');
    await h.resolve(2, record('w-trakcie'));
    expect(h.source.kontekstPacjenta(A).puberty.gnrhaStatus).toBe('w-trakcie');
  });

  it('odpowiedź poprzedniej instancji sejfu nie publikuje danych w nowej sesji', async () => {
    const h = harness();
    h.load(A);
    h.w.VildaVault = { isUnlocked: () => true };
    await h.resolve(0);
    expect(h.source.kontekstPacjenta(A).status).toBe('unavailable');
    expect(h.source.biezace()).toBeNull();
  });

  it('gotowy cache poprzedniej instancji sejfu nie jest dostępny w nowej sesji', async () => {
    const h = harness();
    h.load(A); await h.resolve(0);
    h.w.VildaVault = { isUnlocked: () => true };
    expect(h.source.kontekstPacjenta(A).status).toBe('unavailable');
    expect(h.source.biezace()).toBeNull();
  });

  it('synchroniczny setter jawnie powiązany z ID unieważnia starszy odczyt i zwraca kopie', async () => {
    const h = harness();
    h.load(A);
    h.source.zapamietaj(record('w-trakcie', '4').snapshots[0].payload, A);
    const context = h.source.kontekstPacjenta(A);
    context.puberty.gnrhaStatus = 'brak'; context.state.etap = '1'; context.status = 'unavailable';
    await h.resolve(0);
    expect(h.source.kontekstPacjenta(A)).toMatchObject({ status: 'ready', puberty: { gnrhaStatus: 'w-trakcie' }, state: { etap: '4' } });
  });

  it.each([null, {}, { snapshots: [] }, { snapshots: [{ payload: null }] }])('brak czytelnego payloadu (%j) oznacza unavailable', async result => {
    const h = harness();
    h.load(A); await h.resolve(0, result);
    expect(h.source.kontekstPacjenta(A)).toEqual({ patientId: A, status: 'unavailable', sourceSex: null, puberty: null, state: null });
  });

  it('poprawny pusty payload kończy loading bez wymyślania danych i ogłasza ready', async () => {
    const h = harness();
    h.load(A); await h.resolve(0, { snapshots: [{ payload: {} }] });
    expect(h.source.kontekstPacjenta(A)).toEqual({ patientId: A, status: 'ready', sourceSex: null, puberty: null, state: null });
    expect(h.notices.map(notice => notice.value.status)).toEqual(['loading', 'ready']);
  });

  it('storage w innej ramce ma pierwszeństwo przed starym globalem i rozpoczyna odczyt B', async () => {
    const h = harness();
    h.load(A); await h.resolve(0);
    h.storage.set('vildaCurrentPatientId', B);
    // Ochrona działa już przed dostarczeniem asynchronicznego storage event.
    expect(h.w._vildaCurrentPatientId).toBe(A);
    expect(h.source.kontekstPacjenta(A).status).toBe('unavailable');
    expect(h.source.biezace()).toBeNull();
    h.emitWindow('storage', { key: 'vildaCurrentPatientId' });
    expect(h.requests.at(-1).id).toBe(B);
    expect(h.source.kontekstPacjenta(B).status).toBe('loading');
    await h.resolve(1, record('w-trakcie'));
    expect(h.source.kontekstPacjenta(B)).toMatchObject({ status: 'ready', puberty: { gnrhaStatus: 'w-trakcie' } });
  });

  it('usunięty klucz storage nie przywraca starego globalnego ID ani odpowiedzi w locie', async () => {
    const h = harness();
    h.load(A);
    h.storage.delete('vildaCurrentPatientId');
    h.emitWindow('storage', { key: 'vildaCurrentPatientId' });
    await h.resolve(0);
    expect(h.source.kontekstPacjenta(A).status).toBe('unavailable');
    expect(h.source.biezace()).toBeNull();
    expect(h.requests).toHaveLength(1);
  });

  it('session-changed odczytuje bieżące ID; niezwiązany klucz storage nie uruchamia odczytu', async () => {
    const h = harness();
    h.load(A); await h.resolve(0);
    h.storage.set('vildaCurrentPatientId', B);
    h.emitWindow('storage', { key: 'unrelated-preference' });
    expect(h.requests).toHaveLength(1);
    h.emitDocument('vilda:session-changed');
    expect(h.requests.at(-1).id).toBe(B);
    expect(h.source.kontekstPacjenta(B).status).toBe('loading');
  });

  it.each(['missing', 'throws'])('niedostępne storage (%s) pozwala użyć tożsamości okna', async mode => {
    const h = harness();
    if (mode === 'missing') delete h.w.sessionStorage;
    else h.w.sessionStorage.getItem = () => { throw new Error('Fictive storage restriction'); };
    h.load(A); await h.resolve(0);
    expect(h.source.kontekstPacjenta(A)).toMatchObject({ status: 'ready', puberty: { gnrhaStatus: 'brak' } });
  });
});
