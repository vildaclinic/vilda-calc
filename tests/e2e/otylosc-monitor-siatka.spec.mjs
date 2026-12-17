// P-OTYLOSC-DO-KARTY, etap 3, krok 1 (docs/OTYLOSC_DO_KARTY_PLAN.md — plan w szkicu PR #1288): siatka zamrażająca
// monitora leczenia otyłości w DocPro (obesity_therapy_monitor.js), tryb formularza — bez pacjenta.
//
// Każdy przypadek przechodzi przez PRAWDZIWY docpro.html (monitor z modułem cykli, kryteriami ChPL, silnikiem BMI-SDS
// i listą leków — w kolejności skryptów strony) w Chromium, w świeżym kontekście przeglądarki, i musi dać wynik
// zapisany we wzorcu tests/fixtures/otylosc-monitor-wzorzec.json. Grupy przypadków (tests/support/otylosc-monitor-siatka.mjs):
// A — dodanie każdego rodzaju wizyty w każdym położeniu daty względem cykli stanów S0–S5a; A+ — warianty pól (braki,
// błędne liczby, data z przyszłości, wzrost, wiek, lek i dawka, wybór R4); B — poprawka ołówkiem; C — usunięcie;
// D — rysunek tabeli (stany S1–S5h, brzegi zaokrągleń redukcji i wyniku cyklu, w tym dokładnie −0,05%, BMI-SDS,
// punkt bez wzrostu z zapisanym BMI, daty, przerwy, zwijanie, leki); E — baner porządkowania i jego naprawy;
// F — „Uzupełnij z formularza”. Kilka przypadków idzie tuż po północy (godzina w id: data lokalna ≠ data UTC) albo
// z widoczną kartą monitora przy dostępie PRO („karta widoczna”: gdzie trafia fokus po komunikacie o błędzie). Po każdej
// akcji zrzut: lista punktów i jej zapis, komunikat z przyciskami, pasek edycji, baner, podpowiedzi, przydział do cyklu,
// przyciski rodzaju wizyty z powodem wyłączenia, wiersze tabeli cykli z redukcjami i klasą wyróżnienia, przerwy, pola,
// fokus, powody oznaczenia wizyty jako zmienionej; okna confirm/alert z treścią i odpowiedzią z przypadku.
// Liczby — co do bitu, teksty — dosłownie. Wzorzec opisuje STAN OBECNY monitora, także zachowania, które czekają na
// decyzje właściciela; nie jest oceną kliniczną.
//
// Różnica = zmiana zachowania monitora. Nie nadpisuj wzorca, żeby uzyskać zielony wynik: najpierw ustal, którą
// zmianę wprowadza PR, opisz ją (zmiana kliniczna — AGENTS.md §3), a wzorzec odtwórz dopiero po akceptacji:
//   OTYLOSC_MONITOR_ZAPISZ=1 npx playwright test tests/e2e/otylosc-monitor-siatka.spec.mjs --project=desktop-chromium
// Tryb dziennika (zapisany pacjent) — osobny spec tests/e2e/otylosc-monitor-dziennik-siatka.spec.mjs.
// Dane wyłącznie fikcyjne.
import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { registerFictionalPlan } from '../support/fictional-pro-fixture.mjs';
import {
  PLIK_WZORCA, przypadkiFormularza, roznice, wczytajWzorzec, wersjaWDocPro, wykonajWszystkie, zapiszWzorzec,
} from '../support/otylosc-monitor-siatka.mjs';

const ZAPISZ = process.env.OTYLOSC_MONITOR_ZAPISZ === '1';
const OPIS = 'Siatka monitora leczenia otyłości (obesity_therapy_monitor.js), tryb formularza — stan obecny; '
  + 'generator: tests/e2e/otylosc-monitor-siatka.spec.mjs';
const MONITOR = 'obesity_therapy_monitor.js';

test.use({ serviceWorkers: 'block' });
// Siatka trwa lokalnie ok. 3,5 min (do ok. 4 min na obciążonej maszynie z 4 rdzeniami), a na CI test główny ok. 7,3–9,4
// min (plik 7,5–9,8 min; przebiegi 49660764689 i 49643481296, trzy siatki w jednym odłamku z 4 workerami). Limit 20 min
// daje ok. 2× zapasu; zawieszony krok albo przypadek kończy się wcześniej błędem z id przypadku (limity w pomocniku),
// a dwie próby (retries na CI) mieszczą się w limicie zadania odłamka E2E (60 min).
test.setTimeout(20 * 60_000);

const bledyStron = (wyniki) => Object.entries(wyniki).filter(([, w]) => w.bledyStrony.length).map(([id, w]) => [id, w.bledyStrony]);

test('siatka monitora (formularz) daje wynik ze wzorca: dodanie, poprawka, usunięcie, tabela cykli, baner, „Uzupełnij z formularza”', async ({ browser }) => {
  const { wyniki } = await wykonajWszystkie(browser, przypadkiFormularza(), { przygotujPro: registerFictionalPlan });
  expect(bledyStron(wyniki)).toEqual([]);
  if (ZAPISZ) {
    zapiszWzorzec(PLIK_WZORCA, OPIS, wyniki);
    return;
  }
  const wzorzec = wczytajWzorzec(PLIK_WZORCA);
  expect(Object.keys(wyniki)).toEqual(Object.keys(wzorzec.przypadki));
  const rozne = roznice(wyniki, wzorzec);
  // Pierwszy różny przypadek w całości, żeby było widać, co się zmieniło.
  if (rozne.length) {
    const id = rozne[0];
    expect({ id, liczbaRoznic: rozne.length, wynik: wyniki[id] }).toEqual({ id, liczbaRoznic: 0, wynik: wzorzec.przypadki[id] });
  }
});

// Kontrola dodatnia: celowe zmiany najważniejszych wzorów i progów monitora (dokładny, jednoznaczny fragment pliku,
// podmieniony w odpowiedzi serwera) i przypadki, które muszą je wykryć. Pełna próba (każdy wzór i próg z załącznika A
// planu) przeszła przy tworzeniu siatki; tu zostaje próbka, żeby test był krótki.
const MUTACJE = [
  { nazwa: 'BMI punktu (L): wykładnik wzrostu 2 → 2,01', wzor: 't/Math.pow(e/100,2)}', zamiana: 't/Math.pow(e/100,2.01)}',
    przypadki: ['A | S1 | po ostatnim punkcie (10.11.2026): Włączenie, Kontynuacja, Zakończenie'] },
  { nazwa: 'redukcja masy (CyW): odniesieniem masa punktu zamiast masy Włączenia', wzor: '(i.weight-b)/b*100', zamiana: '(i.weight-b)/i.weight*100',
    przypadki: ['D | S1 | stan wyjściowy: cykl aktywny, chłopiec, Wegovy'] },
  { nazwa: 'redukcja BMI (CyW): odniesieniem BMI punktu zamiast BMI Włączenia', wzor: '(y-p)/p*100', zamiana: '(y-p)/y*100',
    przypadki: ['D | S2 | stan wyjściowy: cykl zakończony, dorosła, Saxenda'] },
  { nazwa: 'sprawdzanie pól przy dodaniu (vt): masa > 0 → masa > 1 kg', wzor: '!(o>0)||!(s>0)', zamiana: '!(o>1)||!(s>0)',
    przypadki: ['A+ | S1 | masa „0,4”'] },
  { nazwa: 'przerwa między cyklami (CyG): zaokrąglenie dni w dół o 1', wzor: 'var a=Math.round((u-r)/864e5);', zamiana: 'var a=Math.round((u-r)/864e5)-1;',
    przypadki: ['D | przerwy: ten sam dzień, 1 dzień, 2 dni; zmiana czasu w trakcie cyklu', 'D | S3 | stan wyjściowy: dwa cykle z przerwą, Saxenda → Wegovy, dorosły'] },
  { nazwa: 'data wizyty do porównania z „teraz” (A): północ UTC zamiast lokalnej', wzor: 'return e?new Date(e.y,e.mo-1,e.d).getTime():null}',
    zamiana: 'return e?Date.UTC(e.y,e.mo-1,e.d):null}', przypadki: ['A+ | S1 | o 00:30 (czas zimowy): Kontynuacja z dzisiejszą datą 18.11.2026 — bez pytania'] },
  { nazwa: 'dzisiejsza data (Et): data UTC zamiast lokalnej', wzor: 'return e.getFullYear()+"-"+E(e.getMonth()+1)+"-"+E(e.getDate())}',
    zamiana: 'return e.getUTCFullYear()+"-"+E(e.getUTCMonth()+1)+"-"+E(e.getUTCDate())}',
    przypadki: ['F | S0 | o 00:30 (czas zimowy): wiek, miesiące, masa i wzrost z formularza; data dzisiejsza'] },
  { nazwa: 'dodanie punktu nie oznacza wizyty jako zmienionej (q)', wzor: 'q("obesity-point-added")', zamiana: 'void 0',
    przypadki: ['A | S1 | po ostatnim punkcie (10.11.2026): Włączenie, Kontynuacja, Zakończenie'] },
  { nazwa: 'M6: tabela nie przerysowuje się po zmianie płci w formularzu głównym',
    wzor: 'Cs&&Cs.addEventListener("change",function(){try{var v=String(Cs.value||"").toUpperCase(),Ci=["obesityDate","obesityHeight"].filter(function(Cid){var Ce=c(Cid);return Ce&&Ce.getAttribute("aria-invalid")==="true"});g=v==="M"||v==="F"?v:"";l();Ci.forEach(function(Cid){var Ce=c(Cid);Ce&&Ce.setAttribute("aria-invalid","true")})}catch(Ct){d(Ct)}})',
    zamiana: 'void 0', przypadki: ['D | płeć w formularzu głównym zmieniona po narysowaniu listy: „Kobieta”, potem „Mężczyzna” (M6)'] },
  { nazwa: 'M6: przy pustej płci w formularzu monitor liczy z zapamiętaną płcią (bez wyzerowania g)', wzor: 'g=v==="M"||v==="F"?v:"";', zamiana: '',
    przypadki: ['D | płeć w formularzu głównym usunięta po „Kobieta” (pole bez płci): BMI-SDS „—”, nie liczone z zapamiętaną płcią (M6)'] },
  { nazwa: 'M6: zmiana płci zdejmuje czerwone oznaczenie błędnego pola monitora',
    wzor: 'Ci.forEach(function(Cid){var Ce=c(Cid);Ce&&Ce.setAttribute("aria-invalid","true")})', zamiana: 'void 0',
    przypadki: ['A+ | S1 | Kontynuacja bez daty wizyty (R8), potem płeć „Kobieta” w formularzu głównym: oznaczenie pola „Data” zostaje (M6)'] },
];

test('kontrola siatki: docpro.html ładuje prawdziwy monitor, a zmiana wzoru albo progu monitora zmienia wynik', async ({ browser }) => {
  test.skip(ZAPISZ, 'Przy zapisie wzorca nie ma z czym porównać.');
  const wzorzec = wczytajWzorzec(PLIK_WZORCA);
  const wszystkie = new Map(przypadkiFormularza().map((p) => [p.id, p]));
  const plik = wersjaWDocPro(MONITOR);
  const zrodlo = readFileSync(new URL('../../' + MONITOR, import.meta.url), 'utf8');
  for (const m of MUTACJE) {
    expect(zrodlo.split(m.wzor).length - 1, m.nazwa).toBe(1);
    for (const id of m.przypadki) expect(wszystkie.has(id), id).toBe(true);
  }
  // Każda para (mutacja, przypadek) — osobny przypadek siatki w świeżym kontekście; bez mutacji — pierwszy przypadek
  // każdej mutacji musi dać dokładnie wynik ze wzorca (trasa niczego nie zmienia).
  const pary = [{ m: null, id: MUTACJE[0].przypadki[0] }, ...MUTACJE.flatMap((m) => m.przypadki.map((id) => ({ m, id })))]
    .map(({ m, id }, i) => ({ ...wszystkie.get(id), id: `${i} | ${m ? m.nazwa : 'bez zmiany'} | ${id}`, wzorcowy: id, mutacja: m }));
  const adresy = [], podmiany = [];
  const { wyniki } = await wykonajWszystkie(browser, pary, {
    przygotujPro: registerFictionalPlan,
    przygotuj: (context, p) => context.route('**/' + MONITOR + '*', async (route) => {
      adresy.push(new URL(route.request().url()).pathname.slice(1) + new URL(route.request().url()).search);
      if (!p.mutacja) return route.fallback();
      const odp = await route.fetch(), tekst = await odp.text();
      podmiany.push(tekst.split(p.mutacja.wzor).length - 1);
      return route.fulfill({ response: odp, body: tekst.replace(p.mutacja.wzor, p.mutacja.zamiana) });
    }),
  });
  // Strona ładuje monitor dokładnie z adresu z docpro.html (raz na przypadek), a każda podmiana trafiła w jeden fragment.
  expect(adresy).toEqual(pary.map(() => plik));
  expect(podmiany).toEqual(pary.filter((p) => p.mutacja).map(() => 1));
  expect(bledyStron(wyniki)).toEqual([]);
  for (const p of pary) {
    if (p.mutacja) expect(JSON.stringify(wyniki[p.id]), p.id).not.toBe(JSON.stringify(wzorzec.przypadki[p.wzorcowy]));
    else expect(wyniki[p.id], p.id).toEqual(wzorzec.przypadki[p.wzorcowy]);
  }
});
