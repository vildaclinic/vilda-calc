import { expect, test } from '@playwright/test';
import { prepareGabinet, choosePatient } from '../support/gabinet-patient-fixture.mjs';
import { cardHeaderCompact, runCardAction } from '../support/gabinet-visit-navigation.mjs';
import { NATIVE, ROOT, showCardTab } from '../support/leczenie-wariant-a.mjs';

test.use({ serviceWorkers: 'block', actionTimeout: 20_000, contextOptions: { reducedMotion: 'reduce' } });
test.setTimeout(180_000);

const headerOf = frame => frame.locator('#vhomeGabinetHeader');

async function expectNoTrashAction(header) {
  const options = header.getByRole('button', { name: 'Opcje', exact: true });
  await expect(options).toBeVisible();
  await options.click();
  await expect(header.locator('[data-trash-visit]')).toBeHidden();
  await expect(header.getByRole('tab', { name: 'Historia wizyt', exact: true })).toBeVisible();
  await options.click();
  await expect(options).toHaveAttribute('aria-expanded', 'false');
}

async function editVisit(frame, visitId) {
  const header = headerOf(frame);
  await header.getByRole('tab', { name: 'Historia wizyt', exact: true }).click();
  const history = frame.locator('#vhomeVisitHistory');
  await history.getByRole('button', { name: 'Lista', exact: true }).click();
  await history.locator(`.vhs-list button[data-visit-id="${visitId}"]`).click();
  const detail = frame.locator('#vhomeVisitDetail');
  await detail.getByRole('button', { name: 'Edytuj wizytę', exact: true }).click();
  // P-NAGLOWKI-TELEFON-A: a phone shows the open visit's actions in the header pill's popover.
  if (await cardHeaderCompact(frame)) await frame.waitForFunction(() => {
    const id = sessionStorage.getItem('vildaCurrentPatientId'), state = id && window.VildaHomeEncounter.state(id);
    return state?.mode === 'edit' && !state.busy;
  }, null, { timeout: 15_000 });
  else await expect(header.getByRole('button', { name: 'Zakończ wizytę', exact: true })).toBeEnabled({ timeout: 15_000 });
}

async function openTrashConfirmation(frame) {
  const header = headerOf(frame);
  await header.getByRole('button', { name: 'Opcje', exact: true }).click();
  await header.getByText('Przenieś wizytę do kosza', { exact: true }).click();
  await expect(header.getByRole('button', { name: 'Opcje', exact: true })).toHaveAttribute('aria-expanded', 'false');
  return frame.getByRole('dialog', { name: 'Przenieść wizytę do kosza?' });
}

async function restoreVisit(frame, expectedDate) {
  const header = headerOf(frame);
  await header.getByRole('tab', { name: 'Historia wizyt', exact: true }).click();
  await frame.locator('#vhomeVisitHistory').getByRole('button', { name: 'Kosz wizyt', exact: true }).click();
  const trash = frame.getByRole('dialog', { name: 'Kosz wizyt' });
  await expect(trash).toContainText(expectedDate);
  await trash.getByRole('button', { name: 'Przywróć wizytę', exact: true }).click();
  await expect(trash).toBeHidden();
  // P-NAGLOWKI-TELEFON-A: the same header button, hidden on a phone where the pill's popover runs it.
  const visitButton = header.locator('[data-home-encounter]');
  await expect(visitButton).toHaveText('Nowa wizyta', { timeout: 15_000 });
  await expect(visitButton).toBeEnabled({ timeout: 15_000 });
}

function activeVisits(frame, patientId) {
  return frame.evaluate(async id => (await window.VildaVault.getPatientVisits(id)).map(
    row => ({ id: row.visitId, date: row.clinicalDateISO, weight: row.payload.user.weight,
      height: row.payload.user.height, records: row.revisionCount }),
  ), patientId);
}

test('editing a historical visit can cancel, trash all its versions and restore the previous comparison', async ({ page }) => {
  const { frame, ids } = await prepareGabinet(page);
  await frame.evaluate(async patientId => {
    const vault = window.VildaVault;
    const [base] = await vault.getPatientVisits(patientId);
    for (const [day, weights] of [['2026-09-18', [49, 50]], ['2026-11-15', [54]]]) {
      const visit = window.VildaVisitContext.create({ patientId, clinicalDateISO: day });
      for (const weight of weights) {
        await vault.savePatient({ ...base.payload, visit, user: { ...base.payload.user, measuredAtISO: day, weight } },
          { patientId, dedup: false });
      }
    }
  }, ids.a);
  const all = await activeVisits(frame, ids.a);
  expect(all.map(row => [row.weight, row.records])).toEqual([[54, 1], [50, 2], [46, 1]]);
  const [latest, target, earlier] = all;
  await choosePatient(frame, 'Antoni');
  const header = headerOf(frame);
  const analysis = header.getByRole('tab', { name: 'Analiza', exact: true });
  const comparison = frame.locator('#vhomeVisitComparison');
  const weightDelta = comparison.locator('[data-comparison-metric="weight"]');
  const actions = header.getByRole('button', { name: 'Opcje', exact: true });
  await expectNoTrashAction(header);
  await analysis.click();
  await expect(comparison).toContainText('18.09.2026');
  await expect(weightDelta).toContainText('50');
  await editVisit(frame, target.id);
  await analysis.click();
  const weight = frame.locator('#weight');
  await weight.fill('52');
  const confirmation = await openTrashConfirmation(frame);
  await expect(confirmation).toContainText('Antoni');
  await expect(confirmation).toContainText('Fikcyjny');
  await expect(confirmation).toContainText('18.09.2026');
  await confirmation.getByRole('button', { name: 'Anuluj', exact: true }).click();
  await expect(confirmation).toBeHidden();
  await expect(actions).toBeFocused();
  await expect(weight).toHaveValue('52');
  expect(await activeVisits(frame, ids.a)).toEqual(all);

  await (await openTrashConfirmation(frame)).getByRole('button', { name: 'Przenieś do kosza', exact: true }).click();
  await expect(confirmation).toBeHidden({ timeout: 15_000 });
  await expect(header.getByRole('tab', { name: 'Przegląd', exact: true })).toHaveAttribute('aria-selected', 'true', { timeout: 15_000 });
  await expectNoTrashAction(header);
  await expect.poll(() => activeVisits(frame, ids.a)).toEqual([latest, earlier]);
  await analysis.click();
  await expect(comparison).toContainText('17.06.2026');
  await expect(comparison).not.toContainText('18.09.2026');
  await expect(weightDelta).toContainText('46');
  await expect(weightDelta).toContainText('54');

  await restoreVisit(frame, '18.09.2026');
  await expect.poll(() => activeVisits(frame, ids.a)).toEqual(all);
  await analysis.click();
  await expect(comparison).toContainText('18.09.2026');
  await expect(weightDelta).toContainText('50');

  await editVisit(frame, latest.id);
  await (await openTrashConfirmation(frame)).getByRole('button', { name: 'Przenieś do kosza', exact: true }).click();
  await expect(confirmation).toBeHidden({ timeout: 15_000 });
  await expect(header.getByRole('tab', { name: 'Przegląd' })).toHaveAttribute('aria-selected', 'true', { timeout: 15_000 });
  await expect.poll(() => activeVisits(frame, ids.a)).toEqual([target, earlier]);
  await analysis.click();
  await expect(weight).toHaveValue('50');
  await expect(comparison).toContainText('17.06.2026');
  await expect(weightDelta).toContainText('46');
});

test('trashing the sole visit leaves the patient available for a new consultation and restoration on a phone', { tag: '@gabinet-webkit' }, async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const { frame, ids } = await prepareGabinet(page);
  const original = await frame.evaluate(async patientId => {
    const vault = window.VildaVault;
    const payload = structuredClone((await vault.getPatient(patientId)).snapshots[0].payload);
    Object.assign(payload.advanced, { motherHeight: 166, fatherHeight: 183 });
    Object.assign(payload.advanced.data, { motherHeight: 166, fatherHeight: 183 });
    payload.perinatal = { gestationalWeeks: 34, gestationalDays: 2, birthWeightG: 1650,
      birthLengthCm: 41, birthHeadCircCm: 29, gravidity: 2, parity: 1 };
    payload.clinical = { ...payload.clinical, downSyndrome: true };
    await vault.savePatient(payload, { patientId, dedup: false });
    const patient = await vault.getPatient(patientId);
    return { profile: patient.profile,
      snapshots: patient.snapshots.map(({ snapshotId, payload }) => ({ snapshotId, payload }))
        .sort((a, b) => a.snapshotId.localeCompare(b.snapshotId)) };
  }, ids.b);
  expect(original.profile.status).toBe('legacy');
  expect(original.profile.history).toHaveLength(0);
  expect(original.profile.data).toMatchObject({ advanced: { motherHeight: 166, fatherHeight: 183 },
    perinatal: { gestationalWeeks: 34, birthWeightG: 1650 }, clinical: { downSyndrome: true } });
  const profile = () => frame.evaluate(async id => (await window.VildaVault.getPatient(id)).profile.data, ids.b);
  const note = 'Fikcyjna notatka pacjentki pozostaje w kartotece';
  await frame.evaluate(({ patientId, title }) => window.VildaVault.savePatientNote({
    patientId, title, body: 'Fikcyjny wywiad ogólny', category: 'ogolna',
  }), { patientId: ids.b, title: note });
  const all = await activeVisits(frame, ids.b);
  expect(all).toHaveLength(1);
  await choosePatient(frame, 'Beata');
  await editVisit(frame, all[0].id);
  const confirm = await openTrashConfirmation(frame);
  await expect(confirm).toContainText('Beata');
  await expect(confirm).toContainText('17.06.2026');
  await confirm.getByRole('button', { name: 'Przenieś do kosza', exact: true }).click();
  await expect(confirm).toBeHidden({ timeout: 15_000 });
  await expect.poll(() => activeVisits(frame, ids.b)).toEqual([]);
  const trash = () => frame.evaluate(id => window.VildaVault.listTrashedVisits(id), ids.b);
  const trashed = await trash();
  expect(trashed).toHaveLength(1);
  expect(trashed[0]).toMatchObject({ patientId: ids.b, visitId: all[0].id, revisionCount: original.snapshots.length });
  expect(await profile()).toEqual(original.profile.data);
  const header = headerOf(frame);
  await expect(frame.locator('#vhomePatientOverview')).toBeVisible({ timeout: 15_000 });
  await expect(header).toContainText('Beata');
  await header.getByRole('button', { name: /Gabinet/ }).click();
  await choosePatient(frame, 'Beata');
  expect(await profile()).toEqual(original.profile.data);
  const patientCard = frame.locator('#vhomePatientOverview');
  await expect(patientCard).toContainText('Brak zapisanych wizyt.');
  await patientCard.getByRole('combobox', { name: 'Sekcja karty' }).selectOption({ label: 'Notatki' });
  await expect(patientCard).toContainText(note);
  // P-NAGLOWKI-TELEFON-A: at 390 px the header's visit button is hidden; the pill's popover runs it.
  const visitButton = header.locator('[data-home-encounter]');
  await expect(visitButton).toHaveText('Nowa wizyta');
  await expect(visitButton).toBeEnabled();
  const analysis = header.getByRole('tab', { name: 'Analiza', exact: true });
  await analysis.click();
  await expect(frame.locator('#weight')).toHaveValue('');
  await expect(frame.locator('#height')).toHaveValue('');
  await expect(frame.locator('#vhomeVisitComparison [data-comparison-metric]')).toHaveCount(0);
  await runCardAction(frame, 'start');
  await expect(visitButton).toHaveText('Zakończ wizytę');
  await expect(visitButton).toHaveAttribute('title', 'Uzupełnij dane nowej wizyty przed zapisem.');
  await expect(visitButton).toBeDisabled();
  const draftId = await frame.evaluate(id => window.VildaHomeEncounter.state(id).visitId, ids.b);
  expect(draftId).toBeTruthy();
  expect(draftId).not.toBe(all[0].id);
  expect(await frame.evaluate(id => window.VildaHomeEncounter.save(id), ids.b)).toBe(false);
  expect(await activeVisits(frame, ids.b)).toEqual([]);
  expect(await trash()).toEqual(trashed);
  expect(await frame.evaluate(() => ({
    advanced: { motherHeight: window.lastLoadedData.advanced.motherHeight,
      fatherHeight: window.lastLoadedData.advanced.fatherHeight },
    perinatal: window.lastLoadedData.perinatal,
    clinical: { downSyndrome: window.lastLoadedData.clinical.downSyndrome },
  }))).toEqual({ advanced: original.profile.data.advanced,
    perinatal: original.profile.data.perinatal, clinical: original.profile.data.clinical });
  await expect(frame.locator('#advMotherHeight')).toHaveValue('166');
  await expect(frame.locator('#advFatherHeight')).toHaveValue('183');
  await expect.poll(() => frame.evaluate(() => window.VildaDsSource.getState().population)).toBe('DS');
  await expectNoTrashAction(header);
  await analysis.click();
  await frame.locator('#height').fill('151');
  await expect(visitButton).toBeEnabled();
  await runCardAction(frame, 'finish');
  await expect(visitButton).toHaveText('Nowa wizyta', { timeout: 15_000 });
  await expect(visitButton).toBeEnabled();
  const fresh = await activeVisits(frame, ids.b);
  expect(fresh).toHaveLength(1);
  expect(fresh[0]).toMatchObject({ id: draftId, weight: null, height: 151 });
  expect(await trash()).toEqual(trashed);
  await restoreVisit(frame, '17.06.2026');
  await expect.poll(() => activeVisits(frame, ids.b)).toHaveLength(2);
  expect(await activeVisits(frame, ids.b)).toEqual(expect.arrayContaining([fresh[0], all[0]]));
  expect(await trash()).toEqual([]);
  expect(await profile()).toEqual(original.profile.data);
  const restored = await frame.evaluate(async ({ patientId, snapshotIds }) =>
    (await window.VildaVault.getPatient(patientId)).snapshots.filter(row => snapshotIds.includes(row.snapshotId))
      .map(({ snapshotId, payload }) => ({ snapshotId, payload }))
      .sort((a, b) => a.snapshotId.localeCompare(b.snapshotId)),
  { patientId: ids.b, snapshotIds: original.snapshots.map(row => row.snapshotId) });
  // Native Restore renews the sync and pin clocks; every other payload field stays intact.
  expect(restored).toEqual(original.snapshots.map(row => {
    const actual = restored.find(snapshot => snapshot.snapshotId === row.snapshotId);
    expect(actual).toBeDefined();
    expect(Date.parse(actual.payload._contentAtISO)).toBeGreaterThan(Date.parse(row.payload._contentAtISO));
    expect(actual.payload._pinnedState.at).toBe(actual.payload._contentAtISO);
    return { ...row, payload: { ...row.payload, _contentAtISO: actual.payload._contentAtISO,
      _pinnedState: { ...row.payload._pinnedState, at: actual.payload._pinnedState.at } } };
  }));
});

test('a trash confirmation cannot remove another revision or survive a patient switch', async ({ page }) => {
  const { frame, ids } = await prepareGabinet(page);
  await choosePatient(frame, 'Antoni');
  const [visit] = await activeVisits(frame, ids.a);
  await editVisit(frame, visit.id);
  const consent = await frame.evaluateHandle(id => window.VildaHomeEncounter.captureVisitTrash(id), ids.a);
  const confirmation = await openTrashConfirmation(frame);
  await frame.evaluate(async id => {
    const vault = window.VildaVault;
    const [row] = await vault.getPatientVisits(id);
    const payload = { ...row.payload, user: { ...row.payload.user, weight: 47 } };
    await vault.updateSnapshotPayload(id, row.snapshotId, payload, { expectedVisit: {
      patientId: id, snapshotId: row.snapshotId, visitId: row.visitId, revision: row.rev,
      contentDigest: await vault.visitContentDigest(row.payload), isCurrent: () => true,
    } });
  }, ids.a);
  await confirmation.getByRole('button', { name: 'Przenieś do kosza', exact: true }).click();
  await expect(frame.locator('.vhome-gabinet-message')).toContainText('Nie przeniesiono wizyty');
  expect(await activeVisits(frame, ids.a)).toEqual([{ ...visit, weight: 47 }]);

  await headerOf(frame).getByRole('button', { name: /Gabinet/ }).click();
  // P-WIZYTA-ZMIANA-PACJENTA: edycja wizyty Antoniego jest otwarta, więc Beata otwiera się dopiero
  // po jawnym zakończeniu tej wizyty (zapisana, bez zmian w formularzu).
  await choosePatient(frame, 'Beata', { endOpenVisit: 'Zakończ wizytę i przejdź' });
  expect(await consent.evaluate(ticket => ticket.isCurrent())).toBe(false);
  expect(await consent.evaluate(ticket => ticket.moveToTrash())).toBe(false);
  await consent.dispose();
  expect(await frame.evaluate(id => window.VildaVault.listTrashedVisits(id), ids.a)).toEqual([]);
  await expect(headerOf(frame)).toContainText('Beata');
});

// P-OTYLOSC-DO-KARTY, etap 4, PR A. Okno wpisu nie oznacza jeszcze wizyty, więc notatki zapisuje tu produkcyjne `zapisz`.
for (const [label, viewport] of [['komputer', null], ['telefon', { width: 390, height: 844 }]]) {
  test(`wpis leczenia otyłości z wizyty: szczegóły, ostrzeżenie przed Koszem i znak przy wpisie (${label})`, async ({ page }) => {
    if (viewport) await page.setViewportSize(viewport);
    const pageErrors = [];
    page.on('pageerror', error => pageErrors.push(error.message));
    const { frame, ids } = await prepareGabinet(page);
    const { first, second } = await frame.evaluate(async patientId => {
      const vault = window.VildaVault, D = window.VildaDziennikOtylosci;
      const [base] = await vault.getPatientVisits(patientId), visits = [];
      for (const [day, weight] of [['2026-09-18', 74.6], ['2026-11-15', 73.9]]) {
        const visit = window.VildaVisitContext.create({ patientId, clinicalDateISO: day });
        await vault.savePatient({ ...base.payload, visit, user: { ...base.payload.user, measuredAtISO: day, weight } }, { patientId, dedup: false });
        visits.push({ visitId: visit.visitId, clinicalDateISO: day });
      }
      const [a, b] = visits;
      const zapisz = async (akcja, wizyta) => {
        const plan = D.planDzialania(D.zloz(await vault.listPatientNotesForPatient(patientId), []), patientId, akcja, { wizyta });
        if (!plan.ok) throw new Error(JSON.stringify(plan.bledy));
        await D.zapisz(patientId, plan.wersje, { vault, isCurrent: () => true });
        return plan.entryId;
      };
      const dane = nad => ({ type: 'continue', dateISO: '2026-09-18', ageYears: 13, ageMonths: 3, weight: 74.6, weightSource: 'gabinet', height: 158,
        heightSource: 'gabinet', drug: 'Wegovy (semaglutyd) – s.c. 1×/tydz.', dose: '1 mg / tydz.', comment: 'Fikcyjny komentarz do wpisu', ...nad });
      await zapisz({ rodzaj: 'dodaj', dane: dane({ type: 'start', dateISO: '2026-06-17', ageMonths: 0, dose: '0,25 mg / tydz.', comment: '' }) }, null);
      await vault.savePatientNoteOnce({ id: crypto.randomUUID(), patientId, title: 'Fikcyjna notatka lekarza', body: 'Fikcyjna obserwacja z wizyty',
        category: 'observation', clinicalDateISO: a.clinicalDateISO, visitContext: { version: 1, ...a } }, { requireActiveVisit: true, isCurrent: () => true });
      const id = await zapisz({ rodzaj: 'dodaj', dane: dane() }, { ...a, pomiar: true });
      await zapisz({ rodzaj: 'popraw', id, dane: dane({ weight: 74.2 }) }, b);
      return { first: a.visitId, second: b.visitId };
    }, ids.a);
    await choosePatient(frame, 'Antoni');
    const header = headerOf(frame), history = frame.locator('#vhomeVisitHistory'), detail = frame.locator('#vhomeVisitDetail');
    const fits = locator => locator.evaluate(node => node.scrollWidth <= node.clientWidth + 1);
    await header.getByRole('tab', { name: 'Historia wizyt', exact: true }).click();
    // Kartka: notatka lekarza, a nie wpis leczenia.
    await expect(history.locator('.vhs-paper .vhs-note').filter({ hasText: 'Fikcyjna obserwacja z wizyty' })).toHaveCount(1);
    await expect(history).not.toContainText(/vildaOtylosc|Leczenie otyłości/);
    await history.getByRole('button', { name: 'Lista', exact: true }).click();
    for (const [visitId, tytul, tresc] of [
      [first, 'Kontynuacja z 18.09.2026 · Wegovy 1\u00a0mg\u00a0/\u00a0tydz.', '74,6 kg · 158 cm (gabinet)\nFikcyjny komentarz do wpisu'],
      [second, 'Poprawka: Kontynuacja z 18.09.2026', '74,2 kg · 158 cm (gabinet)\nFikcyjny komentarz do wpisu'],
    ]) {
      await history.locator(`.vhs-list button[data-visit-id="${visitId}"]`).click();
      const group = detail.locator('.vvisit-documents').filter({ has: frame.locator('h4', { hasText: 'Leczenie otyłości' }) });
      await expect(group.locator('li')).toHaveCount(1);
      expect(await group.locator('li strong').textContent()).toBe(tytul);
      expect(await group.locator('li p').textContent()).toBe(tresc);
      await expect(group.locator('li span')).toHaveCount(0);
      await expect(detail.locator('.vvisit-documents')).toHaveCount(visitId === first ? 2 : 1);
      await expect(detail).not.toContainText(/vildaOtylosc|nie edytuj/);
      expect(await fits(detail)).toBe(true);
      await detail.getByRole('button', { name: 'Zamknij podgląd wizyty', exact: true }).click();
      await expect(detail).toHaveCount(0);
    }

    // Wizyta, w której wpis tylko poprawiono: okno jak dotąd.
    await editVisit(frame, second);
    let confirmation = await openTrashConfirmation(frame);
    await expect(confirmation).toContainText('15.11.2026');
    await expect(confirmation).not.toContainText('leczenia otyłości');
    await confirmation.getByRole('button', { name: 'Anuluj', exact: true }).click();
    await runCardAction(frame, 'finish');
    await expect(header.locator('[data-home-encounter]')).toHaveText('Nowa wizyta', { timeout: 15_000 });

    // Wizyta, w której wpis dodano. Drugie kliknięcie podczas odczytu wpisów niczego nie uruchamia.
    await editVisit(frame, first);
    await frame.evaluate(() => {
      const history = window.VildaHomeVisitHistory;
      window.__odczyty = 0;
      window.VildaHomeVisitHistory = { ...history, wpisyDoKosza: async (...args) => {
        window.__odczyty++;
        await new Promise(resolve => { window.__dokoncz = resolve; });
        return history.wpisyDoKosza(...args);
      } };
    });
    await openTrashConfirmation(frame);
    confirmation = await openTrashConfirmation(frame);
    expect(await frame.evaluate(() => window.__odczyty)).toBe(1);
    await expect(confirmation).toBeHidden();
    await frame.evaluate(() => window.__dokoncz());
    await expect(confirmation).toBeVisible();
    await expect(confirmation.locator('.vhome-dialog-body p').last()).toHaveText('W tej wizycie dodano wpis leczenia otyłości: Kontynuacja z 18.09.2026. '
      + 'Wpis zostanie i nadal będzie się liczył. Jeśli jest błędny, najpierw usuń go w tej wizycie.');
    expect(await fits(confirmation)).toBe(true);
    const move = confirmation.getByRole('button', { name: 'Przenieś do kosza', exact: true });
    for (const button of [move, confirmation.getByRole('button', { name: 'Anuluj', exact: true })]) await expect(button).toBeInViewport({ ratio: 1 });
    await move.click();
    await expect(confirmation).toBeHidden({ timeout: 15_000 });
    await expect.poll(async () => (await activeVisits(frame, ids.a)).map(row => row.id)).not.toContain(first);

    // Karta: wpis zostaje i ma znak, który znika po przywróceniu wizyty.
    const card = frame.locator(`${ROOT} [data-treatment-module="otylosc"]`);
    const entry = card.locator('.vdo-item[data-date="2026-09-18"]');
    async function showEntries() {
      await header.getByRole('tab', { name: 'Przegląd', exact: true }).click();
      // Po Koszu i przywróceniu Karta rysuje się od nowa: showCardTab rozpoznaje układ dopiero po widocznej nawigacji.
      await expect(frame.locator(`${NATIVE} .vhome-b1-mobile-select, ${NATIVE} .vhome-b1-nav [data-tab="treatment"]`)
        .filter({ visible: true })).toHaveCount(1);
      await showCardTab(frame, 'treatment');
      await card.locator('.vilda-ko-seg [data-widok="wpisy"]').click();
      await expect(entry).toBeVisible();
      await expect(entry).toContainText('74,2 kg');
    }
    await showEntries();
    await expect(entry.locator('.vdo-znak')).toHaveText('wizyta w koszu');
    await expect(card.locator('.vdo-znak:visible')).toHaveCount(1);
    expect(await fits(entry)).toBe(true);
    await restoreVisit(frame, '18.09.2026');
    await expect.poll(async () => (await activeVisits(frame, ids.a)).map(row => row.id)).toContain(first);
    await showEntries();
    await expect(entry.locator('.vdo-znak')).toBeHidden();
    await expect(entry.locator('.vdo-znak')).toHaveText('');
    expect(pageErrors).toEqual([]);
  });
}
