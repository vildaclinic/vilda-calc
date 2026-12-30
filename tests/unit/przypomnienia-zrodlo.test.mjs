import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// Strażnicy źródłowe karty „Przypomnienia” (audyt 2026-09-03).
//
// vilda_auth_ui.js nie ma haka testowego w rodzaju window.VildaTerminarz.__internals, więc gn()
// i Br() są nieosiągalne dla testów jednostkowych — ich zachowanie pilnuje
// tests/e2e/przypomnienia-karta.spec.mjs na realnej stronie. Tutaj pilnujemy samego kształtu
// źródła: dwie rzeczy, które łatwo cofnąć nieuważną edycją i których e2e nie złapie tanio.

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const AUTH_UI_SOURCE = fs.readFileSync(path.join(repositoryRoot, 'vilda_auth_ui.js'), 'utf8');
const TERMINARZ_SOURCE = fs.readFileSync(path.join(repositoryRoot, 'vilda_terminarz.js'), 'utf8');
const ADAPTER_SOURCE = fs.readFileSync(
  path.join(repositoryRoot, 'vilda_persistence_adapter.js'), 'utf8',
);
const ME_ZRODLO = AUTH_UI_SOURCE.slice(AUTH_UI_SOURCE.indexOf('var Me={'));

/** Wycina początek zminifikowanej funkcji — klamry nie da się dopasować regexem w jednej linii. */
function wytnij(sygnatura, dlugosc) {
  const start = AUTH_UI_SOURCE.indexOf(sygnatura);
  expect(start, `funkcja ${sygnatura} istnieje`).toBeGreaterThan(-1);
  return AUTH_UI_SOURCE.slice(start, start + dlugosc);
}

describe('vilda_auth_ui.js — kształt źródła po audycie karty „Przypomnienia”', () => {
  it('PR 12: gn() liczy „dziś” z lokalnych składników daty, nie z UTC', () => {
    // Punkt odniesienia musi być lokalny (getFullYear/Month/Date), bo sekcje „Zaległe”/„Dziś”
    // dzieli Fa() z lokalnej daty. Sama data notatki zostaje czytana z UTC — dueDateISO jest
    // zapisane jako północ UTC zamierzonego dnia, więc getUTC* zwraca właściwy dzień kalendarzowy.
    // Funkcja jest zminifikowana w jednej linii — bierzemy jej początek i stały odcinek dalej,
    // bo dopasowanie klamry regexem po zminifikowanym kodzie urywa się na pierwszym `}`.
    const start = AUTH_UI_SOURCE.indexOf('function gn(t){');
    expect(start, 'funkcja gn() istnieje').toBeGreaterThan(-1);
    const gn = AUTH_UI_SOURCE.slice(start, start + 700);
    expect(gn, 'odniesienie „dziś” z lokalnych składników')
      .toContain('Date.UTC(n.getFullYear(),n.getMonth(),n.getDate())');
    expect(gn, 'data notatki nadal czytana z UTC')
      .toContain('Date.UTC(a.getUTCFullYear(),a.getUTCMonth(),a.getUTCDate())');
  });

  it('nigdzie w pliku „dziś” nie jest budowane z UTC-owych składników bieżącej chwili', () => {
    // Wzorzec `var X=new Date, Y=new Date(Date.UTC(X.getUTCFullYear(), …))` to rodzina błędu D8:
    // na wschód i zachód od UTC daje dobę przesuniętą o jeden dzień. Miały go gn() (naprawione
    // w PR 12) i martwa Fs() (usunięta w PR 14).
    const wzorzec = /new Date,\s*\w+\s*=\s*new Date\(Date\.UTC\(\w+\.getUTCFullYear\(\)/g;
    const trafienia = AUTH_UI_SOURCE.match(wzorzec) || [];
    expect(trafienia, `znaleziono ${trafienia.length} wystąpień wzorca UTC-owego „dziś”`)
      .toHaveLength(0);
  });

  it('PR 16: słownik Me zna każdą kategorię z terminem, jaką zapisuje Terminarz', () => {
    // To jest strażnik klasy błędu, nie pojedynczego wpisu. Kategorie rodzą się w Terminarzu,
    // a kolor i etykietę nadaje im słownik Me w vilda_auth_ui.js. Gdy kategorii w Me brakuje,
    // nic się nie psuje głośno — wiersz po prostu dostaje awaryjny kolor i etykietę „Notatka”,
    // co właściciel zobaczył 2026-09-03 na zrzutach: procedury szare w karcie, niebieskie w
    // modalu. „absence” (urlop) jest poza listą świadomie — PR 11 wycina je z kanału przypomnień.
    const koniec = ME_ZRODLO.indexOf('};function Jv(');
    expect(koniec, 'blok var Me={…} kończy się przed resolverem Jv()').toBeGreaterThan(-1);
    const klucze = new Set(
      (ME_ZRODLO.slice(0, koniec).match(/[{,]"?([a-z-]+)"?:\{label:/g) || [])
        .map((m) => m.replace(/^[{,]"?/, '').replace(/"?:\{label:$/, '')),
    );
    expect(klucze.size, 'słownik Me odczytany ze źródła').toBeGreaterThan(5);
    const zTerminarza = new Set(
      (TERMINARZ_SOURCE.match(/category:"[a-z-]+"/g) || []).map((m) => m.slice(10, -1)),
    );
    zTerminarza.delete('absence');
    const brakujace = Array.from(zTerminarza).filter((k) => !klucze.has(k)).sort();
    expect(brakujace, 'kategorie Terminarza bez wpisu w Me').toEqual([]);
    expect(klucze.has('procedura'), 'procedura').toBe(true);
    expect(klucze.has('reservation'), 'rezerwacja').toBe(true);
  });

  it('PR 17: stan zwinięcia kategorii jest preferencją synchronizowaną w chmurze', () => {
    // Cross-device działa tylko dla kluczy o klasie `cloud-synced`: taki klucz jedzie przez
    // onPreferenceWrite do `userPreferences` sejfu, a stamtąd do payloadu synchronizacji.
    // Klucz zapisany jako `local-persistent` zostałby na jednym urządzeniu i nikt by tego nie
    // zauważył — stąd ten strażnik pilnuje samej KLASY, nie istnienia klucza.
    expect(ADAPTER_SOURCE, 'klucz jest w katalogu')
      .toContain('REMINDERS_COLLAPSED_CATEGORIES:"remindersCollapsedCategories"');
    // Od P-USTAWIENIA-KONTA wpis niesie też cechy kopii na konto (perUser, guest, seed) — klasa zostaje ta sama.
    expect(ADAPTER_SOURCE, 'z klasą cloud-synced')
      .toContain('[s.REMINDERS_COLLAPSED_CATEGORIES]:Object.freeze({scope:"reminders",'
        + 'kind:"preference",storage:"cloud-synced",perUser:!0,guest:!0,seed:"copy"})');
    expect(ADAPTER_SOURCE, 'i z aliasem, po którym woła go karta')
      .toContain('remindersCollapsedCategories:s.REMINDERS_COLLAPSED_CATEGORIES');
    expect(AUTH_UI_SOURCE, 'karta czyta i pisze dokładnie ten klucz')
      .toContain('Qa1="remindersCollapsedCategories"');
  });

  it('PR 22: każde wyjście z modalu zdejmuje nakładkę RAZEM z klasą vilda-reminders-open', () => {
    // Powłoka app.html chowa swój sidebar, dopóki <body> ramki nosi `vilda-reminders-open`
    // (vilda_shell.js, obserwator w vt()). Klasa musi więc znikać razem z nakładką, a nie tylko
    // na przyciskach „Zamknij"/„×". Przed PR 22 cztery z pięciu wyjść wołały samo `s.remove()`
    // i zostawiały klasę: sidebar znikał do przeładowania strony.
    //
    // Strażnik KLASY usterek: zamiast wyliczać dzisiejsze cztery ścieżki wymaga, żeby w pliku
    // NIE BYŁO już gołego `s.remove()` — jedyną drogą wyjścia jest Qc0().
    const wywolania = (AUTH_UI_SOURCE.match(/[^a-zA-Z0-9_$]s\.remove\(\)/g) || []).length;
    expect(wywolania, 'jedyne s.remove() w pliku stoi w Qc0() — reszta wyjść woła Qc0()').toBe(1);

    const qc0 = wytnij('function Qc0(){', 160);
    expect(qc0, 'Qc0 zdejmuje nakładkę').toContain('s.remove()');
    expect(qc0, 'Qc0 zdejmuje klasę').toContain("classList.remove(\"vilda-reminders-open\")");

    // Kontrola pozytywna: Qc0 jest naprawdę używane na wszystkich wyjściach, nie tylko istnieje.
    expect((AUTH_UI_SOURCE.match(/\bQc0\(\)/g) || []).length, 'pięć wyjść + definicja')
      .toBeGreaterThanOrEqual(5);
  });

  it('E3-PR0b2a: wykonanie przypomnienia podaje obok baseRev chwilę zapisu wiersza (baseUpdatedAtISO)', () => {
    // Scalanie przy równym rev podmienia treść i termin, a numer zostaje; sejf przy podanej
    // chwili porównuje ją zamiast rev (tests/unit/konflikt-edycji-notatki-chwila.test.mjs).
    expect(AUTH_UI_SOURCE).toContain('baseRev: row.n.rev || 0, baseUpdatedAtISO: row.n.updatedAtISO || null, action: kind');
  });

});
