import { test } from '../support/test-czas.mjs';
import { exerciseWaitlistEditor } from '../support/terminarz-waitlist-fixture.mjs';
import { zaakceptujRegulamin } from '../support/atrapa-synchronizacji.mjs';

// Test nie dotyczy regulaminu: bez zapisanej zgody jego okno zasłoniłoby stronę (P-NOWE-WEJSCIE).
test.beforeEach(({ context }) => zaakceptujRegulamin(context));

test('telefon: filtrowanie nie przesuwa modalu, wybór zamyka wyniki, a notatka przeżywa zmianę priorytetu', async ({ page }) => {
  await exerciseWaitlistEditor(page);
});
