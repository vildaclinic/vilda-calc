import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { MessageChannel, MessagePort } from 'node:worker_threads';
import { describe, expect, it, vi } from 'vitest';

const source = readFileSync(new URL('../../ios26-ui.js', import.meta.url), 'utf8');
const guard = source.split('// BEGIN VILDA UPDATE WORK')[1].split('// END VILDA UPDATE WORK')[0];
const pending = runInNewContext(guard + '\nupdateWorkPending');

function view(overrides = {}) {
  const elements = new Map();
  return {
    sessionStorage: { getItem: () => null },
    document: {
      readyState: 'complete',
      documentElement: { classList: { contains: cls => cls === 'vilda-embedded' } },
      querySelector: selector => selector.split(',').map(key => elements.get(key)).find(Boolean),
      getElementById: key => elements.get(key),
      elements,
    },
    ...overrides,
  };
}

function form() {
  const status = { getState: () => 'hidden', getCurrentDecision: () => ({ ready: true, state: 'hidden' }) };
  const data = { getSaveReadiness: () => ({ ready: true }), collectUserData: vi.fn(), saveUserData: vi.fn() };
  return view({ VildaSaveStatusIndicator: status, VildaDataImportExport: data });
}

function shell(...views) {
  const host = view();
  const frames = views.map((win, index) => ({ contentWindow: win, contentDocument: win.document, hidden: index > 0 }));
  host.document.elements.set('appPanes', { querySelectorAll: () => frames });
  return host;
}

describe('Aktualizacja wymaga zakończenia pracy w całej karcie', () => {
  it('pozwala aktualizować pustą powłokę, Ustawienia i samodzielny formularz bez wymuszania zapisu', () => {
    const start = form();
    const settings = view();
    const lab = view({ VildaLabClearState: { read: () => 'ready' } });
    expect(pending(start)).toBe(false);
    expect(pending(settings)).toBe(false);
    expect(pending(shell(settings, start, lab))).toBe(false);
    expect(start.VildaDataImportExport.collectUserData).not.toHaveBeenCalled();
    expect(start.VildaDataImportExport.saveUserData).not.toHaveBeenCalled();
  });

  it.each(['vildaCurrentPatientId', 'vilda:openEncounter', 'vilda:rapidDraft', 'vilda:pendingPatientLoad', 'vilda:docproVisit'])(
    'wstrzymuje po wykryciu %s, również podczas wczytywania', key => {
      const host = shell(view(), form());
      host.sessionStorage.getItem = name => name === key ? 'fikcyjny' : null;
      const work = {};
      expect(pending(host, work)).toBe(true);
      expect(work.reason).toBe(key === 'vilda:rapidDraft' ? 'szybka-sciezka' : 'praca');
    });

  it.each([
    ['saved', 'praca'], ['saving', 'zapis'], ['error', 'blad-zapisu'],
    ['dirty', 'formularz'], ['new_patient', 'formularz'],
  ])('chroni ukryty formularz w stanie %s', (state, reason) => {
    const start = form();
    start.VildaSaveStatusIndicator.getState = () => state;
    const work = {};
    expect(pending(shell(view(), start), work)).toBe(true);
    expect(work.reason).toBe(reason);
  });

  it('stan odtworzonej wizyty chroni także stronę bez własnego formularza', () => {
    const owner = view();
    owner.VildaPersistence = { readMainSession: () => ({ visit: { patientId: 'fikcyjny' } }) };
    expect(pending(owner)).toBe(true);
    owner.VildaPersistence.readMainSession = () => ({ user: { age: 0 } });
    expect(pending(owner)).toBe(true);
    owner.VildaPersistence.readMainSession = () => ({ user: { age: null, sex: 'M' } });
    expect(pending(owner)).toBe(false);
  });

  it('wykrywa zmianę przed odświeżeniem etykiety, również w trybie gościa', () => {
    const guest = form();
    guest.VildaDataImportExport.getSaveReadiness = () => ({ ready: false, reason: 'guest' });
    guest.VildaDataImportExport.captureCurrentUserDataReadOnly = () => ({ user: {}, doctor: { name: 'Fikcyjny' } });
    guest.VildaDataImportExport.hasMeaningfulMainSessionData = data => !!(data.doctor || data.bp);
    expect(pending(guest)).toBe(false);
    const host = shell(view(), guest);
    host.VildaGuestMode = true;
    guest.VildaDataImportExport.getSaveReadiness = () => ({ ready: false, reason: 'vault-locked' });
    expect(pending(host)).toBe(false);
    expect(pending(guest)).toBe(true);
    guest.VildaDataImportExport.captureCurrentUserDataReadOnly = () => ({ bp: { systolic: 120 } });
    const work = {};
    expect(pending(host, work)).toBe(true);
    expect(work.reason).toBe('formularz');
    guest.VildaDataImportExport.getSaveReadiness = () => ({ ready: false, reason: 'guest' });
    expect(pending(guest)).toBe(true);
    const start = form();
    start.VildaSaveStatusIndicator.getCurrentDecision = () => ({ ready: true, state: 'new_patient' });
    expect(pending(start)).toBe(true);
    start.VildaSaveStatusIndicator.getCurrentDecision = () => ({ ready: false, state: 'hidden' });
    expect(pending(start)).toBe(true);
  });

  it.each([
    ['szybka-sciezka', { VildaHomeGabinet: { isRapidIntake: () => true } }],
    ['praca', { VildaHomeEncounter: { state: () => ({ mode: 'edit' }) } }],
    ['praca', { VildaHomeEncounter: { state: () => ({ mode: 'browse', busy: true }) } }],
    ['lab-wynik', { VildaLabClearState: { read: () => 'pending' } }],
    ['lab', { VildaLabClearState: { read: () => 'busy' } }],
    ['klirens', { ClcrVisitSave: { hasUnsavedMeasurement: () => true } }],
    ['edytor', { VildaHomePatientNative: { hasOpenInlineEditor: () => true } }],
    ['blad-zapisu', { VildaDataImportExport: { hasUnconfirmedMainSessionWrite: () => true } }],
    ['zapis', { VildaDataImportExport: { isSaveUserDataPending: () => true } }],
  ])('uwzględnia pracę w tle i podaje powód %s, przypadek %#', (reason, state) => {
    const background = form();
    if (state.VildaDataImportExport) Object.assign(background.VildaDataImportExport, state.VildaDataImportExport);
    else Object.assign(background, state);
    const work = {};
    expect(pending(shell(view(), background), work)).toBe(true);
    expect(work.reason).toBe(reason);
  });

  it.each(['dialog[open]', '#tzNewTermOverlay', '#noteEditorOverlay.is-open', '#vilda-epicrisis-overlay',
    '[data-vhome-screen="registration"]'])('chroni otwarty edytor %s także po zmianie strony', selector => {
    const background = view();
    background.document.elements.set(selector, {});
    expect(pending(shell(view(), background))).toBe(true);
    background.document.elements.clear();
    expect(pending(shell(view(), background))).toBe(false);
  });

  it('przy błędzie odczytu, niegotowej ramce lub brakującym module czeka', () => {
    expect(pending(view({ sessionStorage: { getItem() { throw new Error('pamięć'); } } }))).toBe(true);
    expect(pending(shell())).toBe(true);
    const background = view();
    background.document.readyState = 'loading';
    const work = {};
    expect(pending(shell(view(), background), work)).toBe(true);
    expect(work.reason).toBe('wczytywanie');
    background.document.readyState = 'complete';
    background.document.elements.set('labPackageCard', {});
    expect(pending(shell(view(), background))).toBe(true);
    background.document.elements.clear();
    background.document.elements.set('clearAllDataBtn', {});
    expect(pending(shell(view(), background))).toBe(true);
  });
});

// Ustawienia na wierzchu, ukryte DocPro z zapisaną kartą A i inna zakładka w tle.
function waitingUpdate(background = view()) {
  const docpro = form();
  const host = shell(view(), docpro, background);
  const frames = host.document.elements.get('appPanes').querySelectorAll();
  const frame = frames[1];
  frame.title = 'DocPro';
  docpro._vildaCurrentPatientId = 'fikcyjny-A';
  docpro.VildaSaveStatusIndicator.getState = () => 'saved';
  const stale = vi.fn(() => true);
  docpro.VildaPanelPacjent = { isPatientOwnershipStale: stale };
  const discard = vi.fn(pane => frames.splice(frames.indexOf(pane), 1)[0] === pane);
  host.VildaShell = { discardSavedPaneForUpdate: discard };
  host.document.querySelectorAll = () => frames;
  host.top = host;
  const api = host.VildaServiceWorkerClientLifecycle = {};
  const state = {};
  const answer = (message, [port]) => port.postMessage({ type: 'VILDA_UPDATE_RESULT', allowed: true });
  const worker = { state: 'installed', postMessage: vi.fn(answer) };
  const prompt = { worker, registration: { waiting: worker }, ready: false, quietSince: 0 };
  let onMessage;
  const navigator = { serviceWorker: { addEventListener(type, fn) { if (type === 'message') onMessage = fn; } } };
  const lifecycle = source.slice(source.indexOf('// BEGIN VILDA UPDATE WORK'), source.indexOf('function Mt(registration, worker, reason)'));
  const { tick, confirm } = runInNewContext(lifecycle + '\nupdatePrompt = prompt; ({ tick: () => updatePromptTick(prompt), confirm: confirmUpdateVersion })', {
    window: host, document: host.document, navigator, MessageChannel, setTimeout, clearTimeout, clearInterval,
    D: () => state, prompt,
  });
  return { host, docpro, frame, background, stale, discard, api, onMessage, prompt, worker, tick, state, confirm, navigator };
}

describe('Ponowienie aktualizacji i potwierdzenie wersji', () => {
  it('chwilowa blokada w momencie kliknięcia zachowuje powód i wymaga ponownego kliknięcia', async () => {
    const { host, tick, api, prompt, worker } = waitingUpdate();
    await tick();
    host.VildaSyncIntegration = { isStartupSyncInProgress: () => true };
    const attempt = api.requestAppUpdate(prompt.registration);
    delete host.VildaSyncIntegration;
    expect(await attempt).toBe(false);
    await tick();
    expect(api.updateRetryMessage()).toContain('synchronizacja');
    expect(prompt.ready).toBe(true);
    expect(worker.postMessage.mock.calls.map(([m]) => m.type)).toEqual(['VILDA_UPDATE_CHECK', 'VILDA_UPDATE_CHECK']);
  });

  it.each(['VILDA_UPDATE_CHECK', 'SKIP_WAITING'])(
    'przekroczenie czasu przy kliknięciu (%s) wyjaśnia problem i nie ponawia aktywacji', async stage => {
      const { tick, api, prompt, worker } = waitingUpdate();
      await tick();
      worker.postMessage.mockImplementation(({ type, reportTimeout }, [port]) => {
        port.postMessage({ type: 'VILDA_UPDATE_RESULT', allowed: type !== stage, timedOut: reportTimeout && type === stage });
      });
      expect(await api.requestAppUpdate(prompt.registration)).toBe(false);
      expect(api.updateRetryMessage()).toContain('na czas');
      await tick();
      const activations = worker.postMessage.mock.calls.filter(([m]) => m.type === 'SKIP_WAITING');
      expect(activations).toHaveLength(stage === 'SKIP_WAITING' ? 1 : 0);
    });

  it('odmowa usuwa znacznik, a podwójne kliknięcie nie uruchamia kolejnej próby', async () => {
    const { host, tick, api, prompt, worker } = waitingUpdate();
    await tick();
    prompt.current = '1.0.0';
    prompt.next = '1.0.1';
    const setItem = vi.fn(), removeItem = vi.fn();
    Object.assign(host.sessionStorage, { setItem, removeItem });
    worker.postMessage.mockImplementation(({ type }, [port]) => {
      port.postMessage({ type: 'VILDA_UPDATE_RESULT', allowed: type !== 'SKIP_WAITING' });
    });
    const first = api.requestAppUpdate(prompt.registration);
    expect(await api.requestAppUpdate(prompt.registration)).toBe(false);
    expect(await first).toBe(false);
    expect(setItem).toHaveBeenCalledExactlyOnceWith('vilda:pendingUpdateVersion', '1.0.1');
    expect(removeItem).toHaveBeenCalledExactlyOnceWith('vilda:pendingUpdateVersion');
    await tick();
    expect(api.updateRetryMessage()).toContain('gotowości wszystkich okien');
    expect(api.updateRetryMessage()).not.toContain('na czas');
    expect(worker.postMessage.mock.calls.filter(([m]) => m.type === 'SKIP_WAITING')).toHaveLength(1);
  });

  it.each(['stara wersja', 'zmiana kontrolera', 'niepoprawna odpowiedź'])(
    'brak fałszywego potwierdzenia po wczytaniu (%s)', async mode => {
      const { host, confirm, navigator } = waitingUpdate();
      const removeItem = vi.fn();
      host.sessionStorage = { getItem: () => '1.0.1', removeItem };
      host.document.createElement = vi.fn();
      navigator.serviceWorker.controller = {
        postMessage({ type }, [port]) {
          if (mode === 'zmiana kontrolera') navigator.serviceWorker.controller = {};
          port.postMessage({
            type: mode === 'niepoprawna odpowiedź' ? 'VILDA_UPDATE_RESULT' : type,
            wersja: mode === 'stara wersja' ? '1.0.0' : '1.0.1',
          });
        },
      };
      await confirm();
      expect(removeItem).toHaveBeenCalledExactlyOnceWith('vilda:pendingUpdateVersion');
      expect(host.document.createElement).not.toHaveBeenCalled();
    });
});

function waitingUpdateWithClearance(unsaved) {
  const calculator = form();
  const context = waitingUpdate(calculator);
  const calculatorFrame = context.host.document.querySelectorAll('iframe.app-pane')[2];
  calculatorFrame.title = 'Kalkulator klirensu';
  calculator._vildaCurrentPatientId = context.docpro._vildaCurrentPatientId;
  calculator.VildaSaveStatusIndicator.getState = () => 'saved';
  calculator.ClcrVisitSave = { hasUnsavedMeasurement: () => unsaved };
  const calculatorStale = vi.fn(() => true);
  calculator.VildaPanelPacjent = { isPatientOwnershipStale: calculatorStale };
  return { ...context, calculatorFrame, calculatorStale };
}

describe('Aktualizacja przy ukrytym DocPro po zamknięciu pacjenta', () => {
  it('pytania Ustawień, bramki przeładowania i workera są tylko odczytem', () => {
    const { api, onMessage, stale, discard } = waitingUpdate();
    expect(api.updateBannerGateReasons()).toContain('docpro');
    expect(api.canReloadForUpdate()).toBe(false);
    const postMessage = vi.fn();
    onMessage({ data: { type: 'VILDA_UPDATE_IDLE' }, ports: [{ postMessage }] });
    expect(postMessage).toHaveBeenCalledWith(false);
    expect(stale).not.toHaveBeenCalled();
    expect(discard).not.toHaveBeenCalled();
  });

  it('potwierdzenie instalacji obejmuje otwarcie karty w trakcie obsługi zapytania', async () => {
    const { tick, api, onMessage, worker, background } = waitingUpdate();
    await tick();
    expect(api.canReloadForUpdate()).toBe(true);
    const ask = () => new Promise(resolve => {
      onMessage({
        source: worker, data: { type: 'VILDA_UPDATE_IDLE' }, ports: [{ postMessage: resolve }],
      });
    });
    expect(await ask()).toBe(true);
    const response = ask();
    background._vildaCurrentPatientId = 'fikcyjna-B';
    expect(await response).toBe(false);
    expect(background._vildaCurrentPatientId).toBe('fikcyjna-B');
  });

  it('tylko takt oczekującej aktualizacji usuwa stare DocPro i pyta workera o wszystkie okna', async () => {
    const { tick, prompt, stale, discard, frame, worker, api } = waitingUpdate();
    await tick();
    expect(stale).toHaveBeenCalledOnce();
    expect(discard).toHaveBeenCalledExactlyOnceWith(frame);
    expect(worker.postMessage).toHaveBeenCalledExactlyOnceWith({ type: 'VILDA_UPDATE_CHECK', reportTimeout: true }, [expect.any(MessagePort)]);
    expect(prompt.ready).toBe(true);
    expect(api.updateBannerGateReasons()).toEqual([]);
  });

  it('usuwa po jednej nieaktualnej ramce na takt i czeka na zamknięcie obu przed pytaniem do workera', async () => {
    const { tick, prompt, discard, frame, calculatorFrame, calculatorStale, worker, state } = waitingUpdateWithClearance(false);
    await tick();
    expect(discard).toHaveBeenCalledExactlyOnceWith(frame);
    expect(calculatorStale).not.toHaveBeenCalled();
    expect(state.updateBannerDeferReasons).toEqual(['klirens-panel']);
    expect(worker.postMessage).not.toHaveBeenCalled();
    expect(prompt.ready).toBe(false);
    await tick();
    expect(calculatorStale).toHaveBeenCalledOnce();
    expect(discard).toHaveBeenCalledTimes(2);
    expect(discard).toHaveBeenNthCalledWith(2, calculatorFrame);
    expect(worker.postMessage).toHaveBeenCalledExactlyOnceWith({ type: 'VILDA_UPDATE_CHECK', reportTimeout: true }, [expect.any(MessagePort)]);
    expect(state.updateBannerDeferReasons).toEqual([]);
    expect(prompt.ready).toBe(true);
  });

  it('nie usuwa żadnej z ramek i wskazuje niezapisany pomiar klirensu', async () => {
    const { tick, prompt, discard, stale, calculatorStale, worker, state } = waitingUpdateWithClearance(true);
    await tick();
    expect(state.updateBannerDeferReasons).toEqual(['klirens']);
    expect(stale).not.toHaveBeenCalled();
    expect(calculatorStale).not.toHaveBeenCalled();
    expect(discard).not.toHaveBeenCalled();
    expect(worker.postMessage).not.toHaveBeenCalled();
    expect(prompt.ready).toBe(false);
  });

  it.each([
    ['inna oczekująca wersja', ({ prompt }) => { prompt.registration.waiting = null; }],
    ['trwa instalacja', ({ worker }) => { worker.state = 'installing'; }],
    ['widoczne DocPro', ({ frame }) => { frame.hidden = false; }],
    ['inny panel', ({ frame }) => { frame.title = 'Start'; }],
    ['gość', ({ host }) => { host.VildaGuestMode = true; }],
    ['otwarta wizyta', ({ host }) => { host.sessionStorage.getItem = key => key === 'vilda:openEncounter' ? 'B' : null; }],
    ['wiek w sesji', ({ host }) => { host.VildaPersistence = { readMainSession: () => ({ user: { age: 0 } }) }; }],
    ['synchronizacja', ({ host }) => { host.VildaSyncIntegration = { isStartupSyncInProgress: () => true }; }],
    ['zapis', ({ docpro }) => { docpro.VildaDataImportExport.isSaveUserDataPending = () => true; }],
    ['niezapisana zmiana', ({ docpro }) => { docpro.VildaSaveStatusIndicator.getState = () => 'dirty'; }],
    ['edytor', ({ docpro }) => { docpro.document.elements.set('dialog[open]', {}); }],
    ['wynik w dalszej ramce', ({ background }) => { background.VildaLabClearState = { read: () => 'pending' }; }],
  ])('nie próbuje usuwać ramki, gdy występuje inna przeszkoda (%s)', async (name, block) => {
    const context = waitingUpdate();
    block(context);
    await context.tick();
    expect(context.stale).not.toHaveBeenCalled();
    expect(context.discard).not.toHaveBeenCalled();
    expect(context.worker.postMessage).not.toHaveBeenCalled();
    expect(context.prompt.ready).toBe(false);
  });

  it.each([
    ['wciąż aktualny pacjent', ({ stale }) => stale.mockReturnValue(false), 0],
    ['brak potwierdzenia', ({ stale }) => stale.mockReturnValue(undefined), 0],
    ['odmowa', ({ discard }) => discard.mockReturnValue(false)],
    ['odpowiedź asynchroniczna', ({ discard }) => discard.mockResolvedValue(true)],
    ['ramka nadal obecna', ({ discard }) => discard.mockReturnValue(true)],
    ['błąd powłoki', ({ discard }) => discard.mockImplementation(() => { throw new Error('powłoka'); })],
  ])('pozostawia blokadę DocPro (%s)', async (name, block, attempts = 1) => {
    const context = waitingUpdate();
    block(context);
    await context.tick();
    expect(context.stale).toHaveBeenCalledOnce();
    expect(context.discard).toHaveBeenCalledTimes(attempts);
    expect(context.worker.postMessage).not.toHaveBeenCalled();
    expect(context.state.updateBannerDeferReasons).toEqual(['docpro']);
    expect(context.prompt.ready).toBe(false);
  });

  it('ponownie sprawdza kartę po usunięciu ramki, zanim zapyta workera', async () => {
    const { host, discard, tick, worker, state } = waitingUpdate();
    const remove = discard.getMockImplementation();
    discard.mockImplementation(frame => {
      host._vildaCurrentPatientId = 'fikcyjny-B';
      return remove(frame);
    });
    await tick();
    expect(worker.postMessage).not.toHaveBeenCalled();
    expect(state.updateBannerDeferReasons).toEqual(['praca']);
  });

  it('odróżnia sprawdzanie okien od przekroczenia czasu odpowiedzi i ponawia kontrolę', async () => {
    const { tick, worker, api, prompt } = waitingUpdate();
    const update = tick();
    expect(api.updateBannerGateReasons(true)).toEqual(['sprawdzanie-okien']);
    await update;
    worker.postMessage.mockImplementationOnce((message, [port]) => port.postMessage({
      type: 'VILDA_UPDATE_RESULT', allowed: false, timedOut: true,
    }));
    await tick();
    expect(prompt.ready).toBe(false);
    expect(api.updateBannerGateReasons(true)).toEqual(['limit-czasu']);
    await tick();
    expect(prompt.ready).toBe(true);
    expect(api.updateBannerGateReasons(true)).toEqual([]);
    prompt.registration.waiting = null;
    expect(api.updateBannerGateReasons(true)).toEqual(['niegotowa']);
  });

  it('starszy kontroler może milczeć, ale aktualizacja wymaga potwierdzenia przez oczekującego workera', async () => {
    vi.useFakeTimers();
    try {
      const { tick, worker, api, prompt } = waitingUpdate();
      const active = { postMessage: vi.fn() };
      prompt.registration.active = active;
      worker.postMessage.mockImplementationOnce(() => {});
      const check = tick();
      await vi.advanceTimersByTimeAsync(7000);
      await check;
      expect(active.postMessage).toHaveBeenCalledOnce();
      expect(worker.postMessage).toHaveBeenCalledOnce();
      expect(prompt.ready).toBe(false);
      expect(api.updateBannerGateReasons(true)).toEqual(['brak-odpowiedzi']);
      await tick();
      expect(prompt.ready).toBe(true);
      expect(active.postMessage).toHaveBeenCalledOnce();
      expect(worker.postMessage).toHaveBeenCalledTimes(2);
    } finally { vi.useRealTimers(); }
  });

  it('jawnej odmowy aktywnego kontrolera nie zastępuje odpowiedzią oczekującego workera', async () => {
    const { tick, worker, api, prompt } = waitingUpdate();
    prompt.registration.active = {
      postMessage(message, [port]) { port.postMessage({ type: 'VILDA_UPDATE_RESULT', allowed: false }); },
    };
    await tick();
    expect(worker.postMessage).not.toHaveBeenCalled();
    expect(api.updateBannerGateReasons(true)).toEqual(['inne-okno']);
  });

  it('po usunięciu ramki respektuje odmowę workera', async () => {
    const { tick, worker, prompt, state } = waitingUpdate();
    worker.postMessage.mockImplementation((message, [port]) => port.postMessage({ type: 'VILDA_UPDATE_RESULT', allowed: false }));
    await tick();
    expect(prompt.ready).toBe(false);
    expect(state.updateBannerDeferReasons).toEqual(['inne-okno']);
  });
});

describe('Rejestracja aktualizacji przy otwieraniu aplikacji', () => {
  function observe(controller) {
    const state = {
      updatefoundRegistrations: new WeakSet(), statechangeWorkers: new WeakSet(),
      updatefoundListenerCount: 0, statechangeListenerCount: 0,
    };
    const installed = vi.fn();
    const helpers = source.slice(source.indexOf('function Se('), source.indexOf('function D()'));
    const setup = source.slice(source.indexOf('function On('), source.indexOf('// P-PWA-PACJENT:'));
    const register = runInNewContext(helpers + setup + '\nOn', {
      D: () => state, Mt: (registration, worker) => { if (worker) installed(worker); },
      navigator: { serviceWorker: { controller } },
    });
    const worker = Object.assign(new EventTarget(), { state: 'installing' });
    const registration = Object.assign(new EventTarget(), { installing: worker, waiting: null });
    register(registration);
    return { installed, worker, registration, register, state };
  }

  it('śledzi już trwającą instalację dokładnie raz, nawet jeśli nastąpi też updatefound', () => {
    const { installed, worker, registration, register, state } = observe({});
    expect(state.statechangeListenerCount).toBe(1);
    register(registration);
    registration.dispatchEvent(new Event('updatefound'));
    worker.state = 'installed';
    registration.waiting = worker;
    worker.dispatchEvent(new Event('statechange'));
    expect(installed).toHaveBeenCalledExactlyOnceWith(worker);
    expect(state.updatefoundListenerCount).toBe(1);
    expect(state.statechangeListenerCount).toBe(1);
  });

  it('pierwsza instalacja bez kontrolera nie ogłasza aktualizacji', () => {
    const { installed, worker } = observe(null);
    worker.state = 'installed';
    worker.dispatchEvent(new Event('statechange'));
    expect(installed).not.toHaveBeenCalled();
  });
});
