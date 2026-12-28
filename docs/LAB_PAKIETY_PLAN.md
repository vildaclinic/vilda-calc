# Pakiety badań laboratoryjnych — plan i decyzje

Stan na 2026-11-13. Dokument utrwala ustalenia właściciela i etapy pracy, żeby kolejne PR-y i inne wątki
nie odtwarzały ich z rozmowy. Opis techniczny wdrożonych etapów: `docs/clinical/ALGORITHMS.md`, wpisy „LAB-PAKIETY”.

## Po co

Lekarz dostaje wydruk z kilkoma wynikami naraz (np. TSH, fT4, fT3). Dotąd każdy wynik trzeba było osobno
wybrać w przeliczniku, wpisać i przypiąć do wizyty. Pakiet pozwala wpisać wartości i jednostki z wydruku
w jednym miejscu, zobaczyć ocenę względem norm aplikacji i zapisać całość do Badań w karcie pacjenta.
Wyniki z oceną i normą można też od razu skopiować do dokumentacji przyciskiem przy pakiecie
(pierwotny zamiar bloku „Badania” w „Podsumowaniu wyników” został zastąpiony — punkt 8).

## Decyzje właściciela (2026-11-12)

1. Wejście główne: strona „Jednostki lab.” (tryb „Pakiet badań” obok „Pojedyncze badanie”), skrót
   z zakładki „Badania” karty pacjenta.
2. Podsumowanie wyników pokazuje wyniki dodane dziś dla tego pacjenta, z datą pobrania.
3. Pole „Norma z wydruku” (norma laboratorium zamiast normy aplikacji dla danego wyniku) — tak, jako
   **osobny PR**. Raz wpisane normy mają się **zapamiętywać** i przy następnym dodawaniu wyników od razu
   pojawiać w polach, z możliwością edycji.
4. Pakiety są dostępne **tylko dla zalogowanych użytkowników i dla wybranego pacjenta** (bez trybu gościa
   i bez ręcznego wpisywania wieku i płci).
5. Makieta (desktop, telefon, stany bez logowania i bez pacjenta) zaakceptowana 2026-11-12.

## Decyzje właściciela (2026-11-13)

6. Podpowiedź normy z wydruku pochodzi **wyłącznie z poprzedniego wyniku tego samego badania u tego
   samego pacjenta** („zwykle to samo laboratorium i zbliżony wiek”). Gdy pacjent nie ma wcześniejszego
   wyniku, aplikacja **nie podpowiada żadnych norm**. To zastępuje „zapamiętywanie” z punktu 3: norm nie
   pamięta ani urządzenie, ani konto — każdy wynik niesie swoją normę w zapisie i stamtąd wraca.
7. Wybór „Pojedyncze badanie / Pakiet badań” ma postać **zakładek** w stylu karty GH/IGF-1
   („Leczenie / Monitorowanie”) i „Podsumowania wyników”, dla spójności aplikacji: jedna karta, jeden
   tytuł „Przelicznik jednostek laboratoryjnych”, zakładki pod tytułem, kłódka w zakładce dla gościa,
   bramki bez przycisku „Wróć do pojedynczego badania”. Makieta zaakceptowana 2026-11-13 z poleceniem
   wdrożenia w PR2.
8. Po scaleniu PR2 (propozycja właściciela, przyjęta do realizacji; potwierdza ją akceptacja PR3):
   kopiowanie wyników pakietu ma być **przyciskiem bezpośrednio tam, gdzie wyniki się wpisuje**, a nie
   blokiem w karcie „Podsumowanie wyników”, która jest już przeładowana informacjami.
   To **zastępuje decyzję 2**: strona główna i „Podsumowanie wyników” zostają bez zmian. Dodatkowy
   powód techniczny z rozpoznania PR3: karta podsumowania ma trzy postacie (dziecko, dorosły,
   porównanie z poprzednim pomiarem), a jej kopiowany tekst zasila też wiersze karty — blok badań
   wymagałby łatania zminifikowanych plików strony głównej.

9. Kreator własnych pakietów (makieta desktop i telefon zaakceptowana 2026-11-13, z listą rozwijaną zamiast
   przycisków pakietów i z poleceniem kodowania etapami):
   - lekarz składa pakiet z badań przelicznika; nazwa do 30 znaków, do 10 badań, do 12 własnych pakietów;
   - pakiety są **zapisane na koncie** i widoczne na urządzeniach lekarza (przy zmianach z dwóch urządzeń
     offline wygrywa późniejsza); „Tarczyca” zostaje pakietem wbudowanym, bez edycji i usuwania;
   - wybór pakietu to **lista rozwijana** („Wbudowane” / „Twoje pakiety”) z osobnym „+ Nowy pakiet”;
     strzałka listy ma odstęp od prawej krawędzi pola; kreator otwiera się w zakładce (bez okna
     modalnego) i nie wymaga wybranego pacjenta;
   - LH, FSH, inhibina B, testosteron całkowity i AMH są w pakiecie **bez oceny**: zapisuje się wartość,
     ocenę daje norma z wydruku albo pojedyncze badanie (łącze w karcie wyniku) — dla czterech pierwszych
     zmienione w punkcie 11;
   - kortyzol, ACTH i wolny testosteron pakiet ocenia jak dla pobrania rano, 17-OHP jak dla metody
     immunochemicznej — czyli tak, jak pojedyncze badanie w stanie domyślnym.

10. Po scaleniu PR4 (polecenie właściciela): **każde konto widzi tylko swoje pakiety**, także na urządzeniu,
    na którym loguje się kilka kont. Kopia pakietów na urządzeniu jest osobna dla każdego konta.

11. Kreator, etap 2 — ocena pokwitaniowa w pakiecie (makieta desktop, telefon i stany zaakceptowana
    2026-11-13 razem z sześcioma rekomendacjami, z poleceniem kodowania):
    - LH, FSH, inhibinę B i testosteron całkowity pakiet ocenia tak samo jak pojedyncze badanie (te same
      silniki, osie wieku i stadium, ta sama koperta oceny w zapisie); AMH zostaje bez oceny;
    - **jedno stadium dla całego pakietu**: „Zmień ocenę” w kroku „Pacjent” działa na LH, FSH, testosteron
      oraz na estradiol i inne badania z normą według Tannera; korekta dotyczy tylko tego sprawdzenia;
    - komunikat „Rozwój płciowy” wspólny dla LH i FSH stoi **raz, nad kartami**;
    - wpisana **norma z wydruku zastępuje ocenę aplikacji** dla tego wyniku;
    - pola tych czterech badań przyjmują zapis **„<0,1”**;
    - dorosła kobieta: jeden wybór **„Cykl / menopauza”** dla LH, FSH i inhibiny B; estradiol u dorosłej
      kobiety bez zmian (pojedyncze badanie);
    - „Kopiuj wyniki”: każde porównanie osobno, z granicą w nawiasie.

## Decyzje właściciela (2026-11-14)

12. Ocena w dniu pobrania (makieta desktop, telefon i stany zaakceptowana 2026-11-14 razem z sześcioma
    rekomendacjami, z poleceniem kodowania; wcześniej tego dnia: „wiek liczymy z daty urodzenia na dzień
    pobrania”, stadium trzeba potwierdzać, ale „jak jest wpisane stadium przez użytkownika to tylko pytamy
    czy potwierdza i koniec bez innych zbędnych pytań”):
    - przy dacie pobrania wcześniejszej niż dziś pakiet ocenia wyniki dla **wieku z dnia pobrania**,
      liczonego z daty urodzenia — LH, FSH, inhibinę B i testosteron oraz **normy katalogu** (cały pakiet);
    - stadium z karty wymaga **jednego potwierdzenia** („Tak, Th2” albo „Zmień ocenę”); stadium ocenione
      w dniu pobrania albo wpisane w pakiecie obowiązuje bez pytania;
    - **odniesienie przedpokwitaniowe LH** działa dla dnia pobrania tak samo jak dla pobrania dziś.
      Rekomendacja mówiła o nowej wersji polityki w danych; wdrożenie osiąga ten sam wynik **bez zmiany
      polityki i silnika** — pakiet podaje silnikowi pacjenta w wieku z dnia pobrania (`ALGORITHMS.md`,
      „LAB-PAKIETY PR7”);
    - bez daty urodzenia w danych pacjenta zostaje zasada z PR6 i podpowiedź, żeby ją uzupełnić;
    - zapis bez odpowiedzi na pytanie nie jest wstrzymany: wyniki zapisują się z oceną według wieku;
    - potwierdzenie dotyczy konkretnego dnia: po zmianie daty pytanie wraca;
    - pojedyncze badanie zostaje bez daty pobrania (wcześniejsza decyzja o usunięciu „Wcześniejszego
      badania” obowiązuje); zmienione 2026-12-28 — okno przypięcia ocenia wynik na wybrany dzień
      badania (`docs/clinical/ALGORITHMS.md`, LAB-DATA-BADANIA).

13. Stadium w pakiecie, w którym dobiera ono tylko normy katalogu (propozycja po scaleniu PR7, przyjęta
    2026-11-14: „ok, zgadzam się, koduj”; bez osobnej makiety — wygląd z punktów 11 i 12): każdy pakiet,
    który ma badanie z normą według Tannera (IGF-1, IGFBP-3, DHEA-S, androstendion, estradiol i inne), dostaje
    ten sam wiersz stadium, ten sam edytor i to samo jedno pytanie o dzień pobrania co pakiet z LH.

## Zasady, które obowiązują każdy etap

- Pakiet nie ma własnych norm, wzorów ani współczynników. Ocena i zakres pochodzą z silnika pojedynczego
  badania (`LabUnitConverter`, dane w `lab_units_data.js`); AGENTS.md § 3: normy zawsze jako dane.
- Wynik z pakietu jest zwykłą notatką „wynik-badania” w postaci zapisu „Przypnij do wizyty”. Zakładka
  „Badania”, historia i wykresy nie rozróżniają, skąd wynik przyszedł.
- Ekran pokazuje ocenę ze zrzutu normy, który zapisze się z wynikiem — nigdy osobno policzoną.
- Wyniki wpisane dla jednego pacjenta nie przechodzą na innego ani poza sesję.
- Budżet instalacji PWA (≤ 600 żądań) jest wyczerpany: PR1 zużył ostatnią wolną parę aliasów poza
  przykładem kontrolnym testu. Nowy plik w kolejnym etapie wymaga decyzji właściciela (podniesienie
  budżetu albo łączenie plików); rozszerzanie istniejących plików nie kosztuje żądań.

## Etapy

| Etap | Zakres | Stan |
|---|---|---|
| PR1 | Tryb „Pakiet badań”, pakiet „Tarczyca” (TSH, fT4, fT3): wartości i jednostki, data pobrania, komentarz, ocena na żywo, zapis zbiorczy do Badań, jednostki zapamiętane na urządzeniu, skrót z zakładki „Badania”, bramki bez logowania i bez pacjenta | scalony 2026-11-13 (PR #943) |
| PR2 | „Normy z wydruku”: opcjonalne od–do dla każdego badania, w jednostce wyniku; wpisana norma zastępuje normę aplikacji dla tego wyniku, zapisuje się z nim (`labResult.norm`, bez zrzutu normy aplikacji) i jest oznaczona jako norma laboratorium; podpowiedź jednostki i normy z poprzedniego wyniku tego samego badania u pacjenta, z możliwością edycji | scalony 2026-11-13 (PR #944) |
| zakładki | Przełącznik trybu jako zakładki w jednej karcie (decyzja 7) | scalone 2026-11-13 (PR #944) |
| PR3 | „Kopiuj wyniki” przy pakiecie (punkt 8): tekst „Badania (pobranie …)” z wierszem na wynik, oceną poza normą i normą z ekranu; po zapisie kopiuje zapisany zestaw. Bez zmian w „Podsumowaniu wyników” | scalony 2026-11-13 (PR #945) |
| PR4 | Kreator własnych pakietów, etap 1 (punkt 9): lista rozwijana pakietów, kreator w zakładce, zapis na koncie, badania „bez oceny w pakiecie” z łączem do pojedynczego badania, ocena pozostałych jak w domyślnym pojedynczym badaniu | scalony 2026-11-13 (PR #946) |
| PR5 | Każde konto widzi tylko swoje pakiety (punkt 10): osobna kopia pakietów na urządzeniu dla każdego konta, jednorazowe przypisanie starej wspólnej kopii właściwemu kontu | scalony 2026-11-13 (PR #948) |
| PR6 | Kreator, etap 2 (punkt 11): ocena pokwitaniowa LH, FSH, inhibiny B i testosteronu całkowitego w pakiecie — druga, niewidoczna instancja formularza pojedynczego badania, osie wieku i stadium w karcie wyniku, jedno stadium i jeden wybór „Cykl / menopauza” dla pakietu, zapis tej samej koperty oceny co „Przypnij do wizyty”, zapis z operatorem, norma z wydruku zamiast oceny | scalony 2026-11-14 (PR #950) |
| PR7 | Ocena w dniu pobrania (punkt 12): wiek z daty urodzenia na dzień pobrania dla całego pakietu, jedno pytanie o stadium z karty, stan oczekiwania w kartach wyników, zapis oceny jako aktualnej dla dnia pobrania; silniki, normy i polityki bez zmian | scalony 2026-11-14 (PR #952) |
| PR8 | Stadium w pakiecie bez LH, FSH i testosteronu (punkt 13): wiersz stadium z notką, korekta stadium i pytanie o dzień pobrania także tam, gdzie stadium dobiera tylko normy katalogu; formularz ustawiony na LH jest nośnikiem oceny pokwitania, LH nie jest oceniane | ten PR |

## Otwarte kwestie do decyzji przy kolejnych etapach

- PR2 (do potwierdzenia przy akceptacji klinicznej): wynik z normą z wydruku nie zapisuje zrzutu normy
  aplikacji — niesie jedną normę. Uzasadnienie i skutek dla wyników przeliczanych w historii:
  `docs/clinical/ALGORITHMS.md`, „LAB-PAKIETY PR2”.
- PR2: podpowiedź bierze normę tylko z **ostatniego** wyniku; gdy ostatni wynik jej nie ma (np. przypięty
  w pojedynczym badaniu), starsza norma nie wraca. Do zmiany, jeżeli w praktyce okaże się za ostrożne.
- Norma z wydruku w pojedynczym badaniu (okno „Przypnij do wizyty”) — dziś tylko w pakiecie i w edytorze
  wyniku karty pacjenta.
- Kopiowanie w pojedynczym badaniu: dziś kopiuje się tam pojedynczą przeliczoną wartość (kliknięcie
  w tabeli); wiersz „badanie: wynik (norma)” jak w pakiecie — do decyzji, jeżeli będzie potrzebny.
- Format kopiowanego tekstu: bez komentarza do pakietu i bez przeliczenia na SI — do zmiany, jeżeli
  dokumentacja tego wymaga.
- Wynik cenzorowany („<0,01”) w pakiecie — dziś nie jest liczbą, jak w pojedynczym badaniu.
- PR4: pora pobrania, protokół testu i metoda w pakiecie — dziś pakiet przyjmuje stan domyślny pojedynczego
  badania (rano, bez testu, 17-OHP immunochemicznie) i nazywa go w opisie normy; pola wyboru przy pakiecie
  — do decyzji, jeżeli w praktyce będą potrzebne.
- PR4: zmiany listy pakietów z dwóch urządzeń offline — wygrywa późniejszy zapis całej listy. Scalanie
  wpis po wpisie wymagałoby zmiany w sejfie (jak dla list oczekujących) — osobna decyzja.
- PR4: wbudowane pakiety poza „Tarczycą” (np. gotowe „Dojrzewanie”) — do decyzji; dziś lekarz składa je sam.
- PR6: **data pobrania inna niż dziś** — rozstrzygnięte w PR7 (punkt 12): ocena dla wieku w dniu pobrania,
  stadium po potwierdzeniu. Zasada z PR6 (zapis jako „wymaga ponownej oceny”) zostaje tylko dla pacjenta
  bez daty urodzenia.
- PR6: stadium w pakiecie pojawia się tylko wtedy, gdy pakiet zawiera LH, FSH lub testosteron u pacjenta,
  u którego źródło ma zakresy dla stadium; pakiet z samym estradiolem bierze stadium z karty, jak dotąd.
- PR6: estradiol u dorosłej kobiety nadal wymaga pojedynczego badania; wspólny wybór „Cykl / menopauza” także
  dla estradiolu — do decyzji.
  - Uzupełnienie 2026-11-19 (P-E2-MENARCHE): to samo dotyczy odtąd dziewczynki poniżej 18 lat po 5 latach od
    menarche, jeżeli menarche wystąpiła w wieku co najmniej 8 lat (wiek menarche z danych pacjenta — pakiet
    nie ma pola nadpisania): karta estradiolu bez oceny, ze
    zdaniem o kontekście badania i wierszem „Od menarche: … lat (≥ 5) — zakresy estradiolu jak u dorosłej.”;
    stadium nie dobiera jej wtedy normy estradiolu, więc wiersz „Pokwitanie” go nie wymienia. Przed progiem
    i przy menarche przed ukończeniem 8 lat pakiet działa jak dotąd. Opis: `docs/clinical/ALGORITHMS.md`, wpis „LAB-E2-MENARCHE”.
- PR6: wynik z pakietu nie niesie odniesienia z wykresu hormonów (wykres jest w pojedynczym badaniu).
- PR7: **pakiet bez LH, FSH i testosteronu** — rozstrzygnięte w PR8 (punkt 13): taki pakiet ma wiersz
  stadium i pytanie.
- PR7: **leczenie GnRHa i wywiad pokwitania** pochodzą z karty w stanie na dziś; pakiet nie pyta o ich stan
  w dniu pobrania.
- PR7: **wiek w dniach u noworodka** dla norm katalogu — pakiet liczy ukończone miesiące, jak karta pacjenta;
  przedziały dobowe wymagałyby osobnej decyzji (i tej samej dokładności przy pobraniu dziś).
- PR7: łącze „uzupełnij datę urodzenia” prowadzące wprost do danych pacjenta — dziś jest sama podpowiedź.
- PR8: przy pobraniu dziś norma katalogu bierze z karty także **wcześniejszą ocenę stadium** (reguła katalogu
  sprzed pakietów), a silnik pokwitaniowy LH/FSH — tylko bieżącą; pytanie o potwierdzenie także dla
  wcześniejszej oceny przy pobraniu dziś — do decyzji.
