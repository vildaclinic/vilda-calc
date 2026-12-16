import { expect, test } from '@playwright/test';
import { loadPatient, shellFrame } from '../support/centile-live-fixture.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';
import { prepareDocProUserFlow } from '../support/clear-current-state-fixture.mjs';
import { prepareGabinet } from '../support/gabinet-patient-fixture.mjs';

test.use({ serviceWorkers: 'block' });
test.setTimeout(240_000);

async function otworzWizyte(page) {
  const { frame: start, ids } = await prepareGabinet(page);
  const wizyty = id => start.evaluate(patientId => window.VildaVault.getPatientVisits(patientId), id);
  const przed = await wizyty(ids.a);
  const drugaOsoba = await wizyty(ids.b);
  await loadPatient(start, ids.a, 'new');
  const stan = () => start.evaluate(id => window.VildaHomeEncounter.state(id), ids.a);
  const { visitId } = await stan();
  expect(visitId).toBeTruthy();
  for (const [pole, wartosc] of [['height', '160'], ['weight', '48']]) {
    await start.locator('#' + pole).fill(wartosc);
    await start.locator('#' + pole).blur();
  }
  await start.waitForFunction(() => window.VildaDataImportExport.getSaveReadiness().ready &&
    window.intakeHistory?.some(row => row.height === 160 && row.weight === 48));
  const historia = await start.evaluate(() => window.intakeHistory);
  await (await visibleChromeMenu(page)).locator('a[href="docpro.html"]').click();
  const doc = await shellFrame(page, 'DocPro');
  await prepareDocProUserFlow(doc);
  await expect(page.locator('iframe.app-pane[title="Start"]')).toBeHidden();
  await expect(doc.locator('#height')).toHaveValue('160');
  await expect(doc.locator('#weight')).toHaveValue('48');
  await expect(page.locator('#docproVisitToggleSidebar')).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('#docproFinishVisitSidebar')).toBeEnabled({ timeout: 30_000 });
  return { start, doc, ids, wizyty, stan, visitId, przed, drugaOsoba, historia };
}

// Wpis i kliknięcie w tym samym zadaniu przeglądarki. Playwright między
// fill() i click() mógłby dać Startowi czas na odebranie nowej masy.
async function zmienPomiar(doc, { tylkoZapis = false, kolejnaMasa, innyPacjent } = {}) {
  const przyKliknieciu = await doc.evaluate(({ zapis, popraw, inny }) => {
    const start = window.parent.document.querySelector('iframe[title="Start"]').contentWindow;
    const pole = document.getElementById(zapis ? 'height' : 'weight');
    const wpisz = wartosc => {
      pole.focus();
      pole.value = wartosc;
      pole.dispatchEvent(new Event('input', { bubbles: true }));
      pole.blur();
      pole.dispatchEvent(new Event('change', { bubbles: true }));
    };
    wpisz(zapis ? '163' : '51');
    const menu = window.parent.document;
    if (!zapis) menu.getElementById('docproVisitToggleSidebar').click();
    const przycisk = menu.getElementById(zapis ? 'saveDataBtnSidebar' : 'docproFinishVisitSidebar');
    if (!przycisk.getClientRects().length) throw new Error('Brak widocznej akcji wizyty w menu.');
    const stan = { start: start.document.getElementById(pole.id).value, docpro: pole.value, aktywny: !przycisk.disabled };
    przycisk.click();
    if (popraw || inny) {
      if (!document.getElementById('docproFinishVisit').disabled) throw new Error('Zakończenie wizyty nie jest w toku.');
      if (popraw) wpisz(popraw);
      if (inny) {
        // Zmieniamy wyłącznie kontekst fikcyjnego pacjenta na czas operacji.
        // Sam powrót do tego samego ID nie przywraca zgody na poprzedni zapis.
        const klucz = 'vildaCurrentPatientId';
        const pierwszy = sessionStorage.getItem(klucz);
        const shell = window.parent.VildaShell;
        const przed = shell.getPatientContextToken();
        sessionStorage.setItem(klucz, inny);
        shell.getPatientContextToken();
        sessionStorage.setItem(klucz, pierwszy);
        if (przed === shell.getPatientContextToken()) throw new Error('Nie zmienił się kontekst pacjenta.');
      }
    }
    return stan;
  }, { zapis: tylkoZapis, popraw: kolejnaMasa, inny: innyPacjent });
  expect(przyKliknieciu).toEqual(tylkoZapis
    ? { start: '160', docpro: '163', aktywny: true }
    : { start: '48', docpro: '51', aktywny: true });
}

async function sprawdzZapis({ ids, wizyty, visitId, przed, drugaOsoba, historia }, pomiar) {
  const po = await wizyty(ids.a);
  expect(po.filter(row => row.visitId !== visitId)).toEqual(przed);
  expect(await wizyty(ids.b)).toEqual(drugaOsoba);
  const zapis = po.filter(row => row.visitId === visitId);
  expect(zapis).toHaveLength(1);
  expect(zapis[0]).toMatchObject({
    patientId: ids.a, rev: 0, revisionCount: 1,
    payload: { visit: { patientId: ids.a, visitId }, user: pomiar },
  });
  const { history, estKcalPerDay } = zapis[0].payload.intake;
  const pomiary = rows => rows.map(({ ageMonths, height, weight }) => ({ ageMonths, height, weight }));
  expect(pomiary(history)).toEqual(pomiary(historia).map(row =>
    row.height === 160 && row.weight === 48 ? { ...row, ...pomiar } : row));
  expect(Number.isFinite(estKcalPerDay)).toBe(true);
  return zapis[0];
}

test('DocPro kończy wizytę po zmianie masy i zapisuje raz aktualny pomiar oraz historię spożycia', async ({ page }) => {
  const wizyta = await otworzWizyte(page);
  await zmienPomiar(wizyta.doc);
  await expect(page.locator('iframe.app-pane[title="Start"]')).toBeVisible({ timeout: 45_000 });
  await expect.poll(wizyta.stan, { timeout: 45_000 }).toMatchObject({ visitId: wizyta.visitId, mode: 'browse', busy: false });
  await expect(wizyta.start.locator('#weight')).toHaveValue('51');
  await sprawdzZapis(wizyta, { height: 160, weight: 51 });
});

test('DocPro zapisuje zmieniony wzrost z menu i zostawia wizytę otwartą', async ({ page }) => {
  const wizyta = await otworzWizyte(page);
  await expect(page.locator('#saveDataBtnSidebar')).toBeEnabled();
  await zmienPomiar(wizyta.doc, { tylkoZapis: true });
  await expect.poll(wizyta.stan, { timeout: 45_000 }).toMatchObject({
    visitId: wizyta.visitId, mode: 'new', busy: false, revision: 0,
  });
  await expect(page).toHaveURL(/#\/docpro$/);
  await expect(wizyta.start.locator('#height')).toHaveValue('163');
  const zapis = await sprawdzZapis(wizyta, { height: 163, weight: 48 });
  expect(zapis.payload.intake.estKcalPerDay).toEqual(await wizyta.start.evaluate(() => window.intakeEstimatedKcalPerDay));
});

async function sprawdzBrakZapisu({ doc, ids, wizyty, stan, visitId, przed, drugaOsoba }, masa) {
  await expect.poll(stan, { timeout: 30_000 }).toMatchObject({ visitId, mode: 'new', busy: false, snapshotId: null });
  await expect(doc.locator('#weight')).toHaveValue(masa);
  await expect(doc.page().locator('#docproFinishVisitSidebar')).toBeEnabled();
  expect(await wizyty(ids.a)).toEqual(przed);
  expect(await wizyty(ids.b)).toEqual(drugaOsoba);
}

test('DocPro przerywa kończenie wizyty po kolejnej zmianie masy i zachowuje ostatni wpis', async ({ page }) => {
  const wizyta = await otworzWizyte(page);
  await Promise.all([
    expect(wizyta.doc.locator('#vildaDymek:visible')).toContainText('Dane formularza zmieniły się.', { timeout: 30_000 }),
    zmienPomiar(wizyta.doc, { kolejnaMasa: '52' }),
  ]);
  await sprawdzBrakZapisu(wizyta, '52');
  await expect(wizyta.doc.locator('#docproFinishFeedback')).toBeEmpty();
});

test('DocPro nie wznawia zakończenia po zmianie osoby i powrocie do pierwszej kartoteki', async ({ page }) => {
  const wizyta = await otworzWizyte(page);
  await zmienPomiar(wizyta.doc, { innyPacjent: wizyta.ids.b });
  await sprawdzBrakZapisu(wizyta, '51');
});

test('DocPro wskazuje niezgodną masę i nie zapisuje po spóźnionym dostarczeniu pomiaru', async ({ page }) => {
  const wizyta = await otworzWizyte(page);
  // Zatrzymaj tylko nową wartość pola w ukrytym Starcie. Zegar, przycisk,
  // porównanie pól i zapis pozostają po stronie aplikacji.
  const dostarcz = await wizyta.start.evaluateHandle(() => {
    const pole = document.getElementById('weight');
    let czeka = false;
    function zatrzymaj(event) {
      if (event.target !== pole || pole.value !== '51') return;
      czeka = true;
      pole.value = '48';
    }
    document.addEventListener('input', zatrzymaj, true);
    document.addEventListener('change', zatrzymaj, true);
    return () => {
      document.removeEventListener('input', zatrzymaj, true);
      document.removeEventListener('change', zatrzymaj, true);
      if (!czeka || pole.value !== '48') throw new Error('Nie zatrzymano przekazania masy do Startu.');
      pole.value = '51';
      for (const typ of ['input', 'change']) pole.dispatchEvent(new Event(typ, { bubbles: true }));
    };
  });
  await Promise.all([
    expect(wizyta.doc.locator('#vildaDymek:visible')).toContainText('Sprawdź masę ciała i zapisz ponownie.', { timeout: 30_000 }),
    zmienPomiar(wizyta.doc),
  ]);
  await expect(wizyta.doc.locator('#docproFinishFeedback')).toBeEmpty();
  await sprawdzBrakZapisu(wizyta, '51');
  await dostarcz.evaluate(wznow => wznow());
  await expect.poll(() => wizyta.start.evaluate(() =>
    window.intakeHistory?.some(row => row.height === 160 && row.weight === 51)), { timeout: 30_000 }).toBe(true);
  await sprawdzBrakZapisu(wizyta, '51');
});
