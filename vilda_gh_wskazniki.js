/* vilda_gh_wskazniki.js — wskaźniki punktów leczenia hormonem wzrostu (GH/IGF-1) dla Karty pacjenta.
 *
 * P-GH-DO-KARTY, etap 4c, PR 4c-1 (decyzje właściciela 2026-12-09, makieta etapu 4c; docs/GH_DO_KARTY_PLAN.md,
 * „4c — tabela i wskaźniki”). Czytelny moduł bez DOM: dla każdego punktu kursu liczy hSDS, tempo wzrastania,
 * hSDS − mpSDS oraz ich zmiany od włączenia i od poprzedniego punktu. W 4c-1 nikt go jeszcze nie woła — tabela,
 * kafle i zdanie B.64 w Karcie przechodzą na niego w 4c-2 (P-GH-WSKAZNIKI w docs/clinical/ALGORITHMS.md).
 *
 * Skąd liczby: 1:1 z computeTherapyMetrics() monitora DocPro (gh_therapy_monitor.js) — ta sama kolejność punktów,
 * te same kursy (VildaTrajectoryAnalysis.ghKursy, z punktami spoza kursów przypisanymi jak w monitorze), te same bazy
 * „od włączenia” i „od poprzedniego”. Decyzja 7: liczby te same co w DocPro, z jednym wyjątkiem — tempem (12b).
 *
 * TEMPO (decyzja 12b, wariant A): dla każdego punktu od niego wstecz do najbliższego wcześniejszego punktu tego samego
 * kursu z pomiarem wzrostu co najmniej 180 dni wcześniej (przy braku dnia: 6 miesięcy wg wieku).
 * DocPro korzysta z tego samego okresu w ocenie B.64. W tabeli opisuje odcinki między kolejnymi wizytami.
 * Wyboru oraz obliczeń dokonuje VildaTempoWzrastania.ostatniOdcinek() (P-TEMPO).
 *
 * KOLOR KAFLA TEMPA (decyzja 12 i 12a): granice 2 i 3 cm/rok na liczbie widocznej, czyli tempie zaokrąglonym do 0,1
 * tak jak w zapisie „5,0” (toFixed(1)): poniżej 2,0 — `danger` (czerwony), od 2,0 do 3,0 włącznie — `warning`
 * (bursztynowy), powyżej 3,0 — `primary` (turkusowy); bez tempa — null (szary). Nazwy to tokeny kolorów wyników
 * aplikacji (style.css: --danger, --warning, --primary).
 */
(function (w) {
  'use strict';

  var VERSION = '3';
  var P = {
    TEMPO_MIN_MIES: 6, // wyłącznie dla wieku bez dokładnej pary dat
    TEMPO_MIN_DNI: 180, // odstęp monitorowania B.64
    TEMPO_DOLNY: 2, // decyzja 12: poniżej — czerwony (próg programu B.64)
    TEMPO_GORNY: 3 // decyzja 12: do 3,0 włącznie — bursztynowy, powyżej — turkusowy
  };

  // ── Pomocnicze ──

  /* Wiek punktu w miesiącach — dokładnie jak monitor DocPro: (ageYears || 0) * 12 + (ageMonths || 0). */
  function wiekMies(pt) {
    return (pt.ageYears || 0) * 12 + (pt.ageMonths || 0);
  }

  /* Wzrost punktu, gdy jest liczbą skończoną (warunek monitora: height != null && isFinite(height)). */
  function wzrost(pt) {
    var h = pt ? pt.height : null;
    return h != null && isFinite(h) ? h : null;
  }

  function roznica(a, b) {
    return a !== null && b !== null ? a - b : null;
  }

  function punktyPosortowane(punkty) {
    var pts = (Array.isArray(punkty) ? punkty : []).filter(function (p) {
      return Object(p) === p;
    });
    // Najpierw porządek wg wieku do podziału na kursy, jak w monitorze.
    return pts.slice().sort(function (a, b) {
      return wiekMies(a) - wiekMies(b);
    });
  }

  // ── Kursy ──

  /* Grupy punktów wg kursów — ta sama reguła co ghKursyMonitora() + ghGrupyKursow() monitora DocPro.
   * `ghKursy` to VildaTrajectoryAnalysis.ghKursy (albo jej odpowiednik w teście). Punkt spoza kursów trafia do kursu,
   * w którym stoi wg wieku. Przy jednym kursie (albo bez reguły kursów) jedna grupa w kolejności wieku. */
  function grupyKursow(pts, ghKursy) {
    var kursy = null;
    if (typeof ghKursy === 'function') {
      try {
        kursy = ghKursy(pts);
      } catch (e) {
        kursy = null;
      }
    }
    if (!Array.isArray(kursy) || kursy.length <= 1) {
      return { wiele: false, kursy: Array.isArray(kursy) ? kursy : [], grupy: [{ kurs: kursy && kursy[0] ? kursy[0] : null, punkty: pts.slice() }] };
    }
    var kursPunktu = new Map();
    kursy.forEach(function (k) {
      k.punkty.forEach(function (p) {
        kursPunktu.set(p, k);
      });
    });
    var poza = pts
      .map(function (p, j) {
        return { p: p, j: j, m: wiekMies(p) };
      })
      .filter(function (x) {
        return !kursPunktu.has(x.p);
      })
      .sort(function (a, b) {
        return a.m - b.m || a.j - b.j;
      });
    var wiersze = [];
    var z = 0;
    var biezacy = kursy[0] || null;
    kursy.forEach(function (k) {
      k.punkty.forEach(function (p) {
        for (; z < poza.length && poza[z].m < wiekMies(p); z++) wiersze.push({ p: poza[z].p, kurs: biezacy });
        biezacy = k;
        wiersze.push({ p: p, kurs: k });
      });
    });
    for (; z < poza.length; z++) wiersze.push({ p: poza[z].p, kurs: biezacy });
    var grupy = [];
    wiersze.forEach(function (r) {
      var ost = grupy.length ? grupy[grupy.length - 1] : null;
      if (!ost || ost.kurs !== r.kurs) {
        ost = { kurs: r.kurs, punkty: [] };
        grupy.push(ost);
      }
      ost.punkty.push(r.p);
    });
    return { wiele: true, kursy: kursy, grupy: grupy };
  }

  // Starsze listy GH mogą zawierać kilka punktów w tym samym miesiącu życia.
  // Rozstrzygamy ich kolejność dopiero wewnątrz kursu, bez przesuwania granicy wznowienia.
  function porownajPunktyKursu(a, b) {
    var wiek = wiekMies(a) - wiekMies(b);
    if (wiek) return wiek;
    var T = w.VildaTempoWzrastania;
    if (!T) return 0;
    // Grupowanie porządkuje tabelę. Brak dnia nadal wyklucza automatyczny wybór przy remisie.
    if (!a.dateISO || !b.dateISO) return Number(!!a.dateISO) - Number(!!b.dateISO);
    return T.porownaj(a, b);
  }

  function podzialKursow(pts, regula) {
    var tr = w.VildaTrajectoryAnalysis;
    var podzial = grupyKursow(pts, typeof regula === 'function' ? regula : tr && tr.ghKursy);
    podzial.grupy.forEach(function (g) { g.punkty.sort(porownajPunktyKursu); });
    return podzial;
  }

  // ── Tempo (decyzja 12b) ──

  // UID dotyczy pomiaru, nie wizyty ani daty zapisu punktu terapii.
  function pomiar(pt, i) {
    return { ageMonths: wiekMies(pt), height: wzrost(pt), dateISO: pt.dateISO,
      uid: pt.measurementUid || (pt.id != null ? 'gh:' + pt.id : 'wiersz:' + i) };
  }

  // Krótki odcinek pozwala wyjaśnić brak oceny w obu widokach.
  function oknoMonitorowania(grupa, i) {
    var T = w.VildaTempoWzrastania;
    if (!grupa[i] || !T || typeof T.ostatniOdcinek !== 'function') return null;
    var koniec = pomiar(grupa[i], i);
    var poprzednie = grupa.slice(0, i);
    // Nawet przy niedostępnej regule podziału nie oceniaj przerwy w leczeniu.
    // Kolejność wpisów nie rozstrzyga też remisu dwóch końcowych pomiarów.
    if (poprzednie.some(function (pt) { return pt.type === 'end'; })) return null;
    var pomiary = poprzednie.map(pomiar);
    if (pomiary.some(function (p) {
      var odstep = p.height > 0 && T.odstep(p, koniec);
      return odstep && odstep.gapM === 0;
    })) return null;
    return T.ostatniOdcinek(pomiary, koniec, {
      minDni: P.TEMPO_MIN_DNI, minMies: P.TEMPO_MIN_MIES, krotki: true
    });
  }

  // DocPro potrzebuje wyłącznie ostatniego okresu z Karty, bez przeliczania hSDS i całej tabeli.
  // Jak w Kw_policz, wpisy bez rodzaju punktu leczenia nie należą do wskaźników GH.
  function oknoBiezacegoKursu(punkty) {
    var pts = punktyPosortowane(punkty).filter(function (p) {
      return p.type === 'start' || p.type === 'continue' || p.type === 'end';
    });
    if (pts.length < 2) return null;
    var grupy = podzialKursow(pts).grupy;
    var grupa = grupy[grupy.length - 1].punkty;
    return oknoMonitorowania(grupa, grupa.length - 1);
  }

  function tempoPunktu(grupa, i) {
    var t = oknoMonitorowania(grupa, i);
    var wynik = { cmPerYear: null, gapM: null, gapDays: null, odPunktu: null,
      brakOdstepMies: null, brakOdstepDni: null, opisPary: null };
    if (!t || t.cmPerYear == null) return wynik;
    wynik.opisPary = w.VildaTempoWzrastania.opisPary(t);
    if (t.krotki) {
      wynik.brakOdstepMies = t.gapM;
      wynik.brakOdstepDni = t.gapDays;
      return wynik;
    }
    wynik.cmPerYear = t.cmPerYear;
    wynik.gapM = t.gapM;
    wynik.gapDays = t.gapDays;
    wynik.odPunktu = grupa.slice(0, i).find(function (pt, idx) {
      return pomiar(pt, idx).uid === t.para.od.uid;
    });
    return wynik;
  }

  // ── Wskaźniki ──

  /* Wskaźniki wszystkich punktów.
   *   opcje.punkty  — punkty GH (jak window.ghTherapyPoints), dowolna kolejność;
   *   opcje.hsds    — function (wzrostCm, wiekLat) → hSDS albo null (monitor: calcPercentileStats(..., {wiekMies:null}));
   *   opcje.mpSds   — SDS wzrostu docelowego (mpSDS) albo null;
   *   opcje.ghKursy — reguła kursów (domyślnie VildaTrajectoryAnalysis.ghKursy);
   * Wynik: { wiele, kursy, wiersze } — wiersze w kolejności monitora (kursami, w kursie wg wieku). */
  function policz(opcje) {
    var o = opcje || {};
    var hsdsFn = typeof o.hsds === 'function' ? o.hsds : null;
    var mpSds = typeof o.mpSds === 'number' && isFinite(o.mpSds) ? o.mpSds : null;
    var pts = punktyPosortowane(o.punkty);
    var podzial = podzialKursow(pts, o.ghKursy);
    var wiersze = [];
    if (!pts.length) return { wiele: false, kursy: podzial.kursy, wiersze: wiersze };

    function hsdsPunktu(pt) {
      var h = wzrost(pt);
      if (h === null || !hsdsFn) return null;
      var v = hsdsFn(h, wiekMies(pt) / 12);
      return typeof v === 'number' ? v : null;
    }

    podzial.grupy.forEach(function (g) {
      var grupa = g.punkty;
      var numer = podzial.wiele && g.kurs ? g.kurs.numer : null;
      // Bazy „od włączenia” jak w monitorze: hSDS punktu Włączenia kursu, a bez niego (albo bez hSDS) — pierwszy hSDS
      // kursu; tempo — pierwsze tempo kursu; hSDS − mpSDS — z hSDS Włączenia, a bez niego pierwsza różnica kursu.
      var baseHsds = null;
      var baseTempo = null;
      var baseRoznica = null;
      var start = grupa.find(function (p) {
        return p && p.type === 'start';
      });
      if (start) {
        var hs = hsdsPunktu(start);
        if (hs !== null && isFinite(hs)) {
          baseHsds = hs;
          if (mpSds !== null) baseRoznica = hs - mpSds;
        }
      }
      var prevHsds = null;
      var prevTempo = null;
      var prevRoznica = null;
      grupa.forEach(function (pt, i) {
        var hsds = hsdsPunktu(pt);
        var t = tempoPunktu(grupa, i);
        var tempo = t.cmPerYear;
        if (baseHsds === null && hsds !== null) baseHsds = hsds;
        if (baseTempo === null && tempo !== null) baseTempo = tempo;
        var rozn = hsds !== null && mpSds !== null ? hsds - mpSds : null;
        if (baseRoznica === null && rozn !== null) baseRoznica = rozn;
        wiersze.push({
          id: pt.id,
          punkt: pt,
          wiekMies: wiekMies(pt),
          kurs: numer,
          hsds: hsds,
          hsdsOdWlaczenia: roznica(hsds, baseHsds),
          hsdsOdPoprzedniego: roznica(hsds, prevHsds),
          tempo: tempo,
          tempoZMies: t.gapM,
          tempoZDni: t.gapDays,
          tempoOpisPary: t.opisPary,
          tempoBrakOdstepDni: t.brakOdstepDni,
          tempoOdId: t.odPunktu ? t.odPunktu.id : null,
          tempoBrakOdstepMies: t.brakOdstepMies,
          tempoOdWlaczenia: roznica(tempo, baseTempo),
          tempoOdPoprzedniego: roznica(tempo, prevTempo),
          roznicaMp: rozn,
          roznicaMpOdWlaczenia: roznica(rozn, baseRoznica),
          roznicaMpOdPoprzedniego: roznica(rozn, prevRoznica)
        });
        if (hsds !== null) prevHsds = hsds;
        if (tempo !== null) prevTempo = tempo;
        if (rozn !== null) prevRoznica = rozn;
      });
    });
    return { wiele: podzial.wiele, kursy: podzial.kursy, wiersze: wiersze };
  }

  /* Wiersze bieżącego (ostatniego) kursu — przy jednym kursie wszystkie (jak B.64 w monitorze). */
  function biezacyKurs(wynik) {
    var wiersze = wynik && Array.isArray(wynik.wiersze) ? wynik.wiersze : [];
    if (!wynik || !wynik.wiele) return wiersze.slice();
    var ost = -Infinity;
    wiersze.forEach(function (r) {
      if (r.kurs != null && r.kurs > ost) ost = r.kurs;
    });
    return wiersze.filter(function (r) {
      return r.kurs === ost;
    });
  }

  /* Ostatni punkt bieżącego kursu — źródło kafla tempa, wiersza „ta wizyta” i zdania B.64 (decyzja 12b). */
  function ostatni(wynik) {
    var b = biezacyKurs(wynik);
    return b.length ? b[b.length - 1] : null;
  }

  // ── Kolor kafla tempa (decyzja 12 i 12a) ──

  /* Liczba widoczna: tempo zaokrąglone do 0,1 tak jak w zapisie „5,0” (toFixed(1)). */
  function tempoWidoczne(v) {
    return typeof v === 'number' && isFinite(v) ? Number(v.toFixed(1)) : null;
  }

  function kolorTempa(v) {
    var r = tempoWidoczne(v);
    if (r === null) return null;
    if (r < P.TEMPO_DOLNY) return 'danger';
    if (r <= P.TEMPO_GORNY) return 'warning';
    return 'primary';
  }

  // ── hSDS jak w monitorze ──

  /* Funkcja hSDS taka jak w monitorze DocPro: rdzeń centyli z wiekiem w pełnych miesiącach podanym jawnie
   * ({wiekMies:null}, P-WIEK-POMIARU-2). `calc` domyślnie window.calcPercentileStats. */
  function hsdsZRdzenia(plec, calc) {
    var f = typeof calc === 'function' ? calc : typeof w.calcPercentileStats === 'function' ? w.calcPercentileStats : null;
    if (!f) return null;
    return function (wzrostCm, wiekLat) {
      var s = f(wzrostCm, plec || 'M', wiekLat, 'HT', { wiekMies: null });
      return s && typeof s.sd === 'number' ? s.sd : null;
    };
  }

  w.VildaGhWskazniki = {
    version: VERSION,
    P: P,
    wiekMies: wiekMies,
    grupyKursow: grupyKursow,
    porownajPunktyKursu: porownajPunktyKursu,
    oknoBiezacegoKursu: oknoBiezacegoKursu,
    tempoPunktu: tempoPunktu,
    policz: policz,
    biezacyKurs: biezacyKurs,
    ostatni: ostatni,
    tempoWidoczne: tempoWidoczne,
    kolorTempa: kolorTempa,
    hsdsZRdzenia: hsdsZRdzenia
  };
})(typeof window !== 'undefined' ? window : globalThis);
