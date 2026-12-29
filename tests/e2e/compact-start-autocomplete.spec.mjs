import { test as gabinetTest } from '@playwright/test';
import { expect, test } from '../support/test-czas.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';
import { openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { clinicalFingerprint, createFictionalVault, fictionalPatient, loadPatient, readyForPatient } from '../support/centile-live-fixture.mjs';

test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' });
test.setTimeout(150_000);

for (const width of [390, 1024]) {
  for (const [field, query] of [['nazwisku', 'Fikcyjny'], ['imieniu', 'Ant']]) {
    gabinetTest(`Gabinet: szukanie po ${field} w ${width}px, pełne nazwy i wybór klawiaturą`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      const { ids } = await createFictionalVault(page, { waitForAccountReadyBeforeReload: true });
      const record = () => page.evaluate(async ids => Promise.all(Object.values(ids).map(async id =>
        (await window.VildaVault.getPatient(id)).snapshots)), ids);
      const recordLoaded = id => page.waitForFunction(id => sessionStorage.getItem('vildaCurrentPatientId') === id &&
        !!document.querySelector('#vhomeGabinetHeader')?.getClientRects().length &&
        !window.VildaDataImportExport.getPatientLoadPresentation() && !window.VildaHomeEncounter.state(id).busy, id);
      const start = page.locator('#vhomeGabinetStart');
      await start.locator('[data-entry="office"]').click();
      const before = await record();
      const search = start.getByRole('searchbox');
      await search.fill(query);
      const results = start.locator('#vgs-results');
      const target = results.getByRole('button', { name: /Fikcyjny Antoni/ });
      await expect(target).toBeVisible();
      const names = results.locator('.vgs-name');
      expect(await names.evaluateAll(els => els.filter(el => el.scrollWidth > el.clientWidth + 1).map(el => el.textContent))).toEqual([]);
      const { left, right, viewport } = await results.evaluate(el => {
        const rect = el.getBoundingClientRect();
        return { left: rect.left, right: rect.right, viewport: innerWidth };
      });
      expect(left).toBeGreaterThanOrEqual(0);
      expect(right).toBeLessThanOrEqual(viewport);
      const index = (await names.allTextContents()).findIndex(name => name.includes('Antoni'));
      expect(index).toBeGreaterThanOrEqual(0);
      await search.focus();
      for (let i = 0; i <= index; i++) await page.keyboard.press('ArrowDown');
      await expect(target).toBeFocused();
      await page.keyboard.press('Enter');
      const header = page.locator('#vhomeGabinetHeader');
      await recordLoaded(ids.a);
      await expect(header).toContainText('Antoni');
      expect(await record()).toEqual(before);
      await page.setViewportSize({ width: width === 390 ? 1024 : 390, height: 844 });
      await expect(header).toContainText('Antoni');
      expect(await record()).toEqual(before);
      // A selection from an edited visit must still require the clinician's
      // decision. Discarding this draft must not change either saved record.
      await openVisitAnalysis(page, 'new');
      await page.locator('#weight').fill('42');
      const openDirectory = async () => {
        const menu = await visibleChromeMenu(page);
        await menu.getByRole('button', { name: 'Baza pacjentów', exact: true }).click();
      };
      const directory = page.locator('.vilda-patient-database');
      const select = id => directory.locator(`.pt-row[data-patient-id="${id}"] .pt-row-open`).click({ timeout: 15_000 });
      const guard = page.getByRole('dialog', { name: 'Zakończ wizytę, zanim otworzysz innego pacjenta', exact: true });
      const assertDraft = async () => {
        expect(await page.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBe(ids.a);
        await expect(page.locator('#weight')).toHaveValue('42');
        expect(await record()).toEqual(before);
      };
      await openDirectory();
      await select(ids.b);
      await expect(guard).toBeVisible();
      await expect(guard.locator('.vug-card-name')).toHaveText(['Antoni Fikcyjny', 'Beata Fikcyjny']);
      await expect(guard.locator('.vug-pill')).toHaveText('Niezapisane zmiany');
      await assertDraft();
      await guard.getByRole('button', { name: 'Anuluj', exact: true }).click();
      await expect(guard).toBeHidden();
      await assertDraft();

      await expect(directory).toBeVisible();
      await select(ids.b);
      await expect(guard).toBeVisible();
      await guard.getByRole('button', { name: 'Odrzuć zmiany i przejdź', exact: true }).click();
      await recordLoaded(ids.b);
      await expect(header).toContainText('Beata');
      expect(await record()).toEqual(before);
      await expect(directory).toBeHidden();
      await openDirectory();
      await select(ids.a);
      await recordLoaded(ids.a);
      await expect(header).toContainText('Antoni');
      await expect(page.locator('#weight')).toHaveValue('46');
      expect(await record()).toEqual(before);
    });
  }
}

test('podpowiedzi czytają kartotekę na żądanie i odrzucają wynik po blokadzie sejfu', async ({ page }) => {
  const { ids } = await createFictionalVault(page, { pro: false, waitForAccountReadyBeforeReload: true, autoBackup: false });
  await page.addInitScript(() => {
    Object.defineProperty(window, 'VildaVault', {
      configurable: true,
      set(vault) {
        Object.defineProperty(window, 'VildaVault', { configurable: true, writable: true, value: vault });
        const list = vault.listPatients;
        const probe = window.__patientDirectoryProbe = { calls: 0, holdNext: false, release: null };
        const subscribe = vault.onPatientDirectoryChanged;
        vault.onPatientDirectoryChanged = function (callback) {
          probe.directoryChanged = callback;
          return subscribe?.call(this, callback);
        };
        vault.listPatients = async function (...args) {
          probe.calls++;
          const hold = probe.holdNext;
          probe.holdNext = false;
          const rows = await list.apply(this, args);
          if (hold) await new Promise(resolve => { probe.release = resolve; });
          return rows;
        };
      },
    });
  });
  await page.reload({ waitUntil: 'load' });
  await readyForPatient(page);
  const input = page.locator('#firstName'), suggestions = page.locator('.vilda-ac-dd');
  const names = suggestions.locator('.vilda-ac-nm');
  const calls = () => page.evaluate(() => window.__patientDirectoryProbe.calls);
  const holdNext = () => page.evaluate(() => { window.__patientDirectoryProbe.holdNext = true; });
  const held = () => page.waitForFunction(() => typeof window.__patientDirectoryProbe.release === 'function');
  const release = () => page.evaluate(async () => {
    const probe = window.__patientDirectoryProbe;
    probe.release(); probe.release = null;
    await new Promise(resolve => { requestAnimationFrame(() => requestAnimationFrame(resolve)); });
  });
  await expect(suggestions).toBeAttached();
  await input.focus();
  expect(await calls(), 'start i puste pole').toBe(0);
  await holdNext();
  await input.fill('Ant');
  await held();
  await input.fill('Bea');
  expect(await calls(), 'pisanie podczas odczytu współdzieli odczyt').toBe(1);
  await release();
  await expect(names).toHaveText(['Fikcyjny Beata']);
  await input.fill('Ant');
  await expect(names).toHaveText(['Fikcyjny Antoni']);
  expect(await calls()).toBe(1);

  await input.fill('');
  await page.evaluate(record => window.VildaVault.savePatient(record, { dedup: false }),
    fictionalPatient({ firstName: 'Celina', sex: 'F' }));
  expect(await calls(), 'zapis z pustym polem nie wczytuje kartoteki').toBe(1);
  await input.fill('Cel');
  await expect(names).toHaveText(['Fikcyjny Celina']);
  expect(await calls()).toBe(2);

  await input.fill('');
  await page.evaluate(async patientId => {
    const vault = window.VildaVault;
    const profile = (await vault.getPatient(patientId)).profile;
    const data = structuredClone(profile.data);
    data.user.firstName = 'Zofia';
    await vault.savePatientProfile({ patientId, expectedRevisionId: profile.revisionId, data });
  }, ids.a);
  await input.fill('Zof');
  await expect(names).toHaveText(['Fikcyjny Zofia']);
  await input.fill('Ant');
  await expect(suggestions).toBeHidden();

  const signal = { type: 'note-changed', action: 'directory-changed', sender: 'synthetic-vault', changeId: 'synthetic-vault:1', ts: 1 };
  await page.evaluate(signal => window.__patientDirectoryProbe.directoryChanged(signal), signal);
  await input.fill('Bea');
  await expect(names).toHaveText(['Fikcyjny Beata']);
  const afterChange = await calls();
  await page.evaluate(signal => window.dispatchEvent(new StorageEvent('storage', {
    key: 'vilda-note-changed-ping-v1', newValue: JSON.stringify(signal),
  })), signal);
  await expect(names).toHaveText(['Fikcyjny Beata']);
  await input.fill('Zof');
  await expect(names).toHaveText(['Fikcyjny Zofia']);
  expect(await calls(), 'powtórka tego samego zapisu nie odczytuje kartoteki ponownie').toBe(afterChange);
  await page.evaluate(signal => window.dispatchEvent(new StorageEvent('storage', {
    key: 'vilda-note-changed-ping-v1', newValue: JSON.stringify({ ...signal, changeId: 'synthetic-vault:2' }),
  })), signal);
  await expect(suggestions).toBeHidden();
  await input.fill('Bea');
  await expect(names).toHaveText(['Fikcyjny Beata']);
  expect(await calls(), 'odrębny zapis w tej samej chwili wymaga świeżej kartoteki').toBe(afterChange + 1);

  for (const dismiss of ['Escape', 'Tab']) {
    await input.fill('');
    await page.evaluate(() => document.dispatchEvent(new CustomEvent('vilda:sync-merged')));
    await holdNext();
    await input.fill('Bea');
    await held();
    await input.press(dismiss);
    await release();
    expect(await suggestions.isVisible(), 'opóźniony wynik po ' + dismiss).toBe(false);
  }

  await input.fill('');
  await page.evaluate(() => document.dispatchEvent(new CustomEvent('vilda:sync-merged')));
  await holdNext();
  await input.fill('Bea');
  await held();
  await page.evaluate(() => window.VildaVault.lock('manual'));
  await release();
  await expect(suggestions).toBeHidden();
  await expect(names).toHaveCount(0);
});

test('import kilku plików w starszym sejfie unieważnia kartotekę raz, także po częściowym błędzie', async ({ page }) => {
  const { ids } = await createFictionalVault(page, { pro: false, waitForAccountReadyBeforeReload: true, autoBackup: false });
  // Trzy sekundy po pierwszym zalogowaniu nowe konto raz dopisuje do metadanych znacznik porządków. Import, który trafi w ten
  // zapis, jest celowo odrzucany („Kartoteka zmieniła się podczas importu”), więc zaczynamy po nim.
  await expect.poll(() => page.evaluate(async () => {
    const name = 'vilda_user_' + window.VildaVault.getCurrentUser().userId;
    const db = await new Promise((resolve, reject) => {
      const open = indexedDB.open(name);
      open.onsuccess = () => resolve(open.result); open.onerror = () => reject(open.error);
    });
    try {
      return await new Promise((resolve, reject) => {
        const read = db.transaction('meta').objectStore('meta').get('singleton');
        read.onsuccess = () => resolve(read.result?.clinicalScrubDoneV1 === true); read.onerror = () => reject(read.error);
      });
    } finally { db.close(); }
  }), { timeout: 30_000 }).toBe(true);
  const files = await page.evaluate(async ids => {
    const vault = window.VildaVault;
    const exports = await Promise.all(ids.map(id => vault.exportPatientEnvelope(id)));
    // Starszy kontrakt nie ma powiadomienia po zapisie bezpośrednio przez import.
    vault.onPatientDirectoryChanged = undefined;
    const probe = window.__legacyImport = { reads: 0, imports: 0, signals: [] };
    const list = vault.listPatients, importPatient = vault.importPatientFromEnvelope;
    vault.listPatients = function (...args) { probe.reads++; return list.apply(this, args); };
    vault.importPatientFromEnvelope = async function (...args) {
      const result = await importPatient.apply(this, args);
      if (++probe.imports === 2) throw new Error('test błędu po zapisie');
      return result;
    };
    const channel = new BroadcastChannel('vilda-notes');
    channel.onmessage = ({ data }) => { if (data.sender === 'patient-directory-ui') probe.signals.push(data); };
    probe.channel = channel;
    return exports.map(file => typeof file === 'string' ? file : JSON.stringify(file));
  }, [ids.a, ids.b]);
  const input = page.locator('#firstName'), names = page.locator('.vilda-ac-dd .vilda-ac-nm');
  await input.fill('Ant');
  await expect(names).toHaveText(['Fikcyjny Antoni']);
  await input.press('Escape');
  await page.evaluate(() => window.VildaAuthUI.showImportPatientsFlow());
  const screen = page.locator('.vilda-auth-import');
  await screen.locator('input[type="file"]').setInputFiles(files.map((file, index) => ({
    name: `pacjent-${index}.wiw`, mimeType: 'application/json', buffer: Buffer.from(file),
  })));
  await screen.getByRole('button', { name: /Importuj wszystko \(2\)/ }).click();
  await expect(screen.locator('.vilda-auth-info')).toContainText('Błędy: 1');
  await expect.poll(() => page.evaluate(() => window.__legacyImport.signals.length)).toBe(1);
  const state = await page.evaluate(() => ({ reads: window.__legacyImport.reads, imports: window.__legacyImport.imports,
    signal: window.__legacyImport.signals[0], stored: JSON.parse(localStorage.getItem('vilda-note-changed-ping-v1')) }));
  expect(state.reads).toBe(1);
  expect(state.imports).toBe(2);
  expect(state.stored).toEqual(state.signal);
  expect(state.signal).toEqual({ type: 'note-changed', action: 'directory-changed', sender: 'patient-directory-ui',
    changeId: expect.any(String), ts: expect.any(Number) });
  await page.evaluate(() => window.VildaAuthUI.hide());
  await input.fill('Bea');
  await expect(names).toHaveText(['Fikcyjny Beata']);
  expect(await page.evaluate(() => window.__legacyImport.reads)).toBe(2);
});

for (const width of [390, 1024]) {
  for (const fieldId of ['lastName', 'firstName']) {
    test(`konto podstawowe: podpowiedzi pacjentów przy ${fieldId}, ${width}px: pełne nazwy i wybór klawiaturą`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      await page.addInitScript(() => localStorage.setItem('showMobileDock', 'false'));
      await page.route('**/*', route => {
        const url = new URL(route.request().url());
        return url.hostname === '127.0.0.1' || /^(data|blob):$/.test(url.protocol)
          ? route.continue() : route.abort();
      });
      const fixture = await createFictionalVault(page, { pro: false, waitForAccountReadyBeforeReload: true });
      // Restore the account with the same persisted records a returning user sees.
      await page.reload({ waitUntil: 'load' });
      await readyForPatient(page);
      const savedRecord = await page.evaluate(id => window.VildaVault.getPatient(id), fixture.ids.a);

      // A name-only query may intentionally skip the unsaved-data guard. Give
      // this draft a real clinical edit before asserting that warning below.
      await page.locator('#height').fill('155');
      const input = page.locator(`#${fieldId}`);
      await input.fill(fieldId === 'lastName' ? 'Fikcyjny' : 'Ant');
      const suggestions = page.locator('.vilda-ac-dd');
      await expect(suggestions).toBeVisible();
      await expect(suggestions.locator('.vilda-ac-nm', { hasText: 'Fikcyjny Antoni' })).toHaveCount(1);
      if (fieldId === 'lastName') {
        await expect(suggestions.locator('.vilda-ac-nm', { hasText: 'Fikcyjny Beata' })).toHaveCount(1);
      }

      const geometry = await page.evaluate(id => {
        const active = document.getElementById(id).getBoundingClientRect();
        const dropdown = document.querySelector('.vilda-ac-dd').getBoundingClientRect();
        return {
          left: dropdown.left, right: dropdown.right, width: dropdown.width,
          inputLeft: active.left, inputWidth: active.width, top: dropdown.top, inputBottom: active.bottom,
          clippedNames: [...document.querySelectorAll('.vilda-ac-nm')]
            .filter(node => node.scrollWidth > node.clientWidth).map(node => node.textContent),
        };
      }, fieldId);
      expect(Math.abs(geometry.left - geometry.inputLeft), 'lista zaczyna się przy aktywnym polu').toBeLessThanOrEqual(1);
      expect(Math.abs(geometry.width - geometry.inputWidth), 'lista używa pełnej szerokości aktywnego pola').toBeLessThanOrEqual(1);
      expect(geometry.top).toBeGreaterThanOrEqual(geometry.inputBottom);
      expect(geometry.left).toBeGreaterThanOrEqual(0);
      expect(geometry.right).toBeLessThanOrEqual(width);
      expect(geometry.clippedNames, 'pełne nazwisko i imię pozwalają odróżnić pacjentów').toEqual([]);

      const names = await suggestions.locator('.vilda-ac-nm').allTextContents();
      const targetIndex = names.indexOf('Fikcyjny Antoni');
      expect(targetIndex).toBeGreaterThanOrEqual(0);
      for (let index = 0; index <= targetIndex; index++) await input.press('ArrowDown');
      await expect(suggestions.locator('.is-hi .vilda-ac-nm')).toHaveText('Fikcyjny Antoni');
      await expect.poll(() => page.evaluate(() => {
        const indicator = window.VildaSaveStatusIndicator;
        const decision = indicator.getCurrentDecision();
        return { displayed: indicator.getState(), ready: decision.ready, actual: decision.state };
      })).toEqual({ displayed: 'new_patient', ready: true, actual: 'new_patient' });
      await page.evaluate(() => {
        const vault = window.VildaVault;
        const get = vault.getPatient, list = vault.listPatients;
        const reads = { patientIds: [], directory: 0 };
        vault.getPatient = function (id, ...args) { reads.patientIds.push(id); return get.call(this, id, ...args); };
        vault.listPatients = function (...args) { reads.directory++; return list.apply(this, args); };
        window.__finishSuggestionSelection = () => {
          vault.getPatient = get; vault.listPatients = list;
          return reads;
        };
      });
      await input.press('Enter');
      await expect(suggestions).toBeHidden();
      // The query and measurement belong to the new draft. Confirm the real
      // unsaved-data guard instead of bypassing it through the loading API.
      const guard = page.getByRole('dialog', { name: 'Zapisać wpisane dane przed wczytaniem?' });
      await expect(guard).toBeVisible();
      const selection = await page.evaluate(() => {
        const result = window.__finishSuggestionSelection();
        delete window.__finishSuggestionSelection;
        return result;
      });
      expect(selection).toEqual({ patientIds: [fixture.ids.a], directory: 0 });
      await guard.getByRole('button', { name: 'Odrzuć dane i wczytaj', exact: true }).click();
      await expect(guard).toHaveCount(0);
      const loadChoice = page.locator('#vildaLoadChoiceModal');
      await expect(loadChoice).toBeVisible();
      await loadChoice.locator('#vildaLcmRestore').click();
      await expect(loadChoice).toHaveCount(0);
      await expect.poll(() => page.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBe(fixture.ids.a);
      await expect(page.locator('#lastName')).toHaveValue('Fikcyjny');
      await expect(page.locator('#firstName')).toHaveValue('Antoni');
      await expect(page.locator('#height')).toHaveValue(String(fixture.patients.a.user.height));
      await expect(page.locator('#weight')).toHaveValue(String(fixture.patients.a.user.weight));
      expect(await page.evaluate(id => window.VildaVault.getPatient(id), fixture.ids.a), 'wybór zachowuje zapisany rekord').toEqual(savedRecord);

      await readyForPatient(page);
      const beforeResize = await clinicalFingerprint(page, fixture.ids.a);
      await page.setViewportSize({ width: width === 390 ? 1024 : 390, height: 844 });
      await page.evaluate(async () => {
        await document.fonts.ready;
        await new Promise(resolve => { requestAnimationFrame(() => requestAnimationFrame(resolve)); });
      });
      expect(await clinicalFingerprint(page, fixture.ids.a), 'zmiana układu zachowuje dane i dokumentację pacjenta').toEqual(beforeResize);
    });
  }
}

test('konto podstawowe: nazwa w „Obliczeniach wzrostowych” podpowiada pacjentów i wczytuje wybranego', async ({ page }) => {
  const { ids } = await createFictionalVault(page, { pro: false, waitForAccountReadyBeforeReload: true });
  await page.reload({ waitUntil: 'load' });
  await readyForPatient(page);
  // The card and its name field are added only after the plan is confirmed.
  await page.waitForFunction(() => window.VildaGrowthMode.free());
  for (const [id, value] of Object.entries({ age: '10', weight: '32', height: '140' })) await page.locator('#' + id).fill(value);
  await page.locator('#toggleGrowthCalculations').click();
  const input = page.locator('#basicGrowthName'), suggestions = page.locator('.vilda-ac-dd');
  const names = suggestions.locator('.vilda-ac-nm');
  await input.pressSequentially('Bea');
  await expect(names).toHaveText(['Fikcyjny Beata']);
  await input.press('Escape');
  await expect(suggestions).toBeHidden();
  const guard = page.getByRole('dialog', { name: 'Zapisać wpisane dane przed wczytaniem?' });
  const identity = () => page.evaluate(() =>
    ['basicGrowthName', 'name', 'lastName', 'firstName'].map(id => document.getElementById(id).value));
  async function choose() {
    await input.fill('');
    await input.pressSequentially('Ant');
    await expect(names).toHaveText(['Fikcyjny Antoni']);
    const typed = await identity();
    await input.press('ArrowDown');
    await input.press('Enter');
    await expect(suggestions).toBeHidden();
    await expect(guard).toBeVisible();
    return typed;
  }
  // A cancelled choice keeps the typed name. The chart takes its name from this card.
  const typed = await choose();
  await guard.getByRole('button', { name: 'Anuluj', exact: true }).click();
  await expect(guard).toHaveCount(0);
  expect(await identity()).toEqual(typed);
  await choose();
  await guard.getByRole('button', { name: 'Odrzuć dane i wczytaj', exact: true }).click();
  await page.locator('#vildaLcmRestore').click();
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBe(ids.a);
  await expect(page.locator('#firstName')).toHaveValue('Antoni');
  await expect(input).toHaveValue('Fikcyjny Antoni');
  await expect(input).not.toBeEditable();
  // A plan change adds a new card. Its name field stays locked for the loaded patient.
  await page.evaluate(() => {
    window.useFictionalPlan(window.VildaProAccess);
    window.VildaProAccess.setPlan('pro', '2099-12-31T23:59:59.000Z');
  });
  await expect(input).toHaveCount(0);
  await page.evaluate(() => { window.VildaProAccess.setPlan('free'); });
  await expect(input).toHaveValue('Fikcyjny Antoni');
  await expect(input).not.toBeEditable();
});

test('konto podstawowe zapisuje SDS z wieku odtworzonej wizyty od razu po wyborze pacjenta', async ({ page }) => {
  const a = fictionalPatient();
  const b = fictionalPatient({ firstName: 'Bartosz' });
  delete b.user.dobISO;
  const { ids } = await createFictionalVault(page, { pro: false, waitForAccountReadyBeforeReload: true }, { a, b });
  await page.reload({ waitUntil: 'load' });
  await readyForPatient(page);
  const snapshots = id => page.evaluate(async id => (await window.VildaVault.getPatient(id)).snapshots, id);
  const originalA = await snapshots(ids.a), originalB = await snapshots(ids.b);

  async function restoreAndSave(id, clear = false) {
    await loadPatient(page, id, 'restore', { clear });
    await page.waitForFunction(() => window.VildaDataImportExport.getSaveReadiness().ready);
    return page.evaluate(async () => {
      const exactAge = window.VildaDobAge.readExactAge();
      const current = window.collectUserData();
      const saved = await window.saveUserData();
      return { exactAge, exported: current.advanced.data.blum, saved: saved?.advanced?.data?.blum };
    });
  }
  const first = await restoreAndSave(ids.a);
  expect(first.exactAge).toMatchObject({ totalMonths: 156, days: 4748 });
  const dated = { reason: 'not-short-stature', heightSds: -0.2686797329492419 };
  expect(first.exported).toMatchObject(dated);
  expect(first.saved).toMatchObject(dated);
  const savedA = await snapshots(ids.a);
  expect(savedA.slice(1)).toEqual(originalA);
  expect(savedA[0].payload).toMatchObject({ visit: { patientId: ids.a }, user: {
    firstName: 'Antoni', age: 13, dobISO: '2013-06-17', measuredAtISO: '2026-06-17'
  }, advanced: { data: { blum: dated } } });
  expect(await snapshots(ids.b)).toEqual(originalB);

  const second = await restoreAndSave(ids.b, true);
  expect(second.exactAge).toBeNull();
  const manual = { reason: 'not-short-stature', heightSds: -0.26927439726082497 };
  expect(second.exported).toMatchObject(manual);
  expect(second.saved).toMatchObject(manual);
  const savedB = await snapshots(ids.b);
  expect(savedB.slice(1)).toEqual(originalB);
  expect(savedB[0].payload).toMatchObject({ visit: { patientId: ids.b }, user: {
    firstName: 'Bartosz', age: 13, ageMonths: 0, measuredAtISO: '2026-06-17'
  }, advanced: { data: { blum: manual } } });
  expect(savedB[0].payload.user.dobISO).toBeFalsy();
  expect(await snapshots(ids.a)).toEqual(savedA);
});
