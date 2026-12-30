# O aplikacji

Właściciel zaakceptował 29 grudnia 2026 r. projekt strony na komputer i telefon. Zakres obejmuje nowy znak oraz obecną nazwę z `tools/marka/marka.json`. Ilustracja `o-aplikacji/rozmowa.webp` powstała przy użyciu AI na potrzeby tej strony. Właściciel zachowuje decyzję o scaleniu.

## Zakres strony

- Trzy fikcyjne przykłady pokazują ciągłość opieki w różnych miejscach pracy. Tabela, wykres i daty są stałą częścią HTML. Strona nie odczytuje ani nie zmienia kartoteki. Nie wykorzystuje formularza pacjenta do wyświetlania przykładów.
- Przykłady zakładają uprawnienie do korzystania z informacji w danym miejscu. Synchronizacja w aktywnym planie PRO dotyczy urządzeń jednego konta. Przykład po wypisie zakłada przekazanie dokumentu przez pacjentkę.
- Dotychczasowe sekcje mają zachowane adresy. Wejście z `#zrodla` rozwija bibliografię, `#zastrzezenie` pełne zastrzeżenia, a `#rozwoj` opis rozwoju aplikacji. Jeśli nie wczyta się skrypt strony `o-aplikacji.js`, lista źródeł pozostaje dostępna. Uruchomienie całej aplikacji wymaga JavaScriptu.
- Każde źródło ma stały numer `value`, kategorię `data-type` zgodną z wartością opcji listy tematów oraz dodatkowe słowa do wyszukiwania w `data-tags`. Podpunkty należą do pozycji nadrzędnej. Dodając pozycję, pozostaw dotychczasowe numery. Długie listy nazwisk rozdzielaj zwykłymi spacjami.

## Wejście przed zalogowaniem

Dokument otwarty z ekranu wejścia ma pasek „Wróć” zamiast menu. W tym trybie wspólny skrypt zmienia adresy sekcji na `#dokument-zrodla`, `#dokument-zastrzezenie` i `#dokument-rozwoj`. Strona rozwija te same sekcje, co w zwykłym widoku, również przy ponownym użyciu tego samego odnośnika.

## Dostęp offline

Arkusz `inline_o_aplikacji_00.css` i skrypt `o-aplikacji.js` są częścią pakietu `runtime/visit-ui-precache`. Przeglądarka zachowuje je pod osobnymi adresami. Ta sama paczka zawiera używany przez stronę główną krój Inter w `inter-font.css`. Osobnego pobrania podczas instalacji wymaga tylko ilustracja. Po zmianie skryptu lub arkusza wykonaj `npm run podbij-wersje`, a następnie `node tools/build-visit-ui-precache.mjs --write`. Sprawdź adresy obu plików w testach pakietu i instalacji.

## Kontrola przed wydaniem

1. Uruchom `npm run test:e2e -- o-aplikacji.spec.mjs`. Sprawdź również `compact-start-footer.spec.mjs`, `patient-chip-all-routes.spec.mjs` i `nowe-wejscie.spec.mjs`. W powłoce sprawdź powrót do wcześniej otwartej wizyty na danych fikcyjnych.
2. Przejdź do bibliografii z regulaminu, otwórz zastrzeżenia, sprawdź wszystkie przykłady klawiaturą i dotykiem. Po rozwinięciu źródeł strona ma się mieścić w oknie również przy szerokości 320 px. Wydruk ma zawierać wszystkie przykłady i pełną bibliografię.
3. Po aktualizacji PWA zamknij wszystkie karty. Wyłącz sieć i ponownie otwórz stronę. Sprawdź dostępność treści, ilustracji, stylów, filtrów i kart przykładów. Zewnętrzne publikacje wymagają połączenia z internetem.
