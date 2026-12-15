// P-OTYLOSC-DO-KARTY, etap 3, krok 1 (docs/OTYLOSC_DO_KARTY_PLAN.md — plan w szkicu PR #1288): siatka zamrażająca
// monitora leczenia otyłości w DocPro (obesity_therapy_monitor.js), tryb dziennika — zapisany i wczytany pacjent.
//
// Każdy przypadek (grupa G w tests/support/otylosc-monitor-siatka.mjs) zakłada w świeżym kontekście przeglądarki
// fikcyjne konto sejfu, zapisuje fikcyjną pacjentkę albo pacjenta z listą punktów w migawce wizyty (i ewentualnie
// wpisami od pacjenta w dzienniku leczenia, także z konfliktem dwóch wersji), wczytuje go przez kartę pacjenta
// („Wczytaj tego pacjenta” → „Odtwórz zapis”) w PRAWDZIWYM docpro.html i wykonuje akcje monitora: dodanie, poprawkę,
// usunięcie, naprawę z banera, „Uzupełnij z formularza”, obesityTherapyMonitorSetPoints. Wynik — jak w trybie
// formularza (lista, komunikat, wiersze tabeli cykli z redukcjami, pasek edycji, baner, podpowiedzi, okna z odpowiedzią),
// a dodatkowo tytuły notatek `leczenie-otylosci` w sejfie i projekcja VildaDziennikOtylosci.zloz(notatki, []).punkty
// (rodzaj, data, masa i wzrost ze źródłem, lek, dawka, komentarz) — musi być równy wzorcowi
// tests/fixtures/otylosc-monitor-dziennik-wzorzec.json. Identyfikatory wpisów i wersji dziennika są losowe, więc
// zamienia się je na id-1, id-2… w kolejności pojawienia się w wyniku. Wzorzec opisuje STAN OBECNY monitora i dziennika,
// także zachowania, które czekają na decyzje właściciela; nie jest oceną kliniczną.
//
// Różnica = zmiana zachowania monitora albo zapisu w dzienniku. Nie nadpisuj wzorca, żeby uzyskać zielony wynik:
// najpierw ustal, którą zmianę wprowadza PR, opisz ją (zmiana kliniczna — AGENTS.md §3), a wzorzec odtwórz dopiero po
// akceptacji:
//   OTYLOSC_MONITOR_ZAPISZ=1 npx playwright test tests/e2e/otylosc-monitor-dziennik-siatka.spec.mjs --project=desktop-chromium
// Dane wyłącznie fikcyjne (konto i pacjent istnieją tylko w kontekście testowej przeglądarki).
import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import {
  PLIK_WZORCA_DZIENNIKA, przypadkiDziennika, roznice, wczytajWzorzec, wersjaWDocPro, wykonajWszystkie, zapiszWzorzec,
} from '../support/otylosc-monitor-siatka.mjs';

const ZAPISZ = process.env.OTYLOSC_MONITOR_ZAPISZ === '1';
const OPIS = 'Siatka monitora leczenia otyłości (obesity_therapy_monitor.js), tryb dziennika — stan obecny; '
  + 'generator: tests/e2e/otylosc-monitor-dziennik-siatka.spec.mjs';
const MONITOR = 'obesity_therapy_monitor.js';

test.use({ serviceWorkers: 'block' });
test.setTimeout(30 * 60_000);

const bledyStron = (wyniki) => Object.entries(wyniki).filter(([, w]) => w.bledyStrony.length).map(([id, w]) => [id, w.bledyStrony]);

test('siatka monitora (dziennik leczenia) daje wynik ze wzorca: zapis wpisów, źródła masy i wzrostu, konflikt wersji', async ({ browser }) => {
  const { wyniki } = await wykonajWszystkie(browser, przypadkiDziennika());
  expect(bledyStron(wyniki)).toEqual([]);
  if (ZAPISZ) {
    zapiszWzorzec(PLIK_WZORCA_DZIENNIKA, OPIS, wyniki);
    return;
  }
  const wzorzec = wczytajWzorzec(PLIK_WZORCA_DZIENNIKA);
  expect(Object.keys(wyniki)).toEqual(Object.keys(wzorzec.przypadki));
  const rozne = roznice(wyniki, wzorzec);
  // Pierwszy różny przypadek w całości, żeby było widać, co się zmieniło.
  if (rozne.length) {
    const id = rozne[0];
    expect({ id, liczbaRoznic: rozne.length, wynik: wyniki[id] }).toEqual({ id, liczbaRoznic: 0, wynik: wzorzec.przypadki[id] });
  }
});

// Kontrola dodatnia: poprawka wpisu od pacjentki zachowuje źródło masy z poprzedniej wersji (Dzdane). Po podmianie
// (źródło zawsze z monitora: „gabinet”) projekcja dziennika musi różnić się od wzorca.
test('kontrola siatki: zmiana zapisu źródła masy w dzienniku zmienia wynik', async ({ browser }) => {
  test.skip(ZAPISZ, 'Przy zapisie wzorca nie ma z czym porównać.');
  const wzorzec = wczytajWzorzec(PLIK_WZORCA_DZIENNIKA);
  const id = 'G | poprawka i usunięcie wpisu od pacjentki (źródła masy i wzrostu, komentarz)';
  const p = przypadkiDziennika().find((x) => x.id === id);
  expect(p).toBeTruthy();
  const wzor = 'weightSource: pw || "gabinet"', zamiana = 'weightSource: "gabinet"';
  const zrodlo = readFileSync(new URL('../../' + MONITOR, import.meta.url), 'utf8');
  expect(zrodlo.split(wzor).length - 1).toBe(1);
  const adresy = [], podmiany = [];
  const { wyniki } = await wykonajWszystkie(browser, [p], {
    przygotuj: (context) => context.route('**/' + MONITOR + '*', async (route) => {
      const url = new URL(route.request().url());
      adresy.push(url.pathname.slice(1) + url.search);
      const odp = await route.fetch(), tekst = await odp.text();
      podmiany.push(tekst.split(wzor).length - 1);
      return route.fulfill({ response: odp, body: tekst.replace(wzor, zamiana) });
    }),
  });
  // Strona ładuje monitor z adresu z docpro.html (przed i po zalogowaniu do sejfu).
  expect([...new Set(adresy)]).toEqual([wersjaWDocPro(MONITOR)]);
  expect(podmiany.every((n) => n === 1) && podmiany.length > 0).toBe(true);
  expect(bledyStron(wyniki)).toEqual([]);
  expect(JSON.stringify(wyniki[id])).not.toBe(JSON.stringify(wzorzec.przypadki[id]));
});
