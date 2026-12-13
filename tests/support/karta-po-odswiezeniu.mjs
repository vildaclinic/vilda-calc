import { expect } from '@playwright/test';
import { choosePatient, prepareGabinet } from './gabinet-patient-fixture.mjs';
import { readyForPatient, shellFrame } from './centile-live-fixture.mjs';
import { cardHeaderCompact, openPatientPopover, ownerPage } from './gabinet-visit-navigation.mjs';

// P-KARTA-PO-ODSWIEZENIU (decyzja właściciela 2026-12-08): po odświeżeniu strony albo
// ponownym uruchomieniu aplikacji Start pamięta wybranego pacjenta, ale nie wizytę, którą
// pokazywał. Otwarcie karty z menu, z pigułki albo z „Otwartej karty” czyta wtedy ostatnią
// zapisaną wizytę, więc nagłówek ma jej datę, „Tylko odczyt” i w „Opcjach” „Edytuj wizytę
// z …”. Wspólny scenariusz dla projektu desktop i mobile. Dane wyłącznie FIKCYJNE.

const OCZEKIWANIE = 90_000;

// Najnowsza wizyta pacjenta w szyfrowanym sejfie (identyfikatory, nie treść).
export function ostatniaWizyta(frame, patientId) {
  return frame.evaluate(async id => {
    const [latest] = await window.VildaVault.getPatientVisits(id);
    return latest ? { visitId: latest.visitId, snapshotId: latest.snapshotId, rev: latest.rev } : null;
  }, patientId);
}

function stanWizyty(frame, patientId) {
  return frame.evaluate(id => {
    const status = window.VildaHomeEncounter.state(id);
    return { mode: status.mode, visitId: status.visitId, snapshotId: status.snapshotId, rev: status.revision, busy: status.busy };
  }, patientId);
}

// Nagłówek karty pokazuje ostatnią wizytę „Tylko odczyt”, a „Opcje” mają jej edycję.
// Zwraca etykietę przycisku edycji, np. „Edytuj wizytę z 17.06.2026”.
export async function oczekujEdycjiOstatniejWizyty(frame, patientId) {
  const header = frame.locator('#vhomeGabinetHeader');
  const latest = await ostatniaWizyta(frame, patientId);
  expect(latest, 'fikcyjny pacjent ma zapisaną wizytę').toBeTruthy();
  await expect.poll(() => stanWizyty(frame, patientId), { timeout: OCZEKIWANIE })
    .toEqual({ mode: 'browse', ...latest, busy: false });
  await expect(header).toBeVisible();
  await expect(header.locator('.gb-visit-source')).toHaveText(/^Wizyta \d{2}\.\d{2}\.\d{4}$/);
  const date = (await header.locator('.gb-visit-source time').textContent()).trim();
  if (await cardHeaderCompact(frame)) {
    // P-NAGLOWKI-TELEFON-A: telefon pokazuje „Tylko odczyt” i edycję wizyty tylko w pigułce i jej okienku.
    await expect(ownerPage(frame).locator('#vildaHeaderSaveStatus [data-header-save-label]')).toHaveText('Tylko odczyt');
    const popover = await openPatientPopover(frame);
    const edit = popover.locator('[data-vsp-action="edit"]');
    await expect(edit.locator('.vsp-row-title')).toHaveText('Edytuj wizytę z ' + date);
    return { edit, options: null, label: 'Edytuj wizytę z ' + date, latest };
  }
  await expect(header.locator('.gb-readonly-badge')).toBeVisible();
  const options = header.getByRole('button', { name: 'Opcje', exact: true });
  await options.click();
  const edit = header.locator('#gbVisitActions').getByRole('button', { name: 'Edytuj wizytę z ' + date, exact: true });
  await expect(edit).toBeVisible();
  return { edit, options, label: 'Edytuj wizytę z ' + date, latest };
}

// Konto z dwoma fikcyjnymi pacjentami, karta Antoniego „Tylko odczyt”, potem F5.
// Po odświeżeniu Start stoi na ekranie startowym, a stan wizyty jest pusty: tak wygląda
// też aplikacja na iPhonie, gdy iOS zamknie ją w tle.
export async function kartaPoOdswiezeniu(page) {
  const { frame, ids } = await prepareGabinet(page);
  await choosePatient(frame, 'Antoni');
  const przed = await oczekujEdycjiOstatniejWizyty(frame, ids.a);
  await page.keyboard.press('Escape');
  if (przed.options) await expect(przed.options).toHaveAttribute('aria-expanded', 'false');
  else await expect(przed.edit).toBeHidden();
  await page.reload({ waitUntil: 'load' });
  const start = await shellFrame(page);
  await readyForPatient(start);
  await expect(start.locator('[data-vhome-screen="start"]')).toBeVisible({ timeout: OCZEKIWANIE });
  expect(await start.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBe(ids.a);
  // Warunek błędu sprzed poprawki: Start nie zna wyświetlanej wizyty, a formularz jest zapisany.
  expect(await stanWizyty(start, ids.a)).toMatchObject({ mode: 'browse', visitId: null, snapshotId: null });
  await expect.poll(() => start.evaluate(() => window.VildaSaveStatusIndicator.getCurrentDecision().state)).toBe('saved');
  return { start, ids, etykieta: przed.label };
}
