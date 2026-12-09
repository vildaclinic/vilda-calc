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
 * kursu, który ma wzrost i jest oddalony o co najmniej 6 mies. Punkty mają wiek w pełnych miesiącach, więc 6 mies. to
 * zawsze co najmniej 181 dni, a 5 mies. najwyżej 153 — próg 180 dni programu B.64 to tu 6 mies. Bez takiego punktu
 * wiersz nie ma tempa (także w tabeli), a `tempoBrakOdstepMies` podaje odstęp do najbliższego wcześniejszego pomiaru
 * („odstęp 4 mies. — tempo od 6 mies.”). Tempo z krótkiego odstępu (dawne „krótki odstęp”) nie powstaje.
 * DocPro liczy tempo między kolejnymi punktami; przy wizytach co co najmniej 6 mies. oba sposoby dają ten sam wynik
 * (test różnicowy tests/unit/gh-wskazniki.test.mjs), przy nieregularnych różnią się tylko wiersze tempa.
 * Samo tempo liczy wyłącznie VildaTempoWzrastania.odcinek() (P-TEMPO).
 *
 * KOLOR KAFLA TEMPA (decyzja 12 i 12a): granice 2 i 3 cm/rok na liczbie widocznej, czyli tempie zaokrąglonym do 0,1
 * tak jak w zapisie „5,0” (toFixed(1)): poniżej 2,0 — `danger` (czerwony), od 2,0 do 3,0 włącznie — `warning`
 * (bursztynowy), powyżej 3,0 — `primary` (turkusowy); bez tempa — null (szary). Nazwy to tokeny kolorów wyników
 * aplikacji (style.css: --danger, --warning, --primary).
 */
(function (w) {
  'use strict';

  var VERSION = '1';
  var P = {
    TEMPO_MIN_MIES: 6, // decyzja 12b: tempo tylko z odstępu ≥ 180 dni (6 pełnych miesięcy wieku punktu)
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
    // Array.prototype.sort jest stabilny: przy równym wieku zostaje kolejność listy (jak w monitorze).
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

  // ── Tempo (decyzja 12b) ──

  /* Tempo punktu `grupa[i]`: od niego wstecz do najbliższego wcześniejszego punktu grupy ze wzrostem, oddalonego
   * o co najmniej P.TEMPO_MIN_MIES. Zwraca { cmPerYear, gapM, odPunktu } albo { cmPerYear: null, brakOdstepMies }. */
  function tempoPunktu(grupa, i, odcinek) {
    var pt = grupa[i];
    var h = wzrost(pt);
    var brak = { cmPerYear: null, gapM: null, odPunktu: null, brakOdstepMies: null };
    if (h === null || typeof odcinek !== 'function') return brak;
    var m = wiekMies(pt);
    var najblizszy = null;
    for (var j = i - 1; j >= 0; j--) {
      var q = grupa[j];
      var hq = wzrost(q);
      if (hq === null) continue;
      var odstep = m - wiekMies(q);
      if (odstep > 0 && najblizszy === null) najblizszy = odstep;
      if (odstep >= P.TEMPO_MIN_MIES) {
        var o = odcinek({ ageMonths: wiekMies(q), height: hq }, { ageMonths: m, height: h });
        if (o && o.cmPerYear != null) return { cmPerYear: o.cmPerYear, gapM: o.gapM, odPunktu: q, brakOdstepMies: null };
        return brak;
      }
    }
    brak.brakOdstepMies = najblizszy;
    return brak;
  }

  // ── Wskaźniki ──

  /* Wskaźniki wszystkich punktów.
   *   opcje.punkty  — punkty GH (jak window.ghTherapyPoints), dowolna kolejność;
   *   opcje.hsds    — function (wzrostCm, wiekLat) → hSDS albo null (monitor: calcPercentileStats(..., {wiekMies:null}));
   *   opcje.mpSds   — SDS wzrostu docelowego (mpSDS) albo null;
   *   opcje.ghKursy — reguła kursów (domyślnie VildaTrajectoryAnalysis.ghKursy);
   *   opcje.odcinek — tempo odcinka (domyślnie VildaTempoWzrastania.odcinek).
   * Wynik: { wiele, kursy, wiersze } — wiersze w kolejności monitora (kursami, w kursie wg wieku). */
  function policz(opcje) {
    var o = opcje || {};
    var hsdsFn = typeof o.hsds === 'function' ? o.hsds : null;
    var mpSds = typeof o.mpSds === 'number' && isFinite(o.mpSds) ? o.mpSds : null;
    var tr = w.VildaTrajectoryAnalysis;
    var ghKursy = typeof o.ghKursy === 'function' ? o.ghKursy : tr && typeof tr.ghKursy === 'function' ? tr.ghKursy : null;
    var tq = w.VildaTempoWzrastania;
    var odcinek = typeof o.odcinek === 'function' ? o.odcinek : tq && typeof tq.odcinek === 'function' ? tq.odcinek : null;

    var pts = punktyPosortowane(o.punkty);
    var podzial = grupyKursow(pts, ghKursy);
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
        var t = tempoPunktu(grupa, i, odcinek);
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
    tempoPunktu: tempoPunktu,
    policz: policz,
    biezacyKurs: biezacyKurs,
    ostatni: ostatni,
    tempoWidoczne: tempoWidoczne,
    kolorTempa: kolorTempa,
    hsdsZRdzenia: hsdsZRdzenia
  };
})(typeof window !== 'undefined' ? window : globalThis);
