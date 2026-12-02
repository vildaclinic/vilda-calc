/* vilda_gh_programy_dane.js — programy leczenia GH/IGF-1 (VildaGhProgramyDane): kolejność, etykiety, preparaty,
 * preparat domyślny, zakres dawki i dawka domyślna programu; od wersji 4 także dawki odniesienia Karty pacjenta
 * (osobna tabela dawkiOdniesienia).
 *
 * P-GH-PUNKT-Z-WIERSZA (D8, 2026-10-07). Wersja 1: lista programów w kolejności i z etykietami pola „Program”
 * karty leczenia GH/IGF-1 oraz preparaty, które monitor punktów terapii podaje w formularzu punktu wstecznego dla
 * danego programu. Panel „punkt leczenia GH z wiersza karty zaawansowanej” (vilda_gh_punkt_z_wiersza.js) bierze
 * stąd listy wyboru. Źródło: dotychczasowy kod karty (gh_igf_therapy.js) i monitora (gh_therapy_monitor.js) —
 * stan na `audyt` d8da7c0.
 *
 * P-GH-DO-KARTY, etap 2, krok 3 — tabela programów (2026-12-01, decyzja właściciela D8). Wersja 2 dopisuje
 * dane, które dotąd były stałymi kalkulatora dawki (gh_igf_therapy.js: PROGRAMS, DEFAULT_DRUG_BY_PROGRAM,
 * PROGRAM_ORDER). Przeniesione 1:1, bez zmiany żadnej liczby; kalkulator buduje z nich swoją tabelę
 * (programyKalkulatora) i liczy dokładnie jak przed zmianą — pilnuje tego siatka kalkulatora
 * (tests/e2e/gh-kalkulator-siatka.spec.mjs, wzorzec bez zmian) i tests/unit/gh-programy-dane.test.mjs.
 * Pola programu:
 * - kod, etykieta, preparaty — jak w wersji 1;
 * - preparatDomyslny — preparat wybierany po zmianie programu (dawne DEFAULT_DRUG_BY_PROGRAM);
 * - zakresGhMgKgTydzien — zakres dawki somatotropiny [min, max] w mg/kg/tydzień (dawne ghWeekRange; karta pokazuje
 *   go w mg/kg/dobę po podzieleniu przez 7); null dla IGF-1;
 * - dawkaDomyslnaGhMgKgDobe — dawka somatotropiny proponowana przez kartę, mg/kg/dobę (dawne defaultDaily; SGA
 *   zapisana jak w kodzie jako 0,25/7, żeby liczba była ta sama co do bitu); null dla IGF-1;
 * - zakresIgfMgKgDobe — zakres dawki mekaserminy [min, max] w mg/kg/dobę (dawne igfDailyRange); null dla GH;
 * - jmNaMg — przelicznik j.m. na 1 mg, którym karta pokazuje dawkę w IU/kg/tydzień (wersja 3, etap 2 krok 3 —
 *   przeliczenia jednostek; dawniej stała 3 w karcie dla każdego programu poza IGF-1, także przy Ngenli); null
 *   dla IGF-1 (karta nie pokazuje wtedy IU).
 * zrodloKliniczne — ŹRÓDŁO MEDYCZNE DO UZUPEŁNIENIA PRZEZ WŁAŚCICIELA (D8). Liczby pochodzą z dotychczasowego kodu
 * karty, który nie zapisał źródła. Agent nie nadaje im statusu „zwalidowane klinicznie”. Ta tabela jest osobna od
 * dawek odniesienia (dawkiOdniesienia niżej, czyta je gh_therapy_segments.js) i pasma w vilda_auth_ui.js (D12: różnice
 * SNP do decyzji klinicznej właściciela, tabel nie scalamy).
 *
 * P-GH-DO-KARTY, etap 2, krok 3 — dawki odniesienia (2026-12-02, decyzje właściciela: osobna tabela w tym pliku,
 * własne liczby Ngenli i IGF-1). Wersja 4 dopisuje dawkiOdniesienia — 100% w „% dawki zalecanej” Karty pacjenta
 * (gh_therapy_segments.js: ghRecommendedDose, ghDosePercent), przeniesione 1:1 ze stałych tamtego pliku:
 * - programyMgKgDobe — dawka odniesienia programu somatotropiny, mg/kg/dobę (SGA zapisana jako 0,25/7 — ta sama liczba
 *   co do bitu co literał .03571428571428571 w dawnym gh_therapy_segments.js). To INNA tabela niż dawkaDomyslnaGhMgKgDobe kalkulatora — dla SNP 0,034 wobec 0,025 (D12, odłożone:
 *   która jest wzorcem i jakie ma źródło — decyzja kliniczna właściciela; tabel nie scalamy);
 * - ngenlaMgKgTydzien — Ngenla i każdy punkt w jednostce tygodniowej, mg/kg/tydzień (ta sama liczba co dawka zalecana
 *   Ngenli kalkulatora w vilda_gh_dawka_dane.js, ale trzymana osobno — decyzja właściciela);
 * - igf1MgKgDobe — program IGF-1 i Increlex, mg/kg/dobę: największa dawka 0,12 mg/kg na podanie 2× na dobę
 *   (P-GH-INCRELEX-PODANIE; trzymana osobno od danych Increlexu w vilda_gh_dawka_dane.js);
 * - zrodlo, zrodloIgf1, zrodloKliniczne — pochodzenie liczb; zrodloKliniczne programów i Ngenli DO UZUPEŁNIENIA
 *   PRZEZ WŁAŚCICIELA (D12).
 *
 * Moduł przy ładowaniu niczego nie czyta i nie zapisuje. Wszystko jest zamrożone.
 */
(function (w) {
  'use strict';
  if (!w) return;

  var SOMATOTROPINA = Object.freeze([
    'Omnitrope 5 mg', 'Omnitrope 10 mg', 'Genotropin 5,3 mg', 'Genotropin 12 mg', 'Ngenla 24 mg', 'Ngenla 60 mg'
  ]);
  var MEKASERMINA = Object.freeze(['Increlex 40 mg']);

  function zakres(min, max) {
    return Object.freeze([min, max]);
  }

  function program(kod, etykieta, preparaty, dawkowanie) {
    return Object.freeze({
      kod: kod,
      etykieta: etykieta,
      preparaty: preparaty,
      preparatDomyslny: dawkowanie.preparatDomyslny,
      zakresGhMgKgTydzien: dawkowanie.zakresGhMgKgTydzien || null,
      dawkaDomyslnaGhMgKgDobe: dawkowanie.dawkaDomyslnaGhMgKgDobe == null ? null : dawkowanie.dawkaDomyslnaGhMgKgDobe,
      zakresIgfMgKgDobe: dawkowanie.zakresIgfMgKgDobe || null,
      jmNaMg: dawkowanie.jmNaMg == null ? null : dawkowanie.jmNaMg
    });
  }

  // 100% w „% dawki zalecanej” Karty pacjenta (gh_therapy_segments.js). Osobno od dawek domyślnych kalkulatora (D12).
  var DAWKI_ODNIESIENIA = Object.freeze({
    programyMgKgDobe: Object.freeze({ SNP: 0.034, PNN: 0.05, ZT: 0.057, PWS: 0.046, SGA: (0.25 / 7) }),
    ngenlaMgKgTydzien: 0.66,
    igf1MgKgDobe: 0.24,
    zrodlo: 'gh_therapy_segments.js (stałe T, A i N), audyt e3049bc — przeniesione 1:1',
    zrodloIgf1: 'ChPL Increlex, pkt 4.2: dawek większych niż 0,12 mg/kg 2× na dobę nie należy przekraczać (0,12 × 2 = 0,24 mg/kg/d); P-GH-INCRELEX-PODANIE',
    zrodloKliniczne: null
  });

  w.VildaGhProgramyDane = Object.freeze({
    wersja: 4,
    zrodlo: 'gh_igf_therapy.js (pole „Program”: kolejność i etykiety; od wersji 2 także PROGRAMS i DEFAULT_DRUG_BY_PROGRAM, audyt 435ec88) i gh_therapy_monitor.js (preparaty programu) — audyt d8da7c0',
    zrodloKliniczne: null,
    programy: Object.freeze([
      program('SNP', 'SNP (Somatotropinowa niedoczynność przysadki)', SOMATOTROPINA,
        { preparatDomyslny: 'Omnitrope 10 mg', zakresGhMgKgTydzien: zakres(0.10, 0.33), dawkaDomyslnaGhMgKgDobe: 0.025, jmNaMg: 3 }),
      program('ZT', 'Zespół Turnera', SOMATOTROPINA,
        { preparatDomyslny: 'Genotropin 12 mg', zakresGhMgKgTydzien: zakres(0.33, 0.47), dawkaDomyslnaGhMgKgDobe: 0.057, jmNaMg: 3 }),
      program('PWS', 'Zespół PWS', SOMATOTROPINA,
        { preparatDomyslny: 'Genotropin 12 mg', zakresGhMgKgTydzien: zakres(0.18, 0.47), dawkaDomyslnaGhMgKgDobe: 0.046, jmNaMg: 3 }),
      program('SGA', 'SGA', SOMATOTROPINA,
        { preparatDomyslny: 'Omnitrope 10 mg', zakresGhMgKgTydzien: zakres(0.16, 0.43), dawkaDomyslnaGhMgKgDobe: (0.25 / 7), jmNaMg: 3 }),
      program('PNN', 'PNN (Przewlekła niewydolność nerek)', SOMATOTROPINA,
        { preparatDomyslny: 'Omnitrope 10 mg', zakresGhMgKgTydzien: zakres(0.33, 0.37), dawkaDomyslnaGhMgKgDobe: 0.050, jmNaMg: 3 }),
      program('IGF-1', 'IGF‑1 (niedobór IGF‑1 – mekasermina)', MEKASERMINA,
        { preparatDomyslny: 'Increlex 40 mg', zakresIgfMgKgDobe: zakres(0.08, 0.24) })
    ]),
    dawkiOdniesienia: DAWKI_ODNIESIENIA
  });
})(typeof window !== 'undefined' ? window : null);
