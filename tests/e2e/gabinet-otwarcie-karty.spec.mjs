import { expect, test } from '@playwright/test';
import { createFictionalVault } from '../support/centile-live-fixture.mjs';

// P-GABINET-OTWARCIE-KARTY (2026-12-03): otwarcie karty z „Ostatnio przyjętych” stosuje zapis
// dwa razy (przyjęte wczytanie i natywne „Odtwórz”), a między nimi przyjmuje datę urodzenia.
// Każdy setter w tych przebiegach przebudowywał „Podsumowanie wyników”, a każda przebudowa
// mierzyła układ formularza: 297 przebudów na jedno otwarcie. Test liczy przebudowy, nie mierzy
// czasu (czas zależy od maszyny). Okno liczenia kończy się z otwarciem karty: na pierwszym
// `vilda:dob-restored` po `vilda:state-restored`. Późniejsze, osobne odświeżenie pól
// z custom-fixes.js (3,2 s po odtworzeniu) nie należy do otwarcia, a na wolnej maszynie
// wpadałoby do okna mierzonego „do ciszy”. Kryterium jest największa liczba przebudów
// w jednym synchronicznym zadaniu: zależy od budowy kodu, a nie od szybkości procesora.
// Test sprawdza też, że zgrupowana prezentacja jest dokładnie tym, co narysowałoby zwykłe,
// natychmiastowe odświeżenie końcowego modelu. Dane fikcyjne.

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
      const counts = window.__gabinetOtwarcie = { summary: 0, burst: 0, maxBurst: 0, restored: false, opened: false };
      document.addEventListener('vilda:state-restored', () => { counts.restored = true; });
      document.addEventListener('vilda:dob-restored', () => { if (counts.restored) counts.opened = true; });
      document.addEventListener('vilda:professional-summary-updated', () => {
        if (counts.opened) return;
        counts.summary++;
        // Mikrozadanie wykona się dopiero po opróżnieniu stosu bieżącego zadania, więc
        // zdarzenia jednego synchronicznego przebiegu trafiają do jednej serii.
        if (!counts.burst) queueMicrotask(() => {
          counts.maxBurst = Math.max(counts.maxBurst, counts.burst);
          counts.burst = 0;
        });
        counts.burst++;
      });
    });
    await row.click();
    await frame.waitForFunction(patientId => {
      const card = document.querySelector('#vhomePatientOverview .vhome-native-patient-card');
      const header = document.querySelector('#vhomeGabinetHeader h1');
      return card?.dataset.homePatientId === patientId && /Antoni/.test(header?.textContent || '')
        && window.VildaHomeEncounter?.state(patientId)?.mode === 'browse' && !window.VildaDobAge.restorePending()
        && window.__gabinetOtwarcie.opened;
    }, ids.a, { timeout: 90_000 });

    const result = await frame.evaluate(() => {
      const summary = document.getElementById('currentSummaryContent');
      const view = () => ({ lines: window.getFormattedProfessionalSummaryLines(), html: summary.innerHTML });
      const { summary: renders, maxBurst } = window.__gabinetOtwarcie;
      const presented = view();
      // Zwykłe odświeżenie końcowego modelu poza odtwarzaniem rysuje natychmiast.
      let after = 0;
      const count = () => { after++; };
      document.addEventListener('vilda:professional-summary-updated', count);
      window.updateProfessionalSummaryCard();
      document.removeEventListener('vilda:professional-summary-updated', count);
      return { renders, maxBurst, after, presented, immediate: view() };
    });
    expect(result.presented.lines.length).toBeGreaterThan(0);
    expect(result.maxBurst).toBeLessThanOrEqual(12);
    expect(result.renders).toBeLessThanOrEqual(60);
    expect(result.after).toBe(1);
    expect(result.presented).toEqual(result.immediate);
  });
}
