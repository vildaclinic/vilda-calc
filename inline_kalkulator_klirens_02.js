(function () {
  const C = { basic: "basic", advanced: "advanced", spot: "spot", pro: "pro" },

    l = [
      {
        id: "egfr",
        label: "2021 CKD\u2011EPI eGFRcr",
        version: "basic",
        requires: ["age", "sex", "Scr", "ScrUnit"],
        note: "Wzór wyłącznie dla wieku \u226518 lat. Zakłada stabilną czynność nerek i kreatyninę standaryzowaną do IDMS.",
      },
      {
        id: "ckid_u25",
        label: "CKiD U25 eGFRcr (2021)",
        version: "basic",
        requires: ["age", "sex", "height", "Scr", "ScrUnit"],
        note: "Równanie z kreatyniny i wzrostu dla wieku 1–25 lat, ze współczynnikiem zależnym od wieku i płci. W wieku 18–25 lat oceń również wynik CKD-EPI 2021.",
      },
      {
        id: "egfr_cr_cys",
        label: "2021 CKD\u2011EPI eGFRcr\u2011cys",
        version: "pro",
        requires: [
          "age",
          "sex",
          "Scr",
          "ScrUnit",
          "CystatinC",
        ],
        note: "Równanie dla dorosłych \u226518 lat. Zakłada kreatyninę standaryzowaną do IDMS i cystatynę C identyfikowalną do ERM\u2011DA471/IFCC.",
      },
      {
        id: "ckid_u25_cys",
        label: "CKiD U25 eGFRcys",
        version: "pro",
        requires: [
          "age",
          "sex",
          "CystatinC",
        ],
        note: "Wiek 1\u201125 lat; profil łagodnej lub umiarkowanej CKD. Sam wariant cystatynowy nie jest przeznaczony do bezkrytycznego przesiewu zdrowej populacji.",
      },
      {
        id: "ckid_u25_cr_cys",
        label: "CKiD U25 eGFRcr\u2011cys (średnia)",
        version: "pro",
        requires: [
          "age",
          "sex",
          "height",
          "Scr",
          "ScrUnit",
          "CystatinC",
        ],
        note: "Średnia arytmetyczna oszacowań CKiD U25 eGFRcr i eGFRcys dla wieku 1\u201125 lat. Preferowana, gdy oba markery są wiarygodne w profilu CKiD.",
      },
      {
        id: "neonatal_egfr",
        label: "eGFR noworodka donoszonego (0\u201328 dni)",
        version: "advanced",
        requires: [
          "ageDays",
          "neonatalTermStatus",
          "weight",
          "height",
          "Scr",
          "ScrUnit",
        ],
        note: "Wzór 0,31 \xD7 wzrost/Scr dla noworodków donoszonych do 28. dnia życia. Zachowana ostrożna ścieżka obejmuje aktualną masę >2,5 kg. Przyjmujemy standaryzację kreatyniny do IDMS; zalecana jest metoda enzymatyczna, bez obowiązku podania nieznanej techniki.",
      },
      {
        id: "cg",
        label: "eCrCl Cockcroft\u2013Gault (masa rzeczywista)",
        version: "basic",
        requires: ["sex", "age", "weight", "Scr", "ScrUnit"],
        note: "Wynik nieindeksowany w mL/min wykorzystuje podaną rzeczywistą masę ciała. Przy otyłości, niedowadze, obrzękach lub nietypowej masie mięśniowej wymaga indywidualnej polityki masy; dawkowanie należy odnieść do informacji o konkretnym leku.",
      },
      {
        id: "cg_norm",
        label: "eCrCl Cockcroft\u2013Gault (1,73\xA0m\xB2; masa rzeczywista)",
        version: "basic",
        requires: ["sex", "age", "weight", "height", "Scr", "ScrUnit"],
        note: "Do przeliczenia na 1,73\xA0m\xB2 potrzebny jest wzrost. W tym wariancie używamy wieku w ukończonych latach i rzeczywistej masy ciała.",
      },
      {
        id: "cl24",
        label: "Zmierzony klirens kreatyniny (zbiórka czasowa)",
        version: "advanced",
        requires: [
          "Ucr",
          "V24",
          "Cl24DurationHours",
          "Scr",
          "ScrUnit",
        ],
        note: "Podaj kreatyninę w surowicy i moczu, objętość moczu oraz rzeczywisty czas zbiórki. Dane pacjenta służą dobraniu normy; nie są wymagane do wyniku w mL/min.",
      },
      {
        id: "sch_var",
        label: "Legacy Schwartz \u2014 wyłączony z rutynowego użycia",
        version: "basic",
        requires: ["age", "sex", "height", "Scr", "ScrUnit"],
        note: "Wzór historyczny; współczynnika k nie wolno dobierać wyłącznie na podstawie wieku.",
      },
      {
        id: "sch_idms",
        label: "Bedside Schwartz 2009 (IDMS)",
        version: "advanced",
        requires: ["age", "height", "Scr", "ScrUnit"],
        note: "Pomocnicze przybliżenie dostępne wyłącznie dla wieku 1\u201316 lat. Opracowano je u dzieci z CKD i mierzonym GFR około 15\u201175 mL/min/1,73 m\xB2, dla kreatyniny oznaczonej metodą zgodną z IDMS.",
      },
      {
        id: "UA_mgkg",
        label: "Dobowe wydalanie kwasu moczowego",
        version: "advanced",
        requires: ["UA_concentration", "UA_concentrationUnit", "UA_volume", "UA_volumeUnit", "UA_collectionHours", "weight"],
      },
      {
        id: "Ca_mgkg",
        label: "Dobowe wydalanie wapnia",
        version: "advanced",
        requires: ["CA_concentration", "CA_concentrationUnit", "CA_volume", "CA_volumeUnit", "CA_collectionHours"],
        note: "Stężenie i objętość zbiórki albo gotowe wydalanie. Przyjmujemy pełne 24 h; znane dane pacjenta służą dobraniu odniesienia.",
      },
      {
        id: "Mg_mgkg",
        label: "Dobowe wydalanie magnezu",
        version: "advanced",
        requires: ["MG_concentration", "MG_concentrationUnit", "MG_volume", "MG_volumeUnit", "MG_collectionHours"],
        note: "Stężenie i objętość albo gotowe wydalanie. Przyjmujemy pełne 24 h; dane pacjenta służą dobraniu odniesienia.",
      },
      {
        id: "PO4_mgkg",
        label: "Dobowe wydalanie fosforu",
        version: "advanced",
        requires: ["PO4_concentration", "PO4_concentrationUnit", "PO4_volume", "PO4_volumeUnit", "PO4_collectionHours"],
        note: "Stężenie i objętość albo gotowy wynik dobowy. Przyjmujemy pełne 24 h; dane pacjenta służą dobraniu zakresu laboratoryjnego.",
      },
      {
        id: "Prot_mgkg",
        label: "Białko całkowite w DZM",
        version: "advanced",
        requires: ["Prot_concentration", "Prot_concentrationUnit", "Prot_volume", "Prot_volumeUnit", "Prot_collectionHours"],
        note: "Stężenie i objętość albo gotowy wynik dobowy. Przyjmujemy pełne 24 h; znane dane pacjenta służą wyznaczeniu normy dla pacjenta.",
      },
      {
        id: "Na_mmol_d",
        label: "Dobowe wydalanie sodu",
        version: "advanced",
        requires: ["Na_concentration", "Na_volume", "Na_volumeUnit", "Na_collectionHours"],
        note: "Stężenie i objętość albo gotowy wynik dobowy. Przyjmujemy pełne 24 h; znane dane pacjenta służą dobraniu zakresu laboratoryjnego.",
      },
      {
        id: "K_mmol_d",
        label: "Dobowe wydalanie potasu",
        version: "advanced",
        requires: ["K_concentration", "K_volume", "K_volumeUnit", "K_collectionHours"],
        note: "Stężenie i objętość albo gotowy wynik dobowy. Przyjmujemy pełne 24 h; znane dane pacjenta służą dobraniu zakresu laboratoryjnego.",
      },
      {
        id: "KM_Cr",
        label: "KM/Cr — kwas moczowy/kreatynina",
        version: "spot",
        requires: ["URCR_uricAcid", "URCR_uricAcidUnit", "URCR_creatinine", "URCR_creatinineUnit"],
        note: "Dwa stężenia z tej samej próbki albo gotowy stosunek. Znany wiek służy dobraniu normy dla próbki jednorazowej; czas i objętość nie są potrzebne.",
      },
      {
        id: "Ca_Cr",
        label: "Ca/Cr — DZM",
        version: "advanced",
        requires: ["CACR_DZM_calcium", "CACR_DZM_calciumUnit", "CACR_DZM_creatinine", "CACR_DZM_creatinineUnit"],
        note: "Dwa stężenia z tej samej dobowej zbiórki albo gotowy Ca/Cr. Znany wiek i płeć służą dobraniu normy ARUP; czas i objętość nie są potrzebne.",
      },
      {
        id: "Mg_Ca",
        label: "Mg/Ca (DZM)",
        version: "advanced",
        requires: ["MGCA_magnesium", "MGCA_magnesiumUnit", "MGCA_calcium", "MGCA_calciumUnit"],
        note: "Dwa stężenia z tej samej dobowej zbiórki albo gotowy Mg/Ca. Bez przypisanej normy DZM; wiek, czas i objętość nie są potrzebne.",
      },
      {
        id: "PO4_Cr",
        label: "Pᵢ/Cr (DZM)",
        version: "advanced",
        requires: ["PICR_phosphorus", "PICR_phosphorusUnit", "PICR_creatinine", "PICR_creatinineUnit"],
        note: "Dwa stężenia z tej samej dobowej zbiórki albo gotowy Pᵢ/Cr. Znany wiek i płeć służą dobraniu normy; czas i objętość nie są potrzebne.",
      },
      {
        id: "B_Cr",
        label: "Białko/kreatynina — B/Cr (DZM)",
        version: "advanced",
        requires: ["BCR_protein", "BCR_proteinUnit", "BCR_creatinine", "BCR_creatinineUnit"],
        note: "Dwa stężenia z tej samej dobowej zbiórki albo gotowy B/Cr. Znany wiek i płeć służą dobraniu normy; czas i objętość nie są potrzebne.",
      },
      {
        id: "FENa_spot",
        label: "FENa \u2013 sparowana próbka punktowa (%)",
        version: "spot",
        requires: ["U_Na_spot", "S_Na_spot", "Ucr_spot", "Ucr_spot_unit", "Scr_spot", "Scr_spot_unit"],
        note: "Wynik surowy bez uniwersalnego zakresu. Interpretacja zależy m.in. od AKI, CKD, diuretyków i czasu pobrania.",
      },
      {
        id: "FEK_spot",
        label: "FEK — frakcja wydalania potasu (%)",
        version: "spot",
        requires: ["U_K_spot", "S_K_spot", "Ucr_spot", "Ucr_spot_unit", "Scr_spot", "Scr_spot_unit"],
        note: "Cztery stężenia; porównanie dla wieku, gdy dostępne. Znana niezgodność próbek nadal blokuje obliczenie.",
      },
      {
        id: "FECl_spot",
        label: "FECl — frakcja wydalania chlorków (%)",
        version: "spot",
        requires: ["U_Cl_spot", "S_Cl_spot", "Ucr_spot", "Ucr_spot_unit", "Scr_spot", "Scr_spot_unit"],
        note: "Cztery stężenia. Wynik wymaga kontekstu klinicznego; znana niezgodność próbek blokuje obliczenie.",
      },
      {
        id: "FEHCO3_spot",
        label: "FEHCO₃ — frakcja wydalania wodorowęglanów (%)",
        version: "spot",
        requires: ["U_HCO3_spot", "S_HCO3_spot", "Ucr_spot", "Ucr_spot_unit", "Scr_spot", "Scr_spot_unit"],
        note: "Cztery stężenia. Interpretacja zależy od warunków badania; znana niezgodność próbek blokuje obliczenie.",
      },
      {
        id: "AGs",
        label: "Luka anionowa surowicy — AG bez potasu",
        note: "Trzy stężenia z tego samego badania krwi. Albumina jest opcjonalna; wiek służy wyłącznie dobraniu normy.",
        version: "advanced",
        requires: [ "S_Na", "S_Cl", "S_HCO3"],
      },
      {
        id: "AGu_spot",
        label: "Luka anionowa moczu (UAG; próbka moczu)",
        version: "spot",
        requires: ["U_Na_spot", "U_K_spot", "U_Cl_spot"],
        note: "Trzy stężenia z tej samej próbki moczu. Zero oznacza granicę znaku, nie granicę normy.",
      },
      {
        id: "K_frac",
        label: "K/(K+Na) w moczu (%)",
        version: "spot",
        requires: [ "U_K", "U_Na"],
        note: "Dwa stężenia z tej samej próbki moczu. Zbiórka dobowa nie jest wymagana.",
      },
      {
        id: "ACR",
        label: "ACR — albumina/kreatynina (próbka moczu)",
        version: "spot",
        requires: [
          "U_Alb",
          "U_Alb_unit",
          "Ucr_spot",
          "Ucr_spot_unit",
        ],
        note: "Wpisz stężenia z tej samej próbki lub gotowy wynik ACR. Pierwszy poranny mocz jest preferowany; podwyższony wynik wymaga potwierdzenia.",
      },
      {
        id: "PCR",
        label: "PCR — białko/kreatynina (próbka moczu)",
        version: "spot",
        requires: [
          "U_Prot_spot",
          "U_Prot_spot_unit",
          "Ucr_spot",
          "Ucr_spot_unit",
        ],
        note: "Wpisz stężenia białka i kreatyniny z tej samej próbki lub gotowy wynik PCR. Pierwszy poranny mocz jest preferowany; podwyższony wynik wymaga potwierdzenia. U dzieci interpretuj łącznie z ACR.",
      },
      {
        id: "CaCr_spot",
        label: "Ca/Cr — próbka jednorazowa",
        searchAliases: ["wapń/kreatynina", "calcium/creatinine"],
        version: "spot",
        requires: [
          "Ca_spot",
          "Ca_spot_unit",
          "Ucr_spot",
          "Ucr_spot_unit",
        ],
        note: "Wpisz stężenia wapnia i kreatyniny z tej samej próbki albo gotowy wskaźnik Ca/Cr. Norma Mayo dla wieku dotyczy losowej próbki moczu i służy orientacyjnemu porównaniu.",
      },
      {
        id: "OxCr_spot",
        label: "Ox/Cr — szczawiany/kreatynina",
        version: "spot",
        requires: [
          "Ox_Cr_spot",
          "Ox_Cr_spot_unit",
          "Ucr_spot",
          "Ucr_spot_unit",
        ],
      },
      {
        id: "CitCr_spot",
        label: "Cit/Cr — cytryniany/kreatynina",
        version: "spot",
        requires: [
          "Cit_Cr_spot",
          "Cit_Cr_spot_unit",
          "Ucr_spot",
          "Ucr_spot_unit",
        ],
      },
      {
        id: "TMP_GFR",
        label: "TmP/GFR i TRP (sparowana próbka)",
        version: "spot",
        requires: [
          "age",
          "U_PO4_spot",
          "U_PO4_spot_unit",
          "S_PO4_spot",
          "S_PO4_spot_unit",
          "Ucr_spot",
          "Ucr_spot_unit",
          "Scr_spot",
          "Scr_spot_unit",
        ],
        note: "Cztery stężenia ze sparowanych próbek krwi i moczu. Wiek służy do doboru metody i normy.",
      },
      {
        id: "pH_spot",
        label: "pH pr\xF3bki moczu (spot)",
        version: "spot",
        requires: ["U_pH"],
      },
      {
        id: "Ox_mgkg",
        label: "Dobowe wydalanie szczawianów",
        version: "pro",
        requires: ["OXDZM_concentration", "OXDZM_concentrationUnit", "OXDZM_volume", "OXDZM_volumeUnit", "OXDZM_collectionHours"],
        note: "Stężenie i objętość albo gotowy wynik dobowy. Przyjmujemy pełne 24 h; znane dane pacjenta służą dobraniu normy.",
      },
      {
        id: "Cit_mgkg",
        label: "Dobowe wydalanie cytrynianów",
        version: "pro",
        requires: ["CITDZM_concentration", "CITDZM_concentrationUnit", "CITDZM_volume", "CITDZM_volumeUnit", "CITDZM_collectionHours"],
        note: "Stężenie i objętość albo gotowy wynik dobowy. Przyjmujemy pełne 24 h; znane dane pacjenta służą dobraniu normy.",
      },
      {
        id: "Ca_Cit",
        label: "Ca/Cit — wapń/cytryniany (DZM)",
        version: "pro",
        requires: ["CACIT_calcium", "CACIT_calciumUnit", "CACIT_citrate", "CACIT_citrateUnit"],
        note: "Dwa stężenia z tej samej wymieszanej DZM albo jeden gotowy Ca/Cit. Wiek i płeć służą wyłącznie dobraniu dostępnej normy; czas, objętość i masa nie są potrzebne.",
      },
      {
        id: "pH24",
        label: "pH dobowej zbiórki moczu",
        version: "pro",
        requires: ["pH24"],
        note: "Wpisz zmierzone pH z raportu DZM. Przyjmujemy zbiórkę 24-godzinną; wyniku pH nie przeliczamy przez czas ani objętość.",
      },
      {
        id: "KTV",
        label: "spKt/V, eKt/V i URR — hemodializa",
        version: "pro",
        requires: ["UreaPre", "UreaPost", "ktvDurationMinutes", "ktvUF", "ktvW", "ktvSessionsPerWeek", "ktvPidiDays"],
        note: "Wybierz spKt/V, przybliżenie eKt/V lub URR. Dane i cel dotyczą wybranej miary jednej sesji przewlekłej hemodializy przerywanej; resztkowej czynności nerek nie doliczamy.",
      },
    ];
  (function () {
    const e = new Set([
        "cg", "cg_norm", "egfr", "sch_var", "sch_idms", "TMP_GFR",
      ]),
      r = new Set([]),
      timedCollectionIds = new Set([
        "Prot_mgkg", "Na_mmol_d", "K_mmol_d",
      ]),
      timedCollectionRequirements = ["Cl24DurationHours"];
    l.forEach((t) => {
      (e.has(t.id) &&
        Array.isArray(t.requires) &&
        !t.requires.includes("age") &&
        t.requires.unshift("age"),
        r.has(t.id) &&
          Array.isArray(t.requires) &&
          !t.requires.includes("sex") &&
          t.requires.unshift("sex"),
        timedCollectionIds.has(t.id) &&
          Array.isArray(t.requires) &&
          timedCollectionRequirements.forEach((requirement) => {
            t.requires.includes(requirement) ||
              t.requires.push(requirement);
          }));
    });
  })();
  const f = {
    "Klirens/eGFR": new Set([
      "egfr",
      "ckid_u25",
      "egfr_cr_cys",
      "ckid_u25_cys",
      "ckid_u25_cr_cys",
      "neonatal_egfr",
      "cg",
      "cg_norm",
      "cl24",
      "sch_var",
      "sch_idms",
    ]),
    DZM: new Set([
      "UA_mgkg",
      "Ca_mgkg",
      "Mg_mgkg",
      "PO4_mgkg",
      "Prot_mgkg",
      "Na_mmol_d",
      "K_mmol_d",
      "Ca_Cr",
      "Mg_Ca",
      "PO4_Cr",
      "B_Cr",
      "AGs",
    ]),
    "Pr\xF3bka moczu (spot)": new Set([
      "K_frac",
      "KM_Cr",
      "ACR",
      "PCR",
      "CaCr_spot",
      "OxCr_spot",
      "CitCr_spot",
      "FENa_spot",
      "FEK_spot",
      "FECl_spot",
      "FEHCO3_spot",
      "AGu_spot",
      "TMP_GFR",
      "pH_spot",
    ]),
    Kamica: new Set(["Ox_mgkg", "Cit_mgkg", "Ca_Cit", "pH24"]),
    "KT/V": new Set(["KTV"]),
  };
  let u = [];
  function v(e) {
    return window.VildaHtml && typeof window.VildaHtml.escapeHtml == "function"
      ? window.VildaHtml.escapeHtml(e)
      : String(e ?? "")
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;")
          .replace(/"/g, "&quot;")
          .replace(/'/g, "&#39;");
  }
  function P(e) {
    return window.VildaHtml && typeof window.VildaHtml.escapeAttr == "function"
      ? window.VildaHtml.escapeAttr(e)
      : v(e).replace(new RegExp("`", "g"), "&#96;");
  }
  function b(e, r, t) {
    return e
      ? window.VildaHtml && typeof window.VildaHtml.setTrustedHtml == "function"
        ? window.VildaHtml.setTrustedHtml(e, r || "", {
            context: t || "clcr:trusted-markup",
          })
        : ((e.textContent = r || ""), !0)
      : !1;
  }
  function h(e) {
    return e
      ? window.VildaHtml && typeof window.VildaHtml.clearHtml == "function"
        ? window.VildaHtml.clearHtml(e)
        : ((e.textContent = ""), !0)
      : !1;
  }
  // The workflow can select a form before the clinician updates patient age.
  // Preserve that explicit choice; clinical eligibility is checked separately.
  // Historical Schwartz entries retain the original age-filtered availability.
  function activeWorkflowFormula() {
    const workflow = window.ClcrUiWorkflow;
    if (
      document.documentElement?.dataset.clcrWorkflowUi !== "1" ||
      !workflow?.state || workflow.state.legacyBroad ||
      ["sch_var", "sch_idms"].includes(workflow.state.activeFormulaId)
    ) return null;
    return l.find((formula) => formula.id === workflow.state.activeFormulaId) || null;
  }
  function c(e = "") {
    const r = document.getElementById("formulaPicker");
    if (!r) return;
    // Refresh age-dependent picker options in both interfaces. The workflow
    // owns its open search list while a clinician is choosing a formula.
    const t = document.documentElement.dataset.clcrWorkflowUi === "1"
      ? null : document.getElementById("formulaLive");
    const o = r.value;
    ([...r.options].slice(1).forEach((a) => a.remove()),
      r.querySelectorAll("optgroup").forEach((a) => a.remove()));
    let i = [];
    if (
      ([
        "Klirens/eGFR",
        "DZM",
        "Pr\xF3bka moczu (spot)",
        "Kamica",
        "KT/V",
      ].forEach((a) => {
        const n = u.filter((d) => f[a] && f[a].has(d.id)),
          s = e
            ? n.filter((d) => d.label.toLowerCase().includes(e.toLowerCase()))
            : n;
        if (s.length === 0) return;
        const w = document.createElement("optgroup");
        ((w.label = a),
          s.forEach((d) => {
            const y = document.createElement("option");
            ((y.value = d.id), (y.textContent = d.label), w.appendChild(y));
          }),
          r.appendChild(w),
          (i = i.concat(s)));
      }),
      t && e && i.length)
    ) {
      t.style.display = "";
      const a = i
        .slice(0, 30)
        .map(
          (n) =>
            `<div class="fl-item" data-id="${v(n.id)}" style="padding:.4rem .55rem; cursor:pointer; border-top:1px solid #f1f3f3;">${v(n.label)}</div>`,
        )
        .join("");
      clcrSetTrustedMarkup(t, a, "formula live list");
    } else if (t) {
      t.style.display = "none";
      clcrClearElement(t);
    }
    const active = activeWorkflowFormula();
    if (active && ![...r.options].some((option) => option.value === active.id)) {
      const option = document.createElement("option");
      option.value = active.id;
      option.textContent = active.label;
      r.appendChild(option);
    }
    if (o && [...r.options].some((a) => a.value === o)) r.value = o;
    else if (o) {
      r.value = "";
      typeof window.update == "function" && window.update();
    }
  }
  function E(e) {
    if (e.id === "sch_var") return !1;
    const r =
      window.ClcrClinicalSafety &&
      typeof window.ClcrClinicalSafety.readAgeFromDocument == "function"
        ? window.ClcrClinicalSafety.readAgeFromDocument(document)
        : null;
    if (!r || !r.valid) return !0;
    return window.ClcrClinicalSafety.formulaEligibility(e.id, r).eligible;
  }
  function S() {
    if (!document.getElementById("formulaPicker")) return;
    const e = document.getElementById("formulaPicker"),
      r = e ? e.value : "",
      t = l.find((i) => i.id === r);
    ((u = [...l]
      .filter((i) => Object.values(f).some((o) => o.has(i.id)))
      .filter(E)
      .sort((t, i) =>
        t.label.localeCompare(i.label, "pl", { sensitivity: "base" }),
      )),
      (window.ALL_FORMS_SORTED = u),
      c(""));
    if (e && r && u.some((i) => i.id === r)) e.value = r;
    if (e && r && !u.some((i) => i.id === r)) {
      if (activeWorkflowFormula()?.id !== r) {
        e.value = "";
        const i =
          t &&
          window.ClcrClinicalSafety &&
          typeof window.ClcrClinicalSafety.formulaEligibility == "function"
            ? window.ClcrClinicalSafety.formulaEligibility(
                t.id,
                window.ClcrClinicalSafety.readAgeFromDocument(document),
              )
            : null;
        p(i && i.reason ? i.reason : "Ten wzór nie jest dostępny dla podanego wieku.");
      }
      typeof window.update == "function" && window.update();
    }
    const i =
      document.documentElement.dataset.clcrWorkflowUi === "1"
        ? null
        : document.getElementById("formulaSearch");
    i &&
      !i.dataset.clcrFormulaSearchBound &&
      ((i.dataset.clcrFormulaSearchBound = "1"),
      i.addEventListener("input", () => {
        S();
        c(i.value || "");
      }),
      i.addEventListener("focus", () => {
        S();
      }));
  }
  function _(e) {
    const r = C[e] || e;
    if (typeof window.applyVersion == "function") window.applyVersion(r);
    else {
      const t = document.querySelector(`.version-option[data-version="${r}"]`);
      t && !t.classList.contains("selected") && t.click();
    }
  }
  function g() {
    (document
      .querySelectorAll(".must-fill")
      .forEach((e) => e.classList.remove("must-fill")),
      document
        .querySelectorAll(".must-fill-group")
        .forEach((e) => e.classList.remove("must-fill-group")));
  }
  function p(e) {
    const r = document.getElementById("formulaNote");
    r &&
      (e
        ? ((r.style.display = ""), (r.textContent = e))
        : ((r.style.display = "none"), (r.textContent = "")));
  }
  function m(e, r = !1) {
    if ((g(), !e || !Array.isArray(e.requires))) return;
    let t = null;
    if (
      (e.requires.forEach((i) => {
        const o = document.getElementById(i);
        if (!o) return;
        const uagConfirmed = e.id === "AGu_spot" && i === "spotSameSpecimen" &&
          (typeof window.ClcrUiWorkflow?.uagSpecimenConfirmed === "function"
            ? window.ClcrUiWorkflow.uagSpecimenConfirmed()
            : Boolean(o.checked || document.getElementById("spotPairedChemistry")?.checked));
        const missing =
          o.type === "checkbox"
            ? !(o.checked || uagConfirmed)
            : (o.value == null ? "" : String(o.value)).trim() === "";
        if (missing) {
          o.classList.add("must-fill");
          const s = o.closest(".input-group") || o.closest("label");
          (s && s.classList.add("must-fill-group"), t || (t = s || o));
        }
      }),
      t && r)
    )
      try {
        t.scrollIntoView({ behavior: "smooth", block: "center" });
      } catch {}
  }
  function U() {
    window.clcrIsResetting = !0;
    let e = !1;
    const r = document.getElementById("samePatientMode"),
      t = typeof window < "u" && window.__vildaClcrPreserveVersionValues === !0;
    (((r && r.checked) || t) && (e = !0),
      !e && typeof resetApp == "function" && resetApp(!0));
    const i = document.getElementById("formulaPicker"),
      o = i ? l.find((n) => n.id === i.value) : null;
    if ((p(""), g(), !o)) {
      window.clcrIsResetting = !1;
      return;
    }
    if (
      window.ClcrClinicalSafety &&
      typeof window.ClcrClinicalSafety.formulaEligibility == "function"
    ) {
      const n = window.ClcrClinicalSafety.formulaEligibility(
        o.id,
        window.ClcrClinicalSafety.readAgeFromDocument(document),
      );
      if (!n.eligible) {
        (p(n.reason), i && (i.value = ""), (window.clcrIsResetting = !1));
        typeof window.update == "function" && window.update();
        return;
      }
    }
    if (o.id === "KTV") {
      typeof window.applyVersion == "function"
        ? window.applyVersion("pro")
        : _("pro");
      const n = document.getElementById("ktvToggle");
      (n && !n.checked && (n.checked = !0),
        setTimeout(() => {
          (m(o, !0),
            o.note && p(o.note),
            typeof window.update == "function" && window.update(),
            (window.clcrIsResetting = !1));
        }, 80));
      return;
    }
    const a = o.version;
    setTimeout(() => {
      let n = !1;
      if (typeof window.applyVersion == "function")
        try {
          (window.applyVersion(a), (n = !0));
        } catch {
          n = !1;
        }
      if (!n)
        try {
          typeof _ == "function" && (_(a), (n = !0));
        } catch {
          n = !1;
        }
      if (!n) {
        const s = document.querySelector(
          `.version-option[data-version="${a}"]`,
        );
        if (s && !s.classList.contains("selected"))
          try {
            (s.click(), (n = !0));
          } catch {}
      }
      (m(o, !0),
        o.note && p(o.note),
        typeof window.update == "function" && window.update(),
        (window.clcrIsResetting = !1));
    }, 80);
  }
  (document.addEventListener("DOMContentLoaded", () => {
    S();
    const e = document.getElementById("formulaPicker");
    if (e && document.documentElement.dataset.clcrWorkflowUi !== "1") {
      const r = () => {
        const t = document.getElementById("formulaSearch");
        (t && t.value && (t.value = ""), typeof S == "function" && S());
        const i = document.getElementById("formulaLive");
        i && ((i.style.display = "none"), clcrClearElement(i));
      };
      (e.addEventListener("mousedown", r), e.addEventListener("focus", r));
    }
    document
      .querySelectorAll("#clcrForm input, #clcrForm select")
      .forEach((r) => {
        r.addEventListener("input", () => {
          const t = document.getElementById("formulaPicker"),
            i = t ? l.find((o) => o.id === t.value) : null;
          i && m(i, !1);
        });
      });
    ["age", "ageMonths", "ageDays"].forEach((r) => {
      const t = document.getElementById(r);
      t &&
        t.addEventListener("input", () => {
          S();
        });
    });
  }),
    (window.onFormulaChange = U),
    (window.setVersion = typeof _ < "u" ? _ : window.setVersion),
    (window.highlightFields = typeof m < "u" ? m : window.highlightFields),
    (window.clearFormulaMustFill =
      typeof g < "u" ? g : window.clearFormulaMustFill),
    (window.showFormulaNote = typeof p < "u" ? p : window.showFormulaNote),
    (window.renderFormulaOptions =
      typeof c < "u" ? c : window.renderFormulaOptions),
    (window.refreshClcrFormulaOptions =
      typeof S < "u" ? S : window.refreshClcrFormulaOptions),
    (window.resetApp = typeof resetApp < "u" ? resetApp : window.resetApp),
    (window.FORMULAS = typeof l < "u" ? l : window.FORMULAS),
    (window.ALL_FORMS_SORTED = typeof u < "u" ? u : window.ALL_FORMS_SORTED),
    (window.applyVersion =
      typeof applyVersion < "u" ? applyVersion : window.applyVersion));
  // #1217: a full navigation starts this document locked, so S() at
  // DOMContentLoaded filters the formulas without the patient's age. The age
  // returns with the post-sign-in restore, which sets the fields without input
  // events. Filter again once that restore has finished, as at startup on
  // audyt. Armed only by vilda:tab-work-restored (capture on window: the
  // sign-in restore may run inside that dispatch), so a signed-in document
  // keeps its existing triggers. Each listener runs once; S() is idempotent.
  typeof window.addEventListener == "function" &&
    window.addEventListener(
      "vilda:tab-work-restored",
      () => {
        const e = (r) => {
          if (r.type === "vilda:session-changed" && r.detail?.loggedIn !== true)
            return;
          document.removeEventListener(r.type, e);
          S();
        };
        document.addEventListener("vilda:session-changed", e);
        document.addEventListener("vilda:main-session-restored", e);
      },
      true,
    );
})();
