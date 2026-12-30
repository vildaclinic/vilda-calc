/* vilda_otylosc_leki_dane.js — leki stosowane w leczeniu otyłości jako dane (VildaOtyloscLekiDane): klucz, nazwa,
 * substancja, częstość podawania, najniższy wiek ze wskazania i tabela dawek czterech leków.
 *
 * P-OTYLOSC-LEKI-DANE (plan docs/OTYLOSC_DO_KARTY_PLAN.md, etap 3, kroki 2a i 2b; decyzja właściciela DO10
 * z 2026-12-16). Tabela przeniesiona 1:1 z katalogu leków w obesity_therapy.js (stan `audyt` dd949d73c), bez zmiany
 * żadnej liczby ani słowa. To jedyne miejsce z tabelą dawek: obesity_therapy.js buduje z niej „Zalecenia” i listę leków
 * monitora w DocPro. Treść zamraża tests/unit/otylosc-leki-dane.test.mjs. Zmiana dawki, wieku albo częstości to zmiana
 * kliniczna (AGENTS.md § 3); dawki i wiek powtarzają też niektóre zdania w obesity_therapy.js.
 *
 * Pola leku:
 * - klucz — klucz preparatu, ten sam co drugKey w obesity_response_criteria.js;
 * - nazwa — etykieta na liście leków, taka jak zapisywana we wpisach leczenia;
 * - substancja, substancjaNazwa — klucz i nazwa substancji czynnej;
 * - czestosc — częstość podawania; Mysimba „wg titracji” (wg ChPL raz na dobę w 1. tygodniu, potem dwa razy na dobę);
 * - wiekMinLata — najniższy wiek ze wskazania w kontroli masy ciała, pełne lata;
 * - dawki — wiersze tabeli zwiększania dawki: etykieta okresu, dawka, uwaga;
 * - zrodlo — dokument, z którym porównano wiek, częstość i dawki.
 *
 * Czego tu nie ma: uwag kwalifikacyjnych z progami masy i BMI, reguły pominiętej dawki i tekstów „Zaleceń”
 * (obesity_therapy.js) oraz kryteriów odpowiedzi na leczenie (obesity_response_criteria.js).
 * Tabela podaje zwykły schemat z ChPL. Nie zna wyjątków: u chorych na nerki lub wątrobę maksimum Mysimby to 2, a nie
 * 4 tabletki na dobę. Wyjątki i różnice wobec ChPL: docs/OTYLOSC_DO_KARTY_PLAN.md, „Ustalenia z porównania z ChPL”.
 *
 * Źródło. Charakterystyki produktów leczniczych zatwierdzone w Unii Europejskiej, wersja polska ze strony EMA. Pkt 10
 * („data zatwierdzenia tekstu”) jest w nich pusty, więc wersję wyznacza data dokumentu na stronie EMA i data pobrania
 * (DO10). Pole `sha256` to początek sumy kontrolnej pobranego pliku. Porównanie: docs/clinical/ALGORITHMS.md,
 * P-OTYLOSC-LEKI-DANE. Zgodność z ChPL nie nadaje tabeli statusu „zwalidowana klinicznie”.
 *
 * Ładuje go docpro.html, bezpośrednio przed obesity_therapy.js, i każda strona z Kartą pacjenta, bezpośrednio przed
 * vilda_cykle_leczenia.js (lista leków i dawek w oknie „Włączenie leczenia”). Przy ładowaniu niczego nie czyta i nie zapisuje.
 * Wszystko jest zamrożone.
 */
(function (w) {
  'use strict';
  if (!w) return;

  var POPULACJA = 'Unia Europejska — wskazania i dawkowanie z ChPL (EMA)';
  var POBRANO = '2026-12-23';

  function chpl(produkt, dataDokumentu, punkty, plik, sha256) {
    return Object.freeze({
      dokument: produkt + ' — ChPL (EMA, „Product information”, Aneks I)',
      dataDokumentu: dataDokumentu,
      pobrano: POBRANO,
      punkty: punkty,
      url: 'https://www.ema.europa.eu/pl/documents/product-information/' + plik + '-epar-product-information_pl.pdf',
      sha256: sha256
    });
  }

  function lek(dane) {
    dane.dawki = Object.freeze(dane.dawki.map(function (wiersz) {
      return Object.freeze({ etykieta: wiersz[0], dawka: wiersz[1], uwaga: wiersz[2] });
    }));
    return Object.freeze(dane);
  }

  var LEKI = Object.freeze([
    lek({
      klucz: 'wegovy',
      nazwa: 'Wegovy (semaglutyd) – s.c. 1×/tydz.',
      substancja: 'semaglutide',
      substancjaNazwa: 'Semaglutyd (agonista receptora GLP‑1)',
      czestosc: '1×/tydz.',
      wiekMinLata: 12,
      dawki: [
        ['Tyg. 1–4', '0,25 mg', 'dawka początkowa'],
        ['Tyg. 5–8', '0,5 mg', ''],
        ['Tyg. 9–12', '1,0 mg', ''],
        ['Tyg. 13–16', '1,7 mg', ''],
        ['Tyg. 17+', '2,4 mg', 'dawka podtrzymująca'],
        ['Opcjonalnie', '7,2 mg', 'tylko dorośli z wyjściowym BMI ≥30 kg/m², po co najmniej 4 tyg. stosowania dawki 2,4 mg']
      ],
      zrodlo: chpl('Wegovy', '26.10.2026', '4.1 i 4.2 (roztwór do wstrzykiwań)', 'wegovy', 'dc0cd95ae66bc6a3')
    }),
    lek({
      klucz: 'saxenda',
      nazwa: 'Saxenda (liraglutyd) – s.c. 1×/dobę',
      substancja: 'liraglutide',
      substancjaNazwa: 'Liraglutyd (agonista receptora GLP‑1)',
      czestosc: '1×/dobę',
      wiekMinLata: 6,
      dawki: [
        ['Tydz. 1', '0,6 mg / dobę', 'dawka początkowa'],
        ['Tydz. 2', '1,2 mg / dobę', ''],
        ['Tydz. 3', '1,8 mg / dobę', ''],
        ['Tydz. 4', '2,4 mg / dobę', ''],
        ['Tydz. 5+', '3,0 mg / dobę', 'dawka podtrzymująca']
      ],
      zrodlo: chpl('Saxenda', '31.07.2025', '4.1 i 4.2', 'saxenda', 'd700a92c3e546ebd')
    }),
    lek({
      klucz: 'mysimba',
      nazwa: 'Mysimba (naltrekson/bupropion) – p.o.',
      substancja: 'naltrexone_bupropion',
      substancjaNazwa: 'Naltrekson + bupropion',
      czestosc: 'wg titracji',
      wiekMinLata: 18,
      dawki: [
        ['Tydz. 1', '1 tabl. rano', ''],
        ['Tydz. 2', '1 tabl. rano + 1 tabl. wieczorem', ''],
        ['Tydz. 3', '2 tabl. rano + 1 tabl. wieczorem', ''],
        ['Tydz. 4+', '2 tabl. rano + 2 tabl. wieczorem', 'maks. 4 tabl./dobę']
      ],
      zrodlo: chpl('Mysimba', '07.10.2026', '4.1 i 4.2', 'mysimba', '5eb3ba68613ff7b1')
    }),
    lek({
      klucz: 'mounjaro',
      nazwa: 'Mounjaro (tirzepatyd) – s.c. 1×/tydz.',
      substancja: 'tirzepatide',
      substancjaNazwa: 'Tirzepatyd (agonista receptorów GIP/GLP‑1)',
      czestosc: '1×/tydz.',
      wiekMinLata: 18,
      dawki: [
        ['Tyg. 1–4', '2,5 mg', 'dawka początkowa'],
        ['Tyg. 5–8', '5 mg', ''],
        ['Dalej (w razie potrzeby)', '+2,5 mg co ≥4 tyg.', 'zwiększanie nie częściej niż co 4 tygodnie'],
        ['Podtrzymująco', '5, 10 lub 15 mg', 'maks. 15 mg 1×/tydz.']
      ],
      zrodlo: chpl('Mounjaro', '16.12.2026', '4.1 i 4.2 (kontrola masy ciała)', 'mounjaro', '50ce2053f212a5bb')
    })
  ]);

  w.VildaOtyloscLekiDane = Object.freeze({
    wersja: 1,
    populacja: POPULACJA,
    leki: LEKI
  });
})(typeof window !== 'undefined' ? window : null);
