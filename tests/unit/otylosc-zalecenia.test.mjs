import { beforeAll, describe, expect, it } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';
import { zaladujZalecenia } from '../support/zalecenia-otylosci.mjs';

// „Zalecenia" leczenia otyłości — poprawki tekstów wg ChPL (Z1–Z3, Z5, Z10–Z19), 2026-12-16, oraz Z20–Z27,
// 2026-12-17; decyzje właściciela z 2026-12-16 (plan `docs/OTYLOSC_DO_KARTY_PLAN.md`, tabela Z).
// Źródło: ChPL z EMA (EPAR), wersje dokumentów: Wegovy 26.10.2026, Saxenda 31.07.2025,
// Mysimba 07.10.2026, Mounjaro 21.09.2026 — pobrane 2026-12-16 (szczegóły w ALGORITHMS).
//
// Test woła PRAWDZIWĄ funkcję produkcyjną, która składa „Zalecenia" (`buildPlan` w `obesity_therapy.js`), przez
// wspólne wczytanie z `tests/support/zalecenia-otylosci.mjs` — bez kopii tekstów ani logiki.
//
// Wszystkie dane pacjentów są syntetyczne.

function zaladuj({ zKryteriami = true } = {}) {
  const okno = zKryteriami ? loadBrowserScript('obesity_response_criteria.js', {}) : {};
  return { ...zaladujZalecenia(okno), okno };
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
  return api.buildPlan(substancja, preparat, { ageYears: wiek, weightKg: masa, heightCm: wzrost, bmi }, opcje);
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
    expect(punkty(r)).toContain(`6. ${zdanie}`);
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
      'O chorobie nerek lub wątroby należy powiedzieć lekarzowi przed rozpoczęciem leczenia. Zależnie od jej nasilenia lekarz może zalecić mniejszą dawkę albo zdecydować, że ten lek nie jest odpowiedni.',
      'Jeśli pominięto dawkę: pominiętej dawki nie przyjmować, a kolejną dawkę przyjąć o zwykłej porze. Nie należy stosować dawki podwójnej w celu uzupełnienia pominiętej dawki.',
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
      expect(punkty(r), nazwa).toContain(`6. ${PONIZEJ_18}`);
      expect(r.plainText, nazwa).not.toContain('Lek odstawia się');
      expect(r.plainText, nazwa).not.toContain('5% masy początkowej');
      expect(r.plainText, nazwa).not.toContain('Po około 16 tygodniach');
    }
    for (const nazwa of ['mysimba18', 'mysimbaBezWieku', 'mysimbaDorosly']) {
      expect(punkty(zalecenia(nazwa)), nazwa).toContain(`6. ${DOROSLY}`);
    }
  });

  // W DocPro „Zalecenia” poniżej 18 lat powstają dopiero po potwierdzeniu stosowania poza ChPL — wtedy pkt 1 to zdanie
  // o stosowaniu poza ChPL, a zdanie o ocenie jest pkt 7 (tak jak w tabeli przypadków w ALGORITHMS).
  it('poniżej 18 lat po potwierdzeniu stosowania poza ChPL: pkt 1 o stosowaniu poza ChPL, pkt 7 termin oceny bez progu', () => {
    const PONIZEJ_18 = 'Po 16 tygodniach, a następnie raz w roku lekarz oceni, czy kontynuować leczenie.';
    for (const nazwa of ['mysimba15', 'mysimba17']) {
      const r = zalecenia(nazwa, API, { offLabel: true });
      expect(punkty(r)[0], nazwa).toBe('1. Stosowanie poza wskazaniami rejestracyjnymi ChPL dla wieku pacjenta — decyzja lekarza.');
      expect(punkty(r), nazwa).toContain(`7. ${PONIZEJ_18}`);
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

  it('Saxenda: co najmniej co tydzień (Z25)', () => {
    expect(zalecenia('saxendaDorosly').infoList).toContain(
      'Zwiększanie dawki o 0,6 mg w odstępach co najmniej tygodniowych (0,6 mg → 3,0 mg) (ChPL, pkt 4.2).',
    );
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

// Z20–Z27 — tabela przypadków (propozycje przyjęte przez właściciela 2026-12-16; brzmienia zaakceptowane 2026-12-17).
// Każdy wiersz: przypadek, gdzie szukać (Zalecenia = tekst do skopiowania, info = „Informacje dodatkowe”,
// kwalifikacja = ramka „Kwalifikacja / uwagi wg ChPL”), zdanie, które MA być, i zdanie, którego NIE MA być.
const Z_NOWE = {
  Z20: 'Nie stosować równocześnie z innymi agonistami receptora GLP‑1.',
  Z21_SAX: 'miejsce wstrzyknięcia należy zawsze zmieniać.',
  Z21_MOU: 'miejsce wstrzyknięcia każdej dawki należy zmieniać rotacyjnie; warto wybrać stały dzień tygodnia.',
  Z21_WEG: 'miejsce wstrzyknięcia można zmieniać; warto wybrać stały dzień tygodnia.',
  // Brzmienie z Z31 (2026-12-23) zastąpiło „– poza wskazaniem ChPL.” z Z22.
  Z22: 'Uwaga: BMI <27 kg/m² – rozpoczęcie leczenia byłoby poza wskazaniem ChPL. U pacjenta już leczonego liczy się BMI na początku leczenia.',
  Z23: 'Jeśli pominięto dawkę: pominiętej dawki nie przyjmować, a kolejną dawkę przyjąć o zwykłej porze. Nie należy stosować dawki podwójnej w celu uzupełnienia pominiętej dawki.',
  Z24_DZ: 'Terapię należy traktować jako uzupełnienie leczenia choroby otyłościowej obok zdrowego sposobu odżywiania oraz zwiększonego wysiłku fizycznego.',
  Z24_DOR: 'Terapię należy traktować jako uzupełnienie leczenia choroby otyłościowej obok diety z deficytem kalorycznym oraz zwiększonej aktywności fizycznej.',
  Z25: 'Zwiększanie dawki o 0,6 mg w odstępach co najmniej tygodniowych (0,6 mg → 3,0 mg) (ChPL, pkt 4.2).',
  Z26: 'Poniżej 18 lat ChPL podaje dawkowanie tylko w cukrzycy typu 2, od 10 lat: maks. 10 mg (ostrożnie przy 10 mg u dzieci <60 kg) (ChPL, pkt 4.2).',
  Z27: 'Mysimba: ChPL — nie należy stosować poniżej 18 lat (pkt 4.2).',
};

// BMI <27 kg/m² u dorosłego (masa 70 kg, wzrost 170 cm → BMI 24,2) dla każdej substancji.
Object.assign(PRZYPADKI, {
  wegovyBmi24: ['semaglutide', 'wegovy', 40, 70, 170],
  saxendaBmi24: ['liraglutide', 'saxenda', 40, 70, 170],
  mysimbaBmi24: ['naltrexone_bupropion', 'mysimba', 40, 70, 170],
  mounjaroBmi24: ['tirzepatide', 'mounjaro', 40, 70, 170],
  mounjaro8: ['tirzepatide', 'mounjaro', 8, 40, 130],
  mounjaro17: ['tirzepatide', 'mounjaro', 17, 80, 170],
  saxenda5: ['liraglutide', 'saxenda', 5, 30, 110],
  mounjaro18: ['tirzepatide', 'mounjaro', 18, 80, 170],
  mounjaroBezWieku: ['tirzepatide', 'mounjaro', null, null, null],
});

const ZALECENIA = (r) => r.plainText;
const INFO = (r) => r.infoList.join('\n');
// Numer punktu zależy od tego, czy jest punkt o stosowaniu poza ChPL — porównujemy treść punktów bez numerów.
const PUNKTY = (r) => punkty(r).map((l) => l.replace(/^\d+\. /, '')).join('\n');
const OSTATNI_PUNKT = (r) => punkty(r).slice(-1)[0].replace(/^\d+\. /, '');

describe('Z20–Z27 — tabela przypadków', () => {
  it.each([
    // [Z, przypadek, gdzie, MA być (null = nic), NIE MA być (null = nic), opcje]
    ['Z20', 'mounjaroDorosly', INFO, null, Z_NOWE.Z20],
    ['Z20', 'mounjaroMlodziez', INFO, null, Z_NOWE.Z20],
    ['Z20 — Wegovy bez zmian (jest w ChPL)', 'wegovyDorosly', INFO, Z_NOWE.Z20, null],
    ['Z20 — Saxenda bez zmian (jest w ChPL)', 'saxendaDorosly', INFO, Z_NOWE.Z20, null],
    ['Z21', 'saxendaDorosly', ZALECENIA, `•\t${Z_NOWE.Z21_SAX}`, 'miejsce wstrzyknięcia można zmieniać'],
    ['Z21', 'saxendaDziecko', ZALECENIA, `•\t${Z_NOWE.Z21_SAX}`, 'miejsce wstrzyknięcia można zmieniać'],
    ['Z21', 'mounjaroDorosly', ZALECENIA, `•\t${Z_NOWE.Z21_MOU}`, 'miejsce wstrzyknięcia można zmieniać'],
    ['Z21 — Wegovy bez zmian (ChPL: „można zmieniać”)', 'wegovyDorosly', ZALECENIA, `•\t${Z_NOWE.Z21_WEG}`, null],
    ['Z22', 'wegovyBmi24', INFO, Z_NOWE.Z22, 'szczególnych przesłanek'],
    ['Z22', 'saxendaBmi24', INFO, Z_NOWE.Z22, 'szczególnych przesłanek'],
    ['Z22', 'mysimbaBmi24', INFO, Z_NOWE.Z22, 'szczególnych przesłanek'],
    ['Z22', 'mounjaroBmi24', INFO, Z_NOWE.Z22, 'szczególnych przesłanek'],
    ['Z23', 'mysimbaDorosly', PUNKTY, Z_NOWE.Z23, 'przyjąć następną dawkę'],
    ['Z23 — tabela dawkowania w oknie', 'mysimbaDorosly', (r) => r.dosingHtml, 'pominiętej dawki nie przyjmować', null],
    ['Z24', 'saxendaDziecko', OSTATNI_PUNKT, Z_NOWE.Z24_DZ, 'deficytem kalorycznym'],
    ['Z24', 'saxendaMlodziez', OSTATNI_PUNKT, Z_NOWE.Z24_DZ, 'deficytem kalorycznym'],
    ['Z24', 'saxenda17', OSTATNI_PUNKT, Z_NOWE.Z24_DZ, 'deficytem kalorycznym'],
    ['Z24 — dorosły bez zmian', 'saxenda18', OSTATNI_PUNKT, Z_NOWE.Z24_DOR, 'zdrowego sposobu odżywiania'],
    // Poniżej 6 lat (Saxenda poza ChPL) ChPL nie ma własnego brzmienia — brzmienie dla dzieci 6–<12 lat.
    ['Z24 — poniżej 6 lat (poza ChPL) jak dzieci', 'saxenda5', OSTATNI_PUNKT, Z_NOWE.Z24_DZ, 'deficytem kalorycznym'],
    // Wiek nieznany = null (getUserContext() w DocPro daje null albo liczbę skończoną).
    ['Z24 — wiek nieznany jak u dorosłego', 'saxendaBezWieku', OSTATNI_PUNKT, Z_NOWE.Z24_DOR, 'zdrowego sposobu odżywiania'],
    ['Z24 — Wegovy 12–17 bez zmian (ChPL: dieta o obniżonej wartości kalorycznej)', 'wegovyMlodziez', ZALECENIA, Z_NOWE.Z24_DOR, 'zdrowego sposobu odżywiania'],
    ['Z24 — Mounjaro poniżej 18 bez zmian', 'mounjaroMlodziez', ZALECENIA, Z_NOWE.Z24_DOR, 'zdrowego sposobu odżywiania'],
    ['Z24 — Mysimba poniżej 18 bez zmian', 'mysimba15', ZALECENIA, Z_NOWE.Z24_DOR, 'zdrowego sposobu odżywiania'],
    ['Z25', 'saxendaDorosly', INFO, Z_NOWE.Z25, 'zwykle co tydzień'],
    ['Z25', 'saxendaDziecko', INFO, Z_NOWE.Z25, 'zwykle co tydzień'],
    ['Z26', 'mounjaroMlodziez', INFO, Z_NOWE.Z26, null],
    ['Z26', 'mounjaro17', INFO, Z_NOWE.Z26, null],
    ['Z26 — poniżej 10 lat to samo zdanie (mówi „od 10 lat”)', 'mounjaro8', INFO, Z_NOWE.Z26, null],
    ['Z26 — od 18 lat nie ma', 'mounjaro18', INFO, null, Z_NOWE.Z26],
    ['Z26 — wiek nieznany nie ma', 'mounjaroBezWieku', INFO, null, Z_NOWE.Z26],
    ['Z26 — dorosły nie ma', 'mounjaroDorosly', INFO, null, Z_NOWE.Z26],
    ['Z27', 'mysimba15', INFO, Z_NOWE.Z27, 'nie jest zarejestrowana'],
    ['Z27', 'mysimba17', INFO, Z_NOWE.Z27, 'nie jest zarejestrowana'],
    ['Z27 — od 18 lat nie ma', 'mysimba18', INFO, null, Z_NOWE.Z27],
  ])('%s: %s', (_z, nazwa, gdzie, ma, nieMa) => {
    for (const opcje of [{ offLabel: false }, { offLabel: true }]) {
      const tekst = gdzie(zalecenia(nazwa, API, opcje));
      if (ma) expect(tekst, `${nazwa} ${JSON.stringify(opcje)}`).toContain(ma);
      if (nieMa) expect(tekst, `${nazwa} ${JSON.stringify(opcje)}`).not.toContain(nieMa);
    }
  });

  it('Z26 i Z27 są też w ramce „Kwalifikacja / uwagi wg ChPL” (ta sama funkcja kwalifikacji)', () => {
    expect(API.OBESITY_THERAPIES.tirzepatide.eligibility({ ageYears: 15, bmi: 30 })).toEqual([
      'Tirzepatyd (Mounjaro) nie jest zarejestrowany do leczenia otyłości < 18 r.ż. (ChPL, pkt 4.1).',
      Z_NOWE.Z26,
    ]);
    expect(API.OBESITY_THERAPIES.naltrexone_bupropion.eligibility({ ageYears: 15, bmi: 30 })).toEqual([Z_NOWE.Z27]);
  });

  it('Z22: BMI 27–29,9 i ≥30 bez uwagi o BMI <27', () => {
    for (const [sub, bmi] of [['semaglutide', 28], ['liraglutide', 31], ['naltrexone_bupropion', 28], ['tirzepatide', 31]]) {
      expect(API.OBESITY_THERAPIES[sub].eligibility({ ageYears: 40, bmi }).join('\n'), `${sub} ${bmi}`).not.toContain('BMI <27');
    }
  });
});

// P-OTYLOSC-CHPL-3 (Z28, Z31) — propozycje przyjęte przez właściciela 2026-12-23. Źródło: ChPL Mysimba 07.10.2026
// pkt 4.1–4.3, Saxenda 31.07.2025 pkt 4.2, wskazania dorosłych pkt 4.1 (BMI „wyjściowe”).
describe('Z28 — Mysimba: nerki, wątroba i wiek; Saxenda od 75 lat', () => {
  const NOWE = [
    'Nerki: umiarkowane lub ciężkie zaburzenia czynności – maks. 2 tabl./dobę (ChPL, pkt 4.2); schyłkowa niewydolność – przeciwwskazanie (ChPL, pkt 4.3).',
    'Wątroba (skala Childa-Pugha): lekkie zaburzenia czynności – maks. 2 tabl./dobę; umiarkowane – stosowanie niezalecane (ChPL, pkt 4.2); ciężkie – przeciwwskazanie (ChPL, pkt 4.3).',
    'Schemat przy maks. 2 tabl./dobę: 1. tydzień 1 tabl. rano, od 2. tygodnia 1 rano + 1 wieczorem, bez dalszego zwiększania (ChPL, pkt 4.2).',
    'Wiek powyżej 65 lat: stosować ostrożnie; powyżej 75 lat: stosowanie niezalecane (ChPL, pkt 4.2).',
    'Pozostałe przeciwwskazania: ChPL, pkt 4.3.',
  ];
  const RAMKA = 'Zaburzenia czynności nerek lub wątroby mogą wymagać mniejszej dawki (maks. 2 tabl./dobę) albo wykluczać lek (ChPL, pkt 4.2 i 4.3). „Zalecenia” podają zwykły schemat – wtedy trzeba go zmienić przed wydaniem pacjentowi.';
  const MYS_75 = 'Uwaga: powyżej 75 lat stosowanie Mysimby jest niezalecane (ChPL, pkt 4.2).';
  const SAX_75 = 'Uwaga: w wieku 75 lat i powyżej nie zaleca się stosowania Saxendy – ograniczone doświadczenie (ChPL, pkt 4.2).';
  const uwagi = (sub, ageYears, bmi = 35) => API.OBESITY_THERAPIES[sub].eligibility({ ageYears, bmi, weightKg: 100 });

  it('„Informacje dodatkowe” Mysimby mają pięć nowych zdań, każde raz', () => {
    const lista = zalecenia('mysimbaDorosly').infoList;
    for (const zdanie of NOWE) expect(lista.filter((x) => x === zdanie), zdanie).toHaveLength(1);
  });

  it('ograniczeń Mysimby nie ma przy innych lekach', () => {
    for (const nazwa of ['wegovyDorosly', 'saxendaDorosly', 'mounjaroDorosly']) {
      const tekst = zalecenia(nazwa).infoList.join('\n');
      for (const zdanie of NOWE) expect(tekst, nazwa).not.toContain(zdanie);
    }
  });

  it('zdanie dla pacjenta o chorobie nerek lub wątroby jest tylko w „Zaleceniach” Mysimby', () => {
    const zdanie = 'O chorobie nerek lub wątroby należy powiedzieć lekarzowi przed rozpoczęciem leczenia. Zależnie od jej nasilenia lekarz może zalecić mniejszą dawkę albo zdecydować, że ten lek nie jest odpowiedni.';
    expect(punkty(zalecenia('mysimbaDorosly'))).toContain(`4. ${zdanie}`);
    for (const nazwa of ['wegovyDorosly', 'saxendaDorosly', 'mounjaroDorosly']) expect(zalecenia(nazwa).plainText, nazwa).not.toContain(zdanie);
  });

  it('ramka kwalifikacji Mysimby u dorosłych przypomina o mniejszej dawce; poniżej 18 lat i przy innych lekach nie', () => {
    for (const wiek of [18, 40, 80]) expect(uwagi('naltrexone_bupropion', wiek).filter((x) => x === RAMKA), String(wiek)).toHaveLength(1);
    expect(uwagi('naltrexone_bupropion', 17)).not.toContain(RAMKA);
    for (const sub of ['semaglutide', 'liraglutide', 'tirzepatide']) expect(uwagi(sub, 40), sub).not.toContain(RAMKA);
  });

  it.each([[74, false], [75, true], [76, true], [80, true]])('wiek %i: uwaga o wieku w kwalifikacji — %s', (wiek, jest) => {
    expect(uwagi('naltrexone_bupropion', wiek).includes(MYS_75)).toBe(jest);
    expect(uwagi('liraglutide', wiek).includes(SAX_75)).toBe(jest);
  });

  it('Wegovy i Mounjaro nie dostają uwagi o wieku (ich ChPL takiego ograniczenia nie mają)', () => {
    for (const sub of ['semaglutide', 'tirzepatide']) expect(uwagi(sub, 80).join('\n'), sub).not.toMatch(/75 lat|niezalecane|nie zaleca/);
  });
});

describe('Z31 — wskazanie dorosłych dotyczy BMI na początku leczenia', () => {
  const uwagi = (sub, bmi) => API.OBESITY_THERAPIES[sub].eligibility({ ageYears: 40, bmi, weightKg: 80 }).join('\n');
  const PONIZEJ_30 = 'BMI 27–29,9 kg/m² na początku leczenia: wg ChPL wymagane współistniejące schorzenie związane z masą ciała.';
  it.each(['semaglutide', 'liraglutide', 'naltrexone_bupropion', 'tirzepatide'])('%s: brzegi BMI 27 i 30', (sub) => {
    expect(uwagi(sub, 26.99)).toContain(Z_NOWE.Z22);
    expect(uwagi(sub, 26.99)).not.toContain(PONIZEJ_30);
    for (const bmi of [27, 29.99]) {
      expect(uwagi(sub, bmi), String(bmi)).toContain(PONIZEJ_30);
      expect(uwagi(sub, bmi), String(bmi)).not.toContain(Z_NOWE.Z22);
    }
    expect(uwagi(sub, 30)).not.toMatch(/na początku leczenia/);
  });
});
