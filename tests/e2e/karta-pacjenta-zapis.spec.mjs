import { navigateAsFictionalAccount } from '../support/unlock-fictional-account.mjs';
import { withPreviousHomeRelease } from '../support/home-rollout-server.mjs';
import { expect, test } from '../support/test-czas.mjs';
import { czekajNaWersjeRekordu } from '../support/sejf-czekanie.mjs';

// Rata A z audytu sekcji „Pacjenci" — pomiar na żywym ekranie „Edytuj pacjenta".
//
// P13a: rekord miał pomiar z wieku 5 lat i 6 miesięcy oraz datę urodzenia, z której
//       dziś wychodzi 6 lat i 8 miesięcy. Samo otwarcie edycji i naciśnięcie
//       „Zapisz zmiany" przestawiało wiek zapisanego pomiaru na dzisiejszy: na osi
//       czasu znikał punkt z 66. miesiąca, a pojawiał się zmyślony z 80. — z tym
//       samym wzrostem i masą.
// P13b: formularz trzyma klon rekordu z chwili otwarcia. Zapis po zmianie rekordu
//       na innym urządzeniu kasował tamtą zmianę bez słowa.
//
// Service worker zablokowany z tego samego powodu co w pozostałych plikach e2e:
// przy pierwszej wizycie instaluje się i robi `location.reload()` na `controllerchange`.
test.use({ serviceWorkers: 'block' });

const previousCard = test.extend({ baseURL: withPreviousHomeRelease });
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
  await navigateAsFictionalAccount(page, HASLO, () => page.reload({ waitUntil: 'load' }));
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

test.describe('P13a — zapis edycji nie przestawia wieku pomiaru na dzisiejszy', () => {
  previousCard('wiek zapisany z pomiarem zostaje po otwarciu i zapisaniu edycji', async ({ page }) => {
    await otworzZKontem(page);
    const { patientId } = await zalozPacjenta(page);
    const przed = await stanRekordu(page, patientId);
    expect(przed.user.ageMonths, 'punkt wyjścia: pomiar z 66. miesiąca').toBe(6);

    await otworzEdycje(page, patientId);
    await page.getByRole('button', { name: 'Zapisz zmiany' }).click();
    await czekajNaWersjeRekordu(page, patientId, 2);

    const po = await stanRekordu(page, patientId);
    expect(po.user.age, 'lata pomiaru bez zmian').toBe(5);
    expect(po.user.ageMonths, 'miesiące pomiaru bez zmian').toBe(6);
    expect(po.osCzasu, 'oś czasu bez zmyślonego punktu z dzisiejszego wieku')
      .toEqual(przed.osCzasu);
  });

  test('bez rozjazdu nie ma o co pytać', async ({ page }) => {
    // Kontrola negatywna: modal konfliktu nie może wyskakiwać przy zwykłym zapisie.
    await otworzZKontem(page);
    const { patientId } = await zalozPacjenta(page);
    await otworzEdycje(page, patientId);
    await page.getByRole('button', { name: 'Zapisz zmiany' }).click();
    await expect(page.getByText('Dane pacjenta zmieni')).toHaveCount(0);
  });
});

test.describe('P13b — rozjazd z innym urządzeniem', () => {
  previousCard('zapis na starej kopii pyta i nie kasuje cudzego pomiaru', async ({ page }) => {
    await otworzZKontem(page);
    const { patientId } = await zalozPacjenta(page);
    await otworzEdycje(page, patientId);

    // W międzyczasie inne urządzenie dopisuje pomiar do tego samego rekordu.
    await page.evaluate(async (id) => {
      const rekord = await window.VildaVault.getPatient(id);
      const p = JSON.parse(JSON.stringify(rekord.snapshots[0].payload));
      p.growthBasic.data.measurements.push({ ageMonths: 72, ageYears: 6, height: 118, weight: 21 });
      await window.VildaVault.savePatient(p, { patientId: id, dedup: false });
    }, patientId);

    await page.getByPlaceholder('Nazwisko', { exact: true }).fill('Testowa-Fikcyjna');
    await page.getByRole('button', { name: 'Zapisz zmiany' }).click();

    const modal = page.getByRole('alertdialog');
    await expect(modal, 'rekord zmieniony gdzie indziej — pytamy, nie scalamy po cichu')
      .toBeVisible();
    await expect(modal).toContainText('Pomiary w historii (podstawowe): 1 → 2');

    await modal.getByRole('button', { name: 'Zapisz moje zmiany na aktualnych danych' }).click();
    await czekajNaWersjeRekordu(page, patientId, 3);

    const po = await stanRekordu(page, patientId);
    expect(po.historia.map((m) => m.ageMonths).sort((a, b) => a - b),
      'pomiar z drugiego urządzenia zostaje').toEqual([60, 72]);
    expect(po.user.lastName, 'zmiana z formularza też wchodzi').toBe('Testowa-Fikcyjna');
  });

  previousCard('„Wróć do formularza" niczego nie zapisuje', async ({ page }) => {
    await otworzZKontem(page);
    const { patientId } = await zalozPacjenta(page);
    await otworzEdycje(page, patientId);

    await page.evaluate(async (id) => {
      const rekord = await window.VildaVault.getPatient(id);
      const p = JSON.parse(JSON.stringify(rekord.snapshots[0].payload));
      p.growthBasic.data.measurements.push({ ageMonths: 72, ageYears: 6, height: 118, weight: 21 });
      await window.VildaVault.savePatient(p, { patientId: id, dedup: false });
    }, patientId);

    const ile = async () => page.evaluate(
      (id) => window.VildaVault.getPatient(id).then((r) => r.snapshots.length),
      patientId,
    );
    const przed = await ile();

    await page.getByRole('button', { name: 'Zapisz zmiany' }).click();
    const modal = page.getByRole('alertdialog');
    await modal.getByRole('button', { name: 'Wróć do formularza' }).click();
    await expect(modal).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Zapisz zmiany' }),
      'zostajemy w formularzu').toBeVisible();
    expect(await ile(), 'nic nie doszło do rekordu').toBe(przed);
  });
});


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
