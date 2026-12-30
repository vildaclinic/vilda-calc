(function(w){"use strict";var wn="4.3.0",g=w.document;if(!g)return;var ma=["Stycze\u0144","Luty","Marzec","Kwiecie\u0144","Maj","Czerwiec","Lipiec","Sierpie\u0144","Wrzesie\u0144","Pa\u017Adziernik","Listopad","Grudzie\u0144"],It=["stycznia","lutego","marca","kwietnia","maja","czerwca","lipca","sierpnia","wrze\u015Bnia","pa\u017Adziernika","listopada","grudnia"],ba=["Pn","Wt","\u015Ar","Cz","Pt","So","Nd"],ue=["poniedzia\u0142ek","wtorek","\u015Broda","czwartek","pi\u0105tek","sobota","niedziela"],zt={followup:"Kontrola",observation:"Obserwacja",treatment:"Leczenie","wynik-badania":"Badanie",lecture:"Wyk\u0142ad",seminar:"Seminarium",practical:"\u0106wiczenia",clinic:"Poradnia","clinic-nfz":"Poradnia NFZ",duty:"Dy\u017Cur","activity-other":"Zaj\u0119cie",absence:"Nieobecno\u015B\u0107",procedura:"Procedura",reservation:"Rezerwacja"},Dt={followup:"tz-cat-followup",observation:"tz-cat-observation",treatment:"tz-cat-treatment","wynik-badania":"tz-cat-wynik",lecture:"tz-cat-uni",seminar:"tz-cat-uni",practical:"tz-cat-uni",clinic:"tz-cat-clinic","clinic-nfz":"tz-cat-clinicnfz",duty:"tz-cat-duty","activity-other":"tz-cat-act",absence:"tz-cat-absence",procedura:"tz-cat-procedura",reservation:"tz-cat-reservation"},_n=[["lecture","Wyk\u0142ad"],["seminar","Seminarium"],["practical","\u0106wiczenia"],["clinic","Poradnia"],["clinic-nfz","Poradnia NFZ"],["duty","Dy\u017Cur"],["activity-other","Inne"]],Ut={lecture:90,seminar:90,practical:90,clinic:180,"clinic-nfz":180,duty:720,"activity-other":60,reservation:90};function va(t){return Object.prototype.hasOwnProperty.call(Ut,t)}function ha(t){var e=t%10,a=t%100;return t===1?"wydarzenie":e>=2&&e<=4&&!(a>=12&&a<=14)?"wydarzenia":"wydarze\u0144"}function vt(t){if(t&&t.category==="reservation")return"\u{1F512} Rezerwacja: "+(t.patientName||t.procedureType||"slot");if(t&&t.isActivity)return t.patientName||zt[t.category]||"Zaj\u0119cie";var e=t&&t.patientName||"";return e&&t&&t.patientBirthYear!=null&&(e+=" (ur. "+t.patientBirthYear+")"),e}function kn(t){return!!(t&&t.category==="duty")}function fe(t){return!!(t&&(t.category==="duty"||t.category==="clinic"||t.category==="clinic-nfz"||t.category==="absence"||t.category==="reservation"))}function $a(t){return t==="followup"||t==="treatment"||t==="observation"||t==="wynik-badania"}function me(t){return!!(t&&t.category==="absence")}var bt={};function Db(t,e){var a=yt(t);if(!isFinite(a))return{minutes:NaN,nextDay:!1,text:""};var i=a+(e>0?Math.round(e):0),r=i%1440;return r<0&&(r+=1440),{minutes:i,nextDay:i>=1440,text:Ft(r)}}function Dc(t,e){var a=Db(t,e);return a.text?a.text+(a.nextDay?" (+1 dz.)":""):""}function Dd(t,e,a,i,r){var n=e>0?e:2,o=Math.round((a+t/n)/15)*15;return o<a&&(o=a),o+r>i&&(o=Math.max(a,Math.floor((i-r)/15)*15)),o}function Df(){var t=new Date;return t.getHours()*60+t.getMinutes()}function Ne(t){if(!t||!(t.durationMin>0))return"";if(t.dueTime&&/^([01]\d|2[0-3]):[0-5]\d$/.test(t.dueTime))return t.dueTime+"\u2013"+Dc(t.dueTime,t.durationMin);if(t.category==="duty"){var e=t.durationMin/60;return Math.round(e*10)/10+" h"}return t.durationMin+" min"}function Qa(t,e){return Db(t,e).text}var Ja="vilda-terminarz-view-v1",Gi="vilda-terminarz-reserv-min-v1";function En(){try{var t=parseInt(w.localStorage.getItem(Gi),10);return t>=5&&t<=240?t:30}catch{return 30}}function Sn(t){try{t>=5&&t<=240&&w.localStorage.setItem(Gi,String(t))}catch{}}var ti={};function Dn(t){var e=t%19,a=Math.floor(t/100),i=t%100,r=Math.floor(a/4),n=a%4,o=Math.floor((a+8)/25),s=Math.floor((a-o+1)/3),l=(19*e+a-r-s+15)%30,d=Math.floor(i/4),u=i%4,p=(32+2*n+2*d-l-u)%7,h=Math.floor((e+11*l+22*p)/451),x=Math.floor((l+p-7*h+114)/31),y=(l+p-7*h+114)%31+1;return new Date(t,x-1,y)}function Nn(t){if(ti[t])return ti[t];var e={};function a(r,n){e[R(r)]=n}function i(r){var n=Dn(t);return new Date(n.getFullYear(),n.getMonth(),n.getDate()+r)}return a(new Date(t,0,1),"Nowy Rok"),a(new Date(t,0,6),"Trzech Kr\xF3li"),a(i(0),"Wielkanoc"),a(i(1),"Poniedzia\u0142ek Wielkanocny"),a(i(49),"Zielone \u015Awi\u0105tki"),a(i(60),"Bo\u017Ce Cia\u0142o"),a(new Date(t,4,1),"\u015Awi\u0119to Pracy"),a(new Date(t,4,3),"Konstytucji 3 Maja"),a(new Date(t,7,15),"Wniebowzi\u0119cie NMP"),a(new Date(t,10,1),"Wszystkich \u015Awi\u0119tych"),a(new Date(t,10,11),"\u015Awi\u0119to Niepodleg\u0142o\u015Bci"),t>=2025&&a(new Date(t,11,24),"Wigilia"),a(new Date(t,11,25),"Bo\u017Ce Narodzenie"),a(new Date(t,11,26),"2. dzie\u0144 \u015Awi\u0105t"),ti[t]=e,e}function Vt(t){var e=parseInt(String(t||"").slice(0,4),10);return isFinite(e)&&Nn(e)[String(t).slice(0,10)]||null}var c={inited:!1,view:"month",waitlist:[],waitlistSel:{},waitlistSchedules:{},waitlistLists:{},anchorISO:null,selectedISO:null,splitISO:null,notesByDay:{},monthCounts:{},overdue:[],searchOpen:!1,searchQ:"",searchResults:[],searchPatients:[],searchSelPid:null,searchSelName:null,searchTlPid:null,searchTlName:null,searchTlEvents:[],statsRange:"month",statsRefISO:null,statsData:null,recapChecked:!1,loading:!1,selectedEventId:null};function tt(){return w.VildaVault||null}

// Terminarz jest wspólny dla konta. Pacjenta dla wpisu zawsze wybiera operator.
// Zmiana karty w innym panelu wymaga wznowienia pracy z dotychczasową osobą.
function TzChartContext() {
  try {
    const shell = w.VildaShell || w.parent?.VildaShell;
    return JSON.stringify([w.sessionStorage.getItem("vildaCurrentPatientId"), shell?.getPatientContextToken?.()]);
  } catch { return null; }
}

function TzPersonInfo(patient, id) {
  const vault = tt();
  const shortId = id && id !== vault.EXTERNAL_PATIENT_ID && vault.shortHashOfPatientId?.(id);
  const date = Ct(patient?.dobISO);
  const birth = date ? "ur. " + date : patient?.birthYear ? "ur. " + patient.birthYear :
    patient?.age != null ? patient.age + " l." : "";
  return [birth, shortId && "ID " + shortId].filter(Boolean).join(" · ");
}

function TzPatientLabel(name, patient, id) {
  return [name || "(bez nazwiska)", TzPersonInfo(patient, id)].filter(Boolean).join(" · ");
}

const TzDraftOverlays = ["tzNewTermOverlay", "tzWlOverlay", "tzEpOverlay", "tzWlBatchOverlay", "tzNoteEditorOverlay"];
function TzReviewDrafts() {
  for (const id of TzDraftOverlays) {
    g.getElementById(id)?.__tzReviewDraft?.();
  }
}

function TzCalendarDraft(overlay, recipient, dismiss, modal = overlay.querySelector(".tz-modal")) {
  const owner = TzOwner();
  let context = TzChartContext(), prompt = null, pending = null, confirmation = null;
  function sameSession() { return TzOwnerCurrent(owner); }
  function belongs() { return overlay.isConnected && sameSession(); }
  // The repeated-treatment preview and absence warning are body siblings.
  // Hide them with the editor so they cannot submit an unreviewed draft.
  function watchConfirmation(dialog) {
    confirmation = dialog;
    if (prompt) confirmation?.classList.add("tz-draft-paused");
  }
  function review() {
    if (!belongs()) return false;
    const next = TzChartContext();
    if (prompt) return false;
    if (next === context && next !== null) return true;
    pending = null;
    const target = recipient();
    if (target === null) { context = next; return next !== null; }
    // Hide the old editor without losing typed text. The waitlist picker can
    // have a separate top-layer popover, outside the editor's visual bounds.
    const options = overlay.querySelector("#tzWlList");
    if (options?.hidePopover && options.matches(":popover-open")) options.hidePopover();
    confirmation?.classList.add("tz-draft-paused");
    modal.inert = true;
    modal.classList.add("tz-draft-paused");
    prompt = g.createElement("div");
    prompt.className = "tz-modal tz-draft-review";
    prompt.setAttribute("role", "alertdialog");
    prompt.setAttribute("aria-modal", "true");
    prompt.setAttribute("aria-label", "Zmiana karty lub wizyty");
    prompt.innerHTML = '<h3>Zmiana karty lub wizyty</h3>' +
      '<div class="tz-card-sec"></div>' +
      '<div class="tz-modal__actions">' +
      '<button type="button" data-tz-discard>Odrzuć</button>' +
      '<button type="button" class="tz-nt-save" data-tz-resume>Wznów</button></div>';
    prompt.querySelector(".tz-card-sec").textContent = target
      ? "Ten formularz otwarto przed zmianą karty lub wizyty. " + target + ". Czy chcesz kontynuować?"
      : "Formularz otwarto przed zmianą karty. Nie wybrano pacjenta. Czy chcesz kontynuować?";
    prompt.querySelector("[data-tz-discard]").addEventListener("click", () => { if (belongs()) dismiss(); });
    prompt.querySelector("[data-tz-resume]").addEventListener("click", () => {
      if (!belongs() || !TzFrameVisible()) return;
      context = TzChartContext();
      if (context === null) return;
      prompt.remove();
      prompt = null;
      modal.classList.remove("tz-draft-paused");
      modal.inert = false;
      confirmation?.classList.remove("tz-draft-paused");
      modal.tabIndex = -1;
      modal.focus({ preventScroll: true });
    });
    overlay.appendChild(prompt);
    return false;
  }
  overlay.__tzReviewDraft = review;
  overlay.__tzReleaseDraft = () => confirmation?.remove();
  function current() { return review() && TzFrameVisible(); }
  function cancelLookup() { pending = null; }
  // An operation token, not just the input text, distinguishes A → B → A.
  async function addExternal(input, button, onCreated, offerMatches) {
    if (!current() || pending) return;
    const request = pending = {};
    const caption = button.textContent;
    const valid = () => request === pending && current();
    const vault = owner.vault;
    try {
      button.textContent = "Sprawdzam…";
      let matches = await vault.findSameNamePatients?.(input);
      if (!valid()) return;
      // The name search only covers the main registry. A person may have
      // appeared in either register since the picker opened.
      if (!matches?.length) {
        const people = await TzReadRecipients(vault, () => request === pending && belongs());
        if (!valid()) return;
        matches = people.filter(person => Pt(person.name) === Pt(input));
      }
      if (matches?.length) {
        offerMatches(matches);
        w.alert("W bazie jest już osoba o tych danych. Wybierz właściwego pacjenta z listy.");
        return;
      }
      button.textContent = "Tworzę…";
      const created = await vault.saveExternalPatient({name: input});
      if (valid()) onCreated(created);
    } catch (error) {
      if (valid()) w.alert("Nie udało się dodać osoby. " + (error?.message || error));
    } finally {
      if (request === pending) cancelLookup();
      button.textContent = caption;
    }
  }
  return { belongs, sameSession, current, watchConfirmation, cancelLookup, addExternal, waiting: () => !!pending };
}

// Only a successful read of both registers can rule out a matching name.
// A failed request can be retried in the same form. Never retry a submission.
async function TzReadRecipients(vault, isCurrent) {
  const options = { strict: true, isCurrent };
  const [patients, external] = await Promise.all([
    Promise.resolve().then(() => vault.listPatients(options)),
    Promise.resolve().then(() => vault.listExternalPatients(options))
  ]);
  if (!Array.isArray(patients) || !Array.isArray(external)) throw new Error("Niepełna lista osób.");
  const seen = new Set();
  function entry(row, ext) {
    const header = row?.header;
    if (!header || typeof header !== "object" || header.name === "(błąd odczytu)" || typeof row.patientId !== "string" ||
        !row.patientId.trim() || seen.has(row.patientId)) throw new Error("Niepełna lista osób.");
    seen.add(row.patientId);
    const name = typeof header.name === "string" && header.name || "(bez imienia)";
    return { patientId: row.patientId, ext, name,
      dobISO: ext ? null : header.dobISO || null, age: ext ? null : header.age ?? null,
      birthYear: ext ? header.birthYear || null : header.dobISO ? Number(String(header.dobISO).slice(0, 4)) : null };
  }
  return patients.map(row => entry(row, false)).concat(external.map(row => entry(row, true)));
}

function TzRecipientDirectory(vault, draft, loaded, failed) {
  let state = "pending", people = null;
  function refresh() {
    state = "pending";
    TzReadRecipients(vault, draft.belongs).then(list => {
      if (!draft.belongs()) return;
      loaded(list);
      people = list;
      state = "ready";
    }).catch(() => {
      if (!draft.belongs()) return;
      state = "failed";
      failed();
    });
  }
  refresh();
  return name => {
    if (state === "failed") {
      refresh();
      return "Nie udało się sprawdzić listy pacjentów. Ponawiam odczyt. Sprawdź osobę i zapisz ponownie.";
    }
    if (state === "pending") return "Trwa wczytywanie listy pacjentów. Poczekaj i sprawdź osobę przed zapisem.";
    if (people.some(person => Pt(person.name) === Pt(name))) return "Wybierz właściwego pacjenta z listy.";
    return "";
  };
}

// A stored event can require an asynchronous access check before its editor
// opens. A late reply cannot create a fresh draft under a different chart.
function TzNoteOpening() {
  const owner = TzOwner(), context = TzChartContext();
  return {
    isCurrent: () => context !== null && TzOwnerCurrent(owner) && TzFrameVisible() && context === TzChartContext(),
    bindCalendarDraft: TzBindNoteDraft,
    renewCalendar: TzNoteOpening
  };
}

// Both shortcuts to the shared editor keep the calendar's explicit recipient.
// The card in the sidebar can only pause the draft, never retarget it.
function TzBindNoteDraft(overlay, sheet, heading, options, dismiss) {
  const id = options.patientId, note = options.note || {}, vault = tt();
  const caption = heading.textContent, selection = options.calendarRecipient;
  let label = "", loading = false;
  overlay.id = "tzNoteEditorOverlay";
  const draft = TzCalendarDraft(overlay, () => "Pacjent – " + (label || TzPatientLabel(note.patientName, null, id)), () => {
    if (!overlay.inert) dismiss();
  }, sheet);
  function confirm(person) {
    if (!id || person?.patientId !== id || !person.name || person.name === "(błąd odczytu)") return false;
    label = TzPatientLabel(person.name, person, id);
    heading.textContent = caption + " — " + label;
    return true;
  }
  function lookup() {
    if (loading) return;
    loading = true;
    heading.textContent = caption + " — sprawdzam dane pacjenta…";
    TzReadRecipients(vault, draft.belongs).then(list => {
      if (draft.belongs()) confirm(list.find(person => person.patientId === id));
    }).catch(() => { /* Keep the draft and require another check. */ }).finally(() => {
      loading = false;
      if (draft.belongs() && !label) heading.textContent = caption + " — nie udało się potwierdzić pacjenta";
    });
  }
  if (id === vault.EXTERNAL_PATIENT_ID) confirm({ patientId: id, name: note.externalName || note.patientName });
  else if (!confirm(selection)) lookup();
  return {
    setSaving(value) { overlay.inert = value; },
    canSave(patientId, targetVault) {
      if (!draft.current() || targetVault !== vault || patientId !== id || note.patientId && note.patientId !== id) return false;
      if (!label) lookup();
      return !!label;
    }
  };
}

// A series number is not a patient identity. Imported or older series can
// include more than one person. Check the entire group before filtering it
// by date, showing the next appointment or preparing any writes.
const TzSeriesUnverified = "Nie można potwierdzić, że cała seria dotyczy jednej osoby. Sprawdź każdy termin osobno.";
const TzSeriesChanged = "Seria zmieniła się. Sprawdź zapisane terminy przed dalszą pracą.";
const TzRetryChanged = "Zmieniono parametry serii. Przywróć poprzednie ustawienia i daty albo zamknij formularz i sprawdź zapisane terminy.";
function TzSeriesError(error) {
  return error?.code === "NOTE_SERIES_OWNER_MISMATCH" ? TzSeriesUnverified :
    error?.message || "Nie udało się potwierdzić zapisanych terminów.";
}

async function TzReadSeries(vault, anchor, current) {
  // An editor can request its hint while its overlay is still being built.
  // Check that it actually mounted before touching the vault.
  await Promise.resolve();
  if (!anchor?.seriesId || !anchor.patientId || !current()) throw new Error(TzSeriesChanged);
  const { seriesId, id, patientId, externalName, category } = anchor;
  const rows = await vault.listPatientNotesBySeries(seriesId, { id, patientId, externalName, category });
  if (!current()) throw new Error(TzSeriesChanged);
  const ids = new Set();
  if (!Array.isArray(rows)) throw new Error(TzSeriesUnverified);
  for (const row of rows) {
    if (!row?.id || ids.has(row.id) || row.seriesId !== seriesId || row.patientId !== patientId ||
        (patientId === vault.EXTERNAL_PATIENT_ID && (!externalName || row.externalName !== externalName)) ||
        (patientId === vault.ACTIVITY_PATIENT_ID && row.category !== category)) {
      throw new Error(TzSeriesUnverified);
    }
    ids.add(row.id);
  }
  if (id && !ids.has(id)) throw new Error(TzSeriesChanged);
  return rows;
}

function TzSameSeriesVersion(row, original) {
  return row && original && row.id === original.id && row.rev === original.rev &&
    row.updatedAtISO === original.updatedAtISO && pt(row) === pt(original) && ft(row) === ft(original);
}

async function TzRemoveSeriesNote(vault, row, current) {
  if (!current() || ft(row) || !Number.isSafeInteger(row.rev) || !row.updatedAtISO) throw new Error(TzSeriesChanged);
  const result = await vault.removeExistingPatientNote({
    id: row.id, seriesId: row.seriesId, patientId: row.patientId, externalName: row.externalName,
    category: row.category, baseRev: row.rev, baseUpdatedAtISO: row.updatedAtISO
  }, { isCurrent: current });
  if (!result?.removed) throw new Error(TzSeriesChanged);
}

function TzSeriesAttempt(mode, sid = di()) {
  return { mode, sid, ids: new Map(), saved: new Map(), removed: new Set() };
}

// When a commit succeeded but the caller never received its acknowledgement,
// only a matching, unmodified entry may stand in for that acknowledgement.
function TzMatchesNewEntry(row, entry) {
  const drug = value => value ? [value.action, value.name, value.dose, value.previousDose] : null;
  const rule = value => value ? [value.stepDays, value.horizonMonths, value.anchorISO, value.time, value.durationMin] : null;
  const fields = value => JSON.stringify([value.patientId, value.externalName || null, value.seriesId,
    value.title || "", value.body || "", value.category, pt(value), value.dueTime, value.durationMin,
    drug(value.medication), rule(value.seriesRule), value.recheckDays, value.labResult]);
  return row.rev === 1 && !ft(row) && fields(row) === fields(entry);
}

// Only the open dialog holds this plan. Never reconcile a changed schedule
// by overwriting positions or deleting the old tail of a partially saved series.
async function TzWriteSeries(vault, current, attempt, payload, dates, options = {}) {
  const { initial = [], replaceAbsence = false, parameters, onDay } = options;
  const plan = JSON.stringify([payload, dates, parameters]);
  if (attempt.plan && attempt.plan !== plan) throw new Error(TzRetryChanged);
  const { sid, ids, saved, removed } = attempt;
  const rows = await TzReadSeries(vault, { ...payload, seriesId: sid }, current);
  const existing = new Map(rows.map(row => [row.id, row]));
  const expected = new Set();
  const priorByDay = new Map();
  for (const original of initial) {
    const day = pt(original);
    if (removed.has(original.id)) continue;
    if (replaceAbsence) {
      if (!day || priorByDay.has(day) || ft(original)) throw new Error(TzSeriesChanged);
      priorByDay.set(day, original);
      if (saved.has(day)) continue;
    }
    if (!TzSameSeriesVersion(existing.get(original.id), original)) throw new Error(TzSeriesChanged);
    expected.add(original.id);
  }
  const entry = day => ({ ...payload, id: ids.get(day), seriesId: sid, dueDateISO: day });
  for (const [day, id] of ids) {
    const row = existing.get(id);
    if (saved.has(day)) {
      const receipt = saved.get(day);
      if (!row || row.updatedAtISO !== receipt.updatedAtISO || row.rev !== receipt.rev ||
          pt(row) !== day || ft(row)) throw new Error(TzSeriesChanged);
    } else if (row && !priorByDay.has(day)) {
      if (!TzMatchesNewEntry(row, entry(day))) throw new Error(TzSeriesChanged);
      saved.set(day, { updatedAtISO: row.updatedAtISO, rev: row.rev });
    }
    if (row) expected.add(id);
  }
  if (expected.size !== existing.size) throw new Error(TzSeriesChanged);
  attempt.plan = plan;
  for (const day of dates) {
    if (!current()) throw new Error(TzSeriesChanged);
    if (!saved.has(day)) {
      const prior = priorByDay.get(day);
      if (!ids.has(day)) ids.set(day, prior?.id || di());
      const result = prior ? await TzUpdateNote(vault, prior, { ...entry(day), requireSeriesOwner: true }) :
        await vault.savePatientNote({ ...entry(day), createOnly: true });
      if (result?.id !== ids.get(day) || !result.updatedAtISO || result.conflict) throw new Error(TzSeriesChanged);
      saved.set(day, { updatedAtISO: result.updatedAtISO, rev: (prior?.rev ?? 0) + 1 });
    }
    if (current()) onDay?.(day, true);
  }
  // An intentional edit of an existing absence can shorten its date range.
  // Remove only the original, version-checked days after all new days succeeded.
  for (const [day, original] of priorByDay) {
    if (dates.includes(day)) continue;
    await TzRemoveSeriesNote(vault, original, current);
    removed.add(original.id);
    if (current()) onDay?.(day, false);
  }
}

async function TzUpdateNote(vault, original, payload) {
  if (!original?.id || !original.patientId || original.patientId !== payload.patientId) {
    throw new Error("Nie potwierdzono pacjenta. Otwórz wpis ponownie.");
  }
  if (original.patientId === vault.EXTERNAL_PATIENT_ID && !Object.hasOwn(payload, "externalName")) {
    payload = { ...payload, externalName: original.externalName };
  }
  const result = await vault.updateExistingPatientNote({
    ...payload, id: original.id, baseRev: Number.isSafeInteger(original.rev) ? original.rev : 0,
    baseUpdatedAtISO: original.updatedAtISO, baseNote: original
  });
  if (!result?.updated) throw new Error("Wpis zmienił się od otwarcia formularza. Otwórz go ponownie z listy.");
  return result;
}

async function TzSaveAppointment(vault, overlay, original, payload) {
  overlay.inert = true;
  try {
    if (original) return await TzUpdateNote(vault, original, payload);
    return await vault.savePatientNote(payload);
  } finally {
    overlay.inert = false;
  }
}

// Keep the quick form until the editor is mounted. A second click, typing,
// closing the form or leaving the chart cancels an outstanding access check.
async function TzOpenFullEditor(auth, overlay, draft, original, edited, recipient, person, close, warn, sameSelection) {
  const opening = TzNoteOpening();
  const events = ["input", "change", "click"];
  let cancelled = false;
  const cancel = () => { cancelled = true; };
  const current = () => !cancelled && overlay.isConnected && opening.isCurrent() && draft.current() && sameSelection();
  const options = {
    ...opening, patientId: recipient, note: edited, isCurrent: current, calendarHandoff: true,
    calendarRecipient: original ? null : person,
    onCalendarOpened: close, onSaved: () => G()
  };
  if (original) {
    options.calendarEdit = fresh => {
      if (!current() || !fresh || fresh.id !== original.id || original.patientId !== recipient ||
          fresh.patientId !== recipient || !Bn(fresh)) return null;
      const sameVersion = original.updatedAtISO ? original.updatedAtISO === fresh.updatedAtISO :
        original.rev != null && original.rev === fresh.rev;
      if (!sameVersion) return null;
      // Copy only the editable fields. Keep the unmodified record separately
      // for conflict detection when the full editor saves the correction.
      const next = { ...fresh };
      for (const key of ["title", "category", "body", "medication", "labResult", "recheckDays", "dueDateISO", "dueTime", "durationMin"]) {
        next[key] = edited[key];
      }
      return next;
    };
  }
  for (const event of events) overlay.addEventListener(event, cancel, true);
  try {
    await auth.showPatientNoteEditor(options);
  } catch {
    // The form still holds the user's work.
  } finally {
    for (const event of events) overlay.removeEventListener(event, cancel, true);
    if (current()) warn("Nie udało się potwierdzić aktualnej wersji wpisu. Sprawdź termin przed dalszą edycją.");
  }
}

function Nt(){var t=tt();return!!(t&&typeof t.isUnlocked=="function"&&t.isUnlocked())}function be(t){return t<10?"0"+t:String(t)}function R(t){return t.getFullYear()+"-"+be(t.getMonth()+1)+"-"+be(t.getDate())}function Q(){return R(new Date)}function H(t){var e=String(t||"").match(/^(\d{4})-(\d{2})-(\d{2})/);return e?new Date(+e[1],+e[2]-1,+e[3]):new Date}function pt(t){return t&&t.dueDateISO?String(t.dueDateISO).slice(0,10):null}function b(t){return String(t??"").replace(/[&<>"']/g,function(e){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[e]})}function Ct(t){var e=String(t||"").match(/^(\d{4})-(\d{2})-(\d{2})/);return e?e[3]+"."+e[2]+"."+e[1]:""}function za(t){var e=String(t||"").trim().split(/\s+/),a=(e[0]||"").charAt(0),i=(e[1]||"").charAt(0);return(a+i).toUpperCase()||"?"}var ve=typeof w.matchMedia=="function"?w.matchMedia("(max-width:700px)"):null;function At(){return!!(ve&&ve.matches)}var Cn='.terminarz-shell{max-width:980px;margin:0 auto;padding:8px 0 40px;}@media (min-width: 1101px){.tz-host-container{max-width:min(96vw,1640px) !important;}.terminarz-shell.tz-view-wide,.terminarz-shell.tz-view-day{max-width:1600px;}}.tz-day-layout{display:block;}.tz-day-main{max-width:980px;}.tz-day-side{display:none;}@media (min-width: 1640px){.tz-day-layout{display:grid;grid-template-columns:980px minmax(0,1fr);gap:0;align-items:start;}.tz-day-main{max-width:none;min-width:0;}.tz-day-side{display:flex;justify-content:flex-end;align-items:flex-start;}}.tz-mm{width:560px;max-width:calc(100% - 24px);margin-top:14px;background:#fff;border:0.5px solid #d7e9ec;border-radius:16px;padding:18px 18px 15px;position:sticky;top:8px;box-sizing:border-box;}.tz-mm__hd{display:flex;align-items:center;justify-content:space-between;margin-bottom:13px;gap:8px;}.tz-mm__hd b{font-size:1.18rem;color:#0f2b33;font-weight:600;text-transform:capitalize;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}.tz-mm__nav{display:flex;gap:6px;flex:0 0 auto;}.tz-mm__nav button{width:32px;height:32px;border:0.5px solid #d7e9ec;background:#fff;border-radius:9px;cursor:pointer;color:#3f5a5c;font-size:1.05rem;line-height:1;display:flex;align-items:center;justify-content:center;padding:0;}.tz-mm__nav button:hover{background:#f2fafb;color:#00838d;}.tz-mm__grid{display:grid;grid-template-columns:repeat(7,1fr);gap:5px;}.tz-mm__wd{font-size:1.45rem;color:#0f2b33;text-align:center;font-weight:600;padding-bottom:6px;text-transform:lowercase;}.tz-mm__wd.is-wknd{color:#c0584f;}.tz-mm__d{position:relative;aspect-ratio:1/1;border:0;background:transparent;border-radius:9px;cursor:pointer;font-size:1rem;color:#0f2b33;display:flex;align-items:center;justify-content:center;padding:0;font-family:inherit;transition:transform .08s ease;}.tz-mm__d:hover{transform:scale(1.1);}.tz-mm__d.is-other{opacity:0.38;}.tz-mm__d.is-wknd{color:#9a3b34;}.tz-mm__d.is-hot{color:#fff !important;}.tz-mm__d.is-today{box-shadow:inset 0 0 0 2px #00838d;font-weight:700;}.tz-mm__d.is-anchor{box-shadow:inset 0 0 0 2.5px #00838d;font-weight:700;}.tz-mm__legend{margin-top:15px;border-top:0.5px solid #eef2f3;padding-top:12px;display:flex;align-items:center;justify-content:center;gap:9px;}.tz-mm__legend .lbl{font-size:0.72rem;color:#9aa8aa;}.tz-mm__legend .sw{display:flex;gap:3px;}.tz-mm__legend .sw i{width:15px;height:15px;border-radius:4px;display:block;}#terminarzRoot{position:relative;}#terminarzRoot.tz-anim-clip{overflow:hidden;}.tz-vbody--ghost,.tz-vbody{will-change:auto;}@keyframes tzTitleIn{from{opacity:0.25;transform:translateX(var(--ttl-dx,14px));}to{opacity:1;transform:none;}}.tz-title.is-anim-l{animation:tzTitleIn 240ms cubic-bezier(0.22,1,0.36,1);--ttl-dx:14px;}.tz-title.is-anim-r{animation:tzTitleIn 240ms cubic-bezier(0.22,1,0.36,1);--ttl-dx:-14px;}@keyframes tzStatsIn{from{opacity:0;transform:translateX(var(--sdx,14px));}to{opacity:1;transform:none;}}.tz-stats-anim.is-sanim-l{animation:tzStatsIn 300ms cubic-bezier(0.22,1,0.36,1);--sdx:16px;will-change:transform,opacity;}.tz-stats-anim.is-sanim-r{animation:tzStatsIn 300ms cubic-bezier(0.22,1,0.36,1);--sdx:-16px;will-change:transform,opacity;}.terminarz-locked{text-align:center;padding:64px 16px;color:#5b6672;}.terminarz-locked__icon{font-size:2rem;margin-bottom:8px;}.terminarz-locked__title{font-weight:600;color:#0f2b33;margin:0 0 4px;}.terminarz-locked__desc{margin:0;font-size:0.9rem;}.tz-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;}.terminarz-shell button,.terminarz-shell .tz-cell,.terminarz-shell .tz-wcol__head,.terminarz-shell .tz-wcol__body,.terminarz-shell .tz-tl__item,.terminarz-shell .tz-sugg,.tz-modal button,.tz-modal input,.tz-postpone-menu button,.tz-undo-toast button,.terminarz-shell .tz-swipe-bg{touch-action:manipulation;}.tz-topbar{display:flex;align-items:center;gap:8px;flex-wrap:nowrap;margin:6px 0 14px;}.tz-topbar__sp{flex:1 1 auto;}.tz-search-btn,.tz-switch,.tz-add-btn{flex:0 0 auto;}.tz-nav{display:flex;align-items:center;gap:6px;min-width:0;flex:0 1 auto;}.tz-nav button{border:0.5px solid #d7e9ec;background:#fff;border-radius:10px;padding:8px 14px;cursor:pointer;font-size:0.95rem;color:#0f2b33;font-weight:600;}.tz-nav button:hover{background:#f2fafb;}.tz-title{font-weight:700;color:#0f2b33;font-size:1.3rem;line-height:1.2;text-align:left;padding:0 0 0 8px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}.tz-today-m{display:none;}.tz-search-btn{width:40px;height:40px;border:1px solid rgba(0,131,141,.18);background:#fff;border-radius:11px;color:#3f5a5c;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;padding:0;box-sizing:border-box;}.tz-search-btn svg{width:19px;height:19px;}.tz-print-btn{width:40px;height:40px;border:1px solid rgba(0,131,141,.18);background:#fff;border-radius:11px;color:#3f5a5c;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;padding:0;box-sizing:border-box;flex:0 0 auto;}.tz-print-btn svg{width:19px;height:19px;}.tz-print-btn:hover{background:#e6f5f6;border-color:#00838d;color:#00838d;}.tz-pdlg-ov{position:fixed;inset:0;z-index:1000002;background:rgba(15,43,51,.34);display:flex;align-items:center;justify-content:center;padding:16px;}.tz-pdlg{background:#fff;border-radius:16px;box-shadow:0 18px 50px rgba(0,40,48,.28);overflow:hidden;display:flex;flex-direction:column;width:940px;max-width:100%;max-height:88vh;font-family:inherit;}.tz-pdlg__head{display:flex;align-items:center;justify-content:space-between;padding:14px 18px;border-bottom:1px solid #eef3f4;flex:0 0 auto;}.tz-pdlg__head h2{font-size:1.05rem;font-weight:700;margin:0;color:#0f2b33;}.tz-pdlg__x{border:0;background:transparent;color:#8a979c;font-size:1.1rem;cursor:pointer;padding:4px;line-height:1;}.tz-pdlg__grid{display:grid;grid-template-columns:400px 1fr;flex:1 1 auto;min-height:0;}.tz-pdlg__opts{padding:16px 18px;overflow-y:auto;min-width:0;border-right:1px solid #eef3f4;}.tz-pdlg__pv{background:#e9eef0;padding:16px;overflow:auto;min-width:0;}.tz-pdlg__pv iframe{display:block;width:794px;border:0;background:#fff;box-shadow:0 1px 8px rgba(0,0,0,.14);}.tz-pdlg__foot{display:flex;justify-content:flex-end;gap:8px;padding:12px 18px;border-top:1px solid #eef3f4;background:#fff;flex:0 0 auto;}.tz-pdlg__lab{font-size:0.76rem;color:#5b6672;margin:13px 0 6px;font-weight:600;}.tz-pdlg__seg{display:flex;gap:6px;}.tz-pdlg__seg button{flex:1 1 0;min-width:0;padding:8px 6px;border-radius:9px;font-size:0.82rem;cursor:pointer;border:0.5px solid #d7e9ec;background:#fff;color:#3f5a5c;font-weight:600;font-family:inherit;white-space:normal;line-height:1.15;text-align:center;}.tz-pdlg__seg button.is-on{background:#00838d;color:#fff;border-color:#00838d;}.tz-pdlg__cols{display:grid;grid-template-columns:1fr 1fr;gap:10px 16px;align-items:start;}.tz-pdlg__cols--one{grid-template-columns:1fr;}.tz-pdlg__cols label{display:flex;align-items:flex-start;gap:7px;font-size:0.83rem;color:#33464e;cursor:pointer;line-height:1.25;}.tz-pdlg__cols input[type=checkbox]{appearance:auto;-webkit-appearance:auto;width:16px;height:16px;min-height:0;flex:0 0 auto;margin:1px 0 0;padding:0;accent-color:#00838d;}.liquid-ios26 .tz-pdlg__cols input[type=checkbox]{appearance:auto!important;-webkit-appearance:auto!important;width:16px!important;height:16px!important;min-height:0!important;flex:0 0 auto!important;margin:1px 0 0!important;padding:0!important;background:initial!important;border:initial!important;border-radius:0!important;box-shadow:none!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important;accent-color:#00838d!important;}.tz-pdlg select,.tz-pdlg input[type=text]{width:100%;font-size:0.85rem;padding:8px 9px;border-radius:9px;border:0.5px solid #d7e9ec;font-family:inherit;background:#fff;color:#0f2b33;box-sizing:border-box;}.tz-pdlg__btn-cancel{padding:9px 15px;border-radius:9px;border:0.5px solid #d7e9ec;background:#fff;color:#5b6672;font-size:0.85rem;cursor:pointer;font-family:inherit;}.tz-pdlg__btn-go{padding:9px 18px;border-radius:9px;border:0;background:linear-gradient(135deg,#00838d,#00b0a6);color:#fff;font-size:0.85rem;font-weight:700;cursor:pointer;font-family:inherit;}.tz-pdlg__btn-csv{padding:9px 15px;border-radius:9px;border:1px solid #00838d;background:#fff;color:#0a6b73;font-size:0.85rem;font-weight:700;cursor:pointer;font-family:inherit;}.tz-pdlg__foot .tz-pdlg__sp{flex:1 1 auto;}.tz-pdlg.is-visits .tz-pd-wait{display:none;}.tz-pdlg.is-wait .tz-pd-visits{display:none;}@media (max-width:700px){.tz-pdlg{width:100%;max-height:90vh;}.tz-pdlg__grid{grid-template-columns:1fr;}.tz-pdlg__opts{border-right:0;}.tz-pdlg__pv{border-top:1px solid #eef3f4;}.tz-pdlg__cols{grid-template-columns:1fr;}}.liquid-ios26 .tz-pdlg__seg button{background:#fff!important;border:0.5px solid #d7e9ec!important;color:#3f5a5c!important;border-radius:9px!important;box-shadow:none!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important;width:auto!important;height:auto!important;min-height:0!important;}.liquid-ios26 .tz-pdlg__seg button.is-on{background:#00838d!important;color:#fff!important;border-color:#00838d!important;}.liquid-ios26 .tz-pdlg__btn-cancel{background:#fff!important;border:0.5px solid #d7e9ec!important;color:#5b6672!important;border-radius:9px!important;box-shadow:none!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important;width:auto!important;}.liquid-ios26 .tz-pdlg__btn-go{background:linear-gradient(135deg,#00838d,#00b0a6)!important;color:#fff!important;border:0!important;border-radius:9px!important;box-shadow:none!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important;width:auto!important;}.liquid-ios26 .tz-pdlg__btn-csv{background:#fff!important;border:1px solid #00838d!important;color:#0a6b73!important;border-radius:9px!important;box-shadow:none!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important;width:auto!important;}.liquid-ios26 .tz-pdlg__x{background:transparent!important;border:0!important;color:#8a979c!important;box-shadow:none!important;backdrop-filter:none!important;width:auto!important;}.tz-search-btn[data-on="1"]{background:#e6f5f6;border-color:#00838d;color:#00838d;}.tz-searchbar{display:flex;align-items:center;gap:8px;width:100%;margin-top:10px;}.tz-searchbar input{flex:1;height:40px;padding:0 12px;font-size:0.95rem;border:0.5px solid #d7e9ec;border-radius:10px;background:#fff;color:#0f2b33;box-sizing:border-box;}.tz-searchbar button{flex:0 0 auto;}.tz-ext-mark{display:inline-block;font-size:0.62rem;font-weight:600;color:#5b6672;background:#eef4f5;border-radius:6px;padding:1px 6px;vertical-align:1px;}.tz-dhead{font-size:0.85rem;font-weight:600;color:#0f2b33;background:#f2fafb;border-radius:8px;padding:6px 12px;margin:12px 0 2px;}.tz-dhead__rel{color:#1F7A3D;font-weight:600;font-size:0.78rem;}.tz-sugg{display:flex;align-items:center;gap:9px;border:0.5px solid #5DCAA5;background:#F0FAF7;border-radius:10px;padding:8px 12px;margin:0 0 8px;}.tz-sugg[data-select-pid]{cursor:pointer;}.tz-sugg[data-select-pid]:hover{background:#e6f5f6;}.tz-sugg.is-sel{background:#e6f5f6;border-color:#0F6E56;box-shadow:inset 0 0 0 1px #0F6E56;}.tz-sugg__name{font-weight:600;color:#0f2b33;font-size:0.9rem;}.tz-sugg__sub{font-size:0.74rem;color:#5b6672;}.tz-sugg__sp{flex:1;}.tz-tlhead{display:flex;align-items:center;gap:10px;margin-bottom:10px;flex-wrap:wrap;}.tz-tlhead__name{font-weight:600;color:#0f2b33;font-size:0.98rem;flex:1;min-width:0;}.tz-tl{margin-left:6px;padding-left:18px;border-left:2px solid #9FE1CB;}.tz-tl__item{position:relative;padding:0 0 14px;cursor:pointer;}.tz-tl__item:hover .tz-tl__title{color:#00606a;}.tz-tl__dot{position:absolute;left:-23.5px;top:4px;width:9px;height:9px;border-radius:50%;background:#00838d;}.tz-tl__dot.tz-cat-followup{background:#0062E6;}.tz-tl__dot.tz-cat-treatment{background:#1FB84C;}.tz-tl__dot.tz-cat-observation{background:#0A93D8;}.tz-tl__dot.tz-cat-wynik{background:#4744C9;}.tz-tl__dot.tz-cat-uni{background:#F08600;}.tz-tl__dot.tz-cat-duty{background:#F0291E;}.tz-tl__dot.tz-cat-clinic{background:#F0B800;}.tz-tl__dot.tz-cat-clinicnfz{background:#9A36D0;}.tz-tl__dot.tz-cat-act{background:#76767C;}.tz-tl__dot.is-done-dot{background:#9aa8aa;}.tz-tl__meta{font-size:0.75rem;color:#5b6672;}.tz-tl__title{font-size:0.92rem;color:var(--cat-c,#0f2b33);margin-top:1px;}.tz-tl__title.is-done{text-decoration:line-through;opacity:0.6;}.tz-tl__today{position:relative;padding:2px 0 14px;}.tz-tl__today span{position:absolute;left:-34px;top:0;background:#1F7A3D;color:#fff;font-size:0.62rem;font-weight:700;border-radius:8px;padding:2px 8px;letter-spacing:0.04em;}.tz-switch{display:inline-flex;align-items:stretch;height:40px;border:1px solid rgba(0,131,141,.18);border-radius:12px;background:#fff;padding:3px;gap:2px;box-sizing:border-box;}.tz-switch button{border:0;background:transparent;padding:0 14px;height:100%;font-size:0.82rem;color:#5b6672;cursor:pointer;font-weight:600;border-radius:9px;line-height:1;display:inline-flex;align-items:center;justify-content:center;box-sizing:border-box;min-height:0;margin:0;}.tz-switch button.is-active{background:linear-gradient(135deg,#00838d,#00b0a6);color:#fff;box-shadow:0 2px 7px rgba(0,131,141,.28);}.tz-switch button:not(.is-active):hover{background:#f2fafb;}.tz-wl{background:#fff;border:0.5px solid #d7e9ec;border-radius:14px;overflow:hidden;}.tz-wl__bar{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:13px 16px;border-bottom:0.5px solid #d7e9ec;flex-wrap:wrap;}.tz-wl__sum{font-size:0.8rem;color:#5b6672;}.tz-wl__sum b{color:#0F6E56;font-weight:600;}.tz-wl__add{display:inline-flex;align-items:center;gap:6px;border:1.5px solid #5DCAA5;background:#fff;color:#0F6E56;border-radius:11px;padding:8px 13px;font-size:0.82rem;font-weight:600;cursor:pointer;}.tz-wl__add:hover{background:#E1F5EE;}.tz-wl__gadd{margin-left:auto;display:inline-flex;align-items:center;gap:5px;border:1px solid #cfe6df;background:#fff;color:#0F6E56;border-radius:9px;padding:5px 10px;font-size:0.76rem;font-weight:600;cursor:pointer;white-space:nowrap;}.tz-wl__gadd:hover{background:#E1F5EE;border-color:#5DCAA5;}.tz-wl__gadd-short{display:none;}.liquid-ios26 .tz-wl__gadd{margin-left:auto!important;display:inline-flex!important;align-items:center!important;gap:5px!important;border:1px solid #cfe6df!important;background:#fff!important;color:#0F6E56!important;border-radius:9px!important;padding:5px 10px!important;font-size:0.76rem!important;font-weight:600!important;cursor:pointer!important;white-space:nowrap!important;box-shadow:none!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important;width:auto!important;height:auto!important;min-height:0!important;}.liquid-ios26 .tz-wl__gadd:hover{background:#E1F5EE!important;border-color:#5DCAA5!important;color:#0F6E56!important;}.tz-wl__sched{flex:1 1 100%;display:flex;align-items:center;gap:8px;margin:2px 0 4px;flex-wrap:wrap;}.tz-wl__schedtag{display:inline-flex;align-items:center;gap:6px;background:#EAF3FF;border:1px solid #bcd9f7;color:#1d5b9e;border-radius:8px;padding:4px 10px;font-size:0.8rem;font-weight:600;cursor:pointer;font-family:inherit;}.tz-wl__schedtag:hover{background:#dcecfb;border-color:#9cc6f0;}.liquid-ios26 .tz-wl__schedtag{display:inline-flex!important;align-items:center!important;gap:6px!important;background:#EAF3FF!important;border:1px solid #bcd9f7!important;color:#1d5b9e!important;border-radius:8px!important;padding:4px 10px!important;font-size:0.8rem!important;font-weight:600!important;cursor:pointer!important;box-shadow:none!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important;width:auto!important;height:auto!important;min-height:0!important;}.tz-wl__schededit{border:0;background:none;color:#1d5b9e;cursor:pointer;font-size:0.78rem;font-weight:600;font-family:inherit;text-decoration:underline;padding:2px 4px;}.tz-wl__schedset{display:inline-flex;align-items:center;gap:5px;border:1px dashed #bcd0d4;background:#fff;color:#5b6672;border-radius:8px;padding:4px 10px;font-size:0.78rem;font-weight:600;cursor:pointer;font-family:inherit;}.tz-wl__schedset:hover{border-color:#5DCAA5;color:#0F6E56;}.liquid-ios26 .tz-wl__schedset{border:1px dashed #bcd0d4!important;background:#fff!important;color:#5b6672!important;border-radius:8px!important;padding:4px 10px!important;font-size:0.78rem!important;font-weight:600!important;box-shadow:none!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important;width:auto!important;height:auto!important;min-height:0!important;}.liquid-ios26 .tz-wl__schededit{background:none!important;border:0!important;color:#1d5b9e!important;box-shadow:none!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important;width:auto!important;min-height:0!important;}.tz-sched-grid{display:flex;gap:10px;}.tz-sched-grid .f{flex:1;min-width:0;}.tz-sched-note{font-size:0.76rem;color:#5b6672;margin:8px 2px 0;line-height:1.4;}.tz-sched-clear{margin-right:auto;border:1px solid #F0B7B7;background:#fff;color:#A32D2D;border-radius:9px;padding:8px 13px;font-size:0.84rem;font-weight:700;cursor:pointer;font-family:inherit;}.liquid-ios26 .tz-sched-clear{border:1px solid #F0B7B7!important;background:#fff!important;color:#A32D2D!important;box-shadow:none!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important;width:auto!important;height:auto!important;min-height:0!important;}.tz-sched-resv{margin-top:12px;padding-top:12px;border-top:1px solid #eef3f4;}.tz-sched-resvtog{display:flex;align-items:flex-start;gap:9px;cursor:pointer;}#tzNewListOverlay .tz-sched-resvtog{display:flex;}.tz-sched-resvtog input[type=checkbox]{width:18px;height:18px;flex:0 0 auto;margin:1px 0 0;accent-color:#0F6E56;}.tz-sched-resvtog .t{display:block;font-size:0.88rem;font-weight:600;color:#0f2b33;}.tz-sched-resvtog .s{display:block;font-size:0.74rem;color:#5b6672;margin-top:1px;line-height:1.35;}.tz-sched-resvdur{margin-top:10px;}.tz-sched-resvdur[hidden]{display:none;}.tz-sched-dur{width:130px;height:38px;padding:0 10px;font-size:0.92rem;border:0.5px solid #d7e9ec;border-radius:8px;background:#f2fafb;color:#0f2b33;box-sizing:border-box;}.liquid-ios26 .tz-sched-resvtog input[type=checkbox]{appearance:auto!important;-webkit-appearance:auto!important;width:18px!important;height:18px!important;min-height:0!important;flex:0 0 auto!important;margin:1px 0 0!important;padding:0!important;background:initial!important;border:initial!important;border-radius:0!important;box-shadow:none!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important;accent-color:#0F6E56!important;}.liquid-ios26 .tz-sched-dur{appearance:auto!important;-webkit-appearance:auto!important;width:130px!important;height:38px!important;min-height:0!important;padding:0 10px!important;border:0.5px solid #d7e9ec!important;border-radius:8px!important;background:#f2fafb!important;color:#0f2b33!important;box-shadow:none!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important;}@media (max-width:520px){.tz-wl__gadd-full{display:none;}.tz-wl__gadd-short{display:inline;}.tz-wl__gadd{padding:5px 9px;}}.tz-wl__body{padding:6px 16px 14px;}.tz-wl__ghead{display:flex;align-items:center;gap:8px;padding:12px 0 6px;flex-wrap:wrap;}.tz-wl__gname{font-size:0.85rem;font-weight:600;color:#0F6E56;}.tz-wl__count{font-size:0.72rem;font-weight:600;background:#E1F5EE;color:#0F6E56;padding:1px 8px;border-radius:999px;}.tz-wl__row{display:flex;align-items:center;gap:11px;padding:10px 12px;border:0.5px solid #e3eef0;border-radius:9px;margin-bottom:6px;background:#fff;}.tz-wl__row.is-urgent{border-left:3px solid #E24B4A;border-radius:0 9px 9px 0;}.tz-wl__main{flex:1 1 auto;min-width:0;}.tz-wl__nm{font-size:0.92rem;font-weight:600;color:#0f2b33;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}.tz-wl__wait{font-size:0.76rem;color:#5b6672;margin-top:1px;}.tz-wl__urg{flex:0 0 auto;font-size:0.7rem;font-weight:600;background:#FCEBEB;color:#A32D2D;padding:2px 9px;border-radius:999px;}.tz-wl__acts{display:flex;gap:4px;flex:0 0 auto;}.tz-wl__act{border:0.5px solid #d7e9ec;background:#fff;color:#5b6672;border-radius:8px;width:32px;height:32px;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;font-size:0.95rem;}.tz-wl__act:hover{background:#f2fafb;color:#0f2b33;}.tz-wl__act.is-del:hover{background:#FCEBEB;color:#A32D2D;border-color:#F09595;}.tz-wl__empty{text-align:center;color:#5b6672;font-size:0.86rem;padding:34px 16px;line-height:1.6;}.tz-wl__prio{display:flex;gap:8px;margin-top:6px;flex-wrap:wrap;}.tz-wl__prio button{flex:1 1 0;min-width:64px;border:1.5px solid #d7e9ec;background:#fff;color:#5b6672;border-radius:10px;padding:9px;font-size:0.82rem;font-weight:600;cursor:pointer;}.tz-wl__prio button.is-on{border-color:#5DCAA5;background:#E1F5EE;color:#0F6E56;}.tz-wl__prio button.is-on[data-prio="urgent"]{border-color:#E24B4A;background:#FCEBEB;color:#A32D2D;}.liquid-ios26 .tz-modal .tz-wl__prio button{flex:1 1 0 !important;}.liquid-ios26 .tz-modal .tz-wl__prio button.is-on{background:#E1F5EE !important;color:#0F6E56 !important;border-color:#5DCAA5 !important;}.liquid-ios26 .tz-modal .tz-wl__prio button.is-on[data-prio="urgent"]{background:#FCEBEB !important;color:#A32D2D !important;border-color:#E24B4A !important;}.tz-wl-selnm{background:#E1F5EE;color:#0F6E56;border-radius:9px;padding:8px 11px;font-size:0.84rem;font-weight:600;margin-bottom:8px;}.tz-wl-plist{margin-top:8px;max-height:240px;overflow-y:auto;border:0.5px solid #d7e9ec;border-radius:10px;-webkit-overflow-scrolling:touch;}.tz-wl__chk{flex:0 0 auto;width:18px;height:18px;accent-color:#0F6E56;cursor:pointer;margin:0;}.tz-wl__row.is-sel{background:#F2FBF8;border-color:#9FE1CB;}.tz-wl__selbar{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px 16px;border-top:0.5px solid #d7e9ec;background:#E1F5EE;flex-wrap:wrap;}.tz-wl__selcount{font-size:0.82rem;font-weight:600;color:#0F6E56;}.tz-wl__schedule{display:inline-flex;align-items:center;gap:7px;border:0;background:#0F6E56;color:#fff;border-radius:11px;padding:9px 15px;font-size:0.84rem;font-weight:600;cursor:pointer;}.tz-wl__newlist{display:inline-flex;align-items:center;gap:6px;border:0;background:linear-gradient(135deg,#00838d,#00b0a6);color:#fff;border-radius:11px;padding:9px 15px;font-size:0.84rem;font-weight:600;cursor:pointer;box-shadow:0 3px 10px rgba(0,131,141,.28);font-family:inherit;}.tz-wl__newlist:hover{filter:brightness(1.05);}.liquid-ios26 .tz-wl__newlist{border:0!important;background:linear-gradient(135deg,#00838d,#00b0a6)!important;color:#fff!important;border-radius:11px!important;padding:9px 15px!important;font-size:0.84rem!important;font-weight:600!important;box-shadow:0 3px 10px rgba(0,131,141,.28)!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important;width:auto!important;height:auto!important;min-height:0!important;}.tz-wl__card{border:1px solid #dbe7e9;border-radius:13px;background:#fff;margin-bottom:10px;overflow:hidden;box-shadow:0 3px 12px rgba(3,42,48,.05);}.tz-wl__chead{display:flex;align-items:center;gap:9px;padding:11px 13px;cursor:pointer;flex-wrap:wrap;}.tz-wl__chead:hover{background:#fafdfd;}.tz-wl__chev{flex:0 0 auto;color:#9bb0b3;font-size:0.8rem;line-height:1;transition:transform .18s;}.tz-wl__card.is-collapsed .tz-wl__chev{transform:rotate(-90deg);}.tz-wl__cico{flex:0 0 auto;width:28px;height:28px;border-radius:8px;background:#E1F5EE;border:1px solid #bfe6d6;display:flex;align-items:center;justify-content:center;font-size:0.95rem;}.tz-wl__cmeta{font-size:0.74rem;color:#7c8a8d;}.tz-wl__ctermwrap{margin-left:auto;display:inline-flex;align-items:center;gap:8px;flex-wrap:wrap;justify-content:flex-end;}.tz-wl__cbody{border-top:1px solid #eef3f4;padding:10px 13px 13px;}.tz-wl__card.is-collapsed .tz-wl__cbody{display:none;}.tz-wl__toolbar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:0 0 10px;}.tz-wl__toolbar--empty{margin:12px 0 0;}.tz-wl__toolbar .tz-wl__gadd{margin-left:0;}.tz-wl__schedall{display:inline-flex;align-items:center;gap:5px;border:0;background:#0F6E56;color:#fff;border-radius:10px;padding:7px 13px;font-size:0.8rem;font-weight:600;cursor:pointer;margin-left:auto;white-space:nowrap;font-family:inherit;}.tz-wl__schedall:hover{filter:brightness(1.06);}.tz-wl__dellist{border:1px solid #F0B7B7;background:#fff;color:#A32D2D;border-radius:10px;padding:7px 12px;font-size:0.8rem;font-weight:600;cursor:pointer;font-family:inherit;}.tz-wl__dellist:hover{background:#FCEBEB;}.tz-wl__emptybox{text-align:center;color:#7c8a8d;font-size:0.84rem;line-height:1.6;border:1px dashed #cfdee0;border-radius:10px;padding:14px;}.tz-modal #tzNlName{width:100%;font-size:0.95rem;font-family:inherit;color:#0f2b33;border:1px solid #cfe0e3;border-radius:9px;padding:9px 11px;box-sizing:border-box;outline:none;}.liquid-ios26 .tz-wl__schedall{border:0!important;background:#0F6E56!important;color:#fff!important;border-radius:10px!important;padding:7px 13px!important;font-size:0.8rem!important;font-weight:600!important;box-shadow:none!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important;width:auto!important;height:auto!important;min-height:0!important;margin-left:auto!important;}.liquid-ios26 .tz-wl__dellist{border:1px solid #F0B7B7!important;background:#fff!important;color:#A32D2D!important;border-radius:10px!important;padding:7px 12px!important;font-size:0.8rem!important;font-weight:600!important;box-shadow:none!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important;width:auto!important;height:auto!important;min-height:0!important;}.liquid-ios26 .tz-wl__toolbar .tz-wl__gadd{margin-left:0!important;}.liquid-ios26 .tz-modal #tzNlName{background:#fff!important;border:1px solid #cfe0e3!important;border-radius:9px!important;box-shadow:none!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important;color:#0f2b33!important;width:100%!important;}.tz-wl__schedule:hover{background:#0c5a47;}.tz-wl__schedule:disabled{background:#9FE1CB;color:#fff;cursor:not-allowed;}.tz-wlb-row{display:flex;align-items:center;gap:10px;padding:8px 0;border-bottom:0.5px solid #eef2f3;}.tz-wlb-row:last-child{border-bottom:0;}.tz-wlb-nm{flex:1 1 auto;min-width:0;font-size:0.88rem;color:#0f2b33;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}.tz-wlb-tm{flex:0 0 auto;font-size:0.86rem;font-weight:600;color:#0F6E56;}.tz-wlb-cap{font-size:0.74rem;color:#5b6672;}.tz-overdue{background:#FFF3E0;border:1px solid #FFC56E;border-radius:12px;padding:10px 14px;margin:0 0 14px;}.tz-overdue__head{display:flex;align-items:center;justify-content:space-between;gap:8px;cursor:pointer;font-weight:600;color:#A35F00;}.tz-overdue__list{margin:8px 0 0;display:none;}.tz-overdue.is-open .tz-overdue__list{display:block;}.tz-grid{background:#fff;border:0.5px solid #d7e9ec;border-radius:14px;overflow:hidden;}.tz-grid__head{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));background:#f2fafb;border-bottom:1px solid #b9d2d6;}.tz-grid__head div{padding:8px 6px;text-align:center;font-size:0.75rem;font-weight:600;color:#5b6672;text-transform:uppercase;letter-spacing:0.04em;}.tz-grid__head div.is-wknd{background:#DEE7F1;color:#0C447C;}.tz-grid__body{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));}.tz-cell{height:184px;box-sizing:border-box;display:flex;flex-direction:column;align-items:flex-start;border-bottom:1px solid #c9dde0;border-right:1px solid #c9dde0;padding:6px;cursor:pointer;position:relative;background:#fff;transition:background .12s;}.tz-cell.is-absence{background:repeating-linear-gradient(45deg,#eceff1,#eceff1 6px,#dfe4e7 6px,#dfe4e7 12px) !important;}.tz-abs-lbl{font-size:0.62rem;font-weight:600;color:#5F6B70;background:#fff;border:0;border-radius:5px;padding:1px 6px;align-self:flex-start;margin-top:auto;cursor:pointer;font-family:inherit;line-height:1.3;}.tz-abs-lbl:hover{background:#eef3f4;color:#37474f;box-shadow:0 0 0 1px #cfd8dc;}.tz-wx__cell.is-absence,.tz-wb-free.is-absence{background:repeating-linear-gradient(45deg,#eceff1,#eceff1 6px,#dfe4e7 6px,#dfe4e7 12px) !important;}.tz-wcol__abs{font-size:0.6rem;font-weight:600;color:#5F6B70;background:#fff;border:0;border-radius:5px;padding:0 5px;margin-left:3px;cursor:pointer;font-family:inherit;line-height:1.4;}.tz-wcol__abs:hover{background:#eef3f4;color:#37474f;box-shadow:0 0 0 1px #cfd8dc;}.tz-abs-banner{background:repeating-linear-gradient(45deg,#eceff1,#eceff1 6px,#dfe4e7 6px,#dfe4e7 12px);border:0.5px solid #cdd4d8;border-radius:12px;padding:10px 12px;margin:0 0 10px;}.tz-abs-banner span{background:#fff;border-radius:7px;padding:6px 10px;display:inline-flex;align-items:center;gap:7px;font-size:0.9rem;font-weight:600;color:#5F6B70;}.tz-agenda__day.is-absence{background:repeating-linear-gradient(45deg,#eceff1,#eceff1 6px,#dfe4e7 6px,#dfe4e7 12px);}.tz-cell__foot{display:flex;align-items:center;gap:6px;margin-top:auto;min-height:0;}.tz-chip__mk{display:inline-flex;align-items:center;justify-content:center;width:14px;height:14px;border-radius:50%;color:#fff;font-size:9px;line-height:1;font-weight:700;margin-right:5px;flex:0 0 auto;}.tz-chip__mk--v{background:#34C759;}.tz-chip__mk--x{background:#FF3B30;}.tz-cell__chips .tz-chip{display:flex;align-items:center;}.tz-chip__nm{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}.tz-dose{font-weight:700;opacity:0.9;white-space:nowrap;}.tz-cell__chips{flex:1 1 auto;min-height:0;overflow:hidden;align-self:stretch;}.tz-cell:nth-child(7n){border-right:0;}.tz-cell:hover{background:#f7fcfd;}.tz-cell.is-other{background:#fafcfc;color:#9aa8aa;}.tz-cell.is-selected{background:#F5FBFB;box-shadow:inset 0 0 0 2px #00838d;border-radius:8px;}.tz-cell__num{font-size:0.82rem;font-weight:600;color:#0f2b33;display:inline-flex;align-items:center;justify-content:center;min-width:24px;height:24px;border-radius:12px;}.tz-cell.is-other .tz-cell__num{color:#9aa8aa;}.tz-cell.is-today .tz-cell__num{background:#00838d;color:#fff;}.tz-chip{display:block;margin-top:3px;font-size:0.7rem;line-height:1.25;padding:2px 6px;border-radius:6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#0B5C84;background:#E1F2FB;border-left:3px solid #0A93D8;}.tz-chip.is-done{background:#f0f3f4;border-left-color:#9aa8aa;color:#9aa8aa;text-decoration:line-through;}.tz-chip.tz-cat-treatment{border-left-color:#1FB84C;background:#E2F7E8;color:#15722F;}.tz-chip.tz-cat-followup{border-left-color:#0062E6;background:#E0EBFF;color:#073F94;}.tz-chip.tz-cat-observation{border-left-color:#0A93D8;background:#E1F2FB;color:#0B5C84;}.tz-chip.tz-cat-wynik{border-left-color:#4744C9;background:#E9E9FB;color:#302D9C;}.tz-chip.tz-cat-uni{border-left-color:#F08600;background:#FFEED2;color:#8A4E00;}.tz-chip.tz-cat-duty{border-left-color:#F0291E;background:#FFE5E3;color:#A81C14;}.tz-chip.tz-cat-clinic{border-left-color:#F0B800;background:#FFF3C7;color:#7A5C00;}.tz-chip.tz-cat-clinicnfz{border-left-color:#9A36D0;background:#F0E2FA;color:#6C1F9E;}.tz-chip.tz-cat-act{border-left-color:#76767C;background:#ECECEE;color:#46464B;}.tz-chip--more{font-size:0.66rem;color:#5b6672;font-weight:600;cursor:pointer;white-space:nowrap;flex:0 0 auto;}.tz-chip--more:hover{color:#00838d;text-decoration:underline;}.tz-day-panel{margin-top:14px;background:#fff;border:0.5px solid #d7e9ec;border-radius:14px;padding:14px 16px;}.tz-day-panel h2{margin:0 0 10px;font-size:1.02rem;color:#0f2b33;display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;}.tz-day-panel h2 button{border:0.5px solid #d7e9ec;background:#fff;border-radius:8px;padding:4px 10px;font-size:0.76rem;cursor:pointer;color:#00838d;font-weight:600;}.tz-row{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;padding:9px 0;border-bottom:0.5px solid #eef4f5;}.tz-row:last-child{border-bottom:0;}.tz-row.is-done .tz-row__title{ text-decoration:line-through;opacity:0.6;}.tz-row.is-overdue{background:#FFF3E0;border-radius:10px;padding:9px 10px;border-bottom:0;margin-bottom:5px;}.tz-row__main{min-width:0;flex:1 1 auto;}.tz-row__patient{font-weight:600;color:var(--cat-c,#00838d);font-size:0.88rem;}.tz-row__title{color:#0f2b33;font-size:0.92rem;margin-top:1px;word-break:break-word;}.tz-row__meta{font-size:0.75rem;color:#5b6672;margin-top:2px;}.tz-badge{display:inline-block;font-size:0.68rem;font-weight:600;padding:1px 7px;border-radius:8px;background:var(--cat-bg,#eef6f7);color:var(--cat-c,#00606a);margin-right:6px;}.tz-badge--time{background:#1F7A3D !important;color:#fff !important;}.tz-actions{display:flex;gap:6px;flex:0 0 auto;flex-wrap:wrap;justify-content:flex-end;}.tz-actions button{border:0.5px solid #d7e9ec;background:#fff;border-radius:8px;padding:5px 9px;font-size:0.78rem;cursor:pointer;color:#0f2b33;}.tz-actions button:hover{background:#f2fafb;}.tz-actions .tz-done-btn{border-color:#00838d;color:#00838d;font-weight:600;}.tz-empty{color:#5b6672;font-size:0.88rem;padding:6px 0;}.tz-postpone-menu{position:absolute;z-index:1000010;background:#fff;border:0.5px solid #d7e9ec;border-radius:10px;box-shadow:0 8px 28px rgba(0,60,80,0.18);padding:4px;}.tz-postpone-menu button{display:block;width:100%;text-align:left;border:0;background:transparent;padding:7px 12px;border-radius:7px;cursor:pointer;font-size:0.85rem;color:#0f2b33;}.tz-postpone-menu button:hover{background:#f2fafb;}.tz-row--c{align-items:center;gap:8px;padding:8px 2px;}.tz-time-pill{display:inline-flex;align-items:center;justify-content:center;min-width:48px;font-size:0.74rem;font-weight:700;color:#fff;background:#1F7A3D;border-radius:7px;padding:3px 7px;flex:0 0 auto;}.tz-time-pill.is-all{background:var(--cat-bg,#eef4f5);color:var(--cat-c,#5b6672);font-size:0.58rem;line-height:1.12;font-weight:600;padding:3px 6px;text-transform:none;}.tz-time-pill.is-done-pill{background:#c6d4d6;color:#fff;}.tz-row--c .tz-row__line{display:flex;align-items:baseline;gap:5px;min-width:0;white-space:nowrap;overflow:hidden;}.tz-row--c .tz-row__patient{font-size:0.88rem;flex:0 1 auto;overflow:hidden;text-overflow:ellipsis;}.tz-row__title-in{font-size:0.82rem;color:#5b6672;flex:1 1 auto;overflow:hidden;text-overflow:ellipsis;}.tz-row__title-in.is-done-tt{text-decoration:line-through;opacity:0.6;}.tz-row--c .tz-row__meta{display:flex;gap:6px;flex-wrap:wrap;margin-top:2px;}.tz-mini{font-size:0.66rem;background:var(--cat-bg,#eef4f5);color:var(--cat-c,#5b6672);border-radius:5px;padding:1px 6px;}.tz-row--strip{background:var(--cat-bg,#E1F2FB);border-left:4px solid var(--cat-a,#0A93D8);border-radius:0 12px 12px 0;padding:11px 12px;margin-bottom:7px;border-bottom:0;align-items:center;}.tz-row--strip .tz-row__patient{font-size:1rem;color:#0f2b33;}.tz-row--strip .tz-row__title{font-size:0.82rem;color:var(--cat-c,#0E6E99);margin-top:1px;}.tz-row--strip .tz-row__meta{color:var(--cat-c,#0E6E99);opacity:0.85;}.tz-row--strip .tz-badge{background:transparent;color:var(--cat-c,#0E6E99);padding:0 6px 0 0;}.tz-row--strip.is-done{opacity:0.62;}.tz-row__time{min-width:54px;flex:0 0 auto;font-size:1.05rem;font-weight:600;color:#0f2b33;}.tz-row__time.is-all{font-size:0.66rem;font-weight:600;color:var(--cat-c,#5b6672);line-height:1.15;}.tz-row--strip.is-done .tz-row__time{text-decoration:line-through;}.tz-row--strip.tz-row--c .tz-time-pill{background:transparent;color:#0f2b33;font-size:1.05rem;font-weight:600;min-width:54px;justify-content:flex-start;padding:0;border-radius:0;}.tz-row--strip.tz-row--c .tz-time-pill.is-all{font-size:0.66rem;color:var(--cat-c,#5b6672);text-align:left;}.tz-row--strip.tz-row--c .tz-time-pill.is-done-pill{background:transparent;color:#0f2b33;text-decoration:line-through;}.tz-row--strip.tz-row--c .tz-row__line{display:block;white-space:normal;overflow:visible;}.tz-row--strip.tz-row--c .tz-row__patient{display:block;font-size:1rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}.tz-row--strip.tz-row--c .tz-row__title-in{display:block;font-size:0.82rem;color:var(--cat-c,#0E6E99);margin-top:1px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}.tz-row--strip.tz-row--c .tz-mini{background:transparent;color:var(--cat-c,#0E6E99);padding:0 6px 0 0;}@media (pointer: coarse){.tz-row--strip .tz-actions{display:none;}.tz-row--strip{cursor:pointer;}}.tz-cat-followup{--cat-c:#073F94;--cat-bg:#E0EBFF;--cat-a:#0062E6;}.tz-cat-observation{--cat-c:#0B5C84;--cat-bg:#E1F2FB;--cat-a:#0A93D8;}.tz-cat-treatment{--cat-c:#15722F;--cat-bg:#E2F7E8;--cat-a:#1FB84C;}.tz-cat-wynik{--cat-c:#302D9C;--cat-bg:#E9E9FB;--cat-a:#4744C9;}.tz-cat-procedura{--cat-c:#0F6E56;--cat-bg:#E1F5EE;--cat-a:#1D9E75;}.tz-chip.tz-cat-procedura{border-left-color:#1D9E75;background:#E1F5EE;color:#0F6E56;}.tz-wb.tz-cat-procedura{border-left-color:#1D9E75;background:#E1F5EE;color:#0F6E56;}.tz-wb.tz-cat-procedura i{color:#04342C;}.tz-cat-reservation{--cat-c:#0F6E56;--cat-bg:#E9F7F1;--cat-a:#1D9E75;}.tz-chip.tz-cat-reservation{border:1.5px dashed #1D9E75;border-left:3px solid #1D9E75;background:#E9F7F1;color:#0F6E56;font-weight:600;}.tz-wb.tz-cat-reservation,.tz-hcard.tz-cat-reservation{border:2px dashed #1D9E75;background:repeating-linear-gradient(135deg,#E9F7F1,#E9F7F1 9px,#ffffff 9px,#ffffff 18px);color:#0F6E56;}.tz-wb.tz-cat-reservation i,.tz-hcard.tz-cat-reservation i{color:#0A5A48;font-style:normal;}.tz-hcard.tz-cat-procedura{border-left-color:#1D9E75;}.tz-tl__dot.tz-cat-procedura{background:#1D9E75;}.tz-dot.tz-cat-procedura{background:#1D9E75;}.tz-cat-uni{--cat-c:#8A4E00;--cat-bg:#FFEED2;--cat-a:#F08600;}.tz-cat-clinic{--cat-c:#7A5C00;--cat-bg:#FFF3C7;--cat-a:#F0B800;}.tz-cat-clinicnfz{--cat-c:#6C1F9E;--cat-bg:#F0E2FA;--cat-a:#9A36D0;}.tz-cat-duty{--cat-c:#A81C14;--cat-bg:#FFE5E3;--cat-a:#F0291E;}.tz-cat-act{--cat-c:#46464B;--cat-bg:#ECECEE;--cat-a:#76767C;}.tz-cat-absence{--cat-c:#5F6B70;--cat-bg:repeating-linear-gradient(45deg,#eceff1,#eceff1 6px,#dfe4e7 6px,#dfe4e7 12px);--cat-a:#aab4b8;}.tz-row.is-noshow .tz-row__patient,.tz-row.is-noshow .tz-row__title,.tz-row.is-noshow .tz-row__title-in,.tz-row.is-noshow .tz-row__meta{color:#C2271D !important;text-decoration-color:#C2271D;}.tz-row.is-noshow .tz-time-pill.is-done-pill{background:#C2271D;color:#fff;}.tz-chip.is-noshow{background:#FFEBEA;border-left-color:#C2271D;color:#C2271D;}.tz-wb.is-noshow{background:#FFEBEA;border-left-color:#C2271D;color:#C2271D;}.tz-wb.is-noshow i{color:#C2271D;}.tz-dot.is-noshow{background:#C2271D;opacity:0.7;}.tz-hcard.is-noshow{opacity:0.75;}.tz-hcard.is-noshow .tz-hcard__nm,.tz-hcard.is-noshow .tz-hcard__tt{color:#C2271D;text-decoration-color:#C2271D;}.tz-actions .tz-noshow-btn,.tz-pop__grid .tz-noshow-btn{border-color:#C2271D !important;color:#C2271D !important;font-weight:600;}.tz-wx{background:#fff;border:0.5px solid #d7e9ec;border-radius:14px;overflow:hidden;}.tz-wx__row{display:grid;grid-template-columns:56px repeat(7,minmax(0,1fr));border-top:1px solid #e2edef;}.tz-wx__row.is-full-hour{border-top:1px solid #c9dde0;}.tz-wx__head{border-top:0;background:#f2fafb;border-bottom:1px solid #b9d2d6;}.tz-wx__hh{text-align:right;padding:7px 8px 0 0;font-size:0.78rem;color:#46606a;font-weight:600;}.tz-wx__hh.is-half{font-size:0.7rem;color:#8aa3aa;font-weight:400;}.tz-wx__dh{padding:7px 6px;text-align:center;font-size:0.75rem;font-weight:600;color:#5b6672;cursor:pointer;border-left:0.5px solid #e7f1f3;}.tz-wx__dh:hover{background:#e9f5f6;}.tz-wx__dh .tz-wcol__num{display:inline-flex;align-items:center;justify-content:center;min-width:22px;height:22px;border-radius:11px;margin-left:3px;}.tz-wx__dh.is-today .tz-wcol__num{background:#00838d;color:#fff;}.tz-wx__dh.is-holiday .tz-wcol__num{color:#C2271D;}.tz-wx__dh.is-today.is-holiday .tz-wcol__num{color:#fff;}.tz-wx__all{background:#fbfdfe;}.tz-wx__bodyrel{position:relative;}.tz-wx__bodyrel .tz-wx__row{height:var(--tz-slot-h,60px);box-sizing:border-box;}.tz-now{position:absolute;left:0;right:0;top:0;height:0;z-index:6;pointer-events:none;display:none;}.tz-now.is-on{display:block;}.tz-now__line{position:absolute;left:56px;right:0;top:0;border-top:2px solid #FF3B30;}.tz-now__dot{position:absolute;top:-5px;width:11px;height:11px;border-radius:50%;background:#FF3B30;border:2px solid #fff;box-sizing:border-box;}.tz-now__lbl{position:absolute;top:-8px;left:3px;font-size:0.58rem;font-weight:700;color:#fff;background:#FF3B30;border-radius:4px;padding:1px 4px;line-height:1.3;}.tz-wx__cell{border-left:1px solid #d6e6e9;}.tz-wx__cell.is-wknd,.tz-wb-free.is-wknd{background:#EDF2F8;}.tz-wx__cell.is-duty,.tz-wb-free.is-duty{background:#FFEBEA;}.tz-wx__dh.is-wknd{background:#DEE7F1;color:#0C447C;}.tz-wx__dh.is-holiday{background:#FFEBEA;color:#C2271D;}.tz-wx__dh.is-today{background:#E6F5F6;color:#00606a;font-weight:600;}.tz-wx__dh.is-duty{background:#FFEBEA;color:#C2271D;}.tz-cell.is-wknd{background:#EDF2F8;}.tz-cell.is-duty{background:#FFEBEA;}.tz-cell.is-duty.is-other{background:#FBEFEF;}.tz-cell.is-wknd.is-other{background:#F3F6FA;}.tz-wx__cell--all{cursor:pointer;min-height:34px;padding:3px;display:flex;flex-direction:column;gap:3px;}.tz-wb{font-size:0.7rem;color:#0B5C84;background:#E1F2FB;border-left:3px solid #0A93D8;border-radius:0 6px 6px 0;padding:3px 7px;overflow:hidden;cursor:pointer;}.tz-wb--tail{opacity:.72;font-style:italic;}.tz-tail-row{display:flex;align-items:center;gap:6px;font-size:12.5px;color:#5b6672;background:#f4f7f8;border:0.5px solid #e2ecee;border-radius:9px;padding:6px 10px;margin:2px 0 6px;cursor:pointer;}.tz-wb b{display:block;font-weight:400;font-size:11px;line-height:1.1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}.tz-wb i{display:block;font-style:normal;font-weight:500;font-size:14px;line-height:1.1;color:#06303A;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}.tz-wb .tz-wb__d{display:block;font-weight:400;font-size:11px;line-height:1.1;opacity:0.9;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}.tz-wb .tz-wb__d em{font-style:italic;}.tz-wb.tz-cat-treatment i{color:#0E3D20;}.tz-wb.tz-cat-followup i{color:#04203F;}.tz-wb.tz-cat-wynik i{color:#211F70;}.tz-wb.tz-cat-uni i{color:#5A3300;}.tz-wb.tz-cat-duty i{color:#75130D;}.tz-wb.tz-cat-clinic i{color:#4F3D00;}.tz-wb.tz-cat-clinicnfz i{color:#4A1570;}.tz-wb.tz-cat-act i{color:#2E2E32;}.tz-chip.tz-cat-duty{color:#A81C14;}.tz-wb.is-done i{color:#9aa8aa;}.tz-wb:hover{filter:brightness(0.97);}.tz-wb.tz-cat-treatment{border-left-color:#1FB84C;background:#E2F7E8;color:#15722F;}.tz-wb.tz-cat-followup{border-left-color:#0062E6;background:#E0EBFF;color:#073F94;}.tz-wb.tz-cat-observation{border-left-color:#0A93D8;background:#E1F2FB;color:#0B5C84;}.tz-wb.tz-cat-wynik{border-left-color:#4744C9;background:#E9E9FB;color:#302D9C;}.tz-wb.tz-cat-uni{border-left-color:#F08600;background:#FFEED2;color:#8A4E00;}.tz-wb.tz-cat-duty{border-left-color:#F0291E;background:#FFE5E3;color:#A81C14;}.tz-wb.tz-cat-clinic{border-left-color:#F0B800;background:#FFF3C7;color:#7A5C00;}.tz-wb.tz-cat-clinicnfz{border-left-color:#9A36D0;background:#F0E2FA;color:#6C1F9E;}.tz-wb.tz-cat-act{border-left-color:#76767C;background:#ECECEE;color:#46464B;}.tz-wb.is-done{background:#f0f3f4;border-left-color:#9aa8aa;color:#9aa8aa;text-decoration:line-through;}.tz-wb--ov.is-wdone::after,.tz-wb--band.is-wdone::after{content:"\\2713";position:absolute;top:2px;right:3px;width:14px;height:14px;border-radius:50%;background:#34C759;color:#fff;font-size:9px;line-height:14px;text-align:center;font-weight:700;}.tz-wb--ov.is-wnoshow::after,.tz-wb--band.is-wnoshow::after{content:"\\2715";background:#FF3B30;}.tz-wb-free{background:transparent;border:0;border-left:1px solid #d6e6e9;cursor:pointer;padding:0;}.tz-wb-free:hover{background:#f2fafb;}.tz-wb-free.is-wknd:hover{background:#E2EAF4;}.tz-wx .tz-wb,.tz-wx .tz-wb *{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;}.tz-wb.is-drag-src{opacity:0.35;}.tz-wb--ghost{cursor:grabbing;}.tz-wb--ghost.tz-wb--copy{cursor:copy;}.tz-wb--ghost.tz-wb--copy::after{content:"+";position:absolute;top:-9px;right:-9px;width:20px;height:20px;border-radius:50%;background:#0F6E56;color:#fff;font-size:15px;font-weight:700;line-height:20px;text-align:center;box-shadow:0 2px 6px rgba(0,40,48,0.3);z-index:1;}.tz-wx__dropind{position:absolute;z-index:3;border:2px dashed #00838d;border-radius:6px;background:rgba(0,131,141,0.10);pointer-events:none;box-sizing:border-box;}.tz-wx__dropind span{position:absolute;top:1px;left:4px;font-size:0.66rem;font-weight:700;color:#00606a;background:#fff;border-radius:4px;padding:0 4px;}.tz-wx__cell--all.is-drop{background:#d9f1f3;box-shadow:inset 0 0 0 2px #00838d;}.tz-day-panel .tz-hcard,.tz-day-panel .tz-hcard *,.tz-day-panel .tz-row,.tz-day-panel .tz-row *{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;}.tz-noselect,.tz-noselect *{-webkit-user-select:none !important;user-select:none !important;-webkit-touch-callout:none !important;}.tz-hcard.is-drag-src{opacity:0.35;}.tz-hslot.is-drop-row{background:#e6f6f7;box-shadow:inset 0 0 0 2px #00838d;border-radius:8px;}.tz-dropall{border:2px dashed #00838d;border-radius:10px;background:rgba(0,131,141,0.08);color:#00606a;font-size:0.78rem;font-weight:600;text-align:center;padding:10px 8px;margin:0 0 8px;}.tz-dropall.is-drop{background:#d9f1f3;}.tz-hbubble{position:fixed;z-index:1000003;background:#04342C;color:#fff;font-size:0.78rem;font-weight:700;border-radius:7px;padding:3px 8px;pointer-events:none;transform:translate(-100%,-50%);}.tz-wb--ov{position:absolute;z-index:2;box-sizing:border-box;margin:0;display:flex;flex-direction:column;justify-content:space-between;box-shadow:0 1px 3px rgba(0,40,48,0.14);}.tz-wb--ov.is-min{padding:1px 6px;justify-content:center;}.tz-wb--band{position:absolute;z-index:1;box-sizing:border-box;margin:0;display:flex;flex-direction:column;justify-content:flex-start;padding:3px 8px;opacity:0.78;}.tz-pop{position:absolute;z-index:1000001;width:262px;background:#fff;border:0.5px solid #cfe3e6;border-radius:12px;box-shadow:0 14px 36px rgba(0,40,48,0.2);overflow:hidden;}.tz-pop__head{padding:11px 13px 9px;border-bottom:0.5px solid #e7f1f3;}.tz-pop__nm{font-size:0.95rem;font-weight:700;color:var(--cat-c,#0E6E99);}.tz-pop__sub{font-size:0.72rem;color:#5b6672;margin-top:2px;}.tz-pop__ttl{font-size:0.82rem;color:#0f2b33;margin-top:4px;}.tz-pop__body{padding:9px 13px;font-size:0.82rem;line-height:1.45;color:#0f2b33;background:#FBFDFE;border-bottom:0.5px solid #e7f1f3;max-height:120px;overflow-y:auto;white-space:pre-wrap;}.tz-pop__grid{display:grid;grid-template-columns:1fr 1fr;gap:7px;padding:10px;}.tz-pop__grid button:nth-child(odd):last-child{grid-column:1/-1;}.tz-hcard--wide{gap:12px;padding:9px 12px;}.tz-hcard--wide .tz-hcard__nm{flex:0 0 auto;font-size:0.92rem;}.tz-hcard--wide .tz-hcard__tt{flex:1 1 auto;}.tz-hcard--wide .tz-actions{flex:0 0 auto;}.tz-hslot > .tz-hcard--wide{flex:1 1 auto;min-width:0;}.tz-hours{margin-top:4px;}.tz-hslot{display:flex;align-items:flex-start;gap:8px;padding:2px 0;}.tz-hh{width:44px;flex:0 0 auto;text-align:right;font-size:0.72rem;color:#9aa8aa;padding-top:7px;}.tz-hfree{flex:1;height:26px;border:0;background:transparent;border-top:1px dashed #d7e9ec;margin-top:12px;cursor:pointer;padding:0;}.tz-hcards{flex:1;min-width:0;display:flex;flex-direction:column;gap:4px;}.tz-dxrel{position:relative;}.tz-hslot--grid{height:var(--tz-slot-h,60px);box-sizing:border-box;border-top:1px dashed #d7e9ec;padding:0;gap:8px;}.tz-hslot--grid.is-full{border-top:1px solid #c9dde0;}.tz-hslot--grid .tz-hh{padding-top:4px;}.tz-hslot--grid .tz-hfree{height:100%;margin-top:0;border-top:0;border-left:1px solid #e2edef;}.tz-hcard--abs{position:absolute;z-index:2;box-sizing:border-box;overflow:hidden;align-items:flex-start;padding-top:6px;box-shadow:0 1px 3px rgba(0,40,48,0.14);}.tz-hcard--band{z-index:1;opacity:0.8;}.tz-hcard{display:flex;align-items:center;gap:8px;background:var(--cat-bg,#f2fafb);border-left:3px solid #00838d;border-radius:0 9px 9px 0;padding:7px 9px;}.tz-hcard.tz-cat-followup{border-left-color:#0062E6;}.tz-hcard.tz-cat-treatment{border-left-color:#1FB84C;}.tz-hcard.tz-cat-observation{border-left-color:#0A93D8;}.tz-hcard.tz-cat-wynik{border-left-color:#4744C9;}.tz-hcard.tz-cat-uni{border-left-color:#F08600;}.tz-hcard.tz-cat-duty{border-left-color:#F0291E;}.tz-hcard.tz-cat-clinic{border-left-color:#F0B800;}.tz-hcard.tz-cat-clinicnfz{border-left-color:#9A36D0;}.tz-hcard.tz-cat-act{border-left-color:#76767C;}.tz-hcard.is-done{opacity:0.55;}.tz-hcard.is-done .tz-hcard__tt{text-decoration:line-through;}.tz-hcard__main{flex:1;min-width:0;}.tz-hcard__nm{font-size:0.86rem;font-weight:600;color:var(--cat-c,#0f2b33);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}.tz-hcard__tt{font-size:0.76rem;color:#5b6672;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}.tz-daymore{position:absolute;z-index:4;box-sizing:border-box;display:flex;align-items:center;justify-content:center;gap:1px;background:#0F6E56;color:#fff;border:0;border-radius:6px;font-size:0.72rem;font-weight:600;cursor:pointer;padding:0 4px;line-height:1.1;overflow:hidden;white-space:nowrap;box-shadow:0 1px 3px rgba(0,40,48,0.2);}.tz-daymore:hover{background:#0c5a47;}.tz-daymore__lbl{font-weight:500;}.tz-daymore-pop__date{font-size:0.75rem;color:#5b6672;margin-bottom:2px;}.tz-daymore-pop__list{display:flex;flex-direction:column;gap:4px;max-height:50vh;overflow:auto;padding:2px;}.tz-daymore-pop__it{display:flex;gap:0;align-items:center;text-align:left;border:0;background:var(--cat-bg,#E1F2FB);border-left:3px solid var(--cat-a,#0A93D8);border-radius:0 7px 7px 0;padding:6px 9px;cursor:pointer;width:100%;}.tz-daymore-pop__it:hover{filter:brightness(0.97);}.tz-daymore-pop__t{font-size:0.72rem;font-weight:600;color:var(--cat-c,#0f2b33);flex:0 0 auto;margin-right:6px;}.tz-daymore-pop__n{font-size:0.82rem;color:var(--cat-c,#33464e);flex:1 1 auto;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}.tz-swipe-wrap{position:relative;overflow:hidden;}.tz-swipe-bg{position:absolute;inset:0;display:none;align-items:center;justify-content:flex-end;padding-right:20px;background:#C2271D;color:#fff;font-weight:600;font-size:0.9rem;border-radius:10px;cursor:pointer;}.tz-swipe-wrap.is-swiping .tz-swipe-bg,.tz-swipe-wrap.is-open-swipe .tz-swipe-bg{display:flex;}.tz-swipe-wrap .tz-row{position:relative;background:#fff;transition:transform .22s ease;touch-action:pan-y;}.tz-swipe-wrap .tz-row--strip{background:var(--cat-bg,#E1F2FB);}.tz-swipe-wrap.is-swiping .tz-row{transition:none;}.tz-swipe-wrap.is-removing{max-height:0 !important;opacity:0;transition:max-height .25s ease,opacity .2s ease;}.tz-undo-toast{position:fixed;left:50%;transform:translateX(-50%);bottom:calc(var(--vilda-dol-wolny,env(safe-area-inset-bottom,0px)) + 16px);transition:bottom .22s ease;background:#0f2b33;color:#fff;border-radius:12px;padding:10px 16px;display:flex;gap:16px;align-items:center;z-index:1000002;font-size:0.9rem;box-shadow:0 8px 24px rgba(0,0,0,0.3);white-space:nowrap;}.liquid-ios26 .tz-undo-toast button{background:transparent !important;border:0 !important;color:#5DCAA5 !important;font-weight:700 !important;box-shadow:none !important;backdrop-filter:none !important;-webkit-backdrop-filter:none !important;padding:4px 6px !important;font-size:0.9rem !important;letter-spacing:0.03em;cursor:pointer;}.tz-postpone-menu button.tz-menu-del{color:#C2271D;font-weight:600;border-top:0.5px solid #f3dcdc;margin-top:2px;}.tz-postpone-menu button.tz-menu-del.is-armed{background:#C2271D;color:#fff;}.tz-actions .tz-del-btn{color:#C2271D;border-color:#ecc8c8;}.tz-actions .tz-del-btn.is-armed{background:#C2271D;color:#fff;border-color:#C2271D;font-weight:600;}.tz-week{background:#fff;border:0.5px solid #d7e9ec;border-radius:14px;overflow:hidden;display:grid;grid-template-columns:repeat(7,1fr);}.tz-wcol{border-right:0.5px solid #e7f1f3;min-height:170px;display:flex;flex-direction:column;}.tz-wcol:last-child{border-right:0;}.tz-wcol__head{padding:8px 6px;text-align:center;font-size:0.75rem;font-weight:600;color:#5b6672;background:#f2fafb;border-bottom:0.5px solid #d7e9ec;cursor:pointer;}.tz-wcol__head .tz-wcol__num{display:inline-flex;align-items:center;justify-content:center;min-width:22px;height:22px;border-radius:11px;color:#0f2b33;font-size:0.82rem;margin-left:3px;}.tz-wcol.is-today .tz-wcol__num{background:#00838d;color:#fff;}.tz-wcol__body{padding:5px;display:flex;flex-direction:column;gap:3px;flex:1;cursor:pointer;}.tz-wcol__body:hover{background:#f7fcfd;}.tz-wcol .tz-chip{white-space:normal;}.tz-agenda{background:#eef4f5;border:0.5px solid #d7e9ec;border-radius:16px;padding:10px;display:flex;flex-direction:column;gap:12px;}.tz-allday-stick{position:sticky;top:0;z-index:6;background:#fff;padding:2px 0 6px;}.tz-allday-stick.is-stuck{box-shadow:0 10px 18px -12px rgba(0,40,48,0.35);border-bottom:0.5px solid #d7e9ec;border-radius:0 0 12px 12px;}.tz-allday-sent{height:1px;margin-top:-1px;}.tz-allday-rows{display:grid;grid-template-rows:1fr;transition:grid-template-rows .28s ease;}.tz-allday-rows-in{overflow:hidden;min-height:0;}.tz-allday-stick.is-collapsed .tz-allday-rows{grid-template-rows:0fr;}.tz-allday-mini{display:inline-block;max-width:0;opacity:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;vertical-align:bottom;transition:max-width .28s ease,opacity .25s ease;font-weight:400;color:#5b6672;font-size:0.78rem;margin-left:8px;}.tz-allday-stick.is-collapsed .tz-allday-mini{max-width:58vw;opacity:1;}.tz-allday-stick.is-collapsed{cursor:pointer;}.tz-agenda__day{background:#fff;border:0.5px solid #d7e9ec;border-radius:14px;padding:10px;}.tz-agenda__day.is-today{border:2px solid #1F7A3D;}.tz-agenda__day.is-empty{border-style:dashed;padding:9px 12px;display:flex;align-items:center;gap:8px;}.tz-agenda__emptylbl{font-size:0.84rem;color:#9aa8aa;}.tz-agenda__day.is-wknd .tz-agenda__dayh{background:#E5F1FF;border-radius:9px;padding:7px 8px;margin:0 0 8px;color:#0A5BBF;}.tz-agenda__day.is-wknd.is-empty{background:#F5F9FE;}.tz-agenda__day.is-holiday .tz-agenda__dayh{background:#FFEBEA;border-radius:9px;padding:7px 8px;margin:0 0 8px;color:#C2271D;}.tz-agenda__day .tz-swipe-wrap:last-child .tz-row--strip{margin-bottom:0;}.tz-agenda__dayh{display:flex;align-items:center;gap:8px;padding:0 2px 8px;font-size:0.94rem;font-weight:600;color:#0f2b33;}.tz-agenda__dayh .tz-badge--today{background:#1F7A3D;color:#fff;border-radius:999px;padding:2px 9px;font-size:0.72rem;}.tz-agenda__empty{font-size:0.78rem;color:#9aa8aa;padding:7px 0;border-bottom:0.5px solid #f3f8f9;}.tz-agenda__empty:last-child{border-bottom:0;}.tz-sec-h{font-size:0.8rem;font-weight:600;color:#5b6672;margin:14px 0 4px;}.tz-sec-h.is-overdue{color:#A35F00;}.tz-sec-h.is-done{color:#9aa8aa;}.tz-cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:10px;align-items:start;}.tz-card{background:#fff;border:0.5px solid #d7e9ec;border-radius:12px;padding:12px;}.tz-card.is-overdue{background:#FFF3E0;border-color:#FFC56E;}.tz-card__head{display:flex;align-items:center;gap:10px;margin-bottom:4px;}.tz-card__ava{width:34px;height:34px;border-radius:50%;background:#e6f5f6;color:#00606a;display:flex;align-items:center;justify-content:center;font-weight:600;font-size:0.82rem;flex:0 0 auto;}.tz-card.is-overdue .tz-card__ava{background:#fdba74;color:#7c2d12;}.tz-card__name{font-weight:600;color:#0f2b33;font-size:0.92rem;min-width:0;flex:1;}.tz-card__sub{font-size:0.72rem;color:#A35F00;font-weight:600;}.tz-card__open{border:0.5px solid #d7e9ec;background:#fff;border-radius:8px;padding:4px 10px;font-size:0.74rem;cursor:pointer;color:#00838d;font-weight:600;flex:0 0 auto;}.tz-card__open:hover{background:#f2fafb;}.tz-card .tz-row{padding:7px 0;}.tz-add-btn{height:40px;background:linear-gradient(135deg,#00838d,#00b0a6);color:#fff;border:0;border-radius:12px;padding:0 16px;font-size:0.84rem;font-weight:600;display:inline-flex;align-items:center;gap:7px;cursor:pointer;box-shadow:0 3px 10px rgba(0,131,141,.28);box-sizing:border-box;}.tz-add-btn svg{width:17px;height:17px;}.tz-add-btn:hover{filter:brightness(1.04);}.tz-fab{display:none;}.tz-cell__add{position:absolute;top:4px;right:4px;width:22px;height:22px;border-radius:6px;display:none;align-items:center;justify-content:center;font-size:1rem;line-height:1;cursor:pointer;padding:0;}.tz-cell:hover .tz-cell__add{display:flex;}.tz-wcol__add{margin-left:5px;width:20px;height:20px;border-radius:6px;display:none;align-items:center;justify-content:center;font-size:0.95rem;line-height:1;cursor:pointer;padding:0;vertical-align:middle;}.tz-wcol:hover .tz-wcol__add{display:inline-flex;}.tz-agenda__add{margin-left:auto;width:24px;height:24px;border-radius:7px;display:inline-flex;align-items:center;justify-content:center;font-size:1rem;line-height:1;cursor:pointer;padding:0;flex:0 0 auto;}.tz-agenda__empty{display:flex;align-items:center;gap:8px;}.tz-modal-overlay{position:fixed;inset:0;background:rgba(0,0,0,0.5);display:flex;align-items:center;justify-content:center;z-index:1000001;padding:20px;box-sizing:border-box;}.tz-modal{background:#fff;border-radius:14px;padding:18px 20px;max-width:420px;width:100%;max-height:90vh;overflow-y:auto;display:flex;flex-direction:column;gap:10px;box-sizing:border-box;}@media (min-width:760px){.tz-modal{max-width:600px;padding:20px 24px;}}.tz-modal h3{margin:0;font-size:1.05rem;font-weight:600;color:#0f2b33;}.tz-modal{background:#eef4f6;}.tz-card-sec{background:#fff;border:0.5px solid #cfe3e6;border-radius:12px;padding:12px;box-shadow:0 1px 2px rgba(0,40,48,0.05);}.tz-sec-lbl{margin:0 0 8px;font-size:0.72rem;font-weight:700;letter-spacing:0.05em;color:#00838d;text-transform:uppercase;}.tz-nt-dur{margin-top:8px;display:inline-flex;align-items:center;gap:6px;font-size:0.78rem;font-weight:600;color:#085041;background:#E1F5EE;border-radius:8px;padding:4px 10px;}.tz-nt-durcap{margin:10px 2px 7px;font-size:0.74rem;font-weight:600;color:#5b6672;}.tz-nt-durhint{font-weight:400;color:#9aa7a6;font-size:0.7rem;margin-left:6px;}.tz-nt-mode{display:flex;gap:4px;background:#EDF3F4;border-radius:10px;padding:3px;margin:0 0 12px;}.tz-nt-mode button{flex:1;border:0;background:transparent;border-radius:8px;padding:9px 0;font-size:0.92rem;font-weight:600;color:#5b6672;cursor:pointer;}.tz-nt-mode button.is-on{background:#0F6E56;color:#fff;}.tz-nt-durrow{display:flex;align-items:center;gap:8px;font-size:0.85rem;color:#46606a;}.tz-nt-durrow label{font-weight:600;}.tz-nt-durrow input{width:108px;}.tz-nt-timesrow{display:flex;align-items:flex-start;gap:8px;}.tz-nt-timecol{flex:1 1 0;min-width:0;}.tz-nt-timecol input[type="time"]{text-align:center;font-weight:600;}.tz-nt-timecap{display:block;text-align:center;font-size:0.62rem;font-weight:600;letter-spacing:0.04em;text-transform:uppercase;color:#9aa7a6;margin-top:4px;}.tz-nt-dash{flex:0 0 auto;font-weight:600;color:#46606a;line-height:42px;}.tz-nt-allday{margin-left:auto;border:0.5px solid #cfe3e6;background:#fff;border-radius:8px;padding:6px 10px;font-size:0.82rem;color:#33464e;cursor:pointer;}.tz-nt-allday.is-on{background:#0F6E56;color:#fff;border-color:#0F6E56;}.tz-nt-lockpat{display:flex;align-items:center;gap:10px;background:#EAF5F4;border:0.5px solid #cfe3e6;border-radius:9px;padding:9px 12px;flex-wrap:wrap;}.tz-nt-lockpat__av{width:28px;height:28px;border-radius:50%;background:#0F6E56;color:#E1F5EE;display:flex;align-items:center;justify-content:center;font-size:0.72rem;font-weight:700;flex:0 0 auto;}.tz-nt-lockpat__nm{font-size:0.95rem;font-weight:600;color:#0f2b33;}.tz-nt-lockpat__ic{margin-left:auto;color:#9aa7a6;font-size:0.95rem;}.tz-nt-editperson{flex:0 0 auto;display:inline-flex;align-items:center;gap:4px;border:1px solid #cfe6df;background:#fff;color:#0F6E56;border-radius:8px;padding:5px 10px;font-size:0.76rem;font-weight:600;cursor:pointer;white-space:nowrap;}.tz-nt-editperson:hover{background:#E1F5EE;border-color:#5DCAA5;}.liquid-ios26 .tz-nt-editperson{border:1px solid #cfe6df!important;background:#fff!important;color:#0F6E56!important;border-radius:8px!important;padding:5px 10px!important;font-size:0.76rem!important;font-weight:600!important;cursor:pointer!important;box-shadow:none!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important;width:auto!important;height:auto!important;min-height:0!important;}.liquid-ios26 .tz-nt-editperson:hover{background:#E1F5EE!important;border-color:#5DCAA5!important;color:#0F6E56!important;}.tz-ep-hint{font-size:0.78rem;color:#0F6E56;background:#E1F5EE;border:0.5px solid #9FE1CB;border-radius:8px;padding:8px 10px;margin-bottom:10px;line-height:1.4;}.tz-ep-lbl{display:block;font-size:0.78rem;font-weight:600;color:#5b6672;margin:8px 2px 3px;}.tz-nt-lockpat__cap{font-size:0.7rem;color:#9aa7a6;margin:6px 2px 0;}.tz-nt-mode button.is-disabled{opacity:0.4;pointer-events:none;}.tz-clin-toggle{width:100%;background:#fff;border:0.5px solid #dce8e7;border-radius:12px;padding:13px 15px;display:flex;align-items:center;gap:9px;font-size:0.92rem;color:#0f2b33;cursor:pointer;box-sizing:border-box;transition:background 0.12s ease,border-color 0.12s ease;}.tz-clin-toggle:hover{background:#f5fbfb;border-color:#cfe3e6;}.tz-clin-toggle .tz-clin-ic{font-size:1rem;line-height:1;}.tz-clin-toggle .tz-clin-ttl{font-weight:600;color:#0F6E56;}.tz-clin-toggle .tz-clin-opt{font-weight:400;font-size:0.76rem;color:#9aa7a6;}.tz-clin-toggle .tz-clin-chev{margin-left:auto;width:9px;height:9px;border-right:1.5px solid #7e9a9a;border-bottom:1.5px solid #7e9a9a;transform:rotate(45deg);transition:transform 0.18s ease;flex:0 0 auto;margin-top:-3px;}.tz-clin-toggle[aria-expanded="true"]{border-bottom-left-radius:0;border-bottom-right-radius:0;border-bottom-color:transparent;}.tz-clin-toggle[aria-expanded="true"] .tz-clin-chev{transform:rotate(-135deg);margin-top:2px;}.liquid-ios26 .tz-modal .tz-clin-toggle{width:100% !important;flex:1 1 auto !important;padding:13px 15px !important;border-radius:12px !important;border:0.5px solid #dce8e7 !important;font-size:0.92rem !important;}.liquid-ios26 .tz-modal .tz-clin-toggle[aria-expanded="true"]{border-bottom-left-radius:0 !important;border-bottom-right-radius:0 !important;border-bottom-color:transparent !important;}.tz-clin-body{background:#fff;border:0.5px solid #dce8e7;border-top:0;border-radius:0 0 12px 12px;padding:2px 14px 14px;}.tz-clin-lbl{display:block;font-size:0.74rem;color:#5b6672;font-weight:600;margin:12px 0 4px;}.tz-clin-ta{width:100%;min-height:62px;background:#f2fafb;border:0.5px solid #d7e9ec;border-radius:8px;padding:8px 10px;font-size:0.9rem;color:#0f2b33;box-sizing:border-box;font-family:inherit;resize:vertical;}.tz-clin-sel{width:100%;height:38px;background:#f2fafb;border:0.5px solid #d7e9ec;border-radius:8px;padding:0 10px;font-size:0.9rem;color:#0f2b33;box-sizing:border-box;}.tz-clin-inp{width:100%;height:38px;background:#f2fafb;border:0.5px solid #d7e9ec;border-radius:8px;padding:0 10px;font-size:0.9rem;color:#0f2b33;box-sizing:border-box;}.tz-clin-row{display:flex;gap:8px;}.tz-clin-row > div{flex:1 1 0;min-width:0;}.tz-rep-days{display:flex;gap:5px;flex-wrap:wrap;margin-top:8px;}.tz-rep-days button{width:34px;height:34px;border-radius:50%;border:0.5px solid #cfe3e6;background:#fff;font-size:0.8rem;color:#33464e;cursor:pointer;padding:0;}.tz-rep-days button.is-on{background:#0F6E56;color:#fff;border-color:#0F6E56;font-weight:600;}.tz-rep-endrow{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px;}.tz-rep-tog{display:flex;align-items:center;gap:8px;font-size:0.85rem;color:#33464e;margin-top:8px;}.tz-rep-tog input{width:18px;height:18px;flex:0 0 auto;}.tz-rep-sum{margin-top:10px;background:#E1F5EE;border-radius:9px;padding:8px 10px;font-size:0.78rem;color:#04342C;line-height:1.5;}.tz-pop__series-btn{width:100%;border:0.5px solid #00838d;background:#e6f5f6;color:#00606a;border-radius:9px;padding:9px;font-weight:600;font-size:0.85rem;cursor:pointer;}.tz-pop__series-btn:hover{background:#d8eef0;}.tz-sl__row{display:flex;align-items:center;gap:10px;padding:6px 8px;border-radius:8px;}.tz-sl__row.is-cur{background:#e6f5f6;border:1px solid #00838d;}.tz-sl__ic{width:18px;height:18px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:10px;color:#fff;flex:0 0 auto;}.tz-sl__ic--v{background:#34C759;}.tz-sl__ic--x{background:#FF3B30;}.tz-sl__ic--p{background:transparent;border:1.5px solid #c2ccd0;}.tz-sl__d{font-size:0.75rem;color:#555;width:108px;flex:0 0 auto;}.tz-sl__row.is-cur .tz-sl__d{color:#00606a;font-weight:700;}.tz-sl__t{font-size:0.75rem;color:#0f2b33;}.tz-sl__t .x{color:#b42318;}.tz-pop__series{display:flex;flex-direction:column;gap:6px;padding:0 10px 10px;}.tz-pop__series button{border:0.5px solid #ecc8c8;background:#fff;border-radius:9px;padding:8px 6px;font-size:0.8rem;font-weight:600;color:#C2271D;cursor:pointer;}.tz-pop__series button.is-armed{background:#C2271D;color:#fff;border-color:#C2271D;}#tzNtTime{flex:0 0 112px;text-align:center;font-weight:600;}.tz-nt-daterow input[type="date"]{flex:1 1 auto;}.tz-modal__head{display:flex;align-items:center;justify-content:space-between;gap:10px;}.tz-head-cancel,.tz-head-save{display:none;}.tz-modal__footnote{text-align:center;}.tz-modal label{display:block;font-size:0.78rem;color:#5b6672;margin-bottom:4px;font-weight:500;}.tz-modal input[type="text"],.tz-modal input[type="date"],.tz-modal input[type="time"]{width:100%;height:38px;padding:0 10px;font-size:0.92rem;border:0.5px solid #d7e9ec;border-radius:8px;background:#f2fafb;color:#0f2b33;box-sizing:border-box;}.tz-nt-combo{position:relative;}.tz-nt-list{display:none;position:absolute;top:calc(100% + 4px);left:0;right:0;z-index:40;background:#fff;border:0.5px solid #d7e9ec;border-radius:8px;max-height:158px;overflow-y:auto;box-shadow:0 10px 30px rgba(0,60,80,0.18);}.tz-nt-list.is-open{display:block;}.tz-nt-item{padding:7px 10px;font-size:0.88rem;cursor:pointer;color:#0f2b33;}.tz-nt-item:hover{background:#f2fafb;}.tz-nt-item.is-sel{background:#e6f5f6;color:#00606a;font-weight:600;}.tz-nt-empty{padding:8px 10px;font-size:0.8rem;color:#9aa8aa;}.tz-nt-ext{margin-top:5px;font-size:0.78rem;color:#00606a;background:#e6f5f6;border-radius:7px;padding:5px 9px;}.tz-ntcats{display:flex;gap:6px;flex-wrap:wrap;}.tz-nt-daterow{display:flex;gap:6px;align-items:center;flex-wrap:wrap;}.tz-nt-daterow input[type="date"]{width:auto;flex:0 0 auto;}.tz-modal__err{color:#C2271D;font-size:0.8rem;line-height:1.4;display:none;}.tz-modal__actions{display:flex;justify-content:flex-end;align-items:center;gap:8px;margin-top:4px;}.tz-split{grid-column:1 / -1;background:#fff;border-top:0.5px solid #bfdfe3;border-bottom:0.5px solid #e7f1f3;overflow:hidden;max-height:0;opacity:0;transition:max-height .3s ease,opacity .25s ease;}.tz-split.is-open{max-height:640px;opacity:1;}.tz-split__inner{padding:12px 16px 14px;}.tz-split__head{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:4px;}.tz-split__title{font-weight:600;color:#0f2b33;font-size:0.95rem;}.tz-split__btns{display:flex;gap:6px;align-items:center;flex-wrap:wrap;}.tz-split__btns button{border:0.5px solid #d7e9ec;background:#fff;border-radius:8px;padding:5px 10px;font-size:0.78rem;cursor:pointer;color:#00838d;font-weight:600;}.tz-split__btns button:hover{background:#f2fafb;}#tzSplitClose{color:#5b6672;font-size:0.95rem;line-height:1;padding:5px 9px;}.tz-cell.is-split{background:#e6f5f6;}.tz-cell.is-absence.is-selected,.tz-cell.is-absence.is-split{background:repeating-linear-gradient(45deg,#e2eef0,#e2eef0 6px,#cfe2e5 6px,#cfe2e5 12px) !important;box-shadow:inset 0 0 0 2px #00838d;border-radius:8px;}.tz-cell.is-split::after{content:"";position:absolute;left:50%;bottom:-7px;width:12px;height:12px;background:#fff;border-left:0.5px solid #bfdfe3;border-top:0.5px solid #bfdfe3;transform:translateX(-50%) rotate(45deg);z-index:3;}.tz-cell.is-holiday .tz-cell__num{color:#b91c1c;}.tz-cell.is-today.is-holiday .tz-cell__num{color:#fff;}.tz-cell__holiday{display:block;max-width:100%;font-size:0.62rem;color:#b91c1c;font-weight:600;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}.tz-wcol.is-holiday .tz-wcol__num{color:#b91c1c;}.tz-wcol.is-today.is-holiday .tz-wcol__num{color:#fff;}.tz-wcol__holiday{font-size:0.66rem;color:#b91c1c;font-weight:600;padding:1px 2px 0;line-height:1.15;}.tz-holiday-inline{color:#b91c1c;font-weight:600;font-size:0.78rem;}.tz-holiday-line{background:#fef2f2;border:0.5px solid #fecaca;color:#991b1b;border-radius:10px;padding:8px 12px;font-size:0.82rem;font-weight:600;margin:0 0 10px;}@media (max-width:700px){.tz-cell{height:58px;padding:4px 4px 12px;}.tz-grid .tz-chip{display:none;}.tz-cell__holiday{display:none;}.tz-cell__dots{gap:2px;}.tz-cell__foot .tz-chip--more{display:none;}.tz-topbar{display:grid;grid-template-columns:auto 1fr auto auto;gap:8px;align-items:center;}.tz-topbar{grid-template-rows:48px 40px 48px;}.tz-topbar__sp{display:none;}.tz-nav{grid-column:1 / 3;grid-row:1;display:flex;align-items:center;gap:6px;width:auto;min-width:0;}.tz-nav #tzToday{display:none;}.tz-title{flex:1 1 auto;min-width:0;text-align:center;font-size:1.05rem;padding:0 6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}.tz-search-btn{grid-column:3;grid-row:1;}.tz-print-btn{grid-column:4;grid-row:1;}.tz-today-m{grid-column:1;grid-row:2;justify-self:start;display:inline-flex;align-items:center;justify-content:center;height:38px;padding:0 13px;box-sizing:border-box;}.tz-switch{grid-column:2 / 5;grid-row:2;justify-self:stretch;width:auto;max-width:100%;min-width:0;overflow-x:auto;-webkit-overflow-scrolling:touch;flex-wrap:nowrap;}.tz-switch button{flex:1 0 auto;width:auto;white-space:nowrap;}.tz-add-btn{grid-column:1 / 5;grid-row:3;width:100%;justify-content:center;height:40px;font-size:16px;}.terminarz-shell .tz-fab{display:none !important;}.tz-overdue{padding:0 14px;}.tz-overdue__head{min-height:40px;}.tz-overdue.is-open{padding-bottom:10px;}.terminarz-shell{min-height:100dvh;}}.tz-cell__dots{display:flex;gap:3px;flex-wrap:nowrap;overflow:hidden;margin:0;align-items:center;}.tz-dot{width:7px;height:7px;border-radius:50%;background:#00838d;display:inline-block;}.tz-dot.tz-cat-followup{background:#0062E6;}.tz-dot.tz-cat-treatment{background:#1FB84C;}.tz-dot.tz-cat-observation{background:#0A93D8;}.tz-dot.tz-cat-wynik{background:#4744C9;}.tz-dot.is-done{opacity:0.4;}.tz-dot.tz-cat-uni{background:#F08600;}.tz-dot.tz-cat-duty{background:#F0291E;}.tz-dot.tz-cat-clinic{background:#F0B800;}.tz-dot.tz-cat-clinicnfz{background:#9A36D0;}.tz-dot.tz-cat-act{background:#76767C;}.liquid-ios26 .terminarz-shell .tz-nav button,.liquid-ios26 .terminarz-shell .tz-today-m,.liquid-ios26 .terminarz-shell .tz-actions button,.liquid-ios26 .terminarz-shell .tz-card__open,.liquid-ios26 .terminarz-shell .tz-day-panel h2 button,.liquid-ios26 .tz-postpone-menu button{background:#fff !important;border:0.5px solid #d7e9ec !important;color:#0f2b33 !important;border-radius:10px !important;box-shadow:none !important;width:auto !important;flex:0 0 auto !important;backdrop-filter:none !important;-webkit-backdrop-filter:none !important;transition:background-color 120ms ease !important;}.liquid-ios26 .terminarz-shell .tz-today-m{height:40px !important;align-self:center !important;margin:0 !important;padding:0 14px !important;box-sizing:border-box !important;display:inline-flex !important;align-items:center !important;justify-content:center !important;font-size:0.95rem !important;font-weight:600 !important;cursor:pointer;}@media (min-width:701px){.tz-topbar{display:grid;grid-template-columns:auto 1fr auto auto auto;grid-template-rows:auto auto;column-gap:8px;row-gap:12px;align-items:center;}.tz-nav{grid-column:1 / 2;grid-row:1;min-width:0;}.tz-nav #tzToday{display:none;}.tz-title{font-size:1.5rem;}.tz-topbar__sp{grid-column:2 / 3;grid-row:1;display:block;}.tz-search-btn{grid-column:3;grid-row:1;}.tz-print-btn{grid-column:4;grid-row:1;}.tz-add-btn{grid-column:5;grid-row:1;}.tz-today-m{display:inline-flex !important;align-items:center;justify-content:center;grid-column:1 / 2;grid-row:2;justify-self:start;border:0.5px solid #d7e9ec;background:#fff;border-radius:10px;padding:8px 14px;height:auto;font-size:0.95rem;font-weight:600;color:#0f2b33;cursor:pointer;}.tz-switch{grid-column:2 / 6;grid-row:2;justify-self:end;}}.liquid-ios26 .terminarz-shell .tz-sugg__btn,.liquid-ios26 .terminarz-shell #tzTlClose{background:#fff !important;border:0.5px solid #5DCAA5 !important;color:#085041 !important;border-radius:8px !important;padding:5px 12px !important;font-size:0.8rem !important;font-weight:600 !important;box-shadow:none !important;backdrop-filter:none !important;-webkit-backdrop-filter:none !important;width:auto !important;flex:0 0 auto !important;}.liquid-ios26 .terminarz-shell #tzTlClose{border-color:#d7e9ec !important;color:#5b6672 !important;}.liquid-ios26 .terminarz-shell .tz-sugg__btn:hover{background:#e6f5f6 !important;}.liquid-ios26 .terminarz-shell .tz-search-btn,.liquid-ios26 .terminarz-shell .tz-searchbar button{background:#fff !important;border:0.5px solid #d7e9ec !important;color:#0f2b33 !important;border-radius:10px !important;box-shadow:none !important;padding:8px 12px !important;backdrop-filter:none !important;-webkit-backdrop-filter:none !important;width:auto !important;flex:0 0 auto !important;}.liquid-ios26 .terminarz-shell .tz-search-btn{width:40px !important;height:40px !important;box-sizing:border-box !important;margin:0 !important;border-radius:11px !important;padding:0 !important;color:#3f5a5c !important;border-color:rgba(0,131,141,.18) !important;display:inline-flex !important;align-items:center !important;justify-content:center !important;align-self:center !important;}.liquid-ios26 .terminarz-shell .tz-search-btn svg{width:19px;height:19px;}.liquid-ios26 .terminarz-shell .tz-search-btn[data-on="1"]{background:#e6f5f6 !important;border-color:#00838d !important;color:#00838d !important;}.liquid-ios26 .terminarz-shell .tz-searchbar input{background:#fff !important;border:0.5px solid #d7e9ec !important;color:#0f2b33 !important;border-radius:10px !important;box-shadow:none !important;backdrop-filter:none !important;-webkit-backdrop-filter:none !important;}.liquid-ios26 .terminarz-shell .tz-nav button:hover,.liquid-ios26 .terminarz-shell .tz-actions button:hover,.liquid-ios26 .terminarz-shell .tz-card__open:hover,.liquid-ios26 .tz-postpone-menu button:hover{background:#f2fafb !important;}.liquid-ios26 .terminarz-shell .tz-actions button{border-radius:8px !important;}.liquid-ios26 .terminarz-shell .tz-actions .tz-done-btn{border-color:#00838d !important;color:#00838d !important;}.liquid-ios26 .terminarz-shell .tz-card__open,.liquid-ios26 .terminarz-shell .tz-day-panel h2 button{border-radius:8px !important;color:#00838d !important;}.liquid-ios26 .tz-postpone-menu button{border:0 !important;border-radius:7px !important;text-align:left !important;}.liquid-ios26 .tz-pop__grid button{background:#fff !important;border:0.5px solid #d7e9ec !important;color:#0f2b33 !important;border-radius:9px !important;box-shadow:none !important;backdrop-filter:none !important;-webkit-backdrop-filter:none !important;width:auto !important;flex:0 0 auto !important;padding:9px 6px !important;font-size:0.82rem !important;font-weight:600 !important;cursor:pointer;}.liquid-ios26 .tz-pop__grid button:hover{background:#f2fafb !important;}.liquid-ios26 .tz-pop__grid .tz-pop__done{color:#1F7A3D !important;border-color:#A7E3BC !important;}.liquid-ios26 .tz-pop__grid .tz-pop__del{color:#C2271D !important;border-color:#ecc8c8 !important;}.liquid-ios26 .tz-pop__grid .tz-pop__del.is-armed{background:#C2271D !important;color:#fff !important;border-color:#C2271D !important;}.liquid-ios26 .tz-daymore-pop__it{background:var(--cat-bg,#E1F2FB) !important;border:0 !important;border-left:3px solid var(--cat-a,#0A93D8) !important;border-radius:0 7px 7px 0 !important;box-shadow:none !important;backdrop-filter:none !important;-webkit-backdrop-filter:none !important;}.liquid-ios26 .tz-daymore-pop__it:hover{filter:brightness(0.97) !important;}.liquid-ios26 .terminarz-shell .tz-wb-free{background:transparent !important;border:0 !important;border-left:1px solid #d6e6e9 !important;border-radius:0 !important;box-shadow:none !important;backdrop-filter:none !important;-webkit-backdrop-filter:none !important;width:auto !important;padding:0 !important;min-height:32px;}.liquid-ios26 .terminarz-shell .tz-wb-free:hover{background:#f2fafb !important;}.liquid-ios26 .terminarz-shell .tz-wb-free.is-wknd{background:#EDF2F8 !important;}.liquid-ios26 .terminarz-shell .tz-wb-free.is-wknd:hover{background:#E2EAF4 !important;}.liquid-ios26 .terminarz-shell .tz-wb-free.is-duty{background:#FFEBEA !important;}.liquid-ios26 .terminarz-shell .tz-hfree{background:transparent !important;border:0 !important;border-top:1px dashed #d7e9ec !important;border-radius:0 !important;box-shadow:none !important;backdrop-filter:none !important;-webkit-backdrop-filter:none !important;width:auto !important;flex:1 1 auto !important;padding:0 !important;}.liquid-ios26 .tz-postpone-menu button.tz-menu-del{color:#C2271D !important;border-top:0.5px solid #f3dcdc !important;border-radius:0 0 7px 7px !important;}.liquid-ios26 .tz-postpone-menu button.tz-menu-del.is-armed{background:#C2271D !important;color:#fff !important;}.liquid-ios26 .terminarz-shell .tz-actions .tz-del-btn{color:#C2271D !important;border-color:#ecc8c8 !important;}.liquid-ios26 .terminarz-shell .tz-actions .tz-del-btn.is-armed{background:#C2271D !important;color:#fff !important;border-color:#C2271D !important;}.liquid-ios26 .terminarz-shell .tz-switch{background:#fff !important;border:1px solid rgba(0,131,141,.18) !important;border-radius:12px !important;height:40px !important;box-sizing:border-box !important;align-self:center !important;padding:3px !important;gap:2px !important;overflow:visible !important;align-items:stretch !important;}.liquid-ios26 .terminarz-shell .tz-switch button{background:transparent !important;border:0 !important;border-radius:9px !important;color:#5b6672 !important;height:100% !important;padding:0 14px !important;box-sizing:border-box !important;display:inline-flex !important;align-items:center !important;justify-content:center !important;line-height:1 !important;font-size:0.82rem !important;font-weight:600 !important;min-height:0 !important;margin:0 !important;box-shadow:none !important;backdrop-filter:none !important;-webkit-backdrop-filter:none !important;}.liquid-ios26 .terminarz-shell .tz-switch button.is-active{background:linear-gradient(135deg,#00838d,#00b0a6) !important;color:#fff !important;box-shadow:0 2px 7px rgba(0,131,141,.28) !important;}.liquid-ios26 .terminarz-shell .tz-switch button:not(.is-active):hover{background:#f2fafb !important;}.liquid-ios26 .terminarz-shell .tz-add-btn{background:linear-gradient(135deg,#00838d,#00b0a6) !important;color:#fff !important;border:0 !important;border-radius:12px !important;box-shadow:0 3px 10px rgba(0,131,141,.28) !important;backdrop-filter:none !important;-webkit-backdrop-filter:none !important;padding:0 16px !important;height:40px !important;display:inline-flex !important;align-items:center !important;gap:7px !important;}.liquid-ios26 .terminarz-shell .tz-add-btn:hover{filter:brightness(1.04) !important;}.liquid-ios26 .terminarz-shell .tz-print-btn{width:40px !important;height:40px !important;box-sizing:border-box !important;margin:0 !important;border-radius:11px !important;padding:0 !important;color:#3f5a5c !important;border:1px solid rgba(0,131,141,.18) !important;background:#fff !important;display:inline-flex !important;align-items:center !important;justify-content:center !important;align-self:center !important;box-shadow:none !important;backdrop-filter:none !important;-webkit-backdrop-filter:none !important;}.liquid-ios26 .terminarz-shell .tz-print-btn:hover{background:#e6f5f6 !important;border-color:#00838d !important;color:#00838d !important;}.liquid-ios26 .terminarz-shell .tz-mm__nav button{background:#fff !important;border:0.5px solid #d7e9ec !important;border-radius:8px !important;color:#0f2b33 !important;box-shadow:none !important;backdrop-filter:none !important;-webkit-backdrop-filter:none !important;}.liquid-ios26 .terminarz-shell .tz-mm__nav button:hover{background:#f2fafb !important;}.liquid-ios26 .terminarz-shell .tz-mm__d{background:transparent !important;border:0 !important;box-shadow:none !important;backdrop-filter:none !important;-webkit-backdrop-filter:none !important;color:#0f2b33 !important;}.liquid-ios26 .terminarz-shell .tz-mm__d.is-wknd{color:#9a3b34 !important;}.liquid-ios26 .terminarz-shell .tz-mm__d.is-today{box-shadow:inset 0 0 0 2px #00838d !important;}.liquid-ios26 .terminarz-shell .tz-mm__d.is-anchor{box-shadow:inset 0 0 0 2.5px #00838d !important;}.liquid-ios26 .terminarz-shell .tz-mm__d.is-hot{color:#fff !important;}.liquid-ios26 .terminarz-shell .tz-fab{background:#00838d !important;color:#fff !important;border:0 !important;border-radius:50% !important;box-shadow:0 6px 18px rgba(0,96,106,0.35) !important;backdrop-filter:none !important;-webkit-backdrop-filter:none !important;transition:bottom 220ms ease,right 220ms ease !important;}@media (max-width:700px){.liquid-ios26 .terminarz-shell .tz-switch{overflow-x:auto !important;flex-wrap:nowrap !important;width:auto !important;justify-self:stretch !important;}.liquid-ios26 .terminarz-shell .tz-switch button{flex:1 0 auto !important;width:auto !important;white-space:nowrap !important;}.liquid-ios26 .terminarz-shell .tz-add-btn{width:100% !important;justify-content:center !important;height:40px !important;font-size:16px !important;}.liquid-ios26 .terminarz-shell .tz-fab{display:none !important;}}.liquid-ios26 .terminarz-shell .tz-cell__add,.liquid-ios26 .terminarz-shell .tz-wcol__add,.liquid-ios26 .terminarz-shell .tz-agenda__add{background:#e6f5f6 !important;color:#00606a !important;border:0.5px solid #bfdfe3 !important;border-radius:6px !important;box-shadow:none !important;backdrop-filter:none !important;-webkit-backdrop-filter:none !important;font-weight:600 !important;}.liquid-ios26 .tz-modal button{background:#fff !important;border:0.5px solid #d7e9ec !important;color:#0f2b33 !important;width:auto !important;flex:0 0 auto !important;border-radius:9px !important;box-shadow:none !important;backdrop-filter:none !important;-webkit-backdrop-filter:none !important;padding:8px 14px !important;font-size:0.85rem !important;}.liquid-ios26 .tz-modal button:hover{background:#f2fafb !important;}.liquid-ios26 .tz-modal .tz-ntcat{border-radius:999px !important;padding:5px 12px !important;color:#5b6672 !important;font-size:0.8rem !important;}.liquid-ios26 .tz-modal .tz-ntcat.is-on{background:#e6f5f6 !important;color:#00606a !important;border-color:#5DCAA5 !important;font-weight:600 !important;}#tzNtCats .tz-ntcat[data-cat="followup"]{border-color:#0062E6 !important;color:#073F94 !important;}#tzNtCats .tz-ntcat[data-cat="followup"].is-on{background:#E0EBFF !important;color:#073F94 !important;border-color:#0062E6 !important;font-weight:600 !important;}#tzNtCats .tz-ntcat[data-cat="wynik-badania"]{border-color:#4744C9 !important;color:#302D9C !important;}#tzNtCats .tz-ntcat[data-cat="wynik-badania"].is-on{background:#E9E9FB !important;color:#302D9C !important;border-color:#4744C9 !important;font-weight:600 !important;}#tzNtCats .tz-ntcat[data-cat="treatment"]{border-color:#1FB84C !important;color:#15722F !important;}#tzNtCats .tz-ntcat[data-cat="treatment"].is-on{background:#E2F7E8 !important;color:#15722F !important;border-color:#1FB84C !important;font-weight:600 !important;}#tzNtCats .tz-ntcat[data-cat="observation"]{border-color:#0A93D8 !important;color:#0B5C84 !important;}#tzNtCats .tz-ntcat[data-cat="observation"].is-on{background:#E1F2FB !important;color:#0B5C84 !important;border-color:#0A93D8 !important;font-weight:600 !important;}#tzNtKinds .tz-ntcat[data-kind="lecture"],#tzNtKinds .tz-ntcat[data-kind="seminar"],#tzNtKinds .tz-ntcat[data-kind="practical"]{border-color:#F08600 !important;color:#8A4E00 !important;}#tzNtKinds .tz-ntcat[data-kind="lecture"].is-on,#tzNtKinds .tz-ntcat[data-kind="seminar"].is-on,#tzNtKinds .tz-ntcat[data-kind="practical"].is-on{background:#FFEED2 !important;color:#8A4E00 !important;border-color:#F08600 !important;font-weight:600 !important;}#tzNtKinds .tz-ntcat[data-kind="clinic"]{border-color:#F0B800 !important;color:#7A5C00 !important;}#tzNtKinds .tz-ntcat[data-kind="clinic"].is-on{background:#FFF3C7 !important;color:#7A5C00 !important;border-color:#F0B800 !important;font-weight:600 !important;}#tzNtKinds .tz-ntcat[data-kind="clinic-nfz"]{border-color:#9A36D0 !important;color:#6C1F9E !important;}#tzNtKinds .tz-ntcat[data-kind="clinic-nfz"].is-on{background:#F0E2FA !important;color:#6C1F9E !important;border-color:#9A36D0 !important;font-weight:600 !important;}#tzNtKinds .tz-ntcat[data-kind="duty"]{border-color:#F0291E !important;color:#A81C14 !important;}#tzNtKinds .tz-ntcat[data-kind="duty"].is-on{background:#FFE5E3 !important;color:#A81C14 !important;border-color:#F0291E !important;font-weight:600 !important;}#tzNtKinds .tz-ntcat[data-kind="activity-other"]{border-color:#76767C !important;color:#46464B !important;}#tzNtKinds .tz-ntcat[data-kind="activity-other"].is-on{background:#ECECEE !important;color:#46464B !important;border-color:#76767C !important;font-weight:600 !important;}.liquid-ios26 .tz-modal .tz-nt-save{background:#00838d !important;color:#fff !important;border-color:#00838d !important;font-weight:600 !important;}.liquid-ios26 .tz-modal .tz-nt-mode{background:#EDF3F4 !important;border-radius:10px !important;padding:3px !important;}.liquid-ios26 .tz-modal .tz-nt-mode button{background:transparent !important;border:0 !important;border-radius:8px !important;color:#5b6672 !important;box-shadow:none !important;backdrop-filter:none !important;-webkit-backdrop-filter:none !important;font-weight:600 !important;}.liquid-ios26 .tz-modal .tz-nt-mode button.is-on{background:#0F6E56 !important;color:#fff !important;}.liquid-ios26 .tz-modal .tz-nt-allday{background:#fff !important;border:0.5px solid #cfe3e6 !important;border-radius:8px !important;color:#33464e !important;width:auto !important;flex:0 0 auto !important;}.liquid-ios26 .tz-modal .tz-nt-allday.is-on{background:#0F6E56 !important;color:#fff !important;border-color:#0F6E56 !important;}.liquid-ios26 .tz-modal .tz-rep-days button{width:34px !important;height:34px !important;border-radius:50% !important;padding:0 !important;flex:0 0 auto !important;background:#fff !important;border:0.5px solid #cfe3e6 !important;color:#33464e !important;box-shadow:none !important;backdrop-filter:none !important;-webkit-backdrop-filter:none !important;}.liquid-ios26 .tz-modal .tz-rep-days button.is-on{background:#0F6E56 !important;color:#fff !important;border-color:#0F6E56 !important;}.liquid-ios26 .tz-pop__series button{background:#fff !important;border:0.5px solid #ecc8c8 !important;border-radius:9px !important;color:#C2271D !important;width:auto !important;box-shadow:none !important;backdrop-filter:none !important;-webkit-backdrop-filter:none !important;font-weight:600 !important;}.liquid-ios26 .tz-pop__series-btn{background:#e6f5f6 !important;border:0.5px solid #00838d !important;border-radius:9px !important;color:#00606a !important;box-shadow:none !important;backdrop-filter:none !important;-webkit-backdrop-filter:none !important;font-weight:600 !important;}.liquid-ios26 .tz-pop__series button.is-armed{background:#C2271D !important;color:#fff !important;border-color:#C2271D !important;}.liquid-ios26 .tz-modal .tz-nt-save:hover{background:#006f78 !important;}.liquid-ios26 .tz-modal .tz-link-btn{background:transparent !important;border:0 !important;color:#00838d !important;text-decoration:underline !important;padding:0 !important;margin-right:auto !important;box-shadow:none !important;font-size:0.8rem !important;}.liquid-ios26 .tz-modal input[type="text"],.liquid-ios26 .tz-modal input[type="date"],.liquid-ios26 .tz-modal input[type="time"]{background:#f2fafb !important;border:0.5px solid #d7e9ec !important;color:#0f2b33 !important;border-radius:8px !important;box-shadow:none !important;backdrop-filter:none !important;-webkit-backdrop-filter:none !important;}.liquid-ios26 .terminarz-shell .tz-split__btns button{background:#fff !important;border:0.5px solid #d7e9ec !important;color:#00838d !important;border-radius:8px !important;padding:5px 10px !important;font-size:0.78rem !important;font-weight:600 !important;box-shadow:none !important;backdrop-filter:none !important;-webkit-backdrop-filter:none !important;width:auto !important;flex:0 0 auto !important;}.liquid-ios26 .terminarz-shell .tz-split__btns button:hover{background:#f2fafb !important;}.liquid-ios26 .terminarz-shell #tzSplitClose{color:#5b6672 !important;}@media (max-width:1100px),(pointer:coarse){body.mobile-nav-ui-locked.has-mobile-bottom-dock:not(.user-hides-nav-arrow) .terminarz-shell{padding-bottom:calc(var(--mobile-dock-pinned-scroll-top-bottom,calc(env(safe-area-inset-bottom,0px) + 96px)) + 4rem + 12px);}body.mobile-nav-ui-locked.has-mobile-bottom-dock.user-hides-nav-arrow .terminarz-shell{padding-bottom:calc(var(--mobile-dock-pinned-scroll-top-bottom,calc(env(safe-area-inset-bottom,0px) + 96px)) + 12px);}body.mobile-nav-ui-locked.user-hides-mobile-dock:not(.user-hides-nav-arrow) .terminarz-shell{padding-bottom:calc(var(--mobile-dock-anchor-bottom,calc(env(safe-area-inset-bottom,0px) + 4px)) + 4rem + 12px);}body.mobile-nav-ui-locked.user-hides-mobile-dock.user-hides-nav-arrow .terminarz-shell{padding-bottom:calc(var(--mobile-dock-anchor-bottom,calc(env(safe-area-inset-bottom,0px) + 4px)) + 12px);}body:not(.mobile-nav-ui-locked).has-mobile-bottom-dock:not(.user-hides-nav-arrow) .terminarz-shell{padding-bottom:calc(var(--mobile-dock-pinned-scroll-top-bottom,calc(env(safe-area-inset-bottom,0px) + 96px)) + 4rem + 12px);}body:not(.mobile-nav-ui-locked).has-mobile-bottom-dock.user-hides-nav-arrow .terminarz-shell{padding-bottom:calc(var(--mobile-dock-pinned-scroll-top-bottom,calc(env(safe-area-inset-bottom,0px) + 96px)) + 12px);}body:not(.mobile-nav-ui-locked):not(.has-mobile-bottom-dock):not(.user-hides-nav-arrow) .terminarz-shell{padding-bottom:calc(env(safe-area-inset-bottom,0px) + 96px);}body:not(.mobile-nav-ui-locked):not(.has-mobile-bottom-dock).user-hides-nav-arrow .terminarz-shell{padding-bottom:calc(env(safe-area-inset-bottom,0px) + 30px);}}body.has-mobile-bottom-dock #tzPrintDlg{padding-bottom:calc(var(--mobile-dock-pinned-scroll-top-bottom,calc(env(safe-area-inset-bottom,0px) + 96px)) + 16px) !important;}body.has-mobile-bottom-dock #tzPrintDlg > div{max-height:calc(100vh - var(--mobile-dock-pinned-scroll-top-bottom,calc(env(safe-area-inset-bottom,0px) + 96px)) - 40px) !important;}@media (max-width:700px){.tz-add-btn{display:none;}.tz-split{display:none;}.tz-cell.is-split::after{display:none;}.terminarz-shell .tz-fab{display:flex;position:fixed;right:16px;bottom:calc(18px + env(safe-area-inset-bottom,0px));width:54px;height:54px;align-items:center;justify-content:center;font-size:1.7rem;z-index:900;cursor:pointer;transition:bottom 220ms ease,right 220ms ease;}body:not(.user-hides-nav-arrow) .terminarz-shell .tz-fab{bottom:calc(env(safe-area-inset-bottom,0px) + 1rem + 4rem + 4px);}body.has-mobile-bottom-dock-visible.user-hides-nav-arrow .terminarz-shell .tz-fab{bottom:var(--mobile-dock-pinned-scroll-top-bottom,calc(env(safe-area-inset-bottom,0px) + 96px));}body.has-mobile-bottom-dock-visible:not(.user-hides-nav-arrow) .terminarz-shell .tz-fab{bottom:calc(var(--mobile-dock-pinned-scroll-top-bottom,calc(env(safe-area-inset-bottom,0px) + 96px)) + 4rem + 4px);}body.mobile-nav-ui-locked.has-mobile-bottom-dock.user-hides-nav-arrow .terminarz-shell .tz-fab{bottom:var(--mobile-dock-pinned-scroll-top-bottom,calc(env(safe-area-inset-bottom,0px) + 96px));}body.mobile-nav-ui-locked.has-mobile-bottom-dock:not(.user-hides-nav-arrow) .terminarz-shell .tz-fab{bottom:calc(var(--mobile-dock-pinned-scroll-top-bottom,calc(env(safe-area-inset-bottom,0px) + 96px)) + 4rem + 4px);}body.mobile-nav-ui-locked.user-hides-mobile-dock:not(.user-hides-nav-arrow) .terminarz-shell .tz-fab{bottom:calc(var(--mobile-dock-anchor-bottom,calc(env(safe-area-inset-bottom,0px) + 4px)) + 4rem + 4px);}body.mobile-nav-ui-locked.user-hides-mobile-dock.user-hides-nav-arrow .terminarz-shell .tz-fab{bottom:var(--mobile-dock-anchor-bottom,calc(env(safe-area-inset-bottom,0px) + 4px));}body.mobile-nav-ui-locked.has-mobile-bottom-dock:not(.user-hides-nav-arrow) .terminarz-shell{padding-bottom:calc(var(--mobile-dock-pinned-scroll-top-bottom,calc(env(safe-area-inset-bottom,0px) + 96px)) + 4rem + 4px + 54px + 12px);}body.mobile-nav-ui-locked.has-mobile-bottom-dock.user-hides-nav-arrow .terminarz-shell{padding-bottom:calc(var(--mobile-dock-pinned-scroll-top-bottom,calc(env(safe-area-inset-bottom,0px) + 96px)) + 54px + 12px);}body.mobile-nav-ui-locked.user-hides-mobile-dock:not(.user-hides-nav-arrow) .terminarz-shell{padding-bottom:calc(var(--mobile-dock-anchor-bottom,calc(env(safe-area-inset-bottom,0px) + 4px)) + 4rem + 4px + 54px + 12px);}body.mobile-nav-ui-locked.user-hides-mobile-dock.user-hides-nav-arrow .terminarz-shell{padding-bottom:calc(var(--mobile-dock-anchor-bottom,calc(env(safe-area-inset-bottom,0px) + 4px)) + 54px + 12px);}body:not(.mobile-nav-ui-locked).has-mobile-bottom-dock:not(.user-hides-nav-arrow) .terminarz-shell{padding-bottom:calc(var(--mobile-dock-pinned-scroll-top-bottom,calc(env(safe-area-inset-bottom,0px) + 96px)) + 4rem + 4px + 54px + 12px);}body:not(.mobile-nav-ui-locked).has-mobile-bottom-dock.user-hides-nav-arrow .terminarz-shell{padding-bottom:calc(var(--mobile-dock-pinned-scroll-top-bottom,calc(env(safe-area-inset-bottom,0px) + 96px)) + 54px + 12px);}body:not(.mobile-nav-ui-locked):not(.has-mobile-bottom-dock):not(.user-hides-nav-arrow) .terminarz-shell{padding-bottom:calc(env(safe-area-inset-bottom,0px) + 150px);}body:not(.mobile-nav-ui-locked):not(.has-mobile-bottom-dock).user-hides-nav-arrow .terminarz-shell{padding-bottom:calc(env(safe-area-inset-bottom,0px) + 84px);}body:not(.user-hides-nav-arrow) .terminarz-shell .tz-fab{right:calc(16px + ((4rem - 54px) / 2));}body.nav-ui-temporarily-hidden .terminarz-shell .tz-fab{bottom:calc(18px + env(safe-area-inset-bottom,0px)) !important;}.tz-cell__add{display:none !important;}.tz-modal-overlay{align-items:stretch;padding:0;}.tz-modal{max-width:none;border-radius:0;max-height:none;height:100dvh;padding:calc(env(safe-area-inset-top,0px) + 8px) 16px calc(env(safe-area-inset-bottom,0px) + 14px);gap:14px;box-sizing:border-box;}.tz-modal__head{border-bottom:0.5px solid #e7f1f3;padding-bottom:10px;margin:0 -16px;padding-left:16px;padding-right:16px;}.tz-modal h3{font-size:1.1rem;text-align:center;flex:1;}.tz-head-cancel,.tz-head-save{display:inline-flex;}.tz-modal__actions{display:none;}.tz-modal label{font-size:0.85rem;}.tz-modal input[type="text"],.tz-modal input[type="date"],.tz-modal input[type="time"]{font-size:16px !important;height:46px;}.tz-modal__head{background:#fff;}.liquid-ios26 .tz-modal .tz-ntcat{font-size:16px !important;padding:10px 16px !important;}.tz-nt-daterow input[type="date"]{flex:1 1 150px;}.tz-nt-item{padding:12px;font-size:16px;}.tz-nt-ext{font-size:0.9rem;}.liquid-ios26 .tz-modal .tz-modal__actions button{flex:1 1 0 !important;width:auto !important;height:48px !important;font-size:16px !important;font-weight:600 !important;}.liquid-ios26 .tz-modal .tz-link-btn{font-size:16px !important;padding:8px 6px !important;}.liquid-ios26 .tz-modal .tz-head-cancel,.liquid-ios26 .tz-modal .tz-head-save{background:transparent !important;border:0 !important;box-shadow:none !important;backdrop-filter:none !important;-webkit-backdrop-filter:none !important;font-size:16px !important;padding:8px 4px !important;min-height:44px;}.liquid-ios26 .tz-modal .tz-head-cancel{color:#5b6672 !important;}.liquid-ios26 .tz-modal .tz-head-save{color:#00838d !important;font-weight:700 !important;}.liquid-ios26 .tz-modal .tz-head-save:disabled{opacity:0.5;}.tz-searchbar input{font-size:16px !important;height:42px;}}';function Ln(){if(!g.getElementById("vildaTerminarzCss")){var t=g.createElement("style");t.id="vildaTerminarzCss",t.textContent=Cn+waitlistEditorStyles,g.head.appendChild(t)}}function ei(t,e){var a=new Date(t,e,1),i=(a.getDay()+6)%7,r=new Date(t,e,1-i),n=new Date(r.getFullYear(),r.getMonth(),r.getDate()+41);return{start:r,end:n}}function Jt(t){var e=H(t),a=(e.getDay()+6)%7,i=new Date(e.getFullYear(),e.getMonth(),e.getDate()-a),r=new Date(i.getFullYear(),i.getMonth(),i.getDate()+6);return{start:i,end:r}}function Fn(){if(c.view==="week"){var Fj=Jt(c.anchorISO);return{start:new Date(Fj.start.getFullYear(),Fj.start.getMonth(),Fj.start.getDate()-1),end:Fj.end}}if(c.view==="day"){var t=H(c.anchorISO);return{start:new Date(t.getFullYear(),t.getMonth(),t.getDate()-1),end:t}}var e=H(c.anchorISO);return ei(e.getFullYear(),e.getMonth())}function Cd(){return R(new Date(new Date().setHours(0,0,0,-1)))+"T23:59:59.999Z"}function In(read) {
  read = read || TzReadCapture();
  if (!TzReadCurrent(read)) return Promise.resolve({ loaded: false, reason: 'superseded' });
  var vault = read.owner.vault;
  if (typeof vault.listPatientNotesInRange !== 'function') return Promise.resolve({ loaded: false, reason: 'read-error' });
  var source = vault;
  if (typeof vault.createCalendarReader === 'function') {
    try {
      read.reader = vault.createCalendarReader({ isCurrent: function () { return read.sequence === TzReadSequence && TzReadVisible(read); } });
      source = read.reader;
    } catch (_) { return Promise.resolve({ loaded: false, reason: 'read-error' }); }
  }
  c.loading = true;
  if (read.view === 'stats') {
    var stats = Qe(read.statsRange || 'month', read.statsRef || Q());
    return Promise.resolve().then(function () { return source.listPatientNotesInRange(R(stats.prevStart), R(stats.end) + 'T23:59:59.999Z'); }).then(function (rows) {
      if (!TzReadCurrent(read)) return { loaded: false, reason: 'superseded' };
      c.statsData = rows || []; c.loading = false; return { loaded: true };
    }).catch(function () { if (TzReadCurrent(read)) { c.statsData = []; c.loading = false; } return { loaded: false, reason: 'read-error' }; });
  }
  var range = read.range;
  return Promise.resolve().then(function () {
    var overdue = typeof vault.listPatientNotesDueByDate === 'function' ? source.listPatientNotesDueByDate(Cd()) : Promise.resolve([]);
    var month = Promise.resolve(null);
    if (read.view === 'day') { var date = H(read.anchor), bounds = ei(date.getFullYear(), date.getMonth()); month = source.listPatientNotesInRange(R(bounds.start), R(bounds.end) + 'T23:59:59.999Z'); }
    var waitlist = read.view === 'waitlist' && typeof vault.listProcedureWaitlist === 'function' ? vault.listProcedureWaitlist() : Promise.resolve(null);
    var schedules = read.view === 'waitlist' && typeof vault.getWaitlistSchedules === 'function' ? vault.getWaitlistSchedules().catch(function () { return null; }) : Promise.resolve(null);
    var lists = read.view === 'waitlist' && typeof vault.getWaitlistLists === 'function' ? vault.getWaitlistLists().catch(function () { return null; }) : Promise.resolve(null);
    return Promise.all([source.listPatientNotesInRange(R(range.start), R(range.end) + 'T23:59:59.999Z'), overdue, month, waitlist, schedules, lists]);
  }).then(function (loaded) {
    if (!TzReadCurrent(read)) return { loaded: false, reason: 'superseded' };
    if (loaded[3]) c.waitlist = loaded[3]; else if (read.view !== 'waitlist') c.waitlist = c.waitlist || [];
    if (loaded[4]) c.waitlistSchedules = loaded[4]; if (loaded[5]) c.waitlistLists = loaded[5];
    var days = {};
    (loaded[0] || []).forEach(function (note) { var day = pt(note); if (day) { if (!days[day]) days[day] = []; days[day].push(note); } });
    Object.keys(days).forEach(function (day) { days[day].sort(function (left, right) { var a = left.dueTime || '99:99', b = right.dueTime || '99:99'; return a < b ? -1 : a > b ? 1 : 0; }); });
    c.notesByDay = days;
    for (var current = new Date(range.start.getFullYear(), range.start.getMonth(), range.start.getDate()); current <= range.end; current.setDate(current.getDate() + 1)) delete bt[R(current)];
    Object.keys(days).forEach(function (day) { var absence = days[day].filter(me)[0]; if (absence) bt[day] = absence.title && String(absence.title).trim() || 'Nieobecność'; });
    var overdue = []; (loaded[1] || []).forEach(function (group) { (group.notes || []).forEach(function (note) { overdue.push(Object.assign({}, note, { patientName: group.patientName })); }); }); c.overdue = overdue;
    var counts = {}; (loaded[2] || []).forEach(function (note) { var day = pt(note); if (day) counts[day] = (counts[day] || 0) + 1; }); c.monthCounts = counts;
    c.loading = false; return { loaded: true };
  }).catch(function () { if (TzReadCurrent(read)) c.loading = false; return { loaded: false, reason: 'read-error' }; });
}function Ab(t){return{id:t.id,patientId:t.patientId}}function Pn(t,e,a){var i={patientId:t.patientId,title:t.title||"",body:t.body||"",category:t.category,dueDateISO:e,dueTime:a||null};return a&&Number(t.durationMin)>0&&(i.durationMin=Number(t.durationMin)),t.externalName&&(i.externalName=t.externalName),t.medication&&(i.medication=t.medication),t.labResult&&(i.labResult=t.labResult),i}function An(){q&&(q.copy?(q.blk&&q.blk.classList.remove("is-drag-src"),q.ghost&&q.ghost.classList.add("tz-wb--copy")):(q.blk&&q.active&&q.blk.classList.add("is-drag-src"),q.ghost&&q.ghost.classList.remove("tz-wb--copy")))}function Zt(t){return!!(t&&t.noShowAtISO)}function ft(t){return!!(t&&(t.completedAtISO||t.noShowAtISO))}function he(t){return ft(t)?Zt(t)?" is-done is-noshow":" is-done":""}function Qi(t){return ft(t)?Zt(t)?" is-wdone is-wnoshow":" is-wdone":""}function Ji(t){var e=t&&t.medication;return!!(e&&typeof e=="object"&&typeof e.doseNum=="number"&&isFinite(e.doseNum)&&typeof e.doseUnit=="string"&&e.doseUnit)}function jn(t){return Ji(t)?(+t.medication.doseNum.toFixed(3)).toString().replace(".",",")+" "+t.medication.doseUnit:""}function qn(t){var e=jn(t);return e?' \xB7 <span class="tz-dose">'+b(e)+"</span>":""}function Tn(t){var e=String(t||"").trim().split(/\s+/).filter(Boolean);return e.length<=2?e.join(" "):e[0]+" "+e[e.length-1]}function tr(t,e,a){var i=b(vt(t));if(a<=1)return"<i>"+i+"</i>";var r="<b>"+b(t.dueTime)+" \u2013 "+b(Dc(t.dueTime,e-yt(t.dueTime))||Ft(e))+"</b>";if(a===2)return r+"<i>"+i+"</i>";var n=t.title&&String(t.title).trim()?b(t.title):"<em>"+b(zt[t.category]||"")+"</em>";return r+"<i>"+i+'</i><span class="tz-wb__d">'+n+"</span>"}function ze(t){return t&&t.noShowAtISO?"nie zg\u0142osi\u0142 si\u0119":t&&t.completedAtISO?"wykonane":""}function ga(t){return!!(t&&!t.isActivity&&$a(t.category))}function ai(t){var e=tt();if(!e)return Promise.resolve();var a=Ab(t);return a.completedAtISO=new Date().toISOString(),a.noShowAtISO=null,e.savePatientNote(a).then(G).catch(function(i){try{w.alert("Nie uda\u0142o si\u0119 oznaczy\u0107 jako wykonane: "+(i&&i.message||""))}catch{}G()})}function ii(t){var e=tt();if(!e)return Promise.resolve();var a=Ab(t);return a.noShowAtISO=new Date().toISOString(),a.completedAtISO=null,e.savePatientNote(a).then(G).catch(function(i){try{w.alert("Nie uda\u0142o si\u0119 oznaczy\u0107: "+(i&&i.message||""))}catch{}G()})}function ri(t){var e=tt();if(!e)return Promise.resolve();var a=Ab(t);return a.completedAtISO=null,a.noShowAtISO=null,e.savePatientNote(a).then(G).catch(function(i){try{w.alert("Nie uda\u0142o si\u0119 cofn\u0105\u0107: "+(i&&i.message||""))}catch{}G()})}function Cc(t,e){var a=new Date(t.getFullYear(),t.getMonth()+e+1,0).getDate();return new Date(t.getFullYear(),t.getMonth()+e,Math.min(t.getDate(),a))}function Mn(t,e){var a=tt();if(!a)return Promise.resolve();return(t&&t.id&&typeof a.getPatientNote=="function"?Promise.resolve(a.getPatientNote(t.id)).catch(function(){return null}):Promise.resolve(null)).then(function(Fb){var Fc=Fb||t,i=pt(Fc)||Q(),r=new Date(i+"T12:00:00"),n=typeof e=="string"&&e.charAt(0)==="m"?Cc(r,parseInt(e.slice(1),10)||0):new Date(r.getFullYear(),r.getMonth(),r.getDate()+e),o=Ab(t);return o.dueDateISO=R(n),a.savePatientNote(o)}).then(G).catch(function(s){try{w.alert("Nie uda\u0142o si\u0119 prze\u0142o\u017Cy\u0107: "+(s&&s.message||""))}catch{}})}function Bn(t){return!(!t||t.isActivity||!t.id||t.linkedAgeMonths!=null||t.clinicalDateISO)}function ya(t){if(t&&t.isActivity){He(String(t.dueDateISO||"").slice(0,10)||null,t.dueTime||null,t);return}if(Bn(t)){He(String(t.dueDateISO||"").slice(0,10)||null,t.dueTime||null,t);return}var e=w.VildaAuthUI;if(!e||typeof e.showPatientNoteEditor!="function"){try{w.alert("Edytor notatki niedost\u0119pny \u2014 od\u015Bwie\u017C stron\u0119.")}catch{}return}e.showPatientNoteEditor({patientId:t.patientId,note:t,...TzNoteOpening(),onSaved:function(){G()}})}function On(t,e){
  // Keep the appointment open in its warm pane. The selected patient and the
  // linked note belong to the calendar row, not to the sidebar's current name.
  var shell=null;
  try{shell=w.VildaShell||(w.parent!==w?w.parent.VildaShell:null)}catch{}
  if(shell?.hasHomePatientNavigation?.())return shell.openHomePatient(t,{intent:"browse",section:e?"notes":"antro",focusNoteId:e||null,sourceWindow:w});
  var a=w.VildaAuthUI;if(!a||typeof a.showPatientCard!="function"){try{w.alert("Karta pacjenta niedost\u0119pna \u2014 od\u015Bwie\u017C stron\u0119.")}catch{}return}a.showPatientCard(t,null,{focusNoteId:e||null})}function er(){return c.view==="day"?c.anchorISO:c.view==="month"&&c.selectedISO||Q()}function ar(){function t(a){try{var i=a.document.getElementById("mobileBottomDock");if(!i)return 0;var r=i.getBoundingClientRect(),n=a.visualViewport&&a.visualViewport.height||a.innerHeight||0;if(!n||!r||!r.height)return 0;var o=Math.max(0,Math.round(n-r.top));return o>0&&o<n?o:0}catch{return 0}}var e=t(w);if(e)return e;try{if(w.parent&&w.parent!==w)return t(w.parent)}catch{}return 0}function Ye(t,e){var a=w.innerHeight||0,i=ar(),r=a-i,n=t.bottom+w.scrollY+6;t.bottom+e+12>r&&(n=Math.max(w.scrollY+8,t.top+w.scrollY-e-6));var o=w.scrollY+r-e-8;return n>o&&(n=Math.max(w.scrollY+8,o)),Math.round(n)}function Rn(t){function e(){try{if(!t.isConnected)return;var a=t.querySelector(".tz-modal");if(!a)return;var i=ar();t.style.bottom=i+"px";var r=w.innerHeight||0;if(!r)return;var n=Math.max(r-i,240),o=!1;try{o=w.getComputedStyle(a).borderRadius==="0px"}catch{o=!1}o?(a.style.height=n+"px",a.style.maxHeight=n+"px"):a.style.maxHeight=Math.max(n-40,220)+"px"}catch{}}e(),w.setTimeout(e,600);try{t.__tzReserveApply=e,w.addEventListener("resize",e,{passive:!0})}catch{}}function Bt(){var t=g.getElementById("tzNewTermOverlay");t?.__tzReleaseDraft?.();if(t&&t.__tzReserveApply)try{w.removeEventListener("resize",t.__tzReserveApply)}catch{}var f=!!(t&&Ac);if(t&&(Ac=!1),t&&t.remove(),t&&!Si){var e=$r();if(e&&e.modal)try{return w.history.back(),!0}catch{}}return f&&!Si&&setTimeout(function(){try{G()}catch{}},0),!1}/* LH/FSH PR3: calendar previews read the saved snapshot without recalculation. */
// The saved educational reference is independent of clinical assessment.
function TzHrSavedReference(container, lab) {
  if (!container || !lab || !Object.prototype.hasOwnProperty.call(lab, "hormoneReference")) return null;
  var host = g.createElement("div");
  host.className = "vilda-saved-hormone-reference";
  container.appendChild(host);
  var ui = w.VildaHormoneReferenceUI;
  if (ui && typeof ui.render === "function") {
    try { ui.render(host, lab.hormoneReference, { compact: true }); return host; } catch {}
  }
  host.textContent = "Zapisane odniesienie jest niedostępne.";
  host.setAttribute("data-reference-status", "unavailable");
  return host;
}
function TzHrWatchReference(host, lab, fields) {
  var ui = w.VildaHormoneReferenceUI;
  if (host && lab && ui && typeof ui.watch === "function") ui.watch(host, lab.hormoneReference, fields);
}
function TzLh3SavedAssessment(container, lab) {
  if (!container || !lab || !Object.prototype.hasOwnProperty.call(lab, "assessment")) return null;
  var host = g.createElement("div");
  host.className = "vilda-saved-lab-assessment";
  container.appendChild(host);
  TzLh3RenderSaved(host, lab.assessment);
  return host;
}
function TzLh3Popover(container, lab) {
  var host = TzLh3SavedAssessment(container, lab);
  if (host) host.classList.add("vilda-lab-popover-assessment");
}
function TzLh3RenderSaved(host, assessment) {
  var ui = w.VildaLabAssessmentUI;
  if (ui && typeof ui.renderAssessment === "function") {
    try { ui.renderAssessment(host, assessment, { compact: true }); return; } catch {}
  }
  host.textContent = "Zapisana ocena jest niedostępna. Odśwież stronę, aby odczytać jej kontekst.";
  host.setAttribute("data-assessment-status", "unavailable");
}
function TzLh3WatchAssessment(host, lab, fields) {
  if (!host) return;
  fields = fields.filter(Boolean);
  var initial = fields.map(function (field) { return field.value; });
  function update() {
    var changed = fields.some(function (field, index) { return field.value !== initial[index]; });
    var assessment = lab.assessment;
    if (changed && assessment && assessment.status === "recorded") {
      assessment = Object.assign({}, assessment, { status: "invalidated", reasonCodes: ["result_or_clinical_date_changed"] });
    }
    TzLh3RenderSaved(host, assessment);
  }
  fields.forEach(function (field) { ["input", "change"].forEach(function (event) { field.addEventListener(event, update); }); });
}
function He(t,e,a){if(!Nt())return;var i=tt();if(!i||typeof i.savePatientNote!="function"||typeof i.listPatients!="function"){try{w.alert("Dodawanie termin\xF3w niedost\u0119pne \u2014 od\u015Bwie\u017C stron\u0119 (Ctrl+Shift+R).")}catch{}return}Bt();var r=a&&a.category==="absence"?a:null,n=a&&a.isActivity&&!r?a:null,o=a&&!a.isActivity&&a.id?a:null,s=r?"absence":n?"activity":"patient",l=r&&r.seriesId||null,d=null,u=o&&o.patientId||null,p=o?o.patientName||"":null,h=o&&o.category||"followup",x=n&&va(n.category)?n.category:"lecture",y=o&&typeof o.recheckDays=="number"&&o.recheckDays>0?o.recheckDays:null,z=y!=null,v=y??7,_=n?n.id:o?o.id:null,N=null,Bb=null,m=g.createElement("div");m.id="tzNewTermOverlay",m.className="tz-modal-overlay";var L=typeof t=="string"&&/^\d{4}-\d{2}-\d{2}$/.test(t)?t:Q();m.innerHTML='<div class="tz-modal" role="dialog" aria-modal="true" aria-label="Nowy termin"><div class="tz-modal__head"><button type="button" id="tzNtCancelTop" class="tz-head-cancel">Anuluj</button><h3>'+(r?"Edytuj nieobecno\u015B\u0107":n?"Edytuj zaj\u0119cie":o?"Edytuj termin":"Nowy termin")+'</h3><button type="button" id="tzNtSaveTop" class="tz-head-save">Zapisz</button></div><div class="tz-nt-mode" id="tzNtMode"><button type="button" data-mode="patient"'+(s==="patient"?' class="is-on"':"")+'>Pacjent</button><button type="button" data-mode="activity"'+(s==="activity"?' class="is-on"':"")+'>Zaj\u0119cie</button><button type="button" data-mode="absence"'+(s==="absence"?' class="is-on"':"")+'>Nieobecno\u015B\u0107</button></div><section class="tz-card-sec" id="tzNtAbsSec" style="display:none;"><p class="tz-sec-lbl">\u{1F334} Rodzaj nieobecno\u015Bci</p><div class="tz-ntcats" id="tzNtAbsKind">'+[["vacation","Urlop"],["conference","Konferencja"],["congress","Zjazd"],["training","Szkolenie"],["other","Inne"]].map(function(f,k){return'<button type="button" class="tz-ntcat'+(k===0?" is-on":"")+'" data-abskind="'+f[0]+'">'+f[1]+"</button>"}).join("")+'</div><input type="text" id="tzNtAbsName" autocomplete="off" style="margin-top:8px;" placeholder="Nazwa (opcjonalnie, np. Urlop wypoczynkowy)" aria-label="Nazwa nieobecno\u015Bci"><div style="display:flex;gap:10px;margin-top:8px;"><div style="flex:1;"><label for="tzNtAbsFrom">Od</label><input type="date" id="tzNtAbsFrom"></div><div style="flex:1;"><label for="tzNtAbsTo">Do</label><input type="date" id="tzNtAbsTo"></div></div><div class="tz-rep-sum" id="tzNtAbsSum" style="display:block;margin-top:8px;"></div></section><section class="tz-card-sec" id="tzNtPatientSec"><p class="tz-sec-lbl">\u{1F464} Pacjent</p><div class="tz-nt-lockpat" id="tzNtLockPat" style="display:none;"><span class="tz-nt-lockpat__av" id="tzNtLockAv"></span><span class="tz-nt-lockpat__nm" id="tzNtLockNm"></span><span class="tz-nt-lockpat__ic" aria-hidden="true">\u{1F512}</span><button type="button" class="tz-nt-editperson" id="tzNtEditPerson">\u270E Edytuj osob\u0119</button></div><p class="tz-nt-lockpat__cap" id="tzNtLockCap" style="display:none;">Pacjenta nie zmienia si\u0119 przy edycji terminu \u2014 mo\u017Cesz tylko poprawi\u0107 jego dane.</p><div class="tz-nt-combo" id="tzNtCombo"><input type="text" id="tzNtSearch" autocomplete="off" placeholder="Szukaj pacjenta\u2026"><div class="tz-nt-list" id="tzNtList"><div class="tz-nt-empty">Wczytuj\u0119 pacjent\xF3w\u2026</div></div></div><div class="tz-nt-ext" id="tzNtExtHint" style="display:none;"></div></section><section class="tz-card-sec" id="tzNtActSec" style="display:none;"><p class="tz-sec-lbl">\u{1F393} Rodzaj zaj\u0119cia</p><div class="tz-ntcats" id="tzNtKinds">'+_n.map(function(f){return'<button type="button" class="tz-ntcat'+(f[0]===x?" is-on":"")+'" data-kind="'+f[0]+'">'+b(f[1])+"</button>"}).join("")+'</div><input type="text" id="tzNtPlace" autocomplete="off" style="margin-top:8px;" placeholder="Miejsce / nazwa (np. UM Pozna\u0144, Poradnia Ostr\xF3w)" aria-label="Miejsce zaj\u0119cia"></section><section class="tz-card-sec" id="tzNtDetailsSec"><p class="tz-sec-lbl" id="tzNtTtlLbl">\u{1F4CB} Szczeg\xF3\u0142y</p><input type="text" id="tzNtTitle" autocomplete="off" value="'+b(o?o.title||"":"Wizyta kontrolna")+'" aria-label="Tytu\u0142 terminu"><div class="tz-ntcats" id="tzNtCats" style="margin-top:8px;"><button type="button" class="tz-ntcat'+(h==="followup"?" is-on":"")+'" data-cat="followup">Kontrola</button><button type="button" class="tz-ntcat'+(h==="wynik-badania"?" is-on":"")+'" data-cat="wynik-badania">Badanie</button><button type="button" class="tz-ntcat'+(h==="treatment"?" is-on":"")+'" data-cat="treatment">Leczenie</button><button type="button" class="tz-ntcat'+(h==="observation"?" is-on":"")+'" data-cat="observation">Obserwacja</button></div><div id="tzNtPendingSec" style="display:none;margin-top:10px;"><div class="tz-ntcats"><button type="button" class="tz-ntcat" id="tzNtPendingChk" aria-pressed="false">Czekam na wynik \u2014 przypominaj o sprawdzeniu</button></div><div id="tzNtRecheckWrap" style="display:none;margin-top:8px;"><div class="tz-nt-durcap">Sprawdzaj ponownie co</div><div class="tz-ntcats" id="tzNtRecheck"><button type="button" class="tz-ntcat is-on" data-recheck="7">7 dni</button><button type="button" class="tz-ntcat" data-recheck="3">3 dni</button><button type="button" class="tz-ntcat" data-recheck="14">14 dni</button><button type="button" class="tz-ntcat" data-recheck="custom">inne\u2026</button></div><input type="number" id="tzNtRecheckCustom" min="1" max="365" step="1" placeholder="liczba dni" style="display:none;margin-top:8px;max-width:140px;"><p class="tz-modal__footnote" style="font-size:0.74rem;color:#5b6672;margin-top:6px;text-align:left;">Wraca w Przypomnieniach co tyle dni, a\u017C oznaczysz wynik jako dost\u0119pny.</p></div></div></section><section class="tz-card-sec" id="tzNtTerminSec"><p class="tz-sec-lbl">\u{1F550} Termin</p><div class="tz-nt-daterow" id="tzNtDateRow"><input type="date" id="tzNtDate" value="'+b(L)+'" aria-label="Data terminu"><input type="time" id="tzNtTime" value="'+b(typeof e=="string"&&/^([01]\d|2[0-3]):[0-5]\d$/.test(e)?e:"10:00")+'" step="300" aria-label="Godzina"><button type="button" class="tz-nt-allday" id="tzNtAllDay" style="display:none;">Ca\u0142y dzie\u0144</button></div><div class="tz-nt-timesrow" id="tzNtDurRow" style="display:none;margin-top:8px;"><div class="tz-nt-timecol" id="tzNtStartCol"><span class="tz-nt-timecap" id="tzNtStartCap" aria-hidden="true">pocz\u0105tek</span></div><span class="tz-nt-dash" aria-hidden="true">\u2013</span><div class="tz-nt-timecol"><input type="time" id="tzNtTimeEnd" step="300" aria-label="Koniec zaj\u0119cia"><span class="tz-nt-timecap" aria-hidden="true">koniec</span></div></div><div id="tzNtDurWrap"><div class="tz-nt-durcap">Czas rezerwacji<span class="tz-nt-durhint">dotyczy kontroli</span></div><div class="tz-ntcats" id="tzNtDurPills"><button type="button" class="tz-ntcat" data-dur="20">20 min</button><button type="button" class="tz-ntcat is-on" data-dur="30">30 min</button><button type="button" class="tz-ntcat" data-dur="45">45 min</button><button type="button" class="tz-ntcat" data-dur="custom">inny\u2026</button></div><div class="tz-nt-durrow" id="tzNtDurCustomRow" style="display:none;margin-top:8px;"><input type="number" id="tzNtDurInput" min="5" max="240" step="5" value="60" inputmode="numeric" aria-label="Minuty rezerwacji"><label for="tzNtDurInput">min</label></div><div class="tz-nt-dur" id="tzNtDur">\u23F1 rezerwacja 30 min \xB7 Kontrola</div></div></section><section class="tz-card-sec" id="tzNtClinSec" style="display:none;padding:0;border:0;background:transparent;"><button type="button" class="tz-clin-toggle" id="tzNtClinToggle" aria-expanded="false"><span class="tz-clin-ic" aria-hidden="true">\u{1FA7A}</span><span class="tz-clin-ttl">Szczeg\xF3\u0142y kliniczne</span><span class="tz-clin-opt">opcjonalnie</span><span class="tz-clin-chev" aria-hidden="true"></span></button><div class="tz-clin-body" id="tzNtClinBody" style="display:none;"><label class="tz-clin-lbl" for="tzNtBody">Tre\u015B\u0107</label><textarea id="tzNtBody" class="tz-clin-ta" placeholder="np. 25 \xB5g 1\xD7dz. Kontrola TSH za 6 mies."></textarea><label class="tz-clin-lbl" for="tzNtTpl">Szablon (opcjonalnie)</label><select id="tzNtTpl" class="tz-clin-sel"><option value="none">Bez szablonu</option><option value="med-start">Lek \u2014 w\u0142\u0105czenie</option><option value="med-change">Lek \u2014 zmiana</option><option value="med-stop">Lek \u2014 odstawienie</option><option value="lab">Wynik badania</option></select><div id="tzNtMedSec" style="display:none;"><label class="tz-clin-lbl" for="tzNtMedName">Nazwa leku</label><input type="text" id="tzNtMedName" class="tz-clin-inp" placeholder="np. Euthyrox, Genotropin"><div class="tz-clin-row" style="margin-top:8px;"><div id="tzNtMedPrevWrap" style="display:none;"><label class="tz-clin-lbl" style="margin-top:0;" for="tzNtMedPrev">Poprzednia dawka</label><input type="text" id="tzNtMedPrev" class="tz-clin-inp" placeholder="25 \xB5g 1\xD7dz."></div><div id="tzNtMedDoseWrap"><label class="tz-clin-lbl tz-med-dose-lbl" style="margin-top:0;" for="tzNtMedDose">Dawka</label><input type="text" id="tzNtMedDose" class="tz-clin-inp" placeholder="50 \xB5g 1\xD7dz."></div></div></div><div id="tzNtLabSec" style="display:none;"><div class="tz-clin-row"><div><label class="tz-clin-lbl" for="tzNtLabTest">Badanie</label><input type="text" id="tzNtLabTest" class="tz-clin-inp" placeholder="TSH, fT4, IGF-1"></div><div><label class="tz-clin-lbl" for="tzNtLabValue">Warto\u015B\u0107</label><input type="text" id="tzNtLabValue" class="tz-clin-inp" placeholder="2,5 mIU/L"></div></div><label class="tz-clin-lbl" for="tzNtLabNorm">Norma (opcjonalnie)</label><input type="text" id="tzNtLabNorm" class="tz-clin-inp" placeholder="0,4\u20134,2 mIU/L"></div></div></section><section class="tz-card-sec" id="tzNtRxSec" style="display:none;"><p class="tz-sec-lbl" id="tzNtRxLbl">\u{1F501} Powtarzaj podanie</p><div class="tz-rep-sum" id="tzNtRxExtHint" style="display:none;margin-bottom:6px;"></div><div class="tz-ntcats" id="tzNtRxStep"><button type="button" class="tz-ntcat is-on" data-step="0">Jednorazowo</button><button type="button" class="tz-ntcat" data-step="7">co tydzie\u0144</button><button type="button" class="tz-ntcat" data-step="14">co 2 tyg.</button><button type="button" class="tz-ntcat" data-step="28">co 4 tyg.</button><button type="button" class="tz-ntcat" data-step="custom">inny</button></div><div id="tzNtRxBody" style="display:none;"><div id="tzNtRxCustomRow" style="display:none;margin-top:8px;align-items:center;gap:8px;"><span class="tz-sec-lbl" style="margin:0;">co</span><input type="number" id="tzNtRxStepInput" min="1" max="180" step="1" value="28" inputmode="numeric" style="width:80px;"> <span class="tz-sec-lbl" style="margin:0;">dni</span></div><p class="tz-sec-lbl" style="margin-top:10px;">Planuj do przodu</p><div class="tz-ntcats" id="tzNtRxHorizon"><button type="button" class="tz-ntcat" data-mon="3">3 mies.</button><button type="button" class="tz-ntcat" data-mon="6">6 mies.</button><button type="button" class="tz-ntcat" data-mon="9">9 mies.</button><button type="button" class="tz-ntcat is-on" data-mon="12">12 mies.</button></div><div class="tz-rep-sum" id="tzNtRxSum" style="display:block;margin-top:9px;"></div></div></section><section class="tz-card-sec" id="tzNtRepSec" style="display:none;"><p class="tz-sec-lbl">\u{1F501} Powtarzanie</p><div class="tz-ntcats" id="tzNtRepFreq"><button type="button" class="tz-ntcat is-on" data-rep="none">Nie powtarza</button><button type="button" class="tz-ntcat" data-rep="w1">Co tydzie\u0144</button><button type="button" class="tz-ntcat" data-rep="w2">Co 2 tyg.</button><button type="button" class="tz-ntcat" data-rep="m1">Co miesi\u0105c</button></div><div id="tzNtRepBody" style="display:none;"><div class="tz-rep-days" id="tzNtRepDays">'+[["Pn",1],["Wt",2],["\u015Ar",3],["Cz",4],["Pt",5],["So",6],["Nd",0]].map(function(f){return'<button type="button" data-dow="'+f[1]+'">'+f[0]+"</button>"}).join("")+'</div><div class="tz-rep-endrow" id="tzNtRepEnd"><button type="button" class="tz-ntcat is-on" data-end="m6">Przez 6 mies.</button><button type="button" class="tz-ntcat" data-end="until">Do dnia</button><button type="button" class="tz-ntcat" data-end="count">Liczba</button></div><input type="date" id="tzNtRepUntil" style="display:none;margin-top:8px;" aria-label="Koniec serii"><input type="number" id="tzNtRepCount" min="2" max="120" step="1" value="12" inputmode="numeric" style="display:none;margin-top:8px;width:92px;" aria-label="Liczba wyst\u0105pie\u0144"><label class="tz-rep-tog"><input type="checkbox" id="tzNtRepHol" checked> Pomijaj \u015Bwi\u0119ta pa\u0144stwowe</label><label class="tz-rep-tog"><input type="checkbox" id="tzNtRepWknd"> Pomijaj weekendy</label><div class="tz-rep-sum" id="tzNtRepSum" style="display:none;"></div></div></section>'+(o&&o.seriesId?'<section class="tz-card-sec" id="tzNtSeriesSec"><button type="button" class="tz-pop__series-btn" id="tzNtSeriesBtn">\u{1F4CB} Poka\u017C ca\u0142\u0105 seri\u0119</button><div id="tzNtSeriesBox" style="display:none;margin-top:8px;max-height:240px;overflow:auto;"></div></section>':"")+'<div class="tz-modal__err" id="tzNtErr"></div><div class="tz-modal__footnote"><button type="button" class="tz-link-btn" id="tzNtFull">Pe\u0142ny edytor \u2192</button></div><div class="tz-modal__actions"><button type="button" id="tzNtCancel">Anuluj</button><button type="button" class="tz-nt-save" id="tzNtSave">Zapisz termin</button></div></div>';var D=m.querySelector("#tzNtSearch"),C=m.querySelector("#tzNtList"),I=m.querySelector("#tzNtExtHint"),E=m.querySelector("#tzNtTitle"),S=m.querySelector("#tzNtDate"),j=m.querySelector("#tzNtErr"),A=m.querySelector("#tzNtSave"),$=m.querySelectorAll("#tzNtMode button[data-mode]"),et=m.querySelector("#tzNtPatientSec"),Z=m.querySelector("#tzNtActSec"),W=m.querySelectorAll("#tzNtKinds .tz-ntcat[data-kind]"),K=m.querySelector("#tzNtPlace"),X=m.querySelector("#tzNtTtlLbl"),nt=m.querySelector("#tzNtCats"),mt=m.querySelector("#tzNtDurRow"),kt=m.querySelector("#tzNtTimeEnd"),st=null,Wt=m.querySelector("#tzNtAllDay"),xe=m.querySelector("#tzNtDateRow"),je=m.querySelector("#tzNtStartCol"),ea=m.querySelector("#tzNtStartCap"),we=m.querySelector(".tz-modal__footnote"),aa=m.querySelector("#tzNtRepSec"),ia=m.querySelector("#tzNtRepBody"),jt=m.querySelectorAll("#tzNtRepFreq .tz-ntcat[data-rep]"),Et=m.querySelectorAll("#tzNtRepDays button[data-dow]"),re=m.querySelectorAll("#tzNtRepEnd .tz-ntcat[data-end]"),_e=m.querySelector("#tzNtRepUntil"),qe=m.querySelector("#tzNtRepCount"),Te=m.querySelector("#tzNtRepHol"),ne=m.querySelector("#tzNtRepWknd"),Gt=m.querySelector("#tzNtRepSum"),qt="none",oe="m6",Tt=!1,Me="Wizyta kontrolna";
const draft = TzCalendarDraft(m, () => {
  if (s !== "patient" && !u && !D.value.trim() && !patientDrafts.size) return null;
  const name = p || D.value.trim();
  return name ? "Pacjent – " + TzPatientLabel(name, N?.find(person => person.patientId === u), u) : "";
}, Bt);
// One set of drafts per open "Dodaj termin" dialog. Only an explicit row
// selection can restore a registered person's draft. The search string, the
// sidebar and the shared ID for unnamed external patients are never keys.
const patientDrafts = new Map();
let query = D.value, selectionRevision = 0, renderRecheck;
// Details may be entered before the first search. Once a free-text name
// has been used, changing it must not transfer those details to a new name.
let manualDetails = false, manualName = false;
function capturePatient() {
  return {
    title: E.value, day: S.value, time: it.value, category: h,
    duration: J, customDuration: U.value, pending: z, recheckDays: v,
    customRecheck: m.querySelector("#tzNtRecheckCustom").value,
    expanded: Ba.getAttribute("aria-expanded") === "true",
    body: Ra.value, template: de.value, medication: Wa.value, previousDose: Ya.value, dose: Ha.value,
    test: Ua.value, result: Va.value, norm: Za.value,
    step: Re, customStep: Oe.value, horizon: Pi, retry: Bb
  };
}
function showPatient(value) {
  h = value.category;
  J = value.duration;
  z = value.pending;
  v = value.recheckDays;
  Re = value.step;
  Pi = value.horizon;
  Bb = value.retry;
  S.value = value.day;
  st = it.value = value.time;
  U.value = value.customDuration;
  m.querySelector("#tzNtRecheckCustom").value = value.customRecheck;
  Ra.value = value.body;
  de.value = value.template;
  Wa.value = value.medication;
  Ya.value = value.previousDose;
  Ha.value = value.dose;
  Ua.value = value.test;
  Va.value = value.result;
  Za.value = value.norm;
  Oe.value = value.customStep;
  for (const button of Ka) button.classList.toggle("is-on", button.dataset.cat === h);
  renderRxStep();
  for (const button of sa) button.classList.toggle("is-on", Number(button.dataset.mon) === Pi);
  renderRecheck();
  pn(value.expanded);
  Ri();
  Ci();
  da();
  ua();
  // ua supplies a default for a missing title. Keep an intentionally empty
  // title empty so that normal validation still asks the user to fill it.
  E.value = value.title;
}
function recipientCurrent() {
  if (o) return u === o.patientId;
  if (D.value === query && (!u || p === query)) return true;
  wt("Wybierz ponownie pacjenta przed zapisem.");
  return false;
}
function canChangeRecipient() {
  return !o && s === "patient" && !A.disabled && !m.inert && draft.current();
}
function resetManualDraft() {
  // A free-text name has no unique ID to return to. Never move its fields to
  // a different name or silently lose them as the first letter is changed.
  if (!manualDetails && !Bb) return true;
  if (!w.confirm("Zmienić osobę i wyczyścić szczegóły tego terminu? Nie wybrano pacjenta z listy.")) return false;
  showPatient(emptyPatient);
  manualDetails = manualName = false;
  return true;
}
function searchRecipient() {
  if (D.value === query) return;
  if (!canChangeRecipient()) { D.value = query; return; }
  draft.cancelLookup();
  if (u) {
    patientDrafts.set(u, capturePatient());
    showPatient(emptyPatient);
    u = p = null;
  } else if ((manualName || Bb) && D.value.trim() !== query.trim() && !resetManualDraft()) {
    D.value = query;
  }
  query = D.value;
  selectionRevision++;
  Yt();
  Be();
  ra();
  ke();
}
function chooseRecipient(id, name) {
  if (!canChangeRecipient() || !recipientCurrent() || !id || id === i.EXTERNAL_PATIENT_ID ||
      !N?.some(person => person.patientId === id && person.name === name)) return;
  draft.cancelLookup();
  if (id !== u) {
    if (u) patientDrafts.set(u, capturePatient());
    // Selection may come directly from the suggestions without an input
    // event (e.g. two people with the same name).
    // A partial search may match another person's longer name. Keep a
    // manually named draft only for an explicit, unambiguous exact choice.
    const differentName = manualName && (name !== query.trim() ||
      N.some(person => person.patientId !== id && Pt(person.name) === Pt(name)));
    if (u || patientDrafts.has(id) || differentName || Bb) {
      if (!u && !resetManualDraft()) return;
      showPatient(patientDrafts.get(id) || emptyPatient);
    }
    selectionRevision++;
  }
  manualDetails = manualName = false;
  u = id;
  query = p = D.value = name;
  Yt();
  Ht();
  ke();
}
function wt(f){j.textContent=f,j.style.display="block"}function Yt(){j.textContent="",j.style.display="none"}function ra(){o||C.classList.add("is-open")}function Ht(){C.classList.remove("is-open")}function Pa(){return C.classList.contains("is-open")}function Be(){if(o){Ht();return}if(N){for(var f=Pt(D.value),k=[],F=0;F<N.length;F+=1){var O=N[F];if((!f||Pt(O.name).indexOf(f)>=0)&&k.push(O),k.length>=30)break}for(var V=(D.value||"").trim(),dt=!1,ct=0;ct<N.length;ct+=1)if(Pt(N[ct].name)===f){dt=!0;break}
const nameCount = new Map();
for (const person of N) {
  const name = Pt(person.name);
  nameCount.set(name, (nameCount.get(name) || 0) + 1);
}
function Se(person) {
  if (nameCount.get(Pt(person.name)) > 1) return TzPersonInfo(person, person.patientId);
  return person.birthYear ? "ur. " + person.birthYear : person.age != null ? person.age + " l." : "";
}
var pe = "";
if(k.forEach(function(Y){var ot=Y.ext?' <span style="font-size:0.72rem;color:#0F6E56;">\xB7 spoza bazy</span>':"",Qt=Se(Y),fa=nameCount.get(Pt(Y.name))>1,ll=Qt?' <span class="tz-nt-meta" style="font-size:0.78rem;color:'+(fa?"#C2271D":"#5b6672")+";font-weight:"+(fa?"600":"400")+';">\xB7 '+b(Qt)+"</span>":"";pe+='<div class="tz-nt-item'+(fa?" tz-nt-item--dup":"")+(Y.patientId===u?" is-sel":"")+'" data-pid="'+b(Y.patientId)+'" data-name="'+b(Y.name)+'">'+b(Y.name)+ll+ot+"</div>"}),V&&!dt&&(pe+='<div class="tz-nt-item tz-nt-extadd" data-extadd="'+b(V)+'">\uFF0B Dodaj \u201E'+b(V)+"\u201D do rejestru spoza bazy</div>"),!pe){C.innerHTML="",Ht();return}C.innerHTML=pe;
for (const row of C.querySelectorAll(".tz-nt-item[data-pid]")) {
  row.addEventListener("mousedown", event => {
    event.preventDefault();
    if (C.contains(row)) chooseRecipient(row.dataset.pid, row.dataset.name);
  });
}
const external = C.querySelector(".tz-nt-extadd");
external?.addEventListener("mousedown", event => {
  event.preventDefault();
  if (!C.contains(external) || !canChangeRecipient() || !recipientCurrent()) return;
  const name = external.dataset.extadd;
  draft.addExternal(name, external, created => {
    N.push({patientId: created.patientId, name, ext: true});
    chooseRecipient(created.patientId, name);
  }, matches => {
    for (const match of matches) {
      if (!N.some(person => person.patientId === match.patientId)) N.push(match);
    }
    Be();
    ra();
  });
});
}
}
const checkRecipient = TzRecipientDirectory(i, draft, list => {
  N = list;
  if (o && u && Ga) Ga.textContent = TzPatientLabel(p, N.find(person => person.patientId === u), u);
  Be();
}, () => {
  C.innerHTML = '<div class="tz-nt-empty">Nie udało się wczytać listy pacjentów.</div>';
});
function ke(){
  const query = D.value.trim();
  const info = u && !o ? TzPersonInfo(N?.find(person => person.patientId === u), u) : "";
  const hint = !u && query.length >= 2 ? "↳ wybierz z listy albo kliknij „Dodaj „" + query + "” do rejestru spoza bazy”, by zapamiętać tę osobę" : "";
  I.textContent = info || hint;
  if (I.textContent) I.style.display = "block";
  else I.style.display = "none";
}
D.addEventListener("input", searchRecipient);
D.addEventListener("change", searchRecipient);
D.addEventListener("focus", () => { Be(); ra(); });
D.addEventListener("blur", () => {
  if (!u && manualDetails && query.trim()) manualName = true;
  Ht();
  ke();
});
var it=m.querySelector("#tzNtTime"),na=m.querySelector("#tzNtDur"),le=m.querySelector("#tzNtDurWrap"),P=m.querySelector("#tzNtDurPills"),B=m.querySelector("#tzNtDurCustomRow"),U=m.querySelector("#tzNtDurInput"),at=P?P.querySelectorAll(".tz-ntcat"):[],J=o&&o.durationMin>=5&&o.durationMin<=240?o.durationMin:En();function Aa(f){return f===20||f===30||f===45?f:"custom"}function Ci(){for(var f=Aa(J),k=0;k<at.length;k+=1){var F=at[k].getAttribute("data-dur"),O=F==="custom"?f==="custom":parseInt(F,10)===J&&f!=="custom";at[k].classList.toggle("is-on",O)}B&&(B.style.display=f==="custom"?"flex":"none"),f==="custom"&&U&&g.activeElement!==U&&(U.value=String(J))}function oa(){if(na){var f=/^([01]\d|2[0-3]):[0-5]\d$/.test(it.value||"")?it.value:"10:00";na.textContent="\u23F1 "+f+"\u2013"+Dc(f,J)+" \xB7 "+J+" min \xB7 "+(zt[h]||"Wizyta")}}for(var Li=0;Li<at.length;Li+=1)(function(f){f.addEventListener("click",function(){var k=f.getAttribute("data-dur");if(k==="custom"){var F=U?parseInt(U.value,10):NaN;if(J=F>=5&&F<=240?F:Aa(J)==="custom"?J:60,Ci(),U)try{U.focus()}catch{}}else J=parseInt(k,10),Ci();oa()})})(at[Li]);U&&U.addEventListener("input",function(){var f=parseInt(U.value,10);f>=5&&f<=240&&(J=f,oa())}),it&&it.addEventListener("input",function(){s!=="activity"&&$a(h)&&oa()}),Ci(),oa();var Fi=m.querySelector("#tzNtRxSec"),an=m.querySelector("#tzNtRxBody"),la=m.querySelectorAll("#tzNtRxStep .tz-ntcat[data-step]"),sa=m.querySelectorAll("#tzNtRxHorizon .tz-ntcat[data-mon]"),rn=m.querySelector("#tzNtRxCustomRow"),Oe=m.querySelector("#tzNtRxStepInput"),Ii=m.querySelector("#tzNtRxSum"),Re="0",Pi=12;function Ai(){if(Re==="custom"){var f=Oe?parseInt(Oe.value,10):NaN;return f>=1&&f<=180?f:28}return parseInt(Re,10)||0}function el(f){var k=f%10,F=f%100;return f===1?"podanie":k>=2&&k<=4&&!(F>=12&&F<=14)?"podania":"poda\u0144"}function da(){if(Ii){var f=Ai();if(!f){Ii.textContent="";return}var k=Kn(tzPrzedluzStart(f)||S.value||c.anchorISO,f,Pi);Ii.textContent=k.length?"\u2192 "+k.length+" "+el(k.length)+" co "+f+" dni, ostatnie "+Ct(k[k.length-1]):""}}function tzPrzedluzanie(){return!!(_&&o&&o.seriesId)}var tzSeriaOst=null,tzSeriaN=0;function tzPrzedluzStart(f){if(!tzPrzedluzanie()||!tzSeriaOst||!(f>=1))return null;var k=H(tzSeriaOst);if(!k)return null;return k.setDate(k.getDate()+f),R(k)}if(tzPrzedluzanie()){try{var tzLbl=m.querySelector("#tzNtRxLbl"),tzJed=m.querySelector('#tzNtRxStep .tz-ntcat[data-step="0"]'),tzHint=m.querySelector("#tzNtRxExtHint");tzLbl&&(tzLbl.textContent="\u{1F501} Przed\u0142u\u017C seri\u0119"),tzJed&&(tzJed.textContent="Nie przed\u0142u\u017Caj");var tzKrok=o.seriesRule&&o.seriesRule.stepDays>=1?o.seriesRule.stepDays:0;tzKrok&&Oe&&[7,14,28].indexOf(tzKrok)<0&&(Oe.value=String(tzKrok));tzSeriaOst=pt(o)||null;
function showSeriesHint(text) {
  if (!tzHint || !draft.belongs()) return;
  tzHint.textContent = text;
  tzHint.style.display = "block";
}
TzReadSeries(i, o, draft.belongs).then(function(F){var k=(F||[]).map(pt).filter(Boolean).sort();k.length&&(tzSeriaOst=k[k.length-1],tzSeriaN=k.length,!tzKrok&&k.length>1&&(tzKrok=Math.round((H(k[k.length-1])-H(k[k.length-2]))/864e5)));showSeriesHint("Ta seria: "+tzSeriaN+" "+ci(tzSeriaN)+(tzKrok?" co "+tzKrok+" dni":"")+", ostatni termin "+Ct(tzSeriaOst)+". Nowe podania dojd\u0105 po nim."),da()}).catch(error => showSeriesHint(TzSeriesError(error)));
}catch(tzErr){}}function ji(){return s!=="activity"&&h==="treatment"&&Ai()>0}
function renderRxStep() {
  for (const button of la) button.classList.toggle("is-on", button.dataset.step === Re);
  if (an) an.style.display = Re === "0" ? "none" : "";
  if (rn) rn.style.display = Re === "custom" ? "flex" : "none";
}
for (const button of la) button.addEventListener("click", () => {
  Re = button.dataset.step;
  renderRxStep();
  da();
  ja();
  if (Re === "custom") Oe?.focus();
});
for(var Ti=0;Ti<sa.length;Ti+=1)(function(f){f.addEventListener("click",function(){Pi=parseInt(f.getAttribute("data-mon"),10)||12;for(var k=0;k<sa.length;k+=1)sa[k].classList.toggle("is-on",sa[k]===f);da()})})(sa[Ti]);Oe&&Oe.addEventListener("input",function(){da()});function ja(){A&&(A.textContent=s==="absence"?l?"Zapisz zmiany":"Zapisz nieobecno\u015B\u0107":ji()?tzPrzedluzanie()?"Zapisz i przed\u0142u\u017C seri\u0119":"Sprawd\u017A i zapisz":_?"Zapisz zmiany":"Zapisz termin")}var qa=m.querySelector("#tzNtAbsSec"),se=m.querySelectorAll("#tzNtAbsKind .tz-ntcat[data-abskind]"),Ta=m.querySelector("#tzNtAbsName"),St=m.querySelector("#tzNtAbsFrom"),Mt=m.querySelector("#tzNtAbsTo"),nn=m.querySelector("#tzNtAbsSum"),Mi={vacation:"Urlop",conference:"Konferencja",congress:"Zjazd",training:"Szkolenie",other:"Nieobecno\u015B\u0107"},ca="vacation";St&&(St.value=t&&/^\d{4}-\d{2}-\d{2}$/.test(t)?t:c.anchorISO||Q()),Mt&&(Mt.value=St?St.value:c.anchorISO||Q());
function TzAbsenceRange() {
  const start = H(St.value), end = H(Mt.value);
  if (R(start) !== St.value || R(end) !== Mt.value || end < start) {
    return { error: "Wybierz poprawny zakres dat (Do nie może być wcześniej niż Od)." };
  }
  const days = [];
  for (const date = new Date(start); date <= end; date.setDate(date.getDate() + 1)) {
    if (days.length >= Ae) return { error: "Jedna nieobecność może obejmować maksymalnie " + Ae + " dni." };
    days.push(R(date));
  }
  return { days };
}
function Ma() {
  if (!nn) return;
  const { days, error } = TzAbsenceRange();
  nn.textContent = error || "Całodniowo · " + days.length + (days.length === 1 ? " dzień" : " dni") +
    " oznaczonych jako niedostępne.";
}
for(var Bi=0;Bi<se.length;Bi+=1)(function(f){f.addEventListener("click",function(){ca=f.getAttribute("data-abskind");for(var k=0;k<se.length;k+=1)se[k].classList.toggle("is-on",se[k]===f)})})(se[Bi]);if(St&&St.addEventListener("change",function(){Mt&&Mt.value<St.value&&(Mt.value=St.value),Ma()}),Mt&&Mt.addEventListener("change",Ma),r&&l){TzReadSeries(i, r, draft.belongs).then(function(f){var k=(f||[]).filter(function(M){return M&&M.category==="absence"&&M.dueDateISO});if(k.length){var F={},O=[];k.forEach(function(M){var lt=String(M.dueDateISO).slice(0,10);lt&&!F[lt]&&(F[lt]=M,O.push(lt))}),O.sort();
if (O.length !== f.length || !TzSameSeriesVersion(F[pt(r)], r)) throw new Error(TzSeriesChanged);
d=F;var V=k[0].title&&String(k[0].title).trim()||"Nieobecno\u015B\u0107",dt=null;Object.keys(Mi).forEach(function(M){!dt&&Mi[M]===V&&(dt=M)}),ca=dt||"other";for(var ct=0;ct<se.length;ct+=1)se[ct].classList.toggle("is-on",se[ct].getAttribute("data-abskind")===ca);Ta&&(Ta.value=dt?"":V),St&&(St.value=O[0]),Mt&&(Mt.value=O[O.length-1]),Ma()}}).catch(error => { if (draft.belongs()) wt(TzSeriesError(error)); })}var Ee=m.querySelector("#tzNtClinSec"),Ba=m.querySelector("#tzNtClinToggle"),Oa=m.querySelector("#tzNtClinBody"),Ra=m.querySelector("#tzNtBody"),de=m.querySelector("#tzNtTpl"),ln=m.querySelector("#tzNtMedSec"),sn=m.querySelector("#tzNtLabSec"),dn=m.querySelector("#tzNtMedPrevWrap"),cn=m.querySelector("#tzNtMedDoseWrap"),Wa=m.querySelector("#tzNtMedName"),Ya=m.querySelector("#tzNtMedPrev"),Ha=m.querySelector("#tzNtMedDose"),Ua=m.querySelector("#tzNtLabTest"),Va=m.querySelector("#tzNtLabValue"),Za=m.querySelector("#tzNtLabNorm");function pn(f){Oa&&(Oa.style.display=f?"":"none"),Ba&&Ba.setAttribute("aria-expanded",f?"true":"false")}function Ri(){if(de){var f=de.value,k=f==="med-start"||f==="med-change"||f==="med-stop",F=f==="lab";ln&&(ln.style.display=k?"":"none"),sn&&(sn.style.display=F?"":"none"),dn&&(dn.style.display=f==="med-change"?"block":"none"),cn&&(cn.style.display=f==="med-start"||f==="med-change"?"block":"none");var O=Ee?Ee.querySelector(".tz-med-dose-lbl"):null;O&&(O.textContent=f==="med-change"?"Nowa dawka":"Dawka")}}Ba&&Ba.addEventListener("click",function(){pn(Oa&&Oa.style.display==="none")}),de&&de.addEventListener("change",Ri),(function(){if(!o){Ri();return}Ra&&(Ra.value=o.body||"");var f=o.medication,k=o.labResult,F="none";f&&f.action&&(f.action==="start"||f.action==="change"||f.action==="stop")?(F="med-"+f.action,Wa&&(Wa.value=f.name||""),Ha&&(Ha.value=f.dose||""),Ya&&(Ya.value=f.previousDose||"")):k&&(k.test||k.value)&&(F="lab",Ua&&(Ua.value=k.test||""),Va&&(Va.value=k.value||""),Za&&(Za.value=k.norm||"")),de&&(de.value=F),Ri();var O=!!(o.body&&String(o.body).trim()||f||k&&(k.test||k.value));pn(O)})();
/* P-BADANIA-WEJSCIE (decyzja wlasciciela 2026-11-15): nowego wyniku badania nie wpisuje sie recznie - taki wpis
   zapisywal sie bez oceny. Wyniki dodaje sie w Jednostkach lab. pacjentowi wczytanemu do formularza. Szablon
   „Wynik badania” zostaje tylko przy edycji wpisu, ktory juz niesie wynik (wybrany wyzej jako "lab"). */
(function(){if(!de||de.value==="lab")return;var TzBezWyniku=de.querySelector('option[value="lab"]');TzBezWyniku&&TzBezWyniku.parentNode&&TzBezWyniku.parentNode.removeChild(TzBezWyniku)})();
var TzLh3EditorAssessment=TzLh3SavedAssessment(sn,o&&o.labResult);TzLh3WatchAssessment(TzLh3EditorAssessment,o&&o.labResult,[Ua,Va,Za,de]);var TzHrEditorReference=TzHrSavedReference(sn,o&&o.labResult);TzHrWatchReference(TzHrEditorReference,o&&o.labResult,[Ua,Va,de]);function un(){var f={body:Ra&&Ra.value||""},k=de?de.value:"none";
function TzHrPreserveNormEdit(original, replacement) {
  if (!original || !Object.prototype.hasOwnProperty.call(original, "hormoneReference") || !replacement ||
      (original.test || "") !== (replacement.test || "") || (original.value || "") !== (replacement.value || "")) return replacement;
  var result = Object.assign({}, original);
  if (Object.prototype.hasOwnProperty.call(replacement, "norm")) result.norm = replacement.norm;
  else delete result.norm;
  return result;
}
if(k==="med-start"||k==="med-change"||k==="med-stop"){var F={action:{"med-start":"start","med-change":"change","med-stop":"stop"}[k]},O=(Wa&&Wa.value||"").trim();O&&(F.name=O);var V=(Ha&&Ha.value||"").trim();V&&(k==="med-start"||k==="med-change")&&(F.dose=V);var dt=(Ya&&Ya.value||"").trim();dt&&k==="med-change"&&(F.previousDose=dt),f.medication=F,f.labResult=null}else if(k==="lab"){var ct={},M=(Ua&&Ua.value||"").trim();M&&(ct.test=M);var lt=(Va&&Va.value||"").trim();lt&&(ct.value=lt);var ut=(Za&&Za.value||"").trim();ut&&(ct.norm=ut),f.medication=null,f.labResult=o&&o.labResult&&M===(o.labResult.test||"")&&lt===(o.labResult.value||"")&&ut===(o.labResult.norm||"")?o.labResult:ct.test||ct.value?ct:null;f.labResult=TzHrPreserveNormEdit(o&&o.labResult,f.labResult)}else f.medication=null,f.labResult=null;return f}function fn(){for(var f=[],k=0;k<Et.length;k+=1)Et[k].classList.contains("is-on")&&f.push(parseInt(Et[k].getAttribute("data-dow"),10));return f}function al(){return{mode:oe,untilISO:_e.value||null,count:parseInt(qe.value,10)||12}}function mn(){return qt==="none"?null:Jn(S.value||Q(),qt,fn(),al(),!!Te.checked,!!ne.checked)}var il={w1:"co tydzie\u0144",w2:"co 2 tygodnie",m1:"co miesi\u0105c"};function $t(){var f=qt!=="none";ia.style.display=f?"":"none";var k=m.querySelector("#tzNtRepDays");if(k.style.display=qt==="m1"?"none":"",_e.style.display=oe==="until"?"":"none",qe.style.display=oe==="count"?"":"none",!f){Gt.style.display="none";return}var F=mn();if(!F||!F.dates.length){Gt.style.display="",Gt.textContent="Seria nie zawiera \u017Cadnych wyst\u0105pie\u0144 \u2014 sprawd\u017A dni i koniec serii.";return}var O=F.dates[F.dates.length-1];Gt.style.display="",Gt.textContent="\u{1F501} "+(il[qt]||"")+" \xB7 "+F.dates.length+" wyst\u0105pie\u0144 do "+Ct(O)+(F.skippedHol?" \xB7 pomini\u0119te \u015Bwi\u0119ta: "+F.skippedHol:"")+(F.capped?" \xB7 \u26A0 seria obci\u0119ta do "+F.dates.length+" wyst\u0105pie\u0144 (maks. "+Ae+" wyst\u0105pie\u0144, 3 lata w trybie \u201ELiczba\u201D lub zbyt d\u0142ugi zakres) \u2014 skr\u00F3\u0107 zakres lub podziel seri\u0119":"")}for(var Wi=0;Wi<jt.length;Wi+=1)(function(f){f.addEventListener("click",function(){qt=f.getAttribute("data-rep");for(var k=0;k<jt.length;k+=1)jt[k].classList.toggle("is-on",jt[k]===f);$t()})})(jt[Wi]);for(var Yi=0;Yi<Et.length;Yi+=1)(function(f){f.addEventListener("click",function(){f.classList.toggle("is-on"),$t()})})(Et[Yi]);for(var Hi=0;Hi<re.length;Hi+=1)(function(f){f.addEventListener("click",function(){oe=f.getAttribute("data-end");for(var k=0;k<re.length;k+=1)re[k].classList.toggle("is-on",re[k]===f);$t()})})(re[Hi]);_e.addEventListener("change",$t),qe.addEventListener("input",$t),Te.addEventListener("change",$t),ne.addEventListener("change",$t),S.addEventListener("change",function(){try{da()}catch{}if(qt!=="none"&&fn().length===0){var f=H(S.value);if(f)for(var k=0;k<Et.length;k+=1)Et[k].classList.toggle("is-on",parseInt(Et[k].getAttribute("data-dow"),10)===f.getDay())}$t()}),(function(){var f=H(L);if(f)for(var k=0;k<Et.length;k+=1)Et[k].classList.toggle("is-on",parseInt(Et[k].getAttribute("data-dow"),10)===f.getDay())})();function pa(f){kt.value=Qa(it.value||"10:00",f)}function rl(){if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(it.value||"")||!/^([01]\d|2[0-3]):[0-5]\d$/.test(kt.value||""))return NaN;var f=yt(kt.value)-yt(it.value);return f<0?f+1440:f}function bn(f){f?je&&it.parentElement!==je&&je.insertBefore(it,ea):xe&&it.parentElement!==xe&&xe.insertBefore(it,Wt)}function ua(){if(s==="absence"){qa&&(qa.style.display=""),[et,Z,m.querySelector("#tzNtDetailsSec"),m.querySelector("#tzNtTerminSec"),Ee,Fi,aa,we].forEach(function(dt){dt&&(dt.style.display="none")}),Ma(),ja();return}qa&&(qa.style.display="none");var f=m.querySelector("#tzNtDetailsSec");f&&(f.style.display="");var k=m.querySelector("#tzNtTerminSec");k&&(k.style.display=""),we&&(we.style.display="");var F=s==="activity";if(F&&!Tt&&!kt.value&&pa(Ut[x]||60),et.style.display=F?"none":"",Z.style.display=F?"":"none",nt.style.display=F?"none":"",X.textContent=F?"\u{1F4CB} Temat (opcjonalnie)":"\u{1F4CB} Szczeg\xF3\u0142y",we&&(we.style.display=F?"none":""),aa.style.display=F&&!_?"":"none",F&&!_&&$t(),Fi&&(Fi.style.display=!F&&h==="treatment"&&(!_||tzPrzedluzanie())?"":"none"),!F&&h==="treatment"&&(!_||tzPrzedluzanie())&&da(),typeof ja=="function"&&ja(),F)E.value===Me&&(E.value=""),E.placeholder="Temat zaj\u0119cia (np. cukrzyca typu 1)",bn(!0),Wt.style.display="",it.style.display=Tt?"none":"",mt.style.display=Tt?"none":"flex",le&&(le.style.display="none"),Ee&&(Ee.style.display="none"),Wt.classList.toggle("is-on",Tt);else{E.value||(E.value=Me),E.placeholder="";var O=$a(h);bn(!1),Wt.style.display="none",it.style.display=O?"":"none",mt.style.display="none",le&&(le.style.display=O?"":"none"),O&&oa(),Ee&&(Ee.style.display="")}try{var V=m.querySelector("#tzNtPendingSec");V&&(V.style.display=!F&&h==="wynik-badania"?"":"none")}catch{}}for(var Ka=m.querySelectorAll("#tzNtCats .tz-ntcat[data-cat]"),Ui=0;Ui<Ka.length;Ui+=1)(function(f){f.addEventListener("click",function(){h=f.getAttribute("data-cat");for(var k=0;k<Ka.length;k+=1)Ka[k].classList.remove("is-on");f.classList.add("is-on"),ua()})})(Ka[Ui]);(function(){var f=m.querySelector("#tzNtPendingChk"),k=m.querySelector("#tzNtRecheckWrap"),F=m.querySelector("#tzNtRecheckCustom"),O=m.querySelectorAll("#tzNtRecheck .tz-ntcat[data-recheck]");if(!f)return;function V(){for(var M=![3,7,14].includes(v),lt=0;lt<O.length;lt++){var ut=O[lt].getAttribute("data-recheck"),Se=ut==="custom"?M:parseInt(ut,10)===v;O[lt].classList.toggle("is-on",Se)}F&&(F.style.display=M?"":"none",M&&!F.value&&(F.value=String(v)))}function dt(){f.classList.toggle("is-on",z),f.setAttribute("aria-pressed",z?"true":"false"),k&&(k.style.display=z?"":"none")}f.addEventListener("click",function(){z=!z,dt()});for(var ct=0;ct<O.length;ct++)(function(M){M.addEventListener("click",function(){var lt=M.getAttribute("data-recheck");if(lt==="custom"){var ut=F?parseInt(F.value,10):NaN;v=isFinite(ut)&&ut>=1&&ut<=365?ut:21}else v=parseInt(lt,10);if(V(),F&&lt==="custom")try{F.focus()}catch{}})})(O[ct]);F&&F.addEventListener("input",function(){var M=parseInt(F.value,10);isFinite(M)&&M>=1&&M<=365&&(v=M)});
  renderRecheck = () => { dt(); V(); };
  renderRecheck();
})();
for(var Vi=0;Vi<W.length;Vi+=1)(function(f){f.addEventListener("click",function(){x=f.getAttribute("data-kind");for(var k=0;k<W.length;k+=1)W[k].classList.remove("is-on");f.classList.add("is-on"),!_&&Ut[x]&&pa(Ut[x]),ua()})})(W[Vi]);
// The activity editor reuses the visible title and time controls. Keep its
// subject and retry state separate from a patient's appointment.
const modeValues = new Map();
for (const button of $) button.addEventListener("click", () => {
  const next = button.dataset.mode;
  if (next === s || button.disabled || A.disabled || !draft.current()) return;
  draft.cancelLookup();
  selectionRevision++;
  modeValues.set(s, { title: E.value, day: S.value, time: it.value, retry: Bb });
  const values = modeValues.get(next);
  s = next;
  E.value = values?.title ?? (s === "patient" ? Me : "");
  S.value = values?.day ?? emptyPatient.day;
  st = it.value = values?.time ?? emptyPatient.time;
  Bb = values?.retry ?? null;
  for (const option of $) option.classList.toggle("is-on", option === button);
  Yt();
  ua();
  if (values) E.value = values.title;
});
if(Wt.addEventListener("click",function(){Tt=!Tt,ua()}),n?(K.value=n.patientName||n.externalName||"",E.value=n.title||"",n.dueTime&&/^([01]\d|2[0-3]):[0-5]\d$/.test(n.dueTime)?it.value=n.dueTime:Tt=!0,n.dueTime&&n.durationMin>0?kt.value=Qa(n.dueTime,n.durationMin):pa(Ut[x]||60)):s==="activity"&&Ut[x]&&pa(Ut[x]),o)try{var vn=m.querySelector("#tzNtLockPat"),Xa=m.querySelector("#tzNtLockAv"),Ga=m.querySelector("#tzNtLockNm"),hn=m.querySelector("#tzNtLockCap"),zn=m.querySelector("#tzNtCombo"),gn=p||"(bez nazwiska)",nl=gn.split(/\s+/).filter(Boolean).slice(0,2).map(function(f){return f.charAt(0).toUpperCase()}).join("")||"\u2022";Xa&&(Xa.textContent=nl),Ga&&(Ga.textContent=gn),vn&&(vn.style.display="flex"),hn&&(hn.style.display=""),zn&&(zn.style.display="none");var yn=m.querySelector("#tzNtEditPerson");yn&&yn.addEventListener("click",function(){if (!draft.current()) return;co(o,function(f){p=f;Ga&&(Ga.textContent=TzPatientLabel(f, N?.find(person => person.patientId === u), u)),Xa&&(Xa.textContent=(f||"").split(/\s+/).filter(Boolean).slice(0,2).map(function(k){return k.charAt(0).toUpperCase()}).join("")||"\u2022")})});var Ki=m.querySelector('#tzNtMode button[data-mode="activity"]');Ki&&(Ki.disabled=!0,Ki.classList.add("is-disabled"))}catch{}var Xi=m.querySelector("#tzNtSeriesBtn"),ce=m.querySelector("#tzNtSeriesBox");if(Xi&&ce&&o&&o.seriesId){var xn=!1;Xi.addEventListener("click",function(){var f=ce.style.display==="none";if(ce.style.display=f?"flex":"none",ce.style.flexDirection="column",ce.style.gap="3px",Xi.textContent=f?"\u{1F4CB} Ukryj seri\u0119":"\u{1F4CB} Poka\u017C ca\u0142\u0105 seri\u0119",f&&!xn){xn=!0,ce.innerHTML='<div style="padding:8px;color:#888;font-size:12px;">\u0141adowanie\u2026</div>';TzReadSeries(i, o, draft.belongs).then(function(F){ce.innerHTML=ir(F,o.id)}).catch(function(error){ce.innerHTML='<div style="padding:8px;color:#b42318;font-size:12px;">' + b(TzSeriesError(error)) + '</div>'})}})}st=it.value||null,it.addEventListener("change",function(){if(s!=="activity"){st=it.value;return}var f=NaN;st&&/^([01]\d|2[0-3]):[0-5]\d$/.test(kt.value||"")&&(f=yt(kt.value)-yt(st),f<0&&(f+=1440)),(!isFinite(f)||f<5)&&(f=Ut[x]||60),pa(f),st=it.value}),ua();
const emptyPatient = capturePatient();
if (s !== "patient") emptyPatient.title = Me;
function markManualEdit(event) {
  if (s !== "patient" || u || event.target === D) return;
  if (event.type !== "click" || event.target.closest("[data-cat],[data-step],[data-mon],[data-dur],[data-recheck],#tzNtPendingChk")) {
    manualDetails = true;
    if (query.trim()) manualName = true;
  }
}
m.addEventListener("input", markManualEdit);
m.addEventListener("change", markManualEdit);
m.addEventListener("click", markManualEdit, true);
function appointmentRecheckDays() {
  return h === "wynik-badania" && z && v >= 1 && v <= 365 ? v : null;
}
function ol(){
  Yt();
  if (s === "absence") {
    const { days, error } = TzAbsenceRange();
    if (error) {
      wt(error);
      St.focus();
      return null;
    }
    const label = Ta.value.trim() || Mi[ca] || "Nieobecność";
    return { mode: "absence", kind: ca, label, days };
  }
var F=S.value||"";if(s==="activity"){var O=(K.value||"").trim(),V=(E.value||"").trim();if((O+V).length<2){wt("Podaj miejsce lub temat zaj\u0119cia (min. 2 znaki).");try{K.focus()}catch{}return null}if(!/^\d{4}-\d{2}-\d{2}$/.test(F)){wt("Podaj dat\u0119 zaj\u0119cia.");try{S.focus()}catch{}return null}return{mode:"activity",place:O,topic:V,dISO:F}}var dt=null;if(!u&&(dt=(D.value||"").trim(),dt.length<2)){wt("Wpisz osob\u0119 (min. 2 znaki) albo wybierz pacjenta z listy.");try{D.focus()}catch{}return null}var ct=(E.value||"").trim();if(!ct){wt("Podaj tytu\u0142 terminu (np. \u201EKontrola wzrostu\u201D).");try{E.focus()}catch{}return null}if(!/^\d{4}-\d{2}-\d{2}$/.test(F)){wt("Podaj dat\u0119 terminu.");try{S.focus()}catch{}return null}return{mode:"patient",title:ct,dISO:F,extName:dt}}
function Bc(mode, sid) {
  if (!Bb || Bb.mode !== mode) Bb = TzSeriesAttempt(mode, sid);
  return Bb;
}
function enableSave() {
  A.disabled = false;
  m.querySelector("#tzNtSaveTop").disabled = false;
}
A.addEventListener("click",function(){
  if (!draft.current() || A.disabled || (s === "patient" && !recipientCurrent())) return;
  if (draft.waiting()) { wt("Trwa dodawanie osoby. Poczekaj na zakończenie lub wybierz pacjenta."); return; }
  if (s === "patient" && !u && D.value.trim()) {
    const warning = checkRecipient(D.value);
    if (warning) { wt(warning); D.focus(); return; }
  }
  if (Bb?.plan && ((s === "patient" && !ji()) || (s === "activity" && qt === "none"))) {
    wt(TzRetryChanged);
    return;
  }
  if (s === "absence" && l && !d) { wt(TzSeriesUnverified); return; }
  var f=ol();if(f){
    if (f.mode === "patient" && !_ && !A._absOk && bt[f.dISO] && !ji()) {
      const expected = selectionRevision;
      Gn(f.dISO, bt[f.dISO], () => {
        if (expected !== selectionRevision || S.value !== f.dISO || !draft.current()) return;
        A._absOk = true;
        try { A.click(); } finally { A._absOk = false; }
      });
      draft.watchConfirmation(g.getElementById("tzAbsWarn"));
      return;
    }
    A.disabled=!0;try{m.querySelector("#tzNtSaveTop").disabled=!0}catch{}
    if (f.mode === "absence") {
      const attempt = Bc("absence", l || undefined);
      const payload = {
        patientId: i.ACTIVITY_PATIENT_ID || "__vilda_activity__", externalName: "",
        title: f.label, category: "absence", dueTime: null
      };
      m.inert = true;
      TzWriteSeries(i, draft.current, attempt, payload, f.days, {
        initial: d ? Object.values(d) : [], replaceAbsence: !!l,
        onDay(day, present) { if (present) bt[day] = f.label; else delete bt[day]; }
      }).then(() => {
        if (!draft.belongs()) return;
        ie = f.days[0] || null;
        if (!Bt()) { Fa(); G(); }
      }).catch(error => {
        if (!draft.belongs()) return;
        m.inert = false;
        enableSave();
        wt("Nie udało się zapisać nieobecności. " + TzSeriesError(error));
      });
      return;
    }
    var M;if(f.mode==="activity")if(M={patientId:i.ACTIVITY_PATIENT_ID||"__vilda_activity__",externalName:f.place,title:f.topic,category:x,dueDateISO:f.dISO},_&&(M.id=_),!Tt&&it&&/^([01]\d|2[0-3]):[0-5]\d$/.test(it.value||"")){M.dueTime=it.value;var lt=rl();if(isFinite(lt)||(lt=Ut[x]||60),lt<5){A.disabled=!1;try{m.querySelector("#tzNtSaveTop").disabled=!1}catch{}wt("Koniec zaj\u0119cia musi by\u0107 po jego pocz\u0105tku (min. 5 minut).");try{kt.focus()}catch{}return}lt>1440&&(lt=1440),M.durationMin=lt}else M.dueTime=null;else{M=f.extName?{patientId:i.EXTERNAL_PATIENT_ID||"__vilda_external__",externalName:f.extName,title:f.title,category:h,dueDateISO:f.dISO}:{patientId:u,title:f.title,category:h,dueDateISO:f.dISO},o&&(M.id=_);var ut=un();if(M.body=ut.body,M.medication=ut.medication,M.labResult=ut.labResult,M.recheckDays=f.mode==="activity"?null:appointmentRecheckDays(),$a(h)&&it&&/^([01]\d|2[0-3]):[0-5]\d$/.test(it.value||"")){M.dueTime=it.value;var Se=J>=5&&J<=240?J:30;M.durationMin=Se,Sn(Se)}else o&&(M.dueTime=null)}
    if (ji()) {
      const step = Ai(), horizon = Pi;
      const preview = (state, startISO, initial) => {
        const payload = { ...M };
        delete payload.id;
        if (initial && o.patientId === i.EXTERNAL_PATIENT_ID) payload.externalName = o.externalName;
        const finish = day => {
          ie = day || M.dueDateISO || null;
          if (!Bt()) { Fa(); G(); }
        };
        Qn(draft, {
          state, payload, step, horizon, startISO, initial,
          time: M.dueTime || null, durationMin: M.durationMin || null,
          medName: M.medication?.name || M.title || "",
          onCancel: initial ? finish : enableSave, onSaved: finish
        });
      };
      if (!tzPrzedluzanie()) {
        preview(Bc("rx"), M.dueDateISO);
        return;
      }
      // "Zapisz i przedłuż" saves the individual correction before the
      // preview. A mixed series must be rejected before even that first write.
      m.inert = true;
      TzReadSeries(i, o, draft.current).then(async rows => {
        if (!TzSameSeriesVersion(rows.find(row => row.id === o.id), o)) throw new Error(TzSeriesChanged);
        if (!draft.current()) throw new Error(TzSeriesChanged);
        const saved = await TzUpdateNote(i, o, { ...M, seriesId: o.seriesId, requireSeriesOwner: true });
        const initial = await TzReadSeries(i, o, draft.current);
        if (initial.find(row => row.id === o.id)?.updatedAtISO !== saved.updatedAtISO) throw new Error(TzSeriesChanged);
        const dates = initial.map(pt).filter(Boolean).sort();
        const start = H(dates[dates.length - 1]);
        if (!start) throw new Error("Brak daty ostatniego terminu serii.");
        start.setDate(start.getDate() + step);
        // The review buttons share the overlay with the original editor.
        // Leave them interactive while the separate series preview is open.
        m.inert = false;
        preview(Bc("rx-ext", o.seriesId), R(start), initial);
      }).catch(error => {
        if (!draft.belongs()) return;
        m.inert = false;
        enableSave();
        wt(TzSeriesError(error));
      });
      return;
    }

    let pending;
    if (f.mode === "activity" && qt !== "none" && !_) {
      const schedule = mn();
      if (!schedule?.dates.length) {
        enableSave();
        wt("Seria nie zawiera żadnych wystąpień. Sprawdź dni i koniec serii.");
        return;
      }
      m.inert = true;
      pending = TzWriteSeries(i, draft.current, Bc("activity"), M, schedule.dates, {
        parameters: [qt, fn(), al(), Te.checked, ne.checked]
      });
    } else pending = f.mode === "patient" ? TzSaveAppointment(i, m, o, M) : i.savePatientNote(M);
    pending.then(() => {
      if (!draft.belongs()) return;
      ie = f.dISO || null;
      if (!Bt()) { Fa(); G(); }
    }).catch(error => {
      if (!draft.belongs()) return;
      m.inert = false;
      enableSave();
      wt("Nie udało się zapisać terminu. " + TzSeriesError(error));
    });
  }
});
m.querySelector("#tzNtFull").addEventListener("click",function(){if (s !== "patient" || !draft.current() || A.disabled || draft.waiting() || !recipientCurrent()) return;
if (Bb?.plan) { wt(TzRetryChanged); return; }
var f=w.VildaAuthUI,k=i.EXTERNAL_PATIENT_ID||"__vilda_external__";if(!u||u===k){wt("Pe\u0142ny edytor dzia\u0142a dla pacjent\xF3w z bazy \u2014 osob\u0119 spoza bazy zapisz przyciskiem \u201EZapisz termin\u201D.");return}if(!f||typeof f.showPatientNoteEditor!="function"){wt("Pe\u0142ny edytor niedost\u0119pny \u2014 od\u015Bwie\u017C stron\u0119.");return}var F=o?Object.assign({},o):{},O=Object.assign(F,{title:(E.value||"").trim(),category:h,dueDateISO:S.value||null},un());/* P-NOTATKI-3 (G33): "Pelny edytor" gubil godzine i dlugosc wizyty - ladunek niosl tylko tytul,
   kategorie, date i tresc, wiec wpisane w szybkim modalu 10:30 / 45 min znikalo bez slowa.
   Regula jest ta sama, co w "Zapisz termin" (kategoria z $a, format HH:MM, zakres 5-240 z zapasem 30),
   z dwoma swiadomymi roznicami: (a) wymagamy takze daty, zeby nie wyslac do arkusza pary godzina-bez-daty,
   ktora walidacja G24 z raty 2 i tak by zatrzymala; (b) galaz else zeruje OBA pola, takze te przeniesione
   przez Object.assign z edytowanego wpisu - inaczej wyczyszczona godzina wracalaby ze starego rekordu.
   Preferencji dlugosci (Sn) tu NIE zapisujemy: ta sciezka jeszcze niczego nie zapisala. */if(O.dueDateISO&&$a(h)&&it&&/^([01]\d|2[0-3]):[0-5]\d$/.test(it.value||"")){O.dueTime=it.value,O.durationMin=J>=5&&J<=240?J:30}else O.dueTime=null,O.durationMin=null;
O.recheckDays = appointmentRecheckDays();
const expected = selectionRevision;
TzOpenFullEditor(f, m, draft, o, O, u, N?.find(person => person.patientId === u), Bt, wt,
  () => expected === selectionRevision && recipientCurrent());
}),m.querySelector("#tzNtCancel").addEventListener("click",Bt),m.querySelector("#tzNtCancelTop").addEventListener("click",Bt),m.querySelector("#tzNtSaveTop").addEventListener("click",function(){A.click()}),m.addEventListener("click",function(f){f.target===m&&Bt()}),g.addEventListener("keydown", escapeAppointment);
function escapeAppointment(event) {
  if (event.key !== "Escape" || !m.isConnected || m.inert || Bb?.saving) return;
  if (Pa()) Ht();
  else Bt();
}
const releaseDialog = m.__tzReleaseDraft;
m.__tzReleaseDraft = () => {
  g.removeEventListener("keydown", escapeAppointment);
  patientDrafts.clear();
  modeValues.clear();
  releaseDialog();
};
g.body.appendChild(m),Rn(m),Qr({modal:1})}function Ue(note, owner) { return TzDeleteConfirmed(TzDeleteTarget(note, owner)); }
var Ve=0,Le=0,Lt=null;function _t(){Lt&&(Lt.el&&Lt.el.parentNode&&Lt.el.remove(),Lt=null)}function ir(t,e){var a=(t||[]).slice().sort(function(r,n){var o=(pt(r)||"")+(r.dueTime||""),s=(pt(n)||"")+(n.dueTime||"");return o<s?-1:o>s?1:0});if(!a.length)return'<div style="padding:8px;color:#888;font-size:12px;">Brak wyst\u0105pie\u0144 serii.</div>';var i="";return a.forEach(function(r){var n=r.id===e,o=ft(r)?Zt(r)?'<span class="tz-sl__ic tz-sl__ic--x">\u2715</span>':'<span class="tz-sl__ic tz-sl__ic--v">\u2713</span>':'<span class="tz-sl__ic tz-sl__ic--p"></span>',s=pt(r),l=r.dueTime?b(r.dueTime):"ca\u0142y dzie\u0144",d=ft(r)&&Zt(r)?' <span class="x">\xB7 nie zg\u0142osi\u0142 si\u0119</span>':n?" \xB7 ta wizyta":"";i+='<div class="tz-sl__row'+(n?" is-cur":"")+'">'+o+'<span class="tz-sl__d">'+b(Ea(s)+" "+Ct(s))+'</span><span class="tz-sl__t">'+l+d+"</span></div>"}),i}function Wn(t, owner){if(!(!t||!t.seriesId)){var e=tt();if(!(!e||typeof e.listPatientNotesBySeries!="function")&&!g.getElementById("tzSeriesDlg")){var a=g.createElement("div");a.id="tzSeriesDlg",a.style.cssText="position:fixed;inset:0;z-index:1000004;background:rgba(15,43,51,.34);display:flex;align-items:center;justify-content:center;padding:16px;";var i=g.createElement("div");i.style.cssText="background:#fff;border-radius:14px;max-width:380px;width:100%;box-shadow:0 18px 50px rgba(0,40,48,.28);overflow:hidden;display:flex;flex-direction:column;max-height:88vh;font-family:inherit;",i.innerHTML='<div style="padding:14px 16px;color:#888;font-size:12px;">\u0141adowanie serii\u2026</div>',a.appendChild(i),a.addEventListener("click",function(r){r.target===a&&a.remove()}),g.body.appendChild(a),TzReadSeries(e, t, () => a.isConnected && TzOwnerCurrent(owner)).then(function(r){var n=(r||[]).length,o=t.medication&&t.medication.name||t.title||"",s='<div style="padding:12px 16px;border-bottom:0.5px solid #eef2f3;display:flex;justify-content:space-between;align-items:center;gap:10px;"><span style="font-size:0.95rem;font-weight:600;color:#0f2b33;">Ca\u0142a seria'+(o?" \xB7 "+b(o):"")+" \xB7 "+n+" "+ci(n)+'</span><span id="tzSeriesX" style="font-size:18px;color:#9aa8aa;cursor:pointer;line-height:1;">\xD7</span></div>',l='<div style="overflow:auto;padding:6px 10px;display:flex;flex-direction:column;gap:3px;">'+ir(r,t.id)+"</div>",d='<div style="padding:9px 12px;border-top:0.5px solid #eef2f3;font-size:11px;color:#5b6672;display:flex;gap:12px;flex-wrap:wrap;"><span><span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:#34C759;vertical-align:-1px;"></span> wykonane</span><span><span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:#FF3B30;vertical-align:-1px;"></span> nie zg\u0142osi\u0142 si\u0119</span><span><span style="display:inline-block;width:10px;height:10px;border-radius:50%;border:1.5px solid #c2ccd0;vertical-align:-1px;"></span> zaplanowane</span></div>';var Fp=Fm((r||[]).map(pt).filter(Boolean).sort()),Fq=Fp&&Fp.warn?'<div style="margin:0 10px 6px;padding:8px 10px;border:0.5px solid #FFC56E;background:#FFF8EC;border-radius:9px;font-size:11.5px;color:#A35F00;">\u26A0 Odst\u0119py w tej serii s\u0105 nier\u00F3wne (od '+Fp.min+' do '+Fp.max+' dni). Serie zapisane przed popraw\u0105 silnika dat (2026-09) mog\u0142y pomin\u0105\u0107 miesi\u0105c \u2014 sprawd\u017A terminy i w razie potrzeby popraw wpisy.</div>':"";i.innerHTML=s+Fq+l+d;var u=i.querySelector("#tzSeriesX");u&&u.addEventListener("click",function(){a.remove()})}).catch(function(error){
  if (!a.isConnected || !TzOwnerCurrent(owner)) { a.remove(); return; }
  i.firstElementChild.textContent = TzSeriesError(error);
  const close = g.createElement("button");
  close.type = "button";
  close.id = "tzSeriesX";
  close.textContent = "Zamknij";
  close.addEventListener("click", () => a.remove());
  i.appendChild(close);
})}}}function Yn(t,e){var a=(t||[]).map(pt).filter(function(n){return n&&n>e}).sort();if(!a.length)return null;var i=a[0],r=Math.round((H(i)-H(e))/864e5);return Ea(i)+" "+Ct(i)+(r>0?" (za "+r+" dni)":"")}function xa(t,e){var deleteOwner=TzRowOwners.get(e)||TzOwner();if(ht(),e&&e.category==="reservation"){Sr(e.procedureType||e.patientName||"");return}if(Lt&&Lt.noteId===e.id){_t();return}_t();var a=ft(e),i=pt(e),r=H(i),n=ba[(r.getDay()+6)%7].toLowerCase()+" "+Ct(i);if(e.dueTime){if(n+=" \xB7 "+e.dueTime,e.durationMin)n+="\u2013"+Dc(e.dueTime,e.durationMin);}else n+=" \xB7 ca\u0142y dzie\u0144";var s=n+" \xB7 "+(zt[e.category]||"")+(e.isExternal?" \xB7 spoza bazy":"")+(e.seriesId?" \xB7 \u{1F501} seria":"")+(a?" \xB7 "+ze(e):""),l=g.createElement("div");l.className="tz-pop "+(Dt[e.category]||""),l.innerHTML='<div class="tz-pop__head"><div class="tz-pop__nm">'+b(vt(e))+'</div><div class="tz-pop__sub">'+b(s)+"</div>"+(e.title?'<div class="tz-pop__ttl">'+b(e.title)+"</div>":"")+(e.seriesId?'<div class="tz-pop__sub" id="tzPopNext" style="margin-top:4px;"><span style="color:#5b6672;">Nast\u0119pna:</span> <span data-next>\u2026</span></div>':"")+"</div>"+(e.body?'<div class="tz-pop__body">\u{1F4DD} '+b(e.body)+"</div>":"")+(e.seriesId?'<div style="padding:6px 10px 0;"><button type="button" data-pop="series" class="tz-pop__series-btn">\u{1F4CB} Poka\u017C ca\u0142\u0105 seri\u0119</button></div>':"")+'<div class="tz-pop__grid">'+(fe(e)?"":(a?'<button type="button" data-pop="undone">\u21BA Cofnij</button>':'<button type="button" class="tz-pop__done" data-pop="done">\u2713 Wykonane</button>')+(ga(e)?'<button type="button" class="tz-noshow-btn" data-pop="noshow">\u{1F6AB} Nie zg\u0142osi\u0142 si\u0119</button>':"")+'<button type="button" data-pop="postpone">\u21BB Prze\u0142\xF3\u017C</button>')+'<button type="button" data-pop="edit">\u270E Edytuj</button><button type="button" class="tz-pop__del" data-pop="del">\u{1F5D1} Usu\u0144</button></div>'+(e.seriesId?'<div class="tz-pop__series"><button type="button" data-pop="stopseries">\u23F9 Zatrzymaj seri\u0119 od tego dnia</button><button type="button" data-pop="delseries">Usu\u0144 ca\u0142\u0105 seri\u0119</button></div>':""),TzLh3Popover(l.querySelector(".tz-pop__head"),e.labResult),TzHrSavedReference(l.querySelector(".tz-pop__head"),e.labResult),g.body.appendChild(l);var d=t.getBoundingClientRect(),u=l.offsetWidth||250,p=l.offsetHeight||180,h=Math.min(Math.max(8,d.left+w.scrollX),w.scrollX+w.innerWidth-u-8),x=Ye(d,p);if(l.style.left=Math.round(h)+"px",l.style.top=x+"px",Lt={el:l,blockEl:t,noteId:e.id},e.seriesId){var y=tt();y&&typeof y.listPatientNotesBySeries=="function"&&TzReadSeries(y, e, () => l.isConnected && TzOwnerCurrent(deleteOwner)).then(function(v){try{var _=Yn(v,pt(e)),N=l.querySelector("#tzPopNext [data-next]");N&&(N.textContent=_||"brak kolejnych");var m=l.querySelector(".tz-pop__series-btn");m&&v&&(m.textContent="\u{1F4CB} Poka\u017C ca\u0142\u0105 seri\u0119 ("+v.length+")")}catch{}}).catch(function(error) {
  const hint = l.querySelector("#tzPopNext [data-next]");
  if (hint && TzOwnerCurrent(deleteOwner)) hint.textContent = TzSeriesError(error);
})}var z=!1;l.addEventListener("click",function(v){var _=v.target&&v.target.closest?v.target.closest("button[data-pop]"):null;if(_){var N=_.getAttribute("data-pop");if(N==="series")_t(),Wn(e, deleteOwner);else if(N==="done")_t(),ai(e);else if(N==="undone")_t(),ri(e);else if(N==="noshow")_t(),ii(e);else if(N==="postpone")oi(_,e);else if(N==="edit")_t(),ya(e);else if(N==="del"){if(!z){z=!0,_.textContent="Na pewno usun\u0105\u0107?",_.classList.add("is-armed");return}_t(),Ue(e,deleteOwner)}else if(N==="stopseries"){if(!_.classList.contains("is-armed")){_.textContent="Na pewno? To i przysz\u0142e znikn\u0105",_.classList.add("is-armed");return}_t(),Sa(e,pt(e),deleteOwner)}else if(N==="delseries"){if(!_.classList.contains("is-armed")){_.textContent="Na pewno usun\u0105\u0107 ca\u0142\u0105 seri\u0119?",_.classList.add("is-armed");return}_t(),Sa(e,null,deleteOwner)}}})}function rr(t,e){ht(),_t();var a=(t.getAttribute("data-more-ids")||"").split(",").filter(Boolean),i=a.map(function(v){return e[v]}).filter(Boolean);if(i.length){var r=g.createElement("div");r.className="tz-pop tz-daymore-pop";var n=i.map(function(v){var _=Ne(v)||v.dueTime||"",N="";return ft(v)&&!fe(v)&&(N=Zt(v)?'<span class="tz-chip__mk tz-chip__mk--x">\u2715</span>':'<span class="tz-chip__mk tz-chip__mk--v">\u2713</span>'),'<button type="button" class="tz-daymore-pop__it '+(Dt[v.category]||"")+'" data-mid="'+b(v.id)+'">'+N+(_?'<span class="tz-daymore-pop__t">'+b(_)+"</span>":"")+'<span class="tz-daymore-pop__n">'+b(vt(v))+(v.title?" \xB7 "+b(v.title):"")+"</span></button>"}).join(""),o=i[0]&&pt(i[0])||null,s=o&&c.notesByDay[o]?c.notesByDay[o].length:i.length,l="Wszystkie wydarzenia \xB7 "+s,d="";if(o){var u=H(o);d='<div class="tz-daymore-pop__date">'+b(ue[(u.getDay()+6)%7]+", "+u.getDate()+" "+It[u.getMonth()])+"</div>"}r.innerHTML='<div class="tz-pop__head">'+d+'<div class="tz-pop__nm">'+l+'</div></div><div class="tz-daymore-pop__list">'+n+"</div>",g.body.appendChild(r);var p=t.getBoundingClientRect(),h=r.offsetWidth||240,x=r.offsetHeight||180,y=Math.min(Math.max(8,p.left+w.scrollX),w.scrollX+w.innerWidth-h-8),z=Ye(p,x);r.style.left=Math.round(y)+"px",r.style.top=z+"px",Lt={el:r,blockEl:t,noteId:null},r.addEventListener("click",function(v){var _=v.target&&v.target.closest?v.target.closest("button[data-mid]"):null;if(_){var N=e[_.getAttribute("data-mid")];N&&xa(t,N)}})}}function Hn(){g.addEventListener("click",function(t){Fe&&(Fe=!1,t.stopPropagation(),t.preventDefault())},!0),g.addEventListener("click",function(t){if(Lt){var e=t.target;if(!Lt.el.contains(e)){var a=e&&e.closest?e.closest(".tz-postpone-menu"):null;if(!a){var i=e&&e.closest?e.closest(".tz-wb[data-note-id],.tz-hcard[data-note-id],.tz-row[data-note-id],.tz-daymore"):null,r=i&&Lt.blockEl&&i===Lt.blockEl;_t(),!(i&&!r)&&(t.stopPropagation(),t.preventDefault())}}}},!0)}var q=null,Fe=!1;function wa(t){(q&&q.active||T&&T.active)&&t.cancelable&&t.preventDefault()}function _a(t){t.key==="Escape"&&(Ie(),Pe())}function nr(){Ie()}function Ie(){if(q){q.lp&&clearTimeout(q.lp),q.ghost&&q.ghost.parentNode&&q.ghost.remove(),q.ind&&q.ind.parentNode&&q.ind.remove(),q.blk&&q.blk.classList.remove("is-drag-src"),q.allCell&&q.allCell.classList.remove("is-drop"),g.removeEventListener("pointermove",sr),g.removeEventListener("pointerup",dr),g.removeEventListener("pointercancel",nr),g.removeEventListener("keydown",_a),g.removeEventListener("touchmove",wa);try{g.body.classList.remove("tz-noselect")}catch{}q=null}}function or(){if(!(!q||q.active)){q.active=!0,_t(),ht();try{g.body.classList.add("tz-noselect")}catch{}try{var t=w.getSelection&&w.getSelection();t&&t.removeAllRanges&&t.removeAllRanges()}catch{}var e=q.blk,a=e.getBoundingClientRect(),i=e.cloneNode(!0);i.className=e.className+" tz-wb--ghost",i.style.cssText="position:fixed;left:0;top:0;width:"+Math.round(a.width)+"px;height:"+Math.round(a.height)+"px;margin:0;z-index:1000002;pointer-events:none;overflow:visible;opacity:0.92;box-shadow:0 12px 30px rgba(0,40,48,0.28);",g.body.appendChild(i),q.ghost=i,e.classList.add("is-drag-src");var r=e.closest(".tz-wx");q.body=r?r.querySelector(".tz-wx__bodyrel"):null,q.allRow=r?r.querySelector(".tz-wx__all"):null,q.days=r?String(r.getAttribute("data-days")||"").split(","):[],q.startMin=q.body&&parseInt(q.body.getAttribute("data-start-min"),10)||0;var n=Number(q.note.durationMin);q.durMin=n>0?n:30;var o=g.createElement("div");o.className="tz-wx__dropind",o.innerHTML="<span></span>",q.body&&q.body.appendChild(o),q.ind=o,g.addEventListener("touchmove",wa,{passive:!1});try{q.type==="touch"&&w.navigator&&w.navigator.vibrate&&w.navigator.vibrate(10)}catch{}lr(q.cx,q.cy)}}function lr(t,e){var a=q;if(!(!a||!a.active)&&(a.ghost.style.transform="translate("+Math.round(t-a.ghost.offsetWidth/2)+"px,"+Math.round(e-14)+"px)",a.target=null,a.allCell&&(a.allCell.classList.remove("is-drop"),a.allCell=null),a.ind.style.display="none",!!a.body)){var i=a.body.getBoundingClientRect(),r=(i.width-56)/7,n=a.allRow?a.allRow.getBoundingClientRect():null;if(n&&e>=n.top&&e<=n.bottom&&t>=i.left+56&&t<=i.right){var o=Math.min(6,Math.max(0,Math.floor((t-i.left-56)/r))),s=a.allRow.querySelectorAll(".tz-wx__cell--all");s[o]&&(a.allCell=s[o],a.allCell.classList.add("is-drop")),a.target={iso:a.days[o],time:null};return}if(!(t<i.left+56||t>i.right||e<i.top||e>i.bottom)){var l=Math.min(6,Math.max(0,Math.floor((t-i.left-56)/r))),u=Math.min(a.startMin+i.height/gt(),1440),p=Dd(e-i.top,gt(),a.startMin,u,a.durMin);var h=Ft(p);a.target={iso:a.days[l],time:h},a.ind.style.display="block",a.ind.style.top=(p-a.startMin)*gt()+1+"px",a.ind.style.height=Math.max(a.durMin*gt()-2,14)+"px",a.ind.style.left="calc(56px + (100% - 56px)*"+(l/7).toFixed(5)+" + 2px)",a.ind.style.width="calc((100% - 56px)*"+(1/7).toFixed(5)+" - 5px)",a.ind.firstChild.textContent=h}}}function sr(t){if(!(!q||t.pointerId!==q.pid)){if(q.cx=t.clientX,q.cy=t.clientY,!q.active){var e=t.clientX-q.sx,a=t.clientY-q.sy;if(e*e+a*a>36){if(q.type==="touch"){Ie();return}or()}return}t.cancelable&&t.preventDefault();var i=!!(t.ctrlKey||t.metaKey);i!==!!q.copy&&(q.copy=i,An()),lr(t.clientX,t.clientY)}}function dr(t){if(!(!q||t.pointerId!==q.pid)){if(!q.active){Ie();return}Fe=!0,setTimeout(function(){Fe=!1},350);var e=q.target,a=q.note,i=!!(q.copy||t&&(t.ctrlKey||t.metaKey));if(Ie(),!(!e||!e.iso||e.time!=null&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(e.time))){var r=tt();if(r){var n=pt(a)===e.iso,o=(a.dueTime||null)===e.time;if(!(n&&o)){if(i){r.savePatientNote(Pn(a,e.iso,e.time)).then(G).catch(function(l){try{w.alert("Nie uda\u0142o si\u0119 sklonowa\u0107 wydarzenia: "+(l&&l.message||""))}catch{}});return}var s=Ab(a);s.dueDateISO=e.iso,s.dueTime=e.time,r.savePatientNote(s).then(G).catch(function(l){try{w.alert("Nie uda\u0142o si\u0119 przenie\u015B\u0107 terminu: "+(l&&l.message||""))}catch{}})}}}}}function Un(t,e){var a=t.querySelector(".tz-wx");!a||a.__tzDragBound||(a.__tzDragBound=!0,a.addEventListener("pointerdown",function(i){if(!q&&!(i.button!==void 0&&i.button!==0)){var r=i.target&&i.target.closest?i.target.closest(".tz-wb[data-note-id]"):null;if(r&&r.classList&&r.classList.contains("tz-wb--tail")&&(r=null),r){var n=e[r.getAttribute("data-note-id")];n&&(q={note:n,blk:r,pid:i.pointerId,type:i.pointerType||"mouse",sx:i.clientX,sy:i.clientY,cx:i.clientX,cy:i.clientY,active:!1,lp:null,target:null},q.type==="touch"&&(q.lp=setTimeout(or,300)),g.addEventListener("pointermove",sr),g.addEventListener("pointerup",dr),g.addEventListener("pointercancel",nr),g.addEventListener("keydown",_a))}}}))}var T=null;function Pe(){if(T){T.lp&&clearTimeout(T.lp),T.raf&&w.cancelAnimationFrame(T.raf),T.ghost&&T.ghost.parentNode&&T.ghost.remove(),T.bub&&T.bub.parentNode&&T.bub.remove(),T.zone&&T.zone.parentNode&&T.zone.remove(),T.card&&T.card.classList.remove("is-drag-src"),T.row&&T.row.classList.remove("is-drop-row"),g.removeEventListener("pointermove",fr),g.removeEventListener("pointerup",mr),g.removeEventListener("pointercancel",cr),g.removeEventListener("keydown",_a),g.removeEventListener("touchmove",wa);try{g.body.classList.remove("tz-noselect")}catch{}T=null}}function cr(){Pe()}function pr(){if(!(!T||T.active)){T.active=!0,ht();try{g.body.classList.add("tz-noselect")}catch{}try{var t=w.getSelection&&w.getSelection();t&&t.removeAllRanges&&t.removeAllRanges()}catch{}var e=T.card,a=e.getBoundingClientRect(),i=e.cloneNode(!0);i.className=e.className+" tz-hcard--ghost",i.style.cssText="position:fixed;left:0;top:0;width:"+Math.round(a.width)+"px;margin:0;z-index:1000002;pointer-events:none;opacity:0.92;box-shadow:0 12px 30px rgba(0,40,48,0.28);",g.body.appendChild(i),T.ghost=i,e.classList.add("is-drag-src");var r=g.createElement("div");r.className="tz-dropall",r.textContent="Upu\u015B\u0107 tutaj \u2014 ca\u0142y dzie\u0144 (bez godziny)",T.hours&&T.hours.parentNode&&T.hours.parentNode.insertBefore(r,T.hours),T.zone=r;var n=g.createElement("div");n.className="tz-hbubble",g.body.appendChild(n),T.bub=n,g.addEventListener("touchmove",wa,{passive:!1});try{T.type==="touch"&&w.navigator&&w.navigator.vibrate&&w.navigator.vibrate(10)}catch{}ni(T.cx,T.cy),T.raf=w.requestAnimationFrame(ur)}}function ur(){if(!(!T||!T.active)){var t=w.innerHeight||g.documentElement.clientHeight||0,e=T.cy,a=0;e<90?a=-Math.ceil((90-e)*.35):e>t-90&&(a=Math.ceil((e-(t-90))*.35)),a&&w.scrollBy(0,a),ni(T.cx,T.cy),T.raf=w.requestAnimationFrame(ur)}}function ni(t,e){var a=T;if(!(!a||!a.active)){a.ghost.style.transform="translate("+Math.round(t-a.ghost.offsetWidth/2)+"px,"+Math.round(e-18)+"px)",a.target=null,a.row&&(a.row.classList.remove("is-drop-row"),a.row=null),a.zone.classList.remove("is-drop"),a.bub.style.display="none";var i=a.zone.getBoundingClientRect();if(e>=i.top&&e<=i.bottom&&t>=i.left&&t<=i.right){a.zone.classList.add("is-drop"),a.target={time:null};return}var r=a.hours?a.hours.querySelectorAll(".tz-hslot"):[],n=[],o,s,l,d;for(o=0;o<r.length;o+=1)l=r[o].querySelector(".tz-hh"),d=l?yt(l.textContent):NaN,!isNaN(d)&&(s=r[o].getBoundingClientRect(),n.push({el:r[o],base:d,top:s.top,bottom:s.bottom}));if(n.length&&!(e<n[0].top-8||e>n[n.length-1].bottom+8)){var u=null,p=1/0,h;for(o=0;o<n.length;o+=1){if(e>=n[o].top&&e<=n[o].bottom){u=n[o];break}h=e<n[o].top?n[o].top-e:e-n[o].bottom,h<p&&(p=h,u=n[o])}var x=(e-u.top)/Math.max(u.bottom-u.top,1);x<0&&(x=0),x>1&&(x=1);var y=Math.round((u.base+x*30)/15)*15,z=n[n.length-1].base;y>z+15&&(y=z+15),y>1425&&(y=1425),y<n[0].base&&(y=n[0].base);var v=u;for(o=0;o<n.length;o+=1)if(y>=n[o].base&&y<n[o].base+30){v=n[o];break}a.row=v.el,a.row.classList.add("is-drop-row"),a.target={time:Ft(y)},a.bub.textContent=Ft(y),a.bub.style.display="block",a.bub.style.left=Math.max(60,Math.round(t-a.ghost.offsetWidth/2-8))+"px",a.bub.style.top=Math.round(e)+"px"}}}function fr(t){if(!(!T||t.pointerId!==T.pid)){if(T.cx=t.clientX,T.cy=t.clientY,!T.active){var e=t.clientX-T.sx,a=t.clientY-T.sy,i=e*e+a*a;T.type==="touch"?i>100&&Pe():i>36&&pr();return}t.cancelable&&t.preventDefault(),ni(t.clientX,t.clientY)}}function mr(t){if(!(!T||t.pointerId!==T.pid)){if(!T.active){Pe();return}Fe=!0,setTimeout(function(){Fe=!1},350);var e=T.target,a=T.note;if(Pe(),!!e&&(a.dueTime||null)!==e.time){var i=tt();if(i){var r=Ab(a);r.dueTime=e.time,i.savePatientNote(r).then(G).catch(function(n){try{w.alert("Nie uda\u0142o si\u0119 przenie\u015B\u0107 terminu: "+(n&&n.message||""))}catch{}})}}}}function Vn(t,e){var a=t.querySelector(".tz-hours");if(a){var i=a.closest(".tz-day-panel")||a;i.__tzDragBound||(i.__tzDragBound=!0,i.addEventListener("pointerdown",function(r){if(!(T||q)&&!(r.button!==void 0&&r.button!==0)){var n=r.target&&r.target.closest?r.target.closest(".tz-hcard[data-note-id],.tz-row--dnd[data-note-id]"):null;if(n&&!(r.target.closest(".tz-actions")||r.target.closest("button"))){var o=e[n.getAttribute("data-note-id")];o&&(T={note:o,card:n,hours:a,pid:r.pointerId,type:r.pointerType||"mouse",sx:r.clientX,sy:r.clientY,cx:r.clientX,cy:r.clientY,active:!1,lp:null,target:null,row:null},T.type==="touch"&&(T.lp=setTimeout(pr,300)),g.addEventListener("pointermove",fr),g.addEventListener("pointerup",mr),g.addEventListener("pointercancel",cr),g.addEventListener("keydown",_a))}}}))}}function ht(){for(var t=g.querySelectorAll(".tz-postpone-menu"),e=0;e<t.length;e+=1)t[e].remove()}function oi(t,e){ht();var a=g.createElement("div");a.className="tz-postpone-menu",[["+1 tydzie\u0144",7],["+1 miesi\u0105c","m1"],["+3 miesi\u0105ce","m3"],["+6 miesi\u0119cy","m6"]].forEach(function(r){var n=g.createElement("button");n.type="button",n.textContent=r[0],n.addEventListener("click",function(){ht(),Mn(e,r[1])}),a.appendChild(n)});var i=t.getBoundingClientRect();a.style.left=Math.max(8,i.left+w.scrollX-40)+"px",g.body.appendChild(a),a.style.top=Ye(i,a.offsetHeight||200)+"px",setTimeout(function(){g.addEventListener("click",function r(n){a.contains(n.target)||(ht(),g.removeEventListener("click",r,!0))},!0)},0)}function te(){return g.getElementById("terminarzRoot")}function ee(t,e){e=e||{};var a=ft(t),i=zt[t.category]||t.category||"",r;return e.compact?r='<span class="tz-time-pill'+(t.dueTime?"":" is-all")+(a?" is-done-pill":"")+'">'+(t.dueTime?b(t.dueTime):"ca\u0142y<br>dzie\u0144")+'</span><div class="tz-row__main"><div class="tz-row__line">'+(e.hidePatient?"":'<span class="tz-row__patient">'+b(vt(t))+"</span>")+(t.title||t.body?'<span class="tz-row__title-in'+(a?" is-done-tt":"")+'">'+(e.hidePatient?"":"\u2014 ")+b(t.title||t.body)+"</span>":"")+"</div>"+(e.metaLine?'<div class="tz-row__meta"><span class="tz-mini">'+b(i)+(t.durationMin?" \xB7 "+Ne(t):"")+"</span>"+(t.isExternal?'<span class="tz-mini">spoza bazy</span>':"")+(e.withDate?'<span class="tz-mini">'+b(Ct(pt(t)))+"</span>":"")+(a?'<span class="tz-mini">'+b(ze(t))+"</span>":"")+"</div>":"")+"</div>":r='<div class="tz-row__time'+(t.dueTime?"":" is-all")+'">'+(t.dueTime?b(t.dueTime):"ca\u0142y<br>dzie\u0144")+'</div><div class="tz-row__main">'+(e.hidePatient?"":'<div class="tz-row__patient">'+b(vt(t))+(t.isExternal?' <span class="tz-ext-mark">spoza bazy</span>':"")+"</div>")+(t.title||t.body?'<div class="tz-row__title">'+b(t.title||t.body)+"</div>":"")+'<div class="tz-row__meta">'+(e.overdue||e.withDate?'<span class="tz-badge">'+b(i)+"</span>":"")+(t.durationMin&&t.dueTime?"do "+b(Dc(t.dueTime,t.durationMin))+" ":"")+(e.withDate?"termin: "+b(Ct(pt(t))):"")+(a?" \xB7 "+b(ze(t)):"")+"</div></div>",'<div class="tz-swipe-wrap"><div class="tz-swipe-bg" data-swipe-del="'+b(t.id)+'">\u{1F5D1} Usu\u0144</div><div class="tz-row'+he(t)+(e.overdue?" is-overdue":"")+(e.compact?" tz-row--c":"")+(e.dnd?" tz-row--dnd":"")+(e.gotoDay?"":" tz-row--strip")+" "+(Dt[t.category]||"")+'" data-note-id="'+b(t.id)+'">'+r+'<div class="tz-actions">'+(e.compact?(fe(t)?"":a?'<button type="button" data-act="undone" aria-label="Cofnij wykonanie">\u21BA</button>':'<button type="button" class="tz-done-btn" data-act="done" aria-label="Oznacz wykonane">\u2713</button>')+'<button type="button" data-act="more" aria-label="Wi\u0119cej akcji">\u22EE</button>':(fe(t)?"":a?'<button type="button" data-act="undone">\u21BA Cofnij</button>':'<button type="button" class="tz-done-btn" data-act="done">\u2713 Wykonane</button>'+(ga(t)?'<button type="button" class="tz-noshow-btn" data-act="noshow">\u{1F6AB} Nie zg\u0142osi\u0142 si\u0119</button>':"")+'<button type="button" data-act="postpone">\u21BB Prze\u0142\xF3\u017C</button>')+'<button type="button" data-act="edit">\u270E Edytuj</button>'+(e.gotoDay?'<button type="button" data-act="goto">\u2192 dzie\u0144</button>':"")+'<button type="button" class="tz-del-btn" data-act="del" aria-label="Usu\u0144 wpis">\u{1F5D1}</button>')+"</div></div></div>"}function li(t){c.anchorISO=t||Q(),c.searchOpen=!1,ye("day")}var Ze=2;function gt(){return Ze}var br=null;function vr(){try{var t=te();if(!t)return;var e=t.querySelector(".tz-wx"),a=e?e.querySelector(".tz-wx__bodyrel"):null,i=a?a.querySelector(".tz-now"):null;if(!e||!a||!i)return;var r=(e.getAttribute("data-days")||"").split(","),n=r.indexOf(Q()),o=parseInt(a.getAttribute("data-start-min"),10),s=a.querySelectorAll(".tz-wx__row").length,l=o+s*30,d=new Date,u=d.getHours()*60+d.getMinutes()+d.getSeconds()/60;if(n<0||!isFinite(o)||u<o||u>l){i.classList.remove("is-on");return}i.style.top=(u-o)*gt()+1+"px";var p=i.querySelector(".tz-now__dot"),h=i.querySelector(".tz-now__lbl");p&&(p.style.left="calc(56px + (100% - 56px) * "+(n/7).toFixed(5)+" - 5px)"),h&&(h.textContent=Ft(d.getHours()*60+d.getMinutes())),i.classList.add("is-on")}catch{}}function Zn(){if(!br)try{br=w.setInterval(function(){try{vr()}catch{}},3e4)}catch{}}var hr=null;try{w.addEventListener("resize",function(){clearTimeout(hr),hr=setTimeout(function(){try{zr()}catch{}},200)},{passive:!0})}catch{}var si=!1;function zr(){if(At()){Ze!==2&&(Ze=2,gr(60));return}if(!(c.view!=="week"&&c.view!=="day")){var t=te(),e=t&&t.querySelector(".tz-wx__bodyrel"),a=0;if(e)a=e.querySelectorAll(".tz-wx__row").length;else{var i=t?t.querySelectorAll(".tz-hslot--grid"):null;i&&i.length&&(e=i[0].parentElement,a=i.length)}if(!(!e||!a||a<2)){var r=0;try{r=Math.max(0,Math.round(e.getBoundingClientRect().top+(w.scrollY||0)))}catch{r=0}var n=w.innerHeight||0;if(n){var o=Math.max(n-Math.min(r,n*.45)-28,300),s=Math.max(48,Math.min(60,Math.floor(o/a))),l=s/30;Math.abs(l-Ze)*30<2||(Ze=l,gr(s),si||TzFitAfterLayout())}}}}function TzFitAfterLayout() {
  // Event positions use Ze, the newly measured slot height. The range and the
  // notes have already been read. Ignore a late layout pass for an older view.
  var read = TzLastRead;
  si = true;
  w.setTimeout(function () {
    si = false;
    if (TzReadCurrent(read)) xt();
  }, 0);
}
function gr(t){try{var e=te();e&&e.style.setProperty("--tz-slot-h",t+"px")}catch{}}function yt(t){var e=String(t).split(":");return+e[0]*60+ +e[1]}function yr(t){var e=480,a=900;return t.forEach(function(i){var r=Math.floor(yt(i.dueTime)/30)*30,n=Math.ceil((yt(i.dueTime)+(i.durationMin>0?i.durationMin:30))/30)*30;r<e&&(e=r),n>a&&(a=n)}),{startMin:e,endMin:a>1440?1440:a}}function Fd(t){return t>1440?1440:t}function Fg(t){var e=[];return(c.notesByDay[Fh(t,-1)]||[]).forEach(function(a){if(!a.dueTime||me(a))return;var i=yt(a.dueTime)+(a.durationMin>0?Number(a.durationMin):0);i>1440&&e.push({note:a,endMin:i-1440})}),e}function Fh(t,e){var a=H(t);return a?R(new Date(a.getFullYear(),a.getMonth(),a.getDate()+e)):t}function Ft(t){return be(Math.floor(t/60))+":"+be(t%60)}var Ae=120,Cf=2200;function di(){try{if(w.crypto&&typeof w.crypto.randomUUID=="function")return w.crypto.randomUUID()}catch{}return"s"+Date.now().toString(36)+"-"+Math.random().toString(36).slice(2,10)}function xr(t){var e=new Date(t.getFullYear(),t.getMonth(),t.getDate());return e.setDate(e.getDate()-(e.getDay()+6)%7),Math.round(e.getTime()/864e5)}function Kn(t,e,a){var i=[],r=H(t);if(!r||!(e>=1))return i;for(var n=new Date(r.getFullYear(),r.getMonth()+(a||12),r.getDate()),o=new Date(r.getFullYear(),r.getMonth(),r.getDate()),s=0;o<=n&&i.length<Ae&&s<4e3;)s+=1,i.push(R(o)),o.setDate(o.getDate()+e);return i}function Xn(t){return bt[t]||""}function ka(t,e){var a=Vt(t);if(a)return a;var i=Xn(t);if(i)return i;if(e){var r=H(t),n=r.getDay();if(n===0||n===6)return n===0?"niedziela":"sobota"}return""}function ge(t){if(!ka(t,!0))return t;for(var e=H(t),a=1;a<=31;a+=1){var i=new Date(e.getFullYear(),e.getMonth(),e.getDate()-a);if(!ka(R(i),!0))return R(i);var r=new Date(e.getFullYear(),e.getMonth(),e.getDate()+a);if(!ka(R(r),!0))return R(r)}return t}function Gn(t,e,a){if(!g.getElementById("tzAbsWarn")){var i=g.createElement("div");i.id="tzAbsWarn",i.style.cssText="position:fixed;inset:0;z-index:1000006;background:rgba(15,43,51,.34);display:flex;align-items:center;justify-content:center;padding:16px;";var r=g.createElement("div");r.style.cssText="background:#fff;border-radius:14px;max-width:330px;width:100%;box-shadow:0 18px 50px rgba(0,40,48,.28);padding:16px;font-family:inherit;",r.innerHTML='<div style="font-size:1rem;font-weight:600;color:#0f2b33;display:flex;align-items:center;gap:7px;">\u26A0\uFE0F Dzie\u0144 nieobecno\u015Bci</div><div style="font-size:13px;color:#33464e;line-height:1.55;margin-top:7px;">'+b(Ct(t))+" masz zaplanowane: <b>"+b(e)+'</b>. Na pewno um\xF3wi\u0107 tu pacjenta?</div><div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px;"><span id="tzAbsNo" style="font-size:12px;padding:8px 14px;border-radius:8px;border:0.5px solid #d7e9ec;color:#5b6672;cursor:pointer;">Anuluj</span><span id="tzAbsYes" style="font-size:12px;padding:8px 16px;border-radius:8px;background:#0e857f;color:#fff;font-weight:600;cursor:pointer;">Um\xF3w mimo to</span></div>',i.appendChild(r),g.body.appendChild(i),i.addEventListener("click",function(n){n.target===i&&i.remove()}),r.querySelector("#tzAbsNo").addEventListener("click",function(){i.remove()}),r.querySelector("#tzAbsYes").addEventListener("click",function(){i.remove(),a&&a()})}}var Cb="single";function Ke(){return Cb}function $n(t){Cb=t==="full"?"full":"single"}function Fm(t){for(var a=null,i=null,r=1;r<t.length;r+=1){var n=Math.round((H(t[r])-H(t[r-1]))/864e5);n&&((a==null||n<a)&&(a=n),(i==null||n>i)&&(i=n))}return a==null?null:{min:a,max:i,warn:i-a>8}}function Cg(t,e){for(var a=null,i=null,r=1;r<t.length;r+=1){var n=Math.round((H(t[r])-H(t[r-1]))/864e5);n&&((a==null||n<a)&&(a=n),(i==null||n>i)&&(i=n))}return a==null?null:{min:a,max:i,warn:a<e-4||i>e+4}}function ci(t){var e=t%10,a=t%100;return t===1?"podanie":e>=2&&e<=4&&!(a>=12&&a<=14)?"podania":"poda\u0144"}function Ea(t){var e=H(t);return["niedz.","pon.","wt.","\u015Br.","czw.","pt.","sob."][e.getDay()]}
function Qn(draft,t){
  if (!draft.belongs() || g.getElementById("tzRxDlg")) return;
  Cb = "single";
  const e = {}, Bf = t.state;
  function a(){var s=[],l=H(t.startISO);if(!l)return s;for(var d=new Date(l.getFullYear(),l.getMonth()+t.horizon,l.getDate()),u=new Date(l.getFullYear(),l.getMonth(),l.getDate()),p=0;u<=d&&s.length<Ae&&p<4e3;){p+=1;var h=R(u),x=ka(h,!0),y=e[h]||(x?{mode:"shift",target:ge(h),rebase:Ke()}:{mode:"leave"}),z=y.mode==="shift"||y.mode==="manual"?y.target||ge(h):h;if(s.push({sched:h,date:z,reason:x,dec:y}),(y.mode==="shift"||y.mode==="manual")&&y.rebase==="full"){var v=H(z);v.setDate(v.getDate()+t.step),u=v}else u.setDate(u.getDate()+t.step)}return s}var i=g.createElement("div");i.id="tzRxDlg",i.style.cssText="position:fixed;inset:0;z-index:1000003;background:rgba(15,43,51,.34);display:flex;align-items:center;justify-content:center;padding:16px;";var r=g.createElement("div");r.style.cssText="background:#fff;border-radius:16px;max-width:460px;width:100%;box-shadow:0 18px 50px rgba(0,40,48,.28);display:flex;flex-direction:column;max-height:92vh;font-family:inherit;",i.appendChild(r);function n(){var s=a(),l=s.filter(function(z){return!!z.reason}),d=s.length,Ck=Cg(s.map(function(z){return z.date}),t.step),Bg=Object.keys(s.reduce(function(v,z){return v[z.date]=1,v},{})).length,u=d?Ct(s[d-1].date):"\u2014",p='<div style="padding:14px 16px 10px;border-bottom:0.5px solid #eef2f3;"><div style="font-size:1rem;font-weight:600;color:#0f2b33;">Sprawdzenie termin\xF3w</div><div style="font-size:12px;color:#5b6672;margin-top:1px;">Leczenie'+(t.medName?" \xB7 "+b(t.medName):"")+" \xB7 "+d+" "+ci(d)+" co "+t.step+" dni \xB7 "+(l.length?'<b style="color:#A35F00;">'+l.length+" "+(l.length===1?"kolizja":"kolizji")+" z dniami wolnymi</b>":'<b style="color:#1F7A3D;">brak kolizji</b>')+"</div>"+(l.length?'<div id="tzRxAll" style="margin-top:8px;font-size:11.5px;color:#00838d;font-weight:600;cursor:pointer;">\u21C4 Wszystkie kolizje \u2192 najbli\u017Cszy dzie\u0144 roboczy</div>':"")+"</div>",h='<div style="padding:8px 12px;overflow:auto;display:flex;flex-direction:column;gap:8px;">';l.length||(h+='<div style="font-size:12.5px;color:#5b6672;padding:8px 4px;">\u017Badne podanie nie wypada w \u015Bwi\u0119to ani weekend. Mo\u017Cesz zapisa\u0107 seri\u0119.</div>'),l.forEach(function(z){var v=z.dec,_=v.mode==="shift"||v.mode==="manual";function N(m,L,D){return'<span class="tzrx-act'+(L?" on":"")+'" '+D+' style="font-size:11.5px;padding:5px 9px;border-radius:7px;cursor:pointer;border:0.5px solid '+(L?"#0e857f":"#d7e9ec")+";background:"+(L?"#0e857f":"#fff")+";color:"+(L?"#fff":"#5b6672")+';">'+m+"</span>"}h+='<div style="border:0.5px solid #FFC56E;background:#FFF8EC;border-radius:10px;padding:9px 11px;" data-sched="'+z.sched+'"><div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px;"><span style="font-size:13px;font-weight:600;color:#0f2b33;">'+Ea(z.sched)+" "+b(Ct(z.sched))+'</span><span style="font-size:10.5px;color:#A35F00;background:#FAEEDA;padding:1px 7px;border-radius:999px;">'+b(z.reason)+'</span></div><div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px;">'+N("Zostaw",v.mode==="leave",'data-act="leave"')+N("Najbli\u017Cszy roboczy \u2192 "+Ea(ge(z.sched))+" "+Ct(ge(z.sched)),v.mode==="shift",'data-act="shift"')+N("Przenie\u015B\u2026",v.mode==="manual",'data-act="manual"')+"</div>"+(v.mode==="manual"?'<input type="date" class="tzrx-manual" value="'+b(v.target||"")+'" style="margin-top:7px;font-size:12px;">':"")+(_?'<div style="margin-top:9px;border-top:0.5px dashed #e6d3a8;padding-top:8px;display:flex;gap:6px;flex-wrap:wrap;"><span class="tzrx-reb'+(v.rebase==="full"?" on":"")+'" data-reb="full" style="font-size:11px;padding:4px 9px;border-radius:7px;cursor:pointer;border:0.5px solid '+(v.rebase==="full"?"#00838d":"#d7e9ec")+";background:"+(v.rebase==="full"?"#e6f5f6":"#fff")+";color:"+(v.rebase==="full"?"#00606a":"#5b6672")+';">Przelicz kolejne od nowej daty</span><span class="tzrx-reb'+(v.rebase!=="full"?" on":"")+'" data-reb="single" style="font-size:11px;padding:4px 9px;border-radius:7px;cursor:pointer;border:0.5px solid '+(v.rebase!=="full"?"#00838d":"#d7e9ec")+";background:"+(v.rebase!=="full"?"#e6f5f6":"#fff")+";color:"+(v.rebase!=="full"?"#00606a":"#5b6672")+';">Zmie\u0144 tylko ten dzie\u0144</span></div>':"")+"</div>"}),h+="</div>";var x='<div style="padding:11px 16px;border-top:0.5px solid #eef2f3;display:flex;align-items:center;justify-content:space-between;gap:10px;"><span style="font-size:11.5px;color:#5b6672;">Podgl\u0105d: <b>'+d+" "+ci(d)+"</b> \xB7 ostatnie "+b(u)+(Bg<d?' \xB7 <b style="color:#A35F00;">daty si\u0119 powtarzaj\u0105 ('+(d-Bg)+") \u2014 zapisz\u0119 "+Bg+" "+ci(Bg)+"</b>":"")+(Ck&&Ck.warn?' \xB7 <b style="color:#A35F00;">odst\u0119py '+Ck.min+"\u2013"+Ck.max+" dni przy planie co "+t.step+" dni \u2014 sprawd\u017A przesuni\u0119cia</b>":"")+'</span><span style="display:flex;gap:8px;"><span id="tzRxCancel" style="font-size:12px;padding:7px 13px;border-radius:8px;border:0.5px solid #d7e9ec;color:#5b6672;cursor:pointer;">Anuluj</span><span id="tzRxSave" style="font-size:12px;padding:7px 16px;border-radius:8px;background:#0e857f;color:#fff;font-weight:600;cursor:pointer;">Zapisz seri\u0119</span></span></div>';r.innerHTML=p+h+x;var y=r.querySelector("#tzRxAll");y&&y.addEventListener("click",function(){l.forEach(function(z){e[z.sched]={mode:"shift",target:ge(z.sched),rebase:Ke()}}),n()}),r.querySelectorAll("[data-sched]").forEach(function(z){var v=z.getAttribute("data-sched");z.querySelectorAll(".tzrx-act").forEach(function(N){N.addEventListener("click",function(){var m=N.getAttribute("data-act");m==="leave"?e[v]={mode:"leave"}:m==="shift"?e[v]={mode:"shift",target:ge(v),rebase:Ke()}:e[v]={mode:"manual",target:ge(v),rebase:Ke()},n()})});var _=z.querySelector(".tzrx-manual");_&&_.addEventListener("change",function(){var N=e[v]||{mode:"manual",rebase:Ke()};N.mode="manual",N.target=_.value,e[v]=N,n()}),z.querySelectorAll(".tzrx-reb").forEach(function(N){N.addEventListener("click",function(){var m=N.getAttribute("data-reb"),L=e[v]||(ka(v,!0)?{mode:"shift",target:ge(v)}:{mode:"leave"});L.rebase=m,e[v]=L,$n(m),n()})})}),r.querySelector("#tzRxCancel").addEventListener("click",function(){i.remove(),t.onCancel&&t.onCancel()}),r.querySelector("#tzRxSave").addEventListener("click",function(){o(s)})}
  async function o(schedule) {
    const current = () => i.isConnected && draft.current();
    if (Bf.saving || !current()) return;
    const dates = [...new Set(schedule.map(row => row.date))];
    if (!dates.length) return;
    const rule = { stepDays: t.step, horizonMonths: t.horizon, anchorISO: t.startISO };
    if (t.time) rule.time = t.time;
    if (t.durationMin) rule.durationMin = t.durationMin;
    const save = r.querySelector("#tzRxSave");
    Bf.saving = true;
    r.inert = true;
    save.textContent = "Zapisywanie…";
    try {
      await TzWriteSeries(tt(), current, Bf, { ...t.payload, seriesRule: rule }, dates, {
        initial: t.initial, parameters: schedule.map(row => [row.sched, row.date])
      });
      i.remove();
      if (draft.belongs()) t.onSaved?.(dates[0]);
    } catch (error) {
      if (!draft.belongs()) return;
      const message = TzSeriesError(error);
      if (current()) w.alert(message === TzRetryChanged || message === TzSeriesChanged || message === TzSeriesUnverified
        ? message : "Nie udało się potwierdzić zapisu serii. " + message +
          " Potwierdzono " + Bf.saved.size + " z " + dates.length + ". Ponów zapis z tymi samymi ustawieniami.");
    } finally {
      Bf.saving = false;
      r.inert = false;
      save.textContent = "Zapisz serię";
    }
  }
  i.addEventListener("click", event => {
    if (!Bf.saving && event.target === i) { i.remove(); t.onCancel?.(); }
  });
  g.body.appendChild(i),draft.watchConfirmation(i),n()}
function Jn(t,e,a,i,r,n){var o=[],s=0,l=H(t);if(!l)return{dates:o,skippedHol:0,capped:!1};var d,u=Ae,Ch=1/0;if(i&&i.mode==="until"&&i.untilISO?d=H(i.untilISO):i&&i.mode==="count"?(Ch=Math.max(1,parseInt(i.count,10)||12),u=Math.min(Ch,Ae),d=new Date(l.getFullYear()+3,l.getMonth(),l.getDate())):d=new Date(l.getFullYear(),l.getMonth()+6,l.getDate()),!d||d<l)return{dates:o,skippedHol:0,capped:!1};for(var p=l.getDate(),h=new Date(l.getFullYear(),l.getMonth(),l.getDate()),x=0;o.length<u&&h<=d&&x<Cf;){x+=1;var y=!1;if(e==="m1")y=h.getDate()===Math.min(p,new Date(h.getFullYear(),h.getMonth()+1,0).getDate());else{var z=a.indexOf(h.getDay())>=0;e==="w1"?y=z:e==="w2"&&(y=z&&Math.round((xr(h)-xr(l))/7)%2===0)}if(y){var v=R(h),_=!!Vt(v),N=h.getDay()===0||h.getDay()===6;r&&_?s+=1:n&&N||o.push(v)}h.setDate(h.getDate()+1)}return{dates:o,skippedHol:s,capped:Ch<1/0?o.length<Ch:h<=d}}
async function Sa(note, from, owner) {
  const context = TzChartContext();
  const current = () => context !== null && context === TzChartContext() && TzFrameVisible() && TzOwnerCurrent(owner);
  if (!current()) return;
  try {
    const rows = await TzReadSeries(owner.vault, note, current);
    if (!TzSameSeriesVersion(rows.find(row => row.id === note.id), note) ||
        rows.some(row => !Number.isSafeInteger(row.rev) || !row.updatedAtISO || !pt(row))) {
      throw new Error(TzSeriesChanged);
    }
    const selected = rows.filter(row => !from || pt(row) >= from);
    const planned = selected.filter(row => !ft(row));
    const recorded = selected.length - planned.length;
    if (!planned.length) {
      w.alert(recorded ? "Nie ma nic do usunięcia. Odnotowane wpisy pozostają w dokumentacji." :
        "Seria nie ma już wpisów do usunięcia.");
      return;
    }
    if (!from && recorded) {
      const plannedLabel = ae(planned.length, "zaplanowany wpis", "zaplanowane wpisy", "zaplanowanych wpisów");
      const recordedLabel = ae(recorded, "odnotowany wpis zostanie zachowany", "odnotowane wpisy zostaną zachowane",
        "odnotowanych wpisów zostanie zachowanych");
      if (!w.confirm("Usunąć " + planned.length + " " + plannedLabel + " serii? " + recorded + " " + recordedLabel +
          " (wykonane / nie zgłosił się).")) return;
    }
    for (const row of planned) await TzRemoveSeriesNote(owner.vault, row, current);
  } catch (error) {
    if (current()) w.alert(TzSeriesError(error));
  } finally {
    if (current()) G();
  }
}
// P-WYSLANIE-POTWIERDZONE: a list of procedures or its date changed; the session remembers
// to send it. A failed removal can still have cleared the date, so it counts too.
function waitlistStored(write){
  return Promise.resolve(write).finally(function(){ try{ w.VildaSession.noteWaitlistChange(); }catch{} });
}
function to(t,e,a){var deleteOwner=TzRowOwners.get(e)||TzOwner();ht();var i=g.createElement("div");i.className="tz-postpone-menu";var r=[];a&&a.withDone&&!fe(e)&&r.push([ft(e)?Zt(e)?'\u21BA Cofnij \u201Enie zg\u0142osi\u0142 si\u0119"':"\u21BA Cofnij wykonanie":"\u2713 Wykonane",function(){(ft(e)?ri:ai)(e)}]),!ft(e)&&!kn(e)&&((ga(e)&&r.push(["\u{1F6AB} Nie zg\u0142osi\u0142 si\u0119",function(){ii(e)}]),r.push(["\u21BB Prze\u0142\xF3\u017C",function(){oi(t,e)}]))),r.push(["\u270E Edytuj",function(){ya(e)}]),r.push(["\u2192 dzie\u0144",function(){li(pt(e))}]),r.forEach(function(l){var d=g.createElement("button");d.type="button",d.textContent=l[0],d.addEventListener("click",function(){ht(),l[1]()}),i.appendChild(d)});var n=g.createElement("button");n.type="button",n.className="tz-menu-del",n.textContent="\u{1F5D1} Usu\u0144";var o=!1;n.addEventListener("click",function(){if(!o){o=!0,n.textContent="Na pewno usun\u0105\u0107?",n.classList.add("is-armed");return}ht(),Ue(e,deleteOwner)}),i.appendChild(n),e.seriesId&&[["\u23F9 Zatrzymaj seri\u0119 od tego dnia","Na pewno? To i przysz\u0142e znikn\u0105",pt(e)],["Usu\u0144 ca\u0142\u0105 seri\u0119","Na pewno usun\u0105\u0107 ca\u0142\u0105 seri\u0119?",null]].forEach(function(l){var d=g.createElement("button");d.type="button",d.className="tz-menu-del",d.textContent=l[0];var u=!1;d.addEventListener("click",function(){if(!u){u=!0,d.textContent=l[1],d.classList.add("is-armed");return}ht(),Sa(e,l[2],deleteOwner)}),i.appendChild(d)});var s=t.getBoundingClientRect();i.style.left=Math.max(8,s.left+w.scrollX-120)+"px",g.body.appendChild(i),i.style.top=Ye(s,i.offsetHeight||220)+"px",setTimeout(function(){g.addEventListener("click",function l(d){i.contains(d.target)||(ht(),g.removeEventListener("click",l,!0))},!0)},0)}function eo(t,e){const deleteOwner = TzOwner();for(var a=null,i=c.notesByDay[e]||[],r=0;r<i.length;r+=1)if(me(i[r])){a=i[r];break}if(a){ht();var n=g.createElement("div");n.className="tz-postpone-menu";var o=g.createElement("button");o.type="button",o.textContent="\u270E Edytuj nieobecno\u015B\u0107",o.addEventListener("click",function(){ht(),ya(a)}),n.appendChild(o);var s=g.createElement("button");s.type="button",s.className="tz-menu-del",s.textContent="\u{1F5D1} Usu\u0144 nieobecno\u015B\u0107";var l=!1;s.addEventListener("click",function(){if(!l){l=!0,s.textContent="Na pewno usun\u0105\u0107 ca\u0142\u0105 nieobecno\u015B\u0107?",s.classList.add("is-armed");return}ht(),Sa(a,null,deleteOwner)}),n.appendChild(s);var d=t.getBoundingClientRect();n.style.left=Math.max(8,d.left+w.scrollX-40)+"px",g.body.appendChild(n),n.style.top=Ye(d,n.offsetHeight||120)+"px",setTimeout(function(){g.addEventListener("click",function u(p){n.contains(p.target)||(ht(),g.removeEventListener("click",u,!0))},!0)},0)}}var Xe=null;function ao(t){try{var e=t.querySelector(".tz-allday-stick"),a=t.querySelector(".tz-allday-sent");if(Xe&&(Xe.disconnect(),Xe=null),!e||!a||typeof w.IntersectionObserver!="function")return;Xe=new w.IntersectionObserver(function(i){var r=i&&i[0],n=!!r&&!r.isIntersecting;e.classList.toggle("is-stuck",n),e.getAttribute("data-multi")==="1"&&e.classList.toggle("is-collapsed",n&&!TzSelectedAllDay(t))},{threshold:0}),Xe.observe(a),e.__tzAdTapBound||(e.__tzAdTapBound=!0,e.addEventListener("click",function(i){try{if(!e.classList.contains("is-collapsed"))return;var r=i.target;if(r&&r.closest&&r.closest("button, a"))return;a.scrollIntoView({behavior:"smooth",block:"start"})}catch{}}))}catch{}}function _r(t,e){var deleteOwner=TzOwner();try{var a=te();a&&(a.__tzRowLookup=a.__tzRowLookup||{},Object.keys(e).forEach(function(m){a.__tzRowLookup[m]=e[m];if(e[m]&&typeof e[m]==="object")TzRowOwners.set(e[m],deleteOwner)}))}catch{}for(var i=t.querySelectorAll(".tz-row, .tz-hcard"),r=0;r<i.length;r+=1)(function(m){var L=e[m.getAttribute("data-note-id")];if(L){m.classList.contains("tz-row--strip")&&m.addEventListener("click",function(I){try{if(!At())return;var E=I.target;if(E&&E.closest&&E.closest("button, a, [data-act], .tz-actions"))return;xa(m,L)}catch{}});for(var D=m.querySelectorAll("button[data-act]"),C=0;C<D.length;C+=1)(function(I){I.addEventListener("click",function(E){E.stopPropagation();var S=I.getAttribute("data-act");if(S==="done")ai(L);else if(S==="undone")ri(L);else if(S==="noshow")ii(L);else if(S==="postpone")oi(I,L);else if(S==="edit")ya(L);else if(S==="more")to(I,L);else if(S==="goto")li(pt(L));else if(S==="del"){if(I.getAttribute("data-armed")==="1"){Ue(L,deleteOwner);return}I.setAttribute("data-armed","1"),I.classList.add("is-armed"),I.textContent="Na pewno?",setTimeout(function(){I.isConnected&&(I.removeAttribute("data-armed"),I.classList.remove("is-armed"),I.textContent="\u{1F5D1}")},3e3)}})})(D[C])}})(i[r]);for(var n=t.querySelectorAll("[data-open-patient]"),o=0;o<n.length;o+=1)(function(m){m.addEventListener("click",function(L){L.stopPropagation(),On(m.getAttribute("data-open-patient"),m.getAttribute("data-focus-note")||null)})})(n[o]);for(var s=t.querySelectorAll(".tz-sugg[data-select-pid]"),l=0;l<s.length;l+=1)(function(m){m.addEventListener("click",function(){c.searchSelPid=m.getAttribute("data-select-pid"),c.searchSelName=m.getAttribute("data-select-name")||"",Kt()})})(s[l]);var d=t.querySelector("[data-clear-sel]");d&&d.addEventListener("click",function(m){m.stopPropagation(),c.searchSelPid=null,c.searchSelName=null,Kt()});for(var u=t.querySelectorAll(".tz-wb[data-note-id]"),p=0;p<u.length;p+=1)(function(m){m.addEventListener("click",function(L){L.stopPropagation();var D=e[m.getAttribute("data-note-id")];D&&xa(m,D)})})(u[p]);Un(t,e);var h=t.querySelector(".tz-hours"),x=h?h.closest(".tz-day-panel")||h:null;x&&!x.__tzTapPop&&(x.__tzTapPop=!0,x.addEventListener("click",function(m){var L=m.target&&m.target.closest?m.target.closest(".tz-daymore"):null;if(L){m.stopPropagation(),rr(L,e);return}var D=m.target&&m.target.closest?m.target.closest(".tz-hcard--abs[data-note-id],.tz-tail-row[data-note-id]"):null;if(D&&!m.target.closest("button")){var C=e[D.getAttribute("data-note-id")];C&&(m.stopPropagation(),xa(D,C))}})),Vn(t,e);for(var y=t.querySelectorAll("[data-timeline-pid]"),z=0;z<y.length;z+=1)(function(m){m.addEventListener("click",function(L){L.stopPropagation(),Xo(m.getAttribute("data-timeline-pid"),m.getAttribute("data-timeline-name")||"")})})(y[z]);var v=t.querySelector("#tzTlClose");v&&v.addEventListener("click",function(){c.searchTlPid=null,c.searchTlName=null,c.searchTlEvents=[],Kt()});for(var _=t.querySelectorAll(".tz-tl__item[data-goto-day]"),N=0;N<_.length;N+=1)(function(m){m.addEventListener("click",function(){li(m.getAttribute("data-goto-day"))})})(_[N])}function io(){var t=H(c.anchorISO);if(c.view==="waitlist")return"Lista oczekuj\u0105cych na procedur\u0119";if(c.view==="stats")return"Statystyki Terminarza";if(c.view==="week"){var e=Jt(c.anchorISO),a=e.start,i=e.end;if(a.getMonth()===i.getMonth())return a.getDate()+"\u2013"+i.getDate()+" "+It[a.getMonth()]+" "+a.getFullYear();var r=a.getFullYear()===i.getFullYear()?"":" "+a.getFullYear();return a.getDate()+" "+It[a.getMonth()]+r+" \u2013 "+i.getDate()+" "+It[i.getMonth()]+" "+i.getFullYear()}if(c.view==="day"){var n=ue[(t.getDay()+6)%7];return n+", "+t.getDate()+" "+It[t.getMonth()]+" "+t.getFullYear()}return ma[t.getMonth()]+" "+t.getFullYear()}var ro=["Biopsja tarczycy (BACC)","USG tarczycy z biopsj\u0105","Biopsja cienkoig\u0142owa w\u0119z\u0142a","Test stymulacyjny GH","Doustny test obci\u0105\u017Cenia glukoz\u0105 (OGTT)","Densytometria (DXA)","RTG wieku kostnego","Scyntygrafia tarczycy","Rezonans magnetyczny (MR)","Tomografia komputerowa (TK)"];function ae(t,e,a,i){if(t=Math.abs(t),t===1)return e;var r=t%10,n=t%100;return r>=2&&r<=4&&(n<10||n>=20)?a:i}function kr(t){if(!t)return null;try{var e=new Date(t),a=H(Q()),i=Math.round((a-new Date(e.getFullYear(),e.getMonth(),e.getDate()))/864e5);return i<0?0:i}catch{return null}}function pi(t){var e=kr(t);return e==null?"":e===0?"dodany dzi\u015B":"oczekuje "+e+" "+ae(e,"dzie\u0144","dni","dni")}function Er(){try{var t=w.localStorage.getItem("vilda-wl-collapsed-v1"),e=t?JSON.parse(t):null;return e&&typeof e=="object"?e:{}}catch{return{}}}function no(t){try{return!!Er()[Pt(t)]}catch{return!1}}function oo(t,e){try{var a=Er(),i=Pt(t);e?a[i]=1:delete a[i],w.localStorage.setItem("vilda-wl-collapsed-v1",JSON.stringify(a))}catch{}}function lo(t){var e=c.waitlist||[],a={};e.forEach(function(u){a[u.id]=!0});var i=c.waitlistSel||{};Object.keys(i).forEach(function(u){a[u]||delete i[u]}),c.waitlistSel=i;var r=Object.keys(i).filter(function(u){return i[u]}).length,n=e.filter(function(u){return u.waitlistPriority==="urgent"}).length,groups=new Map(),lists=c.waitlistLists||{};
  e.forEach(function(entry){
    var label=entry.procedureType&&entry.procedureType.trim()||"Bez typu procedury";
    var key=Pt(label);
    if(!groups.has(key)) groups.set(key,{label:label,entries:[]});
    groups.get(key).entries.push(entry);
  });
  Object.keys(lists).forEach(function(key){
    var list=lists[key];
    if(!list||!list.label) return;
    var group=groups.get(key);
    if(group) group.label=list.label;
    else groups.set(key,{label:list.label,entries:[]});
  });
  var d='<div class="tz-wl"><div class="tz-wl__bar"><button type="button" class="tz-wl__newlist" id="tzWlNewList"><span aria-hidden="true" style="font-size:1.05rem;line-height:1;">\uFF0B</span> Nowa lista</button><span class="tz-wl__sum"><b>'+e.length+"</b> "+ae(e.length,"pacjent","pacjent\xF3w","pacjent\xF3w")+(n?" \xB7 <b>"+n+"</b> "+ae(n,"pilny","pilnych","pilnych"):"")+" \xB7 <b>"+groups.size+"</b> "+ae(groups.size,"lista","listy","list")+'</span></div><div class="tz-wl__body">';return groups.size?groups.forEach(function(group,h){var u=group.label,p=group.entries.slice().sort(function(N,m){var L=N.waitlistPriority==="urgent"?0:1,D=m.waitlistPriority==="urgent"?0:1;if(L!==D)return L-D;var C=N.createdAtISO||"",I=m.createdAtISO||"";return C<I?-1:C>I?1:0}),x=c.waitlistSchedules&&c.waitlistSchedules[h]||null,y=no(u),z=p.filter(function(N){return N.waitlistPriority==="urgent"}).length,v=p.reduce(function(N,m){var L=kr(m.createdAtISO);return L!=null&&L>N?L:N},0),_=x&&(x.dateISO||x.time)?'<button type="button" class="tz-wl__schedtag" data-wl-sched="'+b(u)+'" title="Zmie\u0144 termin listy">\u{1F4C5} termin '+b(ui(x))+"</button>":'<button type="button" class="tz-wl__schedset" data-wl-sched="'+b(u)+'">\u{1F4C5} Ustaw termin listy</button>';d+='<div class="tz-wl__card'+(y?" is-collapsed":"")+'"><div class="tz-wl__chead" data-wl-toggle="'+b(u)+'"><span class="tz-wl__chev" aria-hidden="true">\u25BE</span><span class="tz-wl__cico" aria-hidden="true">\u{1F52C}</span><span class="tz-wl__gname">'+b(u)+'</span><span class="tz-wl__count">'+p.length+"</span>"+(z?'<span class="tz-wl__urg">'+z+" "+ae(z,"pilny","pilne","pilnych")+"</span>":"")+'<span class="tz-wl__cmeta">'+(Object.hasOwn(lists,h)&&lists[h].permanent!==false?"Lista stała · ":"")+(p.length?"najd\u0142u\u017Cej: "+v+" "+ae(v,"dzie\u0144","dni","dni"):"pusta lista")+'</span><span class="tz-wl__ctermwrap">'+_+'</span></div><div class="tz-wl__cbody">',p.length?(d+='<div class="tz-wl__toolbar"><button type="button" class="tz-wl__gadd" data-wl-addto="'+b(u)+'"><span aria-hidden="true">\uFF0B</span> Dodaj pacjenta</button><button type="button" class="tz-wl__schedall" data-wl-schedall="'+b(u)+'">Um\xF3w list\u0119 ('+p.length+") \u2192</button></div>",p.forEach(function(N){t[N.id]=N;var m=N.waitlistPriority==="urgent";d+='<div class="tz-wl__row'+(m?" is-urgent":"")+(i[N.id]?" is-sel":"")+'"><input type="checkbox" class="tz-wl__chk" data-wl-sel="'+b(N.id)+'"'+(i[N.id]?" checked":"")+' aria-label="Zaznacz do um\xF3wienia"><div class="tz-wl__main"><div class="tz-wl__nm">'+b(N.patientName||"(pacjent)")+'</div><div class="tz-wl__wait">'+b([pi(N.createdAtISO), TzPersonInfo(null, N.patientId)].filter(Boolean).join(" · "))+"</div>"+(N.body?'<div class="tz-wl__wait tz-wl__note">'+b(N.body)+"</div>":"")+"</div>"+(m?'<span class="tz-wl__urg">Pilne</span>':"")+'<div class="tz-wl__acts"><button type="button" class="tz-wl__act" data-wl-edit="'+b(N.id)+'" aria-label="Edytuj" title="Edytuj">\u270E</button><button type="button" class="tz-wl__act is-del" data-wl-del="'+b(N.id)+'" aria-label="Usu\u0144 z listy" title="Usu\u0144 z listy">\u{1F5D1}</button></div></div>'})):d+='<div class="tz-wl__emptybox">Na liście nie ma pacjentów.</div><div class="tz-wl__toolbar tz-wl__toolbar--empty"><button type="button" class="tz-wl__gadd" data-wl-addto="'+b(u)+'"><span aria-hidden="true">\uFF0B</span> Dodaj pacjenta</button><button type="button" class="tz-wl__dellist" data-wl-dellist="'+b(u)+'">Usu\u0144 list\u0119</button></div>',d+="</div></div>"}):d+='<div class="tz-wl__empty">Brak list oczekuj\u0105cych.<br>Za\u0142\xF3\u017C pierwsz\u0105 przyciskiem \u201ENowa lista\u201D.</div>',d+="</div>",e.length&&(d+='<div class="tz-wl__selbar"><span class="tz-wl__selcount">'+(r?"Zaznaczono "+r:"Zaznacz pacjent\xF3w, aby um\xF3wi\u0107 ich razem")+'</span><button type="button" class="tz-wl__schedule" id="tzWlSchedule"'+(r?"":" disabled")+">Um\xF3w zaznaczonych na termin</button></div>"),d+="</div>",d}function Sr(t){if(!Nt())return;var e=tt();if(!e||typeof e.setWaitlistSchedule!="function")return;var a=c.waitlistSchedules&&c.waitlistSchedules[Pt(t)]||{},i=g.createElement("div");i.id="tzSchedOverlay",i.className="tz-modal-overlay";var r=!!(a.dateISO||a.time),n=!!a.reservationNoteId,o=typeof a.durationMin=="number"&&a.durationMin>=5?a.durationMin:90,Bl=a.reservationNoteId||null;i.innerHTML='<div class="tz-modal" role="dialog" aria-modal="true" aria-label="Termin listy"><div class="tz-modal__head"><button type="button" id="tzSchedCancel" class="tz-head-cancel">Anuluj</button><h3>Termin listy</h3><button type="button" id="tzSchedSave" class="tz-head-save">Zapisz</button></div><section class="tz-card-sec"><p class="tz-sec-lbl">\u{1F52C} '+b(t)+'</p><div class="tz-sched-grid"><div class="f"><label class="tz-ep-lbl" for="tzSchedDate">Data</label><input type="date" id="tzSchedDate" value="'+b(a.dateISO||"")+'"></div><div class="f"><label class="tz-ep-lbl" for="tzSchedTime">Godzina</label><input type="time" id="tzSchedTime" value="'+b(a.time||"")+'"></div></div><p class="tz-sched-note">Termin dotyczy ca\u0142ej listy \u2014 pacjenci na niej zostaj\u0105.</p><div class="tz-sched-resv"><label class="tz-sched-resvtog"><input type="checkbox" id="tzSchedResv"'+(n?" checked":"")+'><span><span class="t">Zarezerwuj miejsce w Terminarzu</span><span class="s">Poka\u017Ce blok-rezerwacj\u0119 (przerywana obw\xF3dka) na ten dzie\u0144 i godzin\u0119.</span></span></label><div class="tz-sched-resvdur" id="tzSchedResvDur"'+(n?"":" hidden")+'><label class="tz-ep-lbl" for="tzSchedDur">Czas trwania (min)</label><input type="number" id="tzSchedDur" class="tz-sched-dur" min="15" max="480" step="15" value="'+o+'" inputmode="numeric"></div></div></section><div class="tz-modal__actions">'+(r?'<button type="button" id="tzSchedClear" class="tz-sched-clear">Usu\u0144 termin</button>':"")+'<button type="button" id="tzSchedCancel2">Anuluj</button><button type="button" class="tz-nt-save" id="tzSchedSave2">Zapisz</button></div></div>',g.body.appendChild(i);function s(){i.remove(),g.removeEventListener("keydown",l)}function l(z){z.key==="Escape"&&s()}g.addEventListener("keydown",l),i.addEventListener("mousedown",function(z){z.target===i&&s()}),i.querySelector("#tzSchedCancel").addEventListener("click",s),i.querySelector("#tzSchedCancel2").addEventListener("click",s);var d=i.querySelector("#tzSchedResv"),u=i.querySelector("#tzSchedResvDur");d&&u&&d.addEventListener("change",function(){u.hidden=!d.checked});function p(z,v,_,N,m){var L=typeof e.removePatientNote=="function";if(!v||!_||!N)return z&&L?Promise.resolve(e.removePatientNote(z)).then(function(){return null}):Promise.resolve(null);if(typeof e.savePatientNote!="function")return Promise.resolve(z||null);var D={patientId:e.ACTIVITY_PATIENT_ID||"__vilda_activity__",category:"reservation",externalName:String(t||"").trim(),title:"",dueDateISO:_,dueTime:N,durationMin:m,procedureType:String(t||"").trim()};return z&&(D.id=z),Promise.resolve(e.savePatientNote(D)).then(function(C){return C&&C.id||z||null})}function h(z){waitlistStored(e.setWaitlistSchedule(t,z)).then(function(){s(),G()}).catch(function(v){try{w.alert("Nie uda\u0142o si\u0119 zapisa\u0107 terminu: "+(v&&v.message?v.message:v))}catch{}})}function Bm(L){try{w.alert("Nie uda\u0142o si\u0119 usun\u0105\u0107 rezerwacji \u2014 termin listy zostaje bez zmian: "+(L&&L.message?L.message:L))}catch{}}function x(){var z=(i.querySelector("#tzSchedDate").value||"").trim(),v=(i.querySelector("#tzSchedTime").value||"").trim(),_=!!(d&&d.checked),N=90;if(u){var m=parseInt((i.querySelector("#tzSchedDur")||{}).value,10);isFinite(m)&&(N=Math.max(15,Math.min(480,m)))}if(!z&&!v){p(a.reservationNoteId,!1).then(function(){h(null)}).catch(Bm);return}if(_&&(!z||!v)){try{w.alert("Aby zarezerwowa\u0107 miejsce w Terminarzu, ustaw dat\u0119 i godzin\u0119.")}catch{}return}if(_){var Bs=Bl||(Bl=di());waitlistStored(e.setWaitlistSchedule(t,{dateISO:z,time:v,reservationNoteId:Bs,durationMin:N})).then(function(){return p(Bs,!0,z,v,N)}).then(function(){s(),G()}).catch(function(L){try{w.alert("Nie uda\u0142o si\u0119 zapisa\u0107 rezerwacji: "+(L&&L.message?L.message:L)+" Kliknij \u201EZapisz\u201D ponownie \u2014 rezerwacja nie zostanie zdublowana.")}catch{}});return}p(a.reservationNoteId,!1).then(function(){h({dateISO:z,time:v})}).catch(Bm)}i.querySelector("#tzSchedSave").addEventListener("click",x),i.querySelector("#tzSchedSave2").addEventListener("click",x);var y=i.querySelector("#tzSchedClear");y&&y.addEventListener("click",function(){p(a.reservationNoteId,!1).then(function(){h(null)}).catch(Bm)})}function so(){
  if(!Nt()) return;
  const vault=tt();
  if(!vault||typeof vault.addWaitlistList!=="function") return;
  const overlay=g.createElement("div");
  overlay.id="tzNewListOverlay";
  overlay.className="tz-modal-overlay";
  overlay.innerHTML=`<div class="tz-modal" role="dialog" aria-modal="true" aria-label="Nowa lista oczekujących">
    <div class="tz-modal__head">
      <button type="button" id="tzNlCancel" class="tz-head-cancel">Anuluj</button>
      <h3>Nowa lista</h3>
      <button type="button" id="tzNlSave" class="tz-head-save">Utwórz</button>
    </div>
    <section class="tz-card-sec">
      <p class="tz-sec-lbl" id="tzNlNameLabel">🔬 Procedura</p>
      <input type="text" id="tzNlName" aria-labelledby="tzNlNameLabel" placeholder="np. Biopsja tarczycy (BACC)" autocomplete="off" maxlength="120">
      <p class="tz-sched-note">Lista może być pusta — pacjentów dopiszesz później.</p>
      <div class="tz-sched-resv">
        <label class="tz-sched-resvtog">
          <input type="checkbox" id="tzNlPermanent" aria-labelledby="tzNlPermanentLabel" aria-describedby="tzNlPermanentHelp">
          <span>
            <span class="t" id="tzNlPermanentLabel">Lista stała</span>
            <span class="s" id="tzNlPermanentHelp">Po umówieniu ostatniego pacjenta lista pozostanie w Terminarzu.</span>
          </span>
        </label>
      </div>
    </section>
    <section class="tz-card-sec">
      <p class="tz-sec-lbl">📅 Termin całej listy (opcjonalnie)</p>
      <div class="tz-sched-grid">
        <div class="f"><label class="tz-ep-lbl" for="tzNlDate">Data</label><input type="date" id="tzNlDate"></div>
        <div class="f"><label class="tz-ep-lbl" for="tzNlTime">Godzina</label><input type="time" id="tzNlTime"></div>
      </div>
    </section>
    <div class="tz-modal__actions">
      <button type="button" id="tzNlCancel2">Anuluj</button>
      <button type="button" class="tz-nt-save" id="tzNlSave2">Utwórz</button>
    </div>
  </div>`;
  g.body.appendChild(overlay);
  const name=overlay.querySelector("#tzNlName");
  const saveButtons=overlay.querySelectorAll("#tzNlSave,#tzNlSave2");
  let saving=false;
  function close(){
    if(saving) return;
    overlay.remove();
    g.removeEventListener("keydown",handleEscape);
  }
  function handleEscape(event){ if(event.key==="Escape") close(); }
  async function save(){
    if(saving) return;
    const label=name.value.trim();
    const key=Pt(label);
    if(!key||Object.hasOwn(c.waitlistLists||{},key)){
      name.setCustomValidity(key?"Lista o tej nazwie już istnieje.":"Podaj nazwę procedury.");
      name.reportValidity();
      return;
    }
    const permanent=overlay.querySelector("#tzNlPermanent").checked;
    const dateISO=overlay.querySelector("#tzNlDate").value;
    const time=overlay.querySelector("#tzNlTime").value;
    saving=true;
    saveButtons.forEach(function(button){ button.disabled=true; });
    try{
      const options={permanent:permanent};
      if(dateISO||time) options.schedule={dateISO:dateISO,time:time};
      await waitlistStored(vault.addWaitlistList(label,options));
    }catch(error){
      saving=false;
      saveButtons.forEach(function(button){ button.disabled=false; });
      try{ w.alert("Nie udało się utworzyć listy: "+(error&&error.message||error)); }catch{}
      return;
    }
    saving=false;
    close();
    G();
  }
  g.addEventListener("keydown",handleEscape);
  overlay.addEventListener("mousedown",function(event){ if(event.target===overlay) close(); });
  overlay.querySelectorAll("#tzNlCancel,#tzNlCancel2").forEach(function(button){ button.addEventListener("click",close); });
  saveButtons.forEach(function(button){ button.addEventListener("click",save); });
  name.addEventListener("input",function(){ name.setCustomValidity(""); });
  name.addEventListener("keydown",function(event){ if(event.key==="Enter"&&!event.isComposing) save(); });
  name.focus();
}
function co(t,e){
  if(!Nt())return;
  const source = g.getElementById("tzNewTermOverlay");
  const owner = TzOwner(), context = TzChartContext();
  function current() {
    return source?.isConnected && TzOwnerCurrent(owner) && TzFrameVisible() && context === TzChartContext();
  }
  var a=tt();if(!a||typeof a.savePatientNote!="function")return;var i=a.EXTERNAL_PATIENT_ID||"__vilda_external__",r=t&&t.patientId,n=t&&(t.patientName||t.externalName)||"";function o(l){var d=(l==null?"":String(l)).trim().replace(/\s+/g," ");if(!d)return{f:"",l:""};var u=d.split(" ");if(u.length===1)return{f:"",l:u[0]};var p=u.shift();return{f:u.join(" "),l:p}}function s(l,d){if(!current())return;if(d==="base"){try{if(w.VildaAuthUI&&typeof w.VildaAuthUI.showPatientEditScreen=="function"){w.VildaAuthUI.showPatientEditScreen(r);return}}catch{}try{w.alert("Dane pacjenta z bazy zmie\u0144 w zak\u0142adce Pacjenci \u2192 karta pacjenta.")}catch{}return}var u=l&&(l.lastName||l.firstName)?{l:l.lastName||"",f:l.firstName||""}:o(n),p=g.createElement("div");p.id="tzEpOverlay",p.className="tz-modal-overlay",p.innerHTML='<div class="tz-modal" role="dialog" aria-modal="true" aria-label="Edytuj osob\u0119"><div class="tz-modal__head"><button type="button" id="tzEpCancel" class="tz-head-cancel">Anuluj</button><h3>Edytuj osob\u0119</h3><button type="button" id="tzEpSave" class="tz-head-save">Zapisz</button></div><section class="tz-card-sec"><p class="tz-sec-lbl">\u{1F464} Dane osoby</p><div class="tz-ep-hint">Zmiana danych poprawi t\u0119 osob\u0119 we <b>wszystkich</b> jej wpisach w Terminarzu i na listach.</div><label class="tz-ep-lbl" for="tzEpLast">Nazwisko</label><input type="text" id="tzEpLast" autocomplete="off" value="'+b(u.l)+'"><label class="tz-ep-lbl" for="tzEpFirst">Imi\u0119</label><input type="text" id="tzEpFirst" autocomplete="off" value="'+b(u.f)+'"></section><div class="tz-modal__actions"><button type="button" id="tzEpCancel2">Anuluj</button><button type="button" class="tz-nt-save" id="tzEpSave2">Zapisz</button></div></div>',g.body.appendChild(p);
const personDraft = TzCalendarDraft(p, () => "Pacjent – " + TzPatientLabel(n, l, r), h);
function h(){p.remove(),g.removeEventListener("keydown",x)}function x(z){z.key==="Escape"&&h()}g.addEventListener("keydown",x),p.addEventListener("mousedown",function(z){z.target===p&&h()}),p.querySelector("#tzEpCancel").addEventListener("click",h),p.querySelector("#tzEpCancel2").addEventListener("click",h);function y(){if (!personDraft.current()) return; var z=(p.querySelector("#tzEpLast").value||"").trim(),v=(p.querySelector("#tzEpFirst").value||"").trim();if(!z){try{p.querySelector("#tzEpLast").focus()}catch{}return}var _=[z,v].filter(Boolean).join(" "),N=p.querySelector("#tzEpSave"),m=p.querySelector("#tzEpSave2");N.disabled=!0,m.disabled=!0;var L;/* E3-PR0b2b: wpis bez pacjenta — tylko nazwa osoby (i tytul, gdy wpis go nie mial); tresc, kategorie i termin sejf bierze z wersji zapisanej pod blokada notatki, wiec zmiana z innego urzadzenia w czasie otwartego okna nie jest cofana. */d==="sentinel"?L=a.savePatientNote(Object.assign({id:t.id,patientId:i,externalName:_},t.title&&t.title.trim()?{}:{title:_})):L=a.saveExternalPatient({patientId:r,lastName:z,firstName:v,sex:l&&l.sex||null,birthYear:l&&l.birthYear||null,contact:l&&l.contact||null}),Promise.resolve(L).then(function(){h(),G();try{typeof e=="function"&&e(_)}catch{}}).catch(function(D){N.disabled=!1,m.disabled=!1;try{w.alert("Nie uda\u0142o si\u0119 zapisa\u0107: "+(D&&D.message?D.message:D))}catch{}})}p.querySelector("#tzEpSave").addEventListener("click",y),p.querySelector("#tzEpSave2").addEventListener("click",y),w.setTimeout(function(){try{p.querySelector("#tzEpLast").focus()}catch{}},40)}if(r===i||!r){s(null,"sentinel");return}Promise.resolve(a.getPatient(r)).then(function(l){
  if (!l?.header || l.patientId !== r) throw new Error();
  s(l.header,l.header.external?"ext":"base");
}).catch(function(){if(current())w.alert("Nie udało się potwierdzić danych pacjenta. Otwórz wpis ponownie.")})}
const waitlistEditorStyles = `
#tzWlOverlay [hidden] { display: none !important; }
#tzWlOverlay .tz-wl-selnm { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
#tzWlOverlay .tz-wl-selnm span { min-width: 0; overflow-wrap: anywhere; }
#tzWlOverlay #tzWlList {
  position: fixed; inset: auto; z-index: 40; margin: 0; padding: 0;
  box-sizing: border-box; overflow: auto; overscroll-behavior: contain;
}
#tzWlOverlay .tz-nt-empty { color: #5b6672; }
#tzWlOverlay button.tz-wl-option {
  display: block; width: 100% !important; margin: 0 !important; text-align: left;
  background: #fff !important; color: #0f2b33 !important; border: 0 !important;
  border-radius: 0 !important; box-shadow: none !important; overflow-wrap: anywhere;
}
#tzWlOverlay button.tz-wl-option:hover,
#tzWlOverlay button.tz-wl-option[aria-selected="true"] { background: #e6f5f6 !important; }
#tzWlOverlay button.tz-wl-extadd { color: #0f6e56 !important; }
#tzWlOverlay .tz-sec-lbl label { margin: 0; color: inherit; font: inherit; }
#tzWlOverlay .tz-wl-optional { color: #5b6672; font-weight: 400; }
#tzWlOverlay #tzWlNote {
  width: 100%; min-height: 80px; padding: 8px 10px; box-sizing: border-box;
  resize: vertical; font: inherit; font-size: .92rem; line-height: 1.45; border-radius: 8px !important;
  background: #f2fafb !important; border: .5px solid #d7e9ec !important; color: #0f2b33 !important;
  box-shadow: none !important;
}
.tz-wl__note { white-space: pre-wrap; overflow-wrap: anywhere; }
@media (max-width: 700px) {
  #tzWlOverlay #tzWlNote { font-size: 16px; }
  #tzWlOverlay button.tz-wl-option, #tzWlChange { min-height: 44px; }
}
`;

function bindWaitlistPatientPicker(overlay, vault, draft, onSelection) {
  const search = overlay.querySelector("#tzWlSearch");
  const suggestions = overlay.querySelector("#tzWlList");
  const selected = overlay.querySelector("#tzWlSelName");
  const change = overlay.querySelector("#tzWlChange");
  const viewport = w.visualViewport;
  const listeners = new AbortController();
  const listenerOptions = { signal: listeners.signal };
  let patients = [];
  let directoryState = "loading";
  let activeOption = -1;
  if (typeof suggestions.showPopover === "function") suggestions.setAttribute("popover", "manual");

  function position() {
    if (suggestions.hidden) return;
    const field = search.getBoundingClientRect();
    const visibleTop = viewport?.offsetTop ?? 0;
    const visibleBottom = visibleTop + (viewport?.height ?? w.innerHeight);
    if (field.bottom <= visibleTop || field.top >= visibleBottom) {
      hide();
      return;
    }
    const gap = 5;
    const above = field.top - visibleTop - gap;
    const below = visibleBottom - field.bottom - gap;
    const height = Math.min(158, suggestions.scrollHeight + 2);
    const opensUp = below < height && above > below;
    suggestions.style.left = field.left + "px";
    suggestions.style.width = field.width + "px";
    suggestions.style.maxHeight = Math.max(0, Math.min(158, (opensUp ? above : below) - gap)) + "px";
    suggestions.style.top = (opensUp ? field.top - gap - suggestions.offsetHeight : field.bottom + gap) + "px";
  }

  function hide() {
    if (typeof suggestions.hidePopover === "function" && suggestions.matches(":popover-open")) suggestions.hidePopover();
    suggestions.hidden = true;
    suggestions.classList.remove("is-open");
    search.setAttribute("aria-expanded", "false");
    search.removeAttribute("aria-activedescendant");
    suggestions.replaceChildren();
    activeOption = -1;
  }

  function pick(patient) {
    if (search.disabled || search.hidden || !draft.current()) return;
    draft.cancelLookup();
    search.value = "";
    hide();
    search.hidden = true;
    selected.hidden = false;
    selected.querySelector("span").textContent = "Wybrany pacjent: " + TzPatientLabel(patient.name, patient, patient.patientId);
    onSelection(patient.patientId);
    change.focus({ preventScroll: true });
  }

  function makeOption(label, action, patientId) {
    const button = g.createElement("button");
    button.type = "button";
    button.tabIndex = -1;
    button.id = "tzWlOpt" + suggestions.children.length;
    button.className = "tz-nt-item tz-wl-option";
    button.setAttribute("role", "option");
    button.setAttribute("aria-selected", "false");
    button.textContent = label;
    if (patientId) button.dataset.pid = patientId;
    button.addEventListener("click", () => {
      if (suggestions.contains(button) && !suggestions.hidden) action(button);
    });
    suggestions.append(button);
    return button;
  }

  function show() {
    const input = search.value.trim();
    if (!input || search.hidden) {
      hide();
      return;
    }
    const query = Pt(input);
    search.removeAttribute("aria-activedescendant");
    activeOption = -1;
    suggestions.replaceChildren();
    const matches = patients.filter(patient => Pt(patient.name).includes(query));
    for (const patient of matches.slice(0, 40)) {
      makeOption(TzPatientLabel(patient.name, patient, patient.patientId) + (patient.ext ? " · spoza bazy" : ""), () => pick(patient), patient.patientId);
    }
    if (!matches.length) {
      const message = g.createElement("div");
      message.className = "tz-nt-empty";
      message.setAttribute("role", "option");
      message.setAttribute("aria-disabled", "true");
      message.textContent = directoryState === "loading" ? "Wczytuję pacjentów…" :
        directoryState === "error" ? "Nie udało się wczytać pacjentów." : "Brak pasujących osób.";
      suggestions.append(message);
    }
    if (directoryState === "ready" && typeof vault.saveExternalPatient === "function" &&
        !matches.some(patient => Pt(patient.name) === query)) {
      const caption = "＋ Dodaj „" + input + "” do rejestru spoza bazy";
      const external = makeOption(caption, button => {
        if (button.textContent !== caption) return;
        function usePatient(patient) {
          if (overlay.isConnected && !search.hidden && search.value.trim() === input) pick(patient);
        }
        draft.addExternal(input, button, patient => {
          const added = { patientId: patient.patientId, name: input, ext: true };
          if (!patients.some(item => item.patientId === added.patientId)) {
            patients.push(added);
            patients.sort((first, second) => Ot(first.name).localeCompare(Ot(second.name), "pl"));
          }
          usePatient(added);
        }, matches => {
          for (const match of matches) {
            if (!patients.some(person => person.patientId === match.patientId)) patients.push(match);
          }
          show();
        });
      });
      external.classList.add("tz-wl-extadd");
    }
    suggestions.hidden = false;
    suggestions.classList.add("is-open");
    if (typeof suggestions.showPopover === "function" && !suggestions.matches(":popover-open")) suggestions.showPopover();
    search.setAttribute("aria-expanded", "true");
    position();
  }

  search.addEventListener("input", () => { draft.cancelLookup(); show(); });
  search.addEventListener("focus", show);
  search.addEventListener("click", () => { if (suggestions.hidden) show(); });
  search.addEventListener("keydown", event => {
    if (event.isComposing) return;
    if (event.key === "Escape" && !suggestions.hidden) {
      event.stopPropagation();
      event.preventDefault();
      hide();
      return;
    }
    if (event.key === "Enter" && activeOption >= 0) {
      event.preventDefault();
      suggestions.querySelectorAll("button")[activeOption]?.click();
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      if (suggestions.hidden) show();
      const visibleOptions = [...suggestions.querySelectorAll("button")];
      if (!visibleOptions.length) return;
      event.preventDefault();
      const direction = event.key === "ArrowDown" ? 1 : -1;
      activeOption = activeOption < 0 && direction < 0 ? visibleOptions.length - 1 :
        Math.max(0, Math.min(visibleOptions.length - 1, activeOption + direction));
      const active = visibleOptions[activeOption];
      visibleOptions.forEach(option => option.setAttribute("aria-selected", String(option === active)));
      search.setAttribute("aria-activedescendant", active.id);
      const bottom = active.offsetTop + active.offsetHeight;
      if (active.offsetTop < suggestions.scrollTop) suggestions.scrollTop = active.offsetTop;
      else if (bottom > suggestions.scrollTop + suggestions.clientHeight) suggestions.scrollTop = bottom - suggestions.clientHeight;
    }
  });
  overlay.addEventListener("focusout", event => {
    if (event.relatedTarget !== search && !suggestions.contains(event.relatedTarget)) hide();
  });
  overlay.addEventListener("pointerdown", event => {
    if (event.target !== search && !suggestions.contains(event.target)) hide();
  });
  suggestions.addEventListener("mousedown", event => {
    if (event.target.closest("button")) event.preventDefault();
  });
  change.addEventListener("click", () => {
    if (change.disabled || !draft.current()) return;
    draft.cancelLookup();
    selected.hidden = true;
    search.hidden = false;
    onSelection(null);
    search.focus({ preventScroll: true });
  });
  overlay.querySelector(".tz-modal").addEventListener("scroll", position, listenerOptions);
  w.addEventListener("resize", position, listenerOptions);
  viewport?.addEventListener("resize", position, listenerOptions);
  viewport?.addEventListener("scroll", position, listenerOptions);

  TzReadRecipients(vault, draft.belongs).then(list => {
    if (!draft.belongs()) return;
    patients = list;
    patients.sort((first, second) => Ot(first.name).localeCompare(Ot(second.name), "pl"));
    directoryState = "ready";
    if (overlay.isConnected && !suggestions.hidden) show();
  }).catch(() => {
    if (!draft.belongs()) return;
    directoryState = "error";
    if (overlay.isConnected && !suggestions.hidden) show();
  });
  return () => listeners.abort();
}

function Dr(entry) {
  if (!Nt() || g.getElementById("tzWlOverlay")) return;
  const vault = tt();
  if (!vault || typeof vault.savePatientNote !== "function" || typeof vault.listPatients !== "function") {
    w.alert("Dodawanie niedostępne. Odśwież stronę.");
    return;
  }
  const editing = Boolean(entry?.id);
  let patientId = editing ? entry.patientId : null;
  let priority = entry?.waitlistPriority === "urgent" ? "urgent" : "normal";
  let saving = false;
  const schedule = !editing && c.waitlistSchedules?.[Pt(entry?.procedureType)] || {};
  const title = editing ? "Edytuj wpis" : "Dodaj do listy oczekujących";
  const overlay = g.createElement("div");
  overlay.id = "tzWlOverlay";
  overlay.className = "tz-modal-overlay";
  overlay.innerHTML = `
    <div class="tz-modal" role="dialog" aria-modal="true" aria-labelledby="tzWlTitle">
      <div class="tz-modal__head">
        <button type="button" id="tzWlCancel" class="tz-head-cancel">Anuluj</button>
        <h3 id="tzWlTitle">${title}</h3>
        <button type="button" id="tzWlSave" class="tz-head-save">Zapisz</button>
      </div>
      <section class="tz-card-sec">
        <p class="tz-sec-lbl">👤 Pacjent</p>
        ${editing ? `<div class="tz-nt-lockpat">
          <span class="tz-nt-lockpat__av">${b(za(entry.patientName))}</span>
          <span class="tz-nt-lockpat__nm">${b(TzPatientLabel(entry.patientName, null, patientId))}</span>
          <span class="tz-nt-lockpat__ic" aria-hidden="true">🔒</span>
        </div><p class="tz-nt-lockpat__cap">Pacjenta nie zmienia się przy edycji wpisu.</p>` : `
        <div class="tz-wl-selnm" id="tzWlSelName" hidden>
          <span></span><button type="button" id="tzWlChange">Zmień</button>
        </div>
        <input type="text" id="tzWlSearch" autocomplete="off" placeholder="Szukaj pacjenta…" aria-label="Szukaj pacjenta"
          role="combobox" aria-autocomplete="list" aria-controls="tzWlList" aria-expanded="false">
        <div class="tz-nt-list" id="tzWlList" role="listbox" aria-label="Podpowiedzi pacjentów" hidden></div>`}
      </section>
      <section class="tz-card-sec">
        <p class="tz-sec-lbl">🔬 Procedura</p>
        <input type="text" id="tzWlProc" autocomplete="off" list="tzWlProcSuggest"
          placeholder="np. Biopsja tarczycy" value="${b(entry?.procedureType || "")}" aria-label="Typ procedury">
        <datalist id="tzWlProcSuggest">${ro.map(item => `<option value="${b(item)}"></option>`).join("")}</datalist>
        <div class="tz-wl__prio" id="tzWlPrio" style="margin-top:10px;">
          <button type="button" data-prio="normal">Zwykłe</button>
          <button type="button" data-prio="urgent">Pilne</button>
        </div>
      </section>
      <section class="tz-card-sec" id="tzWlNoteSection" ${editing ? "" : "hidden"}>
        <p class="tz-sec-lbl"><label for="tzWlNote">Notatka do wpisu <span class="tz-wl-optional">(opcjonalnie)</span></label></p>
        <textarea rows="3" id="tzWlNote" placeholder="np. guz lewego płata tarczycy"></textarea>
      </section>
      ${editing ? "" : `<section class="tz-card-sec">
        <p class="tz-sec-lbl">📅 Termin całej listy <span class="tz-wl-optional">(opcjonalnie)</span></p>
        <div class="tz-sched-grid">
          <div class="f"><input type="date" id="tzWlSchedDate" value="${b(schedule.dateISO || "")}" aria-label="Data terminu listy"></div>
          <div class="f"><input type="time" id="tzWlSchedTime" value="${b(schedule.time || "")}" aria-label="Godzina terminu listy"></div>
        </div>
        <p class="tz-sched-note">Zostaw puste, jeśli termin nie jest jeszcze znany. Dodasz go później przy liście.</p>
      </section>`}
      <div class="tz-modal__actions">
        <button type="button" id="tzWlCancel2">Anuluj</button>
        <button type="button" class="tz-nt-save" id="tzWlSave2">${editing ? "Zapisz" : "Dodaj do listy"}</button>
      </div>
    </div>`;
  const opener = g.activeElement;
  g.body.append(overlay);
  const note = overlay.querySelector("#tzWlNote");
  const noteSection = overlay.querySelector("#tzWlNoteSection");
  const procedure = overlay.querySelector("#tzWlProc");
  const controls = overlay.querySelectorAll("input, textarea, button");
  const saveButtons = new Set(overlay.querySelectorAll("#tzWlSave, #tzWlSave2"));
  const priorityButtons = overlay.querySelectorAll("[data-prio]");
  note.value = entry?.body || "";

  function updateControls() {
    // Completing this write closes the editor, so keep its recipient and fields fixed until it settles.
    for (const control of controls) control.disabled = saving || (!patientId && saveButtons.has(control));
  }
  const draft = TzCalendarDraft(overlay, () => {
    if (!patientId) return "";
    if (editing) return "Pacjent – " + overlay.querySelector(".tz-nt-lockpat__nm").textContent;
    return overlay.querySelector("#tzWlSelName span").textContent;
  }, close);
  if (editing && patientId !== vault.EXTERNAL_PATIENT_ID && vault.getPatient) {
    vault.getPatient(patientId).then(patient => {
      if (!draft.belongs() || patient?.patientId !== patientId || !patient.header) return;
      overlay.querySelector(".tz-nt-lockpat__nm").textContent =
        TzPatientLabel(patient.header.name || entry.patientName, patient.header, patientId);
    }).catch(() => { /* Keep the same visible short ID even when details are unavailable. */ });
  }
  // Only the procedure and its schedule belong to the whole waiting list.
  const patientDrafts = new Map();
  const disposePicker = editing ? null : bindWaitlistPatientPicker(overlay, vault, draft, selectedId => {
    if (patientId) {
      patientDrafts.set(patientId, { body: note.value, priority });
      priority = "normal";
    }
    patientId = selectedId;
    const saved = patientDrafts.get(selectedId);
    note.value = saved?.body ?? "";
    if (saved) priority = saved.priority;
    updatePriority();
    noteSection.hidden = !selectedId;
    updateControls();
  });
  function close() {
    if (saving) return;
    release();
    if (opener?.isConnected) opener.focus({ preventScroll: true });
  }
  function release() {
    disposePicker?.();
    patientDrafts.clear();
    overlay.remove();
    g.removeEventListener("keydown", onEscape);
  }
  overlay.__tzReleaseDraft = release;
  function onEscape(event) {
    if (event.key === "Escape") close();
  }
  function updatePriority() {
    priorityButtons.forEach(button => {
      const active = button.dataset.prio === priority;
      button.classList.toggle("is-on", active);
      button.setAttribute("aria-pressed", String(active));
    });
  }
  async function save() {
    if (saving || !patientId || !draft.current()) return;
    const name = procedure.value.trim();
    if (!name) {
      w.alert("Podaj typ procedury.");
      procedure.focus();
      return;
    }
    const payload = { patientId, title: name, body: note.value, category: "procedura", procedureType: name, waitlistPriority: priority };
    const dateISO = overlay.querySelector("#tzWlSchedDate")?.value || "";
    const time = overlay.querySelector("#tzWlSchedTime")?.value || "";
    saving = true;
    updateControls();
    try {
      if (editing) {
        await TzUpdateNote(vault, entry, payload);
      } else {
        const result = await vault.savePatientNote({ ...payload, dueDateISO: null });
        if (result?.conflict) throw new Error("Wpis zmienił się w trakcie zapisu.");
      }
    } catch (error) {
      if (!draft.belongs()) return;
      saving = false;
      updateControls();
      w.alert("Nie udało się zapisać wpisu. " + (error?.message || error));
      return;
    }
    if (!draft.belongs()) return;
    let scheduleError = false;
    if (!editing && (dateISO || time) && (Pt(name) !== Pt(entry?.procedureType) ||
        dateISO !== (schedule.dateISO || "") || time !== (schedule.time || "")) &&
        typeof vault.setWaitlistSchedule === "function") {
      try { await waitlistStored(vault.setWaitlistSchedule(name, { dateISO, time })); }
      catch { scheduleError = true; }
    }
    if (!draft.belongs()) return;
    saving = false;
    close();
    G();
    if (scheduleError) w.alert("Zapisano pacjenta na liście. Termin listy ustaw ponownie przyciskiem „Ustaw termin listy”.");
  }
  g.addEventListener("keydown", onEscape);
  overlay.addEventListener("mousedown", event => { if (event.target === overlay) close(); });
  overlay.querySelectorAll("#tzWlCancel, #tzWlCancel2").forEach(button => button.addEventListener("click", close));
  saveButtons.forEach(button => button.addEventListener("click", save));
  priorityButtons.forEach(button => button.addEventListener("click", () => {
    priority = button.dataset.prio;
    updatePriority();
  }));
  updatePriority();
  updateControls();
  if (!At()) (editing ? procedure : overlay.querySelector("#tzWlSearch")).focus({ preventScroll: true });
}
function Nr(t,e){var a=H(t),i=new Date(a.getFullYear(),a.getMonth(),a.getDate()+e);return R(i)}function Cr(t,e,a){var i=String(t||"09:00").split(":"),r=(parseInt(i[0],10)||0)*60+(parseInt(i[1],10)||0),n=r+e*a;if(n>1439)return null;var o=Math.floor(n/60),s=n%60;return(o<10?"0":"")+o+":"+(s<10?"0":"")+s}function waitlistBatchCleanupCandidates(entries){
  const selectedIds=new Set(entries.map(function(entry){ return entry.id; }));
  const entriesByList=new Map();
  for(const entry of c.waitlist||[]){
    const key=Pt(entry.procedureType&&entry.procedureType.trim()||"Bez typu procedury");
    if(!entriesByList.has(key)) entriesByList.set(key,[]);
    entriesByList.get(key).push(entry.id);
  }
  const candidates=[];
  for(const [key,list] of Object.entries(c.waitlistLists||{})){
    const noteIds=entriesByList.get(key);
    if(list.permanent===false&&noteIds&&noteIds.every(function(id){ return selectedIds.has(id); })){
      const schedule=c.waitlistSchedules?.[key];
      candidates.push({label:list.label,updatedAtISO:list.updatedAtISO,noteIds:noteIds,
        scheduleUpdatedAtISO:schedule?.updatedAtISO||null,reserved:Boolean(schedule?.reservationNoteId)});
    }
  }
  return candidates;
}
function Lr(t){if(!Nt()||!t||!t.length)return;
  const candidates=waitlistBatchCleanupCandidates(t);
  const cleanupCandidates=candidates.filter(function(list){ return !list.reserved; });
  const reservedCandidates=candidates.filter(function(list){ return list.reserved; });
  const listNames=function(lists){ return lists.map(function(list){ return "„"+list.label+"”"; }).join(", "); };
  const names=listNames(cleanupCandidates);
  const cleanupNotice=cleanupCandidates.length===1?"Po umówieniu wszystkich pacjentów lista "+names+" zostanie usunięta.":"Po umówieniu wszystkich pacjentów listy "+names+" zostaną usunięte.";
  const reservedNames=listNames(reservedCandidates);
  const reservationNotice=reservedCandidates.length===1
    ? "Lista "+reservedNames+" ma rezerwację i pozostanie w Terminarzu. Możesz ją usunąć razem z rezerwacją przyciskiem „Usuń listę”."
    : "Listy "+reservedNames+" mają rezerwacje i pozostaną w Terminarzu. Możesz je usunąć razem z rezerwacjami przyciskiem „Usuń listę”.";
  const progress=new Map();
  let saving=false;
  var e=tt();if(!e||typeof e.savePatientNote!="function")return;var a=g.getElementById("tzWlBatchOverlay");a&&a.remove();var i={};t.forEach(function(S){var j=Pt(S.procedureType||"");j&&(i[j]=!0)});var r=Object.keys(i),n=r.length===1&&c.waitlistSchedules&&c.waitlistSchedules[r[0]]||null;n&&!n.dateISO&&!n.time&&(n=null);var o=n&&n.dateISO?n.dateISO:Nr(Q(),1),s=n&&n.time?n.time:"09:00",l=15,d=!1,u=7,p=g.createElement("div");p.id="tzWlBatchOverlay",p.className="tz-modal-overlay",p.innerHTML='<div class="tz-modal" role="dialog" aria-modal="true" aria-label="Um\xF3w zaznaczonych na termin"><div class="tz-modal__head"><button type="button" id="tzWlbCancel" class="tz-head-cancel">Anuluj</button><h3>Um\xF3w '+t.length+" "+ae(t.length,"pacjenta","pacjent\xF3w","pacjent\xF3w")+'</h3><button type="button" id="tzWlbSave" class="tz-head-save">Um\xF3w</button></div><section class="tz-card-sec"><p class="tz-sec-lbl">\u{1F550} Termin</p><div style="display:flex;gap:10px;flex-wrap:wrap;"><div style="flex:1 1 130px;"><label for="tzWlbDate">Dzie\u0144</label><input type="date" id="tzWlbDate" value="'+b(o)+'"></div><div style="flex:1 1 100px;"><label for="tzWlbStart">Pierwsza godzina</label><input type="time" id="tzWlbStart" value="'+b(s)+'" step="300"></div></div>'+(n?'<p class="tz-modal__footnote" style="font-size:0.74rem;color:#1d5b9e;margin:8px 0 0;text-align:left;">\u{1F4C5} Wstawiono termin tej listy ('+b(ui(n))+"). Mo\u017Cesz go zmieni\u0107.</p>":"")+'<div class="tz-nt-durcap" style="margin-top:10px;">Odst\u0119p mi\u0119dzy pacjentami</div><div class="tz-wl__prio" id="tzWlbInt">'+["10","15","20","30"].map(function(S){return'<button type="button" data-int="'+S+'" class="'+(S==="15"?"is-on":"")+'">'+S+" min</button>"}).join("")+'</div></section><section class="tz-card-sec"><p class="tz-sec-lbl">\u{1F4CB} Podgl\u0105d termin\xF3w</p><div id="tzWlbPreview"></div>'+(cleanupCandidates.length?'<p id="tzWlbListNotice" class="tz-sched-note">'+b(cleanupNotice)+'</p>':'')+(reservedCandidates.length?'<p class="tz-sched-note">'+b(reservationNotice)+'</p>':'')+'</section><section class="tz-card-sec"><p class="tz-sec-lbl">\u{1F514} Po procedurze</p><div class="tz-ntcats"><button type="button" class="tz-ntcat" id="tzWlbPendChk" aria-pressed="false">Za\u0142\xF3\u017C te\u017C oczekuj\u0105cy wynik</button></div><div id="tzWlbPendWrap" style="display:none;margin-top:8px;"><div class="tz-nt-durcap">Pierwsze sprawdzenie po</div><div class="tz-wl__prio" id="tzWlbPendDays">'+["7","3","14","21"].map(function(S){return'<button type="button" data-pd="'+S+'" class="'+(S==="7"?"is-on":"")+'">'+S+" dni</button>"}).join("")+'</div><p class="tz-modal__footnote" style="font-size:0.74rem;color:#5b6672;margin-top:6px;text-align:left;">Dla ka\u017Cdego pacjenta powstanie osobne przypomnienie \u201Eoczekuj\u0105cy wynik\u201D, kt\xF3re wr\xF3ci w Przypomnieniach co tyle dni.</p></div></section><div class="tz-modal__actions"><button type="button" id="tzWlbCancel2">Anuluj</button><button type="button" class="tz-nt-save" id="tzWlbSave2">Um\xF3w</button></div></div>',g.body.appendChild(p);
  const batchDraft = TzCalendarDraft(p, () => "Liczba osób na liście – " + t.length, h);
  function h(){if(!saving){p.remove(),g.removeEventListener("keydown",x)}}function x(S){S.key==="Escape"&&h()}g.addEventListener("keydown",x),p.addEventListener("mousedown",function(S){S.target===p&&h()}),p.querySelector("#tzWlbCancel").addEventListener("click",h),p.querySelector("#tzWlbCancel2").addEventListener("click",h);var y=p.querySelector("#tzWlbDate"),z=p.querySelector("#tzWlbStart"),v=p.querySelector("#tzWlbPreview");function _(){var Dh=0;v.innerHTML=t.map(function(S,j){var A=Cr(z.value||"09:00",j,l);return A===null&&(Dh+=1),'<div class="tz-wlb-row"><span class="tz-wlb-nm">'+b(TzPatientLabel(S.patientName, null, S.patientId))+(S.waitlistPriority==="urgent"?' <span class="tz-wl__urg">Pilne</span>':"")+'</span><span class="tz-wlb-tm"'+(A===null?' style="color:#b4453a;font-weight:600;"':"")+">"+(A===null?"poza dob\u0105":b(A))+"</span></div>"}).join("")+(Dh?'<p class="tz-modal__footnote" style="font-size:0.78rem;color:#b4453a;margin:8px 0 0;text-align:left;">\u26A0 Poza dob\u0105: '+Dh+" "+ae(Dh,"pacjent","pacjenci","pacjent\xF3w")+' \u2014 zmniejsz odst\u0119p, wybierz wcze\u015Bniejsz\u0105 godzin\u0119 lub podziel parti\u0119. Przycisk \u201EUm\xF3w\u201D pozostaje zablokowany.</p>':"");var Dj=p.querySelector("#tzWlbSave"),Dk=p.querySelector("#tzWlbSave2");Dj&&(Dj.disabled=saving||!!Dh),Dk&&(Dk.disabled=saving||!!Dh)}_(),z&&z.addEventListener("input",_);for(var N=p.querySelectorAll("#tzWlbInt [data-int]"),m=0;m<N.length;m+=1)(function(S){S.addEventListener("click",function(){l=parseInt(S.getAttribute("data-int"),10)||15;for(var j=0;j<N.length;j+=1)N[j].classList.toggle("is-on",N[j]===S);_()})})(N[m]);var L=p.querySelector("#tzWlbPendChk"),D=p.querySelector("#tzWlbPendWrap");L.addEventListener("click",function(){d=!d,L.setAttribute("aria-pressed",d?"true":"false"),L.classList.toggle("is-on",d),D.style.display=d?"":"none"});for(var C=p.querySelectorAll("#tzWlbPendDays [data-pd]"),I=0;I<C.length;I+=1)(function(S){S.addEventListener("click",function(){u=parseInt(S.getAttribute("data-pd"),10)||7;for(var j=0;j<C.length;j+=1)C[j].classList.toggle("is-on",C[j]===S)})})(C[I]);
  async function E(){
    if(saving || !batchDraft.current()) return;
    const dateISO=y.value;
    if(!/^\d{4}-\d{2}-\d{2}$/.test(dateISO||"")){
      try{ w.alert("Wybierz dzień."); }catch{}
      return;
    }
    const startTime=z.value||"09:00";
    const interval=l;
    const addReminder=d;
    const reminderDays=u;
    if(Cr(startTime,t.length-1,interval)===null){
      try{ w.alert("Ostatni pacjent nie mieści się w dobie — zmniejsz odstęp lub wybierz wcześniejszą godzinę."); }catch{}
      return;
    }
    saving=true;
    _();
    const reminderFailures=[];
    const reminderFallback="Dodaj przypomnienie o wyniku ręcznie (termin pacjenta → Badanie → „Czekam na wynik”).";
    for(const [index,entry] of t.entries()){
      if (!batchDraft.belongs()) return;
      if(!progress.has(entry.id)) progress.set(entry.id,{booked:false,reminderSaved:false,reminderId:di(),dateISO:dateISO});
      const status=progress.get(entry.id);
      if(!status.booked){
        try{
          // Zapis samego terminu wymaga istniejącej notatki i zachowuje jej treść.
          const result=await e.savePatientNote({id:entry.id,patientId:entry.patientId,dueDateISO:dateISO,
            dueTime:Cr(startTime,index,interval),baseRev:entry.rev,baseUpdatedAtISO:entry.updatedAtISO});
          if(result?.conflict) throw new Error("Wpis zmienił się od otwarcia formularza. Otwórz listę ponownie.");
          status.booked=true;
          status.dateISO=dateISO;
        }catch(error){
          if (!batchDraft.belongs()) return;
          saving=false;
          _();
          G();
          const details=reminderFailures.length
            ? " Ponadto nie udało się założyć przypomnienia „Wynik” dla: "+reminderFailures.join(", ")+" — ponowne „Umów” spróbuje jeszcze raz. Jeśli rezygnujesz, dodaj przypomnienie o wyniku ręcznie (termin pacjenta → Badanie → „Czekam na wynik”)."
            : "";
          try{ w.alert("Nie udało się umówić ("+(entry.patientName||"")+"): "+(error&&error.message||error)+
            " Umówiono "+index+" z "+t.length+" — ponowne „Umów” dokończy bez duplikatów."+details); }catch{}
          return;
        }
      }
      if(addReminder&&!status.reminderSaved){
        if (!batchDraft.belongs()) return;
        const reminder={id:status.reminderId,patientId:entry.patientId,
          title:"Wynik: "+(entry.procedureType||"procedura"),body:"",category:"wynik-badania",
          dueDateISO:Nr(status.dateISO,reminderDays),recheckDays:reminderDays};
        if(entry.patientId===(e.EXTERNAL_PATIENT_ID||"__vilda_external__")) reminder.externalName=entry.patientName||"";
        try{ await e.savePatientNote(reminder); status.reminderSaved=true; }
        catch{ reminderFailures.push(entry.patientName||"(pacjent)"); }
      }
    }
    let cleanupMessage="";
    if (!batchDraft.belongs()) return;
    if(cleanupCandidates.length){
      try{
        const lists=cleanupCandidates.map(function({label,updatedAtISO,scheduleUpdatedAtISO,noteIds}){
          return {label,updatedAtISO,scheduleUpdatedAtISO,noteIds};
        });
        const result=await waitlistStored(e.completeWaitlistBooking({lists,bookedNoteIds:t.map(function(entry){ return entry.id; })}));
        const kept=result.kept.filter(function(list){ return list.reason!=="missing"&&list.reason!=="pending"; });
        if(kept.length){
          cleanupMessage=kept.length===1?"W Terminarzu pozostała lista "+listNames(kept)+".":"W Terminarzu pozostały listy "+listNames(kept)+".";
        }
      }catch{
        cleanupMessage="Nie udało się automatycznie usunąć pustych list.";
      }
    }
    if (!batchDraft.belongs()) return;
    saving=false;
    c.waitlistSel={};
    h();
    G();
    if(reminderFailures.length) try{ w.alert("Umówiono, ale nie udało się założyć przypomnienia „Wynik” dla: "+reminderFailures.join(", ")+". "+reminderFallback); }catch{}
    if(cleanupMessage) try{ w.alert("Terminy zapisano. "+cleanupMessage+" Puste listy możesz usunąć przyciskiem „Usuń listę”."); }catch{}
  }
  p.querySelector("#tzWlbSave").addEventListener("click",E),p.querySelector("#tzWlbSave2").addEventListener("click",E)}function po(){var t=c.view==="month"?"Poprzedni miesi\u0105c":c.view==="week"?"Poprzedni tydzie\u0144":"Poprzedni dzie\u0144",e=c.view==="month"?"Nast\u0119pny miesi\u0105c":c.view==="week"?"Nast\u0119pny tydzie\u0144":"Nast\u0119pny dzie\u0144";return'<h1 class="tz-sr">Terminarz kliniczny</h1><div class="tz-topbar"><div class="tz-nav">'+(c.view==="waitlist"||c.view==="stats"?"":'<button type="button" id="tzPrev" aria-label="'+t+'">\u2039</button><button type="button" id="tzNext" aria-label="'+e+'">\u203A</button><button type="button" id="tzToday">Dzi\u015B</button>')+'<span class="tz-title">'+b(io())+'</span></div><span class="tz-topbar__sp"></span><button type="button" id="tzSearchBtn" class="tz-search-btn" aria-label="Szukaj w terminarzu"'+(c.searchOpen?' data-on="1"':"")+'><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"></circle><path d="m21 21-4.3-4.3"></path></svg></button><button type="button" id="tzTodayM" class="tz-today-m">Dzi\u015B</button><div class="tz-switch" role="tablist" aria-label="Widok terminarza"><button type="button" data-view="month" class="'+(c.view==="month"?"is-active":"")+'">Miesi\u0105c</button><button type="button" data-view="week" class="'+(c.view==="week"?"is-active":"")+'">Tydzie\u0144</button><button type="button" data-view="day" class="'+(c.view==="day"?"is-active":"")+'">Dzie\u0144</button><button type="button" data-view="waitlist" class="tz-switch__wait '+(c.view==="waitlist"?"is-active":"")+'">Lista oczekuj\u0105cych</button><button type="button" data-view="stats" class="tz-switch__stats '+(c.view==="stats"?"is-active":"")+'">Statystyki</button></div><button type="button" id="tzPrintBtn" class="tz-print-btn" aria-label="Drukuj list\u0119 wizyt" title="Drukuj list\u0119 wizyt"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9V2h12v7"></path><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"></path><path d="M6 14h12v8H6z"></path></svg></button><button type="button" id="tzAddBtn" class="tz-add-btn"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 2v4M16 2v4M3 10h13"></path><path d="M21 13V7a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h7"></path><path d="M16 19h6M19 16v6"></path></svg>Dodaj termin</button></div>'+(c.searchOpen?'<div class="tz-searchbar"><input type="text" id="tzSearchInput" autocomplete="off" placeholder="Szukaj: pacjent, osoba, tytu\u0142\u2026" value="'+b(c.searchQ)+'"><button type="button" id="tzSearchClear" aria-label="Zamknij wyszukiwanie">\xD7</button></div>':"")}function uo(){return c.searchOpen&&c.searchQ.trim().length>=2}function Ot(t){t=String(t||"").toLowerCase();try{t=t.normalize("NFD").replace(/[\u0300-\u036f]/g,"")}catch{}return t.replace(/ł/g,"l")}function Pt(t){return Ot(t).replace(/\s+/g," ").trim()}function ui(t){var e="";if(t&&t.dateISO){var a=String(t.dateISO).split("-");e=a.length===3?a[2]+"."+a[1]+"."+a[0]:String(t.dateISO)}return t&&t.time&&(e+=(e?", ":"")+"godz. "+t.time),e}function Fr(t,Dg){var e=H(Dg||Q()),a=H(t),i=Math.round((a-e)/864e5);if(i===0)return"dzi\u015B";if(i===1)return"jutro";if(i===-1)return"wczoraj";var r=Math.abs(i),Fu=Math.max(1,Math.round(r/30.44)),Fv=Math.max(1,Math.round(r/365.25)),n=r<=13?r+" dni":r<=34?Math.round(r/7)+" tyg.":r<=349?(Fu===1?"miesi\u0105c":Fu+" mies."):(Fv===1?"rok":Fv+" "+ae(Fv,"rok","lata","lat"));return i>0?"za "+n:n+" temu"}function fo(t){var e=H(t),a=ue[(e.getDay()+6)%7],i=Vt(t);return'<div class="tz-dhead">'+b(a+", "+e.getDate()+" "+It[e.getMonth()]+" "+e.getFullYear())+' <span class="tz-dhead__rel">\xB7 '+b(Fr(t))+"</span>"+(i?' <span class="tz-holiday-inline">\xB7 '+b(i)+"</span>":"")+"</div>"}function mo(t){var e=c.searchTlEvents||[],a='<div class="tz-day-panel" id="tzSearchResults"><div class="tz-tlhead"><span class="tz-card__ava">'+b(za(c.searchTlName))+'</span><span class="tz-tlhead__name">'+b(c.searchTlName||"")+'</span><button type="button" class="tz-card__open" data-open-patient="'+b(c.searchTlPid)+'" data-focus-note="">Karta pacjenta</button><button type="button" id="tzTlClose" aria-label="Zamknij o\u015B czasu">\xD7</button></div>';if(!e.length)return a+='<div class="tz-empty">Brak wydarze\u0144 w terminarzu dla tego pacjenta. Dodaj termin przyciskiem \u201E+ Nowy termin\u201D.</div></div>',a;var i=Q(),r=e.slice().sort(function(u,p){return(pt(u)||"")<(pt(p)||"")?-1:1});a+='<div class="tz-tl">';for(var n=!1,o=0;o<r.length;o+=1){var s=r[o],l=pt(s);!n&&l>=i&&(a+='<div class="tz-tl__today"><span>DZI\u015A</span></div>',n=!0),t[s.id]=s;var d=ft(s);a+='<div class="tz-tl__item '+(Dt[s.category]||"")+'" data-goto-day="'+b(l)+'"><span class="tz-tl__dot '+(d?"is-done-dot":Dt[s.category]||"")+'"></span><div class="tz-tl__meta">'+b(Ct(l))+(s.dueTime?" "+b(s.dueTime):"")+" \xB7 "+b(d?ze(s):Fr(l))+'</div><div class="tz-tl__title'+he(s)+'">'+b(s.title||s.body||vt(s))+' <span class="tz-badge">'+b(zt[s.category]||s.category||"")+"</span></div></div>"}return n||(a+='<div class="tz-tl__today"><span>DZI\u015A</span></div>'),a+="</div></div>",a}function Ir(t){if(c.searchTlPid)return mo(t);var e=c.searchResults||[],a=c.searchQ.trim(),i='<div class="tz-day-panel" id="tzSearchResults">';if(a.length<2)return i+='<div class="tz-empty">Wpisz co najmniej 2 znaki, aby przeszuka\u0107 terminarz (pacjent, osoba, tytu\u0142, tre\u015B\u0107).</div></div>',i;if(c.searchSelPid?(i+='<div class="tz-sugg is-sel"><span class="tz-card__ava">'+b(za(c.searchSelName))+'</span><span class="tz-sugg__name">'+b(c.searchSelName||"")+'</span><span class="tz-sugg__sub">tylko wyniki tego pacjenta</span><span class="tz-sugg__sp"></span><button type="button" class="tz-sugg__btn" data-timeline-pid="'+b(c.searchSelPid)+'" data-timeline-name="'+b(c.searchSelName||"")+'">O\u015B czasu \u2192</button><button type="button" class="tz-sugg__btn" data-clear-sel="1" aria-label="Poka\u017C wszystkie wyniki">\xD7</button></div>',e=e.filter(function(d){return d.patientId===c.searchSelPid})):(c.searchPatients||[]).forEach(function(d){i+='<div class="tz-sugg" data-select-pid="'+b(d.patientId)+'" data-select-name="'+b(d.name)+'" role="button" tabindex="0"><span class="tz-card__ava">'+b(za(d.name))+'</span><span class="tz-sugg__name">'+b(d.name)+'</span><span class="tz-sugg__sub">pacjent w bazie</span><span class="tz-sugg__sp"></span><button type="button" class="tz-sugg__btn" data-timeline-pid="'+b(d.patientId)+'" data-timeline-name="'+b(d.name)+'">O\u015B czasu \u2192</button></div>'}),!e.length)return i+='<div class="tz-empty">'+(c.searchSelPid?"Brak wydarze\u0144 tego pacjenta dla \u201E"+b(a)+"\u201D.":"Brak wydarze\u0144 dla \u201E"+b(a)+"\u201D. Szukamy po pacjencie, osobie spoza bazy, tytule i tre\u015Bci.")+"</div>",i+="</div>",i;var r=Q(),n={},o=[],s=[];e.forEach(function(d){var u=pt(d);n[u]||(n[u]=[],(u>=r?o:s).push(u)),n[u].push(d)}),o.sort(),s.sort(function(d,u){return d<u?1:-1});var l=At();return i+='<div class="tz-sec-h">Wyniki dla \u201E'+b(a)+"\u201D"+(c.searchSelPid?" \u2014 "+b(c.searchSelName||""):"")+" \xB7 "+e.length+"</div>",o.concat(s).forEach(function(d){i+=fo(d),n[d].forEach(function(u){t[u.id]=u,i+=ee(u,{gotoDay:!l,compact:l,metaLine:!0})})}),i+="</div>",i}function bo(t){if(!c.overdue.length)return"";var e='<div class="tz-overdue" id="tzOverdue"><div class="tz-overdue__head" id="tzOverdueHead"><span>\u26A0 Zaleg\u0142e: '+c.overdue.length+" "+ha(c.overdue.length)+'</span><span>\u25BE</span></div><div class="tz-overdue__list">';return c.overdue.forEach(function(a){t[a.id]=a,e+=ee(a,{withDate:!0,compact:At(),metaLine:At()})}),e+="</div></div>",e}var fi=!1,Da={iso:null,t:0};function vo(t){if(c.splitISO===t){mi(!0);return}c.splitISO=t,c.selectedISO=t,fi=!0,xt()}function mi(t){if(c.splitISO){var e=g.querySelector(".tz-split");if(!e||!t){c.splitISO=null,e&&xt();return}e.classList.remove("is-open"),setTimeout(function(){c.splitISO=null,xt()},320)}}function ho(t){var e=c.splitISO,a=c.notesByDay[e]||[],i=H(e),r=ue[(i.getDay()+6)%7],n=Vt(e),o=r+", "+i.getDate()+" "+It[i.getMonth()]+" \xB7 "+a.length+" "+ha(a.length),s='<div class="tz-split"><div class="tz-split__inner"><div class="tz-split__head"><span class="tz-split__title">'+b(o)+(n?' \xB7 <span class="tz-holiday-inline">'+b(n)+"</span>":"")+'</span><span class="tz-split__btns"><button type="button" data-add-day="'+b(e)+'">+ Dodaj termin</button><button type="button" id="tzSplitOpenDay" data-day="'+b(e)+'">Widok dnia \u2192</button><button type="button" id="tzSplitClose" aria-label="Zamknij panel dnia">\xD7</button></span></div>';return a.length?a.forEach(function(l){t[l.id]=l,s+=ee(l,{})}):s+='<div class="tz-empty">Brak termin\xF3w tego dnia.</div>',s+="</div></div>",s}function zo(t){var e=Q(),a=H(c.anchorISO),i=a.getMonth(),r=ei(a.getFullYear(),i),n=-1,o='<div class="tz-grid"><div class="tz-grid__head">';ba.forEach(function(X,nt){o+="<div"+(nt>=5?' class="is-wknd"':"")+">"+X+"</div>"}),o+='</div><div class="tz-grid__body">';for(var s=new Date(a.getFullYear(),i,1),l=(s.getDay()+6)%7,d=new Date(a.getFullYear(),i+1,0).getDate(),u=Math.ceil((l+d)/7)*7,p=0;p<u;p+=1){var h=new Date(r.start.getFullYear(),r.start.getMonth(),r.start.getDate()+p),x=R(h),y=h.getMonth()===i,z=(c.notesByDay[x]||[]).filter(function(X){return!me(X)}),v=Vt(x),_=bt[x]||"",N=x===c.splitISO,m=p%7>=5,L=z.some(function(X){return X.category==="duty"}),D="tz-cell"+(y?"":" is-other")+(x===e?" is-today":"")+(x===c.selectedISO?" is-selected":"")+(v?" is-holiday":"")+(m?" is-wknd":"")+(L?" is-duty":"")+(N?" is-split":"")+(_?" is-absence":"");if(o+='<div class="'+D+'" data-day="'+x+'"'+(v?' title="'+b(v)+'"':_?' title="'+b(_)+'"':"")+'><span class="tz-cell__num">'+h.getDate()+'</span><button type="button" class="tz-cell__add" data-add-day="'+x+'" aria-label="Dodaj termin '+x+'">+</button>',v&&(o+='<span class="tz-cell__holiday">'+b(v)+"</span>"),_&&(o+='<button type="button" class="tz-abs-lbl" data-abs-day="'+x+'" title="Edytuj lub usu\u0144 nieobecno\u015B\u0107">'+b(_)+"</button>"),z.length){o+='<div class="tz-cell__chips">';for(var C=Math.min(z.length,6),I=0;I<C;I+=1){var E=z[I];t[E.id]=E;var S="";ft(E)&&!fe(E)&&(S=Zt(E)?'<span class="tz-chip__mk tz-chip__mk--x">\u2715</span>':'<span class="tz-chip__mk tz-chip__mk--v">\u2713</span>');var j=vt(E)||zt[E.category]||"";Ji(E)&&vt(E)&&(j=Tn(vt(E))),o+='<span class="tz-chip '+(Dt[E.category]||"")+'">'+S+'<span class="tz-chip__nm">'+b(j)+"</span></span>"}o+="</div>",o+='<div class="tz-cell__foot"><span class="tz-cell__dots">';for(var A=0;A<Math.min(z.length,4);A+=1)o+='<span class="tz-dot '+(Dt[z[A].category]||"")+he(z[A])+'"></span>';if(o+="</span>",z.length>C){var $=z.slice(C).map(function(X){return t[X.id]=X,X.id}).join(",");o+='<span class="tz-chip--more" data-more-ids="'+b($)+'">+'+(z.length-C)+" wi\u0119cej</span>"}o+="</div>"}o+="</div>",N&&(n=p-p%7+6),n===p&&c.splitISO&&(o+=ho(t))}o+="</div></div>";var et=Q(),Z=c.selectedISO||et,W=c.notesByDay[Z]||[],K=Vt(Z);return o+='<div class="tz-day-panel"><h2><span>'+b(Ct(Z))+(Z===et?" (dzi\u015B)":"")+(K?' \xB7 <span class="tz-holiday-inline">'+b(K)+"</span>":"")+'</span><span style="display:flex;gap:6px;flex-wrap:wrap;"><button type="button" data-add-day="'+b(Z)+'">+ Dodaj termin</button><button type="button" id="tzOpenDayView" data-day="'+b(Z)+'">Otw\xF3rz widok dnia \u2192</button></span></h2>',W.length?W.forEach(function(X){t[X.id]=X,o+=ee(X,{compact:At(),metaLine:!1})}):o+='<div class="tz-empty">Brak termin\xF3w tego dnia. Dodaj \u201Efollow-up" z karty pacjenta (Notatki \u2192 termin).</div>',o+="</div>",o}function Pr(){for(var t=Jt(c.anchorISO),e=[],a=0;a<7;a+=1)e.push(new Date(t.start.getFullYear(),t.start.getMonth(),t.start.getDate()+a));return e}function go(t){var e=Q(),a=Pr(),i=a.map(function(y){return R(y)}),r=i.map(function(y){return(c.notesByDay[y]||[]).some(function(z){return z.category==="duty"})}),n=[];i.forEach(function(y){(c.notesByDay[y]||[]).forEach(function(z){z.dueTime&&n.push(z)})});var o=yr(n);function s(y){var z=String(y||"").trim().split(/\s+/);return z.length<2?z[0]||"":z[0]+" "+z[1].charAt(0)+"."}var l='<div class="tz-wx" data-days="'+i.join(",")+'">';function d(y){return y>=5?" is-wknd":""}l+='<div class="tz-wx__row tz-wx__head"><span class="tz-wx__hh"></span>',a.forEach(function(y,z){var v=i[z],_=Vt(v),N=bt[v]||"";l+='<div class="tz-wx__dh'+d(z)+(r[z]?" is-duty":"")+(v===e?" is-today":"")+(_?" is-holiday":"")+'" data-goto-day="'+v+'"'+(_?' title="'+b(_)+'"':bt[v]?' title="'+b(bt[v])+'"':"")+">"+ba[z]+' <span class="tz-wcol__num">'+y.getDate()+"</span>"+(N?'<button type="button" class="tz-wcol__abs" data-abs-day="'+v+'" title="Edytuj lub usu\u0144 nieobecno\u015B\u0107">'+b(N)+"</button>":"")+'<button type="button" class="tz-wcol__add" data-add-day="'+v+'" aria-label="Dodaj termin '+v+'">+</button></div>'}),l+="</div>",l+='<div class="tz-wx__row tz-wx__all"><span class="tz-wx__hh">ca\u0142y dzie\u0144</span>',i.forEach(function(y,z){l+='<div class="tz-wx__cell tz-wx__cell--all'+d(z)+(r[z]?" is-duty":"")+(bt[y]?" is-absence":"")+'" data-add-day="'+y+'">',(c.notesByDay[y]||[]).forEach(function(v){v.dueTime||me(v)||(t[v.id]=v,l+='<div class="tz-wb tz-wb--all '+(Dt[v.category]||"")+he(v)+'" data-note-id="'+b(v.id)+'">'+b(s(vt(v)))+" \xB7 "+b(v.title||"")+"</div>")}),Fg(y).forEach(function(v){t[v.note.id]=v.note,l+='<div class="tz-wb tz-wb--all tz-wb--tail '+(Dt[v.note.category]||"")+'" data-note-id="'+b(v.note.id)+'" title="Wydarzenie z poprzedniego dnia">\u{1F319} z wczoraj \xB7 do '+b(Ft(v.endMin))+"</div>"}),l+="</div>"}),l+="</div>",l+='<div class="tz-wx__bodyrel" data-start-min="'+o.startMin+'">',l+='<div class="tz-now" aria-hidden="true"><span class="tz-now__line"></span><span class="tz-now__lbl"></span><span class="tz-now__dot"></span></div>';for(var u=o.startMin;u<o.endMin;u+=30){var p=Ft(u),h=u%60===0;l+='<div class="tz-wx__row'+(h?" is-full-hour":"")+'"><span class="tz-wx__hh'+(h?"":" is-half")+'">'+p+"</span>",i.forEach(function(y,z){l+='<button type="button" class="tz-wx__cell tz-wb-free'+d(z)+(r[z]?" is-duty":"")+(bt[y]?" is-absence":"")+'" data-add-day="'+y+'" data-add-time="'+p+'" aria-label="Dodaj termin '+y+" "+p+'"></button>'}),l+="</div>"}var x=3;return i.forEach(function(y,z){var v=(c.notesByDay[y]||[]).filter(function(E){return!!E.dueTime}).map(function(E){var S=yt(E.dueTime);return{n:E,s:S,e:S+(E.durationMin>0?Number(E.durationMin):30)}}).sort(function(E,S){return E.s-S.s||E.e-S.e}),_="left:calc(56px + (100% - 56px)*"+(z/7).toFixed(5)+" + 2px);",N="width:calc((100% - 56px)*"+(1/7).toFixed(5)+" - 5px);";v.forEach(function(E){if(E.n.category==="duty"){E.band=!0;return}var S=1/0;v.forEach(function(j){if(j!==E&&j.s<E.e&&j.e>E.s){var A=j.e-j.s;A<S&&(S=A)}}),E.band=S!==1/0&&E.e-E.s>=x*S});var m=v.filter(function(E){return E.band}),L=v.filter(function(E){return!E.band});m.forEach(function(E){var S=E.n;t[S.id]=S;var j=(E.s-o.startMin)*gt()+1,A=Math.max((Fd(E.e)-E.s)*gt()-2,18),$=[];L.forEach(function(st){st.s<E.e&&st.e>E.s&&$.push([Math.max(st.s,E.s),Math.min(st.e,E.e)])}),$.sort(function(st,Wt){return st[0]-Wt[0]});var et=[],Z=E.s;$.forEach(function(st){st[0]>Z&&et.push([Z,st[0]]),st[1]>Z&&(Z=st[1])}),Z<E.e&&et.push([Z,E.e]);var W=null;et.forEach(function(st){(!W||st[1]-st[0]>W[1]-W[0])&&(W=st)});var K=W?(W[1]-W[0])*gt()-2:0,X=K>=42?3:K>=30?2:1,nt=X===3?42:X===2?30:16,mt=W&&K>=16?(W[0]-E.s)*gt():0;mt+nt>A&&(mt=Math.max(0,A-nt));var kt=tr(S,E.e,X);l+='<div class="tz-wb tz-wb--band '+(Dt[S.category]||"")+Qi(S)+'" style="top:'+j+"px;height:"+A+"px;"+_+N+"padding-top:"+(mt+3)+'px;" data-note-id="'+b(S.id)+'">'+kt+"</div>"});var D=[],C=[];function I(){var E=C.length;D.forEach(function(S){S.lanes=E}),D=[],C=[]}L.forEach(function(E){var S=C.length?Math.max.apply(null,C):0;D.length&&E.s>=S&&I();for(var j=-1,A=0;A<C.length;A+=1)if(C[A]<=E.s){j=A;break}j<0&&(j=C.length,C.push(0)),C[j]=E.e,E.lane=j,D.push(E)}),I(),L.forEach(function(E){var S=E.n;t[S.id]=S;var j=(E.s-o.startMin)*gt()+1,A=Math.max((Fd(E.e)-E.s)*gt()-2,14),$=m.some(function(mt){return mt.s<E.e&&mt.e>E.s}),et=$?.9:1,Z=et/(7*E.lanes),W=z/7+E.lane*Z,K="top:"+j+"px;height:"+A+"px;left:calc(56px + (100% - 56px)*"+W.toFixed(5)+" + 2px);width:calc((100% - 56px)*"+Z.toFixed(5)+" - 5px);",X=A>=42?3:A>=28?2:1,nt=tr(S,E.e,X);l+='<div class="tz-wb tz-wb--ov'+(X===1?" is-min":"")+" "+(Dt[S.category]||"")+Qi(S)+'" style="'+K+'" data-note-id="'+b(S.id)+'">'+nt+"</div>"})}),l+="</div>",l+="</div>",l}function yo(t){var e=Q(),a='<div class="tz-agenda">';return Pr().forEach(function(i,r){var n=R(i),o=(c.notesByDay[n]||[]).filter(function(h){return!me(h)}),s=Vt(n),l=bt[n]||"",d=ue[r]+" "+i.getDate()+"."+be(i.getMonth()+1),u='<button type="button" class="tz-agenda__add" data-add-day="'+n+'" aria-label="Dodaj termin '+n+'">+</button>',p=(n===e?" is-today":"")+(r>=5?" is-wknd":"")+(s?" is-holiday":"")+(l?" is-absence":"");if(!o.length){a+='<div class="tz-agenda__day is-empty'+p+'"><span class="tz-agenda__emptylbl">'+b(d)+(n===e?" (dzi\u015B)":"")+(l?' \xB7 <span style="color:#5F6B70;font-weight:600;">'+b(l)+"</span> \u2014 niedost\u0119pny":s?' \xB7 <span class="tz-holiday-inline">'+b(s)+"</span> \u2014 wolne":" \u2014 wolne")+"</span>"+u+"</div>";return}a+='<div class="tz-agenda__day'+p+'"><div class="tz-agenda__dayh">'+(n===e?'<span class="tz-badge--today">dzi\u015B</span>':"")+"<span>"+b(d)+"</span>"+(l?'<span style="color:#5F6B70;font-weight:600;font-size:0.76rem;">\xB7 '+b(l)+"</span>":"")+(s?'<span class="tz-holiday-inline">\xB7 '+b(s)+"</span>":"")+'<span style="color:#9aa8aa;font-weight:400;font-size:0.76rem;">\xB7 '+o.length+"</span>"+u+"</div>",o.forEach(function(h){t[h.id]=h,a+=ee(h,{compact:At(),metaLine:!1})}),a+="</div>"}),a+="</div>",a}function Ar(){var t=c.anchorISO,e=(c.notesByDay[t]||[]).filter(function(n){return!me(n)}),a=[],i=[];e.forEach(function(n){(ft(n)?i:a).push(n)});var r=t===Q()?c.overdue:[];return{pending:a,done:i,overdue:r}}function jr(){var t="",e=Vt(c.anchorISO);e&&(t+='<div class="tz-holiday-line">\u2605 '+b(e)+" \u2014 dzie\u0144 ustawowo wolny od pracy</div>");var a=bt[c.anchorISO];return a&&(t+='<div class="tz-abs-banner"><span>\u{1F334} '+b(a)+" \u2014 niedost\u0119pny</span></div>"),t}function xo(t,e,a){a=a||3;var i=t.map(function(p){var h=yt(p.dueTime);return{n:p,s:h,e:h+(p.durationMin>0?Number(p.durationMin):30)}}).sort(function(p,h){return p.s-h.s||p.e-h.e}),r=[],n=[];i.forEach(function(p){(p.n.category==="duty"?r:n).push(p)});var o=[],s=[],l=[],d=[];function u(){if(!l.length){d=[];return}var p=d.length;if(p>a)TzSelectedLanes(l,a);if(p<=a)l.forEach(function(_){o.push({n:_.n,s:_.s,e:_.e,lane:_.lane,lanes:p})});else{var h=a-1,x=[],y=[];l.forEach(function(_){(_.lane<h?x:y).push(_)}),x.forEach(function(_){o.push({n:_.n,s:_.s,e:_.e,lane:_.lane,lanes:a})});var z=1/0,v=-1/0;y.forEach(function(_){_.s<z&&(z=_.s),_.e>v&&(v=_.e)}),y.sort(function(_,N){return _.s-N.s||_.e-N.e}),s.push({s:z,e:v,lane:h,lanes:a,items:y.map(function(_){return _.n})})}l=[],d=[]}return n.forEach(function(p){var h=d.length?Math.max.apply(null,d):0;l.length&&p.s>=h&&u();for(var x=-1,y=0;y<d.length;y+=1)if(d[y]<=p.s){x=y;break}x<0&&(x=d.length,d.push(0)),d[x]=p.e,p.lane=x,l.push(p)}),u(),{bands:r,cols:o,pills:s}}function qr(t,e,a){var i=ft(t);if(a){var r=Ne(t)||t.dueTime||"";return'<div class="tz-hcard__main"><div class="tz-hcard__nm">'+b(vt(t))+"</div>"+(e>=34&&r?'<div class="tz-hcard__tt">'+b(r)+(i?" \xB7 "+b(ze(t)):"")+"</div>":"")+"</div>"}var n="";if(e>=46){var o=[];t.title&&o.push(b(t.title)),i&&o.push(ze(t)),o.length&&(n='<div class="tz-hcard__tt">'+o.join(" \xB7 ")+"</div>")}return'<div class="tz-hcard__main"><div class="tz-hcard__nm">'+b(Ne(t)||t.dueTime)+" \xB7 "+b(vt(t))+qn(t)+"</div>"+n+"</div>"}function Tr(t,e,a,i){for(var r=i.gut,n=i.wide?"tz-hcard--wide ":"",o=yr(t),s='<div class="tz-hours tz-hours--prop"><div class="tz-dxrel">',l=o.startMin;l<o.endMin;l+=30){var d=Ft(l);s+='<div class="tz-hslot tz-hslot--grid'+(l%60===0?" is-full":"")+'"><span class="tz-hh">'+d+'</span><button type="button" class="tz-hfree" data-add-day="'+b(a)+'" data-add-time="'+d+'" aria-label="Dodaj termin '+d+'"></button></div>'}function u(h,x){var y=1/x;return"left:calc("+r+"px + (100% - "+(r+2)+"px)*"+(h*y).toFixed(5)+");width:calc((100% - "+(r+2)+"px)*"+y.toFixed(5)+" - 4px);"}var p=xo(t,o,3);return p.bands.forEach(function(h){var x=h.n;e[x.id]=x;var y=(h.s-o.startMin)*gt()+1,z=Math.max((Fd(h.e)-h.s)*gt()-2,18);s+='<div class="tz-hcard '+n+"tz-hcard--abs tz-hcard--band "+(Dt[x.category]||"")+he(x)+'" style="top:'+y+"px;height:"+z+"px;left:"+r+'px;right:2px;" data-note-id="'+b(x.id)+'">'+qr(x,z)+"</div>"}),p.cols.forEach(function(h){var x=h.n;e[x.id]=x;var y=(h.s-o.startMin)*gt()+1,z=Math.max((Fd(h.e)-h.s)*gt()-2,26);s+='<div class="tz-hcard '+n+"tz-hcard--abs "+(Dt[x.category]||"")+he(x)+'" style="top:'+y+"px;height:"+z+"px;"+u(h.lane,h.lanes)+'" data-note-id="'+b(x.id)+'">'+qr(x,z,h.lanes>1)+"</div>"}),p.pills.forEach(function(h){var x=(h.s-o.startMin)*gt()+1,y=Math.max((Fd(h.e)-h.s)*gt()-2,26),z=h.items.map(function(v){return e[v.id]=v,v.id}).join(",");s+='<button type="button" class="tz-daymore" style="top:'+x+"px;height:"+y+"px;"+u(h.lane,h.lanes)+'" data-more-ids="'+b(z)+'">+'+h.items.length+'<span class="tz-daymore__lbl"> wi\u0119cej</span></button>'}),s+="</div></div>",s}function wo(t){var e=Ar(),a=c.anchorISO,i=jr()+'<div class="tz-day-panel">';e.overdue.length&&(i+='<div class="tz-sec-h is-overdue">Zaleg\u0142e \xB7 '+e.overdue.length+"</div>",e.overdue.forEach(function(l){t[l.id]=l,i+=ee(l,{withDate:!0,overdue:!0,compact:!0,metaLine:!0})}));var r=e.pending.concat(e.done),n=r.filter(function(l){return!!l.dueTime}),o=r.filter(function(l){return!l.dueTime});var Fk=Fg(a);Fk.length&&(i+='<div class="tz-sec-h">Z poprzedniego dnia</div>',Fk.forEach(function(l){t[l.note.id]=l.note,i+='<div class="tz-tail-row '+(Dt[l.note.category]||"")+'" data-note-id="'+b(l.note.id)+'">\u{1F319} '+b(vt(l.note))+' \xB7 '+b(zt[l.note.category]||"")+' do '+b(Ft(l.endMin))+"</div>"}));if(o.length){var s=o.map(function(l){return vt(l)}).join(" \xB7 ");i+='<div class="tz-allday-sent" aria-hidden="true"></div><div class="tz-allday-stick" data-multi="'+(o.length>1?"1":"0")+'"><div class="tz-sec-h">Ca\u0142y dzie\u0144 \xB7 '+o.length+'<span class="tz-allday-mini">\u2014 '+b(s)+'</span></div><div class="tz-allday-rows"><div class="tz-allday-rows-in">',o.forEach(function(l){t[l.id]=l,i+=ee(l,{compact:!0,metaLine:!0,dnd:!0})}),i+="</div></div></div>"}return!n.length&&!o.length&&(i+='<div class="tz-empty">Brak termin\xF3w. Dodaj \u201Efollow-up" z karty pacjenta (\u{1F514} Przypomnij) albo tapnij wolny slot poni\u017Cej.</div>'),i+='<div class="tz-sec-h">Plan dnia</div>'+Tr(n,t,a,{gut:52,wide:!1}),i}function _o(t){var e=Ar(),a=c.anchorISO,i=jr()+'<div class="tz-day-panel">';e.overdue.length&&(i+='<div class="tz-sec-h is-overdue">Zaleg\u0142e \xB7 '+e.overdue.length+"</div>",e.overdue.forEach(function(d){t[d.id]=d,i+=ee(d,{withDate:!0,overdue:!0})}));var r=e.pending.concat(e.done),n=r.filter(function(d){return!!d.dueTime}),o=r.filter(function(d){return!d.dueTime});function s(d){t[d.id]=d;var u=ft(d),p=[];return p.push(zt[d.category]||d.category||""),d.durationMin&&!d.dueTime&&p.push(Ne(d)),d.isExternal&&p.push("spoza bazy"),u&&p.push(ze(d)),'<span class="tz-hcard__nm">'+(d.dueTime?b(Ne(d)||d.dueTime)+" \xB7 ":"")+b(vt(d))+'</span><span class="tz-hcard__tt">'+(d.title?b(d.title)+" \xB7 ":"")+b(p.join(" \xB7 "))+'</span><div class="tz-actions">'+(fe(d)?"":u?'<button type="button" data-act="undone">\u21BA Cofnij</button>':'<button type="button" class="tz-done-btn" data-act="done">\u2713 Wykonane</button>'+(ga(d)?'<button type="button" class="tz-noshow-btn" data-act="noshow">\u{1F6AB} Nie zg\u0142osi\u0142 si\u0119</button>':'<button type="button" data-act="postpone">\u21BB Prze\u0142\xF3\u017C</button>'))+'<button type="button" data-act="edit">\u270E Edytuj</button>'+(d.isExternal||d.isActivity?"":'<button type="button" class="tz-card__open" data-open-patient="'+b(d.patientId)+'" data-focus-note="'+b(d.id)+'">Karta pacjenta</button>')+'<button type="button" class="tz-del-btn" data-act="del" aria-label="Usu\u0144 wpis">\u{1F5D1}</button></div>'}function l(d){var u=ft(d);return'<div class="tz-hcard tz-hcard--wide'+he(d)+" "+(Dt[d.category]||"")+'" data-note-id="'+b(d.id)+'">'+s(d)+"</div>"}var Fq=Fg(a);return Fq.length&&(i+='<div class="tz-sec-h">Z poprzedniego dnia</div>',Fq.forEach(function(d){t[d.note.id]=d.note,i+='<div class="tz-tail-row '+(Dt[d.note.category]||"")+'" data-note-id="'+b(d.note.id)+'">\u{1F319} '+b(vt(d.note))+' \xB7 '+b(zt[d.note.category]||"")+' do '+b(Ft(d.endMin))+"</div>"})),o.length&&(i+='<div class="tz-sec-h">Ca\u0142y dzie\u0144 \xB7 '+o.length+"</div>",o.forEach(function(d){i+='<div class="tz-hslot"><span class="tz-hh"></span>'+l(d)+"</div>"})),!n.length&&!o.length&&(i+='<div class="tz-empty">Brak termin\xF3w tego dnia. Dodaj \u201Efollow-up" z karty pacjenta (\u{1F514} Przypomnij) albo kliknij wolny slot poni\u017Cej.</div>'),i+='<div class="tz-sec-h">Plan dnia</div>'+Tr(n,t,a,{gut:56,wide:!0}),i+="</div>",i}var ko=["","#E6F2FB","#C2E0F4","#93C8EB","#5EA8DD","#3387CB","#1A66A8","#0B4E7E"];function Eo(t){return ko[Math.min(t,7)]||""}function So(){var t=H(c.anchorISO),e=t.getFullYear(),a=t.getMonth(),i=new Date(e,a,1),r=(i.getDay()+6)%7,n=new Date(e,a+1,0).getDate(),o=Math.ceil((r+n)/7),s=Q(),l='<div class="tz-mm"><div class="tz-mm__hd"><b>'+b(ma[a]+" "+e)+'</b><span class="tz-mm__nav"><button type="button" data-mini-month="-1" aria-label="Poprzedni miesi\u0105c">\u2039</button><button type="button" data-mini-month="1" aria-label="Nast\u0119pny miesi\u0105c">\u203A</button></span></div><div class="tz-mm__grid">';ba.forEach(function(L,D){l+='<div class="tz-mm__wd'+(D>=5?" is-wknd":"")+'">'+L+"</div>"});for(var d=0;d<o*7;d+=1){var u=new Date(e,a,1-r+d),p=R(u),h=u.getMonth()===a,x=d%7>=5,y=typeof c.monthCounts[p]=="number"?c.monthCounts[p]:(c.notesByDay[p]||[]).length,z=Eo(y),v=y>=5,_="tz-mm__d"+(h?"":" is-other")+(x?" is-wknd":"")+(v?" is-hot":"")+(p===s?" is-today":"")+(p===c.anchorISO?" is-anchor":""),N=z?' style="background:'+z+' !important"':"",m=y?' title="'+y+" "+ha(y)+'"':"";l+='<button type="button" class="'+_+'"'+N+m+' data-goto-day="'+p+'">'+u.getDate()+"</button>"}return l+='</div><div class="tz-mm__legend"><span class="lbl">mniej</span><span class="sw"><i style="background:#E6F2FB"></i><i style="background:#C2E0F4"></i><i style="background:#93C8EB"></i><i style="background:#5EA8DD"></i><i style="background:#3387CB"></i><i style="background:#1A66A8"></i><i style="background:#0B4E7E"></i></span><span class="lbl">wi\u0119cej wizyt</span></div>',l+="</div>",l}var Mr="vilda-tz-print-prefs-v1";function Do(){var t={mode:"visits",range:"day",layout:"A",cols:{check:!0,time:!0,patient:!0,cat:!0,status:!0,note:!1},catsVisits:{followup:!0,observation:!0,treatment:!0,"wynik-badania":!0,procedura:!0,activity:!1},anon:!1,waitList:"all",waitCols:{wait:!0,term:!0,check:!0,result:!1,urgent:!1},headers:[],header:""};try{var e=w.localStorage&&w.localStorage.getItem(Mr);if(e){var a=JSON.parse(e);a&&typeof a=="object"&&((a.mode==="visits"||a.mode==="wait")&&(t.mode=a.mode),a.layout&&(t.layout=a.layout),a.cols&&(t.cols=Object.assign(t.cols,a.cols)),a.catsVisits&&(t.catsVisits=Object.assign(t.catsVisits,a.catsVisits)),typeof a.anon=="boolean"&&(t.anon=a.anon),a.waitCols&&(t.waitCols=Object.assign(t.waitCols,a.waitCols)),Array.isArray(a.headers)&&(t.headers=a.headers),typeof a.header=="string"&&(t.header=a.header))}}catch{}return t}function No(t){try{w.localStorage&&w.localStorage.setItem(Mr,JSON.stringify(t))}catch{}}function Na(t){var e=String(t??"").replace(/\s*\(ur\.[^)]*\)\s*/g," ").trim();return e?e.split(/\s+/).filter(Boolean).map(function(a){var i=a.match(/[A-Za-zÀ-ÿĄĆĘŁŃÓŚŹŻąćęłńóśźż]/);return((i?i[0]:a.charAt(0))||"").toUpperCase()+"."}).join(""):""}function bi(t){return t.dueTime?t.durationMin?b(t.dueTime)+"\u2013"+b(Dc(t.dueTime,t.durationMin)):b(t.dueTime):"ca\u0142y dzie\u0144"}function vi(t){return ft(t)?Zt(t)?'<span style="color:#b42318;">\u2717 nie zg\u0142osi\u0142 si\u0119</span>':'<span style="color:#1a7f37;">\u2713 wykonana</span>':'<span style="color:#888;">\u2014</span>'}function Br(t){var e=H(c.anchorISO);if(t==="week"){var a=Jt(c.anchorISO),i=a.start,r=a.end;return i.getMonth()===r.getMonth()?i.getDate()+"\u2013"+r.getDate()+" "+It[r.getMonth()]+" "+r.getFullYear():i.getDate()+" "+It[i.getMonth()]+" \u2013 "+r.getDate()+" "+It[r.getMonth()]+" "+r.getFullYear()}return t==="month"?ma[e.getMonth()]+" "+e.getFullYear():ue[(e.getDay()+6)%7]+", "+e.getDate()+" "+It[e.getMonth()]+" "+e.getFullYear()}function hi(t){var e=H(t);return ue[(e.getDay()+6)%7]+" "+e.getDate()+"."+be(e.getMonth()+1)}function Or(t,e,a,i){var r=t.cols;function n(y){if(va(y.category))return b((y.patientName||"").trim()||zt[y.category]||"Zaj\u0119cie");var z=vt(y)||"";return b(t.anon?Na(z):z)}var o="@page{margin:14mm;}*{box-sizing:border-box;}body{font-family:Arial,Helvetica,sans-serif;color:#111;font-size:12px;margin:0;}@media screen{html{background:#e9eef0;}body{width:794px;margin:0 auto;background:#fff;padding:38px 46px;box-shadow:0 1px 8px rgba(0,0,0,.16);}}.hdr{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:2px solid #111;padding-bottom:6px;margin:0 0 12px;}.hdr h1{font-size:16px;margin:0;font-weight:700;}.hdr .sub{font-size:11px;color:#555;margin-top:2px;}.hdr .cnt{font-size:11px;color:#555;}table{width:100%;border-collapse:collapse;}th{text-align:left;font-size:11px;color:#555;border-bottom:1px solid #999;padding:4px 6px;}td{padding:5px 6px;border-bottom:1px solid #e5e5e5;font-size:12px;vertical-align:top;}.chk{display:inline-block;width:13px;height:13px;border:1px solid #888;}.dayh{font-size:12px;font-weight:700;color:#0e6e57;text-transform:uppercase;letter-spacing:.04em;border-bottom:1px solid #bcd;padding:8px 2px 3px;margin:0;}.dayh.first{padding-top:0;}.ag{display:flex;align-items:center;gap:12px;padding:9px 2px;border-bottom:1px solid #eee;}.ag .bchk{width:18px;height:18px;border:1.5px solid #555;border-radius:3px;flex:0 0 auto;}.ag .btime{font-size:13px;font-weight:700;width:96px;flex:0 0 auto;}.ag .bnm{font-size:14px;font-weight:600;}.ag .bsub{font-size:11px;color:#555;}.ag .bst{margin-left:auto;font-size:11px;white-space:nowrap;}.mn{display:flex;gap:10px;font-size:12px;padding:3px 2px;align-items:baseline;}.mn .mt{color:#555;width:96px;flex:0 0 auto;}.mn .mnm{flex:1;}.mn .mc{color:#777;}.mn .mst{flex:0 0 auto;}.empty{font-size:12px;color:#888;padding:8px 2px;}",s='<div class="hdr"><div><h1>'+(t.header?b(t.header):"Lista wizyt")+'</h1><div class="sub">Zaplanowane wizyty \u2014 '+b(Br(t.range))+'</div></div><div class="cnt">'+i+" "+ha(i)+"</div></div>",l="",d=e.length>1;if(t.layout==="A"){var u="";r.check&&(u+='<th style="width:22px;">\u2713</th>'),r.time&&(u+='<th style="width:96px;">Godzina</th>'),r.patient&&(u+="<th>Pacjent</th>"),r.cat&&(u+='<th style="width:110px;">Kategoria</th>'),r.status&&(u+='<th style="width:120px;">Status</th>'),r.note&&(u+="<th>Tytu\u0142 / uwaga</th>");var p=[r.check,r.time,r.patient,r.cat,r.status,r.note].filter(Boolean).length||1;l+="<table><thead><tr>"+u+"</tr></thead><tbody>",e.forEach(function(y){var z=a[y]||[];if(d){if(!z.length)return;l+='<tr><td colspan="'+p+'" class="dayh">'+b(hi(y))+" \xB7 "+z.length+"</td></tr>"}z.forEach(function(v){var _="<tr>";r.check&&(_+='<td><span class="chk"></span></td>'),r.time&&(_+="<td>"+bi(v)+"</td>"),r.patient&&(_+="<td>"+n(v)+"</td>"),r.cat&&(_+="<td>"+b(zt[v.category]||"")+"</td>"),r.status&&(_+="<td>"+vi(v)+"</td>"),r.note&&(_+="<td>"+b(v.title||"")+"</td>"),l+=_+"</tr>"})}),i||(l+='<tr><td colspan="'+p+'" class="empty">Brak zaplanowanych wizyt w tym zakresie.</td></tr>'),l+="</tbody></table>"}else if(t.layout==="B"){var h=!0;e.forEach(function(y){var z=a[y]||[];if(d){if(!z.length)return;l+='<p class="dayh'+(h?" first":"")+'">'+b(hi(y))+" \xB7 "+z.length+"</p>",h=!1}z.forEach(function(v){l+='<div class="ag">',r.check&&(l+='<span class="bchk"></span>'),r.time&&(l+='<span class="btime">'+bi(v)+"</span>"),l+="<div>",r.patient&&(l+='<div class="bnm">'+n(v)+"</div>");var _=[];r.cat&&zt[v.category]&&_.push(b(zt[v.category])),r.note&&v.title&&_.push(b(v.title)),_.length&&(l+='<div class="bsub">'+_.join(" \xB7 ")+"</div>"),l+="</div>",r.status&&(l+='<span class="bst">'+vi(v)+"</span>"),l+="</div>"})}),i||(l+='<div class="empty">Brak zaplanowanych wizyt w tym zakresie.</div>')}else{var x=!0;e.forEach(function(y){var z=a[y]||[];if(d){if(!z.length)return;l+='<p class="dayh'+(x?" first":"")+'">'+b(hi(y))+" \xB7 "+z.length+"</p>",x=!1}z.forEach(function(v){l+='<div class="mn">',r.check&&(l+='<span class="chk" style="margin-right:2px;"></span>'),r.time&&(l+='<span class="mt">'+bi(v)+"</span>"),r.patient&&(l+='<span class="mnm">'+n(v)+(r.note&&v.title?' <span class="mc">\xB7 '+b(v.title)+"</span>":"")+"</span>"),r.cat&&(l+='<span class="mc">'+b(zt[v.category]||"")+"</span>"),r.status&&(l+='<span class="mst">'+vi(v)+"</span>"),l+="</div>"})}),i||(l+='<div class="empty">Brak zaplanowanych wizyt w tym zakresie.</div>')}return'<!DOCTYPE html><html lang="pl"><head><meta charset="utf-8"><title>'+b("Lista wizyt \u2014 "+Br(t.range))+"</title><style>"+o+"</style></head><body>"+s+l+"</body></html>"}function zi(t,e,a){var i={},r=[];return(t||[]).forEach(function(n){var o=n.procedureType&&n.procedureType.trim()||"Bez typu procedury",s=Pt(o);a.waitList&&a.waitList!=="all"&&s!==a.waitList||(i[s]||(i[s]={label:o,items:[]},r.push(s)),i[s].items.push(n))}),r.map(function(n){var o=i[n];o.items.sort(function(l,d){var u=l.waitlistPriority==="urgent"?0:1,p=d.waitlistPriority==="urgent"?0:1;if(u!==p)return u-p;var h=l.createdAtISO||"",x=d.createdAtISO||"";return h<x?-1:h>x?1:0});var s=e&&e[n]||null;return o.term=s&&(s.dateISO||s.time)?ui(s):"",o})}function gi(t,e){var a=t.waitCols||{},i=(e||[]).reduce(function(l,d){return l+d.items.length},0),r=t.waitList&&t.waitList!=="all"&&e.length===1?e[0].label:"wszystkie listy",n="@page{margin:14mm;}*{box-sizing:border-box;}body{font-family:Arial,Helvetica,sans-serif;color:#111;font-size:12px;margin:0;}@media screen{html{background:#e9eef0;}body{width:794px;margin:0 auto;background:#fff;padding:38px 46px;box-shadow:0 1px 8px rgba(0,0,0,.16);}}.hdr{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:2px solid #111;padding-bottom:6px;margin:0 0 12px;}.hdr h1{font-size:16px;margin:0;font-weight:700;}.hdr .sub{font-size:11px;color:#555;margin-top:2px;}.hdr .cnt{font-size:11px;color:#555;}.grp{margin-top:14px;}.grp.first{margin-top:0;}.grph{font-size:13px;font-weight:700;color:#0e6e57;border-bottom:1px solid #bcd;padding:0 0 4px;margin:0 0 6px;display:flex;justify-content:space-between;align-items:flex-end;gap:10px;}.grph .t{font-size:11px;color:#1d5b9e;font-weight:600;white-space:nowrap;}table{width:100%;border-collapse:collapse;}th{text-align:left;font-size:11px;color:#555;border-bottom:1px solid #999;padding:4px 6px;}td{padding:6px;border-bottom:1px solid #e5e5e5;font-size:12px;vertical-align:top;}.chk{display:inline-block;width:14px;height:14px;border:1px solid #888;}.urg{color:#b42318;font-weight:700;}.resline{border-bottom:1px dotted #aaa;height:16px;}.empty{font-size:12px;color:#888;padding:8px 2px;}",o='<div class="hdr"><div><h1>'+(t.header?b(t.header):"Lista oczekuj\u0105cych")+'</h1><div class="sub">Lista oczekuj\u0105cych na procedur\u0119 \u2014 '+b(r)+'</div></div><div class="cnt">'+i+" "+ae(i,"pacjent","pacjent\xF3w","pacjent\xF3w")+"</div></div>",s="";return!e.length||!i?s='<div class="empty">Brak pacjent\xF3w na li\u015Bcie oczekuj\u0105cych.</div>':e.forEach(function(l,d){var u="";a.check&&(u+='<th style="width:26px;">\u2713</th>'),u+="<th>Pacjent</th>",a.wait&&(u+='<th style="width:92px;">Czeka</th>'),a.result&&(u+="<th>Wynik / uwaga</th>"),s+='<div class="grp'+(d===0?" first":"")+'"><div class="grph"><span>'+b(l.label)+" \xB7 "+l.items.length+"</span>"+(a.term&&l.term?'<span class="t">\u{1F4C5} termin: '+b(l.term)+"</span>":"")+"</div><table><thead><tr>"+u+"</tr></thead><tbody>",l.items.forEach(function(p){var h="<tr>";a.check&&(h+='<td><span class="chk"></span></td>');var x=p.patientName||"",y=b(t.anon?Na(x)||"(pacjent)":x||"(pacjent)");a.urgent&&p.waitlistPriority==="urgent"&&(y+=' <span class="urg">\u2022 pilne</span>'),h+="<td>"+y+"</td>",a.wait&&(h+="<td>"+b(pi(p.createdAtISO)||"")+"</td>"),a.result&&(h+='<td><div class="resline"></div></td>'),s+=h+"</tr>"}),s+="</tbody></table></div>"}),'<!DOCTYPE html><html lang="pl"><head><meta charset="utf-8"><title>'+b("Lista oczekuj\u0105cych \u2014 "+r)+"</title><style>"+n+"</style></head><body>"+o+s+"</body></html>"}function yi(t){if(t==="week"){for(var e=Jt(c.anchorISO),a=[],i=0;i<7;i+=1)a.push(R(new Date(e.start.getFullYear(),e.start.getMonth(),e.start.getDate()+i)));return a}if(t==="month"){for(var r=H(c.anchorISO),n=[],o=new Date(r.getFullYear(),r.getMonth()+1,0).getDate(),s=1;s<=o;s+=1)n.push(R(new Date(r.getFullYear(),r.getMonth(),s)));return n}return[c.anchorISO]}function xi(t,e,a){var i={};e.forEach(function(o){i[o]=!0});var r={},n=0;return(t||[]).forEach(function(o){if(!(!o||me(o))){var s=va(o.category);if(a){var l=s?"activity":o.category;if(!a[l])return}else if(s)return;var d=pt(o);!d||!i[d]||((r[d]=r[d]||[]).push(o),n+=1)}}),Object.keys(r).forEach(function(o){r[o].sort(function(s,l){var d=s.dueTime||"99:99",u=l.dueTime||"99:99";return d<u?-1:d>u?1:0})}),{byDay:r,total:n}}function Co(t,e){var a=w.open("","_blank");if(!a){try{w.alert("Zezw\xF3l na otwarcie okna wydruku w przegl\u0105darce.")}catch{}return}function i(u){try{a.document.open(),a.document.write(u),a.document.close(),w.setTimeout(function(){try{a.focus(),a.print()}catch{}},300)}catch{}}if(t.mode==="wait"){var r=tt(),n=r&&typeof r.listProcedureWaitlist=="function"?r.listProcedureWaitlist():Promise.resolve([]),o=r&&typeof r.getWaitlistSchedules=="function"?r.getWaitlistSchedules().catch(function(){return{}}):Promise.resolve({});Promise.all([n,o]).then(function(u){i(gi(t,zi(u[0]||[],u[1]||{},t)))}).catch(function(){i(gi(t,[]))});return}var s=yi(t.range);function l(u){var p=xi(u,s,t.catsVisits);i(Or(t,s,p.byDay,p.total))}if(Array.isArray(e)){l(e);return}var d=tt();if(!d||typeof d.listPatientNotesInRange!="function"){l([]);return}Promise.resolve(d.listPatientNotesInRange(s[0],s[s.length-1]+"T23:59:59.999Z")).then(function(u){l(u||[])}).catch(function(){l([])})}function Rr(rows, calendarColumns) {
  const spreadsheet = w.VildaSpreadsheetExport;
  return "\uFEFF" + spreadsheet.csvRows(rows.map(row => row.map(spreadsheet.text)), calendarColumns) + "\r\n";
}
function Wr(t,e){try{var a=new w.Blob([e],{type:"text/csv;charset=utf-8;"}),i=w.URL.createObjectURL(a),r=g.createElement("a");r.href=i,r.download=t,r.style.display="none",g.body.appendChild(r),r.click(),w.setTimeout(function(){try{g.body.removeChild(r),w.URL.revokeObjectURL(i)}catch{}},0)}catch{try{w.alert("Nie uda\u0142o si\u0119 utworzy\u0107 pliku CSV.")}catch{}}}function Fo(t){return String(t||"").toLowerCase().replace(/[ąàáâ]/g,"a").replace(/[ćç]/g,"c").replace(/[ęèé]/g,"e").replace(/ł/g,"l").replace(/ń/g,"n").replace(/[óòô]/g,"o").replace(/[śš]/g,"s").replace(/[źż]/g,"z").replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"").slice(0,40)||"eksport"}function Io(t,e){if(va(t.category))return(t.patientName||"").trim()||zt[t.category]||"Zaj\u0119cie";var a=vt(t)||"";return e?Na(a):a}function Po(t){return t.dueTime?t.durationMin?t.dueTime+"\u2013"+Dc(t.dueTime,t.durationMin):t.dueTime:"ca\u0142y dzie\u0144"}function Ao(t){return ft(t)?Zt(t)?"nie zg\u0142osi\u0142 si\u0119":"wykonana":""}function jo(t,e,a){var i=[["Data","Godzina","Pacjent","Kategoria","Status","Tytu\u0142 / uwaga"]];return e.forEach(function(r){(a[r]||[]).forEach(function(n){i.push([r,Po(n),Io(n,t.anon),zt[n.category]||"",Ao(n),n.title||""])})}),Rr(i,[0,1])}function qo(t,e){var a=[["Procedura","Pacjent","Priorytet","Czeka od","Czas oczekiwania","Termin listy"]];return(e||[]).forEach(function(i){i.items.forEach(function(r){var n=r.patientName||"";a.push([i.label,t.anon?Na(n):n,r.waitlistPriority==="urgent"?"pilne":"zwyk\u0142y",(r.createdAtISO||"").slice(0,10),pi(r.createdAtISO)||"",i.term||""])})}),Rr(a,[3,5])}function Yr(t,e,a){if(t.mode==="wait"){var i=zi(a&&a.entries||[],a&&a.sched||{},t),r=t.waitList&&t.waitList!=="all"&&i.length===1?i[0].label:"wszystkie";Wr("lista-oczekujacych_"+Fo(r)+".csv",qo(t,i));return}var n=yi(t.range),o=xi(e||[],n,t.catsVisits),s=t.range==="day"?n[0]:t.range==="week"?"tydzien_"+n[0]:"miesiac_"+n[0].slice(0,7);Wr("grafik_"+s+".csv",jo(t,n,o.byDay))}function To(){if(g.getElementById("tzPrintDlg"))return;var t=Do();c.view==="waitlist"?t.mode="wait":(t.mode="visits",t.range=c.view==="week"?"week":c.view==="month"?"month":"day"),t.waitList="all";var e=g.createElement("div");e.id="tzPrintDlg",e.className="tz-pdlg-ov";var a=g.createElement("div");a.className="tz-pdlg "+(t.mode==="wait"?"is-wait":"is-visits"),(function(){try{var C=typeof window<"u"&&window.top&&window.top!==window?window.top:null,I=C?C.document:null;if(!I||!I.body||!I.body.classList.contains("has-mobile-bottom-dock"))return;var E=I.getElementById("mobileBottomDock");if(!E||E.hidden)return;var S=Math.round(E.getBoundingClientRect().height);if(!(S>0))return;var j=S+12;e.style.alignItems="flex-start",e.style.paddingTop="16px",e.style.setProperty("padding-bottom",j+16+"px","important"),a.style.setProperty("max-height","calc(100vh - "+(j+48)+"px)","important")}catch{}})(),a.innerHTML='<div class="tz-pdlg__head"><h2>Drukuj</h2><button type="button" class="tz-pdlg__x" id="tzPdX" aria-label="Zamknij">\u2715</button></div><div class="tz-pdlg__grid"><div class="tz-pdlg__opts"><div class="tz-pdlg__lab">Co drukowa\u0107</div><div class="tz-pdlg__seg" id="tzPdMode"><button type="button" data-mode="visits">Grafik wizyt</button><button type="button" data-mode="wait">Lista oczekuj\u0105cych</button></div><div class="tz-pd-visits"><div class="tz-pdlg__lab">Zakres</div><div class="tz-pdlg__seg" id="tzPdRange"><button type="button" data-r="day">Dzie\u0144</button><button type="button" data-r="week">Tydzie\u0144</button><button type="button" data-r="month">Miesi\u0105c</button></div><div class="tz-pdlg__lab">Uk\u0142ad</div><div class="tz-pdlg__seg" id="tzPdLay"><button type="button" data-l="A">Tabela</button><button type="button" data-l="B">Agenda</button><button type="button" data-l="C">Lista</button></div><div class="tz-pdlg__lab">Kategorie</div><div class="tz-pdlg__cols" id="tzPdCats"></div><div class="tz-pdlg__lab">Kolumny</div><div class="tz-pdlg__cols" id="tzPdCols"></div></div><div class="tz-pd-wait"><div class="tz-pdlg__lab">Kt\xF3ra lista</div><select id="tzPdWhich"></select><div class="tz-pdlg__lab">Na wydruku</div><div class="tz-pdlg__cols" id="tzPdWaitCols"></div></div><div class="tz-pdlg__lab">Prywatno\u015B\u0107</div><div class="tz-pdlg__cols tz-pdlg__cols--one"><label><input type="checkbox" id="tzPdAnon"> Anonimizuj \u2014 tylko inicja\u0142y (np. \u201EN.F.")</label></div><div class="tz-pdlg__lab">Nag\u0142\xF3wek</div><select id="tzPdHdrSel" style="margin-bottom:6px;"></select><input type="text" id="tzPdHdrInp" placeholder="np. dr n. med. Maciej Flader"></div><div class="tz-pdlg__pv"><iframe id="tzPdPv" title="Podgl\u0105d wydruku"></iframe></div></div><div class="tz-pdlg__foot"><button type="button" class="tz-pdlg__btn-cancel" id="tzPdCancel">Anuluj</button><span class="tz-pdlg__sp"></span><button type="button" class="tz-pdlg__btn-csv" id="tzPdCsv">\u2B07 Eksport CSV</button><button type="button" class="tz-pdlg__btn-go" id="tzPdGo">\u{1F5A8} Drukuj</button></div>';var i=a.querySelector("#tzPdPv"),r=a.querySelector("#tzPdHdrInp"),n=a.querySelector("#tzPdHdrSel"),o=null,s=null,l={},d={};function u(){try{var D=i.parentNode,C=D.clientWidth-32;if(C<=0)return;var I=Math.min(1,C/794);i.style.zoom=I;var E=i.contentDocument;E&&E.body&&(i.style.height=E.body.scrollHeight+6+"px")}catch{}}i.addEventListener("load",u);function p(D,C,I){var E=a.querySelector("#"+D);if(E)for(var S=E.querySelectorAll("button"),j=0;j<S.length;j++)S[j].classList.toggle("is-on",S[j].getAttribute(C)===I)}function h(){return'<!DOCTYPE html><html><body style="font-family:Arial;color:#888;font-size:12px;padding:14px;">\u0141adowanie podgl\u0105du\u2026</body></html>'}function x(){if(i)if(t.header=(r.value||"").trim(),t.mode==="wait"){if(s===null){i.srcdoc=h();return}try{i.srcdoc=gi(t,zi(s,l,t))}catch{}}else{if(o===null){i.srcdoc=h();return}var D=yi(t.range),C=xi(o,D,t.catsVisits);try{i.srcdoc=Or(t,D,C.byDay,C.total)}catch{}}}function y(D,C,I){var E=a.querySelector("#"+D);E&&C.forEach(function(S){var j=g.createElement("label"),A=g.createElement("input");A.type="checkbox",A.checked=!!I[S[0]],A.onchange=function(){I[S[0]]=A.checked,x()},j.appendChild(A),j.appendChild(g.createTextNode(" "+S[1])),E.appendChild(j)})}y("tzPdCats",[["followup","Kontrole"],["observation","Obserwacje"],["treatment","Leczenie"],["wynik-badania","Wyniki"],["procedura","Procedury"],["activity","Dy\u017Cury / Poradnie"]],t.catsVisits),y("tzPdCols",[["time","Godzina"],["patient","Pacjent"],["cat","Kategoria"],["status","Status"],["note","Tytu\u0142 / uwaga"],["check","Kratka do odhaczenia"]],t.cols),y("tzPdWaitCols",[["wait","Czas oczekiwania"],["term","Termin listy"],["check","Kratka do odhaczenia"],["result","Miejsce na wynik / uwag\u0119"],["urgent",'Oznacz \u201EPilne"']],t.waitCols);var z=a.querySelector("#tzPdAnon");z&&(z.checked=!!t.anon,z.onchange=function(){t.anon=z.checked,x()});function v(D){t.mode=D,a.classList.toggle("is-wait",D==="wait"),a.classList.toggle("is-visits",D==="visits"),p("tzPdMode","data-mode",D),D==="wait"&&s===null&&L(),D==="visits"&&o===null&&m(),x()}a.querySelector("#tzPdMode").addEventListener("click",function(D){var C=D.target.closest("button");C&&v(C.getAttribute("data-mode"))}),a.querySelector("#tzPdRange").addEventListener("click",function(D){var C=D.target.closest("button");C&&(t.range=C.getAttribute("data-r"),p("tzPdRange","data-r",t.range),x())}),a.querySelector("#tzPdLay").addEventListener("click",function(D){var C=D.target.closest("button");C&&(t.layout=C.getAttribute("data-l"),p("tzPdLay","data-l",t.layout),x())}),p("tzPdMode","data-mode",t.mode),p("tzPdRange","data-r",t.range),p("tzPdLay","data-l",t.layout);function _(){var D=a.querySelector("#tzPdWhich");if(!D)return;D.innerHTML="";var C=g.createElement("option");C.value="all",C.textContent="Wszystkie listy",D.appendChild(C);var I={};function E(S){var j=Pt(S);if(!(!j||I[j])){I[j]=1;var A=g.createElement("option");A.value=j,A.textContent=S,D.appendChild(A)}}(s||[]).forEach(function(S){E(S.procedureType&&S.procedureType.trim()||"Bez typu procedury")}),Object.keys(d||{}).forEach(function(S){var j=d[S]&&d[S].label;j&&E(j)}),D.value=t.waitList||"all",D.onchange=function(){t.waitList=D.value,x()}}function N(){n.innerHTML="",t.headers.forEach(function(C){var I=g.createElement("option");I.value=C,I.textContent=C,n.appendChild(I)});var D=g.createElement("option");D.value="__new",D.textContent="+ Nowy nag\u0142\xF3wek\u2026",n.appendChild(D)}r.value=t.header||t.headers[0]||"",N(),t.headers.length&&t.headers.indexOf(r.value)>=0?n.value=r.value:n.value="__new",n.onchange=function(){n.value==="__new"?(r.value="",r.focus()):r.value=n.value,t.header=r.value,x()},r.addEventListener("input",function(){t.header=r.value,x()});function m(){var D=tt();if(!D||typeof D.listPatientNotesInRange!="function"){o=[],x();return}var C=H(c.anchorISO),I=new Date(C.getFullYear(),C.getMonth(),1),E=new Date(C.getFullYear(),C.getMonth()+1,0),S=Jt(c.anchorISO),j=S.start<I?S.start:I,A=S.end>E?S.end:E;Promise.resolve(D.listPatientNotesInRange(R(j),R(A)+"T23:59:59.999Z")).then(function($){o=$||[],x()}).catch(function(){o=[],x()})}function L(){var D=tt(),C=D&&typeof D.listProcedureWaitlist=="function"?D.listProcedureWaitlist():Promise.resolve([]),I=D&&typeof D.getWaitlistSchedules=="function"?D.getWaitlistSchedules().catch(function(){return{}}):Promise.resolve({}),E=D&&typeof D.getWaitlistLists=="function"?D.getWaitlistLists().catch(function(){return{}}):Promise.resolve({});Promise.all([C,I,E]).then(function(S){s=S[0]||[],l=S[1]||{},d=S[2]||{},_(),x()}).catch(function(){s=[],_(),x()})}t.mode==="wait"?L():m(),a.querySelector("#tzPdCancel").onclick=function(){e.remove()},a.querySelector("#tzPdX").onclick=function(){e.remove()},a.querySelector("#tzPdGo").onclick=function(){var D=(r.value||"").trim();t.header=D,D&&t.headers.indexOf(D)<0&&t.headers.unshift(D),t.headers.length>6&&(t.headers=t.headers.slice(0,6)),No({mode:t.mode,layout:t.layout,cols:t.cols,catsVisits:t.catsVisits,anon:t.anon,waitCols:t.waitCols,headers:t.headers,header:t.header}),e.remove(),Co(t,t.mode==="visits"?o:null)},a.querySelector("#tzPdCsv").onclick=function(){if(t.header=(r.value||"").trim(),t.mode==="wait"){if(s===null){try{w.alert("Poczekaj \u2014 trwa \u0142adowanie danych.")}catch{}return}Yr(t,null,{entries:s,sched:l})}else{if(o===null){try{w.alert("Poczekaj \u2014 trwa \u0142adowanie danych.")}catch{}return}Yr(t,o,null)}},e.appendChild(a),e.addEventListener("click",function(D){D.target===e&&e.remove()}),g.body.appendChild(e)}var wi=["followup","observation","treatment","wynik-badania","procedura"],Mo=["lecture","seminar","practical"],Ge=[["followup","Kontrola","#0B5C84"],["treatment","Leczenie","#1F7A3D"],["wynik-badania","Badanie","#0E7C86"],["observation","Obserwacja","#B07A1E"],["procedura","Procedura","#5b6672"]],Hr=["pn","wt","\u015Br","cz","pt","sb","nd"];function Ur(t){return(Math.round((t||0)*10)/10).toString().replace(".",",")}function $e(t){return Ur((t||0)/60)}function Bo(t,e){if(!t||!e||e<t)return 0;for(var a=0,i=new Date(t.getFullYear(),t.getMonth(),t.getDate());i<=e;){var r=i.getDay();r!==0&&r!==6&&!Vt(R(i))&&(a+=1),i.setDate(i.getDate()+1)}return a}function Oo(t,e,a){if(!e||!a||a<e)return 0;var i={};if(Array.isArray(t))for(var r=0;r<t.length;r+=1){var n=t[r];if(n&&n.category==="absence"){var o=n.dueDateISO?String(n.dueDateISO).slice(0,10):null;o&&(i[o]=!0)}}for(var s=0,l=new Date(e.getFullYear(),e.getMonth(),e.getDate());l<=a;){var d=l.getDay();d!==0&&d!==6&&!i[R(l)]&&!Vt(R(l))&&(s+=1),l.setDate(l.getDate()+1)}return s}function Ro(t,e){return Math.round((e-t)/864e5)}function Vr(t,e){return e?Math.round((t-e)/e*100):null}function Qe(t,e){var a=H(e)||new Date,i,r,n,o,s;if(t==="week"){var l=Jt(R(a));i=l.start,r=l.end,n=new Date(i.getFullYear(),i.getMonth(),i.getDate()-7),o=new Date(n.getFullYear(),n.getMonth(),n.getDate()+6),s=i.getDate()+"\u2013"+r.getDate()+" "+It[r.getMonth()]+" "+r.getFullYear()}else t==="year"?(i=new Date(a.getFullYear(),0,1),r=new Date(a.getFullYear(),11,31),n=new Date(a.getFullYear()-1,0,1),o=new Date(a.getFullYear()-1,11,31),s="rok "+a.getFullYear()):(i=new Date(a.getFullYear(),a.getMonth(),1),r=new Date(a.getFullYear(),a.getMonth()+1,0),n=new Date(a.getFullYear(),a.getMonth()-1,1),o=new Date(a.getFullYear(),a.getMonth(),0),s=ma[a.getMonth()]+" "+a.getFullYear());return{start:i,end:r,prevStart:n,prevEnd:o,label:s}}function Je(t,e,a,i,p){for(var r={visits:0,byType:{},perWeekday:[0,0,0,0,0,0,0],poradnie:{total:0,nfz:0,priv:0},dyzury:{count:0,minutes:0},dydaktyka:{count:0,minutes:0},quality:{pastVisits:0,completed:0,noShow:0}},n=0;n<wi.length;n+=1)r.byType[wi[n]]=0;if(!Array.isArray(t))return r;for(var o=0;o<t.length;o+=1){var s=t[o];if(!(!s||s.category==="reservation")){var l=s.dueDateISO?String(s.dueDateISO).slice(0,10):null;if(!(!l||l<e||l>a)){var d=s.category;if(wi.indexOf(d)>=0){r.visits+=1,r.byType[d]!=null&&(r.byType[d]+=1);var u=H(l);u&&(r.perWeekday[(u.getDay()+6)%7]+=1),(l<i||l===i&&(!!s.completedAtISO||!!s.noShowAtISO||!!s.dueTime&&yt(s.dueTime)<=(p==null?Df():p)))&&(r.quality.pastVisits+=1,s.completedAtISO?r.quality.completed+=1:s.noShowAtISO&&(r.quality.noShow+=1))}else d==="clinic"?(r.poradnie.total+=1,r.poradnie.priv+=1):d==="clinic-nfz"?(r.poradnie.total+=1,r.poradnie.nfz+=1):d==="duty"?(r.dyzury.count+=1,r.dyzury.minutes+=s.durationMin>0?s.durationMin:0):Mo.indexOf(d)>=0&&(r.dydaktyka.count+=1,r.dydaktyka.minutes+=s.durationMin>0?s.durationMin:0)}}}return r}function Wo(t,e,a,i,z){var r=Qe(e,a),n=H(i)||new Date,o=n<r.end?n:r.end,s=Math.max(0,Ro(r.start,o)),l=new Date(r.prevStart.getFullYear(),r.prevStart.getMonth(),r.prevStart.getDate()+Math.min(s,Math.max(0,Ro(r.prevStart,r.prevEnd)))),d=Je(t,R(r.start),R(r.end),i,z),u=Je(t,R(r.start),R(o),i,z),p=Je(t,R(r.prevStart),R(l),i,z),h=Bo(r.start,o),x=Oo(t,r.start,o),y=e==="year"?n.getFullYear()===r.start.getFullYear()?n.getMonth()+1:12:1;return{range:r,cur:d,curToDate:u,prevToDate:p,visitsDelta:Vr(u.visits,p.visits),workDaysElapsed:h,realWorkDaysElapsed:x,weeksElapsed:Math.max(1,h/5),monthsElapsed:Math.max(1,y)}}function Yo(){if(!g.getElementById("tz-stats-style")){var t=g.createElement("style");t.id="tz-stats-style",t.textContent=".tz-stats{max-width:1200px;margin:0 auto;padding:4px 2px 20px;}.tz-stats-top{display:flex;justify-content:center;align-items:center;gap:14px;flex-wrap:wrap;margin:0 0 16px;}.tz-stats-seg{display:flex;align-items:stretch;gap:0;background:#eef4f5;border:1px solid #dbe7e9;border-radius:999px;padding:3px;flex:0 1 340px;height:44px;margin:0 auto;box-sizing:border-box;}.tz-stats-seg button{flex:1;height:100% !important;min-height:0 !important;margin:0 !important;border:0 !important;background:transparent !important;font-size:0.9rem !important;font-weight:600 !important;color:#5b6672 !important;padding:0 4px !important;border-radius:999px !important;cursor:pointer;box-shadow:none !important;display:flex !important;align-items:center !important;justify-content:center !important;line-height:1 !important;box-sizing:border-box !important;}.tz-stats-seg button.is-on{background:#0e857f !important;color:#fff !important;}.tz-stats-date{display:flex;flex-direction:column;align-items:center;justify-content:center;background:#eaf6f4;border:1px solid #cfe7e3;border-radius:11px;padding:7px 12px;width:210px;flex:0 0 auto;box-sizing:border-box;line-height:1.3;margin:0;}.tz-stats-date .m{font-weight:700;color:#0f3d39;font-size:0.98rem;text-transform:capitalize;}.tz-stats-date .s{display:none;}.tz-stats-date .w{color:#4f6b66;font-size:0.86rem;}.tz-kpirow{display:grid;grid-template-columns:1fr 1fr;gap:11px;margin-bottom:14px;}.tz-kpi{border:0.5px solid #d7e9ec;border-radius:15px;padding:15px 16px;background:#fbfdfd;display:flex;flex-direction:column;justify-content:center;}.tz-kpi .v{font-size:1.7rem;font-weight:800;line-height:1;color:#0f2b33;}.tz-kpi .l{font-size:0.86rem;color:#5b6672;margin-top:6px;}.tz-kpi .d{font-size:0.8rem;font-weight:700;margin-top:8px;}.tz-kpi.hero{grid-column:1 / -1;background:linear-gradient(155deg,#e6f7f0,#fbfdfd);border-color:#bce5da;}.tz-kpi.hero .v{font-size:2.4rem;}.tz-kpi.hero .l{font-size:0.95rem;}.tz-chip{display:inline-block;width:fit-content;background:#dff3ea;color:#14794e;border-radius:999px;padding:3px 10px;font-size:0.78rem;}.tz-up{color:#1F7A3D;}.tz-down{color:#b4453a;}.tz-flat{color:#8a8f94;}.tz-card{background:#fff;border:0.5px solid #d7e9ec;border-radius:16px;padding:16px 18px;}.tz-h{font-size:0.78rem;font-weight:700;color:#0f2b33;margin:0 0 12px;text-transform:uppercase;letter-spacing:.04em;}.tz-midrow,.tz-botrow{display:grid;grid-template-columns:1fr;gap:14px;margin-bottom:14px;}.tz-cap{font-size:0.84rem;color:#5b6672;margin-bottom:12px;}.tz-cap b{color:#0f3d39;}.tz-bars{display:flex;align-items:flex-end;gap:9px;height:150px;border-bottom:1px solid #edf2f3;padding-bottom:2px;}.tz-bcol{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;height:100%;gap:6px;}.tz-bcol .bv{font-size:0.82rem;font-weight:700;color:#0f3d39;}.tz-bcol .bv.z{color:#c2ccce;font-weight:600;}.tz-bcol .barwrap{flex:1;width:100%;display:flex;align-items:flex-end;justify-content:center;min-height:0;}.tz-bcol .bar{width:100%;max-width:44px;border-radius:6px 6px 0 0;background:#9FE1CB;min-height:3px;}.tz-bcol .bar.peak{background:#0e857f;}.tz-bweek{display:flex;gap:9px;margin-top:8px;}.tz-bweek span{flex:1;text-align:center;font-size:0.82rem;color:#7c8a8c;font-weight:500;}.tz-rc{display:flex;align-items:center;gap:13px;margin:12px 0;font-size:0.95rem;}.tz-rc .nm{width:104px;color:#1f2d33;font-weight:500;flex:none;}.tz-rc .track{display:block;height:15px;border-radius:999px;background:#e7eef0;flex:1;overflow:hidden;box-shadow:inset 0 0 0 0.5px #d5e2e5;}.tz-rc .fill{display:block;height:100%;border-radius:999px;background:linear-gradient(90deg,#0e857f,#0b6e63);box-shadow:inset 0 1px 0 rgba(255,255,255,.22);}.tz-rc .ct{font-weight:800;color:#0f2b33;width:34px;text-align:right;flex:none;font-size:1.04rem;}.tz-gtiles{display:grid;grid-template-columns:1fr 1fr 1fr;gap:12px;}.tz-gtile{border:0.5px solid #d7e9ec;border-radius:14px;padding:14px;background:#fbfdfd;}.tz-gtile .gv{font-size:1.6rem;font-weight:800;}.tz-gtile .gl{font-size:0.86rem;color:#374151;margin-top:4px;font-weight:600;}.tz-gtile .gs{font-size:0.78rem;color:#8a8f94;margin-top:5px;}.tz-realz{display:flex;align-items:center;gap:20px;flex-wrap:wrap;}.tz-ring{width:100px;height:100px;border-radius:50%;flex:none;display:flex;align-items:center;justify-content:center;}.tz-ring .in{width:72px;height:72px;border-radius:50%;background:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;}.tz-ring .rv{font-size:1.4rem;font-weight:800;color:#1F7A3D;line-height:1;}.tz-ring .rl{font-size:0.64rem;color:#5b6672;margin-top:2px;}.tz-qline{display:flex;align-items:center;gap:9px;margin:9px 0;font-size:0.9rem;}.tz-qline .qd{width:11px;height:11px;border-radius:3px;flex:none;}.tz-qline .qn{font-weight:800;}.tz-stats-empty{text-align:center;color:#5b6672;font-size:0.9rem;padding:30px 16px;}.tz-stats-note{font-size:0.76rem;color:#9aa8aa;margin-top:6px;line-height:1.5;}.tz-stats-datenav{display:flex;align-items:center;gap:8px;}.tz-stats-arrow{width:30px;height:30px;border-radius:9px;border:0.5px solid #d7e9ec;background:#fff;color:#0c3a3e;display:flex;align-items:center;justify-content:center;font-size:1.15rem;line-height:1;cursor:pointer;flex:0 0 auto;padding:0;-webkit-appearance:none;}.tz-stats-arrow.is-off{color:#b7c2c4;opacity:.5;background:#f3f6f7;cursor:not-allowed;}@media (min-width:900px){.tz-stats-top{flex-wrap:nowrap;justify-content:space-between;}.tz-stats-seg{margin:0;}.tz-stats-date{margin:0;}.tz-kpirow{grid-template-columns:1.5fr 1fr 1fr 1fr;}.tz-kpi.hero{grid-column:auto;}.tz-midrow{grid-template-columns:1.75fr 1.05fr;}.tz-botrow{grid-template-columns:1.75fr 1.05fr;}}",g.head.appendChild(t)}}function Zr(){function t(e,a){return'<button type="button" data-statsrange="'+e+'" class="'+(c.statsRange===e?"is-on":"")+'">'+a+"</button>"}return'<div class="tz-stats-seg">'+t("week","Tydzie\u0144")+t("month","Miesi\u0105c")+t("year","Rok")+"</div>"}function Ho(){Yo();var t=c.statsRange||"month";if(c.statsData==null)return'<div class="tz-stats"><div class="tz-stats-top">'+Zr()+'</div><div class="tz-stats-empty">\u0141adowanie statystyk\u2026</div></div>';var e=Wo(c.statsData,t,c.statsRefISO||Q(),Q()),a=e.curToDate,i=H(Q())<=e.range.end,r='<div class="tz-stats-date"><span class="m">'+b(e.range.label)+'</span><span class="s">\xB7</span><span class="w">'+e.workDaysElapsed+" dni roboczych"+(i?" (do dzi\u015B)":"")+"</span></div>",n=H(Q()),o=!!(n&&n>=e.range.start&&n<=e.range.end),s='<div class="tz-stats-datenav"><button type="button" class="tz-stats-arrow" data-stats-nav="-1" aria-label="Poprzedni okres">\u2039</button>'+r+'<button type="button" class="tz-stats-arrow'+(o?" is-off":"")+'" data-stats-nav="1"'+(o?" disabled":"")+' aria-label="Nast\u0119pny okres">\u203A</button></div>',l=t==="week"?"vs poprz. tydzie\u0144":t==="year"?"vs poprz. rok":"vs poprz. miesi\u0105c",d=5,u;(e.realWorkDaysElapsed||0)<d?u='<div class="d tz-flat" title="Por\xF3wnanie startuje po 5 dniach roboczych bez nieobecno\u015Bci (urlop, konferencja, zjazd).">za ma\u0142o danych do por\xF3wnania</div>':e.visitsDelta==null?u='<div class="d tz-flat">brak danych z poprzedniego okresu</div>':e.visitsDelta>0?u='<div class="d"><span class="tz-chip">\u25B2 '+e.visitsDelta+"% "+l+" (do dzi\u015B)</span></div>":e.visitsDelta<0?u='<div class="d tz-down">\u25BC '+Math.abs(e.visitsDelta)+"% "+l+" (do dzi\u015B)</div>":u='<div class="d tz-flat">\u2248 jak poprzednio</div>';for(var p=Math.max.apply(null,a.perWeekday.concat([1])),h=-1,x=-1,y=0;y<7;y+=1)a.perWeekday[y]>x&&(x=a.perWeekday[y],h=y);var z=e.workDaysElapsed>0?Ur(a.visits/e.workDaysElapsed):"\u2014",v;t==="year"?v='<div class="tz-kpi"><div class="v">'+Math.round(a.visits/e.monthsElapsed)+'</div><div class="l">\u015Brednio w miesi\u0105cu</div></div><div class="tz-kpi"><div class="v">'+z+'</div><div class="l">\u015Brednio dziennie</div></div>':t==="week"?v='<div class="tz-kpi"><div class="v">'+z+'</div><div class="l">\u015Brednio dziennie</div></div><div class="tz-kpi"><div class="v">'+(x>0?x:"\u2014")+'</div><div class="l">'+(x>0?"szczyt: "+Hr[h]:"szczyt dnia")+"</div></div>":v='<div class="tz-kpi"><div class="v">'+z+'</div><div class="l">\u015Brednio dziennie</div></div><div class="tz-kpi"><div class="v">'+Math.round(a.visits/e.weeksElapsed)+'</div><div class="l">\u015Brednio w tygodniu</div></div>';for(var _=a.quality.pastVisits,N=_>0?Math.round(a.quality.completed/_*100):null,m=_>0?Math.round(a.quality.noShow/_*100):null,L='<div class="tz-kpi"><div class="v" style="color:#1F7A3D">'+(N!=null?N+"%":"\u2014")+'</div><div class="l">frekwencja (wykonane)</div>'+(m!=null?'<div class="d tz-flat">'+m+"% no\u2011show</div>":"")+"</div>",D="",C="",I=0;I<7;I+=1){var E=a.perWeekday[I],S=Math.round(E/p*100);D+='<div class="tz-bcol"><div class="bv'+(E===0?" z":"")+'">'+E+'</div><div class="barwrap"><div class="bar'+(I===h&&x>0?" peak":"")+'" style="height:'+S+'%"></div></div></div>',C+="<span>"+Hr[I]+"</span>"}for(var j=x>0?"Najwi\u0119cej: <b>"+["poniedzia\u0142ki","wtorki","\u015Brody","czwartki","pi\u0105tki","soboty","niedziele"][h]+"</b>":"Brak wizyt w tym okresie",A=1,$=0;$<Ge.length;$+=1)A=Math.max(A,a.byType[Ge[$][0]]||0);for(var et="",Z=0;Z<Ge.length;Z+=1){var W=Ge[Z][0],K=Ge[Z][1],X=a.byType[W]||0;et+='<div class="tz-rc"><span class="nm">'+K+'</span><span class="track"><span class="fill" style="width:'+Math.round(X/A*100)+'%"></span></span><span class="ct">'+X+"</span></div>"}var nt;if(_>0){var mt=Math.max(0,_-a.quality.completed-a.quality.noShow);nt='<div class="tz-realz"><div class="tz-ring" style="background:conic-gradient(#1F7A3D 0 '+N+"%, #edf0f1 "+N+'% 100%)"><div class="in"><div class="rv">'+N+'%</div><div class="rl">wykonane</div></div></div><div style="flex:1;min-width:170px;"><div class="tz-qline"><span class="qd" style="background:#1F7A3D"></span><span class="qn">'+a.quality.completed+'</span><span>wizyt wykonanych</span></div><div class="tz-qline"><span class="qd" style="background:#b4453a"></span><span class="qn">'+a.quality.noShow+"</span><span>nieobecno\u015Bci ("+m+'% no\u2011show)</span></div><div class="tz-qline"><span class="qd" style="background:#e3e9ea"></span><span class="qn">'+mt+"</span><span>jeszcze niezamkni\u0119te</span></div></div></div>"}else nt='<div class="tz-stats-empty" style="padding:14px">Brak zamkni\u0119tych wizyt w tym okresie.</div>';return'<div class="tz-stats"><div class="tz-stats-top">'+Zr()+s+'</div><div class="tz-stats-anim"><div class="tz-kpirow"><div class="tz-kpi hero"><div class="v">'+a.visits+'</div><div class="l">wizyt pacjent\xF3w w tym okresie</div>'+u+"</div>"+v+L+'</div><div class="tz-midrow"><div class="tz-card"><div class="tz-h">Wizyty dzie\u0144 po dniu</div><div class="tz-cap">'+j+'</div><div class="tz-bars">'+D+'</div><div class="tz-bweek">'+C+'</div></div><div class="tz-card"><div class="tz-h">Rozk\u0142ad wizyt wg typu</div>'+et+'</div></div><div class="tz-botrow"><div class="tz-card"><div class="tz-h">Grafik lekarza</div><div class="tz-gtiles"><div class="tz-gtile"><div class="gv">'+a.poradnie.total+'</div><div class="gl">Poradnie</div><div class="gs">NFZ '+a.poradnie.nfz+" \xB7 komercja "+a.poradnie.priv+'</div></div><div class="tz-gtile"><div class="gv">'+a.dyzury.count+'</div><div class="gl">Dy\u017Cury</div><div class="gs">razem '+$e(a.dyzury.minutes)+' h</div></div><div class="tz-gtile"><div class="gv">'+a.dydaktyka.count+'</div><div class="gl">Zaj\u0119cia ze studentami</div><div class="gs">razem '+$e(a.dydaktyka.minutes)+' h</div></div></div></div><div class="tz-card"><div class="tz-h">Realizacja wizyt</div>'+nt+'</div></div><div class="tz-stats-note">Liczone lokalnie z kalendarza \u2014 dane nie opuszczaj\u0105 urz\u0105dzenia. Por\xF3wnanie \u201Edo dzi\u015B" zestawia ten sam wycinek okresu z poprzednim.</div></div></div>'}function Uo(t,e){var a=Vr(t.visits,e.visits),i=t.quality.pastVisits,r=i>0?Math.round(t.quality.completed/i*100):null,n,o,s;a!=null&&a>=10?(n="\u{1F4AA}",o="Pracowity miesi\u0105c",s="Sporo si\u0119 dzia\u0142o \u2014 i wida\u0107 wzrost wzgl\u0119dem poprzedniego miesi\u0105ca."):a!=null&&a<=-10?(n="\u{1F33F}",o="Spokojniejszy miesi\u0105c",s="Troch\u0119 lu\u017Aniej ni\u017C zwykle \u2014 dobry moment, \u017Ceby z\u0142apa\u0107 oddech."):(n="\u{1F44D}",o="Stabilny miesi\u0105c",s="R\xF3wne, pouk\u0142adane tempo pracy.");var l=[];return a!=null&&l.push((a>=0?"\u25B2 "+a+"% ":"\u25BC "+Math.abs(a)+"% ")+"wizyt wzgl\u0119dem poprzedniego miesi\u0105ca."),r!=null&&r>=90&&l.push("\u015Awietna frekwencja \u2014 "+r+"% wizyt wykonanych."),t.dyzury.count>0&&l.push(t.dyzury.count+" dy\u017Cur(y/\xF3w) \xB7 "+$e(t.dyzury.minutes)+" h."),t.dydaktyka.count>0&&l.push(t.dydaktyka.count+" zaj\u0119\u0107 ze studentami \xB7 "+$e(t.dydaktyka.minutes)+" h dydaktyki."),{emoji:n,title:o,lead:s,highlights:l,donePct:r}}function Vo(t,e,a){if(g.getElementById("tzRecapOverlay"))return;var i=Uo(e,a),r=g.createElement("div");r.id="tzRecapOverlay",r.style.cssText="position:fixed;inset:0;z-index:9000;background:rgba(15,43,51,.45);display:flex;align-items:center;justify-content:center;padding:18px;";var n="";n+='<div style="background:rgba(255,255,255,.14);border-radius:12px;padding:9px 11px;"><div style="font-size:1.35rem;font-weight:800;line-height:1">'+e.visits+'</div><div style="font-size:.7rem;opacity:.9;margin-top:4px">wizyty</div></div>';var o=e.quality.pastVisits;o>0&&(n+='<div style="background:rgba(255,255,255,.14);border-radius:12px;padding:9px 11px;"><div style="font-size:1.35rem;font-weight:800;line-height:1">'+Math.round(e.quality.completed/o*100)+'%</div><div style="font-size:.7rem;opacity:.9;margin-top:4px">frekwencja</div></div>'),e.dyzury.count>0&&(n+='<div style="background:rgba(255,255,255,.14);border-radius:12px;padding:9px 11px;"><div style="font-size:1.35rem;font-weight:800;line-height:1">'+e.dyzury.count+'</div><div style="font-size:.7rem;opacity:.9;margin-top:4px">dy\u017Cury \xB7 '+$e(e.dyzury.minutes)+" h</div></div>"),e.dydaktyka.count>0&&(n+='<div style="background:rgba(255,255,255,.14);border-radius:12px;padding:9px 11px;"><div style="font-size:1.35rem;font-weight:800;line-height:1">'+e.dydaktyka.count+'</div><div style="font-size:.7rem;opacity:.9;margin-top:4px">zaj\u0119cia ze studentami</div></div>');for(var s="",l=0;l<i.highlights.length;l+=1)s+='<div style="font-size:.83rem;line-height:1.45;background:rgba(255,255,255,.1);border-radius:10px;padding:8px 11px;margin-top:7px;">'+b(i.highlights[l])+"</div>";var d=g.createElement("div");d.style.cssText="max-width:380px;width:100%;background:linear-gradient(160deg,#0e857f,#0b6e63);color:#fff;border-radius:20px;padding:18px 17px;box-shadow:0 12px 34px rgba(11,110,99,.4);position:relative;",d.innerHTML='<button type="button" id="tzRecapClose" aria-label="Zamknij" style="position:absolute;top:12px;right:12px;border:0;background:rgba(255,255,255,.2);color:#fff;width:36px;height:36px;border-radius:50%;font-size:1.15rem;cursor:pointer;line-height:1;display:flex;align-items:center;justify-content:center;padding:0;-webkit-appearance:none;">\u2715</button><div style="font-size:.72rem;font-weight:700;letter-spacing:.05em;text-transform:uppercase;opacity:.85">Podsumowanie miesi\u0105ca</div><h2 style="font-size:1.3rem;margin:3px 0 2px;font-weight:800">'+b(t.label)+" "+i.emoji+'</h2><div style="font-size:.92rem;line-height:1.5;margin:8px 0 14px;opacity:.97">'+b(i.title)+" \u2014 "+b(i.lead)+'</div><div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:6px">'+n+"</div>"+s+'<button type="button" id="tzRecapOpen" style="margin-top:14px;display:inline-block;background:rgba(255,255,255,.18);color:#fff;font-weight:700;font-size:.84rem;border-radius:999px;padding:10px 16px;border:1px solid rgba(255,255,255,.42);cursor:pointer;">Zobacz pe\u0142ne statystyki \u2192</button>',r.appendChild(d);function u(){r.parentNode&&r.parentNode.removeChild(r)}r.addEventListener("click",function(x){x.target===r&&u()}),g.body.appendChild(r);var p=g.getElementById("tzRecapClose");p&&p.addEventListener("click",u);var h=g.getElementById("tzRecapOpen");h&&h.addEventListener("click",function(){u(),ye("stats")})}function _i(){if(!TzFrameVisible()){TzRecapDirty=true;return;}if(!c.recapChecked){if(c.recapChecked=!0,!Nt()){c.recapChecked=!1;return}var t=tt();if(!(!t||typeof t.listPatientNotesInRange!="function")){var e=new Date,a="vilda-recap-"+e.getFullYear()+"-"+be(e.getMonth()+1),i=!1;try{i=!!(w.localStorage&&w.localStorage.getItem(a))}catch{}if(!i){var r=new Date(e.getFullYear(),e.getMonth()-1,15),n=Qe("month",R(r));t.listPatientNotesInRange(R(n.prevStart),R(n.end)+"T23:59:59.999Z").then(function(o){o=o||[];var s=Q(),l=Je(o,R(n.start),R(n.end),s),d=Je(o,R(n.prevStart),R(n.prevEnd),s);try{w.localStorage&&w.localStorage.setItem(a,"1")}catch{}l.visits+l.poradnie.total+l.dyzury.count+l.dydaktyka.count!==0&&Vo(n,l,d)}).catch(function(){})}}}}function xt(confirmedLock){var t=te();if(t){var TzPreviousFocus=TzCaptureSelectionFocus(t);if(Xt=null,Ie(),Pe(),_t(),ht(),!Nt()||TzWaitingForSession()){if(confirmedLock!==true&&TzWaitingForSession()&&!t.querySelector(".terminarz-locked"))TzShowLoading(t);else Zo(t);return}var e={},a=Ve;Ve=0;var i=!1;try{i=w.matchMedia&&w.matchMedia("(prefers-reduced-motion: reduce)").matches}catch{}var r=a&&!i&&c.view!=="stats"?t.querySelector(".tz-vbody"):null,n=po();!c.searchOpen&&c.view!=="day"&&c.view!=="waitlist"&&c.view!=="stats"&&(n+=bo(e)),n+='<div class="tz-vbody">',c.searchOpen?n+=Ir(e):c.view==="stats"?n+=Ho():c.view==="waitlist"?n+=lo(e):c.view==="week"?n+=At()?yo(e):go(e):c.view==="day"?At()?n+=wo(e):n+='<div class="tz-day-layout"><div class="tz-day-main">'+_o(e)+'</div><aside class="tz-day-side">'+So()+"</aside></div>":n+=zo(e),n+="</div>",n+='<button type="button" id="tzFab" class="tz-fab" aria-label="Nowy termin">+</button>',t.innerHTML=n;try{t.classList.toggle("tz-view-day",c.view==="day"),t.classList.toggle("tz-view-wide",c.view!=="day");var o=t.closest(".container");o&&(o.classList.add("tz-host-container"),o.classList.toggle("tz-host-container--day",c.view==="day"))}catch{}try{zr()}catch{}try{vr(),Zn()}catch{}if(r){var s=t.querySelector(".tz-vbody");if(s){Le+=1;var l=Le,d=r;d.classList.add("tz-vbody--ghost"),d.style.cssText+=";position:absolute;left:0;right:0;top:"+s.offsetTop+"px;margin:0;pointer-events:none;z-index:4;",t.classList.add("tz-anim-clip"),t.appendChild(d),s.style.transform="translateX("+a*100+"%)";var u="transform 240ms cubic-bezier(0.22,1,0.36,1), opacity 240ms ease";w.requestAnimationFrame(function(){w.requestAnimationFrame(function(){d.style.transition=u,s.style.transition=u,d.style.transform="translateX("+-a*38+"%)",d.style.opacity="0",s.style.transform="translateX(0)"})});var p=t.querySelector(".tz-title");p&&p.classList.add(a>0?"is-anim-l":"is-anim-r"),setTimeout(function(){l===Le&&(d.parentNode&&d.remove(),s.style.transition="",s.style.transform="",t.classList.remove("tz-anim-clip"))},290)}}if(a&&!i&&c.view==="stats"){var h=t.querySelector(".tz-stats-anim");if(h){Le+=1;var x=Le;t.classList.add("tz-anim-clip"),h.classList.add(a>0?"is-sanim-l":"is-sanim-r"),setTimeout(function(){x===Le&&t.classList.remove("tz-anim-clip")},340)}}for(var y=t.querySelectorAll(".tz-switch button[data-view]"),z=0;z<y.length;z+=1)(function(P){P.addEventListener("click",function(){ye(P.getAttribute("data-view"))})})(y[z]);try{var v=t.querySelector(".tz-switch"),_=v&&v.querySelector("button.is-active");v&&_&&v.scrollWidth>v.clientWidth+2&&(v.scrollLeft=Math.max(0,_.offsetLeft-(v.clientWidth-_.clientWidth)/2))}catch{}if(c.view==="stats"){for(var N=t.querySelectorAll(".tz-stats-seg button[data-statsrange]"),m=0;m<N.length;m+=1)(function(P){P.addEventListener("click",function(){var B=P.getAttribute("data-statsrange");B!==c.statsRange&&(c.statsRange=B,c.statsRefISO=null,c.statsData=null,G())})})(N[m]);for(var L=t.querySelectorAll(".tz-stats-arrow[data-stats-nav]"),D=0;D<L.length;D+=1)(function(P){P.addEventListener("click",function(){if(!(P.disabled||P.classList.contains("is-off"))){var B=parseInt(P.getAttribute("data-stats-nav"),10)||0;B&&Kr(B)}})})(L[D])}var C=g.getElementById("tzPrev"),I=g.getElementById("tzNext"),E=g.getElementById("tzToday");C&&C.addEventListener("click",function(){ki(-1)}),I&&I.addEventListener("click",function(){ki(1)});var S=function(){c.anchorISO=Q(),c.selectedISO=Q(),Ni(),G()};E&&E.addEventListener("click",S);var j=g.getElementById("tzTodayM");if(j&&j.addEventListener("click",S),c.view==="waitlist"){var A=g.getElementById("tzWlNewList");A&&A.addEventListener("click",function(){so()});for(var $=t.querySelectorAll("[data-wl-toggle]"),et=0;et<$.length;et+=1)(function(P){P.addEventListener("click",function(B){if(!(B.target&&B.target.closest&&B.target.closest("button"))){var U=P.getAttribute("data-wl-toggle")||"",at=P.closest(".tz-wl__card");if(at){var J=!at.classList.contains("is-collapsed");at.classList.toggle("is-collapsed",J),oo(U,J)}}})})($[et]);for(var Z=t.querySelectorAll("[data-wl-schedall]"),W=0;W<Z.length;W+=1)(function(P){P.addEventListener("click",function(){var B=Pt(P.getAttribute("data-wl-schedall")||""),U=(c.waitlist||[]).filter(function(at){var J=at.procedureType&&at.procedureType.trim()||"Bez typu procedury";return Pt(J)===B});U.length&&Lr(U)})})(Z[W]);for(var K=t.querySelectorAll("[data-wl-dellist]"),X=0;X<K.length;X+=1)(function(P){P.addEventListener("click",function(){var B=P.getAttribute("data-wl-dellist")||"",U=!0;try{U=w.confirm("Usun\u0105\u0107 pust\u0105 list\u0119 \u201E"+B+"\u201D?")}catch{U=!0}if(U){var at=tt();!at||typeof at.removeWaitlistList!="function"||(P.disabled=!0,waitlistStored(at.removeWaitlistList(B)).then(function(){G()}).catch(function(J){P.disabled=!1;try{w.alert("Nie uda\u0142o si\u0119 usun\u0105\u0107 listy: "+(J&&J.message?J.message:J))}catch{}G()}))}})})(K[X]);for(var nt=t.querySelectorAll("[data-wl-addto]"),mt=0;mt<nt.length;mt+=1)(function(P){P.addEventListener("click",function(){var B=P.getAttribute("data-wl-addto")||"";Dr({procedureType:B==="Bez typu procedury"?"":B})})})(nt[mt]);for(var jt=t.querySelectorAll("[data-wl-sched]"),kt=0;kt<jt.length;kt+=1)(function(P){P.addEventListener("click",function(){var B=P.getAttribute("data-wl-sched")||"";B&&B!=="Bez typu procedury"&&Sr(B)})})(jt[kt]);for(var st=function(P){for(var B=c.waitlist||[],U=0;U<B.length;U+=1)if(B[U].id===P)return B[U];return null},Wt=t.querySelectorAll("[data-wl-edit]"),xe=0;xe<Wt.length;xe+=1)(function(P){P.addEventListener("click",function(){var B=st(P.getAttribute("data-wl-edit"));B&&Dr(B)})})(Wt[xe]);for(var je=t.querySelectorAll("[data-wl-del]"),ea=0;ea<je.length;ea+=1)(function(P){P.addEventListener("click",function(){var B=st(P.getAttribute("data-wl-del"));if(B){var U=!0;try{U=w.confirm("Usun\u0105\u0107 z listy oczekuj\u0105cych: "+(B.patientName||"pacjent")+" \u2014 "+(B.procedureType||"procedura")+"?")}catch{U=!0}if(U){var at=tt();!at||typeof at.removePatientNote!="function"||(P.disabled=!0,Promise.resolve(at.removePatientNote(B.id)).then(function(){G()}).catch(function(J){P.disabled=!1;try{w.alert("Nie uda\u0142o si\u0119 usun\u0105\u0107: "+(J&&J.message?J.message:J))}catch{}}))}}})})(je[ea]);for(var we=function(){var P=Object.keys(c.waitlistSel||{}).filter(function(at){return c.waitlistSel[at]}).length,B=t.querySelector(".tz-wl__selcount"),U=g.getElementById("tzWlSchedule");B&&(B.textContent=P?"Zaznaczono "+P:"Zaznacz pacjent\xF3w, aby um\xF3wi\u0107 ich razem"),U&&(U.disabled=!P)},aa=t.querySelectorAll(".tz-wl__chk[data-wl-sel]"),ia=0;ia<aa.length;ia+=1)(function(P){P.addEventListener("change",function(){var B=P.getAttribute("data-wl-sel");P.checked?c.waitlistSel[B]=!0:delete c.waitlistSel[B];var U=P.closest(".tz-wl__row");U&&U.classList.toggle("is-sel",P.checked),we()})})(aa[ia]);var jt=g.getElementById("tzWlSchedule");jt&&jt.addEventListener("click",function(){var P=(c.waitlist||[]).filter(function(B){return c.waitlistSel[B.id]});P.length&&Lr(P)})}var Et=g.getElementById("tzOverdueHead");Et&&Et.addEventListener("click",function(){var P=g.getElementById("tzOverdue");P&&P.classList.toggle("is-open")});for(var re=t.querySelectorAll(".tz-cell"),_e=0;_e<re.length;_e+=1)(function(P){P.addEventListener("click",function(B){var U=B&&B.target&&B.target.closest?B.target.closest(".tz-chip--more"):null;if(U){B.stopPropagation(),rr(U,e);return}var at=P.getAttribute("data-day"),J=Date.now();if(!At()&&Da.iso===at&&J-Da.t<350){Da={iso:null,t:0},vo(at);return}Da={iso:at,t:J},c.selectedISO=at,xt()})})(re[_e]);var qe=g.getElementById("tzSplitClose");qe&&qe.addEventListener("click",function(){mi(!0)});var Te=g.getElementById("tzSplitOpenDay");Te&&Te.addEventListener("click",function(){c.anchorISO=Te.getAttribute("data-day")||Q(),ye("day")});var ne=t.querySelector(".tz-split");ne&&(fi?(fi=!1,w.requestAnimationFrame(function(){w.requestAnimationFrame(function(){ne.classList.add("is-open")})})):(ne.style.transition="none",ne.classList.add("is-open"),w.requestAnimationFrame(function(){ne.style.transition=""})));var Gt=g.getElementById("tzOpenDayView");Gt&&Gt.addEventListener("click",function(){c.anchorISO=Gt.getAttribute("data-day")||Q(),ye("day")});for(var qt=t.querySelectorAll("[data-goto-day]"),oe=0;oe<qt.length;oe+=1)(function(P){P.addEventListener("click",function(){c.anchorISO=P.getAttribute("data-goto-day"),ye("day")})})(qt[oe]);for(var Tt=t.querySelectorAll("[data-mini-month]"),Me=0;Me<Tt.length;Me+=1)(function(P){P.addEventListener("click",function(){var B=parseInt(P.getAttribute("data-mini-month"),10)||0,U=H(c.anchorISO),at=new Date(U.getFullYear(),U.getMonth()+B+1,0).getDate(),J=Math.min(U.getDate(),at);Ve=B>0?1:-1,c.anchorISO=R(new Date(U.getFullYear(),U.getMonth()+B,J)),Ni(),G()})})(Tt[Me]);var wt=g.getElementById("tzSearchBtn");wt&&wt.addEventListener("click",function(){if(c.searchOpen=!c.searchOpen,c.searchOpen?Xr():Ca(),xt(),c.searchOpen)try{g.getElementById("tzSearchInput").focus()}catch{}});var Yt=g.getElementById("tzSearchInput");Yt&&(Yt.addEventListener("input",function(){c.searchQ=Yt.value||"",Ei&&clearTimeout(Ei),Ei=setTimeout(Go,220)}),Yt.addEventListener("keydown",function(P){P.key==="Escape"&&(P.stopPropagation(),c.searchOpen=!1,Ca(),xt())}));var ra=g.getElementById("tzSearchClear");ra&&ra.addEventListener("click",function(){c.searchOpen=!1,Ca(),xt()});var Ht=g.getElementById("tzAddBtn");Ht&&Ht.addEventListener("click",function(){He(er())});var Pa=g.getElementById("tzPrintBtn");Pa&&Pa.addEventListener("click",function(){To()});var Be=g.getElementById("tzFab");Be&&Be.addEventListener("click",function(){He(er())});for(var ke=t.querySelectorAll("[data-add-day]"),it=0;it<ke.length;it+=1)(function(P){P.addEventListener("click",function(B){B.stopPropagation(),He(P.getAttribute("data-add-day"),P.getAttribute("data-add-time")||null)})})(ke[it]);for(var na=t.querySelectorAll("[data-abs-day]"),le=0;le<na.length;le+=1)(function(P){P.addEventListener("click",function(B){B.stopPropagation(),eo(P,P.getAttribute("data-abs-day"))})})(na[le]);_r(t,e),ao(t),TzRenderSelection(t,TzPreviousFocus)}}function Zo(t){t.innerHTML='<div class="terminarz-locked"><div class="terminarz-locked__icon">\u{1F512}</div><p class="terminarz-locked__title">Zaloguj si\u0119, aby zobaczy\u0107 terminarz</p><p class="terminarz-locked__desc">Terminy kontroli s\u0105 zaszyfrowane i dost\u0119pne tylko po odblokowaniu konta.</p></div>'}function ye(t){t!=="month"&&t!=="week"&&t!=="day"&&t!=="waitlist"&&t!=="stats"&&(t="month"),(t==="week"||t==="day")&&c.view==="month"&&/^\d{4}-\d{2}-\d{2}$/.test(c.selectedISO||"")&&(c.anchorISO=c.selectedISO),c.view=t,c.splitISO=null,c.searchOpen=!1,Ca();try{w.localStorage.setItem(Ja,t)}catch{}Qr(),G()}function ki(t){Ve=t>0?1:-1,c.splitISO=null;var e=H(c.anchorISO);c.view==="week"?c.anchorISO=R(new Date(e.getFullYear(),e.getMonth(),e.getDate()+t*7)):c.view==="day"?c.anchorISO=R(new Date(e.getFullYear(),e.getMonth(),e.getDate()+t)):c.anchorISO=R(new Date(e.getFullYear(),e.getMonth()+t,1)),Ni(),G()}function Kr(t){if(t){var e=c.statsRange||"month",a=H(c.statsRefISO||Q())||new Date,i=H(Q())||new Date,r;if(e==="week"?r=new Date(a.getFullYear(),a.getMonth(),a.getDate()+t*7):e==="year"?r=new Date(a.getFullYear()+t,a.getMonth(),1):r=new Date(a.getFullYear(),a.getMonth()+t,1),t>0){var n=Qe(e,R(r)).start,o=Qe(e,R(i)).start;if(n>o)return}Ve=t>0?1:-1,c.statsRefISO=R(r),G()}}var Ei=null;function Kt(){var t=g.getElementById("tzSearchResults");if(!t){xt();try{var e=g.getElementById("tzSearchInput");e&&(e.focus(),e.setSelectionRange(e.value.length,e.value.length))}catch{}return}var a={},i=g.createElement("div");i.innerHTML=Ir(a),t.replaceWith(i.firstChild);var r=g.getElementById("tzSearchResults");r&&_r(r,a)}function Ca(){c.searchQ="",c.searchResults=[],c.searchPatients=[],c.searchSelPid=null,c.searchSelName=null,c.searchTlPid=null,c.searchTlName=null,c.searchTlEvents=[],ta=null}var ta=null;function Xr(){var t=tt();return ta||!t||typeof t.listPatients!="function"?Promise.resolve():t.listPatients().then(function(e){ta=(e||[]).map(function(a){return{patientId:a.patientId,name:a.header&&typeof a.header.name=="string"&&a.header.name?a.header.name:"(bez imienia)"}})}).catch(function(){ta=[]})}function Ko(t){var e=Ot(t),a=[];return(ta||[]).forEach(function(i){Ot(i.name).indexOf(e)>=0&&a.push(i)}),a.slice(0,3)}function Xo(t,e){var a=tt();if(c.searchTlPid=t,c.searchTlName=e,c.searchTlEvents=[],!a||typeof a.listPatientNotesForPatient!="function"){Kt();return}a.listPatientNotesForPatient(t).then(function(i){c.searchTlEvents=(i||[]).filter(function(r){return r&&r.dueDateISO}),Kt()}).catch(function(){Kt()})}function Go(){if(c.searchOpen){var t=tt(),e=c.searchQ.trim();if(c.searchTlPid=null,c.searchTlName=null,c.searchTlEvents=[],c.searchSelPid=null,c.searchSelName=null,e.length<2||!t||typeof t.searchPatientNotes!="function"){c.searchResults=[],c.searchPatients=[],Kt();return}Promise.all([t.searchPatientNotes(e),Xr()]).then(function(a){c.searchResults=a[0]||[],c.searchPatients=Ko(e),Kt()}).catch(function(){c.searchResults=[],c.searchPatients=[],Kt()})}}/* Search opens a saved event, never its editor. These readable boundaries own
 * only navigation, read completion and selection; calendar time rules stay in
 * their existing renderers. A return callback belongs to the source AuthUI. */
var TzNavigation = null, TzNavigationSequence = 0, TzOwnerEpoch = 0, TzWatchedVault = null;
var TzReadSequence = 0, TzPendingRead = null, TzLastRead = null, TzTargetSequence = 0;
var TzInteractionRevision = 0;
function TzRecordInteraction(event) { if (event && event.isTrusted === true) TzInteractionRevision += 1; }
if (g.addEventListener) ['pointerdown', 'keydown', 'wheel', 'touchstart', 'touchmove'].forEach(function (type) {
  g.addEventListener(type, TzRecordInteraction, { capture: true, passive: true });
});
function TzMayFocus(navigation) {
  return navigation.interactionRevision === TzInteractionRevision
    && (!g.activeElement || g.activeElement === g.body || g.activeElement === navigation.focusOrigin);
}
function TzResetNavigation() {
  TzSuspendDelete();
  for (const id of TzDraftOverlays) {
    const overlay = g.getElementById(id);
    if (!overlay) continue;
    if (overlay.__tzReserveApply) w.removeEventListener("resize", overlay.__tzReserveApply);
    overlay.__tzReleaseDraft?.();
    overlay.remove();
  }
  c.waitlist = []; c.waitlistSel = {}; c.waitlistSchedules = {}; c.waitlistLists = {};
  TzOwnerEpoch += 1; TzNavigationSequence += 1; TzReadSequence += 1;
  TzNavigation = null; c.selectedEventId = null;
  c.notesByDay = {}; c.overdue = []; c.monthCounts = {}; c.statsData = null; bt = {};
  c.searchResults = []; c.searchTlEvents = [];
}
function TzWatchOwner(vault) {
  if (!vault || TzWatchedVault === vault) return;
  TzWatchedVault = vault;
  function changed() { if (tt() === vault) TzResetNavigation(); }
  if (typeof vault.onLock === 'function') vault.onLock(changed);
  if (typeof vault.onUnlock === 'function') vault.onUnlock(changed);
}
function TzOwner() {
  var vault = tt(); TzWatchOwner(vault);
  if (!vault || !vault.isUnlocked || !vault.isUnlocked()) return null;
  try {
    var user = typeof vault.getCurrentUser === 'function' ? vault.getCurrentUser() : null;
    if (typeof vault.getCurrentUser === 'function' && (!user || !user.userId)) return null;
    return { vault: vault, userId: user && user.userId, epoch: TzOwnerEpoch,
      session: typeof vault.captureSyncOperationSession === 'function' ? vault.captureSyncOperationSession() : null };
  } catch (_) { return null; }
}
function TzOwnerCurrent(owner) {
  if (!owner || tt() !== owner.vault || owner.epoch !== TzOwnerEpoch) return false;
  try {
    if (!owner.vault.isUnlocked()) return false;
    var user = typeof owner.vault.getCurrentUser === 'function' ? owner.vault.getCurrentUser() : null;
    if (owner.userId && (!user || user.userId !== owner.userId)) return false;
    if (owner.session && typeof owner.vault.assertSyncOperationSession === 'function') owner.vault.assertSyncOperationSession(owner.session);
    return true;
  } catch (_) { return false; }
}
function TzNavigationCurrent(navigation) {
  if (!navigation || navigation !== TzNavigation || navigation.sequence !== TzNavigationSequence || !TzOwnerCurrent(navigation.owner)) return false;
  try { return !navigation.isCurrent || navigation.isCurrent() === true; } catch (_) { return false; }
}
function TzOpenCurrent(navigation) {
  return TzNavigationCurrent(navigation) && (!navigation.day || c.view === 'day' && c.anchorISO === navigation.day && c.selectedEventId === navigation.noteId && !c.searchOpen && !c.splitISO && !g.getElementById('tzNewTermOverlay'));
}
// Visibility of the browser tab does not identify the active shell pane.
// Keep data-change signals, but defer read-only calendar work in retained panes.
var TzRefreshDirty = false, TzRecapDirty = false;
function TzFrameVisible() {
  if (g.hidden === true) return false;
  try { var frame = w.frameElement; return !frame || !frame.hidden && (!frame.style || frame.style.display !== 'none'); }
  catch (_) { return false; }
}
function TzReadVisible(read) { return TzFrameVisible() || !!(read && read.navigation && TzNavigationCurrent(read.navigation)); }
if (g.addEventListener) g.addEventListener("vilda:patient-context-changed", TzReviewDrafts);
function TzVisibilityChanged() {
  TzReviewDrafts();
  if (!TzFrameVisible()) {
    TzSuspendDelete();
    TzRefreshDirty = true;
    TzCancelTarget();
    if (TzPendingRead) { TzPendingRead.resolve({ loaded: false, reason: 'superseded' }); TzPendingRead = null; }
    return;
  }
  TzOfferDeleteReview();
  if (TzRefreshDirty) { TzRefreshDirty = false; TzRefreshOnEntry(); }
  if (TzRecapDirty) { TzRecapDirty = false; w.setTimeout(_i, 0); }
}
var TzReceivedUnlock = false;
function TzWaitingForSession() {
  return !TzReceivedUnlock && TzAuthBootPending();
}
function TzAuthBootPending() {
  var auth = w.VildaAuthUI;
  return !!(auth && typeof auth.isBootReady === 'function' && !auth.isBootReady());
}
function TzShowLoading(root) {
  if (!root.querySelector('[data-tz-loading]')) {
    root.innerHTML = '<p class="terminarz-loading" role="status" data-tz-loading>Wczytywanie terminarza…</p>';
  }
}
// Unlock, the initial pageshow and the end of AuthUI boot can all report the
// same session. A changed owner, query, visibility or failed read needs a retry.
function TzRefreshOnEntry() {
  var read = TzLastRead;
  if (read && TzReadCurrent(read) && (!read.result || read.result.loaded)) return read.promise;
  return G();
}
function TzReadCapture() {
  return { sequence: ++TzReadSequence, owner: TzOwner(), view: c.view, anchor: c.anchorISO, range: Fn(),
    statsRange: c.statsRange, statsRef: c.statsRefISO, search: uo(), query: c.searchQ.trim(), timeline: c.searchTlPid,
    navigation: TzNavigationCurrent(TzNavigation) ? TzNavigation : null };
}
function TzReadCurrent(read) {
  return !!read && read.sequence === TzReadSequence && TzOwnerCurrent(read.owner) && read.view === c.view && read.anchor === c.anchorISO
    && (read.view !== 'stats' || read.statsRange === c.statsRange && read.statsRef === c.statsRefISO)
    && (!read.search || read.query === c.searchQ.trim() && read.timeline === c.searchTlPid)
    && (!read.navigation || TzNavigationCurrent(read.navigation)) && TzReadVisible(read);
}
function TzSelectedLanes(items, maximum) {
  if (!TzNavigationCurrent(TzNavigation)) return;
  var selected = items.find(function (item) { return item.n.id === c.selectedEventId; });
  if (!selected || selected.lane < maximum - 1) return;
  var selectedLane = selected.lane;
  items.forEach(function (item) { if (item.lane === selectedLane) item.lane = 0; else if (item.lane === 0) item.lane = selectedLane; });
}
function TzSelectedAllDay(host) {
  var sticky = host && host.querySelector('.tz-allday-stick');
  return !!(TzNavigationCurrent(TzNavigation) && sticky && c.selectedEventId && Array.from(sticky.querySelectorAll('[data-note-id]')).some(function (node) { return node.getAttribute('data-note-id') === c.selectedEventId; }));
}
function TzInstallSelectionStyle() {
  if (!g.createElement || g.getElementById('tz-search-selection-style')) return;
  var style = g.createElement('style'); style.id = 'tz-search-selection-style';
  style.textContent = '.tz-event-selected{outline:2px solid #00838d!important;outline-offset:2px;box-shadow:0 0 0 4px rgba(0,131,141,.15)!important}.tz-hcard--band.tz-event-selected{z-index:8!important}.tz-search-navigation{display:flex;align-items:center;flex-wrap:wrap;gap:12px;margin:0 0 14px;padding:10px 12px;border:1px solid #cfe0e2;border-radius:10px;background:#f3faf9}.tz-search-navigation button{border:0;background:transparent;color:#00838d;font:inherit;cursor:pointer;padding:6px 0}.tz-search-navigation p{margin:0}.tz-selected-summary{min-width:0;flex:1 1 220px;overflow-wrap:anywhere;white-space:normal}.tz-selected-summary strong,.tz-selected-summary span{display:block;max-width:100%;overflow-wrap:anywhere}.tz-selected-summary span{font-size:.88em;margin-top:4px}.tz-selected-absence{padding:12px;margin:8px 0;border-radius:8px;background:#fff7df;color:#4c4223;white-space:pre-wrap;overflow-wrap:anywhere}';
  var head = g.head || g.documentElement; if (head && head.appendChild) head.appendChild(style);
}
function TzVisible(node) {
  if (!node || node.isConnected === false) return false;
  if (node.closest && node.closest('.tz-vbody--ghost, .tz-tail-row')) return false;
  if (typeof node.getClientRects === 'function') return node.getClientRects().length > 0;
  return !('offsetParent' in node) || node.offsetParent !== null;
}
function TzSelectedNode(host) {
  if (!host || !c.selectedEventId) return null;
  return Array.from(host.querySelectorAll('[data-note-id]')).find(function (node) {
    return node.getAttribute('data-note-id') === c.selectedEventId && TzVisible(node);
  }) || null;
}
function TzCaptureSelectionFocus(host) {
  var active = g.activeElement;
  if (!host || !active || !host.contains || !host.contains(active)) return null;
  if (active.getAttribute && active.getAttribute('data-tz-search-return') === 'true') return 'return';
  var item = active.closest && active.closest('[data-note-id]');
  return item && item.getAttribute('data-note-id') === c.selectedEventId ? 'event' : null;
}
function TzRenderSelection(host, previousFocus) {
  if (!host || !g.createElement) return null;
  var navigation = TzNavigation;
  var oldBar = host.querySelector('[data-tz-search-navigation]'); if (oldBar) oldBar.remove();
  Array.from(host.querySelectorAll('.tz-event-selected')).forEach(function (item) { item.classList.remove('tz-event-selected'); item.removeAttribute('aria-current'); item.removeAttribute('tabindex'); });
  if (!TzNavigationCurrent(navigation)) {
    c.selectedEventId = null;
    var oldAbsence = host.querySelector('.tz-selected-absence'); if (oldAbsence) oldAbsence.remove();
    return null;
  }
  TzInstallSelectionStyle();
  var note = (c.notesByDay[c.anchorISO] || []).find(function (item) { return item.id === c.selectedEventId; });
  if (navigation.onReturn || navigation.message || note) {
    var bar = g.createElement('div'); bar.className = 'tz-search-navigation'; bar.setAttribute('data-tz-search-navigation', 'true');
    if (navigation.onReturn) {
      var back = g.createElement('button'); back.type = 'button'; back.setAttribute('data-tz-search-return', 'true');
      back.textContent = '← Wróć do Szukaj'; back.disabled = !!navigation.returning;
      back.addEventListener('click', function () { TzReturn(navigation); }); bar.appendChild(back);
    }
    if (note) {
      var summary = g.createElement('div'); summary.className = 'tz-selected-summary'; summary.setAttribute('data-tz-selected-summary', note.id);
      var fullTitle = g.createElement('strong'); fullTitle.textContent = note.title || zt[note.category] || 'Wydarzenie'; summary.appendChild(fullTitle);
      var meta = g.createElement('span'); meta.textContent = [vt(note), note.dueTime ? Ne(note) || note.dueTime : 'Cały dzień'].filter(Boolean).join(' · '); summary.appendChild(meta);
      bar.appendChild(summary);
    }
    if (navigation.message) { var message = g.createElement('p'); message.setAttribute('role', 'status'); message.textContent = navigation.message; bar.appendChild(message); }
    host.insertBefore(bar, host.firstChild);
  }
  if (note && me(note) && c.view === 'day' && !host.querySelector('.tz-selected-absence')) {
    var absence = g.createElement('div'); absence.className = 'tz-selected-absence'; absence.setAttribute('data-note-id', note.id);
    absence.textContent = [vt(note), note.title || 'Nieobecność'].filter(Boolean).join('\n');
    var day = host.querySelector('.tz-day-panel'); if (day) day.insertBefore(absence, day.firstChild);
  }
  var sticky = host.querySelector('.tz-allday-stick'); if (sticky && TzSelectedAllDay(host)) sticky.classList.remove('is-collapsed');
  var selected = TzSelectedNode(host);
  if (selected) { selected.classList.add('tz-event-selected'); selected.setAttribute('aria-current', 'true'); selected.setAttribute('tabindex', '-1'); }
  var focus = previousFocus === 'return' ? host.querySelector('[data-tz-search-return]') : previousFocus === 'event' ? selected : null;
  if (focus && focus.focus) focus.focus({ preventScroll: true });
  return selected;
}
async function TzReturn(navigation) {
  if (!TzNavigationCurrent(navigation) || navigation.returning || !navigation.onReturn) return false;
  navigation.returning = true; TzRenderSelection(te());
  try {
    var returned = await navigation.onReturn(navigation.returnToken);
    if (navigation === TzNavigation) {
      navigation.returning = false;
      if (returned !== false) { TzNavigation = null; c.selectedEventId = null; }
      else navigation.message = 'Nie udało się wrócić do wyszukiwania. Spróbuj ponownie.';
      xt();
    }
    return returned !== false;
  } catch (_) {
    if (navigation === TzNavigation) { navigation.returning = false; navigation.message = 'Nie udało się wrócić do wyszukiwania. Spróbuj ponownie.'; TzRenderSelection(te()); }
    return false;
  }
}
function TzOpenFailure(navigation, reason) {
  if (navigation !== TzNavigation || !TzNavigationCurrent(navigation)) return { opened: false, reason: 'superseded' };
  c.selectedEventId = null; navigation.day = null;
  navigation.message = reason === 'undated' ? 'Ten wpis nie ma ustalonego terminu.' : reason === 'read-error' ? 'Nie udało się odczytać wydarzenia. Spróbuj ponownie.' : 'Nie można odnaleźć tego wydarzenia w Terminarzu.';
  xt(); return { opened: false, reason: reason };
}
function TzShowNavigationDay(date, noteId) {
  c.anchorISO = date; c.selectedISO = date; c.view = 'day'; c.splitISO = null;
  c.searchOpen = false; Ca(); c.selectedEventId = noteId; Ve = 0; Ni();
}
async function TzOpenEvent(options) {
  options = options || {};
  var navigation = { sequence: ++TzNavigationSequence, owner: TzOwner(), noteId: typeof options.noteId === 'string' ? options.noteId : '',
    expectedPatientId: options.expectedPatientId, returnToken: options.returnToken || null,
    interactionRevision: TzInteractionRevision, focusOrigin: g.activeElement,
    isCurrent: typeof options.isCurrent === 'function' ? options.isCurrent : null,
    onReturn: typeof options.onReturn === 'function' ? options.onReturn : null, day: null, message: null, returning: false };
  TzNavigation = navigation; c.selectedEventId = null;
  if (!navigation.owner) { TzNavigation = null; xt(); return { opened: false, reason: 'locked' }; }
  if (!TzNavigationCurrent(navigation)) return { opened: false, reason: 'superseded' };
  TzRenderSelection(te());
  try {
    var note = await navigation.owner.vault.getPatientNote(navigation.noteId);
    if (!TzNavigationCurrent(navigation)) return { opened: false, reason: 'superseded' };
    if (!note || note.id !== navigation.noteId) return TzOpenFailure(navigation, 'missing');
    if (navigation.expectedPatientId && note.patientId !== navigation.expectedPatientId) return TzOpenFailure(navigation, 'patient-mismatch');
    if (note.careContext && ['plan', 'step', 'decision'].indexOf(note.careContext.role) >= 0) return TzOpenFailure(navigation, 'not-calendar');
    var date = pt(note);
    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date) || R(H(date)) !== date) return TzOpenFailure(navigation, 'undated');
    navigation.day = date;
    TzShowNavigationDay(date, note.id);
    var pending = G(), result;
    for (;;) {
      result = await pending;
      if (!TzOpenCurrent(navigation)) return { opened: false, reason: 'superseded' };
      if (TzLastRead && TzLastRead.promise !== pending) { pending = TzLastRead.promise; continue; }
      break;
    }
    if (!result.loaded) return TzOpenFailure(navigation, result.reason === 'read-error' ? 'read-error' : 'unavailable');
    var currentNote = (c.notesByDay[date] || []).find(function (item) { return item.id === note.id; });
    if (!currentNote) return TzOpenFailure(navigation, 'not-calendar');
    if (navigation.expectedPatientId && currentNote.patientId !== navigation.expectedPatientId) return TzOpenFailure(navigation, 'patient-mismatch');
    var selected = TzRenderSelection(te());
    if (!selected) return TzOpenFailure(navigation, 'unavailable');
    if (TzMayFocus(navigation)) {
      if (selected.scrollIntoView) { try { selected.scrollIntoView({ block: 'center', behavior: 'instant' }); } catch (_) { selected.scrollIntoView({ block: 'center', behavior: 'auto' }); } }
      if (selected.focus) selected.focus({ preventScroll: true });
    }
    return { opened: true };
  } catch (_) {
    return TzNavigationCurrent(navigation) ? TzOpenFailure(navigation, 'read-error') : { opened: false, reason: 'superseded' };
  }
}
async function TzRunRefresh() {
  La = true;
  try {
    while (TzPendingRead) {
      var read = TzPendingRead; TzPendingRead = null;
      var result;
      try { result = await In(read); } catch (_) { result = { loaded: false, reason: 'read-error' }; }
      try {
        if (result.loaded && TzReadCurrent(read) && read.search) {
          var vault = read.owner.vault;
          if (typeof vault.searchPatientNotes === 'function') {
            try {
              var searchResults = await vault.searchPatientNotes(read.query);
              if (TzReadCurrent(read)) c.searchResults = searchResults || [];
            } catch (_) { /* Retain this local Search's last readable results. */ }
          }
          if (TzReadCurrent(read) && read.timeline && typeof vault.listPatientNotesForPatient === 'function') {
            try {
              var events = await vault.listPatientNotesForPatient(read.timeline);
              if (TzReadCurrent(read)) c.searchTlEvents = (events || []).filter(function (item) { return item && item.dueDateISO; });
            } catch (_) { /* Timeline failure must not replace its last read. */ }
          }
        }
      } catch (_) { /* Completion is resolved even when a host API disappears. */ }
      if (!TzReadCurrent(read)) result = { loaded: false, reason: 'superseded' };
      else { try { xt(); } catch (_) { result = { loaded: false, reason: 'read-error' }; } }
      if (read.reader && typeof read.reader.dispose === 'function') { read.reader.dispose(); read.reader = null; }
      read.result = result;
      read.resolve(result);
    }
  } finally { La = false; if (TzPendingRead) TzRunRefresh(); }
}

function TzCancelTarget() {
  TzTargetSequence += 1; TzNavigationSequence += 1; TzReadSequence += 1;
  TzNavigation = null; c.selectedEventId = null; TzRenderSelection(te());
}
function TzCalendarTarget(href) {
  try {
    var URLType = w.URL || (typeof URL === 'function' ? URL : null);
    if (!URLType || !w.location) return null;
    var url = new URLType(String(href || ''), w.location.href);
    if (url.origin !== w.location.origin || url.pathname !== w.location.pathname) return null;
    if (url.hash === '#vilda-day=today') return { today: true };
    var values = new URLSearchParams(url.hash.slice(1));
    var keys = Array.from(values.keys());
    if (keys.length !== 2 || keys.indexOf('vilda-event') < 0 || keys.indexOf('vilda-search-return') < 0) return null;
    var noteId = values.get('vilda-event'), token = values.get('vilda-search-return');
    return noteId && token ? { noteId: noteId, token: token } : null;
  } catch (_) { return null; }
}
function TzTargetCurrent(sequence, guard) {
  if (sequence !== TzTargetSequence) return false;
  try { return !guard || guard() === true; } catch (_) { return false; }
}
function TzTargetAuth() {
  try { if (w.top && w.top !== w && w.top.VildaAuthUI) return w.top.VildaAuthUI; } catch (_) {}
  return w.VildaAuthUI || null;
}
function TzUnavailableTarget(sequence, guard) {
  if (!TzTargetCurrent(sequence, guard)) return false;
  var owner = TzOwner(); if (!owner) return false;
  TzNavigation = { sequence: ++TzNavigationSequence, owner: owner, noteId: '', day: null,
    isCurrent: function () { return TzTargetCurrent(sequence, guard); }, onReturn: null,
    message: 'Nie można otworzyć tego wydarzenia z wyszukiwania. Odśwież wyniki i spróbuj ponownie.' };
  c.selectedEventId = null; TzRenderSelection(te()); return false;
}
async function TzReceiveTarget(href, guard) {
  var target = TzCalendarTarget(href), sequence = ++TzTargetSequence;
  if (!target) return false;
  if (target.today) {
    if (!TzTargetCurrent(sequence, guard)) return false;
    TzCancelTarget();
    TzShowNavigationDay(Q(), null);
    return (await G()).loaded;
  }
  var auth = null;
  for (var attempt = 0; attempt < 240 && TzTargetCurrent(sequence, guard); attempt += 1) {
    auth = TzTargetAuth();
    if (Nt() && auth && typeof auth.resolveSearchCalendarTarget === 'function' && (!auth.isBootReady || auth.isBootReady())) break;
    auth = null;
    await new Promise(function (resolve) { w.setTimeout(resolve, 50); });
  }
  if (!TzTargetCurrent(sequence, guard)) return false;
  if (!auth) return TzUnavailableTarget(sequence, guard);
  try {
    var bridge = await auth.resolveSearchCalendarTarget(target.token);
    if (!TzTargetCurrent(sequence, guard)) return false;
    if (!bridge || bridge.expectedNoteId && bridge.expectedNoteId !== target.noteId) return TzUnavailableTarget(sequence, guard);
    function current() {
      return TzTargetCurrent(sequence, guard) && typeof bridge.isCurrent === 'function' && bridge.isCurrent() === true;
    }
    if (!current()) return false;
    var result = await TzOpenEvent({ noteId: target.noteId, expectedPatientId: bridge.expectedPatientId,
      returnToken: target.token, isCurrent: current, onReturn: bridge.onReturn });
    return result.opened;
  } catch (_) { return TzUnavailableTarget(sequence, guard); }
}
// Register before boot/readiness; cold and retained shell frames share the same
// parser. The source bridge validates its own opaque ticket after every await.
if (w.addEventListener) w.addEventListener('vilda:shell-navigate-target', function (event) {
  var detail = event && event.detail || {};
  TzReceiveTarget(detail.href, typeof detail.isCurrent === 'function' ? detail.isCurrent : null);
});
if (w.addEventListener) w.addEventListener('hashchange', function () {
  try { if (w.top && w.top !== w) return; } catch (_) { return; }
  TzCancelTarget();
  if (TzCalendarTarget(w.location.href)) TzReceiveTarget(w.location.href);
});
try {
  if (w.frameElement && typeof w.MutationObserver === 'function') {
    var TzFrame = w.frameElement;
    var TzFrameObserver = new w.MutationObserver(function () {
      TzVisibilityChanged();
    });
    TzFrameObserver.observe(TzFrame, { attributes: true, attributeFilter: ['hidden', 'style', 'class'] });
  }
} catch (_) {}


var La=!1,Ac=!1,Ad=!1;function G() {
  if (!Nt() || TzWaitingForSession()) { xt(); return Promise.resolve({ loaded: false, reason: 'locked' }); }
  // Explicit event navigation can be prepared before the shell reveals its pane.
  if (!TzFrameVisible() && !TzNavigationCurrent(TzNavigation)) { TzRefreshDirty = true; return Promise.resolve({ loaded: false, reason: 'inactive' }); }
  TzRefreshDirty = false;
  var read = TzReadCapture();
  read.promise = new Promise(function (resolve) { read.resolve = resolve; });
  if (TzPendingRead) TzPendingRead.resolve({ loaded: false, reason: 'superseded' });
  TzPendingRead = read; TzLastRead = read;
  if (!La) TzRunRefresh();
  return read.promise;
}var Gr=!1,Si=!1,ie=null;function Fa(){if(!ie||!/^\d{4}-\d{2}-\d{2}$/.test(ie)){ie=null;return}var t=ie;if(ie=null,c.selectedISO=t,c.view==="day"){c.anchorISO=t;return}if(c.view==="week"){var e=Jt(c.anchorISO);(!e||t<R(e.start)||t>R(e.end))&&(c.anchorISO=t);return}var a=H(c.anchorISO),i=H(t);a&&i&&(a.getFullYear()!==i.getFullYear()||a.getMonth()!==i.getMonth())&&(c.anchorISO=R(new Date(i.getFullYear(),i.getMonth(),1)))}function Ia(t){return Object.assign({view:c.view,anchor:c.anchorISO,sel:c.selectedISO},t||{})}function $r(){try{return w.history&&w.history.state&&w.history.state.tzNav||null}catch{return null}}function Di(){if(!(Gr||!w.addEventListener||!w.history)){Gr=!0;try{w.history.replaceState(Object.assign({},w.history.state||{},{tzNav:Ia()}),"")}catch{}w.addEventListener("popstate",function(t){var e=t&&t.state&&t.state.tzNav||null;if(e){if(e.modal){try{w.history.replaceState(Object.assign({},w.history.state||{},{tzNav:Ia()}),"")}catch{}return}Si=!0;try{Bt()}catch{}Si=!1,c.view=e.view==="week"||e.view==="day"||e.view==="waitlist"?e.view:"month",c.anchorISO=/^\d{4}-\d{2}-\d{2}$/.test(e.anchor||"")?e.anchor:Q(),typeof e.sel=="string"&&/^\d{4}-\d{2}-\d{2}$/.test(e.sel)&&(c.selectedISO=e.sel),Fa();try{w.localStorage.setItem(Ja,c.view)}catch{}G()}})}}function Qr(t){try{Di();var e=$r(),a=Ia(t);if(e&&e.view===a.view&&e.anchor===a.anchor&&!!e.modal==!!a.modal)return;var state=Object.assign({},w.history.state||{},{tzNav:a});if(state.vildaSearchCalendarTarget){var journey=state.vildaSearchCalendarTarget;state.vildaSearchCalendarTarget={token:journey.token,steps:Math.min(1000,Math.max(1,Math.floor(Number(journey.steps)||1))+1)}}w.history.pushState(state,"")}catch{}}function Ni(){try{Di(),w.history.replaceState(Object.assign({},w.history.state||{},{tzNav:Ia()}),"")}catch{}}
var TzReviewKey = 'vilda-tz-delete-review-v2';
var TzSwipe = null, TzReview = null;
var TzRowOwners = new WeakMap();

// Only a live gesture holds an owner and a specific displayed revision. The
// persisted hint can open a row for review. It cannot reach the delete API.
function TzDeleteTarget(note, owner) {
  if (!owner || !owner.userId || !owner.session || typeof owner.vault.assertSyncOperationSession !== 'function' ||
      !TzOwnerCurrent(owner) || !note || !note.id || !note.patientId ||
      !Number.isSafeInteger(note.rev) || note.rev < 0 || !owner.vault.removeExistingPatientNote) return null;
  const request = { id: note.id, patientId: note.patientId, baseRev: note.rev, baseUpdatedAtISO: note.updatedAtISO };
  if (note.patientId === owner.vault.EXTERNAL_PATIENT_ID) request.externalName = note.externalName;
  return { owner, request };
}
async function TzDeleteConfirmed(target) {
  if (!target || !TzOwnerCurrent(target.owner)) return false;
  var applied = false;
  var current = function () { return TzOwnerCurrent(target.owner); };
  try {
    var result = await target.owner.vault.removeExistingPatientNote(target.request, { isCurrent: current });
    applied = result?.removed === true || ['deleted', 'missing'].includes(result?.reason);
    if (current() && !applied) {
      w.alert('Wpis zmienił się. Sprawdź jego aktualną treść w Terminarzu.');
    }
  } catch (_) {
    if (current()) w.alert('Nie udało się usunąć wpisu. Sprawdź go w Terminarzu.');
  }
  if (current()) G();
  return applied;
}
function TzClearReviewHint(raw) {
  try { if (raw && w.sessionStorage.getItem(TzReviewKey) === raw) w.sessionStorage.removeItem(TzReviewKey); } catch (_) {}
}
function TzDismissReview() {
  if (TzReview) { TzReview.element.remove(); TzReview = null; }
}
function TzStopSwipe() {
  var swipe = TzSwipe;
  if (swipe) { TzSwipe = null; clearTimeout(swipe.timer); swipe.element.remove(); }
  return swipe;
}
function TzSuspendDelete() {
  TzStopSwipe();
  TzDismissReview();
}
function TzFinishSwipe(swipe) {
  if (!swipe || TzSwipe !== swipe) return;
  TzStopSwipe();
  var age = Date.now() - swipe.started;
  if (!TzFrameVisible() || !TzOwnerCurrent(swipe.target.owner) || age < 0 || age > 10000) {
    if (TzFrameVisible()) { TzOfferDeleteReview(); G(); }
    return;
  }
  TzDeleteConfirmed(swipe.target).then(function (applied) {
    if (applied) {
      TzClearReviewHint(swipe.raw);
      if (TzReview && TzReview.raw === swipe.raw) TzDismissReview();
    }
  });
}
function TzOfferDeleteReview() {
  // Older versions persisted an unfinished write in a shared store. Retire
  // that obsolete marker; another tab/account cannot inherit a deletion.
  try { w.localStorage.removeItem('vilda-tz-pending-del-v1'); } catch (_) {}
  var raw, hint;
  try { raw = w.sessionStorage.getItem(TzReviewKey); if (raw) hint = JSON.parse(raw); }
  catch (_) { TzClearReviewHint(raw); return; }
  if (!raw || TzSwipe || !TzFrameVisible()) return;
  if (!hint || typeof hint.id !== 'string' || !hint.id || typeof hint.patientId !== 'string' || !hint.patientId ||
      typeof hint.userId !== 'string' || !hint.userId || !Number.isFinite(hint.at) ||
      Date.now() < hint.at || Date.now() - hint.at > 600000) { TzClearReviewHint(raw); TzDismissReview(); return; }
  var owner = TzOwner();
  if (!owner || owner.userId !== hint.userId) { TzDismissReview(); return; }
  if (TzReview && TzReview.raw === raw && TzOwnerCurrent(TzReview.owner)) return;
  TzDismissReview();
  var bar = g.createElement('div');
  bar.className = 'tz-undo-toast tz-delete-review'; bar.setAttribute('role', 'group');
  bar.setAttribute('aria-label', 'Przerwane usuwanie wpisu');
  bar.innerHTML = '<span>Usuwanie przerwane.</span><button type="button" data-review-open>Pokaż wpis</button><button type="button" data-review-close>Zamknij</button>';
  TzReview = { element: bar, raw: raw, owner: owner };
  bar.querySelector('[data-review-open]').addEventListener('click', function () {
    if (!TzReview || TzReview.element !== bar || !TzOwnerCurrent(owner)) return;
    TzClearReviewHint(raw); TzDismissReview();
    TzOpenEvent({ noteId: hint.id, expectedPatientId: hint.patientId, isCurrent: function () { return TzOwnerCurrent(owner); } });
  });
  bar.querySelector('[data-review-close]').addEventListener('click', function () { TzClearReviewHint(raw); TzDismissReview(); });
  g.body.appendChild(bar);
}
function Jr(note, row) {
  var target = TzDeleteTarget(note, TzRowOwners.get(note));
  if (!target || !TzFrameVisible()) { G(); return; }
  if (TzSwipe) TzFinishSwipe(TzSwipe);
  TzDismissReview();
  if (row) {
    try { row.style.maxHeight = row.offsetHeight + 'px'; void row.offsetHeight; } catch (_) {}
    row.classList.add('is-removing');
  }
  var bar = g.createElement('div');
  bar.className = 'tz-undo-toast'; bar.setAttribute('role', 'status');
  bar.innerHTML = '<span>Usuwanie wpisu…</span><button type="button" id="tzUndoBtn">COFNIJ</button>';
  g.body.appendChild(bar);
  var started = Date.now();
  var raw = JSON.stringify({ userId: target.owner.userId, id: note.id, patientId: note.patientId, at: started });
  try { w.sessionStorage.setItem(TzReviewKey, raw); } catch (_) {}
  var swipe = { target: target, element: bar, raw: raw, started: started };
  TzSwipe = swipe;
  swipe.timer = setTimeout(function () { TzFinishSwipe(swipe); }, 4000);
  bar.querySelector('#tzUndoBtn').addEventListener('click', function () {
    if (TzSwipe !== swipe) return;
    TzStopSwipe(); TzClearReviewHint(raw); xt();
  });
}
var Xt=null;function tn(){if(Xt){Xt.style.transform="";var t=Xt.parentNode;t&&t.classList&&t.classList.remove("is-open-swipe"),Xt=null}}function Qo(t){if(!t.__tzRowSwipeBound){t.__tzRowSwipeBound=!0;var e=null,a=null,i=null,r=0,n=0,o=0,s=!1,l=null,d=null;t.addEventListener("touchstart",function(u){if(!At()||!u.touches||u.touches.length!==1)return;var p=u.target;if(e=p&&p.closest?p.closest(".tz-row"):null,!e){tn();return}if(p.closest("button")){e=null;return}if(a=e.parentNode&&e.parentNode.classList&&e.parentNode.classList.contains("tz-swipe-wrap")?e.parentNode:null,!a){e=null;return}var h=e.getAttribute("data-note-id");if(i=t.__tzRowLookup&&t.__tzRowLookup[h]||null,!i){e=null;return}Xt&&Xt!==e&&tn(),r=u.touches[0].clientX,n=u.touches[0].clientY,o=0,s=!1,l=function(y){if(T&&T.active||q&&q.active){x();return}if(!(!e||!y.touches||y.touches.length!==1)){var z=y.touches[0].clientX-r,v=y.touches[0].clientY-n;if(!s){if(Math.abs(v)>12&&Math.abs(v)>Math.abs(z)){x();return}if(z>-10)return;s=!0,a.classList.add("is-swiping")}y.preventDefault(),o=Math.max(z,-a.offsetWidth*.92),o>0&&(o=0),e.style.transform="translateX("+Math.round(o)+"px)"}},d=function(){if(!e){x();return}var y=a.offsetWidth||320;a.classList.remove("is-swiping"),s&&Math.abs(o)>=y*.55?(e.style.transform="translateX("+-y+"px)",Jr(i,a)):s&&Math.abs(o)>=72?(e.style.transform="translateX(-96px)",a.classList.add("is-open-swipe"),Xt=e):s&&(e.style.transform=""),x()};function x(){l&&g.removeEventListener("touchmove",l),d&&(g.removeEventListener("touchend",d),g.removeEventListener("touchcancel",d)),e=null,l=null,d=null}g.addEventListener("touchmove",l,{passive:!1}),g.addEventListener("touchend",d,{passive:!0}),g.addEventListener("touchcancel",d,{passive:!0})},{passive:!0}),t.addEventListener("click",function(u){var p=u.target&&u.target.closest?u.target.closest(".tz-swipe-bg"):null;if(p){var h=p.parentNode;if(!(!h||!h.classList.contains("is-open-swipe"))){var x=h.querySelector(".tz-row"),y=x&&x.getAttribute("data-note-id"),z=t.__tzRowLookup&&t.__tzRowLookup[y]||null;Xt=null,z&&(x&&(x.style.transform="translateX("+-(h.offsetWidth||320)+"px)"),Jr(z,h))}}})}}function Jo(t){if(!t.__tzSwipeBound){t.__tzSwipeBound=!0;var e=0,a=0,i=0,r=!1,n=24,o=48,s=600;t.addEventListener("touchstart",function(l){if(!l.touches||l.touches.length!==1){r=!1;return}if(c.searchOpen){r=!1;return}if(q||T){r=!1;return}if(l.target&&l.target.closest&&l.target.closest(".tz-swipe-wrap")){r=!1;return}if(l.target&&l.target.closest&&(l.target.closest(".tz-switch")||l.target.closest(".tz-stats-seg"))){r=!1;return}var d=l.touches[0],u=w.innerWidth||g.documentElement.clientWidth||0;if(d.clientX<n||d.clientX>u-n){r=!1;return}e=d.clientX,a=d.clientY,i=Date.now(),r=!0},{passive:!0}),t.addEventListener("touchend",function(l){if(r&&(r=!1,!!Nt())){var d=l.changedTouches&&l.changedTouches[0];if(d){var u=d.clientX-e,p=d.clientY-a;if(!(Date.now()-i>s)&&!(Math.abs(u)<o||Math.abs(u)<Math.abs(p)*1.5)){if(c.view==="stats"){Kr(u<0?1:-1);return}ki(u<0?1:-1)}}}},{passive:!0}),t.addEventListener("touchcancel",function(){r=!1},{passive:!0})}}
function tl() {
  if (c.inited) return;
  c.inited = true;
  Ln();
  c.anchorISO = Q();
  c.selectedISO = Q();
  try {
    var view = w.localStorage.getItem(Ja);
    if (view === 'week' || view === 'day' || view === 'month' || view === 'waitlist') c.view = view;
  } catch {}
  Di();
  try { Jo(te()); } catch {}
  try { w.localStorage?.removeItem("vilda-tz-rx-rebase-v1"); } catch {}
  Hn();
  try { Qo(te()); } catch {}

  var vault = tt(), poll = null;
  TzWatchOwner(vault);
  function ready() {
    if (poll !== null) { clearInterval(poll); poll = null; }
    if (!TzLastRead || !TzOwnerCurrent(TzLastRead.owner)) TzShowLoading(te());
    TzOfferDeleteReview();
    TzRefreshOnEntry();
    setTimeout(_i, 700);
  }
  if (vault) {
    if (typeof vault.onUnlock === 'function') vault.onUnlock(function () { TzReceivedUnlock = true; ready(); });
    if (typeof vault.onLock === 'function') vault.onLock(function () { TzReceivedUnlock = false; xt(true); });
    if (typeof vault.onPatientNoteChanged === 'function') vault.onPatientNoteChanged(function () { G(); });
  }
  g.addEventListener('vilda:auth-hidden', function () {
    if (TzAuthBootPending()) TzRefreshOnEntry(); else G();
  });
  g.addEventListener('vilda:auth-boot-settled', function () {
    if (Nt() && !TzReceivedUnlock) ready(); else TzRefreshOnEntry();
  }, { once: true });

  var lastSync = 0, syncTimer = null;
  function afterSync() {
    if (g.getElementById('tzNewTermOverlay')) { Ac = true; return; }
    var now = Date.now();
    if (now - lastSync < 250) {
      if (!syncTimer) syncTimer = setTimeout(function () { syncTimer = null; afterSync(); }, 250 - (now - lastSync));
      return;
    }
    lastSync = now;
    G();
  }
  g.addEventListener('vilda:sync-merged', afterSync);
  var firstShellEntry = true;
  w.__vildaSyncRefresh = function (reason) {
    try {
      if (reason === 'shell-entry') {
        var first = firstShellEntry;
        firstShellEntry = false;
        if (first || (TzLastRead && !TzLastRead.result)) return TzRefreshOnEntry();
      }
      return G();
    } catch {}
  };
  function onPageVisible(initial) {
    TzReviewDrafts();
    TzOfferDeleteReview();
    try { w.VildaSyncIntegration?.pullNow?.(); } catch {}
    try { if (initial) TzRefreshOnEntry(); else G(); } catch {}
  }
  try {
    g.addEventListener('visibilitychange', function () {
      if (g.hidden) TzVisibilityChanged();
      else {
        onPageVisible(false);
        if (TzRecapDirty) { TzRecapDirty = false; setTimeout(_i, 0); }
      }
    });
    w.addEventListener('pagehide', TzSuspendDelete);
    w.addEventListener('pageshow', function (event) { onPageVisible(event.persisted === false); });
  } catch {}
  g.addEventListener('keydown', function (event) {
    if (event.key === 'Escape' && c.splitISO && !g.getElementById('tzNewTermOverlay')) mi(true);
  });
  if (ve) {
    var resize = function () { if (c.inited && Nt()) xt(); };
    if (typeof ve.addEventListener === 'function') ve.addEventListener('change', resize);
    else if (typeof ve.addListener === 'function') ve.addListener(resize);
  }
  if (Nt() && !TzWaitingForSession()) ready();
  else {
    xt();
    // Older providers without unlock notifications keep their bounded polling fallback.
    if (!vault || typeof vault.onUnlock !== 'function') {
      var attempts = 0;
      poll = setInterval(function () {
        attempts += 1;
        if (Nt() && !TzWaitingForSession()) ready();
        else if (attempts > 40) { clearInterval(poll); poll = null; }
      }, 250);
    }
  }
}
function en() {
  if (!te()) return;
  try { g.body.classList.remove("js-loading"); } catch {}
  tl();
  // The initial address takes precedence over the restored calendar view.
  if (w.location && w.location.hash) TzReceiveTarget(w.location.href);
}
g.readyState==="loading"?g.addEventListener("DOMContentLoaded",en):en(),w.VildaTerminarz={version:wn,refresh:G,setView:ye,openEvent:TzOpenEvent,__internals:{TzCalendarDraft,TzRecipientDirectory,TzNoteOpening,Jn:Jn,ge:ge,ka:ka,Vt:Vt,Nn:Nn,Dn:Dn,R:R,H:H,Ct:Ct,xr:xr,Kn:Kn,Cc:Cc,Cd:Cd,Cg:Cg,Ae:Ae,Cf:Cf,Qe:Qe,Wo:Wo,Je:Je,Bo:Bo,Oo:Oo,Cr:Cr,Fr:Fr,Ne:Ne,Qa:Qa,Db:Db,Dc:Dc,Dd:Dd,yt:yt,Ft:Ft,Bn:Bn}}})(typeof window<"u"?window:this);
