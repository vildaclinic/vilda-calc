# Dane operatora aplikacji

30 grudnia 2026 r. właściciel zlecił poprawienie danych Vilda Clinic sp. z o.o. w osobnym PR. Decyzję o scaleniu zachowuje właściciel.

Dane potwierdza [odpis aktualny z KRS](https://api-krs.ms.gov.pl/api/krs/OdpisAktualny/0000856633?rejestr=P&format=json) pobrany 30 grudnia 2026 r. W nagłówku odpisu wskazano stan na 2 grudnia 2026 r.

| Pole | Wartość |
| --- | --- |
| KRS | 0000856633 |
| NIP | 7831823044 |
| REGON w formacie odpisu | 38684406100000 |
| Siedziba i adres | ul. 28 Czerwca 1956 r. 261, 61-485 Poznań |

Przy kolejnej aktualizacji sprawdź rozdział 2 regulaminu, rozdział 1 polityki prywatności, obie stopki, sekcję operatora na stronie „O aplikacji” oraz dane strukturalne JSON-LD w `index.html` i `docpro.html`. Test `npm run test:unit -- tests/unit/dokumenty-fakty.test.mjs` porównuje je z wartościami z odpisu bez połączenia z rejestrem.
