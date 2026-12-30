# Leczenie otyłości w Karcie, etap 5: przyjęte ustalenia okien Włączenie, Zakończenie i zmiana leku

**Przyjęte przez właściciela 2026-12-30: „Przyjmuję etap 5”** — makieta i siedem rekomendacji z § 7. Plan całości: `docs/OTYLOSC_DO_KARTY_PLAN.md`, etap 5.
Zmiana kliniczna w PR 5b („Status” po wizycie bez pomiaru) dostaje przed scaleniem osobną tabelę przypadków do akceptacji.

Zasada: na ekranie jeden przycisk główny, w oknie tylko to, co lekarz musi wybrać. Pomiar bierze się z wizyty. Zdania pojawiają się dopiero wtedy, gdy coś blokuje albo grozi pomyłką.
Reguły R1–R9 bez zmian, przez `VildaCykleLeczenia.sprawdz`.

## 1. Gdzie są działania

Miejsce: nagłówek sekcji „Leczenie otyłości”, tam gdzie dziś „+ Kontynuacja”.

| Stan leczenia (otwarta wizyta, nowa albo ostatnio założona) | Przycisk główny | Pod „Więcej ▾” |
|---|---|---|
| Brak wpisów | **+ Włączenie** (obok „Anuluj”, jak dziś) | – |
| Trwa | **+ Kontynuacja** | „Zmień lek”, „Zakończ leczenie” |
| Trwa, ale nie ma Włączenia | **+ Kontynuacja** | „Dopisz Włączenie”, „Zmień lek”, „Zakończ leczenie” |
| Zakończone | **+ Włączenie** | – |

Znikają: „Włączenie w DocPro →”, nieaktywna „+ Kontynuacja” po zakończeniu i zdanie „Brak aktywnego cyklu…”. Stan mówi już znak „Zakończone” przy tytule.

**Dwa układy**

- **A. Trzy przyciski obok siebie:** „+ Kontynuacja”, „Zmień lek”, „Zakończ”. Wszystko widać od razu. Dwa rzadkie działania stoją jednak stale obok codziennego, a na telefonie zajmują drugi rząd.
- **B. „+ Kontynuacja” i „Więcej ▾” — wybrany.** Codzienna czynność zostaje jedna. Zmiana leku i zakończenie wymagają jednego dotknięcia więcej. Oba przyciski mieszczą się w jednym rzędzie także na telefonie.

„Więcej” rozwija dwa lub trzy zwykłe przyciski z nazwami, bez opisów.

## 2. Okna

Wygląd i kolejność jak w „+ Kontynuacja”. Wspólne:

- Pod tytułem: nazwisko i imię. Przy drugim i kolejnym leczeniu także numer: „Fikcyjna Anna · cykl 2”. W „Zmień lek” numer stoi przy polu: „Nowy lek (cykl 2)”.
- **Data i pomiar osobno:** „Data zakończenia” (w innych oknach „Data zmiany leku”, „Data włączenia”) i „Pomiar”. Oba z wizyty, bez wypełniania. Pod nimi przycisk tekstowy **„Inna data lub pomiar”**: pokazuje pole daty, „Skąd pomiar”, Masę i Wzrost.
- Data w oknie to zawsze dzień zdarzenia, bo od niej liczą się tygodnie leczenia. Gdy jest wcześniejsza niż dzień wizyty, pod masą stoi: „Podaj masę z tego dnia albo najbliższą.”
- Po „Inna data lub pomiar” źródło nie jest zaznaczone, w żadnym oknie. Bez wyboru okno nie zapisuje. Wyjątek: wizyta bez pomiaru ma „Od pacjenta” (DO5 c).
- **Komentarz (opcjonalnie)**: pole wielowierszowe, jak w „+ Kontynuacja”.
- „Anuluj” i przycisk zapisu z nazwą czynności.
- Zapis tylko przyciskiem: Enter w polach nie zapisuje, a w komentarzu robi nowy wiersz.
- Tylko w nowej wizycie albo gdy są niezapisane zmiany, nad przyciskami: „Zapisze się też cała ta wizyta.”

### Zakończ leczenie

| Element | Treść |
|---|---|
| Tytuł | Zakończ leczenie |
| Lek | „Wegovy · 2,4 mg / tydz.” (z ostatniego wpisu, bez wyboru) |
| Data i pomiar | z wizyty |
| Komentarz | przykład w polu: „np. powód zakończenia” |
| Przycisk | **Zakończ leczenie** |

Lekarz nie musi niczego wypełniać.

### Zmień lek

| Element | Treść |
|---|---|
| Tytuł | Zmień lek |
| Dotychczasowy lek | „Wegovy · 2,4 mg / tydz.” |
| Nowy lek | lista: pozostałe leki |
| Dawka | lista dawek wybranego leku i „Inna dawka…” |
| Data i pomiar | z wizyty |
| Komentarz | „np. powód zmiany” |
| Przycisk | **Zmień lek** |

Jeden zapis tworzy dwa wpisy z tą samą datą i pomiarem: Zakończenie starego i Włączenie nowego leku. Komentarz trafia do nowego Włączenia, bo ten wiersz widać potem na górze. Dawka starego leku nie przechodzi na nowy.
Gdy nowy lek zaczyna się innego dnia, lekarz używa „Zakończ leczenie”, a później „+ Włączenie”.

### Włączenie leczenia

| Element | Treść |
|---|---|
| Tytuł | Włączenie leczenia |
| Lek | lista czterech leków, bez podpowiedzi |
| Dawka | jak wyżej; nic nie jest wybrane z góry |
| Data i pomiar | z wizyty |
| Pole wyboru | „Nie znam daty włączenia (leczenie już trwa)” |
| Komentarz | puste pole |
| Przycisk | **Zapisz Włączenie** |

- **Data wsteczna, także leczenie z innego ośrodka:** „Inna data lub pomiar”.
- **Pole wyboru** zastępuje pytanie monitora o cykl bez Włączenia (R4). Po zaznaczeniu widać: „Zapisze się Kontynuacja. Ocena leczenia ruszy, gdy dopiszesz Włączenie.”, a przycisk zmienia się na „Zapisz Kontynuację”. Data nazywa się wtedy „Data pomiaru”. Wzrost nie jest wymagany.
- **„Dopisz Włączenie”** to to samo okno bez pola wyboru. Lek jest stały (lek tego cyklu), a pola daty i pomiaru od razu otwarte. Pod datą: „Najpóźniej 09.06.2026, dzień pierwszego wpisu.”, a po wcześniejszym zakończonym leczeniu: „Od 01.10.2026 do 10.11.2026.” „Z tej wizyty” jest tylko wtedy, gdy data wizyty mieści się w tym zakresie.
- **Pacjent bez daty urodzenia:** dochodzi pole „Wiek w dniu włączenia” (albo zakończenia, zmiany leku): lata 0–120, miesiące 0–11, tylko liczby całkowite. U pozostałych go nie ma.
- **Lista leków** pokazuje same nazwy handlowe. Uwaga do dawki (np. tylko dorośli) pojawia się pod polem dopiero po jej wybraniu. „Inna dawka…” otwiera pole na samą liczbę, z jednostką obok (przy Mysimbie na tekst). Przy Mounjaro pod polem stoi ostatni wiersz z pliku danych: „Podtrzymująco: 5, 10 lub 15 mg (maks. 15 mg 1×/tydz.).”

### Ile tego jest

Liczone bez tytułu, przycisków „Anuluj” i zapisu oraz krzyżyka; zwykły pacjent, pomiar w wizycie.

| Okno | Informacje do przeczytania | Pola | Wymagane |
|---|---|---|---|
| Kontynuacja dziś (dla porównania) | 9: pacjent i lek, źródło, pomiar, zmiana, gdzie poprawić, lek, skąd lek, skąd dawka, notka | 3 (źródło, dawka, komentarz) | 0 |
| Zakończ leczenie | 4: pacjent, lek z dawką, data, pomiar | 1 | 0 |
| Zmień lek | 4: pacjent, dotychczasowy lek, data, pomiar | 3 | 1 (lek); o brak dawki okno pyta |
| Włączenie | 3: pacjent, data, pomiar | 4 z polem wyboru | 1 (lek); o brak dawki okno pyta |

W nowej wizycie dochodzi jedno zdanie o jej zapisie.
Usunięte z okien: rodzaj wpisu do wyboru, trzy źródła pomiaru na wstępie, „Od wpisu z…”, „Pomiar poprawisz w Analizie”, skąd wzięto lek i dawkę, zdania o urządzeniach i dzienniku, dawki jako rząd przycisków, numer pierwszego cyklu.

## 3. Pytania, ostrzeżenia, odmowy

Naraz widać jedno zdanie. Odmowę znaną od razu okno pokazuje po otwarciu, zanim lekarz coś wybierze.

**Odmowa (nie zapisuje):**

| Kiedy | Tekst |
|---|---|
| Nie wybrano leku | „Wybierz lek.” |
| Brak masy | „Podaj masę ciała w kg, np. 74,3.” (jak dziś) |
| Włączenie bez wzrostu | „Włączenie wymaga wzrostu.” + „Wpisz go w Analizie.” albo, przy polach, „Wpisz go w cm, np. 163,5.” |
| Zakończenie u dziecka bez wzrostu | „Zakończenie u dziecka wymaga wzrostu.” + jak wyżej |
| Zmiana leku bez wzrostu | „Zmiana leku wymaga wzrostu.” + jak wyżej |
| Zakończenie albo zmiana leku przed ostatnim wpisem | „Ostatni wpis jest z 15.12.2026. Podaj tę datę albo późniejszą.” |
| Włączenie przed końcem poprzedniego leczenia | „Poprzednie leczenie trwało do 10.03.2026. Podaj tę datę albo późniejszą.” |
| To samo z „Nie znam daty włączenia”, także w dniu zakończenia | „Poprzednie leczenie trwało do 10.03.2026. Podaj późniejszą datę.” |
| Wpis trafiłby do innego cyklu, niż pokazuje okno | jak wyżej; w innych przypadkach „Ten wpis trafiłby do innego leczenia. Popraw datę.” |
| Nie zaznaczono źródła | „Zaznacz, skąd jest pomiar.” |
| „Wcześniejszy z gabinetu” z datą wizyty albo późniejszą, także w wizycie bez pomiaru | „Wcześniejszy pomiar musi być sprzed tej wizyty. Podaj wcześniejszą datę albo wybierz „Od pacjenta”.” (gdy wizyta ma pomiar: „Z tej wizyty”) |
| Brak daty | „Podaj datę zakończenia.” (włączenia, zmiany leku) |
| Dopisywane Włączenie po pierwszym wpisie | „Podaj datę nie późniejszą niż 09.06.2026.”; po wcześniejszym leczeniu „Podaj datę od 01.10.2026 do 10.11.2026.” |
| Brak wieku (tylko bez daty urodzenia) | „Podaj wiek: lata i miesiące (0–11).” |
| Inna odmowa reguł | tekst z reguł, bez zmian |

**Pytanie (dwa przyciski, jak dziś):**

| Kiedy | Tekst i przyciski |
|---|---|
| Nie podano dawki | „Nie podano dawki. Zapisać bez niej?” — „Uzupełnij” / „Zapisz bez dawki” |
| Data z przyszłości | „Data (…) jest z przyszłości. Zapisać mimo to?” — „Popraw datę” / „Zapisz mimo to” |

**Ostrzeżenie bez zatrzymywania:** lek poza wiekiem ze wskazania — jedno zdanie pod lekiem: „Pacjent ma 13 lat. Ten lek jest zarejestrowany od … lat.” Przy dacie wcześniejszej: „W dniu włączenia pacjent miał 11 lat. …”. Działa też w „Dopisz Włączenie”. Liczba pochodzi z pliku danych leków. Pytanie o zgodę zostaje przy „Zaleceniach” (etap 7b).

Nie pytamy: „czy na pewno zakończyć” (okno jest potwierdzeniem), o powtórkę przy dwóch wpisach zmiany leku, ani o to, że wizyta ma już Kontynuację.

## 4. Po zapisie

1. Okno się zamyka, Karta przechodzi na „Wpisy”, nad listą „Zapisywanie…”.
2. Potem jedno zdanie:
   - „Zapisano Włączenie: Wegovy.”
   - „Zakończono leczenie: Wegovy.”
   - „Zmieniono lek: Wegovy → Mounjaro.”
   - „Zapisano Kontynuację. Gdy poznasz datę włączenia: „Więcej” › „Dopisz Włączenie”.”
3. Od razu zmieniają się: znak „Aktywne”/„Zakończone”, lek pod tytułem, lista wpisów z „ta wizyta” (przy pomiarze od pacjenta albo innej dacie „dodano w tej wizycie”), przyciski oraz listy pacjentów „aktualnie leczeni” i „lek X”.
4. Nie trzeba „Zapisz zmiany”. „Cofnij” nie ma (przyjęte, DO4 e). Pomyłkę do etapu 6 poprawia się przez „Edytuj w DocPro →” przy wpisie, jak dziś.

Gdy coś się nie uda:

| Co się stało | Co widać |
|---|---|
| Nic nie zapisano | Okno zostaje z danymi: „Nie zapisano. Spróbuj ponownie.” |
| Zapisano wpis, wizyty nie | W Karcie: „Wpis zapisano, ale wizyty nie. Użyj „Zapisz zmiany”, żeby listy pacjentów były aktualne.” Zastępuje żółtą linię, dopóki jest widoczne. |
| Zmiana leku zapisana w połowie | Okno zostaje: „Zapisano tylko zakończenie Wegovy. Mounjaro jeszcze nie.” Przycisk: „Zapisz Mounjaro”. |
| Lekarz zamknął okno po takiej połowie | W Karcie: „Leczenie Wegovy zakończone, nowego leku nie zapisano. Dodaj go przez „+ Włączenie”.” |

## 5. Bez wizyty, starsza wizyta, Karta w oknie

| Gdzie | Leczenie trwa | Zakończone | Brak wpisów |
|---|---|---|---|
| Gabinet, „Tylko odczyt” | „+ Kontynuacja” (tylko od pacjenta, jak dziś) | bez przycisków | „+ Włączenie” nieaktywne: „Włączenie dodasz w otwartej wizycie.” |
| Starsza wizyta | „+ Kontynuacja”; „Więcej” nieaktywne: „Lek zmienisz i leczenie zakończysz w nowej albo ostatnio założonej wizycie.” | „+ Włączenie” nieaktywne: „Włączenie dodasz w nowej albo ostatnio założonej wizycie.” | jak „Zakończone” |
| Karta w oknie i klasyczna | „+ Kontynuacja”; „Więcej” nieaktywne: „Lek zmienisz i leczenie zakończysz w Gabinecie, w otwartej wizycie.” | „+ Włączenie” nieaktywne: „Włączenie dodasz w Gabinecie, w otwartej wizycie.” | jak „Zakończone” |

Powód stoi stale pod przyciskiem (DO15 a). Pierwszy wiersz jest według planu: w „Tylko odczyt” u pacjenta z wpisami nie ma nowych przycisków ani notki.

**Wizyta bez pomiaru (np. telefon od rodzica).** Okno od razu pokazuje pola, źródło „Od pacjenta”, data dzisiejsza podpowiedziana. Gdy lek odstawiono wcześniej, lekarz zmienia „Datę zakończenia”. Lekarz wpisuje masę, a wzrost tylko wtedy, gdy jest wymagany; w pozostałych przypadkach pola wzrostu nie ma. Reszta okna bez zmian.
Gdy w wizycie jest masa, a brakuje wymaganego wzrostu, okno nie otwiera pól, tylko odsyła do Analizy.

## 6. Telefon, klawiatura, czytnik

- **390 px:** wnętrze sekcji ma ok. 310 px (odczytane z obrazów etapu 7). „+ Kontynuacja” i „Więcej ▾” stoją w jednym rzędzie pod tytułem. **320 px:** ok. 240 px, nadal jeden rząd; do zmierzenia w prototypie.
- Okno na cały ekran, pola jedno pod drugim, listy systemowe. „Anuluj” i zapis przyklejone na dole, nad dolnym menu. Cele dotyku co najmniej 44 px. Bez przewijania w bok.
- Rozwinięte „Więcej” na telefonie: przyciski na całą szerokość pod rzędem, bez dymka wychodzącego za ekran.
- **Fokus po otwarciu:** „Zakończ leczenie” → tytuł okna, nie przycisk zapisu, żeby Enter nie zakończył leczenia przypadkiem. „Zmień lek” i „Włączenie leczenia” → lista leków. Pola ręczne → pierwsze puste pole.
- „Więcej” to przycisk z `aria-expanded`. Esc zwija i wraca na „Więcej”, wyjście klawiszem Tab też zwija. „Skąd pomiar” działa strzałkami. Zamknięcie okna też wraca na „Więcej”; po udanym zapisie na komunikat, bo przycisk mógł zniknąć.
- Odmowa: fokus na błędne pole, `aria-invalid`, tekst powiązany z polem. Pytania, ostrzeżenie o wieku i wynik zapisu czytane raz przez stały region statusu.
- Nieaktywny przycisk zostaje w kolejności Tab i ma powód w `aria-describedby`.

## 7. Siedem przyjętych odpowiedzi

1. **Czy „Zmień lek” ma być jedną czynnością?** Przyjęte: tak. Karta sama zapisze zakończenie starego i włączenie nowego leku. Przy „nie” trzeba otworzyć dwa okna po kolei.
2. **Czy „Zmień lek” i „Zakończ leczenie” mogą być pod „Więcej”?** Przyjęte: tak. Na wierzchu zostaje codzienna „+ Kontynuacja”. Przy „nie” w nagłówku stoją stale trzy przyciski.
3. **Gdy lek odstawiono albo włączono innego dnia, niż zważono pacjenta: którą datę zapisać?** Przyjęte: dzień odstawienia albo włączenia, z najbliższą znaną masą. Od tej daty liczą się tygodnie leczenia. Skutek: masa stanie na wykresie w tym dniu, a nie w dniu ważenia.
4. **Jak oznaczyć pomiar z innego ośrodka?** Przyjęte: „Od pacjenta”, a nazwę ośrodka wpisać w komentarzu. „Z gabinetu” zostaje dla własnych pomiarów. Przy „nie” potrzebne jest trzecie źródło, także w „+ Kontynuacja”.
5. **Czy Włączenie ma wymagać wyboru leku?** Przyjęte: tak. Bez leku nie ma oceny leczenia ani miejsca na liście „lek X”.
6. **Lek poza wiekiem ze wskazania: czy wystarczy zdanie pod lekiem, bez zatrzymywania zapisu?** Przyjęte: tak. Pytanie o zgodę zostaje przy „Zaleceniach” (etap 7b).
7. **Co ma pokazywać „Status” po wizycie bez pomiaru?** Przyjęte: ostatni zmierzony wzrost i masę z datą, a nowszą masę od pacjenta z dopiskiem „pacjent”. Dziś wzrost, masa i BMI znikają do następnego pomiaru. Zmiana dotyczy wszystkich pacjentów.

**Powiedzieć bez pytania:** lista ma cztery leki (przyjęte w planie), więc leczenia innym preparatem nie da się włączyć w Karcie; dawny lek spoza listy da się zakończyć. Zdarzenie można dodać także wtedy, gdy wizyta ma już Kontynuację. Zapis obejmuje całą otwartą wizytę. Zakończonego leczenia sprzed obecnego nie da się jeszcze dopisać (reguły odmawiają; poza etapem 5). „Zalecenia” w Karcie to etap 7b. Na razie DocPro działa równolegle.

## 8. Do kodu

### Podział na PR-y

| PR | Zakres | Co widzi lekarz |
|---|---|---|
| 5a | Reguły dostępu, zapis wizyty, plan dwóch wpisów, wiek w dzienniku; przełącznik wyłączony | nic |
| 5b | „Status” po wizycie bez pomiaru (§ 7 pkt 7); zmiana wyświetlania klinicznego, osobna akceptacja i `ALGORITHMS.md` | nowy „Status” |
| 5c | Okna „Włączenie leczenia”, „Dopisz Włączenie”, „Zakończ leczenie”, przycisk „Więcej”; przełącznik nadal wyłączony | nic |
| 5d | „Zmień lek”, teksty odsyłające do DocPro, włączenie przełącznika | cały etap naraz |

Przełącznik włącza się raz, w 5d: inaczej przez jeden PR byłoby Zakończenie bez zmiany leku. 5b przed 5d, bo zdarzenia zdalne zrobią z pustej wizyty częsty przypadek.

### 5a

- **Dostęp:** `wolno` (`vilda_otylosc_karta_ui.js:97`) przepuszcza każdy wpis „od pacjenta” bez wizyty. Reguła ma zależeć od rodzaju: poza wizytą tylko Kontynuacja od pacjenta bez zmiany leku i nie jako pierwszy wpis cyklu. Zdarzenia: tylko Gabinet, otwarta wizyta, `starsza === false`, sprawdzone przed `ensureRecorded`. Także zdarzenie ze źródłem „Pacjent” dostaje oznaczenie wizyty i liczy się w ostrzeżeniu przed Koszem (`wpisyWizyty`).
- **Jeden wpis z pomiarem wizyty** (`wpisZPomiaremWizyty`, `zapiszWpis`): zakaz zostaje tylko dla drugiej Kontynuacji. Sprawdzić miejsca, które zakładają jeden taki wpis: ostrzeżenie o innym pomiarze i „Skąd pomiar”.
- **Pytanie o powtórkę** (`duplikat`): pomija wpis innego rodzaju przy zdarzeniach.
- **Zapis:** `ensureRecorded` → świeży odczyt i `sprawdz` → wpis lub dwa → lista i klucz → zamknięcie okna → czekanie na gotowość → `VildaHomeEncounter.save` → porównanie zapisanej listy (wzór GH, `vilda_gh_punkty_karta.js` ok. 7510–7602). O wyniku decyduje porównanie, nie wartość z `save`.
- **Zmiana leku:** jeden plan z oboma wpisami, Zakończenie pierwsze, bez powtórzonych wersji przenoszonych punktów. Przed pierwszym zapisem sprawdzone są oba. Ponowienie idzie tym samym planem. Zamknięcie okna po połowie nadal zapisuje wizytę, żeby listy znały zakończenie.
- **Wiek:** dziennik odmawia nowego wpisu bez wieku; okno nie wstawia 0 ani wieku późniejszego wpisu. Stare notatki muszą się nadal czytać.

### 5c i 5d

- Osobna funkcja okna, wspólne części z `formularz` (pomiar, `wyborPomiaru`, sprawdzenie zmiany pomiaru przed zapisem). Zachowanie „+ Kontynuacja” i „Popraw” bez zmian.
- Reguły: `VildaOtyloscWpisy.sprawdzWpis`; numer cyklu z `przydzial().rodzaje[rodzaj]`, nie z ogólnego `.tekst`. Krótkie teksty z sekcji 3 dobierane po kodzie (`brak-wzrostu`, `zakonczenie-nie-ostatnie`, `dwa-wlaczenia`, `wlaczenie-w-trakcie`); nieznany kod pokazuje komunikat reguł.
- `dwa-wlaczenia` pada też dla daty sprzed całego dawnego leczenia. Tekst „Poprzednie leczenie trwało do…” jest wtedy prawdziwy i prowadzi do rozwiązania.
- Pole wyboru: Kontynuacja z `bezWlaczenia: true`. Znaczenie i ocena bez zmian. Reguły przyjmują ją też do dawnego, zakończonego cyklu tego samego leku, bez odmowy. Dlatego okno porównuje numer cyklu z wyniku `sprawdz` z numerem, który pokazuje, i przy różnicy odmawia (drugi raz po świeżym odczycie dziennika).
- Znak i tło wpisu z wizyty: warunek `!odPacjenta(...)` (cztery miejsca w `vilda_cykle_leczenia.js`) ukrywa je przy zdarzeniu ze źródłem „Pacjent”. Ma decydować samo oznaczenie wizyty.
- Po Zakończeniu „Przegląd” nadal podpisuje dawkę „Aktualna dawka” (`Ko_kafelki`). Zmienić na „Ostatnia dawka”; prototyp tego nie robi.
- Zakończenie zapisuje lek cyklu i ostatnią dawkę widoczną w oknie. Lek brać z cyklu, nie z samego ostatniego wpisu (dawne zapisy z różnymi lekami), a dawkę tylko z wpisów z tym samym lekiem albo bez leku.
- „Dopisz Włączenie” z lekiem cyklu; gdy żaden wpis cyklu nie ma leku, lista jest dostępna.
- `vilda_otylosc_leki_dane.js` dołączyć do stron z Kartą, pod tym samym adresem co w DocPro; sprawdzić budżet żądań instalacji i offline.
- Pusta sekcja (`vilda_patient_treatment_ui.js`, `slotTexts`): przy braku wpisów zostaje sam nagłówek i przyciski. Gdy wpisy są w innej wizycie: „Wpisy są w wizycie z …. Sprawdź je, zanim dodasz Włączenie.” Stany błędu bez zmian.
- Okno Kontynuacji: „Zmiana leku — w DocPro.” → „Zmiana leku: przycisk „Więcej”.”, tylko tam, gdzie „Więcej” jest aktywne; gdzie indziej zdanie znika. Odmowa daty spoza cyklu bez „w DocPro”.
- Analiza (`vilda_auth_ui.js`, kod zminifikowany): „Dodaj go w monitorze DocPro (także wstecznie)” → „Dopisz je: „Więcej” › „Dopisz Włączenie”.” „Jak działa dziennik leczenia” — nowe zdanie o tych czynnościach.
- „Edytuj w DocPro →”, „Dodaj ponownie w DocPro →” i teksty o porządkowaniu zostają do etapu 6.

### Testy

- Listy „aktualnie leczeni” i „lek X” od razu po każdej z trzech czynności.
- Nieudany zapis wizyty; połowa zmiany leku, ponowienie i zamknięcie okna.
- Kontynuacja i zmiana leku w jednej wizycie; ta sama data, kolejność Zakończenie → Włączenie.
- Starsza wizyta, „Tylko odczyt”, Karta w oknie: odmowa bez żadnego zapisu, także dla źródła „Pacjent”.
- Zdarzenie zdalne w wizycie bez pomiaru; dziecko bez wzrostu; dorosły bez wzrostu.
- Pacjent bez daty urodzenia: pierwszy wpis i wpis wsteczny.
- Leczenie bez Włączenia, potem „Dopisz Włączenie”.
- Zdarzenie z Karty poprawione w DocPro i odwrotnie.
- „Nie znam daty włączenia” z datą sprzed końca i z dnia końca dawnego leczenia tym samym lekiem: odmowa, dziennik bez zmian.
- Enter w polach daty, masy, wzrostu i komentarza nie zapisuje.
- Klawiatura, powrót fokusu, 390 i 320 px, offline.
