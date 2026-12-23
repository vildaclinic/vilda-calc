import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const root = new URL('../../', import.meta.url);
const read = path => readFileSync(new URL(path, root));
const integrity = path => 'sha384-' + createHash('sha384').update(read(path)).digest('base64');

it('kalkulatory i powłoka ładują z wydania przypięty arkusz i lokalny font Inter', () => {
  const stylesheet = 'inter-font.css';
  const font = 'fonts/InterVariable-4.1.woff2';
  const manifest = JSON.parse(read('runtime/visit-ui-precache/manifest.json'));
  const entry = manifest.files.find(file => file.path === stylesheet + '?v=1');
  expect(entry?.sha256).toBe(createHash('sha256').update(read(stylesheet)).digest('hex'));
  // Published Inter v4.1, docs/font-files/InterVariable.woff2, unmodified.
  expect(createHash('sha256').update(read(font)).digest('hex')).toBe('693b77d4f32ee9b8bfc995589b5fad5e99adf2832738661f5402f9978429a8e3');
  const sources = [...read(stylesheet).toString().matchAll(/url\("([^"]+)"\)/g)].map(match => match[1]);
  expect(sources).toEqual([expect.stringMatching(/^data:font\/woff2;base64,/)]);

  const fontPages = new Set([
    'app.html', 'docpro.html', 'homa-ir.html', 'index.html', 'kalkulator-gh.html', 'kalkulator-klirens.html',
    'notatki.html', 'przelicznik-jednostek.html', 'subskrypcja.html', 'terminarz.html', 'ustawienia.html',
  ]);
  for (const page of readdirSync(root).filter(name => name.endsWith('.html'))) {
    const html = read(page).toString();
    expect(html, page).not.toMatch(/fonts\.(?:googleapis|gstatic)\.com/);
    if (fontPages.has(page) || html.includes(stylesheet)) {
      expect(html, page).toContain(`href="${stylesheet}?v=1" rel="stylesheet" integrity="${integrity(stylesheet)}"`);
    }
  }
});
