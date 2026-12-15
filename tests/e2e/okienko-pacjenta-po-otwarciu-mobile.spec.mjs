import { expect, test } from '@playwright/test';
import { createFictionalVault, readyForPatient, shellFrame } from '../support/centile-live-fixture.mjs';
import { openPatientOverview } from '../support/gabinet-visit-navigation.mjs';
import { representativeKlirens } from '../support/search-lifecycle-browser-fixture.mjs';

// P-OKIENKO-PO-OTWARCIU: Start publikuje dane pacjenta dla nagłówka dopiero po odczycie karty.
// Gdy karta ma zapisany wynik Klirensu, odczyt czeka na doładowanie czytnika tych zapisów
// (`clcr_record_resources.js` i jego moduły). Dotknięcie pigułki w tym oknie otwierało okienko
// ogólne „Status zapisu danych pacjenta”; chwilę później pigułka pokazywała pacjenta
// („Antoni F. · 13 l. / Tylko odczyt”), a okienko zostawało ogólne, bez „Edytuj wizytę z …”.
// Test wstrzymuje odpowiedź na czytnik zapisów Klirensu (jak wolne urządzenie przy starcie),
// więc kolejność jest zawsze ta sama: dotknięcie → okienko ogólne → dane → okienko pacjenta.
// Dane wyłącznie FIKCYJNE.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' });
test.setTimeout(180_000);

const READER = 'clcr_record_resources.js';
const actionKeys = popover => popover.locator('[data-vsp-action]').evaluateAll(nodes => nodes.map(node => node.dataset.vspAction));
const visitMode = start => start.evaluate(() => window.VildaHomeEncounter.state(sessionStorage.getItem('vildaCurrentPatientId')).mode);

// Wstrzymuje jeden zasób do wywołania release(). Nic nie zmienia w jego treści.
async function holdResource(page, file) {
  let release, requested = 0;
  const gate = new Promise(resolve => { release = resolve; });
  await page.route(url => url.pathname.endsWith('/' + file), async route => {
    requested += 1;
    await gate;
    await route.continue().catch(() => {});
  });
  return { release, requested: () => requested };
}

for (const shell of [false, true]) {
  test(`${shell ? 'powłoka' : 'Start bez powłoki'}: dotknięcie pigułki, zanim Start zna pacjenta, kończy się okienkiem „Pacjent i wizyta”`, async ({ page }) => {
    await page.route(url => url.hostname !== '127.0.0.1' && !['data:', 'blob:'].includes(url.protocol), route => route.abort());
    const { frame: created, ids } = await createFictionalVault(page, { shell, waitForAccountReadyBeforeReload: true });
    const [klirens] = representativeKlirens(ids.a);
    await created.evaluate(payload => window.VildaVault.savePatientNote(payload), klirens.notePayload);

    const hold = await holdResource(page, READER);
    try {
      await page.reload({ waitUntil: 'load' });
      const start = shell ? await shellFrame(page) : page;
      await readyForPatient(start);
      await start.waitForFunction(() => window.VildaHomeGabinet?.isAvailable());
      await openPatientOverview(start, ids.a);

      // Karta jest otwarta, ale Start czeka na czytnik zapisów Klirensu: nagłówek jeszcze nie zna pacjenta.
      await expect.poll(hold.requested, { message: 'odczyt karty czeka na czytnik zapisów Klirensu' }).toBeGreaterThan(0);
      expect(await start.evaluate(() => ({ reader: !!window.ClcrRecordResources, header: window.VildaHomeGabinet.getHeaderPatient() })))
        .toEqual({ reader: false, header: null });
      const pill = page.locator('#vildaHeaderSaveStatus');
      await expect(pill).toBeVisible();
      await expect(pill).not.toHaveAttribute('data-header-patient');
      await expect(pill.locator('[data-header-patient-line]')).toBeHidden();

      await pill.tap();
      const general = page.getByRole('dialog', { name: 'Status zapisu danych pacjenta', exact: true });
      await expect(general).toBeVisible();
      await expect(general.locator('[data-vilda-open-card]')).toBeVisible();

      hold.release();
      // Dane pacjenta dochodzą przy otwartym okienku: pigułka i okienko pokazują pacjenta razem.
      await expect(pill.locator('[data-header-patient-line]')).toHaveText(/^Antoni · \d+ l\.$/u);
      await expect(pill.locator('[data-header-surname]')).toHaveText('Fikcyjny');
      await expect(pill.locator('[data-header-save-label]')).toHaveText('Tylko odczyt');
      const popover = page.getByRole('dialog', { name: 'Pacjent i wizyta', exact: true });
      await expect(popover).toBeVisible();
      await expect(general).toHaveCount(0);
      await expect(pill).toHaveAttribute('aria-expanded', 'true');
      await expect(popover.locator('.vsp-identity-name')).toContainText('Antoni');
      await expect(popover.locator('[data-vilda-open-card], [data-visit-hero]')).toHaveCount(0);
      expect(await actionKeys(popover)).toEqual(['start', 'edit', 'documents', 'close']);
      await expect(popover.locator('[data-vsp-action="edit"] .vsp-row-title')).toHaveText(/^Edytuj wizytę z /u);
      await expect(popover.locator('.vsp-main-btn')).toBeFocused();

      // Działanie z okienka po uzupełnieniu działa jak z okienka otwartego od razu.
      await popover.locator('[data-vsp-action="edit"]').tap();
      await expect(popover).toBeHidden();
      await expect.poll(() => visitMode(start)).toBe('edit');
    } finally {
      hold.release();
    }
  });
}
