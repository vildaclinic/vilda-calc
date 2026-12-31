import { afterEach, describe, expect, it, vi } from 'vitest';
import { atrapaDokumentu } from '../support/atrapa-dom-lekka.mjs';
import { krok, urzadzenie, ustawZegar } from '../support/flota-dziennika.mjs';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

// Synthetic patients only. Execute the actual view; no extracted functions or
// fresh clinical calculations stand in for saved visit state.
const PID = 'fictional-visit-patient';
const opened = [];
const visit = (id, date, user = {}, extra = {}) => ({
  patientId: PID, visitId: id, clinicalDateISO: date, origin: 'explicit',
  savedAtISO: date + 'T10:25:00.000Z', revisionCount: 1,
  payload: { user: { age: 12, ageMonths: 3, height: 152.5, weight: 43.2, sex: 'M', ...user } },
  ...extra,
});
function deferred() {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
function setup(rows = [visit('visit-1', '2026-11-03')]) {
  const doc = atrapaDokumentu(), events = new Map(), locks = [];
  doc.addEventListener = (type, fn) => { if (!events.has(type)) events.set(type, new Set()); events.get(type).add(fn); };
  doc.removeEventListener = (type, fn) => events.get(type)?.delete(fn);
  doc.dispatchEvent = event => { [...(events.get(event.type) || [])].forEach(fn => fn(event)); };
  const state = { userId: 'fictional-doctor', generation: 1, unlocked: true, patientCurrent: true };
  const vault = {
    isUnlocked: () => state.unlocked,
    getCurrentUser: () => state.unlocked ? { userId: state.userId } : null,
    captureSyncOperationSession: () => ({ userId: state.userId, generation: state.generation }),
    assertSyncOperationSession(token) {
      if (!state.unlocked || token.userId !== state.userId || token.generation !== state.generation) throw new Error('stale fictional owner');
    },
    onLock: vi.fn(fn => locks.push(fn)),
    listCarePlans: vi.fn(async () => []),
    getPatientVisits: vi.fn(async () => structuredClone(rows)),
    loadPatient: vi.fn(), restoreSnapshot: vi.fn(), saveSnapshot: vi.fn(),
  };
  const win = { document: doc, VildaVault: vault, setInterval, clearInterval, VildaDataImportExport: { applyLoadedUserData: vi.fn() } };
  loadBrowserScript('vilda_visit_history_ui.js', win);
  const opener = doc.body.appendChild(doc.createElement('button'));
  opener.textContent = 'Historia wizyt';
  opener.focus();
  const env = { win, doc, vault, state, opener, events,
    open: (opts = {}) => win.VildaVisitHistory.open(PID, { patientName: 'Pacjent fikcyjny', isCurrent: () => state.patientCurrent, ...opts }),
    close: () => win.VildaVisitHistory.close(),
    lock: () => { state.unlocked = false; state.generation++; locks.forEach(fn => fn()); },
    dialog: () => doc.body.querySelector('.vvisit-dialog'),
    detail: () => doc.body.querySelector('.vvisit-detail'),
    buttons: () => doc.body.querySelectorAll('.vvisit-visit'),
  };
  opened.push(env);
  return env;
}
afterEach(() => { opened.splice(0).forEach(env => env.close()); vi.useRealTimers(); });

describe('Historia wizyt — canonical read-only patient state', () => {
  it('shows stored measurements and age, then another visit without loading or saving anything', async () => {
    const env = setup([visit('current', '2026-11-03'), visit('older', '2025-09-01', { age: 11, ageMonths: 0, height: 140, weight: 37 })]);
    await env.open();
    expect(env.vault.getPatientVisits).toHaveBeenCalledExactlyOnceWith(PID);
    expect(env.detail().textContent).toContain('152,5 cm');
    expect(env.detail().textContent).toContain('12 lat 3 mies.');
    env.buttons()[1].click();
    expect(env.detail().textContent).toContain('01.09.2025');
    expect(env.detail().textContent).toContain('140 cm');
    expect(env.detail().textContent).toContain('11 lat');
    expect(env.buttons().map(button => button.getAttribute('aria-pressed'))).toEqual(['false', 'true']);
    expect(env.vault.loadPatient).not.toHaveBeenCalled();
    expect(env.vault.restoreSnapshot).not.toHaveBeenCalled();
    expect(env.vault.saveSnapshot).not.toHaveBeenCalled();
    expect(env.win.VildaDataImportExport.applyLoadedUserData).not.toHaveBeenCalled();
  });

  it('shows both saved measurements and directs the clinician to compare a conflict in Gabinet', async () => {
    const row = visit('same-visit', '2026-11-03', {weight:30.2, height:147});
    const second = visit(row.visitId, row.clinicalDateISO, {weight:41, height:139});
    row.payload._visitCorrection = {alternatives:[{payload:second.payload}]};
    const env = setup([row, visit('older', '2025-09-01')]);
    await env.open();
    expect(env.buttons()[0].textContent).toContain('Konflikt korekt');
    expect(env.detail().textContent).toContain('30,2 kg · 147 cm');
    expect(env.detail().textContent).toContain('41 kg · 139 cm');
    expect(env.detail().textContent).toContain('w Gabinecie');
    expect(env.detail().textContent).not.toContain(row.visitId);
    env.buttons()[1].click();
    expect(env.detail().textContent).not.toContain('Konflikt korekt');
    expect(env.detail().textContent).not.toContain('41 kg · 139 cm');
    expect(env.vault.saveSnapshot).not.toHaveBeenCalled();
  });

  it('distinguishes visits on the same day without exposing persistent identifiers', async () => {
    const env = setup([visit('secret-visit-a', '2026-11-03'), visit('secret-visit-b', '2026-11-03')]);
    await env.open();
    expect(env.buttons()[0].textContent).toContain('Wpis 1 z 2 tego dnia');
    expect(env.buttons()[1].textContent).toContain('Wpis 2 z 2 tego dnia');
    expect(env.dialog().textContent).not.toContain('secret-visit');
  });

  it('preserves a recorded infant age in weeks and displays the latest in-place update time', async () => {
    const env = setup([visit('infant', '2026-11-03', { age: 0, ageMonths: 0, ageWeeks: 8 }, { updatedAtISO: '2026-11-05T14:30:00.000Z' })]);
    await env.open();
    expect(env.buttons()[0].textContent).toContain('Wiek: 8 tyg.');
    expect(env.detail().textContent).toContain('8 tyg.');
    const expected = new Date('2026-11-05T14:30:00.000Z').toLocaleString('pl-PL', { dateStyle: 'short', timeStyle: 'short' });
    expect(env.detail().textContent).toContain('Ostatni zapis tej wizyty: ' + expected);
  });

  it.each(['savedAt', 'measuredAt'])('labels inferred visits and the date source %s', async dateSource => {
    const env = setup([visit('legacy', '2024-09-03', {}, { origin: 'legacy-inferred', dateSource, revisionCount: 4 })]);
    await env.open();
    expect(env.detail().textContent).toContain('Wizyta odtworzona z dawnych zapisów');
    expect(env.detail().textContent).toContain(dateSource === 'savedAt' ? 'Faktyczna data wizyty nie jest potwierdzona' : 'zapisanej daty pomiaru');
    expect(env.detail().textContent).toContain('Zachowane wersje tej wizyty: 4');
  });

  it('uses no current or unrelated clinical state, HTML, or inferred note associations', async () => {
    const env = setup([visit('safe', '2026-11-03', {}, {
      payload: { user: { age: 0, ageMonths: 8, height: '<img src=x onerror=alert(1)>', weight: null },
        advanced: { motherHeight: 168, fatherHeight: 182 },
        notes: [{ body: 'NOT A VISIT-LINKED NOTE' }],
        treatment: 'NOT A VISIT-LINKED TREATMENT' },
    })]);
    await env.open({ patientName: '<script>fictional name</script>' });
    expect(env.detail().textContent).toContain('0 lat 8 mies.');
    expect(env.detail().textContent).toContain('<img src=x onerror=alert(1)> cm');
    expect(env.detail().textContent).toContain('168 cm');
    expect(env.detail().textContent).not.toContain('VISIT-LINKED');
    expect(env.dialog().querySelectorAll('script, img')).toHaveLength(0);
    expect(env.detail().textContent).not.toContain('BMI');
  });

  it('shows documents linked to the exact visit even for two encounters on the same day', async () => {
    const env = setup([visit('first', '2026-11-03'), visit('second', '2026-11-03')]);
    env.win.__VILDA_HOME_GABINET_PREVIEW__ = true;
    env.win.VildaLabHistory = {isResultNote: note => !!note.labResult, isClcrResultNote: () => false};
    env.vault.listPatientNotesForPatient = vi.fn(async () => [
      {patientId: PID, title: 'Tylko pierwsza', visitContext: {visitId: 'first'}},
      {patientId: PID, title: 'Fikcyjny wynik', clinicalDateISO: '2026-10-26', labResult: {}, visitContext: {visitId: 'first'}},
      {patientId: PID, title: 'Krok planu', dueDateISO: '2026-11-24T00:00:00.000Z', careContext: {role: 'step'},
        visitContext: {visitId: 'first'}},
      {patientId: PID, title: 'Tylko druga', visitContext: {visitId: 'second'}, reminderContext: {version: 1}},
      {patientId: PID, title: 'Ogólna notatka', clinicalDateISO: '2026-11-03'},
      {patientId: 'foreign', title: 'Inna osoba', visitContext: {visitId: 'first'}},
      {patientId: PID, title: 'Leczenie', treatmentContext: {followups: [
        {visitContext: {visitId: 'first'}, body: 'Kontrola pierwsza'},
        {visitContext: {visitId: 'second'}, body: 'Kontrola druga'}
      ]}}
    ]);
    await env.open({onEdit: vi.fn()});
    expect(env.detail().textContent).toContain('Tylko pierwsza');
    expect(env.detail().textContent).toContain('Kontrola pierwsza');
    expect(env.detail().textContent).toContain('Data badania · 26.10.2026');
    expect(env.detail().textContent).toContain('Termin · 24.11.2026');
    expect(env.detail().textContent).not.toMatch(/Tylko druga|Kontrola druga|Ogólna notatka|Inna osoba/);
    env.buttons()[1].click();
    expect(env.detail().textContent).toContain('Tylko druga');
    expect(env.detail().textContent).toContain('Kontrola druga');
    expect(env.detail().textContent).not.toMatch(/Tylko pierwsza|Kontrola pierwsza|Fikcyjny wynik|Krok planu|24.11.2026/);
  });

  it('shows only care-plan entries recorded at the selected visit, once, from either native representation', async () => {
    const env = setup([visit('first', '2026-10-01'), visit('second', '2026-09-01')]);
    env.win.__VILDA_HOME_GABINET_PREVIEW__ = true;
    const first = {visitId: 'first'}, second = {visitId: 'second'};
    env.vault.listPatientNotesForPatient = vi.fn(async () => [
      {id: 'parent', patientId: PID, title: 'Plan kontroli', visitContext: first, careContext: {role: 'plan'}, body: 'Późniejszy opis planu'},
      {id: 'linked', patientId: PID, title: 'Ustalenie z wizyty', visitContext: first, careContext: {role: 'note'}}
    ]);
    env.vault.listCarePlans.mockResolvedValue([
      {id: 'parent', patientId: PID, title: 'Plan kontroli', visitContext: first, log: [
        {visitContext: first, noteId: 'linked', text: 'Ustalenie z wizyty'},
        {visitContext: second, text: 'Zamknięto krok'},
        {text: 'Wpis poza wizytą'}
      ]},
      {state: {record: {id: 'staged', patientId: PID, title: 'Plan żywienia', careContext: {log: [
        {visitContext: first, text: 'Omówiono plan żywienia'}
      ]}}}},
      {id: 'foreign', patientId: 'another', title: 'Inny pacjent', visitContext: first}
    ]);
    await env.open({onEdit: vi.fn()});
    expect(env.vault.listCarePlans).toHaveBeenCalledWith({patientId: PID});
    const detail = env.detail().textContent;
    expect(detail.match(/Plan kontroli/g)).toHaveLength(1);
    expect(detail.match(/Ustalenie z wizyty/g)).toHaveLength(1);
    expect(detail).toContain('Omówiono plan żywienia');
    expect(detail).not.toMatch(/Późniejszy opis planu|Zamknięto krok|Wpis poza wizytą|Inny pacjent/);
    env.buttons()[1].click();
    expect(env.detail().textContent).toContain('Zamknięto krok');
    expect(env.detail().textContent).not.toMatch(/Omówiono plan żywienia|Ustalenie z wizyty/);
  });

  it('handles empty visits and filters a defensive foreign-patient row', async () => {
    const env = setup([visit('foreign', '2026-11-03', {}, { patientId: 'someone-else' })]);
    await env.open();
    expect(env.detail().textContent).toContain('Brak zapisanych wizyt');
    expect(env.buttons()).toHaveLength(0);
  });

  it('has an accessible dialog, selection announcements, keyboard close and focus return', async () => {
    const env = setup();
    await env.open();
    expect(env.dialog().getAttribute('aria-labelledby')).toBeTruthy();
    expect(env.dialog().getAttribute('aria-describedby')).toBeTruthy();
    expect(env.dialog().querySelector('[role="status"]').textContent).toContain('03.11.2026');
    expect(env.doc.activeElement.className).toBe('vvisit-close');
    const lastButton = env.buttons()[0];
    const tab = { type: 'keydown', key: 'Tab', shiftKey: true, preventDefault: vi.fn() };
    env.doc.dispatchEvent(tab);
    expect(tab.preventDefault).toHaveBeenCalled();
    expect(env.doc.activeElement).toBe(lastButton);
    env.doc.dispatchEvent({ type: 'keydown', key: 'Escape', preventDefault: vi.fn() });
    expect(env.dialog()).toBeNull();
    expect(env.doc.activeElement).toBe(env.opener);
    expect([...env.events.values()].every(listeners => listeners.size === 0)).toBe(true);
  });

  it('shows an error with a retry without exposing the exception or patient payload', async () => {
    const env = setup();
    env.vault.getPatientVisits.mockRejectedValueOnce(new Error('SECRET ERROR DATA'));
    await env.open();
    expect(env.detail().textContent).toContain('Nie udało się odczytać');
    expect(env.detail().textContent).not.toContain('SECRET');
    env.detail().querySelector('button').click();
    await vi.waitFor(() => expect(env.detail().textContent).toContain('152,5 cm'));
    expect(env.vault.getPatientVisits).toHaveBeenCalledTimes(2);
  });
});

describe('Historia wizyt — owner fencing and plaintext cleanup', () => {
  it.each(['account', 'generation', 'patient', 'lock'])('discards a deferred result after %s changes', async change => {
    const env = setup(), pending = deferred();
    env.vault.getPatientVisits.mockReturnValueOnce(pending.promise);
    const reading = env.open();
    if (change === 'account') env.state.userId = 'another-fictional-doctor';
    if (change === 'generation') env.state.generation++;
    if (change === 'patient') env.state.patientCurrent = false;
    if (change === 'lock') env.lock();
    pending.resolve([visit('do-not-paint', '2026-11-03', { height: 'CONFIDENTIAL' })]);
    await reading;
    expect(env.dialog()).toBeNull();
    expect(env.doc.body.textContent).not.toContain('CONFIDENTIAL');
  });

  it('immediately clears all already rendered plaintext when the vault locks', async () => {
    const env = setup();
    await env.open();
    const oldDialog = env.dialog(), oldDetail = env.detail();
    expect(oldDetail.textContent).toContain('152,5 cm');
    env.lock();
    expect(env.dialog()).toBeNull();
    expect(oldDialog.textContent).toBe('');
    expect(oldDetail.textContent).toBe('');
    expect(oldDialog.isConnected).toBe(false);
    expect(env.doc.body.textContent).not.toContain('Pacjent fikcyjny');
  });

  it('removes rendered data after a silent session change even without interaction', async () => {
    vi.useFakeTimers();
    const env = setup();
    await env.open();
    env.state.generation++;
    await vi.advanceTimersByTimeAsync(250);
    expect(env.dialog()).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('cannot replace a newly opened patient history with an earlier request', async () => {
    const env = setup(), first = deferred();
    env.vault.getPatientVisits.mockReturnValueOnce(first.promise);
    const stale = env.open({ patientName: 'Fictional first patient' });
    await env.open({ patientName: 'Fictional second patient' });
    first.resolve([visit('stale', '2020-01-01', { height: 'STALE HEIGHT' })]);
    await stale;
    expect(env.dialog().textContent).toContain('Fictional second patient');
    expect(env.dialog().textContent).not.toContain('STALE HEIGHT');
    expect(env.vault.onLock).toHaveBeenCalledOnce();
  });

  it('closes on clearing the patient form and skips reads when locked or lacking a session guard', async () => {
    const env = setup();
    await env.open();
    env.doc.dispatchEvent({ type: 'vilda:user-state-cleared' });
    expect(env.dialog()).toBeNull();
    env.vault.getPatientVisits.mockClear();
    env.state.unlocked = false;
    expect(await env.open()).toBe(false);
    env.state.unlocked = true;
    delete env.vault.captureSyncOperationSession;
    expect(await env.open()).toBe(false);
    expect(env.vault.getPatientVisits).not.toHaveBeenCalled();
  });
});

describe('Porównanie zachowanych korekt w Gabinecie', () => {
  it('pokazuje różnice w datach i pozostałych pomiarach. Teksty pozostają tekstami', () => {
    const doc = atrapaDokumentu();
    const create = doc.createElement.bind(doc);
    doc.createElement = tag => {
      const node = create(tag);
      node.append = (...children) => children.forEach(child => node.appendChild(child));
      return node;
    };
    const win = {document:doc};
    loadBrowserScript('vilda_home_visit_history.js', win);
    const row = visit('same-visit', '2026-11-03', {weight:30.2, height:147, waist:53, measuredAtISO:'2026-11-01'});
    const second = visit(row.visitId, row.clinicalDateISO, {weight:41, height:139, waist:54, measuredAtISO:'2026-11-02'});
    row.payload.visitTitle = '<b>Pierwszy wpis</b>';
    second.payload.visitTitle = 'Drugi wpis';
    row.payload._visitCorrection = {ancestors:['a'.repeat(64)], alternatives:[{payload:second.payload, ancestors:[]}]};
    win.VildaHomeVisitHistory.appendCorrections(doc.body.appendChild(doc.createElement('main')), row);
    const sections = doc.body.querySelectorAll('.vht-copy');
    expect(sections).toHaveLength(2);
    expect(sections[0].textContent).toContain('30,2 kg · 147 cm');
    expect(sections[1].textContent).toContain('41 kg · 139 cm');
    expect(sections[0].textContent).not.toContain('Brak informacji o wersji wyjściowej.');
    expect(sections[1].textContent).toContain('Brak informacji o wersji wyjściowej.');
    expect(sections[0].textContent).toContain('Obwód talii (cm)53');
    expect(sections[1].textContent).toContain('Obwód talii (cm)54');
    expect(sections[0].textContent).toContain('Data pomiaru2026-11-01');
    expect(sections[1].textContent).toContain('Data pomiaru2026-11-02');
    expect(sections[0].textContent).toContain('<b>Pierwszy wpis</b>');
    expect(doc.body.querySelector('b')).toBeNull();
    expect(doc.body.textContent).not.toContain(row.visitId);
    doc.body.textContent = '';
    row.payload._visitCorrection.history = [];
    const latest = visit(row.visitId, row.clinicalDateISO, {weight:45, height:152}, {earlierCorrections:[row]});
    win.VildaHomeVisitHistory.appendCorrections(doc.body.appendChild(doc.createElement('main')), latest);
    expect(doc.body.textContent).toContain('Konflikt korekt wcześniejszego zapisu');
    expect(doc.body.textContent).toContain('30,2 kg · 147 cm');
    expect(doc.body.textContent).toContain('41 kg · 139 cm');
    expect(doc.body.querySelector('button')).toBeNull();
  });
});

// P-OTYLOSC-DO-KARTY, etap 4, PR A: wpisy dziennika leczenia otyłości z oznaczeniem wizyty. Notatki zapisuje PRAWDZIWY sejf
// przez produkcyjne `zapisz`; dane wyłącznie fikcyjne.
describe('Wpis leczenia otyłości w historii wizyt', () => {
  const SUROWA = /vildaOtylosc|[{}]|nie edytuj|entryId/;
  const dane = (nad = {}) => ({ type: 'continue', dateISO: '2026-11-10', ageYears: 13, ageMonths: 7, weight: 74.6,
    weightSource: 'gabinet', height: 163, heightSource: 'gabinet', drug: 'Wegovy (semaglutyd) – s.c. 1×/tydz.',
    dose: '1 mg / tydz.', comment: 'Fikcyjny komentarz', ...nad });
  let U, pid, pierwsza, druga;
  const zaloguj = async () => { ustawZegar(); U = await urzadzenie('Historia'); pid = null; };
  async function wizyta(dzien) {
    krok();
    const visit = { version: 1, visitId: crypto.randomUUID(), patientId: null, createdAtISO: `${dzien}T10:00:00.000Z`, clinicalDateISO: dzien, origin: 'explicit' };
    const zapis = await U.vault.savePatient({ name: 'Próbna Zofia', visit, user: { firstName: 'Zofia', lastName: 'Próbna', sex: 'F',
      dobISO: '2013-04-10', measuredAtISO: dzien, height: 163, weight: 74.6 } }, { dedup: false, patientId: pid });
    pid = zapis.patientId;
    return { visitId: visit.visitId, clinicalDateISO: dzien };
  }
  const notatki = () => U.vault.listPatientNotesForPatient(pid);
  async function dziennik(akcja, wiz) {
    krok();
    const plan = U.D.planDzialania(U.D.zloz(await notatki(), []), pid, akcja, { wizyta: wiz });
    expect(plan.ok, JSON.stringify(plan.bledy)).toBe(true);
    await U.D.zapisz(pid, plan.wersje, { vault: U.vault, isCurrent: () => true });
    return plan.entryId;
  }
  const notatkaLekarza = (wiz, body) => { krok(); return U.vault.savePatientNoteOnce({ id: crypto.randomUUID(), patientId: pid, title: 'Fikcyjna notatka lekarza', body,
    category: 'observation', clinicalDateISO: wiz.clinicalDateISO, visitContext: { version: 1, ...wiz } }, { requireActiveVisit: true, isCurrent: () => true }); };
  async function szczegoly(zmien = (n) => n, modul = true) {
    const wiersze = await U.vault.getPatientVisits(pid), wpisy = (await notatki()).map(zmien);
    const env = setup(wiersze);
    env.win.__VILDA_HOME_GABINET_PREVIEW__ = true;
    if (modul) env.win.VildaDziennikOtylosci = U.D;
    env.vault.listPatientNotesForPatient = vi.fn(async () => structuredClone(wpisy));
    await env.win.VildaVisitHistory.open(pid, { onEdit: vi.fn() });
    return (wiz) => {
      env.buttons()[wiersze.findIndex(row => row.visitId === wiz.visitId)].click();
      expect(env.detail().textContent).not.toMatch(SUROWA);
      return env.detail().querySelectorAll('.vvisit-documents').map(grupa => [grupa.querySelector('h4').textContent,
        ...grupa.querySelectorAll('li').map(li => li.children.map(x => x.textContent))]);
    };
  }
  const LECZENIE = ['Leczenie otyłości', ['Kontynuacja z 10.11.2026 · Wegovy 1\u00a0mg\u00a0/\u00a0tydz.', '74,6 kg · 163 cm (gabinet)\nFikcyjny komentarz']];
  const bezWizytyWNotatce = ({ visitContext: _zgubiony, ...n }) => n;
  const uszkodzona = (n) => n.category === 'leczenie-otylosci' ? { ...n, body: n.body.replace('"op":', '"op') } : n;

  afterEach(() => vi.useRealTimers());

  it.each([
    ['visitContext i metadane', undefined, true, true],
    ['tylko metadane (starsza wersja aplikacji zgubiła visitContext)', bezWizytyWNotatce, true, true],
    ['uszkodzony JSON', uszkodzona, true, false],
    ['strona bez modułu dziennika', undefined, false, false],
  ])('szczegóły wizyty: %s', async (_nazwa, zmien, modul, jest) => {
    await zaloguj();
    pierwsza = await wizyta('2026-11-10');
    await dziennik({ rodzaj: 'dodaj', dane: dane() }, pierwsza);
    expect((await szczegoly(zmien, modul))(pierwsza)).toEqual(jest ? [LECZENIE] : []);
  });

  it('osobna grupa po notatkach lekarza; druga wizyta pokazuje poprawkę, a potem usunięcie, pierwsza bez zmian', async () => {
    await zaloguj();
    pierwsza = await wizyta('2026-11-10'); druga = await wizyta('2026-11-17');
    const id = await dziennik({ rodzaj: 'dodaj', dane: dane() }, pierwsza);
    await notatkaLekarza(pierwsza, 'Fikcyjna obserwacja');
    await dziennik({ rodzaj: 'dodaj', dane: dane({ dateISO: '2026-11-12', weightSource: 'pacjent', heightSource: 'pacjent' }) }, null);
    const pierwszaGrupy = [['Notatki', ['Fikcyjna notatka lekarza', 'Fikcyjna obserwacja', 'Data zdarzenia · 10.11.2026']], LECZENIE];
    let grupy = await szczegoly();
    expect(grupy(pierwsza)).toEqual(pierwszaGrupy);
    expect(grupy(druga)).toEqual([]);
    await dziennik({ rodzaj: 'popraw', id, dane: dane({ weight: 74.1 }) }, druga);
    grupy = await szczegoly();
    expect(grupy(druga)).toEqual([['Leczenie otyłości', ['Poprawka: Kontynuacja z 10.11.2026', '74,1 kg · 163 cm (gabinet)\nFikcyjny komentarz']]]);
    await dziennik({ rodzaj: 'usun', id }, druga);
    grupy = await szczegoly();
    expect(grupy(druga)).toEqual([['Leczenie otyłości', ['Usunięto: Kontynuacja z 10.11.2026']]]);
    expect(grupy(pierwsza)).toEqual(pierwszaGrupy);
  });

  it('kartka historii pokazuje notatkę lekarza, a przy samym wpisie leczenia nie ma opisu', async () => {
    await zaloguj();
    pierwsza = await wizyta('2026-11-10'); druga = await wizyta('2026-11-17');
    await notatkaLekarza(pierwsza, 'Fikcyjna obserwacja');
    await dziennik({ rodzaj: 'dodaj', dane: dane() }, pierwsza); // nowszy niż notatka, więc sejf oddaje go przed nią
    await dziennik({ rodzaj: 'dodaj', dane: dane({ dateISO: '2026-11-17' }) }, druga);
    const doc = atrapaDokumentu(), kartki = vi.fn(() => ({ destroy() {}, select() {} }));
    doc.removeEventListener = () => {};
    const win = { document: doc, VildaVault: { ...U.vault, listCarePlans: async () => [] }, setInterval, clearInterval, addEventListener() {}, removeEventListener() {},
      VildaHomeVisitScene: { mount: kartki } };
    loadBrowserScript('vilda_home_visit_projection.js', win);
    loadBrowserScript('vilda_home_visit_history.js', win);
    const host = doc.body.appendChild(doc.createElement('section'));
    host.replaceChildren = () => { host.textContent = ''; };
    host.append = (...x) => x.forEach(n => host.appendChild(n));
    const widok = win.VildaHomeVisitHistory.mount(host, { patientId: pid, patientName: 'Zofia', isCurrent: () => true, onBack: vi.fn() });
    await vi.waitFor(() => expect(kartki).toHaveBeenCalledOnce());
    const { rows } = kartki.mock.calls[0][1];
    expect(rows.map(row => [row.visitId, row.description])).toEqual([[druga.visitId, ''], [pierwsza.visitId, 'Fikcyjna obserwacja']]);
    widok.destroy();
  });
});

describe('Potwierdzenie przeniesienia wizyty do Kosza', () => {
  function okno() {
    const doc = atrapaDokumentu();
    const klasa = nazwa => { const x = doc.createElement('div'); x.className = nazwa; x.replaceChildren = () => { x.textContent = ''; }; x.append = (...n) => n.forEach(y => x.appendChild(y)); return x; };
    const win = { document: doc, VildaVault: {}, setInterval, clearInterval, addEventListener() {}, removeEventListener() {},
      sessionStorage: { getItem: () => 'fictional' }, VildaSaveStatusIndicator: { getCurrentDecision: () => ({ state: 'dirty' }) },
      VildaHomeWorkspace: { fitDialog() {}, createDialog({ onApply }) {
        const dialog = klasa('okno');
        dialog.showModal = () => { dialog.open = true; };
        dialog.close = () => { dialog.open = false; };
        ['vhome-dialog-body', 'vhome-dialog-cancel', 'vhome-dialog-close', 'vhome-dialog-apply'].forEach(n => dialog.appendChild(klasa(n)));
        dialog.potwierdz = onApply;
        return doc.body.appendChild(dialog);
      } } };
    loadBrowserScript('vilda_cykle_leczenia.js', win);
    loadBrowserScript('vilda_home_visit_history.js', win);
    return { doc, win };
  }
  const ZOSTANA = 'Zmiany w leczeniu otyłości zostaną:';
  const DOTAD = 'Niezapisane zmiany w tej wizycie zostaną odrzucone.';
  it.each([
    ['bez informacji o wpisach (dotychczasowe wywołanie)', undefined, DOTAD],
    ['bez wpisów', { wpisy: [] }, DOTAD],
    ['jedna Kontynuacja', { wpisy: [['continue', '2026-11-24']] }, `${ZOSTANA} Kontynuacja z 24.11.2026. Jeśli jest błędna, najpierw ją usuń albo popraw.`],
    ['jedno poprawione Włączenie', { wpisy: [['start', '2026-03-03', 'poprawiono']] }, `${ZOSTANA} Włączenie z 03.03.2026 (poprawione). Jeśli jest błędne, najpierw je usuń albo popraw.`],
    ['zmiana leku: jedna wspólna data', { wpisy: [['end', '2026-12-10'], ['start', '2026-12-10']] }, `${ZOSTANA} Zakończenie i Włączenie z 10.12.2026. Jeśli są błędne, najpierw je usuń albo popraw.`],
    ['trzy różne dni', { wpisy: [['continue', '2026-09-17'], ['continue', '2026-10-20', 'poprawiono'], ['end', '2026-11-24']] },
      `${ZOSTANA} Kontynuacja z 17.09.2026, Kontynuacja z 20.10.2026 (poprawiona) i Zakończenie z 24.11.2026. Jeśli są błędne, najpierw je usuń albo popraw.`],
    ['grupa z „i” w środku: „oraz”', { wpisy: [['continue', '2026-12-05'], ['end', '2026-12-10'], ['start', '2026-12-10']] },
      `${ZOSTANA} Kontynuacja z 05.12.2026 oraz Zakończenie i Włączenie z 10.12.2026. Jeśli są błędne, najpierw je usuń albo popraw.`],
    ['ta sama data, każdy z dopiskiem; są same usunięcia: bez drugiego zdania', { wpisy: [['end', '2026-12-10', 'usunieto'], ['start', '2026-12-10', 'uniewazniono']] },
      `${ZOSTANA} Zakończenie z 10.12.2026 (usunięte) i Włączenie z 10.12.2026 (unieważnione).`],
    ['usunięta i przywrócona Kontynuacja', { wpisy: [['continue', '2026-09-17', 'usunieto'], ['continue', '2026-10-20', 'przywrocono']] },
      `${ZOSTANA} Kontynuacja z 17.09.2026 (usunięta) i Kontynuacja z 20.10.2026 (przywrócona). Jeśli są błędne, najpierw je usuń albo popraw.`],
    ['dawny wpis bez daty', { wpisy: [['continue', '', 'uniewazniono']] }, `${ZOSTANA} Kontynuacja bez daty (unieważniona).`],
    ['wpisów nie da się odczytać', { wpisy: null }, 'Nie udało się sprawdzić, czy w tej wizycie dodano wpis leczenia otyłości. Jeśli tak, wpis zostanie i nadal będzie się liczył.'],
  ])('ostatni akapit: %s', async (_nazwa, dodatek, ostatni) => {
    const { doc, win } = okno();
    dodatek = dodatek?.wpisy ? { wpisy: dodatek.wpisy.map(([typ, dateISO, zmiana = 'dodano']) => ({ entryId: 'fikcyjny', typ, dateISO, zmiana })) } : dodatek;
    const args = [{ patientName: 'Fikcyjna Zofia', date: '2026-11-24', dateCertain: true }, () => true, { isConnected: false }];
    const decyzja = win.VildaHomeVisitHistory.confirmRemoval(...args, ...(dodatek ? [dodatek] : []));
    const akapity = doc.body.querySelector('.vhome-dialog-body').querySelectorAll('p').map(p => p.textContent);
    expect(akapity.at(-1)).toBe(ostatni);
    // Żółte tło i pogrubiony początek ma tylko zdanie o zmianach, a nie o nieudanym sprawdzeniu.
    expect(doc.body.querySelectorAll('.vht-leczenie strong').map(x => x.textContent)).toEqual(ostatni.startsWith(ZOSTANA) ? [ZOSTANA] : []);
    expect(akapity.indexOf(DOTAD)).toBe(akapity.length - (ostatni === DOTAD ? 1 : 2));
    doc.body.querySelector('.okno').potwierdz();
    expect(await decyzja).toBe(true);
  });
});
