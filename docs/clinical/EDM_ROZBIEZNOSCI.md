# Rozbieżności z zasadami dokumentacji medycznej (EDM)

Lista prowadzona od 7 grudnia 2026 na polecenie właściciela. Zasady i decyzje są w
[instrukcji dla agentów](EDM_AGENT_GUIDE.md), przepisy z cytatami w [EDM_ZRODLA.md](EDM_ZRODLA.md).

Każdy wpis ma regułę, stan aplikacji i status. Statusy:

- **do wdrożenia** — decyzja zapadła, czeka na PR;
- **odłożone** — decyzja: później;
- **do decyzji** — czeka na decyzję właściciela;
- **poza zakresem** — świadomie, przy obecnym statusie aplikacji (narzędzie wspomagające decyzje terapeutyczne);
- **do sprawdzenia** — podejrzenie, którego nie potwierdzono w kodzie;
- **usunięte** — z datą i numerem PR.

Wpisu się nie kasuje. Po usunięciu rozbieżności zmienia się jego status.

## R-01. Zmiana punktów leczenia GH poza wizytą

- **Reguła.** Zmiany zapisanej dokumentacji tylko według udokumentowanej procedury, z oznaczeniem osoby
  i czasu (rozporządzenie § 1 ust. 6 pkt 1, 3 i 4; § 4 ust. 2). Decyzja właściciela z 2026-12-07: punkty
  dodaje się, poprawia i usuwa tylko w rozpoczętej albo edytowanej wizycie.
- **Stan.** W „Tylko odczyt” najnowszej wizyty Karta pozwala dodać punkt wsteczny oraz poprawić i usunąć
  punkt. Zmiana zapisuje się jako poprawka pokazanej wizyty (P-GH-PUNKTY-KARTA, rata 3, #1205;
  `docs/PATIENT_VISITS.md`).
- **Status.** Usunięte w Karcie 2026-12-07, PR #1220 (`agent/gh-punkty-tylko-w-wizycie`). W „Tylko odczyt” blok
  nie ma „Dodaj punkt wsteczny”, „Dodaj punkt z tej wizyty”, „Edytuj” ani notki (makieta etapu 3, plansza E4;
  `DECYZJE.zmianyPozaWizyta = false`). Kod kanału „poprawka” zostaje, nieosiągalny z interfejsu (decyzja 3 A).
  DocPro: R-10 (od 5a, 2026-12-13, tylko do odczytu).

## R-02. Usunięcie punktu zamiast unieważnienia

- **Reguła.** Wpisu się nie usuwa. Błędny wpis oznacza się z przyczyną, datą i osobą (rozporządzenie § 4
  ust. 6, przepis wprost dla papieru). W standardzie Centrum e-Zdrowia dokument anulujący przechowuje się
  razem z anulowanym. Decyzja właściciela z 2026-12-07: punkt z bieżącej wizyty można usunąć, a punkt
  z wcześniejszej wizyty dostaje status unieważnienia z przyczyną.
- **Stan przed wdrożeniem.** „Usuń punkt” w Karcie i „Usuń” w monitorze GH w DocPro usuwały punkt z listy,
  bez przyczyny i bez śladu unieważnienia na liście. Od 2026-12-08 także jedyny punkt listy otwartej
  wizyty (P-GH-PUSTA-LISTA-WIZYTA). Wcześniejsze wizyty zachowują swoje listy, a poprzednia wersja
  edytowanej wizyty — z zastrzeżeniem R-04.
- **Stan po wdrożeniu (P-GH-UNIEWAZNIENIE, decyzje właściciela 2026-12-08).** W otwartej wizycie punkt
  z wcześniejszej wizyty ma w Karcie „Unieważnij punkt” z wymaganą przyczyną. Ślad to jedna notatka
  w Notatkach (kategoria „Leczenie”, tylko do odczytu) z rodzajem, wiekiem, leczeniem i pomiarem punktu,
  przyczyną i datą wizyty. Punkt zostaje na liście przekreślony ze znaczkiem „Unieważniony”. „Usuń”
  takiego punktu w DocPro jest nieaktywny w otwartej wizycie. Punkt dodany w tej wizycie usuwa się
  jak dotąd.
- **Co zostaje.**
  - Ślad nie ma oznaczenia osoby (R-06).
  - Status unieważnienia nie jest polem punktu na liście, tylko notatką. Wizyta z unieważnieniem
    przeniesiona do Kosza przywraca punkt (decyzja C), a notatka zostaje.
  - Poza otwartą wizytą DocPro usuwał punkty bez przyczyny (R-10) — od 5a (2026-12-13) DocPro niczego nie
    usuwa.
- **Status.** Wdrożone w Karcie i DocPro w PR kroku 3 (P-GH-UNIEWAZNIENIE), z zastrzeżeniami wyżej.

## R-03. Brak przyczyny poprawki

- **Reguła.** Przy błędnym wpisie podaje się przyczynę (rozporządzenie § 4 ust. 6, wprost dla papieru).
  Dla postaci elektronicznej to odpowiednik zalecany w [EDM_ZRODLA.md](EDM_ZRODLA.md), § 7 pkt 11.
- **Stan.** Edycja zapisanej wizyty i poprawka punktu leczenia nie pytają o przyczynę.
- **Status.** Odłożone (decyzja właściciela z 2026-12-07).

## R-04. Przycinanie historii wersji wizyty

- **Reguła.** Po zmianie musi być wiadomo, kto, co i kiedy zmienił (rozporządzenie § 1 ust. 6 pkt 1, 3 i 4).
- **Stan.** Retencja może usuwać nadmiarowe wersje techniczne wizyty. Zachowuje co najmniej jeden pełny
  zapis każdej wizyty, także po przekroczeniu limitu 40 wersji (`docs/PATIENT_VISITS.md`). Starsze treści
  poprawianej wizyty mogą więc zniknąć.
- **Status.** Do decyzji.

## R-05. Kosz i jawne usuwanie wizyt

- **Reguła.** Dokumentację przechowuje się 20 lat od końca roku ostatniego wpisu, a dokumentację dziecka
  do ukończenia 2. roku życia 22 lata (art. 29 ust. 1 ustawy o prawach pacjenta). Wpisu się nie usuwa.
- **Stan.** Użytkownik może jawnie usunąć wizytę. Treść Kosza wygasa po 30 dniach, a znacznik usunięcia
  po 365 dniach (`docs/PATIENT_VISITS.md`).
- **Status.** Poza zakresem przy obecnym statusie aplikacji. Wymaga ponownej decyzji, zanim Vilda zacznie
  pełnić rolę dokumentacji medycznej.

## R-06. Oznaczenie osoby przy wpisach

- **Reguła.** Wpis i zmiana mają oznaczenie osoby: imię, nazwisko, tytuł zawodowy i numer prawa
  wykonywania zawodu (rozporządzenie § 4 ust. 2 i § 10 pkt 3).
- **Stan.** Konto jest jednoosobowe. Wyszukiwanie z 2026-12-07 nie znalazło w kodzie aplikacji pola
  numeru prawa wykonywania zawodu. Nie sprawdzono, czy zapisy niosą inne oznaczenie autora.
- **Status.** Do sprawdzenia. Przy jednym użytkowniku poza zakresem.

## R-07. Zdarzenia medyczne, EDM i SMPT

- **Reguła.** Każda wizyta jest zdarzeniem medycznym zgłaszanym do SIM w ciągu 2 dni (art. 11 ustawy
  o SIOZ). EDM wymaga podpisu z § 4 ust. 3 rozporządzenia i P1. Dane programu lekowego trafiają do SMPT.
- **Stan.** Aplikacja tego nie robi.
- **Status.** Poza zakresem. Lekarz robi to innymi narzędziami, a aplikacja nie może sugerować, że to robi
  ([instrukcja](EDM_AGENT_GUIDE.md), § 2 pkt 8).

## R-08. Wydruk i eksport

- **Reguła.** Wydruk i eksport całości danych pozwalają odtworzyć dokumentację w innym systemie
  i pokazują korekty (rozporządzenie § 1 ust. 6 pkt 7 i 8, § 6 i § 70).
- **Stan.** Nie sprawdzono, czy wydruki i eksport pokazują poprawki, numerację stron i oznaczenie
  pacjenta z § 10 pkt 2.
- **Status.** Do sprawdzenia.

## R-09. Dostęp do dokumentacji po utracie klucza

- **Reguła.** Stały dostęp dla uprawnionych i ochrona przed utratą (rozporządzenie § 1 ust. 6 pkt 2
  i § 1 ust. 7).
- **Stan.** Sejf jest szyfrowany lokalnie. Istnieją klucz odzyskiwania konta i kopie `.wiw`. Nie
  sprawdzono, czy procedura odzyskania dostępu i test odtworzenia są opisane.
- **Status.** Do sprawdzenia.

## R-10. Zmiana punktów leczenia GH w DocPro poza wizytą

- **Reguła.** Jak w R-01 (decyzja właściciela z 2026-12-07).
- **Stan.** Monitor GH w DocPro ma własne dodawanie, edycję i usuwanie punktów. W powłoce aplikacji
  w „Tylko odczyt” wizyty blokuje je strażnik `vilda_docpro_visit_guard.js` (przyciski `#btnGhStart`,
  `#btnGhContinue`, `#btnGhEnd`, `#btnGhRetro`, `.edit-gh-pt-btn`, `.delete-gh-pt-btn`). Samodzielny
  `docpro.html` poza powłoką tej bramki nie ma. Według komentarza w kodzie działa jako niezależny kalkulator.
  Nie sprawdzono, czy zmiany punktów zrobione tam trafiają do kartoteki pacjenta.
- **Status.** Usunięte 2026-12-13, PR #1276 — krok 5a etapu 5 P-GH-DO-KARTY (decyzje właściciela E5 3 i 5A 10;
  `docs/clinical/ALGORITHMS.md`, P-GH-DO-KARTY-5A). GH w DocPro jest tylko do odczytu, w powłoce i w samodzielnym
  `docpro.html`: Włączenie, Kontynuacja, Zakończenie, Wsteczny punkt, Edytuj, Usuń i naprawa wpisów są nieaktywne
  z dymkiem „Punkty dodasz i poprawisz w Karcie pacjenta w Gabinecie.”, a ich funkcje niczego nie zmieniają. Punkty
  zmienia się tylko w Karcie, w otwartej wizycie (R-01). W 5b moduł GH znika z DocPro. Plan:
  `docs/GH_DO_KARTY_PLAN.md`, etap 5.

## R-11. Wpisy dziennika leczenia otyłości poza wizytą

- **Reguła.** Jak w R-01. Instrukcja § 2 pkt 1: nowa funkcja zmieniająca zapisane dane pacjenta działa
  w otwartej wizycie, „chyba że właściciel zdecyduje inaczej”.
- **Stan do P-OTYLOSC-KONTYNUACJA (2026-12-29).** Dziennik leczenia otyłości (P-OTYLOSC-DZIENNIK, 2026-11-18) zapisuje wpisy jako notatki pacjenta,
  poza wizytą. To skutek decyzji właściciela z 2026-11-17/18: masa przysłana przez pacjenta albo rodzica po
  wizycie nie może być nową wersją ostatniej wizyty. Decyzja jest starsza niż zasada z 2026-12-07. W Karcie
  „+ Kontynuacja”, „Popraw”, „Usuń”, „Cofnij”, „Przywróć” i „Wybierz wersję” działają bez rozpoczętej
  wizyty, także dla pomiaru ze źródłem „Gabinet”. Wpis ma systemową chwilę zapisu, osobną datę pomiaru,
  źródło pomiaru i rodzaj urządzenia. Wyjątek: wersje przeniesione z dawnych punktów mają tylko chwilę
  przeniesienia, bez urządzenia. Nie ma oznaczenia osoby (R-06) ani powiązania z wizytą. Wpis od pacjenta nie
  ma pola informanta ani sposobu przekazania (`EDM_ZRODLA.md` § 7 pkt 15).
- **Status.** Część wdrożona, reszta do wdrożenia. **Wdrożone w Karcie (etap 4, PR C):** Kontynuację z pomiarem z gabinetu dodaje się,
  poprawia, usuwa i przywraca tylko w otwartej wizycie. Jej wersje mają oznaczenie tej wizyty, a niezapisana wizyta zapisuje się razem z nimi. Poza
  wizytą zostaje wpis z pomiarem od pacjenta (wystarczy jedna taka wartość) i „Wybierz wersję”, bez oznaczenia także w otwartej wizycie. **Zostaje:**
  poprawianie Włączeń i Zakończeń w Karcie (etap 6) oraz monitor DocPro, który zapisuje wpisy bez oznaczenia wizyty (etapy 6–8b).
  **Wdrożone w Karcie (etap 5, PR 5d, 2026-12-31):** Włączenie, Zakończenie i zmianę leku zapisuje się tylko w Gabinecie, w otwartej nowej albo
  najpóźniej zapisanej wizycie, także dla pomiaru od pacjenta, a każdy wpis dostaje oznaczenie wizyty. Dziennik odmawia nowego wpisu bez wieku,
  także z „+ Kontynuacja”. Dawne wpisy bez wieku czytają się jak dotąd. Poprawianie i usuwanie tych zdarzeń zostaje w DocPro do etapu 6.
  **Przygotowane (etap 6, PR 6a):** droga zapisu poprawki, usunięcia, przywrócenia i unieważnienia zdarzeń tylko w tej samej wizycie co wyżej, z jej
  oznaczeniem i zapisem od razu.
  **Wdrożone w Karcie (etap 6, PR 6b, 2026-12-31):** Włączenie i Zakończenie poprawia się w Karcie tylko w otwartej nowej albo najpóźniej zapisanej
  wizycie; dodane w niej można też usunąć i przywrócić. Wersje mają oznaczenie tej wizyty, a wizyta zapisuje się od razu. **Zostaje:** monitor DocPro
  (etapy 7–8b), do którego do PR 6d prowadzi „Edytuj w DocPro →” przy wcześniejszych zdarzeniach.
  **Wdrożone w Karcie (etap 6, PR 6c, 2026-12-31):** naprawy z paska „Zapis wymaga uporządkowania” idą tą samą drogą: tylko w takiej wizycie, z jej oznaczeniem, jako nowe wersje.
  Decyzja właściciela z 2026-12-16 (DO2 i DO4 w `docs/OTYLOSC_DO_KARTY_PLAN.md`; instrukcja
  § 2 pkt 29): zdarzenia przebiegu tylko w otwartej wizycie, z jej oznaczeniem; poza wizytą zostaje zapisany wyjątek dla
  pomiaru od pacjenta (Kontynuacja ze źródłem „Pacjent”, także ze zmianą dawki tego samego leku, z jej poprawką,
  usunięciem i cofnięciem) oraz dla „Wybierz wersję”, także gdy przywraca unieważniony wpis (DO2 b, f). Wchodzi w
  etapach 4–6 planu; do tego czasu stan jak wyżej. Pytanie prawne: instrukcja § 5 — otwarte.

## R-12. Usunięcie wpisu dziennika otyłości bez przyczyny, z cofnięciem

- **Reguła.** Jak w R-02: wpisu się nie usuwa, błędny wpis oznacza się z przyczyną (rozporządzenie § 4 ust. 6, przepis
  wprost dla papieru). Decyzje właściciela dla punktów GH (2026-12-07 i 2026-12-08): punkt dodany w bieżącej wizycie
  można usunąć, punkt z wcześniejszej wizyty dostaje unieważnienie z przyczyną, unieważnienia się nie cofa (decyzja B).
  Dla dziennika otyłości właściciel zdecydował 2026-12-16 (DO3, status niżej).
- **Stan.** „Usuń” w dzienniku po potwierdzeniu tworzy wersję wycofaną, bez pytania o przyczynę. Wpis zostaje
  na liście „Usunięte wpisy”, poprzednie wersje zostają. Usunięcie można cofnąć („Cofnij”, „Przywróć”) —
  z ustalenia (1) właściciela z 2026-11-17/18 (P-OTYLOSC-DZIENNIK). Poprawka wpisu tworzy nową wersję i nie
  pyta o przyczynę (jak R-03).
- **Status.** Do wdrożenia. Decyzja właściciela z 2026-12-16 (DO3 w `docs/OTYLOSC_DO_KARTY_PLAN.md`; instrukcja § 2
  pkt 29): zdarzenia przebiegu z wcześniejszej wizyty dostają unieważnienie z przyczyną, a dodane w bieżącej wizycie
  usuwa się z możliwością cofnięcia; zwykła Kontynuacja — jak dziś. Wchodzi w etapie 6 planu.
  **Przygotowane (PR 6a), unieważnianie wyłączone do PR 6d:** wersja wycofana może mieć przyczynę („Wpis omyłkowy”, „Wpis zdublowany” albo opis).
  Wpis jest unieważniony, gdy ma ją którakolwiek z jego wersji, a wtedy nie można go przywrócić; „Usunięte wpisy” pokazują dzień i przyczynę. Wyjątek:
  wybór żywej wersji w „Wybierz wersję” (DO2 f). Usuniętego wpisu nie ożywia już poprawka. Urządzenie ze starszą wersją aplikacji pokazuje taki wpis
  jako zwykle usunięty i może go przywrócić, dlatego unieważnianie włącza się dopiero, gdy wszystkie urządzenia mają nową wersję (DO11 a).
  **Wdrożone (PR 6b):** zdarzenie dodane w bieżącej wizycie usuwa się bez przyczyny, z „Cofnij” i „Przywróć” do końca tej wizyty; zmiana leku jako całość.
  Wcześniejszego zdarzenia Karta nie usuwa. Okno „Unieważnij” z przyczyną jest gotowe (PR 6c), ale nadal wyłączone do PR 6d; do tego czasu wcześniejszy wpis usuwa bez przyczyny monitor DocPro.

## R-13. Monitor leczenia otyłości w DocPro zapisuje poza zapisem wizyty

- **Reguła.** Jak w R-01 i R-10. Instrukcja § 2 pkt 1: nowa funkcja zmieniająca zapisane dane pacjenta działa
  w otwartej wizycie, chyba że właściciel zdecyduje inaczej. Pkt 12 dotyczy polecenia „Zapisz zmiany” (tylko
  jawnie rozpoczęta albo edytowana wizyta); odrębne zapisy zachowują według niego własne potwierdzenia.
- **Stan.** U wczytanego, zapisanego pacjenta monitor otyłości w DocPro zapisuje dodanie, poprawkę
  i usunięcie punktu od razu w dzienniku (R-11), przed zapisem wizyty („Zapisz zmiany”, bez dostępu do
  Gabinetu „Zapisz dane”). Lista punktów w zapisie wizyty zmienia się dopiero z zapisem wizyty, a listy
  pacjentów czytają tę listę — do zapisu wizyty mogą więc nie zgadzać się z dziennikiem. Od 2026-12-22
  (P-OTYLOSC-PORZADEK) zmiana nie przepada już bez słowa. Zmiana wpisana, zanim monitor przeczyta dziennik,
  czeka i zapisuje się po odczycie (dotąd ginęła, a u pacjenta otwartego w nowej powłoce dziennik bywał
  nieprzeczytany aż do zapisu wizyty). Gdy odczyt albo zapis się nie uda, monitor to mówi, a zmiana zostaje na
  liście formularza, wchodzi do zapisu wizyty i jest zapisywana w dzienniku ponownie: co 20 s, przy następnej
  zmianie i po zapisie wizyty. Komunikat prosi, żeby do udanego zapisu nie zamykać strony i nie otwierać innego
  pacjenta ani innej wizyty: zmiana czeka tylko w otwartej stronie, a zapis wizyty chroni wyłącznie nowy punkt —
  „✕” i poprawka wpisu, który jest już w dzienniku, przepadłyby mimo niego. Do innego pacjenta zmiana nie trafia.
  Gdy lista na ekranie była starsza niż dziennik (powtórzony wiersz, treść zmieniona w innym miejscu),
  nic się nie zapisuje: monitor podaje powód i pokazuje aktualną listę. Tak samo przy dwóch wersjach wpisu,
  a przy wpisie dziennika także bez daty: monitor podaje powód i pokazuje wpis bez zmiany. Z trzech dróg, które
  zmieniały listę punktów bez wpisu w dzienniku, została jedna: „Ustaw” leku z notatek. Zmiana rodzaju punktu
  z banera „Zapis wymaga uporządkowania.” zapisuje się od 2026-12-22 w dzienniku, a lista
  z `obesityTherapyMonitorSetPoints` (wczytanie pacjenta albo pliku; sama nie jest działaniem lekarza) jest
  listą, do której dziennik dokłada swoje wpisy (M7).
  „✕” usuwa punkt po potwierdzeniu, bez przyczyny.
  W powłoce aplikacji w „Tylko odczyt” działania monitora blokuje strażnik `vilda_docpro_visit_guard.js` —
  tylko przy włączonym nowym Gabinecie i wczytanym pacjencie. Samodzielny `docpro.html` tej bramki nie ma.
  Nie sprawdzono w przeglądarce.
- **Status.** Do wdrożenia. Decyzja właściciela z 2026-12-16 (DO11 w `docs/OTYLOSC_DO_KARTY_PLAN.md`; instrukcja § 2
  pkt 29): w etapie 8a otyłość w DocPro tylko do odczytu, z drogą cofnięcia. Do tego czasu stan jak wyżej.

## R-14. „Edytuj wizytę” zapisuje poprawkę w tym samym zapisie

- **Reguła.** Jak w R-04. Po zmianie musi być wiadomo, co i kiedy zmieniono i jaka była poprzednia treść
  (instrukcja § 2 pkt 6 i 10).
- **Stan.** Poprawka zapisanej wizyty („Edytuj wizytę”, potem „Zapisz zmiany”) idzie przez `updateSnapshotPayload`
  z `expectedVisit`: ten sam zapis, rewizja o 1 wyższa, zachowana chwila pierwszego zapisu. Treści sprzed
  poprawki nie ma. Dotyczy też list punktów leczenia w zapisie wizyty. Tą samą drogą idzie każdy kolejny zapis
  rozpoczętej wizyty, która ma już swój zapis (`revisionTarget`; z kodu i z sondy na module). Sprawdzone w kodzie
  (`vilda_home_encounter.js`, `revisionTarget`; `vilda_data_import_export.js:1583`; `vilda_vault.js:4224–4238`)
  i pomiarem na kodzie sejfu uruchomionym poza przeglądarką, na fikcyjnych danych; nie w przeglądarce.
  Tak samo, bez poprzedniej treści, zapisują „Zapisz korektę” i „Usuń pomiar” w Historii Karty pacjenta
  (`updateMeasurementRow`, `deleteMeasurementRow`). Od 2026-12-22 obejmują też kopię pomiaru w historii
  spożycia i usuwają wynik kcal/d policzony z dawnej masy (ALGORITHMS.md, „K13 w Karcie pacjenta”).
- **Status.** Do decyzji. Zapisane przy `docs/OTYLOSC_DO_KARTY_PLAN.md` (uzasadnienie wariantu M1); dotyczy całej
  aplikacji, nie tylko leczenia otyłości. Dla zmian, które w liście leczenia otyłości w zapisie wizyty robi kopia
  dziennika, właściciel przyjął 2026-12-15, że śladem zmiany jest dziennik (DO1 d; instrukcja § 2 pkt 28). Zmiany tej
  listy bez wpisu w dzienniku (np. R-13) i pozostała treść wizyty — do decyzji; właściciel 2026-12-16 zlecił na to
  osobny plan dla całej aplikacji.
- **Dopisek 2026-12-28** (P-OTYLOSC-LISTY; ustalenie 5 z makiety etapu 4). „Zakończ wizytę” bez zmian w formularzu zapisuje
  wizytę, gdy dziennik leczenia otyłości zmieni przez to listy pacjentów. Powstaje nowa rewizja z tymi samymi pomiarami i tą samą
  chwilą pierwszego zapisu; zmienia się tylko lista leczenia, a jej poprzedniej treści w zapisie wizyty nie ma. Śladem zmiany jest
  dziennik (DO1 d). Rewizja nie oznacza więc, że lekarz zmienił pomiary tej wizyty.

## R-15. Usunięcie notatki wersji wpisu dziennika otyłości poza dziennikiem

- **Reguła.** Bez cichego nadpisywania i bez trwałego usuwania (instrukcja § 2 pkt 6 i 7).
- **Stan.** Wersja wpisu to notatka pacjenta. Interfejs notatek ukrywa wpisy dziennika, ale starsza wersja
  aplikacji pokazuje je jak zwykłe notatki. Po usunięciu takiej notatki wpis zmienia się bez śladu w Karcie:
  wraca do poprzedniej treści, wraca jako nieusunięty albo znika z dziennika (U5 w
  `docs/OTYLOSC_DO_KARTY_PLAN.md`). W sejfie zostaje tylko znacznik usunięcia notatki, kasowany po 365 dniach.
  Zmierzone na kodzie dziennika poza przeglądarką, na fikcyjnych danych; drogi w starszej wersji aplikacji
  nie sprawdzono w przeglądarce. W aktualnej aplikacji żaden ekran nie usuwa pojedynczej wersji wpisu, a
  aktualny sejf odrzuca synchronizację ze starszych aplikacji, które to potrafią (221 i 276; sprawdzone
  2026-12-22 na kodzie sejfu i w Karcie, na fikcyjnych danych). Wersje mogą zniknąć przy „Usuń pacjenta”,
  gdy karta przeżyła na drugim urządzeniu, albo po scaleniu potwierdzonego pliku kopii ze starszej aplikacji,
  w której usunięto notatkę wpisu; podgląd scalania mówi wtedy o usuniętej notatce, nie o wpisie leczenia.
- **Status.** Wdrożone w części 2026-12-22 (P-OTYLOSC-PORZADEK; decyzja DO14 e z 2026-12-16, instrukcja § 2 pkt 29
  i 39): gdy zapis wizyty zna wersję, której nie ma w dzienniku, liczy się poprzednia zachowana wersja, a ocena wg
  ChPL jest wstrzymana ze zdaniem o przyczynie, na tych samych zasadach co przy dwóch wersjach wpisu. O brakującej
  wersji mówi też dopisek przy samym wpisie, zawsze, także gdy oceny nie zmienia. Wstrzymanie i dopisek kończą
  się, gdy brakująca wersja dotrze albo gdy lekarz sprawdzi wpis i go zapisze (sam zapis wizyty ich nie kończy);
  notatka tej wersji niesie wtedy treść brakującej.
  Aplikacja nie rozróżnia „usunięto” i „nie dotarło” i sama niczego trwale nie zapisuje. Zostaje rozbieżność: gdy po
  poprawce nikt nie zapisał wizyty, zniknięcia wersji nie widać. Nie widać też braku notatki usunięcia: lista wizyty
  nie zawiera usuniętych wpisów, więc usunięty pomiar wraca do oceny bez komunikatu, także gdy wizytę po usunięciu
  zapisano.
