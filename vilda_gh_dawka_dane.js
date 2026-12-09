/* vilda_gh_dawka_dane.js — kroki i limity jednego wstrzyknięcia preparatów GH (dawka podawana).
 *
 * P-GH-DAWKA-PODAWANA (2026-10-05). Decyzje właściciela: główną dawką jest dawka podawana — mg/dobę dla
 * Omnitrope i Genotropin, mg/tydzień dla Ngenla; zaokrąglanie do najbliższego kroku wstrzykiwacza zostaje
 * automatyczne (D2); kroki Omnitrope zostają jak w kodzie karty, bez źródła w ChPL („zostaw kroki z kodu”);
 * karta podpowiada Ngenla 60 mg (D6); dawkę Ngenla ponad limit jednego wstrzyknięcia dzielimy na równe
 * części w krokach wstrzykiwacza.
 *
 * DLACZEGO OSOBNY PLIK. AGENTS.md §3 i docs/ARCHITECTURE.md („Kierunek: wielopopulacyjność”): dane jako dane,
 * nie stałe w zminifikowanym silniku karty GH/IGF-1 (gh_igf_therapy.js). Silnik (vilda_gh_dawka.js) czyta
 * wyłącznie ten plik i niesie w wyniku źródło (dokument, punkt, wersja).
 *
 * CO TU JEST. Dla każdej pozycji listy „Preparat” karty z hormonem wzrostu (nazwy dokładnie jak w karcie):
 * - grupa — preparaty tej samej substancji i schematu, między którymi karta może podpowiedzieć zmianę;
 * - schemat — 'dobowy' (Omnitrope, Genotropin), 'tygodniowy' (Ngenla) albo 'naPodanie' (Increlex: dawka jednego
 *   podania, `podaniaNaDobe` razy na dobę);
 * - krokMg — krok nastawy dawki we wstrzykiwaczu (mg); Increlex — krok dawki na podanie (strzykawka U-100);
 * - minMg, maksMg — najmniejsza i największa dawka jednego wstrzyknięcia (mg), jeżeli źródło je podaje;
 * - uwagaPodzialu — co źródło mówi o dawce w kilku wstrzyknięciach (tylko Ngenla);
 * - krokJednostka — czemu odpowiada krok (Increlex: 1 jednostka strzykawki U-100);
 * - startMgKgNaPodanie, maksMgKgNaPodanie — dawka początkowa i największa na podanie (mg/kg; tylko Increlex);
 * - zrodlo — klucz do ZRODLA (dla Increlex `zrodloKroku` osobno: krok to strzykawka, nie ChPL).
 * - dawkaZalecanaMgKgTydzien — dawka Ngenla proponowana przez kartę (mg/kg/tydzień; tylko Ngenla) i jej źródło
 *   `zrodloDawkiZalecanej`. P-GH-DO-KARTY etap 2 krok 3 (dawki): przeniesiona 1:1 ze stałej 0.66 w karcie;
 *   źródło medyczne do uzupełnienia przez właściciela. Dawka początkowa IGF-1 karty (dawniej stała 0,08 mg/kg/d)
 *   to startMgKgNaPodanie × podaniaNaDobe Increlex (0,04 × 2 — ta sama liczba co do bitu).
 *
 * P-GH-INCRELEX-PODANIE (2026-10-05, decyzje właściciela D5 i po makiecie): Increlex — dawka na podanie,
 * 2× na dobę; domyślnie dawka początkowa 0,04 mg/kg na podanie; krok 0,1 mg = 1 jednostka strzykawki
 * insulinowej U-100 (roztwór 10 mg/ml); gdy po zaokrągleniu dawka przekracza 0,12 mg/kg na podanie, zaokrąglamy
 * w dół (ChPL Increlex 4.2: dawek większych niż 0,12 mg/kg 2× na dobę nie należy przekraczać).
 *
 * CZEGO TU NIE MA (świadomie). Omnitrope 15 mg — decyzja właściciela 2026-10-05: nie dodajemy. Ilości leku na
 * odpowietrzenie (priming).
 */
(function (w) {
  'use strict';

  var WERSJA = '3';

  var ZRODLA = {
    OMNITROPE_KOD: {
      id: 'OMNITROPE_KOD',
      nazwa: 'Krok z dotychczasowego kodu karty GH/IGF-1 (gh_igf_therapy.js)',
      punkt: 'brak — ChPL Omnitrope nie podaje kroku wstrzykiwacza',
      wersja: 'decyzja właściciela 2026-10-05: „zostaw kroki z kodu”; sprawdzono ChPL Omnitrope (EMA, PDF z 26.06.2025)',
      cytat: '',
      krotko: 'krok z kodu karty, bez źródła w ChPL'
    },
    GENOTROPIN_GOQUICK: {
      id: 'GENOTROPIN_GOQUICK',
      nazwa: 'Ulotka Genotropin 5,3 mg i 12 mg — instrukcja wstrzykiwacza GoQuick (URPL)',
      punkt: '„Informacje o wstrzykiwaczu GoQuick”',
      wersja: 'data ostatniej aktualizacji ulotki: 11/2025',
      cytat: 'Za jego pomocą można podawać lek Genotropin 5,3 w zakresie dawek od 0,1 mg do 1,5 mg. Każde kliknięcie '
        + 'czarnego pierścienia zmienia dawkę o 0,05 mg. […] Za jego pomocą można podawać lek Genotropin 12 w zakresie '
        + 'dawek od 0,3 mg do 4,5 mg. Każde kliknięcie czarnego pierścienia zmienia dawkę o 0,15 mg.',
      krotko: 'ulotka Genotropin'
    },
    NGENLA: {
      id: 'NGENLA',
      nazwa: 'SmPC Ngenla 24 mg i 60 mg (EMA, wersja angielska)',
      punkt: '4.2 „Posology and method of administration”',
      wersja: 'informacja o produkcie EMA, PDF z 16.01.2026; punkt 10 bez daty',
      cytat: 'The pre-filled pen delivers doses from 0.2 mg to 12 mg of somatrogon in increments of 0.2 mg […]. '
        + 'The pre-filled pen delivers doses from 0.5 mg to 30 mg of somatrogon in increments of 0.5 mg […]. '
        + 'If more than one injection is required to deliver a complete dose, each injection should be administered '
        + 'at a different injection site to prevent lipoatrophy.',
      krotko: 'ChPL Ngenla, pkt 4.2'
    },
    INCRELEX: {
      id: 'INCRELEX',
      nazwa: 'SmPC Increlex 10 mg/ml (EMA, wersja angielska)',
      punkt: '4.2 „Posology and method of administration”',
      wersja: 'informacja o produkcie EMA, PDF z 26.03.2026; punkt 10 bez daty',
      cytat: 'The recommended starting dose of mecasermin is 0.04 mg/kg of body weight twice daily by subcutaneous '
        + 'injection. […] the dose may be raised in increments of 0.04 mg/kg to the maximum dose of 0.12 mg/kg given '
        + 'twice daily. Doses greater than 0.12 mg/kg twice daily should not be exceeded as this may increase the risk '
        + 'of neoplasia […].',
      krotko: 'ChPL Increlex, pkt 4.2'
    },
    NGENLA_DAWKA_KOD: {
      id: 'NGENLA_DAWKA_KOD',
      nazwa: 'Dawka zalecana Ngenla z dotychczasowego kodu karty GH/IGF-1 (gh_igf_therapy.js)',
      punkt: 'brak — źródło medyczne do uzupełnienia przez właściciela (P-GH-DO-KARTY, D8)',
      wersja: 'przeniesione 1:1 z kodu karty, audyt cff40b0 (2026-12-02)',
      cytat: '',
      krotko: 'kod karty GH'
    },
    INCRELEX_U100: {
      id: 'INCRELEX_U100',
      nazwa: 'Strzykawka insulinowa U-100 do roztworu Increlex 10 mg/ml: 1 jednostka = 0,01 ml = 0,1 mg',
      punkt: 'brak — ChPL Increlex (6.6) wymaga strzykawki o objętości pozwalającej dokładnie pobrać dawkę',
      wersja: 'decyzja właściciela D5, 2026-10-05: zostaje krok 0,1 mg, dawka na podanie',
      cytat: '',
      krotko: 'strzykawka U-100'
    }
  };

  var NGENLA_PODZIAL = 'każde w inne miejsce, aby zapobiec lipoatrofii';

  var PREPARATY = {
    'Omnitrope 5 mg': { grupa: 'Omnitrope', schemat: 'dobowy', krokMg: 0.05, minMg: null, maksMg: null, uwagaPodzialu: null, zrodlo: 'OMNITROPE_KOD' },
    'Omnitrope 10 mg': { grupa: 'Omnitrope', schemat: 'dobowy', krokMg: 0.1, minMg: null, maksMg: null, uwagaPodzialu: null, zrodlo: 'OMNITROPE_KOD' },
    'Genotropin 5,3 mg': { grupa: 'Genotropin', schemat: 'dobowy', krokMg: 0.05, minMg: 0.1, maksMg: 1.5, uwagaPodzialu: null, zrodlo: 'GENOTROPIN_GOQUICK' },
    'Genotropin 12 mg': { grupa: 'Genotropin', schemat: 'dobowy', krokMg: 0.15, minMg: 0.3, maksMg: 4.5, uwagaPodzialu: null, zrodlo: 'GENOTROPIN_GOQUICK' },
    'Ngenla 24 mg': { grupa: 'Ngenla', schemat: 'tygodniowy', krokMg: 0.2, minMg: 0.2, maksMg: 12, uwagaPodzialu: NGENLA_PODZIAL, zrodlo: 'NGENLA',
      dawkaZalecanaMgKgTydzien: 0.66, zrodloDawkiZalecanej: 'NGENLA_DAWKA_KOD' },
    'Ngenla 60 mg': { grupa: 'Ngenla', schemat: 'tygodniowy', krokMg: 0.5, minMg: 0.5, maksMg: 30, uwagaPodzialu: NGENLA_PODZIAL, zrodlo: 'NGENLA',
      dawkaZalecanaMgKgTydzien: 0.66, zrodloDawkiZalecanej: 'NGENLA_DAWKA_KOD' },
    'Increlex 40 mg': {
      grupa: 'Increlex', schemat: 'naPodanie', podaniaNaDobe: 2, krokMg: 0.1, minMg: null, maksMg: null, uwagaPodzialu: null,
      krokJednostka: '1 j. strzykawki U-100', startMgKgNaPodanie: 0.04, maksMgKgNaPodanie: 0.12,
      zrodlo: 'INCRELEX', zrodloKroku: 'INCRELEX_U100'
    }
  };

  function zamroz(o) {
    Object.keys(o).forEach(function (k) {
      if (o[k] && typeof o[k] === 'object') zamroz(o[k]);
    });
    return Object.freeze(o);
  }

  w.VildaGhDawkaDane = zamroz({
    WERSJA: WERSJA,
    ZRODLA: ZRODLA,
    PREPARATY: PREPARATY
  });
})(typeof window !== 'undefined' ? window : globalThis);

/* VildaGhZalecenia — teksty zaleceń i notatek karty GH/IGF-1 (P-GH-DO-KARTY, etap 2, krok 3: teksty; 2026-12-02).
 *
 * Sekcja dopisana do tego pliku decyzją właściciela (wariant A, 2026-12-02): to istniejący plik ładowany przed kartą na
 * docpro.html i index.html, więc moduł nie dodaje nowego wpisu w pamięci offline (budżet PWA, D10). Przy etapie 3
 * przechodzi razem z kalkulatorem do paczki interfejsu wizyt.
 *
 * CO TU JEST. Zdania zaleceń kopiowanych przyciskami „kliknij i skopiuj” (somatotropina codziennie, Ngenla,
 * Increlex) i notatki pod polem dawki — przeniesione 1:1 z gh_igf_therapy.js (funkcje buildGhRecommendation,
 * buildGhManualRecommendation, buildSomatrogonRecommendation, buildSomatrogonManualRecommendation, buildIgf1Lines
 * i applyDefaults). Funkcje są czyste: dostają gotowe, sformatowane liczby i teksty (karta nadal liczy dawki,
 * liczbę sztuk, daty kontroli i odmienia liczebniki), zwracają tekst. Siatka kalkulatora
 * (tests/e2e/gh-kalkulator-siatka.spec.mjs) zamraża każdy tekst co do znaku.
 *
 * Liczby w notatkach (dawka zalecana Ngenla, dawka początkowa i największa Increlex na podanie) karta bierze z danych
 * powyżej (PREPARATY), więc tekst nie rozjedzie się z danymi. Krok zwiększania dawki Increlex („co 0,04 mg/kg”)
 * zostaje w tekście: to osobna wielkość z ChPL, której dane nie zapisują.
 */
(function (w) {
  'use strict';
  if (!w) return;

  var NBSP = ' ';

  function numeruj(linie) {
    return linie.map(function (l, i) { return (i + 1) + '. ' + l; }).join('\n');
  }

  // Somatotropina codziennie (Omnitrope, Genotropin). a: marka, dawkaNaDobe, mgKgDobe, mgKgTydzien, dni, ampulki
  // (już odmienione, np. „3 wkłady”), mgPreparatu (np. „10 mg”), miesiace (odmienione), data.
  function somatotropina(a) {
    return numeruj([
      a.marka + ' - ' + a.dawkaNaDobe + ' mg na dobę w codziennych wstrzyknięciach podskórnych.',
      'Aktualna dawka hormonu wzrostu to ' + a.mgKgDobe + ' mg/kg/d (' + a.mgKgTydzien + ' mg/kg/tydz)',
      'Wydano lek na ' + a.dni + ' dni (' + a.ampulki + ' preparatu ' + a.marka + ' a ' + a.mgPreparatu + ')',
      'Kontrola za ' + a.miesiace + ' w dniu ' + a.data
    ]);
  }

  // Ngenla (somatrogon) raz w tygodniu. a: marka, dawkaNaTydzien, liniePodzialu (0 lub 1 linia z modułu dawki),
  // mgKgTydzien (null, gdy lekarz nie zmienił dawki zalecanej), dni, wstrzykiwacze (odmienione), mgPreparatu,
  // miesiace, data.
  function ngenla(a) {
    var linie = [a.marka + ' - ' + a.dawkaNaTydzien + ' mg raz na tydzień. Preparat podaje się podskórnie, tego samego '
      + 'dnia każdego tygodnia, o dowolnej porze dnia.'];
    (a.liniePodzialu || []).forEach(function (l) { linie.push(l); });
    if (a.mgKgTydzien != null) linie.push('Aktualna dawka hormonu wzrostu to ' + a.mgKgTydzien + ' mg/kg/tydzień,');
    linie.push('Wydano lek na ' + a.dni + ' dni (wydano ' + a.wstrzykiwacze + ' preparatu ' + a.marka + ' ' + a.mgPreparatu + ')');
    linie.push('Kontrola za ' + a.miesiace + ' w dniu ' + a.data);
    linie.push('Pominięta dawka: przyjmuj lek zawsze tego samego dnia tygodnia. Jeśli zapomnisz o dawce, podaj ją jak '
      + 'najszybciej w ciągu 3' + NBSP + 'dni, a potem wróć do swojego cotygodniowego schematu. Jeśli minęły ponad'
      + NBSP + '3' + NBSP + 'dni, pominiętej dawki nie podawaj i zaczekaj na wcześniej ustalony dzień.');
    linie.push('Zmiana dnia dawkowania: w razie potrzeby możesz zmienić dzień podawania, ale zadbaj, aby między dwiema '
      + 'kolejnymi dawkami było przynajmniej 3' + NBSP + 'dni przerwy. Po wybraniu nowego dnia kontynuuj podawanie raz '
      + 'w tygodniu.');
    return numeruj(linie);
  }

  // Increlex (mekasermina) 2× na dobę. a: naPodanie (mg), jednostki (strzykawki U-100), mgKgDobe, mgKgPodanie, dni,
  // fiolki (odmienione), miesiace, data.
  function increlex(a) {
    return numeruj([
      'Increlex (mekasermina) - 2 × ' + a.naPodanie + ' mg na dobę w iniekcjach podskórnych (' + a.jednostki
        + ' j. strzykawki insulinowej U-100 na podanie; 1 j. = 0,1 mg).',
      'Aktualna dawka to ' + a.mgKgDobe + ' mg/kg/d (' + a.mgKgPodanie + ' mg/kg na podanie).',
      'Podawać krótko przed lub po posiłku/przekąsce; przy każdej iniekcji zmieniać miejsce wkłucia.',
      'Objawy niedocukrzenia (hipoglikemii) u dziecka: bladość, zlewne poty, drżenie, osłabienie, uczucie głodu, '
        + 'rozdrażnienie lub senność, kołatanie serca, ból lub zawroty głowy; w cięższych przypadkach splątanie, '
        + 'drgawki, utrata przytomności.',
      'W razie niedocukrzenia, gdy dziecko jest przytomne, proszę niezwłocznie podać mu cukier (np. sok, glukozę). '
        + 'Dziecko powinno zawsze mieć przy sobie coś słodkiego (np. w szkole). W przypadku ciężkiego niedocukrzenia '
        + '(utrata przytomności, drgawki) należy podać glukagon i wezwać pomoc.',
      'Wydano lek na ' + a.dni + ' dni (' + a.fiolki + ' Increlex 40 mg / 4 ml).',
      'Kontrola za ' + a.miesiace + ' w dniu ' + a.data
    ]);
  }

  // Notatki pod polem dawki (HTML zaufany: tylko liczby sformatowane przez kartę i stałe znaczniki).
  function notatkaNgenla(dawkaMgKgTydzien) {
    return 'Somatrogon (Ngenla): zalecana dawka <strong>' + dawkaMgKgTydzien + '&nbsp;mg/kg/tydz</strong>.';
  }
  function notatkaIncrelex(startMgKg, maksMgKg) {
    return 'IGF‑1 (mekasermina): dawka początkowa <strong>' + startMgKg + '&nbsp;mg/kg</strong> na podanie, '
      + '<strong>2× na dobę</strong>; zwiększanie co 0,04&nbsp;mg/kg do <strong>' + maksMgKg + '&nbsp;mg/kg</strong> '
      + 'na podanie — nie więcej (ChPL Increlex, pkt 4.2).';
  }

  w.VildaGhZalecenia = Object.freeze({
    wersja: 1,
    somatotropina: somatotropina,
    ngenla: ngenla,
    increlex: increlex,
    notatkaNgenla: notatkaNgenla,
    notatkaIncrelex: notatkaIncrelex
  });
})(typeof window !== 'undefined' ? window : globalThis);

/* VildaGhDaty — kalendarz dni wolnych i reguły proponowanej daty kontroli karty GH/IGF-1 (P-GH-DO-KARTY, etap 2,
 * krok 3: daty kontroli; 2026-12-02).
 *
 * Sekcja dopisana do tego pliku jak VildaGhZalecenia (wariant A, decyzja właściciela 2026-12-02): bez nowego wpisu
 * w pamięci offline. Przeniesione 1:1 z gh_igf_therapy.js (easterDate, getPolishHolidays, isWeekend, isHoliday,
 * isWorkingDay, addDays, startOfDay, findGhControlDate, findSomatrogonDates, findFirstInjectionStartForManual i trzy
 * kopie pętli „najbliższy dzień roboczy”). Różnica wyłącznie w budowie: „dziś” jest argumentem (karta podaje new Date()),
 * więc reguły da się sprawdzić dla każdego dnia. Wynik każdego dnia 2020–2040 porównuje z kodem sprzed zmiany
 * tests/unit/gh-daty-kontroli.test.mjs; całą kartę — siatka kalkulatora (81 przypadków dat).
 *
 * Ręcznie ustalona data kontroli (pole „Ustalona data kontroli”) zostaje w karcie bez zmian (uwaga właściciela
 * 2026-12-02: rozbudowa przy pracach nad Terminarzem). Terminarz ma własną kopię kalendarza — ujednolicenie osobno.
 */
(function (w) {
  'use strict';
  if (!w) return;

  // Dni ustawowo wolne od pracy w Polsce, które mogą wypaść w dzień powszedni. Niedziela Wielkanocna i Zielone Świątki
  // wypadają zawsze w niedzielę, więc reguła weekendu już je obejmuje (dotychczasowy kod też ich nie wymieniał).
  var KALENDARZ = Object.freeze({
    zrodlo: 'Ustawa z dnia 18 stycznia 1951 r. o dniach wolnych od pracy, z późniejszymi zmianami; Wigilia (24 grudnia) '
      + 'wolna od 2025 r. — według dotychczasowego kodu karty („przepisy weszły w życie 1 lutego 2025 r.”). Dokładny '
      + 'publikator zmiany do potwierdzenia przez właściciela.',
    // miesiac: 0 = styczeń (jak w Date); odRoku: pierwszy rok, w którym dzień jest wolny.
    stale: Object.freeze([
      Object.freeze({ miesiac: 0, dzien: 1, nazwa: 'Nowy Rok' }),
      Object.freeze({ miesiac: 0, dzien: 6, nazwa: 'Święto Trzech Króli' }),
      Object.freeze({ miesiac: 4, dzien: 1, nazwa: 'Święto Pracy' }),
      Object.freeze({ miesiac: 4, dzien: 3, nazwa: 'Święto Konstytucji 3 Maja' }),
      Object.freeze({ miesiac: 7, dzien: 15, nazwa: 'Wniebowzięcie NMP' }),
      Object.freeze({ miesiac: 10, dzien: 1, nazwa: 'Wszystkich Świętych' }),
      Object.freeze({ miesiac: 10, dzien: 11, nazwa: 'Narodowe Święto Niepodległości' }),
      Object.freeze({ miesiac: 11, dzien: 25, nazwa: 'Boże Narodzenie (pierwszy dzień)' }),
      Object.freeze({ miesiac: 11, dzien: 26, nazwa: 'Boże Narodzenie (drugi dzień)' }),
      Object.freeze({ miesiac: 11, dzien: 24, nazwa: 'Wigilia Bożego Narodzenia', odRoku: 2025 })
    ]),
    // Święta ruchome: dni od Niedzieli Wielkanocnej (algorytm Meeusa/Jonesa/Butchera, kalendarz gregoriański).
    ruchome: Object.freeze([
      Object.freeze({ dniOdWielkanocy: 1, nazwa: 'Poniedziałek Wielkanocny' }),
      Object.freeze({ dniOdWielkanocy: 60, nazwa: 'Boże Ciało' })
    ])
  });

  // Reguła Ngenla: badania kontrolne 4 dni po ostatniej iniekcji — dzień iniekcji liczony jako 0 (iniekcja
  // w poniedziałek → kontrola w piątek); interfejs karty nazywa to „4. dobą po iniekcji”. Źródło medyczne do
  // uzupełnienia przez właściciela (decyzja 2026-12-02); liczba przeniesiona z dotychczasowego kodu karty.
  var NGENLA = Object.freeze({
    dobaKontroli: 4,
    zrodloDobyKontroli: 'Dotychczasowy kod karty GH/IGF-1 (gh_igf_therapy.js); źródło medyczne do uzupełnienia przez właściciela.'
  });

  var MS_DOBA = 24 * 60 * 60 * 1000;

  function poczatekDnia(d) {
    return new Date(d.getFullYear(), d.getMonth(), d.getDate());
  }
  function dodajDni(d, n) {
    var x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    x.setDate(x.getDate() + n);
    return x;
  }
  function wielkanoc(rok) {
    var a = rok % 19, b = Math.floor(rok / 100), c = rok % 100, d = Math.floor(b / 4), e = b % 4;
    var f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
    var i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
    var miesiac = Math.floor((h + l - 7 * m + 114) / 31);
    var dzien = ((h + l - 7 * m + 114) % 31) + 1;
    return new Date(rok, miesiac - 1, dzien);
  }
  // Lista dni wolnych roku (Date) — ta sama zawartość co dawne getPolishHolidays().
  function swieta(rok) {
    var lista = [];
    KALENDARZ.stale.forEach(function (s) {
      if (s.odRoku == null || rok >= s.odRoku) lista.push(new Date(rok, s.miesiac, s.dzien));
    });
    var w0 = wielkanoc(rok);
    KALENDARZ.ruchome.forEach(function (s) {
      lista.push(new Date(w0.getFullYear(), w0.getMonth(), w0.getDate() + s.dniOdWielkanocy));
    });
    return lista;
  }
  function czyWeekend(d) {
    var dzien = d.getDay();
    return dzien === 0 || dzien === 6;
  }
  function czySwieto(d) {
    return swieta(d.getFullYear()).some(function (s) { return s.getDate() === d.getDate() && s.getMonth() === d.getMonth(); });
  }
  function czyRoboczy(d) {
    return !czyWeekend(d) && !czySwieto(d);
  }
  // Najbliższy dzień roboczy w promieniu 7 dni; przy remisie wcześniejszy. Bez takiego dnia — ta sama data.
  function najblizszyRoboczy(d) {
    if (czyRoboczy(d)) return d;
    for (var i = 1; i <= 7; i++) {
      var wczesniej = dodajDni(d, -i);
      if (czyRoboczy(wczesniej)) return wczesniej;
      var pozniej = dodajDni(d, i);
      if (czyRoboczy(pozniej)) return pozniej;
    }
    return d;
  }

  // Somatotropina codziennie i Increlex: dziś + dni, potem najbliższy dzień roboczy.
  function kontrolaCodzienna(dzis, dni) {
    return najblizszyRoboczy(dodajDni(dzis, dni));
  }

  // Ngenla raz w tygodniu: kontrola (doba kontroli) dni po ostatniej iniekcji, w dzień roboczy; pierwsza iniekcja w ciągu
  // 0–6 dni od dziś. Zwraca { startDate, controlDate } — jak dawne findSomatrogonDates(days).
  function datyNgenla(dzis, dni) {
    var doba = NGENLA.dobaKontroli;
    var today = poczatekDnia(dzis);
    var iniekcje = Math.ceil(dni / 7);
    function startDla(kontrola) {
      return dodajDni(dodajDni(kontrola, -doba), -(iniekcje - 1) * 7);
    }
    var kontrola = najblizszyRoboczy(dodajDni(today, dni + doba));
    var start = startDla(kontrola);
    for (var proba = 0; proba < 14; proba++) {
      var roznica = Math.round((start - today) / MS_DOBA);
      if (roznica >= 0 && roznica <= 6) return { startDate: start, controlDate: kontrola };
      kontrola = najblizszyRoboczy(dodajDni(kontrola, roznica < 0 ? 7 : -7));
      start = startDla(kontrola);
    }
    for (var off = 0; off <= 6; off++) {
      var probnyStart = dodajDni(today, off);
      var kandydat = dodajDni(dodajDni(probnyStart, (iniekcje - 1) * 7), doba);
      if (czyRoboczy(kandydat)) return { startDate: probnyStart, controlDate: kandydat };
    }
    // Ścieżka rezerwowa (pętla powyżej i ten return) przeniesiona 1:1; przy obecnym kalendarzu (najdłuższy ciąg dni
    // wolnych ≤ 5 — test własności w tests/unit/gh-daty-kontroli.test.mjs) główna pętla kończy się wcześniej.
    return { startDate: start, controlDate: kontrola };
  }

  // Ngenla, ręcznie ustalona data kontroli: pierwsza iniekcja w ciągu 7 dni od dziś tak, by ostatnia wypadła
  // (doba kontroli) dni przed kontrolą — jak dawne findFirstInjectionStartForManual(ctrlDate).
  function startNgenlaDlaUstalonejKontroli(dzis, kontrola) {
    var today = poczatekDnia(dzis);
    var roznica = Math.round((dodajDni(kontrola, -NGENLA.dobaKontroli) - today) / MS_DOBA);
    return dodajDni(today, ((roznica % 7) + 7) % 7);
  }

  w.VildaGhDaty = Object.freeze({
    wersja: 1,
    KALENDARZ: KALENDARZ,
    NGENLA: NGENLA,
    poczatekDnia: poczatekDnia,
    dodajDni: dodajDni,
    wielkanoc: wielkanoc,
    swieta: swieta,
    czyWeekend: czyWeekend,
    czySwieto: czySwieto,
    czyRoboczy: czyRoboczy,
    najblizszyRoboczy: najblizszyRoboczy,
    kontrolaCodzienna: kontrolaCodzienna,
    datyNgenla: datyNgenla,
    startNgenlaDlaUstalonejKontroli: startNgenlaDlaUstalonejKontroli
  });
})(typeof window !== 'undefined' ? window : globalThis);

/* VildaGhTerminarz — notatka wizyty kontrolnej karty GH/IGF-1 w Terminarzu (P-GH-DO-KARTY, etap 2, krok 3: notatka
 * do Terminarza; 2026-12-02).
 *
 * Sekcja dopisana do tego pliku jak VildaGhZalecenia i VildaGhDaty (wariant A, decyzja właściciela 2026-12-02): bez
 * nowego wpisu w pamięci offline. Przeniesione 1:1 z gh_igf_therapy.js (zgodność punktu od 2026-12-09 sprawdza też masę
 * i dawkę w mg/d — P-GH-KONTROLA-DOWIAZANIE): _tzFmtNum, _tzPointMatchesCard,
 * _tzVisitFromPoint, _tzVisitFromCard, _tzPerDoseParts, _tzDoseText, _tzDoseLine i składanie wpisu z _tzSaveVisit.
 * Funkcje są czyste: dostają dane wizyty (z punktu leczenia albo z karty) i zwracają tekst lub obiekt wpisu.
 * W karcie zostają: zapis (VildaVault.savePatientNote — sejf sam dzieli wpis na pola jawne i szyfrowane), okno
 * „Dodaj wizytę kontrolną”, odczyt stanu karty z pól, wybór ostatniego punktu wg wieku (ghOstatniPunktWgWieku)
 * i reguła „czy dość danych do zapisu” (czyta imię z formularza).
 *
 * Dane wizyty `v` (jak dawniej w karcie): program, programLabel, drug, mgKgDay (liczba dawki w jednostce doseUnit —
 * mg/kg/d albo mg/kg/tydz), mgDay (mg/d), weight, height, ageMonths, ghPointId, pointType ('start', 'end',
 * 'continue' albo null), doseUnit.
 *
 * fmtNaPodanie — formatowanie liczby z VildaGhDawka (fmt), gdy preparat ma schemat „na podanie” (Increlex: dawka jako
 * 2 × dawka na podanie); dla pozostałych preparatów null. Karta podaje je według danych preparatu (isPerDoseDrug).
 *
 * Wynik — tytuł, treść, dawka, jawne pola — porównuje z kodem sprzed zmiany tests/unit/gh-notatka-terminarza.test.mjs;
 * okno i cały wpis z prawdziwego DocPro — tests/e2e/gh-notatka-terminarza.spec.mjs (wzorzec sprzed zmiany).
 */
(function (w) {
  'use strict';
  if (!w) return;

  // Stałe wpisu. Tytuł Increlex / programu IGF-1: P-GH-INCRELEX-TYTUL (polecenie właściciela 2026-10-05) — tytuł to
  // tekst dla lekarza, nic go nie dopasowuje. Domyślna długość wizyty: 20 min (pole „Godzina i długość” w oknie).
  var WPIS = Object.freeze({
    kategoria: 'treatment',
    dlugoscMin: 20,
    tytulGh: 'Leczenie rhGH',
    tytulIgf: 'Leczenie IGF-1 (mekasermina)',
    naglowek: 'Kontrola leczenia hormonem wzrostu / IGF-1.'
  });

  // Liczba z przecinkiem i stałą liczbą miejsc; brak liczby — kreska.
  function liczba(n, dec) { if (n == null || !isFinite(n)) return '—'; try { return Number(n).toFixed(dec).replace('.', ','); } catch (_) { return '—'; } }

  // Zgodność punktu z bieżącą kartą = preparat + dawka + program (decyzja: po tych trzech).
  // Dawkę porównujemy w JEDNOSTCE punktu: leki tygodniowe (Ngenla / mg/kg/tydz) zestawiamy
  // z mgKgWeek karty, dzienne z mgKgDay. Wcześniej zawsze brano mgKgDay, przez co punkty
  // Ngenla (dawka tygodniowa) nigdy nie pasowały → tworzyły się duplikaty.
  // P-GH-KONTROLA-DOWIAZANIE (decyzja właściciela 2026-12-09, pytanie 13, makieta P1–P3): punkt pasuje tylko, gdy
  // zgadza się też masa (do 0,1 kg) i dawka w mg/d (do 0,01 mg) — inaczej wizyta przy tej samej dawce na kg dostawała
  // mg/d i pomiar starego punktu (np. 1,1 mg/d przy 38 kg zamiast 1,4 mg/d przy 47,6 kg z karty). Dawka punktu w mg/d:
  // doseAbs (Ngenla: tygodniowa / 7), a bez niego dose × masa (tygodniowa: dose / 7 × masa), jak dobowa monitora.
  // Punkt bez masy nie pasuje. Ta sama funkcja służy oknu w Karcie i w DocPro.
  function punktZgodnyZKarta(pt, st) {
    if (!pt || !st) return false;
    if (String(pt.drug || '') !== String(st.drug || '')) return false;
    if (String(pt.program || '') !== String(st.program || '')) return false;
    var weekly = !!(pt.doseUnit && /tydz/.test(pt.doseUnit));
    var d1 = (typeof pt.dose === 'number') ? pt.dose : NaN;
    var d2 = weekly ? st.mgKgWeek : st.mgKgDay;
    d2 = (typeof d2 === 'number') ? d2 : NaN;
    if (!((isFinite(d1) && isFinite(d2)) ? d1.toFixed(3) === d2.toFixed(3) : false)) return false;
    var w1 = (typeof pt.weight === 'number') ? pt.weight : NaN, w2 = (typeof st.weight === 'number') ? st.weight : NaN;
    if (!(isFinite(w1) && isFinite(w2) && w1.toFixed(1) === w2.toFixed(1))) return false;
    var m1 = (typeof pt.doseAbs === 'number' && isFinite(pt.doseAbs)) ? pt.doseAbs : (weekly ? d1 / 7 * w1 : d1 * w1);
    var m2 = (typeof st.mgDay === 'number') ? st.mgDay : NaN;
    return isFinite(m1) && isFinite(m2) && m1.toFixed(2) === m2.toFixed(2);
  }

  // Dane wizyty z punktu leczenia (wizyta linkuje punkt przez ghPointId). programy — tabela programów karty
  // (etykieta programu).
  function wizytaZPunktu(pt, programy) {
    var prog = pt.program || '';
    var t = Math.round((pt.ageYears || 0) * 12 + (pt.ageMonths || 0));
    return {
      program: prog, programLabel: (programy[prog] && programy[prog].label) || prog,
      drug: pt.drug || '', mgKgDay: (typeof pt.dose === 'number') ? pt.dose : null,
      mgDay: (typeof pt.doseAbs === 'number') ? pt.doseAbs : null,
      weight: (typeof pt.weight === 'number') ? pt.weight : null,
      height: (typeof pt.height === 'number') ? pt.height : null,
      ageMonths: (t > 0 && t < 1000) ? t : null,
      ghPointId: pt.id || null, pointType: pt.type || null, doseUnit: pt.doseUnit || 'mg/kg/d'
    };
  }

  // Dane wizyty z bieżącej karty, bez punktu (pointType = createType, ghPointId = null).
  function wizytaZKarty(st, createType) {
    var weekly = !!(st.drug && /^Ngenla/.test(st.drug));
    var du = weekly ? 'mg/kg/tydz' : 'mg/kg/d';
    var doseNum = weekly ? st.mgKgWeek : st.mgKgDay; // liczba dawki zgodna z jednostką
    return { program: st.program, programLabel: st.programLabel, drug: st.drug, mgKgDay: doseNum, mgDay: st.mgDay, weight: st.weight, height: st.height, ageMonths: st.ageMonths, ghPointId: null, pointType: createType, doseUnit: du };
  }

  // Increlex jako 2 × dawka na podanie i mg/kg na podanie.
  function czesciNaPodanie(v, fmtNaPodanie) {
    return (fmtNaPodanie && v.mgDay != null && v.mgKgDay != null)
      ? ['2 × ' + fmtNaPodanie(v.mgDay / 2) + ' mg na dobę', fmtNaPodanie(v.mgKgDay / 2) + ' mg/kg na podanie']
      : null;
  }

  // Dawka w treści wpisu, w jednostce wizyty (Ngenla — mg/tydz i mg/kg/tydz).
  function tekstDawki(v, fmtNaPodanie) {
    var perDose = czesciNaPodanie(v, fmtNaPodanie);
    if (perDose) return perDose[0] + ' (' + perDose[1] + ')';
    if (/tydz/.test(v.doseUnit || '')) {
      return (v.mgDay != null)
        ? liczba(v.mgDay * 7, 1) + ' mg/tydz (' + liczba(v.mgKgDay, 3) + ' mg/kg/tydz)'
        : liczba(v.mgKgDay, 3) + ' mg/kg/tydz';
    }
    return liczba(v.mgKgDay, 3) + ' mg/kg/d' + (v.mgDay != null ? (' (' + liczba(v.mgDay, 2) + ' mg/d)') : '');
  }

  // Dawka w oknie „Dodaj wizytę kontrolną”.
  function liniaDawki(v, fmtNaPodanie) {
    var perDose = czesciNaPodanie(v, fmtNaPodanie);
    if (perDose) return perDose[0] + ' · ' + perDose[1];
    if (/tydz/.test(v.doseUnit || '')) {
      return (v.mgDay != null ? liczba(v.mgDay * 7, 1) + ' mg/tydz · ' : '') + liczba(v.mgKgDay, 3) + ' mg/kg/tydz';
    }
    return liczba(v.mgKgDay, 3) + ' ' + (v.doseUnit || 'mg/kg/d') + (v.mgDay != null ? (' · ' + liczba(v.mgDay, 2) + ' mg/d') : '');
  }

  // Pole medication wpisu: tylko liczba dawki z jednostką i częstością, BEZ nazwy preparatu. Sejf (sanitizeMedication)
  // wymaga `action` (start/change/stop) — z typu punktu GH; domyślnie 'change' (dawka w toku przy kontroli).
  function lek(v) {
    var medAction = (v.pointType === 'start') ? 'start' : (v.pointType === 'end') ? 'stop' : 'change';
    var du = v.doseUnit || 'mg/kg/d';
    return (v.mgKgDay != null) ? { action: medAction, doseNum: Number(v.mgKgDay), doseUnit: du, freq: (/tydz/.test(du) ? 'tydzień' : 'dzień') } : null;
  }

  function tytul(v) {
    return (/^Increlex/.test(String(v.drug || '')) || v.program === 'IGF-1') ? WPIS.tytulIgf : WPIS.tytulGh;
  }

  // Treść wpisu: preparat, program, dawka w mg, masa, wzrost.
  function tresc(v, fmtNaPodanie) {
    var lines = [WPIS.naglowek];
    if (v.drug) lines.push('Preparat: ' + v.drug + '.');
    if (v.programLabel) lines.push('Program: ' + v.programLabel + '.');
    if (v.mgKgDay != null || v.mgDay != null) lines.push('Dawka: ' + tekstDawki(v, fmtNaPodanie) + '.');
    if (v.weight != null) lines.push('Masa: ' + liczba(v.weight, 1) + ' kg.');
    if (v.height != null) lines.push('Wzrost: ' + liczba(v.height, 1) + ' cm.');
    return lines.join('\n');
  }

  // Wpis dla VildaVault.savePatientNote — te same pola i ta sama kolejność co dawniej w karcie. ghPointId jako pole
  // jawne (zapytywalny link do punktu GH), wiek-kotwica jako linkedAgeMonths.
  function wpis(patientId, dueDateISO, dueTime, durationMin, v, fmtNaPodanie) {
    var medication = lek(v);
    var payload = {
      patientId: patientId,
      category: WPIS.kategoria,
      title: tytul(v),
      body: tresc(v, fmtNaPodanie),
      dueDateISO: dueDateISO,
      durationMin: (durationMin != null ? durationMin : WPIS.dlugoscMin)
    };
    if (dueTime) payload.dueTime = dueTime;
    if (medication) payload.medication = medication;
    if (v.ageMonths != null) payload.linkedAgeMonths = v.ageMonths;
    if (v.ghPointId) payload.ghPointId = String(v.ghPointId);
    return payload;
  }

  w.VildaGhTerminarz = Object.freeze({
    wersja: 1,
    WPIS: WPIS,
    liczba: liczba,
    punktZgodnyZKarta: punktZgodnyZKarta,
    wizytaZPunktu: wizytaZPunktu,
    wizytaZKarty: wizytaZKarty,
    tekstDawki: tekstDawki,
    liniaDawki: liniaDawki,
    lek: lek,
    tytul: tytul,
    tresc: tresc,
    wpis: wpis
  });
})(typeof window !== 'undefined' ? window : globalThis);
