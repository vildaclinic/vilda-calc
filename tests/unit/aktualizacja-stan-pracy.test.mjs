import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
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
      expect(pending(host)).toBe(true);
    });

  it.each(['saved', 'saving', 'error', 'dirty', 'new_patient'])('chroni ukryty formularz w stanie %s', state => {
    const start = form();
    start.VildaSaveStatusIndicator.getState = () => state;
    expect(pending(shell(view(), start))).toBe(true);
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
    expect(pending(host)).toBe(true);
    guest.VildaDataImportExport.getSaveReadiness = () => ({ ready: false, reason: 'guest' });
    expect(pending(guest)).toBe(true);
    const start = form();
    start.VildaSaveStatusIndicator.getCurrentDecision = () => ({ ready: true, state: 'new_patient' });
    expect(pending(start)).toBe(true);
    start.VildaSaveStatusIndicator.getCurrentDecision = () => ({ ready: false, state: 'hidden' });
    expect(pending(start)).toBe(true);
  });

  it.each([
    { VildaHomeGabinet: { isRapidIntake: () => true } },
    { VildaHomeEncounter: { state: () => ({ mode: 'edit' }) } },
    { VildaHomeEncounter: { state: () => ({ mode: 'browse', busy: true }) } },
    { VildaLabClearState: { read: () => 'pending' } },
    { VildaLabClearState: { read: () => 'busy' } },
    { ClcrVisitSave: { hasUnsavedMeasurement: () => true } },
    { VildaHomePatientNative: { hasOpenInlineEditor: () => true } },
    { VildaDataImportExport: { hasUnconfirmedMainSessionWrite: () => true } },
    { VildaDataImportExport: { isSaveUserDataPending: () => true } },
  ])('uwzględnia pracę w tle, przypadek %#', state => {
    const background = form();
    if (state.VildaDataImportExport) Object.assign(background.VildaDataImportExport, state.VildaDataImportExport);
    else Object.assign(background, state);
    expect(pending(shell(view(), background))).toBe(true);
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
    expect(pending(shell(view(), background))).toBe(true);
    background.document.readyState = 'complete';
    background.document.elements.set('labPackageCard', {});
    expect(pending(shell(view(), background))).toBe(true);
    background.document.elements.clear();
    background.document.elements.set('clearAllDataBtn', {});
    expect(pending(shell(view(), background))).toBe(true);
  });
});
