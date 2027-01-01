# Leczenie otyłości w Karcie, etap 6: przyjęte ustalenia poprawiania, usuwania i porządkowania wpisów

**Przyjęte przez właściciela 2026-12-31: „Przyjmuję etap 6”** — makieta i sześć rekomendacji: pięć z § 10 oraz „Zamknij” zamiast „Anuluj” przy niepewnym zapisie (§ 5).
Właściciel przyjął też brak osobnych oznaczeń w tabeli; różnicę pokazuje nazwa przycisku. Plan całości: `docs/OTYLOSC_DO_KARTY_PLAN.md`, etap 6.


Zasada: przy wpisie najwyżej dwa przyciski, w oknie tylko dane wpisu. Zdanie pojawia się dopiero wtedy, gdy zmiana ma skutek, którego lekarz może nie zauważyć.
Reguły cykli bez zmian, przez `VildaCykleLeczenia.sprawdz`. Przykłady: fikcyjna pacjentka, wizyta 10.12.2026.

## 1. Jak dojść do poprawienia i usunięcia

„Wpisy” → dotknięcie wiersza → pod szczegółami dwa przyciski:

| Wpis | Przyciski |
|---|---|
| Włączenie, Zakończenie, zmiana leku dodane **w tej wizycie** | **Popraw** · **Usuń** (można cofnąć) |
| Włączenie, Zakończenie, zmiana leku i pierwszy wpis leczenia, **wcześniejsze** | **Popraw** · **Unieważnij** (nie można cofnąć) |
| Zwykła Kontynuacja | **Popraw** · **Usuń**, jak dziś |

Nazwa drugiego przycisku mówi, czy działanie da się cofnąć. Osobnych oznaczeń w tabeli nie ma. „Edytuj w DocPro →” znika.

**Dwa układy**

- **A. Oba przyciski w wierszu — wybrany.** Tak działa dziś Kontynuacja, więc wszystkie wpisy zachowują się tak samo, a do usunięcia nie trzeba otwierać okna z polami.
- **B. W wierszu tylko „Popraw”, usuwanie w stopce okna (jak w GH).** Wiersz jest krótszy, ale usunięcie jest schowane, a w oknie stoją trzy przyciski zamiast dwóch.

**Zmiana leku to jedna całość**, w tej i we wcześniejszej wizycie: Zakończenie i następujące po nim Włączenie innego leku z tego samego dnia, oba z tej wizyty albo oba wcześniejsze.
- „Usuń” albo „Unieważnij” przy którymkolwiek z nich obejmuje oba wpisy.
- „Popraw” zmienia wspólną datę i pomiar w obu, jednym zapisem. Okno mówi o tym jednym zdaniem dopiero po takiej zmianie. Dawka i komentarz zmieniają się tylko w otwartym wpisie. Gdy pomiary obu wpisów już się różnią, poprawia się tylko otwarty.
- Gdy nowy lek ma już dalsze wpisy: w tej wizycie „Usuń” jest nieaktywne („Najpierw usuń późniejsze wpisy Mounjaro.”), a wcześniejsze Włączenie można unieważnić samo.

Gdy Zakończenia nie można usunąć, bo po nim jest następne leczenie, przycisk jest nieaktywny, a pod nim stoi: „Po tym Zakończeniu jest następne leczenie, dlatego nie można go unieważnić.” („usunąć” w tej wizycie). Radę „Najpierw unieważnij Włączenie Saxendy z tego dnia.” daje się tylko wtedy, gdy reguły przyjmą oba kroki po kolei.

## 2. Okna

### Popraw

Jedno okno dla każdego wpisu. Wszystko wypełnione, lekarz zmienia tylko to, co błędne.

| Element | Treść |
|---|---|
| Tytuł | Popraw Włączenie / Popraw Zakończenie / Popraw Kontynuację |
| Pod tytułem | „Fikcyjna Anna · Wegovy”; przy kilku leczeniach także „cykl 2” |
| Lek | lista, tylko gdy to jedyny wpis leczenia; w pozostałych przypadkach pola nie ma, lek stoi pod tytułem |
| Dawka | wypełniona; Włączenie i Zakończenie: lista jak w etapie 5, Kontynuacja: pole jak dziś |
| Data, Masa, Wzrost | wypełnione pola |
| Komentarz | wypełniony |
| Przyciski | „Anuluj” / **Zapisz zmiany** |

- **Pomiar z tej wizyty:** zamiast trzech pól stoi „10.12.2026” i „98,4 kg · 165 cm” z przyciskiem „Inna data lub pomiar”, jak w etapie 5. Pomiar wizyty poprawia się w Analizie.
- **Nazwa pola daty:** „Data włączenia”, „Data zakończenia”, „Data pomiaru”.
- **Po zmianie leku** dawka się czyści.
- **Pacjent bez daty urodzenia:** po zmianie daty pojawia się **puste**, wymagane pole wieku, jak w etapie 5. Okno nie wstawia wieku z innego dnia.
- Rodzaju wpisu i źródła pomiaru okno nie zmienia i o nich nie pisze.
- Przy Kontynuacji zostaje jedna dzisiejsza podpowiedź pod dawką: „Przerwę w leczeniu wpisz jako „0 mg” albo „odstawiono”.”
- Zmiana daty albo pomiaru w zmianie leku: „Data i pomiar zmienią się też we wpisie Zakończenie Wegovy.”
- „Zapisze się też cała ta wizyta.” — tylko gdy wizyta ma niezapisane zmiany, a poprawka zapisuje ją od razu.

### Usuń (dodane w tej wizycie)

Małe okno bez pól. Pod tytułem pacjent i lek („Fikcyjna Anna · Wegovy”), przy zmianie leku sam pacjent.

| Co | Tytuł | Zdanie |
|---|---|---|
| Zakończenie | Usunąć Zakończenie z 10.12.2026? | Leczenie Wegovy będzie znowu aktywne. |
| Zmiana leku (oba wpisy) | Usunąć zmianę leku z 10.12.2026? | Usunie się Zakończenie Wegovy i Włączenie Mounjaro. Leczenie Wegovy będzie znowu aktywne. |
| Zakończenie z dnia Włączenia, które rozdziela jedno leczenie | Usunąć Zakończenie z 10.03.2026? | Oba cykle połączą się w jedno leczenie. Ocena policzy się od 10.03.2026. |
| Włączenie, jedyny wpis leczenia | Usunąć Włączenie z 10.12.2026? | – ; gdy tego dnia zakończono poprzedni lek, a wpisy nie są parą: „Leczenie Wegovy pozostanie zakończone.” |
| Włączenie, gdy są następne wpisy | Usunąć Włączenie z 10.03.2026? | Bez Włączenia ocena leczenia się wstrzyma. |
| Kontynuacja | Usunąć Kontynuację z 10.12.2026? | – |

„Będzie znowu aktywne” stoi tylko wtedy, gdy po zmianie leczenie naprawdę trwa.

Przyciski: „Wróć” / **Usuń**. O „Cofnij” okno nie pisze, bo przycisk pojawia się zaraz potem. Wyjątek: gdy reguły nie przyjmą powrotu wpisu (np. ma inny lek niż leczenie), okno mówi „Tego nie można cofnąć.”, a „Cofnij” się nie pokazuje.

### Unieważnij (wcześniejsze Włączenie, Zakończenie, zmiana leku albo pierwszy wpis leczenia)

| Element | Treść |
|---|---|
| Tytuł | Unieważnić Włączenie z 10.03.2026? Pod tytułem pacjent i lek. |
| Zdanie | „Tego nie można cofnąć.” Gdy jest skutek z tabeli wyżej, stoi przed nim: „Bez Włączenia ocena leczenia się wstrzyma. Tego nie można cofnąć.” Gdy to leczenie jest już zakończone, dochodzi: „Błędną datę, masę lub dawkę zmień przez „Popraw”.”, bo Karta nie dopisze do niego nowego Włączenia. |
| Przyczyna | Wpis omyłkowy / Wpis zdublowany / Inna przyczyna; nic nie jest zaznaczone |
| Po „Inna przyczyna” | pole „Opisz przyczynę” |
| Przyciski | „Wróć” / **Unieważnij** |

### Ile tego jest

Bez tytułu, przycisków i krzyżyka.

| Okno | Do przeczytania | Pola | Trzeba wypełnić |
|---|---|---|---|
| Popraw Kontynuację dziś (własny pomiar) | 7 | 5 | 0 |
| Popraw Kontynuację | 2: pacjent z lekiem, podpowiedź o przerwie | 5 | 0 |
| Popraw Włączenie lub Zakończenie | 1: pacjent z lekiem (przy zmianie leku po poprawce daty lub pomiaru 2) | 5 (z lekiem 6) | 0 |
| To samo, pomiar z tej wizyty | 3: pacjent, data, pomiar | 2 (z lekiem 3) | 0 |
| Usuń | pacjent z lekiem, 0–2 zdania | 0 | 0 |
| Unieważnij | pacjent z lekiem, 1–3 zdania | 1 | 1 |

Usunięte z okien: rodzaj wpisu, źródło, „Dzień ważenia, nie dzień wpisu”, „Zmiana leku — w DocPro”, zdania o dzienniku i urządzeniach, gdzie trafi usunięty wpis, zapowiedź „Cofnij”.

## 3. Pytania i odmowy

### Pytanie po „Zapisz zmiany”

Jedno na zapis. Gdy powodów jest więcej, zdania stoją razem w tej samej ramce, nie w kolejnych oknach. Przyciski: „Wróć” / „Zapisz mimo to”.

| Kiedy | Zdanie |
|---|---|
| Zmieniono datę, masę, wzrost, lek lub dawkę Włączenia, a są następne wpisy | Ocena całego leczenia policzy się od nowa. |
| Usunięto dawkę | Bez dawki wpis zniknie z osi czasu, a ocena może się przesunąć albo wstrzymać. |
| Usunięto wzrost, dorosły | Bez wzrostu wpis nie będzie miał BMI. |
| Usunięto wzrost, dziecko | Bez wzrostu wpis nie będzie miał BMI-SDS i nie wejdzie do oceny leczenia. |
| Data Kontynuacji po zakończeniu leczenia | Powstanie cykl 2 bez Włączenia. Jego ocena się wstrzyma. |
| Data Kontynuacji w innym leczeniu | Wpis przejdzie z cyklu 1 do cyklu 2. |
| Zmieniona data lub masa daje ten sam dzień i masę co inny wpis | Z tego dnia jest już wpis 107 kg. |
| Data z przyszłości | Data (…) jest z przyszłości. |

Poprawka samego komentarza i zapis bez zmian nie pytają o nic.

### Odmowa (nie zapisuje, stoi przy polu)

| Kiedy | Tekst |
|---|---|
| Włączenie po następnym wpisie | Następny wpis jest z 09.06.2026. Podaj tę datę albo wcześniejszą. |
| Włączenie przed końcem poprzedniego leczenia | Poprzednie leczenie trwało do 11.08.2026. Podaj tę datę albo późniejszą. |
| Zakończenie przed ostatnim wpisem | Ostatni wpis jest z 09.06.2026. Podaj tę datę albo późniejszą. |
| Zakończenie po rozpoczęciu następnego leczenia | Następne leczenie zaczyna się 11.08.2026. Podaj tę datę albo wcześniejszą. |
| Kontynuacja przed Włączeniem | Włączenie jest z 10.03.2026. Podaj tę datę albo późniejszą. |
| Kontynuacja w przerwie | Tego dnia leczenie było przerwane. Popraw datę. |
| Zakończenie i nowe Włączenie z jednego dnia, które nie są poprawiane razem | „Najpierw popraw datę Zakończenia Wegovy.” (przesunięcie wcześniej) albo „Najpierw popraw datę Włączenia Mounjaro.” (później) |
| Brak masy, daty, wymaganego wzrostu, wieku | teksty z etapu 5 |
| Unieważnienie bez przyczyny | Zaznacz przyczynę. / Opisz przyczynę. |
| Wpis albo skutek zmiany jest już inny niż ten, który pokazało okno | Wpisy zmieniły się na innym urządzeniu albo w innej karcie. Otwórz okno ponownie. |
| Inna odmowa reguł | tekst z reguł |

## 4. Zapis wymaga uporządkowania

Pasek pod nagłówkiem „Leczenie otyłości”, w każdej zakładce: jedno zdanie i jeden przycisk. Przycisk otwiera okno z gotową poprawką; lekarz ją sprawdza i zapisuje. Przy kilku problemach pasek pokazuje jeden, a po naprawie następny. Każdą naprawę przed pokazaniem sprawdzają reguły; gdy pierwszej nie przyjmą, pasek daje następną.

| Problem | Zdanie | Zalecany przycisk | Co otwiera |
|---|---|---|---|
| Dwa Włączenia, ten sam lek | Wegovy włączono dwa razy: 10.03.2026 i 14.07.2026. | **Zmień drugie na Kontynuację** | małe okno: „Zmienić Włączenie z 14.07.2026 na Kontynuację?” „Leczenie policzy się od 10.03.2026.” — „Wróć” / „Zmień”. Ten sam dzień: „Wegovy włączono dwa razy tego samego dnia: 10.03.2026.”, bez drugiego wyjścia |
| Dwa Włączenia, inny lek (M14); także leczenie bez Włączenia, po którym włączono inny lek | 14.07.2026 włączono Saxendę, a Wegovy nie zakończono. | **Dopisz Zakończenie Wegovy** | okno o tej samej nazwie, przycisk „Dopisz Zakończenie”, z datą i pomiarem Włączenia Saxendy |
| Kontynuacja z innym lekiem, dalej ten sam nowy lek | Od 14.07.2026 jest Saxenda, a zmiany leku nie zapisano. | **Zapisz zmianę leku** | „Zmień lek”: Wegovy → Saxenda, data i pomiar z tego wpisu |
| To samo w połowie: Zakończenie jest, a wpis nowego leku z tego dnia został Kontynuacją | 14.07.2026 zakończono Wegovy, a Włączenia Saxendy nie zapisano. | **Zmień wpis na Włączenie** | małe okno: „Zmienić Kontynuację z 14.07.2026 na Włączenie?” |
| Kontynuacja z innym lekiem, potem znów poprzedni albo osobne Włączenie nowego leku | Wpis z 14.07.2026 ma inny lek: Saxenda zamiast Wegovy. | **Popraw lek** | „Popraw Kontynuację” z lekiem Wegovy i pustą dawką |
| Zakończenie z innym lekiem | Zakończenie z 11.08.2026 ma inny lek: Saxenda zamiast Wegovy. | **Popraw lek** | „Popraw Zakończenie” z lekiem Wegovy i pustą dawką |
| Włączenie nie jest pierwsze, ten sam lek | Przed Włączeniem z 10.03.2026 jest wpis z 10.02.2026. | **Popraw wpis z 10.02.2026** | „Popraw”, fokus na dacie |
| Zakończenie bez leczenia | Zakończenie z 10.01.2026 nie należy do żadnego leczenia. | **Usuń** albo **Unieważnij** | jak w § 2 |
| Brak daty | Włączenie nie ma daty. | **Uzupełnij datę** | „Popraw”, fokus na dacie |

Drugie wyjście, mniejszym przyciskiem tekstowym, jest tylko tam, gdzie zdarza się naprawdę:
- dwa Włączenia tego samego leku → „Była przerwa w leczeniu” („Dopisz Zakończenie Wegovy”; datę i masę podaje lekarz, pod datą stoi „Między 09.06.2026 a 14.07.2026.”);
- „Zapisz zmianę leku” → „To pomyłka w leku” (otwiera „Popraw” pierwszego takiego wpisu; tylko gdy jest jeden).

W oknie z zalecenia lek można poprawić na lek tego leczenia, choć zwykle jest stały. Gdy brakuje wymaganego wzrostu, okno pokazuje puste pole wzrostu.
Gdy leczenie ma różne leki, pod tytułem „Leczenie otyłości” stoi sam aktualny lek, bez daty Włączenia, bo dotyczyłaby innego leku. Gdy jedno z dwóch Włączeń nie ma leku, nazwa pochodzi z drugiego; bez obu: „Leczenie włączono dwa razy: …”.
Gdy widać pasek, znika dawny żółty baner „popraw w monitorze DocPro” i ramka o brakującym Włączeniu (radziłaby co innego niż pasek), a pole oceny ma tylko „Ocena wg ChPL wstrzymana. Policzy się po uporządkowaniu zapisu.”
Nagłówek cyklu pokazuje aktualny lek, a przy różnych lekach nazwa stoi w każdym wierszu, jak dziś.
Zdania „popraw w DocPro” w Analizie i przy powtórkach znikają. Przy powtórce: „Możliwa powtórka wpisu z 10.03.2026. Jeśli to ten sam wpis, zostaw tylko jeden.”

## 5. Po zapisie

Karta zostaje na „Wpisach”, nad listą jedno zdanie:

| Działanie | Zdanie |
|---|---|
| Popraw | Poprawiono Włączenie z 03.03.2026. (nowa data, bo taka stoi na liście) / Poprawiono zmianę leku z 08.12.2026. |
| Usuń | Usunięto Zakończenie z 10.12.2026. **[Cofnij]** |
| Usuń zmianę leku | Usunięto zmianę leku z 10.12.2026. **[Cofnij]** |
| Cofnij, Przywróć | Przywrócono Zakończenie z 10.12.2026. |
| Unieważnij | Unieważniono Włączenie z 10.03.2026. O brakującym Włączeniu mówi istniejąca żółta ramka. |
| Uporządkowanie | Zapis uporządkowany. — tylko gdy nie został żaden problem; inaczej zwykłe zdanie (np. „Dopisano Zakończenie Wegovy.”), a pasek pokazuje resztę |

Znak „Aktywne”/„Zakończone”, przyciski i listy pacjentów zmieniają się od razu. „Zapisz zmiany” jest potrzebne tylko po zwykłej Kontynuacji, jak dziś.
Gdy usunięto jedyny wpis, „Cofnij” stoi zaraz pod nagłówkiem, a objaśnienia są zwinięte.

**„Usunięte wpisy (3)”** — zwinięte jak dziś, po rozwinięciu:

| Wiersz | Przycisk |
|---|---|
| 10.12.2026 · Zmiana leku: Wegovy → Mounjaro — „usunięto 10.12.2026” | Przywróć (dopóki trwa ta wizyta). Parę rozpoznaje dziennik, nie pamięć strony, więc po odświeżeniu nadal jest to jeden wiersz |
| 09.06.2026 · Kontynuacja · 104,2 kg — „usunięto 10.12.2026” | Przywróć, jak dziś |
| 10.03.2026 · Włączenie · 112,6 kg — „unieważniono 10.12.2026 · Wpis omyłkowy” | brak |

**Gdy zapis się nie uda**

| Co się stało | Co widać |
|---|---|
| Nic nie zapisano | Okno zostaje z danymi: „Nie zapisano. Spróbuj ponownie.” |
| Zmieniono wpis, wizyty nie | „Zmianę zapisano, ale wizyty nie. Użyj „Zapisz zmiany”, żeby listy pacjentów były aktualne.” |
| Nie wiadomo, czy zapisano | Pola zablokowane, „Spróbuj ponownie” i **„Zamknij”** zamiast „Anuluj” i „Wróć” (także w oknach etapu 5). Zamknięcie sprawdza dziennik: gdy wpis jest, zapisuje się wizyta i pada zwykłe zdanie; gdy go nie ma: „Zmiany nie zapisano.” |
| Z dwóch wpisów zapisano jeden | „Usunięto tylko Włączenie Mounjaro. Zakończenie Wegovy jeszcze nie.” albo „Zapisano tylko Zakończenie Wegovy.” Przyciski: „Zamknij” / „Dokończ” |

## 6. Kosz

Okno „Przenieść wizytę do kosza?” bez nowych akapitów. Dzisiejszy ostatni akapit o leczeniu otyłości zmienia treść:

„**Zmiany w leczeniu otyłości zostaną:** Zakończenie i Włączenie z 10.12.2026. Jeśli są błędne, najpierw je usuń albo popraw.”

- Akapit ma żółte tło, żeby nie zginął wśród dwóch szarych. O listach pacjentów okno nie pisze; mówi o nich żółta linia w Karcie.
- Wpisy sprzed tej wizyty mają dopisek „(poprawione)”, „(usunięte)”, „(unieważnione)” albo „(przywrócone)” (ostatni
  przyjęty przez właściciela 2026-12-31: „Dodaj dopisek”). Wpis dodany i usunięty w tej samej wizycie jest pominięty.
- Gdy są same usunięcia i unieważnienia, drugiego zdania nie ma.
- Wizyta bez takich zmian: okno jak dziś. Kosza nie blokujemy.
- Znaki „wizyta w koszu” i „wizyta usunięta” przy wpisie już działają.

## 7. Poza wizytą, starsza wizyta, Karta w oknie

| Gdzie | Kontynuacja od pacjenta | Kontynuacja z gabinetu | Włączenie, Zakończenie |
|---|---|---|---|
| Nowa albo ostatnio założona wizyta | Popraw, Usuń | Popraw, Usuń | Popraw, Usuń albo Unieważnij |
| Starsza wizyta | jak dziś | jak dziś | „Zmienisz w nowej albo ostatnio założonej wizycie.” |
| „Tylko odczyt” | Popraw, Usuń | „Wpis poprawisz lub usuniesz w otwartej wizycie.” (jak dziś) | „Zmienisz w nowej albo ostatnio założonej wizycie.” |
| Karta w oknie | Popraw, Usuń | jak dziś | „Zmienisz w Gabinecie, w otwartej wizycie.” |

Zdanie stoi zamiast przycisków. Kontynuacja, która jest pierwszym wpisem leczenia albo zmieniałaby cykl, zachowuje się jak Włączenie. Pasek o uporządkowaniu ma wtedy samo zdanie o problemie i „Zapis uporządkujesz w nowej albo ostatnio założonej wizycie.”
Dwie wersje wpisu: tylko „Wybierz wersję”, wszędzie, jak dziś. Przy wersji unieważnionej okno pokazuje przyczynę.

## 8. Telefon, klawiatura, czytnik

- **390 i 320 px:** „Popraw” i „Unieważnij” w jednym rzędzie, po połowie szerokości, min. 44 px. W pasku przycisk na całą szerokość pod zdaniem. Do zmierzenia w prototypie.
- „Popraw” na cały ekran, Masa i Wzrost obok siebie, przyciski przyklejone na dole nad menu. „Usuń” i „Unieważnij” to małe okna na środku; przyczyny jedna pod drugą. Bez przewijania w bok.
- **Fokus po otwarciu:** „Popraw” → tytuł, żeby telefon nie otwierał klawiatury; z zalecenia → pole do poprawienia. „Usuń” → „Wróć”. „Unieważnij” → tytuł, potem Tab na przyczyny (wybór strzałkami).
- Enter w polach nie zapisuje. Esc zamyka i wraca na przycisk, który okno otworzył. Zamyka bez pytania, jak w oknach etapu 5; o niezapisane pola pytają tylko wylogowanie i odświeżenie strony.
- Na niskim ekranie (320×568, powiększenie 200%) okno unieważnienia przewija się do pola „Opisz przyczynę” i do komunikatu.
- Po usunięciu fokus przechodzi na „Cofnij”, po unieważnieniu i poprawce na komunikat.
- Pytanie w oknie: fokus na „Wróć”. Odmowa: fokus na błędne pole, tekst powiązany z polem.
- Nazwy dla czytnika z rodzajem i datą: „Unieważnij Włączenie z 10.03.2026”. Komunikaty i żółta linia czytane raz, także zaraz po przejściu „Wpisy” → „Analiza”.

## 9. Sześć plansz

Każda w wersji komputer i telefon 390 px. Podpis: jedno zdanie.

| Nr | Co widać | Podpis |
|---|---|---|
| 1 | Rozwinięty wiersz „10.12.2026 Włączenie, ta wizyta”: Popraw, Usuń | Każdy wpis poprawisz i usuniesz w Karcie. |
| 2 | Okno „Popraw Włączenie” z 10.03.2026, wypełnione | Zmieniasz tylko to, co błędne. |
| 3 | Okno „Unieważnić Włączenie z 10.03.2026?”, zaznaczone „Wpis omyłkowy” | Wcześniejsze Włączenie i Zakończenie unieważniasz z podaniem przyczyny. |
| 4 | „Usunięto zmianę leku z 10.12.2026.” z „Cofnij” | Pomyłkę z tej wizyty cofniesz jednym przyciskiem. |
| 5 | Pasek: „14.07.2026 włączono Saxendę, a Wegovy nie zakończono.” i „Dopisz Zakończenie Wegovy” | Karta mówi, co jest nie tak, i podaje gotową naprawę. |
| 6 | Okno Kosza z akapitem o leczeniu | Przeniesienie wizyty do Kosza nie usuwa zmian w leczeniu. |

Pozostałe stany (pytanie w oknie, lista „Usunięte wpisy”, starsza wizyta, 320 px) tylko do własnej kontroli, nie na planszach.

## 10. Pytania do właściciela — przyjęte według rekomendacji

1. **Czy zmianę leku (Zakończenie i Włączenie z jednego dnia) traktować jako jedną całość?** „Usuń” i „Unieważnij” objęłyby oba wpisy, a poprawka daty lub pomiaru zmieniłaby oba. Rekomendacja: tak. Poprzedni lek jest wtedy od razu znów aktywny, a błędna masa nie zostaje w jednym z wpisów. Przy „nie” każdy wpis poprawia się i usuwa osobno, w ustalonej kolejności. Skutek „tak”: gdy poprzedni lek naprawdę zakończono, a błędne jest tylko nowe Włączenie, Zakończenie trzeba dopisać ponownie.
2. **Czy pytać „Ocena całego leczenia policzy się od nowa” tylko wtedy, gdy zmienia się coś, co na nią wpływa, i są już następne wpisy?** Rekomendacja: tak. Przy „nie” pytanie pojawi się po każdej poprawce Włączenia, także samego komentarza, jak dziś w DocPro.
3. **Czy rodzaj wpisu ma być w „Popraw” stały?** Rekomendacja: tak. Zmianę na Kontynuację albo Włączenie robią tylko przyciski porządkowania. Przy „nie” okno ma jedno pole więcej, a przypadkowa zmiana może przestawić całe leczenie. Skutek „tak”: Włączenie dodane zamiast Kontynuacji usuwa się i dodaje od nowa.
4. **Zły lek w całym leczeniu albo całe wcześniejsze leczenie wpisane omyłkowo, gdy są już następne wpisy — czy zrobić to osobno, po etapie 6?** Rekomendacja: tak, jako jedną czynność dla całego leczenia. Do tego czasu trzeba usunąć wpisy od najnowszego i dodać je ponownie. Jeśli po błędnym leczeniu jest już następne, prawidłowe, trzeba unieważnić i wpisać od nowa także je. Przy „nie” etap 6 będzie większy i później gotowy.
5. **Czy zdarzenie usunięte w tej wizycie można przywrócić także po odświeżeniu strony?** Rekomendacja: tak, z „Usuniętych wpisów”, dopóki ta wizyta jest otwarta. Przy „nie” po odświeżeniu trzeba wpis dodać od nowa.

**Powiedzieć bez pytania**

- W tabeli nie ma osobnych oznaczeń „można cofnąć” i „tylko unieważnić”, choć plan je zapowiadał. Różnicę pokazują znak „ta wizyta” i nazwa przycisku: „Usuń” albo „Unieważnij”. Przyjęte 2026-12-31.
- Pierwszy wpis leczenia bez Włączenia, zapisany we wcześniejszej wizycie, też się unieważnia (DO3).
- „Unieważnij” pojawi się dopiero wtedy, gdy wszystkie urządzenia Gabinetu będą miały nową wersję (DO11 a). Do tego czasu przy wcześniejszych zdarzeniach stoją „Popraw” i „Edytuj w DocPro →”.
- Wpis dodany w DocPro nie jest powiązany z wizytą. Dlatego nawet dzisiejszy dostanie „Unieważnij”.
- „Dodaj ponownie w DocPro →” zostaje do etapu 8a przy zdarzeniach zwykle usuniętych, gdy nie ma „Przywróć”. Przy unieważnionych makieta go nie pokazuje; właściwy wpis dodaje się w Karcie.

## 11. Do kodu

### Podział na PR-y

| PR | Zakres | Co widzi lekarz |
|---|---|---|
| 6a | Odczyt i zapis przyczyny, stan „unieważniony”, dwie blokady, wspólny zapis zdarzeń, kontrola list, Kosz, dwie drobne sprawy; przełącznik unieważniania wyłączony | nowe zdanie przy Koszu, „Zamknij” |
| 6b | „Popraw” każdego wpisu z pytaniami, „Usuń”/„Cofnij”/„Przywróć” zdarzeń z tej wizyty i zmiany leku | poprawianie i usuwanie w Karcie |
| 6c | Pasek porządkowania, M14, teksty Analizy i powtórek, M13; okno unieważnienia za przełącznikiem | porządkowanie |
| 6d | Sam przełącznik, po potwierdzeniu urządzeń przez właściciela (potwierdzone 2027-01-01, wersja z 6c) | „Unieważnij” zamiast „Edytuj w DocPro →” |

### 6a

- **Przyczyna:** nowe pole obok `op: 'wycofanie'` w `wersja`, `zakoduj` (`vilda_cykle_leczenia.js:1204`), `odkoduj` (1243). `op` bez zmian. Tytuł i treść notatki: „unieważniony” i przyczyna.
- **Stan „unieważniony”** liczyć ze wszystkich wersji, nie z ostatniej: późniejsze zwykłe usunięcie z drugiego urządzenia nie może przywrócić „Przywróć”. Wyjątek: świadomy wybór żywej wersji w „Wybierz wersję” (DO2 f).
- **Blokady:** `planPoprawki` (2143) odmawia wpisowi usuniętemu, `planPrzywrocenia` (2163) unieważnionemu.
- **Zapis:** uogólnić `zdarzenie()` (3950–4175) na poprawkę, usunięcie, przywrócenie i unieważnienie: `naCzasZdarzenia`, świeży odczyt, `sprawdz`, zapis, lista, zapis wizyty. Dostęp jak w etapie 5, sprawdzony przed `ensureRecorded`.
- **Kontrola listy:** `wpisyNaLiscie` (3167) patrzy tylko na numer wpisu. Porównywać `zgodneListy` oraz wersję albo brak wpisu; inaczej Karta ogłosi sukces przy starej liście.
- **Klasyfikacja poprawki** przed i po zmianie: Kontynuacja zmieniająca przebieg też zapisuje wizytę od razu.
- **Świeży odczyt przed zapisem** porównuje nie tylko wersję wpisu, ale też skutek i pytania z tymi, które lekarz widział. Różnica: bez zapisu.
- **Zamknięcie okna po niepewnym zapisie** woła `zakoncz()`, jak w etapie 5.
- **Po niepewnym zapisie** pola i przyczyna zablokowane: ten sam numer notatki z inną treścią sejf odrzuca.
- **Kosz:** źródłem `pozycjeWizyty` (2321), nie `wpisyWizyty`; tekst w `ostrzezenieOWpisach` (`vilda_home_visit_history.js:109`). Zdanie przy nieudanym sprawdzeniu zostaje.
- **Drobne:** ok. 5151 warunek `polowa || niepewne` → „Zamknij”; `sayLists` (`vilda_patient_treatment_ui.js:1084`) także po zmianie zakładki.
- Nie przenosić `cofnijNotatki` z GH.

### 6b

- `oknoZdarzenia` (4882) dostaje tryb poprawki: wypełnienie z wpisu, dawka spoza listy jako dodatkowa pozycja listy, zachowane źródła masy i wzrostu. Stary wiek zostaje, dopóki nie zmieni się data.
- Poprawka Kontynuacji: ten sam układ pól. Zapis bez zmian musi nadal działać, bo zaleca go zdanie o brakującej wersji.
- **Pytania** zbierane w jedną listę przed zapisem. Teksty Karty dobierane po kodzie reguł; reguły bez zmian. Test różnicowy z monitorem: te same warunki poza odstępstwem z pytania 2.
- Data Kontynuacji poza cykl: pytanie zamiast dzisiejszej odmowy tylko w wizycie, która pozwala na zdarzenia; gdzie indziej odmowa zostaje. Wymaga oznaczenia `bezWlaczenia`.
- **Zmiana leku jako całość** (§ 1). Usuwanie: najpierw Włączenie, potem Zakończenie; przywracanie odwrotnie. Wspólna data wcześniejsza: najpierw Zakończenie; późniejsza: najpierw Włączenie. Jeden plan i ponowienie tym samym planem. Przy usuniętych parę wyznacza dziennik: oba usunięcia z tej wizyty, ta sama data, inny lek.
- Przywracanie przekazuje regułom `bezWlaczenia`: to powrót świadomie zapisanego wpisu.
- „Cofnij” i „Przywróć” zdarzenia sprawdzają reguły na świeżym odczycie; `odmowaPrzywrocenia` (5593) pomija dziś zdarzenia. „Przywróć” tylko, gdy usunięto w tej wizycie i jest ona nadal nowa albo najpóźniej zapisana.
- Po usunięciu jedynego wpisu sekcja musi nadal pokazać komunikat z „Cofnij” i „+ Włączenie”.
- „Usuń” Kontynuacji: to samo małe okno zamiast `confirm`; dostęp i zapis bez zmian.

### 6c

- Pasek w miejscu paska o dwóch wersjach; ten drugi ma pierwszeństwo. M14 daje dwie niezgodności, pasek pokazuje jedną.
- **Zapisz zmianę leku:** `planZdarzenia` (2105) przyjmuje tylko nowe wpisy. Potrzebny plan „Zakończenie, potem Kontynuacja → Włączenie”. Kolejność obowiązkowa.
- **Dopisz Zakończenie:** wartości z drugiego Włączenia, także źródło pomiaru. Kolejność w tym samym dniu (Zakończenie przed Włączeniem) sprawdzić po ponownym odczycie.
- Inny lek, potem znów poprzedni: gdy innych wpisów jest kilka z rzędu, poprawiać po jednym; sprawdzić, czy reguły przyjmują stan pośredni.
- Przy dwóch Włączeniach z różnym lekiem nie dawać „Zmień na Kontynuację”, choć reguły je przepuszczą.
- Włączenie i Zakończenie bez daty: poprawka zawsze z datą. Dziś Włączenie bez daty nie ma znacznika, pasek je obejmuje.
- „Zakończenie bez leczenia” z wcześniejszej wizyty do 6d prowadzi do DocPro.
- Nagłówek cyklu (6204) bierze lek jak `lekKarty` (ostatni). Teksty w `vilda_auth_ui.js` (3695, 4527–4944) i `vilda_cykle_leczenia.js` (5832–5838).
- M13 dotyczy tylko monitora DocPro: oznaczenie konfliktu, odmowa przed pytaniem, bez oznaczania wizyty jako zmienionej. Bez planszy.

### Testy

Głównie jednostkowe, na prawdziwych modułach. Jeden przebieg w przeglądarce: popraw Włączenie → unieważnij → listy pacjentów → Kosz; w nim także klawiatura i 390 px. Układ 320 px sprawdza prototyp.

- Unieważnienie czytane starszą wersją jako usunięte; bez „Przywróć”; unieważnienie i późniejsze usunięcie z innego urządzenia; unieważnienie i poprawka → „Wybierz wersję”.
- Poprawka usuniętego wpisu odrzucona.
- Każde działanie w starszej wizycie i poza wizytą: odmowa bez zapisu.
- Usunięcie i przywrócenie zmiany leku, także przerwane w połowie i po ponownym odczycie dziennika. Poprawka wspólnej daty i masy, wcześniej i później.
- Dziecko bez daty urodzenia: data przesunięta o rok wymaga nowego wieku.
- Usunięcie i „Cofnij” Kontynuacji, która zaczyna leczenie; z innym lekiem bez „Cofnij”.
- Rada „Najpierw unieważnij…” tylko wtedy, gdy potem Zakończenie da się unieważnić.
- Drugie urządzenie dodaje wpis przy otwartym oknie: zmieniony skutek zatrzymuje zapis.
- Kosz: wpis poprawiony, usunięty i unieważniony sprzed wizyty oraz dodany i usunięty w tej samej.
- Każda naprawa z § 4 przez reguły i dziennik; po niej brak niezgodności. Do tego leczenie bez Włączenia → inny lek, Włączenie → inny lek → Włączenie tego innego, naprawa przerwana w połowie; „Zapis uporządkowany.” tylko bez dalszych problemów.
- Listy „aktualnie leczeni” i „lek X” od razu po poprawce przebiegu, usunięciu, cofnięciu, unieważnieniu; nieudany zapis wizyty → żółta linia.
- Wpis znany tylko z listy wizyty: poprawka i unieważnienie.
- Pytania: różnica z monitorem tylko w przyjętym odstępstwie.

### Niesprawdzone w prototypie

Prawdziwe odświeżenie strony i „Przywróć” po nim, dwa urządzenia naraz, starsza wizyta, Karta w oknie, dopiski w oknie Kosza, stan przed włączeniem unieważniania, prawdziwy telefon, Safari i czytnik ekranu.

## 12. Dopowiedzenia z PR 6c — przyjęte przez właściciela 2027-01-01

Właściciel przyjął wszystkie trzy rekomendacje: wstrzymanie oceny przy braku daty lub niepełnej zmianie leku, samą informację przy trzech i więcej Włączeniach (naprawa w osobnym PR do reguł) oraz dopowiedzenia poniżej.

**Pytanie:** co pokazać, gdy w jednym leczeniu są trzy Włączenia albo więcej? Reguły odrzucają wtedy każdą pojedynczą naprawę, także w monitorze DocPro, bo po niej zostają jeszcze dwa.
**Dziś:** samo zdanie „Wegovy włączono 3 razy: 10.03.2026, 09.06.2026 i 14.07.2026.”, bez przycisku. **Rekomendacja:** osobny mały PR do reguł, po którym pasek poprowadzi po jednym.

Teksty, których § 4 nie podaje:

- gdy po naprawie zostaje następny problem: „Zapisano zmianę leku.”, „Zmieniono Włączenie z … na Kontynuację.”, „Zmieniono Kontynuację z … na Włączenie.”, „Dopisano Zakończenie Wegovy.”;
- „Zmienić Kontynuację z … na Włączenie?” ma zdanie „Leczenie policzy się od 14.07.2026.”;
- wcześniejsze „Zakończenie bez leczenia”: od PR 6d „Unieważnij”, wcześniej „Edytuj w DocPro →”;
- bez zapisu w tej wizycie: zdanie problemu i „Zapis uporządkujesz w nowej albo ostatnio założonej wizycie.”;
- przy dwóch Zakończeniach z jednego dnia: „Drugie Zakończenie z 10.03.2026. Jeśli to ten sam wpis, zostaw tylko jeden.”;
- w tabeli monitora DocPro: „dwie wersje wpisu”;
- odmowy w oknach naprawy: „Wpis Saxendy jest z 14.07.2026. Podaj tę datę albo wcześniejszą.” („Zapisz zmianę leku” z późniejszą datą), „Wybierz Wegovy.” („Popraw lek” z innym lekiem niż w leczeniu),
  „Po tym Zakończeniu stoi już wpis z 09.06.2026, dlatego nie można zapisać późniejszej daty.” i „Najpierw uzupełnij datę wpisu, który jej nie ma.”

Zachowanie, którego ustalenia nie opisują:

- Włączenie albo Zakończenie bez daty wstrzymuje ocenę wg ChPL do uzupełnienia daty; dotąd ocena liczyła się z wieku;
- naprawa, która przepisuje pomiar, lek albo dawkę z innego wpisu, sprawdza go jeszcze raz przed zapisem; gdy w międzyczasie zmieniło go drugie urządzenie, nic się nie zapisuje, a okno prosi o ponowne otwarcie;
- gdy problem mają dwa leczenia, pasek pokazuje jeden, a ocena czeka w obu; problem w starszym leczeniu nie wstrzymuje oceny bieżącego;
- Zakończenie bez leczenia usuwa się (albo unieważnia) samo, także gdy zapisano je w zmianie leku: Włączenie nowego leku zostaje;
- wpis z niepewną wersją (na liście wizyty jest inna niż w dzienniku) nie ma paska: naprawa mogłaby poprawić starszą treść;
- leki kolejno Wegovy, Saxenda, Mounjaro, Wegovy: pasek proponuje „Zapisz zmianę leku”, bo „Popraw lek” reguły odrzucają;
- dopisywane Zakończenie ma dawkę tylko kończonego leku; gdy tego leku nie zapisano z dawką, dawka jest pusta;
- wpis przed Włączeniem: data z dnia Włączenia jest przyjmowana, także gdy wcześniej stoją jeszcze inne wpisy; pasek przechodzi wtedy do nich. Wpisu z dnia Włączenia pasek nie każe poprawiać;
- naprawy, po której ten sam problem by został, okno nie zapisuje;
- gdy reguły przyjmą tylko drugie wyjście, stoi samo drugie wyjście; gdy przy kilku wpisach z jednego dnia nie przyjmą żadnego, stoi samo zdanie;
- **ograniczenie:** Zakończenie bez daty, w którym zapisano za niski wiek, może stać przed późniejszą Kontynuacją. Reguły nie przyjmują wtedy prawdziwej daty.
  Okno mówi dlaczego. Do rozwiązania razem z trzema Włączeniami, w tym samym osobnym PR do reguł;
- dwie wersje wpisu i do tego inny problem: stoi tylko „Wybierz wersję”, a pasek porządkowania pojawia się po wyborze;
- brak Włączenia w zakończonym leczeniu nadal prowadzi do monitora DocPro; Karta nie dopisuje Włączenia do zakończonego leczenia.
