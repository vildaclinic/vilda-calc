import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { describe, expect, it, vi } from 'vitest';

const chrome = readFileSync(new URL('../../vilda_chrome.js', import.meta.url), 'utf8');
const menu = chrome.slice(chrome.indexOf('function Ch_docproFinish('), chrome.indexOf('function Cm_paintDocproMenu('));
const guard = readFileSync(new URL('../../vilda_docpro_visit_guard.js', import.meta.url), 'utf8');

describe('Zakończenie wizyty z menu DocPro', () => {
  it('oba menu przekazują kliknięcie tylko temu formularzowi i tej wizycie, dla których otwarto menu', () => {
    const button = { click: vi.fn() };
    const opened = { patientId: 'fikcyjny-a', visitId: 'w1', button, writer: { isCurrent: vi.fn(() => true) } };
    const patient = { ...opened };
    const source = { docproFinish: { ...opened } };
    const run = vm.runInNewContext(menu + '\nCh_finishDocpro', {
      Ch_saveSource: () => source, Ch_headerPatient: () => patient, F: vi.fn(), Ch_refreshSaveState: vi.fn(),
    });
    run(opened);
    expect(button.click).toHaveBeenCalledTimes(1);
    opened.writer.isCurrent.mockReturnValueOnce(false);
    run(opened);
    button.disabled = true;
    run(opened);
    button.disabled = false;
    patient.visitId = 'w2';
    run(opened);
    source.docproFinish.visitId = 'w2';
    run(opened);
    patient.visitId = source.docproFinish.visitId = 'w1';
    patient.patientId = source.docproFinish.patientId = 'fikcyjny-b';
    run(opened);
    patient.patientId = source.docproFinish.patientId = opened.patientId;
    const replacement = { click: vi.fn() };
    source.docproFinish.button = replacement;
    run(opened);
    expect(button.click).toHaveBeenCalledTimes(1);
    expect(replacement.click).not.toHaveBeenCalled();
  });

  it('tylko nowy komunikat o tej odmowie zastępuje komunikat formularza', async () => {
    const button = {
      id: 'docproFinishVisit', disabled: true, title: '',
      hasAttribute() { return this.active; }, toggleAttribute(name, value) { this.active = value; },
    };
    const feedback = { textContent: '' };
    const note = { textContent: 'Sprawdź dane.', dataset: { visitFinishProblem: 'true' } };
    const elements = { docproFinishVisit: button, docproFinishFeedback: feedback, toast: note };
    const visit = { patientId: 'fikcyjny-a', visitId: 'w1' };
    const finish = vi.fn(() => false);
    let click;
    vm.runInNewContext(guard, { window: {
      document: {
        readyState: 'complete', documentElement: { dataset: {} }, getElementById: id => elements[id],
        addEventListener(type, fn, capture) { if (type === 'click' && !capture) click = fn; },
        dispatchEvent: vi.fn(), querySelectorAll: () => [],
      },
      __VILDA_HOME_GABINET_PREVIEW__: true, location: { pathname: '/docpro.html' },
      frameElement: { classList: { contains: () => true } },
      parent: { VildaShell: { captureHomeVisitWriter: () => ({ isCurrent: () => true }) } },
      sessionStorage: { getItem: () => visit.patientId }, addEventListener: vi.fn(), CustomEvent: class {},
      VildaAuthUI: { isBootReady: () => true }, VildaDocproStatePersistence: { isReady: () => true },
      VildaDymek: { ID: 'toast' }, VildaDataImportExport: {
        isMainSessionRestorePending: () => false, getWorkingVisitFinishAction: () => ({ ...visit }), finishWorkingVisit: finish,
      },
    } });
    expect(button).toMatchObject({ active: true, disabled: false });
    await click({ target: button }); // poprzedni dymek
    expect(feedback.textContent).toContain('Wizyta nadal jest otwarta');
    finish.mockImplementationOnce(() => { elements.toast = { ...note, dataset: {} }; return false; });
    await click({ target: button }); // nowa podpowiedź niezwiązana z zakończeniem
    expect(feedback.textContent).toContain('Wizyta nadal jest otwarta');
    finish.mockImplementationOnce(() => { elements.toast = { ...note }; return false; });
    await click({ target: button });
    expect(feedback.textContent).toBe('');
    finish.mockImplementationOnce(() => { visit.visitId = 'w2'; return false; });
    await click({ target: button });
    expect(feedback.textContent).toBe('');
  });
});
