import { expect, test } from '../support/test-czas.mjs';
import { fictionalPatient, FICTIONAL_VAULT_PASSWORD, readyForPatient, renewFictionalPlan, shellFrame } from '../support/centile-live-fixture.mjs';
import { choosePatient, createWorkspacePatient } from '../support/gabinet-patient-fixture.mjs';
import { czekajNaHistorie, wybierzZakladkeKarty } from '../support/karta-czekanie.mjs';

// P-PRO-HISTORY „Odzyskanie pomiarów z wcześniejszej wizyty” (EDM pkt 51). Najnowsza wizyta osoby dorosłej straciła tabelę
// „Wzrastanie”. Lekarz widzi w Karcie, czego w niej nie ma, i wybiera, co wraca. Prawdziwy sejf, osoby fikcyjne.
test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' }, chwila: '2026-12-18T10:00:00Z' });
test.setTimeout(240_000);

const uid = n => `m-${String(n).padStart(8, '0')}-aaaa-4aaa-8aaa-aaaaaaaaaaaa`;
const ROWS = [[84, 123.6, 23.9, '2015-06-18'], [108, 135, 29.9, '2017-06-18'], [120, 141, 33, '2018-06-18'], [144, 153, 40, '2020-06-18']]
  .map(([ageMonths, height, weight, dateISO], i) => ({ ageMonths, ageYears: ageMonths / 12, height, weight, uid: uid(i + 1), dateISO,
    ...(ageMonths === 120 ? { boneAgeYears: 9.5 } : {}) }));
const WYJASNIENIE = 'Tych pomiarów nie ma w najnowszej wizycie (17.12.2026). Mógł je pominąć błąd programu przy zapisie wizyty osoby dorosłej. '
  + 'Mogły też zostać celowo usunięte albo poprawione. Program tego nie rozróżnia.';
const CZESC = 'Pozostałe pomiary z tej listy nie pojawią się ponownie. Zostaną we wcześniejszej wizycie.';
const NIC = 'Ta lista nie pojawi się ponownie. Pomiary zostaną we wcześniejszej wizycie.';

// Urodzona 17.06.2008. Wizyta 17.05.2026 (17 lat 11 mies.) ma pomiary z dzieciństwa w obu historiach.
function patient() {
  const payload = fictionalPatient({ firstName: 'Joanna', age: 17, sex: 'F', height: 165, weight: 58 });
  delete payload.chartCreator;
  Object.assign(payload.user, { ageMonths: 11, dobISO: '2008-06-17', measuredAtISO: '2026-05-17' });
  Object.assign(payload.advanced.data, { currentAgeMonths: 215, measurements: structuredClone(ROWS) });
  for (const owner of [payload.advanced, payload.advanced.data]) { delete owner.motherHeight; delete owner.fatherHeight; }
  payload.intake = { estKcalPerDay: 1900, pal: '1.6', history: ROWS.map(({ boneAgeYears, ...row }) => row) };
  return payload;
}

// Wizyta 17.12.2026 (18 lat 6 mies.) i jej korekta zapisana jak przed poprawką: bez tabeli „Wzrastanie”. W „Spożyciu”
// pomiar z 7 lat ma inny wzrost, a pomiaru z 12 lat nie ma. Punkty leczenia GH podaje test.
async function chart(page, ghTherapyPoints = null, shell = true) {
  await page.route(url => url.protocol.startsWith('http') && url.hostname !== '127.0.0.1', route => route.abort());
  const { frame: first, id } = await createWorkspacePatient(page, patient(), { shell, secondPatient: true });
  await first.evaluate(async ([patientId, points]) => {
    const vault = window.VildaVault, payload = structuredClone((await vault.getLatestSnapshot(patientId)).payload);
    delete payload._visitCorrection;
    payload.visit = { version: 1, visitId: crypto.randomUUID(), clinicalDateISO: '2026-12-17', createdAtISO: new Date().toISOString(), origin: 'explicit' };
    payload.timestampISO = new Date().toISOString();
    Object.assign(payload.user, { age: 18, ageMonths: 6, weight: 60, measuredAtISO: '2026-12-17' });
    payload.intake.history = payload.intake.history.filter(row => row.ageMonths !== 144);
    payload.intake.history.find(row => row.ageMonths === 84).height = 124;
    const { snapshotId } = await vault.savePatient(payload, { patientId, dedup: false });
    const corrected = structuredClone((await vault.getLatestSnapshot(patientId)).payload);
    corrected.advanced = { ...corrected.advanced, data: null };
    corrected.user.weight = 61;
    if (points) corrected.ghTherapyPoints = points;
    await vault.updateSnapshotPayload(patientId, snapshotId, corrected, { preserveSavedAt: true });
  }, [id, ghTherapyPoints]);
  await page.reload({ waitUntil: 'load' });
  const frame = shell ? await shellFrame(page) : page;
  await readyForPatient(frame);
  await choosePatient(frame, 'Joanna');
  return { frame, id, button: frame.getByRole('button', { name: 'Pomiary z wcześniejszej wizyty', exact: true }),
    dialog: frame.getByRole('dialog', { name: 'Pomiary z wcześniejszej wizyty', exact: true }) };
}
// Zapisane wizyty od najnowszej: masa, rewizja i pomiary z obu historii.
const saved = (frame, id) => frame.evaluate(async patientId => (await window.VildaVault.getPatient(patientId)).snapshots
  .map(({ payload, rev }) => ({ weight: payload.user.weight, rev,
    growth: (payload.advanced?.data?.measurements || []).map(row => [row.ageMonths, row.height, row.weight, row.boneAgeYears ?? null]),
    intake: (payload.intake?.history || []).map(row => [row.ageMonths, row.height, row.weight]) })), id);
const tekst = async locator => (await locator.innerText()).replace(/\u00a0/g, ' ').split(/\n+/).map(line => line.trim()).filter(Boolean);
const menu = async (frame, weight, name) => {
  await wybierzZakladkeKarty(frame, 'timeline');
  await czekajNaHistorie(frame);
  const actions = frame.locator('.vilda-patient-timeline-list').getByRole('button', { name: 'Akcje dla pomiaru', exact: true });
  await actions.locator('..').filter({ hasText: weight }).getByRole('button', { name: 'Akcje dla pomiaru', exact: true }).click();
  await frame.locator('.vilda-timeline-measure-menu').getByRole('button', { name, exact: true }).click();
};

test('komputer: „Zdecyduję później” niczego nie zmienia, a dwa wybrane pomiary wracają i można je poprawić', async ({ page }) => {
  const { frame, id, button, dialog } = await chart(page);
  await expect(button).toBeVisible({ timeout: 40_000 });
  const before = await saved(frame, id);
  expect(before.map(visit => visit.growth.length)).toEqual([0, 4]);

  await button.focus();
  await page.keyboard.press('Enter');
  await expect(dialog).toBeVisible();
  expect(await tekst(dialog)).toEqual(['Pomiary z wcześniejszej wizyty', WYJASNIENIE,
    'Zaznacz pomiary, które mają wrócić do historii pacjenta. Wcześniejsza wizyta się nie zmieni.', 'Wizyta z 17.05.2026',
    '18.06.2015 · 7 lat 0 mies. · 123,6 cm · 23,9 kg',
    'W „Szacowanym spożyciu energii” ten pomiar jest zapisany inaczej: 18.06.2015 · 7 lat 0 mies. · 124 cm · 23,9 kg. Mógł zostać celowo poprawiony, dlatego program go nie doda.',
    '18.06.2017 · 9 lat 0 mies. · 135 cm · 29,9 kg', '18.06.2018 · 10 lat 0 mies. · 141 cm · 33 kg · Wiek kostny (lata) 9,5',
    '18.06.2020 · 12 lat 0 mies. · 153 cm · 40 kg', 'Sprawdź przed dodaniem. Ten pomiar mógł zostać celowo usunięty albo poprawiony.',
    '17.05.2026 · 17 lat 11 mies. · 165 cm · 58 kg', CZESC, 'Zdecyduję później', 'Dodaj zaznaczone (3)']);
  const boxes = dialog.getByRole('checkbox');
  expect(await boxes.evaluateAll(list => list.map(box => box.checked))).toEqual([true, true, false, true]);

  // Klawiatura: Esc zamyka okno i wraca na przycisk. Tak samo „Zdecyduję później”.
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(button).toBeFocused();
  await page.keyboard.press('Enter');
  await dialog.getByRole('button', { name: 'Zdecyduję później', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(button).toBeFocused();
  expect(await saved(frame, id)).toEqual(before);

  await button.click();
  // „Wyloguj się” pyta o zmienione zaznaczenia i o zapis w toku, a nie o samo otwarte okno (P-WYLOGUJ-PYTANIE).
  const niezapisane = () => dialog.evaluate(node => node.vildaUnsaved());
  expect(await niezapisane()).toBe(false);
  await boxes.nth(3).uncheck();
  expect(await niezapisane()).toBe(true);
  await boxes.nth(3).check();
  expect(await niezapisane()).toBe(false);
  await frame.evaluate(() => {
    const zapisz = window.VildaVault.recoverGrowthHistory;
    window.VildaVault.recoverGrowthHistory = async () => { window.VildaVault.recoverGrowthHistory = zapisz;
      window.__wTrakcie = document.getElementById('gbGrowthReview').vildaUnsaved(); throw new Error('Fikcyjna odmowa zapisu.'); };
  });
  await dialog.getByRole('button', { name: 'Dodaj zaznaczone (3)', exact: true }).click();
  await expect(dialog.getByRole('status')).toHaveText('Fikcyjna odmowa zapisu.', { timeout: 40_000 });
  expect([await frame.evaluate(() => window.__wTrakcie), await niezapisane()]).toEqual([true, false]);
  await dialog.getByRole('button', { name: 'Zdecyduję później', exact: true }).click();
  await button.click();
  await boxes.nth(3).uncheck();
  await dialog.getByRole('button', { name: 'Dodaj zaznaczone (2)', exact: true }).click();
  await expect(frame.locator('.vilda-dymek').filter({ hasText: 'Dodano pomiary: 2. Są w zakładce „Historia”.' })).toBeVisible({ timeout: 40_000 });
  await expect(dialog).toBeHidden();
  await expect(button).toBeHidden();
  // Przycisku już nie ma, więc klawiatura zaczyna od wybranej zakładki pacjenta.
  await expect(frame.locator('#vhomeGabinetHeader [role="tab"][aria-selected="true"]')).toBeFocused();
  const [head, earlier] = await saved(frame, id);
  expect(head).toEqual({ ...before[0], rev: before[0].rev + 1, growth: [[108, 135, 29.9, null], [120, 141, 33, 9.5]] });
  expect(earlier).toEqual(before[1]);
  await czekajNaHistorie(frame);
  await expect(frame.locator('.vilda-patient-timeline-list')).toContainText('135 cm');
  await expect(frame.locator('.vilda-patient-timeline-list')).toContainText('141 cm');

  // Odzyskany pomiar poprawia się i usuwa w Karcie razem z kopią w „Spożyciu”.
  await menu(frame, '33 kg', 'Edytuj');
  const correction = frame.locator('.vilda-quick-measure-overlay');
  await correction.locator('input[inputmode=decimal]').nth(1).fill('34');
  await correction.getByRole('button', { name: 'Zapisz korektę', exact: true }).click();
  await expect(correction).toBeHidden();
  await expect.poll(async () => (await saved(frame, id))[0]).toMatchObject({ growth: [[108, 135, 29.9, null], [120, 141, 34, 9.5]],
    intake: [[84, 124, 23.9], [108, 135, 29.9], [120, 141, 34]] });
  // „Historia” odświeża się po korekcie. Menu następnego pomiaru otwieramy dopiero na nowej liście.
  await expect(frame.locator('.vilda-patient-timeline-list')).toContainText(/34\s?kg/u);
  page.once('dialog', question => question.accept());
  await menu(frame, /29[.,]9 kg/u, 'Usuń pomiar');
  await expect.poll(async () => (await saved(frame, id))[0]).toMatchObject({ weight: 61, growth: [[120, 141, 34, 9.5]], intake: [[84, 124, 23.9], [120, 141, 34]] });
  await expect(button).toBeHidden();
});

test('telefon 390 px: okno i jego przyciski mieszczą się na ekranie, a „Nie dodawaj żadnego pomiaru” zamyka sprawę', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  // Punkt leczenia GH z 12 lat ma inną masę niż pomiar z wcześniejszej wizyty.
  const { frame, id, button, dialog } = await chart(page,
    [{ id: 'fikcyjny-gh', type: 'start', ageYears: 12, ageMonths: 0, height: 153, weight: 39, dose: 0.03, dateISO: '2020-06-18' }]);
  await expect(button).toBeVisible({ timeout: 40_000 });
  const before = await saved(frame, id);
  await button.click();
  await expect(dialog).toBeVisible();
  // Program pokazuje obie wartości. Punktu leczenia nie poprawia się w „Historii”, więc okno tam nie odsyła.
  const lines = await tekst(dialog), row = lines.indexOf('18.06.2020 · 12 lat 0 mies. · 153 cm · 40 kg');
  expect(lines[row + 1]).toBe('W najnowszej wizycie jest już pomiar z tego wieku: 18.06.2020 · 12 lat 0 mies. · 153 cm · 39 kg. Drugi nie zostanie dodany.');
  await expect(dialog.getByRole('checkbox')).toHaveCount(3);
  for (const box of await dialog.getByRole('checkbox').all()) await box.uncheck();
  await expect(dialog.getByRole('status')).toHaveText(NIC);
  const none = dialog.getByRole('button', { name: 'Nie dodawaj żadnego pomiaru', exact: true });
  await none.scrollIntoViewIfNeeded();
  expect(await dialog.evaluate(node => [document.documentElement, node].every(item => item.scrollWidth <= item.clientWidth))).toBe(true);
  // Dolny pasek powłoki jest schowany, dopóki okno jest otwarte, więc nie zasłania przycisków.
  await expect(page.locator('#mobileBottomDock')).toBeHidden();
  await expect(none).toBeInViewport({ ratio: 1 });
  const { y, height } = await none.boundingBox();
  expect(y + height).toBeLessThanOrEqual(844);
  await none.click();
  await expect(frame.locator('.vilda-dymek').filter({ hasText: 'Zapisano decyzję. Nie dodano żadnego pomiaru.' })).toBeVisible({ timeout: 40_000 });
  await expect(button).toBeHidden();
  // Zaznaczanie w oknie zaraz po otwarciu karty nie jest zmianą formularza: karta otwiera się bez pytania o zmiany.
  await expect.poll(() => frame.evaluate(() => window.VildaSaveStatusIndicator.getCurrentDecision().state), { timeout: 40_000 }).toBe('saved');
  await expect(frame.locator('.vug[role="dialog"]')).toHaveCount(0);
  expect(await saved(frame, id)).toEqual([{ ...before[0], rev: before[0].rev + 1 }, before[1]]);

  // Lista nie wraca także po ponownym otwarciu karty.
  await page.reload({ waitUntil: 'load' });
  const again = await shellFrame(page);
  await readyForPatient(again);
  await choosePatient(again, 'Joanna');
  expect(await again.evaluate(patientId => window.VildaVault.getMissingGrowthHistory(patientId, { isCurrent: () => true }), id)).toBeNull();
  await expect(again.locator('[data-missing-growth]')).toBeHidden();
});

const dodajTrzy = async (frame, id, button, dialog) => {
  await dialog.getByRole('button', { name: 'Dodaj zaznaczone (3)', exact: true }).click();
  await expect(frame.locator('.vilda-dymek').filter({ hasText: 'Dodano pomiary: 3. Są w zakładce „Historia”.' })).toBeVisible({ timeout: 40_000 });
  expect((await saved(frame, id))[0].growth).toEqual([[108, 135, 29.9, null], [120, 141, 33, 9.5], [215, 165, 58, null]]);
  await expect(button).toBeHidden();
};

test('po odmowie zapisu i zamknięciu okna przycisk otwiera listę odczytaną od nowa', async ({ page }) => {
  const { frame, id, button, dialog } = await chart(page, null, false);
  await expect(button).toBeVisible({ timeout: 40_000 });
  const before = await saved(frame, id);
  await button.click();
  // W drugim oknie przypięto wcześniejszą wizytę. Najnowsza ma tę samą rewizję, ale lista jest już nieaktualna.
  await frame.evaluate(async patientId => {
    const [, earlier] = await window.VildaVault.getPatientVisits(patientId);
    await window.VildaVault.setSnapshotPinned(patientId, earlier.snapshotId, true);
  }, id);
  await dialog.getByRole('button', { name: 'Dodaj zaznaczone (3)', exact: true }).click();
  await expect(dialog.getByRole('status')).toHaveText('Wizyta uległa zmianie. Otwórz ją ponownie z historii.', { timeout: 40_000 });
  expect((await saved(frame, id)).map(visit => visit.growth)).toEqual(before.map(visit => visit.growth));
  await dialog.getByRole('button', { name: 'Zdecyduję później', exact: true }).click();
  await expect(dialog).toBeHidden();
  await button.click();
  await dodajTrzy(frame, id, button, dialog);
});

test('blokada sejfu zamyka okno, a po zalogowaniu na tej samej stronie lista jest odczytana od nowa', async ({ page }) => {
  const { frame, id, button, dialog } = await chart(page, null, false);
  await expect(button).toBeVisible({ timeout: 40_000 });
  await button.click();
  await expect(dialog.getByRole('checkbox')).toHaveCount(4);
  // Osobno otwarta strona Start zostaje po blokadzie w tym samym dokumencie, a sesja sejfu po zalogowaniu jest nowa.
  await page.evaluate(() => { window.__tenSamDokument = true; window.VildaVault.lock(); });
  await expect(dialog).toBeHidden();
  await expect(button).toBeHidden();
  // Prawdziwe konto PRO ma po blokadzie zapisany token planu. Fikcyjny plan wraca więc razem z odblokowaniem:
  // bez niego strona przeładowałaby się jak na koncie bez PRO, zanim test zdążyłby go ustawić.
  await page.evaluate(() => {
    const plan = () => {
      if (!window.VildaVault.isUnlocked()) return;
      for (const event of events) window.removeEventListener(event, plan, true);
      window.useFictionalPlan(window.VildaProAccess).setPlan('pro', '2099-12-31T23:59:59.000Z');
    };
    const events = ['vilda:auth-boot-settled', 'vilda:auth-hidden', 'vilda:auth-loaded', 'vilda:guest-mode-changed',
      'vilda:session-changed', 'vilda:user-state-cleared', 'vildaProAccessChanged', 'vilda:initial-main-session-restore-settled'];
    for (const event of events) window.addEventListener(event, plan, true);
  });
  const login = page.locator('#vilda-auth-ui-root');
  await login.getByRole('button', { name: /Fikcyjny sejf testu panelu siatek/u }).click();
  await login.locator('input[type=password]').fill(FICTIONAL_VAULT_PASSWORD);
  await login.getByRole('button', { name: 'Zaloguj się', exact: true }).click();
  await renewFictionalPlan(page);
  await readyForPatient(page);
  await choosePatient(frame, 'Joanna');
  expect(await page.evaluate(() => window.__tenSamDokument)).toBe(true);
  await expect(button).toBeVisible({ timeout: 40_000 });
  await button.click();
  await dodajTrzy(frame, id, button, dialog);
});
