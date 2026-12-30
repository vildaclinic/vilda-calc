import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// P-NOTATKI rata 3b — trzy zmiany w edytorze notatki pacjenta, każda do cofnięcia jednym znakiem.
// Zachowanie na żywym arkuszu mierzy tests/e2e/edytor-notatki-rata3.spec.mjs; tutaj pilnujemy
// rozgałęzień w źródle (zminifikowanym, więc polskie znaki w formie escape'ów).
//
// G14b (D10) — edytor podaje `baseRev` i obsługuje odpowiedź konfliktową z sejfu.
// G21  (D12) — niezapisany tekst nie ginie bez pytania: „Anuluj", Escape, zastąpienie arkusza,
//              przeładowanie strony. Blokada sejfu (onLock) tej ścieżki NIE dotyka i nigdy nie pyta.
// G18        — nagłówek mówi, dla kogo piszemy; zapis z menu zostawia potwierdzenie.

const korzen = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const zrodlo = (plik) => readFileSync(path.join(korzen, plik), 'utf8');
const ui = zrodlo('vilda_auth_ui.js');
const sejf = zrodlo('vilda_vault.js');
const bramka = zrodlo('custom-fixes.js');

describe('G14b — edytor rozmawia z sejfem numerem wersji', () => {

});

describe('G21 — niezapisany tekst notatki nie ginie bez pytania', () => {

  it('pyta na wszystkich trzech ścieżkach zamknięcia i przy przeładowaniu', () => {
    expect(ui, 'pytanie ma jedno brzmienie').toContain('i.confirm("Odrzuci\\u0107 niezapisan\\u0105 notatk\\u0119?")');
    expect(ui, '„Anuluj"').toContain('text:"Anuluj",onclick:function(){/* P-NOTATKI-3 (G21, D12) */if(!Qzap())return;');
    expect(ui, 'Escape').toContain('if(!Qzap())return;d.remove(),t&&typeof t.onCancel=="function"&&t.onCancel();return}');
    expect(ui, 'zastąpienie arkusza').toContain('o[Qo2].getAttribute("data-pne-dirty")==="1"');
    expect(ui, 'przeładowanie').toContain('i.addEventListener("beforeunload",Qbu)');
  });

  it('blokada sejfu kasuje nakładkę wprost — i dlatego nigdy nie pyta', () => {
    // onLock z P-NOTATKI-1 (G7) woła .remove() na węźle, omijając Qzap.
    const i = ui.indexOf('i.__vildaNoteEditorLockBound=!0');
    expect(i).toBeGreaterThan(0);
    const domkniecie = ui.slice(i, ui.indexOf('const d=e("div",{class:"vilda-auth-overlay', i));
    expect(domkniecie).toContain('.remove()');
    expect(domkniecie, 'w ścieżce blokady nie ma żadnego pytania').not.toContain('confirm');
    expect(domkniecie).not.toContain('Qzap');
  });

  it('strażnik przeładowania gaśnie tym samym obserwatorem, co nasłuch klawiatury z raty 2', () => {
    // Obserwator sprzątający stoi przy MutationObserverze, nie w samym handlerze klawiatury.
    const i = ui.indexOf('d.isConnected||(function(){');
    expect(i).toBeGreaterThan(0);
    const sprzatanie = ui.slice(i, i + 700);
    expect(sprzatanie).toContain('i.document.removeEventListener("keydown",Qkey,!0)');
    expect(sprzatanie).toContain('i.removeEventListener("beforeunload",Qbu)');
  });

  it('handler beforeunload milczy, gdy nakładki już nie ma', () => {
    expect(ui).toContain('function Qbu(Qb0){try{if(!Qdy||!d.isConnected)return;');
  });
});

describe('G18 — arkusz mówi, dla kogo piszemy, a zapis zostawia ślad', () => {

  it('nie zgaduje: pseudopacjent, błąd odczytu i zamknięty arkusz zostawiają stary tekst', () => {
    expect(ui).toContain('Gp1.indexOf("__vilda")!==0');
    expect(ui).toContain('Gp5==="(b\\u0142\\u0105d odczytu)"');
    expect(ui).toContain('if(!Gp0.isConnected)return');
  });

  it('zapis z menu potwierdza się dymkiem, bez nazwiska i bez treści', () => {
    expect(bramka).toContain('window.VildaDymek.pokaz("Notatka zapisana."');
    expect(bramka, 'dymek nie może nieść danych pacjenta').not.toContain('pokaz("Notatka zapisana \\u2014');
  });
});
