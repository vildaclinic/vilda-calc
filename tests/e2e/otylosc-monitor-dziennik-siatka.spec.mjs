// Monitor leczenia otyłości w DocPro (obesity_therapy_monitor.js) na prawdziwym docpro.html i sejfie: cztery przypadki, których
// usterek nie łapią testy jednostkowe. Reszta siatki: tests/unit/otylosc-wpisy-roznicowy.test.mjs, na tych samych wzorcach
// (tests/fixtures/otylosc-monitor*-wzorzec.json). Wzorców nie zapisuje się stąd. Dane wyłącznie fikcyjne.
import { expect, test } from '@playwright/test';
import { registerFictionalPlan } from '../support/fictional-pro-fixture.mjs';
import {
  PLIK_WZORCA, PLIK_WZORCA_DZIENNIKA, przypadkiDziennika, przypadkiFormularza, wczytajWzorzec, wykonajWszystkie,
} from '../support/otylosc-monitor-siatka.mjs';

test.use({ serviceWorkers: 'block' });
test.setTimeout(5 * 60_000);

const bledyStron = (wyniki) => Object.entries(wyniki).filter(([, w]) => w.bledyStrony.length).map(([id, w]) => [id, w.bledyStrony]);

const WYBRANE = [
  'G | poprawka i usunięcie wpisu od pacjentki (źródła masy i wzrostu, komentarz)',
  'G | „Uzupełnij z formularza” po „Odtwórz zapis”: data pomiaru zapisanej wizyty',
  'G | zapis bez płci, „Nowy pomiar” po pacjentce „F” wczytanej wcześniej w tej samej karcie: BMI-SDS „—”, nie liczone z jej płcią (M6)',
  'A+ | S1 | dawka z podpowiedzi ChPL (1,7 mg) i zapis',
];
test('monitor DocPro na prawdziwym sejfie: źródło masy, data pomiaru, płeć poprzedniej pacjentki, dawka z podpowiedzi', async ({ browser }) => {
  const przypadki = [...przypadkiFormularza(), ...przypadkiDziennika()].filter((p) => WYBRANE.includes(p.id));
  expect(przypadki).toHaveLength(4);
  const { wyniki } = await wykonajWszystkie(browser, przypadki, { przygotujPro: registerFictionalPlan });
  expect(bledyStron(wyniki)).toEqual([]);
  const wzorce = { ...wczytajWzorzec(PLIK_WZORCA).przypadki, ...wczytajWzorzec(PLIK_WZORCA_DZIENNIKA).przypadki };
  for (const id of WYBRANE) expect(wyniki[id], id).toEqual(wzorce[id]);
});
