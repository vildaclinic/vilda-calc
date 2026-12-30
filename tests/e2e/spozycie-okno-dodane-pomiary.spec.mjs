// P-SPOZYCIE-OKNO: pomiar wpisany w oknie „Szacowane spożycie energii” i zatwierdzony przyciskiem „Zastosuj dane”
// zostaje w formularzu i w zapisanej wizycie. U nowego pacjenta tabela spożycia jest jeszcze pusta, więc pierwsze
// dodanie najpierw ją wypełnia. Dane wyłącznie fikcyjne.
import { expect, test } from '@playwright/test';
import { createFictionalAccount, createFictionalVault, fictionalPatient, readyForPatient, shellFrame, useSavedFixturePlan } from '../support/centile-live-fixture.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';
import { openAnonymousForm, openPatientOverview, openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { analiza, zakoncz } from '../support/gabinet-poprawka-historii.mjs';
import { measure, point, quiet } from '../support/gh-punkty-karta-r3.mjs';

test.use({ serviceWorkers: 'block', reducedMotion: 'reduce', actionTimeout: 15_000 });
test.setTimeout(180_000);

const L10 = ['10', '0', '141', '33'], L11 = ['11', '0', '147', '36'], L12 = ['12', '0', '153', '40'];
const POLA = ['Wiek · lata', 'Wiek · miesiące', 'Wzrost · cm', 'Masa · kg'];
const przycisk = (gdzie, name) => gdzie.getByRole('button', { name, exact: true });
/** „Usuń z obliczenia”: nazwa dla czytnika ekranu podaje też pomiar. */
const wycofanie = (gdzie, opis = '') => gdzie.getByRole('button', { name: new RegExp('^Usuń z obliczenia: ' + opis) });

// „Szybka ścieżka” w kolejności pól na ekranie: masa przed wzrostem. Karta spożycia zostaje zwinięta, a jej tabela pusta.
async function nowyPacjent(page, opcje) {
  await page.route(url => url.hostname !== '127.0.0.1' && !['data:', 'blob:'].includes(url.protocol), route => route.abort());
  const frame = await createFictionalAccount(page, { waitForAccountReadyBeforeReload: true, ...opcje });
  await openAnonymousForm(frame);
  for (const [id, wartosc] of Object.entries({ firstName: 'Kontrolny', lastName: 'Fikcyjny', age: '13', ageMonths: '0', weight: '46', height: '158' })) {
    await frame.locator('#' + id).fill(wartosc);
  }
  await frame.locator('#sex').selectOption('M');
  await frame.locator('#height').blur();
  await frame.waitForFunction(() => window.VildaDataImportExport.getSaveReadiness().ready);
  return frame;
}
async function wzrastanie(frame, pomiar) {
  await frame.locator('[data-growth-open="data"]').click();
  const okno = frame.getByRole('dialog', { name: 'Zaawansowane obliczenia wzrostowe', exact: true });
  await przycisk(okno, '+ Dodaj pomiar').click();
  for (const [i, wartosc] of pomiar.entries()) await okno.locator(`[data-growth-row^="new-"] [data-growth-history-field="${i}"]`).fill(wartosc);
  await przycisk(okno, 'Zastosuj dane').click();
  await expect(okno).toBeHidden();
}
async function spozycie(frame) {
  const wiecej = frame.locator('#vhomeOtherToolsToggle');
  if (await wiecej.getAttribute('aria-expanded') === 'false') await wiecej.click();
  await frame.locator('[data-home-tool="intake"]').click();
  const okno = frame.locator('#vhomeToolDialog'), tresc = okno.frameLocator('iframe[data-home-tool-draft]');
  await expect(okno).toBeVisible();
  const wiersze = tresc.getByRole('group', { name: 'Pomiar historyczny', exact: true });
  return { okno, tresc, wynik: tresc.locator('.vhome-tool-intake-kpis'), wiersze,
    async dodaj(...pomiary) {
      for (const pomiar of pomiary) {
        await przycisk(tresc, 'Dodaj pomiar').click();
        for (const [i, pole] of POLA.entries()) await wiersze.last().getByLabel(pole, { exact: true }).fill(pomiar[i]);
      }
    },
    async zastosuj() {
      await przycisk(okno, 'Zastosuj dane').click();
      await expect(okno).toBeHidden();
    },
    /** Pomiary, które okno pokazuje; pusty wiersz do wpisania nie jest pomiarem. */
    widoczne: () => wiersze.evaluateAll(lista => lista.map(w => [...w.querySelectorAll('input')].map(pole => pole.value).join('/'))
      .filter(tekst => tekst !== '///').sort()) };
}
async function zapisanaWizyta(frame) {
  await frame.waitForFunction(() => window.VildaDataImportExport.getSaveReadiness().ready);
  await przycisk(frame.locator('#vhomeGabinetAnalysis'), 'Zapisz pacjenta').click();
  await expect(frame.locator('[data-rapid-receipt]')).toBeVisible({ timeout: 30_000 });
  return frame.evaluate(async () => {
    const [{ patientId }] = await window.VildaVault.listPatients(), [{ payload }] = await window.VildaVault.getPatientVisits(patientId);
    const opis = lista => (lista || []).map(p => ({ m: p.ageMonths, h: p.height, w: p.weight, uid: p.uid || null }));
    return { wzrastanie: opis(payload.advanced?.data?.measurements).sort((a, b) => a.m - b.m), spozycie: opis(payload.intake?.history), kcal: payload.intake?.estKcalPerDay ?? null };
  });
}
const zapis = ([lata, mies, h, w]) => ({ m: lata * 12 + Number(mies), h: Number(h), w: Number(w), uid: expect.stringMatching(/\S/) });
const BIEZACY = { m: 156, h: 158, w: 46, uid: null };

test('nowy pacjent: pierwszy pomiar dodany w „Szacowanym spożyciu energii” zostaje w oknie, we „Wzrastaniu” i w wizycie', async ({ page }) => {
  const komunikaty = [];
  page.on('dialog', okno => { komunikaty.push(okno.message()); okno.accept(); });
  const frame = await nowyPacjent(page);
  let okno = await spozycie(frame);
  expect(await okno.widoczne()).toEqual([]);
  await okno.dodaj(L11);
  await okno.zastosuj();
  await expect(frame.locator('[data-home-tool="intake"]')).toContainText('Historia · 1 wcześniejszy pomiar');
  okno = await spozycie(frame);
  expect(await okno.widoczne()).toEqual([L11.join('/')]);
  await przycisk(okno.okno, 'Anuluj').click();
  const wizyta = await zapisanaWizyta(frame);
  expect(wizyta).toEqual({ wzrastanie: [zapis(L11)], spozycie: [zapis(L11), BIEZACY], kcal: expect.any(Number) });
  expect(wizyta.spozycie[0].uid).toBe(wizyta.wzrastanie[0].uid);
  expect(komunikaty).toEqual([]);
});

test('jeden pomiar we „Wzrastaniu” i trzy dodane, w tym ten sam: każdy zostaje raz; niepełne zastosowanie zmian ma komunikat', async ({ page }) => {
  const komunikaty = [];
  page.on('dialog', okno => { komunikaty.push(okno.message()); okno.accept(); });
  const frame = await nowyPacjent(page);
  await wzrastanie(frame, L10);
  let okno = await spozycie(frame);
  await okno.dodaj(L11, L10, L12);
  await okno.zastosuj();
  okno = await spozycie(frame);
  expect(await okno.widoczne()).toEqual([L10, L11, L12].map(p => p.join('/')));
  expect(komunikaty).toEqual([]);

  // Tabela odmawia usunięcia, a poprawka z tego samego zatwierdzenia jest już w formularzu. Okno nie zamyka się wtedy bez słowa.
  await frame.evaluate(() => {
    const usun = window.vildaHandleIntakeHistoryRowRemove;
    window.vildaHandleIntakeHistoryRowRemove = () => { window.vildaHandleIntakeHistoryRowRemove = usun; return false; };
  });
  const wiersz = lata => okno.wiersze.evaluateAll((lista, wiek) => lista.findIndex(w => w.querySelector('.intake-ageY').value === wiek), lata);
  await okno.wiersze.nth(await wiersz('12')).getByLabel('Masa · kg', { exact: true }).fill('41');
  await przycisk(okno.wiersze.nth(await wiersz('11')), 'Usuń pomiar').click();
  await okno.zastosuj();
  expect(komunikaty).toEqual(['Nie udało się zastosować wszystkich zmian. Otwórz to okno ponownie i sprawdź wpisane dane.']);
  const poprawiony = ['12', '0', '153', '41'];
  okno = await spozycie(frame);
  expect(await okno.widoczne()).toEqual([L10, L11, poprawiony].map(p => p.join('/')));
  await przycisk(okno.okno, 'Anuluj').click();
  const { wzrastanie: historia, spozycie: wSpozyciu } = await zapisanaWizyta(frame);
  expect(historia).toEqual([L10, L11, poprawiony].map(zapis));
  expect(wSpozyciu).toEqual([...historia, BIEZACY]);
});

// P-SPOZYCIE-WZRASTANIE
test('nowy pacjent: pomiar z „Wzrastania” jest w oknie od razu, a podgląd i formularz mają ten sam wynik', async ({ page }) => {
  const frame = await nowyPacjent(page);
  await wzrastanie(frame, L10);
  const okno = await spozycie(frame);
  expect(await okno.widoczne()).toEqual([L10.join('/')]);
  await okno.dodaj(L11);
  await expect(okno.wynik).toContainText('2278 kcal/d');
  await okno.zastosuj();
  expect(await frame.evaluate(() => window.intakeEstimatedKcalPerDay)).toBe(2278);
});

test('ponownie otwarta wizyta: okno pokazuje pomiar, który jest tylko we „Wzrastaniu”, a „Dodaj do obliczenia” go dolicza', async ({ page }) => {
  const m = (lata, mies, height, weight) => ({ ageYears: lata, ageMonths: lata * 12 + mies, height, weight });
  const { frame } = await createFictionalVault(page, { waitForAccountReadyBeforeReload: true });
  const pacjent = fictionalPatient({ firstName: 'Kontrolny', sex: 'M', age: 13, height: 158, weight: 46 });
  pacjent.advanced.data.measurements = [m(12, 0, 153, 40), m(12, 6, 156, 59)];
  pacjent.intake = { pal: '1.6', estKcalPerDay: null, history: [m(12, 0, 153, 40), m(13, 0, 158, 46)] };
  const id = await frame.evaluate(async dane => (await window.VildaVault.savePatient(dane, { dedup: false })).patientId, pacjent);
  await openPatientOverview(frame, id);
  await openVisitAnalysis(frame, 'restore');
  await analiza(frame);
  await expect(frame.locator('[data-home-tool="intake"]')).toContainText('1 tylko we „Wzrastaniu”');
  let okno = await spozycie(frame);
  await expect(okno.wynik).toContainText('2362 kcal/d');
  const uwaga = okno.tresc.getByRole('region', { name: 'Pomiary tylko we „Wzrastaniu”', exact: true });
  await expect(uwaga).toContainText('12 lat 6 mies. · 156 cm · 59 kg');
  await uwaga.getByRole('button', { name: /^Dodaj do obliczenia/ }).click();
  await expect(uwaga).toBeHidden();
  await expect(okno.wynik).toContainText('1470 kcal/d');
  await okno.zastosuj();
  okno = await spozycie(frame);
  expect(await okno.widoczne()).toEqual([L12.join('/'), '12/6/156/59']);
  // Lekarz wie przed kliknięciem „Usuń pomiar”, że pomiar zniknie też ze „Wzrastania”.
  // 12 lat to dawna kopia bez identyfikatora (decyzja 2B).
  await expect(okno.wiersze.nth(1)).toContainText('Poprawka i usunięcie obejmą też „Wzrastanie”.');
  await expect(okno.wiersze.first()).toContainText('Poprawka i usunięcie obejmą też „Wzrastanie”.');
  expect(await frame.locator('#advMeasurements .measure-row').count()).toBe(2);
});

// Decyzja 3B właściciela (28.12.2026): „Usuń z obliczenia” zostawia pomiar we „Wzrastaniu”, a punkt w leczeniu GH.
const pomiar = (lata, mies, height, weight, reszta = {}) => ({ ageYears: lata, ageMonths: lata * 12 + mies, height, weight, ...reszta });
async function otworzWizyte(page, frame, id, tryb = 'restore') {
  await openPatientOverview(frame, id);
  await openVisitAnalysis(frame, tryb);
  await quiet(frame, id);
}
async function otwarta(page, { user, wzrastanie: wzr, spozycie: spoz, punkty = [] }) {
  const { frame } = await createFictionalVault(page, { waitForAccountReadyBeforeReload: true });
  const pacjent = fictionalPatient({ firstName: 'Kontrolny', ...user });
  pacjent.advanced.data.measurements = wzr;
  pacjent.ghTherapyPoints = punkty;
  pacjent.intake = { pal: '1.6', estKcalPerDay: null, history: spoz };
  const id = await frame.evaluate(async dane => (await window.VildaVault.savePatient(dane, { dedup: false })).patientId, pacjent);
  await otworzWizyte(page, frame, id);
  await analiza(frame);
  return { frame, id };
}
/** Najnowsza zapisana wizyta: oba wykazy bez pól pochodnych, punkty GH i kcal/d. */
const wSejfie = (frame, id) => frame.evaluate(async patientId => {
  const row = window.VildaHomeVisitComparisonModel.latest(patientId, await window.VildaVault.getPatientVisits(patientId)), p = row.payload;
  const opis = lista => (lista || []).map(w => [w.ageMonths, w.height, w.weight, w.uid || w.ghId || '', w.dateISO || '', w.boneAgeYears ?? ''].join('/'));
  return { wzrastanie: opis(p.advanced?.data?.measurements).sort(), spozycie: opis(p.intake?.history), punkty: (p.ghTherapyPoints || []).map(x => [x.id, x.height, x.weight].join('/')),
    kcal: p.intake?.estKcalPerDay ?? null };
}, id);
/** Starszy błąd, niezależny od tego okna: po F5 kafle narzędzi bywają nieaktywne, chociaż formularz jest gotowy, bo sekcja
 * nie odświeżyła się po odtworzeniu. Lekarz odświeża ją, zwijając i rozwijając „Pozostałe pomiary i narzędzia”. */
async function kafelPoF5(frame) {
  const kafel = frame.locator('[data-home-tool="intake"]'), sekcja = frame.locator('#vhomeOtherToolsToggle');
  await expect(async () => {
    if (await kafel.isDisabled()) {
      if (await sekcja.getAttribute('aria-expanded') === 'true') await sekcja.click();
      await sekcja.click();
    }
    await expect(kafel).toBeEnabled({ timeout: 1000 });
  }).toPass({ timeout: 20_000 });
}
const ramka = okno => okno.tresc.getByRole('region', { name: 'Pomiary tylko we „Wzrastaniu”', exact: true });
const BEZ_POMIARU = '2362 kcal/d', Z_POMIAREM = '1470 kcal/d';

test('„Usuń z obliczenia”: pomiar z datą i wiekiem kostnym zostaje we „Wzrastaniu” po cofnięciu, F5, zapisie i w następnej wizycie', async ({ page }) => {
  const dawny = pomiar(12, 6, 156, 59, { uid: 'fikc-wycofany', dateISO: '2025-06-03' }), L12z = pomiar(12, 0, 153, 40, { uid: 'fikc-12' });
  let { frame, id } = await otwarta(page, { user: { sex: 'M', age: 13, height: 158, weight: 46 },
    wzrastanie: [L12z, { ...dawny, boneAgeYears: 11.5 }], spozycie: [L12z, dawny, pomiar(13, 0, 158, 46)] });
  let okno = await spozycie(frame);
  await expect(okno.wynik).toContainText(Z_POMIAREM);
  await expect(okno.tresc.getByRole('group', { name: 'Bieżąca wizyta', exact: true }).getByRole('button')).toHaveCount(0);
  // Przed „Zastosuj dane” wycofanie da się cofnąć w ramce. Szkic jest wtedy bez zmian.
  const wycofaj = () => wycofanie(okno.wiersze, '12 lat 6 mies. · 156 cm · 59 kg$').click();
  await wycofaj();
  await expect(ramka(okno)).toContainText('12 lat 6 mies. · 156 cm · 59 kg');
  await expect(okno.wynik).toContainText(BEZ_POMIARU);
  const wroc = ramka(okno).getByRole('button', { name: /^Dodaj do obliczenia/ });
  await expect(wroc).toBeFocused();
  await wroc.click();
  await expect(okno.wynik).toContainText(Z_POMIAREM);
  await expect(przycisk(okno.okno, 'Zastosuj dane')).toBeDisabled();
  // Poprawka tego wiersza przepada przy wycofaniu także wtedy, gdy lista narysowała się w międzyczasie od nowa.
  await okno.wiersze.nth(1).getByLabel('Masa · kg', { exact: true }).fill('58');
  await okno.dodaj(['11', '0', '147', '36']);
  await przycisk(okno.wiersze.last(), 'Usuń pomiar').click();
  await expect(okno.wynik).not.toContainText(Z_POMIAREM);
  await wycofaj();
  await wroc.click();
  expect(await okno.widoczne()).toEqual([L12.join('/'), '12/6/156/59']);
  await expect(okno.wynik).toContainText(Z_POMIAREM);
  await expect(przycisk(okno.okno, 'Zastosuj dane')).toBeDisabled();
  await wycofaj();
  await okno.zastosuj();
  const poza = async () => {
    okno = await spozycie(frame);
    await expect(frame.locator('[data-home-tool="intake"]')).toContainText('1 tylko we „Wzrastaniu”');
    expect(await okno.widoczne()).not.toContain('12/6/156/59');
    await expect(ramka(okno)).toContainText('12 lat 6 mies. · 156 cm · 59 kg');
  };
  await poza();
  await expect(okno.wynik).toContainText(BEZ_POMIARU);
  await przycisk(okno.okno, 'Anuluj').click();
  await frame.waitForFunction(() => !window.VildaDataImportExport.isMainSessionRestorePending() && window.intakeEstimatedKcalPerDay === 2362);
  await page.waitForTimeout(1500); // szkic sesji zapisuje się z opóźnieniem
  await page.reload();
  frame = page.mainFrame();
  await quiet(frame, id);
  await analiza(frame);
  await kafelPoF5(frame);
  await poza();
  await przycisk(okno.okno, 'Anuluj').click();
  await zakoncz(frame, id);
  const zostaje = '150/156/59/fikc-wycofany/2025-06-03/11.5';
  let zapisana = await wSejfie(frame, id);
  expect(zapisana.wzrastanie).toEqual(['144/153/40/fikc-12//', zostaje]);
  expect(zapisana.spozycie.map(w => w.split('/')[0])).toEqual(['144', '156']);
  expect(zapisana.kcal).toBe(2362);
  await otworzWizyte(page, frame, id);
  await analiza(frame);
  await poza();
  await przycisk(okno.okno, 'Anuluj').click();
  await zakoncz(frame, id);
  await otworzWizyte(page, frame, id, 'new');
  await measure(frame, '160', '48');
  await analiza(frame);
  await poza();
  await przycisk(okno.okno, 'Anuluj').click();
  await zakoncz(frame, id);
  zapisana = await wSejfie(frame, id);
  expect(zapisana.wzrastanie).toContain(zostaje);
  expect(zapisana.spozycie.some(w => w.startsWith('150/'))).toBe(false);
});

test('„Usuń z obliczenia”: punkt leczenia GH znika z obliczenia, a zostaje w leczeniu i nie wraca po zapisie', async ({ page }) => {
  const L12z = pomiar(12, 0, 153, 40, { uid: 'fikc-12' });
  const { frame, id } = await otwarta(page, { user: { sex: 'M', age: 13, height: 158, weight: 46 }, wzrastanie: [L12z],
    spozycie: [L12z, pomiar(13, 0, 158, 46)], punkty: [point('fikc-gh-1', 'start', 12, 6, 59, 156, 0.8)] });
  let okno = await spozycie(frame);
  await ramka(okno).getByRole('button', { name: /^Dodaj do obliczenia/ }).click();
  await okno.zastosuj();
  await zakoncz(frame, id);
  expect((await wSejfie(frame, id)).spozycie.some(w => w.startsWith('150/156/59/fikc-gh-1'))).toBe(true);
  await otworzWizyte(page, frame, id);
  await analiza(frame);
  okno = await spozycie(frame);
  const punkt = okno.tresc.getByRole('group', { name: 'Pomiar z leczenia GH', exact: true });
  await expect(okno.wynik).toContainText(Z_POMIAREM);
  await expect(punkt.getByRole('button')).toHaveText(['Usuń z obliczenia']);
  await wycofanie(punkt).click();
  await okno.zastosuj();
  await zakoncz(frame, id);
  const zapisana = await wSejfie(frame, id);
  expect(zapisana.punkty).toEqual(['fikc-gh-1/156/59']);
  expect(zapisana.spozycie.map(w => w.split('/')[0])).toEqual(['144', '156']);
  expect(zapisana.kcal).toBe(2362);
  await otworzWizyte(page, frame, id);
  await analiza(frame);
  okno = await spozycie(frame);
  await expect(punkt).toHaveCount(0);
  await expect(ramka(okno)).toContainText('12 lat 6 mies. · 156 cm · 59 kg · leczenie GH');
  await expect(okno.wynik).toContainText(BEZ_POMIARU);
});

test('„Usuń z obliczenia” u osoby dorosłej w korekcie: zapisany pomiar i pomiar dodany przed chwilą zostają we „Wzrastaniu”', async ({ page }) => {
  const P39 = pomiar(39, 6, 170, 70, { uid: 'fikc-39' });
  const { frame, id } = await otwarta(page, { user: { sex: 'F', age: 40, height: 170, weight: 58 }, wzrastanie: [P39], spozycie: [P39, pomiar(40, 0, 170, 58)] });
  let okno = await spozycie(frame);
  await expect(okno.wynik).toContainText('1351 kcal/d');
  await expect(okno.wiersze.first()).toContainText('Poprawka i usunięcie obejmą też „Wzrastanie”.');
  await okno.dodaj(['39', '0', '170', '66']);
  await okno.zastosuj();
  okno = await spozycie(frame);
  await wycofanie(okno.wiersze).first().click();
  await wycofanie(okno.wiersze).first().click();
  await okno.zastosuj();
  await zakoncz(frame, id);
  const zapisana = await wSejfie(frame, id);
  expect(zapisana.wzrastanie).toEqual([expect.stringMatching(/^468\/170\/66\/\S+\/\/$/), '474/170/70/fikc-39//']);
  expect(zapisana.spozycie.map(w => w.split('/')[0])).toEqual(['480']);
  expect(zapisana.kcal).toBeNull();
  await otworzWizyte(page, frame, id);
  await analiza(frame);
  okno = await spozycie(frame);
  await expect(ramka(okno).getByRole('button', { name: /^Dodaj do obliczenia/ })).toHaveCount(2);
  await ramka(okno).getByRole('button', { name: 'Dodaj wszystkie (2)', exact: true }).click();
  await okno.zastosuj();
  okno = await spozycie(frame);
  expect(await okno.widoczne()).toEqual(['39/0/170/66', '39/6/170/70']);
  // „Usuń pomiar” dalej usuwa pomiar z obu miejsc.
  await przycisk(okno.wiersze.filter({ has: okno.tresc.locator('.intake-ageM') }).first(), 'Usuń pomiar').click();
  await okno.zastosuj();
  await zakoncz(frame, id);
  expect((await wSejfie(frame, id)).wzrastanie).toHaveLength(1);
});

test('„Usuń z obliczenia” u osoby dorosłej w korekcie: poprawka zastosowana przed wycofaniem zostaje we „Wzrastaniu”', async ({ page }) => {
  const P39 = pomiar(39, 6, 170, 70, { uid: 'fikc-39', dateISO: '2025-06-03' });
  const { frame, id } = await otwarta(page, { user: { sex: 'F', age: 40, height: 170, weight: 58 }, wzrastanie: [P39], spozycie: [P39, pomiar(40, 0, 170, 58)] });
  let okno = await spozycie(frame);
  const popraw = async masa => { await okno.wiersze.first().getByLabel('Masa · kg', { exact: true }).fill(masa); await okno.zastosuj(); okno = await spozycie(frame); };
  await popraw('69');
  await expect(okno.wynik).toContainText('1387 kcal/d');
  await wycofanie(okno.wiersze, '39 lat 6 mies. · 170 cm · 69 kg$').click();
  await okno.zastosuj();
  okno = await spozycie(frame);
  await expect(ramka(okno)).toContainText('39 lat 6 mies. · 170 cm · 69 kg');
  await przycisk(okno.okno, 'Anuluj').click();
  await zakoncz(frame, id);
  expect(await wSejfie(frame, id)).toMatchObject({ wzrastanie: ['474/170/69/fikc-39/2025-06-03/'], spozycie: [expect.stringMatching(/^480\//)], kcal: null });
  // Pomiar dodany z powrotem ma poprawioną masę, a powrót do pierwotnej obejmuje oba miejsca.
  await otworzWizyte(page, frame, id);
  await analiza(frame);
  okno = await spozycie(frame);
  await ramka(okno).getByRole('button', { name: /^Dodaj do obliczenia/ }).click();
  await okno.zastosuj();
  okno = await spozycie(frame);
  await expect(okno.wynik).toContainText('1387 kcal/d');
  await wycofanie(okno.wiersze).click();
  await okno.zastosuj();
  okno = await spozycie(frame);
  await ramka(okno).getByRole('button', { name: /^Dodaj do obliczenia/ }).click();
  await okno.zastosuj();
  okno = await spozycie(frame);
  await popraw('70');
  await expect(okno.wynik).toContainText('1351 kcal/d');
  await przycisk(okno.okno, 'Anuluj').click();
  await zakoncz(frame, id);
  const zapisana = await wSejfie(frame, id);
  expect(zapisana.wzrastanie).toEqual(['474/170/70/fikc-39/2025-06-03/']);
  expect(zapisana.spozycie[0]).toBe('474/170/70/fikc-39/2025-06-03/');
});

test('„Usuń z obliczenia” w nowej wizycie: kopia z poprzedniej wizyty nie wraca po zapisie w DocPro', async ({ page }) => {
  // Wiek w nowej wizycie zależy od dnia: 13 lat 6 mies.
  await page.clock.install({ time: new Date('2026-12-28T10:00:00Z') });
  await page.clock.resume();
  const L12z = pomiar(12, 0, 153, 40, { uid: 'fikc-12' }), dawny = pomiar(12, 6, 156, 59, { uid: 'fikc-wycofany', dateISO: '2025-06-03' });
  const osoba = fictionalPatient({ firstName: 'Kontrolny', sex: 'M', age: 13, height: 158, weight: 46 });
  osoba.advanced.data.measurements = [L12z, { ...dawny, boneAgeYears: 11.5 }];
  osoba.intake = { pal: '1.6', estKcalPerDay: null, history: [L12z, dawny, pomiar(13, 0, 158, 46)] };
  const { frame, ids: { a: id } } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true }, { a: osoba, b: fictionalPatient({ firstName: 'Beata', sex: 'F', age: 12 }) });
  await useSavedFixturePlan(page, frame);
  await otworzWizyte(page, frame, id, 'new');
  await measure(frame, '160', '48');
  await quiet(frame, id);
  await analiza(frame);
  const okno = await spozycie(frame);
  expect(await okno.widoczne()).toContain('12/6/156/59');
  await wycofanie(okno.wiersze, '12 lat 6 mies. · 156 cm · 59 kg$').click();
  await okno.zastosuj();
  const stan = () => frame.evaluate(patientId => window.VildaHomeEncounter.state(patientId), id), { visitId } = await stan();
  await (await visibleChromeMenu(page)).locator('a[href="docpro.html"]').click();
  const docpro = await shellFrame(page, 'DocPro');
  await readyForPatient(docpro);
  const potwierdzenie = docpro.locator('#professionalConfirmBtn');
  if (await potwierdzenie.isVisible()) await potwierdzenie.click();
  await expect(docpro.locator('html')).toHaveAttribute('data-docpro-visit-mode', 'edit', { timeout: 60_000 });
  await docpro.locator('#weight').fill('48.6');
  await docpro.locator('#weight').blur();
  await docpro.waitForFunction(() => window.VildaDataImportExport.getSaveReadiness().ready);
  await przycisk(await visibleChromeMenu(page), 'Zapisz zmiany').click();
  await expect.poll(stan, { timeout: 60_000 }).toMatchObject({ visitId, revision: 0, busy: false });
  const zapisana = await wSejfie(frame, id);
  expect(zapisana.wzrastanie).toContain('150/156/59/fikc-wycofany/2025-06-03/11.5');
  expect(zapisana.wzrastanie).toContain('144/153/40/fikc-12//');
  expect(zapisana.spozycie.some(w => w.startsWith('150/'))).toBe(false);
  expect(zapisana.spozycie.at(-1)).toMatch(/^162\/160\/48\.6\//);
  expect(zapisana.kcal).toBe(2469); // ostatni okres liczy się od poprzedniej wizyty (13 lat)
});

// P-SPOZYCIE-OBA-MIEJSCA, decyzja 2B właściciela (28.12.2026): dawna kopia bez identyfikatora.
test('dawny pomiar bez identyfikatora: poprawka i usunięcie obejmują oba miejsca po F5, zapisie i w następnej wizycie', async ({ page }) => {
  let { frame, id } = await otwarta(page, { user: { sex: 'M', age: 13, height: 158, weight: 46 },
    wzrastanie: [pomiar(12, 0, 153, 40), { ...pomiar(12, 6, 156, 59), boneAgeYears: 11.5 }], spozycie: [pomiar(12, 0, 153, 40), pomiar(12, 6, 156, 59), pomiar(13, 0, 158, 46)] });
  let okno = await spozycie(frame);
  await expect(okno.wynik).toContainText(Z_POMIAREM);
  await okno.wiersze.nth(1).getByLabel('Masa · kg', { exact: true }).fill('49');
  await okno.zastosuj();
  const kcal = await frame.evaluate(() => window.intakeEstimatedKcalPerDay);
  await page.waitForTimeout(1500); // szkic sesji zapisuje się z opóźnieniem
  await page.reload();
  frame = page.mainFrame();
  await quiet(frame, id);
  await analiza(frame);
  await kafelPoF5(frame);
  await zakoncz(frame, id);
  const poPoprawce = await wSejfie(frame, id), poprawiony = expect.stringMatching(/^150\/156\/49\/\S+\/\/11\.5$/);
  expect(poPoprawce.wzrastanie).toEqual(['144/153/40///', poprawiony]);
  expect(poPoprawce.spozycie.map(w => w.split('/').slice(0, 3).join('/'))).toEqual(['144/153/40', '150/156/49', '156/158/46']);
  expect(poPoprawce.spozycie[1].split('/')[3]).toBe(poPoprawce.wzrastanie[1].split('/')[3]);
  expect(poPoprawce.kcal).toBe(kcal);
  // Własny pomiar poprzedniej wizyty (13 lat) ma w następnej wizycie kopię w obu miejscach.
  await otworzWizyte(page, frame, id, 'new');
  await measure(frame, '160', '48');
  await analiza(frame);
  okno = await spozycie(frame);
  expect(await ramka(okno).isVisible()).toBe(false);
  const wiersz = async lata => okno.wiersze.nth((await okno.wiersze.evaluateAll(l => l.map(w => w.querySelector('.intake-ageY').value))).indexOf(lata));
  await expect(await wiersz('13')).toContainText('Poprawka i usunięcie obejmą też „Wzrastanie”.');
  await (await wiersz('13')).getByLabel('Masa · kg', { exact: true }).fill('47');
  await przycisk(okno.wiersze.first(), 'Usuń pomiar').click();
  await okno.zastosuj();
  await zakoncz(frame, id);
  const nastepna = await wSejfie(frame, id), trzy = lista => lista.map(w => w.split('/').slice(0, 3).join('/'));
  expect(trzy(nastepna.wzrastanie)).toEqual(['150/156/49', '156/158/47']);
  expect(trzy(nastepna.spozycie)).toEqual(expect.arrayContaining(['150/156/49', '156/158/47']));
  expect(trzy(nastepna.spozycie)).not.toContain('144/153/40');
});

test('dawny pomiar bez identyfikatora u osoby dorosłej: poprawka i „Usuń z obliczenia” działają też na zapisany pomiar', async ({ page }) => {
  const { frame, id } = await otwarta(page, { user: { sex: 'F', age: 40, height: 170, weight: 58 }, wzrastanie: [pomiar(39, 0, 170, 66), pomiar(39, 6, 170, 70)],
    spozycie: [pomiar(39, 0, 170, 66), pomiar(39, 6, 170, 70), pomiar(40, 0, 170, 58)] });
  let okno = await spozycie(frame);
  await okno.wiersze.nth(1).getByLabel('Masa · kg', { exact: true }).fill('69');
  await wycofanie(okno.wiersze, '39 lat · 170 cm · 66 kg$').click();
  await okno.zastosuj();
  await zakoncz(frame, id);
  let zapisana = await wSejfie(frame, id);
  expect(zapisana.wzrastanie).toEqual(['468/170/66///', expect.stringMatching(/^474\/170\/69\/\S+\/\/$/)]);
  expect(zapisana.spozycie.map(w => w.split('/')[0])).toEqual(['474', '480']);
  await otworzWizyte(page, frame, id);
  await analiza(frame);
  okno = await spozycie(frame);
  await expect(ramka(okno)).toContainText('39 lat · 170 cm · 66 kg');
  await przycisk(okno.wiersze.first(), 'Usuń pomiar').click();
  await okno.zastosuj();
  await zakoncz(frame, id);
  zapisana = await wSejfie(frame, id);
  expect(zapisana.wzrastanie).toEqual(['468/170/66///']);
  expect(zapisana.spozycie.map(w => w.split('/')[0])).toEqual(['480']);
});
