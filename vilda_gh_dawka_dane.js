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
