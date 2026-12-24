import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

const korzen = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

// P-CHPL: kryteria oceny odpowiedzi na farmakoterapię otyłości, sprawdzone wobec ChPL
// przysłanych przez właściciela 2026-09-19 (Wegovy 14.07.2026, Triglyva/liraglutyd 10.04.2026,
// Mysimba, Mounjaro). Testy wołają PRAWDZIWĄ funkcję produkcyjną `ObesityResponseCriteria.evaluate`.
//
// Co ten plik pilnuje i dlaczego:
//
//  1. Dwa z czterech leków NIE MAJĄ w ChPL progu skuteczności dla dorosłych (Wegovy, Mounjaro).
//     Aplikacja podawała dla tirzepatydu regułę „<5 % po 6 mies. (wg ChPL)", której w ChPL nie ma
//     — przypisywała dokumentowi rejestracyjnemu treść spoza niego. Test nie przepuści powrotu progu.
//  2. Dwa pozostałe mają nakaz TWARDY („należy przerwać" / „należy odstawić"), nie „rozważyć".
//     Aplikacja łagodziła nakaz liraglutydu w warstwie UI.
//  3. Okno oceny liczy się od RÓŻNYCH momentów: liraglutyd i semaglutyd od dawki podtrzymującej,
//     Mysimba od rozpoczęcia. ChPL liraglutydu definiuje to wprost (5.1: „zwiększanie dawki przez
//     4 tygodnie, a następnie stosowanie dawki terapeutycznej przez 12 tygodni").
//  4. Zdania dla lekarza mają JEDNO źródło — ten moduł. `obesity_therapy.js` nie może trzymać kopii.

let K;
beforeAll(() => {
  K = loadBrowserScript('obesity_response_criteria.js', {}).ObesityResponseCriteria;
});

const grupa = (lek, wiek) => K.getCriterion(lek, '', wiek);
const ocen = (lek, wiek, dane) => K.evaluate(grupa(lek, wiek), dane);

describe('Leki BEZ progu skuteczności w ChPL dla dorosłych', () => {
  it.each([['Wegovy', 'semaglutyd'], ['Mounjaro', 'tirzepatyd']])(
    '%s: brak progu, brak okna, brak twardego stopu',
    (nazwa) => {
      const g = grupa(nazwa, 40).group;
      expect(g.thresholdPct, 'próg ChPL musi zostać pusty').toBeNull();
      expect(g.windowWeeks, 'ChPL nie podaje terminu oceny').toBeNull();
      expect(g.hardStop).toBe(false);
      expect(g.metric).toBe('clinical');
    },
  );

  it.each(['Wegovy', 'Mounjaro'])(
    '%s: ocena zawsze oddaje „clinical" — niezależnie od tygodni i ubytku masy',
    (nazwa) => {
      for (const dane of [{ weeks: 12, massPct: -1 }, { weeks: 26, massPct: -4.9 },
        { weeks: 52, massPct: -20 }, {}]) {
        expect(ocen(nazwa, 40, dane).status).toBe('clinical');
      }
    },
  );

  it('tirzepatyd nie odtwarza progu 5 % po 26 tyg. pod żadną nazwą', () => {
    for (const nazwa of ['Mounjaro', 'tirzepatyd', 'tirzepatide']) {
      const g = grupa(nazwa, 40).group;
      expect(g.thresholdPct).toBeNull();
      expect(g.windowWeeks).not.toBe(26);
    }
  });
});

describe('Leki z TWARDYM nakazem odstawienia', () => {
  it('liraglutyd 3,0 mg u dorosłych: 12 tyg., ≥5 % początkowej masy, twardy stop', () => {
    const g = grupa('Saxenda', 40).group;
    expect(g.thresholdPct).toBe(5);
    expect(g.windowWeeks).toBe(12);
    expect(g.metric).toBe('massPct');
    expect(g.hardStop, 'ChPL: „Należy przerwać leczenie" — nie „rozważyć"').toBe(true);

    // P-KOTWICA (SW 1.1.11): ChPL liczy te 12 tygodni OD DAWKI PODTRZYMUJACEJ 3,0 mg/dobe,
    // a nie od wlaczenia leczenia — stad `weeksFromAnchor`.
    expect(g.windowAnchor).toBe('dawka-podtrzymujaca');
    expect(ocen('Saxenda', 40, { weeksFromAnchor: 12, massPct: -5.0 }).status).toBe('pass');
    expect(ocen('Saxenda', 40, { weeksFromAnchor: 12, massPct: -4.9 }).status).toBe('fail-stop');
    expect(ocen('Saxenda', 40, { weeksFromAnchor: 11, massPct: -1 }).status).toBe('before-window');
    // Te same 12 tygodni liczone od wlaczenia to jeszcze nie okno (4 tyg. zwiekszania dawki).
    expect(ocen('Saxenda', 40, { weeks: 12, massPct: -4.9 }).status).toBe('before-window');
    // Z32 (2026-12-23): 16 tygodni od wlaczenia bez dawki 3,0 mg we wpisach to juz nie „odstawic”, tylko brak danych —
    // pacjent mogl dojsc do 3,0 mg pozniej niz w schemacie.
    expect(ocen('Saxenda', 40, { weeks: 16, weeksFromAnchor: 12, massPct: -4.9 }).status).toBe('fail-stop');
    expect(ocen('Saxenda', 40, { weeks: 16, massPct: -4.9 }).status).toBe('insufficient-data');
  });

  it('naltrekson/bupropion: 16 tyg., ≥5 % początkowej masy, twardy stop', () => {
    const g = grupa('Mysimba', 40).group;
    expect(g.thresholdPct).toBe(5);
    expect(g.windowWeeks).toBe(16);
    expect(g.hardStop).toBe(true);

    expect(ocen('Mysimba', 40, { weeks: 16, massPct: -6 }).status).toBe('pass');
    expect(ocen('Mysimba', 40, { weeks: 16, massPct: -4 }).status).toBe('fail-stop');
    expect(ocen('Mysimba', 40, { weeks: 15, massPct: -4 }).status).toBe('before-window');
  });

  // P-OTYLOSC-PROG-DOKLADNY: (106,4 − 112) / 112 · 100 daje w obliczeniu −4,999999999999995, a ChPL mówi „co najmniej 5%”.
  it.each([
    ['Saxenda', 40, 'massPct', 5], ['Mysimba', 40, 'massPct', 5], ['Wegovy', 15, 'bmiPct', 5], ['Saxenda', 15, 'bmiPct', 4], ['Saxenda', 9, 'bmiPct', 4],
  ])('%s, %i lat: redukcja równa progowi jest osiągnięta przy każdej parze mas, a o 0,1 kg mniejsza — nie', (lek, wiek, pole, prog) => {
    expect(grupa(lek, wiek).group.thresholdPct).toBe(prog);
    // Z32 (2026-12-23): „odstawić” wymaga czasu na dawce podtrzymującej, więc podajemy go obok tygodni od włączenia
    // (Mysimba ma okno od włączenia i tego pola nie czyta).
    const status = (przed, po) => ocen(lek, wiek, { weeks: 60, weeksFromAnchor: 40, [pole]: ((po - przed) / przed) * 100 }).status;
    const rowne = [], tuzPonizej = [];
    for (let a = 400; a <= 1800; a += 1) if (!((a * (100 - prog)) % 100)) { // masy co 0,1 kg, obie dokładne
      const po = (a * (100 - prog)) / 100;
      rowne.push(status(a / 10, po / 10)); tuzPonizej.push(status(a / 10, (po + 1) / 10));
    }
    expect(rowne.length).toBeGreaterThan(50);
    expect(new Set(rowne)).toEqual(new Set(['pass']));
    expect(new Set(tuzPonizej)).toEqual(new Set(['fail-stop']));
  });

  it('żaden dorosły nie dostaje statusu „fail-benefit-risk" — to był ślad reguły spoza ChPL', () => {
    for (const nazwa of ['Wegovy', 'Saxenda', 'Mysimba', 'Mounjaro']) {
      for (const w of [12, 16, 26, 52]) {
        expect(ocen(nazwa, 40, { weeks: w, massPct: -1 }).status).not.toBe('fail-benefit-risk');
      }
    }
  });
});

describe('Kryteria pediatryczne zostają nietknięte', () => {
  it('semaglutyd 12–17 lat: BMI ≥5 % po 12 tyg., twardy stop', () => {
    const g = grupa('Wegovy', 15).group;
    expect(g.thresholdPct).toBe(5);
    expect(g.metric, 'ChPL mierzy u młodzieży BMI, nie masę ciała').toBe('bmiPct');
    expect(g.windowWeeks).toBe(12);
    expect(g.hardStop).toBe(true);
    // P-KOTWICA: 12 tygodni STOSOWANIA DAWKI 2,4 mg, czyli 28. tydzien od wlaczenia.
    expect(g.windowAnchor).toBe('dawka-podtrzymujaca');
    expect(ocen('Wegovy', 15, { weeksFromAnchor: 12, bmiPct: -5 }).status).toBe('pass');
    expect(ocen('Wegovy', 15, { weeksFromAnchor: 12, bmiPct: -4 }).status).toBe('fail-stop');
    expect(ocen('Wegovy', 15, { weeks: 12, bmiPct: -4 }).status).toBe('before-window');
    // Z32 (2026-12-23): 28 tygodni od wlaczenia bez dawki 2,4 mg we wpisach to brak danych, a nie „odstawic”.
    expect(ocen('Wegovy', 15, { weeks: 28, weeksFromAnchor: 12, bmiPct: -4 }).status).toBe('fail-stop');
    expect(ocen('Wegovy', 15, { weeks: 28, bmiPct: -4 }).status).toBe('insufficient-data');
  });

  it.each([[8, 'saxenda-6-11'], [15, 'saxenda-12-17']])(
    'liraglutyd, wiek %i: BMI albo Z-score ≥4 %% po 12 tyg.',
    (wiek, id) => {
      // Zweryfikowane na ChPL SAMEJ SAXENDY (EU-PI PL, 26.06.2025), pkt 4.1 — dokument
      // przekazany przez właściciela 2026-09-20. Do tej weryfikacji podstawą była ChPL
      // Triglyvy (inny preparat liraglutydu 6 mg/mL), a zgodność brzmienia punktu 4.1
      // dla dzieci była ZAŁOŻENIEM. Teraz jest odczytana:
      //   dzieci 6–<12 l.: „zmniejszenia wartości wskaźnika BMI lub Z-score BMI o co
      //     najmniej 4% po 12 tygodniach stosowania produktu w dawce 3,0 mg na dobę
      //     lub w maksymalnej dawce tolerowanej przez pacjenta";
      //   młodzież ≥12 l.: „zmniejszenia wartości wskaźnika BMI lub BMI z jednym
      //     odchyleniem standardowym o co najmniej 4% po 12 tygodniach [...]".
      // Stąd metryka, próg 4 %, okno 12 tygodni i kotwica w dawce podtrzymującej.
      const g = grupa('Saxenda', wiek).group;
      expect(g.id).toBe(id);
      expect(g.thresholdPct).toBe(4);
      expect(g.metric).toBe('bmiPctOrZscore');
      expect(g.hardStop).toBe(true);
      expect(g.windowWeeks, 'ChPL: „po 12 tygodniach stosowania"').toBe(12);
      expect(g.windowAnchor, 'ChPL: „w dawce 3,0 mg na dobę lub maks. tolerowanej"')
        .toBe('dawka-podtrzymujaca');
      // Kontrola negatywna wobec dorosłych: to NIE jest ta sama reguła. U dorosłych
      // ChPL mówi o 5 % POCZĄTKOWEJ MASY CIAŁA, u dzieci o 4 % BMI albo Z-score.
      const dorosly = grupa('Saxenda', 40).group;
      expect(dorosly.metric).toBe('massPct');
      expect(dorosly.thresholdPct).toBe(5);
    },
  );
});

describe('Kotwica okna oceny', () => {
  it.each([
    ['Saxenda', 40, 'dawka-podtrzymujaca'],
    ['Wegovy', 15, 'dawka-podtrzymujaca'],
    ['Mysimba', 40, 'start'],
  ])('%s (wiek %i): okno liczone od „%s"', (nazwa, wiek, kotwica) => {
    expect(grupa(nazwa, wiek).group.windowAnchor).toBe(kotwica);
  });

  it('grupa bez okna nie ma też kotwicy', () => {
    for (const nazwa of ['Wegovy', 'Mounjaro']) {
      const g = grupa(nazwa, 40).group;
      expect(g.windowWeeks).toBeNull();
      expect(g.windowAnchor).toBeNull();
    }
  });
});

describe('Zdania dla lekarza mają jedno źródło', () => {
  it('każda grupa niesie zdanie, a zdanieGrupy dobiera je po wieku', () => {
    for (const lek of K.CRITERIA) {
      for (const g of lek.groups) {
        expect(g.zdanie, `${g.id} bez zdania`).toBeTruthy();
      }
    }
    expect(K.zdanieGrupy('Saxenda', 40)).toContain('12 tyg.');
    expect(K.zdanieGrupy('Saxenda', 8)).toContain('Dzieci 6–11 lat');
    expect(K.zdanieGrupy('Mounjaro', 40)).toContain('ocena kliniczna');
    expect(K.zdanieGrupy('Mounjaro', 10), 'poniżej wskazania — brak grupy').toBeNull();
  });

  it('zdaniaLeku oddaje komplet zdań danego leku', () => {
    expect(K.zdaniaLeku('Saxenda')).toHaveLength(3);
    expect(K.zdaniaLeku('Mounjaro')).toHaveLength(1);
    expect(K.zdaniaLeku('nieistniejacy-lek')).toEqual([]);
  });

  // Z10 i Z17 (2026-12-16, ChPL Mysimby z EMA, pkt 4.1 i 4.2): zdanie dla lekarza ma regułę po 16 tygodniach i regułę
  // po roku, a zdanie dla pacjenta („Zalecenia dla pacjenta” w DocPro) stoi w tym samym module, w polu zdaniePacjenta.
  // Reguła po roku w brzmieniu „nie utrzymano utraty” — decyzja właściciela 2026-12-16 (PR #1321, wariant b): zdanie
  // polskiego pkt 4.2 o corocznej ocenie, Aneks II, ulotka pkt 1 i ChPL EN („not maintained”).
  it('Mysimba: reguła po 16 tygodniach i po roku w zdaniu dla lekarza, zdanie dla pacjenta z tego samego modułu', () => {
    const g = K.getCriterion('Mysimba', '', 40).group;
    expect(g.zdanie).toContain('16 tyg.');
    expect(g.zdanie).toContain('po upływie roku leczenie należy przerwać, jeśli nie utrzymano utraty co najmniej 5% początkowej masy ciała');
    expect(g.rule).toContain('jeśli nie utrzymano utraty co najmniej 5% początkowej masy ciała');
    expect(`${g.rule} ${g.zdanie}`, 'brzmienie przed decyzją właściciela nie wraca').not.toContain('nie nastąpiła utrata');
    expect(g.rule).toContain('po upływie roku leczenie należy przerwać');
    expect(g.rule.endsWith('.'), 'Karta dopisuje kropkę sama').toBe(false);
    expect(g.rule, 'kropka z wielką literą w środku ucięłaby linię „Przeglądu” Karty').not.toMatch(/\.\s+\p{Lu}/u);
    // Progi i terminy bez zmian (Z17: zmienia się tylko tekst).
    expect([g.windowWeeks, g.windowAnchor, g.metric, g.thresholdPct, g.hardStop]).toEqual([16, 'start', 'massPct', 5, true]);
    expect(K.zdaniaPacjentaLeku('Mysimba')).toEqual([
      'Po 16 tygodniach, a następnie raz w roku lekarz oceni, czy kontynuować leczenie. Lek odstawia się, jeśli masa ciała nie zmniejszyła się o co najmniej 5% masy początkowej.',
    ]);
    for (const lek of ['Wegovy', 'Saxenda', 'Mounjaro', 'nieistniejacy-lek']) expect(K.zdaniaPacjentaLeku(lek), lek).toEqual([]);
  });

  // Z10, Mysimba poniżej 18 lat (decyzja właściciela 2026-12-16, PR #1321): ChPL nie podaje kryterium
  // poniżej 18 lat (pkt 4.2: nie należy stosować), więc po potwierdzeniu stosowania poza ChPL pacjent dostaje termin
  // oceny bez progu 5% masy ciała. Wiek nieznany — jak u dorosłego.
  it('Mysimba: zdanie dla pacjenta zależy od wieku — poniżej 18 lat bez progu, wiek nieznany jak u dorosłego', () => {
    const DOROSLY = 'Po 16 tygodniach, a następnie raz w roku lekarz oceni, czy kontynuować leczenie. Lek odstawia się, jeśli masa ciała nie zmniejszyła się o co najmniej 5% masy początkowej.';
    const PONIZEJ_18 = 'Po 16 tygodniach, a następnie raz w roku lekarz oceni, czy kontynuować leczenie.';
    for (const wiek of [18, 40, 90]) expect(K.zdaniaPacjentaLeku('Mysimba', wiek), `wiek ${wiek}`).toEqual([DOROSLY]);
    for (const wiek of [0, 8, 15, 17, 17.99]) expect(K.zdaniaPacjentaLeku('Mysimba', wiek), `wiek ${wiek}`).toEqual([PONIZEJ_18]);
    for (const wiek of [undefined, null, NaN, Infinity, '15']) {
      expect(K.zdaniaPacjentaLeku('Mysimba', wiek), `wiek ${String(wiek)}`).toEqual([DOROSLY]);
    }
    // Zdanie bez progu to pierwsze zdanie zdania dla dorosłych — termin oceny ten sam.
    expect(DOROSLY.startsWith(`${PONIZEJ_18} `)).toBe(true);
    expect(PONIZEJ_18).not.toMatch(/5\s*%|odstawi/);
    // Inne leki: zdań dla pacjenta nie mają w żadnym wieku.
    for (const lek of ['Wegovy', 'Saxenda', 'Mounjaro']) {
      for (const wiek of [8, 15, 40, null]) expect(K.zdaniaPacjentaLeku(lek, wiek), `${lek} ${wiek}`).toEqual([]);
    }
  });

  // Z17: polska ChPL Saxendy dla młodzieży ma błędne tłumaczenie „BMI z jednym odchyleniem standardowym”;
  // ChPL EN („BMI z score”) i polska ChPL dla dzieci 6–11 lat mówią „Z-score BMI”.
  it('Saxenda 12–17 lat: „BMI lub Z-score BMI”, jak u dzieci 6–11 lat', () => {
    expect(K.zdanieGrupy('Saxenda', 14)).toContain('zmniejszenia BMI lub Z-score BMI o co najmniej 4%');
    expect(K.zdanieGrupy('Saxenda', 14)).not.toContain('odchylenie standardowe');
  });

  // Strażnik: warstwa UI nie może trzymać własnej kopii zdania ani własnej reguły.
  it('obesity_therapy.js nie zawiera żadnego zdania o ocenie odpowiedzi', () => {
    const ui = fs.readFileSync(path.join(korzen, 'obesity_therapy.js'), 'utf8')
      .replace(/\\u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
      .replace(/\\x([0-9a-fA-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));

    for (const lek of K.CRITERIA) {
      for (const g of lek.groups) {
        expect(ui, `kopia zdania ${g.id} w warstwie UI`).not.toContain(g.zdanie);
        if (g.zdaniePacjenta) expect(ui, `kopia zdania dla pacjenta ${g.id} w warstwie UI`).not.toContain(g.zdaniePacjenta);
      }
    }

    // Także pojedyncze zdania z modułu: kopia części zdania (np. drugie zdanie Z10 w „Informacjach dodatkowych”).
    const skladowe = (t) => String(t || '').split(/(?<=\.)\s+(?=\p{Lu})/u).filter((z) => z.length > 20);
    let zdan = 0;
    for (const lek of K.CRITERIA) {
      for (const g of lek.groups) {
        for (const z of [...skladowe(g.zdanie), ...skladowe(g.zdaniePacjenta)]) {
          zdan += 1;
          expect(ui, `kopia fragmentu ${g.id} w warstwie UI: ${z}`).not.toContain(z);
        }
      }
      // Zdanie leku dla wieku poza grupami (Mysimba poniżej 18 lat) — też tylko w module.
      if (lek.zdaniePacjentaBezKryterium) {
        expect(ui, `kopia zdania ${lek.drugKey} poza grupami w warstwie UI`).not.toContain(lek.zdaniePacjentaBezKryterium);
      }
    }
    // Samokontrola podziału: bez podziału zdan byłoby równe liczbie niepustych pól, a strażnik fragmentów nie sprawdzałby
    // niczego ponad pętlę wyżej.
    const pola = K.CRITERIA.flatMap((l) => l.groups).flatMap((g) => [g.zdanie, g.zdaniePacjenta]).filter(Boolean).length;
    expect(zdan, 'podział na zdania działa: strażnik sprawdza fragmenty, nie tylko całe pola').toBeGreaterThan(pola);
    expect(skladowe(K.zdaniaPacjentaLeku('Mysimba')[0]), 'zdanie Z10 dzieli się na dwa zdania').toHaveLength(2);

    // Próbki składane z kawałków, żeby ten plik nie wywracał własnego strażnika.
    const proba = (a, b) => a + b;
    for (const fraza of [proba('Zakończyć leczenie', ', jeśli'), proba('Rozważyć przerwanie', ' leczenia'),
      proba('Ocena odpowiedzi po 6', ' miesiącach'), proba('Po 1 roku leczenia', ': odstawić'),
      // Z2 i Z10 (2026-12-16): dawne zdania „Zaleceń dla pacjenta” o ocenie odpowiedzi, wpisane na stałe w warstwie UI.
      proba('Po 6 miesiącach leczenia lekarz', ' oceni'), proba('Po około 16 tygodniach', ' leczenia')]) {
      expect(ui, `własna reguła w warstwie UI: ${fraza}`).not.toContain(fraza);
    }

    // Kontrola pozytywna: strażnik naprawdę potrafi znaleźć tekst w tym pliku.
    expect(ui).toContain(proba('ObesityResponse', 'Criteria'));
  });
});
