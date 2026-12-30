/* KLIRENS-KTV-SESSION: source tools/patch-klirens-ktv-session.mjs */
function installKtvSessionAdapter() {
  "use strict";
  const FIELD_IDS = Object.freeze(["ktvVariant", "UreaPre", "UreaPost", "ktvDurationMinutes", "ktvUF", "ktvW", "ktvSessionsPerWeek", "ktvPidiDays", "ktvAccessType"]);
  const PROTOCOL_IDS = Object.freeze(["ktvSameSession", "ktvPreBeforeDialysis", "ktvPreNoDilution"]);
  const ANSWER_IDS = Object.freeze(PROTOCOL_IDS.map(id => "ui_" + id + "_answer"));
  const CONTEXT_IDS = Object.freeze(["ktvModality", "ktvUreaAnalyte", "ktvUreaUnit", "ktvPreAnalyte", "ktvPostAnalyte", "ktvPreUnit", "ktvPostUnit", ...PROTOCOL_IDS, "ktvPostMethod", "ktvKru", "ktvKruMeasuredAt", "ktvTreatmentsDelivered", ...ANSWER_IDS, "ktvKnownFacts"]);
  const OWN_IDS = Object.freeze([...FIELD_IDS, ...CONTEXT_IDS]);
  const FACT_IDS = new Set(CONTEXT_IDS.filter(id => id !== "ktvKnownFacts"));
  const FIELD_MAP = Object.freeze({ ktvVariant: "variant", UreaPre: "preUrea", UreaPost: "postUrea", ktvDurationMinutes: "durationMinutes", ktvUF: "netUfLiters", ktvW: "postWeightKg", ktvSessionsPerWeek: "sessionsPerWeek", ktvPidiDays: "pidiDays", ktvAccessType: "accessType", age: "ageYears", ageMonths: "ageMonths" });
  const CHECKBOX_IDS = new Set([...PROTOCOL_IDS, "ktvTreatmentsDelivered"]);
  const DEFAULTS = Object.freeze(Object.fromEntries(OWN_IDS.map(id => [id, id === "ktvVariant" ? "spktv" : CHECKBOX_IDS.has(id) ? false : ""])));
  const originals = new WeakMap();
  const object = value => Boolean(value && typeof value === "object" && !Array.isArray(value));
  const own = (value, key) => Object.prototype.hasOwnProperty.call(value || {}, key);
  const primitive = value => typeof value === "string" || typeof value === "boolean" || typeof value === "number" && Number.isFinite(value);
  const incoming = session => ({ ...(object(session?.preservedInputs) ? session.preservedInputs : {}), ...(object(session?.inputs) ? session.inputs : {}) });
  const variant = value => String(value == null ? "" : value).trim().toLowerCase() || "spktv";
  function knownFacts(value) {
    if (typeof value === "string") { try { value = JSON.parse(value); } catch { return {}; } }
    return object(value) ? Object.fromEntries(Object.entries(value).filter(([id, fact]) => FACT_IDS.has(id) && (fact === null || primitive(fact)))) : {};
  }
  function readContext(doc = document) {
    const vault = doc.defaultView?.__vildaClcrVersionValueVault || window.__vildaClcrVersionValueVault;
    const value = doc.getElementById("ktvKnownFacts")?.value ?? (object(vault) ? vault.ktvKnownFacts : "");
    const facts = knownFacts(value);
    // A restored unsupported <select> value can be blank in the browser even
    // though the captured specimen fact is still present in the version vault.
    for (const id of CONTEXT_IDS) {
      if (CHECKBOX_IDS.has(id) || ANSWER_IDS.includes(id) || id === "ktvKnownFacts" || !object(vault) || !own(vault, id)) continue;
      const control = doc.getElementById(id), live = control?.value;
      if ((live == null || String(live).trim() === "") && primitive(vault[id]) && String(vault[id]).trim() !== "" && !own(facts, id)) facts[id] = vault[id];
    }
    return { knownFacts: facts };
  }
  function controls(fields) {
    for (const [id, value] of Object.entries(fields)) {
      const control = document.getElementById(id);
      if (control) { if (control.type === "checkbox") control.checked = value === true || value === "true"; else control.value = value == null ? "" : String(value); }
    }
  }
  function prepare(session) {
    if (!object(session)) return session;
    const values = incoming(session), formula = session.selectedFormula || values.formulaPicker || "";
    if (formula !== "KTV" && (formula || values.ktvToggle !== true)) return session;
    return { ...session, currentVersion: "pro", selectedFormula: "KTV", inputs: object(session.inputs) ? { ...session.inputs } : {}, preservedInputs: object(session.preservedInputs) ? { ...session.preservedInputs } : session.preservedInputs };
  }
  function capturedFields(session, values) {
    const belongs = value => object(value) && !["sourceFormula", "sourceFormulaId", "formulaId"].some(key => own(value, key) && value[key] !== "KTV");
    const snapshots = [session.ktvSnapshot, session.context?.ktvSnapshot, session.sourceContext?.ktvSnapshot].filter(value => belongs(value) && value.schema === "clcr-ktv" && value.version === 1);
    const contexts = [...snapshots.flatMap(value => [value.input, value.context]), session.context, session.sourceContext].filter(belongs);
    const fields = {};
    for (const snapshot of snapshots) for (const [id, key] of Object.entries(FIELD_MAP)) if (!own(fields, id) && own(snapshot.input, key) && primitive(snapshot.input[key])) fields[id] = snapshot.input[key];
    for (const context of contexts) for (const id of OWN_IDS) if (!own(fields, id) && own(context, id) && primitive(context[id])) fields[id] = context[id];
    // Only typed facts or an explicit answer establish a negative. An old
    // unchecked checkbox is not evidence that a sampling rule was violated.
    const facts = [...contexts.map(context => context.knownFacts), values.knownFacts, knownFacts(values.ktvKnownFacts)].filter(object).map(knownFacts);
    const combined = Object.assign({}, ...facts);
    for (const id of CONTEXT_IDS) {
      if (ANSWER_IDS.includes(id) || id === "ktvKnownFacts" || own(combined, id)) continue;
      const value = own(values, id) ? values[id] : fields[id];
      if (CHECKBOX_IDS.has(id) ? value === true : primitive(value) && String(value).trim() !== "") combined[id] = value;
    }
    for (const id of PROTOCOL_IDS) {
      const answer = values["ui_" + id + "_answer"];
      if (answer === "yes" || answer === "no") combined[id] = answer === "yes";
      else if (answer === "unknown" && combined[id] !== false) delete combined[id];
    }
    if (Object.keys(combined).length) fields.ktvKnownFacts = JSON.stringify(combined);
    for (const context of facts) for (const id of OWN_IDS) if (!own(fields, id) && own(context, id) && primitive(context[id])) fields[id] = context[id];
    for (const id of PROTOCOL_IDS) {
      const answer = "ui_" + id + "_answer";
      const fact = typeof combined[id] === "boolean" ? combined : null;
      if (fact && !own(values, answer) && !own(fields, answer)) fields[answer] = fact[id] ? "yes" : "no";
    }
    return fields;
  }
  function normalize(session) {
    const values = originals.get(session) || incoming(session);
    const selected = (session.selectedFormula || values.formulaPicker) === "KTV";
    const fields = selected ? capturedFields(session, values) : {};
    for (const id of OWN_IDS) if (own(values, id) && primitive(values[id]) && (!selected || id !== "ktvKnownFacts")) fields[id] = values[id];
    if (!selected && own(fields, "ktvKnownFacts")) fields.ktvKnownFacts = JSON.stringify(knownFacts(fields.ktvKnownFacts));
    if (selected || own(fields, "ktvVariant")) fields.ktvVariant = variant(fields.ktvVariant);
    for (const id of PROTOCOL_IDS) {
      const answer = "ui_" + id + "_answer";
      if (["yes", "no", "unknown"].includes(fields[answer])) fields[id] = fields[answer] === "yes";
    }
    controls({ ...DEFAULTS, ...fields });
    // No default keys are added to an unrelated or never-rendered calculator.
    session.inputs = { ...session.inputs, ...fields };
  }
  function clear() {
    controls(DEFAULTS);
    const vault = window.__vildaClcrVersionValueVault;
    if (object(vault)) for (const id of OWN_IDS) delete vault[id];
  }
  function restoreClear(event) {
    clear();
    const selected = variant(event?.clcrPreservedKtvVariant);
    if (event?.clcrClearedFormula !== "KTV" || !["spktv", "ektv", "urr"].includes(selected)) return;
    controls({ ktvVariant: selected });
    const vault = object(window.__vildaClcrVersionValueVault) ? window.__vildaClcrVersionValueVault : (window.__vildaClcrVersionValueVault = {});
    vault.ktvVariant = selected;
  }
  window.ClcrKtvSession = Object.freeze({ FIELD_IDS, CONTEXT_IDS, OWN_IDS, DEFAULTS, readContext, clear });
  const replace = (name, implementation) => { if (!Reflect.set(globalThis, name, implementation)) throw new Error("Nie można zainstalować adaptera sesji: " + name); };
  const priorPrepare = preparePhSession;
  replace("preparePhSession", function prepareKtvBeforePh(session) { return priorPrepare(prepare(session)); });
  const priorDuration = normalizeCl24SessionInputs;
  replace("normalizeCl24SessionInputs", function captureKtvBeforeDuration(session) { originals.set(session, incoming(session)); priorDuration(session); });
  const priorNormalize = normalizeCaDzmSessionInputs;
  replace("normalizeCaDzmSessionInputs", function normalizeKtvAfterCa(session) { priorNormalize(session); normalize(session); });
  const priorClear = clearCaDzmInputContext;
  replace("clearCaDzmInputContext", function clearKtvAfterCa() { priorClear(); clear(); });
  const priorRestore = restoreClearedCaDzmContext;
  replace("restoreClearedCaDzmContext", function resetKtvAfterNativeClear(event) { priorRestore(event); restoreClear(event); });
}
/* KLIRENS-PH-DZM-SESSION: source tools/patch-klirens-ph-dzm-session.mjs */
function installPhDzmSessionAdapter() {
  "use strict";
  const PROTOCOL_IDS = Object.freeze(["collectionStartVoidDiscarded", "collectionFinalVoidIncluded", "collectionNoMissedVoids", "collectionNoSpillage", "collectionNoExtraVoids", "collectionStorageFollowed"]);
  const SAMPLE_IDS = Object.freeze(["PH24_sampleType", "PH24_sampleSource", "PH24_preservative", "PH24_infection"]);
  const CONTEXT_IDS = Object.freeze(["age", "ageMonths", "ageDays", "sex", "weight", "height", "Cl24DurationHours", "Cl24DurationSource", "durationNeedsConfirmation", "Cl24CollectionProblem", ...SAMPLE_IDS, ...PROTOCOL_IDS.flatMap(id => [id, "ui_" + id + "_answer"])]);
  const originals = new WeakMap();
  const object = value => Boolean(value && typeof value === "object" && !Array.isArray(value));
  const own = (value, key) => Object.prototype.hasOwnProperty.call(value || {}, key);
  const primitive = value => typeof value === "string" || typeof value === "boolean" || typeof value === "number" && Number.isFinite(value);
  const absent = value => value == null || typeof value === "string" && !value.trim();
  const incoming = session => ({ ...(object(session?.preservedInputs) ? session.preservedInputs : {}), ...(object(session?.inputs) ? session.inputs : {}) });
  function controls(fields) {
    for (const [id, value] of Object.entries(fields)) {
      const control = document.getElementById(id);
      if (control) { if (control.type === "checkbox") control.checked = value === true; else control.value = value == null ? "" : String(value); }
    }
  }
  function prepare(session) {
    if (!object(session)) return session;
    const values = incoming(session), formula = session.selectedFormula || values.formulaPicker;
    if (formula !== "pH24") return session;
    return { ...session, selectedFormula: "pH24", inputs: object(session.inputs) ? { ...session.inputs } : {}, preservedInputs: object(session.preservedInputs) ? { ...session.preservedInputs } : session.preservedInputs };
  }
  function capturedContext(session) {
    const contexts = [session.context, session.sourceContext, session.collection, session.phDzmSnapshot, session.context?.phDzmSnapshot, session.sourceContext?.phDzmSnapshot, session.context?.assessment?.phDzmSnapshot, session.sourceContext?.assessment?.phDzmSnapshot].filter(object);
    const fields = {};
    for (const source of contexts) {
      const context = object(source.input) ? source.input : source;
      const facts = object(context.knownFacts) ? context.knownFacts : {};
      for (const id of CONTEXT_IDS) if (!own(fields, id) && own(facts, id) && primitive(facts[id])) fields[id] = facts[id];
      for (const [id, key] of [["Cl24DurationHours", "collectionHours"], ["Cl24DurationSource", "durationSource"], ["durationNeedsConfirmation", "durationNeedsConfirmation"], ["Cl24CollectionProblem", "collectionProblem"], ["PH24_sampleType", "sampleType"], ["PH24_sampleSource", "sampleSource"], ["PH24_preservative", "preservative"], ["PH24_infection", "infection"]]) {
        if (!own(fields, id) && own(context, key) && primitive(context[key])) fields[id] = context[key];
      }
      if (!own(fields, "Cl24DurationHours") && object(source.collection) && primitive(source.collection.hours)) fields.Cl24DurationHours = source.collection.hours;
    }
    return fields;
  }
  function normalize(session) {
    const values = originals.get(session) || incoming(session);
    const selected = (session.selectedFormula || values.formulaPicker) === "pH24";
    const fields = {};
    const captured = selected ? capturedContext(session) : {};
    if (selected || own(values, "pH24")) fields.pH24 = own(values, "pH24") && primitive(values.pH24) ? values.pH24 : "";
    for (const id of SAMPLE_IDS) {
      if (own(values, id) && primitive(values[id])) fields[id] = values[id];
      else if (own(captured, id)) fields[id] = captured[id];
    }
    if (selected) {
      for (const id of CONTEXT_IDS) {
        if (own(values, id) && primitive(values[id])) fields[id] = values[id];
        else if (own(captured, id)) fields[id] = captured[id];
      }
      // A restored report without a recorded collection duration is not a
      // fresh default-24h sample. Keep its number without inventing a fact.
      if (!absent(fields.pH24) && !own(values, "Cl24DurationHours") && !own(captured, "Cl24DurationHours")) {
        fields.Cl24DurationHours = "";
        fields.Cl24DurationSource = "historical-missing";
        fields.durationNeedsConfirmation = true;
      } else if ((own(values, "Cl24DurationHours") || own(captured, "Cl24DurationHours")) && !own(values, "Cl24DurationSource") && !own(captured, "Cl24DurationSource")) fields.Cl24DurationSource = absent(fields.Cl24DurationHours) ? "historical-missing" : "captured";
    }
    // Clear stale controls without adding unrendered pH fields to unrelated
    // sessions. Only explicitly supplied or selected-calculation keys persist.
    controls({ pH24: "", ...Object.fromEntries(SAMPLE_IDS.map(id => [id, ""])), ...fields });
    session.inputs = { ...session.inputs, ...fields };
  }
  function clear() {
    controls({ pH24: "", ...Object.fromEntries(SAMPLE_IDS.map(id => [id, ""])) });
    const vault = window.__vildaClcrVersionValueVault;
    if (object(vault)) for (const id of ["pH24", ...SAMPLE_IDS]) delete vault[id];
  }
  function restoreClear(event) {
    clear();
    if (event?.clcrClearedFormula !== "pH24" || !object(event.clcrPreservedPhDzmContext)) return;
    const saved = event.clcrPreservedPhDzmContext;
    const fields = { ...Object.fromEntries(CONTEXT_IDS.filter(id => own(saved, id) && primitive(saved[id])).map(id => [id, saved[id]])), pH24: "" };
    controls(fields);
    const vault = object(window.__vildaClcrVersionValueVault) ? window.__vildaClcrVersionValueVault : (window.__vildaClcrVersionValueVault = {});
    Object.assign(vault, fields);
    setTimeout(() => { try { window.ClcrUiWorkflow?.refresh?.(); window.clcrUpdate?.(); } catch {} }, 0);
  }
  window.ClcrPhDzmSession = Object.freeze({ CONTEXT_IDS, SAMPLE_IDS, clear });
  const replace = (name, implementation) => { if (!Reflect.set(globalThis, name, implementation)) throw new Error("Nie można zainstalować adaptera sesji: " + name); };
  const priorPrepare = preparePhSession;
  replace("preparePhSession", function preparePhDzmBeforePh(session) { return priorPrepare(prepare(session)); });
  const priorDuration = normalizeCl24SessionInputs;
  replace("normalizeCl24SessionInputs", function capturePhDzmBeforeDuration(session) { originals.set(session, incoming(session)); priorDuration(session); });
  const priorNormalize = normalizeCaDzmSessionInputs;
  replace("normalizeCaDzmSessionInputs", function normalizePhDzmAfterCa(session) { priorNormalize(session); normalize(session); });
  const priorClear = clearCaDzmInputContext;
  replace("clearCaDzmInputContext", function clearPhDzmAfterCa() { priorClear(); clear(); });
  const priorRestore = restoreClearedCaDzmContext;
  replace("restoreClearedCaDzmContext", function restorePhDzmAfterCa(event) { priorRestore(event); restoreClear(event); });
}
// Addytywna migracja metadanych dorosłego CKD-EPI cr-cys. Jawne nowe false
// wygrywa ze starymi faktami. Nie zmieniamy niezależnych metod ani stabilności.
function normalizeCrCysConfirmation(session) {
  const normalize = window.ClcrUiModel?.normalizeCrCysSessionInputs;
  if (typeof normalize !== "function") return;
  const inputs = normalize({ ...(session.preservedInputs || {}), ...session.inputs });
  session.inputs = { ...session.inputs, CrCysStandardizationConfirmed: inputs.CrCysStandardizationConfirmed };
}
// Brak sesji Klirensu przy wczytaniu pacjenta oznacza również brak jego
// potwierdzenia standardów; nie dziedziczymy nowego faktu z poprzedniej karty.
function clearCrCysConfirmation() {
  const control = document.getElementById("CrCysStandardizationConfirmed");
  if (control) control.checked = false;
}
// Additive migration: only a legacy snapshot without the new duration key may
// derive hours from its own dates. An explicitly empty new value stays empty.
function normalizeCl24SessionInputs(session) {
  const inputs = { ...(session.preservedInputs || {}), ...session.inputs };
  const hasHours = Object.prototype.hasOwnProperty.call(inputs, "Cl24DurationHours");
  const start = Date.parse(inputs.collectionStartAt || ""), end = Date.parse(inputs.collectionEndAt || "");
  const legacyHours = Number.isFinite(start) && Number.isFinite(end) && end > start ? (end - start) / 3600000 : null;
  const fields = {
    Cl24DurationHours: hasHours ? inputs.Cl24DurationHours : legacyHours !== null ? String(legacyHours) : "",
    Cl24DurationSource: hasHours
      ? (String(inputs.Cl24DurationHours ?? "").trim() === "" ? "" : inputs.Cl24DurationSource === "legacy-dates" ? "legacy-dates" : "hours")
      : legacyHours !== null ? "legacy-dates" : "",
    Cl24CollectionProblem: inputs.Cl24CollectionProblem === true,
  };
  for (const id of ["collectionStartVoidDiscarded", "collectionFinalVoidIncluded", "collectionNoMissedVoids", "collectionNoSpillage", "collectionNoExtraVoids", "collectionStorageFollowed"]) {
    const key = `ui_${id}_answer`;
    // Missing legacy answers are unknown, not new patient inputs. In particular,
    // restoring another formula must not add controls that were never rendered.
    if (Object.prototype.hasOwnProperty.call(inputs, key)) fields[key] = inputs[key];
    else if (inputs[id] === true) fields[key] = "yes";
  }
  session.inputs = { ...session.inputs, ...fields };
}
// A previous patient's rendered protocol controls can outlive their session.
// Clear only absent answers in the DOM; do not manufacture persisted keys.
function clearMissingCl24ProtocolAnswers(session) {
  const inputs = { ...(session.preservedInputs || {}), ...session.inputs };
  for (const id of ["collectionStartVoidDiscarded", "collectionFinalVoidIncluded", "collectionNoMissedVoids", "collectionNoSpillage", "collectionNoExtraVoids", "collectionStorageFollowed"]) {
    const key = `ui_${id}_answer`;
    const control = document.getElementById(id);
    if (Object.prototype.hasOwnProperty.call(inputs, key)) {
      // A saved answer also determines an otherwise absent checkbox; its old
      // checked state must not leak from the preceding patient into the snapshot.
      if (control && !Object.prototype.hasOwnProperty.call(inputs, id)) control.checked = inputs[key] === "yes";
      continue;
    }
    if (inputs[id] === true) continue;
    const answer = document.getElementById(key);
    if (answer) answer.value = "";
    if (control) control.checked = false;
  }
}
function clearCl24InputContext() {
  for (const id of ["Cl24DurationHours", "Cl24DurationSource"]) {
    const control = document.getElementById(id);
    if (control) control.value = "";
  }
  const problem = document.getElementById("Cl24CollectionProblem");
  if (problem) problem.checked = false;
  for (const id of ["collectionStartVoidDiscarded", "collectionFinalVoidIncluded", "collectionNoMissedVoids", "collectionNoSpillage", "collectionNoExtraVoids", "collectionStorageFollowed"]) {
    const answer = document.getElementById(`ui_${id}_answer`);
    if (answer) answer.value = "";
    const control = document.getElementById(id);
    if (control) control.checked = false;
  }
}
// Additive ACR migration: a missing source is the existing concentration path.
// A known negative legacy specimen answer is never replaced by an assumption.
function normalizeAcrSessionInputs(session) {
  const input = { ...(session.preservedInputs || {}), ...session.inputs };
  clearAcrInputContext();
  // Missing specimen answers in another patient's session are unknown. Keep
  // provided facts, including negative answers, but never inherit old DOM state.
  clearMissingAcrSampleContext(input);
  const acrKeys = ["ACR_entry_mode", "ACR_reported", "ACR_reported_unit", "U_Alb_unit", "ACR_same_specimen"];
  if ((session.selectedFormula || input.formulaPicker) !== "ACR" && !acrKeys.some(key => Object.prototype.hasOwnProperty.call(input, key))) return;
  const unit = (key, supported, fallback) => Object.prototype.hasOwnProperty.call(input, key)
    ? supported.includes(input[key]) ? input[key] : "" : fallback;
  session.inputs = { ...session.inputs,
    ACR_entry_mode: input.ACR_entry_mode === "direct" ? "direct" : "concentration",
    ACR_reported: input.ACR_reported ?? "",
    ACR_reported_unit: unit("ACR_reported_unit", ["mg/g", "mg/mmol"], "mg/g"),
    U_Alb_unit: unit("U_Alb_unit", ["mg/L", "mg/dL"], "mg/L"),
    ACR_same_specimen: ["confirmed", "different"].includes(input.ACR_same_specimen) ? input.ACR_same_specimen
      : input.ui_spotSameSpecimen_answer === "no" ? "different"
        : input.ui_spotSameSpecimen_answer === "yes" || (input.spotSameSpecimen === true && input.ui_spotSameSpecimen_answer !== "unknown") ? "confirmed" : "",
  };
}
function clearAcrInputContext() {
  const defaults = { ACR_entry_mode: "concentration", ACR_reported: "", ACR_reported_unit: "mg/g", U_Alb_unit: "mg/L", ACR_same_specimen: "" };
  Object.entries(defaults).forEach(([id, value]) => { const control = document.getElementById(id); if (control) control.value = value; });
}
function clearMissingAcrSampleContext(input = {}) {
  const defaults = { spotSameSpecimen: false, ui_spotSameSpecimen_answer: "", spotSampleKind: "",
    spotMenstruation: false, spotHematuria: false, spotInfection: false, spotExercise: false, spotAcuteIllness: false };
  Object.entries(defaults).forEach(([id, value]) => {
    if (Object.prototype.hasOwnProperty.call(input, id)) return;
    const control = document.getElementById(id);
    if (control) { if (control.type === "checkbox") control.checked = value; else control.value = value; }
  });
}
// The existing concentration pathway remains the default for legacy PCR.
// Missing units have historical defaults; an explicitly unknown unit does not.
function normalizePcrSessionInputs(session) {
  // The quick problem picker is a derived view. Only its canonical sample
  // facts are persisted; restoring a UI selection must never create a fact.
  const withoutPicker = values => Object.fromEntries(Object.entries(values || {}).filter(([key]) => key !== "ui_pcr_known_problem"));
  if (Object.prototype.hasOwnProperty.call(session.inputs || {}, "ui_pcr_known_problem")) session.inputs = withoutPicker(session.inputs);
  if (Object.prototype.hasOwnProperty.call(session.preservedInputs || {}, "ui_pcr_known_problem")) session.preservedInputs = withoutPicker(session.preservedInputs);
  const input = { ...(session.preservedInputs || {}), ...session.inputs };
  clearPcrInputContext();
  clearMissingAcrSampleContext(input);
  const keys = ["PCR_entry_mode", "PCR_reported", "PCR_reported_unit", "U_Prot_spot_unit", "PCR_same_specimen"];
  if ((session.selectedFormula || input.formulaPicker) !== "PCR" && !keys.some(key => Object.prototype.hasOwnProperty.call(input, key))) return;
  const unit = (key, supported, fallback) => Object.prototype.hasOwnProperty.call(input, key)
    ? supported.includes(input[key]) ? input[key] : "" : fallback;
  const sampleFacts = {};
  for (const key of ["spotSameSpecimen", "ui_spotSameSpecimen_answer", "spotSampleKind", "spotMenstruation", "spotHematuria", "spotInfection", "spotExercise", "spotAcuteIllness"]) {
    if (Object.prototype.hasOwnProperty.call(input, key)) sampleFacts[key] = input[key];
  }
  session.inputs = { ...session.inputs,
    ...sampleFacts,
    PCR_entry_mode: input.PCR_entry_mode === "direct" ? "direct" : "concentration",
    PCR_reported: input.PCR_reported ?? "",
    PCR_reported_unit: unit("PCR_reported_unit", ["mg/g", "mg/mmol", "mg/mg", "g/g"], "mg/g"),
    U_Prot_spot_unit: unit("U_Prot_spot_unit", ["mg/L", "mg/dL", "g/L"], "mg/L"),
    PCR_same_specimen: ["confirmed", "different"].includes(input.PCR_same_specimen) ? input.PCR_same_specimen
      : input.ui_spotSameSpecimen_answer === "no" ? "different"
        : input.ui_spotSameSpecimen_answer === "yes" || (input.spotSameSpecimen === true && input.ui_spotSameSpecimen_answer !== "unknown") ? "confirmed" : "",
  };
}
function clearPcrInputContext() {
  const defaults = { PCR_entry_mode: "concentration", PCR_reported: "", PCR_reported_unit: "mg/g", U_Prot_spot_unit: "mg/L", PCR_same_specimen: "" };
  Object.entries(defaults).forEach(([id, value]) => { const control = document.getElementById(id); if (control) control.value = value; });
  const picker = document.getElementById("ui_pcr_known_problem");
  if (picker) picker.value = "";
}
// Ca/Cr keeps its own mode, source inputs and native result unit. Missing
// historical fields get defaults; a supplied unknown unit stays unknown.
function normalizeCacrSessionInputs(session) {
  const withoutPicker = values => Object.fromEntries(Object.entries(values || {}).filter(([key]) => key !== "ui_cacr_known_problem"));
  if (Object.prototype.hasOwnProperty.call(session.inputs || {}, "ui_cacr_known_problem")) session.inputs = withoutPicker(session.inputs);
  if (Object.prototype.hasOwnProperty.call(session.preservedInputs || {}, "ui_cacr_known_problem")) session.preservedInputs = withoutPicker(session.preservedInputs);
  const input = { ...(session.preservedInputs || {}), ...session.inputs };
  clearCacrInputContext();
  clearMissingAcrSampleContext(input);
  clearMissingCacrKnownContext(input);
  const keys = ["CaCr_entry_mode", "CaCr_reported", "CaCr_reported_unit", "CaCr_same_specimen"];
  if ((session.selectedFormula || input.formulaPicker) !== "CaCr_spot" && !keys.some(key => Object.prototype.hasOwnProperty.call(input, key))) return;
  const unit = (key, supported, fallback) => Object.prototype.hasOwnProperty.call(input, key)
    ? supported.includes(input[key]) ? input[key] : "" : fallback;
  const ratioUnit = unit("CaCr_reported_unit", ["mg/mg", "mg/g", "g/g", "mol/mol", "mmol/mmol", "mmol/mol", "mg/mmol"], "mg/mg");
  const ratioUnitAlias = { "g/g": "mg/mg", "mol/mol": "mmol/mmol" };
  const provided = {};
  for (const key of ["Ca_spot", "Ucr_spot", "Ucr_spot_unit", "spotSameSpecimen", "ui_spotSameSpecimen_answer", "spotSampleKind", "spotMenstruation", "spotHematuria", "spotInfection", "spotExercise", "spotAcuteIllness", "spotDiureticUse", "spotKnownCKD",
    "ui_spotMenstruation_answer", "ui_spotHematuria_answer", "ui_spotInfection_answer", "ui_spotExercise_answer", "ui_spotAcuteIllness_answer", "ui_spotDiureticUse_answer", "ui_spotKnownCKD_answer"]) {
    if (Object.prototype.hasOwnProperty.call(input, key)) provided[key] = input[key];
  }
  session.inputs = { ...session.inputs, ...provided,
    CaCr_entry_mode: input.CaCr_entry_mode === "direct" ? "direct" : "concentration",
    CaCr_reported: input.CaCr_reported ?? "",
    CaCr_reported_unit: ratioUnitAlias[ratioUnit] || ratioUnit,
    ...(Object.prototype.hasOwnProperty.call(input, "CaCr_reported_unit_original")
      ? { CaCr_reported_unit_original: input.CaCr_reported_unit_original }
      : ratioUnitAlias[ratioUnit] ? { CaCr_reported_unit_original: ratioUnit } : {}),
    Ca_spot_unit: unit("Ca_spot_unit", ["mg/dl", "mg/L", "mmol/L", "µmol/L", "umol/L", "μmol/L"], "mg/dl"),
    CaCr_same_specimen: ["confirmed", "different"].includes(input.CaCr_same_specimen) ? input.CaCr_same_specimen
      : input.ui_spotSameSpecimen_answer === "no" ? "different"
        : input.ui_spotSameSpecimen_answer === "yes" || (input.spotSameSpecimen === true && input.ui_spotSameSpecimen_answer !== "unknown") ? "confirmed" : "",
  };
}
function clearCacrInputContext() {
  const defaults = { CaCr_entry_mode: "concentration", CaCr_reported: "", CaCr_reported_unit: "mg/mg", CaCr_same_specimen: "" };
  Object.entries(defaults).forEach(([id, value]) => { const control = document.getElementById(id); if (control) control.value = value; });
  const picker = document.getElementById("ui_cacr_known_problem");
  if (picker) picker.value = "";
}
// Existing yes/no/unknown controls carry facts independently of the checkbox.
// Clear absent answers between patients; never turn a missing answer into no.
function clearMissingCacrKnownContext(input = {}) {
  for (const id of ["spotMenstruation", "spotHematuria", "spotInfection", "spotExercise", "spotAcuteIllness", "spotDiureticUse", "spotKnownCKD"]) {
    const key = `ui_${id}_answer`;
    const control = document.getElementById(id);
    if (Object.prototype.hasOwnProperty.call(input, key)) {
      if (control && !Object.prototype.hasOwnProperty.call(input, id)) control.checked = input[key] === "yes";
      continue;
    }
    const answer = document.getElementById(key);
    if (answer) answer.value = "";
    if (control && !Object.prototype.hasOwnProperty.call(input, id)) control.checked = false;
  }
}
// Ox/Cr owns a combined unit/mass-basis value. Migrate only this session's
// historical concentration; an absent entity never inherits the previous DOM.
function normalizeOxcrSessionInputs(session) {
  const withoutPicker = values => Object.fromEntries(Object.entries(values || {}).filter(([key]) => key !== "ui_oxcr_known_problem"));
  if (Object.prototype.hasOwnProperty.call(session.inputs || {}, "ui_oxcr_known_problem")) session.inputs = withoutPicker(session.inputs);
  if (Object.prototype.hasOwnProperty.call(session.preservedInputs || {}, "ui_oxcr_known_problem")) session.preservedInputs = withoutPicker(session.preservedInputs);
  const input = { ...(session.preservedInputs || {}), ...session.inputs };
  clearOxcrInputContext({ sharedUnit: false });
  const has = key => Object.prototype.hasOwnProperty.call(input, key);
  const keys = ["OxCr_entry_mode", "OxCr_reported", "OxCr_reported_unit", "Ox_Cr_spot", "Ox_Cr_spot_unit", "oxalateSpotReportingEntity", "OxCr_same_specimen"];
  // A historical populated shared concentration without a unit meant mg/dL.
  // This applies independently of the previously displayed formula.
  if (!has("Ucr_spot_unit") && String(input.Ucr_spot ?? "").trim()) session.inputs.Ucr_spot_unit = "mg/dl";
  if ((session.selectedFormula || input.formulaPicker) !== "OxCr_spot" && !keys.some(has)) return;
  const legacyConcentration = !has("Ox_Cr_spot_unit") && has("Ox_Cr_spot") && String(input.Ox_Cr_spot ?? "").trim() !== "";
  const basis = input.oxalateSpotReportingEntity === "oxalic_acid" ? "acid" : input.oxalateSpotReportingEntity === "oxalate_ion" ? "ion" : "unknown";
  const supported = (key, values, fallback) => has(key) ? values.includes(input[key]) ? input[key] : "" : fallback;
  const oxUnits = ["umol/L", "mmol/L", ...["ion", "acid", "unknown"].flatMap(b => ["mg/L:" + b, "mg/dL:" + b])];
  const readyUnits = ["umol/mmol", "mmol/mol", "mmol/mmol", "mol/mol", ...["ion", "acid", "unknown"].flatMap(b => ["mg/mg:" + b, "mg/g:" + b, "mg/mmol:" + b])];
  const provided = {};
  for (const key of ["Ucr_spot", "Ucr_spot_unit", "spotSameSpecimen", "ui_spotSameSpecimen_answer", "spotSampleKind", "spotMenstruation", "spotHematuria", "spotInfection", "spotExercise", "spotAcuteIllness", "spotDiureticUse", "spotKnownCKD",
    "ui_spotMenstruation_answer", "ui_spotHematuria_answer", "ui_spotInfection_answer", "ui_spotExercise_answer", "ui_spotAcuteIllness_answer", "ui_spotDiureticUse_answer", "ui_spotKnownCKD_answer"]) {
    if (has(key)) provided[key] = input[key];
  }
  session.inputs = { ...session.inputs, ...provided,
    OxCr_entry_mode: input.OxCr_entry_mode === "direct" ? "direct" : "concentration",
    OxCr_reported: input.OxCr_reported ?? "",
    OxCr_reported_unit: supported("OxCr_reported_unit", readyUnits, "umol/mmol"),
    Ox_Cr_spot: input.Ox_Cr_spot ?? "",
    Ox_Cr_spot_unit: supported("Ox_Cr_spot_unit", oxUnits, legacyConcentration ? "mg/dL:" + basis : "umol/L"),
    oxalateSpotReportingEntity: has("oxalateSpotReportingEntity") ? input.oxalateSpotReportingEntity : "",
    OxCr_same_specimen: ["confirmed", "different"].includes(input.OxCr_same_specimen) ? input.OxCr_same_specimen
      : input.ui_spotSameSpecimen_answer === "no" ? "different"
        : input.ui_spotSameSpecimen_answer === "yes" || (input.spotSameSpecimen === true && input.ui_spotSameSpecimen_answer !== "unknown") ? "confirmed" : "",
  };
  if (!has("Ucr_spot_unit")) session.inputs.Ucr_spot_unit = legacyConcentration || String(input.Ucr_spot ?? "").trim() ? "mg/dl" : "mmol/L";
}
function clearOxcrInputContext(options = {}) {
  const defaults = { OxCr_entry_mode: "concentration", OxCr_reported: "", OxCr_reported_unit: "umol/mmol", Ox_Cr_spot: "", Ox_Cr_spot_unit: "umol/L", OxCr_same_specimen: "", oxalateSpotReportingEntity: "" };
  Object.entries(defaults).forEach(([id, value]) => { const control = document.getElementById(id); if (control) control.value = value; });
  const picker = document.getElementById("ui_oxcr_known_problem");
  if (picker) picker.value = "";
  if (options.sharedUnit !== false && document.getElementById("formulaPicker")?.value === "OxCr_spot") {
    const cr = document.getElementById("Ucr_spot_unit"); if (cr) cr.value = "mmol/L";
  }
}
// Cit/Cr stores a unique unit and a separately reported mass basis. Historical
// Cit concentrations were explicitly calculated as citric acid in mg/dL. This
// migrates that saved value; it is not an assumption for a new mass entry.
function normalizeCitcrSessionInputs(session) {
  const withoutPicker = values => Object.fromEntries(Object.entries(values || {}).filter(([key]) => key !== "ui_citcr_known_problem"));
  if (Object.prototype.hasOwnProperty.call(session.inputs || {}, "ui_citcr_known_problem")) session.inputs = withoutPicker(session.inputs);
  if (Object.prototype.hasOwnProperty.call(session.preservedInputs || {}, "ui_citcr_known_problem")) session.preservedInputs = withoutPicker(session.preservedInputs);
  const input = { ...(session.preservedInputs || {}), ...session.inputs };
  clearCitcrInputContext({ sharedUnit: false });
  const has = key => Object.prototype.hasOwnProperty.call(input, key);
  const selected = (session.selectedFormula || input.formulaPicker) === "CitCr_spot";
  const keys = ["CitCr_entry_mode", "CitCr_reported", "CitCr_reported_unit", "CitCr_reported_basis", "Cit_Cr_spot", "Cit_Cr_spot_unit", "citrateSpotReportingEntity", "CitCr_same_specimen"];
  if (!selected && !keys.some(has)) return;
  const legacyConcentration = !has("Cit_Cr_spot_unit") && has("Cit_Cr_spot") && String(input.Cit_Cr_spot ?? "").trim() !== "";
  const unit = (key, values, fallback) => has(key) ? values.includes(input[key]) ? input[key] : "" : fallback;
  const basis = (key, fallback) => has(key) ? ["ion", "acid", "unknown"].includes(input[key]) ? input[key] : "unknown" : fallback;
  const provided = {};
  for (const key of ["Ucr_spot", "Ucr_spot_unit", "spotSameSpecimen", "ui_spotSameSpecimen_answer", "spotSampleKind", "spotMenstruation", "spotHematuria", "spotInfection", "spotExercise", "spotAcuteIllness", "spotDiureticUse", "spotKnownCKD",
    "ui_spotMenstruation_answer", "ui_spotHematuria_answer", "ui_spotInfection_answer", "ui_spotExercise_answer", "ui_spotAcuteIllness_answer", "ui_spotDiureticUse_answer", "ui_spotKnownCKD_answer"]) {
    if (has(key)) provided[key] = input[key];
  }
  // A sparse session must not complete itself using either old DOM operand.
  // Explicit blanks in inputs take precedence over preservedInputs.
  if (selected || has("Cit_Cr_spot")) provided.Ucr_spot = input.Ucr_spot ?? "";
  if (!has("Ucr_spot_unit") && (selected || has("Cit_Cr_spot"))) provided.Ucr_spot_unit = legacyConcentration || String(input.Ucr_spot ?? "").trim() ? "mg/dl" : "mmol/L";
  session.inputs = { ...session.inputs, ...provided,
    CitCr_entry_mode: input.CitCr_entry_mode === "direct" ? "direct" : "concentration",
    CitCr_reported: input.CitCr_reported ?? "",
    CitCr_reported_unit: unit("CitCr_reported_unit", ["umol/mmol", "mmol/mol", "mmol/mmol", "mol/mol", "mg/mg", "mg/g", "mg/mmol"], "umol/mmol"),
    CitCr_reported_basis: basis("CitCr_reported_basis", "unknown"),
    Cit_Cr_spot: input.Cit_Cr_spot ?? "",
    Cit_Cr_spot_unit: unit("Cit_Cr_spot_unit", ["umol/L", "mmol/L", "mg/L", "mg/dL"], legacyConcentration ? "mg/dL" : "umol/L"),
    citrateSpotReportingEntity: basis("citrateSpotReportingEntity", legacyConcentration ? "acid" : "unknown"),
    CitCr_same_specimen: ["confirmed", "different"].includes(input.CitCr_same_specimen) ? input.CitCr_same_specimen
      : input.ui_spotSameSpecimen_answer === "no" ? "different"
        : input.ui_spotSameSpecimen_answer === "yes" || (input.spotSameSpecimen === true && input.ui_spotSameSpecimen_answer !== "unknown") ? "confirmed" : "",
  };
}
function clearCitcrInputContext(options = {}) {
  const defaults = { CitCr_entry_mode: "concentration", CitCr_reported: "", CitCr_reported_unit: "umol/mmol", CitCr_reported_basis: "unknown", Cit_Cr_spot: "", Cit_Cr_spot_unit: "umol/L", citrateSpotReportingEntity: "unknown", CitCr_same_specimen: "" };
  Object.entries(defaults).forEach(([id, value]) => { const control = document.getElementById(id); if (control) control.value = value; });
  const picker = document.getElementById("ui_citcr_known_problem");
  if (picker) picker.value = "";
  if (options.sharedUnit !== false && document.getElementById("formulaPicker")?.value === "CitCr_spot") {
    const cr = document.getElementById("Ucr_spot_unit"); if (cr) cr.value = "mmol/L";
  }
}
// FENa's four operands belong to the incoming sample. A thin session must not
// complete itself with old DOM values, sample confirmations or known factors.
// The optional problem picker is a derived view, never a clinical fact.
function normalizeFenaSessionInputs(session) {
  const picker = "ui_fena_sample_issue";
  const withoutPicker = values => Object.fromEntries(Object.entries(values || {}).filter(([key]) => key !== picker));
  if (Object.prototype.hasOwnProperty.call(session.inputs || {}, picker)) session.inputs = withoutPicker(session.inputs);
  if (Object.prototype.hasOwnProperty.call(session.preservedInputs || {}, picker)) session.preservedInputs = withoutPicker(session.preservedInputs);
  const input = { ...(session.preservedInputs || {}), ...session.inputs };
  clearFenaInputContext({ shared: false });
  // Incoming sessions are replacements, not partial DOM patches. This also
  // covers another formula followed by a switch to FENa: no old sodium or
  // creatinine may complete that new sample. Supplied shared values survive.
  const has = key => Object.prototype.hasOwnProperty.call(input, key);
  const fields = {};
  for (const id of ["U_Na_spot", "S_Na_spot", "Ucr_spot", "Scr_spot"]) fields[id] = input[id] ?? "";
  for (const id of ["Ucr_spot_unit", "Scr_spot_unit"]) {
    // The existing calculator's historical creatinine unit was mg/dL.
    // Explicit blank/unknown units stay unknown rather than acquiring a default.
    // Ca/Cr now accepts mg/L for its urine operand. This shared replacement
    // pass must not erase that unit while restoring a Ca/Cr sample.
    const cacrMassUnit = id === "Ucr_spot_unit" && input[id] === "mg/L" &&
      ((session.selectedFormula || input.formulaPicker) === "CaCr_spot" || has("CaCr_entry_mode") || has("Ca_spot_unit"));
    fields[id] = has(id) ? cacrMassUnit || ["mg/dl", "mg/dL", "umol/L", "µmol/L", "umol", "µmol", "mmol/L", "mmol"].includes(input[id]) ? input[id] : "" : "mg/dl";
  }
  fields.FENa_sample_status = input.ui_spotSameSpecimen_answer === "no" || input.FENa_sample_status === "different-urine" ? "different-urine"
    : input.ui_spotPairedChemistry_answer === "no" ? "different-time"
      : ["different-time", "confirmed"].includes(input.FENa_sample_status) ? input.FENa_sample_status : "";
  for (const id of ["spotSameSpecimen", "spotPairedChemistry", "spotDiureticUse", "spotKnownCKD"]) {
    const key = `ui_${id}_answer`;
    fields[id] = input[id] === true;
    fields[key] = ["yes", "no", "unknown"].includes(input[key]) ? input[key] : "";
    // A supplied answer has precedence over a legacy checkbox. Unknown does
    // not turn into a negative clinical fact, but it does clear an old true.
    if (["yes", "no", "unknown"].includes(input[key])) fields[id] = fields[key] === "yes";
  }
  // A reported FENa problem also invalidates the shared paired-chemistry
  // confirmation used by FEK/FECl/FEHCO3/TRP. It is the same clinical fact even
  // when another formula is selected or an old snapshot still contains yes.
  const sharedIssueFields = [];
  if (["different-time", "different-urine"].includes(fields.FENa_sample_status)) {
    fields.spotPairedChemistry = false;
    fields.ui_spotPairedChemistry_answer = "no";
    sharedIssueFields.push("spotPairedChemistry", "ui_spotPairedChemistry_answer");
    // A time-only problem does not invalidate an otherwise confirmed urine
    // sample; urine-only calculations such as UAG may still use that sample.
    if (fields.FENa_sample_status === "different-urine") {
      fields.spotSameSpecimen = false;
      fields.ui_spotSameSpecimen_answer = "no";
      sharedIssueFields.push("spotSameSpecimen", "ui_spotSameSpecimen_answer");
    }
    // TmP/GFR shares these creatinine samples but carries its own time-only
    // confirmation. A urine mismatch withdraws confirmation without inventing
    // a wrong blood time; an independently reported no remains a known fact.
    if (has("tmpPairedSameTime") || has("ui_tmpPairedSameTime_answer") || document.getElementById("tmpPairedSameTime") || document.getElementById("ui_tmpPairedSameTime_answer")) {
      fields.tmpPairedSameTime = false;
      fields.ui_tmpPairedSameTime_answer = fields.FENa_sample_status === "different-time" || input.ui_tmpPairedSameTime_answer === "no" ? "no" : "unknown";
      sharedIssueFields.push("tmpPairedSameTime", "ui_tmpPairedSameTime_answer");
    }
  }
  // Clear existing controls, but do not invent unknown persisted keys for
  // absent controls. Explicit known issues remain facts even without a widget.
  const applicable = Object.fromEntries(Object.entries(fields).filter(([key]) => has(key) || document.getElementById(key) || sharedIssueFields.includes(key)));
  session.inputs = { ...session.inputs, ...applicable };
}
function clearFenaInputContext(options = {}) {
  const defaults = { FENa_sample_status: "", ui_fena_sample_issue: "" };
  if (options.shared !== false) {
    Object.assign(defaults, { U_Na_spot: "", S_Na_spot: "", Ucr_spot: "", Scr_spot: "", Scr_spot_unit: "mg/dl",
      spotSameSpecimen: false, ui_spotSameSpecimen_answer: "", spotPairedChemistry: false, ui_spotPairedChemistry_answer: "",
      spotDiureticUse: false, ui_spotDiureticUse_answer: "", spotKnownCKD: false, ui_spotKnownCKD_answer: "" });
    if (document.getElementById("formulaPicker")?.value === "FENa_spot") defaults.Ucr_spot_unit = "mg/dl";
  }
  Object.entries(defaults).forEach(([id, value]) => {
    const control = document.getElementById(id);
    if (control) { if (control.type === "checkbox") control.checked = value; else control.value = value; }
  });
}
// FEK uses the same creatinine and sample facts as FENa, normalized above.
// Its potassium operands must also belong wholly to this incoming session,
// even if a different formula is currently selected. Never finish a new
// sample with potassium or known clinical context from the previous patient.
function normalizeFekSessionInputs(session) {
  const picker = "ui_fek_sample_issue";
  const withoutPicker = values => Object.fromEntries(Object.entries(values || {}).filter(([key]) => key !== picker));
  if (Object.prototype.hasOwnProperty.call(session.inputs || {}, picker)) session.inputs = withoutPicker(session.inputs);
  if (Object.prototype.hasOwnProperty.call(session.preservedInputs || {}, picker)) session.preservedInputs = withoutPicker(session.preservedInputs);
  const input = { ...(session.preservedInputs || {}), ...session.inputs };
  const has = key => Object.prototype.hasOwnProperty.call(input, key);
  clearFekInputContext();
  const fields = {
    U_K_spot: input.U_K_spot ?? "", S_K_spot: input.S_K_spot ?? "",
    suspectedAKI: input.suspectedAKI === true,
    creatinineState: ["stable", "rapidlyChanging", "unknown"].includes(input.creatinineState) ? input.creatinineState : "unknown",
  };
  const answer = "ui_suspectedAKI_answer";
  if (has(answer) || document.getElementById(answer)) {
    fields[answer] = ["yes", "no", "unknown"].includes(input[answer]) ? input[answer] : "";
    if (["yes", "no", "unknown"].includes(input[answer])) fields.suspectedAKI = fields[answer] === "yes";
  }
  // Do not invent an unrendered question or turn a missing legacy checkbox
  // into a confirmed absence. The engine distinguishes false from no answer.
  session.inputs = { ...session.inputs, ...Object.fromEntries(Object.entries(fields).filter(([key]) => has(key) || document.getElementById(key))) };
}
function clearFekInputContext() {
  const defaults = { U_K_spot: "", S_K_spot: "", ui_fek_sample_issue: "", suspectedAKI: false, ui_suspectedAKI_answer: "", creatinineState: "unknown" };
  Object.entries(defaults).forEach(([id, value]) => {
    const control = document.getElementById(id);
    if (control) { if (control.type === "checkbox") control.checked = value; else control.value = value; }
  });
}
// New sessions replace the chloride pair even when a different spot formula
// is selected. Routine formula switches do not call this replacement path.
// FECl unit aliases are canonicalized before the shared FENa normalizer runs.
// That normalizer retains responsibility for shared creatinine/sample facts.
function normalizeFeclSessionInputs(session) {
  const picker = "ui_fecl_sample_issue";
  const withoutPicker = values => Object.fromEntries(Object.entries(values || {}).filter(([key]) => key !== picker));
  if (Object.prototype.hasOwnProperty.call(session.inputs || {}, picker)) session.inputs = withoutPicker(session.inputs);
  if (Object.prototype.hasOwnProperty.call(session.preservedInputs || {}, picker)) session.preservedInputs = withoutPicker(session.preservedInputs);
  const input = { ...(session.preservedInputs || {}), ...session.inputs };
  const has = key => Object.prototype.hasOwnProperty.call(input, key);
  clearFeclInputContext();
  const fields = { U_Cl_spot: input.U_Cl_spot ?? "", S_Cl_spot: input.S_Cl_spot ?? "" };
  if ((session.selectedFormula || input.formulaPicker) === "FECl_spot") {
    // Normalize equivalent unit names before native selects receive them.
    // Their option values are mg/dl, umol and mmol/L; assigning e.g. µmol/L
    // directly would empty the select despite an otherwise valid sample.
    // No concentration is converted: each alias denotes the same unit.
    for (const id of ["Ucr_spot_unit", "Scr_spot_unit"]) {
      if (!has(id)) continue;
      const unit = typeof input[id] === "string" ? input[id].trim().replace(/[µμ]/g, "u").toLowerCase() : "";
      fields[id] = unit === "mg/dl" ? "mg/dl" : ["umol", "umol/l"].includes(unit) ? "umol" : ["mmol", "mmol/l"].includes(unit) ? "mmol/L" : "";
    }
  }

  session.inputs = { ...session.inputs, ...Object.fromEntries(Object.entries(fields).filter(([key]) => has(key) || document.getElementById(key))) };
}
function clearFeclInputContext() {
  for (const id of ["U_Cl_spot", "S_Cl_spot", "ui_fecl_sample_issue"]) {
    const control = document.getElementById(id);
    if (control) control.value = "";
  }
}
// New sessions replace the bicarbonate pair and any old loading answer even when a different spot formula
// is selected. Routine formula switches do not call this replacement path.
// FEHCO3 unit aliases are canonicalized before the shared FENa normalizer runs.
// That normalizer retains responsibility for shared creatinine/sample facts.
function normalizeFehco3SessionInputs(session) {
  const picker = "ui_fehco3_sample_issue";
  const withoutPicker = values => Object.fromEntries(Object.entries(values || {}).filter(([key]) => key !== picker));
  if (Object.prototype.hasOwnProperty.call(session.inputs || {}, picker)) session.inputs = withoutPicker(session.inputs);
  if (Object.prototype.hasOwnProperty.call(session.preservedInputs || {}, picker)) session.preservedInputs = withoutPicker(session.preservedInputs);
  const input = { ...(session.preservedInputs || {}), ...session.inputs };
  const has = key => Object.prototype.hasOwnProperty.call(input, key);
  clearFehco3InputContext();
  const fields = { U_HCO3_spot: input.U_HCO3_spot ?? "", S_HCO3_spot: input.S_HCO3_spot ?? "" };
  // Loading is an independent fact. A missing incoming answer cannot inherit
  // a preceding patient's test, and unchecked alone does not establish no.
  const loadAnswer = "ui_spotBicarbonateLoad_answer";
  if (has("spotBicarbonateLoad") || has(loadAnswer) || document.getElementById("spotBicarbonateLoad") || document.getElementById(loadAnswer)) {
    fields.spotBicarbonateLoad = input.spotBicarbonateLoad === true;
    fields[loadAnswer] = ["yes", "no", "unknown"].includes(input[loadAnswer]) ? input[loadAnswer] : "";
    if (["yes", "no", "unknown"].includes(input[loadAnswer])) fields.spotBicarbonateLoad = fields[loadAnswer] === "yes";
  }
  if ((session.selectedFormula || input.formulaPicker) === "FEHCO3_spot") {
    // Normalize equivalent unit names before native selects receive them.
    // Their option values are mg/dl, umol and mmol/L; assigning e.g. µmol/L
    // directly would empty the select despite an otherwise valid sample.
    // No concentration is converted: each alias denotes the same unit.
    for (const id of ["Ucr_spot_unit", "Scr_spot_unit"]) {
      if (!has(id)) continue;
      const unit = typeof input[id] === "string" ? input[id].trim().replace(/[µμ]/g, "u").toLowerCase() : "";
      fields[id] = unit === "mg/dl" ? "mg/dl" : ["umol", "umol/l"].includes(unit) ? "umol" : ["mmol", "mmol/l"].includes(unit) ? "mmol/L" : "";
    }
  }

  session.inputs = { ...session.inputs, ...Object.fromEntries(Object.entries(fields).filter(([key]) => has(key) || document.getElementById(key))) };
}
function clearFehco3InputContext() {
  const defaults = { U_HCO3_spot: "", S_HCO3_spot: "", ui_fehco3_sample_issue: "", spotBicarbonateLoad: false, ui_spotBicarbonateLoad_answer: "" };
  for (const [id, value] of Object.entries(defaults)) {
    const control = document.getElementById(id);
    if (control) { if (control.type === "checkbox") control.checked = value; else control.value = value; }
  }
}
// Clear values within the current FECl sample without erasing a known issue
// or claiming another formula's independent protocol has been confirmed.
function restoreClearedFeclContext(event) {
  const saved = event?.clcrPreservedFeclContext;
  if (event?.clcrClearedFormula !== "FECl_spot" || !saved || typeof saved !== "object" || Array.isArray(saved)) return;
  const keys = ["age", "ageMonths", "ageDays", "Ucr_spot_unit", "Scr_spot_unit", "FENa_sample_status", "creatinineState", "spotSampleKind"];
  for (const id of ["spotSameSpecimen", "spotPairedChemistry", "spotDiureticUse", "spotKnownCKD", "suspectedAKI", "tmpPairedSameTime", "tmpOvernightFasting", "spotBicarbonateLoad"]) keys.push(id, `ui_${id}_answer`);
  const vault = window.__vildaClcrVersionValueVault && typeof window.__vildaClcrVersionValueVault === "object" ? window.__vildaClcrVersionValueVault : (window.__vildaClcrVersionValueVault = {});
  for (const id of keys) {
    if (!Object.prototype.hasOwnProperty.call(saved, id) || !["string", "boolean", "number"].includes(typeof saved[id])) continue;
    const control = document.getElementById(id);
    if (control) { if (control.type === "checkbox") control.checked = saved[id] === true; else control.value = String(saved[id]); }
    vault[id] = saved[id];
  }
}
// Clear values within the current FEHCO3 sample without erasing a known issue
// or claiming another formula's independent protocol has been confirmed.
function restoreClearedFehco3Context(event) {
  const saved = event?.clcrPreservedFehco3Context;
  if (event?.clcrClearedFormula !== "FEHCO3_spot" || !saved || typeof saved !== "object" || Array.isArray(saved)) return;
  const keys = ["age", "ageMonths", "ageDays", "Ucr_spot_unit", "Scr_spot_unit", "FENa_sample_status", "creatinineState", "spotSampleKind"];
  for (const id of ["spotSameSpecimen", "spotPairedChemistry", "spotDiureticUse", "spotKnownCKD", "suspectedAKI", "tmpPairedSameTime", "tmpOvernightFasting", "spotBicarbonateLoad"]) keys.push(id, `ui_${id}_answer`);
  const vault = window.__vildaClcrVersionValueVault && typeof window.__vildaClcrVersionValueVault === "object" ? window.__vildaClcrVersionValueVault : (window.__vildaClcrVersionValueVault = {});
  for (const id of keys) {
    if (!Object.prototype.hasOwnProperty.call(saved, id) || !["string", "boolean", "number"].includes(typeof saved[id])) continue;
    const control = document.getElementById(id);
    if (control) { if (control.type === "checkbox") control.checked = saved[id] === true; else control.value = String(saved[id]); }
    vault[id] = saved[id];
  }
}
/* KLIRENS-UAG-SESSION: source tools/patch-klirens-uag-session.mjs */
function normalizeUagSessionInputs(session) {
  const input = { ...(session.preservedInputs || {}), ...session.inputs };
  const has = key => Object.prototype.hasOwnProperty.call(input, key);
  const flag = "spotNagmaContext", answer = "ui_spotNagmaContext_answer";
  const fields = {
    [flag]: input[flag] === true,
    [answer]: ["yes", "no", "unknown"].includes(input[answer]) ? input[answer] : "",
  };
  if (["yes", "no", "unknown"].includes(input[answer])) fields[flag] = fields[answer] === "yes";
  // This path replaces a session, including another formula followed by UAG.
  // A preceding patient's NAGMA must never complete that incoming sample.
  for (const [id, value] of Object.entries(fields)) {
    const control = document.getElementById(id);
    if (control) { if (control.type === "checkbox") control.checked = value; else control.value = value; }
  }
  session.inputs = { ...session.inputs, ...Object.fromEntries(Object.entries(fields).filter(([id]) => has(id) || document.getElementById(id))) };
}
function clearUagInputContext() {
  const defaults = { U_Na_spot: "", U_K_spot: "", U_Cl_spot: "", spotNagmaContext: false, ui_spotNagmaContext_answer: "" };
  for (const [id, value] of Object.entries(defaults)) {
    const control = document.getElementById(id);
    if (control) { if (control.type === "checkbox") control.checked = value; else control.value = value; }
  }
}
function restoreClearedUagContext(event) {
  const saved = event?.clcrPreservedUagContext;
  if (event?.clcrClearedFormula !== "AGu_spot" || !saved || typeof saved !== "object" || Array.isArray(saved)) return;
  const keys = ["age", "ageMonths", "ageDays", "Ucr_spot_unit", "Scr_spot_unit", "creatinineState"];
  for (const id of ["spotDiureticUse", "spotKnownCKD", "suspectedAKI", "spotNagmaContext", "tmpOvernightFasting", "spotBicarbonateLoad"]) keys.push(id, "ui_" + id + "_answer");
  const values = Object.fromEntries(keys.filter(id => Object.prototype.hasOwnProperty.call(saved, id) && ["string", "boolean", "number"].includes(typeof saved[id])).map(id => [id, saved[id]]));
  // Clear starts a new urine sample. Neither old mismatches nor confirmations
  // describe it. A known blood timing problem remains independent evidence:
  // it does not block urine-only UAG, but still matters after switching to FE.
  const bloodProblem = saved.FENa_sample_status === "different-time" || saved.ui_spotPairedChemistry_answer === "no" && saved.FENa_sample_status !== "different-urine";
  Object.assign(values, {
    U_Na_spot: "", U_K_spot: "", U_Cl_spot: "", spotSampleKind: "",
    spotSameSpecimen: false, ui_spotSameSpecimen_answer: "",
    spotPairedChemistry: false, ui_spotPairedChemistry_answer: bloodProblem ? "no" : "",
    FENa_sample_status: bloodProblem ? "different-time" : "",
    tmpPairedSameTime: false,
    ui_tmpPairedSameTime_answer: saved.ui_tmpPairedSameTime_answer === "no" ? "no" : saved.ui_tmpPairedSameTime_answer === "unknown" ? "unknown" : "",
  });
  const vault = window.__vildaClcrVersionValueVault && typeof window.__vildaClcrVersionValueVault === "object" ? window.__vildaClcrVersionValueVault : (window.__vildaClcrVersionValueVault = {});
  for (const [id, value] of Object.entries(values)) {
    const control = document.getElementById(id);
    if (control) { if (control.type === "checkbox") control.checked = value === true; else control.value = String(value); }
    vault[id] = value;
  }
}
/* KLIRENS-TMP-GFR-SESSION: source tools/patch-klirens-tmp-session.mjs */
function prepareTmpGfrSession(session) {
  const preserved = session.preservedInputs;
  if (!preserved || typeof preserved !== "object" || Array.isArray(preserved)) return session;
  const formula = session.selectedFormula || session.inputs?.formulaPicker || preserved.formulaPicker;
  if (formula !== "TMP_GFR") return session;
  return { ...session, selectedFormula: formula, inputs: session.inputs && typeof session.inputs === "object" ? session.inputs : {} };
}
function normalizeTmpGfrSessionInputs(session) {
  const input = { ...(session.preservedInputs || {}), ...session.inputs };
  const has = key => Object.prototype.hasOwnProperty.call(input, key);
  const fields = {
    U_PO4_spot: input.U_PO4_spot ?? "",
    S_PO4_spot: input.S_PO4_spot ?? "",
    tmpBurosumab: input.tmpBurosumab === true,
    tmpDaysSinceDose: typeof input.tmpDaysSinceDose === "string" || typeof input.tmpDaysSinceDose === "number" ? input.tmpDaysSinceDose : "",
  };
  for (const id of ["U_PO4_spot_unit", "S_PO4_spot_unit"]) {
    const unit = typeof input[id] === "string" ? input[id].trim().toLowerCase() : "";
    fields[id] = !has(id) ? "mg/dl" : unit === "mg/dl" ? "mg/dl" : unit === "mmol/l" ? "mmol/L" : "";
  }
  // These fields remain historical facts, not mandatory new questions.
  for (const id of ["tmpPairedSameTime", "tmpOvernightFasting"]) {
    const key = "ui_" + id + "_answer";
    fields[id] = input[id] === true;
    fields[key] = ["yes", "no", "unknown"].includes(input[key]) ? input[key] : "";
    if (["yes", "no", "unknown"].includes(input[key])) { fields[id] = fields[key] === "yes"; }
  }
  if ((session.selectedFormula || input.formulaPicker) === "TMP_GFR") {
    for (const id of ["Ucr_spot_unit", "Scr_spot_unit"]) {
      if (!has(id)) continue;
      const unit = typeof input[id] === "string" ? input[id].trim().replace(/[µμ]/g, "u").toLowerCase() : "";
      fields[id] = unit === "mg/dl" ? "mg/dl" : ["umol", "umol/l"].includes(unit) ? "umol" : ["mmol", "mmol/l"].includes(unit) ? "mmol/L" : "";
    }
  }
  // Preserved-only sessions carry their historical patient context too.
  for (const id of ["age", "ageMonths", "ageDays", "sex"]) if (has(id)) fields[id] = input[id];
  const applicable = Object.fromEntries(Object.entries(fields).filter(([id]) => has(id) || document.getElementById(id)));
  for (const [id, value] of Object.entries(applicable)) {
    const control = document.getElementById(id);
    if (control) { if (control.type === "checkbox") control.checked = value; else control.value = value; }
  }
  session.inputs = { ...session.inputs, ...applicable };
}
function clearTmpGfrInputContext() {
  const defaults = { U_PO4_spot: "", S_PO4_spot: "", U_PO4_spot_unit: "mg/dl", S_PO4_spot_unit: "mg/dl", tmpBurosumab: false, tmpDaysSinceDose: "",
    tmpPairedSameTime: false, ui_tmpPairedSameTime_answer: "", tmpOvernightFasting: false, ui_tmpOvernightFasting_answer: "" };
  for (const [id, value] of Object.entries(defaults)) {
    const control = document.getElementById(id);
    if (control) { if (control.type === "checkbox") control.checked = value; else control.value = value; }
  }
}
function restoreClearedTmpGfrContext(event) {
  const saved = event?.clcrPreservedTmpGfrContext;
  if (event?.clcrClearedFormula !== "TMP_GFR" || !saved || typeof saved !== "object" || Array.isArray(saved)) return;
  const keys = ["age", "ageMonths", "ageDays", "sex", "Ucr_spot_unit", "Scr_spot_unit", "U_PO4_spot_unit", "S_PO4_spot_unit", "creatinineState", "tmpBurosumab"];
  for (const id of ["spotDiureticUse", "spotKnownCKD", "suspectedAKI", "spotBicarbonateLoad"]) keys.push(id, "ui_" + id + "_answer");
  const values = Object.fromEntries(keys.filter(id => Object.prototype.hasOwnProperty.call(saved, id) && ["string", "boolean", "number"].includes(typeof saved[id])).map(id => [id, saved[id]]));
  // Clear starts a new paired blood/urine sample. Neither old confirmations
  // nor known mismatches or the prior dose interval describe the new sample.
  Object.assign(values, { U_PO4_spot: "", S_PO4_spot: "", Ucr_spot: "", Scr_spot: "", tmpDaysSinceDose: "",
    FENa_sample_status: "", spotSampleKind: "", spotSameSpecimen: false, ui_spotSameSpecimen_answer: "",
    spotPairedChemistry: false, ui_spotPairedChemistry_answer: "", tmpPairedSameTime: false, ui_tmpPairedSameTime_answer: "",
    tmpOvernightFasting: false, ui_tmpOvernightFasting_answer: "" });
  const vault = window.__vildaClcrVersionValueVault && typeof window.__vildaClcrVersionValueVault === "object" ? window.__vildaClcrVersionValueVault : (window.__vildaClcrVersionValueVault = {});
  for (const [id, value] of Object.entries(values)) {
    const control = document.getElementById(id);
    if (control) { if (control.type === "checkbox") control.checked = value === true; else control.value = String(value); }
    vault[id] = value;
  }
}
/* KLIRENS-PH-SESSION: source tools/patch-klirens-ph-session.mjs */
window.ClcrPhSession = Object.freeze({
  CONTEXT_IDS: Object.freeze([
    "age", "ageMonths", "ageDays", "sex", "weight", "height", "newbornContext",
    "creatinineState", "spotSampleKind", "FENa_sample_status", "Ucr_spot_unit", "Scr_spot_unit",
    "U_PO4_spot_unit", "S_PO4_spot_unit", "tmpBurosumab", "tmpDaysSinceDose",
    ...["spotMenstruation", "spotHematuria", "spotInfection", "spotExercise", "spotAcuteIllness",
      "spotSameSpecimen", "spotPairedChemistry", "spotDiureticUse", "spotKnownCKD", "suspectedAKI",
      "tmpPairedSameTime", "tmpOvernightFasting", "spotBicarbonateLoad", "spotNagmaContext",
      "stoneSpotFasting", "stonePhPersistent", "stoneUtiExcluded"].flatMap(id => [id, "ui_" + id + "_answer"]),
  ]),
});
function preparePhSession(session) {
  if (!session || typeof session !== "object" || Array.isArray(session)) return session;
  const preserved = session.preservedInputs;
  if (!preserved || typeof preserved !== "object" || Array.isArray(preserved)) return session;
  const formula = session.selectedFormula || session.inputs?.formulaPicker || preserved.formulaPicker;
  if (formula !== "pH_spot") return session;
  return { ...session, selectedFormula: formula, inputs: session.inputs && typeof session.inputs === "object" && !Array.isArray(session.inputs) ? session.inputs : {} };
}
function normalizePhSessionInputs(session) {
  const input = { ...(session.preservedInputs || {}), ...session.inputs };
  const control = document.getElementById("U_pH");
  const has = Object.prototype.hasOwnProperty.call(input, "U_pH");
  // Preserve zero, exact entered decimals and explicit blanks. Validation
  // belongs to the pH engine; restoring must never clamp or round a value.
  const value = input.U_pH ?? "";
  if (control) control.value = value;
  if (has || control) session.inputs = { ...session.inputs, U_pH: value };
}
function clearPhInputContext() {
  const control = document.getElementById("U_pH");
  if (control) control.value = "";
}
function restoreClearedPhContext(event) {
  const saved = event?.clcrPreservedPhContext;
  if (event?.clcrClearedFormula !== "pH_spot" || !saved || typeof saved !== "object" || Array.isArray(saved)) return;
  // Removing optional pH questions does not delete known facts from other
  // formulas. Restore only the agreed context whitelist, never arbitrary keys.
  const values = Object.fromEntries(window.ClcrPhSession.CONTEXT_IDS
    .filter(id => Object.prototype.hasOwnProperty.call(saved, id) &&
      (typeof saved[id] === "string" || typeof saved[id] === "boolean" || typeof saved[id] === "number" && Number.isFinite(saved[id])))
    .map(id => [id, saved[id]]));
  values.U_pH = "";
  const vault = window.__vildaClcrVersionValueVault && typeof window.__vildaClcrVersionValueVault === "object" && !Array.isArray(window.__vildaClcrVersionValueVault)
    ? window.__vildaClcrVersionValueVault : (window.__vildaClcrVersionValueVault = {});
  for (const [id, value] of Object.entries(values)) {
    const control = document.getElementById(id);
    if (control) { if (control.type === "checkbox") control.checked = value === true; else control.value = String(value); }
    vault[id] = value;
  }
}
/* KLIRENS-UA-SESSION: source tools/patch-klirens-ua-session.mjs */
window.ClcrUaSession = Object.freeze({
  DEFAULTS: Object.freeze({ UA_inputMode: "concentration", UA_concentration: "", UA_concentrationUnit: "mg/dL",
    UA_volume: "", UA_volumeUnit: "mL", UA_reportedValue: "", UA_reportedUnit: "mg/24h", UA_collectionHours: "24" }),
  CONTEXT_IDS: Object.freeze(["age", "ageMonths", "ageDays", "sex", "weight", "height", "newbornContext", "Cl24CollectionProblem",
    ...["collectionStartVoidDiscarded", "collectionFinalVoidIncluded", "collectionNoMissedVoids", "collectionNoSpillage",
      "collectionNoExtraVoids", "collectionStorageFollowed"].flatMap(id => [id, "ui_" + id + "_answer"])]),
});
function prepareUaSession(session) {
  if (!session || typeof session !== "object" || Array.isArray(session)) return session;
  const preserved = session.preservedInputs;
  if (!preserved || typeof preserved !== "object" || Array.isArray(preserved)) return session;
  const formula = session.selectedFormula || session.inputs?.formulaPicker || preserved.formulaPicker;
  if (formula !== "UA_mgkg") return session;
  return { ...session, selectedFormula: formula, preservedInputs: { ...preserved },
    inputs: session.inputs && typeof session.inputs === "object" && !Array.isArray(session.inputs) ? session.inputs : {} };
}
function normalizeUaSessionInputs(session) {
  const isRecord = value => value && typeof value === "object" && !Array.isArray(value);
  const originalInputs = isRecord(session.inputs) ? session.inputs : {};
  const preserved = isRecord(session.preservedInputs) ? session.preservedInputs : {};
  const incoming = { ...preserved, ...originalInputs };
  const has = id => Object.prototype.hasOwnProperty.call(incoming, id);
  const formula = session.selectedFormula || incoming.formulaPicker;
  const selected = formula === "UA_mgkg";
  const ids = Object.keys(window.ClcrUaSession.DEFAULTS);
  const hasUa = ids.some(has);
  window.ClcrUaUi?.ensureControls?.(document);
  const primitive = value => value == null ? "" : typeof value === "string" || typeof value === "number" || typeof value === "boolean" ? String(value) : "";
  const fields = Object.fromEntries(ids.map(id => [id, has(id) ? primitive(incoming[id]) : window.ClcrUaSession.DEFAULTS[id]]));
  // Legacy values are canonically mg/dL and mL. They seed the new controls only
  // for an explicitly restored UA calculation; other formulas keep their data.
  if (selected && !hasUa) {
    if (has("U_UA")) fields.UA_concentration = primitive(incoming.U_UA);
    if (has("V24")) fields.UA_volume = primitive(incoming.V24);
    const contexts = [incoming, session.context, session.sourceContext, session.collection, session.collectionAnalysis].filter(isRecord)
      .flatMap(context => [context, context.collection, context.collectionAnalysis, context.inputs, context.referenceContext].filter(isRecord));
    let minutes = null;
    for (const context of contexts) {
      for (const key of ["durationMinutes", "collectionMinutes", "recordedDurationMinutes"]) {
        const raw = context[key];
        if (typeof raw !== "number" && typeof raw !== "string") continue;
        const text = String(raw).trim().replace(",", ".");
        if (!/^[+]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(text)) continue;
        const candidate = Number(text);
        if (Number.isFinite(candidate) && candidate > 0) { minutes = candidate; break; }
      }
      if (minutes !== null) break;
    }
    if (minutes !== null) fields.UA_collectionHours = String(minutes / 60);
    else if (has("collectionStartAt") && String(incoming.collectionStartAt ?? "").trim() || has("collectionEndAt") && String(incoming.collectionEndAt ?? "").trim()) {
      // No timezone or resolved duration was captured in the old format. The
      // historical result stays frozen; editing requests an explicit duration.
      fields.UA_collectionHours = "";
    }
  }
  for (const [id, value] of Object.entries(fields)) {
    const control = document.getElementById(id);
    if (control) control.value = value;
  }
  // Protocol facts and dates belong to the incoming collection. Missing facts
  // are unknown, never an old patient's known error or a positive confirmation.
  for (const id of [...window.ClcrUaSession.CONTEXT_IDS.filter(key => !["age", "ageMonths", "ageDays", "sex", "weight", "height", "newbornContext"].includes(key)), "collectionStartAt", "collectionEndAt"]) {
    const control = document.getElementById(id);
    if (!control) continue;
    if (has(id)) {
      if (control.type === "checkbox") control.checked = incoming[id] === true;
      else control.value = primitive(incoming[id]);
    } else if (control.type === "checkbox") control.checked = false;
    else control.value = "";
  }
  const applicable = Object.fromEntries(Object.entries(fields).filter(([id]) => selected || has(id) || document.getElementById(id)));
  const inputs = { ...originalInputs, ...applicable };
  // Preserved-only sessions also restore their own patient and collection
  // context. Existing explicit input values, including blanks, take priority.
  for (const id of [...window.ClcrUaSession.CONTEXT_IDS, "collectionStartAt", "collectionEndAt"]) if (has(id)) inputs[id] = incoming[id];
  session.inputs = inputs;
}
function clearUaInputContext() {
  for (const [id, value] of Object.entries(window.ClcrUaSession.DEFAULTS)) {
    const control = document.getElementById(id);
    if (control) control.value = value;
  }
}
function restoreClearedUaContext(event) {
  if (event?.clcrClearedFormula !== "UA_mgkg") return;
  clearUaInputContext();
  const saved = event?.clcrPreservedUaContext;
  if (!saved || typeof saved !== "object" || Array.isArray(saved)) return;
  const values = Object.fromEntries(window.ClcrUaSession.CONTEXT_IDS
    .filter(id => Object.prototype.hasOwnProperty.call(saved, id) &&
      (typeof saved[id] === "string" || typeof saved[id] === "boolean" || typeof saved[id] === "number" && Number.isFinite(saved[id])))
    .map(id => [id, saved[id]]));
  Object.assign(values, window.ClcrUaSession.DEFAULTS);
  const vault = window.__vildaClcrVersionValueVault && typeof window.__vildaClcrVersionValueVault === "object" && !Array.isArray(window.__vildaClcrVersionValueVault)
    ? window.__vildaClcrVersionValueVault : (window.__vildaClcrVersionValueVault = {});
  for (const [id, value] of Object.entries(values)) {
    const control = document.getElementById(id);
    if (control) { if (control.type === "checkbox") control.checked = value === true; else control.value = String(value); }
    vault[id] = value;
  }
  // resetApp rendered before the session listener restored the known mass.
  // Refresh once after every clear listener has finished, so the summary and
  // readiness describe the restored patient context and the empty new sample.
  setTimeout(() => {
    try { window.ClcrUiWorkflow?.refresh?.(); window.clcrUpdate?.(); } catch {}
  }, 0);
}
/* KLIRENS-CA-DZM-SESSION: source tools/patch-klirens-ca-dzm-session.mjs */
window.ClcrCaDzmSession = Object.freeze({
  DEFAULTS: Object.freeze({ CA_inputMode: "concentration", CA_concentration: "", CA_concentrationUnit: "mmol/L",
    CA_volume: "", CA_volumeUnit: "mL", CA_reportedValue: "", CA_reportedUnit: "mg/24h", CA_collectionHours: "24", CA_clinicalMode: "general" }),
  CONTEXT_IDS: Object.freeze(["age", "ageMonths", "ageDays", "sex", "weight", "height", "newbornContext", "CA_clinicalMode", "Cl24CollectionProblem",
    ...["collectionStartVoidDiscarded", "collectionFinalVoidIncluded", "collectionNoMissedVoids", "collectionNoSpillage",
      "collectionNoExtraVoids", "collectionStorageFollowed"].flatMap(id => [id, "ui_" + id + "_answer"])]),
});
function normalizeCaDzmSessionInputs(session) {
  const isRecord = value => value && typeof value === "object" && !Array.isArray(value);
  const originalInputs = isRecord(session.inputs) ? session.inputs : {};
  const preserved = isRecord(session.preservedInputs) ? session.preservedInputs : {};
  const incoming = { ...preserved, ...originalInputs };
  const has = id => Object.prototype.hasOwnProperty.call(incoming, id);
  const formula = session.selectedFormula || incoming.formulaPicker;
  const selected = formula === "Ca_mgkg";
  if (selected) session.selectedFormula = formula;
  const ids = Object.keys(window.ClcrCaDzmSession.DEFAULTS);
  const hasCa = ids.some(has);
  window.ClcrCaDzmUi?.ensureControls?.(document);
  const primitive = value => value == null ? "" : typeof value === "string" || typeof value === "number" || typeof value === "boolean" ? String(value) : "";
  const fields = Object.fromEntries(ids.map(id => [id, has(id) ? primitive(incoming[id]) : window.ClcrCaDzmSession.DEFAULTS[id]]));
  // Legacy calcium values are canonically mmol/L and mL. They seed the new controls only
  // for an explicitly restored calcium calculation; other formulas keep their data.
  if (selected && !hasCa) {
    if (has("U_Ca")) fields.CA_concentration = primitive(incoming.U_Ca);
    if (has("V24")) fields.CA_volume = primitive(incoming.V24);
    const contexts = [incoming, session.context, session.sourceContext, session.collection, session.collectionAnalysis].filter(isRecord)
      .flatMap(context => [context, context.collection, context.collectionAnalysis, context.inputs, context.referenceContext].filter(isRecord));
    let minutes = null;
    for (const context of contexts) {
      for (const key of ["durationMinutes", "collectionMinutes", "recordedDurationMinutes"]) {
        const raw = context[key];
        if (typeof raw !== "number" && typeof raw !== "string") continue;
        const text = String(raw).trim().replace(",", ".");
        if (!/^[+]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(text)) continue;
        const candidate = Number(text);
        if (Number.isFinite(candidate) && candidate > 0) { minutes = candidate; break; }
      }
      if (minutes !== null) break;
    }
    if (minutes !== null) fields.CA_collectionHours = String(minutes / 60);
    else if (has("collectionStartAt") && String(incoming.collectionStartAt ?? "").trim() || has("collectionEndAt") && String(incoming.collectionEndAt ?? "").trim()) {
      // No timezone or resolved duration was captured in the old format. The
      // historical result stays frozen; editing requests an explicit duration.
      fields.CA_collectionHours = "";
    }
  }
  for (const [id, value] of Object.entries(fields)) {
    const control = document.getElementById(id);
    if (control) control.value = value;
  }
  // Protocol facts and dates belong to the incoming collection. Missing facts
  // are unknown, never an old patient's known error or a positive confirmation.
  for (const id of [...window.ClcrCaDzmSession.CONTEXT_IDS.filter(key => !["age", "ageMonths", "ageDays", "sex", "weight", "height", "newbornContext", "CA_clinicalMode"].includes(key)), "collectionStartAt", "collectionEndAt"]) {
    const control = document.getElementById(id);
    if (!control) continue;
    if (has(id)) {
      if (control.type === "checkbox") control.checked = incoming[id] === true;
      else control.value = primitive(incoming[id]);
    } else if (control.type === "checkbox") control.checked = false;
    else control.value = "";
  }
  const applicable = Object.fromEntries(Object.entries(fields).filter(([id]) => selected || has(id) || document.getElementById(id)));
  const inputs = { ...originalInputs, ...applicable };
  // Preserved-only sessions also restore their own patient and collection
  // context. Existing explicit input values, including blanks, take priority.
  for (const id of [...window.ClcrCaDzmSession.CONTEXT_IDS, "collectionStartAt", "collectionEndAt"]) if (has(id)) inputs[id] = incoming[id];
  session.inputs = inputs;
}
function clearCaDzmInputContext() {
  for (const [id, value] of Object.entries(window.ClcrCaDzmSession.DEFAULTS)) {
    const control = document.getElementById(id);
    if (control) control.value = value;
  }
}
function restoreClearedCaDzmContext(event) {
  if (event?.clcrClearedFormula !== "Ca_mgkg") return;
  clearCaDzmInputContext();
  const saved = event?.clcrPreservedCaDzmContext;
  if (!saved || typeof saved !== "object" || Array.isArray(saved)) return;
  const values = Object.fromEntries(window.ClcrCaDzmSession.CONTEXT_IDS
    .filter(id => Object.prototype.hasOwnProperty.call(saved, id) &&
      (typeof saved[id] === "string" || typeof saved[id] === "boolean" || typeof saved[id] === "number" && Number.isFinite(saved[id])))
    .map(id => [id, saved[id]]));
  Object.assign(values, window.ClcrCaDzmSession.DEFAULTS);
  if (["general", "hypo", "phpt"].includes(saved.CA_clinicalMode)) values.CA_clinicalMode = saved.CA_clinicalMode;
  const vault = window.__vildaClcrVersionValueVault && typeof window.__vildaClcrVersionValueVault === "object" && !Array.isArray(window.__vildaClcrVersionValueVault)
    ? window.__vildaClcrVersionValueVault : (window.__vildaClcrVersionValueVault = {});
  for (const [id, value] of Object.entries(values)) {
    const control = document.getElementById(id);
    if (control) { if (control.type === "checkbox") control.checked = value === true; else control.value = String(value); }
    vault[id] = value;
  }
  // resetApp rendered before the session listener restored the known mass.
  // Refresh once after every clear listener has finished, so the summary and
  // readiness describe the restored patient context and the empty new sample.
  setTimeout(() => {
    try { window.ClcrUiWorkflow?.refresh?.(); window.clcrUpdate?.(); } catch {}
  }, 0);
}
/* KLIRENS-MG-DZM-SESSION: source tools/patch-klirens-mg-dzm-session.mjs */
(function installMgDzmSessionAdapter() {
  "use strict";
  const DEFAULTS = Object.freeze({ MG_inputMode: "concentration", MG_concentration: "", MG_concentrationUnit: "mg/L",
    MG_volume: "", MG_volumeUnit: "mL", MG_reportedValue: "", MG_reportedUnit: "mg/24h", MG_collectionHours: "24", MG_collectionSource: "assumed-24h" });
  const PROTOCOL_IDS = Object.freeze(["collectionStartVoidDiscarded", "collectionFinalVoidIncluded", "collectionNoMissedVoids",
    "collectionNoSpillage", "collectionNoExtraVoids", "collectionStorageFollowed"]);
  const CONTEXT_IDS = Object.freeze(["age", "ageMonths", "ageDays", "sex", "weight", "height", "newbornContext", "Cl24CollectionProblem",
    ...PROTOCOL_IDS.flatMap(id => [id, "ui_" + id + "_answer"])]);
  const TIMED = new Set(["cl24", "Ca_mgkg", "UA_mgkg", "Mg_mgkg", "PO4_mgkg", "Prot_mgkg", "Na_mmol_d", "K_mmol_d", "Ox_mgkg", "Cit_mgkg", "pH24"]);
  const originals = new WeakMap();
  const object = value => value && typeof value === "object" && !Array.isArray(value);
  const own = (value, key) => Object.prototype.hasOwnProperty.call(value || {}, key);
  const absent = value => value == null || typeof value === "string" && !value.trim();
  const primitive = value => value == null ? "" : ["string", "number", "boolean"].includes(typeof value) ? String(value) : "";
  const incoming = session => ({ ...(object(session.preservedInputs) ? session.preservedInputs : {}), ...(object(session.inputs) ? session.inputs : {}) });
  const original = session => originals.get(session) || incoming(session);
  const selected = (session, values) => session.selectedFormula || values.formulaPicker || "";
  const numeric = value => {
    if (!["number", "string"].includes(typeof value) || !/^[+]?(?:\d+(?:[.,]\d*)?|[.,]\d+)(?:e[+-]?\d+)?$/i.test(String(value).trim())) return null;
    const number = Number(String(value).trim().replace(",", "."));
    return Number.isFinite(number) && number > 0 && Number.isFinite(number * 60) ? number : null;
  };
  const enteredHours = value => typeof window.ClcrCollectionDuration?.parseHours === "function"
    ? window.ClcrCollectionDuration.parseHours(value)
    : numeric(value);
  function setControls(fields) {
    for (const [id, value] of Object.entries(fields)) {
      const control = document.getElementById(id);
      if (control) { if (control.type === "checkbox") control.checked = value === true; else control.value = primitive(value); }
    }
  }
  function capturedDuration(session, values) {
    const contexts = [values, session.context, session.sourceContext, session.collection, session.collectionAnalysis].filter(object)
      .flatMap(context => [context, context.collection, context.collectionAnalysis, context.inputs, context.referenceContext].filter(object));
    for (const context of contexts) {
      for (const key of ["collectionHours", "durationHours", "recordedDurationHours"]) {
        if (own(context, key) && !absent(context[key]) && ["number", "string"].includes(typeof context[key])) return primitive(context[key]);
      }
      for (const key of ["durationMinutes", "collectionMinutes", "recordedDurationMinutes", "collectionDurationMinutes"]) {
        if (!own(context, key) || absent(context[key]) || !["number", "string"].includes(typeof context[key])) continue;
        const text = String(context[key]).trim().replace(",", ".");
        const minutes = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(text) ? Number(text) : null;
        // Explicit invalid captured evidence must remain invalid, never become
        // a new assumed complete day simply because its value is nonpositive.
        return minutes !== null && Number.isFinite(minutes) ? String(minutes / 60) : primitive(context[key]);
      }
    }
    // A numeric duration already resolved by the prior device is safe. An
    // assumed default inserted for another formula is not captured evidence.
    if (!absent(values.Cl24DurationHours) && (!own(values, "Cl24DurationSource") || ["hours", "captured", "legacy-dates", "invalid"].includes(values.Cl24DurationSource))) return primitive(values.Cl24DurationHours);
    return null;
  }
  function durationFields(session, values, fieldId, sourceId, applicable) {
    const confirmationId = fieldId === "Cl24DurationHours" ? "durationNeedsConfirmation" : fieldId.split("_")[0] + "_durationNeedsConfirmation";
    const raw = values[fieldId], hasValue = own(values, fieldId);
    const unresolved = values[sourceId] === "historical-missing" || (values[confirmationId] === true || values[confirmationId] === "true");
    // A historical gap is resolved only by a valid positive duration. Typing
    // zero, a negative value, or text must not turn its next blank into 24 h.
    if (unresolved && enteredHours(raw) === null) return { [fieldId]: primitive(raw), [sourceId]: "historical-missing", [confirmationId]: true };
    if (hasValue && !absent(raw)) {
      const text = primitive(raw) || "invalid";
      return { [fieldId]: text, [sourceId]: enteredHours(raw) !== null && ["assumed-24h", "hours", "captured", "legacy-dates"].includes(values[sourceId]) && !(values[sourceId] === "assumed-24h" && enteredHours(raw) !== 24) ? values[sourceId] : "hours", [confirmationId]: false };
    }
    if (!hasValue && applicable) {
      const hours = capturedDuration(session, values);
      if (hours !== null) return { [fieldId]: hours, [sourceId]: "captured", [confirmationId]: false };
      if (!absent(values.collectionStartAt) || !absent(values.collectionEndAt)) return { [fieldId]: "", [sourceId]: "historical-missing", [confirmationId]: true };
    }
    return { [fieldId]: "24", [sourceId]: "assumed-24h", [confirmationId]: false };
  }
  function applicableDuration(session, values, fieldId, sourceId, active) {
    const confirmationId = fieldId === "Cl24DurationHours" ? "durationNeedsConfirmation" : fieldId.split("_")[0] + "_durationNeedsConfirmation";
    // A minimal/older DOM may never have rendered unrelated calculators. Do
    // not add their defaults to a round trip; the real UI materializes them.
    return active || window.ClcrCollectionDuration && document.getElementById(fieldId) || !absent(values[fieldId]) || values[sourceId] === "historical-missing" || (values[confirmationId] === true || values[confirmationId] === "true");
  }
  function normalizeMg(session) {
    const values = original(session), formula = selected(session, values), isMg = formula === "Mg_mgkg";
    window.ClcrMgDzmUi?.ensureControls?.(document);
    const hasMg = Object.keys(DEFAULTS).some(id => own(values, id));
    const fields = Object.fromEntries(Object.entries(DEFAULTS).map(([id, fallback]) => [id, own(values, id) ? primitive(values[id]) : fallback]));
    if (isMg && !hasMg) {
      if (own(values, "U_Mg")) fields.MG_concentration = primitive(values.U_Mg);
      if (own(values, "V24")) fields.MG_volume = primitive(values.V24);
    }
    Object.assign(fields, durationFields(session, values, "MG_collectionHours", "MG_collectionSource", isMg));
    setControls(fields);
    const applicable = Object.fromEntries(Object.entries(fields).filter(([id]) => isMg || own(values, id) || document.getElementById(id) || id === "MG_durationNeedsConfirmation" && document.getElementById("MG_collectionHours")));
    const next = { ...(object(session.inputs) ? session.inputs : {}), ...applicable };
    if (isMg) session.selectedFormula = formula;
    // Explicit preserved blanks and known contradictions belong to this
    // incoming patient; old values must never leak from the previous card.
    for (const id of [...CONTEXT_IDS, "collectionStartAt", "collectionEndAt"]) if (own(values, id)) next[id] = values[id];
    session.inputs = next;
  }
  function normalizeDurations(session) {
    const values = original(session), formula = selected(session, values), fields = {};
    for (const [fieldId, sourceId, formulaId] of [["Cl24DurationHours", "Cl24DurationSource", null], ["CA_collectionHours", "CA_collectionSource", "Ca_mgkg"], ["UA_collectionHours", "UA_collectionSource", "UA_mgkg"]]) {
      const active = formulaId ? formula === formulaId : TIMED.has(formula);
      if (applicableDuration(session, values, fieldId, sourceId, active)) Object.assign(fields, durationFields(session, values, fieldId, sourceId, active));
    }
    setControls(fields);
    session.inputs = { ...session.inputs, ...fields };
  }
  function clearMg() {
    window.ClcrMgDzmUi?.ensureControls?.(document);
    setControls({ ...DEFAULTS, MG_durationNeedsConfirmation: false });
  }
  function clearDurations() {
    const fields = { Cl24DurationHours: "24", Cl24DurationSource: "assumed-24h", durationNeedsConfirmation: false };
    for (const prefix of ["CA", "UA", "MG"]) Object.assign(fields, { [prefix + "_collectionHours"]: "24", [prefix + "_collectionSource"]: "assumed-24h", [prefix + "_durationNeedsConfirmation"]: false });
    setControls(fields);
    window.ClcrCollectionDuration?.ensureDefaults?.(document);
  }
  function restoreClearedMg(event) {
    clearMg();
    clearDurations();
    if (event?.clcrClearedFormula !== "Mg_mgkg") return;
    const saved = event.clcrPreservedMgDzmContext;
    if (!object(saved)) return;
    const fields = Object.fromEntries(CONTEXT_IDS.filter(id => own(saved, id) &&
      (typeof saved[id] === "string" || typeof saved[id] === "boolean" || typeof saved[id] === "number" && Number.isFinite(saved[id])))
      .map(id => [id, saved[id]]));
    Object.assign(fields, DEFAULTS, { MG_durationNeedsConfirmation: false });
    setControls(fields);
    const vault = object(window.__vildaClcrVersionValueVault) ? window.__vildaClcrVersionValueVault : (window.__vildaClcrVersionValueVault = {});
    Object.assign(vault, fields);
    setTimeout(() => { try { window.ClcrUiWorkflow?.refresh?.(); window.clcrUpdate?.(); } catch {} }, 0);
  }
  window.ClcrMgDzmSession = Object.freeze({ DEFAULTS, CONTEXT_IDS });
  window.ClcrMgDzmUi?.ensureControls?.(document);
  const priorPrepareUa = prepareUaSession;
  const replaceBinding = (name, implementation) => {
    if (!Reflect.set(globalThis, name, implementation)) throw new Error("Nie można zainstalować adaptera sesji: " + name);
  };
  replaceBinding("prepareUaSession", function prepareMgDzmSession(session) {
    const prepared = priorPrepareUa(session);
    if (!object(prepared)) return prepared;
    const values = incoming(prepared);
    if (selected(prepared, values) !== "Mg_mgkg") return prepared;
    return { ...prepared, selectedFormula: "Mg_mgkg", inputs: object(prepared.inputs) ? prepared.inputs : {}, preservedInputs: object(prepared.preservedInputs) ? { ...prepared.preservedInputs } : prepared.preservedInputs };
  });
  // The old cl24 adapter reparsed local dates. Replace the binding with a
  // numeric-only reader while retaining its independent protocol migration.
  replaceBinding("normalizeCl24SessionInputs", function normalizeNumericCollectionSession(session) {
    const values = incoming(session);
    originals.set(session, values);
    const active = TIMED.has(selected(session, values));
    const fields = applicableDuration(session, values, "Cl24DurationHours", "Cl24DurationSource", active)
      ? durationFields(session, values, "Cl24DurationHours", "Cl24DurationSource", active)
      : { Cl24DurationHours: own(values, "Cl24DurationHours") ? values.Cl24DurationHours : "", Cl24DurationSource: own(values, "Cl24DurationSource") ? values.Cl24DurationSource : "" };
    fields.Cl24CollectionProblem = values.Cl24CollectionProblem === true;
    for (const id of PROTOCOL_IDS) {
      const key = "ui_" + id + "_answer";
      if (own(values, key)) fields[key] = values[key];
      else if (values[id] === true) fields[key] = "yes";
    }
    session.inputs = { ...session.inputs, ...fields };
  });
  const priorNormalizeUa = normalizeUaSessionInputs;
  replaceBinding("normalizeUaSessionInputs", function normalizeMgAfterUa(session) { priorNormalizeUa(session); normalizeMg(session); });
  const priorNormalizeCa = normalizeCaDzmSessionInputs;
  replaceBinding("normalizeCaDzmSessionInputs", function normalizeDurationAfterCa(session) { priorNormalizeCa(session); normalizeDurations(session); });
  const priorClearCa = clearCaDzmInputContext;
  replaceBinding("clearCaDzmInputContext", function clearMgAfterCa() { priorClearCa(); clearMg(); clearDurations(); });
  const priorRestoreCa = restoreClearedCaDzmContext;
  replaceBinding("restoreClearedCaDzmContext", function restoreMgAfterCa(event) { priorRestoreCa(event); restoreClearedMg(event); });
})();
/* KLIRENS-PO4-DZM-SESSION: source tools/patch-klirens-po4-dzm-session.mjs */
(function installPo4DzmSessionAdapter() {
  "use strict";
  const DEFAULTS = Object.freeze({ PO4_inputMode: "concentration", PO4_concentration: "", PO4_concentrationUnit: "mgP/dL",
    PO4_volume: "", PO4_volumeUnit: "mL", PO4_reportedValue: "", PO4_reportedUnit: "mgP/24h", PO4_outputUnit: "mgP/24h",
    PO4_collectionHours: "24", PO4_collectionSource: "assumed-24h", PO4_unitConversions: "" });
  const PROTOCOL_IDS = Object.freeze(["collectionStartVoidDiscarded", "collectionFinalVoidIncluded", "collectionNoMissedVoids",
    "collectionNoSpillage", "collectionNoExtraVoids", "collectionStorageFollowed"]);
  const CONTEXT_IDS = Object.freeze(["age", "ageMonths", "ageDays", "sex", "weight", "height", "newbornContext", "Cl24CollectionProblem",
    ...PROTOCOL_IDS.flatMap(id => [id, "ui_" + id + "_answer"])]);
  const originals = new WeakMap();
  const object = value => value && typeof value === "object" && !Array.isArray(value);
  const own = (value, key) => Object.prototype.hasOwnProperty.call(value || {}, key);
  const absent = value => value == null || typeof value === "string" && !value.trim();
  const primitive = value => value == null ? "" : ["string", "number", "boolean"].includes(typeof value) ? String(value) : "";
  const conversionMetadata = value => {
    if (typeof value === "string") return value;
    if (!object(value)) return "";
    try { return JSON.stringify(value); } catch { return ""; }
  };
  const incoming = session => ({ ...(object(session.preservedInputs) ? session.preservedInputs : {}), ...(object(session.inputs) ? session.inputs : {}) });
  const selected = (session, values) => session.selectedFormula || values.formulaPicker || "";
  const enteredHours = value => {
    if (typeof window.ClcrCollectionDuration?.parseHours === "function") return window.ClcrCollectionDuration.parseHours(value);
    if (!["number", "string"].includes(typeof value) || !/^[+]?(?:\d+(?:[.,]\d*)?|[.,]\d+)(?:e[+-]?\d+)?$/i.test(String(value).trim())) return null;
    const number = Number(String(value).trim().replace(",", "."));
    return Number.isFinite(number) && number > 0 && Number.isFinite(number * 60) ? number : null;
  };
  function setControls(fields) {
    for (const [id, value] of Object.entries(fields)) {
      const control = document.getElementById(id);
      if (control) { if (control.type === "checkbox") control.checked = value === true; else control.value = primitive(value); }
    }
  }
  function capturedDuration(session, values) {
    const contexts = [values, session.context, session.sourceContext, session.collection, session.collectionAnalysis].filter(object)
      .flatMap(context => [context, context.collection, context.collectionAnalysis, context.inputs, context.referenceContext].filter(object));
    for (const context of contexts) {
      for (const key of ["collectionHours", "durationHours", "recordedDurationHours"]) {
        if (own(context, key) && !absent(context[key]) && ["number", "string"].includes(typeof context[key])) return primitive(context[key]);
      }
      for (const key of ["durationMinutes", "collectionMinutes", "recordedDurationMinutes", "collectionDurationMinutes"]) {
        if (!own(context, key) || absent(context[key]) || !["number", "string"].includes(typeof context[key])) continue;
        const text = String(context[key]).trim().replace(",", ".");
        const minutes = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(text) ? Number(text) : null;
        // An explicit invalid duration remains evidence of an invalid sample.
        return minutes !== null && Number.isFinite(minutes) ? String(minutes / 60) : primitive(context[key]);
      }
    }
    if (!absent(values.Cl24DurationHours) && (!own(values, "Cl24DurationSource") || ["hours", "captured", "legacy-dates", "invalid"].includes(values.Cl24DurationSource))) return primitive(values.Cl24DurationHours);
    return null;
  }
  function durationFields(session, values, active) {
    const raw = values.PO4_collectionHours, hasValue = own(values, "PO4_collectionHours");
    const unresolved = values.PO4_collectionSource === "historical-missing" || values.PO4_durationNeedsConfirmation === true || values.PO4_durationNeedsConfirmation === "true";
    if (unresolved && enteredHours(raw) === null) return { PO4_collectionHours: primitive(raw), PO4_collectionSource: "historical-missing", PO4_durationNeedsConfirmation: true };
    if (hasValue && !absent(raw)) {
      const valid = enteredHours(raw);
      const source = valid !== null && ["assumed-24h", "hours", "captured", "legacy-dates"].includes(values.PO4_collectionSource) && !(values.PO4_collectionSource === "assumed-24h" && valid !== 24) ? values.PO4_collectionSource : "hours";
      return { PO4_collectionHours: primitive(raw) || "invalid", PO4_collectionSource: source, PO4_durationNeedsConfirmation: false };
    }
    if (!hasValue && active) {
      const hours = capturedDuration(session, values);
      if (hours !== null) return { PO4_collectionHours: hours, PO4_collectionSource: "captured", PO4_durationNeedsConfirmation: false };
      if (!absent(values.collectionStartAt) || !absent(values.collectionEndAt)) return { PO4_collectionHours: "", PO4_collectionSource: "historical-missing", PO4_durationNeedsConfirmation: true };
    }
    return { PO4_collectionHours: "24", PO4_collectionSource: "assumed-24h", PO4_durationNeedsConfirmation: false };
  }
  function normalizePo4(session) {
    const values = originals.get(session) || incoming(session), formula = selected(session, values), active = formula === "PO4_mgkg";
    window.ClcrPo4DzmUi?.ensureControls?.(document);
    const fields = Object.fromEntries(Object.entries(DEFAULTS).map(([id, fallback]) => [id, own(values, id) ? id === "PO4_unitConversions" ? conversionMetadata(values[id]) : primitive(values[id]) : fallback]));
    // Old U_PO4 is phosphorus mass in mgP/dL, and V24 is mL. Keep the
    // original decimal text; a stored duration never rescales these inputs.
    if (active && values.PO4_inputMode !== "reported") {
      if (!own(values, "PO4_concentration") && !own(values, "PO4_concentrationUnit") && own(values, "U_PO4")) fields.PO4_concentration = primitive(values.U_PO4);
      if (!own(values, "PO4_volume") && !own(values, "PO4_volumeUnit") && own(values, "V24")) fields.PO4_volume = primitive(values.V24);
    }
    Object.assign(fields, durationFields(session, values, active));
    setControls(fields);
    const applicable = Object.fromEntries(Object.entries(fields).filter(([id]) => active || own(values, id) || document.getElementById(id) || id === "PO4_durationNeedsConfirmation" && document.getElementById("PO4_collectionHours")));
    const next = { ...(object(session.inputs) ? session.inputs : {}), ...applicable };
    if (active) session.selectedFormula = formula;
    // Explicit blanks and known collection contradictions are this patient's
    // facts. Earlier adapters already reset missing protocol facts to unknown.
    for (const id of [...CONTEXT_IDS, "collectionStartAt", "collectionEndAt"]) if (own(values, id)) next[id] = values[id];
    session.inputs = next;
  }
  function clearPo4() {
    window.ClcrPo4DzmUi?.ensureControls?.(document);
    setControls({ ...DEFAULTS, PO4_durationNeedsConfirmation: false });
  }
  function restoreClearedPo4(event) {
    clearPo4();
    if (event?.clcrClearedFormula !== "PO4_mgkg") return;
    const saved = event.clcrPreservedPo4DzmContext;
    if (!object(saved)) return;
    const fields = Object.fromEntries(CONTEXT_IDS.filter(id => own(saved, id) &&
      (typeof saved[id] === "string" || typeof saved[id] === "boolean" || typeof saved[id] === "number" && Number.isFinite(saved[id])))
      .map(id => [id, saved[id]]));
    Object.assign(fields, DEFAULTS, { PO4_durationNeedsConfirmation: false });
    setControls(fields);
    const vault = object(window.__vildaClcrVersionValueVault) ? window.__vildaClcrVersionValueVault : (window.__vildaClcrVersionValueVault = {});
    Object.assign(vault, fields);
    setTimeout(() => { try { window.ClcrUiWorkflow?.refresh?.(); window.clcrUpdate?.(); } catch {} }, 0);
  }
  window.ClcrPo4DzmSession = Object.freeze({ DEFAULTS, CONTEXT_IDS });
  window.ClcrPo4DzmUi?.ensureControls?.(document);
  const replaceBinding = (name, implementation) => {
    if (!Reflect.set(globalThis, name, implementation)) throw new Error("Nie można zainstalować adaptera sesji: " + name);
  };
  const priorPrepareUa = prepareUaSession;
  replaceBinding("prepareUaSession", function preparePo4DzmSession(session) {
    const prepared = priorPrepareUa(session);
    if (!object(prepared)) return prepared;
    if (selected(prepared, incoming(prepared)) !== "PO4_mgkg") return prepared;
    return { ...prepared, selectedFormula: "PO4_mgkg", inputs: object(prepared.inputs) ? prepared.inputs : {}, preservedInputs: object(prepared.preservedInputs) ? { ...prepared.preservedInputs } : prepared.preservedInputs };
  });
  const priorNormalizeCl24 = normalizeCl24SessionInputs;
  replaceBinding("normalizeCl24SessionInputs", function capturePo4BeforeNormalization(session) { originals.set(session, incoming(session)); priorNormalizeCl24(session); });
  const priorNormalizeCa = normalizeCaDzmSessionInputs;
  replaceBinding("normalizeCaDzmSessionInputs", function normalizePo4AfterCa(session) { priorNormalizeCa(session); normalizePo4(session); });
  const priorClearCa = clearCaDzmInputContext;
  replaceBinding("clearCaDzmInputContext", function clearPo4AfterCa() { priorClearCa(); clearPo4(); });
  const priorRestoreCa = restoreClearedCaDzmContext;
  replaceBinding("restoreClearedCaDzmContext", function restorePo4AfterCa(event) { priorRestoreCa(event); restoreClearedPo4(event); });
})();
/* KLIRENS-SODIUM-DZM-SESSION: source tools/patch-klirens-sodium-dzm-session.mjs */
(function installSodiumDzmSessionAdapter() {
  "use strict";
  const DEFAULTS = Object.freeze({ Na_inputMode: "concentration", Na_concentration: "", Na_volume: "", Na_volumeUnit: "mL",
    Na_reportedValue: "", Na_reportedUnit: "mmol/24h", Na_collectionHours: "24", Na_collectionSource: "assumed-24h",
    Na_outputUnit: "mmol/24h", Na_unitConversions: "", Na_durationNeedsConfirmation: false });
  const PROTOCOL_IDS = Object.freeze(["collectionStartVoidDiscarded", "collectionFinalVoidIncluded", "collectionNoMissedVoids",
    "collectionNoSpillage", "collectionNoExtraVoids", "collectionStorageFollowed"]);
  const CONTEXT_IDS = Object.freeze(["age", "ageMonths", "ageDays", "sex", "weight", "height", "newbornContext", "Cl24CollectionProblem",
    ...PROTOCOL_IDS.flatMap(id => [id, "ui_" + id + "_answer"])]);
  const originals = new WeakMap();
  const object = value => value && typeof value === "object" && !Array.isArray(value);
  const own = (value, key) => Object.prototype.hasOwnProperty.call(value || {}, key);
  const absent = value => value == null || typeof value === "string" && !value.trim();
  const confirmed = value => value === true || value === "true";
  const primitive = value => value == null ? "" : ["string", "number", "boolean"].includes(typeof value) ? String(value) : "";
  const incoming = session => ({ ...(object(session.preservedInputs) ? session.preservedInputs : {}), ...(object(session.inputs) ? session.inputs : {}) });
  const selected = (session, values) => session.selectedFormula || values.formulaPicker || "";
  const enteredHours = value => {
    if (typeof window.ClcrCollectionDuration?.parseHours === "function") return window.ClcrCollectionDuration.parseHours(value);
    if (!["number", "string"].includes(typeof value) || !/^[+]?(?:\d+(?:[.,]\d*)?|[.,]\d+)(?:e[+-]?\d+)?$/i.test(String(value).trim())) return null;
    const number = Number(String(value).trim().replace(",", "."));
    return Number.isFinite(number) && number > 0 && Number.isFinite(number * 60) ? number : null;
  };
  const metadata = value => {
    if (typeof value === "string") return value;
    if (!object(value)) return "";
    try { return JSON.stringify(value); } catch { return ""; }
  };
  function setControls(fields) {
    for (const [id, value] of Object.entries(fields)) {
      const control = document.getElementById(id);
      if (control) { if (control.type === "checkbox") control.checked = confirmed(value); else control.value = primitive(value); }
    }
  }
  // Only a captured instant with an explicit UTC offset is portable. Local
  // datetime controls are retained as text and never reparsed on this device.
  function capturedInstant(value) {
    if (typeof value !== "string") return null;
    const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?(Z|([+-])(\d{2}):(\d{2}))$/.exec(value.trim());
    if (!match) return null;
    const [, yearText, monthText, dayText, hourText, minuteText, secondText = "0", fraction = "", zone, sign, zoneHours = "0", zoneMinutes = "0"] = match;
    const [year, month, day, hour, minute, second] = [yearText, monthText, dayText, hourText, minuteText, secondText].map(Number);
    if (year < 100 || month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59 || second > 59 || Number(zoneHours) > 23 || Number(zoneMinutes) > 59) return null;
    const utc = Date.UTC(year, month - 1, day, hour, minute, second, Number(fraction.padEnd(3, "0"))), date = new Date(utc);
    if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
    const offset = zone === "Z" ? 0 : (Number(zoneHours) * 60 + Number(zoneMinutes)) * (sign === "+" ? 1 : -1);
    return utc - offset * 60000;
  }
  const sourceContexts = (session, values) => [values, session.context, session.sourceContext, session.collection, session.collectionAnalysis].filter(object)
    .flatMap(context => [context, context.collection, context.collectionAnalysis, context.inputs, context.referenceContext].filter(object));
  function capturedDuration(session, values) {
    const contexts = sourceContexts(session, values);
    for (const context of contexts) {
      for (const key of ["collectionHours", "durationHours", "recordedDurationHours"]) {
        if (own(context, key) && !absent(context[key])) return { hours: primitive(context[key]) || "invalid", source: context.durationSource === "invalid" ? "invalid" : context.durationSource === "legacy-dates" ? "legacy-dates" : "captured" };
      }
      for (const key of ["durationMinutes", "collectionMinutes", "recordedDurationMinutes", "collectionDurationMinutes"]) {
        if (!own(context, key) || absent(context[key])) continue;
        const text = primitive(context[key]).trim().replace(",", ".");
        const minutes = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(text) ? Number(text) : null;
        return { hours: minutes !== null && Number.isFinite(minutes) ? String(minutes / 60) : text || "invalid", source: context.durationSource === "invalid" ? "invalid" : "captured" };
      }
    }
    if (!absent(values.Cl24DurationHours) && (!own(values, "Cl24DurationSource") || ["hours", "captured", "legacy-dates", "invalid"].includes(values.Cl24DurationSource))) {
      return { hours: primitive(values.Cl24DurationHours) || "invalid", source: values.Cl24DurationSource === "invalid" ? "invalid" : "captured" };
    }
    for (const context of contexts) {
      if (context.durationSource === "invalid") return { hours: "", source: "invalid" };
      const start = capturedInstant(context.collectionStartAt), end = capturedInstant(context.collectionEndAt);
      if (start !== null && end !== null) return { hours: String((end - start) / 3600000), source: "legacy-dates" };
    }
    return null;
  }
  function restoreCapturedFacts(session, values, next) {
    for (const context of sourceContexts(session, values)) {
      const facts = object(context.knownFacts) ? context.knownFacts : {};
      if (facts.Cl24CollectionProblem === true || context.collectionProblem === true) next.Cl24CollectionProblem = true;
      for (const id of PROTOCOL_IDS) {
        const answerId = "ui_" + id + "_answer";
        if (["yes", "no"].includes(values[answerId])) continue;
        if (facts[id] === false || facts[answerId] === "no") { next[id] = false; next[answerId] = "no"; }
      }
      for (const id of ["collectionStartAt", "collectionEndAt"]) if (absent(values[id]) && typeof context[id] === "string" && !absent(context[id])) next[id] = context[id];
    }
  }
  function durationFields(session, values, active, legacyAmount) {
    const raw = values.Na_collectionHours, hasValue = own(values, "Na_collectionHours");
    const unresolved = values.Na_collectionSource === "historical-missing" || confirmed(values.Na_durationNeedsConfirmation);
    if (values.Na_collectionSource === "invalid") return { Na_collectionHours: primitive(raw), Na_collectionSource: "invalid", Na_durationNeedsConfirmation: false };
    if (unresolved && enteredHours(raw) === null) return { Na_collectionHours: primitive(raw), Na_collectionSource: "historical-missing", Na_durationNeedsConfirmation: true };
    if (hasValue && !absent(raw)) {
      const valid = enteredHours(raw);
      const source = valid !== null && ["assumed-24h", "hours", "captured", "legacy-dates"].includes(values.Na_collectionSource) && !(values.Na_collectionSource === "assumed-24h" && valid !== 24) ? values.Na_collectionSource : "hours";
      return { Na_collectionHours: primitive(raw) || "invalid", Na_collectionSource: source, Na_durationNeedsConfirmation: false };
    }
    if (!hasValue && active) {
      const captured = capturedDuration(session, values);
      if (captured) return { Na_collectionHours: captured.hours, Na_collectionSource: captured.source, Na_durationNeedsConfirmation: false };
      // A restored measured amount is historical evidence. Unknown duration
      // limits a ready daily result and blocks a concentration calculation;
      // neither can gain a full-day reference from a new-control default.
      if (legacyAmount || !absent(values.Na_concentration) || !absent(values.Na_reportedValue) || !absent(values.collectionStartAt) || !absent(values.collectionEndAt) || confirmed(values.durationNeedsConfirmation)) {
        return { Na_collectionHours: "", Na_collectionSource: "historical-missing", Na_durationNeedsConfirmation: true };
      }
    }
    return { Na_collectionHours: "24", Na_collectionSource: "assumed-24h", Na_durationNeedsConfirmation: false };
  }
  function normalizeSodium(session) {
    const values = originals.get(session) || incoming(session), formula = selected(session, values), active = formula === "Na_mmol_d";
    window.ClcrSodiumDzmUi?.ensureControls?.(document);
    const fields = Object.fromEntries(Object.entries(DEFAULTS).map(([id, fallback]) => [id, own(values, id) ? id === "Na_unitConversions" ? metadata(values[id]) : id === "Na_durationNeedsConfirmation" ? confirmed(values[id]) : primitive(values[id]) : fallback]));
    const legacyAmount = active && !Object.keys(values).some(id => id.startsWith("Na_")) && own(values, "U_Na") && !absent(values.U_Na);
    if (legacyAmount) {
      fields.Na_concentration = primitive(values.U_Na);
      if (own(values, "V24")) fields.Na_volume = primitive(values.V24);
    }
    Object.assign(fields, durationFields(session, values, active, legacyAmount));
    setControls(fields);
    const applicable = Object.fromEntries(Object.entries(fields).filter(([id]) => active || own(values, id) || document.getElementById(id) || id === "Na_durationNeedsConfirmation" && document.getElementById("Na_collectionHours")));
    const next = { ...(object(session.inputs) ? session.inputs : {}), ...applicable };
    if (active) session.selectedFormula = formula;
    for (const id of [...CONTEXT_IDS, "collectionStartAt", "collectionEndAt"]) if (own(values, id)) next[id] = values[id];
    if (active) restoreCapturedFacts(session, values, next);
    // Keep the source fields for transparent export/undo, without assigning
    // another specimen's U_Na to the dedicated form during formula selection.
    if (legacyAmount) for (const id of ["U_Na", "V24", "Cl24DurationHours", "Cl24DurationSource", "durationNeedsConfirmation"]) if (own(values, id)) next[id] = values[id];
    session.inputs = next;
  }
  function clearSodium() {
    window.ClcrSodiumDzmUi?.ensureControls?.(document);
    setControls(DEFAULTS);
  }
  function restoreClearedSodium(event) {
    clearSodium();
    if (event?.clcrClearedFormula !== "Na_mmol_d") return;
    const saved = event.clcrPreservedSodiumDzmContext;
    if (!object(saved)) return;
    const fields = Object.fromEntries(CONTEXT_IDS.filter(id => own(saved, id) &&
      (typeof saved[id] === "string" || typeof saved[id] === "boolean" || typeof saved[id] === "number" && Number.isFinite(saved[id])))
      .map(id => [id, saved[id]]));
    Object.assign(fields, DEFAULTS);
    setControls(fields);
    const vault = object(window.__vildaClcrVersionValueVault) ? window.__vildaClcrVersionValueVault : (window.__vildaClcrVersionValueVault = {});
    Object.assign(vault, fields);
    setTimeout(() => { try { window.ClcrUiWorkflow?.refresh?.(); window.clcrUpdate?.(); } catch {} }, 0);
  }
  window.ClcrSodiumDzmSession = Object.freeze({ DEFAULTS, CONTEXT_IDS });
  window.ClcrSodiumDzmUi?.ensureControls?.(document);
  const replaceBinding = (name, implementation) => {
    if (!Reflect.set(globalThis, name, implementation)) throw new Error("Nie można zainstalować adaptera sesji: " + name);
  };
  const priorPrepareUa = prepareUaSession;
  replaceBinding("prepareUaSession", function prepareSodiumDzmSession(session) {
    const prepared = priorPrepareUa(session);
    if (!object(prepared)) return prepared;
    if (selected(prepared, incoming(prepared)) !== "Na_mmol_d") return prepared;
    const copy = { ...prepared, selectedFormula: "Na_mmol_d", inputs: object(prepared.inputs) ? { ...prepared.inputs } : {}, preservedInputs: object(prepared.preservedInputs) ? { ...prepared.preservedInputs } : prepared.preservedInputs };
    // Earlier adapters also copy the common collection context. Seed only this
    // new copy before their normalization, so unknown checkbox defaults cannot
    // overwrite captured negative facts or discard portable source date text.
    restoreCapturedFacts(copy, incoming(copy), copy.inputs);
    return copy;
  });
  const priorNormalizeCl24 = normalizeCl24SessionInputs;
  replaceBinding("normalizeCl24SessionInputs", function captureSodiumBeforeNormalization(session) { originals.set(session, incoming(session)); priorNormalizeCl24(session); });
  const priorNormalizeCa = normalizeCaDzmSessionInputs;
  replaceBinding("normalizeCaDzmSessionInputs", function normalizeSodiumAfterCa(session) { priorNormalizeCa(session); normalizeSodium(session); });
  const priorClearCa = clearCaDzmInputContext;
  replaceBinding("clearCaDzmInputContext", function clearSodiumAfterCa() { priorClearCa(); clearSodium(); });
  const priorRestoreCa = restoreClearedCaDzmContext;
  replaceBinding("restoreClearedCaDzmContext", function restoreSodiumAfterCa(event) { priorRestoreCa(event); restoreClearedSodium(event); });
})();
/* KLIRENS-PROTEIN-DZM-SESSION: source tools/patch-klirens-protein-dzm-session.mjs */
(function installProteinDzmSessionAdapter() {
  "use strict";
  const DEFAULTS = Object.freeze({ Prot_inputMode: "concentration", Prot_concentration: "", Prot_concentrationUnit: "mg/L",
    Prot_volume: "", Prot_volumeUnit: "mL", Prot_reportedValue: "", Prot_reportedUnit: "mg/24h", Prot_outputUnit: "mg/24h",
    Prot_collectionHours: "24", Prot_collectionSource: "assumed-24h", Prot_unitConversions: "" });
  const PROTOCOL_IDS = Object.freeze(["collectionStartVoidDiscarded", "collectionFinalVoidIncluded", "collectionNoMissedVoids",
    "collectionNoSpillage", "collectionNoExtraVoids", "collectionStorageFollowed"]);
  const CONTEXT_IDS = Object.freeze(["age", "ageMonths", "ageDays", "sex", "weight", "height", "newbornContext", "Cl24CollectionProblem",
    ...PROTOCOL_IDS.flatMap(id => [id, "ui_" + id + "_answer"])]);
  const originals = new WeakMap();
  const object = value => value && typeof value === "object" && !Array.isArray(value);
  const own = (value, key) => Object.prototype.hasOwnProperty.call(value || {}, key);
  const absent = value => value == null || typeof value === "string" && !value.trim();
  const primitive = value => value == null ? "" : ["string", "number", "boolean"].includes(typeof value) ? String(value) : "";
  const conversionMetadata = value => {
    if (typeof value === "string") return value;
    if (!object(value)) return "";
    try { return JSON.stringify(value); } catch { return ""; }
  };
  const incoming = session => ({ ...(object(session.preservedInputs) ? session.preservedInputs : {}), ...(object(session.inputs) ? session.inputs : {}) });
  const selected = (session, values) => session.selectedFormula || values.formulaPicker || "";
  const enteredHours = value => {
    if (typeof window.ClcrCollectionDuration?.parseHours === "function") return window.ClcrCollectionDuration.parseHours(value);
    if (!["number", "string"].includes(typeof value) || !/^[+]?(?:\d+(?:[.,]\d*)?|[.,]\d+)(?:e[+-]?\d+)?$/i.test(String(value).trim())) return null;
    const number = Number(String(value).trim().replace(",", "."));
    return Number.isFinite(number) && number > 0 && Number.isFinite(number * 60) ? number : null;
  };
  function setControls(fields) {
    for (const [id, value] of Object.entries(fields)) {
      const control = document.getElementById(id);
      if (control) { if (control.type === "checkbox") control.checked = value === true; else control.value = primitive(value); }
    }
  }
  function capturedDuration(session, values) {
    const contexts = [values, session.context, session.sourceContext, session.collection, session.collectionAnalysis].filter(object)
      .flatMap(context => [context, context.collection, context.collectionAnalysis, context.inputs, context.referenceContext].filter(object));
    for (const context of contexts) {
      for (const key of ["collectionHours", "durationHours", "recordedDurationHours"]) {
        if (own(context, key) && !absent(context[key]) && ["number", "string"].includes(typeof context[key])) return primitive(context[key]);
      }
      for (const key of ["durationMinutes", "collectionMinutes", "recordedDurationMinutes", "collectionDurationMinutes"]) {
        if (!own(context, key) || absent(context[key]) || !["number", "string"].includes(typeof context[key])) continue;
        const text = String(context[key]).trim().replace(",", ".");
        const minutes = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(text) ? Number(text) : null;
        // An explicit invalid duration remains evidence of an invalid sample.
        return minutes !== null && Number.isFinite(minutes) ? String(minutes / 60) : primitive(context[key]);
      }
    }
    if (!absent(values.Cl24DurationHours) && (!own(values, "Cl24DurationSource") || ["hours", "captured", "legacy-dates", "invalid"].includes(values.Cl24DurationSource))) return primitive(values.Cl24DurationHours);
    return null;
  }
  function durationFields(session, values, active, legacyAmount) {
    const raw = values.Prot_collectionHours, hasValue = own(values, "Prot_collectionHours");
    const unresolved = values.Prot_collectionSource === "historical-missing" || values.Prot_durationNeedsConfirmation === true || values.Prot_durationNeedsConfirmation === "true";
    if (unresolved && enteredHours(raw) === null) return { Prot_collectionHours: primitive(raw), Prot_collectionSource: "historical-missing", Prot_durationNeedsConfirmation: true };
    if (hasValue && !absent(raw)) {
      const valid = enteredHours(raw);
      const source = valid !== null && ["assumed-24h", "hours", "captured", "legacy-dates"].includes(values.Prot_collectionSource) && !(values.Prot_collectionSource === "assumed-24h" && valid !== 24) ? values.Prot_collectionSource : "hours";
      return { Prot_collectionHours: primitive(raw) || "invalid", Prot_collectionSource: source, Prot_durationNeedsConfirmation: false };
    }
    if (!hasValue && active) {
      const hours = capturedDuration(session, values);
      if (hours !== null) return { Prot_collectionHours: hours, Prot_collectionSource: "captured", Prot_durationNeedsConfirmation: false };
      if (legacyAmount || !absent(values.collectionStartAt) || !absent(values.collectionEndAt)) return { Prot_collectionHours: "", Prot_collectionSource: "historical-missing", Prot_durationNeedsConfirmation: true };
    }
    return { Prot_collectionHours: "24", Prot_collectionSource: "assumed-24h", Prot_durationNeedsConfirmation: false };
  }
  function normalizeProtein(session) {
    const values = originals.get(session) || incoming(session), formula = selected(session, values), active = formula === "Prot_mgkg";
    window.ClcrProteinDzmUi?.ensureControls?.(document);
    const fields = Object.fromEntries(Object.entries(DEFAULTS).map(([id, fallback]) => [id, own(values, id) ? id === "Prot_unitConversions" ? conversionMetadata(values[id]) : primitive(values[id]) : fallback]));
    const legacyAmount = active && !Object.keys(values).some(id => id.startsWith("Prot_")) && own(values, "U_Prot") && !absent(values.U_Prot);
    Object.assign(fields, durationFields(session, values, active, legacyAmount));
    if (legacyAmount) {
      // U_Prot is the total mg IN THE COLLECTION, never a concentration.
      // Migrate only with portable numeric duration and the shipped arithmetic;
      // a ready daily result must not be rescaled a second time by the engine.
      fields.Prot_inputMode = "reported";
      fields.Prot_reportedValue = "";
      const hours = enteredHours(fields.Prot_collectionHours), text = primitive(values.U_Prot).trim().replace(",", ".");
      const amount = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(text) ? Number(text) : null;
      const amountValid = amount !== null && Number.isFinite(amount) && !(amount === 0 && /[1-9]/.test(text.split(/e/i)[0]));
      const dailyAmount = window.ClcrSavedLegacyCalculator?.math?.dailyAmount;
      if (hours !== null && amountValid && typeof dailyAmount === "function") {
        const daily = dailyAmount(amount, hours * 60);
        // A finite floating-point underflow is not an exact measured zero.
        if (Number.isFinite(daily) && !(daily === 0 && amount !== 0)) fields.Prot_reportedValue = String(daily);
      } else if (hours !== null && !amountValid) fields.Prot_reportedValue = primitive(values.U_Prot);
    }
    setControls(fields);
    const applicable = Object.fromEntries(Object.entries(fields).filter(([id]) => active || own(values, id) || document.getElementById(id) || id === "Prot_durationNeedsConfirmation" && document.getElementById("Prot_collectionHours")));
    const next = { ...(object(session.inputs) ? session.inputs : {}), ...applicable };
    if (active) session.selectedFormula = formula;
    // Explicit blanks and known collection contradictions are this patient's
    // facts. Earlier adapters already reset missing protocol facts to unknown.
    for (const id of [...CONTEXT_IDS, "collectionStartAt", "collectionEndAt"]) if (own(values, id)) next[id] = values[id];
    if (legacyAmount) for (const id of ["U_Prot", "Cl24DurationHours", "Cl24DurationSource", "durationNeedsConfirmation"]) if (own(values, id)) next[id] = values[id];
    session.inputs = next;
  }
  function clearProtein() {
    window.ClcrProteinDzmUi?.ensureControls?.(document);
    setControls({ ...DEFAULTS, Prot_durationNeedsConfirmation: false });
  }
  function restoreClearedProtein(event) {
    clearProtein();
    if (event?.clcrClearedFormula !== "Prot_mgkg") return;
    const saved = event.clcrPreservedProteinDzmContext;
    if (!object(saved)) return;
    const fields = Object.fromEntries(CONTEXT_IDS.filter(id => own(saved, id) &&
      (typeof saved[id] === "string" || typeof saved[id] === "boolean" || typeof saved[id] === "number" && Number.isFinite(saved[id])))
      .map(id => [id, saved[id]]));
    Object.assign(fields, DEFAULTS, { Prot_durationNeedsConfirmation: false });
    setControls(fields);
    const vault = object(window.__vildaClcrVersionValueVault) ? window.__vildaClcrVersionValueVault : (window.__vildaClcrVersionValueVault = {});
    Object.assign(vault, fields);
    setTimeout(() => { try { window.ClcrUiWorkflow?.refresh?.(); window.clcrUpdate?.(); } catch {} }, 0);
  }
  window.ClcrProteinDzmSession = Object.freeze({ DEFAULTS, CONTEXT_IDS });
  window.ClcrProteinDzmUi?.ensureControls?.(document);
  const replaceBinding = (name, implementation) => {
    if (!Reflect.set(globalThis, name, implementation)) throw new Error("Nie można zainstalować adaptera sesji: " + name);
  };
  const priorPrepareUa = prepareUaSession;
  replaceBinding("prepareUaSession", function prepareProteinDzmSession(session) {
    const prepared = priorPrepareUa(session);
    if (!object(prepared)) return prepared;
    if (selected(prepared, incoming(prepared)) !== "Prot_mgkg") return prepared;
    return { ...prepared, selectedFormula: "Prot_mgkg", inputs: object(prepared.inputs) ? prepared.inputs : {}, preservedInputs: object(prepared.preservedInputs) ? { ...prepared.preservedInputs } : prepared.preservedInputs };
  });
  const priorNormalizeCl24 = normalizeCl24SessionInputs;
  replaceBinding("normalizeCl24SessionInputs", function captureProteinBeforeNormalization(session) { originals.set(session, incoming(session)); priorNormalizeCl24(session); });
  const priorNormalizeCa = normalizeCaDzmSessionInputs;
  replaceBinding("normalizeCaDzmSessionInputs", function normalizeProteinAfterCa(session) { priorNormalizeCa(session); normalizeProtein(session); });
  const priorClearCa = clearCaDzmInputContext;
  replaceBinding("clearCaDzmInputContext", function clearProteinAfterCa() { priorClearCa(); clearProtein(); });
  const priorRestoreCa = restoreClearedCaDzmContext;
  replaceBinding("restoreClearedCaDzmContext", function restoreProteinAfterCa(event) { priorRestoreCa(event); restoreClearedProtein(event); });
})();
/* KLIRENS-POTASSIUM-DZM-SESSION: source tools/patch-klirens-potassium-dzm-session.mjs */
(function installPotassiumDzmSessionAdapter() {
  "use strict";
  const DEFAULTS = Object.freeze({ K_inputMode: "concentration", K_concentration: "", K_volume: "", K_volumeUnit: "mL",
    K_reportedValue: "", K_reportedUnit: "mmol/24h", K_collectionHours: "24", K_collectionSource: "assumed-24h",
    K_outputUnit: "mmol/24h", K_unitConversions: "", K_durationNeedsConfirmation: false });
  const PROTOCOL_IDS = Object.freeze(["collectionStartVoidDiscarded", "collectionFinalVoidIncluded", "collectionNoMissedVoids",
    "collectionNoSpillage", "collectionNoExtraVoids", "collectionStorageFollowed"]);
  const CONTEXT_IDS = Object.freeze(["age", "ageMonths", "ageDays", "sex", "weight", "height", "newbornContext", "Cl24CollectionProblem",
    ...PROTOCOL_IDS.flatMap(id => [id, "ui_" + id + "_answer"])]);
  const originals = new WeakMap();
  const object = value => value && typeof value === "object" && !Array.isArray(value);
  const own = (value, key) => Object.prototype.hasOwnProperty.call(value || {}, key);
  const absent = value => value == null || typeof value === "string" && !value.trim();
  const confirmed = value => value === true || value === "true";
  const primitive = value => value == null ? "" : ["string", "number", "boolean"].includes(typeof value) ? String(value) : "";
  const incoming = session => ({ ...(object(session.preservedInputs) ? session.preservedInputs : {}), ...(object(session.inputs) ? session.inputs : {}) });
  const selected = (session, values) => session.selectedFormula || values.formulaPicker || "";
  const enteredHours = value => {
    if (typeof window.ClcrCollectionDuration?.parseHours === "function") return window.ClcrCollectionDuration.parseHours(value);
    if (!["number", "string"].includes(typeof value) || !/^[+]?(?:\d+(?:[.,]\d*)?|[.,]\d+)(?:e[+-]?\d+)?$/i.test(String(value).trim())) return null;
    const number = Number(String(value).trim().replace(",", "."));
    return Number.isFinite(number) && number > 0 && Number.isFinite(number * 60) ? number : null;
  };
  const metadata = value => {
    if (typeof value === "string") return value;
    if (!object(value)) return "";
    try { return JSON.stringify(value); } catch { return ""; }
  };
  function setControls(fields) {
    for (const [id, value] of Object.entries(fields)) {
      const control = document.getElementById(id);
      if (control) { if (control.type === "checkbox") control.checked = confirmed(value); else control.value = primitive(value); }
    }
  }
  // Only a captured instant with an explicit UTC offset is portable. Local
  // datetime controls are retained as text and never reparsed on this device.
  function capturedInstant(value) {
    if (typeof value !== "string") return null;
    const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?(Z|([+-])(\d{2}):(\d{2}))$/.exec(value.trim());
    if (!match) return null;
    const [, yearText, monthText, dayText, hourText, minuteText, secondText = "0", fraction = "", zone, sign, zoneHours = "0", zoneMinutes = "0"] = match;
    const [year, month, day, hour, minute, second] = [yearText, monthText, dayText, hourText, minuteText, secondText].map(Number);
    if (year < 100 || month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59 || second > 59 || Number(zoneHours) > 23 || Number(zoneMinutes) > 59) return null;
    const utc = Date.UTC(year, month - 1, day, hour, minute, second, Number(fraction.padEnd(3, "0"))), date = new Date(utc);
    if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
    const offset = zone === "Z" ? 0 : (Number(zoneHours) * 60 + Number(zoneMinutes)) * (sign === "+" ? 1 : -1);
    return utc - offset * 60000;
  }
  const sourceContexts = (session, values) => [values, session.context, session.sourceContext, session.collection, session.collectionAnalysis].filter(object)
    .flatMap(context => [context, context.collection, context.collectionAnalysis, context.inputs, context.referenceContext].filter(object));
  function capturedDuration(session, values) {
    const contexts = sourceContexts(session, values);
    for (const context of contexts) {
      for (const key of ["collectionHours", "durationHours", "recordedDurationHours"]) {
        if (own(context, key) && !absent(context[key])) return { hours: primitive(context[key]) || "invalid", source: context.durationSource === "invalid" ? "invalid" : context.durationSource === "legacy-dates" ? "legacy-dates" : "captured" };
      }
      for (const key of ["durationMinutes", "collectionMinutes", "recordedDurationMinutes", "collectionDurationMinutes"]) {
        if (!own(context, key) || absent(context[key])) continue;
        const text = primitive(context[key]).trim().replace(",", ".");
        const minutes = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(text) ? Number(text) : null;
        return { hours: minutes !== null && Number.isFinite(minutes) ? String(minutes / 60) : text || "invalid", source: context.durationSource === "invalid" ? "invalid" : "captured" };
      }
    }
    if (!absent(values.Cl24DurationHours) && (!own(values, "Cl24DurationSource") || ["hours", "captured", "legacy-dates", "invalid"].includes(values.Cl24DurationSource))) {
      return { hours: primitive(values.Cl24DurationHours) || "invalid", source: values.Cl24DurationSource === "invalid" ? "invalid" : "captured" };
    }
    for (const context of contexts) {
      if (context.durationSource === "invalid") return { hours: "", source: "invalid" };
      const start = capturedInstant(context.collectionStartAt), end = capturedInstant(context.collectionEndAt);
      if (start !== null && end !== null) return { hours: String((end - start) / 3600000), source: "legacy-dates" };
    }
    return null;
  }
  function restoreCapturedFacts(session, values, next) {
    for (const context of sourceContexts(session, values)) {
      const facts = object(context.knownFacts) ? context.knownFacts : {};
      if (facts.Cl24CollectionProblem === true || context.collectionProblem === true) next.Cl24CollectionProblem = true;
      for (const id of PROTOCOL_IDS) {
        const answerId = "ui_" + id + "_answer";
        if (values[answerId] === "no") continue;
        if (facts[id] === false || facts[answerId] === "no") { next[id] = false; next[answerId] = "no"; }
      }
      for (const id of ["collectionStartAt", "collectionEndAt"]) if (absent(values[id]) && typeof context[id] === "string" && !absent(context[id])) next[id] = context[id];
    }
  }
  function durationFields(session, values, active, legacyAmount) {
    const raw = values.K_collectionHours, hasValue = own(values, "K_collectionHours");
    const unresolved = values.K_collectionSource === "historical-missing" || confirmed(values.K_durationNeedsConfirmation);
    if (values.K_collectionSource === "invalid") return { K_collectionHours: primitive(raw), K_collectionSource: "invalid", K_durationNeedsConfirmation: false };
    if (unresolved && enteredHours(raw) === null) return { K_collectionHours: primitive(raw), K_collectionSource: "historical-missing", K_durationNeedsConfirmation: true };
    if (hasValue && !absent(raw)) {
      const valid = enteredHours(raw);
      const source = valid !== null && ["assumed-24h", "hours", "captured", "legacy-dates"].includes(values.K_collectionSource) && !(values.K_collectionSource === "assumed-24h" && valid !== 24) ? values.K_collectionSource : "hours";
      return { K_collectionHours: primitive(raw) || "invalid", K_collectionSource: source, K_durationNeedsConfirmation: false };
    }
    // Only this explicitly new clock can be blank during editing. Shared
    // hours from another specimen must not overwrite that new-control default.
    if (hasValue && absent(raw) && values.K_collectionSource === "assumed-24h") return { K_collectionHours: "24", K_collectionSource: "assumed-24h", K_durationNeedsConfirmation: false };
    if (!hasValue || absent(raw)) {
      const captured = !hasValue && active ? capturedDuration(session, values) : null;
      if (captured) return { K_collectionHours: captured.hours, K_collectionSource: captured.source, K_durationNeedsConfirmation: false };
      // A restored measured amount is historical evidence. Unknown duration
      // limits a ready daily result and blocks a concentration calculation;
      // neither can gain a full-day reference from a new-control default.
      if (legacyAmount || !absent(values.K_concentration) || !absent(values.K_reportedValue) || active && (!absent(values.collectionStartAt) || !absent(values.collectionEndAt) || confirmed(values.durationNeedsConfirmation)) || hasValue && values.K_collectionSource !== "assumed-24h") {
        return { K_collectionHours: "", K_collectionSource: "historical-missing", K_durationNeedsConfirmation: true };
      }
    }
    return { K_collectionHours: "24", K_collectionSource: "assumed-24h", K_durationNeedsConfirmation: false };
  }
  function normalizePotassium(session) {
    const values = originals.get(session) || incoming(session), formula = selected(session, values), active = formula === "K_mmol_d";
    window.ClcrPotassiumDzmUi?.ensureControls?.(document);
    const fields = Object.fromEntries(Object.entries(DEFAULTS).map(([id, fallback]) => [id, own(values, id) ? id === "K_unitConversions" ? metadata(values[id]) : id === "K_durationNeedsConfirmation" ? confirmed(values[id]) : primitive(values[id]) : fallback]));
    const legacyAmount = active && !Object.keys(values).some(id => id.startsWith("K_")) && own(values, "U_K") && !absent(values.U_K);
    if (legacyAmount) {
      fields.K_concentration = primitive(values.U_K);
      if (own(values, "V24")) fields.K_volume = primitive(values.V24);
    }
    Object.assign(fields, durationFields(session, values, active, legacyAmount));
    setControls(fields);
    const applicable = Object.fromEntries(Object.entries(fields).filter(([id]) => active || own(values, id) || document.getElementById(id) || id === "K_durationNeedsConfirmation" && document.getElementById("K_collectionHours")));
    const next = { ...(object(session.inputs) ? session.inputs : {}), ...applicable };
    if (active) session.selectedFormula = formula;
    for (const id of [...CONTEXT_IDS, "collectionStartAt", "collectionEndAt"]) if (own(values, id)) next[id] = values[id];
    if (active) restoreCapturedFacts(session, values, next);
    // Keep the source fields for transparent export/undo, without assigning
    // another specimen's U_K to the dedicated form during formula selection.
    if (legacyAmount) for (const id of ["U_K", "V24", "Cl24DurationHours", "Cl24DurationSource", "durationNeedsConfirmation"]) if (own(values, id)) next[id] = values[id];
    session.inputs = next;
  }
  function clearPotassium() {
    window.ClcrPotassiumDzmUi?.ensureControls?.(document);
    setControls(DEFAULTS);
  }
  function restoreClearedPotassium(event) {
    clearPotassium();
    if (event?.clcrClearedFormula !== "K_mmol_d") return;
    const saved = event.clcrPreservedPotassiumDzmContext;
    if (!object(saved)) return;
    const fields = Object.fromEntries(CONTEXT_IDS.filter(id => own(saved, id) &&
      (typeof saved[id] === "string" || typeof saved[id] === "boolean" || typeof saved[id] === "number" && Number.isFinite(saved[id])))
      .map(id => [id, saved[id]]));
    Object.assign(fields, DEFAULTS);
    setControls(fields);
    const vault = object(window.__vildaClcrVersionValueVault) ? window.__vildaClcrVersionValueVault : (window.__vildaClcrVersionValueVault = {});
    Object.assign(vault, fields);
    setTimeout(() => { try { window.ClcrUiWorkflow?.refresh?.(); window.clcrUpdate?.(); } catch {} }, 0);
  }
  window.ClcrPotassiumDzmSession = Object.freeze({ DEFAULTS, CONTEXT_IDS });
  window.ClcrPotassiumDzmUi?.ensureControls?.(document);
  const replaceBinding = (name, implementation) => {
    if (!Reflect.set(globalThis, name, implementation)) throw new Error("Nie można zainstalować adaptera sesji: " + name);
  };
  const priorPrepareUa = prepareUaSession;
  replaceBinding("prepareUaSession", function preparePotassiumDzmSession(session) {
    const prepared = priorPrepareUa(session);
    if (!object(prepared)) return prepared;
    if (selected(prepared, incoming(prepared)) !== "K_mmol_d") return prepared;
    const copy = { ...prepared, selectedFormula: "K_mmol_d", inputs: object(prepared.inputs) ? { ...prepared.inputs } : {}, preservedInputs: object(prepared.preservedInputs) ? { ...prepared.preservedInputs } : prepared.preservedInputs };
    // Earlier adapters also copy the common collection context. Seed only this
    // new copy before their normalization, so unknown checkbox defaults cannot
    // overwrite captured negative facts or discard portable source date text.
    restoreCapturedFacts(copy, incoming(copy), copy.inputs);
    return copy;
  });
  const priorNormalizeCl24 = normalizeCl24SessionInputs;
  replaceBinding("normalizeCl24SessionInputs", function capturePotassiumBeforeNormalization(session) { originals.set(session, incoming(session)); priorNormalizeCl24(session); });
  const priorNormalizeCa = normalizeCaDzmSessionInputs;
  replaceBinding("normalizeCaDzmSessionInputs", function normalizePotassiumAfterCa(session) { priorNormalizeCa(session); normalizePotassium(session); });
  const priorClearCa = clearCaDzmInputContext;
  replaceBinding("clearCaDzmInputContext", function clearPotassiumAfterCa() { priorClearCa(); clearPotassium(); });
  const priorRestoreCa = restoreClearedCaDzmContext;
  replaceBinding("restoreClearedCaDzmContext", function restorePotassiumAfterCa(event) { priorRestoreCa(event); restoreClearedPotassium(event); });
})();
// Ca/Cr DZM owns its operands and specimen facts. Only an imported legacy
// Ca_Cr session may seed them from U_Ca/Ucr; changing the menu never does.
(function installCacrDzmSessionAdapter() {
  "use strict";
  const DEFAULTS = Object.freeze({ CACR_DZM_inputMode: "concentration", CACR_DZM_calcium: "", CACR_DZM_calciumUnit: "mmol/L",
    CACR_DZM_creatinine: "", CACR_DZM_creatinineUnit: "mg/dL", CACR_DZM_reportedValue: "", CACR_DZM_reportedUnit: "mg/mg",
    CACR_DZM_sameSpecimen: "assumed", CACR_DZM_collectionProblem: "", CACR_DZM_collectionHours: "", CACR_DZM_durationKnown: "", CACR_DZM_currentPreterm: "" });
  const SAMPLE_IDS = Object.freeze(["CACR_DZM_sameSpecimen", "CACR_DZM_collectionProblem", "CACR_DZM_collectionHours", "CACR_DZM_durationKnown", "CACR_DZM_currentPreterm"]);
  const CONTEXT_IDS = Object.freeze(["age", "ageMonths", "ageDays", "sex", "weight", "height", "newbornContext", ...SAMPLE_IDS]);
  const originals = new WeakMap();
  let restoredAliases = {};
  const object = value => value && typeof value === "object" && !Array.isArray(value);
  const own = (value, key) => Object.prototype.hasOwnProperty.call(value || {}, key);
  const absent = value => value == null || typeof value === "string" && !value.trim();
  const primitive = value => value == null ? "" : ["string", "number", "boolean"].includes(typeof value) ? String(value) : "";
  const incoming = session => ({ ...(object(session.preservedInputs) ? session.preservedInputs : {}), ...(object(session.inputs) ? session.inputs : {}) });
  const selected = (session, values) => session.selectedFormula || values.formulaPicker || "";
  function aliasValues(raw) {
    let value = raw;
    if (typeof value === "string") { try { value = JSON.parse(value); } catch { return null; } }
    if (!object(value) || !Object.keys(value).length || Object.keys(value).some(key => !["U_Ca", "Ucr"].includes(key))) return null;
    const result = {};
    for (const [key, item] of Object.entries(value)) {
      if (!["string", "number"].includes(typeof item) || typeof item === "number" && !Number.isFinite(item)) return null;
      const text = primitive(item);
      if (!text.trim() || text.length > 512) return null;
      result[key] = text;
    }
    return result;
  }
  function metadataText(value) {
    if (typeof value === "string") return value;
    try { return JSON.stringify(value); } catch { return "[invalid metadata]"; }
  }
  function legacyAliasValues(doc = document) {
    if (doc.getElementById("formulaPicker")?.value !== "Ca_Cr") return {};
    const vault = window.__vildaClcrVersionValueVault;
    const captured = object(vault) && own(vault, "CACR_DZM_legacyAliases") ? aliasValues(vault.CACR_DZM_legacyAliases) : restoredAliases;
    return Object.freeze({ ...(captured || {}) });
  }
  function setControls(fields) {
    for (const [id, value] of Object.entries(fields)) {
      const control = document.getElementById(id);
      if (control) {
        if (control.type === "checkbox") control.checked = value === true || value === "true";
        else control.value = primitive(value);
      }
    }
  }
  function sourceContexts(session, active) {
    const belongsToDzm = context => object(context) &&
      (!["sourceFormula", "sourceFormulaId", "formulaId"].some(key => own(context, key) && context[key] !== "Ca_Cr")) &&
      (!own(context, "sampleType") || context.sampleType === "timed");
    const snapshots = [session.cacrSnapshot, session.context?.cacrSnapshot, session.sourceContext?.cacrSnapshot]
      .filter(snapshot => object(snapshot) && snapshot.version === 2 && snapshot.sourceFormula === "Ca_Cr" && snapshot.context?.sampleType === "timed")
      .map(snapshot => snapshot.context);
    const typed = [...snapshots, session.cacrDzmSnapshot?.input, session.context?.cacrDzm,
      session.sourceContext?.cacrDzm, session.context?.cacrDzmSnapshot?.input].filter(belongsToDzm);
    return active ? [...typed, session.context, session.sourceContext].filter(belongsToDzm) : typed;
  }
  function ownSampleFacts(session, values, active) {
    const fields = {};
    const aliases = { CACR_DZM_sameSpecimen: ["sameSpecimen", "sameUrineSample"], CACR_DZM_collectionProblem: ["collectionProblem"],
      CACR_DZM_collectionHours: ["collectionHours", "durationHours", "hours"], CACR_DZM_durationKnown: ["durationKnown"], CACR_DZM_currentPreterm: ["currentPreterm"] };
    for (const id of SAMPLE_IDS) {
      // An explicitly supplied blank is evidence of unknown, not permission to
      // recover an answer from an older preserved context.
      if (own(values, id)) { fields[id] = primitive(values[id]); continue; }
      for (const context of sourceContexts(session, active)) {
        const facts = object(context.knownFacts) ? context.knownFacts : {};
        const source = [context, facts, object(context.clock) ? context.clock : {}, object(context.population) ? context.population : {}]
          .find(item => own(item, id) || aliases[id].some(key => own(item, key)));
        if (!source) continue;
        const key = own(source, id) ? id : aliases[id].find(key => own(source, key));
        fields[id] = primitive(source[key]);
        break;
      }
    }
    return fields;
  }
  function normalizeCacrDzm(session) {
    const values = originals.get(session) || incoming(session), active = selected(session, values) === "Ca_Cr";
    window.ClcrCacrDzmUi?.ensureControls?.(document);
    const fields = Object.fromEntries(Object.entries(DEFAULTS).map(([id, fallback]) => [id, own(values, id) ? primitive(values[id]) : fallback]));
    const hasDedicated = Object.keys(values).some(id => id.startsWith("CACR_DZM_"));
    const legacy = active && !hasDedicated && (!absent(values.U_Ca) || !absent(values.Ucr));
    if (legacy) {
      if (own(values, "U_Ca")) fields.CACR_DZM_calcium = primitive(values.U_Ca);
      if (own(values, "Ucr")) fields.CACR_DZM_creatinine = primitive(values.Ucr);
    }
    Object.assign(fields, ownSampleFacts(session, values, active));
    const unitAliases = { "g/g": "mg/mg", "mol/mol": "mmol/mmol" };
    const originalUnit = fields.CACR_DZM_reportedUnit;
    fields.CACR_DZM_reportedUnit = unitAliases[originalUnit] || originalUnit;
    setControls(fields);
    const applicable = Object.fromEntries(Object.entries(fields).filter(([id]) => active || own(values, id) || document.getElementById(id)));
    const next = { ...(object(session.inputs) ? session.inputs : {}), ...applicable };
    for (const id of CONTEXT_IDS) if (!SAMPLE_IDS.includes(id) && own(values, id)) next[id] = values[id];
    if (active) session.selectedFormula = "Ca_Cr";
    if (own(values, "CACR_DZM_reportedUnitOriginal")) next.CACR_DZM_reportedUnitOriginal = values.CACR_DZM_reportedUnitOriginal;
    else if (unitAliases[originalUnit]) next.CACR_DZM_reportedUnitOriginal = originalUnit;
    const aliases = legacy ? Object.fromEntries(["U_Ca", "Ucr"].filter(id => own(values, id) && !absent(values[id])).map(id => [id, primitive(values[id])])) : null;
    const encodedAliases = aliases && Object.keys(aliases).length ? JSON.stringify(aliases)
      : own(values, "CACR_DZM_legacyAliases") ? metadataText(values.CACR_DZM_legacyAliases) : undefined;
    restoredAliases = aliasValues(encodedAliases) || {};
    if (encodedAliases !== undefined) next.CACR_DZM_legacyAliases = encodedAliases;
    else delete next.CACR_DZM_legacyAliases;
    // Shared aliases remain unchanged for historical export/undo. Neither the
    // spot sample facts nor a different calculator's clock is read here.
    if (legacy) for (const id of ["U_Ca", "Ucr"]) if (own(values, id)) next[id] = values[id];
    session.inputs = next;
  }
  function clearCacrDzm() {
    window.ClcrCacrDzmUi?.ensureControls?.(document);
    setControls(DEFAULTS);
    restoredAliases = {};
    const vault = window.__vildaClcrVersionValueVault;
    if (object(vault)) for (const id of Object.keys(vault)) if (id.startsWith("CACR_DZM_")) delete vault[id];
  }
  function restoreClearedCacrDzm(event) {
    clearCacrDzm();
    if (event?.clcrClearedFormula !== "Ca_Cr") return;
    const saved = event.clcrPreservedCacrDzmContext;
    if (!object(saved)) return;
    const fields = { ...DEFAULTS, ...Object.fromEntries(CONTEXT_IDS.filter(id => own(saved, id) &&
      (typeof saved[id] === "string" || typeof saved[id] === "boolean" || typeof saved[id] === "number" && Number.isFinite(saved[id])))
      .map(id => [id, saved[id]])) };
    setControls(fields);
    const vault = object(window.__vildaClcrVersionValueVault) ? window.__vildaClcrVersionValueVault : (window.__vildaClcrVersionValueVault = {});
    Object.assign(vault, fields);
    setTimeout(() => { try { window.ClcrUiWorkflow?.refresh?.(); window.clcrUpdate?.(); } catch {} }, 0);
  }
  window.ClcrCacrDzmSession = Object.freeze({ DEFAULTS, CONTEXT_IDS, legacyAliasValues });
  window.ClcrCacrDzmUi?.ensureControls?.(document);
  const replaceBinding = (name, implementation) => {
    if (!Reflect.set(globalThis, name, implementation)) throw new Error("Nie można zainstalować adaptera sesji: " + name);
  };
  const priorPrepareUa = prepareUaSession;
  replaceBinding("prepareUaSession", function prepareCacrDzmSession(session) {
    const prepared = priorPrepareUa(session);
    if (!object(prepared) || selected(prepared, incoming(prepared)) !== "Ca_Cr") return prepared;
    return { ...prepared, selectedFormula: "Ca_Cr", inputs: { ...(object(prepared.inputs) ? prepared.inputs : {}) },
      preservedInputs: object(prepared.preservedInputs) ? { ...prepared.preservedInputs } : prepared.preservedInputs };
  });
  const priorNormalizeCl24 = normalizeCl24SessionInputs;
  replaceBinding("normalizeCl24SessionInputs", function captureCacrDzmBeforeNormalization(session) { originals.set(session, incoming(session)); priorNormalizeCl24(session); });
  const priorNormalizeCa = normalizeCaDzmSessionInputs;
  replaceBinding("normalizeCaDzmSessionInputs", function normalizeCacrDzmAfterCa(session) { priorNormalizeCa(session); normalizeCacrDzm(session); });
  const priorClearCa = clearCaDzmInputContext;
  replaceBinding("clearCaDzmInputContext", function clearCacrDzmAfterCa() { priorClearCa(); clearCacrDzm(); });
  const priorRestoreCa = restoreClearedCaDzmContext;
  replaceBinding("restoreClearedCaDzmContext", function restoreCacrDzmAfterCa(event) { priorRestoreCa(event); restoreClearedCacrDzm(event); });
})();
// Mg/Ca DZM owns its operands and specimen facts. Only an imported legacy
// Mg_Ca session may seed them from U_Mg/U_Ca; changing the menu never does.
(function installMagnesiumCalciumSessionAdapter() {
  "use strict";
  const DEFAULTS = Object.freeze({ MGCA_inputMode: "concentration", MGCA_magnesium: "", MGCA_magnesiumUnit: "mg/L",
    MGCA_calcium: "", MGCA_calciumUnit: "mmol/L", MGCA_reportedValue: "", MGCA_reportedUnit: "mg/mg",
    MGCA_sameSpecimen: "assumed", MGCA_collectionProblem: "", MGCA_collectionHours: "", MGCA_durationKnown: "" });
  const SAMPLE_IDS = Object.freeze(["MGCA_sameSpecimen", "MGCA_collectionProblem", "MGCA_collectionHours", "MGCA_durationKnown"]);
  const CONTEXT_IDS = Object.freeze(["age", "ageMonths", "ageDays", "sex", "weight", "height", "newbornContext", ...SAMPLE_IDS]);
  const originals = new WeakMap();
  let restoredAliases = {};
  const object = value => value && typeof value === "object" && !Array.isArray(value);
  const own = (value, key) => Object.prototype.hasOwnProperty.call(value || {}, key);
  const absent = value => value == null || typeof value === "string" && !value.trim();
  const primitive = value => value == null ? "" : ["string", "number", "boolean"].includes(typeof value) ? String(value) : "";
  const incoming = session => ({ ...(object(session.preservedInputs) ? session.preservedInputs : {}), ...(object(session.inputs) ? session.inputs : {}) });
  const selected = (session, values) => session.selectedFormula || values.formulaPicker || "";
  function aliasValues(raw) {
    let value = raw;
    if (typeof value === "string") { try { value = JSON.parse(value); } catch { return null; } }
    if (!object(value) || !Object.keys(value).length || Object.keys(value).some(key => !["U_Mg", "U_Ca"].includes(key))) return null;
    const result = {};
    for (const [key, item] of Object.entries(value)) {
      if (!["string", "number"].includes(typeof item) || typeof item === "number" && !Number.isFinite(item)) return null;
      const text = primitive(item);
      if (!text.trim() || text.length > 512) return null;
      result[key] = text;
    }
    return result;
  }
  function metadataText(value) {
    if (typeof value === "string") return value;
    try { return JSON.stringify(value); } catch { return "[invalid metadata]"; }
  }
  function legacyAliasValues(doc = document) {
    if (doc.getElementById("formulaPicker")?.value !== "Mg_Ca") return {};
    const vault = window.__vildaClcrVersionValueVault;
    const captured = object(vault) && own(vault, "MGCA_legacyAliases") ? aliasValues(vault.MGCA_legacyAliases) : restoredAliases;
    return Object.freeze({ ...(captured || {}) });
  }
  function setControls(fields) {
    for (const [id, value] of Object.entries(fields)) {
      const control = document.getElementById(id);
      if (control) {
        if (control.type === "checkbox") control.checked = value === true || value === "true";
        else control.value = primitive(value);
      }
    }
  }
  function sourceContexts(session, active) {
    const belongsToDzm = context => object(context) &&
      (!["sourceFormula", "sourceFormulaId", "formulaId"].some(key => own(context, key) && context[key] !== "Mg_Ca")) &&
      (!own(context, "sampleType") || context.sampleType === "timed");
    const snapshots = [session.magnesiumCalciumSnapshot, session.context?.magnesiumCalciumSnapshot, session.sourceContext?.magnesiumCalciumSnapshot]
      .filter(snapshot => object(snapshot) && snapshot.schema === "clcr-magnesium-calcium" && snapshot.version === 1 && snapshot.sourceFormula === "Mg_Ca")
      .map(snapshot => snapshot.context);
    const typed = [...snapshots, session.context?.magnesiumCalcium,
      session.sourceContext?.magnesiumCalcium].filter(belongsToDzm);
    return active ? [...typed, session.context, session.sourceContext].filter(belongsToDzm) : typed;
  }
  function ownSampleFacts(session, values, active) {
    const fields = {};
    const aliases = { MGCA_sameSpecimen: ["concentrationSameSpecimen", "sameSpecimen", "sameUrineSample"], MGCA_collectionProblem: ["collectionProblem"],
      MGCA_collectionHours: ["collectionHours", "durationHours", "hours"], MGCA_durationKnown: ["durationKnown"] };
    for (const id of SAMPLE_IDS) {
      // An explicitly supplied blank is evidence of unknown, not permission to
      // recover an answer from an older preserved context.
      if (own(values, id)) { fields[id] = primitive(values[id]); continue; }
      for (const context of sourceContexts(session, active)) {
        const facts = object(context.knownFacts) ? context.knownFacts : {};
        const source = [context, facts, object(context.clock) ? context.clock : {}]
          .find(item => own(item, id) || aliases[id].some(key => own(item, key)));
        if (!source) continue;
        const key = own(source, id) ? id : aliases[id].find(key => own(source, key));
        fields[id] = primitive(source[key]);
        break;
      }
    }
    return fields;
  }
  function normalizeMagnesiumCalcium(session) {
    const values = originals.get(session) || incoming(session), active = selected(session, values) === "Mg_Ca";
    window.ClcrMagnesiumCalciumUi?.ensureControls?.(document);
    const fields = Object.fromEntries(Object.entries(DEFAULTS).map(([id, fallback]) => [id, own(values, id) ? primitive(values[id]) : fallback]));
    const hasDedicated = Object.keys(values).some(id => id.startsWith("MGCA_"));
    const legacy = active && !hasDedicated && (!absent(values.U_Mg) || !absent(values.U_Ca));
    if (legacy) {
      if (own(values, "U_Mg")) fields.MGCA_magnesium = primitive(values.U_Mg);
      if (own(values, "U_Ca")) fields.MGCA_calcium = primitive(values.U_Ca);
    }
    Object.assign(fields, ownSampleFacts(session, values, active));
    const unitAliases = { "g/g": "mg/mg", "mol/mol": "mmol/mmol" };
    const originalUnit = fields.MGCA_reportedUnit;
    fields.MGCA_reportedUnit = unitAliases[originalUnit] || originalUnit;
    setControls(fields);
    const applicable = Object.fromEntries(Object.entries(fields).filter(([id]) => active || own(values, id) || document.getElementById(id)));
    const next = { ...(object(session.inputs) ? session.inputs : {}), ...applicable };
    for (const id of CONTEXT_IDS) if (!SAMPLE_IDS.includes(id) && own(values, id)) next[id] = values[id];
    if (active) session.selectedFormula = "Mg_Ca";
    if (own(values, "MGCA_reportedUnitOriginal")) next.MGCA_reportedUnitOriginal = values.MGCA_reportedUnitOriginal;
    else if (unitAliases[originalUnit]) next.MGCA_reportedUnitOriginal = originalUnit;
    const aliases = legacy ? Object.fromEntries(["U_Mg", "U_Ca"].filter(id => own(values, id) && !absent(values[id])).map(id => [id, primitive(values[id])])) : null;
    const encodedAliases = aliases && Object.keys(aliases).length ? JSON.stringify(aliases)
      : own(values, "MGCA_legacyAliases") ? metadataText(values.MGCA_legacyAliases) : undefined;
    restoredAliases = aliasValues(encodedAliases) || {};
    if (encodedAliases !== undefined) next.MGCA_legacyAliases = encodedAliases;
    else delete next.MGCA_legacyAliases;
    // Shared aliases remain unchanged for historical export/undo. No other
    // calculator's specimen facts or collection clock is read here.
    if (legacy) for (const id of ["U_Mg", "U_Ca"]) if (own(values, id)) next[id] = values[id];
    session.inputs = next;
  }
  function clearMagnesiumCalcium() {
    window.ClcrMagnesiumCalciumUi?.ensureControls?.(document);
    setControls(DEFAULTS);
    restoredAliases = {};
    const vault = window.__vildaClcrVersionValueVault;
    if (object(vault)) for (const id of Object.keys(vault)) if (id.startsWith("MGCA_")) delete vault[id];
  }
  function restoreClearedMagnesiumCalcium(event) {
    clearMagnesiumCalcium();
    if (event?.clcrClearedFormula !== "Mg_Ca") return;
    const saved = event.clcrPreservedMagnesiumCalciumContext;
    if (!object(saved)) return;
    const fields = { ...DEFAULTS, ...Object.fromEntries(CONTEXT_IDS.filter(id => own(saved, id) &&
      (typeof saved[id] === "string" || typeof saved[id] === "boolean" || typeof saved[id] === "number" && Number.isFinite(saved[id])))
      .map(id => [id, saved[id]])) };
    setControls(fields);
    const vault = object(window.__vildaClcrVersionValueVault) ? window.__vildaClcrVersionValueVault : (window.__vildaClcrVersionValueVault = {});
    Object.assign(vault, fields);
    setTimeout(() => { try { window.ClcrUiWorkflow?.refresh?.(); window.clcrUpdate?.(); } catch {} }, 0);
  }
  window.ClcrMagnesiumCalciumSession = Object.freeze({ DEFAULTS, CONTEXT_IDS, legacyAliasValues });
  window.ClcrMagnesiumCalciumUi?.ensureControls?.(document);
  const replaceBinding = (name, implementation) => {
    if (!Reflect.set(globalThis, name, implementation)) throw new Error("Nie można zainstalować adaptera sesji: " + name);
  };
  const priorPrepareUa = prepareUaSession;
  replaceBinding("prepareUaSession", function prepareMagnesiumCalciumSession(session) {
    const prepared = priorPrepareUa(session);
    if (!object(prepared) || selected(prepared, incoming(prepared)) !== "Mg_Ca") return prepared;
    return { ...prepared, selectedFormula: "Mg_Ca", inputs: { ...(object(prepared.inputs) ? prepared.inputs : {}) },
      preservedInputs: object(prepared.preservedInputs) ? { ...prepared.preservedInputs } : prepared.preservedInputs };
  });
  const priorNormalizeCl24 = normalizeCl24SessionInputs;
  replaceBinding("normalizeCl24SessionInputs", function captureMagnesiumCalciumBeforeNormalization(session) { originals.set(session, incoming(session)); priorNormalizeCl24(session); });
  const priorNormalizeCa = normalizeCaDzmSessionInputs;
  replaceBinding("normalizeCaDzmSessionInputs", function normalizeMagnesiumCalciumAfterCa(session) { priorNormalizeCa(session); normalizeMagnesiumCalcium(session); });
  const priorClearCa = clearCaDzmInputContext;
  replaceBinding("clearCaDzmInputContext", function clearMagnesiumCalciumAfterCa() { priorClearCa(); clearMagnesiumCalcium(); });
  const priorRestoreCa = restoreClearedCaDzmContext;
  replaceBinding("restoreClearedCaDzmContext", function restoreMagnesiumCalciumAfterCa(event) { priorRestoreCa(event); restoreClearedMagnesiumCalcium(event); });
})();
// Pᵢ/Cr DZM owns its operands and specimen facts. Only an imported legacy
// PO4_Cr session may seed them from U_PO4/Ucr; changing the menu never does.
(function installPhosphorusCreatinineSessionAdapter() {
  "use strict";
  const DEFAULTS = Object.freeze({ PICR_inputMode: "concentration", PICR_phosphorus: "", PICR_phosphorusUnit: "mmol/L",
    PICR_creatinine: "", PICR_creatinineUnit: "mmol/L", PICR_reportedValue: "", PICR_reportedUnit: "mg/mg",
    PICR_sameSpecimen: "assumed", PICR_collectionProblem: "", PICR_collectionHours: "", PICR_durationKnown: "" });
  const SAMPLE_IDS = Object.freeze(["PICR_sameSpecimen", "PICR_collectionProblem", "PICR_collectionHours", "PICR_durationKnown"]);
  const CONTEXT_IDS = Object.freeze(["age", "ageMonths", "ageDays", "sex", "weight", "height", "newbornContext", ...SAMPLE_IDS]);
  const originals = new WeakMap();
  let restoredAliases = {};
  const object = value => value && typeof value === "object" && !Array.isArray(value);
  const own = (value, key) => Object.prototype.hasOwnProperty.call(value || {}, key);
  const absent = value => value == null || typeof value === "string" && !value.trim();
  const primitive = value => value == null ? "" : ["string", "number", "boolean"].includes(typeof value) ? String(value) : "";
  const incoming = session => ({ ...(object(session.preservedInputs) ? session.preservedInputs : {}), ...(object(session.inputs) ? session.inputs : {}) });
  const selected = (session, values) => session.selectedFormula || values.formulaPicker || "";
  function aliasValues(raw) {
    let value = raw;
    if (typeof value === "string") { try { value = JSON.parse(value); } catch { return null; } }
    if (!object(value) || !Object.keys(value).length || Object.keys(value).some(key => !["U_PO4", "Ucr"].includes(key))) return null;
    const result = {};
    for (const [key, item] of Object.entries(value)) {
      if (!["string", "number"].includes(typeof item) || typeof item === "number" && !Number.isFinite(item)) return null;
      const text = primitive(item);
      if (!text.trim() || text.length > 512) return null;
      result[key] = text;
    }
    return result;
  }
  function metadataText(value) {
    if (typeof value === "string") return value;
    try { return JSON.stringify(value); } catch { return "[invalid metadata]"; }
  }
  function legacyAliasValues(doc = document) {
    if (doc.getElementById("formulaPicker")?.value !== "PO4_Cr") return {};
    const vault = window.__vildaClcrVersionValueVault;
    const captured = object(vault) && own(vault, "PICR_legacyAliases") ? aliasValues(vault.PICR_legacyAliases) : restoredAliases;
    return Object.freeze({ ...(captured || {}) });
  }
  function setControls(fields) {
    for (const [id, value] of Object.entries(fields)) {
      const control = document.getElementById(id);
      if (control) {
        if (control.type === "checkbox") control.checked = value === true || value === "true";
        else control.value = primitive(value);
      }
    }
  }
  function sourceContexts(session, active) {
    const belongsToDzm = context => object(context) &&
      (!["sourceFormula", "sourceFormulaId", "formulaId"].some(key => own(context, key) && context[key] !== "PO4_Cr")) &&
      (!own(context, "sampleType") || context.sampleType === "timed");
    const snapshots = [session.phosphorusCreatinineSnapshot, session.context?.phosphorusCreatinineSnapshot, session.sourceContext?.phosphorusCreatinineSnapshot]
      .filter(snapshot => object(snapshot) && snapshot.schema === "clcr-phosphorus-creatinine" && snapshot.version === 1 && snapshot.sourceFormula === "PO4_Cr")
      .map(snapshot => snapshot.context);
    const typed = [...snapshots, session.context?.phosphorusCreatinine,
      session.sourceContext?.phosphorusCreatinine].filter(belongsToDzm);
    return active ? [...typed, session.context, session.sourceContext].filter(belongsToDzm) : typed;
  }
  function ownSampleFacts(session, values, active) {
    const fields = {};
    const aliases = { PICR_sameSpecimen: ["concentrationSameSpecimen", "sameSpecimen", "sameUrineSample"], PICR_collectionProblem: ["collectionProblem"],
      PICR_collectionHours: ["collectionHours", "durationHours", "hours"], PICR_durationKnown: ["durationKnown"] };
    for (const id of SAMPLE_IDS) {
      // An explicitly supplied blank is evidence of unknown, not permission to
      // recover an answer from an older preserved context.
      if (own(values, id)) { fields[id] = primitive(values[id]); continue; }
      for (const context of sourceContexts(session, active)) {
        const facts = object(context.knownFacts) ? context.knownFacts : {};
        const source = [context, facts, object(context.clock) ? context.clock : {}]
          .find(item => own(item, id) || aliases[id].some(key => own(item, key)));
        if (!source) continue;
        const key = own(source, id) ? id : aliases[id].find(key => own(source, key));
        fields[id] = primitive(source[key]);
        break;
      }
    }
    return fields;
  }
  function normalizePhosphorusCreatinine(session) {
    const values = originals.get(session) || incoming(session), active = selected(session, values) === "PO4_Cr";
    window.ClcrPhosphorusCreatinineUi?.ensureControls?.(document);
    const fields = Object.fromEntries(Object.entries(DEFAULTS).map(([id, fallback]) => [id, own(values, id) ? primitive(values[id]) : fallback]));
    const hasDedicated = Object.keys(values).some(id => id.startsWith("PICR_"));
    const legacy = active && !hasDedicated && (!absent(values.U_PO4) || !absent(values.Ucr));
    if (legacy) {
      // The old shared form reported phosphorus mass in mg P/dL and
      // creatinine in mg/dL. New molar defaults must not reinterpret them.
      fields.PICR_phosphorusUnit = "mg P/dL";
      fields.PICR_creatinineUnit = "mg/dL";
      if (own(values, "U_PO4")) fields.PICR_phosphorus = primitive(values.U_PO4);
      if (own(values, "Ucr")) fields.PICR_creatinine = primitive(values.Ucr);
    }
    Object.assign(fields, ownSampleFacts(session, values, active));
    const unitAliases = { "g/g": "mg/mg", "mol/mol": "mmol/mmol" };
    const originalUnit = fields.PICR_reportedUnit;
    fields.PICR_reportedUnit = unitAliases[originalUnit] || originalUnit;
    setControls(fields);
    const applicable = Object.fromEntries(Object.entries(fields).filter(([id]) => active || own(values, id) || document.getElementById(id)));
    const next = { ...(object(session.inputs) ? session.inputs : {}), ...applicable };
    for (const id of CONTEXT_IDS) if (!SAMPLE_IDS.includes(id) && own(values, id)) next[id] = values[id];
    if (active) session.selectedFormula = "PO4_Cr";
    if (own(values, "PICR_reportedUnitOriginal")) next.PICR_reportedUnitOriginal = values.PICR_reportedUnitOriginal;
    else if (unitAliases[originalUnit]) next.PICR_reportedUnitOriginal = originalUnit;
    const aliases = legacy ? Object.fromEntries(["U_PO4", "Ucr"].filter(id => own(values, id) && !absent(values[id])).map(id => [id, primitive(values[id])])) : null;
    const encodedAliases = aliases && Object.keys(aliases).length ? JSON.stringify(aliases)
      : own(values, "PICR_legacyAliases") ? metadataText(values.PICR_legacyAliases) : undefined;
    restoredAliases = aliasValues(encodedAliases) || {};
    if (encodedAliases !== undefined) next.PICR_legacyAliases = encodedAliases;
    else delete next.PICR_legacyAliases;
    // Shared aliases remain unchanged for historical export/undo. No other
    // calculator's specimen facts or collection clock is read here.
    if (legacy) for (const id of ["U_PO4", "Ucr"]) if (own(values, id)) next[id] = values[id];
    session.inputs = next;
  }
  function clearPhosphorusCreatinine() {
    window.ClcrPhosphorusCreatinineUi?.ensureControls?.(document);
    setControls(DEFAULTS);
    restoredAliases = {};
    const vault = window.__vildaClcrVersionValueVault;
    if (object(vault)) for (const id of Object.keys(vault)) if (id.startsWith("PICR_")) delete vault[id];
  }
  function restoreClearedPhosphorusCreatinine(event) {
    clearPhosphorusCreatinine();
    if (event?.clcrClearedFormula !== "PO4_Cr") return;
    const saved = event.clcrPreservedPhosphorusCreatinineContext;
    if (!object(saved)) return;
    const fields = { ...DEFAULTS, ...Object.fromEntries(CONTEXT_IDS.filter(id => own(saved, id) &&
      (typeof saved[id] === "string" || typeof saved[id] === "boolean" || typeof saved[id] === "number" && Number.isFinite(saved[id])))
      .map(id => [id, saved[id]])) };
    setControls(fields);
    const vault = object(window.__vildaClcrVersionValueVault) ? window.__vildaClcrVersionValueVault : (window.__vildaClcrVersionValueVault = {});
    Object.assign(vault, fields);
    setTimeout(() => { try { window.ClcrUiWorkflow?.refresh?.(); window.clcrUpdate?.(); } catch {} }, 0);
  }
  window.ClcrPhosphorusCreatinineSession = Object.freeze({ DEFAULTS, CONTEXT_IDS, legacyAliasValues });
  window.ClcrPhosphorusCreatinineUi?.ensureControls?.(document);
  const replaceBinding = (name, implementation) => {
    if (!Reflect.set(globalThis, name, implementation)) throw new Error("Nie można zainstalować adaptera sesji: " + name);
  };
  const priorPrepareUa = prepareUaSession;
  replaceBinding("prepareUaSession", function preparePhosphorusCreatinineSession(session) {
    const prepared = priorPrepareUa(session);
    if (!object(prepared) || selected(prepared, incoming(prepared)) !== "PO4_Cr") return prepared;
    return { ...prepared, selectedFormula: "PO4_Cr", inputs: { ...(object(prepared.inputs) ? prepared.inputs : {}) },
      preservedInputs: object(prepared.preservedInputs) ? { ...prepared.preservedInputs } : prepared.preservedInputs };
  });
  const priorNormalizeCl24 = normalizeCl24SessionInputs;
  replaceBinding("normalizeCl24SessionInputs", function capturePhosphorusCreatinineBeforeNormalization(session) { originals.set(session, incoming(session)); priorNormalizeCl24(session); });
  const priorNormalizeCa = normalizeCaDzmSessionInputs;
  replaceBinding("normalizeCaDzmSessionInputs", function normalizePhosphorusCreatinineAfterCa(session) { priorNormalizeCa(session); normalizePhosphorusCreatinine(session); });
  const priorClearCa = clearCaDzmInputContext;
  replaceBinding("clearCaDzmInputContext", function clearPhosphorusCreatinineAfterCa() { priorClearCa(); clearPhosphorusCreatinine(); });
  const priorRestoreCa = restoreClearedCaDzmContext;
  replaceBinding("restoreClearedCaDzmContext", function restorePhosphorusCreatinineAfterCa(event) { priorRestoreCa(event); restoreClearedPhosphorusCreatinine(event); });
})();
// K/(K+Na) reuses the original two urine operands. The menu location is not
// evidence of specimen type: only scoped, previously recorded facts are kept.
(function installPotassiumIndexSessionAdapter() {
  "use strict";
  const META = "KFR_context", originals = new WeakMap();
  const object = value => value && typeof value === "object" && !Array.isArray(value);
  const own = (value, key) => Object.prototype.hasOwnProperty.call(value || {}, key);
  const incoming = session => ({ ...(object(session.preservedInputs) ? session.preservedInputs : {}), ...(object(session.inputs) ? session.inputs : {}) });
  let restoredContext = {};
  function decode(value) {
    if (typeof value === "string") { try { value = JSON.parse(value); } catch { return {}; } }
    if (!object(value)) return {};
    const source = object(value.potassiumIndex) ? value.potassiumIndex : value;
    const result = {};
    for (const key of ["sampleType", "sameSpecimen", "sameUrineSample", "collectionHours", "collectionStartAt", "collectionEndAt", "collectionProblem", "durationKnown"]) {
      const entry = source[key];
      if (typeof entry === "string" || typeof entry === "boolean" || typeof entry === "number" && Number.isFinite(entry)) result[key] = entry;
    }
    if (object(source.knownFacts)) result.knownFacts = Object.fromEntries(Object.entries(source.knownFacts).filter(([, value]) =>
      typeof value === "string" || typeof value === "boolean" || value === null));
    return result;
  }
  function readContext() {
    const vault = window.__vildaClcrVersionValueVault;
    const context = object(vault) && own(vault, META) ? decode(vault[META]) : decode(restoredContext);
    return { potassiumIndex: context };
  }
  function normalize(session) {
    const values = originals.get(session) || incoming(session);
    const active = (session.selectedFormula || values.formulaPicker) === "K_frac";
    let context = own(values, META) ? decode(values[META]) : {};
    if (!own(values, META)) {
      const snapshot = [session.potassiumIndexSnapshot, session.context?.potassiumIndexSnapshot, session.sourceContext?.potassiumIndexSnapshot]
        .find(value => object(value) && value.schema === "clcr-potassium-index" && value.sourceFormula === "K_frac");
      const explicit = [session.context?.potassiumIndex, session.sourceContext?.potassiumIndex].find(object);
      const scoped = [session.context, session.sourceContext].find(value => object(value) &&
        [value.sourceFormula, value.sourceFormulaId, value.formulaId].includes("K_frac"));
      context = decode(snapshot?.context || explicit || scoped);
    }
    for (const [key, name] of [["KFR_sameSpecimen", "sameSpecimen"], ["KFR_sampleType", "sampleType"]]) {
      if (own(values, key)) context[name] = values[key];
    }
    restoredContext = context;
    const next = { ...(object(session.inputs) ? session.inputs : {}) };
    if (Object.keys(context).length || own(values, META)) next[META] = JSON.stringify(context);
    else delete next[META];
    if (active) {
      window.ClcrPotassiumIndexUi?.prepareControls?.(document);
      for (const id of ["U_K", "U_Na"]) if (own(values, id)) {
        next[id] = values[id];
        // The version switch runs before the shared restorer writes controls.
        // Seed the prepared text control now so an inactive layout cannot
        // restore type=number and silently erase a recorded decimal comma.
        const control = document.getElementById(id);
        if (control) control.value = values[id] == null ? "" : String(values[id]);
      }
      // Old sessions selected this calculation under "advanced". Preserve
      // their specimen facts while making that formula selectable in its new menu.
      session.currentVersion = "spot";
      session.selectedFormula = "K_frac";
      next.currentVersion = "spot";
      next.formulaPicker = "K_frac";
    }
    session.inputs = next;
  }
  function clear() {
    restoredContext = {};
    const vault = window.__vildaClcrVersionValueVault;
    if (object(vault)) for (const key of [META, "KFR_sameSpecimen", "KFR_sampleType"]) delete vault[key];
  }
  function restoreAfterClear(event) {
    clear();
    if (event?.clcrClearedFormula !== "K_frac" || !object(event.clcrPreservedPotassiumIndexContext)) return;
    restoredContext = decode(event.clcrPreservedPotassiumIndexContext);
    if (!Object.keys(restoredContext).length) return;
    const vault = object(window.__vildaClcrVersionValueVault) ? window.__vildaClcrVersionValueVault : (window.__vildaClcrVersionValueVault = {});
    vault[META] = JSON.stringify(restoredContext);
  }
  const replace = (name, implementation) => {
    if (!Reflect.set(globalThis, name, implementation)) throw new Error("Nie można zainstalować adaptera sesji: " + name);
  };
  const priorPrepare = prepareUaSession;
  replace("prepareUaSession", function preparePotassiumIndexSession(session) {
    const prepared = priorPrepare(session);
    if (!object(prepared) || (prepared.selectedFormula || incoming(prepared).formulaPicker) !== "K_frac") return prepared;
    return { ...prepared, selectedFormula: "K_frac", currentVersion: "spot", inputs: { ...(object(prepared.inputs) ? prepared.inputs : {}) },
      preservedInputs: object(prepared.preservedInputs) ? { ...prepared.preservedInputs } : prepared.preservedInputs };
  });
  const priorNormalize = normalizeCl24SessionInputs;
  replace("normalizeCl24SessionInputs", function capturePotassiumIndexBeforeNormalization(session) { originals.set(session, incoming(session)); priorNormalize(session); });
  const priorNormalizeCa = normalizeCaDzmSessionInputs;
  replace("normalizeCaDzmSessionInputs", function normalizePotassiumIndexAfterCa(session) { priorNormalizeCa(session); normalize(session); });
  const priorClearCa = clearCaDzmInputContext;
  replace("clearCaDzmInputContext", function clearPotassiumIndexAfterCa() { priorClearCa(); clear(); });
  const priorRestoreCa = restoreClearedCaDzmContext;
  replace("restoreClearedCaDzmContext", function restorePotassiumIndexAfterCa(event) { priorRestoreCa(event); restoreAfterClear(event); });
  window.ClcrPotassiumIndexSession = Object.freeze({ readContext, clear });
})();
// B/Cr DZM owns its operands and specimen facts. Only an imported legacy
// B_Cr session restores the old mass/volume calculation; changing the menu
// never copies shared operands into the new concentration form.
(function installProteinCreatinineSessionAdapter() {
  "use strict";
  const DEFAULTS = Object.freeze({ BCR_inputMode: "concentration", BCR_protein: "", BCR_proteinUnit: "mg/L",
    BCR_creatinine: "", BCR_creatinineUnit: "mg/dL", BCR_reportedValue: "", BCR_reportedUnit: "mg/mg",
    BCR_sameSpecimen: "assumed", BCR_collectionProblem: "", BCR_collectionHours: "", BCR_durationKnown: "" });
  const SAMPLE_IDS = Object.freeze(["BCR_sameSpecimen", "BCR_collectionProblem", "BCR_collectionHours", "BCR_durationKnown"]);
  const CONTEXT_IDS = Object.freeze(["age", "ageMonths", "ageDays", "sex", "weight", "height", "newbornContext", ...SAMPLE_IDS]);
  const originals = new WeakMap();
  let restoredAliases = {};
  const object = value => value && typeof value === "object" && !Array.isArray(value);
  const own = (value, key) => Object.prototype.hasOwnProperty.call(value || {}, key);
  const absent = value => value == null || typeof value === "string" && !value.trim();
  const primitive = value => value == null ? "" : ["string", "number", "boolean"].includes(typeof value) ? String(value) : "";
  const incoming = session => ({ ...(object(session.preservedInputs) ? session.preservedInputs : {}), ...(object(session.inputs) ? session.inputs : {}) });
  const selected = (session, values) => session.selectedFormula || values.formulaPicker || "";
  function aliasValues(raw) {
    let value = raw;
    if (typeof value === "string") { try { value = JSON.parse(value); } catch { return null; } }
    if (!object(value) || !Object.keys(value).length || Object.keys(value).some(key => !["U_Prot", "V24", "Ucr"].includes(key))) return null;
    const result = {};
    for (const [key, item] of Object.entries(value)) {
      if (!["string", "number"].includes(typeof item) || typeof item === "number" && !Number.isFinite(item)) return null;
      const text = primitive(item);
      if (!text.trim() || text.length > 512) return null;
      result[key] = text;
    }
    return result;
  }
  function metadataText(value) {
    if (typeof value === "string") return value;
    try { return JSON.stringify(value); } catch { return "[invalid metadata]"; }
  }
  function legacyAliasValues(doc = document) {
    if (doc.getElementById("formulaPicker")?.value !== "B_Cr") return {};
    const vault = window.__vildaClcrVersionValueVault;
    const captured = object(vault) && own(vault, "BCR_legacyAliases") ? aliasValues(vault.BCR_legacyAliases) : restoredAliases;
    return Object.freeze({ ...(captured || {}) });
  }
  function setControls(fields) {
    for (const [id, value] of Object.entries(fields)) {
      const control = document.getElementById(id);
      if (control) {
        if (control.type === "checkbox") control.checked = value === true || value === "true";
        else control.value = primitive(value);
      }
    }
  }
  function sourceContexts(session, active) {
    const belongsToDzm = context => object(context) &&
      (!["sourceFormula", "sourceFormulaId", "formulaId"].some(key => own(context, key) && context[key] !== "B_Cr")) &&
      (!own(context, "sampleType") || context.sampleType === "timed");
    const snapshots = [session.proteinCreatinineSnapshot, session.context?.proteinCreatinineSnapshot, session.sourceContext?.proteinCreatinineSnapshot]
      .filter(snapshot => object(snapshot) && snapshot.schema === "clcr-protein-creatinine" && snapshot.version === 1 && snapshot.sourceFormula === "B_Cr")
      .map(snapshot => snapshot.context);
    const typed = [...snapshots, session.context?.proteinCreatinine,
      session.sourceContext?.proteinCreatinine].filter(belongsToDzm);
    return active ? [...typed, session.context, session.sourceContext].filter(belongsToDzm) : typed;
  }
  function ownSampleFacts(session, values, active) {
    const fields = {};
    const aliases = { BCR_sameSpecimen: ["concentrationSameSpecimen", "sameSpecimen", "sameUrineSample"], BCR_collectionProblem: ["collectionProblem"],
      BCR_collectionHours: ["collectionHours", "durationHours", "hours"], BCR_durationKnown: ["durationKnown"] };
    for (const id of SAMPLE_IDS) {
      // An explicitly supplied blank is evidence of unknown, not permission to
      // recover an answer from an older preserved context.
      if (own(values, id)) { fields[id] = primitive(values[id]); continue; }
      for (const context of sourceContexts(session, active)) {
        const facts = object(context.knownFacts) ? context.knownFacts : {};
        const source = [context, facts, object(context.clock) ? context.clock : {}]
          .find(item => own(item, id) || aliases[id].some(key => own(item, key)));
        if (!source) continue;
        const key = own(source, id) ? id : aliases[id].find(key => own(source, key));
        fields[id] = primitive(source[key]);
        break;
      }
    }
    return fields;
  }
  function normalizeProteinCreatinine(session) {
    const values = originals.get(session) || incoming(session), active = selected(session, values) === "B_Cr";
    window.ClcrProteinCreatinineUi?.ensureControls?.(document);
    const fields = Object.fromEntries(Object.entries(DEFAULTS).map(([id, fallback]) => [id, own(values, id) ? primitive(values[id]) : fallback]));
    const hasDedicated = Object.keys(values).some(id => id.startsWith("BCR_"));
    const legacy = active && !hasDedicated && (!absent(values.U_Prot) || !absent(values.V24) || !absent(values.Ucr));
    if (legacy) {
      // U_Prot is the whole-collection protein MASS in mg, not a
      // concentration. Keep all three original operands and their exact text;
      // deriving a rounded concentration could alter a boundary comparison.
      fields.BCR_inputMode = "legacy";
      for (const id of ["U_Prot", "V24", "Ucr"]) fields[id] = own(values, id) ? primitive(values[id]) : "";
    }
    Object.assign(fields, ownSampleFacts(session, values, active));
    const unitAliases = { "g/g": "mg/mg" };
    const originalUnit = fields.BCR_reportedUnit;
    fields.BCR_reportedUnit = unitAliases[originalUnit] || originalUnit;
    if (fields.BCR_inputMode === "legacy") {
      // Native number inputs discard comma decimals or invalid source text on
      // assignment. Prepare the historical fields before the shared restorer
      // writes them, preserving both exact valid values and correctable errors.
      if (typeof window.ClcrProteinCreatinineUi?.prepareLegacyControls === "function") window.ClcrProteinCreatinineUi.prepareLegacyControls(document);
      else for (const id of ["U_Prot", "V24", "Ucr"]) {
        const control = document.getElementById(id);
        if (control) { control.type = "text"; control.setAttribute?.("inputmode", "decimal"); }
      }
    }
    setControls(fields);
    const applicable = Object.fromEntries(Object.entries(fields).filter(([id]) => active || own(values, id) || document.getElementById(id)));
    const next = { ...(object(session.inputs) ? session.inputs : {}), ...applicable };
    for (const id of CONTEXT_IDS) if (!SAMPLE_IDS.includes(id) && own(values, id)) next[id] = values[id];
    if (active) session.selectedFormula = "B_Cr";
    if (own(values, "BCR_reportedUnitOriginal")) next.BCR_reportedUnitOriginal = values.BCR_reportedUnitOriginal;
    else if (unitAliases[originalUnit]) next.BCR_reportedUnitOriginal = originalUnit;
    const aliases = legacy ? Object.fromEntries(["U_Prot", "V24", "Ucr"].filter(id => own(values, id) && !absent(values[id])).map(id => [id, primitive(values[id])])) : null;
    const encodedAliases = aliases && Object.keys(aliases).length ? JSON.stringify(aliases)
      : own(values, "BCR_legacyAliases") ? metadataText(values.BCR_legacyAliases) : undefined;
    restoredAliases = aliasValues(encodedAliases) || {};
    if (encodedAliases !== undefined) next.BCR_legacyAliases = encodedAliases;
    else delete next.BCR_legacyAliases;
    // Shared aliases remain unchanged for historical export/undo. No other
    // calculator's specimen facts or collection clock is read here.
    if (legacy) for (const id of ["U_Prot", "V24", "Ucr"]) if (own(values, id)) next[id] = values[id];
    session.inputs = next;
  }
  function clearProteinCreatinine() {
    window.ClcrProteinCreatinineUi?.ensureControls?.(document);
    setControls(DEFAULTS);
    restoredAliases = {};
    const vault = window.__vildaClcrVersionValueVault;
    if (object(vault)) for (const id of Object.keys(vault)) if (id.startsWith("BCR_")) delete vault[id];
  }
  function restoreClearedProteinCreatinine(event) {
    clearProteinCreatinine();
    if (event?.clcrClearedFormula !== "B_Cr") return;
    const saved = event.clcrPreservedProteinCreatinineContext;
    if (!object(saved)) return;
    const fields = { ...DEFAULTS, ...Object.fromEntries(CONTEXT_IDS.filter(id => own(saved, id) &&
      (typeof saved[id] === "string" || typeof saved[id] === "boolean" || typeof saved[id] === "number" && Number.isFinite(saved[id])))
      .map(id => [id, saved[id]])) };
    setControls(fields);
    const vault = object(window.__vildaClcrVersionValueVault) ? window.__vildaClcrVersionValueVault : (window.__vildaClcrVersionValueVault = {});
    Object.assign(vault, fields);
    setTimeout(() => { try { window.ClcrUiWorkflow?.refresh?.(); window.clcrUpdate?.(); } catch {} }, 0);
  }
  window.ClcrProteinCreatinineSession = Object.freeze({ DEFAULTS, CONTEXT_IDS, legacyAliasValues });
  window.ClcrProteinCreatinineUi?.ensureControls?.(document);
  const replaceBinding = (name, implementation) => {
    if (!Reflect.set(globalThis, name, implementation)) throw new Error("Nie można zainstalować adaptera sesji: " + name);
  };
  const priorPrepareUa = prepareUaSession;
  replaceBinding("prepareUaSession", function prepareProteinCreatinineSession(session) {
    const prepared = priorPrepareUa(session);
    if (!object(prepared) || selected(prepared, incoming(prepared)) !== "B_Cr") return prepared;
    return { ...prepared, selectedFormula: "B_Cr", inputs: { ...(object(prepared.inputs) ? prepared.inputs : {}) },
      preservedInputs: object(prepared.preservedInputs) ? { ...prepared.preservedInputs } : prepared.preservedInputs };
  });
  const priorNormalizeCl24 = normalizeCl24SessionInputs;
  replaceBinding("normalizeCl24SessionInputs", function captureProteinCreatinineBeforeNormalization(session) { originals.set(session, incoming(session)); priorNormalizeCl24(session); });
  const priorNormalizeCa = normalizeCaDzmSessionInputs;
  replaceBinding("normalizeCaDzmSessionInputs", function normalizeProteinCreatinineAfterCa(session) { priorNormalizeCa(session); normalizeProteinCreatinine(session); });
  const priorClearCa = clearCaDzmInputContext;
  replaceBinding("clearCaDzmInputContext", function clearProteinCreatinineAfterCa() { priorClearCa(); clearProteinCreatinine(); });
  const priorRestoreCa = restoreClearedCaDzmContext;
  replaceBinding("restoreClearedCaDzmContext", function restoreProteinCreatinineAfterCa(event) { priorRestoreCa(event); restoreClearedProteinCreatinine(event); });
})();
// AGs has three shared serum operands and one optional albumin draft. Restore
// only the incoming session's values; an absent draft is never the last patient's.
(function installSerumAnionGapSessionAdapter() {
  "use strict";
  const DEFAULTS = Object.freeze({ S_Na: "", S_Cl: "", S_HCO3: "", AGS_albuminEnabled: false, S_Albumin: "", S_Albumin_unit: "g/L" });
  const CONTEXT_IDS = Object.freeze(["age", "ageMonths", "ageDays", "sex", "weight", "height", "newbornContext"]);
  const AGE_IDS = Object.freeze(["age", "ageMonths", "ageDays"]);
  const originals = new WeakMap();
  const object = value => Boolean(value && typeof value === "object" && !Array.isArray(value));
  const own = (value, key) => Object.prototype.hasOwnProperty.call(value || {}, key);
  const primitive = value => value == null ? "" : typeof value === "string" || typeof value === "number" && Number.isFinite(value) ? String(value) : "";
  const incoming = session => ({ ...(object(session.preservedInputs) ? session.preservedInputs : {}), ...(object(session.inputs) ? session.inputs : {}) });
  const selected = (session, values) => session.selectedFormula || values.formulaPicker || "";
  function readContext() {
    const ageContext = window.ClcrClinicalSafety?.readAgeFromDocument?.(document) || null;
    const ageYears = ageContext?.valid === true && Number.isFinite(ageContext.exactYears) ? ageContext.exactYears : null;
    return { ageYears, ageContext, ...Object.fromEntries(AGE_IDS.map(id => [id, document.getElementById(id)?.value ?? ""])) };
  }
  function setControls(values) {
    for (const [id, value] of Object.entries(values)) {
      const control = document.getElementById(id);
      if (!control) continue;
      if (control.type === "checkbox") control.checked = value === true;
      else control.value = primitive(value);
    }
  }
  function normalize(session) {
    const values = originals.get(session) || incoming(session), active = selected(session, values) === "AGs";
    const fields = Object.fromEntries(Object.entries(DEFAULTS).map(([id, fallback]) => [id,
      id === "AGS_albuminEnabled" ? values[id] === true || values[id] === "true" : own(values, id) ? primitive(values[id]) : fallback]));
    if (active) window.ClcrSerumAnionGapUi?.prepareControls?.(document);
    // This precedes the version switch. Text preparation must happen before
    // native number controls can sanitize a captured comma or invalid value.
    setControls(fields);
    const next = { ...(object(session.inputs) ? session.inputs : {}) };
    for (const [id, value] of Object.entries(fields)) if (active || own(values, id) || document.getElementById(id)) next[id] = value;
    for (const id of CONTEXT_IDS) if (own(values, id)) next[id] = values[id];
    if (active) {
      // An explicit restored AG without recorded age has no old-patient norm.
      // Autosave restoration may subsequently supply the current shared age.
      for (const id of AGE_IDS) if (!own(values, id)) next[id] = "";
      session.selectedFormula = "AGs";
      session.currentVersion = "advanced";
      next.currentVersion = "advanced";
      next.formulaPicker = "AGs";
    }
    session.inputs = next;
  }
  function clear() {
    setControls(DEFAULTS);
    const vault = window.__vildaClcrVersionValueVault;
    if (object(vault)) Object.assign(vault, DEFAULTS);
  }
  function restoreAfterClear(event) {
    clear();
    if (event?.clcrClearedFormula !== "AGs") return;
    const saved = event.clcrPreservedSerumAnionGapContext;
    if (!object(saved)) return;
    const context = Object.fromEntries(CONTEXT_IDS.filter(id => own(saved, id) &&
      (typeof saved[id] === "string" || typeof saved[id] === "boolean" || typeof saved[id] === "number" && Number.isFinite(saved[id])))
      .map(id => [id, saved[id]]));
    setControls(context);
    const vault = object(window.__vildaClcrVersionValueVault) ? window.__vildaClcrVersionValueVault : (window.__vildaClcrVersionValueVault = {});
    Object.assign(vault, context, DEFAULTS);
    setTimeout(() => { try { window.ClcrUiWorkflow?.refresh?.(); window.clcrUpdate?.(); } catch {} }, 0);
  }
  const replace = (name, implementation) => {
    if (!Reflect.set(globalThis, name, implementation)) throw new Error("Nie można zainstalować adaptera sesji: " + name);
  };
  const priorPrepare = prepareUaSession;
  replace("prepareUaSession", function prepareSerumAnionGapSession(session) {
    const prepared = priorPrepare(session);
    if (!object(prepared) || selected(prepared, incoming(prepared)) !== "AGs") return prepared;
    return { ...prepared, selectedFormula: "AGs", currentVersion: "advanced",
      inputs: { ...(object(prepared.inputs) ? prepared.inputs : {}) },
      preservedInputs: object(prepared.preservedInputs) ? { ...prepared.preservedInputs } : prepared.preservedInputs };
  });
  const priorNormalize = normalizeCl24SessionInputs;
  replace("normalizeCl24SessionInputs", function captureSerumAnionGapBeforeNormalization(session) { originals.set(session, incoming(session)); priorNormalize(session); });
  const priorNormalizeCa = normalizeCaDzmSessionInputs;
  replace("normalizeCaDzmSessionInputs", function normalizeSerumAnionGapAfterCa(session) { priorNormalizeCa(session); normalize(session); });
  const priorClearCa = clearCaDzmInputContext;
  replace("clearCaDzmInputContext", function clearSerumAnionGapAfterCa() { priorClearCa(); clear(); });
  const priorRestoreCa = restoreClearedCaDzmContext;
  replace("restoreClearedCaDzmContext", function restoreSerumAnionGapAfterCa(event) { priorRestoreCa(event); restoreAfterClear(event); });
  window.ClcrSerumAnionGapSession = Object.freeze({ DEFAULTS, CONTEXT_IDS, readContext, clear });
})();
/* KLIRENS-CIT-DZM-SESSION: source tools/patch-klirens-cit-dzm-session.mjs */
(function installCitDzmSessionAdapter() {
  "use strict";
  const DEFAULTS = Object.freeze({ CITDZM_inputMode: "concentration", CITDZM_concentration: "", CITDZM_concentrationUnit: "mmol/L",
    CITDZM_volume: "", CITDZM_volumeUnit: "mL", CITDZM_reportedValue: "", CITDZM_reportedUnit: "mmol/24h",
    CITDZM_collectionHours: "24", CITDZM_collectionSource: "assumed-24h", CITDZM_durationNeedsConfirmation: false,
    CITDZM_reportingEntity: "unknown", CITDZM_unitConversions: "" });
  const CONTEXT_IDS = Object.freeze(["age", "ageMonths", "ageDays", "sex", "weight", "height", "newbornContext"]);
  const PROTOCOL_IDS = Object.freeze(["collectionStartVoidDiscarded", "collectionFinalVoidIncluded", "collectionNoMissedVoids",
    "collectionNoSpillage", "collectionNoExtraVoids", "collectionStorageFollowed"]);
  const SPECIMEN_IDS = Object.freeze(["Cl24CollectionProblem", "collectionStartAt", "collectionEndAt",
    ...PROTOCOL_IDS.flatMap(id => [id, "ui_" + id + "_answer"])]);
  const originals = new WeakMap();
  const object = value => value && typeof value === "object" && !Array.isArray(value);
  const own = (value, key) => Object.prototype.hasOwnProperty.call(value || {}, key);
  const absent = value => value == null || typeof value === "string" && !value.trim();
  const confirmed = value => value === true || value === "true";
  const primitive = value => value == null ? "" : ["string", "number", "boolean"].includes(typeof value) ? String(value) : "";
  const incoming = session => ({ ...(object(session.preservedInputs) ? session.preservedInputs : {}), ...(object(session.inputs) ? session.inputs : {}) });
  const selected = (session, values) => session.selectedFormula || values.formulaPicker || "";
  const metadata = value => {
    if (typeof value === "string") return value;
    if (!object(value)) return "";
    try { return JSON.stringify(value); } catch { return ""; }
  };
  const enteredHours = value => {
    if (typeof window.ClcrCollectionDuration?.parseHours === "function") return window.ClcrCollectionDuration.parseHours(value);
    if (!["number", "string"].includes(typeof value) || !/^[+]?(?:\d+(?:[.,]\d*)?|[.,]\d+)(?:e[+-]?\d+)?$/i.test(String(value).trim())) return null;
    const number = Number(String(value).trim().replace(",", "."));
    return Number.isFinite(number) && number > 0 && Number.isFinite(number * 60) ? number : null;
  };
  function setControls(fields) {
    for (const [id, value] of Object.entries(fields)) {
      const control = document.getElementById(id);
      if (control) { if (control.type === "checkbox") control.checked = confirmed(value); else control.value = primitive(value); }
    }
  }
  function sourceContexts(session, values) {
    return [values, session.citDzmSnapshot?.input, session.context?.citDzm, session.sourceContext?.citDzm,
      session.context, session.sourceContext, session.collection, session.collectionAnalysis].filter(object)
      .flatMap(context => [context, context.collection, context.collectionAnalysis, context.inputs, context.referenceContext].filter(object));
  }
  function capturedDuration(session, values) {
    for (const context of sourceContexts(session, values)) {
      for (const key of ["collectionHours", "durationHours", "recordedDurationHours"]) {
        if (own(context, key) && !absent(context[key])) return { hours: primitive(context[key]) || "invalid", source: context.durationSource === "invalid" ? "invalid" : "captured" };
      }
      for (const key of ["durationMinutes", "collectionMinutes", "recordedDurationMinutes", "collectionDurationMinutes"]) {
        if (!own(context, key) || absent(context[key])) continue;
        const text = primitive(context[key]).trim().replace(",", ".");
        const minutes = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(text) ? Number(text) : null;
        return { hours: minutes !== null && Number.isFinite(minutes) ? String(minutes / 60) : text || "invalid", source: context.durationSource === "invalid" ? "invalid" : "captured" };
      }
    }
    if (!absent(values.Cl24DurationHours) && (!own(values, "Cl24DurationSource") || ["hours", "captured", "legacy-dates", "invalid"].includes(values.Cl24DurationSource))) {
      return { hours: primitive(values.Cl24DurationHours) || "invalid", source: values.Cl24DurationSource === "invalid" ? "invalid" : "captured" };
    }
    return null;
  }
  function restoreCapturedFacts(session, values, next) {
    for (const context of sourceContexts(session, values)) {
      const facts = object(context.knownFacts) ? context.knownFacts : {};
      if (facts.Cl24CollectionProblem === true || context.collectionProblem === true) next.Cl24CollectionProblem = true;
      for (const id of PROTOCOL_IDS) {
        const answerId = "ui_" + id + "_answer";
        if (values[answerId] === "no") continue;
        if (facts[id] === false || facts[answerId] === "no") { next[id] = false; next[answerId] = "no"; }
      }
      for (const id of ["collectionStartAt", "collectionEndAt"]) if (absent(values[id]) && typeof context[id] === "string" && !absent(context[id])) next[id] = context[id];
    }
  }
  function durationFields(session, values, active, legacyMeasurement) {
    const raw = values.CITDZM_collectionHours, hasValue = own(values, "CITDZM_collectionHours");
    const unresolved = values.CITDZM_collectionSource === "historical-missing" || confirmed(values.CITDZM_durationNeedsConfirmation);
    if (values.CITDZM_collectionSource === "invalid") return { CITDZM_collectionHours: primitive(raw), CITDZM_collectionSource: "invalid", CITDZM_durationNeedsConfirmation: false };
    if (unresolved && enteredHours(raw) === null) return { CITDZM_collectionHours: primitive(raw), CITDZM_collectionSource: "historical-missing", CITDZM_durationNeedsConfirmation: true };
    if (hasValue && !absent(raw)) {
      const valid = enteredHours(raw);
      const source = valid !== null && ["assumed-24h", "hours", "captured", "legacy-dates"].includes(values.CITDZM_collectionSource) && !(values.CITDZM_collectionSource === "assumed-24h" && valid !== 24) ? values.CITDZM_collectionSource : "hours";
      return { CITDZM_collectionHours: primitive(raw) || "invalid", CITDZM_collectionSource: source, CITDZM_durationNeedsConfirmation: false };
    }
    if (hasValue && absent(raw) && values.CITDZM_collectionSource === "assumed-24h") return { CITDZM_collectionHours: "24", CITDZM_collectionSource: "assumed-24h", CITDZM_durationNeedsConfirmation: false };
    if (!hasValue || absent(raw)) {
      const captured = !hasValue && active ? capturedDuration(session, values) : null;
      if (captured) return { CITDZM_collectionHours: captured.hours, CITDZM_collectionSource: captured.source, CITDZM_durationNeedsConfirmation: false };
      if (legacyMeasurement || !absent(values.CITDZM_concentration) || !absent(values.CITDZM_reportedValue) || active && (!absent(values.collectionStartAt) || !absent(values.collectionEndAt) || confirmed(values.durationNeedsConfirmation)) || hasValue && values.CITDZM_collectionSource !== "assumed-24h") {
        return { CITDZM_collectionHours: "", CITDZM_collectionSource: "historical-missing", CITDZM_durationNeedsConfirmation: true };
      }
    }
    return { CITDZM_collectionHours: "24", CITDZM_collectionSource: "assumed-24h", CITDZM_durationNeedsConfirmation: false };
  }
  function normalizeCitDzm(session) {
    const values = originals.get(session) || incoming(session), formula = selected(session, values), active = formula === "Cit_mgkg";
    window.ClcrCitDzmUi?.ensureControls?.(document);
    const fields = Object.fromEntries(Object.entries(DEFAULTS).map(([id, fallback]) => [id, own(values, id) ? id === "CITDZM_unitConversions" ? metadata(values[id]) : id === "CITDZM_durationNeedsConfirmation" ? confirmed(values[id]) : primitive(values[id]) : fallback]));
    const legacyMeasurement = active && !Object.keys(values).some(id => id.startsWith("CITDZM_")) && (!absent(values.U_Cit) || !absent(values.V24));
    if (legacyMeasurement) {
      // The shipped U_Cit control explicitly labels citric acid in mg/dL.
      // Preserve that historical convention without touching the shared control.
      fields.CITDZM_concentration = primitive(values.U_Cit);
      fields.CITDZM_concentrationUnit = "mg/dL";
      fields.CITDZM_volume = primitive(values.V24);
      fields.CITDZM_reportingEntity = "citric_acid";
    }
    Object.assign(fields, durationFields(session, values, active, legacyMeasurement));
    setControls(fields);
    const applicable = Object.fromEntries(Object.entries(fields).filter(([id]) => active || own(values, id) || document.getElementById(id) || id === "CITDZM_durationNeedsConfirmation" && document.getElementById("CITDZM_collectionHours")));
    const next = { ...(object(session.inputs) ? session.inputs : {}), ...applicable };
    for (const id of [...CONTEXT_IDS, ...SPECIMEN_IDS]) if (own(values, id)) next[id] = values[id];
    if (active) {
      session.selectedFormula = formula;
      // An explicit historical measurement with missing patient data must not
      // acquire the preceding patient's age or BSA during rehydration.
      for (const id of CONTEXT_IDS) if (!own(values, id)) next[id] = "";
      restoreCapturedFacts(session, values, next);
    }
    if (legacyMeasurement) for (const id of ["U_Cit", "V24", "Cl24DurationHours", "Cl24DurationSource", "durationNeedsConfirmation"]) if (own(values, id)) next[id] = values[id];
    session.inputs = next;
  }
  function clearCitDzm() {
    window.ClcrCitDzmUi?.ensureControls?.(document);
    setControls(DEFAULTS);
  }
  function restoreClearedCitDzm(event) {
    clearCitDzm();
    if (event?.clcrClearedFormula !== "Cit_mgkg") return;
    const saved = event.clcrPreservedCitDzmContext;
    const fields = Object.fromEntries(CONTEXT_IDS.filter(id => own(saved, id) &&
      (typeof saved[id] === "string" || typeof saved[id] === "boolean" || typeof saved[id] === "number" && Number.isFinite(saved[id])))
      .map(id => [id, saved[id]]));
    Object.assign(fields, DEFAULTS, { Cl24CollectionProblem: false, collectionStartAt: "", collectionEndAt: "" });
    for (const id of PROTOCOL_IDS) { fields[id] = false; fields["ui_" + id + "_answer"] = ""; }
    setControls(fields);
    const vault = object(window.__vildaClcrVersionValueVault) ? window.__vildaClcrVersionValueVault : (window.__vildaClcrVersionValueVault = {});
    Object.assign(vault, fields);
    setTimeout(() => { try { window.ClcrUiWorkflow?.refresh?.(); window.clcrUpdate?.(); } catch {} }, 0);
  }
  function readContext(doc = document) {
    const ageContext = window.ClcrClinicalSafety?.readAgeFromDocument?.(doc) || null;
    const text = id => doc.getElementById(id)?.value ?? "";
    const years = text("age"), months = text("ageMonths"), days = text("ageDays");
    const knownFacts = {};
    const problem = doc.getElementById("Cl24CollectionProblem");
    if (problem?.checked === true) knownFacts.Cl24CollectionProblem = true;
    for (const id of PROTOCOL_IDS) {
      const answer = doc.getElementById("ui_" + id + "_answer")?.value;
      if (answer === "no") { knownFacts[id] = false; knownFacts["ui_" + id + "_answer"] = "no"; }
    }
    const flag = doc.getElementById("CITDZM_durationNeedsConfirmation");
    return { ageYears: ageContext?.valid === true && Number.isFinite(ageContext.exactYears) ? ageContext.exactYears : null,
      ageContext, agePrecision: /^\d+$/.test(String(years).trim()) && absent(months) && absent(days) ? "completed-years" : "exact",
      age: years, ageMonths: months, ageDays: days, sex: text("sex"), weightKg: text("weight"), heightCm: text("height"),
      collectionHours: text("CITDZM_collectionHours"), durationSource: text("CITDZM_collectionSource"),
      durationNeedsConfirmation: flag?.type === "checkbox" ? flag.checked === true : confirmed(flag?.value), knownFacts };
  }
  window.ClcrCitDzmSession = Object.freeze({ DEFAULTS, CONTEXT_IDS, readContext, clear: clearCitDzm });
  window.ClcrCitDzmUi?.ensureControls?.(document);
  const replaceBinding = (name, implementation) => {
    if (!Reflect.set(globalThis, name, implementation)) throw new Error("Nie można zainstalować adaptera sesji: " + name);
  };
  const priorPrepareUa = prepareUaSession;
  replaceBinding("prepareUaSession", function prepareCitDzmSession(session) {
    const prepared = priorPrepareUa(session);
    if (!object(prepared) || selected(prepared, incoming(prepared)) !== "Cit_mgkg") return prepared;
    const copy = { ...prepared, selectedFormula: "Cit_mgkg", inputs: object(prepared.inputs) ? { ...prepared.inputs } : {}, preservedInputs: object(prepared.preservedInputs) ? { ...prepared.preservedInputs } : prepared.preservedInputs };
    restoreCapturedFacts(copy, incoming(copy), copy.inputs);
    return copy;
  });
  const priorNormalizeCl24 = normalizeCl24SessionInputs;
  replaceBinding("normalizeCl24SessionInputs", function captureCitDzmBeforeNormalization(session) { originals.set(session, incoming(session)); priorNormalizeCl24(session); });
  const priorNormalizeCa = normalizeCaDzmSessionInputs;
  replaceBinding("normalizeCaDzmSessionInputs", function normalizeCitDzmAfterCa(session) { priorNormalizeCa(session); normalizeCitDzm(session); });
  const priorClearCa = clearCaDzmInputContext;
  replaceBinding("clearCaDzmInputContext", function clearCitDzmAfterCa() { priorClearCa(); clearCitDzm(); });
  const priorRestoreCa = restoreClearedCaDzmContext;
  replaceBinding("restoreClearedCaDzmContext", function restoreCitDzmAfterCa(event) { priorRestoreCa(event); restoreClearedCitDzm(event); });
})();
/* KLIRENS-OX-DZM-SESSION: source tools/patch-klirens-ox-dzm-session.mjs */
(function installOxDzmSessionAdapter() {
  "use strict";
  const DEFAULTS = Object.freeze({ OXDZM_inputMode: "concentration", OXDZM_concentration: "", OXDZM_concentrationUnit: "µmol/L",
    OXDZM_volume: "", OXDZM_volumeUnit: "mL", OXDZM_reportedValue: "", OXDZM_reportedUnit: "mmol/24h",
    OXDZM_collectionHours: "24", OXDZM_collectionSource: "assumed-24h", OXDZM_durationNeedsConfirmation: false,
    OXDZM_reportingEntity: "unknown", OXDZM_unitConversions: "" });
  const CONTEXT_IDS = Object.freeze(["age", "ageMonths", "ageDays", "sex", "weight", "height", "newbornContext"]);
  const PROTOCOL_IDS = Object.freeze(["collectionStartVoidDiscarded", "collectionFinalVoidIncluded", "collectionNoMissedVoids",
    "collectionNoSpillage", "collectionNoExtraVoids", "collectionStorageFollowed"]);
  const SPECIMEN_IDS = Object.freeze(["Cl24CollectionProblem", "collectionStartAt", "collectionEndAt",
    ...PROTOCOL_IDS.flatMap(id => [id, "ui_" + id + "_answer"])]);
  const originals = new WeakMap();
  const object = value => value && typeof value === "object" && !Array.isArray(value);
  const own = (value, key) => Object.prototype.hasOwnProperty.call(value || {}, key);
  const absent = value => value == null || typeof value === "string" && !value.trim();
  const confirmed = value => value === true || value === "true";
  const primitive = value => value == null ? "" : ["string", "number", "boolean"].includes(typeof value) ? String(value) : "";
  const incoming = session => ({ ...(object(session.preservedInputs) ? session.preservedInputs : {}), ...(object(session.inputs) ? session.inputs : {}) });
  const selected = (session, values) => session.selectedFormula || values.formulaPicker || "";
  const metadata = value => {
    if (typeof value === "string") return value;
    if (!object(value)) return "";
    try { return JSON.stringify(value); } catch { return ""; }
  };
  const enteredHours = value => {
    if (typeof window.ClcrCollectionDuration?.parseHours === "function") return window.ClcrCollectionDuration.parseHours(value);
    if (!["number", "string"].includes(typeof value) || !/^[+]?(?:\d+(?:[.,]\d*)?|[.,]\d+)(?:e[+-]?\d+)?$/i.test(String(value).trim())) return null;
    const number = Number(String(value).trim().replace(",", "."));
    return Number.isFinite(number) && number > 0 && Number.isFinite(number * 60) ? number : null;
  };
  function setControls(fields) {
    for (const [id, value] of Object.entries(fields)) {
      const control = document.getElementById(id);
      if (control) { if (control.type === "checkbox") control.checked = confirmed(value); else control.value = primitive(value); }
    }
  }
  function sourceContexts(session, values) {
    return [values, session.oxDzmSnapshot?.input, session.context?.oxDzm, session.sourceContext?.oxDzm,
      session.context, session.sourceContext, session.collection, session.collectionAnalysis].filter(object)
      .flatMap(context => [context, context.collection, context.collectionAnalysis, context.inputs, context.referenceContext].filter(object));
  }
  function capturedDuration(session, values) {
    for (const context of sourceContexts(session, values)) {
      for (const key of ["collectionHours", "durationHours", "recordedDurationHours"]) {
        if (own(context, key) && !absent(context[key])) return { hours: primitive(context[key]) || "invalid", source: context.durationSource === "invalid" ? "invalid" : "captured" };
      }
      for (const key of ["durationMinutes", "collectionMinutes", "recordedDurationMinutes", "collectionDurationMinutes"]) {
        if (!own(context, key) || absent(context[key])) continue;
        const text = primitive(context[key]).trim().replace(",", ".");
        const minutes = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(text) ? Number(text) : null;
        return { hours: minutes !== null && Number.isFinite(minutes) ? String(minutes / 60) : text || "invalid", source: context.durationSource === "invalid" ? "invalid" : "captured" };
      }
    }
    if (!absent(values.Cl24DurationHours) && (!own(values, "Cl24DurationSource") || ["hours", "captured", "legacy-dates", "invalid"].includes(values.Cl24DurationSource))) {
      return { hours: primitive(values.Cl24DurationHours) || "invalid", source: values.Cl24DurationSource === "invalid" ? "invalid" : "captured" };
    }
    return null;
  }
  function restoreCapturedFacts(session, values, next) {
    for (const context of sourceContexts(session, values)) {
      const facts = object(context.knownFacts) ? context.knownFacts : {};
      if (facts.Cl24CollectionProblem === true || context.collectionProblem === true) next.Cl24CollectionProblem = true;
      for (const id of PROTOCOL_IDS) {
        const answerId = "ui_" + id + "_answer";
        if (values[answerId] === "no") continue;
        if (facts[id] === false || facts[answerId] === "no") { next[id] = false; next[answerId] = "no"; }
      }
      for (const id of ["collectionStartAt", "collectionEndAt"]) if (absent(values[id]) && typeof context[id] === "string" && !absent(context[id])) next[id] = context[id];
    }
  }
  function durationFields(session, values, active, legacyMeasurement) {
    const raw = values.OXDZM_collectionHours, hasValue = own(values, "OXDZM_collectionHours");
    const unresolved = values.OXDZM_collectionSource === "historical-missing" || confirmed(values.OXDZM_durationNeedsConfirmation);
    if (values.OXDZM_collectionSource === "invalid") return { OXDZM_collectionHours: primitive(raw), OXDZM_collectionSource: "invalid", OXDZM_durationNeedsConfirmation: false };
    if (unresolved && enteredHours(raw) === null) return { OXDZM_collectionHours: primitive(raw), OXDZM_collectionSource: "historical-missing", OXDZM_durationNeedsConfirmation: true };
    if (hasValue && !absent(raw)) {
      const valid = enteredHours(raw);
      const source = valid !== null && ["assumed-24h", "hours", "captured", "legacy-dates"].includes(values.OXDZM_collectionSource) && !(values.OXDZM_collectionSource === "assumed-24h" && valid !== 24) ? values.OXDZM_collectionSource : "hours";
      return { OXDZM_collectionHours: primitive(raw) || "invalid", OXDZM_collectionSource: source, OXDZM_durationNeedsConfirmation: false };
    }
    if (hasValue && absent(raw) && values.OXDZM_collectionSource === "assumed-24h") return { OXDZM_collectionHours: "24", OXDZM_collectionSource: "assumed-24h", OXDZM_durationNeedsConfirmation: false };
    if (!hasValue || absent(raw)) {
      const captured = !hasValue && active ? capturedDuration(session, values) : null;
      if (captured) return { OXDZM_collectionHours: captured.hours, OXDZM_collectionSource: captured.source, OXDZM_durationNeedsConfirmation: false };
      if (legacyMeasurement || !absent(values.OXDZM_concentration) || !absent(values.OXDZM_reportedValue) || active && (!absent(values.collectionStartAt) || !absent(values.collectionEndAt) || confirmed(values.durationNeedsConfirmation)) || hasValue && values.OXDZM_collectionSource !== "assumed-24h") {
        return { OXDZM_collectionHours: "", OXDZM_collectionSource: "historical-missing", OXDZM_durationNeedsConfirmation: true };
      }
    }
    return { OXDZM_collectionHours: "24", OXDZM_collectionSource: "assumed-24h", OXDZM_durationNeedsConfirmation: false };
  }
  function normalizeOxDzm(session) {
    const values = originals.get(session) || incoming(session), formula = selected(session, values), active = formula === "Ox_mgkg";
    window.ClcrOxDzmUi?.ensureControls?.(document);
    const fields = Object.fromEntries(Object.entries(DEFAULTS).map(([id, fallback]) => [id, own(values, id) ? id === "OXDZM_unitConversions" ? metadata(values[id]) : id === "OXDZM_durationNeedsConfirmation" ? confirmed(values[id]) : primitive(values[id]) : fallback]));
    const legacyMeasurement = active && !Object.keys(values).some(id => id.startsWith("OXDZM_")) && (!absent(values.U_Ox) || !absent(values.V24));
    if (legacyMeasurement) {
      // The shipped U_Ox operand is a concentration in mg/dL. Keep it as a raw
      // concentration; neither divide by body weight nor fabricate molar form.
      fields.OXDZM_concentration = primitive(values.U_Ox);
      fields.OXDZM_concentrationUnit = "mg/dL";
      fields.OXDZM_volume = primitive(values.V24);
      fields.OXDZM_reportingEntity = ["oxalate_ion", "oxalic_acid"].includes(values.oxalateReportingEntity) ? values.oxalateReportingEntity : "unknown";
    }
    Object.assign(fields, durationFields(session, values, active, legacyMeasurement));
    setControls(fields);
    const applicable = Object.fromEntries(Object.entries(fields).filter(([id]) => active || own(values, id) || document.getElementById(id) || id === "OXDZM_durationNeedsConfirmation" && document.getElementById("OXDZM_collectionHours")));
    const next = { ...(object(session.inputs) ? session.inputs : {}), ...applicable };
    for (const id of [...CONTEXT_IDS, ...SPECIMEN_IDS]) if (own(values, id)) next[id] = values[id];
    if (active) {
      session.selectedFormula = formula;
      // An explicit historical measurement with missing patient data must not
      // acquire the preceding patient's age or BSA during rehydration.
      for (const id of CONTEXT_IDS) if (!own(values, id)) next[id] = "";
      restoreCapturedFacts(session, values, next);
    }
    if (legacyMeasurement) for (const id of ["U_Ox", "V24", "oxalateReportingEntity", "Cl24DurationHours", "Cl24DurationSource", "durationNeedsConfirmation"]) if (own(values, id)) next[id] = values[id];
    session.inputs = next;
  }
  function clearOxDzm() {
    window.ClcrOxDzmUi?.ensureControls?.(document);
    setControls(DEFAULTS);
  }
  function restoreClearedOxDzm(event) {
    clearOxDzm();
    if (event?.clcrClearedFormula !== "Ox_mgkg") return;
    const saved = event.clcrPreservedOxDzmContext;
    const fields = Object.fromEntries(CONTEXT_IDS.filter(id => own(saved, id) &&
      (typeof saved[id] === "string" || typeof saved[id] === "boolean" || typeof saved[id] === "number" && Number.isFinite(saved[id])))
      .map(id => [id, saved[id]]));
    Object.assign(fields, DEFAULTS, { Cl24CollectionProblem: false, collectionStartAt: "", collectionEndAt: "" });
    for (const id of PROTOCOL_IDS) { fields[id] = false; fields["ui_" + id + "_answer"] = ""; }
    setControls(fields);
    const vault = object(window.__vildaClcrVersionValueVault) ? window.__vildaClcrVersionValueVault : (window.__vildaClcrVersionValueVault = {});
    Object.assign(vault, fields);
    setTimeout(() => { try { window.ClcrUiWorkflow?.refresh?.(); window.clcrUpdate?.(); } catch {} }, 0);
  }
  function readContext(doc = document) {
    const ageContext = window.ClcrClinicalSafety?.readAgeFromDocument?.(doc) || null;
    const text = id => doc.getElementById(id)?.value ?? "";
    const years = text("age"), months = text("ageMonths"), days = text("ageDays");
    const knownFacts = {};
    const problem = doc.getElementById("Cl24CollectionProblem");
    if (problem?.checked === true) knownFacts.Cl24CollectionProblem = true;
    for (const id of PROTOCOL_IDS) {
      const answer = doc.getElementById("ui_" + id + "_answer")?.value;
      if (answer === "no") { knownFacts[id] = false; knownFacts["ui_" + id + "_answer"] = "no"; }
    }
    const flag = doc.getElementById("OXDZM_durationNeedsConfirmation");
    return { ageYears: ageContext?.valid === true && Number.isFinite(ageContext.exactYears) ? ageContext.exactYears : null,
      ageContext, agePrecision: /^\d+$/.test(String(years).trim()) && absent(months) && absent(days) ? "completed-years" : "exact",
      age: years, ageMonths: months, ageDays: days, weightKg: text("weight"), heightCm: text("height"),
      collectionHours: text("OXDZM_collectionHours"), durationSource: text("OXDZM_collectionSource"),
      durationNeedsConfirmation: flag?.type === "checkbox" ? flag.checked === true : confirmed(flag?.value), knownFacts };
  }
  window.ClcrOxDzmSession = Object.freeze({ DEFAULTS, CONTEXT_IDS, readContext, clear: clearOxDzm });
  window.ClcrOxDzmUi?.ensureControls?.(document);
  const replaceBinding = (name, implementation) => {
    if (!Reflect.set(globalThis, name, implementation)) throw new Error("Nie można zainstalować adaptera sesji: " + name);
  };
  const priorPrepareUa = prepareUaSession;
  replaceBinding("prepareUaSession", function prepareOxDzmSession(session) {
    const prepared = priorPrepareUa(session);
    if (!object(prepared) || selected(prepared, incoming(prepared)) !== "Ox_mgkg") return prepared;
    const copy = { ...prepared, selectedFormula: "Ox_mgkg", inputs: object(prepared.inputs) ? { ...prepared.inputs } : {}, preservedInputs: object(prepared.preservedInputs) ? { ...prepared.preservedInputs } : prepared.preservedInputs };
    restoreCapturedFacts(copy, incoming(copy), copy.inputs);
    return copy;
  });
  const priorNormalizeCl24 = normalizeCl24SessionInputs;
  replaceBinding("normalizeCl24SessionInputs", function captureOxDzmBeforeNormalization(session) { originals.set(session, incoming(session)); priorNormalizeCl24(session); });
  const priorNormalizeCa = normalizeCaDzmSessionInputs;
  replaceBinding("normalizeCaDzmSessionInputs", function normalizeOxDzmAfterCa(session) { priorNormalizeCa(session); normalizeOxDzm(session); });
  const priorClearCa = clearCaDzmInputContext;
  replaceBinding("clearCaDzmInputContext", function clearOxDzmAfterCa() { priorClearCa(); clearOxDzm(); });
  const priorRestoreCa = restoreClearedCaDzmContext;
  replaceBinding("restoreClearedCaDzmContext", function restoreOxDzmAfterCa(event) { priorRestoreCa(event); restoreClearedOxDzm(event); });
})();
/* KLIRENS-URATE-CREATININE-SESSION: source tools/patch-klirens-urate-creatinine-session.mjs */
(function installUrateCreatinineSessionAdapter() {
  "use strict";
  const DEFAULTS = Object.freeze({ URCR_inputMode: "concentration", URCR_uricAcid: "", URCR_uricAcidUnit: "mg/dL",
    URCR_creatinine: "", URCR_creatinineUnit: "mg/dL", URCR_reportedValue: "", URCR_reportedUnit: "mmol/mmol",
    URCR_specimen: "random", URCR_outputUnit: "mmol/mmol" });
  const CONTEXT_IDS = Object.freeze(["age", "ageMonths", "ageDays", "sex", "weight", "height", "newbornContext"]);
  const originals = new WeakMap();
  let restoredAliases = {};
  const object = value => value && typeof value === "object" && !Array.isArray(value);
  const own = (value, key) => Object.prototype.hasOwnProperty.call(value || {}, key);
  const absent = value => value == null || typeof value === "string" && !value.trim();
  const primitive = value => value == null ? "" : ["string", "number", "boolean"].includes(typeof value) ? String(value) : "";
  const incoming = session => ({ ...(object(session.preservedInputs) ? session.preservedInputs : {}), ...(object(session.inputs) ? session.inputs : {}) });
  const selected = (session, values) => session.selectedFormula || values.formulaPicker || "";
  function aliasValues(raw) {
    let value = raw;
    if (typeof value === "string") { try { value = JSON.parse(value); } catch { return null; } }
    if (!object(value) || !Object.keys(value).length || Object.keys(value).some(key => !["U_UA", "Ucr"].includes(key))) return null;
    const result = {};
    for (const [key, item] of Object.entries(value)) {
      if (!["string", "number"].includes(typeof item) || typeof item === "number" && !Number.isFinite(item)) return null;
      const text = primitive(item);
      if (!text.trim() || text.length > 512) return null;
      result[key] = text;
    }
    return result;
  }
  function metadataText(value) {
    if (typeof value === "string") return value;
    try { return JSON.stringify(value); } catch { return "[invalid metadata]"; }
  }
  function legacyAliasValues(doc = document) {
    if (doc.getElementById("formulaPicker")?.value !== "KM_Cr") return {};
    const vault = window.__vildaClcrVersionValueVault;
    const captured = object(vault) && own(vault, "URCR_legacyAliases") ? aliasValues(vault.URCR_legacyAliases) : restoredAliases;
    return Object.freeze({ ...(captured || {}) });
  }
  function setControls(fields) {
    for (const [id, value] of Object.entries(fields)) {
      const control = document.getElementById(id);
      if (control) {
        if (control.type === "checkbox") control.checked = value === true || value === "true";
        else control.value = primitive(value);
      }
    }
  }
  function sourceContexts(session, active) {
    const typed = [session.urateCreatinineSnapshot?.input, session.context?.urateCreatinine,
      session.sourceContext?.urateCreatinine, session.context?.urateCreatinineSnapshot?.input].filter(object);
    return active ? [...typed, session.context, session.sourceContext].filter(object) : typed;
  }
  function specimenValue(value) {
    const text = primitive(value).trim().toLowerCase();
    if (["random", "spot", "single", "random-urine"].includes(text)) return "random";
    if (["timed", "24h", "24-hour", "24h-urine", "dzm"].includes(text)) return "timed";
    return "unknown";
  }
  function specimenFor(session, values, active, measured) {
    if (own(values, "URCR_specimen")) return specimenValue(values.URCR_specimen);
    for (const context of sourceContexts(session, active)) {
      for (const key of ["specimen", "specimenType", "sampleType", "urineSpecimenType"]) {
        if (own(context, key)) return specimenValue(context[key]);
      }
    }
    // Old measurements have no evidence of a random sample. Only a genuinely
    // blank new form gets the new default; an old numeric result stays unknown.
    return measured ? "unknown" : "random";
  }
  function capturedSameSample(session, values, active) {
    let answer = own(values, "URCR_sameUrineSample") ? values.URCR_sameUrineSample : undefined;
    for (const context of sourceContexts(session, active)) {
      const facts = object(context.knownFacts) ? context.knownFacts : {};
      if (context.sameUrineSample === false || facts.sameUrineSample === false) return false;
      if (answer === undefined && (context.sameUrineSample === true || facts.sameUrineSample === true)) answer = true;
    }
    return answer;
  }
  function normalizeUrateCreatinine(session) {
    const values = originals.get(session) || incoming(session), formula = selected(session, values), active = formula === "KM_Cr";
    window.ClcrUrateCreatinineUi?.ensureControls?.(document);
    const fields = Object.fromEntries(Object.entries(DEFAULTS).map(([id, fallback]) => [id, own(values, id) ? primitive(values[id]) : fallback]));
    const hasDedicated = Object.keys(DEFAULTS).some(id => own(values, id));
    const legacy = active && !hasDedicated && (!absent(values.U_UA) || !absent(values.Ucr));
    if (legacy) {
      if (own(values, "U_UA")) fields.URCR_uricAcid = primitive(values.U_UA);
      if (own(values, "Ucr")) fields.URCR_creatinine = primitive(values.Ucr);
    }
    const measured = legacy || ["URCR_uricAcid", "URCR_creatinine", "URCR_reportedValue"].some(id => !absent(values[id]));
    fields.URCR_specimen = specimenFor(session, values, active, measured);
    setControls(fields);
    const applicable = Object.fromEntries(Object.entries(fields).filter(([id]) => active || own(values, id) || document.getElementById(id)));
    const next = { ...(object(session.inputs) ? session.inputs : {}), ...applicable };
    for (const id of CONTEXT_IDS) if (own(values, id)) next[id] = values[id];
    const matched = capturedSameSample(session, values, active);
    if (matched !== undefined && ["boolean", "string"].includes(typeof matched)) next.URCR_sameUrineSample = matched;
    else delete next.URCR_sameUrineSample;
    if (active) { session.selectedFormula = "KM_Cr"; session.currentVersion = "spot"; next.currentVersion = "spot"; }
    // The legacy fields remain source evidence for undo/export. They never
    // seed this form merely because the doctor changes the selected formula.
    if (legacy) for (const id of ["U_UA", "Ucr"]) if (own(values, id)) next[id] = values[id];
    const aliases = legacy ? Object.fromEntries(["U_UA", "Ucr"].filter(id => own(values, id) && !absent(values[id])).map(id => [id, primitive(values[id])])) : null;
    const encodedAliases = aliases && Object.keys(aliases).length ? JSON.stringify(aliases)
      : own(values, "URCR_legacyAliases") ? metadataText(values.URCR_legacyAliases) : undefined;
    restoredAliases = aliasValues(encodedAliases) || {};
    if (encodedAliases !== undefined) next.URCR_legacyAliases = encodedAliases;
    else delete next.URCR_legacyAliases;
    session.inputs = next;
  }
  function clearUrateCreatinine() {
    window.ClcrUrateCreatinineUi?.ensureControls?.(document);
    setControls(DEFAULTS);
    const vault = window.__vildaClcrVersionValueVault;
    restoredAliases = {};
    if (object(vault)) { delete vault.URCR_sameUrineSample; delete vault.URCR_legacyAliases; }
  }
  function restoreClearedUrateCreatinine(event) {
    clearUrateCreatinine();
    if (event?.clcrClearedFormula !== "KM_Cr") return;
    const saved = event.clcrPreservedUrateCreatinineContext;
    if (!object(saved)) return;
    const fields = Object.fromEntries(CONTEXT_IDS.filter(id => own(saved, id) &&
      (typeof saved[id] === "string" || typeof saved[id] === "boolean" || typeof saved[id] === "number" && Number.isFinite(saved[id])))
      .map(id => [id, saved[id]]));
    Object.assign(fields, DEFAULTS);
    setControls(fields);
    const vault = object(window.__vildaClcrVersionValueVault) ? window.__vildaClcrVersionValueVault : (window.__vildaClcrVersionValueVault = {});
    Object.assign(vault, fields);
    setTimeout(() => { try { window.ClcrUiWorkflow?.refresh?.(); window.clcrUpdate?.(); } catch {} }, 0);
  }
  window.ClcrUrateCreatinineSession = Object.freeze({ DEFAULTS, CONTEXT_IDS, legacyAliasValues });
  window.ClcrUrateCreatinineUi?.ensureControls?.(document);
  const replaceBinding = (name, implementation) => {
    if (!Reflect.set(globalThis, name, implementation)) throw new Error("Nie można zainstalować adaptera sesji: " + name);
  };
  const priorPrepareUa = prepareUaSession;
  replaceBinding("prepareUaSession", function prepareUrateCreatinineSession(session) {
    const prepared = priorPrepareUa(session);
    if (!object(prepared)) return prepared;
    if (selected(prepared, incoming(prepared)) !== "KM_Cr") return prepared;
    return { ...prepared, currentVersion: "spot", selectedFormula: "KM_Cr",
      inputs: { ...(object(prepared.inputs) ? prepared.inputs : {}), currentVersion: "spot" },
      preservedInputs: object(prepared.preservedInputs) ? { ...prepared.preservedInputs } : prepared.preservedInputs };
  });
  const priorNormalizeCl24 = normalizeCl24SessionInputs;
  replaceBinding("normalizeCl24SessionInputs", function captureUrateCreatinineBeforeNormalization(session) { originals.set(session, incoming(session)); priorNormalizeCl24(session); });
  const priorNormalizeCa = normalizeCaDzmSessionInputs;
  replaceBinding("normalizeCaDzmSessionInputs", function normalizeUrateCreatinineAfterCa(session) { priorNormalizeCa(session); normalizeUrateCreatinine(session); });
  const priorClearCa = clearCaDzmInputContext;
  replaceBinding("clearCaDzmInputContext", function clearUrateCreatinineAfterCa() { priorClearCa(); clearUrateCreatinine(); });
  const priorRestoreCa = restoreClearedCaDzmContext;
  replaceBinding("restoreClearedCaDzmContext", function restoreUrateCreatinineAfterCa(event) { priorRestoreCa(event); restoreClearedUrateCreatinine(event); });
})();
/* KLIRENS-CA-CIT-SESSION: source tools/patch-klirens-ca-cit-session.mjs */
(function installCaCitSessionAdapter() {
  "use strict";
  const DEFAULTS = Object.freeze({ CACIT_inputMode: "concentration", CACIT_calcium: "", CACIT_calciumUnit: "mmol/L",
    CACIT_citrate: "", CACIT_citrateUnit: "mg/dL", CACIT_reportedValue: "", CACIT_reportedUnit: "mg/mg",
    CACIT_sameSpecimen: "assumed", CACIT_collectionProblem: "", CACIT_collectionHours: "", CACIT_durationKnown: "",
    CACIT_sampleType: "timed", CACIT_sampleSource: "assumed-current", CACIT_durationSource: "", CACIT_sourceContext: "" });
  const SAMPLE_IDS = Object.freeze(["CACIT_sameSpecimen", "CACIT_collectionProblem", "CACIT_collectionHours", "CACIT_durationKnown",
    "CACIT_sampleType", "CACIT_sampleSource", "CACIT_durationSource"]);
  const PATIENT_IDS = Object.freeze(["age", "ageMonths", "ageDays", "sex", "weight", "height", "newbornContext"]);
  const CONTEXT_IDS = Object.freeze([...PATIENT_IDS, ...SAMPLE_IDS]);
  const originals = new WeakMap();
  const patientEditBindings = new WeakSet();
  let restoredAliases = {};
  const object = value => value && typeof value === "object" && !Array.isArray(value);
  const own = (value, key) => Object.prototype.hasOwnProperty.call(value || {}, key);
  const absent = value => value == null || typeof value === "string" && !value.trim();
  const primitive = value => value == null ? "" : ["string", "number", "boolean"].includes(typeof value) ? String(value) : "";
  const incoming = session => ({ ...(object(session.preservedInputs) ? session.preservedInputs : {}), ...(object(session.inputs) ? session.inputs : {}) });
  const selected = (session, values) => session.selectedFormula || values.formulaPicker || "";
  function aliasValues(raw) {
    let value = raw;
    if (typeof value === "string") { try { value = JSON.parse(value); } catch { return null; } }
    if (!object(value) || !Object.keys(value).length || Object.keys(value).some(key => !["U_Ca", "U_Cit"].includes(key))) return null;
    const result = {};
    for (const [key, item] of Object.entries(value)) {
      if (!["string", "number"].includes(typeof item) || typeof item === "number" && !Number.isFinite(item)) return null;
      const text = primitive(item);
      if (!text.trim() || text.length > 512) return null;
      result[key] = text;
    }
    return result;
  }
  function metadataText(value) {
    if (typeof value === "string") return value;
    try { return JSON.stringify(value); } catch { return "[invalid metadata]"; }
  }
  function legacyAliasValues(doc = document) {
    if (doc.getElementById("formulaPicker")?.value !== "Ca_Cit") return {};
    const vault = window.__vildaClcrVersionValueVault;
    const captured = object(vault) && own(vault, "CACIT_legacyAliases") ? aliasValues(vault.CACIT_legacyAliases) : restoredAliases;
    return Object.freeze({ ...(captured || {}) });
  }
  function setControls(fields) {
    for (const [id, value] of Object.entries(fields)) {
      const control = document.getElementById(id);
      if (control) { if (control.type === "checkbox") control.checked = value === true || value === "true"; else control.value = primitive(value); }
    }
  }
  function sourceContexts(session, active, values) {
    const belongs = context => object(context) && !["sourceFormula", "sourceFormulaId", "formulaId"].some(key => own(context, key) && context[key] !== "Ca_Cit");
    const snapshots = [session.caCitSnapshot, session.context?.caCitSnapshot, session.sourceContext?.caCitSnapshot]
      .map(item => object(item?.snapshot) ? item.snapshot : item)
      .filter(item => object(item) && item.schema === "clcr-ca-cit" && item.version === 1 && item.sourceFormula === "Ca_Cit");
    const typed = [...snapshots.flatMap(item => [item.context, item.input]), session.context?.caCit, session.sourceContext?.caCit].filter(belongs);
    return active ? [values, ...typed, session.context, session.sourceContext].filter(belongs) : typed;
  }
  function sourceMetadata(session, values, active) {
    if (!active) return own(values, "CACIT_sourceContext") ? metadataText(values.CACIT_sourceContext) : "";
    const prior = own(values, "CACIT_sourceContext") ? values.CACIT_sourceContext : "";
    const snapshots = [session.caCitSnapshot, session.context?.caCitSnapshot, session.sourceContext?.caCitSnapshot]
      .map(item => object(item?.snapshot) ? item.snapshot : item)
      .filter(item => object(item) && item.schema === "clcr-ca-cit" && item.version === 1 && item.sourceFormula === "Ca_Cit");
    const belongs = item => object(item) && !["sourceFormula", "sourceFormulaId", "formulaId"].some(key => own(item, key) && item[key] !== "Ca_Cit");
    const keys = ["knownFacts", "confounders", "concentrationSameSpecimen", "sameSpecimen", "sameUrineSample", "reportedSameSpecimen", "CACIT_reportedSameSpecimen", "collectionProblem",
      "collectionHours", "durationHours", "hours", "durationKnown", "sampleType", "specimen", "sampleSource", "durationSource"];
    const inputFacts = Object.fromEntries(keys.filter(key => own(values, key)).map(key => [key, values[key]]));
    const contexts = [Object.keys(inputFacts).length ? inputFacts : null, ...snapshots.map(item => item.context), session.context, session.sourceContext].filter(belongs);
    let previous = prior;
    if (typeof previous === "string") { try { previous = JSON.parse(previous); } catch { previous = null; } }
    if (!contexts.length && !(object(previous) && previous.version === 1 && Array.isArray(previous.contexts))) return absent(prior) ? "" : metadataText(prior);
    const reusable = object(previous) && previous.version === 1 && Array.isArray(previous.contexts), seen = new Set();
    const sorted = item => Array.isArray(item) ? item.map(sorted) : object(item) ? Object.fromEntries(Object.keys(item).sort().map(key => [key, sorted(item[key])])) : item;
    const combined = [...(reusable ? previous.contexts : []), ...contexts].filter(item => {
      const key = metadataText(sorted(item)); if (seen.has(key)) return false; seen.add(key); return true;
    });
    const metadata = { ...(reusable ? previous : { version: 1 }), contexts: combined,
      ...(!reusable && !absent(prior) ? { unreadableSourceContext: metadataText(prior) } : {}) };
    const fallback = object(metadata.patientFallback) ? { ...metadata.patientFallback } : {}, source = snapshots[0]?.context;
    for (const [group, ids] of [["age", ["age", "ageMonths", "ageDays"]], ["sex", ["sex"]]]) {
      if (object(fallback[group]) && ids.some(id => primitive(values[id]) !== primitive(fallback[group].fields?.[id]))) delete fallback[group];
      if (fallback[group] || ids.some(id => own(values, id)) || !object(source)) continue;
      if (group === "age" && typeof source.ageYears === "number" && Number.isFinite(source.ageYears)) {
        fallback.age = { fields: Object.fromEntries(ids.map(id => [id, ""])),
          context: Object.fromEntries(["ageYears", "ageYearsRaw", "ageExact", "agePrecision", "ageInterval"].filter(key => own(source, key)).map(key => [key, source[key]])) };
      } else if (group === "sex" && ["M", "F", "male", "female"].includes(source.sex)) fallback.sex = { fields: { sex: "" }, context: { sex: source.sex } };
    }
    if (Object.keys(fallback).length) metadata.patientFallback = fallback; else delete metadata.patientFallback;
    return metadataText(metadata);
  }
  function readContext(doc = document) {
    const vault = window.__vildaClcrVersionValueVault;
    const raw = doc.getElementById("CACIT_sourceContext")?.value ?? (object(vault) ? vault.CACIT_sourceContext : "");
    let metadata = raw;
    if (typeof metadata === "string") { try { metadata = metadata.trim() ? JSON.parse(metadata) : null; } catch { metadata = null; } }
    const contexts = object(metadata) && metadata.version === 1 && Array.isArray(metadata.contexts) ? metadata.contexts.filter(object) : [];
    const entries = new Map(), confounders = [], result = {};
    const adverseFalse = ["collectionStartVoidDiscarded", "collectionFinalVoidIncluded", "collectionNoMissedVoids", "collectionNoSpillage", "collectionNoExtraVoids", "collectionStorageFollowed"];
    const material = contexts.flatMap(context => [context, context.caCit,
      (object(context.caCitSnapshot?.snapshot) ? context.caCitSnapshot.snapshot : context.caCitSnapshot)?.context].filter(object));
    for (const context of material) {
      if (object(context.knownFacts)) for (const [key, value] of Object.entries(context.knownFacts)) {
        if (!entries.has(key) || adverseFalse.includes(key) && value === false || ["Cl24CollectionProblem", "knownIncomplete"].includes(key) && value === true) entries.set(key, value);
      }
      if (context.collectionProblem === true || context.collectionProblem === "true") result.collectionProblem = true;
      if (context.knownIncomplete === true) entries.set("knownIncomplete", true);
      const paired = context.CACIT_reportedSameSpecimen ?? context.reportedSameSpecimen;
      if (paired !== undefined && (result.reportedSameSpecimen === undefined || [false, "false", "no", "different"].includes(paired))) result.reportedSameSpecimen = paired;
      if (Array.isArray(context.confounders)) confounders.push(...context.confounders);
    }
    if (contexts.length) entries.set("importedMaterialContext", metadata);
    else if (!absent(raw)) entries.set("unreadableMaterialContext", primitive(raw));
    if (object(metadata) && own(metadata, "unreadableSourceContext")) entries.set("unreadableMaterialContext", metadata.unreadableSourceContext);
    const basis = doc.getElementById("CACIT_reportingEntity")?.value ?? (object(vault) ? vault.CACIT_reportingEntity : "");
    if (basis === "citric_acid") entries.set("legacyCitrateReportingBasis", "citric-acid");
    const fallback = object(metadata?.patientFallback) ? metadata.patientFallback : {};
    for (const group of ["age", "sex"]) if (object(fallback[group]) && object(fallback[group].fields) && object(fallback[group].context) &&
      Object.entries(fallback[group].fields).every(([id, value]) => primitive(doc.getElementById(id)?.value) === primitive(value))) Object.assign(result, fallback[group].context);
    return { ...result, knownFacts: Object.fromEntries(entries), ...(confounders.length ? { confounders } : {}) };
  }
  function bindPatientEdits() {
    for (const id of ["age", "ageMonths", "ageDays", "sex"]) {
      const control = document.getElementById(id);
      if (!control || patientEditBindings.has(control)) continue;
      const invalidate = event => {
        if (event?.isTrusted !== true) return;
        const carrier = document.getElementById("CACIT_sourceContext"), vault = window.__vildaClcrVersionValueVault;
        const raw = carrier?.value ?? (object(vault) ? vault.CACIT_sourceContext : "");
        let metadata; try { metadata = typeof raw === "string" ? JSON.parse(raw) : raw; } catch { return; }
        if (!object(metadata?.patientFallback)) return;
        delete metadata.patientFallback[id === "sex" ? "sex" : "age"];
        if (!Object.keys(metadata.patientFallback).length) delete metadata.patientFallback;
        const text = metadataText(metadata); if (carrier) carrier.value = text; if (object(vault)) vault.CACIT_sourceContext = text;
      };
      control.addEventListener("input", invalidate); control.addEventListener("change", invalidate); patientEditBindings.add(control);
    }
  }
  function sampleFacts(session, values, active) {
    const fields = {}, aliases = {
      CACIT_sameSpecimen: ["concentrationSameSpecimen", "sameSpecimen", "sameUrineSample"],
      CACIT_collectionProblem: ["collectionProblem"], CACIT_collectionHours: ["collectionHours", "durationHours", "hours"],
      CACIT_durationKnown: ["durationKnown"], CACIT_sampleType: ["sampleType", "specimen"],
      CACIT_sampleSource: ["sampleSource"], CACIT_durationSource: ["durationSource"]
    };
    for (const id of SAMPLE_IDS) {
      // An explicit blank remains unknown rather than reviving an older fact.
      if (own(values, id)) { fields[id] = primitive(values[id]); continue; }
      for (const context of sourceContexts(session, active, values)) {
        const facts = object(context.knownFacts) ? context.knownFacts : {};
        const source = [context, facts, object(context.clock) ? context.clock : {}]
          .find(item => own(item, id) || aliases[id].some(key => own(item, key)));
        if (!source) continue;
        const key = own(source, id) ? id : aliases[id].find(key => own(source, key));
        fields[id] = primitive(source[key]); break;
      }
    }
    if (active && !own(fields, "CACIT_collectionProblem") && (values.Cl24CollectionProblem === true || values.Cl24CollectionProblem === "true" ||
      ["collectionStartVoidDiscarded", "collectionFinalVoidIncluded", "collectionNoMissedVoids", "collectionNoSpillage", "collectionNoExtraVoids", "collectionStorageFollowed"].some(id => values["ui_" + id + "_answer"] === "no"))) fields.CACIT_collectionProblem = "true";
    if (!own(fields, "CACIT_collectionProblem") && sourceContexts(session, active, values).some(context => {
      const facts = object(context.knownFacts) ? context.knownFacts : {};
      return facts.Cl24CollectionProblem === true || facts.knownIncomplete === true ||
        ["collectionStartVoidDiscarded", "collectionFinalVoidIncluded", "collectionNoMissedVoids", "collectionNoSpillage", "collectionNoExtraVoids", "collectionStorageFollowed"].some(id => facts[id] === false);
    })) fields.CACIT_collectionProblem = "true";
    if (active && !own(fields, "CACIT_collectionHours") && !absent(values.Cl24DurationHours) &&
      (absent(values.Cl24DurationSource) || ["hours", "captured", "legacy-dates", "invalid"].includes(values.Cl24DurationSource))) {
      fields.CACIT_collectionHours = primitive(values.Cl24DurationHours);
      fields.CACIT_durationKnown = "true"; fields.CACIT_durationSource = "captured";
    }
    return fields;
  }
  function normalizeCaCit(session) {
    const values = originals.get(session) || incoming(session), active = selected(session, values) === "Ca_Cit";
    window.ClcrCaCitUi?.ensureControls?.(document);
    const fields = Object.fromEntries(Object.entries(DEFAULTS).map(([id, fallback]) => [id, own(values, id) ? primitive(values[id]) : fallback]));
    const hasDedicated = Object.keys(values).some(id => id.startsWith("CACIT_"));
    const legacy = active && !hasDedicated && (!absent(values.U_Ca) || !absent(values.U_Cit));
    const historicalMeasurement = active && (legacy || !absent(values.CACIT_calcium) || !absent(values.CACIT_citrate) || !absent(values.CACIT_reportedValue));
    if (legacy) {
      if (own(values, "U_Ca")) fields.CACIT_calcium = primitive(values.U_Ca);
      if (own(values, "U_Cit")) fields.CACIT_citrate = primitive(values.U_Cit);
    }
    const facts = sampleFacts(session, values, active);
    if (historicalMeasurement) {
      // The former DZM menu location does not establish this sample or clock.
      if (!own(facts, "CACIT_sampleType")) fields.CACIT_sampleType = "unknown";
      if (!own(facts, "CACIT_sampleSource")) fields.CACIT_sampleSource = "historical-missing";
      if (!own(facts, "CACIT_collectionHours") && !own(facts, "CACIT_durationKnown")) fields.CACIT_durationKnown = "false";
      if (!own(facts, "CACIT_collectionHours") && !own(facts, "CACIT_durationSource")) fields.CACIT_durationSource = "historical-missing";
    }
    Object.assign(fields, facts);
    fields.CACIT_sourceContext = sourceMetadata(session, values, active);
    bindPatientEdits();
    if (fields.CACIT_inputMode === "direct") fields.CACIT_inputMode = "reported";
    const unitAliases = { "g/g": "mg/mg", "mol/mol": "mmol/mmol" }, originalUnit = fields.CACIT_reportedUnit;
    fields.CACIT_reportedUnit = unitAliases[originalUnit] || originalUnit;
    setControls(fields);
    const applicable = Object.fromEntries(Object.entries(fields).filter(([id]) => active || own(values, id) || document.getElementById(id)));
    const next = { ...(object(session.inputs) ? session.inputs : {}), ...applicable };
    for (const id of PATIENT_IDS) if (own(values, id)) next[id] = values[id];
    if (active) {
      session.selectedFormula = "Ca_Cit";
      for (const id of PATIENT_IDS) if (!own(values, id)) next[id] = "";
    }
    if (own(values, "CACIT_reportedUnitOriginal")) next.CACIT_reportedUnitOriginal = values.CACIT_reportedUnitOriginal;
    else if (unitAliases[originalUnit]) next.CACIT_reportedUnitOriginal = originalUnit;
    if (own(values, "CACIT_reportingEntity")) next.CACIT_reportingEntity = values.CACIT_reportingEntity;
    else if (legacy) next.CACIT_reportingEntity = "citric_acid";
    const aliases = legacy ? Object.fromEntries(["U_Ca", "U_Cit"].filter(id => own(values, id) && !absent(values[id])).map(id => [id, primitive(values[id])])) : null;
    const encoded = aliases && Object.keys(aliases).length ? JSON.stringify(aliases) : own(values, "CACIT_legacyAliases") ? metadataText(values.CACIT_legacyAliases) : undefined;
    restoredAliases = aliasValues(encoded) || {};
    if (encoded !== undefined) next.CACIT_legacyAliases = encoded; else delete next.CACIT_legacyAliases;
    if (legacy) for (const id of ["U_Ca", "U_Cit"]) if (own(values, id)) next[id] = values[id];
    session.inputs = next;
  }
  function clearCaCit() {
    window.ClcrCaCitUi?.ensureControls?.(document); setControls(DEFAULTS); restoredAliases = {};
    const vault = window.__vildaClcrVersionValueVault;
    if (object(vault)) for (const id of Object.keys(vault)) if (id.startsWith("CACIT_")) delete vault[id];
  }
  function restoreClearedCaCit(event) {
    clearCaCit();
    if (event?.clcrClearedFormula !== "Ca_Cit") return;
    const saved = event.clcrPreservedCaCitContext;
    const fields = { ...DEFAULTS, ...Object.fromEntries(PATIENT_IDS.filter(id => own(saved, id) &&
      (typeof saved[id] === "string" || typeof saved[id] === "boolean" || typeof saved[id] === "number" && Number.isFinite(saved[id])))
      .map(id => [id, saved[id]])) };
    setControls(fields);
    const vault = object(window.__vildaClcrVersionValueVault) ? window.__vildaClcrVersionValueVault : (window.__vildaClcrVersionValueVault = {});
    Object.assign(vault, fields);
    setTimeout(() => { try { window.ClcrUiWorkflow?.refresh?.(); window.clcrUpdate?.(); } catch {} }, 0);
  }
  window.ClcrCaCitSession = Object.freeze({ DEFAULTS, CONTEXT_IDS, legacyAliasValues, readContext, clear: clearCaCit });
  window.ClcrCaCitUi?.ensureControls?.(document);
  bindPatientEdits();
  const replace = (name, implementation) => { if (!Reflect.set(globalThis, name, implementation)) throw new Error("Nie można zainstalować adaptera sesji: " + name); };
  const priorPrepare = prepareUaSession;
  replace("prepareUaSession", function prepareCaCitSession(session) {
    const prepared = priorPrepare(session);
    if (!object(prepared) || selected(prepared, incoming(prepared)) !== "Ca_Cit") return prepared;
    return { ...prepared, selectedFormula: "Ca_Cit", inputs: { ...(object(prepared.inputs) ? prepared.inputs : {}) },
      preservedInputs: object(prepared.preservedInputs) ? { ...prepared.preservedInputs } : prepared.preservedInputs };
  });
  const priorNormalize = normalizeCl24SessionInputs;
  replace("normalizeCl24SessionInputs", function captureCaCitBeforeNormalization(session) { originals.set(session, incoming(session)); priorNormalize(session); });
  const priorCa = normalizeCaDzmSessionInputs;
  replace("normalizeCaDzmSessionInputs", function normalizeCaCitAfterCa(session) { priorCa(session); normalizeCaCit(session); });
  const priorClear = clearCaDzmInputContext;
  replace("clearCaDzmInputContext", function clearCaCitAfterCa() { priorClear(); clearCaCit(); });
  const priorRestore = restoreClearedCaDzmContext;
  replace("restoreClearedCaDzmContext", function restoreCaCitAfterCa(event) { priorRestore(event); restoreClearedCaCit(event); });
})();
(function(){const b="vildaClcrSessionV1";installPhDzmSessionAdapter();installKtvSessionAdapter();
// Clearing calculator context also invalidates any older deferred producer.
let clcrWriterGeneration = 0;
function y(){try{if(typeof window<"u"&&window.VildaPersistence)return window.VildaPersistence}catch{}return null}function z(){try{const e=y();return e&&typeof e.isAutosaveSuppressed=="function"&&e.isAutosaveSuppressed()?!0:typeof window>"u"?!1:!!window.__vildaPersistRestoring||Number(window.__vildaPersistPauseUntil||0)>Date.now()}catch{return!1}}function h(){try{window.ClcrUaUi?.ensureControls?.(document)}catch{}const e=document.getElementById("clcrForm");try{window.ClcrMgDzmUi?.ensureControls?.(document)}catch{}try{window.ClcrPo4DzmUi?.ensureControls?.(document)}catch{}try{window.ClcrProteinDzmUi?.ensureControls?.(document)}catch{}try{window.ClcrSodiumDzmUi?.ensureControls?.(document)}catch{}try{window.ClcrPotassiumDzmUi?.ensureControls?.(document)}catch{}try{window.ClcrUrateCreatinineUi?.ensureControls?.(document)}catch{}try{window.ClcrCacrDzmUi?.ensureControls?.(document)}catch{}try{window.ClcrMagnesiumCalciumUi?.ensureControls?.(document)}catch{}try{window.ClcrPhosphorusCreatinineUi?.ensureControls?.(document)}catch{}try{window.ClcrOxDzmUi?.ensureControls?.(document)}catch{}try{window.ClcrCitDzmUi?.ensureControls?.(document)}catch{}try{window.ClcrCaCitUi?.ensureControls?.(document)}catch{}if(!e)return[];try{return Array.from(e.querySelectorAll("input, select, textarea"))}catch{return Array.from(e.elements||[])}}function _(e){if(!e||e.dataset&&e.dataset.clcrDerivedControl==="true")return"";const t=String(e.type||"").toLowerCase();return t==="button"||t==="submit"||t==="reset"||t==="file"?"":e.id||e.name||""}function j(){try{const e=document.querySelector(".version-option.selected[data-version]");if(e&&e.dataset&&e.dataset.version)return String(e.dataset.version)}catch{}try{if(typeof window<"u"&&window.currentVersion)return String(window.currentVersion)}catch{}return""}function k(e){if(!e)return null;const t=String(e.type||"").toLowerCase();return t==="checkbox"?!!e.checked:t==="radio"?e.checked?e.value:void 0:e.value==null?"":String(e.value)}function v(e,t){if(!e)return;const r=String(e.type||"").toLowerCase();r==="checkbox"?e.checked=!!t:r==="radio"?e.checked=String(e.value)===String(t)||t===!0:e.value=t==null?"":String(t)}function V(e,t){return!!e&&Object.prototype.hasOwnProperty.call(e,t)}function F(e){return e==null||typeof e=="string"&&e.trim()===""}function p(){try{return typeof window>"u"?{}:((!window.__vildaClcrVersionValueVault||typeof window.__vildaClcrVersionValueVault!="object")&&(window.__vildaClcrVersionValueVault={}),window.__vildaClcrVersionValueVault)}catch{return{}}}function q(){try{const e=p();return Object.keys(e).length>0}catch{return!1}}function C(){try{return!!(window.__vildaClcrPreserveVersionValues||q())}catch{return!1}}function P(e){try{let t=e;const r=document;for(;t&&t!==r;){if(t.style&&t.style.display==="none"||t.hidden)return!1;t=t.parentElement||t.parentNode}}catch{}return!0}function H(e,t){const r=t&&typeof t=="object"?t:{},n=e&&typeof e=="object"?e:{};try{typeof window<"u"&&(window.__vildaClcrVersionValueVault={})}catch{}const o=p();Object.keys(n).forEach(i=>{!i||i==="currentVersion"||(o[i]=n[i])});try{window.__vildaClcrPreserveVersionValues=r.preserve!==!1}catch{}return o}function S(){
  clcrWriterGeneration += 1;
  if(a._timer){try{clearTimeout(a._timer)}catch{}a._timer=null}
  try{typeof window<"u"&&(window.__vildaClcrVersionValueVault={},window.__vildaClcrPreserveVersionValues=!1)}catch{}
  return!0
}function g(e){const t=e&&typeof e=="object"?e:{};try{if(!t.force&&window.__vildaPersistRestoring)return null}catch{}if(!t.force&&!C())return null;const r=p();h().forEach(n=>{const o=_(n);if(!o||o==="currentVersion")return;const i=k(n);if(i===void 0)return;const u=P(n),c=F(i);!u&&c&&V(r,o)||!u&&c&&!V(r,o)||(r[o]=i)});try{window.__vildaClcrPreserveVersionValues=!0}catch{}return r}function N(e){const t=e&&typeof e=="object"?e:{};if(!C())return!1;const r=p();let n=!1;return h().forEach(o=>{const i=_(o);!i||!V(r,i)||t.visibleOnly!==!1&&!P(o)||(v(o,r[i]),n=!0)}),n}function J(e){!e||typeof e.dispatchEvent!="function"||["input","change"].forEach(t=>{try{e.dispatchEvent(new Event(t,{bubbles:!0}))}catch{}})}function m(e){const t=document.getElementById(e);if(!t||!t.children)return[];const r=[];return Array.from(t.children).forEach(n=>{const o=(n.textContent||"").trim().replace(/\u00A0/g," ");if(!o)return;const i=n.classList.contains("out-of-range")||n.classList.contains("warn-orange")||n.classList.contains("warn-yellow");r.push({text:o,isOut:i})}),r}function I(){if(!document.getElementById("clcrForm"))return null;const t=j(),r=(document.getElementById("formulaPicker")||{}).value||"";if(C())try{g({reason:"build-snapshot"})}catch{}const n=p(),o={version:2,legacyVersion:1,source:"kalkulator-klirens.html",savedAtISO:new Date().toISOString(),currentVersion:t,selectedFormula:r,preserveAcrossVersions:!!C(),preservedInputs:Object.assign({},n),inputs:{},summary:{clcr:m("clcrInfo"),elec:m("elecInfo"),stone:m("stoneInfo"),ktv:[].concat(m("ktvResult")).concat(m("ektvResult"))}};return Object.keys(n||{}).forEach(i=>{!i||i==="currentVersion"||(o.inputs[i]=n[i])}),h().forEach(i=>{const u=_(i);if(!u)return;const c=k(i);if(c===void 0)return;const d=P(i),w=F(c);(d||!w||!V(o.inputs,u))&&(o.inputs[u]=c)}),o.inputs.currentVersion=t,o.inputs.formulaPicker=r,o.inputs=window.ClcrCollectionDuration?.normalizeCapturedInputs?.(o.inputs)||o.inputs,o}
// Action-boundary capture reads existing controls and a detached vault copy.
// Unlike the ordinary save builder it never mounts controls, initializes the
// version vault, persists a session or changes the preservation/restoring flags.
function cloneCurrentSessionValueReadOnly(value, seen = new Map()) {
  if (!value || typeof value !== "object") return value;
  if (seen.has(value)) return seen.get(value);
  const copy = Array.isArray(value) ? [] : {};
  seen.set(value, copy);
  for (const key of Object.keys(value)) Object.defineProperty(copy, key, {
    value: cloneCurrentSessionValueReadOnly(value[key], seen),
    enumerable: true, configurable: true, writable: true,
  });
  return copy;
}
function captureCurrentSessionReadOnly() {
  try {
    const form = document.getElementById("clcrForm");
    if (!form) return null;
    let controls;
    try {
      controls = typeof form.querySelectorAll === "function"
        ? Array.from(form.querySelectorAll("input, select, textarea"))
        : Array.from(form.elements);
    } catch {
      if (!form.elements) throw new Error("Current calculator controls are unavailable");
      controls = Array.from(form.elements);
    }
    const picker = document.getElementById("formulaPicker");
    const normalize = window.ClcrCollectionDuration?.normalizeCapturedInputs;
    if (!controls.length || !picker || typeof normalize !== "function") {
      throw new Error("Current calculator form is not ready");
    }
    const version = j(), formula = picker.value || "";
    const original = window.__vildaClcrVersionValueVault;
    const vault = original && typeof original === "object" ? cloneCurrentSessionValueReadOnly(original) : {};
    const preserve = !!(window.__vildaClcrPreserveVersionValues || Object.keys(vault).length);
    if (preserve && !window.__vildaPersistRestoring) controls.forEach(control => {
      const key = _(control);
      if (!key || key === "currentVersion") return;
      const value = k(control);
      if (value === undefined) return;
      // These are the ordinary g() rules, applied only to this local copy:
      // a hidden blank never overwrites a preserved value or creates one.
      if (P(control) || !F(value)) vault[key] = value;
    });
    const session = {
      version: 2, legacyVersion: 1, source: "kalkulator-klirens.html", savedAtISO: new Date().toISOString(),
      currentVersion: version, selectedFormula: formula, preserveAcrossVersions: preserve,
      preservedInputs: Object.assign({}, vault), inputs: {},
      summary: { clcr: m("clcrInfo"), elec: m("elecInfo"), stone: m("stoneInfo"), ktv: [].concat(m("ktvResult")).concat(m("ektvResult")) },
    };
    Object.keys(vault).forEach(key => { if (key && key !== "currentVersion") session.inputs[key] = vault[key]; });
    controls.forEach(control => {
      const key = _(control);
      if (!key) return;
      const value = k(control);
      if (value !== undefined && (P(control) || !F(value) || !V(session.inputs, key))) session.inputs[key] = value;
    });
    session.inputs.currentVersion = version;
    session.inputs.formulaPicker = formula;
    session.inputs = normalize(session.inputs);
    return session;
  } catch {
    const error = new Error("Current calculator session is unavailable");
    error.code = "CLCR_CURRENT_SESSION_UNAVAILABLE";
    throw error;
  }
}

// A delayed save belongs to the activation and visit that scheduled it.
// Check before I(): collecting a session can also mutate the version vault.
function clcrCanWriteLegacy() {
  try {
    const panel = window.VildaPanelPacjent;
    if (panel && typeof panel.canWriteSession === "function") return !!panel.canWriteSession();
    return !(panel && typeof panel.nieaktualny === "function" && panel.nieaktualny());
  } catch { return false; }
}
function captureClcrWriter() {
  try {
    const panel = window.VildaPanelPacjent;
    if (panel && typeof panel.captureWriteAuthority === "function" && typeof panel.isWriteAuthorityCurrent === "function") {
      const ticket = panel.captureWriteAuthority();
      return ticket ? { panel, ticket, generation: clcrWriterGeneration } : null;
    }
    return clcrCanWriteLegacy() ? { panel: null, generation: clcrWriterGeneration } : null;
  } catch { return null; }
}
function isClcrWriterCurrent(owner) {
  try {
    if (!owner || owner.generation !== clcrWriterGeneration) return false;
    return owner.panel
      ? owner.panel === window.VildaPanelPacjent && !!owner.panel.isWriteAuthorityCurrent(owner.ticket)
      : clcrCanWriteLegacy();
  } catch { return false; }
}
// P-POWROT-SZKIC: the main draft holds this copy with its time of storing. Storing
// the same form again (a tab hidden and then discarded) must not separate the two.
function sameStoredSession(snapshot, adapter) {
  try {
    const stored = adapter?.readClcrSession?.();
    const facts = session => JSON.stringify({ ...session, savedAtISO: null });
    return !!stored && !!stored.savedAtISO && facts(stored) === facts(snapshot);
  } catch { return false; }
}
// Until the page has its draft back, an untouched form is blank or half restored.
// Leaving the page then must not store it over the values it was to show.
let formEdited = false;
function formAwaitsRestore() {
  try {
    const state = window.VildaDataImportExport?.getInitialMainSessionRestoreState;
    return !formEdited && typeof state === "function" && state() === null
      && y().readClcrSession({ fieldsOnly: true }) !== null;
  } catch { return false; }
}
function f(e, queuedOwner) {
  const owner = queuedOwner === undefined ? captureClcrWriter() : queuedOwner;
  if (!isClcrWriterCurrent(owner) || !(e && typeof e === "object" ? e : {}).force && z()) return false;
  const snapshot = I();
  if (!snapshot || !isClcrWriterCurrent(owner)) return false;
  const adapter = y();
  if (sameStoredSession(snapshot, adapter)) return true;
  if (adapter && typeof adapter.writeClcrSession === "function") return !!adapter.writeClcrSession(snapshot);
  try {
    if (typeof window < "u" && window.sessionStorage) {
      window.sessionStorage.setItem(b, JSON.stringify(snapshot));
      return true;
    }
  } catch {}
  return false;
}
function L(e){const t=e&&typeof e=="object"?e:{};try{const r=document.getElementById("prevClcrCard");r&&r.parentNode&&r.parentNode.removeChild(r);const n=document.getElementById("clcrForm");n&&n.classList.remove("has-prev-clcr");const o=document.getElementById("prevClcrPlaceholder");o&&(o.style.display=t.showPlaceholder===!0?"flex":"none"),typeof window.setupPrevClcrCardHeight=="function"&&window.setupPrevClcrCardHeight();try{window.dispatchEvent(new Event("resize"))}catch{}}catch{}}function x(){const e=y();if(e&&typeof e.readClcrSession=="function")return prepareUaSession(e.readClcrSession());try{if(typeof window<"u"&&window.sessionStorage){const t=window.sessionStorage.getItem(b);return t?prepareUaSession(JSON.parse(t)):null}}catch{}return null}function U(e){if(!e||typeof e!="object")return null;e=prepareTmpGfrSession(e);const t=e.inputs&&typeof e.inputs=="object"?e.inputs:e.preservedInputs&&typeof e.preservedInputs=="object"&&(e.selectedFormula==="FENa_spot"||e.preservedInputs.formulaPicker==="FENa_spot"||e.selectedFormula==="FEK_spot"||e.preservedInputs.formulaPicker==="FEK_spot"||e.selectedFormula==="FECl_spot"||e.preservedInputs.formulaPicker==="FECl_spot"||e.selectedFormula==="FEHCO3_spot"||e.preservedInputs.formulaPicker==="FEHCO3_spot"||e.selectedFormula==="AGu_spot"||e.preservedInputs.formulaPicker==="AGu_spot"||e.selectedFormula==="Ca_mgkg"||e.preservedInputs.formulaPicker==="Ca_mgkg"||e.selectedFormula==="CitCr_spot"||e.preservedInputs.formulaPicker==="CitCr_spot"||Object.prototype.hasOwnProperty.call(e.preservedInputs,"Cit_Cr_spot")||Object.prototype.hasOwnProperty.call(e.preservedInputs,"CitCr_reported"))?{}:null;if(!t)return null;const r=e.currentVersion||t.currentVersion||e.calculatorVersion||"",n=e.selectedFormula||t.formulaPicker||t.formula||(["FENa_spot","FEK_spot","FECl_spot","FEHCO3_spot","AGu_spot"].includes((e.preservedInputs||{}).formulaPicker)?e.preservedInputs.formulaPicker:"");return Object.assign({},e,{currentVersion:r,selectedFormula:n,inputs:t})}function M(e){const t={basic:!0,advanced:!0,spot:!0,pro:!0},r=e&&e.currentVersion?String(e.currentVersion):"";if(t[r])return r;const n=e&&e.selectedFormula?String(e.selectedFormula):"";if(n&&Array.isArray(window.FORMULAS))try{const o=window.FORMULAS.find(i=>i&&i.id===n&&i.version);if(o&&t[String(o.version)])return String(o.version)}catch{}try{if(e&&e.inputs&&e.inputs.ktvToggle===!0)return"pro"}catch{}return j()}
// The name can be missing from the shared root: it is deleted when the browser tab is
// hidden while this frame is still locked. The saved name control then stays, and
// vilda_persist_runtime.js fills the field from it for a signed-in account. Use the same
// source here, so that this restore does not blank the name with the own copy.
function sharedFullName(shared) {
  const own = (values, key) => Object.prototype.hasOwnProperty.call(values, key);
  if (own(shared, "name")) return shared.name;
  if (window.VildaVault?.isUnlocked?.() !== true) return null;
  const saved = shared._vildaPersist?.byId || {};
  return own(saved, "fullName") ? saved.fullName : saved.name;
}
// P-KLIRENS-NOWSZE-DANE: which person and measurement fields the shell restore takes
// from the newer common draft. An equal value keeps the text typed here ("90,0", an
// unfilled month), so that a saved result still matches the form.
function newerPersonValues(session, person) {
  const saved = { ...(session.preservedInputs || {}), ...(session.inputs || {}) }, values = {};
  const text = value => String(value ?? "").trim().replace(/\s+/g, " ");
  for (const [key, next] of Object.entries(person)) {
    const before = text(saved[key]), after = text(next);
    const emptyMonths = key === "ageMonths" && before === "" && Number(after) === 0 && text(person.age) !== "";
    const equal = before === after || emptyMonths || !["fullName", "sex"].includes(key)
      && before !== "" && after !== "" && Number(before.replace(",", ".")) === Number(after);
    values[key] = equal && saved[key] != null ? String(saved[key]) : String(next);
    // Completed days of life belong to the age they were entered for.
    if (!equal && (key === "age" || key === "ageMonths") && text(saved.ageDays) !== "") values.ageDays = "";
  }
  return values;
}
function E(e,t){e=prepareUaSession(e);const r=t&&typeof t=="object"?t:{},n=U(preparePhSession(e));if(!n)return!1;normalizePhSessionInputs(n);normalizeCrCysConfirmation(n);normalizeCl24SessionInputs(n);normalizeAcrSessionInputs(n);normalizePcrSessionInputs(n);normalizeCacrSessionInputs(n);normalizeOxcrSessionInputs(n);normalizeCitcrSessionInputs(n);normalizeTmpGfrSessionInputs(n);normalizeFeclSessionInputs(n);normalizeFehco3SessionInputs(n);normalizeFenaSessionInputs(n);normalizeFekSessionInputs(n);normalizeUagSessionInputs(n);const o=(normalizeUaSessionInputs(n),document.getElementById("clcrForm"));normalizeCaDzmSessionInputs(n);if(!o)return!1;let i=!1,u=0;try{i=!!window.__vildaPersistRestoring,u=Number(window.__vildaPersistPauseUntil||0),window.__vildaPersistRestoring=!0,window.__vildaPersistPauseUntil=Math.max(u,Date.now()+800)}catch{}try{clearMissingCl24ProtocolAnswers(n);const c={};let d=null;if(r.source==="autosave")try{const s=y(),l=s&&typeof s.readShared=="function"?s.readShared({ensurePersist:!1})||{}:{},Y={fullName:"name",age:"age",ageMonths:"ageMonths",weight:"weight",height:"height",sex:"sex"};d={},Object.keys(Y).forEach(R=>{const A=R==="fullName"?sharedFullName(l):l[Y[R]];A!=null&&String(A).trim()!==""&&(c[R]=!0,d[R]=String(A))}),Object.keys(d).length||(d=null)}catch{}
  // P-KLIRENS-INNA-OSOBA: a draft without the measurement fields was cleared on Start.
  if ((r.workingPerson || r.source === "json-restore") && !Object.hasOwn(n.inputs, "Scr")) o.reset?.();
  if (r.workingPerson) { d = newerPersonValues(n, r.workingPerson); Object.keys(d).forEach(key => { c[key] = true; }); }
  // A restored working form keeps its person for the question about the specimen; a loaded record starts anew.
  window.ClcrVisitSave?.noteSpecimenPerson?.(r.source === "autosave" || r.workingPerson ? { ...(n.preservedInputs || {}), ...n.inputs } : null);
  if(Object.prototype.hasOwnProperty.call(n.inputs,"samePatientMode")){const s=document.getElementById("samePatientMode");s&&v(s,n.inputs.samePatientMode)}try{const s=Object.assign({},n.preservedInputs||{},n.inputs||{});Object.keys(c).forEach(l=>{delete s[l]}),H(s,{preserve:r.preserveAcrossVersions!==!1})}catch{}const w=M(n);if(w&&typeof window.setVersion=="function")try{window.setVersion(w)}catch{}else if(w&&typeof window.applyVersion=="function")try{window.applyVersion(w)}catch{}if(Object.keys(n.inputs).forEach(s=>{if(s==="currentVersion"||c[s])return;const l=document.getElementById(s)||(o.elements&&typeof o.elements.namedItem=="function"?o.elements.namedItem(s):null);l&&(v(l,n.inputs[s]),r.dispatchEvents&&J(l))}),d&&Object.keys(d).forEach(s=>{const l=document.getElementById(s);l&&v(l,d[s])}),n.selectedFormula){const s=document.getElementById("formulaPicker");s&&(s.value=String(n.selectedFormula))}try{const s=window.ClcrUiWorkflow;s&&typeof s.refresh=="function"?s.refresh():s&&typeof s.restore=="function"&&s.restore()}catch{}try{g({reason:r.source||"restore-session",force:!0})}catch{}if(r.hideLoadedSummary&&L({showPlaceholder:r.showPlaceholder===!0}),r.update!==!1){if(typeof window.clcrUpdate=="function")try{window.clcrUpdate()}catch{}else if(typeof window.update=="function")try{window.update()}catch{}if(typeof window.syncClcrReportVisibility=="function")try{window.syncClcrReportVisibility()}catch{}}if(r.writeSession)try{f({force:!0})}catch{}const T=document.getElementById("restoreStateBtn");/* KLIRENS-JAWNE-ODTWORZENIE: preview is not ownership; only an applied restore rebinds the specimen. */if(r.source==="json-restore")window.ClcrVisitSave?.markRestoredPatientCalculation?.();return T&&r.hideRestoreButton&&(T.style.display="none"),!0}finally{try{window.__vildaPersistRestoring=i,window.__vildaPersistPauseUntil=u}catch{}}}function O(e){try{const t=x();return E(t,Object.assign({source:"autosave",hideLoadedSummary:!1,update:!0},e||{}))}catch{return!1}}function a(event){
  if(event?.isTrusted)formEdited=true;
  if(a._timer){clearTimeout(a._timer);a._timer=null}
  const owner=captureClcrWriter();
  if(!owner)return false;
  a._timer=setTimeout(()=>{a._timer=null;f(undefined,owner)},300);
  return true;
}function K(e){if(!e||e.__vildaClcrAutosaveBound)return;e.__vildaClcrAutosaveBound=!0,e.addEventListener("input",a),e.addEventListener("change",a);const t=document.getElementById("versionContainer");t&&t.addEventListener("click",a);const r=document.getElementById("formulaPicker");r&&r.addEventListener("change",a)}function B(){try{a._timer&&(clearTimeout(a._timer),a._timer=null),formAwaitsRestore()||f({force:!0,reason:"page-exit"})}catch{}}try{window.addEventListener("pagehide",B),window.addEventListener("beforeunload",B),document.addEventListener("visibilitychange",()=>{document.visibilityState==="hidden"&&B()})}catch{}document.addEventListener("DOMContentLoaded",()=>{const e=document.getElementById("clcrForm");if(!e)return;K(e),setTimeout(()=>{O();try{const r=document.getElementById("restoreStateBtn");r&&!r.__vildaRestoreStateButtonBound&&(r.style.display="none")}catch{}},0);const t=document.getElementById("clearBtn");t&&t.addEventListener("click",event=>{clearUaInputContext();try{S()}catch{}try{clearPhInputContext();clearCl24InputContext();clearAcrInputContext();clearPcrInputContext();clearCacrInputContext();clearOxcrInputContext();clearCitcrInputContext();clearFenaInputContext();clearFekInputContext();clearTmpGfrInputContext();clearFeclInputContext();clearFehco3InputContext();clearUagInputContext();clearMissingAcrSampleContext();clearMissingCacrKnownContext();restoreClearedPhContext(event);restoreClearedFeclContext(event);restoreClearedTmpGfrContext(event);restoreClearedFehco3Context(event);restoreClearedUagContext(event)}catch{}restoreClearedUaContext(event);try{const r=y();restoreClearedCaDzmContext(event);r&&typeof r.clearClcrSession=="function"?r.clearClcrSession():typeof window<"u"&&window.sessionStorage&&window.sessionStorage.removeItem(b)}catch{}/* P-KLIRENS-WYCZYSC (2026-11-12): wczytany rekord pacjenta (lastLoadedData) znika tylko przy pełnym czyszczeniu pacjenta; „Wyczyść dane Klirensu” go zostawia. Rejestr: docs/ZRODLA_ARTEFAKTOW.md. */try{if(event.clcrClearPatient!==!0);else if(typeof window.resetLoadedComparisonUiResidue=="function")window.resetLoadedComparisonUiResidue();else{window.lastLoadedData=null;const r=document.getElementById("restoreStateBtn");r&&(r.style.display="none")}}catch{}})});const Q={fullName:!0,age:!0,ageMonths:!0,weight:!0,height:!0,sex:!0};function X(e){if(!e)return!1;const t=String(e.tagName||"").toUpperCase();if(t==="TEXTAREA")return!0;if(t!=="INPUT")return!1;const r=String(e.type||"text").toLowerCase();return r==="text"||r==="number"||r==="search"||r==="tel"}function G(){let e=0;return h().forEach(t=>{const r=_(t);if(!(!r||Q[r]===!0)&&X(t)&&!(t.value===""||t.value==null))try{t.value="",e+=1}catch{}}),clearCaDzmInputContext(),e}function D(){try{const e=x();if(U(preparePhSession(e)))return E(e,{source:"autosave",update:!0,hideLoadedSummary:!1,hideRestoreButton:!1,dispatchEvents:!1});try{S()}catch{}if(clearCrCysConfirmation(),clearPhInputContext(),clearCl24InputContext(),clearAcrInputContext(),clearPcrInputContext(),clearCacrInputContext(),clearOxcrInputContext(),clearCitcrInputContext(),clearFenaInputContext(),clearFekInputContext(),clearTmpGfrInputContext(),clearFeclInputContext(),clearFehco3InputContext(),clearUagInputContext(),clearMissingAcrSampleContext(),clearMissingCacrKnownContext(),G(),clearUaInputContext(),typeof window.clcrUpdate=="function")try{window.clcrUpdate()}catch{}else if(typeof window.update=="function")try{window.update()}catch{}try{f({force:!0})}catch{}return!0}catch{return!1}}window.__vildaClcrRehydrate=D,window.buildClcrSessionSnapshot=I,window.saveClcrSession=f,window.restoreClcrSession=O,window.applyClcrSessionSnapshot=E,window.hideLoadedClcrSummaryCard=L,window.clcrSaveSessionNow=f,window.clcrCaptureVersionValues=g,window.clcrRestoreVersionValues=N,window.clcrClearVersionValueVault=S,window.VildaClcrSessionRuntime=Object.freeze({__vildaClcrSessionRuntime:!0,version:"1.1.3",step:"8Q-4c2",collectCurrentSession:I,captureCurrentSessionReadOnly,saveNow:f,restoreAutosavedSession:O,restoreFromSession:E,hidePreviousCard:L,resolveVersion:M,captureVersionValues:g,restoreVersionValues:N,clearVersionValueVault:S,rehydrateAfterExternalLoad:D})})();
