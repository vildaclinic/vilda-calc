import { expect, test } from '@playwright/test';
import { createFictionalVault } from '../support/centile-live-fixture.mjs';

// P-KARTA-LUSTRO-RAZ, P-KARTA-DOKUMENTY-RAZ, P-KARTA-POMOC-KLATKA (2026-12-09): 3,2 s po wczytaniu
// wizyty lustro pól (custom-fixes.js) ponawia `change` sześciu pól pacjenta w jednym zadaniu.
// Każde pole przeliczało wynik i przerysowywało „Podsumowanie wyników”, każde przerysowanie
// ogłaszało gotowość Dokumentów (odczyt widocznego formularza z wymuszonym układem), a każde
// zdarzenie formularza sprawdzało styl wyników dla przycisku pomocy. Na starszym telefonie to
// kilka sekund zamrożonej Karty pacjenta zaraz po jej pokazaniu. Test liczy pracę w tym jednym
// zadaniu, nie mierzy czasu (czas zależy od maszyny). Sprawdza też, że ponowienie nadal biegnie
// (zdarzenia `change` są te same) i że narysowane podsumowanie jest dokładnie tym, co narysuje
// zwykłe, natychmiastowe odświeżenie końcowego modelu. Dane fikcyjne.

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' } });
test.setTimeout(180_000);

for (const [entry, shell] of [['app.html', true], ['index.html', false]]) {
  test(`${entry}: ponowienie lustra pól rysuje podsumowanie i ogłasza Dokumenty raz`, async ({ page }) => {
    await page.route(url => url.hostname !== '127.0.0.1' && !['data:', 'blob:'].includes(url.protocol), route => route.abort());
    const { frame, ids } = await createFictionalVault(page, { shell, waitForAccountReadyBeforeReload: true });
    const start = frame.locator('#vhomeGabinetStart');
    await start.locator('[data-entry="office"]').click();
    const row = start.locator('button.vgs-recent-row').filter({ hasText: 'Antoni' });
    await expect(row).toBeVisible();

    await frame.evaluate(() => {
      const counts = window.__lustroRaz = { runs: 0, changes: 0, summary: 0, published: 0, context: 0, inside: false };
      const fields = new Set(['name', 'fullName', 'age', 'ageMonths', 'weight', 'height', 'sex']);
      // custom-fixes.js reads the global timer when it schedules the replay.
      const setTimer = window.setTimeout;
      window.setTimeout = function (callback, delay, ...rest) {
        if (delay !== 3200 || typeof callback !== 'function') return setTimer.call(this, callback, delay, ...rest);
        return setTimer.call(this, function (...args) {
          counts.inside = true;
          try { return callback.apply(this, args); } finally { counts.inside = false; counts.runs++; }
        }, delay, ...rest);
      };
      document.addEventListener('change', event => {
        if (counts.inside && !event.isTrusted && fields.has(event.target?.id)) counts.changes++;
      }, true);
      document.addEventListener('vilda:professional-summary-updated', () => { if (counts.inside) counts.summary++; });
      document.addEventListener('vilda:patient-documents-state', () => { if (counts.inside) counts.published++; });
      const data = window.VildaDataImportExport, read = data.getVisibleFormContext;
      data.getVisibleFormContext = function (...args) { if (counts.inside) counts.context++; return read.apply(this, args); };
    });
    await row.click();
    await frame.waitForFunction(patientId => {
      const card = document.querySelector('#vhomePatientOverview .vhome-native-patient-card');
      return card?.dataset.homePatientId === patientId && window.__lustroRaz.runs > 0;
    }, ids.a, { timeout: 90_000 });

    const result = await frame.evaluate(() => {
      const summary = document.getElementById('currentSummaryContent');
      const view = () => ({ lines: window.getFormattedProfessionalSummaryLines(), html: summary.innerHTML });
      const presented = view();
      window.updateProfessionalSummaryCard();
      return { ...window.__lustroRaz, presented, immediate: view(), documents: window.VildaPatientDocuments.getState() };
    });
    // P-KARTA-POMOC-KLATKA: until the help launcher is resolved (results shown with age,
    // weight and height), every form event checks the visibility of #results. Loading a
    // visit sends dozens of them. The check stays, once, in the next frame (before paint),
    // not inside the event. Measured on audyt 8b73016: {event: 1, frame: 0}.
    const help = await frame.evaluate(() => new Promise(resolve => {
      window.VildaPersistence.removeKey('session', 'wwOnboardingLauncherResolved:2026-03');
      const field = document.querySelector('#calcForm #weight');
      const style = window.getComputedStyle;
      const reads = { event: 0, frame: 0 };
      let phase = 'event';
      window.getComputedStyle = function (node, ...rest) {
        if (node?.id === 'results') reads[phase]++;
        return style.call(this, node, ...rest);
      };
      field.dispatchEvent(new Event('input', { bubbles: true }));
      phase = 'frame';
      requestAnimationFrame(() => requestAnimationFrame(() => { window.getComputedStyle = style; resolve(reads); }));
    }));
    // The replay still runs: the same field events, one pass.
    expect(result.runs).toBe(1);
    expect(result.changes).toBeGreaterThanOrEqual(4);
    // Measured on audyt 8b73016: 36 summary renders and 144 visible-context reads in
    // this one task; after the change 1 and 1.
    expect(result.summary).toBeLessThanOrEqual(2);
    expect(result.published).toBeLessThanOrEqual(1);
    expect(result.context).toBeLessThanOrEqual(6);
    expect(result.presented.lines.length).toBeGreaterThan(0);
    expect(result.presented).toEqual(result.immediate);
    expect(result.documents.disabled).toBe(false);
    expect(help.event).toBe(0);
    expect(help.frame).toBeGreaterThan(0);
  });
}
