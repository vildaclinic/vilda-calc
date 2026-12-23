import { test } from '../support/test-czas.mjs';
import * as scenariusz from '../support/docpro-wstecz-pacjent.mjs';

// P-DOCPRO-WSTECZ, komputer: samodzielna docpro.html, powrót przyciskiem „Wstecz” i F5. Na bazie padają DW-1, DW-2 i DW-3.
test.use({ serviceWorkers: 'block' });

test('DW-1 inny pacjent po „Wstecz”: karty są puste', ({ page }) => scenariusz.wsteczPoZmianiePacjenta(page));
test('DW-2 inny pacjent po „Wstecz”, u poprzedniego otwarty antybiotyk: wartości nie trafiają do innych pól', ({ page }) => scenariusz.wsteczPoZmianiePacjenta(page, { antybiotyk: true }));
test('DW-3 ten sam pacjent: wpisy i wybrany antybiotyk zostają po F5 i „Wstecz”', ({ page }) => scenariusz.tenSamPacjentZachowujeWpisy(page));
