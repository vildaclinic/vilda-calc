/* vilda_gh_response_b64.js — prog odpowiedzi na leczenie hormonem wzrostu wg programu B.64.
 *
 * Czytelny modul wg AGENTS.md §2. Monitor terapii GH pokazywal dotad tempo wzrastania
 * w cm/rok bez zadnego odniesienia. Zalacznik B.64 podaje jedna twarda liczbe — w kryteriach
 * WYLACZENIA z programu: „niezadowalajacy efekt leczenia definiowany jako przyrost wysokosci
 * ciala swiadczeniobiorcy leczonego hormonem wzrostu ponizej 2 cm/rok".
 *
 * ZASADA NADRZEDNA: to jest KRYTERIUM PROGRAMU, NIE OCENA KLINICZNA. O wylaczeniu decyduje
 * Zespol Koordynacyjny ds. Stosowania Hormonu Wzrostu. Modul mowi wylacznie, po ktorej
 * stronie tej liczby jest zmierzone tempo — i kazde zdanie to nazywa.
 *
 * ZADNEGO NOWEGO PROGU: 2 cm/rok pochodzi doslownie z zalacznika. Drugi prog uzyty
 * w module — 180 dni — tez jest z zalacznika: to przewidziany w nim odstep monitorowania.
 * Do SW 1.0.946 sluzyl wylacznie do oznaczenia krotszego okresu i NIE zmienial oceny.
 * Od P-TEMPO etap 4 (decyzja wlasciciela 2026-09-15): odstep krotszy niz 180 dni to ODMOWA
 * werdyktu — kryterium formalne programu nie jest stosowane do tempa przeliczonego z okresu
 * krotszego, niz program przewiduje; modul mowi, ze nie zastosowal kryterium, i dlaczego.
 * P-GH-B64-OKRES: oba widoki oceniają ostatni punkt bieżącego kursu według reguły Karty.
 * Wiersze DocPro nadal opisują odcinki między kolejnymi kontrolami.
 *
 * PROG NA LICZBIE WIDOCZNEJ (P-GH-WSKAZNIKI, decyzja wlasciciela 12a z 2026-12-09, wersja 3):
 * tempo porownujemy z progiem 2 cm/rok po zaokragleniu do 0,1 — tak, jak stoi w zdaniu („2,0 cm/rok”).
 * Do wersji 2 tempo 1,95–1,99 dawalo zdanie „2,0 cm/rok — ponizej progu 2 cm/rok”. Ta sama regula
 * w DocPro i w Karcie pacjenta (kolor kafla tempa, vilda_gh_wskazniki.js kolorTempa).
 */
(function (w) {
  'use strict';

  var VERSION = '5';

  var PROG_CM_ROK = 2;        // B.64, kryteria wylaczenia
  var OKNO_PROGRAMU_LAT = 0.5; // bez dokładnych dni pozostaje wiek w miesiącach
  var OKNO_PROGRAMU_DNI = 180; // B.64

  var ZASTRZEZENIE = 'To kryterium programu, nie ocena kliniczna.';

  function num(x) {
    var v = typeof x === 'string' ? parseFloat(String(x).replace(',', '.')) : x;
    return typeof v === 'number' && isFinite(v) ? v : null;
  }

  function fmt(v, n) {
    var x = num(v);
    if (x == null) return '—';
    return x.toFixed(n == null ? 1 : n).replace('.', ',');
  }

  function miesiace(lata) {
    var l = num(lata);
    if (l == null) return null;
    return Math.round(l * 12);
  }

  /* Ostatni punkt monitorowania, ktory w ogole ma policzone tempo. Punkt wlaczenia go nie ma
   * (nie ma z czym porownac), wiec szukamy od konca. */
  function ostatniZTempem(punkty) {
    if (!Array.isArray(punkty)) return null;
    for (var i = punkty.length - 1; i >= 0; i -= 1) {
      var p = punkty[i];
      if (p && num(p.gv_abs) != null) return p;
    }
    return null;
  }

  function krotkie(lata, dni) {
    return dni != null ? dni < OKNO_PROGRAMU_DNI : lata != null && lata < OKNO_PROGRAMU_LAT;
  }

  /* Wejscie: { tempoCmRok, oknoLat, oknoDni?, opisPary? }. Zwraca null, gdy nie ma czego oceniac — brak tempa
   * to brak zdania, a nie zdanie o zerowym tempie. */
  function ocen(we) {
    var i = we && typeof we === 'object' ? we : {};
    var v = num(i.tempoCmRok);
    if (v == null) return null;
    var okno = num(i.oknoLat);
    var dni = num(i.oknoDni);
    if (i.oknoDni != null && (!Number.isInteger(dni) || dni <= 0)) return null;
    var oknoKrotkie = krotkie(okno, dni);
    var okres = dni != null ? dni + (dni === 1 ? ' dzień' : ' dni') : miesiace(okno) + ' mies.';
    var para = typeof i.opisPary === 'string' && i.opisPary ? ' Porównanie ' + i.opisPary.replace(/\.$/, '') + '.' : '';

    if (oknoKrotkie) {
      return {
        version: VERSION,
        tempoCmRok: v,
        prog: PROG_CM_ROK,
        ponizejProgu: null,
        odmowa: true,
        oknoLat: okno,
        oknoDni: dni,
        oknoMies: miesiace(okno),
        oknoKrotkie: true,
        tekst: 'Tempo wzrastania w trakcie leczenia hormonem wzrostu (' + fmt(v, 1)
          + ' cm/rok) policzono z ' + okres + ', czyli krócej niż 180 dni '
          + 'monitorowania przewidziane w programie lekowym B.64 — kryterium ' + PROG_CM_ROK
          + ' cm/rok nie zostało zastosowane.' + para + ' ' + ZASTRZEZENIE
      };
    }

    // Decyzja 12a: liczba widoczna (toFixed(1), jak fmt(v, 1) w zdaniu) — 1,95 to „2,0”, czyli nie ponizej progu.
    var widoczne = Number(v.toFixed(1));
    var ponizej = widoczne < PROG_CM_ROK;
    var zdanie = 'Tempo wzrastania w trakcie leczenia hormonem wzrostu wynosi '
      + fmt(v, 1) + ' cm/rok';
    if (okno != null || dni != null) zdanie += ' (z ' + okres + ')';
    zdanie += ' — ';
    if (ponizej) {
      zdanie += 'poniżej progu ' + PROG_CM_ROK + ' cm/rok, przy którym program lekowy B.64 '
        + 'definiuje efekt leczenia jako niezadowalający.';
    } else {
      zdanie += (widoczne === PROG_CM_ROK ? 'na poziomie' : 'powyżej')
        + ' progu ' + PROG_CM_ROK + ' cm/rok, poniżej którego program lekowy B.64 '
        + 'uznaje efekt leczenia za niezadowalający.';
    }
    zdanie += para + ' ' + ZASTRZEZENIE;

    return {
      version: VERSION,
      tempoCmRok: v,
      prog: PROG_CM_ROK,
      ponizejProgu: ponizej,
      odmowa: false,
      oknoLat: okno,
      oknoDni: dni,
      oknoMies: miesiace(okno),
      oknoKrotkie: false,
      tekst: zdanie
    };
  }

  // Monitor przekazuje oryginalne punkty GH. Z samych prędkości między
  // kolejnymi kontrolami nie da się ustalić pary wybranej przez Kartę.
  function ocenPunktyGH(punkty) {
    var W = w.VildaGhWskazniki;
    if (!W || typeof W.oknoBiezacegoKursu !== 'function') return null;
    var odcinek = W.oknoBiezacegoKursu(punkty);
    if (!odcinek || odcinek.cmPerYear == null) return null;
    return ocen({
      tempoCmRok: odcinek.cmPerYear,
      oknoLat: odcinek.gapM / 12,
      oknoDni: odcinek.gapDays,
      opisPary: w.VildaTempoWzrastania.opisPary(odcinek)
    });
  }

  /* Zgodność z dawnym API dla obliczonych metryk. Bieżące widoki nie wybierają
   * okresu z wierszy tabeli, bo taki wybór mógłby pominąć ostatnią kontrolę. */
  function ostatniZOknemProgramu(punkty) {
    if (!Array.isArray(punkty)) return null;
    for (var i = punkty.length - 1; i >= 0; i -= 1) {
      var p = punkty[i];
      if (p && num(p.gv_abs) != null && (num(p.gvOknoLat) != null || num(p.gvOknoDni) != null)
          && !krotkie(num(p.gvOknoLat), num(p.gvOknoDni))) return p;
    }
    return null;
  }

  function ocenOstatni(punkty) {
    var p = ostatniZOknemProgramu(punkty) || ostatniZTempem(punkty);
    if (!p) return null;
    return ocen({ tempoCmRok: p.gv_abs, oknoLat: p.gvOknoLat, oknoDni: p.gvOknoDni, opisPary: p.gvOpisPary });
  }

  w.VildaGhResponseB64 = {
    VERSION: VERSION,
    PROG_CM_ROK: PROG_CM_ROK,
    OKNO_PROGRAMU_LAT: OKNO_PROGRAMU_LAT,
    OKNO_PROGRAMU_DNI: OKNO_PROGRAMU_DNI,
    ZASTRZEZENIE: ZASTRZEZENIE,
    ostatniZTempem: ostatniZTempem,
    ostatniZOknemProgramu: ostatniZOknemProgramu,
    ocen: ocen,
    ocenPunktyGH: ocenPunktyGH,
    ocenOstatni: ocenOstatni
  };
}(typeof window !== 'undefined' ? window : this));
