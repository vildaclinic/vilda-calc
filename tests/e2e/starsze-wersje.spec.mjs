import { expect, test } from '@playwright/test';
import { prepareFictionalPlan } from '../support/fictional-pro-fixture.mjs';
import { password, start } from '../support/serwer-epok.mjs';

// P-STARSZE-WERSJE: lista starszych wersji, porównanie z obecną kartoteką, przywracanie i odmowy. Dane fikcyjne.
test.describe.configure({ timeout: 60_000 });
test.beforeEach(prepareFictionalPlan);
const okno = strona => strona.locator('dialog.vilda-kod-okno');
const guzik = (strona, name) => okno(strona).getByRole('button', { name, exact: true });
const tytul = (strona, name) => expect(okno(strona).getByRole('heading', { name, exact: true })).toBeVisible({ timeout: 15_000 });
const wyslij = strona => strona.evaluate(() => window.VildaSync.syncPush().then(() => 'ok', e => e.code || e.message));
const bezPoziomego = async strona => expect(await okno(strona).evaluate(x => x.scrollWidth <= x.clientWidth)).toBe(true);
const otworz = strona => strona.evaluate(() => window.VildaEpochSync.noteOlderVersions(window.VildaVault));
const pozycja = (strona, tekst) => okno(strona).getByRole('listitem').filter({ hasText: tekst });
const karta = (strona, imie, wizyty) => strona.evaluate(async ({ imie, wizyty }) => {
  let patientId;
  for (const [measuredAtISO, weight] of wizyty) {
    ({ patientId } = await window.VildaVault.savePatient({ name: imie + ' Testowa', user: { firstName: imie, lastName: 'Testowa', sex: 'F', age: 8, height: 128, weight, measuredAtISO } }, { patientId, dedup: false }));
  }
  return patientId;
}, { imie, wizyty });
const pro = (strona, ma) => strona.evaluate(x => { window.useFictionalPlan().setPlan(x ? 'pro' : null, x ? '2099-12-31T23:59:59.000Z' : undefined); }, ma);
const masy = (strona, id) => strona.evaluate(async x => (await window.VildaVault.getPatientVisits(x)).map(y => [y.clinicalDateISO, y.payload.user.weight]), id);

// Daty wizyt są stałe, a aplikacja dopisuje rok tylko do dat spoza bieżącego roku: od 2027 zawsze „20 listopada 2026”.
/** Trzy karty na serwerze; potem jedna skasowana, w drugiej skasowana wizyta, w trzeciej zmieniona masa. */
async function lekarz(page, context, opcje) {
  await page.addInitScript(() => sessionStorage.setItem('vilda-probe-done-v1', '1'));
  const konto = await start(page, context, opcje);
  await page.evaluate(() => {
    localStorage.setItem('analyticsConsent', 'denied');
    document.querySelector('#vilda-auth-ui-root').style.display = 'none';
    document.documentElement.classList.remove('vilda-auth-lock');
  });
  await page.evaluate(() => window.VildaSyncIntegration.setSyncEnabled(true));
  Object.assign(konto.authority.waiting, { archive: true, keep: true });
  const id = { anna: await karta(page, 'Anna', [['2026-11-14', 25], ['2026-12-14', 26]]), ewa: await karta(page, 'Ewa', [['2026-11-20', 30], ['2026-12-20', 31]]), iga: await karta(page, 'Iga', [['2026-12-21', 26.4]]) };
  await page.evaluate(x => window.VildaVault.savePatientNote({ patientId: x, title: 'Morfologia', body: 'Bez odchyleń.', category: 'wynik-badania' }), id.anna);
  await page.evaluate(x => window.VildaVault.savePatientNote({ patientId: x, title: 'IGF-1', body: 'W normie.', category: 'wynik-badania', linkedAgeMonths: 66 }), id.iga);
  await page.evaluate(x => window.VildaVault.savePatientNote({ patientId: x, title: 'Leczenie', body: 'Start leczenia.', category: 'treatment', dueDateISO: '2027-02-10', medication: { name: 'Fikcyjny lek', action: 'start', dose: '10 mg' }, seriesId: 'seria-1', seriesRule: { stepDays: 7 } }), id.iga);
  expect(await wyslij(page)).toBe('ok');
  const dobra = konto.authority.current().sequence;
  await page.evaluate(async x => {
    const v = window.VildaVault;
    await v.removePatient(x.anna);
    const usun = (await v.getPatientVisits(x.ewa)).find(y => y.clinicalDateISO === '2026-11-20');
    await v.moveVisitToTrash(x.ewa, usun.visitId, { snapshotId: usun.snapshotId, revision: usun.revision, contentDigest: v.visitContentDigest(usun.payload) });
    const [zmien] = await v.getPatientVisits(x.iga);
    await v.updateSnapshotPayload(x.iga, zmien.snapshotId, { ...zmien.payload, user: { ...zmien.payload.user, weight: 62.4 } }, { preserveSavedAt: true });
  }, id);
  await karta(page, 'Ola', [['2026-12-30', 22]]);
  expect(await wyslij(page)).toBe('ok');
  // Synchronizacja w tle może wysłać te zmiany po kawałku. Do wyboru zostaje wersja sprzed wszystkich.
  const wszystkie = konto.authority.waiting.versions;
  Object.assign(konto.authority.waiting, { keep: false, versions: wszystkie.filter(x => x.sequence === dobra) });
  return { ...konto, id, pierwsza: wszystkie.at(-1) };
}
/** Wersja ze wszystkimi trzema kartami jest najnowszą zachowaną. */
async function doPorownania(strona) {
  await otworz(strona);
  await tytul(strona, 'Starsze wersje kartoteki');
  await okno(strona).getByRole('button', { name: 'Zobacz' }).first().click();
  await expect(okno(strona).getByText('Usunięte później')).toBeVisible({ timeout: 15_000 });
}

test('usunięta karta, usunięta wizyta i zmieniona wizyta wracają, a nowsze dane zostają', async ({ page, context }, info) => {
  const { authority, id } = await lekarz(page, context);
  await pro(page, true);
  await otworz(page);
  await tytul(page, 'Starsze wersje kartoteki');
  await expect(okno(page).getByRole('listitem').first()).toContainText(/Do dziś, \d+:\d\d/);
  await bezPoziomego(page);
  await page.screenshot({ path: info.outputPath('lista.png') });
  const przed = authority.current().sequence;
  await okno(page).getByRole('button', { name: 'Zobacz' }).first().click();
  await expect(okno(page).getByText('Usunięte później')).toBeVisible({ timeout: 15_000 });
  await expect(pozycja(page, 'Anna Testowa')).toContainText('Cała karta: 2 wizyty, 1 notatka');
  await expect(pozycja(page, 'Ewa Testowa')).toContainText('1 wizyta, 20 listopada 2026');
  await expect(pozycja(page, 'Iga Testowa')).toContainText('1 wizyta, 21 grudnia 2026');
  await expect(okno(page)).toContainText('1 karta, zostanie');
  await expect(guzik(page, 'Zaznacz, co ma wrócić')).toBeDisabled();
  await bezPoziomego(page);
  await page.screenshot({ path: info.outputPath('porownanie.png') });
  expect(await masy(page, id.anna)).toEqual([]);

  await pozycja(page, 'Anna Testowa').getByRole('button').click();
  await tytul(page, 'Anna Testowa cała karta');
  await okno(page).getByText('Wizyta, 14 grudnia 2026').click();
  await expect(okno(page).getByText('26 kg')).toBeVisible();
  await page.screenshot({ path: info.outputPath('karta.png') });
  await guzik(page, 'Wstecz').click();
  await pozycja(page, 'Anna Testowa').getByRole('checkbox').check();
  await pozycja(page, 'Ewa Testowa').getByRole('checkbox').check();

  // Zaznaczenie zmienionej wizyty najpierw pokazuje obie treści.
  await pozycja(page, 'Iga Testowa').getByRole('checkbox').click();
  await tytul(page, 'Iga Testowa 21 grudnia 2026');
  await expect(okno(page).getByRole('row', { name: /Masa ciała/ })).toContainText('62,4 kg26,4 kg');
  await expect(okno(page).getByRole('radio', { name: /^Obecna/ })).toBeChecked();
  await bezPoziomego(page);
  await page.screenshot({ path: info.outputPath('roznica.png') });
  await okno(page).getByRole('radio', { name: /Z tej wersji/ }).check();
  await guzik(page, 'Zapisz wybór').click();
  await expect(pozycja(page, 'Iga Testowa').getByRole('checkbox')).toBeChecked();
  await guzik(page, 'Dalej, wybrane: 3').click();
  await tytul(page, 'Przywróć wybrane dane');
  await page.screenshot({ path: info.outputPath('przywroc.png') });
  const plik = page.waitForEvent('download');
  await guzik(page, 'Zapisz kopię i przywróć').click();
  await plik;
  await tytul(page, 'Dane są przywrócone');
  await expect(okno(page)).toContainText('Potwierdzona', { timeout: 15_000 });
  await page.screenshot({ path: info.outputPath('gotowe.png') });
  expect(authority.current().sequence).toBeGreaterThan(przed);
  expect(await masy(page, id.anna)).toEqual([['2026-12-14', 26], ['2026-11-14', 25]]);
  expect(await masy(page, id.ewa)).toEqual([['2026-12-20', 31], ['2026-11-20', 30]]);
  expect(await masy(page, id.iga)).toEqual([['2026-12-21', 26.4]]);
  expect(await page.evaluate(async () => (await window.VildaVault.listPatients()).length)).toBe(4);
  await guzik(page, 'Przejdź do kartoteki').click();
  await expect(okno(page)).toHaveCount(0);
});

test('wersję sprzed zmiany kodu otwiera tylko poprzedni kod', async ({ page, context }, info) => {
  const { authority, recoveryCode } = await lekarz(page, context);
  const nowy = await page.evaluate(async pw => {
    const { recoveryCode: kod } = await window.VildaVault.prepareSyncEpoch(pw);
    await window.VildaSync.activateSyncEpoch(pw, kod);
    return kod;
  }, password);
  await otworz(page);
  await tytul(page, 'Starsze wersje kartoteki');
  await expect(okno(page).getByText('Sprzed zmiany kodu')).toBeVisible();
  const dawna = okno(page).locator('.vilda-kod-lista').last().getByRole('listitem');
  await expect(dawna.first()).toContainText('Potrzebny poprzedni kod');
  await dawna.nth(1).getByRole('button').click();
  await tytul(page, 'Wpisz poprzedni kod');
  const pytania = authority.calls.filter(x => x.action === 'version').length;
  await okno(page).getByLabel('Poprzedni kod odzyskiwania').fill(nowy);
  await guzik(page, 'Otwórz wersję').click();
  await expect(okno(page).getByRole('alert')).toContainText('Ten kod nie otwiera tej wersji', { timeout: 15_000 });
  expect(authority.calls.filter(x => x.action === 'version').length).toBe(pytania);
  await page.screenshot({ path: info.outputPath('poprzedni-kod.png') });
  await okno(page).getByLabel('Poprzedni kod odzyskiwania').fill(recoveryCode);
  await guzik(page, 'Otwórz wersję').click();
  await expect(pozycja(page, 'Anna Testowa')).toBeVisible({ timeout: 15_000 });
});

test('awaria spisu, wygasła wersja i brak różnic mają własne komunikaty', async ({ page, context }, info) => {
  const { authority, pierwsza } = await lekarz(page, context);
  authority.waiting.brokenArchive = true;
  await otworz(page);
  await tytul(page, 'Nie można teraz odczytać wersji');
  await expect(okno(page)).toContainText('Są na tym urządzeniu');
  await page.screenshot({ path: info.outputPath('niedostepne.png') });
  authority.waiting.brokenArchive = false;
  await guzik(page, 'Spróbuj ponownie').click();
  await tytul(page, 'Starsze wersje kartoteki');
  await expect(okno(page).getByRole('button', { name: 'Zobacz' })).toHaveCount(1);
  authority.waiting.versions = [];
  await okno(page).getByRole('button', { name: 'Zobacz' }).first().click();
  await expect(okno(page).getByRole('alert')).toContainText('Tej wersji już nie ma na serwerze', { timeout: 15_000 });
  // Wersja sprzed założenia kart nie ma niczego, czego brakuje dziś.
  authority.waiting.versions = [pierwsza];
  await guzik(page, 'Zamknij').click();
  await otworz(page);
  await okno(page).getByRole('button', { name: 'Zobacz' }).first().click();
  await tytul(page, 'Nie ma nic do przywrócenia');
  await expect(okno(page)).toContainText('Notatnika, list pacjentów i terminów spoza kart tu nie ma');
});

test('bez PRO dane wracają tylko na to urządzenie', async ({ page, context }, info) => {
  const { authority, id } = await lekarz(page, context);
  await doPorownania(page);
  await pro(page, false);
  await page.evaluate(() => window.VildaSyncIntegration.setSyncEnabled(false));
  await wyslij(page);
  const przed = authority.current().sequence;
  await pozycja(page, 'Anna Testowa').getByRole('checkbox').check();
  await guzik(page, 'Dalej, wybrane: 1').click();
  await tytul(page, 'Przywróć na tym urządzeniu');
  await expect(okno(page)).toContainText('Plan PRO jest nieaktywny');
  await page.screenshot({ path: info.outputPath('bez-pro.png') });
  await guzik(page, 'Zapisz kopię i przywróć').click();
  await tytul(page, 'Dane są przywrócone');
  await expect(okno(page)).toContainText('Po włączeniu PRO');
  expect(await masy(page, id.anna)).toHaveLength(2);
  expect(authority.current().sequence).toBe(przed);
});

test('urządzenie tylko do odczytu ogląda, ale nie przywraca', async ({ page, context }) => {
  await lekarz(page, context);
  await page.evaluate(() => { window.VildaEpochSync = Object.freeze({ ...window.VildaEpochSync, publicationAllowed: () => false }); });
  await doPorownania(page);
  await tytul(page, 'Tu możesz tylko oglądać');
  await expect(okno(page).getByRole('checkbox')).toHaveCount(0);
  await expect(okno(page).getByRole('button', { name: /Dalej|Zaznacz/ })).toHaveCount(0);
});

test('bez pobrania zmian z innych urządzeń porównanie ostrzega', async ({ page, context }) => {
  await lekarz(page, context);
  await doPorownania(page);
  await expect(okno(page)).not.toContainText('Nie pobrano zmian');
  await guzik(page, 'Inna wersja').click();
  await expect(okno(page).getByRole('button', { name: 'Zobacz' })).toHaveCount(1);
  await page.evaluate(() => { window.VildaSync = { ...window.VildaSync, syncPull: async () => { throw new Error('Brak połączenia'); } }; });
  await okno(page).getByRole('button', { name: 'Zobacz' }).click();
  await expect(okno(page)).toContainText('Nie pobrano zmian z innych urządzeń', { timeout: 15_000 });
});

test('rozłączenie w trakcie przywracania nie zabiera wyniku, a utrata praw go zatrzymuje', async ({ page, context }) => {
  const { id } = await lekarz(page, context);
  await page.evaluate(() => window.VildaSyncIntegration.setSyncEnabled(false));
  await doPorownania(page);
  await pozycja(page, 'Anna Testowa').getByRole('checkbox').check();
  await guzik(page, 'Dalej, wybrane: 1').click();
  await page.evaluate(() => {
    const kopia = { zwolnij: null };
    window.kopiaTestowa = kopia;
    window.VildaFileExport = { ...window.VildaFileExport, exportVaultBackupToFile: () => new Promise(gotowe => { kopia.zwolnij = () => gotowe({ method: 'fsa' }); }) };
    const v = window.VildaVault, stan = v.getSyncEpochStatus;
    window.VildaVault = Object.assign(Object.create(v), { getSyncEpochStatus: async () => ({ ...await stan(), relinkRequired: true }) });
  });
  await guzik(page, 'Zapisz kopię i przywróć').click();
  await page.waitForFunction(() => window.kopiaTestowa.zwolnij);
  await page.evaluate(() => window.VildaEpochSync.noteRelink(window.VildaVault));
  await expect(page.locator('.vilda-kod-pasek')).toBeVisible();
  await expect(okno(page)).toBeVisible();
  await page.evaluate(() => { window.VildaEpochSync = Object.freeze({ ...window.VildaEpochSync, publicationAllowed: () => false }); window.kopiaTestowa.zwolnij(); });
  await tytul(page, 'Tu możesz tylko oglądać');
  expect(await masy(page, id.anna)).toEqual([]);
});

test('notatka ze zmienionym wiekiem pokazuje oba wieki', async ({ page, context }, info) => {
  const { id } = await lekarz(page, context);
  await page.evaluate(async x => {
    const notatka = (await window.VildaVault.listPatientNotesForPatient(x)).find(y => y.title === 'IGF-1');
    await window.VildaVault.savePatientNote({ ...notatka, linkedAgeMonths: 72 });
  }, id.iga);
  await doPorownania(page);
  await pozycja(page, 'Notatka „IGF-1”').getByRole('button').click();
  await tytul(page, 'Iga Testowa notatka');
  await expect(okno(page)).toContainText(/Obecna\s*Wiek pacjenta: 6 lat.*Z tej wersji\s*Wiek pacjenta: 5 lat i 6 miesięcy/s);
  await expect(okno(page)).not.toContainText('Różnice');
  await bezPoziomego(page);
  await page.screenshot({ path: info.outputPath('notatka.png') });
});

test('notatka ze zmienioną dawką pokazuje obie dawki', async ({ page, context }, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const { id } = await lekarz(page, context);
  await page.evaluate(async x => {
    const notatka = (await window.VildaVault.listPatientNotesForPatient(x)).find(y => y.title === 'Leczenie');
    await window.VildaVault.savePatientNote({ ...notatka, dueDateISO: '2027-03-15', category: 'followup', seriesRule: { stepDays: 28 }, medication: { ...notatka.medication, action: 'change', dose: '20 mg' } });
  }, id.iga);
  await doPorownania(page);
  await pozycja(page, 'Notatka „Leczenie”').getByRole('button').click();
  await tytul(page, 'Iga Testowa notatka');
  await expect(okno(page).getByRole('row', { name: /^Dawka/ })).toContainText('20 mg10 mg');
  await expect(okno(page).getByRole('row', { name: /^Leczenie/ })).toContainText('zmianarozpoczęcie');
  await expect(okno(page).getByRole('row', { name: /^Rodzaj/ })).toContainText('KontrolaLeczenie');
  await expect(okno(page).getByRole('row', { name: /^Powtarzanie co, dni/ })).toContainText('287');
  await expect(okno(page).getByRole('row', { name: /^Termin/ })).toContainText('15.03.202710.02.2027');
  await expect(okno(page).getByText('Start leczenia.')).toHaveCount(1);
  await bezPoziomego(page);
  await page.screenshot({ path: info.outputPath('dawka.png'), fullPage: true });
});

test('na telefonie długie nazwy pól nie rozpychają ekranu', async ({ page, context }, info) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await lekarz(page, context);
  await doPorownania(page);
  await page.screenshot({ path: info.outputPath('telefon-porownanie.png'), fullPage: false });
  await bezPoziomego(page);
  await pozycja(page, 'Ewa Testowa').getByRole('button').click();
  await tytul(page, 'Ewa Testowa 20 listopada 2026');
  await okno(page).locator('.vilda-wejscie-stan dt').first().evaluate(x => { x.textContent = 'advanced.data.measurements[1].treatmentMeasurement'; x.nextElementSibling.textContent = crypto.randomUUID(); });
  await bezPoziomego(page);
});

test('nieudana kopia niczego nie zmienia, a blokada konta zamyka okno', async ({ page, context }) => {
  const { id } = await lekarz(page, context);
  await doPorownania(page);
  await pozycja(page, 'Anna Testowa').getByRole('checkbox').check();
  await guzik(page, 'Dalej, wybrane: 1').click();
  await page.evaluate(() => { window.VildaFileExport = { ...window.VildaFileExport, exportVaultBackupToFile: async () => { throw new Error('Nie zapisano kopii.'); } }; });
  await guzik(page, 'Zapisz kopię i przywróć').click();
  await expect(okno(page).getByRole('alert')).toContainText('Nie zapisano kopii.');
  expect(await masy(page, id.anna)).toEqual([]);
  await page.evaluate(() => window.VildaVault.lock());
  await expect(okno(page)).toHaveCount(0);
});

test('Ustawienia pokazują wejście tylko wtedy, gdy serwer zachowuje wersje', async ({ page, context }, info) => {
  const { authority } = await lekarz(page, context);
  await page.goto('/ustawienia.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaEpochSync);
  await expect(page.locator('#olderVersionsCard')).toBeAttached();
  await expect.poll(() => page.locator('#olderVersionsCard').evaluate(x => x.hidden)).toBe(false);
  await page.evaluate(() => { document.querySelector('#settings-section-backup').closest('details')?.setAttribute('open', ''); document.querySelector('#olderVersionsBtn').scrollIntoView({ block: 'center' }); });
  await page.screenshot({ path: info.outputPath('ustawienia.png') });
  await page.locator('#olderVersionsBtn').click();
  await tytul(page, 'Starsze wersje kartoteki');
  await guzik(page, 'Zamknij').click();
  await page.locator('#olderVersionsBtn').scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath('ustawienia.png') });
  Object.assign(authority.waiting, { archive: false, versions: [] });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaEpochSync);
  await page.waitForTimeout(1500);
  await expect(page.locator('#olderVersionsCard')).toBeHidden();
});
