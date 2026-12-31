import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const korzen = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

// P-MARTWE-PRZYCISKI (po P-CICHY-ZAPIS, 2026-09-14): komunikaty zapisu wisiały na przyciskach, których nie ma w żadnej
// stronie. Moduły zapisu mają sięgać po żywy przycisk w menu, a zabezpieczenia przed cichym zapisem zostają.
const ZYWY = 'saveDataBtnSidebar';

const zrodlo = (plik) => fs.readFileSync(path.join(korzen, plik), 'utf8');

describe('Żywy przycisk zapisu', () => {
  it('moduły zapisu nadal sięgają po żywy przycisk w menu', () => {
    ['custom-fixes.js', 'vilda_save_status_indicator.js', 'vilda_unsaved_guard.js',
      'gh_igf_therapy.js', 'cukrzyca.js'].forEach((plik) => {
      expect(zrodlo(plik), plik).toContain(ZYWY);
    });
  });
});

describe('Zabezpieczenia, na których opiera się bezpieczeństwo tych ścieżek', () => {
  it('app.js: brak modułu zapisu kończy się alertem, nie ciszą', () => {
    const s = zrodlo('app.js');
    expect(s).toContain('return alert(v),null');
  });

  it('app.js: brak modułu importu też kończy się alertem', () => {
    const s = zrodlo('app.js');
    expect(s).toContain('typeof alert=="function"&&alert(L)');
  });

  it('vilda_data_import_export.js: komunikaty szukają istniejącej kotwicy', () => {
    const s = zrodlo('vilda_data_import_export.js');
    expect(s).toContain('Bk=Bwidok(e)?e:Bkotw()');
    // Lista kandydatów zawiera już tylko elementy, które mogą istnieć.
    expect(s).toContain(`const e=["${ZYWY}","clearAllDataBtn"];`);
  });

  it('vilda_unsaved_guard.js: brak przycisku zapisu jest nazwany, a nie przemilczany', () => {
    const s = zrodlo('vilda_unsaved_guard.js');
    expect(s).toContain('Nie znaleziono przycisku zapisu');
    // Przepuszcza dalej dopiero po potwierdzeniu z sejfu, nie po samym kliknięciu.
    expect(s).toContain('onPatientSaved');
  });

  it('custom-fixes.js: kliknięcie wygaszonego przycisku nadal tłumaczy powód', () => {
    const s = zrodlo('custom-fixes.js');
    expect(s).toContain('i.getAttribute("data-tip")||"Aby zapisa');
  });

  it('gh_igf_therapy.js ma ścieżkę zapasową bez przycisku', () => {
    expect(zrodlo('gh_igf_therapy.js')).toContain('VildaDataImportExport.saveUserData');
  });
});
