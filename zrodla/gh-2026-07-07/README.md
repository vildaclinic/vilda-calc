# Czytelne źródła plików GH z 7 lipca 2026 r. (materiał roboczy)

Gałąź robocza `agent/gh-zrodla-lipiec`, bez PR. Plan: `docs/GH_DO_KARTY_PLAN.md`, etap 2, krok 2 (D6).

Pliki przekazał właściciel 2026-12-01. Mają rozszerzenie `.js.txt`, żeby lint, sprawdzanie składni i pamięć offline
nie traktowały ich jak kodu aplikacji. Aplikacja z nich nie korzysta.

| Plik | Wiersze | SHA-256 |
|---|---|---|
| `gh_igf_therapy.js.txt` | 3054 | `641d3e3200edc6c4cde4a120b881ac94307c6e64639e1567bfd5f9d841b803a1` |
| `gh_therapy_monitor.js.txt` | 2804 | `a854fa155721b2ade82d5f0003c6fa7ef97fa756783fd02366ade8dc26ce6304` |

## Której wersji są źródłem

Obu wersji z commita `202a3154` (2026-07-07, „Add files via upload”) — artefaktów `gh_igf_therapy.js`
i `gh_therapy_monitor.js` z tego commita.

Sprawdzenie (2026-12-01): źródło zminifikowane esbuild (0.21.5 i 0.25.5, `--minify`), oba pliki sparsowane (espree)
i porównane jako ciąg węzłów składni bez nazw identyfikatorów i pozycji, po zwinięciu stałych liczbowych
(np. `24*60*60*1000` i `1440*60*1000` to ta sama liczba). Wynik: struktura identyczna z `202a3154` dla obu plików
(kalkulator 25 693 węzły, monitor 23 359). Bajtowej zgodności nie ma — inna wersja minifikatora i inne krótkie nazwy.

## Co powstało później (nie ma czytelnego źródła)

- Kalkulator: 2026-07-10 (`28747250`) jedna zmiana — porównanie dawek `Math.abs(a - b) < 0.000001` zastąpione
  równością po `toFixed(3)`; 2026-07-21 (`9286353e`) ta sama struktura.
- Monitor: 2026-07-08 – 2026-07-14 (`0b4bbe5b`, `a9911b5e`, `c8a48384`, `471eb16a`, `8424a986`, `7eebaf77`):
  m.in. edycja IGF-1 punktu (`ghEditIgf1`, `ghEditIgfDays`), `vildaTabIdV1`, zdarzenie `gh-point-deleted`.
- Od września — zmiany wprowadzane przez PR-y bezpośrednio w artefaktach (historia `audyt`).

Wcześniejsze czytelne wersje są w historii repozytorium: oba pliki do `bca2a0fd` (2026-05-11), monitor także
`8552c1af` (2026-05-22).
