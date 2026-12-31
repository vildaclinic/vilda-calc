// P-USUN-KONTO-KARTY (E2-PR3a1c) — „Usuń konto” a inne karty w pełnej aplikacji, prawdziwy Chromium: karta odświeżona
// albo wczytana od nowa po usunięciu konta w innej karcie pokazuje od razu ekran logowania bez tego konta z banerem
// „Konto zostało usunięte z tej przeglądarki.” (przy każdym odświeżeniu; start bez czyszczenia stanu aplikacji i bez
// błędów strony); gdy kasowanie bazy sejfu czeka na kartę ze starszą wersją aplikacji, pod przyciskiem „Usuń to konto”
// jest podpowiedź „Czekam, aż inne karty z aplikacją zwolnią to konto. …” (role="status"), przycisk jest wyłączony,
// a przeglądarka pyta przed zamknięciem albo przeładowaniem strony; usuwanie przerwane zamknięciem strony kończy się przy
// liście kont w następnej karcie. Wyrocznia baz: pełna lista baz przeglądarki po „Usuń konto” — tylko bazy wspólne
// (opis w module). Konto bez biblioteki szablonów. Scenariusze, literały, rejestrator ekranów logowania, obsługa okien
// przeglądarki według typu i własny serwer plików repozytorium (port przydzielany przez system, start w teście,
// zamknięcie w finally) w tests/support/usun-konto-karty-chromium.mjs. Dane wyłącznie fikcyjne.
import { expect, test } from '@playwright/test';
import { SCENARIUSZE_PA_2, startSerwer } from '../support/usun-konto-karty-chromium.mjs';

const OPISY = {
  PA4: 'karta zalogowana na usuwane konto, odświeżona po banerze (jedno konto; dwa konta i dwa odświeżenia) — za każdym razem od razu ekran logowania bez tego konta z banerem, znacznik karty; start bez czyszczenia stanu aplikacji i bez błędów strony',
  PA10: 'kasowanie bazy sejfu czeka na kartę ze starszą wersją — podpowiedź czekania, przycisk wyłączony, pytanie przy zamknięciu i przeładowaniu strony; po zwolnieniu index.html bez pytania; pełna lista baz po usunięciu konta — tylko bazy wspólne',
  PA13: 'strona usuwająca zamknięta w trakcie czekania — przerwane usuwanie kończy się przy liście kont w następnej karcie (lista bez konta od razu); pełna lista baz po usunięciu konta — tylko bazy wspólne',
};

test.describe('Sejf: „Usuń konto” a inne karty — karta odświeżona, lista kont w kartach bez sesji, czekanie kasowania', () => {
  for (const [nazwa, scenariusz, oczekiwane] of SCENARIUSZE_PA_2.filter(([nazwa]) => OPISY[nazwa])) {
    test(`${nazwa}: ${OPISY[nazwa]}`, async ({ context }) => {
      test.setTimeout(180_000);
      const serwer = await startSerwer();
      try {
        const { pomiary, ...wynik } = await scenariusz(context, serwer.adres);
        if (pomiary) test.info().annotations.push({ type: 'pomiary', description: JSON.stringify(pomiary) });
        expect(wynik).toEqual(oczekiwane);
      } finally {
        await serwer.zamknij();
      }
    });
  }
});
