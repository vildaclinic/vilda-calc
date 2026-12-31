# Architektura Vilda

Stan zweryfikowany dla bazowego commita `audyt` `4c36d8120018087d47cdba3f4aa153eb6c80c83b` z 22 lipca 2026 r. Zmiany obejmujące architekturę powinny aktualizować ten dokument oraz wskazany commit.

## Zakres repozytorium

`vilda-calc` jest publicznym repozytorium statycznej aplikacji wdrożeniowej i narzędzi jakości. Produkcja nie wymaga kompilacji w tym repozytorium: przeglądarka ładuje wersjonowane pliki HTML, CSS, JS, JSON i obrazy bezpośrednio.

Znaczna część JavaScriptu jest zminifikowanym artefaktem. Pełniejszy zestaw czytelnych źródeł, materiałów medycznych i kod usługi synchronizacji jest utrzymywany poza tym publicznym drzewem. Rozdział nie jest jednak kompletny: repozytorium nadal zawiera czytelne moduły, service workera oraz historyczne dokumenty wewnętrzne, m.in. dotyczące synchronizacji, PRO i wdrożeń. Ich przegląd i przeniesienie do przyszłego prywatnego repozytorium źródłowego pozostają długiem migracyjnym. Ostatnie wgranie plików zbudowanych poza GitHubem było 2026-07-29 (#22); od tego czasu zminifikowane artefakty zmieniano bezpośrednio w tym repozytorium, więc są jedynym aktualnym stanem kodu, a lokalne źródła (jeżeli istnieją) są nieaktualne. Ustalenia, czytelne łatki dla `ios26-ui.js` i inwentarz zmienionych artefaktów: `docs/ZRODLA_ARTEFAKTOW.md`.

## Widok całości

```mermaid
flowchart TD
    A["app.html — powłoka SPA-lite"] --> B["Strony funkcjonalne same-origin"]
    B --> C["Moduły domenowe i window.Vilda…"]
    C --> D["Adaptery stanu i lokalny vault"]
    D --> E["Opcjonalna zaszyfrowana synchronizacja"]
    B --> F["Service worker i cache PWA"]
```

Powłoka nie zamienia stron w jeden bundle. Poszczególne strony zachowują własne punkty wejścia i mogą działać samodzielnie, a `app.html` osadza je w ramach wspólnej nawigacji.

## Trwała tożsamość wizyt (2026-11-14)

Baza tej zmiany: `40d742d38f4d2924d3ba85a50d746790d0de6644`. Szyfrowane `payload.visit` rozdziela wizytę od jej technicznych wersji. `vilda_visit_context.js` prowadzi kontekst formularza, `vilda_vault.js` utrwala tożsamość i udostępnia `getPatientVisits`, a retencja chroni pełny zapis każdej wizyty. `vilda_visit_history_ui.js` i arkusz o tej samej nazwie dodają podgląd do Karty pacjenta. Szczegóły cyklu, danych dawnych i ograniczeń: [PATIENT_VISITS.md](PATIENT_VISITS.md).

## Punkty wejścia

| Plik | Rola |
|---|---|
| `app.html` | Powłoka aplikacji, nawigacja i osadzanie paneli |
| `index.html` | Wzrastanie, antropometria, energia i główne formularze |
| `docpro.html` | Karty profesjonalne, panele kliniczne i monitorowanie terapii |
| `kalkulator-klirens.html` | Równania nerkowe, klirens i wyniki laboratoryjne |
| `kalkulator-gh.html` | Kalkulator dawki GH / IGF-1 bez pacjenta (plan PRO); nie czyta danych pacjenta i niczego nie zapisuje |
| `homa-ir.html` | Kalkulator HOMA-IR |
| `steroidy.html` | Konwersje steroidów i moduł edukacyjny HPTA |
| `cukrzyca.html` | Moduł diabetologiczny |
| `terminarz.html` | Terminarz, wizyty i przypomnienia |
| `ustawienia.html` | Preferencje aplikacji i operacje użytkownika |

**Wejście na stronę główną (P-POWLOKA-DOMYSLNA, 2026-12-05, decyzja właściciela).** Świeże wejście w oknie głównym na adres katalogu albo `index.html` (bez zapytania i kotwicy) kończy w `app.html#/start`, jak aplikacja z ekranu początkowego (`start_url` w `manifest.json`). Decyzję podejmuje synchroniczny skrypt `data-vilda-shell-default` na początku `<head>` w `index.html` (`location.replace`, jeden dodatkowy dokument, bez wpisu w historii). Samodzielna strona główna zostaje: w ramce (panel Start), przy „Wstecz”/„Dalej” i przeładowaniu, offline, gdy stronę podał service worker sprzed tej zmiany, przy wyłączonej powłoce (`vilda-spa-shell-v1`), po wyborze w Ustawieniach (`vilda-start-shell-v1` = `off`; wtedy także „Start” w menu `vilda_chrome.js` i w docku `ios26-ui.js` prowadzi na samodzielną stronę) albo w tej karcie (`?standalone=1`), dla znanych robotów wyszukiwarek i podglądów linków (`User-Agent`, decyzja właściciela z 2026-12-07), pod automatem przeglądarki bez zgody testu i po nieudanym starcie powłoki w tej karcie (bezpiecznik zdejmowany przez `vilda_shell.js`). Inwariant 1 bez zmian: `index.html` nadal działa jako samodzielny dokument. Szczegóły: wpis P-POWLOKA-DOMYSLNA w `docs/clinical/ALGORITHMS.md`.

Trasy i osadzanie paneli definiuje przede wszystkim `vilda_shell.js`. Zmiana adresu albo nazwy strony wymaga sprawdzenia odwołań w shellu, nawigacji, service workerze, sitemapach i testach.

## Warstwy

### 1. Powłoka i wspólne komponenty

- `vilda_shell.js` — nawigacja i cykl życia paneli;
- `vilda_chrome.js` i `vilda_chrome.css` — wspólne menu i nagłówek;
- `vilda_init.js`, `vilda_deps.js`, `vilda_app_helpers.js` — inicjalizacja i współdzielone zależności;
- `sidebar.css`, `style.css`, `ios26-v2.css` — warstwa wyglądu.

Skrypty są globalne i zależne od kolejności ładowania. Publiczne obiekty `window.Vilda…` pełnią rolę kontraktów między modułami. Ich zmiana wymaga wyszukania wszystkich konsumentów oraz testu uruchomienia zarówno w shellu, jak i samodzielnie.

**Menu B4 (2026-11-02, makieta zaakceptowana przez właściciela).** Wspólne menu ma trzy strefy: stałe akcje „Zapisz dane” i „Dokumenty” u góry, przewijaną listę oraz stałą stopkę konta z ustawieniami i wylogowaniem. Desktopowy panel jest przypięty do okna pod nagłówkiem, niezależnie od długości dokumentu i stopki strony; jego element zewnętrzny nadal rezerwuje kolumnę siatki. Telefon i desktop jednokolumnowy używają dotychczasowej szuflady z animacją, bezpiecznymi krawędziami i obsługą fokusu. Mini-podsumowanie pozostaje w przewijanej części panelu.

Położenie panelu korzysta z rzeczywistej szerokości marginesu strony i wysokości nagłówka. Jeden zapis `setProperty()` przekazuje pomiary do dwóch zmiennych CSS, tylko po zmianie wartości; to uzasadniony pomiarem geometrii wpis w inwentarzu `style-elementow.json`. Stałe style pozostają w arkuszu. Przy nagłówku `sticky` mierzony jest stały inset, ponieważ `offsetTop` zmienia się przy przewijaniu.

„Gabinet” zawiera Bazę pacjentów, kompaktową Kartę bieżącego pacjenta, Terminarz i Notatnik. Notatnik jest dotychczasową biblioteką szablonów (`notatki.html`), a „Notatki” wewnątrz Karty pozostają dokumentacją konkretnego pacjenta. „Narzędzia kliniczne” udostępniają stronę główną, DocPro, Jednostki lab. i Wiedzę; Dawka GH / IGF-1, HOMA-IR, Klirens oraz Steroidy są w rozwijanej grupie „Pozostałe kalkulatory”. Przypomnienia zachowują skrót w nagłówku aplikacji.

Karta i „Zmień” korzystają z istniejących dróg nawigacji. Przeglądanie dokumentacji nie wczytuje formularza; robi to dopiero jawna akcja „Wczytaj tego pacjenta”. Przyciski zapisu i dokumentów zachowują identyfikatory oraz moduły źródłowe.

**Stałe menu pacjenta (P-STALE-MENU, 2026-12-14).** Właściciel zaakceptował uproszczoną makietę na komputer i telefon. „Zapisz zmiany” zachowuje dotychczasowe wypełnienie, kolor tekstu i krój pisma. Rezerwujemy miejsce na dane pacjenta, wizytę, stan zapisu i jednakowy układ trzech akcji. Na telefonie skrót w nagłówku uruchamia ten sam zapis. Przycisk pozostaje w stałym miejscu także w czasie ładowania. Aktualna możliwość zapisu jest sprawdzana przy każdej próbie.

Gotowy formularz Start lub DocPro może przed przejściem do narzędzia przygotować w pamięci dane jednej otwartej wizyty. Powłoka zachowuje odwołanie do tej operacji w bieżącej karcie przeglądarki. Na żądanie użytkownika sprawdza właściciela, panele i kontekst ponownie, po czym kieruje zapis do modułu wizyty. Osobne edytory zachowują własne akcje. „Dokumenty” mogą wrócić do potwierdzonego formularza, zanim otworzą dialog. W razie awarii „Wyczyść” pozwala otworzyć niezależny Start bez niszczenia bieżącego okna. [Szczegóły działania i weryfikacji](SIDEBAR_NAVIGATION_STABILITY.md).

**Baza pacjentów — wariant B (2026-11-04, makieta zaakceptowana przez właściciela).** `vilda_patients_list.js` i `vilda_patients_list.css` są czytelnym źródłem widoku bez etapu budowania. Lista ma jeden format wiersza, rok urodzenia/płeć i datę ostatniego zapisu; przy imiennikach zachowuje pełną datę urodzenia. Desktop od 992 px ma zakładkę Listy, a węższy widok — okno wyboru listy. Etykieta PRO w katalogu jest usunięta, lecz bramka dostępu i wszystkie reguły list (ręczne, medication, GH, obesity) pozostają w dotychczasowych API. Utworzenie/edycja korzysta z obecnego edytora AuthUI; nazwy i opisy są wstawiane jako tekst.

`Be` w AuthUI pozostaje adapterem sesji, odczytu nagłówków, rozróżniania duplikatów i migracji dawnych wpisów. Renderer udostępnia `root/read/destroy/mount`; odczyt stanu działa także po odpięciu widoku. Przed wymianą ekranu AuthUI zachowuje snapshot listy i usuwa jej listenery. Jawny powrót z kart oraz anulowanie dodawania przywracają listę, zapytanie, sortowanie i przewinięcie przez tę samą ścieżkę; pierwszeństwo zachowują powroty do Szukaj i do trasy powłoki. Odczyty asynchroniczne są unieważniane po zmianie widoku/sesji. Przeglądanie bazy nie wczytuje pacjenta do formularza i nie zmienia obliczeń, zapisu ani synchronizacji.

**Dokumenty pacjenta i równe karty (2026-10-27, wariant B zatwierdzony przez właściciela; baza `a83c87938621cfdeeb1de108878dfdb4e5de7131`).** Na stronie głównej i DocPro akcje opisu i raportów są dostępne w menu „Dokumenty pacjenta”, zamiast w stopce podsumowania lub porównania. `vilda_patient_documents.js` jest adapterem prezentacji: zachowuje natywne bramki trybu PRO/DocPro oraz dostępności danych, `VildaPatientNarrativeUI.copyCurrent()`, kolektor `patientReportGetPdfChoiceOptions()` i generator `generatePatientSelectedPdfPackage()`. Raport wzrastania z zaznaczalnym tekstem nadal powstaje jako osobny PDF przy wyborze razem z innymi raportami. Nie zmieniają się obliczenia, tekst opisu, formaty dokumentów ani zapis pacjenta.

`VildaPatientDocuments.getState()` i zdarzenie `vilda:patient-documents-state` synchronizują dostępność menu. Powłoka otwiera panel wyłącznie z aktywnej, gotowej ramki Start/DocPro. `open({opener, hostDocument, isCurrent})` umieszcza modal w dokumencie powłoki, zachowując funkcje i kontekst danych ramki; zmiana pacjenta, źródła, sesji lub trasy unieważnia żądanie. Panel zamyka się przed uruchomieniem natywnego generatora, aby jego wybór zakresu siatki i dostarczenie PDF pozostały dostępne. Na Start `VildaPatientReportLoader.ensure()` współdzieli jeden oczekiwany łańcuch dieta → raport, umożliwia ponowienie po błędzie sieci i zachowuje dotychczasowe uruchomienie przy pierwszej interakcji lub bezczynności. Na DocPro raport pozostaje ładowany statycznie.

`vilda_summary_layout.js`, ładowany przed zakładkami i panelem siatki, współdzieli pomiar zwiniętego formularza przez `VildaSummaryLayout.createFormGeometry()`. W rzeczywistym układzie dwóch kolumn wysokość prawej karty odpowiada formularzowi z uwzględnieniem przesunięcia przez pasek stanu. Długie podsumowanie przewija się wewnątrz `#currentSummaryContent`, z dostępem klawiaturą i wskazówką dalszych wyników. Układ jednej kolumny zachowuje naturalną wysokość. Rozwinięcie pokwitania nie powiększa bazowej wysokości podglądu; zmiana szerokości ponawia pomiar. Mechanizm nie zmienia kwalifikacji siatki ani osobnego przepływu porównania z poprzednim pomiarem. Jedno miejsce zapisu `setSize()` przekazuje zmierzoną geometrię do zmiennych CSS (ujęte w inwentarzu `style-elementow.json`); stałe stany wyglądu i widoczności korzystają z klas arkusza.

Powtórny pomiar tej samej geometrii nie zapisuje atrybutów ponownie. Natywne Przypomnienia obserwują `style` i `class` karty podsumowania; nawet usunięcie już nieobecnej klasy przez `classList.remove()` emituje mutację i wywołuje zbędne odświeżenie. Układ porównuje poprzedni stan przed zapisem, a końcową wysokość treści ustawia bez przejściowego rozszerzania i zwężania.

**Powrót do panelu (P-PANEL-POWROT, 2026-10-12).** Nieaktywny panel jest ukryty przez `display:none`, więc jego ponowne pokazanie uruchamia od nowa animacje CSS elementów, a powłoka odtwarza w nim sesję i wyniki są przeliczane. Żeby karty i przyciski nie wjeżdżały ponownie, `vilda_shell.js` przed pokazaniem wczytanego panelu dodaje do jego `<html>` klasę `vilda-panel-powrot` na 2 s: `style.css` startuje wtedy animacje wejścia (`.animate-in`, `._enter`, `._pop`, `._bounce`, `.lab-step`, jednorazowe impulsy) jako zakończone, a `app.js` nie odlicza liczb. Nowa klasa animacji wejścia powinna trafić do tej samej reguły w `style.css`.

**Przewinięcie panelu (P-PANEL-PRZEWINIECIE, 2026-10-12, decyzja właściciela).** Panel wraca tam, gdzie go zostawiono. Ten sam `display:none` zeruje przewinięcie dokumentu ramki, więc `vilda_shell.js` zapamiętuje przewinięcie okna panelu tuż przed ukryciem (`Pp_zapisz`) i odtwarza je zaraz po pokazaniu (`Pp_odtworz`, `behavior: 'instant'`), w tym samym zadaniu, przed pierwszą klatką. W `w()` odtworzenie stoi po klasie trasy powłoki, a przed odtworzeniem sesji (`Gp_p`): przebudowę treści nad oknem przeglądarka kompensuje wtedy sama (zakotwiczenie przewinięcia). Nie odtwarzamy przy nawigacji z celem (np. sekcja konta; cel ma pierwszeństwo) ani w nowym dokumencie ramki (przeładowanie). Kolejny kod, który przebudowuje treść panelu przy pokazaniu, powinien działać po `Pp_odtworz`, nie przed. Opis i pomiary: `docs/clinical/ALGORITHMS.md`, wpisy P-PANEL-POWROT i P-PANEL-PRZEWINIECIE.

**Odtworzenie stanu przy pokazaniu panelu (P-SPOZYCIE-POWROT, 2026-10-13).** `vildaPersistRestoreAll()` (`vilda_persist_runtime.js`) odtwarza pola i karty synchronicznie, a krok końcowy odkłada do kolejki w `setTimeout(0)`. Ten krok obejmuje import punktów GH, zdjęcie flag zawieszenia synchronizacji, parowanie wierszy zaawansowane↔spożycie (dorabia pusty wiersz historii karty spożycia), uzgodnienie historii wzrastania, przeliczenie i zaplanowanie zapisu. Powłoka przy każdym pokazaniu panelu (`Gp_p`) woła po odtworzeniu sesji `vildaPersistRestoreFinishNow()`. Ta funkcja wykonuje zaległe kroki od razu, więc pierwsza klatka pokazuje stan po nich. Każdy krok wykonuje się raz, a start strony i odświeżanie ukrytych paneli w tle (`It`) zostają przy timerze. Kolejny kod, który przy odtwarzaniu odkłada do następnego zadania pracę widoczną w panelu, powinien trafić do tej kolejki albo kończyć się w tym samym miejscu `Gp_p`. Inaczej przeglądarka namaluje stan pośredni. Opis i pomiary: wpis P-SPOZYCIE-POWROT w `docs/clinical/ALGORITHMS.md`.

**Klawiatura telefonu w panelu (P-KLAWIATURA, 2026-10-17, zgłoszenie właściciela).** Na telefonie powłoka ma dokładnie wysokość ekranu. `v()` w `vilda_shell.js` liczy panel od dolnej krawędzi nagłówka (`offsetTop` + wysokość), więc obejmuje też wcięcie `env(safe-area-inset-top)` na `body`. `vilda_shell.css` zdejmuje poniżej 992 px dolne odstępy `.desktop-layout` i `.main-content`, a dokument powłoki nie ma już czego przewijać. Przy aktywnym polu w panelu `v()` nadal nie skraca ramki: klawiatura iOS nie zmienia warstwy układu, a skrócenie ramki w trakcie pisania wysłałoby `resize` do wszystkich modułów strony. Widoczność pola zapewnia sama ramka. `vilda_klawiatura.js` (na razie tylko `index.html`) przewija okno ramki na `focusin`, zanim iOS przesunie całą powłokę. Po wysunięciu klawiatury (`resize` visualViewport powłoki) sprawdza pole jeszcze raz. Inna osadzana strona z polami nisko na ekranie (DocPro, klirens) dostaje to samo przez dołączenie modułu. Opis i pomiary: wpis P-KLAWIATURA w `docs/clinical/ALGORITHMS.md`.

Od P-KLAWIATURA-2 (2026-10-17) otwartą klawiaturę rozpoznaje się względem wysokości bazowej okna powłoki, nie bieżącego `innerHeight`. Wysokość bazowa to największa wysokość widziana przy tej szerokości; visualViewport podnosi ją tylko bez aktywnego pola. Robią tak `St()` w `vilda_shell.js` (`Kb_podstawa`), `vilda_klawiatura.js` (`nowaPodstawa`) i wcześniej `ios26-ui.js`. Nowy kod, który rozpoznaje klawiaturę, korzysta z tego samego wzorca.

**Wznowienie PWA na iPhonie w pionie (2026-12-16).** Po powrocie z tła panel może zostać przycięty do minimum 240 px. W symulacji ten sam efekt występuje, gdy dolna krawędź `visualViewport` wypada nad widocznym Dockiem. Przy każdym pomiarze `Sl_portraitHeight` w `vilda_shell.js` sprawdza wtedy, czy `innerHeight` i `documentElement.clientHeight` są zgodne i mieszczą Dock. Jeśli tak, powłoka korzysta z tej wysokości do obliczenia panelu i dolnej rezerwy w ramkach. Korekta dotyczy tylko zainstalowanej aplikacji na telefonie w pionie przy skali 1, bez edycji w ramce i powłoce. Testy odtwarzają zaniżony odczyt, także po zmianie zakładki i powrocie z poziomu. Rzeczywista wartość na urządzeniu w chwili zgłoszenia pozostaje nieznana.

**Telefon i obrót (P-MENU-OBROT, 2026-10-24).** `vilda_phone_landscape.js` oddziela trwałą kwalifikację telefonu (`html.vilda-phone`, dotyk, gruby wskaźnik i krótszy bok fizycznego ekranu do 540 px CSS) od poziomego układu (`html.vilda-phone-landscape`). Tryb wynika z szerokości zewnętrznego viewportu układu względem środka między krótkim i długim bokiem ekranu; fizyczna orientacja pozostaje rezerwą, gdy szerokość nie jest dostępna. Wysokość visualViewport i klawiatura nie przełączają trybu. Dzięki temu spóźnione `screen.orientation.change` nie pokazuje najpierw wąskich kolumn. Dokument powłoki jest właścicielem obu klas; przekazuje je także ukrytym i nowo wczytanym panelom, a strona samodzielna rozpoznaje układ sama. `VildaPhoneLandscape.isPhone()`, `isActive()` i `refresh()` dotyczą wyłącznie prezentacji, bez zapisu stanu pacjenta lub konta. Zmiana stanu emituje `vilda:phone-layout-changed` po uzgodnieniu ramek.

`vilda_phone_landscape.css`, ładowany na końcu `<head>` wspólnych stron, ogranicza poziomy nagłówek i Dock do 52 px. Pojedyncze naliczanie bocznego `safe-area` obowiązuje telefon w obu orientacjach: w powłoce nalicza je tylko host, w stronie samodzielnej jej `body`. Nie zależy od nadejścia fizycznego zdarzenia orientacji. Pozostają istniejące progi liczby kolumn formularza i pola dotykowe co najmniej 44 px. Moduł nie steruje widocznością Docka ani klawiaturą; nadal robią to `ios26-ui.js` i `vilda_shell.js`. Także przy szerokości telefonu od 992 px wysokość ramki wylicza mechanizm JS z ochroną aktywnej edycji, zamiast desktopowej reguły `100dvh`. Rzeczywisty obrót ustala nową bazę wysokości także przy aktywnym polu; późna geometria nagłówka lub insetów może skorygować panel względem tej bazy. Samo skrócenie visualViewport przez klawiaturę nadal nie skraca ramki.

Zatwierdzony wariant B menu jest prezentacją istniejącego DOM i wszystkich jego działań: bezpieczny panel o szerokości do 620 px w poziomie, dwie kolumny sekcji, kompaktowy blok konta, stałe zamknięcie i przewijana treść. W pionie sekcje wracają do jednej kolumny. `vilda_chrome.css` uwzględnia cztery bezpieczne krawędzie panelu; padding `body` nie chroni nakładki `position:fixed`. Obrót nie przebudowuje ani nie zamyka menu i nie zmienia jego kontraktu fokusu.

**Otwarcie menu (2026-11-02, zaakceptowany wolniejszy wariant).** Panel wjeżdża przez 560 ms, a tło przyciemnia się przez 440 ms. Animacje CSS uruchamiają się po zdjęciu `hidden`, nawet gdy klasa otwarcia zostaje dodana w tym samym zadaniu; wcześniejsza deklaracja `transition` pomijała wtedy stan początkowy. Początek ruchu uwzględnia boczny inset telefonu i odstęp panelu. `animation-fill-mode: backwards` pozostawia po wejściu zwykłe `transform:none`. Zamknięcie i przekazanie fokusu do wybranego modułu nadal są synchroniczne; szybkie ponowienie nie zostawia timera ani opóźnionego zamknięcia. `prefers-reduced-motion` wyłącza wejście. To osobny efekt od opisanego niżej pojawienia przy obrocie telefonu.

Etykiety i kontrolki menu oraz nagłówek, zakładki, filtry i przyciski Przypomnień mają lokalne `user-select:none`, aby kliknięcie nie stawiało na nich kursora tekstowego także przy nawigacji kursorem w przeglądarce. Nazwy konta i pacjenta oraz treść wpisów pozostają do kopiowania. Pola wejściowe, `textarea` i rzeczywiste edytory mają jawne `user-select:text`; reguły nie ukrywają kursora kolorem i nie zmieniają obramowania fokusu.

Próg `min-width: 541px` jest dopełnieniem istniejącej granicy telefonu 540 px: uruchamia poziome marginesy i reset kontenera bez naruszania pionowego odstępu nad formularzem. Nie zmienia progów liczby kolumn. Został ujęty w inwentarzu `tests/fixtures/breakpointy.json`.

Delikatne pojawienie trwa 120 ms i zmienia tylko przezroczystość treści albo otwartego menu, bez animacji szerokości, wysokości lub skali. Od P-OBROT-BLYSK uruchamia się wyłącznie przy wejściu telefonu w poziom, raz w dokumencie nadrzędnym, z pominięciem pierwszego ładowania i `prefers-reduced-motion`. Powrót do pionu anuluje trwające pojawienie i nie uruchamia kolejnego: treść pozostaje nieprzezroczysta także przy szybkim odwróceniu obrotu. Nagłówek nie jest celem animacji. Dock pozostaje pod wyłączną kontrolą istniejącego runtime klawiatury i nie dostaje animacji opacity. Powłoka uzgadnia pomiar nagłówka, panelu i Docka z rzeczywistą geometrią. Zasoby pozostają w precache SW; scenariusze `phone-rotation-menu-mobile` oraz `telefon-poziomo-offline` obejmują rozdzielone sygnały obrotu i zimny start. Automatyczna emulacja Chromium nie zastępuje oceny fizycznego Safari/PWA.

Moduł klawiatury:
- trzyma 40 px nad zmierzoną klawiaturą;
- przez 1,5 s po fokusie tylko podnosi pole, które coś zostawiło pod klawiaturą;
- przy przesuniętej powłoce nie opuszcza pola.

Dziennik diagnostyczny modułu włącza ten sam klucz `vilda-dockdiag` co diagnostykę docka.

**Przeliczenie w tle (P-WYNIKI-SPOKOJ, 2026-10-12).** `update()` bywa wołane bez zmiany danych: synchronizacja, sesja i odczyt źródeł pacjenta zamawiają je w tle, także gdy okno nie ma fokusu. Takie przeliczenie nie może poruszyć niczego, co widać. Dlatego `vilda_update_prep.js` przy gotowym BMI nie chowa `#results` na czas przeliczenia: schowanie i pokazanie w jednym zadaniu restartuje wszystkie animacje CSS w poddrzewie. `app.js` nie nadaje wjazdu, błysku ani odliczania kafelkowi `.result-box`, który zastępuje kafelek o tym samym `id` z tą samą treścią i klasami. Zapętlone pulsowanie ostrzeżeń (`applyPulse`) liczy fazę od zegara dokumentu, więc odtworzony pierścień nie zaczyna od zera. Nowy kod, który przebudowuje wyniki, nie powinien chować kontenerów, które za chwilę pokaże, ani animować wejścia, gdy treść się nie zmieniła. Karta „Porównanie z poprzednim pomiarem” (`vilda_summary_cards.js`) przy odświeżeniu w tle (synchronizacja, zamknięcie panelu konta) nie jest budowana od nowa, gdy wyszłaby taka sama (P-POROWNANIE-W-TLE). Opis i pomiary: wpisy P-WYNIKI-SPOKOJ i P-POROWNANIE-W-TLE w `docs/clinical/ALGORITHMS.md`.

**Źródła pacjenta odświeżane w tle (P-POKWITANIE-W-TLE, 2026-10-12, decyzja właściciela).** Moduł źródła, który na zdarzenie w tle (synchronizacja, sesja, panel konta, `storage`) czyta rekord z sejfu od nowa, nie ogłasza stanu pustego dla tego samego pacjenta. Ostatni potwierdzony rekord zostaje do końca odczytu, a `vilda_zrodla_pacjenta.js` zamawia przeliczenie tylko przy różnicy. Od razu czyszczą: jawne wczytanie pacjenta, zmiana pacjenta, wylogowanie, `vilda:user-state-cleared`, blokada i inna instancja sejfu; błąd odczytu też czyści. Tak działa `vilda_puberty_source.js`; źródła DS i okołoporodowe od początku nie czyściły pamięci przy ponownym odczycie. W powłoce okresową synchronizację wykonuje dokument `app.html`, a ramki nie dostają jej zdarzeń `vilda:sync-status-changed`. Opis i pomiary: wpis P-POKWITANIE-W-TLE w `docs/clinical/ALGORITHMS.md`.

**Data urodzenia po wczytaniu pacjenta (P-POROWNANIE-DATA, 2026-10-13).** `vilda_dob_age.js` wpisuje datę urodzenia z rekordu do formularza w osobnym zadaniu po zdarzeniu wczytania (`vilda:patient-loaded`, `vilda:state-restored`, `vilda:persist-restored`). Do tego czasu `VildaDobAge.restorePending()` zwraca `true`, a koniec ogłasza zdarzenie `vilda:dob-restored`. Wiek dokładny (`readExactAge`, `lmsNiemowleWiek`) wcześniej nie jest jeszcze znany. Kod, który przy wczytaniu liczy z wieku i buduje widok, który potem sam się nie przelicza, czeka na to zdarzenie, jak karta porównania (`Sd_poDacie` w `vilda_summary_cards.js`). Opis: wpis P-POROWNANIE-DATA w `docs/clinical/ALGORITHMS.md`.

**Pochodny wiek wyłącznie dla ogona wykresu LH (2026-10-26).**
`VildaLabNeonatalContext.readForm({ includeInfantLhTail: true })` pozwala
publikatorowi zachować znany z dat kalendarzowych wiek <12 miesięcy
w istniejącym `vildaLabNeonatalAgeV1`, bez daty urodzenia i bez zmiany
wspólnych danych pacjenta. Domyślny `readForm()` i kliniczny odczyt
z samym `includeMinipuberty` zachowują granicę <6 miesięcy. Późny rekord
oznaczony `infantLhTailOnly: true` wymaga obu opcji odczytu
`includeMinipuberty: true` i `includeInfantLhTail: true`. Przejściowe
`infantLhChronologicalAge` wykorzystuje jedynie wykres aktualnego LH
chłopca, przy zgodnej osobie/wieku/płci, gotowym źródle i bez kontekstu
historycznego; nie trafia do wejścia laboratoryjnego ani zapisu.
Możliwe ukończone dni `[lower,upper]` przekłada na zachowawczy przedział
`[lower/365.25;(upper+1)/365.25)`, bez dopisywania godziny urodzenia.
Nie zmienia to klinicznego `resolveAge`, innych analitów ani dotychczasowych
bramek tożsamości, dnia, odtwarzania, czyszczenia i blokady. Pełny kontrakt:
[LH_INFANT_TAIL.md](clinical/hormone-lifespan/LH_INFANT_TAIL.md).

**Wiek zapisanego pomiaru (P-WIEK-POMIARU, 2026-10-13, decyzja właściciela).** Rdzeń centyli (`calcPercentileStats`, `getChildLMS`, `calcPercentileStatsPal` w `app.js`) bez dodatkowego argumentu liczy pomiar formularza. Bramka DOB-AGE-4 uściśla go wtedy wiekiem dokładnym z daty urodzenia w formularzu, czyli wiekiem dzisiejszej wizyty. Widok ZAPISANEGO pomiaru podaje rdzeniowi jawny wiek `{wiekMies}` — wynik `vildaWiekPomiaruMies(rekord, …)`: dokładny wiek z dnia pomiaru albo `null` (pełne miesiące). Inaczej pomiar z tego samego miesiąca życia dostałby dzisiejszy wiek, a w Karcie pacjenta nawet wiek innego pacjenta z formularza. Tak liczą karta porównania, kafelki Karty pacjenta i schowek. Pozostałe miejsca, które nie liczą dzisiejszego pomiaru z formularza, też podają `{wiekMies}` (P-WIEK-POMIARU-2): punkty GH w monitorze i w Karcie pacjenta oraz punkty walidacji prognozy — `null`, bo nie mają dnia pomiaru; masa wiersza wsadu — dokładny wiek wiersza (siatkę wybierają pełne miesiące wiersza, P-GRANICA-URODZIN); wzrost rodziców na 18 lat i krzywe odniesienia wykresów — `null`; mini-podsumowanie nieaktualnej ramki — `null`. Wywołanie rdzenia bez obiektu zostaje wyłącznie dla pomiaru z formularza bieżącej wizyty. Kolumna „Zmiana” karty porównania (ΔSDS, werdykt, centyl „Dziś” bez trybu PRO) liczy oba punkty w tym samym wieku, co kolumny obok (P-WIEK-POMIARU-3): poprzedni — `prevMeasurementInfo.wiekMies` z `__pickLastMeasurement`, dzisiejszy — bramka DOB-AGE-4; masę w wieku dokładnym tylko na siatce WHO 0–35 mies., bo tak liczy ją formularz. Wzrost dla wieku kostnego — `null`. Masa poniżej 3 lat przy OLAF w widokach zapisu liczy się na Palczewskiej, jak w formularzu. Opis: wpisy P-WIEK-POMIARU, P-WIEK-POMIARU-2 i P-WIEK-POMIARU-3 w `docs/clinical/ALGORITHMS.md`.

**Granice siatek liczą pełne miesiące (P-GRANICA-URODZIN, 2026-10-14, decyzja właściciela).** Siatkę i bramki kategorii wybierają pełne miesiące kalendarzowe, a wiek dokładny (doby / 30,4375) tylko interpoluje w obrębie wybranej siatki. W dniu urodzin oba wieki leżą po różnych stronach granicy: w dniu 3. urodzin po 1095 dobach wiek dokładny to 35,975 mies. przy 36 pełnych. Silniki wzrostu i BMI publikują granice jako dane (`VildaSdsWzrostu.GRANICE`, `VildaBmi.GRANICE`, osobno dla populacji ogólnej i DS). Wiek dokładny przycina do nich `vildaWiekDoSiatek(wiekMies, pelneMies, populacja)` w `app.js`, wołana przez każdego wytwórcę wieku dokładnego: bramkę formularza (`lmsNiemowleWiek`), `vildaWiekPomiaruMies`, kartę zespołu Downa i wiersz wsadu XLSX. Z tych samych wytwórców bierze wiek kolumna „Zmiana” karty porównania (P-WIEK-POMIARU-3). Silniki dalej liczą jedną liczbą wieku. Nowy kod, który wytwarza wiek dokładny dla siatek, ma przepuścić go przez tę funkcję razem z pełnymi miesiącami z tego samego dnia. Nowa siatka albo bramka wieku w silniku trafia do jego `GRANICE`. Granicy 1. miesiąca nie ma: noworodek rozstrzyga się dobami. Opis: wpis P-GRANICA-URODZIN w `docs/clinical/ALGORITHMS.md`.

### 2. Obliczenia i dane domenowe

Do tej warstwy należą m.in.:

- dane wzrastania i LMS: `centile_data.js`, `ds_lms.js`, `vilda_growth_reference_data.js`;
- predykcje wzrostu: `bayley_pinneau_data.js`, `rwt_data.js`, `reinehr_cdgp_data.js`, `advanced_growth_kowd.js`;
- SGA: `sga_birth_module.js`, `sga_intergrowth_data.js`, `sga_malewski_data.js`;
- laboratorium i jednostki: `lab_clinical_panels.js`, `lab_units_data.js`, `lab_unit_converter.js`;
- B/Cr z DZM: `clcr_protein_creatinine_data.js` zawiera wersjonowaną politykę
  ARUP/KDIGO, a `clcr_protein_creatinine.js` przyjmuje ją jako argument obliczenia.
  UI nie dobiera własnej normy. `clcr_protein_creatinine_persistence.js` odczytuje
  zamrożoną ocenę bez dzisiejszego silnika/wieku. Historyczne `U_Prot` jest masą
  całej zbiórki; konwersja do nowych stężeń należy tylko do świadomej edycji
  z poprawnymi zachowanymi danymi. Kontrakt: [PROTEIN_CREATININE.md](clinical/PROTEIN_CREATININE.md).
- K/(K+Na) w moczu: `clcr_potassium_index_data.js` zawiera wersjonowaną politykę
  bez uniwersalnej normy i źródła ograniczonego komentarza klinicznego;
  `clcr_potassium_index.js` przyjmuje ją jako argument. UI nie dodaje progów
  prawidłowości. `clcr_potassium_index_persistence.js` czyta utrwalony wynik
  bez bieżącego silnika; materiał historycznej DZM nie staje się spot wskutek
  przeniesienia pozycji menu. Kontrakt: [POTASSIUM_INDEX.md](clinical/POTASSIUM_INDEX.md).
- historia wyników laboratoryjnych: `vilda_lab_history.js` — czysty model widoku historii (bez DOM,
  magazynu i zegara; konwerter, parser normy i „dziś” podaje wołający). Czyta tylko to, co zapisano
  w sejfie, i nie ocenia dawnych wyników dzisiejszymi normami. Oprócz notatek „wynik-badania” czyta
  IGF-1 z notatek leczenia GH (`note.igf1`, z dopiskiem źródła), ale nie punkty monitora GH. Konsumenci: zakładka „Badania” karty
  pacjenta i pasek „Poprzednie wyniki” w przeliczniku (`docs/LAB_HISTORIA_WYNIKOW_PLAN.md`). Zakładkę
  rysuje `vilda_lab_history_tab.js` (+ `.css`): tylko widok, dane z sejfu, porównanie z modelu, wykres
  rendererem karty (`window.__vildaLabTrend`, eksport z `vilda_auth_ui.js`); oba pliki ładują strony
  z kartą tagami statycznymi i leniwe stosy auth (most sesji, `vilda_chrome.js`). Nowych wyników zakładka
  nie wpisuje (P-BADANIA-WEJSCIE, 2026-11-15): dodaje się je w Jednostkach lab. pacjentowi wczytanemu do
  formularza; karta pacjenta niewczytanego najpierw go wczytuje (`options.loadPatient`, droga
  „Wczytaj tego pacjenta” z wyborem wizyty) i dopiero potem otwiera przelicznik. Pasek w przeliczniku
  rysuje `lab_history_strip.js` (+ `.css`, tagi tylko na `przelicznik-jednostek.html`): tylko do odczytu,
  widoczny przy odblokowanym sejfie, wybrane badanie bierze z `VildaLabConverterRuntime.getSubstanceId()`
  (czytelny skrypt strony), wykres rysuje własnym lekkim rendererem SVG, kartę otwiera przez
  `VildaShell.openPatientCardInStart(id, {activeTab: 'lab'})`. Odwrotnie karta badania otwiera
  przelicznik adresem `przelicznik-jednostek.html?badanie=<id>` (`applySubstanceDeepLink`
  w skrypcie strony; w powłoce cel dochodzi zdarzeniem `vilda:shell-navigate-target`);
- oczekujący wynik (P-OCZEKUJACE-WYNIKI): `window.VildaLabPendingResult`, drugi moduł pliku
  `lab_pin_result.js` (bez osobnego pliku — budżet żądań instalacji PWA). Zakładka „Badania” otwiera
  przelicznik adresem `przelicznik-jednostek.html?oczekujacy=<id notatki>`; moduł sprawdza wpis w sejfie
  (`VildaLabHistory.pendingItem`), rysuje pasek `#labPendingStrip` w nagłówku karty i daje oknu przypięcia
  oraz pakietowi znacznik „Zamknij oczekujący wynik” (`choice`, `commit` → `completePatientNote`). Bez
  podpiętego wpisu (etap 2, LAB-HISTORIA 6.36) to samo `choice` daje wybór z listy oczekujących wyników
  wczytanego pacjenta (`VildaLabHistory.pendingItems` z `listPatientNotesForPatient`; domyślnie nic się nie
  zamyka), odświeżany po zapisie notatki pacjenta w sejfie (`onPatientNoteChanged`). Zmianę stanu ogłasza
  zdarzenie dokumentu `vilda:lab-pending-result-changed`;
- przypięty wynik (P-PRZYPIETY-WYNIK, LAB-HISTORIA 6.38): stan „wynik formularza jest już w karcie” liczy
  czytelny blok `Pp*` w `lab_pin_result.js` — jedno źródło dla przycisku „Przypnij do wizyty” („✓ Przypięto”),
  okna przypięcia (ostrzeżenie i blokada tego samego wyniku z tą samą datą badania) i paska „Poprzednie
  wyniki”. Stan daje `window.VildaLabPinResult.pinned()` (`{patientId, testKey, unit, raw, noteId, dateISO,
  source}` albo `null`), a jego zmianę ogłasza zdarzenie dokumentu `vilda:lab-pin-state-changed`. Pasek
  (`lab_history_strip.js` 1.5.0) nie ma własnej reguły: czyta `pinned()`, sprawdza tylko zgodność z formularzem
  i serią, odświeża się na to zdarzenie, a bez modułu przypięcia pokazuje chip „teraz”. Od LAB-HISTORIA 6.39
  pasek rysuje tylko nagłówek, chipy i wykres (szczegóły wpisu w podpowiedzi chipu, pełny wpis w karcie). Czyste funkcje
  reguły (`resolve`, `duplicates`, `parse`, `nums`, `normalizeUnit`) są w `VildaLabPinResult._internal` tylko dla
  testów. Blok czyta notatki karty (`listPatientNotesForPatient`, `getPatientNote`); zapisuje dalej tylko
  przypięcie (`A`);
- pakiety badań: `vilda_lab_packages.js` (dane pakietu, model i widok w jednym pliku — budżet żądań
  instalacji PWA; tag tylko na `przelicznik-jednostek.html`). Zakładka „Pakiet badań” karty przelicznika
  (jedna karta, zakładki `#labModeBar` pod tytułem; pakiet jest panelem `#labPackageCard` tej karty): kilka
  badań z jednego wydruku (wbudowany pakiet „Tarczyca” i własne pakiety lekarza) oceniane tym samym
  silnikiem co pojedyncze badanie (`LabUnitConverter`, zrzut `VildaLabRangeSnapshot`) i zapisywane
  zbiorczo jako notatki „wynik-badania” w postaci zapisu przypięcia. Pacjenta do norm podaje strona,
  osobno dla każdego badania: `VildaLabConverterRuntime.getPackagePatient(analyteId)` (metoda 17-OHP,
  nośnik wieku estradiolu); wpisywanie wyników działa tylko dla zalogowanego użytkownika z wybranym
  pacjentem. Własne pakiety składa kreator w tej samej zakładce (po zalogowaniu, także bez pacjenta);
  zapis: preferencja konta `labCustomPackages` (`VildaPersistence`, klasa `cloud-synced` — przez sejf
  do synchronizacji między urządzeniami konta; cecha `perUser`: kopia na urządzeniu osobno dla każdego
  konta, więc lekarz widzi tylko swoje pakiety), wybór ostatniego pakietu pamięta urządzenie
  (`labPackageSettings`). Badania, które pojedyncze badanie ocenia po swojemu
  (`VildaLabConverterRuntime.ownAssessmentKind`): AMH pakiet zapisuje bez oceny i prowadzi do pojedynczego
  badania (`openSingle`); LH, FSH, inhibinę B i testosteron całkowity ocenia silnikiem pojedynczego badania
  (LAB-PAKIETY PR6): strona montuje drugą instancję `VildaLabPubertyUI` poza widokiem, w osobnym
  niewyświetlanym dokumencie (`packagePubertyRuntime`, opcja `sharedEditor: false`), i oddaje pakietowi
  przez `VildaLabConverterRuntime.packagePuberty` kopertę oceny `VildaLabSnapshot` (`assess`), opis kroku
  „Pacjent” (`presentation`) oraz edycję stadium i fazy cyklu — jedne dla całego pakietu, bez zmiany karty
  pacjenta i pojedynczego badania. Pakiet zapisuje tę kopertę w postaci przypięcia pojedynczego wyniku
  (`labResult.assessment`, związana z datą badania) i rysuje ją wspólnym widokiem `VildaLabAssessmentUI`;
  nie ma własnych norm ani reguł doboru zakresu. Zmiana w `VildaLabPubertyUI.mount` dotyczy więc obu
  instancji. Przy dacie pobrania wcześniejszej niż dziś (LAB-PAKIETY PR7) pakiet zgłasza ją stronie
  (`packagePuberty.setSampleDate`), a strona podaje niewidocznej instancji pacjenta „w dniu pobrania”
  (`packageSampleAdjust`: wiek z daty urodzenia na ten dzień, stadium dzisiejszej wizyty jako obserwacja
  z innego dnia) i ten sam wiek normom katalogu (`getPackagePatient`); stadium z karty lekarz potwierdza
  jednym kliknięciem (`confirmStage` — lokalna korekta formularza). Silniki nie dostają daty próbki: ocena
  jest tą, którą dałyby pacjentowi w tym wieku. Pojedyncze badanie nie zna daty pobrania. W pakiecie bez LH,
  FSH i testosteronu, w którym stadium dobiera normę katalogu (LAB-PAKIETY PR8, `packageTannerAnalytes`),
  wiersz stadium niesie ta sama instancja ustawiona na LH jako nośnik oceny pokwitania
  (`PACKAGE_STAGE_CARRIER`); LH nie jest wtedy oceniane ani zapisywane. Adres
  `?pakiet=<slug albo identyfikator własnego
  pakietu>`; skrót w zakładce „Badania”. `?tryb=pakiet` otwiera zakładkę pakietu z pakietem
  wybranym ostatnio na tym urządzeniu (pokwitowanie Szybkiej ścieżki). Norma laboratorium z wydruku
  (opcjonalna, w jednostce wyniku) zastępuje normę aplikacji dla danego wyniku i zapisuje się w
  `labResult.norm` — polu edytora wyniku; podpowiedź normy i jednostki pochodzi wyłącznie z poprzedniego
  wyniku tego samego badania u pacjenta (`listPatientNotesForPatient`), bez osobnej pamięci norm.
  „Kopiuj wyniki” przy pakiecie kładzie w schowku (przez `vilda_schowek.js`) tekst z oceną i normą
  z ekranu; karta „Podsumowanie wyników” na stronie głównej nie zna badań z pakietu.
  Plan: `docs/LAB_PAKIETY_PLAN.md`;
- terapie: moduły GH/IGF-1, otyłości, antybiotyków, nadciśnienia, bisfosfonianów i grypy;
- żywienie: `nutrition_norms.js`, `nutrition_micros.js`, moduły planu diety i szacowanego spożycia.

Wykaz i status źródeł: `docs/clinical/ALGORITHMS.md`.

### 3. Szacowane spożycie energii

Ten obszar został celowo rozdzielony na warstwy bez zmiany obliczeń, JSON, autosave i synchronizacji:

| Moduł | Odpowiedzialność |
|---|---|
| `vilda_estimated_intake_input_model.js` | Zbudowanie modelu wejściowego i danych do oceny ryzyka |
| `vilda_estimated_intake.js` | Czysty model obliczeniowy i przedziały spożycia |
| `vilda_estimated_intake_ui.js` | Zbudowanie reprezentacji wyniku |
| `vilda_estimated_intake_runtime.js` | Kontrolowane efekty po obliczeniu i stan runtime |
| `vilda_estimated_intake_dom_mount.js` | Montowanie wyniku w istniejącym DOM |
| `app.js` | Orkiestracja wywołania `calcEstimatedIntake()` |

Granice te są częścią kontraktu regresyjnego. Łączenie ich ponownie zwiększa ryzyko niezamierzonej zmiany zapisu lub synchronizacji.

### 4. Stan, zapis i raporty

- `vilda_persistence_adapter.js` i `vilda_persist_runtime.js` rozdzielają typy pamięci i cykl życia stanu;
- ustawienia konta (preferencje klasy `cloud-synced`, P-USTAWIENIA-KONTA, 2026-11-13): na urządzeniu każde konto ma własną kopię każdej takiej preferencji (klucz magazynu `<klucz>::<identyfikator konta na urządzeniu>`, cecha `perUser` w rejestrze adaptera), więc zmiana jednego lekarza nie zmienia ustawień drugiego. Gość (bez konta) czyta i pisze kopię urządzenia — tylko dla ustawień widoku (`guest`); pakiety badań i klucze z danymi konta (zwinięcia historii pacjentów, data pokazania przypomnień) bez konta nie mają odczytu ani zapisu. Dotychczasową wspólną kopię urządzenia konto przejmuje raz, po odblokowaniu sejfu (`seed`: ustawienia widoku — kopia; klucze z danymi konta — tylko na urządzeniu z jednym kontem, potem znikają z kopii urządzenia); do tego czasu konto bez własnej kopii czyta kopię urządzenia, więc nic się nie zeruje. Zapis na koncie w sejfie i format synchronizacji są bez zmian. Nowa preferencja `cloud-synced` musi mieć `perUser` (pilnuje tego `tests/unit/ustawienia-konta-na-urzadzeniu.test.mjs`). Opis łatki: `docs/ZRODLA_ARTEFAKTOW.md`;
- `vilda_session_bridge.js` i `vilda_frame_sync.js` koordynują stan między panelami tego samego originu.
  Gdy panel ma zapis sesji, ale jego sejf jest zablokowany, oba sygnały logowania
  (BroadcastChannel i `storage`) czekają wspólnie na już rozpoczęte pobieranie modułu konta.
  Po pobraniu lub błędzie panel ponownie sprawdza aktualny zapis sesji i stan sejfu.
  Osobny limit 5 s dotyczy startu modułu konta (`vilda:auth-boot-settled`).
  Panel wykonuje jedno `tryRestoreSession` naraz. Sygnał w czasie przywracania
  powoduje ponowne sprawdzenie stanu po jego zakończeniu. Gabinet montuje od nowa
  ekran Start, którego sesja sejfu straciła ważność (P-START-PUSTY).
- bezczynność i koniec sesji są liczone dla całej karty (P-BEZCZYNNOSC-KARTA): `VildaAuthUI.recordActivity` odświeża znacznik aktywności i licznik wszystkich dokumentów drzewa ramek karty (`recordPeerActivity` — odbiór bez dalszego rozsyłania), strona w ramce bez czynnego modułu konta przekazuje wejście przez `vilda_session_bridge.js` (dopóki karta ma zapis sesji sejfu), a blokada z bezczynności albo wylogowanie blokuje w tym samym kroku wszystkie dokumenty karty; inne karty przeglądarki nie są sprzęgane. Po takiej blokadzie powłoka `app.html` przeładowuje się na własnym adresie, na Starcie z ekranem logowania, a samodzielne strony przechodzą na `index.html` (P-BLOKADA-POWLOKI, 2026-12-03). Strona, która wróciła z pamięci przeglądarki po „Wstecz”, sprawdza, czy zapis sesji karty należy do jej logowania; gdy nie, zamyka się bez żadnego zapisu i wczytuje od nowa (P-WSTECZ-PO-WYLOGOWANIU, 2026-12-22);
- „Wyloguj się” w menu (P-WYLOGUJ-PYTANIE, 2026-12-23) najpierw pyta strażnika w dokumencie menu: `vilda_chrome.js` (`Cm_signOut`) → `VildaUnsavedGuard.signOut` → `vault.lock("manual")`. W powłoce strażnik czyta panel z formularzem przez `VildaShell.getSignOutSource()`; strony bez strażnika wczytują go przy kliknięciu. Niezapisany wpis w oknie edycji rozpoznaje po stanie pól, który `vilda_chrome.js` (`Cm_touchEditor`) zapamiętuje przy pierwszym ruchu lekarza w tym oknie (`vildaOpened` na polu, tylko w pamięci dokumentu). Lista takich okien jest w `VildaChrome.editors`: nowe okno z własnym zapisem, które nie jest elementem `<dialog>`, trzeba do niej dopisać. Okno, które przy zamykaniu samo pyta o niezapisane zmiany, trzyma pola w ramce albo rysuje kroki od nowa, podaje na swoim elemencie funkcję `vildaUnsaved` z tych samych warunków, co pytanie przy zamykaniu; wtedy pola nie są porównywane. `VildaLabClearState.read(true)` to odczyt wyników na potrzeby wylogowania: otwarty kreator pakietu lub okno zapisu wyniku nie znaczy wtedy „trwa zapis”. Blokada po bezczynności i wylogowania wymuszone wywołują sejf bezpośrednio, bez pytania; blokada zamyka otwarte pytanie;
- aplikacja z ekranu początkowego iPhone'a (P-PRZERWANA-PRACA, 2026-12-02): adapter trzyma tam część stanu formularza w `localStorage` (`patientScopedStorageType()` = `local`), a stan karty w `sessionStorage`, który iOS kasuje razem z zamkniętą aplikacją. Pierwszy dokument nowego kontekstu bez rekordu sesji sejfu zaczyna od pustego formularza — adapter usuwa stan formularza poprzedniego uruchomienia (znacznik `vilda-przerwana-praca-kontekst-v1` w `sessionStorage` chroni F5, aktualizację i ramki). Niezapisaną wizytę pacjenta z kartoteki chroni zaszyfrowana kluczem konta koperta `vilda-przerwana-praca-v1::<konto>::<karta>` (`localStorage`, `vilda_przerwana_praca.js`, termin = termin bezczynności sesji); po zalogowaniu tego samego konta pytanie „Przywrócić…?”, a „Przywróć” odtwarza stan karty jednorazowym kluczem `vilda-przerwana-praca-odtworz-v1` (`sessionStorage`, adapter, ≤ 120 s) i dalej ścieżką F5. Inwentarz kluczy: `VildaPersistence.TAB_WORK_KEYS`, nazwy: `VildaPersistence.DRAFT_KEYS`;
- połączenia sejfu z bazą konta (`vilda_user_<userId>`) zamykają się przy `versionchange`, a po wymuszonym zamknięciu przez przeglądarkę sejf sprawdza bazę próbą otwarcia bez tworzenia (P-USUN-KONTO-KARTY, E2-PR3a1b): „Usuń konto” w innej karcie albo ramce nie czeka na nie, a dokument z tym kontem blokuje się i wraca do ekranu logowania z banerem; po podniesieniu wersji tej bazy przez nowszą aplikację operacje danych konta w starszej karcie kończą się kodem `APP_UPDATED`; `vilda_frame_sync.js` nie przeładowuje dokumentu, który sam kasuje konto bieżącej sesji (`isRemovingCurrentUser`);
- „Usuń konto” a inne karty (P-USUN-KONTO-KARTY, E2-PR3a1c): sejf ogłasza usunięcie konta kanałem `vilda-konta` (ekran logowania w dokumentach bez sesji odświeża listę kont), kasuje bazę dziennika dostępu konta bez czekania (znacznik ponowienia) i usuwa wpisy ustawień kopii zapasowej konta w `vilda_export_settings`, zapamiętuje w `sessionStorage` karty, że jej sesję zakończyło usunięcie konta (baner po odświeżeniu), i powiadamia interfejs, gdy kasowanie bazy sejfu czeka (podpowiedź w Ustawieniach, pasek powłoki); Ustawienia na czas usuwania dodają `beforeunload`; przerwane usuwanie kończy lista kont (`listUsers`); przy „Usuń konto” zdejmuje zapis sesji karty tylko usuwanego konta; `vilda_audit_log.js` trzyma jedno połączenie na dokument, zamykane przy `versionchange` i blokadzie sejfu, a bazę dziennika zakłada tylko wpis odblokowania (także przy wczytaniu modułu, gdy sejf jest już odblokowany);
- `vilda_data_import_export.js`, `vilda_file_export.js` i moduły raportów odpowiadają za import, eksport i prezentację danych;
- siatki centylowe do PDF: wykresy rysują `vilda_centile_charts.js` i generatory `inline_index_03/04/07.js`; `vilda_centile_landscape.js` (P-PAL-POZIOM) tylko składa siatkę Palczewskiej 1–18 lat na jednej stronie A4 w poziomie z wykresów tego samego generatora (`buildPalczewskaExtendedCanvases` z parametrem układu) i tekstów nagłówka z `getPalczewskaExtendedHeaderTexts` — bez własnych danych i obliczeń; Kreator siatek PRO (`vilda_publication_creator.js`, P-KREATOR-POZIOM, P-KREATOR-WSPOLNE) korzysta dla zwykłych siatek OLAF i Palczewskiej 1–18 lat ze wspólnego `chartCreatorData.growth`: kotwice strzałek/etykiet (`ageMonths`, `value`), środek ręcznie ustawionej ramki (`frame`) i wysokość klamry (`bracketValue`) są w jednostkach danych, więc zachowują wartości po zmianie źródła; opcje strony pozostają osobne dla kontekstu, a własne położenia ramek strony poziomej — w `chartCreatorData.palRegular.posL`;
- `vilda_save_status_indicator.js`, `vilda_unsaved_guard.js` i `vilda_update_hooks.js` śledzą zmiany i bezpieczne aktualizacje;
- moduły vaulta, kryptografii, uwierzytelnienia i retencji zarządzają chronionym stanem użytkownika.

Nie wolno przenosić pola między pamięcią sesji, pamięcią trwałą i danymi pochodnymi bez analizy cyklu życia, zachowania wielu kart, czyszczenia oraz odtworzenia pacjenta. Samo zachowanie jednego widoku po odświeżeniu nie wystarcza jako test.

**Przypisanie kartoteki i wizyt po aktualizacji z grudnia 2026.** Zgodnie z decyzją właściciela z 4 grudnia obie osoby korzystające z aplikacji zachowują dotychczasowe lokalne przypisania. Przy pierwszym odblokowaniu sejf utrwala jednorazowe, uwierzytelnione potwierdzenie istniejących zapisów. Zachowuje także odrębne nazwisko ustawione w profilu pacjenta i historię jego zmian. Przerwaną inicjalizację można wznowić przy następnym otwarciu. Lekarz otwiera starszą wizytę bez dodatkowych czynności.

Nowe zapisy nagłówka, wizyty oraz rewizji profilu wiążą szyfrogram z kontem, pacjentem, rolą oraz identyfikatorem rekordu. Nazwisko można zmienić, bo identyfikatorem pacjenta jest trwałe ID. Przy zatwierdzonym scalaniu aplikacja sprawdza przypisanie źródłowe i zapisuje dane z przypisaniem docelowym w jednej transakcji. Sparowane urządzenia tego samego konta weryfikują przypisania odbierane przez synchronizację. Jeżeli nowy profil pobiera starszą kopię z chmury i nie może potwierdzić jej pochodzenia, lekarz może wykonać „Synchronizuj teraz” w aktualnej aplikacji na wcześniej używanym urządzeniu lub jawnie odtworzyć własny plik kopii.

**Kopie karty i konta w pliku .wiw.** Eksport tworzy kopertę `vilda-vault/v2` z losowym identyfikatorem eksportu. Nagłówek i treść są szyfrowane osobno przez AES-GCM. Dane dodatkowo uwierzytelniane przy obu szyfrowaniach obejmują identyfikator eksportu i konta źródłowego, rodzaj pliku, rolę komponentu, metadane, oba wektory inicjujące, parametry PBKDF2 oraz wszystkie opakowania klucza. Dla odzyskiwania kluczem zapisywana jest też liczba iteracji właściwa dla tego sposobu odzyskiwania. Odczyt obu komponentów poprzedza pokazanie daty jako potwierdzonej i przyjęcie danych. Data jest odczytem zegara urządzenia tworzącego plik.

„Odtwórz konto z kopii”, scalanie z obecnym kontem oraz import pojedynczej karty przyjmują również starsze pliki `vilda-vault/v1`. Przy takim pliku aplikacja pokazuje podsumowanie odczytanych danych i wymaga oddzielnej zgody na przywrócenie. Jeżeli treść zawiera datę, podsumowanie wskazuje ją jako deklarowaną. Anulowanie pozostawia kartotekę bez zmian. Kolejny eksport przywróconych danych zapisuje je w formacie v2. Po zmianie hasła nowa kopia korzysta z aktualnego opakowania klucza, a istniejący plik otwiera się nadal poświadczeniem użytym przy jego eksporcie.

**Transfer szablonu a kopia konta (2026-11-09, decyzja właściciela).** [Przenośny plik pojedynczego szablonu](CARE_TEMPLATE_TRANSFER.md) zawiera jedno opracowanie z trwałymi informacjami o autorstwie, źródłach i zasadach udostępniania. Import tworzy niezależną kopię z nowymi identyfikatorami, nie przenosi historii synchronizacji ani kluczy konta i nie zmienia planów pacjentów. Publiczny import/eksport całej biblioteki jest wycofany. **Obecna `.wiw` nie obejmuje oddzielnej biblioteki szablonów.** Polecenie, by przyszła pełna kopia `.wiw` obejmowała także tę bibliotekę i jej historię, jest utrwalone w zadaniu [P-WIW-TEMPLATE-LIBRARY](TEMPLATE_LIBRARY_BACKUP_PLAN.md), ze zgodnością dawnych kopii, odtworzeniem, scalaniem i testami synchronizacji. Ten przyszły zakres nie jest wdrażany razem z przenoszeniem jednego szablonu.

Przy odtwarzaniu `vilda_persist_runtime.js` pusty `sharedUserData` nie jest
poleceniem usunięcia niezależnego klinicznego szkicu `vildaMainSessionV1`.
`Pp_hasRestorableMainSession()` sprawdza odłączony widok szkicu: samo konto
lekarza (`doctor`), tryb wyników (`zscore`) i przełącznik widoku ciśnienia
(`bpDataToggle`) nie ustanawiają pacjenta. Odtworzenie takich ustawień jako
wizyty blokowałoby domyślną płeć na pustym formularzu. Ta klasyfikacja nie
modyfikuje danych ani referencji zapisu i nie zmienia globalnego predykatu
importera ani zasad blokowania tożsamości wczytanego pacjenta.

Poza wejściami rozpoznawanymi przez importer zachowywane są kliniczne sekcje
SGA/urodzeniowe, okołoporodowe, pokwitania, adnotacje, historia bisfosfonianów,
data urodzenia, jawny wiek zero lub tygodnie zero, data badania, kontekst wieku
kostnego i jawne wybory planu. Niepuste nieznane rozszerzenia najwyższego
poziomu również zachowują szkic, włącznie ze skalarnymi `0` i `false`.
Domyślne `ageMonths: 0` bez wieku lub innych danych nie wystarcza.
Nowe domyślne pola UI wymagają osobnej oceny tej granicy; reguła nie jest
uniwersalnym walidatorem dowolnych zagnieżdżonych rozszerzeń. Jawne „Wyczyść”
nadal usuwa szkic istniejącą ścieżką adaptera. Regresję ustawień bez pacjenta
utrwala pełna syntetyczna migawka `main-session-docpro-empty-ui.json`.

Wskaźnik zapisu porównuje kanoniczną projekcję wejść, bez modyfikacji sesji lub
rekordu pacjenta. `intake.estKcalPerDay` jest wynikiem przeliczenia. Z
`intake.history` pomijane są wyłącznie zwykłe kopie pomiarów obecnych już w
bieżących danych użytkownika albo historii wzrastania; niezależne wiersze i ich
dodatkowa treść nadal uczestniczą w porównaniu. Kolejność kluczy obiektu nie jest
edycją. Starsza referencja `vilda-save-ref-v1` przechodzi tę samą projekcję.
Po wyborze „Nowy pomiar” `custom-fixes.js` emituje `vilda:load-choice-applied`
z identyfikatorem pacjenta i sekwencją importu dopiero po archiwizacji poprzedniego
pomiaru. Wskaźnik ustanawia wtedy bazę dla tej operacji; samo odświeżenie strony
nie zatwierdza niezapisanych edycji.

Referencja `vilda-save-ref-v1` jest wspólna dla ramek tej samej karty.
Publikacja wiąże w pamięci identyfikator pacjenta, sekwencję i generację
operacji; dokumenty dodatkowo chroni protokół właściciela panelu.
Lokalne `hidden` nie uprawnia do usunięcia referencji.
`reconcileFromSharedReference()` przejmuje aktualny odcisk i metadane oraz
porównuje wspólną sesję bez zapisywania formularza. Dotyczy to również ponownego
zapisu tego samego pacjenta w innej ramce. Uzgodnienie czeka na odtworzenie
sesji i zakończenie publikacji bazy, nie anuluje kolejki rzeczywistej edycji
i zachowuje stan trwającego zapisu lub błędu. Zmiana użytkownika sprzed publikacji
bazy nie wchodzi do niej: bazą jest odczyt formularza sprzed tej zmiany. Powłoka odzwierciedla gotowy
wskaźnik właściwego pacjenta także na trasach bez własnego wskaźnika;
nie wymusza stanów ukrytych ramek przez `_forceTransition()`.
Autosave importera również sprawdza `VildaPanelPacjent.nieaktualny()` przed
oceną pustego formularza. Nieaktualny panel nie może po `visibilitychange`
przejść do automatycznego usunięcia aktualnej sesji głównej. Jawne czyszczenie
i globalny reset konta zachowują odrębne dotychczasowe ścieżki adaptera.

Przeładowanie przy aktualizacji PWA koordynuje
`VildaShell.reloadForAppUpdate()`. Przed wykonaniem sprawdza jeszcze raz,
czy użytkownik nie otworzył karty ani nie rozpoczął pracy. Po zgodzie kończy zapis sesji wyłącznie
gotowego aktywnego panelu, potem włącza w pamięci hosta
`isAppUpdateReloadPending()` i przeładowuje host raz. Kliniczne ramki odczytują
tę flagę w protokole aktualności, dlatego ich późniejsze wymuszone zapisy
`pagehide` nie mogą nadpisać sesji starszym formularzem tego samego pacjenta.
Ocena własności pacjenta nadal działa niezależnie od tymczasowej blokady.
Wyjątek przeładowania cofa flagę; nie utrwala ona nowego stanu pacjenta.
Aktywna trasa bez formularza nie wybiera do zapisu ukrytego Startu.
`ios26-ui.js` używa koordynatora dla `controllerchange` i zapasowego reloadu
banera. Pierwszy claim bez wcześniejszego kontrolera zachowuje brak reloadu;
strona samodzielna i starsza powłoka zachowują dotychczasowy fallback.

Przygotowanie bez zlecania nawigacji działa też w `host.pagehide`, aby zwykłe
F5 nie pozwalało ukrytym formularzom nadpisać sesji. Kończy istniejący zapis
aktywnego panelu po wczesnych dziecięcych `beforeunload`, a przed dziecięcymi
`pagehide`. Sama próba `beforeunload` nie blokuje dalszej pracy po anulowaniu.
`pageshow.persisted` zdejmuje tymczasową blokadę przed wcześniejszym handlerem
pokazania panelu; nie utrwala jej w BFcache. Nowy mechanizm działa w kliencie,
który już go zawiera; nie zmienia wstecznie listenerów otwartej starszej wersji.

Puste kalkulatory Klirensu materializują domyślne kontrolki przy otwarciu.
W projekcji porównawczej domyślny tryb stężenia, nieokreślone metadane i
24 godziny z pochodzeniem `assumed-24h` odpowiadają brakowi tych kontrolek.
Ręczny czas zbiórki (także 24 godziny), jego pochodzenie, odmienne ustawienia
i oznaczenia nadal są porównywane. Normalizacja dotyczy wyłącznie kopii
odcisku bieżącego i referencyjnego. Analiza przyczyn i zakres sprawdzenia:
[Chip pacjenta i nawigacja powłoki](PATIENT_CHIP_NAVIGATION_AUDIT.md).

Starszy odcisk mógł usunąć puste godziny, zostawiając samo `assumed-24h`.
Ta reprezentacja przechodzi tę samą projekcję co nowe domyślne 24 h, o ile nie
wymaga potwierdzenia. Projekcja nie zapisuje sesji ani referencji i nie zatwierdza
bieżącego formularza; prawdziwa edycja nadal różni się od poprzedniego zapisu.

`vilda_session_bridge.js` doładowuje wspólny wskaźnik i jego CSS na stronach
bez formularza po gotowości modułów auth, w trybie `__vildaSaveStatusReadOnly`.
Taki odbiorca nie publikuje ani nie usuwa referencji, nie zapisuje formularza
i nie zatwierdza sesji po powiadomieniach o zapisie karty. Host `app.html`
zachowuje własne proxy, a istniejące wskaźniki formularzy zachowują swój tryb.
Mostek sprawdza także istniejący tag natywnego skryptu, który jeszcze się nie
wykonał: `defer` działa przy `readyState=interactive`, a wcześniejsze
powiadomienie auth nie może przełączyć formularza w tryb tylko do odczytu.

Dedykowana sesja Klirensu jest autorytatywna względem swojej kopii w sesji
głównej. `saveMainSessionNow` po uzupełnieniu pól innych stron zachowuje jej
aktualną całą sekcję, także puste wejścia i wyczyszczone wyniki. Odtwarzanie
sesji głównej korzysta z istniejącego bieżącego szkicu Klirensu; brak takiego
szkicu zachowuje zgodność ze starszym zapisem tylko w sesji głównej. Jawne
wczytanie pacjenta i „Odtwórz zapis” nadal przyjmują wybrany rekord.

Przy jawnym wczytaniu importer zachowuje w pamięci kopię wybranego rekordu
przypisaną do operacji. Pierwszy zapis sesji uzupełnia z niej tylko pola,
których bieżąca strona nie posiada. Własne kontrolki, również jawnie puste,
mają pierwszeństwo; poprzedni pacjent nie jest źródłem uzupełnienia. Dotyczy
to zwłaszcza wczytania na DocPro i powrotu na Start. Brakujący w starszym
rekordzie PAL korzysta z istniejących API, a automatyczna wartość wytworzona
przy imporcie jest uzgadniana przed referencją „Nowego pomiaru”. Istniejące
i ręczne wartości pozostają zachowane.

Wyjątek dla potraw zachowuje wcześniejszy kontrakt zgodnej sesji: na stronie
bez edytora brak `foods` albo pusty wrapper `snacks`/`meals` nie usuwa nowszych
potraw osoby o zgodnej nazwie i dacie urodzenia. Niepusty rekord, jawne
wyczyszczenie i bieżący edytor mają pierwszeństwo. Ten wyjątek nie obejmuje
pozostałych sekcji; ponowienie odczytuje najnowszą sesję, bez zachowywania
przestarzałej kopii potraw w źródle importu.

Sama obecność globalnej pustej listy terapii nie dowodzi wyczyszczenia:
monitory tworzą takie listy również przed odczytem magazynu. Brak klucza lub
API zachowuje dotychczasowe uzupełnienie z sesji; jawne `[]` właściwego modułu
pozwala zachować usunięcie ostatniego punktu. GH zachowuje własną istniejącą
regułę pierwszeństwa magazynu modułu.

Odtwarzanie skalarów rozróżnia brak klucza od jawnego `null`/pustej wartości:
te ostatnie czyszczą rozgrzany formularz. Jawna zmiana rekordu resetuje DOB
przed jego zastosowaniem, również gdy nowy rekord nie zawiera daty.
Domyślne ustawienia pustych kart Start i techniczne metadane sejfu są
normalizowane wyłącznie na kopii do porównania; PAL nadal jest porównywany.
Tak samo traktowane są pusty model BA, automatyczny `dietLevel` według
istniejącej semantyki sejfu i liczbowy `domIndex` równy pozycji wiersza.
Ręczny wybór diety, rzeczywiste badanie BA, kolejność i dane pomiarów pozostają
porównywane. Historia podstawowa nie jest pomijana nawet przy identycznej kopii
historii zaawansowanej; jej osobne wyczyszczenie nadal stanowi zmianę.

Brakująca sekcja starszego zapisu jest inicjalizowana na kopii świeżego rekordu
przed pierwszą referencją, zgodnie z istniejącą normalizacją i parowaniem historii:
tylko brak `growthBasic` lub jego własnego `data`, profesjonalny tryb
`zscore.resultsMode === true`, niepusta historia zaawansowana i skończony wiek
poniżej 18 lat spełniają warunki tej materializacji.
Jawne `null`, puste listy i niezależne pomiary nie są takim brakiem.
Strona bez pola DOB używa istniejącego API wieku i tygodni bieżącej wizyty;
odtworzenie zapisanej wizyty zachowuje jej historyczny wiek.
Po „Nowym pomiarze” bieżący punkt jest archiwizowany także w podstawowym modelu
przed zapisem referencji, również na DocPro bez edytora tej historii.
Jednorazowy zapis korzysta z najnowszej historii i istniejącej funkcji
archiwizacji; zmiana podstawy, pacjenta lub sekwencji unieważnia oczekującą
transakcję. Nie kopiuje całej historii zaawansowanej na niezależną podstawową.

`vilda_persist_runtime.js` przyjmuje zapisany kontekst wizyty przed odtwarzaniem
pól i przeliczaniem wieku. Brak `lastLoadedData` przed pierwszą próbą odtworzenia
lub podczas trwającego odtwarzania nie usuwa zachowanego `loadedComparisonData`.
Pusta kontrolka podczas startu strony nie oznacza wyczyszczenia danych pacjenta.

### Przypomnienia B2.2

Czytelny blok `P-PRZYPOMNIENIA-B22` w `vilda_auth_ui.js` i osobny
`vilda_reminders.css` obsługują małą kartę oraz pełny widok lista/szczegóły.
Pełny widok otwiera wyłącznie świadome działanie użytkownika (`force: true`):
dzwonek, powiększenie albo wybranie pozycji. Logowanie, zegar i synchronizacja
nie otwierają go na żadnym urządzeniu. Historyczne preferencje pozostają w danych,
ale nie służą już jako bramka automatycznego otwarcia.

Filtry Wszystkie/Zaległe/Dziś/Oczekujące wyniki liczą wszystkie pasujące wpisy,
również przyszłe w odpowiednich filtrach. Dzwonek nadal liczy sprawy z terminem
do dzisiaj. Odczyt korzysta z natywnego `listPatientNotesDueByDate`, a historia
z `listPatientNotesInRange`. Widok nie ma własnej bazy przypomnień. Na telefonie
lista i szczegóły są osobnymi krokami; natywny dialog otwiera się w powłoce,
uwzględnia widoczną wysokość i znika wraz z treścią roboczą po blokadzie sejfu.

`VildaVault.saveReminderOutcome` zapisuje wykonanie, otrzymanie opisu wyniku lub
przełożenie terminu. Pierwotna treść i historia pozostają w notatce pacjenta;
opcjonalny kolejny krok i wynik opisowy są powiązanymi notatkami tego pacjenta.
Metadane `reminderContext` są częścią zaszyfrowanego `bodyCipher`, nie preferencji
ani jawnych rekordów. Przygotowanie szyfrogramów nie zapisuje danych. Adapter
`commitReminderForUser` sprawdza właściciela, rewizję i nagrobki, a następnie
zapisuje komplet atomowo (jedna transakcja IndexedDB lub wymiana mapy adaptera
pamięciowego). Identyfikator operacji z odciskiem treści daje bezpieczne ponowienie.
Konflikt zachowuje wpisany formularz zamiast nadpisywać nowszą notatkę.
Wołający podaje obok `baseRev` chwilę zapisu wiersza (`baseUpdatedAtISO`); przy niej
konflikt wykrywa inna chwila zapisu notatki w sejfie (scalanie przy równym `rev`
podmienia treść bez zmiany numeru), a transakcja sprawdza `rev` świeżo odczytany
pod blokadą notatki (E3-PR0b2a, P-KONFLIKT-ZAPISU-NOTATKI). Od E3-PR0b2b wołający podaje też wiersz (`baseNote`);
przy innej chwili zapisu ta sama widoczna wersja (ratunek D-21, import karty) nie jest konfliktem
(P-NOTATKA-POZNIEJSZA).

Ustalony termin badania/wizyty jest osobną informacją w treści notatki, niezależną
od `dueDateISO` przypomnienia. Data otrzymania opisu wyniku nie jest datą pobrania
materiału; wynik opisowy nie trafia do liczbowych serii laboratoryjnych.

**Terminarz i wybór osoby.** Formularz „Dodaj termin” odkłada szkic wybranego pacjenta
przy pierwszej zmianie tekstu wyszukiwania lub przy bezpośrednim wyborze innego wiersza.
Powrót do tej samej osoby po identyfikatorze przywraca jej tytuł, szczegóły kliniczne,
termin, kategorię, przypomnienie i parametry podania. Do pełnego edytora trafia
tylko bieżący szkic z jego opisem, kategorią, lekiem i odstępem ponownej kontroli.
Potwierdzenie odbiorcy nadal obowiązuje przed zapisem. Zajęcie ma własny tytuł
i termin. Po zmianie osoby wygasa też zgoda na umówienie w dniu nieobecności oraz
rozpoczęte wcześniej otwieranie pełnego edytora. Przy ręcznie wpisanej osobie bez
identyfikatora zmiana nazwy po uzupełnieniu szczegółów wymaga potwierdzenia ich wyczyszczenia.

Lista oczekujących rozdziela notatkę i priorytet według identyfikatora pacjenta.
Nazwa procedury i harmonogram dotyczą całej listy. Szkice obu formularzy istnieją tylko
w pamięci danego okna edycji. Zapis zamyka to okno i dotyczy tylko bieżącej osoby.
Anulowanie, przekazanie do pełnego edytora i zakończenie sesji także kończą dostęp
do odłożonych szkiców. Ponowne „Dodaj termin” zaczyna się od pustego formularza.

**Terminarz i serie.** Przed pokazaniem podpowiedzi o kolejnej wizycie, przedłużeniem
lub usunięciem serii sprawdź jej wszystkie wpisy, także poza wybranym zakresem dat.
Wpisy muszą mieć ten sam identyfikator pacjenta. Przy osobach spoza kartoteki sprawdź
też nazwę, a przy zajęciach i nieobecnościach kategorię. Gdy nie da się potwierdzić
zgodności, zachowaj wpisy i pozwól sprawdzić je pojedynczo. Zwykła edycja nie przenosi
wpisu do innej kartoteki. Kontrolowane scalanie kartotek ma odrębną ścieżkę.

W otwartym formularzu Terminarz pamięta parametry próby, wybrane daty oraz identyfikatory
i wersje zapisanych terminów. Po przerwaniu serii ponowny zapis uzupełnia brakujące dni
tylko przy niezmienionym planie. Jeżeli zaginęło potwierdzenie, sprawdza treść i wersję
utworzonego wpisu. Zmiana lub usunięcie już potwierdzonego terminu wstrzymuje ponowienie.
Każdy termin ma osobny zapis. Zamknięcie formularza kończy próbę i pozostawia zapisane
dni w kalendarzu. Zakres nieobecności powyżej 120 dni wymaga poprawienia przed zapisem.
Skrócenie istniejącej nieobecności usuwa zbędne dni dopiero po zapisie
pozostałych dni i sprawdzeniu wersji usuwanych wpisów.

**Szukaj → Terminarz (PR3).** Indeks i podgląd Szukaj korzystają z aktualnych
rekordów sejfu; snapshot powrotu zawiera tylko skalarny stan UI, bez wierszy
indeksu i danych źródłowych. AuthUI jest właścicielem jednego biletu powrotnego.
`VildaTerminarz.openEvent()` odczytuje wskazaną notatkę i aktualny zakres
kalendarza, otwiera lokalny dzień `dueDateISO` oraz wyróżnia widoczny blok
dokładnego `noteId`. Obrys i pasek pełnego tytułu/osoby/godziny są stanem
prezentacji; nie otwierają edytora i nie zmieniają wpisu. Brak celu pozostawia
komunikat i powrót. Odczyty, zaznaczenie i fokus są chronione przed nowszą
intencją, zmianą sesji i spóźnioną odpowiedzią wcześniejszego zakresu.

W powłoce bilet pozostaje w RAM najwyższego AuthUI. Router akceptuje tylko
bieżący deskryptor tego właściciela do trasy `terminarz`, przekazuje go również
przez odroczone Wstecz i przy powrocie pokazuje zapamiętaną trasę źródłową.
Zwykła nawigacja nadal kasuje stary kontekst. Dostarczony cel ma guard
`isCurrent()` powiązany z konkretną intencją, widoczną ramką, jej dokumentem
i generacją; identyczny href nowej intencji nie ożywia starego odczytu.

Na stronach samodzielnych `vilda_search_navigation.js` ładuje się po adapterze
pamięci i sejfie, przed AuthUI, także w stosach leniwego ładowania. Używa
istniejącego szyfrowania sejfu oraz adapterowego `getStorage('session')`.
Odtworzenie sesji zachowuje dozwolony transport; świeże logowanie i nowa epoka
UI go unieważniają. Kalendarz czyta go bez zużycia, a aktywna strona źródłowa
zużywa raz przed odtworzeniem Search. Powrót obsługuje również Browser Back
bez BFCache i źródło/kalendarz w tym samym pliku. URL i `history.state`
zawierają wyłącznie metadane nawigacji, bez zapytania i treści pacjenta.

Inwentaryzacja pamięci tego transportu — oba klucze należą do UI konta/karty
przeglądarki, nie do sesji formularza pacjenta ani synchronizacji:

| Klucz | Pamięć i zawartość | Czas życia i czyszczenie |
|---|---|---|
| `vilda-search-navigation-v1` | Sesyjny stan UI konta i karty przez `getStorage('session')`: wyłącznie `{iv,data}`. Tryby cloud-only i jednorazowy używają istniejącego prefiksu `veph:s:` natywnego `sessionStorage`; rzeczywisty fallback pamięciowy jest odrzucany. | Jeden szyfrogram o ograniczonym rozmiarze, ważny 30 minut od utworzenia, bez przedłużania. Zużycie źródła, nowa intencja, blokada, świeże logowanie, gość i czyszczenie użytkownika usuwają lub unieważniają poprzedni kontekst. |
| `vilda-search-navigation-session-v1` | Globalny natywny `sessionStorage` tej karty, poza prefiksami trybów: wyłącznie losowa epoka UI, bez konta i pacjenta. | Należy do epoki UI, nie do pacjenta. Zużycie biletu lub granica sesji/intencji kasują znacznik; nowy transport tworzy nowy. Wspólna epoka uniemożliwia odtworzenie szyfrogramu z dawnego prefiksu po zmianie trybu. |

Nie ma zapisu do `localStorage`, preferencji ani rekordów klinicznych.
Operacje asynchroniczne sprawdzają istniejącą granicę sesji sejfu, konto,
kartę, epokę UI i tożsamość szyfrogramu. Opuszczenie dokumentu (`pagehide`) anuluje
trwającą kryptografię, lecz zachowuje wcześniej zatwierdzony transport.
Szczegóły zachowania i granic: `docs/REMINDERS_SEARCH.md`.

### Szyfrowane zamiary GH i wczytania pacjenta

`vilda_ui_intents.js` jest leniwym transportem UI: samo załadowanie nie czyta
konta, nie odblokowuje sejfu ani nie uruchamia odtwarzania. Korzysta wyłącznie
z publicznych `encryptPayloadForCurrentUser` / `decryptPayloadForCurrentUser`.
Natywny zapis pacjentów, notatek, preferencji i synchronizacja pozostają poza
transportem. Czytelny, odwracalny delta-hook Auth znajduje się w
`tools/private-ui-intent-auth-hooks.mjs`; jego odwrócenie daje dokładny Auth
po scaleniu #995 i zatwierdzonych zmian Home/B1. Hook prezentacji Przypomnień
odwraca się niezależnie, także po tej zmianie bezpieczeństwa.

| Klucz | Zawartość i właściciel | Zużycie |
|---|---|---|
| `vilda:gh-jump` | Natywny `sessionStorage` wspólny ramek tej karty; wyłącznie `{iv,data}`. W szyfrogramie: konto, karta, cel i oryginalny czas kliknięcia. | Natywne 60 sekund od kliknięcia, bez przedłużania przez kryptografię. Dokładny szyfrogram jest zużywany dopiero przed natywną decyzją o niezapisanych danych lub podświetleniem punktu; oczekiwanie na tę decyzję po zużyciu nie dostaje nowego TTL. |
| `vilda:pendingPatientLoad` | Ten sam natywny backend i klucz, wyłącznie `{iv,data}`; identyfikator pacjenta zachowany bez normalizacji, także z importu. | Jak wcześniej: bez TTL. Odtworzenie starszej sesji głównej kończy się przed przechwyceniem nowej operacji zaakceptowanego wczytania; zużycie następuje przed natywnym odczytem pacjenta. |
| `vilda-session-unsent-v1:<strona>` | Natywny `sessionStorage` tej karty, tylko „Komputer w pracy” i „Zaloguj jednorazowo” na koncie PRO: identyfikator konta pod nazwą strony, bez danych pacjenta. | Powstaje przy zmianie, której serwer jeszcze nie potwierdził. Usuwa go potwierdzenie, blokada i wylogowanie; po odświeżeniu przejmuje go strona główna (P-WYSLANIE-POTWIERDZONE). |
| `vilda:ui-intent-epoch:v1` | Wyłącznie publiczna losowa epoka UI, bez identyfikatorów i danych. | Granice konta/sesji unieważniają oba rodzaje zamiaru. |
| `vilda:ui-intent:<kind>:v1` | Wyłącznie publiczny losowy nonce rezerwacji jednego rodzaju zamiaru. | Rezerwacja przed `await` ustala ostatnie kliknięcie między ramkami. Starsze zakończenie nie zastępuje ani nie usuwa nowszego. |

Producent czeka na zatwierdzony szyfrogram i sprawdza właściciela przed tą samą
natywną nawigacją. Konto, odblokowanie, referencja sejfu, jego nieprzenośny token
sesji, dokument, backend, karta, epoka, publiczny tryb pamięci, rezerwacja oraz
aktualność źródła są sprawdzane przed i po asynchronicznej kryptografii.
Token sejfu i klucze nie są serializowane. `current()` pozostaje czystym
sprawdzeniem. Gdy po zatwierdzeniu źródło przestaje być aktualne albo nawigacja
się nie powiedzie, producent jawnie wycofuje własny szyfrogram przez
`receipt.discardExact()`. Pomija to wyłącznie wygasły kontekst UI; wszystkie
pozostałe strażniki właściciela, sesji, rezerwacji i dokładnego raw nadal
obowiązują. Wycofanie nie usuwa nowszej intencji. Nie wykonuje się go w
`finally` ani automatycznie przy `pagehide`.

Lista pacjentów na stronie bez formularza jawnie wybiera opcjonalny protokół
publikacji UI. Domyślne callbacki nadal otrzymują dokładnie dwa argumenty i
zachowują zwracany wynik. Callback z protokołem rejestruje aktywację wyłącznie
podczas swojego synchronicznego wywołania; okno rejestracji potem się zamyka.
Po natywnym zdarzeniu wczytania, zamknięciu karty i istniejącym kroku `BdPo`
może wystartować szyfrowanie, jeżeli pierwotny sejf, konto, nieprzenośny token,
dokument i trasa wciąż są aktualne. Dopiero wtedy przechwytywany jest końcowy
kontekst źródłowego UI. Brak protokołu kończy się istniejącą wskazówką
odświeżenia, bez zastępczego zapisu. Nie ma oczekiwania pomiędzy publikacją a
tym sprawdzeniem ani ogólnego wyjątku dla zdarzeń zmiany pacjenta.

Prawidłowy odczyt nie zużywa zamiaru; osobny synchroniczny CAS zużywa
wyłącznie sprawdzony szyfrogram. Jeżeli UI zostaje zastąpione podczas
deszyfrowania lub tuż przed kontynuacją konsumenta, porzucony odczyt wycofuje
wyłącznie swój dokładny szyfrogram. Nadal musi pasować pierwotny właściciel,
token, epoka, generacja dokumentu, rezerwacja i raw; dlatego opuszczenie
dokumentu oraz nowsze zastępstwo zachowują własne przekazanie. Stary plaintext jest
wycofywany przez CAS, nigdy migrowany ani zapisywany ponownie. Nie ma fallbacku
z jawnymi identyfikatorami. Cel B przy pacjencie A lub pustym formularzu pozostaje
prawidłowym przekazaniem; transport nie wymaga zgodności celu z formularzem.

Auth czyści transport przy rzeczywistym `onLock`, świeżym `onUnlock` i zmianie
poświadczeń; natywny trigger `restore` go zachowuje. Publiczny
`Sync.onSyncStart({operation:'revoke'})`, istniejący między dokumentami znacznik
`vilda-sync-revoked-v1:` oraz obsługiwany przełącznik trybu w Ustawieniach
unieważniają epokę. Opcjonalny hook UI nie może zatrzymać natywnego ustawienia
trybu ani obsługi logowania. `pagehide` anuluje wyłącznie lokalną trwającą
operację, zachowując zatwierdzony zamiar do zwykłej nawigacji. Gotowość Auth
pozostaje obowiązkiem konkretnego konsumenta; helper nie oczekuje globalnie na
`isBootReady`, co wewnątrz boot mogłoby zablokować jego własne zakończenie.

Granica gwarancji: świeży konsument porównuje publiczny bieżący tryb z kopertą,
a obserwowane hooki UI unieważniają zatwierdzony zamiar. Bezpośredni publiczny
`rotateSyncIdentity` oraz historia trybu A→B→A poza tymi obsługiwanymi hookami
nie mają ogólnego publicznego zdarzenia; helper nie odczytuje prywatnego SIS
ani nie obiecuje wykrycia takiej historii między dokumentami. Natywny token
zatrzymuje takie zmiany w operacji trwającej. Przy całkowicie niedostępnej
pamięci czyszczenie zwraca niepowodzenie i unieważnia stan lokalny; nie da się
wtedy zagwarantować zapisu unieważnienia w innym dokumencie.

Wspólny generator identyfikatorów Przypomnień zachowuje `crypto.randomUUID`;
awaryjna ścieżka używa 128 bitów z `getRandomValues` i formatu UUIDv4. Nie ma
`Math.random` ani zegara. Zmienia wyłącznie świeżo generowany identyfikator,
bez przepisywania istniejących ID, prefiksów ani pól DTO. Natywne cykle retry
pozostają: wynik zachowuje operationId dla tej samej sygnatury, zmiana żądania
otrzymuje nowy ID, a nowe przypomnienie zachowuje noteId przez całe życie
formularza. Brak WebCrypto kończy otwarcie formularza przed natywnym zapisem.

**Aktualność Search (PR4).** `vilda_global_search.js` utrzymuje jeden rejestr
hooków na sejf oraz refcount kontekstów okna/dokumentu. Aktywne usługi odbierają
istniejące `vilda-notes`, `vilda-note-changed-ping-v1` i `vilda:sync-merged`.
Nowy niekliniczny `changeId` łączy lokalny callback oraz oba transporty tej
samej operacji. Drugi argument callbacka niesie tę samą zamrożoną kopertę;
pierwszy argument i kolejność odbiorców pozostają zachowane. Zapis/usunięcie
nagłówka pacjenta publikuje sygnał dopiero po udanej operacji. Koperta zawiera
typ, czas, nadawcę, akcję i niejawny identyfikator operacji, bez danych pacjenta.
Odbiór nie rozgłasza wiadomości ponownie i czyta wyłącznie własny bieżący sejf.
Po ostatnim `destroy()` usuwa kanał, listenery i pamięć deduplikacji.

Search przekazuje `strict: true` oraz predykat aktualności generacji do
`listPatients`, `listExternalPatients`, `listAllPatientNotes` i `listCarePlans`.
Ścisła ścieżka nie zamienia wyjątku odczytu na placeholder; domyślni konsumenci
zachowują dotychczasowy kontrakt. Sesja sejfu jest sprawdzana niezależnie od
predykatu przed i po odczytach/odszyfrowaniach. Błąd nie zatwierdza częściowego
cache, a retry czyta wszystkie źródła ponownie. Nowa generacja lub zamknięcie
widoku zatrzymują kolejne operacje starego odczytu. Indeks nie czyta migawek
klinicznych i pozostaje w RAM. Nie należy utożsamiać generacji indeksu
z epoką UI ani usuwać szyfrowanego biletu powrotu podczas odświeżenia danych.

`matchedDate` jest projekcją konkretnego zapytania, bez mutacji cached rows.
Filtr czasu zachowuje OR po zapisanych datach, a status pozostaje niezależny.
Widok wyjaśnia pasującą datę i ponawia filtrowanie przy lokalnej północy oraz
po wznowieniu, bez invalidacji danych i ponownego odszyfrowania. Timer bierze
następną lokalną datę, uwzględnia DST i jest usuwany po ukryciu/zamknięciu.
Fizycznie ukryta ramka powłoki zachowuje aktywny inline Search, zamiast
niszczyć go po powiadomieniu danych. Wyjątek wymaga nadal aktualnego
właściciela i kwalifikacji widoku; blokada, zmiana epoki/konta, odłączenie
DOM i utrata PRO/layoutu uruchamiają dotychczasowe czyszczenie.
Szczegóły semantyki oraz regresji: `docs/REMINDERS_SEARCH.md`.

### Podgląd siatki podczas nowego pomiaru

Przypomnienia w `vilda_auth_ui.js` mają osobny, czytelny blok `P-PRZYPOMNIENIA-STAN`.
Numer żądania i tożsamość konta/sejfu blokują spóźnione odpowiedzi w karcie oraz
pełnym arkuszu. Błąd jest odrębny od pustej listy i pozwala ponowić odczyt;
dzwonek w `vilda_chrome.js` nie zapisuje wtedy fałszywego zera w pamięci sesji.
Akcje i zdarzenia danych korzystają ze wspólnego harmonogramu. Zdarzenia układu
wykonują sam pomiar wysokości, a rezerwacja miejsca siatki blokuje nowe odczyty
ukrytej karty. Zwolnienie miejsca uruchamia dotychczasowy sygnał odświeżenia.
Stan ten nie zawiera trwałej kopii notatek i nie zapisuje danych pacjenta.

`index.html` i `docpro.html` wczytują czytelne moduły `vilda_centile_live_*`:

- `data` buduje zamrożoną migawkę zapisanej osoby i bieżącej wizyty. Jawny wybór
  „Nowy pomiar”, wiek poniżej 216 miesięcy, właściciel ramki i odblokowany vault
  są warunkami odczytu. Token w RAM obejmuje pacjenta, sekwencję wczytania i cykl
  życia; spóźnione odpowiedzi nie trafiają do widoku. Robocza historia, także
  celowo pusta, ma pierwszeństwo przed osią pomiarów vaulta.
- `render` pobiera modele rzeczywistych generatorów przez opcje `modelOnly` oraz
  `growthData`. Krzywe, zakresy, deduplikacja pomiarów i statystyki pozostają
  odpowiedzialnością istniejących funkcji. `preview(snapshot)` pobiera tylko modele
  wybranego źródła, bez płócien i Kreatora. Pełny `render(snapshot)` zachowuje
  eksportowe siatki; `computeSnapshotLayout` Kreatora pracuje na kopii adnotacji,
  bez podmiany globalnego pacjenta i zapisu geometrii.
- `preview` prezentuje dostarczone próbki jako SVG: centyle 3/50/97, jasne pasmo
  i wyróżniony przebieg pacjenta. Wielkość tekstu i grubość linii odpowiadają
  pikselom ekranu, a zakresy osi pochodzą z modelu, bez autozooma.
- `view` dopasowuje SVG do miejsca karty, a na pełnym ekranie rysuje oba płótna
  z jednolitą skalą. Odczyt, przypięcie i klawiatura korzystają ze wspólnego
  modelu punktów; wybór widoku i wskaźnik nie są danymi pacjenta.
- `colors.placeLabel` dobiera miejsce etykiety wartości wspólnie dla podglądu
  i pełnego widoku. Sprawdza wszystkie punkty i odcinki przebiegu pacjenta
  z marginesem dla ich grubości; po zmianie rozmiaru ponawia dopasowanie.
  Gdy brakuje wolnego miejsca, wartość pozostaje w nagłówku poza wykresem.
  Nie przesuwa pomiarów, nie zmienia osi ani nie ukrywa przebiegu pod etykietą.
- `panel` montuje kartę tylko przy rzeczywistych dwóch kolumnach formularza.
  Zastępuje Przypomnienia na Start; w DocPro wypełnia wolne miejsce. Wysokość
  odpowiada formularzowi ze zwiniętym pokwitaniem, z uwzględnieniem paska statusu.
- `host` jest też w `app.html`. Przenosi tę samą kartę DOM do modalnego dialogu
  powłoki, zachowując położenie iframe. Po zamknięciu przywraca kartę i fokus.
  Zmiana pacjenta, blokada lub ukrycie ramki natychmiast usuwa stary podgląd.
  Rzeczywista aktywność w dialogu korzysta z `VildaAuthUI.recordActivity` obu
  dokumentów. Od P-BEZCZYNNOSC-KARTA każde takie wywołanie odświeża też
  pozostałe dokumenty karty. Automatyczny render, resize i scroll nie
  podtrzymują sesji.

Dla populacji DS migawka niesie `source: 'DS'` oraz odrębne `requestedSource` z preferencją OLAF/Palczewska/WHO. Populacja jest częścią tożsamości migawki. `VildaDsSource.getState()` udostępnia potwierdzoną osobę, gotowość i populację; sygnał `vilda:ds-source-state` kończy oczekiwanie adaptera. Nowy właściciel czeka na odczyt rozpoznania, a odświeżenie tej samej potwierdzonej osoby zachowuje podgląd. Błąd odczytu nowej osoby nie dopuszcza siatki poprzedniej; ponowienie korzysta z natywnego źródła. `VildaDsCentileModels.build()` udostępnia model istniejącego generatora Zemel 2015 bez tworzenia płótna, więc zarówno SVG, jak i pełny ekran korzystają z tych samych krzywych. Brak danych DS nie uruchamia źródła populacji ogólnej. Wzrosty rodziców pozostają tekstem; znacznik MPH nie jest nanoszony na siatkę DS. Kontrakt kliniczny i zakresy: P-DS-LIVE w `docs/clinical/ALGORITHMS.md`.

Kreator PRO dla potwierdzonej populacji DS korzysta z `VildaDsCentileModels.build` i wspólnego `VildaPublicationCreator.buildDsPageCanvas` dla podglądu i PDF. Krzywe Zemel oraz istniejące konteksty zapisu adnotacji są niezależne: DS nie nadpisuje preferencji OLAF/Palczewskiej ani ich geometrii używanej do migracji dawnych przesunięć. Dotychczasowe eksporty DS w Start i DocPro delegują do tego samego producenta strony. Nie dodano nowego magazynu ani tabel norm. Dokładne kotwice integracji w artefaktach sprawdza `node tools/apply_zemel_creator.mjs --check`; kontrakt opisuje P-KREATOR-ZEMEL w `docs/clinical/ALGORITHMS.md`.

Podgląd nie tworzy pełnych grafik ani nie przygotowuje ich w czasie bezczynności.
Dopiero jawne powiększenie uruchamia `render` z `deferContentBounds`, a potem
`prepareContentBounds` wyznacza dokładne marginesy przez małe odczyty pikseli.
Przycisk wcześniej pokazuje stan przygotowywania. Dialog otwiera kompletny
zestaw, więc skala nie zmienia się w trakcie jego animacji. Pełny widok zachowuje
wszystkie krzywe, zakresy, adnotacje, rodziców oraz MPH tam, gdzie ma interpretację dla wybranej populacji. Zmiany zatwierdzone przy
otwartym dialogu przygotowują komplet zastępczych grafik, zachowując poprzednie
do zakończenia przycinania. Zamknięcie przywraca SVG jeszcze przed odsłonięciem
karty i zwalnia pełne płótna; ponowne powiększenie tworzy je na żądanie.

Token pacjenta oraz rewizja żądania unieważniają spóźnioną grafikę, również po
zmianie źródła lub wartości u tej samej osoby. Escape, zamknięcie i zmiana
kontekstu anulują przygotowywanie. Kliknięcie powiększenia bezpośrednio po
opuszczeniu pola najpierw przyjmuje oczekujące zatwierdzenie. Błąd przygotowania
pełnego ekranu pozostawia dostępny podgląd i możliwość ponowienia. Samodzielne
wywołanie pełnego renderera bez `deferContentBounds` zachowuje synchroniczny
kontrakt. Sygnały zakończenia odtwarzania uruchamiają odświeżenie w najbliższej
klatce; zwykłe zdarzenia nadal są scalane. Wszystkie bramki właściciela,
odtwarzania i zatwierdzenia pomiaru pozostają obowiązujące.

Miejsce podglądu ma osobny cykl życia: oczekiwanie, gotowa siatka, potwierdzony
brak zastosowania i błąd odczytu. Oczekiwanie na odtworzenie sesji, dane pacjenta
lub zakończenie odświeżania nie oznacza braku zastosowania. W dwóch kolumnach
neutralna karta rezerwuje wtedy miejsce siatki; Przypomnienia wracają dopiero po
potwierdzeniu, że podgląd nie dotyczy bieżącego kontekstu. Dokument, w którym
nie wybrano jeszcze żadnego pacjenta, nie rezerwuje miejsca nawet podczas
odtwarzania formularza gościa. Błąd pozostaje w tym
miejscu z możliwością ponowienia odczytu. Rezerwacja miejsca jest oddzielona od
klasy aktywnej siatki, która steruje m.in. obsługą Enter w polach pomiaru.
Dotychczasowy wykres można zachować podczas odświeżania wyłącznie przy nadal
ważnym tokenie tej samej osoby i wizyty. Unieważnienie właściciela natychmiast
usuwa obraz i zamyka powiększenie; neutralna karta nie zawiera danych pacjenta.
Spóźniona odpowiedź odczytu nie może przywrócić starego obrazu ani Przypomnień.

Przy pierwszym oczekiwaniu karta pozostaje neutralna, bez tekstu i komunikatu
czytnika ekranu. „Wczytywanie siatki…” pojawia się dopiero po 1200 ms ciągłego
oczekiwania, liczonego od wczesnego bootstrapu; przejęcie przez panel i ponowne
odczyty nie rozpoczynają tego czasu od nowa. Błąd, ponowienie oraz informacja
o konieczności zakończenia edycji pozostają dostępne od razu. Gotowy podgląd
pojawia się od razu, bez animacji przezroczystości i bez dodatkowego opóźnienia.
Kolejne odświeżenia zachowują bieżący obraz do uzyskania nowego modelu.
Dotychczasowe animacje otwierania i zamykania pełnego ekranu należą do `host`.

Początkowa osłona miejsca siatki obejmuje także „Podsumowanie wyników”, które
może odtworzyć się przed niezależnym odczytem porównania pomiarów. Ukrywa je
tylko podczas startu i pierwszego oczekiwania bez aktywnej siatki; gotowość,
błąd lub brak zastosowania przywracają zwykłe reguły widoczności podsumowania.
W DocPro kontener siatki poprzedza podsumowanie w DOM. Prawidłowe podsumowanie
bez wcześniejszego pomiaru pozostaje pod siatką, a spóźnione porównanie nie
przesuwa jej ani nie zmniejsza dostępnej wysokości.

Podczas serii programowych zmian pól panel grupuje pomiary układu w jednej
klatce. Unieważnienie operacji i usunięcie obrazu innego pacjenta pozostają
synchroniczne. Pierwsze zarezerwowanie miejsca od razu ustala wysokość neutralnej
karty; kolejne komunikaty nie wymuszają ponownego układu po każdym polu.
Przed publikacją obrazu i powiększeniem nadal sprawdzany jest bieżący układ.

Moduły nie wywołują kolektora/zapisu pacjenta, nie uruchamiają przeliczenia i nie
przechowują podglądu w magazynach przeglądarki. Odświeżenie po obliczeniu korzysta
z `VildaUpdateHooks`; zmiana adnotacji ogłasza `vilda:centile-creator-changed`.
Podczas edycji głównych pól `height` i `weight` podgląd zachowuje zatwierdzoną
migawkę. Opuszczenie pola lub Enter zatwierdza wyłącznie to pole; następne
pisanie znów czeka na zakończenie edycji. Bramka obejmuje także `after-update`
i odczyty asynchroniczne, aby pośrednie wyniki kalkulatora nie rysowały siatki
przy każdej cyfrze. Stan edycji należy do tokenu wizyty i istnieje tylko w RAM;
unieważnienie pacjenta nadal działa natychmiast. Zwykłe liczenie, zapis oraz
programowe odtworzenie formularza zachowują własny cykl życia. Autozoom nie
jest częścią tej zmiany. Szczegóły: `P-SIATKA-PO-EDYCJI` w dokumentacji klinicznej.
Eksport bez nowych opcji zachowuje dotychczasową ścieżkę. Szczegóły prezentacji
i zakresu: wpis `GROWTH-LIVE-PANEL` w `docs/clinical/ALGORITHMS.md`.

Rozszerzenia zminifikowanych generatorów odtwarza idempotentny
`node tools/apply_centile_live_models.mjs` (`--check` sprawdza unikalne kotwice).
Statyczne style panelu należą do arkusza komponentu. Dwa nowe wpisy inwentarza
`style-elementow.json` dotyczą wyłącznie zmiennych CSS z mierzoną w pikselach
wysokością formularza i miejsca karty podczas przenoszenia do dialogu. Pozostałe
przełączenia wyglądu hosta używają klas, zachowując zastane style dokumentu.

### Grupowanie prezentacji wyników podczas odtwarzania

`VildaHtml.withResultRefreshBatch` wyznacza wyłącznie synchroniczny zakres
odtworzenia wspólnego stanu albo głównej sesji. Wewnątrz niego
`refreshResult` zachowuje ostatnie żądanie prezentacji każdej karty wzrastania.
Po wyjściu z zewnętrznego zakresu wykonuje cały blok: budowę HTML, podmianę
wyniku, przypięcie obsługi elementów i oznaczenie wyniku. Żądanie wyczyszczenia
zastępuje wcześniejszy wynik tak samo jak następny poprawny wynik. Poza
odtwarzaniem prezentacja pozostaje natychmiastowa.

Obliczenia, przypisania modeli, obie fazy odtwarzania historii, identyfikatory
wierszy, synchronizacja i blokady zapisu zachowują swoją kolejność. Dotyczy to
także funkcji, które pozornie tylko odświeżają kontrolki, ale zmieniają zapisany
stan wiersza (`analysisOpen`). Kolejka prezentacji kończy się przed powrotem
z funkcji odtwarzającej; nie zawiera timerów ani zadań przenoszonych do kolejnej
wizyty. Wyjątek nie pozostawia aktywnego zakresu, a odłączony kontener nie jest
ponownie montowany. Rozszerzenia artefaktów odtwarza idempotentny
`node tools/apply_restore_result_batching.mjs`; `--check` weryfikuje jednoznaczne
kotwice. Nie zmieniają wzorów ani danych referencyjnych.

Ten sam zakres obejmuje trzy dalsze synchroniczne odtworzenia zapisu
(P-GABINET-OTWARCIE-KARTY). W `vilda_home_encounter.js` są to dwa przebiegi
otwarcia karty w Gabinecie: przyjęte wczytanie (`apply` w `loadVisit`) oraz
natywne „Odtwórz” po wyborze karty (`consumeChoice`). Wybór „Nowa wizyta”
pozostaje natychmiastowy. W `vilda_dob_age.js` zakres obejmuje przyjęcie daty
urodzenia z wczytanego rekordu (`przyjmijZWczytanego`) i kończy się przed
ogłoszeniem `vilda:dob-restored`. Ręczny wpis daty i odtworzenie z bloba sesji
(`setFromSession`) zostają natychmiastowe. Błąd rysowania karty po zakończonym
przebiegu trafia do dziennika i nie unieważnia wczytania. Wcześniej takie błędy
pochłaniały `try/catch` kroków wczytania albo granica `dispatchEvent`.
`VildaSummaryLayout.refresh()` zgłasza pomiar układu podsumowania jako wynik
`summary-layout`. Wewnątrz zakresu pomiar wykonuje się raz, po prezentacji
kart. Poza zakresem, czyli przy edycji, zmianie rozmiaru lub wyborze zakładki,
działa natychmiast jak dotąd. Wyjątek odroczonego pomiaru trafia do dziennika.

Przy odtwarzaniu pełnej sesji własne pole `intake.history` z wartością `null`
lub tablicą ma pierwszeństwo przed przejściowym `window.intakeHistory`:
`applyLoadedData` przekazuje je jawnie do `rehydrateIntakeFromState`.
`null` i `[]` oznaczają brak zapisanej historii, więc pośrednie przeliczenie
starszych wspólnych danych nie może dopisać ich jako pomiaru historycznego.
Przy zapisie `null` w `window.intakeHistory` znaczy tylko „nie policzono”:
obliczenie jeszcze trwa albo karta „Szacowane spożycie energii” jest zwinięta
i pusta, więc nie ruszyło. `collectUserData` bierze wtedy historię z wierszy tabeli
i bieżącego pomiaru (P-SPOZYCIE-F5). Policzona tablica, także `[]`, ma pierwszeństwo.
Wyjątek: tablica z `window.vildaOutdatedIntakeHistories`, czyli wynik sprzed usunięcia
lub zmiany wiersza. Do końca obliczenia ustępuje wierszom tabeli (P-SPOZYCIE-F5-WIERSZ).
Przy pełnych danych bieżący wiersz korzysta z wieku, wzrostu i masy
z `user` tego samego zapisu. W trakcie F5 widoczny wiek z daty urodzenia może
jeszcze odnosić się do dzisiaj. Lista zachowuje liczność wcześniejszych
obserwacji. Na bieżący wiersz przeznacza najwyżej jedną identyczną kopię bez
własnej tożsamości. Przy braku pełnych danych zapisanej osoby zachowuje
wszystkie poprawne wiersze jawnej historii.
Brak pola, nieobsługiwany typ, zwykły import i wywołanie bez opcji zachowują
dotychczasowy fallback. Bez `intakeMeasurements` odtworzenie tabeli nie zmienia
historii innych paneli. Pierwszeństwo dotyczy odczytu, bez wstępnego nadpisania
globalnej historii lub mutacji danych wejściowych.

Przy starcie z wybranym zapisanym pacjentem pełne odtworzenie sesji czeka,
jeżeli vault jest jeszcze zamknięty i pierwsza próba przywrócenia konta trwa.
Zapobiega to odtworzeniu, a następnie wyczyszczeniu oceny pokwitania przez
prawidłową ochronę danych zamkniętego konta. Oczekiwanie zachowuje istniejącą
blokadę zapisu sesji. Przechowuje wyłącznie token operacji (właściciel, vault,
sekwencja wczytania); po wznowieniu czyta aktualny zapis. Nowe wczytanie,
czyszczenie lub zmiana właściciela unieważniają oczekiwanie. Gotowe konto
i formularz gościa nie dostają dodatkowej bariery.

`vilda:auth-boot-settled` jest wysyłane po ustawieniu gotowości AuthUI, a
`vilda:main-session-restored` po dotychczasowej finalizacji głównej sesji.
Panel siatki obserwuje te granice, zachowując pozostałe warunki gotowości.
`isMainSessionRestorePending()` blokuje także publikację obrazu w krótkim
odstępie między gotowością konta a wznowieniem odtwarzania formularza.

DocPro odtwarza osobno stan własnych kontrolek, w tym `details`; gotowość
konta i głównej sesji nie oznacza zakończenia tego kroku.
`docpro_state_persist.js` udostępnia zamrożony interfejs tylko do odczytu
`window.VildaDocproStatePersistence`: `isReady()` jest prawdziwe po
inicjalizacji i poza własnym odtwarzaniem, a `isRestoring()` wskazuje jego
trwanie. Integracje i testy stabilnego UI DocPro obserwują także tę granicę.
To stan wyłącznie runtime; interfejs nie dodaje zapisów ani timerów
i nie steruje odtwarzaniem.
Stan kart zapisany dla innego pacjenta nie jest odtwarzany i jest usuwany;
gotowość jest wtedy natychmiastowa. Reset pól kart i układu strony przy
zmianie pacjenta wystawia osobny `window.vildaDocproKartyApi`
(`resetFields`, `resetLayout`; P-DOCPRO-PACJENT).

**Odświeżanie formularza DocPro (2026-12-16).** Przy włączaniu blokady wizyty
`vilda_docpro_visit_guard.js` wyszukuje pola i przyciski w całym dokumencie.
W czasie blokady obserwator sprawdza dodane i usunięte gałęzie DOM, zmiany
`readonly` i `disabled` oraz pozycję ostatniego przycisku w oknie usuwania GH.
Gdy kontrolka opuszcza obszar blokady albo użytkownik uzyskuje prawo edycji,
strażnik przywraca ostatnie ograniczenia nałożone przez jej własny moduł.
Każda próba edycji nadal wymaga bieżącego sprawdzenia właściciela wizyty.

Nagłówek odczytuje tożsamość z `getHeaderPatient()`. Dopiero odczyt
`finishReason` w otwartym menu wywołuje sprawdzenie możliwości zakończenia
wizyty. Każdy odczyt korzysta z aktualnego formularza. Zapis i zakończenie
wizyty zachowują własne kontrole przy kliknięciu.

Wspólny `app.js` sprawdza obecność `intakeMeasurements` i `intakeResults`
przed zleceniem i wykonaniem obliczenia spożycia energii. W DocPro brakuje
tej karty, więc oba kroki są pomijane. Na Starcie działają też przy zwiniętej
karcie, w tym przy odtwarzaniu i przekazywaniu historii pomiarów do DocPro.

Samo odtworzenie sesji (`isSessionRestore`) nie rozsyła sygnału nowego wczytania
`vilda:sharedLoadSeq`. Powłoka odpowiada na ten sygnał odtwarzaniem wspólnego
stanu w załadowanych panelach innych niż Start, także w panelu nadawcy. Echo
z DocPro mogło więc zastąpić nowsze pola pełnej sesji starszą kopią wspólną.
Jawne wczytanie pacjenta i przywrócenie zapisu nadal rozsyłają dotychczasowy
sygnał; lokalne zdarzenia zakończenia odtwarzania sesji pozostają aktywne.

Potwierdzenie własnego zapisu i odczyt bieżącego formularza są rozdzielone
(P-ZAPIS-POTWIERDZONY). Sejf udostępnia odłączoną treść rzeczywiście zatwierdzonej
wersji przez dowód związany z wynikiem operacji i sesją konta, przechowywany
wyłącznie w RAM. Importer wiąże go z pacjentem i sekwencją wczytania, a wskaźnik
ustanawia referencję z tej treści. Ponowny odczyt formularza jedynie porównuje
stan; nie może potwierdzić edycji powstałej po zatwierdzeniu. Ogólne powiadomienie
sejfu nie jest takim dowodem. Zapis sprawdza gotowość rzeczywistych producentów
odtwarzania przed zebraniem danych i przed wywołaniem sejfu; zwykły debounce
edycji nie blokuje świadomego zapisu. Mechanizm nie odczytuje ponownie całej
historii pacjenta. Szczegóły i regresje: `docs/clinical/ALGORITHMS.md`.

Po „Zapisz i wyczyść” guard może przekazać wywołującemu potwierdzenie tej samej
operacji w RAM. Menu ponownie sprawdza je przez wskaźnik, zanim wywoła natywny
reset. Pozwala to dokończyć zaakceptowaną akcję, gdy zapis już się zakończył,
a etykieta „Zapisywanie” oczekuje jeszcze na odświeżenie. Trwający zapis,
zmiana konta, dokumentu, trasy lub formularza nadal blokują reset. Nie ma
osobnego zezwolenia dla przycisku menu ani pominięcia ostrzeżenia.

Panel Dokumentów rozróżnia nowe wczytanie od opóźnionego powiadomienia kończącego
operację, z której już go otwarto. To drugie zachowuje okno tylko przy zgodnym
numerze operacji, właścicielu formularza i sesji konta. Dotyczy także oczekującego
ładowania modułów raportu. Nowe wczytanie, zmiana właściciela i pozostałe sygnały
unieważnienia zachowują dotychczasowe zamknięcie panelu.

Zapis wspólnego stanu roboczego w powłoce ma jednego aktywnego autora
(P-SESJA-AKTYWNY-AUTOR). Tożsamość pacjenta nie wystarcza: ukryty panel może
nadal mieć poprzednią wizytę tej samej osoby. Powłoka potwierdza dokument,
trasę i generację aktywacji; panel dodaje generację wczytania/czyszczenia
oraz sesję konta. Kolejki głównej sesji, wspólnego formularza, Klirensu i lustra
pól zachowują ten zakres z chwili planowania i sprawdzają go przed publikacją.
Klirens sprawdza go również przed zebraniem pól, które może zmienić jego lokalną
pamięć wartości; czyszczenie tej pamięci anuluje wcześniejszą kolejkę.
Adapter odrzuca też bezpośredni zapis roboczy nieaktywnego panelu. Zwykłe
przełączenie zakładki przeglądarki nie odbiera praw aktywnemu formularzowi.

Przed zmianą strony powłoka nadal zapisuje wychodzący formularz synchronicznie,
a potem odtwarza stan w docelowym. Przy ponownym wejściu do wcześniej otwartego
panelu odtwarza go także przy niezmienionym odcisku sesji: ukryty model mógł się
zmienić lokalnie bez prawa zapisu. Pozostanie na tej samej trasie nie wykonuje
tego kroku. Powrót nie ożywia wcześniejszych kolejek. Wiadomości lustra niosą jedynie niejawny identyfikator
dowodu w RAM powłoki; odbiorca sprawdza również jego aktualność. Jawne czyszczenie
korzysta z dotychczasowego rozgłoszenia resetu i osobnych metod usuwania stanu.
Pusty odczyt wspólnego formularza nie usuwa istotnej sesji głównej: właściwy
kolektor rozpoznaje ją, a następny etap odtwarza pełny szkic. Jawny reset ma
własną ścieżkę usuwania. Kontrakt referencji rzeczywiście zapisanej wersji
i reguły obliczeń pozostają niezmienione. Strony samodzielne zachowują swoje zapisy; mieszana starsza powłoka
bez protokołu autora korzysta z dotychczasowej ochrony właściciela pacjenta.

### Rozpoznania pacjenta i lokalny katalog ICD-10 (P-ROZPOZNANIA rata 1, 2026-11-24)

Rozpoznanie jest osobną notatką pacjenta kategorii `treatment` z zaszyfrowanym `treatmentContext`
(`schemaVersion: 1`, `kind: 'diagnosis'`; kontrakt: [PATIENT_TREATMENT.md](PATIENT_TREATMENT.md)). Model
(`VildaPatientTreatmentModel`) i magazyn (`VildaPatientTreatmentStore`) są wbudowane w `vilda_vault.js` jako
odwracalna warstwa z czytelnych źródeł `runtime/patient-treatment-v1/`. Ten sam zapis czyta i pisze nowa Karta
pacjenta na gałęzi strony głównej.

Usunięcie rozpoznania (rata 3) to `removeDiagnosis` tego samego magazynu: istniejący aktor notatki sprawdza wersję
i usuwa zapis razem z nagrobkiem w jednym niepodzielnym kroku. Robi to druga, zewnętrzna warstwa sejfu z czytelnego
źródła `runtime/diagnosis-mutation-v1/` — wydanie bez dokumentów wizyt tej samej warstwy, którą ma gałąź strony głównej.

W dotychczasowej Karcie sekcję „Rozpoznania pacjenta” i jej formularz buduje blok `Kr_` w `vilda_auth_ui.js`;
zapis idzie wyłącznie przez magazyn (rewizja, właściciel, sesja sejfu). Wyszukiwanie kodu ma odrębne warstwy:
`vilda_icd10_pl_data.js` (przypięte źródło CeZ i metadane), `vilda_icd10_search.js` (czysty indeks przyjmujący
katalog jako argument) i `vilda_icd10_picker.js` (kontrolka wyboru związana z formularzem). Karta doczytuje te trzy
pliki przy pierwszym otwarciu formularza; tekst wyszukiwania nie jest zapisywany i nie opuszcza urządzenia.
Rozpoznania wszystkich pacjentów odczytuje jeden przebieg `listPatientNotesByCategory('treatment')`.

### 5. Synchronizacja

Publiczne moduły `vilda_sync.js`, `vilda_sync_integration.js` i `vilda_realtime.js` integrują aplikację z opcjonalną usługą synchronizacji. Szczegóły infrastruktury i kod usługi nie powinny być kopiowane do publicznych zgłoszeń.

Zmiana synchronizacji wymaga sprawdzenia co najmniej:

- pracy offline i ponownego połączenia;
- konfliktów oraz usunięć;
- izolacji kart i urządzeń;
- braku ujawnienia danych jawnych;
- kompatybilności ze starszym klientem;
- eksportu i odtworzenia kopii.

Projekt synchronizacji przyrostowej (urządzenie wysyła tylko własne zmiany jako zdarzenia, punkt kontrolny w częściach, dziennik zdarzeń w usłudze) jest opisany w `docs/SYNC_PRZYROSTOWA_PLAN.md` (od 2026-10-07). Wdrożone są: część etapu 0 — P-SYNC-MOST (gzip pełnej wysyłki i limit czasu od rozmiaru) i P-SYNC-KURSOR (kursor `/changes` bez przeskoku na `headSeq`, odstęp po 412) — oraz etap 1 (worker v37a, `/events` wyłączone do 2026-11-12, włączone w E2-W1 zmienną workera). Etap 2 idzie serią uśpionych PR według decyzji właściciela z 2026-10-29 (plan, rozdz. 6). Od E2-PR1 (P-SYNC-STRONY) `vilda_sync.js` umie pobierać dziennik zmian stronami (`/changes?since=N&limit=200`, do 10 stron na pobranie). Od E2-PR1b (P-SYNC-STRONY-DOMYSLNIE) jest to domyślne w trybie „Komputer prywatny” przy `changes-paged` w `GET /v1/health` (jedno żądanie health na kontekst strony, potem co 10 min); `vilda-sync-paged-v1` = "0" (albo `window.VILDA_SYNC_PAGED === false`) wyłącza na urządzeniu, a cofnięcie dla wszystkich to rewert PR. „Komputer w pracy” i „Zaloguj jednorazowo” zostają na dotychczasowej ścieżce (jedna strona legacy, bez health). W tym samym PR (P-SYNC-ODPYTYWANIE-WS) odpytywanie tła: zegar dalej tyka co 10 s, a pobiera co ok. 20 s; przy otwartym WebSocket z `pong` młodszym niż 45 s (`VildaRealtime.isLive()`) i pobieraniu stronami (`VildaSync.isPagedActive()`) zegar pobiera co 60 s, a ramka `changed`, fokus i powrót do karty pobierają od razu (ramka `delta` jest stosowana wprost, bez pobrania). Ponowne łączenie WebSocket w trybie „Komputer prywatny”: krok od 10 s, ×2 do 5 min, × losowo 0,8–1,2, nie mniej niż 10 s (pierwsza próba 10–12 s); krok od nowa po pierwszym `pong` (nie przy otwarciu) oraz przy `online`, odblokowaniu, fokusie i rozłączeniu; po „Wyloguj wszystkie urządzenia” gniazdo tej karty łączy się od nowa z nowym slotem (tylko w tym trybie); w pozostałych trybach jak dotąd (2 s → 30 s, a po „Wyloguj wszystkie urządzenia” gniazdo bez zmian). Każda karta odpytuje i łączy się osobno (bez wyboru lidera).

**Dziennik zdarzeń (E2-PR2a, uśpiony, 2026-11-03).** `vilda_vault.js` ma czytelny blok `Bev_` (P-DZIENNIK-ZDARZEN): kopertę zdarzenia jednej encji z walidacją i miarą rozmiaru, 14 builderów, które czytają tylko sklep sejfu (chwila zegara nie trafia do treści; bez zapisów), szyfrowanie kluczem konta (`encryptEvent`) i zastosowanie zaszyfrowanego zdarzenia ze statusem (`applyEncryptedEvent`; to samo scalanie `Le` co `applyEncryptedDelta`). Dostęp jest tylko przez zamrożony `VildaVault._eventLog`. Kod produkcyjny tego nie woła, na urządzeniu nic nie powstaje, a reguły scalania są bez zmian. Magazyn kolejki i kwarantanny `vilda_sync_<userId>` doszedł w E2-PR2b1 i E2-PR2b2 (akapity niżej). Test A ≡ B pokazał, że do etapu 3 zgodność urządzeń zapewnia pełna wysyłka: zdarzenia, a po nich wymiana pełnym stanem, dają ten sam stan na urządzeniach (W4) poza klasami nazwanymi w teście; W4 nie wykrywa straty, którą obie strony mają tak samo, więc znane straty naprawi E2-PR3c przed PR włączającym, a różnice samych zdarzeń E3-PR0. Szczegóły: `docs/clinical/ALGORITHMS.md`, wpis P-DZIENNIK-ZDARZEN.

**Kolejka zmian (E2-PR2b1, uśpiona, 2026-11-04).** W tym samym bloku P-DZIENNIK-ZDARZEN w `vilda_vault.js` (część `Bob_`, za znacznikiem „magazyn kolejki”) jest magazyn kolejki zmian w osobnej bazie IndexedDB `vilda_sync_<userId>`: wersja 1 ze sklepami `meta`, `outbox` i `quarantine` (API kwarantanny od E2-PR2b2, akapit niżej), otwierana leniwie i tylko na czas operacji, tylko w trybie „Komputer prywatny”, za bramką (pole okna `VILDA_EVENT_LOG === true`), której w produkcji nikt nie otwiera. Dostęp przez `VildaVault._eventLog` (11 nowych kluczy, m.in. `enqueue`, `outboxTake`, `deleteDatabase`); kod produkcyjny go nie woła, więc baza nie powstaje. Identyfikator urządzenia ma osobny klucz `localStorage` dla każdego konta (`vilda-sync-device-v1:<userId>`) i nie powstaje przy zamkniętej bramce. Eksport `deleteDatabase` jest bez zmian; od E2-PR3a1 (2026-11-05) „Usuń konto” poza trybem „Zaloguj jednorazowo” kasuje (kasowaniem kolejki konta, nie przez eksport) bazę kolejki konta (z kwarantanną), jego identyfikator urządzenia i znacznik ponowienia `vilda-sync-delete-v1:<userId>`, a nieudane albo niedokończone kasowanie ponawia następne odblokowanie (też poza tym trybem) — to sprzątanie po koncie jest jedynym, co kod produkcyjny woła z tego bloku; przy zamkniętej bramce bazy nie ma, więc kasowanie kończy się na liście baz (w przeglądarce bez listy — na `deleteDatabase` bazy, której nie ma). Tworzenie i kasowanie bazy między kartami koordynuje blokada konta Web Locks `vilda-sync-db:<userId>` (współdzielona w dopisaniu i zapisie do kwarantanny, wyłączna w kasowaniu). Bez nowego pliku w pamięci offline. Szczegóły: `docs/clinical/ALGORITHMS.md`, wpis P-DZIENNIK-ZDARZEN.

**Kwarantanna i podsumowanie wyniku (E2-PR2b2, uśpione, 2026-11-04).** W tej samej części `Bob_` jest API sklepu `quarantine` bazy `vilda_sync_<userId>`, czyli miejsca na zdarzenia z chmury, których ta wersja aplikacji nie umie odczytać: `quarantinePut`, `quarantineList`, `quarantineCount`, `quarantineMinSeq`, `quarantineRelease` (klucz `[slotId, seq]`, wiersz bez tekstu jawnego, z wyniku `applyEncryptedEvent` tylko powód; z tych operacji bazę tworzy tylko zapis, tak jak dopisanie do kolejki), za tą samą bramką i tylko w trybie „Komputer prywatny”. Obok jest czysta funkcja `resultSummary` (status, powód albo kod i liczniki wyniku `applyEncryptedEvent`, bez treści; bez bramki, magazynów i zegara). `VildaVault._eventLog` ma 35 kluczy; kod produkcyjny nowych funkcji nie woła. Wpięcie w pobieranie zmian dochodzi w E2-PR4, widok kwarantanny i „Zwolnij” w E2-PR5. Bez nowego pliku w pamięci offline. Szczegóły: `docs/clinical/ALGORITHMS.md`, wpis P-DZIENNIK-ZDARZEN.

**Dopisywanie zmian do kolejki (E2-PR3a2, uśpione, 2026-11-09).** Trzecia część bloku P-DZIENNIK-ZDARZEN w `vilda_vault.js` (`Bem_`, za znacznikiem „emisja”) dopisuje zmiany do kolejki w miejscach zapisu: w emiterach hooków sejfu przed słuchaczami (ładunki hooków bez zmian) i w miejscach zapisu bez haka; operacje złożone („Scal pacjentów”, „Usuń pacjenta”, zapis notatki, „Kosz” i inne) są krokami z ustaloną kolejnością zdarzeń. Emitery nie czekają: dopisanie idzie w tle łańcuchem dopisań konta pod blokadą współdzieloną `vilda-sync-db:<userId>`. Bramka jest zamknięta, więc każda zmiana to jeden odczyt pola okna i nic więcej — bez bazy kolejki, szyfrowania i żądań. `VildaVault._eventLog` ma 36 kluczy (`emissionsSettled`). Od vildaclinic/vilda-calc#910 kontrola granicy obrazu sejfu (`npm run test:repo`) wymaga przeliczenia skrótów przy każdej zmianie `vilda_vault.js` poza fragmentem planów opieki. Szczegóły: `docs/clinical/ALGORITHMS.md`, wpis P-DZIENNIK-ZDARZEN.

**Importy partią (E2-PR3a3, uśpione, 2026-11-09).** Import karty z pliku, scalenie kopii konta i odtworzenie konta z kopii są krokiem emisji: wersje zapisane przez import i encje sekcji pliku idą do kolejki partią tym samym łańcuchem dopisań konta, a `VildaVault._eventLog.onBulkChange` (37 kluczy) zgłasza `{ reason, count }` po ostatnim dopisaniu partii. Bramka jest zamknięta — jeden odczyt pola okna na emisję. Test A ≡ B bierze od E2-PR3a3 zdarzenia z prawdziwych emiterów sejfu. Szczegóły: `docs/clinical/ALGORITHMS.md`, wpis P-DZIENNIK-ZDARZEN.

**Przegląd kolejki (E2-PR3a4, uśpione, 2026-11-09).** Na początku odblokowania, raz na dobę i po limicie blokady konta sejf sprawdza (bez odszyfrowania, przez strzeżony adapter), czy każda encja zmieniona od ostatniego przeglądu (− 10 min) ma wiersz kolejki albo jest już w chmurze (pamięć par ze scalania z chmury i z wierszy przyjętych), i dokłada brakujące tym samym łańcuchem dopisań konta. Znacznik przeglądu i pamięć par leżą w sklepie `meta` bazy kolejki konta; bazy `vilda_sync_*` kont bez wpisu rejestru albo w innym trybie niż „Komputer prywatny” kasuje przy odblokowaniu to samo kasowanie kolejki konta (nigdy w trybie „Zaloguj jednorazowo”). `VildaVault._eventLog.sweepOutbox` (38 kluczy). Bramka jest zamknięta — jeden odczyt pola okna przy odblokowaniu i przy scaleniu z chmury. Szczegóły: `docs/clinical/ALGORITHMS.md`, wpis P-DZIENNIK-ZDARZEN.

**Haki scalania (E2-PR3b, uśpione, 2026-11-10).** Scalanie z chmury dopisuje do kolejki tylko w dwóch sytuacjach, bez zmiany reguł scalania i bez nowego hooka. Przegrany nagrobek karty — w `Le` nagrobek z ładunku, który przegrał z chwilą karty, a w `Bsl_usunPacjenta` karta zapisana w trakcie scalania — daje pełną kartę (`pfull`: wszystkie wersje w porcjach, `setId` z karty i chwili nagrobka, bez powtórzeń w obrębie strony; tylko poza importem). Ratunek notatki D-21 (`Bnp_ratuj`) daje `pnote` zawsze, także w imporcie i gdy w tej samej partii przyszła własna koperta tej notatki. Karta idzie przed notatką. W przeglądzie kolejki wiersz z haka pokrywa encję (wiersz `pfull` — wersje karty, para ratunku — notatkę). Przy zamkniętej bramce — jeden odczyt pola na przegrany nagrobek karty i ratunek notatki; wynik `Le` i liczba operacji sklepu bez zmian. Opis: `docs/clinical/ALGORITHMS.md`, P-DZIENNIK-ZDARZEN, E2-PR3b.

**Odsyłanie poprawionych wizyt (E3-PR0c, P-ZBIEZNOSC-ZDARZEN, uśpione, 2026-11-17).** `VildaVault._eventLog.applyEncryptedEvent` wskazuje funkcję części `Bem_` (`Bem_zastosuj`), która najpierw czyta przełącznik odsyłania (`Bob_bramkaEcha`: klucz `localStorage` `vilda-event-echo-v1` dokładnie `'1'` albo pole okna `VILDA_EVENT_ECHO === true`); wyłączony — zastosowanie zdarzenia jak dotąd, ta sama obietnica co `Bev_zastosuj`. Włączony, przy otwartej bramce dziennika i w trybie „Komputer prywatny”: sejf odczytuje przez strzeżony adapter stan wersji wizyt z ładunku koperty zdarzenia (`snapshots` kart i `snapshotTombstones`) przed scaleniem i po nim, a wersje, które scalanie zapisało inaczej, niż przyszły (bez samego `rev`, samej tożsamości wizyty i przeniesień pod inną kartę), dopisuje do kolejki jako `snap` w sesji scalania, bez czekania na wpis — czwarta droga ze scalania do kolejki obok haków. Po starej delcie, pełnej kopii, delcie i importach — bez odsyłania; notatek i samego opisu karty nie odsyła. `Le`, reguły scalania, `vilda_sync.js` i miejsca poza blokiem P-DZIENNIK-ZDARZEN bez zmian; przełącznik w Ustawieniach dojdzie w E3-PR0g. Opis: `docs/clinical/ALGORITHMS.md`, P-ZBIEZNOSC-ZDARZEN, E3-PR0c.

**Odsyłanie wpisów Kosza (E3-PR0d, P-ZBIEZNOSC-ZDARZEN, uśpione, 2026-11-19).** Ta sama droga i ten sam przełącznik co odsyłanie poprawionych wizyt: przy włączonym przełączniku, otwartej bramce dziennika i w trybie „Komputer prywatny” sejf odczytuje przez strzeżony adapter surowe wpisy Kosza wersji z ładunku koperty zdarzenia (lista `snapshotTombstones` w metadanych konta, bez odszyfrowania i bez zapisów) przed scaleniem i po nim, a wpisy, które scalanie zapisało inaczej, niż były i niż przyszły, dopisuje do kolejki jako `stomb` w sesji scalania, po `snap` (`Bem_zastosujEcho`, lista `kol.kosz`). Porównanie idzie w kształcie koperty `stomb` po kanonie: bez opisu wpisu (`rev`, `updatedAtISO`, `zmianaISO`, `koszISO`, `revPary`), `seq` i postaci gwiazdki w treści; tożsamość wizyty dopisana przez bieżącą wersję (reguła pola) i samo wygaśnięcie treści po 30 dniach nie są różnicą; bez zegara. Usuwanie konta w odczycie „po” zdejmuje odsyłanie wersji i wpisów. Po starej delcie, pełnej kopii, delcie i importach — bez odsyłania; notatek nie odsyła. Wpis Kosza, który zostaje tylko na jednym urządzeniu, gdy późniejsza wersja nie weszła, bo karta jest tu usunięta — odsyła go E3-PR0d2 (niżej). `Le`, reguły scalania, `vilda_sync.js` i miejsca poza blokiem P-DZIENNIK-ZDARZEN bez zmian. Opis: `docs/clinical/ALGORITHMS.md`, P-ZBIEZNOSC-ZDARZEN, E3-PR0d.

**Odsyłanie ukrytego wpisu Kosza karty usuniętej (E3-PR0d2, P-ZBIEZNOSC-ZDARZEN, uśpione, 2026-11-20).** Ta sama droga, ten sam przełącznik i ta sama lista `kol.kosz` co odsyłanie wpisów Kosza: tylko po udanym zastosowaniu koperty zdarzenia (scalanie bez wyjątku; po `busy` i `apply-error` nic) sejf dopisuje do kolejki `stomb` wersji, którą ładunek niósł pod kartą, gdy po scaleniu tej wersji nie ma pod żadną kartą, a jest jej wpis Kosza, z którym by wygrała (to samo rozstrzygnięcie `Bkz_wygrywa` co w scalaniu wersji z ładunku pod kartą usuniętą), karty żadnego elementu tego wpisu nie ma, a karta z ładunku przegrała tu z nagrobkiem pacjenta. Tylko przy takim wpisie sejf odczytuje przez strzeżony adapter istnienie kart i listę nagrobków pacjentów (bez odszyfrowania i bez zapisów); usuwanie konta w tym odczycie zdejmuje całe odsyłanie, inny błąd odsyła kandydatów. Reguła patrzy na stan po scaleniu, nie na zapis scalania; koperta `stomb` nie niesie wersji, więc odesłany wpis sam jej nie wywoła. Po „Przywróć” wizyty na jednym urządzeniu i „Usuń pacjenta” na drugim wizyta po powrocie karty jest w Koszu na wszystkich urządzeniach, jak po pełnej synchronizacji. `Le`, reguły scalania, `vilda_sync.js`, forma `Bem_zastosujEcho` i miejsca poza blokiem P-DZIENNIK-ZDARZEN bez zmian. Opis: `docs/clinical/ALGORITHMS.md`, P-ZBIEZNOSC-ZDARZEN, E3-PR0d2.

**Zdarzenie usunięcia karty po „Scal pacjentów” (E2-PR3c1, uśpione, 2026-11-10).** Po „Scal pacjentów” X → Y w tej samej karcie przeglądarki koperta zdarzenia `ptomb(X)` niesie też kartę Y ze wszystkimi wersjami (jak delta nagrobka `Bsw_deltaNagrobka`), więc odbiorca ma nagrobek i kartę scaloną w jednym scaleniu: wersja X przypięta albo poprawiona u odbiorcy przechodzi pod Y zamiast zniknąć z X. Bez znanego celu — sam nagrobek; karta ponad limitem zdarzenia — wiersz `oversize` (pełna wysyłka). Reguły scalania bez zmian. Opis: `docs/clinical/ALGORITHMS.md`, P-DZIENNIK-ZDARZEN, E2-PR3c1.

**Poprawka ze starej karty na urządzeniu, które scaliło karty (E2-PR3c2, P-SYNC-WLASCICIEL, 2026-11-10).** Gdy karta z ładunku przegrywa w `Le` z nagrobkiem pacjenta, jej wersja leżąca tu pod inną istniejącą kartą spoza zbioru `N` (typowo karta docelowa „Scal pacjentów”) oddaje późniejszą treść albo późniejszy rejestr gwiazdki jak decyzja „treść” w fazie przeniesień (`Bsw_zKartyZNagrobkiem` → `Bsw_poprawTresc`, blokady obu kart). Wersje z wpisem kosza albo retencji, wersja pod kartą z `N` i import — bez zmian. Zmienia działanie dziś (pełne kopie, delty): urządzenie scalające przyjmuje poprawkę albo gwiazdkę od razu, a nie po drugiej wymianie. Opis: `docs/clinical/ALGORITHMS.md`, P-SYNC-WLASCICIEL, E2-PR3c2.

**Karta opróżniona przy „Scal pacjentów” zachowuje znany nagrobek scalenia (E3-PR0e1, P-SYNC-WLASCICIEL, 2026-11-23).** Gdy faza przeniesień scalania (`Bsl_przeniesWersje`) zabiera karcie ostatnią wersję (wszystkie jej wersje wygrały przypisanie dla innej karty, typowo karty docelowej „Scal pacjentów” z innego urządzenia), karta znika razem z nagrobkiem tej karty znanym temu scalaniu — najpóźniejszym z ładunku i tutejszym (`ctx.Bsw_m`; w imporcie brak). `Bsw_przenies` podaje go do `Bsw_poOddaniu` poza decyzją „zabierz” (tam nagrobek zapisuje zaraz po fazie `Bsl_usunPacjenta`), a `Bsw_poOddaniu` po usunięciu karty zapisuje go przez magazyn tylko wtedy, gdy tutejszego nie ma albo jest wcześniejszy — ze sprawdzeniem sesji przed odczytem i tuż przed zapisem, bez wiersza kolejki zdarzeń i bez wywołań części dziennika zdarzeń. Bez znanego nagrobka (koperta wersji przed kopertą nagrobka, koperta odsyłania) — jak dotąd bez nagrobka. Skutek: urządzenie, z którego stara karta zniknęła przy synchronizacji, wie o scaleniu tak jak urządzenie scalające — zapis z formularza tej karty kończy się odmową ze wskazaniem karty scalonej (P-ZAPIS-USUNIETEJ), „Scal kopię konta” pomija ją jako scaloną, a pełna wymiana dochodzi do zgodności po jednej wymianie. Działa od razu (zmiana reguły synchronizacji, decyzja z 2026-11-23), przy obu stanach przełącznika odsyłania. Opis: `docs/clinical/ALGORITHMS.md`, P-SYNC-WLASCICIEL, E3-PR0e1.

**Chwila przypisania wersji do karty — pierwsze wydanie nowego pola (E3-PR0e2a, P-SYNC-WLASCICIEL, 2026-11-23).** Rekord wersji może nieść jawne pole opcjonalne `assignedAtISO` — chwilę (postać `toISOString`), w której „Scal pacjentów” przypisało wersję do karty, bez treści klinicznej, poza `payloadCipher`, jak `savedAtISO` i `updatedAtISO`. Jedyny odczyt to `Bsw_chwilaPrzypisania` (zła postać = brak), a jedyne miejsce powstania obiektu z polem — `Bsw_przypisanie` (późniejsza chwila dwóch kopii albo nic, bez zegara). Każdy zapis rekordu wersji, który łączy dwie kopie (poprawka, gwiazdka i wiersz pomiaru w `Bzw_aktualizujWersje`, wersja tej samej karty w `Bsl_scalPacjenta` i `Bgw_scal` — także osobny zapis samej późniejszej chwili, gdy kopie różnią się tylko nią — wersja wspólna dwóm kartom w decyzjach fazy przeniesień, „Przywróć” wersji leżącej też w karcie), bierze późniejszą z obu; zapisy z jednej kopii (decyzja „nowa”, import karty, „Scal kopię konta”, odtworzenie konta) — z tej kopii. Eksport pełny, delta karty, plik karty, kopia konta i koperta zdarzenia (`Bev_POLA_WERSJI`, `Bev_wersja`) niosą pole za `payload`, gdy jest; bez niego kształt bajt w bajt jak dotąd. `Bsw_ladunekWygrywa` porównuje najpierw chwilę przypisania (brak = najwcześniej), potem jak dotąd `rev`, chwilę zmiany i mniejszy `patientId`; strażnik natywny przed scaleniem woła tę samą funkcję. Faza przeniesień przenosi tylko wersję z chwilą przypisania niezmienioną od decyzji. Odsyłanie pomija pole jak `rev` (`Bev_ECHO_POMIJANE`). Wpis Kosza pola nie przechowuje. Nowe pole w dwóch wydaniach (decyzja z 2026-11-23, wzór decyzji z 2026-11-17 o dowodzie kroku planu): w tym wydaniu nikt pola nie zapisuje, więc działanie jest bez zmian; starsza aplikacja (221, 276) przyjmuje dane z polem bez błędu i je gubi, dlatego zapisywać je zacznie „Scal pacjentów” w E3-PR0e2b, gdy właściciel potwierdzi, że wszystkie urządzenia mają SW 1.1.586 albo wyższy. Opis: `docs/clinical/ALGORITHMS.md`, P-SYNC-WLASCICIEL, E3-PR0e2a.

**Zmiana wizyty po Koszu wraca do karty wpisu po „Scal pacjentów” (E3-PR0e3, P-SYNC-WLASCICIEL, 2026-11-24).** Gdy karta z ładunku przegrywa w `Le` z nagrobkiem pacjenta (zbiór N — typowo stara karta po „Scal pacjentów” na innym urządzeniu), jej wersja z wpisem Kosza albo przycięcia jest pomijana tylko wtedy, gdy ten wpis z nią wygrywa — tą samą, niezmienioną regułą `Bkz_wygrywa` (Kosz wygrywa z każdą wersją nie późniejszą niż on, przycięcie — z nie późniejszą, której gwiazdka nie jest przypięta). Wersja, z którą wpis nie wygrywa (gwiazdka albo poprawka z urządzenia bez wiedzy o scaleniu, zrobiona po Koszu), nie przepada: leżąca tu pod żywą kartą dostaje późniejszą treść albo gwiazdkę decyzją „treść” (`Bsw_zKartyZNagrobkiem`, jak w E2-PR3c2), a wersja, której tu nie ma pod żadną kartą, wraca do karty wpisu — innej niż karta z ładunku, spoza N i istniejącej tutaj: decyzja `Bsw_doWpisu` bez odczytów magazynu, zapis w fazie przeniesień (`Bsw_doKartyWpisu`) pod jedną blokadą karty wpisu, na świeżym odczycie stanu z chwili decyzji (karta jest, wersji nadal nie ma, wpis nadal pod tą kartą i nadal przegrywa), z tożsamością wizyty spiętą z wpisem (`Bvisit_bindTombstone`, `Bvisit_read`) i rekordem z jednej kopii (`Bsl_wersjaZLadunku`). Na urządzeniu, które samo zmieniło wizytę i dostaje nagrobek starej karty razem z wpisem Kosza w jednym ładunku, `Bsw_przezyteRetencji` przenosi ją pod kartę wpisu tym samym zapisem co wersję, która przeżyła przycięcie. Potem `Bkz_scalKoniec` (bez zmian) zdejmuje wpis i składa treść i gwiazdkę według W3 — wynik jak dziś w jednej karcie. Bez zasady, jak dotąd: karta wpisu nieobecna, usunięta albo scalona dalej, wpis pod samą starą kartą, import pliku i „Scal kopię konta” (`Le` woła drogę tylko poza importem, a import podaje `patients: []`). Chwila zapisu karty wpisu się nie zmienia (jak przy decyzji „treść”). Odsyłanie (przełącznik) niesie wersję, która wróciła, jako `snap` pod kartą wpisu; zdjętego wpisu nie odsyła — odbiorcy zdejmują go sami. Jeden nowy odczyt karty, bez nowych wywołań części dziennika zdarzeń; blok P-DZIENNIK-ZDARZEN, fragment natywny i strażnik natywny bez zmian. Działa od razu (zmiana reguły synchronizacji, decyzja z 2026-11-23), przy obu stanach przełącznika odsyłania; starsza aplikacja (221, 276) zasady nie zna. W teście „nie zginęła ostatnia zmiana” (tylko testy) wąski wyjątek z decyzji 4 z 2026-11-23: „Usuń pacjenta” zwróconej starej karty to świadome usunięcie wizyt, które nigdy nie były w karcie scalonej, a które urządzenie usuwające, znające scalenie, widziało w starej karcie. Opis: `docs/clinical/ALGORITHMS.md`, P-SYNC-WLASCICIEL, E3-PR0e3.

**Poprawka wizyty przeniesionej „Scal pacjentów” trafia do karty scalonej — drugie wydanie chwili przypisania (E3-PR0e2b, P-SYNC-WLASCICIEL, 2026-11-25).** „Scal pacjentów” zapisuje w każdej wersji przeniesionej do karty docelowej pole `assignedAtISO` (`Bsw_poScaleniu` → `Bsw_przypisanieScalenia` — jedyne miejsce z zegarem i kluczem pola poza `Bsw_przypisanie`): późniejszą z „teraz” i poprzedniej chwili tej wersji + dokładnie 1 ms, więc chwila rośnie przy każdym kolejnym scaleniu także przy cofniętym zegarze; gdy „poprzednia + 1 ms” nie ma postaci kanonicznej — poprzednia; nowa głowa scalenia i wersje karty docelowej bez pola. Gałąź następcy fazy przeniesień (`Bsw_doF`, `Bsw_nastepca`) odtwarza tamto scalenie z chwilą wersji-siostry pod kartą następcy, a bez niej — z chwilą nagrobka karty z bieżącego skoku. Porównanie z E3-PR0e2a (`Bsw_ladunekWygrywa`, najpierw chwila przypisania) zaczyna więc działać: poprawka, gwiazdka i „Przywróć” wizyty przeniesionej, zrobione w starej karcie na urządzeniu bez wiedzy o scaleniu, przegrywają przypisanie z kartą scaloną, a ich treść i gwiazdka przechodzą tam decyzją „treść” (licznik zmienionej wersji w `Le` — integracja odświeża widok); stara karta nie wraca z ich powodu, nowe wizyty dalej ją zwracają. Wpis Kosza pamięta chwilę przypisania wersji do karty wpisu w składniku karty półkraty (`Bpk_zWpisu`, `Bpk_karta`, `Bpk_wpis`, `Bpk_odcisk`; zawsze razem z kartą, która wygrała), „Do Kosza” kopiuje ją z wersji, eksport, przyjęcie z ładunku i koperta `stomb` (`Bev_POLA_KOSZA`, `Bev_wpisKosza`) niosą ją tylko w postaci kanonicznej, kanon odsyłania Kosza (`Bev_KANON_KOSZA`) ją pomija, a „Przywróć”, wskrzeszenie z cienia i wersje wracające do karty wpisu łączą ją z chwilą wersji; wpis bez pola bajt w bajt jak dotąd. Reguła z decyzji z 2026-11-25: wersja z ładunku, której tu nie ma pod żadną kartą, a której wpis Kosza leży pod żywą kartą spoza zbioru N, jest Koszem, zna późniejszą chwilę przypisania niż kopia z ładunku i przegrywa z nią, wraca z Kosza pod tę kartę — decyzja „do karty wpisu” w `Bsw_decyzja` (`Bsw_wpisZnaKarte`, bez odczytów; karta wpisu sprawdzana odczytem), `Bsw_odloz` cofa skutki przegranej wpisu z `Bkz_pomin`, zapis istniejącą drogą E3-PR0e3 (`Bsw_doKartyWpisu`); karta z ładunku nie powstaje z jej powodu; tylko strona ładunku (urządzenie poprawiające przenosi wizytę decyzją „przenieś” przy pełnej synchronizacji). Bez nowych wywołań części dziennika zdarzeń; w bloku P-DZIENNIK-ZDARZEN tylko kształt koperty wpisu Kosza i reguła pola odsyłania Kosza; fragment natywny, teksty haków wszystkich warstw i `vilda_sync.js` bez zmian; jeden nowy odczyt karty. Działa od razu przy obu stanach przełącznika odsyłania; starsza aplikacja (221, 276) pola nie zna. Opis: `docs/clinical/ALGORITHMS.md`, P-SYNC-WLASCICIEL, E3-PR0e2b.

**„Zostaw notatkę” na dwóch urządzeniach (E2-PR3c3, P-NOTATKI-1, 2026-11-10).** W sekcji notatek `Le` najwyższy znany `rev` notatki (`Qrev`) liczy się także z notatek ładunku, więc nagrobek, który z nimi wygrywa, niesie ich numer, a „Zostaw notatkę” zawsze daje wersję nowszą od starych: zostaje tekst zapisany później, skasowana treść nie wraca z innego urządzenia. Chwila utworzenia notatki = najwcześniejsza znana (`Bnp_utworzona`; przy wygranej tutejszej treści zapis samej chwili pod blokadą notatki, `Bnp_wczesniejUtworzona`). Zmienia działanie dziś (pełne kopie, delty). Opis: `docs/clinical/ALGORITHMS.md`, P-NOTATKI-1, E2-PR3c3.

**Notatka po „Scal pacjentów” za kartą, która istnieje (E2-PR3c4, P-NOTATKI-ZA-KARTA, 2026-11-10).** Gdy wersja notatki tutejsza i z ładunku leżą pod różnymi kartami, sekcja notatek `Le` wybiera kartę regułą karty notatki: karta martwa (nagrobek znany tu albo z ładunku i brak karty po fazie kart; odczyt leniwy, raz na pacjenta) przegrywa z kartą, która istnieje; pełny remis — mniejszy `patientId`; inaczej karta zwycięzcy treści (zastępuje G5). Gdy wygrywa tutejsza treść, a reguła daje kartę z ładunku — zapis samej karty pod blokadą notatki na świeżym odczycie (`Bnp_zmienKarte`); plan opieki — tylko przy karcie martwej. Podgląd „Scal kopię konta” liczy to samo (`Bks_zmianyKarty`). Hak karty notatki (`Bem_wlasciciel`, uśpiony): notatka przyjęta z koperty pod inną kartą idzie raz dalej do kolejki. Zmienia działanie dziś (pełne kopie, delty). Opis: `docs/clinical/ALGORITHMS.md`, P-NOTATKI-ZA-KARTA, E2-PR3c4.

**Notatka pacjenta: zostaje zmiana późniejsza (E3-PR0b2b, P-NOTATKA-POZNIEJSZA, 2026-11-17).** Sekcja notatek `Le`, zwycięzcy dla nagrobków (`Bnp_zwyciezcy`) i podgląd „Scal kopię konta” (`Bks_wygrywaNotatka`) wybierają wersję notatki jedną funkcją `Bnp_nowsza`: chwila zmiany treści (`contentAtISO` z kotwicą `contentForISO === updatedAtISO`, inaczej chwila zapisu), potem `rev`, potem chwila zapisu; plan opieki po którejkolwiek stronie — dawna reguła (`rev`, potem data); `rev` po scaleniu = najwyższy. Oznaczenie „wykonane”, „nie zgłosił się” i cofnięcie to osobny rejestr (`stateAtISO` z kotwicą `stateForISO`); rekord łączący treść jednej wersji z oznaczeniem drugiej dostaje chwilę zapisu o 1 ms późniejszą niż obie. Ratunek D-21, import karty i przeniesienie przy „Scal pacjentów” zachowują chwilę treści; zapis `Ad` dostaje stempel jak wersje D-7. Wołający z `baseUpdatedAtISO` mogą podać wersję pokazaną (`baseNote`) — przy innej chwili zapisu ta sama widoczna wersja nie jest konfliktem (`Bnp_takSamoWidoczna`). Bez nowych wywołań `Bem_`, `Bob_`, `Bev_`; fragment natywny, blok trwałych wizyt, serwer i `vilda_sync.js` bez zmian.

**Kosz po przywróceniu i porządkowaniu (E2-PR3c5, P-KOSZ-USUWANEJ-KARTY, 2026-11-11).** Wersja karty przegranej z nagrobkiem pacjenta (karta z ładunku — `Bsl_koszZLadunku`, karta usuwana tutaj — `Bsl_koszUsuwanejKarty`) zmieniona po ważnym Koszu, z którą wygrywa późniejsze porządkowanie, oddaje wpisowi zmianę, opis i rejestr gwiazdki (bez treści i bez cienia), więc wpis przestaje być ważnym Koszem; w zapisie listy przed usunięciem karty taki wpis ma od razu zdjęty cień tej karty (`Bpc_bezKarty`). Wizyta dana do Kosza, przywrócona i usunięta porządkowaniem na innym urządzeniu przed „Scal pacjentów” jej karty nie wraca do Kosza. Zmienia działanie dziś (pełne kopie, delty). Opis: `docs/clinical/ALGORITHMS.md`, P-KOSZ-USUWANEJ-KARTY, E2-PR3c5.

**Limit odczytu odpowiedzi i odświeżenie po szybkiej synchronizacji (E2-PR4a, P-SYNC-LIMIT-ODCZYTU, 2026-11-11).** `f()` w `vilda_sync.js` ma czwarty argument — limit czytania treści odpowiedzi (`Btr_json`), bo jego limit kończy się z nagłówkami. Ścieżka pobierania czyta z limitem: `GET /v1/health` 5 s, `GET /status` w pobraniu 30 s, `GET /changes` (stronami i legacy) i `GET /deltas` 60 s; po czasie żądanie jest przerywane (`TIMEOUT`), a następne pobranie próbuje od nowa. Wysyłka, rejestracja i blob bez zmian (blob ma limit porcji). Liczniki zmiany po scaleniu delty: `wt` i `Bdz_czyZmiana` (19) oraz `applyDelta` z WebSocket w integracji (18, bez `mergedPatientCount`, który rośnie przy każdej istniejącej karcie, także przy echu). Zmienia działanie dziś: nowa i zmieniona wizyta z WebSocket odświeża widok od razu. Kontrola granicy synchronizacji (`tools/check_clinical_workspace_sync_boundary.mjs`, `runtime/clinical-workspace-sync/manifest.json`) ma przeliczone skróty obu plików. Opis: `docs/clinical/ALGORITHMS.md`, P-SYNC-LIMIT-ODCZYTU.

**Wysyłka zdarzeń dziennika i włącznik dziennika (E2-PR4b, P-SYNC-ZDARZENIA, 2026-11-11, uśpione).** `VildaSync.isEventLogEnabled()` w `vilda_sync.js` mówi, czy dziennik zdarzeń jest włączony na tym urządzeniu: ostatni wynik `GET /v1/health` tej strony w pamięci musi podawać „events” (bez tego żadnego odczytu magazynu), flaga `vilda-event-log-v1` musi mieć wartość `'1'`, a pobieranie stronami musi być włączone. Bramka kolejki zmian w `vilda_vault.js` (`Bob_bramka`) otwiera się przy `VILDA_EVENT_LOG === true` (testy) albo przy tym włączniku tego samego okna; ramki go nie znają. `VildaSync.pushEvents(events)` wysyła partię zdarzeń (`POST /v1/slots/<slot>/events`, Bearer, JSON, tylko `eid`, `iv`, `data`, limit 30 s także na treść), jedną naraz w dokumencie, i zwraca obiekt wyniku bez rzucania: 429 ustawia wspólną pauzę `vilda-sync-rl-until-v1`, 401 czyści stan slotu, 404 zamyka włącznik do następnego health, `ts` odpowiedzi różny o ponad 60 s od zegara urządzenia daje `vilda:sync-clock-skew` ze źródłem `server`. Kod produkcyjny jeszcze jej nie woła (nadawca: E2-PR4d). Testy e2e mogą podłączyć atrapę workera v37a do przeglądarki adapterem route (`tests/support/atrapa-workera-route.mjs`). Kontrola granic sejfu i synchronizacji ma przeliczone skróty. Opis: `docs/clinical/ALGORITHMS.md`, P-SYNC-ZDARZENIA.

**Pobieranie zdarzeń dziennika z kwarantanną (E2-PR4c, P-SYNC-DRENAZ-ZDARZEN, 2026-11-11, uśpione).** Przy włączonym dzienniku (`VildaSync.isEventLogEnabled()`) drenaż stronami w `vilda_sync.js` stosuje wiersze `/changes` przez `VildaVault._eventLog.applyEncryptedEvent` zamiast `applyEncryptedDelta`. Własne zdarzenia (pierścień 500 numerów, `vilda-sync-own-eids-v1:<slot>`, dopisywany przez `pushEvents`) pomija bez scalania. Zdarzenie nieczytelne zapisuje w kwarantannie sejfu z wersją aplikacji z service workera. Błąd zastosowania albo nieudany zapis kwarantanny zatrzymuje kursor przed wierszem. Raz na dokument ponawia kwarantannę po aktualizacji, z ponownym zastosowaniem dalszych zdarzeń. `requiresBase`, `cursorAhead` i dziura w numeracji wymuszają następne pełne pobranie. Na końcu drenaż zapisuje `appliedUpTo` (`vilda-sync-applied-v1:<slot>`), a po dojściu do `headSeq` woła `markSyncCaughtUp()` sejfu (`userMeta.lastSyncMergeAtISO`, co najwyżej raz na godzinę). Drugie pobranie w trakcie drenażu dostaje jeden drenaż po trwającym. Bez dziennika wszystko działa jak dotąd. Uprząż urządzeń testów może trzymać sejf na natywnym adapterze IndexedDB nad atrapą (`magazynSejfu: 'natywny'`). Opis: `docs/clinical/ALGORITHMS.md`, P-SYNC-DRENAZ-ZDARZEN.

**Nadawca kolejki zdarzeń (E2-PR4d, P-SYNC-NADAWCA, 2026-11-11, uśpione).** Przy włączonym dzienniku i synchronizacji `vilda_sync.js` wysyła kolejkę zdarzeń sejfu: `VildaSync.flushOutbox()` (partie FIFO przez `pushEvents`, odstępy po błędach, pauza 429, zatrzymanie po 401 do odblokowania, budżet 20 żądań na minutę), `scheduleFlush()` (wysyłka po 1,5 s) i `flushKeepalive()` (przy chowaniu strony: `fetch` z `keepalive` do 60 000 B, zapasowo `sendBeacon`). Wysyła tylko dokument najwyższego poziomu: jeden nadawca na konto w przeglądarce, z biciem serca `vilda-outbox-heartbeat-v1:<userId>` co 20 s i Web Lockiem `vilda-outbox-sender:<userId>` na partię (przejęcie po 90 s ze `steal`). Ramki tylko dopisują do kolejki i pingują `{type:'outbox'}` na kanale `vilda-sync-data`; włącznik dziennika biorą z okna nadrzędnego. Pobranie z dziennikiem wysyła jedną partię przed `GET /changes`, a drenaż, który coś scalił, daje przegląd kolejki. Słuchacze, kanał i zegar powstają dopiero przy pierwszym użyciu z dziennikiem; bez niego wszystko działa jak dotąd. Integrację wpina E2-PR4e1 (akapit niżej). Uprząż urządzeń testów ma drugą kartę i ramkę tej samej przeglądarki (`karta`, `ramka`) i atrapę `BroadcastChannel`. Opis: `docs/clinical/ALGORITHMS.md`, P-SYNC-NADAWCA.

**Wpięcia nadawcy (E2-PR4e1, P-SYNC-NADAWCA-WPIECIA, 2026-11-12, uśpione).** Przy włączonym dzienniku integracja (`vilda_sync_integration.js`) nie wysyła już delt beaconem: sześć ścieżek delty (karta, nagrobek karty, notatka pacjenta, jej nagrobek, notatka biblioteki, jej nagrobek) woła `VildaSync.scheduleFlush()`, a w ramce ping do okna nadrzędnego. `vilda_realtime.js` podaje integracji całą ramkę WebSocket, a integracja woła `VildaSync.applyRealtimeFrame(ramka)`: własne zdarzenie pominięte, zastosowanie przez sejf, kursor i `appliedUpTo` o jeden przy `seq` = kursor + 1. Nadawca reaguje na `online` (odstęp zerowany, wysyłka zaplanowana); pełna wysyłka z `keepalive` przy chowaniu strony najpierw oddaje kolejkę do `flushKeepalive()` (PUT czeka najwyżej 500 ms); rotacja tożsamości wysyła kolejkę na stary slot (najwyżej 30 s), a po niej nadawca zapomina stary slot; dokument z poprzednią tożsamością oddaje rolę nadawcy. Bez dziennika integracja, ramki i pełna wysyłka działają jak dotąd. Opis: `docs/clinical/ALGORITHMS.md`, P-SYNC-NADAWCA-WPIECIA.

**Kolejka zdarzeń a tryb przechowywania i usuwanie konta (E2-PR4e2, P-SYNC-NADAWCA-WPIECIA, 2026-11-12, uśpione).** Przy włączonym dzienniku `setStorageMode` z „Komputer prywatny” na inny tryb najpierw wysyła kolejkę bieżącego konta (`VildaSync.sendOutboxBounded`, limit 10 s, w ramce przez okno nadrzędne), a po zmianie wpisu rejestru kasuje kolejkę konta po udanej wysyłce albo stawia znacznik ponowienia `vilda-sync-delete-v1:<userId>` (kasowanie przy najbliższym odblokowaniu, decyzja 4). Kasowanie kolejki przy istniejącym wpisie rejestru nie zostawia konta oznaczonego jako usuwane w oknie (powrót do trybu prywatnego bez przeładowania). `removeUser` przekazuje tryb logowania swojego wywołania do kasowania kolejki. `applyEncryptedEvent` w trakcie usuwania konta kończy się bez zastosowania. Opis: `docs/clinical/ALGORITHMS.md`, P-SYNC-NADAWCA-WPIECIA (E2-PR4e2).

**Widok kolejki zdarzeń w Ustawieniach (E2-PR5a, P-SYNC-WIDOK-KOLEJKI, 2026-11-12, uśpione).** Blok w `inline_ustawienia_07.js` pokazuje w sekcji synchronizacji Ustawień znaczek i linię „N zmian czeka” (`outboxCount` sejfu, pending i inflight) oraz ostatni błąd wysyłki z wierszy kolejki — tylko przy włączonym dzienniku. Ukryty przełącznik „Wysyłaj zmiany pojedynczo (test)” (flaga `vilda-event-log-v1`) odblokowuje 5 kliknięć linii „Wersja aplikacji” i potwierdzenie; pole wyboru tylko przy „events” w health (w ramce powłoki — health okna nadrzędnego). Bez nowego pliku i bez nowego CSS. Opis: `docs/clinical/ALGORITHMS.md`, P-SYNC-WIDOK-KOLEJKI.

**Zmiany do wyjaśnienia (E2-PR5b, P-SYNC-WIDOK-KOLEJKI, 2026-11-12, uśpione).** Ten sam blok w `inline_ustawienia_07.js` pokazuje pod statusem synchronizacji wiersze kolejki, których nie da się wysłać pojedynczo (`oversize`, `unreadable`, `rejected`; tytuł z nazwą karty z nagłówków kart), i zdarzenia w kwarantannie ze wszystkich slotów — tylko przy włączonym dzienniku. „Porzuć” (`outboxDiscard`) i „Zwolnij” (`quarantineRelease`) po potwierdzeniu w arkuszu. Wiersze na klasach listy Kosza zapisów, bez nowego CSS. Opis: `docs/clinical/ALGORITHMS.md`, P-SYNC-WIDOK-KOLEJKI (E2-PR5b).

**Porzucona zmiana nie wraca (E2-PR5c, P-DZIENNIK-ZDARZEN, 2026-11-12, uśpione).** `outboxDiscard` w tej samej transakcji dopisuje do utrwalonej pamięci par przeglądu kolejki (rekord `pary` sklepu `meta` bazy `vilda_sync_<userId>`) parę encji usuniętego wiersza i — dla wersji — parę karty, z chwilą utworzenia wiersza, więc przegląd nie dopisuje porzuconej zmiany ponownie, także po przeładowaniu strony. Zapis przeglądu czyta pary utrwalone w swojej transakcji. Opis: `docs/clinical/ALGORITHMS.md`, P-DZIENNIK-ZDARZEN (E2-PR5c).

**Zmiana przyjęta nie wraca (E2-PR5d, P-DZIENNIK-ZDARZEN, 2026-11-12, uśpione).** `outboxAccept` dopisuje pary usuniętych wierszy do rekordu `pary` w tej samej transakcji (ta sama funkcja co `outboxDiscard`), więc wysłana i przyjęta zmiana nie wraca do kolejki po przeładowaniu strony; mapa par wierszy przyjętych w pamięci strony usunięta. Opis: `docs/clinical/ALGORITHMS.md`, P-DZIENNIK-ZDARZEN (E2-PR5d).

**Pojedyncze zmiany dla wszystkich (E2-PR6, P-SYNC-ZDARZENIA, 2026-11-14, PR włączający).** Włącznik dziennika (`VildaSync.isEventLogEnabled`) jest domyślnie otwarty, gdy serwer podaje „events” w health: flaga `vilda-event-log-v1` = `'0'` wyłącza dziennik na urządzeniu, brak klucza i każda inna wartość — włączony, błąd odczytu — wyłączony; dalej tylko „Komputer prywatny” z pobieraniem stronami. Sejf, wpięcia integracji i widok kolejki w Ustawieniach idą za tym samym włącznikiem. Ukryty przełącznik „Wysyłaj zmiany pojedynczo” (5 kliknięć linii „Wersja aplikacji”) jest wyłącznikiem na jednym urządzeniu: odznaczenie zapisuje `'0'`, zaznaczenie usuwa klucz. Pełna wysyłka sejfu zostaje do etapu 3; cofnięcie dla wszystkich — `EVENTS_ENABLED = "0"` w workerze. Polityka prywatności opisuje bazę `vilda_sync_<userId>` i wpisy `localStorage` synchronizacji. Opis: `docs/clinical/ALGORITHMS.md` (P-SYNC-ZDARZENIA, E2-PR6).

**Nowe urządzenie: pytanie „Pobierz dane z serwera” (P-NOWE-URZADZENIE, etap 1, 2026-10-12).** Po odblokowaniu dokument najwyższego poziomu sonduje serwer (`probeNewDevice`). Gdy urządzenie nie synchronizowało tego konta, a w chmurze jest slot, integracja zgłasza `vilda:new-device-restore-available`. Wyjątek (P-KONTO-BEZ-SERWERA, 2026-10-19): konto założone w kreatorze z odpowiedzią „Nie, tylko to urządzenie” nie sonduje serwera ani nie sprawdza na nim PRO, dopóki użytkownik nie włączy synchronizacji albo nie aktywuje PRO (`VildaSyncIntegration.serverContactAllowed()`). Okno pytania obsługuje `vilda_nowe_urzadzenie.js` na każdej stronie z logowaniem, także w powłoce `app.html`; ramki paneli nie sondują i nie otwierają okna. W `index.html` okno jest w znacznikach (ukryte), bo `vilda_chrome.js` (`he`) wyłącza przejścia widoku i gest przesuwania stron, gdy w dokumencie jest `[aria-modal="true"]`; strona główna zachowuje się tak jak dotąd. Na innych stronach moduł buduje okno dopiero przy pytaniu. Znacznik odpowiedzi (`vilda-new-device-restore-shown-v1` w `sessionStorage`) stawia dopiero kliknięcie, a znacznik sondy (`vilda-probe-done-v1`) dopiero pewny wynik „to nie jest nowe urządzenie” (urządzenie zna slot albo serwer go nie ma). Sonda bez rozstrzygnięcia (błąd sieci, przerwane żądanie, odpowiedź inna niż 200 i 404) oddaje `inconclusive: true` i nie jest odhaczana. Dzięki temu przeładowanie karty, także w trakcie sondy, nie gubi pytania. `VildaSyncIntegration.isStartupSyncInProgress()` mówi, czy trwa start synchronizacji po odblokowaniu; czyta to bramka banera aktualizacji (sekcja 6).

**Nowe urządzenie: pierwsze pobranie z oknem postępu (P-NOWE-URZADZENIE, etap 2, 2026-10-13).** Na „Komputerze prywatnym” (sejf lokalny, nie chmurowy i nie efemeryczny) aplikacja nie pyta, tylko od razu pobiera dane. Warunki: synchronizacji nie wyłączono celowo i w przeglądarce nie ma innych kont. Moduł `vilda_nowe_urzadzenie.js` zapisuje znacznik `vilda-new-device-download-v1:<userId>` (`localStorage`), włącza synchronizację i pokazuje okno na całym ekranie: kroki Pobieranie → Odszyfrowanie → Pacjenci, potem „Gotowe” (czeka na kliknięcie) albo błąd z „Spróbuj ponownie” i „Pobierz później”. Po „Pobierz później” zostaje przypomnienie bez zamykania. Postęp przychodzi zdarzeniami `vilda:sync-download-progress` (`vilda_sync.js` czyta blob strumieniem; brak porcji przez 30 s kończy się błędem `TIMEOUT`) i `vilda:vault-merge-progress`. Pobranie idzie przez `VildaSyncIntegration.pullForNewDevice()`, pod flagą pobierania integracji, więc interwał tła nie pobiera równolegle. `vilda_sync.js` trzyma przy nim blokadę Web Locks w trybie wyłącznym (`syncPull({pierwszePobranie: true})`). Każde inne pobranie czeka na nią w trybie współdzielonym: arkusz przypomnień, ramki paneli powłoki i inne karty. Blob idzie więc raz, a zwykłe pobrania nadal nie czekają na siebie nawzajem. Dopóki znacznik jest, start synchronizacji po odblokowaniu oddaje sterowanie modułowi (`VildaNoweUrzadzenie.przejmujeStart()`). Dzięki temu przeładowanie i następne logowanie wznawiają pobieranie z oknem niezależnie od stanu sondy. Pytanie z etapu 1 zostaje przy „Obcym komputerze”, przy synchronizacji wyłączonej celowo i przy innych kontach w przeglądarce. Szczegóły: `docs/clinical/ALGORITHMS.md`, wpis P-NOWE-URZADZENIE etap 2.

**Wyłączenie synchronizacji po „Pobierz później” (2026-12-16).** Gdy pierwsze pobranie
zostało odłożone, a użytkownik wyłączył synchronizację, moduł usuwa przypomnienie i zapamiętuje
wybór dla tego konta na urządzeniu w `localStorage` pod `vilda-new-device-dismissed-v1:<userId>`.
Przy wyłączonej synchronizacji pomija sondę dla tego konta, także po F5. Włączenie
synchronizacji usuwa tę decyzję. Nowe urządzenie bez takiego wyboru nadal pokazuje pytanie.
Stan rejestracji, potwierdzenie pobrania i wersja kopii pozostają bez zmian.

**Kierunek (decyzje właściciela 2026-10-12).** Przy aktywnym PRO synchronizacja ma być domyślnie włączona na wszystkich urządzeniach konta, z możliwością wyłączenia na urządzeniu. Po wygaśnięciu PRO ma się wyłączać. Polityka prywatności zostanie doprecyzowana razem z tą zmianą. Wymaga to flagi włączenia per konto zamiast jednej dla przeglądarki i czeka na synchronizację przyrostową, bo każde dodatkowe urządzenie z synchronizacją to dziś dodatkowe pełne wysyłki sejfu (etap 3). Etap 2 (automatyczne pierwsze pobranie na „Komputerze prywatnym”) jest opisany wyżej. Szczegóły: `docs/clinical/ALGORITHMS.md`, wpisy P-NOWE-URZADZENIE.

### 6. PWA i cache

`manifest.json` opisuje instalowaną aplikację i ikony. `service-worker-kalorii.js` kontroluje cache, aktualizację oraz obsługę offline.

Wersjonowane adresy zasobów są elementem migracji cache. Przy zmianie zasobu trzeba sprawdzić jego `?v=`, `SW_VERSION`, wszystkie odwołania w precache oraz zachowanie aktualizacji istniejącej instalacji. Historyczne adresy zostają w tablicach precache (append-only, AGENTS.md § 6), ale od P-SW-PRECACHE instalacja ich nie pobiera — opis niżej.

**Strategia cache (P-SW rata 1, decyzja właściciela 2026-09-24).**

| Żądanie | Strategia |
|---|---|
| Dokument HTML | z pamięci + odświeżenie w tle |
| Zasób bez `?v=` | z pamięci + odświeżenie w tle |
| Zasób z `?v=` (powłoka i runtime) | **niezmienny**: z pamięci bez odświeżania; przy braku — raz z sieci |

Hosting (GitHub Pages) ignoruje `?v=` i oddaje bieżący plik. Dawniej odświeżenie w tle zapisywało więc pod starym kluczem treść nowego wydania, a strona ze starego HTML-a ładowała mieszankę wersji modułów. Przykład z raty H1: nowy silnik diety bez nowego pliku danych, co dawało REE `null` i fałszywy komunikat kliniczny. Teraz stary HTML dostaje stare, spójne klucze, a nowy HTML — nowe. **Każda zmiana treści pliku wymaga podbicia `?v=`**; pilnuje tego `tests/unit/wersje-zasobow.test.mjs` (stan: `tests/fixtures/wersje-zasobow.json`, odświeżanie: `node tests/scripts/wersje-zasobow.mjs --zapisz`).

Czego to nie zamyka:
- klienci z SW ≤ 1.1.65 zachowują stare zachowanie aż do aktywacji nowego SW;
- ~~instalacja pobiera historyczne adresy z bieżącą treścią serwera~~ — zamknięte w P-SW-PRECACHE (instalacja pobiera tylko wpisy bieżące);
- chybienie na starym kluczu pobiera bieżący plik.

Pełne domknięcie wymagałoby plików z hashem w nazwie albo katalogów per wydanie, co jest osobną decyzją o modelu wdrożenia. Dlatego silnik diety trzyma `henryPrzejsciowo()` co najmniej 3 miesiące po wydaniu SW 1.1.66.

**Precache stron i kolejność instalacji (P-SW-DOCPRO, zlecenie właściciela 2026-09-28; kolejność instalacji czeka na akceptację).** Każdy zasób, który strona z `OPTIONAL_DOCUMENTS` (albo dokument główny) ładuje — z `?v=` i bez — oraz każdy adres `?v=` doładowywany z pliku JS musi być w tablicach precache pod tym samym adresem. Pilnuje tego `tests/unit/sw-precache-stron.test.mjs` (nazwane wyjątki z powodem; od P-SW-LAB-PIN, SW 1.1.108, lista jest pusta — `lab_pin_result.js?v=4` przeszedł z listy dokumentów do zasobów), a prawdziwe otwarcie każdej takiej strony bez sieci sprawdza `tests/e2e/pwa-strony-offline.spec.mjs` (lista stron czytana z `OPTIONAL_DOCUMENTS`). Instalacja pobiera kolejno: wymagany rdzeń (`CORE_SHELL_URLS`, w całości — inaczej nowa wersja SW nie wchodzi), dokumenty, wpisy bieżące (bez `?v=`, z nieliczbowym `?v=` albo z najwyższym `?v=` danego pliku), a na końcu historię. Powód: pełny precache zajmuje w Chromium ok. 1,2 GB (473 MB plików, bo każdy historyczny `?v=` to pełna kopia bieżącego pliku, plus pamięć podręczna kodu), a przy wyczerpanym limicie źródła `cache.put` jest odrzucany — ma ginąć historia, nie wersje bieżące. Odwołanie do starszej wersji pliku spoza rdzenia (np. w doładowaniu z JS) zginęłoby pierwsze; strażnik to zgłasza. Rozmiar samego rdzenia (ok. 0,88 GB w Chromium; historia to 88 % jego adresów i 96 % bajtów) rozstrzygnął P-SW-PRECACHE (niżej); pomiary z tej raty w `docs/clinical/ALGORITHMS.md`, wpis P-SW-DOCPRO.

**Instalacja bez historii (P-SW-PRECACHE, decyzja właściciela 2026-09-29, SW 1.1.105).** Tablice precache zostają append-only, ale instalacja pobiera z nich tylko wpisy BIEŻĄCE: adres bez `?v=`, z nieliczbowym `?v=` albo z najwyższym `?v=` danego pliku we wszystkich tablicach (`INSTALL_CORE_URLS`, `INSTALL_OPTIONAL_URLS`). Hosting ignoruje `?v=`, więc historyczny adres dostawał przy instalacji treść bieżącego pliku — nie chronił starej wersji, a kosztował: do SW 1.1.104 każda instalacja i każda aktualizacja pobierała 2542 adresy i 474 MB (1,15 GB w pamięci Chromium), a Chromium przerywa zdarzenie `install` po 5 minutach, więc przy łączu ok. 20 Mb/s service worker nie instalował się wcale. Do tego dwa mechanizmy dla istniejących instalacji: (1) wpis `?v=` obecny w pamięci powłoki poprzedniej wersji (od SW 1.1.66, odkąd `?v=` jest niezmienny) jest kopiowany zamiast pobierany — aktualizacja pobiera tylko pliki z nowym `?v=`, dokumenty i adresy bez `?v=`; (2) przed instalacją w pamięciach powłoki starszych wersji zostaje tylko najwyższy `?v=` każdego pliku — użytkownik, któremu stara pamięć zajęła cały limit źródła, może się zaktualizować (bez tego aktualizacja padała na pierwszym wpisie). Na czas aktualizacji potrzeba miejsca na dwa komplety wpisów bieżących (ok. 2 × 47 MiB w Chromium). Chybienie na historycznym kluczu (np. karta otwarta przed aktualizacją, która doładowuje starszą wersję modułu) idzie jak każde inne: online raz z sieci, offline błąd sieci zamiast bieżącej treści pod starym kluczem. Strażniki: `tests/unit/sw-precache-stron.test.mjs` (lista instalacji = wpisy bieżące, budżet instalacji poniżej 40 MB i 600 żądań, kopia z poprzedniej pamięci, brak kopii z pamięci sprzed 1.1.66, przycięcie historii, instalacja przy limicie zajętym przez starą pamięć) i `tests/e2e/pwa-precache-migracja.spec.mjs` (prawdziwy Chromium: stara pamięć wypełnia limit źródła, nowy SW się instaluje, wpisy `?v=` idą z kopii, DocPro i strona główna startują bez sieci). Pomiar: `node tests/scripts/pomiar-instalacji-sw.mjs` (limit pamięci, dławienie łącza, aktualizacja, migracja ze starszego pliku SW, start offline) — liczby w `docs/clinical/ALGORITHMS.md`, wpis P-SW-PRECACHE.

**Współdzielenie świeżego arkusza edukacji podczas instalacji (2026-10-30).** Wyłącznie siedem aliasów `/edu-video-ui.css` może współdzielić klony jednej świeżej odpowiedzi sieci w obrębie pojedynczego `installShell()`, po jej udanym zapisie. Dokładny niezmienny klucz poprzedniej pamięci ma pierwszeństwo i nie zasila współdzielonej odpowiedzi; każda instalacja tworzy własną mapę. Wszystkie klucze offline, tablice append-only, wybór wersji bieżących i budżet poniżej 600 żądań pozostają bez zmian. Szczegóły i regresje: uzupełnienie P-SW-PRECACHE w `docs/clinical/ALGORITHMS.md`.

**Pierwsze przejęcie bez przeładowania (P-SW-PIERWSZA-WIZYTA, decyzja właściciela 2026-09-29, SW 1.1.107).** `ios26-ui.js` przeładowuje stronę na `controllerchange` tylko wtedy, gdy strona miała już kontrolera — czyli przy aktualizacji po „Aktualizuj” (tę samą regułę stosuje baner aktualizacji). Pierwsze przejęcie strony przez SW (`clients.claim()` po pierwszej instalacji) uruchamia tylko migrację stanu: strona przyszła właśnie z sieci w bieżącej wersji. Strażnik: `tests/e2e/pwa-pierwsza-wizyta.spec.mjs`; opis w `docs/clinical/ALGORITHMS.md`, wpis P-SW-PIERWSZA-WIZYTA.

**Aktualizacja po zakończeniu pracy (2026-12-15, P-AKTUALIZACJA-BEZ-PACJENTA).**
Baner, przycisk po „Później” i Ustawienia korzystają ze wspólnej kontroli w `ios26-ui.js`.
Poza logowaniem, pierwszą synchronizacją, pobieraniem danych i odzyskiwaniem pracy
obejmuje ona otwartą kartę (również tylko do odczytu), rozpoczęte formularze,
niezapisane wyniki, edytory, zapis i odtwarzanie. Powłoka sprawdza także ukryte ramki.
Po 1,5 s bez przeszkód wraca baner albo odłożona ikona. Nie ma obejścia po dziesięciu minutach.
Błąd wczytania ramki może wywołać sprawdzenie dostępności nowej wersji bez żądania aktywacji.

**Ukryte panele po zmianie pacjenta (2026-12-16).** Po obejrzeniu zapisanej wizyty A,
wybraniu B na Starcie i zamknięciu karty B może zostać nieaktualna ramka A.
Po zmianie pacjenta nie da się już uzyskać bieżącej decyzji o zapisie A.
Dlatego przy opuszczaniu DocPro powłoka weryfikuje zapis i tryb tylko do odczytu,
a potwierdzenie wiąże z dokumentem w pamięci. Edycja, wczytanie i wyczyszczenie
formularza unieważniają potwierdzenie. Przy oczekującej aktualizacji i pustej sesji,
gdy nic innego w tym oknie nie blokuje przeładowania, powłoka porównuje ponownie
konto, właściciela, dokument, stan zapisu, referencję, pola formularza oraz historię
pomiarów i leczenia. Uwzględnia automatyczną zmianę trybu wyświetlania wyników
oraz powrót dwóch pustych list bisfosfonianów do pierwszej opcji podczas zmiany pacjenta.

Po wybraniu pacjenta powłoka nie uruchamia w tle kolejnego formularza DocPro ani
kalkulatora klirensu. Ręczne otwarcie nadal działa, podobnie jak wczytanie Startu.
Jeśli panel zaczął się ładować wcześniej, mógł przejąć dane A. W przypadku
panelu, który nigdy nie był wyświetlony, powłoka weryfikuje tożsamość wczytanego
dokumentu, konto, właściciela, zapis i stan operacji. Dla klirensu wymaga również
potwierdzenia braku niezapisanego pomiaru. Raz otwartego kalkulatora nie usuwa.
Odłącza najwyżej jedną potwierdzoną nieaktualną ramkę na raz, z zablokowanym
zapisem przy opuszczaniu strony. Następnie ponawia pełną kontrolę. Nie wywołuje
zapisu wizyty ani polecenia „Wyczyść”. W razie wątpliwości zachowuje ramkę
i wskazuje odpowiedni panel w Ustawieniach. Osobne komunikaty wskazują m.in. niezapisany
wynik w „Jednostkach lab.”, pomiar klirensu, otwarty edytor lub niepotwierdzony zapis.

Aktywny worker na `VILDA_UPDATE_CHECK` i oczekujący na `SKIP_WAITING` pytają okna
aplikacji w zakresie rejestracji, w tym samodzielne strony i okna jeszcze nieprzejęte.
Odpowiedzi przez `MessageChannel` zawierają wyłącznie zgodę lub odmowę. Brak odpowiedzi,
błąd odczytu lub nowe okno podczas sprawdzania wstrzymują aktywację. Strona sprawdza stan
również przed kliknięciem, po odczycie rejestracji i przed przeładowaniem. Pierwsze
przejęcie strony przez workera nadal nie wymusza przeładowania.

**Odmowa po kliknięciu i potwierdzenie wersji (2026-12-17).** Główne okno pyta
kontroler strony oraz oczekującego workera o ich własne numery przez `VILDA_WERSJA`.
Po nieudanej próbie zachowuje przyczynę przy konkretnym oczekującym workerze.
Baner, okienko po „Później” oraz Ustawienia udostępniają „Spróbuj ponownie”.
Zegar może odblokować przycisk. Kolejne żądanie aktywacji wymaga kliknięcia
i ponownego sprawdzenia wszystkich okien. W trakcie pracy w bieżącym oknie
baner i ikona nadal znikają. Po zakończeniu pracy wracają z wyjaśnieniem.
Odmowa workera nie ujawnia, które okno pracuje lub nie odpowiedziało.

Przed wysłaniem `SKIP_WAITING` strona zapisuje w `sessionStorage` pod
`vilda:pendingUpdateVersion` wyłącznie numer oczekiwanej wersji. Odpowiedź
może dotrzeć po `controllerchange`. Odmowa lub przekroczenie czasu oczekiwania
usuwa znacznik. Po ponownym wczytaniu główne okno zużywa go jeden raz i wyświetla
potwierdzenie tylko po odczytaniu tego numeru z kontrolera obsługującego stronę.
Brak dostępu do magazynu lub numeru pomija potwierdzenie. Zapasowe przeładowanie
z banera wymaga przejęcia strony przez wybranego workera i ponownej kontroli pracy.

Wcześniejszy klient nie potrafi potwierdzić zakończenia pracy. Jego własny zegar może nadal
przeładować dokument po kliknięciu dawnego banera. Przy pierwszym przejściu po pobraniu
aktualizacji należy zakończyć pracę i zamknąć wszystkie okna aplikacji. Po opuszczeniu
zakresu rejestracji przeglądarka aktywuje oczekującą wersję w zwykłym cyklu PWA.
Ręczne F5 zachowuje odrębne daty wizyty i pomiaru. Szkic bez potwierdzenia treści
starszej wersji wizyty pozostaje w formularzu do sprawdzenia bez wznowienia edycji.

Jeśli użytkownik kliknął stary baner z otwartą kartą, wersja 1.1.772 mogła już
przenieść datę pomiaru do pola daty wizyty w szkicu podczas opuszczania dokumentu.
Przy odtwarzaniu Gabinet porównuje wtedy szkic z wczytaną kartą i zapisem tej samej
wizyty. Po potwierdzeniu rozbieżności pokazuje obie daty. W starszej kopii roboczej
brakuje informacji pozwalających odróżnić tę zmianę od świadomej korekty.
Status pozostaje ostrzeżeniem do czasu sprawdzenia danych. Aplikacja nie poprawia
dat w istniejących szkicach w tle.

Sprawdzają to m.in. `pwa-update-patient.spec.mjs`, `patient-status-pwa-update.spec.mjs`,
`visit-dates-reload.spec.mjs`, `baner-aktualizacji-bramka.spec.mjs` i `home-entry-rollout.spec.mjs`.

**Wykrywanie aktualizacji przy logowaniu (2026-12-17).** Powłoka sprawdza istniejącą
rejestrację kontrolera także przez `navigator.serviceWorker.ready`. Przy podpinaniu
nasłuchu sprawdza `registration.installing` i `registration.waiting`. Zdarzenie
`updatefound` mogło wystąpić jeszcze w poprzednim dokumencie lub przed zakończeniem
`register()`. Nasłuch dodany w trakcie instalacji nadal odbierze zmianę stanu.
Ponowne podpięcie tej samej rejestracji lub tego samego workera nie powiela banera.
Pierwsza instalacja bez kontrolera nadal nie wymusza przeładowania.

W Ustawieniach „pobrana aktualizacja” w wierszu wersji oznacza obecność workera
oczekującego na aktywację. „Jest gotowa” w sekcji aktualizacji pojawia się po
potwierdzeniu gotowości przez powłokę, która obsługuje kliknięcie. W trakcie
wczytywania lub sprawdzania okien sekcja informuje o oczekiwaniu. Przy blokadzie
pokazuje przyczynę, w tym brak odpowiedzi okna w przewidzianym czasie, jeśli
worker obsługuje tę informację. Brak odpowiedzi nie daje zgody na aktywację.
Zakończenie kontroli nie uruchamia aktualizacji bez kliknięcia.

Jeśli aktywny kontroler jeszcze nie obsługuje sprawdzania okien, po przekroczeniu
czasu oczekiwania strona może zapytać pobranego workera. Jego potwierdzenie obejmuje
wszystkie okna aplikacji w tym samym zakresie. Jawna odmowa kończy kontrolę bez
odpytywania drugiego workera. Ustawienia odróżniają niepotwierdzoną gotowość okien
od braku odpowiedzi samego mechanizmu aktualizacji.

### Potwierdzenie aktywacji w kilku oknach

Zwykła kontrola gotowości do wyświetlenia banera (`VILDA_UPDATE_CHECK`) nadal wymaga jednej odpowiedzi z każdego okna. Po kliknięciu „Aktualizuj” oczekujący service worker przy `SKIP_WAITING` pyta wszystkie pozostałe okna dwukrotnie. Każde pytanie ma własny kanał odpowiedzi i zachowuje dotychczasowy format `VILDA_UPDATE_IDLE` → `true` lub `false`. Dzięki temu karta otwarta w oknie A po udzieleniu pierwszej zgody, w trakcie czekania na odpowiedź B, wstrzymuje aktywację. Nowe okno wykryte pomiędzy pytaniami lub w ostatniej kontroli listy okien, odpowiedź inna niż `true`, brak odpowiedzi i błąd komunikacji także wstrzymują aktywację. Po zakończeniu pracy można spróbować ponownie. Nie ma blokady interakcji ani wymuszonej aktywacji.

Okno odpowiada odmownie od razu, gdy trwa praca. Przed wysłaniem zgody oczekującemu
workerowi ponownie sprawdza stan po zakończeniu bieżącego zdarzenia. W ten sposób
uwzględnia otwarcie karty rozpoczęte w trakcie obsługi zapytania. Do tego krótkiego
odroczenia używa lokalnego kanału wiadomości, który nie wymaga odświeżenia ekranu.

Na pierwszą rundę odpowiedzi przypada do 1800 ms. Powtórzenie i końcowa kontrola okien mieszczą się razem w 1000 ms. Worker sprawdza jeszcze raz termin bezpośrednio przed wywołaniem `skipWaiting()`. Na obie rundy i sprawdzenie okien łącznie przypada do 3000 ms, krócej niż 3500 ms oczekiwania strony. Aktualna strona dołącza czas wysłania żądania według `performance.timeOrigin + performance.now()`. Dla starszych stron bez tego pola czas biegnie od odbioru wiadomości przez worker. Starsza strona bez obsługi pytania o gotowość zablokuje aktualizację do zamknięcia okna po zapisaniu pracy. Między oknami nie są przesyłane identyfikatory ani dane pacjentów.

Aktywacja i przeładowanie strony są oddzielnymi decyzjami. Przeglądarka nie zapewnia atomowej blokady wszystkich okien. Jeżeli praca rozpocznie się już po ostatniej odpowiedzi danego okna, worker może przejąć kontrolę. Obsługa `controllerchange` oraz awaryjne odświeżenie ponownie sprawdzają lokalny stan tuż przed przeładowaniem. Wykrycie pracy lub brak pewności o jej stanie pozostawia zajęte okno z dotychczasowym dokumentem. Już zainstalowanego starszego workera nie można zmienić wstecz.

Nowy klient może dołączyć `reportTimeout: true` do prośby o sprawdzenie okien lub o aktywację. Gdy zabraknie odpowiedzi lub wyczerpie się czas na aktywację, worker zwraca `allowed: false` z dodatkowym `timedOut: true`. Aplikacja wyjaśnia wtedy, że okna nie potwierdziły gotowości na czas. Jawna odmowa w tej samej rundzie ma pierwszeństwo. Odpowiedź dla starszego klienta pozostaje bez dodatkowego pola. Również przy braku wsparcia dla nowej informacji klient respektuje każdą odmowę. Odświeżanie statusu nie ponawia `SKIP_WAITING`.

**Linia „Wersja aplikacji” w Ustawieniach (P-WERSJA-APLIKACJI, E2-PR1w; decyzja właściciela 4 z 2026-10-29 i decyzje z 2026-11-02, SW 1.1.439).** Ostatni akapit `.settings-content` w `ustawienia.html` (`#settingsAppVersion`, po strefie niebezpiecznej, poza akordeonami i kłódką; widoczny także dla gościa i w ramce powłoki) pokazuje wersję service workera, który naprawdę obsługuje stronę. Czytnik `window.VildaWersjaAplikacji` (`odczytaj`, `tekst`, `odswiez`) to blok dopisany na końcu istniejącego `inline_ustawienia_07.js` (ASCII, między znacznikami `/* P-WERSJA-APLIKACJI … */` i `/* /P-WERSJA-APLIKACJI */`, dostęp do okna tylko przez parametr `w`), a nie nowy plik: każdy nowy plik w pamięci offline to dodatkowe żądanie instalacji SW ponad limit 600 (`tests/unit/sw-precache-stron.test.mjs`), a nowe `?v=` istniejącego pliku wypiera poprzednie (P-SW-PRECACHE), więc liczba żądań zostaje 600. O bieżący numer czytnik pyta wyłącznie `navigator.serviceWorker.controller` (nie `registration.active`) wiadomością `{type:'VILDA_WERSJA'}` z portem `MessageChannel` (bez kontrolera: „nieustalona”; brak odpowiedzi w 2 s: „starsza wersja (numer nieznany)”); tą samą wiadomością osobno pyta `registration.waiting` („ · pobrana aktualizacja X”, przy milczeniu sam dopisek), a przy `registration.installing` dopisuje „ · pobieranie aktualizacji…”; SW odpowiada w nasłuchu `message` (gałąź po `SKIP_WAITING`, bez `skipWaiting`) własną stałą `SW_VERSION`. Odczyt przy starcie, `controllerchange`, `ready`, `updatefound`, `statechange` i powrocie do widocznej karty. Strona nie trzyma kopii numeru, nie czyta nazw pamięci offline, niczego nie zapisuje i nie wysyła żądań. W SW nie wolno dopisać drugiego tekstu `const SW_VERSION = '…';` (serwery testowe i `podbij-wersje` podmieniają pierwsze trafienie). Strażniki: `tests/unit/wersja-aplikacji.test.mjs`, `tests/e2e/wersja-aplikacji.spec.mjs`, `tests/e2e/wersja-aplikacji-mobile.spec.mjs`; wzorce zrzutów Ustawień (`tests/visual`) odświeża workflow „Wygląd”. Opis w `docs/clinical/ALGORITHMS.md`, wpis P-WERSJA-APLIKACJI.

## Testy i CI

`package.json` nie jest częścią runtime aplikacji. Definiuje narzędzia jakości:

- kontrolę polityki repozytorium;
- ESLint i kontrolę składni;
- Vitest dla wybranych czystych modeli;
- historyczne zestawy regresji PRO;
- Playwright dla stron, układu mobilnego i PWA/offline.
- siatkę zrzutów wyglądu (Playwright, `tests/visual`, `npm run test:visual`) i kontrolę dryfu stylów względem design systemu (`npm run design-system -- --strict`).

Workflow `.github/workflows/ci.yml` uruchamia się dla PR-ów do `audyt` i commitów na `audyt`. Nie należy zmieniać nazw istniejących jobów bez sprawdzenia ochrony gałęzi.

Workflow `.github/workflows/wyglad.yml` („Wygląd”, P-STYLE rata 1, decyzja właściciela 2026-09-28) uruchamia się tylko dla PR-ów zmieniających pliki, które mogą zmienić wygląd (arkusze, strony, skrypty powłoki i wyglądu, `design-system/`, testy wizualne). Ma dwa joby: dryf stylów względem `design-system/src` (`--strict`) i porównanie ośmiu stron w dwóch szerokościach i czterech trybach wyglądu z wzorcami PNG w `tests/visual/wzorce`. Na `ubuntu-latest` porównanie działa w trybie odczytu i zachowuje wzorce jako artefakt przypisany do PR-a i konkretnego SHA. Odrębny ręczny workflow `.github/workflows/wzorce.yml` z gałęzi `audyt` sprawdza pochodzenie artefaktu i zapisuje wyłącznie obrazy w gałęzi własnego repozytorium po potwierdzeniu jej aktualnego SHA. Autorzy forków mogą pobrać obrazy. [Procedura akceptacji wzorców](GITHUB_WORKFLOW.md#akceptacja-zmian-wyglądu). Skutek uboczny filtra ścieżek: zmiana renderowania z pliku spoza filtra (np. `app.js`) wychodzi dopiero przy najbliższym PR-ze ze stylami — wtedy odświeża się wzorce tak samo. Arkusze CSS są od tej raty sformatowane (`npm run css:formatuj`, dowód równoważności `npm run css:cssom`), a strażnik `tests/unit/css-sformatowany.test.mjs` nie dopuszcza powrotu postaci zminifikowanej.

**Tokeny w źródle (P-STYLE rata 2a, decyzja właściciela 2026-09-28).** Wartości kolorów, cieni, `z-index` i `opacity`, które design system nazwał tokenami, są w arkuszach zmiennymi `var(--token)` zadeklarowanymi w `:root` na początku `style.css` (jeden arkusz ładowany na każdej stronie; nazwy jak w `tokens.json`). Zamiana jest równoważna co do pikseli: zmienna dostaje dokładnie wartość literału i nie jest nigdzie nadpisywana; tokeny zmieniające wartość między trybami wyglądu (wielowartościowe w `tokens.json`) są celowo poza mapą, bo podmiana literału zmieniłaby wygląd w trybach kontrastu. Odwołania `var(--x, fallback)` istniejące w bazie do zmiennych, które dopiero teraz powstały, dostały równoważny token albo literał fallbacku, żeby zdefiniowanie zmiennej nic nie zmieniło. Narzędzia: `tests/scripts/tokenizuj-css.mjs` (mapa i reguły w `tests/support/tokeny-css.mjs`), dowód `tests/scripts/porownaj-style-obliczone.mjs` (style obliczone każdej strony w obu rewizjach), strażnik `tests/unit/css-tokeny.test.mjs`. Producent design systemu rozpoznaje partial z literałem jako tę samą regułę co źródło z `var(--x)` i odświeża go do postaci źródła.

**Rata 2b (wymiary).** Odstępy (`--space-*`, tylko w `margin`/`padding`/`gap`), promienie (`--radius-*`, tylko w `border-radius` i formach długich), grubości obramowań (`--border-hairline`/`-emphasis`/`-pro`, atom długości w `border`/`outline` i formach `-width`), rozmycie tła (`--blur-*`, funkcje `blur()`/`saturate()` w `backdrop-filter`) i wymiary układu (`--container-max-width`, `--drawer-width`… tylko w `width`/`height`/`flex-basis`/`grid-template-*`) są zmiennymi w tym samym bloku `:root`. Zasięg własności jest istotą tej raty: `12px` w `padding` to odstęp, w `border-radius` promień, a w `font-size` zostaje literałem. Poza mapą celowo: zero (nie jest odstępem), `--radius` (efektywnie 12px, bo późniejszy blok `:root` nadpisuje wcześniejsze 8px — literał 12px dostaje `--radius-12`), zmienne modułów z dalszych bloków `:root` (`--pulse-ring`, `--metabolic-summary-border-radius`, grubości obramowania podsumowania), osiem tokenów układu nazwanych od komponentu, których wartość dzielą niepowiązane elementy (44px to nie tylko strzałka powłoki), oraz punkty przełamania — `var()` w prelude `@media` jest niedozwolone. Poza obiema ratami zostają style inline stron i 509 kolorów bez żadnego tokenu (`npm run css:tokenizuj -- --kandydaci`).

**Rata 3 (warstwa trybów).** Tryby wyglądu to klasy `body` z `ios26-ui.js`: `glass-level-0…4`, `high-contrast-level-0…3` (0 = wyłączony) i `dark-bg-level-0…2`. Wartości zależne od trybu już przed tą ratą były zmiennymi: `--lg-*` na poziom szkła, `--hc-*` na poziom kontrastu, aliasy modułów (`--edu-*`, `--diet-ui-*`, `--nutrition-ui-*`, `--contact-*`, `--diab-*`) do `--hc-*`; jedyne nadpisania własności bezpośrednio w regule trybu to tło strony w `body.dark-bg-level-N` oraz reguły kontrastu w `style.css` i `vilda_auth_ui.css`, które z `!important` przebijają nadpisania skórki szkła (też `!important`) — to zostaje do raty 4. Rata 3 usuwa potrojenie: reguła wspólna dla trzech poziomów kontrastu powtarzała każdy selektor trzy razy (281 tripletów w `style.css`, `vilda_auth_ui.css`, `edu-video-ui.css`); teraz ma jeden selektor z `:is(.high-contrast-level-1, .high-contrast-level-2, .high-contrast-level-3)` — dopasowanie to suma trzech części, a swoistość `:is()` to maksimum argumentów, czyli swoistość jednej klasy, więc reguła wygrywa i przegrywa z tymi samymi regułami co dotąd (`:is()` było już używane w arkuszach). Bloki zmiennych na poziom zostają osobne. Narzędzia: `tests/support/tryby-css.mjs`, `tests/scripts/zwin-tryby-css.mjs`, strażnik `tests/unit/css-tryby.test.mjs`; producent design systemu rozwija zwiniętą postać do trzech części przy dopasowaniu partiali i rozwiązywaniu kaskady tokenów, a jego tokenizacja selektorów nie dzieli już `:is(a, b)` po spacjach. Dowód stylów obliczonych obejmuje wszystkie dziesięć trybów (`--tryby wszystkie`).

**Rata 4 (szkło jako baza).** Skórka `.liquid-ios26` jest zawsze włączona (`ios26-ui.js` dodaje klasę na `body`), a jej 208 reguł (957 deklaracji, 580 z `!important`) nadpisuje reguły bazowe. Kolejność bezpiecznych kroków: (4a) usunięcie martwych deklaracji bazowych, (4b) złożenie nadpisań do reguł bazowych z analizą kaskady per komponent, dopiero potem zdjęcie `!important` z warstwy kontrastu.

*Rata 4a (wykonana).* Deklaracja bazowa własności P jest martwa, gdy istnieje reguła nadpisująca, która po zdjęciu prefiksu skórki (`.liquid-ios26` z pierwszego złożenia; gołe `body` też znika, bo każdy element strony jest w `body`) dopasowuje co najmniej te same elementy (jej lista selektorów zawiera każdą część selektora bazowego w postaci kanonicznej), stoi w tym samym kontekście `@media`/`@supports`, deklaruje P z `!important` i jest na każdej stronie, na której jest reguła bazowa — czyli pochodzi z tego samego arkusza albo z arkusza globalnego (`ios26-v2.css`, `style.css`, `sidebar.css`, `vilda_chrome.css` są na wszystkich stronach; macierz stron × arkuszy czytana z `<link>` w HTML). Wtedy dla każdego elementu dopasowanego przez regułę bazową pasuje też nadpisanie, a nadpisanie zawsze wygrywa (ważne przeciw nieważnemu; przy dwóch ważnych — wyższa swoistość o klasę skórki; kolejność ładowania nie ma znaczenia), więc usunięcie martwej deklaracji nie zmienia żadnego zwycięzcy kaskady. Warunki są celowo zachowawcze: nadpisanie za kombinatorem dziecka (`body.liquid-ios26 > .x`), w innym kontekście `@media`, z arkusza nieglobalnego innego niż bazowy albo pokrywające tylko część listy selektorów bazowych nie liczy się. Premisa „skórka na każdej stronie” wymagała jednej poprawki: `subskrypcja.html` jako jedyna strona nie ładowała `ios26-ui.js` (ładowała arkusz skórki, ale `body` nigdy nie dostawało klasy), więc reguły bazowe były tam żywe — dowód stylów obliczonych to wykrył (przycisk synchronizacji w pasku); decyzją właściciela (2026-09-28) strona ładuje teraz `ios26-ui.js` jak wszystkie inne i ma skórkę oraz tryby wyglądu. Usunięte: 266 deklaracji (48 całych reguł) — `style.css` 197, `vilda_auth_ui.css` 39, `vilda_chrome.css` 29, `ios26-v2.css` 1. Narzędzia: `tests/support/szklo-css.mjs` (parser z pozycjami, analiza jedno- i wieloarkuszowa, usuwanie), `node tests/scripts/usun-martwe-css.mjs` (`-- --sprawdz`, `-- --raport`; `-- --partiale` czyści partiale design systemu z reguł już nieistniejących i z deklaracji martwych pod skórką z arkuszy globalnych, resztę odświeża `--update`), strażnik `tests/unit/css-szklo.test.mjs`. Dowód stylów obliczonych w dziesięciu trybach.

*Rata 4b (wykonana).* Nadpisanie skórki `.liquid-ios26 S { p: v !important }` jest ZŁOŻONE do reguły bazowej `S { p: v }` w tym samym miejscu arkusza, gdy dla każdej innej deklaracji o wspólnym longhandzie w kaskadzie każdej strony ładującej ten arkusz (linki i bloki `<style>` w kolejności dokumentu, `vilda_auth_ui.css` dowstrzykiwany przez `vilda_chrome.js` na końcu `<head>`, arkusze wstrzykiwane z JS spisane z przebiegu w Chromium) zwycięzca porównania „przed” i „po” jest ten sam: ważność, potem swoistość, potem kolejność w kaskadzie strony. Konkurentem jest deklaracja, której skrajne złożenie selektora nie jest dowodliwie rozłączne ze skrajnym złożeniem reguły skórki: inny typ elementu, inny `#id`, inny pseudoelement, inna wartość tego samego atrybutu, a także wiedza o DOM — klasa lub id występuje wyłącznie na znanych typach elementów (z HTML, szablonów HTML w JS i fabryk elementów w JS: `createElement`, `getElementById`, `querySelector(All)`, `f("tag", { class })`, zastępniki ikon `data-lucide` także jako `svg`); nazwa zapisywana w JS na nieustalonym odbiorcy jest „wolna” i może być na dowolnym elemencie, a dla kilkunastu takich nazw źródło typu podaje `tests/fixtures/skorka-fakty.json` (fakty ze wskazanym miejscem w kodzie, sprawdzane w spoczynku w Chromium na każdej stronie). Analiza jest per część selektora: część `button` składa się, choć `input[type=submit]` z tej samej reguły zostaje — reguła dzieli się na bazową i resztę skórki o tych samych wartościach. Kontekst `@media` nie zwalnia z porównania, ta sama własność o tej samej wartości nie jest konfliktem, konflikt znosi trzecia deklaracja pokrywająca konkurenta i wygrywająca z obojgiem przed i po, deklaracje jednej reguły o wspólnych longhandach składa się razem, a gdy para traci przez inną parę niebezpieczną niezależnie od reszty, najpierw wypada ta druga (inaczej jedna reguła blokowałaby łańcuchowo dziesiątki). Własności behawioralne (`display`, `position`, wymiary, `opacity`, `transform`, `transition`…) są poza ratą: skrypty ustawiają je inline, a `!important` skórki dziś to przykrywa. Krok 0 rozszerzył analizę raty 4a: pokrycie elementowe (każdy element bazowy pasuje do nadpisania; typ może wynikać z wiedzy o DOM), nadpisanie nieważne o wyższej swoistości, nadpisanie bez kontekstu zasłania bazę w każdym kontekście, reguła skórki jako baza pod inną regułą skórki, skrót zasłania longhand, martwa część selektora znika z listy, fakt „`_glass` tylko na elementach z listy `glassify()`” — usunięte 375 deklaracji (54 całych reguł, 10 części selektorów, puste bloki `@media`; opis PR raty 4b podawał 336/41 z wcześniejszego przebiegu). Złożono 123 deklaracje w 35 regułach (`style.css` 74, `vilda_auth_ui.css` 21, `vilda_chrome.css` 15, `ios26-v2.css` 11, `edu-video-ui.css` 2); z 785 par (deklaracja, część) czystych reguł skórki zostało 554: 448 z konfliktem w kaskadzie (m.in. generyczne `button` i `.card` przeciw regułom klas, których współwystępowania na jednym elemencie nie da się wykluczyć statycznie, oraz duplikaty zależne od kolejności arkuszy na stronie — `.diet-segmented-control button`, `.cel-wlasny-seg button`, `.has-vilda-chrome header` wygrywają dziś na jednych stronach, a przegrywają na innych), 98 behawioralnych, 7 z przeglądu JS (menu pomiaru w `vilda_auth_ui.js` tworzy przyciski ze stylem inline i `onmouseover`), 1 z arkusza wstrzykiwanego z JS. Pozostałe nadpisania są spisane z powodem w `tests/fixtures/skorka-nadpisania.json`; strażnik `tests/unit/css-skorka.test.mjs` wymaga, by lista nadpisań w arkuszach była dokładnie tą z fixture i by żadna para nie była składalna. Narzędzia: `tests/support/skorka-css.mjs` (analiza, złożenie, podział reguły, doganianie partiali), `tests/support/wiedza-dom.mjs` (wiedza o DOM), `tests/support/longhandy.mjs`, `tests/support/skorka-dom.mjs` i `node tests/scripts/zloz-skorke-css.mjs` (`--sprawdz`, `--raport`, `--dom` — arkusze wstrzykiwane z JS, style inline na dopasowanych elementach, spójność wiedzy o DOM; bez flagi składa w arkuszach, `--partiale` dogania partiale, `--zapisz` pisze fixture, `--js` wypisuje miejsca w JS ustawiające składane własności inline). Ryzyko resztkowe (zaakceptowane przez właściciela): styl inline ustawiany przez skrypt po interakcji na elemencie złożonej reguły — przegląd `--js` i przebieg `--dom` w spoczynku je zawężają, nie wykluczają. Dowód stylów obliczonych w dziesięciu trybach.

*Rata 4b bis (wykonana).* Recenzja scalonej raty 4b (Codex) wskazała dwie luki analizy: (1) nazwa klasy lub id nieobecna w wiedzy o DOM była traktowana jak „na żadnym elemencie”, choć skaner nie widzi nazw budowanych dynamicznie ani stałych w JS (`var KLASA = 'vild-age-auto'`, `classList.add(zmienna)`, atrybut w szablonie z wyrażeniem); (2) skrót `all` nie nakładał się z żadną własnością (`.faq-question { all: unset }`). Analiza rozróżnia teraz nazwę NIEOBECNĄ w kodzie (nie ma jej w HTML poza blokami `<style>` ani w JS, `wiedza.tokeny`; reguła martwa — niczego nie dopasowuje) od nazwy obecnej albo sklejalnej z tokenu-prefiksu lub sufiksu z łącznikiem (`'high-contrast-level-' + n`, `'cvs-' + stan`, `x + '-high'`), która nie zawęża typów — może być na dowolnym elemencie, a `all` nakłada się na każdą własność poza własnymi (`--*`) i jest własnością zatrzymującą złożenie. Pomiar na kopii bazy sprzed raty 4b (te same narzędzia, ten sam przebieg w Chromium): z utwardzonymi regułami 19 deklaracji w 10 regułach (części: `#thyroidCancerKidsCard .thy-disclosure-btn-static`, `h1`/`h2`/`h3` `letter-spacing`, `#dietRecommendationsPdfBtn`, sześć reguł `.chrome-sync-btn…` w `vilda_chrome.css`) nie było składalnych — konkurentami są reguły z klasami obecnymi w kodzie tylko jako stałe JS albo w szablonach z wyrażeniami; te deklaracje wróciły do postaci skórki (`.liquid-ios26 …`, `!important` jak przed ratą), a reszta złożeń nie zależała od żadnej z luk (`all` nie dotykało żadnej złożonej reguły). Lista nazw z selektorów nieobecnych nigdzie w kodzie — na ich nieobecności opiera się rozłączność — jest jawna w `tests/fixtures/skorka-nieobecne.json` (202 nazw; zarazem inwentarz selektorów martwych do kroku 7) i pilnowana strażnikiem: nazwa, która pojawi się w kodzie, ożywia reguły złożone bez `!important` i wymaga sprawdzenia ich kaskady. Ryzyko resztkowe: nazwa sklejona z dwóch gołych tokenów bez łącznika (`'is' + 'high'`) nie jest ani tokenem, ani prefiksem z łącznikiem — przegląd miejsc budujących nazwy dynamicznie (`class="${…}"` w szablonach, `className = zmienna`, `classList.add(prefiks + x)`) nie wskazał takiej konstrukcji. Nadpisań skórki zostaje 575 par (deklaracji 379).

*Krok 6 (wykonany jako inwentarz i strażnik, bez ujednolicania).* Progi szerokości w `@media` (`min-width`/`max-width`) we wszystkich źródłach stylów stron — arkuszach, blokach `<style>` i arkuszu wstrzykiwanym — są spisane w `tests/fixtures/breakpointy.json`: 38 progów w 74 zapytaniach (739 reguł), z których dwa niosą większość reguł (`700px` — 134, `992px` — 133), a kilka to sąsiednie warianty tej samej granicy (`599px`/`600px`/`601px`, `639px`/`640px`, `699px`/`699.98px`/`700px`, `991px`/`991.98px`/`992px`). Ujednolicanie progów zmienia układ przy części szerokości okna, więc zostaje decyzją właściciela; strażnik `tests/unit/css-breakpointy.test.mjs` wymaga, by nowa reguła używała progu z listy (nowy próg — świadoma decyzja zapisana przez `node tests/scripts/breakpointy-css.mjs --zapisz`), a lista kurczy się razem z nieużywanymi progami. Inwentarz: `node tests/scripts/breakpointy-css.mjs --raport` (`tests/support/breakpointy-css.mjs`).

*Krok 7 (wykonany): reguły nieosiągalne.* Reguła, której każda część selektora wymaga (poza pseudoklasami funkcyjnymi `:not`/`:is`/`:where`/`:has` i selektorami atrybutu) klasy albo id NIEOBECNYCH nigdzie w kodzie — nie ma ich w HTML poza blokami `<style>` ani w JS, nie da się ich skleić z tokenu-prefiksu ani sufiksu z łącznikiem (`nieobecnosc()` z raty 4b bis) — nie dopasowuje żadnego elementu i jest usunięta; nieosiągalna część znika z listy selektorów; pusty blok `@media` znika. Kryterium jest globalne (jedna wiedza dla wszystkich stron), także dla bloków `<style>` stron. Usunięto 370 reguł (1305 deklaracji) i 203 części selektorów w 10 arkuszach i 21 blokach `<style>` (największe: `style.css` 218 reguł, `vilda_auth_ui.css` 39, `cukrzyca.html` 32, `przelicznik-jednostek.html` 28); partiale design systemu dogonione (`usun-martwe-css.mjs --partiale` zna teraz bloki `<style>` jako źródła). Dowody: analiza statyczna (202 nazwy nieobecne, po usunięciu 0), sprawdzian w Chromium — żaden z 423 usuniętych selektorów nie dopasowuje elementu na żadnej z 22 stron w spoczynku (desktop i telefon), dowód stylów obliczonych w dziesięciu trybach. W arkuszach i blokach `<style>` nie ma być żadnej reguły ani części nieosiągalnej (test usunięto 30.12.2026, sprawdza to narzędzie z `--sprawdz`): nowy styl wymaga elementu z tą nazwą w kodzie (albo w tym samym PR). Narzędzie: `node tests/scripts/usun-nieosiagalne-css.mjs` (`--sprawdz`, `--raport`, bez flagi usuwa). Ryzyko resztkowe jak w racie 4b bis (nazwa sklejona z dwóch gołych tokenów bez łącznika); stany po interakcji nie są objęte sprawdzianem w Chromium, ale nazwa dodawana po interakcji istnieje w kodzie jako token, więc jej reguła nie jest nieosiągalna.

*Krok 5a (wykonany): style stron w arkuszach, nie w blokach `<style>`.* 38 bloków `<style>` z 17 stron (12,3 tys. wierszy HTML) przeszło do 21 arkuszy linkowanych W TYM SAMYM MIEJSCU dokumentu, więc kaskada — także względem arkuszy wstrzykiwanych z JS na końcu `<head>` i względem bloków stojących w `<body>` — nie zmieniła się: `vilda_embedded.css` to wspólny blok powłoki osadzonej z 10 stron (pierwsze źródło stylów; `terminarz.html` dokłada po nim jedną regułę we własnym arkuszu), reszta to `inline_<strona>_<NN>.css` (jak wyciągnięte wcześniej `inline_<strona>_<NN>.js`). Kolejne bloki idą do jednego arkusza tylko wtedy, gdy między nimi nie stoi link do arkusza (także czcionek), synchroniczny skrypt (wykonuje się w trakcie parsowania i mógłby wstrzyknąć arkusz w to miejsce) ani granica `<body>`; skrypt `defer`/`async`/`module` i dane `application/ld+json` nie rozdzielają (`docpro.html`: 8 bloków → 3 arkusze, w tym pięć bloków z `<body>` w jednym); `<body>`, `<script>` i `<style>` w komentarzu HTML nie są znacznikami. Wyciągnięte arkusze weszły pod ten sam reżim co reszta (osobne commity, te same narzędzia i reguły co w ratach 2b, 3, 4a i 4b): 1875 literałów zamienionych na `var(--token)` (16 zmiennych dopisanych do `:root`), 12 tripletów wysokiego kontrastu zwiniętych do `:is(…)`, 322 deklaracje (41 całych reguł) i 6 części selektorów martwych pod nadpisaniami skórki usunięte, 37 nowych par nadpisań skórki w fixture (601; 0 do złożenia); partiale design systemu dogonione (producent czyta arkusze linkowane przez strony spoza listy kanonicznej, w kolejności dokumentu, przed blokami `<style>` strony; 63 źródła). Dowód: style obliczone w dziesięciu trybach względem kroku 7 — 0 różnic stylu. Strażnik `tests/unit/css-inline.test.mjs` odrzuca blok `<style>` na stronie; narzędzie `node tests/scripts/wyciagnij-style-inline.mjs` (`--sprawdz`, `--raport`, bez flagi wyciąga). Poza krokiem: style inline ustawiane z JS i atrybutem `style=` — krok 5b; CSP stron nadal ma `style-src 'unsafe-inline'` (potrzebne stylom z JS).

*Krok 5b (wykonany jako inwentarz i strażnik, bez przenoszenia).* Style ustawiane wprost na elementach to 793 atrybuty `style=` na 11 stronach (1644 deklaracje, 204 różne wartości; najwięcej `docpro.html` 372 i `index.html` 186) i 2736 miejsc zapisu stylu elementu w 80 plikach JS (`el.style.x =`, `style.cssText`, `style.setProperty`, `setAttribute('style', …)`, znacznik ze `style="…"` w łańcuchu). Przeniesienie ich do klas nie jest refaktoryzacją, którą da się tu wykazać: 2561 miejsc w JS (94%) leży w 60 plikach zminifikowanych, w tym w modułach terapii — bez czytelnego źródła nie ma większej zmiany; w atrybutach `style=` 1584 z 1644 deklaracji (96%) dotyczy własności, które JS też ustawia albo czyta (`display` 351, `margin-top` 312, `font-size` 109…), a kod w rodzaju `el.style.display === 'none'` czyta styl inline — po przeniesieniu `display:none` do klasy zmieniłoby się zachowanie, czego dowód stylów w spoczynku nie wykaże; 16 plików JS nadpisuje cały styl elementu (`cssText`, `setAttribute`/`removeAttribute('style')`), co dziś kasuje także statyczne deklaracje. Dlatego krok 5b to inwentarz i strażnik: `tests/fixtures/style-elementow.json` trzyma liczby per plik, a `tests/unit/css-style-elementow.test.mjs` nie pozwala im rosnąć (nowy styl idzie do klasy w arkuszu strony albo komponentu); gdy ubywa, fixture odświeża `node tests/scripts/style-elementow.mjs --zapisz` (`--raport` pokazuje liczby, najczęstsze wartości i rodzaje miejsc w JS). Przeniesienie istniejących miejsc — na przykład własności, których JS nie dotyka (60 deklaracji: `min-width`, `list-style-type`…), albo całych modułów po udostępnieniu czytelnego źródła — jest decyzją właściciela z osobnym dowodem.

**Wyjątek dla dynamicznej geometrii osi LH/FSH (2026-10-04).** Zatwierdzona prezentacja wymaga ciągłego położenia granic i wyniku, zależnego od utrwalonych liczb. `vilda_lab_assessment_ui.js` ma jedno jawne miejsce ustawienia stylu: wyłącznie liczbowe zmienne `--low`, `--high`, `--value` i `--label-edge`. Kolory, typografia, układ i animacje pozostają w arkuszu komponentu. Skończone wartości i dozwolony zestaw zmiennych sprawdza test produkcyjnego renderera `lab-assessment-axes.test.mjs`; nie używamy klas zaokrąglających wynik do dyskretnych pozycji. Inwentarz świadomie odświeżono o ten jeden wpis skryptem `style-elementow.mjs --zapisz`; strażnik pozostałych miejsc pozostaje bez zmian.

**Mierzona rezerwa przewijania historii badań (2026-11-14).**
`vilda_lab_history_tab.js` przekazuje w jednym miejscu wyłącznie liczbę pikseli
`--vilda-lab-hist-scroll-reserve`. To brakujący zakres przewijania po przełączeniu
na krótszy widok, mierzony z `scrollTop`, `scrollHeight` i `clientHeight`.
Arkusz komponentu stosuje go za stopką; lista wyników zachowuje naturalną wysokość.
Zmiana filtra, danych lub zamknięcie widoku usuwa rezerwę. Stała klasa wymuszałaby
pustą przestrzeń również wtedy, gdy zakresu nie brakuje. Inwentarz obejmuje ten
jeden zapis; osobny test pilnuje jedynej dozwolonej zmiennej i braku innych zapisów
stylu, a testy produkcyjnego renderera sprawdzają wysokość, reset i spóźnione klatki.
Kolory, odstępy stałe i typografia pozostają w CSS.

**Dynamiczna geometria powiadomienia C/C1 (2026-10-24, zatwierdzona makieta).**
`vilda_save_feedback.js` ma cztery jawne zapisy stylu: `maxWidth`, `maxHeight`,
`left` i `top`, wyłącznie skończone liczby pikseli obliczone z widocznego viewportu,
safe area, aktualnego Docka i pływających przycisków. Stałe klasy nie odwzorowałyby
płynnej zmiany klawiatury ani zmiennego położenia Docka. Kolory, typografia,
obramowanie i animacje pozostają w arkuszu komponentu z istniejącymi tokenami.
Testy `save-feedback.test.mjs` oraz `centile-save-feedback.spec.mjs` wykonują
produkcyjne pozycjonowanie, w tym viewport powłoki i omijanie przeszkód.
Inwentarz odświeżono wyłącznie o te cztery miejsca; pozostałe limity pozostają
bez zmian. To część implementacji zatwierdzonych wariantów, bez refaktoryzacji
istniejących stylów inline.

**Dynamiczna geometria dialogów Przypomnień (2026-11-02, zatwierdzony wariant 2B).**
Stabilna rama formularza planu i biblioteki szablonów uwzględnia wysokość oraz
przesunięcie `visualViewport`, także gdy klawiatura zmniejsza widoczny obszar
bez zmiany media queries. Tylko opcja `remindersLayout` włącza dwa zapisy
zmiennych CSS w każdym module: `--vcp-dialog-viewport-height` i
`--vcp-dialog-viewport-top` w `vilda_care_plans.js`, `--vct-reminders-top` i
`--vct-reminders-height` w `vilda_care_templates.js`. Wartości pochodzą z
bieżących pomiarów przeglądarki; odstępy, kolory, typografia i pozostałe style
pozostają w arkuszach. Obsługa `resize`/`scroll` jest usuwana przy zamknięciu
lub zniszczeniu widoku. Inwentarz obejmuje dokładnie te cztery nowe miejsca;
nie zmienia limitów innych plików ani reguł strażnika. Test
`reminders-dialog-viewport-mobile.spec.mjs` sprawdza rzeczywistą geometrię
dialogów przy zmianie widocznego obszaru i zamknięciu, a testy stabilności
nagłówka obejmują otwieranie i powrót do Przypomnień.

### Równoległość zestawu przeglądarkowego (decyzja właściciela 2026-09-11)

Zestaw e2e szedł jednym wątkiem i urósł do 19 minut na CI, aż przestał się mieścić w limicie joba. Teraz **workery biorą po całym pliku**: `workers` w `playwright.config.mjs` to 4 na CI (tyle rdzeni ma runner `ubuntu-latest`), lokalnie decyduje Playwright. Zmienna `PLAYWRIGHT_WORKERS` nadpisuje jedno i drugie — do porównań A/B bez edytowania konfiguracji.

**Testy w jednym pliku zostają po kolei** (`fullyParallel: false`). To nie jest ostrożność na wyrost, tylko wynik pomiaru: audyt wszystkich 51 plików nie znalazł ani jednego, który trzymałby stan między swoimi testami, ale próba puszczenia testów z jednego pliku równolegle wywracała się na **czasie** — pliki, w których pojedynczy test trwa kilkadziesiąt sekund, przekraczały budżet, gdy cztery ich testy dzieliły te same rdzenie. Zysk był przy tym niewielki (lokalnie 24,3 min wobec 26,8 min), bo na czterech rdzeniach wiąże łączna praca, a nie układ plików.

**Warunek, który trzeba utrzymać.** Żaden plik e2e nie może trzymać mutowalnego stanu na poziomie modułu ani używać `beforeAll`/`afterAll`. Dziś nie musi — testy w pliku idą po kolei — ale to jedyna rzecz, która dzieli nas od włączenia równoległości także wewnątrz plików, a stan między testami wprowadza się niechcący i cicho. Pilnuje tego `tests/unit/e2e-rownoleglosc.test.mjs`.

**Co zostaje do rozważenia (odłożone decyzją właściciela 2026-09-11).** Zmierzony zysk na CI to 19 min 25 s → 14,5 min. Nie więcej, bo przez ostatnie 3 min 20 s biegu pracuje JEDEN worker, a trzy stoją: `ustawienia-panel-techniczny` przemiela swoje osiem testów po kolei, po ok. 32 s każdy. Żeby zejść niżej, trzeba rozbić ten ogon. Dwie drogi:

1. **Równoległość wewnątrz wybranych plików** — tylko dla tych, które nie są kruche czasowo. Wymaga wcześniejszego utwardzenia kilku testów; każdy taki wyścig wychodzi dopiero pod obciążeniem, tak jak pięć opisanych niżej.
2. **Potanienie najdroższych testów** — w `ustawienia-panel-techniczny` każdy z ośmiu testów od nowa zakłada konto sejfu i ładuje całą stronę. Te ~32 s idą głównie na przygotowanie, nie na sprawdzanie. Droga trudniejsza, ale daje więcej i nie wprowadza nowej klasy wyścigów.

**Kształt CI (decyzja właściciela 2026-09-11, po włączeniu reguły „Require branches to be up to date before merging").** Dwa przebiegi po każdym PR-ze — jeden na PR-ze, drugi po „Squash and merge" na `audyt` — dawały ok. 30 minut czekania. Po włączeniu reguły „up to date" drzewo po squashu jest **tym samym drzewem**, które przeszło testy na PR-ze, więc drugi przebieg e2e niczego nie dokładał. Teraz: na `push` do `audyt` idą tylko lint i testy jednostkowe (minuta; gałąź zachowuje własną historię zielone/czerwone), a e2e idą wyłącznie na PR-ze i przy ręcznym uruchomieniu (`workflow_dispatch`). Na PR-ze zestaw dzieli się na **trzy odłamki** na trzech runnerach naraz, każdy z czterema workerami (podział po czasie — akapit „Podział odłamków po czasie” niżej); job „Testy przeglądarkowe i PWA" zbiera ich wyniki i to on jest wymaganym statusem w regułach gałęzi. Odłamki nie czekają na job jednostkowy. **Co się traci:** regresję e2e wprowadzoną przez sam merge (przy regule „up to date" — tylko przez wyścig dwóch merge'ów w tej samej minucie) zobaczy dopiero następny PR, nie gałąź. Uznane za akceptowalne przy jednym autorze.

**Ogon po podziale na odłamki (pomiar 2026-09-11, PR #251).** Trzy odłamki zamknęły się w 2 min 18 s / 3 min 21 s / 4 min 47 s samych testów — Playwright dzieli po liczbie testów, nie po czasie, i najdroższy plik trafił do trzeciego. Dolna granica przy tym podziale to ok. 5 min na PR; więcej odłamków nie pomoże, dopóki jeden plik trwa ponad 4 minuty. Obie drogi powyżej pozostają aktualne; odłożone decyzją właściciela. (Od 2026-10-08 odłamki dzielą się po czasie — akapit „Podział odłamków po czasie” niżej.)

**Podział odłamków po czasie (E2E-ODŁAMKI, zlecenie właściciela 2026-10-08).** `--shard=k/3` Playwrighta dzieli zestaw po **liczbie testów**, kolejnymi plikami w kolejności kolejki (projekt desktop alfabetycznie, potem projekt mobilny). Odłamek 3/3 dostawał koniec alfabetu i cały projekt mobilny i w pięciu ostatnich przebiegach przed zmianą był najwolniejszy za każdym razem: 817–1016 s samych testów wobec 524–868 s w dwóch pozostałych, przy 20-minutowym limicie joba. Teraz każdy runner uruchamia `node tests/scripts/odlamki-e2e.mjs --odlamek=k/3 --zapisz=…` i dostaje listę plików dla `playwright test --test-list`. Podział liczy `tests/support/odlamki-e2e.mjs` z czasów plików zapisanych w `tests/fixtures/czasy-e2e.json`: najpierw LPT po sumach, potem poprawa wg **zasymulowanej kolejki** odłamka — Playwright daje każdy kolejny plik pierwszemu wolnemu workerowi, więc długi plik na końcu kolejki wydłuża ogon, choć suma jest wyrównana. Plik bez pomiaru (nowy) dostaje szacunek: liczba testów × mediana sekund na test. Podział jest deterministyczny (bez zegara i losowości), więc trzy runnery liczą go osobno i dostają to samo. Wyjątkiem w modelu kolejki i w LPT są siatki zamrażające (`PLIKI_CIEZKIE`, od 2026-12-16, PR #1295). Każda otwiera 4 konteksty przeglądarki naraz, więc model kolejki zachowawczo każe jej czekać na wszystkie workery i zajmować je wszystkie. Planer rozkłada je najpierw, do odłamka z najmniejszą liczbą siatek, a poprawa przydziału ich nie przenosi. Uzasadnienie i pomiary są w komentarzu przy `PLIKI_CIEZKIE`.

*Pomiar (2026-10-08, pełny zestaw lokalnie, 4 workery jak runner CI, 1216 testów w 255 plikach, 164 min pracy workerów).* Model kolejki odtwarza rzeczywisty przebieg: symulacja całego zestawu na 4 workerach daje 2469 s wobec zmierzonych 2497 s (1,1%), a 253 z 255 plików wystartowały dokładnie w kolejności modelu. Zasymulowane czasy trzech odłamków: dawne `--shard` 770 / 854 / 948 s, samo LPT po sumach 849 / 867 / 855 s, LPT z poprawą 825 / 825 / 825 s przy dolnej granicy 821 s (praca / 12 workerów). Najdłuższy odłamek krótszy o ok. 13%, trzy odłamki równe.

*Dlaczego skrypt sam sprawdza listę.* `--test-list` z ścieżką, której Playwright nie rozpozna (np. względną do korzenia repozytorium zamiast do `testDir`), daje **po cichu zero testów i zielony wynik**. Skrypt po zapisaniu listy uruchamia `playwright test --list --test-list=…` i kończy się błędem, jeżeli Playwright widzi inne pliki albo inną liczbę testów niż podział. Ten sam przebieg na prawdziwym Playwrighcie robi test jednostkowy `odlamki-e2e.test.mjs`, więc zmiana rozumienia list po aktualizacji Playwrighta wyjdzie już w `npm test`.

*Odświeżenie czasów.* Pełny przebieg z reporterem JSON i 4 workerami (jak runner CI), potem `node tests/scripts/odlamki-e2e.mjs --czasy-z=raport.json` (polecenie w `--pomoc`). Skrypt odmawia raportu z niepełnego przebiegu (test bez wyniku albo przerwany — sumy plików byłyby ucięte) i wypisuje testy z nieudaną pierwszą próbą, bo przekroczenie limitu zawyża plik o sam limit. Tabela pochodzi z lokalnej maszyny, a nie z runnera CI; podział zależy od proporcji między plikami, nie od bezwzględnych sekund. Nieaktualna tabela nie psuje poprawności — nowe pliki dostają szacunek, a każdy plik nadal trafia do dokładnie jednego odłamka — tylko z czasem gorzej wyrównuje odłamki. `--plan` pokazuje podział i szacowane czasy bez uruchamiania testów.

**Czego równoległość nie wybacza.** Każde „kliknij i od razu sprawdź" oraz każde odmierzone `waitForTimeout` staje się wyścigiem, gdy maszyna jest obciążona. Pięć takich miejsc wyszło dopiero po zrównolegleniu i wszystkie były **latentne od dawna** — jeden wątek na nieobciążonej maszynie po prostu nigdy nie przegrywał. Asercja ma czekać na **warunek**, a nie na upływ czasu; jeżeli wartość zapisuje się przez adapter ALBO awaryjnie do `localStorage`, test ma czytać ją tak, jak czyta ją moduł, a nie zaglądać do jednego magazynu.


CodeQL jest osobnym skanem bezpieczeństwa. Jego alert nie potwierdza podatności bez analizy, a brak alertu nie potwierdza bezpieczeństwa ani poprawności klinicznej.

## Inwarianty architektury

1. Strony działają w shellu i jako samodzielne dokumenty.
2. Ramki komunikują się tylko przez jawnie określone kanały same-origin.
3. Moduł kliniczny liczy na własnych danych i nie modyfikuje niepowiązanej karty.
4. Stan UI i wartości pochodne nie są automatycznie danymi pacjenta.
5. Obliczenie, renderowanie, efekty runtime i zapis pozostają rozdzielone tam, gdzie istnieją osobne moduły.
6. Test odwołuje się do kodu produkcyjnego, a nie duplikuje jego implementacji.
7. Zmiana PWA uwzględnia migrację istniejącego cache i scenariusz offline.
8. Przed wdrożeniem publiczny artefakt musi przejść kontrolę kompletności „na czysto”, bez polegania na plikach pozostałych z poprzedniej wersji. Obecny proces nie potwierdza tego jeszcze automatycznie.
9. Źródło danych pacjenta, które odświeża swoją pamięć asynchronicznie, ogłasza zmianę wspólnym sygnałem `vilda:zrodlo-pacjenta-zmienione` (`vilda_zrodla_pacjenta.js`). Ciche odświeżenie pamięci to wyścig z przypadkowym przemalowaniem strony, a przegrany wyścig zostawia na ekranie wynik z niewłaściwej siatki aż do przeładowania.

## Kierunek: wielopopulacyjność (decyzja właściciela 2026-09-09)

Aplikacja ma w przyszłości działać międzynarodowo. Docelowo użytkownik będzie mógł wybrać
populację odniesienia (a być może i pochodzenie etniczne), więc **każdy zestaw norm musi być
danymi, nie założeniem wbudowanym w silnik**.

Reguła projektowa dla wszystkich nowych modułów referencyjnych:

1. **Dane oddzielone od silnika.** Normy mieszkają w osobnym pliku danych (wzorzec, który
   aplikacja już stosuje: `sga_intergrowth_data.js`, `sga_malewski_data.js`,
   `bayley_pinneau_data.js`), a silnik jest bezpaństwowy i przyjmuje źródło jako argument.
2. **Rejestr źródeł zamiast wartości domyślnej wbudowanej w kod.** Silnik wystawia listę
   dostępnych źródeł z metadanymi: populacja, kraj, lata zbierania danych, zakres wieku,
   dopuszczalny odstęp pomiarów, metoda (LMS / centyle / wzór), cytowanie z DOI.
3. **Populacja odniesienia jest częścią wyniku, nie przypisem.** Każdy wynik niesie nazwę
   źródła, żeby dało się je pokazać lekarzowi i zapisać w rekordzie — tak jak siatki
   wzrostowe niosą już `source` (`PALCZEWSKA` / `OLAF` / `WHO`). Wynik badania przypięty
   z przelicznika niesie kopię użytego zakresu z opisem populacji i źródłami
   (`labResult.range`, `vilda_lab_range_snapshot.js`, LAB-HISTORIA 6.3), więc historia nie
   zależy od tego, jakie normy będą wybrane później.
4. **Brak polskich norm nie jest wymówką do milczenia, ale musi być nazwany.** Dla tempa
   wzrastania polskich norm nie ma (sprawdzone: monografia Palczewskiej jest przekrojowa);
   używamy najbliższej populacji i mówimy o tym wprost.

Ta reguła obowiązuje wstecz przy każdej modyfikacji istniejących modułów referencyjnych i
z góry przy każdym nowym. Wybór populacji w interfejsie jest osobnym, późniejszym etapem —
architektura ma być na niego gotowa, zanim powstanie.

## Usuwanie ręcznych ustaleń w planie opieki

„Zapisz ustalenie” tworzy dokument oraz wpis w historii planu. Usunięcie ustalenia
jest jedną operacją: usuwa bieżący dokument i dopisuje potwierdzenie usunięcia do
planu. Nie wycina wcześniejszego wpisu z historii, ponieważ starsza kopia mogłaby
odtworzyć go przy scalaniu. Widok planu i wyszukiwarka pomijają usunięte ustalenie
na podstawie decyzji potwierdzonej przez vault, także gdy stary dokument dotrze
przed informacją o jego usunięciu albo zostanie ponownie przesłany przez starsze urządzenie.

Potwierdzenie korzysta ze standardowych pól logu wersji 1, zachowywanych przez
wcześniejsze klienty. Jego ograniczony, wersjonowany zapis przechowuje identyfikator
pacjenta z chwili operacji, potrzebny po scaleniu kart. Jest to wyłącznie dane do
weryfikacji: usunięcie musi mieć zgodny fingerprint operacji oraz powiązanie z logiem
w historii pochodzenia. Samo wpisanie podobnego tekstu nie oznacza usunięcia.

Można usuwać wyłącznie wpisy o potwierdzonym pochodzeniu z operacji dodania
ręcznego ustalenia. Sama nazwa, treść, prefiks identyfikatora lub rola dokumentu
nie uprawniają do usunięcia. Wyniki, kroki i ich uzasadnienia zachowują własne
reguły. Przed zapisem sprawdzane są konto, wersja planu oraz niezmienność dokumentu
pokazanego w potwierdzeniu. Edytowany dokument albo niepełny dowód pochodzenia
nie otrzymuje uprawnienia do usunięcia; wcześniejszy log może nie zawierać wszystkich
późniejszych zmian jego tytułu i pól klinicznych.

Wcześniejszy zapis pozostaje dostępny przez „Opcje planu → Wcześniejsze wersje
planu”. Jest to widok pomocniczy; nierozstrzygnięte różnice po synchronizacji
pozostają widoczne w głównym widoku do czasu ich przeglądu. Starszy interfejs może
nadal pokazywać oryginalny przebieg, dlatego oba urządzenia powinny korzystać
z aktualnej aplikacji. Odtworzenie wyłącznie starej kopii na pustym urządzeniu
nie ujawnia późniejszej decyzji o usunięciu, dopóki urządzenie się nie zsynchronizuje.

## Dług architektoniczny

- proces źródło → artefakt publiczny nie jest jeszcze automatycznie odtwarzalny z tego repozytorium;
- część zminifikowanych plików utrudnia recenzję i analizę CodeQL;
- szczegółowa dokumentacja bezpieczeństwa i biznesu wymaga przeniesienia do prywatnego repozytorium;
- biblioteki i zasoby zewnętrzne wymagają kompletnego rejestru wersji, licencji i not prawnych;
- kompletność czystego artefaktu wdrożeniowego wymaga osobnej kontroli przed automatyzacją publikacji;
- domyślna gałąź GitHuba powinna zostać przełączona ze starego `main` na `audyt` po zachowaniu historycznego `main`.


## Karta pacjenta B1 w nowej stronie głównej

Wariant B1 jest prezentacją istniejącej natywnej Karty pacjenta w torze
`agent/nowa-strona-glowna`. Mała karta zachowuje trzy zakładki Badania / Plany /
Notatki. Rozwinięcie korzysta z natywnego `showPatientCard` i jego aktorów,
obliczeń, routingu oraz historii. `vilda_home_patient_native.js` dekoruje ten
widok wyłącznie przy włączonym podglądzie nowej strony i jawnym znaczniku
wywołania. Pełna karta ma menu sekcji po lewej, wspólną geometrię okna i krótkie
menu operacji pacjenta. Sześć dotychczasowych obszarów zachowuje swoje modele.
Dodatkowy obszar Leczenie montuje `vilda_patient_treatment_ui.js`.

Status pokazuje natywne wyniki i ich klasy oceny. Warstwa prezentacji nie liczy
własnych centyli, BMI, Cole'a ani norm tempa. Brak oceny pozostaje neutralny.
Ocena SGA jest skrótem zapisanych danych; formularz danych okołoporodowych
pozostaje w głównym formularzu. Mała karta i podglądy są odczytami, bez
modyfikacji formularza bieżącego pomiaru.

Natywne notatki w pełnej karcie zachowują oryginalny edytor i mechanizm
konfliktów. `vilda_home_patient_native_note.js` wiąże ich prezentację z czasem
życia konkretnej karty. Zakładka Leczenie otrzymuje natywne panele GH i otyłości
oraz korzysta z odrębnych, ręcznie wpisanych dokumentów `treatmentContext`.
Kontrakt zapisu, wersjonowanie, transport i relacje opisuje
[PATIENT_TREATMENT.md](PATIENT_TREATMENT.md). Te strukturalne dokumenty mają
własne miejsce w Leczeniu i nie zastępują ostatniej zwykłej notatki na stronie
głównej. Zamknięcie lub zmiana właściciela usuwa otwarte formularze i ich dane.

### Odnowienie PRO przy otwartej karcie

Powłoka i Start sprawdzają podpis niezależnie. Nowa wartość w pamięci przeglądarki
może być widoczna przed zdarzeniem `storage`. Podczas sprawdzania następnego
potwierdzenia `hasAccess()` blokuje działania. `isRenewing()` pozwala zachować
zamaskowany, nieaktywny formularz tylko w sesji z dotychczasowym ważnym potwierdzeniem.
Pierwsze logowanie, brak potwierdzenia i ogólny stan `unknown` nie wystarczają.
`vildaProRenewalChanged` zawiadamia o weryfikacji i jej wyniku również wtedy, gdy
plan pozostaje ten sam. `vildaProAccessChanged` nadal dotyczy zmiany dostępu.

Generator, karta i jej edytory sprawdzają ponownie sesję, pacjenta i źródło danych
przed odsłonięciem widoku. Utrata dostępu lub właściciela powoduje usunięcie
formularza. Odczyt można ponowić, zapisu aplikacja nie powtarza. Pobranie DOCX
przerwane w trakcie generowania pliku wymaga ponownego kliknięcia. Pusty kontener
Przeglądu z aktualnym właścicielem wczytuje się ponownie na wybranej zakładce.
Regresję sprawdzają `tests/unit/pro-execution.test.mjs` i
`tests/e2e/karta-odnowienie-pro.spec.mjs`.

### Lokalny katalog ICD-10

Wyszukiwanie kodu rozpoznania w Leczeniu ma odrębne warstwy:
`vilda_icd10_pl_data.js` (przypięte źródło i metadane),
`vilda_icd10_search.js` (czysty indeks przyjmujący katalog jako argument) oraz
`vilda_icd10_picker.js` (tymczasowy combobox związany z właścicielem edytora).
`vilda_patient_treatment_ui.js` przekazuje pickerowi zdarzenia z istniejącego
izolowanego handlera capture. Dopiero jawny wybór zmienia ukryte pole kodu;
wyszukiwanie nie zapisuje danych pacjenta. Model dokumentów leczenia i sejf
pozostają bez zmian. Źródło odtwarza deterministyczny generator
`tools/build-icd10-pl.py`; archiwum źródłowe jest poza eksportem aplikacji.

### Aktualna baza publiczna sejfu a historyczny dowód integracji

`runtime/clinical-workspace-v1/manifest.json` rozróżnia dwie informacje:
`baseVaultSHA256` jest aktualną bazą publiczną dla następnej pracy w prywatnym
`vilda-source`; `nativeIntegrationBaseVaultSHA256` zachowuje pierwotny, sztywno
przypięty dowód integracji V1. `integratedVaultSHA256` identyfikuje historyczny
obraz tej integracji, a `publicVaultSHA256` — pełny bieżący artefakt publiczny.

Podczas następnego składania w `vilda-source` użyj `currentRemovalHook` z tego
manifestu jako pierwszej podmiany dla **aktualnej** bazy. Pole `nativeHooks[0]`
opisuje wydanie historyczne. W prywatnym `tools/build-clinical-workspace-runtime.mjs`
uaktualnij listę `HOOKS` i tę samą parę w funkcjach nakładania i odwracania
fragmentu. Obie strony podmiany mają przekazywać `AccountRemovalResume`.
Pozostałe pozycje pochodzą z `nativeHooks.slice(1)`. Wstaw fragment bezpośrednio
przed `currentNativeFragmentBefore`, początkiem bloku leczenia. W starszej wersji
prywatnego generatora zastąp tu kotwicę `const $s={__vildaVault:`.

`node tools/update-clinical-workspace-base.mjs --write` najpierw sprawdza
odtwarzalne publiczne delty, następnie usuwa wyłącznie chroniony fragment V1
i odwraca jego dokładne haki. Publiczne warstwy wizyt, Klirensu i leczenia
pozostają w nowej bazie. Ponowne zastosowanie haków i fragmentu musi odtworzyć
cały artefakt bajt w bajt. `check_clinical_workspace_boundary.mjs` niezależnie
sprawdza aktualne hashe i pierwotną redukcję do przypiętej bazy; nie dopuszcza
niepowiązanych zmian. Po końcowej zmianie sejfu metadane odświeżamy w tym samym
PR. Chronione moduły i historyczne archiwa pozostają niezmienne.

### Jednostki lab. na bezczynnym Starcie

Powłoka może przygotować jedną ukrytą ramkę Jednostek lab. po 2,5 s bez aktywności,
dopiero przy gotowej planszy startowej Gabinetu i odblokowanym koncie, bez otwartej
karty pacjenta, aktywnego pola edycji ani otwartego menu. Aktywność lub zmiana trasy
unieważnia oczekujące zadanie. Gdy przeglądarka udostępnia kolejkę bezczynności,
ładowanie nie ma limitu czasu wymuszającego uruchomienie w zajętej klatce. Wyłączone
jest przy ukrytej karcie, aktualizacji, trybie oszczędzania danych, wolnym połączeniu
2G i w stanie offline. Kliknięcie Jednostek lab. w trakcie przygotowania korzysta
z tej samej ramki; przy braku przygotowanej ramki działa zwykłe otwarcie. Nie
zmienia to odtwarzania sesji, uprawnień zapisu, wyników ani konwersji jednostek.

### Anonimowy szkic po uzgodnieniu siatki (2026-12-17)

„Wyczyść” przywraca domyślną siatkę. Gdy ostatnie odświeżenie formularza
ustawia ją po utworzeniu pustego modelu, ponowne obliczenie usuwa rozbieżność.
Nie zmienia to warunków zapisu szkicu z pomiarami.

DocPro FREE pokazujący jedynie baner subskrypcji nie przejmuje anonimowej wizyty
potwierdzonej przez Start, również gdy na obu ekranach siatka już jest zgodna.
Zachowuje tylko potwierdzenie niezmienionego odczytu. Przy bezpośrednim przejściu
z tego banera do Klirensu powłoka zachowuje odniesienie do ostatniego wyjścia
ze Startu, o ile wciąż potwierdza odczyt. Klirens ponownie sprawdza właściciela
oraz dokładną treść szkicu. Sam baner nie dostaje uprawnień do zapisu.
Zmiana dokumentu, konta, danych lub uprawnień unieważnia potwierdzenie.

**Nowe ekrany wejścia (P-NOWE-WEJSCIE, 2026-12-29, domyślnie włączone).** `vilda_wejscie.js` i `vilda_wejscie.css` rysują ekran startu, wejścia bez konta i krok 3 kreatora oraz zmieniają wygląd pozostałych ekranów logowania. Działania (kreator, QR, hasło, odtworzenie, gość) wykonuje nadal `vilda_auth_ui.js`, który przekazuje je przez `VildaWejscie.podlacz()`; haki mają postać `i.VildaWejscie?.metoda?.()`. Powrót do poprzednich ekranów jest osobny dla przeglądarki: adres z `?nowe-wejscie=0` zapisuje `localStorage['vilda-nowe-wejscie']='0'`, a `?nowe-wejscie=1` usuwa ten zapis. Po powrocie moduł udostępnia tylko `on()`. Kod poprzednich ekranów usuniemy osobno, gdy nowe się sprawdzą.

**Wejście samym kodem z oczekiwaniem (P-ODZYSKIWANIE-Z-OCZEKIWANIEM, 2026-12-31).** Dotyczy kodu `vsr4.`. Karta „Użyj zapasowego kodu” pyta `GET /v1/health`; nowe ekrany pokazują się tylko przy `v4RecoveryWait: "enforce"` albo gdy serwer odpowie na kod `425` z polem `case`. W każdym innym przypadku, także bez odpowiedzi w 2,5 s, działa dotychczasowy ekran kodu.
- *Numer zgłoszenia.* Pierwsze wysłanie kodu zwraca numer i termin. Po terminie numer i kod razem dodają jedno urządzenie. Przeglądarka pamięta numery w `vilda-zgloszenia-v1` ze skrótem kodu, do wejścia, odrzucenia przez serwer albo 60 dni; samego kodu nie zapisuje. O ważności decyduje tylko serwer (sprzeciw przesuwa terminy), więc ponowne wysłanie kodu najpierw pyta o numery już wydane. Poprzednie ekrany (`?nowe-wejscie=0`) po odpowiedzi `425` pokazują pole numeru na ekranie kodu.
- *Poświadczenie urządzenia* (`recoveryAttempt(kod, {lasting:true})`) trafia do `localStorage`, zaszyfrowane kluczem z kodu, zanim pójdzie `recover`: serwer wiąże z nim numer, więc po utraconej odpowiedzi i zamknięciu karty to samo urządzenie musi się nim przedstawić. Po `409 checkpoint_conflict` powstaje nowe, z tym samym numerem.
- *Czas* podaje serwer (`now`); zegar urządzenia służy tylko do wyświetlania.

**Ostrzeżenie o użyciu kodu (P-OSTRZEZENIE-KODU, 2026-12-31).** Odpowiedź `state` może nieść `recoveryNotice` (urządzenie z pełnym dostępem) albo `restrictedUntil` i `readOnly` (urządzenie dodane samym kodem). Dopiero wtedy `vilda_epoch_sync.js` wczytuje `vilda_ostrzezenie_kodu.js`; bez tych pól nic się nie wczytuje i nic nie widać.
- *Gdzie.* Pasek stoi w nagłówku okna głównego, także gdy odczyt zrobił panel powłoki. Używa klasy paska „Zapis w chmurze”, bo nagłówek mierzy swoją wysokość. Ekrany są w osobnym `<dialog>`, a nie w nakładce logowania: ta może trzymać bazę pacjentów z niezapisanym formularzem. Blokada konta usuwa oba.
- *Decyzje* idą przez `VildaEpochSync.recoveryDevices/objectRecovery/reviewRecoveryDevice`, każda z kontrolą sesji sejfu. „To ja” to tylko zapis `vilda-kod-widziane-v1:<userId>` w tej przeglądarce (czas zgłoszenia, rozpoznane urządzenia); nowe zgłoszenie pokazuje pasek ponownie, a urządzenie czekające na decyzję pokazuje go zawsze. Urządzenie, które dostało pełne prawa samo po 7 dniach, serwer liczy już jak zwykłe, więc lista oznacza je jako niepotwierdzone i mówi, że trzeba je usunąć. Po sprzeciwie pasek zostaje do zmiany kodu.
- *Ograniczone urządzenie.* `423` ma kod `SYNC_DEVICE_RESTRICTED`. Przygotowanie nowego kodu, klucza dostępu i nowego urządzenia kończy się odmową, zanim cokolwiek powstanie, bo rozpoczęta i odrzucona zmiana kodu zatrzymałaby zwykłą synchronizację. Przy `readOnly` zmiany zostają na urządzeniu, wysyłka nie jest ponawiana. Po odczycie, w którym serwer znów na nią pozwala, okno główne raz wysyła całą kartotekę: obejmuje to zmiany z paneli i sprzed przeładowania strony. Ostatnią odpowiedź serwera pamięta okno główne, panele pytają je.
- *„Zmień kod”* otwiera ekrany zmiany kodu opisane niżej.

**Ponowne połączenie urządzenia (P-PONOWNE-POLACZENIE, 2026-12-31).** Urządzenie, które straciło powiązanie (`relinkRequired`), wraca kodem QR do otwartego profilu: `initiateQRLogin({relink:true})` i `relinkQRLogin` działają tylko przy odblokowanym koncie, przyjmują wyłącznie to samo konto i nie zakładają drugiego profilu. `VildaSyncEpoch.install` zachowuje niedokończone zamykanie starej linii (`retirement`). Pasek i ekrany są w `vilda_ostrzezenie_kodu.js`; po połączeniu zmiany wysyła kolejno każde okno z `VildaSession.getUnsentWindows(true)`, a „Wysłane” pojawia się dopiero, gdy żadne nie czeka.

**Zmiana kodu odzyskiwania (P-ZMIANA-KODU, 2026-12-31).** Konto z włączonym zabezpieczeniem zmienia kod na trzech ekranach okna głównego (`vilda_ostrzezenie_kodu.js`), otwieranych przez `VildaEpochSync.noteCodeChange(sejf, 'zmien'|'sprawdz')`, także z panelu Ustawień. Formularz `#syncEpochForm` służy już tylko pierwszemu włączeniu i dokończeniu przejścia ze starej synchronizacji.
- *Przed zmianą* aplikacja pyta `recovery-devices` o urządzenia czekające na decyzję i o termin następnej zmiany (`freeChangeAt`, `codeChangeAt`). Brak odpowiedzi nie blokuje: rozstrzyga serwer.
- *Odmowa serwera cofa zmianę.* Rozpoczęta zmiana zatrzymuje zwykłą synchronizację, dlatego `activate` zwalnia ją, gdy na pewno nie zaszła: nic nie wyszło z urządzenia albo serwer jasno odmówił, a nowe poświadczenie nadal nie działa. Kod i klucze szkicu zostają do ponownego użycia. Po przyjęciu zmiany albo przy niejasnej odpowiedzi (zerwane połączenie, `503` bez powodu) zostaje rozpoczęta.
- *Niedokończona zmiana* pokazuje pasek i ekran „Dokończ zmianę”. Wybór kluczy dostępu jest zapisany w szkicu. Jeśli serwer zmianę przyjął, domyka ją także pierwsza zwykła synchronizacja; pasek mówi wtedy, że działa nowy kod. O tym, który kod działa, ekran wnioskuje z `codeTag` (skrót kodu bieżącej epoki) i `startedCode` (skrót rozpoczętej zmiany), nigdy z samego `started: false`. Dokończenie bierze kod przez `prepareSyncEpoch(hasło, true)`, które nie tworzy nowego szkicu. Blokada `vilda-zmiana-kodu:<userId>` (Web Locks) odróżnia zmianę trwającą w innej karcie od przerwanej.
- *Sprawdzenie zapisanego kodu* odbywa się na urządzeniu, przez skrót `recoveryHash` w zaszyfrowanym zapisie uprawnień. Zna go urządzenie, na którym kod powstał. Serwera nie wolno o to pytać: samo pytanie kodem otwiera zgłoszenie i ostrzeżenie.
- *Zdania warunkowe.* „72 godziny” pojawia się tylko przy `v4RecoveryWait: enforce`, a „Poprzedni kod zachowaj do…” tylko wtedy, gdy `versions` zawiera wersję zachowaną przy tej zmianie.

**Ekran „Plan PRO wygasł” (P-NOWE-WEJSCIE, 2026-12-29).** Po świeżym logowaniu `poZalogowaniu()` w `vilda_wejscie.js` pokazuje go tylko wtedy, gdy `refreshEntitlement()` zwróci dokładnie `{ok:true, plan:"free"}` i konto miało PRO: jest ślad `vilda-mial-pro-v1:<userId>` (zapisywany, gdy `hasAccess()` jest prawdą) albo `GET /trial` podał termin z przeszłości. Wygasły lokalnie podpis planu (72 h bez internetu) i stan `free` z pamięci nie wystarczają. Konto na urządzeniu widzi ekran raz na wygaśnięcie (`vilda-pro-wygasl-pokazano-v1:<userId>`) i nie później niż 5 s po logowaniu. Tryb chmury i sesja jednorazowa widzą go przy każdym logowaniu bez PRO, także bez śladu wcześniejszego planu, bo nowe zmiany tam przepadają; sesja jednorazowa ma tytuł „Plan PRO nie jest aktywny”. Kopię `.wiw` konta w trybie chmury aplikacja wykonuje dopiero po wyłączeniu tego trybu, dlatego ekran podaje taką kolejność. Ekran czeka na zamknięcie logowania i akceptację regulaminu. Niczego nie blokuje i nie zmienia uprawnień.

**Okres próbny na stronie subskrypcji (P-SUBSKRYPCJA-PROBA, 2026-12-29).** `inline_subskrypcja_00.js` przed pokazaniem oferty „30 dni za darmo” pyta `GET /trial`: termin z przeszłości albo 409 ukrywa ofertę i zostawia zakup, 404 ją pokazuje. Bez odpowiedzi oferta zostaje, a rozstrzyga `POST /trial`; termin z przeszłości w odpowiedzi 200 nie jest sukcesem. Konto z odroczonym kontaktem z serwerem (`serverContactAllowed() === false`) nie pyta samo.

- *Regulamin.* Przy nowych ekranach `vilda_terms_gate.js` czeka, dopóki w nakładce logowania widać ekran z zamkniętej listy `tgEntry`. Nowa osoba akceptuje regulamin w kroku 1 kreatora (zapis przed `createUser`) albo przed wejściem bez konta. Każda inna droga bez zapisanej akceptacji kończy się dotychczasowym oknem, także przy braku modułu logowania i po 10 s oczekiwania na start. Stronom bez własnego okna regulaminu dołącza je `vilda_wejscie.js` po starcie modułu logowania; strony, które wczytują logowanie dopiero na żądanie (`vilda_chrome.js`, `vilda_session_bridge.js`), dostają także nowe ekrany. Na stronach regulaminu i polityki prywatności okno się nie otwiera. Nowy ekran wejścia musi mieć klasę z listy; ekran wewnątrz aplikacji nie może jej mieć.
- *Kopia na serwerze.* Wybór w kroku 3 nie włącza synchronizacji, bo bez PRO serwer odmawia zapisu. Zapisuje życzenie `vilda-chce-kopii-v1:<userId>` i zdejmuje `vilda-server-deferred-v1:<userId>` (zgoda na kontakt z serwerem), a synchronizację włącza `vildaProAccessChanged` z planem `pro` i datą w przyszłości. Ręczne wyłączenie synchronizacji kasuje życzenie.
- *Grafiki* z katalogu `wejscie/` są ozdobą na ekranach od 992 px, poza precache; bez sieci albo po błędzie wczytania zostaje samo tło, bez podpisu. Obraz lekarki z dzieckiem wygenerowała AI i ma o tym podpis oraz znacznik w metadanych.
