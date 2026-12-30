import { expect, test } from '../support/test-czas.mjs';
import { createFictionalVault, fictionalPatient, readyForPatient, shellFrame } from '../support/centile-live-fixture.mjs';
import { finishDocProVisit, openPatientOverview, openVisitAnalysis, runCardAction } from '../support/gabinet-visit-navigation.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';

// P-WIEK-PO-ZMIANIE-DATY: wcześniejsze oceny pokwitania z dniem (decyzja właściciela 2026-12-29). Osoby są fikcyjne.
test.use({ chwila: '2026-12-21T12:00:00Z', serviceWorkers: 'block', reducedMotion: 'reduce', actionTimeout: 30_000,
  ...(process.env.WIEK_ZRZUTY && { deviceScaleFactor: 2 }) });
test.setTimeout(300_000);
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => document.addEventListener('DOMContentLoaded', () => window.VildaFileExport?.setAutoBackupEnabled?.(false), { once: true }));
  await page.route(url => url.hostname !== '127.0.0.1' && !['data:', 'blob:'].includes(url.protocol), route => route.abort());
  page.on('dialog', dialog => dialog.accept());
});
const zrzut = async (page, nazwa) => { if (process.env.WIEK_ZRZUTY) { await page.waitForTimeout(400); await page.screenshot({ path: `${process.env.WIEK_ZRZUTY}/${nazwa}.png` }); } };

const ocena = (stage, ageMonths, observedAtISO) => ({ stage, sex: 'M', ageMonths, observedAtISO, source: 'clinician-entry' });
// Wizyta z 20.06.2026: 143 cm, G2 z tego dnia. Wiek 11;0 jak od 15.06.2015, a od 15.06.2014 to 12;0.
function osoba(user = {}, osie = {}) {
  const p = fictionalPatient({ firstName: 'Bazowy', age: 11, height: 143, weight: 43 });
  delete p.chartCreator; delete p.zscore.x; delete p.user.dobISO;
  Object.assign(p.user, { age: 11, ageMonths: 0, measuredAtISO: '2026-06-20',
    pubertyAssessment: { version: 1, sex: 'M', observations: { G: ocena(2, 132, '2026-06-20'), Th: null, P: null, ...osie } } }, user);
  p.advanced.data.currentAgeMonths = p.user.age * 12 + p.user.ageMonths;
  p.advanced.data.measurements = [];
  return p;
}
const oceny = f => f.evaluate(() => {
  const o = window.VildaDataImportExport.captureCurrentUserDataReadOnly().user.pubertyAssessment.observations;
  return Object.fromEntries(Object.entries(o).filter(x => x[1]).map(([os, x]) => [os, [x.stage, x.ageMonths, x.observedAtISO]]));
});
const norma = f => f.evaluate(() => { window.calculateGrowthAdvanced?.(); return document.body.textContent.match(/norma ≥[^·]*?\((?:G II|okres[^)]*)\)/)?.[0] ?? null; });
const kontekst = f => f.evaluate(() => { const g = window.VildaPubertyAssessmentContext.readActiveContext().growth; return [g.stage, g.ageMonths, g.reason]; });
const decyzja = f => f.evaluate(() => window.VildaSaveStatusIndicator.getCurrentDecision().state);
const wizyty = (f, id) => f.evaluate(async i => (await window.VildaVault.getPatientVisits(i)).map(r => r.payload.user), id);
const stanWizyty = (f, id) => f.evaluate(i => { const v = window.VildaHomeEncounter.state(i); return v.busy ? 'zajęta' : v.mode; }, id);
async function wpisz(f, pola) {
  for (const [id, tekst] of Object.entries(pola)) { await f.locator('#' + id).fill(tekst); await f.locator('#' + id).press('Tab'); }
  await f.waitForTimeout(1500);
}
const info = f => f.locator('[data-dob-measurements="info"]'), uwaga = f => f.locator('[data-dob-measurements="check"]');
const POMIARY = data => `Wiek przy pomiarach z podanym dniem przeliczono według daty urodzenia ${data}. Liczba pomiarów: 1. Sprawdź wyniki.`;
const OCENY = data => `Wiek przy wcześniejszych ocenach pokwitania przeliczono według daty urodzenia ${data}. Liczba ocen: 1. Sprawdź wyniki.`;
const W_TRAKCIE = 'norma ≥4 cm/rok w trakcie pokwitania (G II)';
async function nowaWizyta(f, id, pola = { age: '11', ageMonths: '6' }) {
  await openPatientOverview(f, id);
  await openVisitAnalysis(f, 'new');
  await wpisz(f, { ...pola, height: '146', weight: '46' });
}

test('Start: G2 z dniem zmienia wiek z datą, etap zostaje w normie tempa, a zapisana wizyta się nie zmienia', async ({ page }) => {
  const { frame: f, ids } = await createFictionalVault(page, { waitForAccountReadyBeforeReload: true },
    { a: osoba({}, { P: ocena(1, 100, null) }), b: osoba({ firstName: 'Beata', dobISO: '2014-06-15', age: 12 }, { G: ocena(2, 144, '2026-06-20') }) });
  const [zapisana] = await wizyty(f, ids.a);
  await nowaWizyta(f, ids.a);
  expect(await oceny(f)).toEqual({ G: [2, 132, '2026-06-20'], P: [1, 100, null] });

  // Pełna data przed końcem wpisu niczego nie przelicza.
  await f.locator('#dobInput').pressSequentially('15-06-2014');
  expect((await oceny(f)).G[1]).toBe(132);
  await f.locator('#dobInput').press('Tab');
  await f.waitForTimeout(1500);
  expect(await oceny(f)).toEqual({ G: [2, 144, '2026-06-20'], P: [1, 100, null] });
  await expect(info(f)).toHaveText(POMIARY('15-06-2014') + ' ' + OCENY('15-06-2014'));
  await expect(uwaga(f)).toHaveText('Sprawdź wiek przy ocenach pokwitania bez podanego dnia (liczba: 1). Aplikacja go nie zmieniła.');
  expect(await kontekst(f)).toEqual([2, 144, 'historical']);
  expect(await norma(f)).toBe(W_TRAKCIE);
  await info(f).scrollIntoViewIfNeeded();
  await zrzut(page, 'komputer-pokwitanie');
  await page.setViewportSize({ width: 390, height: 844 });
  await info(f).scrollIntoViewIfNeeded();
  expect(await f.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  await zrzut(page, 'telefon-pokwitanie');
  await page.setViewportSize({ width: 1280, height: 800 });

  // F5 zachowuje nowy wiek i niczego nie liczy drugi raz.
  await page.reload();
  await f.waitForFunction(id => { const v = window.VildaHomeEncounter?.state?.(id); return v?.mode === 'new' && !v.busy; }, ids.a);
  await expect.poll(() => oceny(f)).toEqual({ G: [2, 144, '2026-06-20'], P: [1, 100, null] });
  await runCardAction(f, 'finish');
  await expect.poll(() => stanWizyty(f, ids.a), { timeout: 60_000 }).toBe('browse');
  const po = await wizyty(f, ids.a);
  expect(po.find(u => u.height === 143)).toEqual(zapisana);
  expect(po.find(u => u.height === 146).pubertyAssessment.observations.G.ageMonths).toBe(144);

  // Porównanie: ten sam opis okresu co u osoby z datą od początku.
  const tempo = async id => {
    await openPatientOverview(f, id);
    await f.locator('#vhomeGabinetHeader').getByRole('tab', { name: 'Analiza', exact: true }).click();
    const tekst = f.locator('#vhomeVisitComparison');
    await expect(tekst).toContainText('Tempo wzrastania');
    await tekst.getByRole('button', { name: 'Szczegóły porównania' }).click();
    const okno = f.locator('#vhomeVisitComparisonDialog');
    const opis = (await okno.innerText()).split('\n').filter(x => /Tempo|norma|pokwitani/i.test(x));
    await okno.getByRole('button', { name: 'Zamknij', exact: true }).last().click();
    return opis;
  };
  await nowaWizyta(f, ids.b, {});
  await runCardAction(f, 'finish');
  await expect.poll(() => stanWizyty(f, ids.b), { timeout: 60_000 }).toBe('browse');
  const odRazu = await tempo(ids.b);
  expect(odRazu.join(' ')).toContain('w trakcie pokwitania (G II)');
  expect(await tempo(ids.a)).toEqual(odRazu);
});

test('„Edytuj wizytę”: powrót do poprzedniej daty przywraca ręczny wiek oceny i nie zostawia zmian', async ({ page }) => {
  // Zapisana wizyta z 21.12.2026 przenosi wcześniejszą G2 z wiekiem wpisanym ręcznie: 128 mies. zamiast 132.
  const { frame: f, ids } = await createFictionalVault(page, { waitForAccountReadyBeforeReload: true }, {
    a: osoba({ dobISO: '2015-06-15', ageMonths: 6, height: 146, measuredAtISO: '2026-12-21' }, { G: ocena(2, 128, '2026-06-20') }), b: osoba({ firstName: 'Beata' }) });
  await openPatientOverview(f, ids.a);
  await openVisitAnalysis(f, 'restore');
  await f.waitForTimeout(1500);
  expect((await oceny(f)).G[1]).toBe(128);
  expect(await decyzja(f)).not.toBe('dirty');
  // Data z kartoteki jest w formularzu tylko do odczytu; pole odblokowuje się tu jak przy dacie wpisanej ręcznie.
  await f.evaluate(() => { const p = document.getElementById('dobInput'); p.readOnly = false; delete p.dataset.dobSource; });
  await wpisz(f, { dobInput: '15-06-2014' });
  expect((await oceny(f)).G[1]).toBe(144);
  await expect(info(f)).toContainText(OCENY('15-06-2014'));
  await wpisz(f, { dobInput: '15-06-2015' });
  expect(await oceny(f)).toEqual({ G: [2, 128, '2026-06-20'] });
});

test('DocPro: data przelicza ocenę w obu oknach, wizytę można tam zakończyć', async ({ page }) => {
  const { frame: start, ids } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true }, { a: osoba(), b: osoba({ firstName: 'Beata' }) });
  await nowaWizyta(start, ids.a);
  await (await visibleChromeMenu(page)).locator('a[href="docpro.html"]').click();
  const docpro = await shellFrame(page, 'DocPro');
  await readyForPatient(docpro);
  const potwierdzenie = docpro.locator('#professionalConfirmBtn');
  if (await potwierdzenie.isVisible()) await potwierdzenie.click();
  await expect(docpro.locator('html')).toHaveAttribute('data-docpro-visit-mode', 'edit', { timeout: 60_000 });
  await wpisz(docpro, { dobInput: '15-06-2014' });
  await expect(info(docpro)).toHaveText(POMIARY('15-06-2014') + ' ' + OCENY('15-06-2014'));
  for (const okno of [docpro, start]) {
    expect((await oceny(okno)).G).toEqual([2, 144, '2026-06-20']);
    expect(await kontekst(okno)).toEqual([2, 144, 'historical']);
  }
  await finishDocProVisit(docpro);
  await expect.poll(() => stanWizyty(start, ids.a), { timeout: 60_000 }).toBe('browse');
  const po = await wizyty(start, ids.a);
  expect(po.map(u => [u.height, u.pubertyAssessment.observations.G.ageMonths]).sort()).toEqual([[143, 132], [146, 144]]);
});

test('„Edytuj pacjenta”: nowa wizyta ma ocenę w nowym wieku; dzień oceny sprzed urodzenia daje ostrzeżenie', async ({ page }) => {
  const { frame: f, ids } = await createFictionalVault(page, { waitForAccountReadyBeforeReload: true },
    { a: osoba({ dobISO: '2015-06-15' }, { P: ocena(1, 12, '2014-03-10') }), b: osoba({ firstName: 'Beata' }) });
  const [zapisana] = await wizyty(f, ids.a);
  await f.evaluate(async id => {
    const V = window.VildaVault, { profile } = await V.getPatient(id);
    await V.savePatientProfile({ patientId: id, expectedRevisionId: profile.revisionId, data: { ...profile.data, user: { ...profile.data.user, dobISO: '2014-06-15' } } });
  }, ids.a);
  await nowaWizyta(f, ids.a, {});
  expect(await oceny(f)).toEqual({ G: [2, 144, '2026-06-20'], P: [1, 12, '2014-03-10'] });
  await expect(info(f)).toHaveText(POMIARY('15-06-2014') + ' ' + OCENY('15-06-2014'));
  await expect(uwaga(f)).toHaveText('Dzień oceny pokwitania jest wcześniejszy niż data urodzenia (liczba ocen: 1). Wieku nie przeliczono. Sprawdź obie daty.');
  expect(await norma(f)).toBe(W_TRAKCIE);
  await uwaga(f).scrollIntoViewIfNeeded();
  await zrzut(page, 'komputer-pokwitanie-sprzed-urodzenia');
  expect(await wizyty(f, ids.a)).toEqual([zapisana]);
});
