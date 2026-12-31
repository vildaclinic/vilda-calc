# Dokumentacja medyczna (EDM) — instrukcja dla agentów AI

Decyzje właściciela z 7 grudnia 2026. Przeczytaj ten plik przed zmianą, która dotyczy zapisu, poprawiania,
usuwania, dat, przechowywania, eksportu, wydruku albo udostępniania danych pacjenta. Dotyczy to wizyt, punktów
leczenia, notatek, planów opieki, badań, Kosza, historii wersji, kopii `.wiw` i synchronizacji.

Przepisy z dosłownymi cytatami i adresami są w [EDM_ZRODLA.md](EDM_ZRODLA.md). Różnice między aplikacją
a przepisami są w [EDM_ROZBIEZNOSCI.md](EDM_ROZBIEZNOSCI.md). Ten plik nie jest opinią prawną.

## 1. Status aplikacji

- Vilda jest na razie **narzędziem wspomagającym decyzje terapeutyczne**, a nie systemem do prowadzenia
  pełnej dokumentacji medycznej (decyzja właściciela z 2026-12-07).
- Reguły dokumentacji medycznej bierzemy pod uwagę przy projektowaniu każdej zmiany. Nie wdrażamy ich
  wszystkich od razu.
- Każda znana różnica jest wpisana do [listy rozbieżności](EDM_ROZBIEZNOSCI.md) ze statusem.

## 2. Zasady obowiązujące teraz

1. **Punkty leczenia GH zmienia się tylko w wizycie.** Punkt dodaje się, poprawia i usuwa w rozpoczętej
   albo edytowanej wizycie. W „Tylko odczyt” lista punktów nie ma przycisków dodawania ani „Edytuj”
   (decyzja 2026-12-07, makieta etapu 3 P-GH-DO-KARTY, plansza E4). W Karcie wdrożone przełącznikiem
   `DECYZJE.zmianyPozaWizyta = false` w `vilda_gh_punkty_karta.js` (R-01). DocPro: od kroku 5a (2026-12-13)
   GH tylko do odczytu — punkty zmienia się wyłącznie w Karcie (R-10).
   Nowa funkcja zmieniająca zapisane dane pacjenta też działa w otwartej wizycie, chyba że właściciel
   zdecyduje inaczej.
2. **Usunięcie punktu.** Punkt dodany w bieżącej, otwartej wizycie można usunąć. Punkt z wcześniejszej
   wizyty nie znika. Dostaje status unieważnienia z przyczyną i zostaje widoczny jako unieważniony
   (zasada przyjęta 2026-12-07). Wdrożenie w Karcie i DocPro: R-02, P-GH-UNIEWAZNIENIE (decyzje
   właściciela z 2026-12-08, makieta kroku 3):
   - Przyczyna jest wymagana: „Wpis omyłkowy”, „Punkt zdublowany” albo „Inna przyczyna” z opisem.
   - Ślad to jedna notatka w Notatkach (kategoria „Leczenie”, tylko do odczytu), zapisana raz.
     Najpierw notatka, potem lista i zapis wizyty; ponowienie nie tworzy drugiej notatki (decyzja D).
   - Punkt unieważniony zostaje na liście przekreślony ze znaczkiem „Unieważniony” i nie liczy się
     do wskaźników. Kopia jego pomiaru w historii pomiarów znika jak przy usunięciu (decyzja A).
   - Unieważnienia nie cofa się (decyzja B). Wizyta z unieważnieniem przeniesiona do Kosza przywraca
     punkt, a notatka zostaje (decyzja C).
   - W DocPro w otwartej wizycie „Usuń” punktu z wcześniejszej wizyty jest nieaktywny, z powodem
     w dymku. Unieważnia się w Karcie (decyzja E).
   - Teksty jak w makiecie (decyzja F). Powody nieaktywnych przycisków bloku punktów pokazuje dymek,
     bez notek w interfejsie.
   Ślad nie ma jeszcze oznaczenia osoby (R-06).
3. **Odczyt i kopiowanie nie wymagają wizyty.** Podgląd obliczeń i kopiowanie zaleceń w „Tylko odczyt”
   są dozwolone, bo niczego nie zmieniają w zapisanych danych (decyzja 2026-12-07). Zapis, np. obliczenia
   w wizycie albo terminu w Terminarzu, wymaga otwartej wizyty.
4. **Przyczyna poprawki zapisanej wizyty.** Kierunek przyjęty, wymóg odłożony (decyzja 2026-12-07: R-03).
   Nie wprowadzaj go bez osobnej decyzji właściciela.
5. **Czas zapisu jest systemowy.** Nie dodawaj funkcji, która nadaje zapisowi chwilę dokonania inną niż
   rzeczywista. Informacja o przeszłości (punkt wsteczny, leczenie w innym ośrodku) to nowy zapis z bieżącą
   chwilą zapisu i osobną datą albo wiekiem zdarzenia. Podstawa: rozporządzenie § 1 ust. 6 pkt 4 i § 4
   ust. 1; ryzyko z art. 270–271 Kodeksu karnego.
6. **Bez cichego nadpisywania.** Nowa droga zmiany zapisanych danych pacjenta zostawia ślad: kiedy (czas
   systemowy), co się zmieniło i jaka była poprzednia treść. Jeżeli nie da się tego zapewnić, napisz to
   w PR i dopisz rozbieżność. Podstawa: rozporządzenie § 1 ust. 6 pkt 1, 3 i 4 oraz § 4 ust. 2.
7. **Bez nowych dróg trwałego usuwania.** Nie dodawaj automatycznego usuwania danych pacjenta. Nie skracaj
   przechowywania wersji, Kosza ani kopii bez decyzji właściciela. Istniejące mechanizmy są w liście
   rozbieżności. Podstawa: art. 29 ustawy o prawach pacjenta (20 lat, 22 lata dla dziecka do ukończenia
   2. roku życia).
8. **Nie nazywaj niczego EDM i nie sugeruj raportowania.** Aplikacja nie wystawia elektronicznej
   dokumentacji medycznej w rozumieniu art. 2 pkt 6 ustawy o systemie informacji w ochronie zdrowia
   (wymaga ona podpisu kwalifikowanego, zaufanego, osobistego albo przez system ZUS, formatu HL7 CDA i P1).
   Nie zgłasza zdarzeń medycznych do SIM i nie przesyła danych do SMPT. Teksty interfejsu i dokumentacji
   nie mogą sugerować, że to robi.
9. **Plan opieki to nie IPOM.** Nie używaj nazwy „Indywidualny Plan Opieki Medycznej”, bo to dokument POZ
   prowadzony w P1 (rozporządzenie § 2 ust. 4 pkt 6a i § 50a).
10. **„Edytuj wizytę” zostaje.** Zapisana wizyta w „Tylko odczyt” zawsze ma w „Opcjach” nagłówka karty
    „Edytuj wizytę z …” (decyzja właściciela z 2026-12-08). To udokumentowana droga poprawki zapisanej
    wizyty: poprawka powstaje w otwartej wizycie jako nowa wersja zapisu (pkt 1 i 6). Nie ukrywaj tej opcji
    ani nie ograniczaj jej czasem w ramach wdrażania zasad EDM. Kierunek zmian to przyczyna poprawki (R-03)
    i pełna historia wersji (R-04), a nie brak edycji. Brak tej opcji przy zapisanej wizycie to błąd
    (P-KARTA-PO-ODSWIEZENIU).
11. **Wybór kartoteki w Szybkiej ścieżce.** Jeżeli płeć jest sprzeczna z danymi wybranej osoby
    lub wieku nie da się pogodzić z historią po uwzględnieniu dat pomiarów, aplikacja blokuje
    dopisanie wizyty do tej kartoteki. Dotyczy to również imienników i kart bez daty urodzenia.
    Użytkownik może wrócić do sprawdzenia danych lub założyć osobną kartotekę
    (decyzja właściciela z 2026-12-14, PR #1283, P-SPOJNOSC-PACJENTA).
12. **Zapis z innych podstron.** „Zapisz zmiany” może zapisać tylko tę samą, jawnie rozpoczętą
    lub edytowaną wizytę w tej samej wersji i kartotece (decyzja właściciela z 2026-12-14,
    P-STALE-MENU). Przeglądanie karty nie otwiera edycji. Zapis działa przez dotychczasowy
    moduł wizyty. Odrębne pomiary, dokumenty i rejestracja zachowują własne potwierdzenia.
    Przy niepewnej tożsamości albo wersji formularza trzeba wrócić do wizyty i sprawdzić dane.
    Przy awarii otwarcie czystego Startu zachowuje pierwotne okno do sprawdzenia.
    Od 2026-12-15 „Wyczyść” z narzędzi wraca do tej samej karty i pyta o jej zamknięcie.
    Zamknięcie z menu uwzględnia niezapisane wyniki i trwający zapis w Jednostkach lab.,
    również w tle. Zapis wizyty nie zastępuje zapisu wyników badań.
13. **Tożsamość przy zapisie wizyty.** Przyjęty 2026-12-15 kierunek prac (P-TOZSAMOSC-ZAPISU).
    Przy przenoszeniu pól między formularzami sprawdzaj konto, kartotekę i wizytę. Zbieżność danych
    osobowych nie potwierdza, do kogo należy szkic. W razie sprzeczności zatrzymaj zapis.
    Nowa wizyta i wybór osoby w Szybkiej ścieżce zachowują własne potwierdzenia.
14. **Awaria zapisu szkicu.** Przyjęty 2026-12-15 kierunek prac (P-AWARIA-SZKICU).
    Po błędzie pamięci zachowaj otwarty formularz. Przed przekazaniem szkicu następnej stronie
    sprawdź wynik zapisu odczytem. Po odświeżeniu sprzeczny identyfikator w kopii roboczej
    zatrzymuje jej odtworzenie i zapis wizyty do czasu ponownego wyboru lub wyczyszczenia.
    Przy zgodnych identyfikatorach sprawdź też, czy formularz odpowiada wersji wizyty
    z szyfrowanej sesji. Po awarii albo aktualizacji zachowaj niepotwierdzony szkic do
    porównania. Przed kolejną korektą otwórz aktualny zapis w historii.
15. **Terminarz i Dokumenty.** W ramach prac nad powłoką z 2026-12-15 pełny edytor zachowuje
    pacjenta wybranego w Terminarzu. Zmiana karty lub wizyty wymaga sprawdzenia odbiorcy przed
    wznowieniem. Niepełny odczyt listy nie pozwala uznać osoby za pacjenta spoza bazy.
    Podgląd dokumentów nie rozpoczyna wizyty. Po zmianie konta, kartoteki lub wizyty
    trzeba ponownie przygotować podgląd dla aktualnych danych.
16. **Jednostki lab. i Klirens.** W ramach prac nad powłoką z 2026-12-15 zabezpieczamy
    zapis wyników do właściwej kartoteki. Wyniki rozpoczęte w wizycie zachowują jej
    powiązanie. Po powrocie z innej podstrony sprawdź także wersję i datę wizyty.
    Przed zmianą osoby lub zakończeniem wizyty trzeba zapisać albo wyczyścić wpisane
    badania. Zachowaj osobne potwierdzenia zapisu wizyty i pomiarów.
17. **Kilka kart przeglądarki.** W ramach prac nad powłoką z 2026-12-15 każda karta
    z osobną sesją formularza zachowuje swoją wizytę, podgląd i rozpoczętą edycję.
    Wczytanie pacjenta w drugiej karcie nie potwierdza uprawnień do zapisu. Sprawdzaj
    lokalne konto, pacjenta, wizytę i wersję formularza także przy wznowieniu operacji.
    Przy współdzielonych danych roboczych zachowaj blokadę po zmianie w innej karcie.
18. **Równoległa korekta wizyty.** Przyjęty kierunek prac nad powłoką z 2026-12-15.
    Sprawdź również treść wersji, z której rozpoczęto edycję, i aktualność danych przy
    zatwierdzaniu. Przy konflikcie zachowaj formularz do porównania. Pozostaw możliwość
    ponownego otwarcia i korekty aktualnej wizyty. Pierwszy zapis tego samego szkicu
    może powstać tylko raz. Potwierdzenie opóźnione po zmianie strony należy wyłącznie
    do tej samej wizyty i sesji.
    Gdy dwa urządzenia niezależnie poprawiły ten sam zapis, zachowaj obie treści
    do oceny. Dotyczy to pełnej synchronizacji, przyrostów i odtwarzania dziennika.
    W Gabinecie pokaż różnice i wymagaj potwierdzenia aktualnej treści formularza
    przed rozstrzygnięciem. Po nim zachowaj porównane korekty w historii wizyty.
    Pełna historia wszystkich kolejnych zmian pozostaje osobnym zadaniem R-04.
19. **Aktualizacja aplikacji (2026-12-15).** Nowa wersja może pobierać się w tle. Aktywację
    z aplikacji odłóż do zamknięcia kart pacjentów i zakończenia pracy we wszystkich oknach.
    Dotyczy to również podglądu, Szybkiej ścieżki oraz trwającego zapisu lub odtwarzania.
    Aktualizacja nie upoważnia do zapisu wizyty ani do porzucenia szkicu. Zachowaj osobno
    datę konsultacji i datę pomiaru. Jeśli nie można potwierdzić wersji bazowej starszego
    szkicu, pozostaw dane do sprawdzenia i nie wznawiaj automatycznie edycji.
20. **Zmiana osoby w Terminarzu (2026-12-15).** W jednym otwartym formularzu „Dodaj termin”
    każda wybrana osoba ma własny szkic, również po zwinięciu szczegółów klinicznych.
    Przywrócenie wymaga ponownego wyboru tego samego identyfikatora. Nazwisko ani otwarta
    karta w innym widoku nie potwierdzają tożsamości. Na liście oczekujących oddzielaj
    notatkę i pilność od wspólnej procedury i harmonogramu. Zmiana wyboru niczego nie
    zapisuje w kartotece. Przy przekazaniu wybranego szkicu do pełnego edytora zachowaj
    opis, lek z wpisanymi dawkami oraz odstęp ponownej kontroli dla kategorii wyniku.
    Przeniesienie tych pól nie oznacza wyliczania ani rekomendowania dawki lub terminu.
21. **Serie w Terminarzu (2026-12-16).** Właściciel zaakceptował w etapie 3 ochronę
    właściciela wpisu i ponawianie częściowego zapisu tylko dla tej samej osoby
    i tych samych parametrów, w tym dat i wpisanych dawek. Sprawdź całą serię przed
    operacją grupową. W razie niezgodności zachowaj wpisy obu osób do indywidualnej
    oceny, bez automatycznego przypisywania lub usuwania. Po przeniesieniu notatki
    na inną kartę otwarty edytor zachowuje szkic i zgłasza zmianę właściciela.
    Wybór wersji do nadpisania jest dostępny wyłącznie w obrębie tej samej karty.
    Ponowienie nie może nadpisać cudzej korekty ani przywrócić usuniętego terminu.
    Nie zmieniaj reguł wyliczania
    harmonogramu ani znaczenia danych klinicznych.

22. **Epikryza (2026-12-16).** Właściciel zaakceptował ochronę epikryzy przy zmianie
    pacjenta, wizyty lub konta, zamknięciu karty i użyciu „Wyczyść”. Usuń z ekranu
    formularz i wynik także przy powrocie do tej samej osoby. Sprawdzaj sesję i źródło
    przed generowaniem, kopiowaniem i pobraniem, również po oczekiwaniu na plik DOCX.
    Pozostaw dostęp PRO do bieżącego niezapisanego formularza bez zapisu wizyty.
23. **Kopia wizyty i zapis z menu (2026-12-16).** Właściciel zaakceptował ochronę
    wcześniejszej wersji szkicu po awarii lub aktualizacji, opisaną w pkt 14.
    Odbierz opóźnione potwierdzenie tylko dla tej samej sesji, karty i wizyty.
    Przejście na inną stronę nie może oznaczyć nowego formularza jako zapisany.

24. **Szybka ścieżka i Jednostki lab. (2026-12-16).** Właściciel zaakceptował
    kontrolę tożsamości i wersji wizyty. Dwie różne pełne daty urodzenia
    wykluczają przypisanie do danej kartoteki także przy zgodnym wieku. Pokaż obie daty
    i zachowaj dane formularza. Wynik pojedynczy i pakiet, również w ukrytej zakładce,
    pozostają związane z wersją wizyty z chwili rozpoczęcia wpisu. Po korekcie zachowaj
    wpisy do kontroli i zablokuj ich zapis. Powrót do zakładki i ponowne otwarcie okna
    przypięcia nie potwierdzają nowej wersji. Wyniki można wpisać ponownie po sprawdzeniu
    wizyty i wyczyszczeniu odpowiedniego formularza.
25. **Dane kalkulatorów po korekcie wizyty (2026-12-16).** Właściciel zaakceptował
    odświeżanie automatycznych danych w Steroidach, HOMA-IR i Cukrzycy.
    Wartości wpisanych wyłącznie w kalkulatorze nie przenoś do kartoteki.
    Po zmianie danych wizyty sprawdź ręcznie zmienione pola przed użyciem wyniku.
26. **Korekta i usunięcie pomiaru z Historii (2026-12-16).** Właściciel zaakceptował
    ochronę pojedynczego pomiaru. Zmieniaj wyłącznie wskazany pomiar w wersji
    wizyty, którą pokazano użytkownikowi. Pierwszeństwo ma jego stały identyfikator.
    Przy starszych danych sprawdź także dzień pomiaru i wstrzymaj operację, gdy
    pasuje kilka obserwacji. Braku dnia nie uzupełniaj datą innej obserwacji.
    Osobne potwierdzenia pomiarów pozostają jak w pkt 12. Reguły zmiany punktów
    GH pozostają jak w pkt 1 i 2.
27. **Równoległe poprawki i nowa wizyta (2026-12-16).** Właściciel zaakceptował
    ochronę obu korekt i rozstrzyganie opisane w pkt 18. Przed przyjęciem nowego
    szkicu sprawdź wersję profilu i tożsamość usuniętej wizyty. Powtórz kontrolę
    przy zapisie i przerwij go, gdy właściwa kartoteka, wersja lub dostępność
    identyfikatora nie są potwierdzone. Nie przypisuj szkicu do innego pacjenta
    i nie przywracaj automatycznie zapisów z kosza.
28. **Lista leczenia otyłości w zapisie wizyty jest kopią dziennika.** Źródłem wpisów leczenia otyłości
    jest dziennik (notatki pacjenta; każda wersja wpisu zapisana raz). Lista `obesityTherapyPoints`
    w zapisie wizyty jest jego kopią dla list pacjentów. Kopia zmienia listę w zapisanej wizycie tylko
    z zapisem tej wizyty (pkt 1 i 12 obowiązują bez zmian), bez zachowania poprzedniej listy; śladem
    zmiany są wersje wpisów w dzienniku. Ślad nie jest pełny: DocPro zmienia listę także bez wpisu
    w dzienniku (R-13), a notatkę wersji można usunąć poza dziennikiem (R-15). Dotyczy tylko tej listy,
    do etapu 9 planu (decyzja właściciela z 2026-12-15, DO1 w `docs/OTYLOSC_DO_KARTY_PLAN.md`; R-14).
29. **Leczenie otyłości w Karcie (2026-12-16).** Właściciel przyjął decyzje DO2–DO4, DO11 i DO16 planu
    `docs/OTYLOSC_DO_KARTY_PLAN.md`. Włączenie, Zakończenie, zmiana leku i pierwszy wpis cyklu powstają tylko w otwartej
    wizycie, nowej albo najpóźniej zapisanej, i od razu ją zapisują. Od razu zapisują ją też poprawka zmieniająca
    przebieg, usunięcie zdarzenia przebiegu, cofnięcie tego usunięcia i unieważnienie (DO16), żeby listy pacjentów były
    aktualne od razu. Poza wizytą wolno dodać tylko Kontynuację z masą od pacjenta (źródło „Pacjent”), także ze zmianą
    dawki tego samego leku, oraz ją poprawić, usunąć i cofnąć usunięcie. Poza wizytą działa też wybór jednej z dwóch
    równoległych wersji wpisu, także gdy przywraca unieważniony wpis (DO2 f). To zapisane wyjątki od pkt 1 (R-11).
    Zgłoszenie odstawienia albo zmiany leku bez wizyty w gabinecie wpisuje się w rozpoczętej wizycie bez pomiarów. Wpis
    z otwartej wizyty dostaje jej oznaczenie (nie dotyczy Kontynuacji ze źródłem „Pacjent”), a Kosz wizyty nie usuwa
    wpisu ani zapisanego w tej wizycie unieważnienia. Zdarzenie przebiegu z wcześniejszej wizyty unieważnia się z
    przyczyną; dodane w bieżącej wizycie można usunąć i cofnąć usunięcie, a ślad zostaje na liście usuniętych wpisów
    (R-12). Od etapu 8a monitor w DocPro tylko pokazuje dane (R-13). Od etapu 1, gdy notatkę wersji wpisu usunięto poza
    dziennikiem, liczy się poprzednia zachowana wersja, a ocena wg ChPL jest wstrzymana na tych samych zasadach co
    przy dwóch wersjach wpisu (DO14 e z tego samego dnia; R-15). Pytanie prawne z § 5 pozostaje otwarte.
30. **Uzupełnienie daty urodzenia z wizyty (decyzja właściciela z 2026-12-16).**
    Zapis wizyty uzupełnia pustą datę urodzenia w kartotece datą wpisaną podczas wizyty.
    Kolejne nowe wizyty korzystają z tej daty. Pozostałe dane kartoteki, jej wcześniejsze
    rewizje i inne wizyty pozostają bez zmian. Korektę istniejącej daty wykonuje się
    przez „Edytuj pacjenta”.
31. **Synchronizacja dwóch urządzeń (2026-12-16).** Jeśli w trakcie pobierania
    drugie urządzenie opublikuje nowszą pełną kopię, można jeden raz ponowić odczyt
    przed scaleniem. Najpierw potwierdź nową wersję dla tego samego konta i sesji.
    Przerwij pobieranie przy niezgodności danych lub zmianie konta. Nie powtarzaj
    zapisu ani scalania.
32. **Siatka wzrostu przy zapisie (2026-12-17).** Gdy wybrane źródło różni się
    od źródła w rozpoznanym zapisie wejść obliczenia, odśwież wynik w formularzu
    tej samej osoby i wizyty. Jeżeli nie można potwierdzić zgodności, wstrzymaj
    zapis. Nie utożsamiaj źródła wybranego z siatką zastępczą dla danego wieku.
    Przy pierwszym zapisie nowej wizyty sprawdź też, czy ochrona historii nie
    podmieniła bieżących obliczeń na obliczenia dla innej siatki lub pomiaru.
    Odczyt dawnej wizyty nie zmienia jej treści ani wersji w sejfie.

33. **Pomiary historyczne w PRO (decyzja właściciela z 2026-12-17).**
    Podstawowe obliczenia wzrostowe są dostępne wyłącznie w Free. Formularz,
    zapisy i obliczenia PRO korzystają z własnej historii pomiarów. Wariant
    z ikoną kalendarza przy wieku pozwala podać opcjonalny dzień badania.
    Trwały identyfikator pomiaru działa też bez daty. Poprawne wpisy, w tym
    rozpoznane kopie techniczne, nie wymagają potwierdzania przez lekarza.
    Kopią jest też zgodna para, jedyna w swoim miesiącu wieku w obu tabelach,
    także gdy dzień badania ma tylko PRO (P-ZGODNA-KOPIA, decyzje z 2026-12-24).
    Reguły identyfikacji opisuje P-PRO-HISTORY w ALGORITHMS.md. Dawne zapisy o niepewnym
    powiązaniu wymagają decyzji w otwartej wizycie. Przechowuj zaszyfrowany
    oryginał i zapis decyzji razem z wersją, identyfikatorem konta i czasem
    systemowym. Porównanie ani odroczenie decyzji nie zmieniają kartoteki.
    Wiek kostny, który ma tylko dawny zapis, trafia do pomiaru PRO wyłącznie
    po decyzji lekarza (P-WIEK-KOSTNY-ZAPIS).
    Zakres tej ochrony obejmuje przejście ze starszego formatu historii.
    Pozostałe ograniczenia R-04, R-06 i R-14 mają nadal zastosowanie.

34. **Porównanie i tempo wzrastania (18.12.2026).** Wybór wcześniejszego
    pomiaru w PRO jest lokalnym stanem widoku. Nie zapisuj go w kartotece,
    kopii, synchronizacji ani jako korekty. Po zmianie osoby lub wizyty
    usuń wybór, po zmianie źródła ponownie sprawdź tożsamość obu pomiarów.
    Oddziel dzień badania od daty wizyty i czasu systemowego. Przenoś
    potwierdzony dzień i identyfikator przy jawnym wykorzystaniu pomiaru
    do leczenia GH. Sam wiek i zgodność wartości nie potwierdzają wspólnej
    tożsamości. Nie dopisuj dnia do dawnych obserwacji na podstawie wieku.
    Pochodne wyniki i nowe wydruki mogą zmienić się po korekcie dnia.
    Zachowaj oryginalne dokumenty. Reguły określa P-TEMPO-DATY w ALGORITHMS.md.

35. **Przypięcie wyniku a zamknięcie badania (17.12.2026).** Właściciel zaakceptował
    automatyczne zaznaczenie zamknięcia tylko przy rozpoznanym badaniu zgodnym
    z zapisywanym wynikiem. W innych przypadkach zamknięcie wymaga wyboru lekarza.
    Zmiana tytułu, badania lub terminu po wyświetleniu wpisu wymaga ponownego
    sprawdzenia. Sam wynik zachowuje własny zapis.

36. **Raport po wizycie (19.12.2026).** Właściciel zaakceptował przywrócenie
    w nagłówku informacji o zmianie pozycji wzrostu na siatce w obu kierunkach
    według dotychczasowych reguł T2 i T3. Ponowne wygenerowanie raportu może
    zmienić jego treść. Zachowaj wcześniejsze dokumenty i zapisane pomiary.

37. **Sesja w panelach (19.12.2026).** Właściciel zaakceptował objęcie
    wylogowaniem również paneli, które jeszcze się otwierają. Zakończenie
    poprzedniego logowania ma pozostawić bieżące konto i jego stan roboczy
    bez zmian. Zachowaj zasady bezczynności, historię pacjentów i treść EDM.

38. **Wspólny pomiar PRO (20.12.2026).** Właściciel zaakceptował korektę
    w obu kierunkach między „Wzrastaniem” i „Szacowanym spożyciem energii”.
    Aktualizuj lub usuwaj razem tylko potwierdzone kopie z tej samej wizyty.
    Zachowaj dzień oraz pochodzenie obserwacji. Rozbieżne dane tego samego
    pomiaru wymagają sprawdzenia przed zapisem. Nie łącz niezależnych wpisów
    na podstawie ich wartości. Nadal obowiązują pkt 33 i P-PRO-HISTORY.
    **Pierwszy wyjątek (K13, decyzja właściciela z 2026-12-22).** „Zastosuj dane”
    w oknie „Zaawansowane obliczenia wzrostowe” Gabinetu łączy poprawiany albo
    usuwany wiersz z jego kopią w „Szacowanym spożyciu energii” bez
    identyfikatora. Warunki obowiązują razem. Lekarz widzi przed kliknięciem,
    że zmiana obejmie historię pomiarów. Każda strona ma dokładnie jeden taki
    pomiar. Żaden identyfikator ani dzień temu nie przeczy. Tak samo działają
    „Edytuj” i „Usuń pomiar” w Historii Karty pacjenta (decyzja właściciela
    z 2026-12-22). Obejmują też wiersz własnego pomiaru najnowszej wizyty, który
    formularz zapisuje w spożyciu bez identyfikatora. Karta nie nadaje kopii
    identyfikatora i usuwa wynik kcal/d policzony z dawnej masy. Gdy kopia nie
    jest pewna, spożycie zostaje bez zmian, a okno mówi o tym lekarzowi.
    Ta sama zasada obowiązuje przy „Przyjmij dane z bazy” podczas zapisu wizyty
    (decyzja właściciela z 2026-12-23): kopia przyjętego pomiaru zmienia się razem
    z nim w tej samej wizycie, a gdy nie jest pewna, zostaje bez zmian. Wcześniej
    zapisanych wizyt nie poprawiaj (P-PARA-POMIARU w ALGORITHMS.md).
    Odczytu, synchronizacji ani otwarcia nowej wizyty wyjątek nie obejmuje.
    Drugi wyjątek dotyczy okna „Szacowane spożycie energii” (decyzja właściciela
    z 2026-12-24, P-SPOZYCIE-OKNO w ALGORITHMS.md). Lekarz wpisuje w nim pomiar,
    którego okno nie pokazało. We „Wzrastaniu” tej samej wizyty jest już pomiar
    z tym samym wiekiem w miesiącach, wzrostem i masą. Zostaje wtedy jeden.
    Masa wpisana do samego wzrostu go uzupełnia. Różne wartości zostają osobnymi
    pomiarami. Nie dotyczy to punktów GH.
    Granica: dotyczy to tylko pomiarów, które pojawiają się w tabeli spożycia przy
    tym dodaniu, czyli nowego pacjenta. Gdy wizyta ma już wczytaną historię
    spożycia (także pustą), ten sam pomiar dodany przyciskiem zostaje dwa razy,
    a wpisany w pusty wiersz okna nie podwaja się i nie łączy wierszy
    (P-SPOZYCIE-PUSTY-WIERSZ). Zmieni to osobna,
    przyjęta zmiana: okno od razu pokaże pomiary z „Wzrastania”.
    Szczegóły są w sekcjach „K13” i „K13 w Karcie pacjenta” przy P-PRO-HISTORY
    w ALGORITHMS.md. Różnicę kopii w wizycie osoby dorosłej opisuje
    pkt 40.

39. **Dziennik leczenia otyłości porządkuje się sam (22.12.2026).** Właściciel zrezygnował z raportu stanu danych
    i z pytań do użytkownika: „tak, zrób to automatycznie, bez raportu” (zmiana DO14 a–c w
    `docs/OTYLOSC_DO_KARTY_PLAN.md`). Porządek działa przy odczycie: żadna notatka nie jest zmieniana ani usuwana,
    więc nie jest to nowa droga zmiany danych (pkt 1, 6 i 7). Powtórki wpisu rozpoznaje się tylko po pochodzeniu
    zapisanym w identyfikatorze, nigdy po podobnych wartościach (pkt 38); parę niepewną zostaw jako dwa wpisy.
    Lekarza pytaj wyłącznie wtedy, gdy ten sam wpis ma dwie różne treści („Wybierz wersję”). Poprawka punktu znanego
    tylko z listy w zapisie wizyty zapisuje w notatce jego poprzednią treść (pkt 6). Gdy zapis wizyty zna wersję
    wpisu, której na urządzeniu nie ma, liczy się wersja, która jest, a ocena wg ChPL czeka na tych samych zasadach
    co przy dwóch wersjach wpisu, aż brakująca wersja dotrze albo lekarz sprawdzi wpis i go zapisze (pkt 29, DO14 e).
    Sam zapis wizyty tego nie kończy, a o wersji, która oceny nie zmienia, mówi tylko dopisek przy wpisie. Parę
    niepewną pokaż dopiskiem „Możliwa powtórka wpisu z …”; usuwa ją lekarz, zwykłym „Usuń”. Zmiana lekarza nie może
    przepaść bez słowa ani trafić w inny wiersz niż ten na ekranie: gdy zapis się nie udał, zostaje na liście i jest
    ponawiana, a gdy lista była starsza niż dziennik, nic się nie zapisuje i lekarz widzi aktualną listę (R-13).

40. **Pomiary z dzieciństwa w wizycie osoby dorosłej (22.12.2026).** Właściciel
    zaakceptował, że kolejny zapis i korekta tej samej wizyty PRO zachowują
    pomiary, których formularz osoby dorosłej nie pokazuje, ze wszystkimi polami.
    Nie dopisuj do nich wyników, tempa, prognoz ani odcisku obliczeń. Nie przenoś
    ich do innego pacjenta ani konta, ani między Free i PRO. Do nowej wizyty tego
    pacjenta trafiają tylko wiersze „Wzrastania”, z którymi formularz ją zaczął,
    tak jak u dziecka (P-SPOZYCIE-DOROSLY, decyzja właściciela z 22.12.2026). Usunięcie
    („×”) i poprawka kopii w „Szacowanym spożyciu energii” obejmują też zachowany
    pomiar, gdy łączy je jednoznaczny identyfikator. Brak pomiaru w formularzu nie
    dowodzi, że usunął go lekarz. Wyjątek od pkt 38: różnica między kopiami, która
    jest już w zapisie, nie wstrzymuje zapisu wizyty osoby dorosłej, także
    pierwszego zapisu nowej wizyty, bo formularz jej nie pokazuje. Obie wartości
    zostają. Nowa poprawka i „×” przed pierwszym zapisem nowej wizyty obejmują obie
    kopie, tak jak u dziecka (ta sama decyzja). Gdy formularz nie ma pomiaru we
    „Wzrastaniu”, a ma go zapis w sejfie, poprawka nadal wstrzymuje zapis.
    Poprzednia treść wizyty nadal nie jest przechowywana (R-14).
    Przykład fikcyjny. Wizyta w wieku 18 lat i 6 miesięcy ma pomiar z 10 lat:
    141 cm, 33 kg i wiek kostny 9,5 roku. Po korekcie masy z 58 na 61 kg ten
    pomiar zostaje bez zmian. Poza tym obowiązują pkt 33 i 38 oraz P-PRO-HISTORY.

41. **Zmiana planu lub konta w otwartej karcie przeglądarki (22.12.2026).**
    Właściciel zdecydował, że niezapisane dane z innego planu lub sprzed
    zalogowania zostają odizolowane. Dotyczy to zakupu PRO, wygaśnięcia PRO
    i przejścia z trybu gościa na konto. Nie przenoś, nie zapisuj i nie
    przypisuj takich danych do karty, wizyty ani konta. Lekarz może tylko je
    odrzucić albo anulować czynność. Odrzucenie nie zmienia zapisanej
    dokumentacji. Nie proponuj odrzucenia, gdy plan jest dopiero potwierdzany.
    Decyzja o konflikcie pozostaje niegotowa do zapisu (`ready:false`), a okno
    opiera się na osobnym polu `planConflict`. Po otwarciu strony aplikacja sama
    pyta o niezapisany szkic: „Odrzuć szkic” albo „Zostaw”. „Zostaw” zachowuje
    szkic do wylogowania lub zamknięcia tej karty przeglądarki. Nie zapisuj wtedy
    nowych danych i nie dopisuj ich do szkicu. Nie podawaj, czyj to szkic ani co
    zawiera. Odrzucenie czyści też inne kalkulatory, więc uprzedź o tym, także
    gdy ich panele nie są otwarte, a dane czekają w pamięci tej karty
    przeglądarki. Danym kalkulatora bez oznaczenia planu nie przypisuj planu.
    Szkic gościa nie jest szkicem konta Free. Blokada bez żadnych danych
    znika sama przed pierwszym wpisem. Gdy nie da się ocenić, czy są dane, blokada
    zostaje. Nadal obowiązują pkt 33, 34 i 38 oraz P-PRO-HISTORY.
42. **Wiek i dzień pomiaru zmienione w innym oknie (23.12.2026).** Decyzje
    właściciela z 2026-12-22 i 2026-12-23. Okno „Ktoś inny zmienił ten rekord po
    wczytaniu danych” pyta także wtedy, gdy gdzie indziej zmieniono tylko wiek
    albo dzień pomiaru, a w PRO także wzrost lub masę pomiaru z ostatniej wizyty.
    Pokazuje obie wersje z dniem. Wstęp nazywa inne okno, inne urządzenie
    i synchronizację. Pytaj wyłącznie, gdy zapis cofnąłby taką zmianę. Własna
    zmiana lekarza, wiek policzony na nowo z daty urodzenia i punkt GH nie dają
    pytania (wyjątek: pkt 47). Dzień dopisany do pomiaru bez dnia zachowaj bez pytania. „Przyjmij
    dane z bazy” bierze tylko to, co zmieniono gdzie indziej: własna poprawka masy
    zostaje przy przyjęciu cudzego dnia, także razem z cudzym wzrostem, a okno
    pokazuje pomiar, który zostanie zapisany. Wartości z dwóch wersji łącz tylko
    wtedy, gdy to na pewno jeden pomiar: ten sam klucz nie wystarcza, bo miesiąc
    usuniętego albo przesuniętego pomiaru może zająć inny. Gdy pomiar ma w rekordzie
    nowy identyfikator albo wiek, każda wartość zmieniona gdzie indziej ma zostać
    po przyjęciu: jeśli połączony pomiar jej nie zawiera, zostaw oba pomiary
    i nazwij drugi dopisanym. Kopia w „Szacowanym
    spożyciu energii” idzie za nim według pkt 38, razem z identyfikatorem.
    Wiek i dzień wcześniejszej wizyty zapisanej przed otwarciem formularza nie
    dają pytania. Pomiar, któremu poprawka nadała identyfikator, łącz z dawnym
    tylko wtedy, gdy możliwa jest dokładnie jedna para. Przy dwóch pomiarach
    o jednej tożsamości nie porównuj wieku ani dnia i żadnego nie zastępuj. Różne
    wartości tego samego pomiaru poprawione w dwóch oknach opisuje pkt 47.
    Zapis wizyty, której formularza nie widać (wyniki z „Jednostek
    lab.”, „Zapisz zmiany” z menu nad innym narzędziem, wpis do wizyty z okna
    przypomnień albo z Karty otwartej lupą), nigdy nie otwiera pytania i niczego nie
    przyjmuje bez pytania: nie zapisuje nic i zostawia wpisane dane do zapisania
    po decyzji lekarza w wizycie. Powód podają „Jednostki lab.” i okno wpisu,
    a menu tylko odsyła do otwartej wizyty. Nad oknem leżącym na stronie
    formularza (notatka, leczenie, zmiana pacjenta, zamykanie karty) pytanie
    otwiera się jako okno modalne. Limit czasu zapisu nie obejmuje czasu na
    odpowiedź. Po niej aplikacja wykonuje wybraną czynność tylko wtedy, gdy
    formularz nie ma nic niezapisanego.
    Reguła: P-BRAMA-WIEK-DZIEN w ALGORITHMS.md.
43. **Takie same pomiary przy łączeniu kart w PRO (24.12.2026).** Decyzje
    właściciela: „Sztuka za sztukę”, „Tak, łącz takie same” i „Łącz też takie kopie”.
    To wyjątek od pkt 34 i 38, tylko dla dawnych pomiarów, które nie dostały
    identyfikatora przy wpisaniu.
    Przy łączeniu dwóch kart jednej osoby jeden taki pomiar łączy się z najwyżej
    jednym takim samym z drugiej karty. Identyfikator nadany w „Sprawdź pomiary” albo przy
    odczycie zgodnej kopii znaczy tyle, co jego brak. Dawny pomiar łączy się też
    z taką samą kopią wpisaną ponownie lub poprawioną i przejmuje jej identyfikator.
    Dwa różne identyfikatory nadane przy wpisaniu lub poprawce to nadal dwa pomiary.
    Punkt leczenia GH, historia spożycia i bieżący pomiar muszą po połączeniu wskazywać
    pomiar, który został, także przy zapisie na wersji zmienionej w międzyczasie. Dzień badania, wiek kostny albo komentarz
    może mieć tylko jedna strona i wtedy zostaje. Przy różnicy wartości, dwóch różnych dniach, wiekach kostnych albo
    komentarzach zostaw oba. Zapis z formularza otwartego przed scaleniem nie może usunąć wieku kostnego,
    komentarza ani pomiaru ze wspólnej karty. Dawne wersje obu kart zostają
    bez zmian. Kart połączonych przed tą zmianą nie poprawiaj.
    Reguła: P-LACZENIE-POMIAROW w ALGORITHMS.md.

44. **Odświeżenie strony przy niezapisanym wpisie (24.12.2026).** Decyzja
    właściciela. Odświeżenie niczego nie rozstrzyga i nie ukrywa wpisu.
    Gdy po otwarciu nowej wizyty poprawiono wizytę źródłową, przywróć nową
    wizytę z pierwotną wersją jako podstawą. O zmienione pomiary zapyta zapis
    (pkt 42). Nigdy nie podstawiaj bieżącej wersji: zapis cofnąłby wtedy cudzą
    zmianę bez pytania. To samo grozi, gdy inna strona podmieniła już wczytane
    dane na nową wersję albo na inną wizytę: wtedy też nie wznawiaj zapisu, nawet
    gdy sama wizyta źródłowa się nie zmieniła. Bez pewnej podstawy oraz
    przy korekcie zmienionej wizyty, zmianie kartoteki i wizycie już zapisanej lub
    usuniętej do kosza nie wznawiaj zapisu. Pokaż wtedy formularz z wpisem i powód,
    także po kolejnym odświeżeniu. Komunikat nie może twierdzić, że są niezapisane
    wpisy, gdy tego nie sprawdzono: lekarz mógłby wpisać zapisaną wizytę drugi raz.
    Nadal obowiązują pkt 14, 17, 18 i 19.
    Reguła: P-WIZYTA-F5-DWA-OKNA w ALGORITHMS.md.
45. **Korekta wieku kostnego w Historii (23.12.2026, decyzje właściciela a)–k)
    w ALGORITHMS.md; szczegóły l)–u) przyjęte 24.12.2026).** W wersji PRO
    „Edytuj” w Historii Karty pacjenta może zmienić albo usunąć także wiek kostny
    pomiaru, na zasadach z pkt 26. Wiek kostny punktu
    leczenia GH poprawia się przy punkcie (pkt 1 i 2). Wynik „ostatni znany”
    w karcie jest kopią pomiaru: po korekcie, „Usuń pomiar” albo „Przyjmij dane
    z bazy” zmienia się albo znika razem z nim. Dawną wartość bez daty badania
    aplikacja przypisuje przy odczycie do pierwszego pomiaru z tą liczbą, a gdy
    nie stoi przy żadnym, do wizyty, w której ją zapisano (decyzja k). To
    założenie, więc oznaczaj je („daty badania nie zapisano”) i nie zapisuj go do
    karty jako potwierdzonej daty. Kopii tej liczby nie zamieniaj w badania. Inny
    pomiar wskazuje lekarz przyciskiem „To badanie jest z tego pomiaru” albo
    wpisując wynik przy pomiarze; poprawka wieku albo daty pomiaru nie jest
    potwierdzeniem. Dawna liczba, którą ma tylko bieżąca wizyta, jest zastępowana
    nowym wynikiem jak każda inna wartość pola. Okno „+ Nowy pomiar” i „Scal
    pacjentów” zachowują wiek, przy którym oznaczono wynik, i nie przypisują go
    nowej wizycie. „Scal pacjentów” dopisuje do historii karty docelowej pomiar
    ostatniej wizyty karty źródłowej, a pomiar, który ta karta już ma, tylko uzupełnia;
    różnych wartości nie nadpisuje. Sama wizyta zostaje w karcie bez zmian. Zapis tej wiedzy to pole `undated`
    w `advanced.boneAgeContext` (wartość, miesiąc zapisu, spis pomiarów z tą
    liczbą, pierwszy z nich i pomiary wskazane). Pole jest dodatkowe:
    starsze zapisy go nie mają i nadal się czytają, nowa wersja go nie usuwa. Odczyt
    ani ostrzeżenie o dwóch różnych wartościach nie zmieniają zapisu; o wartości
    rozstrzyga lekarz. Poprzednia treść wizyty nadal nie jest przechowywana (R-14).
    Reguła: P-WIEK-KOSTNY-ODCZYT w ALGORITHMS.md.
46. **Poprawka poprzedniej wizyty z innego urządzenia (28.12.2026,
    P-GH-KOREKTA-WIZYTY).** Poprawka wzrostu, masy albo wieku zapisana w wizycie,
    z której otwarto następną, nie może zniknąć bez pytania, także gdy pomiar
    pokazuje tylko punkt leczenia GH. Zapis następnej wizyty podaje obie wartości
    i wybiera lekarz. Punktu leczenia GH ani poprzedniej wizyty ten wybór nie zmienia.
47. **Tylko PRO: ten sam pomiar poprawiony w dwóch oknach (24.12.2026).**
    Decyzja właściciela z 2026-12-24. Gdy zapis zastąpiłby wzrost, masę, wiek
    albo dzień zmieniony gdzie indziej, zapytaj, zanim zapiszesz, także wtedy,
    gdy ten sam pomiar poprawiono w formularzu. Dotyczy to też pomiaru
    z ostatniej wizyty. Okno pokazuje wartość z bazy, wartość z formularza
    i pomiar, który zostanie po każdym przycisku. „Przyjmij dane z bazy” bierze
    tylko wartość zmienioną gdzie indziej, a pozostałe poprawki lekarza zostają.
    Bez pewności, że to ten sam pomiar, żadnego nie zastępuj: zostaw oba i nazwij
    pomiar z bazy dopisanym. Bez odpowiedzi lekarza zostaw wartość, którą wpisał,
    a przy dawnym pomiarze bez wspólnego identyfikatora zostaw oba i nie łącz ich
    wartości. O dzień dopisany gdzie indziej zapytaj, gdy tutaj zmieniono wiek.
    Nowy wpis z tego samego miesiąca nie jest poprawką dawnego pomiaru bez
    identyfikatora. Dawnemu pomiarowi nadaj przy poprawce identyfikator
    `m-earlier-…`, a nowemu `m-…` (P-POMIAR-NOWY-W-MIESIACU, 31.12.2026).
    Nie pytaj o tę samą wartość, o różnicę w zapisie lub zaokrągleniu,
    o wiek policzony na nowo z daty urodzenia, o punkt GH ani o samą kopię
    w „Szacowanym spożyciu energii”. Poprzednia wartość zostaje w historii
    wersji. Zapis bez widocznego formularza działa według pkt 42. Wiek kostny
    poprawiony inaczej w obu oknach działa tak samo (30.12.2026). Sam jego brak
    w innej wizycie nie dowodzi, że ktoś go usunął: wtedy nie pytaj. O pomiarze
    usuniętym w drugim oknie mówi pkt 48.
    **Free bez zmian** (decyzja właściciela z 2026-12-28: „na koncie free nie
    będzie żadnej synchronizacji ani żadnej ochrony niczego”): nie dokładaj tam
    pytań z tego punktu ani nie usuwaj tego, co Free miało wcześniej.
    Reguła: P-BRAMA-DWA-OKNA w ALGORITHMS.md.
48. **Ślad usunięcia pomiaru (29.12.2026, P-SLAD-USUNIECIA).** Usunięcie pomiaru
    zapisuje w rekordzie `removedMeasurements`: identyfikator, miesiąc, wzrost,
    masę, dzień i licznik (nieparzysty: usunięty, parzysty: wrócił). Brak pomiaru bez śladu nie jest dowodem
    usunięcia. Pole jest dodatkowe: starsze zapisy go nie mają i nadal się czytają.
    O usunięciu z zapisywanej wizyty rozstrzyga lekarz. Poprzednie wizyty bez zmian.
49. **Punkt leczenia GH z innego urządzenia (29.12.2026, P-GH-PUNKT-DWA-URZADZENIA).** Dawka zmieniona albo punkt
    dodany gdzie indziej nie znika z nowej wizyty bez wiedzy lekarza: wersję wybiera on w oknie przed zapisem.
    Format zapisu i poprzednie wizyty bez zmian. Tak samo punkty leczenia otyłości (poza dziennikiem, który ma
    własne wersje) i bisfosfonianem (P-PUNKTY-LECZENIA-DWA-URZADZENIA).

51. **Odzyskanie pomiarów z wcześniejszej wizyty (23.12.2026).** Właściciel przyjął okno i zasady. Wyjątek od pkt 40:
    pomiary z tabeli „Wzrastanie” wcześniejszej wizyty tego samego pacjenta i konta PRO mogą trafić do najnowszej
    wizyty osoby dorosłej tylko po decyzji lekarza w oknie „Pomiary z wcześniejszej wizyty”. Pokaż dzień lub wiek,
    wzrost, masę, wiek kostny i wizytę źródłową; pozwól wybrać pojedyncze. Nie zapisuj niczego przy odczycie, otwarciu,
    synchronizacji ani starcie. Nie usuwaj i nie nadpisuj istniejących pomiarów. Różne wartości pokaż, nie wybieraj;
    dotyczy to także punktu leczenia GH i kopii w „Szacowanym spożyciu energii”. Nie twierdź, że brak pomiaru to błąd:
    usunięcie i poprawka nie zostawiają śladu. Zaznacz od razu tylko pomiar, przy którym nic na nie nie wskazuje.
    Zapisz autora, czas, visitId, snapshotId, rewizję i skrót źródła oraz całą decyzję. Nie proponuj ponownie
    pomiarów, o których lekarz zdecydował, także gdy dodany pomiar usunie lub poprawi dopiero w następnej wizycie;
    wyjątek to pomiary przez niego dodane, gdy ta albo następna wizyta znowu straciła całą tabelę. Z dwóch wartości
    tego samego pomiaru zapisz najwyżej jedną. Nie używaj jako źródła wizyty z kosza, historii Free ani kopii
    ze „Spożycia”. Odzyskany pomiar musi dać się potem poprawić i usunąć w Karcie razem z kopią. Listę czytaj przy
    każdym otwarciu karty; po blokadzie sejfu albo zmianie konta usuń ją z pamięci.
    Poza tym obowiązują pkt 6, 10, 33, 34 i 38 oraz P-PRO-HISTORY.
52. **Strategia żywieniowa w zapisie wizyty (30.12.2026, P-STRATEGIA-ZAPIS).** Zapis ma `plan.strategia` tylko, gdy strategię
    wybrał lekarz, i `plan.wzrostZakonczony: true` tylko przy zaznaczonym polu. Brak pola znaczy „nie wybrano” albo starszy
    zapis: pokaż wartość domyślną i nie dopisuj wyboru. Wcześniejszych wizyt nie uzupełniaj.
50. **„Wyloguj się” pyta o niezapisane zmiany (23.12.2026).**
    Właściciel zdecydował, że wylogowanie wybrane przez lekarza pyta
    o niezapisane zmiany, a automatyczna blokada po bezczynności nie pyta.
    W razie wątpliwości lepiej ostrzec niż zgubić wpis. „Zapisz i wyloguj się”
    wylogowuje dopiero po potwierdzonym zapisie, a gdy dane są tylko w tej sesji,
    po wysłaniu ich do chmury. Dotyczy to też zwykłego zapisu, na który okno
    czekało, a na koncie PRO także zapisu z dowolnego panelu, którego serwer jeszcze
    nie potwierdził (P-WYSLANIE-POTWIERDZONE). Pytanie nie może zablokować wylogowania ani zostawić danych pacjenta
    w pamięci przeglądarki. Nową drogę wylogowania wybieraną przez lekarza prowadź
    przez `VildaUnsavedGuard.signOut`, a wymuszoną wprost przez sejf.
    Zasada dla okien jest jedna: wylogowanie pyta wtedy, gdy zamknięcie okna
    pytałoby o niezapisane zmiany, a otwarcie bez zmian nie pyta. Nowe okno
    z własnym pytaniem daje na swoim elemencie funkcję `vildaUnsaved` z tych
    samych warunków. Okno bez niej musi być elementem `<dialog>` albo stać na
    liście `VildaChrome.editors`. Dodaj test w obu kierunkach.
    Szczegóły: P-WYLOGUJ-PYTANIE.

## 3. Reguły do brania pod uwagę

Skrót najważniejszych przepisów. „Rozporządzenie” to rozporządzenie MZ w sprawie rodzajów, zakresu i wzorów
dokumentacji medycznej oraz sposobu jej przetwarzania, tekst jednolity Dz.U. 2026 poz. 1391, ze zmianą
Dz.U. 2026 poz. 1573.

| Reguła | Podstawa |
|---|---|
| Wpis powstaje niezwłocznie po udzieleniu świadczenia, z zapewnieniem niezaprzeczalności i integralności danych. | rozporządzenie § 4 ust. 1 |
| Każdy wpis i każda zmiana mają oznaczenie osoby (imię, nazwisko, tytuł zawodowy, numer prawa wykonywania zawodu). | rozporządzenie § 4 ust. 2, § 10 pkt 3 |
| System chroni dokumentację przed zmianami poza udokumentowaną procedurą i zapisuje, kto, co i kiedy zmienił. | rozporządzenie § 1 ust. 6 pkt 1, 3 i 4 |
| Wpisu się nie usuwa. Błędny wpis oznacza się z przyczyną, datą i osobą (przepis wprost dla papieru). W standardzie Centrum e-Zdrowia korekta to nowa wersja, a dokument anulujący przechowuje się razem z anulowanym. | rozporządzenie § 4 ust. 6; PIK HL7 CDA 1.3.2 |
| Dokumentację wewnętrzną można podpisać wewnętrznym mechanizmem systemu. EDM wymaga jednego z podpisów z § 4 ust. 3. | rozporządzenie § 4 ust. 3 i 4; art. 2 pkt 6 ustawy o SIOZ |
| System zapewnia wydruk i eksport całości danych w sposób pozwalający odtworzyć je w innym systemie. | rozporządzenie § 1 ust. 6 pkt 7 i 8 |
| Dostęp mają tylko osoby uprawnione. Dokumentacja jest chroniona przed utratą, więc utrata klucza nie może oznaczać utraty dokumentacji. | rozporządzenie § 1 ust. 4–7 |
| Wpis z wizyty zawiera m.in. zalecone produkty lecznicze z dawkowaniem w ilości wydanej pacjentowi. | rozporządzenie § 38 ust. 4 pkt 5 |
| Dokumentację przechowuje się 20 lat od końca roku ostatniego wpisu, a dokumentację dziecka do ukończenia 2. roku życia 22 lata. Żądanie usunięcia danych nie usuwa dokumentacji. | art. 29 ust. 1 ustawy o prawach pacjenta; art. 17 ust. 3 RODO |
| Każda wizyta, także prywatna, jest zdarzeniem medycznym zgłaszanym do SIM w ciągu 2 dni. | art. 11 ustawy o SIOZ; rozporządzenie o zdarzeniach medycznych (Dz.U. 2025 poz. 866); FAQ Centrum e-Zdrowia |

## 4. Jak pracować

1. Przed zmianą w obszarach wymienionych na początku przeczytaj ten plik i listę rozbieżności.
2. W opisie PR dodaj krótką sekcję „Dokumentacja medyczna (EDM)”. Napisz, czy zmiana dotyka zapisu,
   poprawiania, usuwania, dat, przechowywania, eksportu albo udostępniania danych pacjenta, i w jaki sposób.
3. Nową różnicę z przepisami dopisz do listy rozbieżności jako kolejny numer R-xx. Rozbieżności usuniętej
   przez zmianę nie kasuj. Zmień jej status i podaj PR.
4. Nie poprawiaj rozbieżności przy okazji innej pracy. Każda wymaga osobnej decyzji właściciela i osobnego PR.
5. Nową decyzję właściciela w tej sprawie dopisz z datą w § 2.
6. Pytania prawnego nie rozstrzygaj sam. Dopisz je do § 5 i napisz o nim właścicielowi.

## 5. Kwestie otwarte (prawnik albo właściciel)

- Czyja jest dokumentacja programu lekowego, jeśli program prowadzi poradnia innego podmiotu z umową
  z NFZ (rozporządzenie § 51 ust. 2 i § 1 ust. 3). Na razie Vilda tej dokumentacji nie zastępuje.
- Forma działalności gabinetu: praktyka zawodowa (rozporządzenie § 51–53) czy podmiot leczniczy (§ 36–38).
- Czym jest „wewnętrzny mechanizm systemu teleinformatycznego” jako podpis (rozporządzenie § 4 ust. 4).
- Kiedy zapis staje się wpisem i jak długo można poprawiać szkic. Przepisy nie znają okna edycji.
- Zapis u niewłaściwego pacjenta: jak pogodzić zakaz usuwania z ochroną danych drugiej osoby.
- Przekazanie lokalnej, zaszyfrowanej dokumentacji do SIM przy zamknięciu praktyki (art. 30a ust. 8–9
  ustawy o prawach pacjenta, od 1.07.2026).
- Czy Vilda stanie się systemem EDM w rozumieniu rozporządzenia (UE) 2025/327 (EHDS), z terminami
  z 2029 i 2031 r.
- Leczenie otyłości: czy zapis masy przysłanej przez pacjenta albo rodzica i decyzja o kontynuacji leczenia
  bez wizyty w gabinecie wymagają wpisu jako porada z własną datą, czy mogą być wpisem poza wizytą; to samo
  pytanie dla zmiany dawki przy masie od pacjenta (DO2 b) i dla Zakończenia zgłoszonego zdalnie, gdyby miało
  być wpisem poza wizytą (DO2 c) (R-11; `docs/OTYLOSC_DO_KARTY_PLAN.md`, DO2). Dopisane 2026-12-15.
