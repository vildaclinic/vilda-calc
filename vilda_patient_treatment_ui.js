/* Patient treatment documentation. Native note actors own persistence and
 * revisions; the caller owns patient-card authority and legacy monitor nodes.
 * This module presents recorded facts. It does not infer diagnoses or doses. */
(function (w) {
  'use strict';
  if (!w || w.VildaPatientTreatment) return;
  var d = w.document, instances = new Set(), watchedVaults = new WeakSet();
  var editorDialog = null, activeEditor = null, observer = null;
  var zemelAfterSave = 'Po zapisie nowe wizyty będą korzystać z siatek Zemel 2015.';
  var methodNames = { pharmacological: 'Farmakoterapia', nonpharmacological: 'Postępowanie niefarmakologiczne', other: 'Inne' };
  var lifetimeEvents = ['vilda:user-state-cleared', 'vilda:patient-loaded', 'vilda:auth-loaded',
    'vilda:session-changed', 'vilda:data-applied', 'vilda:main-session-restored'];
  // P-GH-DO-KARTY, etap 1 (D1 = okno z opisami, decyzja właściciela 2026-12-01). „Dodaj leczenie” pyta rejestr
  // modułów leczenia. Wpis: id, nazwa, opis (zależny od pacjenta), warunek „pacjent ma to leczenie” i otwarcie.
  // GH jest dostępny tylko wtedy, gdy gospodarz Karty podał punkty wizyty i dzisiejszy panel (options.ghTherapy);
  // bez tego „Dodaj leczenie” otwiera od razu formularz, jak przed etapem 1. Moduł niczego tu nie liczy ani nie zapisuje.
  var GH_MODULE = 'gh-igf', GH_SELECTED = 'module:gh-igf', GH_NAME = 'Leczenie hormonem wzrostu / IGF-1';
  // F2: klasa <html> z natychmiastowym przewijaniem na czas przerysowania sekcji GH (vilda_patient_treatment_ui.css, keepGhPlace;
  // tej samej klasy używa podmiana Karty w vilda_auth_ui.js).
  var GH_INSTANT_SCROLL = 'vpt-instant-scroll';
  var chooser = null, chooserSerial = 0;
  // P-GH-DO-KARTY etap 4a, rata 2 (P-GH-PUNKTY-KARTA): blok „Punkty leczenia” ładowany przy pierwszym pokazaniu sekcji GH
  // (zasada 7 planu). Moduł z innej wersji (dokument sprzed aktualizacji) nie jest używany — prośba o odświeżenie.
  // Rata 3 (RW-22): moduł w wersji 2 (punkt wsteczny, edycja, usuwanie) — wersja modułu i GH_POINTS_VERSION zmieniają się
  // razem (test krzyżowy w tests/unit/gh-punkty-karta-model.test.mjs); ?v= ustawia skrypt wersji.
  var GH_POINTS_SRC = 'vilda_gh_punkty_karta.js?v=30', GH_POINTS_VERSION = 2, ghPointsLoading = null;
  // P-GH-DO-KARTY etap 3: blok „Dawka i wydanie leku” pod kaflami (model vilda_gh_wydanie.js, widok
  // vilda_gh_wydanie_karta.js) — ładowany po bloku punktów (program i preparat kursu: VildaGhPunktyKarta.model), tylko
  // w Karcie Gabinetu i tylko u pacjenta z punktami leczenia. Wersja modułu i GH_WYDANIE_VERSION zmieniają się razem.
  var GH_WYDANIE_SRC = 'vilda_gh_wydanie.js?v=1', GH_WYDANIE_UI_SRC = 'vilda_gh_wydanie_karta.js?v=5', GH_WYDANIE_VERSION = 1;
  var ghWydanieLoading = null;
  // Rozstrzygnięcia raty 2 czekające na odpowiedź właściciela (Q3, Q4) — jedna linia na decyzję.
  var GH_STALE_TILES_NOTE = true; // Q3: zdanie nad kaflami, gdy lista robocza nowej wizyty różni się od pokazanej wersji
  var GH_CANCEL_WHILE_EMPTY = true; // Q4: „Anuluj” w sekcji otwartej z okna wyboru, dopóki lista jest pusta
  // Sekcja otwarta z okna wyboru u pacjenta bez punktów — per pacjent, żeby przetrwała przebudowę Karty po „Nowa wizyta”.
  var ghOpened = new Map();
  // 5a (decyzje E5 8–9, makieta E5-7/E5-8): skok do „Punktów leczenia” — { patientId, until, pointId } (wiersz punktu
  // podświetlony: Start, Terminarz, Notatki) albo { patientId, until, measurement } („Dodaj punkt wsteczny” z pomiarem
  // wiersza Startu). Bierze go Karta w Gabinecie tego pacjenta i przekazuje blokowi punktów (VildaGhPunktyKarta).
  var ghJump = null, GH_JUMP_MS = 20000;
  // P-OTYLOSC-DO-KARTY, etap 2 (DO7; makieta przyjęta w całości 2026-12-23): „Leczenie otyłości” ma własną pozycję w oknie wyboru
  // i na liście leczeń oraz własną sekcję z jednym nagłówkiem. Moduł z polem `slot` to sekcja, w której stoi żywa karta
  // gospodarza (view.legacy) obok .vpt-content — render czyści .vpt-content, a karta z wykresem i zakładkami ma przetrwać.
  // slot(view) → stan pozycji albo null; sekcja niczego nie liczy ani nie zapisuje. Starszy vilda_cykle_leczenia.js (bez
  // leczenie()) — moduł niedostępny i dawny układ: karta otyłości pod treścią, zawsze widoczna.
  var OBESITY_MODULE = 'otylosc', OBESITY_NAME = 'Leczenie otyłości';
  // Pusta sekcja otwarta z okna wyboru — per pacjent, jak ghOpened: { patientId → id modułu }.
  var slotOpened = new Map();
  // Pacjenci, dla których otwarta pusta sekcja już raz poprosiła Kartę o ponowny odczyt (wpisy są, Karta ich nie pokazuje):
  // { patientId → { seen, focus } } — czy sekcja była wtedy na ekranie i czy miała fokus (Karta w oknie buduje się od nowa).
  var slotReloads = new Map();
  // Etap 4: ostatni znany tekst żółtej linii o listach pacjentów — { patientId → { gabinet, okno } }, żeby przebudowa Karty nie
  // ogłaszała go czytnikowi ekranu drugi raz. Karta w oknie może mieć inny tekst niż Karta pod nią.
  var listsSaid = new Map(), obesityMeasureTimer = 0, obesityTimer = 0, obesityChanged = new Set();
  var SLOT_WAIT_MS = 4000, OBESITY_READ_MS = 150, OBESITY_MEASURE_MS = 300, LISTS_SAY_MS = 300, SLOT_WHY = 'Rozpocznij wizytę, aby dodać Włączenie.';
  // „Wpisy leczenia otyłości (N) — Leczenie →” z Notatek: { card, until } — Karta, w której kliknięto; otyłość ma być wybrana,
  // zanim vilda_auth_ui.js przewinie do „Wpisów” i ustawi na nich fokus.
  var obesityJump = null, obesityReveal = null;
  var therapyModules = [
    { id: GH_MODULE, name: GH_NAME, icon: 'syringe',
      available: function (view) { return !!view.gh; },
      present: function (view) { return !!ghState(view); },
      describe: function (view) {
        var gh = ghState(view);
        return gh ? (gh.active ? 'Aktywne' : 'Zakończone') + ' · pokaż przebieg leczenia' : 'Program lekowy · Włączenie leczenia w rozpoczętej wizycie';
      },
      open: function (view) { openGhSection(view); } },
    { id: OBESITY_MODULE, name: OBESITY_NAME, icon: 'scale', slot: obesityState,
      available: function (view) { return !!obesityApi() && typeof view.options.cardPresentation === 'string'; },
      present: function (view) { return !!obesityState(view); },
      describe: function (view) {
        var state = obesityState(view);
        if (!state) return 'Lek i kontrole masy · Włączenie ' + (slotEvents() ? 'leczenia w rozpoczętej wizycie' : 'na razie w DocPro');
        return (state.course ? (state.closed ? 'Zakończone' : 'Aktywne') + (state.notes ? ' wg notatek' : '') + ' · ' : '') + 'pokaż przebieg leczenia';
      },
      open: function (view) { openSlot(view, OBESITY_MODULE); } },
    { id: 'other', name: 'Inne leczenie', icon: 'file',
      available: function () { return true; },
      present: function () { return false; },
      describe: function () { return 'Wpis ręczny: nazwa leczenia, metoda, preparat i dawka'; },
      open: function (view, opener) { episodeEditor(view, null, opener); } }
  ];

  function node(tag, cls, text) {
    var result = d.createElement(tag);
    if (cls) result.className = cls;
    if (text != null) result.textContent = String(text);
    return result;
  }
  function wipe(root) {
    if (!root) return;
    var descendants = Array.from(root.querySelectorAll('*'));
    root.querySelectorAll('input,select,textarea').forEach(function (field) {
      try { field.value = ''; if ('checked' in field) field.checked = false; } catch (_) { /* Readonly native controls may reject a reset. */ }
    });
    root.replaceChildren(); descendants.forEach(function (element) { element.textContent = ''; });
  }
  // F (decyzje właściciela 2026-12-10, makieta F1–F3): węzeł przenoszony w dokumencie zostaje z fokusem — Element.moveBefore
  // (fokus i stan elementu bez zmian); silnik bez niego albo węzeł spoza dokumentu — zwykłe wstawienie, a fokus wraca na ten
  // sam element.
  function moveNode(parent, child, before) {
    before = before || null;
    if (child === before || child.parentNode === parent && child.nextSibling === before) return;
    if (typeof parent.moveBefore === 'function' && parent.isConnected && child.isConnected) {
      try { parent.moveBefore(child, before); return; } catch (_) { /* Another tree: plain insertion below. */ }
    }
    var focused = d.activeElement, inside = !!(focused && focused !== d.body && child.contains(focused));
    parent.insertBefore(child, before);
    if (inside && focused.isConnected && d.activeElement !== focused) {
      try { focused.focus({ preventScroll: true }); } catch (_) { /* Focus stays where the engine left it. */ }
    }
  }
  // Dzieci rodzica w podanej kolejności: istniejące węzły przenosi moveNode (fokus w nich zostaje), nowe wstawia, pozostałe
  // usuwa i czyści; drop(węzeł) — przed wyczyszczeniem (np. odłączenie panelu gospodarza).
  function placeChildren(parent, list, drop) {
    var at = parent.firstChild;
    list.forEach(function (child) {
      if (child === at) { at = at.nextSibling; return; }
      moveNode(parent, child, at);
    });
    while (at) {
      var next = at.nextSibling;
      if (drop) drop(at);
      at.remove(); if (at.nodeType === 1) wipe(at);
      at = next;
    }
  }
  function dateLabel(value) {
    return /^\d{4}-\d{2}-\d{2}$/.test(value || '') ? value.slice(8, 10) + '.' + value.slice(5, 7) + '.' + value.slice(0, 4) : 'Brak daty';
  }
  function today() {
    var measured = null;
    try { measured = w.VildaDobAge && w.VildaDobAge.readMeasuredAtISO && w.VildaDobAge.readMeasuredAtISO(); }
    catch (_) { /* A fresh document can precede its measured-date owner. */ }
    if (/^\d{4}-\d{2}-\d{2}$/.test(measured || '')) return measured;
    var currentDate = new Date();
    return currentDate.getFullYear() + '-' + String(currentDate.getMonth() + 1).padStart(2, '0') + '-' + String(currentDate.getDate()).padStart(2, '0');
  }
  function loadedSequence() {
    var api = w.VildaDataImportExport;
    return api && typeof api.getApplyLoadedDataSequence === 'function' ? api.getApplyLoadedDataSequence() : null;
  }
  function actorCurrent(view) {
    try {
      if (!view || view.disposed || w.VildaVault !== view.vault || !view.vault.isUnlocked()) return false;
      var user = view.vault.getCurrentUser();
      if (!user || user.userId !== view.userId || loadedSequence() !== view.loadedSequence) return false;
      if (view.token != null) view.vault.assertSyncOperationSession(view.token);
      return !view.options.isCurrent || view.options.isCurrent() === true;
    } catch (_) { return false; }
  }
  function current(view) { return !!(actorCurrent(view) && view.root.isConnected && view.host.isConnected); }
  // Only the native card can hold its mounted view. Its promise also settles
  // on disposal, so all continuations must still check the original actor.
  function renewal(view) { return !view.disposed && view.options.waitForRenewal?.(); }
  function pauseForRenewal(view, ready) {
    if (view.disposed) return;
    if (view.reading) {
      view.readGeneration += 1;
      view.reading = false;
      view.pendingRefresh = true;
    }
    ready.then(function () {
      if (!current(view)) return;
      if (view.pendingRefresh) requestRefresh(view);
      else if (view.pendingRender && !ghEditing(view) && activeEditor?.owner !== view) render(view);
    });
  }
  function summary(view) {
    var ready = view && !view.disposed && view.phase === 'ready' && view.data;
    var active = ready ? view.data.episodes.filter(function (entry) { return entry.context.status === 'active'; }) : [];
    return { status: view && !view.disposed ? view.phase : 'error', activeCount: ready ? active.length : null,
      activeLabels: active.map(function (entry) { return entry.context.title; }) };
  }
  function emitSummary(view) { if (current(view) && typeof view.options.onSummary === 'function') view.options.onSummary(summary(view)); }
  function status(view, text, error) {
    if (!view.status) return;
    view.status.textContent = text || ''; view.status.hidden = !text;
    view.status.setAttribute('role', error ? 'alert' : 'status');
    view.status.classList.toggle('is-error', !!error);
  }
  // The visit was not saved and says why (P-BRAMA-WIEK-DZIEN), so this entry was not written either.
  function visitRefused(error) { return !!(error && error.forUser && !error.code && error.message); }
  function message(error) {
    if (visitRefused(error)) return error.message;
    var code = String(error && error.code || '');
    if (code === 'TREATMENT_VISIT_READONLY') return 'Wybierz „Edytuj wizytę” dla daty przypisanej do rozpoznania.';
    if (/CONFLICT|REVISION|CHANGED/.test(code)) return 'Zapis zmienił się w innym miejscu. Zachowaj wpisaną treść, anuluj formularz i otwórz aktualny zapis.';
    if (/STALE|SESSION|LOCK|OWNER/.test(code)) return 'Sesja lub pacjent uległy zmianie. Otwórz ponownie aktualną Kartę pacjenta.';
    if (/INVALID|VALIDATION/.test(code)) return error && error.forUser && error.message ? error.message : 'Sprawdź pola formularza i daty. Nie udało się zapisać wpisu.';
    return 'Nie udało się potwierdzić zapisu. Zachowaj wpisaną treść, anuluj formularz i sprawdź aktualną dokumentację przed kolejną próbą.';
  }
  function button(view, label, action, id, callback, primary) {
    var control = node('button', 'vpt-button' + (primary ? ' vpt-primary' : ' vpt-text'), label);
    control.type = 'button'; control.dataset.treatmentAction = action;
    if (id) control.dataset.treatmentId = id;
    control.addEventListener('click', function (event) { if (current(view) && view.phase === 'ready') callback(event.currentTarget); }, { signal: view.renderAbort.signal });
    return control;
  }
  function titledHeading(title, detail, action, state) {
    var header = heading(title, detail, action), copy = header.firstChild, h = copy.firstChild, row = node('div', 'vpt-title-row');
    copy.replaceChild(row, h); row.append(h, treatmentStatus(state)); return header;
  }
  function heading(title, detail, action) {
    var header = node('div', 'vpt-heading'), copy = node('div', 'vpt-heading-copy');
    copy.appendChild(node('h4', '', title)); if (detail) copy.appendChild(node('p', 'vpt-meta', detail));
    header.appendChild(copy); if (action) header.appendChild(action); return header;
  }
  function treatmentStatus(status) {
    var active = status === 'active', tag = node('span', 'vpt-badge', active ? 'Aktywne' : 'Zakończone');
    if (active) tag.dataset.active = '';
    return tag;
  }
  function blank(text) { return node('p', 'vpt-empty', text); }
  function diagnosisLabel(dto) { return (dto.context.code ? dto.context.code + ' — ' : '') + dto.context.name; }
  function growthReference() {
    var source = w.VildaDsSource;
    return w.__VILDA_HOME_GABINET_PREVIEW__ === true && source?.diagnosisCodeFromNotes ? source : null;
  }
  function growthDiagnosisCode(view, exceptId) {
    return growthReference()?.diagnosisCodeFromNotes(view.data.diagnoses.filter(function (entry) {
      return entry.id !== exceptId;
    }).map(function (entry) { return entry.baseNote; }), view.patientId) || null;
  }
  function renderGrowthReference(code) {
    var notice = node('div', 'vpt-growth-reference');
    var message = node('p', '', 'Nowe wizyty będą korzystać z siatek ');
    message.append(node('strong', '', 'Zemel 2015'), ' na podstawie rozpoznania ' + code + '.');
    notice.dataset.treatmentGrowthReference = '';
    notice.append(message, node('p', 'vpt-meta', 'Zapisane wizyty zachowają swoje siatki.'));
    return notice;
  }
  function indication(view, episode) {
    var ids = episode.context.diagnosisIds;
    if (!ids.length) return 'Rozpoznania nie uzupełniono';
    return ids.map(function (id) {
      var diagnosis = view.data.diagnoses.find(function (entry) { return entry.id === id; });
      return diagnosis ? diagnosisLabel(diagnosis) : 'Rozpoznanie niedostępne';
    }).join(' · ');
  }
  function line(label, value, fact) {
    var row = node('div', 'vpt-line');
    if (fact) row.dataset.fact = fact;
    row.append(node('span', 'vpt-meta', label), node('span', '', value)); return row;
  }
  function latestDate(entries) { return entries.reduce(function (latest, entry) { return entry.dateISO > latest ? entry.dateISO : latest; }, ''); }
  // Opis leczenia GH z punktów wizyty, którą pokazuje dzisiejszy panel (gospodarz podaje tę samą listę). Te same
  // reguły co nagłówek panelu w vilda_auth_ui.js (wl, Gw_biezacy, Gp_biezacy): punkty start | continue | end wg wieku;
  // przy kilku kursach (VildaTrajectoryAnalysis.ghKursy) — bieżący kurs; Increlex czy rhGH z ostatniego punktu z lekiem
  // (bez leku — z programu). Tylko nazwy i stan do wyświetlenia; bez dawek i obliczeń.
  function ghAgeMonths(point) { return Math.round((point && point.ageYears || 0) * 12 + (point && point.ageMonths || 0)); }
  function ghAgeLabel(point) {
    var months = ghAgeMonths(point);
    return months > 0 ? Math.floor(months / 12) + ' l. ' + months % 12 + ' mies.' : '';
  }
  function ghKind(point) {
    if (!point) return null;
    if (point.drug) return /^Increlex/.test(String(point.drug));
    if (point.program) return /^IGF/.test(String(point.program));
    return null;
  }
  function describeGh(points) {
    if (!Array.isArray(points)) return null;
    var valid = points.filter(function (point) { return point && (point.type === 'start' || point.type === 'continue' || point.type === 'end'); });
    if (!valid.length) return null;
    var course = valid.map(function (point, index) { return { point: point, index: index }; }).sort(function (a, b) {
      return ghAgeMonths(a.point) - ghAgeMonths(b.point) || a.index - b.index;
    }).map(function (entry) { return entry.point; });
    var start = course.find(function (point) { return point.type === 'start'; }) || null;
    var closed = course.some(function (point) { return point.type === 'end'; }), courses, total = valid.length;
    try { courses = typeof w.VildaTrajectoryAnalysis?.ghKursy === 'function' ? w.VildaTrajectoryAnalysis.ghKursy(valid) : null; }
    catch (_) { courses = null; }
    var multiple = Array.isArray(courses) && courses.length > 1 ? courses[courses.length - 1] : null;
    if (multiple) { course = multiple.punkty; start = multiple.wlaczenie || null; closed = multiple.b != null; }
    var increlex = false;
    for (var index = course.length - 1; index >= 0; index -= 1) { var kind = ghKind(course[index]); if (kind !== null) { increlex = kind; break; } }
    var last = course[course.length - 1] || null, program = last && last.program ? String(last.program) : '';
    if (!program) {
      for (var back = course.length - 1; back >= 0; back -= 1) {
        if (course[back].program && /^IGF/.test(String(course[back].program)) === increlex) { program = String(course[back].program); break; }
      }
    }
    return { name: increlex ? 'Leczenie IGF-1 (mekasermina)' : 'Leczenie hormonem wzrostu (rhGH)', active: !closed, program: program,
      count: multiple ? course.length : total, start: start, last: last, course: multiple ? { number: multiple.numer, of: courses.length } : null };
  }
  // Lista efektywna (rata 2): w otwartej wizycie tego pacjenta — lista robocza VildaGhPunkty (ta, którą zapisze wizyta),
  // inaczej punkty wersji pokazanej przez gospodarza Karty. Lista robocza musi zgadzać się z listą własnego dokumentu
  // (window.ghTherapyPoints) i — gdy wersja pokazana ma punkty — mieć z nią co najmniej jeden wspólny punkt (id); przy
  // niezgodności zostaje wersja pokazana, a blok punktów blokuje dodawanie.
  // Same rule as odciskPunktu in vilda_gh_punkty_karta.js: top-level keys sorted, nested fields not compared — on purpose
  // (owner decision 2026-12-11, docs/clinical/ALGORITHMS.md P-GH-ODCISK-PUNKTU). Change both together.
  function ghPointKey(point) {
    if (Object(point) !== point) return JSON.stringify(point === undefined ? null : point);
    return JSON.stringify(point, Object.keys(point).sort());
  }
  function sameGhList(a, b) {
    var left = Array.isArray(a) ? a : [], right = Array.isArray(b) ? b : [];
    if (left.length !== right.length) return false;
    for (var index = 0; index < left.length; index += 1) {
      var x = left[index], y = right[index];
      if ((Object(x) === x) !== (Object(y) === y)) return false;
      if (Object(x) === x && String(x.id) !== String(y.id)) return false;
      if (ghPointKey(x) !== ghPointKey(y)) return false;
    }
    return true;
  }
  // The shown version comes from this patient's record; a working list of the same patient keeps at least one of its points.
  // Rata 3 (KR-3): points the card itself deleted in this visit (own.usuniete, VildaGhPunktyKarta.wlasneZmiany) are skipped;
  // when every shown point was deleted by the card, the working list must be exactly the card's last write (own.lista).
  function sharesGhPoint(working, shown, own) {
    var ids = new Set(), all = 0, deleted = own && Array.isArray(own.usuniete) ? own.usuniete : [];
    (Array.isArray(shown) ? shown : []).forEach(function (point) {
      if (Object(point) !== point || point.id == null || point.id === '') return;
      all += 1;
      if (deleted.indexOf(String(point.id)) < 0) ids.add(String(point.id));
    });
    if (!ids.size) return !all || !!own && sameGhList(working, own.lista);
    return (Array.isArray(working) ? working : []).some(function (point) { return Object(point) === point && point.id != null && ids.has(String(point.id)); });
  }
  // The card's own changes of this open visit's working list (null: none, another patient, visit, mode or shown version).
  function ghOwnChanges(id, visit) {
    try {
      var api = w.VildaGhPunktyKarta;
      if (!api || typeof api.wlasneZmiany !== 'function' || !visit || (visit.mode !== 'new' && visit.mode !== 'edit')) return null;
      return api.wlasneZmiany(id, visit.visitId, visit.mode, visit.mode === 'edit' ? 'rev:' + visit.revision : 'src:' + visit.sourceSnapshotId) || null;
    } catch (_) { return null; }
  }
  // Rata 3, „Tylko odczyt”: the card corrected the newest visit shown here (VildaGhPunktyKarta.wlasneZmiany in mode 'browse',
  // the shown revision or the corrected one). The GH section stays even when the correction removed the last point.
  function ghOwnCorrection(id) {
    try {
      var api = w.VildaGhPunktyKarta, visit = w.VildaHomeEncounter && w.VildaHomeEncounter.state(id);
      if (!api || typeof api.wlasneZmiany !== 'function' || !visit || visit.mode !== 'browse' || !visit.visitId) return false;
      return !!api.wlasneZmiany(id, visit.visitId, 'browse', 'rev:' + visit.revision);
    } catch (_) { return false; }
  }
  function selectedPatient() {
    try { return w.sessionStorage.getItem('vildaCurrentPatientId'); } catch (_) { return null; }
  }
  function ghPoints(view) {
    var shown = view && view.gh ? view.gh.points : [], result = { lista: shown, zrodlo: 'pokazana', niespojna: false, mode: null };
    if (!view || !view.gh || view.disposed) return result;
    try {
      var api = w.VildaGhPunkty, encounter = w.VildaHomeEncounter, owner = w.VildaPanelPacjent, id = view.patientId;
      if (!api || api.wersja !== 5 || typeof api.wczytaj !== 'function' || !encounter || typeof encounter.state !== 'function') return result;
      if (!(view.options.captureVisitBinding?.(id) || null)) return result;
      var visit = encounter.state(id);
      if (visit.mode !== 'new' && visit.mode !== 'edit') return result;
      if (selectedPatient() !== id || w.__vildaPersistRestoring) return result;
      if (owner && (owner.nieaktualny?.() === true || typeof owner.wlasciciel === 'function' && owner.wlasciciel() !== id)) return result;
      var working = api.wczytaj();
      if (!sameGhList(working, Array.isArray(w.ghTherapyPoints) ? w.ghTherapyPoints : [])) return Object.assign(result, { niespojna: true });
      // No shared point with the shown version (e.g. every shown point was deleted in DocPro): a reason code of its own,
      // so the block can say that reopening the form does not help. Still truthy for every other reader.
      var own = ghOwnChanges(id, visit);
      if (!sharesGhPoint(working, shown, own)) return Object.assign(result, { niespojna: 'bez-wspolnego' });
      return { lista: Object.freeze(working.slice()), zrodlo: 'wizyta', niespojna: false, mode: visit.mode, own: !!own };
    } catch (_) { return result; }
  }
  function ghState(view, points) { return view && view.gh ? describeGh((points || ghPoints(view)).lista) : null; }
  // „IGF-1” stays on one line, as in the accepted mockup; the text is unchanged.
  function nameInto(target, text) {
    var at = text.indexOf('IGF-1');
    if (at < 0) { target.textContent = text; return target; }
    target.replaceChildren(text.slice(0, at), node('span', 'vpt-nowrap', 'IGF-1'), text.slice(at + 5));
    return target;
  }
  // options.ghTherapy: { points, panel, date } from the card host — the shown visit's ghTherapyPoints, today's GH panel
  // node and the shown visit's date. The points stay a frozen copy; the effective list is computed on every render.
  function ghOption(value) {
    if (!value || typeof value !== 'object' || !Array.isArray(value.points)) return null;
    var panel = value.panel && value.panel.nodeType === 1 ? value.panel : null;
    return { points: Object.freeze(value.points.slice()), panel: panel, slot: null, pointsSlot: null, pointsView: null,
      wydanieSlot: null, wydanieView: null, tabbed: false, built: null, current: null, markTimer: 0, park: null, kept: null, retired: null,
      ageMonths: typeof value.visitAgeMonths === 'number' && isFinite(value.visitAgeMonths) && value.visitAgeMonths > 0 ? Math.round(value.visitAgeMonths) : null,
      date: /^\d{4}-\d{2}-\d{2}$/.test(value.date || '') ? value.date : '',
      // Etap 5a (decyzja E5 6): ostatnie obliczenie dawki zapisane w wizycie — „Wydanie leku” Karty w oknie.
      lastCalculation: ghLastCalculation(value.lastCalculation) };
  }
  function ghLastCalculation(value) {
    if (!value || typeof value !== 'object' || !value.calculation || typeof value.calculation !== 'object' || value.calculation.version !== 1) return null;
    return Object.freeze({ calculation: value.calculation, date: /^\d{4}-\d{2}-\d{2}$/.test(value.date || '') ? value.date : '' });
  }
  function pointsLabel(count) {
    var tens = count % 100, units = count % 10;
    return count + (count === 1 ? ' punkt' : units >= 2 && units <= 4 && (tens < 12 || tens > 14) ? ' punkty' : ' punktów') + ' leczenia';
  }
  function ghProgramLabel(gh) { return gh.program ? 'Program lekowy ' + gh.program : 'Program lekowy'; }
  function ghMeta(gh) {
    return [ghProgramLabel(gh), pointsLabel(gh.count) + (gh.course ? ' w kursie' : ''), gh.course ? 'kurs ' + gh.course.number + ' z ' + gh.course.of : '']
      .filter(Boolean).join(' · ');
  }
  function ghMetaCompact(gh) {
    var start = gh.start ? ghAgeLabel(gh.start) : '';
    return [ghProgramLabel(gh), start ? 'od ' + start : '', pointsLabel(gh.count) + (gh.course ? ' w kursie' : ''), gh.course ? 'kurs ' + gh.course.number + ' z ' + gh.course.of : '']
      .filter(Boolean).join(' · ');
  }
  var icons = {
    scale: ['M12 3v2', 'M5 7h14l2 12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2L5 7', 'M8.5 12a4.5 4.5 0 0 1 7 0', 'm12 14 1.6-2.6'],
    syringe: ['m18 2 4 4', 'm17 7 3-3', 'M19 9 8.7 19.3c-1 1-2.5 1-3.4 0l-.6-.6c-1-1-1-2.5 0-3.4L15 5', 'm9 11 4 4', 'm5 19-3 3', 'm14 4 6 6'],
    file: ['M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z', 'M14 2v4a2 2 0 0 0 2 2h4', 'M16 13H8', 'M16 17H8'],
    chevron: ['m9 18 6-6-6-6'], more: ['M5 12h.01', 'M12 12h.01', 'M19 12h.01'], close: ['M18 6 6 18', 'm6 6 12 12'], external: ['M7 7h10v10', 'M7 17 17 7']
  };
  function icon(name, size) {
    var ns = 'http://www.w3.org/2000/svg', svg = d.createElementNS(ns, 'svg');
    [['aria-hidden', 'true'], ['focusable', 'false'], ['width', size || 18], ['height', size || 18], ['viewBox', '0 0 24 24'], ['fill', 'none'],
      ['stroke', 'currentColor'], ['stroke-width', '2'], ['stroke-linecap', 'round'], ['stroke-linejoin', 'round']].forEach(function (entry) { svg.setAttribute(entry[0], String(entry[1])); });
    icons[name].forEach(function (path) { var line = d.createElementNS(ns, 'path'); line.setAttribute('d', path); svg.appendChild(line); });
    return svg;
  }
  // P-LECZENIE-WARIANT-A (makieta „Wariant A”, wybór właściciela 2026-12-10): w Karcie Gabinetu rozpoznania stoją
  // w jednej linii — chip na rozpoznanie (otwiera to samo okno co dawne „Edytuj”) i menu „⋯” z działaniami. Bez zapisów
  // przyciski zostają widoczne (plansza stanów, panel 3); menu jest zawsze, gdy „Dodaj leczenie” nie stoi na widoku.
  function closeMenu(view, focusTrigger) {
    var menu = view.menu; if (!menu) return;
    view.menu = null; menu.abort.abort(); menu.list.remove();
    if (menu.trigger.isConnected) { menu.trigger.setAttribute('aria-expanded', 'false'); if (focusTrigger) menu.trigger.focus({ preventScroll: true }); }
  }
  function menuItem(view, label, detail, action, id, callback, primary) {
    var item = node('button', 'vpt-menu-item'); item.type = 'button'; item.setAttribute('role', 'menuitem'); item.tabIndex = -1;
    item.dataset.menuAction = action; if (id) item.dataset.menuId = id; if (primary) item.dataset.primary = '';
    item.appendChild(node('span', 'vpt-menu-label', label)); if (detail) item.appendChild(node('span', 'vpt-menu-detail', detail));
    item.addEventListener('click', function () {
      var trigger = view.menu && view.menu.trigger; closeMenu(view, true);
      if (current(view) && view.phase === 'ready') callback(trigger);
    }, { signal: view.renderAbort.signal });
    return item;
  }
  function openMenu(view, trigger) {
    if (view.menu) { closeMenu(view, true); return; }
    var list = node('div', 'vpt-menu'), abort = new w.AbortController(), signal = { signal: abort.signal };
    list.id = 'vptMenu-' + view.serial; list.setAttribute('role', 'menu'); list.setAttribute('aria-label', 'Rozpoznania i leczenie');
    list.appendChild(menuItem(view, 'Dodaj rozpoznanie', '', 'new-diagnosis', null, function () { diagnosisEditor(view); }));
    view.data.diagnoses.forEach(function (dto) {
      var date = dto.context.dateISO ? dateLabel(dto.context.dateISO) : '';
      list.appendChild(menuItem(view, 'Edytuj rozpoznanie ' + (dto.context.code || dto.context.name), date ? 'zmiana w wizycie z ' + date : '',
        'edit-diagnosis', dto.id, function () { diagnosisEditor(view, dto); }));
    });
    list.appendChild(node('div', 'vpt-menu-sep')); list.lastChild.setAttribute('role', 'separator');
    list.appendChild(menuItem(view, 'Dodaj leczenie', '', 'new-therapy', null, function (opener) { addTherapy(view, opener); }, true));
    view.menu = { list: list, trigger: trigger, abort: abort };
    view.renderAbort.signal.addEventListener('abort', function () { if (view.menu && view.menu.list === list) { view.menu = null; abort.abort(); } }, signal);
    trigger.setAttribute('aria-expanded', 'true'); trigger.parentNode.appendChild(list);
    var items = function () { return Array.from(list.querySelectorAll('[role="menuitem"]')); };
    list.addEventListener('keydown', function (event) {
      var all = items(), at = all.indexOf(d.activeElement);
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); closeMenu(view, true); }
      else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); all[(at + (event.key === 'ArrowDown' ? 1 : all.length - 1)) % all.length].focus(); }
      else if (event.key === 'Home' || event.key === 'End') { event.preventDefault(); all[event.key === 'Home' ? 0 : all.length - 1].focus(); }
      else if (event.key === 'Tab') closeMenu(view, false);
    }, signal);
    d.addEventListener('pointerdown', function (event) { if (!list.contains(event.target) && !trigger.contains(event.target)) closeMenu(view, false); }, Object.assign({ capture: true }, signal));
    items()[0].focus({ preventScroll: true });
  }
  function renderDiagnosisLine(view, menu) {
    var section = node('section', 'vpt-section vpt-diagnoses vpt-dx-line'), list = view.data.diagnoses;
    section.setAttribute('aria-label', 'Rozpoznania');
    section.appendChild(node('span', 'vpt-dx-label', list.length > 1 ? 'Rozpoznania' : 'Rozpoznanie'));
    var chips = node('div', 'vpt-dx-chips');
    if (!list.length) chips.appendChild(node('span', 'vpt-dx-none', 'nie uzupełniono'));
    list.forEach(function (dto) {
      var chip = button(view, '', 'edit-diagnosis', dto.id, function () { diagnosisEditor(view, dto); });
      var date = dateLabel(dto.context.dateISO), closed = dto.context.status !== 'active';
      chip.className = 'vpt-dx-chip'; chip.dataset.treatmentDiagnosisId = dto.id; if (closed) chip.dataset.closed = '';
      chip.setAttribute('aria-label', 'Rozpoznanie ' + diagnosisLabel(dto) + (closed ? ', zamknięte' : '') + ', ' + date + ' — szczegóły');
      chip.title = diagnosisLabel(dto);
      chip.append(node('span', 'vpt-dx-name', (dto.context.code ? dto.context.code + ' ' : '') + dto.context.name),
        node('span', 'vpt-dx-date', '· ' + (closed ? 'zamknięte · ' : '') + date));
      chips.appendChild(chip);
    });
    section.appendChild(chips);
    if (!list.length) section.appendChild(button(view, 'Dodaj rozpoznanie', 'new-diagnosis', null, function () { diagnosisEditor(view); }));
    if (list.length || menu) {
      var wrap = node('div', 'vpt-menu-wrap'), trigger = node('button', 'vpt-menu-button');
      trigger.type = 'button'; trigger.dataset.treatmentAction = 'treatment-menu';
      trigger.setAttribute('aria-label', 'Działania: rozpoznania i leczenie'); trigger.setAttribute('aria-haspopup', 'menu');
      trigger.setAttribute('aria-expanded', 'false'); trigger.setAttribute('aria-controls', 'vptMenu-' + view.serial);
      trigger.appendChild(icon('more', 20));
      trigger.addEventListener('click', function () { if (current(view) && view.phase === 'ready') openMenu(view, trigger); }, { signal: view.renderAbort.signal });
      wrap.appendChild(trigger); section.appendChild(wrap);
    }
    var growthCode = growthDiagnosisCode(view);
    if (growthCode) section.appendChild(renderGrowthReference(growthCode));
    return section;
  }
  function renderDiagnoses(view) {
    var section = node('section', 'vpt-section vpt-diagnoses'), compact = view.options.compact;
    var add = button(view, 'Dodaj rozpoznanie', 'new-diagnosis', null, function () { diagnosisEditor(view); });
    var head = heading(compact ? 'Rozpoznania' : 'Rozpoznania pacjenta', compact ? '' : 'Kod ICD-10 jest opcjonalny.', add);
    if (compact) head.appendChild(addTherapyButton(view, button(view, 'Dodaj leczenie', 'new-therapy', null, function (control) { addTherapy(view, control); }, true)));
    section.appendChild(head);
    if (!view.data.diagnoses.length) section.appendChild(blank(compact ? 'Brak rozpoznań.' : 'Rozpoznania nie uzupełniono.'));
    else {
      var list = node('div', 'vpt-diagnosis-list');
      view.data.diagnoses.forEach(function (dto) {
        var row = node('div', 'vpt-diagnosis-row'), copy = node('div'); row.dataset.treatmentDiagnosisId = dto.id; row.tabIndex = -1;
        var active = dto.context.status === 'active', date = dateLabel(dto.context.dateISO);
        var status = active ? 'Aktywne rozpoznanie' : 'Rozpoznanie zamknięte';
        if (compact) status = active ? '' : 'Zamknięte';
        copy.append(node('strong', '', diagnosisLabel(dto)), node('p', 'vpt-meta', status ? status + ' · ' + date : date));
        row.append(copy, button(view, 'Edytuj', 'edit-diagnosis', dto.id, function () { diagnosisEditor(view, dto); })); list.appendChild(row);
      });
      section.appendChild(list);
    }
    var growthCode = growthDiagnosisCode(view);
    if (growthCode) section.appendChild(renderGrowthReference(growthCode));
    return section;
  }
  function renderEpisode(view, dto) {
    var context = dto.context, compact = view.options.compact, selected = view.selected === dto.id;
    var card = node('article', 'vpt-section vpt-episode-card'); card.dataset.treatmentTherapyId = dto.id;
    if (compact && selected) card.dataset.selected = '';
    var head = heading(context.title, methodNames[context.method] || methodNames.other);
    head.appendChild(treatmentStatus(context.status)); card.appendChild(head);
    if (!compact) card.appendChild(node('p', 'vpt-meta', indication(view, dto)));
    var startDate = dateLabel(context.startDateISO);
    if (!compact || startDate !== 'Brak daty') {
      var dates = node('div', 'vpt-episode-dates'), start = node('div');
      start.append(node('span', 'vpt-meta', compact ? 'Od' : 'Początek'), node('strong', '', startDate));
      dates.appendChild(start);
      if (!compact) {
        var latest = node('div');
        latest.append(node('span', 'vpt-meta', 'Ostatni wpis'), node('strong', '', dateLabel(latestDate(context.followups))));
        dates.appendChild(latest);
      }
      card.appendChild(dates);
    }
    var actions = node('div', 'vpt-actions');
    var course = button(view, !compact && selected ? 'Wybrany przebieg' : 'Przebieg', 'show-therapy', dto.id, function () {
      view.selected = dto.id; render(view); var detail = view.root.querySelector('[data-treatment-detail-id]'); if (detail) detail.focus({ preventScroll: true });
    });
    if (compact && selected) course.setAttribute('aria-current', 'true');
    actions.appendChild(course);
    if (!compact) actions.appendChild(button(view, 'Edytuj', 'edit-therapy', dto.id, function () { episodeEditor(view, dto); }));
    card.appendChild(actions); return card;
  }
  function renderDetail(view, dto) {
    var context = dto.context, compact = view.options.compact, section = node('section', 'vpt-section vpt-detail');
    section.dataset.treatmentDetailId = dto.id; section.tabIndex = -1;
    var edit = button(view, 'Edytuj leczenie', 'edit-therapy', dto.id, function () { episodeEditor(view, dto); });
    if (compact) {
      var start = context.startDateISO ? dateLabel(context.startDateISO) : '', end = context.endDateISO ? dateLabel(context.endDateISO) : '';
      // P-LECZENIE-WARIANT-A (przegląd PR #1255): zakończone leczenie bez daty początku (obie daty są opcjonalne) zachowuje
      // datę zakończenia w opisie — w układzie kompaktowym nie ma osobnego wiersza „Zakończenie”.
      var closed = context.status === 'closed';
      var span = closed && start && end ? start + '–' + end : start ? 'od ' + start : closed && end ? 'do ' + end : '';
      var count = context.followups.length, entries = !count ? '' : count === 1 ? '1 wpis' : count + (count % 10 >= 2 && count % 10 <= 4 && (count % 100 < 12 || count % 100 > 14) ? ' wpisy' : ' wpisów');
      section.appendChild(titledHeading(context.title, [methodNames[context.method] || methodNames.other, span, entries].filter(Boolean).join(' · '), edit, context.status));
    } else section.appendChild(heading(context.title, 'Zapis leczenia i dokumentacja kontroli.', edit));
    if (compact) {
      section.setAttribute('aria-label', 'Przebieg leczenia — ' + context.title);
      if (context.diagnosisIds.length) section.appendChild(line('Powiązane z', indication(view, dto), 'diagnosis'));
    } else {
      var state = node('div', 'vpt-line');
      state.append(node('span', 'vpt-meta', 'Stan leczenia'), treatmentStatus(context.status));
      section.append(state, line('Metoda', methodNames[context.method] || methodNames.other), line('Rozpoznanie', indication(view, dto)), line('Początek', dateLabel(context.startDateISO)));
    }
    var endDate = dateLabel(context.endDateISO);
    if (context.status === 'closed' && !compact) section.appendChild(line('Zakończenie', endDate, 'end'));
    if (context.method === 'pharmacological') {
      if (!compact || context.medication) section.appendChild(line(compact ? 'Preparat' : 'Zapisany preparat', context.medication || 'Nie zapisano preparatu', 'medicine'));
      if (!compact || context.dose) section.appendChild(line(compact ? 'Dawka' : 'Zapisana dawka', context.dose || 'Nie zapisano dawki', 'dose'));
    }
    if (context.notes) section.appendChild(node('p', 'vpt-note', context.notes));
    if (context.nextDateISO) section.appendChild(line('Następna kontrola', dateLabel(context.nextDateISO), 'next-control'));
    var course = node('div', 'vpt-course'); course.appendChild(heading(compact ? 'Wpisy' : 'Kontrole i przebieg', '', button(view, 'Dodaj wpis', 'new-followup', dto.id, function () { followupEditor(view, dto); })));
    if (!context.followups.length) course.appendChild(blank(compact ? 'Brak wpisów.' : 'Brak zapisanych kontroli.'));
    else {
      var list = node('ol', 'vpt-timeline');
      context.followups.slice().sort(function (a, b) { return b.dateISO.localeCompare(a.dateISO) || a.id.localeCompare(b.id); }).forEach(function (entry) {
        var item = node('li'), time = node('time', 'vpt-meta', dateLabel(entry.dateISO)), copy = node('div'); time.dateTime = entry.dateISO;
        copy.append(node('h5', '', entry.kind), node('p', 'vpt-note', entry.body));
        copy.appendChild(button(view, 'Edytuj wpis', 'edit-followup', entry.id, function () { followupEditor(view, dto, entry); })); item.append(time, copy); list.appendChild(item);
      }); course.appendChild(list);
    }
    section.appendChild(course); return section;
  }
  function focusHint(view, hint) {
    if (!current(view) || !hint) return false;
    var control = Array.from(view.root.querySelectorAll('[data-treatment-action]')).find(function (entry) {
      return entry.dataset.treatmentAction === hint.action && (!hint.id || entry.dataset.treatmentId === hint.id);
    });
    if (!control || control.disabled || !control.getClientRects().length) return false;
    view.restoringFocus = true;
    try { control.focus({ preventScroll: true }); } finally { view.restoringFocus = false; }
    return true;
  }
  function clearFocusHint(view) {
    view.restoreHint = null;
    if (!view.cancelFocus) return;
    ['focusin', 'pointerdown', 'keydown', 'input'].forEach(function (name) { d.removeEventListener(name, view.cancelFocus, true); });
    view.cancelFocus = null;
  }
  function rememberFocusHint(view, hint) {
    clearFocusHint(view);
    if (!hint || typeof hint.action !== 'string' || !/^[a-z-]{1,40}$/.test(hint.action)
      || hint.id != null && (typeof hint.id !== 'string' || hint.id.length > 256)) return;
    // Retain only opaque UI identity across the loading render, never its
    // detached button or decrypted record. Real intervening activity wins.
    view.restoreHint = { action: hint.action, id: hint.id || '' };
    view.cancelFocus = function (event) {
      if (view.restoringFocus) return;
      // Removing a focused button can leave the document body focused.
      // That neutral fallback is not a new user focus destination.
      if (event.type === 'focusin' && (event.target === d.body || event.target === d.documentElement)) return;
      clearFocusHint(view);
    };
    ['focusin', 'pointerdown', 'keydown', 'input'].forEach(function (name) { d.addEventListener(name, view.cancelFocus, true); });
  }
  function applyRecordFocus(view) {
    if (!view.focusId) return false;
    var target = Array.from(view.root.querySelectorAll('[data-treatment-diagnosis-id],[data-treatment-detail-id],[data-treatment-unsupported-id]')).find(function (entry) {
      return entry.dataset.treatmentDiagnosisId === view.focusId || entry.dataset.treatmentDetailId === view.focusId || entry.dataset.treatmentUnsupportedId === view.focusId;
    });
    if (!target) return false;
    view.focusId = null; target.focus({ preventScroll: true }); target.scrollIntoView({ block: 'nearest', behavior: 'instant' }); return true;
  }
  function availableModules(view) { return therapyModules.filter(function (entry) { return entry.available(view); }); }
  function addTherapyButton(view, control) {
    if (availableModules(view).length > 1) control.setAttribute('aria-haspopup', 'dialog');
    return control;
  }
  function addTherapy(view, opener) {
    if (!current(view) || view.phase !== 'ready') return;
    var modules = availableModules(view);
    if (modules.length < 2) { episodeEditor(view, null, opener); return; }
    openChooser(view, opener, modules);
  }
  function closeChooser(state, focusOpener) {
    if (!state || state.closed) return true;
    if (focusOpener && renewal(state.owner)) return false;
    state.closed = true; if (chooser === state) chooser = null;
    state.abort.abort();
    if (state.release) { try { state.release(); } catch (_) { /* The card already retired this child dialog. */ } state.release = null; }
    if (state.dialog.open) state.dialog.close();
    state.dialog.remove(); wipe(state.dialog);
    if (focusOpener && current(state.owner)) {
      var opener = state.opener && state.opener.isConnected ? state.opener : null;
      if (opener) opener.focus({ preventScroll: true }); else focusHint(state.owner, { action: 'new-therapy' });
    }
    return true;
  }
  function openChooser(owner, opener, modules) {
    if (chooser) closeChooser(chooser, false);
    if (activeEditor && !closeEditor(activeEditor, false, true)) return;
    var serial = ++chooserSerial, titleId = 'vptChooserTitle-' + serial;
    var dialog = node('dialog', 'vpt-chooser' + (owner.options.compact ? ' vpt-compact' : ''));
    dialog.id = 'vhomePatientTreatmentChooser'; dialog.setAttribute('aria-labelledby', titleId); dialog.dataset.treatmentChooser = '';
    var state = { owner: owner, dialog: dialog, opener: opener || null, closed: false, abort: new w.AbortController(), release: null };
    var signal = { signal: state.abort.signal };
    var head = node('div', 'vpt-chooser-head'), copy = node('div', 'vpt-chooser-copy');
    if (typeof owner.options.patientLabel === 'string' && owner.options.patientLabel) copy.appendChild(node('p', 'vpt-chooser-owner', owner.options.patientLabel));
    var title = node('h2', '', 'Wybierz rodzaj leczenia'); title.id = titleId; copy.appendChild(title);
    var close = node('button', 'vpt-chooser-close'); close.type = 'button'; close.setAttribute('aria-label', 'Zamknij wybór leczenia'); close.appendChild(icon('close'));
    close.addEventListener('click', function () { closeChooser(state, true); }, signal);
    head.append(copy, close);
    var list = node('ul', 'vpt-chooser-list');
    modules.forEach(function (entry) {
      var item = node('li'), choice = node('button', 'vpt-chooser-option'), nameId = titleId + '-' + entry.id, descId = nameId + '-opis';
      choice.type = 'button'; choice.dataset.treatmentModule = entry.id;
      choice.setAttribute('aria-labelledby', nameId); choice.setAttribute('aria-describedby', descId);
      var badge = node('span', 'vpt-chooser-icon'); badge.appendChild(icon(entry.icon));
      var text = node('span', 'vpt-chooser-text'), name = nameInto(node('span', 'vpt-chooser-name'), entry.name), desc = node('span', 'vpt-chooser-desc', entry.describe(owner));
      name.id = nameId; desc.id = descId; text.append(name, desc);
      var arrow = node('span', 'vpt-chooser-arrow'); arrow.appendChild(icon('chevron'));
      choice.append(badge, text, arrow);
      choice.addEventListener('click', function () {
        if (renewal(owner)) return;
        if (state.closed || !current(owner) || owner.phase !== 'ready') { closeChooser(state, false); return; }
        var from = state.opener; closeChooser(state, false); entry.open(owner, from);
      }, signal);
      item.appendChild(choice); list.appendChild(item);
    });
    dialog.append(head, list);
    // Esc closes only this window; the native card beneath keeps its own Esc and Back handling.
    dialog.addEventListener('cancel', function (event) { event.preventDefault(); closeChooser(state, true); }, signal);
    dialog.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); closeChooser(state, true); return; }
      if (event.key !== 'Tab') return;
      var controls = Array.from(dialog.querySelectorAll('button:not(:disabled)'));
      var first = controls[0], last = controls[controls.length - 1];
      if (event.shiftKey && d.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && d.activeElement === last) { event.preventDefault(); first.focus(); }
    }, signal);
    dialog.addEventListener('click', function (event) { if (event.target === dialog) closeChooser(state, true); }, signal);
    dialog.addEventListener('close', function () { if (!state.closed) closeChooser(state, false); }, signal);
    d.body.appendChild(dialog); chooser = state;
    try {
      if (typeof owner.options.onDialog === 'function') {
        var release = owner.options.onDialog(dialog, { requestClose: function () { return closeChooser(state, true); }, isOpen: function () { return !state.closed && dialog.open; } });
        if (typeof release === 'function') state.release = release;
      }
      w.VildaHomeWorkspace?.fitDialog?.(dialog); dialog.setAttribute('aria-modal', 'true'); dialog.showModal();
      list.querySelector('button')?.focus({ preventScroll: true });
    } catch (_) { closeChooser(state, false); episodeEditor(owner, null, opener); }
  }
  function ghSection(view) { return view.root ? view.root.querySelector('[data-treatment-module="' + GH_MODULE + '"]') : null; }
  function revealGh(view) { revealSection(ghSection(view)); }
  // Karta w oknie przewija się wewnątrz okna, a podmieniony scrollIntoView (custom-fixes.js) przewijałby stronę pod nim
  // (telefon: nic) — „Przebieg” zostawiał sekcję poza ekranem. W Gabinecie przewija przeglądarka, jak dotąd.
  function revealSection(section) {
    if (!section) return;
    section.focus({ preventScroll: true });
    scrollToSection(section);
  }
  function dialogScroller(element) {
    var dialog = element.closest('[role="dialog"]'), box = dialog && element.parentElement;
    while (box && !(box.scrollHeight > box.clientHeight + 1 && /auto|scroll/.test(w.getComputedStyle(box).overflowY))) box = box === dialog ? null : box.parentElement;
    return box || null;
  }
  function scrollBoxTo(box, element) {
    box.scrollTo({ top: box.scrollTop + element.getBoundingClientRect().top - box.getBoundingClientRect().top - 16, behavior: 'instant' });
  }
  // Czy element jest na ekranie: w jego środku nie leży nic innego (stopka okna, dolne menu telefonu).
  function visible(element) {
    var rect = element.getBoundingClientRect(), hit = rect.width ? d.elementFromPoint((rect.left + rect.right) / 2, (rect.top + rect.bottom) / 2) : null;
    return !!hit && (element.contains(hit) || hit.contains(element));
  }
  // Czy choć kawałek sekcji jest w oknie Karty albo na stronie.
  function onScreen(section) {
    var rect = section ? section.getBoundingClientRect() : null, box = rect && rect.height ? dialogScroller(section) : null, frame = box && box.getBoundingClientRect();
    return !!rect && rect.height > 0 && rect.bottom > (frame ? frame.top : 0) && rect.top < (frame ? frame.bottom : w.innerHeight);
  }
  function scrollToSection(section) {
    var box = dialogScroller(section);
    if (box) { scrollBoxTo(box, section); return; }
    try { section.scrollIntoView({ block: 'start', behavior: 'instant' }); } catch (_) { section.scrollIntoView(true); }
  }
  // „Anuluj” pustej sekcji: fokus wraca na „Dodaj leczenie” (Wariant A: bywa w menu „⋯” — wtedy na „⋯”). W Karcie w oknie ten
  // przycisk stoi na górze zakładki, a okno zostawało przewinięte tam, gdzie była sekcja.
  function focusAddTherapy(view) {
    if (!focusHint(view, { action: 'new-therapy' }) && !focusHint(view, { action: 'treatment-menu' })) return;
    var control = d.activeElement, box = dialogScroller(control);
    if (box && control.getBoundingClientRect().top < box.getBoundingClientRect().top) scrollBoxTo(box, control);
  }
  function openGhSection(view) {
    if (!current(view) || !view.gh) return;
    if (!ghState(view)) ghOpened.set(view.patientId, true);
    if (view.options.compact) view.selected = GH_SELECTED;
    render(view); revealGh(view);
  }
  // Przełącznik leczeń (Wariant A, plansza stanów, panel 2): zastępuje kafle z „Przebiegiem”, gdy leczeń jest co najmniej
  // dwa. Aktywne mają własne pozycje; zakończone — jedną „Zakończone (n)”, a przy n > 1 drugi rząd z ich nazwami.
  function itemId(entry) { return entry.slot ? entry.slot.key : entry.gh || entry.ghPending ? GH_SELECTED : entry.episode.id; }
  function shortTitle(entry) {
    if (entry.slot) return entry.slot.state && entry.slot.state.short || 'Otyłość';
    if (!entry.gh && !entry.ghPending) return entry.title;
    var match = /\(([^)]+)\)\s*$/.exec(entry.title); return match ? match[1] : entry.title;
  }
  // Kolejność (pytanie 3 makiety, 2026-12-23): trwające przed zakończonymi, a wśród nich GH, leczenie otyłości, wpisy ręczne.
  // Sekcja bez wpisów leczenia (otwarta z okna wyboru albo same usunięte wpisy) jest ostatnia: Karta otwiera się na leczeniu.
  function itemRank(entry) {
    if (entry.ghPending || entry.slot && !(entry.slot.state && entry.slot.state.course)) return 3;
    return entry.gh ? 0 : entry.slot ? 1 : 2;
  }
  function warned(entry) { return !!(entry.slot && entry.slot.state && entry.slot.state.warn); }
  function switchTab(view, entry, label, state, selected, panelId, warn) {
    var tab = button(view, '', 'select-therapy', itemId(entry), function () { view.selected = itemId(entry); render(view); });
    tab.className = 'vpt-switch'; tab.setAttribute('role', 'tab'); tab.setAttribute('aria-selected', selected ? 'true' : 'false');
    tab.setAttribute('aria-controls', panelId); tab.tabIndex = selected ? 0 : -1;
    var dot = node('span', 'vpt-switch-dot'); dot.setAttribute('aria-hidden', 'true'); if (state === 'closed') dot.dataset.closed = '';
    tab.append(dot, node('span', 'vpt-switch-name', label));
    var slot = entry.slot, note = !slot ? (state === 'active' ? 'aktywne' : '') : !slot.state ? '' : slot.state.notes ? 'wg notatek'
      : !slot.state.course ? slot.state.tag : state === 'active' ? 'aktywne' : '';
    if (warn) {
      // Pytanie 5 makiety: ostrzeżenie karty (wpis z dwiema wersjami) widać także wtedy, gdy wybrane jest inne leczenie.
      dot.className = 'vpt-switch-alert'; dot.textContent = '!'; tab.dataset.warn = ''; tab.title = 'Wpis leczenia ma różne wersje. Wybierz prawidłową.';
      tab.appendChild(node('span', 'vpt-switch-warn', '· sprawdź'));
    } else if (note) tab.appendChild(node('span', 'vpt-switch-state', '· ' + note));
    if (!warn && slot && !(slot.state && slot.state.course)) dot.dataset.closed = '';
    return tab;
  }
  function tabKeys(list) {
    list.addEventListener('keydown', function (event) {
      if (['ArrowRight', 'ArrowLeft', 'Home', 'End'].indexOf(event.key) < 0) return;
      var tabs = Array.from(list.querySelectorAll('[role="tab"]')), at = tabs.indexOf(d.activeElement); if (at < 0) return;
      event.preventDefault();
      var next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : (at + (event.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length;
      tabs[next].focus();
    });
  }
  function renderSwitcher(view, items, panelId) {
    var wrap = node('div', 'vpt-switcher'), labelId = 'vptSwitchLabel-' + view.serial;
    var label = node('span', 'vpt-dx-label', 'Leczenia'); label.id = labelId; wrap.appendChild(label);
    var active = items.filter(function (entry) { return !entry.closed; }), closed = items.filter(function (entry) { return entry.closed; });
    var group = active.length > 0 && closed.length > 0, list = node('div', 'vpt-switcher-tabs'); list.setAttribute('role', 'tablist'); list.setAttribute('aria-labelledby', labelId);
    var selectedClosed = closed.some(function (entry) { return itemId(entry) === view.selected; });
    (group ? active : items).forEach(function (entry) {
      list.appendChild(switchTab(view, entry, shortTitle(entry), entry.closed ? 'closed' : 'active', itemId(entry) === view.selected, panelId, warned(entry)));
    });
    if (group) {
      var first = closed[0], all = switchTab(view, first, 'Zakończone (' + closed.length + ')', 'closed', selectedClosed, panelId, closed.some(warned));
      all.dataset.treatmentId = 'closed-group'; list.appendChild(all);
    }
    tabKeys(list); wrap.appendChild(list);
    if (group && selectedClosed && closed.length > 1) {
      var sub = node('div', 'vpt-switcher-tabs vpt-switcher-sub'); sub.setAttribute('role', 'tablist'); sub.setAttribute('aria-label', 'Leczenia zakończone');
      closed.forEach(function (entry) { sub.appendChild(switchTab(view, entry, shortTitle(entry), 'closed', itemId(entry) === view.selected, panelId, warned(entry))); });
      tabKeys(sub); wrap.appendChild(sub);
    }
    return wrap;
  }
  // Telefon: rząd przełącznika przewija się w bok w sobie; po przebudowie wybrana pozycja wraca na widok (bez przewijania strony).
  function revealSelectedTab(switcher) {
    Array.from(switcher.querySelectorAll('[role="tablist"]')).forEach(function (list) {
      var tab = list.querySelector('[aria-selected="true"]'); if (!tab || list.scrollWidth <= list.clientWidth) return;
      var box = list.getBoundingClientRect(), rect = tab.getBoundingClientRect();
      if (rect.right > box.right) list.scrollLeft += rect.right - box.right; else if (rect.left < box.left) list.scrollLeft -= box.left - rect.left;
    });
  }
  function renderNoTherapy(view) {
    var box = node('div', 'vpt-no-therapy'); box.appendChild(node('p', '', 'Nie zapisano jeszcze leczenia.'));
    box.appendChild(addTherapyButton(view, button(view, 'Dodaj leczenie', 'new-therapy', null, function (control) { addTherapy(view, control); }, true)));
    return box;
  }
  // --- P-OTYLOSC-DO-KARTY, etap 2: sekcja modułu z żywą kartą gospodarza ---
  function obesityApi() {
    var api = w.VildaDziennikOtylosciUI;
    return api && typeof api.leczenie === 'function' && typeof api.wlaczenieWDocPro === 'function' ? api : null;
  }
  function obesityPanel(view) {
    for (var i = 0; i < view.legacyNodes.length; i += 1) {
      var panel = view.legacyNodes[i].querySelector('.vilda-ob-dz');
      if (panel && panel.firstChild) return panel;
    }
    return null;
  }
  // Stan pozycji = stan, z którego karta pod nią się narysowała (VildaDziennikOtylosciUI.leczenie). Karta „wg notatek” powstaje
  // w vilda_auth_ui.js bez wpisów i bez danych do odczytu — jej lek i stan są w jej nagłówku. course — jest leczenie (z wpisów
  // albo wg notatek); own — nagłówek sekcji zastępuje nagłówek karty; bez tego karta zostaje ze swoim.
  function obesityState(view) {
    var api = obesityApi(), panel = api ? obesityPanel(view) : null;
    if (!panel) return null;
    var entries = panel.querySelector('.vdo'), data = entries ? api.leczenie(entries) : null;
    var badge = panel.querySelector('.vilda-gh-summary-badge');
    if (data && data.stan) {
      var closed = data.stan === 'zakonczony', from = data.wlaczenieISO ? dateLabel(data.wlaczenieISO) : '', to = closed && data.zakonczenieISO ? dateLabel(data.zakonczenieISO) : '';
      var many = data.zCykli > 1;
      // Dawny zapis ze zmianą leku w cyklu: data Włączenia nie jest datą leku z nagłówka, więc stoi z nazwą zdarzenia.
      var period = data.zmianaLeku ? [from && 'Włączenie\u00a0' + from, to && 'Zakończenie\u00a0' + to].filter(Boolean).join(' · ')
        : from && to ? from + ' –\u00a0' + to : from ? 'od\u00a0' + from : to ? 'do\u00a0' + to : '';
      return { course: true, own: true, closed: closed, notes: false, warn: data.konflikty > 0, drug: data.lek, short: data.lek, from: from, started: data.wlaczenie,
        last: data.ostatniISO ? dateLabel(data.ostatniISO) : '',
        meta: [data.lek, many ? 'cykl\u00a0' + data.cykl + '\u00a0z\u00a0' + data.zCykli : '', period].filter(Boolean).join(' · ') };
    }
    var notes = badge && /^Leczenie otyłości(?: — (.+?))? \(wg notatek\)$/.exec(badge.textContent.trim());
    if (notes) {
      var chip = panel.querySelector('.vilda-gh-summary-chip'), check = view.slotCheck ? view.slotCheck.state : 'reading';
      var source = check === 'error' ? 'nie udało się odczytać wpisów leczenia' : check === 'reading' || check === 'empty' ? 'dane tylko z notatek o lekach'
        : 'są też wpisy leczenia, których tu nie widać';
      return { course: true, own: true, closed: !!chip && /^przerwane/.test(chip.textContent.trim()), notes: true, warn: false, drug: notes[1] || '', short: notes[1] || '',
        from: '', last: '', source: source, meta: [notes[1] || '', source].filter(Boolean).join(' · ') };
    }
    if (data) {
      // Same usunięte wpisy: że innych nie ma, wolno napisać dopiero po sprawdzeniu dziennika i zapisanych wizyt.
      var found = view.slotCheck || { state: 'reading', date: '' };
      return { course: false, own: true, closed: false, notes: false, warn: false, drug: '', short: '', from: '', last: '', tag: 'usunięte wpisy',
        meta: found.state === 'empty' ? 'Nie ma teraz żadnego wpisu leczenia.' : slotTexts(found).filter(Boolean).join(' ') };
    }
    return { course: false, own: false, closed: false, notes: false, warn: false, drug: '', short: '', from: '', last: '', tag: '', meta: '' };
  }
  function slotStates(view) {
    return therapyModules.filter(function (entry) { return entry.slot && entry.available(view); }).map(function (entry) {
      var state = entry.slot(view);
      if (state && slotOpened.get(view.patientId) === entry.id) {
        // Karta pokazała wpisy, na które czekała otwarta sekcja (slotArrived → render odda jej fokus po przebudowie Karty w oknie).
        if (slotReloads.has(view.patientId)) view.slotArrived = Object.assign({ id: entry.id }, slotReloads.get(view.patientId));
        forgetSlot(view);
      }
      return { entry: entry, key: 'module:' + entry.id, state: state };
    }).filter(function (slot) { return slot.state || slotOpened.get(view.patientId) === slot.entry.id; });
  }
  function slotsMark(view, slots) {
    var check = view.slotCheck || { state: 'reading', date: '' };
    return slots.map(function (slot) {
      var state = slot.state;
      return slot.key + (state ? [state.course, state.own, state.closed, state.notes, state.warn, state.drug, state.last, state.meta, notesStart(view, state)].join('|') : [check.state, check.date].join('|'));
    }).join('\n');
  }
  function forgetSlot(view) { slotOpened.delete(view.patientId); slotReloads.delete(view.patientId); view.slotCheck = null; }
  function slotSection(view, id) { return view.root ? view.root.querySelector(':scope > [data-treatment-module="' + id + '"]') : null; }
  function openSlot(view, id) {
    if (!current(view)) return;
    if (!slotStates(view).some(function (slot) { return slot.entry.id === id && slot.state; })) { forgetSlot(view); slotOpened.set(view.patientId, id); }
    if (view.options.compact) view.selected = 'module:' + id;
    render(view);
    revealSection(slotSection(view, id));
  }
  function cancelSlot(view) {
    forgetSlot(view); view.selected = null; render(view); focusAddTherapy(view);
  }
  // Karta otyłości nie powstaje także wtedy, gdy wpisów nie dało się odczytać albo są w innej wizycie. Pusta sekcja sprawdza to
  // raz, zanim napisze, że wpisów nie ma; tak samo karta z samymi usuniętymi wpisami, a karta „wg notatek” — zanim napisze, że
  // dane są tylko z notatek. Usunięty wpis nie liczy się jako istniejący, także w zapisie wizyty. Wynik (slotCheck.state):
  // 'reading'; 'empty'; 'error' — nie dało się odczytać; 'hidden' — wpisy są w dzienniku, a Karta ich mimo odświeżenia nie pokazała;
  // 'newest' i 'other' — dawne wpisy, bez dziennika, tylko w zapisie najnowszej albo innej wizyty (date).
  function checkSlot(view) {
    var check = view.slotCheck = view.slotCheck || { state: 'reading', date: '' }, api = w.VildaDziennikOtylosci, id = view.patientId;
    var read = check.read = {};
    function settle(state, date) {
      if (view.slotCheck !== check || check.read !== read || check.state === state && check.date === (date || '')) return;
      check.state = state; check.date = date || ''; redrawSlots(view);
    }
    Promise.resolve().then(function () { return api.wczytaj(id, [], { vault: view.vault }); }).then(function (stan) {
      if (stan.punkty.length) return { state: 'hidden' };
      if (stan.nieczytelne.length) return { state: 'error' };
      if (typeof view.vault.getPatientVisits !== 'function') return { state: 'empty' };
      return Promise.all([view.vault.getPatientVisits(id), view.vault.listPatientNotesForPatient(id)]).then(function (saved) {
        var rows = saved[0], notes = Array.isArray(saved[1]) ? saved[1] : [];
        // Od najnowszej wizyty; każda w ostatniej poprawionej wersji.
        var at = (Array.isArray(rows) ? rows : []).findIndex(function (row) {
          var points = row && row.payload && row.payload.obesityTherapyPoints;
          return Array.isArray(points) && points.length > 0 && api.zloz(notes, points).punkty.length > 0;
        });
        return at < 0 ? { state: 'empty' } : { state: at ? 'other' : 'newest', date: rows[at].clinicalDateISO };
      });
    }).catch(function () { return { state: 'error' }; }).then(function (result) {
      if (result.state !== 'hidden' || check.state === 'hidden') { settle(result.state, result.date); return; }
      settle('reading');
      if (view.slotCheck === check && check.read === read && slotOpened.has(id) && !slotReloads.has(id) && current(view)) {
        var waiting = slotSection(view, OBESITY_MODULE);
        slotReloads.set(id, { seen: onScreen(waiting), focus: !!waiting && waiting.contains(d.activeElement) });
        if (typeof view.options.onReload === 'function') view.options.onReload();
      }
      w.setTimeout(function () { settle('hidden'); }, SLOT_WAIT_MS);
    });
  }
  // „Tylko odczyt” tego pacjenta: monitor DocPro ma wtedy zablokowane pola, więc przejście byłoby ślepym zaułkiem.
  function visitClosed(view) {
    try {
      var encounter = w.VildaHomeEncounter;
      if (selectedPatient() !== view.patientId || !encounter || typeof encounter.state !== 'function') return false;
      var mode = encounter.state(view.patientId).mode;
      return mode !== 'new' && mode !== 'edit';
    } catch (_) { return false; }
  }
  // Etap 5 (docs/OTYLOSC_ETAP5_USTALENIA.md): „+ Włączenie” w pustej sekcji zamiast przejścia do DocPro. Za przełącznikiem.
  function slotEvents() {
    var api = obesityApi();
    return !!api && !!w.VildaOtyloscKartaUI && w.VildaDziennikOtylosci?.ZDARZENIA_W_KARCIE === true && typeof api.wlaczenie === 'function';
  }
  function slotHost(view) {
    return {
      patientId: view.patientId, prezentacja: view.options.cardPresentation === 'gabinet' ? 'gabinet' : 'okno',
      captureVisitBinding: function (id) { return current(view) && typeof view.options.captureVisitBinding === 'function' ? view.options.captureVisitBinding(id) || null : null; },
      homeContext: {
        actorLifetimeVersion: 1, isCurrent: function () { return current(view); },
        // Gospodarz pilnuje okna, a „Wstecz” zgłasza się osobno, jak w pozostałych oknach tego modułu.
        onDialog: function (dialog, metadata) {
          var release = view.options.onDialog(dialog, metadata);
          var back = typeof view.options.registerBack === 'function' ? view.options.registerBack(metadata.requestClose) : null;
          var both = function () { if (typeof back === 'function') back(); if (typeof release === 'function') release(); };
          both.actorLifetimeVersion = release && release.actorLifetimeVersion;
          return both;
        }
      },
      onZmiana: function (change) {
        if (change && change.nowy) w.VildaKartaOtylosci?.pokazWpisy?.(view.patientId, view.options.cardPresentation === 'gabinet');
        if (typeof view.options.onReload === 'function') view.options.onReload();
      }
    };
  }
  // [nagłówek, tekst] pustej sekcji.
  function slotTexts(check) {
    var date = check.date ? dateLabel(check.date) : '';
    if (slotEvents() && check.state === 'empty') return ['Nie zapisano jeszcze wpisów leczenia.', ''];
    if (slotEvents() && check.state === 'other') return ['W tej wizycie nie ma wpisów leczenia.', 'Wpisy są w ' + (date ? 'wizycie z\u00a0' + date : 'innej wizycie') + '. Sprawdź je, zanim dodasz Włączenie.'];
    return check.state === 'reading' ? ['Wczytywanie wpisów leczenia…', '']
      : check.state === 'error' ? ['Nie udało się odczytać wpisów leczenia.', 'Ten pacjent może mieć wpisy, których teraz nie widać. Nie dodawaj Włączenia, dopóki się nie wczytają.']
      : check.state === 'hidden' ? ['Karta nie pokazuje teraz wpisów leczenia.', 'Wpisy tego pacjenta są zapisane. Nie dodawaj Włączenia, dopóki się nie pokażą.']
      : check.state === 'newest' ? ['W tej wizycie nie ma wpisów leczenia.', 'Wpisy są w najnowszej wizycie' + (date ? ' (' + date + ')' : '') + '. Otwórz ją, aby je zobaczyć. Nie dodawaj drugiego Włączenia.']
      : check.state === 'other' ? ['W tej wizycie nie ma wpisów leczenia.', 'Wpisy są w ' + (date ? 'wizycie z\u00a0' + date : 'innej wizycie') + '. Sprawdź je, zanim dodasz Włączenie. Dodaje się je na razie w DocPro, w rozpoczętej wizycie.']
      : ['Nie zapisano jeszcze wpisów leczenia.', 'Pierwszym wpisem jest Włączenie. Dodaje się je na razie w DocPro, w rozpoczętej wizycie. Kolejne wpisy dodasz już tutaj przyciskiem „+\u00a0Kontynuacja”.'];
  }
  function slotRetry(view) {
    return button(view, 'Spróbuj ponownie', 'slot-retry', null, function () {
      view.slotCheck = null; slotReloads.delete(view.patientId); render(view); slotSection(view, OBESITY_MODULE)?.focus({ preventScroll: true });
    }, true);
  }
  function renderSlotEmpty(view) {
    var state = view.slotCheck.state, text = slotTexts(view.slotCheck)[1], box = node('div', 'vpt-slot-empty'), actions = node('div', 'vpt-slot-actions');
    if (text) box.appendChild(node('p', '', text));
    box.appendChild(actions);
    if (state === 'error' || state === 'hidden') {
      actions.appendChild(slotRetry(view));
    } else if ((state === 'empty' || state === 'other') && slotEvents()) {
      renderSlotEvent(view, box, actions);
    } else if (state === 'empty' || state === 'other') {
      var closed = visitClosed(view), message = node('p', 'vpt-meta vpt-slot-why', closed ? SLOT_WHY : '');
      message.id = 'vptSlotWhy-' + view.serial; message.hidden = !closed; message.setAttribute('role', 'status');
      var go = button(view, 'Włączenie w DocPro →', 'slot-docpro', null, function () {
        if (visitClosed(view)) return;
        obesityApi()?.wlaczenieWDocPro({ patientId: view.patientId, isCurrent: function () { return current(view) && view.phase === 'ready'; },
          navigationError: function (error) { if (message.isConnected) { message.textContent = error; message.hidden = false; } } });
      }, true);
      // aria-disabled zamiast disabled (jak przyciski „Punktów leczenia”): przycisk zostaje w kolejności Tab, a czytnik czyta powód.
      if (closed) { go.setAttribute('aria-disabled', 'true'); go.setAttribute('aria-describedby', message.id); }
      actions.appendChild(go); box.appendChild(message);
    }
    actions.appendChild(button(view, 'Anuluj', 'slot-cancel', null, function () { cancelSlot(view); }));
    return box;
  }
  // Leczenie znane tylko z notatek o lekach: „+ Włączenie” pod kartą „wg notatek”, gdy wiadomo już, że Karta nie ukrywa wpisów
  // (decyzja właściciela 2026-12-31). Gdy pacjent może mieć wpisy, których nie widać, zamiast przycisku stoi ostrzeżenie. Za przełącznikiem.
  function notesStart(view, state) {
    return !!state && state.notes && slotEvents() && !!view.slotCheck && view.slotCheck.state !== 'reading';
  }
  function renderSlotNotes(view) {
    var state = view.slotCheck.state, box = node('div', 'vpt-slot-empty'), actions = node('div', 'vpt-slot-actions'), text = slotTexts(view.slotCheck)[1];
    if (text) box.appendChild(node('p', '', text));
    if (state === 'newest') return box;
    box.appendChild(actions);
    if (state === 'error' || state === 'hidden') actions.appendChild(slotRetry(view)); else renderSlotEvent(view, box, actions);
    return box;
  }
  // „+ Włączenie”; nieaktywny przycisk zostaje w kolejności Tab, a powód stoi stale pod nim. Zmiana wizyty i pierwszy odczyt
  // zapisanych wizyt zmieniają go w miejscu (view.slotMain), bez rysowania sekcji od nowa.
  function renderSlotEvent(view, box, actions) {
    var api = obesityApi(), host = slotHost(view), access = w.VildaOtyloscKartaUI, error = '';
    var message = node('p', 'vpt-meta vpt-slot-why'), go = button(view, '+\u00a0Włączenie', 'slot-wlaczenie', null, function () {
      var why = api.powodWlaczenia(host);
      error = '';
      update();
      if (why.blokada === 'nie-wiadomo') access.poznajNajnowsza(view.patientId);
      if (!why.blokada || why.blokada === 'zajeta') api.wlaczenie(host);
    }, true);
    host.blad = function (text) { error = text; update(); };
    message.id = 'vptSlotWhy-' + view.serial; message.setAttribute('role', 'status');
    go.classList.add('vpt-slot-glowny');
    function update() {
      var why = api.powodWlaczenia(host), off = !!why.blokada && why.blokada !== 'zajeta', text = off ? why.tekst : error;
      if (message.textContent !== text) message.textContent = text;
      message.hidden = !text;
      if (off) go.setAttribute('aria-disabled', 'true'); else go.removeAttribute('aria-disabled');
      if (text) go.setAttribute('aria-describedby', message.id); else go.removeAttribute('aria-describedby');
      return why.blokada;
    }
    view.slotMain = function () { if (go.isConnected) update(); };
    access.naOdczyt(view.patientId, 'pusta', function () { if (view.slotMain) view.slotMain(); });
    if (update() === 'nie-wiadomo') access.poznajNajnowsza(view.patientId);
    actions.appendChild(go); box.appendChild(message);
  }
  function slotWhy(view) {
    if (slotEvents()) return obesityApi().powodWlaczenia(slotHost(view)).tekst;
    return visitClosed(view) ? SLOT_WHY : '';
  }
  // Wynik sprawdzenia przychodzi, gdy fokus jest już na sekcji, więc czytnik ekranu dostaje go w stałym elemencie role=status.
  // Po chwili element pustoszeje — ten sam tekst stoi w treści sekcji.
  function saySlot(view, section, slot) {
    var live = slotLive(section), check = view.slotCheck;
    if (slot.state) {
      view.slotSaid = '';
      if (live.dataset.lists == null) live.textContent = '';
      return;
    }
    delete live.dataset.lists;
    var why = /^(empty|other)$/.test(check.state) ? slotWhy(view) : '';
    var text = check.state === 'reading' ? '' : slotTexts(check).join(' ') + (why ? ' ' + why : '');
    if (view.slotSaid === text) return;
    view.slotSaid = text; live.textContent = text;
    if (text) w.setTimeout(function () { if (live.textContent === text) live.textContent = ''; }, SLOT_WAIT_MS);
  }
  // Element powstaje pusty razem z sekcją i zostaje w niej: tekst wstawiony razem z elementem część czytników pomija.
  function slotLive(section) {
    var live = section.querySelector(':scope > .vpt-slot-live');
    if (!live) { live = node('p', 'vpt-slot-live'); live.setAttribute('role', 'status'); section.appendChild(live); }
    return live;
  }
  function waitLists(view) {
    w.clearTimeout(view.listsTimer);
    view.listsTimer = w.setTimeout(function () { view.listsTimer = 0; if (current(view)) sayLists(view, true); }, LISTS_SAY_MS);
  }
  // Przebudowa Karty przenosi ten sam element (adopt). Wstawiony z tekstem mógłby zostać przeczytany drugi raz, więc ogłoszenie,
  // które już padło, znika przed przeniesieniem, a oczekujące liczy swoją chwilę od nowa.
  function moveLists(view) {
    var section = slotSection(view, OBESITY_MODULE), live = section && section.querySelector(':scope > .vpt-slot-live');
    if (live && live.dataset.lists != null) live.textContent = '';
    if (view.listsTimer) waitLists(view);
  }
  // Żółta linia karty otyłości i komunikat po działaniu na wpisie powstają od nowa przy każdej przebudowie Karty, więc same nie są
  // role=status. Przebudowa chowa linię na czas odczytu: zmiana liczy się dopiero wtedy, gdy po chwili nadal jest. Gdy sekcji nie
  // widać (inna zakładka Karty), tekst jest tylko zapamiętany — lekarz przeczyta go w treści karty, a ogłoszenie przyszłoby w
  // oderwaniu od jego działania. Komunikat w zasłoniętym widoku karty czeka: po dodaniu wpisu karta zaraz pokaże „Wpisy”.
  function sayLists(view, settled) {
    var section = slotSection(view, OBESITY_MODULE), panel = section && obesityPanel(view);
    if (!panel) return;
    var place = view.root.closest('[role="dialog"]') ? 'okno' : 'gabinet', said = listsSaid.get(view.patientId) || {};
    var visible = !section.hidden && section.getClientRects().length > 0, now = {}, reading = false;
    [[place, '.vdo-listy'], [place + '-wpis', '[data-po-dzialaniu]']].forEach(function (item) {
      var line = panel.querySelector(item[1] + ':not([hidden])');
      if (line && visible && !line.getClientRects().length) return; // także linia zasłonięta w CSS przez komunikat o zapisie
      // Nowa Karta dopiero czyta listy: ukryta linia to jeszcze nie jej brak. Wynik sprawdzamy po odczycie.
      if (!line && said[item[0]] && panel.querySelector(item[1] + '[data-odczyt]')) { reading = true; return; }
      if ((line ? line.textContent : '') !== (said[item[0]] || '')) now[item[0]] = line ? line.textContent : '';
    });
    if (reading && !view.listsTimer) waitLists(view);
    if (!Object.keys(now).length) return;
    if (!settled) { if (!view.listsTimer) waitLists(view); return; }
    listsSaid.set(view.patientId, Object.assign(said, now));
    if (!visible) return;
    var text = Object.keys(now).map(function (key) { return now[key]; }).filter(Boolean).join(' ');
    var live = slotLive(section);
    live.dataset.lists = ''; live.textContent = text;
    if (text) w.setTimeout(function () { if (live.dataset.lists != null && live.textContent === text) live.textContent = ''; }, SLOT_WAIT_MS);
  }
  function slotHeading(slot) {
    var state = slot.state, head;
    if (state && state.course) {
      head = titledHeading(slot.entry.name, state.meta, null, state.closed ? 'closed' : 'active');
      if (state.notes) head.querySelector('.vpt-badge').textContent += ' (wg notatek)';
      return head;
    }
    return heading(slot.entry.name, state ? state.meta : '');
  }
  // Sekcja jest dzieckiem korzenia zaraz po .vpt-content i przechodzi przez każde rysowanie jako ten sam element (fokus,
  // wykres i wybrana zakładka karty zostają); wymienia się tylko jej nagłówek i treść bez wpisów. shown(slot) — czy ją widać.
  function placeSlots(view, slots, shown, count, panelId) {
    // Wynik sprzed pojawienia się wpisów nie może wrócić, gdy ich znowu nie będzie (np. po usunięciu ostatniego).
    if (!slots.some(function (slot) { return !slot.state || slot.state.notes || slot.state.own && !slot.state.course; })) { if (view.phase === 'ready') view.slotCheck = null; }
    else if (!view.slotCheck) checkSlot(view);
    view.slotsMark = slotsMark(view, slots);
    therapyModules.forEach(function (entry) {
      if (!entry.slot) return;
      var slot = slots.find(function (candidate) { return candidate.entry === entry; }), section = slotSection(view, entry.id);
      if (!slot) {
        if (!section) return;
        if (view.legacy && section.contains(view.legacy)) { view.legacy.setAttribute('aria-label', 'Monitorowanie leczenia'); moveNode(view.root, view.legacy, section.nextSibling); }
        section.remove(); wipe(section); return;
      }
      var headingId = 'vptSlotHeading-' + entry.id + '-' + view.serial, old = section && section.querySelector(':scope > .vpt-heading');
      if (!section) {
        section = node('section', 'vpt-section vpt-slot'); section.dataset.treatmentModule = entry.id; section.tabIndex = -1;
        section.setAttribute('aria-labelledby', headingId); view.root.insertBefore(section, view.content.nextSibling);
      }
      var empty = section.querySelector(':scope > .vpt-slot-empty'), body = null;
      if (empty) { empty.remove(); wipe(empty); }
      if (slot.state) {
        if (view.legacy.parentNode !== section) moveNode(section, view.legacy, null);
        view.legacy.removeAttribute('aria-label');
        if (notesStart(view, slot.state)) section.appendChild(renderSlotNotes(view));
      } else section.appendChild(body = renderSlotEmpty(view));
      saySlot(view, section, slot);
      var head = slotHeading(slot);
      if (body) head.firstChild.appendChild(node('p', 'vpt-meta', slotTexts(view.slotCheck)[0]));
      head.querySelector('h4').id = headingId;
      if (old) old.replaceWith(head); else section.prepend(head);
      section.toggleAttribute('data-own-heading', !!(slot.state && slot.state.own));
      if (!view.options.compact) return;
      section.hidden = !shown(slot);
      if (section.hidden || !panelId) { section.removeAttribute('id'); section.removeAttribute('role'); return; }
      section.id = panelId;
      if (count > 1) section.setAttribute('role', 'tabpanel'); else section.removeAttribute('role');
    });
  }
  function renderSlotTile(view, slot) {
    var state = slot.state, card = node('article', 'vpt-section vpt-episode-card'); card.dataset.treatmentTherapyModule = slot.entry.id;
    var head = heading(slot.entry.name, state.drug); if (state.course) head.appendChild(treatmentStatus(state.closed ? 'closed' : 'active')); card.appendChild(head);
    card.appendChild(node('p', 'vpt-meta', state.notes ? state.source.charAt(0).toUpperCase() + state.source.slice(1) : state.course ? 'Wpisy leczenia zapisane w Karcie' : state.meta));
    if (state.course && !state.notes) {
      var dates = node('div', 'vpt-episode-dates'), start = node('div'), latest = node('div');
      start.append(node('span', 'vpt-meta', 'Włączenie'), node('strong', '', state.from || (state.started ? 'Brak daty' : 'Brak wpisu')));
      latest.append(node('span', 'vpt-meta', 'Ostatni wpis'), node('strong', '', state.last || 'Brak daty'));
      dates.append(start, latest); card.appendChild(dates);
    }
    var actions = node('div', 'vpt-actions'); actions.appendChild(button(view, 'Przebieg', 'show-module', slot.entry.id, function () { openSlot(view, slot.entry.id); }));
    card.appendChild(actions); return card;
  }
  function takeObesityJump(view) {
    if (!obesityJump || Date.now() > obesityJump.until) { obesityJump = null; return false; }
    if (!view.options.compact || view.host.closest('.vilda-auth-patient-card') !== obesityJump.card || !obesityApi() || !obesityState(view)) return false;
    obesityJump = null; view.selected = 'module:' + OBESITY_MODULE; return true;
  }
  function renderGhEpisode(view, gh) {
    var compact = view.options.compact, selected = view.selected === GH_SELECTED;
    var card = node('article', 'vpt-section vpt-episode-card vpt-gh-card'); card.dataset.treatmentTherapyModule = GH_MODULE;
    if (compact && selected) card.dataset.selected = '';
    var head = heading(gh.name, ghProgramLabel(gh)); head.appendChild(treatmentStatus(gh.active ? 'active' : 'closed')); card.appendChild(head);
    if (!compact) card.appendChild(node('p', 'vpt-meta', 'Punkty leczenia zapisane w wizytach'));
    var startAge = gh.start ? ghAgeLabel(gh.start) : '';
    if (!compact || startAge) {
      var dates = node('div', 'vpt-episode-dates'), start = node('div');
      start.append(node('span', 'vpt-meta', compact ? 'Od wieku' : 'Włączenie'), node('strong', '', startAge ? (compact ? startAge : 'w wieku ' + startAge) : 'Brak punktu'));
      dates.appendChild(start);
      if (!compact) {
        var latest = node('div'), lastAge = ghAgeLabel(gh.last);
        latest.append(node('span', 'vpt-meta', 'Ostatni punkt'), node('strong', '', lastAge ? 'w wieku ' + lastAge : 'Brak wieku'));
        dates.appendChild(latest);
      }
      card.appendChild(dates);
    }
    var actions = node('div', 'vpt-actions'), course = button(view, 'Przebieg', 'show-gh', null, function () { openGhSection(view); });
    if (compact && selected) course.setAttribute('aria-current', 'true');
    actions.appendChild(course); card.appendChild(actions); return card;
  }
  // F (decyzje właściciela 2026-12-10, F1–F3): section — istniejąca sekcja GH tej Karty (render po zapisie, przebudowa Karty):
  // zmienia się w miejscu; panel w gnieździe zostaje, gdy jest ten sam, a bloki „Punkty leczenia” i „Wydanie leku” zostają
  // (ten sam element, stan i fokus), gdy są zamontowane, a układ zakładek się nie zmienił. Bez sekcji — budowa od nowa.
  function renderGhSection(view, gh, points, section) {
    var reuse = !!section, headingId = 'vptGhHeading-' + view.serial;
    if (!section) {
      section = node('section', 'vpt-section vpt-gh');
      section.dataset.treatmentModule = GH_MODULE; section.tabIndex = -1; section.setAttribute('aria-labelledby', headingId);
    }
    var head = view.options.compact && gh ? titledHeading(gh.name, ghMetaCompact(gh), null, gh.active ? 'active' : 'closed')
      : heading(gh ? gh.name : GH_NAME, gh ? ghMeta(gh) : 'Nie zapisano jeszcze punktów leczenia.');
    var title = head.querySelector('h4'); title.id = headingId; nameInto(title, gh ? gh.name : GH_NAME);
    var parts = [head];
    var footer = node('div', 'vpt-gh-footer'), working = points.zrodlo === 'wizyta';
    var shown = { panel: null, first: false };
    // F: panels leaving in this render (the previous card, the previous host card's panel) stay until the kept blocks have
    // moved into the new panel — the new panel goes in before them, so a focused block never stands elsewhere on the page.
    var retired = view.gh.retired || [];
    view.gh.retired = null;
    if (gh) {
      // The slot keeps the monitor typography rules scoped to .vpt-legacy.
      if (!reuse || !view.gh.slot) view.gh.slot = node('div', 'vpt-gh-panel vpt-legacy');
      if (reuse && view.gh.slot.parentNode !== section) section.appendChild(view.gh.slot);
      shown = ghPanelFor(view, points, retired);
      view.gh.current = shown.panel;
      ghMarkVisit(view, shown.panel, points);
      if (shown.panel) {
        // Q3: without the working list's card (host API missing or failed) the tiles come from the shown version
        // (decision 5) and say so; with it (4c-3, decision 1) they are this visit's.
        if (GH_STALE_TILES_NOTE && shown.panel === view.gh.panel && working && points.mode === 'new' && !sameGhList(points.lista, view.gh.points)) {
          var stale = node('p', 'vpt-meta vpt-gh-stale', view.gh.date
            ? 'Wskaźniki z wizyty z ' + dateLabel(view.gh.date) + ' — przeliczą się po zakończeniu wizyty.'
            : 'Wskaźniki z poprzedniej wizyty — przeliczą się po zakończeniu wizyty.');
          stale.dataset.treatmentGhStale = ''; parts.push(stale);
        }
        if (shown.panel.parentNode !== view.gh.slot) moveNode(view.gh.slot, shown.panel, view.gh.slot.firstChild);
        parts.push(view.gh.slot);
      } else parts.push(blank(working ? 'Wskaźniki leczenia pojawią się po zakończeniu wizyty.' : 'Nie udało się pokazać przebiegu leczenia.'));
    } else {
      if (view.gh.slot) { rescueGhBlocks(view, view.gh.slot); if (view.gh.panel && view.gh.slot.contains(view.gh.panel)) view.gh.panel.remove(); }
      view.gh.slot = null; view.gh.current = null; retireBuiltGh(view, retired);
    }
    // Zakładki (P-GH-WYDANIE-KARTA, decyzje właściciela 2026-12-09, makieta Z1–Z6): karta leczenia GH gospodarza
    // z gniazdami dostaje oba bloki — „Wydanie leku” i „Punkty leczenia” po „Przeglądzie”, bez tytułów bloków. Bez karty
    // z gniazdami (pierwsze punkty w otwartej wizycie, karta bez przełącznika) bloki stoją pod kaflami, z tytułami.
    var host = gh ? shown.panel : view.gh.panel, tabs = host ? ghTabsHost(host) : null;
    if (tabs && !gh) { ghTabsFill(tabs, null, null); tabs = null; }
    // Kalkulator dawki: Karta w Gabinecie (etap 3), od 5a także pacjent bez punktów (decyzja E5 5 — blok pokazuje się
    // tylko w otwartej wizycie) i Karta w oknie z punktami (decyzja E5 6 — ostatnie zapisane obliczenie, tylko do odczytu).
    var tabbed = !!tabs, wantWydanie = view.options.cardPresentation === 'gabinet' || !!(gh && points.lista.length);
    // F: zamontowany blok przy tym samym układzie zakładek zostaje (kontekst bloku zna układ z chwili montażu).
    var keepPoints = reuse && !!view.gh.pointsView && !!view.gh.pointsSlot && view.gh.tabbed === tabbed;
    var keepWydanie = reuse && wantWydanie && !!view.gh.wydanieView && !!view.gh.wydanieSlot && view.gh.tabbed === tabbed;
    // The dose block first: it remembers the focused field before its slot leaves.
    if (!keepWydanie) dropGhWydanie(view);
    if (!keepPoints) dropGhPointsBlock(view);
    view.gh.tabbed = tabbed;
    view.gh.kept = [keepWydanie ? view.gh.wydanieView : null, keepPoints ? view.gh.pointsView : null].filter(Boolean);
    // Fokus bloku punktów czeka na tę przebudowę (np. pierwszy punkt zapisany poprawką — blok przechodzi spod kafli do
    // zakładki): karta pokazuje „Punkty leczenia”. Sprawdzane przed budową bloku, który pamięć fokusu zużywa. Pierwsza
    // karta z listy roboczej pacjenta bez punktów (4c-3, decyzja 7) też otwiera się na „Punktach leczenia”.
    var api = tabs ? ghPointsApi() : null, jumping = ghJumpTake(view, !!tabs);
    var show = jumping || api && typeof api.czekaFokus === 'function' && api.czekaFokus(view.patientId) || tabs && shown.first ? 'punkty' : null;
    var wydanie = wantWydanie ? (keepWydanie ? view.gh.wydanieSlot : ghWydanieBlock(view)) : null;
    var punkty = keepPoints ? view.gh.pointsSlot : ghPointsBlock(view);
    if (!tabs || !ghTabsFill(tabs, wydanie, punkty, show)) {
      if (wydanie) parts.push(wydanie);
      parts.push(punkty);
    }
    // The slot keeps the shown panel only; a leaving panel hands any block still inside over first (rescueGhBlocks).
    if (view.gh.slot) Array.from(view.gh.slot.childNodes).forEach(function (child) {
      if (child === view.gh.current) return;
      rescueGhBlocks(view, child); child.remove();
      if (retired.indexOf(child) >= 0 && child.nodeType === 1) wipe(child);
    });
    retired.forEach(function (panel) {
      if (panel === view.gh.current || panel === view.gh.panel) return;
      if (panel.parentNode) { rescueGhBlocks(view, panel); panel.remove(); }
      wipe(panel);
    });
    if (!gh && GH_CANCEL_WHILE_EMPTY && ghOpened.get(view.patientId) === true) {
      footer.appendChild(button(view, 'Anuluj', 'gh-cancel', null, function () {
        ghOpened.delete(view.patientId); render(view); focusAddTherapy(view);
      }));
    }
    // 5a (decyzja E5 6): bez „Dawkę oblicza się w DocPro.” i „Przejdź do DocPro” — stopka tylko z „Anuluj”.
    if (footer.firstChild) parts.push(footer);
    placeChildren(section, parts, function (old) { if (view.gh && view.gh.panel && old.contains(view.gh.panel)) view.gh.panel.remove(); });
    view.gh.park = null;
    return section;
  }
  // F: blok zostający w tym renderze opuszcza panel, który wychodzi ze strony (karta innej listy, panel poprzedniej Karty
  // gospodarza), na przechowanie w sekcji — przez moveNode, więc fokus w nim zostaje; w tym samym renderze trafia na miejsce.
  function rescueGhBlocks(view, from) {
    var gh = view && view.gh, section = ghSection(view);
    if (!gh || !from || !section) return;
    [gh.wydanieSlot, gh.pointsSlot].forEach(function (slot) {
      if (!slot || slot === from || !from.contains(slot)) return;
      if (!gh.park || gh.park.parentNode !== section) { gh.park = node('div', 'vpt-gh-park'); section.appendChild(gh.park); }
      moveNode(gh.park, slot, null);
    });
  }
  // F: zostające bloki czytają stan od nowa po renderze sekcji (bez zmian — bez zmiany w dokumencie).
  function ghRefreshKept(view) {
    var kept = view.gh && view.gh.kept;
    if (!kept) return;
    view.gh.kept = null;
    kept.forEach(function (block) {
      if (block && typeof block.odswiez === 'function') { try { block.odswiez(); } catch (_) { /* The block redraws on its next event. */ } }
    });
  }
  // The host's GH card with tab slots (vilda_auth_ui.js, Kg_karta: data-kg-gniazda, event „vilda-kg-gniazda”).
  function ghTabsHost(panel) {
    try { return panel.matches('[data-kg-gniazda]') ? panel : panel.querySelector('[data-kg-gniazda]'); } catch (_) { return null; }
  }
  // Puts the blocks into the card's tabs (null removes a tab; show — the tab to select); false when the card did not take them.
  function ghTabsFill(card, wydanie, punkty, show) {
    var detail = { wydanie: wydanie || null, punkty: punkty || null, pokaz: show || null, przyjete: false };
    try { card.dispatchEvent(new w.CustomEvent('vilda-kg-gniazda', { detail: detail })); } catch (_) { return false; }
    return detail.przyjete === true;
  }
  // ---- Etap 4c-3: karta GH z listy roboczej otwartej wizyty (P-GH-WSKAZNIKI; decyzje właściciela 2026-12-10, makieta S1–S7) ----
  function ghCardApi() {
    var api = w.VildaKartaGh;
    return api && api.wersja === 2 && typeof api.zbuduj === 'function' && typeof api.oznaczWizyte === 'function' ? api : null;
  }
  function ghListKey(list) {
    return (Array.isArray(list) ? list : []).map(function (point) { return Object(point) === point ? String(point.id) + ':' + ghPointKey(point) : '-'; }).join('|');
  }
  // P-WIEK-KOSTNY-ODCZYT: the card of the working list also shows the bone age counted now in the open form. A changed visit
  // field or history row changes it without changing the list. Empty in Free, where the card keeps its own rule.
  function ghBoneAgeKey() {
    var study = null;
    try { study = w.VildaBoneAge && typeof w.VildaBoneAge.study === 'function' ? w.VildaBoneAge.study() : null; } catch (_) { /* The card then has no reading either. */ }
    if (!study) return '';
    var counted = study.badanie;
    return '#' + JSON.stringify([counted && [counted.lata, counted.atAgeMonths, counted.zrodlo], study.niepewne, study.bezCzasu,
      study.konflikty.map(function (item) { return [item.gdzie, item.atAgeMonths, item.liczona, item.wiersz, item.wPunktach]; })]);
  }
  // The panel the section shows: the host's panel of the shown version, or — when the open visit's working list differs from
  // it — the host's card built from the working list (decision 1; the first point of a patient without points, decision 7).
  // The built card is kept for the same list and mode. { panel, first }: first — the first card of a section without one.
  // F: retired — panels replaced in this render (the previous card of the working list) wait there until the kept blocks have
  // moved into the new panel (renderGhSection); without it they leave at once.
  function retireBuiltGh(view, retired) {
    var gh = view.gh, built = gh && gh.built;
    if (!built) return;
    if (!retired) { dropBuiltGh(view); return; }
    gh.built = null;
    if (gh.current === built.panel) gh.current = null;
    retired.push(built.panel);
  }
  function ghPanelFor(view, points, retired) {
    var gh = view.gh;
    if (points.zrodlo !== 'wizyta' || !points.lista.length || sameGhList(points.lista, gh.points)) { retireBuiltGh(view, retired); return { panel: gh.panel, first: false }; }
    var key = (points.mode || '') + '#' + ghListKey(points.lista) + ghBoneAgeKey();
    if (gh.built && gh.built.key === key) return { panel: gh.built.panel, first: false };
    var api = ghCardApi(), panel, before = !!gh.built;
    // Decision 3: the prognosis stays from the shown version; in a new visit it says so.
    var prognosis = points.mode !== 'new' ? null : gh.date
      ? 'Prognoza z wizyty z ' + dateLabel(gh.date) + ' — przeliczy się po zakończeniu wizyty.'
      : 'Prognoza z poprzedniej wizyty — przeliczy się po zakończeniu wizyty.';
    try { panel = api ? api.zbuduj(view.patientId, points.lista.slice(), { prognoza: prognosis, taWizyta: ghVisitPoint(view, points).id }) : null; } catch (_) { panel = null; }
    retireBuiltGh(view, retired);
    if (!panel || panel.nodeType !== 1) return { panel: gh.panel, first: false };
    gh.built = { key: key, panel: panel };
    return { panel: panel, first: !gh.panel && !before };
  }
  function dropBuiltGh(view) {
    var gh = view && view.gh, built = gh && gh.built;
    if (!built) return;
    gh.built = null;
    if (gh.current === built.panel) gh.current = null;
    rescueGhBlocks(view, built.panel);
    built.panel.remove(); wipe(built.panel);
  }
  // Decision 2: the month age of the visit open in Gabinet — new or edited (its form, as the points list) or „Tylko odczyt”
  // (the shown version). null: Karta w oknie, no open visit, the form not ready.
  function ghVisitAge(view, points) {
    if (view.options.cardPresentation !== 'gabinet') return null;
    try {
      if (points.zrodlo === 'wizyta') {
        var binding = view.options.captureVisitBinding?.(view.patientId) || null, visitId = binding && binding.visitContext && binding.visitContext.visitId;
        var X = w.VildaDataImportExport;
        if (!visitId || !X || typeof X.getSaveReadiness !== 'function' || !X.getSaveReadiness().ready || w.__vildaPersistRestoring) return null;
        if (w.VildaDobAge && typeof w.VildaDobAge.restorePending === 'function' && w.VildaDobAge.restorePending()) return null;
        var snap = X.captureCurrentUserDataReadOnly(), user = snap && snap.user || {};
        if (!snap || !snap.visit || snap.visit.visitId !== visitId) return null;
        var years = Number(user.age), months = Number(user.ageMonths) || 0;
        return user.age != null && user.age !== '' && isFinite(years) && years >= 0 && years * 12 + months > 0 ? Math.round(years * 12 + months) : null;
      }
      var visit = w.VildaHomeEncounter && typeof w.VildaHomeEncounter.state === 'function' ? w.VildaHomeEncounter.state(view.patientId) : null;
      return visit && visit.mode === 'browse' ? view.gh.ageMonths : null;
    } catch (_) { return null; }
  }
  // V (owner decisions 2026-12-10, mockup V1–V3): the „ta wizyta” row is the point ADDED in the visit open in Gabinet — its id
  // is on no list of a visit saved before it — from that visit's age month (the points module: punktWizyty, from the patient's
  // visits read once per open visit). { id: String|null, wait, load }: wait — the form is not ready, the points module is
  // loading or the visits are being read (ask again); load — the points module is not loaded yet (the „Punkty leczenia” tab
  // has not been shown). Without a certain link — no mark.
  function ghVisitPoint(view, points) {
    var gabinet = view.options.cardPresentation === 'gabinet', age = ghVisitAge(view, points);
    if (age == null) return { id: null, wait: gabinet && points.zrodlo === 'wizyta' };
    var api = ghPointsApi();
    if (!api && !w.VildaGhPunktyKarta && !ghPointsLoading) return { id: null, wait: false, load: true };
    if (!api || typeof api.punktWizyty !== 'function') return { id: null, wait: !w.VildaGhPunktyKarta && !!ghPointsLoading };
    var r;
    try { r = api.punktWizyty(view.patientId, points.lista.slice(), age); } catch (_) { r = null; }
    if (!r || r.stan === 'blad') return { id: null, wait: false };
    if (r.stan === 'czeka') return { id: null, wait: true };
    return { id: r.id == null ? null : String(r.id), wait: false };
  }
  // The open visit's form can be briefly not ready (the visit is being saved after a point change) and the visits are read
  // once per open visit (slow vaults: seconds): the mark waits for both, at most GH_MARK_TRIES × 250 ms. The points module
  // is requested only once the indicators table has a box (its „Analiza” tab is shown) — like the blocks of the other tabs.
  var GH_MARK_TRIES = 120;
  function ghMarkVisit(view, panel, points) {
    var api = ghCardApi();
    w.clearTimeout(view.gh.markTimer); view.gh.markTimer = 0;
    if (!api || !panel) return;
    var mark = ghVisitPoint(view, points);
    try { api.oznaczWizyte(panel, mark.id); } catch (_) { /* The table stays without the row mark. */ }
    if (mark.wait) ghMarkLater(view, panel, points, GH_MARK_TRIES);
    else if (mark.load) ghMarkWhenShown(view, panel, points);
  }
  function ghMarkWhenShown(view, panel, points) {
    var table = panel.querySelector('.vilda-kw');
    if (!table) return;
    whenShown(view, table, function () {
      if (!current(view) || !view.gh || view.gh.current !== panel) return;
      loadGhPoints().then(function (ok) {
        if (ok && current(view) && view.gh && view.gh.current === panel) ghMarkVisit(view, panel, points);
      });
    });
  }
  function ghMarkLater(view, panel, points, tries) {
    view.gh.markTimer = w.setTimeout(function () {
      if (!current(view) || !view.gh || view.gh.current !== panel) return;
      view.gh.markTimer = 0;
      var mark = ghVisitPoint(view, points), api = ghCardApi();
      if (api) { try { api.oznaczWizyte(panel, mark.id); } catch (_) { /* Without the row mark. */ } }
      // The form recovered while the points module was never requested: the mark waits for the table, as in ghMarkVisit.
      if (mark.wait) { if (tries > 1) ghMarkLater(view, panel, points, tries - 1); }
      else if (mark.load) ghMarkWhenShown(view, panel, points);
    }, 250);
  }
  // ---- Blok „Punkty leczenia” (vilda_gh_punkty_karta.js, ładowany na żądanie) ----
  function ghPointsApi() {
    var api = w.VildaGhPunktyKarta;
    return api && api.wersja === GH_POINTS_VERSION && typeof api.renderInto === 'function' ? api : null;
  }
  // 5a (E5 9): oczekujący skok tej Karty w Gabinecie — przekazany do bloku punktów, gdy moduł jest wczytany. Wynik: true,
  // dopóki skok czeka na blok (gospodarz pokazuje wtedy „Punkty leczenia”, a blok się wczytuje).
  function ghJumpTake(view, tabs) {
    var jump = ghJump;
    if (!jump) return false;
    if (Date.now() > jump.until) { ghJump = null; return false; }
    if (view.options.cardPresentation !== 'gabinet' || jump.patientId !== view.patientId) return false;
    // Sama zakładka („Otwórz Kartę pacjenta” z DocPro): zużyta dopiero przez sekcję z zakładkami karty GH.
    if (jump.tab) { if (tabs) ghJump = null; return true; }
    var api = ghPointsApi();
    if (api && jump.measurement && typeof api.otworzWsteczny === 'function') {
      ghJump = null;
      // 5a, poprawka D (5A13 4): wiersz źródłowy Startu idzie do Karty trzecim argumentem; bez niego — dwa argumenty jak dotąd.
      if (jump.zrodlo) api.otworzWsteczny(view.patientId, jump.measurement, jump.zrodlo);
      else api.otworzWsteczny(view.patientId, jump.measurement);
      return false;
    }
    if (api && !jump.measurement && typeof api.pokazPunkt === 'function') { ghJump = null; api.pokazPunkt(view.patientId, jump.pointId); return false; }
    return true;
  }
  // One request per document. A failed or timed-out request removes its script and allows a retry (pattern of the ICD-10
  // catalogue). A module of another version is never used.
  function loadGhPoints() {
    if (ghPointsApi()) return Promise.resolve(true);
    if (w.VildaGhPunktyKarta) return Promise.resolve(false);
    if (ghPointsLoading) return ghPointsLoading;
    ghPointsLoading = new Promise(function (resolve) {
      var script = d.createElement('script'), settled = false, timer = 0;
      function finish(ok) {
        if (settled) return; settled = true; w.clearTimeout(timer);
        if (!ok) { script.remove(); ghPointsLoading = null; }
        resolve(ok);
      }
      script.async = false; script.src = GH_POINTS_SRC;
      script.addEventListener('load', function () { finish(!!ghPointsApi()); });
      script.addEventListener('error', function () { finish(false); });
      timer = w.setTimeout(function () { finish(false); }, 15000);
      (d.head || d.documentElement).appendChild(script);
    });
    return ghPointsLoading;
  }
  function ghEditing(view) {
    return !!(view && view.gh && (view.gh.pointsView && view.gh.pointsView.isEditing() || view.gh.wydanieView && view.gh.wydanieView.isEditing()));
  }
  function dropGhPoints(view) {
    // The dose block first: it remembers the focused field before the section is wiped.
    dropGhWydanie(view); dropGhPointsBlock(view);
  }
  function dropGhWydanie(view) {
    var wydanie = view && view.gh && view.gh.wydanieView;
    if (view && view.gh) { view.gh.wydanieView = null; view.gh.wydanieSlot = null; }
    if (wydanie) { try { wydanie.destroy(); } catch (_) { /* The block clears itself on its next guard. */ } }
  }
  function dropGhPointsBlock(view) {
    var points = view && view.gh && view.gh.pointsView;
    if (view && view.gh) { view.gh.pointsView = null; view.gh.pointsSlot = null; }
    if (points) { try { points.destroy(); } catch (_) { /* The block clears itself on its next guard. */ } }
  }
  // F (przegląd PR #1257): blok zostaje przy przeniesieniu modułu do nowej Karty (adopt), więc to, co nowa Karta może zmienić
  // (etykieta pacjenta, układ zakładek, data pokazanej wizyty — np. po „Zakończ wizytę”), kontekst czyta na bieżąco.
  function ghPatientLabel(view) { return typeof view.options.patientLabel === 'string' ? view.options.patientLabel : ''; }
  function ghPointsContext(view) {
    return Object.freeze({
      patientId: view.patientId,
      get patientLabel() { return ghPatientLabel(view); },
      presentation: view.options.cardPresentation === 'gabinet' ? 'gabinet' : 'okno',
      get zakladka() { return !!(view.gh && view.gh.tabbed); },
      points: function () { return ghPoints(view); },
      captureVisitBinding: function (id) { return current(view) && typeof view.options.captureVisitBinding === 'function' ? view.options.captureVisitBinding(id) || null : null; },
      isCurrent: function () { return current(view) && !!view.gh && view.phase === 'ready'; },
      onDialog: function (dialog, metadata) { return typeof view.options.onDialog === 'function' ? view.options.onDialog(dialog, metadata) : null; },
      registerBack: function (callback) { return typeof view.options.registerBack === 'function' ? view.options.registerBack(callback) : null; },
      onEditingChange: function (editing) {
        if (editing || !current(view)) return;
        if (view.pendingRefresh) requestRefresh(view);
        else if (view.pendingRender) { view.pendingRender = false; render(view); }
      }
    });
  }
  function ghPointsMessage(slot, text) { slot.removeAttribute('aria-busy'); slot.replaceChildren(node('p', 'vpt-meta vpt-gh-points-state', text)); }
  function mountGhPoints(view, slot, api) {
    slot.removeAttribute('aria-busy'); slot.replaceChildren();
    ghJumpTake(view);
    try { view.gh.pointsView = api.renderInto(slot, ghPointsContext(view)); }
    catch (_) { view.gh.pointsView = null; ghPointsMessage(slot, 'Nie udało się pokazać punktów leczenia. Odśwież aplikację.'); }
  }
  function startGhPoints(view, slot) {
    loadGhPoints().then(async function (ok) {
      if (!current(view)) await view.options?.waitForRenewal?.();
      if (!current(view) || !view.gh || view.gh.pointsSlot !== slot || !slot.isConnected) return;
      var api = ok ? ghPointsApi() : null;
      if (api) { mountGhPoints(view, slot, api); return; }
      if (w.VildaGhPunktyKarta) { ghPointsMessage(slot, 'Aplikacja ma nową wersję. Odśwież aplikację, aby dodawać punkty leczenia.'); return; }
      ghPointsMessage(slot, 'Nie udało się wczytać punktów leczenia. Sprawdź połączenie i spróbuj ponownie.');
      slot.appendChild(button(view, 'Spróbuj ponownie', 'gh-points-retry', null, function () {
        render(view); var section = ghSection(view); if (section) section.focus({ preventScroll: true });
      }));
    });
  }
  // The treatment host mounts hidden tabs too; the module is requested only once the section has a box.
  function whenShown(view, slot, callback) {
    if (typeof w.ResizeObserver !== 'function') { Promise.resolve().then(function () { if (slot.isConnected) callback(); }); return; }
    var watcher = new w.ResizeObserver(function () {
      if (!slot.isConnected || !slot.getClientRects().length) return;
      watcher.disconnect(); callback();
    });
    watcher.observe(slot);
    view.renderAbort.signal.addEventListener('abort', function () { watcher.disconnect(); }, { once: true });
  }
  function ghPointsBlock(view) {
    var slot = node('div', 'vpt-gh-points'); slot.dataset.treatmentGhPoints = '';
    view.gh.pointsSlot = slot;
    var api = ghPointsApi();
    if (api) { mountGhPoints(view, slot, api); return slot; }
    if (w.VildaGhPunktyKarta) { ghPointsMessage(slot, 'Aplikacja ma nową wersję. Odśwież aplikację, aby dodawać punkty leczenia.'); return slot; }
    slot.setAttribute('aria-busy', 'true'); slot.appendChild(node('p', 'vpt-meta vpt-gh-points-state', 'Wczytywanie punktów leczenia…'));
    whenShown(view, slot, function () { startGhPoints(view, slot); });
    return slot;
  }
  // ---- Blok „Dawka i wydanie leku” (etap 3; vilda_gh_wydanie.js + vilda_gh_wydanie_karta.js, ładowane na żądanie) ----
  function ghWydanieApi() {
    var api = w.VildaGhWydanieKarta, model = w.VildaGhWydanie;
    return api && api.wersja === GH_WYDANIE_VERSION && typeof api.renderInto === 'function' && model && model.wersja === 1 ? api : null;
  }
  // One script request; a failed or timed-out request removes its script (retry allowed), as loadGhPoints.
  function loadScript(src, ready) {
    if (ready()) return Promise.resolve(true);
    return new Promise(function (resolve) {
      var script = d.createElement('script'), settled = false, timer = 0;
      function finish(ok) {
        if (settled) return; settled = true; w.clearTimeout(timer);
        if (!ok) script.remove();
        resolve(ok);
      }
      script.async = false; script.src = src;
      script.addEventListener('load', function () { finish(!!ready()); });
      script.addEventListener('error', function () { finish(false); });
      timer = w.setTimeout(function () { finish(false); }, 15000);
      (d.head || d.documentElement).appendChild(script);
    });
  }
  function loadGhWydanie() {
    if (ghWydanieApi()) return Promise.resolve(true);
    if (w.VildaGhWydanieKarta) return Promise.resolve(false);
    if (ghWydanieLoading) return ghWydanieLoading;
    ghWydanieLoading = loadGhPoints().then(function (ok) {
      if (!ok) return false;
      return loadScript(GH_WYDANIE_SRC, function () { return !!w.VildaGhWydanie; }).then(function (model) {
        return model ? loadScript(GH_WYDANIE_UI_SRC, function () { return !!ghWydanieApi(); }) : false;
      });
    }).then(function (ok) { if (!ok) ghWydanieLoading = null; return ok; });
    return ghWydanieLoading;
  }
  function ghWydanieContext(view) {
    return Object.freeze({
      patientId: view.patientId,
      get patientLabel() { return ghPatientLabel(view); },
      presentation: view.options.cardPresentation === 'gabinet' ? 'gabinet' : 'okno',
      get shownDate() { return view.gh ? view.gh.date : ''; },
      get zakladka() { return !!(view.gh && view.gh.tabbed); },
      // 5a (decyzja E5 6): ostatnie obliczenie zapisane w wizycie — { calculation, date } albo null.
      get lastCalculation() { return view.gh ? view.gh.lastCalculation || null : null; },
      points: function () { return ghPoints(view); },
      isCurrent: function () { return current(view) && !!view.gh && view.phase === 'ready'; },
      onDialog: function (dialog, metadata) { return typeof view.options.onDialog === 'function' ? view.options.onDialog(dialog, metadata) : null; },
      registerBack: function (callback) { return typeof view.options.registerBack === 'function' ? view.options.registerBack(callback) : null; }
    });
  }
  function mountGhWydanie(view, slot, api) {
    slot.replaceChildren();
    try { view.gh.wydanieView = api.renderInto(slot, ghWydanieContext(view)); }
    catch (_) { view.gh.wydanieView = null; slot.replaceChildren(node('p', 'vpt-meta', 'Nie udało się pokazać kalkulatora dawki. Odśwież aplikację.')); }
  }
  function ghWydanieBlock(view) {
    var slot = node('div', 'vpt-gw-slot'); slot.dataset.treatmentGhWydanie = '';
    view.gh.wydanieSlot = slot;
    var api = ghWydanieApi();
    if (api) { mountGhWydanie(view, slot, api); return slot; }
    if (w.VildaGhWydanieKarta) { slot.appendChild(node('p', 'vpt-meta', 'Aplikacja ma nową wersję. Odśwież aplikację, aby obliczyć dawkę.')); return slot; }
    whenShown(view, slot, function () {
      loadGhWydanie().then(async function (ok) {
        if (!current(view)) await view.options?.waitForRenewal?.();
        if (!current(view) || !view.gh || view.gh.wydanieSlot !== slot || !slot.isConnected) return;
        var loaded = ok ? ghWydanieApi() : null;
        if (loaded) { mountGhWydanie(view, slot, loaded); return; }
        // Bez modułu punktów (zależność kalkulatora) komunikat (i „Spróbuj ponownie”) jest w bloku „Punkty leczenia”; ponowienie
        // przebudowuje sekcję i wczytuje oba moduły. W zakładkach blok punktów jest w innej zakładce — komunikat w obu.
        if (!ghPointsApi() && !view.gh.tabbed) { slot.replaceChildren(); slot.hidden = true; return; }
        slot.replaceChildren(node('p', 'vpt-meta', w.VildaGhWydanieKarta ? 'Aplikacja ma nową wersję. Odśwież aplikację, aby obliczyć dawkę.'
          : 'Nie udało się wczytać kalkulatora dawki. Sprawdź połączenie i spróbuj ponownie.'));
        if (!w.VildaGhWydanieKarta) {
          slot.appendChild(button(view, 'Spróbuj ponownie', 'gh-wydanie-retry', null, function () {
            render(view); var section = ghSection(view); if (section) section.focus({ preventScroll: true });
          }));
        }
      });
    });
    return slot;
  }
  // The host's live panel moves into the GH section. The native card may later
  // reorder its own container (obesity redraw); the panel is adopted back here.
  function adoptGh(view) {
    var gh = view.gh;
    if (!gh) return;
    // 4c-3: while the section shows the working list's card, the host's panel of the shown version stays out of the page.
    var shown = gh.current || null;
    if (gh.panel && shown && shown !== gh.panel && gh.panel.parentNode) gh.panel.remove();
    if (shown && gh.slot && gh.slot.isConnected && shown.parentNode !== gh.slot) moveNode(gh.slot, shown, null);
    if (!gh.panel) return;
    if (view.legacy) view.legacy.hidden = view.legacyNodes.every(function (entry) { return !entry.querySelector('*') || entry === gh.panel; });
  }
  function render(view) {
    if (!current(view)) return;
    // The GH point window keeps the section beneath it; the render runs after the window closes.
    if (ghEditing(view)) { view.pendingRender = true; return; }
    view.pendingRender = false;
    // Skok z Notatek trafił na „Wczytywanie…”: gotowa treść stanie nad sekcją i zepchnęłaby ją z ekranu.
    var jump = view.phase === 'ready' && obesityReveal && obesityReveal.target && view.root.contains(obesityReveal.target) ? obesityReveal : null;
    if (jump) { obesityReveal = null; if (Date.now() > jump.until || d.activeElement !== jump.target || !visible(jump.target)) jump = null; }
    var focused = d.activeElement, hint = focused && view.root.contains(focused) && focused.matches('button[data-treatment-action]')
      ? { action: focused.dataset.treatmentAction, id: focused.dataset.treatmentId } : view.restoreHint;
    rememberFocusHint(view, hint);
    // F (decyzje właściciela 2026-12-10, F1–F3): gotowa sekcja GH zostaje tym samym elementem i zmienia się w miejscu
    // (renderGhSection) — jej bloki zostają ze stanem i fokusem; reszta treści buduje się od nowa jak dotąd.
    var section = view.phase === 'ready' && view.gh ? ghSection(view) : null;
    if (section && section.parentNode !== view.content) section = null;
    if (!section) {
      // The GH blocks remember their focused field first: in the card's tabs they live inside the host's panel.
      dropGhPoints(view);
      // wipe() clears every descendant; the host's live GH panel is detached first.
      if (view.gh && view.gh.panel && view.content.contains(view.gh.panel)) view.gh.panel.remove();
      if (view.gh && view.gh.built && view.content.contains(view.gh.built.panel)) view.gh.built.panel.remove();
      if (view.gh) { view.gh.slot = null; view.gh.current = null; view.gh.retired = null; }
    }
    view.renderAbort.abort(); view.renderAbort = new w.AbortController();
    if (section) Array.from(view.content.childNodes).forEach(function (child) { if (child !== section) { child.remove(); if (child.nodeType === 1) wipe(child); } });
    else wipe(view.content);
    var slots = slotStates(view);
    takeObesityJump(view);
    if (view.phase !== 'ready') {
      // Karta otyłości nie zależy od dokumentacji leczenia, więc po błędzie odczytu zostaje widoczna przy każdym wyborze (nie ma
      // wtedy przełącznika). W trakcie wczytywania ustępuje tylko leczeniu, które za chwilę będzie wybrane.
      var loadingGh = view.phase === 'loading' ? ghState(view) : null;
      placeSlots(view, slots.filter(function (slot) { return slot.state; }), function (slot) {
        if (view.phase === 'error') return true;
        return view.selected ? view.selected === slot.key : !loadingGh || !loadingGh.active && slot.state.course && !slot.state.closed;
      }, 0, null);
      view.content.appendChild(blank(view.phase === 'error' ? 'Nie udało się odczytać dokumentacji leczenia.' : 'Wczytywanie dokumentacji leczenia…'));
      if (view.phase === 'error') {
        var retry = node('button', 'vpt-button', 'Spróbuj ponownie'); retry.type = 'button';
        // Karta otyłości powstaje u gospodarza z notatek, których odczyt mógł się nie udać w tej samej chwili co dokumentacja.
        retry.addEventListener('click', function () {
          refresh(view).then(function (read) { if (read && current(view) && typeof view.options.onReload === 'function') view.options.onReload(); });
        }, { signal: view.renderAbort.signal }); view.content.appendChild(retry);
      }
      // Karta GH gospodarza stoi w tym samym węźle co karta otyłości. Nie ma jeszcze (albo nie będzie) swojej sekcji, więc dostaje
      // osobne miejsce ze swoim nagłówkiem — pod nagłówkiem „Leczenie otyłości” jej dawka wyglądałaby na dawkę leku na otyłość.
      var ghPanel = view.gh && view.gh.panel, obesity = slots.find(function (slot) { return slot.state; });
      if (ghPanel && (obesity || !view.legacy || !view.legacy.contains(ghPanel))) {
        var own = node('div', 'vpt-legacy'); own.setAttribute('aria-label', 'Monitorowanie leczenia'); view.content.appendChild(own); moveNode(own, ghPanel, null);
        var place = obesity && slotSection(view, obesity.entry.id);
        own.hidden = view.phase === 'loading' && view.options.compact && (view.selected ? view.selected !== GH_SELECTED : !!place && !place.hidden);
      }
      if (view.add) view.add.disabled = true;
      if (view.phase === 'error') clearFocusHint(view);
      return;
    }
    if (view.add) view.add.disabled = false;
    var compactView = view.options.compact;
    // Wariant A: w Karcie Gabinetu linia rozpoznań zamiast sekcji — jej menu zależy od tego, czy jest jakieś leczenie (niżej).
    var out = [], diagnosisAt = out.length;
    out.push(compactView ? null : renderDiagnoses(view));
    if (view.data.unsupported.length) {
      var unsupported = node('section', 'vpt-section'); unsupported.appendChild(heading('Pozostałe zapisy leczenia', 'Te zapisy pochodzą z nowszej wersji aplikacji i pozostają tylko do odczytu.'));
      view.data.unsupported.forEach(function (dto) {
        var item = node('article', 'vpt-unsupported'); item.dataset.treatmentUnsupportedId = dto.id; item.tabIndex = -1;
        item.appendChild(node('h5', '', dto.baseNote && dto.baseNote.title || 'Zapis leczenia'));
        if (dto.baseNote && typeof dto.baseNote.body === 'string') item.appendChild(node('p', 'vpt-note', dto.baseNote.body));
        unsupported.appendChild(item);
      }); out.push(unsupported);
    }
    // GH is a list entry derived from the visit's points, never a stored episode.
    var points = view.gh ? ghPoints(view) : null, gh = points ? ghState(view, points) : null, episodes = view.data.episodes.slice();
    // Rata 3 (C2): after the card deleted the last point in the open visit, the section stays (the block shows the state of
    // a patient without points) instead of disappearing — also after its correction of the newest visit in „Tylko odczyt”.
    var opened = !!view.gh && (ghOpened.get(view.patientId) === true || !!points && points.zrodlo === 'wizyta' && points.own === true
      || !!points && points.zrodlo === 'pokazana' && ghOwnCorrection(view.patientId));
    var items = episodes.map(function (entry) { return { episode: entry, closed: entry.context.status === 'closed', title: entry.context.title }; });
    if (gh) items.push({ gh: gh, closed: !gh.active, title: gh.name });
    else if (compactView && opened) items.push({ ghPending: true, closed: false, title: GH_NAME });
    slots.forEach(function (slot) {
      if (slot.state || compactView) items.push({ slot: slot, closed: !!(slot.state && slot.state.closed), title: slot.entry.name });
    });
    items.sort(function (a, b) { return a.closed - b.closed || itemRank(a) - itemRank(b) || a.title.localeCompare(b.title, 'pl'); });
    if (view.focusId && episodes.some(function (entry) { return entry.id === view.focusId; })) view.selected = view.focusId;
    if (view.selected === GH_SELECTED ? !(gh || compactView && opened) : view.selected && !episodes.some(function (entry) { return entry.id === view.selected; })
      && !(compactView && slots.some(function (slot) { return slot.key === view.selected; }))) view.selected = null;
    if (view.options.compact) {
      if (!view.selected) {
        // Same usunięte wpisy to nie leczenie: Karta otwiera się na nich tylko wtedy, gdy nie ma żadnego innego, także zakończonego.
        var first = items.find(function (entry) { return !(entry.slot && entry.slot.state && !entry.slot.state.course); }) || items[0];
        view.selected = first ? itemId(first) : null;
      }
      view.options.onSelection?.(view.selected);
    }
    var switcher = null, panelId = 'vptTherapyPanel-' + view.serial;
    if (compactView) {
      var noTherapy = !items.length && !view.legacyNodes.length && !opened;
      out[diagnosisAt] = renderDiagnosisLine(view, !noTherapy);
      if (items.length > 1) out.push(switcher = renderSwitcher(view, items, panelId));
      var picked = episodes.find(function (entry) { return entry.id === view.selected; });
      if (picked) { var detail = renderDetail(view, picked); detail.id = panelId; if (items.length > 1) detail.setAttribute('role', 'tabpanel'); out.push(detail); }
      else if (noTherapy) out.push(renderNoTherapy(view));
    } else if (items.length) {
      var grid = node('div', 'vpt-episode-grid');
      items.forEach(function (entry) { grid.appendChild(entry.slot ? renderSlotTile(view, entry.slot) : entry.gh ? renderGhEpisode(view, entry.gh) : renderEpisode(view, entry.episode)); });
      out.push(grid);
      var chosen = episodes.find(function (entry) { return entry.id === view.selected; }); if (chosen) out.push(renderDetail(view, chosen));
    } else if (!view.legacyNodes.length && !opened && !slots.length) out.push(blank('Nie zapisano jeszcze leczenia.'));
    var ghCard = null;
    if (section) {
      out.forEach(function (child) { if (child) view.content.insertBefore(child, section); });
      if (gh || opened) ghCard = renderGhSection(view, gh, points, section);
      else dropGhSection(view, section);
    } else {
      out.forEach(function (child) { if (child) view.content.appendChild(child); });
      if (gh || opened) ghCard = view.content.appendChild(renderGhSection(view, gh, points, null));
    }
    // Wariant A: karta GH to panel przełącznika leczeń (ukryta, gdy wybrane jest inne leczenie); zachowana sekcja dostaje
    // stan panelu od nowa.
    if (ghCard && compactView) {
      ghCard.hidden = view.selected !== GH_SELECTED;
      if (ghCard.hidden) { ghCard.removeAttribute('id'); ghCard.removeAttribute('role'); }
      else { ghCard.id = panelId; if (items.length > 1) ghCard.setAttribute('role', 'tabpanel'); else ghCard.removeAttribute('role'); }
    }
    placeSlots(view, slots, function (slot) { return view.selected === slot.key; }, items.length, panelId);
    if (switcher) revealSelectedTab(switcher);
    if (view.slotArrived) {
      // Lekarz, który przewinął gdzie indziej, zostaje tam, gdzie był.
      var arrival = view.slotArrived, arrived = slotSection(view, arrival.id); view.slotArrived = null;
      if (arrived && !arrived.hidden && (!focused || focused === d.body)) {
        if (arrival.seen) revealSection(arrived); else if (arrival.focus) arrived.focus({ preventScroll: true });
      }
    }
    adoptGh(view);
    // Focus that stayed on its element (a kept GH block) stays there; otherwise the hint or the record focus applies.
    var stayed = !!(focused && focused !== d.body && focused.isConnected && d.activeElement === focused && view.root.contains(focused));
    if (!applyRecordFocus(view) && !stayed) focusHint(view, view.restoreHint);
    clearFocusHint(view);
    ghRefreshKept(view);
    if (jump && d.activeElement === jump.target) revealEntries(jump.target);
  }
  // F: the GH section leaves (no points and not opened from the chooser): its blocks and panels go with it.
  function dropGhSection(view, section) {
    dropGhPoints(view);
    if (view.gh) {
      if (view.gh.panel && section.contains(view.gh.panel)) view.gh.panel.remove();
      dropBuiltGh(view);
      view.gh.slot = null; view.gh.current = null; view.gh.kept = null; view.gh.park = null; view.gh.retired = null;
    }
    section.remove(); wipe(section);
  }
  function changed(view) {
    if (!current(view)) return;
    emitSummary(view);
    if (typeof view.options.onChange === 'function') view.options.onChange(summary(view));
  }
  async function refresh(view) {
    if (view.parked) { view.pendingRefresh = true; return false; }
    if (!actorCurrent(view)) {
      if (renewal(view)) view.pendingRefresh = true;
      else destroy(view);
      return false;
    }
    if (!view.root.isConnected) { view.pendingRefresh = true; return false; }
    if (activeEditor && activeEditor.owner === view || ghEditing(view)) { view.pendingRefresh = true; return false; }
    // F (decyzje właściciela 2026-12-10, F1): ponowny odczyt gotowej dokumentacji (zapis wizyty, przebudowa Karty) nie pokazuje
    // „Wczytywanie dokumentacji leczenia…” — treść zostaje, aż nowe dane będą gotowe, i zmienia się raz, tylko gdy są inne.
    var soft = view.phase === 'ready' && !!view.data;
    var read = ++view.readGeneration; view.reading = true; view.pendingRefresh = false; status(view, '');
    if (!soft) { view.phase = 'loading'; view.data = null; view.root.setAttribute('aria-busy', 'true'); render(view); emitSummary(view); }
    try {
      if (!view.scope) view.scope = w.VildaPatientTreatmentStore.createScope({ vault: view.vault, patientId: view.patientId, isCurrent: function () { return current(view); } });
      var next = await view.scope.read();
      if (!current(view) || read !== view.readGeneration) return false;
      // Notatka zapisana albo zsynchronizowana przy otwartej pustej sekcji mogła być wpisem leczenia.
      // Po błędzie odczytu sprawdza się od nowa (render), żeby nie powtórzyć wyniku sprzed błędu.
      if (!soft) view.slotCheck = null; else if (view.slotCheck) checkSlot(view);
      if (soft && view.data && !view.pendingRender && !view.restoreHint && !view.focusId && sameTreatmentData(view.data, next)) return true;
      view.data = next; view.phase = 'ready'; view.root.removeAttribute('aria-busy'); render(view); emitSummary(view); return true;
    } catch (_) {
      if (!current(view) || read !== view.readGeneration) return false;
      view.data = null; view.phase = 'error'; view.root.removeAttribute('aria-busy'); render(view); emitSummary(view); return false;
    } finally {
      if (read === view.readGeneration) {
        // The store may reject a read even before the storage event arrives.
        if (!current(view) && renewal(view)) view.pendingRefresh = true;
        view.reading = false;
      }
    }
  }
  function sameTreatmentData(a, b) {
    try { return JSON.stringify(a) === JSON.stringify(b); } catch (_) { return false; }
  }
  function requestRefresh(view) {
    if (view.disposed) return;
    view.pendingRefresh = true;
    if (view.refreshQueued) return;
    view.refreshQueued = true;
    Promise.resolve().then(function () { view.refreshQueued = false; if (view.pendingRefresh && actorCurrent(view)) refresh(view); });
  }
  function ensureEditor() {
    if (editorDialog) return editorDialog;
    if (!w.VildaHomeWorkspace || !w.VildaHomeWorkspace.createDialog) return null;
    editorDialog = w.VildaHomeWorkspace.createDialog({ id: 'vhomePatientTreatmentDialog', titleId: 'vhomePatientTreatmentTitle', title: 'Dokumentacja leczenia', applyLabel: 'Zapisz',
      onClose: function () { if (activeEditor) closeEditor(activeEditor, false, true); }, onApply: function () { /* Native form submission owns the only write. */ } });
    editorDialog.classList.add('vhome-treatment-editor');
    var title = editorDialog.querySelector('#vhomePatientTreatmentTitle'), copy = node('div', 'vpt-editor-heading');
    var patient = node('p', 'vpt-editor-owner'); patient.hidden = true; title.before(copy); copy.append(patient, title);
    editorDialog.querySelector('.vhome-dialog-close').setAttribute('aria-label', 'Zamknij formularz leczenia');
    editorDialog.addEventListener('close', function () { if (activeEditor && activeEditor.dialog === editorDialog && !editorDialog.open) closeEditor(activeEditor, true, false); });
    return editorDialog;
  }
  function editorCurrent(view) { return !!(view && activeEditor === view && !view.closed && current(view.owner)); }
  function setWorking(view, value) {
    view.saving = value;
    if (view.picker) view.picker.setWorking(value || view.uncertain);
    view.dialog.querySelectorAll('input,select,textarea,button').forEach(function (field) { field.disabled = value; });
    view.catalogue?.setDisabled(value || view.uncertain);
    view.dialog.setAttribute('aria-busy', String(value));
    if (!value) {
      view.dialog.querySelector('.vhome-dialog-apply').disabled = view.uncertain;
      if (view.removeButton) view.removeButton.disabled = view.uncertain;
      syncEditor(view);
    }
  }
  function closeEditor(view, force, focus) {
    if (!view || view.closed || activeEditor !== view) return true;
    if (!force && renewal(view.owner)) return false;
    if (!force && editorCurrent(view)) {
      if (view.saving) return false;
      if (view.catalogue?.close()) return false;
      if (view.dirty && !w.confirm('Masz niezapisane zmiany. Odrzucić je i zamknąć formularz?')) return false;
    }
    view.closed = true; activeEditor = null;
    if (view.beforeUnload) { w.removeEventListener('beforeunload', view.beforeUnload); view.beforeUnload = null; }
    if (view.releaseBack) { try { view.releaseBack(); } catch (_) { /* Continue wiping a disposed editor. */ } view.releaseBack = null; }
    if (view.releaseDialog) { try { view.releaseDialog(); } catch (_) { /* Continue wiping a disposed editor. */ } view.releaseDialog = null; }
    if (view.history) { view.history.release(); view.history = null; }
    if (view.catalogue) { view.catalogue.dispose(); view.catalogue = null; }
    if (view.picker) { view.picker.destroy(); view.picker = null; }
    if (view.dialog.open) view.dialog.close();
    view.dialog.removeAttribute('aria-busy'); view.dialog.removeAttribute('aria-modal');
    var ownerLabel = view.dialog.querySelector('.vpt-editor-owner'); ownerLabel.textContent = ''; ownerLabel.hidden = true;
    wipe(view.dialog.querySelector('.vhome-dialog-body')); view.dialog.remove();
    view.submit = null; view.form = null; view.dto = null; view.removeButton = null;
    if (focus && current(view.owner)) {
      if (view.opener && view.opener.isConnected) view.opener.focus({ preventScroll: true }); else focusHint(view.owner, view.hint);
    }
    if (view.owner.pendingRefresh && current(view.owner)) requestRefresh(view.owner);
    return true;
  }
  function editorError(view, text) {
    if (!editorCurrent(view)) return;
    view.error.textContent = text; view.error.hidden = false; view.error.focus({ preventScroll: true });
  }
  function syncEditor(view) {
    if (!editorCurrent(view) || !view.form) return;
    if (view.growthReferencePreview) {
      var source = growthReference(), committed = view.picker?.getCommittedCode?.();
      var priorCode = source?.canonicalDiagnosisCode(view.dto?.context.code);
      var text = '';
      if (source?.canonicalDiagnosisCode(committed)) text = zemelAfterSave;
      else if (priorCode && committed != null) {
        text = growthDiagnosisCode(view.owner, view.dto.id)
          ? 'Nowe wizyty nadal będą korzystać z siatek Zemel 2015.'
          : 'Po zapisie to rozpoznanie przestanie wyznaczać siatki dla nowych wizyt.';
      }
      view.growthReferencePreview.hidden = !text;
      if (view.growthReferencePreview.textContent !== text) view.growthReferencePreview.textContent = text;
    }
    if (view.kind !== 'therapy') return;
    var method = view.form.elements.namedItem('method').value;
    view.form.querySelector('[data-treatment-medication-fields]').hidden = method !== 'pharmacological';
  }
  async function writeEditor(view, operation, removing) {
    if (!editorCurrent(view)) return;
    view.error.hidden = true; view.error.textContent = ''; setWorking(view, true);
    try {
      if (!editorCurrent(view)) {
        await renewal(view.owner);
        if (editorCurrent(view)) setWorking(view, false);
        else if (activeEditor === view) closeEditor(view, true, false);
        return;
      }
      var result = await operation();
      // Wait only to present the result. Never replay a write.
      if (!editorCurrent(view)) await renewal(view.owner);
      if (!editorCurrent(view)) { if (activeEditor === view) closeEditor(view, true, false); return; }
      var owner = view.owner;
      owner.restoreHint = removing ? { action: 'new-diagnosis' } : view.hint;
      owner.pendingRefresh = false;
      if (view.kind === 'therapy' || view.kind === 'followup') owner.selected = result.id;
      var source = view.kind === 'diagnosis' ? growthReference() : null;
      var affectsGrowthReference = source && (source.canonicalDiagnosisCode(view.dto?.context.code) || source.canonicalDiagnosisCode(result.context?.code));
      closeEditor(view, true, false);
      if (!current(owner)) return;
      var refreshed = await refresh(owner);
      if (!current(owner)) return;
      var receipt = removing ? 'Usunięto rozpoznanie.' : source ? 'Zapisano rozpoznanie.' : 'Zapisano dokumentację leczenia.';
      if (refreshed && affectsGrowthReference) {
        receipt += growthDiagnosisCode(owner)
          ? ' Siatki dla nowych wizyt: Zemel 2015.'
          : ' Siatki dla nowych wizyt wynikają z ustawień kartoteki i gabinetu.';
        receipt += ' Zapisane wizyty zachowają swoje siatki.';
      }
      status(owner, receipt); changed(owner);
    } catch (error) {
      if (!editorCurrent(view)) await renewal(view.owner);
      if (!editorCurrent(view)) { if (activeEditor === view) closeEditor(view, true, false); return; }
      // A failed post-write reread can leave an unknown outcome. Repeated
      // create would allocate a new note ID; require a fresh explicit editor.
      view.uncertain = !visitRefused(error) && !/INVALID|VALIDATION|TREATMENT_VISIT_READONLY/.test(String(error && error.code || ''));
      setWorking(view, false); editorError(view, message(error));
    }
  }
  async function submitEditor() {
    var view = activeEditor;
    if (!editorCurrent(view) || view.readOnly || view.saving || view.uncertain || view.catalogue?.isOpen() || !view.form.reportValidity()) return;
    var values;
    try { values = view.read(new w.FormData(view.form)); }
    catch (_) { editorError(view, 'Sprawdź pola formularza.'); return; }
    await writeEditor(view, function () { return view.submit(values, view.visitBinding); }, false);
  }
  async function removeDiagnosis(view) {
    if (!editorCurrent(view) || view.readOnly || view.saving || view.uncertain) return;
    var question = view.dto.baseNote.visitContext ? 'Usunąć to rozpoznanie z dokumentacji wizyty?' : 'Usunąć to rozpoznanie z kartoteki pacjenta?';
    if (view.owner.data.episodes.some(function (entry) { return entry.context.diagnosisIds.includes(view.dto.id); })) {
      question += ' W powiązanym leczeniu pojawi się informacja „Rozpoznanie niedostępne”.';
    }
    if (growthReference()?.canonicalDiagnosisCode(view.dto.context.code) && !growthDiagnosisCode(view.owner, view.dto.id)) {
      question += ' To rozpoznanie przestanie wyznaczać siatki dla nowych wizyt. Zapisane wizyty zachowają swoje siatki.';
    }
    if (view.dirty) question += ' Zmiany w formularzu zostaną odrzucone.';
    if (!w.confirm(question) || !editorCurrent(view)) return;
    await writeEditor(view, function () { return view.owner.scope.removeDiagnosis(view.dto, view.visitBinding); }, true);
  }
  function openEditor(owner, options) {
    if (!current(owner) || owner.phase !== 'ready') return false;
    var visitBinding = owner.options.captureVisitBinding?.(owner.patientId) || null;
    if (visitBinding?.blocked) { status(owner, 'Poczekaj na zakończenie operacji wizyty i ponownie otwórz formularz.', true); return false; }
    if (activeEditor && !closeEditor(activeEditor, false, true)) return false;
    var dialog = ensureEditor(); if (!dialog) { status(owner, 'Nie udało się otworzyć formularza.', true); return false; }
    dialog.classList.toggle('vpt-compact', owner.options.compact === true);
    var diagnosisVisit = options.kind === 'diagnosis' ? options.dto?.baseNote.visitContext : null;
    var opener = options.opener && options.opener.isConnected ? options.opener : d.activeElement, view = { owner: owner, dialog: dialog, kind: options.kind, dto: options.dto || null,
      opener: opener, hint: { action: opener && opener.dataset.treatmentAction, id: opener && opener.dataset.treatmentId },
      readOnly: !!diagnosisVisit && diagnosisVisit.visitId !== visitBinding?.visitContext?.visitId,
      dirty: false, saving: false, uncertain: false, closed: false, beforeUnload: null, submit: options.submit, read: options.read, releaseBack: null, releaseDialog: null, history: null, picker: null };
    view.visitBinding = visitBinding;
    activeEditor = view;
    // P-WYLOGUJ-PYTANIE: jak w closeEditor() i ostrzeżeniu przeglądarki.
    dialog.vildaUnsaved = function () { return activeEditor === view && !view.closed && (view.dirty || view.saving || view.uncertain); };
    dialog.querySelector('#vhomePatientTreatmentTitle').textContent = options.title;
    var ownerLabel = dialog.querySelector('.vpt-editor-owner');
    ownerLabel.textContent = typeof owner.options.patientLabel === 'string' ? owner.options.patientLabel : ''; ownerLabel.hidden = !ownerLabel.textContent;
    var saveButton = dialog.querySelector('.vhome-dialog-apply');
    saveButton.textContent = options.saveLabel || 'Zapisz'; saveButton.type = 'submit'; saveButton.setAttribute('form', 'vhomePatientTreatmentForm');
    saveButton.hidden = view.readOnly;
    dialog.querySelectorAll('button').forEach(function (control) { control.disabled = false; });
    var form = node('form', 'vpt-form'); form.id = 'vhomePatientTreatmentForm'; form.dataset.treatmentForm = options.kind;
    view.form = form; view.error = node('p', 'vpt-error'); view.error.hidden = true; view.error.tabIndex = -1; view.error.setAttribute('role', 'alert'); form.appendChild(view.error);
    try { options.build(form, view); }
    catch (_) { closeEditor(view, true, false); status(owner, 'Nie udało się otworzyć formularza.', true); return false; }
    if (view.readOnly) form.querySelectorAll('input,select,textarea,button').forEach(function (control) { control.disabled = true; });
    dialog.querySelector('.vhome-dialog-body').replaceChildren(form);
    form.addEventListener('submit', function (event) { event.preventDefault(); submitEditor(); });
    if (!dialog.isConnected) d.body.appendChild(dialog);
    try {
      if (typeof owner.options.onDialog === 'function') {
        var releaseDialog = owner.options.onDialog(dialog, { requestClose: function () { return closeEditor(view, false, true); } });
        if (typeof releaseDialog === 'function') view.releaseDialog = releaseDialog;
      }
      w.VildaHomeWorkspace.fitDialog(dialog); dialog.setAttribute('aria-modal', 'true'); dialog.showModal();
      view.beforeUnload = function (event) {
        if (!dialog.isConnected || !dialog.open || !editorCurrent(view) && !(activeEditor === view && renewal(owner))) {
          if (activeEditor === view) closeEditor(view, true, false);
          return;
        }
        if (!view.dirty && !view.saving && !view.uncertain) return;
        event.preventDefault(); event.returnValue = '';
      };
      w.addEventListener('beforeunload', view.beforeUnload);
      if (typeof owner.options.registerBack === 'function') {
        var releaseBack = owner.options.registerBack(function () { return closeEditor(view, false, true); });
        if (typeof releaseBack === 'function') view.releaseBack = releaseBack;
      }
      else if (w.VildaHomeDialogHistory) {
        view.history = w.VildaHomeDialogHistory.create({ group: owner.options.historyGroup || owner,
          isOpen: function () { return editorCurrent(view) && dialog.open; }, requestClose: function () { return closeEditor(view, false, true); } }); view.history.enter();
      }
      syncEditor(view);
      var first = form.querySelector('input:not(:disabled),select:not(:disabled),textarea:not(:disabled)') || dialog.querySelector('.vhome-dialog-cancel');
      first?.focus({ preventScroll: true });
      return true;
    } catch (_) { closeEditor(view, true, false); status(owner, 'Nie udało się otworzyć formularza.', true); return false; }
  }
  function field(label, name, value, type, required, maxLength) {
    var wrap = node('label', 'vpt-field'), control = node(type === 'textarea' ? 'textarea' : 'input');
    if (type !== 'textarea') control.type = type || 'text';
    control.name = name; control.value = value == null ? '' : String(value); control.autocomplete = 'off';
    if (required) control.required = true; if (maxLength) control.maxLength = maxLength;
    if (type === 'textarea') control.rows = 6;
    wrap.append(node('span', '', label), control); return wrap;
  }
  function select(label, name, choices, value) {
    var wrap = node('label', 'vpt-field'), control = node('select'); control.name = name;
    choices.forEach(function (entry) { var choice = node('option', '', entry[1]); choice.value = entry[0]; control.appendChild(choice); }); control.value = value;
    wrap.append(node('span', '', label), control); return wrap;
  }
  async function diagnosisEditor(view, dto) {
    if (!current(view)) return;
    var catalogueError = 'Katalog ICD-10 jest chwilowo niedostępny. Spróbuj ponownie.';
    if (!w.VildaICD10Picker?.mount) {
      var opener = d.activeElement, previous = activeEditor;
      await w.VildaAuthUI?.loadICD10Picker?.();
      if (!current(view) || activeEditor !== previous || d.activeElement !== opener) return;
      if (!w.VildaICD10Picker?.mount) {
        status(view, catalogueError, true);
        return;
      }
    }
    if (view.status?.textContent === catalogueError) status(view, '');
    var context = dto && dto.context || {};
    openEditor(view, { kind: 'diagnosis', dto: dto, title: dto ? 'Edytuj rozpoznanie' : 'Dodaj rozpoznanie',
      build: function (form, editor) {
        var visit = editor.visitBinding?.visitContext;
        if (dto && (!dto.baseNote.visitContext || editor.readOnly)) visit = dto.baseNote.visitContext;
        var destination = visit ? (editor.readOnly ? 'Powiązanie z wizytą z ' : 'Zapis z powiązaniem do wizyty z ') + dateLabel(visit.clinicalDateISO)
          : 'Zapis w kartotece pacjenta';
        form.appendChild(node('p', 'vpt-editor-context', destination));
        if (editor.readOnly) form.appendChild(node('p', 'vpt-meta', 'Aby zmienić lub usunąć rozpoznanie, wybierz „Edytuj wizytę” dla tej daty.'));
        var grid = node('div', 'vpt-form-grid'), name = field('Nazwa rozpoznania', 'name', context.name, 'text', true, 200);
        var code = editor.readOnly ? field('Kod ICD-10', 'code', context.code, 'text') : node('div');
        grid.append(name, code,
          select('Status rozpoznania', 'status', [['active', 'Aktywne'], ['closed', 'Zamknięte']], context.status || 'active'), field('Data rozpoznania', 'dateISO', context.dateISO || today(), 'date', true));
        form.appendChild(grid);
        if (!editor.readOnly) {
          if (!view.options.compact) form.appendChild(node('p', 'vpt-meta', 'Rozpoznanie i kod wybiera lekarz. Rozpoznanie można zapisać bez kodu ICD-10.'));
          function canEdit() { return editorCurrent(editor) && !editor.saving && !editor.uncertain; }
          editor.picker = w.VildaICD10Picker.mount({ host: code, nameInput: name.querySelector('input'), code: context.code, compact: view.options.compact,
            isCurrent: canEdit, onCommit: function () { if (canEdit()) { editor.dirty = true; syncEditor(editor); } } });
          var source = growthReference();
          if (w.__VILDA_HOME_GABINET_PREVIEW__ === true && editor.picker.commitCatalogueSelection) {
            editor.catalogue = w.VildaICD10Picker.mountDiagnosisField?.({ host: code, context: destination, catalogueOnly: true, isCurrent: canEdit,
              ownerDialog: function () { return view.root.closest('dialog[open]'); }, notice: source ? zemelAfterSave : '',
              onChange: function (choice) { if (canEdit() && choice) editor.picker.commitCatalogueSelection(choice); } });
          }
          if (source) {
            editor.growthReferencePreview = node('p', 'vpt-growth-reference-preview');
            editor.growthReferencePreview.dataset.treatmentGrowthReferencePreview = '';
            editor.growthReferencePreview.setAttribute('role', 'status');
            editor.growthReferencePreview.hidden = true;
            form.appendChild(editor.growthReferencePreview);
          }
        }
        if (dto) {
          editor.removeButton = node('button', 'vpt-button vpt-remove', 'Usuń rozpoznanie');
          editor.removeButton.type = 'button'; editor.removeButton.dataset.treatmentAction = 'remove-diagnosis';
          editor.removeButton.addEventListener('click', function () { removeDiagnosis(editor); });
          form.appendChild(editor.removeButton);
        }
      }, read: function (data) { return { name: data.get('name').trim(), code: data.get('code').trim(), status: data.get('status'), dateISO: data.get('dateISO') }; },
      submit: function (values, binding) { return dto ? view.scope.updateDiagnosis(dto, values, binding) : view.scope.createDiagnosis(values, binding); } });
  }
  function episodeEditor(view, dto, opener) {
    var context = dto && dto.context || {}, originalIds = context.diagnosisIds || [];
    var missingIds = originalIds.filter(function (id) { return !view.data.diagnoses.some(function (entry) { return entry.id === id; }); });
    openEditor(view, { kind: 'therapy', dto: dto, opener: opener || null, title: dto ? 'Edytuj leczenie' : 'Dodaj leczenie',
      build: function (form) {
        var grid = node('div', 'vpt-form-grid');
        grid.append(field('Nazwa leczenia', 'title', context.title, 'text', true, 160), select('Metoda', 'method', Object.keys(methodNames).map(function (key) { return [key, methodNames[key]]; }), context.method || 'other'),
          select('Stan leczenia', 'status', [['active', 'Aktywne'], ['closed', 'Zakończone']], context.status || 'active'), field('Początek · opcjonalnie', 'startDateISO', context.startDateISO, 'date'));
        var end = field('Zakończenie · jeśli dotyczy', 'endDateISO', context.endDateISO, 'date'); end.dataset.treatmentEndField = ''; grid.append(end, field('Następna kontrola · opcjonalnie', 'nextDateISO', context.nextDateISO, 'date')); form.appendChild(grid);
        if (view.data.diagnoses.length) {
          var diagnoses = node('fieldset', 'vpt-diagnosis-options'); diagnoses.appendChild(node('legend', '', 'Powiązane rozpoznania · opcjonalnie'));
          view.data.diagnoses.forEach(function (entry) {
            var label = node('label', 'vpt-check'), check = node('input'); check.type = 'checkbox'; check.name = 'diagnosisIds'; check.value = entry.id; check.checked = originalIds.indexOf(entry.id) !== -1;
            label.append(check, node('span', '', diagnosisLabel(entry))); diagnoses.appendChild(label);
          }); form.appendChild(diagnoses);
        } else form.appendChild(node('p', 'vpt-meta', 'Rozpoznania nie uzupełniono. Leczenie można zapisać bez przypisanego rozpoznania.'));
        if (missingIds.length) form.appendChild(node('p', 'vpt-meta', 'Niektóre powiązane rozpoznania są niedostępne. Ich zapisane powiązania zostaną zachowane.'));
        var medication = node('div', 'vpt-form-grid'); medication.dataset.treatmentMedicationFields = '';
        medication.append(field('Zapisany preparat · jeśli dotyczy', 'medication', context.medication, 'text', false, 160), field('Zapisana dawka · jeśli dotyczy', 'dose', context.dose, 'text', false, 120));
        form.append(medication, field('Uwagi i ustalenia', 'notes', context.notes, 'textarea', false, 3000), node('p', 'vpt-meta', 'Zakończenie leczenia nie zmienia statusu rozpoznania.'));
      }, read: function (data) {
        return { title: data.get('title').trim(), method: data.get('method'), status: data.get('status'), startDateISO: data.get('startDateISO'), endDateISO: data.get('endDateISO'), nextDateISO: data.get('nextDateISO'),
          diagnosisIds: data.getAll('diagnosisIds').concat(missingIds), medication: data.get('medication').trim(), dose: data.get('dose').trim(), notes: data.get('notes').trim(), followups: context.followups || [] };
      }, submit: function (values, binding) { return dto ? view.scope.updateEpisode(dto, values) : view.scope.createEpisode(values, binding); } });
  }
  function followupEditor(view, dto, entry) {
    entry = entry || null;
    openEditor(view, { kind: 'followup', dto: dto, title: entry ? 'Edytuj wpis przebiegu leczenia' : 'Wpis przebiegu leczenia', saveLabel: 'Zapisz wpis',
      build: function (form) {
        form.appendChild(node('p', 'vpt-editor-context', dto.context.title));
        var grid = node('div', 'vpt-form-grid'); grid.append(field('Data', 'dateISO', entry ? entry.dateISO : today(), 'date', true),
          select('Rodzaj wpisu', 'kind', [['Kontrola', 'Kontrola'], ['Ustalenia', 'Ustalenia'], ['Zmiana leczenia', 'Zmiana leczenia']], entry ? entry.kind : 'Kontrola'));
        form.append(grid, field('Przebieg i ustalenia', 'body', entry ? entry.body : '', 'textarea', true, 3000));
      }, read: function (data) { return { dateISO: data.get('dateISO'), kind: data.get('kind'), body: data.get('body').trim() }; },
      submit: function (values, binding) { return entry ? view.scope.updateFollowup(dto, entry.id, values) : view.scope.addFollowup(dto, values, binding); } });
  }
  // Native persistence captures arbitrary document-level input names. These
  // fields belong solely to note actors, so intercept only this editor before
  // document capture and run its local dirty/visibility updates explicitly.
  function editorInput(event) {
    var view = activeEditor;
    if (!view || !view.form) return;
    if (view.catalogue?.handleInput(event)) { event.stopImmediatePropagation(); return; }
    if (!view.form.contains(event.target)) return;
    event.stopImmediatePropagation();
    if (!editorCurrent(view) || view.readOnly || view.saving) return;
    if (view.picker && view.picker.handleInput(event)) { if (view.growthReferencePreview) syncEditor(view); return; }
    view.dirty = true; syncEditor(view);
  }
  w.addEventListener('input', editorInput, true); w.addEventListener('change', editorInput, true);
  function destroy(view) {
    if (!view || view.disposed) return;
    view.disposed = true; view.parked = false; view.readGeneration += 1;
    if (activeEditor && activeEditor.owner === view) closeEditor(activeEditor, true, false);
    if (chooser && chooser.owner === view) closeChooser(chooser, false);
    dropGhPoints(view);
    dropBuiltGh(view);
    if (view.gh) { w.clearTimeout(view.gh.markTimer); view.gh.markTimer = 0; }
    if (view.gh && view.gh.panel && !view.root.contains(view.gh.panel)) wipe(view.gh.panel);
    clearFocusHint(view); view.renderAbort.abort(); view.ownerAbort.abort(); if (view.scope) view.scope.dispose();
    wipe(view.root); view.root.remove(); view.data = null; view.legacyNodes = []; view.options = {}; view.scope = null;
    view.slotsMark = null; view.slotCheck = null;
    view.root = null; view.host = null; view.content = null; view.status = null; view.add = null; view.gh = null; view.legacy = null;
    view.patientId = ''; view.userId = ''; view.token = null; view.vault = null;
    instances.delete(view);
    if (!instances.size && observer) { observer.disconnect(); observer = null; }
  }
  function inspect() {
    Array.from(instances).forEach(function (view) {
      if (view.parked) return;
      if (view.wasConnected && !view.root.isConnected) destroy(view);
      else if (!actorCurrent(view)) { if (!renewal(view)) destroy(view); }
      else if (view.root.isConnected) { view.wasConnected = true; adoptGh(view); redrawSlots(view); drawPendingObesity(view); sayLists(view); if (view.pendingRefresh && !view.refreshQueued) requestRefresh(view); }
    });
  }
  // Karta otyłości rysuje się sama po zapisie wpisu (vilda_auth_ui.js): lista leczeń i nagłówek sekcji idą za nią, gdy zmienił się
  // skrót leczenia. Otwarty formularz leczenia odkłada to do pierwszej zmiany dokumentu po jego zamknięciu.
  function redrawSlots(view) {
    if (view.slotsMark == null || view.phase === 'loading' || ghEditing(view) || activeEditor && activeEditor.owner === view || !current(view)) return;
    // Po błędzie odczytu dokumentacji rysuje się tylko sekcja z wpisami (render) — porównanie musi brać tę samą listę.
    var slots = slotStates(view).filter(function (slot) { return view.phase === 'ready' || slot.state; });
    if (slotsMark(view, slots) !== view.slotsMark) render(view);
  }
  function observeVault(vault) {
    if (watchedVaults.has(vault)) return; watchedVaults.add(vault);
    if (typeof vault.onLock === 'function') vault.onLock(function () { Array.from(instances).forEach(function (view) { if (view.vault === vault) destroy(view); }); });
    ['onPatientSaved', 'onPatientNoteChanged', 'onPatientDeleted'].forEach(function (name) {
      if (typeof vault[name] !== 'function') return;
      vault[name](function (event) {
        Array.from(instances).forEach(function (view) {
          if (view.vault !== vault || event && event.patientId && event.patientId !== view.patientId) return;
          if (name === 'onPatientDeleted') destroy(view); else requestRefresh(view);
        });
        if (name !== 'onPatientDeleted') obesityDataChanged(event && event.patientId);
      });
    });
  }
  // F (decyzje właściciela 2026-12-10, F1–F4): przebudowa Karty po zapisie w otwartej wizycie (vilda_home_patient_native.js)
  // przenosi ten moduł do nowej Karty tego samego pacjenta zamiast montować nowy. park(): moduł odłącza się od gospodarza
  // (korzeń zostaje na miejscu w poprzedniej Karcie, która czeka w dokumencie); adopt(host, options): korzeń przechodzi
  // wprost do nowego gospodarza (moveNode — fokus zostaje, a element z fokusem nie stoi po drodze gdzie indziej, więc
  // przeglądarka nie przewija do niego strony) z jego opcjami, panelami i panelem GH — sekcje, bloki GH i fokus zostają,
  // bez ponownego „Wczytywanie”. Niezgodny gospodarz (inny pacjent, sejf, użytkownik, wczytanie danych, układ) — false:
  // gospodarz niszczy moduł i montuje nowy, jak dotąd. Moduł nieprzyjęty w tym samym zadaniu niszczy się sam.
  function park(view) {
    if (view.disposed || view.parked || !current(view) || activeEditor && activeEditor.owner === view || ghEditing(view)
      || chooser && chooser.owner === view) return false;
    view.parked = true;
    Promise.resolve().then(function () { if (view.parked) destroy(view); });
    return true;
  }
  // moved: the host's callback right after the root reached the new card, before anything reads layout — the host
  // removes the previous card there, so the focused element never sits lower in the document (Chrome would scroll to it).
  function adopt(view, host, options, moved) {
    if (view.disposed || !view.parked) return false;
    view.parked = false;
    options = options || {};
    var vault = options.vault || w.VildaVault, user;
    try { user = vault && vault === view.vault && vault.isUnlocked() ? vault.getCurrentUser() : null; } catch (_) { user = null; }
    if (!host || host.nodeType !== 1 || !host.isConnected || options.patientId !== view.patientId || !user || user.userId !== view.userId
      || loadedSequence() !== view.loadedSequence || !!options.compact !== !!view.options.compact
      || (options.cardPresentation === 'gabinet') !== (view.options.cardPresentation === 'gabinet')) return false;
    var previous = view.options;
    view.options = options; view.host = host;
    if (!actorCurrent(view)) return false;
    if (options.compact) options.titleNode?.remove();
    else {
      var title = options.titleNode && options.titleNode.nodeType === 1 && options.titleNode.tagName === 'H3' ? options.titleNode : null;
      var before = previous.titleNode && previous.titleNode !== title && view.root.contains(previous.titleNode) ? previous.titleNode : null;
      if (before && title) before.replaceWith(title);
      else if (before) before.remove();
      else if (title && !view.root.contains(title)) view.root.querySelector('.vpt-toolbar-copy')?.prepend(title);
    }
    moveLists(view);
    moveNode(host, view.root, null);
    if (typeof moved === 'function') { try { moved(); } catch (_) {} }
    // The previous card's GH panel and legacy panels leave with it; the reused blocks move out of its panel first.
    var oldGh = view.gh, next = ghOption(options.ghTherapy);
    if (oldGh) { w.clearTimeout(oldGh.markTimer); oldGh.markTimer = 0; }
    if (oldGh && !next) { dropGhPoints(view); dropBuiltGh(view); }
    if (oldGh && next) ['slot', 'pointsSlot', 'pointsView', 'wydanieSlot', 'wydanieView', 'tabbed', 'built', 'current', 'park', 'retired'].forEach(function (key) { next[key] = oldGh[key]; });
    view.gh = next;
    var oldPanel = oldGh && oldGh.panel;
    if (oldPanel && (!next || oldPanel !== next.panel)) {
      // Kept blocks may sit in the previous panel's tabs: the section's render moves them into the new panel first.
      if (next) next.retired = (next.retired || []).concat(oldPanel);
      else { oldPanel.remove(); wipe(oldPanel); }
    }
    var legacyNodes = Array.isArray(options.legacyPanels) ? options.legacyPanels.filter(function (entry) { return entry && entry.nodeType === 1; }) : [];
    view.legacyNodes.forEach(function (entry) { if (legacyNodes.indexOf(entry) < 0) { entry.remove(); wipe(entry); } });
    view.legacyNodes = legacyNodes;
    if (legacyNodes.length) {
      if (!view.legacy) {
        view.legacy = node('div', 'vpt-legacy'); view.legacy.setAttribute('aria-label', 'Monitorowanie leczenia'); view.root.appendChild(view.legacy);
      }
      legacyNodes.forEach(function (entry) { if (entry.parentNode !== view.legacy) view.legacy.appendChild(entry); });
    } else if (view.legacy) { view.legacy.remove(); view.legacy = null; }
    if (typeof options.focusNoteId === 'string') view.focusId = options.focusNoteId;
    render(view);
    requestRefresh(view); emitSummary(view);
    return true;
  }
  // Zmiana zakładki karty otyłości i łącze z werdyktu przełączają tylko `hidden`, czego obserwator strony nie widzi, a linię zasłoniętą
  // `sayLists` pomija. Słuchacz przycisku działa wcześniej, więc widok jest tu już przełączony; bez nowego tekstu nic się nie ogłasza.
  function sayListsAfterClick(view, event) {
    if (event.target && event.target.closest && event.target.closest('.vilda-ko-karta') && current(view)) sayLists(view);
  }
  function mount(host, options) {
    options = options || {};
    var vault = options.vault || w.VildaVault, user, token;
    try { user = vault && vault.getCurrentUser(); token = vault && vault.captureSyncOperationSession(); }
    catch (_) { return null; }
    if (!host || !options.patientId || !user || !vault.isUnlocked() || !w.VildaPatientTreatmentStore) return null;
    var root = node('div', 'vhome-treatment'); root.dataset.treatmentRoot = '';
    if (options.compact) root.classList.add('vpt-compact');
    var view = { host: host, root: root, options: options, vault: vault, userId: user.userId, token: token, loadedSequence: loadedSequence(), patientId: options.patientId,
      disposed: false, phase: 'loading', data: null, readGeneration: 0, pendingRefresh: true, refreshQueued: false, selected: options.selectedEpisodeId || null, restoreHint: null, cancelFocus: null, restoringFocus: false,
      focusId: typeof options.focusNoteId === 'string' ? options.focusNoteId : null,
      legacyNodes: Array.isArray(options.legacyPanels) ? options.legacyPanels.filter(function (entry) { return entry && entry.nodeType === 1; }) : [], renderAbort: new w.AbortController(), ownerAbort: new w.AbortController(), wasConnected: false, scope: null,
      serial: ++chooserSerial, legacy: null, slotsMark: null, slotCheck: null, slotSaid: '', slotArrived: null, gh: ghOption(options.ghTherapy), pendingRender: false, pendingObesity: false, listsTimer: 0, parked: false };
    if (options.compact) options.titleNode?.remove();
    else {
      var toolbar = node('div', 'vpt-toolbar'), toolbarCopy = node('div', 'vpt-toolbar-copy');
      if (options.titleNode && options.titleNode.nodeType === 1 && options.titleNode.tagName === 'H3') toolbarCopy.appendChild(options.titleNode);
      toolbarCopy.appendChild(node('p', 'vpt-meta', 'Rozpoznania, metody leczenia i zapisane kontrole.')); toolbar.appendChild(toolbarCopy);
      view.add = node('button', 'vpt-button vpt-primary', 'Dodaj leczenie'); view.add.type = 'button'; view.add.dataset.treatmentAction = 'new-therapy';
      view.add.addEventListener('click', function () { if (current(view) && view.phase === 'ready') addTherapy(view, view.add); }, { signal: view.ownerAbort.signal });
      addTherapyButton(view, view.add); toolbar.appendChild(view.add); root.appendChild(toolbar);
    }
    view.status = node('p', 'vpt-status'); view.status.hidden = true; root.appendChild(view.status); view.content = node('div', 'vpt-content'); root.appendChild(view.content);
    if (view.legacyNodes.length) {
      var legacy = node('div', 'vpt-legacy'); legacy.setAttribute('aria-label', 'Monitorowanie leczenia');
      view.legacyNodes.forEach(function (entry) { legacy.appendChild(entry); }); root.appendChild(legacy); view.legacy = legacy;
    }
    host.appendChild(root); instances.add(view);
    root.addEventListener('click', function (event) { sayListsAfterClick(view, event); }, { signal: view.ownerAbort.signal });
    observeVault(vault);
    if (!observer && typeof w.MutationObserver === 'function') { observer = new w.MutationObserver(inspect); observer.observe(d.documentElement, { childList: true, subtree: true }); }
    requestRefresh(view);
    return Object.freeze({ refresh: function () { return refresh(view); }, destroy: function () { destroy(view); },
      pauseForRenewal: function (ready) { pauseForRenewal(view, ready); },
      park: function () { return park(view); }, adopt: function (next, nextOptions, moved) { return adopt(view, next, nextOptions, moved); },
      isEditing: function () { return !!(activeEditor && activeEditor.owner === view && !activeEditor.closed) || ghEditing(view); },
      requestClose: function () {
        if (ghEditing(view)) return view.gh.pointsView.requestClose() === true;
        return !activeEditor || activeEditor.owner !== view || closeEditor(activeEditor, false, true);
      },
      focusRecord: function (noteId) {
        if (!current(view) || typeof noteId !== 'string' || activeEditor && activeEditor.owner === view || ghEditing(view)) return false;
        view.focusId = noteId;
        if (view.phase !== 'ready') return true;
        var known = view.data.diagnoses.concat(view.data.episodes, view.data.unsupported).some(function (entry) { return entry.id === noteId; });
        if (!known) { view.focusId = null; return false; }
        render(view); return true;
      },
      getSummary: function () { return summary(view); } });
  }
  lifetimeEvents.forEach(function (name) { d.addEventListener(name, inspect); });
  // The effective GH list changes without a card rebuild: a point saved in the working visit (VildaGhPunkty) and visit
  // transitions. Only the views with a GH entry redraw; an open GH point window or editor defers it.
  function redrawGh() {
    Array.from(instances).forEach(function (view) {
      if (!view.gh || view.phase !== 'ready' || !current(view)) return;
      if (ghEditing(view) || activeEditor && activeEditor.owner === view) { view.pendingRender = true; return; }
      keepGhPlace(view, function () { render(view); });
    });
  }
  // F2 (decyzje właściciela 2026-12-10): przerysowanie po zapisie w otwartej wizycie nie przewija strony — sekcja GH widoczna
  // na ekranie zostaje w tym samym miejscu. Przy wymianie karty z zakładkami przeglądarka przesuwa przewinięcie w trakcie
  // (treść wymieniana nad i pod blokiem z fokusem, przeniesienie tego bloku do nowej karty), a ponieważ strona ma płynne
  // przewijanie (scroll-behavior: smooth), robi to animacją, która rusza dopiero po tym zadaniu — pomiar niżej nie widziałby
  // przesunięcia (telefon, unieważnienie punktu: strona zjeżdżała o 196 px). Na czas przerysowania przewijanie jest więc
  // natychmiastowe (klasa GH_INSTANT_SCROLL na <html>): przesunięcie jest widoczne od razu i wraca w tym samym zadaniu.
  function keepGhPlace(view, draw) { keepPlace(function () { return ghSection(view); }, draw); }
  function keepPlace(find, draw) {
    var section = find(), before = null, root = d.documentElement;
    if (section && section.isConnected) {
      var box = section.getBoundingClientRect();
      if (box.bottom > 0 && box.top < w.innerHeight) before = box.top;
    }
    var instant = before != null && !!root && !root.classList.contains(GH_INSTANT_SCROLL);
    if (instant) root.classList.add(GH_INSTANT_SCROLL);
    try {
      draw();
      if (before == null || find() !== section || !section.isConnected || typeof w.scrollBy !== 'function') return;
      var shift = section.getBoundingClientRect().top - before;
      if (Math.abs(shift) >= 1) w.scrollBy({ top: shift, left: 0, behavior: 'instant' });
    } finally {
      if (instant) root.classList.remove(GH_INSTANT_SCROLL);
    }
  }
  d.addEventListener('vilda:therapy-points-changed', function (event) { if (event && event.detail && event.detail.source === 'gh') redrawGh(); });
  d.addEventListener('vilda:home-encounter-changed', redrawGh);
  // P-OTYLOSC-DO-KARTY, etap 4: karta otyłości (vilda_auth_ui.js) idzie za otwartą wizytą — jej zmiana zmienia żółtą linię i
  // ostrzeżenie o pomiarze, a otwarcie i zamknięcie wizyty także przyciski wpisów, wszystko bez czytania sejfu — i za wpisami oraz
  // zapisem wizyty. Te zdarzenia przychodzą seriami, więc odczyt jest jeden, a karta rysuje się tylko przy innych danych. Otwarty formularz, także okno wpisu tej karty, odkłada rysunek do zamknięcia.
  function obesityBusy(view) {
    return ghEditing(view) || !!(activeEditor && activeEditor.owner === view) || !!d.querySelector('.vdo-dialog');
  }
  function obesityData(view) {
    var api = w.VildaKartaOtylosci, panel = obesityPanel(view);
    if (!api || view.parked || !panel || !current(view)) return;
    api.odswiez(panel, obesityDraw(view, panel));
  }
  // Rysunek karty u gospodarza: miejsce na ekranie i fokus zostają; otwarty formularz go odkłada (false).
  function obesityDraw(view, panel) {
    return function (draw) {
      if (view.disposed || !current(view)) return false;
      if (obesityBusy(view)) { view.pendingObesity = true; return false; }
      var focused = obesityFocus(panel);
      keepPlace(function () { return slotSection(view, OBESITY_MODULE); }, draw);
      if (focused && !panel.contains(d.activeElement)) focused()?.focus({ preventScroll: true });
      return true;
    };
  }
  // Ten sam element po rysunku: zakładka karty albo przycisk przy tym samym wpisie.
  function obesityFocus(panel) {
    var focused = d.activeElement;
    if (!focused || !panel.contains(focused)) return null;
    var tab = focused.getAttribute('data-widok'), entry = focused.closest('[data-entry]')?.getAttribute('data-entry'), text = focused.textContent;
    var label = focused.getAttribute('aria-label'); // dawny wpis bez identyfikatora i przycisk całego wiersza (bez tekstu) rozróżnia nazwa
    if (tab) return function () { return panel.querySelector('.vilda-ko-seg [data-widok="' + tab + '"]'); };
    return function () {
      var row = entry ? Array.from(panel.querySelectorAll('[data-entry]')).find(function (item) { return item.getAttribute('data-entry') === entry; }) : panel;
      return Array.from(row ? row.querySelectorAll('button') : []).find(function (item) { return item.textContent === text && (row !== panel || item.getAttribute('aria-label') === label); });
    };
  }
  function drawPendingObesity(view) {
    if (!view.pendingObesity || obesityBusy(view)) return;
    view.pendingObesity = false; obesityData(view);
  }
  function obesityVisitChanged() {
    Array.from(instances).forEach(function (view) {
      if (view.slotMain) view.slotMain();
      var panel = !view.parked && w.VildaKartaOtylosci && obesityPanel(view);
      if (panel && current(view)) w.VildaKartaOtylosci.przerysuj(panel, obesityDraw(view, panel));
    });
  }
  // patientId — pacjent ze zdarzenia; bez niego każdy.
  function obesityDataChanged(patientId) {
    obesityChanged.add(patientId || '');
    if (obesityTimer) return;
    obesityTimer = w.setTimeout(function () {
      var changed = obesityChanged; obesityTimer = 0; obesityChanged = new Set();
      Array.from(instances).forEach(function (view) { if (changed.has('') || changed.has(view.patientId)) obesityData(view); });
    }, OBESITY_READ_MS);
  }
  d.addEventListener('vilda:home-encounter-changed', obesityVisitChanged);
  // Masa i wzrost w formularzu wizyty: karta porównuje je z wpisem dodanym w tej wizycie.
  function obesityMeasurement(event) {
    var id = event && event.target && event.target.id;
    if (id !== 'weight' && id !== 'height') return;
    if (obesityMeasureTimer) w.clearTimeout(obesityMeasureTimer);
    obesityMeasureTimer = w.setTimeout(function () { obesityMeasureTimer = 0; obesityVisitChanged(); }, OBESITY_MEASURE_MS);
  }
  d.addEventListener('input', obesityMeasurement);
  d.addEventListener('change', obesityMeasurement);
  d.addEventListener('vilda:sync-merged', function () { obesityDataChanged(); });
  d.addEventListener('vilda:therapy-points-changed', function (event) {
    if (event && event.detail && event.detail.source === 'obesity-dziennik') obesityDataChanged();
  });
  // The opened-from-chooser state belongs to one patient.
  function forgetGhOpened(event) {
    var detail = event && event.detail;
    if (event.type === 'vilda:patient-loaded' && detail && detail.source === 'save') return;
    var keep = event.type === 'vilda:patient-loaded' && detail && detail.patientId ? String(detail.patientId) : null;
    [ghOpened, slotOpened, slotReloads, listsSaid].forEach(function (map) { Array.from(map.keys()).forEach(function (id) { if (id !== keep) map.delete(id); }); });
    if (ghJump && ghJump.patientId !== keep) ghJump = null;
  }
  d.addEventListener('vilda:patient-loaded', forgetGhOpened);
  d.addEventListener('vilda:user-state-cleared', forgetGhOpened);
  w.addEventListener('vilda:user-state-cleared', forgetGhOpened);
  // Skok z Notatek: przed obsługą kliknięcia w vilda_auth_ui.js (otwiera „Leczenie”, a po chwili „Wpisy” karty). Karta jeszcze
  // niezamontowana albo w trakcie wczytywania weźmie skok przy pierwszym rysowaniu (takeObesityJump).
  d.addEventListener('click', function (event) {
    var link = event.target && typeof event.target.closest === 'function' ? event.target.closest('.vilda-ob-dz-notes-link button') : null;
    var card = link && link.closest('.vilda-auth-patient-card');
    if (!card) return;
    obesityJump = { card: card, until: Date.now() + 5000 }; obesityReveal = obesityJump;
    Array.from(instances).forEach(function (view) { if (obesityJump && !view.parked && view.root.isConnected && card.contains(view.root) && !ghEditing(view)) render(view); });
  }, true);
  // Karta w sekcji nie ma własnego pudełka (display: contents), więc vilda_auth_ui.js nie ma jej do czego przewinąć: po fokusie
  // na „Wpisy”, którym kończy skok, sekcja przewija się tu. Gdy okno jest za niskie na nagłówek i „Wpisy” — do samych „Wpisów”.
  function revealEntries(target) {
    var section = target.closest('.vpt-slot'); if (!section) return;
    scrollToSection(section);
    if (visible(target)) return;
    var box = dialogScroller(target);
    if (box) scrollBoxTo(box, target); else target.scrollIntoView({ block: 'center', behavior: 'instant' });
  }
  d.addEventListener('focusin', function (event) {
    var jump = obesityReveal, target = event.target;
    if (!jump) return;
    if (Date.now() > jump.until) { obesityReveal = null; return; }
    if (!jump.card.contains(target) || !target.matches('.vilda-ko-seg [data-widok="wpisy"], .vdo-title')) return;
    // W trakcie wczytywania dokumentacji skok wraca jeszcze raz przy pierwszym rysowaniu gotowej treści (render).
    var loading = Array.from(instances).some(function (view) { return view.phase === 'loading' && view.root.contains(target); });
    obesityReveal = loading ? { card: jump.card, until: jump.until, target: target } : null;
    revealEntries(target);
  });
  // 5a (E5 9): skok do punktu leczenia — Karta pacjenta w Gabinecie pokaże „Punkty leczenia” z podświetlonym wierszem punktu.
  // Wołający otwiera potem Kartę na sekcji „Leczenie” (VildaHomeGabinet.openOverview('treatment') albo otwarcie pacjenta).
  function showGhPoint(patientId, pointId) {
    if (typeof patientId !== 'string' || !patientId || pointId == null || String(pointId) === '') return false;
    ghJump = { patientId: patientId, pointId: String(pointId), until: Date.now() + GH_JUMP_MS };
    redrawGh();
    return true;
  }
  // 5a (E5 3): „Otwórz Kartę pacjenta” z belki GH w DocPro — Karta w Gabinecie na „Punktach leczenia”, bez wskazania wiersza.
  function showGhPoints(patientId) {
    if (typeof patientId !== 'string' || !patientId) return false;
    ghJump = { patientId: patientId, tab: true, until: Date.now() + GH_JUMP_MS };
    redrawGh();
    return true;
  }
  // 5a (E5 8): „Dodaj punkt wsteczny” w Karcie z pomiarem { lata, miesiace, wzrost, masa, wiekKostny } (wiersz Startu).
  // 5a, poprawka D (5A13 4): source — { wiersz, visitId } (kliknięty wiersz karty „Zaawansowane obliczenia wzrostowe”, element
  // tylko w pamięci, i wizyta kliknięcia); Karta usunie ten wiersz po udanym zapisie punktu. Bez elementu — jak dotąd.
  function addGhRetroPoint(patientId, measurement, source) {
    if (typeof patientId !== 'string' || !patientId || Object(measurement) !== measurement) return false;
    var m = {};
    ['lata', 'miesiace', 'wzrost', 'masa', 'wiekKostny'].forEach(function (k) { m[k] = measurement[k] == null ? '' : String(measurement[k]); });
    ghJump = { patientId: patientId, measurement: Object.freeze(m), until: Date.now() + GH_JUMP_MS };
    if (source && source.wiersz && source.wiersz.nodeType === 1) {
      ghJump.zrodlo = Object.freeze({ wiersz: source.wiersz, visitId: source.visitId == null ? '' : String(source.visitId) });
    }
    redrawGh();
    return true;
  }
  w.VildaPatientTreatment = Object.freeze({ mount: mount, describeGh: describeGh, showGhPoint: showGhPoint, showGhPoints: showGhPoints,
    addGhRetroPoint: addGhRetroPoint,
    modules: Object.freeze(therapyModules.map(function (entry) { return Object.freeze({ id: entry.id, name: entry.name }); })) });
})(typeof window !== 'undefined' ? window : null);
