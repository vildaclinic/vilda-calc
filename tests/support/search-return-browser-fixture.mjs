import { expect } from '@playwright/test';
import { readyForPatient } from './centile-live-fixture.mjs';
import { openPatientOverview, openVisitAnalysis } from './gabinet-visit-navigation.mjs';
import { GLOBAL_QUERY, globalSearchFixture, openGlobalSearch, queryGlobal, resultFor } from './global-search-fixture.mjs';
import { koniecTrybuEdycjiGhDocPro, trybEdycjiGhDocPro } from './gh-docpro-tryb.mjs';

export const RETURN_TO_SEARCH = '← Wróć do Szukaj';
export const LONG_QUERY = 'Fikcyjny audyt powrotu';

export async function persistedSearchFingerprint(owner, patientId) {
  return owner.evaluate(async id => {
    const patient = await window.VildaVault.getPatient(id);
    const notes = await window.VildaVault.listPatientNotesForPatient(id);
    const bytes = new TextEncoder().encode(JSON.stringify({ patient, notes }));
    return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)),
      byte => byte.toString(16).padStart(2, '0')).join('');
  }, patientId);
}

// This is a real encrypted fictional vault, not a mock search service. The
// selected 81st record deliberately needs a second page and a long preview.
export async function searchReturnFixture(page, options = {}) {
  const created = await globalSearchFixture(page, options);
  const longNotes = await created.frame.evaluate(async ({ patientId, prefix }) => {
    const body = Array.from({ length: 65 }, (_, index) =>
      `Fikcyjny akapit ${index + 1}. Opis organizacyjny testu powrotu do wyszukiwarki, bez zaleceń medycznych.`).join('\n\n');
    const ids = [];
    for (let index = 0; index < 96; index += 1) {
      ids.push((await window.VildaVault.savePatientNote({
        patientId, title: `${prefix} ${String(index + 1).padStart(3, '0')}`,
        body, category: 'followup', dueDateISO: '2027-06-01', dueTime: '10:30', durationMin: 20,
      })).id);
    }
    return ids;
  }, { patientId: created.ids.a, prefix: LONG_QUERY });
  return { ...created, longNotes };
}

export async function openLongResult(page, created, { search: suppliedSearch, inline = false } = {}) {
  const search = suppliedSearch || await openGlobalSearch(page);
  await queryGlobal(search, LONG_QUERY);
  await search.getByRole('combobox', { name: 'Daty wpisów', exact: true }).selectOption('future');
  await search.getByRole('combobox', { name: 'Stan spraw', exact: true }).selectOption('open');
  await expect(search.locator('.vgs-row')).toHaveCount(50);
  await search.getByRole('button', { name: 'Pokaż kolejne wyniki (46)', exact: true }).click();
  await expect(search.locator('.vgs-row')).toHaveCount(96);
  const target = resultFor(search, 'note', created.longNotes[80]);
  await target.scrollIntoViewIfNeeded();
  const listScroll = await search.locator('.vgs-list').evaluate(node => node.scrollTop);
  expect(listScroll, 'the 81st result requires a nonzero list scroll').toBeGreaterThan(1000);
  await target.click();
  if (inline) return { listScroll, id: created.longNotes[80] };
  await expect(search).toHaveClass(/vgs-show-detail/);
  await expect(search.locator('.vgs-title')).toHaveText(`${LONG_QUERY} 081`);
  return { search, listScroll, id: created.longNotes[80] };
}

export async function contextAtAction(search, action) {
  await action.scrollIntoViewIfNeeded();
  const state = await search.evaluate(node => ({
    query: node.querySelector('.vgs-query').value,
    time: node.querySelector('[aria-label="Daty wpisów"]').value,
    status: node.querySelector('[aria-label="Stan spraw"]').value,
    selected: node.querySelector('[aria-current="true"]')?.dataset.searchId,
    count: node.querySelectorAll('.vgs-row').length,
    detail: node.classList.contains('vgs-show-detail'),
    listScroll: node.querySelector('.vgs-list').scrollTop,
    detailScroll: node.querySelector('.vgs-detail').scrollTop,
  }));
  return state;
}

export async function assertSearchContext(page, expected) {
  const search = page.locator('dialog.vb22-modal .vgs');
  await expect(search).toBeVisible();
  await expect(search.getByRole('searchbox', { name: GLOBAL_QUERY, exact: true })).toHaveValue(expected.query);
  await expect(search.getByRole('combobox', { name: 'Daty wpisów', exact: true })).toHaveValue(expected.time);
  await expect(search.getByRole('combobox', { name: 'Stan spraw', exact: true })).toHaveValue(expected.status);
  await expect(search.locator('.vgs-row')).toHaveCount(expected.count);
  if (expected.detail) await expect(search).toHaveClass(/vgs-show-detail/);
  else await expect(search).not.toHaveClass(/vgs-show-detail/);
  if (expected.selected) await expect(search.locator(`[data-search-id="${expected.selected}"]`)).toHaveAttribute('aria-current', 'true');
  // Restoration is applied after the asynchronous fresh vault read and render.
  await expect.poll(() => search.locator('.vgs-list').evaluate(node => node.scrollTop)).toBeCloseTo(expected.listScroll, 0);
  await expect.poll(() => search.locator('.vgs-detail').evaluate(node => node.scrollTop)).toBeCloseTo(expected.detailScroll, 0);
  return search;
}

export async function searchNote(page, noteId, query) {
  const search = await openGlobalSearch(page);
  await queryGlobal(search, query);
  const result = resultFor(search, 'note', noteId);
  await expect(result).toBeVisible();
  await result.click();
  await expect(search).toHaveClass(/vgs-show-detail/);
  return search;
}

// The GH point and its control note come from the actual DocPro monitor and
// scheduler. No invented ghPointId, replacement producer or intercepted writer.
// P-GH-DO-KARTY stage 5a: GH in DocPro is read-only in production (points and
// controls are added in the patient card). The only interception here is the 5a
// mode switch: this page gets gh_therapy_monitor.js and gh_igf_therapy.js with
// their single read-only anchor flipped to edit mode, i.e. the same code kept as
// the 5a rollback path until stage 5b (tests/support/gh-docpro-tryb.mjs). Page
// route, not context route: a reader page in the same context stays untouched.
// The switch covers only the DocPro step; Start and Gabinet before and after it
// run the production (read-only) files, as the app does in stage 5a.
// Stage 5b removes that path, so this fixture must then move to the patient card.
export async function actualGhControl(page, created) {
  await page.goto('/index.html', { waitUntil: 'load' });
  await readyForPatient(page);
  await page.waitForFunction(() => window.VildaHomeGabinet?.isAvailable());
  await openPatientOverview(page, created.ids.a);
  await openVisitAnalysis(page, 'restore');
  await trybEdycjiGhDocPro(page);
  await page.goto('/docpro.html', { waitUntil: 'load' });
  await page.waitForFunction(id => window.VildaVault?.isUnlocked() && window.VildaAuthUI?.isBootReady()
    && window.VildaInit?.isInitialized('app:professional-module') && window.VildaDocproStatePersistence?.isReady()
    && !window.VildaDocproStatePersistence.isRestoring() && sessionStorage.getItem('vildaCurrentPatientId') === id
    && window.VildaDataImportExport?.getRestoredVisitReference(id), created.ids.a, { timeout: 60000 });
  const confirmation = page.locator('#professionalConfirmBtn');
  if (await confirmation.isVisible()) await confirmation.click();
  await expect(page.locator('#professionalOverlay')).toBeHidden();
  await page.waitForFunction(() => window.vildaGhIgfPersistApi && window.VildaGhDawka
    && typeof window.refreshGHTherapyMonitor === 'function', null, { timeout: 30000 });
  await page.getByRole('button', { name: 'Leczenie hormonem wzrostu / IGF-1', exact: true }).click();
  await expect(page.locator('#ghIgfTherapyCard')).toBeVisible();
  await expect(page.locator('#ghTherapyMonitorCard'), 'DocPro GH runs in the 5a rollback edit mode').not.toHaveClass(/gh-odczyt/);
  await expect(page.locator('#ghTylkoOdczyt'), 'the GH card has no read-only banner in edit mode').toBeHidden();
  await page.locator('#therProg').selectOption('SNP');
  await page.locator('#therDrug').selectOption('Omnitrope 10 mg');
  await page.locator('#ghTabMonBtn').click();
  await page.locator('#btnGhStart').click();
  const point = await page.evaluate(() => window.ghTherapyPoints.at(-1));
  expect(point?.id, 'the actual monitor created the saved point').toBeTruthy();
  await page.evaluate(() => window.VildaDataImportExport.saveUserData({}));
  await page.locator('#ghTabRecBtn').click();
  await page.locator('#tzAdd90').click();
  await expect(page.locator('#tzGhVisitOverlay')).toBeVisible();
  await page.locator('#tzGhConfirm').click();
  await expect(page.locator('#tzGhVisitOverlay')).toHaveCount(0);
  const note = await page.evaluate(async ({ patientId, pointId }) =>
    (await window.VildaVault.listPatientNotesForPatient(patientId)).find(item => item.ghPointId === String(pointId)),
  { patientId: created.ids.a, pointId: point.id });
  expect(note?.id, 'the actual scheduler persisted the linked control').toBeTruthy();
  expect(note.medication.doseUnit).toBe('mg/kg/d');
  await koniecTrybuEdycjiGhDocPro(page);
  await page.goto('/index.html', { waitUntil: 'load' });
  await page.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaAuthUI?.isBootReady()
    && !document.documentElement.classList.contains('vilda-auth-locked'));
  return { point, note };
}
