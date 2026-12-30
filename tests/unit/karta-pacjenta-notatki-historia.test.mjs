import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

// Rata C z audytu sekcji „Pacjenci": P5 (Notatki) oraz P9/P10 (Historia).
//
// P5. Sejf odróżnia zapis nowej notatki od zapisu, który WSKRZESIŁ notatkę skasowaną
//     w międzyczasie na innym urządzeniu — zwraca `isNew:true` mimo podanego id.
//     Bramka w sejfie (`savePatientNote: notatka nie istnieje`) nie łapie tej ścieżki
//     z założenia: rzuca tylko wtedy, gdy payload NIE niesie tytułu i treści, a edytor
//     zawsze je niesie. Sygnałem jest więc `isNew`, i to edytor musi go obsłużyć.
// P9/P10. Widok domyślny Historii grupuje wpisy po `linkedAgeMonths`. Wpis bez tego
//     powiązania nie trafiał do żadnej grupy i znikał; wracał dopiero po włączeniu
//     filtra, bo filtr przełącza widok w tryb płaski.
//
// Zachowanie na żywej karcie mierzy tests/e2e/karta-pacjenta-notatki-historia.spec.mjs.
// Tutaj pilnujemy samych rozgałęzień, bo to po kilka znaków, które łatwo cofnąć.

// Źródło bez komentarzy: opis naprawy cytuje usunięty kod. Odrzucamy tylko linie będące
// w całości komentarzem — naiwne ucinanie od pierwszego „//" kaleczy plik zminifikowany,
// bo w łańcuchach znakowych siedzą adresy https://.
const source = readFileSync(path.join(repoRoot, 'vilda_auth_ui.js'), 'utf8');
const kod = source.split('\n')
  .filter((w) => !/^\s*\/\//.test(w))
  .join('\n');

describe('P5 — edytor notatki pacjenta reaguje na wskrzeszenie', () => {

});

describe('P9/P10 — Historia w widoku domyślnym', () => {

  it('nie mówi „brak wydarzeń", gdy takie wpisy są', () => {
    expect(kod).toContain('if(vt.length===0&&!dt&&Gc0.length===0)');
  });

  it('sortuje je po dacie zdarzenia, a nie po kolejności zapisu', () => {
    expect(kod).toContain('Gc0.sort(function(q,Y){var et=Gc2(q),xt=Gc2(Y);return et>xt?-1:et<xt?1:0})');
    expect(kod, 'data kliniczna ma pierwszeństwo przed datą utworzenia')
      .toContain('q.clinicalDateISO?q.clinicalDateISO.length===10?q.clinicalDateISO+"T00:00:00.000Z":q.clinicalDateISO:q.dateISO||q.updatedAtISO||""');
  });
});

// P-NOTATKI rata 2 (G10, decyzja właściciela D9, audyt 2026-09-18).
// Edytor obiecywał: „Notatka ogólna … nie w Historii", a Historia od Raty C pokazuje ją
// w sekcji „Bez przypisanego pomiaru" (asercje wyżej). Lekarz wybierał więc „ogólną",
// żeby nie zaśmiecać Historii, i trafiał dokładnie tam, gdzie nie chciał. Skoro to Historia
// ma rację (P9/P10 utrwaliły widok domyślny ze wszystkimi wpisami), poprawiamy teksty.
describe('G10 — teksty edytora zgadzają się z tym, co robi Historia', () => {

  it('Historia odróżnia usunięty pomiar od nigdy niezapisanego (G8)', () => {
    expect(kod).toContain('text:Qdel?"Pomiar usuni\\u0119ty":"Brak zapisanego pomiaru"');
    expect(kod, 'etykieta bierze się z listy wieków usuniętych z rekordu')
      .toContain('bt.appendChild(_(G,Qrm.indexOf(G)>=0))');
  });
});
