# Niezależna kartoteka pacjenta

Edycja kartoteki w Gabinecie zapisuje niezmienną rewizję
`prf-<UUID>` w magazynie `patientNotes`. Dane `profileContext` są częścią
zaszyfrowanego `bodyCipher`. Zapisane wizyty zachowują bajty swoich danych,
daty pomiarów, wyniki i identyfikatory.

Obiekt `profileContext` wersji 1 zawiera `kind` równe `patient-profile`, dane
`data` i listę identyfikatorów poprzednich rewizji `parents`. Pierwsza rewizja
zawiera `legacyRevisionId` powiązany z danymi źródłowymi. Aktualna wersja wynika
z relacji między rewizjami.

Kartoteka obejmuje dane identyfikacyjne, opiekuna, wzrost rodziców, dane
okołoporodowe, wywiad o początku dojrzewania, menarche i leczeniu GnRHa oraz
rozpoznanie zespołu Downa. Bieżące pomiary, wyniki SGA, Tanner, objętość jąder
i historia wzrastania należą do zapisanej wizyty.

## Brakująca data urodzenia na wizycie

Jeśli w kartotece brakuje daty urodzenia, zapis wizyty w Gabinecie uzupełnia ją
datą wpisaną w Analizie. Dotyczy to także daty dodanej po pierwszym zapisie
tej samej wizyty. Kolejna nowa wizyta pobiera datę z kartoteki i wylicza wiek.
Samo wpisanie daty i porzucenie niezapisanego formularza pozostawia kartotekę
bez zmian. Już zapisaną datę poprawia się przez „Edytuj pacjenta”.

Sejf zapisuje wizytę i nową zaszyfrowaną rewizję kartoteki w jednej transakcji.
Jeśli zmieniła się kartoteka użyta do zapisu, transakcja zostaje przerwana.
W starszej kartotece najnowsza klinicznie wizyta sama dostarcza datę. Przy
uzupełnianiu wcześniejszej wizyty powstaje osobna rewizja oparta na aktualnych
danych pacjenta. Jeśli ich zapis zmieniłby również inne pola, trzeba najpierw
sprawdzić dane w „Edytuj pacjenta”. Poprawienie samego pomiaru na dawnej
wizycie z datą nie przywraca daty świadomie usuniętej z kartoteki.

## Odczyt i edycja

Przy włączonym Gabinecie `getPatient(id).profile` udostępnia stan `legacy`, `ready`,
`conflict`, `unsupported` albo `incomplete`. Wynik obejmuje dane, identyfikator
bieżącej rewizji, historię z datami utworzenia oraz informację o dostępności
edycji. Pierwszy odczyt starszej kartoteki korzysta z najnowszej klinicznie
wizyty. Dla dawnych danych bez daty źródłem jest pierwszy dostępny zapis.
Brak spójnej wersji wstrzymuje użycie danych do rozpoczęcia wizyty.

Przeniesienie do kosza wizyty, która jest źródłem starszej kartoteki,
utrwala jej dane stałe razem z operacją przeniesienia. Pierwsza niezależna
rewizja zachowuje dotychczas odczytywane dane, także gdy kosz pozostawia
pacjenta bez aktywnych wizyt. Sam odczyt kartoteki nie tworzy rewizji.

Jeżeli standardowy format zmieniłby treść starszych danych, rewizja
`patient-profile-legacy-baseline` zachowuje ich dotychczasowy odczyt.
Kolejna edycja sprawdza pola według bieżących reguł kartoteki. Klient,
który nie obsługuje takiej rewizji, wstrzymuje użycie profilu.


`savePatientProfile({patientId, expectedRevisionId, data}, options)` zapisuje
nową rewizję przez `savePatientNoteOnce`. Identyczne dane zwracają potwierdzenie
`unchanged: true`. Operacja kopiuje intencję przed oczekiwaniem, sprawdza bazową
rewizję pod blokadą i potwierdza bieżącą sesję po szyfrowaniu. Zmiana właściciela
lub rewizji przerywa zapis.

Równoległe zmiany zachowują obie wersje. `resolvePatientProfile` przyjmuje
zestaw `expectedHeadIds` widoczny przy wyborze i tworzy jedną nową rewizję
powiązaną z każdą wybraną wersją. Zmiana tego zestawu unieważnia otwarte
rozstrzygnięcie.

## Prezentacja i transport

W podglądzie kartoteka, katalog, wyszukiwanie i dopasowanie pacjenta używają
aktualnej tożsamości. Otwarta historyczna wizyta utrzymuje własne dane.
Rewizje kartoteki mają własną historię w edytorze pacjenta.

Podczas pracy z wcześniejszą wersją aplikacji zapis wizyty może mieć inne
nazwisko niż niezależna kartoteka. Katalog Gabinetu i wyszukiwanie globalne
pozwalają wtedy znaleźć tę samą osobę pod obiema nazwami. Nazwa z zapisu
wizyty ma osobną etykietę. Lekarz może zmienić aktualne dane w edycji kartoteki.
Odczyt obu nazw zachowuje historię wizyt i rewizje.

Kopie zapasowe, eksport, synchronizacja i odtwarzanie korzystają z pełnych
zaszyfrowanych wpisów. Gdy starszy klient prześle rewizję bez `profileContext`,
klient obsługujący kartotekę zachowa posiadany już kontekst. Dwie różne treści
z tym samym identyfikatorem powodują konflikt. Przyszły format pozostaje
zapisany. Jego edycja wymaga wersji aplikacji obsługującej ten format.

Plik pacjenta `.wiw`, odtworzenie konta i scalanie kopii przenoszą aktywne
wizyty. Kosz wizyt przechodzi przez synchronizację między urządzeniami.
Aby przenieść wizytę z kosza przez plik, najpierw przywróć ją na urządzeniu
źródłowym.

Scalenie pacjentów przenosi rewizje z ich identyfikatorami i relacjami.
Pojedyncze zdarzenia usunięcia rewizji są pomijane. Usunięcie całego pacjenta
obejmuje jego rewizje i korzysta z dotychczasowego mechanizmu usuwania
dokumentów. Pozostałe dane z tej samej partii synchronizują się normalnie.

## Odtwarzanie artefaktu

Źródła są w `runtime/patient-profile-v1/`. Polecenie
`node tools/patient-profile-vault-delta.mjs` weryfikuje odwracalność warstwy
na obrazie sejfu o skrócie podanym w manifeście. Manifest wiąże źródła,
przekształcenia i cały artefakt. Kontrola bieżącej bazy usuwa najpierw warstwę
kartoteki i następnie odtwarza dowody wcześniejszych zmian sejfu.
