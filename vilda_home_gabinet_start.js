/* Read-only landing for the isolated doctor's workspace. The shadow host keeps
 * search and calculator fields outside native visit collectors and autosave. */
(function (w) {
  'use strict';
  if (w.__VILDA_HOME_WORKSPACE_PREVIEW__ !== true || w.__VILDA_HOME_GABINET_PREVIEW__ !== true || w.VildaHomeGabinetStart) return;
  const doc = w.document;
  const watched = new WeakSet();
  const surfaces = new WeakMap();
  let active = null;
  let recentSession = null;

  function clearRecentSession() {
    if (!recentSession) return;
    recentSession.directory = recentSession.ranked = recentSession.preview = null;
    recentSession = null;
  }

  function sessionRecents(vault, session) {
    if (recentSession?.vault === vault) {
      try { vault.assertSyncOperationSession(recentSession.session); return recentSession; } catch (_) {}
    }
    clearRecentSession();
    recentSession = {vault, session, preview:null, directory:null, ranked:null, revision:0, indexCleared:false, seenChanges:new Set()};
    return recentSession;
  }

  function invalidateDirectory() {
    // Replace the snapshot; reads that are still in flight cannot publish after requestRefresh.
    recentSession.directory = recentSession.ranked = null;
    recentSession.revision++;
  }

  // P-OSTATNIO-PRZYJECI: the tiles come from the directory, so every change only
  // needs a new directory read. The tiles stay in view until that read replaces
  // them; only a confirmed deletion of a named patient removes a tile at once.
  function invalidateRecents(patientId, removed = false) {
    if (!recentSession) return;
    invalidateDirectory();
    if (removed && patientId && recentSession.preview?.some(row => row.id === patientId)) {
      recentSession.preview = recentSession.preview.filter(row => row.id !== patientId);
      active?.showRecentPreview();
    }
    active?.requestRefresh();
  }
  function noteChanged() {
    if (!recentSession) return;
    // A profile revision is stored as a patient note. It can change the name
    // used by search and on a tile, without changing the card's save time.
    invalidateDirectory();
    active?.requestRefresh();
  }
  function merged() { invalidateRecents(); }
  doc.addEventListener('vilda:sync-merged', merged);
  doc.addEventListener('vilda:patient-profile-changed', noteChanged);
  doc.addEventListener('vildaProAccessChanged', () => {
    if (w.VildaProAccess?.hasAccess()) return;
    clearRecentSession();
    active?.destroy();
  });
  function seenChange(signal) {
    if (!signal?.changeId) return false;
    const seen = recentSession.seenChanges;
    if (seen.has(signal.changeId)) return true;
    seen.add(signal.changeId);
    // Hook, BroadcastChannel and storage may deliver the same mutation.
    if (seen.size > 64) seen.delete(seen.values().next().value);
    return false;
  }
  function changedElsewhere(signal) {
    if (!recentSession || seenChange(signal)) return;
    if (signal?.type === 'note-changed') {
      if (signal.action === 'recount') { active?.requestReminderRefresh(); return; }
      if (['save','delete'].includes(signal.action)) { noteChanged(); return; }
    }
    // Signals from other documents carry no patient ID. A deleted patient's tile
    // leaves with the next directory read, which also guards a click on it.
    invalidateRecents();
  }
  w.addEventListener('storage', event => {
    if (!recentSession || event.key !== 'vilda-note-changed-ping-v1') return;
    let signal;
    try { signal = JSON.parse(event.newValue); } catch (_) {}
    changedElsewhere(signal);
  });
  // Sync may run in the shell. The vault also broadcasts anonymous changes
  // between same-origin documents when localStorage delivery is unavailable.
  const shellDocument = w.frameElement?.classList.contains('app-pane') ? w.parent.document : null;
  const hostWindow = shellDocument ? w.parent : w;
  let changes, leftWindow = false;

  function oldVault(win) {
    try { return win?.VildaVault && typeof win.VildaVault.onPatientDirectoryChanged !== 'function'; }
    catch (_) { return true; }
  }
  function canReuseDirectory(vault) {
    if (!changes || !vault.onPatientDirectoryChanged || !vault.onPatientSaved ||
        !vault.onPatientDeleted || !vault.onPatientNoteChanged) return false;
    if (!shellDocument) return true;
    return !oldVault(hostWindow) && !Array.from(shellDocument.querySelectorAll('iframe.app-pane'))
      .some(pane => oldVault(pane.contentWindow));
  }
  function paneLoaded(event) {
    if (event.target.matches?.('iframe.app-pane') && oldVault(event.target.contentWindow)) merged();
  }
  function leftDocument() {
    // Moving focus between controls and frames in this tab keeps document focus.
    w.setTimeout(() => { if (!(shellDocument || doc).hasFocus()) leftWindow = true; },0);
  }
  function returned() {
    if (!leftWindow) return;
    leftWindow = false;
    // A different browser tab/window may still run an older cached application.
    // Read the directory again in the background; the tiles stay in view.
    invalidateRecents();
  }
  doc.addEventListener('visibilitychange', () => { if (doc.hidden) leftWindow = true; else returned(); });
  function watchDocuments() {
    shellDocument?.addEventListener('vilda:sync-merged', merged);
    shellDocument?.addEventListener('vilda:patient-profile-changed', noteChanged);
    shellDocument?.addEventListener('load', paneLoaded, true);
    hostWindow.addEventListener('blur', leftDocument);
    hostWindow.addEventListener('focus', returned);
    if (!changes && typeof w.BroadcastChannel === 'function') {
      try {
        changes = new w.BroadcastChannel('vilda-notes');
        changes.onmessage = event => changedElsewhere(event.data);
      } catch (_) {}
    }
  }
  watchDocuments();
  w.addEventListener('pagehide', () => {
    shellDocument?.removeEventListener('vilda:sync-merged', merged);
    shellDocument?.removeEventListener('vilda:patient-profile-changed', noteChanged);
    shellDocument?.removeEventListener('load', paneLoaded, true);
    hostWindow.removeEventListener('blur', leftDocument);
    hostWindow.removeEventListener('focus', returned);
    changes?.close(); changes = null;
  });
  w.addEventListener('pageshow', event => {
    if (!event.persisted) return;
    watchDocuments();
    leftWindow = false;
    // A frozen document can miss mutations, including a deletion or a merge.
    invalidateRecents();
  });

  function element(tag, className, text) {
    const node = doc.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function civilDay(now) {
    return [now.getFullYear(), String(now.getMonth() + 1).padStart(2,'0'), String(now.getDate()).padStart(2,'0')].join('-');
  }

  function dateLabel(iso) {
    return /^\d{4}-\d{2}-\d{2}$/.test(iso || '') ? iso.split('-').reverse().join('.') : '';
  }

  function ageLabel(dob, day) {
    if (!dateLabel(dob) || dob > day) return '';
    const [y,m,d] = dob.split('-').map(Number), [ey,em,ed] = day.split('-').map(Number);
    const months = (ey - y) * 12 + em - m - Number(ed < d);
    const years = Math.floor(months / 12);
    if (!years) return months + ' mies.';
    const label = years === 1 ? 'rok' : years % 10 >= 2 && years % 10 <= 4 && !(years % 100 >= 12 && years % 100 <= 14) ? 'lata' : 'lat';
    return years + ' ' + label + (years < 18 && months % 12 ? ' ' + months % 12 + ' mies.' : '');
  }

  // P-PACJENCI-KAFEL: the day of a card's last save as said aloud: today,
  // yesterday, a few days ago, and from a week on the date itself.
  function relativeDay(date, day) {
    if (!dateLabel(date) || !dateLabel(day)) return '';
    const utc = iso => Date.UTC(+iso.slice(0,4), +iso.slice(5,7) - 1, +iso.slice(8,10));
    const days = Math.round((utc(day) - utc(date)) / 864e5);
    return days === 0 ? 'dziś' : days === 1 ? 'wczoraj' : days > 1 && days < 7 ? days + ' dni temu' : dateLabel(date);
  }

  function normalized(text) {
    return String(text || '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pl').replace(/ł/g,'l').trim();
  }

  function patientRow(record) {
    const header = record.header || {};
    const name = header.name || [header.lastName, header.firstName].filter(Boolean).join(' ') || 'Pacjent bez nazwiska';
    const dob = header.dobISO || '';
    const visitName = header.visitHeaderName || '';
    return {id: record.patientId, name, visitName, dob, sex: header.sex === 'F' ? 'F' : '', saved:record.lastSavedAtISO, count:record.snapshotCount, query: normalized([name, header.firstName, header.lastName, visitName, dob, dateLabel(dob)].filter(Boolean).join(' '))};
  }

  function initials(name) {
    const words = name.trim().split(/\s+/);
    return [words[0], ...(words.length > 1 ? [words[words.length - 1]] : [])].map(word => Array.from(word)[0]).join('');
  }

  const paths = {
    chevron: '<path d="m9 5 7 7-7 7"/>',
    clipboard: '<rect x="5" y="5" width="14" height="16" rx="2"/><rect x="8" y="2.5" width="8" height="5" rx="1.5"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 11h18"/>',
    search: '<circle cx="10.5" cy="10.5" r="6.7"/><path d="m16 16 5 5"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    pencil: '<path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4"/>',
    eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>',
    draft: '<path d="M14 3H6.5A1.5 1.5 0 0 0 5 4.5v15A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5V8zM14 3v5h5M8.5 13h7m-7 4h4.5"/>',
    phone: '<path d="M5.5 3.5h3l1.5 4-2 1.5a11 11 0 0 0 7 7l1.5-2 4 1.5v3a1.5 1.5 0 0 1-1.5 1.5A16.5 16.5 0 0 1 4 5a1.5 1.5 0 0 1 1.5-1.5z"/>',
    flask: '<path d="M9 3h6m-5 0v6l-5 9.5A1.5 1.5 0 0 0 6.3 21h11.4a1.5 1.5 0 0 0 1.3-2.5L14 9V3M7.5 15h9"/>',
    bell: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15zm4 4a2 2 0 0 0 4 0"/>'
  };

  function icon(key) {
    return '<svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">' + paths[key] + '</svg>';
  }

  const entries = [
    {
      action: 'office', title: 'Gabinet',
      description: 'Wyszukaj pacjenta i prowadź wizyty.',
      drawing: '<path d="M7 4.5v2.8a5.5 5.5 0 0 0 11 0V4.5m-11 0h1.6m7.8 0H18M12.5 13v3.9a5.8 5.8 0 0 0 11.6 0v-2.3"/><circle cx="24.1" cy="12" r="2.4"/>'
    },
    {
      action: 'new', title: 'Nowy pacjent',
      description: 'Załóż kartotekę pacjenta.',
      drawing: '<circle cx="12" cy="9" r="4.2"/><path d="M4.5 23v-2c0-3 3.4-5.5 7.5-5.5 1.2 0 2.4.2 3.5.7M21.5 15.2v9m-4.5-4.5h9"/>'
    },
    {
      action: 'rapid', title: 'Szybka ścieżka',
      description: 'Wpisz pomiary w Analizie i zapisz pacjenta.',
      drawing: '<path d="M3.5 9.5h6m-7.3 5h5.4m-3 5h3m5-15v18.7h14.6m-11.8-7.4 3.6-4.6 3.3 2 4.3-5.3"/>'
    },
    {
      action: 'quick', title: 'Szybkie obliczenie',
      description: 'Sprawdź wyniki bez zakładania kartoteki.',
      drawing: '<rect x="6.5" y="3" width="16" height="22" rx="2.5"/><path d="M10.1 7h8.8v4.1h-8.8zM10.6 15.4h2.2m3.7 0h2.2m-8.1 4.7h2.2m3.7 0h2.2"/>'
    }
  ];

  function card(entry) {
    return '<button class="vgs-launch-tile" type="button" data-entry="' + entry.action +
      '" aria-labelledby="vgs-title-' + entry.action + '" aria-describedby="vgs-detail-' + entry.action + '">' +
      '<span class="vgs-launch-symbol" aria-hidden="true"><svg viewBox="0 0 30 28" width="30" height="28" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' +
      entry.drawing + '</svg></span><span class="vgs-launch-name" id="vgs-title-' + entry.action + '">' +
      entry.title + '</span><span class="vgs-launch-detail" id="vgs-detail-' + entry.action + '">' + entry.description + '</span></button>';
  }

  function quickForm() {
    return '<form class="vgs-quick-form"><div class="vgs-dialog-head"><div><h2 id="vgs-quick-title">Szybkie obliczenie</h2><p>Obliczenie poza kartoteką pacjenta</p></div><button type="button" class="vgs-close" data-dismiss aria-label="Zamknij">×</button></div>' +
      '<div class="vgs-dialog-body"><div class="vgs-fields"><label>Wiek w latach<input name="years" type="number" inputmode="numeric" min="0" max="130" step="1" required></label>' +
      '<label>Miesiące <small>opcjonalnie</small><input name="months" type="number" inputmode="numeric" min="0" max="11" step="1" placeholder="0–11"></label>' +
      '<label>Płeć<select name="sex" required><option value="">Wybierz</option><option value="F">Żeńska</option><option value="M">Męska</option></select></label>' +
      '<label data-reference hidden>Siatka referencyjna<select name="reference"><option value="OLAF">OLA / OLAF</option><option value="Palczewska">Palczewska</option></select></label>' +
      '<label>Masa ciała <small>kg</small><input name="mass" inputmode="decimal" maxlength="10"></label>' +
      '<label>Wzrost <small>cm</small><input name="height" inputmode="decimal" maxlength="10"></label></div>' +
      '<p class="vgs-hint" data-partial hidden>Możesz podać sam wzrost lub samą masę ciała.</p><p role="status" class="vgs-hint" data-message></p>' +
      '<div class="vgs-output" tabindex="-1" hidden></div></div><div class="vgs-dialog-footer"><button type="button" data-dismiss>Zamknij</button><button class="vgs-primary" type="submit">Oblicz</button></div></form>';
  }

  function fitQuickViewport(dialog) {
    const frame = w.frameElement;
    const host = frame ? w.parent : w;
    const viewport = host.visualViewport;
    if (!viewport) return;
    const body = dialog.querySelector('.vgs-dialog-body');
    const scrollAtOpen = host.scrollY;
    const listeners = new AbortController();
    const options = {passive:true, signal:listeners.signal};
    let pending = 0;
    function fit() {
      pending = 0;
      if (!dialog.open) return;
      const frameTop = frame ? frame.getBoundingClientRect().top : 0;
      const zoomed = viewport.scale !== 1;
      dialog.classList.toggle('vgs-user-zoom', zoomed);
      // The shell header stays above the modal even when iOS pans the page to the caret.
      const pan = frame ? host.scrollY - scrollAtOpen : 0;
      // When the user pinches, size to the magnified view and let the browser pan it freely.
      const top = zoomed ? 0 : Math.max(0, viewport.offsetTop + pan, viewport.offsetTop - frameTop);
      const bottom = Math.min(w.innerHeight, viewport.height + (zoomed ? -Math.max(0, frameTop) : viewport.offsetTop - frameTop));
      dialog.style.setProperty('--vgs-visible-top', top + 'px');
      dialog.style.setProperty('--vgs-visible-bottom', bottom + 'px');
      if (zoomed) return;
      const field = dialog.getRootNode().activeElement;
      if (!body.contains(field) || !field.matches('input, select')) return;
      const area = body.getBoundingClientRect(), rect = field.getBoundingClientRect();
      // Reserve the focus ring when there is room. WebKit rounds scrollTop
      // to whole pixels, so a fractional correction can leave the field clipped.
      const gap = Math.max(0, Math.min(5, Math.floor((area.height - rect.height) / 2)));
      if (rect.top < area.top + gap) body.scrollTop -= Math.ceil(area.top + gap - rect.top);
      else if (rect.bottom > area.bottom - gap) body.scrollTop += Math.ceil(rect.bottom - area.bottom + gap);
    }
    function schedule() {
      if (!pending) pending = w.requestAnimationFrame(fit);
    }
    function stop() {
      listeners.abort();
      w.cancelAnimationFrame(pending);
      dialog.classList.remove('vgs-user-zoom');
      dialog.style.removeProperty('--vgs-visible-top');
      dialog.style.removeProperty('--vgs-visible-bottom');
    }
    viewport.addEventListener('resize', schedule, options);
    viewport.addEventListener('scroll', schedule, options);
    if (frame) host.addEventListener('scroll', schedule, options);
    w.addEventListener('resize', schedule, options);
    w.addEventListener('pagehide', event => { if (!event.persisted) stop(); }, options);
    body.addEventListener('focusin', schedule, options);
    fit();
    return stop;
  }

  function bindQuick(dialog, current) {
    const form = dialog.querySelector('form'), fields = form.elements;
    const output = form.querySelector('.vgs-output'), message = form.querySelector('[data-message]');
    let generation = 0;
    function update() {
      generation++;
      const child = fields.years.value !== '' && fields.years.validity.valid && Number(fields.years.value) < 18;
      form.querySelector('[data-reference]').hidden = !child;
      fields.reference.disabled = !child;
      form.querySelector('[data-partial]').hidden = !child;
      output.hidden = true;
      message.textContent = '';
    }
    for (const button of form.querySelectorAll('[data-dismiss]')) button.onclick = () => dialog.close();
    form.oninput = update;
    form.onchange = update;
    form.onsubmit = async event => {
      event.preventDefault();
      const request = ++generation;
      const input = Object.fromEntries(new FormData(form));
      try {
        if (Number(input.years) >= 18 && w.VildaPatientReportLoader?.ensure) await w.VildaPatientReportLoader.ensure();
        if (request !== generation || !dialog.open || !current()) return;
        const result = w.VildaHomeGabinetQuick.calculate(input);
        message.textContent = result.message || '';
        output.replaceChildren();
        output.hidden = !result.rows.length;
        if (result.errorField) fields.namedItem(result.errorField)?.focus();
        if (output.hidden) return;
        const values = element('dl');
        for (const row of result.rows) {
          const item = element('div'), value = element('dd');
          if (['normal','warn','danger'].includes(row.tone)) item.dataset.tone = row.tone;
          value.append(element('strong','',row.value));
          if (row.detail) value.append(element('small','',row.detail));
          item.append(element('dt','',row.label),value);
          values.append(item);
        }
        output.append(element('h3','','Wyniki'),values);
        output.focus();
      } catch (_) {
        if (request === generation && dialog.open && current()) message.textContent = 'Nie udało się wczytać kalkulatora. Spróbuj ponownie.';
      }
    };
    let stopViewport;
    dialog.onclose = () => {
      if (dialog.open) return;
      stopViewport?.();
      form.reset(); update(); output.replaceChildren();
    };
    update();
    return () => {
      stopViewport?.();
      dialog.showModal();
      dialog.querySelector('.vgs-dialog-body').scrollTop = 0;
      if (w.matchMedia('(max-width: 640px), (any-pointer: coarse)').matches) stopViewport = fitQuickViewport(dialog);
    };
  }

  // The Terminarz uses these five categories for patient appointments.
  const appointmentCategories = new Set(['followup','observation','treatment','wynik-badania','procedura']);
  function isAppointment(entry) {
    return entry && appointmentCategories.has(entry.category) &&
      (entry.careContext?.role === 'calendar' || entry.reminderContext?.kind !== 'reminder');
  }
  const sections = {
    reminders: {name: 'Przypomnienia', empty: 'Brak przypomnień na dziś i zaległych.'},
    care: {name: 'Plany opieki', empty: 'Brak otwartych planów opieki.'}
  };
  const relatedPreviewRows = 2, mobileReminderRows = 3, mobilePlanRows = 3;
  // The Terminarz marks a visit as done or as a no-show; a no-show wins, as there.
  function visitStatus(entry) {
    return entry.noShowAtISO ? 'noshow' : entry.completedAtISO ? 'done' : '';
  }
  const visitStatusLabels = {done:'wykonana', noshow:'nie zgłosił się'};
  const visibleAppointmentRows = 3;
  const visibleRecentPatients = 3;
  // P-OSTATNIO-PRZYJECI-6: a second row is drawn only where the tile has room for all of it.
  const maxRecentPatients = 6;
  const searchBatchSize = 24;
  const refreshDelay = 75;

  function sectionHeading(key, name, id, showCount = true) {
    const label = id + '-label';
    return '<div class="vgs-heading-row"><h2 id="' + id + '" aria-labelledby="' + label +
      '"><button type="button" class="vgs-section-link" data-all="' + key + '" aria-labelledby="' + label +
      '"><span id="' + label + '">' + name + '</span>' + icon('chevron') +
      (showCount ? '<span class="vgs-count" id="' + id + '-count" hidden></span>' : '') + '</button></h2></div>';
  }

  function relatedCard(key) {
    return '<section class="vgs-box vgs-related vgs-' + key + '" aria-labelledby="vgs-' + key + '-title-label">' +
      sectionHeading(key,sections[key].name,'vgs-' + key + '-title') + '<div class="vgs-related-body" aria-live="polite"></div>' +
      (key === 'reminders' ? '<p class="vgs-sr vgs-rem-live" role="status"></p>' : '') + '</section>';
  }

  // P-PRZYPOMNIENIA-KAFEL: the kind of a reminder, as the Reminders dialog names it.
  const reminderKinds = {
    'reminder-task': ['clipboard','Sprawa do wykonania'], 'reminder-contact': ['phone','Kontakt z pacjentem'],
    'reminder-exam': ['flask','Organizacja badania'], 'wynik-badania': ['flask','Oczekujący wynik'],
    followup: ['calendar','Kontrola / wizyta'], observation: ['calendar','Obserwacja'], treatment: ['calendar','Leczenie'],
    procedura: ['calendar','Procedura'], duty: ['calendar','Dyżur'], clinic: ['calendar','Poradnia'], 'clinic-nfz': ['calendar','Poradnia NFZ']
  };
  function reminderRows(groups, day) {
    const rows = [];
    for (const group of groups) {
      for (const note of group.notes || []) {
        const due = String(note.dueDateISO || '').slice(0,10);
        if (!dateLabel(due) || due > day || note.category === 'absence' || note.careContext?.role === 'decision' ||
            due === day && !group.isActivity && isAppointment(note)) continue;
        const late = Math.round((Date.parse(day) - Date.parse(due)) / 86400000);
        const [kindIcon, kindLabel] = reminderKinds[note.category] || ['bell','Inne'];
        rows.push({patientId: group.patientId, name: group.patientName || (group.isActivity ? 'Aktywność' : 'Osoba spoza kartoteki'),
          global: group.isActivity || group.isExternal, title: note.title || 'Przypomnienie',
          context: {section:'reminders', noteId:note.id}, noteId: note.id, category: note.category, dueISO: note.dueDateISO,
          due, time:note.dueTime || '', late, kindIcon, kindLabel,
          status: late ? late === 1 ? '1 dzień po terminie' : late + ' dni po terminie' : 'Dziś',
          tone: late ? 'overdue' : 'today'});
      }
    }
    return rows.sort((a,b) => a.due.localeCompare(b.due) || a.time.localeCompare(b.time));
  }
  // P-PRZYPOMNIENIA-KAFEL: the tile offers the quick actions of the Reminders
  // dialog's menu. Clinic hours and duties are not marked as done there, and a
  // duty is not moved. An awaited result is entered in the dialog, so its
  // check mark opens the dialog on that reminder.
  const remindersNotDone = new Set(['duty','clinic','clinic-nfz']);
  function reminderActions(category) {
    return {done: !remindersNotDone.has(category), snooze: category !== 'duty', inDialog: category === 'wynik-badania'};
  }
  function addDays(day, count) {
    const [year, month, date] = day.split('-').map(Number);
    return civilDay(new Date(year, month - 1, date + count));
  }
  const undoDelay = 8000;

  // P-PRZYPOMNIENIA-STAN: the calendar reader names the patients that one read
  // skipped because their record header could not be opened. The list exists
  // only on the array the reader returned, so read it before copying rows.
  function unreadableCount(rows) {
    return Array.isArray(rows && rows.unreadablePatientIds) ? rows.unreadablePatientIds.length : 0;
  }
  function unreadableText(count) {
    // A non-breaking space keeps the number with its noun.
    return 'Nie udało się odczytać przypomnień ' + count + '\u00a0' + (count === 1 ? 'pacjenta' : 'pacjentów') + '.';
  }

  // P-PLANY-KAFEL: every open plan with the next step, its date and the progress,
  // as the plan list shows them.
  function planRows(plans) {
    const rows = [];
    for (const plan of plans) {
      const status = plan.careContext?.version === 2 ? plan.careContext.status : plan.status;
      if (status !== 'active') continue;
      const summary = w.VildaCarePlans?.describeSummary(plan), progress = summary?.progress;
      rows.push({patientId:plan.patientId, name:plan.patientName, title:plan.title || 'Plan opieki',
        context:{section:'care',planId:plan.id}, kind:summary?.stateKind || 'planned', status:summary?.stateLabel || 'Otwarty',
        needs:!!summary?.needsAction, next:summary?.nextText || '', due:summary?.dueDateISO || '', late:summary?.lateDays || 0,
        done:progress?.done || 0, steps:progress?.total || 0, resolved:progress?.label || 'zakończonych', order:plan.createdAtISO || ''});
    }
    return rows;
  }
  // Plans to act on come first: today, then overdue from the most recent (owner
  // decision 2026-12-09, as in the Reminders tile), then the rest of the group by
  // date. The other plans follow from the nearest date; a plan with no date is last.
  function planGroups(rows, day) {
    const dated = row => Boolean(row.due) && row.due <= day;
    const byDate = (a,b) => (a.due || '9999').localeCompare(b.due || '9999') || b.order.localeCompare(a.order);
    const needs = rows.filter(row => row.needs).sort((a,b) => dated(b) - dated(a) || (dated(a) ? a.late - b.late || b.order.localeCompare(a.order) : byDate(a,b)));
    return [needs, rows.filter(row => !row.needs).sort(byDate)];
  }

  function landingSurface(host) {
    const existing = surfaces.get(host);
    if (existing) return existing;
    const scope = element('div','vhome-gabinet-start');
    const root = scope.attachShadow({mode:'open'});
    const stylesheet = doc.querySelector('link[href*="vilda_home_gabinet_start.css"]')?.cloneNode(false);
    if (stylesheet) {
      // A stylesheet inside a shadow root does not block the first paint.
      scope.hidden = true;
      const reveal = () => { scope.hidden = false; };
      stylesheet.addEventListener('load',reveal,{once:true});
      stylesheet.addEventListener('error',reveal,{once:true});
      root.append(stylesheet);
    }
    host.replaceChildren(scope);
    surfaces.set(host,scope);
    return scope;
  }

  function mount(host, options) {
    if (active) active.destroy();
    const vault = w.VildaVault;
    if (!host || !vault?.isUnlocked() || !w.VildaProAccess?.hasAccess() || !w.VildaAuthUI?.isBootReady() || !vault.getCurrentUser()?.userId) return null;
    const session = vault.captureSyncOperationSession();
    const scope = landingSurface(host);
    const root = scope.shadowRoot;
    const launcher = element('section','vgs-start vgs-launch');
    launcher.setAttribute('aria-labelledby','vgs-launch-title');
    launcher.innerHTML = '<div class="vgs-heading"><h1 id="vgs-launch-title">Rozpocznij pracę</h1><div class="vgs-date">' + icon('calendar') + '<time></time></div></div>' +
      '<section class="vgs-open-card" aria-labelledby="vgs-open-kicker vgs-open-name" hidden></section>' +
      '<div class="vgs-launch-tiles">' + entries.map(card).join('') + '</div><p class="vgs-launch-status" role="status"></p>';
    const page = element('section','vgs-start vgs-office');
    let day = civilDay(new Date());
    page.innerHTML = '<div class="vgs-heading"><h1 tabindex="-1">Gabinet</h1><div class="vgs-heading-actions"><div class="vgs-date">' +
      '<time><span class="vgs-date-long"></span><span class="vgs-date-short"></span></time></div></div></div><div class="vgs-office-grid">' +
      '<section class="vgs-box vgs-search" aria-labelledby="vgs-search-title-label">' + sectionHeading('patients','Pacjenci','vgs-search-title',false) +
      '<div class="vgs-controls"><label class="vgs-search-field">' + icon('search') + '<input type="search" id="vgs-query" autocomplete="off" aria-label="Szukaj pacjenta po nazwisku, imieniu lub dacie urodzenia" aria-controls="vgs-results" placeholder="Szukaj pacjenta"></label>' +
      '<button type="button" class="vgs-list-toggle" aria-controls="vgs-results" aria-expanded="false" aria-label="Lista pacjentów">Lista</button>' +
      '<div class="vgs-results" id="vgs-results" role="region" aria-label="Wyniki wyszukiwania pacjentów" hidden></div></div>' +
      '<div class="vgs-feedback" role="status"></div><section class="vgs-working" aria-label="Rozpoczęta wizyta" hidden></section>' +
      '<div class="vgs-recent"><h3>Ostatnio przyjęci</h3><ul></ul></div></section>' +
      '<section class="vgs-box vgs-schedule" aria-labelledby="vgs-schedule-title-label">' + sectionHeading('schedule','Dzisiejsze wizyty','vgs-schedule-title') +
      '<div class="vgs-schedule-body" aria-live="polite"></div></section>' + relatedCard('reminders') + relatedCard('care') + '</div>';
    const dialog = element('dialog','vgs-dialog');
    dialog.setAttribute('aria-labelledby','vgs-quick-title');
    dialog.innerHTML = quickForm();
    root.append(launcher,page,dialog);
    const get = s => root.querySelector(s);
    const query = get('#vgs-query'), results = get('#vgs-results'), toggle = get('.vgs-list-toggle');
    const searchList = element('div');
    searchList.setAttribute('role','list');
    let searchState = null;
    const feedback = get('.vgs-feedback'), schedule = get('.vgs-schedule-body');
    const recent = get('.vgs-recent'), recentList = recent.querySelector('ul');
    const recentCache = sessionRecents(vault,session);
    let displayedRecents, displayedDay, directoryReady, directoryRevision;
    const events = new AbortController(), listen = {signal:events.signal};
    const pane = w.frameElement?.matches('iframe.app-pane') ? w.frameElement : null;
    let sequence = 0, busy = false, destroyed = false, patients = new Map(), reader = null, indexReader = null, midnight;
    let reading = null, refreshTask = null, refreshPending = null, refreshTimer = 0, suspended = false;
    let directoryError = false, quickPending = false;
    // P-PRZYPOMNIENIA-WIDOK: confirmations shown in place of reminder rows.
    const slots = new Set();
    let deferredReminders = null, settleTimer = 0, lastTilePress = 0, keyboardIntent = false;
    const unlocked = new WeakMap();
    let view = options.initialView === 'office' ? 'office' : 'launch';
    let handle = null;
    const launchStatus = get('.vgs-launch-status');
    function current() {
      if (destroyed || !scope.isConnected || w.VildaVault !== vault || !w.VildaProAccess?.hasAccess() || !w.VildaAuthUI?.isBootReady()) return false;
      try { vault.assertSyncOperationSession(session); return true; } catch (_) { return false; }
    }
    // P-START-PUSTY: an action on a landing whose vault session has ended
    // discards it, and options.onDestroy lets the owner mount a current one.
    function live() {
      if (current()) return true;
      destroy();
      return false;
    }
    function visible() { return !suspended && !doc.hidden && !host.hidden && (!pane || pane.isConnected && !pane.hidden); }
    function officeVisible() { return view === 'office' && visible(); }
    function closeSearch() {
      results.hidden = true;
      toggle.setAttribute('aria-expanded','false');
      searchState = null;
      searchList.replaceChildren();
      results.replaceChildren();
    }
    async function select(record, mode, context) {
      if (busy || !live()) return;
      const request = sequence;
      closeSearch();
      busy = true;
      try {
        if (directoryRevision !== recentCache.revision || !patients.has(record.id)) {
          // A mutation may have arrived between painting the button and clicking it.
          if (reading && refreshPending === 'office') await refreshTask;
          if (refreshPending === 'office') runRefresh();
          await directoryReady;
        }
        if (request === sequence && current() && view === 'office' &&
            directoryRevision === recentCache.revision && patients.has(record.id)) await options.onSelect(record.id,mode,context);
      }
      catch (_) { if (current()) feedback.textContent = 'Nie udało się otworzyć pacjenta. Spróbuj ponownie.'; }
      finally { busy = false; }
    }
    function action(record, mode, label, primary = mode === 'start') {
      const button = element('button',primary ? 'vgs-primary' : 'vgs-name',label);
      button.type = 'button';
      button.onclick = () => select(record,mode);
      return button;
    }
    function visitAction(record, quiet = false) {
      const encounter = w.VildaHomeEncounter?.state(record.id);
      if (encounter?.mode === 'new') return action(record,'overview','Kontynuuj wizytę',true);
      if (encounter?.mode === 'edit') return action(record,'overview','Kontynuuj edycję',true);
      const button = action(record,'start','Nowa wizyta');
      // P-PACJENCI-KAFEL: in search results a new visit is outlined, so a visit
      // in progress is the only filled button in the list.
      if (quiet) button.classList.add('vgs-quiet');
      return button;
    }
    function workingVisit() {
      const host = get('.vgs-working');
      host.replaceChildren(); host.hidden = true;
      const patient = patients.get(w.sessionStorage.getItem('vildaCurrentPatientId'));
      const encounter = patient && w.VildaHomeEncounter?.state(patient.id);
      if (!['new','edit'].includes(encounter?.mode)) return;
      const tile = element('span','vgs-tile');
      tile.innerHTML = icon('clipboard');
      const identity = element('div','vgs-working-identity');
      identity.append(element('small','',(encounter.mode === 'edit' ? 'Edycja wizyty' : 'Nowa wizyta') + ' · ' + dateLabel(encounter.date)),
        action(patient,'overview',patient.name));
      host.append(tile,identity,visitAction(patient)); host.hidden = false;
    }
    // P-WIZYTA-ZMIANA-PACJENTA (makiety T1/E1/E2, 2026-12-07): the launcher keeps
    // the chart that stays open in view, so leaving a visit for Start never hides
    // it. An open visit offers Return and Finish; read-only browsing offers the
    // chart and Close. The owner (options.openCard) decides every action.
    let openCardVisit = null, openCardMarkup = '';
    function timeLabel(iso) {
      const date = iso ? new Date(iso) : null;
      return date && !Number.isNaN(date.getTime()) ? String(date.getHours()).padStart(2,'0') + ':' + String(date.getMinutes()).padStart(2,'0') : '';
    }
    function openCardPill(person) {
      if (person.mode !== 'new' && person.mode !== 'edit') return {tone:'read', label:'Tylko odczyt', glyph:'eye'};
      let save = '';
      try { save = w.VildaSaveStatusIndicator?.getState?.() || ''; } catch (_) {}
      if (save === 'saving') return {tone:'busy', label:'Zapisywanie…', glyph:'clock'};
      if (save === 'error') return {tone:'error', label:'Błąd zapisu', glyph:'pencil'};
      if (save === 'dirty') return {tone:'dirty', label:'Niezapisane zmiany', glyph:'pencil'};
      if (person.draft) return {tone:'draft', label:'Pusty szkic', glyph:'draft'};
      return {tone:'saved', label:'Zapisano', glyph:'check'};
    }
    function readLastVisit(id) {
      const reading = openCardVisit = {id, day:undefined};
      const valid = () => openCardVisit === reading && current();
      Promise.resolve().then(() => typeof vault.getRecentVisitDay === 'function'
        ? vault.getRecentVisitDay(id, day, {isCurrent:valid}) : null).then(value => value || null, () => null).then(value => {
        if (!valid()) return;
        reading.day = value;
        renderOpenCard();
      });
    }
    function renderOpenCard() {
      const box = get('.vgs-open-card');
      let person = null;
      try { person = view === 'launch' && current() ? options.openCard?.describe?.() || null : null; } catch (_) {}
      if (!person?.patientId) {
        openCardVisit = null; openCardMarkup = '';
        box.hidden = true; box.replaceChildren();
        return;
      }
      const open = person.mode === 'new' || person.mode === 'edit';
      if (open) openCardVisit = null;
      else if (openCardVisit?.id !== person.patientId) readLastVisit(person.patientId);
      const pill = openCardPill(person);
      const name = [person.firstName, person.lastName].filter(Boolean).join(' ') || person.displayName || 'Pacjent';
      const meta = [person.ageLabel, dateLabel(person.dobISO) && 'ur. ' + dateLabel(person.dobISO)].filter(Boolean).join(' · ');
      let line, glyph = 'calendar';
      if (open) {
        const opened = timeLabel(person.openedAtISO);
        line = (person.mode === 'edit' ? 'Edycja wizyty' : 'Nowa wizyta') + (person.date ? ' ' + dateLabel(person.date) : '') +
          (opened ? ' · otwarta od ' + opened : '');
        glyph = 'clock';
      } else {
        const known = openCardVisit?.id === person.patientId ? openCardVisit.day : undefined;
        line = known === undefined ? '' : known ? 'Ostatnia wizyta ' + dateLabel(known) : 'Brak zapisanych wizyt';
      }
      const reason = open ? person.finishReason || (person.busy ? 'Poczekaj na zakończenie bieżącej operacji.' : '') : '';
      const actions = open
        ? [['return','Wróć do wizyty',true,false],['finish','Zakończ wizytę',false,!!reason]]
        : [['open','Otwórz kartę',true,!!person.busy],['close','Zamknij kartę',false,!!person.busy]];
      const markup = '<div class="vgs-open-main"><div class="vgs-open-head"><span class="vgs-open-kicker" id="vgs-open-kicker">' +
        (open ? 'Wizyta w toku' : 'Otwarta karta') + '</span><span class="vgs-open-pill" data-tone="' + pill.tone + '">' + icon(pill.glyph) +
        '<span></span></span></div><div class="vgs-open-identity"><strong class="vgs-open-name" id="vgs-open-name"></strong>' +
        '<span class="vgs-open-meta"></span></div><p class="vgs-open-line">' + icon(glyph) + '<span></span></p></div>' +
        '<div class="vgs-open-actions">' + actions.map(([key,, primary, disabled]) => '<button type="button" class="' +
          (primary ? 'vgs-primary' : 'vgs-secondary') + '" data-open-card="' + key + '"' + (disabled ? ' disabled' : '') + '></button>').join('') +
        '</div><p class="vgs-open-note"></p>';
      const signature = markup + '\u0000' + [person.patientId, pill.label, name, meta, line, reason, ...actions.map(item => item[1])].join('\u0000');
      if (signature === openCardMarkup && !box.hidden) return;
      const focused = root.activeElement?.closest?.('[data-open-card]')?.dataset.openCard || '';
      openCardMarkup = signature;
      box.innerHTML = markup;
      box.querySelector('.vgs-open-pill span').textContent = pill.label;
      box.querySelector('.vgs-open-name').textContent = name;
      box.querySelector('.vgs-open-meta').textContent = meta;
      box.querySelector('.vgs-open-line span').textContent = line;
      box.querySelector('.vgs-open-line').hidden = !line;
      box.querySelector('.vgs-open-meta').hidden = !meta;
      const note = box.querySelector('.vgs-open-note');
      note.textContent = reason; note.hidden = !reason;
      box.dataset.mode = open ? 'visit' : 'browse';
      for (const [key, label] of actions) {
        const button = box.querySelector('[data-open-card="' + key + '"]');
        button.textContent = label;
        if (key === 'finish' && reason) button.title = reason;
        button.onclick = () => openEntry(() => options.openCard?.run?.(key, person.patientId, button));
      }
      box.hidden = false;
      if (focused) box.querySelector('[data-open-card="' + focused + '"]:not(:disabled)')?.focus({preventScroll:true});
    }
    function recentMessage(content) {
      const item = element('li','vgs-recent-message');
      item.append(content);
      return item;
    }
    function renderRecents(rows) {
      // The cards show the age and the day relative to today, so a new day redraws them.
      if (displayedRecents === rows && displayedDay === day) return;
      displayedRecents = rows; displayedDay = day;
      recent.setAttribute('aria-busy',String(rows === null));
      const fragment = doc.createDocumentFragment();
      if (rows === null) {
        for (let i = 0; i < maxRecentPatients; i++) {
          const item = element('li'), tile = element('span','vgs-recent-row vgs-skeleton');
          item.setAttribute('aria-hidden','true');
          if (i >= visibleRecentPatients) item.dataset.secondRow = '';
          tile.append(element('span'),element('span')); item.append(tile); fragment.append(item);
        }
      } else if (!rows.length) {
        fragment.append(recentMessage('Brak zapisanych wizyt.'));
      } else {
        for (const [index, row] of rows.entries()) {
          const item = element('li'), button = action(row,'overview','');
          if (index >= visibleRecentPatients) item.dataset.secondRow = '';
          button.className = 'vgs-recent-row';
          // P-PACJENCI-KAFEL: the name, the age and when the card was last saved.
          // An open visit replaces this list with its own card, so none shows here.
          const meta = element('small','vgs-recent-meta',ageLabel(row.dob,day));
          const time = element('time','',relativeDay(row.date,day));
          time.dateTime = row.date; time.title = 'Ostatni zapis: ' + dateLabel(row.date);
          meta.append(time);
          button.title = row.name;
          button.append(element('span','vgs-recent-name',row.name),meta);
          item.append(button); fragment.append(item);
        }
      }
      recentList.replaceChildren(fragment);
    }
    function recentError(message) {
      if (recentCache.preview !== null) {
        renderRecents(recentCache.preview);
        feedback.replaceChildren(retryMessage(message));
        return;
      }
      displayedRecents = undefined;
      recent.setAttribute('aria-busy','false');
      recentList.replaceChildren(recentMessage(retryMessage(message)));
    }
    // P-OSTATNIO-PRZYJECI (decyzja właściciela 2026-12-08): the same order as
    // „Ostatnio zapisani” in the patient base — the card saved last comes first.
    // Only cards with a visit count; the directory leaves out the identity marker
    // kept for a card whose visits are all in the bin. The tile shows the day of
    // that save. No visit history is read, so the tiles appear with the directory.
    function rankRecents(directory) {
      const ranked = [];
      for (const person of directory.values()) {
        const time = person.count > 0 && person.saved ? Date.parse(person.saved) : NaN;
        if (Number.isFinite(time)) ranked.push({person, time});
      }
      ranked.sort((a,b) => b.time - a.time || a.person.name.localeCompare(b.person.name,'pl') ||
        (a.person.id < b.person.id ? -1 : a.person.id > b.person.id ? 1 : 0));
      return ranked.slice(0,maxRecentPatients).map(({person,time}) =>
        ({id:person.id, name:person.name, dob:person.dob, date:civilDay(new Date(time))}));
    }
    function showRecents() {
      recent.hidden = !get('.vgs-working').hidden;
      if (directoryError) {
        if (!recent.hidden) recentError('Nie udało się wczytać kartoteki.');
        return;
      }
      // A return to an unchanged directory reuses its tiles without ranking again.
      if (recentCache.ranked !== patients) {
        const rows = rankRecents(patients), previous = recentCache.preview;
        // Keep the same array when nothing changed, so the tiles and focus stay.
        if (previous?.length !== rows.length || rows.some((row,i) =>
          row.id !== previous[i].id || row.date !== previous[i].date || row.name !== previous[i].name || row.dob !== previous[i].dob)) recentCache.preview = rows;
        recentCache.ranked = patients;
      }
      if (!recent.hidden) renderRecents(recentCache.preview);
    }
    // The vault's local index of visit dates served only the earlier ranking.
    // Empty it once per unlocked session through its own reader, so no copy of
    // a deleted card's or visit's dates stays on this device. The index is
    // rebuildable and stays out of sync, exports and backups.
    // An attempt the vault rejects (e.g. one interrupted by a lock) is repeated
    // by the next office read.
    function emptyVisitDateIndex() {
      if (recentCache.indexCleared || indexReader || typeof vault.createRecentVisitReader !== 'function') return;
      let own;
      try { own = indexReader = vault.createRecentVisitReader({isCurrent:current}); } catch (_) { return; }
      recentCache.indexCleared = true;
      Promise.resolve().then(() => own.finish([])).catch(() => {
        if (recentSession === recentCache) recentCache.indexCleared = false;
      }).finally(() => {
        if (indexReader !== own) return;
        indexReader = null; own.dispose();
      });
    }
    function identity(record, full) {
      const cell = element('div','vgs-person'), value = element('div');
      value.append(action(record,'overview',record.name));
      if (record.visitName) value.append(element('small','','W zapisie wizyty: ' + record.visitName));
      const age = ageLabel(record.dob,day), dob = full && dateLabel(record.dob);
      // P-PACJENCI-KAFEL: the age and the birth date each stay on one line.
      if (age || dob) {
        const meta = element('small');
        if (age) meta.append(element('span','vgs-nowrap',age));
        if (age && dob) meta.append(' · ');
        if (dob) meta.append(element('span','vgs-nowrap','ur. ' + dob));
        value.append(meta);
      }
      cell.append(element('span','vgs-avatar',initials(record.name)),value);
      cell.firstElementChild.setAttribute('aria-hidden','true');
      return cell;
    }
    const createAction = element('button','vgs-add','Dodaj pacjenta');
    createAction.type = 'button';
    createAction.onclick = () => openEntry(options.onNewPatient);
    const searchFooter = element('div','vgs-results-footer');
    searchFooter.append(createAction);
    const emptySearch = element('p','vgs-empty');
    const moreFooter = element('div','vgs-results-footer vgs-results-more');
    const more = element('button','vgs-add','Pokaż więcej wyników');
    more.type = 'button';
    moreFooter.append(more);

    function appendSearchRows(end = searchList.childElementCount + searchBatchSize) {
      if (!searchState) return;
      const {matches} = searchState;
      const fragment = doc.createDocumentFragment();
      for (let i = searchList.childElementCount; i < Math.min(end,matches.length); i++) {
        const row = element('div','vgs-found-row');
        row.setAttribute('role','listitem');
        row.setAttribute('aria-posinset',String(i + 1));
        row.setAttribute('aria-setsize',String(matches.length));
        row.append(identity(matches[i],true),visitAction(matches[i],true));
        fragment.append(row);
      }
      if (fragment.childElementCount) searchList.append(fragment);
      moreFooter.hidden = searchList.childElementCount >= matches.length;
    }

    function search() {
      const key = normalized(query.value);
      const previous = searchState;
      const sameQuery = previous?.key === key;
      const sameDirectory = previous?.directory === patients && previous.day === day;
      if (sameQuery && sameDirectory) return;
      const terms = key.split(/\s+/).filter(Boolean);
      const matches = Array.from(patients.values()).filter(patient => terms.every(term => patient.query.includes(term)));
      const limit = sameQuery ? Math.max(searchBatchSize,searchList.childElementCount) : searchBatchSize;
      const focused = root.activeElement;
      const focusedRow = focused?.closest('.vgs-found-row');
      const focusedId = focusedRow && previous?.matches[Number(focusedRow.getAttribute('aria-posinset')) - 1]?.id;
      searchState = {key, directory:patients, day, matches};
      if (matches.length) {
        // While typing, a common prefix of the displayed patients often still matches.
        // Keep their two action buttons and only build the changed portion.
        let kept = 0;
        if (sameDirectory) {
          while (kept < Math.min(limit, searchList.childElementCount, matches.length) && matches[kept] === previous.matches[kept]) kept++;
        }
        while (searchList.childElementCount > kept) searchList.lastElementChild.remove();
        if (kept && previous.matches.length !== matches.length) {
          for (const row of searchList.children) row.setAttribute('aria-setsize',String(matches.length));
        }
        if (searchList.parentNode !== results) results.replaceChildren(searchList,moreFooter);
        appendSearchRows(limit);
      } else {
        searchList.replaceChildren();
        const message = directoryError ? 'Nie udało się wczytać listy pacjentów.' : 'Brak pacjentów spełniających kryteria wyszukiwania.';
        if (emptySearch.textContent !== message) emptySearch.textContent = message;
        if (emptySearch.parentNode !== results) {
          results.replaceChildren(emptySearch);
          if (options.onNewPatient) results.append(searchFooter);
        }
      }
      results.hidden = false;
      if (!sameQuery) results.scrollTop = 0;
      toggle.setAttribute('aria-expanded','true');
      if (focusedId && !focused.isConnected) {
        const index = matches.findIndex(patient => patient.id === focusedId);
        const button = searchList.children[index]?.querySelector(focused.matches('.vgs-primary') ? '.vgs-primary' : '.vgs-name');
        (button || query).focus();
      } else if (focused === more && (moreFooter.hidden || !more.isConnected) ||
                 focused === createAction && !createAction.isConnected) {
        query.focus();
      }
    }
    more.onclick = () => {
      const first = searchList.childElementCount;
      appendSearchRows();
      searchList.children[first]?.querySelector('.vgs-name')?.focus();
    };
    results.addEventListener('scroll',() => {
      if (!searchState || moreFooter.hidden || results.hidden || root.activeElement === more) return;
      if (results.scrollHeight - results.scrollTop - results.clientHeight <= results.clientHeight / 2) appendSearchRows();
    },{passive:true,signal:events.signal});
    searchList.addEventListener('focusin',event => {
      if (!moreFooter.hidden && event.target.closest('.vgs-found-row') === searchList.lastElementChild) appendSearchRows();
    },listen);
    function showCount(section, value) {
      const badge = get('.vgs-' + section + ' .vgs-count');
      badge.textContent = value == null ? '' : String(value);
      const limit = section === 'schedule' ? visibleAppointmentRows : relatedPreviewRows;
      badge.hidden = value == null || value <= limit;
      if (badge.hidden) badge.parentElement.removeAttribute('aria-describedby');
      else badge.parentElement.setAttribute('aria-describedby',badge.id);
    }
    function showScheduleCount(value, waiting = value) {
      showCount('schedule',value);
      const badge = get('.vgs-schedule .vgs-count');
      if (value != null) badge.textContent = String(waiting);
      if (value != null && waiting !== value) {
        // Once a visit is marked, the count of visits still to be seen is shown
        // also for a short day.
        badge.setAttribute('aria-label','Do przyjęcia: ' + waiting);
        badge.hidden = false;
        badge.parentElement.setAttribute('aria-describedby',badge.id);
      } else badge.removeAttribute('aria-label');
      const scrollable = value > visibleAppointmentRows;
      schedule.toggleAttribute('data-scrollable',scrollable);
      if (scrollable) {
        schedule.tabIndex = 0;
        schedule.setAttribute('role','region');
        schedule.setAttribute('aria-labelledby','vgs-schedule-title-label');
      } else {
        schedule.removeAttribute('tabindex');
        schedule.removeAttribute('role');
        schedule.removeAttribute('aria-labelledby');
      }
    }
    function retryMessage(text) {
      const message = element('p','vgs-empty',text + ' ');
      const button = element('button','vgs-retry','Spróbuj ponownie');
      button.type = 'button';
      button.onclick = refresh;
      message.append(button);
      return message;
    }
    function openAll(key, context) {
      if (busy || !live() || !options.onAll) return;
      return openEntry(() => options.onAll(key,context));
    }
    for (const button of page.querySelectorAll('[data-all]')) {
      button.onclick = () => openAll(button.dataset.all);
      button.disabled = !options.onAll;
    }
    // P-PRZYPOMNIENIA-KAFEL: today first, then the most recent overdue.
    function reminderSummary(today, overdue) {
      const summary = element('span','vgs-rem-summary');
      for (const [tone, count, label] of [['today',today,'dziś'],['overdue',overdue,'po terminie']]) {
        if (!count) continue;
        const stat = element('span','vgs-rem-stat'); stat.dataset.tone = tone;
        stat.append(element('strong','',String(count)),' ' + label); summary.append(stat);
      }
      return summary;
    }
    function updateReminderCounts(rows) {
      const late = rows.filter(row => row.late).length;
      get('.vgs-reminders .vgs-rem-summary')?.replaceWith(reminderSummary(rows.length - late,late));
      const all = get('.vgs-reminders .vgs-rem-all');
      if (all?.firstChild?.nodeType === 3) all.firstChild.textContent = 'Wszystkie przypomnienia (' + rows.length + ')';
    }
    function renderReminders(body, rows) {
      const today = rows.filter(row => !row.late).sort((a,b) => (a.time || '99:99').localeCompare(b.time || '99:99'));
      const overdue = rows.filter(row => row.late).sort((a,b) => a.late - b.late || a.time.localeCompare(b.time));
      get('.vgs-reminders .vgs-heading-row').append(reminderSummary(today.length,overdue.length));
      const scroll = element('div','vgs-rem-scroll');
      let shown = 0;
      for (const [label, group] of [['Dziś',today],['Po terminie',overdue]]) {
        if (!group.length) continue;
        const list = element('ul','vgs-related-list vgs-rem-list'), heading = element('p','vgs-rem-group',label);
        // On a phone the card lists the first three; the rest are in the Reminders dialog.
        if (shown >= mobileReminderRows) heading.dataset.extra = '';
        for (const row of group) {
          const item = reminderItem(row);
          if (++shown > mobileReminderRows) item.dataset.extra = '';
          list.append(item);
        }
        scroll.append(heading,list);
      }
      const all = element('button','vgs-rem-all','Wszystkie przypomnienia (' + rows.length + ')');
      all.type = 'button'; all.insertAdjacentHTML('beforeend',icon('chevron'));
      all.onclick = () => openAll('reminders');
      body.append(scroll,all);
    }
    // P-PLANY-KAFEL: the tile lists every open plan, scrolls inside on a computer
    // and shows the first three on a phone, like the Reminders tile.
    function renderPlans(body, rows) {
      const [needs, other] = planGroups(rows,day);
      const summary = element('span','vgs-rem-summary');
      for (const [tone, count, label] of [['today',needs.length,'do działania'],['neutral',other.length,'w toku']]) {
        if (!count) continue;
        const stat = element('span','vgs-rem-stat'); stat.dataset.tone = tone;
        stat.append(element('strong','',String(count)),' ' + label); summary.append(stat);
      }
      get('.vgs-care .vgs-heading-row').append(summary);
      const scroll = element('div','vgs-rem-scroll');
      let shown = 0;
      for (const [label, group] of [['Do działania',needs],['W toku',other]]) {
        if (!group.length) continue;
        const list = element('ul','vgs-related-list vgs-rem-list vgs-plan-list'), heading = element('p','vgs-rem-group',label);
        if (shown >= mobilePlanRows) heading.dataset.extra = '';
        for (const row of group) {
          const item = planItem(row);
          if (++shown > mobilePlanRows) item.dataset.extra = '';
          list.append(item);
        }
        scroll.append(heading,list);
      }
      const all = element('button','vgs-rem-all','Wszystkie plany opieki (' + rows.length + ')');
      all.type = 'button'; all.insertAdjacentHTML('beforeend',icon('chevron'));
      all.onclick = () => openAll('care');
      body.append(scroll,all);
    }
    function planItem(row) {
      const item = element('li','vgs-rem-item vgs-plan-item'), record = !row.global && patients.get(row.patientId);
      // The ring repeats the progress the row's hidden label reads out.
      const ring = element('span','vgs-plan-ring'), share = row.steps ? row.done / row.steps : 0, length = 2 * Math.PI * 14;
      ring.title = row.done + ' z ' + row.steps + ' kroków ' + row.resolved; ring.setAttribute('aria-hidden','true');
      ring.insertAdjacentHTML('beforeend','<svg aria-hidden="true" viewBox="0 0 32 32"><circle cx="16" cy="16" r="14"/>' + (share > 0 ?
        '<circle cx="16" cy="16" r="14" stroke-dasharray="' + (share * length).toFixed(2) + ' ' + length.toFixed(2) + '"/>' : '') + '</svg>');
      ring.append(element('span','vgs-plan-ring-text',row.steps ? row.done + '/' + row.steps : '–'));
      const button = element('button','vgs-related-row'); button.type = 'button';
      button.disabled = !record && !options.onAll;
      button.onclick = () => record ? select(record,'overview',row.context) : openAll('care',row.context);
      const dated = row.due && row.due <= day;
      let text = row.status, tone = 'neutral';
      if (dated) { text = row.late ? row.late + (row.late === 1 ? ' dzień' : ' dni') + ' po terminie' : 'dziś'; tone = row.late ? 'overdue' : 'today'; }
      else if (row.kind === 'decision') tone = 'today';
      else if (row.kind === 'waiting') tone = 'waiting';
      else if (row.due) text = dateLabel(row.due);
      const top = element('span','vgs-row-top'), badge = element('span','vgs-when',text);
      badge.dataset.tone = tone;
      if (dated || row.due) badge.title = 'Termin: ' + dateLabel(row.due);
      top.append(element('span','vgs-who',record?.name || row.name || 'Pacjent'),badge);
      const title = element('span','vgs-row-title',row.title); title.title = row.title;
      const next = element('span','vgs-plan-next',row.next); next.title = row.next;
      button.append(top,title,next,element('span','vgs-sr',row.status + ', ' + row.done + ' z ' + row.steps + ' kroków ' + row.resolved));
      item.append(ring,button);
      return item;
    }
    function reminderItem(row) {
      const item = element('li','vgs-rem-item'), record = !row.global && patients.get(row.patientId);
      item.dataset.tone = row.tone; item.dataset.noteId = row.noteId;
      const kind = element('span','vgs-rem-kind'); kind.dataset.kind = row.kindIcon; kind.title = row.kindLabel;
      kind.insertAdjacentHTML('beforeend',icon(row.kindIcon));
      const button = element('button','vgs-related-row'); button.type = 'button';
      button.disabled = !record && !options.onAll;
      button.onclick = () => record ? select(record,'overview',row.context) : openAll('reminders',row.context);
      const top = element('span','vgs-row-top'), badge = element('span','vgs-when',row.late ? row.status : row.time || 'Dziś');
      badge.dataset.tone = row.tone;
      if (row.late) badge.title = 'Termin: ' + dateLabel(row.due);
      top.append(element('span','vgs-who',record?.name || row.name || 'Pacjent'),badge);
      const title = element('span','vgs-row-title',row.title); title.title = row.title;
      button.append(top,title,element('span','vgs-sr',row.kindLabel + (row.late ? ', termin ' + dateLabel(row.due) : '')));
      const actions = element('span','vgs-rem-actions'), allowed = reminderActions(row.category);
      function quick(name, label, run) {
        const action = element('button','vgs-rem-action'); action.type = 'button'; action.title = label;
        action.dataset.action = name;
        action.setAttribute('aria-label',label + ': ' + row.title);
        action.insertAdjacentHTML('beforeend',icon(name)); action.onclick = run;
        actions.append(action);
        return action;
      }
      if (allowed.done && allowed.inDialog) quick('check','Wpisz wynik w oknie Przypomnień',() => openAll('reminders',row.context)).disabled = !options.onAll;
      else if (allowed.done) quick('check','Oznacz jako wykonane',() => completeReminder(row,item));
      if (allowed.snooze) {
        const opener = quick('clock','Przełóż termin',() => toggleSnooze(row,item,opener));
        opener.setAttribute('aria-expanded','false');
      }
      item.append(kind,button,actions);
      return item;
    }
    // P-PRZYPOMNIENIA-KAFEL: a reminder is marked as done or moved with the
    // vault calls of the Reminders dialog's quick menu.
    // P-PRZYPOMNIENIA-WIDOK: the confirmation takes the row's place, at the
    // row's height, with its own „Cofnij”. Nothing on the screen moves at the
    // tap. The list changes only after every confirmation has ended and the
    // tile is idle, in one short animation (none with reduced motion).
    const liveRegion = get('.vgs-rem-live');
    root.addEventListener('keydown',event => { if (!event.altKey && !event.ctrlKey && !event.metaKey) keyboardIntent = true; },{...listen,capture:true});
    root.addEventListener('pointerdown',event => {
      keyboardIntent = false;
      if (event.target.closest?.('.vgs-reminders')) lastTilePress = Date.now();
    },{...listen,capture:true});
    function announce(text) {
      liveRegion.textContent = '';
      w.setTimeout(() => { if (current()) liveRegion.textContent = text; },50);
    }
    function closeSnooze(focus) {
      const panel = root.querySelector('.vgs-rem-snooze');
      if (!panel) return;
      const opener = panel.parentElement.querySelector('[data-action="clock"]');
      panel.remove();
      opener?.setAttribute('aria-expanded','false');
      opener?.removeAttribute('aria-controls');
      if (focus) opener?.focus();
      // P-PRZYPOMNIENIA-WIDOK: a list read while the choices were open follows now.
      if (deferredReminders) settle();
    }
    function toggleSnooze(row, item, opener) {
      const open = item.querySelector('.vgs-rem-snooze');
      closeSnooze();
      if (open || quickPending || !live()) return;
      const panel = element('div','vgs-rem-snooze');
      panel.id = 'vgs-rem-snooze';
      panel.setAttribute('role','group');
      panel.setAttribute('aria-label','Przełóż termin: ' + row.title);
      const choice = (label, run) => {
        const button = element('button','vgs-rem-choice',label);
        button.type = 'button'; button.onclick = run;
        return button;
      };
      const tomorrow = addDays(day,1);
      const pick = choice('Wybierz datę',() => {
        const input = element('input','vgs-rem-date');
        input.type = 'date'; input.min = day; input.value = tomorrow; input.required = true;
        input.setAttribute('aria-label','Nowy termin');
        const confirm = choice('Przełóż',() => {
          if (/^\d{4}-\d{2}-\d{2}$/.test(input.value) && input.value >= day) snoozeReminder(row,item,input.value);
          else input.focus();
        });
        confirm.dataset.primary = '';
        pick.replaceWith(input,confirm);
        input.focus();
      });
      panel.append(choice('Jutro',() => snoozeReminder(row,item,tomorrow)),
        choice('Za tydzień',() => snoozeReminder(row,item,addDays(day,7))),pick);
      panel.addEventListener('keydown',event => {
        if (event.key !== 'Escape') return;
        event.stopPropagation(); event.preventDefault();
        closeSnooze(true);
      });
      opener.setAttribute('aria-controls',panel.id);
      opener.setAttribute('aria-expanded','true');
      item.append(panel);
      // P-PRZYPOMNIENIA-WIDOK: the panel's scroll margin keeps it above the
      // phone's bottom navigation. A tap does not move the focus; a key does.
      panel.scrollIntoView({block:'nearest'});
      revealAboveDock(panel);
      if (keyboardIntent) panel.querySelector('button').focus({preventScroll:true});
    }
    // custom-fixes.js turns scrollIntoView into a no-op on phones for anything
    // outside the Gabinet header, which includes this shadow tree. The page is
    // scrolled here by what the panel and its scroll margin (the bottom
    // navigation) stick out below the window.
    function revealAboveDock(element) {
      const rect = element.getBoundingClientRect();
      const below = rect.bottom + (parseFloat(getComputedStyle(element).scrollMarginBottom) || 0) - w.innerHeight;
      const room = rect.top - (parseFloat(getComputedStyle(element).scrollMarginTop) || 0) - 96;
      if (below > 0 && room > 0) w.scrollBy({top: Math.min(below,room), behavior: 'smooth'});
    }
    function rowError(item, text) {
      item.querySelector('.vgs-rem-error')?.remove();
      const error = element('p','vgs-rem-error',text);
      item.append(error); announce(text);
      w.setTimeout(() => error.remove(),undoDelay);
    }
    function slotText(slot, label, title, tone) {
      const text = element('span','vgs-rem-confirm-text');
      text.append(element('strong','',label));
      if (title) text.append(' ',element('span','vgs-rem-confirm-title',title));
      slot.box.replaceChildren(slot.mark,text);
      if (tone) slot.item.dataset.tone = tone;
    }
    function startSlotTimer(slot, delay) {
      clearTimeout(slot.timer);
      slot.timer = w.setTimeout(() => { slot.expired = true; settle(); },delay);
    }
    function openSlot(item, row, kind, label, undo, keyboard) {
      for (const old of item.querySelectorAll('.vgs-rem-snooze,.vgs-rem-error')) old.remove();
      const opener = item.querySelector('[data-action="clock"]');
      opener?.setAttribute('aria-expanded','false'); opener?.removeAttribute('aria-controls');
      // The row stays, hidden, in the same grid cell, so the confirmation keeps its height.
      const slot = {item, row, timer: 0, expired: false, box: element('div','vgs-rem-confirm')};
      slot.mark = element('span','vgs-rem-confirm-icon');
      slot.mark.insertAdjacentHTML('beforeend',icon(kind === 'moved' ? 'clock' : 'check'));
      item.dataset.slot = kind;
      // A list read before this action is out of date; settle() reads again without one.
      deferredReminders = null;
      slotText(slot,label,row.title);
      item.append(slot.box);
      slots.add(slot);
      announce(label + ' ' + row.title + (undo ? '. Można cofnąć.' : ''));
      if (undo) {
        const button = element('button','vgs-rem-confirm-undo','Cofnij');
        const shown = Date.now();
        button.type = 'button';
        button.setAttribute('aria-label','Cofnij: ' + row.title);
        button.onclick = async () => {
          // The second tap of a double tap on ✓ lands here; it is not an undo.
          if (Date.now() - shown < 600 || quickPending || !live() || slot.expired) return;
          quickPending = true; button.disabled = true; clearTimeout(slot.timer);
          try {
            const undone = await undo();
            if (!current()) return;
            // P-PRZYPOMNIENIA-COFNIJ: a later change of the reminder stays; nothing was written.
            if (undone === false) {
              button.remove();
              slotText(slot,'Nie cofnięto: przypomnienie zmieniło się w międzyczasie. Sprawdź je w oknie Przypomnień.','','error');
              announce('Nie cofnięto: przypomnienie zmieniło się w międzyczasie.');
              startSlotTimer(slot,undoDelay);
            } else restoreSlot(slot,keyboard);
            requestReminderRefresh();
          } catch (_) {
            if (!current()) return;
            button.remove();
            slotText(slot,'Nie udało się cofnąć zmiany. Otwórz okno Przypomnień.','','error');
            announce('Nie udało się cofnąć zmiany.');
            startSlotTimer(slot,undoDelay);
          } finally { quickPending = false; }
        };
        slot.box.append(button);
        if (keyboard) button.focus({preventScroll:true});
      } else if (keyboard) {
        // Without „Cofnij” the keyboard focus stays on the confirmation, not on the page.
        slot.box.tabIndex = -1; slot.box.focus({preventScroll:true});
      }
      // The confirmation waits while the pointer or the keyboard focus is on it.
      const hold = () => { if (!slot.expired) clearTimeout(slot.timer); };
      const resume = () => {
        if (!slot.expired && slots.has(slot) && !item.matches(':hover') && !item.contains(root.activeElement)) startSlotTimer(slot,undoDelay / 2);
      };
      item.addEventListener('pointerenter',event => { if (event.pointerType === 'mouse') hold(); },listen);
      item.addEventListener('pointerleave',event => { if (event.pointerType === 'mouse') resume(); },listen);
      item.addEventListener('focusin',hold,listen);
      item.addEventListener('focusout',() => w.setTimeout(resume,0),listen);
      startSlotTimer(slot,undo ? undoDelay : undoDelay / 2);
    }
    function restoreSlot(slot, keyboard) {
      clearTimeout(slot.timer);
      slots.delete(slot);
      if (!slots.size) deferredReminders = null;
      const {item, row} = slot;
      delete item.dataset.slot;
      item.dataset.tone = row.tone;
      slot.box.remove();
      // The controls the quick action switched off come back; the others stay as the row drew them.
      for (const control of unlocked.get(item) || []) control.disabled = false;
      announce('Cofnięto: ' + row.title);
      if (keyboard) item.querySelector('.vgs-rem-action')?.focus({preventScroll:true});
      settle();
    }
    function clearSlots() {
      for (const slot of slots) clearTimeout(slot.timer);
      slots.clear(); deferredReminders = null;
      clearTimeout(settleTimer); settleTimer = 0;
    }
    function hideUndo() { clearSlots(); liveRegion.textContent = ''; }
    // The list changes when no confirmation is left, no choice of a date is
    // open and the tile was not touched for a moment, so a row never moves
    // under a finger.
    function settle() {
      clearTimeout(settleTimer); settleTimer = 0;
      if (!current() || !slots.size && !deferredReminders || [...slots].some(slot => !slot.expired)) return;
      const tile = get('.vgs-reminders');
      const wait = 1200 - (Date.now() - lastTilePress);
      if (wait > 0 || tile.querySelector('.vgs-rem-snooze')) {
        settleTimer = w.setTimeout(settle,Math.max(wait,400));
        return;
      }
      const focused = [...slots].some(slot => slot.item.contains(root.activeElement));
      const result = deferredReminders;
      clearSlots();
      if (result) applyReminders(result,focused); else requestReminderRefresh();
    }
    function applyReminders(result, focused) {
      const body = get('.vgs-reminders .vgs-related-body');
      const motion = !w.matchMedia?.('(prefers-reduced-motion: reduce)').matches && typeof body.animate === 'function';
      const before = new Map();
      if (motion) for (const item of body.querySelectorAll('.vgs-rem-item:not([data-slot])')) {
        if (item.getClientRects().length) before.set(item.dataset.noteId,item.getBoundingClientRect().top);
      }
      const height = body.getBoundingClientRect().height;
      // The focus stays on the same control of the same reminder when it is still listed.
      const active = body.contains(root.activeElement) ? root.activeElement : null;
      const owner = active?.closest('.vgs-rem-item')?.dataset.noteId;
      const control = active?.dataset.action || (active?.matches('.vgs-related-row') ? 'row' : '');
      renderRelated('reminders',result);
      const row = owner && [...body.querySelectorAll('.vgs-rem-item')].find(item => item.dataset.noteId === owner);
      const same = row && (control === 'row' ? row.querySelector('.vgs-related-row') : control && row.querySelector('[data-action="' + control + '"]'));
      if (same) same.focus({preventScroll:true});
      else if (focused || active) (body.querySelector('.vgs-rem-action') || get('.vgs-reminders h2 a, .vgs-reminders h2 button'))?.focus({preventScroll:true});
      if (!motion) return;
      const after = body.getBoundingClientRect().height;
      for (const item of body.querySelectorAll('.vgs-rem-item')) {
        if (!item.getClientRects().length) continue;
        const top = before.get(item.dataset.noteId), now = item.getBoundingClientRect().top;
        if (top === undefined) item.animate([{opacity:0},{opacity:1}],{duration:200,delay:150,easing:'ease-out',fill:'backwards'});
        else if (Math.abs(top - now) > 1) item.animate([{transform:'translateY(' + (top - now) + 'px)'},{transform:'none'}],{duration:220,easing:'ease-out'});
      }
      if (Math.abs(after - height) > 1) body.animate([{height:height + 'px',overflow:'hidden'},{height:after + 'px',overflow:'hidden'}],{duration:220,easing:'ease-out'});
    }
    async function quickReminder(item, run, done) {
      if (quickPending || !live()) return;
      quickPending = true;
      const keyboard = keyboardIntent && item.contains(root.activeElement);
      const enabled = [...item.querySelectorAll('button,input')].filter(control => !control.disabled);
      item.setAttribute('aria-busy','true');
      for (const control of enabled) control.disabled = true;
      unlocked.set(item,enabled);
      item.querySelector('.vgs-rem-error')?.remove();
      try {
        const result = await run();
        if (!current()) return;
        await done(result,keyboard);
        if (!current()) return;
        requestReminderRefresh();
      } catch (_) {
        if (!current()) return;
        for (const control of enabled) control.disabled = false;
        rowError(item,'Nie udało się zapisać zmiany przypomnienia. Spróbuj ponownie.');
      } finally {
        quickPending = false;
        item.removeAttribute('aria-busy');
      }
    }
    // P-PRZYPOMNIENIA-COFNIJ: „Cofnij” writes back only over the version its own
    // action saved. The vault refuses the write (baseRev, baseUpdatedAtISO, as in
    // Terminarz) when the reminder changed since, here or after a sync. Without a
    // confirmed version the confirmation offers no „Cofnij”.
    async function savedVersion(row, result, matches) {
      try {
        const note = await vault.getPatientNote(row.noteId);
        if (!note || !matches(note) || !Number.isSafeInteger(note.rev) || typeof note.updatedAtISO !== 'string') return null;
        // A plain save reports the moment it wrote; another moment is a later change.
        if (result?.updated !== true && typeof result?.updatedAtISO === 'string' && result.updatedAtISO !== note.updatedAtISO) return null;
        return {patientId: note.patientId, baseRev: note.rev, baseUpdatedAtISO: note.updatedAtISO};
      } catch (_) { return null; }
    }
    function undoTo(row, base, fields) {
      if (!base || typeof vault.savePatientNote !== 'function') return null;
      return async () => {
        const result = await vault.savePatientNote({id: row.noteId, patientId: base.patientId, ...fields,
          baseRev: base.baseRev, baseUpdatedAtISO: base.baseUpdatedAtISO});
        return !(result?.conflict || result?.updated === false || result?.saved === false);
      };
    }
    function completeReminder(row, item) {
      return quickReminder(item,() => vault.completePatientNote(row.noteId),async (result, keyboard) => {
        const base = await savedVersion(row,result,note => Boolean(note.completedAtISO) && !note.noShowAtISO);
        if (current()) openSlot(item,row,'done','Wykonane:',undoTo(row,base,{completedAtISO: null, noShowAtISO: null}),keyboard);
      });
    }
    function snoozeReminder(row, item, date) {
      return quickReminder(item,() => vault.snoozePatientNote(row.noteId,date),async (result, keyboard) => {
        const base = await savedVersion(row,result,note => String(note.dueDateISO || '').startsWith(date) && !note.completedAtISO && !note.noShowAtISO);
        if (current()) openSlot(item,row,'moved','Przełożono na ' + dateLabel(date) + ':',
          undoTo(row,base,{dueDateISO: row.dueISO, completedAtISO: null, noShowAtISO: null}),keyboard);
      });
    }
    function renderRelated(key, result) {
      if (key === 'reminders' && (slots.size || root.querySelector('.vgs-rem-snooze')) && result.status === 'fulfilled' &&
        !w.VildaRemindersPrivacy?.isHidden()) {
        // P-PRZYPOMNIENIA-WIDOK: the counts follow at once; the rows wait (settle).
        deferredReminders = result;
        updateReminderCounts(reminderRows(result.value,day));
        return;
      }
      const body = get('.vgs-' + key + ' .vgs-related-body');
      const kept = body.querySelector('.vgs-rem-scroll')?.scrollTop || 0;
      body.replaceChildren();
      get('.vgs-' + key + ' .vgs-rem-summary')?.remove();
      if (w.VildaRemindersPrivacy?.isHidden()) {
        showCount(key,null);
        body.append(element('p','vgs-empty','Treść jest ukryta.'));
        return;
      }
      if (result.status !== 'fulfilled') {
        showCount(key,null);
        body.append(retryMessage(key === 'care' ? 'Nie udało się wczytać planów opieki.' : 'Nie udało się wczytać przypomnień.'));
        return;
      }
      const rows = key === 'care' ? planRows(result.value) : reminderRows(result.value,day);
      const skipped = key === 'reminders' ? unreadableCount(result.value) : 0;
      let notice = null;
      if (skipped) {
        notice = element('p','vgs-empty',unreadableText(skipped));
        notice.dataset.unreadablePatients = String(skipped);
      }
      // P-PRZYPOMNIENIA-KAFEL, P-PLANY-KAFEL: the summary chips replace the header count.
      showCount(key,null);
      if (!rows.length) { body.append(notice || element('p','vgs-empty',sections[key].empty)); return; }
      if (key === 'care') renderPlans(body,rows);
      else { renderReminders(body,rows); if (notice) body.append(notice); }
      // P-PRZYPOMNIENIA-WIDOK: a new read keeps the list where it was scrolled.
      const scroll = body.querySelector('.vgs-rem-scroll');
      if (scroll && kept) scroll.scrollTop = kept;
    }
    // P-DZISIEJSZE-WIZYTY-STATUS: a visit marked in the Terminarz keeps its row
    // and shows the mark. A handled visit offers no new visit; an open one
    // can still be continued. The count shows visits still to be seen.
    function renderSchedule(rows) {
      schedule.replaceChildren();
      const visits = rows.filter(row => isAppointment(row) && !row.isActivity && String(row.dueDateISO).slice(0,10) === day);
      showScheduleCount(visits.length,visits.filter(visit => !visitStatus(visit)).length);
      visits.sort((a,b) => (a.dueTime || '99:99').localeCompare(b.dueTime || '99:99'));
      if (!visits.length) { schedule.append(element('p','vgs-empty','Brak wizyt zaplanowanych na dziś.')); return; }
      let next = null;
      for (const visit of visits) {
        const patient = patients.get(visit.patientId), status = visitStatus(visit);
        const row = element('div','vgs-appointment');
        row.append(element('span','vgs-hour',visit.dueTime || 'Cały dzień'));
        row.append(patient ? identity(patient,false) : element('strong','vgs-unlisted',visit.patientName || 'Pacjent spoza kartoteki'));
        row.append(element('span','vgs-reason',visit.title || ''));
        if (status) {
          row.dataset.status = status;
          const mark = element('span','vgs-visit-status',status === 'noshow' && patient?.sex === 'F' ? 'nie zgłosiła się' : visitStatusLabels[status]);
          if (status === 'done') {
            const tick = element('span','','✓ ');
            tick.setAttribute('aria-hidden','true');
            mark.prepend(tick);
          }
          row.append(mark);
        } else next ??= row;
        const open = patient && ['new','edit'].includes(w.VildaHomeEncounter?.state(patient.id)?.mode);
        if (patient && (!status || open)) row.append(visitAction(patient));
        schedule.append(row);
      }
      // A long day scrolls; start at the first visit that is still to be seen.
      if (next && schedule.hasAttribute('data-scrollable')) {
        schedule.scrollTop = 0;
        schedule.scrollTop = next.getBoundingClientRect().top - schedule.firstElementChild.getBoundingClientRect().top;
      }
    }
    function updateDate() {
      const now = new Date(), nextDay = new Date(now.getFullYear(),now.getMonth(),now.getDate()+1);
      day = civilDay(now);
      const label = now.toLocaleDateString('pl-PL',{weekday:'long',day:'numeric',month:'long',year:'numeric'});
      for (const date of root.querySelectorAll('.vgs-date time')) {
        date.dateTime = day;
        if (date.firstElementChild) {
          date.querySelector('.vgs-date-long').textContent = label;
          date.querySelector('.vgs-date-short').textContent = dateLabel(day);
        } else date.textContent = label;
      }
      clearTimeout(midnight);
      midnight = w.setTimeout(refresh, nextDay.getTime() - now.getTime() + 100);
    }
    async function readOffice(request, area) {
      const valid = () => request === sequence && officeVisible() && current();
      if (area === 'office') {
        updateDate();
        recent.hidden = !get('.vgs-working').hidden;
        if (!recent.hidden) renderRecents(recentCache.preview);
      } else if (w.VildaRemindersPrivacy?.isHidden()) return;
      const dateForRead = day;
      let ownReader;
      const calendar = Promise.resolve().then(() => {
        if (!valid()) return null;
        reader = ownReader = vault.createCalendarReader({isCurrent:valid,reportUnreadablePatients:true});
        return reader;
      });
      const until = dateForRead + 'T23:59:59.999Z';
      const reminders = calendar.then(source => source && !w.VildaRemindersPrivacy?.isHidden()
        ? source.listPatientNotesDueByDate(until) : []);
      try {
        if (area === 'reminders') {
          const [result] = await Promise.allSettled([reminders]);
          if (valid()) renderRelated('reminders',result);
          return;
        }
        const appointments = calendar.then(source => source && source.listPatientNotesInRange(dateForRead,until));
        const plans = Promise.resolve().then(() => valid() && !w.VildaRemindersPrivacy?.isHidden() ?
          vault.listCarePlans({strict:true,isCurrent:valid}) : []);
        directoryReady = (async () => {
          if (!canReuseDirectory(vault)) invalidateDirectory();
          if (recentCache.directory) {
            patients = recentCache.directory;
            directoryError = false;
          } else {
            try {
              const rows = await vault.listPatients({strict:true,isCurrent:valid});
              if (!valid()) return;
              // Vault verification proofs and raw extended headers belong to this
              // read. Only fields used to render/search the office survive a remount.
              patients = new Map(rows.map(patientRow).sort((a,b)=>a.name.localeCompare(b.name,'pl')).map(record=>[record.id,record]));
              directoryError = false;
              if (canReuseDirectory(vault) && rows.every(row => row.lastSavedAtISO)) recentCache.directory = patients;
            } catch (_) {
              if (!valid()) return;
              directoryError = true;
              patients = new Map();
            }
          }
          directoryRevision = recentCache.revision;
          workingVisit();
          feedback.replaceChildren();
          showRecents();
          if (!results.hidden) search();
        })();
        const scheduleRead = Promise.allSettled([directoryReady,appointments]).then(([,result]) => {
          if (!valid()) return;
          // A visit of a patient whose record cannot be read keeps today's error.
          if (result.status === 'fulfilled' && !unreadableCount(result.value)) renderSchedule(result.value);
          else { showScheduleCount(null); schedule.replaceChildren(retryMessage('Nie udało się wczytać dzisiejszych wizyt.')); }
        });
        const related = (key, promise) => Promise.allSettled([directoryReady,promise]).then(([,result]) => {
          if (valid()) renderRelated(key,result);
        });
        await Promise.allSettled([directoryReady,scheduleRead,related('reminders',reminders),related('care',plans)]);
        if (valid() && !directoryError) emptyVisitDateIndex();
      } finally { if (reader === ownReader) { ownReader?.dispose(); reader = null; } }
    }
    function scheduleRefresh() {
      if (reading || refreshTimer || !refreshPending || !officeVisible()) return;
      refreshTimer = w.setTimeout(runRefresh, refreshDelay);
    }
    function runRefresh() {
      if (reading) return refreshTask;
      clearTimeout(refreshTimer); refreshTimer = 0;
      if (!refreshPending || !officeVisible()) return;
      if (!current()) { destroy(); return; }
      reading = refreshPending;
      refreshPending = null;
      refreshTask = readOffice(sequence,reading).finally(() => {
        reading = null; refreshTask = null;
        scheduleRefresh();
      });
      return refreshTask;
    }
    function markRefresh(area) {
      if (!current()) { destroy(); return false; }
      if (view !== 'office') return false;
      // A recount can wait for an office read in progress. Office changes
      // invalidate the snapshot and take priority over a pending recount.
      if (area === 'office' || reading !== 'office') sequence++;
      if (area === 'office' || refreshPending !== 'office') refreshPending = area;
      return true;
    }
    function requestRefresh() { if (markRefresh('office')) scheduleRefresh(); }
    function requestReminderRefresh() { if (markRefresh('reminders')) scheduleRefresh(); }
    function cancelRefresh(retry = null) {
      sequence++; refreshPending = retry;
      clearTimeout(refreshTimer); refreshTimer = 0;
      reader?.dispose(); reader = null;
    }
    async function refresh() {
      if (view === 'office') {
        if (!markRefresh('office')) return;
        if (reading) await refreshTask;
        return runRefresh();
      }
      if (!current()) { destroy(); return; }
      cancelRefresh(); updateDate(); renderOpenCard();
      patients = new Map(); recentList.replaceChildren(); recent.hidden = true; displayedRecents = undefined;
      closeSearch(); get('.vgs-working').replaceChildren(); get('.vgs-working').hidden = true;
      schedule.replaceChildren(); feedback.replaceChildren(); query.value = '';
      for (const key of Object.keys(sections)) { get('.vgs-' + key + ' .vgs-related-body').replaceChildren(); get('.vgs-' + key + ' .vgs-rem-summary')?.remove(); showCount(key,null); }
      hideUndo();
      showScheduleCount(null);
    }
    function visibilityChanged() {
      if (!current()) { destroy(); return; }
      if (!visible()) {
        if (view === 'office' && (reading || refreshPending)) {
          cancelRefresh(reading === 'office' || refreshPending === 'office' ? 'office' : 'reminders');
        }
        return;
      }
      if (day !== civilDay(new Date())) { updateDate(); requestRefresh(); }
      else scheduleRefresh();
      if (view === 'launch') renderOpenCard();
    }
    const visibilityObserver = new w.MutationObserver(visibilityChanged);
    function observeVisibility() {
      visibilityObserver.observe(host,{attributeFilter:['hidden']});
      if (pane) visibilityObserver.observe(pane,{attributeFilter:['hidden']});
    }
    observeVisibility();
    doc.addEventListener('visibilitychange',visibilityChanged,listen);
    w.addEventListener('pagehide',() => {
      suspended = true; visibilityObserver.disconnect(); visibilityChanged();
    },listen);
    w.addEventListener('pageshow',() => {
      suspended = false; observeVisibility(); visibilityChanged();
    },listen);
    const unsubscribePrivacy = w.VildaRemindersPrivacy?.subscribe(hidden => {
      if (!current() || view !== 'office') return;
      if (hidden) { hideUndo(); for (const key of Object.keys(sections)) renderRelated(key,{status:'fulfilled',value:[]}); }
      requestRefresh();
    });
    function destroy() {
      if (destroyed) return;
      destroyed = true; cancelRefresh(); events.abort(); clearTimeout(midnight); clearSlots(); visibilityObserver.disconnect();
      indexReader?.dispose(); indexReader = null;
      unsubscribePrivacy?.();
      patients = new Map(); closeSearch(); if (dialog.open) dialog.close();
      // Keep the stylesheet attached across views and discard the session DOM.
      launcher.remove(); page.remove(); dialog.remove();
      if (active?.scope === scope) active = null;
      if (handle) options.onDestroy?.(handle);
    }
    // This field filters the directory. Document-level input/change handlers
    // update the clinical forms and their tools.
    query.oninput = event => {
      event.stopPropagation();
      if (query.value.trim()) search();
      else closeSearch();
    };
    query.onchange = event => event.stopPropagation();
    toggle.onclick = () => {
      if (!results.hidden && !query.value) { closeSearch(); return; }
      query.value = ''; search();
    };
    root.addEventListener('keydown',event=>{
      if (event.key === 'Escape' && !results.hidden) { event.preventDefault(); closeSearch(); query.focus(); return; }
      if (event.target === query && ['Enter','ArrowDown'].includes(event.key)) {
        event.preventDefault(); search(); results.querySelector('button')?.focus(); return;
      }
      if (results.contains(event.target) && ['ArrowUp','ArrowDown'].includes(event.key)) {
        event.preventDefault();
        const row = event.target.closest('.vgs-found-row');
        if (!row) {
          if (event.key === 'ArrowUp') (searchList.lastElementChild?.querySelector('.vgs-name') || query).focus();
          return;
        }
        if (event.key === 'ArrowUp') (row.previousElementSibling?.querySelector('.vgs-name') || query).focus();
        else (row.nextElementSibling || row).querySelector('.vgs-name').focus();
      }
    },listen);
    function offSearch(event) {
      if (!results.hidden && !event.composedPath().includes(get('.vgs-controls'))) closeSearch();
    }
    doc.addEventListener('pointerdown',offSearch,listen);
    doc.addEventListener('focusin',offSearch,listen);
    doc.addEventListener('vilda:home-encounter-changed',() => {
      if (searchState) searchState.directory = null; // Active visits can change the action on a result row.
      refreshOpenCard();
      requestRefresh();
    },listen);
    // Returning from another pane can show Start before the form, intake
    // and patient profile are ready. Ask the owner again at each boundary.
    function refreshOpenCard() {
      if (view === 'launch' && visible() && current()) renderOpenCard();
    }
    for (const name of ['vilda:home-screen-changed', 'vilda:main-session-restored',
        'vilda:initial-main-session-restore-settled', 'vilda:intake-restore-readiness',
        'vilda:patient-profile-presentation-ready']) {
      doc.addEventListener(name, refreshOpenCard, listen);
    }
    function showView(next, focus = false) {
      if (!live()) return;
      view = next === 'office' ? 'office' : 'launch';
      closeSearch();
      launcher.hidden = view !== 'launch';
      page.hidden = view !== 'office';
      launchStatus.textContent = '';
      if (view === 'office' && !schedule.hasChildNodes()) {
        schedule.append(element('p','vgs-empty','Wczytywanie terminarza…'));
        for (const key of Object.keys(sections)) {
          get('.vgs-' + key + ' .vgs-related-body').append(element('p','vgs-empty','Wczytywanie…'));
        }
      }
      if (focus) {
        const nextFocus = view === 'office' ? page.querySelector('h1') : get('[data-entry="office"]');
        nextFocus.focus({preventScroll:true});
      }
      options.onViewChange?.(view);
      return refresh();
    }
    function openQuick() {
      if (!live() || dialog.open) return;
      closeSearch();
      showQuick();
    }
    async function openEntry(handler) {
      if (busy || !live()) return;
      busy = true;
      const status = view === 'office' ? feedback : launchStatus;
      status.textContent = '';
      try {
        await handler();
      } catch (_) {
        if (current()) status.textContent = 'Nie udało się otworzyć formularza. Spróbuj ponownie.';
      } finally { busy = false; }
    }
    get('[data-entry="office"]').onclick = () => showView('office',true);
    get('[data-entry="new"]').onclick = () => openEntry(options.onNewPatient);
    get('[data-entry="rapid"]').onclick = () => openEntry(options.onRapid);
    get('[data-entry="quick"]').onclick = openQuick;
    const showQuick = bindQuick(dialog,current);
    active = handle = {scope,vault,destroy,isCurrent:current,refresh() {
      if (!current()) { destroy(); return; }
      invalidateDirectory();
      return refresh();
    },requestRefresh,requestReminderRefresh,showView,showRecentPreview() {
      if (officeVisible() && current() && !recent.hidden) renderRecents(recentCache.preview);
    },focusSearch() {
      if (view === 'office' && current()) query.focus({preventScroll:true});
    }};
    if (!watched.has(vault)) {
      watched.add(vault);
      vault.onLock(() => {
        if (recentSession?.vault === vault) clearRecentSession();
        if (active?.vault === vault) active.destroy();
      });
      vault.onPatientDirectoryChanged?.(signal => {
        if (recentSession?.vault === vault && !seenChange(signal)) merged();
      });
      for (const key of ['onPatientSaved','onPatientDeleted']) {
        vault[key]?.((event,signal) => {
          if (recentSession?.vault !== vault || seenChange(signal)) return;
          invalidateRecents(event?.patientId, key === 'onPatientDeleted');
        });
      }
      vault.onPatientNoteChanged?.((event,signal) => {
        if (recentSession?.vault !== vault || seenChange(signal)) return;
        if (event?.action === 'recount') { active?.requestReminderRefresh(); return; }
        if (!['save','delete'].includes(event?.action)) { invalidateRecents(); return; }
        // The vault's effective directory uses only prf- note IDs for profile
        // revisions. Other identified local notes affect the office panels.
        if (typeof event.id === 'string' && event.id && !event.id.startsWith('prf-')) active?.requestRefresh();
        else noteChanged();
      });
    }
    showView(view);
    return active;
  }
  w.VildaHomeGabinetStart = Object.freeze({mount});
})(window);
