# Pomoc przy pierwszym użyciu

Właściciel zaakceptował makietę „Pierwsze kroki” na komputer i telefon, z obecnym znakiem i nazwą Waga i wzrost. Zmiana dotyczy przewodnika otwieranego na żądanie na ekranie Start oraz w DocPro. Pomoc na ekranie logowania i pełna instrukcja w `instrukcja.html` pozostają osobnymi widokami.

## Działanie

Na pustym ekranie „Pomoc” jest w nagłówku obok wyszukiwania. Gdy miejsce zajmują dane pacjenta lub mobilny stan zapisu, przycisk jest w menu. Działa również po obliczeniu wyniku, powrocie na stronę i odświeżeniu. Nie zapisujemy informacji o obejrzeniu pomocy. Stare znaczniki pierwszej sesji nie są już używane.

| Miejsce i dostęp | Trzy kroki |
| --- | --- |
| Start z planem PRO | Wybór lub dodanie pacjenta, prowadzenie i zapis wizyty, powrót do historii na kontroli |
| Start z kontem bez PRO | Wprowadzanie pomiarów, zapis w przeglądarce, ponowne otwarcie karty i kopia do pliku |
| Start bez konta | Obliczenia bez wpisywania nazwiska i daty urodzenia, wyniki, czyszczenie formularza |
| DocPro dla lekarza z dostępem | Rola modułu, sprawdzenie pojęcia w słowniku, obliczenia w kalkulatorze Z‑score na przykładowym arkuszu OLAF |

Zgodnie z decyzją właściciela DocPro ma docelowo służyć do sprawdzania informacji i obliczeń. Przewodnik kieruje lekarza do Gabinetu na ekranie Start w celu prowadzenia dokumentacji. W DocPro nie prowadzi przez główny formularz, kartę pacjenta ani zapis wizyty. Usunięcie formularza i zapisu z samego modułu to osobna zmiana. Obecna wersja wciąż ma te funkcje.

Przełączniki służące do prezentowania makiety nie są częścią interfejsu. Aplikacja dobiera treść na podstawie aktywnej strony i stanu sesji. Zasady dostępu oraz potwierdzenie w DocPro obowiązują jak dotąd. Pomoc nie wykonuje czynności opisywanych w krokach. Po zamknięciu przewodnika użytkownik wraca do poprzedniego widoku.

## Utrzymanie i kontrola

- `tutorial.js` zawiera czytelne źródło przewodnika i ilustracji SVG. `tutorial.css` odpowiada za układ i wygląd. Skrypty korzystają z lokalnego znaku i ikon. Tekst i grafika przewodnika nie zawierają danych z kartoteki.
- Dokument nadrzędny wyświetla jeden dialog. W powłoce ustala kontekst z widocznej ramki, także po zmianie trasy. W ramce pozostaje obsługa starej podpowiedzi formularza. Zmiana stanu sesji, przejście na inną stronę lub pojawienie się komunikatu bezpieczeństwa zamyka nieaktualny przewodnik.
- Przy szerokości do 680 px działania wizyty są dostępne po dotknięciu nazwiska. Od 992 px widoczne jest standardowe menu boczne, z wyjątkiem telefonów w poziomie. Przed zmianą etykiet lub progów w karcie, nagłówku i menu sprawdź też odpowiednie wskazówki.
- Testy `npm run test:e2e -- pierwsze-kroki karta-lustro-raz` obejmują powłokę, samodzielny Start, DocPro, powrót do edytowanej wizyty na telefonie, pierwszeństwo komunikatu bezpieczeństwa i brak wymuszania odczytu stylu wyników w trakcie wpisywania.
- Kontrola wydania obejmuje również aktualizację z poprzedniej wersji, uruchomienie bez sieci, przejście po krokach, pominięcie, zamknięcie klawiszem Esc i ponowne otwarcie przyciskiem „Pomoc”.
