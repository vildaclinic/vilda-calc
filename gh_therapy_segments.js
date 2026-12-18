/* gh_therapy_segments.js — odcinki leczenia GH/IGF-1 wg preparatu i „% dawki zalecanej” (VildaGhSegments).
 *
 * Używają go: Karta pacjenta (vilda_auth_ui.js — trend dawki w %, odcinki leków, „Preparaty (historia)”), monitor
 * punktów terapii w DocPro (gh_therapy_monitor.js — odcinki wg preparatu) i historia wersji
 * (vilda_version_history_ui.js — marka i zmiana preparatu). Publiczne API bez zmian: ghRecommendedDose, ghDosePercent,
 * ghSegmentByDrug, ghHasDrugSwitch, ghDrugBrand (obiekt zamrożony, window.VildaGhSegments i module.exports).
 *
 * P-GH-DO-KARTY, etap 2, krok 3 — dawki odniesienia (2026-12-02, decyzje właściciela: jeden PR, osobna tabela
 * w programach, własne liczby Ngenli i IGF-1). Plik był od pierwszego commita jedną zminifikowaną linią bez czytelnego
 * przodka; to jego czytelne przepisanie, wdrażane wprost. Zachowanie bez zmian — test różnicowy
 * tests/unit/gh-odcinki-dawki-odniesienia.test.mjs wykonuje obok siebie ten plik i dosłowną kopię poprzedniego
 * (tests/fixtures/gh-therapy-segments-przed.txt) i porównuje wszystkie funkcje API na losowych listach punktów.
 *
 * Dawki odniesienia (100% w „% dawki zalecanej”) nie są już stałymi w tym pliku: czyta je z tabeli
 * VildaGhProgramyDane.dawkiOdniesienia (vilda_gh_programy_dane.js) przy każdym wywołaniu, więc kolejność ładowania
 * plików nie ma znaczenia. Ta tabela jest osobna od dawek domyślnych kalkulatora (D12: różnica SNP 0,034 i
 * 0,025 mg/kg/d do decyzji klinicznej właściciela, tabel nie scalamy). Bez pliku danych ghRecommendedDose
 * i ghDosePercent zwracają null — Karta nie pokaże procentu, zamiast liczyć na stałych.
 */
(function (w) {
  'use strict';

  // Tabela dawek odniesienia z pliku danych programów (null, gdy plik się nie wczytał).
  function dawkiOdniesienia() {
    var dane = w && w.VildaGhProgramyDane;
    var tabela = dane && dane.dawkiOdniesienia;
    return tabela && tabela.programyMgKgDobe && typeof tabela.ngenlaMgKgTydzien === 'number'
      && typeof tabela.igf1MgKgDobe === 'number' ? tabela : null;
  }

  function czyNgenla(drug) {
    return !!(drug && /^Ngenla/i.test(String(drug)));
  }

  // Marka preparatu: pierwszy wyraz nazwy („Omnitrope 10 mg” → „Omnitrope”).
  function ghDrugBrand(drug) {
    var nazwa = String(drug ?? '').trim();
    return nazwa ? nazwa.split(/\s+/)[0] : '';
  }

  // Dawka odniesienia (100%) dla programu, preparatu i jednostki punktu: Ngenla albo jednostka tygodniowa —
  // mg/kg/tydz; program IGF-1 albo Increlex — mg/kg/d (P-GH-INCRELEX-PODANIE: punkty IGF-1 trzymają mg/kg/d,
  // 100% = największa dawka); pozostałe — dawka programu w mg/kg/d. Nieznany program — null.
  function ghRecommendedDose(program, drug, doseUnit) {
    var tabela = dawkiOdniesienia();
    if (!tabela) return null;
    if (czyNgenla(drug) || doseUnit && String(doseUnit).toLowerCase().indexOf('tydz') >= 0) {
      return { target: tabela.ngenlaMgKgTydzien, unit: 'mg/kg/tydz' };
    }
    if (program === 'IGF-1' || drug && /^Increlex/i.test(String(drug))) {
      return { target: tabela.igf1MgKgDobe, unit: 'mg/kg/d' };
    }
    var dawka = tabela.programyMgKgDobe[program];
    return dawka != null ? { target: dawka, unit: 'mg/kg/d' } : null;
  }

  // Dawka punktu jako % dawki odniesienia; null bez dawki, bez liczby albo bez odniesienia.
  function ghDosePercent(point) {
    if (!point || point.dose == null) return null;
    var dawka = parseFloat(point.dose);
    if (!isFinite(dawka)) return null;
    var odniesienie = ghRecommendedDose(point.program, point.drug, point.doseUnit);
    return !odniesienie || !(odniesienie.target > 0) ? null : dawka / odniesienie.target * 100;
  }

  function wiekMiesiace(point) {
    return Math.round((point && point.ageYears || 0) * 12 + (point && point.ageMonths || 0));
  }

  function czyPunktLeczenia(point) {
    return point && (point.type === 'start' || point.type === 'continue' || point.type === 'end');
  }

  // Odcinki leczenia wg preparatu. opcje.hsdsById — hSDS punktów (różnica hSDS odcinka); opcje.poKursach === false —
  // bez podziału na kursy.
  function ghSegmentByDrug(points, opcje) {
    opcje = opcje || {};
    var hsdsById = opcje.hsdsById || {};
    var punkty = (Array.isArray(points) ? points.slice() : []).filter(function (p) {
      return czyPunktLeczenia(p);
    });
    /* P-GH-WZNOWIENIE część 2 (decyzje właściciela 2026-11-20): przy co najmniej dwóch kursach GH
       (VildaTrajectoryAnalysis.ghKursy, granica = Zakończenie) odcinek wg preparatu nie przechodzi przez granicę
       kursu — wznowienie tym samym lekiem to dwa odcinki, nie jeden przez przerwę. Jeden kurs, brak modułu kursów
       albo opcja poKursach:false (Karta pacjenta: łańcuch „Preparaty (historia)”) — jak dotąd. Rejestr:
       docs/clinical/ALGORITHMS.md, P-GH-WZNOWIENIE, część 2. */
    var kursy = opcje.poKursach === false ? null : kursyOdcinkow(punkty);
    if (kursy) return odcinkiKursow(kursy, hsdsById);
    punkty.sort(function (a, b) { return wiekMiesiace(a) - wiekMiesiace(b); });
    return odcinkiPunktow(punkty, hsdsById);
  }

  function odcinkiPunktow(punkty, hsdsById) {
    var odcinki = [];
    var biezacy = null;
    /* P-TEMPO etap 4: odcinek = ciąg punktów z tą samą PEŁNĄ nazwą preparatu (decyzja właściciela 2026-09-15);
       dotąd grupowanie po marce (pierwszy wyraz) — „Omnitrope 5 mg” i „Omnitrope 10 mg” zlewały się w jeden
       odcinek, a monitor liczył osobno. */
    punkty.forEach(function (p) {
      var lek = String(p.drug || '—').trim() || '—';
      if (!biezacy || biezacy.drug !== lek) {
        biezacy = { brand: ghDrugBrand(lek) || lek, drug: lek, program: p.program || null, points: [] };
        odcinki.push(biezacy);
      }
      biezacy.points.push(p);
    });
    odcinki.forEach(function (odc) {
      var pkt = odc.points;
      var pierwszy = pkt[0];
      var ostatni = pkt[pkt.length - 1];
      odc.n = pkt.length;
      odc.ageFromM = wiekMiesiace(pierwszy);
      odc.ageToM = wiekMiesiace(ostatni);
      odc.ageFrom = odc.ageFromM / 12;
      odc.ageTo = odc.ageToM / 12;
      odc.doseUnit = ostatni && ostatni.doseUnit || pierwszy && pierwszy.doseUnit || null;
      var dawki = pkt.map(function (p) { return parseFloat(p.dose); }).filter(function (d) { return isFinite(d); });
      odc.doseMin = dawki.length ? Math.min.apply(null, dawki) : null;
      odc.doseMax = dawki.length ? Math.max.apply(null, dawki) : null;
      odc.gainCm = null;
      odc.tempo = null;
      odc.tempoOknoMies = null;
      odc.tempoKrotki = false;
      odc.deltaHsds = null;
      var wzrostOd = pierwszy && pierwszy.height != null ? parseFloat(pierwszy.height) : NaN;
      var wzrostDo = ostatni && ostatni.height != null ? parseFloat(ostatni.height) : NaN;
      if (pkt.length >= 2 && isFinite(wzrostOd) && isFinite(wzrostDo)) {
        odc.gainCm = wzrostDo - wzrostOd;
        /* Tempo odcinka liczy VildaTempoWzrastania.odcinek() (P-TEMPO). */
        var tempo = w && w.VildaTempoWzrastania && typeof w.VildaTempoWzrastania.odcinek == 'function'
          ? w.VildaTempoWzrastania.odcinek(
              { ageMonths: odc.ageFromM, height: wzrostOd, dateISO: pierwszy.dateISO, uid: pierwszy.measurementUid },
              { ageMonths: odc.ageToM, height: wzrostDo, dateISO: ostatni.dateISO, uid: ostatni.measurementUid })
          : null;
        if (tempo && tempo.cmPerYear != null) {
          odc.tempo = tempo.cmPerYear;
          odc.tempoOknoMies = tempo.gapM;
          if (tempo.gapDays != null) {
            odc.tempoOknoDni = tempo.gapDays;
            odc.tempoOpisPary = w.VildaTempoWzrastania.opisPary(tempo);
          }
          odc.tempoKrotki = !!tempo.krotki;
        }
        var hsdsOd = hsdsById[String(pierwszy.id)];
        var hsdsDo = hsdsById[String(ostatni.id)];
        if (hsdsOd != null && hsdsDo != null && isFinite(hsdsOd) && isFinite(hsdsDo)) odc.deltaHsds = hsdsDo - hsdsOd;
      }
    });
    return { segments: odcinki, switches: Math.max(0, odcinki.length - 1) };
  }

  /* P-GH-WZNOWIENIE część 2: kursy GH do odcinków (null przy jednym kursie albo bez modułu kursów). Punkty spoza
     kursów (wiek 0) idą na początek pierwszego kursu — jak dotąd na początek listy wg wieku. */
  function kursyOdcinkow(punkty) {
    try {
      var analiza = w && w.VildaTrajectoryAnalysis;
      if (!analiza || typeof analiza.ghKursy != 'function') return null;
      var kursy = analiza.ghKursy(punkty);
      if (!Array.isArray(kursy) || kursy.length < 2) return null;
      var wKursie = [];
      kursy.forEach(function (k) {
        k.punkty.forEach(function (p) { wKursie.push(p); });
      });
      var poza = punkty.filter(function (p) { return wKursie.indexOf(p) < 0; });
      poza.sort(function (a, b) { return wiekMiesiace(a) - wiekMiesiace(b); });
      return kursy.map(function (k, i) {
        return { numer: k.numer, punkty: i === 0 ? poza.concat(k.punkty) : k.punkty.slice() };
      });
    } catch (_) {
      return null;
    }
  }

  /* Odcinki każdego kursu osobno (punkty w kolejności kursu); odcinek niesie numer kursu (kurs); zmiany preparatu
     tylko w obrębie kursu. */
  function odcinkiKursow(kursy, hsdsById) {
    var odcinki = [];
    var zmiany = 0;
    kursy.forEach(function (k) {
      var wynik = odcinkiPunktow(k.punkty, hsdsById);
      wynik.segments.forEach(function (odc) {
        odc.kurs = k.numer;
        odcinki.push(odc);
      });
      zmiany += wynik.switches;
    });
    return { segments: odcinki, switches: zmiany };
  }

  // Czy w punktach leczenia występują co najmniej dwa różne preparaty (pełna nazwa).
  function ghHasDrugSwitch(points) {
    var leki = {};
    (Array.isArray(points) ? points : []).forEach(function (p) {
      if (czyPunktLeczenia(p) && p.drug) {
        var lek = String(p.drug).trim();
        if (lek) leki[lek] = 1;
      }
    });
    return Object.keys(leki).length >= 2;
  }

  var api = {
    ghRecommendedDose: ghRecommendedDose,
    ghDosePercent: ghDosePercent,
    ghSegmentByDrug: ghSegmentByDrug,
    ghHasDrugSwitch: ghHasDrugSwitch,
    ghDrugBrand: ghDrugBrand
  };
  try { Object.freeze(api); } catch (_) { /* środowisko bez freeze — API i tak działa */ }
  if (w) w.VildaGhSegments = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : typeof globalThis !== 'undefined' ? globalThis : this);
