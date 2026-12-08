import { expect, test } from '@playwright/test';
import { openMenuPatient } from '../support/chrome-menu-fixture.mjs';
import { kartaPoOdswiezeniu, oczekujEdycjiOstatniejWizyty } from '../support/karta-po-odswiezeniu.mjs';

// P-KARTA-PO-ODSWIEZENIU (decyzja właściciela 2026-12-08): zapisana wizyta w „Tylko odczyt”
// zawsze ma w „Opcjach” „Edytuj wizytę z …” — także gdy kartę otwiera przycisk karty
// w pasku bocznym po odświeżeniu strony. Dane wyłącznie FIKCYJNE.
test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' } });
test.setTimeout(180_000);

test('po odświeżeniu karta z paska bocznego pokazuje ostatnią wizytę z „Edytuj wizytę z …”', async ({ page }) => {
  const { start, ids, etykieta } = await kartaPoOdswiezeniu(page);
  await openMenuPatient(page);
  const { edit, label, latest } = await oczekujEdycjiOstatniejWizyty(start, ids.a);
  expect(label).toBe(etykieta);
  // Opcja działa: otwiera do edycji dokładnie tę zapisaną wizytę.
  await edit.click();
  await expect.poll(() => start.evaluate(id => {
    const status = window.VildaHomeEncounter.state(id);
    return { mode: status.mode, visitId: status.visitId, busy: status.busy };
  }, ids.a), { timeout: 60_000 }).toEqual({ mode: 'edit', visitId: latest.visitId, busy: false });
  await expect(start.locator('#vhomeGabinetHeader').getByRole('button', { name: 'Zakończ wizytę', exact: true })).toBeVisible();
});
