// P-DOKUMENTY-FAKTY: regulamin i polityka prywatności opisują działanie aplikacji zgodnie z kodem.
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const KORZEN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const plik = (n) => fs.readFileSync(path.join(KORZEN, n), 'utf8');
const tekst = (n) => plik(n).replace(/<[^>]+>/g, '').replace(/\s+/g, ' ');
const polityka = tekst('polityka-prywatnosci.html');
const regulamin = tekst('regulamin.html');

describe('P-DOKUMENTY-FAKTY', () => {
  it('klucz konta jest losowy, a hasło go tylko zabezpiecza; biometria nie używa PBKDF2', () => {
    expect(plik('vilda_vault.js')).toContain('y=n.generateMasterKeyBytes(),d=await n.deriveKey(t,i,o)');
    expect(plik('vilda_crypto.js')).toContain('wagaiwzrost.pl:wrapping-key:v1');
    expect(polityka).toContain('szyfrowana algorytmem AES-GCM-256 losowym kluczem konta');
    expect(regulamin).toContain('losowym kluczem Konta zabezpieczonym hasłem');
    for (const t of [polityka, regulamin]) {
      expect(t).not.toMatch(/klucz( szyfrowania)? wyprowadzany( jest)? z hasła/);
      expect(t).not.toContain('Touch-ID (PBKDF2');
    }
  });

  it('polityka odróżnia pracę bez konta od synchronizacji i podaje dane techniczne widoczne dla serwera', () => {
    expect(polityka).toContain('Bez konta dane wpisywane do kalkulatorów');
    expect(polityka).toContain('są wysyłane na serwer synchronizacji w postaci zaszyfrowanej');
    expect(polityka).toContain('Serwer przetwarza też dane techniczne, które nie są zaszyfrowane');
    expect(polityka).not.toContain('nigdy nie opuszcza urządzenia');
    expect(polityka).not.toContain('w całości zaszyfrowanej');
  });

  it('polityka wymienia zapisy niezaszyfrowane zgodnie z kodem', () => {
    const v = plik('vilda_vault.js');
    expect(v).toContain("const Bnp_POLA_JAWNE = ['category', 'dueDateISO', 'completedAtISO', 'noShowAtISO', 'linkedAgeMonths', 'seriesId', 'seriesRule', 'ghPointId', 'recheckDays'];");
    expect(v).toMatch(/const Bnp_POLA_SZYFRU = \[[^\]]*'medication'[^\]]*'procedureType'/);
    expect(polityka).toContain('Nazwa i dawka leku oraz typ procedury są zaszyfrowane');
    expect(plik('vilda_growth_prediction_validation.js')).toContain('ve="vilda:gpv-fh:"');
    expect(polityka).toContain('Ocena zakończenia wzrastania');
    expect(plik('vilda_persistence_adapter.js')).toContain('function f(){return M()?"local":"session"}');
    expect(polityka).toContain('Na iPhonie i iPadzie, gdy aplikacja jest uruchamiana z ekranu początkowego');
    for (const baza of ['vilda_registry', 'vilda_audit_v1_', 'vilda_recent_visits_v1_', 'vilda_export_settings']) {
      expect(polityka, baza).toContain(baza);
    }
  });

  it('oba dokumenty mówią, czego klucz odzyskiwania nie otwiera', () => {
    for (const t of [polityka, regulamin]) expect(t).toContain('Nie zawiera danych i nie otwiera danych na serwerze');
    expect(regulamin).toContain('nie wystarczy do ich odzyskania');
  });

  it('polityka wymienia pliki niezaszyfrowane, kopie automatyczne i klucz w pamięci karty', () => {
    expect(plik('inline_ustawienia_04.js')).toContain('vilda_moje_dane_');
    expect(polityka).toContain('Eksport danych konta zawiera dane wszystkich pacjentów');
    expect(plik('vilda_file_export.js')).toContain('enabled:n.autoBackupEnabled!==!1');
    expect(polityka).toContain('Aplikacja może tworzyć kopię konta automatycznie');
    expect(polityka).toContain('Na czas odblokowanej sesji klucz jest też w pamięci karty przeglądarki');
    expect(polityka).not.toContain('wysyła dane wyłącznie synchronizacja');
  });

  it('kontakt: polityka nie wspomina o formularzu, którego nie ma', () => {
    expect(plik('kontakt.html')).not.toContain('<form');
    expect(polityka).not.toContain('formularz kontaktowy');
  });

  it('miejsca dla prawnika i wersja akceptacji regulaminu pozostają bez zmian', () => {
    expect(plik('regulamin.html').match(/class="legal-todo"/g).length).toBeGreaterThan(10);
    expect(plik('vilda_terms_gate.js')).toContain('vilda-terms-accepted-v1');
  });
});
