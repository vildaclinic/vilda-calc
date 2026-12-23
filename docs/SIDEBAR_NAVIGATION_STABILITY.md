# Stała prezentacja panelu podczas nawigacji

Przejście między formularzami nie oznacza braku danych pacjenta. Powłoka zapamiętuje w RAM ostatnią sprawdzoną prezentację przycisków „Zapisz dane”, „Dokumenty”, „Wyczyść” i wskaźnika zapisu. Odtwarzanie docelowego formularza może nadal blokować działania, ale nie zmienia na chwilę całego panelu na szary ani wskaźnika na „Brak danych”.

`Sp_begin` w `vilda_shell.js` działa po istniejącym `Gp_f`, bez dodatkowego zapisu czy przeliczenia. Odczytuje świeżą decyzję `VildaSaveStatusIndicator.getCurrentDecision()`, a nie opóźnioną etykietę `getState()`. Dzięki temu edycja bezpośrednio przed nawigacją nie zachowuje wcześniejszego „Zapisano”.

Trwający zapis celowo zwraca niegotową decyzję porównania. Etykieta „Zapisywanie…” może wtedy przejść przez nawigację wyłącznie, gdy natywny SSI ją publikuje, a `DIX.isSaveUserDataPending()` potwierdza operację nadal należącą do bieżącego zakresu źródła. Nie nadaje to decyzji `ready=true` i nie odblokowuje żadnego przycisku. Bez tego potwierdzenia sama stara etykieta nie wystarcza.

Po takim przejściu gotowy formularz docelowy może jeszcze porównywać dane ze
starą referencją, podczas gdy oryginalny zapis trwa. Wskaźnik zachowuje wtedy
„Zapisywanie…”, także po zakończeniu zapisu źródłowego, aż formularz docelowy
przyjmie tę samą potwierdzoną referencję. Odczyty jej istniejącego odcisku są
chwilowe; mechanizm nie przechowuje danych pacjenta ani nie zapisuje referencji.
Zgodność referencji kończy podtrzymanie i odsłania rzeczywisty stan docelowy,
również „Niezapisane zmiany”. Nie jest wymagane osiągnięcie stanu „Zapisano”.
Strona bez formularza może pokazać potwierdzony wynik operacji źródłowej;
powrót do formularza nadal sprawdza przyjęcie referencji. Nowy zapis docelowy
kończy przejęcie wyniku starszej operacji, także jej późniejszego błędu.

Chrome uwzględnia tę sprawdzoną prezentację również nad gotowym formularzem.
Stan bez aktywnej prezentacji wraca bezpośrednio do natywnego wskaźnika.
Podtrzymanie dotyczy etykiety i jej opisu; rzeczywista dostępność przycisków
oraz ostrzeżenie przed czyszczeniem nadal wynikają z danych formularza.

Zakończenie odroczonego obliczenia należącego do odtwarzania publikuje osobny
sygnał gotowości. Wskaźnik odczytuje ponownie własny stan, a Chrome i powłoka
odświeżają prezentację. Ten sygnał nie oznacza wczytania pacjenta, nie
ustanawia referencji i nie uruchamia obliczeń klinicznych.
Oba natywne kontrolery „Zapisz dane” odczytują ten sam stan oczekiwania lub
błędu odtworzenia spożycia, więc jeden nie włącza przycisku wyłączonego przez
drugi. Zakończenie istniejącego obliczenia odświeża dostępność; samo kliknięcie
zapisu nadal przechodzi pełne kontrole konta, wizyty i gotowości danych.
Kontroler aktualizuje zgodnie atrybuty oraz właściwość `disabled`. W przypadku
linku stylowanego jako przycisk usunięcie samego atrybutu nie usuwa właściwości
ustawionej przez drugi kontroler; pozostawienie jej zmieniało kolor przy następnym
przejściu, mimo że bieżące dane były już gotowe.
Jeśli podsumowanie dokumentów powstało jeszcze podczas odtwarzania, jego
dostępność odzyskuje dopiero świeży odczyt i render bieżących wyników po
zakończeniu odtwarzania. Odświeżenie jest związane z kontem, kluczem, pacjentem,
wersją wczytania i widocznym dokumentem; nie przypisuje starego podsumowania
do nowego pacjenta i nie uruchamia zapisu ani obliczenia formularza.

Przechowywane są wyłącznie stan prezentacji i tożsamości potrzebne do jego sprawdzenia. Nie jest to uprawnienie do zapisu, czyszczenia lub wygenerowania dokumentu. Dotychczasowe `disabled`, `aria-disabled`, kontrolery natywne, kontrola aktywnej ramki i strażnik niezapisanych zmian pozostają źródłem dostępności działań. Atrybuty `data-menu-preparing` i `data-menu-was-enabled` sterują wyłącznie prezentacją.

„Wyczyść” jest natywnym przyciskiem, więc globalny styl `button:disabled`
zmniejsza również jego krycie do 45%. Podczas potwierdzonego przejścia, gdy
przycisk był wcześniej dostępny, zachowane są zarówno kolory, jak i pełne
krycie. Sam przycisk nadal pozostaje zablokowany do gotowości formularza.
Zwykły stan niedostępny poza tym przejściem zachowuje dotychczasowy wygląd.
Testy porównują również przezroczystość; sama zgodność wartości `color`
i `background` nie dowodzi niezmienności faktycznego wyglądu.

Gotowy, pusty formularz również może udostępniać „Wyczyść”. Jego świeża,
potwierdzona decyzja `hidden` zachowuje podczas przejścia wyłącznie wygląd tego
przycisku. Nie przenosi stanu zapisu ani prezentacji „Zapisz dane” i „Dokumentów”.
Obowiązują te same kontrole konta, klucza, dokumentu i operacji wczytania co
dla pacjenta; sam brak identyfikatora nie dowodzi pustego formularza.
Gotowość celu kończy podtrzymanie. Rzeczywista edycja, czyszczenie, zmiana
pacjenta lub konta oraz publikacja niepustego stanu źródła je unieważniają.
Natywna blokada „Wyczyść” podczas odtwarzania pozostaje aktywna.

Prezentacja jest ważna wyłącznie w obrębie tej samej sesji klucza Vaulta, konta, pacjenta, wizyty i żądania nawigacji. Sprawdzane są rzeczywiste dokumenty źródłowy i docelowy, ich ramki oraz zapisany znacznik jawnego wczytania `vilda:sharedLoadSeq`. Jawne wczytanie, Nowa wizyta, Odtwórz, import, Wyczyść i rzeczywista edycja unieważniają poprzednią prezentację. Wylogowanie, tryb gościa, wymiana klucza, zmiana pacjenta lub przeładowanie docelowej ramki również kończą jej ważność.

Zwykłe `persist-restored`, `main-session-restored` i `dob-restored` oznaczają odtwarzanie tej samej sesji. Nie są samodzielnie nową wizytą. Liczniki `applyLoadedData` poszczególnych ramek nie są ze sobą porównywane.

Jawne wczytanie ma osobną, neutralną prezentację „Wczytywanie…”. DIX rozpoczyna
ją dopiero przy rzeczywistym zastosowaniu zaakceptowanej operacji. Obejmuje ona
oczekiwanie na wybór „Nowy pomiar” lub „Odtwórz zapis” oraz istniejące odroczenie
odtworzenia. Nie korzysta z poprzedniego „Zapisano”. Opaque ticket wyboru nie
nadaje uprawnień; wiąże jedynie prezentację z konkretnym wczytaniem i jego
dotychczasowymi granicami konta, klucza, dokumentu, pacjenta i sekwencji.
Gotowa, świeża decyzja SSI zgodna z opublikowanym stanem kończy tę prezentację.
Nie ma minimalnego czasu jej wyświetlania. Zakończona prezentacja nie odżywa
przy późniejszym przeliczeniu lub edycji. Nieudane wczytanie, zmiana kontekstu
i rzeczywista edycja wycofują ją; zamknięcie wyboru pozostawia natywny domyślny nowy pomiar.
Wskaźnik w nagłówku telefonu pozostaje wtedy widoczny. Trzy przyciski mają
jedną neutralną paletę, a ich faktyczne blokady pozostają natywne. Po zakończeniu
każdy wraca do własnej dostępności: nowy pomiar nadal wymaga uzupełnienia danych
do zapisu. Zwykłe odświeżenie gotowości aktualizuje razem wskaźnik i wygląd
przycisków; nie wymaga ponownego zdarzenia zakończenia wczytania.

Odświeżenie strony (F5) zaczyna nowy dokument, więc nie ma poprzedniej
prezentacji w RAM. Startowa prezentacja Chrome pokazuje neutralne
„Wczytywanie…” tylko dla wybranego pacjenta i istniejącej sesji przeglądarki.
Obecność sesji oznacza oczekiwanie na jej sprawdzenie, a nie potwierdzenie
zapisania danych. Po uruchomieniu źródła sprawdzane są jego rzeczywisty
wynik odtworzenia, konto, klucz, dokument i decyzja SSI. Wskaźnik przechodzi
bezpośrednio do aktualnego stanu, również „Niezapisane zmiany”. Pusty start
bez pacjenta nie otrzymuje tej prezentacji ani wskaźnika w nagłówku telefonu.

DIX udostępnia istniejący, niezmienny wynik startowego odtwarzania przez
`getInitialMainSessionRestoreState()` i powiadamia UI zdarzeniem
`vilda:initial-main-session-restore-settled` po jego ustaleniu. Odczyt nie
rozpoczyna odtwarzania ani nie pobiera danych. Pusty lub nieudany wynik
kończy oczekiwanie; edycja, czyszczenie, jawne wczytanie i zmiana kontekstu
unieważniają startową prezentację. Zakończona prezentacja nie odżywa.
Nie ma dodatkowego opóźnienia, a faktyczna gotowość działań nadal wynika
z ich natywnych kontrolerów.

Test F5 obserwuje każdą malowaną klatkę przy spowolnieniu CPU, od pierwszego
pojawienia się kontrolki. Sprawdza oba końcowe stany, pusty formularz,
desktop i telefon, pełne rekordy w bazie, referencję zapisu i ostrzeżenie
przed czyszczeniem niezapisanych zmian. Test centyli po F5 oczekuje na
rzeczywiste zakończenie odtwarzania przed dotychczasową asercją „Zapisano”;
sam poprawny wynik centylowy może pojawić się wcześniej.

Automatyczne zastąpienie nieaktualnej, wcześniej przygotowanej ramki jest osobnym, wąskim etapem istniejącego `Gp5_przeladuj`. Powłoka oczekuje wyłącznie jego konkretnego zwiększenia generacji i nowego dokumentu. Wycofany dokument nie jest źródłem konta ani uprawnienia. Ręczne `B`/Reload i dowolna inna podmiana dokumentu nie korzystają z tego wyjątku. Zwykłe powiadomienie startowe `guest:false` sprawdza bieżące granice sesji; wejście w tryb gościa nadal unieważnia prezentację. Klucz nowej ramki jest wiązany dopiero po opublikowaniu `AuthUI.isBootReady()`: jego ustanawianie podczas startu nie jest zmianą konta. Obce konto lub jawny tryb gościa są odrzucane także przed końcem startu, a wymiana już związanego klucza zawsze kończy prezentację.

Obserwacja stanu źródłowego SSI odczytuje wyłącznie jego opublikowaną etykietę i gotowość. Reaguje na zmianę samego stanu, a nie na zmianę tytułu, dzięki czemu opóźniona stara etykieta „Zapisano” nie zastępuje świeżo ustalonego „Niezapisane zmiany”. Potwierdzony własny zapis tej samej osoby jest sprawdzany istniejącą migawką DIX; prezentacja czeka na rzeczywistą publikację SSI. Nie odczytuje wtedy formularza ukrytej ramki. Widoczny błąd zapisu zachowuje własną etykietę, także gdy porównanie danych opisuje te dane jako niezapisane.

Każdy element wraca do aktualnego stanu po gotowości własnego źródła. Dokumenty udostępniają osobny odczyt `getReadinessPhase()` (`preparing`, `ready`, `unavailable`, `busy`); kształt istniejącego `getState()` jest zachowany. Prawdziwy brak wymaganych danych lub nieobsługiwana strona nadal daje stan niedostępny. Na podstronach bez formularza wskaźnik pozostaje prezentacją bieżącego pacjenta, a przyciski zachowują właściwą dla tej podstrony dostępność.

Nie ma limitu czasowego maskującego zmianę stanu, cache w pamięci trwałej ani zmiany referencji zapisu. Ta poprawka nie zmienia wzorów, danych klinicznych ani wyników obliczeń.

Testy jednostkowe wywołują rzeczywisty kod powłoki i Chrome: świeża decyzja wobec opóźnionej etykiety, koniec przygotowywania, strony bez formularza, brak uprawnień wynikających z kolorów, zmiany konta/klucza/pacjenta/dokumentu oraz jawne granice wizyty. Testy natywne muszą dodatkowo obserwować faktycznie malowane klatki na zimnych i rozgrzanych przejściach Start–DocPro przy normalnym i spowolnionym CPU.

## Nagłówek na telefonie i tablecie (wariant 3B, 2026-12-15)

Właściciel wybrał wariant 3B. Dyskietka po lewej stronie chipa zastępuje
drugi wiersz z napisem „Zapisz zmiany”. Jest osobnym przyciskiem 44 × 44 px
i wywołuje tę samą akcję co dotychczas. Dotknięcie danych pacjenta
otwiera szczegóły. Oba przyciski zachowują własne etykiety i obsługę klawiatury.

Na telefonie pod imieniem i wiekiem znajduje się nazwisko, a niżej data
urodzenia i stan zapisu. Na tablecie data i stan zajmują drugą kolumnę.
O układzie decyduje miejsce pozostałe po wyświetleniu pozostałych przycisków,
w tym ostrzeżenia synchronizacji. Przy ograniczonej szerokości pierwszeństwo
ma nazwisko. Pełne dane są dostępne w szczegółach i w etykiecie dostępności.
Układ na komputerze i reguły zapisu wizyty pozostają bez zmian.

Właściciel zaakceptował 2026-12-16 ukrycie samotnej dyskietki, gdy chip
jest ukryty i zapis jest niedostępny. Na pustym ekranie Gabinetu menu,
lupa i dzwonek zachowują swoje miejsca. Przy karcie tylko do odczytu
dyskietka pozostaje w chipie jako nieaktywna. Po uzupełnieniu formularza
Szybkiej ścieżki można nią zapisać nowego pacjenta jeszcze przed
utworzeniem karty.

## Zapis tej samej wizyty na innych podstronach (P-STALE-MENU, 2026-12-14)

Właściciel zaakceptował uproszczoną makietę na komputer i telefon. Na górze
panelu pozostaje miejsce na pacjenta, datę lub powrót do wizyty oraz stan
zapisu. Poniżej jest pełnej szerokości „Zapisz zmiany” z dotychczasowym
gradientem, kolorem i czcionką, pod nim „Dokumenty” i „Wyczyść”. Długie
nazwisko nie przesuwa nawigacji. Na telefonie zapis otwartej wizyty jest
dostępny także z nagłówka przy zamkniętym menu. W małym oknie „Szybkie
obliczenie” nad klawiaturą zostawiamy miejsce na obrys aktywnego pola.
Przy przewijaniu zaokrąglamy przesunięcie w górę do pełnego piksela,
aby WebKit zachował widoczną dolną krawędź. Pola i przyciski zachowują
co najmniej 44 piksele wysokości.

Wcześniejszy mechanizm przekazywania wyglądu (`Sp_begin`) sam w sobie nadal
nie daje uprawnień. Zapis z kafli Start lub innej podstrony korzysta z osobnej
operacji związanej z jedną wizytą.

1. Przed ukryciem gotowego formularza Start lub DocPro `Sm_parkMenuVisit`
   sprawdza natywną akcję. `VildaHomeEncounter.captureMenuSave` wiąże ją
   z otwartą wizytą i przygotowuje dane przez `captureVisitArchiveSubmission`.
   Kopia istnieje tylko w pamięci tej karty. Samo przejście nie zapisuje wizyty.
2. Przycisk, skrót w nagłówku oraz Ctrl/Cmd+S wymagają aktualnego konta,
   klucza, dokumentów ramek, kontekstu pacjenta i możliwości powrotu do tej
   samej wizyty. Sprawdzane są też data, wersja, zakres odtworzenia i zmiany
   wspólnej oceny pokwitania. Zapis jest blokowany przy kolizji z innym
   edytorem lub niezapisanym pomiarem Klirensu. Wyniki badań nadal wymagają
   własnej akcji. Rejestracja i Szybka ścieżka pozostają oddzielne.
3. Moduł wizyty używa natywnego zapisu z potwierdzeniem. Zachowuje kontrole
   poprawności i wersji. Równoległe żądanie nie rozpoczyna drugiego zapisu.
   Wynik wolno pokazać jedynie aktualnemu właścicielowi. Po zmianie pacjenta
   lub konta poprzedniej operacji nie da się wznowić z prezentacji panelu.
   Potwierdzenie może dotrzeć po przejściu np. z Notatnika przez DocPro do
   Terminarza. Powłoka sprawdza wtedy pierwotne dokumenty ramek, konto,
   kartotekę i wizytę. Aktualizuje wersję tej samej otwartej wizyty.
   Kolejny zapis wymaga odrębnego sprawdzenia aktualnego formularza.
4. „Dokumenty” z narzędzia najpierw przywracają sprawdzony formularz.
   Przed otwarciem dialogu powłoka ponownie sprawdza konto, pacjenta, wizytę
   i docelowy dokument. Sam powrót nie zleca zapisu.
5. „Wyczyść” używa natywnych kontroli i ostrzeżenia o niezapisanej pracy.
   Podczas zapisu jest zablokowane. Przy awarii ładowania formularza lub
   braku jego zabezpieczeń `vilda_clear_recovery.js` oferuje Start w osobnej karcie
   z `noopener`. Pozostawia poprzednie okno z jego danymi i nie usuwa
   kartoteki, konta ani pamięci podręcznej. Nowa karta może wymagać logowania.
   Podczas instalacji offline pobieramy skrypt we wspólnym pakiecie interfejsu
   wizyt. Zachowuje własny adres, weryfikację treści i niezależne uruchamianie
   przed skryptami formularza. Limit 600 żądań instalacji pozostaje bez zmian.
6. Po zamknięciu informacji o zapisie klawiszem Esc wygasające okienko
   od razu zwalnia „Wyczyść”. Pozostałe otwarte okna nadal blokują akcję.
   Gdy usunięto kartę, Start może pamiętać identyfikator pacjenta, a otwarty
   później DocPro zna wyłącznie dane w niezapisanym formularzu. Po świadomym
   odrzuceniu takiego formularza menu może wyczyścić jego kopię w ukrytym
   formularzu tylko przy zgodności konta, pacjenta i wizyty. Sprawdza je
   przed rozpoczęciem oraz tuż przed przekazaniem czyszczenia. Sam brak
   otwartej karty nie wystarcza do ustalenia zgodności.

Testy w przeglądarce obejmują położenie menu i styl przycisku,
zapis i ponowne użycie skrótu podczas zapisu, zachowanie wizyty przy
otwieraniu Dokumentów oraz awarie ładowania. Dane są fikcyjne.

### Wyczyść na podstronach (2026-12-15)

- Z narzędzi, kafli Startu i Gabinetu można wrócić do karty otwartej
  do przeglądania. „Dokumenty” otwierają jej okno dokumentów. „Wyczyść”
  pyta o zamknięcie karty w tym samym oknie. Anulowanie zachowuje pracę.
  Potwierdzenie zamyka kartę i wraca do Gabinetu. Przeglądanie nie daje
  prawa zapisu. Edytowana wizyta zachowuje swoje opcje zapisu i odrzucenia.
- Przed powrotem powłoka sprawdza widoczną stronę, konto i właściciela
  formularza. Po powrocie nadal muszą zgadzać się pacjent, wizyta i wersja.
  Odświeżenie danych pacjenta po zapisie ponownie sprawdza dostępność akcji.
  Gdy wcześniej załadowany DocPro odzyskuje prawo edycji wizyty, jego
  formularz ponownie ocenia przyciski także bez dotknięcia pól.
  Na Klirensie potwierdzenie zapisu wizyty pochodzi z jej edytora. Oddzielny
  wynik Klirensu zachowuje własną obsługę zapisu.
- Przed zamknięciem karty z menu sprawdzamy pojedynczy wynik i pakiet,
  także w tle. Niezapisane pola, częściowy zapis lub otwarte okno przypięcia
  wymagają dokończenia pracy lub wyczyszczenia pól w Jednostkach lab.
  Wstępne ładowanie laboratorium w tle nie blokuje zamknięcia karty.
  Sprawdzanie pól zaczyna się po pierwszym otwarciu tego panelu.
- Bez karty osobne obliczenie można wyczyścić w kalkulatorze dawki GH / IGF-1,
  HOMA, Steroidach, pojedynczym badaniu oraz formularzach posiłku i dawki
  w Cukrzycy.
  Menu nie usuwa tabeli dnia, notatek ani pozycji terminarza. Bez dostępnego
  formularza „Wyczyść” jest nieaktywne. Dotyczy to również stron
  informacyjnych otwieranych poza powłoką.
