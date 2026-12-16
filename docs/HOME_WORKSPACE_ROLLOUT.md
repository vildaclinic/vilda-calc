# Nowa strona główna — wdrażanie etapami

Decyzja właściciela z 2026-11-15: realizować zaakceptowaną makietę na osobnej
gałęzi `agent/nowa-strona-glowna` i udostępniać podgląd pod osobnym adresem.
Produkcja nadal pochodzi z `audyt`. Pierwsza baza: `28ee1c3e`.

Decyzja właściciela z 2026-11-28: podgląd jest odebrany; dalsze poprawki
i usprawnienia powstają na bieżąco. Kod wchodzi do `audyt` w dwóch PR-ach:
najpierw cała integracja z wyłączonymi przełącznikami podglądu (zwykłe wejście
zachowuje dotychczasowy widok, zmiany działające bez przełączników wchodzą do
produkcji), potem osobny PR włączający nowy interfejs. Procedura i uzasadnienie:
`GITHUB_WORKFLOW.md`, „Nowa strona główna”. Opisy przyrostów poniżej mówią
o „podglądzie” w znaczeniu: z włączonymi przełącznikami.

### Informacja o wydaniu PR 2

Po odblokowaniu konta PRO Start prowadzi do Gabinetu, nowego pacjenta,
Szybkiej ścieżki i Szybkiego obliczenia. Zapisana wizyta otwiera się do
odczytu. Przycisk „Edytuj wizytę” wskazuje datę edytowanej wizyty. Po odświeżeniu
rozpoczętej korekty wiek odnosi się do dnia zapisanego pomiaru.
Pierwsze otwarcie dawnej kartoteki odczytuje stałe dane z najnowszej klinicznie
wizyty. Edycja kartoteki zapisuje osobną rewizję.

Przy pierwszej wizycie lekarz wybiera pacjenta w Gabinecie albo zakłada
kartotekę przez „Nowy pacjent”. W kartotece wybiera „Nowa wizyta”, wprowadza
dane i wybiera „Zapisz wizytę”. Do zapisu w odblokowanym sejfie wraca przez
zakładkę „Historia wizyt” i przycisk „Otwórz podgląd wizyty”.

Nowa wizyta otwarta z DocPro ma puste pola bieżącego ciśnienia, tętna, oddechów i temperatury.
Poprzednie pomiary są dostępne w zapisanej wizycie. Jawnie wybrany przez lekarza PAL
pozostaje ustawieniem planu, jeżeli odpowiada wiekowi w nowej wizycie.
Przy starszym pliku pacjenta Gabinet odtwarza wcześniejsze pomiary do historii spożycia.
Lekarz może sprawdzić i skorygować taki pomiar przed zapisem nowej wizyty.

Przejście z nowej wizyty do „Jednostek lab.” po raz pierwszy zapisuje tę
wizytę z danymi wprowadzonymi do tej chwili. Dzięki temu lekarz może przypiąć
wynik laboratoryjny do konkretnej wizyty, również gdy ma ona tę samą datę co
inna wizyta pacjenta. Samo otwarcie przelicznika nie przypina wyniku badania.

Na koncie podstawowym i bez zalogowania Start otwiera dotychczasowy kalkulator.
Jeśli dostęp PRO wygaśnie w trakcie wpisywania pomiaru, aplikacja zachowa
wpisane wartości na ekranie. Lekarz sam wybierze moment przejścia do kalkulatora
podstawowego.

W Karcie pacjenta dzwonek otwiera przypomnienia wybranej osoby. Na ekranie
Gabinetu i w Bazie pacjentów otwiera przypomnienia całego konta. Przycisk
„Szukaj” w nagłówku pozwala przeszukać wszystkie kartoteki również podczas
przeglądania pojedynczej osoby.

Jeśli lekarz korzysta z kilku urządzeń, na każdym przyjmuje aktualizację
przez baner. W okresie przejściowym starsza aplikacja pokazuje nazwisko
z zapisu wizyty. Gabinet wyświetla aktualną kartotekę, a przy różnicy
umożliwia wyszukanie również po nazwisku z wizyty. Lekarz może porównać
dane przed rozpoczęciem kolejnej wizyty. Kopia konta i plik pacjenta
`.wiw` obejmują aktywne wizyty. Wizytę z kosza trzeba najpierw przywrócić.

Wycofanie odbywa się przez opublikowanie poprzedniego widoku z PR 1 jako
aktualizacji. Lekarz przyjmuje ją z banera na tym samym urządzeniu i odblokowuje
dotychczasowy sejf. Aktywne wizyty i ich dokumenty pozostają w kartotece.
Po ponownej aktualizacji do Gabinetu lekarz może przywrócić wizytę z kosza
wraz z jej dokumentami i rewizjami.

W próbie między wydaniami 1.1.598 i 1.1.599 sprawdzono dwa urządzenia
z fikcyjnym kontem. W obu kierunkach aktywne wizyty, ich dokumenty i rewizje
kartoteki zachowały identyfikatory po synchronizacji, przeniesieniu pliku
pacjenta oraz odtworzeniu kopii konta. W Chromium i WebKit osobno sprawdzono
przyjęcie aktualizacji przez baner, otwarcie Gabinetu bez dostępu do serwera
i wycofanie aktualizacji w tej samej przeglądarce. Po każdym kroku odczytano
zapisy obu fikcyjnych pacjentów.

## Ustalony kierunek

- Góra kontenera: wariant **Karta wizyty**; formularz **Dwie kolumny**.
- Telefon: **Równe pola**, jedna linia wizyty, daty i historii, bez dużego
  tytułu „Ocena pacjenta”. Tablet i telefon bez sztucznie pustych kart.
- Oryginalne podsumowanie **Wyniki/Siatka** zachowuje renderer, zakładki,
  dane i miniaturę SVG. Docelowo wyniki profesjonalne bez przełącznika trybu.
- Formularz zawiera imię i nazwisko oraz równe przyciski czyszczenia i
  kopiowania podsumowania. Kontekst zespołu Downa pochodzi z karty pacjenta.
- Wybór siatek referencyjnych jest listą rozwijalną jak w zatwierdzonej
  makiecie. Świadome odstępstwa wizualne i interakcyjne wymagają wcześniejszego
  uzgodnienia z właścicielem; nie zastępujemy samodzielnie rodzaju kontrolki.
- Dodatkowe dane w jednakowych oknach z animacją otwierania 180 ms, zgodnie
  z makietą. Wybrane 300 ms dotyczy nawigatora historii wizyt. Obie animacje
  respektują ograniczenie ruchu. Formularze pozostają w dokumencie właściciela.
- Cztery główne karty na desktopie mają jednakowy rozmiar; ich zakładki nie
  zmieniają wysokości. Rozszerzenie następuje wyłącznie przez jawną akcję.
- Dokumenty to jeden punkt wyboru generatorów, dostępny z istniejącego menu.
- Historia wizyt jest domyślnie tylko do odczytu. Wybór wizyty nie wczytuje
  jej do formularza i nie odrzuca bieżących zmian.

## Etapy

1. Podstawa układu, środowisko podglądu i wspólne zasady interakcji.
2. Dokończenie formularza i podsumowania oraz zachowania na małych ekranach.
3. Dane pokwitaniowe i okołoporodowe, z istniejącym wyliczaniem SGA.
4. Zaawansowane obliczenia wzrostowe, metody i analiza trajektorii.
5. Zalecenia dietetyczne wraz z drogą do normy BMI.
6. Karta pacjenta i Przypomnienia.
7. Pozostałe narzędzia i wspólny wybór dokumentów/siatek.
8. Automatyczne powiązanie nowych notatek, badań i wpisów w planach z otwartą wizytą.
9. Historyczny kontekst leczenia i rozróżnienie informacji bieżących.
10. Przestrzenny nawigator wizyt i ich szczegóły.

Trwałe identyfikatory wizyt są już wdrożone przez PR #958. Historia opiera się
na `VildaVault.getPatientVisits(patientId)`, a nie na ponownym grupowaniu
rekordów wyłącznie po dacie: dwie jawnie rozpoczęte wizyty jednego dnia
zachowują odrębność. Zobacz `PATIENT_VISITS.md`.

## Pierwszy przyrost interfejsu

`vilda_home_workspace.js` i `.css` są czytelnymi źródłami wykonywanymi bez
kompilacji. Warstwa jest aktywna wyłącznie przy jawnej fladze
`window.__VILDA_HOME_WORKSPACE_PREVIEW__ === true`, ustawianej przez eksport
podglądu. Zwykłe wejście do aplikacji zachowuje dotychczasowy widok.

Moduł przenosi oryginalne węzły pól i przycisków w obrębie `index.html`.
Nie klonuje formularza, nie zmienia kolektorów i nie zapisuje stanu pacjenta.
Zachowuje również obecną datę urodzenia, tygodnie u niemowląt i reguły
tożsamości pacjenta, których starsza makieta nie odzwierciedlała w całości.

Na tym etapie przycisk historii otwiera istniejący podgląd tylko do odczytu.
Dolne moduły i formularz pokwitania pozostają w dotychczasowej postaci do
odpowiednich etapów. Podgląd aplikacji nie jest deklaracją ukończenia makiety.

## Drugi przyrost — formularz i natywne podsumowanie

Góra kontenera odwzorowuje „Kartę wizyty”: tytuł, wyśrodkowany kontekst daty
i przycisk historii. Formularz oraz podsumowanie zajmują dwie kolumny powyżej
850 px, a na tablecie do 850 px układają się pionowo i zachowują naturalne
wysokości. Telefon do 600 px ma zwartą górę, równe pola i przyciski „Wyczyść”
oraz „Skopiuj wyniki”. Daty urodzenia, tygodnie niemowląt, komunikaty błędów
i zasady edycji tożsamości pozostają natywne.

Lista rozwijalna OLAF / OLA, Palczewska, WHO odwzorowuje makietę. Oryginalny
`dataToggleContainer` z radiami pozostaje niewidocznym nośnikiem stanu w tym
samym formularzu: zachowuje słuchacze, wybór ręczny i natywne reguły dostępności.
Lista wyłącznie odczytuje `checked`/`disabled`, a wybór użytkownika wywołuje
kliknięcie oryginalnego radia. Nie ma własnych progów wieku ani stanu do zapisu.
Nie posiada ID ani nazwy; jej własne zdarzenia są zatrzymywane przed
dokumentowym autosave, zaś natywne zdarzenia radia przechodzą zwykłą drogą.
Po potwierdzeniu
rzeczywistego dostępu lekarskiego oraz zakończeniu odtwarzania widok używa
natywnego przełącznika do ustawienia wyników profesjonalnych i dopiero wtedy
ukrywa kontrolkę trybu oraz etykiety PRO. To zmiana preferencji prezentacji,
nie uprawnień konta. Starszy zapis standardowy otrzymuje profesjonalny tryb
wyświetlania bez zmiany jego wartości klinicznych.

Kopiowanie respektuje zarówno dostępność natywnego przycisku, jak i
`CARD_VISIBILITY.metabolicSummaryBtn`; widoczna sekcja zaleceń dietetycznych
nie wystarcza do odblokowania kopiowania. Przy wyłączonym przez użytkownika
przycisku pozostaje jedna akcja czyszczenia.

Renderer podsumowania, zakładki i pojedynczy SVG pozostają oryginalne.
Natywna geometria nadal odpowiada za dopasowanie wysokości na desktopie.
Obecne reguły porównania z poprzednim pomiarem zachowują osobny widok;
docelowa polityka samego konsensusu oraz współistnienia bieżącego podsumowania
i porównania należy do etapu 4. Okna pokwitania i danych okołoporodowych
należą do etapu 3.

## Trzeci przyrost A — robocze dane pokwitaniowe

Przycisk danych pokwitaniowych otwiera w podglądzie krótkie okno oceny
bieżącej wizyty, bez zakładek i wywiadu. G/Th i P są oddzielnymi listami
rozwijalnymi. Data pozostaje datą otwartej wizyty. Objętość jąder udostępnia
obecnie etap 4 w danych zaawansowanych (decyzja właściciela 2026-11-16).
Wspólny renderer zachowuje dotychczasowe opisy i ściągi;
pozostałe miejsca korzystające z niego zachowują swoje obecne kontrolki.

Wejście do okna jest kafelkiem z zatwierdzonej makiety: dwuwierszowa nazwa,
ikona powiększenia i stan uzupełnienia, w połowie szerokości pary skrótów.
Na telefonie kafelek ma zwartą wysokość zależną od treści. Natywne odświeżenie
etykiety korzysta z tej prezentacji wyłącznie w podglądzie; zwykły formularz
i DocPro zachowują dotychczasowy przycisk. Opis ocen wcześniejszych lub
wymagających sprawdzenia pochodzi z istniejącego renderera, bez zmiany oceny.

Pola okna są szkicem bez identyfikatorów i nazw kanonicznych pól. Zdarzenia
szkicu kończą się przed dokumentowymi słuchaczami autosave. Otwarcie i
anulowanie nie zapisują sesji, nie przydzielają wizyty i nie zmieniają
pochodzenia oceny. „Zastosuj dane pokwitaniowe” przekazuje kompletny zestaw
ocen do natywnego stanu w jednej operacji. Objętość pozostaje w dotychczasowym
zapisie zaawansowanym; to okno jej nie edytuje. Wiek początku pokwitania,
dane menarche, KOWD i GnRHa pozostają w dotychczasowym zapisie, poza edytorem
bieżącego badania. Ich udostępnienie w nowych miejscach jest osobnym etapem;
zmiana okna ich nie usuwa ani nie przepisuje.

Krzyżyk, Escape, kliknięcie tła i Wstecz wymagają potwierdzenia odrzucenia
zmienionego szkicu. Zmiana konta, pacjenta, wizyty lub bazowych danych
unieważnia szkic. Okno ma rozmiar i animację 180 ms z makiety; ustawienie
ograniczonego ruchu wyłącza animację. Powłoka wykrywa otwarte okno w ramce
i chowa zasłaniający je dock. Po zwykłym zamknięciu wraca fokus przycisku.

Dane okołoporodowe i integracja SGA stanowią osobny przyrost 3B.

## Trzeci przyrost B — dane okołoporodowe i SGA

Drugi równy kafelek formularza otwiera okno danych okołoporodowych. Oba
edytory korzystają z tego samego szkieletu okna, geometrii, animacji i stopki.
Okno zawiera wiek ciążowy w tygodniach i dniach oraz masę, długość i obwód
głowy przy urodzeniu. Płeć pochodzi z formularza pacjenta. Stan kafelka
rozróżnia brak danych, dane częściowe i dane pozwalające obliczyć SGA.
Pola tego okna układają się na telefonie w jednej kolumnie, zgodnie z makietą;
główny formularz zachowuje swój osobny układ „Równe pola”.

Wynik aktualizuje się w szkicu bez tworzenia zapisu. Wybór Niklasson,
INTERGROWTH-21st i Malewski oraz ich porównanie wykorzystują dokładnie
natywną prezentację DocPro. Mechanicznie wydzielone funkcje pozostają w
`sga_birth_module.js`; nie zmieniono wzorów, norm, progów, jednostek ani
zaokrągleń. Czternaście przypadków sprzed wydzielenia utrwala kompletny HTML,
komunikaty i ocenę. Arkusz wyników jest odtwarzalnym podzbiorem oryginalnego
arkusza DocPro (`node tools/build-sga-result-styles.mjs --check`). Zmniejszenie
inwentarza stylów JS z 20 do 11 wynika z usunięcia dziewięciu powtórzeń
ukrywania wyniku z gałęzi walidacji, obsługiwanych teraz w jednym miejscu.

Zapis zatwierdza wyłącznie kanoniczne `birth`, wspólne z kartą SGA w DocPro.
Osobne `perinatal` Karty pacjenta i jego dodatkowy wywiad pozostają nietknięte;
zachowujemy dotychczasowe ostrzeżenie o rozbieżności. Gdy `birth` jest
nieobecne, okno może wyświetlić pomiary z `perinatal` jako szkic. Jawnie
zapisane puste `birth` nie jest ponownie wypełniane przy otwarciu.

Zapis korzysta z istniejących zabezpieczeń kolektora i sesji. Tylko jawnie
zatwierdzona wartość uzyskuje prawo edycji `birth`, powiązane z kontem,
pacjentem, wizytą, generacją wczytania i sesją vaulta. Późniejsza obca zmiana
globalnej zmiennej nie dziedziczy tego prawa. Nie powstaje automatycznie
wersja pacjenta w vault; tworzy ją dotychczasowy zapis pacjenta. Anulowanie,
odrzucenie szkicu i odczyt pozostają bez skutków zapisu. Dane częściowe można
zachować, ale bez fikcyjnej oceny SGA. Niezmieniony wynik zachowuje oryginalną
datę obliczenia. Wszystkie zmiany interfejsu pozostają opt-in.

Nowy pomiar przed pierwszym zapisem pacjenta zachowuje dane SGA po F5.
Dotyczy to również pomiaru bez wpisanego imienia i nazwiska.
Gdy natywny start pozostawia pola odtworzone przez `sharedUserData`, importer
odzyskuje tylko niezainicjalizowane `birth`: jednorazowo, przed edycją,
z niezmienionej sesji i z kontrolą konta, klucza, panelu, ramki oraz zgodności
imienia/nazwiska, płci, daty urodzenia i dostępnych pomiarów. Nie wczytuje przy
tym całego starego formularza ani nie tworzy wizyty. Osobne testy sprawdzają
odmowę po zmianie danych, właściciela lub sesji. Po czyszczeniu przycisk wraca
do aktywności po rzeczywistym końcu natywnej blokady; jej czas pozostaje ten sam.

## Czwarty przyrost — zaawansowane obliczenia wzrostowe

`vilda_home_growth.js` jest czytelnym, wykonywanym bez kompilacji modułem opt-in.
Na stronie głównej pokazuje zwartą kartę z tempem wzrastania, MPH i wiekiem
kostnym. Desktop zachowuje wysokość 352 px z makiety; tablet i telefon używają
naturalnej wysokości. Edycja i analiza otwierają wspólne okno o dotychczasowej
geometrii i animacji, z zakładkami **Analiza / Dane i pomiary / Prognozy**.
Po aktualizacji PWA i odtworzeniu sesji gotowość przycisków jest ponownie
sprawdzana również wtedy, gdy ostatnia natywna blokada znika bez zdarzenia.
To odświeżenie dotyczy wyłącznie dostępności UI, bez obliczeń i zapisu danych.

Decyzja właściciela z 2026-11-16: pytanie o objętość jąder jest wyłącznie
w danych zaawansowanych. Opis wyjaśnia zastosowanie w profilu KOWD/CDGP
i interpretacji prognoz oraz odrębność od G Tannera. Kanoniczny węzeł
`advTesticularVolume`, opcje i zapis `advanced.testicularVolume` pozostają
te same. Nie ma migracji ani zerowania wcześniej zapisanych wartości.
Kafelek pokwitania opisuje samą ocenę G/Th/P, a nie wywiad z innego okna.

Pola, dane rodzinne, wywiad i historyczne pomiary są szkicem bez kanonicznych
ID i nazw. Zdarzenia szkicu nie docierają do dokumentowego autosave. Otwarcie,
zakładki i anulowanie nie liczą ani nie zapisują danych klinicznych. Zastosowanie
najpierw sprawdza ważność konta, klucza vaulta, pacjenta, wizyty, generacji
wczytania i całego bazowego zestawu wejść. Zmiana właściciela unieważnia szkic;
zapis faktów ma również kontrolę po synchronicznym powiadomieniu odbiorców.

Zatwierdzenie uzupełnia dotychczasowe pola i powiadamia natywne słuchacze.
Istniejące wiersze pomiarów zachowują węzły, metadane, adnotacje i tożsamość
synchronizacji. Dodawanie i usuwanie przechodzi przez dotychczasowe akcje,
łącznie z powiązaniem ze Szacowanym spożyciem. Wiersze terapii GH są tylko
do odczytu. Zapis w vault pozostaje osobną akcją lekarza; zamknięcie okna
zatwierdza sesję, a nie tworzy automatycznie wersji pacjenta.

Widoki analityczne kopiują wyłącznie już wyrenderowane wyniki natywnego
`advResults`: trajektorię i tę samą kartę metod z uzasadnieniem, przedziałami
oraz ograniczeniami. ID kopii są odrębne od kanonicznych. Nie ma drugiej ścieżki
obliczeń, nowych norm, progów, współczynników ani danych demonstracyjnych
udających wynik. Niezastosowany szkic zasłania wyniki i wyłącza eksport.
Raport korzysta z istniejącego generatora. Skrót „Generuj siatki” i wejście
z Dokumentów pacjenta prowadzą do tego samego edytora ustawień i adnotacji.

Podsumowanie strony głównej zachowuje tylko linie konsensusu rozpoznane
przez natywne `linieKonsensusu()`, również przy nazwie pojedynczej metody.
Pozostałe metody są dostępne w oknie zaawansowanym. Nie zmienia to źródłowych
linii kopiowania ani prezentacji DocPro; brak konsensusu nie jest zastępowany
samodzielnie wybraną metodą. Pełny opis źródeł: `ZRODLA_ARTEFAKTOW.md`.

### Przyjęty wariant A2 — 17 listopada 2026

Dane rodzinne i aktualny wiek kostny są nad tabelą historycznych pomiarów.
Tabela pokazuje najnowsze pomiary na górze; kolejność kanonicznych węzłów
pozostaje niezmieniona. Warunki interpretacji i początek dojrzewania z wywiadem
są domyślnie zwinięte. Na telefonie tabela przechodzi w zwarte grupy pól.

Analiza pokazuje wykres surowych pomiarów, trzy natywne karty trajektorii obok
oraz kontekst tempa, MPH i wieku kostnego poniżej. Pełny natywny opis odcinków
pozostaje w szczegółach. Model jest przekazany wyłącznie jako metadane DOM
z tego samego renderowania, bez ponownego analizowania i bez kontekstu konta.
Wykres wartości nie zastępuje siatki centylowej.

Prognozy eksponują natywny konsensus i kontekst. Zakresy metod używają wartości
publikacyjnej i jej natywnego błędu; nie oznaczają przedziału ufności konsensusu.
Przy obciętym wyniku pozostaje sam punkt z pełnym dotychczasowym opisem zakresu.
Wykluczenia, korekty, wiarygodność i ograniczenia metod pozostają z oryginalnego
renderera. Nie ma dodatkowego wykluczania wyników przez nowy widok.

Akcja punktu GH osadza dotychczasowy formularz w tym samym wspólnym oknie.
Zapis przechodzi przez natywnego aktora VildaGhPunktZWiersza / VildaGhPunkty;
nie ma kopiowania reguł dawkowania ani osobnego modelu punktów. Powrót do pomiarów
czeka na import wiersza terapii i dokładną zgodność listy GH z natywną sesją.
W razie potrzeby używa istniejącego zapisu sesji z kontrolą właściciela i gotowości,
bez wymuszania zapisu. Zwykłe zamknięcie czeka na potwierdzenie; zmiana właściciela
lub blokada nadal zamyka okno. Zapisane punkty pozostają tylko do odczytu,
z przejściem do DocPro po jawnej akcji. Anulowanie punktu nie zmienia danych.

Komentarze, strzałki, układ PDF Palczewskiej (2 A4 pion / 1 A4 poziom) i tryb
publikacji są dostępne w jednym oknie „Generuj siatki”, również z Dokumentów.
Są szkicem z jawnym zastosowaniem. Generowanie i oba kreatory wywołują istniejące
przyciski, ich kwalifikację i kontekst. Okno nie wprowadza nowych generatorów,
interpretacji zakresu wieku, danych ani schematu zapisu. Ten skrót nie oznacza
zakończenia późniejszego etapu przebudowy całego centrum Dokumentów.

## Piąty przyrost — zalecenia dietetyczne i Droga do normy BMI

`vilda_home_diet.js` i `.css` dodają kartę zaleceń do istniejącej grupy głównych
kart. Desktop zachowuje 352 px i wspólną wysokość z kartą wzrastania; przy
tej samej granicy 850 px tablet i telefon przechodzą na naturalną wysokość.
Dwa równe skróty prowadzą do założeń energetycznych oraz kopiowania i PDF.
Podgląd drogi BMI pojawia się wyłącznie, gdy istnieje bieżący natywny moduł
tej drogi. Nie jest odtwarzany przez nowy próg BMI ani przez przykładowe liczby.

Wspólne okno zachowuje dotychczasowy rozmiar, animację i stopkę. Zaakceptowane
rozwinięcie A1 prowadzi pionowo przez założenia, skrócony plan BMI, domyślnie
zwinięte elementy dokumentu, podsumowanie planu i akcje dokumentów. Pełne
obliczenia pozostają dostępne w rozwijanych szczegółach. Ostrzeżenia, kwalifikatory
celu, energii i czasu oraz uwagi interpretacyjne zachowują treść modułów źródłowych.
Nie przywracamy usuniętego wcześniej generatora SMART.

Podsumowanie A1 jest wyłącznie odczytem aktualnych wyborów i istniejącego wyniku.
Cel, szacunek czasu, kaloryczność, kontrola i uwagi są kopiami źródłowych węzłów;
widok nie wywołuje modelu PDF ani nie przelicza danych. Zachowuje znak ≤, jednostki
i opis górnej granicy energii, odróżnia utrzymanie masy od granicy normy oraz
nie przedstawia masy rówieśnika jako celu leczenia. Niezastosowany szkic ukrywa
wyniki i pozostawia tylko odczyt wyborów. Nieobecny wynik nie otrzymuje wymyślonej
wartości ani terminu. U młodszych dzieci bez wyrenderowanej Drogi do normy BMI
pozostaje odczyt istniejącego wyniku modułu energetycznego.

Podgląd wygenerowanych zaleceń otwiera drugie okno o tych samych wymiarach.
Jego otwarcie i zamknięcie nie generuje dokumentu, nie kopiuje tekstu i nie
zapisuje pacjenta; powrót zachowuje położenie oraz dane głównego okna. Zmiana
właściciela, przywrócenie danych lub blokada sejfu zamyka oba widoki. Podsumowanie
ekranowe nie jest nową stroną, sekcją ani załącznikiem PDF. Aktor, szablony,
style i treść dotychczasowych PDF-ów pozostają niezmienione.

Pola i wybory ruchu są szkicem bez kanonicznych ID, nazw i delegowanych akcji
modułów źródłowych. Otwarcie, zamknięcie i anulowanie nie zapisują danych ani
nie kopiują tekstu. Jawne zastosowanie korzysta z oryginalnych pól i akcji,
łącznie ze strategią, celem własnym, PAL, dietą i preferencją ruchu. Lista diet
oraz dostępność celu i flag pochodzą z bieżących natywnych kontrolek. Ukryty
lub wyłączony wariant nie otrzymuje dostępności na podstawie własnej reguły
nowego interfejsu. Przy niezastosowanych założeniach wyniki i eksport są
wstrzymane, aż moduły natywne przeliczą zatwierdzony zestaw.

Oryginalne węzły pozostają w tym samym dokumencie. Ich osobne niewidoczne
opakowanie zachowuje własne style bramek, instancje i słuchacze; zmiany układu
w `reposition.js` nie odrywają formularza od otwartego okna. Sam kontener
`metabolicSummarySection` nadal obsługuje dostępność kopiowania głównego
podsumowania. Stan ruchu pozostaje dotychczasową preferencją modułu
`VildaBmiJourney`, a pola planu używają istniejącej sesji i zapisu pacjenta.
Nie ma migracji, nowego modelu planu ani automatycznej wersji pacjenta.

Ważność szkicu i wyniku obejmuje konto, sesję vaulta, pacjenta, wizytę,
generację wczytania, pomiary, referencję i populację, historyczne pomiary,
spożycie energii, założenia norm żywieniowych oraz natywne ustawienia planu.
Zmiana źródła unieważnia poprzedni wynik. Odczyt oryginalnych pól jest
uporządkowany według ID, aby przeniesienie węzłów po obrocie urządzenia nie
udawało zmiany danych. Zamknięte zalecenia poprzedniego pacjenta nie są źródłem
nowego podsumowania ani dokumentu.

Generowanie i kopiowanie to jawne akcje. Przycisk generowania zachowuje
dotychczasową semantykę natywnego generatora, który jednocześnie kopiuje tekst.
PDF korzysta z tego samego aktora i dokumentu. Opcjonalny strażnik zadania
wiąże nowy eksport z instancją otwartego okna i jego danymi również podczas
oczekiwania na biblioteki, układ i obraz strony. Zwykłe wywołania aktora bez
tego argumentu zachowują dotychczasowe działanie; nie zmieniają się treść,
wartości, algorytmy, progi ani schemat zapisu.

Arkusz kopii BMI jest mechanicznie wyprowadzony z natywnego `ensureStyles()`:
`node tools/build-home-diet-bmi-styles.mjs` sprawdza odtwarzalność. Selektory
są ograniczone do kopii w oknie, a dotychczasowe kolory, ostrzeżenia i reguły
mediów pozostają źródłowe. Zgodnie z istniejącą zasadą P-STYLE 4b stale włączona
skórka jest bazą: jej dwanaście zwycięskich wartości zastępuje martwe wartości
zapasowe w kopii arkusza, bez nowych nadpisań ani zmiany wyglądu.
Drobna poprawka pól list rozwijalnych ogranicza
wyłącznie wyciek ich szerokości wewnętrznej w WebKit; nie przycina treści
wyniku ani ostrzeżeń.

## Karta pacjenta — dokumentacja obok obliczeń wzrostowych

Rzeczywista kolejność DOM to Obliczenia wzrostowe → Karta pacjenta →
Zalecenia dietetyczne. Na desktopie Karta pacjenta zajmuje prawe miejsce
pierwszego rzędu, a zalecenia lewe miejsce drugiego. Zakładki Badania,
Plan opieki i Notatki zachowują stałą wysokość 352 px przy szerokości aplikacji powyżej 1024 px.
Na tablecie i telefonie wszystkie trzy karty mają naturalną wysokość;
pojedyncza kolumna zaczyna się przy 850 px. Obsługa istniejącej karty
Przypomnień należy do dalszego przyrostu.

Podgląd czyta dokumentację wczytanego pacjenta. Liczba badań pochodzi z
natywnej historii; do trzech pokazanych wierszy pochodzi z jednej rzeczywistej
daty i tego samego rodzaju daty. Zachowane są zapisane normy, ostrzeżenia,
jednostki i znaczenie daty wpisu lub kontroli. Plan może być zakończony;
stan i najbliższy termin pochodzą z istniejącej prezentacji. Notatki obejmują
te same wpisy ogólne i kliniczne co aktualna Karta pacjenta. Wyniki badań
nie są dublowane w Notatkach. Niepowodzenie odczytu ma osobny stan ponowienia.

Powiększenie otwiera wspólne okno. Badania i Plany korzystają z natywnych
komponentów. Notatka zachowuje cały natywny edytor, jego czyste anulowanie,
kontrolę konfliktów oraz zapis. SGA pokazuje zapisaną ocenę z dokumentacji;
edycja danych okołoporodowych pozostaje w swoim dotychczasowym oknie.
Zmiana konta, pacjenta, wizyty, ponowne wczytanie albo blokada unieważnia
odczyty i usuwa odszyfrowaną treść. Opis oczekującego wyniku sprawdza
aktualność również po asynchronicznym odczycie, bezpośrednio przed natywnym
zapisem. Wstecz zamyka najwyższe okno przez jego oryginalną akcję anulowania.

Przyrost obejmuje włączenie zatwierdzonych zmian `audyt` do integracji przed
nową warstwą UI. Dotyczy to także aktualnego natywnego zapisu notatek i wejścia
do przelicznika badań. Własna warstwa przebudowy nie zmienia obliczeń,
interpretacji, dawek ani dokumentów PDF. Eksporter odłącza zarówno dawny adres
Workera, jak i aktualną domenę synchronizacji; kontrola końcowa sprawdza oba.

## Podgląd i odbiór

Podgląd jest osobnym eksportem z gałęzi roboczej, z własnym pochodzeniem
sieciowym i fikcyjnymi danymi. Ustawienia demonstracyjne nie są ładowane
przez aplikację produkcyjną. Eksport ma odłączone usługi produkcyjne;
osobny adres bez takiej blokady nie byłby wystarczający.

Zmiany trafiają przez PR do gałęzi integracyjnej. Każdy przyrost przechodzi
kontrole swojej dokładnej wersji, w tym testy przechowywania danych i
zachowania interfejsu. Procedura GitHub i wersjonowania:
`GITHUB_WORKFLOW.md`, sekcja nowej strony głównej.

Odbiór całego rozwiązania nastąpił 2026-11-28. Gałąź wydania scala aktualne
`audyt`, przelicza wersje względem niego i ponownie sprawdza cały wynik
(`GITHUB_WORKFLOW.md`, „Gałąź wydania (PR 1)”). Nie zmieniamy wzorów ani
interpretacji medycznych w ramach przebudowy układu.

Samo scalenie modułu opt-in nie zmienia domyślnego widoku. Drugi PR musi jawnie
włączyć docelowy interfejs w zwykłym wejściu aplikacji i sprawdzić ten wariant
bez demonstracyjnego bootstrapu. Eksporter, fikcyjne konto i blokada usług są
wyłącznie narzędziami podglądu.

Nowy JS i CSS strony głównej korzystają z istniejącego, sprawdzanego po SHA
pakietu transportowego UI wizyt. Bieżący inwentarz pakietu określa `runtime/visit-ui-precache/manifest.json`;
każdy zasób nadal ma własny wersjonowany adres i niezmienioną treść w pamięci offline.
Historyczny pakiet pozostaje dostępny. Pozwala to zachować dotychczasowy limit
600 żądań podczas instalacji PWA, bez usuwania zasobów ani rozluźniania testów.
W `audyt` historia pakietu obejmuje archiwa opublikowane w produkcji; archiwa
publikowane wyłącznie pod adresem podglądu zostają w historii gałęzi integracyjnej.


## Przypomnienia wybranego pacjenta

Czwarta karta, obok Zaleceń dietetycznych, korzysta z oryginalnego hosta
`#remindersInline` i natywnego kontrolera. Zgodnie z decyzją właściciela
pokazuje sprawy wybranego pacjenta, także z przyszłymi terminami. Na stronie
głównej mieszczą się dwa wpisy oraz pełny licznik; powiększenie udostępnia
zakładki Do wykonania, Historia i Plany. Wszystkie cztery karty mają na
komputerze tę samą wysokość. Tablet i telefon zachowują wysokość wynikającą
z treści. Globalny dzwonek nadal obejmuje całe konto i zachowuje dotychczasowe
reguły terminów oraz wyszukiwanie.

Warstwa `vilda_home_reminders_runtime.js` odpowiada za umieszczenie karty oraz
życie kontekstu konta, pacjenta i wizyty. Kontroler wiąże z nim odczyty,
historię, plany, formularze oraz powroty z edycji. Zmiana kontekstu usuwa
odszyfrowaną treść i zamyka należące do niego okno w powłoce. Operacja zapisu
już przekazana natywnemu sejfowi może dokończyć zapis do pierwotnego pacjenta;
nie zostaje przekierowana na nowego pacjenta ani nie odtwarza starego okna.

`vilda_home_reminders.js` / `.css` odpowiadają za prezentację istniejących
węzłów. Formularze, paginacja, błędy, ponawianie i zapisy nadal należą do
natywnego modułu. Nie powstaje drugi magazyn przypomnień. Domyślny widok
aplikacji poza opt-in przebudowy zachowuje dotychczasowe zachowanie.
Zasady odtwarzania źródła opisuje `ZRODLA_ARTEFAKTOW.md`.

Anulowanie edycji przywraca listę z jej filtrem, wyszukiwaniem i pozycją.
Główne okno oraz jego formularze korzystają z koordynatora historii ramki
źródłowej, wspólnego z edytorem notatek. Wstecz wywołuje natywne anulowanie;
kontroler zachowuje odmowę zamknięcia podczas zapisu i potwierdzenia zmian.
Historia przeglądarki zawiera wyłącznie niejawne znaczniki okien.

Przekazanie kontekstu z ramki do powłoki wymaga zgodnych możliwości obu
komponentów. Przy niepełnej aktualizacji kliknięcie wyświetla prośbę o
odświeżenie całej karty przeglądarki. Kontekst pacjenta jest sprawdzany także
przed odczytem i utworzeniem pełnego okna, niezależnie od warstwy prezentacji.

Testy `home-workspace-reminders-foundation.spec.mjs` oraz
`home-workspace-reminders-patient.spec.mjs` używają fikcyjnego, rzeczywistego
sejfu. Sprawdzają automatyczne umieszczenie karty, działanie natywnych akcji,
powroty i błędy, historię z paginacją, granicę między pacjentami i globalnym
dzwonkiem oraz geometrię desktopową i mobilną.

## Etap 7A — przygotowanie prezentacji dodatkowych narzędzi

Pierwszy przyrost udostępnia VildaRespiratory.buildResult(input, nativeEngine).
Zwraca istniejący HTML wyniku oraz jego severity, korzystając z jawnie przekazanego
silnika vitalSigns. Bieżąca karta oddechów deleguje do tego samego rdzenia.
Następne okno narzędzia będzie mogło prezentować wynik szkicu bez chwilowego
przepisywania pól formularza i bez uruchamiania efektów renderera.

Przypięty oryginał sprzed refaktoryzacji oraz rzeczywisty vitalSigns.js sprawdzają
dokładną zgodność HTML, tonów, kolejności odczytów, argumentów silnika,
inicjalizacji i efektów pulsowania dotychczasowej karty. Wydzielenie nie zmienia
wzorów, referencji, progów, jednostek, walidacji ani sposobu zapisu pacjenta.

Katalog ośmiu narzędzi i pozostałe okna nadal należą do następnego przyrostu.
Przed ich aktywacją trzeba doprecyzować w makiecie miejsce obecnych funkcji:
pakietu PDF, opisu pacjenta, wyników DS i Cole'a, PDF obwodów, bazy produktów,
MET oraz osobnego PAL i edytowalnych pomiarów spożycia. Nieobecność tych
szczegółów w schematycznym podglądzie nie oznacza usunięcia ich z aplikacji.

Każdy kolejny adapter musi wykazać parytet z faktyczną kartą produkcyjną.
Publiczny helper nie jest automatycznie równoważnym wejściem renderera.
Pola szkicu wymagają osłony obejmującej natywne nasłuchy capture i planowanie
autosave, nie tylko innych identyfikatorów i zatrzymania zdarzeń na polu.

## Etap 7B — pozostałe pomiary i dokumenty

W podglądzie nowej strony głównej rozwijany katalog prowadzi do ośmiu
modułów. Okna korzystają ze wspólnego rozmiaru, animacji i obsługi klawiszy.
Pola szkicu są montowane w pustym dokumencie wewnątrz okna. Dzięki temu
przeglądarka obsługuje edycję bez uruchamiania nasłuchów zapisu formularza
w dokumencie Start. Wynik korzysta z tego samego modelu i prezentera co
dotychczasowy moduł. „Zastosuj dane” przekazuje zmiany do właściwego modułu
po sprawdzeniu konta, pacjenta, wizyty i stanu wyjściowego formularza.

„Generuj siatki” pod podsumowaniem oraz „Dokumenty pacjenta” w menu otwierają
wspólny wybór PDF OLAF / OLA i dwóch układów Palczewskiej. Wybrana siatka
i układ dotyczą generowanego pliku. Kreator i publikacja prowadzą do
dotychczasowych funkcji, a raport wzrastania i pakiet dokumentów korzystają
z istniejących generatorów PDF.

„Energia posiłków” przyjmuje produkty z katalogu i własne wpisy z etykiety.
Własny produkt zawiera nazwę, porcję w gramach i energię w kcal na 100 g.
Opcjonalne pole `foods.custom` zapisuje te wpisy w tej samej sesji i wizycie
co pozostałe produkty. Odczyt posiłków zapisanych przed dodaniem tego pola
zachowuje dotychczasowy format i wartości.

## Informacja do wydania: „To różne dzieci”

Ukrycie grupy podobnych nazwisk jest teraz zapamiętywane osobno dla każdego
konta, w tej samej przeglądarce na tym samym urządzeniu. Decyzja jest
szyfrowana istniejącym sejfem i nie podlega synchronizacji ani kopiom
zapasowym. W trybie jednorazowym oraz chmurowym obowiązuje tylko przez czas
życia natywnej sesji przeglądarki. Brak obsługi zapisu w przeglądarce lub
błąd zapisu pozostawia grupę widoczną z możliwością ponowienia.

Wcześniej ukryte grupy mogą pojawić się ponownie: stare decyzje nie były
przypisane do konta, więc zostały wyzerowane i można ponownie wybrać
„To różne dzieci” na właściwym koncie. Rekordy pacjentów, ich identyfikatory,
notatki, obliczenia, interpretacje kliniczne i pliki PDF pozostają bez zmian.
Należy odświeżyć wszystkie otwarte karty aplikacji; karta ze starszą wersją
może odtworzyć dawny wpis, gdy nie działa już żadna zaktualizowana karta.

## Informacja do wydania: data urodzenia w Szybkiej ścieżce

Decyzja właściciela z 2026-11-30: Szybka ścieżka pokazuje pole „Data urodzenia”
obok „Płci”, w tym samym układzie co Analiza wizyty pacjenta. Pole jest
opcjonalne. Wpisana data wylicza wiek w latach i miesiącach tą samą funkcją co
dotąd w formularzu głównym (DOB-AGE-1, bez zmiany wzoru), a pola wieku stają się
tylko do odczytu. „Wyczyść datę, aby wpisać wiek ręcznie” przywraca ręczny wpis.
Bez daty Szybka ścieżka działa jak dotąd.

Nieprawidłowa data zatrzymuje „Zapisz pacjenta” z komunikatem przy polu, zamiast
zostać pominięta obok wpisanego wieku. Zapisana wizyta i nowa kartoteka niosą
`user.dobISO`. „Następny pacjent” czyści datę razem z pozostałymi polami.

Przy osobie o tym samym imieniu i nazwisku lista do wyboru pokazuje datę
urodzenia z kartoteki. Od 2026-12-16 różne pełne daty urodzenia blokują wybór tej
kartoteki nawet przy tym samym wieku w miesiącach. Okno pokazuje obie daty,
a formularz zachowuje wpisaną datę. Lekarz może anulować wybór i sprawdzić dane,
wskazać zgodną osobę lub utworzyć osobną kartotekę.
Wizyta dopisana do kartoteki bez daty urodzenia zachowuje wpisaną datę
i wyliczony z niej wiek. Kartoteka, której dane nie były jeszcze edytowane,
pokazuje tę datę po zapisie. Decyzja właściciela z 2026-11-30: kartoteka po
„Edytuj pacjenta” też ją przyjmuje — przed zapisem wizyty Szybka ścieżka dopisuje
datę jako nową rewizję kartoteki (widoczną w „Historii wersji”). Kolejna wizyta
z tą samą datą nie tworzy już rewizji. Data wczytana z kartoteki nie może trafić
do nowej wizyty Szybkiej ścieżki; wyjątkiem pozostaje zaimportowany plik pacjenta.

## Informacja do wydania: podsumowanie wyników i status zapisu w Szybkiej ścieżce

Polecenie właściciela z 2026-11-30. Szybka ścieżka pokazuje pod danymi pacjenta
przycisk „Podsumowanie wyników · Kliknij i skopiuj”, ten sam co w Analizie wizyty.
Jak tam, przycisk pojawia się po wyborze płci; bez płci wiersz akcji jest ukryty.
„Wyczyść formularz” pozostaje ukryte — szkic Szybkiej ścieżki czyści menu boczne.

Po „Zapisz pacjenta” status w menu i nagłówku zmienia się z „Nowy pacjent” na
„Zapisano na urządzeniu” (albo „w tej sesji”). Szybka ścieżka po zapisie nadal nie
wybiera pacjenta w formularzu, więc wskaźnik zapisu porównuje bieżący formularz
z odczytem sprzed zapisu i uznaje go za zapisany tylko dopóki Gabinet pokazuje to
samo pokwitowanie. „Następny pacjent” wraca do „Brak danych”. Ostrzeżenie
o niezapisanych danych nie pojawia się już po potwierdzonym zapisie.

## Informacja do wydania: wyniki badań z pokwitowania Szybkiej ścieżki

Decyzja właściciela z 2026-12-01 (zgłoszenie z gabinetu: pacjent przyniósł TSH, fT4
i fT3, a po „Zapisz pacjenta” nie dało się ich dodać, bo Szybka ścieżka nie wybiera
pacjenta, a „Jednostki lab.” pokazywały „Nie wybrano pacjenta”).

Pokwitowanie „Zapisano wizytę” ma przycisk „Dodaj wyniki badań” między „Następny
pacjent” a „Otwórz kartę pacjenta”. Otwiera on zapisaną wizytę do uzupełnienia, tak
jak „Edytuj wizytę z …”, a potem Jednostki lab. na zakładce „Pakiet badań” z pakietem
wybranym ostatnio (`?tryb=pakiet`; domyślnie Tarczyca). Zapisane wyniki trafiają do
Badań i są dopięte do tej wizyty (`visitContext`). Samo otwarcie nie tworzy nowej
rewizji wizyty. Kliknięcie „Jednostki lab.” w menu, gdy widać pokwitowanie, działa
tak samo. Do wizyty wraca się przez „Wróć do wizyty” w menu, do następnego pacjenta
przez Start → Szybka ścieżka.

Przed „Zapisz pacjenta” przejście do Jednostek lab. nadal pyta o odrzucenie danych.
Przycisk działa w powłoce aplikacji (`app.html`). Na samodzielnej stronie przy
wyłączonej powłoce jest ukryty, bo otwarta wizyta nie przechodzi tam do przelicznika
i wynik nie byłby dopięty do wizyty. Od 2026-12-03 (P-BLOKADA-POWLOKI) blokada z
bezczynności i „Wyloguj się” zostawiają kartę w powłoce, na Starcie z ekranem
logowania, więc po ponownym zalogowaniu przycisk jest na swoim miejscu. Wcześniej karta
przechodziła wtedy na samodzielną stronę i przycisku brakowało do ponownego wejścia
na `app.html`. Wyniki obliczeń i normy bez zmian.

## Informacja do wydania: kopiowanie podsumowania z pokwitowania Szybkiej ścieżki

Decyzja właściciela z 2026-12-02. Po „Zapisz pacjenta” formularz z przyciskiem
„Podsumowanie wyników · Kliknij i skopiuj” znika, a pokwitowanie „Zapisano wizytę”
nie miało czym skopiować wyników (zostawała tylko droga przez Dokumenty → „Kopiuj
podsumowanie”).

Pokwitowanie ma teraz przycisk „Skopiuj podsumowanie wyników” w osobnym wierszu pod
„Następny pacjent”, nad „Dodaj wyniki badań” i „Otwórz kartę pacjenta”. Naciska on
ten sam przycisk formularza, więc do schowka trafia ten sam tekst co przed zapisem,
z tym samym komunikatem. Obowiązują te same warunki: bez płci, w trybie wyników dla
pacjenta albo po wyłączeniu przycisku w Ustawieniach przycisku w pokwitowaniu nie ma.

Wygląda jak „Skopiuj podsumowanie wyników” na karcie pacjenta (zakładka Status):
klasy `vilda-auth-btn vilda-copy-summary-btn`. Zasada właściciela: przyciski kopiujące
podsumowania mają w aplikacji jeden wygląd (design system, AuthButton). Wyniki
obliczeń i normy bez zmian.

## Informacja do wydania: Epikryza i anonimizacja raportu wzrastania

Polecenie właściciela z 2026-12-02. W starym widoku przycisk „Generuj epikryzę”
i pole „Anonimizuj — tylko inicjały” leżały w akcjach raportu karty
zaawansowanej (`#advReportActions`). Nowa strona główna ukrywa natywną sekcję
`#advancedGrowthSection` (`inert`, przycięta do 1 px), więc obie funkcje
działały, ale nie było do nich wejścia.

Wejścia wracają w dwóch miejscach, tak jak „Generuj siatki” i „Raport
wzrastania”:

- okno „Zaawansowane obliczenia wzrostowe”, sekcja „Siatki i raport”: trzeci
  przycisk „Epikryza” i pole „Anonimizuj raport wzrastania — tylko inicjały”
  pod przyciskami (na telefonie przyciski jeden pod drugim);
- „Dokumenty pacjenta”: kafelek „Epikryza” w dolnym rzędzie obok „Raportów PDF
  i pakietu” oraz „Kopiuj opis pacjenta” (trzy kolumny, równo z grupami), a to
  samo pole anonimizacji pod grupą „Raporty i podsumowania” i w widoku „Raporty
  PDF” pod listą raportów.

„Epikryza” wywołuje istniejący `VildaEpicrisisUI.show()`. Jest dostępna na tych
samych warunkach co raport wzrastania w oknie: aktualne natywne wyniki, brak
niezastosowanego szkicu, widoczne natywne akcje raportu. Okno modalne zamyka się
przed otwarciem generatora, bo ten jest zwykłą nakładką i warstwa modalna by go
przykryła. Pole anonimizacji przełącza natywne `#advReportAnon`; jego słuchacz
zapisuje ustawienie urządzenia `vilda-adv-report-anon-v1` (ADV-REPORT-10), a raport
wzrastania czyta je jak dotąd. Zmiana nie dotyka danych pacjenta ani zapisu sesji.
Publiczne `VildaHomeGrowth` dostało `openEpicrisis`, `canOpenEpicrisis`,
`reportAnonymized` i `setReportAnonymized`.

Treść epikryzy, raportu wzrastania, reguła inicjałów, wyniki i interpretacje
kliniczne bez zmian.

### Ochrona epikryzy po zmianie karty (2026-12-16)

Kreator w „Dokumentach pacjenta”, w obliczeniach wzrostowych i na klasycznej
karcie sprawdza sesję konta, pacjenta, otwartą wizytę i jej wersję. Sam podgląd
nie rozpoczyna edycji wizyty. W Szybkiej ścieżce epikryza pozostaje powiązana
z bieżącym formularzem, również przed pierwszym zapisem. W Gabinecie
podpowiedzi z kartoteki pochodzą z wyświetlanej wizyty. Na klasycznej
karcie odpowiedź z sejfu musi należeć do wciąż otwartej karty i sesji.

„Wyczyść”, zamknięcie karty, ponowne wczytanie, zmiana wizyty, utrata sesji
lub opuszczenie strony źródłowej w powłoce zamyka kreator i usuwa jego
odpowiedzi oraz wynik z ekranu. Po powrocie do tej samej osoby trzeba otworzyć
nowy kreator. Weryfikacja obejmuje kolejne kroki, ponowne generowanie,
kopiowanie i pobranie DOCX, także po zakończeniu przygotowywania pliku.
Nie można cofnąć kopiowania ani pobrania przekazanego już przeglądarce.

Testy na danych fikcyjnych w `tests/e2e/epikryza-pacjent.spec.mjs` i
`tests/e2e/epikryza-docx.spec.mjs` sprawdzają m.in. wyczyszczenie karty
z DocPro, powrót do pierwszej osoby, rozdzielenie podpowiedzi z sejfu
oraz spóźniony eksport. Reguły kliniczne i dane w kartotekach pozostają
bez zmian.

## Informacja do wydania: jeden wygląd przycisków kopiujących podsumowania

Polecenie właściciela z 2026-12-02 („ujednolić pozostałe przyciski kopiowania”), ciąg
dalszy zasady z pokwitowania Szybkiej ścieżki. Przyciski, które kopiują do schowka
podsumowanie, wyniki albo zalecenia, wyglądają teraz jak „Skopiuj podsumowanie wyników”
z zakładki Status karty pacjenta: klasy `vilda-auth-btn vilda-copy-summary-btn`,
fioletowe tło, ciemnofioletowe pismo, obrys, zaokrąglenie 14 px i lekki cień (na
telefonie i tablecie jaśniejszy wariant bez cienia).

Wspólny wygląd dostały: „Podsumowanie wyników - kliknij i skopiuj” (kalkulator,
docpro i kafel formularza w Gabinecie), „Kopiuj zalecenia energetyczne” (kalkulator),
„Kopiuj zalecenia” w oknie diety Gabinetu, w Dokumentach kafle „Kopiuj podsumowanie”
i „Kopiuj opis pacjenta” oraz przycisk kopiowania opisu, „Kopiuj opis pacjenta” w karcie
wyników, „Kopiuj tekst” w epikryzie, w docpro „Zalecenia do wklejenia” (antybiotykoterapia,
grypa, ospa wietrzna), „📋 Kopiuj zalecenia” (otyłość), „Wydanie leku na 90 / 180 dni”
i „Wydanie leku – kliknij i skopiuj” (hormon wzrostu), „Kopiuj ściągę B.64” (karta SGA),
„Kopiuj wyniki” w pakiecie badań przelicznika jednostek i „Kopiuj dane” pod analizą
pomiaru historycznego.

Kontekst zmienia tylko układ i każdy przycisk zachowuje dotychczasowe miejsce
i szerokość: kafel w Gabinecie zostaje kaflem wielkości „Wyczyść”, „Podsumowanie
wyników” w kalkulatorze i przyciski w kartach hormonu wzrostu oraz w pakiecie badań
zajmują całą szerokość, a na telefonie (do 600 px) także przyciski kopiujące w kartach
docpro (antybiotykoterapia, grypa, ospa wietrzna, B.64) — jak każdy przycisk. Zniknęły
własne barwy tych przycisków: obracający się obrys „Podsumowania wyników” w klasycznym
kalkulatorze (animacja `rotateSummaryBorder`), turkusowe tło tego kafla w Gabinecie,
zielone tło „📋 Kopiuj zalecenia” w karcie otyłości, białe tło z czarnym pismem
przycisków wydania leku w karcie hormonu wzrostu, szkło skórki iOS na przycisku
antybiotykoterapii i turkusowe akcenty kafli kopiowania w Dokumentach. Wspólna reguła przeszła z `vilda_auth_ui.css` do
`vilda_chrome.css`, bo ten arkusz ładuje każda strona (przelicznik jednostek nie ładuje
arkusza konta).

Bez zmian: etykiety przycisków, ikony kopiowania w notatkach, kopiowanie pojedynczej
wartości kliknięciem, kopie danych technicznych (klucz odzyskiwania, token parowania,
kod synchronizacji), polecenie dla asystenta AI oraz ukryte na stałe „Kopiuj zalecenia”
w kartach nadciśnienia i raka tarczycy. Treść kopiowanych tekstów, wyniki obliczeń
i normy bez zmian. Pilnują tego tests/unit/przyciski-kopiowania-wyglad.test.mjs
i tests/e2e/przyciski-kopiowania-wyglad(-mobile).spec.mjs.

## Informacja do wydania: strona główna otwiera się w powłoce aplikacji

Decyzja właściciela z 2026-12-05 („2a”, „3a”). Wejście na stronę główną z zakładki
albo wpisanego adresu (adres katalogu aplikacji albo `index.html`) otwiera od razu
powłokę `app.html#/start`, tak jak aplikacja dodana do ekranu początkowego. Po
zalogowaniu Gabinet działa w powłoce: szybkie przełączanie narzędzi, a w pokwitowaniu
Szybkiej ścieżki „Dodaj wyniki badań” (wcześniej po wejściu na `index.html` go nie było).
„Wstecz” wraca na stronę sprzed wejścia, bez pośredniego `index.html`.

Samodzielna strona główna nadal działa: po wyłączeniu przełącznika „Otwieraj stronę
główną w powłoce aplikacji” w Ustawieniach (sekcja „Nawigacja”, wybór dla tego
urządzenia; wtedy także „Start” w menu i w dolnym docku otwiera samodzielną stronę),
pod adresem `index.html?standalone=1` (do końca tej karty), offline i gdy powłoka
w tej karcie nie wystartowała. Przełącznik zastąpił „Szybki dock (wersja
testowa)”, który niczego nie zmieniał. Wyniki obliczeń i normy bez zmian.
