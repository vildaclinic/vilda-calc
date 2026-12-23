import { closeChromeMenu, openMenuSaveStatus } from '../support/chrome-menu-fixture.mjs';
import { expect, test } from '@playwright/test';
import { createFictionalVault, loadPatient, shellFrame } from '../support/centile-live-fixture.mjs';

// Wyłącznie fikcyjny sejf i natywny zegar. Zapis bazowy przechodzi przez
// rzeczywisty przycisk, collector i vault; obserwacja nie przelicza formularza.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce',
  // 12 żywych dokumentów sprawia, że pełny DOM snapshot przy każdym odczycie
  // dominuje czas testu. Zachowujemy kroki, sieć, źródła i screenshot przy błędzie.
  trace: { mode: 'retain-on-failure', snapshots: false, screenshots: false, sources: true },
});
test.setTimeout(240_000);

const ROUTES = [
  ['start', 'index.html', 'Start'], ['docpro', 'docpro.html', 'DocPro'],
  ['gh', 'kalkulator-gh.html', 'Dawka GH / IGF-1'],
  ['homa', 'homa-ir.html', 'HOMA-IR'], ['steroidy', 'steroidy.html', 'Steroidy'],
  ['lab', 'przelicznik-jednostek.html', 'Jednostki laboratoryjne'], ['notatki', 'notatki.html', 'Notatnik'],
  ['terminarz', 'terminarz.html', 'Terminarz'], ['ustawienia', 'ustawienia.html', 'Ustawienia'],
  ['edu', 'materialy-edukacyjne.html', 'Materiały edukacyjne'], ['cukrzyca', 'cukrzyca.html', 'Cukrzyca'],
  ['klirens', 'kalkulator-klirens.html', 'Kalkulator klirensu'],
].map(([id, path, title]) => ({ id, path, title }));
const ANCILLARY = ['genotropin-instrukcja.html', 'instrukcja.html', 'kontakt.html',
  'ngenla-instrukcja.html', 'o-aplikacji.html', 'omnitrope-instrukcja.html',
  'polityka-prywatnosci.html', 'przelicznik-doposilkowy-instrukcja.html', 'regulamin.html', 'subskrypcja.html'];

async function settled(owner) {
  await owner.waitForLoadState('load');
  await owner.waitForFunction(() => window.VildaVault?.isUnlocked()
    && (!window.VildaAuthUI?.isBootReady || window.VildaAuthUI.isBootReady())
    && window.VildaSaveStatusIndicator
    && !window.__vildaPersistRestoring && !window.VildaDobAge?.restorePending?.()
    && !window.VildaDataImportExport?.isMainSessionRestorePending?.()
    && window.VildaSaveStatusIndicator.isReadyForSharedReference?.() === true, null, { timeout: 30_000 });
  await owner.waitForFunction(() => !/\/docpro\.html$/u.test(location.pathname)
    || (window.VildaDocproStatePersistence?.isReady?.() === true
      && !window.VildaDocproStatePersistence.isRestoring()), null, { timeout: 30_000 });
  const confirmation = owner.locator('#professionalConfirmBtn');
  if (await confirmation.isVisible()) await confirmation.click();
  await owner.evaluate(() => new Promise(resolve => { requestAnimationFrame(() => requestAnimationFrame(resolve)); }));
}

async function saveThroughUi(page, owner) {
  const previous = await owner.evaluate(() => window.VildaSaveStatusIndicator.getLastSavedAtISO());
  const sidebar = page.locator('#saveDataBtnSidebar');
  if (await sidebar.isVisible()) await sidebar.click();
  else {
    // Drawer kopiuje stan akcji hosta przy otwarciu; odtworzenie właściciela
    // poprzedza osobne odświeżenie tej akcji w powłoce.
    await expect(sidebar).not.toHaveAttribute('disabled');
    await expect(sidebar).not.toHaveAttribute('aria-disabled', 'true');
    await page.locator('[data-vilda-chrome-menu-btn]').click();
    await page.locator('[data-drawer-btn="saveDataBtnSidebar"]').click();
    await expect(page.locator('[data-vilda-chrome-drawer]')).toBeHidden();
  }
  await owner.waitForFunction(before => window.VildaSaveStatusIndicator.getState() === 'saved'
    && window.VildaSaveStatusIndicator.getLastSavedAtISO() !== before, previous, { timeout: 30_000 });
  await settled(owner);
}

async function clinicalState(owner) {
  return owner.evaluate(() => {
    const main = window.VildaPersistence.readMainSession();
    const user = main?.user || {};
    return {
      pid: sessionStorage.getItem('vildaCurrentPatientId'), name: main?.name,
      draftPatientId: main?.visit?.patientId, draftVisitId: main?.visit?.visitId,
      patient: Object.fromEntries(['firstName', 'lastName', 'sex', 'age', 'ageMonths', 'ageWeeks',
        'weight', 'height', 'dobISO', 'measuredAtISO', 'waist', 'hip'].map(key => [key, user[key] ?? null])),
      advanced: main?.advanced?.data?.measurements || [],
      basic: main?.growthBasic?.data?.measurements || [],
      annotations: main?.chartCreator?.growth?.free || null,
    };
  });
}

async function savedSnapshot(owner, id) {
  return owner.evaluate(async pid => {
    const record = await window.VildaVault.getPatient(pid);
    return { count: record.snapshotCount, head: record.snapshots[0] };
  }, id);
}

async function baseline(page, owner, id) {
  await saveThroughUi(page, owner);
  // The vault commit precedes ordinary draft publication. Capture the route
  // baseline only when the live form and published draft match that commit.
  await expect.poll(() => owner.evaluate(() => ({
    ready: window.VildaDataImportExport.getSaveReadiness().ready,
    live: window.VildaSaveStatusIndicator.getCurrentDecision().state,
    published: window.VildaSaveStatusIndicator._computeCanonicalFingerprint()
      === window.VildaSaveStatusIndicator.getReferenceFingerprint(),
  }))).toEqual({ ready: true, live: 'saved', published: true });
  return { id, clinical: await clinicalState(owner), vault: await savedSnapshot(owner, id),
    reference: await owner.evaluate(() => window.VildaSaveStatusIndicator.getReferenceFingerprint()),
    color: await page.locator('#vildaPatientChip').evaluate(async element => {
      // Kolor bazowy pochodzi z końca skończonego przejścia CSS, nie z jego klatki.
      getComputedStyle(element).backgroundColor;
      const finite = element.getAnimations({ subtree: true }).filter(animation =>
        Number.isFinite(animation.effect?.getComputedTiming().endTime));
      await Promise.allSettled(finite.map(animation => animation.finished));
      await new Promise(resolve => { requestAnimationFrame(() => requestAnimationFrame(resolve)); });
      const icon = element.querySelector('.chip-icon'), style = getComputedStyle(icon);
      return { chip: getComputedStyle(element).backgroundColor, icon: style.backgroundImage, text: style.color };
    }) };
}

async function assertSaved(page, owner, expected, where, { popover = false, snapshot = false } = {}) {
  try {
    await expect.poll(() => owner.evaluate(() => ({
      state: window.VildaSaveStatusIndicator?.getState?.(),
      reference: window.VildaSaveStatusIndicator?.getReferenceFingerprint?.(),
      persisted: JSON.parse(sessionStorage.getItem('vilda-save-ref-v1') || 'null')?.fp,
      current: window.VildaSaveStatusIndicator?._computeCanonicalFingerprint?.(),
    })), { message: where, timeout: 15_000 }).toMatchObject({ state: 'saved' });
    const state = await owner.evaluate(() => ({
      reference: window.VildaSaveStatusIndicator.getReferenceFingerprint(),
      persisted: JSON.parse(sessionStorage.getItem('vilda-save-ref-v1') || 'null')?.fp,
      current: window.VildaSaveStatusIndicator._computeCanonicalFingerprint(),
    }));
    expect(state.reference, `${where}: niezmieniona baza prawdziwego zapisu`).toBe(expected.reference);
    expect(state.reference, `${where}: wspólna baza`).toBe(state.persisted);
    expect(state.current, `${where}: brak rzeczywistej edycji`).toBe(state.reference);
    // On a tool route the visible frame can be ready before the shell's
    // clinical owner. Check the visible label independently of that proxy.
    if (owner !== page && where.startsWith('F5:')) {
      const badge = page.locator('aside.sidebar-v2 [data-menu-save-status]');
      await expect(badge).toBeVisible();
      await expect(badge).toHaveAttribute('data-save-state', 'saved');
      await expect(badge).toContainText('Zapisano na urządzeniu');
    }
    await expect.poll(() => page.evaluate(() => window.VildaSaveStatusIndicator?.getState?.()),
      { message: where, timeout: 15_000 }).toBe('saved');
    const chip = page.locator('#vildaPatientChip');
    await expect(chip, where).toHaveClass(/vilda-save-state--saved(?:\s|$)/);
    await expect(chip).toHaveAttribute('title', /Dane pacjenta zapisane/);
    await expect.poll(() => chip.evaluate(element => {
      const icon = element.querySelector('.chip-icon'), style = getComputedStyle(icon);
      return { chip: getComputedStyle(element).backgroundColor, icon: style.backgroundImage, text: style.color };
    }), { message: `${where}: końcowy kolor kapsuły i ikony` }).toEqual(expected.color);
    expect(await clinicalState(owner), `${where}: dane pacjenta`).toEqual(expected.clinical);
    if (snapshot) expect(await savedSnapshot(owner, expected.id), `${where}: zapis sejfu`).toEqual(expected.vault);
    if (popover) {
      await openMenuSaveStatus(page);
      const dialog = page.locator('.vilda-save-popover');
      await expect(dialog).toBeVisible();
      await expect(dialog.locator('.vsp-hero-title')).toHaveText('Zapisano na urządzeniu');
      await expect(dialog).not.toContainText('Brak danych pacjenta');
      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
      await closeChromeMenu(page);
      await page.mouse.move(0, 0);
    }
  } catch (error) {
    const detail = await owner.evaluate(() => ({ path: location.pathname, state: window.__vildaSaveStatusState,
      reference: window.VildaSaveStatusIndicator?.getReferenceFingerprint?.(),
      current: window.VildaSaveStatusIndicator?._computeCanonicalFingerprint?.(),
      ref: sessionStorage.getItem('vilda-save-ref-v1'), main: window.VildaPersistence?.readMainSession?.(),
      clcr: window.VildaPersistence?.readClcrSession?.(), loaded: window.lastLoadedData,
      pid: sessionStorage.getItem('vildaCurrentPatientId'),
    }));
    await test.info().attach(where, { body: JSON.stringify(detail, null, 2), contentType: 'application/json' });
    throw error;
  }
}

async function begin(page, shell) {
  const fixture = await createFictionalVault(page, { shell, pro: false });
  await loadPatient(fixture.frame, fixture.ids.a, 'restore');
  await settled(fixture.frame);
  return { ...fixture, expected: await baseline(page, fixture.frame, fixture.ids.a) };
}

async function activate(page, route) {
  await page.evaluate(id => window.VildaShell.navigate(id), route.id);
  return readyRoute(page, route);
}
async function readyRoute(page, route) {
  await expect(page).toHaveURL(new RegExp(`#/` + route.id + '$'));
  const owner = await shellFrame(page, route.title);
  await expect(page.locator(`iframe.app-pane[title="${route.title}"]`)).toBeVisible();
  await settled(owner);
  return owner;
}

async function clickRoute(page, route, mobile) {
  const drawer = page.locator('[data-vilda-chrome-drawer]');
  if (mobile) await page.locator('[data-vilda-chrome-menu-btn]').click();
  const menu = mobile ? drawer.locator('.chrome-drawer-panel') : page.locator('aside.sidebar-v2 .sidebar-inner');
  if (['gh', 'homa', 'klirens', 'steroidy'].includes(route.id)) {
    const toggle = menu.locator('.chrome-menu-calculators-toggle');
    if (await toggle.getAttribute('aria-expanded') !== 'true') await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(menu.locator('.chrome-menu-calculators-items')).toBeVisible();
  }
  // Ustawienia należą do przypiętej stopki B4, pozostałe trasy do nawigacji.
  await menu.locator(`a[href="${route.path}"]`).click();
  if (mobile) await expect(drawer).toBeHidden();
}

// Cykl Eulera ma każdą skierowaną krawędź raz: 132 przejścia bez dodatkowych
// przejść przygotowujących, które zaciemniałyby rzeczywiste źródło nawigacji.
function directedTour(size) {
  const edges = Array.from({ length: size }, (_, from) => Array.from({ length: size }, (_, to) => to).filter(to => to !== from));
  const stack = [0], result = [];
  while (stack.length) {
    const from = stack.at(-1);
    if (edges[from].length) stack.push(edges[from].shift());
    else result.push(stack.pop());
  }
  return result.reverse();
}

test('powłoka: wszystkie 132 skierowane pary tras zachowują rzeczywisty zapis pacjenta', async ({ page }) => {
  console.info('P-CHIP-TRASY: readiness=public-owner-contract; 132 directed edges');
  const fixture = await begin(page, true);
  expect(await page.evaluate(() => Object.keys(window.VildaShell.routes).sort())).toEqual(ROUTES.map(route => route.id).sort());
  for (const route of ROUTES) {
    console.info(`P-CHIP-TRASY: warm ${route.id}`);
    const owner = await activate(page, route);
    await assertSaved(page, owner, fixture.expected, `warm:${route.id}`);
    console.info(`P-CHIP-TRASY: ready ${route.id}`);
  }
  let owner = await activate(page, ROUTES[0]);
  await assertSaved(page, owner, fixture.expected, 'warm:powrot:start');
  // Faktyczna nowa wartość i zapis tego samego PID muszą dotrzeć do już
  // rozgrzanych sibling SSI, nie tylko podmienić ich klasę na saved.
  await owner.locator('#weight').fill('47');
  await owner.locator('#weight').blur();
  await expect.poll(() => owner.evaluate(() => window.VildaSaveStatusIndicator.getState())).toBe('dirty');
  const expected = await baseline(page, owner, fixture.ids.a);
  expect(expected.clinical).toMatchObject({
    pid: fixture.ids.a, draftPatientId: fixture.ids.a, draftVisitId: expected.vault.head.payload.visit.visitId,
    patient: { weight: 47 },
  });
  expect(expected.clinical.draftVisitId).toBeTruthy();
  const tour = directedTour(ROUTES.length), seen = new Set();
  for (let index = 1; index < tour.length; index++) {
    const from = ROUTES[tour[index - 1]], to = ROUTES[tour[index]], label = `${from.id}→${to.id}`;
    owner = await activate(page, to);
    await assertSaved(page, owner, expected, label, { snapshot: index % 10 === 0 });
    seen.add(label);
    if (index % 10 === 0) console.info(`P-CHIP-TRASY: ${index}/132, ${label}`);
  }
  expect(seen.size).toBe(132);
  expect(await savedSnapshot(owner, expected.id)).toEqual(expected.vault);
});

test('powłoka: odświeżenie Cukrzycy z kartą nie pokazuje braku danych podczas ładowania', async ({ page }) => {
  const fixture = await begin(page, true);
  const route = ROUTES.find(item => item.id === 'cukrzyca');
  await activate(page, route);
  let release;
  const wait = new Promise(resolve => { release = resolve; });
  const intercept = async request => { await wait; await request.continue(); };
  const toolUrl = /\/cukrzyca\.html(?:\?|$)/;
  await page.route(toolUrl, intercept);
  const requested = page.waitForRequest(toolUrl);
  const reload = page.reload({ waitUntil: 'load' });
  try {
    await requested;
    const badge = page.locator('aside.sidebar-v2 [data-menu-save-status]');
    await expect(badge).toBeVisible();
    await expect(badge).toContainText('Wczytywanie…');
    await expect(badge).toHaveAttribute('aria-busy', 'true');
    await expect(badge).toHaveAttribute('aria-disabled', 'true');
  } finally {
    release();
    await reload;
    await page.unroute(toolUrl, intercept);
  }
  const owner = await readyRoute(page, route);
  await settled(owner);
  await assertSaved(page, owner, fixture.expected, 'F5:cukrzyca', { popover: true, snapshot: true });
});

for (const shell of [false, true]) {
  test(`${shell ? 'powłoka 12 tras' : '22 samodzielne dokumenty'}: zimne wejście i F5 każdej strony zachowuje zapis`, async ({ page }) => {
    const fixture = await begin(page, shell);
    const paths = shell ? ROUTES : [...ROUTES, ...ANCILLARY.map(path => ({ id: path, path }))];
    for (const route of paths) {
      await page.goto(shell ? `/app.html#/${route.id}` : `/${route.path}`, { waitUntil: 'load' });
      let owner = shell ? await readyRoute(page, route) : page;
      await settled(owner);
      await assertSaved(page, owner, fixture.expected, `cold:${route.id}`, { popover: true, snapshot: true });
      await page.reload({ waitUntil: 'load' });
      owner = shell ? await readyRoute(page, route) : page;
      await settled(owner);
      await assertSaved(page, owner, fixture.expected, `F5:${route.id}`, { snapshot: true });
    }
  });
}

for (const mobile of [false, true]) {
  test(`${mobile ? 'telefon: drawer i dock' : 'desktop: sidebar'} — prawdziwe kliki, Wstecz i Dalej zachowują pacjenta`, async ({ page }) => {
    await page.setViewportSize(mobile ? { width: 390, height: 844 } : { width: 1440, height: 1000 });
    const fixture = await begin(page, true);
    let owner;
    for (const route of ROUTES.filter(route => route.id !== 'cukrzyca')) {
      await clickRoute(page, route, mobile);
      owner = await readyRoute(page, route);
      await assertSaved(page, owner, fixture.expected, `UI:${route.id}`);
    }
    if (mobile) {
      const dock = await page.locator('#mobileBottomDock a[href]').evaluateAll(links => links.map(link => link.getAttribute('href')));
      expect(dock).toHaveLength(5);
      for (const href of dock) {
        const route = ROUTES.find(item => href.endsWith(`#/${item.id}`));
        await page.locator(`#mobileBottomDock a[href="${href}"]`).click();
        owner = await readyRoute(page, route);
        await assertSaved(page, owner, fixture.expected, `dock:${route.id}`);
      }
    }
    // Po usunięciu powtórzeń kalkulatorów ze stopki Cukrzyca jest dostępna
    // przez Wiedzę. Rzeczywisty link karty materiału nadal obsługuje router hosta.
    const knowledge = ROUTES.find(route => route.id === 'edu');
    await clickRoute(page, knowledge, mobile);
    owner = await readyRoute(page, knowledge);
    await assertSaved(page, owner, fixture.expected, 'Wiedza przed Cukrzycą');
    await owner.locator('.wk-card[href="cukrzyca.html"]').click();
    owner = await readyRoute(page, ROUTES.find(route => route.id === 'cukrzyca'));
    await assertSaved(page, owner, fixture.expected, 'Wiedza:Cukrzyca');
    const current = new URL(page.url()).hash;
    await page.goBack();
    const previous = ROUTES.find(route => `#/${route.id}` === new URL(page.url()).hash);
    owner = await readyRoute(page, previous);
    await assertSaved(page, owner, fixture.expected, 'Wstecz');
    await page.goForward();
    expect(new URL(page.url()).hash).toBe(current);
    const next = ROUTES.find(route => `#/${route.id}` === current);
    owner = await readyRoute(page, next);
    await assertSaved(page, owner, fixture.expected, 'Dalej', { snapshot: true });
  });
}

test('powłoka: Cukrzyca ostrzega przy kolejnym F5 przed załadowaniem Startu i zachowuje szkic po anulowaniu', async ({ page, context, baseURL }) => {
  await context.route(url => /^https?:$/.test(url.protocol) && url.origin !== new URL(baseURL).origin, request => request.abort());
  const { frame, ids, expected } = await begin(page, true);
  const other = await savedSnapshot(frame, ids.b);
  const badge = page.locator('aside.sidebar-v2 [data-menu-save-status]');
  await frame.locator('#height').fill('161');
  await frame.locator('#height').blur();
  await expect(badge).toHaveAttribute('data-save-state', 'dirty');
  await expect.poll(async () => (await clinicalState(frame)).patient.height).toBe(161);
  const draft = await clinicalState(frame);
  expect(draft).toMatchObject({ pid: ids.a, draftPatientId: ids.a, draftVisitId: expected.clinical.draftVisitId });

  const route = ROUTES.find(item => item.id === 'cukrzyca');
  await activate(page, route);
  await expect(badge).toHaveText('Niezapisane zmiany');
  // Bez gotowego formularza w tle tylko Cukrzyca widzi już stan odtworzonego szkicu.
  const forms = /\/(?:index|docpro|kalkulator-klirens)\.html\?embedded=1/;
  let release;
  const wait = new Promise(resolve => { release = resolve; });
  const intercept = async pending => {
    await wait;
    if (!pending.request().failure()) await pending.continue();
  };
  await page.route(forms, intercept);
  try {
    const [first] = await Promise.all([
      page.waitForEvent('dialog', { timeout: 15_000 }).then(async dialog => {
        await dialog.accept();
        return dialog.type();
      }),
      page.waitForRequest(/\/index\.html\?embedded=1/),
      page.reload({ waitUntil: 'commit' }),
    ]);
    expect(first).toBe('beforeunload');
    const owner = await readyRoute(page, route);
    await expect.poll(() => owner.evaluate(() => window.VildaSaveStatusIndicator.getState())).toBe('dirty');
    await expect(badge).toHaveText('Niezapisane zmiany');
    await expect(page.locator('aside.sidebar-v2 [data-menu-patient-name]')).toHaveText('Fikcyjny Antoni');
    // Chromium wymaga gestu użytkownika w nowym dokumencie przed ostrzeżeniem.
    await openMenuSaveStatus(page);
    await expect(page.locator('.vilda-save-popover .vsp-hero-title')).toHaveText('Niezapisane zmiany');
    await page.keyboard.press('Escape');
    await expect(page.locator('.vilda-save-popover')).toBeHidden();
    const [type] = await Promise.all([
      page.waitForEvent('dialog', { timeout: 15_000 }).then(async dialog => {
        await dialog.dismiss();
        return dialog.type();
      }),
      page.evaluate(() => location.reload()),
    ]);
    expect(type).toBe('beforeunload');
    await expect(page).toHaveURL(/#\/cukrzyca$/);
    expect(await clinicalState(owner)).toEqual(draft);
    await expect(badge).toHaveText('Niezapisane zmiany');
  } finally {
    release();
    await page.unrouteAll({ behavior: 'wait' });
  }
  const start = await activate(page, ROUTES[0]);
  await expect(start.locator('#height')).toHaveValue('161');
  await expect(badge).toHaveAttribute('data-save-state', 'dirty');
  expect(await clinicalState(start)).toEqual(draft);
  expect(await savedSnapshot(start, ids.a)).toEqual(expected.vault);
  expect(await savedSnapshot(start, ids.b)).toEqual(other);
  expect(await start.evaluate(() => window.VildaSaveStatusIndicator.getReferenceFingerprint())).toBe(expected.reference);
});
