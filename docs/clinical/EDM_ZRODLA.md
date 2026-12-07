# Dokumentacja medyczna w postaci elektronicznej i EDM — zasady obowiązujące w Polsce

Stan prawny sprawdzony 7 grudnia 2026 r. Materiał roboczy do instrukcji dla agentów AI rozwijających aplikację lekarską Vilda (prywatny gabinet endokrynologii dziecięcej, lokalna aplikacja PWA z szyfrowanym sejfem). To nie jest opinia prawna.

> **Jak korzystać z tego pliku.** To zbiór przepisów z cytatami i adresami źródeł. Zasady obowiązujące
> w projekcie i decyzje właściciela są w [instrukcji dla agentów](EDM_AGENT_GUIDE.md), a różnice między
> aplikacją a przepisami — w [liście rozbieżności](EDM_ROZBIEZNOSCI.md). Najważniejsze cytaty (§ 1 ust. 6,
> § 4 ust. 1, 2, 4 i 6 rozporządzenia oraz art. 29 ust. 1 ustawy o prawach pacjenta) porównano z pobranymi
> tekstami aktów. Pozostałe cytaty pochodzą z jednego przeglądu źródeł. Przed oparciem na nich zmiany
> sprawdź je w akcie. Przepisy się zmieniają, więc przed pracą zależną od konkretnego przepisu sprawdź
> jego aktualny tekst jednolity.

## 0. Metoda, źródła i zastrzeżenia

- Teksty aktów pobrano z oficjalnego API ELI Sejmu (`api.sejm.gov.pl/eli/...`). To ta sama baza, z której korzysta ISAP, a pliki PDF są obrazami Dziennika Ustaw. ISAP (`isap.sejm.gov.pl`) w trakcie pracy odrzucał zapytania automatyczne (HTTP 403), dlatego przy aktach podaję adres ELI (sprawdzony) i standardowy adres ISAP (niesprawdzony w tej sesji).
- Dla każdego aktu ustaliłem najnowszy tekst jednolity oraz zmiany, które weszły w życie później. W latach 2023–2026 akty były wielokrotnie zmieniane (tabela 0.1).
- Cytaty są dosłowne. Przy przenoszeniu z PDF scalono tylko wyrazy podzielone przy przenoszeniu do nowego wiersza. Skrót „[…]” oznacza pominięcie fragmentu.
- Jeśli czegoś nie udało się potwierdzić w źródle, piszę wprost: **niepotwierdzone**.
- Serwery UODO (`uodo.gov.pl`, `bip.uodo.gov.pl`) zwracały 503 lub błąd TLS, a `isus.ezdrowie.gov.pl` — 503 lub błąd TLS. Treści kodeksów postępowania UODO dla sektora zdrowia oraz dokumentu CeZ „Minimalne wymagania techniczne i funkcjonalne dla Systemów Usługodawców V2.0” **nie zweryfikowano**.

### 0.1. Akty i ich aktualny stan

| Akt | Tekst jednolity | Zmiany po tekście jednolitym | Źródło |
|---|---|---|---|
| Rozporządzenie MZ z 6.04.2020 w sprawie rodzajów, zakresu i wzorów dokumentacji medycznej oraz sposobu jej przetwarzania (pierwotnie Dz.U. 2020 poz. 666) | **Dz.U. 2026 poz. 1391** (obwieszczenie z 4.09.2026; obejmuje zmiany z Dz.U. 2025 poz. 931 i 1853 oraz 2026 poz. 758 i 876) | **Dz.U. 2026 poz. 1573**, obowiązuje od 1.12.2026 (e-Konsylium: karta konsultacji i opis konsultacji, zmiana § 38 ust. 4 pkt 7) | https://api.sejm.gov.pl/eli/acts/DU/2026/1391/text.pdf ; https://api.sejm.gov.pl/eli/acts/DU/2026/1573/text.pdf (adres ISAP usunięty: jego identyfikator wpadał w kontrolę numerów PESEL repozytorium) |
| Wcześniejsze zmiany tego rozporządzenia w latach 2023–2026 | — | Dz.U. 2023 poz. 1486 (IPOM), Dz.U. 2024 poz. 252 (segregacja SOR, ZRM), Dz.U. 2025 poz. 931 (SWD PRM), Dz.U. 2025 poz. 1853 (od 1.01.2026: § 7 ust. 1 — „obowiązująca” klasyfikacja ICD, skierowania, § 10 pkt 1), Dz.U. 2026 poz. 758 (§ 70 ust. 4 — przysposobienie), Dz.U. 2026 poz. 876 (§ 35a — pobyty do 12 h) | https://api.sejm.gov.pl/eli/acts/DU/2025/1853/text.pdf |
| Ustawa z 6.11.2008 o prawach pacjenta i Rzeczniku Praw Pacjenta (UPP) | **Dz.U. 2024 poz. 581** | Dz.U. 2026 poz. 791 (od 1.07.2026: uchylenie art. 26 ust. 5, nowe brzmienie art. 30a ust. 8–9, nowy art. 30b „karta pacjenta”); Dz.U. 2026 poz. 26 (art. 28 ust. 2, od 1.01.2027) | https://api.sejm.gov.pl/eli/acts/DU/2024/581/text.pdf ; https://api.sejm.gov.pl/eli/acts/DU/2026/791/text.pdf |
| Ustawa z 28.04.2011 o systemie informacji w ochronie zdrowia (SIOZ) | **Dz.U. 2026 poz. 1304** (obwieszczenie z 17.09.2026; uwzględnia Dz.U. 2026 poz. 252, 791 i 1007) | Dz.U. 2025 poz. 1705 (od 1.01.2027, system EPS) i Dz.U. 2026 poz. 1607 (od 4.01.2027, konkursy ofert) — nie dotyczą EDM | https://api.sejm.gov.pl/eli/acts/DU/2026/1304/text.pdf |
| Rozporządzenie MZ z 8.05.2018 w sprawie rodzajów elektronicznej dokumentacji medycznej | **Dz.U. 2026 poz. 1059** | brak | https://api.sejm.gov.pl/eli/acts/DU/2026/1059/text.pdf |
| Rozporządzenie MZ z 26.06.2020 w sprawie szczegółowego zakresu danych zdarzenia medycznego […] oraz sposobu i terminów przekazywania tych danych do SIM | **Dz.U. 2025 poz. 866** | brak | https://api.sejm.gov.pl/eli/acts/DU/2025/866/text.pdf |
| Ustawa o świadczeniach opieki zdrowotnej finansowanych ze środków publicznych | Dz.U. 2025 poz. 1461 (z późn. zm.) | zmian art. 188c nie sprawdzano | https://api.sejm.gov.pl/eli/acts/DU/2025/1461/text.pdf |
| Ustawa o zawodach lekarza i lekarza dentysty | Dz.U. 2026 poz. 37 | Dz.U. 2026 poz. 791: nowe brzmienie art. 41a od 1.07.2026 | https://api.sejm.gov.pl/eli/acts/DU/2026/37/text.pdf |
| Kodeks karny | Dz.U. 2026 poz. 1342 | zmiana Dz.U. 2026 poz. 1466 nie dotyczy art. 270–271 | https://api.sejm.gov.pl/eli/acts/DU/2026/1342/text.pdf |
| RODO — rozporządzenie (UE) 2016/679 | Dz.Urz. UE L 119 z 4.05.2016 | — | https://eur-lex.europa.eu/legal-content/PL/TXT/?uri=CELEX:32016R0679 (tekst pobrany przez https://publications.europa.eu/resource/celex/32016R0679) |
| EHDS — rozporządzenie (UE) 2025/327 w sprawie europejskiej przestrzeni danych dotyczących zdrowia | Dz.Urz. UE L 2025/327 z 5.03.2025 | — | https://eur-lex.europa.eu/legal-content/PL/TXT/?uri=CELEX:32025R0327 |

Dalej skrót „Rozporządzenie” oznacza rozporządzenie MZ z 6.04.2020 w brzmieniu Dz.U. 2026 poz. 1391 ze zmianą Dz.U. 2026 poz. 1573.

---

## 1. Rozporządzenie MZ w sprawie rodzajów, zakresu i wzorów dokumentacji medycznej oraz sposobu jej przetwarzania

### 1.1. Postać elektroniczna jest zasadą

**§ 1 ust. 1–3**:
> „§ 1. 1. Dokumentacja medyczna, zwana dalej „dokumentacją”, jest prowadzona przez podmiot udzielający świadczeń zdrowotnych, zwany dalej „podmiotem”, w postaci elektronicznej. 2. Dokumentacja może być prowadzona w postaci papierowej, jeżeli przepis rozporządzenia tak stanowi lub warunki organizacyjno-techniczne uniemożliwiają prowadzenie dokumentacji w postaci elektronicznej. 3. Dokument prowadzony w jednej z postaci, o których mowa w ust. 1 i 2, nie może być jednocześnie prowadzony w drugiej z nich.”

Źródło: Dz.U. 2026 poz. 1391, załącznik, s. 3 — https://api.sejm.gov.pl/eli/acts/DU/2026/1391/text.pdf

### 1.2. Zabezpieczenie dokumentacji

**§ 1 ust. 4–5**:
> „4. Dokumentację uważa się za zabezpieczoną, jeżeli w sposób ciągły są spełnione łącznie następujące warunki: 1) jest zapewniona jej dostępność wyłącznie dla osób uprawnionych, o których mowa w art. 24 ust. 2 i art. 26 ustawy z dnia 6 listopada 2008 r. o prawach pacjenta i Rzeczniku Praw Pacjenta oraz innych przepisach prawa powszechnie obowiązującego; 2) są zastosowane metody i środki ochrony dokumentacji, których skuteczność w czasie ich zastosowania jest powszechnie uznawana. 5. Zabezpieczenie dokumentacji wymaga w szczególności: 1) systematycznego szacowania ryzyka zagrożeń oraz zarządzania tym ryzykiem; 2) opracowania i stosowania udokumentowanych procedur zabezpieczania dokumentacji i systemów ich przetwarzania, w tym procedur dostępu oraz przechowywania; 3) stosowania środków bezpieczeństwa adekwatnych do zagrożeń, uwzględniających najnowszy stan wiedzy; 4) dbałości o aktualizację oprogramowania; 5) bieżącego kontrolowania funkcjonowania organizacyjnych i techniczno-informatycznych sposobów zabezpieczenia, a także okresowego dokonywania oceny skuteczności tych sposobów; 6) przygotowania i realizacji planów przechowywania dokumentacji w długim czasie, w tym jej przenoszenia na informatyczne nośniki danych i do nowych formatów danych, jeżeli tego wymaga zapewnienie ciągłości dostępu do dokumentacji.”

**§ 1 ust. 7**:
> „7. Podmiot zapewnia odpowiednie warunki zabezpieczające dokumentację przed zniszczeniem, uszkodzeniem lub utratą i dostępem osób nieupoważnionych, a także umożliwiające jej wykorzystanie bez zbędnej zwłoki.”

### 1.3. Wymagania wobec systemu teleinformatycznego: integralność, historia zmian, wydruk, eksport

**§ 1 ust. 6** to najważniejszy przepis dla projektu oprogramowania:
> „6. System teleinformatyczny, w którym jest prowadzona dokumentacja, zapewnia: 1) integralność treści dokumentacji i metadanych polegającą na zabezpieczeniu przed wprowadzaniem zmian, z wyjątkiem zmian wprowadzanych w ramach udokumentowanych procedur; 2) stały dostęp do dokumentacji dla osób uprawnionych oraz zabezpieczenie przed dostępem osób nieuprawnionych; 3) wymagalność identyfikacji osoby sporządzającej dokumentację oraz dokonującej wpisu lub innej zmiany i zakresu dokonanych zmian w dokumentacji lub metadanych; 4) informację o czasie sporządzenia dokumentacji oraz dokonania wpisu lub innej zmiany; 5) przyporządkowanie cech informacyjnych dla odpowiednich rodzajów dokumentacji, zgodnie z § 10 pkt 3; 6) możliwość prowadzenia i udostępniania dokumentacji w formatach i standardach wydanych na podstawie art. 11 ust. 1a i 1b ustawy z dnia 28 kwietnia 2011 r. o systemie informacji w ochronie zdrowia (Dz. U. z 2026 r. poz. 1304), a w przypadku ich braku – możliwość prowadzenia i udostępniania dokumentacji w standardach HL7 oraz DICOM lub innych standardach i formatach; 7) możliwość wydruku dokumentacji; 8) możliwość eksportu całości danych w standardach i formatach, o których mowa w pkt 6, w sposób umożliwiający odtworzenie ich w innym systemie teleinformatycznym.”

Uwaga: w Rozporządzeniu nie ma wprost obowiązku rejestrowania samego **odczytu** dokumentacji. Przepis wymaga identyfikacji osoby i czasu przy sporządzeniu, wpisie i zmianie (pkt 3–4) oraz ochrony przed dostępem nieuprawnionym (pkt 2). O logowaniu dostępu zob. pkt 3.10 (EHDS) i 6 (RODO).

### 1.4. Kiedy i jak dokonuje się wpisu

**§ 4 ust. 1–2**:
> „§ 4. 1. Wpisu w dokumentacji dokonuje się niezwłocznie po udzieleniu świadczenia zdrowotnego, z zapewnieniem niezaprzeczalności i integralności danych, a w dokumentacji w postaci papierowej w sposób czytelny i w porządku chronologicznym. 2. Wpisy i zmiany wpisów opatruje się oznaczeniem osoby ich dokonującej zgodnie z § 10 pkt 3.”

- Termin „niezwłocznie” nie jest zdefiniowany. Rozporządzenie nie przewiduje żadnego okna czasowego na wpis, np. 24 h. Wyjątek: Karta Szczepień, dla której § 68b ust. 4 przewiduje wprost 24 godziny.
- Wymóg „czytelnie i w porządku chronologicznym” dotyczy wprost postaci papierowej. W postaci elektronicznej jego funkcję pełnią niezaprzeczalność, integralność oraz znacznik czasu z § 1 ust. 6 pkt 4.

### 1.5. Podpis

**§ 4 ust. 3–5**:
> „3. Dokumentację podpisuje się kwalifikowanym podpisem elektronicznym, podpisem zaufanym, podpisem osobistym albo z wykorzystaniem sposobu potwierdzania pochodzenia oraz integralności danych dostępnego w systemie teleinformatycznym udostępnionym bezpłatnie przez Zakład Ubezpieczeń Społecznych. 4. Dokumentację wewnętrzną można podpisać również przy wykorzystaniu wewnętrznych mechanizmów systemu teleinformatycznego. 5. Dokumentację w postaci papierowej opatruje się własnoręcznym podpisem.”

Wykładnia Centrum e-Zdrowia (FAQ CeZ, 2022-03, pytanie 1):
> „Warto jednocześnie wskazać, że § 4 ust. 4 tego rozporządzenia wprowadza wyjątek od tej zasady, dopuszczając możliwość podpisywania dokumentacji wewnętrznej również przy wykorzystaniu wewnętrznych mechanizmów systemu teleinformatycznego. Natomiast jeśli chodzi o EDM stanowiącą podkategorię dokumentacji medycznej prowadzonej w postaci elektronicznej, to należy ją podpisywać kwalifikowanym podpisem elektronicznym, podpisem zaufanym, podpisem osobistym albo z wykorzystaniem sposobu potwierdzania pochodzenia oraz integralności danych dostępnego w systemie teleinformatycznym udostępnionym bezpłatnie przez Zakład Ubezpieczeń Społecznych, zgodnie z art. 2 pkt 6 ustawy o SIOZ.”

Źródło: https://www.cez.gov.pl/sites/default/files/paragraph.attachments.field_attachments/2022-03/faq_najczesciej_zadawne_pytania_6213708925bb4.pdf

Wniosek: historię zdrowia i choroby, która jest dokumentacją wewnętrzną, można podpisywać wewnętrznym mechanizmem systemu. Dokumentację zewnętrzną oraz każdą EDM podpisuje się jednym z podpisów z § 4 ust. 3 i art. 2 pkt 6 SIOZ. Przepisy **nie definiują**, czym ma być „wewnętrzny mechanizm systemu” (zob. pkt 8).

### 1.6. Poprawianie błędnych wpisów

**Postać papierowa (§ 4 ust. 6)**:
> „6. Wpis w dokumentacji w postaci papierowej nie może być z niej usunięty, a jeżeli został dokonany błędnie, skreśla się go i zamieszcza adnotację o przyczynie błędu oraz datę i oznaczenie osoby dokonującej adnotacji, zgodnie z § 10 pkt 3.”

**Postać elektroniczna.** Sprawdziłem pełny tekst jednolity: Rozporządzenie **nie zawiera odrębnego przepisu** o korekcie wpisu elektronicznego, analogicznego do § 4 ust. 6. Zasady wynikają łącznie z:
- § 1 ust. 6 pkt 1 — zabezpieczenie przed zmianami, „z wyjątkiem zmian wprowadzanych w ramach udokumentowanych procedur”;
- § 1 ust. 6 pkt 3 — identyfikacja osoby „dokonującej wpisu lub innej zmiany i zakresu dokonanych zmian w dokumentacji lub metadanych”;
- § 1 ust. 6 pkt 4 — „informację o czasie […] dokonania wpisu lub innej zmiany”;
- § 4 ust. 1 — niezaprzeczalność i integralność;
- § 4 ust. 2 — „Wpisy i zmiany wpisów opatruje się oznaczeniem osoby ich dokonującej”.

Z tych przepisów wynika, że zmiana wpisu elektronicznego jest dopuszczalna tylko w ramach udokumentowanej procedury. Musi pozostać po niej ślad: kto zmienił, co zmienił (zakres) i kiedy. Obowiązek podania **przyczyny** korekty wynika wprost tylko z przepisu o postaci papierowej (§ 4 ust. 6). Dla postaci elektronicznej jest to dobra praktyka i odpowiednik § 4 ust. 6, a nie wyraźny przepis (zob. pkt 8).

Zakaz usuwania dokumentów włączonych do dokumentacji papierowej (§ 6 ust. 5):
> „5. Dokument włączony do dokumentacji indywidualnej wewnętrznej w postaci papierowej nie może być z niej usunięty, z zastrzeżeniem § 15 ust. 5.”

### 1.7. Dołączanie dokumentacji zewnętrznej i historycznej (np. leczenie z innego ośrodka sprzed lat)

**§ 6 ust. 4, 6 i 7**:
> „4. Do dokumentacji indywidualnej wewnętrznej włącza się dokumentację udostępnioną przez pacjenta lub zamieszcza się adres repozytorium, pod którym znajduje się dokumentacja udostępniona za pomocą środków komunikacji elektronicznej w rozumieniu art. 2 pkt 5 ustawy z dnia 18 lipca 2002 r. o świadczeniu usług drogą elektroniczną, lub załącza się cyfrowe odwzorowanie dokumentacji w postaci papierowej lub odnotowuje się zawarte w udostępnionej dokumentacji informacje, które są istotne dla procesu diagnostycznego, leczniczego, pielęgnacyjnego lub rehabilitacyjnego. […] 6. W przypadku załączenia cyfrowego odwzorowania dokumentacji w postaci papierowej lub odnotowania zawartych w udostępnionej dokumentacji informacji, które są istotne dla procesu diagnostycznego, leczniczego, rehabilitacyjnego lub pielęgnacyjnego, o których mowa w ust. 4, dokumentacja dostarczona przez pacjenta w postaci papierowej jest zwracana pacjentowi. 7. W przypadku braku możliwości zwrotu dokumentacja dostarczona przez pacjenta w postaci papierowej może być zniszczona w sposób uniemożliwiający identyfikację pacjenta.”

Wpis o wydaniu dokumentacji zewnętrznej, np. skierowania, zaświadczenia lub opinii (**§ 2 ust. 5**):
> „5. W dokumentacji indywidualnej wewnętrznej dokonuje się wpisu o wydaniu dokumentacji indywidualnej zewnętrznej oraz zamieszcza się adres repozytorium, pod którym znajduje się wydana dokumentacja indywidualna zewnętrzna, lub załącza się cyfrowe odwzorowanie tej dokumentacji w postaci papierowej. […]”

Oświadczenia pacjenta: zgoda na informowanie, upoważnienie do dokumentacji, zgoda na świadczenie (**§ 8 ust. 1**). Złożone inaczej niż przez IKP „zamieszcza się w dokumentacji indywidualnej wewnętrznej”.

### 1.8. Co zawiera dokumentacja indywidualna (§ 10) i rozpoznanie (§ 7)

**§ 10** (pkt 1 w brzmieniu od 1.01.2026). Dokumentacja indywidualna zawiera:
- pkt 1 — oznaczenie podmiotu: a) „nazwę i adres podmiotu”, b) kod resortowy cz. I „jeżeli dotyczy”, c)–f) kody zakładu i komórek „jeżeli dotyczy”, g) „numer telefonu lub adres poczty elektronicznej podmiotu”;
- pkt 2 — oznaczenie pacjenta zgodnie z art. 25 ust. 1 pkt 1 UPP. Według lit. c: „adres miejsca zamieszkania wpisuje się w pierwszej wytworzonej dla tego pacjenta dokumentacji wewnętrznej”;
- pkt 3:
> „3) oznaczenie osoby udzielającej świadczeń zdrowotnych oraz osoby kierującej na badanie diagnostyczne, konsultację lub leczenie: a) imię (imiona) i nazwisko, b) tytuł zawodowy – nie dotyczy osoby upoważnionej, o której mowa w art. 31b ust. 1 ustawy z dnia 28 kwietnia 2011 r. o systemie informacji w ochronie zdrowia, c) numer prawa wykonywania zawodu, jeżeli został nadany, d) unikalny identyfikator upoważnienia nadany przez Rejestr Asystentów Medycznych, […] e) podpis;”
- pkt 4:
> „4) informacje dotyczące stanu zdrowia lub stanu funkcjonowania oraz procesu diagnostycznego, leczniczego, pielęgnacyjnego lub rehabilitacji, w szczególności: a) opis udzielonych świadczeń zdrowotnych, b) rozpoznanie choroby, problemu zdrowotnego, urazu lub rozpoznanie ciąży lub opis stanu funkcjonowania, c) zalecenia, d) informacje o wydanych zaświadczeniach, orzeczeniach oraz opiniach, e) informacje o produktach leczniczych, wraz z dawkowaniem, lub wyrobach medycznych przepisanych pacjentowi na receptach lub zleceniach na zaopatrzenie w wyroby medyczne oraz unikalne numery identyfikujące recepty w postaci elektronicznej […];”
- pkt 6 — adres e-mail lub skrzynki pacjenta, jeśli dokumentację udostępnia się elektronicznie.

**§ 7 ust. 1** (w brzmieniu od 1.01.2026, Dz.U. 2025 poz. 1853):
> „1. W dokumentacji wpisuje się nazwę i numer statystyczny rozpoznania choroby, problemu zdrowotnego lub urazu, według obowiązującej Międzynarodowej Klasyfikacji Chorób i Problemów Zdrowotnych.”

Do 31.12.2025 przepis wskazywał wprost ICD-10 („Rewizja Dziesiąta”). Obecne brzmienie nie wiąże kodowania z konkretną rewizją. Rozporządzenie o zdarzeniach medycznych nadal wymaga ICD-10 (pkt 3.5).

### 1.9. Dokumentacja w gabinecie: historia zdrowia i choroby

Zakres zależy od formy działalności (zob. pkt 8):

- **Praktyka lekarska (rozdział 3, § 51–53).** § 52 pkt 1 i 2: dokumentacja wewnętrzna „w formie: a) historii zdrowia i choroby lub karty noworodka, b) karty obserwacji porodu” oraz dokumentacja zewnętrzna „w formie skierowania do szpitala lub innego podmiotu, skierowania na badania diagnostyczne, konsultacje lub leczenie, karty przebiegu ciąży, książeczki zdrowia dziecka, zaświadczenia, orzeczenia oraz opinii”. § 53 ust. 1: „Historię zdrowia i choroby zakłada się przy udzielaniu świadczenia zdrowotnego po raz pierwszy.” Według § 53 ust. 2–5 historia zawiera dane z § 10 pkt 1–4 oraz informacje o ogólnym stanie zdrowia (zakres § 38 ust. 3), poradach (zakres § 38 ust. 4) i ocenie środowiskowej.
- **Ważny wyjątek, § 51 ust. 2.** Lekarz wykonujący praktykę „wyłącznie w zakładzie leczniczym na podstawie umowy z podmiotem leczniczym […] dokonuje wpisów w dokumentacji indywidualnej i zbiorczej prowadzonej przez podmiot leczniczy”. Dotyczy to np. pracy w poradni szpitalnej realizującej program lekowy.
- **Podmiot leczniczy ambulatoryjny (§ 36–38).** Prowadzi historię zdrowia i choroby oraz dokumentację zewnętrzną z § 2 ust. 4 pkt 1–4 i 6–8. Zgodnie z § 36 ust. 2, jeśli dokumentacja z ust. 1 pkt 1 i 2 jest elektroniczna, wykazy zbiorcze nie są wymagane.

**§ 38 ust. 3** — część ogólna historii zdrowia i choroby:
> „3. Historia zdrowia i choroby w zakresie informacji, o których mowa w ust. 1 pkt 1, zawiera w szczególności informacje o: 1) przebytych chorobach; 2) chorobach przewlekłych; 3) pobytach w szpitalu; 4) zabiegach lub operacjach; 5) szczepieniach i stosowanych surowicach; 6) uczuleniach; 7) obciążeniach dziedzicznych; 8) orzeczeniu o niepełnosprawności, orzeczeniu o stopniu niepełnosprawności albo innych orzeczeniach traktowanych na równi z tym orzeczeniem.”

**§ 38 ust. 4** — wpis z porady lub wizyty. Pkt 7 w brzmieniu od 1.12.2026 nadała Dz.U. 2026 poz. 1573:
> „4. Historia zdrowia i choroby w zakresie informacji, o których mowa w ust. 1 pkt 2, zawiera: 1) datę porady ambulatoryjnej lub wizyty domowej; 2) dane z wywiadu i badania przedmiotowego; 3) rozpoznanie choroby, problemu zdrowotnego lub urazu; 4) informację o zleconych badaniach diagnostycznych lub konsultacjach; 5) adnotacje o zaleconych zabiegach oraz produktach leczniczych wraz z dawkowaniem lub wyrobach medycznych, w ilościach odpowiadających ilościom zapisanym na receptach lub zleceniach na zaopatrzenie w wyroby medyczne wydanych pacjentowi oraz unikalne numery identyfikujące recepty w postaci elektronicznej, o których mowa w art. 96a ust. 1 pkt 6 ustawy z dnia 6 września 2001 r. – Prawo farmaceutyczne; 6) wyniki badań diagnostycznych wraz z opisem; 7) wyniki konsultacji, w tym dołączane do historii zdrowia i choroby: kartę konsultacji oraz opis konsultacji medycznej; 8) opis innych udzielonych świadczeń zdrowotnych; 9) adnotacje o zleceniu transportu sanitarnego; 10) adnotacje o orzeczonym okresie czasowej niezdolności do pracy; 11) oznaczenie osoby udzielającej świadczeń, zgodnie z § 10 pkt 3.”

Zgodnie z § 38 ust. 6 „Do dołączania dokumentów do historii zdrowia i choroby stosuje się odpowiednio przepis § 6 ust. 4.”

Uwaga terminologiczna: „Indywidualny Plan Opieki Medycznej” (§ 2 ust. 4 pkt 6a, § 50a) to dokument POZ prowadzony w systemie P1. Plan opieki w aplikacji gabinetowej **nie jest** IPOM-em i nie powinien nosić tej nazwy.

### 1.10. Wydruk, udostępnianie, przechowywanie

**§ 6 ust. 1–2**:
> „§ 6. 1. Strony wydruku dokumentacji oraz strony dokumentacji w postaci papierowej są numerowane i stanowią chronologicznie uporządkowaną całość. 2. Pierwsza strona wydruku dokumentacji indywidualnej oraz pierwsza strona dokumentacji w postaci papierowej zawierają oznaczenie pacjenta zgodnie z § 10 pkt 2, a kolejne strony – co najmniej imię (imiona) i nazwisko pacjenta.”

**§ 70 ust. 1–2**:
> „§ 70. 1. Dokumentację udostępnia się z zachowaniem jej integralności, poufności oraz autentyczności, bez zbędnej zwłoki. 2. W przypadku gdy dokumentacja jest udostępniana w formie wydruku, osoba upoważniona przez podmiot potwierdza jego zgodność z dokumentacją i opatruje swoim oznaczeniem, zawierającym imię (imiona), nazwisko, stanowisko i podpis. Wydruk sporządza się w sposób umożliwiający identyfikację osoby udzielającej świadczeń zdrowotnych, zgodnie z § 10 pkt 3.”

**§ 71**: „W przypadku gdy udostępnienie dokumentacji nie jest możliwe, odmowę przekazuje się w postaci elektronicznej albo papierowej, zgodnie z żądaniem uprawnionego organu lub podmiotu. W każdym przypadku wymagane jest podanie przyczyny odmowy.”

**§ 69 ust. 1**: „Dokumentacja wewnętrzna jest przechowywana przez podmiot, który ją sporządził.”

---

## 2. Ustawa o prawach pacjenta i Rzeczniku Praw Pacjenta (rozdział 7, art. 23–30b)

Źródło: Dz.U. 2024 poz. 581 — https://api.sejm.gov.pl/eli/acts/DU/2024/581/text.pdf. Zmiany: Dz.U. 2026 poz. 791 — https://api.sejm.gov.pl/eli/acts/DU/2026/791/text.pdf. ISAP: https://isap.sejm.gov.pl/isap.nsf/DocDetails.xsp?id=WDU20240000581

### 2.1. Obowiązek i osoby uprawnione do przetwarzania

**Art. 24 ust. 1–3**:
> „Art. 24. 1. W celu realizacji prawa, o którym mowa w art. 23 ust. 1, podmiot udzielający świadczeń zdrowotnych jest obowiązany prowadzić, przechowywać i udostępniać dokumentację medyczną w sposób określony w niniejszym rozdziale oraz w ustawie z dnia 28 kwietnia 2011 r. o systemie informacji w ochronie zdrowia, a także zapewnić ochronę danych zawartych w tej dokumentacji. 2. Do przetwarzania danych zawartych w dokumentacji medycznej, o której mowa w art. 25 ust. 1, w celu ochrony zdrowia, udzielania oraz zarządzania udzielaniem świadczeń zdrowotnych, utrzymania systemu teleinformatycznego, w którym przetwarzana jest dokumentacja medyczna, i zapewnienia bezpieczeństwa tego systemu, są uprawnione: 1) osoby wykonujące zawód medyczny; 2) inne osoby wykonujące czynności pomocnicze przy udzielaniu świadczeń zdrowotnych, a także czynności związane z utrzymaniem systemu teleinformatycznego, w którym przetwarzana jest dokumentacja medyczna, i zapewnieniem bezpieczeństwa tego systemu, na podstawie upoważnienia administratora danych. 3. Osoby, o których mowa w ust. 2 pkt 2, są obowiązane do zachowania w tajemnicy informacji związanych z pacjentem uzyskanych w związku z wykonywaniem zadań. Osoby te są związane tajemnicą także po śmierci pacjenta.”

**Art. 24 ust. 5 i 7** — powierzenie przetwarzania, np. dostawcy chmury lub synchronizacji:
> „5. Jeżeli podmiot udzielający świadczeń zdrowotnych zawarł umowę o powierzeniu przetwarzania danych osobowych, o której mowa w art. 28 ust. 3 rozporządzenia […] 2016/679 […], realizacja tej umowy nie może powodować zakłócenia udzielania świadczeń zdrowotnych, w szczególności w zakresie zapewnienia, bez zbędnej zwłoki, dostępu do danych zawartych w dokumentacji medycznej. […] 7. W przypadku zaprzestania przetwarzania danych osobowych zawartych w dokumentacji medycznej przez podmiot, któremu powierzono takie przetwarzanie, w szczególności w związku z jego likwidacją, jest on zobowiązany do przekazania danych osobowych zawartych w dokumentacji medycznej podmiotowi, o którym mowa w ust. 1, który powierzył przetwarzanie danych osobowych.”

Według art. 41 ust. 1 ustawy o zawodach lekarza i lekarza dentysty (Dz.U. 2026 poz. 37): „Lekarz ma obowiązek prowadzenia indywidualnej dokumentacji medycznej pacjenta.”

### 2.2. Minimalna zawartość

**Art. 25 ust. 1**:
> „Art. 25. 1. Dokumentacja medyczna zawiera co najmniej: 1) oznaczenie pacjenta, pozwalające na ustalenie jego tożsamości: a) nazwisko i imię (imiona), b) datę urodzenia, c) oznaczenie płci, d) adres miejsca zamieszkania, e) numer PESEL, jeżeli został nadany, w przypadku noworodka – numer PESEL matki, a w przypadku osób, które nie mają nadanego numeru PESEL – rodzaj i numer dokumentu potwierdzającego tożsamość, f) w przypadku gdy pacjentem jest osoba małoletnia, całkowicie ubezwłasnowolniona lub niezdolna do świadomego wyrażenia zgody – nazwisko i imię (imiona) przedstawiciela ustawowego oraz adres jego miejsca zamieszkania; 2) oznaczenie podmiotu udzielającego świadczeń zdrowotnych ze wskazaniem komórki organizacyjnej, w której udzielono świadczeń zdrowotnych; 3) opis stanu zdrowia pacjenta lub udzielonych mu świadczeń zdrowotnych; 4) datę sporządzenia.”

W pediatrii lit. f oznacza, że dane przedstawiciela ustawowego są elementem obowiązkowym.

### 2.3. Udostępnianie

**Art. 26 ust. 1**: „Podmiot udzielający świadczeń zdrowotnych udostępnia dokumentację medyczną pacjentowi lub jego przedstawicielowi ustawowemu, bądź osobie upoważnionej przez pacjenta.” Ust. 2–4 regulują udostępnianie po śmierci pacjenta, innym podmiotom i organom.

Od 1.07.2026 **uchylono art. 26 ust. 5**, który odsyłał udostępnianie EDM do ustawy SIOZ (art. 4 pkt 1 ustawy Dz.U. 2026 poz. 791).

**Art. 27 ust. 1 pkt 4–5** — sposoby udostępnienia: „4) za pośrednictwem środków komunikacji elektronicznej; 5) na informatycznym nośniku danych.”

**Art. 27 ust. 4** — wykaz udostępnień:
> „4. Podmiot udzielający świadczeń zdrowotnych prowadzi wykaz zawierający następujące informacje dotyczące udostępnianej dokumentacji medycznej: 1) imię (imiona) i nazwisko pacjenta, którego dotyczy dokumentacja medyczna; 2) sposób udostępnienia dokumentacji medycznej; 3) zakres udostępnionej dokumentacji medycznej; 4) imię (imiona) i nazwisko osoby innej niż pacjent, której została udostępniona dokumentacja medyczna, a w przypadkach, o których mowa w art. 26 ust. 3 i 4, także nazwę uprawnionego organu lub podmiotu; 5) imię (imiona) i nazwisko oraz podpis osoby, która udostępniła dokumentację medyczną; 6) datę udostępnienia dokumentacji medycznej.”

Zgodnie z art. 28 ust. 2a pkt 1 opłaty nie pobiera się przy udostępnieniu „pacjentowi albo jego przedstawicielowi ustawowemu po raz pierwszy w żądanym zakresie”.

### 2.4. Okresy przechowywania i niszczenie

**Art. 29**:
> „Art. 29. 1. Podmiot udzielający świadczeń zdrowotnych przechowuje dokumentację medyczną przez okres 20 lat, licząc od końca roku kalendarzowego, w którym dokonano ostatniego wpisu, z wyjątkiem: 1) dokumentacji medycznej w przypadku zgonu pacjenta na skutek uszkodzenia ciała lub zatrucia, która jest przechowywana przez okres 30 lat, licząc od końca roku kalendarzowego, w którym nastąpił zgon; 1a) dokumentacji medycznej zawierającej dane niezbędne do monitorowania losów krwi i jej składników, która jest przechowywana przez okres 30 lat, licząc od końca roku kalendarzowego, w którym dokonano ostatniego wpisu; 2) zdjęć rentgenowskich przechowywanych poza dokumentacją medyczną pacjenta, które są przechowywane przez okres 10 lat, licząc od końca roku kalendarzowego, w którym wykonano zdjęcie; 3) skierowań na badania lub zleceń lekarza, które są przechowywane przez okres: a) 5 lat, licząc od końca roku kalendarzowego, w którym udzielono świadczenia zdrowotnego będącego przedmiotem skierowania lub zlecenia lekarza, b) 2 lat, licząc od końca roku kalendarzowego, w którym wystawiono skierowanie – w przypadku gdy świadczenie zdrowotne nie zostało udzielone z powodu niezgłoszenia się pacjenta w ustalonym terminie, chyba że pacjent odebrał skierowanie; 4) dokumentacji medycznej dotyczącej dzieci do ukończenia 2. roku życia, która jest przechowywana przez okres 22 lat. 2. Po upływie okresów wymienionych w ust. 1 podmiot udzielający świadczeń zdrowotnych niszczy dokumentację medyczną w sposób uniemożliwiający identyfikację pacjenta, którego dotyczyła. Dokumentacja medyczna przeznaczona do zniszczenia może być wydana pacjentowi, jego przedstawicielowi ustawowemu lub osobie upoważnionej przez pacjenta.”

Pkt 4 nie określa, od kiedy liczy się 22 lata. Nie wiadomo też, jak traktować dokumentację prowadzoną od niemowlęctwa przez wiele lat (zob. pkt 8).

### 2.5. Zaprzestanie działalności (zmiana od 1.07.2026)

**Art. 30a ust. 1**:
> „Art. 30a. 1. W przypadku zaprzestania wykonywania działalności leczniczej podmiot udzielający świadczeń zdrowotnych przekazuje dokumentację medyczną podmiotom, o których mowa w ust. 2–4 i 7, w sposób zapewniający zabezpieczenie przed jej zniszczeniem, uszkodzeniem lub utratą oraz dostępem osób nieuprawnionych.”

**Art. 30a ust. 8–9** w brzmieniu od 1.07.2026 (art. 4 pkt 2 ustawy Dz.U. 2026 poz. 791):
> „8. Przepisów ust. 3–7 nie stosuje się do dokumentacji medycznej prowadzonej w postaci elektronicznej przez podmioty udzielające świadczeń zdrowotnych, o której mowa w przepisach wydanych na podstawie art. 30. 9. Dokumentacja medyczna prowadzona w postaci elektronicznej przez podmioty udzielające świadczeń zdrowotnych, o której mowa w przepisach wydanych na podstawie art. 30, po zaprzestaniu wykonywania działalności leczniczej, jest przechowywana i udostępniana przez jednostkę podległą ministrowi właściwemu do spraw zdrowia właściwą w zakresie systemów informacyjnych ochrony zdrowia w Systemie Informacji Medycznej, o którym mowa w art. 10 ust. 1 ustawy z dnia 28 kwietnia 2011 r. o systemie informacji w ochronie zdrowia. Podmiot udzielający świadczeń zdrowotnych przed zaprzestaniem wykonywania działalności leczniczej informuje pacjentów o miejscu przechowywania i udostępniania tej dokumentacji.”

Skutek: elektroniczną dokumentację zamykanej praktyki przechowuje Centrum e-Zdrowia w SIM. W przypadku śmierci lekarza nie trafia ona do izby lekarskiej (wyłączenie ust. 3–7). Technicznej procedury przekazania **nie ustalono** (zob. pkt 8).

### 2.6. Czy pacjent ma prawo do sprostowania?

- UPP **nie zawiera** przepisu o sprostowaniu ani usunięciu wpisu na żądanie pacjenta. Sprawdzono art. 23–30a w tekście jednolitym i zmiany z 2026 r.
- Zastosowanie ma **RODO art. 16** (pełny cytat w pkt 6), a usunięcie danych wyłącza **art. 17 ust. 3** RODO.
- Stanowisko administratora IKP: polityka prywatności pacjent.gov.pl, zmodyfikowana 29.04.2025 r., https://pacjent.gov.pl/polityka-prywatnosci:
> „Jeżeli sprostowanie miałoby dotyczyć danych medycznych, to Użytkownik ma prawo zażądać niezwłocznego sprostowania lub uzupełnienia danych osobowych zawartych w dokumentacji medycznej wyłącznie w zakresie, w jakim nie będzie prowadzić to do naruszenia autonomii zawodowej osoby wykonującej zawód medyczny, która dokonywała wpisu do dokumentacji medycznej;”

  Jest to stanowisko administratora systemu publicznego, a nie przepis.

### 2.7. Karta pacjenta (nowy art. 30b, od 1.07.2026)

Art. 30b ust. 1–2: karta pacjenta jest dokumentem generowanym przez SIM na żądanie pracownika medycznego. Odpowiada „skróconej karcie zdrowia pacjenta” z art. 14 ust. 1 lit. a EHDS. Gabinet jej nie wytwarza, ale będzie ją odczytywał przez SIM.

---

## 3. Ustawa o systemie informacji w ochronie zdrowia i akty wykonawcze (EDM, P1, SIM, zdarzenia medyczne)

Źródło: Dz.U. 2026 poz. 1304 — https://api.sejm.gov.pl/eli/acts/DU/2026/1304/text.pdf ; ISAP: https://isap.sejm.gov.pl/isap.nsf/DocDetails.xsp?id=WDU20260001304

### 3.1. Definicja EDM (art. 2 pkt 6, brzmienie od 1.07.2026)

> „6) elektroniczna dokumentacja medyczna – dokumenty wytworzone w postaci elektronicznej: a) karta pacjenta, o której mowa w art. 30b ustawy z dnia 6 listopada 2008 r. o prawach pacjenta i Rzeczniku Praw Pacjenta […], b) opatrzone kwalifikowanym podpisem elektronicznym, podpisem zaufanym lub podpisem osobistym albo z wykorzystaniem sposobu potwierdzania pochodzenia oraz integralności danych dostępnego w systemie teleinformatycznym udostępnionym bezpłatnie przez Zakład Ubezpieczeń Społecznych: – recepty, – określone w przepisach wydanych na podstawie art. 13a, – skierowania określone w przepisach wydanych na podstawie art. 59aa ust. 2 ustawy z dnia 27 sierpnia 2004 r. o świadczeniach opieki zdrowotnej finansowanych ze środków publicznych […], – zlecenia na zaopatrzenie i zlecenia naprawy […], – Karty Szczepień […], – wyniki badań histopatologicznych, – karty diagnostyki i leczenia onkologicznego […], – plany leczenia onkologicznego […], – Karty Opieki Kardiologicznej […], – orzeczenia lekarskie określone w przepisach wydanych na podstawie art. 229 § 8 ustawy z dnia 26 czerwca 1974 r. – Kodeks pracy […], c) opis konsultacji medycznej, o którym mowa w przepisach wydanych na podstawie art. 30 ustawy z dnia 6 listopada 2008 r. o prawach pacjenta i Rzeczniku Praw Pacjenta, opatrzony kwalifikowanym podpisem elektronicznym lub podpisem osobistym albo z wykorzystaniem sposobu potwierdzania pochodzenia oraz integralności danych dostępnego w systemie teleinformatycznym udostępnionym bezpłatnie przez Zakład Ubezpieczeń Społecznych;”

Wniosek: **nie każda dokumentacja elektroniczna jest EDM.** EDM to tylko zamknięta lista rodzajów dokumentów, podpisanych jednym z wymienionych podpisów. Historia zdrowia i choroby **nie jest EDM** w rozumieniu ustawy. Jest „dokumentacją medyczną prowadzoną w postaci elektronicznej”.

### 3.2. Kto jest „usługodawcą”: także prywatny gabinet bez umowy z NFZ

- Art. 2 pkt 15 SIOZ: „usługodawca – świadczeniodawcę, o którym mowa w art. 5 pkt 41 ustawy z dnia 27 sierpnia 2004 r. o świadczeniach opieki zdrowotnej finansowanych ze środków publicznych, oraz aptekę;”
- Art. 5 pkt 41 ustawy o świadczeniach (Dz.U. 2025 poz. 1461): „świadczeniodawca: a) podmiot wykonujący działalność leczniczą w rozumieniu przepisów o działalności leczniczej, b) osobę fizyczną inną niż wymieniona w lit. a, która uzyskała fachowe uprawnienia do udzielania świadczeń zdrowotnych i udziela ich w ramach wykonywanej działalności gospodarczej,”. Definicja nie zależy od umowy z NFZ.
- Rozporządzenie o ZM, § 2 ust. 1 pkt 1 lit. b, przewiduje identyfikację „w przypadku praktyki zawodowej” numerem księgi rejestrowej prowadzonej przez okręgową radę lekarską. Potwierdza to, że praktyki zawodowe są objęte obowiązkiem.
- CeZ, FAQ 2022-03, pytanie 10: „Tak, zgodnie z obowiązującymi przepisami usługodawcy udzielający świadczeń zdrowotnych na zasadach komercyjnych są również obowiązani do raportowania do SIM ZM i indeksowania w SIM wytworzonej EDM.”
- Pytanie 27: „Obowiązek ten ciąży na wszystkich usługodawcach (zarówno na usługodawcach udzielających świadczeń zdrowotnych finansowanych ze środków publicznych, jak i realizujących je komercyjnie). Jeżeli zatem podmiot wytwarza EDM, to obowiązany jest przechowywać ją w repozytorium. […]”

### 3.3. Rodzaje EDM (rozporządzenie z 8.05.2018, Dz.U. 2026 poz. 1059)

**§ 1** — EDM stanowią:
> „1) informacja o rozpoznaniu choroby, problemu zdrowotnego lub urazu, wynikach przeprowadzonych badań, przyczynie odmowy przyjęcia do szpitala, udzielonych świadczeniach zdrowotnych oraz ewentualnych zaleceniach – w przypadku odmowy przyjęcia pacjenta do szpitala […]; 2) informacja dla lekarza kierującego świadczeniobiorcę do poradni specjalistycznej lub leczenia szpitalnego o rozpoznaniu, sposobie leczenia, rokowaniu, ordynowanych lekach, środkach spożywczych specjalnego przeznaczenia żywieniowego i wyrobach medycznych, w tym okresie ich stosowania i sposobie dawkowania oraz wyznaczonych wizytach kontrolnych, o której mowa w przepisach wydanych na podstawie art. 137 ust. 2 ustawy z dnia 27 sierpnia 2004 r. o świadczeniach opieki zdrowotnej finansowanych ze środków publicznych […]; 3) karta informacyjna z leczenia szpitalnego […]; 4) wyniki badań laboratoryjnych wraz z opisem; 5) opis badań diagnostycznych, innych niż wskazane w pkt 4; 6) karta profilaktycznego badania ucznia […]; 7) Indywidualny Plan Opieki Medycznej […]; 8) karta medycznych czynności ratunkowych […]; 9) karta medyczna lotniczego zespołu ratownictwa medycznego […].”

Źródło: https://api.sejm.gov.pl/eli/acts/DU/2026/1059/text.pdf

Dla gabinetu endokrynologicznego potencjalnie istotne są:
- pkt 2 — „informacja dla lekarza kierującego”. Jej podstawą jest art. 137 ust. 2 ustawy o świadczeniach, czyli warunki umów z NFZ; zob. pkt 8;
- pkt 4–5 — gdy gabinet sam wykonuje i opisuje badania, np. USG albo wynik testu;
- e-recepta i e-skierowanie z art. 2 pkt 6 lit. b SIOZ.

### 3.4. Obowiązki usługodawcy (art. 11 SIOZ)

> „Art. 11. 1. Usługodawcy są obowiązani prowadzić elektroniczną dokumentację medyczną. 1a. Elektroniczna dokumentacja medyczna, o której mowa w art. 2 pkt 6 lit. b i c, jest prowadzona przez usługodawców w formatach zamieszczonych w Biuletynie Informacji Publicznej na stronie podmiotowej urzędu obsługującego ministra właściwego do spraw zdrowia. 1b. Usługodawcy są obowiązani dokonywać wymiany elektronicznej dokumentacji medycznej określonej w przepisach wydanych na podstawie art. 13a, zgodnie ze standardami wymiany elektronicznej dokumentacji medycznej, zamieszczonymi w Biuletynie Informacji Publicznej ministra właściwego do spraw zdrowia. 2. Dane osobowe i jednostkowe dane medyczne, zawarte w elektronicznej dokumentacji medycznej usługobiorcy, zgromadzone w systemie teleinformatycznym usługodawcy, są udostępniane za pośrednictwem SIM. 3. Usługodawca przekazuje do SIM dane zdarzenia medycznego przetwarzanego w systemie informacji w celu umożliwienia innemu usługodawcy pobrania danych osobowych lub jednostkowych danych medycznych zawartych w elektronicznej dokumentacji medycznej lub dokumentacji medycznej, o której mowa w ustawie z dnia 6 listopada 2008 r. o prawach pacjenta i Rzeczniku Praw Pacjenta, niezbędnych do prowadzenia diagnostyki lub zapewnienia ciągłości leczenia. Dane dotyczące świadczeń finansowanych ze środków publicznych są udostępniane Narodowemu Funduszowi Zdrowia w celu rozliczania świadczeń opieki zdrowotnej.”

Art. 11 ust. 4 wylicza dane zdarzenia medycznego, w tym „6) dane dotyczące dokumentacji medycznej wytworzonej w związku z udzielonym świadczeniem zdrowotnym”.

Art. 11 ust. 5 i 5a:
> „5. Usługodawca zamieszcza w SIM: 1) w czasie rzeczywistym: a) recepty, o których mowa w art. 2 pkt 6 lit. b tiret pierwsze, oraz skierowania, o których mowa w art. 2 pkt 6 lit. b tiret trzecie, b) dane dotyczące realizacji recepty […] lub zmiany statusu skierowania […]; 2) wynik badania histopatologicznego niezwłocznie po jego sporządzeniu […]. 5a. W przypadku awarii systemu, o którym mowa w art. 7 ust. 1, usługodawca zamieszcza dane w SIM niezwłocznie po ustaniu awarii, niepóźniej jednak niż w terminie 3 dni od dnia usunięcia awarii.”

Art. 11 ust. 7: EDM „spełnia wymagania formy pisemnej lub równoważnej także wtedy, gdy forma została zastrzeżona pod rygorem nieważności”.

Terminy początkowe z **art. 56**:
- ust. 2a: „Usługodawcy są obowiązani przekazywać do SIM dane zdarzenia medycznego przetwarzanego w systemie informacji od dnia 1 lipca 2021 r.”;
- ust. 4: obowiązek wymiany EDM przez SIM „od dnia 1 lipca 2021 r.”;
- ust. 5: podłączenie do P1 „niepóźniej niż do dnia 31 grudnia 2019 r.”

**Art. 37**:
> „Art. 37. Podmioty prowadzące bazy danych w zakresie ochrony zdrowia są obowiązane do stworzenia warunków organizacyjnych i technicznych zapewniających ochronę przetwarzanych danych, w szczególności zabezpieczenia danych przed nieuprawnionym dostępem, nielegalnym ujawnieniem lub pozyskaniem, a także ich modyfikacją, uszkodzeniem, zniszczeniem lub utratą.”

### 3.5. Zdarzenia medyczne (ZM): zakres, terminy, korekty

Źródło: rozporządzenie MZ z 26.06.2020 (Dz.U. 2025 poz. 866) — https://api.sejm.gov.pl/eli/acts/DU/2025/866/text.pdf

- § 2 ust. 1 — dane usługodawcy, usługobiorcy, świadczenia, w tym kod przyczyny głównej „według Międzynarodowej Statystycznej Klasyfikacji Chorób i Problemów Zdrowotnych Rewizja Dziesiąta”, oraz dane pracownika medycznego.
- § 2 ust. 1 pkt 6 — indeks dokumentacji:
> „6) dane dotyczące dokumentacji medycznej prowadzonej w postaci elektronicznej zgodnie ze standardem HL7 oraz – w odniesieniu do dokumentacji obrazowej – w formacie DICOM, wytworzonej w związku z udzielonym świadczeniem zdrowotnym, które obejmują: a) identyfikator nadawany przez system usługodawcy, b) rodzaj, c) datę i godzinę wytworzenia, d) tryb udostępniania, e) adres repozytorium, w którym jest przechowywana dokumentacja medyczna;”
- § 2 ust. 1 pkt 7 lit. i: „informację o masie ciała i wzroście usługobiorcy”. Według § 2 ust. 3 dane te przekazuje się fakultatywnie.
- **§ 6**:
> „§ 6. 1. Usługodawca przekazuje do SIM dane, o których mowa w § 2–5, niezwłocznie, lecz nie później niż w terminie 2 dni od dnia zakończenia zdarzenia medycznego. […] 3. Jeżeli po przekazaniu danych zdarzenia medycznego do SIM usługodawca uzyska informacje o dodatkowych danych zdarzenia medycznego, niezwłocznie przekazuje te dane do SIM.”
- **§ 7 ust. 1**: „Usługodawcy przekazują dane do SIM w postaci elektronicznej. Usługodawca może dokonywać zmian danych przekazanych do SIM.” § 7 ust. 3 opisuje cykl komunikatów z poprawą błędów.
- Korekta po przesłaniu (FAQ CeZ, pytanie 48): „Tak. Należy w SIM dokonać aktualizacji ZM poprzez przekazanie nowego, poprawionego identyfikatora EDM.”
- Według FAQ CeZ, pytanie 11, EDM pozostaje u usługodawcy: „samo EDM pozostaje w repozytorium usługodawcy, gdzie jest przez niego przechowywane.”

### 3.6. Standard techniczny EDM: PIK HL7 CDA (CeZ). Niezmienność, wersje, korekta, anulowanie

Źródło: *Instrukcja stosowania Polskiej Implementacji Krajowej HL7 CDA*, wydanie 1.3.2, aktualizacja 30.VI.2020, CSIOZ/CeZ — https://www.cez.gov.pl/HL7POL-1.3.2/plcda-html-1.3.2/files/Instrukcja%20stosowania%20PIK%20HL7%20CDA_20200630_v_1.3.2.pdf. Według dokumentu CeZ z 2021 r. istnieje wersja PIK 1.3.2.1. **Nie potwierdzono**, czy obecnie obowiązuje nowsza wersja. Aktualne „formaty” i „standardy wymiany” publikuje BIP MZ (art. 11 ust. 1a–1b SIOZ); ich bieżącej wersji **nie zweryfikowano**.

- Wersjonowanie (pkt 4.3.2): „wystawiając każdą kolejną instancję będącą korektą tego dokumentu medycznego, w każdej z nich zapisuje się nowy, unikalny identyfikator i ten sam co w wersji pierwszej identyfikator zbioru wersji.” Numer wersji podaje się „zaczynając od wartości '1' w wersji pierwszej i inkrementując o '1' w każdej następnej.”
- Korekta (typ powiązania RPLC): „RPLC - dokument wskazywany jest zastępowany dokumentem zawierającym powiązanie tego typu. Zależność tę stosuje się w dokumencie medycznym będącym korektą dotychczasowej wersji dokumentu medycznego, przy czym zastąpienie poprzedniej wersji oznacza jednocześnie utratę jej wiarygodności, choć dokument będący poprzednią wersją nie jest zmieniany i z jego perspektywy nic nie wiadomo o tym, że został zastąpiony nowszą wersją;”
- Anulowanie: „Dokument anulujący technicznie jest korektą, tj. kolejną wersją dokumentu anulowanego. […] Zarówno dokumenty przechowywane na Platformie P1, jak i wszystkie inne dokumenty medyczne, powinny być anulowane dokumentem anulowania […]”. Dalej: „w każdej sytuacji dokument anulujący przechowywany jest wraz z dokumentem anulowanym.” Recept i zleceń nie koryguje się. Wystawia się dokument anulowania, a potem nowy dokument.
- Niezmienność przy przekazaniu: „Dokument musi pozostać niezmienny w wyniku przekazania go do odbiorcy […] Wymaga się również, by istotne z punktu widzenia interpretacji dokumentu dane dodatkowe, przechowywane poza niezmiennym dokumentem, np. fakt anulowania dokumentu, przesyłane były wraz z tym dokumentem […]”.
- Reguły XIV–XV: „Jeżeli dokument jest kolejną wersją dokumentu, czyli korektą lub dokumentem anulującym, to MUSI zawierać następujące dane poprzedniej wersji dokumentu: identyfikator instancji, identyfikator zbioru wersji dokumentu oraz numer wersji.” oraz „[…] MUSI być wystawiony na tego samego pacjenta, co poprzednia wersja dokumentu.”

**Historia zdrowia i choroby w PIK 1.3.2.1.** Źródło: dokument CeZ „Historia Choroby oraz Historia Zdrowia i Choroby”, PDF z 9.02.2021 — https://ezdrowie.gov.pl/downloadFile/5348. Jest to wytyczna techniczna, nie przepis.
- „Dokumenty historii tworzone są przyrostowo w toku leczenia. Przyrosty wynikają z dokonywania w historii bieżących wpisów oraz z włączania do historii dokumentów powstających w trakcie leczenia lub dokumentów historycznych, w tym również dokumentów zewnętrznych, dostarczonych przez Pacjenta. Uwierzytelnianie wpisów i dokumentów jest również przyrostowe i rozproszone, tzn. dokonywane przez różne osoby w różnym czasie.”
- „[…] dokumentacja wewnętrzna jest budowana w sposób przyrostowy, a jej „zamknięcie” następuje dopiero w chwili zakończenia leczenia w danej placówce i jest najczęściej czynnością poprzedzającą jej archiwizację.”
- Każdy wpis ma: „author - dane pracownika medycznego dokonującego wpisu […]”, „author/time - data dokonania wpisu do dokumentacji, z możliwością podania również precyzyjnej godziny wpisu. Data zamieszczana jest w danych autora wpisu, a więc dotyczy aktu autorstwa;”, „informant - informację o osobie, która poinformowała autora sekcji o treści wpisu, podawaną, jeżeli jest to istotne i osobą tą nie jest sam Pacjent.”
- Włączanie dokumentów: „effectiveTime - data włączenia dokumentu (niezależnie od daty wystawienia włączanego dokumentu)”. Dalej: „dla dokumentów historycznych mających postać papierową, ich włączenie do dokumentacji wewnętrznej polega na umieszczeniu w niej odpowiedniego wpisu zawierającego informacje o załączonym dokumencie.”
- Eksport: „Przyjęto założenie, że produktami eksportu w przypadkach (1) i (2) powinny być, opisywane tu, dokumenty zgodne z Polską Implementacją Krajową HL7 CDA (PIK).” Dla eksportu wybranych danych zaleca się HL7 FHIR. Szablon Historii Zdrowia i Choroby ma identyfikator OID 2.16.840.1.113883.3.4424.13.10.1.31.
- Uwierzytelnianie: „Dokumenty medyczne wchodzące w skład dokumentacji wewnętrznej są uwierzytelniane za pomocą metod kryptograficznych lub wewnętrznych mechanizmów systemu, w którym dokumentacja jest prowadzona. Dla dokumentów stanowiących część dokumentacji zewnętrznej oraz innych dokumentów udostępnianych poza system, w którym zostały wytworzone, rekomendowane są metody kryptograficzne […]”. Dalej: „Podpis elektroniczny pod dokumentem medycznym zgodnym z PIK składa się w formacie zgodnym ze standardem XAdES-BES […]”.

### 3.7. Digitalizacja dokumentacji papierowej (art. 13b SIOZ)

> „Art. 13b. 1. Usługodawca może dokonać zmiany postaci dokumentacji medycznej prowadzonej i przechowywanej w postaci papierowej na postać elektroniczną, zwanej dalej „digitalizacją dokumentacji medycznej”. 2. Digitalizacja dokumentacji medycznej następuje przez sporządzenie jej odwzorowania cyfrowego i opatrzenie go kwalifikowanym podpisem elektronicznym, podpisem zaufanym, podpisem osobistym lub zaawansowaną pieczęcią elektroniczną weryfikowaną kwalifikowanym certyfikatem usługodawcy przez osobę upoważnioną przez usługodawcę do potwierdzenia zgodności odwzorowania cyfrowego z dokumentem w postaci papierowej. […] 3. Dokument powstały w wyniku digitalizacji dokumentacji medycznej jest równoważny oryginałowi tego dokumentu.”

Ust. 4 nakłada obowiązek poinformowania pacjenta. Według ust. 6 nieodebrany oryginał można zniszczyć.

### 3.8. Dostęp do danych w SIM i systemie usługodawcy (art. 35 SIOZ)

Art. 35 ust. 1 wymienia osoby, które mają dostęp z mocy prawa. Ust. 1a stanowi: „W przypadkach innych niż określone w ust. 1 udostępnienie danych osobowych lub jednostkowych danych medycznych z systemu teleinformatycznego usługodawcy lub z SIM następuje za zgodą usługobiorcy lub jego przedstawiciela ustawowego. Wyrażając zgodę, wskazuje się zakres czasowy i przedmiotowy dostępu do tych danych.”

### 3.9. Kto może wystawiać EDM i dokonywać w niej wpisów w imieniu lekarza (art. 41a ustawy o zawodach lekarza, od 1.07.2026)

Brzmienie nadane art. 1 pkt 7 ustawy Dz.U. 2026 poz. 791. Tekst jednolity Dz.U. 2026 poz. 37 zawiera jeszcze stare brzmienie.
> „Art. 41a. 1. Lekarz może udzielić upoważnienia do wystawiania elektronicznej dokumentacji medycznej, o której mowa w art. 2 pkt 6 lit. b i c ustawy z dnia 28 kwietnia 2011 r. o systemie informacji w ochronie zdrowia, lub dokonywania w niej wpisów, w jego imieniu, osobie wykonującej: 1) zawód medyczny w rozumieniu art. 2 ust. 1 pkt 2 ustawy z dnia 15 kwietnia 2011 r. o działalności leczniczej; 2) czynności pomocnicze przy udzielaniu świadczeń zdrowotnych, o których mowa w art. 24 ust. 2 pkt 2 ustawy z dnia 6 listopada 2008 r. o prawach pacjenta i Rzeczniku Praw Pacjenta. […] 3. Upoważnienie, o którym mowa w ust. 1, może być udzielone na okres niedłuższy niż 12 miesięcy […] 5. Udzielanie upoważnienia, o którym mowa w ust. 1, i jego odwoływanie następuje za pośrednictwem Rejestru Asystentów Medycznych […]”

Według § 10 pkt 3 lit. d Rozporządzenia osobę upoważnioną oznacza się w dokumentacji identyfikatorem upoważnienia z RAM.

### 3.10. Perspektywa unijna: EHDS, rozporządzenie (UE) 2025/327

Źródło: https://eur-lex.europa.eu/legal-content/PL/TXT/?uri=CELEX:32025R0327

- Art. 13 ust. 4 akapit drugi: „W przypadku rejestracji lub aktualizacji elektronicznych danych osobowych dotyczących zdrowia w elektronicznej dokumentacji medycznej, podaje się dane identyfikujące pracownika służby zdrowia i świadczeniodawcy, który dokonał rejestracji lub aktualizacji jak również czas dokonania takiej rejestracji lub aktualizacji. Państwa członkowskie mogą wprowadzić wymóg zapisu innych aspektów rejestracji danych.”
- Art. 14 ust. 1 — kategorie priorytetowe: „a) skrócone karty zdrowia pacjenta; b) recepty elektroniczne; c) realizacja recept elektronicznych; d) wyniki badań obrazowych i powiązane z nimi opisy; e) wyniki badań medycznych, w tym wyniki badań laboratoryjnych i innych badań diagnostycznych oraz powiązane z nimi opisy; oraz f) wypisy.”
- Załącznik II pkt 3.2: komponent logowania systemu EDM rejestruje przy każdym dostępie co najmniej: „a) identyfikacja świadczeniodawcy lub innych osób, które uzyskały dostęp […]; b) identyfikacja konkretnych osób fizycznych lub osób, które uzyskały dostęp […]; c) kategorie danych, do których uzyskano dostęp; d) godzina i data uzyskania dostępu; e) źródło lub źródła danych.”
- Załącznik II pkt 2.6: komponenty „nie zawierają funkcji, które zakazują uprawnionego eksportu […] do celów zastąpienia systemu EDM innym produktem […]”.
- Art. 105: rozporządzenie „stosuje się od dnia 26 marca 2027 r.” Art. 3–15 i część innych przepisów stosuje się od 26.03.2029 dla kategorii a–c oraz od 26.03.2031 dla kategorii d–f.
- Motyw 44: przepisów muszą przestrzegać także świadczeniodawcy, „którzy opracowują i wykorzystują system EDM wewnętrznie na potrzeby prowadzenia działalności wewnętrznej bez wprowadzania tego systemu na rynek”. Przewidziano dla nich dłuższy okres przejściowy.

---

## 4. Program lekowy leczenia hormonem wzrostu i SMPT

### 4.1. Podstawa ustawowa

Art. 188c ustawy o świadczeniach (Dz.U. 2025 poz. 1461):
> „Art. 188c. 1. Prezes Funduszu jest obowiązany do prowadzenia i utrzymywania elektronicznego systemu monitorowania programów lekowych, o których mowa w ustawie o refundacji. 2. Elektroniczny system monitorowania programów lekowych umożliwia przetwarzanie danych w zakresie: 1) spełniania przez świadczeniobiorców kryteriów włączenia do programu lekowego; 2) kwalifikacji świadczeniobiorców do programu lekowego; 3) zastosowanej terapii, w tym sposobu podawania i dawkowania leku albo środka spożywczego specjalnego przeznaczenia żywieniowego; 4) monitorowania przebiegu terapii i oceny jej skuteczności; 5) terminu i przyczyny wyłączenia z programu lekowego; 6) oceny skuteczności programu lekowego. 3. Warunkiem rozliczenia kosztów leku stosowanego w ramach programu lekowego oraz kosztów związanych z nim świadczeń opieki zdrowotnej jest prawidłowe i terminowe przekazanie danych, o których mowa w ust. 2.”

### 4.2. Opisy programów

Źródło: archiwum „Programy lekowe 2026-10” przy obwieszczeniu MZ z 16.09.2026 (wykaz na 1.10.2026): https://www.gov.pl/attachment/90e9d77e-cc4a-4fc2-bc65-3ccb29581260 , strona obwieszczenia: https://www.gov.pl/web/zdrowie/obwieszczenie-ministra-zdrowia-z-dnia-16-wrzesnia-2026-r-w-sprawie-wykazu-refundowanych-lekow-srodkow-spozywczych-specjalnego-przeznaczenia-zywieniowego-oraz-wyrobow-medycznych-na-1-pazdziernika-2026-r. Przy sprawdzeniu strony MZ nie było nowszego obwieszczenia (na 1.11.2026 lub później). **Nie potwierdzono**, że później nie zmieniono programów.

| Program | Nazwa (wersja pliku) |
|---|---|
| B.19 | „Leczenie niskorosłych osób z somatotropinową niedoczynnością przysadki w okresie wzrastania (ICD-10: E23)” (od 07-2026) |
| B.20 | „Leczenie niskorosłych dzieci z ciężkim pierwotnym niedoborem IGF-1 (ICD-10 E 34.3)” |
| B.38 | „Leczenie niskorosłych dzieci z przewlekłą chorobą nerek (PCHN) (ICD-10: N 18)” (od 10-2026) |
| B.41 | „Leczenie zespołu Prader – Willi (ICD10 Q87.1)” |
| B.42 | „Leczenie niskorosłych dzieci z zespołem Turnera (ZT) (ICD-10 Q 96)” |
| B.64 | „Leczenie hormonem wzrostu niskorosłych dzieci urodzonych jako zbyt małe w porównaniu do czasu trwania ciąży (SGA lub IUGR) (ICD-10 R 62.9)” |
| B.111 | dorośli i młodzież po zakończeniu wzrastania (E23.0) |

**B.19**, punkt „Monitorowanie programu”:
> „gromadzenie w dokumentacji medycznej pacjenta danych dotyczących monitorowania leczenia i każdorazowe ich przedstawianie na żądanie kontrolerów Narodowego Funduszu Zdrowia (NFZ); uzupełnienie danych zawartych w elektronicznym systemie monitorowania programów lekowych dostępnym za pomocą aplikacji internetowej udostępnionej przez Oddział Wojewódzki NFZ, z częstotliwością zgodną z opisem programu oraz na zakończenie leczenia, w tym przekazywanie danych dotyczących wskaźników skuteczności terapii zawartych w punkcie 3; przekazywanie informacji sprawozdawczo-rozliczeniowych do NFZ […]”

**B.19**, częstotliwość i zakres:
> „[…] lekarz prowadzący każdorazowo informuje Zespół Koordynacyjny, na podstawie dokonywanych co 6 miesięcy (±7 dni) wpisów do elektronicznego systemu monitorowania programów lekowych dostępnego za pomocą aplikacji internetowej udostępnionej przez Oddział Wojewódzki NFZ, dotyczących skuteczności i bezpieczeństwa stosowanej terapii […]”

> „Zespół Koordynacyjny lub lekarz prowadzący co 6 miesięcy (±7 dni), na podstawie ww. badań w celu monitorowania skuteczności leczenia określa dla indywidualnego pacjenta wskaźniki odpowiedzi na leczenie: długość (z określeniem centyla i SDS) i masa ciała w przypadku niemowląt; pomiary antropometryczne: wysokość (z określeniem centyla i SDS) i masa ciała, tempo wzrastania (w cm/rok) oraz BMI u pozostałych dzieci; stężenie IGF-I i IGFBP3, z określeniem proporcji stężeń obu tych związków (należy podać normę laboratorium, w którym mierzono stężenie tych związków); działania niepożądane i bezpieczeństwo stosowania.”

Do programu kwalifikuje Zespół Koordynacyjny ds. Stosowania Hormonu Wzrostu powoływany przez Prezesa NFZ.

Pozostałe programy, punkt „Monitorowanie programu”:
- **B.20**: „uzupełnienie danych zawartych w rejestrze (SMPT) dostępnym za pomocą aplikacji internetowej udostępnionej przez OW NFZ, nie rzadziej niż co 3 miesiące oraz na zakończenie leczenia;”
- **B.41, B.42, B.64**: „uzupełnienie danych zawartych w rejestrze (SMPT) dostępnym za pomocą aplikacji internetowej udostępnionej przez OW NFZ, z częstotliwością zgodną z opisem programu oraz na zakończenie leczenia”;
- **B.38**: analogicznie. Dodatkowo: „Do czasu aktualizacji aplikacji SMPT, dopuszcza się udział pacjenta w programie na podstawie akceptacji Zespołu Koordynacyjnego ds. Stosowania Hormonu Wzrostu, uzyskanej w inny sposób niż za pośrednictwem aplikacji SMPT.”

### 4.3. Informacje dodatkowe (nie są przepisami)

- Protokół posiedzenia Zespołu Koordynacyjnego z 15.05.2023 (https://nfz.gov.pl/download/gfx/nfz/pl/defaultaktualnosci/367/220/1/protokol_iii_2023_r.pdf): „Pani mgr. A. Wolnicka poinformowała o przygotowaniu nowego systemu monitorowania programów lekowych, który będzie funkcjonował przez aplikację gabinet.gov.pl.” **Nie potwierdzono**, czy SMPT działa już przez gabinet.gov.pl.
- Protokół I/2024 (https://nfz.gov.pl/download/gfx/nfz/pl/defaultaktualnosci/367/220/1/protokol_i_2024_r.pdf): „Poza tym należy uzupełnić wszystkie dane w SMPT.”
- Nie znaleziono publicznego API SMPT. Dane wprowadza się ręcznie w aplikacji NFZ. Stan **niepotwierdzony**.

---

## 5. Stanowiska i poradniki: korekta, „zamykanie” wpisu, uzupełnianie wstecz, kto wpisuje

### 5.1. Co potwierdzono w źródłach oficjalnych

- **Korekta EDM i ZM.** Odpowiedzi CeZ podano w pkt 3.5 i 3.6: nowa wersja z RPLC, dokument anulowania przechowywany razem z dokumentem anulowanym, aktualizacja ZM nowym identyfikatorem EDM.
- **„Zamknięcie” dokumentacji wewnętrznej.** CeZ (2021) wskazuje, że historia jest przyrostowa, a jej „zamknięcie” następuje przy zakończeniu leczenia w placówce (pkt 3.6). Przepisy **nie przewidują** „zamykania” pojedynczego wpisu ani okna edycji po wizycie. Ograniczenie zmian wynika z § 1 ust. 6 pkt 1 i § 4 ust. 1 Rozporządzenia.
- **Uzupełnianie wstecz.** Rozporządzenie wymaga wpisu „niezwłocznie” (§ 4 ust. 1) i rejestrowania „czasu […] dokonania wpisu” (§ 1 ust. 6 pkt 4). Przewiduje też włączanie dokumentacji z innych podmiotów albo odnotowanie istotnych informacji (§ 6 ust. 4). Część ogólna historii obejmuje m.in. przebyte choroby i pobyty w szpitalu (§ 38 ust. 3). CeZ rozróżnia datę dokonania wpisu (author/time), datę włączenia dokumentu i datę wystawienia włączanego dokumentu (pkt 3.6).
- **Kto może wpisywać.** Osoby wykonujące zawód medyczny oraz osoby pomocnicze z upoważnieniem administratora (art. 24 ust. 2 UPP). Każdy wpis i każda zmiana mają oznaczenie osoby (§ 4 ust. 2, § 10 pkt 3). Lekarz pracujący w cudzym zakładzie wpisuje się do dokumentacji tego podmiotu (§ 51 ust. 2). EDM może wystawiać lub uzupełniać osoba upoważniona przez lekarza w RAM (art. 41a, od 1.07.2026). Za EDM i ZM odpowiada usługodawca, a w praktyce jego kierownik (FAQ CeZ, pytanie 50).
- **Sprostowanie na żądanie pacjenta.** RODO art. 16 z ograniczeniem wynikającym z autonomii zawodowej (stanowisko pacjent.gov.pl, pkt 2.6).

### 5.2. Czego nie znaleziono (niepotwierdzone)

- Nie znaleziono oficjalnego stanowiska **MZ, RPP ani NIL** szczegółowo opisującego procedurę korekty wpisu elektronicznego: obowiązkowa przyczyna, termin, kto zatwierdza. Strony NIL o EDM (np. https://nil.org.pl/dla-lekarzy/edm/5451-zdarzenia-medyczne-definicja-przepisy-obowiazki, 20.05.2021) dotyczą obowiązków ZM i EDM, a nie korekty. Dostępne opracowania kancelarii i portali, np. eporady24, chudzikowski.pl, prawodlalekarzy.pl, rododlapacjenta.pl, są wtórne. Formułują zasady zbieżne z pkt 7, ale nie są źródłem prawa.
- Nie znaleziono oficjalnego stanowiska o dopuszczalnym opóźnieniu wpisu ani o „okienku edycji”.

### 5.3. Ryzyko karne antydatowania lub przerabiania wpisu

Kodeks karny (Dz.U. 2026 poz. 1342):
- art. 115 § 14: „Dokumentem jest każdy przedmiot lub inny zapisany nośnik informacji, z którym jest związane określone prawo, albo który ze względu na zawartą w nim treść stanowi dowód prawa, stosunku prawnego lub okoliczności mającej znaczenie prawne.”;
- art. 270 § 1: „Kto, w celu użycia za autentyczny, podrabia lub przerabia dokument lub takiego dokumentu jako autentycznego używa, podlega karze pozbawienia wolności od 3 miesięcy do lat 5.”;
- art. 271 § 1: „Funkcjonariusz publiczny lub inna osoba uprawniona do wystawienia dokumentu, która poświadcza w nim nieprawdę co do okoliczności mającej znaczenie prawne, podlega karze pozbawienia wolności od 3 miesięcy do lat 5.”

Stosowanie tych przepisów do konkretnych wpisów ocenia prawnik. Wniosek projektowy: system nie może ułatwiać nadania wpisowi daty dokonania innej niż rzeczywista ani zmiany treści bez śladu.

---

## 6. RODO: tylko to, co wpływa na projekt oprogramowania

Źródło: rozporządzenie (UE) 2016/679, Dz.Urz. UE L 119 z 4.05.2016 — https://eur-lex.europa.eu/legal-content/PL/TXT/?uri=CELEX:32016R0679

- **Art. 9 ust. 2 lit. h i ust. 3** — podstawa przetwarzania danych o zdrowiu w celu leczenia, bez zgody pacjenta: „przetwarzanie jest niezbędne do celów profilaktyki zdrowotnej lub medycyny pracy, do oceny zdolności pracownika do pracy, diagnozy medycznej, zapewnienia opieki zdrowotnej […] i z zastrzeżeniem warunków i zabezpieczeń, o których mowa w ust. 3”. Ust. 3 wymaga, by dane przetwarzał pracownik objęty tajemnicą zawodową lub ktoś pod jego odpowiedzialnością.
- **Art. 5 ust. 1 lit. c–f i ust. 2**: „c) adekwatne, stosowne oraz ograniczone do tego, co niezbędne do celów, w których są przetwarzane („minimalizacja danych”); d) prawidłowe i w razie potrzeby uaktualniane […] („prawidłowość”); e) przechowywane w formie umożliwiającej identyfikację osoby […] przez okres nie dłuższy, niż jest to niezbędne […] („ograniczenie przechowywania”); f) przetwarzane w sposób zapewniający odpowiednie bezpieczeństwo danych osobowych, w tym ochronę przed niedozwolonym lub niezgodnym z prawem przetwarzaniem oraz przypadkową utratą, zniszczeniem lub uszkodzeniem […] („integralność i poufność”). 2. Administrator jest odpowiedzialny za przestrzeganie przepisów ust. 1 i musi być w stanie wykazać ich przestrzeganie („rozliczalność”).”
- **Art. 16**: „Osoba, której dane dotyczą, ma prawo żądania od administratora niezwłocznego sprostowania dotyczących jej danych osobowych, które są nieprawidłowe. Z uwzględnieniem celów przetwarzania, osoba, której dane dotyczą, ma prawo żądania uzupełnienia niekompletnych danych osobowych, w tym poprzez przedstawienie dodatkowego oświadczenia.”
- **Art. 17 ust. 3** — prawo do usunięcia nie ma zastosowania, gdy przetwarzanie jest niezbędne m.in. „b) do wywiązania się z prawnego obowiązku wymagającego przetwarzania na mocy prawa Unii lub prawa państwa członkowskiego […]; c) z uwagi na względy interesu publicznego w dziedzinie zdrowia publicznego zgodnie z art. 9 ust. 2 lit. h) oraz i) i art. 9 ust. 3; […] e) do ustalenia, dochodzenia lub obrony roszczeń.” Obowiązek przechowywania wynika z art. 29 UPP.
- **Art. 25 ust. 1–2** — ochrona danych w fazie projektowania i domyślna ochrona danych. Ust. 2: „Administrator wdraża odpowiednie środki techniczne i organizacyjne, aby domyślnie przetwarzane były wyłącznie te dane osobowe, które są niezbędne dla osiągnięcia każdego konkretnego celu przetwarzania. Obowiązek ten odnosi się do ilości zbieranych danych osobowych, zakresu ich przetwarzania, okresu ich przechowywania oraz ich dostępności. […]”
- **Art. 30** — rejestr czynności przetwarzania. Według ust. 5 zwolnienie dla podmiotów zatrudniających mniej niż 250 osób nie obowiązuje, gdy przetwarzanie „nie ma charakteru sporadycznego lub obejmuje szczególne kategorie danych osobowych, o których mowa w art. 9 ust. 1”. Gabinet prowadzi więc rejestr. Ust. 1 lit. g: rejestr zawiera „jeżeli jest to możliwe, ogólny opis technicznych i organizacyjnych środków bezpieczeństwa”.
- **Art. 32 ust. 1**: „a) pseudonimizację i szyfrowanie danych osobowych; b) zdolność do ciągłego zapewnienia poufności, integralności, dostępności i odporności systemów i usług przetwarzania; c) zdolność do szybkiego przywrócenia dostępności danych osobowych i dostępu do nich w razie incydentu fizycznego lub technicznego; d) regularne testowanie, mierzenie i ocenianie skuteczności środków technicznych i organizacyjnych mających zapewnić bezpieczeństwo przetwarzania.”
- **Art. 33 ust. 1** — zgłoszenie naruszenia do organu nadzorczego „w miarę możliwości, nie później niż w terminie 72 godzin po stwierdzeniu naruszenia”.
- **Art. 35 i motyw 91 (DPIA)**. Art. 35 ust. 3 lit. b wymaga oceny skutków m.in. przy „przetwarzaniu na dużą skalę szczególnych kategorii danych”. Motyw 91: „Przetwarzanie danych osobowych nie powinno być uznawane za przetwarzanie na dużą skalę, jeżeli dotyczy danych osobowych pacjentów lub klientów i jest dokonywane przez pojedynczego lekarza, innego pracownika służby zdrowia lub prawnika. W takich przypadkach ocena skutków dla ochrony danych nie powinna być obowiązkowa.”
- **Art. 37 ust. 1 lit. c (IOD)** — obowiązek przy przetwarzaniu „na dużą skalę szczególnych kategorii danych”. W pojedynczej praktyce prawdopodobnie nie powstaje (motyw 91). Decyduje administrator lub prawnik.
- **Kodeksy postępowania (art. 40 RODO) dla sektora zdrowia**: kodeks Porozumienia Zielonogórskiego dla małych placówek (zatwierdzony przez Prezesa UODO, według źródeł wtórnych w grudniu 2022 r.) oraz kodeks Polskiej Federacji Szpitali (11.12.2023). Treści **nie zweryfikowano**, bo serwery UODO były niedostępne.

---

## 7. Wnioski dla oprogramowania

Poniższe wymagania przekładają przepisy na projekt. Gdy wymaganie jest rekomendacją wyprowadzoną z przepisu, a nie jego literą, oznaczono to „(R)”.

### A. Postać, struktura i treść

1. **Dokumentacja tylko w postaci elektronicznej, bez równoległego „oryginału” papierowego.** Wydruk jest kopią do udostępnienia, a nie drugim egzemplarzem dokumentu. Podstawa: § 1 ust. 1–3 Rozporządzenia.
2. **Historia zdrowia i choroby jako wiodący zbiór dokumentacji pacjenta.** Zakłada się ją przy pierwszym świadczeniu. Ma trzy części:
   - część ogólną (§ 38 ust. 3 pkt 1–8): przebyte i przewlekłe choroby, pobyty w szpitalu, zabiegi, szczepienia, uczulenia, obciążenia dziedziczne, orzeczenia;
   - wpisy z porad (§ 38 ust. 4 pkt 1–11);
   - w praktyce lekarskiej także ocenę środowiskową (§ 53 ust. 5).

   Podstawa: § 53, ewentualnie § 37–38 Rozporządzenia.
3. **Każdy wpis z wizyty ma pola z § 38 ust. 4.** Są to: data porady, wywiad i badanie przedmiotowe, rozpoznanie z kodem, zlecone badania i konsultacje, leki z dawkowaniem i numery e-recept, wyniki badań z opisem, wyniki konsultacji (od 1.12.2026 także karta i opis konsultacji e-Konsylium) oraz oznaczenie osoby. Podstawa: § 38 ust. 4; § 10 pkt 4; zmiana Dz.U. 2026 poz. 1573.
4. **Nagłówek dokumentacji.** Zawiera oznaczenie podmiotu (§ 10 pkt 1, w tym telefon lub e-mail podmiotu od 1.01.2026), oznaczenie pacjenta (art. 25 ust. 1 pkt 1 UPP) i, u małoletniego, obowiązkowo przedstawiciela ustawowego (lit. f). Adres zamieszkania pacjenta wpisuje się w pierwszej dokumentacji wewnętrznej (§ 10 pkt 2 lit. c). Oznaczenie osoby obejmuje imię, nazwisko, tytuł zawodowy, NPWZ i podpis (§ 10 pkt 3).
5. **Rozpoznanie zapisuje się jako nazwę i kod według obowiązującej klasyfikacji.** System przechowuje identyfikator klasyfikacji i jej wersję (R). Dziś jest to ICD-10, którego wymaga też ZM. Podstawa: § 7 ust. 1 w brzmieniu od 1.01.2026; § 2 ust. 1 pkt 3 lit. e rozporządzenia o ZM.
6. **Wydanie dokumentu zewnętrznego zostawia wpis w historii.** Dotyczy skierowania, zaświadczenia i opinii. Do wpisu dołącza się kopię lub odwzorowanie albo adres repozytorium. Podstawa: § 2 ust. 5.
7. **Oświadczenia pacjenta lub przedstawiciela są częścią dokumentacji wewnętrznej.** Dotyczy zgód, upoważnień i osób uprawnionych do informacji. Podstawa: § 8 ust. 1.
8. **„Plan opieki” w aplikacji nie nazywa się „Indywidualnym Planem Opieki Medycznej”.** IPOM to dokument POZ prowadzony w P1. Podstawa: § 2 ust. 4 pkt 6a i § 50a Rozporządzenia.

### B. Wpis, podpis, korekta, historia zmian

9. **Każdy wpis i każda zmiana zapisują autora oraz czas.** Autor jest uwierzytelnionym użytkownikiem i ma oznaczenie z § 10 pkt 3. Czas pochodzi z systemu, a użytkownik nie może go edytować. Zapisuje się też zakres zmiany, np. różnicę między wersjami. Podstawa: § 1 ust. 6 pkt 3–4; § 4 ust. 2; EHDS art. 13 ust. 4 akapit drugi.
10. **Wpis kończy się podpisaniem.** Dla dokumentacji wewnętrznej wystarczy wewnętrzny mechanizm systemu. Akt podpisu wiąże autora, czas i skrót kryptograficzny treści (R). Od tej chwili treść jest niezmienna. Podstawa: § 4 ust. 1 („niezaprzeczalność i integralność”); § 4 ust. 4; § 1 ust. 6 pkt 1; CeZ: uwierzytelnianie „metod kryptograficznych lub wewnętrznych mechanizmów systemu”.
11. **Zakaz nadpisywania i usuwania podpisanego wpisu.** Korekta to nowa wersja powiązana z poprzednią. Zawiera:
    - przyczynę korekty (obowiązkowe pole) (R, odpowiednik § 4 ust. 6);
    - autora i czas korekty;
    - zakres zmiany.

    Poprzednia wersja pozostaje dostępna i widoczna jako zastąpiona. Na wydruku i w eksporcie musi być widać, że wpis był korygowany. Podstawa: § 1 ust. 6 pkt 1, 3, 4; § 4 ust. 1–2; § 4 ust. 6; PIK HL7 CDA (RPLC, wersje).
12. **„Unieważnienie” zamiast usunięcia.** Wpis błędny w całości, np. dodany u niewłaściwego pacjenta, dostaje status unieważnienia z przyczyną, autorem i czasem. Treść pozostaje w dokumentacji pacjenta. Odpowiednik dokumentu anulującego „przechowywan[ego] wraz z dokumentem anulowanym”. Podstawa: § 1 ust. 6 pkt 1; PIK 1.3.2. Przy pomyłce pacjenta sposób ochrony danych drugiej osoby to kwestia do decyzji (pkt 8).
13. **Korekta działa według udokumentowanej procedury.** Procedurę ustala właściciel i opisuje ją dokumentacja aplikacji. Aplikacja ją egzekwuje, a agent AI nie wprowadza „szybkiej edycji” z pominięciem procedury. Podstawa: § 1 ust. 5 pkt 2; § 1 ust. 6 pkt 1.
14. **Szkic przed podpisem.** Szkic jest dopuszczalny, ale wpis ma być podpisany niezwłocznie po świadczeniu. System pokazuje niepodpisane wpisy i ich wiek (R). Czy edycje szkicu wymagają historii, rozstrzyga pkt 8; bezpieczniej jest ją prowadzić. Podstawa: § 4 ust. 1.
15. **Wpisy uzupełniające i retrospektywne mają dwie daty.**
    - **Data dokonania wpisu** jest zawsze rzeczywista i systemowa.
    - **Data zdarzenia klinicznego** to osobne pole, np. „leczenie GH w ośrodku X 2019–2022”.

    Wpis oznacza się jako uzupełniający lub retrospektywny i podaje źródło: wywiad, informanta albo dokument zewnętrzny z datą wystawienia. Dołączony dokument ma datę włączenia odrębną od daty wystawienia. Aplikacja nie ma funkcji „wpisz z datą wsteczną”. Podstawa: § 1 ust. 6 pkt 4; § 4 ust. 1; § 6 ust. 4; § 38 ust. 3; CeZ HZiCh (author/time, informant, effectiveTime włączenia); Kodeks karny art. 270–271.
16. **Dołączanie dokumentacji z innych ośrodków.** Możliwe formy: włączenie pliku (skan lub PDF), adres repozytorium albo odnotowanie istotnych informacji. Przy skanie lub odnotowaniu papierowy oryginał zwraca się pacjentowi. Dołączonego dokumentu nie usuwa się. Podstawa: § 6 ust. 4–7. Pełna digitalizacja wymaga podpisu kwalifikowanego, zaufanego, osobistego lub pieczęci (art. 13b SIOZ).
17. **Rozdział dokumentacji wewnętrznej od EDM.** Dokument z listy EDM (§ 1 rozporządzenia o rodzajach EDM, art. 2 pkt 6 SIOZ) wymaga:
    - podpisu kwalifikowanego, zaufanego, osobistego albo podpisu z ZUS (dla opisu konsultacji bez podpisu zaufanego);
    - formatu PIK HL7 CDA z wersjonowaniem setId/versionNumber;
    - repozytorium i indeksu w SIM.

    Aplikacja nie oznacza dokumentu jako „EDM”, jeśli nie spełnia tych warunków. Podstawa: art. 2 pkt 6, art. 11 ust. 1a–1b SIOZ; § 4 ust. 3 Rozporządzenia.

### C. Bezpieczeństwo, dostępność, kopie, eksport, wydruk

18. **Dostęp tylko dla uprawnionych, z uwierzytelnieniem użytkownika.** Agenci i programiści nie mają dostępu do realnych danych. Utrzymanie systemu z dostępem do danych wymaga upoważnienia administratora i tajemnicy. Podstawa: § 1 ust. 4 pkt 1; § 1 ust. 6 pkt 2; art. 24 ust. 2–3 UPP; RODO art. 32 ust. 4.
19. **Stały dostęp a szyfrowanie.** Utrata klucza, hasła, Touch ID lub urządzenia nie może oznaczać utraty dokumentacji. Potrzebne są:
    - udokumentowana procedura odzyskania dostępu, uzgodniona z właścicielem;
    - szyfrowane kopie zapasowe poza urządzeniem;
    - test odtworzenia.

    Podstawa: § 1 ust. 6 pkt 2; § 1 ust. 7; RODO art. 32 ust. 1 lit. b–c.
20. **Ochrona przed utratą i długie przechowywanie.** Odporność na awarię przeglądarki, wyczyszczenie pamięci PWA i aktualizację Service Workera. Plan migracji formatu na ponad 20 lat i stabilny, wersjonowany format danych. Podstawa: § 1 ust. 5 pkt 6; § 1 ust. 7; art. 29 UPP.
21. **Proces bezpieczeństwa.** Ocena ryzyka, procedury dostępu i przechowywania, aktualizacje oraz okresowa kontrola skuteczności zabezpieczeń (R: lista kontrolna w repozytorium). Podstawa: § 1 ust. 5 pkt 1–5; RODO art. 32 ust. 1 lit. d.
22. **Wydruk.**
    - Strony numerowane.
    - Na pierwszej stronie pełne oznaczenie pacjenta z § 10 pkt 2, na kolejnych co najmniej imię i nazwisko.
    - Identyfikacja autora wpisów.
    - Miejsce na potwierdzenie zgodności przez osobę upoważnioną.
    - Widoczne korekty i unieważnienia.

    Podstawa: § 1 ust. 6 pkt 7; § 6 ust. 1–2; § 70 ust. 2.
23. **Eksport całości danych.** Eksport musi pozwolić odtworzyć dokumentację w innym systemie. Docelowo PIK HL7 CDA z szablonem Historii Zdrowia i Choroby, a dla danych FHIR. Do tego czasu eksport jest pełny, udokumentowany i bezstratny, z historią wersji i metadanymi autorstwa. Eksport nie może być blokowany ani utrudniany. Podstawa: § 1 ust. 6 pkt 6 i 8; CeZ HZiCh; EHDS zał. II pkt 2.6.
24. **Udostępnianie.**
    - Możliwe sposoby: wydruk, kopia elektroniczna, e-mail lub nośnik.
    - Zachowanie integralności i autentyczności, np. podpisany pakiet albo suma kontrolna (R).
    - **Wykaz udostępnień** z polami z art. 27 ust. 4 pkt 1–6.
    - Pierwsze udostępnienie pacjentowi lub przedstawicielowi jest bezpłatne.

    Podstawa: art. 27 ust. 1 i 4 UPP; § 70 ust. 1; § 10 pkt 6; art. 28 ust. 2a pkt 1 UPP.
25. **Rejestr dostępu (odczytów).** Rejestr zawiera: kto, kiedy, do którego pacjenta i jakiej kategorii danych. Polskie przepisy nie wymagają go wprost, ale wynika z rozliczalności. Dla systemów EDM stanie się wymogiem EHDS (zał. II pkt 3.2), od 2029 lub 2031 r. w zależności od kategorii danych. Podstawa: RODO art. 5 ust. 2, art. 32; EHDS zał. II pkt 3.2 (R).
26. **Retencja.**
    - Termin liczy się per pacjent: 20 lat od końca roku ostatniego wpisu, 22 lata dla dokumentacji dziecka do 2. roku życia, skierowania 5 lub 2 lata.
    - Brak automatycznego usuwania.
    - Po upływie terminu zniszczenie danych uniemożliwiające identyfikację pacjenta albo wydanie dokumentacji pacjentowi, po decyzji człowieka.
    - Żądanie „usuń moje dane” nie usuwa dokumentacji przed terminem (art. 17 ust. 3 RODO).

    Podstawa: art. 29 ust. 1–2 UPP; RODO art. 5 ust. 1 lit. e, art. 17 ust. 3.
27. **Sprostowanie na wniosek pacjenta.** Sprostowanie danych identyfikacyjnych lub faktów dodaje się jako nową wersję lub uzupełnienie. Można też dołączyć „oświadczenie pacjenta”. Oryginał pozostaje. Ocena kliniczna lekarza nie jest zmieniana na żądanie. Wniosek i sposób jego załatwienia zapisuje się w dokumentacji. Termin odpowiedzi to miesiąc. Podstawa: RODO art. 16, art. 12 ust. 3; stanowisko pacjent.gov.pl; § 1 ust. 6 pkt 1, 3–4 Rozporządzenia.
28. **Minimalizacja i ochrona domyślna.** Zbiera się tylko pola potrzebne do celu. Telemetria i logi diagnostyczne nie zawierają danych pacjenta, a dane testowe są fikcyjne. Domyślnie nic nie jest udostępniane na zewnątrz. Podstawa: RODO art. 5 ust. 1 lit. c, art. 25 ust. 1–2.
29. **Synchronizacja lub chmura to powierzenie przetwarzania.** Wymaga umowy z art. 28 RODO. Usługa nie może utrudniać dostępu do dokumentacji. Musi być możliwy zwrot danych przy zakończeniu usługi. Dostawca nie ma dostępu do treści w postaci jawnej (R: szyfrowanie po stronie klienta). Podstawa: art. 24 ust. 5–7 UPP; RODO art. 28 i 32.
30. **Zamknięcie praktyki lub śmierć lekarza.** Aplikacja umożliwia pełny eksport i przekazanie dokumentacji do CeZ (SIM) oraz poinformowanie pacjentów. Sposób techniczny jest **niepotwierdzony** (pkt 8). Podstawa: art. 30a ust. 1, 8–9 UPP (od 1.07.2026).

### D. P1, SIM, ZM i EDM

31. **Każda wizyta, także prywatna, jest zdarzeniem medycznym.** Usługodawca raportuje ją do SIM w ciągu 2 dni od zakończenia. E-recepta i e-skierowanie trafiają do P1 w czasie rzeczywistym. Jeśli aplikacja tego nie robi, właściciel musi to robić innym narzędziem. Aplikacja nie może sugerować, że obowiązek jest spełniony. Aplikacja może przygotować dane do ZM (R). Podstawa: art. 11 ust. 3–5 SIOZ; § 6 ust. 1 rozporządzenia o ZM; FAQ CeZ, pytania 10, 11 i 27.
32. **Integracja z P1 w przyszłości.** Wymaga certyfikatów CeZ do uwierzytelniania systemu i danych (art. 2 pkt 3–3a SIOZ) oraz formatów i standardów z BIP MZ. Korekta EDM to nowa wersja RPLC albo dokument anulowania. Korekta ZM to aktualizacja z nowym identyfikatorem EDM. Podstawa: art. 11 ust. 1a–1b SIOZ; § 7 rozporządzenia o ZM; PIK 1.3.2; FAQ CeZ, pytanie 48.
33. **Asystent lub upoważniona osoba.** Jeśli aplikacja ma wielu użytkowników, rozróżnia role i zapisuje identyfikator upoważnienia z RAM. Upoważnienie trwa najwyżej 12 miesięcy i można je cofnąć. Podstawa: art. 41a ustawy o zawodach lekarza (od 1.07.2026); § 10 pkt 3 lit. d; art. 24 ust. 2 pkt 2 UPP.

### E. Program lekowy (SMPT)

34. **Dane monitorowania programu mają być w dokumentacji medycznej pacjenta.** Dla B.19 co 6 miesięcy (±7 dni):
    - wysokość lub długość z centylem i SDS;
    - masa ciała, tempo wzrastania w cm/rok i BMI;
    - IGF-I i IGFBP-3 z proporcją oraz **normą laboratorium**;
    - działania niepożądane.

    Dla B.20 nie rzadziej niż co 3 miesiące. Aplikacja może przypominać o terminach i zestawiać dane do ręcznego przeniesienia do SMPT (R). **Nie zastępuje SMPT** i nie twierdzi, że dane zostały przekazane do NFZ. Podstawa: opisy programów B.19, B.20, B.38, B.41, B.42, B.64, punkt „Monitorowanie programu”; art. 188c u.ś.
35. **Obliczenia centyli, SDS i tempa wzrastania na potrzeby SMPT to funkcje kliniczne.** Obowiązuje § 3 AGENTS.md: źródło norm jako dane, test na funkcji produkcyjnej, akceptacja właściciela. Wynik zawiera nazwę populacji referencyjnej. Podstawa: AGENTS.md § 3 oraz wymóg B.19 „z określeniem centyla i SDS”.
36. **Właściciel dokumentacji programu lekowego.** Program realizuje świadczeniodawca z umową z NFZ. Jeśli lekarz prowadzi program w cudzym podmiocie, oficjalną dokumentacją jest dokumentacja tego podmiotu. Zapis w Vildzie nie może być traktowany jako jej zamiennik (pkt 8). Podstawa: § 51 ust. 2 Rozporządzenia; § 1 ust. 3.

---

## 8. Kwestie niejasne: do decyzji prawnika lub właściciela

1. **Forma działalności gabinetu.** Praktyka zawodowa (rozdział 3, § 51–53) czy podmiot leczniczy ambulatoryjny (§ 36–38)? Od tego zależy lista dokumentów zewnętrznych, np. czy dotyczy gabinetu „informacja dla lekarza kierującego” (§ 2 ust. 4 pkt 6, powiązana z art. 137 ust. 2 u.ś., czyli z umową z NFZ), oraz oznaczenie podmiotu (kod resortowy „jeżeli dotyczy”, § 10 pkt 1).
2. **Status danych programu lekowego i wizyt prowadzonych w innym podmiocie.** Jeśli program GH prowadzi poradnia szpitalna z umową z NFZ, to:
   - kto jest administratorem danych wprowadzanych do Vildy;
   - czy zapis w Vildzie to „dokumentacja medyczna”, notatka robocza czy kopia, przy zakazie dublowania z § 1 ust. 3;
   - czy wymagana jest umowa powierzenia lub upoważnienie od tego podmiotu.

   To **najważniejsza kwestia prawna** przed rozwijaniem modułu programu lekowego.
3. **„Wewnętrzny mechanizm systemu” jako podpis (§ 4 ust. 4).** Przepisy go nie definiują. Czy wystarczy lokalne uwierzytelnienie, np. Touch ID lub hasło do sejfu, z kryptograficznym powiązaniem treści? Jaką wartość dowodową ma to w sporze?
4. **Kiedy wpis staje się „wpisem” i jak długo można edytować szkic.** Przepisy nie przewidują „okna edycji” ani „zamknięcia” wpisu. Do decyzji:
   - automatyczne zablokowanie po podpisie lub po określonym czasie;
   - czy prowadzić historię szkicu sprzed podpisu.
5. **Czy przyczyna korekty jest obowiązkowa w postaci elektronicznej.** Wprost wymaga jej tylko § 4 ust. 6 dla papieru. Rekomendacja: wymagać zawsze.
6. **Wpis u niewłaściwego pacjenta.** Jak pogodzić zakaz usuwania z ochroną danych osoby trzeciej w dokumentacji pacjenta A? Na przykład: unieważnienie z ukryciem treści przed udostępnieniem, z zachowaniem w archiwum.
7. **Retencja 22 lat dla „dzieci do ukończenia 2. roku życia” (art. 29 ust. 1 pkt 4).** Od kiedy liczyć termin? Czy dotyczy całej historii dziecka prowadzonej od niemowlęctwa?
8. **Przekazanie dokumentacji elektronicznej do SIM przy zamknięciu praktyki (art. 30a ust. 9, od 1.07.2026).** Mechanizmu, formatu i trybu dla lokalnej, zaszyfrowanej bazy nie ustalono. Do ustalenia także dostęp do danych po śmierci lekarza, gdy klucz zna tylko on.
9. **Raportowanie ZM.** Przez jakie narzędzie właściciel raportuje dziś wizyty, np. gabinet.gov.pl albo inny system? Funkcji ZM w gabinet.gov.pl nie potwierdzono. Czy Vilda ma kiedyś przejąć ten obowiązek, co oznacza certyfikaty CeZ i integrację z P1?
10. **Aktualna wersja standardów.** Formaty i standardy wymiany z BIP MZ (art. 11 ust. 1a–1b SIOZ), wersja PIK nowsza niż 1.3.2.1 oraz dokument CeZ „Minimalne wymagania techniczne i funkcjonalne dla Systemów Usługodawców V2.0” — **niezweryfikowane**.
11. **EHDS.** Czy Vilda będzie „systemem EDM” (definicja: art. 2 ust. 2 lit. k EHDS) jako system rozwijany wewnętrznie przez świadczeniodawcę (motyw 44)? Byłoby tak, gdyby przetwarzała kategorie priorytetowe, np. wyniki badań laboratoryjnych (lit. e) albo wypisy. Od tego zależą terminy z 2029 i 2031 r., deklaracja zgodności i komponent logowania.
12. **RODO organizacyjnie.** Rejestr czynności przetwarzania (wymagany, art. 30 ust. 5), DPIA (motyw 91 — prawdopodobnie nieobowiązkowa), IOD (prawdopodobnie nieobowiązkowy) oraz przystąpienie do kodeksu postępowania dla małych placówek. Treści kodeksów nie zweryfikowano.
13. **Cyberbezpieczeństwo (KSC/NIS2).** Nowelizacja ustawy o krajowym systemie cyberbezpieczeństwa (Dz.U. 2026 poz. 252) zmienia też SIOZ. Czy pojedyncza praktyka podlega KSC, **nie analizowano**.
14. **Dostęp małoletniego pacjenta do dokumentacji** (np. powyżej 16 lat) i rola przedstawiciela ustawowego przy udostępnianiu. Nie analizowano szczegółowo, a ma znaczenie dla funkcji udostępniania.
15. **SMPT.** Czy SMPT przeniesiono do gabinet.gov.pl i czy powstało API (niepotwierdzone)? Czy dane w aplikacji muszą być identyczne z danymi wysłanymi do SMPT? Jak dokumentować różnice, np. późniejszą korektę pomiaru?

---

## 9. Źródła

Akty prawne (oficjalne API ELI Sejmu, PDF Dziennika Ustaw):
- Rozporządzenie MZ, tekst jednolity: https://api.sejm.gov.pl/eli/acts/DU/2026/1391/text.pdf
- Zmiana od 1.12.2026: https://api.sejm.gov.pl/eli/acts/DU/2026/1573/text.pdf
- Zmiany z lat 2023–2026: https://api.sejm.gov.pl/eli/acts/DU/2023/1486/text.pdf , https://api.sejm.gov.pl/eli/acts/DU/2024/252/text.pdf , https://api.sejm.gov.pl/eli/acts/DU/2025/931/text.pdf , https://api.sejm.gov.pl/eli/acts/DU/2025/1853/text.pdf , https://api.sejm.gov.pl/eli/acts/DU/2026/758/text.pdf , https://api.sejm.gov.pl/eli/acts/DU/2026/876/text.pdf
- Metadane i historia zmian: https://api.sejm.gov.pl/eli/acts/DU/2020/666
- UPP: https://api.sejm.gov.pl/eli/acts/DU/2024/581/text.pdf
- Ustawa e-zdrowie (zmiany UPP, SIOZ, u.z.l.): https://api.sejm.gov.pl/eli/acts/DU/2026/791/text.pdf
- Dz.U. 2026 poz. 26: https://api.sejm.gov.pl/eli/acts/DU/2026/26/text.pdf
- SIOZ: https://api.sejm.gov.pl/eli/acts/DU/2026/1304/text.pdf
- Rodzaje EDM: https://api.sejm.gov.pl/eli/acts/DU/2026/1059/text.pdf
- Zdarzenia medyczne: https://api.sejm.gov.pl/eli/acts/DU/2025/866/text.pdf
- Ustawa o świadczeniach: https://api.sejm.gov.pl/eli/acts/DU/2025/1461/text.pdf
- Ustawa o zawodach lekarza i lekarza dentysty: https://api.sejm.gov.pl/eli/acts/DU/2026/37/text.pdf
- Kodeks karny: https://api.sejm.gov.pl/eli/acts/DU/2026/1342/text.pdf
- Zmiany SIOZ od 2027 r. (nie dotyczą EDM): https://api.sejm.gov.pl/eli/acts/DU/2025/1705/text.pdf , https://api.sejm.gov.pl/eli/acts/DU/2026/1607/text.pdf

Akty UE:
- RODO: https://eur-lex.europa.eu/legal-content/PL/TXT/?uri=CELEX:32016R0679
- EHDS: https://eur-lex.europa.eu/legal-content/PL/TXT/?uri=CELEX:32025R0327

CeZ, MZ, NFZ, NIL:
- FAQ CeZ (2022-03): https://www.cez.gov.pl/sites/default/files/paragraph.attachments.field_attachments/2022-03/faq_najczesciej_zadawne_pytania_6213708925bb4.pdf
- Instrukcja PIK HL7 CDA 1.3.2: https://www.cez.gov.pl/HL7POL-1.3.2/plcda-html-1.3.2/files/Instrukcja%20stosowania%20PIK%20HL7%20CDA_20200630_v_1.3.2.pdf
- CeZ, Historia Choroby oraz Historia Zdrowia i Choroby (PIK 1.3.2.1): https://ezdrowie.gov.pl/downloadFile/5348
- CeZ, podwykonawstwo ZM i EDM: https://ezdrowie.gov.pl/portal/artykul/przekazywanie-danych-zm-oraz-indeksow-edm-do-sim-w-przypadku-podwykonawstwa-aktualizacja
- Polityka prywatności pacjent.gov.pl (sprostowanie): https://pacjent.gov.pl/polityka-prywatnosci
- Obwieszczenie refundacyjne na 1.10.2026 i programy lekowe: https://www.gov.pl/web/zdrowie/obwieszczenie-ministra-zdrowia-z-dnia-16-wrzesnia-2026-r-w-sprawie-wykazu-refundowanych-lekow-srodkow-spozywczych-specjalnego-przeznaczenia-zywieniowego-oraz-wyrobow-medycznych-na-1-pazdziernika-2026-r ; archiwum programów: https://www.gov.pl/attachment/90e9d77e-cc4a-4fc2-bc65-3ccb29581260
- NFZ, protokoły Zespołu Koordynacyjnego ds. Stosowania Hormonu Wzrostu: https://nfz.gov.pl/download/gfx/nfz/pl/defaultaktualnosci/367/220/1/protokol_iii_2023_r.pdf , https://nfz.gov.pl/download/gfx/nfz/pl/defaultaktualnosci/367/220/1/protokol_i_2024_r.pdf
- NIL, zdarzenia medyczne: https://nil.org.pl/dla-lekarzy/edm/5451-zdarzenia-medyczne-definicja-przepisy-obowiazki

Niedostępne w trakcie pracy, treść niezweryfikowana:
- UODO, kodeksy postępowania: https://bip.uodo.gov.pl/pl/file/4164 , https://bip.uodo.gov.pl/pl/file/4522
- CeZ ISUS, „Minimalne wymagania techniczne i funkcjonalne dla Systemów Usługodawców V2.0”: https://isus.ezdrowie.gov.pl/docs/
