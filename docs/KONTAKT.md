# Kontakt

30 grudnia 2026 r. właściciel zaakceptował makietę na komputer i telefon i zlecił osobny PR. Scalenie wymaga osobnej zgody. Zachowujemy nazwę produktu, nowy znak oraz wspólną nawigację. Przy wejściu przez stopkę widać menu aplikacji. Wejście z ekranu logowania przez `kontakt.html#dokument` korzysta z istniejącego paska „Wróć”.

## Wiadomość

„Napisz e-mail” lub wybór tematu otwiera podgląd adresata i tematu, wskazówki i ostrzeżenie o poufności. Dopiero „Otwórz pocztę” przekazuje programowi pocztowemu adres i temat. Użytkownik redaguje i wysyła wiadomość poza aplikacją. Kod strony nie czyta danych z karty pacjenta ani konta, nie dołącza treści, załączników ani parametrów strony. Nie ma formularza wysyłanego na serwer.

| Sprawa | Adres | Podstawa |
| --- | --- | --- |
| Pytanie ogólne, pomoc techniczna, uwagi merytoryczne, pomysły, współpraca | biuro@vildaclinic.pl | Dotychczasowy kontakt do zespołu |
| Ochrona danych osobowych | szymanski@stlegal.pl | Polityka prywatności, rozdziały 1 i 7 |
| Bezpieczeństwo aplikacji | biuro@vildaclinic.pl | `SECURITY.md`, stały temat `[BEZPIECZEŃSTWO vilda-calc]` |
| Reklamacje i pytania o rozliczenia | kontakt@vildaclinic.pl | Regulamin, rozdziały 2 i 11 |

Adres można skopiować również bez otwierania poczty. Gdy przeglądarka odmawia dostępu do schowka, strona zaznacza tekst w polu tylko do odczytu. Nazwa w temacie wiadomości pochodzi z widocznej etykiety, objętej narzędziem `npm run marka`.

## Utrzymanie

Pliki źródłowe to `kontakt.html`, `inline_kontakt_00.css` oraz `kontakt.js`. Koperta jest ilustracją SVG w HTML, a znak i portret korzystają z lokalnych plików. Po wersjonowaniu uruchom `node tools/build-visit-ui-precache.mjs --write`. Arkusz i skrypt mają oddzielne klucze w pamięci, ale instalator pobiera je razem z pozostałymi zasobami pakietu.

- `npm run test:e2e -- tests/e2e/kontakt.spec.mjs` sprawdza widoki o szerokości 1440, 390 i 320 px oraz szerokość dokumentu na tablecie, osiem tematów, adresy, bezpieczeństwo odnośnika, kopiowanie i klawiaturę. Test nie otwiera klienta pocztowego.
- Test ustawień wyglądu sprawdza trzy poziomy wysokiego kontrastu, zmianę szkła i tła oraz powrót do domyślnych kolorów bez przeładowania. Przy zmianach CSS porównaj również osiem obrazów strony w kontroli „Wygląd” w GitHub Actions. Zasady aktualizacji wzorców opisano w [instrukcji pracy z GitHubem](GITHUB_WORKFLOW.md#akceptacja-zmian-wyglądu).
- Przy zmianie treści zweryfikuj adresy i temat zgłoszenia bezpieczeństwa w odpowiednich dokumentach. Sprawdź również dostęp offline po aktualizacji aplikacji.
