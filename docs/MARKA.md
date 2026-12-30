# Nazwa produktu w jednym miejscu

Nazwa produktu na stronach HTML, w `manifest.json` i w napisach plików JS (także na wydrukach PDF) pochodzi z `tools/marka/marka.json`. Narzędzie wpisuje ją do plików na stałe, więc aplikacja nie ładuje żadnego dodatkowego skryptu, a tytuł, opis i stopka są poprawne także bez JavaScriptu.

| Plik | Po co |
|---|---|
| `tools/marka/marka.json` | wartości nazwy oraz lista `znane` z każdą nazwą, jakiej używaliśmy |
| `tools/marka/miejsca.json` | gdzie nazwa występuje: fragment z otoczeniem i liczba wystąpień w pliku |
| `tools/marka/wyjatki.json` | gdzie nazwa ma zostać bez zmian i dlaczego |

## Polecenia

- `npm run marka -- --sprawdz` niczego nie zapisuje. Należy do `npm run test:repo`.
- `npm run marka` wpisuje nazwę z `marka.json`. Przy choć jednym błędzie nie zapisuje niczego. Potem trzeba wykonać kroki wersji z `AGENTS.md` § 6.

## Dopisujesz albo zmieniasz zdanie z nazwą

Kontrola pokaże plik, linię i otoczenie. Dodaj wpis do `miejsca.json`, np.:

```json
{"wzor":"<title>Notatnik – {{nazwa}}<","pliki":{"notatki.html":1}}
```

- Pola: `nazwa`, `krotka` (pod ikoną telefonu), `etykieta` (stopki i część tytułów), `program`, `planPro`.
- Otoczenie ma odróżniać miejsce także wtedy, gdy wszystkie pola mają tę samą wartość. Pilnuje tego test.
- W JSON-LD i w manifeście dodaj `"zapis":"json"`. W pliku JS napis z HTML oznacz `"zapis":"jsHtml"`; zwykły napis (np. `textContent`, tekst na wykresie, pole PDF) nie wymaga niczego.
- W plikach JS kontrola patrzy tylko na napisy i szablony. Komentarze, kod i stałe typu `nazwa:cel` są pomijane. Nie wykryje nazwy sklejonej z kawałków.
- Zwykła spacja we wzorcu pasuje też do twardej spacji i do złamania wiersza.
- Nazwy operatora (Vilda Clinic), pełne adresy, identyfikatory w kodzie i komentarze HTML są pomijane. Kontrola nie widzi też nazwy przyklejonej do ukośnika, kropki albo łącznika (np. „DocPro/Nazwa”).
- Gdy wartość jest zwykłym słowem ze stron (np. „Waga”), kontrola wskaże też jego inne użycia; trzeba je dopisać do `wyjatki.json`.

## Testy

Test nie wpisuje nazwy na stałe, tylko bierze ją z `tests/support/nazwa-produktu.mjs`, np. `` `Odblokuj ${planPro}` ``. Inaczej asercja „tego napisu nie ma” po zmianie nazwy przechodziłaby zawsze. Pilnuje tego `tests/unit/marka.test.mjs`; samej nazwy programu („Vilda”) nie wykrywa, bo to także przedrostek haseł testowych i nazw technicznych.

## Zmiana wartości

Dopisz nową wartość do `wartosci` i do `znane`. Starych wpisów w `znane` nie usuwaj: po nich kontrola rozpoznaje dawną nazwę dopisaną przez inną gałąź. Pola pominięte w `wartosci` biorą wartość z `nazwa`, a `planPro` — `nazwa` z dopiskiem PRO.

## Czego to nie obejmuje

Ikon, nazw plików kopii i eksportów, service workera, plików `*.min.js`, `README.md` ani opisu systemu projektowego (`design-system/src`), który dokumentuje obecny wygląd.

Miejsca, które mają zostać mimo zmiany nazwy, są w `wyjatki.json`. Najważniejsze: stałe szyfrowania, treść notatek zapisywanych w sejfie i etykiety źródeł klinicznych.
