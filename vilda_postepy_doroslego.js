/* vilda_postepy_doroslego.js — JEDYNE miejsce, w którym aplikacja liczy POSTĘPY REDUKCJI
 * MASY CIAŁA U DOROSŁEGO. Wszyscy inni tylko wołają i rysują.
 *
 * P-POSTEPY rata 1 (decyzja właściciela 2026-09-19: „1. każdemu dorosłemu z dwoma pomiarami,
 * 2. poproszę dwa warianty do wyboru, 3. zostaw poza zestawem”).
 *
 * PO CO TO POWSTAŁO. Dziecko ma w Karcie Pacjenta siatki centylowe; dorosły ma tę zakładkę
 * pustą i komunikat, że siatki są tylko dla pacjentów poniżej 18 lat. Pacjent leczony z powodu
 * otyłości nie ma więc czym zobaczyć własnego postępu — a to jest dokładnie ten obraz, który
 * najbardziej działa w gabinecie. Ten moduł liczy dane pod taki wykres.
 *
 * CZYSTY SILNIK. Zero DOM, zero zapisu, zero synchronizacji (AGENTS.md §2 i §5). Widok
 * powstaje osobno (`vilda_postepy_doroslego_ui.js`, rata 2), montaż w Karcie Pacjenta osobno.
 *
 * TRZY RZECZY, KTÓRYCH TEN MODUŁ NIE ROBI — i to jest jego architektura, nie niedoróbka:
 *   1. Nie zna progów klas BMI. Pyta o nie `VildaBmi.kategoriaDorosly()`; bez silnika BMI
 *      klasy są puste, a reszta wyniku liczy się dalej.
 *   2. Nie zna kryteriów odstawienia leku. Punkt decyzyjny ChPL czyta z
 *      `ObesityResponseCriteria` (P-CHPL, SW 1.1.10) i PRZEPUSZCZA DALEJ bez przeliczania.
 *      Dla semaglutydu i tirzepatydu ChPL nie podaje u dorosłych ani progu, ani terminu — wtedy
 *      punktu nie ma i to jest poprawny wynik, nie brak danych. Wegovy włączone przed 18. urodzinami
 *      ma kryterium dla młodzieży, więc punkt jest (P-OTYLOSC-WIEK-WLACZENIA).
 *   3. Nie zna drabinki pasm. Bierze ją z `VildaPostepyDoroslegoDane` jako ARGUMENT i niesie
 *      jej nazwę w wyniku (AGENTS.md §3: normy jako dane, nigdy jako założenie silnika).
 *
 * DEFINICJE, KTÓRE MUSZĄ BYĆ JEDNOZNACZNE (każda widoczna w wyniku):
 *   punkt odniesienia — masa, od której liczymy procenty: masa w punkcie „Włączenie” leczenia,
 *                       a gdy leczenia nie ma — pierwszy pomiar serii. Wynik mówi który
 *                       (`punktOdniesienia.zrodlo`), bo od tego zależy KAŻDY procent na wykresie.
 *                       Od raty 4 cykli (P-OTYLOSC-CYKLE) — Włączenie BIEŻĄCEGO cyklu leczenia
 *                       (`VildaCykleLeczenia.podziel`, granicą jest Zakończenie); w cyklu nr ≥ 2
 *                       bez Włączenia — pierwszy pomiar tego cyklu (`pierwszy-pomiar-cyklu`), a gdy
 *                       ten cykl nie ma jeszcze żadnego pomiaru masy — `brak-pomiaru-cyklu` (cała
 *                       seria sprzed odniesienia). Pomiar wcześniejszego cyklu nigdy nie liczy się
 *                       jako postęp bieżącego, także przy remisie dat z odniesieniem. Włączenie
 *                       cyklu nr ≥ 2 zapisane bez masy — ta sama arytmetyka, flaga
 *                       `punktOdniesienia.wlaczenieBezMasy` (teksty nie twierdzą, że Włączenia nie ma).
 *   cykl              — bieżący cykl leczenia: numer, liczba cykli, stan, brak Włączenia
 *                       i kody niezgodności zapisu; `null` bez modułu cykli albo bez punktów.
 *   ubytekPct         — DODATNI odsetek ubytku masy wobec punktu odniesienia (0 przy przyroście).
 *   zmianaMasyPct     — ta sama wielkość ze znakiem (ujemna = ubytek), do wykresu.
 *   tydzien           — pełne tygodnie od punktu odniesienia; ujemny dla pomiarów sprzed niego.
 *                       Liczony z dat, a gdy dat brak — z wieku (przybliżenie, oznaczone flagą
 *                       `czasZWieku`, bo miesiąc kalendarzowy nie jest całkowitą liczbą tygodni).
 *   przekroczenie     — PIERWSZY pomiar, w którym ubytek sięgnął pasma. Bez interpolacji między
 *                       pomiarami: data między wizytami byłaby zmyślona.
 *   nadir             — najmniejsza masa od punktu odniesienia wzwyż.
 *   zmianaBmi         — różnica BMI wobec BMI w punkcie odniesienia (`punktOdniesienia.bmi`).
 *                       `null`, gdy wyjściowego BMI nie da się ustalić: wpis „Włączenie” niesie
 *                       masę, ale nie musi nieść wzrostu, a bez wzrostu nie ma BMI. Wtedy
 *                       bierzemy je z pierwszego pomiaru od odniesienia, a gdy i tam go nie ma —
 *                       delty nie ma i widok ma to powiedzieć, nie podstawiać.
 *   doNastepnegoPasma — ile kilogramów dzieli dzisiejszą masę od najniższego NIEOSIĄGNIĘTEGO
 *                       pasma. `null`, gdy wszystkie pasma już zaliczone — to poprawny wynik.
 *   wskazniki         — klucz werdyktu dla kafelków (`dobrze/neutralnie/uwaga/alarm`), liczony
 *                       z progów w pliku danych. Ten sam słownik, którym mówi panel „Porównanie
 *                       z poprzednim pomiarem”. Widok dobiera wyłącznie odcień, nigdy sens.
 *   utrzymane         — jaka część ubytku z nadiru jest utrzymana dzisiaj (surowa frakcja);
 *                       w piśmiennictwie ta metryka nazywa się %MWL i liczy się od nadiru.
 *                       Próg „istotnego odzysku” (0,75) jest LINIĄ NA WYKRESIE z pliku danych,
 *                       nie kryterium klinicznym — dla farmakoterapii otyłości nie ma
 *                       uzgodnionego progu %MWL. Surowa frakcja jest w wyniku zawsze.
 *   leczenie          — czy pacjent jest na leku. Ta sama frakcja znaczy co innego na leczeniu
 *                       (spadek poniżej progu to rzadkie zdarzenie i realny sygnał) i po jego
 *                       odstawieniu (przeciętna trajektoria przekracza próg w ciągu kwartału).
 *                       Silnik tego nie interpretuje — oddaje stan, żeby widok mógł. Z modułem
 *                       cykli stan i lek dotyczą bieżącego (ostatniego) cyklu.
 */
(function (w) {
  'use strict';

  var WERSJA = '3';

  var MS_TYDZIEN = 7 * 24 * 60 * 60 * 1000;
  var MIES_NA_TYDZ = 30.4375 / 7;   // średni miesiąc gregoriański w tygodniach

  /* Rozpiętość serii, powyżej której wykres przestaje cokolwiek pokazywać (audyt 2026-09-20, F9).
     Jedna literówka w roku — 2199 zamiast 2019 — dawała tydzień 9026 i spłaszczała wszystkie
     prawdziwe wizyty do jednego piksela, bez słowa ostrzeżenia. 2600 tygodni to pół wieku
     obserwacji: więcej znaczy błąd w danych, nie długowieczność. Ostrzegamy, ale NIE
     wyrzucamy pomiaru — który z nich jest zepsuty, wie lekarz, nie silnik. */
  var MAX_ROZPIETOSC_TYG = 2600;

  /* Drabinka klas dorosłego — WYŁĄCZNIE do orzekania, czy przejście jest poprawą, czy
     pogorszeniem. Progi liczbowe zostają w `vilda_bmi.js`; tu jest tylko kolejność kluczy. */
  var KOLEJNOSC_KLAS = ['niedowaga', 'prawidlowe', 'nadwaga', 'otylosc-1', 'otylosc-2', 'otylosc-3'];
  var KLASY_OTYLOSCI = { 'otylosc-1': 1, 'otylosc-2': 1, 'otylosc-3': 1 };

  function zaokraglTydzien(t) {
    return typeof t === 'number' && isFinite(t) ? Math.round(t) : null;
  }

  function liczba(x) {
    var v = typeof x === 'number' ? x : parseFloat(x);
    return typeof v === 'number' && isFinite(v) ? v : null;
  }

  function czasMs(dateISO) {
    var s = String(dateISO == null ? '' : dateISO).trim();
    if (!s) return null;
    var t = Date.parse(s.length === 10 ? s + 'T00:00:00Z' : s);
    return isFinite(t) ? t : null;
  }

  /** Data do zdań dla lekarza; zapis inny niż RRRR-MM-DD zostaje, jaki jest. */
  function dataPl(dateISO) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(dateISO == null ? '' : dateISO));
    return m ? m[3] + '.' + m[2] + '.' + m[1] : String(dateISO || '');
  }

  /** Czy ubytek (w %, przy odzysku: część utrzymana) sięga progu. Zapas na zaokrąglenie dzielenia: dokładne 5 % (112 → 106,4 kg)
      wychodzi w obliczeniu jako 4,999999999999995 (P-OTYLOSC-PROG-DOKLADNY). */
  function siegaProgu(ubytekPct, prog) { return ubytekPct >= prog - 1e-9; }

  function bmiZ(masa, wzrost) {
    var B = w && w.VildaBmi;
    if (B && typeof B.bmi === 'function') {
      var v = B.bmi({ masaKg: masa, wzrostCm: wzrost });
      return liczba(v);
    }
    return null;
  }

  function klasaZ(bmi) {
    var B = w && w.VildaBmi;
    if (bmi == null || !(B && typeof B.kategoriaDorosly === 'function')) return null;
    var k = B.kategoriaDorosly(bmi);
    if (!k || !k.klucz || k.klucz === 'brak') return null;
    return { klucz: k.klucz, etykieta: k.etykieta, kolor: k.kolor };
  }

  /* Dorosłość pyta silnik BMI (jeden próg w aplikacji: 216 mies.). Bez silnika — 18 lat. */
  function doroslyWiek(wiekMies) {
    var m = liczba(wiekMies);
    if (m == null) return false;
    var B = w && w.VildaBmi;
    if (B && typeof B.dorosly === 'function') return !!B.dorosly(m, 'OGOLNA');
    return m >= 216;
  }

  function daneModul() {
    return (w && w.VildaPostepyDoroslegoDane) || null;
  }

  /* ---------- normalizacja wejścia ---------- */

  /* DWIE KONWENCJE POD TYMI SAMYMI NAZWAMI PÓL — pułapka, która nie wywala się głośno.
   *
   *   punkt monitora otyłości (`obesity_therapy_monitor.js`, funkcja `Ed`):
   *       ageYears = pełne lata, ageMonths = RESZTA 0..11  (47 lat 2 mies. → 47 / 2)
   *   zdarzenie osi czasu pacjenta (`VildaVault.listPatientTimelineEvents`):
   *       ageMonths = CAŁOŚĆ, ageYears = ageMonths / 12    (566 mies. → 566 / 47,17)
   *
   * Dodanie `ageYears * 12 + ageMonths` jest poprawne dla pierwszej konwencji i zawyża wiek
   * dwukrotnie dla drugiej. Wykres narysowałby się mimo to — po prostu z pomiarami wiszącymi
   * przy ok. 94 latach. Rozstrzyga zgodność obu pól: gdy `ageYears * 12` równa się `ageMonths`
   * (z dokładnością do miesiąca), to `ageMonths` JEST już całością.
   */
  function wiekWMiesiacach(p) {
    var suma = liczba(p.ageMonthsTotal);
    if (suma != null) return suma;
    var lata = liczba(p.ageYears);
    var mies = liczba(p.ageMonths);
    if (lata == null && mies == null) return null;
    if (mies == null) return lata * 12;
    if (lata == null) return mies;
    if (Math.abs(lata * 12 - mies) < 1) return mies;
    return lata * 12 + mies;
  }

  /* Miejsce punktu na osi czasu: data i wiek, BEZ wymagania masy. Potrzebne tam, gdzie
     liczy się sam moment, a nie pomiar — Zakończenie leczenia bywa zapisane bez masy
     (np. z importu), a i tak wyznacza dzień odstawienia (P-OTYLOSC-CYKLE rata 4). */
  function osPunktu(p) {
    if (!p || typeof p !== 'object') return null;
    var dateISO = String(p.dateISO != null ? p.dateISO : (p.date != null ? p.date : '')).trim();
    return { dateISO: dateISO || null, wiekMies: wiekWMiesiacach(p), ms: czasMs(dateISO) };
  }

  /* Pomiar → { masa, wzrost, dateISO, wiekMies, ms, klucz } albo null. Masa jest wymagana:
     bez niej punkt nie mówi nic o postępie i tylko udawałby daną. */
  function normPomiar(p) {
    if (!p || typeof p !== 'object') return null;
    var masa = liczba(p.weight != null ? p.weight : p.masa);
    if (masa == null || !(masa > 0)) return null;
    var wzrost = liczba(p.height != null ? p.height : p.wzrost);
    if (wzrost != null && !(wzrost > 0)) wzrost = null;
    var miejsce = osPunktu(p);
    return {
      masa: masa,
      wzrost: wzrost,
      dateISO: miejsce.dateISO,
      wiekMies: miejsce.wiekMies,
      ms: miejsce.ms,
      typ: String(p.type == null ? '' : p.type) || null,
      lek: p.drug != null ? String(p.drug) : null,
      substancja: p.substance != null ? String(p.substance) : null,
      /* P-POSTEPY-DZIENNIK: punkt z projekcji dziennika leczenia, którego wpis ma dwie wersje
         (poprawiony równolegle na dwóch urządzeniach albo w dwóch kartach). */
      konflikt: !!(p.dziennik && p.dziennik.konflikt),
      /* P-OTYLOSC-PORZADEK (2026-12-22): zapis wizyty zna wersję tego wpisu, której nie ma na tym urządzeniu. */
      brakuje: !!(p.dziennik && p.dziennik.brakuje),
    };
  }

  function normSeria(lista) {
    var out = [];
    var arr = Array.isArray(lista) ? lista : [];
    for (var i = 0; i < arr.length; i++) {
      var n = normPomiar(arr[i]);
      if (n) out.push(n);
    }
    return out;
  }

  /* Oś czasu: daty, gdy KAŻDY punkt ma datę; inaczej wiek. Mieszanka spada na wiek, bo
     sortowanie po dwóch różnych skalach przestawia kolejność wizyt bez ostrzeżenia. */
  function osCzasu(punkty) {
    var wszystkieDaty = punkty.length > 0;
    var wszystkieWieki = punkty.length > 0;
    for (var i = 0; i < punkty.length; i++) {
      if (punkty[i].ms == null) wszystkieDaty = false;
      if (punkty[i].wiekMies == null) wszystkieWieki = false;
    }
    if (wszystkieDaty) return 'daty';
    if (wszystkieWieki) return 'wiek';
    return null;
  }

  function klucz(p, os) {
    return os === 'daty' ? p.ms : p.wiekMies;
  }

  function tygodnieMiedzy(a, b, os) {
    var ka = klucz(a, os);
    var kb = klucz(b, os);
    if (ka == null || kb == null) return null;
    if (os === 'daty') return (kb - ka) / MS_TYDZIEN;
    return (kb - ka) * MIES_NA_TYDZ;
  }

  /* ---------- strefy klas BMI (rata 3) ---------- */

  /* Strefy dla wykresu BMI powstają TU, a nie w widoku — widok nie zna i nie ma znać progów.
     Granice bierzemy z `VildaBmi.PROGI.DOROSLY`, a etykiety i kolor WYPYTUJEMY z
     `kategoriaDorosly()` w środku każdego przedziału. Dzięki temu żadna nazwa klasy ani żaden
     próg nie jest tu przepisany z drugiej ręki: zmiana w silniku BMI przechodzi na wykres sama,
     a rozjazd nazw między kartą a wykresem jest niemożliwy. */
  function strefyBmi() {
    var B = w && w.VildaBmi;
    if (!B || !B.PROGI || !B.PROGI.DOROSLY || typeof B.kategoriaDorosly !== 'function') return [];
    var P = B.PROGI.DOROSLY;
    var granice = [P.NIEDOWAGA, P.NADWAGA, P.OTYLOSC_1, P.OTYLOSC_2, P.OTYLOSC_3];
    for (var g = 0; g < granice.length; g++) if (liczba(granice[g]) == null) return [];

    var out = [];
    var poprz = null;
    for (var i = 0; i <= granice.length; i++) {
      var od = poprz;
      var doG = i < granice.length ? granice[i] : null;
      /* Środek przedziału; dla skrajnych bierzemy punkt o krok od granicy. */
      var srodek = od == null ? doG - 1 : (doG == null ? od + 5 : (od + doG) / 2);
      var kat = B.kategoriaDorosly(srodek);
      if (kat && kat.klucz && kat.klucz !== 'brak') {
        out.push({ klucz: kat.klucz, etykieta: kat.etykieta, kolor: kat.kolor, od: od, do: doG });
      }
      poprz = doG;
    }
    return out;
  }

  /* ---------- kamienie milowe (rata 3) ---------- */

  /* Jedna uporządkowana lista tego, co na osi czasu warto pokazać lekarzowi i pacjentowi.
     Nie liczy niczego nowego — składa to, co już policzyły wcześniejsze kroki, żeby widok
     nie musiał sam decydować, co jest wydarzeniem, a co szczegółem. */
  function kamienie(wynik) {
    var out = [];
    (wynik.przekroczenia || []).forEach(function (p) {
      if (!p.osiagniety) return;
      out.push({
        typ: 'pasmo-osiagniete', tydzien: p.tydzien, dateISO: p.dateISO, prog: p.prog,
        waga: 'dobrze',
        opis: 'Ubytek si\u0119gn\u0105\u0142 ' + p.prog + ' % masy z punktu odniesienia.',
      });
    });
    (wynik.klasy || []).forEach(function (k) {
      if (k.przedOdniesieniem) return;   /* zmiana sprzed leczenia to kontekst, nie kamień */
      out.push({
        typ: 'zmiana-klasy', tydzien: k.tydzien, dateISO: k.dateISO,
        waga: k.kierunek === 'poprawa' ? 'dobrze' : 'uwaga',
        opis: k.od.etykieta + ' \u2192 ' + k.do.etykieta + '.',
      });
    });
    if (wynik.nadir && !wynik.nadir.ostatni) {
      out.push({
        /* Liczba zostaje SUROWA: formatowanie po polsku (przecinek, U+2212) należy do widoku,
           inaczej silnik zacząłby decydować o wyglądzie i dwie warstwy formatowałyby inaczej. */
        typ: 'nadir', tydzien: wynik.nadir.tydzien, dateISO: wynik.nadir.dateISO,
        waga: 'neutralnie', masa: wynik.nadir.masa,
        opis: wynik.nadir.nizszyPominiety ? 'Najni\u017Cszy wynik dnia (na wykresie jest te\u017C ni\u017Cszy pomiar z jednego dnia).' : 'Najni\u017Csza masa w serii.',
      });
    }
    (wynik.zdarzenia || []).forEach(function (z) {
      if (z.typ === 'wyjscie-z-otylosci') return;   /* to samo mówi już „zmiana-klasy" */
      out.push({
        typ: z.typ, tydzien: z.tydzien, dateISO: z.dateISO, prog: z.prog,
        /* Waga przychodzi ZE ZDARZENIA (audyt F8). Wcześniej wyprowadzało się ją tutaj z typu,
           a widok — niezależnie — kolorował kropkę też po typie. Dwie kopie jednej decyzji. */
        waga: z.waga || 'uwaga',
        opis: z.opis,
      });
    });
    var pd = wynik.punktDecyzyjny;
    if (pd && pd.jest && typeof pd.tydzienOdOdniesienia === 'number') {
      out.push({
        typ: 'punkt-chpl', tydzien: pd.tydzienOdOdniesienia, dateISO: pd.dataISO || null,
        waga: 'neutralnie', nominalna: !!pd.nominalna,
        opis: 'Punkt oceny odpowiedzi wg ChPL'
          + (pd.nominalna ? ' (najwcześniej)' : '') + '.',
      });
    }
    out.sort(function (a, b) {
      var ta = typeof a.tydzien === 'number' ? a.tydzien : 1e9;
      var tb = typeof b.tydzien === 'number' ? b.tydzien : 1e9;
      return ta - tb;
    });
    return out;
  }

  /* ---------- scalanie serii z dwóch źródeł ---------- */

  /* SKĄD SIĘ BIERZE SERIA POMIAROWA DOROSŁEGO — i dlaczego z dwóch miejsc.
   *
   * 1. Oś czasu pacjenta (`VildaVault.listPatientTimelineEvents`) zna pomiary z karty
   *    zaawansowanej, podstawowej i punkty terapii GH. NIE zna punktów leczenia otyłości:
   *    `_extractSnapshotMeasurements` czyta `ghTherapyPoints`, a `obesityTherapyPoints` nie.
   * 2. Punkty leczenia otyłości (`payload.obesityTherapyPoints`) są dla pacjenta leczonego
   *    NAJLEPSZYM źródłem, jakie aplikacja ma: monitor zapisuje przy nich masę, wzrost ORAZ
   *    datę kliniczną, której pomiary z osi czasu często nie mają.
   *
   * Dlatego scalamy oba. Klucz deduplikacji jest DOKŁADNIE ten, którego używa sejf
   * (`wiekMies | wzrost | masa`, dwa miejsca po przecinku) — jedna wizyta zapisana obiema
   * drogami zlicza się raz, a nie dwa. Przy kolizji wygrywa wpis Z DATĄ: ta sama wizyta
   * opisana dokładniej jest lepsza od tej samej wizyty opisanej zgrubnie.
   *
   * Czego tu NIE MA i nie będzie: dorabiania brakujących dat z daty urodzenia i wieku
   * w miesiącach. Taka data wygląda precyzyjnie, a niesie rozdzielczość miesiąca — czyli
   * dokładnie tyle, co oś wieku, którą silnik umie narysować i OZNACZYĆ jako przybliżoną.
   *
   * Wzrost jest opcjonalny. Wizyta z samą masą trafia na wykres masy (nie policzy się dla
   * niej BMI) — zakładka „traj" odsiewa dziś takie wizyty i dla wykresu masy jest to błąd.
   */
  function kluczPomiaru(p) {
    var m = liczba(p.wiekMies);
    var h = p.wzrost;
    return (m == null ? '_' : Math.round(m)) + '|'
      + (h != null ? h.toFixed(2) : '_') + '|'
      + p.masa.toFixed(2);
  }

  /* Klucz z datą. Klucz bazowy wyżej celowo daty nie zna — rozstrzyga o tym, czy DWA WPISY
     opisują tę samą wizytę — ale sam w sobie nie wystarcza do scalania (audyt 2026-09-20, F3).
     Dwie RÓŻNE wizyty o tej samej masie i wzroście w tym samym miesiącu miały identyczny klucz
     bazowy i zlewały się w jedną, gubiąc drugą datę. Dla pacjenta na plateau to nie egzotyka,
     tylko definicja plateau. */
  function kluczZData(p) {
    return kluczPomiaru(p) + '|' + (p.dateISO || '');
  }

  function scalSerie(opts) {
    var o = opts || {};
    var zOsi = normSeria(o.pomiary);
    var zLeczenia = normSeria(o.punktyLeczenia).filter(function (p) {
      return p.typ === 'start' || p.typ === 'continue' || p.typ === 'end';
    });

    var mapa = {};
    var kolejnosc = [];
    var naLiscie = {}; // miejsce na liście leczenia (od 1); 0 — pomiar tylko z osi czasu
    var scalone = 0;

    /* Do którego wpisu dołączyć nowy pomiar — albo `null`, gdy to osobna wizyta.
     *
     * Scalanie istnieje po to, żeby JEDNA wizyta zapisana dwiema drogami (oś czasu + monitor
     * otyłości) liczyła się raz. Nie po to, żeby zlewać dwie różne wizyty. Stąd trzy reguły:
     *   1. ten sam klucz I ta sama data  → ta sama wizyta, scalamy;
     *   2. ten sam klucz, a jedna ze stron daty NIE MA → punkt monitora bez daty klinicznej
     *      dołącza do swojej datowanej bliźniaczki (i odwrotnie);
     *   3. ten sam klucz, obie strony mają daty, ale RÓŻNE → dwie osobne wizyty. */
    function dopasuj(p) {
      var kb = kluczPomiaru(p);
      for (var i = 0; i < kolejnosc.length; i++) {
        var e = mapa[kolejnosc[i]];
        if (kluczPomiaru(e) !== kb) continue;
        /* Porównujemy ŻYWE daty wpisu, nie jego klucz: wpis bez daty mógł już ją dostać
           od poprzedniego scalenia, a klucza wtedy nie przepisujemy. Bez tego trzeci zapis
           tej samej wizyty (oś czasu bez daty → monitor z datą → oś czasu z datą) zakładałby
           duplikat. */
        if (!e.dateISO || !p.dateISO || e.dateISO === p.dateISO) return kolejnosc[i];
      }
      return null;
    }

    function dodaj(p, zrodlo, miejsce) {
      var k = dopasuj(p);
      if (k === null) {
        k = kluczZData(p);
        var kopia = {};
        for (var pole in p) kopia[pole] = p[pole];
        kopia.zrodlo = zrodlo;
        mapa[k] = kopia;
        kolejnosc.push(k);
        naLiscie[k] = miejsce;
        return;
      }
      /* Ta sama wizyta z drugiego źródła — uzupełniamy, nie dublujemy. */
      var byl = mapa[k];
      scalone += 1;
      if (miejsce) naLiscie[k] = miejsce;
      if (!byl.dateISO && p.dateISO) { byl.dateISO = p.dateISO; byl.ms = p.ms; }
      if (byl.wzrost == null && p.wzrost != null) byl.wzrost = p.wzrost;
      if (byl.wiekMies == null && p.wiekMies != null) byl.wiekMies = p.wiekMies;
      if (!byl.lek && p.lek) { byl.lek = p.lek; byl.substancja = p.substancja; }
      if (byl.zrodlo !== zrodlo) byl.zrodlo = 'oba';
    }

    for (var i = 0; i < zOsi.length; i++) dodaj(zOsi[i], 'os-czasu', 0);
    for (var j = 0; j < zLeczenia.length; j++) dodaj(zLeczenia[j], 'punkt-leczenia', j + 1);

    /* Kilka pomiarów z jednego dnia stoi w kolejności listy leczenia, tak jak w Karcie (P-OTYLOSC-JEDEN-DZIEN): ostatni z nich
       jest wynikiem. Bez tego pomiar znany też z zapisu wizyty stawał przed pozostałymi z tego dnia, a „Postępy” pokazywały inny
       wynik i odzysk masy, którego nie było. Pomiar spoza listy leczenia stoi przed nimi. Kolejność innych dni bez zmian. */
    var dni = {};
    kolejnosc.forEach(function (k, n) { var d = mapa[k].dateISO; if (d) (dni[d] = dni[d] || []).push(n); });
    Object.keys(dni).forEach(function (d) {
      var klucze = dni[d].map(function (n) { return kolejnosc[n]; }).sort(function (a, b) { return naLiscie[a] - naLiscie[b]; });
      dni[d].forEach(function (n, x) { kolejnosc[n] = klucze[x]; });
    });

    var wynik = [];
    for (var k2 = 0; k2 < kolejnosc.length; k2++) wynik.push(mapa[kolejnosc[k2]]);
    return {
      pomiary: wynik,
      zrodla: {
        osCzasu: zOsi.length,
        punktyLeczenia: zLeczenia.length,
        scalone: scalone,
        zDatami: wynik.filter(function (p) { return !!p.dateISO; }).length,
      },
    };
  }

  /* ---------- reguła widoczności ---------- */

  /* Decyzja właściciela 2026-09-19: zakładka należy się KAŻDEMU dorosłemu z dwoma pomiarami,
     nie tylko leczonemu farmakologicznie. Reguła mieszka tu, żeby widok jej nie powtarzał. */
  function dostepne(opts) {
    var o = opts || {};
    var seria = normSeria(o.pomiary);
    var wiekMies = liczba(o.wiekMies);
    if (wiekMies == null && liczba(o.wiekLat) != null) wiekMies = liczba(o.wiekLat) * 12;
    if (!doroslyWiek(wiekMies)) {
      return { ok: false, powod: 'nie-dorosly', opis: 'Wizualizacja postępów dotyczy pacjentów dorosłych.' };
    }
    if (seria.length < 2) {
      return { ok: false, powod: 'za-malo-pomiarow', opis: 'Potrzebne są co najmniej dwa pomiary masy ciała.' };
    }
    if (!osCzasu(seria)) {
      return { ok: false, powod: 'brak-osi-czasu', opis: 'Pomiary nie mają wspólnej osi czasu — potrzebne są daty albo wiek przy każdym punkcie.' };
    }
    return { ok: true, powod: null, opis: '' };
  }

  /* ---------- punkt decyzyjny ChPL (przepuszczony, nie przeliczony) ---------- */

  /* Najwcześniejszy tydzień punktu decyzyjnego na osi liczonej od punktu odniesienia. Dla kotwicy w starcie to
     wprost okno ChPL; dla kotwicy w dawce podtrzymującej — okno powiększone o nominalny czas
     zwiększania dawki (liraglutyd 4 tyg. → 16.; semaglutyd 16 tyg. → 28.). */
  function osadzNaOsi(g) {
    if (!g) return null;
    if (g.windowAnchor === 'start') return liczba(g.windowWeeks);
    if (g.windowAnchor === 'dawka-podtrzymujaca') {
      var okno = liczba(g.windowWeeks);
      var tit = liczba(g.titrationWeeksNominal);
      if (okno != null && tit != null) return okno + tit;
    }
    return null;
  }

  /* Powody, przy których znacznika nie ma na wykresie: zostaje reguła z ChPL (zdanie, próg, okno), znika miejsce na osi
     i wszystko, co widok od niego uzależnia — pas „zwiększanie dawki”, kamień i zdanie o punkcie oceny. */
  function zdejmijZOsi(pd, powod) {
    pd.tydzienOdOdniesienia = null;
    pd.tydzienDokladny = null;
    pd.dataISO = null;
    pd.nominalna = false;
    pd.zwiekszanieTyg = null;
    pd.zdanieOceny = '';
    pd.bezOsi = powod;
  }

  /* PUNKT OCENY LICZONY OD DAWKI WE WPISACH (P-OCENA-OD-DAWKI, Z32, 2026-12-23). Do Z32 znacznik stał zawsze
     w 16. tygodniu, także u pacjenta, który nie doszedł jeszcze do 3,0 mg. Stan, powód i datę daje `oknoOceny` z modułu
     kryteriów — ta sama funkcja, z której korzysta Karta, więc znacznik stoi dokładnie w dniu, od którego Karta ocenia.
     Tutaj powstaje tylko miejsce na osi, koniec pasa „zwiększanie dawki” i jedno zdanie, wspólne dla panelu i kartki
     do dokumentacji. `nominalna` znaczy odtąd „najwcześniej”: pacjent jest w czasie na zwiększanie dawki, więc znany jest
     tylko najwcześniejszy termin wg schematu ChPL. Bez wpisów cyklu (`okno` = null) wiadomo tyle samo. */
  function osadzOdDawki(pd, okno, punkty, kryt, zakonczony) {
    var kiedy = function () {
      return (pd.dataISO ? dataPl(pd.dataISO) + ', ' : '') + pd.tydzienOdOdniesienia + '. tydzień leczenia';
    };
    /* 12 tygodni pełnej dawki minęło — także wtedy, gdy potem dawkę zmniejszono (`pelnyOkres`): znacznik zostaje w dniu,
       w którym minęło. */
    var minelo = !!okno && (okno.otwarte || !!okno.pelnyOkres);
    /* Termin jest znany: 12 tygodni minęło albo trwa. Po Zakończeniu przed tą datą znacznik wskazywałby przyszłą ocenę
       leczenia, którego już nie ma. */
    var znany = !!okno && okno.oknoOdDnia != null
      && (minelo || okno.powod === 'samo-wlaczenie' || (okno.powod === 'niepelne-tygodnie' && !zakonczony));
    pd.nominalna = !okno || (!znany && !zakonczony && okno.zwiekszanieWgSchematu
      && ['samo-wlaczenie', 'dawka-nieosiagnieta', 'dawka-zmniejszona'].indexOf(okno.powod) >= 0);

    if (znany) {
      pd.dataISO = okno.oknoOdISO;
      pd.tydzienDokladny = okno.oknoOdDnia / 7;
      pd.tydzienOdOdniesienia = zaokraglTydzien(pd.tydzienDokladny);
      var dawka = okno.dawka || (okno.pelnyOkres && okno.pelnyOkres.dawka); /* null: samo „Włączenie” */
      pd.zwiekszanieTyg = tygodnieZwiekszania(dawka, punkty, kryt);
      pd.zdanieOceny = 'Punkt oceny wg ChPL: ' + kiedy() + (okno.czekaNaSchemat
        ? ' (' + pd.titracjaNominalnaTyg + ' tyg. zwiększania dawki wg ChPL + ' + pd.tygodnie + ' tyg.).'
        : ' — ' + pd.tygodnie + ' tyg. od wpisu z dawką ' + dawka.mgTekst + ' (' + dataPl(dawka.dateISO) + ').');
      return;
    }
    if (pd.nominalna) {
      pd.dataISO = okno ? okno.schematOdISO : null; /* tydzień wg schematu wpisał już `punktDecyzyjny` */
      pd.zwiekszanieTyg = pd.titracjaNominalnaTyg;
      pd.zdanieOceny = 'Punkt oceny wg ChPL: najwcześniej ' + kiedy() + ' — po ' + pd.tygodnie + ' tyg. stosowania dawki '
        + (okno ? okno.wymaganaDawka.mgTekst : 'podtrzymującej') + '.';
      return;
    }
    /* 12 tygodni minęło, ale bez dnia: wpisy nie mają dat, a tygodnie policzono z wieku. */
    zdejmijZOsi(pd, minelo ? 'bez-daty' : (okno.powod === 'niepelne-tygodnie' ? 'zakonczony-przed-oknem' : okno.powod));
    pd.zdanieOceny = 'Punktu oceny wg ChPL nie postawiono: ' + powodBezPunktu(pd, okno, punkty, zakonczony, kryt.group) + '.';
  }

  /* Koniec pasa „zwiększanie dawki” w tygodniach od Włączenia — dzień pierwszego wpisu z dawką podtrzymującą. `null` (bez
     pasa), gdy lek od Włączenia wpisano w pełnej dawce albo gdy pacjent do niej wrócił: okres przed powrotem nie był
     zwiększaniem dawki. */
  function tygodnieZwiekszania(dawka, punkty, kryt) {
    var K = w.ObesityResponseCriteria;
    var i = dawka ? punkty.indexOf(dawka.punkt) : -1;
    if (i < 1) return null;
    for (var j = 0; j < i; j++) if (K.czytajDawke(kryt.group, punkty[j].dose).rodzaj === 'podtrzymujaca') return null;
    var a = czasMs(punkty[0].dateISO), b = czasMs(dawka.dateISO);
    return a != null && b != null && b > a ? (b - a) / MS_TYDZIEN : null;
  }

  /* Dlaczego punktu oceny nie ma — jedno zdanie na każdy powód z `oknoOceny`. Po Zakończeniu bez próśb i rad na przyszłość. */
  function powodBezPunktu(pd, okno, punkty, zakonczony, grupa) {
    var mg = okno.wymaganaDawka.mgTekst, ost = okno.ostatniaDawka, wpis = okno.wpisDoPoprawy;
    /* Z datą, gdy późniejsze wizyty nie mają dawki, czyli nic jej nie potwierdza — jak w Karcie. */
    var zDnia = ost && ost.mgTekst ? ost.mgTekst + (ost.dateISO && ost.dateISO !== punkty[punkty.length - 1].dateISO ? ' z ' + dataPl(ost.dateISO) : '') : '';
    var ostatnia = zDnia ? ' (ostatnia: ' + zDnia + ')' : '';
    var dalej = function (rada) { return zakonczony ? '' : '. ' + rada; };
    /* Z42: niższa dawka u leczonego od dzieciństwa — zdanie z danych Karty (ChPL dopuszcza ocenę na maksymalnej dawce
       tolerowanej). Kryteria dorosłych tego nie dopuszczają. Kropkę dostawia osadzOdDawki. */
    var nizsza = grupa.maksDawkaTolerowana && ost && ost.mg > 0 ? String(grupa.zdanieBezDawki || '').replace(/\.$/, '') : '';
    /* Liczba większa niż w ChPL („30 mg”) to pomyłka w liczbie, a nie dopisek — jak w Karcie. */
    var K = w.ObesityResponseCriteria, spoza = function (p) { return !!K.czytajDawke(grupa, p.dose).spozaChpl; };
    var nieOdczytano = function (p) {
      var zapis = 'dawki „' + String(p.dose).trim() + '” z wpisu ' + (p.dateISO ? dataPl(p.dateISO) : 'bez daty');
      return spoza(p) ? zapis + ' nie ma w ChPL' : 'nie odczytano ' + zapis;
    };
    switch (pd.bezOsi) {
      case 'zakonczony-przed-oknem':
        return 'leczenie zakończono przed terminem oceny (' + dataPl(okno.oknoOdISO) + ')';
      case 'dawka-nieosiagnieta':
        return (okno.nieodczytana ? nieOdczytano(okno.nieodczytana) + '. Ostatnia dawka: ' + zDnia : 'we wpisach nie ma dawki ' + mg + ostatnia) + dalej(nizsza || 'Ocena po ' + pd.tygodnie + ' tyg. stosowania dawki ' + mg);
      case 'dawka-zmniejszona':
        /* „0 mg” to przerwa, a nie zmniejszenie dawki — jak w Karcie. */
        return (ost.mg === 0 ? 'leczenie przerwano (ostatnia dawka: ' + zDnia + ')'
          : 'dawkę ' + mg + ' zmniejszono' + (zakonczony ? ' przed zakończeniem leczenia' : '') + ostatnia)
          + dalej((okno.nizszaDawka && nizsza) || pd.tygodnie + ' tyg. liczy się od powrotu do dawki ' + mg);
      case 'bez-dawek':
        return 'we wpisach' + (ost ? ' po „Włączeniu”' : '') + ' nie ma dawki' + dalej('Uzupełnij dawkę we wpisach leczenia');
      case 'dawka-nieaktualna':
        return 'ostatnia dawka we wpisach to ' + zDnia + dalej('Uzupełnij dawkę w późniejszych wpisach');
      case 'dawka-nieczytelna':
        return nieOdczytano(wpis) + dalej(spoza(wpis) ? 'Sprawdź liczbę' : K.jakWpisacDawke.slice(0, -1)); /* kropkę dostawia osadzOdDawki */
      default: /* bez-daty */
        return 'nie każdy wpis leczenia ma datę, więc nie ' + (okno.otwarte || okno.pelnyOkres
          ? 'da się wskazać dnia na wykresie. Z wieku pacjenta wynika, że ' + pd.tygodnie + ' tyg. dawki '
            + (okno.dawka || okno.pelnyOkres.dawka).okresTekst + ' już minęło'
          : 'wiadomo, od kiedy liczyć ' + pd.tygodnie + ' tyg. dawki ' + mg) + dalej('Uzupełnij datę wpisu');
    }
  }

  /* Z42: skąd wzięto kryterium u dorosłego, którego leczenie włączono przed 18. urodzinami, albo dlaczego go nie ma. Lek
     nierozpoznany — bez zdania. */
  function uwagaKryterium(lek, substancja, mies, zWlaczenia) {
    var K = w && w.ObesityResponseCriteria;
    if (!K || typeof K.resolveDrug !== 'function' || !K.resolveDrug(lek || '', substancja || '')) return '';
    var lat = Math.floor(mies / 12);
    if (K.getCriterion(lek || '', substancja || '', mies / 12)) {
      return 'Kryterium według wieku ' + (zWlaczenia ? 'przy Włączeniu' : 'w pierwszym wpisie cyklu') + ' (' + lat + ' l.).';
    }
    return (zWlaczenia ? 'Przy Włączeniu' : 'W pierwszym wpisie cyklu') + ' pacjent miał ' + lat + ' l., poza wskazaniem ChPL w otyłości — kryterium nie podano.';
  }

  /* `punktyCyklu` — surowe wpisy bieżącego cyklu od Włączenia (te same, które ocenia Karta); `zakonczony` — cykl ma
     Zakończenie. Bez nich punkt stoi w najwcześniejszym terminie wg schematu ChPL (`nominalna`). */
  function punktDecyzyjny(lek, substancja, wiekLat, punktyCyklu, zakonczony) {
    var K = w && w.ObesityResponseCriteria;
    if (!K || typeof K.getCriterion !== 'function') return null;
    var kryt;
    try { kryt = K.getCriterion(lek || '', substancja || '', wiekLat); } catch (e) { kryt = null; }
    if (!kryt || !kryt.group) return null;
    var g = kryt.group;
    if (g.metric === 'clinical' || g.windowWeeks == null || g.thresholdPct == null) {
      /* ChPL nie podaje progu ani terminu — brak punktu jest WYNIKIEM, nie brakiem danych. */
      return { jest: false, lek: kryt.drugKey, metryka: g.metric, zdanie: g.zdanie || '', kotwica: null, tygodnie: null, progPct: null, tydzienOdOdniesienia: null };
    }
    var tydzien = osadzNaOsi(g);
    var pd = {
      jest: true,
      lek: kryt.drugKey,
      metryka: g.metric,
      zdanie: g.zdanie || '',
      kotwica: g.windowAnchor || null,
      tygodnie: g.windowWeeks,
      progPct: g.thresholdPct,
      /* Pełny tydzień do podpisów i — jak w `seria` — dokładne miejsce na osi. */
      tydzienOdOdniesienia: tydzien,
      tydzienDokladny: tydzien,
      dataISO: null,
      nominalna: false,
      titracjaNominalnaTyg: liczba(g.titrationWeeksNominal),
      zwiekszanieTyg: null,
      zdanieOceny: '',
    };
    /* Bez nominalnego czasu zwiększania dawki punktu nie stawiamy wcale: zgadywanie dałoby datę z powietrza. */
    if (g.windowAnchor === 'dawka-podtrzymujaca' && tydzien != null) {
      var punkty = Array.isArray(punktyCyklu) ? punktyCyklu : [];
      osadzOdDawki(pd, typeof K.oknoOceny === 'function' ? K.oknoOceny(kryt, punkty) : null, punkty, kryt, !!zakonczony);
    }
    return pd;
  }

  /* ---------- cykle leczenia (P-OTYLOSC-CYKLE rata 4) ---------- */

  /* BIEŻĄCY CYKL LECZENIA — z jednego źródła, `VildaCykleLeczenia.podziel`.
   *
   * Decyzja właściciela 2026-09-30 (D1): cykle są WYLICZANE z punktów monitora, a granicę
   * cyklu wyznacza wyłącznie Zakończenie. Do raty 4 ta zakładka nie znała pojęcia cyklu:
   * brała PIERWSZE Włączenie w kolejności wpisywania i ogłaszała „odstawione” przy
   * JAKIMKOLWIEK Zakończeniu. Pacjent, który zakończył Saxendę i od miesięcy jest na Wegovy,
   * dostawał procenty od masy sprzed Saxendy, drabinkę i punkt ChPL liraglutydu oraz zdanie
   * „Leczenie odstawione” — a przy innej kolejności wpisu „odstawione w −4. tygodniu”.
   *
   * DZIELIMY SUROWE PUNKTY, nie znormalizowane: `normPomiar` gubi `type` i `id`, a punkt bez
   * masy (Zakończenie z importu) wyrzuca w całości — `podziel` dostałby wtedy pustą listę albo
   * inne granice niż Karta pacjenta i monitor. O przynależności punktu do cyklu decyduje
   * WYŁĄCZNIE moduł cykli (własne reguły dat i wieku), ta zakładka jej nie odtwarza.
   *
   * Moduł czytamy LENIWIE, w chwili wywołania: na wszystkich stronach ładuje się po tym pliku.
   * Bez modułu (albo gdy `podziel` rzuci) zwracamy `null` i silnik liczy dawną regułą —
   * tak samo jak Karta pacjenta (`Ob_cy` → `Ob_ks`).
   *
   * `wczesniejsze` — surowe punkty WSZYSTKICH cykli przed bieżącym. Silnik rozpoznaje po nich
   * pomiary poprzednich cykli w serii (`pomiarZCykli`), które nie mogą liczyć się jako postęp
   * bieżącego cyklu nawet wtedy, gdy wypadają tego samego dnia co jego punkt odniesienia. */
  function cyklBiezacy(punktyLeczenia) {
    var M = w && w.VildaCykleLeczenia;
    if (!M || typeof M.podziel !== 'function') return null;
    try {
      var podzial = M.podziel(Array.isArray(punktyLeczenia) ? punktyLeczenia : []);
      var cykle = podzial && Array.isArray(podzial.cykle) ? podzial.cykle : null;
      if (!cykle) return null;
      var c = cykle.length ? cykle[cykle.length - 1] : null;
      if (c && !Array.isArray(c.punkty)) return null;
      var wczesniejsze = [];
      for (var i = 0; i < cykle.length - 1; i++) {
        if (cykle[i] && Array.isArray(cykle[i].punkty)) wczesniejsze = wczesniejsze.concat(cykle[i].punkty);
      }
      return { cykl: c, liczba: cykle.length, wczesniejsze: wczesniejsze };
    } catch (e) {
      return null;
    }
  }

  /* Czy pomiar serii JEST którymś z podanych (znormalizowanych) punktów leczenia — ta sama
     reguła, którą `scalSerie` uznaje dwa wpisy za jedną wizytę: ten sam klucz sejfu
     (`kluczPomiaru`) i zgodna data (równa albo brak jej po którejś stronie). Data w porównaniu
     chroni przed pomyleniem wizyty z innym pomiarem o tej samej masie w tym samym miesiącu. */
  function pomiarZCykli(s, punktyCykli) {
    var ks = kluczPomiaru(s);
    for (var i = 0; i < punktyCykli.length; i++) {
      var p = punktyCykli[i];
      if (kluczPomiaru(p) !== ks) continue;
      if (!s.dateISO || !p.dateISO || s.dateISO === p.dateISO) return true;
    }
    return false;
  }

  /* Punkt odniesienia cyklu nr ≥ 2 BEZ Włączenia (stara Kontynuacja po Zakończeniu).
   *
   * Pierwszy pomiar serii z kluczem osi nie wcześniejszym niż PIERWSZY punkt tego cyklu —
   * nie pierwszy pomiar całej serii, bo ten pochodzi z poprzedniego cyklu (np. masa sprzed
   * Saxendy u pacjenta na Wegovy). Pomiar, który JEST punktem wcześniejszego cyklu
   * (`zPoprzednich`), nie wchodzi w grę nigdy — także przy remisie dat (Zakończenie
   * poprzedniego cyklu i wizyta tego cyklu tego samego dnia, o różnej masie). Przy remisie
   * z pomiarem spoza punktów leczenia wygrywa pomiar, który JEST punktem tego cyklu. Gdy seria
   * takiego pomiaru nie ma (wołający podał same pomiary z osi czasu) — pierwszy punkt cyklu
   * z masą. Gdy i tego nie ma — `null`: bieżący cykl nie ma jeszcze pomiaru masy. */
  function pierwszyPomiarCyklu(cykl, uporzadkowane, punktyCyklu, os, zPoprzednich) {
    var granica = null;
    for (var i = 0; i < cykl.punkty.length; i++) {
      var m = osPunktu(cykl.punkty[i]);
      var k = m ? klucz(m, os) : null;
      if (k != null && (granica == null || k < granica)) granica = k;
    }
    if (granica == null) return null;
    var pierwszy = null;
    for (var s = 0; s < uporzadkowane.length; s++) {
      var ks = klucz(uporzadkowane[s], os);
      if (ks == null || ks < granica) continue;
      if (zPoprzednich(uporzadkowane[s])) continue;
      if (pierwszy && ks !== klucz(pierwszy, os)) break;
      if (!pierwszy) pierwszy = uporzadkowane[s];
      if (pomiarZCykli(uporzadkowane[s], punktyCyklu)) return uporzadkowane[s];
    }
    if (pierwszy) return pierwszy;
    for (var q = 0; q < punktyCyklu.length; q++) {
      if (klucz(punktyCyklu[q], os) != null) return punktyCyklu[q];
    }
    return null;
  }

  /* ---------- silnik ---------- */

  function analizuj(opts) {
    var o = opts || {};
    var D = daneModul();
    var brama = dostepne(o);

    var seria = normSeria(o.pomiary);
    /* Punkty leczenia do odniesienia, leku i stanu = punkty BIEŻĄCEGO cyklu (rata 4).
       Seria pomiarów zostaje cała: pomiary poprzednich cykli stoją na wykresie z ujemnymi
       tygodniami i bez kamieni — tak jak dotąd pomiary sprzed Włączenia. */
    var podzial = cyklBiezacy(o.punktyLeczenia);
    var cyklB = podzial ? podzial.cykl : null;
    var punkty = normSeria(cyklB ? cyklB.punkty : o.punktyLeczenia).filter(function (p) {
      return p.typ === 'start' || p.typ === 'continue' || p.typ === 'end';
    });
    /* Ocena wg ChPL liczy się z tych samych wpisów co w Karcie: surowych (z dawką), od Włączenia. Bez modułu cykli nie wiadomo,
       które wpisy należą do bieżącego leczenia, więc zostaje termin wg schematu. */
    var odWlaczenia = cyklB && cyklB.wlaczenie ? cyklB.punkty.slice(Math.max(0, cyklB.punkty.indexOf(cyklB.wlaczenie))) : [];
    var niezgodnyZapis = !!(cyklB && Array.isArray(cyklB.niezgodnosci) && cyklB.niezgodnosci.length);
    /* P-POSTEPY-DZIENNIK: wpis bieżącego cyklu z dwiema wersjami w dzienniku leczenia; P-OTYLOSC-PORZADEK: wpis, którego
       jednej wersji nie ma na tym urządzeniu (zna ją tylko zapis wizyty). Przy obu nie stawiamy punktu oceny wg ChPL.
       Zdanie nie mówi „jak w Karcie pacjenta”: przy kryterium z BMI (leczenie włączone przed 18. urodzinami) wpis sprzed
       okna wstrzymuje tam ocenę tylko wtedy, gdy ją zmienia (Ob_dzCzeka). Cykl bez Włączenia mógł powstać właśnie z takiego wpisu (nowsza wersja jest Zakończeniem), więc wtedy
       liczy się też ostatni wpis poprzedniego cyklu. Wcześniejsze wpisy nie mają z tym nic wspólnego. */
    var niepewne = cyklB && !cyklB.wlaczenie ? normSeria(podzial.wczesniejsze.slice(-1)).concat(punkty) : punkty;
    var konfliktCyklu = niepewne.filter(function (p) { return p.konflikt; });
    var brakujeCyklu = niepewne.filter(function (p) { return p.brakuje && !p.konflikt; });
    /* POMIAR WCZEŚNIEJSZEGO CYKLU NIGDY NIE JEST POSTĘPEM BIEŻĄCEGO (rata 4, poprawka po recenzji).
       Zwykle wystarcza ujemny tydzień, ale nie przy remisie: Zakończenie poprzedniego cyklu i
       Włączenie bieżącego bywają zapisane tego samego dnia (CY-8, poprawka dwukrokowa starego
       zapisu) — z RÓŻNĄ masą. Pomiar Zakończenia dostawał wtedy tydzień 0, był liczony „po
       odniesieniu” i przy niższej masie zostawał nadirem, z którego silnik ogłaszał „istotny
       odzysk” o wadze „alarm” — z danych poprzedniego leczenia. Rozpoznajemy go po punktach
       wcześniejszych cykli (ta sama reguła wizyty co w `scalSerie`); pomiar, który jest też
       punktem bieżącego cyklu (ta sama wizyta zapisana raz), zostaje w bieżącym. */
    var punktyWczesniejsze = podzial && cyklB && cyklB.numer > 1 ? normSeria(podzial.wczesniejsze) : [];
    var zPoprzednich = function (s) {
      return punktyWczesniejsze.length > 0 && pomiarZCykli(s, punktyWczesniejsze) && !pomiarZCykli(s, punkty);
    };

    /* KRYTERIUM ChPL WEDŁUG WIEKU PRZY WŁĄCZENIU (P-OTYLOSC-WIEK-WLACZENIA, decyzja właściciela 2026-12-24): od Włączenia
       liczy się zmiana. Tak samo dobiera je Karta (Ob_dzKryterium). Cykl bez Włączenia: wiek z pierwszego wpisu cyklu (Z43).
       Bez wieku w tym wpisie (brak, zero) zostaje obecny wiek pacjenta. Dostępność ekranu zależy tylko od obecnego wieku (`dostepne`). */
    var wlaczenie = cyklB ? cyklB.wlaczenie
      : (Array.isArray(o.punktyLeczenia) ? o.punktyLeczenia : []).filter(function (p) { return p && p.type === 'start'; })[0];
    var wpisWieku = wlaczenie || (cyklB && cyklB.punkty[0]), wiekWpisu = (wpisWieku && wiekWMiesiacach(wpisWieku)) || null;
    var wiekMies = wiekWpisu || liczba(o.wiekMies);
    if (wiekMies == null && liczba(o.wiekLat) != null) wiekMies = liczba(o.wiekLat) * 12;
    var wiekLat = wiekMies != null ? wiekMies / 12 : null;
    /* Leczenie włączone przed 18. urodzinami (Z42): kryterium nie jest „dorosłe”, więc zakładka mówi, z jakiego wieku wynika. */
    var wlaczonyMlodo = wiekWpisu != null && wiekWpisu < 216;

    /* LEK SAM SIĘ ZNAJDUJE. Zestaw pasm i punkt decyzyjny ChPL zależą od leku, a lek jest
       zapisany w punktach leczenia — wołający nie powinien musieć go stamtąd wyłuskiwać
       i podawać osobno. Do rata 2 Karta Pacjenta wołała z `lek: null` i pacjent na
       liraglutydzie dostawał drabinkę ogólną zamiast swojej oraz żadnego punktu oceny.
       Jawny argument nadal wygrywa — wołający może chcieć porównania „co gdyby”.
       Od raty 4 cykli lek szukamy wyłącznie w BIEŻĄCYM cyklu (`punkty` wyżej): pacjent po
       Zakończeniu Saxendy i Włączeniu Wegovy ma drabinkę i ChPL Wegovy, nie Saxendy. */
    var lek = o.lek != null && String(o.lek).trim() ? o.lek : null;
    var substancja = o.substancja != null && String(o.substancja).trim() ? o.substancja : null;
    if (lek == null && substancja == null) {
      var zPunktu = null;
      for (var d0 = 0; d0 < punkty.length; d0++) {
        if (punkty[d0].typ === 'start' && (punkty[d0].lek || punkty[d0].substancja)) { zPunktu = punkty[d0]; break; }
      }
      if (!zPunktu) {
        for (var d1 = 0; d1 < punkty.length; d1++) {
          if (punkty[d1].lek || punkty[d1].substancja) { zPunktu = punkty[d1]; break; }
        }
      }
      if (zPunktu) { lek = zPunktu.lek; substancja = zPunktu.substancja; }
    }

    /* Zestaw pasm: jawny argument wygrywa; inaczej dobór wg leku; inaczej zestaw ogólny. */
    var zestaw = null;
    var nieznanyZestaw = null;
    if (o.zestaw && typeof o.zestaw === 'object' && Array.isArray(o.zestaw.progi)) {
      zestaw = o.zestaw;
    } else if (D) {
      var nazwany = typeof o.zestaw === 'string' && o.zestaw ? D.zestaw(o.zestaw) : null;
      if (typeof o.zestaw === 'string' && o.zestaw && !nazwany) nieznanyZestaw = String(o.zestaw);
      zestaw = nazwany || D.zestawDlaLeku(lek, substancja);
    }

    var wynik = {
      wersja: WERSJA,
      dostepne: brama,
      zestaw: zestaw ? { id: zestaw.id, nazwa: zestaw.nazwa, progi: zestaw.progi.slice(),
        zrodlo: zestaw.zrodlo, uwaga: zestaw.uwaga || '',
        /* Opis szczebli jedzie razem z drabinką — widok nie ma go skąd wziąć inaczej,
           a doklejanie mu dostępu do modułu danych rozmyłoby granicę warstw. */
        opisSzczebli: Array.isArray(zestaw.opisSzczebli) ? zestaw.opisSzczebli.slice() : [] } : null,
      osCzasu: null,
      czasZWieku: false,
      punktOdniesienia: null,
      seria: [],
      przekroczenia: [],
      nadir: null,
      odzysk: null,
      /* Kształt wyniku jest STAŁY także wtedy, gdy brama odetnie liczenie — wołający nie
         ma sprawdzać, czy pole w ogóle istnieje, tylko czy jest `null`. */
      doNastepnegoPasma: null,
      wskazniki: null,
      leczenie: null,
      klasy: [],
      strefyBmi: [],
      kamienie: [],
      zdarzenia: [],
      punktDecyzyjny: punktDecyzyjny(lek, substancja, wiekLat, odWlaczenia, !!cyklB && cyklB.stan === 'zakonczony'),
      uwagaKryterium: wlaczonyMlodo ? uwagaKryterium(lek, substancja, wiekWpisu, !!wlaczenie) : '',
      /* Bieżący cykl leczenia (rata 4) — `null`, gdy modułu cykli nie ma albo nie ma punktów
         leczenia. Widok mówi o cyklach dopiero wtedy, gdy jest ich więcej niż jeden. */
      cykl: cyklB ? {
        numer: cyklB.numer,
        liczba: podzial.liczba,
        stan: cyklB.stan,
        bezWlaczenia: !cyklB.wlaczenie,
        niezgodnosci: Array.isArray(cyklB.niezgodnosci)
          ? cyklB.niezgodnosci.map(function (n) { return n && n.kod; }) : [],
      } : null,
      ostrzezenia: [],
    };

    if (!brama.ok) return wynik;
    if (!zestaw) {
      wynik.ostrzezenia.push('Brak modułu danych pasm — wykres pasm nie powstanie.');
    }
    if (nieznanyZestaw) {
      /* Cicha podmiana drabinki zmieniłaby wykres bez śladu — wołający ma się o tym dowiedzieć. */
      wynik.ostrzezenia.push('Nieznany zestaw pasm „' + nieznanyZestaw + '” — użyto zestawu dobranego wg leku.');
    }

    var os = osCzasu(seria);
    wynik.osCzasu = os;
    wynik.czasZWieku = os === 'wiek';
    if (os === 'wiek') {
      wynik.ostrzezenia.push('Tygodnie policzone z wieku pacjenta — pomiary nie mają kompletu dat, więc oś czasu jest przybliżona.');
    }

    /* Oś z wieku: w tym samym miesiącu życia pomiary z datami stoją według dat, a pomiar bez daty zostaje na swoim miejscu
       (P-OTYLOSC-JEDEN-DZIEN). Bez tego jeden dawny pomiar bez daty odwracał dwie wizyty z jednego miesiąca. Wyjątek to miesiąc
       z wpisem leczenia, który i po scaleniu nie ma daty: lista leczenia traktuje go w całości jak jeden dzień, więc pomiary
       z listy stoją w jej kolejności, a pomiar spoza listy zostaje na swoim miejscu. */
    var uporzadkowane = seria.slice().sort(function (a, b) {
      return klucz(a, os) - klucz(b, os);
    });
    var bezDaty = {}, miesiace = {}, lista = normSeria(o.punktyLeczenia);
    var miejsceNaLiscie = function (p) {
      var j = 0;
      for (var m = 0; m < lista.length; m++) if (pomiarZCykli(p, [lista[m]]) && (!j || (p.dateISO && lista[m].dateISO === p.dateISO))) j = m + 1;
      return j;
    };
    uporzadkowane.forEach(function (p) { if (p.ms == null && miejsceNaLiscie(p)) bezDaty[klucz(p, os)] = true; });
    uporzadkowane.forEach(function (p, n) { var k = klucz(p, os); if (bezDaty[k] ? miejsceNaLiscie(p) : p.ms != null) (miesiace[k] = miesiace[k] || []).push(n); });
    Object.keys(miesiace).forEach(function (k) {
      var te = miesiace[k].map(function (n) { return uporzadkowane[n]; })
        .sort(function (a, b) { return bezDaty[k] ? miejsceNaLiscie(a) - miejsceNaLiscie(b) : a.ms - b.ms; });
      miesiace[k].forEach(function (n, x) { uporzadkowane[n] = te[x]; });
    });

    /* Punkt odniesienia: masa w punkcie „Włączenie”, a gdy go nie ma — pierwszy pomiar.
     *
     * ODZYSK PUNKTU „WŁĄCZENIE” BEZ WŁASNEJ DATY (audyt 2026-09-20). Monitor otyłości wymusza
     * masę, wzrost i wiek, ale daty klinicznej NIE — `Ed()` przyjmuje pusty `dateISO`. Na osi
     * datowej taki punkt nie ma klucza i do tej poprawki po prostu wypadał z wyboru, choć ta
     * sama wizyta siedziała już w serii (scalona po kluczu sejfu) i datę miała. Silnik
     * wyrzucał dane, które trzymał w ręku. Szukamy więc bliźniaczki po DOKŁADNIE tym kluczu,
     * którego używa scalanie, i pożyczamy od niej oś czasu. Gdy bliźniaczki nie ma —
     * zostaje pierwszy pomiar, a punkt oceny wg ChPL traci pozycję na wykresie (niżej). */
    var start = null;
    var dataOdzyskana = false;
    for (var i = 0; i < punkty.length; i++) {
      if (punkty[i].typ !== 'start') continue;
      if (klucz(punkty[i], os) != null) { start = punkty[i]; break; }
      var kw = kluczPomiaru(punkty[i]);
      for (var i2 = 0; i2 < uporzadkowane.length; i2++) {
        if (kluczPomiaru(uporzadkowane[i2]) !== kw) continue;
        if (klucz(uporzadkowane[i2], os) == null) continue;
        start = {};
        for (var pole in punkty[i]) start[pole] = punkty[i][pole];
        start.dateISO = uporzadkowane[i2].dateISO;
        start.ms = uporzadkowane[i2].ms;
        start.wiekMies = uporzadkowane[i2].wiekMies;
        dataOdzyskana = true;
        break;
      }
      break;
    }
    /* Bez Włączenia (rata 4): w cyklu nr 1 — jak dotąd pierwszy pomiar serii (F1); w cyklu
       nr ≥ 2 — pierwszy pomiar TEGO cyklu, bo pierwszy pomiar serii należy do poprzedniego
       leczenia i procenty liczyłyby się od masy sprzed innego leku.

       CYKL NR ≥ 2 BEZ ŻADNEGO POMIARU MASY (np. jedyna Kontynuacja z importu bez masy) — stan
       `brak-pomiaru-cyklu`. Do poprawki po recenzji silnik cofał się tu po cichu do pierwszego
       pomiaru serii, z tekstem „w rekordzie nie ma punktu „Włączenie”” (choć cykl 1 je ma) i
       z kamieniami poprzedniego leczenia. Arytmetyka zostaje ta sama (pierwszy pomiar serii —
       innej masy po prostu nie ma), ale WSZYSTKIE pomiary idą do części sprzed odniesienia:
       żaden nie jest postępem bieżącego cyklu, więc nie ma kamieni, nadiru, odzysku ani pasm,
       a widok i ostrzeżenie mówią wprost, że bieżący cykl nie ma jeszcze pomiaru. */
    var zrodloOdn = start ? 'start-leczenia' : 'pierwszy-pomiar';
    var odniesienie = start;
    var brakPomiaruCyklu = false;
    if (!odniesienie && cyklB && cyklB.numer > 1) {
      odniesienie = pierwszyPomiarCyklu(cyklB, uporzadkowane, punkty, os, zPoprzednich);
      if (odniesienie) zrodloOdn = 'pierwszy-pomiar-cyklu';
      else { zrodloOdn = 'brak-pomiaru-cyklu'; brakPomiaruCyklu = true; }
    }
    if (!odniesienie) odniesienie = uporzadkowane[0];
    /* WŁĄCZENIE BIEŻĄCEGO CYKLU NR ≥ 2 BEZ MASY (rata 4, poprawka po recenzji całości raty).
       Monitor wymusza masę tylko dla nowych punktów; import albo stary zapis bywa bez niej.
       `normSeria` odrzuca wtedy Włączenie, więc `start` zostaje pusty i odniesieniem jest
       pierwszy pomiar tego cyklu — arytmetyka bez zmian. Zmienia się tylko to, co mówią
       teksty: cykl MA Włączenie (`cykl.bezWlaczenia` = false, monitor i Karta je widzą), więc
       „ten cykl nie ma punktu „Włączenie”” byłoby nieprawdą. W cyklu nr 1 (jedyny cykl)
       flagi nie stawiamy — brzmienia jednego cyklu zostają co do litery jak przed ratą 4. */
    var wlaczenieBezMasy = !start && !!(cyklB && cyklB.numer > 1 && cyklB.wlaczenie)
      && !normPomiar(cyklB.wlaczenie);
    wynik.punktOdniesienia = {
      zrodlo: zrodloOdn,
      masa: odniesienie.masa,
      wzrost: odniesienie.wzrost,
      dateISO: odniesienie.dateISO,
      wiekMies: odniesienie.wiekMies,
      dataOdzyskana: dataOdzyskana,
      wlaczenieBezMasy: wlaczenieBezMasy,
      lek: start ? start.lek : null,
      substancja: start ? start.substancja : null,
      opis: start
        ? 'Procenty liczone od masy w punkcie „Włączenie” leczenia.'
        : (zrodloOdn === 'pierwszy-pomiar-cyklu'
          ? (wlaczenieBezMasy
            ? 'Punkt „Włączenie” bieżącego cyklu leczenia nie ma masy ciała — procenty liczone od pierwszego pomiaru tego cyklu, nie od masy sprzed leczenia.'
            : 'Bieżący cykl leczenia (po Zakończeniu poprzedniego) nie ma punktu „Włączenie” — procenty liczone od pierwszego pomiaru tego cyklu, nie od masy sprzed leczenia.')
          : (brakPomiaruCyklu
            ? 'Bieżący cykl leczenia (po Zakończeniu poprzedniego) nie ma jeszcze pomiaru masy ciała — procenty liczone od pierwszego pomiaru w serii, a wszystkie pomiary pochodzą sprzed tego cyklu.'
            : 'Brak punktu „Włączenie” — procenty liczone od pierwszego pomiaru w serii.')),
    };
    if (dataOdzyskana) {
      wynik.ostrzezenia.push('Punkt „Włączenie” nie ma własnej daty — oś czasu wzięta z pokrywającego się pomiaru w serii.');
    }
    if (brakPomiaruCyklu) {
      wynik.ostrzezenia.push('Bieżący cykl leczenia nie ma jeszcze pomiaru masy ciała — wykres pokazuje wyłącznie pomiary sprzed tego cyklu, bez kamieni milowych i bez oceny postępu.');
    }

    /* PUNKT OCENY WG ChPL MA WŁASNE ZERO — I MUSI TO BYĆ ZERO LECZENIA (audyt 2026-09-20).
     *
     * `punktDecyzyjny()` zna tylko LEK: oddaje okno i kotwicę z ChPL, nie wiedząc, od czego
     * ten wykres liczy tygodnie. Lek rozpoznaje się z dowolnego punktu leczenia, więc pacjent
     * BEZ punktu „Włączenie” (przejęty w trakcie terapii) albo z punktem bez daty dostawał
     * znacznik ChPL osadzony na osi liczonej OD PIERWSZEGO POMIARU. Przy obserwacji sprzed
     * leczenia znacznik lądował o miesiące za wcześnie — czasem przed pierwszą dawką — a
     * lekarz czytał go jako niespełnione kryterium 5 % i wskazanie do odstawienia. To ta sama
     * klasa usterki, którą kasowała P-KOTWICA; tam chodziło o arytmetykę kotwicy, tu o zero osi.
     *
     * Reguła z ChPL ZOSTAJE w wyniku (zdanie, próg, okno, kotwica) — znika wyłącznie jej
     * POZYCJA na wykresie (`zdejmijZOsi`), a z nią pas „zwiększanie dawki” i zdanie o punkcie oceny:
     * jedno miejsce w silniku, zero gałęzi w warstwie widoku.
     *
     * NIEZGODNY ZAPIS BIEŻĄCEGO CYKLU (P-OTYLOSC-CYKLE rata 4, za D5 z raty 3) — ten sam
     * mechanizm, inna przyczyna. Gdy cykl łamie reguły cykli (np. dwa Włączenia bez
     * Zakończenia, zmiana substancji czynnej w trakcie cyklu), nie wiadomo, od którego punktu
     * i według którego leku liczyć okno ChPL. Karta pacjenta wstrzymuje wtedy werdykt; ta
     * zakładka nie może w tym samym czasie stawiać znacznika oceny na wykresie. Pasma zostają —
     * to podziałka masy, nie ocena wg ChPL. Kod niezgodności nie gra roli: każda wstrzymuje
     * ocenę. Ostrzeżenie o niezgodności zastępuje F1 (jedno zdanie o znaczniku, nie dwa), a
     * pojawia się także przy leku bez punktu oceny — zapis i tak wymaga uporządkowania. */
    if (niezgodnyZapis) {
      if (wynik.punktDecyzyjny && wynik.punktDecyzyjny.jest) zdejmijZOsi(wynik.punktDecyzyjny, 'niezgodny-zapis-cyklu');
      wynik.ostrzezenia.push('Zapis bieżącego cyklu leczenia wymaga uporządkowania w monitorze DocPro — punktu oceny wg ChPL nie postawiono (ocena wg ChPL tego cyklu jest wstrzymana, jak w Karcie pacjenta).');
    } else if (konfliktCyklu.length || brakujeCyklu.length) {
      /* KONFLIKT WERSJI WPISU (P-POSTEPY-DZIENNIK, decyzja właściciela z etapu 3: „werdykt wstrzymany,
         gdy w oknie oceny jest konflikt dwóch wersji”). Przy kryterium z masy Karta też czeka na każdy konflikt
         cyklu. Przy kryterium z BMI sprawdza, czy ocena od niego zależy (Ob_dzCzeka); ta zakładka tego nie sprawdza.
         Seria i pasma zostają: wykres pokazuje najnowszą nieusuniętą wersję wpisu. */
      if (wynik.punktDecyzyjny && wynik.punktDecyzyjny.jest) zdejmijZOsi(wynik.punktDecyzyjny, 'konflikt-wersji-wpisu');
      var zDnia = function (lista, jeden, kilka) {
        var daty = lista.map(function (p, i) {
          if (!p.dateISO) return 'bez daty';
          return (i && lista[i - 1].dateISO ? '' : 'z ') + dataPl(p.dateISO);
        });
        return daty.length === 1 ? jeden + ' ' + daty[0] : kilka + ' ' + daty.slice(0, -1).join(', ') + ' i ' + daty[daty.length - 1];
      };
      if (konfliktCyklu.length) wynik.ostrzezenia.push(zDnia(konfliktCyklu, 'Wpis', 'Wpisy') + (konfliktCyklu.length === 1 ? ' ma' : ' mają')
        + ' dwie wersje (poprawione równolegle na dwóch urządzeniach albo w dwóch kartach) — punktu oceny wg ChPL nie postawiono; '
        + 'wykres pokazuje najnowszą wersję. Wybierz prawidłową w zakładce „Leczenie”, „Wpisy leczenia”.');
      if (brakujeCyklu.length) wynik.ostrzezenia.push('Na tym urządzeniu brakuje wersji ' + zDnia(brakujeCyklu, 'wpisu', 'wpisów')
        + ' — punktu oceny wg ChPL nie postawiono; wykres pokazuje ' + (brakujeCyklu.length === 1
          ? 'wersję, która na nim jest. Brakująca zwykle dociera z synchronizacją. Jeżeli się nie pojawi, otwórz ten wpis w zakładce „Leczenie”, „Wpisy leczenia”, sprawdź go i zapisz'
          : 'wersje, które na nim są. Brakujące zwykle docierają z synchronizacją. Jeżeli się nie pojawią, otwórz te wpisy w zakładce „Leczenie”, „Wpisy leczenia”, sprawdź je i zapisz') + '.');
    } else if (wynik.punktDecyzyjny && wynik.punktDecyzyjny.jest
        && wynik.punktOdniesienia.zrodlo !== 'start-leczenia') {
      zdejmijZOsi(wynik.punktDecyzyjny, 'brak-punktu-wlaczenia');
      wynik.ostrzezenia.push('Punktu oceny wg ChPL nie postawiono na wykresie: '
        + (wlaczenieBezMasy ? 'bez masy w punkcie „Włączenie”' : 'bez punktu „Włączenie”')
        + ' oś nie ma wspólnego zera z leczeniem, a procenty liczą się od pierwszego pomiaru'
        + (wynik.punktOdniesienia.zrodlo === 'pierwszy-pomiar-cyklu' ? ' bieżącego cyklu' : '')
        + ', nie od masy początkowej z ChPL.');
    }

    var masaOdn = odniesienie.masa;

    /* Seria wyliczona. Pomiary sprzed punktu odniesienia zostają, z ujemnym tygodniem —
       pokazują, co działo się przed leczeniem, i nie mogą udawać jego efektu.
       `przedOdniesieniem` znaczy więc „nie liczy się do postępu bieżącego leczenia”: oprócz
       pomiarów z ujemnym tygodniem obejmuje (rata 4) pomiary wcześniejszych cykli także przy
       remisie dat z odniesieniem (tydzień 0 zostaje na wykresie) oraz — w stanie
       `brak-pomiaru-cyklu` — całą serię. */
    for (var j = 0; j < uporzadkowane.length; j++) {
      var p = uporzadkowane[j];
      var tydz = tygodnieMiedzy(odniesienie, p, os);
      var bmi = bmiZ(p.masa, p.wzrost);
      var zmiana = (p.masa - masaOdn) / masaOdn * 100;
      wynik.seria.push({
        i: j,
        dateISO: p.dateISO,
        wiekMies: p.wiekMies,
        tydzien: tydz == null ? null : Math.round(tydz),
        tydzienDokladny: tydz,
        przedOdniesieniem: (tydz != null && tydz < 0) || brakPomiaruCyklu || zPoprzednich(p),
        masa: p.masa,
        wzrost: p.wzrost,
        bmi: bmi,
        zmianaMasyKg: p.masa - masaOdn,
        zmianaMasyPct: zmiana,
        ubytekPct: zmiana < 0 ? -zmiana : 0,
        /* Delta BMI dopisywana NIŻEJ, gdy znane jest wyjściowe BMI — a to bywa niemożliwe
           do ustalenia z samego punktu odniesienia (patrz `bmiOdniesienia`). */
        zmianaBmi: null,
        zmianaBmiPct: null,
        klasa: klasaZ(bmi),
      });
    }

    /* Rozpiętość serii — czysta sanity, bez wyrzucania danych (audyt F9). */
    var tygodnie = wynik.seria.map(function (s) { return s.tydzienDokladny; })
      .filter(function (t) { return typeof t === 'number' && isFinite(t); });
    if (tygodnie.length > 1) {
      var rozpietosc = Math.max.apply(null, tygodnie) - Math.min.apply(null, tygodnie);
      if (rozpietosc > MAX_ROZPIETOSC_TYG) {
        wynik.ostrzezenia.push('Pomiary rozciągają się na ponad '
          + Math.round(MAX_ROZPIETOSC_TYG / 52) + ' lat — sprawdź daty, bo w tej skali '
          + 'wszystkie wizyty ścisną się na wykresie w jeden punkt.');
      }
    }

    var poOdniesieniu = wynik.seria.filter(function (s) { return !s.przedOdniesieniem; });

    /* Stan leczenia. „brak-danych” NIE znaczy „nie leczony” — zakładka należy się każdemu
       dorosłemu z dwoma pomiarami, więc brak punktów terapii może oznaczać i pacjenta bez
       farmakoterapii, i pacjenta, u którego jej po prostu nie wpisano. Nie zgadujemy.
       Z modułem cykli (rata 4) stan mówi o BIEŻĄCYM cyklu: „odstawione” tylko wtedy, gdy
       ostatni cykl jest zakończony, z datą jego Zakończenia — także Zakończenia bez masy,
       którego normalizacja nie przepuszcza — i tygodniem od odniesienia tego cyklu. */
    var koniec = null;
    if (cyklB) {
      if (cyklB.stan === 'zakonczony' && cyklB.zakonczenie) koniec = osPunktu(cyklB.zakonczenie);
    } else {
      for (var e = 0; e < punkty.length; e++) if (punkty[e].typ === 'end') koniec = punkty[e];
    }
    wynik.leczenie = {
      stan: cyklB ? (cyklB.stan === 'zakonczony' ? 'odstawione' : 'na-leczeniu')
        : (punkty.length === 0 ? 'brak-danych' : (koniec ? 'odstawione' : 'na-leczeniu')),
      odstawienieDateISO: koniec ? koniec.dateISO : null,
      /* W stanie `brak-pomiaru-cyklu` zero osi należy do wcześniejszego cyklu — tydzień
         odstawienia liczony od niego byłby tygodniem cudzego leczenia, więc go nie ma. */
      odstawienieTydzien: koniec && !brakPomiaruCyklu
        ? zaokraglTydzien(tygodnieMiedzy(odniesienie, koniec, os)) : null,
      /* Lek bierzemy z punktu odniesienia, a gdy tam go nie ma — z leku ROZPOZNANEGO wyżej
         (audyt 2026-09-20). Do tej poprawki pacjent bez datowanego punktu „Włączenie” miał
         `lek: null`, choć silnik wiedział, czym jest leczony: dobrał mu drabinkę i punkt
         oceny wg ChPL. Nagłówek kartki do dokumentacji gubił wtedy nazwę leku dokładnie
         tam, gdzie reszta kartki mówiła o jego ChPL. */
      lek: wynik.punktOdniesienia.lek || (lek != null ? String(lek) : null),
      substancja: wynik.punktOdniesienia.substancja || (substancja != null ? String(substancja) : null),
    };

    /* Wynik dnia: z kilku pomiarów z jedną datą liczy się ostatni, tak jak w ocenie wg ChPL (P-OTYLOSC-JEDEN-DZIEN). Różnica
       między wagą domową a gabinetową z tego samego dnia nie jest osiągnięciem ani utratą pasma, ani odzyskiem masy, ani zmianą
       klasy BMI. Wynikiem dnia odniesienia jest samo odniesienie. W serii i na wykresie zostają wszystkie pomiary. */
    var wynikDnia = {};
    poOdniesieniu.forEach(function (s) { if (s.dateISO) wynikDnia[s.dateISO] = s; });
    var samoOdniesienie = poOdniesieniu.filter(function (s) { return s.dateISO && s.dateISO === odniesienie.dateISO && s.masa === masaOdn; })[0];
    if (samoOdniesienie) wynikDnia[samoOdniesienie.dateISO] = samoOdniesienie;
    var wynikiDni = poOdniesieniu.filter(function (s) { return !s.dateISO || wynikDnia[s.dateISO] === s; });

    /* Przekroczenia pasm — pierwszy pomiar, który sięgnął pasma. Bez interpolacji. */
    if (zestaw) {
      for (var b = 0; b < zestaw.progi.length; b++) {
        var prog = zestaw.progi[b];
        var trafiony = null;
        for (var k = 0; k < wynikiDni.length; k++) {
          if (siegaProgu(wynikiDni[k].ubytekPct, prog)) { trafiony = wynikiDni[k]; break; }
        }
        wynik.przekroczenia.push({
          prog: prog,
          osiagniety: !!trafiony,
          tydzien: trafiony ? trafiony.tydzien : null,
          dateISO: trafiony ? trafiony.dateISO : null,
          masa: trafiony ? trafiony.masa : null,
          ubytekPct: trafiony ? trafiony.ubytekPct : null,
        });
      }
    }

    /* Nadir — najmniejsza masa od punktu odniesienia wzwyż. */
    var nadir = null;
    for (var n = 0; n < wynikiDni.length; n++) {
      if (!nadir || wynikiDni[n].masa < nadir.masa) nadir = wynikiDni[n];
    }
    if (nadir) {
      wynik.nadir = {
        tydzien: nadir.tydzien, dateISO: nadir.dateISO, masa: nadir.masa,
        bmi: nadir.bmi, ubytekPct: nadir.ubytekPct, ostatni: nadir === wynikiDni[wynikiDni.length - 1],
        nizszyPominiety: poOdniesieniu.some(function (s) { return s.masa < nadir.masa; }),
      };
    }

    /* Odzysk masy po nadirze. Surowa frakcja ZAWSZE — próg z pliku danych jest linią na
       wykresie, nie kryterium klinicznym (dla farmakoterapii nie ma uzgodnionego progu %MWL).

       `liniaDoPokazania` = false, dopóki nadirem jest ostatni pomiar. W trakcie redukcji
       `utrzymane` wynosi wtedy z definicji 1,00 i pole niczego nie mierzy; narysowana wtedy
       linia sugerowałaby lekarzowi, że coś jest monitorowane, choć nie ma jeszcze czego. */
    var ostatni = poOdniesieniu.length ? poOdniesieniu[poOdniesieniu.length - 1] : null;
    if (nadir && ostatni && nadir.ubytekPct > 0) {
      var U = (D && D.ODZYSK) || { frakcja: 0.75, nazwa: '', metryka: '', zrodlo: '' };
      var utrzymane = ostatni.ubytekPct / nadir.ubytekPct;
      wynik.odzysk = {
        frakcja: U.frakcja,
        nazwa: U.nazwa,
        metryka: U.metryka,
        zrodlo: U.zrodlo,
        utrzymane: utrzymane,
        istotny: !siegaProgu(utrzymane, U.frakcja),
        masaGraniczna: masaOdn - U.frakcja * (masaOdn - nadir.masa),
        odzyskKg: ostatni.masa - nadir.masa,
        liniaDoPokazania: nadir !== ostatni,
      };
    }

    /* Przejścia klas BMI — tylko tam, gdzie klucz klasy naprawdę się zmienił. */
    /* Klasa liczy się z masy wyniku dnia. Wpis z Karty bywa bez wzrostu — wtedy wzrost bierzemy z innego pomiaru z tego dnia. */
    var poprzednia = null, wzrostDnia = {};
    poOdniesieniu.forEach(function (s) { if (s.dateISO && s.wzrost) wzrostDnia[s.dateISO] = s.wzrost; });
    for (var c = 0; c < wynik.seria.length; c++) {
      var kl = wynik.seria[c].klasa;
      if (!wynik.seria[c].przedOdniesieniem) {
        kl = wynikiDni.indexOf(wynik.seria[c]) < 0 ? null : kl || klasaZ(bmiZ(wynik.seria[c].masa, wzrostDnia[wynik.seria[c].dateISO]));
      }
      if (!kl) continue;
      if (poprzednia && poprzednia.klasa.klucz !== kl.klucz) {
        var iOd = KOLEJNOSC_KLAS.indexOf(poprzednia.klasa.klucz);
        var iDo = KOLEJNOSC_KLAS.indexOf(kl.klucz);
        var kierunek = iOd < 0 || iDo < 0 ? null : (iDo < iOd ? 'poprawa' : 'pogorszenie');
        /* Przejście, którego CHOĆ JEDEN koniec leży przed punktem odniesienia, wydarzyło się
           przed leczeniem (audyt 2026-09-20, F4). Zostaje w `klasy` jako fakt z historii, ale
           nie idzie na oś kamieni i nie koloruje kropki: reszta modelu — pasma, nadir, odzysk,
           utrata pasma — liczy się z `poOdniesieniu`, a ta jedna pętla szła po całej serii.
           Pacjent, który tył rok przed lekiem, dostawał przez to „Nadwaga → Otyłość II stopnia"
           z wagą „uwaga" pomiędzy kamieniami terapii. */
        var przedOdn = !!(poprzednia.przedOdniesieniem || wynik.seria[c].przedOdniesieniem);
        wynik.klasy.push({
          od: poprzednia.klasa, do: kl, kierunek: kierunek,
          tydzien: wynik.seria[c].tydzien, dateISO: wynik.seria[c].dateISO,
          przedOdniesieniem: przedOdn,
        });
        /* Wyjście z otyłości — moment, który na wykresie ma własny kolor (makieta 2026-09-19). */
        if (!przedOdn && KLASY_OTYLOSCI[poprzednia.klasa.klucz] && !KLASY_OTYLOSCI[kl.klucz]) {
          wynik.zdarzenia.push({
            typ: 'wyjscie-z-otylosci', waga: 'dobrze',
            tydzien: wynik.seria[c].tydzien, dateISO: wynik.seria[c].dateISO,
            opis: 'Pacjent wyszedł z zakresu otyłości: ' + poprzednia.klasa.etykieta + ' → ' + kl.etykieta + '.',
          });
        }
      }
      poprzednia = { klasa: kl, przedOdniesieniem: wynik.seria[c].przedOdniesieniem };
    }

    /* Utrata zdobytego pasma — efekt jo-jo widziany po pasmach, bez nowego progu. */
    if (zestaw) {
      for (var z = 0; z < wynik.przekroczenia.length; z++) {
        var pz = wynik.przekroczenia[z];
        if (!pz.osiagniety) continue;
        var poTrafieniu = false;
        for (var q = 0; q < wynikiDni.length; q++) {
          var s = wynikiDni[q];
          if (!poTrafieniu) { if (siegaProgu(s.ubytekPct, pz.prog)) poTrafieniu = true; continue; }
          if (!siegaProgu(s.ubytekPct, pz.prog)) {
            wynik.zdarzenia.push({
              typ: 'pasmo-utracone', waga: 'uwaga', prog: pz.prog, tydzien: s.tydzien, dateISO: s.dateISO,
              opis: 'Ubytek spadł poniżej osiągniętego wcześniej pasma ' + pz.prog + ' %.',
            });
            break;
          }
        }
      }
    }

    /* Istotny odzysk masy — pierwszy pomiar po nadirze poniżej progu. To ZDARZENIE, nie
       „wypadnięcie z korytarza”: próg oznacza moment, od którego piśmiennictwo wiąże odzysk
       z progresją chorób towarzyszących, a nie cel, w którym pacjent ma się mieścić. */
    if (wynik.odzysk && wynik.nadir && !wynik.nadir.ostatni) {
      var poNadirze = false;
      for (var r = 0; r < wynikiDni.length; r++) {
        var t = wynikiDni[r];
        if (!poNadirze) { if (t === nadir) poNadirze = true; continue; }
        if (nadir.ubytekPct > 0 && !siegaProgu(t.ubytekPct / nadir.ubytekPct, wynik.odzysk.frakcja)) {
          wynik.zdarzenia.push({
            typ: 'istotny-odzysk', waga: 'alarm', tydzien: t.tydzien, dateISO: t.dateISO,
            opis: 'Odzyskano ponad ' + Math.round((1 - wynik.odzysk.frakcja) * 100)
              + ' % uzyskanego ubytku masy.',
          });
          break;
        }
      }
    }

    /* BMI W PUNKCIE ODNIESIENIA — i dlaczego to nie jest jedna linijka (P-WIZUAL 2026-09-20).
     *
     * Wpis „Włączenie leczenia” niesie MASĘ, ale nie musi nieść WZROSTU: w rekordzie jest
     * zdarzeniem terapii, nie pomiarem antropometrycznym. Dlatego `punktOdniesienia.wzrost`
     * bywa `null` dokładnie u tych pacjentów, u których odniesieniem jest włączenie leku —
     * czyli w przypadku typowym. Wyjściowe BMI bierzemy wtedy z PIERWSZEGO POMIARU od punktu
     * odniesienia, bo dopiero pomiar ma wzrost.
     *
     * Gdy i on go nie ma, wyjściowego BMI NIE MA i wszystkie delty zostają `null`. Widok ma
     * wtedy powiedzieć, że ich nie ma — podstawienie czegokolwiek dałoby liczbę, której nikt
     * nie zmierzył, a ta trafiłaby na kartkę do dokumentacji. */
    var bmiOdn = bmiZ(odniesienie.masa, odniesienie.wzrost);
    if (bmiOdn == null) {
      for (var q = 0; q < poOdniesieniu.length; q++) {
        if (typeof poOdniesieniu[q].bmi === 'number' && isFinite(poOdniesieniu[q].bmi)) {
          bmiOdn = poOdniesieniu[q].bmi;
          break;
        }
      }
    }
    wynik.punktOdniesienia.bmi = bmiOdn;
    if (bmiOdn != null && bmiOdn > 0) {
      for (var z = 0; z < wynik.seria.length; z++) {
        var sb = wynik.seria[z];
        if (typeof sb.bmi !== 'number' || !isFinite(sb.bmi)) continue;
        sb.zmianaBmi = sb.bmi - bmiOdn;
        sb.zmianaBmiPct = (sb.bmi - bmiOdn) / bmiOdn * 100;
      }
    }

    /* ILE BRAKUJE DO NAJBLIŻSZEGO NIEOSIĄGNIĘTEGO PASMA (właściciel 2026-09-20: „to jest
     * ważna informacja dla pacjenta”).
     *
     * Liczy SILNIK, nie widok — to liczba kliniczna, nie ozdoba wykresu (AGENTS.md §5).
     * Bierzemy najniższy próg, którego pacjent jeszcze nie sięgnął, i odległość dzisiejszej
     * masy od masy tego progu. Gdy wszystkie pasma są osiągnięte, pole zostaje `null`
     * i widok nie ma czego pokazać — to poprawny wynik, nie brak danych. */
    if (zestaw && ostatni) {
      var kolejne = null;
      for (var g = 0; g < wynik.przekroczenia.length; g++) {
        var px = wynik.przekroczenia[g];
        if (px.osiagniety) continue;
        if (kolejne == null || px.prog < kolejne.prog) kolejne = px;
      }
      if (kolejne) {
        var masaProgu = masaOdn * (1 - kolejne.prog / 100);
        wynik.doNastepnegoPasma = {
          prog: kolejne.prog,
          masaProgu: masaProgu,
          brakujeKg: ostatni.masa - masaProgu,
        };
      }
    }

    /* WSKAŹNIKI KAFELKÓW — klucz werdyktu dla każdej wartości, którą widok pokazuje jako kafelek.
     *
     * Widok NIE MA PRAWA decydować, że ubytek 5 % to „dobrze”, a przyrost to „uwaga”: to ocena
     * kliniczna i mieszka tutaj, a progi mieszkają w pliku danych (AGENTS.md §3 i §5).
     * Słownik jest ten sam, którym mówi reszta aplikacji — `vilda_auth_ui.js` maluje
     * `good/stable/warn/bad` w panelu „Porównanie z poprzednim pomiarem”. Widok dobiera
     * wyłącznie odcień.
     *
     * Kafelki „na początku” i „dzisiaj” świadomie NIE mają werdyktu: to wartości stanu,
     * a nie zmiany. Werdykt należy do różnicy. */
    var PW = (D && D.WERDYKT) || { ubytekDobrzePct: 5, przyrostAlarmPct: 5 };
    function wagaZmianyPct(pct) {
      if (typeof pct !== 'number' || !isFinite(pct)) return null;
      if (siegaProgu(-pct, PW.ubytekDobrzePct)) return 'dobrze';
      if (pct < 0) return 'neutralnie';
      if (pct === 0) return 'neutralnie';
      return pct > PW.przyrostAlarmPct ? 'alarm' : 'uwaga';
    }
    wynik.wskazniki = {
      progUbytkuPct: PW.ubytekDobrzePct,
      progPrzyrostuPct: PW.przyrostAlarmPct,
      zmianaMasy: ostatni ? wagaZmianyPct(ostatni.zmianaMasyPct) : null,
      /* Ten sam próg na BMI — decyzja prezentacyjna aplikacji, nie próg z piśmiennictwa.
         Zapisane wprost w `dane.js` i w docs/clinical/ALGORITHMS.md. */
      bmi: ostatni ? wagaZmianyPct(ostatni.zmianaBmiPct) : null,
      /* Najniższa masa dostaje „uwagę” dopiero wtedy, gdy dzisiejsza masa wróciła na próg
         istotnego odzysku albo powyżej — sam nadir nie jest niczym złym. */
      nadir: (wynik.odzysk && wynik.odzysk.liniaDoPokazania && ostatni
        && typeof wynik.odzysk.masaGraniczna === 'number'
        && ostatni.masa >= wynik.odzysk.masaGraniczna) ? 'uwaga' : 'neutralnie',
    };

    wynik.strefyBmi = strefyBmi();
    wynik.kamienie = kamienie(wynik);
    return wynik;
  }

  var API = {
    version: WERSJA,
    KOLEJNOSC_KLAS: KOLEJNOSC_KLAS.slice(),
    dostepne: dostepne,
    scalSerie: scalSerie,
    strefyBmi: strefyBmi,
    analizuj: analizuj,
    punktDecyzyjny: punktDecyzyjny,
  };

  try { Object.freeze(API); } catch (e) { /* zamrożenie jest miłe, nie konieczne */ }

  if (w) w.VildaPostepyDoroslego = API;
})(typeof window !== 'undefined' ? window : typeof globalThis !== 'undefined' ? globalThis : null);
