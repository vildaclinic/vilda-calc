import { expect, test } from '@playwright/test';
import { createFictionalVault } from '../support/centile-live-fixture.mjs';

// P-GABINET-OTWARCIE-KARTY (2026-12-03): otwarcie karty z „Ostatnio przyjętych” stosuje zapis
// dwa razy (przyjęte wczytanie i natywne „Odtwórz”), a między nimi przyjmuje datę urodzenia.
// Każdy setter w tych przebiegach przebudowywał „Podsumowanie wyników”, a każda przebudowa
// mierzyła układ formularza: 297 przebudów na jedno otwarcie. Test liczy przebudowy, nie mierzy
// czasu (czas zależy od maszyny). Sprawdza też, że zgrupowana prezentacja jest dokładnie tym,
// co narysowałoby zwykłe, natychmiastowe odświeżenie końcowego modelu. Dane fikcyjne.

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' } });
test.setTimeout(180_000);

for (const [entry, shell] of [['app.html', true], ['index.html', false]]) {
  test(`${entry}: karta z Gabinetu rysuje podsumowanie kilka razy, nie kilkaset, z tym samym wynikiem`, async ({ page }) => {
    await page.route(url => url.hostname !== '127.0.0.1' && !['data:', 'blob:'].includes(url.protocol), route => route.abort());
    const { frame, ids } = await createFictionalVault(page, { shell, waitForAccountReadyBeforeReload: true });
    const start = frame.locator('#vhomeGabinetStart');
    await start.locator('[data-entry="office"]').click();
    const row = start.locator('button.vgs-recent-row').filter({ hasText: 'Antoni' });
    await expect(row).toBeVisible();

    await frame.evaluate(() => {
      const counts = window.__gabinetOtwarcie = { summary: 0, layout: 0, changedAt: 0 };
      const touch = () => { counts.changedAt = performance.now(); };
      document.addEventListener('vilda:professional-summary-updated', () => { counts.summary++; touch(); });
      const rects = Element.prototype.getClientRects;
      Element.prototype.getClientRects = function () { counts.layout++; touch(); return rects.call(this); };
    });
    await row.click();
    await frame.waitForFunction(patientId => {
      const card = document.querySelector('#vhomePatientOverview .vhome-native-patient-card');
      const header = document.querySelector('#vhomeGabinetHeader h1');
      return card?.dataset.homePatientId === patientId && /Antoni/.test(header?.textContent || '')
        && window.VildaHomeEncounter?.state(patientId)?.mode === 'browse' && !window.VildaDobAge.restorePending();
    }, ids.a, { timeout: 90_000 });
    // Dobiegają jeszcze zwykłe, opóźnione odświeżenia aplikacji; liczymy do ciszy.
    await frame.waitForFunction(() => performance.now() - window.__gabinetOtwarcie.changedAt > 1500, undefined, { timeout: 30_000, polling: 100 });

    const result = await frame.evaluate(() => {
      const summary = document.getElementById('currentSummaryContent');
      const view = () => ({ lines: window.getFormattedProfessionalSummaryLines(), html: summary.innerHTML });
      const { summary: renders } = window.__gabinetOtwarcie;
      const presented = view();
      // Zwykłe odświeżenie końcowego modelu poza odtwarzaniem rysuje natychmiast.
      window.updateProfessionalSummaryCard();
      return { renders, after: window.__gabinetOtwarcie.summary - renders, presented, immediate: view() };
    });
    expect(result.presented.lines.length).toBeGreaterThan(0);
    expect(result.renders).toBeLessThanOrEqual(60);
    expect(result.after).toBe(1);
    expect(result.presented).toEqual(result.immediate);
  });
}
