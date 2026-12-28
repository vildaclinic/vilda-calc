/* vilda_tempo_wzrastania.js — JEDYNE miejsce, w którym aplikacja liczy tempo wzrastania.
 *
 * P-TEMPO (audyt 2026-09-15, decyzja właściciela: „maksymalnie zunifikować te obliczenia").
 * Audyt znalazł czternaście niezależnych fragmentów kodu liczących tempo, z różnymi oknami,
 * progami i etykietami. Od teraz: ten moduł liczy, reszta aplikacji czyta i formatuje.
 *
 * Czytelny moduł (nie-minified) wg AGENTS.md §2, bez zależności od DOM. Etap 1 przenosi tu
 * logikę z trzech kopii (karta zaawansowana, karta podstawowa, analiza trajektorii) BEZ zmiany
 * wyników: dobór pary pomiarów, wzór, hierarchia norm i poziomy alarmowe są 1:1 z kodu sprzed
 * przeniesienia. Jedyna zmiana treści to napis normy poniżej 2 lat, który od teraz podaje ten
 * sam próg, przy którym pada alarm (decyzja właściciela 2026-09-15, patrz PROGI_WIEKOWE).
 *
 * TRZY POJĘCIA — i tylko pierwsze wolno porównywać z normą:
 *   roczne          — dzisiejszy pomiar wobec punktu historii oddalonego o 6–15 mies.
 *                     (preferowany najbliższy 12 mies. z okna 9–15; gdy takiego nie ma, ostatni
 *                     punkt ≥ 6 mies. wstecz, o ile leży nie dalej niż 15 mies.);
 *   ostatni-odcinek — dzisiejszy pomiar wobec ostatniego punktu ≥ 6 mies. wstecz, bez górnej
 *                     granicy odstępu; liczba opisowa, nigdy nie porównywana z normą;
 *   odcinek         — tempo między dwoma dowolnymi punktami (wiersze historii, PDF, monitor GH),
 *                     z flagą `krotki` poniżej 6 mies.
 *
 * P-TEMPO-DATY (2026-12-18). Przy dwóch pewnych dniach pomiaru stosujemy
 * (h2 − h1) × 365,25 / dni. Przy samym wieku zostaje (h2 − h1) / ((m2 − m1) / 12).
 * Długość miesiąca kalendarzowego wpływa na dobór okna, nigdy na przelicznik roku.
 *
 * Normy tempa (bez zmiany wartości względem app.js sprzed przeniesienia):
 *   < 10 lat — drabinka wiekowa PROGI_WIEKOWE (poziom alarmowy);
 *   ≥ 10 lat — hierarchia okołopokwitaniowa: Tanner → wiek kostny → reguła generyczna,
 *              próg 4 cm/rok (Tanner & Whitehouse, Arch Dis Child 1976;51:170-9, PMID 952550,
 *              doi:10.1136/adc.51.3.170; Tanner & Davies, J Pediatr 1985;107:317-29,
 *              PMID 3875704, doi:10.1016/s0022-3476(85)80501-1; akceptacja właściciela 2026-08-08).
 *   SDS tempa liczy osobny silnik VildaHeightVelocity (DONALD/Kelly/KOWD) na WIEKU ŚRODKA
 *   przedziału — dlatego model niesie `wiekSrodekMies`.
 */
(function (w) {
  'use strict';

  var VERSION = '2';

  var P = {
    ROCZNE_MIN_M: 6,          // najkrótszy odstęp, przy którym tempo wolno porównać z normą
    ROCZNE_OKNO_MIN_M: 9,     // preferowane okno roczne: 9–15 mies., najbliżej 12
    ROCZNE_OKNO_MAX_M: 15,
    ROCZNE_CEL_M: 12,
    ODCINEK_MIN_M: 6,         // krótszy odstęp = flaga `krotki` (annualizacja niestabilna)
    // ── Ocena tempa ≥ 10 r.ż. (parametry kliniczne, akceptacja właściciela 2026-08-08) ──
    PUB_VELO_MIN: 4,          // cm/rok — próg okołopokwitaniowy
    PUB_AGE_MIN_M: 120,       // od 10 lat (poniżej działa drabinka wiekowa)
    PUB_AGE_MAX_F_M: 156,     // dziewczęta: okno generyczne do 13 lat
    PUB_AGE_MAX_M_M: 180,     // chłopcy: okno generyczne do 15 lat
    BONE_AGE_FRESH_M: 12      // badanie użyte tylko przy znanym czasie, maksymalnie 12 mies. temu
  };

  /* Drabinka wiekowa < 10 lat. `prog` to wartość, przy której pada alarm; `etykieta` opisuje
   * dokładnie tę regułę. Do 2026-09-15 napis mówił „≥23 cm/rok (tolerancja ±2 cm)", a alarm padał
   * przy 21 — lekarz widział inną regułę niż ta, która zadziałała. Wartości progów bez zmian. */
  var PROGI_WIEKOWE = [
    { doLat: 1, prog: 21, etykieta: '≥21 cm/rok, norma 23 cm/rok z tolerancją 2 cm' },
    { doLat: 2, prog: 9, etykieta: '≥9 cm/rok, norma 10 cm/rok z tolerancją 1 cm' },
    { doLat: 3, prog: 7, etykieta: '≥7 cm/rok' },
    { doLat: 5, prog: 6, etykieta: '≥6 cm/rok' },
    { doLat: 10, prog: 5, etykieta: '≥5 cm/rok' }
  ];

  // ── Pomocnicze ──

  function num(x) {
    var v = typeof x === 'string' ? parseFloat(x.replace(',', '.')) : x;
    return typeof v === 'number' && isFinite(v) ? v : null;
  }

  function sexMK(s) {
    return String(s == null ? '' : s).trim().toUpperCase() === 'M' ? 'M' : 'K';
  }

  function fmt1(v) {
    return typeof v === 'number' && isFinite(v) ? v.toFixed(1).replace('.', ',') : '—';
  }

  function fmtAgeM(mo) {
    mo = Math.round(mo);
    var y = Math.floor(mo / 12), r = mo % 12;
    var yd = y % 10, ys100 = y % 100;
    var ys = y ? y + (y === 1 ? ' rok'
      : (yd >= 2 && yd <= 4 && !(ys100 >= 12 && ys100 <= 14) ? ' lata' : ' lat')) : '';
    var rs = r ? r + ' mies.' : '';
    return ys && rs ? ys + ' ' + rs : (ys || rs || '0 mies.');
  }

  // Źródłem dnia jest wyłącznie badanie. Nigdy konsultacja, zapis ani czas synchronizacji.
  function dzien(p) {
    var iso = p && (p.dateISO || p.measuredAtISO);
    if (!iso) return null;
    if (typeof iso !== 'string' || !/^[1-9]\d{3}-\d\d-\d\d$/.test(iso)) return false;
    var midnight = iso + 'T00:00:00.000Z';
    var utc = Date.parse(midnight);
    return Number.isFinite(utc) && new Date(utc).toISOString() === midnight ? iso : false;
  }

  function wiek(p) {
    if (!p) return null;
    var m = num(p.ageMonths), years = num(p.ageYears);
    return m == null && years != null ? Math.round(years * 12) : m;
  }

  function punkt(p) {
    if (!p || typeof p !== 'object') return null;
    var age = wiek(p), height = num(p.height), day = dzien(p);
    if (day === false || !(height > 0) || (age == null && !day) || age < 0) return null;
    var result = { ageMonths: age, height: height };
    if (day) result.dateISO = day;
    if (typeof p.uid === 'string' && p.uid.trim()) result.uid = p.uid;
    else if (typeof p.measurementUid === 'string' && p.measurementUid.trim()) result.uid = p.measurementUid;
    else if (p.ghId) result.uid = 'gh-' + p.ghId;
    return result;
  }

  // Ta sama pożyczka dnia co w VildaDobAge.ageFromDobISO. Gdy w miesiącu
  // brakuje dnia 29/30/31, granica wypada 1. dnia kolejnego miesiąca.
  function miesiaceOdDaty(a, b) {
    var start = new Date(a), end = new Date(b), day = start.getUTCDate();
    var year = end.getUTCFullYear(), month = end.getUTCMonth();
    if (end.getUTCDate() < day) month--;
    var full = (year - start.getUTCFullYear()) * 12 + month - start.getUTCMonth();
    function granica(m) {
      return Math.min(Date.UTC(year, m, day), Date.UTC(year, m + 1, 1));
    }
    var lower = granica(month);
    return full + (end.getTime() - lower) / (granica(month + 1) - lower);
  }

  // 0 oznacza również brak rozstrzygającej kolejności. Kolejność na ekranie
  // lub identyfikator nie stanowią dowodu kolejności badań.
  function porownaj(a, b) {
    var start = dzien(a), end = dzien(b);
    if (start === false || end === false) return 0;
    if (start && end) return start < end ? -1 : start > end ? 1 : 0;
    var ma = wiek(a), mb = wiek(b);
    return ma == null || mb == null ? 0 : Math.sign(ma - mb);
  }

  function uporzadkuj(punkty) {
    return (Array.isArray(punkty) ? punkty.slice() : []).sort(function (a, b) {
      // Rozdzielenie podgrup w tym samym miesiącu zapewnia spójny porządek
      // sortowania. Przy wyborze pary obowiązuje wyłącznie porownaj().
      return porownaj(a, b) || Number(!!dzien(a)) - Number(!!dzien(b));
    });
  }

  function odstep(a, b) {
    var start = dzien(a), end = dzien(b);
    if (start === false || end === false) return null;
    if (start && end) {
      var days = (Date.parse(end) - Date.parse(start)) / 86400000;
      return { metoda: 'dni', gapDays: days, gapM: miesiaceOdDaty(start, end) };
    }
    var ma = wiek(a), mb = wiek(b);
    if (ma == null || mb == null || ma < 0 || mb < 0) return null;
    return { metoda: 'wiek', gapDays: null, gapM: mb - ma };
  }

  /* Niskopoziomowe API zachowuje jawnie przekazany gonadalny numer z dawnych
   * wywołań. Typowany kontekst nigdy nie traktuje P/nieokreślonego rodzaju jako
   * stadium narządów płciowych lub piersi; adapter runtime dostarcza G albo Th. */
  function etapGonadalny(ctx, plec) {
    if (!ctx || ctx.tannerStage == null) return null;
    if (Object.prototype.hasOwnProperty.call(ctx, 'tannerKind')) {
      var code = String(plec == null ? '' : plec).trim().toUpperCase();
      var expected = code === 'M' ? 'G' : code === 'F' || code === 'K' ? 'Th' : null;
      if (!expected || ctx.tannerKind !== expected) return null;
    }
    var t = ctx.tannerStage;
    return typeof t === 'number' && isFinite(t) && Math.floor(t) === t && t >= 1 && t <= 5 ? t : null;
  }

  // ── Wzór ──

  function predkosc(h0, m0, h1, m1) {
    var a = num(h0), b = num(m0), c = num(h1), d = num(m1);
    if (a == null || b == null || c == null || d == null) return null;
    var lata = (d - b) / 12;
    if (lata <= 0) return null;
    var v = (c - a) / lata;
    return isFinite(v) ? v : null;
  }

  // ── Normy ──

  function prog(ageMonths) {
    var m = num(ageMonths);
    if (m == null || m < 0) return null;
    var lat = m / 12;
    for (var i = 0; i < PROGI_WIEKOWE.length; i++) {
      if (lat < PROGI_WIEKOWE[i].doLat) {
        return { threshold: PROGI_WIEKOWE[i].prog, label: PROGI_WIEKOWE[i].etykieta };
      }
    }
    return null;
  }

  function pustaOcena() {
    return {
      threshold: null, slow: false, alarm: false,
      severity: null, basis: null, normLabel: null, note: null,
      aboveNormAge: false
    };
  }

  /* Hierarchia norm — przeniesiona 1:1 z vilda_trajectory_analysis.js (applyVelocityNorms +
   * assessPubertalVelocity). `porownuj` = czy tempo pochodzi z okna rocznego; bez okna norma
   * jest nazywana (basis/normLabel), ale `slow` nigdy nie pada. */
  function ocen(v, targetM, plec, ctx, porownuj) {
    var out = pustaOcena();
    var target = num(targetM);
    if (num(v) == null || target == null) return out;
    var thr = prog(target);
    var ts = etapGonadalny(ctx, plec);
    var typed = !!(ctx && (ctx.tannerKind === 'G' || ctx.tannerKind === 'Th'));
    var label = (typed ? ctx.tannerKind : 'Tanner') + ' ' + ['I', 'II', 'III', 'IV', 'V'][ts - 1];
    if (thr) {
      // < 10 lat: normy wg wieku metrykalnego. Tanner IV–V znosi ocenę także tutaj
      // (GROWTH-VELO-TANNER-U10, zgłoszenie właściciela).
      if (ts === 4 || ts === 5) {
        out.basis = 'tanner45';
        out.note = typed
          ? label + ' — bez automatycznej oceny normy tempa; samo stadium nie potwierdza zakończenia skoku wzrostowego'
          : 'po skoku pokwitaniowym (Tanner ' + (ts === 4 ? 'IV' : 'V')
            + ') — deceleracja fizjologiczna; norma tempa dla wieku ' + fmtAgeM(target)
            + ' nie ma tu zastosowania';
        return out;
      }
      out.threshold = thr;
      out.basis = ts != null ? 'ageTanner' : 'age';
      out.normLabel = thr.label || null;
      out.slow = !!(porownuj && v < thr.threshold);
      out.severity = out.slow ? 'danger' : null;
      out.alarm = out.slow;
      return out;
    }
    if (target / 12 < 10) return out; // brak progu poniżej 1 r.ż. itp. — bez oceny
    // ── ≥ 10 lat: hierarchia wg dostępnych danych (akceptacja właściciela 2026-08-08) ──
    var isM = sexMK(plec) === 'M';
    var genMax = isM ? P.PUB_AGE_MAX_M_M : P.PUB_AGE_MAX_F_M;
    if (ts != null) {
      if (ts === 1) {
        out.basis = 'tanner1';
        out.normLabel = '≥' + P.PUB_VELO_MIN + ' cm/rok przed skokiem (' + label + ')';
        out.slow = !!(porownuj && v < P.PUB_VELO_MIN);
        out.severity = out.slow ? 'danger' : null;
        out.alarm = out.slow;
        return out;
      }
      if (ts === 2 || ts === 3) {
        out.basis = 'tanner23';
        out.normLabel = '≥' + P.PUB_VELO_MIN + ' cm/rok w trakcie pokwitania (' + label + ')';
        out.slow = !!(porownuj && v < P.PUB_VELO_MIN);
        out.severity = out.slow ? 'warn' : null;
        return out;
      }
      out.basis = 'tanner45';
      out.note = typed
        ? label + ' — bez automatycznej oceny normy tempa; samo stadium nie potwierdza zakończenia skoku wzrostowego'
        : 'po skoku pokwitaniowym (Tanner ' + (ts === 4 ? 'IV' : 'V') + ') — deceleracja fizjologiczna';
      return out;
    }
    var ba = ctx && ctx.boneAge ? ctx.boneAge : null;
    var baAt = ba ? num(ba.atAgeMonths) : null;
    var baGap = baAt == null ? null : target - baAt;
    var baFresh = ba && baGap != null && baGap >= 0 && baGap <= P.BONE_AGE_FRESH_M;
    if (ba && !baFresh) {
      out.boneAgeOmittedReason = baGap == null ? 'unknown-time' : baGap < 0 ? 'future-time' : 'stale';
      out.note = 'Wiek kostny pominięty w ocenie normy tempa: ' + (baGap == null
        ? 'nieznany czas oznaczenia'
        : baGap < 0 ? 'wiek oznaczenia późniejszy niż oceniany pomiar'
          : 'oznaczony ' + Math.round(baGap) + ' mies. temu (maksymalnie ' + P.BONE_AGE_FRESH_M + ' mies.)') + '.';
    }
    if (ba && baFresh) {
      var thrBA = prog(ba.baMonths);
      if (thrBA) {
        out.basis = 'boneAge';
        out.normLabel = (thrBA.label || '') + ' — wg wieku kostnego ' + fmtAgeM(ba.baMonths);
        out.slow = !!(porownuj && v < thrBA.threshold);
        out.severity = out.slow ? 'warn' : null;
        return out;
      }
      if (ba.baMonths >= P.PUB_AGE_MIN_M && ba.baMonths <= genMax) {
        out.basis = 'boneAgeGeneric';
        out.normLabel = '≥' + P.PUB_VELO_MIN + ' cm/rok — wg wieku kostnego ' + fmtAgeM(ba.baMonths) + ' (okres okołopokwitaniowy)';
        out.slow = !!(porownuj && v < P.PUB_VELO_MIN);
        out.severity = out.slow ? 'warn' : null;
        return out;
      }
      out.aboveNormAge = true;
      return out;
    }
    if (target <= genMax) {
      out.basis = 'generic';
      out.normLabel = '≥' + P.PUB_VELO_MIN + ' cm/rok (okres okołopokwitaniowy — możliwy późny skok)';
      out.slow = !!(porownuj && v < P.PUB_VELO_MIN);
      out.severity = out.slow ? 'warn' : null;
      return out;
    }
    out.aboveNormAge = true;
    return out;
  }

  // ── Dobór pary ──

  function kandydaci(hist, cur) {
    var rows = [], ids = new Map();
    for (var row of Array.isArray(hist) ? hist : []) {
      var p = punkt(row);
      if (!p || (p.uid && p.uid === cur.uid)) continue;
      var gap = odstep(p, cur);
      // Punkt w tym samym wieku bez daty może być nierozróżnialny
      // z początkiem odcinka. Wykluczamy go z wyboru dopiero poniżej.
      if (!gap || gap.gapM < 0) continue;
      if (p.uid) {
        var old = ids.get(p.uid);
        if (old) {
          if (old.height !== p.height || old.ageMonths !== p.ageMonths || old.dateISO !== p.dateISO) return [];
          continue;
        }
        ids.set(p.uid, p);
      }
      rows.push({ punkt: p, gapM: gap.gapM, gapDays: gap.gapDays });
    }
    return rows;
  }

  function najpozniejszy(rows) {
    if (!rows.length) return null;
    var newest = rows.reduce(function (a, b) { return porownaj(a.punkt, b.punkt) < 0 ? b : a; });
    return rows.every(function (item) {
      return item === newest || porownaj(item.punkt, newest.punkt) < 0;
    }) ? newest : null;
  }

  // Niepewność kolejności dotyczy także wpisu na granicy okresu, gdy
  // z dwóch pomiarów w tym samym wieku tylko jeden ma znany dzień.
  function jednoznaczny(best, all) {
    return best && !all.some(function (r) {
      return r !== best && porownaj(r.punkt, best.punkt) === 0;
    });
  }

  // Zachowujemy publiczne wywołanie z wiekiem. Gdy dostępny jest pomiar
  // końcowy, używamy jego dnia także do kwalifikacji do okna rocznego.
  function wybierzPare(hist, target) {
    var cur = target && typeof target === 'object' ? punkt(target) : { ageMonths: num(target) };
    if (!cur) return null;
    var all = kandydaci(hist, cur);
    var rows = all.filter(function (r) { return r.gapM >= P.ROCZNE_MIN_M; });
    var preferred = rows.filter(function (r) {
      return r.gapM >= P.ROCZNE_OKNO_MIN_M && r.gapM <= P.ROCZNE_OKNO_MAX_M;
    });
    function distance(r) { return Math.abs(r.gapM - P.ROCZNE_CEL_M); }
    var best;
    if (preferred.length) {
      var min = preferred.reduce(function (n, r) { return Math.min(n, distance(r)); }, Infinity);
      best = najpozniejszy(preferred.filter(function (r) { return distance(r) === min; }));
    } else best = najpozniejszy(rows);
    if (!jednoznaczny(best, all)) return null;
    best.rodzaj = best.gapM <= P.ROCZNE_OKNO_MAX_M ? 'roczne' : 'ostatni-odcinek';
    return best;
  }

  /* Model tempa. Kształt pól `cmPerYear/gapM/usedLastYear/wiekSrodekMies/plec/threshold/slow/
   * alarm/severity/basis/normLabel/note/aboveNormAge` jest ZACHOWANY z heightVelocity()
   * trajektorii — konsumenci (podsumowanie, opis pacjenta, epikryza, Karta pacjenta) czytają
   * je bez zmian. Nowe pola: `rodzaj`, `para`, `wersja`. */
  function policz(historia, dzisiaj, plec, ctx) {
    try {
      var cur = punkt(dzisiaj);
      if (!cur || cur.ageMonths == null) return null;
      var para = wybierzPare(historia, cur);
      if (!para) return null;
      var interval = odcinek(para.punkt, cur);
      if (!interval || interval.cmPerYear == null) return null;
      return ocenWartosc(interval.cmPerYear, interval.gapM, cur.ageMonths, plec, ctx, interval);
    } catch (e) {
      return null;
    }
  }

  /* Ocena już policzonej wartości (np. z zapisanego rekordu) tą samą hierarchią. Okno roczne
   * odtwarzane z odstępu: 6–15 mies. — tak samo, jak wybiera je policz(). */
  function ocenWartosc(v, gapM, ageMonths, plec, ctx, interval) {
    var vv = num(v), target = num(ageMonths);
    if (vv == null || target == null) return null;
    var g = num(gapM);
    var roczne = g != null && g >= P.ROCZNE_MIN_M && g <= P.ROCZNE_OKNO_MAX_M;
    var out = {
      wersja: VERSION,
      rodzaj: g == null ? null : (roczne ? 'roczne' : 'ostatni-odcinek'),
      cmPerYear: vv, gapM: g, usedLastYear: roczne,
      wiekSrodekMies: g != null ? target - g / 2 : null,
      plec: sexMK(plec)
    };
    if (interval && interval.para && interval.gapM === g && interval.cmPerYear === vv) {
      out.para = interval.para;
      out.gapDays = interval.gapDays;
      out.metoda = interval.metoda;
      // Normy HV-SDS odnoszą się do wieku w środku odcinka, a nie do
      // różnicy zaokrąglonego wieku i połowy ułamkowej liczby miesięcy.
      var startM = num(interval.para.od.ageMonths);
      if (startM != null) out.wiekSrodekMies = (startM + target) / 2;
    }
    var oc = ocen(vv, target, plec, ctx, roczne);
    for (var k in oc) if (Object.prototype.hasOwnProperty.call(oc, k)) out[k] = oc[k];
    return out;
  }

  // ── Odcinki (wiersze historii, PDF, monitor GH, sejf) ──

  function odcinek(a, b, opcje) {
    var pa = punkt(a), pb = punkt(b);
    if (!pa || !pb) return null;
    var minM = opcje && num(opcje.minMies) != null ? num(opcje.minMies) : P.ODCINEK_MIN_M;
    var gap = odstep(pa, pb);
    if (!gap) return null;
    var error = pa.uid && pa.uid === pb.uid ? 'ten-sam-pomiar'
      : gap.gapM <= 0 ? 'odstep-niedodatni' : null;
    var v = error ? null : gap.gapDays == null
      ? predkosc(pa.height, pa.ageMonths, pb.height, pb.ageMonths)
      : (pb.height - pa.height) * 365.25 / gap.gapDays;
    return Object.assign(gap, { wersja: VERSION, para: { od: pa, do: pb },
      cmPerYear: Number.isFinite(v) ? v : null, krotki: gap.gapM < minM, powod: error });
  }

  // Historia dopuszcza oznaczony krótki odcinek, gdy nie ma dłuższego.
  // Kryterium w dniach (np. B.64) przyjmuje dni wyłącznie przy dwóch datach.
  function ostatniOdcinek(hist, target, opcje) {
    var cur = punkt(target);
    if (!cur) return null;
    var minM = num(opcje && opcje.minMies), minD = num(opcje && opcje.minDni);
    var all = kandydaci(hist, cur);
    var earlier = all.filter(function (r) { return r.gapM > 0; });
    var eligible = earlier.filter(function (r) {
      if (minD != null && r.gapDays != null) return r.gapDays >= minD;
      return r.gapM >= (minM == null ? P.ODCINEK_MIN_M : minM);
    });
    var best = najpozniejszy(!eligible.length && opcje && opcje.krotki ? earlier : eligible);
    if (!jednoznaczny(best, all)) return null;
    var segment = odcinek(best.punkt, cur);
    if (minD != null && segment.gapDays != null) segment.krotki = segment.gapDays < minD;
    return segment;
  }

  // Tabela porównuje sąsiednie wiersze. Brak wzrostu nie pozwala przeskoczyć
  // do starszego wiersza. Remis po którejkolwiek stronie wyklucza automatyczny wybór.
  function odcinekWiersza(pts, index, opcje) {
    if (!Array.isArray(pts) || !Number.isInteger(index) || index < 1 || index >= pts.length) return null;
    var before = pts[index - 1], after = pts[index];
    if (!before || !after || porownaj(before, after) >= 0) return null;
    if (pts.some(function (p, i) {
      return p && i !== index - 1 && i !== index &&
        (porownaj(p, before) === 0 || porownaj(p, after) === 0);
    })) return null;
    var segment = odcinek(before, after, opcje);
    return segment && segment.cmPerYear != null ? segment : null;
  }

  function odcinki(punkty, opcje) {
    var pts = uporzadkuj((Array.isArray(punkty) ? punkty : []).map(punkt).filter(Boolean));
    var out = [];
    for (var i = 1; i < pts.length; i++) {
      var o = odcinekWiersza(pts, i, opcje);
      if (o) out.push(Object.assign({ od: o.para.od, do: o.para.do }, o));
    }
    return out;
  }

  // ── Jedno słownictwo ──

  /* Werdykt w słowach — przeniesiony z velocityAssessment() trajektorii (ten sam tekst
   * widzi lekarz na karcie, w opisie pacjenta i w podsumowaniu). Zwraca {cls, text, short, note}. */
  function ocenaTekstPodstawowa(vel) {
    if (!vel) return null;
    if (vel.slow && vel.severity === 'danger') {
      return { cls: 'bad', text: 'poniżej normy dla wieku' + (vel.normLabel ? ' (' + vel.normLabel + ')' : ''), short: 'poniżej normy dla wieku', note: vel.normLabel ? 'norma ' + vel.normLabel : null };
    }
    if (vel.slow) return { cls: 'warn', text: 'do oceny — ' + (vel.normLabel || 'poniżej progu przesiewowego'), short: 'do oceny', note: vel.normLabel ? 'norma ' + vel.normLabel : 'poniżej progu przesiewowego' };
    if (vel.note) return { cls: 'stable', text: vel.note, short: vel.note, note: null };
    if (vel.basis && vel.usedLastYear) return { cls: 'good', text: 'w normie' + (vel.normLabel ? ' (' + vel.normLabel + ')' : ''), short: 'w normie', note: vel.normLabel ? 'norma ' + vel.normLabel : null };
    if (vel.aboveNormAge) return { cls: 'stable', text: 'poza oknem automatycznej oceny normy tempa', short: 'poza oknem automatycznej oceny normy tempa', note: null };
    if (!vel.usedLastYear) return { cls: 'stable', text: 'odstęp pomiarów poza oknem oceny, bez porównania z normą', short: 'odstęp pomiarów poza oknem oceny, bez porównania z normą', note: null };
    return null;
  }

  // Powód pominięcia badania uzupełnia ocenę opartą na pozostałych danych;
  // nie zastępuje samej normy ani jej werdyktu.
  function ocenaTekst(vel) {
    var podstawowa = vel && vel.boneAgeOmittedReason ? Object.assign({}, vel, { note: null }) : vel;
    var oc = ocenaTekstPodstawowa(podstawowa);
    if (oc && vel && vel.boneAgeOmittedReason && vel.note) {
      oc.text += '; ' + vel.note;
      oc.note = (oc.note ? oc.note + '; ' : '') + vel.note;
    }
    return oc;
  }

  /* Odstęp zawsze w miesiącach — naturalna jednostka między wizytami. */
  function odstepTekst(gapM) {
    var g = num(gapM);
    if (g == null || g <= 0) return '';
    if (g < 1) return 'z okresu poniżej 1 mies.';
    var m = Math.round(g);
    if (m === P.ROCZNE_MIN_M && g < m) return 'z okresu poniżej ' + m + ' mies.';
    if (m === P.ROCZNE_OKNO_MAX_M && g > m) return 'z okresu ponad ' + m + ' mies.';
    return 'z ' + m + ' mies.';
  }

  function opisPary(vel) {
    var pair = vel && vel.para;
    if (!pair || !pair.od || !pair.do) return '';
    function display(iso) { return iso.split('-').reverse().join('.'); }
    var from = dzien(pair.od), to = dzien(pair.do);
    if (from && to && vel.gapDays > 0) {
      return display(from) + ' – ' + display(to) + ' · ' + vel.gapDays + (vel.gapDays === 1 ? ' dzień' : ' dni');
    }
    if (num(pair.od.ageMonths) == null || num(pair.do.ageMonths) == null) return '';
    return 'wg wieku · ' + fmtAgeM(pair.od.ageMonths) + ' – ' + fmtAgeM(pair.do.ageMonths);
  }

  /* Werdykt do wiersza — bez nawiasu w nawiasie. Gdy norma sama ma nawias (reguły
   * okołopokwitaniowe: „≥4 cm/rok (okres okołopokwitaniowy — …)"), rozdziela przecinkiem;
   * ta sama zasada, co splaszcz() w opisie pacjenta. */
  function ocenaZdanie(oc) {
    if (!oc) return '';
    if (!oc.note) return oc.short;
    return oc.note.indexOf('(') >= 0 ? oc.short + ', ' + oc.note : oc.short + ' (' + oc.note + ')';
  }

  /* Gotowe kawałki do każdej prezentacji. `zdanie` to pełny wiersz:
   *   „Tempo wzrastania: 5,3 cm/rok (z 11 mies.) — w normie (norma ≥5 cm/rok)"
   *   „Tempo wzrastania: 4,1 cm/rok (z 36 mies., poza oknem oceny normy)" */
  function formatuj(vel) {
    if (!vel || num(vel.cmPerYear) == null) return null;
    var wartosc = fmt1(vel.cmPerYear) + ' cm/rok';
    var odstep = odstepTekst(vel.gapM);
    var oc = ocenaTekst(vel);
    if (oc) oc.zdanie = ocenaZdanie(oc);
    var pozaOknem = !vel.usedLastYear;
    var nawias = odstep
      ? ' (' + odstep + (pozaOknem ? ', poza oknem oceny normy' : '') + ')'
      : (pozaOknem ? ' (poza oknem oceny normy)' : '');
    var zdanie = 'Tempo wzrastania: ' + wartosc + nawias;
    if (oc && !pozaOknem) zdanie += ' — ' + oc.zdanie;
    return {
      etykieta: 'Tempo wzrastania',
      wartosc: wartosc,
      opisPary: opisPary(vel),
      odstep: odstep,
      pozaOknem: pozaOknem,
      ocena: pozaOknem ? null : oc,
      zdanie: zdanie
    };
  }

  // ── Wiek kostny: które badanie się liczy (P-WIEK-KOSTNY-ODCZYT) ──
  //
  // Jedna reguła dla formularza, sejfu, Karty, Historii, prognoz i wydruków. Czysty odczyt: niczego nie zapisuje.
  //   1. Jeden pomiar, jeden wiek kostny. Pole wizyty należy do pomiaru tej wizyty, tak samo jak jej punkt leczenia GH.
  //   2. Liczy się najnowsze badanie o znanym czasie, nigdy późniejsze niż oceniany pomiar. Każde zachowuje swój wiek
  //      oznaczenia. Granicę 12 miesięcy sprawdza dla normy tempa ocen(), a dla prognozy wzrostu pozaPrognoza().
  //   3. Dwie różne wartości jednego pomiaru: liczy się wiersz historii albo pole wizyty, a różnica trafia do `konflikty`.
  //   4. Dawna wartość zapisana bez daty badania: badanie jest z najwcześniejszego pomiaru, przy którym stoi ta liczba, a gdy
  //      nie stoi przy żadnym, z wizyty, w której ją zapisano (decyzja właściciela z 23.12.2026). Pozostałe pomiary z tą
  //      liczbą to kopie: starsze wersje przepisywały ją z wizyty na wizytę. Inny pomiar może wskazać lekarz.
  // Gdy nie da się ustalić, które badanie jest najnowsze, wynik to `niepewne` bez wartości, a nie starsze badanie.

  function lataKostne(v) {
    var n = v == null || String(v).trim() === '' ? NaN : Number(String(v).replace(',', '.'));
    return n > 0 && n <= 20 ? n : null;
  }

  function miesiacBadania(v) {
    return typeof v === 'number' && isFinite(v) && v >= 0 ? Math.round(v) : null;
  }

  function miesiacPunktu(p) {
    if (p.ageYears == null && p.ageMonths == null) return null;
    return miesiacBadania(Number(p.ageYears || 0) * 12 + Number(p.ageMonths || 0));
  }

  function rozne(wartosci) {
    return wartosci.filter(function (v, i) { return v != null && wartosci.indexOf(v) === i; });
  }

  function jedyna(wartosci) {
    var znane = rozne(wartosci);
    return znane.length === 1 ? znane[0] : null;
  }

  function aktywny(p) {
    return !!p && typeof p === 'object' && !p.deletedAtISO && !p.invalidatedAtISO && !p.voidedAtISO;
  }

  // ── Wartość bez daty badania i jej pomiary (pole undated w kontekście) ──
  // undated: [{ years, atAgeMonths, copies, first, named }]. copies — wszystkie pomiary, przy których stoi ta liczba bez daty;
  // first — najwcześniejszy z nich, czyli badanie; named — pomiary, które lekarz wskazał jako badanie. Wpis: { uid, atAgeMonths }.
  // Wpis w named z `przyjete` to pierwszy pomiar bez identyfikatora po poprawce wieku: nadal badanie z przyjętą datą.
  // Listy zapisuje się raz: zanim pierwsza zmiana poruszy któryś pomiar. Dzięki temu poprawka jednego pomiaru, nowe badanie
  // ani następna wizyta nie zmieniają odczytu pozostałych, a skasowanie liczby przy pierwszym z nich nie robi badania
  // z następnego. Listy copies i named tylko rosną, a w first zostaje najwcześniejszy pomiar, więc zapisy z dwóch urządzeń
  // łączy ich suma. Gdy lekarz wskaże pomiar jeszcze wcześniejszy, to on jest źródłem tej liczby, a pomiar z first tylko
  // kopią, dopóki tamten ma tę liczbę. Wpis pomiaru, który ma już inną liczbę, niczego nie robi. Gdy liczba stoi tylko przy
  // bieżącej wizycie, a przy żadnym innym pomiarze, znacznik nie powstaje: nie ma kopii, których trzeba pilnować. Znacznik bez
  // listy copies powstał, gdy historii nie wolno było czytać: pomiary ustala wtedy nadal ciąg tej liczby kończący się
  // w atAgeMonths.
  function pomiarZListy(p) {
    return Object.assign({ uid: p && p.uid || null, atAgeMonths: miesiacBadania(p && p.atAgeMonths) }, p && p.przyjete === true && { przyjete: true });
  }
  function wskazanyPrzezLekarza(p) { return !p.przyjete; }
  // Dawny punkt leczenia GH bez identyfikatora pomiaru rozpoznajemy po numerze punktu: poprawka jego wieku nie zmienia odczytu.
  function numerPunktu(r) { return r.ghId != null ? 'gh-' + r.ghId : null; }
  // Listy, na których jest pomiar, od najważniejszej: named, first, copies. Rozstrzyga identyfikator, potem wpis z samym
  // miesiącem, na końcu miesiąc wpisu z identyfikatorem, gdy pomiar własnego nie ma albo wpis jest numerem dawnego punktu GH.
  // Wpis dokładniejszy wygrywa: wskazanie znane samym miesiącem nie obejmuje kopii zapisanej identyfikatorem.
  // `r.numery`: numery dawnych punktów GH, które są tym samym pomiarem co wiersz albo wizyta.
  // `m-para-…` i `m-review-…` to numery, które sejf nadał dawnemu wierszowi (P-ZGODNA-KOPIA, „Sprawdź pomiary”). Ten sam pomiar
  // z pliku JSON albo z innego urządzenia ma inny numer, więc szukamy go też po miesiącu.
  function listyPomiaru(z, r, miesiac) {
    var znane = [r.uid, numerPunktu(r)].concat(r.numery || []).filter(Boolean), wynik = [], wskazane = z.named || [];
    var listy = { named: wskazane.filter(wskazanyPrzezLekarza), copies: z.copies || [],
      first: (z.first || []).concat(wskazane.filter(function (p) { return p.przyjete; })) };
    function wMiesiacu(p) { return p.atAgeMonths != null && p.atAgeMonths === miesiac; }
    [
      function (p) { return !!p.uid && znane.indexOf(p.uid) >= 0; },
      function (p) { return !p.uid && wMiesiacu(p); },
      function (p) { return !!p.uid && (!znane.length || /^m-(?:para|review)-/.test(r.uid) || r.ghId == null && p.uid.indexOf('gh-') === 0) && wMiesiacu(p); }
    ].some(function (pasuje) {
      wynik = ['named', 'first', 'copies'].filter(function (nazwa) { return listy[nazwa].some(pasuje); });
      return wynik.length > 0;
    });
    return wynik;
  }
  function dawnyPomiar(p) { return !p.uid || /^(?:m-(?:para|review)|gh)-/.test(p.uid); }
  function dopiszPomiar(lista, p) {
    var nowy = pomiarZListy(p);
    var jest = lista.filter(function (x) { return x.uid === nowy.uid && (nowy.uid || x.atAgeMonths === nowy.atAgeMonths); })[0];
    if (jest && !nowy.przyjete) delete jest.przyjete;
    if (!jest) { if (nowy.uid || nowy.atAgeMonths != null) lista.push(nowy); }
    // Najwcześniejszy zapisany miesiąc: wynik nie zależy od kolejności łączenia zapisów z dwóch urządzeń.
    else if (nowy.atAgeMonths != null && !(jest.atAgeMonths <= nowy.atAgeMonths && jest.atAgeMonths != null)) jest.atAgeMonths = nowy.atAgeMonths;
  }

  // Lekarz wskazał pomiar. Jego dawny punkt GH bez identyfikatora stoi w spisie kopii pod własnym numerem. Po następnej wizycie
  // może być jedynym śladem tego pomiaru, więc wskazanie obejmuje też jego.
  // `kopie` (jak w zeWszystkimi): punkt GH bez numeru pomiaru może należeć do innego pomiaru tego miesiąca. Jego nie wskazujemy.
  function wskaz(z, p, kopie) {
    var jego = (kopie || []).filter(function (x) { return x.lata === z.years && x.atAgeMonths === miesiacBadania(p.atAgeMonths); });
    dopiszPomiar(z.named, p);
    (z.copies || []).forEach(function (k) {
      if (jego.length && !jego.some(function (x) { return (x.uid || null) === (p.uid || null) && (x.punkty || []).indexOf(k.uid) >= 0; })) return;
      if (k.uid && k.uid.indexOf('gh-') === 0 && k.atAgeMonths != null && k.atAgeMonths === miesiacBadania(p.atAgeMonths)) dopiszPomiar(z.named, k);
    });
  }

  function znaczniki(kontekst) {
    var wynik = [];
    (kontekst && Array.isArray(kontekst.undated) ? kontekst.undated : []).forEach(function (z) {
      var lata = z && lataKostne(z.years);
      if (lata == null) return;
      var jest = wynik.filter(function (x) { return x.years === lata; })[0];
      if (!jest) wynik.push(jest = { years: lata, atAgeMonths: miesiacBadania(z.atAgeMonths), named: [] });
      if (Array.isArray(z.copies)) { jest.copies = jest.copies || []; jest.first = jest.first || []; }
      ['copies', 'first', 'named'].forEach(function (nazwa) {
        (Array.isArray(z[nazwa]) ? z[nazwa] : []).forEach(function (p) { if (jest[nazwa]) dopiszPomiar(jest[nazwa], p); });
      });
    });
    wynik.forEach(function (z) {
      if (z.first) z.first = z.first.filter(function (p) {
        return !z.first.some(function (inny) { return inny.atAgeMonths != null && (p.atAgeMonths == null || inny.atAgeMonths < p.atAgeMonths); });
      });
    });
    return wynik;
  }

  function zeZnacznikami(kontekst, lista) {
    var wynik = Object.assign({}, kontekst);
    delete wynik.undated;
    lista = lista.filter(function (z) { return !z.tylkoWizyta || z.named.length; });
    lista.forEach(function (z) { delete z.tylkoWizyta; });
    if (lista.length) wynik.undated = lista;
    return wynik;
  }

  function bezDaty(o) { return !!o && o.source === 'legacy' && lataKostne(o.years) != null; }
  function datowane(o) {
    return !!o && o.source !== 'legacy' && miesiacBadania(o.atAgeMonths) != null && lataKostne(o.years) != null;
  }

  // Znaczniki kontekstu, także dla jego wartości bez czasu, która go jeszcze nie ma. `kopie` — z odczytu sprzed zmiany;
  // null, gdy historii nie wolno czytać.
  function zeWszystkimi(kontekst, kopie) {
    var lista = znaczniki(kontekst);
    [kontekst && kontekst.current, kontekst && kontekst.last].filter(bezDaty).forEach(function (o) {
      var lata = lataKostne(o.years);
      if (!lista.some(function (x) { return x.years === lata; })) lista.push({ years: lata, atAgeMonths: miesiacBadania(o.atAgeMonths), named: [] });
    });
    var nowe = lista.filter(function (z) { return !z.copies; }), znane = nowe.length ? typeof kopie === 'function' ? kopie() : kopie : null;
    if (znane) nowe.forEach(function (z) {
      var jej = znane.filter(function (k) { return k.lata === z.years; });
      // Wartość, której nie ma przy żadnym pomiarze, dostaje pusty spis: badaniem jest wizyta, w której ją zapisano, a nie
      // pomiar, który po późniejszej zmianie zostałby ostatni z tą liczbą.
      z.tylkoWizyta = jej.length > 0 && jej.every(function (k) { return k.jedyna; });
      spisz(z, jej);
    });
    return lista;
  }

  // Dawny punkt GH bez identyfikatora pomiaru rozpoznaje potem tylko jego własny numer: gdy pomiar zmieni wiek albo
  // otworzy się następna wizyta, nic już ich nie łączy.
  function spisz(z, kopie) {
    z.copies = [];
    z.first = [];
    kopie.forEach(function (k) {
      [k].concat((k.punkty || []).map(function (numer) { return { uid: numer, atAgeMonths: k.atAgeMonths }; })).forEach(function (p) {
        dopiszPomiar(z.copies, p);
        if (k.pierwsza) dopiszPomiar(z.first, p);
      });
    });
  }

  // Kontekst ze spisanymi kopiami, zanim okno pokaże szkic poprawek albo wizyta stanie się wierszem historii.
  function zapamietajKopie(kontekst, kopie) { return zeZnacznikami(kontekst, zeWszystkimi(kontekst, kopie)); }

  // Kontekst `po` zmianie, ze znacznikami sprzed niej i ze znacznikiem wartości bez czasu, której zmiana nie zostawiła
  // miejsca albo której liczbę ma nowe badanie. Badanie wpisane z tą samą liczbą co ona jest badaniem ze swojego pomiaru tak samo jak wskazane przyciskiem.
  // `uidPrzed`, `uidPo`: identyfikatory pomiarów, do których należą oba `current`. Badanie bez identyfikatora zapisujemy samym
  // miesiącem, ale tylko gdy żadne wskazanie go nie ma: inaczej objęłoby też inny pomiar tego miesiąca. `kopie` jak w zeWszystkimi.
  function zachowajBezDaty(przed, po, uidPrzed, uidPo, kopie) {
    var znane = [przed && przed.current, przed && przed.last], nowe = [po.current, po.last];
    function taSama(a, b) { return lataKostne(a.years) === lataKostne(b.years); }
    var potrzebne = znane.filter(bezDaty).some(function (o) {
      return !nowe.some(function (x) { return bezDaty(x) && taSama(x, o); }) || nowe.some(function (x) {
        return datowane(x) && taSama(x, o) && !znane.some(function (z) { return datowane(z) && taSama(z, x) && z.atAgeMonths === x.atAgeMonths; });
      });
    });
    var dawne = potrzebne ? zeWszystkimi(przed, kopie) : znaczniki(przed), lista = znaczniki({ undated: dawne.concat(znaczniki(po)) });
    lista.forEach(function (z) { z.tylkoWizyta = dawne.some(function (d) { return d.tylkoWizyta && d.years === z.years; }); });
    [[przed && przed.current, uidPrzed], [po.current, uidPo], [przed && przed.last], [po.last]].forEach(function (wpis) {
      var o = wpis[0], uid = wpis[1] || null;
      if (datowane(o) && o.source !== 'history') lista.forEach(function (z) {
        var znany = z.named.some(function (p) { return p.atAgeMonths === miesiacBadania(o.atAgeMonths); });
        if (z.years === lataKostne(o.years) && (uid || !znany)) wskaz(z, { uid: uid, atAgeMonths: o.atAgeMonths });
      });
    });
    return zeZnacznikami(po, lista);
  }

  // Zapis formularza otwartego, zanim inne urządzenie zmieniło kartę: `kontekst` z formularza, `zapisany` z karty. Listy obu się
  // sumują. Pomiar bez identyfikatora dostaje go przy pierwszej poprawce, więc po poprawce na jednym z urządzeń te same dane
  // mogą mieć dwa numery. Wskazanie lekarza przechodzi wtedy na pomiar, który zostaje w zapisie. Dopiero tu znamy oba zapisy:
  // sam miesiąc nie wystarczy, bo może w nim stać też inny pomiar. `nasze`, `ich`: { years, uid, atAgeMonths, height, weight }.
  function polaczZZapisanym(kontekst, zapisany, nasze, ich) {
    var wynik = zachowajBezDaty(zapisany, kontekst), lista = znaczniki(wynik), wskazania = znaczniki(zapisany);
    function bezPary(jedne, drugie) { return jedne.filter(function (p) { return p.years != null && !(p.uid && drugie.some(function (x) { return x.uid === p.uid; })); }); }
    function rowne(spis, p) {
      var jego = spis.filter(function (x) { return x.years === p.years && miesiacBadania(x.atAgeMonths) === miesiacBadania(p.atAgeMonths); });
      var dokladnie = jego.filter(function (x) { return x.height === p.height && x.weight === p.weight; });
      return jego.length > 1 ? dokladnie : jego;
    }
    var wolne = bezPary(nasze, ich), ichWolne = bezPary(ich, nasze), zmiana = false;
    wolne.forEach(function (p) {
      var pary = rowne(ichWolne, p), z = lista.filter(function (x) { return x.years === p.years; })[0];
      if (!z || pary.length !== 1 || pary[0].uid === p.uid || rowne(wolne, pary[0]).length !== 1) return;
      var jej = wskazania.filter(function (x) { return x.years === p.years; })[0];
      if (!jej || listyPomiaru(jej, pary[0], miesiacBadania(pary[0].atAgeMonths))[0] !== 'named') return;
      dopiszPomiar(z.named, p);
      zmiana = true;
    });
    return zmiana ? zeZnacznikami(wynik, lista) : wynik;
  }

  // Dawna wartość tej wizyty, którą lekarz zastąpił jej nowym wynikiem. Starsze wersje zostawiały ją jako „ostatni znany”. Nie
  // stoi przy żadnym pomiarze, więc po usunięciu nowego wyniku nie wraca jako badanie.
  function bezZastapionej(kontekst, kopie) {
    var nowa = kontekst && kontekst.current, dawna = kontekst && kontekst.last;
    if (!kopie || !datowane(nowa) || !bezDaty(dawna) || miesiacBadania(nowa.atAgeMonths) !== miesiacBadania(dawna.atAgeMonths)) return kontekst;
    return kopie.some(function (k) { return k.lata === lataKostne(dawna.years); }) ? kontekst : Object.assign({}, kontekst, { last: null });
  }

  // Na liście pierwszych pomiarów: wizyta, w której zapisano dawną wartość, a której pomiaru karta nie ma. Zwykły wiersz bez
  // identyfikatora wygląda tam inaczej (`uid: null`), bo jego badanie znika razem z nim.
  function numerWizyty(miesiac) { return 'bez-wiersza-' + miesiac; }

  // „Scal pacjentów”: kontekst karty docelowej. Pomiar ostatniej wizyty drugiej karty jest już wierszem połączonej historii
  // (`payload`), więc dawną wartość bez daty czytamy tak samo jak w jednej karcie: badanie jest z najwcześniejszego pomiaru jej
  // nieprzerwanego ciągu. Spisy, które karty już mają, zostają w mocy: ich kopia nie staje się badaniem, a pomiar z tą liczbą,
  // którego spis nie zna, nie staje się kopią. `nasza`, `ich`: { payload, kontekst, uid, numery }, każda karta sprzed połączenia
  // i identyfikator pomiaru jej wizyty. `numery`: { identyfikator w drugiej karcie: identyfikator tego samego pomiaru po połączeniu }.
  // Karta z „Konfliktem korekt” scala się ze swojej głównej wersji, więc pomiary czytamy z niej (`_visitCorrection: null`).
  function scalonyKontekst(payload, nasza, ich) {
    var strony = [nasza, ich].map(function (s) {
      var k = s.kontekst || {}, znane = [k.current, k.last].filter(Boolean), jej = zbadajZapis(Object.assign({}, s.payload, { advanced: zKontekstem(s.payload, k), _visitCorrection: null }));
      function naszPomiar(p) { return p.uid && s.numery && s.numery[p.uid] !== undefined ? Object.assign({}, p, { uid: s.numery[p.uid] }) : p; }
      var wiersze = s.payload && s.payload.advanced && s.payload.advanced.data && s.payload.advanced.data.measurements;
      var numery = (Array.isArray(wiersze) ? wiersze : []).filter(function (r) { return r && r.uid; }).map(function (r) {
        return { uid: r.uid, nasz: naszPomiar(r).uid, atAgeMonths: miesiacBadania(r.ageMonths) };
      });
      return { znane: znane, dawne: znane.filter(bezDaty), znaczniki: znaczniki(k).map(function (z) { return zeStraconymi(z, jej.zLiczba, naszPomiar, numery); }),
        uid: s.uid, current: k.current, pomiary: jej.zLiczba, zWizyt: jej.zWizyt, naszPomiar: naszPomiar };
    });
    var biezacy = strony[0].current || null, dane = payload.advanced || {}, lista = [], calosc = odczyt(null, []);
    function zKontekstem(karta, kontekst) {
      var d = karta.advanced || {};
      return Object.assign({}, d, { boneAgeYears: null, boneAgeContext: Object.assign({}, kontekst, { version: 1 }), data: Object.assign({}, d.data, { boneAgeContext: null, boneAgeMonths: null }) });
    }
    function odczyt(last, undated, oceniany) {
      return zbadajZapis(Object.assign({}, payload, { advanced: zKontekstem({ advanced: dane }, { current: biezacy, last: last, undated: undated }), _visitCorrection: null }), oceniany);
    }
    function pasuje(p, k) {
      if (p.stracony) return !!k.uid && p.stracony.jego.indexOf(k.uid) >= 0 || p.atAgeMonths === k.atAgeMonths && dawnyPomiar(k) && p.stracony.inne.indexOf(k.uid) < 0;
      return p.uid ? p.uid === k.uid || (k.punkty || []).indexOf(p.uid) >= 0 : p.atAgeMonths != null && p.atAgeMonths === k.atAgeMonths && (p.oprocz || []).indexOf(k.uid || null) < 0 &&
        (!p.nasze || dawnyPomiar(k) || p.nasze.indexOf(k.uid) >= 0);
    }
    function jest(spis, k) { return (spis || []).some(function (p) { return pasuje(p, k); }); }
    // Listy karty przed połączeniem. Dawny pomiar ma w drugiej karcie inny numer, więc wpis z samym miesiącem dostaje numer
    // pomiaru, przy którym ta liczba stoi. Wpis dawnego pomiaru, przy którym już nie stoi (lekarz ją skasował, poprawił albo
    // usunął pomiar), jest `stracony`: także wskazany przez lekarza staje się kopią. Druga karta może mieć ten pomiar po
    // staremu, a `inne` to pozostałe wiersze tej karty, którymi na pewno nie jest.
    // Sam miesiąc nie obejmuje pomiaru, który ma własny numer z wpisania lub poprawki, a karta z tym wpisem go nie zna (`nasze`).
    function zeStraconymi(z, pomiary, naszPomiar, numery) {
      var nasze = numery.map(function (x) { return x.nasz; });
      var stoi = pomiary.filter(function (x) { return x.lata === z.years; }), listy = [z.named, z.first || [], z.copies || []];
      var znane = [].concat.apply([], listy).map(function (p) { return p.uid; }).filter(Boolean);
      function wpisy(lista) {
        return [].concat.apply([], lista.map(function (p) {
          // Numer dawnego punktu GH zostaje: po usunięciu punktu liczba może nadal stać w wierszu tego pomiaru.
          if (!dawnyPomiar(p) || p.uid && p.uid.indexOf('gh-') === 0) return [p];
          var te = stoi.filter(function (x) { return p.uid ? pasuje(p, x) : x.atAgeMonths === p.atAgeMonths && znane.indexOf(x.uid) < 0; });
          // Ten sam pomiar ma już w spisie także swój numer: wpis z miesiącem zostaje dla kart, które go nie znają.
          if (!te.length && !p.uid && stoi.some(function (x) { return dawnyPomiar(x) && x.atAgeMonths === p.atAgeMonths; })) return [p];
          if (!te.length) {
            // `jego`: numer tego pomiaru. Wpis z samym miesiącem może dotyczyć wiersza, który numer dostał dopiero przy połączeniu.
            var jego = numery.filter(function (x) { return p.uid ? x.uid === p.uid : x.atAgeMonths === p.atAgeMonths && znane.indexOf(x.uid) < 0; });
            p = Object.assign({}, p, { uid: null, stracony: { jego: jego.map(function (x) { return x.nasz; }).concat(p.uid ? naszPomiar(p).uid : []),
              inne: numery.filter(function (x) { return jego.indexOf(x) < 0; }).map(function (x) { return x.nasz; }) } });
            return [p];
          }
          if (p.uid) return [p];
          te = te.filter(dawnyPomiar);
          return te.length && te.every(function (x) { return x.uid; }) ? te.map(function (x) { return Object.assign({}, p, { uid: x.uid }); }) :
            // Drugi pomiar tego miesiąca, który spis zna z numeru, ma własny wpis.
            [Object.assign({}, p, { oprocz: stoi.filter(function (x) { return x.uid && x.atAgeMonths === p.atAgeMonths && znane.indexOf(x.uid) >= 0; }).map(function (x) { return naszPomiar(x).uid; }) })];
        }));
      }
      var named = wpisy(z.named), wynik = Object.assign({}, z, { named: named.filter(function (p) { return !p.stracony || !wskazanyPrzezLekarza(p); }) });
      if (z.first) wynik.first = wpisy(z.first);
      if (z.copies) wynik.copies = wpisy(z.copies).concat(named.filter(function (p) { return p.stracony && wskazanyPrzezLekarza(p); }));
      ['named', 'first', 'copies'].forEach(function (nazwa) {
        if (wynik[nazwa]) wynik[nazwa] = wynik[nazwa].map(function (p) { return p.uid || p.stracony ? p : Object.assign({}, p, { nasze: nasze }); });
      });
      return wynik;
    }
    // Kopia według karty `s`, którą druga karta ma jako badanie: zna inny wynik sprzed tego pomiaru, a po jego źródle w karcie `s`.
    // Karta `s` o nim nie wiedziała, więc jej spis tego nie rozstrzyga.
    function badanieDrugiejKarty(s, lata, kopia) {
      function przed(a, b) { return a.atAgeMonths < b.atAgeMonths || a.atAgeMonths === b.atAgeMonths && porownaj(a, b) < 0; }
      var zrodla = s.pomiary.filter(function (x) { return x.lata === lata && x.stan === 'pierwszy'; });
      return zrodla.length > 0 && strony.some(function (inna) {
        return inna !== s && inna.pomiary.some(function (y) {
          return y.lata === lata && y.stan !== 'kopia' && pasuje(kopia, inna.naszPomiar(y)) && inna.pomiary.some(function (x) {
            return x.lata !== lata && przed(x, y) && zrodla.every(function (f) { return przed(f, x); });
          });
        });
      });
    }
    rozne(strony[0].dawne.concat(strony[1].dawne).map(function (o) { return lataKostne(o.years); })
      .concat(strony[0].znaczniki.concat(strony[1].znaczniki).map(function (z) { return z.years; }))).forEach(function (lata) {
      var z = { years: lata, atAgeMonths: null, named: [] }, konce = [], kopieZeSpisow = [], osobne = [], pierwszeKart = [], zapisane = [], pusty = false;
      strony.forEach(function (s) {
        var jej = s.znaczniki.filter(function (x) { return x.years === lata; })[0];
        // Pierwszy pomiar po poprawce wieku albo dnia nadal jest tylko pierwszy w swojej karcie, a druga może mieć wcześniejszy.
        var jejPierwsze = jej ? (jej.first || []).concat(jej.named.filter(function (p) { return p.przyjete; })) : [];
        var miesiace = s.dawne.filter(function (o) { return lataKostne(o.years) === lata; }).map(function (o) { return miesiacBadania(o.atAgeMonths); });
        if (jej) {
          miesiace.push(jej.atAgeMonths);
          (jej.copies || []).forEach(function (p) { miesiace.push(p.atAgeMonths); });
          jej.named.filter(wskazanyPrzezLekarza).forEach(function (p) { dopiszPomiar(z.named, s.naszPomiar(p)); });
        }
        if (jej && jej.copies) {
          pusty = pusty || !jej.copies.length;
          zapisane = zapisane.concat(jejPierwsze.concat(jej.copies).map(s.naszPomiar));
          // Pomiar, który miał badanie, a nie ma już tej liczby (lekarz go usunął), zostaje na liście, żeby badanie nie wróciło.
          var zyje = function (p) { return !p.stracony && s.pomiary.some(function (x) { return x.lata === lata && pasuje(p, x); }); };
          jej.copies.concat(s.pomiary.filter(function (x) { return x.lata === lata && x.stan === 'kopia'; }).map(function (x) {
            return x.uid ? x : Object.assign({}, x, { oprocz: s.pomiary.filter(function (y) { return y.uid && y.lata === lata && y.atAgeMonths === x.atAgeMonths; }).map(function (y) { return s.naszPomiar(y).uid; }) });
          })).forEach(function (p) {
            if (!jest(jej.named.filter(wskazanyPrzezLekarza), p) && !(jest(jejPierwsze, p) && zyje(p)) && !badanieDrugiejKarty(s, lata, s.naszPomiar(p))) kopieZeSpisow.push(s.naszPomiar(p));
          });
          pierwszeKart.push(jejPierwsze.filter(zyje).map(s.naszPomiar));
          osobne = osobne.concat(s.pomiary.filter(function (x) { return x.lata === lata && !x.stan; }).map(s.naszPomiar));
        }
        // Badanie z datą i z tą samą liczbą jest badaniem swojego pomiaru.
        s.znane.forEach(function (o) {
          if (!datowane(o) || o.source === 'history' || lataKostne(o.years) !== lata) return;
          var uid = o === s.current ? s.uid : null, znany = z.named.some(function (p) { return p.atAgeMonths === miesiacBadania(o.atAgeMonths); });
          if (uid || !znany) dopiszPomiar(z.named, { uid: uid, atAgeMonths: o.atAgeMonths });
        });
        miesiace = miesiace.filter(function (m) { return m != null; });
        if (miesiace.length) konce.push(Math.max.apply(null, miesiace));
      });
      konce.sort(function (a, b) { return b - a; });
      if (!konce.length) return;
      z.atAgeMonths = konce[0];
      // `odrzucony`: najwcześniejszy pomiar, którego nie wolno wziąć za pierwszy. Źródłem liczby może być jeszcze wcześniejsza wizyta bez wiersza.
      var spis = [], tylkoWizyta = true, odrzucony = null;
      // Kopia ze swojej karty, której pierwszy pomiar po połączeniu nie ma już tej liczby albo według drugiej karty jest kopią.
      // Badaniem nie zostaje ani ona, ani żadna późniejsza kopia, chyba że między nią a tamtym pomiarem stoi inny wynik.
      function bezZrodla(k) {
        var jego = calosc.zLiczba.filter(function (x) { return x.lata === lata && pasuje(k, x); });
        // W tym samym miesiącu rozstrzyga dzień, a wynik, którego kolejności nie znamy, też oddziela.
        function miedzy(f, x) {
          return (x.atAgeMonths > f.atAgeMonths || x.atAgeMonths === f.atAgeMonths && porownaj(f, x) < 0) &&
            (x.atAgeMonths < k.atAgeMonths || x.atAgeMonths === k.atAgeMonths && !jego.some(function (y) { return porownaj(x, y) > 0; }));
        }
        return strony.some(function (s) {
          var jej = s.pomiary.filter(function (x) { return x.lata === lata; });
          var zrodla = jej.filter(function (x) { return x.stan === 'pierwszy'; }).map(s.naszPomiar);
          return zrodla.length > 0 && jej.some(function (x) { return x.stan === 'kopia' && pasuje(s.naszPomiar(x), k); }) && zrodla.every(function (f) {
            return (jest(kopieZeSpisow, f) || !calosc.zLiczba.some(function (x) { return x.lata === lata && pasuje(f, x); })) &&
              !calosc.zLiczba.some(function (x) { return x.lata !== lata && miedzy(f, x); }) &&
              !inneMiedzy(f.atAgeMonths, k.atAgeMonths);
          });
        });
      }
      // Inny wynik z datą, który zna tylko pole albo „ostatni znany” jednej z kart (wizyta bez wymiarów nie ma wiersza), też kończy ciąg.
      var inneZData = [];
      strony.forEach(function (s) {
        s.znane.forEach(function (o) { if (datowane(o) && o.source !== 'history' && lataKostne(o.years) !== lata) inneZData.push(miesiacBadania(o.atAgeMonths)); });
      });
      function inneMiedzy(od, koniec) { return inneZData.some(function (m) { return m > od && m < koniec; }); }
      // Badanie z datą sprzed takiego wyniku nie jest źródłem późniejszej liczby. Pomiar wskazany w spisie karty zostaje.
      z.named = z.named.filter(function (p) {
        return !inneMiedzy(p.atAgeMonths, konce[0]) || strony.some(function (s) { return s.znaczniki.some(function (x) { return x.years === lata && jest(x.named.map(s.naszPomiar), p); }); });
      });
      // Inny wynik po pomiarze `k`, a przed późniejszym z tą samą liczbą (albo z tego samego miesiąca, gdy nie znamy kolejności), kończy
      // ciąg. Reguła jednej karty porównuje pole wizyty całymi miesiącami, a tu może to być miesiąc ostatniej wizyty drugiej karty.
      function przerwany(k, ciag) {
        function przed(a, b) { return a.atAgeMonths < b.atAgeMonths || a.atAgeMonths === b.atAgeMonths && porownaj(a, b) < 0; }
        function jego(p) { return calosc.zLiczba.filter(function (x) { return x.lata === lata && pasuje(p, x); }); }
        return calosc.zLiczba.some(function (x) {
          return x.lata !== lata && !jego(x).length && jego(k).some(function (y) { return przed(y, x); }) &&
            ciag.some(function (p) { return jego(p).some(function (y) { return !przed(y, x); }); });
        });
      }
      konce.forEach(function (koniec, i) {
        // Ten koniec leży w ciągu, który już mamy.
        if (i && (spis.some(function (k) { return k.atAgeMonths <= koniec; }) || !spis.length && koniec === konce[0])) return;
        // Pomiar z przyjętą datą nie jest wskazaniem lekarza, więc niczego tu nie rozstrzyga.
        var ciag = odczyt(null, [{ years: lata, atAgeMonths: koniec, named: z.named.filter(function (p) { return wskazanyPrzezLekarza(p) && !inneMiedzy(p.atAgeMonths, koniec); }) }]).wynik.kopie || [];
        ciag = ciag.filter(function (k) { return k.lata === lata && k.atAgeMonths <= koniec; });
        var caly = ciag.length;
        ciag = ciag.filter(function (k) { return !przerwany(k, ciag) && !inneMiedzy(k.atAgeMonths, koniec); });
        // Bez pierwszego pomiaru: cały ciąg przepisano z wcześniejszego badania. Po innym wyniku zaczyna się nowe badanie.
        var maPierwszy = ciag.some(function (k) { return k.pierwsza; }) || ciag.length > 0 && ciag.length < caly;
        ciag = ciag.filter(function (k) { return !jest(osobne, k); });
        var mozliwe = maPierwszy ? ciag.filter(function (k) { return !jest(kopieZeSpisow, k); }) : [];
        var od = Math.min.apply(null, mozliwe.map(function (k) { return k.atAgeMonths; }));
        if (mozliwe.every(function (k) { return k.atAgeMonths !== od || bezZrodla(k); })) {
          if (!i) odrzucony = mozliwe.filter(function (k) { return k.atAgeMonths === od; })[0] || null;
          mozliwe = [];
        }
        ciag.forEach(function (k) {
          // Dni pomiarów tego miesiąca rozstrzygnęła już reguła, o ile spis nie odebrał jej wyboru.
          var pierwsza = mozliwe.some(function (x) { return x.pierwsza; }) ? !!k.pierwsza && mozliwe.indexOf(k) >= 0 : mozliwe.indexOf(k) >= 0 && k.atAgeMonths === od;
          // Badanie wcześniejszego, przerwanego ciągu zostaje samo, a spis prowadzi późniejsze. Pole wizyty karty docelowej nie
          // ma wiersza, więc jej badanie zapisujemy wprost. Inaczej wyglądałoby na kopię.
          if (i && pierwsza) {
            if (k.wizyta) dopiszPomiar(z.named, { uid: k.uid, atAgeMonths: k.atAgeMonths, przyjete: true });
            return;
          }
          if (!k.jedyna) tylkoWizyta = false;
          spis.push(Object.assign({}, k, { pierwsza: pierwsza }));
        });
      });
      // Pomiar i jego punkt GH są jednym badaniem także po poprawieniu wieku jednego z nich.
      pierwszeKart.forEach(function (jej) {
        if (jej.length > 1 && spis.some(function (k) { return k.pierwsza && jest(jej, k); })) spis.forEach(function (k) { if (jest(jej, k)) k.pierwsza = true; });
        // Badanie karty, które po poprawieniu wieku leży poza ciągiem. Obok badania z ciągu jest osobne i nie potrzebuje wpisu.
        jej.forEach(function (p) {
          if (spis.some(function (k) { return k.pierwsza || pasuje(p, k); })) return;
          spis.push(Object.assign({}, p, { pierwsza: true }));
          tylkoWizyta = false;
        });
      });
      // Wynik, którego nie ma przy żadnym pomiarze, zna tylko „ostatni znany” jednej z kart. Wcześniejszy niż cały ciąg jest
      // jego źródłem: z datą jest badaniem sam, a bez daty jako pierwszy na liście.
      var pierwszy = spis.filter(function (k) { return k.pierwsza; })[0] || odrzucony;
      strony.forEach(function (s) {
        s.zWizyt.map(function (d) { return { years: d.lata, atAgeMonths: d.miesiac, source: 'legacy' }; }).concat(s.znane.filter(datowane)).forEach(function (o) {
          var m = miesiacBadania(o.atAgeMonths);
          if (o.source === 'history' || lataKostne(o.years) !== lata || !pierwszy || !(m < pierwszy.atAgeMonths) || calosc.zLiczba.some(function (x) {
            return x.lata === lata ? x.atAgeMonths === m : x.atAgeMonths > m && x.atAgeMonths < pierwszy.atAgeMonths;
          }) || inneMiedzy(m, pierwszy.atAgeMonths)) return;
          spis = spis.filter(function (k) { return k !== pierwszy || k.uid !== numerWizyty(k.atAgeMonths); });
          spis.forEach(function (k) { k.pierwsza = false; });
          pierwszy = { uid: bezDaty(o) ? numerWizyty(m) : null, atAgeMonths: m, pierwsza: bezDaty(o) };
          if (bezDaty(o)) spis.push(pierwszy);
          tylkoWizyta = false;
        });
      });
      // Miesiąc z listy karty zostaje, choć wiek pomiaru potem poprawiono: po nim widać, które pomiary były pierwsze razem.
      spisz(z, spis.map(function (k) {
        var p = zapisane.filter(function (x) { return x.uid && pasuje(x, k); })[0];
        return p ? Object.assign({}, k, { atAgeMonths: p.atAgeMonths }) : k;
      }));
      kopieZeSpisow.forEach(function (p) {
        if (!p.stracony) { dopiszPomiar(z.copies, p); return; }
        var tuStoi = calosc.zLiczba.filter(function (x) { return x.lata === lata && x.atAgeMonths === p.atAgeMonths; }), te = tuStoi.filter(function (x) { return pasuje(p, x); });
        // Sam miesiąc objąłby też osobny pomiar z własnym identyfikatorem, który ma tę liczbę jako badanie.
        var zNumerem = te.length > 0 && te.every(function (x) { return x.uid; });
        if (zNumerem) te.forEach(function (x) { dopiszPomiar(z.copies, x); });
        // Miesiąc zostaje dla następnej karty: może mieć ten pomiar bez numeru albo z innym.
        if (te.length === tuStoi.length || te.length && !zNumerem) dopiszPomiar(z.copies, p);
      });
      if (z.named.length || z.copies.length && !(tylkoWizyta && !kopieZeSpisow.length) || pusty) lista.push(z);
    });
    lista = znaczniki({ undated: lista });
    // „Ostatni znany” ma jedno miejsce. Zajmuje je wynik, z którym liczy się najnowsze badanie, a przy tym samym badaniu ten,
    // którego nie ma przy żadnym pomiarze. Gdy żadnego nie da się przypisać do pomiaru, karta docelowa zachowuje swój.
    var dzien = { ageMonths: Math.max.apply(null, [nasza, ich].map(function (s) { return kontekstZapisu(s.payload).wiek; }).filter(function (m) { return m != null; })) };
    var wybory = [nasza.kontekst && nasza.kontekst.last, strony[1].current, ich.kontekst && ich.kontekst.last].filter(Boolean).map(function (o, i) {
      var m = miesiacBadania(o.atAgeMonths), liczone = odczyt(o, lista, dzien).wynik.badanie;
      var jego = m == null || o.source === 'history' ? null : odczyt(o, lista, { ageMonths: m }).wynik.badanie;
      return { o: o, i: i, waga: [liczone ? liczone.atAgeMonths : -1, jego && jego.zrodlo === 'wczesniejsza-wizyta' && jego.atAgeMonths === m ? 1 : 0,
        liczone && m != null ? m : -1, bezDaty(o) ? 0 : 1] };
    });
    wybory.sort(function (a, b) {
      for (var n = 0; n < a.waga.length; n += 1) if (a.waga[n] !== b.waga[n]) return b.waga[n] - a.waga[n];
      return a.i - b.i;
    });
    return zeZnacznikami({ version: 1, current: biezacy, last: wybory.length ? wybory[0].o : null }, lista);
  }

  // Lekarz wskazał pomiar, z którego jest wartość bez daty: { years, uid, atAgeMonths }. Kopie przy innych pomiarach zostają
  // kopiami, a najwcześniejszy pomiar badaniem. Zwraca ten sam kontekst, gdy karta nie ma takiej wartości.
  function potwierdzBadanie(kontekst, badanie, kopie) {
    var lista = zeWszystkimi(kontekst, kopie), z = lista.filter(function (x) { return x.years === lataKostne(badanie.years); })[0];
    if (!z || miesiacBadania(badanie.atAgeMonths) == null) return kontekst;
    wskaz(z, badanie, kopie);
    return zeZnacznikami(kontekst, lista);
  }

  // Poprawka pomiaru historii: { years, uid, atAgeMonths } przed nią i po niej (null: pomiar usunięty). Pomiar z tą samą
  // liczbą zostaje tym, czym był, także przy nowym wieku. Pierwszy z nich rozpoznajemy dalej po identyfikatorze. Gdy go nie
  // ma, zapisujemy go wprost jako badanie z przyjętą datą, bo po poprawce nie musi już być najwcześniejszy, a gdy jego
  // źródłem jest pomiar wskazany wcześniej, jako kopię.
  function poprawionyPomiar(kontekst, przed, po, kopie) {
    if (!kontekst || przed.years == null && !(po && po.years != null)) return kontekst;
    var lista = zeWszystkimi(kontekst, kopie);
    if (!lista.length) return kontekst;
    if (po && po.years === przed.years) lista.forEach(function (z) {
      if (z.years !== po.years) return;
      // Dawny pomiar bez identyfikatora dostaje go przy pierwszej poprawce, więc sam ten sam miesiąc już go nie wskaże.
      var znany = miesiacBadania(po.atAgeMonths) === miesiacBadania(przed.atAgeMonths) && (!po.uid || po.uid === przed.uid) ||
        !!po.uid && (z.first || []).some(function (p) { return p.uid === po.uid; });
      var listy = listyPomiaru(z, przed, miesiacBadania(przed.atAgeMonths));
      listy.forEach(function (nazwa) {
        if (nazwa !== 'first') dopiszPomiar(z[nazwa], po);
        else if (!znany) dopiszPomiar(z.named, Object.assign({}, po, { przyjete: true }));
      });
      // Osobne badanie zostaje badaniem także wtedy, gdy po poprawce trafia do miesiąca, w którym spis ma kopię.
      if (!listy.length && po.uid && listyPomiaru(z, po, miesiacBadania(po.atAgeMonths)).length) dopiszPomiar(z.named, po);
    });
    return zeZnacznikami(kontekst, lista);
  }

  // Zmiana punktów leczenia GH to zmiana ich pomiarów. Spis powstaje według punktów `przed`, dlatego skasowana albo inna liczba
  // punktu nie robi badania z następnej kopii. Punkt przy nowym wieku zostaje tym, czym był, a dawna liczba wpisana przy
  // pomiarze, który jej nie miał, jest jego badaniem, tak jak w wierszu historii.
  function zmienionePunkty(kontekst, przed, po, kopie) {
    if (!kontekst) return kontekst;
    var lista = zeWszystkimi(kontekst, kopie);
    (Array.isArray(po) ? po : []).filter(aktywny).forEach(function (p) {
      var lata = lataKostne(p.boneAge), z = lista.filter(function (x) { return x.years === lata; })[0], miesiac = miesiacPunktu(p);
      if (!z || !z.copies || miesiac == null || listyPomiaru(z, { uid: p.measurementUid, ghId: p.id }, miesiac).length) return;
      // Dawny punkt bez identyfikatora może być pomiarem wiersza historii, zapisanym w spisie pod identyfikatorem wiersza.
      if (!p.measurementUid && listyPomiaru(z, {}, miesiac).length) return;
      var byl = (Array.isArray(przed) ? przed : []).filter(function (x) { return aktywny(x) && String(x.id) === String(p.id) && lataKostne(x.boneAge) === lata; })[0];
      var nowy = { uid: p.measurementUid || numerPunktu({ ghId: p.id }), atAgeMonths: miesiac };
      (byl ? listyPomiaru(z, {}, miesiacPunktu(byl)) : ['named']).forEach(function (nazwa) {
        dopiszPomiar(z[nazwa === 'first' ? 'named' : nazwa], nazwa === 'first' ? Object.assign({}, nowy, { przyjete: true }) : nowy);
      });
    });
    return zeZnacznikami(kontekst, lista);
  }

  // Wiek kostny do prognozy wzrostu ostatecznego (decyzja właściciela z 23.12.2026): tylko badanie o znanym czasie i nie
  // starsze niż 12 miesięcy w dniu ocenianego pomiaru, tak jak w normie tempa. Zwraca powód, dla którego badanie się do niej
  // nie nadaje: 'bez-czasu' albo 'stare'; null, gdy się nadaje.
  function pozaPrognoza(atAgeMonths, miesiac) {
    if (miesiacBadania(atAgeMonths) == null) return 'bez-czasu';
    return miesiacBadania(miesiac) != null && miesiacBadania(miesiac) - miesiacBadania(atAgeMonths) > P.BONE_AGE_FRESH_M ? 'stare' : null;
  }

  /* we.wizyta    — oceniany pomiar { ageMonths, height, weight, dateISO, uid };
   * we.kontekst  — boneAgeContext w wersji 1 albo null; we.skalar — dawna wartość bez kontekstu, zapisana przy wizycie
   *                w miesiącu we.skalarMiesiac (domyślnie: miesiąc ocenianego pomiaru);
   * we.pomiary   — pomiary historii, jeden wpis na pomiar (tempoMeasurements albo measurementsForReading); null, gdy
   *                historii nie wolno czytać: zostaje wtedy sam kontekst;
   * we.punkty    — zapisane punkty leczenia GH; we.pary — [{ punkt, pomiar }], punkty, które są danym pomiarem;
   * we.bezWymiarow — wpisy z samym wiekiem kostnym, bez wzrostu i masy;
   * we.innyPomiar — true, gdy we.wizyta nie jest bieżącą wizytą, tylko innym pomiarem karty: pole wizyty do niego nie
   *                 należy; we.wlasny — jego wpis w we.pomiary albo we.bezWymiarow, jeśli go ma. */
  function badaniaKostne(we) {
    return zbadaj(we).wynik;
  }

  // W wyniku `wpisyKopii` to wszystkie wpisy z kopią dawnej wartości bez daty, także te z wartością swojego punktu GH
  // i późniejsze niż oceniany pomiar. Obok niego: `pierwsze`, wpisy, przy których przyjęto jej badanie, `zWizyt`, jej badania
  // z dawnych wizyt, i `punktyWizyty`. Przy ocenie innego pomiaru badaniaZapisu podaje je z odczytu wizyty w `we`.
  function zbadaj(we) {
    we = we || {};
    var wizyta = we.wizyta || {}, at = miesiacBadania(wizyta.ageMonths), kontekst = we.kontekst || null;
    var punkty = (we.punkty || []).filter(aktywny);
    var pary = (we.pary || []).filter(function (para) { return aktywny(para.punkt); });
    var pomiary = (we.pomiary || []).concat(we.bezWymiarow || []).filter(aktywny);
    var biezace = kontekst && kontekst.current || null, ostatnie = kontekst && kontekst.last || null;
    var konflikty = [];

    function blisko(a, b) { return a > 0 && b > 0 && Math.abs(a - b) <= 0.11; }
    function rowny(p, miesiac) {
      return at != null && miesiac === at && blisko(p.height, wizyta.height) &&
        (!(p.weight > 0) || !(wizyta.weight > 0) || blisko(p.weight, wizyta.weight)) &&
        (!p.dateISO || p.dateISO === wizyta.dateISO);
    }
    function nieZaPozno(p, miesiac) {
      return at == null || miesiac <= at && !(porownaj({ ageMonths: miesiac, dateISO: p.dateISO },
        { ageMonths: at, dateISO: wizyta.dateISO }) > 0);
    }

    // Wartości bez daty badania i miesiąc wizyty, w której je zapisano (`dawneWartosci`). Ta, która nie ma jeszcze spisanych pomiarów,
    // szuka ich w ciągu (`bezSpisu`).
    var znaczone = znaczniki(kontekst);
    function dawnaWartosc(o) { return { lata: lataKostne(o.years), miesiac: miesiacBadania(o.atAgeMonths) }; }
    var dawneWartosci = [biezace, ostatnie].filter(bezDaty).map(dawnaWartosc);
    if (!kontekst && lataKostne(we.skalar) != null) {
      dawneWartosci.push({ lata: lataKostne(we.skalar), miesiac: we.skalarMiesiac === undefined ? at : miesiacBadania(we.skalarMiesiac) });
    }
    function znacznik(lata) { return znaczone.filter(function (z) { return z.years === lata; })[0] || null; }
    var bezSpisu = dawneWartosci.filter(function (d) { return !znacznik(d.lata); }).concat(znaczone.filter(function (z) { return !z.copies; }).map(dawnaWartosc));
    // Ta sama liczba bez daty z dwóch wizyt to jedna dawna wartość: liczy się późniejszy zapis.
    bezSpisu = bezSpisu.filter(function (d, i) {
      return !bezSpisu.some(function (inna, j) {
        return j !== i && inna.lata === d.lata && (d.miesiac != null && (inna.miesiac == null || inna.miesiac > d.miesiac) || inna.miesiac === d.miesiac && j < i);
      });
    });
    function wedlugZnacznika(lata, r, miesiac) {
      var z = znacznik(lata), stan = z && { named: 'wskazane', first: 'pierwszy', copies: 'kopia' }[listyPomiaru(z, r, miesiac)[0]] || '';
      // Pierwszy pomiar bez identyfikatora, któremu poprawiono wiek, stoi na liście `named`.
      return stan === 'pierwszy' && maWczesniejszeZrodlo(lata, (z.first || []).concat(z.named.filter(function (p) { return p.przyjete; }))[0].atAgeMonths) ? 'kopia' : stan;
    }
    // Dzisiejszy miesiąc pomiaru wskazanego przez lekarza, jeśli nadal ma on tę liczbę. Wpisana przy złym pomiarze, a potem
    // skasowana albo zmieniona na inną, niczego nie zmienia.
    function miesiacWskazanego(p, lata) {
      var x = historia.filter(function (y) {
        return y.wartosc === lata && (p.uid ? y.r.uid === p.uid || numerPunktu(y.r) === p.uid || numery(y.punkty, lata).indexOf(p.uid) >= 0 : y.miesiac === p.atAgeMonths);
      })[0];
      if (x) return x.miesiac;
      return (p.uid ? p.uid === wizyta.uid || numery(wizytyGh, lata).indexOf(p.uid) >= 0 : p.atAgeMonths === at) &&
        (przyWizycie.indexOf(lata) >= 0 || datowane(biezace) && lataKostne(biezace.years) === lata) ? at : null;
    }
    // Dawne punkty GH bez identyfikatora pomiaru z tą liczbą: spis zna je pod ich własnymi numerami.
    function numery(lista, lata) {
      return lista.filter(function (p) { return !p.measurementUid && p.id != null && lataKostne(p.boneAge) === lata; })
        .map(function (p) { return numerPunktu({ ghId: p.id }); });
    }
    // Inny wynik między dwoma miesiącami: ta sama liczba przed nim i po nim to dwa badania. Może to być też wynik tej wizyty,
    // gdy karta ma pomiary późniejsze niż ona.
    function innyWynikWizyty(lata) {
      if (we.innyPomiar) return false;
      var jej = przyWizycie.concat(datowane(biezace) && miesiacBadania(biezace.atAgeMonths) === at ? lataKostne(biezace.years) : null)
        .filter(function (v) { return v != null; });
      return jej.length > 0 && jej.indexOf(lata) < 0;
    }
    function przerwane(lata, od, koniec) {
      return historia.some(function (x) { return x.wartosc != null && x.wartosc !== lata && x.miesiac > od && x.miesiac < koniec; }) ||
        at != null && at > od && at < koniec && innyWynikWizyty(lata);
    }
    // Wcześniejsze badanie z tą samą liczbą, wskazane przez lekarza albo zapisane z datą, jest źródłem dawnej wartości, chyba że
    // między nimi stoi inny wynik.
    function maWczesniejszeZrodlo(lata, miesiac) {
      var z = znacznik(lata);
      return !!z && z.named.filter(wskazanyPrzezLekarza).some(function (p) {
        if (p.uid && (z.first || []).some(function (f) { return f.uid === p.uid; })) return false;
        var jego = miesiacWskazanego(p, lata);
        return jego != null && jego < miesiac && !przerwane(lata, jego, miesiac);
      }) || [biezace, ostatnie].some(function (o) {
        return datowane(o) && o.source !== 'history' && lataKostne(o.years) === lata && miesiacBadania(o.atAgeMonths) < miesiac &&
          !przerwane(lata, miesiacBadania(o.atAgeMonths), miesiac);
      });
    }

    // Punkty leczenia tej wizyty. Dawny punkt bez identyfikatora tylko wtedy, gdy jest jedyny taki
    // i nie ma równego mu wiersza historii.
    var wizytyGh = wizyta.uid ? punkty.filter(function (p) { return p.measurementUid === wizyta.uid; }) : [];
    if (!wizytyGh.length) {
      var dawne = punkty.filter(function (p) { return !p.measurementUid && rowny(p, miesiacPunktu(p)); });
      var wiersz = pomiary.some(function (r) {
        return r.ghId == null && !(wizyta.uid && r.uid === wizyta.uid) && rowny(r, miesiacBadania(r.ageMonths));
      });
      if (dawne.length === 1 && !wiersz) wizytyGh = dawne;
    }

    // Każdy wcześniejszy pomiar z jego własną wartością i wartościami jego punktów leczenia.
    var historia = pomiary.map(function (r) {
      // Pomiar, który ma tylko punkty leczenia: jeden wiersz może reprezentować kilka punktów o tym samym identyfikatorze.
      var zPunktu = r.ghId == null ? [] : punkty.filter(function (p) {
        return String(p.id) === String(r.ghId) ||
          !!p.measurementUid && p.measurementUid === r.uid && miesiacPunktu(p) === miesiacBadania(r.ageMonths);
      });
      var wlasne = pary.filter(function (para) { return para.pomiar === r && zPunktu.indexOf(para.punkt) < 0; })
        .map(function (para) { return para.punkt; }).concat(zPunktu);
      var wPunktach = rozne(wlasne.map(function (p) { return lataKostne(p.boneAge); }));
      var wpis = zPunktu.length ? jedyna(wPunktach) : lataKostne(r.boneAgeYears), lata = wpis != null ? wpis : jedyna(wPunktach);
      return { r: r, miesiac: miesiacBadania(r.ageMonths), wpis: wpis, lata: lata, wartosc: lata, punkty: wlasne, wPunktach: wPunktach };
    });
    // Własny wiersz wizyty, ale tylko z jej miesiąca. Przy innym wieku stoi jako osobny wcześniejszy albo późniejszy pomiar.
    function tejWizytyWiersz(x) { return !!wizyta.uid && x.r.uid === wizyta.uid && x.r.ghId == null && x.miesiac === at; }
    var wlasnyWiersz = historia.filter(tejWizytyWiersz)[0] || null;
    historia = historia.filter(function (x) {
      return x.miesiac != null && !tejWizytyWiersz(x) &&
        !(x.r.ghId != null && wizytyGh.some(function (p) { return String(p.id) === String(x.r.ghId); }));
    });
    // Kolejność pomiarów jednego miesiąca zna tylko dzień każdego z nich. Bez niego `dzien` jest pusty, a ich kolejność na
    // liście niczego nie rozstrzyga.
    historia.forEach(function (x) {
      x.dzien = historia.every(function (y) { return y.miesiac !== x.miesiac || y.wartosc == null || dzien(y.r); }) && dzien(x.r) || '';
    });
    historia.sort(function (a, b) { return a.miesiac - b.miesiac || (a.dzien < b.dzien ? -1 : a.dzien > b.dzien ? 1 : 0); });

    // Dawna wartość z pola tej wizyty i wartości jej własnego wiersza oraz punktów GH.
    var poleDawne = !we.innyPomiar && dawneWartosci.length && (bezDaty(biezace) || !kontekst) &&
      (dawneWartosci[0].miesiac == null || dawneWartosci[0].miesiac === at) ? dawneWartosci[0].lata : null;
    var przyWizycie = [poleDawne].concat(wizytyGh.map(function (p) { return lataKostne(p.boneAge); }), wlasnyWiersz ? [wlasnyWiersz.wpis].concat(wlasnyWiersz.wPunktach) : []);

    // Starsze wersje przepisywały wartość bez daty do kolejnych wierszy. Nieprzerwany ciąg tej samej liczby kończący się
    // w miesiącu, przy którym ją zapisano, nie jest ciągiem badań: badanie jest z jego pierwszego pomiaru, a reszta to kopie.
    // Zapis zostaje bez zmian, zmienia się tylko jego odczyt. Ciąg przerywa też wiersz, którego badanie potwierdza kontekst:
    // lekarz wpisał je wtedy w polu wizyty.
    function zNumerami(r, lista, lata) { return { uid: r.uid, ghId: r.ghId, numery: numery(lista, lata) }; }
    function wskazany(x) { return wedlugZnacznika(x.wartosc, zNumerami(x.r, x.punkty, x.wartosc), x.miesiac) === 'wskazane'; }
    function potwierdzone(x) {
      return [biezace, ostatnie].some(function (o) {
        return datowane(o) && o.source !== 'history' && miesiacBadania(o.atAgeMonths) === x.miesiac && lataKostne(o.years) === x.wartosc;
      });
    }
    // Stan pomiaru z dawną wartością: 'pierwszy' albo 'kopia'. Wizyta ma swój stan dla każdej takiej liczby.
    var stanWizyty = {};
    if (we.przepisane) historia.forEach(function (x) { x.stan = we.przepisane.indexOf(x.r) >= 0 ? 'kopia' : we.pierwsze.indexOf(x.r) >= 0 ? 'pierwszy' : ''; });
    else {
      historia.forEach(function (x) {
        var stan = x.wartosc == null ? '' : wedlugZnacznika(x.wartosc, zNumerami(x.r, x.punkty, x.wartosc), x.miesiac);
        x.stan = stan === 'wskazane' ? '' : stan;
      });
      przyWizycie.forEach(function (v) { if (v != null) stanWizyty[v] = wedlugZnacznika(v, zNumerami(wizyta, wizytyGh, v), at); });
      // Pole ma dawną wartość, a spis pomiarów z nią nie zna tej wizyty.
      var spisPola = poleDawne != null && znacznik(poleDawne);
      if (spisPola && spisPola.copies && !stanWizyty[poleDawne]) {
        stanWizyty[poleDawne] = spisPola.copies.length || maWczesniejszeZrodlo(poleDawne, at) ? 'kopia' : 'pierwszy';
      }
      bezSpisu.forEach(function (dawna) {
        var doMiesiaca = dawna.miesiac == null ? at : dawna.miesiac, grupa = [];
        var ciag = historia.filter(function (x) { return x.wartosc != null && (doMiesiaca == null || x.miesiac <= doMiesiaca); });
        for (var trwa = true; trwa && ciag.length;) {
          var ostatni = ciag[ciag.length - 1];
          // Pomiar z miesiąca wizyty jest przed nią tylko wtedy, gdy oba mają zapisany dzień.
          var przedWizyta = ostatni.miesiac < at || ostatni.miesiac === at && !!ostatni.dzien && !!dzien(wizyta) && ostatni.dzien < dzien(wizyta);
          if (at != null && doMiesiaca != null && przedWizyta && at < doMiesiaca && innyWynikWizyty(dawna.lata)) break;
          var razem = ciag.filter(function (x) { return x.miesiac === ostatni.miesiac && x.dzien === ostatni.dzien; });
          // Wskazany pomiar jest badaniem, ale ciągu nie przerywa: ta sama liczba przed nim nadal jest bez daty.
          var zTaLiczba = razem.filter(function (x) { return x.wartosc === dawna.lata && (wskazany(x) || !potwierdzone(x)); });
          grupa = grupa.concat(zTaLiczba.filter(function (x) { return !wskazany(x); }));
          ciag = ciag.slice(0, -razem.length);
          trwa = zTaLiczba.length === razem.length;
        }
        // Ta sama liczba przy tej wizycie, gdy wartość bez daty zapisano dopiero w niej albo później. Zapisana wcześniej jest jej badaniem.
        if (przyWizycie.indexOf(dawna.lata) >= 0 && stanWizyty[dawna.lata] !== 'wskazane' &&
          (dawna.miesiac == null || dawna.miesiac >= at && !przerwane(dawna.lata, at, dawna.miesiac))) {
          grupa.push({ wizyta: dawna.lata, miesiac: at, dzien: dzien(wizyta) || '' });
        }
        // Pomiary jednego miesiąca bez dni są pierwsze razem: mają tę samą liczbę i ten sam wiek.
        grupa.forEach(function (x) {
          var pierwszy = !!we.pomiary && !maWczesniejszeZrodlo(dawna.lata, x.miesiac) && !grupa.some(function (y) {
            return y.miesiac < x.miesiac || y.miesiac === x.miesiac && y.dzien && x.dzien && y.dzien < x.dzien;
          });
          if (x.wizyta) stanWizyty[x.wizyta] = pierwszy ? 'pierwszy' : 'kopia'; else x.stan = pierwszy ? 'pierwszy' : 'kopia';
        });
      });
    }
    // Wartość kopii: jej punktów GH, jeśli mają inną niż przepisana. Taka wartość zostaje badaniem.
    historia.forEach(function (x) {
      if (x.stan !== 'kopia') return;
      x.przepisana = x.wartosc;
      x.lata = jedyna(x.wPunktach.filter(function (v) { return v !== x.przepisana; }));
    });
    var przepisane = historia.filter(function (x) { return x.stan === 'kopia'; }).map(function (x) { return x.r; });
    var pierwsze = historia.filter(function (x) { return x.stan === 'pierwszy'; }).map(function (x) { return x.r; });
    function bezIdentyfikatora(lista) {
      var numery = lista.filter(function (p) { return !p.measurementUid && p.id != null; }).map(function (p) { return numerPunktu({ ghId: p.id }); });
      return numery.length ? { punkty: numery } : null;
    }
    var kopie = historia.filter(function (x) { return x.stan; }).map(function (x) {
      return Object.assign({ lata: x.wartosc, uid: x.r.uid || numerPunktu(x.r), atAgeMonths: x.miesiac }, x.stan === 'pierwszy' && { pierwsza: true },
        x.r.ghId == null && bezIdentyfikatora(x.punkty));
    }).concat(Object.keys(stanWizyty).filter(function (v) { return stanWizyty[v] === 'pierwszy' || stanWizyty[v] === 'kopia'; }).map(function (v) {
      // Punkt GH tej wizyty zostaje z tą liczbą, gdy lekarz usunie jej pomiar albo wpis w polu, więc też trzeba go spisać.
      var zPunktu = wizytyGh.some(function (p) { return lataKostne(p.boneAge) === Number(v); });
      return Object.assign({ lata: Number(v), uid: wizyta.uid || null, atAgeMonths: at, wizyta: true }, stanWizyty[v] === 'pierwszy' && { pierwsza: true },
        zPunktu ? { zPunktu: true } : !historia.some(function (x) { return x.wartosc === Number(v); }) && { jedyna: true }, bezIdentyfikatora(wizytyGh));
    }));
    // Dawna wartość, której nie ma przy żadnym pomiarze: badanie z wizyty, w której ją zapisano. Nie, gdy ten pomiar był,
    // a lekarz usunął go albo jego wiek kostny.
    var zWizyt = we.zWizyt || (we.pomiary ? dawneWartosci : []).filter(function (d) {
      var z = znacznik(d.lata), spis = z && z.copies ? z.copies : kopie.filter(function (k) { return k.lata === d.lata; });
      // Wizyta ma jeden wiek kostny: ten z jej pola. Druga dawna wartość z tego samego miesiąca nie jest wtedy jej badaniem.
      return d.miesiac != null && (!spis.length || !!z && (z.first || []).some(function (p) { return p.uid === numerWizyty(d.miesiac); })) &&
        !maWczesniejszeZrodlo(d.lata, d.miesiac) &&
        !(bezDaty(biezace) && d !== dawneWartosci[0] && d.miesiac === dawneWartosci[0].miesiac);
    });
    var wszystkie = historia;
    // Dopiero teraz odpadają pomiary późniejsze niż oceniany: ciąg dawnej wartości nie zależy od tego, co oceniamy.
    historia = historia.filter(function (x) { return nieZaPozno(x.r, x.miesiac); });

    // 1. Pomiar ocenianej wizyty.
    function kopiaBezCzasu(v) { return stanWizyty[v] === 'kopia'; }
    var pole = !we.innyPomiar && datowane(biezace) && miesiacBadania(biezace.atAgeMonths) === at ? lataKostne(biezace.years)
      : poleDawne != null && /^(pierwszy|wskazane)$/.test(stanWizyty[poleDawne]) ? poleDawne : null;
    var zPunktow = rozne(wizytyGh.map(function (p) { return lataKostne(p.boneAge); }).concat(wlasnyWiersz ? wlasnyWiersz.wPunktach : []))
      .filter(function (v) { return !kopiaBezCzasu(v); });
    var wlasnaPrzepisana = !!wlasnyWiersz && wlasnyWiersz.wpis != null && kopiaBezCzasu(wlasnyWiersz.wpis);
    var zWiersza = wlasnyWiersz && !wlasnaPrzepisana ? wlasnyWiersz.wpis : null;
    var liczona = pole != null ? pole : zWiersza != null ? zWiersza : jedyna(zPunktow);
    if (zPunktow.some(function (v) { return v !== liczona; }) || zWiersza != null && zWiersza !== liczona) konflikty.push({
      gdzie: 'wizyta', uid: wizyta.uid || null, atAgeMonths: at, liczona: liczona, wiersz: zWiersza, wPunktach: zPunktow,
      punkty: wizytyGh.map(function (p) { return p.id; })
    });
    var tejWizyty = liczona == null ? null : {
      lata: liczona, atAgeMonths: at, dateISO: wizyta.dateISO || null, uid: wizyta.uid || null,
      zrodlo: pole != null ? 'wizyta' : zWiersza != null ? 'historia' : 'gh'
    };
    // `przyjete`: daty badania nie zapisano, przyjęto pierwszy pomiar z tą liczbą.
    if (tejWizyty && stanWizyty[liczona] === 'pierwszy' && !(pole != null && datowane(biezace))) tejWizyty.przyjete = true;

    // 2. Wcześniejsze pomiary. „Ostatni znany” z kontekstu to kopia bez identyfikatora: ustępuje pomiarowi z tego miesiąca.
    var badania = [], sporne = [], swoje = null;
    historia.forEach(function (x) {
      var wartosci = rozne([x.przepisana ? null : x.wpis].concat(x.wPunktach));
      var konflikt = wartosci.length > 1 || x.przepisana && x.wPunktach.some(function (v) { return v !== x.przepisana; }) ? {
        gdzie: 'historia', pomiar: x.r, uid: x.r.uid || null, atAgeMonths: x.miesiac, liczona: x.lata, wiersz: x.wpis, wPunktach: x.wPunktach,
        punkty: x.punkty.map(function (p) { return p.id; })
      } : null;
      if (konflikt) konflikty.push(konflikt);
      var opis = { lata: x.lata, atAgeMonths: x.miesiac, ageMonths: x.miesiac, dateISO: x.r.dateISO || null,
        uid: x.r.uid || null, zrodlo: x.r.ghId != null ? 'gh' : 'historia' };
      if (x.stan === 'pierwszy') opis.przyjete = true;
      if (x.lata != null) badania.push(opis);
      else if (x.wPunktach.filter(function (v) { return v !== x.przepisana; }).length > 1) sporne.push(Object.assign(opis, { konflikt: konflikt }));
      if (we.wlasny && x.r === we.wlasny) swoje = opis;
    });
    // Źródło `history` to kopia odczytana kiedyś z wiersza albo punktu GH. Gdy mamy samą historię, liczy się oryginał:
    // po jego poprawce, usunięciu albo rozpoznaniu wartości przepisanej kopia nie wraca jako badanie.
    [biezace, ostatnie].forEach(function (o) {
      if (!datowane(o) || o === biezace && pole != null) return;
      var miesiac = miesiacBadania(o.atAgeMonths);
      if (o.source === 'history' && we.pomiary) return;
      if (!nieZaPozno({}, miesiac) || badania.some(function (b) { return b.atAgeMonths === miesiac; })) return;
      badania.push({ lata: lataKostne(o.years), atAgeMonths: miesiac, ageMonths: miesiac, dateISO: o.dateISO || null,
        uid: null, zrodlo: 'wczesniejsza-wizyta' });
    });
    zWizyt.forEach(function (d) {
      if (!nieZaPozno({}, d.miesiac) || tejWizyty && d.miesiac === at || badania.some(function (b) { return b.atAgeMonths === d.miesiac; })) return;
      badania.push({ lata: d.lata, atAgeMonths: d.miesiac, ageMonths: d.miesiac, dateISO: null, uid: null, zrodlo: 'wczesniejsza-wizyta', przyjete: true });
    });
    badania = uporzadkuj(badania);
    var najnowsze = badania[badania.length - 1] || null;
    var nierozstrzygniete = badania.slice(0, -1).some(function (b) {
      return b.lata !== najnowsze.lata && !(porownaj(b, najnowsze) < 0);
    });
    sporne = sporne.filter(function (b) { return !najnowsze || !(porownaj(b, najnowsze) < 0); });
    // Oceniany pomiar ma własne badanie: inny pomiar z tego samego miesiąca niczego tu nie rozstrzyga ani nie podważa.
    if (swoje && swoje.konflikt && sporne.indexOf(swoje) >= 0) sporne = [swoje];
    else if (swoje && swoje.lata != null) { najnowsze = swoje; nierozstrzygniete = false; sporne = []; }
    nierozstrzygniete = nierozstrzygniete || sporne.length > 0;
    // Punkty leczenia jednego pomiaru z różnymi wartościami, które odebrały wynik. Null, gdy różnią się dwa pomiary.
    var sporny = rozne(zPunktow).length > 1 ? konflikty[0] : sporne.length ? sporne[sporne.length - 1].konflikt : null;

    var niepewne = !tejWizyty && (rozne(zPunktow).length > 1 || nierozstrzygniete);
    var badanie = tejWizyty || (niepewne ? null : najnowsze);
    // Dawna wartość jest bez daty, dopóki żadne badanie jej nie ma: nie wiadomo, kiedy ją zapisano, historia czeka na
    // sprawdzenie albo lekarz usunął ją z pierwszego pomiaru, a kopie zostały. Usunięta ze wszystkich pomiarów już nie wraca.
    function maBadanie(lata) {
      return !!tejWizyty && tejWizyty.lata === lata || wszystkie.some(function (x) { return x.lata === lata; }) ||
        [biezace, ostatnie].some(function (o) { return datowane(o) && !(o.source === 'history' && we.pomiary) && lataKostne(o.years) === lata; }) ||
        zWizyt.some(function (d) { return d.lata === lata; });
    }
    function usunieta(lata) {
      var z = znacznik(lata);
      return !!we.pomiary && !!z && !!z.copies && z.copies.length > 0 &&
        przyWizycie.indexOf(lata) < 0 && !wszystkie.some(function (x) { return x.wartosc === lata; });
    }
    var dawna = dawneWartosci.map(function (d) { return d.lata; }).filter(function (lata) { return !maBadanie(lata) && !usunieta(lata); })[0] || null;
    // Czy kopia z tego miesiąca ma wcześniejsze badanie, z którego ją przepisano.
    function maZrodlo(lata, miesiac) {
      return wszystkie.some(function (x) { return x.lata === lata && x.miesiac <= miesiac; }) || [biezace, ostatnie].some(function (o) {
        return datowane(o) && !(o.source === 'history' && we.pomiary) && lataKostne(o.years) === lata && miesiacBadania(o.atAgeMonths) <= miesiac;
      });
    }
    // Pomiary, przy których stoi tylko kopia dawnej wartości: nie wchodzą też do przyrostu wieku kostnego.
    var bezBadania = historia.filter(function (x) { return x.przepisana && x.lata == null; }).concat(wlasnaPrzepisana ? wlasnyWiersz : []);
    var wynik = {
      wizyta: tejWizyty,
      badanie: badanie,
      poprzednie: nierozstrzygniete ? null : najnowsze,
      niepewne: niepewne,
      sporny: niepewne ? sporny : null,
      miesiacSporu: niepewne ? (sporny || najnowsze).atAgeMonths : null,
      bezCzasu: dawna,
      konflikty: konflikty,
      przepisane: bezBadania.map(function (x) { return x.r; }),
      wpisyKopii: przepisane.concat(wlasnaPrzepisana ? wlasnyWiersz.r : []),
      // Kopia, przy której liczy się wartość jej punktu GH.
      lataKopii: wszystkie.filter(function (x) { return x.stan === 'kopia' && x.lata != null; }).map(function (x) { return { pomiar: x.r, lata: x.lata }; }),
      kopie: we.pomiary ? kopie : null,
      doWskazania: bezBadania.map(function (x) { return { pomiar: x.r, uid: x.r.uid || numerPunktu(x.r), lata: x.wartosc, atAgeMonths: x.miesiac, zPomiaru: maZrodlo(x.wartosc, x.miesiac) }; }),
      kopiaPola: poleDawne != null && kopiaBezCzasu(poleDawne) ? { lata: poleDawne, zPomiaru: maZrodlo(poleDawne, at) } : null,
      // Liczba do wiersza tej wizyty, gdy otwiera się następna: jej własny wynik. Pierwszy pomiar zachowuje dawną liczbę także
      // wtedy, gdy ustępuje pomiarowi wskazanemu przez lekarza. Bez niej cofnięcie wskazania zostawiłoby kartę bez badania.
      // Innego wyniku, który ma już własny wiersz wizyty, ta liczba nie zastępuje.
      doWiersza: tejWizyty && tejWizyty.zrodlo === 'wizyta' ? tejWizyty.lata
        : poleDawne != null && !(wlasnyWiersz && wlasnyWiersz.wpis != null && wlasnyWiersz.wpis !== poleDawne) &&
          znacznik(poleDawne) && listyPomiaru(znacznik(poleDawne), zNumerami(wizyta, wizytyGh, poleDawne), at).indexOf('first') >= 0 ? poleDawne : null,
      doPrognozy: badanie && !pozaPrognoza(badanie.atAgeMonths, at) ? badanie : null,
      norma: badanie ? Object.assign({ baMonths: Math.round(badanie.lata * 12), atAgeMonths: badanie.atAgeMonths }, badanie.przyjete && { przyjete: true })
        : !niepewne && dawna != null ? { baMonths: Math.round(dawna * 12), atAgeMonths: null } : null
    };
    // Każdy pomiar z wiekiem kostnym, także tej wizyty.
    var zLiczba = wszystkie.filter(function (x) { return x.wartosc != null; }).map(function (x) {
      return Object.assign({ lata: x.wartosc, uid: x.r.uid || numerPunktu(x.r), atAgeMonths: x.miesiac, stan: x.stan, dateISO: x.r.dateISO || null }, x.r.ghId == null && bezIdentyfikatora(x.punkty));
    }).concat(rozne(przyWizycie.concat(tejWizyty ? tejWizyty.lata : null)).map(function (v) {
      return Object.assign({ lata: v, uid: wizyta.uid || null, atAgeMonths: at, stan: stanWizyty[v] || '', dateISO: wizyta.dateISO || null }, bezIdentyfikatora(wizytyGh));
    }));
    return { wynik: wynik, pierwsze: pierwsze, zWizyt: zWizyt, punktyWizyty: wizytyGh, zLiczba: zLiczba };
  }

  // Kontekst wizyty, po której otwiera się następna, ze spisanymi kopiami jej dawnych wartości. Jej własny wynik stoi odtąd
  // w wierszu jej pomiaru, więc jako „ostatni znany” ustępuje badaniu, które zna tylko kontekst, gdy to ono się liczy.
  // `user`: dane tej wizyty. Bez wzrostu i masy nie zostawia wiersza, więc nie ma jej też w spisie.
  function zakonczonaWizyta(kontekst, odczyt, user, uid) {
    var bezWiersza = !(num(user && user.height) > 0) && !(num(user && user.weight) > 0);
    var kopie = odczyt.kopie && odczyt.kopie.filter(function (x) { return !(bezWiersza && x.wizyta && !x.zPunktu); });
    var k = zachowajBezDaty(kontekst, zapamietajKopie(kontekst, kopie), uid, uid), l = k.last, b = odczyt.badanie;
    var z = l && l.source !== 'history' && lataKostne(l.years) != null ? miesiacBadania(l.atAgeMonths) : null;
    if (!k.current || z == null || !(b && b.zrodlo === 'wczesniejsza-wizyta' && b.lata === lataKostne(l.years) && b.atAgeMonths === z)) return k;
    return zachowajBezDaty(k, Object.assign({}, k, { current: null }), uid, uid, kopie && kopie.map(function (x) { return Object.assign({}, x, { jedyna: false }); }));
  }

  // Okno „+ Nowy pomiar” (DocPro, Terminarz, Notatnik) zapisuje następną wizytę w kopii tej karty. Kończy ją tak samo jak
  // Gabinet: wiek kostny idzie do wiersza jej pomiaru, jeśli to ona jest badaniem, a w karcie zostaje „ostatni znany” z jej
  // wiekiem. Sama liczba bez niego wyglądałaby jak wynik nowej wizyty. Zmienia `payload` i zwraca wartość do wiersza.
  function zamknijWizyte(payload) {
    var dane = payload && payload.advanced;
    if (!dane) return null;
    // Nowa wizyta powstaje z głównej wersji wizyty, także z „Konfliktem korekt”, więc jej pomiary trzeba tu przeczytać.
    var odczyt = badaniaZapisu(Object.assign({}, payload, { _visitCorrection: null })), k = kontekstZapisu(payload), kontekst = k.kontekst;
    if (!kontekst) {
      if (k.skalar == null) return null;
      kontekst = { version: 1, current: { years: k.skalar, atAgeMonths: k.wiek, dateISO: null, source: 'legacy' }, last: null };
    }
    var z = kontekst.current;
    kontekst = zakonczonaWizyta(kontekst, odczyt, payload.user, k.uid);
    var wlasny = datowane(z) && miesiacBadania(z.atAgeMonths) === k.wiek ? lataKostne(z.years) : odczyt.doWiersza;
    var nowy = Object.assign({}, kontekst, { current: null, last: kontekst.current || kontekst.last || null });
    dane.data = dane.data || {};
    dane.boneAgeContext = nowy;
    dane.data.boneAgeContext = JSON.parse(JSON.stringify(nowy));
    dane.boneAgeYears = null;
    dane.data.boneAgeMonths = nowy.last ? Math.round(nowy.last.years * 12) : null;
    return wlasny;
  }

  // Zapisany wiek kostny wizyty: kontekst (starsze karty go nie mają), sama liczba, wiek przy wizycie i identyfikator pomiaru.
  function kontekstZapisu(payload) {
    var user = payload.user || {}, dane = payload.advanced || {}, lat = num(user.age), mies = num(user.ageMonths);
    var skalar = lataKostne(dane.boneAgeYears);
    if (skalar == null && dane.data && num(dane.data.boneAgeMonths) != null) skalar = lataKostne(num(dane.data.boneAgeMonths) / 12);
    return {
      kontekst: [dane.boneAgeContext, dane.data && dane.data.boneAgeContext].filter(function (k) { return k && k.version === 1; })[0] || null,
      skalar: skalar,
      wiek: lat == null && mies == null ? null : Math.round((lat || 0) * 12 + (mies || 0)),
      uid: typeof user.measurementUid === 'string' && user.measurementUid.trim() ? user.measurementUid
        : payload.visit && payload.visit.visitId ? 'm-visit-' + payload.visit.visitId : null
    };
  }

  // Ten sam odczyt z zapisanej karty pacjenta. Pary punkt–wiersz ustala sejf, tak jak dla tempa.
  // `oceniany`: inny pomiar tej karty niż bieżąca wizyta, np. najnowszy pomiar Historii przy wizycie wpisanej z datą
  // wsteczną. Wszystkie pomiary, także pomiar wizyty, są wtedy zwykłymi pomiarami nie późniejszymi niż oceniany.
  function badaniaZapisu(payload, oceniany) {
    if (!payload || typeof payload !== 'object') return badaniaKostne({});
    // „Konflikt korekt”: sejf nie podaje wtedy pomiarów karty, więc czytamy ją jak historię do sprawdzenia, a nie jak kartę bez pomiarów.
    var warianty = payload._visitCorrection && payload._visitCorrection.alternatives;
    return zbadajZapis(warianty && warianty.length ? Object.assign({}, payload, { growthHistoryReviewRequired: true }) : payload, oceniany).wynik;
  }

  function zbadajZapis(payload, oceniany) {
    var user = payload.user || {}, dane = payload.advanced || {}, historia = w.VildaGrowthHistory;
    // Bez modułu historii (stara strona) nie wiadomo, które pomiary karta ma: czytamy sam kontekst i nie spisujemy kopii.
    var zHistoria = !!historia && typeof historia.tempoMeasurements === 'function';
    var doSprawdzenia = payload.growthHistoryReviewRequired === true, pary = new Map();
    var pacjent = payload.visit && payload.visit.patientId;
    function jego(p) { return aktywny(p) && (!pacjent || !p.patientId || p.patientId === pacjent); }
    var wiersze = !doSprawdzenia && dane.data && Array.isArray(dane.data.measurements) ? dane.data.measurements.filter(jego) : [];
    var punkty = !doSprawdzenia && Array.isArray(payload.ghTherapyPoints) ? payload.ghTherapyPoints.filter(jego) : [];
    var pomiary = zHistoria ? historia.tempoMeasurements(payload, pary) : [];
    function bezWymiarow(p) { return !(num(p.height) > 0) && !(num(p.weight) > 0); }
    var zapis = kontekstZapisu(payload), uid = zapis.uid, miesiacWizyty = zapis.wiek;
    var pomiarBiezacy = { ageMonths: miesiacWizyty, height: num(user.height), weight: num(user.weight), dateISO: user.measuredAtISO || null, uid: uid };
    var paryPunktow = Array.from(pary, function (para) { return { punkt: para[0], pomiar: para[1].row }; });
    // Sejf pomija wiersz z identyfikatorem pomiaru wizyty, bo ten pomiar już liczy. Jego wiek kostny dotyczy tej wizyty.
    var dodatkowe = wiersze.filter(function (r) { return r.ghId == null && (bezWymiarow(r) || !!uid && r.uid === uid); });
    punkty.forEach(function (p) {
      if (!bezWymiarow(p) || uid && p.measurementUid === uid) return;
      var pomiar = p.measurementUid && pomiary.concat(dodatkowe).filter(function (r) { return r.uid === p.measurementUid; })[0];
      if (pomiar) paryPunktow.push({ punkt: p, pomiar: pomiar });
      else dodatkowe.push({ ghId: p.id, ageMonths: miesiacPunktu(p), dateISO: p.dateISO || null, boneAgeYears: p.boneAge, uid: p.measurementUid || null });
    });
    var we = { wizyta: pomiarBiezacy, kontekst: zapis.kontekst, skalar: zapis.skalar, skalarMiesiac: miesiacWizyty,
      pomiary: doSprawdzenia || !zHistoria ? null : pomiary, punkty: punkty, pary: paryPunktow, bezWymiarow: dodatkowe };
    var odczyt = zbadaj(we);
    if (!oceniany) return odczyt;
    // Przy ocenie innego pomiaru wizyta jest jednym z wcześniejszych: ze swoją wartością albo ze swoimi spornymi punktami.
    // Które wpisy są przepisane i które punkty są jej punktami, wiadomo już z odczytu wizyty.
    var sporna = odczyt.wynik.konflikty.some(function (k) { return k.gdzie === 'wizyta' && k.liczona == null; });
    function punktWizyty(r) { return r.ghId != null && odczyt.punktyWizyty.some(function (p) { return String(p.id) === String(r.ghId); }); }
    // Jej własny wiersz historii z tego miesiąca jest już policzony w odczycie wizyty.
    function inny(r) { return !punktWizyty(r) && (r.ghId != null || !uid || r.uid !== uid || miesiacBadania(r.ageMonths) !== miesiacWizyty); }
    we.pomiary = we.pomiary && we.pomiary.filter(inny);
    we.bezWymiarow = dodatkowe.filter(inny);
    if (odczyt.wynik.wizyta || sporna) {
      var pomiarWizyty = { ageMonths: miesiacWizyty, dateISO: pomiarBiezacy.dateISO, boneAgeYears: odczyt.wynik.wizyta && odczyt.wynik.wizyta.lata, uid: uid };
      we.bezWymiarow.push(pomiarWizyty);
      if (odczyt.wynik.wizyta && odczyt.wynik.wizyta.przyjete) odczyt.pierwsze.push(pomiarWizyty);
      // Pole wizyty liczy się przy jej pomiarze, a nie drugi raz z kontekstu.
      if (odczyt.wynik.wizyta && odczyt.wynik.wizyta.zrodlo === 'wizyta') we.kontekst = Object.assign({}, zapis.kontekst, { current: null });
      if (sporna) odczyt.punktyWizyty.forEach(function (p) { paryPunktow.push({ punkt: p, pomiar: pomiarWizyty }); });
    }
    var miesiacOcenianego = miesiacBadania(wiek(oceniany));
    // Ten sam pomiar po identyfikatorze i miesiącu, a dawny bez identyfikatora po wszystkich wymiarach. Kilka takich: żaden.
    var tenSam = (we.pomiary || []).concat(we.bezWymiarow).filter(function (r) {
      if (oceniany.ghId != null || r.ghId != null) return String(oceniany.ghId) === String(r.ghId);
      return miesiacBadania(r.ageMonths) === miesiacOcenianego && (oceniany.uid || null) === (r.uid || null) && (!!r.uid || !bezWymiarow(oceniany) &&
        num(r.height) === num(oceniany.height) && num(r.weight) === num(oceniany.weight) && (r.dateISO || null) === (oceniany.dateISO || null));
    });
    we.wizyta = { ageMonths: wiek(oceniany), dateISO: oceniany.dateISO || null };
    we.innyPomiar = true;
    we.wlasny = tenSam.length === 1 ? tenSam[0] : null;
    we.przepisane = odczyt.wynik.wpisyKopii;
    we.pierwsze = odczyt.pierwsze;
    we.zWizyt = odczyt.zWizyt;
    return zbadaj(we);
  }

  // Starszy zapis może zawierać tylko liczbę i odstęp. Gdy karta
  // przekazała nowszy model (także null przy braku pary), wszystkie
  // teksty muszą użyć właśnie jego. Nie modyfikuj danych wizyty.
  function daneTempa(data) {
    if (!data || data.tempo === undefined) return data;
    var t = data.tempo;
    var v = t && Number.isFinite(t.cmPerYear) ? t.cmPerYear : null;
    var gap = v != null && Number.isFinite(t.gapM) ? t.gapM : null;
    if (v === data.growthVelocity && gap === data.growthVelocityGapM) return data;
    return Object.assign({}, data, { growthVelocity: v, growthVelocityGapM: gap });
  }

  w.VildaTempoWzrastania = {
    version: VERSION,
    P: P,
    PROGI_WIEKOWE: PROGI_WIEKOWE,
    predkosc: predkosc,
    prog: prog,
    ocen: ocen,
    wybierzPare: wybierzPare,
    policz: policz,
    ocenWartosc: ocenWartosc,
    odstep: odstep,
    odcinek: odcinek,
    odcinekWiersza: odcinekWiersza,
    ostatniOdcinek: ostatniOdcinek,
    porownaj: porownaj,
    uporzadkuj: uporzadkuj,
    opisPary: opisPary,
    daneTempa: daneTempa,
    badaniaKostne: badaniaKostne,
    badaniaZapisu: badaniaZapisu,
    zakonczonaWizyta: zakonczonaWizyta,
    zamknijWizyte: zamknijWizyte,
    pozaPrognoza: pozaPrognoza,
    znacznikiBezDaty: znaczniki,
    zapamietajKopie: zapamietajKopie,
    zachowajBezDaty: zachowajBezDaty, polaczZZapisanym: polaczZZapisanym, bezZastapionej: bezZastapionej, scalonyKontekst: scalonyKontekst,
    potwierdzBadanie: potwierdzBadanie,
    poprawionyPomiar: poprawionyPomiar,
    zmienionePunkty: zmienionePunkty,
    odcinki: odcinki,
    ocenaTekst: ocenaTekst,
    odstepTekst: odstepTekst,
    formatuj: formatuj,
    fmtAgeM: fmtAgeM
  };
})(typeof window !== 'undefined' ? window : globalThis);
