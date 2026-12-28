/* vilda_trajectory_analysis.js — automatyczna analiza trajektorii na siatce centylowej (wzrost, masa, BMI).
 *
 * Czytelny modul (nie-minified) wg AGENTS.md §2: cala logika analizy i prezentacji tutaj; zminifikowany
 * vilda_advanced_growth.js jedynie WYWOLUJE window.VildaTrajectoryAnalysis.analyzeAndRenderHtml(input).
 *
 * Zakres v1: analiza WSZYSTKICH kolejnych odcinkow miedzy pomiarami (nie tylko pierwszy→ostatni),
 * dla wzrostu, masy i BMI, z werdyktami odcinkow i podsumowaniem calej trajektorii.
 *
 * ZASADA: moduł NIE wprowadza żadnych nowych progów klinicznych. Wszystkie reguły są odwzorowane 1:1
 * z istniejących, przyjętych miejsc aplikacji:
 *  - statystyka punktu (centyl/SDS): ta sama ścieżka co „Podsumowanie wyników" i panel porównania A→B
 *    (window.advHistoryResolveMetric z fallbackiem Palczewskiej — jak tabStatsAt, PR #59/v386);
 *  - werdykt pary punktów: od SW 1.1.3 (P-WERDYKT rata 1) liczy go WYŁĄCZNIE vilda_werdykt.js
 *    (window.VildaWerdykt) — ten sam kod, który woła panel porównania w vilda_auth_ui.js,
 *    więc słownik i progi ΔSDS nie mogą się już rozjechać między tymi dwoma powierzchniami;
 *  - opis strefy/kanału: identyczny z interpCh panelu (kanały 3/10/25/50/75/90/97);
 *  - czerwona flaga pozycyjna wzrostu: ΔhSDS ≤ −1,0 od pierwszego pomiaru z wieku ≥ 36 mies. na tej samej siatce (PR #64; baza 24 → 36 mies. i warunek siatki od raty T3);
 *  - flaga pozycyjna wzrostu W GÓRĘ (P-RAPORT rata T2): ΔhSDS ≥ +1,0 od pierwszego pomiaru z wieku ≥36 mies.,
 *    z warunkiem niedawności (ostatni odcinek ≥ 6 mies. ma ΔSDS ≥ +0,5) i tej samej siatki; bez banera;
 *  - kontekst flagi w dół (P-TRAJ rata T4): wariant P2/R/P1/P0/D z wieku, stadium Tannera i mpSDS
 *    (redFlag.kontekst) — JEDNO źródło tonu i treści banera karty, panelu, Karty pacjenta, epikryzy i narracji;
 *    od raty 6 werdyktów także wariant G (aktywny kurs GH, od jego startu wzrost nadrabia ≥ +0,2 SDS);
 *  - KURSY leczenia (P-WERDYKT rata 6, audyt 2, decyzja właściciela 2026-09-27): kontekst niesie listę kursów
 *    GH i leczenia otyłości (dotąd jeden przedział od pierwszego „start" do ostatniego „end", z przerwą liczoną
 *    jako leczenie). Kursy GH od P-GH-WZNOWIENIE część 1 (decyzje właściciela 2026-11-20, W1–W3) = ghKursy: granicą
 *    jest samo Zakończenie, bez progu przerwy (therapyIntervals liczone z ghKursy; dotąd przerwa ≥ KURS_PRZERWA_MIN_M
 *    między „end" a kolejnym punktem). Kursy OTYŁOŚCI od P-OTYLOSC-CYKLE rata 4 (decyzje właściciela 2026-09-30, D1/D6) = cykle
 *    leczenia ze wspólnego modułu vilda_cykle_leczenia.js — granicą jest wyłącznie Zakończenie (i Włączenie po
 *    nim), bez progu przerwy; bez modułu cykli dawna reguła (kursyOtylosci). Werdykt
 *    odpowiedzi na leczenie dostaje WYŁĄCZNIE okno leżące w jednym kursie (start ≥ początek − KURS_START_TOL_M,
 *    koniec ≤ koniec kursu, pokrycie ≥ KURS_POKRYCIE_MIN okna); okno mieszane dostaje werdykt populacyjny
 *    z dopiskiem „w tym N mies. na GH / leczenia". Dotąd 6 mies. nakładania w 36-miesięcznym oknie wystarczało,
 *    by całość brzmiała „dobra odpowiedź na GH". Chip leczenia biegnie od pomiaru na starcie do OSTATNIEGO
 *    POMIARU W KURSIE (nie do ostatniego pomiaru w ogóle); po zakończeniu kursu zostaje linią, a nagłówek wraca
 *    do fazy/całości. Faza nie przechodzi przez granicę kursu. Chip masy przechodzi przez nakładkę masa↔BMI;
 *  - tempo wzrastania: od SW 1.0.944 liczy je WYŁĄCZNIE vilda_tempo_wzrastania.js
 *    (window.VildaTempoWzrastania, P-TEMPO) — dobór pary, wzór, drabinka wiekowa i hierarchia
 *    okołopokwitaniowa (Tanner → wiek kostny → reguła generyczna) są tam, ten plik tylko woła.
 * Jedyny własny parametr to strażnik jakości danych SEGMENT_MIN_GAP_M (odcinki krótsze niż 3 mies.
 * są pokazywane, ale bez werdyktu — annualizacja/ocena tak krótkich odstępów jest niestabilna).
 */
(function (w) {
  'use strict';

  var VERSION = '34';

  // ── Parametry (odwzorowane z istniejących progów aplikacji — patrz nagłówek) ──
  var P = {
    SEGMENT_MIN_GAP_M: 3,
    // P-WERDYKT rata 5 (decyzja właściciela 2026-09-27): OSTATNIA FAZA jako nagłówek werdyktu. Werdykt z okna
    // „pierwszy → ostatni pomiar” opisuje przy długiej obserwacji historię, nie stan (pacjent: 32 mies., spadek do
    // 14 lat 3 mies., potem tor stabilny — nagłówek nadal „pogłębianie niedoboru”). Odcinek o |ΔSDS| < FAZA_PLASKI_DSDS
    // jest płaski; faza = maksymalny sufiks odcinków zgodnych z ostatnim (ten sam znak; płaski odcinek KRÓTSZY niż
    // FAZA_MIN_M dołącza jako szum krótkiego odstępu, dłuższy to własne plateau). Faza krótsza niż FAZA_MIN_M nie
    // przejmuje nagłówka. 6 mies. = to samo okno, co niedawność flagi w górę (UPFLAG_RECENT_MIN_M) i ocena tempa.
    FAZA_PLASKI_DSDS: 0.1,
    FAZA_MIN_M: 6,
    // P-WERDYKT rata 6 (audyt 2): kursy leczenia. Pomiar na starcie kursu = ostatni pomiar nie starszy niż
    // KURS_START_TOL_M przed startem (inaczej pierwszy pomiar do KURS_START_TOL_M po starcie); starszy pomiar
    // niósłby miesiące bez leczenia do werdyktu odpowiedzi. Okno „w kursie" musi być pokryte leczeniem
    // co najmniej w połowie (KURS_POKRYCIE_MIN) — odcinek start−5 → start+1 mies. nie jest oceną leczenia.
    // Kursy otyłości (P-OTYLOSC-CYKLE rata 4): tolerancja startu kończy się na końcu POPRZEDNIEGO kursu otyłości
    // (dolnaGranicaStartu) — cykle stykają się (Zakończenie i Włączenie tego samego dnia, R3), więc okno ani pomiar
    // z poprzedniego cyklu nie liczy się jako „w kursie" następnego. Od P-GH-WZNOWIENIE część 1 (W3) to samo
    // przycięcie dostają kursy GH — bez progu przerwy też mogą się stykać.
    // KURS_PRZERWA_MIN_M nie dzieli już kursów GH (P-GH-WZNOWIENIE część 1, W3: granicą kursu GH jest samo
    // Zakończenie — ghKursy). Zostaje w regule zapasowej kursów otyłości (kursyZPrzerwa, strona bez modułu cykli):
    // przerwa krótsza między „end" a kolejnym punktem to ten sam kurs, dłuższa — osobny kurs (ta sama liczba, co próg
    // nakładania redukcji ≥ 3 mies., który się nie zmienia).
    KURS_START_TOL_M: 6,
    KURS_POKRYCIE_MIN: 0.5,
    KURS_PRZERWA_MIN_M: 3,
    // Flaga w dół z wariantem G: od startu aktywnego kursu GH wzrost nadrobił ≥ +0,2 SDS (próg „ruchu"
    // słownika werdyktów) — spadek jest sprzed leczenia i baner nie ma brzmieć jak nierozpoznany niedobór.
    REDFLAG_GH_NADRABIA_DSDS: 0.2,
    REDFLAG_DSDS: -1.0,
    // P-RAPORT rata T3 (decyzja właściciela 2026-09-24): baza flagi w dół od 36 mies. (dotąd 24) i ta sama siatka
    // bazy i końca, jak we fladze w górę. Przesuwanie się po centylach w 2.–3. r.ż. jest częste i fizjologiczne
    // (Mei 2004, doi:10.1542/peds.113.6.e617), reguła „ΔHSDS < −1" od 0–3 lat skierowałaby 34 % zdrowych dzieci
    // (Grote 2007, doi:10.1186/1471-2458-7-77), a szew siatek w 36. mies. sam przesuwa hSDS o 0,15–0,7 SDS.
    REDFLAG_BASE_MIN_M: 36,
    // P-RAPORT rata T2 (decyzje właściciela 2026-09-23): flaga pozycyjna wzrostu W GÓRĘ. Lustro progu
    // (+1,0), ale z bazą od 36 mies. (szczyt centyla konstytucjonalnego przyspieszenia wzrastania
    // przypada na 2.–4. r.ż. — Papadimitriou 2010, doi:10.1210/jc.2010-0895 — a w 36. mies. zmienia się
    // siatka: Palczewska→OLAF, WHO 2006→WHO 2007) i warunkiem NIEDAWNOŚCI: ostatni odcinek ≥ 6 mies.
    // ma ΔSDS ≥ +0,5 (ten sam próg, co słownik werdyktów; Stalman 2015, doi:10.4274/jcrpe.2220:
    // „niedawne przyspieszenie"). Baza i koniec muszą leżeć na tej samej siatce. Flaga jest liczbą
    // opisową dla nagłówka raportu; nie tworzy banera ani werdyktu (asymetria wobec REDFLAG świadoma).
    UPFLAG_DSDS: 1.0,
    UPFLAG_BASE_MIN_M: 36,
    UPFLAG_RECENT_MIN_M: 6,
    UPFLAG_RECENT_DSDS: 0.5,
    // P-SLOWA (punkt 4 audytu) nazwał dwie różne wielkości chodzące pod jednym słowem
    // „istotny"; P-WERDYKT rata 1 przeniósł je razem z regułą werdyktu do vilda_werdykt.js
    // (VildaWerdykt.PROGI.ISTOTNA_DECELERACJA_DSDS = −1,0 dla wzrostu i
    // ISTOTNE_PRZESUNIECIE_DSDS = 0,5 dla masy i BMI). REDFLAG_DSDS poniżej jest z pierwszą
    // z nich celowo równy — epikryza i trajektoria mówią o wzroście jedną liczbą; pilnuje
    // tego tests/unit/slownictwo-werdyktow.test.mjs, już między plikami.
    CLINES: [3, 10, 25, 50, 75, 90, 97],
    CHN: ['<3', '3–10', '10–25', '25–50', '50–75', '75–90', '90–97', '>97'],
    // Progi oceny tempa (drabinka wiekowa, PUB_VELO_MIN 4 cm/rok, okna wieku, świeżość wieku
    // kostnego) mieszkają od SW 1.0.944 w vilda_tempo_wzrastania.js (VildaTempoWzrastania.P).
    TANNER_FRESH_M: 12,         // etap Tannera z rekordu pacjenta użyty tylko, gdy zapisany w ciągu
                                // ostatnich 12 mies. (stadium zmienia się w czasie — strażnik jakości danych)
    // Opóźnione dojrzewanie (Palmert & Dunkel, N Engl J Med 2012;366:443-53, PMID 22296078,
    // doi:10.1056/NEJMcp1109290): brak cech pokwitania u dziewcząt >13 lat / chłopców >14 lat.
    DELAYED_PUB_F_M: 156,
    DELAYED_PUB_M_M: 168,
    // P-TRAJ rata T4 (decyzje właściciela 2026-09-24): kontekst flagi w dół. Okno okołopokwitaniowe od 10 lat
    // (obie płcie, jak nagłówek raportu z raty T3) do progu opóźnionego dojrzewania (DELAYED_PUB_*_M).
    // Konsensus holenderski (Grote 2008, doi:10.1186/1471-2431-8-21, reguły 6–7): w wieku pokwitania spadek
    // ΔHSDS < −1 liczy się tylko przy cechach dojrzewania. Spadek ku celowi rodziców: te same progi, co D0
    // nagłówka raportu (vilda_raport_naglowek.js SPADEK_WZROSTU.KU_CELOWI_*), pilnuje ich test.
    REDFLAG_POKW_OD_M: 120,
    REDFLAG_KU_CELOWI_BAZA: 1.0,
    REDFLAG_KU_CELOWI_DZIS: -1.0
  };

  var METRICS = [
    { key: 'height', param: 'HT', title: 'Wzrost', unit: 'cm', dec: 0 },
    { key: 'weight', param: 'WT', title: 'Waga', unit: 'kg', dec: 1 },
    { key: 'bmi', param: 'BMI', title: 'BMI', unit: '', dec: 1 }
  ];

  // ── Pomocnicze ──

  function num(x) {
    var v = typeof x === 'string' ? parseFloat(x.replace(',', '.')) : x;
    return typeof v === 'number' && isFinite(v) ? v : null;
  }

  function sexMK(s) {
    return String(s == null ? '' : s).trim().toUpperCase() === 'M' ? 'M' : 'K';
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function fmt(v, dec) {
    return (typeof v === 'number' && isFinite(v)) ? v.toFixed(dec).replace('.', ',') : '—';
  }

  // Formaty identyczne z panelem porównania (fmtC/fmtS).
  // Etykieta centyla wg ADV-REPORT-5 (jedna reguła w całej aplikacji): „<1", „>99", inaczej do jedności.
  function fmtC(c) {
    if (c == null || !isFinite(c)) return '—';
    return c < 1 ? '<1' : c > 99 ? '>99' : String(Math.round(c));
  }

  // Znak nadawany PO zaokragleniu wartosci bezwzglednej. Wczesniej znak szedl z surowej
  // wartosci, wiec ΔhSDS −0,04 (czyli brak zmiany) wychodzilo jako „−0,0" — zapis, ktory
  // sugeruje spadek tam, gdzie zadnego kierunku nie ma. Samo zaokraglanie bez zmian
  // (toFixed na wartosci bezwzglednej, jak dotad); zmienia sie wylacznie to, czy zero
  // dostaje znak. Parytet z panelem porownania i epikryza pilnuje format-sds-zero.test.mjs.
  // SDS TEMPA (GROWTH-HV-UI4): 1 miejsce — inna wielkość, format ustalony osobną decyzją właściciela.
  function fmtS(s) {
    if (typeof s !== 'number' || !isFinite(s)) return '—';
    var t = Math.abs(s).toFixed(1);
    return (parseFloat(t) === 0 ? '' : (s > 0 ? '+' : '−')) + t.replace('.', ',');
  }
  // P-SDS etap 3 (decyzja 4): SDS POZYCJI (wzrost, masa, BMI, MPH) zawsze „−1,23" — 2 miejsca,
  // znak, przecinek — tym samym formaterem, co silnik SDS wzrostu (zapas lokalny bez silnika).
  function fmtP(s) {
    if (typeof s !== 'number' || !isFinite(s)) return '—';
    var eng = typeof window !== 'undefined' ? window.VildaSdsWzrostu : null;
    if (eng && typeof eng.fmtSds === 'function') return eng.fmtSds(s);
    var t = Math.abs(s).toFixed(2);
    return (parseFloat(t) === 0 ? '' : (s > 0 ? '+' : '−')) + t.replace('.', ',');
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

  // Wiek w dopełniaczu („względem pomiaru z wieku 3 lat", nie „3 lata") — rata T4.
  function fmtAgeGen(mo) {
    mo = Math.round(mo);
    var y = Math.floor(mo / 12), r = mo % 12;
    var ys = y ? y + (y === 1 ? ' roku' : ' lat') : '';
    var rs = r ? r + ' mies.' : '';
    return ys && rs ? ys + ' ' + rs : (ys || rs || '0 mies.');
  }

  // Kanał centylowy — identycznie jak chan() panelu porównania.
  function chan(c) {
    var k = 0;
    for (var i = 0; i < P.CLINES.length; i++) if (c >= P.CLINES[i]) k++;
    return k;
  }

  function zoneLabel(c) {
    return (c == null || !isFinite(c)) ? '—' : P.CHN[chan(c)];
  }

  // Ton pozycji — identycznie jak toneCent() panelu porównania.
  function toneCent(met, c) {
    if (c == null || !isFinite(c)) return null;
    if (met === 'weight') return (c <= 3 || c >= 97) ? 'danger' : ((c > 3 && c < 10) || (c >= 90 && c < 97)) ? 'warn' : 'normal';
    if (met === 'height') return c <= 3 ? 'danger' : ((c > 3 && c < 10) || c > 97) ? 'warn' : 'normal';
    if (met === 'bmi') return c >= 97 ? 'danger' : ((c >= 85 && c < 97) || c < 5) ? 'warn' : 'normal';
    return (c <= 3 || c >= 97) ? 'danger' : (c <= 5 || c >= 95) ? 'warn' : 'normal';
  }

  // ── Statystyka punktu — wspólna ścieżka aplikacji (jak tabStatsAt panelu, v386) ──

  function statFor(param, value, sex, ageYears, source, population) {
    try {
      var v = num(value);
      if (v == null || v <= 0) return null;
      var g = sexMK(sex);
      var src = source != null && String(source).trim() !== '' ? String(source).toUpperCase() : null;
      var st = null, siatka = null;
      if (typeof w.advHistoryResolveMetric === 'function') {
        var r = w.advHistoryResolveMetric(param, v, g, ageYears, src || 'OLAF', population);
        if (r && r.result && typeof r.result.percentile === 'number' && isFinite(r.result.percentile)) {
          st = r.result;
          siatka = r.source != null && String(r.source).trim() !== '' ? String(r.source).toUpperCase() : null;
        }
      }
      if (!st && src === 'PALCZEWSKA' && typeof w.calcPercentileStatsPal === 'function') {
        var q = w.calcPercentileStatsPal(v, g, ageYears, param);
        if (q && typeof q.percentile === 'number' && isFinite(q.percentile)) { st = q; siatka = 'PALCZEWSKA'; }
      }
      if (!st) return null;
      var sd = (typeof st.sd === 'number' && isFinite(st.sd)) ? st.sd
        : (typeof w.normInv === 'function' ? w.normInv(st.percentile / 100) : null);
      if (typeof sd !== 'number' || !isFinite(sd)) return null;
      return { percentile: st.percentile, sd: sd, siatka: siatka };
    } catch (e) {
      return null;
    }
  }

  // ── Werdykt pary punktów ─────────────────────────────────────────────────────────────
  // P-WERDYKT rata 1: reguła werdyktu nie mieszka już tutaj. Mieszka w vilda_werdykt.js
  // (window.VildaWerdykt) i jest JEDNA dla całej aplikacji — ten moduł i panel „Porównanie
  // z poprzednim pomiarem" w vilda_auth_ui.js wołają dokładnie ten sam kod, zamiast trzymać
  // dwie transkrypcje pilnowane komentarzem „nie zmieniaj bez zmiany tej drugiej".
  //
  // Silnik jest WYMAGANY, bez kopii zapasowej: gdyby go zabrakło, odcinek pokazuje same liczby
  // (ΔSDS, centyle, pasmo) i to jest uczciwsze niż druga kopia reguły, która po pierwszej
  // zmianie klinicznej znowu rozjechałaby się z pierwszą. Nakładki przy braku silnika oddają
  // werdykt nietknięty — ich zadaniem jest tylko zaostrzać, nie tworzyć werdykt.
  // Progi, etykiety i uzasadnienia kliniczne: vilda_werdykt.js i docs/clinical/ALGORITHMS.md.
  function silnikWerdyktu() { return w.VildaWerdykt || null; }

  function verdictForPair(met, sa0, sb0, ca, cb) {
    var S = silnikWerdyktu();
    return S ? S.para(met, sa0, sb0, ca, cb) : null;
  }

  // gm: miesiące terapii GH w odcinku (ocena odpowiedzi od gm>=6); mp: SDS kanału rodzicielskiego
  // (MPH); rd: zamierzona redukcja aktywna w odcinku (panel: nakładanie >=3 mies.; nigdy przy
  // niedoborze ca<10).
  function verdictForPairCtx(met, sa0, sb0, ca, cb, gm, mp, rd, oknoM) {
    var S = silnikWerdyktu();
    return S ? S.zKontekstem(met, sa0, sb0, ca, cb, gm, mp, rd, oknoM) : null;
  }

  function weightBmiOverlayVerdict(v, dW, vB, dB, poziomBmi) {
    var S = silnikWerdyktu();
    return S ? S.nakladkaMasaBmi(v, dW, vB, dB, poziomBmi) : v;
  }

  // Poziom BMI w punkcie końcowym odcinka — wsad hamulca catch-upu (P-WERDYKT rata 3).
  // Wskaźnik Cole'a liczy WYŁĄCZNIE silnik BMI (VildaBmi.cole, P-BMI): ten moduł podaje mu
  // wartość BMI i wiek punktu, a sam wzoru nie zna. Brak silnika albo brak danych = null,
  // czyli ramię Cole'a milczy; ramię centyla działa dalej.
  function poziomBmiPunktu(pt, sex, source, population) {
    if (!pt) return null;
    var centyl = typeof pt.c === 'number' && isFinite(pt.c) ? pt.c : null;
    var cole = null;
    try {
      var B = w.VildaBmi;
      if (B && typeof B.cole === 'function' && typeof pt.value === 'number' && isFinite(pt.value)) {
        var r = B.cole({ bmi: pt.value, wiekMies: pt.ageMonths, plec: sex, zrodlo: source, populacja: population });
        if (r && typeof r.cole === 'number' && isFinite(r.cole)) cole = r.cole;
      }
    } catch (e) { cole = null; }
    return { centyl: centyl, cole: cole };
  }

  function bmiSpeedOverlayVerdict(v, d, gapM) {
    var S = silnikWerdyktu();
    return S ? S.nakladkaPredkosciBmi(v, d, gapM) : v;
  }

  function heightPositionOverlayVerdict(v, cb, mp, sa0, ghOn) {
    var S = silnikWerdyktu();
    return S ? S.nakladkaPozycjaWzrostu(v, cb, mp, sa0, ghOn) : v;
  }

  // Zastosowanie nakładki do gotowych metryk: odcinki wagi parowane z odcinkami BMI po wieku
  // granic; po zmianach przeliczany jest najpoważniejszy odcinek wagi (ta sama reguła co
  // w analyzeMetric). Od raty 6 werdyktów także okno chipu leczenia masy przechodzi przez nakładkę
  // (audyt 2, A7: chip masy brzmiał „stabilnie" przy BMI 95c, bo omijał regułę poziomu z raty 5).
  function applyWeightBmiConsistency(metrics, sex, source, ctx, population) {
    var wt = null, bm = null;
    metrics.forEach(function (m) {
      if (m.metric === 'weight') wt = m;
      else if (m.metric === 'bmi') bm = m;
    });
    if (!wt || !bm) return;
    function bmiSegFor(a0, b0) {
      for (var i = 0; i < bm.segments.length; i++) {
        var s = bm.segments[i];
        if (s.a.ageMonths === a0 && s.b.ageMonths === b0) return s;
      }
      return null;
    }
    var changed = false;
    wt.segments.forEach(function (s) {
      if (!s.verdict) return;
      var bs = bmiSegFor(s.a.ageMonths, s.b.ageMonths);
      if (!bs || !bs.verdict) return;
      var nv = weightBmiOverlayVerdict(s.verdict, s.dSds, bs.verdict, bs.dSds,
        poziomBmiPunktu(bs.b, sex, source, population));
      if (nv !== s.verdict) { s.verdict = nv; changed = true; }
    });
    if (wt.total && bm.total
      && wt.first.ageMonths === bm.first.ageMonths && wt.last.ageMonths === bm.last.ageMonths) {
      var dW = Math.round(100 * (wt.last.sd - wt.first.sd)) / 100;
      var dB = Math.round(100 * (bm.last.sd - bm.first.sd)) / 100;
      wt.total = weightBmiOverlayVerdict(wt.total, dW, bm.total, dB,
        poziomBmiPunktu(bm.last, sex, source, population));
    }
    // P-WERDYKT rata 5: ta sama nakładka dla okien fazy masy (faza i „wcześniej”) — werdykt BMI liczony dla
    // tego samego okna tą samą ścieżką (kontekst + nakładka prędkości), bez zgadywania, gdy BMI nie ma punktu.
    function bmiPunkt(ageM) {
      for (var k = 0; k < bm.series.length; k++) if (bm.series[k].ageMonths === ageM) return bm.series[k];
      return null;
    }
    function nalozNaOkno(okno) {
      if (!okno || !okno.verdict) return;
      var ba = bmiPunkt(okno.a.ageMonths), bb = bmiPunkt(okno.b.ageMonths);
      if (!ba || !bb) return;
      var r = pairVerdictInContext('bmi', ba, bb, ctx);
      var dB2 = Math.round(100 * (bb.sd - ba.sd)) / 100;
      var vB = r && r.v ? bmiSpeedOverlayVerdict(r.v, dB2, bb.ageMonths - ba.ageMonths) : null;
      if (!vB) return;
      okno.verdict = weightBmiOverlayVerdict(okno.verdict, okno.dSds, vB, dB2, poziomBmiPunktu(bb, sex, source, population));
    }
    if (wt.faza && !wt.faza.zaKrotka) { nalozNaOkno(wt.faza); nalozNaOkno(wt.faza.wczesniej); }
    if (wt.treatment) nalozNaOkno(wt.treatment);
    if (changed) {
      var sev = { bad: 2, warn: 1 }, worst = null;
      wt.segments.forEach(function (s) {
        if (!s.verdict || !sev[s.verdict.t]) return;
        if (!worst || sev[s.verdict.t] > sev[worst.verdict.t] ||
          (sev[s.verdict.t] === sev[worst.verdict.t] && Math.abs(s.dSds) > Math.abs(worst.dSds))) worst = s;
      });
      wt.worst = worst;
    }
  }

  // Nakładanie się przedziału kontekstu (w miesiącach wieku; b==null → trwa nadal) z odcinkiem [a0,b0].
  function overlapM(intv, a0, b0) {
    if (!intv || intv.a == null || !isFinite(intv.a)) return 0;
    var x0 = Math.max(a0, intv.a);
    var x1 = Math.min(b0, intv.b == null || !isFinite(intv.b) ? b0 : intv.b);
    return Math.max(0, x1 - x0);
  }

  // Kontekst typowanej oceny pozostaje dostępny dla opisów również wtedy, gdy
  // brak kwalifikującej się osi gonadalnej. Nie wyprowadzamy etapu z P ani legacy.
  function copyAssessmentContext(raw) {
    if (!raw || typeof raw !== 'object') return null;
    try { return JSON.parse(JSON.stringify(raw)); } catch (e) { return null; }
  }

  function normalizeContext(raw, sex) {
    if (!raw || typeof raw !== 'object') return null;
    var mp = typeof raw.mpSds === 'number' && isFinite(raw.mpSds) ? raw.mpSds : null;
    var gh = raw.gh && raw.gh.a != null && isFinite(raw.gh.a) ? { a: raw.gh.a, b: raw.gh.b != null && isFinite(raw.gh.b) ? raw.gh.b : null } : null;
    var red = raw.red && raw.red.a != null && isFinite(raw.red.a) ? { a: raw.red.a, b: raw.red.b != null && isFinite(raw.red.b) ? raw.red.b : null, label: raw.red.label || null } : null;
    // Rata 6: lista kursów; bez niej pojedynczy przedział jest jednym kursem (stare wywołania i testy).
    var ghKursy = kursyZListy(raw.ghKursy, gh), redKursy = kursyZListy(raw.redKursy, red);
    var ts = num(raw.tannerStage);
    ts = ts != null && ts >= 1 && ts <= 5 ? Math.round(ts) : null;
    // Jawny rodzaj musi oznaczać właściwą oś gonadalną; P nie zastępuje G/Th.
    if (Object.prototype.hasOwnProperty.call(raw, 'tannerKind')) {
      var code = String(sex == null ? '' : sex).trim().toUpperCase();
      var expected = code === 'M' ? 'G' : code === 'F' || code === 'K' ? 'Th' : null;
      if (!expected || raw.tannerKind !== expected || typeof raw.tannerStage !== 'number'
        || Math.floor(raw.tannerStage) !== raw.tannerStage) ts = null;
    }
    var tsAt = num(raw.tannerAtAgeMonths);
    var assessmentContext = copyAssessmentContext(raw.assessmentContext);
    var ba = null;
    if (raw.boneAge && num(raw.boneAge.baMonths) != null && num(raw.boneAge.baMonths) > 0) {
      ba = { baMonths: num(raw.boneAge.baMonths), atAgeMonths: num(raw.boneAge.atAgeMonths) };
      if (raw.boneAge.przyjete === true) ba.przyjete = true;
    }
    if (mp == null && !gh && !red && ts == null && !ba && !assessmentContext) return null;
    var out = { mpSds: mp, gh: gh, red: red, ghKursy: ghKursy, redKursy: redKursy, tannerStage: ts, tannerAtAgeMonths: tsAt, tannerStale: !!raw.tannerStale, tannerStaleStage: raw.tannerStaleStage || null, assessmentContext: assessmentContext, boneAge: ba };
    if (Object.prototype.hasOwnProperty.call(raw, 'tannerKind')) out.tannerKind = raw.tannerKind;
    return out;
  }
  function kursyZListy(lista, pojedynczy) {
    var out = [];
    if (Array.isArray(lista)) {
      lista.forEach(function (k) {
        if (!k || k.a == null || !isFinite(k.a)) return;
        out.push({ a: k.a, b: k.b != null && isFinite(k.b) ? k.b : null, label: k.label || null });
      });
    }
    if (!out.length && pojedynczy) out.push({ a: pojedynczy.a, b: pojedynczy.b, label: pojedynczy.label || null });
    out.sort(function (x, y) { return x.a - y.a; });
    return out;
  }
  // Kursy z kontekstu ('gh' | 'red'); zapas dla kontekstu spoza normalizeContext (sam przedział).
  function kursyZ(cx, key) {
    if (!cx) return [];
    var lista = cx[key + 'Kursy'];
    if (Array.isArray(lista) && lista.length) return lista;
    var jeden = cx[key];
    return jeden && jeden.a != null && isFinite(jeden.a) ? [jeden] : [];
  }
  function overlapKursy(kursy, a0, b0) {
    var s = 0;
    for (var i = 0; i < kursy.length; i++) s += overlapM(kursy[i], a0, b0);
    return s;
  }
  // P-OTYLOSC-CYKLE rata 4: dolna granica tolerancji startu kursu OTYŁOŚCI = max(start − KURS_START_TOL_M, koniec
  // POPRZEDNIEGO kursu). Cykle leczenia otyłości stykają się (Zakończenie i Włączenie tego samego dnia lub miesiąca, R3);
  // bez przycięcia okno albo pomiar z poprzedniego cyklu (do 6 mies. przed startem) liczyłby się jako „w kursie"
  // następnego leku. Poprzedni kurs wyznacza posortowana po starcie lista kursów w miejscu użycia (kontekst spoza
  // normalizeContext nie musi być posortowany; lista w kontekście nie dostaje nowych pól). Koniec poprzedniego kursu
  // późniejszy niż start (niespójne wieki punktów) przycina najwyżej do startu. Przycięcie dotyczy każdej listy kursów
  // otyłości, także z reguły zapasowej (strona bez modułu cykli: kursy rozdziela tam przerwa ≥ KURS_PRZERWA_MIN_M, więc
  // przycięcie zmienia wynik tylko przy przerwie krótszej niż KURS_START_TOL_M). Od P-GH-WZNOWIENIE część 1 (W3) także
  // kursów GH: granicą jest samo Zakończenie, więc wznowienie po krótkiej przerwie styka się z poprzednim kursem; przy
  // jednym kursie (brak poprzedniego) granica = start − KURS_START_TOL_M, jak dotąd.
  function dolnaGranicaStartu(k, kursy) {
    var dol = k.a - P.KURS_START_TOL_M;
    var srt = (Array.isArray(kursy) ? kursy : []).map(function (x, i) { return { k: x, i: i }; })
      .filter(function (x) { return x.k && x.k.a != null && isFinite(x.k.a); })
      .sort(function (x, y) { return x.k.a - y.k.a || x.i - y.i; });
    for (var j = 0; j < srt.length; j++) {
      if (srt[j].k !== k) continue;
      var pop = j > 0 ? srt[j - 1].k : null;
      if (pop && pop.b != null && isFinite(pop.b)) dol = Math.max(dol, Math.min(pop.b, k.a));
      break;
    }
    return dol;
  }
  // Kurs, w którym okno [a0,b0] leży W CAŁOŚCI (parametry KURS_* w P). null = okno poza kursem albo mieszane.
  // przytnij = true (kursy otyłości, od P-GH-WZNOWIENIE część 1 także GH): tolerancja startu nie sięga przed koniec
  // poprzedniego kursu (dolnaGranicaStartu).
  function kursOkna(kursy, a0, b0, przytnij) {
    if (!(b0 > a0)) return null;
    for (var i = 0; i < kursy.length; i++) {
      var k = kursy[i];
      if (a0 < (przytnij ? dolnaGranicaStartu(k, kursy) : k.a - P.KURS_START_TOL_M)) continue;
      if (k.b != null && b0 > k.b) continue;
      if (overlapM(k, a0, b0) < P.KURS_POKRYCIE_MIN * (b0 - a0)) continue;
      return k;
    }
    return null;
  }
  // Pomiar na starcie kursu i ostatni pomiar w kursie (reguła KURS_START_TOL_M). null, gdy brak pomiaru startowego.
  // kursy: lista, z której dolnaGranicaStartu bierze koniec poprzedniego kursu (otyłość; od P-GH-WZNOWIENIE część 1
  // także GH); bez niej — tolerancja start − KURS_START_TOL_M, jak dotąd.
  function oknoKursu(kurs, series, kursy) {
    if (!kurs || !series || !series.length) return null;
    var tb = null, te = null, i;
    var dol = kursy ? dolnaGranicaStartu(kurs, kursy) : kurs.a - P.KURS_START_TOL_M;
    for (i = 0; i < series.length; i++) {
      if (series[i].ageMonths >= dol && series[i].ageMonths <= kurs.a) tb = series[i];
    }
    if (!tb) for (i = 0; i < series.length; i++) {
      if (series[i].ageMonths > kurs.a && series[i].ageMonths <= kurs.a + P.KURS_START_TOL_M) { tb = series[i]; break; }
    }
    if (!tb) return null;
    if (kurs.b == null) te = series[series.length - 1];
    else for (i = 0; i < series.length; i++) { if (series[i].ageMonths <= kurs.b) te = series[i]; }
    if (!te || te === tb || te.ageMonths <= tb.ageMonths) return null;
    return { a: tb, b: te, aktywne: kurs.b == null };
  }

  // ── Kontekst kliniczny — JEDEN budowniczy dla wszystkich kart (P-OSTATNI-2b, 2026-09-17) ──
  // Transkrypcja 1:1 tego, co Karta pacjenta liczyla dotad inline (vilda_auth_ui.js, `_vildaCmpCtx`),
  // a strona glowna i karta porownania z poprzednim pomiarem nie liczyly wcale:
  //  - odcinek terapii GH / leczenia otylosci z punktow monitora (typy start/continue/end; wiek punktu
  //    = ageYears*12 + ageMonths; start = pierwszy punkt „start" albo najmlodszy; koniec = ostatni
  //    „end", a bez „end" terapia trwa — b = null); od raty 6 werdyktow obok koperty lista KURSOW:
  //    GH — therapyIntervals z ghKursy (od P-GH-WZNOWIENIE czesc 1 granica = samo Zakonczenie; dotad Zakonczenie
  //    + przerwa >= KURS_PRZERWA_MIN_M), otylosc — od P-OTYLOSC-CYKLE rata 4 cykle z VildaCykleLeczenia
  //    (kursyOtylosci; bez modulu cykli — kursyZPrzerwa, regula sprzed raty 4);
  //  - etykieta redukcji: nazwa preparatu z ostatniego punktu (lub pierwszego „start"), bez dopisku
  //    w nawiasie / po mysliniku; bez preparatu — „otyłość";
  //  - mpSDS: MPH z wzrostow rodzicow (Tanner 1970: dziewczeta (ojciec − 13 + matka)/2, chlopcy
  //    (matka + 13 + ojciec)/2) na siatce zrodla w wieku 18 lat — ta sama sciezka, co Karta pacjenta
  //    (advHistoryCalcAnthroStatsForSource), z zapasem w statFor tego modulu.
  function therapyAgeM(p) { return Math.round((num(p.ageYears) || 0) * 12 + (num(p.ageMonths) || 0)); }
  function therapyPointsOf(points) {
    return (Array.isArray(points) ? points : []).filter(function (p) {
      return p && (p.type === 'start' || p.type === 'continue' || p.type === 'end');
    });
  }
  // P-GH-WZNOWIENIE, część 1 (decyzje właściciela 2026-11-20, W1–W3): KURSY leczenia GH — JEDNO źródło dla Karty
  // pacjenta (vilda_auth_ui.js: podsumowanie, „Dane analityczne”, trend dawki, pas na siatkach, panele trajektorii
  // i porównania) i analizy trajektorii (therapyIntervals). Punkty GH (start | continue | end) z wiekiem > 0 (punkt bez
  // wieku nie ma miejsca na osi czasu — jak dotąd w therapyIntervals), posortowane po wieku w pełnych miesiącach
  // (ageYears*12 + ageMonths) STABILNIE, więc wynik nie zależy od kolejności tablicy (scalone duplikaty i oba formularze
  // monitora dopisują punkty na koniec). Przy RÓWNYM wieku (punkty GH nie mają daty — tylko pełne miesiące): najpierw
  // Kontynuacja, potem Zakończenie, potem Włączenie, a w obrębie typu kolejność tablicy — Kontynuacja z miesiąca
  // Zakończenia (np. późny wynik dopisany po Zakończeniu) zostaje w zamykanym kursie, a Włączenie z miesiąca Zakończenia
  // otwiera nowy kurs. Granicą kursu jest SAMO Zakończenie (W3, bez progu przerwy
  // KURS_PRZERWA_MIN_M — jak cykle leczenia otyłości): kurs zaczyna pierwszy punkt albo pierwszy punkt po „end", „end"
  // zamyka kurs. Drugie „start" w otwartym kursie (np. scalone duplikaty) nie dzieli kursu; Włączeniem kursu jest
  // pierwsze. Zakończenie tuż po Zakończeniu (bez Włączenia ani Kontynuacji między nimi — zdublowany wpis, np. po scaleniu
  // dwóch rekordów) nie otwiera kursu zerowej długości i nie przesuwa końca: zostaje w kursie, który zamknęło pierwsze
  // Zakończenie (przerwa po nim nie liczy się jako leczenie — jak dotąd w miesiącach kursów).
  // Kurs: { numer: 1..N, a: wiek pierwszego punktu, b: wiek Zakończenia albo null, active: b == null, label: preparat
  // z ostatniego punktu z preparatem (jak dotąd), punkty: [posortowane obiekty z tablicy], wlaczenie: pierwszy „start"
  // w kursie albo null }. Kurs bez Włączenia po zamkniętym kursie = „Kontynuacja po Zakończeniu bez nowego Włączenia”
  // (W2: Karta — stan „aktywne”, bez czasu, przyrostu i ΔhSDS; trajektoria — zwykły kurs, jak kurs bez Włączenia
  // w cyklach otyłości). Jedyny kurs bez Włączenia = P-GH-BEZ-STARTU (bez zmian).
  function ghKursy(punkty) {
    try {
      var RANGA = { 'continue': 0, 'end': 1, 'start': 2 };
      var pts = therapyPointsOf(punkty).map(function (p, i) { return { p: p, i: i, m: therapyAgeM(p), r: RANGA[p.type] || 0 }; })
        .filter(function (x) { return x.m > 0; })
        .sort(function (x, y) { return x.m - y.m || x.r - y.r || x.i - y.i; });
      var out = [], cur = null;
      for (var j = 0; j < pts.length; j++) {
        var p = pts[j].p, age = pts[j].m;
        var zdublowaneZakonczenie = !!cur && cur.b != null && p.type === 'end';
        if (!cur || (cur.b != null && !zdublowaneZakonczenie)) {
          cur = { numer: out.length + 1, a: age, b: null, active: true, label: null, punkty: [], wlaczenie: null };
          out.push(cur);
        }
        cur.punkty.push(p);
        if (p.type === 'start' && !cur.wlaczenie) cur.wlaczenie = p;
        if (p.type === 'end' && !zdublowaneZakonczenie) cur.b = age;
        var d = drugShortName(p.drug);
        if (d) cur.label = d;
      }
      out.forEach(function (k) { k.active = k.b == null; });
      return out;
    } catch (e) { return []; }
  }
  // Rata 6: KURSY leczenia GH w kontekście werdyktów — od P-GH-WZNOWIENIE część 1 liczone z ghKursy (granica = samo
  // Zakończenie); kształt {a, b, label, active} dla dotychczasowych odbiorców bez zmian.
  function therapyIntervals(points) {
    return ghKursy(points).map(function (k) { return { a: k.a, b: k.b, label: k.label, active: k.active }; });
  }
  // Reguła kursów sprzed P-GH-WZNOWIENIE (rata 6): punkty posortowane po wieku; kurs otwiera pierwszy punkt (albo punkt
  // po zamkniętym kursie z przerwą ≥ KURS_PRZERWA_MIN_M), zamyka punkt „end". Punkt po „end" z krótszą przerwą wraca do
  // tego samego kursu. Etykieta kursu = preparat z jego ostatniego punktu. Kursów GH już nie liczy (ghKursy); zostaje
  // WYŁĄCZNIE jako zapas kursyOtylosci (strona bez modułu cykli) — zachowanie sprzed P-OTYLOSC-CYKLE rata 4, bez zmian.
  function kursyZPrzerwa(points) {
    try {
      var pts = therapyPointsOf(points).filter(function (p) { return therapyAgeM(p) > 0; })
        .sort(function (x, y) { return therapyAgeM(x) - therapyAgeM(y); });
      var out = [], cur = null;
      for (var i = 0; i < pts.length; i++) {
        var p = pts[i], age = therapyAgeM(p);
        if (cur && cur.b != null) {
          if (age - cur.b >= P.KURS_PRZERWA_MIN_M) cur = null;
          else cur.b = null;
        }
        if (!cur) { cur = { a: age, b: null, label: null }; out.push(cur); }
        if (p.type === 'end') cur.b = age;
        var d = drugShortName(p.drug);
        if (d) cur.label = d;
      }
      out.forEach(function (k) { k.active = k.b == null; });
      return out;
    } catch (e) { return []; }
  }
  // P-OTYLOSC-CYKLE rata 4 (decyzje właściciela 2026-09-30, D1 i D6): KURSY LECZENIA OTYŁOŚCI = cykle leczenia
  // ze wspólnego modułu vilda_cykle_leczenia.js (VildaCykleLeczenia.podziel) — ten sam podział, który widzą monitor
  // DocPro, Karta pacjenta i „Postępy". Granicą jest WYŁĄCZNIE Zakończenie (i Włączenie po nim), bez progu przerwy
  // KURS_PRZERWA_MIN_M: Zakończenie i nowe Włączenie tego samego dnia to dwa kursy (zmiana leku), a Kontynuacja
  // po Zakończeniu w starym zapisie — kurs bez Włączenia. Kolejność kursów = kolejność cykli (po datach, gdy datę
  // ma każdy punkt, inaczej po wieku — reguła modułu cykli). Kurs: a = wiek pierwszego punktu cyklu z wiekiem > 0;
  // b = zakończony cykl ? wiek Zakończenia (Zakończenie bez wieku → najstarszy wiek > 0 w cyklu) : null; cykl bez
  // żadnego punktu z wiekiem > 0 pominięty (jak punkty z wiekiem 0 w ghKursy); etykieta = preparat
  // ostatniego punktu cyklu z lekiem (bez leku null). Cykl bez Włączenia i cykl z niezgodnością zapisu (np. dwa
  // Włączenia) to ZWYKŁY kurs: werdykt BMI-SDS trajektorii nie jest oceną odpowiedzi wg ChPL (tę Karta pacjenta
  // wstrzymuje przy niezgodnym zapisie), więc tutaj nic nie jest wstrzymywane.
  // Moduł cykli czytany w chwili wywołania — na 6 z 8 stron ładuje się PO tym pliku. Bez modułu albo przy wyjątku
  // w podziel: reguła sprzed raty 4 (kursyZPrzerwa — dawne therapyIntervals). GH: ghKursy (P-GH-WZNOWIENIE).
  function kursyOtylosci(points) {
    var C;
    try { C = w.VildaCykleLeczenia || null; } catch (e0) { C = null; }
    if (!C || typeof C.podziel !== 'function') return kursyZPrzerwa(points);
    try {
      var podzial = C.podziel(therapyPointsOf(points));
      if (!podzial || !Array.isArray(podzial.cykle)) return kursyZPrzerwa(points);
      var out = [];
      podzial.cykle.forEach(function (c) {
        var pts = c && Array.isArray(c.punkty) ? c.punkty : [];
        var a = null, najstarszy = null, label = null;
        pts.forEach(function (p) {
          var m = therapyAgeM(p);
          if (m > 0) {
            if (a == null) a = m;
            if (najstarszy == null || m > najstarszy) najstarszy = m;
          }
          var d = drugShortName(p.drug);
          if (d) label = d;
        });
        if (a == null) return;
        var b = null;
        if (c.stan === 'zakonczony' && c.zakonczenie) {
          var mz = therapyAgeM(c.zakonczenie);
          b = mz > 0 ? mz : najstarszy;
        }
        out.push({ a: a, b: b, label: label, active: b == null });
      });
      return out;
    } catch (e) { return kursyZPrzerwa(points); }
  }
  // Przedział-koperta (pierwszy start → ostatni koniec) — zachowany dla starszych konsumentów; werdykty liczą
  // na kursach (od P-OTYLOSC-CYKLE rata 4 także pasek kontekstu panelu porównania w Karcie pacjenta).
  function therapyInterval(points) {
    var k = therapyIntervals(points);
    if (!k.length) return null;
    var last = k[k.length - 1];
    return { a: k[0].a, b: last.b, active: last.b == null };
  }
  function drugShortName(drug) {
    var a = String(drug == null ? '' : drug).trim();
    if (a === '– wybierz –') a = '';
    if (!a) return '';
    var n = a.split(' (')[0].split(' –')[0].split(' - ')[0].trim();
    return n || a;
  }
  function reductionLabel(points) {
    try {
      var pts = therapyPointsOf(points);
      if (!pts.length) return 'otyłość';
      var last = pts.slice().sort(function (x, y) { return therapyAgeM(x) - therapyAgeM(y); }).pop();
      var first = null;
      for (var i = 0; i < pts.length; i++) if (pts[i].type === 'start') { first = pts[i]; break; }
      return drugShortName(last && last.drug) || drugShortName(first && first.drug) || 'otyłość';
    } catch (e) { return 'otyłość'; }
  }
  function sexFM(s) {
    var t = String(s == null ? '' : s).trim().toUpperCase();
    return t === 'M' ? 'M' : t === 'F' || t === 'K' ? 'F' : null;
  }
  function mphFromParents(motherCm, fatherCm, sex) {
    var m = num(motherCm), f = num(fatherCm), g = sexFM(sex);
    if (!(m > 0) || !(f > 0) || !g) return null; // 0 cm = brak danych, jak puste pole
    return g === 'F' ? (f - 13 + m) / 2 : (m + 13 + f) / 2;
  }
  function mphStats(mph, sex, source, population) {
    var v = num(mph);
    if (v == null || v <= 0) return null;
    var g = sexFM(sex) || 'F';
    var src = source != null && String(source).trim() !== '' ? String(source).toUpperCase() : null;
    var st = null;
    // P-OSTATNI-2c: mpSDS ma JEDNA sciezke w rdzeniu (vildaMpSdsStats — regula siatek, jak kolumna
    // „hSDS − mpSDS" i targetStats karty). Jej wynik jest OSTATECZNY — takze null (P-OSTATNI-2d:
    // brak mpSDS u pacjenta z zespolem Downa); starsze drogi to zapas tylko na stronach bez app.js.
    if (typeof w.vildaMpSdsStats === 'function') {
      try { st = w.vildaMpSdsStats(v, g, src, population); } catch (e) { st = null; }
    } else {
      try {
        if (typeof w.advHistoryCalcAnthroStatsForSource === 'function') st = w.advHistoryCalcAnthroStatsForSource(v, g, 18, 'HT', src || 'OLAF');
      } catch (e2) { st = null; }
      if (!st) st = statFor('HT', v, g, 18, src, population);
    }
    if (!st || typeof st.sd !== 'number' || !isFinite(st.sd)) return null;
    return { sd: st.sd, c: typeof st.percentile === 'number' && isFinite(st.percentile) ? st.percentile : null };
  }
  // input: { ghTherapyPoints, obesityTherapyPoints, mpSds?, motherHeightCm?, fatherHeightCm?, sex, source,
  //          tannerStage?, boneAge? } → { mpSds, mph, mphC, gh:{a,b}|null, red:{a,b,label}|null, ... } | null
  function buildClinicalContext(input) {
    var inp = input && typeof input === 'object' ? input : {};
    var out = { mpSds: null, mph: null, mphC: null, gh: null, red: null };
    var ghK = therapyIntervals(inp.ghTherapyPoints);
    if (ghK.length) {
      out.gh = { a: ghK[0].a, b: ghK[ghK.length - 1].b };
      out.ghKursy = ghK.map(function (k) { return { a: k.a, b: k.b, label: null }; });
    }
    // P-OTYLOSC-CYKLE rata 4: kursy otyłości = cykle leczenia (kursyOtylosci). Koperta `red` jak dotąd (pierwszy
    // kurs → koniec ostatniego, etykieta z reductionLabel). Kurs bez leku dostaje „otyłość", nie lek INNEGO kursu
    // (dotąd etykietę globalną). Kształt wpisu {a, b, label} bez nowych pól.
    var rdK = kursyOtylosci(inp.obesityTherapyPoints);
    if (rdK.length) {
      out.red = { a: rdK[0].a, b: rdK[rdK.length - 1].b, label: reductionLabel(inp.obesityTherapyPoints) };
      out.redKursy = rdK.map(function (k) { return { a: k.a, b: k.b, label: k.label || 'otyłość' }; });
    }
    var mp = num(inp.mpSds);
    if (mp != null && inp.population !== 'DS') out.mpSds = mp;
    else {
      var mph = mphFromParents(inp.motherHeightCm, inp.fatherHeightCm, inp.sex);
      if (mph != null) {
        out.mph = mph;
        var st = inp.population === 'DS' ? null : mphStats(mph, inp.sex, inp.source, inp.population);
        if (st) { out.mpSds = st.sd; out.mphC = st.c; }
      }
    }
    var ts = num(inp.tannerStage);
    if (ts != null) out.tannerStage = ts;
    if (inp.tannerKind != null) out.tannerKind = inp.tannerKind;
    if (inp.tannerAtAgeMonths != null) out.tannerAtAgeMonths = num(inp.tannerAtAgeMonths);
    if (inp.assessmentContext) out.assessmentContext = copyAssessmentContext(inp.assessmentContext);
    if (inp.boneAge && typeof inp.boneAge === 'object') out.boneAge = inp.boneAge;
    if (out.mpSds == null && !out.gh && !out.red && out.tannerStage == null && !out.boneAge && !out.assessmentContext) return null;
    return out;
  }
  // Werdykt pary w kontekscie — JEDNA sciezka dla odcinkow trajektorii, Karty pacjenta i karty
  // porownania z poprzednim pomiarem. a/b: {sd, c, ageMonths}. GH liczone tylko dla wzrostu (odpowiedz
  // na terapie przy >=6 mies. nakladania w odcinku), redukcja tylko dla wagi/BMI (nakladanie >=3 mies.),
  // nakladka pozycyjna wzrostu poza GH. Zwraca {v, ghOn, rdOn, ghM, mphOn}.
  // Rata 6: (1) krótkie okno wzrostu z dużą zmianą → „do weryfikacji pomiaru" przed każdą regułą;
  // (2) odpowiedź na leczenie tylko dla okna W JEDNYM KURSIE (kursOkna), liczona na rok (oknoM do silnika);
  // (3) okno w kursie GH krótsze niż GH_OKNO_MIN_M → „za wcześnie na ocenę"; (4) okno mieszane → werdykt
  // populacyjny/MPH z dopiskiem „w tym N mies. na GH / leczenia". Zwraca też `kurs` (do granic faz).
  function pairVerdictInContext(met, a, b, ctx) {
    var cx = ctx && typeof ctx === 'object' ? ctx : null;
    var S = silnikWerdyktu();
    var oknoM = b.ageMonths - a.ageMonths;
    var kr = S && typeof S.krotkieOkno === 'function' ? S.krotkieOkno(met, a.sd, b.sd, oknoM) : null;
    if (kr) return { v: kr, ghOn: false, rdOn: false, ghM: 0, mphOn: false, kurs: null, mieszane: false, dopisek: '', krotkie: true };
    if (!cx) {
      var v0 = verdictForPair(met, a.sd, b.sd, a.c, b.c);
      if (met === 'height') v0 = heightPositionOverlayVerdict(v0, b.c, null, a.sd, false);
      if (met !== 'height' && S) {
        var ek0 = ekstraZ(a, b, oknoM);
        if ((!v0 || v0.t !== 'bad') && typeof S.ruchKrotkieOkno === 'function') { var rk0 = S.ruchKrotkieOkno(met, a.sd, b.sd, a.c, b.c, oknoM, ek0); if (rk0) v0 = rk0; }
        if (v0 && v0.t !== 'bad' && typeof S.strazTempaRedukcji === 'function') { var st0 = S.strazTempaRedukcji(met, a.sd, b.sd, a.c, oknoM, ek0); if (st0) v0 = st0; }
      }
      return { v: v0, ghOn: false, rdOn: false, ghM: 0, mphOn: false, kurs: null, mieszane: false, dopisek: '', krotkie: false };
    }
    var mp = typeof cx.mpSds === 'number' && isFinite(cx.mpSds) ? cx.mpSds : null;
    var kursyGH = met === 'height' ? kursyZ(cx, 'gh') : [];
    var kursyRd = met !== 'height' ? kursyZ(cx, 'red') : [];
    // P-OTYLOSC-CYKLE rata 4: kursy otyłości (cykle) mogą się stykać — tolerancja startu do końca poprzedniego kursu.
    // P-GH-WZNOWIENIE część 1 (W3): kursy GH też (granica = samo Zakończenie) — to samo przycięcie.
    var kG = kursOkna(kursyGH, a.ageMonths, b.ageMonths, true);
    var kR = kursOkna(kursyRd, a.ageMonths, b.ageMonths, true);
    var ghMix = !kG ? overlapKursy(kursyGH, a.ageMonths, b.ageMonths) : 0;
    var rdMix = !kR ? overlapKursy(kursyRd, a.ageMonths, b.ageMonths) : 0;
    var PR = S ? S.PROGI : null;
    var ghMinM = PR && PR.GH_OKNO_MIN_M != null ? PR.GH_OKNO_MIN_M : 6;
    var rdMinM = PR && PR.RD_OKNO_MIN_M != null ? PR.RD_OKNO_MIN_M : 3;
    var ghOn = !!kG && oknoM >= ghMinM;
    var rdOn = !!kR && oknoM >= rdMinM;
    var v;
    if (kG && !ghOn && S && typeof S.zaWczesnieGH === 'function') v = S.zaWczesnieGH(oknoM);
    else v = verdictForPairCtx(met, a.sd, b.sd, a.c, b.c, ghOn ? oknoM : 0, mp, rdOn, oknoM);
    if (met === 'height') v = heightPositionOverlayVerdict(v, b.c, mp, a.sd, !!kG);
    // P-WERDYKT rata 7: masa/BMI — ruch w krótkim oknie po tempie (gdy nie liczy go gałąź leczenia) i strażnik
    // tempa redukcji; oba w silniku, tu tylko wsad z wartości (Δ kg / %, wiek) — patrz ekstraZ().
    if (met !== 'height' && S) {
      var ek = ekstraZ(a, b, oknoM);
      // Ruch w krótkim oknie nie osłabia werdyktu „bad" (np. „progresja otyłości"); strażnik nie dubluje etykiety
      // „redukcja bardzo szybka", którą gałąź leczenia już nadała (z dopiskiem „wstępnie").
      if (!rdOn && (!v || v.t !== 'bad') && typeof S.ruchKrotkieOkno === 'function') { var rk = S.ruchKrotkieOkno(met, a.sd, b.sd, a.c, b.c, oknoM, ek); if (rk) v = rk; }
      if (v && v.t !== 'bad' && String(v.l || '').indexOf('redukcja bardzo szybka') !== 0 && typeof S.strazTempaRedukcji === 'function') { var st = S.strazTempaRedukcji(met, a.sd, b.sd, a.c, oknoM, ek); if (st) v = st; }
    }
    // Dopisek okna mieszanego wraca też w `dopisek` — nakładki (masa↔BMI, prędkość BMI) budują nowy obiekt werdyktu
    // i zgubiłyby go; analyze() dopisuje go ponownie na końcu (dopiszMieszane).
    var dopisek = '';
    if (ghMix > 0) dopisek = 'w tym ' + Math.round(ghMix) + ' mies. na GH';
    if (rdMix > 0) dopisek = (dopisek ? dopisek + ', ' : '') + 'w tym ' + Math.round(rdMix) + ' mies. leczenia redukcyjnego';
    // Rata 7 (P6): okno w kursie leczenia otyłości krótsze niż próg oceny nie milczy o leczeniu.
    var kursM = kG ? overlapM(kG, a.ageMonths, b.ageMonths) : kR ? overlapM(kR, a.ageMonths, b.ageMonths) : 0;
    if (kR && !rdOn) dopisek = (dopisek ? dopisek + ', ' : '') + 'w trakcie leczenia (' + Math.round(kursM) + ' mies., ocena od ' + rdMinM + ' mies.)';
    if (v && dopisek && S && typeof S.zOgonem === 'function') v = S.zOgonem(v, dopisek);
    return { v: v, ghOn: ghOn, rdOn: rdOn && a.c >= 10, ghM: kG ? oknoM : ghMix, mphOn: met === 'height' && !kG && mp != null,
      kurs: kG || kR || null, mieszane: !!(ghMix > 0 || rdMix > 0), dopisek: dopisek, krotkie: false,
      wKursieGh: !!kG, wKursieRd: !!kR, kursM: kursM, kursLabel: kR ? kR.label || null : null };
  }

  // Rata 7: wsad liczbowy dla reguł krótkiego okna i strażnika tempa — Δ wartości, procent od punktu A, wiek B.
  function ekstraZ(a, b, oknoM) {
    var va = typeof a.value === 'number' && isFinite(a.value) ? a.value : null;
    var vb = typeof b.value === 'number' && isFinite(b.value) ? b.value : null;
    var dVal = va != null && vb != null ? Math.round(10 * (vb - va)) / 10 : null;
    return { dVal: dVal, pct: dVal != null && va > 0 ? Math.round(10 * (vb - va) / va * 100) / 10 : null, wiekMies: b.ageMonths, oknoM: oknoM };
  }

  // Opis strefy dla pary — transkrypcja interpCh panelu (zwraca sam tekst strefy).
  function zoneForPair(ca, cb, sa, sb) {
    var a = chan(ca), b = chan(cb);
    if (b !== a) return 'kanał ' + P.CHN[a] + ' → ' + P.CHN[b];
    var ext = a === 0 || a === 7;
    var ds = (typeof sa === 'number' && typeof sb === 'number') ? sb - sa : 0;
    if (ext && Math.abs(ds) >= 0.2) return 'nadal ' + P.CHN[a];
    return (ext ? 'w strefie ' : 'w kanale ') + P.CHN[a];
  }

  // ── Budowa listy punktów ──

  function buildPoints(input) {
    var raw = Array.isArray(input.measurements) ? input.measurements.slice() : [];
    var pts = [];
    raw.forEach(function (m) {
      if (!m) return;
      var am = num(m.ageMonths);
      if (am == null && num(m.ageYears) != null) am = Math.round(num(m.ageYears) * 12);
      if (am == null || am < 0) return;
      // P-OTYLOSC-SIATKI (decyzja właściciela 2026-11-19, wariant B): pomiar z dziennika leczenia niesie źródło masy
      // i wzrostu; „pacjent” podpisuje kartę metryki i żeton paska. Pomiary bez źródła (wizyty) — jak dotąd.
      pts.push({
        ageMonths: am,
        ageYears: num(m.ageYears) != null ? num(m.ageYears) : am / 12,
        height: num(m.height),
        weight: num(m.weight),
        zrodloWzrostu: m.zrodloWzrostu === 'pacjent' ? 'pacjent' : null,
        zrodloMasy: m.zrodloMasy === 'pacjent' ? 'pacjent' : null,
        isCurrent: false
      });
    });
    var cam = num(input.currentAgeMonths);
    if (cam != null && (num(input.currentHeight) != null || num(input.currentWeight) != null)) {
      pts.push({
        ageMonths: cam,
        ageYears: num(input.currentAgeYears) != null ? num(input.currentAgeYears) : cam / 12,
        height: num(input.currentHeight),
        weight: num(input.currentWeight),
        zrodloWzrostu: null,
        zrodloMasy: null,
        isCurrent: true
      });
    }
    pts.sort(function (a, b) { return a.ageMonths - b.ageMonths; });
    // scal punkty z identycznym wiekiem (ostatni wpis wygrywa polami niepustymi)
    var out = [];
    pts.forEach(function (p) {
      var last = out[out.length - 1];
      if (last && last.ageMonths === p.ageMonths) {
        if (p.height != null) { last.height = p.height; last.zrodloWzrostu = p.zrodloWzrostu || null; }
        if (p.weight != null) { last.weight = p.weight; last.zrodloMasy = p.zrodloMasy || null; }
        last.isCurrent = last.isCurrent || p.isCurrent;
      } else {
        out.push(p);
      }
    });
    out.forEach(function (p) {
      p.bmi = (p.height != null && p.weight != null && p.height > 0) ? p.weight / Math.pow(p.height / 100, 2) : null;
    });
    return out;
  }

  // ── Analiza jednej metryki ──

  // P-TRAJ rata T4: kontekst flagi w dół → { wariant, ton, tanner, fraza, roznicaBaza, roznicaDzis }.
  // Kolejność: P2 (Tanner II–III od 10 lat: czerwony — spadek mimo cech dojrzewania) → R (ku celowi rodziców:
  // baza ≥ +1,0 SDS nad mpSDS i dziś > −1,0 od mpSDS: żółty) → P1 (okno okołopokwitaniowe, Tanner I: żółty) →
  // P0 (okno, brak aktualnego Tannera: żółty) → D (pozostałe: czerwony, treść jak dotąd). Tanner IV–V nie ma
  // własnego wariantu (decyzja właściciela: P3 pominięte) — daje R albo D.
  var TANNER_RZYM = ['I', 'II', 'III', 'IV', 'V'];
  function axisName(ctx) { return ctx && (ctx.tannerKind === 'G' || ctx.tannerKind === 'Th') ? ctx.tannerKind : 'Tanner'; }
  function redFlagKontekst(rf, sex, ctx) {
    var ts = ctx && ctx.tannerStage != null ? ctx.tannerStage : null;
    var wiek = rf.lastAgeMonths;
    var okno = wiek >= P.REDFLAG_POKW_OD_M && wiek <= (sex === 'M' ? P.DELAYED_PUB_M_M : P.DELAYED_PUB_F_M);
    var mp = ctx && typeof ctx.mpSds === 'number' && isFinite(ctx.mpSds) ? ctx.mpSds : null;
    var rb = mp != null ? Math.round(100 * (rf.baseSd - mp)) / 100 : null;
    var rd = mp != null ? Math.round(100 * (rf.lastSd - mp)) / 100 : null;
    var k = { wariant: 'D', ton: 'danger', tanner: ts, roznicaBaza: rb, roznicaDzis: rd, fraza: '' };
    if (rf.ghNadrabia) {
      // Rata 6 werdyktów: spadek jest sprzed aktywnego kursu GH, od jego startu wzrost nadrabia.
      k.wariant = 'G'; k.ton = 'warn';
      k.fraza = 'sprzed leczenia GH — od jego startu w wieku ' + fmtAgeGen(rf.ghNadrabia.odMies) + ' wzrost nadrabia (ΔhSDS ' + fmtP(rf.ghNadrabia.dSds) + ')';
    } else if (wiek >= P.REDFLAG_POKW_OD_M && (ts === 2 || ts === 3)) {
      k.wariant = 'P2';
      k.fraza = 'mimo cech dojrzewania (' + axisName(ctx) + ' ' + TANNER_RZYM[ts - 1] + ')';
    } else if (rb != null && rb >= P.REDFLAG_KU_CELOWI_BAZA && rd > P.REDFLAG_KU_CELOWI_DZIS) {
      k.wariant = 'R'; k.ton = 'warn';
      // MPH to „potencjał genetyczny wzrostu", nie „wzrost docelowy" (decyzja właściciela 2026-09-28: jedno słowo
      // w karcie, raporcie, epikryzie i opisie pacjenta).
      k.fraza = 'w kierunku potencjału genetycznego wzrostu (hSDS − mpSDS: z ' + fmtP(rb) + ' na ' + fmtP(rd) + ')';
    } else if (okno && ts === 1) {
      k.wariant = 'P1'; k.ton = 'warn';
      k.fraza = 'w wieku okołopokwitaniowym, bez cech dojrzewania (' + axisName(ctx) + ' I)';
    } else if (okno && ts == null) {
      k.wariant = 'P0'; k.ton = 'warn';
      k.fraza = 'w wieku okołopokwitaniowym, bez ocenionego stadium dojrzewania';
    }
    return k;
  }

  // ── Ostatnia faza (P-WERDYKT rata 5) ──
  // Zwraca null, gdy faza obejmuje całą obserwację (nagłówek = całość, jak dotąd). Przy fazie krótszej niż
  // FAZA_MIN_M zwraca { zaKrotka: true } bez werdyktu — renderer dopisuje same liczby. `wczesniej` to okno
  // pierwszy pomiar → początek fazy, liczone tym samym werdyktem pary (kontekst GH/MPH/redukcja jak dla całości).
  function fazaOstatnia(series, segments, pairVerdict) {
    if (!segments || segments.length < 2) return null;
    var cls = function (d) { return Math.abs(d) < P.FAZA_PLASKI_DSDS ? 0 : (d > 0 ? 1 : -1); };
    var lastC = cls(segments[segments.length - 1].dSds), i = segments.length - 1;
    while (i - 1 >= 0) {
      var sg = segments[i - 1], c = cls(sg.dSds);
      var zgodny = lastC === 0 ? c === 0 : (c === lastC || (c === 0 && sg.gapM < P.FAZA_MIN_M));
      // Rata 6: faza nie przechodzi przez granicę kursu leczenia (odcinek w kursie vs poza/inny kurs).
      if (zgodny && (sg.kurs || null) !== (segments[i].kurs || null)) zgodny = false;
      if (!zgodny) break;
      i -= 1;
    }
    if (i === 0) return null;
    var a = segments[i].a, b = series[series.length - 1], first = series[0];
    var gapM = b.ageMonths - a.ageMonths;
    var dSds = Math.round(100 * (b.sd - a.sd)) / 100;
    // Faza za krótka: sama linia z liczbami, i tylko gdy ostatni ruch nie jest szumem (|ΔSDS| ≥ próg płaskości).
    if (gapM < P.FAZA_MIN_M) return { zaKrotka: true, pokaz: Math.abs(dSds) >= P.FAZA_PLASKI_DSDS, a: a, b: b, gapM: gapM, dSds: dSds, verdict: null, wczesniej: null };
    var pv = pairVerdict(a, b);
    var wg = a.ageMonths - first.ageMonths;
    var pw = wg >= P.SEGMENT_MIN_GAP_M ? pairVerdict(first, a) : null;
    return {
      zaKrotka: false, pokaz: false, a: a, b: b, gapM: gapM, dSds: dSds,
      verdict: pv ? pv.v : null, ghOn: pv ? pv.ghOn : false, rdOn: pv ? pv.rdOn : false, dopisek: pv ? pv.dopisek || '' : '',
      wczesniej: { a: first, b: a, gapM: wg, dSds: Math.round(100 * (a.sd - first.sd)) / 100, verdict: pw ? pw.v : null, dopisek: pw ? pw.dopisek || '' : '' }
    };
  }

  // Rata 6: nakładki budują nowy obiekt werdyktu i gubią dopisek okna mieszanego — tu wraca na koniec etykiety.
  function dopiszMieszane(m) {
    var S = silnikWerdyktu();
    if (!S || typeof S.zOgonem !== 'function') return;
    function dopisz(holder, dop) {
      if (!holder || !holder.verdict || !dop) return;
      var l = String(holder.verdict.l || '');
      if (l.slice(-dop.length) === dop) return;
      holder.verdict = S.zOgonem(holder.verdict, dop);
    }
    m.segments.forEach(function (sg) { dopisz(sg, sg.dopisek); });
    if (m.total && m.totalDopisek) { var t = { verdict: m.total }; dopisz(t, m.totalDopisek); m.total = t.verdict; }
    if (m.faza && !m.faza.zaKrotka) { dopisz(m.faza, m.faza.dopisek); dopisz(m.faza.wczesniej, m.faza.wczesniej && m.faza.wczesniej.dopisek); }
  }

  // Czy faza mówi coś innego niż reszta obserwacji. Podział „od 10 lat: stabilny tor / wcześniej: stabilny tor"
  // niczego nie wnosi — wtedy nagłówek zostaje całością bez prefiksu. Liczone PO nakładkach (masa↔BMI), w analyze().
  function ustalPokazFazy(m) {
    var f = m && m.faza;
    if (!f || f.zaKrotka) return;
    if (!f.verdict) { f.pokaz = false; return; }
    var w = f.wczesniej && f.wczesniej.verdict ? f.wczesniej.verdict : null;
    f.pokaz = w ? w.l !== f.verdict.l : !!(m.total && m.total.l !== f.verdict.l);
  }

  // Werdykt nagłówka wiersza: chip leczenia > ostatnia faza (≥ FAZA_MIN_M, z werdyktem, informatywna) > całość.
  // Chip leczenia przejmuje nagłówek tylko przy AKTYWNYM kursie (rata 6: zakończony kurs zostaje linią).
  function chipNaglowka(m) {
    return !!(m && m.treatment && m.treatment.verdict && m.treatment.aktywne);
  }
  function naglowekMetryki(m) {
    if (!m) return null;
    if (chipNaglowka(m)) return m.treatment.verdict;
    if (m.faza && !m.faza.zaKrotka && m.faza.pokaz && m.faza.verdict) return m.faza.verdict;
    return m.total;
  }

  function analyzeMetric(met, pts, sex, source, ctx, population) {
    var series = [];
    pts.forEach(function (p) {
      var v = p[met.key];
      if (v == null) return;
      var st = statFor(met.param, v, sex, p.ageYears, source, population);
      if (!st) return;
      series.push({ ageMonths: p.ageMonths, ageYears: p.ageYears, value: v, c: st.percentile, sd: st.sd, siatka: st.siatka || null, isCurrent: p.isCurrent, odPacjenta: odPacjenta(met.key, p) });
    });
    if (series.length < 2) return null;

    // Werdykt pary z kontekstem klinicznym (jak panel porównania): GH liczone tylko dla wzrostu,
    // redukcja tylko dla wagi/BMI przy nakładaniu >=3 mies. w danym odcinku.
    function pairVerdict(a0, b0) {
      // P-OSTATNI-2b: ta sama funkcja, ktorej uzywa karta porownania z poprzednim pomiarem.
      var r = pairVerdictInContext(met.key, a0, b0, ctx);
      return { v: r.v, ghOn: r.ghOn, rdOn: r.rdOn, kurs: r.kurs || null, mieszane: !!r.mieszane, dopisek: r.dopisek || '' };
    }

    var segments = [];
    for (var i = 0; i < series.length - 1; i++) {
      var a = series[i], b = series[i + 1];
      var gapM = b.ageMonths - a.ageMonths;
      var dSds = Math.round(100 * (b.sd - a.sd)) / 100;
      var pv = gapM >= P.SEGMENT_MIN_GAP_M ? pairVerdict(a, b) : null;
      segments.push({
        a: a, b: b, gapM: gapM,
        dVal: b.value - a.value,
        dSds: dSds,
        zone: zoneForPair(a.c, b.c, a.sd, b.sd),
        verdict: pv ? pv.v : null,
        ghOn: pv ? pv.ghOn : false,
        rdOn: pv ? pv.rdOn : false,
        kurs: pv ? pv.kurs : null,
        mieszane: pv ? pv.mieszane : false,
        dopisek: pv ? pv.dopisek : ''
      });
    }

    var first = series[0], last = series[series.length - 1];
    var totalPv = (last.ageMonths - first.ageMonths) >= P.SEGMENT_MIN_GAP_M ? pairVerdict(first, last) : null;
    var total = totalPv ? totalPv.v : null;
    var totalDopisek = totalPv ? totalPv.dopisek : '';

    // P-WERDYKT rata 4: przyspieszenie BMI w paśmie typowym. Tylko dla BMI — dla masy-do-wieku
    // ten sam dryf w górę może znaczyć po prostu, że dziecko rośnie. Nakładka odzywa się
    // wyłącznie tam, gdzie werdykt jest „stabilny", więc niczego mocniejszego nie nadpisze.
    if (met.key === 'bmi') {
      segments.forEach(function (sg) {
        sg.verdict = bmiSpeedOverlayVerdict(sg.verdict, sg.dSds, sg.gapM);
      });
      total = bmiSpeedOverlayVerdict(total,
        Math.round(100 * (last.sd - first.sd)) / 100, last.ageMonths - first.ageMonths);
    }

    // P-WERDYKT rata 5: ostatnia faza i okno „wcześniej” (parametry i uzasadnienie przy FAZA_* w P).
    var faza = fazaOstatnia(series, segments, pairVerdict);
    if (faza && met.key === 'bmi') {
      if (faza.verdict) faza.verdict = bmiSpeedOverlayVerdict(faza.verdict, faza.dSds, faza.gapM);
      if (faza.wczesniej && faza.wczesniej.verdict) faza.wczesniej.verdict = bmiSpeedOverlayVerdict(faza.wczesniej.verdict, faza.wczesniej.dSds, faza.wczesniej.gapM);
    }

    // najpoważniejszy odcinek: bad > warn, potem największe |ΔSDS|
    var sev = { bad: 2, warn: 1 };
    var worst = null;
    segments.forEach(function (s) {
      if (!s.verdict || !sev[s.verdict.t]) return;
      if (!worst || sev[s.verdict.t] > sev[worst.verdict.t] ||
        (sev[s.verdict.t] === sev[worst.verdict.t] && Math.abs(s.dSds) > Math.abs(worst.dSds))) worst = s;
    });

    // czerwona flaga pozycyjna wzrostu — reguła PR #64 (ΔhSDS ≤ −1); od raty T3 baza = pierwszy pomiar ≥ 36 mies.
    // na TEJ SAMEJ siatce co ostatni pomiar (punkty na innej siatce są pomijane jako baza).
    var redFlag = null;
    if (met.key === 'height') {
      var base = null;
      for (var j = 0; j < series.length; j++) {
        if (series[j].ageMonths >= P.REDFLAG_BASE_MIN_M
          && (series[j].siatka == null || last.siatka == null || series[j].siatka === last.siatka)) { base = series[j]; break; }
      }
      if (base && last.ageMonths > base.ageMonths) {
        var dh = Math.round(100 * (last.sd - base.sd)) / 100;
        if (dh <= P.REDFLAG_DSDS) redFlag = { dSds: dh, baseAgeMonths: base.ageMonths, baseC: base.c, baseSd: base.sd,
          lastAgeMonths: last.ageMonths, lastC: last.c, lastSd: last.sd, siatka: last.siatka || null };
        if (redFlag) {
          // Rata 6: aktywny kurs GH, od którego startu wzrost nadrabia — wariant G kontekstu flagi.
          // P-GH-WZNOWIENIE część 1: pomiar startowy nie z poprzedniego kursu GH (dolnaGranicaStartu z listy kursów).
          var kGH = kursyZ(ctx, 'gh'); var kA = kGH.length ? kGH[kGH.length - 1] : null;
          var oG = kA && kA.b == null ? oknoKursu(kA, series, kGH) : null;
          if (oG && oG.b === last && oG.a.ageMonths > base.ageMonths) {
            var dG = Math.round(100 * (last.sd - oG.a.sd)) / 100;
            if (dG >= P.REDFLAG_GH_NADRABIA_DSDS) redFlag.ghNadrabia = { odMies: oG.a.ageMonths, dSds: dG };
          }
          redFlag.kontekst = redFlagKontekst(redFlag, sex, ctx);
        }
      }
    }

    // P-RAPORT rata T2: flaga pozycyjna wzrostu W GÓRĘ (parametry i uzasadnienie przy UPFLAG_* w P).
    var upFlag = null;
    if (met.key === 'height') {
      var ub = null;
      for (var u = 0; u < series.length; u++) {
        if (series[u].ageMonths >= P.UPFLAG_BASE_MIN_M) { ub = series[u]; break; }
      }
      if (ub && last.ageMonths > ub.ageMonths && (ub.siatka == null || last.siatka == null || ub.siatka === last.siatka)) {
        var du = Math.round(100 * (last.sd - ub.sd)) / 100;
        // niedawność: ostatni punkt wobec najbliższego wcześniejszego punktu odległego o ≥ 6 mies.
        var prev = null;
        for (var q9 = series.length - 2; q9 >= 0; q9--) {
          if (last.ageMonths - series[q9].ageMonths >= P.UPFLAG_RECENT_MIN_M) { prev = series[q9]; break; }
        }
        var dRecent = prev ? Math.round(100 * (last.sd - prev.sd)) / 100 : null;
        if (du >= P.UPFLAG_DSDS && dRecent != null && dRecent >= P.UPFLAG_RECENT_DSDS) {
          upFlag = { dSds: du, baseAgeMonths: ub.ageMonths, baseC: ub.c, lastAgeMonths: last.ageMonths, lastC: last.c,
            ostatniOdcinekDSds: dRecent, ostatniOdcinekOdMies: prev.ageMonths, siatka: last.siatka || null };
        }
      }
    }

    // Chip odpowiedzi na leczenie (decyzja właściciela 2026-08-09): dla masy/BMI przy aktywnej
    // zamierzonej redukcji werdykt wiersza liczony od pomiaru na starcie leczenia do ostatniego
    // (te same progi rd co panel porównania); całość okresu pozostaje w total.
    // Rata 6 (audyt 2, A3/A6): okno chipu = OSTATNI KURS, od pomiaru na starcie (KURS_START_TOL_M) do ostatniego
    // pomiaru W KURSIE; po zakończeniu kursu chip zostaje linią (aktywne=false) i nie przejmuje nagłówka.
    var treatment = null;
    if (met.key !== 'height' && ctx) {
      var kR = kursyZ(ctx, 'red'); var kOst = kR.length ? kR[kR.length - 1] : null;
      // P-OTYLOSC-CYKLE rata 4: pomiar startowy nie z poprzedniego cyklu (dolnaGranicaStartu z listy kursów).
      var ok = kOst ? oknoKursu(kOst, series, kR) : null;
      if (ok && (ok.b.ageMonths - ok.a.ageMonths) >= P.SEGMENT_MIN_GAP_M) {
        var tp = pairVerdict(ok.a, ok.b);
        if (tp && tp.v && tp.rdOn) {
          treatment = { a: ok.a, b: ok.b, dSds: Math.round(100 * (ok.b.sd - ok.a.sd)) / 100, verdict: tp.v,
            aktywne: ok.aktywne, kursOd: kOst.a, kursDo: kOst.b, label: kOst.label || (ctx.red && ctx.red.label) || null, kursow: kR.length };
          if (met.key === 'bmi') treatment.verdict = bmiSpeedOverlayVerdict(treatment.verdict, treatment.dSds, ok.b.ageMonths - ok.a.ageMonths);
        }
      }
    }
    return {
      metric: met.key, title: met.title, unit: met.unit, dec: met.dec,
      series: series, segments: segments,
      first: first, last: last, total: total, totalDopisek: totalDopisek, worst: worst, redFlag: redFlag, upFlag: upFlag,
      faza: faza,
      treatment: treatment,
      tone: toneCent(met.key, last.c),
      odPacjenta: series.filter(function (x) { return x.odPacjenta; }).length
    };
  }

  // P-OTYLOSC-SIATKI: czy wartość metryki w punkcie pochodzi od pacjenta (masa, wzrost; BMI — gdy którekolwiek).
  function odPacjenta(klucz, p) {
    if (!p) return false;
    var m = p.zrodloMasy === 'pacjent', h = p.zrodloWzrostu === 'pacjent';
    return klucz === 'weight' ? m : klucz === 'height' ? h : klucz === 'bmi' ? (m || h) : false;
  }

  // ── Tempo wzrastania — liczy WYŁĄCZNIE vilda_tempo_wzrastania.js (P-TEMPO, 2026-09-15) ──
  // Do SW 1.0.943 ten plik miał własną kopię doboru pary i hierarchii norm (identyczną z kartą
  // zaawansowaną i podstawową). Trzy kopie tej samej logiki to trzy miejsca, w których mogła się
  // rozjechać — audyt znalazł czternaście liczących tempo fragmentów. Tu zostaje sam adapter.

  function tempoModul() {
    var T = w.VildaTempoWzrastania;
    return T && typeof T.policz === 'function' ? T : null;
  }

  // Wykres scala pola z jednego miesiąca. Tempo musi znać oryginalne
  // obserwacje i rzeczywisty pomiar końcowy, także przy odtwarzaniu wizyty.
  function heightVelocity(input, sex, ctx) {
    try {
      // Karta pacjenta wyznacza parę z całej osi. Jawne null oznacza, że
      // na tej osi nie udało się wskazać pary (np. remis bez dat).
      if (input.tempo === null) return null;
      if (input.tempo && num(input.tempo.cmPerYear) != null) return input.tempo;
      var T = tempoModul();
      if (!T || num(input.currentAgeMonths) == null || !(num(input.currentHeight) > 0)) return null;
      var hist = Array.isArray(input.tempoMeasurements) ? input.tempoMeasurements : input.measurements;
      return T.policz(hist, {
        ageMonths: num(input.currentAgeMonths), height: num(input.currentHeight),
        dateISO: input.currentDateISO || input.measuredAtISO, uid: input.currentUid || input.measurementUid
      }, sex, ctx);
    } catch (e) {
      return null;
    }
  }

  // Ocena już policzonej wartości tempa (np. z zapisanego rekordu) tą samą hierarchią norm.
  function assessVelocityValue(v, gapM, ageMonths, sex, ctx) {
    var T = tempoModul();
    return T ? T.ocenWartosc(v, gapM, ageMonths, sex, ctx) : null;
  }

  // P-OTYLOSC-STRONA (temat D, makieta zaakceptowana 2026-11-20): karta „Zaawansowane obliczenia wzrostowe” na stronie
  // głównej (input.dziennikStrony) liczy analizę także z pomiarami z dziennika leczenia pacjenta wczytanego na stronie
  // (VildaDziennikOtylosci.pomiaryStrony — wariant B jak w Karcie pacjenta; wizyta wygrywa w tym samym miesiącu).
  // Odtworzenie dawnej wizyty (jest późniejszy pomiar) nie bierze wpisów po jej wieku. Karta pacjenta podaje pomiary
  // z dziennika sama (Ob_dzSiatki) i flagi nie ustawia — inny pacjent Karty niż strony nie dostaje cudzych wpisów.
  function zDziennikiemStrony(input) {
    var D = w.VildaDziennikOtylosci;
    if (!D || typeof D.pomiaryStrony !== 'function') return input;
    try {
      var lista = Array.isArray(input.measurements) ? input.measurements : [];
      var cam = num(input.currentAgeMonths);
      var os = lista.concat(cam != null ? [{ ageMonths: cam, weight: num(input.currentWeight), height: num(input.currentHeight) }] : []);
      var pozniej = cam != null && lista.some(function (m) {
        var am = m ? num(m.ageMonths) : null;
        if (am == null && m && num(m.ageYears) != null) am = num(m.ageYears) * 12;
        return am != null && am > cam + 1e-9;
      });
      var dodaj = D.pomiaryStrony(os, { doWiekuMies: pozniej ? cam : null });
      return Array.isArray(dodaj) && dodaj.length ? Object.assign({}, input, { measurements: lista.concat(dodaj) }) : input;
    } catch (e) {
      return input;
    }
  }

  // ── Analiza całości ──

  function analyze(input) {
    if (!input || typeof input !== 'object') return null;
    var sex = sexMK(input.sex);
    var source = input.source != null ? input.source : (typeof w.bmiSource !== 'undefined' ? w.bmiSource : null);
    var population = input.population;
    if (!population && w.__VILDA_HOME_GABINET_PREVIEW__ === true) {
      var captured = w.VildaDsSource?.getState?.();
      if (captured?.status === 'ready') population = captured.population;
      else if (captured?.patientId) return null;
    }
    if (population === 'DS') source = 'DS';
    var ctx = normalizeContext(input.context, input.sex);
    if (population === 'DS' && ctx) ctx.mpSds = null;
    // Dziennik leczenia wzbogaca przebieg na siatkach. Wybór pary tempa
    // korzysta z tych samych obserwacji co wiersze pomiarów i karta pacjenta.
    var pts = buildPoints(input.dziennikStrony ? zDziennikiemStrony(input) : input);
    if (pts.length < 2) return null;
    // Świeżość etapu Tannera z rekordu pacjenta: starszy niż TANNER_FRESH_M — pomijany w ocenie
    // (pasek kontekstu pokazuje go jako nieaktualny). Tanner z bieżącego formularza (bez tannerAtAgeMonths)
    // jest zawsze traktowany jako aktualny.
    if (ctx && ctx.tannerStage != null && ctx.tannerAtAgeMonths != null) {
      var nowAgeM = pts[pts.length - 1].ageMonths;
      if (nowAgeM - ctx.tannerAtAgeMonths > P.TANNER_FRESH_M) {
        ctx.tannerStale = true;
        ctx.tannerStaleStage = ctx.tannerStage;
        ctx.tannerStage = null;
      }
    }
    var metrics = [];
    METRICS.forEach(function (met) {
      var m = analyzeMetric(met, pts, sex, source, ctx, population);
      if (m) metrics.push(m);
    });
    if (!metrics.length) return null;
    applyWeightBmiConsistency(metrics, sex, source, ctx, population);
    // P-WERDYKT rata 6: dopisek okna mieszanego („w tym N mies. na GH / leczenia") po wszystkich nakładkach.
    metrics.forEach(dopiszMieszane);
    // P-WERDYKT rata 5: nagłówek wiersza (chip leczenia > ostatnia faza > całość) — jedno pole dla wszystkich konsumentów.
    metrics.forEach(function (m) { ustalPokazFazy(m); m.naglowek = naglowekMetryki(m); });
    var lastAgeM = pts[pts.length - 1].ageMonths;
    // Opóźnione dojrzewanie (Palmert & Dunkel 2012): Tanner I u dziewcząt >13 lat / chłopców >14 lat.
    var delayedPuberty = !!(ctx && ctx.tannerStage === 1
      && lastAgeM > (sex === 'M' ? P.DELAYED_PUB_M_M : P.DELAYED_PUB_F_M));
    return {
      version: VERSION,
      sex: sex,
      source: source != null ? String(source).toUpperCase() : null,
      context: ctx,
      points: pts,
      metrics: metrics,
      delayedPuberty: delayedPuberty,
      velocity: heightVelocity(input, sex, ctx)
    };
  }

  // ── Prezentacja ──

  var STYLE_ID = 'vta-style';
  var CSS = [
    '.vta{margin-top:0.6rem;font-size:0.95em}',
    '.vta .vta-title{margin:0 0 0.35rem 0}',
    '.vta p{margin:0.25rem 0}',
    '.vta .vta-lbl{font-weight:600}',
    '.vta .vta-good{color:#1b5e20;font-weight:600}',
    '.vta .vta-stable{opacity:0.85}',
    '.vta .vta-warn{color:#b26a00;font-weight:600}',
    '.vta .vta-bad{color:var(--danger,#c62828);font-weight:600}',
    '.vta .vta-red{color:var(--danger,#c62828);font-weight:600}',
    '.vta table{border-collapse:collapse;width:100%;margin:0.3rem 0}',
    '.vta th,.vta td{text-align:left;padding:3px 8px 3px 0;font-size:0.92em;border-bottom:1px solid rgba(127,127,127,0.18)}',
    '.vta details{margin-top:0.35rem}',
    '.vta summary{cursor:pointer;font-weight:600;font-size:0.93em}',
    '.vta .vta-note{opacity:0.75;font-size:0.85em;margin-top:0.45rem}'
  ].join('\n');

  function ensureStyle() {
    try {
      var d = w.document;
      if (!d || d.getElementById(STYLE_ID)) return;
      var st = d.createElement('style');
      st.id = STYLE_ID;
      st.textContent = CSS;
      (d.head || d.documentElement).appendChild(st);
    } catch (e) { /* brak DOM (test) — pomijamy */ }
  }

  function vSpan(v) {
    if (!v) return '<span class="vta-stable">—</span>';
    return '<span class="vta-' + esc(v.t) + '">' + esc(v.l) + '</span>';
  }

  // ── Czerwone banery kart wzrostowych — JEDYNE źródło treści alarmów (wariant 1, decyzja
  // właściciela 2026-08-08): karty renderują wynik tej funkcji zamiast własnych kopii komunikatów.
  // Progi bez zmian (flaga: reguła PR #64; tempo: VildaTempoWzrastania).

  var CARD_ALERT_LINK = ', wskazana konsultacja endokrynologiczna, <a href="https://vildaclinic.pl" target="_blank" rel="noopener noreferrer" style="color: var(--danger); text-decoration: underline;">umów wizytę</a>';

  function heightRedFlagOf(model) {
    if (!model || !model.metrics) return null;
    for (var i = 0; i < model.metrics.length; i++) {
      if (model.metrics[i].metric === 'height') return model.metrics[i].redFlag || null;
    }
    return null;
  }

  function heightUpFlagOf(model) {
    if (!model || !model.metrics) return null;
    for (var i = 0; i < model.metrics.length; i++) {
      if (model.metrics[i].metric === 'height') return model.metrics[i].upFlag || null;
    }
    return null;
  }

  // P-TRAJ rata T4: treść flagi w dół wg wariantu kontekstu (redFlag.kontekst). D i P2 — czerwone, z konsultacją
  // endokrynologiczną; R, P1, P0 — żółte, bez skierowania (baner tempa pozostaje niezależnym alarmem).
  var ZOLTY = '#b26a00';
  function rfKontekst(rf) { return rf && rf.kontekst ? rf.kontekst : { wariant: 'D', ton: 'danger', fraza: '' }; }
  function rfZmiana(rf, etyk) {
    return '(' + etyk + esc(fmtP(rf.dSds)) + ' względem pomiaru z wieku ' + esc(fmtAgeGen(rf.baseAgeMonths)) + ')';
  }
  function redFlagBannerHtml(rf) {
    var k = rfKontekst(rf);
    var zm = rfZmiana(rf, 'zmiana hSDS: ');
    if (k.wariant === 'D' || k.wariant === 'P2') {
      return '<p style="color: var(--danger); font-weight:600;">Z analizy siatki centylowej wynika istotne obniżenie pozycji centylowej wzrostu '
        + zm + (k.wariant === 'P2' ? ' ' + esc(k.fraza) + ', gdy oczekiwany jest skok pokwitaniowy' : '')
        + ' — obraz deceleracji wzrastania' + CARD_ALERT_LINK + '</p>';
    }
    var t;
    if (k.wariant === 'G') {
      t = ' ' + esc(k.fraza) + ' — ocena odpowiedzi na leczenie w wierszu wzrostu; wskazana kontrola tempa wzrastania w kolejnych pomiarach.';
    } else if (k.wariant === 'R') {
      t = ' ' + esc(k.fraza) + ' — wzrost pozostaje w kanale rodzinnym; wskazana kontrola tempa wzrastania w kolejnych pomiarach.';
    } else if (k.wariant === 'P1') {
      t = ' ' + esc(k.fraza) + ' — obraz częsty przy późniejszym skoku pokwitaniowym (m.in. konstytucjonalne opóźnienie wzrastania i dojrzewania); wskazana kontrola tempa wzrastania i ocena wieku kostnego.';
    } else {
      t = ' w wieku okołopokwitaniowym — ocena zależy od etapu dojrzewania: bez cech dojrzewania (Tanner I) obraz częsty przy późniejszym skoku pokwitaniowym, przy cechach dojrzewania wskazana konsultacja endokrynologiczna. Uzupełnij stadium Tannera.';
    }
    return '<p style="color: ' + ZOLTY + '; font-weight:600;">Obniżenie pozycji centylowej wzrostu ' + zm + t + '</p>';
  }
  // Krótka forma (panel trajektorii, Karta pacjenta): { ton, tekst } bez znaku ⚠.
  function redFlagKrotko(rf) {
    var k = rfKontekst(rf);
    var zm = rfZmiana(rf, 'ΔhSDS ');
    if (k.wariant === 'D' || k.wariant === 'P2') {
      return { ton: 'danger', tekst: 'Istotne obniżenie pozycji centylowej wzrostu ' + zm + (k.fraza ? ' ' + esc(k.fraza) : '') + ' — obraz deceleracji wzrastania' };
    }
    var zal = k.wariant === 'R' ? 'kontrola tempa wzrastania'
      : k.wariant === 'G' ? 'ocena odpowiedzi na leczenie w wierszu wzrostu'
      : k.wariant === 'P1' ? 'obraz częsty przy późniejszym skoku pokwitaniowym; kontrola tempa wzrastania, wiek kostny'
        : 'uzupełnij stadium Tannera; przy cechach dojrzewania wskazana ocena endokrynologiczna';
    var fr = k.wariant === 'P0' ? 'w wieku okołopokwitaniowym' : esc(k.fraza);
    return { ton: 'warn', tekst: 'Obniżenie pozycji centylowej wzrostu ' + zm + ' ' + fr + ' — ' + zal };
  }

  // opts.profesjonalny (tryb PRO, decyzje właściciela 2026-10-20): bez banerów kart — ani tempa, ani
  // obniżenia pozycji centylowej (wszystkie warianty). Skierowanie („wskazana konsultacja
  // endokrynologiczna, umów wizytę") i wskazówki banera są dla rodzica; lekarz ma werdykty w bloku
  // trajektorii, a model (redFlag, velocity.alarm) zostaje bez zmian dla pozostałych odbiorców.
  function buildCardAlertsHtml(model, opts) {
    if (!model || (opts && opts.profesjonalny)) return '';
    var out = '';
    var rf = heightRedFlagOf(model);
    if (rf) out += redFlagBannerHtml(rf);
    // Czerwony baner tempa tylko dla poziomu alarmowego (danger); poziom „czujność" (warn,
    // reguły okołopokwitaniowe) pokazują chipy bloku trajektorii i panelu — bez banera.
    if (model.velocity && model.velocity.alarm) {
      var norm = model.velocity.normLabel
        ? ' <span style="font-weight:400;">(norma: ' + esc(model.velocity.normLabel) + ')</span>' : '';
      out += '<p style="color: var(--danger); font-weight:600;">Tempo wzrastania poniżej normy dla wieku'
        + CARD_ALERT_LINK + norm + '</p>';
    }
    return out;
  }

  // P-WERDYKT rata 5: nagłówek z ostatniej fazy — prefiks „od <wiek> (N mies.)” i ΔSDS fazy składa renderer,
  // etykieta werdyktu zostaje czysta (słowniki opisu i epikryzy odmieniają etykiety, nie zdania).
  function fazaPrefiks(m) {
    var f = m && m.faza;
    if (!f || f.zaKrotka || !f.pokaz || !f.verdict || chipNaglowka(m)) return '';
    return 'od ' + fmtAgeM(f.a.ageMonths) + ' (' + f.gapM + ' mies.): ';
  }
  function fazaSufiks(m) {
    var f = m && m.faza;
    if (!f || f.zaKrotka || !f.pokaz || !f.verdict || chipNaglowka(m)) return '';
    return ' (ΔSDS ' + fmtP(f.dSds) + ')';
  }
  // Linia „wcześniej” (faza nie obejmuje całości) albo „ostatnie N mies.” (faza za krótka na ocenę). Tekst bez HTML.
  function fazaLiniaTekst(m) {
    var f = m && m.faza;
    if (!f || !f.pokaz || chipNaglowka(m)) return null;
    if (f.zaKrotka) {
      return { ton: null, tekst: '↳ ostatnie ' + f.gapM + ' mies. (od ' + fmtAgeM(f.a.ageMonths) + '): ΔSDS ' + fmtP(f.dSds) + ' — za krótko na ocenę fazy' };
    }
    var w = f.wczesniej;
    if (!f.verdict || !w || !w.verdict) return null;
    return { ton: w.verdict.t, tekst: '↳ wcześniej ' + fmtAgeM(w.a.ageMonths) + ' → ' + fmtAgeM(w.b.ageMonths) + ': ' + w.verdict.l
      + ' (' + fmtC(w.a.c) + 'c → ' + fmtC(w.b.c) + 'c, ΔSDS ' + fmtP(w.dSds) + ')' };
  }

  // Linia chipu leczenia (tekst bez HTML): aktywny kurs „(od X)", zakończony „(X → Y, zakończone)".
  function chipLiniaTekst(m) {
    var t = m && m.treatment;
    if (!t || !t.verdict) return '';
    var okres = t.aktywne
      ? '(od ' + fmtAgeM(t.a.ageMonths) + ')'
      : '(' + fmtAgeM(t.a.ageMonths) + ' → ' + fmtAgeM(t.b.ageMonths) + ', zakończone)';
    return '↳ okres leczenia ' + okres + ': ΔSDS ' + fmtP(t.dSds) + ' — ' + t.verdict.l;
  }
  function metricSummaryHtml(m) {
    var v0 = naglowekMetryki(m);
    var line = '<p><span class="vta-lbl">' + esc(m.title) + ':</span> '
      + esc(fmt(m.first.value, m.dec) + (m.unit ? ' ' + m.unit : '') + ' → ' + fmt(m.last.value, m.dec) + (m.unit ? ' ' + m.unit : ''))
      + ' · ' + esc(fmtC(m.first.c) + 'c → ' + fmtC(m.last.c) + 'c')
      + ' (' + esc(zoneForPair(m.first.c, m.last.c, m.first.sd, m.last.sd)) + ')'
      + ' · SDS ' + esc(fmtP(m.first.sd) + ' → ' + fmtP(m.last.sd))
      + ' — ' + esc(fazaPrefiks(m)) + vSpan(v0) + esc(fazaSufiks(m)) + '</p>';
    var fl = fazaLiniaTekst(m);
    if (fl) line += '<p class="vta-faza">' + esc(fl.tekst) + '</p>';
    if (m.treatment && !chipNaglowka(m)) line += '<p class="vta-faza">' + esc(chipLiniaTekst(m)) + '</p>';
    if (m.redFlag) {
      var kr = redFlagKrotko(m.redFlag);
      line += '<p class="' + (kr.ton === 'warn' ? 'vta-warn' : 'vta-red') + '">⚠ ' + kr.tekst + '</p>';
    }
    if (m.worst && m.worst.verdict && (m.worst.verdict.t === 'bad' || m.worst.verdict.t === 'warn') && m.segments.length > 1) {
      line += '<p>↳ najpoważniejszy odcinek: ' + esc(fmtAgeM(m.worst.a.ageMonths)) + ' → ' + esc(fmtAgeM(m.worst.b.ageMonths))
        + ' (ΔSDS ' + esc(fmtP(m.worst.dSds)) + ') — ' + vSpan(m.worst.verdict) + '</p>';
    }
    return line;
  }

  // Wspólna klasyfikacja opisu tempa dla obu rendererów: {cls, text}.
  // Poza `text` (zdanie w jednym ciągu — renderer profesjonalny) zwraca też rozbiórkę dla
  // belki Tempo makiety B: `short` (krótki werdykt do chipa) i `note` (norma/kontekst do
  // wyciszonej dopiski) — usuwa zagnieżdżone nawiasy typu „w normie (≥4 cm/rok (…))".
  function velocityAssessment(vel) {
    var T = tempoModul();
    return T ? T.ocenaTekst(vel) : null;
  }

  var NAZWA_PODGRUPY = {
    wczesniej: 'dzieci dojrzewające wcześniej',
    przecietnie: 'dzieci dojrzewające przeciętnie',
    pozniej: 'dzieci dojrzewające później'
  };
  var NAZWA_POLOZENIA = {
    'ponizej-25c': 'poniżej 25. centyla',
    '25-50c': 'między 25. a 50. centylem',
    '50-75c': 'między 50. a 75. centylem',
    'powyzej-75c': 'powyżej 75. centyla',
    'ponizej-mediany': 'poniżej mediany',
    'powyzej-mediany': 'powyżej mediany'
  };

  /* SDS tempa wzrastania — LICZBA OPISOWA, NIE ALARM (decyzja właściciela 2026-09-09).
   *
   * Werdykt tempa („poniżej normy dla wieku") pochodzi wyłącznie z velocityAssessment i ten
   * blok go NIE dotyka: nie zmienia klasy, nie dokłada flagi, nie podnosi ani nie obniża
   * poziomu alarmu. Powód jest z danych: w kohorcie DONALD HV-Z waha się u tego samego
   * zdrowego dziecka średnio o 2,8 SD, a swoistość kryterium „< 25. centyla przez rok" to
   * 10,4% u dziewcząt (Duran i wsp. 2025, doi:10.1515/jpem-2025-0225).
   *
   * JEDNO LICZENIE, TRZY PREZENTACJE (miejsca wskazane przez właściciela 2026-09-09):
   *   hvSdsPodsumowanie() — jedno zdanie w karcie „Podsumowanie wyników";
   *   patientHvCardHtml() — kafelek obok wzrostu, masy i BMI (karta zaawansowana
   *                         i zakładka „Siatki centylowe" Karty pacjenta), zwięzły;
   *   hvSdsKafelek()      — treść kafelka w zakładce „Status" Karty pacjenta, tam
   *                         rozwijalnego o komplet opisu pomiaru;
   *   hvSdsHtml()         — pełny blok akapitowy (buildHtml).
   * Gdyby każde z nich liczyło samo, po pierwszej zmianie źródła norm mówiłyby o pacjencie
   * co innego — dlatego liczy wyłącznie hvSdsDane().
   */
  /* Centyl HV-SDS do jednosci (decyzja wlasciciela 2026-09-09): „21,7 centyl" to pozorna
   * dokladnosc — SDS tempa u tego samego zdrowego dziecka waha sie o ok. 2,8 SD.
   * Skrajne wartosci nie zaokraglaja sie do 0 ani 100: „<1" i „>99" mowia prawde.
   * ADV-REPORT-5 (2026-09-13): prog jest SUROWY, nie „co by sie zaokraglilo". Centyl 0,8
   * to naprawde ponizej 1. centyla, a 99,3 naprawde powyzej 99. — etykieta nie moze
   * przeczyc wartosci. Ta sama regula stoi teraz w app.js, Karcie Pacjenta i epikryzie. */
  function fmtCentyl(c) {
    var v = num(c);
    if (v == null) return '—';
    if (v < 1) return '<1';
    if (v > 99) return '>99';
    return String(Math.round(v));
  }

  function hvSdsDane(vel, model) {
    var H = w.VildaHeightVelocity;
    if (!H || typeof H.oblicz !== 'function' || !vel || vel.wiekSrodekMies == null) return null;
    var plec = vel.plec || (model ? model.sex : null);
    if (!plec) return null;
    var wiekLat = vel.wiekSrodekMies / 12;

    var dane = null;
    try {
      var S = w.VildaPubertalStatus;
      if (S && typeof S.dane === 'function') dane = S.dane({ plec: plec, wiekLat: wiekLat });
    } catch (e) { dane = null; }

    var we = {
      sex: plec,
      wiekLat: wiekLat,
      cmPerYear: vel.cmPerYear,
      oknoMies: vel.gapM,
      zrodlo: 'DONALD',
      wiekStartuPokwitaniaLat: dane ? dane.wiekStartuLat : null,
      wiekMenarcheLat: dane ? dane.wiekMenarcheLat : null,
      kowd: !!(dane && dane.kowd === 'tak')
    };
    var r;
    try { r = H.oblicz(we); } catch (e2) { return null; }
    if (!r) return null;

    // Podgrupa wg czasu pokwitania — tylko przy znanym wieku startu. Bez niego Kelly liczyłby
    // na krzywej uśrednionej, czyli na tym samym, co DONALD.
    var kelly = null;
    if (we.wiekStartuPokwitaniaLat != null && r.sds != null) {
      try { kelly = H.oblicz(Object.assign({}, we, { zrodlo: 'KELLY', kowd: false })); } catch (e3) { kelly = null; }
    }
    return { r: r, kelly: kelly, we: we };
  }

  /* Zrodlo podpisujemy jak w pismiennictwie, nie etykieta techniczna: lekarz ma widziec,
   * na czyich danych stoi liczba, i miec czym to zacytowac. */
  function zrodloKrotkie(r) {
    return (r && r.zrodlo && (r.zrodlo.cytowanieKrotkie || r.zrodlo.etykieta)) || 'nieznane źródło';
  }

  function nazwaPozaKohorta(k) {
    return k === 'przedwczesne-pokwitanie' ? 'pokwitanie przedwczesne' : 'pokwitanie opóźnione';
  }

  /* Jedno zdanie do karty „Podsumowanie wyników" — tekst, nie HTML, bo tamta karta składa
   * wiersze przez textContent. Pusty ciąg znaczy „nie ma czego pokazać". */
  function hvSdsDlaPodsumowania(we) {
    var i = we && typeof we === 'object' ? we : {};
    if (i.tempo === null) return null;
    var teraz = num(i.currentAgeMonths);
    var gap = num(i.gapM);
    var v = num(i.cmPerYear);
    var vel = null;

    /* KOLEJNOSC MA ZNACZENIE (zgloszenie wlasciciela, SW 1.0.874): ten sam pacjent dostawal
     * w Karcie pacjenta +2,2, a w podsumowaniu -2,5. Zdanie stoi wiersz pod „Aktualne tempo
     * wzrastania: X cm/rok" — musi wiec liczyc SDS z TEGO SAMEGO X i tego samego odstepu.
     * Dlatego pierwsza droga to tempo juz policzone przez aplikacje; pomiary sa droga
     * zapasowa na chwile, gdy globalna nie niesie odstepu (rekordy sprzed jego zapisu). */
    if (v != null && isFinite(v) && gap != null && teraz != null) {
      var t = i.tempo;
      var mid = t && num(t.cmPerYear) === v && num(t.gapM) === gap ? num(t.wiekSrodekMies) : null;
      vel = { cmPerYear: v, gapM: gap, wiekSrodekMies: mid != null ? mid : teraz - gap / 2, plec: sexMK(i.sex) };
    }

    // Starszy zapis bez odstępu. Nie podstawiamy pomiaru z historii w miejsce bieżącego.
    if (!vel && Array.isArray(i.measurements) && i.measurements.length && teraz != null
      && num(i.currentHeight) != null) {
      var model = analyze({
        measurements: i.measurements, tempoMeasurements: i.tempoMeasurements,
        currentAgeMonths: teraz, currentDateISO: i.currentDateISO || i.measuredAtISO,
        currentUid: i.currentUid || i.measurementUid,
        currentHeight: num(i.currentHeight), currentWeight: num(i.currentWeight),
        sex: i.sex, source: i.source != null ? i.source : null
      });
      if (model) vel = model.velocity;
    }
    if (!vel) return null;
    var d = hvSdsDane(vel, null);
    if (!d) return null;
    return { sds: d.r.sds, percentile: d.r.centyl, text: hvSdsTekstPodsumowania(d) };
  }

  // One pair of measurements and one raw SDS serve both the text and its card tone.
  // The unrounded value is never reconstructed from a displayed decimal.
  function hvSdsPodsumowanie(we) {
    var result = hvSdsDlaPodsumowania(we);
    return result ? result.text : '';
  }

  function hvSdsTekstPodsumowania(d) {
    if (d.r.sds == null) return 'SDS tempa: nie policzono — ' + (d.r.opisPowodu || 'brak danych');
    var txt = 'SDS tempa: ' + fmtS(d.r.sds) + ' (' + fmtCentyl(d.r.centyl) + ' centyl) — wg '
      + zrodloKrotkie(d.r);
    if (d.kelly && d.kelly.podgrupa && d.kelly.sds != null) {
      txt += '; wg czasu pokwitania ' + fmtS(d.kelly.sds) + ' (' + NAZWA_PODGRUPY[d.kelly.podgrupa] + ')';
    }
    if (d.r.kowd) {
      txt += '; KOWD — tempo ' + NAZWA_POLOZENIA[d.r.kowd.polozenie] + ' dzieci z rozpoznanym KOWD';
    }
    return txt;
  }

  /* Liczby HV-SDS dla opisu pacjenta (vilda_patient_narrative.js) — same wielkosci i podpis
   * zrodla, BEZ skladania zdania: brzmienie nalezy do modulu opisu, tak jak przy
   * velocityAssessment. Dzieki temu nie powstaje druga kopia ani wzoru, ani cytowania.
   *
   * Zwraca null, gdy SDS nie powstal. To nie jest przeoczenie: opis pacjenta to notatka do
   * dokumentacji, a nie karta wynikow. Powod metodologicznej odmowy ma swoje miejsce w
   * karcie „Podsumowanie wynikow" i w kafelku — w notatce lekarskiej zdanie „nie policzono,
   * bo odstep lezy poza zakresem norm" nic nie wnosi, a zdanie o tempie i tak nazywa juz
   * przypadek spoza okna oceny (decyzja wlasciciela 2026-09-10). */
  function hvSdsDlaOpisu(vel, model) {
    var d = hvSdsDane(vel, model);
    if (!d || d.r.sds == null) return null;
    return {
      sds: d.r.sds,
      centyl: d.r.centyl,
      centylTekst: fmtCentyl(d.r.centyl),
      medianaCmRok: d.r.mediana,
      zrodlo: zrodloKrotkie(d.r),
      kelly: d.kelly && d.kelly.podgrupa && d.kelly.sds != null
        ? { sds: d.kelly.sds, podgrupa: NAZWA_PODGRUPY[d.kelly.podgrupa] }
        : null,
      kowd: d.r.kowd ? { polozenie: NAZWA_POLOZENIA[d.r.kowd.polozenie] } : null
    };
  }

  /* Kafelek obok wzrostu, masy i BMI — zwięzły, bez rozwijania, ten sam w karcie
   * zaawansowanej i w zakładce „Siatki centylowe" Karty pacjenta (decyzja właściciela
   * 2026-09-09). Komplet opisu pomiaru jest w jednym miejscu: pod kafelkiem w zakładce
   * „Status" (hvSdsKafelek → Karta pacjenta). */
  function patientHvCardHtml(vel, model) {
    var d = hvSdsDane(vel, model);
    if (!d) return '';
    var r = d.r;

    if (r.sds == null) {
      var powodTxt = 'nie policzono — ' + (r.opisPowodu || 'brak danych');
      return '<div class="vtap-card cs vtap-hvc"><div class="top"><span class="nm">SDS tempa</span></div>'
        + '<div class="sub">' + esc(powodTxt) + '</div></div>';
    }

    var glowa = '<div class="top"><span class="nm">SDS tempa</span></div>'
      + '<div class="big">' + esc(fmtS(r.sds))
      + '<span class="d vt-s">' + esc(fmtCentyl(r.centyl) + ' c.') + '</span></div>'
      + '<div class="sub">' + esc('mediana ' + fmt(r.mediana, 2) + ' cm/rok') + '</div>'
      + '<div class="vtap-hv-src">' + esc('wg ' + zrodloKrotkie(r)) + '</div>';

    var linie = [];
    if (d.kelly && d.kelly.podgrupa && d.kelly.sds != null) {
      linie.push('Wg czasu pokwitania: ' + fmtS(d.kelly.sds) + ' (Kelly, '
        + NAZWA_PODGRUPY[d.kelly.podgrupa] + ')');
    } else if (d.kelly && d.kelly.start && d.kelly.start.pozaKohorta) {
      linie.push('Podgrupy nie przypisano — ' + nazwaPozaKohorta(d.kelly.start.pozaKohorta)
        + ' leży poza kryteriami włączenia kohorty, na której zbudowano te normy.');
    }
    if (r.kowd) {
      linie.push('KOWD (deklaracja lekarza): tempo ' + NAZWA_POLOZENIA[r.kowd.polozenie]
        + ' dzieci z rozpoznanym KOWD (mediana ' + fmt(r.kowd.mediana, 1) + ' cm/rok'
        + (r.kowd.n ? ', n = ' + r.kowd.n : '') + ') — wg '
        + (r.kowd.zrodloKrotkie || 'danych KOWD') + '.');
    }

    var skrot = linie.length ? '<div class="vdt vt-s">' + esc(linie[0]) + '</div>' : '';
    return '<div class="vtap-card cs vtap-hvc">' + glowa + skrot + '</div>';
  }

  /* Pelny blok akapitowy — sciezka buildHtml. */
  function hvSdsHtml(vel, model) {
    var d = hvSdsDane(vel, model);
    if (!d) return '';
    var r = d.r;
    if (r.sds == null) {
      // Milczenie wygladaloby jak norma, wiec powod odmowy dostaje zdanie.
      return '<p><span class="vta-lbl">SDS tempa:</span> <span class="vta-stable">'
        + esc('nie policzono — ' + (r.opisPowodu || 'brak danych')) + '</span></p>';
    }
    var html = '<p><span class="vta-lbl">SDS tempa:</span> ' + esc(fmtS(r.sds))
      + esc(' (' + fmtCentyl(r.centyl) + ' centyl; mediana ' + fmt(r.mediana, 2) + ' cm/rok)')
      + ' — <span class="vta-stable">' + esc('wg ' + zrodloKrotkie(r) + '; populacja ' + r.zrodlo.populacja)
      + '</span></p>';
    if (d.kelly && d.kelly.podgrupa && d.kelly.sds != null) {
      html += '<p><span class="vta-lbl">Wg czasu pokwitania:</span> ' + esc(fmtS(d.kelly.sds))
        + esc(' (Kelly, ' + NAZWA_PODGRUPY[d.kelly.podgrupa] + ')') + '</p>';
    } else if (d.kelly && d.kelly.start && d.kelly.start.pozaKohorta) {
      html += '<p><span class="vta-lbl">Wg czasu pokwitania:</span> <span class="vta-stable">'
        + esc('podgrupy nie przypisano — ' + nazwaPozaKohorta(d.kelly.start.pozaKohorta)
          + ' leży poza kryteriami włączenia kohorty, na której zbudowano te normy')
        + '</span></p>';
    }
    if (r.kowd) {
      html += '<p><span class="vta-lbl">KOWD (deklaracja lekarza):</span> '
        + esc('tempo ' + NAZWA_POLOZENIA[r.kowd.polozenie] + ' dzieci z rozpoznanym KOWD '
          + '(mediana ' + fmt(r.kowd.mediana, 1) + ' cm/rok'
          + (r.kowd.n ? ', n = ' + r.kowd.n : '') + ') — wg '
          + (r.kowd.zrodloKrotkie || 'danych KOWD')) + '</p>';
    }
    html += '<p class="vta-stable">' + esc('Pojedynczy SDS tempa nie jest kryterium '
      + 'rozpoznania — u tego samego zdrowego dziecka waha się w obserwacji o ok. 2,8 SD. '
      + 'Polskich norm tempa nie ma; populacja odniesienia jest nazwana wyżej.') + '</p>';
    return html;
  }

  /* Dane kafelka HV-SDS dla zewnetrznego renderera — Karta pacjenta ma wlasny uklad
   * kafelkow w zakladce „Status" (.vilda-patient-stats-grid) i nie moze wziac gotowego
   * HTML-a panelu trajektorii. Zwracamy WYLACZNIE tresc, bez znacznikow: kto rysuje,
   * ten decyduje o wygladzie, ale liczba i podpis zrodla pochodza z jednego liczenia.
   *
   * Wejscie jest takie samo jak w analyze() — dzieki temu karta nie musi sama skladac
   * modelu tempa ani znac okna pomiarowego.
   */
  function hvSdsKafelek(input) {
    if (input && input.tempo === null) return null;
    var model = analyze(input);
    /* P-TEMPO etap 3: Karta pacjenta podaje zapisany model tempa (`tempo`) — ten sam, który
     * stoi w kafelku „Tempo wzrastania" obok. Dotąd kafelek SDS liczył tempo z osi czasu
     * sejfu, czyli z innego zestawu punktów niż sąsiedni kafelek. Bez modelu — jak dotąd. */
    var t = input && input.tempo;
    var vel = t && num(t.cmPerYear) != null && num(t.gapM) != null ? t : (model ? model.velocity : null);
    if (!vel) return null;
    if (vel.wiekSrodekMies == null && num(input.currentAgeMonths) != null) {
      vel = Object.assign({}, vel, { wiekSrodekMies: num(input.currentAgeMonths) - num(vel.gapM) / 2 });
    }
    if (!vel.plec) vel = Object.assign({}, vel, { plec: sexMK(input.sex) });
    var d = hvSdsDane(vel, model || { sex: sexMK(input.sex) });
    if (!d) return null;
    var r = d.r;
    var para = w.VildaTempoWzrastania?.opisPary?.(vel);
    if (r.sds == null) {
      /* P-STATUS-KAFLE-ROWNE (decyzja wlasciciela 2026-11-23): na kafelku krotki powod, zeby
       * kafel nie rozpychal rzedu; pelny opis idzie do panelu pod siatka, otwieranego
       * strzalka — tak samo jak szczegoly policzonego SDS. */
      var szczegolyOdmowy = [];
      if (para) szczegolyOdmowy.push('Pomiary do oceny tempa · ' + para);
      if (r.powod === 'okno-poza-zakresem' && r.zrodlo
        && num(r.zrodlo.oknoMiesMin) != null && num(r.zrodlo.oknoMiesMax) != null && num(vel.gapM) != null) {
        var miesiace = num(vel.gapM);
        szczegolyOdmowy.push('Odstęp pomiarów: ' + fmt(miesiace, Number.isInteger(miesiace) ? 0 : 2) + ' mies. Zakres odstępów tej normy: '
          + fmt(r.zrodlo.oknoMiesMin, 0) + '–' + fmt(r.zrodlo.oknoMiesMax, 0) + ' mies.');
      }
      if (r.zrodlo && r.zrodlo.cytowanie) {
        szczegolyOdmowy.push('Norma: ' + r.zrodlo.cytowanie + (r.zrodlo.pmid ? ' PMID ' + r.zrodlo.pmid : '') + '.');
      }
      return {
        etykieta: 'SDS tempa',
        wartosc: null,
        nota: 'nie policzono — ' + (r.opisPowoduKrotki || r.opisPowodu || 'brak danych'),
        podpis: null,
        linie: r.opisPowodu ? [r.opisPowodu] : [],
        szczegoly: szczegolyOdmowy
      };
    }
    var linie = [];
    if (d.kelly && d.kelly.podgrupa && d.kelly.sds != null) {
      linie.push('Wg czasu pokwitania: ' + fmtS(d.kelly.sds) + ' (Kelly, '
        + NAZWA_PODGRUPY[d.kelly.podgrupa] + ')');
    } else if (d.kelly && d.kelly.start && d.kelly.start.pozaKohorta) {
      linie.push('Podgrupy nie przypisano — ' + nazwaPozaKohorta(d.kelly.start.pozaKohorta)
        + ' leży poza kryteriami włączenia kohorty, na której zbudowano te normy.');
    }
    if (r.kowd) {
      linie.push('KOWD (deklaracja lekarza): tempo ' + NAZWA_POLOZENIA[r.kowd.polozenie]
        + ' dzieci z rozpoznanym KOWD (mediana ' + fmt(r.kowd.mediana, 1) + ' cm/rok'
        + (r.kowd.n ? ', n = ' + r.kowd.n : '') + ') — wg '
        + (r.kowd.zrodloKrotkie || 'danych KOWD') + '.');
    }
    var szczegoly = [
      'Norma: ' + r.zrodlo.cytowanie + ' PMID ' + r.zrodlo.pmid
        + '. Populacja odniesienia: ' + r.zrodlo.populacja + '.',
      'Odstęp pomiarów: ' + fmt(r.oknoMies, 0) + ' mies. Wiek środkowy przedziału: '
        + fmtAgeM(vel.wiekSrodekMies).replace(/\.$/, '') + '. Tempo: ' + fmt(r.cmPerYear, 1) + ' cm/rok.'
    ].concat(para ? ['Pomiary do oceny tempa · ' + para] : [], r.zastrzezenia || []);
    return {
      etykieta: 'SDS tempa',
      wartosc: fmtS(r.sds),
      nota: fmtCentyl(r.centyl) + ' centyl · mediana ' + fmt(r.mediana, 2) + ' cm/rok',
      podpis: 'wg ' + zrodloKrotkie(r),
      linie: linie,
      szczegoly: szczegoly
    };
  }

  function velocityHtml(vel, model) {
    if (!vel) return '';
    var T = tempoModul();
    var f = T ? T.formatuj(vel) : null;
    if (!f) return '';
    var nawias = f.odstep ? ' (' + f.odstep + (f.pozaOknem ? ', poza oknem oceny normy' : '') + ')'
      : (f.pozaOknem ? ' (poza oknem oceny normy)' : '');
    var txt = '<span class="vta-lbl">' + esc(f.etykieta) + ':</span> ' + esc(f.wartosc) + esc(nawias);
    if (f.ocena) txt += ' — <span class="vta-' + esc(f.ocena.cls) + '">' + esc(f.ocena.zdanie) + '</span>';
    if (f.opisPary) txt += ' <small>· ' + esc(f.opisPary) + '</small>';
    return '<p>' + txt + '</p>' + hvSdsHtml(vel, model);
  }

  function delayedPubertyHtml(model, cls) {
    if (!model || !model.delayedPuberty) return '';
    var lim = model.sex === 'M' ? '14' : '13';
    return '<p class="' + cls + '">' + axisName(model.context) + ' I w wieku powyżej ' + lim + ' lat — obraz opóźnionego dojrzewania, wskazana ocena</p>';
  }

  function segmentsTableHtml(model) {
    var rows = '';
    model.metrics.forEach(function (m) {
      m.segments.forEach(function (s) {
        rows += '<tr><td>' + esc(m.title) + '</td>'
          + '<td>' + esc(fmtAgeM(s.a.ageMonths) + ' → ' + fmtAgeM(s.b.ageMonths)) + '</td>'
          + '<td>' + esc(fmtC(s.a.c) + 'c → ' + fmtC(s.b.c) + 'c') + '</td>'
          + '<td>' + esc(fmtP(s.a.sd) + ' → ' + fmtP(s.b.sd)) + '</td>'
          + '<td>' + (s.verdict ? vSpan(s.verdict) : '<span class="vta-stable">odstęp <' + P.SEGMENT_MIN_GAP_M + ' mies. — bez werdyktu</span>') + '</td></tr>';
      });
    });
    if (!rows) return '';
    return '<details><summary>Szczegóły odcinków trajektorii</summary>'
      + '<table><thead><tr><th>Parametr</th><th>Odcinek</th><th>Centyle</th><th>SDS</th><th>Werdykt</th></tr></thead>'
      + '<tbody>' + rows + '</tbody></table></details>';
  }

  function buildHtml(model, opts) {
    if (!model || !model.metrics || !model.metrics.length) return '';
    ensureStyle();
    var hideRedFlag = !!(opts && opts.hideRedFlag); // flagę pokazuje baner karty (wariant 1) — bez powtórki
    var html = '<div class="adv-growth-result-block adv-growth-result-block--trajectory"><div class="vta">';
    html += '<p class="vta-title"><strong>Automatyczna analiza trajektorii (siatka centylowa)</strong></p>';
    model.metrics.forEach(function (m) { html += metricSummaryHtml(hideRedFlag ? withoutRedFlag(m) : m); });
    html += velocityHtml(model.velocity, model);
    html += delayedPubertyHtml(model, 'vta-warn');
    html += segmentsTableHtml(model);
    html += '<p class="vta-note">Analiza przesiewowa: progi i słownik werdyktów identyczne z panelem porównania A→B na siatkach oraz alarmami karty; nie zastępuje oceny klinicznej.</p>';
    html += '</div></div>';
    return html;
  }

  function withoutRedFlag(m) {
    if (!m || !m.redFlag) return m;
    var c = {};
    for (var k in m) c[k] = m[k];
    c.redFlag = null;
    return c;
  }

  function analyzeAndRenderHtml(input, opts) {
    try {
      var model = analyze(input);
      return model ? buildHtml(model, opts) : '';
    } catch (e) {
      return '';
    }
  }

  // ── Renderer dla Karty pacjenta — język wizualny panelu „Porównanie pomiarów" (.vilda-cmp-*) ──

  var PSTYLE_ID = 'vtap-style';
  var PCSS = [
    '.vtap{margin:12px 2px 2px;background:#fff;border:1px solid #e3ecec;border-radius:14px;overflow:hidden}',
    '.vtap summary{list-style:none;cursor:pointer}',
    '.vtap summary::-webkit-details-marker{display:none}',
    '.vtap .vtap-h{font-size:13px;margin:0;padding:11px 14px;background:linear-gradient(90deg,#0a6b73,#00838d);color:#fff;display:flex;justify-content:space-between;align-items:baseline;gap:8px;font-weight:800;flex-wrap:wrap}',
    '.vtap .vtap-h .tg{font-size:10.5px;font-weight:700;background:rgba(255,255,255,.16);border-radius:999px;padding:1px 9px}',
    '.vtap .vtap-h .tg::after{content:"zwiń ▾"}',
    '.vtap details:not([open])>summary .tg::after{content:"rozwiń ▸"}',
    '.vtap .vtap-meta{padding:8px 14px;background:#f2f9f9;border-bottom:1px solid #e3ecec;display:flex;gap:6px;flex-wrap:wrap}',
    // P-OTYLOSC-CYKLE rata 4: żeton dłuższy niż pasek (kurs „… · od 12 lat 1 mies. do 12 lat 10 mies.” w karcie na telefonie)
    // zawija tekst w sobie zamiast wystawać poza ucięty kontener; gdy się mieści, wygląda jak dotąd (nowrap zostaje na kluczu).
    '.vtap .vtap-mchip{display:inline-flex;align-items:center;gap:5px;background:#fff;border:1px solid #d9e8e8;border-radius:999px;padding:2px 9px;font-size:11px;font-weight:600;color:#39555b;white-space:normal;max-width:100%}',
    '.vtap .vtap-mchip .k{font-size:9.5px;font-weight:800;letter-spacing:.05em;text-transform:uppercase;color:#7d979b;white-space:nowrap}',
    // P-OTYLOSC-SIATKI: pomiary od pacjenta — kolory odznaki „pacjent” z „Wpisy leczenia”.
    '.vtap .vtap-mchip.vtap-pac{background:#fff4e0;border-color:#f0c38a;color:#8a4b00}',
    '.vtap .vtap-card.vtap-card-pac{border-top-color:#f0c38a;border-right-color:#f0c38a;border-bottom-color:#f0c38a}',
    '.vtap .vtap-card .vtap-pac-l{align-self:flex-start;background:#fff4e0;border:1px solid #f0c38a;border-radius:999px;padding:1px 7px;font-size:10.5px;font-weight:700;color:#8a4b00}',
    '.vtap .vtap-flag{padding:9px 14px;background:#fdecea;border-bottom:1px solid #f6d4d0;font-size:12px;font-weight:700;color:#b71c1c;line-height:1.45}',
    '.vtap .vtap-flag.vw{background:#fdf1e5;border-bottom-color:#f6dfc6;color:#c75d00}',
    '.vtap .vtap-row{padding:9px 14px;border-top:1px solid #eef4f4}',
    '.vtap .vtap-cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px;padding:12px 14px 4px}',
    '.vtap .vtap-card{border:1px solid #e3ecec;border-left:4px solid #b9c8ca;border-radius:10px;padding:9px 11px;display:flex;flex-direction:column;gap:3px;min-width:0}',
    '.vtap .vtap-hvc{border-left-color:#00838d}',
    '.vtap .vtap-hv-src{font-size:10.5px;line-height:1.4;color:#6b878c;margin-top:1px}',
    '.vtap .vtap-card.cw{border-left-color:#dcb27a}',
    '.vtap .vtap-card.cb{border-left-color:#d98a80}',
    '.vtap .vtap-card.cg{border-left-color:#8cc3ab}',
    '.vtap .vtap-card .top{display:flex;justify-content:space-between;align-items:center;gap:6px}',
    '.vtap .vtap-card .nm{font-size:10.5px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:#0d5a61}',
    '.vtap .vtap-card .big{font-size:18px;font-weight:800;letter-spacing:-.01em;color:#243b40;font-variant-numeric:tabular-nums}',
    '.vtap .vtap-card .big .d{font-size:11px;font-weight:700;margin-left:6px}',
    '.vtap .vtap-card .sub{font-size:11.5px;color:#5a7274;font-variant-numeric:tabular-nums}',
    '.vtap .vtap-card .vdt{border-top:1px dashed #e3ecec;margin-top:4px;padding-top:5px;font-size:11px;font-weight:700;line-height:1.4}',
    '.vtap .vtap-card .vdt::before{content:"●";font-size:8px;vertical-align:2px;margin-right:5px}',
    '.vtap .vt-w{color:#c75d00}.vtap .vt-b{color:#c62828}.vtap .vt-g{color:#0f6e56}.vtap .vt-s{color:#3f5459}',
    '.vtap .vtap-seg{font-size:10.5px;color:#4a6168;margin-top:2px;line-height:1.4}',
    '.vtap .vtap-tempo{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:8px 14px 12px;padding:8px 11px;background:#f7fbfb;border:1px solid #e3ecec;border-radius:10px}',
    '.vtap .vtap-tempo .nm{font-size:10.5px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:#0d5a61}',
    '.vtap .vtap-tempo .v{font-size:15px;font-weight:800;color:#243b40;font-variant-numeric:tabular-nums}',
    '.vtap .vtap-tempo .mut{font-size:11px;color:#5a7274}',
    '.vtap .vtap-tempo .note{font-size:10.5px;color:#5a7274;flex-basis:100%;line-height:1.4}',
    '.vtap .vtap-chip{display:inline-flex;align-items:center;font-size:11px;font-weight:700;padding:2px 9px;border-radius:999px;white-space:normal;min-width:0;line-height:1.35;text-align:left}',
    '.vtap .vtap-chip.vg{background:#e7f6ef;color:#0f6e56}',
    '.vtap .vtap-chip.vs{background:#eef2f4;color:#3f5459}',
    '.vtap .vtap-chip.vw{background:#fdf1e5;color:#c75d00}',
    '.vtap .vtap-chip.vb{background:#fdecea;color:#c62828}',
    '.vtap .vtap-det>summary{padding:9px 14px;background:#f7fbfb;border-top:1px solid #eef4f4;font-size:11.5px;font-weight:800;color:#0a6b73}',
    '.vtap .vtap-det>summary::before{content:"▸ "}',
    '.vtap .vtap-det[open]>summary::before{content:"▾ "}',
    '.vtap .vtap-tb{padding:4px 14px 12px;overflow-x:auto}',
    '.vtap .vtap-tb table{width:100%;border-collapse:collapse;font-size:12px;min-width:430px;font-variant-numeric:tabular-nums}',
    '.vtap .vtap-tb th{font-size:10px;letter-spacing:.05em;text-transform:uppercase;background:#00b0a6;color:#fff;font-weight:800;text-align:left;padding:6px 8px}',
    '.vtap .vtap-tb th:first-child{border-radius:8px 0 0 8px}',
    '.vtap .vtap-tb th:last-child{border-radius:0 8px 8px 0}',
    '.vtap .vtap-tb td{padding:6px 8px;border-bottom:1px solid #eef4f4;white-space:nowrap}',
    '.vtap .vtap-tb td:last-child{white-space:normal;min-width:190px;line-height:1.35}',
    '.vtap .vtap-foot{padding:9px 14px;background:#f7fbfb;border-top:1px solid #eef4f4;font-size:11px;color:#5a7274;line-height:1.45}'
  ].join('\n');

  function ensurePatientStyle() {
    try {
      var d = w.document;
      if (!d || d.getElementById(PSTYLE_ID)) return;
      var st = d.createElement('style');
      st.id = PSTYLE_ID;
      st.textContent = PCSS;
      (d.head || d.documentElement).appendChild(st);
    } catch (e) { /* brak DOM (test) */ }
  }

  var CHIP_CLS = { good: 'vg', stable: 'vs', warn: 'vw', bad: 'vb' };

  // Pasek żetonów meta (makieta B, decyzja właściciela 2026-08-15): zakres/pomiary/źródło
  // + kontekst kliniczny jako oddzielne żetony z małą etykietą, zamiast ciągu tekstu.
  // Pełne nazwy kliniczne („kanał rodzicielski (MPH)", „zamierzona redukcja (…)") żyją
  // w atrybutach title — widoczna etykieta jest skrótowa.
  function mchip(key, val, title) {
    return '<span class="vtap-mchip"' + (title ? ' title="' + esc(title) + '"' : '') + '>'
      + (key ? '<span class="k">' + key + '</span>' : '') + esc(val) + '</span>';
  }

  function chipRedukcji(k) {
    return mchip('⬇ redukcja', (k.label ? k.label + ' · ' : '') + 'od ' + fmtAgeM(k.a) + (k.b != null ? ' do ' + fmtAgeM(k.b) : ' — nadal'),
      'zamierzona redukcja' + (k.label ? ' (' + k.label + ')' : '') + ' (oznaczone odcinki: ⬇)');
  }

  function metaStripHtml(model) {
    var n = model.points.length;
    var items = [
      mchip('okres', fmt(model.points[0].ageMonths / 12, 1) + ' → ' + fmt(model.points[n - 1].ageMonths / 12, 1) + ' r.ż.'),
      mchip('', n + ' pomiar' + (n === 1 ? '' : n < 5 ? 'y' : 'ów'))
    ];
    // P-OTYLOSC-SIATKI: ile pomiarów analizy podał pacjent („Wpisy leczenia” w Karcie) — żeton w kolorze odznaki „pacjent”.
    var nPac = model.points.filter(function (p) { return p.zrodloMasy === 'pacjent' || p.zrodloWzrostu === 'pacjent'; }).length;
    if (nPac) {
      items.push('<span class="vtap-mchip vtap-pac" title="masa lub wzrost z „Wpisy leczenia”, podane przez pacjenta">w tym '
        + nPac + ' od pacjenta</span>');
    }
    if (model.source) items.push(mchip('źródło', model.source === 'DS' ? 'Zemel 2015' : model.source));
    var ctx = model.context;
    if (ctx) {
      if (typeof ctx.mpSds === 'number' && isFinite(ctx.mpSds)) items.push(mchip('🧬 MPH', 'SDS ' + fmtP(ctx.mpSds), 'kanał rodzicielski (MPH)'));
      // P-GH-WZNOWIENIE część 1: przy kilku kursach GH — żeton na KAŻDY kurs (jak kursy otyłości niżej); koperta
      // zlewała kursy w jedno „od … — nadal”, z przerwą liczoną jak leczenie. Przy jednym kursie — z koperty, jak dotąd.
      var kGh = kursyZ(ctx, 'gh');
      var chipGh = function (k) { return mchip('💉 GH', 'od ' + fmtAgeM(k.a) + (k.b != null ? ' do ' + fmtAgeM(k.b) : ' — nadal'), 'terapia GH (oznaczone odcinki: 💉)'); };
      if (kGh.length > 1) kGh.forEach(function (k) { items.push(chipGh(k)); });
      else if (ctx.gh) items.push(chipGh(ctx.gh));
      // P-OTYLOSC-CYKLE rata 4: przy kilku kursach leczenia otyłości (cyklach) — żeton na KAŻDY kurs, w kolejności
      // listy kursów; koperta zlewała dwa cykle w jedno „Wegovy · od … — nadal". Przy jednym kursie żeton z koperty,
      // jak dotąd (ten sam przedział i ta sama etykieta).
      var kRd = kursyZ(ctx, 'red');
      if (kRd.length > 1) kRd.forEach(function (k) { items.push(chipRedukcji(k)); });
      else if (ctx.red) items.push(chipRedukcji(ctx.red));
      var TROMAN = ['I', 'II', 'III', 'IV', 'V'];
      if (ctx.tannerStage != null) items.push(mchip(axisName(ctx), (TROMAN[ctx.tannerStage - 1] || String(ctx.tannerStage))
        + (ctx.tannerAtAgeMonths != null ? ' (z zapisu w wieku ' + fmtAgeM(ctx.tannerAtAgeMonths) + ')' : '')));
      else if (ctx.tannerStale && ctx.tannerStaleStage != null) items.push(mchip(axisName(ctx), (TROMAN[ctx.tannerStaleStage - 1] || String(ctx.tannerStaleStage))
        + ' (z zapisu w wieku ' + fmtAgeM(ctx.tannerAtAgeMonths) + ' — nieaktualny, pominięty w ocenie)'));
      if (ctx.boneAge) items.push(mchip('wiek kostny', fmtAgeM(ctx.boneAge.baMonths) + (ctx.boneAge.atAgeMonths != null ? ' (oznaczony w wieku ' + fmtAgeM(ctx.boneAge.atAgeMonths) + (ctx.boneAge.przyjete ? ', daty badania nie zapisano' : '') + ')' : '')));
    }
    return '<div class="vtap-meta">' + items.join('') + '</div>';
  }

  function chipHtml(v) {
    if (!v) return '';
    return '<span class="vtap-chip ' + (CHIP_CLS[v.t] || 'vs') + '">' + esc(v.l) + '</span>';
  }

  // Miniatura trendu SDS: polilinia z wyróżnioną ostatnią kropką (czysto poglądowa, bez osi).
  function sparklineSvg(series, tone) {
    if (!series || series.length < 2) return '';
    var xs = series.map(function (p) { return p.ageMonths; });
    var ys = series.map(function (p) { return p.sd; });
    var x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs);
    var y0 = Math.min.apply(null, ys), y1 = Math.max.apply(null, ys);
    var xr = x1 - x0 || 1, yr = (y1 - y0) < 0.4 ? 0.4 : (y1 - y0);
    var ym = (y0 + y1) / 2;
    var pts = series.map(function (p) {
      var x = 4 + 84 * (p.ageMonths - x0) / xr;
      var y = 11 - 16 * (p.sd - ym) / yr;
      return { x: Math.round(x * 10) / 10, y: Math.round(Math.max(2, Math.min(20, y)) * 10) / 10 };
    });
    var line = tone === 'danger' ? '#d98a80' : tone === 'warn' ? '#dcb27a' : tone === 'good' ? '#8cc3ab' : '#8fb6ba';
    var dot = tone === 'danger' ? '#c62828' : tone === 'warn' ? '#c75d00' : tone === 'good' ? '#0f6e56' : '#0a6b73';
    var d = pts.map(function (p, i) { return (i ? 'L' : 'M') + p.x + ',' + p.y; }).join(' ');
    var last = pts[pts.length - 1];
    return '<svg viewBox="0 0 92 22" width="92" height="22" aria-hidden="true">'
      + '<path d="' + d + '" fill="none" stroke="' + line + '" stroke-width="1.6"/>'
      + '<circle cx="' + last.x + '" cy="' + last.y + '" r="2.6" fill="' + dot + '"/></svg>';
  }

  // Kolor sparkline'a = werdykt wiersza (ten sam, który zasila chip) — jedno źródło prawdy
  // koloru w wierszu (decyzja właściciela 2026-08-14). Pozycja centylowa (m.tone) zostaje
  // wyłącznie jako fallback, gdy wiersz nie ma werdyktu (np. za krótki okres obserwacji).
  var VERDICT_TONE = { bad: 'danger', warn: 'warn', good: 'good', stable: 'normal' };

  function rowTone(m) {
    var v = naglowekMetryki(m);
    return (v && VERDICT_TONE[v.t]) || m.tone;
  }

  var STRIPE_CLS = { bad: 'cb', warn: 'cw', good: 'cg', stable: 'cs' };
  var TEXT_CLS = { bad: 'vt-b', warn: 'vt-w', good: 'vt-g', stable: 'vt-s' };

  // Karta statusu parametru (makieta B): pasek koloru werdyktu, przejście centylowe z ΔSDS
  // jako liczba wiodąca, werdykt jako zdanie pod kreską (nie chip).
  function patientMetricCardHtml(m) {
    var v = naglowekMetryki(m);
    var tCls = TEXT_CLS[v && v.t] || 'vt-s';
    var html = '<div class="vtap-card ' + (STRIPE_CLS[v && v.t] || 'cs') + (m.odPacjenta ? ' vtap-card-pac' : '') + '">'
      + '<div class="top"><span class="nm">' + esc(m.title) + '</span>'
      + '<span class="sp">' + sparklineSvg(m.series, rowTone(m)) + '</span></div>'
      // P-OTYLOSC-SIATKI: metryka liczona z wartościami od pacjenta — podpis na karcie (wariant B makiety).
      + (m.odPacjenta ? '<div class="vtap-pac-l">z wpisami od pacjenta (' + m.odPacjenta + ')</div>' : '')
      + '<div class="big">' + esc(fmtC(m.first.c)) + 'c<span aria-hidden="true"> → </span>' + esc(fmtC(m.last.c)) + 'c'
      + '<span class="d ' + tCls + '">ΔSDS ' + esc(fmtP(m.last.sd - m.first.sd)) + '</span></div>'
      + '<div class="sub">' + esc(fmt(m.first.value, m.dec)) + ' → ' + esc(fmt(m.last.value, m.dec) + (m.unit ? ' ' + m.unit : ''))
      + ' · SDS ' + esc(fmtP(m.first.sd) + ' → ' + fmtP(m.last.sd)) + '</div>';
    if (v) html += '<div class="vdt ' + tCls + '">' + esc(fazaPrefiks(m) + v.l + fazaSufiks(m)) + '</div>';
    var fl = fazaLiniaTekst(m);
    if (fl) html += '<div class="vtap-seg' + (fl.ton === 'bad' ? ' vt-b' : fl.ton === 'warn' ? ' vt-w' : '') + '">' + esc(fl.tekst) + '</div>';
    if (m.treatment) html += '<div class="vtap-seg">' + esc(chipLiniaTekst(m)) + '</div>';
    if (m.worst && m.worst.verdict && (m.worst.verdict.t === 'bad' || m.worst.verdict.t === 'warn') && m.segments.length > 1) {
      html += '<div class="vtap-seg">↳ najpoważniejszy odcinek: ' + esc(fmtAgeM(m.worst.a.ageMonths)) + ' → '
        + esc(fmtAgeM(m.worst.b.ageMonths)) + ' (ΔSDS ' + esc(fmtP(m.worst.dSds)) + ') — ' + esc(m.worst.verdict.l) + '</div>';
    }
    return html + '</div>';
  }

  var CHIP_BY_CLS = { bad: 'vb', warn: 'vw', good: 'vg', stable: 'vs' };

  // Belka Tempo (makieta B): wartość + krótki werdykt w chipie, norma i kontekst
  // pokwitaniowy w wyciszonej dopisce — bez zagnieżdżonych nawiasów.
  function patientVelocityRowHtml(vel) {
    if (!vel) return '';
    var T = tempoModul();
    var f = T ? T.formatuj(vel) : null;
    if (!f) return '';
    var a = f.ocena;
    var chip = a ? '<span class="vtap-chip ' + (CHIP_BY_CLS[a.cls] || 'vs') + '">' + esc(a.short) + '</span>'
      : '<span class="vtap-chip vs">poza oknem oceny normy</span>';
    var okres = [f.odstep, f.opisPary].filter(Boolean).join(' · ');
    return '<div class="vtap-tempo"><span class="nm">Tempo</span>'
      + '<span class="v">' + esc(f.wartosc) + '</span>'
      + (okres ? '<span class="mut">' + esc(okres) + '</span>' : '')
      + chip
      + (a && a.note ? '<span class="note">' + esc(a.note) + '</span>' : '')
      + '</div>';
  }

  function patientSegmentsHtml(model) {
    var rows = '', count = 0;
    model.metrics.forEach(function (m) {
      m.segments.forEach(function (s) {
        count += 1;
        var mark = s.ghOn ? ' 💉' : s.rdOn ? ' ⬇' : '';
        rows += '<tr><td>' + esc(m.title) + '</td>'
          + '<td>' + esc(fmtAgeM(s.a.ageMonths) + ' → ' + fmtAgeM(s.b.ageMonths)) + mark + '</td>'
          + '<td>' + esc(fmtC(s.a.c) + 'c → ' + fmtC(s.b.c) + 'c') + '</td>'
          + '<td>' + esc(fmtP(s.a.sd) + ' → ' + fmtP(s.b.sd)) + '</td>'
          + '<td>' + (s.verdict ? chipHtml(s.verdict) : '<span class="vtap-chip vs">odstęp &lt;' + P.SEGMENT_MIN_GAP_M + ' mies.</span>') + '</td></tr>';
      });
    });
    if (!rows) return '';
    return '<details class="vtap-det"><summary>Szczegóły odcinków trajektorii (' + count + ')</summary>'
      + '<div class="vtap-tb"><table><thead><tr><th>Parametr</th><th>Odcinek</th><th>Centyle</th><th>SDS</th><th>Werdykt</th></tr></thead>'
      + '<tbody>' + rows + '</tbody></table></div></details>';
  }

  function buildPatientHtml(model, opts) {
    if (!model || !model.metrics || !model.metrics.length) return '';
    ensurePatientStyle();
    var open = !(opts && opts.collapsed);
    var hideRedFlag = !!(opts && opts.hideRedFlag); // karty: flagę niesie baner (PR #68) — bez powtórki
    var html = '<details class="vtap-main"' + (open ? ' open' : '') + '>'
      + '<summary class="vtap-h"><span>Analiza trajektorii</span><span class="tg"></span></summary>';
    html += metaStripHtml(model);
    hideRedFlag || model.metrics.forEach(function (m) {
      if (m.redFlag) {
        var kp = redFlagKrotko(m.redFlag);
        html += '<div class="vtap-flag' + (kp.ton === 'warn' ? ' vw' : '') + '">⚠ ' + kp.tekst
          + (kp.ton === 'warn' ? '' : ', wskazana ocena endokrynologiczna') + '</div>';
      }
    });
    html += '<div class="vtap-cards">';
    model.metrics.forEach(function (m) { html += patientMetricCardHtml(m); });
    // Kafelek SDS tempa stoi obok wzrostu, masy i BMI (miejsce wskazane przez właściciela
    // 2026-09-09). Zwięzły — szczegóły są pod kafelkiem w zakładce „Status" Karty pacjenta.
    html += patientHvCardHtml(model.velocity, model);
    html += '</div>';
    html += patientVelocityRowHtml(model.velocity);
    if (model.delayedPuberty) {
      html += '<div class="vtap-row"><span class="vtap-chip vw">' + esc(axisName(model.context)) + ' I &gt;' + (model.sex === 'M' ? '14' : '13')
        + ' lat — obraz opóźnionego dojrzewania, wskazana ocena</span></div>';
    }
    html += patientSegmentsHtml(model);
    html += '<div class="vtap-foot">Analiza przesiewowa: progi i słownik identyczne z panelem „Porównanie pomiarów" i alarmami kart wzrostowych. Nie zastępuje oceny klinicznej.</div>';
    html += '</details>';
    return html;
  }

  var COLLAPSE_KEY = 'vildaTrajectoryPanelCollapsed';

  // Stan zwijania per użytkownik (localStorage; domyślnie rozwinięty) — wspólny dla Karty pacjenta
  // i karty „Zaawansowane obliczenia wzrostowe".
  function isPanelCollapsed() {
    try { return !!(w.localStorage && w.localStorage.getItem(COLLAPSE_KEY) === '1'); } catch (e) { return false; }
  }

  // Wpina zapamiętywanie zwijania na pierwszym .vtap-main w podanym elemencie (idempotentnie).
  function wirePanelToggle(scope) {
    try {
      if (!scope || typeof scope.querySelector !== 'function') return false;
      var main = scope.querySelector('.vtap-main');
      if (!main || main._vtaWired) return false;
      main._vtaWired = true;
      var lastOpen = !!main.open;
      main.addEventListener('toggle', function () {
        var open = !!main.open;
        // Początkowy toggle po renderze nie jest zmianą wyboru w tym panelu.
        // Może dotrzeć już po zmianie preferencji w innej ramce powłoki.
        if (open === lastOpen) return;
        lastOpen = open;
        try { w.localStorage && w.localStorage.setItem(COLLAPSE_KEY, open ? '0' : '1'); } catch (e2) { /* prywatny tryb */ }
      });
      return true;
    } catch (e) {
      return false;
    }
  }

  // Metadane widoku Start pochodzą z tego samego modelu co jego treść.
  // Są dostępne tylko w DOM, bez kontekstu oceny ani identyfikatorów pacjenta.
  function workspaceTrajectoryView(model) {
    if (w.__VILDA_HOME_WORKSPACE_PREVIEW__ !== true) return '';
    return JSON.stringify({
      version: model.version, source: model.source, sex: model.sex,
      points: (model.points || []).map(function (p) {
        return { ageMonths: p.ageMonths, ageYears: p.ageYears, height: p.height,
          weight: p.weight, bmi: p.bmi, isCurrent: p.isCurrent };
      }), metrics: model.metrics, velocity: model.velocity,
      delayedPuberty: model.delayedPuberty
    }, function (key, value) { return key === 'uid' ? undefined : value; });
  }

  // Panel trajektorii dla karty „Zaawansowane obliczenia wzrostowe" (hybryda zaakceptowana
  // 2026-08-08): ten sam renderer co w Karcie pacjenta, opakowany w blok wynikowy karty;
  // flaga pozostaje w banerze karty (hideRedFlag), stan zwijania wspólny (domyślnie rozwinięty).
  function buildCardPanelHtml(model, opts) {
    var o = opts || {};
    var html = buildPatientHtml(model, {
      collapsed: o.collapsed != null ? o.collapsed : isPanelCollapsed(),
      hideRedFlag: o.hideRedFlag != null ? o.hideRedFlag : true
    });
    if (!html) return '';
    var viewModel = workspaceTrajectoryView(model);
    var view = viewModel ? ' data-vhome-trajectory="' + esc(viewModel) + '"' : '';
    return '<div class="adv-growth-result-block adv-growth-result-block--trajectory"' + view + '><div class="vtap">' + html + '</div></div>';
  }

  // Montuje panel w Karcie pacjenta: przed pierwszym elementem `beforeSelector` (domyślnie panel
  // porównania), z pamięcią zwinięcia per użytkownik (localStorage — nie dotyka danych pacjenta).
  function renderPatientPanel(container, input, opts) {
    try {
      if (!container || typeof container.appendChild !== 'function') return null;
      var doc = container.ownerDocument || (w.document || null);
      var old = container.querySelector ? container.querySelector('.vtap') : null;
      if (old && old.parentNode) old.parentNode.removeChild(old);
      var model = analyze(input);
      if (!model) return null;
      var html = buildPatientHtml(model, { collapsed: isPanelCollapsed() });
      if (!html || !doc) return null;
      var host = doc.createElement('div');
      host.className = 'vtap';
      host.innerHTML = html;
      var viewModel = workspaceTrajectoryView(model);
      if (viewModel) host.setAttribute('data-vhome-trajectory', viewModel);
      var beforeSel = (opts && opts.before) || '.vilda-cmp-panel';
      var ref = null;
      try { ref = container.querySelector(beforeSel); } catch (e1) { ref = null; }
      if (ref && ref.parentNode === container) container.insertBefore(host, ref);
      else container.appendChild(host);
      wirePanelToggle(host);
      return model;
    } catch (e) {
      return null;
    }
  }

  w.VildaTrajectoryAnalysis = {
    // P-WERDYKT rata 5: nagłówek wiersza i wykrywanie ostatniej fazy (do testów na funkcji produkcyjnej)
    naglowekMetryki: naglowekMetryki,
    fazaOstatnia: fazaOstatnia,
    // P-WERDYKT rata 6: kursy leczenia i okno chipu (do testów na funkcji produkcyjnej)
    therapyIntervals: therapyIntervals,
    // P-GH-WZNOWIENIE część 1: kursy GH — jedno źródło dla Karty pacjenta i analizy trajektorii
    ghKursy: ghKursy,
    // reguła sprzed P-GH-WZNOWIENIE (przerwa ≥ KURS_PRZERWA_MIN_M) — już tylko zapas kursów otyłości (do testów)
    kursyZPrzerwa: kursyZPrzerwa,
    // P-OTYLOSC-CYKLE rata 4: kursy otyłości z cykli i dolna granica tolerancji startu (do testów)
    kursyOtylosci: kursyOtylosci,
    dolnaGranicaStartu: dolnaGranicaStartu,
    kursOkna: kursOkna,
    oknoKursu: oknoKursu,
    chipNaglowka: chipNaglowka,
    chipLiniaTekst: chipLiniaTekst,
    version: VERSION,
    PARAMS: P,
    statFor: statFor,
    verdictForPair: verdictForPair,
    verdictForPairCtx: verdictForPairCtx,
    pairVerdictInContext: pairVerdictInContext,
    buildClinicalContext: buildClinicalContext,
    therapyInterval: therapyInterval,
    reductionLabel: reductionLabel,
    mphFromParents: mphFromParents,
    overlapM: overlapM,
    weightBmiOverlayVerdict: weightBmiOverlayVerdict,
    heightPositionOverlayVerdict: heightPositionOverlayVerdict,
    bmiSpeedOverlayVerdict: bmiSpeedOverlayVerdict,
    zoneForPair: zoneForPair,
    zoneLabel: zoneLabel,
    chan: chan,
    toneCent: toneCent,
    buildPoints: buildPoints,
    assessVelocityValue: assessVelocityValue,
    // Udostepnione dla vilda_patient_narrative.js: opis tempa MUSI byc ten sam, ktory
    // widzi lekarz na karcie. Kopia tej logiki w drugim module rozjechalaby sie po
    // pierwszej zmianie progu.
    velocityAssessment: velocityAssessment,
    analyze: analyze,
    heightRedFlagOf: heightRedFlagOf,
    redFlagBannerHtml: redFlagBannerHtml,
    redFlagKrotko: redFlagKrotko,
    heightUpFlagOf: heightUpFlagOf,
    buildHtml: buildHtml,
    buildCardAlertsHtml: buildCardAlertsHtml,
    analyzeAndRenderHtml: analyzeAndRenderHtml,
    buildPatientHtml: buildPatientHtml,
    hvSdsPodsumowanie: hvSdsPodsumowanie,
    hvSdsDlaPodsumowania: hvSdsDlaPodsumowania,
    hvSdsDlaOpisu: hvSdsDlaOpisu,
    hvSdsKafelek: hvSdsKafelek,
    buildCardPanelHtml: buildCardPanelHtml,
    isPanelCollapsed: isPanelCollapsed,
    wirePanelToggle: wirePanelToggle,
    renderPatientPanel: renderPatientPanel
  };
})(typeof window !== 'undefined' ? window : globalThis);
