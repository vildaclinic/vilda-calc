import { expect, test as base } from '@playwright/test';
import { fictionalCareCloud } from '../support/care-plans-sync-fixture.mjs';
import { beginTemplate, fillTemplateFirstStep, previewTemplateDraft, TEMPLATE_ROOT } from '../support/care-templates-fixture.mjs';
import { signIn } from '../support/bezczynnosc-karta.mjs';
import { createFictionalAccount, createFictionalVault, fictionalPatient, readyForPatient, shellFrame, useSavedFixturePlan } from '../support/centile-live-fixture.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';
import { prepareDocProUserFlow } from '../support/clear-current-state-fixture.mjs';
import { openPatientOverview, openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { DIALOG as GH_DIALOG, openEdit, openTreatment, point } from '../support/gh-punkty-karta-r3.mjs';
import { czekajNaHistorie, wybierzZakladkeKarty } from '../support/karta-czekanie.mjs';
import { O1, zapisz as zapiszOtylosc } from '../support/karta-leczenie.mjs';
import { wiersz } from '../support/otylosc-kontynuacja.mjs';
import { KONTYNUACJA, doLeczenia, widok, wpis } from '../support/otylosc-lustro.mjs';
import { CHWILA, OTYLOSC, nastolatek, otworz } from '../support/otylosc-sekcja.mjs';
import { rozwin } from '../support/otylosc-wiersz.mjs';
import { fillMeasurement } from '../support/visit-identity-fixture.mjs';
import { SAVED, addPatient, clickSignOut, expectEditorQuestion, expectNoQuestion, expectSignedOut, openSavedVisit, signOutDiscarding, signOutQuestion, unlocked } from '../support/wylogowanie.mjs';

// P-WYLOGUJ-PYTANIE: jedna zasada dla wszystkich okien edycji. „Wyloguj się” pyta wtedy, gdy o niezapisane zmiany
// pytałoby zamknięcie tego okna, a okno bez własnego pytania porównuje swoje pola. Samo otwarcie okna nie pyta.
// Każde okno jest sprawdzane w obu kierunkach. Wyłącznie fikcyjne konto i fikcyjna pacjentka.
// Pytanie zadaje tylko okno aplikacji. Natywne okno przeglądarki („Opuścić stronę?”) byłoby drugim pytaniem pod rząd.
const test = base.extend({
  native: [async ({ page }, use) => {
    const native = [];
    page.on('dialog', dialog => { native.push(dialog.type()); dialog.accept().catch(() => {}); });
    await use(native);
    expect(native).not.toContain('beforeunload');
  }, { auto: true }],
});
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce', actionTimeout: 20_000 });
test.setTimeout(150_000);
// Niektóre okna pytają natywnie o odrzucenie zmian przy własnym „Anuluj”. Od „Wyloguj się” nie może paść żadne takie pytanie.
async function leaveWithoutSaving(page, native) {
  native.length = 0;
  await signOutDiscarding(page);
  await expectSignedOut(page);
  expect(native).toEqual([]);
}

const account = page => createFictionalAccount(page, { shell: true, pro: true });
async function openTool(frame, name) {
  const more = frame.locator('#vhomeOtherToolsToggle');
  if (await more.getAttribute('aria-expanded') === 'false') await more.click();
  await frame.locator(`[data-home-tool="${name}"]`).click();
  return frame.locator('#vhomeToolDialog').frameLocator('iframe[data-home-tool-draft]');
}

test('Okna Gabinetu: niezastosowany wpis w „Ciśnieniu i tętnie”, „Spożyciu” i danych okołoporodowych pyta', async ({ page, native }) => {
  const { frame } = await openSavedVisit(await account(page));
  const dialog = frame.locator('#vhomeToolDialog');
  const pressure = await openTool(frame, 'pressure'), systolic = pressure.locator('[data-home-tool-field="sbpRaw"]');
  await expect(systolic).toBeEditable();
  await expectNoQuestion(page);
  await systolic.fill('120');
  await expectEditorQuestion(page);
  await expect(systolic).toHaveValue('120');
  await dialog.getByRole('button', { name: 'Anuluj', exact: true }).click();
  await expect(dialog).toBeHidden();
  // „Pomiary” w „Szacowanym spożyciu energii”: wiersz dopisany, ale niezastosowany.
  const intake = await openTool(frame, 'intake');
  await expect(intake.locator('.vhome-tool-intake-kpis')).toBeVisible({ timeout: 30_000 });
  await expectNoQuestion(page);
  await intake.getByRole('button', { name: 'Dodaj pomiar', exact: true }).click();
  await intake.getByRole('group', { name: 'Pomiar historyczny' }).last().getByLabel('Wiek · lata', { exact: true }).fill('9');
  await expectEditorQuestion(page);
  await dialog.getByRole('button', { name: 'Anuluj', exact: true }).click();
  await expect(dialog).toBeHidden();
  const perinatal = frame.locator('#vhomePerinatalDialog'), birthWeight = perinatal.locator('[data-home-birth-field="weight"]');
  await frame.locator('#vhomePerinatalButton').click();
  await expect(birthWeight).toBeEditable();
  await expectNoQuestion(page);
  await birthWeight.fill('3200');
  await expectEditorQuestion(page);
  await perinatal.locator('.vhome-dialog-cancel').click();
  await expect(perinatal).toBeHidden();
  native.length = 0;
  await clickSignOut(page);
  await expectSignedOut(page);
  expect(native).toEqual([]);
});

test('„Siatki centylowe”: samo zaznaczenie ustawienia publikacji pyta, a otwarte okno nie', async ({ page, native }) => {
  const { frame } = await openSavedVisit(await account(page));
  await frame.getByRole('combobox', { name: 'Siatki referencyjne', exact: true }).selectOption('PALCZEWSKA');
  await frame.waitForFunction(() => window.VildaAdvancedGrowth.advGrowthPredictionsMatchCurrentInput());
  expect(await frame.evaluate(() => window.VildaHomeGrowth.openCharts({ mode: 'pdf' }))).toBe(true);
  const dialog = frame.locator('#vhomeGrowthChartsDialog');
  await dialog.getByRole('button', { name: 'Ustawienia publikacji i komentarze', exact: true }).click();
  const choice = dialog.getByLabel('Siatki do publikacji', { exact: true });
  await expect(choice).not.toBeChecked();
  await expectNoQuestion(page);
  await choice.check();
  await expectEditorQuestion(page);
  await expect(choice).toBeChecked();
  await leaveWithoutSaving(page, native);
});

test('„Moje szablony”: zmiana z poprzedniego kroku pyta także w „Podglądzie”, a edycja otwarta bez zmian nie', async ({ page, native }) => {
  await fictionalCareCloud({ independentDocuments: true }).attach(page.context());
  const frame = await account(page), id = await addPatient(frame);
  await openPatientOverview(frame, id);
  await wybierzZakladkeKarty(frame, 'care');
  await frame.locator('#vhomePatientOverview').getByRole('button', { name: 'Moje szablony', exact: true }).click();
  const library = frame.locator(TEMPLATE_ROOT);
  await expect(library.getByRole('button', { name: 'Nowy szablon', exact: true })).toBeEnabled({ timeout: 20_000 });
  await expectNoQuestion(page);
  await beginTemplate(library, 'Fikcyjny schemat');
  await fillTemplateFirstStep(library);
  await previewTemplateDraft(library);
  await expectEditorQuestion(page);
  await library.getByRole('button', { name: 'Zapisz szablon', exact: true }).click();
  await library.locator('.vct-template-row').getByRole('button', { name: 'Podgląd', exact: true }).click();
  await library.getByRole('button', { name: 'Edytuj', exact: true }).click();
  // Kliknięcie w pole i przejście do innego kroku to jeszcze nie zmiana.
  await library.getByLabel('Nazwa etapu', { exact: true }).click();
  await library.getByRole('button', { name: 'Wstecz', exact: true }).click();
  await expect(library.getByLabel('Nazwa szablonu', { exact: true })).toHaveValue('Fikcyjny schemat');
  await expectNoQuestion(page);
  await library.getByRole('button', { name: 'Dalej', exact: true }).click();
  await expect(library.getByLabel('Nazwa etapu', { exact: true })).toHaveValue('Fikcyjny etap');
  await expectNoQuestion(page);
  await library.getByLabel('Nazwa etapu', { exact: true }).fill('Fikcyjny etap poprawiony');
  await previewTemplateDraft(library);
  await expectEditorQuestion(page);
  await leaveWithoutSaving(page, native);
});

test('Historia Karty: poprawiona masa dawnego pomiaru pyta, a okno poprawki otwarte bez zmian nie', async ({ page, native }) => {
  const frame = await account(page);
  const id = await addPatient(frame, SAVED, record => {
    record.advanced.data.measurements = [{ uid: 'm-fikc-1', dateISO: '2024-02-18', ageMonths: 96, height: 126, weight: 24 },
      { uid: 'm-fikc-2', dateISO: '2026-02-18', ageMonths: 120, height: 134, weight: 27.5 }];
  });
  await openPatientOverview(frame, id);
  await wybierzZakladkeKarty(frame, 'timeline');
  await czekajNaHistorie(frame);
  await frame.locator('.vilda-patient-timeline-list').getByRole('button', { name: 'Akcje dla pomiaru', exact: true }).last().click();
  await frame.locator('.vilda-timeline-measure-menu').getByRole('button', { name: 'Edytuj', exact: true }).click();
  const weight = frame.locator('.vilda-quick-measure-overlay input[inputmode=decimal]').nth(1);
  await expect(weight).toHaveValue('24');
  await weight.click();
  await expectNoQuestion(page);
  await weight.fill('28.5');
  await expectEditorQuestion(page);
  await expect(weight).toHaveValue('28.5');
  await leaveWithoutSaving(page, native);
});

test('Karta, „Leczenie”: punkt GH i rozpoznanie pytają po zmianie, a otwarte nie', async ({ page, native }) => {
  const { frame } = await openSavedVisit(await account(page), SAVED, record => {
    record.ghTherapyPoints = [point('fikc-wyl-1', 'start', 9, 3, 25, 128, 0.8), point('fikc-wyl-2', 'continue', 10, 3, 28, 134, 0.9)];
  });
  await openTreatment(frame);
  await openEdit(frame, 'fikc-wyl-2');
  const gh = frame.locator(GH_DIALOG), weight = gh.getByLabel(/^Masa/).first();
  await expect(weight).toBeEditable();
  await expectNoQuestion(page);
  await weight.fill('28.4');
  await expectEditorQuestion(page);
  await gh.getByRole('button', { name: /^(Anuluj|Zamknij)$/ }).first().click();
  const discard = gh.getByRole('button', { name: /^Odrzuć/ });
  await expect.poll(async () => { if (await discard.isVisible()) await discard.click(); return gh.isVisible(); }).toBe(false);
  await frame.locator('[data-treatment-action="new-diagnosis"]').first().click();
  const name = frame.getByLabel('Nazwa rozpoznania', { exact: true });
  await expect(name).toBeEditable();
  await expectNoQuestion(page);
  await name.fill('Fikcyjne rozpoznanie');
  await expectEditorQuestion(page);
  await expect(name).toHaveValue('Fikcyjne rozpoznanie');
  await leaveWithoutSaving(page, native);
});

test('Karta, zmieniony punkt GH: po „Wyloguj się bez zapisu” przeglądarka nie pyta drugi raz', async ({ page, native }) => {
  const { frame } = await openSavedVisit(await account(page), SAVED, record => {
    record.ghTherapyPoints = [point('fikc-wyl-1', 'start', 9, 3, 25, 128, 0.8), point('fikc-wyl-2', 'continue', 10, 3, 28, 134, 0.9)];
  });
  await openTreatment(frame);
  await openEdit(frame, 'fikc-wyl-2');
  const weight = frame.locator(GH_DIALOG).getByLabel(/^Masa/).first();
  await expect(weight).toBeEditable();
  await weight.fill('28.4');
  await leaveWithoutSaving(page, native);
});

test('„Jednostki lab.”: nowy pakiet badań pyta po zaznaczeniu badania, a otwarty kreator nie', async ({ page, native }) => {
  await openSavedVisit(await account(page));
  await page.evaluate(() => window.VildaShell.navigate('lab'));
  const lab = await shellFrame(page, 'Jednostki laboratoryjne');
  await lab.waitForFunction(() => window.VildaLabConverterRuntime?.packagePuberty);
  await lab.locator('#labModePackage').click();
  await lab.locator('#labPkgNew').click();
  const name = lab.locator('#labPkgCreatorName');
  await expect(name).toBeFocused();
  await expectNoQuestion(page);
  // Samo zaznaczone badanie, bez nazwy pakietu.
  await lab.locator('#labPkgCreatorSearch').fill('lh');
  await lab.locator('#labPkgCreatorOpt-lh').check();
  await expectEditorQuestion(page);
  await expect(lab.locator('#labPkgCreatorOpt-lh')).toBeChecked();
  await leaveWithoutSaving(page, native);
});

test('Dziennik leczenia otyłości: nowy wpis pyta po wpisaniu masy, a otwarty bez zmian nie', async ({ page, native }) => {
  const frame = await account(page);
  await openPatientOverview(frame, await zapiszOtylosc(frame, O1));
  await frame.locator('#vhomePatientOverview .vhome-b1-nav [data-tab="treatment"]').click();
  await frame.locator('#vhomePatientOverview').getByRole('button', { name: 'Kontynuacja', exact: true }).first().click();
  const entry = frame.locator('.vdo-dialog'), weight = entry.locator('#vdoW');
  await expect(weight).toBeEditable();
  await weight.click();
  await expectNoQuestion(page);
  await weight.fill('83,2');
  await expectEditorQuestion(page);
  await expect(weight).toHaveValue('83,2');
  await leaveWithoutSaving(page, native);
});

test('DocPro: niedodany punkt leczenia otyłości i bisfosfonianem pyta, a otwarte karty nie', async ({ page, native }) => {
  await openSavedVisit(await account(page));
  await (await visibleChromeMenu(page)).locator('a[href="docpro.html"]:visible').click();
  const docpro = await shellFrame(page, 'DocPro');
  await docpro.waitForFunction(() => Boolean(window.VildaProAccess));
  await prepareDocProUserFlow(docpro);
  await docpro.locator('#toggleObesityTherapy').click();
  await docpro.locator('#obesityTabMonBtn').click();
  const weight = docpro.locator('#obesityWeight');
  await weight.click();
  await expectNoQuestion(page);
  await weight.fill('85,5');
  await expectEditorQuestion(page);
  await expect(weight).toHaveValue('85,5');
  await weight.fill('');
  await docpro.locator('#toggleBisphos').click();
  await docpro.locator('#bisphosTabMonBtn').click();
  await docpro.locator('#bisphosMonWeight').click();
  await expectNoQuestion(page);
  await docpro.locator('#bisphosMonWeight').fill('29,5');
  await expectEditorQuestion(page);
  await leaveWithoutSaving(page, native);
});

// „Usuń” wpisu leczenia otyłości zapisuje się bez okna. Test wstrzymuje zapis w sejfie i sam decyduje o jego wyniku.
async function usunWpis(page, { wstrzymaj = true } = {}) {
  await page.clock.install({ time: new Date(CHWILA) });
  await page.clock.resume();
  const { frame, id } = await otworz(page, nastolatek({ otylosc: OTYLOSC }));
  await wpis(frame, id, KONTYNUACJA);
  await doLeczenia(frame);
  await widok(frame, 'wpisy').click();
  const usuwany = wiersz(frame, KONTYNUACJA.dateISO);
  await expect(usuwany).toHaveCount(1);
  // Do 3,2 s po wczytaniu pacjenta strona wysyła pola formularza do innych kart przeglądarki (custom-fixes.js). Test zaczyna po tym
  // czasie, żeby wylogowanie nie trafiło w chwilę takiej wysyłki.
  await page.waitForTimeout(3500);
  if (wstrzymaj) await frame.evaluate(() => {
    const vault = window.VildaVault, write = vault.savePatientNoteOnce;
    vault.savePatientNoteOnce = async (...args) => {
      await new Promise((resolve, reject) => { window.e2eEntry = { resolve, reject: () => reject(new Error('Fikcyjna odmowa zapisu')) }; });
      return write.apply(vault, args);
    };
  });
  await (await rozwin(usuwany)).getByRole('button', { name: /^Usuń/ }).click();
  if (wstrzymaj) await frame.waitForFunction(() => window.e2eEntry);
  return { frame, id, usuwany };
}
// Daty wpisów w dzienniku po ponownym zalogowaniu.
async function wpisyPoZalogowaniu(page, id) {
  await signIn(page);
  const frame = await shellFrame(page);
  await frame.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaAuthUI?.isBootReady() && window.VildaDziennikOtylosci);
  let daty = null;
  await expect.poll(async () => (daty = await frame.evaluate(async patientId => {
    const newest = await window.VildaVault.getNewestSnapshot(patientId);
    return (await window.VildaDziennikOtylosci.wczytaj(patientId, newest.payload.obesityTherapyPoints)).punkty.map(punkt => punkt.dateISO).sort();
  }, id).catch(() => null)), { timeout: 15_000 }).not.toBeNull();
  return daty;
}
const POZOSTALE = OTYLOSC.map(punkt => punkt.dateISO);
const NIEPEWNY = 'Nie można jeszcze potwierdzić zapisu';

test('„Usuń” wpisu leczenia otyłości w trakcie zapisu: okno czeka i po zapisie wylogowuje samo', async ({ page, native }) => {
  const { frame, id } = await usunWpis(page);
  native.length = 0;
  await clickSignOut(page);
  await expect(signOutQuestion(page)).toHaveAccessibleName(NIEPEWNY);
  expect(await unlocked(page)).toBe(true);
  await frame.evaluate(() => window.e2eEntry.resolve());
  await expectSignedOut(page);
  expect(native).toEqual([]);
  expect(await wpisyPoZalogowaniu(page, id)).toEqual(POZOSTALE);
});

test('„Usuń” wpisu leczenia otyłości nie zapisało się: okno znika, sejf jest otwarty, a Karta podaje błąd', async ({ page, native }) => {
  const { frame, usuwany } = await usunWpis(page);
  native.length = 0;
  await clickSignOut(page);
  await expect(signOutQuestion(page)).toHaveAccessibleName(NIEPEWNY);
  await frame.evaluate(() => window.e2eEntry.reject());
  await expect(signOutQuestion(page)).toHaveCount(0);
  await expect(frame.locator('.vdo-msg-err:visible')).toContainText('Fikcyjna odmowa zapisu');
  await expect(usuwany).toHaveCount(1);
  // Okno sprawdza stan co 0,25 s. Także później nie wylogowuje.
  await page.waitForTimeout(1000);
  expect(await unlocked(page)).toBe(true);
  expect(native).toEqual([]);
});

test('„Usuń” wpisu leczenia otyłości w trakcie zapisu: „Wyloguj się mimo to” wylogowuje bez pytania przeglądarki', async ({ page, native }) => {
  await usunWpis(page);
  native.length = 0;
  await clickSignOut(page);
  await expect(signOutQuestion(page)).toHaveAccessibleName(NIEPEWNY);
  await signOutQuestion(page).getByRole('button', { name: 'Wyloguj się mimo to', exact: true }).click();
  await expectSignedOut(page);
  expect(native).toEqual([]);
});

test('„Usuń” wpisu leczenia otyłości i od razu „Wyloguj się”: szybki zapis nie wywołuje pytania', async ({ page, native }) => {
  // Pytanie, które mignęłoby na ekranie, też się liczy. Znacznik jest w głównym dokumencie i ginie przy przeładowaniu.
  const pytania = [];
  await page.exposeFunction('e2ePytanie', () => { pytania.push('okno'); });
  const { frame, id } = await usunWpis(page, { wstrzymaj: false });
  await page.evaluate(() => new MutationObserver(() => { if (document.querySelector('[data-vilda-sign-out]')) window.e2ePytanie(); }).observe(document.body, { childList: true }));
  await clickSignOut(page);
  await expectSignedOut(page);
  expect([pytania, native.filter(type => type !== 'confirm')]).toEqual([[], []]);
  expect(await wpisyPoZalogowaniu(page, id)).toEqual(POZOSTALE);
  expect(frame.isDetached()).toBe(true);
});

// P-GH-PUNKT-DWA-URZADZENIA: dawka zmieniona w drugim oknie, gdy następna wizyta była już otwarta. O wersję pyta formularz.
test('Powłoka: „Zapisz i wyloguj się” przy zmianie z drugiego okna pokazuje pytanie formularza i czeka na odpowiedź', async ({ page, context }) => {
  await page.clock.install({ time: new Date('2026-11-18T13:00:00Z') });
  await page.clock.resume();
  const osoba = fictionalPatient(), dawki = payload => payload?.ghTherapyPoints.map(({ id, doseAbs }) => [id, doseAbs]) ?? null;
  osoba.ghTherapyPoints = [point('gh-fikc-1', 'start', 12, 0, 40, 150, 1)];
  const { frame, ids: { a: id } } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true }, { a: osoba,
    b: fictionalPatient({ firstName: 'Beata', sex: 'F', age: 12, height: 150, weight: 41 }) });
  await useSavedFixturePlan(frame);
  await openPatientOverview(frame, id);
  await openVisitAnalysis(frame, 'new');
  const visitId = await frame.evaluate(patientId => window.VildaHomeEncounter.state(patientId).visitId, id);
  const wizyta = target => target.evaluate(async ({ id, visitId }) => (await window.VildaVault.getPatientVisits(id)).find(item => item.visitId === visitId)?.payload ?? null, { id, visitId });
  await page.clock.setSystemTime(new Date(await frame.evaluate(() => Date.now()) + 60_000));
  const drugie = await context.newPage();
  await drugie.goto('/index.html', { waitUntil: 'load' });
  await signIn(drugie);
  await readyForPatient(drugie);
  await drugie.evaluate(async patientId => {
    const vault = window.VildaVault, row = (await vault.getPatientVisits(patientId))[0], payload = JSON.parse(JSON.stringify(row.payload));
    Object.assign(payload.ghTherapyPoints[0], { doseAbs: 1.4, dose: 0.035 });
    await vault.updateSnapshotPayload(patientId, row.snapshotId, payload, { expectedVisit: { patientId, snapshotId: row.snapshotId, visitId: row.visitId,
      revision: row.rev, contentDigest: await vault.visitContentDigest(row.payload), isCurrent: () => true } });
  }, id);
  await drugie.close();
  await page.bringToFront();
  await fillMeasurement(frame, { height: '160.4', weight: '47.6' });

  const question = signOutQuestion(page), save = question.getByRole('button', { name: 'Zapisz i wyloguj się', exact: true });
  const pytanie = frame.getByRole('alertdialog', { name: 'Ktoś inny zmienił ten rekord po wczytaniu danych' });
  await clickSignOut(page);
  await save.click();
  await expect(pytanie.locator('li')).toHaveCount(1, { timeout: 60_000 });
  // Okno wylogowania ustąpiło, więc pytanie widać i można na nie odpowiedzieć.
  await expect(question).toBeHidden();
  await pytanie.getByRole('button', { name: 'Anuluj zapis', exact: true }).click();
  await expect(pytanie).toHaveCount(0);
  await expect(question.getByRole('alert')).toHaveText('Zapis anulowany — nic nie zmieniono.');
  expect([await unlocked(page), await wizyta(frame)]).toEqual([true, null]);
  await expect(frame.locator('#weight')).toHaveValue('47.6');
  await save.click();
  await pytanie.getByRole('button', { name: /formularz/ }).click({ timeout: 60_000 });
  await expectSignedOut(page);
  await signIn(page);
  const po = await shellFrame(page);
  await po.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaAuthUI?.isBootReady());
  await expect.poll(async () => { const payload = await wizyta(po).catch(() => null); return [payload?.user.weight, dawki(payload)]; }, { timeout: 15_000 }).toEqual([47.6, [['gh-fikc-1', 1]]]);
});
