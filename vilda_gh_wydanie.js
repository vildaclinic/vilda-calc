/* vilda_gh_wydanie.js — model kalkulatora dawki i wydania leku GH/IGF-1 (VildaGhWydanie), bez DOM.
 *
 * P-GH-DO-KARTY, etap 3 (decyzje właściciela 2026-12-06 i 2026-12-07, makieta „Dawka i wydanie leku”). Blok w Karcie
 * pacjenta liczy dokładnie tak jak kalkulator DocPro (gh_igf_therapy.js): ten plik przenosi 1:1 jego stan pól i reguły
 * — applyDefaults, applyGivenDoseDefaults, onPerKgInputGivenDose, onGivenDoseInput, onPerDoseKgInput,
 * keepGivenDoseAfterDrugChange, recalc (z needForDays i lineFor), daty kontroli i zdania zaleceń — z tymi samymi
 * działaniami na liczbach w tej samej kolejności (wynik co do bitu). Zamiast pól formularza stan trzyma ich tekst
 * (stan.pola) i flagi „lekarz pisze w tym polu” (stan.edycja); zamiast new Date() funkcje dostają chwilę „teraz”.
 * Test różnicowy: tests/unit/gh-wydanie-siatka.test.mjs odtwarza wszystkie przypadki zamrożonej siatki kalkulatora
 * (tests/fixtures/gh-kalkulator-wzorzec.json, 570 przypadków głównych i 81 dat) i porównuje każdą liczbę i każdy tekst.
 *
 * Moduł niczego nie zapisuje i nie czyta stanu aplikacji; korzysta z danych i modułów ładowanych na index.html:
 * VildaGhProgramyDane, VildaGhDawkaDane, VildaGhDawka, VildaGhOpakowania, VildaGhOpakowaniaDane, VildaGhDaty,
 * VildaGhZalecenia. Bez nich gotowy() zwraca false, a blok w Karcie się nie pokazuje (zamiast liczyć na zgadywanych
 * wartościach — jak DocPro, który wtedy nie montuje karty).
 * Rejestr: docs/clinical/ALGORITHMS.md, P-GH-DO-KARTY etap 3.
 */
(function (w) {
  'use strict';
  if (!w || w.VildaGhWydanie) return;

  var NBSP = ' ';
  var MS_DOBA = 24 * 60 * 60 * 1000;

  // ---- Dane (te same odczyty co gh_igf_therapy.js) ----
  function programy() {
    var dane = w.VildaGhProgramyDane, tabela = {}, kolejnosc = [], domyslny = {};
    (dane && Array.isArray(dane.programy) ? dane.programy : []).forEach(function (p) {
      var def = { label: p.etykieta };
      if (p.zakresGhMgKgTydzien) def.ghWeekRange = p.zakresGhMgKgTydzien;
      if (p.dawkaDomyslnaGhMgKgDobe != null) def.defaultDaily = p.dawkaDomyslnaGhMgKgDobe;
      if (p.zakresIgfMgKgDobe) def.igfDailyRange = p.zakresIgfMgKgDobe;
      if (p.jmNaMg != null) def.iuPerMg = p.jmNaMg;
      def.drugs = p.preparaty;
      tabela[p.kod] = def; kolejnosc.push(p.kod); domyslny[p.kod] = p.preparatDomyslny;
    });
    return { PROGRAMS: tabela, ORDER: kolejnosc, DEFAULT_DRUG: domyslny };
  }
  function P() { return programy().PROGRAMS; }
  function iuPerMgProgramu(prog) { var p = P()[prog]; return p && p.iuPerMg != null ? p.iuPerMg : null; }
  var TYP_SUBSTANCJI = { somatotropina: 'somatotropina', somatrogon: 'somatrogon', mekasermina: 'mecasermin' };
  function drugUnit(drugName) {
    var dane = w.VildaGhOpakowaniaDane;
    var p = dane && dane.PREPARATY && Object.prototype.hasOwnProperty.call(dane.PREPARATY, drugName) ? dane.PREPARATY[drugName] : null;
    if (!p) return null;
    var info = { mgPerUnit: p.mgNaSztuke, type: TYP_SUBSTANCJI[p.substancja] };
    if (p.schemat === 'tygodniowy') info.weekly = true;
    var j = dane.JEDNOSTKI && Object.prototype.hasOwnProperty.call(dane.JEDNOSTKI, p.jednostka) ? dane.JEDNOSTKI[p.jednostka] : null;
    if (j) info.unitsWord = j.wiele;
    return info;
  }
  function daneDawkiPreparatu(lek) {
    var dane = w.VildaGhDawkaDane;
    return dane && dane.PREPARATY && Object.prototype.hasOwnProperty.call(dane.PREPARATY, lek) ? dane.PREPARATY[lek] : null;
  }
  function ngenlaDawkaZalecana(drug) {
    var p = daneDawkiPreparatu(drug);
    return p && p.dawkaZalecanaMgKgTydzien > 0 ? p.dawkaZalecanaMgKgTydzien : null;
  }
  function igfDawkaPoczatkowaDobowa() {
    var p = daneDawkiPreparatu('Increlex 40 mg');
    return p && p.startMgKgNaPodanie > 0 && p.podaniaNaDobe > 0 ? p.startMgKgNaPodanie * p.podaniaNaDobe : null;
  }
  function zalecenia() { var z = w.VildaGhZalecenia; return z && typeof z.somatotropina === 'function' ? z : null; }
  function daty() { var d = w.VildaGhDaty; return d && typeof d.datyNgenla === 'function' ? d : null; }
  function mod() { return w.VildaGhDawka || null; }
  function opak() { return w.VildaGhOpakowania || null; }
  function gotowy() {
    return programy().ORDER.length > 0 && !!mod() && !!opak() && !!w.VildaGhOpakowaniaDane
      && ngenlaDawkaZalecana('Ngenla 24 mg') != null && ngenlaDawkaZalecana('Ngenla 60 mg') != null
      && igfDawkaPoczatkowaDobowa() != null && zalecenia() != null && daty() != null;
  }

  // ---- Liczby i teksty (gh_igf_therapy.js 1:1) ----
  function fmt(n, d) {
    if (d === undefined) d = 3;
    if (!isFinite(n)) return '–';
    var x = (d == null ? String(n) : Number(n).toFixed(d));
    var trimmed = (d != null) ? x.replace(/\.?0+$/, '') : x;
    return trimmed.replace('.', ',');
  }
  function num(v) { var x = parseFloat(v); return (isNaN(x) ? null : x); }
  function isDailySomatotropinDrug(drugName) {
    var info = drugUnit(drugName);
    return !!(info && info.type === 'somatotropina' && !info.weekly);
  }
  function mgPerDayDecimals(drugName) {
    switch (drugName) {
      case 'Genotropin 12 mg': return 2;
      case 'Omnitrope 10 mg': return 1;
      case 'Omnitrope 5 mg':
      case 'Genotropin 5,3 mg': return 2;
      default: return 3;
    }
  }
  function pluralizePL(n, form1, form2, form5) {
    var intN = Math.abs(Math.round(n)), lastDigit = intN % 10, lastTwo = intN % 100;
    if (intN === 1) return form1;
    if (lastDigit >= 2 && lastDigit <= 4 && (lastTwo < 12 || lastTwo > 14)) return form2;
    return form5;
  }
  function formatCartridgesPL(n) { return n + ' ' + pluralizePL(n, 'wkład', 'wkłady', 'wkładów'); }
  function formatMonthsPL(n) { return n + ' ' + pluralizePL(n, 'miesiąc', 'miesiące', 'miesięcy'); }
  function formatPensPL(n) { return n + ' ' + pluralizePL(n, 'wstrzykiwacz', 'wstrzykiwacze', 'wstrzykiwaczy'); }
  function formatInjectionsPL(n) { return n + ' ' + pluralizePL(n, 'wstrzyknięcie', 'wstrzyknięcia', 'wstrzyknięć'); }
  function igfVialsPL(n) {
    var n10 = n % 10, n100 = n % 100, t = 'fiolek';
    if (n === 1) t = 'fiolka';
    else if (n10 >= 2 && n10 <= 4 && !(n100 >= 12 && n100 <= 14)) t = 'fiolki';
    return n + ' ' + t;
  }
  function onDayPl(d) { return ['w niedzielę', 'w poniedziałek', 'we wtorek', 'w środę', 'w czwartek', 'w piątek', 'w sobotę'][d.getDay()]; }
  function formatDatePl(d) {
    return String(d.getDate()).padStart(2, '0') + '.' + String(d.getMonth() + 1).padStart(2, '0') + '.' + d.getFullYear() + ' r.';
  }
  function startOfDay(date) { return daty().poczatekDnia(date); }
  // Pole daty „RRRR-MM-DD” → początek dnia lokalnego (parseLocalDateInput 1:1, bez dawnej drogi przez new Date(tekst)).
  function parseLocalDateInput(value) {
    var raw = String(value == null ? '' : value).trim(), match = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!match) return null;
    var year = Number(match[1]), month = Number(match[2]), day = Number(match[3]);
    var parsed = new Date(year, month - 1, day);
    if (parsed.getFullYear() !== year || parsed.getMonth() !== month - 1 || parsed.getDate() !== day) return null;
    return startOfDay(parsed);
  }
  function dataISO(d) {
    return d instanceof Date && !isNaN(d.getTime())
      ? d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') : '';
  }
  // Notatki modułu zaleceń są kontrolowanym HTML (VildaGhZalecenia); blok w Karcie pokazuje ich tekst (textContent).
  // Znaczniki usuwane do skutku (żaden nie powstaje ze sklejenia resztek), potem pozostałe „<” i „>”.
  function tekstZHtml(html) {
    var t = String(html || ''), poprzedni;
    do { poprzedni = t; t = t.replace(/<[^<>]*>/g, ''); } while (t !== poprzedni);
    return t.replace(/[<>]/g, '').replace(/&nbsp;/g, NBSP);
  }

  // ---- Stan pól (odpowiednik pól karty DocPro i jej zmiennych modułu) ----
  function hasGivenDoseRules(drug) { var m = mod(); return !!(m && m.preparat(drug)); }
  function isPerDoseDrug(drug) { var m = mod(), r = m && m.preparat(drug); return !!(r && r.schemat === 'naPodanie'); }
  function weekRangeDaily(prog) { var p = P()[prog]; return p && p.ghWeekRange ? [p.ghWeekRange[0] / 7, p.ghWeekRange[1] / 7] : null; }
  function penNoteKey(drug, amount) { return drug + '|' + Number(amount).toFixed(4); }

  function preparatyProgramu(program) { var p = P()[program]; return p ? p.drugs.slice() : []; }
  // populateDrugs: preparat domyślny programu (IGF-1 — Increlex), inaczej pierwszy z listy.
  function preparatDomyslny(program) {
    var t = programy(), lista = t.PROGRAMS[program] ? t.PROGRAMS[program].drugs : [];
    var d = program === 'IGF-1' ? 'Increlex 40 mg' : t.DEFAULT_DRUG[program];
    return d && lista.indexOf(d) >= 0 ? d : (lista[0] || '');
  }

  function nowy(opcje) {
    var o = opcje || {}, program = String(o.program || '');
    if (!P()[program]) return null;
    var lista = preparatyProgramu(program);
    var s = {
      program: program, lek: o.lek && lista.indexOf(o.lek) >= 0 ? o.lek : preparatDomyslny(program),
      masa: typeof o.masa === 'number' && isFinite(o.masa) ? o.masa : null,
      pola: { kg: '', podawana: '', kgNaPodanie: '' }, placeholderKg: '', kotwica: '',
      edycja: { kg: false, podawana: false, kgNaPodanie: false },
      widoczne: { podawana: false, kg: true, kgNaPodanie: false },
      etykietaKg: '', etykietaPodawanej: '', notatka: '',
      givenDoseRounding: null, penNoteKeptKey: '', doctorPerKgDose: null, igfGivenEntry: null, igfGivenEntryFromKg: false,
      igfLoweredDose: null, proposalProg: '', proposalDrug: '', obliczenie: null
    };
    applyDefaults(s);
    return s;
  }

  function applyDefaults(s) {
    var prog = s.program, drug = s.lek, defaultDaily, defaultWeekly = null, noteHtml;
    if (prog === 'IGF-1') {
      defaultDaily = igfDawkaPoczatkowaDobowa();
      s.etykietaKg = 'Dawka (mg/kg/dobę)';
      s.placeholderKg = String(defaultDaily); s.pola.kg = String(defaultDaily);
      var inc = daneDawkiPreparatu('Increlex 40 mg');
      noteHtml = zalecenia().notatkaIncrelex(fmt(inc.startMgKgNaPodanie, 2), fmt(inc.maksMgKgNaPodanie, 2));
    } else if (/^Ngenla/.test(drug)) {
      defaultWeekly = ngenlaDawkaZalecana(drug);
      defaultDaily = defaultWeekly / 7;
      s.etykietaKg = 'Dawka na kg (mg/kg/tydzień)';
      s.placeholderKg = String(defaultWeekly); s.pola.kg = String(defaultWeekly);
      noteHtml = zalecenia().notatkaNgenla(fmt(defaultWeekly, 2));
    } else {
      defaultDaily = P()[prog].defaultDaily;
      s.etykietaKg = 'Dawka na kg (mg/kg/dobę)';
      s.placeholderKg = String(defaultDaily); s.pola.kg = String(defaultDaily);
      var progShort = P()[prog].label.split(' (')[0];
      noteHtml = 'GH (somatotropina) – zalecana dawka dla programu <strong>' + progShort + '</strong>: <em>' + fmt(defaultDaily, 3) + '&nbsp;mg/kg/d</em>.';
    }
    var rangeHtml = '', p = P()[prog];
    if (prog === 'IGF-1') {
      if (p && Array.isArray(p.igfDailyRange)) rangeHtml = ' (' + fmt(p.igfDailyRange[0] / 2, 3) + '–' + fmt(p.igfDailyRange[1] / 2, 3) + NBSP + 'mg/kg na podanie)';
    } else if (!/^Ngenla/.test(drug)) {
      if (p && Array.isArray(p.ghWeekRange)) rangeHtml = ' (' + fmt(p.ghWeekRange[0] / 7, 3) + '–' + fmt(p.ghWeekRange[1] / 7, 3) + NBSP + 'mg/kg/d)';
    }
    s.notatka = tekstZHtml(noteHtml + rangeHtml);
    applyGivenDoseDefaults(s, drug, defaultDaily, defaultWeekly, s.masa);
    s.proposalProg = prog; s.proposalDrug = drug;
  }
  function showPerDoseKgField(s, perDose, defaultDaily) {
    s.widoczne.kg = !perDose; s.widoczne.kgNaPodanie = !!perDose;
    if (perDose && defaultDaily != null && !s.edycja.kgNaPodanie) s.pola.kgNaPodanie = String(Number((defaultDaily / 2).toFixed(4)));
  }
  function applyGivenDoseDefaults(s, drug, defaultDaily, defaultWeekly, weight) {
    var m = mod(), weekly = /^Ngenla/.test(drug), perDose = isPerDoseDrug(drug);
    s.givenDoseRounding = null; s.penNoteKeptKey = ''; s.igfLoweredDose = null; s.doctorPerKgDose = null;
    s.igfGivenEntry = null; s.igfGivenEntryFromKg = false; s.kotwica = 'kg';
    showPerDoseKgField(s, perDose, defaultDaily);
    if (isDailySomatotropinDrug(drug) || ((weekly || perDose) && m && m.preparat(drug))) {
      s.widoczne.podawana = true;
      s.etykietaPodawanej = perDose ? 'Dawka na podanie, 2× na dobę (mg)' : weekly ? 'Dawka podawana (mg/tydzień)' : 'Dawka podawana (mg/dobę)';
      if (weight && defaultDaily != null) {
        var amount = perDose ? (defaultDaily * weight) / 2 : weekly ? defaultWeekly * weight : defaultDaily * weight;
        var rounded = (m && m.preparat(drug)) ? (perDose ? m.dawkaNaPodanie(drug, amount, weight).mg : m.zaokraglij(drug, amount).mg) : null;
        if (!s.edycja.podawana) s.pola.podawana = (rounded != null) ? String(rounded) : Number(amount).toFixed(mgPerDayDecimals(drug));
      } else if (!s.edycja.podawana) s.pola.podawana = '';
    } else {
      s.widoczne.podawana = false;
      if (!s.edycja.podawana) s.pola.podawana = '';
    }
  }
  function currentDosePerKg(s) {
    var drug = s.lek, perKg = num(s.pola.kg);
    if (!hasGivenDoseRules(drug)) return perKg;
    if (s.kotwica !== 'podawana') return s.doctorPerKgDose;
    var given = num(s.pola.podawana), weight = s.masa;
    return (given != null && given > 0 && weight && weight > 0) ? (given * (isPerDoseDrug(drug) ? 2 : 1)) / weight : perKg;
  }
  function refreshProposalForProgram(s) {
    var prog = s.program;
    if (!s.edycja.kg && !s.edycja.kgNaPodanie && s.proposalProg !== '' && s.proposalProg !== prog
      && s.proposalProg !== 'IGF-1' && prog !== 'IGF-1' && P()[prog]
      && s.doctorPerKgDose == null && s.kotwica !== 'podawana' && hasGivenDoseRules(s.lek)) applyDefaults(s);
  }

  // ---- Wpisy lekarza (handlery pól DocPro) ----
  // Pole „Dawka na kg” (mg/kg/dobę; Ngenla mg/kg/tydzień): onPerKgInputGivenDose, a bez reguł preparatu syncFromPerKg.
  function wpiszKg(s, tekst, zaufane) {
    s.pola.kg = String(tekst == null ? '' : tekst);
    var m = mod(), drug = s.lek, weight = s.masa, perKg = num(s.pola.kg);
    if (!m || !m.preparat(drug)) {
      if (isDailySomatotropinDrug(drug) && !s.edycja.podawana) {
        s.pola.podawana = (weight && perKg != null && perKg > 0) ? Number(perKg * weight).toFixed(mgPerDayDecimals(drug)) : '';
      }
      return;
    }
    if (zaufane === false) return;
    if (weight && perKg != null && perKg > 0) {
      var rounded = m.zaokraglij(drug, perKg * weight);
      if (rounded.mg != null) {
        if (!s.edycja.podawana) s.pola.podawana = String(rounded.mg);
        s.kotwica = 'podawana';
        s.givenDoseRounding = { pole: 'kg', wartosc: perKg, waga: weight };
        return;
      }
    }
    s.kotwica = 'kg'; s.givenDoseRounding = null;
    s.doctorPerKgDose = (perKg != null && perKg > 0) ? perKg : null;
  }
  // Pole „Dawka podawana” (mg/dobę; Ngenla mg/tydzień; Increlex mg na podanie): onGivenDoseInput, bez reguł — syncFromPerDay.
  // zaufane === false — wartość odtworzona (nie wpis lekarza): bez linii zaokrąglenia.
  function wpiszPodawana(s, tekst, zaufane) {
    s.pola.podawana = String(tekst == null ? '' : tekst);
    var m = mod(), drug = s.lek, weight = s.masa, given = num(s.pola.podawana);
    if (!m || !m.preparat(drug)) {
      if (isDailySomatotropinDrug(drug) && !s.edycja.kg) s.pola.kg = (weight && given != null && given > 0) ? Number(given / weight).toFixed(3) : '';
      return;
    }
    var hasGiven = given != null && given > 0, perDose = isPerDoseDrug(drug);
    if (hasGiven) s.kotwica = 'podawana';
    else { s.kotwica = 'kg'; s.doctorPerKgDose = null; }
    s.igfGivenEntry = (hasGiven && perDose) ? given : null;
    s.igfGivenEntryFromKg = false;
    s.givenDoseRounding = (hasGiven && zaufane !== false) ? { pole: 'podawana', wartosc: given, waga: weight } : null;
    if (!s.edycja.kg) {
      s.pola.kg = (weight && hasGiven) ? Number((given * (perDose ? 2 : 1)) / weight).toFixed(perDose ? 4 : 3)
        : hasGiven ? ''
          : (s.proposalProg === s.program && s.proposalDrug === drug) ? s.placeholderKg : '';
    }
    if (perDose && !s.edycja.kgNaPodanie) s.pola.kgNaPodanie = (weight && hasGiven) ? Number(given / weight).toFixed(3) : '';
  }
  // Pole „Dawka na kg” Increlexu (mg/kg na podanie): onPerDoseKgInput.
  function wpiszKgNaPodanie(s, tekst, zaufane) {
    s.pola.kgNaPodanie = String(tekst == null ? '' : tekst);
    if (zaufane === false) return;
    var drug = s.lek, m = mod(), weight = s.masa, perDoseKg = num(s.pola.kgNaPodanie);
    if (!isPerDoseDrug(drug) || !m) return;
    s.pola.kg = (perDoseKg != null && perDoseKg > 0) ? String(Number((perDoseKg * 2).toFixed(4))) : '';
    if (weight && perDoseKg != null && perDoseKg > 0) {
      var perDose = m.dawkaNaPodanie(drug, perDoseKg * weight, weight);
      if (perDose.mg != null) {
        if (!s.edycja.podawana) s.pola.podawana = String(perDose.mg);
        s.kotwica = 'podawana';
        s.givenDoseRounding = { pole: 'kg', wartosc: perDoseKg, waga: weight };
        s.igfGivenEntry = perDose.zaokraglone > 0 ? perDose.zaokraglone : perDoseKg * weight;
        s.igfGivenEntryFromKg = true;
        return;
      }
    }
    s.kotwica = 'kg'; s.givenDoseRounding = null; s.igfGivenEntry = null; s.igfGivenEntryFromKg = false;
    s.doctorPerKgDose = (perDoseKg != null && perDoseKg > 0) ? perDoseKg * 2 : null;
  }
  function wpisz(s, pole, tekst, zaufane) {
    if (pole === 'kg') wpiszKg(s, tekst, zaufane);
    else if (pole === 'podawana') wpiszPodawana(s, tekst, zaufane);
    else if (pole === 'kgNaPodanie') wpiszKgNaPodanie(s, tekst, zaufane);
  }
  // Fokus w polu (focus/blur DocPro): pole, w którym lekarz pisze, nie jest nadpisywane przeliczeniem.
  function fokus(s, pole, czy) { if (Object.prototype.hasOwnProperty.call(s.edycja, pole)) s.edycja[pole] = !!czy; }
  // Zmiana preparatu: dawka podawana zostaje w tym samym schemacie, zaokrąglona do kroku nowego wstrzykiwacza.
  function zmienLek(s, lek) {
    if (preparatyProgramu(s.program).indexOf(lek) < 0) return false;
    var calc = s.obliczenie, before = (calc && calc.drug && s.kotwica === 'podawana')
      ? { lek: calc.drug, A: /^Ngenla/.test(calc.drug) ? calc.perWeekMg : calc.perDayMg } : null;
    s.lek = lek;
    applyDefaults(s);
    var m = mod();
    if (!before || !m || !m.preparat(lek) || !m.preparat(before.lek) || m.preparat(lek).schemat !== m.preparat(before.lek).schemat || !(before.A > 0)) return true;
    var rounded = m.zaokraglij(lek, before.A);
    if (rounded.mg != null) {
      s.pola.podawana = String(rounded.mg);
      s.kotwica = 'podawana';
      s.givenDoseRounding = rounded.zaokraglono ? { pole: 'zmiana', wartosc: before.A, waga: s.masa } : null;
    }
    return true;
  }
  function ustawMase(s, masa) { s.masa = typeof masa === 'number' && isFinite(masa) ? masa : null; }
  // „Zostaw …” w komunikacie o wstrzykiwaczu (onPenNoteClick, akcja zostaw).
  function pozostaw(s, lek) {
    var calc = s.obliczenie;
    if (!calc || calc.drug !== lek) return false;
    s.penNoteKeptKey = penNoteKey(lek, /^Ngenla/.test(lek) ? calc.perWeekMg : calc.perDayMg);
    return true;
  }

  // ---- Przeliczenie (recalc) ----
  function igfDailyFromGivenDose(s, drug, perDayMg, weight) {
    var m = mod();
    if (!isPerDoseDrug(drug) || !m || !(weight > 0)) {
      s.igfLoweredDose = null;
      return (Math.round((perDayMg / 2) * 10) / 10) * 2;
    }
    var r = s.givenDoseRounding;
    var typed = (s.kotwica === 'podawana' && s.igfGivenEntry > 0) ? s.igfGivenEntry
      : (s.kotwica === 'podawana' && r && r.waga === weight)
        ? (r.pole === 'kg' ? r.wartosc * weight : r.pole === 'podawana' ? r.wartosc : null)
        : null;
    var perDose = m.dawkaNaPodanie(drug, typed > 0 ? typed : perDayMg / 2, weight);
    s.igfLoweredDose = perDose.obnizono ? perDose : null;
    return perDose.mg != null ? perDose.mg * 2 : perDayMg;
  }
  function igfDoseOutOfRange(drug, dailyEff, minDaily, maxDaily, weight, perDayMg) {
    var m = mod();
    if (!isPerDoseDrug(drug) || !m || !(weight > 0)) return dailyEff < minDaily || dailyEff > maxDaily;
    var low = m.zaokraglij(drug, (minDaily / 2) * weight).mg, high = m.dawkaNaPodanie(drug, (maxDaily / 2) * weight, weight).mg;
    if (low == null || high == null) return dailyEff < minDaily || dailyEff > maxDaily;
    return perDayMg / 2 < low - 1e-9 || perDayMg / 2 > high + 1e-9;
  }
  function ngenlaDoseDiffersFromRecommended(drug, doseVal, perWeekMg, weeklyEff, weight) {
    var m = mod();
    if (m && m.preparat(drug) && weight > 0) {
      var recommended = m.zaokraglij(drug, ngenlaDawkaZalecana(drug) * weight).mg;
      return recommended != null && Math.abs(perWeekMg - recommended) > 1e-6;
    }
    var zalecana = ngenlaDawkaZalecana(drug);
    return doseVal != null && Math.abs(doseVal - zalecana) > 1e-6 && Math.abs(weeklyEff - zalecana) > 1e-6;
  }
  // Linie kroku i zaokrąglenia oraz komunikat o wstrzykiwaczu (updateGivenDoseNotes). Komunikat to obiekt modułu dawki
  // { rodzaj, tytul, tekst, przyciski[{ akcja, lek, etykieta }] } albo null.
  function notkiDawki(s, drug, weight, perDayMg, perWeekMg) {
    var m = mod();
    if (!m || !m.preparat(drug)) return { krok: '', zaokraglenie: '', wstrzykiwacz: null };
    var amount = /^Ngenla/.test(drug) ? perWeekMg : isPerDoseDrug(drug) ? perDayMg / 2 : perDayMg;
    if (s.givenDoseRounding && s.givenDoseRounding.waga !== weight) s.givenDoseRounding = null;
    var roundText = (s.givenDoseRounding && !s.igfLoweredDose) ? m.opisZaokraglenia(drug, s.givenDoseRounding, weight) : '';
    var msg = s.igfLoweredDose
      ? m.komunikatObnizenia(drug, s.igfLoweredDose, weight, s.givenDoseRounding
        || (s.igfGivenEntry > 0 && !s.igfGivenEntryFromKg && s.kotwica === 'podawana' ? { pole: 'podawana', wartosc: s.igfGivenEntry } : null))
      : m.komunikat(drug, amount, { pozostaw: s.penNoteKeptKey === penNoteKey(drug, amount) });
    return { krok: m.opisKroku(drug), zaokraglenie: roundText || '', wstrzykiwacz: msg || null };
  }

  // Wynik przeliczenia: { brakMasy, pola, ostrzezenie, podsumowanie { glowna, odznaki[], notka }, krok, zaokraglenie,
  // wstrzykiwacz, obliczenie (window.ghTherapyCalc DocPro), notkaOpakowan }. Zmienia stan tak jak recalc (pola, flagi).
  function przelicz(s) {
    refreshProposalForProgram(s);
    var prog = s.program, drug = s.lek, doseVal = currentDosePerKg(s), w8 = s.masa;
    if (!w8 || w8 <= 0) {
      s.obliczenie = null;
      return { brakMasy: true, obliczenie: null };
    }
    var daily, weekly, P0 = P();
    if (/^Ngenla/.test(drug)) {
      weekly = (doseVal == null || doseVal <= 0) ? ngenlaDawkaZalecana(drug) : doseVal;
      daily = weekly / 7;
    } else if (prog === 'IGF-1') {
      daily = (doseVal == null || doseVal <= 0) ? igfDawkaPoczatkowaDobowa() : doseVal;
      weekly = daily * 7;
    } else {
      daily = (doseVal == null || doseVal <= 0) ? P0[prog].defaultDaily : doseVal;
      weekly = daily * 7;
    }
    var perKgWeek_mg = weekly, perDay_mg = daily * w8, perWeek_mg = perKgWeek_mg * w8;
    var step = null, weeklyDose = false;
    switch (drug) {
      case 'Omnitrope 5 mg': step = 0.05; break;
      case 'Omnitrope 10 mg': step = 0.1; break;
      case 'Genotropin 5,3 mg': step = 0.05; break;
      case 'Genotropin 12 mg': step = 0.15; break;
      case 'Ngenla 24 mg': step = 0.2; weeklyDose = true; break;
      case 'Ngenla 60 mg': step = 0.5; weeklyDose = true; break;
      case 'Increlex 40 mg': step = null; break;
    }
    var roundTo = function (val, st) { return Math.round(val / st) * st; };
    if (step) {
      if (weeklyDose) { perWeek_mg = roundTo(perWeek_mg, step); perDay_mg = perWeek_mg / 7; }
      else { perDay_mg = roundTo(perDay_mg, step); perWeek_mg = perDay_mg * 7; }
    }
    if (prog === 'IGF-1') { perDay_mg = igfDailyFromGivenDose(s, drug, perDay_mg, w8); perWeek_mg = perDay_mg * 7; }
    var dailyEff, weeklyEff;
    if (/^Ngenla/.test(drug)) { weeklyEff = (w8 ? (perWeek_mg / w8) : weekly); dailyEff = weeklyEff / 7; }
    else if (prog === 'IGF-1') { dailyEff = w8 ? perDay_mg / w8 : daily; weeklyEff = dailyEff * 7; }
    else { dailyEff = (w8 ? (perDay_mg / w8) : daily); weeklyEff = dailyEff * 7; }

    // Synchronizacja pól (codzienna somatotropina, Ngenla, Increlex).
    if (isDailySomatotropinDrug(drug) && w8) {
      if (!s.edycja.podawana) s.pola.podawana = Number(perDay_mg).toFixed(mgPerDayDecimals(drug));
      if (!s.edycja.kg) s.pola.kg = Number(dailyEff).toFixed(3);
    }
    if (/^Ngenla/.test(drug) && hasGivenDoseRules(drug) && w8) {
      if (!s.edycja.podawana) s.pola.podawana = String(Number(perWeek_mg.toFixed(2)));
      if (s.kotwica === 'podawana' && !s.edycja.kg) s.pola.kg = Number(weeklyEff).toFixed(3);
    }
    if (isPerDoseDrug(drug) && w8) {
      if (!s.edycja.podawana) s.pola.podawana = String(Number((perDay_mg / 2).toFixed(2)));
      if (s.kotwica === 'podawana' && !s.edycja.kg) s.pola.kg = Number(dailyEff).toFixed(4);
      if (!s.edycja.kgNaPodanie) s.pola.kgNaPodanie = Number(dailyEff / 2).toFixed(3);
    }

    // Ostrzeżenie o dawce poza zakresem programu (tekst ostrzeżenia DocPro bez znaczników).
    var warn = '';
    if (prog === 'IGF-1') {
      var r = P0['IGF-1'].igfDailyRange;
      if (igfDoseOutOfRange(drug, dailyEff, r[0], r[1], w8, perDay_mg)) {
        warn = 'Dawka ' + fmt(dailyEff / 2, 3) + ' mg/kg na podanie jest poza zakresem programu IGF‑1 (' + fmt(r[0] / 2, 2) + '–' + fmt(r[1] / 2, 2) + ' mg/kg na podanie).';
      }
    } else if (/^Ngenla/.test(drug)) {
      if (ngenlaDoseDiffersFromRecommended(drug, doseVal, perWeek_mg, weeklyEff, w8)) {
        warn = 'Ngenla: zalecana dawka to 0,66' + NBSP + 'mg/kg/tydz (u pacjenta: ' + fmt(weeklyEff, 3) + NBSP + 'mg/kg/tydz).';
      }
    } else {
      var rng = weekRangeDaily(prog);
      if (rng && (dailyEff < rng[0] || dailyEff > rng[1])) {
        warn = 'Efektywna dawka ' + fmt(dailyEff, 3) + ' mg/kg/d jest poza zakresem programu ' + prog + ' (' + fmt(rng[0], 3) + '–' + fmt(rng[1], 3) + ' mg/kg/d).';
      }
    }

    // Podsumowanie dawki (ramka „Pacjent:” DocPro): liczba główna, odznaki i notka.
    var podsumowanie, m = mod();
    if (/^Ngenla/.test(drug)) {
      var odznaki = [], podzial = null;
      if (m && m.preparat(drug)) {
        var split = m.podzial(drug, perWeek_mg);
        odznaki.push(fmt(weeklyEff, 3) + ' mg/kg/tydz');
        if (split.wstrzykniec) { podzial = m.opisCzesci(split.czesci); odznaki.push(podzial); }
      } else {
        var iuN = iuPerMgProgramu(prog) == null ? null : weeklyEff * iuPerMgProgramu(prog);
        odznaki.push(fmt(dailyEff, 3) + ' mg/kg/d', '= ' + fmt(weeklyEff, 3) + ' mg/kg/tydz' + (iuN == null ? '' : ' (' + fmt(iuN, 2) + ' IU/kg/tydz)'), fmt(perDay_mg, 3) + ' mg/d');
      }
      podsumowanie = { glowna: fmt(perWeek_mg, 3) + ' mg/tydz', odznaki: odznaki, podzial: podzial, notka: '' };
    } else if (prog === 'IGF-1') {
      var perDose = Math.round((perDay_mg / 2) * 10) / 10, units = Math.round(perDose * 10);
      podsumowanie = { glowna: '2 × ' + fmt(perDose, 1) + ' mg na dobę', podzial: null,
        odznaki: [units + ' j. insulinówki U-100 na podanie', fmt(dailyEff / 2, 3) + ' mg/kg na podanie · ' + fmt(dailyEff, 3) + ' mg/kg/d', fmt(perDay_mg, 1) + ' mg/d'],
        notka: 'Podawać krótko przed/po posiłku lub przekąsce (ryzyko hipoglikemii). Zmieniać miejsce wkłucia. Strzykawka insulinowa U-100: 1 jednostka = 0,1 mg.' };
    } else {
      var iu = iuPerMgProgramu(prog) == null ? null : weeklyEff * iuPerMgProgramu(prog);
      podsumowanie = { glowna: fmt(perDay_mg, 3) + ' mg/d', podzial: null, notka: '',
        odznaki: [fmt(dailyEff, 3) + ' mg/kg/d', '= ' + fmt(weeklyEff, 3) + ' mg/kg/tydz' + (iu == null ? '' : ' (' + fmt(iu, 2) + ' IU/kg/tydz)'), fmt(perWeek_mg, 3) + ' mg/tydz'] };
    }

    var notki = notkiDawki(s, drug, w8, perDay_mg, perWeek_mg);
    var calc = { drug: drug, weight: w8, perDayMg: perDay_mg, perWeekMg: perWeek_mg, mgKgDay: dailyEff, mgKgWeek: weeklyEff };
    var r90 = zapotrzebowanie(calc, 90), r180 = zapotrzebowanie(calc, 180);
    calc.units90 = r90.units; calc.mgTotal90 = r90.mg; calc.units180 = r180.units; calc.mgTotal180 = r180.mg;
    s.obliczenie = calc;
    var O = opak();
    return {
      brakMasy: false, program: prog, lek: drug, pola: { kg: s.pola.kg, podawana: s.pola.podawana, kgNaPodanie: s.pola.kgNaPodanie },
      ostrzezenie: warn, podsumowanie: podsumowanie, krok: notki.krok, zaokraglenie: notki.zaokraglenie, wstrzykiwacz: notki.wstrzykiwacz,
      obliczenie: Object.assign({}, calc), notkaOpakowan: (O && O.notka(drug)) || 'W obliczeniach zaokrąglamy liczbę w górę.'
    };
  }

  // ---- Zapotrzebowanie (needForDays, lineFor) ----
  function zapotrzebowanie(calc, days) {
    if (!days || days <= 0) return { mg: 0, units: 0, injections: 0 };
    var unit = drugUnit(calc.drug);
    if (!unit) return { mg: 0, units: 0, injections: 0 };
    var totalMg, injections = 0;
    if (unit.weekly) { injections = Math.ceil(days / 7); totalMg = calc.perWeekMg * injections; }
    else totalMg = calc.perDayMg * days;
    var O = opak(), vgo = O ? O.policz({ lek: calc.drug, dni: days, mgNaDobe: calc.perDayMg, mgNaTydzien: calc.perWeekMg }) : null;
    var units = (vgo && vgo.znany && vgo.sztuki > 0) ? vgo.sztuki : Math.ceil(totalMg / unit.mgPerUnit);
    return { mg: totalMg, units: units, injections: injections, opak: vgo };
  }
  // Linia „≈ 99 mg → wkładów: 10; opakowań: 2 (po 5 wkładów)”: { przed, sztuki, po, tekst } (sztuki pogrubione w bloku).
  function linia(calc, days) {
    var res = zapotrzebowanie(calc, days), unit = drugUnit(calc.drug), O = opak(), dop = O ? O.dopisek(res.opak) : '';
    var przed, po;
    if (unit && unit.weekly) {
      var m = mod(), inj = (m && typeof m.iniekcje === 'function') ? m.iniekcje(calc.drug, calc.perWeekMg, res.injections).tekst : formatInjectionsPL(res.injections);
      przed = '≈ ' + fmt(res.mg, 1) + ' mg → wstrzykiwaczy: '; po = '; ' + inj + dop;
    } else {
      var word = (unit && unit.unitsWord) ? unit.unitsWord : (/^Increlex/.test(calc.drug) ? 'fiolek' : 'ampułek');
      var packs = /^Omnitrope/.test(calc.drug) ? Math.ceil(res.units / 5) : null;
      przed = '≈ ' + fmt(res.mg, 1) + ' mg → ' + word + ': '; po = (packs != null ? '; opakowań: ' + packs + ' (po 5 ' + word + ')' : '') + dop;
    }
    return { przed: przed, sztuki: res.units, po: po, tekst: przed + res.units + po };
  }

  // ---- Okres wydania: 90 dni, 180 dni albo „Inny okres” (liczba dni albo data kontroli) ----
  // wybor: { dni } (90, 180 albo wpisane — decyzja A 2026-12-07: data jak dla 90 i 180 dni) albo { data: 'RRRR-MM-DD' }
  // (dni z różnicy dat, przy Ngenli bez doby kontroli — jak „Ustalona data kontroli” DocPro). Wynik: { dni, staly,
  // dataKontroli, dataKontroliISO, rozpoczecie, tekstRozpoczecia, linia } albo { blad }.
  function okres(s, wybor, teraz) {
    var calc = s.obliczenie, D = daty();
    if (!calc || !wybor || !(teraz instanceof Date)) return { blad: 'brak' };
    var ngenla = /^Ngenla/.test(calc.drug), dni, kontrola, start = null, tekst = '';
    if (wybor.data != null) {
      kontrola = parseLocalDateInput(wybor.data);
      if (!kontrola) return { blad: 'data' };
      var diff = Math.round((kontrola - startOfDay(teraz)) / MS_DOBA);
      dni = ngenla ? diff - D.NGENLA.dobaKontroli : diff;
      if (ngenla) {
        start = D.startNgenlaDlaUstalonejKontroli(teraz, kontrola);
        tekst = 'Rozpocznij podawanie leku ' + onDayPl(start) + ' (' + formatDatePl(start) + '), aby badania kontrolne (4. doba po iniekcji) wypadły w dzień roboczy – dla ustalonej daty kontroli';
      }
      if (!(dni > 0)) return { blad: 'wczesna', dni: dni, dataKontroli: kontrola, dataKontroliISO: dataISO(kontrola), rozpoczecie: start, tekstRozpoczecia: tekst };
    } else {
      dni = wybor.dni;
      if (!Number.isSafeInteger(dni) || dni <= 0) return { blad: 'dni' };
      if (ngenla) {
        var nd = D.datyNgenla(teraz, dni);
        start = nd.startDate; kontrola = nd.controlDate;
        tekst = 'Rozpocznij podawanie leku ' + onDayPl(start) + ' (' + formatDatePl(start) + '), aby badania kontrolne (4. doba po iniekcji) wypadły w dzień roboczy – gdy wydajemy lek na ' + dni + ' dni';
      } else kontrola = D.kontrolaCodzienna(teraz, dni);
    }
    return { dni: dni, staly: wybor.data == null && (dni === 90 || dni === 180), dataKontroli: kontrola, dataKontroliISO: dataISO(kontrola),
      rozpoczecie: start, tekstRozpoczecia: tekst, linia: linia(calc, dni) };
  }

  // ---- Zalecenia dla pacjenta (buildGhRecommendation, buildSomatrogon…, buildGhManualRecommendation, buildIgf1Lines) ----
  function czesciNazwy(drug) {
    var t = drug.split(' '), mgNumber = t[1] || '', mgUnit = t[2] || '';
    return { marka: t[0], mg: mgNumber + (mgUnit ? ' ' + mgUnit : '') };
  }
  function pushDoseSplitLine(lines, drug, perWeekMg) {
    var m = mod(), l = (m && typeof m.liniaPodzialu === 'function') ? m.liniaPodzialu(drug, perWeekMg) : '';
    if (l) lines.push(l);
  }
  function zaleceniaIgf(calc, days, ctrlDate) {
    var perDay = calc.perDayMg, perDose = Math.round((perDay / 2) * 10) / 10, units = Math.round(perDose * 10);
    var O = opak(), vgo = O ? O.policz({ lek: calc.drug, dni: days, mgNaDobe: perDay }) : null;
    var vials = (vgo && vgo.znany && vgo.sztuki > 0) ? vgo.sztuki : Math.ceil((perDay * days) / 40);
    return zalecenia().increlex({ naPodanie: fmt(perDose, 1), jednostki: units, mgKgDobe: fmt(calc.mgKgDay, 3), mgKgPodanie: fmt(calc.mgKgDay / 2, 3),
      dni: days, fiolki: igfVialsPL(vials), miesiace: formatMonthsPL(Math.round(days / 30)), data: formatDatePl(ctrlDate) });
  }
  function zaleceniaNgenla(calc, days, ctrlDate, staly) {
    var n = czesciNazwy(calc.drug), userChanged = Math.abs(calc.mgKgWeek - ngenlaDawkaZalecana(calc.drug)) > 1e-6, units;
    if (staly) units = days === 90 ? calc.units90 : days === 180 ? calc.units180 : 0;
    else {
      var injections = days && days > 0 ? Math.ceil(days / 7) : 0, unitInfo = drugUnit(calc.drug), totalMg = injections * calc.perWeekMg;
      units = unitInfo && unitInfo.mgPerUnit ? Math.ceil(totalMg / unitInfo.mgPerUnit) : 0;
      var O = opak(), vgo = O ? O.policz({ lek: calc.drug, dni: days, mgNaTydzien: calc.perWeekMg }) : null;
      if (vgo && vgo.znany && vgo.sztuki > 0) units = vgo.sztuki;
    }
    var liniePodzialu = [];
    pushDoseSplitLine(liniePodzialu, calc.drug, calc.perWeekMg);
    return zalecenia().ngenla({ marka: n.marka, dawkaNaTydzien: fmt(calc.perWeekMg, 1), liniePodzialu: liniePodzialu,
      mgKgTydzien: userChanged ? fmt(calc.mgKgWeek, 2) : null, dni: days, wstrzykiwacze: formatPensPL(units), mgPreparatu: n.mg,
      miesiace: formatMonthsPL(Math.round(days / 30)), data: formatDatePl(ctrlDate) });
  }
  function zaleceniaGh(calc, days, ctrlDate, staly) {
    if (!isDailySomatotropinDrug(calc.drug)) return '';
    var n = czesciNazwy(calc.drug), units;
    if (staly) units = days === 90 ? calc.units90 : days === 180 ? calc.units180 : 0;
    else {
      var unitInfo = drugUnit(calc.drug), totalMg = calc.perDayMg * days;
      units = unitInfo && unitInfo.mgPerUnit ? Math.ceil(totalMg / unitInfo.mgPerUnit) : 0;
      var O = opak(), vgo = O ? O.policz({ lek: calc.drug, dni: days, mgNaDobe: calc.perDayMg }) : null;
      if (vgo && vgo.znany && vgo.sztuki > 0) units = vgo.sztuki;
    }
    return zalecenia().somatotropina({ marka: n.marka, dawkaNaDobe: fmt(calc.perDayMg, mgPerDayDecimals(calc.drug)), mgKgDobe: fmt(calc.mgKgDay, 3),
      mgKgTydzien: fmt(calc.mgKgWeek, 3), dni: days, ampulki: formatCartridgesPL(units), mgPreparatu: n.mg,
      miesiace: formatMonthsPL(Math.round(days / 30)), data: formatDatePl(ctrlDate) });
  }
  // Tekst zaleceń dla okresu z okres(): 90 i 180 dni jak przyciski 90/180 DocPro, wpisane dni i wybrana data — jak
  // „Ustalona data kontroli” (liczba sztuk z liczby dni, data kontroli z okresu).
  function tekstZalecen(s, o) {
    var calc = s.obliczenie;
    if (!calc || !o || o.blad || !(o.dni > 0)) return '';
    if (/^Ngenla/.test(calc.drug)) return zaleceniaNgenla(calc, o.dni, o.dataKontroli, o.staly);
    if (/Increlex/.test(calc.drug)) return zaleceniaIgf(calc, o.dni, o.dataKontroli);
    return zaleceniaGh(calc, o.dni, o.dataKontroli, o.staly);
  }
  // Ostrzeżenie dla lekarza po skopiowaniu (recommendationWarning): dawka jednego podania poza możliwościami wstrzykiwacza.
  function ostrzezenieKopii(s) {
    var calc = s.obliczenie, m = mod();
    if (!calc || !m || typeof m.ostrzezenieZalecen !== 'function') return '';
    var dawka = /^Ngenla/.test(calc.drug) ? calc.perWeekMg : isPerDoseDrug(calc.drug) ? calc.perDayMg / 2 : calc.perDayMg;
    return m.ostrzezenieZalecen(calc.drug, dawka);
  }

  // ---- Obliczenie zapisywane z wizytą (payload.ghCalculation, kształt wersji 1 z #1120) ----
  var SCHEMATY = { dobowy: 1, tygodniowy: 1, naPodanie: 1 };
  function obliczenieWizyty(s, wynik, o) {
    var calc = s.obliczenie, m = mod();
    if (!calc || !wynik || wynik.brakMasy) return null;
    var p = m && m.preparat(calc.drug), schedule = p && p.schemat;
    if (!Object.prototype.hasOwnProperty.call(SCHEMATY, schedule)) return null;
    if (![calc.weight, calc.perDayMg, calc.perWeekMg, calc.mgKgDay, calc.mgKgWeek].every(function (v) { return Number.isFinite(v) && v > 0; })) return null;
    var pod = wynik.podsumowanie, doseText = schedule === 'tygodniowy' && pod.podzial ? pod.glowna + ' · ' + pod.podzial : pod.glowna;
    var r = { version: 1, program: s.program, drug: calc.drug, schedule: schedule, doseText: doseText, weightKg: calc.weight,
      perDayMg: calc.perDayMg, perWeekMg: calc.perWeekMg, mgKgDay: calc.mgKgDay, mgKgWeek: calc.mgKgWeek };
    if (o && !o.blad && Number.isSafeInteger(o.dni) && o.dni > 0 && o.linia) { r.days = o.dni; r.supplyText = o.linia.tekst; }
    return r;
  }
  // Dawka podawana z zapisanego obliczenia (do odtworzenia pól): Ngenla mg/tydz, Increlex mg na podanie, inne mg/dobę.
  function podawanaZObliczenia(o) {
    if (!o || typeof o !== 'object') return null;
    var v = o.schedule === 'tygodniowy' ? o.perWeekMg : o.schedule === 'naPodanie' ? o.perDayMg / 2 : o.perDayMg;
    return Number.isFinite(v) && v > 0 ? Number(v.toFixed(3)) : null;
  }

  // ---- Wizyta kontrolna w Terminarzu (_tzCardState, _tzLatestPoint, _tzEnoughToSave, _tzFmtNaPodanie — 1:1) ----
  // P-GH-WZNOWIENIE część 2: wizyta linkuje OSTATNI PUNKT WG WIEKU wg reguły kursów (ghOstatniPunktWgWieku); bez modułu
  // kursów — ostatni element listy.
  function ostatniPunktWgWieku(points) {
    try {
      var TA = w.VildaTrajectoryAnalysis, courses = (TA && typeof TA.ghKursy === 'function') ? TA.ghKursy(points) : null;
      if (Array.isArray(courses) && courses.length) {
        var coursePoints = courses[courses.length - 1].punkty;
        if (coursePoints && coursePoints.length) return coursePoints[coursePoints.length - 1];
      }
    } catch (e) { /* jak DocPro: ostatni element listy */ }
    return points[points.length - 1];
  }
  function liczbaPola(v) { var x = parseFloat(v); return isFinite(x) ? x : null; }
  // Dane wpisu „Dodaj wizytę kontrolną”: punkt zgodny z obliczeniem (preparat, program, dawka na kg) — wizyta go linkuje
  // (wizytaZPunktu); inaczej wizyta z obliczenia bez punktu (wizytaZKarty), gdy jest komplet pomiaru i dawki; inaczej null.
  // pomiar: { age, ageMonths, height, weight } — pola pomiaru wizyty (DocPro czyta #age, #ageMonths, #height, #weight).
  // Imienia nie sprawdzamy: Karta pokazuje tylko zapisanego pacjenta.
  function wizytaKontrolna(s, pomiar, punkty) {
    var T = w.VildaGhTerminarz, calc = s && s.obliczenie;
    if (!T || typeof T.wpis !== 'function' || !calc) return null;
    var pm = pomiar || {}, ay = parseFloat(pm.age), am = parseFloat(pm.ageMonths);
    if (!isFinite(ay)) ay = 0;
    if (!isFinite(am)) am = 0;
    var t = Math.round(ay * 12 + am), prog = s.program, P0 = P();
    var st = { program: prog, programLabel: (P0[prog] && P0[prog].label) || prog, drug: calc.drug || '',
      mgKgDay: isFinite(calc.mgKgDay) ? calc.mgKgDay : null, mgKgWeek: isFinite(calc.mgKgWeek) ? calc.mgKgWeek : null,
      mgDay: isFinite(calc.perDayMg) ? calc.perDayMg : null, weight: liczbaPola(pm.weight), height: liczbaPola(pm.height),
      ageMonths: (t > 0 && t < 1000) ? t : null };
    var L = Array.isArray(punkty) ? punkty : [], latest = L.length ? ostatniPunktWgWieku(L) : null;
    if (latest && T.punktZgodnyZKarta(latest, st)) return T.wizytaZPunktu(latest, P0);
    if (!(st.ageMonths != null && st.weight != null && st.weight > 0 && st.height != null && st.height > 0
      && st.mgKgDay != null && st.mgKgDay > 0 && st.drug && st.program)) return null;
    return T.wizytaZKarty(st, null);
  }
  // Formatowanie dawki na podanie w Terminarzu (Increlex: 2 × dawka na podanie), inaczej null.
  function fmtNaPodanie(drug) { var m = mod(); return (isPerDoseDrug(drug) && m) ? m.fmt : null; }

  w.VildaGhWydanie = Object.freeze({
    wersja: 1,
    gotowy: gotowy,
    programy: function () { return programy().ORDER.slice(); },
    preparatyProgramu: preparatyProgramu,
    preparatDomyslny: preparatDomyslny,
    nowy: nowy,
    wpisz: wpisz,
    fokus: fokus,
    zmienLek: zmienLek,
    ustawMase: ustawMase,
    pozostaw: pozostaw,
    przelicz: przelicz,
    okres: okres,
    tekstZalecen: tekstZalecen,
    ostrzezenieKopii: ostrzezenieKopii,
    obliczenieWizyty: obliczenieWizyty,
    podawanaZObliczenia: podawanaZObliczenia,
    wizytaKontrolna: wizytaKontrolna,
    fmtNaPodanie: fmtNaPodanie,
    fmt: fmt,
    dataISO: dataISO
  });
})(typeof window !== 'undefined' ? window : globalThis);
