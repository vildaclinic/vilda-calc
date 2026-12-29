# Jak prowadzimy projekt na GitHubie

Ten dokument opisuje prosty, powtarzalny proces dla właściciela projektu. Kod aplikacji nie zmienia się przez samo utworzenie Issue lub pull requestu.

## Jednorazowe ustawienie repozytorium

Aktywny projekt znajduje się na `audyt`, ale GitHub nadal wskazuje historyczne `main` jako gałąź domyślną. Po zachowaniu `main` jako jednoznacznej gałęzi lub referencji archiwalnej należy ustawić `audyt` jako default branch.

Ta zmiana jest konieczna, aby:

- `README.md` i `SECURITY.md` były widoczne jako główne dokumenty;
- formularze Issues i szablon PR pojawiały się automatycznie;
- Dependabot działał na aktualnym kodzie;
- tygodniowy harmonogram CodeQL uruchamiał się z właściwej gałęzi.

Po zmianie default branch trzeba potwierdzić ochronę `audyt`. Realizuje ją **zestaw reguł** (ruleset) w Settings → Rules → Rulesets, a nie klasyczna ochrona gałęzi w Settings → Branches — to dwa różne mechanizmy i mylenie ich kosztowało cykl przy operacji z 2026-09-10:

- cel: gałąź `audyt` (Target branches → Include by pattern);
- `Require a pull request before merging`, wymagane akceptacje: 0 (właściciel pracuje sam);
- `Require status checks to pass`, dokładnie dwie kontrole:
  - `Lint, składnia i testy jednostkowe`;
  - `Testy przeglądarkowe i PWA`;
- `Block force pushes` i `Restrict deletions`;
- pusta lista obejść (Bypass list) albo świadome ograniczenie administratora;
- Enforcement status: `Active`.

Nazwy wymaganych kontroli muszą **dokładnie** odpowiadać nazwom jobów w `ci.yml`. Literówka nie daje żadnego komunikatu — po prostu żaden pull request nigdy nie stanie się scalalny.

**Jak zdjąć ochronę na czas operacji wymagającej force push.** Na stronie samego zestawu reguł przestaw `Enforcement status` na `Disabled`, wykonaj operację, wróć do `Active`. Adres, który GitHub podaje w komunikacie błędu (`/rules?ref=…`), prowadzi do listy **tylko do odczytu** — nie ma tam żadnego przełącznika, więc łatwo stamtąd omyłkowo skasować cały zestaw zamiast go wyłączyć.

CodeQL należy najpierw uruchomić i przejrzeć jako baseline. Nie ustawiaj go od razu jako wymaganego testu, dopóki zastane alerty nie zostaną sklasyfikowane.

## Zwykła zmiana

```mermaid
flowchart LR
    A["Issue lub ustalony zakres"] --> B["Gałąź agent/…"]
    B --> C["Draft PR do audyt"]
    C --> D["CI i przegląd"]
    D --> E["Squash and merge"]
```

1. Opisz problem lub zakres.
2. Zmiana powstaje na osobnej gałęzi `agent/...`.
3. Agent otwiera draft PR do `audyt` z oznaczeniem `NIE SCALAĆ` w tytule. Dopóki właściciel widzi ten napis, czeka ze scaleniem.
4. GitHub uruchamia testy; czerwony wynik wymaga diagnozy.
5. Przy zmianie klinicznej właściciel sprawdza źródło i przypadki regresyjne.
6. Gdy końcowy commit przeszedł kontrole i wszystkie warunki scalenia są spełnione, agent usuwa `NIE SCALAĆ` z tytułu i informuje właściciela. Warunki (polecenie właściciela z 2026-12-09, pełny opis w `AGENTS.md`, rozdz. 1): wszystko, co wymagało decyzji właściciela, jest przyjęte i zapisane; wszystkie kontrole CI na końcowym commicie są zakończone i zielone; brak konfliktu z `audyt`; opis PR odpowiada końcowemu commitowi. Agent robi to sam, bez pytania, razem ze zmianą szkicu na gotowy do przeglądu. Dopóki napis jest w tytule, agent nie nazywa PR gotowym. Właściciel decyduje o `Squash and merge`. Jeśli przed scaleniem potrzebne są kolejne poprawki, agent przywraca oznaczenie przed wypchnięciem zmian.
7. Sprawdź wynik GitHub Pages. W obecnej konfiguracji commit na `audyt` może uruchomić deployment, dlatego scalenie należy traktować jako potencjalną publikację. Docelowo produkcja powinna wymagać osobnego, ręcznego zatwierdzenia.

## Nowa strona główna

Właściciel zatwierdził 2026-11-15 osobny tor wdrożenia uzgodnionej makiety: raty
trafiały przez PR-y do gałęzi integracyjnej `agent/nowa-strona-glowna`, a sprawdzony
etap był publikowany jako podgląd pod osobnym adresem.

Decyzja właściciela z 2026-11-28: podgląd jest odebrany, a kod wchodzi do `audyt`
w dwóch PR-ach.

| PR | Zakres | Zwykłe wejście do aplikacji |
|---|---|---|
| 1 | cała integracja w `audyt`, przełączniki wyłączone | dotychczasowy widok; zmiany działające bez przełączników wchodzą do produkcji |
| 2 | włączenie nowego interfejsu | nowy widok; wymaga odbioru właściciela |

Nowy interfejs uruchamiają dwa przełączniki: `window.__VILDA_HOME_WORKSPACE_PREVIEW__ === true`
i `window.__VILDA_HOME_GABINET_PREVIEW__ === true`. W PR 2 pierwszy skrypt
w każdym z 22 dokumentów ustala wspólny tryb przed załadowaniem aplikacji.
Przy pierwszym wejściu odblokowane konto PRO udostępnia Gabinet. Gość i konto
podstawowe korzystają z dotychczasowego kalkulatora. Zainstalowana aplikacja
używa wersji zaakceptowanej przez baner aktualizacji. Ramka zachowuje tryb
otwartej powłoki.

Kolejność ma powód. Zainstalowane aplikacje aktualizują się w różnym czasie, a nowy
tryb zapisuje rekordy, które synchronizują się między urządzeniami (kartoteka,
dokumenty wizyty, kosz wizyt). Po PR 1 każde zaktualizowane urządzenie ma ten sam
kod sejfu, zanim którekolwiek zacznie takie rekordy zapisywać. Wycofanie PR 2
przywraca dotychczasowy widok i zostawia kod odczytujący zapisane już dane.

PR 2 jawnie włącza docelowy interfejs w zwykłym wejściu aplikacji i sprawdza ten
wariant bez demonstracyjnego bootstrapu. Eksporter, fikcyjne konto i blokada usług
pozostają wyłącznie narzędziami podglądu. Usunięcie przełączników, dotychczasowego
widoku i narzędzi podglądu to osobna, późniejsza praca porządkowa.

Od scalenia PR 1 prace nad nową stroną główną wychodzą z `audyt` i celują w `audyt`
jak każda inna zmiana („Zwykła zmiana”, „Kilka wątków naraz”). `agent/nowa-strona-glowna`
nie przyjmuje nowych rat.

### Gałąź wydania (PR 1)

Gałąź integracyjna liczyła wersje względem samej siebie, więc nie da się jej scalić
wprost. Gałąź wydania powstaje z integracji i przelicza wszystko względem `audyt`:

```bash
git fetch origin audyt agent/nowa-strona-glowna
git checkout -B <gałąź-wydania> origin/agent/nowa-strona-glowna
git merge origin/audyt
npm run podbij-wersje                 # względem origin/audyt; piny w testach „Do decyzji” ręcznie
git show origin/audyt:runtime/visit-ui-precache/manifest.json > runtime/visit-ui-precache/manifest.json
# usuń runtime/visit-ui-precache/precache-*.json, których nie ma w origin/audyt
node tools/build-visit-ui-precache.mjs --write
node tools/build-visit-ui-precache.mjs
node tools/clinical-audit-auth-delta.mjs --write   # numery ?v= wewnątrz vilda_auth_ui.js
npm run podbij-wersje -- --sprawdz
npm test
```

Pakiet wizyt zaczyna od manifestu z `audyt`, bo archiwa z okresu integracji były
publikowane tylko pod adresem podglądu, czyli pod innym originem. Żaden produkcyjny
service worker ich nie zna. `historicalPacks` zawiera więc archiwa opublikowane
w produkcji, a bieżące archiwum powstaje z treści po przeliczeniu wersji. Archiwa
podglądu (116 plików, 137 MB) zostają w historii gałęzi integracyjnej. Wpisy precache
plików znanych z `audyt` skrypt sprowadza do stanu „baza + 1”; wpisy nowych plików
zostają, jak na integracji — instalacja pobiera tylko wersję bieżącą. Skrypt zgłasza
piny tylko tych plików, którym nadał nowy numer. Pin pliku, który wrócił do numeru
z bazy (treść jak w `audyt`), trzeba znaleźć samemu: szukaj w `tests/` starego `?v=`
każdego pliku z raportu „treść jak w bazie; było N”.

PR 1 i jego ręczne przebiegi CI używają bazy `audyt`. Na aktualnym SHA przeprowadzamy
pełną walidację (`pelny_e2e`, „Zakres i czas CI”), w tym aktualizację z opublikowanej
wersji i ponowne uruchomienie bez sieci. PR 1 scalamy przez **Create a merge commit**:
zachowuje to historię rat i pozwala prześledzić każdą zmianę do jej PR-a.
Jeżeli `audyt` zmieni się przed scaleniem, obowiązuje zwykła procedura z „Kilka wątków
naraz”, a po `npm run podbij-wersje` ponownie odtwarzamy pakiet wizyt.

### Okres integracji (2026-11-15 – 2026-11-28)

```text
audyt → agent/nowa-strona-glowna → gałąź raty → PR do agent/nowa-strona-glowna
                                      ↓ po testach i scaleniu
                              osobny adres podglądu
```

Raty wychodziły z najnowszej integracji i liczyły wersje względem niej
(`npm run podbij-wersje -- --baza=origin/agent/nowa-strona-glowna`). Zmiany z `audyt`
włączano do integracji PR-ami synchronizującymi, scalanymi przez **Create a merge
commit**, bez rebase i force push. Zachowało to `audyt` jako przodka integracji
i pozwala zweryfikować pin opublikowanej historii precache
(`tests/fixtures/home-published-precache-history.json`).

CI, Wygląd i CodeQL obsługują PR-y do obu gałęzi. Kontrola PR-a używa `HEAD^1`, czyli
dokładnej gałęzi docelowej w commicie scalenia przygotowanym przez GitHub. Ręczne
uruchomienie **Kontroli jakości** przyjmuje `baza_pr` z domyślną wartością `audyt`. Sam plik workflow nie ustanawia ochrony gałęzi — jej stan
w ustawieniach GitHuba trzeba sprawdzić osobno.

Podgląd ma inny **origin**, a nie tylko inny katalog `vildaclinic.github.io`.
Nie współdzieli lokalnego sejfu ani cache z aplikacją. Używa wyłącznie danych
fikcyjnych i nie łączy się z produkcyjną synchronizacją ani obszarem klinicznym.
Publikujemy sprawdzony etap podglądu i podajemy odpowiadający mu commit.
Automatyczna publikacja z GitHuba wymaga osobnego skonfigurowanego workflow;
samo utworzenie gałęzi ani zielone CI nie aktualizuje adresu podglądu.

## Jak czytać wynik PR

| Stan | Znaczenie | Działanie |
|---|---|---|
| Żółty / oczekuje | Test nadal trwa | Poczekaj na zakończenie |
| Zielony | Sprawdzone kontrakty przeszły | Przejrzyj zakres i wpływ kliniczny |
| Czerwony | Test albo skan wykrył problem | Nie scalaj; przeanalizuj log i przyczynę |
| Pominięty | Warunek workflow nie został spełniony | Sprawdź, czy test rzeczywiście nie dotyczy |

Zielone CI nie zatwierdza medycznie wzoru. Potwierdza jedynie to, co test został zaprojektowany sprawdzić.

## Akceptacja zmian wyglądu

Kontrola **Wygląd** uruchamia kod PR-a z dostępem do repozytorium tylko do odczytu. Jeśli zmiana obrazu jest zamierzona, obejrzyj artefakt `zrzuty-wygladu-roznice` w podsumowaniu zakończonego przebiegu. Zestaw wzorców z Linuksa do pobrania ma nazwę `wzorce-<run>-<próba>-<SHA>`. Różnica obrazu pozostawia czerwone porównanie do czasu zatwierdzenia wzorców.

1. W PR-ze z gałęzi tego repozytorium skopiuj pełny SHA ostatniego commita z zakładki **Commits**. W **Actions → Odśwież wzorce wyglądu → Run workflow** wybierz gałąź **audyt**, podaj numer PR-a i sprawdzony SHA.
2. Workflow zapisze zmienione obrazy w gałęzi tego PR-a po sprawdzeniu pochodzenia przebiegu i aktualnego SHA. Gdy w międzyczasie przybędzie commit, obejrzyj jego porównanie i podaj jego SHA. Przy zmianie samego workflow porównującego obrazy można pobrać wzorce i dodać je do własnego PR-a ręcznie.
3. Po commicie bota sprawdź zakładkę **Checks**. Jeśli kontrole się nie pojawiły, zamknij i ponownie otwórz PR w GitHubie albo wypchnij własny commit na jego gałąź. GitHub wtedy sprawdzi aktualną wersję PR-a.

W PR-ze z forka autor pobiera ten sam artefakt i zapisuje obrazy w `tests/visual/wzorce/` na swojej gałęzi. Artefakty są dostępne przez 14 dni.

## Zakres i czas CI

Przed scaleniem Chromium uruchamia podstawowe scenariusze
aplikacji, obliczeń klinicznych, zapisu, kopii, synchronizacji i PWA oraz wszystkie
pliki `tests/e2e/*.spec.mjs` dodane lub zmienione w PR-ze. Stała lista jest w
`tests/support/odlamki-e2e.mjs`. Selekcja porównuje testowane drzewo z pierwszym
rodzicem commita scalenia (`HEAD^1`). Przy ręcznym uruchomieniu CI na gałęzi PR-a wybór `baza_pr` wskazuje aktualną gałąź docelową.
Lista podstawowa obejmuje również Szybką ścieżkę, korektę historycznej wizyty i kosz wizyt.

Do zestawu dochodzą scenariusze zależne od plików zmienionych w PR-ze; ich reguły są
w tym samym pliku. Siatka kalkulatora GH idzie, gdy PR zmienia plik jej strony testowej,
`docpro.html`, pomocnik albo wzorzec siatki (P-GH-DO-KARTY, etap 2). Otyłość ma trzy
reguły (P-OTYLOSC-DO-KARTY, etap 0). Siatka „Zaleceń” i dwie siatki monitora idą, gdy PR
zmienia plik, który liczy albo rozstrzyga ich wynik (lista `PLIKI` w pomocniku siatki),
`docpro.html`, pomocnik albo wzorzec. Dla siatki „Zaleceń” to skrypty jej strony
minimalnej; od innych skryptów `docpro.html` zależy tylko jej test porównania z pełną
stroną. Siatki monitora działają na pełnym `docpro.html`, a ich lista obejmuje monitor
i moduły, z których korzysta, formularz (`app.js`), sejf (`vilda_vault.js`) i odtworzenie
zapisu (`vilda_data_import_export.js`, `custom-fixes.js`). Błąd strony z każdego innego
skryptu `docpro.html` (ok. 220 plików) też czerwieni siatki monitora, ale takiego PR-a
reguła nie wybiera; wykrywa go nocna regresja albo pełna regresja przed scaleniem.
Wszystkie scenariusze otyłości — trzy siatki oraz wybrane scenariusze
monitora DocPro, „Zaleceń”, Karty otyłości z dziennikiem i skoku do monitora — idą, gdy
PR zmienia kod otyłości (`obesity_therapy_monitor.js`, `obesity_therapy.js`,
`obesity_response_criteria.js`, `vilda_cykle_leczenia.js`, tabela leków
`vilda_otylosc_leki_dane.js`, żółta linia karty `vilda_otylosc_karta_ui.js`, odbiornik skoku `vilda_skok_docpro.js`) albo `docpro.html`. W regułach otyłości `docpro.html` liczy się
tylko przy zmianie poza numerami `?v=` (zniknięcie albo pojawienie się `?v=` przy pliku
to też zmiana). Na commitach `audyt` od 2026-12-01
(pierwszy rodzic) siatki monitora szłyby w ok. 30% z nich, a cała grupa w ok. 10%. Reguły
otyłości pomijają `vilda_auth_ui.js` i `vilda_patient_treatment_ui.js`, bo zmieniają się
często, a scenariusz zmieniony razem z nimi i tak wchodzi do zestawu jako zmieniony plik.
To rozstrzygnięcie wykonawcy, a nie decyzja właściciela; czeka na jego przegląd, tak jak
pominięcie pozostałych skryptów `docpro.html` w regule siatek monitora. Skutek:
PR, który zmienia tylko `vilda_auth_ui.js`, nie uruchomi siatki monitora w trybie
dziennika, choć jej wynik od tego pliku zależy. Nowy spec z „otylo” albo „obesity”
w nazwie trzeba dopisać do `SCENARIUSZE_OTYLOSCI` albo do listy wyłączeń z powodem
(`POZA_REGULA` w `tests/unit/odlamki-e2e.test.mjs`); pilnuje tego test jednostkowy, który
czerwienieje także po usunięciu albo zmianie nazwy pliku z tej listy. Zmiana
`vilda_patient_record_history.js` uruchamia scenariusze migracji zapisu offline. Reguły nie zastępują pełnej regresji
przed scaleniem. Wybór porównuje commity, nie pliki niezatwierdzone. Po commicie
liczbę plików i szacunek odłamków pokazuje
`node tests/scripts/odlamki-e2e.mjs --plan=3 --baza=origin/audyt`, a listę plików odłamka
`--odlamek=<k>/3 --zapisz=<plik> --baza=origin/audyt`.

CI dobiera 3, 6 albo 12 runnerów Chromium do oszacowanego czasu wybranych testów.
Przy tym obliczeniu uwzględnia czas pojedynczego długiego pliku i cztery równoległe procesy na runnerze.

Chromium i WebKit działają w oficjalnym obrazie Microsoft Playwright z gotowymi
przeglądarkami, bibliotekami i czcionkami. Obraz w `.github/workflows/ci.yml`
jest przypięty do wersji z `package-lock.json` i skrótu SHA-256 z rejestru MCR.
Przy aktualizacji Playwright sprawdź wersję i skrót obrazu. Po `npm ci` oba
zadania porównują wersję obrazu z wersją zainstalowanego pakietu.

Status `Testy przeglądarkowe i PWA` czeka również na dwa równoległe zadania Safari/WebKit. Sprawdzają one geometrię wykresów na komputerze i telefonie, podgląd nowego ekranu
głównego oraz zmienione testy należące do projektu WebKit.
Status `Lint, składnia i testy jednostkowe` czeka na cztery części Vitest oraz
kontrole polityki repozytorium, lint, składnię, dostęp PRO i wersje zasobów.

Pełna regresja Chromium na dwunastu runnerach jest uruchamiana codziennie na
`audyt` o 02:17 UTC. Można ją też wywołać w **Actions → Kontrola jakości → Run
workflow**. Na `audyt` uruchamia się automatycznie w tym trybie. Na gałęzi PR-a
zaznacz `pelny_e2e`, aby sprawdzić pełną regresję Chromium i WebKit przed scaleniem.
GitHub uruchamia harmonogram na gałęzi domyślnej. Pełny przebieg integracji
można zlecić ręcznie, wybierając jej gałąź.

W obu trybach Chromium podział wykorzystuje czasy z `tests/fixtures/czasy-e2e.json`,
a każda lista jest sprawdzana przez `playwright test --list`. Siatki zamrażające
(`PLIKI_CIEZKIE` w `tests/support/odlamki-e2e.mjs`: siatka GH i trzy siatki otyłości)
otwierają po 4 konteksty przeglądarki naraz i obciążają do 4 rdzeni runnera. Planer
zachowawczo liczy je tak, jakby zajmowały wszystkie workery odłamka, rozkłada je po odłamkach
równo i potem ich nie przenosi. Model zawyża przez to czas odłamka z kilkoma siatkami, ale
nie stawia ich obok siebie ani obok najdłuższych plików. Bez tej reguły w PR #1295 trzy
siatki trafiły do jednego odłamku razem z `home-gabinet-overview`. Odłamek trwał 19,2 min,
a sam ten plik bez siatek obok trwa na CI ok. 12 min. Historyczny punkt
odniesienia to 40 min w [CI PR #1015](https://github.com/vildaclinic/vilda-calc/actions/runs/44931200133).

## Kilka wątków naraz

Kilka wątków (sesji agentów) może pracować równolegle. Ich PR-y wchodzą jednak do `audyt` **po kolei**, bo prawie każdy zmienia te same linie:

- `SW_VERSION` w `service-worker-kalorii.js`;
- `?v=` zmienionych plików na stronach, w skryptach wstrzykujących (`vilda_chrome.js`, `vilda_session_bridge.js`…) i w `EXPECTED_BROWSER_SCRIPTS` (`vilda_smoke_tests.js`);
- wpisy precache w tablicach service workera;
- pin SW w `tests/unit/klirens-ui-model.test.mjs`;
- `tests/fixtures/wersje-zasobow.json`.

Dwa wątki biorą ten sam „następny numer”. Po scaleniu pierwszego PR drugi jest nieaktualny, nawet jeżeli GitHub nie pokazuje konfliktu.

### Zasady dla właściciela

1. **Jeden obszar — jeden wątek.** Równolegle idą prace w różnych modułach. Dwie raty tego samego tematu (np. P-DIETA w `vilda_diet_recommendations.js`) prowadź po kolei.
2. **Scalaj jeden PR naraz.** Po każdym scaleniu pozostałe otwarte PR-y trzeba zaktualizować — także te bez konfliktu. Przycisk „Update branch” na GitHubie scala `audyt`, ale wersji nie przelicza. Jeżeli po nim krok CI „Sprawdź wersje względem gałęzi docelowej” jest czerwony, wklej wątkowi polecenie niżej.
3. **Wersje na końcu.** Wątek nadaje numery skryptem `npm run podbij-wersje` jako ostatni krok, po scaleniu najnowszego `audyt`.

Wątek, który obserwuje swój PR, dostaje powiadomienie o konflikcie i aktualizuje się sam. W pozostałych przypadkach wklej mu:

> `audyt` się zmienił. Pobierz swoją gałąź z GitHuba (`git pull --no-rebase` — mogła dostać „Update branch”), scal `origin/audyt` do swojej gałęzi (`git merge`, bez rebase), rozwiąż konflikty według `docs/GITHUB_WORKFLOW.md` → „Kilka wątków naraz”, uruchom `npm run podbij-wersje` i `npm test`, zatwierdź (commit) i wypchnij.

### Procedura wątku po zmianie `audyt`

```bash
git pull --no-rebase            # gałąź PR-a mogła dostać na GitHubie „Update branch”
git fetch origin audyt
git merge origin/audyt          # na cudzej gałęzi: bez rebase i force-push
# konflikty — tabela niżej; rozwiązane pliki: git add
npm run podbij-wersje           # przelicza wersje względem origin/audyt i zapisuje
node tools/build-visit-ui-precache.mjs --write      # gdy zmienił się plik pakietu wizyt lub jego ?v=
node tools/clinical-audit-auth-delta.mjs --write    # gdy zmienił się vilda_auth_ui.js (także sam numer ?v= w nim)
npm test                        # plus reszta walidacji z AGENTS.md § 7
git add -A
git commit                      # kończy też scalanie, jeżeli było w toku
git push
```

Bez `git add` i `git commit` poprawki skryptu zostają tylko na dysku, a PR na GitHubie dalej ma zderzone numery. `npm test` przechodzi wtedy na zielono, bo wypchnięte drzewo jest wewnętrznie spójne. Zderzenie wykrywa dopiero krok CI „Sprawdź wersje względem gałęzi docelowej” (niżej). Przed scaleniem GitHub sprawdza wymagany status „Testy przeglądarkowe i PWA”.

| Konflikt w | Jak rozwiązać |
|---|---|
| `service-worker-kalorii.js`, linia `SW_VERSION` | dowolna strona |
| `service-worker-kalorii.js`, tablice precache | **suma obu stron** — zachowaj wpisy z `audyt` i z wątku. Wpisów bazy nie usuwaj. Zbędne wpisy wątku dla plików znanych z bazy skrypt usunie, brakujące dopisze; wpisy nowych plików i nowych stron wątku zostają tylko wtedy, gdy je zachowasz |
| strony HTML i skrypty, tokeny `?v=` | dowolna strona w liniach samych wersji; inne zmiany w tym samym fragmencie zachowaj z obu stron |
| `vilda_smoke_tests.js`, `EXPECTED_BROWSER_SCRIPTS` | dowolna strona |
| `tests/unit/klirens-ui-model.test.mjs`, pin `SW_VERSION` | dowolna strona |
| `tests/fixtures/wersje-zasobow.json` | dowolna strona — skrypt przepisze cały plik |
| `docs/clinical/ALGORITHMS.md` | zachowaj oba wpisy |
| `runtime/visit-ui-precache/manifest.json`, `VISIT_UI_PRECACHE_PACK` w service workerze | strona `audyt`; własne, jeszcze nieopublikowane archiwum `precache-*.json` wątku usuń. Po `npm run podbij-wersje`: `node tools/build-visit-ui-precache.mjs --write` (archiwum z `audyt` trafia do `historicalPacks`) |
| `tests/fixtures/current-auth-delta.json` | dowolna strona, potem `node tools/clinical-audit-auth-delta.mjs --write` (`docs/ZRODLA_ARTEFAKTOW.md`, „Łańcuch dowodowy `vilda_auth_ui.js`”) |

Numery z konfliktu nie mają znaczenia, bo skrypt liczy je od nowa. **Nie** rozwiązuj konfliktu w stanie wersji samym `node tests/scripts/wersje-zasobow.mjs --zapisz`. Utrwala on kolizję opisaną niżej.

### Dlaczego także bez konfliktu

To już się zdarzyło: #470 (`10b2985`, 2026-09-29) dopisał wpis precache, ale wyszedł pod `SW_VERSION` 1.1.102, który dziewięć minut wcześniej wydał #468 (`6f04ce3`). Oba wątki wpisały ten sam numer, więc git scalił to bez konfliktu. Skrypt dałby 1.1.103.

Symulacja na kodzie z 2026-09-30 (`audyt` `567597c`, otwarte #503 i #504):

- **#503 i #504 scalają się bez żadnego konfliktu**, a mimo to wynik jest zły. #504 podbija SW do 1.1.130, a #503 zmienia cztery pliki, ale SW nie podbija. Po obu scaleniach zmiany #503 wyszłyby pod wersją 1.1.130 z #504. `npm run podbij-wersje` na stanie po scaleniu daje 1.1.131.
- **Dwa wątki zmieniają ten sam plik** (`vilda_diet_recommendations.js`, oba podbijają do `?v=67`). Strony, precache i `SW_VERSION` scalają się bez konfliktu, bo obie strony wpisały to samo. Konflikt jest tylko w `wersje-zasobow.json`. Połączona treść obu zmian zostałaby pod `?v=67`, który klient z zainstalowaną aplikacją ma już w pamięci z treścią pierwszego wątku. Service worker nie odświeża wpisów z `?v=` (P-SW rata 1), więc druga zmiana nigdy by do niego nie dotarła. Skrypt nadaje `?v=68` i SW 1.1.132, a strażnicy wersji przechodzą.

2026-10-08 zdarzyło się to trzy razy jednego dnia. #591 wyszedł pod `SW_VERSION` 1.1.200 z #590. #594 i #595 wyszły pod 1.1.201 z #592. Od 2026-09-28 takich scaleń było siedem: #446, #470, #503, #560, #591, #594 i #595. W każdym ostatnim commitem PR-a było „Merge branch 'audyt'” z przycisku „Update branch”, a skrypt nie został po nim uruchomiony ponownie. Treść pod tym samym `?v=` nie rozjechała się w żadnym z nich (pilnuje tego `wersje-zasobow.json`). Zderzało się tylko `SW_VERSION`, czyli nazwa pamięci powłoki. Nowa wersja instalowała się wtedy w pamięć, z której korzystał działający SW, aż do następnego podbicia SW.

### Strażnik w CI

Job z krokiem **„Sprawdź wersje względem gałęzi docelowej”** musi przejść, aby zaliczyć status „Lint, składnia i testy jednostkowe”:

```bash
node tests/scripts/podbij-wersje.mjs --sprawdz --bez-sieci --baza="$BAZA"
```

Krok działa w dwóch sytuacjach:

- **Pull request.** `BAZA=HEAD^1`. `actions/checkout` pobiera commit scalenia PR-a z gałęzią docelową i rodzicami (`fetch-depth: 2`), więc `HEAD^1` jest dokładnie tą bazą, do której PR wejdzie: `audyt` lub integracją nowego interfejsu. Zestaw reguł wymaga aktualnej gałęzi przed scaleniem („Require branches to be up to date”, `strict_required_status_checks_policy`). Krok liczy więc względem aktualnej bazy, także po „Update branch”.
- **`workflow_dispatch` na gałęzi innej niż `audyt`.** `BAZA=origin/<baza_pr>`, domyślnie `origin/audyt`, checkout z pełną historią (`fetch-depth: 0`). Osoba uruchamiająca CI wybiera aktualną bazę PR-a. Gałąź musi zawierać najnowszą wybraną bazę, inaczej krok jest czerwony. Dozwolone bazy: `audyt` oraz `agent/nowa-strona-glowna`; porównanie gałęzi z nią samą jest odrzucane.

Na push do `audyt` i gałęzi integracyjnej krok jest pomijany; PR-y kontrolują wersje przed scaleniem.

Wynik kroku:

- **Kod 1:** wersje trzeba przeliczyć albo raport ma linię „BŁĄD:”.
  - Raport mówi, co skrypt by zmienił, np. `SW_VERSION: 1.1.201 → 1.1.202`. Naprawa: procedura wyżej (scal `audyt`, `npm run podbij-wersje`, `npm test`, `git add -A`, commit, push).
  - Każda linia „BŁĄD:” (np. usunięty historyczny wpis precache, append-only) ma osobną adnotację „Błąd wersji do ręcznej poprawki”. Skrypt bez jej poprawienia nic nie zapisze.
- **Kod 2:** skrypt nie policzył wersji, np. bez rodzica commita scalenia. Wtedy krok też jest czerwony, a nie po cichu zielony.
- **Pozycje „Do decyzji”** nie zmieniają wyniku kroku. Każda (poza listą pinów w testach) ma adnotację-ostrzeżenie „Wersje — do decyzji” w podsumowaniu PR-a, np. zmieniona treść pliku z nieliczbowym `?v=`, którą SW zostawiłby klientom w starej postaci.

Szkic PR-a, który zmienia zasoby, ma ten krok czerwony, dopóki wątek nie uruchomi skryptu. Zasada „wersje na końcu” zostaje, bo drugie uruchomienie skryptu po scaleniu `audyt` i tak liczy wszystko od nowa.

Odtworzenie na historii `audyt`: każdy z 121 commitów od wprowadzenia skryptu (#506) do `7a338be`, z jego własną wersją skryptu, z bazą = poprzedni commit `audyt`. Krok byłby czerwony dokładnie przy pięciu zderzeniach z tego okresu (#503, #560, #591, #594 i #595), a pozostałe 116 commitów przeszłoby bez fałszywego alarmu. Test: `tests/unit/podbij-wersje.test.mjs`, „P-WERSJE-CI”. Wycina polecenia kroku z joba `unit` w `ci.yml` i uruchamia je tak jak runner: w płytkim klonie commita scalenia (PR) albo w pełnym klonie gałęzi z `origin/audyt` (dispatch). Pilnuje też, by krok i checkout nie dostały kluczy, które wyłączyłyby kontrolę po cichu (`continue-on-error`, `if:` joba, `ref:`, `shell:`).

### Co robi `npm run podbij-wersje`

Porównuje treść plików z wybraną bazą (`origin/audyt` albo integracją).
Gdy repozytorium zawiera `tests/fixtures/home-published-precache-history.json`,
weryfikuje też przypięty commit opublikowanego `audyt` i SHA256 jego oryginalnego
service workera. Commit musi być przodkiem `HEAD` albo rzeczywistego `MERGE_HEAD`
oraz niezależnie `refs/remotes/origin/audyt`. Sam fakt, że adres został zapisany
w commicie gałęzi funkcjonalnej, nie jest dowodem publikacji.

Pin chroni historyczne adresy i dolną granicę nowych numerów; nie zastępuje
bazy porównania treści. Jest potrzebny, gdy integracja ma starszą bazę niż
włączony do niej opublikowany `audyt`. Zmianę pinu opieramy na rzeczywistym
commicie publikacji, nie na bieżącym SW ani dowolnym numerze z gałęzi.

- plik o treści innej niż w bazie dostaje `?v=` o jeden większe niż najwyższe `?v=` tego pliku w bazie i zweryfikowanej historii publikacji — na stronach i w tablicach SW, bo klient może już mieć ten klucz w pamięci;
- ten sam nowy klucz dostaje też plik bez zmiany własnej treści, gdy chroniona historia ma wyższą wersję niż aktywna baza. Natywny SW instaluje tylko najwyższy numer, więc powrót do niższego tokenu pozbawiłby stronę pliku offline. Gdy numer publikacji i bazy jest równy, a ich oryginalne bloby różne, skrypt również nadaje świeży klucz. Nie używa ponownie opublikowanego klucza do innej treści. Zmiana URI zależności podbija jej odbiorców, także w cyklach; raport nadal osobno pokazuje faktyczną zmianę treści względem wybranej bazy;
- wersję przepisuje na wszystkich stronach, w skryptach i w liście smoke; skrypt, który wstrzykuje plik z nowym `?v=`, zmienia przez to treść i też dostaje nowe `?v=`;
- dopisuje wpis precache zaraz po poprzedniej wersji pliku (także po ostatnim elemencie tablicy); zbędne wpisy dodane na tej gałęzi usuwa, także wpisy plików, których strony już nie ładują; ręcznie dopisany brakujący wpis bieżącej wersji zostawia (P-SW-LAB-PIN). Chroni większą liczność każdego URL z bazy i publikacji; brak chronionego wpisu jest błędem append-only;
- `SW_VERSION` ustawia na większą wersję z bazy i publikacji + 1, gdy zmienił się którykolwiek zasób z pamięci service workera (strona, plik z tablic albo sam SW), inaczej zostawia tę większą wersję;
- aktualizuje pin SW w `tests/unit/klirens-ui-model.test.mjs` i przepisuje `tests/fixtures/wersje-zasobow.json`.

Wynik nie zależy od numerów wpisanych wcześniej, a drugie uruchomienie niczego nie zmienia. Powód nadania nowego klucza z historii zależy od niezmiennych blobów Git i ich wersji, nie od ręcznie wpisanego tokenu w drzewie roboczym. Pliki ignorowane przez git (np. makiety `makieta_klirens_*.html`) nie są liczone.

Skrypt przerywa liczenie, gdy scalanie ma nierozwiązane pliki, gdy w plikach, które przepisuje albo porównuje z bazą, zostały znaczniki konfliktu, i w kopii z `core.autocrlf=true`. Odmawia zapisu, gdy gałąź nie zawiera bazy, gdy lokalne `origin/audyt` jest starsze niż na serwerze (`git ls-remote`) albo gdy zniknął chroniony wpis precache.

Weryfikacja pinu jest lokalna również z `--bez-sieci`: brak obiektu Git,
niezgodny SHA256 lub nieudowodnione pochodzenie kończą się błędem, bez zapasu
w postaci URL z bieżącej gałęzi. CI nadal zaczyna od `fetch-depth: 2`.
Przed `npm test` krok `prepare-published-precache-history.mjs` pobiera wyłącznie
brakujący przypięty commit lub referencję publikacji i w razie potrzeby pogłębia
historię w rundach o 2, 4, 8, 16, 32, 64, 128, 256, 512 i 1024 kroki. Każda z dwóch
historii ma osobny limit pogłębienia o 2046 kroków. Pobieranie kończy się od razu
po udowodnieniu pochodzenia. W dniu 2026-12-17 odległość od publikacji #1098
do `audyt` osiągnęła poprzedni limit 254 kroków po pierwszym rodzicu. Sprawdzanie
PR wymagało już dłuższej historii. Skrypt nie żąda pełnego klonu ani nie używa
`--unshallow`. Jedno pobranie przez `git fetch` ma limit 90 s, polecenia lokalne 20 s.
Brak dowodu po wyczerpaniu limitu zatrzymuje CI. Późniejszy krok wersji pozostaje
bez dostępu do sieci.

Poza zakresem skryptu (wypisuje je jako „Do decyzji”):

- nowy plik — trzeba mu nadać `?v=` i dopisać go do `CORE_SHELL_URLS` albo `OPTIONAL_ASSETS`;
- nowa strona — trzeba ją dopisać do `OPTIONAL_DOCUMENTS` albo uzasadnić pominięcie;
- wersje nieliczbowe (`edu-video-ui.css?v=20261003v4`) — ostrzega, gdy treść się zmieniła, a token nie;
- piny wersji plików w testach — wypisuje każdy token podbitego pliku od wersji z bazy wzwyż z numerem linii.

Opcje: `-- --sprawdz` (tylko raport; kod 1, gdy coś trzeba zmienić, jest błąd albo baza jest nieaktualna lub spoza historii gałęzi), `-- --baza=<ref>`, `-- --bez-sieci`. Na końcu raportu jest gotowa linia „Wersje: …; SW x → y” do opisu PR. Logika: `tests/support/podbij-wersje.mjs`; test: `tests/unit/podbij-wersje.test.mjs`.

### Otwarte decyzje właściciela

- **SW podbijany przy wydaniu, a nie w każdym PR.** Usunąłby ostatnią linię wspólną dla wszystkich PR-ów. Dziś jednak każdy commit na `audyt` może trafić na GitHub Pages, więc to zmiana modelu wdrożenia.
- **Merge queue na GitHubie.** Sama nie rozwiązuje konfliktów w tych samych liniach — PR z konfliktem wypada z kolejki. Razem z krokiem „Sprawdź wersje względem gałęzi docelowej” dawałaby automatyczne „po kolei”. Wymaga wtedy wyzwalacza `merge_group` w `ci.yml` i rozszerzenia warunku kroku.

Kontrola `npm run podbij-wersje -- --sprawdz` w CI, wcześniej na tej liście, działa od #626 (wyżej, „Strażnik w CI”).

## Dependabot

Dependabot raz w tygodniu sprawdzi npm i używane GitHub Actions. Aktualizacje minor/patch zostaną zgrupowane, a major pozostaną osobnymi PR-ami.

Każdy PR Dependabota:

1. pozostaje bez automatycznego scalania;
2. przechodzi pełne CI;
3. przy wersji major wymaga przeczytania informacji o niezgodnościach;
4. może zostać zamknięty lub odłożony, jeżeli zmiana jest ryzykowna.

W ustawieniach GitHuba należy osobno włączyć Dependency graph, Dependabot alerts i Dependabot security updates.

## CodeQL

CodeQL analizuje JavaScript przy PR-ach i commitach do `audyt` oraz tygodniowo po ustawieniu `audyt` jako gałęzi domyślnej. Pierwszy skan tworzy punkt odniesienia. Alerty trzeba sklasyfikować jako:

- rzeczywista podatność;
- bezpieczny wzorzec wymagający wyjaśnienia;
- kod historyczny lub zewnętrzny;
- fałszywy alarm.

Nie wyciszaj alertu bez krótkiego uzasadnienia. Po uporządkowaniu baseline można rozważyć dodanie CodeQL do wymaganych kontroli.

## Wydania i wdrożenia

Kolejny etap profesjonalizacji powinien wprowadzić:

- numerowane wydania i tagi;
- automatyczne release notes na podstawie PR-ów;
- kompletność budowanego artefaktu sprawdzaną „na czysto”;
- środowisko testowe;
- ręczne zatwierdzenie produkcji;
- udokumentowany rollback.

Nie należy automatyzować publikacji, dopóki źródło → build → publiczny artefakt nie jest w pełni odtwarzalne i nie obejmuje wszystkich zasobów używanych przez aplikację.
