import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

// „Zalecenia" leczenia otyłości — poprawki tekstów wg ChPL (Z1–Z3, Z5, Z10–Z19), 2026-12-16,
// decyzje właściciela z 2026-12-16 (plan `docs/OTYLOSC_DO_KARTY_PLAN.md`, tabela Z).
// Źródło: ChPL z EMA (EPAR), wersje dokumentów: Wegovy 26.10.2026, Saxenda 31.07.2025,
// Mysimba 07.10.2026, Mounjaro 21.09.2026 — pobrane 2026-12-16 (szczegóły w ALGORITHMS).
//
// Test woła PRAWDZIWĄ funkcję produkcyjną, która składa „Zalecenia" (`me` w
// `obesity_therapy.js`). Plik jest IIFE bez eksportów, więc test wycina jego treść między
// dwiema stałymi kotwicami i zwraca `me` — bez kopii tekstów ani logiki. Gdy kotwice się
// zmienią, test pada głośno (a nie przechodzi po cichu na starej kopii).
//
// Wszystkie dane pacjentów są syntetyczne.

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const POCZATEK = '(function(){"use strict";';
const KONIEC =
  'typeof window<"u"&&typeof window.vildaOnReady=="function"?window.vildaOnReady("obesity-therapy:init",Z)';

function zaladuj({ zKryteriami = true } = {}) {
  const okno = zKryteriami ? loadBrowserScript('obesity_response_criteria.js', {}) : {};
  const src = fs.readFileSync(path.join(ROOT, 'obesity_therapy.js'), 'utf8');
  if (!src.startsWith(POCZATEK) || src.split(KONIEC).length !== 2) {
    throw new Error('obesity_therapy.js: zmieniły się kotwice IIFE — zaktualizuj ten test');
  }
  const cialo = src.slice(POCZATEK.length, src.indexOf(KONIEC));
  const api = new Function('window', 'document', 'navigator', `"use strict";${cialo}\nreturn { me, C };`)(
    okno,
    {},
    {},
  );
  return { ...api, okno };
}

const PRZYPADKI = {
  wegovyDorosly: ['semaglutide', 'wegovy', 40, 120, 200],
  wegovyMlodziez: ['semaglutide', 'wegovy', 14, 60.1, 160],
  wegovyBezWieku: ['semaglutide', 'wegovy', null, null, null],
  wegovy17: ['semaglutide', 'wegovy', 17, 70, 170],
  wegovy18: ['semaglutide', 'wegovy', 18, 70, 170],
  saxendaDorosly: ['liraglutide', 'saxenda', 40, 120, 200],
  saxendaDziecko: ['liraglutide', 'saxenda', 8, 44.9, 150],
  saxendaMlodziez: ['liraglutide', 'saxenda', 14, 70, 165],
  saxenda17: ['liraglutide', 'saxenda', 17, 70, 170],
  saxenda18: ['liraglutide', 'saxenda', 18, 70, 170],
  saxendaBezWieku: ['liraglutide', 'saxenda', null, null, null],
  mysimbaDorosly: ['naltrexone_bupropion', 'mysimba', 40, 120, 200],
  mysimba15: ['naltrexone_bupropion', 'mysimba', 15, 90, 165],
  mysimba17: ['naltrexone_bupropion', 'mysimba', 17, 90, 170],
  mysimba18: ['naltrexone_bupropion', 'mysimba', 18, 90, 170],
  mysimbaBezWieku: ['naltrexone_bupropion', 'mysimba', null, null, null],
  mounjaroDorosly: ['tirzepatide', 'mounjaro', 40, 120, 200],
  mounjaroMlodziez: ['tirzepatide', 'mounjaro', 15, 80, 170],
};

let API;
beforeAll(() => {
  API = zaladuj();
});

function zalecenia(nazwa, api = API, opcje = { offLabel: false }) {
  const [substancja, preparat, wiek, masa, wzrost] = PRZYPADKI[nazwa];
  const bmi = masa && wzrost ? masa / (wzrost / 100) ** 2 : null;
  return api.me(substancja, preparat, { ageYears: wiek, weightKg: masa, heightCm: wzrost, bmi }, opcje);
}

// Punkty numerowane „Zaleceń" (bez nagłówka i punktorów pod punktami).
const punkty = (r) => r.plainText.split('\n').filter((l) => /^\d+\. /.test(l));

describe('Z1 — Wegovy: dawka podtrzymująca 2,4 mg; 7,2 mg tylko jako opcja u dorosłych', () => {
  it('dorosły: schemat kończy się na 2,4 mg (dawka podtrzymująca), bez punktora 7,2 mg', () => {
    const r = zalecenia('wegovyDorosly');
    expect(r.plainText).toContain(
      'Dawkę początkową należy stopniowo zwiększać w czasie 16 tygodni do osiągnięcia dawki podtrzymującej 2,4 mg raz na tydzień wg następującego schematu:',
    );
    expect(r.plainText).toContain('tyg. 17+: 2,4 mg (dawka podtrzymująca)');
    expect(r.plainText, 'dawna treść „po 16 tygodniach 7,2 mg" nie wraca').not.toMatch(/podtrzymującej 7,2 mg/);
    expect(r.plainText).not.toMatch(/•\s*[^\n]*7,2 mg/);
  });

  it('dorosły: zdanie o 7,2 mg dosłownie z ChPL (pkt 4.2), jako osobny punkt', () => {
    const r = zalecenia('wegovyDorosly');
    expect(punkty(r)).toContain(
      '4. W razie potrzeby, u osób dorosłych z BMI wynoszącym ≥30 kg/m² na początku leczenia, dawkę można zwiększyć do 7,2 mg raz na tydzień po co najmniej 4 tygodniach stosowania dawki 2,4 mg. W przypadku braku poprawy klinicznej dotyczącej masy ciała podczas stosowania dawki 7,2 mg, dawkę należy zmniejszyć do 2,4 mg raz na tydzień.',
    );
  });

  it('młodzież: bez 7,2 mg; zdanie ChPL o dawkach >2,4 mg', () => {
    const r = zalecenia('wegovyMlodziez');
    expect(r.plainText).not.toContain('7,2 mg');
    expect(punkty(r)).toContain(
      '4. Dawkę należy zwiększać do 2,4 mg (dawka podtrzymująca) lub do maksymalnej dawki tolerowanej przez pacjenta. Nie jest zalecane stosowanie dawek większych niż 2,4 mg na tydzień.',
    );
  });

  it('wiek nieznany: jak u dorosłego (dotychczasowa konwencja modułu)', () => {
    const r = zalecenia('wegovyBezWieku');
    expect(r.plainText).toContain('do osiągnięcia dawki podtrzymującej 2,4 mg');
    expect(r.plainText).toContain('dawkę można zwiększyć do 7,2 mg');
  });

  it('wiersz 7,2 mg zostaje w danych schematu (podpowiedzi dawek monitora), ale nie w Zaleceniach', () => {
    const r = zalecenia('wegovyDorosly');
    expect(r.dosingHtml, 'tabela dawkowania w oknie ma nadal wiersz opcjonalny').toMatch(/7,2 mg/);
  });
});

describe('Z2 — Mounjaro: bez terminu oceny, którego nie ma w ChPL', () => {
  it('nie ma zdania „po 6 miesiącach lekarz oceni"', () => {
    for (const nazwa of ['mounjaroDorosly', 'mounjaroMlodziez']) {
      const r = zalecenia(nazwa);
      expect(r.plainText, nazwa).not.toMatch(/6 miesi/);
      expect(r.infoList.join('\n'), nazwa).not.toMatch(/6 miesi/);
    }
  });
});

describe('Z3 — Saxenda: „dawka podtrzymująca" bez podwójnego nawiasu', () => {
  it('ostatni wiersz schematu', () => {
    const r = zalecenia('saxendaDorosly');
    expect(r.plainText).toContain('tydz. 5+: 3,0 mg na dobę (dawka podtrzymująca)');
    expect(r.plainText).not.toContain('(docelowa)');
    expect(r.dosingHtml).not.toContain('(docelowa)');
  });
});

describe('Z5 — „Informacje dodatkowe" bez powtórzeń', () => {
  it.each(Object.keys(PRZYPADKI))('%s: każde zdanie najwyżej raz', (nazwa) => {
    const lista = zalecenia(nazwa).infoList;
    expect(new Set(lista).size).toBe(lista.length);
  });

  it('Mysimba: zdanie kryterium z ChPL pojawia się dokładnie raz', () => {
    const lista = zalecenia('mysimbaDorosly').infoList;
    expect(lista.filter((x) => x.startsWith('Lek należy odstawić po 16 tyg.'))).toHaveLength(1);
  });
});

describe('Z10 + Z17 — Mysimba: ocena po 16 tygodniach i raz w roku, z modułu kryteriów', () => {
  it('zdanie dla pacjenta pochodzi z obesity_response_criteria.js (jedno źródło)', () => {
    const r = zalecenia('mysimbaDorosly');
    const zdanie = API.okno.ObesityResponseCriteria.zdaniaPacjentaLeku('mysimba')[0];
    expect(zdanie).toBe(
      'Po 16 tygodniach, a następnie raz w roku lekarz oceni, czy kontynuować leczenie. Lek odstawia się, jeśli masa ciała nie zmniejszyła się o co najmniej 5% masy początkowej.',
    );
    expect(punkty(r)).toContain(`5. ${zdanie}`);
    expect(r.plainText).not.toContain('Po około 16 tygodniach');
  });

  it('bez modułu kryteriów punkt znika (nie ma zapasowej kopii w obesity_therapy.js)', () => {
    const bez = zaladuj({ zKryteriami: false });
    const r = zalecenia('mysimbaDorosly', bez);
    expect(r.plainText).not.toMatch(/16 tygodniach/);
    expect(punkty(r).map((l) => l.replace(/^\d+\. /, ''))).toEqual([
      'Mysimba (naltrekson/bupropion) – lek należy przyjmować:',
      'Dawka początkowa to 1 tabletka rano przez 1 tydzień.',
      'Dawkę należy stopniowo zwiększać w ciągu 4 tygodni do dawki docelowej 2 tabletki rano i 2 tabletki wieczorem (maks. 4 tabletki/dobę) wg następującego schematu:',
      'Jeśli pominięto dawkę: nie należy stosować dawki podwójnej; przyjąć następną dawkę o zwykłej porze.',
      'Terapię należy traktować jako uzupełnienie leczenia choroby otyłościowej obok diety z deficytem kalorycznym oraz zwiększonej aktywności fizycznej.',
    ]);
  });

  // Decyzja właściciela 2026-12-16 (PR #1321): poniżej 18 lat (stosowanie poza ChPL) termin oceny bez progu 5%;
  // od 18 lat i przy nieznanym wieku — pełne zdanie grupy dorosłych.
  it('poniżej 18 lat: termin oceny bez progu 5%; od 18 lat i przy nieznanym wieku — zdanie dla dorosłych', () => {
    const DOROSLY = 'Po 16 tygodniach, a następnie raz w roku lekarz oceni, czy kontynuować leczenie. Lek odstawia się, jeśli masa ciała nie zmniejszyła się o co najmniej 5% masy początkowej.';
    const PONIZEJ_18 = 'Po 16 tygodniach, a następnie raz w roku lekarz oceni, czy kontynuować leczenie.';
    for (const nazwa of ['mysimba15', 'mysimba17']) {
      const r = zalecenia(nazwa);
      expect(punkty(r), nazwa).toContain(`5. ${PONIZEJ_18}`);
      expect(r.plainText, nazwa).not.toContain('Lek odstawia się');
      expect(r.plainText, nazwa).not.toContain('5% masy początkowej');
      expect(r.plainText, nazwa).not.toContain('Po około 16 tygodniach');
    }
    for (const nazwa of ['mysimba18', 'mysimbaBezWieku', 'mysimbaDorosly']) {
      expect(punkty(zalecenia(nazwa)), nazwa).toContain(`5. ${DOROSLY}`);
    }
  });

  // W DocPro „Zalecenia” poniżej 18 lat powstają dopiero po potwierdzeniu stosowania poza ChPL — wtedy pkt 1 to zdanie
  // o stosowaniu poza ChPL, a zdanie o ocenie jest pkt 6 (tak jak w tabeli przypadków w ALGORITHMS).
  it('poniżej 18 lat po potwierdzeniu stosowania poza ChPL: pkt 1 o stosowaniu poza ChPL, pkt 6 termin oceny bez progu', () => {
    const PONIZEJ_18 = 'Po 16 tygodniach, a następnie raz w roku lekarz oceni, czy kontynuować leczenie.';
    for (const nazwa of ['mysimba15', 'mysimba17']) {
      const r = zalecenia(nazwa, API, { offLabel: true });
      expect(punkty(r)[0], nazwa).toBe('1. Stosowanie poza wskazaniami rejestracyjnymi ChPL dla wieku pacjenta — decyzja lekarza.');
      expect(punkty(r), nazwa).toContain(`6. ${PONIZEJ_18}`);
      expect(r.plainText, nazwa).not.toContain('Lek odstawia się');
      expect(r.plainText, nazwa).not.toContain('5% masy początkowej');
    }
  });

  it('informacja dla lekarza ma regułę roczną z ChPL pkt 4.2', () => {
    const lista = zalecenia('mysimbaDorosly').infoList;
    expect(lista.join('\n')).toContain(
      'a po upływie roku leczenie należy przerwać, jeśli nie utrzymano utraty co najmniej 5% początkowej masy ciała — ChPL, pkt 4.1 i 4.2.',
    );
  });
});

describe('Z11, Z12 — zdania o tolerancji i objawach przypisane do grupy wiekowej', () => {
  it('Saxenda dorosły: zakończenie leczenia przy złej tolerancji, dosłownie z ChPL', () => {
    const r = zalecenia('saxendaDorosly');
    expect(punkty(r)).toContain(
      '4. Jeśli przez kolejne dwa tygodnie po zwiększeniu dawki produkt jest źle tolerowany, należy rozważyć zakończenie leczenia.',
    );
  });

  it.each(['saxendaDziecko', 'saxendaMlodziez'])('Saxenda %s: zwiększanie do 3,0 mg lub dawki tolerowanej', (nazwa) => {
    const r = zalecenia(nazwa);
    expect(punkty(r)).toContain(
      '4. Dawkę należy stopniowo zwiększać aż do osiągnięcia dawki wynoszącej 3,0 mg (dawka podtrzymująca) lub do maksymalnej dawki tolerowanej przez pacjenta.',
    );
    expect(r.plainText).not.toContain('zakończenie leczenia');
  });

  it('Saxenda: informacje dodatkowe mają oba zdania, każde z grupą wiekową', () => {
    const info = zalecenia('saxendaDorosly').infoList;
    expect(info).toContain(
      'Dorośli: jeśli przez kolejne dwa tygodnie po zwiększeniu dawki produkt jest źle tolerowany, należy rozważyć zakończenie leczenia (ChPL, pkt 4.2).',
    );
    expect(info).toContain(
      'Dzieci 6–11 lat i młodzież 12–17 lat: dawkę należy stopniowo zwiększać aż do osiągnięcia dawki 3,0 mg (dawka podtrzymująca) lub do maksymalnej dawki tolerowanej przez pacjenta (ChPL, pkt 4.2).',
    );
  });

  it('Wegovy: zdanie o objawach z przewodu pokarmowego tylko u dorosłych', () => {
    const dorosly = zalecenia('wegovyDorosly');
    expect(punkty(dorosly)).toContain(
      '5. W przypadku wystąpienia poważnych objawów ze strony układu pokarmowego, można rozważyć opóźnienie zwiększenia dawki lub powrót do poprzedniej dawki do czasu, aż objawy ulegną złagodzeniu.',
    );
    expect(zalecenia('wegovyMlodziez').plainText).not.toContain('objawów ze strony układu pokarmowego');
    expect(dorosly.infoList.some((x) => x.startsWith('Dorośli: w razie poważnych objawów'))).toBe(true);
  });

  it('Mounjaro: bez zdania o objawach z przewodu pokarmowego (nie ma go w ChPL pkt 4.2)', () => {
    for (const nazwa of ['mounjaroDorosly', 'mounjaroMlodziez']) {
      expect(zalecenia(nazwa).plainText, nazwa).not.toContain('ze strony układu pokarmowego');
    }
  });
});

// Punkty zależne od wieku — dokładnie te, w obie strony i na brzegu 17|18 lat. Wiek nieznany jak u dorosłego
// (dotychczasowa konwencja modułu; dotyczy Z1, Z11 i Z12 — także Saxendy, wskazanej od 6 lat).
describe('Z1, Z11, Z12 — punkty zależne od wieku: dokładnie te (brzeg 17|18, wiek nieznany)', () => {
  const W_DOR = [
    '4. W razie potrzeby, u osób dorosłych z BMI wynoszącym ≥30 kg/m² na początku leczenia, dawkę można zwiększyć do 7,2 mg raz na tydzień po co najmniej 4 tygodniach stosowania dawki 2,4 mg. W przypadku braku poprawy klinicznej dotyczącej masy ciała podczas stosowania dawki 7,2 mg, dawkę należy zmniejszyć do 2,4 mg raz na tydzień.',
    '5. W przypadku wystąpienia poważnych objawów ze strony układu pokarmowego, można rozważyć opóźnienie zwiększenia dawki lub powrót do poprzedniej dawki do czasu, aż objawy ulegną złagodzeniu.',
  ];
  const W_MLO = [
    '4. Dawkę należy zwiększać do 2,4 mg (dawka podtrzymująca) lub do maksymalnej dawki tolerowanej przez pacjenta. Nie jest zalecane stosowanie dawek większych niż 2,4 mg na tydzień.',
  ];
  const S_DOR = [
    '4. Jeśli przez kolejne dwa tygodnie po zwiększeniu dawki produkt jest źle tolerowany, należy rozważyć zakończenie leczenia.',
  ];
  const S_MLO = [
    '4. Dawkę należy stopniowo zwiększać aż do osiągnięcia dawki wynoszącej 3,0 mg (dawka podtrzymująca) lub do maksymalnej dawki tolerowanej przez pacjenta.',
  ];
  it.each([
    ['wegovyDorosly', W_DOR], ['wegovy18', W_DOR], ['wegovyBezWieku', W_DOR],
    ['wegovy17', W_MLO], ['wegovyMlodziez', W_MLO],
    ['saxendaDorosly', S_DOR], ['saxenda18', S_DOR], ['saxendaBezWieku', S_DOR],
    ['saxenda17', S_MLO], ['saxendaMlodziez', S_MLO], ['saxendaDziecko', S_MLO],
  ])('%s', (nazwa, oczekiwane) => {
    expect(punkty(zalecenia(nazwa)).slice(3, -2)).toEqual(oczekiwane);
  });
});

describe('Z13, Z14 — tempo zwiększania dawki w informacjach dodatkowych', () => {
  it('Wegovy: co 4 tygodnie', () => {
    expect(zalecenia('wegovyDorosly').infoList).toContain('Zwiększanie dawki co 4 tygodnie.');
  });

  it('Saxenda: zwykle co tydzień', () => {
    expect(zalecenia('saxendaDorosly').infoList).toContain('Zwiększanie dawki zwykle co tydzień (0,6 mg → 3,0 mg).');
  });
});

describe('Z11, Z13, Z14 — usunięte zdania nie wracają (także jako osobny element listy)', () => {
  it.each(Object.keys(PRZYPADKI))('%s', (nazwa) => {
    const r = zalecenia(nazwa);
    const calosc = [r.plainText, ...r.infoList].join('\n');
    expect(calosc, 'Z11').not.toContain('nie jest tolerowana');
    expect(calosc, 'Z13').not.toContain('kolejnego zwiększenia o 4 tygodnie');
    expect(calosc, 'Z14').not.toContain('o dodatkowy tydzień');
  });
});

describe('Z15 — Wegovy: pominięcie więcej niż jednej dawki', () => {
  it('zdanie ChPL dopisane do punktu o pominiętej dawce', () => {
    for (const nazwa of ['wegovyDorosly', 'wegovyMlodziez']) {
      expect(zalecenia(nazwa).plainText, nazwa).toContain(
        'Jeżeli pominięto więcej dawek, należy rozważyć zmniejszenie dawki, którą ponownie rozpocznie się leczenie.',
      );
    }
  });
});

describe('Z16 — Mounjaro: miejsce wstrzyknięcia', () => {
  it('ramię tylko wtedy, gdy wstrzykuje inna osoba', () => {
    const r = zalecenia('mounjaroDorosly');
    expect(r.plainText).toContain(
      'podskórnie w brzuch lub udo; w tylną powierzchnię górnej części ramienia lek powinna wstrzyknąć inna osoba.',
    );
    expect(r.plainText).not.toContain('brzuch, udo lub ramię');
    expect(r.infoList).toContain(
      'Podanie podskórne w brzuch lub udo; w tylną powierzchnię górnej części ramienia wstrzykuje inna osoba (ChPL, pkt 4.2). Raz na tydzień, o dowolnej porze, z posiłkiem lub bez.',
    );
    expect(r.infoList.join('\n')).not.toContain('brzuch/udo/ramię');
  });

  it('Wegovy i Saxenda bez zmian: brzuch, udo lub ramię', () => {
    expect(zalecenia('wegovyDorosly').plainText).toContain('podskórnie w brzuch, udo lub ramię.');
    expect(zalecenia('saxendaDorosly').plainText).toContain('podskórnie w brzuch, udo lub ramię.');
  });
});

describe('Z18 — Mounjaro poniżej 18 lat', () => {
  it('„brak wskazania w kontroli masy ciała", nie „brak wskazania pediatrycznego"', () => {
    const info = zalecenia('mounjaroMlodziez').infoList;
    expect(info).toContain('Brak wskazania w kontroli masy ciała poniżej 18 lat (ChPL, pkt 4.1).');
    expect(info.join('\n')).not.toMatch(/pediatryczn/);
    expect(info[0]).toBe('Tirzepatyd (Mounjaro) nie jest zarejestrowany do leczenia otyłości < 18 r.ż. (ChPL, pkt 4.1).');
  });
});

describe('Z19 — Mysimba: tabletki z posiłkiem', () => {
  it('brzmienie ChPL zamiast „unikać posiłków wysokotłuszczowych"', () => {
    const r = zalecenia('mysimbaDorosly');
    expect(r.plainText).toContain('tabletki najlepiej przyjmować podczas posiłku.');
    expect(r.plainText).not.toMatch(/wysokotłuszcz/);
  });
});

describe('Z17 — Saxenda 12–17 lat: „Z-score BMI"', () => {
  it('zdanie kryterium z ChPL w informacjach dodatkowych', () => {
    expect(zalecenia('saxendaMlodziez').infoList.join('\n')).toContain(
      'Młodzież 12–17 lat: leczenie należy przerwać i poddać ocenie, jeśli nie stwierdzono zmniejszenia BMI lub Z-score BMI o co najmniej 4%',
    );
  });
});
