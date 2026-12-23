/* vilda_patient_narrative.js — opisowe podsumowanie pacjenta dla lekarza (silnik, bez UI).
 *
 * Czytelny modul wg AGENTS.md §2. Sklada kilka zdan w jezyku karty leczenia z wielkosci,
 * ktore aplikacja JUZ wylicza — i tylko z nich.
 *
 * ZASADA NADRZEDNA: ten modul NIE wprowadza zadnego progu, zakresu ani oceny klinicznej.
 * Kazdy werdykt pochodzi z window.VildaTrajectoryAnalysis (progi i zrodla tam, w P i w
 * naglowku tamtego pliku). Tutaj podejmowane sa wylacznie decyzje redakcyjne: ktore fakty
 * dostaja zdanie, w jakiej kolejnosci i jakim spojnikiem. Gdyby ten modul liczyl cokolwiek
 * sam, po pierwszej zmianie progu mowilby o pacjencie co innego niz karta.
 *
 * GLOS: wpis lekarza w karcie leczenia, nie tabela przepisana na tekst. Zdania sa pelne,
 * z orzeczeniem („wynosi", „miesci sie", „zaobserwowano"), a wniosek jest doczepiony do
 * obserwacji spojnikiem („co wskazuje na …"), zamiast stac po mysliniku jak etykieta.
 * Wzorce brzmienia i mapa biernika etykiet pochodza z vilda_epicrisis.js — oba moduly
 * maja mowic tym samym glosem (decyzja wlasciciela 2026-09-07).
 *
 * DLACZEGO KOLEJNOSC MA ZNACZENIE: kompozycja tworzy sugestie, ktorych nie stawia zadne
 * pojedyncze zdanie. „Spowolnienie wzrastania" tuz obok „opoznionego dojrzewania" czyta sie
 * jak rozpoznanie, choc kazde z osobna jest tylko obserwacja. Dlatego stan biezacy idzie
 * pierwszy (fakty), przebieg i tempo w srodku (obserwacje), a zastrzezenia do danych na
 * koncu — i nigdy nie sa pomijane, bo cisza nie moze uchodzic za norme.
 *
 * CZEGO TEN MODUL NIE ROBI: nie stawia rozpoznan. Opisuje obserwacje i ich podstawe
 * liczbowa. Rozpoznania stawia lekarz — od tego jest vilda_epicrisis.js, gdzie deklaruje
 * je swiadomie.
 */
(function (w) {
  'use strict';

  var VERSION = '8';

  // Progi UJAWNIANIA, nie progi kliniczne. Bramkuja wylacznie zdania o wieku danych,
  // czyli decyduja o tym, KIEDY opis przyznaje sie do starych danych — nigdy o tym, jak
  // dane sa oceniane. Zadna ocena w tym module od nich nie zalezy, wiec nie sa zmiana
  // kliniczna w rozumieniu AGENTS.md §3.
  // 12 mies. dla pomiaru: to najdluzszy odstep, ktory Historia karty pacjenta uznaje za
  // zgodny z zaleceniem (dla dzieci >5 r.z.) — pomiar starszy jest juz poza rutyna wizyt.
  // 18 mies. dla wieku kostnego: polowa wiecej niz TANNER_FRESH_M karty (12 mies.), bo
  // wiek kostny zmienia sie wolniej niz stadium Tannera. Obie liczby sa celowo
  // zachowawcze — zamilkniecie o starych danych kosztuje wiecej niz zbedna adnotacja.
  var STARY_POMIAR_M = 12;
  var STARY_WIEK_KOSTNY_M = 18;

  // Polszerokosc przedzialu potencjalu genetycznego (MPH): ±8,5 cm, czyli ok. ±2 SD
  // rozkladu wzrostu doroslych dzieci wokol sredniej rodzicielskiej — Tanner JM,
  // Goldstein H, Whitehouse RH. Arch Dis Child 1970;45(244):755–62, PMID 5491878,
  // doi:10.1136/adc.45.244.755. Ta sama liczba, ktora aplikacja podaje w panelu
  // lab_clinical_panels.js i w zaleceniach dietetycznych; tu tylko nazwana.
  // Przekazanie `extra.mphHalfWidthCm` nadpisuje ja, gdy wywolujacy ma wlasna.
  var MPH_POLSZEROKOSC_CM = 8.5;

  function ta() {
    return (w && w.VildaTrajectoryAnalysis) || null;
  }

  function num(x) {
    var v = typeof x === 'string' ? parseFloat(String(x).replace(',', '.')) : x;
    return typeof v === 'number' && isFinite(v) ? v : null;
  }

  // ── Formaty liczb identyczne z karta (fmt/fmtS z vilda_trajectory_analysis.js) ──

  // Minus typograficzny, jak w calym opisie; toFixed daje lacznik ASCII.
  function fmt(v, dec) {
    if (typeof v !== 'number' || !isFinite(v)) return '—';
    var t = v.toFixed(dec);
    if (/^-0(\.0+)?$/.test(t)) t = t.slice(1);
    return t.replace('-', '−').replace('.', ',');
  }

  // Doslownie ta sama regula co fmtS karty: zaokraglenie wartosci bezwzglednej, znak
  // tylko wtedy, gdy wynik nie jest zerem. Poprzednia wersja zaokraglala PRZED nadaniem
  // znaku, przez co −0,05 dawalo „0,0", a +0,05 „+0,1" — ta sama odleglosc od zera, dwa
  // rozne wyniki. Parytet z karta pilnuje format-sds-zero.test.mjs.
  // P-SDS etap 3 (decyzja 4): „hSDS −1,23" — 2 miejsca, znak, przecinek, jak silnik SDS wzrostu.
  function fmtSds(s) {
    if (typeof s !== 'number' || !isFinite(s)) return '—';
    var eng = typeof window !== 'undefined' ? (window.VildaSdsWzrostu || window.VildaBmi) : null;
    if (eng && typeof eng.fmtSds === 'function') return eng.fmtSds(s);
    var t = Math.abs(s).toFixed(2);
    return (parseFloat(t) === 0 ? '' : (s > 0 ? '+' : '−')) + t.replace('.', ',');
  }

  // Jedno miejsce: SDS TEMPA (GROWTH-HV-UI4, osobna decyzja właściciela), SDS urodzeniowe SGA i progi
  // konsensusu („poniżej progu −2,0 SD") — inne wielkości niż hSDS pozycji, czytelniejsze bez setnych.
  function fmtSds1(s) {
    if (typeof s !== 'number' || !isFinite(s)) return '—';
    var t = Math.abs(s).toFixed(1);
    return (parseFloat(t) === 0 ? '' : (s > 0 ? '+' : '−')) + t.replace('.', ',');
  }

  // Wartosc bezwzgledna SDS bez znaku — do zdan typu „obnizyla sie o 1,1 SD".
  function fmtSdsAbs(s) {
    if (typeof s !== 'number' || !isFinite(s)) return '—';
    return Math.abs(s).toFixed(1).replace('.', ',');
  }

  // ── Wiek po polsku — trzy przypadki, bo zdanie wymusza przypadek ──────────────
  //
  // „w wieku 4 lat" (dopelniacz), „opozniony o 1 rok i 4 miesiace" (biernik = mianownik
  // dla trwania), „13 miesiecy temu" (jw.). Formy liczebnikowe jak w vilda_epicrisis.js.

  function rozbij(mo) {
    if (typeof mo !== 'number' || !isFinite(mo)) return null;
    mo = Math.round(mo);
    return { y: Math.floor(mo / 12), m: mo % 12, total: mo };
  }

  // Ta sama regula co miesMian nizej: koncowki 12-14 biora forme dopelniaczowa,
  // wiec „12 lat", ale „22 lata". Uproszczenie `n>=2&&n<=4` mylilo sie od 22 w gore.
  function lataMian(n) {
    var d = n % 10, s = n % 100;
    return n === 1 ? 'rok' : (d >= 2 && d <= 4 && !(s >= 12 && s <= 14) ? 'lata' : 'lat');
  }
  function miesMian(n) {
    var d = n % 10, s = n % 100;
    return n === 1 ? 'miesiąc' : (d >= 2 && d <= 4 && !(s >= 12 && s <= 14) ? 'miesiące' : 'miesięcy');
  }

  // Trwanie / biernik: „1 rok i 4 miesiące", „5 lat", „6 miesięcy".
  function trwanie(mo) {
    var a = rozbij(mo);
    if (!a) return '—';
    var l = a.y ? a.y + ' ' + lataMian(a.y) : '';
    var r = a.m ? a.m + ' ' + miesMian(a.m) : '';
    return l && r ? l + ' i ' + r : (l || r || '0 miesięcy');
  }

  // „13 miesięcy temu" — odstep od zdarzenia lekarz zapisuje w miesiacach, nie w latach.
  function miesTemu(mo) {
    var n = Math.round(mo);
    return n + ' ' + miesMian(n) + ' temu';
  }

  // Dopelniacz po „w wieku": „4 lat", „1 roku", „5 lat i 6 miesięcy", „1 miesiąca".
  function wiekDop(mo) {
    var a = rozbij(mo);
    if (!a) return '—';
    var l = a.y ? a.y + ' ' + (a.y === 1 ? 'roku' : 'lat') : '';
    var r = a.m ? a.m + ' ' + (a.m === 1 ? 'miesiąca' : 'miesięcy') : '';
    return l && r ? l + ' i ' + r : (l || r || '0 miesięcy');
  }

  // DOB-AGE-3: ponizej 3. miesiaca zycia miesiac jest za gruba jednostka — „w wieku
  // 1 miesiaca" opisuje tak samo czterotygodniowe i osmiotygodniowe niemowle. Tygodnie
  // przychodza z ZEWNATRZ (zna je formularz), bo ten modul z zalozenia niczego nie liczy.
  //
  // Uzywane WYLACZNIE w zdaniu o stanie biezacym. Punkty historyczne nie niosa tygodni —
  // rekord trzyma `ageWeeks` tylko dla biezacej wizyty — a podstawienie dzisiejszej
  // liczby pod pomiar sprzed roku byloby zmyslaniem, nie uscisleniem.
  function tygodnieDop(t) {
    return t + ' ' + (t === 1 ? 'tygodnia' : 'tygodni');
  }

  // Bramka ostatniej instancji: tygodnie wolno wstawic tylko w oknie < 3 mies. i tylko
  // w sensownym zakresie (13 tyg. to juz okolice 3. miesiaca). Zgodnosc liczby tygodni
  // z miesiacami sprawdza warstwa UI, ktora ma dostep do VildaDobAge — tutaj zostaje
  // tania kontrola, ktora nie wymaga zadnych stalych spoza tego modulu.
  function wiekDopTyg(mo, t) {
    if (typeof mo !== 'number' || !isFinite(mo) || mo < 0 || mo >= 3) return wiekDop(mo);
    if (typeof t !== 'number' || !isFinite(t) || t < 0 || t > 13) return wiekDop(mo);
    return tygodnieDop(Math.floor(t));
  }

  // Zakres wieku: „w wieku od 5 do 6 lat" dla pelnych lat, inaczej pelna forma obu koncow.
  // Swiadomie BEZ liczebnikow porzadkowych („5. rok zycia" oznacza wiek 4–5, nie 5) —
  // ta sama decyzja, ktora zapadla przy audycie jezykowym epikryzy 2026-08-08.
  // Poczatek w dniu urodzenia dostaje „od urodzenia": „w wieku od 0 do 1 lat" (audyt skladu
  // 2026-09-27) bylo bledem gramatycznym („1 lat") i logicznym (wiek 0 to nie „0 lat").
  function zakresWieku(a, b) {
    var ra = rozbij(a), rb = rozbij(b);
    if (!ra || !rb) return 'w wieku —';
    if (ra.total === 0) return 'od urodzenia do wieku ' + wiekDop(b);
    if (!ra.m && !rb.m && ra.y !== 1 && rb.y !== 1) return 'w wieku od ' + ra.y + ' do ' + rb.y + ' lat';
    return 'w wieku od ' + wiekDop(a) + ' do ' + wiekDop(b);
  }

  // Kanal centylowy w zapisie karty: „25–50 c.", „<3 c.", „>97 c.".
  function kanal(c) {
    var t = ta();
    if (!t || typeof t.chan !== 'function' || c == null || !isFinite(c)) return null;
    var etykieta = t.PARAMS && t.PARAMS.CHN ? t.PARAMS.CHN[t.chan(c)] : null;
    return etykieta ? etykieta + ' c.' : null;
  }

  // Skroty typu „mies." juz koncza sie kropka — druga bylaby bledem zapisu.
  function kropka(t) {
    var x = String(t == null ? '' : t).trim();
    if (!x) return x;
    return /[.!?]$/.test(x) ? x : x + '.';
  }

  function duza(t) {
    return t ? t.charAt(0).toUpperCase() + t.slice(1) : '';
  }

  function metryka(model, klucz) {
    if (!model || !model.metrics) return null;
    for (var i = 0; i < model.metrics.length; i += 1) {
      if (model.metrics[i].metric === klucz) return model.metrics[i];
    }
    return null;
  }

  // Osoba w zdaniu — jak R() w vilda_epicrisis.js; bez plci zostaje „pacjent".
  function osoba(sex) {
    var s = String(sex == null ? '' : sex).trim().toUpperCase();
    if (s === 'M') return { kto: 'chłopiec', kogo: 'chłopca' };
    if (s === 'K' || s === 'F') return { kto: 'dziewczynka', kogo: 'dziewczynki' };
    return { kto: 'pacjent', kogo: 'pacjenta' };
  }

  // ── Etykiety werdyktow karty w zdaniu ─────────────────────────────────────────
  //
  // Karta oddaje etykiete w mianowniku („istotna deceleracja wzrastania"). W zdaniu
  // „…, co wskazuje na …" potrzebny jest biernik. Zmieniaja sie tylko etykiety z glowa
  // rodzaju zenskiego; nijakie i meskie nieosobowe maja biernik rowny mianownikowi.
  // Mapa jest kluczowana GLOWA etykiety (czesc przed „ — "), bo ogon typu „do oceny"
  // wraca na koniec zdania. Kompletnosc wzgledem slownika karty pilnuje test.
  var BIERNIK = {
    'szybka deceleracja z wysokich centyli': 'szybką decelerację z wysokich centyli',
    'normalizacja pozycji centylowej': 'normalizację pozycji centylowej',
    'dalsza akceleracja wzrastania': 'dalszą akcelerację wzrastania',
    'istotna deceleracja wzrastania': 'istotną decelerację wzrastania',
    'deceleracja toru wzrastania': 'decelerację toru wzrastania',
    'akceleracja z przekroczeniem 97. centyla': 'akcelerację z przekroczeniem 97. centyla',
    'dobra odpowiedź na GH': 'dobrą odpowiedź na GH',
    'słaba odpowiedź na GH': 'słabą odpowiedź na GH',
    'odpowiedź umiarkowana (GH)': 'odpowiedź umiarkowaną (GH)',
    'szybka deceleracja wzrastania': 'szybką decelerację wzrastania',
    'normalizacja do kanału rodzicielskiego': 'normalizację do kanału rodzicielskiego',
    'dalsza akceleracja ponad kanał rodzicielski': 'dalszą akcelerację ponad kanał rodzicielski',
    'szybka utrata masy': 'szybką utratę masy',
    'redukcja BMI': 'redukcję BMI',
    'redukcja nadmiaru masy ciała': 'redukcję nadmiaru masy ciała',
    'progresja otyłości': 'progresję otyłości',
    'szybka progresja nadwagi (BMI)': 'szybką progresję nadwagi (BMI)',
    'progresja nadmiaru masy (>97. centyla)': 'progresję nadmiaru masy (>97. centyla)',
    'progresja nadwagi (BMI w paśmie 85.–97. centyla)': 'progresję nadwagi (BMI w paśmie 85.–97. centyla)',
    'utrzymująca się otyłość (>97c)': 'utrzymującą się otyłość (>97c)',
    'redukcja bardzo szybka': 'redukcję bardzo szybką',
    'redukcja w trakcie leczenia': 'redukcję w trakcie leczenia',
    // P-WERDYKT rata 6: krótkie okno wzrostu z dużą zmianą (ogon „do weryfikacji pomiaru" wraca na koniec).
    'szybka zmiana w krótkim oknie': 'szybką zmianę w krótkim oknie',
    // P-WERDYKT rata 7: ruch masy w krótkim oknie (ogon z liczbami i poziomem wraca na koniec).
    'redukcja masy ciała w krótkim oknie': 'redukcję masy ciała w krótkim oknie',
    'utrata masy w krótkim oknie': 'utratę masy w krótkim oknie'
  };

  // Etykiety, ktore sa juz zdaniem albo okolicznikiem, nie rzeczownikiem — nie wchodza
  // po „co wskazuje na". Dostaja wlasne orzeczenie: terazniejsze do przebiegu calosci,
  // przeszle do odcinka, ktory juz minal.
  // `stan: true` oznacza nakladke POZIOMU (tor stabilny, ale …): to opis stanu, nie zdarzenia.
  // Zdanie o najglebszym odcinku takiej etykiety nie dostaje — „W wieku od 8 do 9 lat tor byl
  // stabilny, ale ponizej 3. centyla" powtarzalo tylko to, co juz powiedzialo zdanie o stanie
  // biezacym i o przebiegu (audyt skladu 2026-09-27).
  var ZDANIOWE = {
    'nadrabia względem kanału rodzicielskiego': {
      teraz: 'wzrost nadrabia względem kanału rodzicielskiego',
      wtedy: 'wzrost nadrabiał względem kanału rodzicielskiego'
    },
    'oddala się od kanału rodzicielskiego': {
      teraz: 'wzrost oddala się od kanału rodzicielskiego',
      wtedy: 'wzrost oddalał się od kanału rodzicielskiego'
    },
    'stabilnie (poniżej kanału rodzicielskiego)': {
      teraz: 'tor jest stabilny, choć poniżej kanału rodzicielskiego',
      wtedy: 'tor był stabilny, choć poniżej kanału rodzicielskiego',
      stan: true
    },
    'w kanale rodzicielskim': {
      teraz: 'wzrost pozostaje w kanale rodzicielskim',
      wtedy: 'wzrost pozostawał w kanale rodzicielskim',
      stan: true
    },
    // Nakladki pozycyjne karty: to stan, nie zdarzenie — „tor stabilny … zaobserwowano"
    // czytalo sie jak zdarzenie (przeglad 2026-09-07).
    'tor stabilny, ale poniżej 3. centyla': {
      teraz: 'tor jest stabilny, ale poniżej 3. centyla',
      wtedy: 'tor był stabilny, ale poniżej 3. centyla',
      stan: true
    },
    'tor stabilny w dolnym paśmie normy (3.–10. centyl), poniżej kanału rodzicielskiego': {
      teraz: 'tor jest stabilny w dolnym paśmie normy (3.–10. centyl), poniżej kanału rodzicielskiego',
      wtedy: 'tor był stabilny w dolnym paśmie normy (3.–10. centyl), poniżej kanału rodzicielskiego',
      stan: true
    },
    // Galaz poziomu masy i BMI przy stabilnym torze (P-WERDYKT rata 2). Tak samo jak
    // nakladki powyzej: to STAN, nie zdarzenie — stad wlasne orzeczenie, a nie „zaobserwowano".
    'tor stabilny, ale masa ciała znacznie powyżej typowego zakresu (>97c)': {
      teraz: 'tor jest stabilny, ale masa ciała utrzymuje się znacznie powyżej typowego zakresu (>97c)',
      wtedy: 'tor był stabilny, ale masa ciała utrzymywała się znacznie powyżej typowego zakresu (>97c)',
      stan: true
    },
    'tor stabilny, masa ciała poniżej 3. centyla': {
      teraz: 'tor jest stabilny, a masa ciała pozostaje poniżej 3. centyla',
      wtedy: 'tor był stabilny, a masa ciała pozostawała poniżej 3. centyla',
      stan: true
    },
    'tor stabilny, ale BMI znacznie poniżej typowego zakresu (<5c)': {
      teraz: 'tor jest stabilny, ale BMI utrzymuje się znacznie poniżej typowego zakresu (<5c)',
      wtedy: 'tor był stabilny, ale BMI utrzymywało się znacznie poniżej typowego zakresu (<5c)',
      stan: true
    },
    // Hamulec catch-upu masy (P-WERDYKT rata 3): doganianie niedoboru przestaje byc dobra
    // wiadomoscia, gdy dojechalo do pasma nadmiaru. Miara nazwana, bo BMI i wskaznik Cole'a
    // to dwa rozne odczyty (P-SLOWA).
    'wyrównanie niedoboru masy, ale BMI jest już w paśmie nadwagi (≥85c)': {
      teraz: 'masa wyrównała niedobór, ale BMI jest już w paśmie nadwagi (≥85c)',
      wtedy: 'masa wyrównała niedobór, ale BMI było już w paśmie nadwagi (≥85c)'
    },
    'wyrównanie niedoboru masy, ale wskaźnik Cole\'a sięgnął już 110%': {
      teraz: 'masa wyrównała niedobór, ale wskaźnik Cole\'a sięgnął już 110%',
      wtedy: 'masa wyrównała niedobór, a wskaźnik Cole\'a sięgnął wtedy 110%'
    },
    // Przyspieszenie BMI w pasmie typowym (P-WERDYKT rata 4).
    'BMI rośnie szybciej niż wzrastanie': {
      teraz: 'BMI rośnie szybciej niż wzrastanie',
      wtedy: 'BMI rosło szybciej niż wzrastanie'
    },
    // Poziom nadwagi przy stabilnym torze (P-WERDYKT rata 5): STAN, jak nakladki poziomu z raty 2.
    'tor stabilny, ale BMI w paśmie nadwagi (85.–97. centyl)': {
      teraz: 'tor jest stabilny, ale BMI utrzymuje się w paśmie nadwagi (85.–97. centyl)',
      wtedy: 'tor był stabilny, ale BMI utrzymywało się w paśmie nadwagi (85.–97. centyl)',
      stan: true
    },
    'tor masy ciała stabilny, ale BMI w paśmie nadwagi (≥85c)': {
      teraz: 'tor masy ciała jest stabilny, ale BMI jest w paśmie nadwagi (≥85c)',
      wtedy: 'tor masy ciała był stabilny, ale BMI było w paśmie nadwagi (≥85c)',
      stan: true
    },
    'tor masy ciała stabilny, ale BMI w paśmie otyłości (≥97c)': {
      teraz: 'tor masy ciała jest stabilny, ale BMI jest w paśmie otyłości (≥97c)',
      wtedy: 'tor masy ciała był stabilny, ale BMI było w paśmie otyłości (≥97c)',
      stan: true
    },
    'tor masy ciała stabilny, ale wskaźnik Cole\'a sięga 110%': {
      teraz: 'tor masy ciała jest stabilny, ale wskaźnik Cole\'a sięga 110%',
      wtedy: 'tor masy ciała był stabilny, ale wskaźnik Cole\'a sięgał 110%',
      stan: true
    },
    // P-WERDYKT rata 6: okno w kursie GH krótsze niż 6 mies. (ogon z długością okna wraca na koniec).
    'za wcześnie na ocenę odpowiedzi na GH': {
      teraz: 'na ocenę odpowiedzi na GH jest jeszcze za wcześnie',
      wtedy: 'na ocenę odpowiedzi na GH było jeszcze za wcześnie'
    }
  };

  // Etykiety nijakie i meskie nieosobowe: biernik = mianownik. Lista jawna, zeby
  // etykieta spoza slownika (dopisana w karcie pozniej) NIE trafila po cichu do zdania
  // w zlym przypadku — dostaje wtedy bezpieczna ramke „ — <etykieta>".
  var BEZ_ODMIANY = [
    'stabilny tor wzrastania', 'stabilny tor BMI', 'stabilny tor masy ciała',
    'pogłębianie niedoboru wzrostu', 'pogłębianie niedoboru masy ciała',
    'wyrównywanie niedoboru wzrostu (catch-up)', 'wyrównywanie niedoboru masy ciała',
    'przekroczenie progu otyłości (≥97c)', 'wyrównanie niedoboru z szybkim przyrostem BMI',
    'wyrównanie niedoboru (BMI)', 'przekroczenie 90. centyla masy ciała po wyrównaniu niedoboru',
    'wyrównanie niedoboru z szybkim przyrostem masy ciała', 'wyrównanie niedoboru masy ciała',
    'szybki spadek BMI', 'przekroczenie 97. centyla masy ciała', 'nasilony przyrost masy ciała',
    'narastanie nadmiaru masy ciała', 'przekroczenie progu niedowagi (<5c)',
    'obniżenie masy ciała poniżej 3. centyla', 'istotne przesunięcie centylowe w górę',
    'istotne przesunięcie centylowe w dół', 'przyrost masy mimo leczenia redukcyjnego',
    'przyrost masy szybszy niż wzrastanie',
    'obniżanie pozycji centylowej w dolnym paśmie normy (3.–10. centyl)',
    // P-WERDYKT rata 6: redukcja między −0,25 a +0,2 SDS/rok w kursie leczenia (ogon „po N mies." wraca na koniec).
    'brak istotnej odpowiedzi na leczenie',
    // P-WERDYKT rata 7: ruch BMI/masy w krótkim oknie (rzeczowniki męskie nieosobowe).
    'spadek BMI w krótkim oknie', 'wzrost BMI w krótkim oknie', 'przyrost masy w krótkim oknie'
  ];

  function rozbijEtykiete(label) {
    var s = String(label == null ? '' : label);
    var i = s.indexOf(' — ');
    return i < 0 ? { glowa: s, ogon: '' } : { glowa: s.slice(0, i), ogon: s.slice(i + 3) };
  }

  // Wprowadzenie etykiety karty do zdania. Zwraca fragment doczepiany PO obserwacji
  // (po nawiasie z ΔSDS), lacznie ze spojnikiem i interpunkcja. `czas` = 'teraz' | 'wtedy'.
  function konkluzja(label, czas) {
    var e = rozbijEtykiete(label);
    if (!e.glowa) return '';
    var ogon = e.ogon ? ' — ' + e.ogon : '';
    if (ZDANIOWE[e.glowa]) return '; ' + ZDANIOWE[e.glowa][czas === 'wtedy' ? 'wtedy' : 'teraz'] + ogon;
    if (BIERNIK[e.glowa]) return ', co wskazuje na ' + BIERNIK[e.glowa] + ogon;
    if (BEZ_ODMIANY.indexOf(e.glowa) >= 0) return ', co wskazuje na ' + e.glowa + ogon;
    return ' — ' + e.glowa + ogon;
  }

  // Czy etykieta moze otworzyc zdanie jako podmiot w bierniku („Istotną decelerację
  // wzrastania zaobserwowano …"). Zdaniowe i nieznane — nie.
  function biernikEtykiety(label) {
    var e = rozbijEtykiete(label);
    if (BIERNIK[e.glowa]) return { tekst: BIERNIK[e.glowa], ogon: e.ogon };
    if (BEZ_ODMIANY.indexOf(e.glowa) >= 0) return { tekst: e.glowa, ogon: e.ogon };
    return null;
  }

  // ── Zdania ──────────────────────────────────────────────────────────────────

  // Ruch pozycji centylowej miedzy dwoma punktami — jeden slownik dla przebiegu calosci,
  // ostatniej fazy i okna „wczesniej", zeby te same kanaly byly nazywane tym samym slowem.
  function ruchWzrostu(a, b, czas) {
    var kA = kanal(a.c), kB = kanal(b.c), byl = czas === 'wtedy';
    if (kA && kB && kA !== kB) return ' przesunął się z kanału ' + kA + ' do kanału ' + kB;
    if (kB) return (byl ? ' pozostawał w kanale ' : ' mieści się w kanale ') + kB;
    return byl ? ' utrzymywał pozycję centylową' : ' utrzymuje pozycję centylową';
  }
  // „pozostaje", nie „utrzymuje się": nakladka poziomu („BMI utrzymuje się w paśmie nadwagi")
  // stoi w tym samym zdaniu, a dwa razy „utrzymuje się" czytalo sie jak zajakniecie
  // (audyt skladu 2026-09-27).
  function ruchBmi(a, b, czas) {
    var kA = kanal(a.c), kB = kanal(b.c), byl = czas === 'wtedy';
    if (kA && kB && kA !== kB) return ' przesunęło się z kanału ' + kA + ' do kanału ' + kB;
    if (kB) return (byl ? ' pozostawało w kanale ' : ' pozostaje w kanale ') + kB;
    return byl ? ' utrzymywało pozycję centylową' : ' zmieniło pozycję centylową';
  }

  // 1. Stan biezacy — pomiar zapisany jednym zdaniem, z wiekiem i osoba.
  function zdanieStan(model, extra) {
    var h = metryka(model, 'height'), wt = metryka(model, 'weight'), b = metryka(model, 'bmi');
    var ost = (h && h.last) || (wt && wt.last) || (b && b.last);
    if (!ost) return null;
    var o = osoba(model.sex);
    var czesci = [];
    if (h && h.last) {
      var w2 = [];
      var k = kanal(h.last.c);
      if (k) w2.push(k);
      if (h.last.sd != null) w2.push('hSDS ' + fmtSds(h.last.sd));
      czesci.push('mierzy ' + fmt(h.last.value, 0) + ' cm' + (w2.length ? ' (' + w2.join(', ') + ')' : ''));
    }
    if (wt && wt.last) {
      // P-WSDS: masa mowi wSDS tak samo, jak wzrost hSDS i BMI bmiSDS.
      var w3 = [];
      var kw = kanal(wt.last.c);
      if (kw) w3.push(kw);
      if (wt.last.sd != null) w3.push('wSDS ' + fmtSds(wt.last.sd));
      czesci.push('waży ' + fmt(wt.last.value, 1) + ' kg' + (w3.length ? ' (' + w3.join(', ') + ')' : ''));
    }
    var tyg = extra && typeof extra.ageWeeks === 'number' ? extra.ageWeeks : null;
    var txt = 'W wieku ' + wiekDopTyg(ost.ageMonths, tyg) + ' ' + o.kto;
    if (czesci.length) txt += ' ' + czesci.join(' i ');
    if (b && b.last) {
      var kb = kanal(b.last.c);
      // P-BMI-2 (decyzja 10): BMI z jednostka — „BMI 17,3 kg/m²".
      var bmi = fmt(b.last.value, 1) + ' kg/m²' + (kb ? ' (' + kb + ')' : '');
      txt += czesci.length ? '; BMI wynosi ' + bmi : ' ma BMI ' + bmi;
    }
    return { id: 'stan', tone: 'plain', text: kropka(txt) };
  }

  // 1b. Utrwalona niskoroslosc po urodzeniu jako SGA (wariant A konsensusu 2023).
  // Progi, pasma wieku i bramke wczesniactwa liczy vilda_sga_catchup.js; tutaj zostaje
  // wylacznie glos. Zdanie powstaje TYLKO ponizej progu — brak zdania to konwencja tego
  // silnika (tak samo milczy zdanie o dryfie prognozy), a NIE stwierdzenie, ze catch-up
  // nastapil: powyzej progu konsensus po prostu nie zaleca diagnostyki w tym wieku.
  // Do 4. r.z. mowi konsensus 2023 (kiedy kierowac na diagnostyke), powyzej — zalacznik
  // B.64 (kiedy wolno leczyc). Miedzy 4. a 5. rokiem obowiazuja oba i oba sa nazwane.
  function zdanieCatchUp(extra) {
    var c = extra && extra.sgaCatchUp;
    if (!c) return null;
    var kons = c.konsensus && c.konsensus.ponizej ? c.konsensus : null;
    var b64 = c.b64 && c.b64.ponizej ? c.b64 : null;
    // Zgodnosc wsteczna z modulem sprzed SW 1.0.865, ktory nie mial pol `konsensus`/`b64`.
    if (!kons && !b64) {
      if (!c.ponizejProgu || c.prog == null) return null;
      kons = { prog: c.prog };
    }
    var opis = [];
    if (c.masaSdsUr != null) opis.push('masa urodzeniowa ' + fmtSds1(c.masaSdsUr) + ' SD');
    if (c.dlugoscSdsUr != null) opis.push('długość urodzeniowa ' + fmtSds1(c.dlugoscSdsUr) + ' SD');
    if (c.tygodnie != null) opis.push(c.tygodnie + (c.dni ? '+' + c.dni : '') + ' tc');
    var nawias = opis.length ? ' (' + opis.join(', ') + ')' : '';

    var progKons = kons
      ? 'poniżej progu ' + fmtSds1(kons.prog)
        + ' SD, przy którym konsensus międzynarodowy z 2023 roku zaleca u dzieci urodzonych'
        + ' jako SGA diagnostykę utrwalonej niskorosłości'
      : null;
    var progB64 = b64
      ? 'poniżej ' + b64.progCentyl + '. centyla — kryterium wysokości ciała programu'
        + ' lekowego B.64'
      : null;
    var czesc;
    if (progKons && progB64) {
      czesc = progKons + ', a zarazem ' + progB64;
    } else if (progKons) {
      czesc = progKons;
    } else {
      // Samodzielne kryterium B.64 dostaje pelna nazwe programu — poza pasmem konsensusu
      // to jedyne zdanie, ktore o nim mowi.
      czesc = progB64 + ' (leczenie hormonem wzrostu dzieci urodzonych jako zbyt małe'
        + ' w porównaniu do czasu trwania ciąży)';
    }
    // Program odwoluje sie do siatek polskich; policzenie centyla z innych nie unieważnia
    // pomiaru, ale lekarz musi o tym wiedziec, zanim uzna kryterium za zmierzone.
    if (b64 && b64.siatkiPolskie === false) {
      czesc += ', przy czym pozycję centylową policzono wg siatek ' + b64.zrodloSiatek
        + ', a program odwołuje się do siatek dla populacji polskiej';
    }
    return {
      id: 'sgaCatchUp',
      tone: 'bad',
      text: kropka('Dziecko urodzone jako SGA' + nawias + '; wzrost pozostaje ' + czesc)
    };
  }

  // 2. Przebieg wzrastania — flaga deceleracji ma pierwszenstwo przed opisem ogolnym.
  function zdaniePrzebieg(model) {
    var m = metryka(model, 'height');
    if (!m || !m.first || !m.last) return null;
    if (m.redFlag) {
      // P-TRAJ rata T4: kontekst flagi (wariant, ton, fraza) liczy vilda_trajectory_analysis.js — tu tylko czytamy.
      var kf = m.redFlag.kontekst || null;
      var zolta = !!(kf && kf.ton === 'warn');
      var flaga = 'Od pomiaru w wieku ' + wiekDop(m.redFlag.baseAgeMonths)
        + ' pozycja centylowa wzrostu obniżyła się o ' + fmtSdsAbs(m.redFlag.dSds) + ' SD'
        + (kf && kf.fraza ? ' ' + kf.fraza : '')
        + (zolta ? '' : ', co wskazuje na decelerację tempa wzrastania');
      // Flaga mowi o spadku liczonym od dawnej bazy. Gdy naglowkiem wiersza wzrostu w karcie
      // jest juz ostatnia faza (plateau po spadku, odpowiedz na GH), opis mowi o niej osobnym
      // zdaniem — do audytu skladu 2026-09-27 milczal i lekarz czytal o spadku sprzed lat,
      // a nie o tym, co karta pokazuje jako werdykt biezacy.
      var fz = fazaNaglowka(m);
      if (fz) {
        flaga = kropka(flaga) + ' Od pomiaru w wieku ' + wiekDop(fz.a.ageMonths) + ' wzrost'
          + ruchWzrostu(fz.a, fz.b, 'teraz') + ' (ΔhSDS ' + fmtSds(fz.dSds) + ')'
          + konkluzja(fz.verdict.l, 'teraz');
      }
      return { id: 'przebieg', tone: zolta ? 'warn' : 'bad', text: kropka(flaga) };
    }
    if (!m.total) return null;
    var o = osoba(model.sex);
    // P-WERDYKT rata 5: nagłówek z ostatniej fazy (m.faza / m.naglowek liczy karta) — zdanie opisuje
    // ostatnią fazę, a wcześniejszy okres dostaje własne zdanie w czasie przeszłym.
    var f = fazaNaglowka(m);
    var od = f ? f.a : m.first, doP = m.last;
    var v = f ? f.verdict : m.total;
    var dSds = doP.sd != null && od.sd != null ? doP.sd - od.sd : null;
    var txt = 'Z analizy siatki centylowej wynika, że wzrost ' + o.kogo + ' '
      + zakresWieku(od.ageMonths, doP.ageMonths) + ruchWzrostu(od, doP, 'teraz')
      + (dSds != null ? ' (ΔhSDS ' + fmtSds(dSds) + ')' : '')
      + konkluzja(v.l, 'teraz');
    var w = f && f.wczesniej && f.wczesniej.verdict ? f.wczesniej : null;
    if (w) {
      txt = kropka(txt) + ' Wcześniej, ' + zakresWieku(w.a.ageMonths, w.b.ageMonths) + ', wzrost'
        + ruchWzrostu(w.a, w.b, 'wtedy') + ' (ΔhSDS ' + fmtSds(w.dSds) + ')' + konkluzja(w.verdict.l, 'wtedy');
    }
    return {
      id: 'przebieg',
      tone: v.t === 'bad' ? 'bad' : (v.t === 'warn' ? 'warn' : 'plain'),
      text: kropka(txt)
    };
  }

  // Ostatnia faza, gdy ma przejąć nagłówek (jak naglowekMetryki w karcie): bez chipu leczenia, ≥ FAZA_MIN_M, z werdyktem.
  function fazaNaglowka(m) {
    if (!m || !m.faza || m.faza.zaKrotka || !m.faza.pokaz || !m.faza.verdict) return null;
    // P-WERDYKT rata 6: chip leczenia przejmuje nagłówek tylko przy aktywnym kursie (jak chipNaglowka w karcie).
    if (m.treatment && m.treatment.verdict && m.treatment.aktywne) return null;
    return m.faza;
  }

  // 3. Najglebszy odcinek — tylko gdy jest co porownywac i werdykt jest ostrzegawczy.
  //    Werdykt otwiera zdanie („Istotną decelerację wzrastania zaobserwowano …"), bo to on
  //    jest wiadomoscia; wiek i ΔSDS sa jej podstawa.
  function zdanieOdcinek(model) {
    var m = metryka(model, 'height');
    if (!m || !m.worst || !m.worst.verdict) return null;
    if (m.segments.length < 2) return null;
    if (m.worst.verdict.t !== 'bad' && m.worst.verdict.t !== 'warn') return null;
    // Nakladka poziomu to stan, nie zdarzenie — patrz `stan` w ZDANIOWE.
    var e = rozbijEtykiete(m.worst.verdict.l);
    var z = ZDANIOWE[e.glowa];
    if (z && z.stan) return null;
    var kiedy = zakresWieku(m.worst.a.ageMonths, m.worst.b.ageMonths);
    var delta = ' (ΔhSDS ' + fmtSds(m.worst.dSds) + ')';
    var b = biernikEtykiety(m.worst.verdict.l);
    var txt;
    if (b) {
      txt = duza(b.tekst) + ' zaobserwowano ' + kiedy + delta + (b.ogon ? ' — ' + b.ogon : '');
    } else {
      txt = z
        ? duza(kiedy) + delta + ' ' + z.wtedy + (e.ogon ? ' — ' + e.ogon : '')
        : duza(kiedy) + ' zaobserwowano największą zmianę pozycji centylowej' + delta
          + ' — ' + m.worst.verdict.l;
    }
    return { id: 'odcinek', tone: m.worst.verdict.t === 'bad' ? 'bad' : 'warn', text: kropka(txt) };
  }

  // Norma z karty bez nawiasu w nawiasie: „≥4 cm/rok przed skokiem (Tanner I)" staje sie
  // „≥4 cm/rok przed skokiem, Tanner I", bo cale wyrazenie idzie do nawiasu zdania.
  // Zmienia sie wylacznie interpunkcja — slowa karty zostaja.
  function splaszcz(t) {
    return String(t == null ? '' : t).replace(/\s*\(/g, ', ').replace(/\)/g, '');
  }

  // 4. Tempo wzrastania — ocena brana WPROST z karty (velocityAssessment). Ten modul
  //    dopisuje jedynie orzeczenie do werdyktu karty; wartosc i norma sa karty.
  function zdanieTempo(model) {
    var t = ta();
    var v = model && model.velocity;
    if (!v || v.cmPerYear == null) return null;
    var a = t && typeof t.velocityAssessment === 'function' ? t.velocityAssessment(v) : null;
    var okno = v.gapM != null ? ' liczone z ostatnich ' + Math.round(v.gapM) + ' miesięcy obserwacji' : '';
    var para = w.VildaTempoWzrastania?.opisPary?.(v);
    if (para && v.metoda === 'dni') okno = ' (' + para + ')';
    var baza = 'Tempo wzrastania' + okno + ' wynosi ' + fmt(v.cmPerYear, 1) + ' cm/rok';
    if (para && v.metoda === 'wiek') baza += ' (' + para + ')';
    var norma = a && a.note ? ' (' + splaszcz(a.note) + ')' : '';
    var reszta = '';
    if (a && a.cls === 'bad') reszta = ' i znajduje się ' + a.short + norma;
    else if (a && a.cls === 'warn') reszta = ' i wymaga oceny' + norma;
    // „dla wieku" tylko wtedy, gdy norma karty jest z wieku metrykalnego — przy normie wg wieku
    // kostnego albo stadium Tannera „w normie dla wieku (… wg wieku kostnego 9 lat)" przeczylo
    // samo sobie (audyt skladu 2026-09-27). Slowa karty w nawiasie zostaja bez zmian.
    else if (a && a.cls === 'good') reszta = ' i mieści się ' + a.short + (a.note && /wieku kostnego|Tanner/.test(a.note) ? '' : ' dla wieku') + norma;
    // Flaga aboveNormAge dotyczy wieku metrykalnego ALBO kostnego — stad doslowny tekst
    // karty, bez „wiek chłopca", ktore bywaloby nieprawdziwe.
    else if (a && v.aboveNormAge) reszta = ' — ' + a.text;
    else if (a && v.usedLastYear === false) reszta = '; odstęp między pomiarami wykracza poza okno oceny, dlatego tempa nie porównano z normą';
    else if (a && a.text) reszta = '; ' + a.text;
    return {
      id: 'tempo',
      tone: a && a.cls === 'bad' ? 'bad' : (a && a.cls === 'warn' ? 'warn' : 'plain'),
      text: kropka(baza + reszta)
    };
  }

  // 4b. SDS tempa wzrastania — liczby i podpis zrodla bierze karta (hvSdsDlaOpisu), zdanie
  //     sklada ten modul. Bez tego zdania opis milczal o odchyleniu, ktore karta pokazuje
  //     jako kafelek, a podsumowanie jako wiersz (zgloszenie wlasciciela 2026-09-10) — i
  //     mowil „poza oknem automatycznej oceny normy tempa" takze wtedy, gdy norma predkosci
  //     wzrastania istnieje i daje wynik (progi z getVelocityThreshold koncza sie na 10. r.z.,
  //     normy HV-SDS siegaja dalej).
  //
  //     Gdy SDS nie powstal, karta zwraca null i zdania po prostu nie ma. Powod odmowy stoi
  //     w karcie wynikow; w notatce do dokumentacji nic by nie wniosl.
  function zdanieTempoSds(model) {
    var t = ta();
    if (!t || typeof t.hvSdsDlaOpisu !== 'function') return null;
    var v = model && model.velocity;
    if (!v || v.cmPerYear == null) return null;
    var h;
    try { h = t.hvSdsDlaOpisu(v, model); } catch (e) { return null; }
    if (!h || typeof h.sds !== 'number' || !isFinite(h.sds)) return null;
    var txt = 'SDS tempa wzrastania dla wieku i płci wynosi ' + fmtSds1(h.sds)
      + ' (' + h.centylTekst + ' centyl) — wg ' + h.zrodlo;
    if (h.kelly) {
      txt += '; wg czasu pokwitania ' + fmtSds1(h.kelly.sds) + ' (' + h.kelly.podgrupa + ')';
    }
    if (h.kowd) {
      txt += '; w odniesieniu do dzieci z rozpoznanym KOWD tempo leży ' + h.kowd.polozenie;
    }
    return { id: 'tempo-sds', tone: 'plain', text: kropka(txt) };
  }

  // 5. Masa i BMI — zdanie tylko wtedy, gdy jest o czym mowic.
  function zdanieMasa(model) {
    var m = metryka(model, 'bmi');
    if (!m || !m.total || !m.first || !m.last) return null;
    var ostrz = function (x) { return x && (x.t === 'bad' || x.t === 'warn'); };
    // P-WERDYKT rata 6: przy AKTYWNYM kursie leczenia redukcyjnego naglowkiem wiersza w karcie
    // jest chip leczenia (chipNaglowka), a nie faza ani calosc — opis mowi to samo. Zdanie
    // powstaje przy KAZDYM tonie: odpowiedz na leczenie jest w dokumentacji potrzebna takze
    // wtedy, gdy jest dobra. Do audytu skladu 2026-09-27 opis pomijal BMI dziecka w trakcie
    // leczenia, gdy odpowiedz byla dobra, a przy zlej mowil o calym okresie, nie o kursie.
    var tr = m.treatment && m.treatment.verdict && m.treatment.aktywne ? m.treatment : null;
    if (tr) {
      var txtT = 'W okresie leczenia redukcyjnego' + (tr.label ? ' (' + tr.label + ')' : '')
        + ', od pomiaru w wieku ' + wiekDop(tr.a.ageMonths) + ', BMI' + ruchBmi(tr.a, tr.b, 'teraz')
        + ' (ΔbmiSDS ' + fmtSds(tr.dSds) + ')' + konkluzja(tr.verdict.l, 'teraz');
      return {
        id: 'masa',
        tone: tr.verdict.t === 'bad' ? 'bad' : (tr.verdict.t === 'warn' ? 'warn' : 'plain'),
        text: kropka(txtT)
      };
    }
    // P-WERDYKT rata 5: ostatnia faza BMI (jak dla wzrostu); zdanie tylko przy ostrzeżeniu w nagłówku
    // ALBO we wcześniejszym okresie (żeby historia przyrostu nie znikała z opisu).
    var f = fazaNaglowka(m);
    var v = f ? f.verdict : m.total;
    var w = f && f.wczesniej && f.wczesniej.verdict ? f.wczesniej : null;
    if (!ostrz(v) && !(w && ostrz(w.verdict))) return null;
    var od = f ? f.a : m.first;
    var dSds = m.last.sd != null && od.sd != null ? m.last.sd - od.sd : null;
    var txt = 'Od pomiaru w wieku ' + wiekDop(od.ageMonths) + ' BMI' + ruchBmi(od, m.last, 'teraz')
      + (dSds != null ? ' (ΔbmiSDS ' + fmtSds(dSds) + ')' : '')
      + konkluzja(v.l, 'teraz');
    if (w) {
      txt = kropka(txt) + ' Wcześniej, ' + zakresWieku(w.a.ageMonths, w.b.ageMonths) + ', BMI'
        + ruchBmi(w.a, w.b, 'wtedy') + ' (ΔbmiSDS ' + fmtSds(w.dSds) + ')' + konkluzja(w.verdict.l, 'wtedy');
    }
    var ton = ostrz(v) ? v.t : w.verdict.t;
    return {
      id: 'masa',
      tone: ton === 'bad' ? 'bad' : 'warn',
      text: kropka(txt)
    };
  }

  // 6. Potencjal genetyczny — sam opis liczbowy, BEZ oceny: progu „ponizej potencjalu"
  //    aplikacja nie ma, a wymyslanie go tutaj byloby zmiana kliniczna (AGENTS.md §3).
  //    MPH jest nazywany potencjalem, nie „wzrostem docelowym": to srodek rozkladu, nie
  //    prognoza — obok „Prognozowany wzrost ostateczny" czytalby sie jak druga prognoza
  //    z inna liczba (uwaga wlasciciela 2026-09-07). Dlatego zawsze z przedzialem.
  function zdaniePotencjal(model, extra) {
    var mat = num(extra.motherHeight), ojc = num(extra.fatherHeight);
    var mph = num(extra.mph);
    var mpSds = num(extra.mphSds != null ? extra.mphSds : (model.context && model.context.mpSds));
    if (mat == null && ojc == null && mph == null) return null;
    var czesci = [];
    if (mat != null) czesci.push('matki wynosi ' + fmt(mat, 0) + ' cm');
    if (ojc != null) czesci.push((mat != null ? 'ojca ' : 'ojca wynosi ') + fmt(ojc, 0) + ' cm');
    var txt = czesci.length ? 'Wzrost ' + czesci.join(', ') : '';
    if (mph != null) {
      var pol = num(extra.mphHalfWidthCm);
      if (pol == null || pol <= 0) pol = MPH_POLSZEROKOSC_CM;
      var w2 = ['±' + fmt(pol, 1) + ' cm'];
      if (mpSds != null) w2.push('mpSDS ' + fmtSds(mpSds));
      txt += (txt ? '; potencjał genetyczny wzrostu (MPH) oceniono na ' : 'Potencjał genetyczny wzrostu (MPH) oceniono na ')
        + fmt(mph, 0) + ' cm (' + w2.join(', ') + ')';
    }
    txt = kropka(txt);
    var h = metryka(model, 'height');
    if (mpSds != null && h && h.last && h.last.sd != null) {
      var d = h.last.sd - mpSds;
      var dAbs = fmtSdsAbs(d);
      // „0,0 SD powyżej potencjału" to zdanie bez tresci — po zaokragleniu roznica znika, wiec
      // opis mowi wprost, ze wzrost odpowiada potencjalowi (audyt skladu 2026-09-27).
      txt += dAbs === '0,0'
        ? ' Aktualny wzrost dziecka odpowiada potencjałowi genetycznemu.'
        : ' Aktualny wzrost dziecka znajduje się ' + dAbs + ' SD '
          + (d < 0 ? 'poniżej' : 'powyżej') + ' potencjału genetycznego.';
    }
    return txt.trim() ? { id: 'potencjal', tone: 'plain', text: txt.trim() } : null;
  }

  // 7. Wiek kostny — różnica wyłącznie wobec potwierdzonego wieku oznaczenia.
  function zdanieWiekKostny(model, extra) {
    var ba = num(extra.boneAgeYears);
    if (ba == null || ba <= 0) return null;
    var h = metryka(model, 'height');
    var teraz = h && h.last ? h.last.ageMonths : null;
    var przy = num(extra.boneAgeAtAgeMonths);
    if (przy == null) {
      // Wiek kostny oznaczony N mies. temu porownuje sie z wiekiem metrykalnym Z CHWILI
      // oznaczenia. Do audytu skladu 2026-09-27 porownywano go z dzisiejszym wiekiem, wiec
      // „opoznienie" roslo z kazdym miesiacem od badania. Brak czasu badania nie oznacza „teraz”.
      var temu = num(extra.boneAgeMonthsAgo);
      przy = teraz != null && temu != null && temu >= 0 ? teraz - temu : null;
    }
    if (przy == null) return {
      id: 'wiekKostny', tone: 'plain',
      text: kropka('Wiek kostny oceniono na ' + trwanie(Math.round(ba * 12)) + '; czas oznaczenia nieznany')
    };
    var dawny = teraz != null && Math.round(teraz - przy) >= 1;
    var baM = Math.round(ba * 12);
    var roznica = baM - przy;
    var orzeczenie = dawny ? 'był on' : 'jest on';
    var opis;
    if (Math.abs(roznica) < 3) opis = orzeczenie + ' zgodny z wiekiem metrykalnym';
    else opis = orzeczenie + ' ' + (roznica < 0 ? 'opóźniony' : 'przyspieszony') + ' o ' + trwanie(Math.abs(roznica));
    return {
      id: 'wiekKostny',
      tone: 'plain',
      text: kropka('Wiek kostny oceniono na ' + trwanie(baM) + ' przy wieku metrykalnym '
        + wiekDop(przy) + (extra.boneAgeDateAssumed ? ' (daty badania nie zapisano)' : '') + '; ' + opis)
    };
  }

  // 8. Dojrzewanie — werdykt opoznionego dojrzewania pochodzi z karty. „Po ukończeniu
  //    14. roku życia" jest tu poprawne: to dokladnie 14. urodziny, bez dwuznacznosci.
  function zapisaneCechy(model) {
    var ctx = model && model.context, raw = ctx && ctx.assessmentContext;
    var reader = w.VildaPubertyAssessment;
    if (!raw || !reader || typeof reader.readUser !== 'function') return null;
    // Re-read the typed object at the presentation boundary. Never relabel an
    // unspecified legacy number from the patient's sex or another observation.
    var read = raw.status === 'ready' ? reader.readUser({ pubertyAssessment: raw.assessment }) : raw;
    if (read.status === 'absent' && read.legacy) {
      var roman = ['', 'I', 'II', 'III', 'IV', 'V'][read.legacy.stage];
      return roman ? 'Zapisano Tanner ' + roman + ' — rodzaj cechy nieokreślony.' : null;
    }
    if (read.status !== 'ready') return null;
    var now = model.points && model.points.length ? num(model.points[model.points.length - 1].ageMonths) : null;
    var parts = ['G', 'Th', 'P'].map(function (axis) {
      var observation = read.assessment.observations[axis];
      if (!observation) return null;
      var details = [];
      if (observation.observedAtISO) details.push('ocena ' + observation.observedAtISO);
      if (observation.ageMonths != null) details.push('w wieku ' + wiekDop(observation.ageMonths));
      if (now != null && observation.ageMonths != null && observation.ageMonths < now) details.push('wcześniejsza ocena');
      if (!observation.observedAtISO && observation.ageMonths == null) details.push('czas oceny nieznany');
      // A new edit may change the assessment's top-level sex while retaining
      // other axes. Their own source sex, including explicit null, takes priority.
      var sourceSex = Object.prototype.hasOwnProperty.call(observation, 'sex')
        ? observation.sex : read.assessment.sex;
      if (sourceSex && model.sex && sourceSex !== model.sex) {
        details.push('zapis dla ' + (sourceSex === 'M' ? 'płci męskiej' : 'płci żeńskiej'));
      } else if (sourceSex == null) details.push('płeć źródłowej oceny nieznana');
      return axis + observation.stage + (details.length ? ' (' + details.join('; ') + ')' : '');
    }).filter(Boolean);
    if (!parts.length) return null;
    return kropka('Ocena pokwitania: ' + parts.join(', '));
  }

  function zdanieDojrzewanie(model) {
    var ctx = model && model.context;
    var o = osoba(model && model.sex);
    var typed = zapisaneCechy(model);
    if (model && model.delayedPuberty) {
      var lim = model.sex === 'M' ? '14' : '13';
      var wiek = model.points && model.points.length
        ? model.points[model.points.length - 1].ageMonths : null;
      var stageName = ctx && (ctx.tannerKind === 'G' || ctx.tannerKind === 'Th')
        ? ctx.tannerKind + '1' : 'Tanner I';
      return {
        id: 'dojrzewanie',
        tone: 'warn',
        text: kropka((wiek != null ? 'W wieku ' + wiekDop(wiek) + ' ' + o.kto : duza(o.kto))
          + ' ma zapisaną ocenę ' + stageName + ', co po ukończeniu '
          + lim + '. roku życia odpowiada obrazowi opóźnionego dojrzewania')
          + (typed ? ' ' + typed : '')
      };
    }
    if (typed) return { id: 'dojrzewanie', tone: 'plain', text: typed };
    if (ctx && ctx.assessmentContext) return null;
    if (ctx && ctx.tannerStage != null) {
      var rzym = ['', 'I', 'II', 'III', 'IV', 'V'][ctx.tannerStage] || String(ctx.tannerStage);
      return { id: 'dojrzewanie', tone: 'plain', text: 'Dojrzewanie płciowe oceniono na stadium Tanner ' + rzym + '.' };
    }
    return null;
  }

  // 9. Prognoza wzrostu ostatecznego — wartosci i wiarygodnosc liczone przez karte
  //    zaawansowana; tutaj wylacznie zlozenie zdania.
  function zdaniePrognoza(extra) {
    var lista = Array.isArray(extra.predictions) ? extra.predictions.filter(function (p) {
      return p && num(p.cm) != null;
    }) : [];
    if (!lista.length) return null;
    var opisy = lista.map(function (p) {
      var w2 = [];
      if (num(p.errorHalfWidthCm) != null) w2.push('±' + fmt(num(p.errorHalfWidthCm), 1) + ' cm');
      if (p.reliabilityLabel) w2.push('wiarygodność ' + p.reliabilityLabel);
      return fmt(num(p.cm), 0) + ' cm' + (p.label ? ' metodą ' + p.label : '')
        + (w2.length ? ' (' + w2.join(', ') + ')' : '');
    });
    var txt;
    if (opisy.length === 1) {
      txt = 'Prognozowany wzrost ostateczny wynosi ' + opisy[0];
    } else {
      txt = 'Prognozowany wzrost ostateczny wynosi '
        + opisy.slice(0, -1).join(', ') + ' oraz ' + opisy[opisy.length - 1];
      if (extra.predictionAgreement) txt += '; zgodność metod jest ' + extra.predictionAgreement;
    }
    return { id: 'prognoza', tone: 'plain', text: kropka(txt) };
  }

  // 9b. Jak prognoza zmieniala sie w czasie. Zdanie powstaje TYLKO wtedy, gdy zmiana
  //     przekracza wlasny przedzial bledu metody — czyli gdy sama metoda nie tlumaczy
  //     tej roznicy. Model liczy vilda_prediction_drift.js; tutaj wylacznie redakcja.
  //     Ton celowo neutralny: modul nie orzeka o istotnosci, wiec opis tez nie moze —
  //     sygnalem jest samo pojawienie sie zdania.
  //     Druga ocena nie zawsze jest z ostatniego pomiaru: po starszym badaniu prognozy już się nie liczy, więc zdanie podaje
  //     wtedy jej wiek. Bez niego druga liczba wyglądałaby na dzisiejszą prognozę.
  function zdaniePrognozaDryf(extra, model) {
    var d = extra && extra.predictionDrift;
    if (!d || !d.exceedsOwnInterval || d.deltaCm == null) return null;
    var teraz = model && model.points && model.points.length ? num(model.points[model.points.length - 1].ageMonths) : null;
    var kiedy = num(d.last.ageMonths) != null && teraz != null && Math.round(teraz) !== Math.round(d.last.ageMonths)
      ? ' w wieku ' + wiekDop(d.last.ageMonths) : '';
    var kierunek = d.deltaCm < 0 ? 'obniżyła się' : 'podwyższyła się';
    var miara = d.yardstickCm != null
      ? ' — więcej niż półszerokość przedziału ' + (Math.round(d.coverage) || 90)
        + '% tej metody (±' + fmt(d.yardstickCm, 1) + ' cm)'
      : '';
    return {
      id: 'prognozaDryf',
      tone: 'plain',
      text: kropka('Prognoza wzrostu ostatecznego metodą ' + d.method + ' ' + kierunek
        + ' o ' + fmt(Math.abs(d.deltaCm), 1) + ' cm w porównaniu z oceną w wieku '
        + wiekDop(d.first.ageMonths) + ' (' + fmt(d.first.cm, 0) + ' cm → '
        + fmt(d.last.cm, 0) + ' cm' + kiedy + ')' + miara)
    };
  }

  // 10. Zastrzezenia do danych — ZAWSZE na koncu i nigdy pomijane, gdy jest co powiedziec.
  //     Brak danych nie moze wygladac jak norma. Kazde zastrzezenie to osobne zdanie.
  //     Okno oceny tempa NIE jest tu powtarzane — mowi o nim samo zdanie o tempie
  //     (uwaga wlasciciela 2026-09-07: powtorzenie nic nie wnosilo).
  function zdanieZastrzezenia(model, extra) {
    var uwagi = [];
    var odKiedy = num(extra.lastMeasuredMonthsAgo);
    if (odKiedy != null && odKiedy >= STARY_POMIAR_M) {
      uwagi.push('Ostatni pomiar wykonano ' + miesTemu(odKiedy) + '.');
    }
    var ctx = model && model.context;
    if (ctx && ctx.tannerStale) {
      uwagi.push('Zapisane stadium Tannera jest nieaktualne i zostało pominięte w ocenie.');
    }
    var ba = num(extra.boneAgeYears);
    var baOd = num(extra.boneAgeMonthsAgo);
    if (ba != null && baOd != null && baOd > STARY_WIEK_KOSTNY_M) {
      uwagi.push('Wiek kostny oznaczono ' + miesTemu(baOd) + ', dlatego pominięto go w ocenie.');
    }
    if (!uwagi.length) return null;
    return { id: 'zastrzezenia', tone: 'plain', text: uwagi.join(' ') };
  }

  // ── Zlozenie ────────────────────────────────────────────────────────────────

  function compose(model, extra) {
    if (!model) return null;
    var e = extra && typeof extra === 'object' ? extra : {};
    var zdania = [
      zdanieStan(model, e),
      zdanieCatchUp(e),
      zdaniePrzebieg(model),
      zdanieOdcinek(model),
      zdanieTempo(model),
      zdanieTempoSds(model),
      zdanieMasa(model),
      zdaniePotencjal(model, e),
      zdanieWiekKostny(model, e),
      zdanieDojrzewanie(model),
      zdaniePrognoza(e),
      zdaniePrognozaDryf(e, model),
      zdanieZastrzezenia(model, e)
    ].filter(Boolean);
    if (!zdania.length) return null;
    return {
      version: VERSION,
      analysisVersion: model.version || null,
      sentences: zdania,
      text: zdania.map(function (z) { return z.text; }).join(' ')
    };
  }

  function describe(input) {
    var t = ta();
    if (!t || typeof t.analyze !== 'function' || !input) return null;
    var model = t.analyze(input);
    if (!model) return null;
    return compose(model, input.narrative || input);
  }

  w.VildaPatientNarrative = {
    version: VERSION,
    describe: describe,
    compose: compose,
    // Udostepnione testom i przyszlemu UI: jak opis wprowadza etykiete karty do zdania.
    konkluzja: konkluzja,
    formatAge: wiekDop,
    formatAgeWithWeeks: wiekDopTyg,
    formatDuration: trwanie,
    formatSds: fmtSds
  };
})(typeof window !== 'undefined' ? window : globalThis);
