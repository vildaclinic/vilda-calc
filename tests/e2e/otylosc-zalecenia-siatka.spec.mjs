// P-OTYLOSC-DO-KARTY, etap 3, krok 1 (docs/OTYLOSC_DO_KARTY_PLAN.md — plan w szkicu PR #1288): złota siatka zakładki
// „💊 Zalecenia” karty „Leczenie otyłości”.
//
// Każdy przypadek przechodzi przez PRAWDZIWY obesity_therapy.js (z modułem kryteriów odpowiedzi, schowkiem i HTML
// w kolejności z docpro.html) w Chromium i musi dać wynik zapisany we wzorcu tests/fixtures/otylosc-zalecenia-wzorzec.json:
// listy substancji i preparatów (z grupami „Zgodne z ChPL” / „Poza ChPL dla tego wieku”), uwagi kwalifikacyjne wg ChPL,
// treść okna potwierdzenia leku poza ChPL dla wieku i odpowiedź lekarza, zalecenia dla pacjenta (lista w karcie, tekst
// do schowka i tekst skopiowany po VildaSchowek), komunikat zamiast zaleceń, pasek akcji, widoczność przycisku „Kopiuj”
// i jego dymek, informacje o dawkowaniu, informacje dodatkowe i źródła. Teksty porównujemy dosłownie.
// Wzorzec zamraża to, co lekarz widzi albo może otworzyć widocznym przyciskiem. „Kopiuj” jest klikany tylko wtedy, gdy
// lekarz go widzi (jak w siatce GH). Informacje o dawkowaniu, informacje dodatkowe i źródła mają treść tylko wtedy, gdy
// sekcja jest widoczna albo otwiera ją widoczny przycisk („Informacje o dawkowaniu”, „Informacje dodatkowe i źródła”,
// a w nich „Źródła”) — siatka klika ten przycisk i czyta sekcję, gdy po kliknięciu jest widoczna. Przy ukrytym pasku
// akcji (przed wyborem leku albo preparatu, po odmowie w oknie potwierdzenia lub bez okna) wzorzec zapisuje
// kopiujWidoczny: false, skopiowano: null, dymek: null oraz dawkowanie, info i źródła: null — także wtedy, gdy ukryta
// sekcja zachowała w DOM treść z poprzedniego stanu karty (np. sekwencje S3, S5 i S7).
// Siatka: wiek (brak, 0–40 l., brzegi grup ChPL) × masa i wzrost (braki, progi masy <45 kg i ≤60 kg, progi BMI 27 i 30
// także na brzegach zmiennoprzecinkowych) × każdy preparat z karty × odpowiedź „tak”/„nie” w oknie, gdy lek jest poza
// ChPL dla wieku; do tego sekwencje kilku kroków (pamięć zgody, zmiana danych po wyborze leku, wiek ułamkowy i ujemny,
// stan karty przed wyborem leku).
// Wiek rejestracji leków siatka odczytuje z karty, nie zakłada go z góry.
// Wzorzec opisuje STAN OBECNY zakładki, także ten, który czeka na decyzje właściciela; nie jest oceną kliniczną.
//
// Różnica = zmiana zachowania zakładki „Zalecenia”. Nie nadpisuj wzorca, żeby uzyskać zielony wynik: najpierw ustal,
// którą zmianę wprowadza PR, opisz ją (zmiana kliniczna — AGENTS.md §3), a wzorzec odtwórz dopiero po akceptacji:
//   OTYLOSC_ZALECENIA_ZAPISZ=1 npx playwright test tests/e2e/otylosc-zalecenia-siatka.spec.mjs --project=desktop-chromium
// Dane wyłącznie fikcyjne.
import { writeFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import {
  ADRES_DOCPRO, ATRAPA_SCHOWKA, CZESCI, DZIS, LIMIT_KROKU, LIMIT_NAWIGACJI, PLIK_WZORCA, lekiKarty, nowyKontekst,
  otworzStrone, przypadkiGlowne, przypadkiSekwencji, tekstWzorca, ustawLimity, wczytajWzorzec, wykonaj, wykonajWszystkie,
  znacznikiSkryptow,
} from '../support/otylosc-zalecenia-siatka.mjs';

const ZAPISZ = process.env.OTYLOSC_ZALECENIA_ZAPISZ === '1';

// Limity kroków (15 s) i nawigacji (30 s): krok, który nie może się wykonać, kończy przypadek czytelnym błędem, zamiast
// czekać do limitu testu. Pomocnik ustawia te same limity w kontekstach, które tworzy sam (nowyKontekst, ustawLimity).
// Limit testu 20 min: pełny plik trwa lokalnie ok. 2 min, a na CI test 1 ok. 5,4–7,2 min (plik 6,3–8,4 min; przebiegi
// 49660764689 i 49643481296, trzy siatki w jednym odłamku z 4 workerami). Dwie próby testu (CI ma jedno ponowienie)
// zajmą najwyżej 40 min, mniej niż limit zadania odłamka E2E (60 min).
test.use({ serviceWorkers: 'block', actionTimeout: LIMIT_KROKU, navigationTimeout: LIMIT_NAWIGACJI });
test.setTimeout(20 * 60_000);

test('siatka „Zaleceń” daje wynik ze wzorca (wiek × masa × wzrost × preparat × odpowiedź w oknie poza ChPL; sekwencje)', async ({ browser }) => {
  const bledy = [];
  const context = await nowyKontekst(browser), page = await context.newPage();
  page.on('pageerror', (blad) => bledy.push(String(blad && blad.stack || blad)));
  const leki = await lekiKarty(page, bledy);
  await context.close();
  const glowne = await wykonajWszystkie(browser, przypadkiGlowne(leki));
  const sekwencje = await wykonajWszystkie(browser, przypadkiSekwencji());
  expect([...bledy, ...glowne.bledy, ...sekwencje.bledy]).toEqual([]);
  const wynik = {
    opis: 'Siatka zakładki „Zalecenia” leczenia otyłości (obesity_therapy.js) — stan obecny; generator: tests/e2e/otylosc-zalecenia-siatka.spec.mjs. '
      + 'Długie bloki wspólne dla wielu przypadków stoją raz w „slownik” pod kluczem rodzaj-<8 znaków sha256 treści>.',
    dzis: DZIS, leki, glowne: glowne.wyniki, sekwencje: sekwencje.wyniki,
  };
  const tekst = tekstWzorca(wynik);
  if (ZAPISZ) {
    writeFileSync(PLIK_WZORCA, tekst);
    return;
  }
  const wzorzec = wczytajWzorzec();
  expect(leki).toEqual(wzorzec.leki);
  for (const czesc of CZESCI) expect(Object.keys(wynik[czesc])).toEqual(Object.keys(wzorzec[czesc]));
  const rozne = [];
  for (const czesc of CZESCI) {
    for (const [id, oczekiwany] of Object.entries(wzorzec[czesc])) {
      if (JSON.stringify(wynik[czesc][id]) !== JSON.stringify(oczekiwany)) rozne.push([czesc, id]);
    }
  }
  // Pierwszy różny przypadek w całości (słownik rozwinięty), żeby było widać, co się zmieniło.
  if (rozne.length) {
    const [czesc, id] = rozne[0];
    expect({ id, liczbaRoznic: rozne.length, wynik: wynik[czesc][id] }).toEqual({ id, liczbaRoznic: 0, wynik: wzorzec[czesc][id] });
  }
  // Wzorzec powstaje wyłącznie z przebiegu: ten sam wynik zapisany generatorem daje plik bajt w bajt.
  expect(tekst === wzorzec.tekst, 'plik wzorca różni się od zapisu generatora — nie poprawiaj go ręcznie, odtwórz poleceniem z nagłówka').toBe(true);
});

test('kontrola siatki: strona testowa ładuje prawdziwe pliki z docpro.html, a zmiana progu masy w obesity_therapy.js jest wykrywana', async ({ browser }) => {
  const bledy = [];
  const context = await nowyKontekst(browser), page = await context.newPage();
  page.on('pageerror', (blad) => bledy.push(String(blad && blad.stack || blad)));
  await otworzStrone(page);
  const zrodla = await page.evaluate(() => Array.from(document.scripts).map((s) => s.getAttribute('src')).filter(Boolean));
  expect(zrodla).toEqual(znacznikiSkryptow().map((z) => /\bsrc="([^"]+)"/.exec(z)[1]));
  expect(zrodla.some((src) => /^obesity_therapy\.js\?v=\d+$/.test(src))).toBe(true);
  test.skip(ZAPISZ, 'Przy zapisie wzorca nie ma z czym porównać.');
  // Kontrola dodatnia: dziecko 8 l., Saxenda, masa 44,9 i 45 kg. Po podmianie progu masy dzieci 6–11 lat (<45 → ≤45 kg)
  // przypadek 44,9 kg zostaje jak we wzorcu, a 45 kg dostaje uwagę o masie: siatka widzi zmianę progu.
  const wzorzec = wczytajWzorzec();
  const przypadki = przypadkiGlowne(wzorzec.leki);
  const ponizej = przypadki.find((p) => p.id === 'wiek=8 | masa=44.9 | wzrost=150 | saxenda | bez okna');
  const naProgu = przypadki.find((p) => p.id === 'wiek=8 | masa=45 | wzrost=150 | saxenda | bez okna');
  expect(ponizej && naProgu).toBeTruthy();
  const uwagaMasy = wzorzec.glowne[ponizej.id].kwalifikacja.uwagi.filter((u) => !wzorzec.glowne[naProgu.id].kwalifikacja.uwagi.includes(u));
  expect(uwagaMasy).toEqual([expect.stringContaining('masa ciała <45 kg')]);
  expect(await wykonaj(page, naProgu, bledy)).toEqual(wzorzec.glowne[naProgu.id]);
  let podmienione = 0;
  await page.route('**/obesity_therapy.js*', async (route) => {
    podmienione += 1;
    const odp = await route.fetch(), zrodlo = await odp.text(), wzor = 'weightKg !== null && weightKg < 45) {';
    expect(zrodlo.split(wzor).length - 1).toBe(1);
    await route.fulfill({ response: odp, body: zrodlo.replace(wzor, 'weightKg !== null && weightKg <= 45) {') });
  });
  expect(await wykonaj(page, ponizej, bledy)).toEqual(wzorzec.glowne[ponizej.id]);
  const zmieniony = await wykonaj(page, naProgu, bledy);
  expect(podmienione).toBe(2);
  expect(zmieniony.kwalifikacja.uwagi).toEqual(expect.arrayContaining(uwagaMasy));
  expect(zmieniony).not.toEqual(wzorzec.glowne[naProgu.id]);
  expect(bledy).toEqual([]);
  await context.close();
});

// Próbka równoważności strony testowej z pełnym docpro.html — nie dowód. Pięć przypadków głównych i wszystkie
// sekwencje (pamięć zgody, dwa okna w S6, stan przed wyborem leku w S8) przechodzą przez pełny docpro.html i muszą dać
// wynik ze wzorca. Błędy strony liczą się wszystkie, bez filtra (jak w siatkach monitora): na pełnym docpro.html test
// zaczerwieni także błąd innego modułu tej strony.
test('próbka równoważności strony testowej z pełnym docpro.html: 5 przypadków głównych i wszystkie sekwencje dają na nim wynik ze wzorca', async ({ browser }) => {
  test.skip(ZAPISZ, 'Przy zapisie wzorca nie ma z czym porównać.');
  // Pełny docpro.html bez sejfu i bez bramki PRO: karta i pola danych są ukryte, więc kroki ustawiają wartości
  // i wysyłają zdarzenia skryptem (input i change — te, na które słucha obesity_therapy.js). Schowek — ta sama atrapa.
  const context = await browser.newContext({ locale: 'pl-PL', timezoneId: 'Europe/Warsaw', serviceWorkers: 'block' });
  ustawLimity(context);
  await context.addInitScript(ATRAPA_SCHOWKA);
  await context.route('**/*', (route) => {
    const url = new URL(route.request().url());
    return url.hostname === '127.0.0.1' ? route.fallback() : route.abort();
  });
  const bledy = [];
  const page = await context.newPage();
  page.on('pageerror', (blad) => bledy.push(String(blad && blad.stack || blad)));
  const wzorzec = wczytajWzorzec();
  const ids = [
    'wiek=40 | masa=120 | wzrost=200 | wegovy | bez okna',
    'wiek=8 | masa=44.9 | wzrost=150 | saxenda | bez okna',
    'wiek=11 | masa=60 | wzrost=160 | wegovy | poza ChPL: tak',
    'wiek=14 | masa=60.1 | wzrost=160 | mysimba | poza ChPL: nie',
    'wiek=- | masa=95 | wzrost=- | mounjaro | bez okna',
  ];
  const przypadki = przypadkiGlowne(wzorzec.leki).filter((p) => ids.includes(p.id));
  expect(przypadki.map((p) => p.id).sort()).toEqual([...ids].sort());
  const sekwencje = przypadkiSekwencji();
  expect(sekwencje.map((p) => p.id)).toEqual(Object.keys(wzorzec.sekwencje));
  const wynik = { glowne: {}, sekwencje: {} }, oczekiwany = { glowne: {}, sekwencje: {} };
  for (const [czesc, lista] of [['glowne', przypadki], ['sekwencje', sekwencje]]) {
    for (const p of lista) {
      wynik[czesc][p.id] = await wykonaj(page, p, bledy, { adres: ADRES_DOCPRO, kroki: 'skrypt' });
      oczekiwany[czesc][p.id] = wzorzec[czesc][p.id];
    }
  }
  expect(bledy).toEqual([]);
  expect(wynik).toEqual(oczekiwany);
  await context.close();
});
