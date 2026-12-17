function BSA_DuBois(e, n) {
  return window.ClcrSavedLegacyCalculator.math.BSA_DuBois(e, n);
}
function clCrCG(e, n, t, o) {
  return window.ClcrSavedLegacyCalculator.math.clCrCG(e, n, t, o);
}
// The indexed variant intentionally uses completed years. Keep the original
// CG helper and the shared patient age unchanged for the other equations.
function clCrCGNormalized(sex, ageYears, weight, scr, bsaM2) {
  return window.ClcrSavedLegacyCalculator.math.clCrCGNormalized(sex, ageYears, weight, scr, bsaM2);
}
function eGFR_CKD_EPI_2021_cr(e, n, t) {
  if (
    window.ClcrClinicalSafety &&
    typeof window.ClcrClinicalSafety.computeCkdEpi2021Cr == "function"
  )
    return window.ClcrClinicalSafety.computeCkdEpi2021Cr({
      sex: e,
      ageYears: n,
      creatinineMgDl: t,
    });
  const o = e === "F" ? 0.7 : 0.9,
    a = e === "F" ? -0.241 : -0.302,
    s = Math.min(t / o, 1),
    p = Math.max(t / o, 1);
  let h = 142 * Math.pow(s, a) * Math.pow(p, -1.2) * Math.pow(0.9938, n);
  return (e === "F" && (h *= 1.012), h);
}
function clCrSchwartzIDMS(e, n) {
  if (!(e > 0) || !(n > 0)) return { gfr: null, k: 0.413 };
  const t = 0.413;
  const o =
    window.ClcrClinicalSafety &&
    typeof window.ClcrClinicalSafety.computeBedsideSchwartz == "function"
      ? window.ClcrClinicalSafety.computeBedsideSchwartz({
          heightCm: e,
          creatinineMgDl: n,
        })
      : (t * e) / n;
  return { gfr: o, k: t };
}
function eGFR_CKiD_U25_cr(e, n, t, o) {
  if (
    window.ClcrClinicalSafety &&
    typeof window.ClcrClinicalSafety.computeCkidU25Creatinine == "function"
  )
    return window.ClcrClinicalSafety.computeCkidU25Creatinine({
      sex: e,
      ageYears: n,
      heightCm: t,
      creatinineMgDl: o,
    });
  return null;
}
function eGFR_neonatal_term(e, n, t, o, a) {
  if (
    window.ClcrClinicalSafety &&
    typeof window.ClcrClinicalSafety.computeNeonatalEgfr == "function"
  )
    return window.ClcrClinicalSafety.computeNeonatalEgfr({
      termBorn: e,
      daysOfLife: n,
      heightCm: t,
      creatinineMgDl: o,
      bodyWeightKg: a,
    });
  return null;
}
const refRanges = {},
  clRefRanges = {},
  excr_mgkg = (e, n, t) => window.ClcrSavedLegacyCalculator.math.excr_mgkg(e, n, t),
  excr_mmol_d = (e, n) => window.ClcrSavedLegacyCalculator.math.excr_mmol_d(e, n),
  ratio = (e, n) => window.ClcrSavedLegacyCalculator.math.ratio(e, n),
  $ = (e) => document.getElementById(e);
const CLCR_KTV_RESULT_IDS = Object.freeze([
  "ktvValidation",
  "ktvResult",
  "ektvResult",
  "urrResult",
  "ktvInterpretation",
]);
function readClcrOptionalNumber(e) {
  const n = $(e),
    t = n ? String(n.value || "").trim() : "";
  if (t === "") return null;
  // Every consumer of this measured pH uses the same input validation. This
  // does not apply the Mayo reference or change the separate pH24 algorithm.
  if (e === "U_pH") {
    const result = window.VildaClcrPh?.compute({ urinePh: t });
    return result?.valid === true ? result.rawValue : null;
  }
  const o = Number(t);
  return Number.isFinite(o) ? o : null;
}
function readClcrCollectionDurationMinutes() {
  const result = window.ClcrCollectionDuration?.readFromDocument(document);
  return result?.valid ? result.minutes : null;
}
// This adapter is shared by the cl24 readiness check and actual calculation.
// All timed calculations use the same numeric duration; dated history stays frozen.
function readCl24CalculationInput() {
  function number(id) {
    const raw = String($(id)?.value ?? "").trim();
    if (!raw) return null;
    const value = Number(raw.replace(",", "."));
    return Number.isFinite(value) ? value : null;
  }
  const collectionTime = window.ClcrCollectionDuration?.readFromDocument(document);
  const hours = collectionTime?.valid ? collectionTime.hours : null;
  const age = readClcrFormulaAge("cl24");
  // Completed age 0 already excludes this reference source (which starts at
  // age 3). Missing months must not turn that fact into an unknown age. This
  // fallback is only for source eligibility, never an invented exact age/BSA.
  const ageEligibilityOnly = !age?.valid && number("age") === 0 &&
    String($("ageMonths")?.value ?? "").trim() === "";
  const ageYears = age?.valid ? age.exactYears : ageEligibilityOnly ? 0 : null;
  const weightKg = number("weight"), heightCm = number("height");
  let bsaM2 = null, bsaMethod = "";
  if (!ageEligibilityOnly && ageYears !== null && weightKg > 0 && heightCm > 0) {
    if (ageYears < 18) {
      const bsa = window.ClcrExtendedEgfr?.computeHaycockBsa({
        ageYears, heightValue: heightCm, heightUnit: "cm", weightValue: weightKg, weightUnit: "kg",
      });
      if (bsa?.ok) { bsaM2 = bsa.value; bsaMethod = "Haycock"; }
    } else {
      bsaM2 = BSA_DuBois(weightKg, heightCm);
      bsaMethod = "Du Bois";
    }
  }
  const collectionFields = {
    startVoidDiscarded: "collectionStartVoidDiscarded", finalVoidIncluded: "collectionFinalVoidIncluded",
    noMissedVoids: "collectionNoMissedVoids", noSpillage: "collectionNoSpillage",
    noExtraVoids: "collectionNoExtraVoids", storageFollowed: "collectionStorageFollowed",
  };
  const protocol = {}, knownProblems = [];
  Object.entries(collectionFields).forEach(([key, id]) => {
    // A false legacy checkbox alone means unconfirmed, not an observed error.
    const answer = document.getElementById(`ui_${id}_answer`)?.value
      ?? window.__vildaClcrVersionValueVault?.[`ui_${id}_answer`] ?? "";
    protocol[key] = answer !== "no";
    if (answer === "no") knownProblems.push(id);
  });
  const collectionProblem = !!$("Cl24CollectionProblem")?.checked || knownProblems.length > 0;
  const scr = number("Scr"), scrUnit = $("ScrUnit")?.value;
  const serumCreatinineMgDl = scrUnit === "umol" && scr !== null ? scr / 88.4
    : scrUnit === "mg/dl" ? scr : null;
  return {
    urineCreatinineMgDl: number("Ucr"), serumCreatinineMgDl, volumeMl: number("V24"),
    durationMinutes: hours !== null && hours > 0 ? hours * 60 : null,
    durationSource: collectionTime?.valid ? collectionTime.source : "missing",
    bsaM2, bsaMethod, weightKg, heightCm, ageYears, ageEligibilityOnly, sex: $("sex")?.value || "",
    protocolMode: "assumed-complete", protocol, collectionProblem, knownProblems,
    collectionAssumptions: {
      collectionCompleteness: collectionProblem ? "known-problem" : "assumed",
      serumSampling: "assumed-compatible",
    },
  };
}
function clcrMeasuredReferenceContext(input, result) {
  const profile = window.ClcrMeasuredClearanceReferenceData?.PROFILES?.PATHWEST_CCL_2026_03_20;
  const reference = window.ClcrMeasuredClearanceReference?.evaluate({
    value: result?.absoluteMlMin, unit: "mL/min", ageYears: input.ageYears, sex: input.sex,
    bsa: input.bsaM2, bsaMethod: input.bsaMethod, durationHours: result?.durationHours,
  }, profile);
  if (!reference) return null;
  const missingFieldIds = [];
  for (const key of reference.missingFields || []) {
    if (key === "ageYears") missingFieldIds.push("age");
    if (key === "sex") missingFieldIds.push("sex");
    if (key === "bsa") {
      if (!(input.weightKg > 0)) missingFieldIds.push("weight");
      if (!(input.heightCm > 0)) missingFieldIds.push("height");
    }
  }
  return { ...reference, missingFieldIds, durationSource: input.durationSource,
    collectionAssumptions: input.collectionAssumptions,
    inputs: { serumCreatinineMgDl: input.serumCreatinineMgDl, urineCreatinineMgDl: input.urineCreatinineMgDl,
      volumeMl: input.volumeMl, durationMinutes: input.durationMinutes,
      ageYears: input.ageYears, sex: input.sex, weightKg: input.weightKg, heightCm: input.heightCm } };
}
function clcrMeasuredClearanceDetails(input, result, reference) {
  const text = (value, digits = 2) => Number.isFinite(value)
    ? String(Number(value.toFixed(digits))).replace(".", ",") : "";
  const original = reference?.indexedRange;
  const converted = reference?.absoluteRange;
  const source = reference?.source;
  const band = reference?.selectedBand;
  const bandLabel = band ? `${band.sexRequired ? band.sex === "M" ? "mężczyźni" : "kobiety" : "obie płcie"}, od ${band.minimumAgeInclusive} do poniżej ${band.maximumAgeExclusive} lat` : "";
  return `<p><strong>Jak obliczono:</strong> kreatynina w moczu ÷ kreatynina w surowicy × objętość moczu ÷ rzeczywisty czas w minutach.</p>
<p><strong>Czas użyty:</strong> ${text(result.durationHours, 6)} h = ${text(result.durationMinutes, 6)} min.${input.durationSource === "legacy-dates" ? " Odtworzono z zapisanych dat początku i końca zbiórki." : ""}</p>
<p><strong>Wydalanie kreatyniny:</strong> ${text(result.creatinineMgDay)} mg/24 h${result.creatinineMgKgDay !== null ? ` (${text(result.creatinineMgKgDay)} mg/kg/24 h)` : ""}. Samo wydalanie nie potwierdza kompletności zbiórki.</p>
${original ? `<p><strong>Zakres źródłowy:</strong> ${text(original.lower, 1)}–${text(original.upper, 1)} ${clcrEscapeHtml(original.unit)} (${clcrEscapeHtml(bandLabel)}). ${clcrEscapeHtml(reference.population?.label || "")}</p>` : ""}
${converted ? `<p><strong>Powierzchnia ciała:</strong> ${text(input.bsaM2, 3)} m² (${clcrEscapeHtml(input.bsaMethod)}). Norma w jednostce wyniku = zakres źródłowy × powierzchnia ciała / 1,73: ${text(converted.lower, 1)}–${text(converted.upper, 1)} mL/min. Granice zaokrąglono do jednego miejsca po przecinku; ocena wykorzystuje pełne wartości. W katalogu PathWest nie podano wzoru BSA.</p>` : ""}
<p><strong>Założenia zbiórki:</strong> pełna, prawidłowa zbiórka; kreatynina w surowicy odpowiadająca okresowi zbiórki. Dopuszczalny odstęp pobrania określa laboratorium.</p>
<p><strong>Interpretacja:</strong> klirens kreatyniny zwykle zawyża GFR. Wynik w zakresie nie wyklucza choroby nerek; nie przypisujemy kategorii G ani nie rozpoznajemy hiperfiltracji na podstawie przekroczenia górnej granicy.</p>
<p>Zakres według PathWest dla zbiórki dobowej.${reference?.protocolNote ? ` ${clcrEscapeHtml(reference.protocolNote)}` : ""} Jeśli laboratorium wykonujące badanie podało własną normę, preferuj ten zakres.</p>
${input.ageYears !== null && input.ageYears < 3 ? "<p>Wybrany zakres PathWest obejmuje wiek od 3 lat. Dla młodszych dzieci dostępne są odrębne normy pediatryczne.</p>" : ""}
<p><strong>Źródła:</strong> ${source?.url ? `<a href="${clcrEscapeHtml(source.url)}" target="_blank" rel="noopener noreferrer">${clcrEscapeHtml(source.label || source.title || "PathWest")}</a> · ` : ""}<a href="https://renal.testcatalog.org/show/CRCL" target="_blank" rel="noopener noreferrer">Mayo Clinic Laboratories</a>.</p>`;
}
(document
  .querySelectorAll("#clcrForm input, #clcrForm select")
  .forEach((e) => e.addEventListener("input", update)),
  document.querySelectorAll('#clcrForm input[type="checkbox"]').forEach((e) => {
    e.addEventListener("change", () => {
      typeof update == "function" && update();
    });
  }),
  document.addEventListener("DOMContentLoaded", () => {
    const e = document.getElementById("ktvToggle");
    if (e) {
      const n = () => {
        const t = document.getElementById("ktvFields");
        (t && (t.style.display = e.checked ? "block" : "none"),
          e.checked ||
            CLCR_KTV_RESULT_IDS.forEach((id) => {
              const resultElement = document.getElementById(id);
              resultElement && (resultElement.style.display = "none");
            }),
          typeof update == "function" && update());
      };
      (e.addEventListener("click", n), e.addEventListener("change", n));
    }
  }));
const maxValues = {
    age: 120,
    ageMonths: 11,
    ageDays: 28,
    weight: 300,
    height: 250,
    Scr: 20,
    CystatinC: 10,
    Ucr: 500,
    V24: 1e4,
    S_Na: 200,
    S_K: 10,
    S_Cl: 200,
    S_HCO3: 50,
    S_PO4: 20,
    S_UA: 30,
    U_Na: 300,
    U_Cl: 300,
    U_HCO3: 200,
    U_PO4: 200,
    U_UA: 200,
    U_Ca: 10,
    U_Mg: 100,
    U_Alb: 5e3,
    U_ACR: 2e4,
    U_Prot_spot: 5e4,
    U_PCR: 5e4,
    Ucr_spot: 5e4,
    Scr_spot: 2e4,
    U_Na_spot: 300,
    S_Na_spot: 200,
    U_K_spot: 200,
    S_K_spot: 15,
    U_Cl_spot: 300,
    S_Cl_spot: 200,
    U_HCO3_spot: 200,
    S_HCO3_spot: 60,
    U_PO4_spot: 200,
    S_PO4_spot: 20,
    S_Ca: 15,
    U_Ox: 120,
    U_Cit: 400,
    Ox_Cr_spot: 120,
    Cit_Cr_spot: 400,
    Ca_spot: 30,
    U_Cys: 2e3,
    U_pH: 14,
    pH24: 14,
    S_PTH: 2e3,
    S_VitD: 200,
    ktvSessionsPerWeek: 7,
    ktvDurationMinutes: 480,
    ktvUF: 10,
    ktvW: 300,
    ktvKru: 30,
    UreaPre: 400,
    UreaPost: 400,
  },
  infoTexts = {
    fullName: "Imi\u0119 i nazwisko pacjenta.",
    age: "Wiek pacjenta w latach.",
    ageMonths:
      "Pełne miesiące od ostatnich urodzin (0–11); są dodawane do wieku w latach.",
    ageDays:
      "Ukończone dni życia (0–28), używane wyłącznie w zwalidowanej ścieżce noworodka donoszonego.",
    neonatalTermStatus:
      "Wzór noworodkowy 0,31 × wzrost/Scr jest dostępny wyłącznie po potwierdzeniu urodzenia o czasie.",
    sex: "P\u0142e\u0107 pacjenta (M \u2013 m\u0119\u017Cczyzna, F \u2013 kobieta).",
    weight:
      "Masa cia\u0142a w kilogramach, u\u017Cywana w obliczeniach BSA i Cockcroft\u2013Gault.",
    height: "Wzrost w centymetrach, u\u017Cywany w obliczeniach BSA.",
    Scr: "St\u0119\u017Cenie kreatyniny w surowicy; potrzebne do oblicze\u0144 klirensu i eGFR.",
    ScrAssay:
      "Metoda oznaczenia kreatyniny. Równania eGFR zakładają standaryzację do IDMS; dla ścieżki noworodkowej wymagane jest oznaczenie enzymatyczne.",
    creatinineState:
      "Równania eGFR zakładają markery filtracji zbliżone do stanu stacjonarnego. Przy szybko zmieniającej się kreatyninie lub cystatynie C albo przy podejrzeniu AKI bieżąca interpretacja jest blokowana.",
    suspectedAKI:
      "Zaznaczenie blokuje raportowanie eGFR/eCrCl jako bieżącej funkcji nerek.",
    CystatinC:
      "Stężenie cystatyny C w mg/L, używane w równaniach eGFRcr-cys i eGFRcys.",
    CystatinCStandardization:
      "Równania wymagają oznaczenia cystatyny C identyfikowalnego do materiału ERM-DA471/IFCC.",
    CystatinCAssayMethod:
      "CKiD U25 eGFRcys opracowano z oznaczeniami nefelometrycznymi; inną metodę należy uwzględnić jako ograniczenie porównywalności.",
    Ucr: "St\u0119\u017Cenie kreatyniny w wymieszanej czasowej zbi\xF3rce moczu; niezb\u0119dne do obliczenia klirensu.",
    V24: "Całkowita objęto\u015B\u0107 czasowej zbi\xF3rki moczu w mililitrach.",
    collectionStartAt:
      "Dokładna data i godzina odrzucenia początkowej mikcji.",
    collectionEndAt:
      "Dokładna data i godzina włączenia końcowej mikcji.",
    serumSampleAt:
      "Czas pobrania kreatyniny w surowicy musi mieścić się między początkiem a końcem zbiórki.",
    spotSampleKind:
      "Pierwszy poranny mocz jest preferowany dla ACR/PCR; standardowy TmP/GFR wymaga drugiego porannego moczu.",
    spotSameSpecimen:
      "Wszystkie anality użyte we wskaźniku punktowym i kreatynina muszą pochodzić z tej samej próbki moczu.",
    spotPairedChemistry:
      "Frakcje wydalnicze wymagają analitu i kreatyniny z tej samej próbki moczu oraz równocześnie pobranej próbki krwi.",
    S_Na: "St\u0119\u017Cenie sodu w surowicy (mmol/L).",
    S_K: "St\u0119\u017Cenie potasu w surowicy (mmol/L).",
    S_Cl: "St\u0119\u017Cenie chlork\xF3w w surowicy (mmol/L).",
    S_HCO3: "St\u0119\u017Cenie wodorow\u0119glan\xF3w w surowicy (mmol/L).",
    S_PO4: "St\u0119\u017Cenie fosforu nieorganicznego (P\u1D62) w surowicy (mg/dl lub mmol/L).",
    S_UA: "St\u0119\u017Cenie kwasu moczowego w surowicy (mg/dl).",
    U_Na: "St\u0119\u017Cenie sodu w moczu (mmol/L).",
    U_K: "St\u0119\u017Cenie potasu w moczu (mmol/L).",
    U_Cl: "St\u0119\u017Cenie chlork\xF3w w moczu (mmol/L).",
    U_HCO3: "St\u0119\u017Cenie wodorow\u0119glan\xF3w w moczu (mmol/L).",
    U_PO4: "St\u0119\u017Cenie fosforu nieorganicznego (P\u1D62) w moczu, raportowane jako masa pierwiastkowego fosforu (mg P/dl).",
    U_UA: "St\u0119\u017Cenie kwasu moczowego w moczu (mg/dl).",
    U_Ca: "St\u0119\u017Cenie wapnia w moczu (mmol/L).",
    U_Mg: "St\u0119\u017Cenie magnezu w moczu (mg/L).",
    U_Prot:
      "Całkowita masa białka w całej czasowej zbiórce (mg); wynik /24 h jest przeliczany z rzeczywistego czasu.",
    U_Alb:
      "St\u0119\u017Cenie albuminy w pr\xF3bce moczu (mg/L); u\u017Cywane do obliczenia ACR.",
    U_ACR: "Stosunek albuminy do kreatyniny (mg/g), obliczany automatycznie.",
    U_Prot_spot:
      "Stężenie białka całkowitego w tej samej próbce moczu (mg/L).",
    U_PCR: "Stosunek białka całkowitego do kreatyniny (mg/g), obliczany automatycznie.",
    tmpOvernightFasting:
      "Standardowy profil TmP/GFR wymaga nocnego pozostawania na czczo.",
    tmpPairedSameTime:
      "Fosfor i kreatynina muszą pochodzić z równocześnie pobranych próbek krwi i drugiego porannego moczu.",
    S_Ca: "St\u0119\u017Cenie wapnia ca\u0142kowitego w surowicy (mg/dl lub mmol/L).",
    U_pH: "pH pojedynczej próbki moczu. Pojedynczy wynik nie potwierdza utrwalonego profilu pH ani rozpoznania.",
    stoneSpotFasting:
      "Dla oceny podejrzenia dRTA wymagany jest drugi poranny mocz pobrany na czczo.",
    stonePhPersistent:
      "Interpretacja utrwalonego profilu pH wymaga powtarzanych pomiarów, a nie pojedynczej wartości.",
    stoneUtiExcluded:
      "Wykluczenie zakażenia jest konieczne przed interpretacją zasadowego pH jako profilu wspierającego dRTA.",
    Ox_Cr_spot: "Stężenie szczawianów w tej samej próbce moczu. Jednostkę i postać masową przepisz z raportu.",
    oxalateSpotReportingEntity:
      "Wskaż, czy masa szczawianów w próbce punktowej oznacza kwas szczawiowy, czy jon szczawianowy; tych konwencji nie wolno mieszać.",
    Cit_Cr_spot:
      "St\u0119\u017Cenie cytrynian\xF3w raportowanych jako kwas cytrynowy w pr\xF3bce moczu (mg/dl).",
    S_PTH: "Parathormon w surowicy (pg/ml).",
    S_VitD: "25\u2011hydroksy\u2011witamina\xA0D w surowicy (ng/ml).",
    U_Ox: "Stężenie szczawianów w czasowej zbiórce moczu. Wybierz, czy laboratorium raportuje masę kwasu szczawiowego, czy jonu szczawianowego.",
    oxalateReportingEntity:
      "Masa molowa zależy od sposobu raportowania: kwas szczawiowy i jon szczawianowy nie są wymiennymi jednostkami masowymi.",
    U_Cit:
      "Stężenie cytrynianów raportowane jako kwas cytrynowy w czasowej zbiórce moczu (mg/dl).",
    U_Cys: "St\u0119\u017Cenie cystyny w dobowej zbi\xF3rce moczu (mg/dl).",
    pH24:
      "pH moczu z czasowej zbiórki; nie jest automatycznie traktowane jako średnia z pojedynczych mikcji.",
    stoneKnownCystinuria:
      "W rozpoznanej cystynurii obowiązują odrębne cele objętości i pH; nie są one normami przesiewowymi.",
    stoneThiolTherapy:
      "Leki tiolowe mogą zakłócać rutynowe oznaczenie cystyny; automatyczna interpretacja ilościowa jest wtedy blokowana.",
    stoneMetabolicEvaluationContext:
      "Progi EAU i cel objętości dotyczą swoistej oceny metabolicznej lub profilaktyki nawrotów kamicy, a nie każdej zbiórki wykonywanej do CrCl.",
    stoneCollectionPlausibilityReviewed:
      "Deklaracja oznacza, że wiarygodność zbiórki oceniono klinicznie, w tym z uwzględnieniem dobowego wydalania kreatyniny; kalkulator nie stosuje uniwersalnego zakresu CER.",
    stoneTwoCollectionsConfirmed:
      "EAU zaleca dwie kolejne 24-godzinne zbiórki do swoistej oceny metabolicznej. Bez potwierdzenia kalkulator pokazuje wartości, ale wstrzymuje progi.",
    ScrUnit:
      "Jednostka st\u0119\u017Cenia kreatyniny w surowicy (mg/dl lub \xB5mol/L).",
    S_Ca_unit:
      "Jednostka st\u0119\u017Cenia wapnia ca\u0142kowitego w surowicy (mg/dl lub mmol/L).",
    S_PO4_unit:
      "Jednostka st\u0119\u017Cenia fosforu nieorganicznego (P\u1D62) w surowicy (mg/dl lub mmol/L).",
    ktvToggle:
      "Zaznacz to pole, aby pokaza\u0107 sekcj\u0119 zaawansowanych oblicze\u0144 KT/V.",
    ktvModality:
      "Moduł dotyczy wyłącznie przerywanej hemodializy (IHD), nie dializy otrzewnowej ani terapii ciągłych.",
    ktvSessionsPerWeek:
      "Rzeczywista planowa częstość IHD jest potrzebna do doboru dokładnego współczynnika GFAC.",
    ktvPidiDays:
      "Rzeczywisty poprzedzający odstęp międzydializacyjny (PIDI) dla badanej sesji; nie należy wyprowadzać go wyłącznie z liczby sesji na tydzień.",
    ktvDurationMinutes:
      "Czas trwania badanej sesji dializy w minutach.",
    ktvUF:
      "Ultrafiltracja netto podczas sesji w litrach (UF, L).",
    ktvW: "Masa cia\u0142a pacjenta po zako\u0144czeniu dializy, w kilogramach (W, kg).",
    ktvUreaAnalyte:
      "Przed i po dializie musi być oznaczony ten sam analit: mocznik albo BUN.",
    ktvUreaUnit:
      "Obie próbki muszą mieć tę samą jednostkę; równanie wykorzystuje ich stosunek.",
    UreaPre:
      "Stężenie wybranego analitu przed rozpoczęciem dializy, w jednostce wspólnej dla obu próbek.",
    UreaPost:
      "Stężenie mocznika lub BUN po zakończeniu dializy, w tym samym analicie i jednostce co próbka przed dializą.",
    ktvAccessType:
      "Typ dostępu określa stałą korekty odbicia mocznika dla szacowanego eKt/Vurea: 35 min dla AVF/AVG i 22 min dla CVC.",
    ktvPostMethod:
      "Prawidłowa próbka po IHD wymaga zwalidowanego protokołu slow-flow albo stop-dialysate-flow; u dzieci stosowana jest konserwatywnie tylko metoda slow-flow.",
    ktvSameSession:
      "Próbki przed i po muszą pochodzić z tej samej ocenianej sesji IHD.",
    ktvPreBeforeDialysis:
      "Próbkę przed należy pobrać bezpośrednio przed rozpoczęciem ocenianej sesji.",
    ktvPreNoDilution:
      "Sól, heparyna lub inny płyn podany przed pobraniem może rozcieńczyć próbkę i zniekształcić wynik.",
    ktvKru:
      "Resztkowy klirens mocznika (Kru) w ml/min/1,73 m². Progi sesyjne 1,2/1,4 wymagają aktualnego Kru <2.",
    ktvKruMeasuredAt:
      "Pomiar Kru uznaje się za aktualny do 3 miesięcy; przy zmianie diurezy wymaga wcześniejszej kontroli.",
    ktvTreatmentsDelivered:
      "Ocena progowa pojedynczej sesji wymaga potwierdzenia, że cały oceniany schemat realizowano regularnie bez skracania zabiegów.",
  };
window.ClcrInfoTexts = Object.freeze({ ...infoTexts });
document.addEventListener("DOMContentLoaded", () => {
  ((window.currentVersion = ""),
    document.querySelectorAll('#clcrForm input[type="number"]').forEach((e) => {
      const n = document.createElement("div");
      ((n.className = "validation-message"), e.parentNode.appendChild(n));
    }));
});
function validateField(e) {
  const n = e.id,
    t = parseFloat(e.value),
    o = e.parentNode.querySelector(".validation-message");
  if ($("formulaPicker")?.value === "Ox_mgkg" && n.startsWith("OXDZM_")) {
    const outcome = evaluateClcrOxDzm(), invalid = outcome.invalidIds?.includes(n) === true;
    e.classList.toggle("error", invalid);
    e.setAttribute("aria-invalid", String(invalid));
    if (o) o.textContent = invalid ? outcome.error || outcome.message || "Sprawdź wpisane dane." : "";
    return !invalid;
  }
  if ($("formulaPicker")?.value === "Ca_Cit" && n.startsWith("CACIT_")) {
    const outcome = evaluateClcrCaCit(), invalid = outcome.invalidIds?.includes(n) === true;
    e.classList.toggle("error", invalid);
    e.setAttribute("aria-invalid", String(invalid));
    if (o) o.textContent = invalid ? outcome.error || outcome.message || "Sprawdź wpisane dane." : "";
    return !invalid;
  }
  if ($("formulaPicker")?.value === "Cit_mgkg" && n.startsWith("CITDZM_")) {
    const outcome = evaluateClcrCitDzm(), invalid = outcome.invalidIds?.includes(n) === true;
    e.classList.toggle("error", invalid);
    e.setAttribute("aria-invalid", String(invalid));
    if (o) o.textContent = invalid ? outcome.error || outcome.message || "Sprawdź wpisane dane." : "";
    return !invalid;
  }
  if ($("formulaPicker")?.value === "AGs" && ["S_Na", "S_Cl", "S_HCO3", "S_Albumin", "S_Albumin_unit"].includes(n)) {
    const outcome = evaluateClcrSerumAnionGap();
    const invalid = (outcome.invalidIds || []).includes(n);
    e.classList.toggle("error", invalid); e.setAttribute("aria-invalid", String(invalid));
    if (o) o.textContent = invalid ? outcome.correction?.error || outcome.message || "Sprawdź wpisane stężenie." : "";
    return !invalid;
  }
  if ($("formulaPicker")?.value === "K_frac" && ["U_K", "U_Na"].includes(n)) {
    const outcome = evaluateClcrPotassiumIndex();
    const invalid = outcome.valid !== true && (outcome.invalidIds || []).includes(n);
    e.classList.toggle("error", invalid); e.setAttribute("aria-invalid", String(invalid));
    if (o) o.textContent = invalid ? outcome.message : "";
    return !invalid;
  }
  if ($("formulaPicker")?.value === "B_Cr" && (n.startsWith("BCR_") || $("BCR_inputMode")?.value === "legacy" && ["U_Prot", "Ucr", "V24"].includes(n))) {
    const outcome = evaluateClcrProteinCreatinine();
    const fields = { "invalid-protein": "BCR_protein", "invalid-protein-unit": "BCR_proteinUnit",
      "invalid-legacy-protein": "U_Prot", "invalid-legacy-volume": "V24",
      "invalid-creatinine": $("BCR_inputMode")?.value === "legacy" ? "Ucr" : "BCR_creatinine", "invalid-creatinine-unit": "BCR_creatinineUnit",
      "invalid-reported-value": "BCR_reportedValue", "invalid-reported-unit": "BCR_reportedUnit" };
    const invalid = outcome.valid !== true && fields[outcome.reasonCode] === n;
    e.classList.toggle("error", invalid); e.setAttribute("aria-invalid", String(invalid));
    if (o) o.textContent = invalid ? outcome.message : "";
    return !invalid;
  }
  if ($("formulaPicker")?.value === "PO4_Cr" && n.startsWith("PICR_")) {
    const outcome = evaluateClcrPhosphorusCreatinine();
    const fields = { "invalid-phosphorus": "PICR_phosphorus", "invalid-phosphorus-unit": "PICR_phosphorusUnit",
      "invalid-creatinine": "PICR_creatinine", "invalid-creatinine-unit": "PICR_creatinineUnit",
      "invalid-reported-value": "PICR_reportedValue", "invalid-reported-unit": "PICR_reportedUnit" };
    const invalid = outcome.valid !== true && fields[outcome.reasonCode] === n;
    e.classList.toggle("error", invalid); e.setAttribute("aria-invalid", String(invalid));
    if (o) o.textContent = invalid ? outcome.message : "";
    return !invalid;
  }
  if ($("formulaPicker")?.value === "Mg_Ca" && n.startsWith("MGCA_")) {
    const outcome = evaluateClcrMagnesiumCalcium();
    const fields = { "invalid-magnesium": "MGCA_magnesium", "invalid-magnesium-unit": "MGCA_magnesiumUnit",
      "invalid-calcium": "MGCA_calcium", "invalid-calcium-unit": "MGCA_calciumUnit",
      "invalid-reported-value": "MGCA_reportedValue", "invalid-reported-unit": "MGCA_reportedUnit" };
    const invalid = outcome.valid !== true && fields[outcome.reasonCode] === n;
    e.classList.toggle("error", invalid); e.setAttribute("aria-invalid", String(invalid));
    if (o) o.textContent = invalid ? outcome.message : "";
    return !invalid;
  }
  if ($("formulaPicker")?.value === "Ca_Cr" && n.startsWith("CACR_DZM_")) {
    const outcome = evaluateClcrCacrDzm();
    const fields = { "invalid-calcium": "CACR_DZM_calcium", "invalid-calcium-unit": "CACR_DZM_calciumUnit",
      "invalid-creatinine": "CACR_DZM_creatinine", "invalid-creatinine-unit": "CACR_DZM_creatinineUnit",
      "invalid-reported-value": "CACR_DZM_reportedValue", "invalid-reported-unit": "CACR_DZM_reportedUnit" };
    const invalid = outcome.valid !== true && fields[outcome.reasonCode] === n;
    e.classList.toggle("error", invalid); e.setAttribute("aria-invalid", String(invalid));
    if (o) o.textContent = invalid ? outcome.message : "";
    return !invalid;
  }
  if ($("formulaPicker")?.value === "KM_Cr" && n.startsWith("URCR_")) {
    const outcome = evaluateClcrUrateCreatinine(), invalid = outcome.invalidIds?.includes(n) === true;
    const control = $(n);
    if (control) { control.classList.toggle("error", invalid); control.setAttribute("aria-invalid", String(invalid)); }
    return !invalid;
  }
  if ($("formulaPicker")?.value === "K_mmol_d" && n.startsWith("K_")) {
    const outcome = evaluateClcrPotassiumDzm(), invalid = outcome.invalidIds?.includes(n) === true;
    e.classList.toggle("error", invalid);
    e.setAttribute("aria-invalid", String(invalid));
    if (o) o.textContent = invalid ? outcome.error : "";
    return !invalid;
  }
  if ($("formulaPicker")?.value === "Na_mmol_d" && n.startsWith("Na_")) {
    const outcome = evaluateClcrSodiumDzm(), invalid = outcome.invalidIds?.includes(n) === true;
    e.classList.toggle("error", invalid);
    e.setAttribute("aria-invalid", String(invalid));
    if (o) o.textContent = invalid ? outcome.error : "";
    return !invalid;
  }
  if ($("formulaPicker")?.value === "KTV" && window.VildaClcrKtv?.FIELD_IDS.includes(n) && typeof window.evaluateClcrKtv === "function") {
    const outcome = window.evaluateClcrKtv(), invalid = outcome.invalidIds?.includes(n) === true;
    e.classList.toggle("error", invalid);
    e.setAttribute("aria-invalid", String(invalid));
    if (o) o.textContent = invalid ? outcome.error : "";
    return !invalid;
  }
  if ($("formulaPicker")?.value === "Prot_mgkg" && n.startsWith("Prot_")) {
    const outcome = evaluateClcrProteinDzm(), invalid = outcome.invalidIds?.includes(n) === true;
    e.classList.toggle("error", invalid);
    e.setAttribute("aria-invalid", String(invalid));
    if (o) o.textContent = invalid ? outcome.error : "";
    return !invalid;
  }
  if ($("formulaPicker")?.value === "PO4_mgkg" && n.startsWith("PO4_")) {
    const outcome = evaluateClcrPo4Dzm(), invalid = outcome.invalidIds?.includes(n) === true;
    e.classList.toggle("error", invalid);
    e.setAttribute("aria-invalid", String(invalid));
    if (o) o.textContent = invalid ? outcome.error : "";
    return !invalid;
  }
  if ($("formulaPicker")?.value === "Mg_mgkg" && (["weight", "height"].includes(n) || n.startsWith("MG_"))) {
    const outcome = evaluateClcrMgDzm(), invalid = outcome.invalidIds?.includes(n) === true;
    if (o) o.textContent = invalid ? outcome.error : "";
    e.classList.toggle("error", invalid);
    return !invalid;
  }
  if ($("formulaPicker")?.value === "Ca_mgkg" && (n === "weight" || n.startsWith("CA_"))) {
    const outcome = evaluateClcrCaDzm(), invalid = outcome.invalidIds?.includes(n) === true;
    if (o) o.textContent = invalid ? outcome.error : "";
    e.classList.toggle("error", invalid);
    return !invalid;
  }
  if ($("formulaPicker")?.value === "UA_mgkg" && (n === "weight" || n.startsWith("UA_"))) {
    const outcome = evaluateClcrUa(), invalid = outcome.invalidIds?.includes(n) === true;
    if (o) o.textContent = invalid ? outcome.error : "";
    e.classList.toggle("error", invalid);
    return !invalid;
  }
  if (!e.value)
    return (o && (o.textContent = ""), e.classList.remove("error"), !0);
  if (isNaN(t))
    return (
      o && (o.textContent = "Nieprawid\u0142owa liczba"),
      e.classList.add("error"),
      !1
    );
  if (
    (n === "age" || n === "ageMonths" || n === "ageDays") &&
    !Number.isInteger(t)
  )
    return (
      o && (o.textContent = "Wiek musi być podany jako liczba całkowita"),
      e.classList.add("error"),
      !1
    );
  if (t < 0)
    return (
      o && (o.textContent = "Warto\u015B\u0107 nie mo\u017Ce by\u0107 ujemna"),
      e.classList.add("error"),
      !1
    );
  if (n === "Scr") {
    let a = t;
    const s = document.getElementById("ScrUnit");
    if (
      ((s ? s.value : "mg/dl") === "umol" && (a = t / 88.4),
      maxValues.Scr !== void 0 && a > maxValues.Scr)
    )
      return (
        o && (o.textContent = "Warto\u015B\u0107 wydaje si\u0119 zbyt wysoka"),
        e.classList.add("error"),
        !1
      );
  } else if (n === "S_Ca") {
    let a = t;
    const s = document.getElementById("S_Ca_unit");
    if (
      ((s ? s.value : "mg/dl") === "mmol/L" && (a = t * 4),
      maxValues.S_Ca !== void 0 && a > maxValues.S_Ca)
    )
      return (
        o && (o.textContent = "Warto\u015B\u0107 wydaje si\u0119 zbyt wysoka"),
        e.classList.add("error"),
        !1
      );
  } else if (n === "S_PO4") {
    let a = t;
    const s = document.getElementById("S_PO4_unit");
    if (
      ((s ? s.value : "mg/dl") === "mmol/L" && (a = t * 3.1),
      maxValues.S_PO4 !== void 0 && a > maxValues.S_PO4)
    )
      return (
        o && (o.textContent = "Warto\u015B\u0107 wydaje si\u0119 zbyt wysoka"),
        e.classList.add("error"),
        !1
      );
  } else if (n === "U_Alb" && $("U_Alb_unit")?.value === "mg/dL" && t * 10 > maxValues.U_Alb) {
    if (o) o.textContent = "Wartość wydaje się zbyt wysoka";
    e.classList.add("error");
    return false;
  } else if (n === "U_Prot_spot" && t * ({ "mg/L": 1, "mg/dL": 10, "g/L": 1000 }[$("U_Prot_spot_unit")?.value || "mg/L"] || 1) > maxValues.U_Prot_spot) {
    if (o) o.textContent = "Wartość wydaje się zbyt wysoka";
    e.classList.add("error");
    return false;
  } else if ($("formulaPicker")?.value === "CaCr_spot" && ["Ca_spot", "Ucr_spot"].includes(n)) {
    // Ca/Cr validates finite, nonnegative concentrations in its own engine.
    // A unitless legacy ceiling (Ca=30) cannot reject equivalent mg/dL and
    // mmol/L values differently; other formulas retain their existing limits.
  } else if ($("formulaPicker")?.value === "OxCr_spot" && ["Ox_Cr_spot", "Ucr_spot"].includes(n)) {
    // The Ox/Cr engine validates finite concentrations consistently across units.
  } else if ($("formulaPicker")?.value === "CitCr_spot" && ["Cit_Cr_spot", "Ucr_spot"].includes(n)) {
    // The Cit/Cr engine validates concentrations in their declared units.
  } else if ($("formulaPicker")?.value === "FENa_spot" && ["U_Na_spot", "S_Na_spot", "Ucr_spot", "Scr_spot"].includes(n)) {
    // FENa validates its four finite concentrations in their declared units.
    // A unitless ceiling must not reject equivalent creatinine concentrations.
  } else if ($("formulaPicker")?.value === "FEK_spot" && ["U_K_spot", "S_K_spot", "Ucr_spot", "Scr_spot"].includes(n)) {
    // FEK validates its four finite concentrations in their declared units.
    // No source supports a unitless ceiling on these concentration controls.
  } else if ($("formulaPicker")?.value === "FECl_spot" && ["U_Cl_spot", "S_Cl_spot", "Ucr_spot", "Scr_spot"].includes(n)) {
    // The FECl engine validates finite concentrations in their declared units.
    // A unitless legacy maximum must not reject an equivalent unit choice.
  } else if ($("formulaPicker")?.value === "FEHCO3_spot" && ["U_HCO3_spot", "S_HCO3_spot", "Ucr_spot", "Scr_spot"].includes(n)) {
    // The FEHCO₃ evaluator validates finite concentrations and units. A raw
    // unitless ceiling must not reject an equivalent physical measurement.
  } else if ($("formulaPicker")?.value === "AGu_spot" && ["U_Na_spot", "U_K_spot", "U_Cl_spot"].includes(n)) {
    // UAG validates three finite, nonnegative urine concentrations.
  } else if ($("formulaPicker")?.value === "TMP_GFR" && ["U_PO4_spot", "S_PO4_spot", "Ucr_spot", "Scr_spot"].includes(n)) {
    // The audited engine validates declared units and the resulting TRP.
    // A legacy unitless ceiling must not reject equivalent concentrations.
  } else if (maxValues[n] !== void 0 && t > maxValues[n])
    return (
      o && (o.textContent = "Warto\u015B\u0107 wydaje si\u0119 zbyt wysoka"),
      e.classList.add("error"),
      !1
    );
  return (o && (o.textContent = ""), e.classList.remove("error"), !0);
}
function validateClcrAgeContext(e) {
  // Cit/Cr reference bands use completed years; zero years needs no extra
  // months or days to select the source's birth–<3-years interval.
  if (["CitCr_spot", "FENa_spot", "FEK_spot", "FECl_spot", "FEHCO3_spot", "AGu_spot", "TMP_GFR", "pH_spot", "pH24", "KTV", "UA_mgkg", "Ca_mgkg", "Mg_mgkg", "PO4_mgkg", "Prot_mgkg", "Ox_mgkg", "Na_mmol_d", "K_mmol_d", "KM_Cr", "Ca_Cr", "Mg_Ca", "PO4_Cr", "B_Cr", "K_frac", "AGs"].includes($("formulaPicker")?.value)) return;
  const n = document.getElementById("age"),
    t = document.getElementById("ageMonths");
  if (!n || (n.value || "").trim() === "") return;
  if (e && e.valid) return;
  const o = t && t.parentNode ? t.parentNode.querySelector(".validation-message") : null;
  t && t.classList.add("error");
  if (o)
    o.textContent =
      Number(n.value) === 0 && (!t || (t.value || "").trim() === "")
        ? "U pacjenta w wieku 0 lat podaj pełne miesiące (0–11)"
        : "Nieprawidłowa wartość wieku w latach, miesiącach lub dniach życia";
}
function canComputeFormula(e) {
  const n = typeof FORMULAS < "u" ? FORMULAS.find((t) => t.id === e) : null;
  if (!n) return !1;
  if (e === "KTV" && !window.__CLCR_TEST_LEGACY_BROAD && typeof window.evaluateClcrKtv === "function") return window.evaluateClcrKtv().valid === true;
  if (e === "ACR") return evaluateClcrAcr().valid === true;
  if (e === "PCR") return evaluateClcrPcr().valid === true;
  if (e === "CaCr_spot") return evaluateClcrCacr().valid === true;
  if (e === "Ca_Cr") return evaluateClcrCacrDzm().valid === true;
  if (e === "B_Cr") return evaluateClcrProteinCreatinine().valid === true;
  if (e === "AGs") return evaluateClcrSerumAnionGap().valid === true;
  if (e === "K_frac") return evaluateClcrPotassiumIndex().valid === true;
  if (e === "PO4_Cr") return evaluateClcrPhosphorusCreatinine().valid === true;
  if (e === "Mg_Ca") return evaluateClcrMagnesiumCalcium().valid === true;
  if (e === "OxCr_spot") return evaluateClcrOxcr().valid === true;
  if (e === "CitCr_spot") return evaluateClcrCitcr().valid === true;
  if (e === "FENa_spot") return evaluateClcrFena().valid === true;
  if (e === "FEK_spot") return evaluateClcrFek().valid === true;
  if (e === "FECl_spot") return evaluateClcrFecl().valid === true;
  if (e === "FEHCO3_spot") return evaluateClcrFehco3().valid === true;
  if (e === "AGu_spot") return evaluateClcrUag().valid === true;
  if (e === "TMP_GFR") return evaluateClcrTmpGfr().valid === true;
  if (e === "pH24") return evaluateClcrPhDzm().valid === true;
  if (e === "pH_spot") return evaluateClcrPh().valid === true;
  if (e === "Ca_mgkg") return evaluateClcrCaDzm().valid === true;
  if (e === "Mg_mgkg") return evaluateClcrMgDzm().valid === true;
  if (e === "PO4_mgkg") return evaluateClcrPo4Dzm().valid === true;
  if (e === "KM_Cr") return evaluateClcrUrateCreatinine().valid === true;
  if (e === "K_mmol_d") return evaluateClcrPotassiumDzm().valid === true;
  if (e === "Na_mmol_d") return evaluateClcrSodiumDzm().valid === true;
  if (e === "Prot_mgkg") return evaluateClcrProteinDzm().valid === true;
  if (e === "Ox_mgkg") return evaluateClcrOxDzm().valid === true;
  if (e === "Ca_Cit") return evaluateClcrCaCit().valid === true;
  if (e === "Cit_mgkg") return evaluateClcrCitDzm().valid === true;
  if (e === "UA_mgkg") return evaluateClcrUa().valid === true;
  if (
    window.ClcrClinicalSafety &&
    typeof window.ClcrClinicalSafety.formulaSafety == "function"
  ) {
    const t = readClcrFormulaAge(e),
      resolution = resolveClcrCalculationAssumptions(e),
      o = resolution.calculationContext.markerPolicy,
      a = {
        termStatus:
          document.getElementById("neonatalTermStatus")?.value || "",
        bodyWeightKg:
          document.getElementById("weight")?.value || "",
        scrAssay:
          document.getElementById("ScrAssay")?.value || "",
      };
    if (!resolution.allowed || !window.ClcrClinicalSafety.formulaSafety(e, t, o, a).eligible) return !1;
  }
  if (e === "cl24") {
    return window.ClcrClinicalSafety?.computeTimedCreatinineClearance(readCl24CalculationInput()).ok === true;
  }
  return n.requires.every((t) => {
        const o = document.getElementById(t);
        if (!o) return !1;
        if (t === "Cl24DurationHours") {
          const timing = window.ClcrCollectionDuration?.readFromDocument(document);
          return timing?.valid === true && timing.complete === true;
        }
        if (e === "AGu_spot" && t === "spotSameSpecimen") {
          return typeof window.ClcrUiWorkflow?.uagSpecimenConfirmed === "function"
            ? window.ClcrUiWorkflow.uagSpecimenConfirmed()
            : o.checked || !!document.getElementById("spotPairedChemistry")?.checked;
        }
        if (o.type === "checkbox") return o.checked;
        if (o.tagName === "SELECT") return o.value !== "" && o.value != null;
        if (o.type === "datetime-local")
          return (o.value || "").trim() !== "";
        const a = o.value;
        if (a === "" || a == null) return !1;
        const s = +a;
        const p = new Set([
          "age",
          "ageMonths",
          "ageDays",
          "ktvUF",
          "U_Alb",
          "U_Prot_spot",
          "U_Na_spot",
          "U_K_spot",
          "U_Cl_spot",
          "U_HCO3_spot",
        ]);
        return !Number.isNaN(s) && (p.has(t) ? s >= 0 : s > 0);
      });
}
function readClcrFormulaAge(formulaId) {
  const clinical = window.ClcrClinicalSafety;
  if (!clinical || typeof clinical.readAgeFromDocument !== "function") return null;
  // Ignore months for this calculation, without overwriting the canonical
  // patient input (including restored months used by the other formulas).
  return formulaId === "cg_norm" && typeof clinical.parseAge === "function"
    ? clinical.parseAge(document.getElementById("age")?.value || "", 0)
    : clinical.readAgeFromDocument(document);
}
// ACR has its own input source. A laboratory ratio never fabricates urine
// concentrations, and an unchecked legacy checkbox is not a negative fact.
function readClcrAcrInput({ concentrationOnly = false } = {}) {
  const age = readClcrFormulaAge("ACR");
  const specimen = $("ACR_same_specimen")?.value || "";
  const legacyAnswer = $("ui_spotSameSpecimen_answer")?.value || "";
  const legacyNo = legacyAnswer === "no";
  return {
    mode: !concentrationOnly && $("ACR_entry_mode")?.value === "direct" ? "direct" : "concentration",
    albuminValue: $("U_Alb")?.value ?? "",
    albuminUnit: $("U_Alb_unit") ? $("U_Alb_unit").value : "mg/L",
    creatinineValue: $("Ucr_spot")?.value ?? "",
    creatinineUnit: $("Ucr_spot_unit") ? $("Ucr_spot_unit").value : "mg/dl",
    reportedValue: $("ACR_reported")?.value ?? "",
    reportedUnit: $("ACR_reported_unit") ? $("ACR_reported_unit").value : "mg/g",
    ageYears: age?.valid ? age.exactYears : null,
    sameSpecimen: specimen === "different" ? "different" : specimen === "confirmed" ? "confirmed"
      : legacyNo ? "different" : legacyAnswer === "unknown" ? "assumed"
        : $("spotSameSpecimen")?.checked || legacyAnswer === "yes" ? "confirmed" : "assumed",
    sampleType: $("spotSampleKind")?.value || "",
    confounders: [["spotMenstruation", "menstruation"], ["spotHematuria", "hematuria"],
      ["spotInfection", "infection"], ["spotExercise", "exercise"], ["spotAcuteIllness", "acuteIllness"]]
      .filter(([id]) => !!$(id)?.checked).map(([, key]) => key),
  };
}
function evaluateClcrAcr(options) {
  return window.VildaClcrAcr?.evaluate(readClcrAcrInput(options), window.VildaClcrAcrReferenceData?.getProfile("KDIGO_ACR_2024"))
    || { valid: false, reasonCode: "ACR_UNAVAILABLE" };
}
function evaluateClcrPcr(options) {
  const engine = window.VildaClcrPcr;
  return engine?.evaluate(engine.readInputFromDocument(document, options), window.VildaClcrPcrReferenceData?.getProfile("KDIGO_PCR_2024_2025"))
    || { valid: false, reasonCode: "PCR_UNAVAILABLE", message: "Nie można obliczyć PCR. Odśwież aplikację." };
}
function evaluateClcrCacrDzm(options) {
  const engine = window.VildaClcrCacr;
  return engine?.readDzmInputFromDocument && engine.evaluate(engine.readDzmInputFromDocument(document, options), window.VildaClcrCacrReferenceData?.getProfile("ARUP_CACR_DZM_2026_11"))
    || { valid: false, reasonCode: "CACR_DZM_UNAVAILABLE", message: "Nie można obliczyć Ca/Cr z DZM. Odśwież aplikację." };
}
function evaluateClcrProteinCreatinine(options) {
  const engine = window.VildaClcrProteinCreatinine;
  return engine?.readInputFromDocument && engine.evaluate(engine.readInputFromDocument(document, options), window.VildaClcrProteinCreatinineData?.getProfile("BCR_DZM_2026_11"))
    || { valid: false, reasonCode: "BCR_UNAVAILABLE", message: "Nie można obliczyć B/Cr z DZM. Odśwież aplikację." };
}
function evaluateClcrSerumAnionGap(options) {
  const engine = window.VildaClcrSerumAnionGap;
  const age = window.ClcrClinicalSafety?.readAgeFromDocument(document);
  const settings = options || { context: window.ClcrSerumAnionGapSession?.readContext?.() || { ageYears: age?.valid ? age.ageYears : null } };
  return engine?.readInputFromDocument && engine.evaluate(engine.readInputFromDocument(document, settings), window.VildaClcrSerumAnionGapData?.getProfile("MAYO_ELPSR_AGS_2026_11"))
    || { valid: false, canSave: false, reasonCode: "AGS_UNAVAILABLE", message: "Nie można obliczyć AG. Odśwież aplikację." };
}
function evaluateClcrPotassiumIndex(options) {
  const engine = window.VildaClcrPotassiumIndex;
  const settings = options || { context: window.ClcrPotassiumIndexSession?.readContext?.() || {} };
  return engine?.readInputFromDocument && engine.evaluate(engine.readInputFromDocument(document, settings), window.VildaClcrPotassiumIndexData?.getProfile("KFR_2026_11"))
    || { valid: false, reasonCode: "KFR_UNAVAILABLE", message: "Nie można obliczyć K/(K+Na). Odśwież aplikację." };
}
function evaluateClcrPhosphorusCreatinine(options) {
  const engine = window.VildaClcrPhosphorusCreatinine;
  return engine?.readInputFromDocument && engine.evaluate(engine.readInputFromDocument(document, options), window.VildaClcrPhosphorusCreatinineData?.getProfile("PICR_DZM_2026_11"))
    || { valid: false, reasonCode: "PICR_UNAVAILABLE", message: "Nie można obliczyć Pᵢ/Cr z DZM. Odśwież aplikację." };
}
function evaluateClcrMagnesiumCalcium(options) {
  const engine = window.VildaClcrMagnesiumCalcium;
  if (!engine?.readInputFromDocument || typeof engine.evaluate !== "function")
    return { valid: false, reasonCode: "MGCA_UNAVAILABLE", message: "Nie można obliczyć Mg/Ca z DZM. Odśwież aplikację." };
  const input = engine.readInputFromDocument(document, options), vault = window.__vildaClcrVersionValueVault;
  const aliases = { "g/g": "mg/mg", "mol/mol": "mmol/mmol" };
  const originalUnit = vault && Object.hasOwn(vault, "MGCA_reportedUnitOriginal") ? vault.MGCA_reportedUnitOriginal : "";
  // The visible selector has two canonical choices. Keep an imported report's
  // equivalent spelling as evidence until the user changes its unit meaning.
  if (input.mode === "direct" && Object.hasOwn(aliases, originalUnit) &&
      aliases[originalUnit] === (Object.hasOwn(aliases, input.reportedUnit) ? aliases[input.reportedUnit] : input.reportedUnit)) input.reportedUnit = originalUnit;
  return engine.evaluate(input, window.VildaClcrMagnesiumCalciumData?.getProfile("MGCA_DZM_2026_11"));
}
function evaluateClcrCacr(options) {
  const engine = window.VildaClcrCacr;
  return engine?.evaluate(engine.readInputFromDocument(document, options), window.VildaClcrCacrReferenceData?.getProfile("MAYO_CACR3_RANDOM_2026_10"))
    || { valid: false, reasonCode: "CACR_UNAVAILABLE", message: "Nie można obliczyć Ca/Cr. Odśwież aplikację." };
}
function evaluateClcrOxcr(options) {
  const engine = window.VildaClcrOxcr;
  return engine?.evaluate(engine.readInputFromDocument(document, options), window.VildaClcrOxcrReferenceData?.DEFAULT_POLICY)
    || { valid: false, reasonCode: "OXCR_UNAVAILABLE", message: "Nie można obliczyć Ox/Cr. Odśwież aplikację." };
}
function evaluateClcrCitcr(options) {
  const engine = window.VildaClcrCitcr;
  return engine?.evaluate(engine.readInputFromDocument(document, options), window.VildaClcrCitcrReferenceData?.DEFAULT_POLICY)
    || { valid: false, reasonCode: "CITCR_UNAVAILABLE", message: "Nie można obliczyć Cit/Cr. Odśwież aplikację." };
}
function evaluateClcrFena() {
  const engine = window.VildaClcrFena;
  return engine?.evaluate(engine.readInputFromDocument(document), window.VildaClcrFenaReferenceData?.DEFAULT_POLICY)
    || { valid: false, errorCode: "FENA_UNAVAILABLE", error: "Nie można obliczyć FENa. Odśwież aplikację." };
}
function evaluateClcrFek() {
  const engine = window.VildaClcrFek;
  return engine?.evaluate(engine.readInputFromDocument(document), window.VildaClcrFekReferenceData?.DEFAULT_POLICY)
    || { valid: false, errorCode: "FEK_UNAVAILABLE", error: "Nie można obliczyć FEK. Odśwież aplikację." };
}
function evaluateClcrFecl() {
  const engine = window.VildaClcrFecl;
  return engine?.evaluate(engine.readInputFromDocument(document), window.VildaClcrFeclReferenceData?.DEFAULT_POLICY)
    || { valid: false, errorCode: "FECL_UNAVAILABLE", error: "Nie można obliczyć FECl. Odśwież aplikację." };
}
function evaluateClcrUag() {
  const engine = window.VildaClcrUag;
  return engine?.evaluate(engine.readInputFromDocument(document), window.VildaClcrUagReferenceData?.DEFAULT_POLICY)
    || { valid: false, errorCode: "UAG_UNAVAILABLE", error: "Nie można obliczyć UAG. Odśwież aplikację." };
}

function evaluateClcrUrateCreatinine() {
  const engine = window.VildaClcrUrateCreatinine;
  if (!engine) return { valid: false, errorCode: "URCR_UNAVAILABLE", error: "Nie można obliczyć KM/Cr. Odśwież aplikację." };
  let input = engine.readInputFromDocument(document);
  if (window.ClcrUiWorkflow?.state.legacyBroad) {
    // The broad historical workspace owns its shared mg/dL fields. Neither
    // a dormant dedicated result nor a new random-sample default qualifies it.
    const vault = window.__vildaClcrVersionValueVault || {};
    const values = Object.fromEntries(engine.CONTEXT_FIELD_IDS.filter(id => !id.startsWith("URCR_")).flatMap(id => {
      const control = $(id);
      return control ? [[id, control.type === "checkbox" ? control.checked : control.value]] : Object.hasOwn(vault, id) ? [[id, vault[id]]] : [];
    }));
    Object.assign(values, { URCR_inputMode: "concentration", URCR_uricAcid: $("U_UA")?.value ?? "", URCR_uricAcidUnit: "mg/dL",
      URCR_creatinine: $("Ucr")?.value ?? "", URCR_creatinineUnit: "mg/dL", URCR_specimen: "unknown", URCR_outputUnit: "mmol/mmol" });
    input = engine.inputFromValues(values);
  }
  return engine.compute(input, window.ClcrUrateCreatinineReferenceData?.DATA);
}

function evaluateClcrPotassiumDzm() {
  const engine = window.VildaClcrPotassiumDzm;
  if (!engine) return { valid: false, errorCode: "POTASSIUM_UNAVAILABLE", error: "Nie można obliczyć wydalania potasu. Odśwież aplikację." };
  let input = engine.readInputFromDocument(document);
  if (window.ClcrUiWorkflow?.state.legacyBroad) {
    // Broad legacy workspaces keep their own concentration, mL volume and
    // recorded clock. Never replace them with dormant dedicated-form values.
    const vault = window.__vildaClcrVersionValueVault || {};
    const values = Object.fromEntries(engine.CONTEXT_FIELD_IDS.flatMap(id => {
      const control = $(id);
      return control ? [[id, control.type === "checkbox" ? control.checked : control.value]] : Object.hasOwn(vault, id) ? [[id, vault[id]]] : [];
    }));
    const duration = window.ClcrCollectionDuration?.readFromDocument(document);
    const rawHours = $("Cl24DurationHours")?.value;
    const rawSource = $("Cl24DurationSource")?.value;
    Object.assign(values, { K_inputMode: "concentration", K_concentration: $("U_K")?.value || "",
      K_volume: $("V24")?.value || "", K_volumeUnit: "mL", K_outputUnit: "mmol/24h",
      // Only the shared adapter can qualify a blank NEW clock as 24 h.
      // Preserve explicit text (including invalid/tiny values) and old gaps.
      K_collectionHours: String(rawHours ?? "").trim() ? rawHours : duration?.valid ? String(duration.hours) : "",
      K_collectionSource: rawSource === "invalid" ? rawSource : duration?.source || rawSource || "historical-missing" });
    input = engine.inputFromValues(values);
  }
  return engine.evaluate(input, window.ClcrPotassiumDzmReferenceData?.DEFAULT_POLICY);
}

function evaluateClcrSodiumDzm() {
  const engine = window.VildaClcrSodiumDzm;
  if (!engine) return { valid: false, errorCode: "SODIUM_UNAVAILABLE", error: "Nie można obliczyć wydalania sodu. Odśwież aplikację." };
  let input = engine.readInputFromDocument(document);
  if (window.ClcrUiWorkflow?.state.legacyBroad) {
    // Broad legacy workspaces keep their own concentration, mL volume and
    // recorded clock. Never replace them with dormant dedicated-form values.
    const vault = window.__vildaClcrVersionValueVault || {};
    const values = Object.fromEntries(engine.CONTEXT_FIELD_IDS.flatMap(id => {
      const control = $(id);
      return control ? [[id, control.type === "checkbox" ? control.checked : control.value]] : Object.hasOwn(vault, id) ? [[id, vault[id]]] : [];
    }));
    const duration = window.ClcrCollectionDuration?.readFromDocument(document);
    const rawHours = $("Cl24DurationHours")?.value;
    const rawSource = $("Cl24DurationSource")?.value;
    Object.assign(values, { Na_inputMode: "concentration", Na_concentration: $("U_Na")?.value || "",
      Na_volume: $("V24")?.value || "", Na_volumeUnit: "mL", Na_outputUnit: "mmol/24h",
      // Only the shared adapter can qualify a blank NEW clock as 24 h.
      // Preserve explicit text (including invalid/tiny values) and old gaps.
      Na_collectionHours: String(rawHours ?? "").trim() ? rawHours : duration?.valid ? String(duration.hours) : "",
      Na_collectionSource: rawSource === "invalid" ? rawSource : duration?.source || rawSource || "historical-missing" });
    input = engine.inputFromValues(values);
  }
  return engine.evaluate(input, window.ClcrSodiumDzmReferenceData?.DEFAULT_POLICY);
}

function evaluateClcrOxDzm() {
  const engine = window.VildaClcrOxDzm;
  if (!engine) return { valid: false, canSave: false, errorCode: "OX_DZM_UNAVAILABLE", error: "Nie można obliczyć wydalania szczawianów. Odśwież aplikację." };
  let input = engine.readInputFromDocument(document);
  if (window.ClcrUiWorkflow?.state.legacyBroad) {
    // A broad legacy workspace owns mg/dL concentration, mL volume and its
    // recorded duration. Never use dormant dedicated-form fields here.
    const vault = window.__vildaClcrVersionValueVault || {};
    const values = Object.fromEntries(engine.CONTEXT_FIELD_IDS.flatMap(id => {
      const control = $(id);
      return control ? [[id, control.type === "checkbox" ? control.checked : control.value]] : Object.hasOwn(vault, id) ? [[id, vault[id]]] : [];
    }));
    const duration = window.ClcrCollectionDuration?.readFromDocument(document);
    const rawHours = $("Cl24DurationHours")?.value;
    const rawSource = $("Cl24DurationSource")?.value;
    Object.assign(values, {
      OXDZM_inputMode: "concentration", OXDZM_concentration: $("U_Ox")?.value || "", OXDZM_concentrationUnit: "mg/dL",
      OXDZM_volume: $("V24")?.value || "", OXDZM_volumeUnit: "mL",
      OXDZM_reportingEntity: $("oxalateReportingEntity")?.value || "unknown",
      OXDZM_collectionHours: String(rawHours ?? "").trim() ? rawHours : duration?.valid ? String(duration.hours) : "",
      OXDZM_collectionSource: rawSource === "invalid" ? rawSource : duration?.source || rawSource || "historical-missing",
    });
    input = engine.inputFromValues(values);
  }
  return engine.evaluate(input, window.ClcrOxDzmReferenceData?.DEFAULT_POLICY);
}

function evaluateClcrCaCit() {
  const engine = window.VildaClcrCaCit;
  if (!engine) return { valid: false, canSave: false, errorCode: "CACIT_UNAVAILABLE", error: "Nie można obliczyć Ca/Cit. Odśwież aplikację." };
  const restoredContext = window.ClcrCaCitSession?.readContext?.() || {};
  let input = engine.readInputFromDocument(document, restoredContext);
  if (window.ClcrUiWorkflow?.state.legacyBroad) {
    // Read the legacy broad form's own concentrations; never reuse dormant
    // dedicated values or infer a historical specimen from its menu sector.
    const vault = window.__vildaClcrVersionValueVault || {};
    const values = Object.fromEntries(engine.CONTEXT_FIELD_IDS.flatMap(id => {
      const control = $(id);
      return control ? [[id, control.type === "checkbox" ? control.checked : control.value]] : Object.hasOwn(vault, id) ? [[id, vault[id]]] : [];
    }));
    Object.assign(values, {
      CACIT_inputMode: "concentration", CACIT_calcium: $("U_Ca")?.value || "", CACIT_calciumUnit: "mmol/L",
      CACIT_citrate: $("U_Cit")?.value || "", CACIT_citrateUnit: "mg/dL",
      CACIT_sampleType: "unknown", CACIT_sampleSource: "legacy-broad",
    });
    input = engine.inputFromValues(values, { ...restoredContext, ...input });
  }
  return engine.evaluate(input, window.ClcrCaCitReferenceData?.getProfile?.(window.ClcrCaCitReferenceData.DEFAULT_PROFILE_ID));
}

function evaluateClcrCitDzm() {
  const engine = window.VildaClcrCitDzm;
  if (!engine) return { valid: false, canSave: false, errorCode: "CIT_DZM_UNAVAILABLE", error: "Nie można obliczyć wydalania cytrynianów. Odśwież aplikację." };
  let input = engine.readInputFromDocument(document);
  if (window.ClcrUiWorkflow?.state.legacyBroad) {
    // A broad legacy workspace owns mg/dL concentration, mL volume and its
    // recorded duration. Never use dormant dedicated-form fields here.
    const vault = window.__vildaClcrVersionValueVault || {};
    const values = Object.fromEntries(engine.CONTEXT_FIELD_IDS.flatMap(id => {
      const control = $(id);
      return control ? [[id, control.type === "checkbox" ? control.checked : control.value]] : Object.hasOwn(vault, id) ? [[id, vault[id]]] : [];
    }));
    const duration = window.ClcrCollectionDuration?.readFromDocument(document);
    const rawHours = $("Cl24DurationHours")?.value;
    const rawSource = $("Cl24DurationSource")?.value;
    Object.assign(values, {
      CITDZM_inputMode: "concentration", CITDZM_concentration: $("U_Cit")?.value || "", CITDZM_concentrationUnit: "mg/dL",
      CITDZM_volume: $("V24")?.value || "", CITDZM_volumeUnit: "mL",
      CITDZM_reportingEntity: "citric_acid",
      CITDZM_collectionHours: String(rawHours ?? "").trim() ? rawHours : duration?.valid ? String(duration.hours) : "",
      CITDZM_collectionSource: rawSource === "invalid" ? rawSource : duration?.source || rawSource || "historical-missing",
    });
    input = engine.inputFromValues(values);
  }
  return engine.evaluate(input, window.ClcrCitDzmReferenceData?.DEFAULT_POLICY);
}

function evaluateClcrProteinDzm() {
  const engine = window.VildaClcrProteinDzm;
  if (!engine) return { valid: false, errorCode: "PROTEIN_UNAVAILABLE", error: "Nie można obliczyć białka w DZM. Odśwież aplikację." };
  let input = engine.readInputFromDocument(document);
  if (window.ClcrUiWorkflow?.state.legacyBroad) {
    // U_Prot historically means the total amount in the whole collection.
    // Convert it explicitly; never treat it as a concentration or reuse V24.
    const vault = window.__vildaClcrVersionValueVault || {};
    const values = Object.fromEntries(engine.CONTEXT_FIELD_IDS.flatMap(id => {
      const control = $(id);
      return control ? [[id, control.type === "checkbox" ? control.checked : control.value]] : Object.hasOwn(vault, id) ? [[id, vault[id]]] : [];
    }));
    const minutes = readClcrCollectionDurationMinutes();
    const total = engine.parseValue($("U_Prot")?.value);
    const daily = total && minutes > 0 ? window.ClcrSavedLegacyCalculator?.math?.dailyAmount?.(total.value, minutes) : null;
    Object.assign(values, { Prot_inputMode: "reported", Prot_reportedValue: Number.isFinite(daily) ? String(daily) : "", Prot_reportedUnit: "mg/24h", Prot_outputUnit: "mg/24h",
      Prot_collectionHours: $("Cl24DurationHours")?.value ?? (minutes ? String(minutes / 60) : ""), Prot_collectionSource: $("Cl24DurationSource")?.value || "assumed-24h" });
    input = engine.inputFromValues(values);
  }
  return engine.evaluate(input, window.ClcrProteinDzmReferenceData?.DEFAULT_POLICY);
}

function evaluateClcrPo4Dzm() {
  const engine = window.VildaClcrPo4Dzm;
  if (!engine) return { valid: false, errorCode: "PO4_UNAVAILABLE", error: "Nie można obliczyć wydalania fosforu. Odśwież aplikację." };
  let input = engine.readInputFromDocument(document);
  if (window.ClcrUiWorkflow?.state.legacyBroad) {
    // The historical workspace owns canonical legacy concentration and mL
    // controls. Never substitute dormant values from a dedicated form. The live
    // duration is frozen in the new record, not recomputed when reading it.
    const vault = window.__vildaClcrVersionValueVault || {};
    const values = Object.fromEntries(engine.CONTEXT_FIELD_IDS.flatMap(id => {
      const control = $(id);
      return control ? [[id, control.type === "checkbox" ? control.checked : control.value]] : Object.hasOwn(vault, id) ? [[id, vault[id]]] : [];
    }));
    const minutes = readClcrCollectionDurationMinutes();
    Object.assign(values, { PO4_inputMode: "concentration", PO4_concentration: $("U_PO4")?.value || "", PO4_concentrationUnit: "mgP/dL",
      PO4_volume: $("V24")?.value || "", PO4_volumeUnit: "mL", PO4_collectionHours: $("Cl24DurationHours")?.value ?? (minutes ? String(minutes / 60) : ""), PO4_collectionSource: $("Cl24DurationSource")?.value || "assumed-24h" });
    input = engine.inputFromValues(values);
  }
  return engine.evaluate(input, window.ClcrPo4DzmReferenceData?.DEFAULT_POLICY);
}

function evaluateClcrMgDzm() {
  const engine = window.VildaClcrMgDzm;
  if (!engine) return { valid: false, errorCode: "MG_UNAVAILABLE", error: "Nie można obliczyć wydalania magnezu. Odśwież aplikację." };
  let input = engine.readInputFromDocument(document);
  if (window.ClcrUiWorkflow?.state.legacyBroad) {
    // The historical workspace owns canonical legacy concentration and mL
    // controls. Never substitute dormant values from a dedicated form. The live
    // duration is frozen in the new record, not recomputed when reading it.
    const vault = window.__vildaClcrVersionValueVault || {};
    const values = Object.fromEntries(engine.CONTEXT_FIELD_IDS.flatMap(id => {
      const control = $(id);
      return control ? [[id, control.type === "checkbox" ? control.checked : control.value]] : Object.hasOwn(vault, id) ? [[id, vault[id]]] : [];
    }));
    const minutes = readClcrCollectionDurationMinutes();
    Object.assign(values, { MG_inputMode: "concentration", MG_concentration: $("U_Mg")?.value || "", MG_concentrationUnit: "mg/L",
      MG_volume: $("V24")?.value || "", MG_volumeUnit: "mL", MG_collectionHours: $("Cl24DurationHours")?.value ?? (minutes ? String(minutes / 60) : ""), MG_collectionSource: $("Cl24DurationSource")?.value || "assumed-24h" });
    input = engine.inputFromValues(values);
  }
  return engine.evaluate(input, window.ClcrMgDzmReferenceData?.DEFAULT_POLICY);
}

function evaluateClcrCaDzm() {
  const engine = window.VildaClcrCaDzm;
  if (!engine) return { valid: false, errorCode: "CA_UNAVAILABLE", error: "Nie można obliczyć wydalania wapnia. Odśwież aplikację." };
  let input = engine.readInputFromDocument(document);
  if (window.ClcrUiWorkflow?.state.legacyBroad) {
    // The historical workspace owns canonical legacy concentration and mL
    // controls. Never substitute dormant values from a dedicated form. The live
    // duration is frozen in the new record, not recomputed when reading it.
    const vault = window.__vildaClcrVersionValueVault || {};
    const values = Object.fromEntries(engine.CONTEXT_FIELD_IDS.flatMap(id => {
      const control = $(id);
      return control ? [[id, control.type === "checkbox" ? control.checked : control.value]] : Object.hasOwn(vault, id) ? [[id, vault[id]]] : [];
    }));
    const minutes = readClcrCollectionDurationMinutes();
    Object.assign(values, { CA_inputMode: "concentration", CA_concentration: $("U_Ca")?.value || "", CA_concentrationUnit: "mmol/L",
      CA_volume: $("V24")?.value || "", CA_volumeUnit: "mL", CA_collectionHours: $("Cl24DurationHours")?.value ?? (minutes ? String(minutes / 60) : ""), CA_collectionSource: $("Cl24DurationSource")?.value || "assumed-24h" });
    input = engine.inputFromValues(values);
  }
  return engine.evaluate(input, window.ClcrCaDzmReferenceData?.DEFAULT_POLICY);
}

function evaluateClcrUa() {
  const engine = window.VildaClcrUa;
  if (!engine) return { valid: false, errorCode: "UA_UNAVAILABLE", error: "Nie można obliczyć wydalania kwasu moczowego. Odśwież aplikację." };
  let input = engine.readInputFromDocument(document);
  if (window.ClcrUiWorkflow?.state.legacyBroad) {
    // The historical workspace owns canonical legacy concentration and mL
    // controls. Never substitute dormant values from a dedicated form. The live
    // duration is frozen in the new record, not recomputed when reading it.
    const vault = window.__vildaClcrVersionValueVault || {};
    const values = Object.fromEntries(engine.CONTEXT_FIELD_IDS.flatMap(id => {
      const control = $(id);
      return control ? [[id, control.type === "checkbox" ? control.checked : control.value]] : Object.hasOwn(vault, id) ? [[id, vault[id]]] : [];
    }));
    const minutes = readClcrCollectionDurationMinutes();
    Object.assign(values, { UA_inputMode: "concentration", UA_concentration: $("U_UA")?.value || "", UA_concentrationUnit: "mg/dL",
      UA_volume: $("V24")?.value || "", UA_volumeUnit: "mL", UA_collectionHours: $("Cl24DurationHours")?.value ?? (minutes ? String(minutes / 60) : ""), UA_collectionSource: $("Cl24DurationSource")?.value || "assumed-24h" });
    input = engine.inputFromValues(values);
  }
  return engine.evaluate(input, window.ClcrUaReferenceData?.DEFAULT_POLICY);
}

function evaluateClcrPhDzm() {
  const engine = window.VildaClcrPhDzm;
  return engine?.evaluate(engine.readInputFromDocument(document), window.VildaClcrPhDzmReferenceData?.DEFAULT_POLICY)
    || { valid: false, errorCode: "PH_DZM_UNAVAILABLE", error: "Nie można ocenić pH DZM. Odśwież aplikację." };
}

function evaluateClcrPh() {
  const engine = window.VildaClcrPh;
  return engine?.evaluate(engine.readInputFromDocument(document), window.VildaClcrPhReferenceData?.DEFAULT_POLICY)
    || { valid: false, errorCode: "PH_UNAVAILABLE", error: "Nie można ocenić pH. Odśwież aplikację." };
}

function evaluateClcrTmpGfr() {
  const engine = window.VildaClcrTmpGfr;
  if (!engine) return { valid: false, errorCode: "TMP_UNAVAILABLE", error: "Nie można obliczyć TmP/GFR. Odśwież aplikację." };
  const input = engine.readInputFromDocument(document);
  input.clinicalDate = document.getElementById("clcrVisitDate")?.value || window.ClcrTmpGfrHistory?.todayISO?.();
  const comparison = window.ClcrTmpGfrHistory?.comparison(input) || {};
  return engine.evaluate(input, window.VildaClcrTmpGfrReferenceData?.DEFAULT_POLICY, comparison);
}

function evaluateClcrFehco3() {
  const engine = window.VildaClcrFehco3;
  return engine?.evaluate(engine.readInputFromDocument(document), window.VildaClcrFehco3ReferenceData?.DEFAULT_POLICY)
    || { valid: false, errorCode: "FEHCO3_UNAVAILABLE", error: "Nie można obliczyć FEHCO₃. Odśwież aplikację." };
}
function clcrCgNormalizedDetails(ageYears, bsaM2, sources = []) {
  const ageUsed = Math.floor(ageYears);
  const sourceLinks = sources.map((source) => `<a href="${clcrEscapeHtml(source.url)}" target="_blank" rel="noopener noreferrer">${clcrEscapeHtml(source.label)}</a>`).join(" · ");
  return `<p><strong>Jak obliczono:</strong> użyto rzeczywistej masy ciała. Wiek użyty we wzorze: ${clcrEscapeHtml(ageUsed)} ukończonych lat. Wynik Cockcrofta–Gaulta przeliczono na 1,73 m²: CG × 1,73 / powierzchnia ciała.</p>
<p><strong>Powierzchnia ciała (Du Bois):</strong> ${clcrEscapeHtml(bsaM2.toFixed(2).replace(".", ","))} m².</p>
<p><strong>Ograniczenia:</strong> otyłość, niedowaga, obrzęki lub nietypowa masa mięśniowa mogą zmniejszać wiarygodność oszacowania. Przeliczenie na 1,73 m² nie usuwa tych ograniczeń.</p>
<p>To klirens kreatyniny (eCrCl), a nie eGFR. Wzór CG opracowano przed współczesną standaryzacją oznaczeń kreatyniny.</p>
${sourceLinks ? `<p><strong>Źródła:</strong> ${sourceLinks}.</p>` : ""}`;
}
function isFiniteNum(e) {
  return e != null && Number.isFinite(e);
}
function clearClcrResultElement(e) {
  const n = typeof e === "string" ? $(e) : e;
  if (n)
    try {
      clcrClearElement(n);
    } catch {
      n.textContent = "";
    }
}
function hideAllClcrResultOutputs(e = {}) {
  const n = e.clear !== !1;
  (["results", "elecCard", "stoneCard"].forEach((t) => {
    const o = $(t);
    o && (o.style.display = "none");
  }),
    CLCR_KTV_RESULT_IDS.forEach((t) => {
      const o = $(t);
      if (o && ((o.style.display = "none"), n))
        try {
          clcrClearElement(o);
        } catch {
          o.textContent = "";
        }
    }),
    n && ["clcrInfo", "elecInfo", "stoneInfo"].forEach(clearClcrResultElement));
}
// Consolidate our own trusted engine markup, without cloning numerical data or
// parsing displayed numbers. The selected primary remains a direct child so
// snapshots and the series/history API retain their original anchors.
function packClcrSupplementaryMarkup(markup, formulaId) {
  if (!markup || !formulaId || !window.ClcrResultPresentation) return markup;
  const staging = document.createElement("div");
  clcrSetTrustedMarkup(staging, markup, "clcr-result-presentation-staging");
  const nodes = [...staging.children];
  const primary = nodes.find((node) => node.classList.contains("clcr-result-card") && node.dataset.clcrFormula === formulaId);
  if (!primary && ["CitCr_spot", "FENa_spot", "FEK_spot", "FECl_spot", "FEHCO3_spot", "AGu_spot", "TMP_GFR", "pH_spot", "pH24", "UA_mgkg", "Ca_mgkg", "Mg_mgkg", "PO4_mgkg", "Prot_mgkg", "Ox_mgkg", "Na_mmol_d", "K_mmol_d", "KM_Cr", "Ca_Cr", "Mg_Ca", "PO4_Cr", "B_Cr", "K_frac", "AGs"].includes(formulaId)) {
    const pending = nodes.filter((node) => node.dataset.clcrFormula === formulaId && node.matches(".cacr-result-empty, .cacr-result-error, .mgca-result-empty, .mgca-result-error, .bcr-result-empty, .bcr-result-error, .kfr-result-empty, .kfr-result-error, .ags-result-empty, .ags-result-error, .picr-result-empty, .picr-result-error, .citcr-result-empty, .citcr-result-error, .fena-result-empty, .fena-result-error, .fek-result-empty, .fek-result-error, .fecl-result-empty, .fecl-result-error, .fehco3-result-empty, .fehco3-result-error, .uag-result-empty, .uag-result-error, .tmp-gfr-result-empty, .tmp-gfr-result-error, .ph-result-empty, .ph-result-error, .ua-result-empty, .ua-result-error, .ca-dzm-result-empty, .ca-dzm-result-error, .mg-dzm-result-empty, .mg-dzm-result-error, .po4-dzm-result-empty, .po4-dzm-result-error, .protein-dzm-result-empty, .protein-dzm-result-error, .ox-dzm-result-empty, .ox-dzm-result-error, .sodium-dzm-result-empty, .sodium-dzm-result-error, .potassium-dzm-result-empty, .potassium-dzm-result-error, .urate-creatinine-result-empty, .urate-creatinine-result-error"));
    if (pending.length) return pending.map((node) => node.outerHTML).join("");
  }
  if (!primary) return markup;
  const details = nodes.find((node) => node.classList.contains("clcr-result-details") && node.dataset.clcrFormula === formulaId);
  if (!details) return markup;
  if (["OxCr_spot", "CitCr_spot", "FENa_spot", "FEK_spot", "FECl_spot", "FEHCO3_spot", "AGu_spot", "TMP_GFR", "pH_spot", "pH24", "UA_mgkg", "Ca_mgkg", "Mg_mgkg", "PO4_mgkg", "Prot_mgkg", "Ox_mgkg", "Na_mmol_d", "K_mmol_d", "KM_Cr", "Ca_Cr", "Mg_Ca", "PO4_Cr", "B_Cr", "K_frac", "AGs"].includes(formulaId)) {
    // This card already carries its complete source and specimen context.
    // Unrelated stone-panel EAU notes must not label a Fimlab/NHS reference.
    nodes.filter((node) => node !== primary && node !== details &&
      !(node.classList.contains("clcr-result-source") && node.dataset.clcrFormula === formulaId)).forEach((node) => node.remove());
    return staging.innerHTML;
  }
  if (formulaId === "cl24") {
    // All measured-clearance context is already included in its own Details.
    // Generic dated-collection output belongs to the other urine modules.
    nodes.filter((node) => node !== primary && node !== details).forEach((node) => node.remove());
    return staging.innerHTML;
  }
  const source = nodes.find((node) => node.classList.contains("clcr-result-source") && node.dataset.clcrFormula === formulaId);
  const assumptions = nodes.find((node) => node.classList.contains("clcr-result-assumptions") && node.dataset.clcrFormula === formulaId);
  const earlyCaution = formulaId === "neonatal_egfr"
    ? nodes.find((node) => node.matches(".clcr-neonatal-early-note[data-neonatal-early-note]") && node.dataset.clcrFormula === formulaId)
    : null;
  const extras = document.createElement("div");
  extras.className = "clcr-result-extra";
  nodes.forEach((node) => {
    const owner = node.dataset.clcrFormula;
    if (owner && owner !== formulaId && node.dataset.clcrComparisonFor !== formulaId) {
      node.remove();
    } else if (node !== primary && node !== details && node !== source && node !== assumptions && node !== earlyCaution) extras.appendChild(node);
  });
  if (extras.childElementCount) details.appendChild(extras);
  return staging.innerHTML;
}
function consolidateClcrEngineOutputs(formulaId) {
  if (!formulaId || !window.ClcrResultPresentation) return;
  const containers = [$("clcrInfo"), $("elecInfo"), $("stoneInfo")].filter(Boolean);
  if (["UA_mgkg", "Ca_mgkg", "Mg_mgkg", "PO4_mgkg", "Prot_mgkg", "Ox_mgkg", "Na_mmol_d", "K_mmol_d", "KM_Cr", "Ca_Cr", "Mg_Ca", "PO4_Cr", "B_Cr", "K_frac", "AGs"].includes(formulaId)) {
    // Also isolate empty/error states; a dormant legacy collection must never
    // remain visible when the active UA calculation is incomplete or invalid.
    containers.filter(node => node !== $("elecInfo")).forEach(clearClcrResultElement);
  }
  const primary = containers.flatMap((container) => [...container.children]).find((node) => node.matches(".clcr-result-card") && node.dataset.clcrFormula === formulaId);
  if (!primary) return;
  const container = primary.parentElement;
  const details = [...container.children].find((node) => node.matches(".clcr-result-details") && node.dataset.clcrFormula === formulaId);
  if (!details) return;
  let extras = details.querySelector(".clcr-result-extra");
  containers.filter((other) => other !== container).forEach((other) => {
    // The audited UA card already owns its exact duration, value and sources.
    // Legacy stone/DZM output can describe a different, dormant collection.
    if (["UA_mgkg", "Ca_mgkg", "Mg_mgkg", "PO4_mgkg", "Prot_mgkg", "Ox_mgkg", "Na_mmol_d", "K_mmol_d", "KM_Cr", "Ca_Cr", "Mg_Ca", "PO4_Cr", "B_Cr", "K_frac", "AGs"].includes(formulaId)) { clearClcrResultElement(other); return; }
    [...other.children].forEach((node) => {
      if (node.dataset.clcrFormula !== formulaId && node.dataset.clcrComparisonFor !== formulaId) {
        node.remove();
        return;
      }
      if (!extras) { extras = document.createElement("div"); extras.className = "clcr-result-extra"; details.appendChild(extras); }
      extras.appendChild(node);
    });
  });
}
// Effective calculation assumptions never write back to specimen/patient inputs.
function clcrMeasuredAssayAssumption(scrAssay) {
  const assay = String(scrAssay || "").trim().toLowerCase().replace(/[\s/-]+/g, "_");
  if (["non_idms", "enzymatic_non_idms", "jaffe_non_idms"].includes(assay)) {
    return { provenance: "provided", standardization: "non_IDMS",
      text: "Zapisano oznaczenie kreatyniny bez standaryzacji IDMS; wpływ metody oceń zgodnie z laboratorium." };
  }
  const provided = ["enzymatic_idms", "jaffe_idms"].includes(assay);
  return { provenance: provided ? "provided" : "assumed", standardization: "IDMS",
    text: provided ? "Zapisane oznaczenie kreatyniny jest standaryzowane do IDMS."
      : "Przyjęto oznaczenie kreatyniny standaryzowane do IDMS." };
}
function resolveClcrCalculationAssumptions(formulaId) {
  const context = {
    creatinineState: $("creatinineState")?.value || "unknown",
    suspectedAKI: !!$("suspectedAKI")?.checked,
    scrAssay: $("ScrAssay")?.value || "",
    cystatinCStandardization: $("CystatinCStandardization")?.value || "",
    crCysStandardizationConfirmed: !!$("CrCysStandardizationConfirmed")?.checked,
  };
  const resolution = window.VildaClcrCalculationAssumptions.resolve(formulaId, context);
  if (formulaId !== "cl24") return resolution;
  // Method is a disclosed assumption here, not an IDMS eligibility gate for
  // the urine/plasma ratio. Never replace a recorded contrary method.
  const assay = clcrMeasuredAssayAssumption(context.scrAssay);
  return { ...resolution,
    assumptionsText: resolution.allowed ? `${resolution.assumptionsText} ${assay.text}`.trim() : "",
    provenance: { ...resolution.provenance, creatinineStandardization: assay.provenance },
    calculationContext: { ...resolution.calculationContext, creatinineStandardization: assay.standardization },
  };
}
function update() {
  const e = $("fullName").value.trim();
  $("patientName").textContent = e || "";
  const ageContext = readClcrFormulaAge($("formulaPicker")?.value || ""),
    n = $("age") ? String($("age").value || "").trim() : "",
    t = ageContext && ageContext.valid ? ageContext.exactYears : NaN,
    o = !!(ageContext && ageContext.valid),
    a = $("sex").value,
    sexKnown = a === "F" || a === "M",
    s = +$("weight").value,
    p = +$("height").value,
    h = +$("Scr").value,
    A = $("ScrUnit") ? $("ScrUnit").value : "mg/dl",
    cystatinC = readClcrOptionalNumber("CystatinC"),
    cystatinCStandardization =
      $("CystatinCStandardization")?.value || "",
    cystatinCAssayMethod = $("CystatinCAssayMethod")?.value || "";
  const creatinineContext = resolveClcrCalculationAssumptions("cg").calculationContext.markerPolicy,
    populationContext = {
      termStatus: $("neonatalTermStatus")
        ? $("neonatalTermStatus").value
        : "",
      bodyWeightKg: s,
      scrAssay: $("ScrAssay") ? $("ScrAssay").value : "",
    };
  let d;
  !A || A === ""
    ? (d = null)
    : h
      ? (d = A === "umol" ? h / 88.4 : h)
      : (d = null);
  const N = readClcrOptionalNumber("Ucr_spot"),
    _ = $("Ucr_spot_unit") ? $("Ucr_spot_unit").value : "mg/dl";
  const c =
    _ && _ !== "" && N !== null && N > 0
      ? _ === "umol"
        ? N / 88.4
        : _ === "mmol/L" ? N * 1000 / 88.4 : _ === "mg/dl" ? N : null
      : null;
  const O = +$("U_PO4_spot").value,
    D = document.getElementById("U_PO4_spot_unit"),
    te = D ? D.value : "mg/dl";
  const k = +$("S_PO4_spot").value,
    Q = document.getElementById("S_PO4_spot_unit"),
    U = Q ? Q.value : "mg/dl";
  const P = +$("Scr_spot").value,
    K = document.getElementById("Scr_spot_unit"),
    I = K ? K.value : "mg/dl";
  let j = null;
  const sameSpotSpecimen = !!(
      $("spotSameSpecimen") && $("spotSameSpecimen").checked
    ),
    spotSampleKind = $("spotSampleKind")
      ? $("spotSampleKind").value
      : "",
    spotConfounders = [
      ["spotMenstruation", "miesiączka"],
      ["spotHematuria", "krwiomocz"],
      ["spotInfection", "zakażenie / infekcja"],
      ["spotExercise", "intensywny wysiłek"],
      ["spotAcuteIllness", "ostra choroba"],
    ]
      .filter(([id]) => !!$(id)?.checked)
      .map(([, label]) => label),
    acrEvaluation = evaluateClcrAcr({ concentrationOnly: $("formulaPicker")?.value !== "ACR" }),
    acrRatio = acrEvaluation.valid && acrEvaluation.mode === "concentration"
      ? { mgG: acrEvaluation.rawValue, mgMmol: acrEvaluation.convertedValue } : null,
    pcrEvaluation = evaluateClcrPcr({ concentrationOnly: $("formulaPicker")?.value !== "PCR" }),
    cacrDzmEvaluation = evaluateClcrCacrDzm(),
    proteinCreatinineEvaluation = evaluateClcrProteinCreatinine(),
    potassiumIndexEvaluation = evaluateClcrPotassiumIndex(),
    serumAnionGapEvaluation = evaluateClcrSerumAnionGap(),
    phosphorusCreatinineEvaluation = evaluateClcrPhosphorusCreatinine(),
    magnesiumCalciumEvaluation = evaluateClcrMagnesiumCalcium(),
    cacrEvaluation = evaluateClcrCacr({ concentrationOnly: $("formulaPicker")?.value !== "CaCr_spot" }),
    oxcrEvaluation = evaluateClcrOxcr({ concentrationOnly: $("formulaPicker")?.value !== "OxCr_spot" }),
    citcrEvaluation = evaluateClcrCitcr({ concentrationOnly: $("formulaPicker")?.value !== "CitCr_spot" }),
    fenaEvaluation = evaluateClcrFena(),
    fekEvaluation = evaluateClcrFek(),
    feclEvaluation = evaluateClcrFecl(),
    fehco3Evaluation = evaluateClcrFehco3(),
    uagEvaluation = evaluateClcrUag(),
    phEvaluation = evaluateClcrPh(),
    phDzmEvaluation = evaluateClcrPhDzm(),
    uaEvaluation = evaluateClcrUa(),
    caDzmEvaluation = evaluateClcrCaDzm(),
    mgDzmEvaluation = evaluateClcrMgDzm(),
    po4DzmEvaluation = evaluateClcrPo4Dzm(),
    proteinDzmEvaluation = evaluateClcrProteinDzm(),
    oxDzmEvaluation = evaluateClcrOxDzm(),
    citDzmEvaluation = evaluateClcrCitDzm(),
    caCitEvaluation = evaluateClcrCaCit(),
    sodiumDzmEvaluation = evaluateClcrSodiumDzm(),
    potassiumDzmEvaluation = evaluateClcrPotassiumDzm(),
    urateCreatinineEvaluation = evaluateClcrUrateCreatinine();
  acrRatio
    ? ((j = acrRatio.mgG),
      ($("U_ACR").value = j.toFixed(1)))
    : ($("U_ACR").value = "");
  $("U_PCR").value = pcrEvaluation.valid && pcrEvaluation.mode === "concentration"
    ? pcrEvaluation.rawValue.toFixed(1) : "";
  const spotPairedChemistry = !!$("spotPairedChemistry")?.checked,
    spotUrineSodium = readClcrOptionalNumber("U_Na_spot"),
    spotSerumSodium = readClcrOptionalNumber("S_Na_spot"),
    spotUrinePotassium = readClcrOptionalNumber("U_K_spot"),
    spotSerumPotassium = readClcrOptionalNumber("S_K_spot"),
    spotUrineChloride = readClcrOptionalNumber("U_Cl_spot"),
    spotSerumChloride = readClcrOptionalNumber("S_Cl_spot"),
    spotUrineBicarbonate = readClcrOptionalNumber("U_HCO3_spot"),
    spotSerumBicarbonate = readClcrOptionalNumber("S_HCO3_spot");
  /*
   * Audited Ca/Cr and TmP/GFR modules own their method/population references.
   * The old broad renderer must not add a competing generic age range.
   */
  refRanges.Ca_Cr_spot = {};
  const R = +$("V24").value,
    collectionDurationMinutes = readClcrCollectionDurationMinutes();
  const collectionTiming = window.ClcrCollectionDuration?.readFromDocument(document),
    urineCollectionProtocol = collectionTiming?.protocol || {},
    urineCollectionProtocolComplete = collectionTiming?.complete === true,
    collectionDailyVolume =
      R > 0 &&
      collectionDurationMinutes &&
      urineCollectionProtocolComplete
        ? window.ClcrSavedLegacyCalculator.math.dailyAmount(R, collectionDurationMinutes)
        : null;
  if (
    (document
      .querySelectorAll('#clcrForm input[type="number"]')
      .forEach((i) => validateField(i)),
    document
      .querySelectorAll(
        '#clcrForm input[type="number"], #clcrForm input[type="text"]',
      )
      .forEach((i) => {
        if (i.closest("#patientSet")) {
          i.classList.remove("is-filled");
          return;
        }
        if (i.readOnly || i.type === "checkbox") {
          i.classList.remove("is-filled");
          return;
        }
        const l = (i.value || "").trim() !== "",
          u = !i.classList.contains("error");
        l && u ? i.classList.add("is-filled") : i.classList.remove("is-filled");
      }),
    validateClcrAgeContext(ageContext),
    window.ClcrUiWorkflow &&
    typeof window.ClcrUiWorkflow.hasBlockingValidationError === "function"
      ? window.ClcrUiWorkflow.hasBlockingValidationError()
      : document.querySelector("#clcrForm .error"))
  ) {
    (hideAllClcrResultOutputs({ clear: !0 }),
      typeof syncClcrReportVisibility == "function" &&
        syncClcrReportVisibility());
    return;
  }
  const rt = o && d,
    dt = [...document.querySelectorAll("#clcrForm input")].some((i) =>
      (i.type === "hidden" || ["Cl24DurationHours", "UA_collectionHours", "CA_collectionHours", "CA_clinicalMode", "MG_collectionHours", "PO4_collectionHours", "Prot_collectionHours", "Na_collectionHours", "K_collectionHours", "OXDZM_collectionHours", "CITDZM_collectionHours"].includes(i.id)) ? false : i.type === "checkbox" ? i.checked : (i.value || "").trim() !== "",
    );
  let Ne = !1;
  {
    const i = document.getElementById("formulaPicker");
    i && (i.value || "").trim() !== "" && (Ne = !0);
  }
  if (!(dt || Ne)) {
    (hideAllClcrResultOutputs({ clear: !0 }),
      typeof syncClcrReportVisibility == "function" &&
        syncClcrReportVisibility());
    return;
  }
  let W = null,
    bsaMethod = "";
  if (o && t < 18 && s > 0 && p > 0) {
    const haycockResult =
      window.ClcrExtendedEgfr &&
      typeof window.ClcrExtendedEgfr.computeHaycockBsa === "function"
        ? window.ClcrExtendedEgfr.computeHaycockBsa({
            ageYears: t,
            heightValue: p,
            heightUnit: "cm",
            weightValue: s,
            weightUnit: "kg",
          })
        : null;
    if (haycockResult && haycockResult.ok) {
      W = haycockResult.value;
      bsaMethod = "Haycock";
    }
  } else if (o && t >= 18 && s > 0 && p > 0) {
    W = BSA_DuBois(s, p);
    bsaMethod = "Du Bois";
  }
  const measuredInput = readCl24CalculationInput();
  const timedCrCl =
    window.ClcrClinicalSafety &&
    typeof window.ClcrClinicalSafety.computeTimedCreatinineClearance ==
      "function"
      ? window.ClcrClinicalSafety.computeTimedCreatinineClearance(measuredInput)
      : null;
  const measuredReference = timedCrCl?.ok ? clcrMeasuredReferenceContext(measuredInput, timedCrCl) : null;
  function renderResultCard(input) {
    const presenter = window.ClcrResultPresentation;
    const referenceProfile = window.ClcrResultReferenceData?.PROFILE;
    if (!presenter || !referenceProfile) return null;
    const formulaId = input.formulaId || input.series || "";
    const ageYears = o ? t : null;
    let assumptions = resolveClcrCalculationAssumptions(formulaId);
    if (formulaId === "cl24") {
      assumptions = { ...assumptions,
        assumptionsText: `${assumptions.assumptionsText || ""} Założenia zbiórki: pełna, prawidłowa zbiórka; kreatynina w surowicy odpowiadająca okresowi zbiórki.`.trim(),
        provenance: { ...assumptions.provenance, ...measuredInput.collectionAssumptions, durationSource: measuredInput.durationSource },
      };
    }
    const effective = assumptions.calculationContext;
    let presentation = input.presentation || null;
    if (!presentation && referenceProfile.gfrFormulaIds.includes(formulaId)) {
      if (["egfr", "ckid_u25", "sch_idms"].includes(formulaId)) {
        presentation = window.ClcrClinicalSafety.egfrPresentation({
          value: input.value, age: ageYears,
          assay: effective.presentationAssay, markerPolicy: effective.markerPolicy,
        });
        if (presentation.state === "limited") {
          presentation = { ...presentation, label: "Szacowany eGFR — ocena ograniczona" };
        }
      } else {
        const markerEligible = assumptions.allowed && effective.markerPolicy.categoryAllowed;
        const category = markerEligible && ageYears !== null && ageYears >= referenceProfile.gfr.minimumCategoryAgeYears
          ? window.ClcrClinicalSafety.kdigoGCategory(input.value) : null;
        const row = referenceProfile.gfr.rows.find((entry) => entry.code === category?.code);
        presentation = {
          valueVisible: assumptions.allowed && effective.markerPolicy.calculationAllowed,
          category, tone: row?.tone || "neutral",
          label: category ? (referenceProfile.gfr.resultLabels?.[category.code] || row.meaning)
            : "Ocena zależna od wieku",
          reasons: markerEligible ? [] : assumptions.blockers.map((entry) => entry.message),
        };
      }
    } else if (!presentation && formulaId === "ACR") {
      const eligible = ageYears !== null && ageYears >= 2 && spotSampleKind === "firstMorning" && spotConfounders.length === 0;
      const category = eligible ? window.ClcrClinicalSafety.kdigoACategory(input.value) : null;
      const row = referenceProfile.acr.rows.find((entry) => entry.code === category?.code);
      presentation = {
        category, tone: row?.tone || "neutral",
        label: row?.meaning || "Wskaźnik albumina/kreatynina — ocena ograniczona",
        reasons: eligible ? [] : ["Do klasyfikacji ACR potrzebny jest właściwy wiek, pierwsza poranna próbka i brak czynników przejściowych. Nie nadano kategorii A."],
      };
    } else if (!presentation && ["cg", "cg_norm", "cl24"].includes(formulaId)) {
      presentation = {
        label: formulaId === "cl24" ? "Zmierzony klirens kreatyniny" : "Oszacowany klirens kreatyniny",
        tone: "neutral", reasons: ["To klirens kreatyniny, nie eGFR.", ...(creatinineContext.status === "unknown" ? [creatinineContext.message] : [])],
      };
    }
    if (["ckid_u25", "ckid_u25_cr_cys", "sch_idms"].includes(formulaId) && populationContext.scrAssay === "jaffe_idms") {
      presentation = {
        ...presentation,
        reasons: [...(presentation?.reasons || []), "Podano metodę Jaffego kalibrowaną do IDMS. W równaniach pediatrycznych zalecane jest oznaczenie enzymatyczne; uwzględnij możliwy wpływ metody, zwłaszcza przy małych stężeniach."],
      };
    }
    if (!assumptions.allowed) {
      presentation = { ...presentation, valueVisible: false, category: null };
    }
    return presenter.render({
      ...input, formulaId, presentation: presentation || { label: input.label, tone: "neutral" },
      ageYears, ageDays: ageContext?.daysOfLife ?? null,
      markerPolicy: effective.markerPolicy, assay: effective.presentationAssay,
      calculationAssumptions: assumptions,
      creatinineStandardization: effective.creatinineStandardization,
      cystatinStandardization: effective.cystatinCStandardization,
      sampleKind: spotSampleKind, confounders: spotConfounders,
    }, referenceProfile);
  }
  let le = "";
  W &&
    (le += `<div class="result-box"><strong>Powierzchnia cia\u0142a (${clcrEscapeHtml(bsaMethod)})</strong> ${W.toFixed(2)}\u202Fm\xB2</div>`);
  function me(i, l, u = "", S) {
    if (!isFiniteNum(l)) return;
    const q = ageContext && ageContext.valid ? ageContext.group : null,
      T = q ? clRefRanges[S]?.[q] || null : null;
    let z = !0,
      m = "";
    if (T) {
      const V = T.min !== void 0 ? T.min : "",
        L = T.max !== void 0 ? T.max : "";
      ((m = ` (<span class="range">${V !== "" ? V : "\u2013"}\u2011${L !== "" ? L : "\u2013"}${u}</span>)`),
        ((T.min !== void 0 && l < T.min) || (T.max !== void 0 && l > T.max)) &&
          (z = !1));
    }
    le += `<div class="result-box${z ? "" : " out-of-range"}"><strong>${i}:</strong> ${l.toFixed(0)}${u}${m}</div>`;
  }
  let ne = null,
    normalizedCg = null;
  if (
    (o &&
      t >= 18 &&
      sexKnown &&
      creatinineContext.calculationAllowed &&
      s > 0 &&
      d > 0 &&
      ((ne = clCrCG(a, t, s, d)),
      me("Cockcroft\u2013Gault", ne, "\u202Fml/min", "cg")),
    W && ne != null)
  ) {
    normalizedCg = clCrCGNormalized(a, t, s, d, W);
    me(
      "Cockcroft\u2013Gault\xA0(1,73\u202Fm\xB2)",
      normalizedCg,
      "\u202Fml/min/1.73\u202Fm\xB2",
      "cg",
    );
  }
  const X =
    o &&
    t >= 18 &&
    sexKnown &&
    d > 0 &&
    creatinineContext.calculationAllowed
      ? eGFR_CKD_EPI_2021_cr(a, t, d)
      : null;
  const neonatalAssumptions = resolveClcrCalculationAssumptions("neonatal_egfr");
  const neonatalEffective = neonatalAssumptions.calculationContext;
  const neonatalSafety = !neonatalAssumptions.allowed
    ? { eligible: false, reason: neonatalAssumptions.blockers.map((entry) => entry.message).join(" ") }
    : typeof window.ClcrClinicalSafety?.formulaSafety === "function"
      ? window.ClcrClinicalSafety.formulaSafety(
          "neonatal_egfr",
          ageContext,
          neonatalEffective.markerPolicy,
          {
            ...populationContext,
            scrAssay: neonatalEffective.presentationAssay,
            creatinineStandardization: neonatalEffective.creatinineStandardization,
          },
        )
      : { eligible: false, reason: "Wzór jest niedostępny." };
  const ckidU25Gfr =
      o &&
      t >= 1 &&
      t < 26 &&
      sexKnown &&
      p > 0 &&
      d > 0 &&
      creatinineContext.calculationAllowed
        ? eGFR_CKiD_U25_cr(a, t, p, d)
        : null,
    neonatalGfr =
      o &&
      neonatalSafety.eligible &&
      p > 0 &&
      d > 0
        ? eGFR_neonatal_term(
            !0,
            ageContext.daysOfLife,
            p,
            d,
            s,
          )
        : null;
  const extendedEgfrInput = {
      ageYears: t,
      sex: a,
      heightValue: p,
      heightUnit: "cm",
      creatinineValue: h,
      creatinineUnit: A === "umol" ? "umol/L" : "mg/dL",
      creatinineStandardization:
        populationContext.scrAssay === "enzymatic_idms" ||
        populationContext.scrAssay === "jaffe_idms"
          ? "IDMS"
          : "",
      cystatinCValue: cystatinC,
      cystatinCUnit: "mg/L",
      cystatinCStandardization,
    },
    extendedEgfr = window.ClcrExtendedEgfr,
    computeExtendedWithAssumptions = (formulaId, method) => {
      const resolution = resolveClcrCalculationAssumptions(formulaId);
      if (!resolution.allowed || !extendedEgfr || typeof extendedEgfr[method] !== "function") return null;
      const effective = resolution.calculationContext;
      const result = extendedEgfr[method]({
        ...extendedEgfrInput,
        creatinineStandardization: effective.creatinineStandardization,
        cystatinCStandardization: effective.cystatinCStandardization,
      });
      // Pure-engine details describe its effective arguments. Attach provenance
      // explicitly so no adapter can mistake assumed standards for sample facts.
      return { ...result, calculationAssumptions: resolution };
    },
    ckdEpiCrCysResult = computeExtendedWithAssumptions("egfr_cr_cys", "computeCkdEpi2021CrCys"),
    ckidU25CysResult = computeExtendedWithAssumptions("ckid_u25_cys", "computeCkidU25Cys"),
    ckidU25CrCysResult = computeExtendedWithAssumptions("ckid_u25_cr_cys", "computeCkidU25CrCys");
  me(
    "2021 CKD\u2011EPI eGFRcr",
    X,
    "\u202FmL/min/1,73\u202Fm\xB2",
    "egfr",
  );
  let oe = null,
    ue = "";
  t >= 18 &&
    creatinineContext.categoryAllowed &&
    isFiniteNum(X) &&
    (X >= 90
      ? (oe = "G1 (\u226590)")
      : X >= 60
        ? (oe = "G2 (60\u201389)")
        : X >= 45
          ? ((oe = "G3a (45\u201359)"), (ue = ""))
          : X >= 30
            ? ((oe = "G3b (30\u201344)"),
              (ue = ""))
            : X >= 15
              ? ((oe = "G4 (15\u201329)"),
                (ue = ""))
              : ((oe = "G5 (<15)"),
                (ue = "")),
    (le += `<div class="result-box"><strong>Kategoria GFR wg KDIGO:</strong> ${oe}</div>`));
  let se = null,
    ze = "";
  if (
    (j &&
      (j < 30
        ? (se = "A1 \u2013\xA0<30\u202Fmg/g (prawid\u0142owa)")
        : j <= 300
          ? ((se = "A2 \u2013\xA030\u2011300\u202Fmg/g (umiarkowana)"),
            (ze = "warn-yellow"))
          : ((se = "A3 \u2013\xA0>300\u202Fmg/g (znaczna)"),
            (ze = "out-of-range")),
      (le += `<div class="result-box ${ze}"><strong>Albuminuria (KDIGO):</strong> ${se}</div>`)),
    oe && se)
  ) {
    const i = oe.split(" ")[0],
      l = se.split(" ")[0];
    le += `<div class="result-box"><strong>Kategorie G/A wg KDIGO:</strong> ${i}/${l}</div>`;
  }
  {
    const i = document.getElementById("formulaPicker"),
      l = i ? i.value : "";
    o &&
      t >= 0 &&
      t < 18 &&
      (l === "cg" || l === "egfr") &&
      (le +=
        '<div class="result-box warn-yellow"><strong>Uwaga:</strong> u dzieci zaleca si\u0119 stosowa\u0107 wzory Schwartza do oceny GFR.</div>');
  }
  if (
    o &&
    t >= 1 &&
    t < 17 &&
    creatinineContext.calculationAllowed
  ) {
    const { gfr: u } = clCrSchwartzIDMS(p, d);
    me(
      "Bedside Schwartz 2009 (IDMS; k\u202F=\u202F0,413)",
      u,
      "\u202FmL/min/1,73\u202Fm\xB2",
      "sch",
    );
  }
  const mt = window.currentVersion || "basic";
  (function () {
    const i = document.getElementById("formulaPicker"),
      l = (i && i.value) || "",
      u = o && t >= 18,
      selectedAssumptions = resolveClcrCalculationAssumptions(l),
      selectedSafety = ["CaCr_spot", "OxCr_spot", "CitCr_spot", "KTV"].includes(l) ? { eligible: true, reason: "" } : !selectedAssumptions.allowed
        ? { eligible: false, reason: selectedAssumptions.blockers.map((entry) => entry.message).join(" ") }
        : l === "neonatal_egfr" ? neonatalSafety :
        l &&
        window.ClcrClinicalSafety &&
        typeof window.ClcrClinicalSafety.formulaSafety == "function"
          ? window.ClcrClinicalSafety.formulaSafety(
              l,
              ageContext,
              creatinineContext,
              populationContext,
            )
          : { eligible: !l || o, reason: "" };
    let S = "";
    function q(r, w, Z = "", de, Vt, Sk) {
      if (!isFiniteNum(w)) return;
      const Nt = ageContext && ageContext.valid ? ageContext.group : null,
        ae = Nt ? clRefRanges[de]?.[Nt] || null : null;
      let at = !0,
        lt = "";
      if (ae) {
        const ct = ae.min !== void 0 ? ae.min : "",
          st = ae.max !== void 0 ? ae.max : "";
        ((lt = ` (<span class="range">${ct !== "" ? ct : "\u2013"}\u2011${st !== "" ? st : "\u2013"}${Z}</span>)`),
          ((ae.min !== void 0 && w < ae.min) ||
            (ae.max !== void 0 && w > ae.max)) &&
            (at = !1));
      }
      const $t = clcrEscapeHtml(Vt || de || ""),
        Dt = clcrEscapeHtml(de || ""),
        gfrDisplay =
          [
            "egfr",
            "ckid_u25",
            "egfr_cr_cys",
            "ckid_u25_cys",
            "ckid_u25_cr_cys",
            "sch",
          ].includes(de) &&
          window.ClcrClinicalSafety &&
          typeof window.ClcrClinicalSafety.formatGfrForDisplay == "function"
            ? window.ClcrClinicalSafety.formatGfrForDisplay(w)
            : null,
        acrDisplay =
          de === "acr" &&
          window.ClcrClinicalSafety &&
          typeof window.ClcrClinicalSafety.formatAcrForDisplay == "function"
            ? window.ClcrClinicalSafety.formatAcrForDisplay(w)
            : null,
        displayValue = gfrDisplay
          ? gfrDisplay.rounded
          : acrDisplay
            ? acrDisplay.rounded
            : de === "pcr" || de === "acr_mmol" || de === "pcr_mmol"
              ? w.toFixed(1)
              : w.toFixed(0),
        calculationDetail =
          (gfrDisplay && gfrDisplay.crossesCategoryBoundary) ||
          (acrDisplay && acrDisplay.crossesCategoryBoundary)
            ? ` <span class="calculation-detail">(położenie wartości surowej względem progu: ${clcrEscapeHtml((gfrDisplay || acrDisplay).raw)})</span>`
            : "";
      const seriesAttr = Sk
        ? ` data-clcr-series="${clcrEscapeHtml(Sk)}" data-clcr-value="${w}"`
        : "";
      if (Sk) {
        const card = renderResultCard({
          formulaId: Vt || de || Sk, code: de, series: Sk,
          value: w, displayValue, unit: Z, label: r,
          calculationAgeYears: Sk === "cg_norm" ? Math.floor(t) : undefined,
          referenceContext: Sk === "cl24" ? { measuredClearance: measuredReference } : undefined,
          detailHtml: Sk === "cl24" && timedCrCl?.ok
            ? clcrMeasuredClearanceDetails(measuredInput, timedCrCl, measuredReference) + `<p>${clcrEscapeHtml(resolveClcrCalculationAssumptions("cl24").assumptionsText || "")}</p>`
            : Sk === "cg_norm"
            ? clcrCgNormalizedDetails(t, W, [
                ...(window.ClcrResultReferenceData?.PROFILE?.cgIndexed?.sources || []),
                window.ClcrResultReferenceData?.PROFILE?.cgIndexed?.limitationSource,
              ].filter(Boolean))
            : undefined,
          calculationComponents: Sk === "ckid_u25_cr_cys" && ckidU25CrCysResult?.ok ? {
            egfrCreatinine: ckidU25CrCysResult.details.egfrCreatinine,
            egfrCystatin: ckidU25CrCysResult.details.egfrCystatin,
          } : undefined,
          boundary: (acrDisplay || (o && t >= 2 ? gfrDisplay : null))?.crossesCategoryBoundary ? (gfrDisplay || acrDisplay).raw : "",
        });
        if (card !== null) { S += card; return; }
      }
      if (l === "cg" && de === "cg" && Sk === "cg") {
        const markerNote = creatinineContext.status === "unknown"
          ? '<p class="clcr-egfr-note">Nie potwierdzono stabilności kreatyniny — wynik orientacyjny.</p>'
          : "";
        S += `<div class="result-box clcr-egfr-result clcr-cg-result"
          data-clcr-formula="${$t}" data-clcr-code="${Dt}"${seriesAttr}
          data-clcr-tone="neutral"
          data-clcr-display-value="${clcrEscapeHtml(displayValue)}"
          data-clcr-display-unit="${clcrEscapeHtml(Z.trim())}"
          data-clcr-display-label="Cockcroft–Gault · masa rzeczywista"
          data-clcr-status="Oszacowany klirens kreatyniny">
          <div class="clcr-egfr-result-heading">
            <strong class="clcr-egfr-status">Oszacowany klirens kreatyniny</strong>
          </div>
          <div class="clcr-egfr-number">
            <span class="clcr-egfr-value">${displayValue}</span>
            <span class="clcr-egfr-unit">${Z.trim()}</span>
          </div>
          <div class="clcr-egfr-formula">Cockcroft–Gault · masa rzeczywista</div>
          ${markerNote}
        </div>`;
        return;
      }
      if (
        ["egfr", "ckid_u25"].includes(de) &&
        typeof window.ClcrClinicalSafety?.egfrPresentation === "function"
      ) {
        const presentation = window.ClcrClinicalSafety.egfrPresentation({
          value: w,
          age: t,
          assay: populationContext.scrAssay,
          markerPolicy: creatinineContext,
        });
        if (!presentation.valueVisible) return;
        const category = presentation.category;
        const abnormal = ["warning", "danger"].includes(presentation.tone);
        const categoryBadge = category
          ? `<span class="clcr-egfr-category">${clcrEscapeHtml(category.code)}</span>`
          : "";
        const categoryDescription = category
          ? `<p class="clcr-egfr-category-description">Kategoria GFR wg KDIGO: ${clcrEscapeHtml(category.label)}</p>`
          : "";
        const reasons = presentation.reasons.map(
          (reason) => `<p class="clcr-egfr-note">${clcrEscapeHtml(reason)}</p>`,
        ).join("");
        const pediatricNote = category && t >= 2 && t < 18 && w < 90
          ? '<p class="clcr-egfr-note">eGFR &lt;90 mL/min/1,73 m² u dziecka w wieku co najmniej 2 lat jest wartością niską i wymaga oceny w pełnym kontekście klinicznym; pojedynczy wynik nie rozpoznaje CKD.</p>'
          : "";
        const boundary = category && gfrDisplay?.crossesCategoryBoundary
          ? gfrDisplay.raw
          : "";
        S += `<div class="result-box clcr-egfr-result${abnormal ? " out-of-range" : ""}"
          data-clcr-formula="${$t}" data-clcr-code="${Dt}"${seriesAttr}
          data-clcr-tone="${presentation.tone}"
          data-clcr-display-value="${clcrEscapeHtml(displayValue)}"
          data-clcr-display-unit="${clcrEscapeHtml(Z.trim())}"
          data-clcr-display-label="${clcrEscapeHtml(r)}"
          data-clcr-status="${clcrEscapeHtml(presentation.label)}"
          data-clcr-category="${category ? category.code : ""}"
          data-clcr-boundary="${clcrEscapeHtml(boundary)}">
          <div class="clcr-egfr-result-heading">
            <strong class="clcr-egfr-status">${clcrEscapeHtml(presentation.label)}</strong>
            ${categoryBadge}
          </div>
          <div class="clcr-egfr-number">
            <span class="clcr-egfr-value">${displayValue}</span>
            <span class="clcr-egfr-unit">${Z.trim()}</span>
          </div>
          ${category ? calculationDetail : ""}
          <div class="clcr-egfr-formula">eGFR · ${clcrEscapeHtml(r)}</div>
          ${categoryDescription}${reasons}${pediatricNote}
        </div>`;
        return;
      }
      S += `<div class="result-box${at ? "" : " out-of-range"}" data-clcr-formula="${$t}" data-clcr-code="${Dt}"${seriesAttr}><strong>${r}:</strong> ${displayValue}${Z}${calculationDetail}${lt}</div>`;
    }
    function T(r = {}) {
      const gfrEntries =
          r.includeG === !1
            ? []
            : Array.isArray(r.gfrEntries)
              ? r.gfrEntries
              : [
                  {
                    value: X,
                    formulaId: "egfr",
                    label: "2021 CKD\u2011EPI",
                    requiresCreatinine: true,
                    requiresCystatin: false,
                  },
                ],
        bsaFormulaId =
          r.bsaFormulaId ||
          l ||
          (gfrEntries[0] && gfrEntries[0].formulaId) ||
          "",
        validGEntries = gfrEntries.filter((entry) => {
          if (!entry || !isFiniteNum(entry.value) || t < 2) return false;
          const resolution = resolveClcrCalculationAssumptions(entry.formulaId);
          return resolution.allowed && resolution.calculationContext.markerPolicy.categoryAllowed;
        }),
        hasG = validGEntries.length > 0,
        hasA =
          r.includeA !== !1 &&
          u &&
          isFiniteNum(j) &&
          t >= 2 &&
          spotSampleKind === "firstMorning" &&
          spotConfounders.length === 0;
      if (r.includeBsa !== !1 && W) {
        const bsaMarkup = `<div class="result-box"${bsaFormulaId ? ` data-clcr-formula="${clcrEscapeHtml(bsaFormulaId)}"` : ""}><strong>Powierzchnia cia\u0142a (${clcrEscapeHtml(bsaMethod)})</strong> ${W.toFixed(2)}\u202Fm\xB2</div>`;
        if (["egfr", "ckid_u25"].includes(l)) {
          S += `<details class="clcr-egfr-result-details" data-clcr-formula="${clcrEscapeHtml(bsaFormulaId)}"><summary>Powierzchnia ciała — szczegóły</summary>${bsaMarkup}</details>`;
        } else S = bsaMarkup + S;
      }
      validGEntries.forEach((entry) => {
        // The average already carries its G category and full table in one card.
        if (entry.formulaId === "ckid_u25_cr_cys") return;
        if (
          ["egfr", "ckid_u25"].includes(entry.formulaId) &&
          typeof window.ClcrClinicalSafety?.egfrPresentation === "function"
        ) return;
        const w =
          window.ClcrClinicalSafety &&
          typeof window.ClcrClinicalSafety.kdigoGCategory == "function"
            ? window.ClcrClinicalSafety.kdigoGCategory(entry.value)
            : null;
        if (!w) return;
        const formulaId = clcrEscapeHtml(entry.formulaId || "egfr"),
          sourceLabel = entry.label
            ? ` (${clcrEscapeHtml(entry.label)})`
            : "";
        S += `<div class="result-box" data-clcr-formula="${formulaId}"><strong>Kategoria GFR wg KDIGO${sourceLabel}:</strong> ${w.label}</div>`;
      });
      if (t >= 2 && t < 18) {
        const warnedFormulaIds = new Set();
        validGEntries
          .filter((entry) => entry.formulaId !== "ckid_u25_cr_cys" && entry.value < 90 && !(
            ["egfr", "ckid_u25"].includes(entry.formulaId) &&
            typeof window.ClcrClinicalSafety?.egfrPresentation === "function"
          ))
          .forEach((entry) => {
            const formulaId = entry.formulaId || "ckid_u25";
            if (warnedFormulaIds.has(formulaId)) return;
            warnedFormulaIds.add(formulaId);
            S += `<div class="result-box warn-yellow" data-clcr-formula="${clcrEscapeHtml(formulaId)}"><strong>Ocena pediatryczna:</strong> eGFR &lt;90 mL/min/1,73 m² u dziecka w wieku co najmniej 2 lat jest wartością niską i wymaga oceny w pełnym kontekście klinicznym; pojedynczy wynik nie rozpoznaje CKD.</div>`;
          });
      }
      if (hasA) {
        const w =
          window.ClcrClinicalSafety &&
          typeof window.ClcrClinicalSafety.kdigoACategory == "function"
            ? window.ClcrClinicalSafety.kdigoACategory(j)
            : null;
        w &&
          (S += `<div class="result-box" data-clcr-formula="ACR"><strong>Kategoria albuminurii wg KDIGO:</strong> ${w.label}</div>`);
      }
      if (hasG || hasA) {
        const w = hasG
          ? clcrEscapeHtml(validGEntries[0].formulaId || "egfr")
          : "ACR";
        if (w !== "ckid_u25_cr_cys") S += `<div class="result-box" data-clcr-formula="${w}"><strong>Uwaga:</strong> pojedynczy wynik eGFR/ACR nie rozpoznaje przewlekłej choroby nerek; należy ocenić przewlekłość, przyczynę i inne markery uszkodzenia nerek.</div>`;
      }
    }
    function z() {
      W &&
        (S =
          `<div class="result-box"><strong>Powierzchnia cia\u0142a (${clcrEscapeHtml(bsaMethod)})</strong> ${W.toFixed(2)}\u202Fm\xB2</div>` +
          S);
    }
    let cgContextRendered = !1;
    function appendCgContext() {
      // The indexed result supplies its own concise, correctly owned Details.
      if (l === "cg_norm") return;
      if (cgContextRendered) return;
      cgContextRendered = !0;
      if (l === "cg") {
        S += '<details class="clcr-egfr-result-details clcr-cg-limitations" data-clcr-formula="cg"><summary>Ograniczenia i źródła</summary><p>Użyto rzeczywistej masy ciała. Otyłość, niedowaga, obrzęki lub nietypowa masa mięśniowa mogą zmniejszać wiarygodność oszacowania. Wzór opracowano przed standaryzacją oznaczeń kreatyniny.</p><p><a href="https://doi.org/10.1159/000180580" target="_blank" rel="noopener noreferrer">Cockcroft i Gault, 1976</a> · <a href="https://kdigo.org/wp-content/uploads/2024/03/KDIGO-2024-CKD-Guideline.pdf#page=134" target="_blank" rel="noopener noreferrer">KDIGO 2024, §4.2, S249</a></p></details>';
        return;
      }
      S +=
        '<div class="result-box warn-yellow" data-clcr-formula="cg"><strong>Założenie Cockcrofta–Gaulta:</strong> użyto podanej rzeczywistej masy ciała. W otyłości, niedowadze, obrzękach lub przy nietypowej masie mięśniowej potrzebna jest jawna polityka masy. To eCrCl, nie eGFR; dawkowanie należy sprawdzić w informacji o konkretnym leku i jego badanej populacji.</div>';
    }
    const m = {};
    ((m.egfr = isFiniteNum(X) ? X : null),
      (m.ckid_u25 = isFiniteNum(ckidU25Gfr) ? ckidU25Gfr : null),
      (m.egfr_cr_cys =
        ckdEpiCrCysResult && ckdEpiCrCysResult.ok
          ? ckdEpiCrCysResult.value
          : null),
      (m.ckid_u25_cys =
        ckidU25CysResult && ckidU25CysResult.ok
          ? ckidU25CysResult.value
          : null),
      (m.ckid_u25_cr_cys =
        ckidU25CrCysResult && ckidU25CrCysResult.ok
          ? ckidU25CrCysResult.value
          : null),
      (m.neonatal_egfr = isFiniteNum(neonatalGfr) ? neonatalGfr : null),
      (m.cg = u && s > 0 && isFiniteNum(ne) ? ne : null),
      (m.cg_norm =
        u && W && s > 0 && isFiniteNum(normalizedCg) ? normalizedCg : null));
    const V =
      timedCrCl &&
      timedCrCl.ok &&
      creatinineContext.calculationAllowed
        ? timedCrCl
        : null;
    if (
      ((m.cl24 = V), (m.sch_var = null), (m.sch_idms = null), p > 0 && d > 0)
    ) {
      if (
        o &&
        t >= 1 &&
        t < 17 &&
        creatinineContext.calculationAllowed
      ) {
        const r = clCrSchwartzIDMS(p, d);
        r && isFiniteNum(r.gfr) && (m.sch_idms = r);
      }
    }
    function appendExtendedEgfrFailure(formulaId, result) {
      if (l !== formulaId || !result || result.ok) return;
      S += `<div class="result-box warn-yellow" data-clcr-formula="${clcrEscapeHtml(formulaId)}"><strong>Nie obliczono:</strong> ${clcrEscapeHtml(result.error || "Uzupełnij wymagane dane i metadane oznaczeń.")}</div>`;
    }
    function appendExtendedEgfrWarnings(formulaId, result) {
      if (!result || !result.ok) return;
      // The average profile is visible next to its result, without a duplicate warning.
      (formulaId === "ckid_u25_cr_cys" ? [] : result.warnings || []).forEach((warning) => {
        S += `<div class="result-box warn-yellow" data-clcr-formula="${clcrEscapeHtml(formulaId)}"><strong>Profil równania:</strong> ${clcrEscapeHtml(warning)}</div>`;
      });
      if (
        formulaId.startsWith("ckid_u25") &&
        cystatinCAssayMethod !== "nephelometric" &&
        (formulaId !== "ckid_u25_cr_cys" || ["immunoturbidimetric", "other"].includes(cystatinCAssayMethod))
      ) {
        const methodLabel =
          cystatinCAssayMethod === "immunoturbidimetric"
            ? "metodę immunoturbidymetryczną"
            : cystatinCAssayMethod === "other"
              ? "inną metodę"
              : "nie określono metody";
        S += `<div class="result-box warn-yellow" data-clcr-formula="${clcrEscapeHtml(formulaId)}"><strong>Metoda cystatyny C:</strong> ${clcrEscapeHtml(methodLabel)}. NIDDK opisuje dla CKiD U25 oznaczenie nefelometryczne; uwzględnij możliwe ograniczenie porównywalności.</div>`;
      }
    }
    function L(r) {
      if (!resolveClcrCalculationAssumptions(r).allowed) return;
      switch (r) {
        case "egfr":
          m.egfr != null &&
            q(
              "2021 CKD\u2011EPI eGFRcr",
              m.egfr,
              "\u202FmL/min/1,73\u202Fm\xB2",
              "egfr",
              r,
              "egfr",
            );
          break;
        case "egfr_cr_cys":
          if (m.egfr_cr_cys != null) {
            q(
              "2021 CKD\u2011EPI eGFRcr\u2011cys",
              m.egfr_cr_cys,
              "\u202FmL/min/1,73\u202Fm\xB2",
              "egfr_cr_cys",
              r,
              "egfr_cr_cys",
            );
            appendExtendedEgfrWarnings(r, ckdEpiCrCysResult);
          } else appendExtendedEgfrFailure(r, ckdEpiCrCysResult);
          break;
        case "ckid_u25_cys":
          if (m.ckid_u25_cys != null) {
            q(
              "CKiD U25 eGFRcys",
              m.ckid_u25_cys,
              "\u202FmL/min/1,73\u202Fm\xB2",
              "ckid_u25_cys",
              r,
              "ckid_u25_cys",
            );
            appendExtendedEgfrWarnings(r, ckidU25CysResult);
          } else appendExtendedEgfrFailure(r, ckidU25CysResult);
          break;
        case "ckid_u25_cr_cys":
          if (m.ckid_u25_cr_cys != null) {
            q(
              "CKiD U25 eGFRcr\u2011cys (średnia)",
              m.ckid_u25_cr_cys,
              "\u202FmL/min/1,73\u202Fm\xB2",
              "ckid_u25_cr_cys",
              r,
              "ckid_u25_cr_cys",
            );
            appendExtendedEgfrWarnings(r, ckidU25CrCysResult);
          } else appendExtendedEgfrFailure(r, ckidU25CrCysResult);
          break;
        case "ckid_u25":
          if (m.ckid_u25 != null) {
            q(
              "CKiD U25 eGFRcr (2021)",
              m.ckid_u25,
              "\u202FmL/min/1,73\u202Fm\xB2",
              "ckid_u25",
              r,
              "ckid_u25",
            );
            S +=
              '<div class="result-box warn-yellow" data-clcr-formula="ckid_u25"><strong>Profil CKiD U25:</strong> równanie opracowano głównie u dzieci i młodych osób z łagodną lub umiarkowaną CKD. Przy wyższych wartościach GFR niepewność oszacowania wymaga uwzględnienia trendu i pełnego kontekstu klinicznego.</div>';
          }
          if (m.ckid_u25 != null && t >= 18 && t < 26) {
            S +=
              '<div class="result-box" data-clcr-formula="ckid_u25"><strong>Wiek 18–25 lat:</strong> zgodnie z NIDDK wynik CKiD U25 należy oceniać razem z wynikiem kalkulatora dla dorosłych (2021 CKD‑EPI).</div>';
          }
          break;
        case "neonatal_egfr":
          m.neonatal_egfr != null &&
            q(
              window.ClcrResultReferenceData?.PROFILE?.neonatal?.resultLabel || "Szacowany eGFR",
              m.neonatal_egfr,
              "\u202FmL/min/1,73\u202Fm\xB2",
              "neonatal_egfr",
              r,
              "neonatal_egfr",
            );
          break;
        case "cg":
          if (m.cg != null) {
            q(
              "eCrCl Cockcroft\u2013Gault (masa rzeczywista)",
              m.cg,
              "\u202FmL/min",
              "cg",
              r,
              "cg",
            );
            appendCgContext();
          }
          break;
        case "cg_norm":
          if (m.cg_norm != null) {
            q(
              "eCrCl Cockcroft\u2013Gault (1,73\u202Fm\xB2; masa rzeczywista)",
              m.cg_norm,
              "\u202FmL/min/1,73\u202Fm\xB2",
              "cg",
              r,
              "cg_norm",
            );
            appendCgContext();
          }
          break;
        case "cl24":
          if (m.cl24 != null) {
            q(
              "Klirens kreatyniny",
              m.cl24.absoluteMlMin,
              "\u202FmL/min",
              "cl24",
              r,
              "cl24",
            );
          } else if (l === "cl24" && timedCrCl && !timedCrCl.ok) {
            S += `<div class="result-box warn-yellow" data-clcr-formula="cl24"><strong>Nie obliczono:</strong> ${clcrEscapeHtml(timedCrCl.error)}</div>`;
          }
          break;
        case "sch_var":
          S +=
            '<div class="result-box warn-yellow" data-clcr-formula="sch_var"><strong>Nie obliczono:</strong> Legacy Schwartz został wyłączony z rutynowego użycia.</div>';
          break;
        case "sch_idms":
          if (m.sch_idms != null) {
            q(
              "Bedside Schwartz 2009 (IDMS; k\u202F=\u202F0,413)",
              m.sch_idms.gfr,
              "\u202FmL/min/1,73\u202Fm\xB2",
              "sch",
              r,
              "sch_idms",
            );
            S +=
              '<div class="result-box warn-yellow" data-clcr-formula="sch_idms"><strong>Profil walidacyjny:</strong> równanie opracowano u dzieci z CKD w wieku 1–16 lat, z mierzonym GFR około 15–75 mL/min/1,73 m² i kreatyniną oznaczaną metodą zgodną z IDMS. CKiD U25 pozostaje preferowaną współczesną ścieżką kreatyninową.</div>';
          }
          break;
        case "ACR":
          if (acrEvaluation.valid && window.ClcrAcrUi) S += window.ClcrAcrUi.renderResult(acrEvaluation);
          break;
        case "PCR":
          if (pcrEvaluation.valid && window.ClcrPcrUi) S += window.ClcrPcrUi.renderResult(pcrEvaluation);
          break;
      }
    }
    if (l) {
      if (!selectedSafety.eligible) {
        const r = clcrEscapeHtml(selectedSafety.reason || "Wzór jest niedostępny.");
        S += `<div class="result-box warn-yellow" data-clcr-formula="${clcrEscapeHtml(l)}"><strong>Nie obliczono:</strong> ${r}</div>`;
      } else {
        L(l);
      }
      if (
        [
          "egfr",
          "ckid_u25",
          "egfr_cr_cys",
          "ckid_u25_cys",
          "ckid_u25_cr_cys",
        ].includes(l) &&
        selectedSafety.eligible
      ) {
        const transitionAge = t >= 18 && t < 26,
          formulaMeta = {
            egfr: {
              value: m.egfr,
              label: "2021 CKD\u2011EPI eGFRcr",
              requiresCreatinine: true,
              requiresCystatin: false,
            },
            egfr_cr_cys: {
              value: m.egfr_cr_cys,
              label: "2021 CKD\u2011EPI eGFRcr\u2011cys",
              requiresCreatinine: true,
              requiresCystatin: true,
            },
            ckid_u25: {
              value: m.ckid_u25,
              label: "CKiD U25 eGFRcr",
              requiresCreatinine: true,
              requiresCystatin: false,
            },
            ckid_u25_cys: {
              value: m.ckid_u25_cys,
              label: "CKiD U25 eGFRcys",
              requiresCreatinine: false,
              requiresCystatin: true,
            },
            ckid_u25_cr_cys: {
              value: m.ckid_u25_cr_cys,
              label: "CKiD U25 eGFRcr\u2011cys",
              requiresCreatinine: true,
              requiresCystatin: true,
            },
          },
          transitionPartner = {
            egfr: "ckid_u25",
            egfr_cr_cys: "ckid_u25_cr_cys",
            ckid_u25: "egfr",
            ckid_u25_cys: null,
            ckid_u25_cr_cys: "egfr_cr_cys",
          }[l];
        if (transitionAge && l === "ckid_u25_cys") {
          S +=
            '<div class="result-box warn-yellow" data-clcr-formula="ckid_u25_cys"><strong>Porównanie w wieku 18–25 lat:</strong> kalkulator nie implementuje dorosłego równania opartego wyłącznie na cystatynie C. Nie porównano CKiD U25 eGFRcys z równaniem łączonym eGFRcr‑cys, ponieważ używają różnych zestawów markerów.</div>';
        }
        if (transitionAge) {
          if (transitionPartner) {
            const selectedMarkup = S;
            S = "";
            L(transitionPartner);
            const comparisonMarkup = S;
            S = selectedMarkup + (comparisonMarkup ? `<div data-clcr-comparison-for="${clcrEscapeHtml(l)}">${comparisonMarkup}</div>` : "");
          }
          if (
            transitionPartner &&
            !isFiniteNum(formulaMeta[transitionPartner]?.value)
          ) {
            S += `<div class="result-box warn-yellow" data-clcr-formula="${clcrEscapeHtml(l)}"><strong>Porównanie w wieku 18\u201125 lat niekompletne:</strong> NIDDK zaleca ocenę wyniku U25 razem z odpowiednim kalkulatorem dla dorosłych; uzupełnij wymagane markery, wzrost i metadane oznaczeń.</div>`;
          }
        }
        const selectedEntry = {
            value: formulaMeta[l]?.value,
            formulaId: l,
            label: formulaMeta[l]?.label,
            requiresCreatinine: formulaMeta[l]?.requiresCreatinine,
            requiresCystatin: formulaMeta[l]?.requiresCystatin,
          },
          partnerEntry =
            transitionAge && transitionPartner
              ? {
                  value: formulaMeta[transitionPartner]?.value,
                  formulaId: transitionPartner,
                  label: formulaMeta[transitionPartner]?.label,
                  requiresCreatinine:
                    formulaMeta[transitionPartner]?.requiresCreatinine,
                  requiresCystatin:
                    formulaMeta[transitionPartner]?.requiresCystatin,
                }
              : null;
        T({
          includeG: !0,
          includeA: !1,
          includeBsa: l !== "ckid_u25_cr_cys",
          gfrEntries: partnerEntry
            ? [selectedEntry, partnerEntry]
            : [selectedEntry],
        });
      }
      else if (l === "neonatal_egfr" && selectedSafety.eligible)
        T({ includeG: !1, includeA: !1, includeBsa: !1 });
      else if (l === "ACR") {
        // Its single result already contains the category and source context.
      } else if (l === "PCR") {
        // PCR owns its one result, applicable limits and specimen qualification.
      } else if (["CaCr_spot", "OxCr_spot", "CitCr_spot"].includes(l)) {
        // Its Mayo card below owns the number, two-sided norm and limitations.
      }
      else if (l !== "cg_norm") z();
    } else {
      if (!o) {
        S +=
          '<div class="result-box warn-yellow"><strong>Wiek:</strong> podaj pełne lata i miesiące; u pacjenta w wieku 0 lat pole miesięcy jest wymagane.</div>';
      } else if (!creatinineContext.calculationAllowed) {
        S += `<div class="result-box warn-yellow"><strong>Nie obliczono eGFR/eCrCl:</strong> ${clcrEscapeHtml(creatinineContext.message)}</div>`;
      } else {
        L("neonatal_egfr");
        L("ckid_u25");
        if (cystatinC !== null) {
          t < 26 && (L("ckid_u25_cr_cys"), L("ckid_u25_cys"));
          t >= 18 && L("egfr_cr_cys");
        }
        L("egfr");
        L("cg");
        L("cg_norm");
        L("cl24");
        L("ACR");
        L("PCR");
        if (ageContext.totalMonths === 0 && ageContext.daysOfLife === null) {
          S +=
            '<div class="result-box warn-yellow" data-clcr-formula="neonatal_egfr"><strong>Wiek noworodkowy:</strong> podaj ukończone dni życia (0–28) i potwierdź urodzenie o czasie, aby ocenić dostępność wzoru.</div>';
        } else if (
          ageContext.totalMonths === 0 &&
          ageContext.daysOfLife !== null &&
          !neonatalSafety.eligible
        ) {
          const r = neonatalSafety;
          S += `<div class="result-box warn-yellow" data-clcr-formula="neonatal_egfr"><strong>Nie obliczono eGFR noworodka:</strong> ${clcrEscapeHtml(r && r.reason ? r.reason : "nie potwierdzono populacji wzoru.")}</div>`;
        } else if (t < 1 && ageContext.totalMonths > 0) {
          S +=
            '<div class="result-box warn-yellow"><strong>Brak właściwego wzoru:</strong> kalkulator nie raportuje eGFR u niemowląt po 28. dniu życia i przed ukończeniem 1. roku, ponieważ nie wdrożono zwalidowanego równania dla tej populacji.</div>';
        }
      }
      const automaticGfrEntries = [],
        automaticCreatinineEligible = [
          "enzymatic_idms",
          "jaffe_idms",
        ].includes(resolveClcrCalculationAssumptions("egfr").calculationContext.presentationAssay) ||
          resolveClcrCalculationAssumptions("egfr").calculationContext.creatinineStandardization === "IDMS",
        automaticCystatinEligible =
          resolveClcrCalculationAssumptions("ckid_u25_cys").calculationContext.cystatinCStandardization === "ERM-DA471/IFCC";
      if (o && t < 26) {
        const pediatricAutomatic = [
          {
              value: m.ckid_u25_cr_cys,
              formulaId: "ckid_u25_cr_cys",
              label: "CKiD U25 eGFRcr\u2011cys",
              requiresCreatinine: true,
              requiresCystatin: true,
              markerEligible:
                automaticCreatinineEligible &&
                automaticCystatinEligible,
            },
          {
            value: m.ckid_u25,
            formulaId: "ckid_u25",
            label: "CKiD U25 eGFRcr",
            requiresCreatinine: true,
            requiresCystatin: false,
            markerEligible: automaticCreatinineEligible,
          },
          {
            value: m.ckid_u25_cys,
            formulaId: "ckid_u25_cys",
            label: "CKiD U25 eGFRcys",
            requiresCreatinine: false,
            requiresCystatin: true,
            markerEligible: automaticCystatinEligible,
          },
        ].find(
          (entry) => entry.markerEligible && isFiniteNum(entry.value),
        );
        pediatricAutomatic &&
          automaticGfrEntries.push(pediatricAutomatic);
      }
      if (o && t >= 18) {
        const adultAutomatic = [
          {
              value: m.egfr_cr_cys,
              formulaId: "egfr_cr_cys",
              label: "2021 CKD\u2011EPI eGFRcr\u2011cys",
              requiresCreatinine: true,
              requiresCystatin: true,
              markerEligible: resolveClcrCalculationAssumptions("egfr_cr_cys").allowed,
            },
          {
            value: m.egfr,
            formulaId: "egfr",
            label: "2021 CKD\u2011EPI eGFRcr",
            requiresCreatinine: true,
            requiresCystatin: false,
            markerEligible: automaticCreatinineEligible,
          },
        ].find(
          (entry) => entry.markerEligible && isFiniteNum(entry.value),
        );
        adultAutomatic && automaticGfrEntries.push(adultAutomatic);
      }
      T({
        includeG: automaticGfrEntries.length > 0,
        includeA: !0,
        gfrEntries: automaticGfrEntries,
      });
    }
    le = packClcrSupplementaryMarkup(S, l);
  })();
  const $e = document.getElementById("formulaPicker"),
    _e = ($e && $e.value) || "",
    Ee = [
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
      "ACR",
      "PCR",
    ];
  if ((le || "").trim() || rt || (mt === "spot" && se)) {
    const i = document.getElementById("samePatientMode"),
      l = $("clcrInfo"),
      u = $("results");
    ((i && i.checked && _e && Ee.indexOf(_e) === -1) ||
      clcrSetTrustedMarkup(l, le, "clcr result html"),
      u && (u.style.display = "grid"),
      window.clcrSamePatientAggregator &&
        typeof window.clcrSamePatientAggregator.afterClcrRender == "function" &&
        window.clcrSamePatientAggregator.afterClcrRender({
          formulaId: _e,
          clFormulaIds: Ee,
          clcrInfoEl: l,
          resultsEl: u,
        }));
  } else {
    const i = $("clcrInfo"),
      l = $("results");
    (clcrClearElement(i),
      l && (l.style.display = "none"),
      window.clcrSamePatientAggregator &&
        typeof window.clcrSamePatientAggregator.afterClcrRender == "function" &&
        window.clcrSamePatientAggregator.afterClcrRender({
          formulaId: _e,
          clFormulaIds: Ee,
          clcrInfoEl: i,
          resultsEl: l,
        }));
  }
  const Y = +$("Ucr").value,
    ie = s,
    De = +$("U_UA").value,
    Gt = +$("S_UA").value,
    Ke = +$("U_Ca").value,
    Me = +$("U_Mg").value,
    fe = +$("U_PO4").value;
  const ke = readClcrOptionalNumber("U_Na"),
    xe = readClcrOptionalNumber("U_K"),
    qe = readClcrOptionalNumber("U_Cl"),
    Ce = +$("U_Prot").value,
    Ie = +$("S_Ca").value,
    Ze = document.getElementById("S_Ca_unit"),
    Re = Ze ? Ze.value : "mg/dl";
  let Qe = null;
  Ie && Re && Re !== "" && (Qe = Re === "mmol/L" ? Ie * 4 : Ie);
  const Ht = Qe,
    ye = readClcrOptionalNumber("U_pH"),
    ft = +$("Ox_Cr_spot").value,
    pt = +$("Cit_Cr_spot").value,
    Wt = readClcrOptionalNumber("S_PTH"),
    qt = readClcrOptionalNumber("S_VitD"),
    gt = +$("U_Ox").value,
    Fe = +$("U_Cit").value,
    Ye = +$("U_Cys").value,
    we = readClcrOptionalNumber("pH24"),
    pe = window.ClcrSavedLegacyCalculator.math.calciumMgDl(Ke),
    Ue = window.ClcrSavedLegacyCalculator.math.magnesiumMgDl(Me),
    oxalateMg24 =
      gt && collectionDailyVolume
        ? (gt * collectionDailyVolume) / 100
        : null,
    citrateMg24 =
      Fe && collectionDailyVolume
        ? (Fe * collectionDailyVolume) / 100
        : null,
    cystineDzm =
      window.ClcrClinicalSafety &&
      typeof window.ClcrClinicalSafety.computeCystineDzm == "function"
        ? window.ClcrClinicalSafety.computeCystineDzm({
            concentrationMgDl:
              $("U_Cys") && String($("U_Cys").value || "").trim() !== ""
                ? Ye
                : null,
            volumeMl:
              collectionDailyVolume > 0 ? collectionDailyVolume : null,
          })
        : Ye >= 0 && collectionDailyVolume > 0
          ? {
              concentrationMgL: Ye * 10,
              totalMg24h: (Ye * collectionDailyVolume) / 100,
              totalMmol24h:
                (Ye * collectionDailyVolume) / 100 / 240.3,
            }
          : null,
    cystineMg24 = cystineDzm ? cystineDzm.totalMg24h : null,
    cystineMmol24 = cystineDzm ? cystineDzm.totalMmol24h : null,
    wt = ratio(ft, c),
    ht = ratio(pt, c),
    Te = excr_mgkg(pe, collectionDailyVolume, ie),
    phosphorusDzm =
      window.ClcrClinicalSafety &&
      typeof window.ClcrClinicalSafety.computePhosphorusDzm == "function"
        ? window.ClcrClinicalSafety.computePhosphorusDzm({
            concentrationMgDl:
              $("U_PO4") && String($("U_PO4").value || "").trim() !== ""
                ? fe
                : null,
            volumeMl:
              collectionDailyVolume > 0 ? collectionDailyVolume : null,
          })
        : fe >= 0 && collectionDailyVolume > 0
          ? {
              totalMg24h: (fe * collectionDailyVolume) / 100,
              totalMmol24h:
                (fe * collectionDailyVolume) / 100 / 30.9738,
            }
          : null,
    Ct = phosphorusDzm ? phosphorusDzm.totalMg24h : null,
    PiMmol24 = phosphorusDzm ? phosphorusDzm.totalMmol24h : null,
    uricAcidMg24 =
      De && collectionDailyVolume
        ? (De * collectionDailyVolume) / 100
        : null,
    calciumMmol24 =
      Ke && collectionDailyVolume
        ? (Ke * collectionDailyVolume) / 1e3
        : null,
    magnesiumMg24 =
      Me && collectionDailyVolume
        ? (Me * collectionDailyVolume) / 1e3
        : null;
  const tmpGfrRequested = _e === "TMP_GFR" || ["U_PO4_spot", "S_PO4_spot"].some(id => String($(id)?.value || "").trim() !== ""),
    tmpGfrEvaluation = evaluateClcrTmpGfr();
  let ve = "";
  function y(i, l, u = "", S, Sk) {
    if (!isFiniteNum(l)) return;
    const q = i.replace(/\u00A0/g, " "),
      T = ageContext && ageContext.valid ? ageContext.group : null,
      z = T ? refRanges[S]?.[T] || null : null;
    let m = !0,
      V = "";
    if (z) {
      const L = z.min !== void 0 ? z.min : "",
        r = z.max !== void 0 ? z.max : "";
      ((V = ` (<span class="range">${L !== "" ? L : "\u2013"}\u2011${r !== "" ? r : "\u2013"}${u}</span>)`),
        ((z.min !== void 0 && l < z.min) || (z.max !== void 0 && l > z.max)) &&
          (m = !1));
    }
    const L = u === "mg/mg" ? 3 : 1;
    const Sa = Sk
      ? ` data-clcr-series="${clcrEscapeHtml(Sk)}" data-clcr-value="${l}"`
      : "";
    if (Sk) {
      const formulaId = ["Prot_mg24", "Prot_g24", "Prot_bsa"].includes(Sk) ? "Prot_mgkg" : (S || Sk);
      const card = renderResultCard({ formulaId, code: S || Sk, series: Sk, value: l, displayValue: l.toFixed(L), unit: u, label: q });
      if (card !== null) { ve += card; return; }
    }
    ve += `<div class="result-box${m ? "" : " out-of-range"}"${Sa}><strong>${q}:</strong> ${l.toFixed(L)} ${u}${V}</div>`;
  }
  if (_e === "Ca_Cr" || window.ClcrUiWorkflow?.state.legacyBroad && cacrDzmEvaluation.valid) {
    ve += window.ClcrCacrDzmUi ? window.ClcrCacrDzmUi.renderResult(cacrDzmEvaluation)
      : '<div class="cacr-result-error" data-clcr-formula="Ca_Cr"><strong>Nie można wyświetlić wyniku</strong><p>Odśwież aplikację, aby wczytać moduł Ca/Cr z DZM.</p></div>';
  }
  if (_e === "B_Cr" || window.ClcrUiWorkflow?.state.legacyBroad && proteinCreatinineEvaluation.valid) {
    ve += window.ClcrProteinCreatinineUi ? window.ClcrProteinCreatinineUi.renderResult(proteinCreatinineEvaluation)
      : '<div class="bcr-result-error" data-clcr-formula="B_Cr"><strong>Nie można wyświetlić wyniku</strong><p>Odśwież aplikację, aby wczytać moduł B/Cr z DZM.</p></div>';
  }
  if (_e === "AGs" || window.ClcrUiWorkflow?.state.legacyBroad && serumAnionGapEvaluation.valid) {
    ve += window.ClcrSerumAnionGapUi ? window.ClcrSerumAnionGapUi.renderResult(serumAnionGapEvaluation)
      : '<div class="ags-result-error" data-clcr-formula="AGs"><strong>Nie można wyświetlić wyniku</strong><p>Odśwież aplikację, aby wczytać moduł AG.</p></div>';
  }
  if (_e === "K_frac" || window.ClcrUiWorkflow?.state.legacyBroad && potassiumIndexEvaluation.valid) {
    ve += window.ClcrPotassiumIndexUi ? window.ClcrPotassiumIndexUi.renderResult(potassiumIndexEvaluation)
      : '<div class="kfr-result-error" data-clcr-formula="K_frac"><strong>Nie można wyświetlić wyniku</strong><p>Odśwież aplikację, aby wczytać moduł K/(K+Na).</p></div>';
  }
  if (_e === "PO4_Cr" || window.ClcrUiWorkflow?.state.legacyBroad && phosphorusCreatinineEvaluation.valid) {
    ve += window.ClcrPhosphorusCreatinineUi ? window.ClcrPhosphorusCreatinineUi.renderResult(phosphorusCreatinineEvaluation)
      : '<div class="picr-result-error" data-clcr-formula="PO4_Cr"><strong>Nie można wyświetlić wyniku</strong><p>Odśwież aplikację, aby wczytać moduł Pᵢ/Cr z DZM.</p></div>';
  }
  if (_e === "Mg_Ca" || window.ClcrUiWorkflow?.state.legacyBroad && magnesiumCalciumEvaluation.valid) {
    ve += window.ClcrMagnesiumCalciumUi ? window.ClcrMagnesiumCalciumUi.renderResult(magnesiumCalciumEvaluation)
      : '<div class="mgca-result-error" data-clcr-formula="Mg_Ca"><strong>Nie można wyświetlić wyniku</strong><p>Odśwież aplikację, aby wczytać moduł Mg/Ca z DZM.</p></div>';
  }
  if (_e === "KM_Cr" || window.ClcrUiWorkflow?.state.legacyBroad && urateCreatinineEvaluation.valid) {
    ve += window.ClcrUrateCreatinineUi ? window.ClcrUrateCreatinineUi.renderResult(urateCreatinineEvaluation)
      : '<div class="urate-creatinine-result-error" data-clcr-formula="KM_Cr"><strong>Nie można wyświetlić wyniku</strong><p>Odśwież aplikację, aby wczytać moduł KM/Cr.</p></div>';
  }
  if (_e === "K_mmol_d" || window.ClcrUiWorkflow?.state.legacyBroad && potassiumDzmEvaluation.valid) {
    ve += window.ClcrPotassiumDzmUi
      ? window.ClcrPotassiumDzmUi.renderResult(potassiumDzmEvaluation)
      : '<div class="potassium-dzm-result-error" data-clcr-formula="K_mmol_d"><strong>Nie można wyświetlić wyniku</strong><p>Odśwież aplikację, aby wczytać moduł potasu w DZM.</p></div>';
  }
  if (_e === "Na_mmol_d" || window.ClcrUiWorkflow?.state.legacyBroad && sodiumDzmEvaluation.valid) {
    ve += window.ClcrSodiumDzmUi
      ? window.ClcrSodiumDzmUi.renderResult(sodiumDzmEvaluation)
      : '<div class="sodium-dzm-result-error" data-clcr-formula="Na_mmol_d"><strong>Nie można wyświetlić wyniku</strong><p>Odśwież aplikację, aby wczytać moduł sodu w DZM.</p></div>';
  }
  if (_e === "Prot_mgkg" || window.ClcrUiWorkflow?.state.legacyBroad && proteinDzmEvaluation.valid) {
    ve += window.ClcrProteinDzmUi
      ? window.ClcrProteinDzmUi.renderResult(proteinDzmEvaluation)
      : '<div class="protein-dzm-result-error" data-clcr-formula="Prot_mgkg"><strong>Nie można wyświetlić wyniku</strong><p>Odśwież aplikację, aby wczytać moduł białka w DZM.</p></div>';
  }
  if (_e === "Ox_mgkg" || window.ClcrUiWorkflow?.state.legacyBroad && oxDzmEvaluation.valid) {
    ve += window.ClcrOxDzmUi
      ? window.ClcrOxDzmUi.renderResult(oxDzmEvaluation)
      : '<div class="ox-dzm-result-error" data-clcr-formula="Ox_mgkg"><strong>Nie można wyświetlić wyniku</strong><p>Odśwież aplikację, aby wczytać moduł szczawianów w DZM.</p></div>';
  }
  if (_e === "Cit_mgkg" || window.ClcrUiWorkflow?.state.legacyBroad && citDzmEvaluation.valid) {
    ve += window.ClcrCitDzmUi
      ? window.ClcrCitDzmUi.renderResult(citDzmEvaluation)
      : '<div class="cit-dzm-result-error" data-clcr-formula="Cit_mgkg"><strong>Nie można wyświetlić wyniku</strong><p>Odśwież aplikację, aby wczytać moduł cytrynianów w DZM.</p></div>';
  }
  if (_e === "PO4_mgkg" || window.ClcrUiWorkflow?.state.legacyBroad && po4DzmEvaluation.valid) {
    ve += window.ClcrPo4DzmUi
      ? window.ClcrPo4DzmUi.renderResult(po4DzmEvaluation)
      : '<div class="po4-dzm-result-error" data-clcr-formula="PO4_mgkg"><strong>Nie można wyświetlić wyniku</strong><p>Odśwież aplikację, aby wczytać moduł fosforu.</p></div>';
  }
  if (_e === "Mg_mgkg" || window.ClcrUiWorkflow?.state.legacyBroad && mgDzmEvaluation.valid) {
    ve += window.ClcrMgDzmUi
      ? window.ClcrMgDzmUi.renderResult(mgDzmEvaluation)
      : '<div class="mg-dzm-result-error" data-clcr-formula="Mg_mgkg"><strong>Nie można wyświetlić wyniku</strong><p>Odśwież aplikację, aby wczytać moduł magnezu.</p></div>';
  }
  if (_e === "Ca_mgkg" || window.ClcrUiWorkflow?.state.legacyBroad && caDzmEvaluation.valid) {
    ve += window.ClcrCaDzmUi
      ? window.ClcrCaDzmUi.renderResult(caDzmEvaluation)
      : '<div class="ca-dzm-result-error" data-clcr-formula="Ca_mgkg"><strong>Nie można wyświetlić wyniku</strong><p>Odśwież aplikację, aby wczytać moduł wapnia.</p></div>';
  }
  if (_e === "UA_mgkg" || window.ClcrUiWorkflow?.state.legacyBroad && uaEvaluation.valid) {
    ve += window.ClcrUaUi
      ? window.ClcrUaUi.renderResult(uaEvaluation)
      : '<div class="ua-result-error" data-clcr-formula="UA_mgkg"><strong>Nie można wyświetlić wyniku</strong><p>Odśwież aplikację, aby wczytać moduł kwasu moczowego.</p></div>';
  }
  // Ca/Cit has its own exact engine, interpretation and saved snapshot.
  if (_e === "Ca_Cit" || window.ClcrUiWorkflow?.state.legacyBroad && caCitEvaluation.valid) {
    ve += window.ClcrCaCitUi
      ? window.ClcrCaCitUi.renderResult(caCitEvaluation)
      : '<div class="ca-cit-result-error" data-clcr-formula="Ca_Cit"><strong>Nie można wyświetlić wyniku</strong><p>Odśwież aplikację, aby wczytać moduł Ca/Cit.</p></div>';
  }
  const spotFeFormulaIds = new Set([
      "FENa_spot",
      "FEK_spot",
      "FECl_spot",
      "FEHCO3_spot",
      "AGu_spot",
    ]),
    spotChemistryRequested =
      spotFeFormulaIds.has(_e) ||
      spotPairedChemistry ||
      [
        spotUrineSodium,
        spotSerumSodium,
        spotUrinePotassium,
        spotSerumPotassium,
        spotUrineChloride,
        spotSerumChloride,
        spotUrineBicarbonate,
        spotSerumBicarbonate,
      ].some((value) => value !== null);
  if (window.ClcrFenaUi && (fenaEvaluation.valid || _e === "FENa_spot")) {
    ve += window.ClcrFenaUi.renderResult(fenaEvaluation);
  }
  if (window.ClcrFekUi && (fekEvaluation.valid || _e === "FEK_spot")) {
    ve += window.ClcrFekUi.renderResult(fekEvaluation);
  } else if (_e === "FEK_spot") {
    ve += '<div class="fek-result-error" data-clcr-formula="FEK_spot"><strong>Nie można wyświetlić FEK</strong><p>Odśwież aplikację, aby wczytać moduł wyniku FEK.</p></div>';
  }
  if (window.ClcrFeclUi && (feclEvaluation.valid || _e === "FECl_spot")) {
    ve += window.ClcrFeclUi.renderResult(feclEvaluation);
  } else if (_e === "FECl_spot") {
    ve += '<div class="fecl-result-error" data-clcr-formula="FECl_spot"><strong>Nie można wyświetlić FECl</strong><p>Odśwież aplikację, aby wczytać moduł wyniku FECl.</p></div>';
  }
  if (window.ClcrFehco3Ui && (fehco3Evaluation.valid || _e === "FEHCO3_spot")) {
    ve += window.ClcrFehco3Ui.renderResult(fehco3Evaluation);
  } else if (_e === "FEHCO3_spot") {
    ve += '<div class="fehco3-result-error" data-clcr-formula="FEHCO3_spot"><strong>Nie można wyświetlić FEHCO₃</strong><p>Odśwież aplikację, aby wczytać moduł wyniku FEHCO₃.</p></div>';
  }
  if (window.ClcrUagUi && (uagEvaluation.valid || _e === "AGu_spot")) {
    ve += window.ClcrUagUi.renderResult(uagEvaluation);
  } else if (_e === "AGu_spot") {
    ve += '<div class="uag-result-error" data-clcr-formula="AGu_spot"><strong>Nie można wyświetlić UAG</strong><p>Odśwież aplikację, aby wczytać moduł wyniku UAG.</p></div>';
  }
  // Each selected FE/UAG owns its result or error. The legacy broad view can
  // show any complete calculation without demanding another confirmation.
  if (!spotFeFormulaIds.has(_e) && spotChemistryRequested &&
      ![fenaEvaluation, fekEvaluation, feclEvaluation, fehco3Evaluation, uagEvaluation].some(result => result.valid)) {
    ve += '<div class="result-box warn-yellow"><strong>Nie obliczono FE/UAG:</strong> uzupełnij stężenia potrzebne do wybranego obliczenia. Znana niezgodność próbek blokuje obliczenie.</div>';
  }
  const timedCollectionAnalyteProvided = [
    "U_Na",
    "U_K",
    "U_PO4",
    "U_UA",
    "U_Ca",
    "U_Mg",
    "U_Prot",
    "U_Ox",
    "U_Cit",
    "U_Cys",
  ].some((id) => {
    const element = $(id);
    return element && String(element.value || "").trim() !== "";
  });
  if (timedCollectionAnalyteProvided && !collectionDurationMinutes) {
    ve +=
      '<div class="result-box warn-yellow"><strong>Zbiórka czasowa:</strong> wpisz prawidłowy czas zbiórki większy od 0 godzin.</div>';
  } else if (
    timedCollectionAnalyteProvided &&
    collectionDurationMinutes &&
    !urineCollectionProtocolComplete
  ) {
    ve +=
      '<div class="result-box warn-yellow"><strong>Nie obliczono wartości /24 h:</strong> zgłoszono niepełną lub błędną zbiórkę moczu. Nie można traktować jej jako miarodajnej pełnej zbiórki.</div>';
  } else if (
    timedCollectionAnalyteProvided &&
    collectionDurationMinutes &&
    Math.abs(collectionDurationMinutes - 1440) > 0.5
  ) {
    ve += `<div class="result-box"><strong>Czas zbiórki:</strong> ${(collectionDurationMinutes / 60).toFixed(2)} h; ilości dobowe przeliczono z rzeczywistego czasu, bez zakładania 24 h.</div>`;
  }
  if (tmpGfrRequested) {
    ve += window.ClcrTmpGfrUi
      ? window.ClcrTmpGfrUi.renderResult(tmpGfrEvaluation)
      : '<div class="tmp-gfr-result-error" data-clcr-formula="TMP_GFR"><strong>Nie można wyświetlić TmP/GFR</strong><p>Odśwież aplikację, aby wczytać moduł wyniku.</p></div>';
  }
  const tmpGfrDetailsOpen = _e === "TMP_GFR" && $("clcr-tmp-gfr-details")?.open === true;
  const feclDetailsOpen = _e === "FECl_spot" && $("clcr-fecl-details")?.open === true;
  const fehco3DetailsOpen = _e === "FEHCO3_spot" && $("clcr-fehco3-details")?.open === true;
  const uagDetailsOpen = _e === "AGu_spot" && $("clcr-uag-details")?.open === true;
  const caDzmDetailsOpen = _e === "Ca_mgkg" && $("clcr-ca-dzm-details")?.open === true;
  const po4DzmDetailsOpen = _e === "PO4_mgkg" && $("clcr-po4-dzm-details")?.open === true;
  const proteinDzmDetailsOpen = _e === "Prot_mgkg" && $("clcr-protein-dzm-details")?.open === true;
  const oxDzmDetailsOpen = _e === "Ox_mgkg" && $("clcr-ox-dzm-details")?.open === true;
  const citDzmDetailsOpen = _e === "Cit_mgkg" && $("clcr-cit-dzm-details")?.open === true;
  const caCitDetailsOpen = _e === "Ca_Cit" && $("clcr-ca-cit-details")?.open === true;
  const sodiumDzmDetailsOpen = _e === "Na_mmol_d" && $("clcr-sodium-dzm-details")?.open === true;
  const cacrDzmDetailsOpen = _e === "Ca_Cr" && $("clcr-cacr-dzm-details")?.open === true;
  const proteinCreatinineDetailsOpen = _e === "B_Cr" && $("clcr-protein-creatinine-details")?.open === true;
  const serumAnionGapDetailsOpen = _e === "AGs" && $("clcr-serum-anion-gap-details")?.open === true;
  const potassiumIndexDetailsOpen = _e === "K_frac" && $("clcr-potassium-index-details")?.open === true;
  const phosphorusCreatinineDetailsOpen = _e === "PO4_Cr" && $("clcr-phosphorus-creatinine-details")?.open === true;
  const magnesiumCalciumDetailsOpen = _e === "Mg_Ca" && $("clcr-magnesium-calcium-details")?.open === true;
  const urateCreatinineDetailsOpen = _e === "KM_Cr" && $("clcr-urate-creatinine-details")?.open === true;
  const potassiumDzmDetailsOpen = _e === "K_mmol_d" && $("clcr-potassium-dzm-details")?.open === true;
  const mgDzmDetailsOpen = _e === "Mg_mgkg" && $("clcr-mg-dzm-details")?.open === true;
  const uaDetailsOpen = _e === "UA_mgkg" && $("clcr-ua-details")?.open === true;
  (clcrSetTrustedMarkup($("elecInfo"), packClcrSupplementaryMarkup(ve, _e), "electrolyte result html"),
    ($("elecCard").style.display = ve ? "block" : "none"));
  if (feclDetailsOpen && $("clcr-fecl-details")) $("clcr-fecl-details").open = true;
  if (fehco3DetailsOpen && $("clcr-fehco3-details")) $("clcr-fehco3-details").open = true;
  if (uagDetailsOpen && $("clcr-uag-details")) $("clcr-uag-details").open = true;
  if (caDzmDetailsOpen && $("clcr-ca-dzm-details")) $("clcr-ca-dzm-details").open = true;
  if (po4DzmDetailsOpen && $("clcr-po4-dzm-details")) $("clcr-po4-dzm-details").open = true;
  if (proteinDzmDetailsOpen && $("clcr-protein-dzm-details")) $("clcr-protein-dzm-details").open = true;
  if (oxDzmDetailsOpen && $("clcr-ox-dzm-details")) $("clcr-ox-dzm-details").open = true;
  if (citDzmDetailsOpen && $("clcr-cit-dzm-details")) $("clcr-cit-dzm-details").open = true;
  if (caCitDetailsOpen && $("clcr-ca-cit-details")) $("clcr-ca-cit-details").open = true;
  if (sodiumDzmDetailsOpen && $("clcr-sodium-dzm-details")) $("clcr-sodium-dzm-details").open = true;
  if (cacrDzmDetailsOpen && $("clcr-cacr-dzm-details")) $("clcr-cacr-dzm-details").open = true;
  if (proteinCreatinineDetailsOpen && $("clcr-protein-creatinine-details")) $("clcr-protein-creatinine-details").open = true;
  if (serumAnionGapDetailsOpen && $("clcr-serum-anion-gap-details")) $("clcr-serum-anion-gap-details").open = true;
  if (potassiumIndexDetailsOpen && $("clcr-potassium-index-details")) $("clcr-potassium-index-details").open = true;
  if (phosphorusCreatinineDetailsOpen && $("clcr-phosphorus-creatinine-details")) $("clcr-phosphorus-creatinine-details").open = true;
  if (magnesiumCalciumDetailsOpen && $("clcr-magnesium-calcium-details")) $("clcr-magnesium-calcium-details").open = true;
  if (urateCreatinineDetailsOpen && $("clcr-urate-creatinine-details")) $("clcr-urate-creatinine-details").open = true;
  if (potassiumDzmDetailsOpen && $("clcr-potassium-dzm-details")) $("clcr-potassium-dzm-details").open = true;
  if (mgDzmDetailsOpen && $("clcr-mg-dzm-details")) $("clcr-mg-dzm-details").open = true;
  if (uaDetailsOpen && $("clcr-ua-details")) $("clcr-ua-details").open = true;
  if (tmpGfrDetailsOpen && $("clcr-tmp-gfr-details")) $("clcr-tmp-gfr-details").open = true;
  let he = "";
  const stoneEngine = window.ClcrStoneSafety,
    stoneVersionActive = !["Cit_mgkg", "Ca_Cit"].includes(_e) && (
      (window.currentVersion || "basic") === "pro" ||
      (window.currentVersion || "basic") === "spot" ||
      (window.currentVersion || "basic") === "advanced"),
    stoneFieldProvided = (id) => {
      const element = $(id);
      return !!element && String(element.value || "").trim() !== "";
    },
    oxalateReportingEntity =
      $("oxalateReportingEntity")?.value === "oxalic_acid"
        ? "oxalicAcid"
        : $("oxalateReportingEntity")?.value === "oxalate_ion"
          ? "oxalateIon"
          : "",
    convertStoneDzm = (id, analyte, concentrationUnit, reportingEntity) => {
      if (!stoneVersionActive || !stoneFieldProvided(id)) return null;
      if (
        !stoneEngine ||
        typeof stoneEngine.convertDzmAnalyte !== "function"
      ) {
        return {
          ok: false,
          message: "Brak zwalidowanego modułu konwersji parametrów kamicy.",
        };
      }
      return stoneEngine.convertDzmAnalyte({
        analyte,
        concentration: readClcrOptionalNumber(id),
        concentrationUnit,
        collectedVolumeMl: R,
        durationMinutes: collectionDurationMinutes,
        collectionComplete: urineCollectionProtocolComplete,
        reportingEntity,
      });
    },
    stoneDzm = {
      calcium: convertStoneDzm("U_Ca", "calcium", "mmol/L"),
      magnesium: convertStoneDzm("U_Mg", "magnesium", "mg/L"),
      uricAcid: convertStoneDzm("U_UA", "uricAcid", "mg/dL"),
      phosphorus: convertStoneDzm(
        "U_PO4",
        "inorganicPhosphorus",
        "mg/dL",
      ),
      oxalate: convertStoneDzm(
        "U_Ox",
        "oxalate",
        "mg/dL",
        oxalateReportingEntity,
      ),
      citrate: convertStoneDzm("U_Cit", "citrate", "mg/dL"),
      cystine: convertStoneDzm("U_Cys", "cystine", "mg/dL"),
    },
    stoneKnownCystinuria = !!$("stoneKnownCystinuria")?.checked,
    stoneClinicalContext =
      stoneKnownCystinuria ||
      !!$("stoneMetabolicEvaluationContext")?.checked,
    stoneCurrentCollectionExactly24h =
      isFiniteNum(collectionDurationMinutes) &&
      Math.abs(collectionDurationMinutes - 1440) <= 0.5,
    stoneCollectionInterpretationReady =
      urineCollectionProtocolComplete &&
      stoneCurrentCollectionExactly24h &&
      !!$("stoneCollectionPlausibilityReviewed")?.checked &&
      !!$("stoneTwoCollectionsConfirmed")?.checked,
    stonePanelRequested =
      stoneClinicalContext ||
      [
        "U_Ca",
        "U_Mg",
        "U_UA",
        "U_PO4",
        "U_Ox",
        "U_Cit",
        "U_Cys",
        "pH24",
        "Ca_spot",
        "Ox_Cr_spot",
        "Cit_Cr_spot",
        "U_pH",
      ].some(stoneFieldProvided);
  function appendStoneValue(label, valueMarkup, cssClass = "", Sk, Sv, options = {}) {
    if (!valueMarkup) return;
    const Sa =
      Sk && isFiniteNum(Sv)
        ? ` data-clcr-series="${clcrEscapeHtml(Sk)}" data-clcr-value="${Sv}"`
        : "";
    if (Sk && isFiniteNum(Sv)) {
      const units = { CaCr_spot: "mg/mg", OxCr_spot: "mg/mg", CitCr_spot: "mg/mg", pH_spot: "", pH24: "" };
      const digits = ["pH_spot", "pH24"].includes(Sk) ? 2 : 3;
      const interpreted = options.interpretation;
      const presentation = interpreted?.ok && interpreted.status !== "contextOnly" ? {
        tone: ["attention", "high", "low", "belowGoal", "aboveGoal"].includes(interpreted.status) ? "warning" : interpreted.status === "urgentAttention" ? "danger" : "success",
        label: interpreted.code === "notBelowPediatricCacrLimit" ? "Zwiększony dla wieku" : interpreted.code === "belowPediatricCacrLimit" ? "Poniżej progu dla wieku" : interpreted.status === "goalMet" ? "Cel osiągnięty" : interpreted.status === "belowGoal" ? "Poniżej celu" : interpreted.status === "aboveGoal" ? "Powyżej celu" : "Wynik wymaga oceny w kontekście klinicznym",
        reasons: [interpreted.message],
      } : { label, tone: "neutral", reasons: interpreted?.message ? [interpreted.message] : [] };
      const stoneDisplayValue = formatStoneThresholdSafe(Sv, digits, interpreted);
      const massLimit = interpreted?.exactMassEquivalentMgMg;
      let boundary = "";
      if (Sk === "CaCr_spot" && isFiniteNum(massLimit)) {
        const rounded = Number(stoneDisplayValue);
        if (Sv < massLimit && rounded >= massLimit) boundary = `<${massLimit.toPrecision(6)}`;
        if (Sv >= massLimit && rounded < massLimit) boundary = `≥${massLimit.toPrecision(6)}`;
      }
      const card = renderResultCard({
        formulaId: Sk, code: Sk, series: Sk, value: Sv, boundary,
        displayValue: stoneDisplayValue, unit: units[Sk] || "", label,
        presentation, referenceContext: { stone: interpreted },
        detailHtml: `<p>${clcrEscapeHtml(label)}: ${valueMarkup}</p>`,
      });
      if (card !== null) { he += card; return; }
    }
    const formulaId = options.formulaId || Sk;
    he += `<div class="result-box${cssClass ? ` ${cssClass}` : ""}"${Sa}${formulaId ? ` data-clcr-formula="${clcrEscapeHtml(formulaId)}"` : ""}><strong>${clcrEscapeHtml(label)}:</strong> ${valueMarkup}</div>`;
  }
  function appendStoneDzmValue(label, conversion, options = {}) {
    if (!conversion) return;
    if (!conversion.ok) {
      appendStoneValue(
        `${label} \u2014 nie obliczono`,
        clcrEscapeHtml(conversion.message || "Nieprawidłowe dane DZM."),
        "warn-yellow",
        null, null, options,
      );
      return;
    }
    const mgDigits = options.mgDigits == null ? 1 : options.mgDigits,
      mmolDigits = options.mmolDigits == null ? 3 : options.mmolDigits,
      massLabel = options.massLabel || "mg/24 h",
      mmolDisplay = formatStoneThresholdSafe(
        conversion.totalMmol24,
        mmolDigits,
        options.interpretation,
      );
    appendStoneValue(
      label,
      `${mmolDisplay} mmol/24 h (${conversion.totalMg24.toFixed(mgDigits)} ${clcrEscapeHtml(massLabel)})`,
      "", null, null, options,
    );
  }
  function formatStoneThresholdSafe(
    value,
    digits,
    interpretation,
    boundaryOverride = null,
  ) {
    if (!isFiniteNum(value)) return "";
    const strictBoundaryByCode = {
        aboveHighCalciumLimit: [">", 8],
        aboveCalciumAttentionLimit: [">", 5],
        belowMagnesiumLimit: ["<", 3],
        aboveUricAcidLimit: [
          ">",
          interpretation && interpretation.upperLimit,
        ],
        abovePrimaryOxalateAttentionLimit: [">", 1],
        aboveEntericOxalateAttentionLimit: [">", 0.5],
        mildOxalateElevation: [">", 0.4],
        belowCitrateLimit: [
          "<",
          interpretation && interpretation.lowerLimit,
        ],
        aboveInorganicPhosphorusLimit: [">", 35],
        aboveCystineAbnormalLimit: [">", 0.125],
        knownCystinuriaScreeningLimitNotApplied: ["<", 3],
        urineVolumeGoalMet: [
          ">",
          interpretation && interpretation.goalL24,
        ],
        hyperacidicUrinePattern: ["<", 5.5],
        alkalineUrineCheckInfection: [">", 7],
        rtaScreenPatternPresent: [">", 6.2],
        rtaScreenIncomplete: [">", 6.2],
        cystinuriaPhGoalMet: [">", 7.5],
        uricAcidChemolysisPhBelowTarget: ["<", 7],
        uricAcidChemolysisPhAboveTarget: [">", 7.2],
        belowPediatricCacrLimit: [
          "<",
          interpretation && interpretation.upperMolMolExclusive,
        ],
      },
      boundary =
        boundaryOverride ||
        (interpretation && strictBoundaryByCode[interpretation.code]),
      roundedText = value.toFixed(digits),
      rounded = Number(roundedText);
    if (
      boundary &&
      isFiniteNum(boundary[1]) &&
      ((boundary[0] === ">" &&
        value > boundary[1] &&
        rounded <= boundary[1]) ||
        (boundary[0] === "<" &&
          value < boundary[1] &&
          rounded >= boundary[1]))
    ) {
      return `${boundary[0]}${Number(boundary[1]).toFixed(digits)}`;
    }
    return roundedText;
  }
  function stoneStatusClass(result) {
    if (!result || !result.ok) return "warn-yellow";
    return [
      "high",
      "low",
      "attention",
      "urgentAttention",
      "belowGoal",
      "aboveGoal",
    ].includes(result.status)
      ? "out-of-range"
      : result.status === "contextOnly"
        ? "warn-yellow"
        : "";
  }
  function appendStoneInterpretation(label, result, formulaId) {
    if (!result) return;
    appendStoneValue(
      result.ok ? label : `${label} \u2014 interpretacja wstrzymana`,
      clcrEscapeHtml(result.message || ""),
      stoneStatusClass(result),
      null, null, { formulaId },
    );
  }
  if (stoneVersionActive) {
    const adultStone =
        o &&
        t >= 18 &&
        stoneClinicalContext &&
        stoneCollectionInterpretationReady &&
        stoneEngine &&
        typeof stoneEngine.interpretAdultStonePanel === "function"
          ? stoneEngine.interpretAdultStonePanel({
              calciumMmol24: stoneDzm.calcium?.ok
                ? stoneDzm.calcium.totalMmol24
                : null,
              magnesiumMmol24: stoneDzm.magnesium?.ok
                ? stoneDzm.magnesium.totalMmol24
                : null,
              uricAcidMmol24: stoneDzm.uricAcid?.ok
                ? stoneDzm.uricAcid.totalMmol24
                : null,
              oxalateMmol24: stoneDzm.oxalate?.ok
                ? stoneDzm.oxalate.totalMmol24
                : null,
              oxalateReportingEntity,
              citrateMmol24: stoneDzm.citrate?.ok
                ? stoneDzm.citrate.totalMmol24
                : null,
              inorganicPhosphorusMmol24: stoneDzm.phosphorus?.ok
                ? stoneDzm.phosphorus.totalMmol24
                : null,
              cystineMmol24: stoneDzm.cystine?.ok
                ? stoneDzm.cystine.totalMmol24
                : null,
              thiolTherapy: !!$("stoneThiolTherapy")?.checked,
              knownCystinuria: stoneKnownCystinuria,
              urineVolumeL24:
                collectionDailyVolume === null
                  ? null
                  : collectionDailyVolume / 1000,
              volumeContext: stoneKnownCystinuria
                ? "cystinuria"
                : "general",
              urinePh:
                collectionDurationMinutes &&
                urineCollectionProtocolComplete
                  ? we
                  : null,
              phTreatmentContext: stoneKnownCystinuria
                ? "cystinuria"
                : null,
              fastingSecondMorningSpotPh:
                spotSampleKind === "secondMorning" &&
                $("stoneSpotFasting")?.checked
                  ? ye
                  : null,
              infectionExcluded:
                !!$("stoneUtiExcluded")?.checked &&
                !$("spotInfection")?.checked,
              persistentAbnormalPh: !!$("stonePhPersistent")?.checked,
              sex: a,
            })
          : null,
      pediatricCa24 =
        o &&
        t < 18 &&
        stoneClinicalContext &&
        stoneCollectionInterpretationReady &&
        stoneDzm.calcium?.ok &&
        stoneEngine &&
        typeof stoneEngine.interpretPediatricCalcium24h === "function"
          ? stoneEngine.interpretPediatricCalcium24h({
              totalMmol24: stoneDzm.calcium.totalMmol24,
              weightKg: s,
            })
          : null;

    const adultInterpretationByKey = adultStone
      ? {
          calcium: adultStone.calcium,
          magnesium: adultStone.magnesium,
          uricAcid: adultStone.uricAcid,
          phosphorus: adultStone.inorganicPhosphorus,
          oxalate: adultStone.oxalate,
          citrate: adultStone.citrate,
          cystine: adultStone.cystine,
        }
      : {};
    Object.entries(stoneDzm).forEach(([key, conversion]) => {
      if (key === "oxalate" && oxDzmEvaluation.valid) return;
      if (key === "citrate" && citDzmEvaluation.valid) return;
      const labels = {
        calcium: "Wapń w DZM",
        magnesium: "Magnez w DZM",
        uricAcid: "Kwas moczowy w DZM",
        phosphorus: "Fosfor nieorganiczny (P\u1D62) w DZM",
        oxalate: "Szczawiany w DZM",
        citrate: "Cytryniany w DZM",
        cystine: "Cystyna w DZM",
      };
      appendStoneDzmValue(labels[key], conversion, {
        formulaId: { calcium: "Ca_mgkg", magnesium: "Mg_mgkg", uricAcid: "UA_mgkg", phosphorus: "PO4_mgkg", oxalate: "Ox_mgkg", citrate: "Cit_mgkg", cystine: "stone-cystine" }[key],
        interpretation: adultInterpretationByKey[key],
        massLabel:
          key === "phosphorus"
            ? "mg P/24 h"
            : key === "oxalate"
              ? oxalateReportingEntity === "oxalicAcid"
                ? "mg kwasu szczawiowego/24 h"
                : oxalateReportingEntity === "oxalateIon"
                  ? "mg jonu szczawianowego/24 h"
                  : "mg/24 h"
              : key === "citrate"
                ? "mg kwasu cytrynowego/24 h"
                : "mg/24 h",
      });
    });

    if (stonePanelRequested && collectionDailyVolume !== null) {
      appendStoneValue(
        "Objętość moczu przeliczona na 24 h",
        `${formatStoneThresholdSafe(
          collectionDailyVolume / 1000,
          2,
          adultStone && adultStone.urineVolume,
        )} L/24 h`,
      );
    }
    if (window.ClcrCacrUi && (cacrEvaluation.valid || $("formulaPicker")?.value === "CaCr_spot")) {
      // The selected view and legacy broad view share the same source-native
      // Mayo interpretation. Never add a second EAU Ca/Cr interpretation.
      he += window.ClcrCacrUi.renderResult(cacrEvaluation);
    }
    if (window.ClcrOxcrUi && (oxcrEvaluation.valid || $("formulaPicker")?.value === "OxCr_spot")) {
      he += window.ClcrOxcrUi.renderResult(oxcrEvaluation);
    }
    if (window.ClcrCitcrUi && (citcrEvaluation.valid || $("formulaPicker")?.value === "CitCr_spot")) {
      he += window.ClcrCitcrUi.renderResult(citcrEvaluation);
    }
    if (window.ClcrPhUi && (phEvaluation.valid || _e === "pH_spot")) {
      he += window.ClcrPhUi.renderResult(phEvaluation);
    } else if (_e === "pH_spot") {
      he += '<div class="ph-result-error" data-clcr-formula="pH_spot"><strong>Nie można wyświetlić pH</strong><p>Odśwież aplikację, aby wczytać moduł wyniku pH.</p></div>';
    }
    Ie > 0 &&
      appendStoneValue(
        "Wapń całkowity w surowicy",
        `${Ie.toFixed(2)} ${clcrEscapeHtml(Re)} \u2014 wartość kontekstowa, bez korekcji o albuminę`,
      );
    isFiniteNum(Wt) &&
      appendStoneValue(
        "PTH w surowicy",
        `${Wt.toFixed(0)} pg/mL \u2014 wartość kontekstowa bez automatycznego zakresu laboratoryjnego`,
      );
    isFiniteNum(qt) &&
      appendStoneValue(
        "25-OH-D w surowicy",
        `${qt.toFixed(1)} ng/mL \u2014 wartość kontekstowa bez automatycznego zakresu laboratoryjnego`,
      );
    if (window.ClcrPhDzmUi && (phDzmEvaluation.valid || _e === "pH24")) {
      he += window.ClcrPhDzmUi.renderResult(phDzmEvaluation);
    } else if (_e === "pH24") {
      he += '<div class="ph-dzm-result-error" data-clcr-formula="pH24"><strong>Nie można wyświetlić pH DZM</strong><p>Odśwież aplikację, aby wczytać moduł wyniku pH DZM.</p></div>';
    }

    const timedStoneRequested =
      Object.values(stoneDzm).some(Boolean) ||
      stoneFieldProvided("pH24") ||
      (stoneClinicalContext && collectionDailyVolume !== null);
    if (_e !== "pH24" && timedStoneRequested && !stoneClinicalContext) {
      appendStoneValue(
        "Interpretacja progami EAU wstrzymana",
        "Potwierdź, że zbiórka służy swoistej ocenie metabolicznej lub profilaktyce nawrotów kamicy. Wartości liczbowe pozostają widoczne bez automatycznego celu i bez kategorii.",
        "warn-yellow",
      );
    } else if (
      _e !== "pH24" && timedStoneRequested &&
      stoneClinicalContext &&
      !stoneCollectionInterpretationReady
    ) {
      const missingCollectionChecks = [];
      urineCollectionProtocolComplete ||
        missingCollectionChecks.push("kompletny protokół zbiórki");
      stoneCurrentCollectionExactly24h ||
        missingCollectionChecks.push(
          "bieżąca zbiórka trwająca dokładnie 24 godziny",
        );
      $("stoneCollectionPlausibilityReviewed")?.checked ||
        missingCollectionChecks.push(
          "kliniczny przegląd wiarygodności/CER",
        );
      $("stoneTwoCollectionsConfirmed")?.checked ||
        missingCollectionChecks.push("dwie kolejne zbiórki 24-godzinne");
      appendStoneValue(
        "Interpretacja progami EAU wstrzymana",
        `Brakuje: ${missingCollectionChecks.join(", ")}. Pokazano wyłącznie wartości liczbowe.`,
        "warn-yellow",
      );
    }
    if (adultStone) {
      [
        ["Wapń", adultStone.calcium, "Ca_mgkg"],
        ["Magnez", adultStone.magnesium, "Mg_mgkg"],
        ["Kwas moczowy", adultStone.uricAcid, "UA_mgkg", "Ca_mgkg"],
        ["Szczawiany", adultStone.oxalate, "Ox_mgkg"],
        ["Cytryniany", adultStone.citrate, "Cit_mgkg"],
        ["Fosfor nieorganiczny (P\u1D62)", adultStone.inorganicPhosphorus, "PO4_mgkg"],
        ["Cystyna", adultStone.cystine, "stone-cystine"],
        ["Cel objętości moczu", adultStone.urineVolume, "stone-volume"],
      ].filter(([, , formulaId]) => (formulaId !== "Ox_mgkg" || !oxDzmEvaluation.valid) && (formulaId !== "Cit_mgkg" || !citDzmEvaluation.valid)).forEach(([label, interpretation, formulaId]) =>
        appendStoneInterpretation(label, interpretation, formulaId),
      );
    } else if (o && t < 18) {
      appendStoneInterpretation("Wapń w DZM \u2014 pediatria", pediatricCa24, "Ca_mgkg");
      if (
        stoneDzm.magnesium ||
        stoneDzm.uricAcid ||
        stoneDzm.phosphorus ||
        stoneDzm.oxalate ||
        stoneDzm.citrate ||
        stoneDzm.cystine
      ) {
        appendStoneValue(
          "Pozostałe parametry pediatryczne",
          "Pokazano wartości liczbowe bez automatycznych progów. Wiekowe tabele Mg/Cr, moczanów i wyników /1,73 m\u00B2 wymagają osobno wersjonowanego profilu referencyjnego.",
          "warn-yellow",
        );
      }
      if (stoneKnownCystinuria) {
        appendStoneValue(
          "Cystynuria pediatryczna",
          "Nie zastosowano automatycznie dorosłych celów 3,0 L/24 h ani pH >7,5. Pediatryczne cele płynowe i alkalizacji wymagają indywidualizacji względem powierzchni ciała, wieku, tolerancji i prowadzenia specjalistycznego.",
          "warn-yellow",
        );
      }
    }
    if (_e !== "pH24" && stoneVersionActive && !o) {
      appendStoneValue(
        "Interpretacja kamicy wstrzymana",
        "Podaj pełny wiek pacjenta, aby dobrać oddzielną ścieżkę pediatryczną albo dorosłą.",
        "warn-yellow",
      );
    }
    if (he && _e !== "pH24") {
      appendStoneValue(
        "Źródło progów",
        "EAU Guidelines on Urolithiasis 2026; progi są stosowane wyłącznie do zgodnej populacji, jednostki i rodzaju próbki.",
      );
    }
  }
  const phDzmDetailsOpen = _e === "pH24" && $("clcr-ph-dzm-details")?.open === true;
  const phDetailsOpen = _e === "pH_spot" && $("clcr-ph-details")?.open === true;
  let be = "";
  {
    const i = document.getElementById("stoneInfo"),
      l = document.getElementById("stoneCard");
    if (i && l)
      if (
        ((window.currentVersion || "basic") === "pro" ||
          (window.currentVersion || "basic") === "spot" ||
          (window.currentVersion || "basic") === "advanced") &&
        (he || be)
      ) {
        let u = "";
        (he && (u += he),
          be && (he && (u += "<hr>"), (u += be)),
          clcrSetTrustedMarkup(i, packClcrSupplementaryMarkup(u, _e), "stone result html"),
          (l.style.display = "block"));
      } else (clcrClearElement(i), (l.style.display = "none"));
  }
  if (phDzmDetailsOpen && $("clcr-ph-dzm-details")) $("clcr-ph-dzm-details").open = true;
  if (phDetailsOpen && $("clcr-ph-details")) $("clcr-ph-details").open = true;
  const it = document.getElementById("ktvFields"),
    Ve = document.getElementById("ktvToggle");
  if (it && Ve)
    if (mt === "pro" && Ve.checked && $("formulaPicker")?.value === "KTV" && !window.__CLCR_TEST_LEGACY_BROAD && window.ClcrKtvUi && typeof window.evaluateClcrKtv === "function") {
      ["ktvValidation", "ektvResult", "urrResult", "ktvInterpretation"].forEach(id => {
        const node = $(id);
        if (node) { node.hidden = true; node.removeAttribute("data-clcr-series"); }
      });
      const ktvModel = window.evaluateClcrKtv();
      const target = $("ktvResult");
      if (target && ktvModel) {
        const detailsOpen = $("clcr-ktv-details")?.open === true;
        ["data-clcr-series", "data-clcr-value", "data-clcr-display-value", "data-clcr-tone", "data-clcr-out-of-range"].forEach(name => target.removeAttribute(name));
        target.classList.remove("result-box", "out-of-range", "warn-yellow");
        target.classList.add("clcr-result-metric");
        clcrSetTrustedMarkup(target, window.ClcrKtvUi.renderResult(ktvModel), "selected IHD index");
        // Remove the legacy inline hide: the collector also checks inline visibility.
        target.style.removeProperty("display");
        target.hidden = false;
        if (detailsOpen && $("clcr-ktv-details")) $("clcr-ktv-details").open = true;
      }
      window.ClcrKtvUi.refresh(document, ktvModel);
    } else if (
      ((it.style.display =
        Ve.checked && mt === "pro" ? "block" : "none"),
      Ve.checked && mt === "pro")
    ) {
      const readKtvNumber = (L) => {
          const r = $(L),
            w = r ? String(r.value || "").trim() : "";
          if (w === "") return null;
          const Z = Number(w);
          return Number.isFinite(Z) ? Z : null;
        },
        result =
          window.ClcrDialysisSafety &&
          typeof window.ClcrDialysisSafety.computeDialysisAdequacy ==
            "function"
            ? window.ClcrDialysisSafety.computeDialysisAdequacy({
                ageYears: ageContext && ageContext.valid ? ageContext.years : null,
                ageMonths: ageContext && ageContext.valid ? ageContext.months : null,
                modality: $("ktvModality")?.value || "",
                sessionsPerWeek: readKtvNumber("ktvSessionsPerWeek"),
                pidiDays: $("ktvPidiDays")?.value || "",
                preUrea: readKtvNumber("UreaPre"),
                postUrea: readKtvNumber("UreaPost"),
                ureaAnalyte: $("ktvUreaAnalyte")?.value || "",
                ureaUnit: $("ktvUreaUnit")?.value || "",
                durationMinutes: readKtvNumber("ktvDurationMinutes"),
                netUfLiters: readKtvNumber("ktvUF"),
                postWeightKg: readKtvNumber("ktvW"),
                accessType: $("ktvAccessType")?.value || "unknown",
                kruValue: $("ktvKru")?.classList.contains("error")
                  ? null
                  : readKtvNumber("ktvKru"),
                kruUnit: "mL/min/1.73m\u00B2",
                kruMeasuredAt: $("ktvKruMeasuredAt")?.value || "",
                evaluationDate: $("clcrVisitDate")?.value ||
                  (typeof window.ClcrDialysisSafety.localIsoDate === "function"
                    ? window.ClcrDialysisSafety.localIsoDate(new Date()) : null),
                treatmentsDeliveredReliably: !!$(
                  "ktvTreatmentsDelivered",
                )?.checked,
                sampling: {
                  sameSession: !!$("ktvSameSession")?.checked,
                  preBeforeDialysis: !!$("ktvPreBeforeDialysis")?.checked,
                  preNoSalineHeparinDilution: !!$(
                    "ktvPreNoDilution",
                  )?.checked,
                  postMethod: $("ktvPostMethod")?.value || "",
                },
              })
            : {
                ok: !1,
                messages: {
                  errors: [
                    {
                      message:
                        "Brak zwalidowanego modułu obliczeń dializacyjnych.",
                    },
                  ],
                  warnings: [],
                  info: [],
                },
              },
        validation = $("ktvValidation"),
        ktvResult = $("ktvResult"),
        ektvResult = $("ektvResult"),
        urrResult = $("urrResult"),
        ktvInterpretation = $("ktvInterpretation");
      CLCR_KTV_RESULT_IDS.map((id) => $(id)).forEach((L) => {
        if (!L) return;
        L.hidden = false;
        try {
          clcrClearElement(L);
        } catch {
          L.textContent = "";
        }
        L.style.display = "none";
        L.classList.remove("out-of-range", "warn-yellow");
      });
      if (!result.ok) {
        const errors =
          result.messages && Array.isArray(result.messages.errors)
            ? result.messages.errors
            : [];
        const errorMarkup = errors.length
          ? errors
              .map((entry) => clcrEscapeHtml(entry.message || "Nieprawidłowe dane."))
              .join("<br>")
          : "Nieprawidłowe lub niekompletne dane Kt/V.";
        validation &&
          (clcrSetTrustedMarkup(
            validation,
            `<strong>Nie obliczono spKt/Vurea:</strong> ${errorMarkup}`,
            "ktv validation",
          ),
          validation.classList.add("warn-yellow"),
          (validation.style.display = "block"));
      } else {
        if (ktvResult) {
          clcrSetTrustedMarkup(
            ktvResult,
            `<strong>spKt/Vurea \u2014 Daugirdas II:</strong> ${clcrEscapeHtml(result.display.spKtV)}<br><span>GFAC ${result.values.gfac.toFixed(4)}; ${result.metadata.sessionsPerWeek}\u00D7/tydz.; PIDI ${result.metadata.pidiDays} d. Wynik pojedynczej sesji.</span>`,
            "ktv result",
          );
          ktvResult.setAttribute("data-clcr-series", "KTV_spktv");
          ktvResult.setAttribute(
            "data-clcr-value",
            String(result.values.spKtV),
          );
          ktvResult.style.display = "block";
        }
        if (ektvResult && result.values.eKtV !== null) {
          const method = result.metadata.eKtVMethod;
          clcrSetTrustedMarkup(
            ektvResult,
            `<strong>Szacowane eKt/Vurea:</strong> ${clcrEscapeHtml(result.display.eKtV)}<br><span>Dostęp ${clcrEscapeHtml(method.access)}; T w minutach; C=${method.constantMinutes} min.</span>`,
            "ektv result",
          );
          ektvResult.setAttribute("data-clcr-series", "KTV_ektv");
          ektvResult.setAttribute(
            "data-clcr-value",
            String(result.values.eKtV),
          );
          ektvResult.style.display = "block";
        }
        if (urrResult) {
          const urrContext = result.classification.urr
            ? `<br><span>${clcrEscapeHtml(result.classification.urr.label)}; URR jest wskaźnikiem pomocniczym i nie zastępuje spKt/V.</span>`
            : "<br><span>Wskaźnik pomocniczy; bez automatycznego progu w tym profilu.</span>";
          clcrSetTrustedMarkup(
            urrResult,
            `<strong>URR:</strong> ${clcrEscapeHtml(result.display.urrPct)}%${urrContext}`,
            "urr result",
          );
          urrResult.setAttribute("data-clcr-series", "KTV_urr");
          urrResult.setAttribute(
            "data-clcr-value",
            String(result.values.urrPct),
          );
          urrResult.style.display = "block";
        }
        if (ktvInterpretation) {
          const classification = result.classification.spKtV;
          const messageEntries = [
            ...(result.messages.warnings || []),
            ...(result.messages.info || []),
          ];
          let interpretationMarkup = classification
            ? `<strong>Ocena sesji:</strong> ${clcrEscapeHtml(classification.label)}.`
            : "<strong>Ocena sesji:</strong> pokazano wynik techniczny bez progów adekwatności dla dorosłej IHD 3\u00D7/tydz.";
          if (messageEntries.length) {
            interpretationMarkup +=
              "<br>" +
              messageEntries
                .map((entry) => clcrEscapeHtml(entry.message || ""))
                .filter(Boolean)
                .join("<br>");
          }
          clcrSetTrustedMarkup(
            ktvInterpretation,
            interpretationMarkup,
            "ktv interpretation",
          );
          if (
            classification &&
            classification.code === "BELOW_MINIMUM"
          ) {
            ktvInterpretation.classList.add("out-of-range");
          } else if (
            !classification ||
            classification.code === "MINIMUM_MET_BELOW_TARGET"
          ) {
            ktvInterpretation.classList.add("warn-yellow");
          }
          ktvInterpretation.style.display = "block";
        }
        if (window.ClcrResultPresentation && window.ClcrResultReferenceData) {
          const warnings = [...(result.messages.warnings || []), ...(result.messages.info || [])];
          const detailHtml = warnings.map((entry) => `<p>${clcrEscapeHtml(entry.message || "")}</p>`).join("");
          function writeDialysisCard(element, series, value, displayValue, label, classification) {
            if (!element || !isFiniteNum(value)) return;
            const tone = classification?.code === "BELOW_MINIMUM" ? "danger" : classification?.code === "MINIMUM_MET_BELOW_TARGET" ? "warning" : classification?.code === "TARGET_MET" ? "success" : "neutral";
            const unit = series === "KTV_urr" ? "%" : "bez jednostki";
            const metricMethodHtml = series === "KTV_spktv"
              ? `<p>GFAC ${result.values.gfac.toFixed(4)}; ${result.metadata.sessionsPerWeek}×/tydz.; PIDI ${result.metadata.pidiDays} d. Wynik pojedynczej sesji.</p>`
              : series === "KTV_ektv" && result.metadata.eKtVMethod
                ? `<p>Dostęp ${clcrEscapeHtml(result.metadata.eKtVMethod.access)}; T w minutach; C=${result.metadata.eKtVMethod.constantMinutes} min.</p>`
                : "<p>URR jest wskaźnikiem pomocniczym i nie zastępuje spKt/V.</p>";
            const numericDisplay = Number(displayValue);
            const profile = window.ClcrResultReferenceData.PROFILE;
            const thresholds = series === "KTV_spktv" ? profile.dialysis.spKtV : series === "KTV_urr" ? profile.dialysis.urr : null;
            let boundary = "";
            if (classification && thresholds) {
              if (value < thresholds.minimum && numericDisplay >= thresholds.minimum) boundary = `<${thresholds.minimum}`;
              else if (value < thresholds.target && numericDisplay >= thresholds.target) boundary = `<${thresholds.target}`;
            }
            const card = renderResultCard({
              formulaId: "KTV", code: series, value, displayValue, unit, label, boundary,
              presentation: { label: classification?.label || label, tone },
              referenceContext: {
                dialysisEligible: result.classification.interpretationAllowed === true,
                durationMinutes: result.metadata.durationHours * 60,
              },
              detailHtml: metricMethodHtml + detailHtml,
            });
            if (card === null) return;
            clcrSetTrustedMarkup(element, card, "dialysis result presentation");
            element.classList.remove("result-box", "out-of-range", "warn-yellow");
            element.classList.add("clcr-result-metric");
            element.classList.toggle("out-of-range", tone === "danger");
            element.classList.toggle("warn-yellow", tone === "warning");
            element.setAttribute("data-clcr-tone", tone);
            element.setAttribute("data-clcr-out-of-range", tone === "neutral" ? "null" : String(tone !== "success"));
            element.setAttribute("data-clcr-formula", "KTV");
            element.setAttribute("data-clcr-series", series);
            element.setAttribute("data-clcr-value", String(value));
            element.setAttribute("data-clcr-display-value", String(displayValue));
            element.setAttribute("data-clcr-display-unit", unit);
            element.setAttribute("data-clcr-display-label", label);
            element.setAttribute("data-clcr-status", classification?.label || label);
          }
          writeDialysisCard(ktvResult, "KTV_spktv", result.values.spKtV, result.display.spKtV, "spKt/V — dawka pojedynczej sesji", result.classification.spKtV);
          writeDialysisCard(ektvResult, "KTV_ektv", result.values.eKtV, result.display.eKtV, "Szacowane eKt/V", null);
          writeDialysisCard(urrResult, "KTV_urr", result.values.urrPct, result.display.urrPct, "URR — redukcja mocznika", result.classification.urr);
          if (ktvInterpretation) ktvInterpretation.hidden = true;
        }
      }
    } else
      CLCR_KTV_RESULT_IDS.forEach((i) => {
        mt !== "pro" && (Ve.checked = !1);
        const l = document.getElementById(i);
        if (!l) return;
        l.style.display = "none";
        try {
          clcrClearElement(l);
        } catch {
          l.textContent = "";
        }
      });
  {
    const i = document.getElementById("clearContainer");
    i && (i.style.display = "block");
  }
  consolidateClcrEngineOutputs(_e);
  window.ClcrResultPresentation?.bindCategoryControls(document);
  window.ClcrLayout?.refresh?.();
  typeof syncClcrReportVisibility == "function" && syncClcrReportVisibility();
}
try {
  window.clcrUpdate = update;
} catch {}
function showClcrDependencyNotice(e, n) {
  const t = n || "Brakuje bibliotek potrzebnych do wygenerowania PDF.";
  try {
    if (
      window.VildaDeps &&
      typeof window.VildaDeps.notifyMissingDependencies == "function"
    ) {
      window.VildaDeps.notifyMissingDependencies(e || "clcr-pdf-export", {
        message: t,
      });
      return;
    }
    if (
      window.VildaDeps &&
      typeof window.VildaDeps.showDependencyNotice == "function"
    ) {
      window.VildaDeps.showDependencyNotice(t, {
        moduleName: "clcr-pdf-export",
      });
      return;
    }
  } catch {}
  try {
    if (typeof patientReportShowToast == "function") {
      patientReportShowToast(t);
      return;
    }
  } catch {}
  // P-DYMKI: dymek przez jeden modul (vilda_dymek.js); pozycje wzgledem docka daje klasa .vilda-dymek.
  try {
    const D = typeof window < "u" ? window.VildaDymek : null;
    if (D && typeof D.pokaz === "function") {
      D.pokaz(t, { ton: "blad", poz: "prawo", czas: 9e3 });
      return;
    }
  } catch {}
}
function getClcrFormattedAge() {
  const formulaId = document.getElementById("formulaPicker")?.value || "";
  const e = readClcrFormulaAge(formulaId);
  return e && e.valid
    ? window.ClcrClinicalSafety.formatAge(e) + (formulaId === "cg_norm" ? " (ukończone lata użyte we wzorze)" : "")
    : "wiek nieokreślony";
}
function getClcrCreatinineContextText() {
  const formulaId = document.getElementById("formulaPicker")?.value || "";
  const resolution = resolveClcrCalculationAssumptions(formulaId);
  const parts = [resolution.assumptionsText];
  const state = document.getElementById("creatinineState")?.value;
  if (state === "rapidlyChanging") parts.push("Podano: szybko zmieniający się marker filtracji.");
  if (document.getElementById("suspectedAKI")?.checked) parts.push("Podano: podejrzenie AKI.");
  parts.push(...resolution.blockers.map((entry) => entry.message));
  return parts.filter(Boolean).join(" ") || "Założenia eGFR nie dotyczą wybranego obliczenia.";
}
// Scientific mantissa and superscript are visual layout only. Text exports
// use the same canonical notation as the result's accessible value, so joining
// DOM text cannot turn ×10³⁰⁸ into the unrelated number ×10308.
function clcrReportNodeText(node) {
  if (!node) return "";
  const selector = '.clcr-result-value[data-scientific="true"][aria-label]';
  let source = node;
  if (typeof node.cloneNode === "function" && (node.matches?.(selector) || node.querySelector?.(selector))) {
    source = node.cloneNode(true);
    const values = [...(source.querySelectorAll?.(selector) || [])];
    if (source.matches?.(selector)) values.unshift(source);
    values.forEach(value => { value.textContent = value.getAttribute("aria-label"); });
  }
  return String(source.textContent || "").trim().replace(/\u00A0/g, " ");
}
function isClcrElementActuallyVisible(e) {
  if (!e || !(e.textContent || "").trim()) return !1;
  let n = e;
  while (n && n.nodeType === 1) {
    if (
      n.hidden ||
      n.style.display === "none" ||
      n.style.visibility === "hidden"
    )
      return !1;
    if (typeof window.getComputedStyle == "function") {
      const t = window.getComputedStyle(n);
      if (t.display === "none" || t.visibility === "hidden") return !1;
    }
    n = n.parentElement;
  }
  return !0;
}
($("downloadPDF").addEventListener("click", async () => {
  if (
    (typeof update == "function" && update(),
    typeof window < "u" && typeof window.vildaEnsurePdfLibraries == "function")
  )
    try {
      await window.vildaEnsurePdfLibraries();
    } catch {}
  if (
    typeof window < "u" &&
    window.VildaDeps &&
    typeof window.VildaDeps.checkModuleDeps == "function"
  ) {
    const v = window.VildaDeps.checkModuleDeps("clcr-pdf-export", {
      silent: !0,
    });
    if (v && v.ok === !1) {
      showClcrDependencyNotice(
        v,
        "Brakuje bibliotek potrzebnych do wygenerowania PDF.",
      );
      return;
    }
  }
  const e =
      typeof window < "u" && typeof window.vildaRequireFunction == "function"
        ? window.vildaRequireFunction("jspdf.jsPDF", {
            moduleName: "clcr-pdf-export",
          })
        : window.jspdf && typeof window.jspdf.jsPDF == "function"
          ? window.jspdf.jsPDF
          : null,
    n =
      typeof window < "u" && typeof window.vildaRequireFunction == "function"
        ? window.vildaRequireFunction("html2canvas", {
            moduleName: "clcr-pdf-export",
          })
        : typeof html2canvas == "function"
          ? html2canvas
          : null;
  if (!e || !n) {
    showClcrDependencyNotice(
      "clcr-pdf-export",
      "Brakuje bibliotek potrzebnych do wygenerowania PDF.",
    );
    return;
  }
  const t = document.getElementById("pdfReport");
  clcrClearElement(t);
  const o = document.createElement("h2");
  ((o.textContent = "Raport klirensu / eGFR"), t.appendChild(o));
  const a = document.createElement("div");
  a.className = "section";
  const s = document.createElement("h3");
  ((s.textContent = "Dane pacjenta"), a.appendChild(s));
  const p = document.getElementById("sex"),
    h = p?.options[p.selectedIndex]?.text || "",
    A = (v, P, K) => {
      const I = document.createElement("p"),
        H = document.createElement("strong");
      ((H.textContent = v + ":"),
        I.appendChild(H),
        I.appendChild(
          document.createTextNode(" " + (P || "\u2013") + (K || "")),
        ),
        a.appendChild(I));
    };
  (A("Imi\u0119 i nazwisko", ($("fullName").value || "").trim(), ""),
    A("Wiek", getClcrFormattedAge(), ""),
    A("P\u0142e\u0107", h || "", ""),
    A("Masa", $("weight").value || "", " kg"),
    A("Wzrost", $("height").value || "", " cm"),
    A("Kontekst markerów filtracji", getClcrCreatinineContextText(), ""),
    t.appendChild(a));
  const d = (v, P) => {
    const K = document.getElementById(v);
    if (!K || !K.children || K.children.length === 0) return;
    const I = document.createElement("div");
    I.className = "section";
    const H = document.createElement("h3");
    ((H.textContent = P),
      I.appendChild(H),
      Array.from(K.children).forEach((j) => {
        const b = document.createElement("p");
        ((b.className = "result-item"),
          j.classList.contains("out-of-range") &&
            b.classList.add("out-of-range"),
          j.classList.contains("warn-yellow") &&
            b.classList.add("warn-yellow"),
          Array.from(j.childNodes || []).forEach((B) =>
            b.appendChild(B.cloneNode(!0)),
          ),
          I.appendChild(b));
      }),
      t.appendChild(I));
  };
  (d("clcrInfo", "Klirens / eGFR"),
    d("elecInfo", "Inne wska\u017Aniki"),
    d("stoneInfo", "Parametry związane z kamicą \u2014 interpretacja zależna od populacji i próbki"));
  {
    const ktvExportElements = CLCR_KTV_RESULT_IDS
      .filter((id) => id !== "ktvValidation")
      .map((id) => document.getElementById(id));
    if (ktvExportElements.some(isClcrElementActuallyVisible)) {
      const I = document.createElement("div");
      I.className = "section";
      const H = document.createElement("h3");
      ((H.textContent = "Wyniki KT/V"),
        I.appendChild(H),
        ktvExportElements.forEach((j) => {
          if (isClcrElementActuallyVisible(j)) {
            const b = document.createElement("p");
            ((b.className = "result-item"),
              j.classList.contains("out-of-range") &&
                b.classList.add("out-of-range"),
              j.classList.contains("warn-yellow") &&
                b.classList.add("warn-yellow"),
              Array.from(j.childNodes || []).forEach((B) =>
                b.appendChild(B.cloneNode(!0)),
              ),
              I.appendChild(b));
          }
        }),
        t.appendChild(I));
    }
  }
  t.style.display = "block";
  const x = 10,
    N = { w: 210, h: 297 },
    _ = { w: N.w - x * 2, h: N.h - x * 2 };
  let c;
  try {
    c = await n(t, { scale: 2, useCORS: !0, backgroundColor: null });
  } finally {
    t.style.display = "none";
  }
  const f = c.width / _.w,
    F = c.height / f,
    g = F > _.h ? _.h / F : 1,
    E = _.w * g,
    O = F * g,
    D = new e({ orientation: "p", unit: "mm", format: "a4", compress: !0 }),
    te = x + (_.w - E) / 2,
    C = x + (_.h - O) / 2,
    k = c.toDataURL("image/png");
  D.addImage(k, "PNG", te, C, E, O);
  const Q = $("fullName").value.trim().replace(/\s+/g, "_"),
    U = (Q ? Q + "_" : "") + "Klirens_VildaClinic.pdf";
  D.save(U);
}),
  $("downloadDOCX").addEventListener("click", async () => {
    typeof update == "function" && update();
    const e = document.getElementById("sex"),
      n = e?.options[e.selectedIndex]?.text || "",
      t = [
        [
          "Imi\u0119 i nazwisko:",
          ($("fullName").value || "").trim() || "\u2013",
        ],
        ["Wiek:", getClcrFormattedAge()],
        ["P\u0142e\u0107:", n || "\u2013"],
        ["Masa:", $("weight").value ? $("weight").value + " kg" : "\u2013"],
        ["Wzrost:", $("height").value ? $("height").value + " cm" : "\u2013"],
        ["Kontekst markerów filtracji:", getClcrCreatinineContextText()],
      ];
    function o(C) {
      const k = [],
        Q = document.getElementById(C);
      return (
        !Q ||
          !Q.children ||
          Array.from(Q.children).forEach((U) => {
            const v = clcrReportNodeText(U),
              P = U.classList.contains("out-of-range"),
              K = U.classList.contains("warn-yellow");
            k.push({ text: v, isOut: P, isWarn: K });
          }),
        k
      );
    }
    const a = o("clcrInfo"),
      s = o("elecInfo"),
      p = o("stoneInfo"),
      h = [];
    CLCR_KTV_RESULT_IDS
      .filter((id) => id !== "ktvValidation")
      .map((id) => document.getElementById(id))
      .forEach((C) => {
      if (isClcrElementActuallyVisible(C)) {
        const k = clcrReportNodeText(C);
        k &&
          h.push({
            text: k,
            isOut: C.classList.contains("out-of-range"),
            isWarn: C.classList.contains("warn-yellow"),
          });
      }
    });
    if (typeof docx < "u" && docx.Packer)
      try {
        let K = function (J, G) {
          !G ||
            G.length === 0 ||
            (P.push(
              new k({
                children: [new U({ text: J, bold: !0, size: 28 })],
                spacing: { before: 200, after: 100 },
              }),
            ),
            G.forEach(({ text: ee, isOut: R, isWarn: F }) => {
              P.push(
                new k({
                  children: [
                    new U({
                      text: ee,
                      color: R ? "C62828" : F ? "9A6700" : "000000",
                    }),
                  ],
                  spacing: { after: 50 },
                }),
              );
            }));
        };
        var te = K;
        const {
            Document: C,
            Paragraph: k,
            Packer: Q,
            TextRun: U,
            AlignmentType: v,
          } = docx,
          P = [];
        (P.push(
          new k({
            children: [
              new U({ text: "Raport klirensu / eGFR", bold: !0, size: 32 }),
            ],
            alignment: v.CENTER,
            spacing: { after: 300 },
          }),
        ),
          P.push(
            new k({
              children: [new U({ text: "Dane pacjenta", bold: !0, size: 28 })],
              spacing: { before: 200, after: 100 },
            }),
          ),
          t.forEach(([J, G]) => {
            P.push(
              new k({
                children: [
                  new U({ text: J + " ", bold: !0 }),
                  new U({ text: G }),
                ],
                spacing: { after: 50 },
              }),
            );
          }),
          K("Klirens / eGFR", a),
          K("Inne wska\u017Aniki", s),
          K("Parametry związane z kamicą \u2014 interpretacja zależna od populacji i próbki", p),
          K("Wyniki KT/V", h));
        const I = new C({
          creator: "Vilda Clinic",
          description:
            "Raport wygenerowany przez kalkulator klirensu kreatyniny / eGFR",
          title: "Raport klirensu / eGFR",
        });
        I.addSection({ children: P });
        const H = await Q.toBlob(I),
          j = $("fullName").value.trim().replace(/\s+/g, "_"),
          b = (j ? j + "_" : "") + "Klirens_VildaClinic.docx",
          B = URL.createObjectURL(H),
          M = document.createElement("a");
        ((M.href = B),
          (M.download = b),
          document.body.appendChild(M),
          M.click(),
          document.body.removeChild(M),
          setTimeout(() => URL.revokeObjectURL(B), 1e3));
        return;
      } catch (C) {
        console.error("DOCX generation failed, falling back to HTML", C);
      }
    const N = (C) =>
        typeof clcrEscapeHtml == "function"
          ? clcrEscapeHtml(C)
          : String(C ?? "")
              .replace(/&/g, "&amp;")
              .replace(/</g, "&lt;")
              .replace(/>/g, "&gt;")
              .replace(/"/g, "&quot;")
              .replace(/'/g, "&#39;"),
      _ = [];
    (_.push('<h1 style="text-align:center;">Raport klirensu / eGFR</h1>'),
      _.push("<h2>Dane pacjenta</h2>"),
      t.forEach(([C, k]) => {
        _.push(`<p><strong>${N(C)}</strong> ${N(k)}</p>`);
      }));
    function c(C, k) {
      !k ||
        k.length === 0 ||
        (_.push(`<h2>${N(C)}</h2>`),
        k.forEach(({ text: Q, isOut: U, isWarn: F }) => {
          const v = U
            ? ' style="color:#c62828;"'
            : F
              ? ' style="color:#9a6700;"'
              : "";
          _.push(`<p${v}>${N(Q)}</p>`);
        }));
    }
    (c("Klirens / eGFR", a),
      c("Inne wska\u017Aniki", s),
      c("Parametry związane z kamicą \u2014 interpretacja zależna od populacji i próbki", p),
      c("Wyniki KT/V", h));
    const f = `<html><head><meta charset="utf-8"><title>Raport</title></head><body>${_.join("")}</body></html>`,
      F = new Blob(["\uFEFF" + f], { type: "application/msword" }),
      g = $("fullName").value.trim().replace(/\s+/g, "_"),
      E = (g ? g + "_" : "") + "Klirens_VildaClinic.doc",
      O = URL.createObjectURL(F),
      D = document.createElement("a");
    ((D.href = O),
      (D.download = E),
      document.body.appendChild(D),
      D.click(),
      document.body.removeChild(D),
      setTimeout(() => URL.revokeObjectURL(O), 1e3));
  }),
  $("askAI").addEventListener("click", async () => {
    typeof update == "function" && update();
    const e = document.getElementById("sex"),
      n = e?.options[e.selectedIndex]?.text || "",
      t = [];
    (t.push(
      `Imi\u0119 i nazwisko: ${($("fullName").value || "").trim() || "\u2013"}`,
    ),
      t.push(`Wiek: ${getClcrFormattedAge()}`),
      t.push(`P\u0142e\u0107: ${n || "\u2013"}`),
      t.push(`Masa: ${$("weight").value || "\u2013"} kg`),
      t.push(`Wzrost: ${$("height").value || "\u2013"} cm`),
      t.push(`Kontekst markerów filtracji: ${getClcrCreatinineContextText()}`));
    function o(g) {
      const E = [],
        O = document.getElementById(g);
      return (
        !O ||
          !O.children ||
          Array.from(O.children).forEach((D) => {
            E.push(clcrReportNodeText(D));
          }),
        E
      );
    }
    const a = o("clcrInfo"),
      s = o("elecInfo"),
      p = o("stoneInfo"),
      h = [];
    CLCR_KTV_RESULT_IDS
      .filter((id) => id !== "ktvValidation")
      .map((id) => document.getElementById(id))
      .forEach((g) => {
      if (isClcrElementActuallyVisible(g)) {
        const E = clcrReportNodeText(g);
        E && h.push(E);
      }
    });
    let x = `Raport klirensu / eGFR

`;
    ((x +=
      `Dane pacjenta:
` +
      t.join(`
`) +
      `

`),
      a.length > 0 &&
        (x +=
          `Klirens / eGFR:
` +
          a.join(`
`) +
          `

`),
      s.length > 0 &&
        (x +=
          `Inne wska\u017Aniki:
` +
          s.join(`
`) +
          `

`),
      p.length > 0 &&
        (x +=
          `Parametry związane z kamicą \u2014 interpretacja zależna od populacji i próbki:
` +
          p.join(`
`) +
          `

`),
      h.length > 0 &&
        (x +=
          `Wyniki KT/V:
` +
          h.join(`
`) +
          `

`));
    const stoneSafetyInstruction =
        "Interpretacje parametrów kamicy pochodzą z profilu EAU Urolithiasis 2026 i obowiązują wyłącznie dla jawnie wskazanej populacji, płci, jednostki oraz kompletnej próbki. Nie rozszerzaj progów dorosłych na dzieci ani progów Ca/Cr na DZM; komunikaty przesiewowe nie stanowią rozpoznania ani samodzielnej decyzji terapeutycznej.",
      tubularSafetyInstruction =
        "Nie klasyfikuj TmP/GFR jako prawidłowego ani nie rozpoznawaj nerkowej utraty fosforanów bez źródłowo dopasowanego profilu referencyjnego, hipofosfatemii, funkcji nerek, metody laboratoryjnej i potwierdzonego protokołu próbki. Frakcje wydalnicze i UAG traktuj jako wyniki kontekstowe, bez uniwersalnych norm.",
      _ = [
        "Jeste\u015B asystentem medycznym, kt\xF3ry interpretuje raporty laboratoryjne i obliczenia eGFR.",
        stoneSafetyInstruction,
        tubularSafetyInstruction,
        "Zinterpretuj nast\u0119puj\u0105cy raport pacjenta. Podaj kr\xF3tkie podsumowanie i ewentualne zalecenia:",
        x,
      ].join(`

`);
    try {
      (await navigator.clipboard.writeText(_),
        alert(
          `Przygotowano zapytanie do AI. Zosta\u0142o ono skopiowane do schowka. Wklej je w ChatGPT, aby uzyska\u0107 interpretacj\u0119 wynik\xF3w:

` + _,
        ));
    } catch {
      alert(
        `Przygotowano zapytanie do AI. Z powodu ustawie\u0144 przegl\u0105darki nie mo\u017Cna by\u0142o automatycznie skopiowa\u0107 tekstu. Skopiuj poni\u017Cszy tekst r\u0119cznie i wklej go w ChatGPT, aby uzyska\u0107 interpretacj\u0119 wynik\xF3w:

` + _,
      );
    }
  }));
function syncClcrReportVisibility() {
  const e = $("results") && $("results").style.display !== "none",
    n = $("elecCard") && $("elecCard").style.display !== "none",
    t = $("stoneCard") && $("stoneCard").style.display !== "none",
    o = CLCR_KTV_RESULT_IDS
      .filter((id) => id !== "ktvValidation")
      .some((id) =>
        isClcrElementActuallyVisible(document.getElementById(id)),
      ),
    a = !(e || n || t || o),
    s = $("downloadPDF"),
    p = $("downloadDOCX");
  (s && (s.style.display = a ? "none" : "block"),
    p && (p.style.display = a ? "none" : "block"));
  const h = document.getElementById("aiFieldset");
  h && (h.hidden = a);
}
const observer = new MutationObserver(syncClcrReportVisibility);
(["results", "elecCard", "stoneCard"].forEach((e) => {
  const n = $(e);
  n && observer.observe(n, { attributes: !0, attributeFilter: ["style"] });
}),
  CLCR_KTV_RESULT_IDS.forEach((e) => {
    const n = document.getElementById(e);
    n && observer.observe(n, { attributes: !0, attributeFilter: ["style"] });
  }),
  syncClcrReportVisibility());
// P-KLIRENS-WYCZYSC (decyzja właściciela 2026-11-12): przycisk na stronie czyści
// tylko dane Klirensu. Pacjent zostaje: pola tożsamości z zestawu „Dane pacjenta”
// (#patientSet). Fakty pomiaru (metoda oznaczenia, potwierdzenia, odpowiedzi
// o próbce) czyszczą się jak dotąd, z regułami zachowania poszczególnych wzorów.
// Rejestr: docs/ZRODLA_ARTEFAKTOW.md.
const CLCR_PATIENT_IDENTITY_IDS = [
  "fullName",
  "age",
  "ageMonths",
  "ageDays",
  "neonatalTermStatus",
  "sex",
  "weight",
  "height",
];
const CLCR_RESET_PATIENT_IDS = [
  "fullName",
  "age",
  "ageMonths",
  "ageDays",
  "neonatalTermStatus",
  "sex",
  "weight",
  "height",
  "ScrAssay",
  "creatinineState",
  "suspectedAKI",
  "CrCysStandardizationConfirmed",
];
// P-KLIRENS-WYCZYSC: pełne „Wyczyść” (menu boczne, echo z innej ramki powłoki)
// kończy pracę z pacjentem. Pola formularza czyści resetApp(false), a te dane
// poprzedniego pacjenta żyją w pamięci strony i trafiały do zapisu następnego
// pacjenta (pomiar w intake.history, imię w growthBasic). Te same zerowania co
// clearAllData() na Starcie i w DocPro, bez wołania clearAllData (P-DIETA-WYCZYSC).
// Najpierw (przed resetem pól) tylko dane globalne; czyszczenie modułów
// (modules=true) dopiero po resetApp, bo ich odświeżenie przelicza wzrastanie
// z bieżących pól — wcześniej byłyby to jeszcze pola poprzedniego pacjenta.
function clcrResetPatientMemory(modules = !1) {
  const w = window;
  try {
    w.advancedGrowthData = { measurements: [] };
    if (w.VildaGrowthMode?.free()) w.basicGrowthData = { measurements: [] };
    w.intakeHistory = [];
    w.intakeEstimatedKcalPerDay = null;
  } catch {}
  try {
    w.ghTherapyPoints = [];
    w.obesityTherapyPoints = [];
    w.bisphosTherapyPoints = [];
    w.chartCreatorData = {};
  } catch {}
  try {
    w.vildaKowdData = null;
    w.vildaPubertyData = null;
    w.vildaBirthData = null;
    w.VildaPubertyAssessmentState?.clear?.();
  } catch {}
  if (modules) {
    try {
      w.VildaBoneAge?.clear?.();
    } catch {}
    try {
      w.vildaGhIgfPersistApi?.resetState?.({ hideCards: !0 });
      w.vildaSgaBirthPersistApi?.resetState?.({ hideCard: !0 });
    } catch {}
  }
  try {
    w.lastLoadedData = null;
    w.prevMeasurementInfo = null;
    w.hasUserModifiedAfterLoad = !1;
  } catch {}
  try {
    typeof w.__vildaPersistInvalidatePendingRoot == "function" &&
      w.__vildaPersistInvalidatePendingRoot();
  } catch {}
}
function resetApp(e = !0, options = {}) {
  // keepPatient dotyczy tylko czyszczenia (e=false): zachowuje tożsamość pacjenta,
  // wybrany wzór, wersję i kartę poprzedniego wyniku.
  const keepPatient = !e && !!options && options.keepPatient === !0;
  if (!e)
    try {
      typeof window.clcrClearVersionValueVault == "function"
        ? window.clcrClearVersionValueVault()
        : (window.__vildaClcrPreserveVersionValues = !1);
    } catch {}
  const n = document.getElementById("samePatientMode"),
    t = n ? n.checked : !1,
    o = {};
  (keepPatient ? CLCR_PATIENT_IDENTITY_IDS : CLCR_RESET_PATIENT_IDS).forEach((c) => {
    const f = document.getElementById(c);
    f && (o[c] = f.type === "checkbox" ? f.checked : f.value);
  });
  const a = document.getElementById("clcrForm"),
    s = document.getElementById("formulaPicker"),
    p = (e || keepPatient) && s ? s.value : "";
  if ((a && a.reset(), !e)) {
    if (!keepPatient) {
      const c = document.getElementById("prevClcrCard");
      c && c.parentNode && c.parentNode.removeChild(c);
      const f = document.getElementById("clcrForm");
      f && f.classList.remove("has-prev-clcr");
      const F = document.getElementById("prevClcrPlaceholder");
      (F && (F.style.display = "flex"),
        typeof window.setupPrevClcrCardHeight == "function" &&
          window.setupPrevClcrCardHeight());
    }
    const g = document.getElementById("formulaNote");
    (g && ((g.textContent = ""), (g.style.display = "none")),
      s && !keepPatient && (s.value = ""));
    if (!keepPatient) {
      const E = document.querySelector(".version-option.selected");
      if (E) E.click();
      else {
        const te = document.querySelector(".param-row");
        (te && (te.style.display = "none"), (window.currentVersion = ""));
      }
      const O = document.getElementById("ktvCard");
      O && (O.style.display = "none");
    }
    const D = document.getElementById("clearContainer");
    D && (D.style.display = "block");
  }
  (e || keepPatient) && s && (s.value = p);
  const h = document.getElementById("U_ACR");
  const pcrOutput = document.getElementById("U_PCR");
  (h && (h.value = ""),
    pcrOutput && (pcrOutput.value = ""),
    document.querySelectorAll(".validation-message").forEach((c) => {
      c.textContent = "";
    }),
    document
      .querySelectorAll("#clcrForm input, #clcrForm select")
      .forEach((c) => {
        c.classList.remove("error", "is-filled", "must-fill");
      }),
    document
      .querySelectorAll(".must-fill-group")
      .forEach((c) => c.classList.remove("must-fill-group")),
    ["results", "elecCard", "stoneCard"].forEach((c) => {
      const f = document.getElementById(c);
      f && (f.style.display = "none");
    }),
    ["clcrInfo", "elecInfo", "stoneInfo"].forEach((c) => {
      const f = document.getElementById(c);
      f && clcrClearElement(f);
    }),
    CLCR_KTV_RESULT_IDS.forEach((c) => {
      const f = document.getElementById(c);
      if (f) {
        f.style.display = "none";
        try {
          clcrClearElement(f);
        } catch {
          f.textContent = "";
        }
      }
    }));
  const A = document.getElementById("patientName");
  A && (A.textContent = "");
  const d = document.getElementById("ktvToggle"),
    x = document.getElementById("ktvFields");
  (d && (d.checked = !1),
    x && (x.style.display = "none"),
    (e || keepPatient) &&
      Object.keys(o).forEach((c) => {
        const f = document.getElementById(c),
          F = o[c];
        // Przy keepPatient wraca dokładna wartość pacjenta, także pusta: domyślna
        // opcja formularza nie może zastąpić braku danych.
        if (f && (keepPatient ? F != null : F !== "" && F != null))
          try {
            ((f.type === "checkbox" ? (f.checked = !!F) : (f.value = F)),
              ["input", "change"].forEach((g) => {
                try {
                  const E = new Event(g, { bubbles: !0 });
                  f.dispatchEvent(E);
                } catch {}
              }));
          } catch {}
      }));
  const N = document.getElementById("formulaLive");
  N && ((N.style.display = "none"), clcrClearElement(N));
  const _ = document.getElementById("formulaSearch");
  (_ && (_.value = ""),
    e && n && (n.checked = t),
    typeof window.update == "function" && window.update());
  try {
    a && a.scrollIntoView({ behavior: "smooth" });
  } catch {}
}
const clearBtn = document.getElementById("clearBtn");
clearBtn &&
  clearBtn.addEventListener("click", (event) => {
    event.clcrClearedFormula = $("formulaPicker")?.value || "";
    if (event.clcrClearedFormula === "KTV") event.clcrPreservedKtvVariant = $("ktvVariant")?.value || "spktv";
    if (event.clcrClearedFormula === "K_frac") {
      event.clcrPreservedPotassiumIndexContext = window.ClcrPotassiumIndexSession?.readContext?.() || {};
    }
    if (event.clcrClearedFormula === "AGs") {
      const vault = window.__vildaClcrVersionValueVault;
      event.clcrPreservedSerumAnionGapContext = Object.fromEntries((window.ClcrSerumAnionGapSession?.CONTEXT_IDS || []).flatMap(id => {
        const control = $(id);
        if (control) return [[id, control.type === "checkbox" ? control.checked : control.value]];
        return vault && Object.hasOwn(vault, id) ? [[id, vault[id]]] : [];
      }));
    }
    if (event.clcrClearedFormula === "B_Cr") {
      const vault = window.__vildaClcrVersionValueVault;
      event.clcrPreservedProteinCreatinineContext = Object.fromEntries((window.ClcrProteinCreatinineSession?.CONTEXT_IDS || []).flatMap(id => {
        const control = $(id);
        if (control) return [[id, control.type === "checkbox" ? control.checked : control.value]];
        return vault && Object.hasOwn(vault, id) ? [[id, vault[id]]] : [];
      }));
    }
    if (event.clcrClearedFormula === "PO4_Cr") {
      const vault = window.__vildaClcrVersionValueVault;
      event.clcrPreservedPhosphorusCreatinineContext = Object.fromEntries((window.ClcrPhosphorusCreatinineSession?.CONTEXT_IDS || []).flatMap(id => {
        const control = $(id);
        if (control) return [[id, control.type === "checkbox" ? control.checked : control.value]];
        return vault && Object.hasOwn(vault, id) ? [[id, vault[id]]] : [];
      }));
    }
    if (event.clcrClearedFormula === "Mg_Ca") {
      const vault = window.__vildaClcrVersionValueVault;
      event.clcrPreservedMagnesiumCalciumContext = Object.fromEntries((window.ClcrMagnesiumCalciumSession?.CONTEXT_IDS || []).flatMap(id => {
        const control = $(id);
        if (control) return [[id, control.type === "checkbox" ? control.checked : control.value]];
        return vault && Object.hasOwn(vault, id) ? [[id, vault[id]]] : [];
      }));
    }
    if (event.clcrClearedFormula === "Ca_Cr") {
      const vault = window.__vildaClcrVersionValueVault;
      event.clcrPreservedCacrDzmContext = Object.fromEntries((window.ClcrCacrDzmSession?.CONTEXT_IDS || []).flatMap(id => {
        const control = $(id);
        if (control) return [[id, control.type === "checkbox" ? control.checked : control.value]];
        return vault && Object.hasOwn(vault, id) ? [[id, vault[id]]] : [];
      }));
    }
    if (event.clcrClearedFormula === "KM_Cr") {
      const vault = window.__vildaClcrVersionValueVault;
      event.clcrPreservedUrateCreatinineContext = Object.fromEntries((window.ClcrUrateCreatinineSession?.CONTEXT_IDS || []).flatMap(id => {
        const control = $(id);
        if (control) return [[id, control.type === "checkbox" ? control.checked : control.value]];
        return vault && Object.hasOwn(vault, id) ? [[id, vault[id]]] : [];
      }));
    }
    if (event.clcrClearedFormula === "K_mmol_d") {
      const vault = window.__vildaClcrVersionValueVault;
      event.clcrPreservedPotassiumDzmContext = Object.fromEntries((window.ClcrPotassiumDzmSession?.CONTEXT_IDS || []).flatMap(id => {
        const control = $(id);
        if (control) return [[id, control.type === "checkbox" ? control.checked : control.value]];
        return vault && Object.hasOwn(vault, id) ? [[id, vault[id]]] : [];
      }));
    }
    if (event.clcrClearedFormula === "Na_mmol_d") {
      const vault = window.__vildaClcrVersionValueVault;
      event.clcrPreservedSodiumDzmContext = Object.fromEntries((window.ClcrSodiumDzmSession?.CONTEXT_IDS || []).flatMap(id => {
        const control = $(id);
        if (control) return [[id, control.type === "checkbox" ? control.checked : control.value]];
        return vault && Object.hasOwn(vault, id) ? [[id, vault[id]]] : [];
      }));
    }
    if (event.clcrClearedFormula === "Prot_mgkg") {
      const vault = window.__vildaClcrVersionValueVault;
      event.clcrPreservedProteinDzmContext = Object.fromEntries((window.ClcrProteinDzmSession?.CONTEXT_IDS || []).flatMap(id => {
        const control = $(id);
        if (control) return [[id, control.type === "checkbox" ? control.checked : control.value]];
        return vault && Object.hasOwn(vault, id) ? [[id, vault[id]]] : [];
      }));
    }
    if (event.clcrClearedFormula === "Ox_mgkg") {
      const vault = window.__vildaClcrVersionValueVault;
      event.clcrPreservedOxDzmContext = Object.fromEntries((window.ClcrOxDzmSession?.CONTEXT_IDS || []).flatMap(id => {
        const control = $(id);
        if (control) return [[id, control.type === "checkbox" ? control.checked : control.value]];
        return vault && Object.hasOwn(vault, id) ? [[id, vault[id]]] : [];
      }));
    }
    if (event.clcrClearedFormula === "Ca_Cit") {
      const vault = window.__vildaClcrVersionValueVault;
      event.clcrPreservedCaCitContext = Object.fromEntries((window.ClcrCaCitSession?.CONTEXT_IDS || []).flatMap(id => {
        const control = $(id);
        if (control) return [[id, control.type === "checkbox" ? control.checked : control.value]];
        return vault && Object.hasOwn(vault, id) ? [[id, vault[id]]] : [];
      }));
    }
    if (event.clcrClearedFormula === "Cit_mgkg") {
      const vault = window.__vildaClcrVersionValueVault;
      event.clcrPreservedCitDzmContext = Object.fromEntries((window.ClcrCitDzmSession?.CONTEXT_IDS || []).flatMap(id => {
        const control = $(id);
        if (control) return [[id, control.type === "checkbox" ? control.checked : control.value]];
        return vault && Object.hasOwn(vault, id) ? [[id, vault[id]]] : [];
      }));
    }
    if (event.clcrClearedFormula === "PO4_mgkg") {
      const vault = window.__vildaClcrVersionValueVault;
      event.clcrPreservedPo4DzmContext = Object.fromEntries((window.ClcrPo4DzmSession?.CONTEXT_IDS || []).flatMap(id => {
        const control = $(id);
        if (control) return [[id, control.type === "checkbox" ? control.checked : control.value]];
        return vault && Object.hasOwn(vault, id) ? [[id, vault[id]]] : [];
      }));
    }
    if (event.clcrClearedFormula === "Mg_mgkg") {
      const vault = window.__vildaClcrVersionValueVault;
      event.clcrPreservedMgDzmContext = Object.fromEntries((window.ClcrMgDzmSession?.CONTEXT_IDS || []).flatMap(id => {
        const control = $(id);
        if (control) return [[id, control.type === "checkbox" ? control.checked : control.value]];
        return vault && Object.hasOwn(vault, id) ? [[id, vault[id]]] : [];
      }));
    }
    if (event.clcrClearedFormula === "Ca_mgkg") {
      const vault = window.__vildaClcrVersionValueVault;
      event.clcrPreservedCaDzmContext = Object.fromEntries((window.ClcrCaDzmSession?.CONTEXT_IDS || []).flatMap(id => {
        const control = $(id);
        if (control) return [[id, control.type === "checkbox" ? control.checked : control.value]];
        return vault && Object.hasOwn(vault, id) ? [[id, vault[id]]] : [];
      }));
    }
    if (event.clcrClearedFormula === "UA_mgkg") {
      const vault = window.__vildaClcrVersionValueVault;
      event.clcrPreservedUaContext = Object.fromEntries((window.ClcrUaSession?.CONTEXT_IDS || []).flatMap(id => {
        const control = $(id);
        if (control) return [[id, control.type === "checkbox" ? control.checked : control.value]];
        return vault && Object.hasOwn(vault, id) ? [[id, vault[id]]] : [];
      }));
    }
    if (event.clcrClearedFormula === "pH24") {
      const vault = window.__vildaClcrVersionValueVault;
      event.clcrPreservedPhDzmContext = Object.fromEntries((window.ClcrPhDzmSession?.CONTEXT_IDS || []).flatMap(id => {
        const control = $(id);
        if (control) return [[id, control.type === "checkbox" ? control.checked : control.value]];
        return vault && Object.hasOwn(vault, id) ? [[id, vault[id]]] : [];
      }));
    }
    if (event.clcrClearedFormula === "pH_spot") {
      const vault = window.__vildaClcrVersionValueVault;
      event.clcrPreservedPhContext = Object.fromEntries((window.ClcrPhSession?.CONTEXT_IDS || []).flatMap(id => {
        const control = $(id);
        if (control) return [[id, control.type === "checkbox" ? control.checked : control.value]];
        return vault && Object.hasOwn(vault, id) ? [[id, vault[id]]] : [];
      }));
    }
    if (["FECl_spot", "FEHCO3_spot", "AGu_spot", "TMP_GFR"].includes(event.clcrClearedFormula)) {
      // Preserve the patient's known context before the generic reset. The
      // session listener retains FE sampling facts; for UAG, clearing starts a
      // fresh urine specimen while preserving known patient conditions.
      const vault = window.__vildaClcrVersionValueVault;
      const contextIds = ["age", "ageMonths", "ageDays", "sex", "U_PO4_spot_unit", "S_PO4_spot_unit", "tmpBurosumab", "Ucr_spot_unit", "Scr_spot_unit", "FENa_sample_status",
        "spotSameSpecimen", "ui_spotSameSpecimen_answer", "spotPairedChemistry", "ui_spotPairedChemistry_answer",
        "spotDiureticUse", "ui_spotDiureticUse_answer", "spotKnownCKD", "ui_spotKnownCKD_answer",
        "suspectedAKI", "ui_suspectedAKI_answer", "creatinineState", "spotSampleKind",
        "tmpPairedSameTime", "ui_tmpPairedSameTime_answer", "tmpOvernightFasting", "ui_tmpOvernightFasting_answer",
        "spotBicarbonateLoad", "ui_spotBicarbonateLoad_answer", "spotNagmaContext", "ui_spotNagmaContext_answer"];
      const preserved = Object.fromEntries(contextIds.flatMap(id => {
        const control = $(id);
        if (control) return [[id, control.type === "checkbox" ? control.checked : control.value]];
        return vault && Object.hasOwn(vault, id) ? [[id, vault[id]]] : [];
      }));
      if (event.clcrClearedFormula === "TMP_GFR") event.clcrPreservedTmpGfrContext = preserved;
      else if (event.clcrClearedFormula === "AGu_spot") event.clcrPreservedUagContext = preserved;
      else if (event.clcrClearedFormula === "FEHCO3_spot") event.clcrPreservedFehco3Context = preserved;
      else event.clcrPreservedFeclContext = preserved;
    }
    // P-KLIRENS-WYCZYSC: zwykłe kliknięcie przycisku (także klawiaturą) czyści
    // tylko dane Klirensu. Pełne czyszczenie pacjenta niesie jawny znacznik
    // clcrClearPatient z menu bocznego i echa powłoki (vilda_chrome.js); tylko
    // wtedy działają też moduły sesji, tożsamości i echa do innych ramek.
    const clearPatient = event.clcrClearPatient === !0;
    if (clearPatient) clcrResetPatientMemory();
    resetApp(!1, { keepPatient: !clearPatient });
    if (clearPatient) clcrResetPatientMemory(!0);
    // Wskaźnik zapisu celowo pomija programowe zdarzenia pól; przy zachowanym
    // pacjencie dostaje jawny sygnał, że stan formularza zmienił się poza edycją.
    if (!clearPatient)
      setTimeout(() => {
        try {
          window.VildaSaveStatusIndicator?.notifyExternalChange?.();
        } catch {}
      }, 0);
  });
