import {test} from '@playwright/test';
import {resolveOfflineCorrections} from '../support/visit-correction-review.mjs';

test.use({serviceWorkers:'block', reducedMotion:'reduce'});
test.setTimeout(240_000);
test('Telefon. Dwie korekty offline. Wybrana wersja otwiera edycję, a zapis po potwierdzeniu zachowuje obie w historii',
  resolveOfflineCorrections);
