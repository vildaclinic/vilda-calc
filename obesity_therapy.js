/* obesity_therapy.js
 * Moduł: Leczenie otyłości (GLP‑1 RA, tirzepatyd, Mysimba) – wersja PL
 * - Wybór substancji czynnej → preparatu; dla znanego wieku lista dzieli leki na zgodne z ChPL i poza ChPL
 *   (wybór poza ChPL wymaga potwierdzenia lekarza)
 * - Automatyczne generowanie schematu dawkowania wg ChPL / SmPC
 * - Sekcje: „Informacje dodatkowe”, „Informacje o dawkowaniu”, „Źródła”, przycisk kopiowania zaleceń
 * - Zakładki „Zalecenia” / „Monitorowanie”, lista leków monitora i podpowiedź leku z notatek pacjenta
 *
 * Nazwy, najniższy wiek, częstość i tabele dawek czterech leków są w vilda_otylosc_leki_dane.js (P-OTYLOSC-LEKI-DANE).
 * Tu zostają teksty „Zaleceń” i uwagi kwalifikacyjne. Niektóre zdania powtarzają wiek albo dawkę — przy zmianie tabeli
 * trzeba je sprawdzić.
 *
 * To jest czytelne źródło (od etapu 3, kroku 2b P-OTYLOSC-DO-KARTY) — zmienia się je wprost, bez minifikacji.
 * Pochodzenie i dowód równoważności: docs/ZRODLA_ARTEFAKTOW.md.
 */

(function () {
  'use strict';

  /* P-CHPL: zdania o ocenie odpowiedzi na leczenie pochodzą WYŁĄCZNIE z obesity_response_criteria.js. Ten plik nie
     trzyma własnych kopii — do 1.1.9 trzymał i dwie warstwy mówiły lekarzowi dwie różne rzeczy o odstawieniu leku
     (liraglutyd: „rozważyć” tu, hardStop tam), a dla tirzepatydu podawał jako „wg ChPL” regułę, której w ChPL nie ma.
     Brak modułu kryteriów = brak zdania, nigdy stara kopia. */

  // Zdanie o ocenie odpowiedzi dla leku i wieku (ramka „Kwalifikacja”) albo null
  function criteriaGroupSentence(drugKey, ageYears) {
    try {
      var criteria = typeof window !== 'undefined' ? window.ObesityResponseCriteria : null;
      return criteria && typeof criteria.zdanieGrupy === 'function' ? criteria.zdanieGrupy(drugKey, ageYears) : null;
    } catch (_) {
      return null;
    }
  }

  // Zdania o ocenie odpowiedzi do tekstu dla pacjenta
  function criteriaPatientSentences(drugKey, ageYears) {
    try {
      var criteria = typeof window !== 'undefined' ? window.ObesityResponseCriteria : null;
      return criteria && typeof criteria.zdaniaPacjentaLeku === 'function' ? criteria.zdaniaPacjentaLeku(drugKey, ageYears) || [] : [];
    } catch (_) {
      return [];
    }
  }

  // Wszystkie zdania o ocenie odpowiedzi dla leku („Informacje dodatkowe”)
  function criteriaDrugSentences(drugKey) {
    try {
      var criteria = typeof window !== 'undefined' ? window.ObesityResponseCriteria : null;
      return criteria && typeof criteria.zdaniaLeku === 'function' ? criteria.zdaniaLeku(drugKey) || [] : [];
    } catch (_) {
      return [];
    }
  }

  /* =========================
   *  Konfiguracja danych (wg ChPL / SmPC)
   * ========================= */
  // Teksty „Zaleceń”. Nazwę, najniższy wiek, częstość i tabelę dawek leku dokłada niżej buildTherapies.
  const THERAPY_TEXTS = {
    semaglutide: {
      key: 'semaglutide',
      product: {
        key: 'wegovy',
        route: 's.c.',
        missedDose: 'Jeśli pominięto dawkę: gdy do następnej dawki pozostało ≥2 dni (≥48 h) – podać jak najszybciej; gdy <2 dni – pominąć i wrócić do stałego dnia podawania. Jeżeli pominięto więcej dawek, należy rozważyć zmniejszenie dawki, którą ponownie rozpocznie się leczenie.',
        info: [
          'Podanie podskórne (brzuch/udo/ramię). Stały dzień tygodnia; można o dowolnej porze, z posiłkiem lub bez.',
          'Zwiększanie dawki co 4 tygodnie.',
          'Dorośli: w razie poważnych objawów ze strony układu pokarmowego można rozważyć opóźnienie zwiększenia dawki lub powrót do poprzedniej dawki do czasu złagodzenia objawów (ChPL, pkt 4.2).',
          'Dawkę 7,2 mg można rozważyć u dorosłych z wyjściowym BMI ≥30 kg/m² po co najmniej 4 tyg. stosowania 2,4 mg; przy braku poprawy klinicznej dotyczącej masy ciała podczas stosowania 7,2 mg dawkę należy zmniejszyć do 2,4 mg. U młodzieży dawki >2,4 mg nie są zalecane (ChPL, pkt 4.2).',
          'Nie stosować równocześnie z innymi agonistami receptora GLP‑1.'
        ],
        sources: [
          { label: 'Wegovy – ChPL (Novo Nordisk Polska) [PDF]', url: 'https://www.novonordisk.pl/content/dam/nncorp/pl/pl/pdfs/products/wegovy-chpl.pdf' },
          { label: 'Wegovy – EMA (EPAR)', url: 'https://www.ema.europa.eu/en/medicines/human/EPAR/wegovy' }
        ]
      },
      eligibility: function (ctx) {
        const msgs = [];
        const { ageYears, weightKg, bmi } = ctx;

        if (ageYears === null) {
          msgs.push('Uzupełnij wiek w sekcji „Dane użytkownika”, aby ocenić kwalifikację wg ChPL.');
          return msgs;
        }

        if (ageYears < 12) {
          msgs.push('Semaglutyd (Wegovy) nie jest zarejestrowany do leczenia otyłości < 12 r.ż. (wg ChPL).');
          return msgs;
        }

        if (ageYears >= 12 && ageYears < 18) {
          msgs.push('Wiek 12–17 lat: wskazanie ChPL dotyczy otyłości u młodzieży z masą ciała >60 kg (dodatkowo wymagane kryteria otyłości wg norm dla wieku/płci).');
          if (Number.isFinite(weightKg) && weightKg !== null && weightKg <= 60) {
            msgs.push('Uwaga: masa ciała ≤60 kg – wg ChPL lek jest wskazany u młodzieży z masą >60 kg.');
          }
          (function (sentence) { if (sentence) msgs.push(sentence); })(criteriaGroupSentence('wegovy', ageYears));
          return msgs;
        }

        // Dorośli
        msgs.push('Dorośli: wskazanie ChPL – BMI ≥30 kg/m² lub BMI ≥27 kg/m² z co najmniej jednym schorzeniem związanym z masą ciała.');
        if (Number.isFinite(bmi)) {
          if (bmi < 27) msgs.push('Uwaga: BMI <27 kg/m² – rozpoczęcie leczenia byłoby poza wskazaniem ChPL. U pacjenta już leczonego liczy się BMI na początku leczenia.');
          else if (bmi < 30) msgs.push('BMI 27–29,9 kg/m² na początku leczenia: wg ChPL wymagane współistniejące schorzenie związane z masą ciała.');
        }
        return msgs;
      }
    },

    liraglutide: {
      key: 'liraglutide',
      product: {
        key: 'saxenda',
        route: 's.c.',
        missedDose: 'Jeśli pominięto dawkę: gdy przypomnienie nastąpi ≤12 h od zwykłej pory – podać; gdy >12 h – pominąć i przyjąć kolejną dawkę następnego dnia o zwykłej porze (bez dawki podwójnej).',
        info: [
          'Podanie podskórne 1×/dobę (brzuch/udo/ramię), o dowolnej porze – niezależnie od posiłków.',
          'Zwiększanie dawki o 0,6 mg w odstępach co najmniej tygodniowych (0,6 mg → 3,0 mg) (ChPL, pkt 4.2).',
          'Dorośli: jeśli przez kolejne dwa tygodnie po zwiększeniu dawki produkt jest źle tolerowany, należy rozważyć zakończenie leczenia (ChPL, pkt 4.2).',
          'Dzieci 6–11 lat i młodzież 12–17 lat: dawkę należy stopniowo zwiększać aż do osiągnięcia dawki 3,0 mg (dawka podtrzymująca) lub do maksymalnej dawki tolerowanej przez pacjenta (ChPL, pkt 4.2).',
          'Nie stosować równocześnie z innymi agonistami receptora GLP‑1.'
        ],
        sources: [
          { label: 'Saxenda – ChPL (Novo Nordisk Polska) [PDF]', url: 'https://www.novonordisk.pl/content/dam/nncorp/pl/pl/pdfs/products/saxenda-chpl.pdf' },
          { label: 'Saxenda – EMA (EPAR)', url: 'https://www.ema.europa.eu/en/medicines/human/EPAR/saxenda' }
        ]
      },
      eligibility: function (ctx) {
        const msgs = [];
        const { ageYears, weightKg, bmi } = ctx;

        if (ageYears === null) {
          msgs.push('Uzupełnij wiek w sekcji „Dane użytkownika”, aby ocenić kwalifikację wg ChPL.');
          return msgs;
        }

        if (ageYears < 6) {
          msgs.push('Liraglutyd (Saxenda) nie jest zarejestrowany do leczenia otyłości < 6 r.ż. (wg ChPL).');
          return msgs;
        }

        if (ageYears >= 6 && ageYears < 12) {
          msgs.push('Dzieci 6–11 lat: wg ChPL – otyłość (wg kryteriów dla wieku/płci) oraz masa ciała ≥45 kg.');
          if (Number.isFinite(weightKg) && weightKg !== null && weightKg < 45) {
            msgs.push('Uwaga: masa ciała <45 kg – wg ChPL lek jest wskazany u dzieci z masą ≥45 kg.');
          }
          (function (sentence) { if (sentence) msgs.push(sentence); })(criteriaGroupSentence('saxenda', ageYears));
          return msgs;
        }

        if (ageYears >= 12 && ageYears < 18) {
          msgs.push('Młodzież 12–17 lat: wg ChPL – otyłość oraz masa ciała >60 kg (wymagane kryteria otyłości wg norm dla wieku/płci).');
          if (Number.isFinite(weightKg) && weightKg !== null && weightKg <= 60) {
            msgs.push('Uwaga: masa ciała ≤60 kg – wg ChPL lek jest wskazany u młodzieży z masą >60 kg.');
          }
          (function (sentence) { if (sentence) msgs.push(sentence); })(criteriaGroupSentence('saxenda', ageYears));
          return msgs;
        }

        // Dorośli
        msgs.push('Dorośli: wskazanie ChPL – BMI ≥30 kg/m² lub BMI ≥27 kg/m² z co najmniej jednym schorzeniem związanym z masą ciała.');
        if (Number.isFinite(bmi)) {
          if (bmi < 27) msgs.push('Uwaga: BMI <27 kg/m² – rozpoczęcie leczenia byłoby poza wskazaniem ChPL. U pacjenta już leczonego liczy się BMI na początku leczenia.');
          else if (bmi < 30) msgs.push('BMI 27–29,9 kg/m² na początku leczenia: wg ChPL wymagane współistniejące schorzenie związane z masą ciała.');
        }
        if (ageYears >= 75) msgs.push('Uwaga: w wieku 75 lat i powyżej nie zaleca się stosowania Saxendy – ograniczone doświadczenie (ChPL, pkt 4.2).');
        (function (sentence) { if (sentence) msgs.push(sentence); })(criteriaGroupSentence('saxenda', ageYears));
        return msgs;
      }
    },

    naltrexone_bupropion: {
      key: 'naltrexone_bupropion',
      product: {
        key: 'mysimba',
        route: 'p.o.',
        missedDose: 'Jeśli pominięto dawkę: pominiętej dawki nie przyjmować, a kolejną dawkę przyjąć o zwykłej porze. Nie należy stosować dawki podwójnej w celu uzupełnienia pominiętej dawki.',
        info: [
          'Tabletki połykać w całości (nie kruszyć/nie dzielić/nie żuć).',
          'W trakcie leczenia przyjmuj lek regularnie, zgodnie ze schematem zwiększania dawki.',
          'Nerki: umiarkowane lub ciężkie zaburzenia czynności – maks. 2 tabl./dobę (ChPL, pkt 4.2); schyłkowa niewydolność – przeciwwskazanie (ChPL, pkt 4.3).',
          'Wątroba (skala Childa-Pugha): lekkie zaburzenia czynności – maks. 2 tabl./dobę; umiarkowane – stosowanie niezalecane (ChPL, pkt 4.2); ciężkie – przeciwwskazanie (ChPL, pkt 4.3).',
          'Schemat przy maks. 2 tabl./dobę: 1. tydzień 1 tabl. rano, od 2. tygodnia 1 rano + 1 wieczorem, bez dalszego zwiększania (ChPL, pkt 4.2).',
          'Wiek powyżej 65 lat: stosować ostrożnie; powyżej 75 lat: stosowanie niezalecane (ChPL, pkt 4.2).',
          'Pozostałe przeciwwskazania: ChPL, pkt 4.3.'
        ],
        sources: [
          { label: 'Mysimba – EMA: Product information (SmPC, Annex I) [PDF]', url: 'https://www.ema.europa.eu/en/documents/product-information/mysimba-epar-product-information_en.pdf' },
          { label: 'URPL – informacje dot. Mysimba (naltrekson/bupropion)', url: 'https://urpl.gov.pl/pl/produkty-lecznicze/mysimba-naltreksonu-hydrochlorideum-bupropionu-hydrochlorideum' }
        ]
      },
      eligibility: function (ctx) {
        const msgs = [];
        const { ageYears, bmi } = ctx;

        if (ageYears === null) {
          msgs.push('Uzupełnij wiek w sekcji „Dane użytkownika”, aby ocenić kwalifikację wg ChPL.');
          return msgs;
        }

        if (ageYears < 18) {
          msgs.push('Mysimba: ChPL — nie należy stosować poniżej 18 lat (pkt 4.2).');
          return msgs;
        }

        msgs.push('Dorośli: wskazanie ChPL – BMI ≥30 kg/m² lub BMI ≥27 kg/m² z co najmniej jednym schorzeniem związanym z masą ciała (np. cukrzyca typu 2, dyslipidemia, kontrolowane NT).');
        if (Number.isFinite(bmi)) {
          if (bmi < 27) msgs.push('Uwaga: BMI <27 kg/m² – rozpoczęcie leczenia byłoby poza wskazaniem ChPL. U pacjenta już leczonego liczy się BMI na początku leczenia.');
          else if (bmi < 30) msgs.push('BMI 27–29,9 kg/m² na początku leczenia: wg ChPL wymagane współistniejące schorzenie związane z masą ciała.');
        }
        msgs.push('Zaburzenia czynności nerek lub wątroby mogą wymagać mniejszej dawki (maks. 2 tabl./dobę) albo wykluczać lek (ChPL, pkt 4.2 i 4.3). „Zalecenia” podają zwykły schemat – wtedy trzeba go zmienić przed wydaniem pacjentowi.');
        // Karta zna tu tylko pełne lata, więc uwaga stoi od ukończonych 75 lat, a zdanie mówi „powyżej 75 lat” jak ChPL.
        if (ageYears >= 75) msgs.push('Uwaga: powyżej 75 lat stosowanie Mysimby jest niezalecane (ChPL, pkt 4.2).');
        (function (sentence) { if (sentence) msgs.push(sentence); })(criteriaGroupSentence('mysimba', ageYears));
        return msgs;
      }
    },

    tirzepatide: {
      key: 'tirzepatide',
      product: {
        key: 'mounjaro',
        route: 's.c.',
        missedDose: 'Jeśli pominięto dawkę: podać jak najszybciej w ciągu 4 dni (96 h) od pominiętej dawki; jeśli minęło >4 dni – pominąć dawkę i podać kolejną w zwykłym dniu. Dzień podawania można zmienić, jeśli odstęp między dawkami wynosi ≥3 dni (72 h).',
        info: [
          'Podanie podskórne w brzuch lub udo; w tylną powierzchnię górnej części ramienia wstrzykuje inna osoba (ChPL, pkt 4.2). Raz na tydzień, o dowolnej porze, z posiłkiem lub bez.',
          'Brak wskazania w kontroli masy ciała poniżej 18 lat (ChPL, pkt 4.1).'
        ],
        sources: [
          { label: 'Mounjaro – EMA: Product information (SmPC, Annex I) [PDF]', url: 'https://www.ema.europa.eu/en/documents/product-information/mounjaro-epar-product-information_en.pdf' },
          { label: 'Mounjaro – EMA (EPAR)', url: 'https://www.ema.europa.eu/en/medicines/human/EPAR/mounjaro' }
        ]
      },
      eligibility: function (ctx) {
        const msgs = [];
        const { ageYears, bmi } = ctx;

        if (ageYears === null) {
          msgs.push('Uzupełnij wiek w sekcji „Dane użytkownika”, aby ocenić kwalifikację wg ChPL.');
          return msgs;
        }

        if (ageYears < 18) {
          msgs.push('Tirzepatyd (Mounjaro) nie jest zarejestrowany do leczenia otyłości < 18 r.ż. (ChPL, pkt 4.1).');
          msgs.push('Poniżej 18 lat ChPL podaje dawkowanie tylko w cukrzycy typu 2, od 10 lat: maks. 10 mg (ostrożnie przy 10 mg u dzieci <60 kg) (ChPL, pkt 4.2).');
          return msgs;
        }

        msgs.push('Dorośli: wskazanie ChPL – BMI ≥30 kg/m² lub BMI ≥27 kg/m² z co najmniej jednym schorzeniem związanym z masą ciała.');
        if (Number.isFinite(bmi)) {
          if (bmi < 27) msgs.push('Uwaga: BMI <27 kg/m² – rozpoczęcie leczenia byłoby poza wskazaniem ChPL. U pacjenta już leczonego liczy się BMI na początku leczenia.');
          else if (bmi < 30) msgs.push('BMI 27–29,9 kg/m² na początku leczenia: wg ChPL wymagane współistniejące schorzenie związane z masą ciała.');
        }
        (function (sentence) { if (sentence) msgs.push(sentence); })(criteriaGroupSentence('mounjaro', ageYears));
        return msgs;
      }
    }
  };

  // Katalog „Zaleceń”: THERAPY_TEXTS połączone z tabelą leków. Brak tabeli albo leku w tabeli = leku nie ma
  // w „Zaleceniach”; zapasowej kopii dawek tu nie ma i nie może być.
  function buildTherapies() {
    const table = window.VildaOtyloscLekiDane;
    const drugs = table ? table.leki : [];
    const therapies = {};
    Object.values(THERAPY_TEXTS).forEach(({ key, product, eligibility }) => {
      const drug = drugs.find((d) => d.klucz === product.key);
      if (!drug) return;
      therapies[key] = {
        key,
        substanceLabel: drug.substancjaNazwa,
        minAge: drug.wiekMinLata,
        products: {
          [product.key]: {
            key: product.key,
            label: drug.nazwa,
            route: product.route,
            frequency: drug.czestosc,
            dosing: {
              escalation: drug.dawki.map((row) => ({ label: row.etykieta, dose: row.dawka, note: row.uwaga })),
              missedDose: product.missedDose
            },
            info: product.info,
            sources: product.sources
          }
        },
        eligibility
      };
    });
    return therapies;
  }

  const OBESITY_THERAPIES = buildTherapies();
  const HAS_THERAPIES = Object.keys(OBESITY_THERAPIES).length > 0;
  const missingDrugs = Object.values(THERAPY_TEXTS).filter(({ key }) => !OBESITY_THERAPIES[key]).map(({ product }) => product.key);
  if (missingDrugs.length && typeof globalThis !== 'undefined' && typeof globalThis.vildaLogSwallowedCatch === 'function') {
    globalThis.vildaLogSwallowedCatch('obesity_therapy.js', new Error('Brak leków w tabeli (vilda_otylosc_leki_dane.js): ' + missingDrugs.join(', ')), { helper: 'buildTherapies' });
  }

  /* =========================
   *  Pomocnicze narzędzia
   * ========================= */
  function $(id) {
    return document.getElementById(id);
  }

  function safeNumber(val) {
    if (val === null || val === undefined) return null;
    const s = String(val).trim();
    if (s === '') return null;
    const n = Number(s.replace(',', '.'));
    return Number.isFinite(n) ? n : null;
  }

  function getUserContext() {
    const ageYears = safeNumber($('age')?.value);
    const weightKg = safeNumber($('weight')?.value);
    const heightCm = safeNumber($('height')?.value);

    let bmi = null;
    if (Number.isFinite(weightKg) && Number.isFinite(heightCm) && heightCm > 0) {
      const h = heightCm / 100;
      bmi = weightKg / (h * h);
    }

    return { ageYears, weightKg, heightCm, bmi };
  }


  function obesityTherapySetTrustedHtml(element, markup, context) {
    if (!element) return false;
    const html = markup == null ? '' : String(markup);
    try {
      if (typeof window !== 'undefined' && window.VildaHtml && typeof window.VildaHtml.setTrustedHtml === 'function') {
        return window.VildaHtml.setTrustedHtml(element, html, { context: context || 'obesityTherapy' });
      }
      element.textContent = html;
      return true;
    } catch (_) {
      if (typeof globalThis !== 'undefined' && typeof globalThis.vildaLogSwallowedCatch === 'function') {
        globalThis.vildaLogSwallowedCatch('obesity_therapy.js', _, { helper: 'obesityTherapySetTrustedHtml', context: context || '' });
      }
      return false;
    }
  }

  function obesityTherapyClearHtml(element) {
    if (!element) return false;
    try {
      if (typeof window !== 'undefined' && window.VildaHtml && typeof window.VildaHtml.clearHtml === 'function') return window.VildaHtml.clearHtml(element);
      element.textContent = '';
      return true;
    } catch (_) {
      if (typeof globalThis !== 'undefined' && typeof globalThis.vildaLogSwallowedCatch === 'function') {
        globalThis.vildaLogSwallowedCatch('obesity_therapy.js', _, { helper: 'obesityTherapyClearHtml' });
      }
      return false;
    }
  }

  // Nieużywane — zostaje dla równoważności z artefaktem (docs/ZRODLA_ARTEFAKTOW.md)
  function formatBmi(bmi) {
    if (!Number.isFinite(bmi)) return null;
    return (Math.round(bmi * 10) / 10).toFixed(1).replace('.', ',');
  }

  function escapeHtml(str) {
    if (typeof window !== 'undefined' && window.VildaHtml && typeof window.VildaHtml.escapeHtml === 'function') {
      return window.VildaHtml.escapeHtml(arguments[0]);
    }
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function setList(listEl, items) {
    if (!listEl) return;
    obesityTherapyClearHtml(listEl);
    (items || []).forEach((it) => {
      const li = document.createElement('li');
      li.textContent = it;
      listEl.appendChild(li);
    });
  }

  function setSources(listEl, sources) {
    if (!listEl) return;
    obesityTherapyClearHtml(listEl);
    (sources || []).forEach((s) => {
      const li = document.createElement('li');
      const a = document.createElement('a');
      a.href = s.url;
      a.target = '_blank';
      a.rel = 'noopener';
      a.textContent = s.label;
      li.appendChild(a);
      listEl.appendChild(li);
    });
  }

  /* =========================
   *  Budowanie treści zaleceń
   * ========================= */
  // Nieużywane — listę leków buduje populateSubstances; zostaje dla równoważności z artefaktem (docs/ZRODLA_ARTEFAKTOW.md)
  function getTherapiesForAge(ageYears) {
    const list = [];
    Object.keys(OBESITY_THERAPIES).forEach((k) => {
      const t = OBESITY_THERAPIES[k];
      if (ageYears === null) {
        // Gdy brak wieku – pokazujemy wszystkie opcje, ale w karcie wyświetlimy komunikat o konieczności uzupełnienia wieku
        list.push(t);
        return;
      }
      if (ageYears >= t.minAge) list.push(t);
    });
    return list;
  }

  function buildDosingTable(escalationRows) {
    const rows = escalationRows || [];
    const tr = rows.map((r) => {
      const note = r.note ? `<span style="color:#555; font-size:0.9em;">(${escapeHtml(r.note)})</span>` : '';
      return `<tr>
        <td style="padding:6px 8px; border-bottom:1px solid #ddd; white-space:nowrap;"><strong>${escapeHtml(r.label)}</strong></td>
        <td style="padding:6px 8px; border-bottom:1px solid #ddd;">${escapeHtml(r.dose)} ${note}</td>
      </tr>`;
    }).join('');

    return `<table style="width:100%; border-collapse:collapse; font-size:0.95rem;">
      <thead>
        <tr>
          <th style="text-align:left; padding:6px 8px; border-bottom:2px solid #ccc;">Okres</th>
          <th style="text-align:left; padding:6px 8px; border-bottom:2px solid #ccc;">Dawka</th>
        </tr>
      </thead>
      <tbody>${tr}</tbody>
    </table>`;
  }

  function productShortName(productLabel) {
    // np. "Wegovy (semaglutyd) – s.c. 1×/tydz." → "Wegovy (semaglutyd)"
    return String(productLabel || '').split('–')[0].trim();
  }

  function normWeekLabel(label) {
    // Ujednolicenie do formatu "tyg." / "tydz." (jak w zaleceniach dla pacjenta)
    return String(label || '')
      .replace(/^Tyg\./, 'tyg.')
      .replace(/^Tydz\./, 'tydz.')
      .replace(/^Tydz\b/, 'tydz.')
      .trim();
  }

  function escalationBullets(escalationRows) {
    return (escalationRows || []).map((r) => {
      const note = r.note ? ` (${r.note})` : '';
      const doseTxt = String(r.dose || '').replace(/\s*\/\s*dobę/gi, ' na dobę').trim();
      return `${normWeekLabel(r.label)}: ${doseTxt}${note}`;
    });
  }

  function buildPatientRecPlan(substanceKey, productKey, therapy, product, ctx) {
    const age = ctx?.ageYears;
    const isAdult = age === null ? true : age >= 18;

    // Schemat dla pacjenta kończy się na dawce podtrzymującej. Wiersze po niej (Wegovy 7,2 mg — opcja dla dorosłych)
    // nie wchodzą do listy ani do zdania „do osiągnięcia dawki podtrzymującej”.
    const escalation = product.dosing?.escalation || [];
    const maintenanceIdx = escalation.findIndex((row) => /^dawka podtrzymuj/.test((row && row.note) || ''));

    const shortName = productShortName(product.label);
    const bullets = escalationBullets(maintenanceIdx >= 0 ? escalation.slice(0, maintenanceIdx + 1) : escalation);
    const firstDose = escalation[0]?.dose || '';
    const lastDose = (maintenanceIdx >= 0 ? escalation[maintenanceIdx] : escalation.slice(-1)[0])?.dose || '';

    // Domyślny punkt dot. stylu życia (jak w Twoim schemacie)
    const lifestylePoint = {
      text: productKey === 'saxenda' && !isAdult
        ? 'Terapię należy traktować jako uzupełnienie leczenia choroby otyłościowej obok zdrowego sposobu odżywiania oraz zwiększonego wysiłku fizycznego.'
        : 'Terapię należy traktować jako uzupełnienie leczenia choroby otyłościowej obok diety z deficytem kalorycznym oraz zwiększonej aktywności fizycznej.',
      bold: true
    };

    if (productKey === 'wegovy') {
      return {
        title: `Zalecenia dla pacjenta – ${shortName}`,
        points: [
          {
            text: `${shortName} – lek należy podawać:`,
            bullets: [
              'w postaci wstrzyknięć podskórnych raz na tydzień o dowolnej porze dnia, niezależnie od posiłku.',
              'podskórnie w brzuch, udo lub ramię.',
              'wstrzyknięcie trwa około 5–10 sekund.',
              'miejsce wstrzyknięcia można zmieniać; warto wybrać stały dzień tygodnia.'
            ]
          },
          { text: `Dawka początkowa to ${firstDose} raz na tydzień.`, bold: true },
          {
            text: `Dawkę początkową należy stopniowo zwiększać w czasie 16 tygodni do osiągnięcia dawki podtrzymującej ${lastDose} raz na tydzień wg następującego schematu:`,
            bullets
          },
          ...(isAdult
            ? [
                { text: 'W razie potrzeby, u osób dorosłych z BMI wynoszącym ≥30 kg/m² na początku leczenia, dawkę można zwiększyć do 7,2 mg raz na tydzień po co najmniej 4 tygodniach stosowania dawki 2,4 mg. W przypadku braku poprawy klinicznej dotyczącej masy ciała podczas stosowania dawki 7,2 mg, dawkę należy zmniejszyć do 2,4 mg raz na tydzień.' },
                { text: 'W przypadku wystąpienia poważnych objawów ze strony układu pokarmowego, można rozważyć opóźnienie zwiększenia dawki lub powrót do poprzedniej dawki do czasu, aż objawy ulegną złagodzeniu.' }
              ]
            : [
                { text: 'Dawkę należy zwiększać do 2,4 mg (dawka podtrzymująca) lub do maksymalnej dawki tolerowanej przez pacjenta. Nie jest zalecane stosowanie dawek większych niż 2,4 mg na tydzień.' }
              ]),
          { text: product.dosing?.missedDose || 'Jeśli pominięto dawkę: postępuj zgodnie z ChPL.' },
          lifestylePoint
        ]
      };
    }

    if (productKey === 'saxenda') {
      const firstDaily = String(firstDose || '').replace(/\s*\/\s*dobę/gi, '').replace(/\s*na\s*dobę/gi, '').trim();
      const lastDaily = String(lastDose || '').replace(/\s*\/\s*dobę/gi, '').replace(/\s*na\s*dobę/gi, '').trim();
      return {
        title: `Zalecenia dla pacjenta – ${shortName}`,
        points: [
          {
            text: `${shortName} – lek należy podawać:`,
            bullets: [
              'w postaci wstrzyknięć podskórnych raz na dobę o dowolnej porze dnia, niezależnie od posiłku.',
              'podskórnie w brzuch, udo lub ramię.',
              'miejsce wstrzyknięcia należy zawsze zmieniać.'
            ]
          },
          { text: `Dawka początkowa to ${firstDaily} raz na dobę.`, bold: true },
          {
            text: `Dawkę początkową należy stopniowo zwiększać w czasie 4 tygodni do osiągnięcia dawki podtrzymującej ${lastDaily} raz na dobę wg następującego schematu:`,
            bullets
          },
          {
            text: isAdult
              ? 'Jeśli przez kolejne dwa tygodnie po zwiększeniu dawki produkt jest źle tolerowany, należy rozważyć zakończenie leczenia.'
              : 'Dawkę należy stopniowo zwiększać aż do osiągnięcia dawki wynoszącej 3,0 mg (dawka podtrzymująca) lub do maksymalnej dawki tolerowanej przez pacjenta.'
          },
          { text: product.dosing?.missedDose || 'Jeśli pominięto dawkę: postępuj zgodnie z ChPL.' },
          lifestylePoint
        ]
      };
    }

    if (productKey === 'mysimba') {
      return {
        title: `Zalecenia dla pacjenta – ${shortName}`,
        points: [
          {
            text: `${shortName} – lek należy przyjmować:`,
            bullets: [
              'doustnie; tabletki połykać w całości (nie kruszyć, nie dzielić, nie żuć).',
              'rano i wieczorem, zgodnie ze schematem zwiększania dawki.',
              'tabletki najlepiej przyjmować podczas posiłku.',
              'przyjmować regularnie o podobnych porach.'
            ]
          },
          { text: 'Dawka początkowa to 1 tabletka rano przez 1 tydzień.', bold: true },
          {
            text: 'Dawkę należy stopniowo zwiększać w ciągu 4 tygodni do dawki docelowej 2 tabletki rano i 2 tabletki wieczorem (maks. 4 tabletki/dobę) wg następującego schematu:',
            bullets
          },
          { text: 'O chorobie nerek lub wątroby należy powiedzieć lekarzowi przed rozpoczęciem leczenia. Zależnie od jej nasilenia lekarz może zalecić mniejszą dawkę albo zdecydować, że ten lek nie jest odpowiedni.' },
          { text: product.dosing?.missedDose || 'Jeśli pominięto dawkę: nie należy stosować dawki podwójnej.' },
          ...criteriaPatientSentences('mysimba', age).map((sentence) => ({ text: sentence })),
          lifestylePoint
        ]
      };
    }

    if (productKey === 'mounjaro') {
      return {
        title: `Zalecenia dla pacjenta – ${shortName}`,
        points: [
          {
            text: `${shortName} – lek należy podawać:`,
            bullets: [
              'w postaci wstrzyknięć podskórnych raz na tydzień o dowolnej porze dnia, niezależnie od posiłku.',
              'podskórnie w brzuch lub udo; w tylną powierzchnię górnej części ramienia lek powinna wstrzyknąć inna osoba.',
              'miejsce wstrzyknięcia każdej dawki należy zmieniać rotacyjnie; warto wybrać stały dzień tygodnia.'
            ]
          },
          { text: `Dawka początkowa to ${firstDose} raz na tydzień przez pierwsze 4 tygodnie.`, bold: true },
          {
            text: 'Po 4 tygodniach dawkę zwiększa się do 5 mg raz na tydzień; w razie potrzeby dawkę można dalej zwiększać o 2,5 mg nie częściej niż co 4 tygodnie, do dawki podtrzymującej 5, 10 lub 15 mg (maksymalnie 15 mg raz na tydzień) wg następującego schematu:',
            bullets
          },
          { text: product.dosing?.missedDose || 'Jeśli pominięto dawkę: postępuj zgodnie z ChPL.' },
          lifestylePoint
        ]
      };
    }

    // Fallback (gdyby dodano nowe leki później)
    return {
      title: `Zalecenia dla pacjenta – ${shortName || therapy?.substanceLabel || 'Leczenie otyłości'}`,
      points: [
        { text: `Stosuj lek zgodnie z zaleceniami i schematem dawkowania.` },
        { text: product.dosing?.missedDose || '' },
        lifestylePoint
      ].filter((p) => p.text)
    };
  }

  function renderRecPlain(title, points) {
    const out = [title];
    (points || []).forEach((p, idx) => {
      out.push(`${idx + 1}. ${p.text}`);
      (p.bullets || []).forEach((b) => out.push(`•\t${b}`));
    });
    return out.join('\n');
  }

  function renderRecHtml(title, points) {
    const li = (p) => {
      const main = p.bold ? `<strong>${escapeHtml(p.text)}</strong>` : escapeHtml(p.text);
      const bullets = (p.bullets && p.bullets.length)
        ? `<ul style="margin:0.35rem 0 0 1.2rem;">
            ${p.bullets.map((b) => `<li>${escapeHtml(b)}</li>`).join('')}
          </ul>`
        : '';
      return `<li style="margin-bottom:0.55rem;">${main}${bullets}</li>`;
    };

    return `
      <div style="font-size:1.05rem; line-height:1.45;">
        <div style="font-weight:700; margin-bottom:0.55rem;">${escapeHtml(title)}</div>
        <ol style="margin:0 0 0 1.25rem; padding:0;">
          ${(points || []).map(li).join('')}
        </ol>
      </div>
    `;
  }

  // opts.offLabel: lekarz potwierdził stosowanie poza ChPL dla wieku pacjenta — zdanie o tym otwiera zalecenia
  function buildPlan(substanceKey, productKey, ctx, opts) {
    const therapy = OBESITY_THERAPIES[substanceKey];
    if (!therapy) return null;
    const product = therapy.products?.[productKey];
    if (!product) return null;

    // Zalecenia dla pacjenta (wyświetlane + do kopiowania)
    const rec = buildPatientRecPlan(substanceKey, productKey, therapy, product, ctx);
    if (opts && opts.offLabel) {
      rec.points.unshift({ text: 'Stosowanie poza wskazaniami rejestracyjnymi ChPL dla wieku pacjenta — decyzja lekarza.', bold: true });
    }
    const plain = renderRecPlain(rec.title, rec.points);
    const html = renderRecHtml(rec.title, rec.points);

    const dosingHtml = `
      <div style="font-size:0.98rem; line-height:1.45;">
        ${buildDosingTable(product.dosing?.escalation)}
        <p style="margin-top:0.8rem;"><strong>Postępowanie przy pominięciu dawki:</strong><br>${escapeHtml(product.dosing?.missedDose || '')}</p>
      </div>
    `;

    // Zdanie z ramki „Kwalifikacja” bywa takie samo jak w info — każde pokazujemy raz
    const infoList = []
      .concat(therapy.eligibility(ctx) || [])
      .concat(product.info || [])
      .filter(function (item, idx, all) { return all.indexOf(item) === idx; });

    const sourcesList = product.sources || [];

    const plainCopy = plain.replace(/^[^\n]*\n?/, '').trimStart();

    return { plainText: plain, plainCopy, html, dosingHtml, infoList, sourcesList };
  }

  /* =========================
   *  UI: inicjalizacja i logika
   * ========================= */
  function init() {
    const obesityWrapper = $('obesityButtonWrapper');
    const obesityBtn = $('toggleObesityTherapy');
    const obesityCard = $('obesityCard');

    const selSubstance = $('obesitySubstance');
    const selBrand = $('obesityBrand');

    const eligibilityBox = $('obesityEligibilityBox');
    const resultBox = $('obesityResult');

    const copyBtn = $('obesityCopyRec');

    const dosingBtn = $('obesityShowDosing');
    const dosingSection = $('obesityDoseSection');
    const dosingContent = $('obesityDoseContent');

    const infoSection = $('obesityInfoSection');
    const infoListEl = $('obesityInfoList');

    const sourcesBtn = $('obesityShowSources');
    const sourcesSection = $('obesitySourcesSection');
    const sourcesListEl = $('obesitySourcesList');

    const actionsRow = $('obesityActionsRow');
    const extrasBtn = $('obesityShowExtras');

    // Zakładki karty: „Zalecenia” i „Monitorowanie”
    const tabRecBtn = $('obesityTabRecBtn');
    const tabMonBtn = $('obesityTabMonBtn');
    const tabRecPanel = $('obesityTabRecPanel');
    const tabMonPanel = $('obesityTabMonPanel');

    // Brak elementów – nie inicjalizujemy
    if (!obesityWrapper || !obesityBtn || !obesityCard || !selSubstance || !selBrand || !resultBox) {
      return;
    }

    // Tooltip – spójny z innymi tooltipami w aplikacji (.menu-tooltip w style.css)
    const tooltip = document.createElement('div');
    tooltip.className = 'menu-tooltip copy-tooltip';
    tooltip.style.position = 'fixed';
    tooltip.style.display = 'none';
    tooltip.style.opacity = '0';
    tooltip.style.left = '0px';
    tooltip.style.top = '0px';
    tooltip.style.transform = 'translate(-50%, -100%) translateY(2px)';
    document.body.appendChild(tooltip);

    let tooltipTimeout = null;
    let tooltipHideTimeout = null;
    function showTooltip(anchorEl, text) {
      try {
        if (tooltipTimeout) clearTimeout(tooltipTimeout);
        if (tooltipHideTimeout) clearTimeout(tooltipHideTimeout);

        tooltip.textContent = text;

        const rect = anchorEl.getBoundingClientRect();
        const left = Math.round(rect.left + rect.width / 2);
        const top = Math.round(rect.top - 10);

        tooltip.style.left = left + 'px';
        tooltip.style.top = top + 'px';

        // przygotuj do animacji
        tooltip.style.display = 'block';
        tooltip.style.opacity = '0';
        tooltip.style.transform = 'translate(-50%, -100%) translateY(2px)';

        requestAnimationFrame(() => {
          tooltip.style.opacity = '1';
          tooltip.style.transform = 'translate(-50%, -100%) translateY(0px)';
        });

        tooltipTimeout = setTimeout(() => {
          tooltip.style.opacity = '0';
          tooltip.style.transform = 'translate(-50%, -100%) translateY(2px)';
          tooltipHideTimeout = setTimeout(() => {
            tooltip.style.display = 'none';
          }, 220);
        }, 1600);
      } catch (e) {
        if (typeof globalThis !== 'undefined' && typeof globalThis.vildaLogSwallowedCatch === 'function') {
          globalThis.vildaLogSwallowedCatch('obesity_therapy.js', e, { line: 579 });
        }
      }
    }

    function setResultEmpty(msg) {
      obesityTherapySetTrustedHtml(resultBox, `<div style="font-size:0.95rem; color:#444;">${escapeHtml(msg)}</div>`, 'obesity-therapy:resultBox');
    }

    const noChoiceMsg = HAS_THERAPIES
      ? 'Wybierz substancję czynną oraz preparat, aby wygenerować zalecenia.'
      : 'Nie wczytano tabeli leków, więc nie można wygenerować zaleceń. Odśwież stronę.';

    // Domyślnie czyścimy wynik
    setResultEmpty(noChoiceMsg);

    // Pokaż przycisk tylko wtedy, gdy moduł lekarski jest aktywny
    function syncVisibilityWithDoctorModule() {
      const abxWrapper = $('abxButtonWrapper');
      const doctorOn = abxWrapper && abxWrapper.style.display !== 'none';
      if (doctorOn) {
        obesityWrapper.style.display = 'flex';
      } else {
        obesityWrapper.style.display = 'none';
        obesityCard.style.display = 'none';
        obesityBtn.classList.remove('active-toggle');
      }
    }

    // uruchom i odświeżaj okresowo (analogicznie do flu_therapy.js)
    syncVisibilityWithDoctorModule();
    setInterval(syncVisibilityWithDoctorModule, 1000);

    // Lista zawsze pokazuje wszystkie leki. Gdy wiek jest znany, dzieli je na zgodne z ChPL i poza ChPL dla tego
    // wieku; wybór poza ChPL wymaga potwierdzenia lekarza (updatePlanOutput).
    function populateSubstances() {
      const ctx = getUserContext();
      const current = selSubstance.value;
      obesityTherapySetTrustedHtml(selSubstance, '<option value="">– wybierz –</option>', 'obesity-therapy:substance-options');

      const all = Object.keys(OBESITY_THERAPIES).map((k) => OBESITY_THERAPIES[k]);
      const createOption = (t, offLabel) => {
        const opt = document.createElement('option');
        opt.value = t.key;
        opt.textContent = offLabel ? t.substanceLabel + ' — ChPL od ' + t.minAge + ' r.ż.' : t.substanceLabel;
        return opt;
      };

      if (ctx.ageYears === null) {
        all.forEach((t) => selSubstance.appendChild(createOption(t, false)));
      } else {
        const onLabel = all.filter((t) => ctx.ageYears >= t.minAge);
        const offLabel = all.filter((t) => ctx.ageYears < t.minAge);
        if (onLabel.length) {
          const group = document.createElement('optgroup');
          group.label = '✅ Zgodne z ChPL';
          onLabel.forEach((t) => group.appendChild(createOption(t, false)));
          selSubstance.appendChild(group);
        }
        if (offLabel.length) {
          const group = document.createElement('optgroup');
          group.label = '⚠️ Poza ChPL dla tego wieku';
          offLabel.forEach((t) => group.appendChild(createOption(t, true)));
          selSubstance.appendChild(group);
        }
      }

      // Przywróć wybór, jeśli taka substancja jest na liście
      if (current && all.some((t) => t.key === current)) {
        selSubstance.value = current;
      } else {
        selSubstance.value = '';
      }
    }

    function populateBrands() {
      const substanceKey = selSubstance.value;
      const currentBrand = selBrand.value;

      obesityTherapySetTrustedHtml(selBrand, '<option value="">– wybierz –</option>', 'obesity-therapy:brand-options');
      selBrand.disabled = true;

      if (!substanceKey) return;

      const therapy = OBESITY_THERAPIES[substanceKey];
      if (!therapy) return;

      Object.keys(therapy.products).forEach((pk) => {
        const p = therapy.products[pk];
        const opt = document.createElement('option');
        opt.value = p.key;
        opt.textContent = p.label;
        selBrand.appendChild(opt);
      });

      selBrand.disabled = false;

      // Przywróć wybór preparatu, jeśli nadal dostępny
      if (currentBrand && Object.prototype.hasOwnProperty.call(therapy.products, currentBrand)) {
        selBrand.value = currentBrand;
      } else {
        selBrand.value = '';
      }
    }

    function updateEligibilityBox() {
      const ctx = getUserContext();
      const substanceKey = selSubstance.value;

      if (!substanceKey) {
        eligibilityBox.style.display = 'none';
        obesityTherapyClearHtml(eligibilityBox);
        return;
      }

      const therapy = OBESITY_THERAPIES[substanceKey];
      if (!therapy) return;

      const msgs = therapy.eligibility(ctx) || [];
      if (!msgs.length) {
        eligibilityBox.style.display = 'none';
        obesityTherapyClearHtml(eligibilityBox);
        return;
      }

      eligibilityBox.style.display = 'block';
      obesityTherapySetTrustedHtml(eligibilityBox, `
        <div style="font-weight:600; margin-bottom:0.4rem;">Kwalifikacja / uwagi wg ChPL:</div>
        <ul style="margin:0 0 0 1.2rem; font-size:0.95rem; line-height:1.45;">
          ${msgs.map((m) => `<li>${escapeHtml(m)}</li>`).join('')}
        </ul>
      `, 'obesity-therapy:eligibilityBox');
    }

    // Para „substancja|preparat”, dla której lekarz potwierdził stosowanie poza ChPL. P-OTYLOSC-ZGODA-CHPL: zgoda trwa,
    // dopóki ten preparat jest wybrany. Zmiana pacjenta, „Wyczyść” i „Zamknij kartę” czyszczą obie listy, więc przy
    // następnym pacjencie aplikacja pyta od nowa. Zmiana masy, wzrostu i wieku przy wybranym preparacie zgody nie
    // kasuje — wyjątkiem jest puste pole wieku i wiek zgodny z ChPL. Po odmowie pytanie wraca przy następnym wyborze.
    let confirmedOffLabelKey = null;

    // opts.askOffLabel: true tylko po wyborze z listy — zmiana wieku, masy albo wzrostu nie otwiera pytania.
    function updatePlanOutput(opts) {
      const askOffLabel = !!(opts && opts.askOffLabel);
      const substanceKey = selSubstance.value;
      const brandKey = selBrand.value;
      const ctx = getUserContext();

      // Zawsze aktualizuj box kwalifikacji po zmianach
      updateEligibilityBox();

      if (!substanceKey || !brandKey) {
        confirmedOffLabelKey = null;
        infoSection.style.display = 'none';
        sourcesSection.style.display = 'none';
        dosingSection.style.display = 'none';
        if (actionsRow) actionsRow.style.display = 'none';
        setResultEmpty(noChoiceMsg);
        copyBtn.dataset.copyText = '';
        return;
      }

      const therapy = OBESITY_THERAPIES[substanceKey];
      const offLabel = !!(therapy && ctx.ageYears !== null && ctx.ageYears < therapy.minAge);
      if (offLabel) {
        const selectionKey = substanceKey + '|' + brandKey;
        if (confirmedOffLabelKey !== selectionKey) {
          let confirmed = false;
          if (askOffLabel) {
            try {
              confirmed = window.confirm('Wiek pacjenta (' + String(ctx.ageYears).replace('.', ',') + ' l.) jest poza wskazaniem rejestracyjnym ChPL dla wybranego leku (zarejestrowany od ' + therapy.minAge + ' r.ż.).\n\nWygenerować zalecenia mimo to? Stosowanie poza ChPL to decyzja lekarza.');
            } catch (_) {
              confirmed = false;
            }
          }
          if (!confirmed) {
            infoSection.style.display = 'none';
            sourcesSection.style.display = 'none';
            dosingSection.style.display = 'none';
            if (actionsRow) actionsRow.style.display = 'none';
            setResultEmpty('Wybór poza ChPL dla tego wieku — zalecenia nie zostały wygenerowane. Aby je wygenerować, wybierz preparat ponownie i potwierdź (stosowanie poza ChPL — decyzja lekarza). Kwalifikację wg ChPL znajdziesz w ramce powyżej.');
            copyBtn.dataset.copyText = '';
            return;
          }
          confirmedOffLabelKey = selectionKey;
        }
      } else {
        confirmedOffLabelKey = null;
      }

      const plan = buildPlan(substanceKey, brandKey, ctx, { offLabel: offLabel });
      if (!plan) {
        if (actionsRow) actionsRow.style.display = 'none';
        setResultEmpty('Nie udało się wygenerować zaleceń dla wybranej opcji.');
        copyBtn.dataset.copyText = '';
        return;
      }

      obesityTherapySetTrustedHtml(resultBox, plan.html, 'obesity-therapy:resultBox');
      copyBtn.dataset.copyText = plan.plainCopy;

      // Dawkowanie
      if (dosingContent) obesityTherapySetTrustedHtml(dosingContent, plan.dosingHtml || '', 'obesity-therapy:dosingContent');
      // Info + źródła — wypełnione, ale zwinięte; otwierają je przyciski pod wynikiem
      setList(infoListEl, plan.infoList || []);
      setSources(sourcesListEl, plan.sourcesList || []);
      infoSection.style.display = 'none';
      sourcesSection.style.display = 'none';
      dosingSection.style.display = 'none';
      if (actionsRow) actionsRow.style.display = 'flex';
    }

    // Toggle karty
    obesityBtn.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      const isOpen = obesityCard.style.display === 'block';
      if (isOpen) {
        obesityCard.style.display = 'none';
        obesityBtn.classList.remove('active-toggle');
      } else {
        obesityCard.style.display = 'block';
        obesityBtn.classList.add('active-toggle');
      }
    });

    // Zmiana danych użytkownika → aktualizacja opcji i treści
    const ageEl = $('age');
    const weightEl = $('weight');
    const heightEl = $('height');

    [ageEl, weightEl, heightEl].forEach((el) => {
      if (!el) return;
      el.addEventListener('input', function () {
        populateSubstances();
        populateBrands();
        updatePlanOutput();
      });
      el.addEventListener('change', function () {
        populateSubstances();
        populateBrands();
        updatePlanOutput();
      });
    });

    // Selekcje
    selSubstance.addEventListener('change', function () {
      populateBrands();
      // Reset wyboru preparatu po zmianie substancji
      selBrand.value = '';
      updatePlanOutput({ askOffLabel: true });
    });

    selBrand.addEventListener('change', function () {
      updatePlanOutput({ askOffLabel: true });
    });

    // Przyciski sekcji
    dosingBtn.addEventListener('click', function () {
      const isVisible = dosingSection.style.display === 'block';
      dosingSection.style.display = isVisible ? 'none' : 'block';
    });

    sourcesBtn.addEventListener('click', function () {
      const isVisible = sourcesSection.style.display === 'block';
      sourcesSection.style.display = isVisible ? 'none' : 'block';
    });

    if (extrasBtn && infoSection) {
      extrasBtn.addEventListener('click', function () {
        const isVisible = infoSection.style.display === 'block';
        infoSection.style.display = isVisible ? 'none' : 'block';
      });
    }

    /* =========================
     *  Zakładka „Monitorowanie”: lista leków i podpowiedź leku z notatek
     * ========================= */
    const monDrugSelect = $('obesityMonDrug');

    function populateMonitorDrugSelect() {
      // Bez tabeli leków zostaje lista ze znaczników docpro.html, żeby dało się dalej dokumentować leczenie
      if (!monDrugSelect || !HAS_THERAPIES) return;
      const current = monDrugSelect.value;
      // Pojedynczy lek spoza tabeli też zostaje na liście ze znaczników, bez podpowiedzi dawki: bez jego opcji
      // monitor uznałby ten lek we wpisie za lek spoza listy
      const keptOptions = Array.from(monDrugSelect.options).filter((o) => missingDrugs.includes(o.value));
      obesityTherapySetTrustedHtml(monDrugSelect, '<option value="">– wybierz –</option>', 'obesity-therapy:mon-drug-options');
      Object.keys(OBESITY_THERAPIES).forEach((k) => {
        const therapy = OBESITY_THERAPIES[k];
        Object.keys(therapy.products || {}).forEach((pk) => {
          const p = therapy.products[pk];
          const opt = document.createElement('option');
          opt.value = p.key;
          opt.textContent = p.label;
          opt.setAttribute('data-substance', therapy.substanceLabel);
          // P-OTYLOSC-DAWKA: tabela zwiększania dawki i częstość — z nich monitor robi podpowiedzi dawki
          opt.setAttribute('data-dawki', JSON.stringify(((p.dosing && p.dosing.escalation) || []).map(function (row) {
            return { label: row.label || '', dose: row.dose || '', note: row.note || '' };
          })));
          opt.setAttribute('data-czestosc', p.frequency || '');
          monDrugSelect.appendChild(opt);
        });
      });
      keptOptions.forEach((opt) => monDrugSelect.appendChild(opt));
      if (current) monDrugSelect.value = current;
    }

    const drugSuggestBox = $('obesityMonDrugSuggest');
    // „Odrzuć” chowa podpowiedź do wczytania albo zmiany pacjenta
    let suggestionDismissed = false;

    function hideDrugSuggestion() {
      if (!drugSuggestBox) return;
      drugSuggestBox.style.display = 'none';
      obesityTherapyClearHtml(drugSuggestBox);
    }

    /* P-PRZEJECIE-MODULY (2026-10-06): podpowiedź leku z notatek dotyczy pacjenta sesji karty (panel powłoki może mieć
       jeszcze w zmiennej okna poprzedniego — P-POWLOKA-ID). Po przejęciu innego pacjenta (vilda:persist-restored) albo
       jego zmianie w innej ramce znika i liczy się od nowa, a pacjent bez notatek o leku jej nie dostaje. Wcześniej
       podpowiedź pacjenta A zostawała przy C, a „Ustaw” przypisywał lek A punktom C. */
    function currentPatientId() {
      try {
        return window.sessionStorage.getItem('vildaCurrentPatientId') || window._vildaCurrentPatientId || null;
      } catch (_) {
        return window._vildaCurrentPatientId || null;
      }
    }

    var suggestionPatientId;
    function handlePatientChange() {
      var patientId = currentPatientId();
      if (patientId === suggestionPatientId) return;
      suggestionPatientId = patientId;
      suggestionDismissed = false;
      hideDrugSuggestion();
      setTimeout(maybeSuggestMonitorDrugFromNotes, 400);
    }

    // Ostatni lek z notatek pacjenta → propozycja „Ustaw” dla pustego pola leku w monitorze
    async function maybeSuggestMonitorDrugFromNotes() {
      try {
        if (!monDrugSelect || !drugSuggestBox || suggestionDismissed) return;
        if (monDrugSelect.value) {
          hideDrugSuggestion();
          return;
        }
        let patientId = currentPatientId();
        suggestionPatientId = patientId;
        if (!patientId) {
          hideDrugSuggestion();
          return;
        }
        const vault = window.VildaVault;
        if (!vault || typeof vault.isUnlocked !== 'function' || !vault.isUnlocked() || typeof vault.listPatientNotesForPatient !== 'function') return;
        const criteria = window.ObesityResponseCriteria;
        if (!criteria || typeof criteria.resolveDrug !== 'function') return;

        const notes = await vault.listPatientNotesForPatient(patientId);
        // W trakcie odczytu lekarz mógł wybrać lek, odrzucić podpowiedź albo zmienić pacjenta
        if (monDrugSelect.value || suggestionDismissed || currentPatientId() !== patientId) return;

        const candidates = [];
        (notes || []).forEach((note) => {
          const medication = note && note.medication;
          if (!medication || typeof medication.name !== 'string' || !medication.name.trim() || note.ghPointId) return;
          const resolved = criteria.resolveDrug(medication.name, '');
          if (!resolved || !resolved.drugKey) return;
          candidates.push({
            drugKey: resolved.drugKey,
            name: medication.name,
            dose: typeof medication.dose === 'string' ? medication.dose : '',
            when: String(note.clinicalDateISO || note.createdAtISO || note.updatedAtISO || '')
          });
        });
        if (!candidates.length) {
          hideDrugSuggestion();
          return;
        }
        candidates.sort((a, b) => (a.when < b.when ? -1 : a.when > b.when ? 1 : 0));
        const latest = candidates[candidates.length - 1];
        if (!Array.prototype.some.call(monDrugSelect.options, (o) => o.value === latest.drugKey)) return;

        obesityTherapyClearHtml(drugSuggestBox);
        const text = document.createElement('span');
        text.textContent = 'Z notatek pacjenta: ' + latest.name + (latest.dose ? ' (ostatnia dawka ' + latest.dose + ')' : '') + ' — ustawić jako lek monitorowania? ';
        const setBtn = document.createElement('button');
        setBtn.type = 'button';
        setBtn.className = 'obs-act sec';
        setBtn.textContent = 'Ustaw';
        const dismissBtn = document.createElement('button');
        dismissBtn.type = 'button';
        dismissBtn.className = 'obs-act ghost';
        dismissBtn.style.marginLeft = '6px';
        dismissBtn.textContent = 'Odrzuć';

        setBtn.addEventListener('click', function () {
          monDrugSelect.value = latest.drugKey;
          // Jak wybór z listy: podpowiedzi dawek, przydział do cyklu, zdanie o leku wpisu i kopia robocza
          monDrugSelect.dispatchEvent(new Event('change', { bubbles: true }));
          hideDrugSuggestion();
          // Punkty bez leku i substancji: osobne pytanie, czy przypisać im ten lek
          try {
            const points = window.obesityTherapyPoints;
            const withoutDrug = Array.isArray(points)
              ? points.filter((p) => p && !String(p.drug || '').trim() && !String(p.substance || '').trim()).length
              : 0;
            if (withoutDrug > 0 && typeof window.obesityTherapyMonitorAssignDrug === 'function') {
              const opt = monDrugSelect.options[monDrugSelect.selectedIndex];
              const drugLabel = (opt && opt.text) || latest.name;
              const substanceLabel = (opt && opt.getAttribute('data-substance')) || '';
              let assign = false;
              try {
                assign = window.confirm('Przypisać „' + drugLabel + '” do ' + withoutDrug + ' istniejących punktów bez leku?');
              } catch (_) {
                assign = false;
              }
              if (assign) window.obesityTherapyMonitorAssignDrug(drugLabel, substanceLabel);
            }
          } catch (_) {}
        });
        dismissBtn.addEventListener('click', function () {
          suggestionDismissed = true;
          hideDrugSuggestion();
        });

        drugSuggestBox.appendChild(text);
        drugSuggestBox.appendChild(setBtn);
        drugSuggestBox.appendChild(dismissBtn);
        drugSuggestBox.style.display = 'block';
      } catch (_) {}
    }

    if (monDrugSelect) {
      // 'obesity-drug-from-entry': monitor ustawił na liście lek edytowanego wpisu
      ['change', 'obesity-drug-from-entry'].forEach(function (type) {
        monDrugSelect.addEventListener(type, function () {
          if (monDrugSelect.value) hideDrugSuggestion();
        });
      });
    }

    try {
      document.addEventListener('vilda:patient-loaded', function () {
        suggestionDismissed = false;
        setTimeout(maybeSuggestMonitorDrugFromNotes, 400);
      });
      document.addEventListener('vilda:persist-restored', handlePatientChange);
      window.addEventListener('storage', function (e) {
        if (e && e.key === 'vildaCurrentPatientId') handlePatientChange();
      });
    } catch (_) {}

    // Przełączanie zakładek
    if (tabRecBtn && tabMonBtn && tabRecPanel && tabMonPanel) {
      const showTab = (tab) => {
        const isRec = tab === 'rec';
        tabRecPanel.style.display = isRec ? '' : 'none';
        tabMonPanel.style.display = isRec ? 'none' : '';
        tabRecBtn.classList.toggle('on', isRec);
        tabMonBtn.classList.toggle('on', !isRec);
        tabRecBtn.setAttribute('aria-selected', isRec ? 'true' : 'false');
        tabMonBtn.setAttribute('aria-selected', isRec ? 'false' : 'true');
        if (!isRec) maybeSuggestMonitorDrugFromNotes();
      };
      tabRecBtn.addEventListener('click', function () {
        showTab('rec');
      });
      tabMonBtn.addEventListener('click', function () {
        showTab('mon');
      });
    }

    // Kopiowanie zaleceń
    copyBtn.addEventListener('click', async function () {
      /* P-SCHOWEK-HIS-2: tekst do schowka bez znaków spoza Windows-1250 — HIS zamieniał je w „?” (vilda_schowek.js) */
      const txt = (function (text) {
        var schowek = typeof window !== 'undefined' ? window.VildaSchowek : null;
        return schowek && typeof schowek.dlaSystemuSzpitalnego === 'function' ? schowek.dlaSystemuSzpitalnego(text) : text;
      })(copyBtn.dataset.copyText || '');
      if (!txt) {
        showTooltip(copyBtn, 'Najpierw wybierz substancję i preparat.');
        return;
      }

      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(txt);
        } else {
          // Fallback
          const ta = document.createElement('textarea');
          ta.value = txt;
          ta.setAttribute('readonly', '');
          ta.style.position = 'fixed';
          ta.style.left = '-9999px';
          document.body.appendChild(ta);
          ta.select();
          document.execCommand('copy');
          document.body.removeChild(ta);
        }
        showTooltip(copyBtn, 'Skopiowano zalecenia do schowka.');
      } catch (err) {
        showTooltip(copyBtn, 'Nie udało się skopiować. Skopiuj ręcznie z pola wyników.');
      }
    });

    // Inicjalne wypełnienie
    populateSubstances();
    populateBrands();
    populateMonitorDrugSelect();
    updatePlanOutput();
  }

  // Zdania o ocenie odpowiedzi na leczenie w „Informacjach dodatkowych” — z modułu kryteriów, bez powtórzeń
  [['semaglutide', 'wegovy'], ['liraglutide', 'saxenda'], ['naltrexone_bupropion', 'mysimba'], ['tirzepatide', 'mounjaro']].forEach(function (pair) {
    try {
      var product = OBESITY_THERAPIES[pair[0]] && OBESITY_THERAPIES[pair[0]].products && OBESITY_THERAPIES[pair[0]].products[pair[1]];
      if (!product || !Array.isArray(product.info)) return;
      criteriaDrugSentences(pair[1]).forEach(function (sentence) {
        if (product.info.indexOf(sentence) < 0) product.info.push(sentence);
      });
    } catch (_) {}
  });

  if (typeof window !== 'undefined' && typeof window.vildaOnReady === 'function') {
    window.vildaOnReady('obesity-therapy:init', init);
  } else if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
