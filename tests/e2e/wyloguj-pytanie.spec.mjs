import { expect, test } from '@playwright/test';
import { utworzAtrapeWorkera } from '../support/atrapa-workera-sync.mjs';
import { podlaczAtrapeDoKontekstu } from '../support/atrapa-workera-route.mjs';
import { createFictionalAccount, loadPatient, readyForPatient, shellFrame } from '../support/centile-live-fixture.mjs';
import { signIn } from '../support/bezczynnosc-karta.mjs';
import { openAnonymousForm } from '../support/gabinet-visit-navigation.mjs';
import { SAVED, addPatient, clickSignOut, expectEditorQuestion, expectSignedOut, openSavedVisit, signOutDiscarding, signOutQuestion, unlocked } from '../support/wylogowanie.mjs';

// P-WYLOGUJ-PYTANIE (decyzja właściciela 2026-12-23): „Wyloguj się” pyta o niezapisane zmiany,
// a automatyczna blokada po bezczynności nie pyta. Wyłącznie fikcyjne konto i fikcyjna pacjentka.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce', actionTimeout: 20_000 });
test.setTimeout(120_000);

const TYPED = '31.5';
const SAVE = 'Zapisz i wyloguj się', DISCARD = 'Odrzuć zmiany i wyloguj się';

async function typeWeight(page, frame, value = TYPED) {
  await frame.locator('#weight').click({ clickCount: 3 });
  await page.keyboard.type(value);
  await page.keyboard.press('Tab');
  await expect.poll(() => frame.evaluate(() => window.VildaSaveStatusIndicator.getCurrentDecision().state)).toMatch(/dirty|new_patient/);
}
// Gabinet w powłoce: otwarta zapisana wizyta w korekcie.
async function openVisit(page) {
  const frame = await createFictionalAccount(page, { shell: true, pro: true });
  return openSavedVisit(frame);
}
async function savedWeights(page) {
  await signIn(page);
  const frame = new URL(page.url()).pathname === '/app.html' ? await shellFrame(page) : page;
  await frame.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaAuthUI?.isBootReady());
  // Zaraz po zalogowaniu panel potrafi jeszcze zmienić sesję sejfu i odrzucić odczyt; wtedy czytamy ponownie.
  let weights = null;
  await expect.poll(async () => (weights = await frame.evaluate(async () => {
    const people = await window.VildaVault.listPatients();
    const records = await Promise.all(people.map(person => window.VildaVault.getPatient(person.patientId || person.id)));
    return records.map(record => record.snapshots[0].payload.user.weight);
  }).catch(() => null)), { timeout: 15_000 }).not.toBeNull();
  return weights;
}

test('Gabinet: bez zmian nie pyta; „Wróć” i Escape niczego nie zmieniają, „Zapisz i wyloguj się” zapisuje wizytę', async ({ page }) => {
  const { frame } = await openVisit(page);
  await typeWeight(page, frame);
  const question = signOutQuestion(page);
  for (const leave of [() => question.getByRole('button', { name: 'Wróć', exact: true }).click(), () => page.keyboard.press('Escape')]) {
    await clickSignOut(page);
    await expect(question).toHaveAccessibleName('Zapisać zmiany przed wylogowaniem?');
    await expect(question).toHaveAccessibleDescription(/przepadną/);
    await expect(question.getByRole('button', { name: SAVE })).toBeFocused();
    await leave();
    await expect(question).toHaveCount(0);
    expect(await unlocked(page)).toBe(true);
    await expect(frame.locator('#weight')).toHaveValue(TYPED);
    await expect(page.locator('button.chrome-menu-logout:visible').first()).toBeFocused();
  }
  // Pierwszy zapis odrzucony: ten sam przycisk od razu próbuje jeszcze raz, bez nowego pytania.
  await frame.evaluate(() => {
    const vault = window.VildaVault, write = vault.updateSnapshotPayload;
    vault.updateSnapshotPayload = () => { vault.updateSnapshotPayload = write; return Promise.reject(new Error('Fikcyjna odmowa zapisu')); };
  });
  await clickSignOut(page);
  await question.getByRole('button', { name: SAVE }).click();
  await expect(question.getByRole('alert')).toContainText('Nie potwierdzono zapisu danych', { timeout: 15_000 });
  await question.getByRole('button', { name: SAVE }).click();
  await expectSignedOut(page);
  expect(await savedWeights(page)).toEqual([31.5]);
  // Po zalogowaniu nie ma otwartej pracy, więc drugie wylogowanie niczego nie pyta.
  await clickSignOut(page);
  await expectSignedOut(page);
});

// Plan konta potwierdza się dopiero po odpowiedzi usługi, a formularz wraca po odświeżeniu dopiero wtedy.
// Do tej chwili jest pusty. Test przytrzymuje ten moment, żeby kliknięcie zawsze trafiło przed odtworzeniem.
async function holdRestore(page) {
  await page.addInitScript(() => {
    let real = window.useFictionalPlan;
    const held = access => {
      const plan = real(access), state = plan.getDisplayState;
      plan.getDisplayState = () => window.top.e2eRestore ? state() : 'unknown';
      return plan;
    };
    Object.defineProperty(window, 'useFictionalPlan', { configurable: true, get: () => real && held, set: value => { real = value; } });
  });
}
async function reloadHeld(page) {
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaAuthUI?.isBootReady());
  const frame = await shellFrame(page);
  await frame.waitForFunction(() => window.VildaDataImportExport?.isMainSessionRestorePending() && window.VildaAuthUI?.isBootReady());
  await expect(frame.locator('#weight')).toHaveValue('');
  // Znacznik zapisu powstaje z opóźnieniem, więc przy szybkim odświeżeniu nie zna ostatniego wpisu.
  await page.evaluate(() => {
    const key = 'vilda-save-ref-v1', saved = JSON.parse(sessionStorage.getItem(key));
    sessionStorage.setItem(key, JSON.stringify({ ...saved, dirty: false }));
  });
  return frame;
}
async function releaseRestore(page) {
  await page.evaluate(() => {
    window.e2eRestore = true;
    for (const view of [window, ...[...document.querySelectorAll('iframe.app-pane')].map(pane => pane.contentWindow)]) {
      if (view.VildaProAccess) view.useFictionalPlan(view.VildaProAccess).setPlan('pro', '2099-12-31T23:59:59.000Z');
    }
  });
}
test('Wpis i natychmiastowe odświeżenie: „Wyloguj się” przed powrotem formularza czeka na niego i proponuje zapis', async ({ page }) => {
  page.on('dialog', dialog => dialog.accept().catch(() => {}));
  const { frame } = await openVisit(page);
  await holdRestore(page);
  await frame.locator('#weight').click({ clickCount: 3 });
  await page.keyboard.type(TYPED);
  await reloadHeld(page);
  expect(await page.evaluate(() => sessionStorage.getItem('vildaMainSessionV1'))).toContain('31.5');
  await clickSignOut(page);
  const question = signOutQuestion(page);
  await expect(question).toHaveAccessibleName('Nie można jeszcze potwierdzić zapisu');
  expect(await unlocked(page)).toBe(true);
  await releaseRestore(page);
  await expect(question).toHaveAccessibleName('Zapisać zmiany przed wylogowaniem?', { timeout: 30_000 });
  expect(await unlocked(page)).toBe(true);
  await question.getByRole('button', { name: SAVE }).click();
  await expectSignedOut(page);
  expect(await savedWeights(page)).toEqual([31.5]);
});

for (const [name, edited, first] of [['Wpis, natychmiastowe odświeżenie i od razu Terminarz: „Wyloguj się” pyta', true, false],
  ['Wpis, od razu Terminarz i natychmiastowe odświeżenie: „Wyloguj się” pyta', true, true],
  ['Bez zmian, natychmiastowe odświeżenie i od razu Terminarz: „Wyloguj się” nie pyta', false, false]]) test(name, async ({ page }) => {
  page.on('dialog', dialog => dialog.accept().catch(() => {}));
  const { frame } = await openVisit(page);
  if (edited) { await frame.locator('#weight').click({ clickCount: 3 }); await page.keyboard.type(TYPED); }
  if (first) await page.evaluate(() => { window.VildaShell.navigate('terminarz'); });
  await page.reload({ waitUntil: 'load' });
  await page.evaluate(() => window.VildaShell.navigate('terminarz'));
  const calendar = await shellFrame(page, 'Terminarz');
  await calendar.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaAuthUI?.isBootReady());
  if (edited) await signOutDiscarding(page); else await clickSignOut(page);
  await expectSignedOut(page);
});

test('Odświeżenie bez zmian: „Wróć” działa, a gdy formularz wraca bez zmian, okno znika i wylogowuje samo', async ({ page }) => {
  page.on('dialog', dialog => dialog.accept().catch(() => {}));
  await openVisit(page);
  await holdRestore(page);
  await reloadHeld(page);
  await clickSignOut(page);
  const question = signOutQuestion(page);
  await expect(question).toHaveAccessibleName('Nie można jeszcze potwierdzić zapisu');
  await question.getByRole('button', { name: 'Wróć', exact: true }).click();
  await expect(question).toHaveCount(0);
  expect(await unlocked(page)).toBe(true);
  await clickSignOut(page);
  await expect(question).toHaveAccessibleName('Nie można jeszcze potwierdzić zapisu');
  // Od tej chwili żadne inne pytanie nie może się pojawić.
  await page.evaluate(() => new MutationObserver(() => {
    const name = document.querySelector('[data-vilda-sign-out] [role="dialog"]')?.getAttribute('aria-label');
    if (name && name !== 'Nie można jeszcze potwierdzić zapisu') sessionStorage.setItem('__e2eAsked', name);
  }).observe(document.body, { childList: true, subtree: true }));
  await releaseRestore(page);
  await expectSignedOut(page);
  expect(await page.evaluate(() => sessionStorage.getItem('__e2eAsked'))).toBeNull();
  expect(await savedWeights(page)).toEqual([SAVED]);
});

// Plan fikcyjnego konta wraca sam, zaraz po otwarciu konta w danym dokumencie, także w dopiero otwieranym panelu.
async function planReturns(page) {
  await page.addInitScript(() => {
    const plan = setInterval(() => {
      if (!window.VildaProAccess || !window.VildaVault?.isUnlocked?.() || !window.VildaAuthUI?.isBootReady?.()) return;
      clearInterval(plan); window.useFictionalPlan(window.VildaProAccess).setPlan('pro', '2099-12-31T23:59:59.000Z');
    }, 20);
  });
}
// Najwcześniejsza chwila po odświeżeniu: konto jest już otwarte w głównym oknie, a panel z formularzem jeszcze je
// otwiera. Kliknięcie trafia w widoczny, niezasłonięty przycisk. Formularz wraca potem sam, bez przytrzymywania.
// Zwraca tytuły pokazanych okien. Zbiera je test, bo wylogowanie potrafi od razu otworzyć stronę od nowa.
async function signOutRightAfterReload(page, title) {
  const seen = { early: null, asked: [] };
  await page.exposeFunction('e2eNote', note => { if ('early' in note) seen.early = note.early; else seen.asked.push(note.asked); });
  await page.addInitScript(title => {
    if (window.top !== window) return;
    // Znacznik zapisu powstaje z opóźnieniem, więc przy szybkim odświeżeniu nie zna ostatniego wpisu.
    const key = 'vilda-save-ref-v1', saved = JSON.parse(sessionStorage.getItem(key) || 'null');
    if (saved) sessionStorage.setItem(key, JSON.stringify({ ...saved, dirty: false }));
    let clicked = false, last = '';
    setInterval(() => {
      const asked = document.querySelector('[data-vilda-sign-out] [role="dialog"]')?.getAttribute('aria-label');
      if (asked && asked !== last) window.e2eNote({ asked: last = asked });
      if (clicked || !window.VildaVault?.isUnlocked?.()) return;
      const button = [...document.querySelectorAll('button.chrome-menu-logout')].find(node => {
        const box = node.getBoundingClientRect();
        return box.width && node.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2));
      });
      if (!button) return;
      const pane = document.querySelector(`#appPanes iframe.app-pane[title="${title}"]`)?.contentWindow;
      clicked = true;
      window.e2eNote({ early: !(pane?.VildaVault?.isUnlocked?.() && pane.VildaAuthUI?.isBootReady?.() && !pane.VildaDataImportExport?.isMainSessionRestorePending?.()) });
      button.click();
    }, 10);
  }, title);
  await page.reload({ waitUntil: 'commit' });
  await expect.poll(() => seen.early, { message: 'kliknięcie przed powrotem formularza', timeout: 20_000 }).toBe(true);
  return seen.asked;
}
for (const [panel, title, asks] of [['Start', 'Start', 'Zapisać zmiany przed wylogowaniem?'], ['Klirens', 'Kalkulator klirensu', 'Wylogować się bez zapisania zmian?']]) {
  for (const typed of [true, false]) {
    test(`${panel}: „Wyloguj się” zaraz po otwarciu konta, ${typed ? 'wpis tuż przed odświeżeniem nie przepada' : 'bez zmian wylogowuje bez pytania o zapis'}`, async ({ page }) => {
      page.on('dialog', dialog => dialog.accept().catch(() => {}));
      let { frame } = await openVisit(page);
      await planReturns(page);
      if (panel === 'Klirens') {
        await page.evaluate(() => window.VildaShell.navigate('klirens'));
        frame = await shellFrame(page, title);
        await frame.waitForFunction(() => { const now = window.VildaSaveStatusIndicator?.getCurrentDecision(); return now?.ready && now.state === 'saved'; });
      }
      if (typed && panel === 'Klirens') {
        await frame.evaluate(() => window.ClcrUiWorkflow.selectFormula('cg'));
        await frame.getByRole('button', { name: /^Dane pacjenta/ }).click();
      }
      if (typed) { await frame.locator('#weight').click({ clickCount: 3 }); await page.keyboard.type(TYPED); }
      const asked = await signOutRightAfterReload(page, title);
      if (!typed) {
        await expectSignedOut(page);
        expect(asked.filter(name => name !== 'Nie można jeszcze potwierdzić zapisu')).toEqual([]);
        return;
      }
      const question = signOutQuestion(page);
      await expect(question).toHaveAccessibleName(asks, { timeout: 30_000 });
      expect(await unlocked(page)).toBe(true);
      await question.getByRole('button', { name: 'Wróć', exact: true }).click();
      await expect((await shellFrame(page, title)).locator('#weight')).toHaveValue(TYPED);
    });
  }
}

test('Podwójne kliknięcie „Wyloguj się” zostawia pytanie na ekranie', async ({ page }) => {
  const { frame } = await openVisit(page);
  await typeWeight(page, frame);
  const spot = await page.locator('button.chrome-menu-logout:visible').first().boundingBox();
  const question = signOutQuestion(page);
  const click = () => page.mouse.click(spot.x + spot.width / 2, spot.y + spot.height / 2);
  for (let proba = 0; proba < 2; proba += 1) {
    // Drugie kliknięcie w to samo miejsce trafia już w przyciemnione tło okna. Oba wysyłamy bez czekania na siebie: na
    // wolnej maszynie samo czekanie trwało ponad 0,7 s, czyli tyle, po ilu kliknięcie w tło znaczy już „Wróć”.
    // Odstępy 40, 240 i 540 ms sprawdza test jednostkowy na sztucznym zegarze.
    await Promise.all([click(), click()]);
    await page.waitForTimeout(800);
    await expect(question).toBeVisible();
    // Późniejsze kliknięcie obok okna to „Wróć”, tak jak w innych oknach strażnika.
    await click();
    await expect(question).toHaveCount(0);
  }
  expect(await unlocked(page)).toBe(true);
  await expect(frame.locator('#weight')).toHaveValue(TYPED);
});

test('Gabinet: odmowa zapisu zostawia lekarza w karcie z komunikatem, a wylogowanie bez zapisu nadal działa', async ({ page }) => {
  const { frame } = await openVisit(page);
  await typeWeight(page, frame);
  // Korekta zapisanej wizyty idzie przez updateSnapshotPayload, pierwszy zapis przez savePatient.
  await frame.evaluate(() => {
    for (const write of ['updateSnapshotPayload', 'savePatient']) window.VildaVault[write] = () => Promise.reject(new Error('Fikcyjna odmowa zapisu'));
  });
  await clickSignOut(page);
  const question = signOutQuestion(page);
  await question.getByRole('button', { name: SAVE }).click();
  await expect(question.getByRole('alert')).toContainText('Nie potwierdzono zapisu danych', { timeout: 15_000 });
  expect(await unlocked(page)).toBe(true);
  await expect(frame.locator('#weight')).toHaveValue(TYPED);
  await question.getByRole('button', { name: DISCARD }).click();
  await expectSignedOut(page);
  expect(await savedWeights(page)).toEqual([SAVED]);
});

test('Inny panel: pytanie widać nad Terminarzem, a „Zapisz” zapisuje wizytę ze schowanego formularza', async ({ page }) => {
  const { frame } = await openVisit(page);
  await typeWeight(page, frame);
  await page.evaluate(() => window.VildaShell.navigate('terminarz'));
  await shellFrame(page, 'Terminarz');
  await expect.poll(() => page.evaluate(() => window.VildaShell.canSaveMenuVisit())).toBe(true);
  await clickSignOut(page);
  const question = signOutQuestion(page);
  await expect(question.getByRole('button', { name: SAVE })).toBeInViewport();
  // Odmowa zapisu z menu też zostawia lekarza przy oknie; dopiero udany zapis wylogowuje.
  await frame.evaluate(() => {
    const vault = window.VildaVault, write = vault.updateSnapshotPayload;
    vault.updateSnapshotPayload = () => { vault.updateSnapshotPayload = write; return Promise.reject(new Error('Fikcyjna odmowa zapisu')); };
  });
  await question.getByRole('button', { name: SAVE }).click();
  await expect(question.getByRole('alert')).toContainText('Nie potwierdzono zapisu danych', { timeout: 15_000 });
  expect(await unlocked(page)).toBe(true);
  await question.getByRole('button', { name: SAVE }).click();
  await expectSignedOut(page);
  expect(await savedWeights(page)).toEqual([31.5]);
});

test('Panel, którego nie da się odczytać, nie blokuje wylogowania ani nie pomija pytania', async ({ page }) => {
  const { frame } = await openVisit(page);
  await typeWeight(page, frame);
  await frame.evaluate(() => { window.VildaSaveStatusIndicator.getCurrentDecision = () => { throw new Error('Fikcyjna awaria panelu'); }; });
  await page.context().setOffline(true);
  await clickSignOut(page);
  const question = signOutQuestion(page);
  await expect(question).toBeVisible();
  await expect(question.getByRole('button', { name: /^Zapisz/ })).toHaveCount(0);
  await expect(question.getByRole('button', { name: 'Wróć', exact: true })).toBeFocused();
  await page.context().setOffline(false);
  await question.getByRole('button', { name: DISCARD }).click();
  await expectSignedOut(page);
});

test('Blokada po bezczynności nie pyta o niezapisane zmiany', async ({ page }) => {
  const { frame } = await openVisit(page);
  await typeWeight(page, frame);
  const idle = ms => page.evaluate(timeout => {
    const views = [window, ...document.querySelectorAll('iframe.app-pane')].map(item => item.contentWindow || item);
    new MutationObserver(() => { if (document.querySelector('[data-vilda-sign-out]')) sessionStorage.setItem('__e2eAsked', '1'); })
      .observe(document.body, { childList: true });
    views.filter(view => view.VildaVault?.isUnlocked()).forEach(view => { view.VildaVault.DEFAULT_IDLE_LOCK_MS = timeout; view.VildaVault.startIdleTimer(timeout); });
  }, ms);
  await idle(5000);
  await expectSignedOut(page);
  expect(await page.evaluate(() => sessionStorage.getItem('__e2eAsked'))).toBeNull();
  expect(await savedWeights(page)).toEqual([SAVED]);
});

test('Otwarte okno pytania znika, gdy sejf zablokuje bezczynność', async ({ page }) => {
  const { frame } = await openVisit(page);
  await typeWeight(page, frame);
  await clickSignOut(page);
  await expect(signOutQuestion(page)).toBeVisible();
  await page.evaluate(() => [window, ...document.querySelectorAll('iframe.app-pane')].map(item => item.contentWindow || item)
    .filter(view => view.VildaVault?.isUnlocked()).forEach(view => { view.VildaVault.DEFAULT_IDLE_LOCK_MS = 4000; view.VildaVault.startIdleTimer(4000); }));
  await expectSignedOut(page);
  await expect(signOutQuestion(page)).toHaveCount(0);
  expect(await savedWeights(page)).toEqual([SAVED]);
});

test('Okno edycji: wybór z samej listy pyta, a okno otwarte bez zmian nie', async ({ page }) => {
  page.on('dialog', dialog => dialog.accept().catch(() => {}));
  const { frame } = await openVisit(page);
  // „Dane pokwitaniowe” mają same listy, bez pola tekstowego do wpisania.
  await frame.locator('#tannerToggleBtn').click();
  const puberty = frame.locator('#vhomePubertyDialog');
  await puberty.locator('[data-puberty-select-axis="P"]').selectOption('2');
  await clickSignOut(page);
  const question = signOutQuestion(page);
  await expect(question).toHaveAccessibleName('Wylogować się bez zapisania?');
  await expect(question).toContainText('zmiany w otwartym oknie edycji');
  await question.getByRole('button', { name: 'Wróć', exact: true }).click();
  await expect(puberty.locator('[data-puberty-select-axis="P"]')).toHaveValue('2');
  expect(await unlocked(page)).toBe(true);
  await puberty.locator('.vhome-dialog-cancel').click();
  await expect(puberty).toBeHidden();
  // „Dane okołoporodowe” aplikacja wypełnia sama: dni ciąży i źródła norm. To nie jest wpis lekarza.
  await frame.locator('#vhomePerinatalButton').click();
  await expect(frame.locator('#vhomePerinatalDialog [data-home-birth-field="days"]')).toHaveValue('0');
  await clickSignOut(page);
  await expectSignedOut(page);
});

// Aplikacja wypełnia te okna po otwarciu: samo otwarcie nie jest pracą lekarza, a jego zmiana jest.
for (const [name, weight] of [['prawidłowa masa', SAVED], ['nadmiar masy', 52]]) {
  test(`„Zalecenia dietetyczne” (${name}): zmiana PAL pyta, a okno otwarte bez zmian nie`, async ({ page }) => {
    page.on('dialog', dialog => dialog.accept().catch(() => {}));
    const frame = await createFictionalAccount(page, { shell: true, pro: true });
    await openSavedVisit(frame, weight);
    const diet = frame.locator('#vhomeDietDialog'), pal = diet.locator('select[data-home-diet-field="palFactor"]');
    const open = async () => { await frame.locator('#vhomeDietExpand').click(); await expect(pal).not.toHaveValue(''); };
    await open();
    const other = await pal.evaluate(select => Array.from(select.options).find(option => option.value && !option.disabled && option.value !== select.value).value);
    await pal.selectOption(other);
    await expectEditorQuestion(page);
    await expect(pal).toHaveValue(other);
    await diet.locator('.vhome-dialog-close').click();
    await expect(diet).toBeHidden();
    await open();
    await expect(pal).not.toHaveValue(other);
    await clickSignOut(page);
    await expectSignedOut(page);
  });
}

test('„Zaawansowane obliczenia wzrostowe”: usunięte pomiary pytają, a samo przestawienie widoku nie', async ({ page }) => {
  page.on('dialog', dialog => dialog.accept().catch(() => {}));
  const { frame } = await openVisit(page), growth = frame.locator('#vhomeGrowthDialog');
  const remove = growth.getByRole('button', { name: 'Usuń pomiar', exact: true });
  const open = async () => {
    await frame.locator('#vhomeGrowthExpand').click();
    await growth.getByRole('tab', { name: 'Dane i pomiary', exact: true }).click();
    await expect(remove).toHaveCount(2);
  };
  await open();
  // Po usunięciu ostatniego wiersza w oknie nie ma już pola, po którym widać by było zmianę.
  await remove.first().click();
  await remove.first().click();
  await expect(remove).toHaveCount(0);
  await expectEditorQuestion(page);
  await growth.locator('.vhome-dialog-close').click();
  await expect(growth).toBeHidden();
  await open();
  await growth.locator('[data-growth-history-label-layout]').selectOption('inline');
  await clickSignOut(page);
  await expectSignedOut(page);
});

test('Terminarz, „Dodaj termin”: wpis pyta, a okno otwarte bez zmian nie', async ({ page }) => {
  page.on('dialog', dialog => dialog.accept().catch(() => {}));
  await openVisit(page);
  await page.evaluate(() => window.VildaShell.navigate('terminarz'));
  const panel = await shellFrame(page, 'Terminarz'), editor = panel.locator('#tzNewTermOverlay');
  await panel.locator('#tzAddBtn').click();
  await editor.locator('#tzNtTitle').fill('Termin fikcyjny');
  await expectEditorQuestion(page);
  await expect(editor.locator('#tzNtTitle')).toHaveValue('Termin fikcyjny');
  await editor.locator('#tzNtCancel:visible,#tzNtCancelTop:visible').first().click();
  await expect(editor).toBeHidden();
  await panel.locator('#tzAddBtn').click();
  await expect(editor.locator('#tzNtTitle')).toHaveValue('Wizyta kontrolna');
  await clickSignOut(page);
  await expectSignedOut(page);
});

test('Notatka pacjenta: poprawiona zapisana notatka pyta, a otwarta bez zmian nie', async ({ page }) => {
  page.on('dialog', dialog => dialog.accept().catch(() => {}));
  const { frame, id } = await openVisit(page);
  await frame.evaluate(patientId => window.VildaVault.savePatientNote({ patientId, title: 'Notatka fikcyjna', body: 'Fikcyjna treść', category: 'observation' }), id);
  const editor = frame.locator('.vilda-patient-note-editor-overlay'), text = editor.locator('textarea').first();
  const open = async () => {
    await frame.evaluate(async patientId => {
      const note = (await window.VildaVault.listPatientNotesForPatient(patientId)).find(row => row.title === 'Notatka fikcyjna');
      window.VildaAuthUI.showPatientNoteEditor({ patientId, note });
    }, id);
    await expect(text).toHaveValue('Fikcyjna treść');
  };
  await open();
  await text.fill('Fikcyjna poprawiona treść');
  await expectEditorQuestion(page);
  await expect(text).toHaveValue('Fikcyjna poprawiona treść');
  await editor.getByRole('button', { name: 'Anuluj', exact: true }).click();
  await expect(editor).toHaveCount(0);
  await open();
  await clickSignOut(page);
  await expectSignedOut(page);
});

// „Komputer w pracy” trzyma dane tylko w tej sesji, więc zapis liczy się dopiero po dotarciu do chmury.
test('„Komputer w pracy”: „Zapisz” i od razu „Wyloguj się” — okno czeka na zapis i wysyła go, zanim wyloguje', async ({ page, context }, info) => {
  const worker = utworzAtrapeWorkera({ tryb: 'v37a', eventsEnabled: true, originy: [new URL(info.project.use.baseURL).origin], zegar: () => Date.now(), nieznanaTrasa: 'odpowiedz' });
  await podlaczAtrapeDoKontekstu(context, worker);
  let frame = await createFictionalAccount(page, { shell: true, pro: true });
  await frame.evaluate(async () => {
    localStorage.setItem('vilda-sync-enabled-v1', 'true');
    await window.VildaVault.setStorageMode(window.VildaVault.getCurrentUser().userId, 'cloud-only');
  });
  await clickSignOut(page);
  await expectSignedOut(page);
  await signIn(page);
  frame = await shellFrame(page);
  await readyForPatient(frame);
  expect(await frame.evaluate(() => window.VildaVault.isCloudOnlyMode())).toBe(true);
  await openSavedVisit(frame);
  const cloudWeight = () => shellFrame(page).then(pane => pane.evaluate(async () => {
    await window.VildaSync.syncPull();
    const [person] = await window.VildaVault.listPatients();
    return (await window.VildaVault.getPatient(person.patientId)).snapshots[0].payload.user.weight;
  })).catch(() => null);
  await expect.poll(() => frame.evaluate(() => window.VildaSync.syncPush().then(result => result.action, () => null)), { timeout: 20_000 }).toMatch(/uploaded|up-to-date|merged/);
  await typeWeight(page, frame);
  await frame.evaluate(() => {
    const vault = window.VildaVault, write = vault.updateSnapshotPayload;
    vault.updateSnapshotPayload = async (...args) => { await new Promise(done => { setTimeout(done, 1500); }); return write.apply(vault, args); };
  });
  // Dymek o zapisie zasłania myszy „Wyloguj się”, ale klawiatura i szybka ręka tam trafiają.
  await page.evaluate(() => {
    const seen = selector => [...document.querySelectorAll(selector)].find(node => node.getClientRects().length);
    seen('#saveDataBtnSidebar, .chrome-menu-save').click(); seen('button.chrome-menu-logout').click();
  });
  const question = signOutQuestion(page);
  await expect(question).toHaveAccessibleName('Nie można jeszcze potwierdzić zapisu');
  await expect(question.getByRole('button', { name: SAVE })).toHaveCount(0);
  await expectSignedOut(page);
  await signIn(page);
  await expect.poll(cloudWeight, { timeout: 20_000 }).toBe(31.5);
});

test('Nowy pacjent w Szybkiej ścieżce: „Zapisz nowego i wyloguj się” zakłada kartę przed wylogowaniem', async ({ page }) => {
  const frame = await createFictionalAccount(page, { shell: true, pro: true });
  await openAnonymousForm(frame);
  for (const [field, value] of [['#lastName', 'Fikcyjny'], ['#firstName', 'Nowa'], ['#age', '11'], ['#height', '138']]) await frame.locator(field).fill(value);
  await frame.locator('#sex').selectOption('F').catch(() => {});
  await typeWeight(page, frame);
  await clickSignOut(page);
  const question = signOutQuestion(page);
  await expect(question).toHaveAccessibleName('Zapisać wpisane dane przed wylogowaniem?');
  await question.getByRole('button', { name: 'Zapisz nowego i wyloguj się' }).click();
  await expectSignedOut(page);
  expect(await savedWeights(page)).toEqual([31.5]);
});

test('Klirens: niezapisane obliczenie jest nazwane, a po wyborze nie ma drugiego pytania przeglądarki', async ({ page }) => {
  const native = [];
  page.on('dialog', dialog => { native.push(dialog.type()); dialog.accept().catch(() => {}); });
  await openVisit(page);
  await page.evaluate(() => window.VildaShell.navigate('klirens'));
  const klirens = await shellFrame(page, 'Kalkulator klirensu');
  await klirens.waitForFunction(() => window.ClcrUiWorkflow?.selectFormula);
  await klirens.evaluate(() => window.ClcrUiWorkflow.selectFormula('ckid_u25'));
  await klirens.locator('#Scr').fill('0.6');
  await expect.poll(() => klirens.evaluate(() => window.ClcrVisitSave.hasUnsavedMeasurement())).toBe(true);
  await clickSignOut(page);
  const question = signOutQuestion(page);
  await expect(question).toContainText('obliczenie Klirensu');
  // Start po chwili uznaje obliczenie także za zmianę pacjentki i wtedy okno nazywa jedno i drugie.
  await question.getByRole('button', { name: /^(?:Wyloguj się bez zapisu|Odrzuć zmiany i wyloguj się)$/ }).click();
  await expectSignedOut(page);
  expect(native).toEqual([]);
});

test('Strona Start poza powłoką (konto Free) pyta tak samo', async ({ page }) => {
  await createFictionalAccount(page, { shell: false, pro: false });
  await readyForPatient(page);
  await loadPatient(page, await addPatient(page), 'restore');
  await typeWeight(page, page);
  await clickSignOut(page);
  await signOutQuestion(page).getByRole('button', { name: SAVE }).click();
  await expectSignedOut(page);
  expect(await savedWeights(page)).toEqual([31.5]);
});

test('Strona bez okna pytania i bez internetu: o niezapisane zmiany pyta przeglądarka', async ({ page }) => {
  const native = []; let answer = false;
  page.on('dialog', dialog => {
    if (dialog.type() !== 'confirm') { dialog.accept().catch(() => {}); return; }
    native.push(dialog.message()); (answer ? dialog.accept() : dialog.dismiss()).catch(() => {});
  });
  await createFictionalAccount(page, { shell: false, pro: true });
  await readyForPatient(page);
  await loadPatient(page, await addPatient(page), 'restore');
  await typeWeight(page, page);
  await page.goto('/steroidy.html', { waitUntil: 'load' });
  await page.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaAuthUI?.isBootReady());
  await page.route(/vilda_unsaved_guard\.js/, route => route.abort());
  await clickSignOut(page);
  await expect.poll(() => native.length).toBe(1);
  expect(native[0]).toContain('Niezapisane dane przepadną.');
  expect(await unlocked(page)).toBe(true);
  answer = true;
  await clickSignOut(page);
  await expect.poll(() => page.evaluate(() => window.VildaVault?.isUnlocked()).catch(() => null)).toBe(false);
  expect(native).toHaveLength(2);
});
