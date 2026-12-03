import { devices } from '@playwright/test';

/**
 * Strona w pełnym Chromium (nie w Chrome Headless Shell), z tym samym serwerem, językiem, strefą, oknem 1440 × 1000,
 * zablokowanym SW i zegarem ustawionym na chwilę testu (jak fikstura `zegarStrony` z test-czas.mjs).
 *
 * Powłoka bez okna (Chrome Headless Shell, domyślna w trybie bez okna, także w CI) nie odbiera fokusu oknu, gdy inna
 * strona wychodzi na wierzch: document.hasFocus() zostaje true. Testy „okna przeglądarki w tle” potrzebują prawdziwego
 * fokusu okna, a kanał przeglądarki da się zmienić tylko dla całego pliku (test.use({ channel }) wymusza nowy worker),
 * więc ta pomocnicza funkcja uruchamia osobną przeglądarkę w samym teście — jak jednorazowe-bez-przywracania.spec.mjs
 * i usun-konto-karty-pamiec.spec.mjs. Lokalnie z PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH (pełny Chrome) — ta ścieżka.
 */
export async function naPelnymChromium({ playwright, launchOptions, baseURL, chwila }, cialo) {
  const lo = launchOptions || {};
  const przegladarka = await playwright.chromium.launch({ ...lo, channel: lo.executablePath ? undefined : 'chromium' });
  try {
    const kontekst = await przegladarka.newContext({ ...devices['Desktop Chrome'], viewport: { width: 1440, height: 1000 },
      baseURL, locale: 'pl-PL', timezoneId: 'Europe/Warsaw', serviceWorkers: 'block' });
    const strona = await kontekst.newPage();
    await strona.clock.install({ time: new Date(chwila) });
    await strona.clock.resume();
    return await cialo(strona);
  } finally {
    await przegladarka.close();
  }
}
