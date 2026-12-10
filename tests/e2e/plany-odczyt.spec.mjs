import { expect, test } from '@playwright/test';
import { createFictionalAccount, fictionalPatient, shellFrame, useSavedFixturePlan } from '../support/centile-live-fixture.mjs';

// P-PLANY-ODCZYT (2026-12-10): dodanie kroku z dniem przypomnienia przy otwartej zakladce "Plany opieki"
// w Karcie pacjenta nie przebudowuje calej karty i nie pokazuje "Wczytywanie planow…" — widok planow
// odswieza sie sam. Przejscie na inna zakladke przebudowuje karte (Notatki i Przypomnienia pokazuja
// kroki planow). Pomiar przed zmiana (CPU 4x, 151 fikcyjnych pacjentow): 1 przebudowa karty i ok. 40 klatek
// "Wczytywanie planow…" na zapis; po zmianie 0 i 0. Dane wylacznie fikcyjne.

test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' });

test('zapis kroku planu w Karcie pacjenta odswieza tylko plany, a inna zakladka przebudowuje karte', async ({ page, context }) => {
  test.setTimeout(240_000);
  await context.route(url => /^https?:$/.test(url.protocol) && url.hostname !== '127.0.0.1', route => route.abort());
  let frame = await createFictionalAccount(page, { shell: true, waitForAccountReadyBeforeReload: true });
  const target = fictionalPatient({ firstName: 'Planowa' });
  const other = fictionalPatient({ firstName: 'Inna', sex: 'M', age: 9 });
  const { patientId } = await frame.evaluate(async ({ target, other }) => {
    const V = window.VildaVault;
    const iso = days => { const d = new Date(); d.setDate(d.getDate() - days); return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-'); };
    let seq = 0; const op = () => 'fikcyjna-operacja-plany-odczyt-' + (++seq);
    async function plan(id, title) {
      let r = await V.mutateCarePlan({ patientId: id, operationId: op(), action: 'create', title, goal: 'Fikcyjny cel planu' });
      let p = r.plan || await V.getCarePlan(r.planId);
      r = await V.mutateCarePlan({ patientId: id, planId: p.id, baseRev: p.rev, operationId: op(), action: 'addStep',
        step: { title: 'Fikcyjny pierwszy krok', kind: 'Badanie', state: 'pending', reminderDateISO: iso(-10), eventDateISO: null, eventTime: null, description: 'Fikcyjny opis.' } });
      if (!r || !r.saved) throw new Error('addStep');
    }
    const second = await V.savePatient({ ...other, visit: { version: 1, visitId: crypto.randomUUID(), clinicalDateISO: iso(20), createdAtISO: iso(20) + 'T12:00:00.000Z', origin: 'explicit' } }, { dedup: false });
    await V.savePatientNote({ patientId: second.patientId, title: 'Fikcyjna notatka innego pacjenta', body: 'Fikcyjny opis.', category: 'general', clinicalDateISO: iso(5) });
    await plan(second.patientId, 'Fikcyjny plan innego pacjenta');
    const saved = await V.savePatient({ ...target, visit: { version: 1, visitId: crypto.randomUUID(), clinicalDateISO: iso(1), createdAtISO: iso(1) + 'T12:00:00.000Z', origin: 'explicit' } }, { dedup: false });
    await V.savePatientNote({ patientId: saved.patientId, title: 'Fikcyjna notatka planowej', body: 'Fikcyjny opis wizyty.', category: 'general', clinicalDateISO: iso(1) });
    await plan(saved.patientId, 'Fikcyjny plan kontroli');
    return { patientId: saved.patientId };
  }, { target, other });

  await page.reload({ waitUntil: 'load' });
  frame = await shellFrame(page);
  for (const owner of [page, frame]) {
    await owner.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaAuthUI?.isBootReady(), null, { timeout: 120_000 });
    if (!await owner.evaluate(() => window.VildaProAccess?.hasAccess())) await useSavedFixturePlan(owner);
  }
  const office = frame.locator('#vhomeGabinetStart [data-entry="office"]');
  const recent = frame.locator('#vhomeGabinetStart .vgs-recent');
  await expect(office.or(recent).filter({ visible: true })).toBeVisible({ timeout: 120_000 });
  if (await office.isVisible()) await office.click();
  await recent.locator('button.vgs-recent-row', { hasText: target.name }).click();
  await frame.waitForFunction(id => document.querySelector('#vhomePatientOverview .vhome-native-patient-card')?.dataset.homePatientId === id, patientId, { timeout: 120_000 });

  const host = frame.locator('.vilda-patient-tab-content[data-tab="care"]');
  await frame.locator('.vilda-patient-tab[data-tab="care"]:visible').click();
  await expect(host.locator('.vcp-row', { hasText: 'Fikcyjny plan kontroli' })).toBeVisible({ timeout: 60_000 });
  await expect(host).not.toContainText('Fikcyjny plan innego pacjenta');
  await host.locator('.vcp-row', { hasText: 'Fikcyjny plan kontroli' }).click();
  const addButton = host.getByRole('button', { name: '+ Dodaj krok' });
  await expect(addButton).toBeVisible({ timeout: 60_000 });
  // Odczyty po otwarciu karty (np. uzupelnienie dat) moga jeszcze przebudowac karte: zapis mierzymy po ciszy.
  await page.waitForTimeout(3000);

  await addButton.click();
  const dialog = frame.locator('dialog.vcp-dialog[open]');
  const title = 'Fikcyjny krok z przypomnieniem';
  await dialog.getByLabel('Co jest do zrobienia?').fill(title);
  await dialog.getByLabel('Dzień przypomnienia / sprawdzenia').fill(new Date(Date.now() + 14 * 864e5).toISOString().slice(0, 10));
  await frame.evaluate(() => {
    const card = document.querySelector('#vhomePatientOverview .vhome-native-patient-card');
    const care = document.querySelector('.vilda-patient-tab-content[data-tab="care"]');
    const probe = window.__planyOdczyt = { card, care, cardSwaps: 0, careSwaps: 0, loading: 0, done: false };
    const tick = () => {
      if (probe.done) return;
      const nowCard = document.querySelector('#vhomePatientOverview .vhome-native-patient-card');
      const nowCare = document.querySelector('.vilda-patient-tab-content[data-tab="care"]');
      if (nowCard !== probe.card) { probe.cardSwaps++; probe.card = nowCard; }
      if (nowCare !== probe.care) { probe.careSwaps++; probe.care = nowCare; }
      if (!document.querySelector('dialog.vcp-dialog[open]') && nowCare && nowCare.textContent.includes('Wczytywanie planów')) probe.loading++;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await dialog.getByRole('button', { name: 'Dodaj krok', exact: true }).click();
  await expect(dialog).toHaveCount(0, { timeout: 60_000 });
  await expect(host).toContainText(title, { timeout: 60_000 });
  // Odswiezenia po zapisie (zdarzenia sejfu, odczyt karty w tle) koncza sie w ciagu kilku sekund.
  await page.waitForTimeout(4000);
  const probe = await frame.evaluate(() => { const p = window.__planyOdczyt; p.done = true; return { cardSwaps: p.cardSwaps, careSwaps: p.careSwaps, loading: p.loading }; });
  expect(probe).toEqual({ cardSwaps: 0, careSwaps: 0, loading: 0 });
  await expect(host).toContainText(title);

  // Inna zakladka: karta przebudowuje sie z aktualnymi notatkami (kroki planow sa w Notatkach i Przypomnieniach).
  const careBefore = await host.elementHandle();
  await frame.locator('.vilda-patient-tab[data-tab="notes"]:visible').click();
  await frame.waitForFunction(old => {
    const now = document.querySelector('.vilda-patient-tab-content[data-tab="care"]');
    return !!now && now !== old;
  }, careBefore, { timeout: 60_000 });
  await expect(frame.locator('.vilda-patient-tab-content[data-tab="notes"]:visible')).toContainText('Fikcyjna notatka planowej', { timeout: 60_000 });
  await frame.locator('.vilda-patient-tab[data-tab="care"]:visible').click();
  await expect(host.locator('.vcp-row', { hasText: 'Fikcyjny plan kontroli' })).toBeVisible({ timeout: 60_000 });
  await host.locator('.vcp-row', { hasText: 'Fikcyjny plan kontroli' }).click();
  await expect(host).toContainText(title, { timeout: 60_000 });
});
