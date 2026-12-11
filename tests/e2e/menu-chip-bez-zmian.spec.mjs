import { expect, test } from '@playwright/test';
import { createFictionalVault } from '../support/centile-live-fixture.mjs';

// P-MENU-CHIP-BEZ-ZMIAN (2026-12-10): with an open chart, the patient chip was refreshed
// every 1.5 s (and on every patient-field event) through classList.add/remove. In the
// browser that rewrites the class attribute even without a change. The chip's class
// observers then ran a full menu refresh with a forced layout, in the shell and in the
// form frame, continuously in the background, also while switching tabs. The test
// counts rewrites of the chip's class attribute in a quiet period after opening the
// chart from Gabinet, and checks that the chip still shows the patient. Measured on
// 875e1f53, in the 4 s quiet period: app.html shell 6 rewrites, index.html 4; after the
// change 0. Fictional data.

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' } });
test.setTimeout(180_000);

for (const [entry, shell] of [['app.html', true], ['index.html', false]]) {
  test(`${entry}: otwarta karta nie przepisuje klasy chipu pacjenta bez zmiany`, async ({ page }) => {
    await page.route(url => url.hostname !== '127.0.0.1' && !['data:', 'blob:'].includes(url.protocol), route => route.abort());
    const { frame, ids } = await createFictionalVault(page, { shell, waitForAccountReadyBeforeReload: true });
    const start = frame.locator('#vhomeGabinetStart');
    await start.locator('[data-entry="office"]').click();
    const row = start.locator('button.vgs-recent-row').filter({ hasText: 'Antoni' });
    await expect(row).toBeVisible();
    await row.click();
    await frame.waitForFunction(patientId =>
      document.querySelector('#vhomePatientOverview .vhome-native-patient-card')?.dataset.homePatientId === patientId,
    ids.a, { timeout: 90_000 });
    // Let the delayed form-mirror replay (3.2 s after loading) and its effects finish.
    await page.waitForTimeout(5_000);

    const owners = shell ? [['powłoka', page], ['formularz', frame]] : [['formularz', frame]];
    for (const [, owner] of owners) {
      await owner.evaluate(() => {
        const chip = document.getElementById('vildaPatientChip');
        const counts = window.__chipBezZmian = { classWrites: 0, chip: !!chip };
        if (chip) new MutationObserver(records => { counts.classWrites += records.length; })
          .observe(chip, { attributes: true, attributeFilter: ['class'] });
      });
    }
    // Longer than two periods of the 1.5 s patient check.
    await page.waitForTimeout(4_000);

    for (const [name, owner] of owners) {
      const result = await owner.evaluate(() => {
        const chip = document.getElementById('vildaPatientChip');
        return { ...window.__chipBezZmian, hasPatient: !!chip?.classList.contains('has-patient'),
          value: document.getElementById('vildaPatientValue')?.textContent || '' };
      });
      expect(result.chip, name).toBe(true);
      expect(result.classWrites, `${name}: przepisania klasy chipu bez zmiany`).toBe(0);
      expect(result.hasPatient, name).toBe(true);
      expect(result.value, name).toContain('Antoni');
    }
  });
}
