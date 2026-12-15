import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';

// P-PRZERWANA-PRACA: moduł pytania po zalogowaniu ładuje się na każdej stronie z logowaniem, zaraz po
// vilda_auth_ui.js (styl okna jest w vilda_auth_ui.css), jest w pamięci podręcznej aplikacji offline,
// a baner aktualizacji czeka, dopóki pytanie jest otwarte albo trwa przywracanie.

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const czytaj = (plik) => fs.readFileSync(path.join(ROOT, plik), 'utf8');
const STRONY = ['app.html', 'docpro.html', 'index.html', 'kalkulator-klirens.html', 'notatki.html',
  'subskrypcja.html', 'terminarz.html', 'ustawienia.html'];

describe('P-PRZERWANA-PRACA: strony, pamięć offline i baner aktualizacji', () => {
  const wersja = czytaj('app.html').match(/vilda_przerwana_praca\.js\?v=(\d+)/)?.[1];

  it('każda strona ładująca vilda_auth_ui.js ładuje moduł tuż po nim, w tej samej wersji', () => {
    expect(wersja).toBeTruthy();
    const zLogowaniem = fs.readdirSync(ROOT).filter((plik) => plik.endsWith('.html'))
      .filter((plik) => /<script[^>]+src="vilda_auth_ui\.js\?v=\d+"/.test(czytaj(plik)));
    expect(zLogowaniem.sort()).toEqual([...STRONY].sort());
    for (const strona of STRONY) {
      const html = czytaj(strona);
      expect(html, strona).toMatch(new RegExp(`<script defer src="vilda_auth_ui\\.js\\?v=\\d+"></script>\\n`
        + `<script defer src="vilda_przerwana_praca\\.js\\?v=${wersja}"></script>`));
      expect(html.match(/vilda_przerwana_praca\.js/g), strona).toHaveLength(1);
    }
  });

  it('bieżąca wersja modułu jest w liście zasobów service workera', () => {
    expect(czytaj('service-worker-kalorii.js')).toContain(`'/vilda_przerwana_praca.js?v=${wersja}',`);
  });

  it('bramka banera aktualizacji pyta VildaPrzerwanaPraca.czyAktywne()', () => {
    const ui = czytaj('ios26-ui.js');
    const start = ui.indexOf('function Bab_widoczny(');
    const end = ui.indexOf('if (window.top === window)', start);
    expect(start).toBeGreaterThan(0);
    expect(end).toBeGreaterThan(start);
    let aktywne = true;
    const updateLifecycle = {};
    runInNewContext(ui.slice(start, end), {
      window: { VildaPrzerwanaPraca: { czyAktywne: () => aktywne } },
      document: {
        documentElement: { classList: { contains: () => false } },
        querySelector: () => null, querySelectorAll: () => [], getElementById: () => null,
      },
      updateLifecycle, updatePrompt: null, updateWorkPending: () => false,
    });
    expect(updateLifecycle.updateBannerGateReasons()).toEqual(['przerwana-praca']);
    expect(updateLifecycle.canReloadForUpdate()).toBe(false);
    aktywne = false;
    expect(updateLifecycle.updateBannerGateReasons()).toEqual([]);
    expect(updateLifecycle.canReloadForUpdate()).toBe(true);
  });

  it('moduł nie zapisuje niczego w dzienniku', () => {
    expect(czytaj('vilda_przerwana_praca.js')).not.toMatch(/console\.|VildaLogger|\.log\(/);
  });
});
