import { expect, test } from '../support/test-czas.mjs';
import { loadPatient } from '../support/centile-live-fixture.mjs';
import {
  computeSga,
  expectNoSgaOverflow,
  expectSgaValues,
  goToSgaCard,
  openSgaFixture,
  openStatusCard,
  reloadSavedSga,
  saveSga,
  SGA_DIALOG,
  SGA_INPUT,
  SGA_TILE
} from '../support/karta-pacjenta-sga.mjs';

test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' });
test.setTimeout(120_000);

for (const route of ['index', 'docpro', 'app']) {
  test(`${route}: zapisane obliczenie SGA jest czytelne w Statusie i szczegółach bez zmiany danych`, async ({ page }) => {
    const fixture = await openSgaFixture(page, { shell: route === 'app' });
    const birth = await computeSga(fixture.frame);
    const saved = await saveSga(fixture.frame, fixture.ids.a);
    const { owner, card } = await goToSgaCard(page, fixture, route);
    await expect(card.locator(SGA_TILE)).toContainText('SGA');
    await expect(card.locator(SGA_TILE)).toContainText('Tak');
    await card.locator(SGA_TILE).scrollIntoViewIfNeeded();
    await page.screenshot({ path: test.info().outputPath(`${route}-patient-sga-card.png`) });
    await card.locator(SGA_TILE).click();
    await expect(owner.getByRole('dialog', { name: 'SGA — dane urodzeniowe' })).toBeVisible();
    await expectSgaValues(owner);
    await expect(owner.locator(`${SGA_DIALOG} time[data-sga-assessed]`)).toHaveAttribute('datetime', birth.assessment.computedAtISO);
    await expectNoSgaOverflow(page, owner);
    await page.screenshot({ path: test.info().outputPath(`${route}-patient-sga-dialog.png`) });
    await owner.locator(`${SGA_DIALOG} [data-sga-return]`).click();
    await expect(owner.locator(SGA_DIALOG)).not.toBeVisible();
    await expect(card.locator(SGA_TILE)).toBeFocused();
    expect(await owner.evaluate(id => window.VildaVault.getPatient(id), fixture.ids.a)).toEqual(saved);
  });
}

test('stare dane urodzeniowe wymagają oceny, brak danych nie tworzy kafelka i pacjent B nic nie dziedziczy', async ({ page }) => {
  const fixture = await openSgaFixture(page);
  await computeSga(fixture.frame);
  await saveSga(fixture.frame, fixture.ids.a);
  const legacyId = await fixture.frame.evaluate(async birth => (await window.VildaVault.savePatient({
    name: 'Fikcyjny StarszySGA', user: { lastName: 'Fikcyjny', firstName: 'StarszySGA', sex: 'M', age: 6, ageMonths: 2, height: 108, weight: 16 },
    birth: { ...birth, sourceChoice: 'niklasson', sourceKeys: ['niklasson'], hasComputed: true },
  }, { dedup: false })).patientId, SGA_INPUT);
  await openStatusCard(fixture.frame, legacyId);
  const legacyTile = fixture.frame.locator(SGA_TILE);
  await expect(legacyTile).toContainText('Do oceny');
  await legacyTile.click();
  const dialog = fixture.frame.locator(SGA_DIALOG);
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('[data-sga-sds] .vilda-sga-sds-value')).toHaveText(['—', '—', '—']);
  await expect(dialog).not.toContainText(/[−-]3,13|[−-]3,48/);
  await dialog.locator('[data-sga-return]').click();
  await openStatusCard(fixture.frame, fixture.ids.b);
  await expect(fixture.frame.locator(SGA_TILE)).toHaveCount(0);
  await loadPatient(fixture.frame, fixture.ids.b, 'restore');
  expect(await fixture.frame.evaluate(() => window.collectUserData().birth)).toBeNull();
  const captured = await fixture.frame.evaluate(() => window.vildaSgaBirthPersistApi.captureStateReadOnly());
  expect(captured.assessment).toBeFalsy();
  expect(captured.weeks).toBe('');
  expect(captured.weight).toBe('');
});

test('szczegóły zachowują porównanie trzech źródeł; sam Malewski nie daje fałszywego „Nie”', async ({ page }) => {
  const fixture = await openSgaFixture(page);
  await computeSga(fixture.frame, { sources: ['niklasson', 'intergrowth', 'malewski'] });
  await saveSga(fixture.frame, fixture.ids.a);
  await openStatusCard(fixture.frame, fixture.ids.a);
  await fixture.frame.locator(SGA_TILE).click();
  const dialog = fixture.frame.locator(SGA_DIALOG);
  for (const source of ['niklasson', 'intergrowth', 'malewski']) {
    await expect(dialog.locator(`[data-sga-source="${source}"]`)).toBeVisible();
  }
  await expectSgaValues(fixture.frame);
  await dialog.locator('[data-sga-return]').click();
  await reloadSavedSga(fixture.frame, fixture.ids.a);
  await computeSga(fixture.frame, { inputs: { ...SGA_INPUT, weeks: '40', days: '0', weight: '3400', length: '51', head: '35' }, sources: ['malewski'] });
  await saveSga(fixture.frame, fixture.ids.a);
  await openStatusCard(fixture.frame, fixture.ids.a);
  await expect(fixture.frame.locator(SGA_TILE)).toContainText('Do oceny');
  await fixture.frame.locator(SGA_TILE).click();
  await expect(dialog.locator('[data-sga-source]')).toHaveCount(1);
  await expect(dialog.locator('[data-sga-source="malewski"]')).toBeVisible();
  await expect(dialog.locator('[data-sga-metric="length"]')).toContainText(/niedostępn|brak/i);
});

// P-SGA-KAFEL-NORMY (zgłoszenie i decyzja właściciela 2026-11-23): dziecko z samą masą
// urodzeniową, SGA według Malewskiego. INTERGROWTH daje dokładnie −2,00 SDS (próg jest ostry:
// < −2), więc nie SGA. Kafel pokazywał „Do oceny / Niepełna ocena dla części norm” i chował
// wynik dodatni; teraz czerwone „Tak” z nazwą normy i parametru.
test('sama masa: SGA wg Malewskiego daje „Tak” z nazwą normy, choć INTERGROWTH nie', async ({ page }) => {
  const fixture = await openSgaFixture(page);
  await computeSga(fixture.frame, {
    inputs: { sex: 'female', weeks: '33', days: '0', weight: '1150', length: '', head: '' },
    sources: ['intergrowth', 'malewski']
  });
  await saveSga(fixture.frame, fixture.ids.a);
  await openStatusCard(fixture.frame, fixture.ids.a);
  const tile = fixture.frame.locator(SGA_TILE);
  await expect(tile.locator('.vilda-patient-stat-value')).toHaveText('Tak');
  await expect(tile.locator('.vilda-patient-stat-sub')).toHaveText('wg 1 z 2 norm: Malewski (masa)');
  await expect(tile).toHaveClass(/vilda-patient-stat--alert/);
  await tile.click();
  const dialog = fixture.frame.locator(SGA_DIALOG);
  await expect(dialog.locator('.vilda-sga-conclusion')).toContainText('SGA: Tak');
  await expect(dialog.locator('.vilda-sga-conclusion')).toContainText('wg 1 z 2 norm: Malewski (masa)');
  await expect(dialog.locator('[data-sga-source="intergrowth"]')).toBeVisible();
  await expect(dialog.locator('[data-sga-source="malewski"]')).toBeVisible();
});

test('wczytanie nie odmładza daty oceny; zmiana wejścia bez Oblicz nie prezentuje starego SDS', async ({ page }) => {
  const fixture = await openSgaFixture(page);
  const birth = await computeSga(fixture.frame);
  await saveSga(fixture.frame, fixture.ids.a);
  await reloadSavedSga(fixture.frame, fixture.ids.a);
  const restored = await fixture.frame.evaluate(() => window.vildaSgaBirthPersistApi.captureStateReadOnly());
  expect(restored.assessment.computedAtISO).toBe(birth.assessment.computedAtISO);
  await fixture.frame.evaluate(() => {
    const card = document.getElementById('sgaBirthCard');
    if (!card.style.display || card.style.display === 'none') document.getElementById('toggleSgaBirth').click();
  });
  await fixture.frame.locator('#sgaBirthWeight').fill('1710');
  await fixture.frame.locator('#sgaBirthWeight').blur();
  await saveSga(fixture.frame, fixture.ids.a);
  await openStatusCard(fixture.frame, fixture.ids.a);
  await expect(fixture.frame.locator(SGA_TILE)).toContainText('Do oceny');
  await fixture.frame.locator(SGA_TILE).click();
  await expect(fixture.frame.locator(`${SGA_DIALOG} [data-sga-sds] .vilda-sga-sds-value`)).toHaveText(['—', '—', '—']);
  await expect(fixture.frame.locator(SGA_DIALOG)).not.toContainText(/[−-]3,13/);
});

