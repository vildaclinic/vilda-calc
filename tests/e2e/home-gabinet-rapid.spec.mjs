import { expect, test } from '@playwright/test';
import { prepareGabinet, choosePatient } from '../support/gabinet-patient-fixture.mjs';
import { fictionalPatient, readyForPatient, shellFrame } from '../support/centile-live-fixture.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';

test.use({ serviceWorkers: 'block', reducedMotion: 'reduce', actionTimeout: 15_000 });
test.setTimeout(180_000);

const launch = frame => frame.locator('#vhomeGabinetStart');
const button = (frame, name) => frame.getByRole('button', { name, exact: true });

async function fillPatient(frame, first, last, age, months, sex, weight, height) {
  for (const [id, value] of Object.entries({ firstName: first, lastName: last, age, ageMonths: months, weight, height })) {
    await frame.locator('#' + id).fill(value);
  }
  await frame.locator('#sex').selectOption(sex);
}

function listPatients(frame) {
  return frame.evaluate(async () => (await window.VildaVault.listPatients())
    .map(({ patientId, header }) => ({ id: patientId, first: header.firstName, last: header.lastName })));
}

async function visitsOf(frame, id) {
  return frame.evaluate(async patientId => (await window.VildaVault.getPatientVisits(patientId)).map(row => ({
    visit: row.visitId, owner: row.payload.visit.patientId, first: row.payload.user.firstName,
    last: row.payload.user.lastName, sex: row.payload.user.sex || null, dob: row.payload.user.dobISO || null,
    age: Number(row.payload.user.age), months: Number(row.payload.user.ageMonths),
    mass: Number(row.payload.user.weight), height: Number(row.payload.user.height),
    mother: Number(row.payload.advanced?.motherHeight) || null,
  })), id);
}

test('the four equal launcher tiles open an isolated calculator for adults and children', async ({ page }) => {
  const { frame } = await prepareGabinet(page);
  const home = launch(frame);
  const before = await listPatients(frame);
  const tiles = home.locator('[data-entry]');
  await expect(tiles).toHaveCount(4);
  const bounds = await tiles.evaluateAll(items => items.map(el => {
    const { x, y, width, height } = el.getBoundingClientRect();
    return { x, y, width, height };
  }));
  expect(bounds[0].x).toBeCloseTo(bounds[2].x, 0);
  expect(bounds[1].x).toBeCloseTo(bounds[3].x, 0);
  expect(bounds[1].y).toBeCloseTo(bounds[0].y, 0);
  expect(bounds[2].y).toBeGreaterThan(bounds[0].y);
  expect(bounds[0].width).toBeCloseTo(bounds[1].width, 0);
  expect(bounds[0].height).toBeCloseTo(bounds[3].height, 0);

  await home.locator('[data-entry="quick"]').click();
  const quick = frame.getByRole('dialog', { name: 'Szybkie obliczenie' });
  await quick.locator('[name="years"]').fill('11');
  await quick.locator('[name="sex"]').selectOption('F');
  await quick.locator('[name="mass"]').fill('35');
  await quick.locator('[name="height"]').fill('146');
  for (const reference of ['Palczewska', 'OLAF']) {
    await quick.locator('[name="reference"]').selectOption(reference);
    await button(quick, 'Oblicz').click();
    await expect(quick.locator('dd strong')).toHaveCount(2);
    await expect(quick.locator('dd').first()).toContainText(/centyl/i);
  }
  await quick.locator('[name="years"]').fill('40');
  await quick.locator('[name="mass"]').fill('65');
  await quick.locator('[name="height"]').fill('172');
  await button(quick, 'Oblicz').click();
  await expect(quick.locator('dl')).toContainText('BMI');
  await expect(quick.locator('dl')).toContainText(/22,0/);
  await quick.getByRole('button', { name: 'Zamknij', exact: true }).last().click();
  await expect(home.locator('[data-entry="quick"]')).toBeFocused();

  expect(await listPatients(frame)).toEqual(before);
});

test('cztery kafle Startu mieszczą się na laptopie, a po powrocie z tabletu ekran znów się nie przewija', { tag: '@gabinet-webkit' }, async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1366, height: 650 });
  const { frame } = await prepareGabinet(page);
  const home = launch(frame);
  const tiles = home.locator('[data-entry]');
  const shellHeader = page.locator('body > header');
  const footer = frame.locator('footer.site-footer');
  const footerTop = footer.locator('[data-vilda-footer-scroll-top]');
  const scrollOffset = owner => owner.evaluate(() => document.scrollingElement.scrollTop);
  const frameOverflow = () => frame.evaluate(() => document.scrollingElement.scrollHeight - document.scrollingElement.clientHeight);
  async function wheelOver(element) {
    await element.hover();
    await page.mouse.wheel(0, 800);
    await page.evaluate(() => new Promise(resolve => { requestAnimationFrame(() => requestAnimationFrame(resolve)); }));
  }
  async function expectDesktop() {
    await expect(tiles).toHaveCount(4);
    await expect.poll(frameOverflow, { message: 'Cały Start mieści się w ramce bez przewijania' }).toBeLessThanOrEqual(1);
    await expect(home.getByRole('heading', { name: 'Rozpocznij pracę' })).toBeInViewport({ ratio: 1 });
    await expect(home.locator('.vgs-launch time')).toBeInViewport({ ratio: 1 });
    for (const tile of await tiles.all()) {
      await expect(tile).toBeInViewport({ ratio: 1 });
      await expect(tile.locator('.vgs-launch-detail')).toBeInViewport({ ratio: 1 });
    }
    const information = footer.getByRole('navigation', { name: 'Informacje' });
    for (const name of ['O aplikacji', 'Kontakt', 'Polityka prywatności', 'Regulamin']) {
      await expect(information.getByRole('link', { name, exact: true })).toBeInViewport({ ratio: 1 });
    }
    const quickTile = button(home, 'Szybkie obliczenie');
    const beforeWheel = await quickTile.boundingBox();
    await wheelOver(quickTile);
    await wheelOver(shellHeader);
    expect(await Promise.all([scrollOffset(page), scrollOffset(frame)])).toEqual([0, 0]);
    expect(await quickTile.boundingBox()).toEqual(beforeWheel);
    await expect(page.locator('#appShellScrollTop')).toBeHidden();
    await expect(frame.locator('#scrollTopBtn')).toBeHidden();
    await expect(footerTop).toBeAttached();
    await expect(footerTop).toBeHidden();
  }

  await expectDesktop();
  await testInfo.attach('Start na laptopie – 1366 × 650', { body: await page.screenshot(), contentType: 'image/png' });

  await page.setViewportSize({ width: 991, height: 500 });
  await expect.poll(frameOverflow, { message: 'Po zmianie na tablet treść jest dłuższa od ramki' }).toBeGreaterThan(1);
  const office = button(home, 'Gabinet');
  await office.focus();
  const tabletOffset = await scrollOffset(frame);
  await office.press('PageDown');
  await expect.poll(() => scrollOffset(frame), { message: 'Na tablecie można przewinąć treść Startu' }).toBeGreaterThan(tabletOffset);
  expect(await scrollOffset(page)).toBe(0);
  await expect(page.locator('#appShellScrollTop')).toBeHidden();
  await expect(footerTop).toBeHidden();
  await page.setViewportSize({ width: 992, height: 650 });
  await expectDesktop();

  await button(home, 'Szybkie obliczenie').click();
  const quick = frame.getByRole('dialog', { name: 'Szybkie obliczenie' });
  await expect(quick).toBeVisible();
  await button(quick.locator('.vgs-dialog-footer'), 'Zamknij').click();
  await button(home, 'Nowy pacjent').click();
  const form = frame.getByRole('form', { name: 'Formularz dodawania pacjenta' });
  await expect(form).toBeVisible();
  await button(form, 'Anuluj').click();
  await button(home, 'Szybka ścieżka').click();
  await expect(frame.locator('#gbRapidTitle')).toBeVisible();
  await button(frame.locator('#gbEntryHeader'), 'Start').click();
  await office.click();
  await expect(home.getByRole('searchbox')).toBeVisible();
});

test.describe('Szybkie obliczenie na telefonie', () => {
  test.use({ viewport: { width: 375, height: 568 }, isMobile: true, hasTouch: true });

  test('formularz zostawia 12 px nad dockiem, a dolne przyciski liczą i zamykają', { tag: '@gabinet-webkit' }, async ({ page }, testInfo) => {
    const { frame } = await prepareGabinet(page);
    const dock = page.locator('#mobileBottomDock');
    const entry = launch(frame).locator('[data-entry="quick"]');
    await entry.tap();
    const quick = frame.getByRole('dialog', { name: 'Szybkie obliczenie' });
    await expect(quick).toBeVisible();
    await expect(dock).toBeInViewport();
    // boundingBox mierzy także dialog w ramce względem głównego widoku app.html.
    const [dialogBox, dockBox] = await Promise.all([quick.boundingBox(), dock.boundingBox()]);
    expect(dockBox.y - (dialogBox.y + dialogBox.height)).toBeGreaterThanOrEqual(12);
    await testInfo.attach('Szybkie obliczenie nad dockiem – 375 × 568', {
      body: await page.screenshot(), contentType: 'image/png',
    });

    await quick.getByLabel('Wiek w latach').fill('12');
    await expect(quick.getByLabel('Siatka referencyjna')).toBeVisible();
    const footer = quick.locator('.vgs-dialog-footer');
    await button(footer, 'Zamknij').focus();
    const controls = quick.locator('input:visible, select:visible');
    const fields = await controls.evaluateAll(controls =>
      controls.map(control => ({ name: control.name, fontSize: parseFloat(getComputedStyle(control).fontSize) })));
    expect(fields.map(field => field.name)).toEqual(expect.arrayContaining(['years', 'months', 'sex', 'reference', 'mass', 'height']));
    for (const [index, field] of fields.entries()) {
      const control = controls.nth(index);
      expect(field.fontSize, `Rozmiar tekstu przed wejściem w pole ${field.name}`).toBeGreaterThanOrEqual(16);
      if (index === 0) await control.tap();
      else await page.keyboard.press('Tab');
      await expect(control).toBeFocused();
      const focusedSize = await control.evaluate(node => parseFloat(getComputedStyle(node).fontSize));
      expect(focusedSize, `Rozmiar tekstu przy fokusie w polu ${field.name}`).toBeGreaterThanOrEqual(16);
    }

    await quick.getByLabel('Wiek w latach').fill('40');
    await quick.getByLabel('Płeć').selectOption('F');
    await quick.getByLabel('Masa ciała').fill('65');
    await quick.getByLabel('Wzrost').fill('172');
    await button(footer, 'Oblicz').tap();
    await expect(quick.locator('dl')).toContainText(/BMI.*22,0/);
    await button(footer, 'Zamknij').tap();
    await expect(quick).toBeHidden();
    await expect(entry).toBeFocused();
  });

  test('przy otwartej klawiaturze zmiana pola i przesunięcie visualViewport nie przesuwają formularza', { tag: '@gabinet-webkit' }, async ({ page }) => {
    const { frame } = await prepareGabinet(page);
    const entry = launch(frame).locator('[data-entry="quick"]');
    await entry.tap();
    const dialog = frame.getByRole('dialog', { name: 'Szybkie obliczenie' });
    const footer = dialog.locator('.vgs-dialog-footer');
    await dialog.getByLabel('Płeć').selectOption('F');
    const age = dialog.getByLabel('Wiek w latach');
    await age.tap();
    await expect(age).toBeFocused();
    await age.fill('40');

    // Przeglądarki CI nie otwierają systemowej klawiatury iOS. Zmieniamy tylko
    // visualViewport powłoki; sama ramka, dialog, fokus i przewijanie są rzeczywiste.
    const keyboard = (offsetTop, scale = 1) => page.evaluate(({ offsetTop, scale }) => {
      const viewport = window.visualViewport;
      const width = innerWidth / scale;
      const metrics = { height: 320 / scale, width, offsetLeft: innerWidth - width, offsetTop, scale };
      for (const [key, value] of Object.entries(metrics)) {
        Object.defineProperty(viewport, key, { configurable: true, value });
      }
      viewport.dispatchEvent(new Event('resize'));
      viewport.dispatchEvent(new Event('scroll'));
    }, { offsetTop, scale });
    const geometry = () => dialog.evaluate(element => {
      const viewport = window.parent.visualViewport;
      const origin = window.frameElement.getBoundingClientRect().top - viewport.offsetTop;
      const edges = node => {
        const rect = node.getBoundingClientRect();
        return [Math.round(origin + rect.top), Math.round(origin + rect.bottom)];
      };
      const bounds = [element, element.querySelector('.vgs-dialog-head'), ...element.querySelectorAll('.vgs-dialog-footer button')].map(edges);
      const field = element.getRootNode().activeElement;
      const [top, bottom] = edges(field);
      const [bodyTop, bodyBottom] = edges(element.querySelector('.vgs-dialog-body'));
      return { bounds, onScreen: bounds.every(([a, b]) => a >= 0 && b > a && b <= viewport.height),
        field: field.name, fieldVisible: top >= bodyTop && bottom <= bodyBottom && top >= 0 && bottom <= viewport.height };
    });
    await keyboard(0);
    await expect.poll(geometry).toMatchObject({ onScreen: true, field: 'years', fieldVisible: true });
    const { bounds } = await geometry();
    for (const [name, value] of [['months', '0'], ['mass', '65'], ['height', '172']]) {
      const field = dialog.locator(`[name="${name}"]`);
      await field.tap();
      await expect(field).toBeFocused();
      await field.fill(value);
      if (name === 'mass') await keyboard(24);
      await expect.poll(geometry, { message: `Całe pole ${name} nad klawiaturą, nieruchomy dialog i przyciski` })
        .toEqual({ bounds, onScreen: true, field: name, fieldVisible: true });
    }
    await keyboard(24, 2);
    await expect.poll(async () => (await dialog.boundingBox()).height, { message: 'Dialog mieści się w 160 CSS px przy powiększeniu 2×' })
      .toBeLessThanOrEqual(160);
    await expect(dialog.locator('.vgs-dialog-body')).toHaveCSS('overscroll-behavior-y', 'auto');
    // Przewijamy wyłącznie dialog. Hit-test obu dokumentów używa rzeczywistych
    // współrzędnych; widoczność sprawdzamy także w kontrolowanym wycinku 2×.
    const reveal = async control => {
      await expect(dialog).toHaveCSS('overflow-y', /^(auto|scroll)$/);
      const target = await control.evaluate(node => {
        const modal = node.closest('dialog'), box = modal.getBoundingClientRect();
        const before = node.getBoundingClientRect();
        modal.scrollTop += before.top + before.height / 2 - (box.top + box.height / 2);
        const rect = node.getBoundingClientRect(), frame = window.frameElement.getBoundingClientRect();
        const viewport = window.parent.visualViewport;
        const x = rect.left + rect.width / 2, y = rect.top + rect.height / 2;
        return {
          x: frame.left + x, y: frame.top + y,
          inside: rect.height >= 44 && rect.top >= box.top && rect.bottom <= box.bottom
            && frame.top + rect.top >= viewport.offsetTop && frame.top + rect.bottom <= viewport.offsetTop + viewport.height
            && frame.left + rect.left >= viewport.offsetLeft && frame.left + rect.right <= viewport.offsetLeft + viewport.width,
          hit: node.contains(node.getRootNode().elementFromPoint(x, y))
            && window.parent.document.elementFromPoint(frame.left + x, frame.top + y) === window.frameElement,
        };
      });
      expect(target, 'Cała kontrolka 44 px jest widoczna i odbiera dotyk w środku').toMatchObject({ inside: true, hit: true });
      return target;
    };
    const calculate = button(footer, 'Oblicz');
    await reveal(dialog.getByLabel('Wzrost'));
    await reveal(calculate);
    await keyboard(24);
    await expect.poll(geometry).toEqual({ bounds, onScreen: true, field: 'height', fieldVisible: true });
    await keyboard(48, 2);
    const point = await reveal(calculate);
    await page.touchscreen.tap(point.x, point.y);
    await expect(dialog.locator('dl')).toContainText(/BMI.*22,0/);
    await keyboard(24);
    await button(footer, 'Zamknij').tap();
    await expect(dialog).toBeHidden();
    await expect(entry).toBeFocused();
  });
});

test('returning from rapid intake reuses the already styled launcher', async ({ page }) => {
  const { frame } = await prepareGabinet(page);
  const home = launch(frame);
  const grid = home.locator('.vgs-launch-tiles');
  await expect(grid).toHaveCSS('display', 'grid');
  const stylesheet = await home.locator('link[rel="stylesheet"]').elementHandle();
  const icons = home.locator('.vgs-launch-symbol svg');
  const widths = await icons.evaluateAll(items => items.map(icon => icon.getBoundingClientRect().width));

  await home.locator('[data-entry="rapid"]').click();
  await expect(frame.locator('#gbRapidTitle')).toBeVisible();
  await expect(grid).toHaveCount(0);
  expect(await stylesheet.evaluate(link => link.isConnected && Boolean(link.sheet))).toBe(true);

  await button(frame.locator('#gbEntryHeader'), 'Start').click();
  await expect(grid).toBeVisible();
  expect(await stylesheet.evaluate(link => link.isConnected && Boolean(link.sheet))).toBe(true);
  expect(await icons.evaluateAll(items => items.map(icon => icon.getBoundingClientRect().width))).toEqual(widths);
});

test('registration and rapid intake use the PESEL name suggestion on blur and preserve the clinician choice until a fresh form', async ({ page }) => {
  const { frame } = await prepareGabinet(page);
  const patientsBefore = await listPatients(frame);
  const home = launch(frame);
  const automaticAnna = 'Płeć ustawiona na podstawie imienia „Anna” — sprawdź.';
  const ambiguousAlex = 'Sprawdź płeć: imię „Alex” noszą kobiety i mężczyźni.';
  const manualEwa = 'Sprawdź płeć: imię „Ewa” jest zwykle żeńskie.';
  async function typeAndLeave(field, value) {
    await field.fill(value);
    await field.press('Tab');
  }

  const entry = home.locator('[data-entry="new"]');
  const form = frame.locator('#vhomeGabinetRegistration').getByRole('form', { name: 'Formularz dodawania pacjenta' });
  const first = form.getByLabel('Imię', { exact: true });
  const last = form.getByLabel('Nazwisko', { exact: true });
  const male = form.locator('.gb-registration-choice').getByRole('button', { name: 'Męska', exact: true });
  const female = form.locator('.gb-registration-choice').getByRole('button', { name: 'Żeńska', exact: true });
  const registrationNote = form.locator('#gb-registration-sex-note');

  await entry.click();
  await expect(male).toHaveAttribute('aria-pressed', 'false');
  await expect(female).toHaveAttribute('aria-pressed', 'false');
  await expect(registrationNote).toBeHidden();
  await typeAndLeave(last, 'Nowak');
  await typeAndLeave(first, 'Alex');
  await expect(male).toHaveAttribute('aria-pressed', 'false');
  await expect(female).toHaveAttribute('aria-pressed', 'false');
  await expect(registrationNote).toBeVisible();
  await expect(registrationNote).toHaveText(ambiguousAlex);
  await typeAndLeave(first, 'Anna');
  await expect(female).toHaveAttribute('aria-pressed', 'true');
  await expect(male).toHaveAttribute('aria-pressed', 'false');
  await expect(registrationNote).toBeVisible();
  await expect(registrationNote).toHaveText(automaticAnna);
  await male.click();
  await typeAndLeave(first, 'Ewa');
  await expect(male).toHaveAttribute('aria-pressed', 'true');
  await expect(female).toHaveAttribute('aria-pressed', 'false');
  await expect(registrationNote).toHaveText(manualEwa);
  await form.getByRole('button', { name: 'Anuluj', exact: true }).click();
  await expect(form).toHaveCount(0);

  await entry.click();
  await expect(first).toHaveValue('');
  await expect(last).toHaveValue('');
  await expect(male).toHaveAttribute('aria-pressed', 'false');
  await expect(female).toHaveAttribute('aria-pressed', 'false');
  await expect(registrationNote).toBeHidden();
  await typeAndLeave(first, 'Anna');
  await expect(female).toHaveAttribute('aria-pressed', 'true');
  await expect(registrationNote).toHaveText(automaticAnna);
  await first.fill('Łukasz');
  await male.click();
  await expect(male).toHaveAttribute('aria-pressed', 'true');
  await expect(female).toHaveAttribute('aria-pressed', 'false');
  await expect(registrationNote).toBeHidden();
  await form.getByRole('button', { name: 'Anuluj', exact: true }).click();
  await expect(form).toHaveCount(0);

  await home.locator('[data-entry="rapid"]').click();
  const rapidFirst = frame.locator('#firstName');
  const rapidLast = frame.locator('#lastName');
  const sex = frame.locator('#sex');
  const note = frame.locator('#plecZImieniaNote');
  await expect(sex).toHaveValue('');
  await expect(note).toBeHidden();
  await typeAndLeave(rapidLast, 'Nowak');
  await typeAndLeave(rapidFirst, 'Alex');
  await expect(sex).toHaveValue('');
  await expect(note).toBeVisible();
  await expect(note).toHaveText(ambiguousAlex);
  await typeAndLeave(rapidFirst, 'Anna');
  await expect(sex).toHaveValue('F');
  await expect(note).toBeVisible();
  await expect(note).toHaveText(automaticAnna);
  // Real keyboard input makes this a trusted clinician change, not a restore event.
  await sex.focus();
  await sex.press('m');
  await sex.press('Tab');
  await expect(sex).toHaveValue('M');
  await typeAndLeave(rapidFirst, 'Ewa');
  await expect(sex).toHaveValue('M');
  await expect(note).toHaveText(manualEwa);

  const confirmation = page.waitForEvent('dialog');
  const leave = button(frame.locator('#gbEntryHeader'), 'Start').click();
  const dialog = await confirmation;
  expect(dialog.type()).toBe('confirm');
  expect(dialog.message()).toContain('odrzucić niezapisane dane');
  await dialog.accept();
  await leave;
  await home.locator('[data-entry="rapid"]').click();
  await expect(rapidFirst).toHaveValue('');
  await expect(rapidLast).toHaveValue('');
  await expect(sex).toHaveValue('');
  await expect(note).toBeHidden();
  await typeAndLeave(rapidFirst, 'Anna');
  await expect(sex).toHaveValue('F');
  await expect(note).toHaveText(automaticAnna);
  expect(await listPatients(frame)).toEqual(patientsBefore);
});

test('import dawnego JSON w Szybkiej ścieżce zachowuje datę urodzenia oraz niezależną historię pomiarów', async ({ page }) => {
  const {frame} = await prepareGabinet(page);
  await launch(frame).locator('[data-entry="rapid"]').click();
  const before = await listPatients(frame);
  const imported = fictionalPatient({firstName:'Importowana', sex:'F'});
  imported.advanced.data.measurements = [{ageMonths:84, ageYears:7, height:123.6, weight:23.9,
    boneAgeYears:6.5, arrowEnabled:true, arrowComment:'Pomiar archiwalny', ghSync:false, ghId:null, domIndex:0}];
  await frame.evaluate(payload => new Promise((resolve, reject) => {
    const file = new File([JSON.stringify(payload)], 'fikcyjny-stary-format.json', {type:'application/json'});
    window.VildaDataImportExport.handleFile({target:{files:[file]}}, {
      applyLoadedData:window.applyLoadedData, onLoaded:resolve, onError:reject,
    });
  }), imported);
  page.once('dialog', dialog => dialog.accept());
  await button(frame, 'Odtwórz zapisany stan').click();
  await expect(frame.locator('#height')).toHaveValue(String(imported.user.height));
  await readyForPatient(frame);
  await frame.locator('[data-rapid-save]').click();
  await expect(frame.locator('[data-rapid-receipt]')).toBeVisible();
  const after = await listPatients(frame);
  const created = after.filter(row => !before.some(previous => previous.id === row.id));
  expect(created).toHaveLength(1);
  const {payload} = await frame.evaluate(id => window.VildaVault.getLatestSnapshot(id), created[0].id);
  expect(payload.user).toMatchObject({firstName:'Importowana', dobISO:imported.user.dobISO,
    height:imported.user.height, weight:imported.user.weight, measuredAtISO:imported.user.measuredAtISO});
  expect(payload.advanced.data.measurements).toEqual(imported.advanced.data.measurements);
  expect(payload.visit.patientId).toBe(created[0].id);
  expect(after).toEqual(expect.arrayContaining(before));
});

test('rapid intake stores one visit per save, starts the next patient clean and preserves homonyms across reload', async ({ page }) => {
  const { frame, ids } = await prepareGabinet(page);
  const home = launch(frame);
  const before = await listPatients(frame);
  const unchanged = await visitsOf(frame, ids.a);
  await home.locator('[data-entry="rapid"]').click();
  await fillPatient(frame, 'Alicja', 'Testowa', '10', '6', 'F', '33.5', '140');
  await expect(button(frame.locator('#currentSummaryCard'), 'Generuj siatki')).toBeVisible();
  await frame.locator('[data-growth-open="data"]').click();
  const growth = frame.getByRole('dialog', { name: 'Zaawansowane obliczenia wzrostowe', exact: true });
  await growth.locator('[data-growth-field="advMotherHeight"]').fill('166');
  await button(growth, 'Zastosuj dane').click();
  await expect(growth).toBeHidden();
  expect(await listPatients(frame)).toEqual(before);
  await button(frame, 'Zapisz pacjenta').click();
  const next = button(frame, 'Następny pacjent');
  await expect(next).toBeVisible({ timeout: 15_000 });
  const after = await listPatients(frame);
  expect(after).toHaveLength(before.length + 1);
  const child = after.find(r => r.first === 'Alicja' && r.last === 'Testowa');
  expect(child).toBeDefined();
  const childVisits = await visitsOf(frame, child.id);
  expect(childVisits).toHaveLength(1);
  expect(childVisits[0]).toMatchObject({ visit: expect.any(String), owner: child.id, mass: 33.5,
    height: 140, age: 10, months: 6, sex: 'F', dob: null, mother: 166 });
  await next.click();
  await expect(frame.locator('[data-rapid-receipt]')).toBeHidden();
  await expect(frame.locator('#firstName')).toBeFocused();
  for (const id of ['firstName', 'lastName', 'height', 'weight', 'age', 'sex']) {
    await expect(frame.locator('#' + id)).toHaveValue('');
  }

  await fillPatient(frame, 'Jan', 'Drugi', '47', '', 'M', '92', '180');
  await button(frame, 'Zapisz pacjenta').click();
  await expect(next).toBeVisible({ timeout: 15_000 });
  const current = await listPatients(frame);
  expect(current).toEqual(expect.arrayContaining([expect.objectContaining({ first: 'Jan', last: 'Drugi' })]));
  const adult = current.find(r => r.first === 'Jan' && r.last === 'Drugi');
  expect(adult.id).not.toBe(child.id);
  const adultVisits = await visitsOf(frame, adult.id);
  expect(adultVisits).toHaveLength(1);
  expect(adultVisits[0]).toMatchObject({ owner: adult.id, mass: 92, height: 180, age: 47, sex: 'M', dob: null, mother: null });
  expect(adultVisits[0].visit).not.toBe(childVisits[0].visit);
  expect(await visitsOf(frame, child.id)).toEqual(childVisits);

  await next.click();
  await fillPatient(frame, 'Alicja', 'Testowa', '10', '6', 'F', '34', '141');
  await button(frame, 'Zapisz pacjenta').click();
  const match = frame.getByRole('dialog');
  await expect(match).toBeVisible();
  expect(await visitsOf(frame, child.id)).toEqual(childVisits);
  await match.getByRole('button', { name: /Alicja|Dodaj wizytę/ }).click();
  await expect(next).toBeVisible({ timeout: 15_000 });
  const followups = await visitsOf(frame, child.id);
  expect(followups).toHaveLength(2);
  expect(new Set(followups.map(v => v.visit)).size).toBe(2);
  expect(followups.map(v => v.mass).sort()).toEqual([33.5, 34]);
  expect(await listPatients(frame)).toHaveLength(before.length + 2);
  expect(await visitsOf(frame, ids.a)).toEqual(unchanged);

  await button(frame, 'Otwórz kartę pacjenta').click();
  await expect(frame.locator('#vhomePatientOverview')).toBeVisible({ timeout: 15_000 });
  await expect(frame.locator('#vhomeGabinetHeader')).toContainText('Alicja');
  await page.reload({ waitUntil: 'load' });
  const reloaded = await shellFrame(page);
  await readyForPatient(reloaded);
  await choosePatient(reloaded, 'Alicja');
  expect(await visitsOf(reloaded, child.id)).toEqual(followups);
  expect(await visitsOf(reloaded, adult.id)).toEqual(adultVisits);
});

test('Szybka ścieżka nie łączy pomiaru dziecka z historią dorosłego imiennika bez daty urodzenia', async ({ page }) => {
  const { frame } = await prepareGabinet(page);
  const owner = await frame.evaluate(async () => {
    const vault = window.VildaVault;
    const { patientId } = await vault.savePatient({ name: 'Fikcyjny Aleks',
      user: { firstName: 'Aleks', lastName: 'Fikcyjny', sex: 'M', age: 46, weight: 55, height: 168 } }, { dedup: false });
    const { profile } = await vault.getPatient(patientId);
    const edited = await vault.savePatientProfile({ patientId, expectedRevisionId: profile.revisionId,
      data: { ...profile.data, advanced: { motherHeight: 166 } } });
    return { patientId, revisionId: edited.revisionId };
  });
  const before = await visitsOf(frame, owner.patientId);
  await launch(frame).locator('[data-entry="rapid"]').click();
  await fillPatient(frame, 'Aleks', 'Fikcyjny', '5', '0', 'M', '17', '105');
  await button(frame, 'Zapisz pacjenta').click();
  const dialog = frame.locator('#gbRapidMatches');
  // The random short ID on the child's button can also contain "46".
  const adult = dialog.getByRole('button', { name: /^Fikcyjny Aleks\s+46 lat\b/ });
  const young = dialog.getByRole('button', { name: /^Fikcyjny Aleks\s+5 lat\b/ });
  await adult.click();
  await expect(dialog).toContainText('Wiek nie zgadza się z historią pomiarów.');
  await expect(adult).toBeDisabled();
  await expect(frame.locator('#age')).toHaveValue('5');
  await expect(frame.locator('#weight')).toHaveValue('17');
  expect(await visitsOf(frame, owner.patientId)).toEqual(before);
  await button(dialog, 'Utwórz osobną kartotekę').click();
  const next = button(frame, 'Następny pacjent');
  await expect(next).toBeVisible({ timeout: 15_000 });
  const child = (await listPatients(frame)).find(row => row.first === 'Aleks' && row.id !== owner.patientId);
  const childVisits = await visitsOf(frame, child.id);
  expect(childVisits).toEqual([expect.objectContaining({ age: 5, mass: 17, height: 105, owner: child.id, mother: null })]);
  expect(await visitsOf(frame, owner.patientId)).toEqual(before);
  // The same chooser still permits a compatible adult visit. An edited profile
  // and a new snapshot are committed together through the IndexedDB adapter.
  await next.click();
  await fillPatient(frame, 'Aleks', 'Fikcyjny', '', '', 'M', '56', '168');
  const year = await frame.evaluate(() => new Date().getFullYear() - 46);
  await frame.locator('#dobInput').fill('01-01-' + year);
  await frame.locator('#dobInput').press('Tab');
  await button(frame, 'Zapisz pacjenta').click();
  await expect(young).toBeVisible();
  await expect(adult).toHaveCount(1);
  await adult.click();
  await expect(next).toBeVisible({ timeout: 15_000 });
  const profile = await frame.evaluate(async id => (await window.VildaVault.getPatient(id)).profile, owner.patientId);
  expect(profile.revisionId).not.toBe(owner.revisionId);
  expect(profile.data.user.dobISO).toBe(year + '-01-01');
  expect(await visitsOf(frame, owner.patientId)).toHaveLength(2);
  expect(await visitsOf(frame, child.id)).toEqual(childVisits);
});

test('Szybka ścieżka: data urodzenia obok płci wylicza wiek, trafia do kartoteki i rozróżnia osoby o tym samym nazwisku', async ({ page }) => {
  const { frame } = await prepareGabinet(page);
  const home = launch(frame);
  const before = await listPatients(frame);
  const dob = frame.locator('#dobInput'), sex = frame.locator('#sex');
  const age = frame.locator('#age'), months = frame.locator('#ageMonths');
  await home.locator('[data-entry="rapid"]').click();
  await expect(frame.locator('.main-content')).toHaveAttribute('data-vhome-screen', 'rapid');

  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(frame.getByLabel('Data urodzenia')).toBeVisible();
    const [birthBox, sexBox] = await Promise.all([dob.boundingBox(), sex.boundingBox()]);
    expect(Math.abs(birthBox.y - sexBox.y), `Data urodzenia i płeć w jednym wierszu przy ${width} px`).toBeLessThanOrEqual(1);
    expect(birthBox.x + birthBox.width).toBeLessThanOrEqual(sexBox.x);
    expect(await frame.evaluate(() => document.scrollingElement.scrollWidth <= innerWidth)).toBe(true);
  }
  await page.setViewportSize({ width: 1440, height: 1000 });

  // An unreadable date blocks the save instead of being dropped next to a typed age.
  await fillPatient(frame, 'Daria', 'Datowa', '', '', 'F', '31', '138');
  await dob.fill('31-02-2016');
  await expect(frame.locator('#dobError')).toHaveText('Taki dzień nie istnieje w kalendarzu.');
  await age.fill('9');
  await button(frame, 'Zapisz pacjenta').click();
  await expect(dob).toBeFocused();
  expect(await dob.evaluate(input => input.validationMessage)).toBe('Taki dzień nie istnieje w kalendarzu.');
  expect(await listPatients(frame)).toEqual(before);

  await dob.fill('15032016');
  await dob.press('Tab');
  await expect(dob).toHaveValue('15-03-2016');
  const expected = await frame.evaluate(() => window.VildaDobAge.ageFromDobISO('2016-03-15'));
  await expect(age).toHaveValue(String(expected.years));
  await expect(months).toHaveValue(String(expected.ageMonths));
  expect(await age.evaluate(input => input.readOnly)).toBe(true);
  await expect(frame.locator('#dobClear')).toBeVisible();
  await button(frame, 'Zapisz pacjenta').click();
  const next = button(frame, 'Następny pacjent');
  await expect(next).toBeVisible({ timeout: 15_000 });
  const created = (await listPatients(frame)).filter(row => !before.some(previous => previous.id === row.id));
  expect(created).toHaveLength(1);
  const saved = await visitsOf(frame, created[0].id);
  expect(saved).toEqual([expect.objectContaining({ dob: '2016-03-15', age: expected.years, months: expected.ageMonths,
    sex: 'F', mass: 31, height: 138 })]);
  expect(await frame.evaluate(async id => (await window.VildaVault.listPatientDirectory())
    .find(row => row.patientId === id).header.dobISO, created[0].id)).toBe('2016-03-15');

  await next.click();
  await expect(dob).toHaveValue('');
  for (const id of ['dobInput', 'age', 'ageMonths']) {
    expect(await frame.locator('#' + id).evaluate(input => input.readOnly), id).toBe(false);
  }

  // Pełna data urodzenia rozróżnia imienników również przy takim samym wieku w latach.
  await fillPatient(frame, 'Daria', 'Datowa', '', '', 'F', '32', '139');
  await dob.fill('16-03-2016');
  await button(frame, 'Zapisz pacjenta').click();
  const match = frame.locator('#gbRapidMatches');
  await expect(match).toBeVisible();
  await expect(match).toContainText('ur. 15.03.2016');
  await expect(match).toContainText('Wpisana data urodzenia 16.03.2016');
  const firstCard = match.getByRole('button', { name: /Daria.*15\.03\.2016/ });
  await expect(firstCard).toBeDisabled();
  await match.getByRole('button', { name: 'Anuluj' }).click();
  await expect(dob).toHaveValue('16-03-2016');
  expect(await visitsOf(frame, created[0].id)).toEqual(saved);
  await button(frame, 'Zapisz pacjenta').click();
  await expect(firstCard).toBeDisabled();
  await match.getByRole('button', { name: 'Utwórz osobną kartotekę' }).click();
  await expect(next).toBeVisible({ timeout: 15_000 });
  const other = (await listPatients(frame)).filter(row => row.id !== created[0].id && !before.some(previous => previous.id === row.id));
  expect(other).toHaveLength(1);
  const otherVisits = await visitsOf(frame, other[0].id);
  expect(otherVisits).toEqual([expect.objectContaining({dob:'2016-03-16', mass:32, height:139})]);
  expect(await visitsOf(frame, created[0].id)).toEqual(saved);

  // Gdy jedna data jest zgodna, można wybrać tylko tę z dwóch kartotek.
  await next.click();
  await fillPatient(frame, 'Daria', 'Datowa', '', '', 'F', '33', '140');
  await dob.fill('15-03-2016');
  await button(frame, 'Zapisz pacjenta').click();
  await expect(match.getByRole('button', {name:/Daria.*16\.03\.2016/})).toBeDisabled();
  await expect(firstCard).toBeEnabled();
  await firstCard.click();
  await expect(next).toBeVisible({ timeout: 15_000 });
  const followups = await visitsOf(frame, created[0].id);
  expect(followups).toHaveLength(2);
  expect(followups.map(visit => visit.dob)).toEqual(['2016-03-15', '2016-03-15']);
  expect(followups.map(visit => visit.mass).sort()).toEqual([31, 33]);
  expect(await visitsOf(frame, other[0].id)).toEqual(otherVisits);
  expect(await listPatients(frame)).toHaveLength(before.length + 2);
});

test('Szybka ścieżka: „Podsumowanie wyników” kopiuje wyniki, „Zapisz pacjenta” zmienia status z „Nowy pacjent” na „Zapisano”, a pokwitowanie kopiuje to samo podsumowanie', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true,
      value: { writeText: text => { window.__schowek = text; return Promise.resolve(); } } });
  });
  const { frame } = await prepareGabinet(page);
  const labels = () => page.locator('[data-menu-save-status] [data-menu-save-label]')
    .evaluateAll(nodes => nodes.map(node => node.textContent));
  const state = () => frame.evaluate(() => window.VildaSaveStatusIndicator.getState());
  await launch(frame).locator('[data-entry="rapid"]').click();
  await expect(frame.locator('.main-content')).toHaveAttribute('data-vhome-screen', 'rapid');
  const copy = frame.locator('#metabolicSummaryBtn'), save = button(frame, 'Zapisz pacjenta');
  // Without a sex there are no sex-specific results to copy and no empty action row.
  await expect(frame.locator('#sex')).toHaveValue('');
  await expect(frame.locator('#userSection .vhome-form-actions')).toBeHidden();

  // Clearing the form for a new intake briefly quarantines status edits.
  await frame.waitForFunction(() => Date.now() > Number(window.__vildaPersistClearUntil || 0));
  await fillPatient(frame, 'Klara', 'Kopiowana', '', '', 'F', '34', '141');
  await frame.locator('#dobInput').fill('15-03-2016');
  await frame.locator('#dobInput').press('Tab');
  await expect(copy).toBeVisible();
  await expect(copy).toContainText('Podsumowanie wyników');
  await expect(frame.locator('#clearAllDataBtn')).toBeHidden();
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    const [copyBox, saveBox] = await Promise.all([copy.boundingBox(), save.boundingBox()]);
    expect(Math.abs(copyBox.width - saveBox.width), `podsumowanie na całą szerokość formularza przy ${width} px`).toBeLessThanOrEqual(1);
    expect(copyBox.y + copyBox.height).toBeLessThanOrEqual(saveBox.y);
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
  await expect.poll(state).toBe('new_patient');
  await expect.poll(labels).toContain('Nowy pacjent');
  await expect(copy).toBeEnabled();
  await frame.evaluate(() => { window.__schowek = ''; });
  await copy.click();
  await frame.waitForFunction(() => typeof window.__schowek === 'string' && window.__schowek.includes('BMI'));
  const copiedBeforeSave = await frame.evaluate(() => window.__schowek);
  expect(await listPatients(frame)).toEqual(expect.not.arrayContaining([expect.objectContaining({ first: 'Klara' })]));

  await save.click();
  const next = button(frame, 'Następny pacjent');
  await expect(next).toBeVisible({ timeout: 15_000 });
  // Decyzja właściciela z 2026-12-02: po zapisie formularz z „Podsumowaniem wyników” znika,
  // więc pokwitowanie ma własny przycisk, który kopiuje ten sam tekst.
  await expect(copy).toBeHidden();
  const receiptCopy = frame.locator('[data-rapid-receipt]').getByRole('button', { name: 'Skopiuj podsumowanie wyników', exact: true });
  await expect(receiptCopy).toBeVisible();
  await frame.evaluate(() => { window.__schowek = ''; });
  await receiptCopy.click();
  await frame.waitForFunction(() => typeof window.__schowek === 'string' && window.__schowek.includes('BMI'));
  expect(await frame.evaluate(() => window.__schowek)).toBe(copiedBeforeSave);
  await expect.poll(state).toBe('saved');
  await expect.poll(async () => (await labels()).every(label => label.startsWith('Zapisano'))).toBe(true);
  expect(await frame.evaluate(() => window.VildaSaveStatusIndicator.getSavedVisitPresentation()))
    .toMatchObject({ draft: false, hasRecord: true });
  expect(await frame.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBeNull();

  await next.click();
  await expect(frame.locator('#firstName')).toHaveValue('');
  await expect.poll(state).toBe('hidden');
  await expect.poll(labels).not.toContain('Zapisano');
});

test('an explicitly unspecified sex stays unknown when the clinician opens a legacy clinical tool', async ({ page }) => {
  test.setTimeout(300_000);
  const { frame } = await prepareGabinet(page);
  await launch(frame).locator('[data-entry="rapid"]').click();
  await fillPatient(frame, 'Alicja', 'Kontrolna', '11', '4', '', '31.5', '140');
  await button(frame, 'Zapisz pacjenta').click();
  await button(frame, 'Otwórz kartę pacjenta').click();
  await expect(frame.locator('#vhomePatientOverview')).toBeVisible();
  const id = await frame.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'));
  const assertStart = async () => {
    await expect(page).toHaveURL(/app\.html[^#]*#\/start$/, { timeout: 45_000 });
    await expect(page.locator('iframe.app-pane[title="Start"]')).toBeVisible({ timeout: 45_000 });
  };
  await (await visibleChromeMenu(page)).locator('a[href="docpro.html"]').click();
  await assertStart();
  await page.evaluate(() => window.VildaShell.navigate('klirens'));
  await assertStart();
  await page.evaluate(() => { window.location.hash = '/docpro'; });
  await assertStart();
  const visits = await visitsOf(frame, id);
  expect(visits).toHaveLength(1);
  expect(visits[0].sex).toBeNull();
  await page.goto('/app.html?deep=1#/klirens', { waitUntil:'commit' });
  await assertStart();
  await page.goto('/docpro.html', { waitUntil:'commit' }).catch(error => {
    // Engines may report the interrupted document navigation before the redirect.
    if (!/interrupted|aborted/i.test(error.message)) throw error;
  });
  await assertStart();
  const active = page.frameLocator('iframe.app-pane[title="Start"]:visible');
  await expect(active.locator('#calcForm')).toBeAttached();
  await expect(page.locator('iframe.app-pane:is([title="DocPro"], [title="Kalkulator klirensu"]):visible')).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => {
    const saved = window.VildaPersistence?.readMainSession();
    return {
      route: window.VildaShell?.getCurrentRoute(), selected: sessionStorage.getItem('vildaCurrentPatientId'),
      patientId: saved?.visit?.patientId, sex: saved?.user?.sex,
    };
  }), { timeout: 45_000 }).toEqual({ route: 'start', selected: id, patientId: id, sex: '' });
  await expect(active.locator('#currentSummaryCard')).toBeHidden();
});
