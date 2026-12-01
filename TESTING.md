# Testowanie vilda-calc

Projekt produkcyjny pozostaje statyczną aplikacją HTML/CSS/JavaScript bez etapu budowania. `package.json` służy wyłącznie narzędziom deweloperskim i CI.

## Pierwsze uruchomienie

Wymagany jest Node.js 20.19 lub nowszy.

```bash
npm ci
npx playwright install chromium
```

## Dostępne kontrole

```bash
npm run test:repo    # zakazane typy plików i typowe sekrety w repozytorium
npm run lint         # reguły ESLint nastawione na błędy wykonania
npm run test:syntax  # node --check dla wszystkich plików .js i .mjs
npm run test:unit    # Vitest: dane referencyjne, konwersje i czyste modele
npm run test:pro     # trzy historyczne zestawy regresji dostępu PRO
npm run test:e2e     # Playwright: strony, HOMA-IR, smoke suite, mobile i PWA
npm test             # wszystkie kontrole niewymagające przeglądarki
npm run test:ci      # pełny zestaw lokalny odpowiadający GitHub Actions
```

Kontrola `test:repo` działa na plikach śledzonych przez Git oraz lokalnych plikach nieobjętych regułami ignorowania. Blokuje m.in. eksporty `.wiw`, typowe backupy danych, klucze prywatne, pliki środowiskowe, cache Workera, poprawne checksumowo numery PESEL i popularne formaty aktywnych tokenów. Plik tekstowy większy niż 8 MiB wymaga osobnej, świadomej decyzji i jest domyślnie blokowany, ponieważ automatyczny skan nie czyta jego treści. Kontrola jest dodatkową barierą, a nie zastępstwem ręcznego sprawdzenia, czy zgłoszenie, zrzut ekranu albo plik testowy nie zawiera danych pacjenta.

Testy przeglądarkowe same uruchamiają lokalny serwer na `127.0.0.1:4173`.

Scenariusz offline wykonuje rzeczywisty kod produkcyjnego service workera, ale serwer testowy skraca jego listę precache do trzech podstawowych zasobów. Dzięki temu CI sprawdza przepływ `install`/`activate`/`fetch` i przeładowanie offline bez sekwencyjnego zapisywania ponad tysiąca historycznie wersjonowanych wpisów. Oba projekty Playwrighta (desktop i mobilny) domyślnie blokują service workery. Do SW 1.1.106 `ios26-ui.js` przeładowywał stronę, gdy SW przejął ją po pierwszej instalacji, a od 1.1.105 (P-SW-PRECACHE) instalacja trwa kilka sekund, więc przeładowanie trafiało w środek zwykłych testów. Od SW 1.1.107 (P-SW-PIERWSZA-WIZYTA) tego przeładowania nie ma, ale blokada zostaje: bez niej każdy test pobierałby w tle ok. 24 MB precache, a tempo testów zależałoby od instalacji SW. Plik, który sprawdza SW, włącza go jawnie przez `test.use({ serviceWorkers: 'allow' })` — dotyczy to także plików z własnym `launchPersistentContext`, bo dziedziczy on opcje kontekstu z konfiguracji.

ESLint kontroluje cały kod JavaScript. Zastane naruszenia starego, w dużej części zminifikowanego kodu są zapisane liczbowo w `eslint-suppressions.json`. Baseline nie ukrywa nowych kategorii błędów ani wzrostu liczby naruszeń w danym pliku. Po świadomym usunięciu starego naruszenia można odświeżyć baseline poleceniem:

```bash
npx eslint . --suppressions-location eslint-suppressions.json --prune-suppressions
```

## Pomiar Gabinetu na 900 kartach

```bash
npm run test:e2e -- --project=desktop-chromium --workers=1 tests/e2e/gabinet-wydajnosc-900.spec.mjs
```

Test zakłada lokalne konto i zapisuje po trzy fikcyjne wizyty dla 900 osób, 30 dzisiejszych kontroli i 10 planów opieki. W raporcie Playwright załącznik `gabinet-wydajnosc-900.json` zawiera wyniki kolejnych czynności, w tym powrotu przez Wstecz, otwarcia przez menu Start oraz przeładowania strony. Liczniki odczytów i odszyfrowań są rozdzielone według dokumentu, dzięki czemu można odróżnić pracę Gabinetu od pracy innej otwartej podstrony.

Przy porównaniu rankingu między wersjami `recentCalls` zlicza pojedyncze odczyty, a `recentBatchCalls` wywołania partiami. `recentBatchPatients` podaje liczbę kart uwzględnionych w odpowiedziach. Suma `recentCalls` i `recentBatchPatients` pozwala sprawdzić, ile kart objęło ustalenie kolejności. Czas rankingu i operacje szyfrowania mają osobne liczniki.

Porównując dwie wersje aplikacji, uruchom test w tej samej przeglądarce, na tym samym komputerze i przy podobnym obciążeniu. Opcja `--repeat-each=3` pozwala porównać medianę oraz rozrzut czasów pokazania nazwisk i otwarcia karty. Łączny czas czynności obejmuje też asercje i oczekiwanie na zakończenie odczytów. Licznik powtórzeń AES porównuje szyfrogramy w obrębie jednej czynności i jednego dokumentu. Poprawność test sprawdza na podstawie tożsamości pacjenta, kolejności i dat wizyt.

## Zakres CI

Workflow `.github/workflows/ci.yml` uruchamia się dla pull requestów kierowanych do `audyt`, commitów wysyłanych bezpośrednio na `audyt` oraz ręcznie. Najpierw wykonuje lint, kontrolę składni, Vitest i testy PRO. Po ich powodzeniu instaluje Chromium i uruchamia testy Playwright.

## Zasada dla obliczeń medycznych

Test powinien wywoływać rzeczywistą funkcję lub publiczne API aplikacji. Nie należy kopiować wzoru do testu jako drugiej implementacji. Stałe oczekiwane wyniki muszą odpowiadać zatwierdzonym przypadkom regresyjnym, a każda zamierzona zmiana wyniku medycznego wymaga świadomej aktualizacji testu.
