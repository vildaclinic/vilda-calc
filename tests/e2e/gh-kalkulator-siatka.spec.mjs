// P-GH-DO-KARTY, etap 2, krok 1 (docs/GH_DO_KARTY_PLAN.md): złota siatka kalkulatora GH/IGF-1.
//
// Każdy przypadek przechodzi przez PRAWDZIWY gh_igf_therapy.js (z modułami dawki, opakowań, schowka i HTML w kolejności
// z docpro.html) w Chromium i musi dać wynik zapisany we wzorcu tests/fixtures/gh-kalkulator-wzorzec.json: pola dawki,
// notki, ostrzeżenie zakresu, podsumowanie, ilości leku na 90, 180, własną i ręczną liczbę dni, daty kontroli, teksty
// zaleceń z przycisków „kliknij i skopiuj”, obiekt ghTherapyCalc i zapis obliczenia w wizycie (payload.ghCalculation).
// Liczby — co do bitu, teksty — dosłownie. Wzorzec opisuje STAN OBECNY kalkulatora, także ten, który czeka na decyzje
// właściciela; nie jest oceną kliniczną.
//
// Różnica = zmiana zachowania kalkulatora. Nie nadpisuj wzorca, żeby uzyskać zielony wynik: najpierw ustal, którą
// zmianę wprowadza PR, opisz ją (zmiana kliniczna — AGENTS.md §3), a wzorzec odtwórz dopiero po akceptacji:
//   GH_KALKULATOR_ZAPISZ=1 npx playwright test tests/e2e/gh-kalkulator-siatka.spec.mjs --project=desktop-chromium
// Dane wyłącznie fikcyjne.
import { writeFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import {
  ADRES, DZIS, PLIK_WZORCA, otworzStrone, preparatyProgramow, przypadkiDat, przypadkiGlowne, stronaTestowa, wczytajWzorzec, wykonaj,
} from '../support/gh-kalkulator-siatka.mjs';

const ZAPISZ = process.env.GH_KALKULATOR_ZAPISZ === '1';
const ROWNOLEGLE = 4;

test.use({ serviceWorkers: 'block' });
test.describe.configure({ mode: 'serial' });
test.setTimeout(30 * 60_000);

async function przygotuj(context) {
  await context.route(ADRES, (route) => route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: stronaTestowa() }));
  await context.route('**/*', (route) => {
    const url = new URL(route.request().url());
    return url.hostname === '127.0.0.1' ? route.fallback() : route.abort();
  });
}

// Zegar Playwrighta należy do kontekstu przeglądarki, nie do strony: każdy równoległy pracownik ma własny kontekst,
// żeby data jednego przypadku nie przeciekała do drugiego.
async function nowyKontekst(browser) {
  const context = await browser.newContext({ locale: 'pl-PL', timezoneId: 'Europe/Warsaw', serviceWorkers: 'block' });
  await przygotuj(context);
  return context;
}

async function wykonajWszystkie(browser, przypadki) {
  const wyniki = new Map(), bledy = [];
  let nastepny = 0;
  async function pracownik() {
    const context = await nowyKontekst(browser), page = await context.newPage();
    page.on('pageerror', (blad) => bledy.push(String(blad && blad.stack || blad)));
    page.on('dialog', (okno) => { bledy.push('okno: ' + okno.message()); okno.dismiss(); });
    while (nastepny < przypadki.length) {
      const p = przypadki[nastepny++];
      wyniki.set(p.id, await wykonaj(page, p));
    }
    await context.close();
  }
  await Promise.all(Array.from({ length: ROWNOLEGLE }, pracownik));
  return { wyniki: Object.fromEntries(przypadki.map((p) => [p.id, wyniki.get(p.id)])), bledy };
}

test('siatka kalkulatora GH/IGF-1 daje wynik ze wzorca (program × preparat × masa × dawka × dni; daty kontroli)', async ({ browser }) => {
  const context = await nowyKontekst(browser);
  const preparaty = await preparatyProgramow(await context.newPage());
  await context.close();
  const glowne = przypadkiGlowne(preparaty), daty = przypadkiDat();
  const glowneWynik = await wykonajWszystkie(browser, glowne);
  const datyWynik = await wykonajWszystkie(browser, daty);
  expect([...glowneWynik.bledy, ...datyWynik.bledy]).toEqual([]);
  const wynik = { opis: 'Siatka kalkulatora GH/IGF-1 (gh_igf_therapy.js) — stan obecny; generator: tests/e2e/gh-kalkulator-siatka.spec.mjs',
    dzisSiatkiGlownej: DZIS, preparatyProgramow: preparaty, glowne: glowneWynik.wyniki, daty: datyWynik.wyniki };
  if (ZAPISZ) {
    // Jeden przypadek na wiersz: różnica we wzorcu wskazuje w git diff dokładnie zmienione przypadki.
    const wiersze = ['{', ...['opis', 'dzisSiatkiGlownej', 'preparatyProgramow'].map((k) => ` ${JSON.stringify(k)}: ${JSON.stringify(wynik[k])},`)];
    for (const czesc of ['glowne', 'daty']) {
      const pary = Object.entries(wynik[czesc]);
      wiersze.push(` ${JSON.stringify(czesc)}: {`, ...pary.map(([id, w], i) => `  ${JSON.stringify(id)}: ${JSON.stringify(w)}${i < pary.length - 1 ? ',' : ''}`),
        czesc === 'glowne' ? ' },' : ' }');
    }
    writeFileSync(PLIK_WZORCA, wiersze.join('\n') + '\n}\n');
    return;
  }
  const wzorzec = wczytajWzorzec();
  expect(wynik.preparatyProgramow).toEqual(wzorzec.preparatyProgramow);
  expect(Object.keys(wynik.glowne)).toEqual(Object.keys(wzorzec.glowne));
  expect(Object.keys(wynik.daty)).toEqual(Object.keys(wzorzec.daty));
  const rozne = [];
  for (const czesc of ['glowne', 'daty']) {
    for (const [id, oczekiwany] of Object.entries(wzorzec[czesc])) {
      if (JSON.stringify(wynik[czesc][id]) !== JSON.stringify(oczekiwany)) rozne.push(id);
    }
  }
  // Pierwszy różny przypadek w całości, żeby było widać, co się zmieniło.
  if (rozne.length) {
    const id = rozne[0], czesc = id in wzorzec.glowne ? 'glowne' : 'daty';
    expect({ id, liczbaRoznic: rozne.length, wynik: wynik[czesc][id] }).toEqual({ id, liczbaRoznic: 0, wynik: wzorzec[czesc][id] });
  }
});

test('kontrola siatki: strona testowa ładuje prawdziwe pliki z docpro.html, a zmiana wyniku kalkulatora jest wykrywana', async ({ browser }) => {
  const context = await nowyKontekst(browser), page = await context.newPage();
  await otworzStrone(page, DZIS);
  const zrodla = await page.evaluate(() => Array.from(document.scripts).map((s) => s.getAttribute('src')).filter(Boolean));
  expect(zrodla.some((src) => /^gh_igf_therapy\.js\?v=\d+$/.test(src))).toBe(true);
  // Kontrola dodatnia: ten sam przypadek (107 kg — tu kroki 0,1 i 0,2 mg dają różne dawki) po podmianie kroku
  // wstrzykiwacza Omnitrope 10 mg w kalkulatorze (0,1 → 0,2 mg) daje inny wynik niż wzorzec: siatka widzi zmianę obliczenia.
  test.skip(ZAPISZ, 'Przy zapisie wzorca nie ma z czym porównać.');
  const wzorzec = wczytajWzorzec();
  const id = Object.keys(wzorzec.glowne).find((klucz) => klucz.startsWith('SNP | Omnitrope 10 mg | 107 | propozycja'));
  expect(id).toBeTruthy();
  const [program, lek, masa] = id.split(' | ');
  const p = { id, dzis: DZIS, program, lek, masa, dawka: null, dni: id.split('dni=')[1] === '-' ? '' : id.split('dni=')[1], recznaData: null };
  const prawdziwy = await wykonaj(page, p);
  expect(prawdziwy).toEqual(wzorzec.glowne[id]);
  let podmienione = 0;
  await page.route('**/gh_igf_therapy.js*', async (route) => {
    podmienione += 1;
    const odp = await route.fetch(), zrodlo = await odp.text(), wzor = 'case"Omnitrope 10 mg":r=.1;';
    expect(zrodlo.split(wzor).length - 1).toBe(1);
    await route.fulfill({ response: odp, body: zrodlo.replace(wzor, 'case"Omnitrope 10 mg":r=.2;') });
  });
  const zmieniony = await wykonaj(page, p);
  expect(podmienione).toBe(1);
  expect(zmieniony.obliczenie.perDayMg).not.toBe(wzorzec.glowne[id].obliczenie.perDayMg);
  expect(zmieniony).not.toEqual(wzorzec.glowne[id]);
  await context.close();
});
