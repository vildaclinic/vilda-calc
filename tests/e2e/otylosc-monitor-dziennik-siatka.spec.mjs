// P-OTYLOSC-DO-KARTY, etap 3, krok 1 (docs/OTYLOSC_DO_KARTY_PLAN.md — plan w szkicu PR #1288): siatka zamrażająca
// monitora leczenia otyłości w DocPro (obesity_therapy_monitor.js), tryb dziennika — zapisany i wczytany pacjent.
//
// Każdy przypadek (grupa G w tests/support/otylosc-monitor-siatka.mjs) zakłada w świeżym kontekście przeglądarki
// fikcyjne konto sejfu, zapisuje fikcyjną pacjentkę albo pacjenta z listą punktów w migawce wizyty (i ewentualnie
// wpisami od pacjenta w dzienniku leczenia, także z konfliktem dwóch wersji), wczytuje go przez kartę pacjenta
// („Wczytaj tego pacjenta” → „Odtwórz zapis”; w jednym przypadku „Nowy pomiar”) w PRAWDZIWYM docpro.html i wykonuje
// akcje monitora: dodanie, poprawkę, usunięcie, naprawę z banera, „Uzupełnij z formularza”, obesityTherapyMonitorSetPoints,
// a w jednym przypadku pustą listę zapisaną przez inną ramkę tej karty (zapasowy odczyt listy z sejfu). Wynik — jak w trybie formularza (lista, komunikat, wiersze
// tabeli cykli z redukcjami, pasek edycji, baner, podpowiedzi, powody oznaczenia wizyty jako zmienionej, okna
// z odpowiedzią), a dodatkowo tytuły notatek `leczenie-otylosci` w sejfie i projekcja VildaDziennikOtylosci.zloz(notatki, []).punkty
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
import { registerFictionalPlan } from '../support/fictional-pro-fixture.mjs';
import {
  PLIK_WZORCA_DZIENNIKA, przypadkiDziennika, roznice, wczytajWzorzec, wersjaWDocPro, wykonajWszystkie, zapiszWzorzec,
} from '../support/otylosc-monitor-siatka.mjs';

const ZAPISZ = process.env.OTYLOSC_MONITOR_ZAPISZ === '1';
const OPIS = 'Siatka monitora leczenia otyłości (obesity_therapy_monitor.js), tryb dziennika — stan obecny; '
  + 'generator: tests/e2e/otylosc-monitor-dziennik-siatka.spec.mjs';
const MONITOR = 'obesity_therapy_monitor.js';

test.use({ serviceWorkers: 'block' });
// Siatka trwa lokalnie ok. 1 min, a na CI test główny ok. 1,9–2,5 min (plik 2,4–3,1 min; przebiegi 49660764689
// i 49643481296); zawieszony krok albo przypadek kończy się wcześniej błędem z id przypadku (limity w pomocniku).
test.setTimeout(15 * 60_000);

const bledyStron = (wyniki) => Object.entries(wyniki).filter(([, w]) => w.bledyStrony.length).map(([id, w]) => [id, w.bledyStrony]);

test('siatka monitora (dziennik leczenia) daje wynik ze wzorca: zapis wpisów, źródła masy i wzrostu, konflikt wersji', async ({ browser }) => {
  const { wyniki } = await wykonajWszystkie(browser, przypadkiDziennika(), { przygotujPro: registerFictionalPlan });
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

// Kontrola dodatnia: celowe zmiany monitora (dokładny, jednoznaczny fragment pliku podmieniony w odpowiedzi serwera)
// i przypadki, które muszą je wykryć. Poprawka wpisu od pacjentki zachowuje źródło masy z poprzedniej wersji (Dzdane) —
// po podmianie (źródło zawsze z monitora: „gabinet”) projekcja dziennika różni się od wzorca. Zapasowy odczyt listy
// z sejfu (O) — bez niego pusta lista zapisana przez inną ramkę karty zostaje pusta. Przerysowanie tabeli po zmianie
// płci w formularzu głównym (M6) — bez nasłuchu na #sex BMI-SDS dziewczynki po „Odtwórz zapis” zostaje policzone jak
// dla chłopca (+2,22 zamiast +2,41).
const MUTACJE = [
  { nazwa: 'źródło masy w poprawce wpisu (Dzdane): zawsze „gabinet”', wzor: 'weightSource: pw || "gabinet"', zamiana: 'weightSource: "gabinet"',
    przypadek: 'G | poprawka i usunięcie wpisu od pacjentki (źródła masy i wzrostu, komentarz)' },
  { nazwa: 'zapasowy odczyt listy z sejfu (O) wyłączony', wzor: 'function O(){try{if((window.obesityTherapyPoints||[]).length)return;',
    zamiana: 'function O(){try{if(!0)return;',
    przypadek: 'G | inna ramka karty zapisuje pustą listę (zdarzenie storage): lista wraca z zapisu ostatniej z dwóch wizyt w sejfie' },
  { nazwa: 'M6: tabela nie przerysowuje się po zmianie płci w formularzu głównym',
    wzor: 'Cs&&Cs.addEventListener("change",function(){try{var v=String(Cs.value||"").toUpperCase(),Ci=["obesityDate","obesityHeight"].filter(function(Cid){var Ce=c(Cid);return Ce&&Ce.getAttribute("aria-invalid")==="true"});g=v==="M"||v==="F"?v:"";l();Ci.forEach(function(Cid){var Ce=c(Cid);Ce&&Ce.setAttribute("aria-invalid","true")})}catch(Ct){d(Ct)}})',
    zamiana: 'void 0', przypadek: 'G | płeć „K” w zapisie sejfu: formularz główny dostaje „F”; BMI-SDS po „Odtwórz zapis” i po dodaniu punktu' },
];

test('kontrola siatki: zmiana zapisu źródła masy w dzienniku, zapasowego odczytu listy z sejfu albo przerysowania tabeli po zmianie płci (M6) zmienia wynik', async ({ browser }) => {
  test.skip(ZAPISZ, 'Przy zapisie wzorca nie ma z czym porównać.');
  const wzorzec = wczytajWzorzec(PLIK_WZORCA_DZIENNIKA);
  const wszystkie = new Map(przypadkiDziennika().map((p) => [p.id, p]));
  const zrodlo = readFileSync(new URL('../../' + MONITOR, import.meta.url), 'utf8');
  for (const m of MUTACJE) {
    expect(zrodlo.split(m.wzor).length - 1, m.nazwa).toBe(1);
    expect(wszystkie.has(m.przypadek), m.przypadek).toBe(true);
  }
  const pary = MUTACJE.map((m, i) => ({ ...wszystkie.get(m.przypadek), id: `${i} | ${m.nazwa} | ${m.przypadek}`, wzorcowy: m.przypadek, mutacja: m }));
  const adresy = [], podmiany = [];
  const { wyniki } = await wykonajWszystkie(browser, pary, {
    przygotujPro: registerFictionalPlan,
    przygotuj: (context, p) => context.route('**/' + MONITOR + '*', async (route) => {
      const url = new URL(route.request().url());
      adresy.push(url.pathname.slice(1) + url.search);
      const odp = await route.fetch(), tekst = await odp.text();
      podmiany.push(tekst.split(p.mutacja.wzor).length - 1);
      return route.fulfill({ response: odp, body: tekst.replace(p.mutacja.wzor, p.mutacja.zamiana) });
    }),
  });
  // Strona ładuje monitor z adresu z docpro.html (przed i po zalogowaniu do sejfu).
  expect([...new Set(adresy)]).toEqual([wersjaWDocPro(MONITOR)]);
  expect(podmiany.every((n) => n === 1) && podmiany.length > 0).toBe(true);
  expect(bledyStron(wyniki)).toEqual([]);
  expect(Object.keys(wyniki)).toEqual(pary.map((p) => p.id));
  for (const p of pary) expect(JSON.stringify(wyniki[p.id]), p.id).not.toBe(JSON.stringify(wzorzec.przypadki[p.wzorcowy]));
});
