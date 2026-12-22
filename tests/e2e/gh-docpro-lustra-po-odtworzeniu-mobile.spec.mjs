import { test } from '../support/test-czas.mjs';
import { scenariuszPowrotu } from '../support/gh-docpro-lustra.mjs';

// P-GH-DOCPRO (docs/clinical/ALGORITHMS.md): ten sam scenariusz na telefonie (projekt mobile-chromium).
test.use({ serviceWorkers: 'block' });
test.setTimeout(240_000);

test('DocPro na telefonie: pierwsze wejście, powrót i odświeżenie strony — bieżący pomiar raz, tabela tempa, wizyta zapisana', async ({ page }) => {
  await scenariuszPowrotu(page);
});
