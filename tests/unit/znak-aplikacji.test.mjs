import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Znak aplikacji nie zawiera liter, a nazwa obok jest zwykłym tekstem (docs/MARKA.md).
// Test pilnuje, żeby pasek, ekran logowania, stopki i pamięć offline miały ten sam, bieżący znak.
const czytaj = (plik) => readFileSync(new URL(`../../${plik}`, import.meta.url), 'utf8');
const strony = execFileSync('git', ['ls-files', '*.html', ':!tests', ':!design-system'], {
  cwd: new URL('../../', import.meta.url), encoding: 'utf8',
}).trim().split('\n');

describe('znak aplikacji', () => {
  it('pasek i ekran logowania ładują nowy znak, dostępny offline', () => {
    for (const plik of ['vilda_chrome.js', 'vilda_auth_ui.js']) {
      expect(czytaj(plik), plik).toContain('logo_znak.webp');
      expect(czytaj(plik), plik).not.toContain('logo_vilda.webp');
    }
    const sw = czytaj('service-worker-kalorii.js');
    expect(sw).toContain("'/logo_znak.webp'");
    // Nowy znak zajął miejsce poprzedniego, bo instalacja jest na granicy 600 żądań. Starsze wersje
    // mają swoją kopię w pamięci, a plik zostaje na serwerze dla kart otwartych podczas aktualizacji.
    expect(sw).not.toContain("'/logo_vilda.webp'");
    expect(existsSync(new URL('../../logo_vilda.webp', import.meta.url))).toBe(true);
  });

  it('wszystkie stopki mają jeden i ten sam obraz znaku', () => {
    const obrazy = new Map();
    for (const strona of strony) {
      const m = czytaj(strona).match(/class="site-footer__brand-icon"[^>]*>\s*<img src="data:image\/png;base64,([^"]+)"/);
      if (m) obrazy.set(strona, createHash('sha256').update(m[1]).digest('hex'));
    }
    expect(obrazy.size).toBeGreaterThan(15);
    expect(new Set(obrazy.values()).size, [...obrazy.keys()].join(', ')).toBe(1);
  });

  it('ikony z manifestu istnieją i mają zadeklarowany rozmiar', () => {
    const { icons } = JSON.parse(czytaj('manifest.json'));
    expect(icons.length).toBeGreaterThan(0);
    for (const { src, sizes } of icons) {
      const png = readFileSync(new URL(`../../${src}`, import.meta.url));
      expect(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`, src).toBe(sizes);
    }
  });
});
