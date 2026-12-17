// P-LECZENIE-WARIANT-A: wspólne przygotowanie testów zakładki „Leczenie” Karty pacjenta w Gabinecie (makieta „Wariant A”,
// wybór właściciela 2026-12-10). Sejf efemeryczny, pacjent i zapisy WYŁĄCZNIE fikcyjne.
import { expect } from './test-czas.mjs';
import { openPatientOverview } from './gabinet-visit-navigation.mjs';
import { createFictionalVault, fictionalPatient } from './centile-live-fixture.mjs';

export const HEADER = '#vhomeGabinetHeader';
export const NATIVE = '.vhome-native-patient-card';
export const ROOT = `${NATIVE} [data-treatment-root]`;
export const GH = `${ROOT} [data-treatment-module="gh-igf"]`;
export const LINE = `${ROOT} .vpt-dx-line`;
export const MENU_BUTTON = `${ROOT} .vpt-menu-button`;
export const MENU = `${ROOT} .vpt-menu`;
export const SWITCHER = `${ROOT} .vpt-switcher`;
export const DETAIL = `${ROOT} [data-treatment-detail-id]`;

const point = (id, type, ageYears, ageMonths, weight, height, mgPerDay) => ({ id, type, ageYears, ageMonths, weight, height,
  boneAge: null, dose: mgPerDay / weight, doseUnit: 'mg/kg/d', drug: 'Omnitrope 10 mg', program: 'SGA', igf1: null,
  igf1Unit: 'ng/mL', igf1DaysSinceDose: null, doseAbs: mgPerDay });

export const ONE = { diagnoses: [{ name: 'Niedoczynność przysadki', code: 'E23.0', status: 'active', dateISO: '2026-10-19' }] };
export const MANY = {
  diagnoses: [
    { name: 'Niedoczynność przysadki', code: 'E23.0', status: 'active', dateISO: '2026-10-19' },
    { name: 'Otyłość spowodowana nadmierną podażą energii', code: 'E66.0', status: 'active', dateISO: '2026-07-20' },
  ],
  episodes: [
    { title: 'Leczenie otyłości', method: 'nonpharmacological', status: 'active', startDateISO: '2026-07-20', dx: ['E66.0'],
      notes: 'Fikcyjny plan postępowania.', nextDateISO: '2027-01-18' },
    { title: 'Suplementacja witaminy D', method: 'pharmacological', status: 'closed', startDateISO: '2025-01-14',
      endDateISO: '2025-09-30', medication: 'Witamina D3', dose: 'Fikcyjna dawka' },
  ],
};
export const TWO_CLOSED = {
  diagnoses: ONE.diagnoses,
  episodes: [
    { title: 'Suplementacja witaminy D', method: 'pharmacological', status: 'closed', startDateISO: '2025-01-14',
      endDateISO: '2025-09-30', medication: 'Witamina D3', dose: 'Fikcyjna dawka' },
    // Bez daty początku (obie daty są opcjonalne): opis zachowuje datę zakończenia („do …”).
    { title: 'Dieta fikcyjna', method: 'nonpharmacological', status: 'closed', endDateISO: '2024-09-01' },
  ],
};
export const EMPTY = { gh: false };
// Sam panel monitorowania otyłości (bez rozpoznań i leczeń z listy) — „Dodaj leczenie” w menu „⋯”.
export const OBESITY_ONLY = { gh: false, obesity: true };

/** Fikcyjny pacjent z zapisami leczenia; otwiera Kartę na zakładce „Leczenie” i czeka, aż widok przestanie się wczytywać. */
export async function openTreatment(page, { gh = true, obesity = false, diagnoses = [], episodes = [] } = {}) {
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    return url.hostname === '127.0.0.1' || ['data:', 'blob:'].includes(url.protocol) ? route.continue() : route.abort();
  });
  const fixture = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true });
  const patient = fictionalPatient({ firstName: 'WariantA', age: 11, height: 138, weight: 34.4 });
  patient.ghTherapyPoints = gh ? [point('fikc-wariant-a-1', 'start', 10, 10, 34.4, 138, 1.0)] : [];
  if (obesity) {
    patient.obesityTherapyPoints = [{ id: 'fikc-wariant-a-ob', type: 'start', ageYears: 10, ageMonths: 6, weight: 40, height: 136,
      drug: 'Wegovy', substance: 'semaglutyd', dose: '0,5 mg', dateISO: '2026-06-15' }];
  }
  const frame = fixture.frame;
  const id = await frame.evaluate(async ({ value, diagnoses, episodes }) => {
    const patientId = (await window.VildaVault.savePatient(value, { dedup: false })).patientId;
    const scope = window.VildaPatientTreatmentStore.createScope({ vault: window.VildaVault, patientId, isCurrent: () => true });
    const ids = {};
    for (const entry of diagnoses) ids[entry.code] = (await scope.createDiagnosis(entry)).id;
    for (const entry of episodes) {
      const { dx = [], ...rest } = entry;
      await scope.createEpisode({ ...rest, diagnosisIds: dx.map(code => ids[code]) });
    }
    scope.dispose();
    return patientId;
  }, { value: patient, diagnoses, episodes });
  await openPatientOverview(frame, id);
  await frame.locator(HEADER).getByRole('tab', { name: 'Przegląd', exact: true }).click();
  await expect(frame.locator(NATIVE)).toBeVisible();
  await showCardTab(frame, 'treatment');
  await waitReady(frame);
  if (gh) await expect(frame.locator(`${GH} .vilda-kg-seg`)).toBeVisible({ timeout: 60_000 });
  return { ...fixture, frame, id };
}

/** Zakładka Karty: na telefonie lista wyboru, na komputerze nawigacja B1. */
export async function showCardTab(frame, tab) {
  const select = frame.locator(`${NATIVE} .vhome-b1-mobile-select`);
  if (await select.isVisible()) await select.selectOption(tab);
  else await frame.locator(`${NATIVE} .vhome-b1-nav [data-tab="${tab}"]`).click();
}

export async function waitReady(frame) {
  await frame.waitForFunction(sel => {
    const root = document.querySelector(sel);
    return root && root.getAttribute('aria-busy') !== 'true' && root.querySelector('.vpt-content .vpt-dx-line');
  }, ROOT, { timeout: 60_000 });
}

/** Widoczne przyciski zakładki leżące w całości nad elementem `selector` (bez przycisków w nim samym). */
export function controlsAbove(frame, selector) {
  return frame.evaluate(({ ROOT, selector }) => {
    const root = document.querySelector(ROOT), card = document.querySelector(selector), top = card.getBoundingClientRect().top;
    const visible = el => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && !el.closest('[hidden]'); };
    return [...root.querySelectorAll('button, a[href], select, input:not([type=hidden])')]
      .filter(el => visible(el) && !card.contains(el) && el.getBoundingClientRect().bottom <= top + 1)
      .map(el => (el.getAttribute('aria-label') || el.textContent).replace(/\s+/g, ' ').trim());
  }, { ROOT, selector });
}

export const switchTabs = frame => frame.locator(`${SWITCHER} [role="tab"]`);
export const menuItems = frame => frame.locator(`${MENU} [role="menuitem"]`);
export const ghTab = (frame, name) => frame.locator(`${GH} .vilda-kg-seg [role="tab"]`, { hasText: name });

/** Wariant 2 w karcie GH pacjenta ONE (bez pomiaru wieku kostnego). */
export async function expectGhTiles(frame, mobile) {
  const gh = frame.locator(GH);
  for (const [tab, grid, count, columns] of [
    ['Przegląd', '.vilda-ko-kafelki', 4, mobile ? 2 : 4],
    ['Analiza', '.vilda-gha-grid', 5, mobile ? 2 : 3],
  ]) {
    await ghTab(frame, tab).click();
    const tiles = gh.locator(grid).first().locator('.vilda-ko-kafel, .vilda-gha-tile');
    await expect(tiles).toHaveCount(count);
    await expect(tiles.first()).toBeVisible();
    const layout = await tiles.evaluateAll(nodes => nodes.map(tile => ({
      left: Math.round(tile.getBoundingClientRect().left),
      valueTop: Math.round(tile.querySelector('.vilda-ko-v, .vilda-gha-v').getBoundingClientRect().top),
      background: getComputedStyle(tile).backgroundColor,
      stripe: getComputedStyle(tile).boxShadow,
      weight: getComputedStyle(tile.querySelector('.vilda-ko-k, .vilda-gha-k')).fontWeight,
      fits: tile.scrollWidth <= tile.clientWidth + 1,
    })));
    expect(new Set(layout.map(t => t.left)).size).toBe(columns);
    expect(new Set(layout.map(t => t.valueTop)).size).toBe(Math.ceil(count / columns));
    for (const tile of layout) {
      expect(tile).toMatchObject({ background: 'rgb(234, 247, 245)', weight: '600', fits: true });
      expect(tile.stripe).toContain('rgb(0, 140, 139)');
      expect(tile.stripe).toContain('inset');
    }
  }
}
