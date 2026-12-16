import { ADRES_WORKERA, podlaczAtrapeDoKontekstu } from './atrapa-workera-route.mjs';
import { utworzAtrapeWorkera } from './atrapa-workera-sync.mjs';

// Pełna atrapa sprawdza konto, żądanie potwierdzenia wersji oraz skrót
// zaszyfrowanej kopii przy zapisie. Rozliczenia są poza jej modelem.
export async function serwerSynchronizacji(context, baseURL, zegar = Date.now) {
  const serwer = utworzAtrapeWorkera({ originy: [new URL(baseURL).origin], eventsEnabled: true, zegar });
  await podlaczAtrapeDoKontekstu(context, serwer);
  await context.route(`${ADRES_WORKERA}/**/{entitlement,trial}*`, (route) =>
    route.fulfill({ json: { plan: 'free' } }));
  await context.routeWebSocket(/vilda-sync\.maciej-4b9\.workers\.dev/, (ws) => ws.close());
  return serwer;
}

// Kopiujemy wyłącznie fikcyjny profil, w pamięci. Zapis na drugim
// urządzeniu powstaje w normalnym sejfie, a nie przez zmianę identyfikatorów
// w podpisanym eksporcie pierwszego. Żadne żądanie nie opuszcza localhost.
export async function naDrugimProfilu(page, haslo, wykonaj) {
  const userId = await page.evaluate(() => window.VildaVault.getCurrentUser().userId);
  const origin = new URL(page.url()).origin;
  const profil = await page.context().browser().newContext({
    baseURL: origin, storageState: await page.context().storageState({ indexedDB: true }), serviceWorkers: 'block',
  });
  try {
    await profil.route('**/*', (route) => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    const druga = await profil.newPage();
    await druga.goto('/tests/fixtures/service-worker-runner.html');
    for (const skrypt of ['vilda_init', 'vilda_crypto', 'vilda_sync_epoch', 'vilda_patient_record_crypto', 'vilda_patient_record_history', 'vilda_vault']) {
      await druga.addScriptTag({ url: `/${skrypt}.js` });
    }
    await druga.evaluate(([id, pw]) => window.VildaVault.unlockUser(id, pw), [userId, haslo]);
    return await wykonaj(druga);
  } finally {
    await profil.close();
  }
}
