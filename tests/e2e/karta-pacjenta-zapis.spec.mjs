import { expect, test } from '../support/test-czas.mjs';

// Rata A z audytu sekcji „Pacjenci" — pomiar na żywym ekranie „Edytuj pacjenta".
//
// Service worker zablokowany z tego samego powodu co w pozostałych plikach e2e:
// przy pierwszej wizycie instaluje się i robi `location.reload()` na `controllerchange`.
test.use({ serviceWorkers: 'block' });

const HASLO = 'E2e#KartaPacjenta!26aa';

async function otworzZKontem(page) {
  // Bramka regulaminu to modal, który przechwytuje kliknięcia. Akceptacja jest
  // fikcyjna i wyłącznie na potrzeby testu — mierzymy ekran edycji, nie bramkę.
  await page.addInitScript(() => {
    try {
      window.localStorage.setItem(
        'vilda-terms-accepted-v1',
        JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() }),
      );
    } catch (_) { /* brak storage — pomiń */ }
  });
  await page.goto('/index.html', { waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.VildaVault));
  await page.evaluate(
    async (pw) => window.VildaVault.createUser(pw, { label: 'e2e', iterations: 10000 }),
    HASLO,
  );
  // Konto założone z konsoli nie przechodzi przez ekran logowania, więc nakładka
  // zostaje na wierzchu — wchodzimy jeszcze raz, jak przy starcie z zapamiętaną sesją.
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.VildaVault) && window.VildaVault.isUnlocked());
  await page.waitForFunction(
    () => !document.documentElement.classList.contains('vilda-auth-locked'),
  );
  await page.waitForFunction(() => window.VildaAuthUI?.isBootReady());
}

// Pacjent z datą urodzenia sprzed 80 miesięcy i pomiarem zapisanym w 66. miesiącu.
async function zalozPacjenta(page) {
  return page.evaluate(async () => {
    const dzis = new Date();
    const ur = new Date(Date.UTC(dzis.getFullYear(), dzis.getMonth() - 80, 12));
    const dobISO = ur.toISOString().slice(0, 10);
    const wynik = await window.VildaVault.savePatient({
      name: 'Testowy Jan',
      user: {
        lastName: 'Testowy',
        firstName: 'Jan',
        sex: 'M',
        dobISO,
        age: 5,
        ageMonths: 6,
        height: 110,
        weight: 19,
      },
      growthBasic: { data: { measurements: [{ ageMonths: 60, ageYears: 5, height: 105, weight: 17 }] } },
    }, { dedup: false });
    return { patientId: wynik.patientId, snapshotId: wynik.snapshotId, dobISO };
  });
}

const stanRekordu = (page, patientId) => page.evaluate(async (id) => {
  const rekord = await window.VildaVault.getPatient(id);
  const glowa = rekord.snapshots[0];
  const os = await window.VildaVault.listPatientTimelineEvents(id);
  return {
    user: glowa.payload.user,
    osCzasu: (os || [])
      .filter((z) => z && z.type === 'measurement')
      .map((z) => z.ageMonths)
      .sort((a, b) => a - b),
    historia: ((glowa.payload.growthBasic || {}).data || {}).measurements || [],
  };
}, patientId);

async function otworzEdycje(page, patientId) {
  await page.evaluate((id) => window.VildaAuthUI.showPatientEditScreen(id), patientId);
  await expect(page.getByRole('button', { name: 'Zapisz zmiany' })).toBeVisible();
}

const rekordPacjenta = (page, id) => page.evaluate(id => window.VildaVault.getPatient(id), id);

test('zapis niezmienionej kartoteki zachowuje wizytę, jej wiek, oś czasu i historię profilu', async ({ page }) => {
  await otworzZKontem(page);
  const { patientId } = await zalozPacjenta(page);
  const before = await rekordPacjenta(page, patientId);
  const timeline = await stanRekordu(page, patientId);
  await otworzEdycje(page, patientId);
  await page.getByRole('button', { name: 'Zapisz zmiany' }).click();
  await expect(page.getByRole('button', { name: 'Zapisz zmiany' })).toBeHidden();
  const after = await rekordPacjenta(page, patientId);
  expect(after.profile.history).toEqual(before.profile.history);
  expect(after.snapshots).toEqual(before.snapshots);
  expect(after.snapshots[0].payload.user).toMatchObject({ age: 5, ageMonths: 6 });
  expect(await stanRekordu(page, patientId)).toEqual(timeline);
});

test('zmiana nazwiska w kartotece zachowuje wcześniejszy i równolegle dopisany pomiar', async ({ page }) => {
  await otworzZKontem(page);
  const { patientId } = await zalozPacjenta(page);
  await otworzEdycje(page, patientId);
  await page.evaluate(async id => {
    const record = await window.VildaVault.getPatient(id);
    const next = structuredClone(record.snapshots[0].payload);
    next.growthBasic.data.measurements.push({ ageMonths: 72, ageYears: 6, height: 118, weight: 21 });
    await window.VildaVault.savePatient(next, { patientId: id, dedup: false });
  }, patientId);
  const before = await rekordPacjenta(page, patientId);
  await page.locator('.vilda-edit2').getByPlaceholder('Nazwisko', { exact: true }).fill('Testowa-Fikcyjna');
  await page.getByRole('button', { name: 'Zapisz zmiany' }).click();
  await expect(page.getByRole('button', { name: 'Zapisz zmiany' })).toBeHidden();
  const after = await rekordPacjenta(page, patientId);
  expect(after.profile.data.user.lastName).toBe('Testowa-Fikcyjna');
  expect(after.profile.history).toHaveLength(before.profile.history.length + 1);
  expect(after.snapshots).toEqual(before.snapshots);
  const saved = await stanRekordu(page, patientId);
  expect(saved.historia.map(row => row.ageMonths)).toEqual([60, 72]);
  expect(saved.user).toMatchObject({ age: 5, ageMonths: 6 });
});

test('rozbieżna edycja tego samego profilu chroni zdalne nazwisko, lokalny formularz i wizyty', async ({ page }) => {
  await otworzZKontem(page);
  const { patientId } = await zalozPacjenta(page);
  await otworzEdycje(page, patientId);
  const input = page.locator('.vilda-edit2').getByPlaceholder('Nazwisko', { exact: true });
  await input.fill('Lokalne-Fikcyjne');
  await page.evaluate(async id => {
    const { profile } = await window.VildaVault.getPatient(id);
    const data = structuredClone(profile.data);
    data.user.lastName = 'Zdalne-Fikcyjne';
    await window.VildaVault.savePatientProfile({ patientId: id, expectedRevisionId: profile.revisionId, data });
  }, patientId);
  const remote = await rekordPacjenta(page, patientId);
  await page.getByRole('button', { name: 'Zapisz zmiany' }).click();
  const reload = page.getByRole('button', { name: 'Wczytaj aktualną kartotekę' });
  await expect(reload).toBeVisible();
  await expect(page.getByText('Nie zapisano. Kartoteka zmieniła się', { exact: false })).toBeVisible();
  await expect(input).toHaveValue('Lokalne-Fikcyjne');
  expect((await rekordPacjenta(page, patientId)).profile).toEqual(remote.profile);
  await reload.click();
  await expect(input).toHaveValue('Zdalne-Fikcyjne');
  const reloaded = await rekordPacjenta(page, patientId);
  expect(reloaded.profile).toEqual(remote.profile);
  expect(reloaded.snapshots).toEqual(remote.snapshots);
});
