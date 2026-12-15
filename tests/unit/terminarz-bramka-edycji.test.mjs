process.env.TZ = 'Europe/Warsaw';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { atrapaDokumentu } from '../support/atrapa-dom-lekka.mjs';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

// P-NOTATKI rata 3c (audyt „Dodaj notatkę do wizyty", pozycja G33).
//
// Terminarz ma DWA wejścia do pełnego edytora notatki i żadne nie miało strażnika.
//
// 1. Routing „✎ Edytuj" — funkcja Bn rozstrzyga, czy wpis dostaje szybki modal „Edytuj termin"
//    (#tzNewTermOverlay), czy pełny arkusz VildaAuthUI.showPatientNoteEditor. Bn === true to
//    szybki modal; Bn === false — czyli wpis MA kotwicę wieku albo datę zdarzenia — to pełny
//    edytor, bo szybki modal nie ma tych pól i po cichu by je zgubił. Audyt odczytał tę bramkę
//    ODWROTNIE. Pułapka: linkedAgeMonths === 0 (noworodek, G9 z raty 2) też jest kotwicą,
//    bo `0 != null` jest prawdą — i to jest przypadek, którego nikt nie sprawdzał.
//    Bn nie było w hooku __internals, więc nie dało się jej w ogóle przetestować.
//
// 2. Przycisk „Pełny edytor →" przekazywał ładunek bez `dueTime` i `durationMin`: godzina
//    i długość wizyty wpisane w szybkim modalu ginęły bez słowa.
//
// Ten plik ładuje PRAWDZIWY vilda_terminarz.js do fałszywego okna bez DOM (wzorzec
// z terminarz-daty.test.mjs) dla punktu 1, a punkt 2 pilnuje na źródle — handler
// przycisku siedzi w domknięciu modalu, którego bez DOM nie da się otworzyć.

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const TERMINARZ = fs.readFileSync(path.join(repositoryRoot, 'vilda_terminarz.js'), 'utf8');

function loadTerminarz() {
  const win = {
    document: {
      readyState: 'complete',
      getElementById() { return null; },
      addEventListener() {},
    },
  };
  win.window = win;
  loadBrowserScript('vilda_terminarz.js', win);
  if (!win.VildaTerminarz || !win.VildaTerminarz.__internals) {
    throw new Error('vilda_terminarz.js nie wystawił window.VildaTerminarz.__internals');
  }
  return win;
}

const I = loadTerminarz().VildaTerminarz.__internals;

describe('G33 — bramka Bn rozstrzyga, który edytor otwiera „Edytuj"', () => {
  it('jest wystawiona w hooku testowym (przed ratą 3c w ogóle nie dało się jej sprawdzić)', () => {
    expect(typeof I.Bn).toBe('function');
  });

  // true = szybki modal „Edytuj termin"; false = pełny arkusz notatki.
  const przypadki = [
    ['brak wpisu', null, false],
    ['pusty obiekt bez id', {}, false],
    ['zwykły termin pacjenta', { id: 'x' }, true],
    ['zajęcie (nie jest notatką pacjenta)', { id: 'x', isActivity: true }, false],
    ['wpis bez kotwicy wieku', { id: 'x', linkedAgeMonths: null }, true],
    ['NOWORODEK: kotwica 0 mies. (G9) to też kotwica', { id: 'x', linkedAgeMonths: 0 }, false],
    ['kotwica 108 mies.', { id: 'x', linkedAgeMonths: 108 }, false],
    ['data zdarzenia', { id: 'x', clinicalDateISO: '2026-01-15' }, false],
    ['pusta data zdarzenia nie jest datą', { id: 'x', clinicalDateISO: '' }, true],
    ['wpis bez id (jeszcze niezapisany)', { linkedAgeMonths: null }, false],
  ];

  for (const [nazwa, wpis, oczekiwane] of przypadki) {
    it(`${nazwa} → ${oczekiwane ? 'szybki modal' : 'pełny edytor'}`, () => {
      expect(I.Bn(wpis)).toBe(oczekiwane);
    });
  }
});

describe('G33 — „Pełny edytor →" nie gubi godziny i długości wizyty', () => {
  // Handler siedzi w domknięciu modalu; bez DOM nie da się go wywołać, więc pilnujemy źródła.
  const handler = () => {
    const i = TERMINARZ.indexOf('var F=o?Object.assign({},o):{},O=Object.assign(F,{title:');
    expect(i, 'ładunek dla showPatientNoteEditor').toBeGreaterThan(0);
    return TERMINARZ.slice(i, i + 1400);
  };

  it('ładunek niesie dueTime i durationMin', () => {
    const h = handler();
    expect(h).toContain('O.dueTime=it.value');
    expect(h).toContain('O.durationMin=J>=5&&J<=240?J:30');
  });

  it('używa tej samej bramki kategorii i tego samego formatu godziny, co „Zapisz termin"', () => {
    const h = handler();
    expect(h).toContain('$a(h)&&it&&/^([01]\\d|2[0-3]):[0-5]\\d$/.test(it.value||"")');
    // Ten sam wzorzec w ścieżce zapisu terminu — jedno źródło reguł, nie dwie kopie.
    expect(TERMINARZ).toContain('$a(h)&&it&&/^([01]\\d|2[0-3]):[0-5]\\d$/.test(it.value||"")){M.dueTime=it.value');
  });

  it('wymaga daty przypomnienia — inaczej nie wysyła pary, którą walidacja G24 i tak by zatrzymała', () => {
    expect(handler()).toContain('if(O.dueDateISO&&$a(h)');
  });

  it('gałąź else zeruje OBA pola, także przeniesione z edytowanego wpisu', () => {
    expect(handler()).toContain('else O.dueTime=null,O.durationMin=null;');
  });

  it('nie zapisuje preferencji długości — ta ścieżka jeszcze niczego nie zapisała', () => {
    const h = handler();
    expect(h).not.toContain('Sn(');
    // Kontrola pozytywna: „Zapisz termin" preferencję zapisuje i to zostaje bez zmian.
    expect(TERMINARZ).toContain('M.durationMin=Se,Sn(Se)');
  });
});

describe('G33 — sprostowanie audytu: stopka z „Pełny edytor →" w trybach bez pacjenta', () => {
  it('jest ukrywana dla Zajęcia i Nieobecności, więc komunikat o osobie spoza bazy zostaje prawdziwy', () => {
    // Audyt twierdził, że przycisk odmawia „nie tym powodem" w trybach bez pacjenta.
    // Zmierzone: ua() chowa całą stopkę .tz-modal__footnote, więc przycisku tam nie ma.
    expect(TERMINARZ).toContain('we&&(we.style.display=F?"none":"")');
    expect(TERMINARZ).toContain('.tz-modal__footnote');
    expect(TERMINARZ).toContain('s=r?"absence":n?"activity":"patient"');
  });
});

describe('pełny edytor Terminarza zachowuje odbiorcę szkicu', () => {
  const pid = 'fikcyjny-A';
  const person = { patientId: pid, name: 'Fikcyjny Aleksander', dobISO: '2013-01-02' };
  const lookup = () => {
    let finish;
    const promise = new Promise(resolve => { finish = resolve; });
    return { promise, finish };
  };
  async function settle() {
    for (let i = 0; i < 10; ++i) await Promise.resolve();
  }
  function editor(personSelected = true) {
    const doc = atrapaDokumentu();
    const create = doc.createElement;
    // Lekka atrapa DOM nie parsuje innerHTML. Te trzy węzły stanowią
    // stałą część pytania o wznowienie formularza.
    doc.createElement = tag => {
      const node = create(tag);
      Object.defineProperty(node, 'innerHTML', { set(html) {
        if (!html.includes('data-tz-resume')) return;
        node.appendChild(create('div')).className = 'tz-card-sec';
        for (const action of ['discard', 'resume']) node.appendChild(create('button')).setAttribute('data-tz-' + action, '');
      } });
      return node;
    };
    const state = { person: pid, generation: 1, account: 'fikcyjne-konto' };
    const pending = lookup();
    const vault = {
      getCurrentUser: () => ({ userId: state.account }),
      isUnlocked: () => true,
      shortHashOfPatientId: () => 'fikc123',
      listPatients: () => pending.promise,
      listExternalPatients: async () => [],
    };
    const win = { document: doc, VildaVault: vault, frameElement: { hidden: false },
      sessionStorage: { getItem: () => state.person }, VildaShell: { getPatientContextToken: () => state.generation } };
    loadBrowserScript('vilda_terminarz.js', win);
    const overlay = doc.body.appendChild(create('div'));
    const sheet = overlay.appendChild(create('div'));
    const title = sheet.appendChild(create('h3'));
    title.textContent = 'Nowa notatka';
    const text = sheet.appendChild(create('textarea'));
    text.value = 'Treść fikcyjnej notatki';
    const note = { patientId: pid };
    const opening = win.VildaTerminarz.__internals.TzNoteOpening();
    const guard = opening.bindCalendarDraft(overlay, sheet, title, {
      patientId: pid, note, calendarRecipient: personSelected ? person : null,
    }, () => overlay.remove());
    const changed = () => doc.dispatchEvent({ type: 'vilda:patient-context-changed' });
    return { guard, overlay, sheet, state, win, text, opening, title, vault, note, pending, changed,
      writable: () => guard.canSave(pid, vault) };
  }

  it('wymaga decyzji po zmianie osoby i dopiero potem pozwala zapisać ten sam szkic u A', () => {
    const f = editor();
    expect(f.title.textContent).toContain(person.name);
    expect(f.writable()).toBe(true);
    f.state.person = 'fikcyjny-B';
    f.changed();
    expect(f.sheet.inert).toBe(true);
    expect(f.overlay.querySelector('.tz-card-sec').textContent).toContain('02.01.2013 · ID fikc123');
    expect(f.writable()).toBe(false);
    f.overlay.querySelector('[data-tz-resume]').click();
    expect(f.sheet.inert).toBe(false);
    expect(f.text.value).toBe('Treść fikcyjnej notatki');
    expect(f.guard.canSave('fikcyjny-B', f.vault)).toBe(false);
    expect(f.writable()).toBe(true);
    f.state.generation++;
    expect(f.writable()).toBe(false);
    f.overlay.querySelector('[data-tz-discard]').click();
    expect(f.overlay.isConnected).toBe(false);
    expect(f.writable()).toBe(false);
  });

  it('rozpoznaje zmianę A → B → A również bez powiadomienia i w trakcie odczytu notatki', () => {
    const f = editor();
    expect(f.opening.isCurrent()).toBe(true);
    f.state.generation += 2;
    expect(f.opening.isCurrent()).toBe(false);
    expect(f.writable()).toBe(false);
    f.win.frameElement.hidden = true;
    f.overlay.querySelector('[data-tz-resume]').click();
    expect(f.writable()).toBe(false);
    expect(f.opening.renewCalendar().isCurrent()).toBe(false);
    f.win.frameElement.hidden = false;
    f.overlay.querySelector('[data-tz-resume]').click();
    expect(f.writable()).toBe(true);
    f.state.account = 'inne-fikcyjne-konto';
    expect(f.writable()).toBe(false);
  });

  it('nie pozwala odrzucić formularza podczas trwającego zapisu', () => {
    const f = editor();
    f.guard.setSaving(true);
    f.state.generation++;
    f.changed();
    f.overlay.querySelector('[data-tz-discard]').click();
    expect(f.overlay.isConnected).toBe(true);
    f.guard.setSaving(false);
    f.overlay.querySelector('[data-tz-discard]').click();
    expect(f.overlay.isConnected).toBe(false);
  });

  it('przy odczycie nagłówka czeka na dokładny identyfikator i ponownie kontroluje odbiorcę', async () => {
    const f = editor(false);
    expect(f.writable()).toBe(false);
    f.pending.finish([{ patientId: 'fikcyjny-B', header: { name: person.name, dobISO: '2019-01-01' } },
      { patientId: pid, header: person }]);
    await settle();
    expect(f.title.textContent).toContain('02.01.2013');
    expect(f.writable()).toBe(true);
    expect(f.guard.canSave(pid, { ...f.vault })).toBe(false);
    f.note.patientId = 'fikcyjny-B';
    expect(f.writable()).toBe(false);
  });

  it('spóźniona odpowiedź z poprzedniego konta nie potwierdza szkicu', async () => {
    const f = editor(false);
    f.state.account = 'inne-fikcyjne-konto';
    f.pending.finish([{ patientId: pid, header: person }]);
    await settle();
    expect(f.title.textContent).not.toContain(person.name);
    expect(f.writable()).toBe(false);
  });

  it.each(['błąd nagłówka', 'brak ID', 'powtórzone ID', 'brak rejestru zewnętrznego'])(
    'nie pokazuje osób do wyboru z niepełnej listy (%s)', async failure => {
      const loaded = vi.fn(), failed = vi.fn();
      const valid = { patientId: pid, header: person };
      const vault = {
        listPatients: vi.fn(async () => [valid]),
        listExternalPatients: vi.fn(async () => []),
      };
      if (failure === 'błąd nagłówka') vault.listPatients.mockResolvedValue([valid,
        { patientId: 'fikcyjny-B', header: { name: '(błąd odczytu)' } }]);
      if (failure === 'brak ID') vault.listExternalPatients.mockResolvedValue([{ header: person }]);
      if (failure === 'powtórzone ID') vault.listExternalPatients.mockResolvedValue([valid]);
      if (failure === 'brak rejestru zewnętrznego') delete vault.listExternalPatients;
      const check = I.TzRecipientDirectory(vault, { belongs: () => true }, loaded, failed);
      await settle();
      expect(vault.listPatients).toHaveBeenCalledWith(expect.objectContaining({ strict: true }));
      if (vault.listExternalPatients)
        expect(vault.listExternalPatients).toHaveBeenCalledWith(expect.objectContaining({ strict: true }));
      expect(loaded).not.toHaveBeenCalled();
      expect(failed).toHaveBeenCalledOnce();
      expect(check('Fikcyjna Osoba')).toMatch(/Ponawiam/);
    });

  it('po anulowaniu odczytu nie publikuje spóźnionej listy w porzuconym formularzu', async () => {
    const pending = lookup(), loaded = vi.fn(), failed = vi.fn();
    let active = true;
    const vault = { listPatients: vi.fn(() => pending.promise), listExternalPatients: async () => [] };
    I.TzRecipientDirectory(vault, { belongs: () => active }, loaded, failed);
    await Promise.resolve();
    const { isCurrent } = vault.listPatients.mock.calls[0][0];
    expect(isCurrent()).toBe(true);
    active = false;
    expect(isCurrent()).toBe(false);
    pending.finish([{ patientId: pid, header: person }]);
    await settle();
    expect(loaded).not.toHaveBeenCalled();
    expect(failed).not.toHaveBeenCalled();
  });

  it.each(['anulowanie', 'błąd odczytu', 'osoba już dodana', 'nowa osoba'])(
    'przed utworzeniem osoby sprawdza aktualny rejestr zewnętrzny (%s)', async mode => {
      const { win, vault, pending } = editor();
      const overlay = win.document.body.appendChild(win.document.createElement('div'));
      const draft = win.VildaTerminarz.__internals.TzCalendarDraft(overlay, () => '', () => overlay.remove());
      const button = win.document.createElement('button');
      const created = vi.fn(), matches = vi.fn();
      win.alert = vi.fn();
      vault.findSameNamePatients = async () => [];
      vault.saveExternalPatient = vi.fn(async () => ({ patientId: pid }));
      vault.listExternalPatients = async () => {
        if (mode === 'błąd odczytu') throw Error('Fikcyjna awaria');
        return mode === 'osoba już dodana' ? [{ patientId: pid, header: person }] : [];
      };
      const result = draft.addExternal(person.name, button, created, matches);
      await settle();
      if (mode === 'anulowanie') draft.cancelLookup();
      pending.finish([]);
      await result;
      expect(vault.saveExternalPatient).toHaveBeenCalledTimes(mode === 'nowa osoba' ? 1 : 0);
      expect(created).toHaveBeenCalledTimes(mode === 'nowa osoba' ? 1 : 0);
      expect(matches).toHaveBeenCalledTimes(mode === 'osoba już dodana' ? 1 : 0);
      if (mode === 'osoba już dodana') expect(matches.mock.calls[0][0][0].patientId).toBe(pid);
      expect(draft.waiting()).toBe(false);
    });

  it.each(['listPatients', 'listExternalPatients'])('błąd %s wymaga udanego ponownego odczytu przed zapisem osoby spoza bazy', async method => {
    const pending = lookup(), failure = vi.fn(), load = vi.fn();
    const vault = { listPatients: async () => [], listExternalPatients: async () => [] };
    vault[method] = vi.fn().mockRejectedValueOnce(Error('Fikcyjny błąd')).mockReturnValueOnce(pending.promise);
    const check = I.TzRecipientDirectory(vault, { belongs: () => true }, load, failure);
    expect(check(person.name)).toMatch(/wczytywanie/);
    await settle();
    expect(failure).toHaveBeenCalledOnce();
    expect(check(person.name)).toMatch(/Ponawiam/);
    expect(check(person.name)).toMatch(/wczytywanie/);
    await settle();
    expect(vault[method]).toHaveBeenCalledTimes(2);
    pending.finish([{ patientId: pid, header: person }]);
    await settle();
    expect(load).toHaveBeenCalledOnce();
    expect(check('Fikcyjny   Aleksander')).toMatch(/Wybierz/);
    expect(check('Fikcyjny Zewnętrzny')).toBe('');
  });
});
