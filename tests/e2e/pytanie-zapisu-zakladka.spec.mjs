import { expect, test } from '../support/test-czas.mjs';
import { createFictionalVault, fictionalPatient, FICTIONAL_VAULT_PASSWORD, readyForPatient, shellFrame, useSavedFixturePlan } from '../support/centile-live-fixture.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';
import { openPatientOverview, openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { fillMeasurement } from '../support/visit-identity-fixture.mjs';

// P-PYTANIE-ZAKLADKA (docs/clinical/ALGORITHMS.md): przejście do innej zakładki przy otwartym pytaniu „Ktoś inny zmienił
// ten rekord…” znaczy „Anuluj zapis”. Przed zmianą zapis zostawał na „Zapisywanie…” i następny nie ruszał.
// Fikcyjny pacjent ur. 17.06.2013; dawkę bisfosfonianu zmieniono w drugim oknie, gdy następna wizyta była już otwarta.
// Testy jednostkowe: tests/unit/okna-zapisu-blokada.test.mjs, U13.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce', chwila: '2026-11-18T13:00:00Z' });
test.setTimeout(240_000);

const BF = 'bisphosTherapyPoints';
const punkt = { id: 'b-1', type: 'continue', dateISO: '2026-05-10', ageYears: 12, ageMonths: 11, weight: 46, indication: 'oi', drug: 'pamifos', dosePerKg: 1,
  cycleDays: 3, infusionMin: 180, lsZ: null, tblhZ: null, fractures: null, heightSds: null, vas: null };
const okno = ramka => ramka.getByRole('alertdialog', { name: 'Ktoś inny zmienił ten rekord po wczytaniu danych' });
const zapisz = async page => (await visibleChromeMenu(page)).getByRole('button', { name: 'Zapisz zmiany', exact: true }).click();
const przejdz = async (page, adres) => (await visibleChromeMenu(page)).locator(`a[href="${adres}"]`).first().click();
const stan = (start, id) => start.evaluate(patientId => { const s = window.VildaHomeEncounter.state(patientId); return [s.busy, s.revision]; }, id);
const wizyty = (start, id) => start.evaluate(async patientId => (await window.VildaVault.getPatientVisits(patientId))
  .map(v => [v.payload.user.weight, v.payload.bisphosTherapyPoints[0].dosePerKg]), id);

async function wizytaZeZmianaGdzieIndziej(page, context) {
  const { frame: start, ids } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true },
    { a: Object.assign(fictionalPatient(), { [BF]: [punkt] }), b: fictionalPatient({ firstName: 'Beata', sex: 'F', age: 12, height: 150, weight: 41 }) });
  await useSavedFixturePlan(start);
  await openPatientOverview(start, ids.a);
  await openVisitAnalysis(start, 'new');
  await page.clock.setSystemTime(new Date(await start.evaluate(() => Date.now()) + 60_000));
  const drugie = await context.newPage();
  await drugie.goto('/index.html', { waitUntil: 'load' });
  await drugie.getByText('Fikcyjny sejf testu panelu siatek', { exact: true }).click();
  const haslo = drugie.locator('#vilda-auth-ui-root input[type=password]');
  await haslo.fill(FICTIONAL_VAULT_PASSWORD);
  await haslo.press('Enter');
  await expect(drugie.locator('#vilda-auth-ui-root .vilda-auth-overlay')).toHaveCount(0, { timeout: 60_000 });
  await readyForPatient(drugie);
  await drugie.evaluate(async id => {
    const vault = window.VildaVault, row = (await vault.getPatientVisits(id))[0], payload = JSON.parse(JSON.stringify(row.payload));
    payload.bisphosTherapyPoints[0].dosePerKg = 0.5;
    await vault.updateSnapshotPayload(id, row.snapshotId, payload, { expectedVisit: { patientId: id, snapshotId: row.snapshotId, visitId: row.visitId,
      revision: row.rev, contentDigest: await vault.visitContentDigest(row.payload), isCurrent: () => true } });
  }, ids.a);
  await drugie.close();
  await fillMeasurement(start, { height: '160.4', weight: '47.6' });
  return { start, id: ids.a };
}

// Zapis skończył się bez śladu w bazie, a wpisane dane czekają jako niezapisane.
async function zapisAnulowany(start, id, ramka) {
  await expect(okno(ramka)).toHaveCount(0);
  await expect.poll(() => stan(start, id), { timeout: 20_000 }).toEqual([false, null]);
  await expect.poll(() => ramka.evaluate(() => window.VildaSaveStatusIndicator.getCurrentDecision().state), { timeout: 20_000 }).toBe('dirty');
  expect(await wizyty(start, id)).toEqual([[46, 0.5]]);
}

async function zapisPrzechodzi(page, start, id, ramka) {
  await zapisz(page);
  await okno(ramka).getByRole('button', { name: 'Przyjmij dane z bazy', exact: true }).click({ timeout: 60_000 });
  await expect.poll(() => stan(start, id), { timeout: 60_000 }).toEqual([false, 0]);
  await expect.poll(() => ramka.evaluate(() => window.VildaSaveStatusIndicator.getCurrentDecision().state), { timeout: 20_000 }).toBe('saved');
  expect(await wizyty(start, id)).toEqual([[47.6, 0.5], [46, 0.5]]);
}

test('Start: wyjście do DocPro przy otwartym pytaniu anuluje zapis, a po powrocie zapis pyta ponownie i się kończy', async ({ page, context }) => {
  const { start, id } = await wizytaZeZmianaGdzieIndziej(page, context);
  await zapisz(page);
  await expect(okno(start)).toBeVisible({ timeout: 60_000 });
  await przejdz(page, 'docpro.html');
  await zapisAnulowany(start, id, start);
  await przejdz(page, 'index.html');
  await start.getByRole('button', { name: 'Wróć do wizyty', exact: true }).click();
  await expect(start.locator('#weight')).toHaveValue('47.6');
  await zapisPrzechodzi(page, start, id, start);
});

test('Start: pytanie, które otwiera się już po wyjściu z zakładki, też anuluje zapis', async ({ page, context }) => {
  const { start, id } = await wizytaZeZmianaGdzieIndziej(page, context);
  // Kartę blokuje zapis w innej karcie przeglądarki, więc pytanie powstaje dopiero w ukrytym Starcie.
  await start.evaluate(patientId => new Promise(gotowe => {
    void navigator.locks.request(`vilda-save-pat:${patientId}`, () => { gotowe(); return new Promise(zwolnij => { window.__zwolnijKarte = zwolnij; }); });
  }), id);
  await zapisz(page);
  await przejdz(page, 'docpro.html');
  await expect.poll(() => start.evaluate(() => window.frameElement.hidden)).toBe(true);
  expect((await stan(start, id))[0], 'zapis nadal czeka na kartę').toBe(true);
  await start.evaluate(() => window.__zwolnijKarte());
  await zapisAnulowany(start, id, start);
});

test('DocPro: wyjście na Start przy otwartym pytaniu anuluje zapis, a po powrocie zapis pyta ponownie i się kończy', async ({ page, context }) => {
  const { start, id } = await wizytaZeZmianaGdzieIndziej(page, context);
  await przejdz(page, 'docpro.html');
  const doc = await shellFrame(page, 'DocPro');
  await useSavedFixturePlan(doc);
  await expect(doc.locator('html')).toHaveAttribute('data-docpro-visit-mode', 'edit', { timeout: 60_000 });
  await zapisz(page);
  await expect(okno(doc)).toBeVisible({ timeout: 60_000 });
  await przejdz(page, 'index.html');
  await zapisAnulowany(start, id, doc);
  await przejdz(page, 'docpro.html');
  await expect(doc.locator('html')).toHaveAttribute('data-docpro-visit-mode', 'edit', { timeout: 60_000 });
  await zapisPrzechodzi(page, start, id, doc);
});
