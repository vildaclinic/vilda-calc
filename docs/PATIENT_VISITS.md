# Trwała tożsamość wizyty pacjenta

Baza implementacji: `audyt` `40d742d38f4d2924d3ba85a50d746790d0de6644` (14.11.2026).

## Wizyta a zapis wersji

`patientId` identyfikuje kartę pacjenta, `visitId` — wizytę, a `snapshotId` — techniczny zapis jej stanu. Jedna wizyta może mieć wiele zapisów. Numer `seq` nadal służy wyłącznie porządkowaniu wersji przy remisie czasu. Nie jest numerem wizyty.

Tożsamość znajduje się w szyfrowanym `payload.visit` razem z klinicznym stanem zapisu. Format ma `version: 1`, `visitId`, `patientId`, `clinicalDateISO`, `createdAtISO` i `origin`; dla dawnych zapisów także `dateSource`. Nowe wizyty otrzymują losowy UUID z kryptograficznego generatora przeglądarki. Data medyczna jest odrębna od czasu zapisu. Korekta daty nie zmienia `visitId`.

Nie powstaje nowy magazyn ani osobny nieszyfrowany indeks danych klinicznych. Metadane istniejących znaczników usunięcia mogą zawierać `visitCipher`: zaszyfrowany obiekt `{version: 1, visitId}`, bez dat medycznych i pomiarów. Pozwala on zachować decyzję o ręcznym usunięciu również po wygaśnięciu 30-dniowej treści Kosza; obowiązuje dotychczasowy 365-dniowy czas życia znacznika usunięcia. Bieżąca rodzina modułów przestrzeni klinicznej obsługuje ten szyfr; historyczne rodziny pozostają niezmienne. Najnowszy zachowany zapis każdej wizyty jest jej pełnym stanem. Kolejność wersji wewnątrz wizyty jest zgodna z dotychczasowym odczytem głównego zapisu (`yr`: czas utworzenia zapisu, potem czas poprawki, rewizja i rozstrzygnięcie remisu). Przypięcie lub poprawienie starszej technicznej wersji nie zastępuje nowszej. Jawne przywrócenie tworzy nowy zapis tej samej wizyty. Retencja może usuwać nadmiarowe wersje techniczne, ale musi zachować co najmniej jeden pełny zapis każdej wizyty, także po przekroczeniu dotychczasowego limitu 40 wersji. Liczba przechowywanych zapisów może więc wzrosnąć. Jawne usuwanie przez użytkownika pozostaje osobną operacją. Znana ręcznie usunięta najnowsza wersja nadal rozstrzyga, który zapis wizyty podlegał ochronie: samo jej usunięcie nie nadaje trwałej ochrony starszym, wcześniej przyciętym rewizjom. Nie odtwarzamy z tego powodu danych z cienia retencji. Nowszy jawny zapis lub przywrócenie zachowuje normalne reguły porządkowania.

## Cykl pracy

- Pierwszy zapis bieżącej wizyty utrwala identyfikator; kolejne poprawki zachowują go.
- „Nowy pomiar” tworzy nową wizytę, również tego samego dnia. Zmiana daty kalendarzowej sama nie kończy otwartego kontekstu wizyty.
- „Odtwórz zapis” i przywrócenie dawnej wersji kontynuują tożsamość tej wizyty; techniczna wersja nadal otrzymuje własny identyfikator.
- Jawny import zwykłego pliku JSON zachowuje tożsamość wizyty, wiążąc ją z zaakceptowanym lokalnym kontekstem karty. Identyfikator pacjenta z pliku nie nadaje uprawnień do lokalnej karty. Spóźniony odczyt pliku po zmianie konta, pacjenta, formularza lub po nowszym imporcie jest odrzucany.
- Sesja formularza przenosi `visit` przez odświeżenie strony i przejście Start/DocPro. Sam identyfikator, bez danych pacjenta, nie tworzy niepustego formularza.
- Nowy pomiar w karcie pacjenta tworzy osobną wizytę; edycja pomiaru zachowuje identyfikator. Dopisanie historycznego punktu wzrastania nie jest automatycznie nową bieżącą wizytą.
- Powiązanie z `patientId` jest potwierdzane wynikiem zapisu w sejfie. Zmiana konta, czyszczenie i zmiana pacjenta nie mogą przenieść obcego kontekstu.
- Pierwszą wizytę nadaje formularzowi zwykły odczyt danych: autozapis sesji albo sprawdzenie wskaźnika zapisu. Jeżeli wypadnie to przy otwartym oknie „Niezapisane zmiany”, strażnik nie uznaje tego za zmianę formularza. Wizyta musi być nowa, bez pacjenta albo pacjenta formularza, a reszta formularza bez zmian (P-WIZYTA-PRZYDZIAL, `docs/ZRODLA_ARTEFAKTOW.md`).

`user.pubertyAssessmentVisit.visitId` pozostaje odrębnym znacznikiem oceny pokwitania. Nie wolno go traktować jako globalnego identyfikatora wizyty.

W formularzu Klirensu odtworzenie tej samej wizyty zachowuje zapisaną datę pomiaru (`user.measuredAtISO`), gdy zgadzają się pacjent, identyfikator wizyty, masa i wzrost. Dzięki temu samo otwarcie kalkulatora zachowuje stan zapisanej wizyty. Ręczna zmiana pomiaru podlega zwykłej ochronie niezapisanych zmian.

### Przyjęcie pomiarów z innego okna

Jeśli podczas pracy inna osoba dopisze pomiar, opcja „Przyjmij dane z bazy” zachowuje go w zapisywanej wersji karty. Po potwierdzeniu zapisu ten sam pomiar powinien być widoczny w odpowiedniej tabeli i w kopii roboczej. Odświeżenie strony i ponowne zapisanie bez zmian zachowują przyjęte wiersze. Świadome usunięcie wiersza w tabeli nadal działa. Jeśli przyjmiesz poprawioną wartość pomiaru, zmieni się także ten sam pomiar w „Szacowanym spożyciu energii”, a spożycie przeliczy się w Gabinecie i w DocPro. Gdy nie wiadomo na pewno, który wiersz jest tym pomiarem, „Spożycie” zostaje bez zmian. Sprawdź go wtedy w tabeli.

Okno pojawia się także wtedy, gdy w innym oknie lub na innym urządzeniu poprawiono tylko wiek albo dzień pomiaru, i pokazuje dzień po obu stronach. W PRO dotyczy to też pomiaru z ostatniej wizyty, razem ze wzrostem i masą. „Przyjmij dane z bazy” bierze tylko to, co zmieniono gdzie indziej. Własna poprawka innej wartości tego pomiaru zostaje. „Zapisz to, co w formularzu” zostawia wersję z formularza, a „Anuluj zapis” niczego nie zapisuje. Dzień dopisany gdzie indziej do pomiaru bez dnia zostaje w zapisie bez pytania.

W „Jednostkach lab.” to okno się nie otwiera, bo formularz wizyty jest wtedy ukryty. Jeśli pomiary pacjenta zmieniono gdzie indziej, wyniki się nie zapisują, a komunikat prosi o „Wróć do wizyty” i „Zapisz zmiany”. Wpisane wyniki zostają w „Jednostkach lab.”. Po zapisaniu wizyty wróć tam i zapisz je jeszcze raz. Tak samo jest z wynikiem dopisywanym w oknie przypomnień oraz z notatką i opisem wyniku w Karcie otwartej lupą w nagłówku: najpierw zapisz wizytę, a potem dodaj wpis jeszcze raz. Przy zapisie notatki w otwartej wizycie okno pojawia się nad notatką.

Okno pojawia się też nad oknem zmiany pacjenta („Zapisz, zakończ wizytę i przejdź”) i zamykania karty („Zapisz i zamknij”). Po „Przyjmij dane z bazy” albo „Zapisz to, co w formularzu” aplikacja zapisuje wizytę i otwiera wybranego pacjenta albo zamyka kartę. Po „Anuluj zapis” niczego nie zapisuje i wraca do poprzedniego okna.

Jeśli pytanie pojawi się podczas kończenia wizyty, zobaczysz komunikat „Wizyta pozostaje otwarta. Sprawdź aktualne zmiany przed zakończeniem.”. Sprawdź nowy wynik i ponownie wybierz „Zakończ wizytę”.

Przed aktualizacją formularza aplikacja sprawdza konto, pacjenta i identyfikator wizyty. Jeżeli w trakcie zapisu zmieniono tabelę lub nie można potwierdzić zapisanej wersji, zabezpiecz lokalne zmiany i ponownie otwórz właściwą wizytę z historii. Na starszych wersjach aplikacji po ponownym zapisie mogło brakować przyjętego pomiaru. W takim przypadku sprawdź wcześniejsze wersje tej samej karty.

Jeśli podczas kończenia wizyty w Gabinecie lub DocPro przyjmiesz pomiary z bazy, formularz pokaże uzupełnioną historię. Gabinet może zakończyć wizytę, gdy pełna treść formularza odpowiada potwierdzonej wersji tej samej wizyty w sejfie i status wskazuje zapis. Jeżeli w tym czasie zmienisz jeszcze inne pole, wizyta pozostanie otwarta. Przed kolejnym zapisem sprawdź bieżące wartości.

### Kopia robocza po odświeżeniu (2026-12-15)

Przy wznowieniu edycji Gabinet sprawdza pacjenta, wizytę, wersję i skrót treści zapisu w sejfie. Sprawdza też, czy kopia formularza należy do tej wersji. Identyfikator `draftId` jest w szyfrowanej sesji edycji. Pole `_vildaVisitDraft` w kopii przeglądarki zawiera losowe identyfikatory wersji i konkretnej kopii. Przy potwierdzeniu zapisu zmienia się identyfikator wersji. Jeżeli formularz przekazano już narzędziu, potwierdzenie może objąć dokładnie tę kopię. Znaczniki pozostają poza zapisem wizyty.

Po odświeżeniu w Jednostkach lab. pierwszy zapis wizyty może potwierdzić dokładnie tę kopię, którą odtworzył ukryty formularz. Gdy wynik badania lub dokument wymaga najpierw zapisania wizyty, moduł czeka na zakończenie próby zabezpieczenia sesji edycji. Przed dopisaniem wyniku lub dokumentu ponownie sprawdza właściciela i potwierdzoną wersję wizyty.

Gdy w kopii i w sejfie widnieją różne wersje albo brakuje potwierdzenia po aktualizacji aplikacji, szkic pozostaje do porównania. Gabinet pokazuje różniące się wartości masy i wzrostu, jeśli są dostępne po obu stronach w tej samej wizycie. Przed ponowną edycją sprawdź pozostałe zmiany w formularzu i otwórz aktualną wizytę z historii. Ponowne otwarcie wczyta dane z sejfu.

## Dawne dane

Z dostępnych dawnych wersji można odtworzyć tylko wizyty przybliżone. Preferowana jest zapisana data medyczna; czas technicznego zapisu jest rozwiązaniem zastępczym. Dzień dla znaczników czasu wyznaczamy w stałej strefie `Europe/Warsaw`, niezależnie od strefy urządzenia; brak daty pozostaje nieznany. Wynik otrzymuje `origin: legacy-inferred`, jest oznaczany w interfejsie i nie stanowi pewnego dowodu, że tego dnia odbyła się dokładnie jedna wizyta.

Przypisanie musi być stabilne pomiędzy urządzeniami i utrwalone przed scaleniem kart pacjenta. Przeniesienie zapisów do innego `patientId` nie może nadać wizytom nowych identyfikatorów. Wersji usuniętych przed tą zmianą nie można odzyskać; dwa rzeczywiste spotkania tego samego dnia w starym formacie mogą pozostać nierozróżnialne.

## Przeglądanie

`VildaVault.getPatientVisits(patientId)` udostępnia wizyty oraz ich kanoniczne zapisy. Nowa „Historia wizyt” w Karcie pacjenta pokazuje datę, wiek i zapisane dane wizyty. Podgląd nie wczytuje formularza, nie zapisuje nowych wartości klinicznych i nie przelicza dawnych wyników według aktualnych norm. Zmiana pacjenta lub konta unieważnia oczekujący odczyt.

„Historia wersji” pozostaje narzędziem szczegółowej historii i jawnego przywracania. Osobna makieta przestrzennej osi wizyt nie jest częścią tej implementacji.

### Odczyt, edycja i kartoteka

Po wybraniu pacjenta Gabinet pokazuje ostatni zapis w trybie odczytu. W Analizie
i osadzonym DocPro można obejrzeć zapisane pomiary, dane pokwitaniowe, dane
okołoporodowe i zastosowane ustawienia obliczeń. Dane wizyty można zmieniać po
wybraniu „Rozpocznij nową wizytę” lub „Edytuj wizytę” w szczegółach konkretnej
wizyty. Samo otwarcie Historii wizyt zachowuje bieżący formularz.
Ponowne wybranie pacjenta z listy otwiera jego ostatnią wizytę.

Zapisana wizyta w „Tylko odczyt” zawsze ma w „Opcjach” nagłówka karty „Edytuj wizytę z …”
(decyzja właściciela z 2026-12-08, `docs/clinical/EDM_AGENT_GUIDE.md` § 2 pkt 10). Po odświeżeniu
strony albo ponownym uruchomieniu aplikacji na telefonie Start pamięta wybranego pacjenta, ale nie
wizytę, którą pokazywał. Otwarcie karty przyciskiem pacjenta w menu bocznym, w menu telefonu,
przez „Otwórz kartę pacjenta” w okienku pigułki nagłówka albo „Otwórz kartę” na Starcie czyta wtedy
ostatnią zapisaną wizytę, tak jak wybór z listy (P-KARTA-PO-ODSWIEZENIU). Przy niezapisanych danych
albo błędzie zapisu karta tylko się pokazuje, bez odczytu wizyty, jak opisano niżej dla „Zamknij kartę
pacjenta”.

W Karcie pacjenta i DocPro „Zapisz zmiany” oraz skrót Ctrl+S lub Cmd+S zapisują bieżące dane i pozwalają kontynuować pracę. Kolejny zapis aktualizuje tę samą wizytę. „Zakończ wizytę” zapisuje ostatnie zmiany i otwiera podgląd tej wizyty. Dwie wizyty tego samego dnia rozróżnia `visitId`. Po przejściu do rejestracji nowej osoby można wrócić do rozpoczętej wizyty przyciskiem z nazwą pacjenta i dostępną datą.

W DocPro podczas nowej wizyty lub edycji zapisanej wizyty na telefonie i tablecie dotknij danych pacjenta w nagłówku i wybierz „Zakończ wizytę”. Na komputerze rozwiń strzałkę „Więcej działań wizyty” obok „Zapisz zmiany” w menu bocznym. Obie drogi korzystają z otwartego formularza DocPro. Pusty szkic trzeba najpierw uzupełnić. Gdy nie można zakończyć wizyty, formularz pozostaje otwarty i aplikacja wyświetla komunikat.

Po zmianie masy lub wzrostu zapis korzysta z wyniku szacowanego spożycia energii przeliczonego dla aktualnych pomiarów. Jeśli po zmianie w DocPro Start jeszcze nie odebrał pomiaru, „Zapisz zmiany” i „Zakończ wizytę” czekają na zgodność pól do 2,5 s. W tym czasie można zobaczyć komunikat „Aktualizuję pomiary…”. Zapis wymaga potwierdzenia tego samego formularza, konta, pacjenta i wersji wizyty oraz zgodności historii pomiarów. Kolejna edycja przerywa oczekiwanie. Przy trwałej różnicy aplikacja wskazuje pole do sprawdzenia. Po usunięciu przyczyny trzeba ponownie wybrać zapis lub zakończenie.

Po powtórzeniu tego samego pomiaru w nowej wizycie tego samego dnia DocPro może nadal pokazywać automatyczną kopię pomiaru w obu tabelach wzrastania. Przy porównaniu ze stanem zapisanym wskaźnik pomija wyłącznie zgodną parę takich wierszy z tym samym identyfikatorem, datą, wiekiem, masą i wzrostem. Odrębne pomiary, zmiany dat i adnotacje pozostają widoczne w porównaniu. Sama kontrola stanu zapisu nie zmienia historii.

Otwarcie archiwalnej wizyty i wybranie „Zakończ wizytę” bez edycji zachowuje jej dotychczasową rewizję.

Potwierdzenie korekty podaje datę wizyty. Przy dawnym wpisie znanym jedynie z czasu zapisu komunikat podaje dzień zapisu i informuje, że data wizyty jest nieustalona.

Przejście z Analizy do DocPro i powrót zachowują szkic. W kalkulatorze leczenia hormonem wzrostu lekarz widzi wynik przygotowany do zapisu. „Zapisz zmiany” utrwala w wizycie ostatnie prawidłowe obliczenie wybrane przez lekarza. Samo otwarcie kalkulatora zachowuje dotychczasowe dane. Zdarzenia włączenia, kontynuacji i zakończenia leczenia lekarz dokumentuje w zakładce monitorowania.

Przejście do Lab zachowuje szkic. Zatwierdzenie pierwszego wyniku przypisanego do nowej wizyty może ją utrwalić także wtedy, gdy lekarz nie wprowadził pomiarów.

Przejście do Gabinetu zachowuje kontekst pracy. „Zamknij kartę pacjenta” odłącza pacjenta. W nagłówku karty jest to ciche działanie „Zamknij kartę” obok „Opcje”, a na telefonie ostatnia pozycja menu „Opcje”. Przy niezapisanej zmianie lekarz może wrócić do wizyty, zapisać ją i zamknąć kartę albo wyraźnie odrzucić niezapisane zmiany. Zapisane wizyty, wyniki i notatki pozostają w kartotece.

Gdy Start albo Gabinet przykrywa pacjenta z niezapisanymi danymi (np. po aktualizacji aplikacji lub ponownym otwarciu aplikacji na telefonie, gdy wizyty nie udało się wznowić), w menu bocznym w miejscu „Wyczyść” jest aktywne „Zamknij kartę pacjenta”. Otwiera ono kartę tego pacjenta i zadaje to samo pytanie o zamknięcie. Przy zapisanym pacjencie przycisk na Starcie pozostaje nieaktywny.

W aplikacji z ekranu początkowego iPhone'a, gdy iOS zamknie aplikację w tle (P-PRZERWANA-PRACA), formularz przed zalogowaniem jest pusty. Jeżeli wizyta pacjenta z kartoteki miała niezapisane zmiany, po zalogowaniu tego samego konta aplikacja pyta „Przywrócić niezapisane dane pacjenta X?”. „Przywróć” otwiera kartę X z wizytą jak po odświeżeniu strony (zmiany niezapisane, strażnik zapisu działa), „Odrzuć” usuwa kopię. Inne konto na tym telefonie niczego nie widzi. Kopia wygasa wtedy, kiedy sesja zablokowałaby się z bezczynności; „Wyloguj się” i zapis wizyty ją usuwają.

### Zmiana pacjenta przy otwartej wizycie (P-WIZYTA-ZMIANA-PACJENTA)

Decyzje właściciela z 2026-12-07 (makiety T0–T6 i E0–E3). Gabinet prowadzi naraz jedną otwartą wizytę.

- **Jedno okno.** Wybór innej osoby w Gabinecie, w bazie pacjentów powłoki albo „Szybka ścieżka” przy otwartej wizycie (nowej lub edytowanej) zawsze pyta o jej zakończenie. Okno pokazuje obie osoby: „Teraz otwarta” (ze stanem: „Zapisano”, „Pusty szkic” albo „Niezapisane zmiany”) i „Otworzysz”.
  - Niezapisane zmiany: „Zapisz, zakończ wizytę i przejdź”, „Wróć do wizyty”, „Odrzuć zmiany i przejdź”, „Anuluj”. Odrzucenie usuwa tylko zmiany od ostatniego zapisu.
  - Zapisana wizyta: „Zakończ wizytę i przejdź” (wizyta zostaje w historii), „Wróć do wizyty”, „Anuluj”.
  - Pusty szkic nowej wizyty: „Zamknij szkic i przejdź” (historia się nie zmienia).
  - Na telefonie okno jest arkuszem u dołu ekranu i zasłania dolne menu.
  - Okno w innym panelu (np. baza pacjentów w DocPro) pyta za Start. Start przyjmuje odpowiedź bez drugiego pytania: odrzucenie odrzuca, zapis zapisuje raz (decyzja właściciela z 2026-12-08). Odpowiedź dotyczy tej samej osoby, tej samej wizyty i tych samych zmian. Gdy formularz zmieni się po pytaniu, odpowiedź nie obowiązuje i trzeba wybrać jeszcze raz.
- **Tylko odczyt.** Przeglądanie karty bez otwartej wizyty zmienia pacjenta bez pytania.
- **Start.** Nad kafelkami Startu karta „Wizyta w toku” podaje osobę, wiek, datę urodzenia, rodzaj i datę wizyty oraz godzinę otwarcia („otwarta od 10:42”), z przyciskami „Wróć do wizyty” i „Zakończ wizytę”. Przy karcie tylko do odczytu jest to „Otwarta karta” z datą ostatniej wizyty, „Otwórz kartę” i „Zamknij kartę”. „Zakończ wizytę” działa jak przycisk w nagłówku wizyty, więc pusty szkic trzeba najpierw uzupełnić albo zamknąć przy zmianie pacjenta.
- Przy pustej nowej wizycie menu pokazuje „Szkic wizyty” również po przejściu między narzędziami, np. z Notatnika do Terminarza. Gdy wprowadzisz zmiany, zobaczysz „Niezapisane zmiany”.
- Po powrocie z DocPro, Klirensu lub Jednostek lab. Start ponownie pokazuje tę samą kartę albo wizytę, gdy potwierdzi bieżącego pacjenta. „Zamknij kartę” korzysta z tych samych zabezpieczeń co w nagłówku karty.
- Po przejściu do „Szybkiej ścieżki” i powrocie bez wpisywania danych poprzednia karta pozostaje odłączona. DocPro otwiera pusty formularz ze stanem „Brak danych”. Poprzednią kartę można ponownie wybrać w Gabinecie.
- **Rejestracja nowej osoby** nadal odkłada wizytę. Nad formularzem pasek „Wizyta czeka w tle” prowadzi z powrotem do wizyty. Po założeniu kartoteki otwarcie nowej osoby pyta o zakończenie odłożonej wizyty (jak wyżej).
- **Nagłówek telefonu.** Pigułka w nagłówku podaje imię, inicjał nazwiska i wiek („Antoni F. · 13 l.”; poniżej 2 lat w miesiącach, poniżej miesiąca w tygodniach), a pod nimi stan: „Tylko odczyt”, „Szkic wizyty 07.12”, „Wizyta 07.12 · zapisano”, „Edycja 17.06 · zapisano”, „Wizyta 07.12 · w tle” albo stan zapisu. Okienko pigułki ma pełne dane (imię i nazwisko, pełny wiek, płeć, datę urodzenia, „Otwórz kartę pacjenta”) oraz otwartą wizytę z godziną otwarcia, „Wróć do wizyty” i „Zakończ wizytę”. Gdy Start nie może potwierdzić otwartej karty (np. w trakcie zapisu), pigułka pokazuje sam stan zapisu, jak wcześniej.
- **Desktop.** Nagłówek bez zmian. Pasek boczny podaje pod nazwiskiem wiek i datę urodzenia.
- Godzina otwarcia wizyty (`openedAtISO`) żyje tylko w stanie roboczym karty i w intencji „otwarta wizyta” sesji karty. Nie trafia do zapisu wizyty ani do kartoteki.

W Karcie pacjenta ponowne wybranie „Wczytaj tego pacjenta” sprawdza aktualnie wpisane dane. Przy niezapisanych zmianach lekarz może je zapisać, odrzucić albo anulować wczytywanie. Przy czystym formularzu wystarczy potwierdzić „Wczytaj ponownie”.

Stan formularza i stan synchronizacji są prezentowane oddzielnie. Zapis na urządzeniu pozwala ponownie otworzyć wizytę lokalnie. Potwierdzenie synchronizacji pochodzi z transportu danych dla aktywnego konta.

„Edytuj pacjenta” zapisuje dane stałe w [kartotece](PATIENT_PROFILE.md).
Ogólne notatki i pozostała dokumentacja pacjenta mają własny zapis. Kalkulatory
pomocnicze oraz wybór wersji dokumentu PDF mogą być dostępne także przy
odczycie wizyty. Ich ustawienia pozostają w narzędziu lub w preferencjach
użytkownika.

### Dokumentacja otwartej wizyty

W nowym Gabinecie zapis nowego wpisu z rozpoczętej lub edytowanej wizyty
trafia automatycznie do tej wizyty. Obejmuje to m.in. notatki z Karty pacjenta,
wyniki z Jednostek lab. i przypomnienia dodawane do planu. Formularz zachowuje
`visitId` przechwycony przy otwarciu. Wybór innej wizyty, pacjenta lub konta
unieważnia ten formularz. Notatka z rozpoczętej wizyty może być pierwszym
zapisem wizyty bez pomiarów. Wejście do Jednostek lab., przeliczenie wyniku
i wypełnianie formularza zachowują szkic. Dopiero zatwierdzenie wyniku lub
pakietu badań dołącza wpis do wizyty. Kolejne badania korzystają z tego
samego identyfikatora. Po F5 w Jednostkach lab. o powiązaniu rozstrzyga
odtworzony formularz i zaszyfrowany kontekst tej samej wizyty w tej karcie.
Gdy nie można potwierdzić pacjenta lub wizyty, wynik pozostaje w formularzu
do ponownej próby. Wspólna blokada zapisu nowego dokumentu
i przeniesienia wizyty do kosza rozstrzyga, która operacja nastąpiła wcześniej.

W Jednostkach lab. wersję wizyty zachowują oba formularze, również w tle.
W pojedynczym badaniu decyduje chwila wpisania wartości. Otwarcie okna
„Przypnij” ani dopisanie cyfry nie zmienia tego powiązania. Po korekcie
tej samej wizyty pozostają pola wyniku, pakietu i otwartego okna przypięcia.
Komunikat informuje o zmianie kontekstu. Sprawdź pacjenta i wizytę, po czym
wyczyść wartość pojedynczego badania lub wybierz „Wyczyść pakiet” i wpisz
wyniki ponownie. Zapis z menu dotyczy osobno wizyty. Pierwszy zapis przez
Lab może utrwalić szkic wizyty dla obu zakładek.

Niezapisane badania pozostają w pamięci otwartej strony. Przed jej
przeładowaniem powłoka korzysta z ostrzeżenia przeglądarki. Anulowanie
pozwala wrócić do wpisów. Przeglądarka może pominąć ostrzeżenie, a po
zgodzie na przeładowanie wpisane wyniki nie są odtwarzane.

Punkt leczenia GH dodany w Karcie pacjenta („Dodaj punkt z tej wizyty”, „Włącz
leczenie z tej wizyty”, P-GH-PUNKTY-KARTA) zapisuje się do listy roboczej otwartej
wizyty, a po zamknięciu okna moduł zapisuje całą wizytę — tak jak „Zapisz zmiany”,
razem z innymi niezapisanymi polami formularza. W nowej wizycie powstaje wtedy jej
pierwszy zapis; tryb wizyty zostaje „nowa” do „Zakończ wizytę”. Do tego czasu Karta
pokazuje listę roboczą (nagłówek i lista punktów), a kafle wskaźników — poprzednią
wizytę. Zapis czeka, aż formularz i wskaźnik zapisu będą gotowe; zmiana pacjenta,
konta, wizyty albo blokada sejfu go przerywa bez zapisu. Gdy wizyty nie da się zapisać,
punkt zostaje w szkicu wizyty, a Karta prosi o „Zapisz zmiany”.

Od raty 3 (P-GH-PUNKTY-KARTA, rata 3) to samo dotyczy punktu wstecznego, edycji i usunięcia
punktu w otwartej wizycie. „Zapisz i dodaj kolejny” zostawia okno otwarte: każda zmiana trafia
do listy roboczej od razu, a wizyta zapisuje się JEDEN raz, po zamknięciu okna (limit gotowości
zapisu liczy się od zamknięcia). Po zapisie lista punktów zapisanego wiersza wizyty jest
porównywana z ostatnią listą Karty; inna lista daje w bloku błąd zamiast ciszy. Gdy zapis wizyty
zwróci błąd, liczy się tylko wiersz tej wizyty nowszy niż w chwili zmiany: z listą Karty — wynik
jak po udanym zapisie, z inną listą — ten sam błąd, bez nowszego wiersza — prośba o „Zapisz
zmiany”. Na starcie Gabinetu i w formularzu nowej osoby (Gabinet nie wiąże już formularza z tą
wizytą) Karta wizyty nie zapisuje; po limicie gotowości blok tego pacjenta prosi o „Zapisz
zmiany”. „Zakończ wizytę” przed zapisem przez Kartę: po zapisie wiersz wizyty jest porównywany z
listą Karty, a inna lista daje błąd w bloku. Usunięcie ostatniego punktu w otwartej wizycie jest
nieaktywne (zapis wizyty w Gabinecie nie utrwala pustej listy; decyzja właściciela 11 A z 2026-12-04 —
zostaje nieaktywne). Kopia pomiaru punktu w historii pomiarów otwartej wizyty (tabela spożycia,
historia wzrastania) zmienia się albo znika razem z punktem jeszcze przed zapisem wizyty, więc
zapis wizyty utrwala już poprawioną historię (decyzja 10 A; punkt z prawdziwego pomiaru zostawia
pomiar bez zmian). Nowy punkt wsteczny mostek GH importuje asynchronicznie (0,5–2 s po zamknięciu
okna) do karty zaawansowanej jako wiersz punktu GH; w zwykłym przebiegu zapisana wizyta nie ma kopii
jego pomiaru w historii pomiarów (tabela spożycia, historia wzrastania). Gdy jednak zaraz po
zamknięciu okna lekarz wybierze inną osobę w bazie pacjentów i odpowie „Zapisz i wczytaj”, import
spóźniony za pytanie może zmienić historię wzrastania formularza w trakcie zapisu: wizyta się zapisze,
ale strażnik może rzadko anulować wczytanie komunikatem „Formularz zmienił się. Wykonaj tę czynność
ponownie.” (ponowny wybór działa; zadanie gospodarza — ALGORITHMS, P-GH-PUNKTY-KARTA, rata 3,
ograniczenie (18)).

**Od R-01 (zasady dokumentacji medycznej, decyzja właściciela 2026-12-07) Karta nie zmienia punktów leczenia bez
otwartej wizyty** — w „Tylko odczyt” nie ma punktu wstecznego, edycji ani usuwania (`docs/clinical/EDM_AGENT_GUIDE.md`,
`docs/clinical/EDM_ROZBIEZNOSCI.md`, R-01). Poniższy opis dotyczy kanału „poprawka”, który zostaje w kodzie,
nieosiągalny z interfejsu (przełącznik `DECYZJE.zmianyPozaWizyta` w `vilda_gh_punkty_karta.js`, decyzja 3 A).

W „Tylko odczyt” najnowszej wizyty punkt wsteczny, edycja i usunięcie punktu są poprawką listy
punktów tej wizyty **w miejscu**: `VildaVault.updateSnapshotPayload` z `expectedVisit` (ta sama
wizyta, zapis i rewizja, tożsamość okna sprawdzana pod blokadą pacjenta), w ładunku zmieniają się
wyłącznie `ghTherapyPoints` i kopie pomiaru punktu w historii pomiarów (`intake.history`,
`growthBasic.data.measurements` — decyzja 10 A); `payload.visit` zostaje. Nie powstaje nowa wizyta ani nowa wersja w „Historii wersji”
(przyjęte przez właściciela 2026-12-04):
rośnie licznik rewizji wizyty, zmienia się chwila zmiany treści wizyty i chwila ostatniego
zapisu karty pacjenta (od nich zależy, która poprawka wygra w synchronizacji —
P-POZNIEJSZA-POPRAWKA), a chwila zapisu wersji zostaje. Wersji sprzed poprawki nie ma, więc
„Przywróć tę wersję” jej nie cofa (przywrócenie starszej wizyty zapisuje nową wersję tamtej
wizyty); kosz najnowszej wizyty zabiera cały jej zapis razem z poprawką. Każde „Zapisz punkt” i
„Zapisz i dodaj kolejny” to osobna poprawka (łańcuch rewizji z tego okna). Po zamknięciu okna
Karta przeładowuje pokazaną wizytę dokładnie w nowej rewizji (formularz, Analiza, porównanie
wizyt i „Edytuj wizytę z …” widzą poprawioną listę); gdy przeładowanie się nie uda albo się nie
odbędzie (np. powrót przyciskiem karty w menu powłoki, który nie wczytuje wizyty od nowa), blok
mówi „Zapisano poprawkę. Otwórz wizytę ponownie, aby zobaczyć zmiany.” i ponawia je tylko po
kliknięciu. Starszej wizyty w „Tylko odczyt” Karta nie poprawia. Szczegóły:
`docs/clinical/ALGORITHMS.md`, P-GH-PUNKTY-KARTA, rata 3.

Data pobrania próbki, data zdarzenia i termin przypomnienia zachowują odrębne
znaczenie. Edycja istniejącego wpisu zachowuje jego pierwotne pochodzenie.
Wpisy ogólne pozostają dostępne podczas przeglądania kartoteki. Dawne wpisy
zachowują zapisane daty i kotwice wieku. Historia rozpoznaje dokumenty
konkretnej wizyty po jej identyfikatorze.

### Dokumentacja po przeniesieniu wizyty do kosza

W edycji historycznej wizyty w nowym Gabinecie lekarz może przenieść do kosza zapisane wersje wybranej wizyty. Historia i porównanie w Analizie korzystają z pozostałych wizyt tego pacjenta. Dwa spotkania zapisane pod tą samą datą mają odrębne identyfikatory.

Karta pacjenta przechowuje badania, notatki, plany opieki, rozpoznania z kodem ICD-10, epizody leczenia i przypomnienia jako samodzielne wpisy. Lekarz ma do nich dostęp również po przeniesieniu ostatniej wizyty do kosza. Każdy taki wpis zachowuje swój identyfikator oraz pierwotne powiązanie `visitContext`, jeśli zostało zapisane. Może to obejmować pojedynczą czynność w planie lub kontrolę w przebiegu leczenia. Data pobrania próbki, data kontroli i termin przypomnienia zachowują własne znaczenie.

Pomiary i pozostała treść zapisanej wersji trafiają do kosza razem z wizytą. Obejmuje to historyczne kopie danych okołoporodowych, wzrostu rodziców i oznaczenia zespołu Downa, a także zapisane w tej wersji punkty terapii GH z DocPro. Niezależna kartoteka i kopie tych wartości w pozostałych wizytach są nadal dostępne. Po przeniesieniu ostatniej wizyty zakładka Status pokazuje „Brak zapisanych wizyt”. Ze strony tej samej kartoteki można rozpocząć nową wizytę lub otworzyć historię i przywrócić poprzednią.

Przywrócona wizyta ma ten sam `visitId`. Jej szczegóły ponownie odczytują dokumenty dla tej pary `patientId` i `visitId`, łącznie z późniejszymi poprawkami wpisanymi w Karcie pacjenta. Ogólne notatki oraz wpisy dotyczące innego spotkania zachowują własny zakres.

## Zgodność i wycofanie

Eksport, import, synchronizacja i scalanie pacjentów muszą przenosić `payload.visit` razem z pełnym stanem. Przy zapisie poprawki z klienta bez metadanych trzeba zachować rozpoznaną tożsamość; nie wolno usuwać ostatniego stanu wizyty wyłącznie z powodu synchronizowanej automatycznej retencji. Nie zmieniamy kryptografii ani norm klinicznych.

Wymóg wdrożenia: zaktualizować wszystkie urządzenia oraz otwarte karty aplikacji. Starsza aplikacja korzystająca bezpośrednio z tej samej bazy IndexedDB nadal wykonuje własną retencję i może nadpisać stan bez `visit`. Nowy kod nie zatrzyma operacji wykonanej przez taki proces; ochrona odbiorcy synchronizacji nie odzyskuje ostatniej lokalnej kopii, jeżeli stary proces już ją usunął. Nie podnosimy wersji bazy ani nie dodajemy w tym wydaniu nowej blokady starych klientów. Zmierzone w testach na danych fikcyjnych (2026-11-16; `docs/clinical/ALGORITHMS.md`, P-ZBIEZNOSC-ZDARZEN, E3-PR0b): retencja każdej wersji starszej niż 1.1.535 rusza po zapisie nowej wersji karty, która ma co najmniej 10 zapisów, i zostawia najnowszy zapis, zapisy przypięte, wszystko z ostatnich 24 godzin, z ostatnich 30 dni najnowszy zapis z każdego dnia, ze starszych — z każdego miesiąca, razem najwyżej 40, więc z 8 wizyt z 8 dni sprzed 40–54 dni zostaje u niej 1, a bieżący odbiorca jej nagrobków retencji zachowuje stan każdej z 8 wizyt.

Dla niezmienionych dawnych rekordów identyfikator jest deterministycznie wyznaczany podczas odczytu, bez modyfikacji sejfu. Jest przenoszony w eksporcie i utrwalany przy operacji nowego klienta, przed zmianą właściciela przy scalaniu. To nie jest masowa migracja wszystkich danych przy otwarciu historii. Zmiana daty lub właściciela przez starszego klienta przed utrwaleniem metadanych może zmienić takie przybliżone przypisanie.

Wycofanie wydania wymaga zachowania reguły retencji wizyt: uruchomienie dawnej aplikacji ze starym automatycznym przycinaniem może usunąć historyczne stany. Przed organizacyjnym powrotem do starszego wydania należy wykonać zaszyfrowaną kopię i wyłączyć jego automatyczne przycinanie. Ochrona w nowej aplikacji nie zmienia kodu już uruchomionego starszego klienta.

## Import pojedynczej karty i odczyt starszej historii

Plik jednej karty może zawierać do 256 zapisów i 512 notatek oraz 8 MiB odszyfrowanego JSON. To ponad 21 lat comiesięcznych kontroli przy jednym zapisie na kontrolę. Każdy formularz ma własny limit 1 MiB. Ten sam formularz zapisany jako starszy plik JSON lub przekazany jako obiekt przechodzi takie same kontrole struktury. Formularz mieści 128 produktów łącznie w przekąskach, posiłkach i pozycjach własnych oraz 256 punktów na historię pomiarową. Zapisany drugi obraz tej samej listy, używany przez pozostałe panele, ma taki sam limit. Przy scalaniu uwzględniane są również istniejące zapisy i notatki.

Selektor sprawdza liczbę i rozmiar wszystkich plików przed ich pełnym odczytem. Dla pliku ponad 1 MiB rozpoznaje nagłówek koperty wydawanej przez aplikację. Dla zaszyfrowanej karty limit fizycznego pliku wynosi 12 MiB z uwagi na kodowanie base64, nagłówek i opakowane klucze. Pełna kopia konta ma osobną ścieżkę odzyskania oraz dotychczasowy budżet 80 MiB na plik.

Karty zapisane wcześniej pozostają dostępne do otwarcia, odczytania historii i eksportu, także powyżej obecnego budżetu przyjęcia pojedynczego pliku. Pełną kopię konta można przywrócić razem z taką historią. Nowy import przekraczający limit wyświetla komunikat przed zatwierdzeniem zmian. Jeżeli zakończenie jednorazowego przygotowania nowego konta lub równoczesna zmiana danych unieważni podgląd, aplikacja zatrzymuje import i prosi o ponowne otwarcie podglądu.

W lokalnym Chromium z IndexedDB fikcyjna karta z 256 zapisami, po 24 pomiary w każdym, oraz 512 notatkami zajęła 7,85 MB po odszyfrowaniu (93,6% budżetu). Trzy odrębne profile przyjęły kartę w 3,28–7,34 s, mediana 5,21 s. Ponowne otwarcie wszystkich zapisów razem z notatkami trwało 0,31–2,49 s, mediana 0,40 s. Test potwierdza pełny ponowny eksport i sprawdza budżety 15 s na import oraz 5 s na ten odczyt. Czas wyświetlenia formularza w osobnym pomiarze Chromium dla 64 i 128 produktów wyniósł odpowiednio 1,21 i 1,77 s (mediany trzech profili).

## Korekty z różnych urządzeń (2026-12-16)

Kiedy dwa urządzenia poprawiają tę samą wersję wizyty bez wzajemnego odczytu,
Gabinet oznacza ją napisem „Konflikt korekt”. W szczegółach widać zapisane pomiary
i pozostałe różnice. Podsumowanie wizyty korzysta z pierwszej wyświetlonej korekty.
Lekarz wybiera „Edytuj wizytę”, wskazuje wersję początkową, sprawdza formularz
i wprowadza własne poprawki. Przy zapisie porównuje ostateczny formularz z każdą
z korekt i osobno potwierdza rozstrzygnięcie. Anulowanie pozostawia konflikt otwarty.
Po rozstrzygnięciu obie pierwotne treści można nadal odczytać w historii.

Dopóki źródłowa wizyta ma nierozstrzygnięte korekty, Gabinet i Szybka ścieżka
nie przenoszą z niej danych do nowej wizyty. Po rozstrzygnięciu można wznowić
pracę na aktualnej wersji. Przed przeniesieniem wizyty do kosza aplikacja
sprawdza też skrót treści otwartego zapisu. Gdy w trakcie edycji nadejdzie
inna korekta, nawet z taką samą datą i numerem rewizji, trzeba ponownie
otworzyć wizytę i sprawdzić jej zawartość.

Pełna wymiana, przyrosty i dziennik używają tych samych reguł. Przy pierwszej
poprawce aplikacja zapisuje w zaszyfrowanej treści wersji skrót jej podstawy.
Kolejne poprawki zachowują skróty poprzedników. Niezależne poprawki mające
wspólną podstawę tworzą jeden zestaw do porównania. Odtworzenie starszego
zdarzenia po rozstrzygnięciu nie otwiera ponownie tego samego konfliktu.
Przypięcie zapisu jest odrębną operacją. Techniczne kopie korekt pozostają
częścią jednego zapisu, zachowują osobne daty wizyty i pomiaru, nie zwiększają
liczby spotkań. Korekta oczekująca na decyzję zawiera własną treść i listę
skrótów poprzedników. Po zatwierdzeniu wcześniejsze treści zachowują czas zapisu
i rozstrzygnięcia. Wybrany zapis przejmuje wspólną listę skrótów.

Jeśli pojawi się nowszy zapis tej samej wizyty, historia nadal pokazuje wcześniejsze
konkurencyjne korekty do odczytu. Edycja dotyczy bieżącego zapisu. Automatyczne
przycinanie historii chroni dodatkowo wersje zawierające takie korekty. Świadome
przeniesienie wizyty do kosza pozostaje osobną operacją.

Zaktualizuj oba urządzenia przed rozpoczęciem poprawek, aby aplikacja mogła
rozpoznać wspólną podstawę. Starszy klient może pominąć informacje o pochodzeniu.
Jeśli żadna z kopii nie zawiera jeszcze konfliktu ani rozstrzygnięcia i choć
jednej brakuje informacji o podstawie, obowiązuje nadal dotychczasowe
porządkowanie według czasu zmiany treści i osobny rejestr przypięcia.
Gdy w jednej kopii konflikt albo historia rozstrzygnięć już istnieje, aktualna
aplikacja zachowuje je także przy wymianie ze starszym klientem. Dodatkową
nieznaną treść pokazuje do oceny z informacją o braku wersji wyjściowej.
Powtórzenie znanej treści lub samo przypięcie zapisu nie wymaga ponownego
rozstrzygnięcia.

Utraconych przed aktualizacją danych nie da się wiarygodnie odtworzyć.
Historia w szczegółach obejmuje rozstrzygnięte konflikty. Pełne wersjonowanie
każdej korekty jest osobnym zadaniem R-04.

### Pomiary z wcześniejszej wizyty osoby dorosłej (2026-12-23)

Najnowsza wizyta osoby dorosłej (PRO) może dostać pomiary z wcześniejszej wizyty tylko po decyzji lekarza w Karcie.
Zapis podnosi rewizję tej samej wizyty i nie zmienia jej daty ani czasu zapisu. Źródło (wizyta, zapis, rewizja i skrót
treści), autor, czas i pełna decyzja zostają w zaszyfrowanym dzienniku najnowszej wizyty
(`_visitCorrection.growth.originals`), a wcześniejsza wizyta się nie zmienia. Gdy najnowsza albo wcześniejsza wizyta
zmieniła się od pokazania listy, zapis jest wstrzymany. Równoległa korekta na innym urządzeniu trafia do „Konfliktu
korekt”. Zasady: P-PRO-HISTORY „Odzyskanie pomiarów z wcześniejszej wizyty” w `docs/clinical/ALGORITHMS.md`.

### Wznowienie przed pierwszym zapisem (2026-12-16)

Pierwszy zapis nowej wizyty zależy zarówno od zapisu źródłowego, jak i od
aktualnego profilu pacjenta. `profileRevisionId` trafia do zaszyfrowanej
informacji o zamiarze pierwszego zapisu. Po odświeżeniu aplikacja porównuje
wersję profilu i źródło ze stanem w sejfie. Brak dowodu wersji w starszym
szkicu, konflikt źródła lub niezgodność wstrzymuje wznowienie.

Sprawdzenie `isVisitIdInTrash` uwzględnia także zsynchronizowane usunięcie,
dla którego pozostała tylko zaszyfrowana tożsamość wizyty. Brak wpisu
na liście grup do przywrócenia nie oznacza, że identyfikator jest dostępny.
Sejf ponawia sprawdzenie przy zapisie. W transakcji porównuje stan zapisów
wizyty, wpisów profilu i informacji o usunięciu dla tego pacjenta. Równoległa
zmiana zatrzymuje zapis. Nie ma automatycznego przywracania ani przenoszenia
szkicu do innej kartoteki.

Po zapisie wskaźnik na Starcie i w DocPro zachowuje stan „Zapisywanie…”
do czasu porównania formularza z potwierdzoną kopią. Zmiana konta, pacjenta
lub sekwencji odtwarzania unieważnia to potwierdzenie. Zmiana formularza
podczas zapisu pozostaje widoczna jako niezapisana. Wskaźnik nie udostępnia
kopii do ponownego użycia przed sprawdzeniem jej aktualności.

Przy dodawaniu kolejnej wizyty w Szybkiej ścieżce pomiary z poprzedniej
wizyty trafiają do osobnej kopii roboczej. Archiwizacja może uzupełnić listy
pomiarów w tej kopii. Sejf weryfikuje skrót niezmienionej treści odczytanej
z kartoteki oraz porównuje zaszyfrowany zapis w transakcji. Dzięki temu
przygotowanie formularza nie powoduje fałszywego alarmu o zmianie wizyty.
