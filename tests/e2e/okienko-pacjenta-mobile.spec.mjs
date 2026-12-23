import { expect, test } from '@playwright/test';
import { shellFrame } from '../support/centile-live-fixture.mjs';
import { choosePatient, prepareGabinet } from '../support/gabinet-patient-fixture.mjs';

// P-OKIENKO-PACJENTA-A (decyzja właściciela 2026-12-12, makieta „Okienko pacjenta w nagłówku”,
// wariant A). Telefon: stan zapisu pokazuje pigułka, więc okienko go nie powtarza. Pod danymi
// pacjenta jest jedna linia wizyty, potem główne działanie zależne od stanu i krótka lista:
// tylko odczyt → Nowa wizyta / Edytuj wizytę z … / Dokumenty / Zamknij kartę pacjenta;
// niezapisane zmiany → Zapisz zmiany / Zakończ wizytę / Dokumenty / Zamknij kartę pacjenta;
// zapisano → Zakończ wizytę / Dokumenty / Zamknij kartę pacjenta;
// błąd zapisu → Spróbuj zapisać ponownie (z powodem) / Dokumenty / Zamknij kartę pacjenta;
// poza kartą → Otwórz kartę pacjenta albo Wróć do wizyty / Dokumenty.
// Synchronizacja konta pojawia się w okienku tylko przy problemie. Dane wyłącznie FIKCYJNE.
test.use({ serviceWorkers: 'block' });
test.setTimeout(180_000);

const DATE = /\d{2}\.\d{2}\.\d{4}/u.source;
const CLOCK = /\d{2}:\d{2}/u.source;

async function openPopover(page) {
  const pill = page.locator('#vildaHeaderSaveStatus');
  await expect(pill).toBeVisible();
  await pill.click();
  const popover = page.getByRole('dialog', { name: 'Pacjent i wizyta', exact: true });
  await expect(popover).toBeVisible();
  // The pill already names the save state: no status tile and no technical sync section.
  await expect(popover.locator('[data-visit-hero], .vsp-hero, .vsp-legend-head')).toHaveCount(0);
  expect(await popover.evaluate(node => {
    const r = node.getBoundingClientRect();
    return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight;
  }), 'the popover stays inside the phone viewport').toBe(true);
  return popover;
}

const actionKeys = popover => popover.locator('[data-vsp-action]').evaluateAll(nodes => nodes.map(node => node.dataset.vspAction));
const visitMode = (frame) => frame.evaluate(() => window.VildaHomeEncounter.state(sessionStorage.getItem('vildaCurrentPatientId')).mode);
const snapshots = (frame) => frame.evaluate(async () => (await window.VildaVault.getPatient(sessionStorage.getItem('vildaCurrentPatientId'))).snapshots.length);

test('tylko odczyt: dane pacjenta, linia wizyty i cztery działania; „Edytuj wizytę z …” i „Zakończ wizytę” z okienka', async ({ page }) => {
  const { frame: start } = await prepareGabinet(page);
  await choosePatient(start, 'Antoni');
  const patient = await start.evaluate(() => {
    const value = window.VildaHomeGabinet.getHeaderPatient();
    return { first: value.firstName, date: value.date ? value.date.split('-').reverse().join('.') : '' };
  });
  await expect(page.locator('#vildaHeaderSaveStatus [data-header-save-label]')).toHaveText('Tylko odczyt');

  const popover = await openPopover(page);
  await expect(popover.locator('.vsp-identity-name')).toContainText(patient.first);
  await expect(popover.locator('.vsp-identity-meta')).toContainText('ur. ');
  if (patient.date) await expect(popover.locator('[data-vsp-context]')).toHaveText('Wizyta ' + patient.date);
  else await expect(popover.locator('[data-vsp-context]')).toBeHidden();
  expect(await actionKeys(popover)).toEqual(['start', 'edit', 'documents', 'close']);
  await expect(popover.locator('.vsp-main-btn')).toHaveText('Nowa wizyta');
  await expect(popover.locator('[data-vsp-action="edit"] .vsp-row-title')).toHaveText(/^Edytuj wizytę z /u);
  await expect(popover.locator('[data-vsp-action="close"] .vsp-row-title')).toHaveText('Zamknij kartę pacjenta');
  await expect(popover.locator('[data-vsp-action="close"] .vsp-row-sub')).toHaveCount(0);
  await expect(popover.locator('[data-vsp-sync]')).toBeHidden();
  await expect(popover.locator('[data-vsp-error]')).toBeHidden();
  // The first action takes the keyboard focus.
  await expect(popover.locator('.vsp-main-btn')).toBeFocused();

  // „Edytuj wizytę z …” runs the same action as the chart's „Opcje”.
  await popover.locator('[data-vsp-action="edit"]').click();
  await expect(popover).toBeHidden();
  await expect.poll(() => visitMode(start)).toBe('edit');

  const edit = await openPopover(page);
  await expect(edit.locator('[data-vsp-context]')).toHaveText(new RegExp(`^Edycja wizyty ${DATE} · od ${CLOCK}$`, 'u'));
  expect(await actionKeys(edit)).toEqual(['finish', 'documents', 'close']);
  await expect(edit.locator('.vsp-main-btn')).toHaveText('Zakończ wizytę');
  await edit.locator('.vsp-main-btn').click();
  await expect(edit).toBeHidden();
  await expect.poll(() => visitMode(start)).toBe('browse');
  await expect(page.locator('#vildaHeaderSaveStatus [data-header-save-label]')).toHaveText('Tylko odczyt');
});

test('nowa wizyta z okienka: „Zapisz zmiany” jednym dotknięciem, potem „Zakończ wizytę”, „Dokumenty” i pytanie przy zamykaniu karty', async ({ page }) => {
  const { frame: start } = await prepareGabinet(page);
  await choosePatient(start, 'Antoni');
  const pill = page.locator('#vildaHeaderSaveStatus');

  await (await openPopover(page)).locator('.vsp-main-btn').click();
  await expect.poll(() => visitMode(start)).toBe('new');
  await expect(pill.locator('[data-header-save-label]')).toHaveText(/^Szkic wizyty \d{2}\.\d{2}$/u);
  // An empty new visit cannot be saved yet: the popover mirrors the side menu and says why once.
  await expect.poll(() => page.evaluate(() => !!window.VildaShell.getHeaderPatient())).toBe(true);
  const draft = await openPopover(page);
  expect(await actionKeys(draft)).toEqual(['save', 'finish', 'documents', 'close']);
  await expect(draft.locator('.vsp-main-btn')).toBeDisabled();
  await expect(draft.locator('[data-vsp-visit-note]')).toHaveText('Uzupełnij dane nowej wizyty przed zapisem.');
  await expect(draft.locator('[data-vsp-action="finish"]')).toBeDisabled();
  await expect(draft.locator('[data-vsp-action="finish"] .vsp-row-sub')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(draft).toBeHidden();
  await start.locator('#vhomeGabinetHeader').getByRole('tab', { name: 'Analiza', exact: true }).click();
  // Pełny pomiar (wzrost i masa): „Dokumenty” wymagają wyników w Podsumowaniu poza samym MPH. Od #1363
  // bez bieżącego wzrostu nie ma tempa z samej historii (P-TEMPO-DATY), więc sama masa ich nie odblokowuje.
  await start.locator('#height').fill('159');
  await start.locator('#height').blur();
  await start.locator('#weight').fill('47');
  await start.locator('#weight').blur();
  await expect(pill.locator('[data-header-save-label]')).toHaveText('Niezapisane zmiany');

  const dirty = await openPopover(page);
  await expect(dirty.locator('[data-vsp-context]')).toHaveText(new RegExp(`^Nowa wizyta ${DATE} · od ${CLOCK}$`, 'u'));
  expect(await actionKeys(dirty)).toEqual(['save', 'finish', 'documents', 'close']);
  await expect(dirty.locator('.vsp-main-btn')).toHaveText('Zapisz zmiany');
  await expect(dirty.locator('[data-vsp-action="finish"] .vsp-row-sub')).toHaveText('zapisze zmiany i zamknie wizytę');
  await expect(dirty.locator('[data-vsp-action="close"] .vsp-row-sub')).toHaveText('zapyta, co zrobić z niezapisanymi zmianami');
  const before = await snapshots(start);
  await dirty.locator('.vsp-main-btn').click();
  await expect(dirty).toBeHidden();
  await expect.poll(() => snapshots(start)).toBe(before + 1);
  await expect(pill.locator('[data-header-save-label]')).toHaveText(/^Wizyta \d{2}\.\d{2} · zapisano$/u);
  expect(await start.locator('#weight').inputValue()).toBe('47');

  const saved = await openPopover(page);
  await expect(saved.locator('[data-vsp-context]')).toHaveText(new RegExp(`^Nowa wizyta ${DATE} · od ${CLOCK} · zapisano ${CLOCK}$`, 'u'));
  expect(await actionKeys(saved)).toEqual(['finish', 'documents', 'close']);
  await expect(saved.locator('.vsp-main-btn')).toHaveText('Zakończ wizytę');

  // „Dokumenty” opens the same dialog as the side menu.
  await saved.locator('[data-vsp-action="documents"]').click();
  await expect(saved).toBeHidden();
  const documents = page.locator('#patientDocumentsDialog');
  await expect(documents).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(documents).toBeHidden();

  // With unsaved changes „Zamknij kartę pacjenta” asks first and keeps the form.
  await start.locator('#weight').fill('48');
  await start.locator('#weight').blur();
  await expect(pill.locator('[data-header-save-label]')).toHaveText('Niezapisane zmiany');
  await (await openPopover(page)).locator('[data-vsp-action="close"]').click();
  const guard = start.getByRole('dialog', { name: 'Zamknąć kartę pacjenta?', exact: true });
  await expect(guard).toBeVisible();
  await expect(guard).toContainText('W otwartej wizycie są niezapisane zmiany.');
  await guard.getByRole('button', { name: 'Wróć do wizyty', exact: true }).click();
  await expect(guard).toBeHidden();
  await expect(start.locator('#vhomeGabinetHeader')).toBeVisible();
  await expect(start.locator('#weight')).toHaveValue('48');
  expect(await visitMode(start)).toBe('new');
});

test('błąd zapisu: powód w okienku, „Spróbuj zapisać ponownie”; synchronizacja tylko przy problemie', async ({ page, context }) => {
  const { frame: start } = await prepareGabinet(page);
  await choosePatient(start, 'Antoni');
  const pill = page.locator('#vildaHeaderSaveStatus');
  await (await openPopover(page)).locator('[data-vsp-action="edit"]').click();
  await expect.poll(() => visitMode(start)).toBe('edit');
  await start.locator('#vhomeGabinetHeader').getByRole('tab', { name: 'Analiza', exact: true }).click();
  await start.locator('#height').fill('159');
  await start.locator('#height').blur();
  await expect(pill.locator('[data-header-save-label]')).toHaveText('Niezapisane zmiany');
  await start.evaluate(() => {
    window.__okienkoZapis = window.VildaVault.updateSnapshotPayload;
    window.VildaVault.updateSnapshotPayload = () => Promise.reject(new Error('Fikcyjny błąd zapisu'));
  });
  await (await openPopover(page)).locator('.vsp-main-btn').click();
  await expect(pill.locator('[data-header-save-label]')).toHaveText('Błąd zapisu — dotknij');

  const failed = await openPopover(page);
  await expect(failed.locator('.vsp-main-btn')).toHaveText('Spróbuj zapisać ponownie');
  await expect(failed.locator('[data-vsp-error]')).toBeVisible();
  await expect(failed.locator('[data-vsp-error-text]')).not.toHaveText('');
  expect(await actionKeys(failed)).toEqual(['save', 'documents', 'close']);
  await expect(failed.locator('[data-vsp-action="close"] .vsp-row-sub')).toHaveText('zapyta, co zrobić z niezapisanymi zmianami');
  await expect(failed.locator('[data-vsp-sync]')).toBeHidden();

  const before = await snapshots(start);
  await start.evaluate(() => { window.VildaVault.updateSnapshotPayload = window.__okienkoZapis; });
  await failed.locator('.vsp-main-btn').click();
  await expect(failed).toBeHidden();
  await expect(pill.locator('[data-header-save-label]')).toHaveText(/^Edycja \d{2}\.\d{2} · zapisano$/u);
  expect(await snapshots(start)).toBe(before);
  await expect(start.locator('#height')).toHaveValue('159');

  // Sync shows up only when it needs attention: offline with sync on.
  await context.setOffline(true);
  await page.evaluate(() => window.VildaSyncIntegration.setSyncEnabled(true));
  const offline = await openPopover(page);
  await expect(offline.locator('[data-vsp-sync]')).toBeVisible();
  await expect(offline.locator('[data-visit-sync-detail]')).toHaveAttribute('data-sync-state', 'offline');
});

async function toLab(page) {
  await page.evaluate(() => window.VildaShell.navigate('lab'));
  const lab = await shellFrame(page, 'Jednostki laboratoryjne');
  await lab.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaAuthUI && document.getElementById('labValue'));
  await expect.poll(() => page.evaluate(() => window.VildaShell.getCurrentRoute())).toBe('lab');
}

test('poza kartą (Lab): „Otwórz kartę pacjenta” albo „Wróć do wizyty” i bez zamykania karty', async ({ page }) => {
  const { frame: start } = await prepareGabinet(page);
  await choosePatient(start, 'Antoni');
  await toLab(page);

  const away = await openPopover(page);
  expect(await actionKeys(away)).toEqual(['card', 'documents']);
  await expect(away.locator('.vsp-main-btn')).toHaveText('Otwórz kartę pacjenta');
  await away.locator('.vsp-main-btn').click();
  await expect(away).toBeHidden();
  await expect.poll(() => page.evaluate(() => window.VildaShell.getCurrentRoute())).toBe('start');
  await expect(start.locator('#vhomePatientOverview > .vilda-auth-card')).toBeVisible();

  await (await openPopover(page)).locator('.vsp-main-btn').click();
  await expect.poll(() => visitMode(start)).toBe('new');
  await start.locator('#vhomeGabinetHeader').getByRole('tab', { name: 'Analiza', exact: true }).click();
  await start.locator('#weight').fill('47');
  await start.locator('#weight').blur();
  await (await openPopover(page)).locator('.vsp-main-btn').click();
  await expect(page.locator('#vildaHeaderSaveStatus [data-header-save-label]')).toHaveText(/^Wizyta \d{2}\.\d{2} · zapisano$/u);
  await toLab(page);
  const back = await openPopover(page);
  expect(await actionKeys(back)).toEqual(['return', 'documents']);
  await expect(back.locator('.vsp-main-btn')).toHaveText('Wróć do wizyty');
  await back.locator('.vsp-main-btn').click();
  await expect.poll(() => page.evaluate(() => window.VildaShell.getCurrentRoute())).toBe('start');
  expect(await visitMode(start)).toBe('new');
});
