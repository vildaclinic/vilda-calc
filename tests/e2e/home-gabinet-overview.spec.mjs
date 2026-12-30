import { expect, test } from '@playwright/test';
import { expectReachableFooter } from '../support/header-layout-fixture.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';
import { createFictionalAccount, fictionalPatient, readyForPatient, shellFrame } from '../support/centile-live-fixture.mjs';
import { prepareGabinet as prepare, choosePatient } from '../support/gabinet-patient-fixture.mjs';
import { finishDocProVisit, expectWorkingVisit, openPatientPopover, runCardAction } from '../support/gabinet-visit-navigation.mjs';

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' } });
test.setTimeout(180_000);

async function openHistoryFromHeader(header) {
  await header.getByRole('tab', { name: 'Historia wizyt', exact: true }).click();
}

async function recordTannerGenitalStage(frame, stage) {
  await frame.locator('#tannerToggleBtn').click();
  const assessment = frame.getByRole('dialog', { name: 'Dane pokwitaniowe', exact: true });
  await assessment.locator('[data-puberty-select-axis="G"]').selectOption(String(stage));
  await assessment.getByRole('button', { name: 'Zastosuj dane pokwitaniowe', exact: true }).click();
}

// P-NAGLOWKI-TELEFON-A: on a phone the patient tabs are sticky, not fixed. Playwright's click first
// scrolls its target into view, and a pinned tab lies in the scroll padding, so that scroll would
// move the card to the top; a tap or a mouse click does not (measured: scrollY 120 → 120).
async function clickInPlace(locator) {
  const box = await locator.boundingBox();
  const page = typeof locator.page === 'function' ? locator.page() : null;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
}

async function returnFromHistory(frame, header, name) {
  const tokens = await frame.evaluate(() => window.history.state?.vildaHomeDialogStack?.tokens || []);
  const tab = header.getByRole('tab', { name, exact: true });
  await clickInPlace(tab);
  await expect(frame.locator('#vhomeVisitHistory')).toBeHidden();
  await expect.poll(() => frame.evaluate(previous => {
    const current = window.history.state?.vildaHomeDialogStack?.tokens || [];
    return previous.every(token => !current.includes(token));
  }, tokens)).toBe(true);
  await expect(tab).toBeFocused();
}

async function hitTestPositions(locator) {
  return locator.evaluateAll(nodes => nodes.map(node => {
    const { left, top, right, bottom } = node.getBoundingClientRect();
    const hit = document.elementFromPoint((left + right) / 2, (top + bottom) / 2);
    const target = node.closest('a,button') || node;
    return { left, top, visible: right > left && bottom > top && left >= 0 && top >= 0 &&
      right <= innerWidth && bottom <= innerHeight && target.contains(hit) };
  }));
}

test.describe('touch footer navigation', () => {
  test.use({ hasTouch: true });

});

test.describe('ostatnio przyjęci w Gabinecie', () => {
  test.use({ hasTouch: true });

  test('import zaszyfrowanej karty przywraca pacjenta na liście po ponownym wejściu do Gabinetu', async ({ page }) => {
    const frame = await createFictionalAccount(page,{shell:true,waitForAccountReadyBeforeReload:true});
    const start = frame.locator('#vhomeGabinetStart');
    const rows = start.locator('button.vgs-recent-row span');
    const envelope = await frame.evaluateHandle(async () => {
      const vault = window.VildaVault;
      async function save(firstName,day) {
        const patientId = crypto.randomUUID();
        await vault.savePatient({name:'Fikcyjna ' + firstName,
          user:{firstName,lastName:'Fikcyjna',measuredAtISO:day},
          visit:window.VildaVisitContext.create({patientId,clinicalDateISO:day}),
        },{patientId,dedup:false});
        return patientId;
      }
      await save('Anna','2025-03-10');
      const id = await save('Dorota','2025-04-04');
      const file = await vault.exportPatientEnvelope(id);
      await vault.removePatient(id);
      return file;
    });
    await start.locator('[data-entry="office"]').click();
    await expect(rows).toHaveText(['Fikcyjna Anna']);
    await frame.locator('#gbEntryHeader').getByRole('button',{name:'Start'}).click();
    await expect(start.locator('[data-entry="office"]')).toBeVisible();
    try {
      const result = await frame.evaluate(async file => {
        const vault = window.VildaVault, changes = [];
        vault.onPatientDirectoryChanged(signal => changes.push(signal.action));
        const imported = await vault.importPatientFromEnvelope(file);
        return {addedSnapshots:imported.addedSnapshots,changes};
      },envelope);
      expect(result.addedSnapshots).toBe(1);
      expect(result.changes).toContain('directory-changed');
    } finally { await envelope.dispose(); }
    await start.locator('[data-entry="office"]').click();
    await expect(rows).toHaveText(['Fikcyjna Dorota','Fikcyjna Anna']);
    await start.getByRole('searchbox').fill('Dorota');
    await expect(start.locator('.vgs-found-row .vgs-name')).toHaveText('Fikcyjna Dorota');
  });

  test('Gabinet pokazuje trzy ostatnio zapisane karty, korekta wizyty przesuwa kartę na początek, a powrót zachowuje kafelki', async ({ page }) => {
    await page.route(url => url.hostname !== '127.0.0.1' && !['data:', 'blob:'].includes(url.protocol), route => route.abort());
    const frame = await createFictionalAccount(page, { shell: true, waitForAccountReadyBeforeReload: true });
    const start = frame.locator('#vhomeGabinetStart');
    const recent = start.locator('.vgs-recent');
    // P-OSTATNIO-PRZYJECI-6: the first row; the second is drawn only in a tall tile.
    const rows = recent.locator('li:not([data-second-row]) button.vgs-recent-row');
    const names = ['Anna', 'Borys', 'Celina', 'Daria', 'Ewa'];
    const day = '2026-11-30';
    const ids = await frame.evaluate(async ({names, day}) => {
      const vault = window.VildaVault, ids = {};
      // Ta sama data wizyty i odwrotna kolejność rejestracji: decyduje wyłącznie chwila zapisu karty.
      for (const [index, firstName] of names.entries()) {
        const patientId = ids[firstName] = crypto.randomUUID();
        const visit = window.VildaVisitContext.create({patientId, clinicalDateISO:day});
        visit.createdAtISO = `${day}T${String(18 - index).padStart(2,'0')}:00:00.000Z`;
        await vault.savePatient({name:'Fikcyjny ' + firstName, visit,
          user:{firstName,lastName:'Fikcyjny',age:12,sex:'F',height:146,weight:39,measuredAtISO:day}},
        {patientId, dedup:false});
        await new Promise(resolve => { setTimeout(resolve, 5); });
      }
      return ids;
    }, {names, day});
    const savedDay = () => frame.evaluate(async () => {
      const local = iso => { const d = new Date(iso);
        return [d.getFullYear(), String(d.getMonth() + 1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-'); };
      return (await window.VildaVault.listPatients()).filter(row => row.snapshotCount > 0)
        .sort((x, y) => Date.parse(y.lastSavedAtISO) - Date.parse(x.lastSavedAtISO)).slice(0,3)
        .map(row => [row.header.name, local(row.lastSavedAtISO)]);
    });
    const expected = ['Ewa', 'Daria', 'Celina'].map(name => 'Fikcyjny ' + name);
    await start.locator('[data-entry="office"]').click();
    await expect(rows.locator('span')).toHaveText(expected);
    await expect(recent.locator('li[data-second-row] button.vgs-recent-row span')).toHaveText(['Fikcyjny Borys', 'Fikcyjny Anna']);
    await expect(recent.locator('li[data-second-row] button.vgs-recent-row').filter({ visible: true })).toHaveCount(0);
    const tiles = async () => Promise.all((await rows.all()).map(async row =>
      [await row.locator('span').textContent(), await row.locator('time').getAttribute('datetime')]));
    expect(await tiles()).toEqual(await savedDay());

    await frame.evaluate(() => {
      const vault = window.VildaVault, list = vault.listPatients, fullHistory = vault.getPatientVisits;
      const createReader = vault.createRecentVisitReader;
      const probe = window.recentVisitReturn = {gate:null, visitReads:[], skeleton:false};
      vault.listPatients = async function (options) {
        const gate = probe.gate;
        if (gate && options?.strict && typeof options.isCurrent === 'function') {
          gate.started = true;
          await gate.promise;
        }
        return list.call(this, options);
      };
      vault.createRecentVisitReader = function (scope) {
        const reader = createReader.call(this, scope);
        return {...reader,
          async getRecentVisitBatch(requests, cutoff) { probe.visitReads.push(...requests.map(r => r.patientId)); return reader.getRecentVisitBatch(requests, cutoff); },
          async getRecentVisit(patientId, cutoff, options) { probe.visitReads.push(patientId); return reader.getRecentVisit(patientId, cutoff, options); }};
      };
      vault.getPatientVisits = function (patientId, options) {
        if (options?.includeProfile === false || options?.directoryEntry) probe.visitReads.push(patientId);
        return fullHistory.call(this, patientId, options);
      };
      const root = document.querySelector('#vhomeGabinetStart .vhome-gabinet-start').shadowRoot;
      new MutationObserver(records => {
        for (const record of records) for (const node of record.addedNodes) {
          if (node.nodeType === Node.ELEMENT_NODE && (node.matches('.vgs-skeleton') || node.querySelector('.vgs-skeleton'))) {
            probe.skeleton = true;
          }
        }
      }).observe(root, {childList:true, subtree:true});
    });

    const holdVerification = () => frame.evaluate(() => {
      const probe = window.recentVisitReturn;
      const gate = {started:false};
      gate.promise = new Promise(resolve => { gate.release = resolve; });
      probe.gate = gate;
      document.dispatchEvent(new CustomEvent('vilda:sync-merged'));
    });
    async function expectWarmReturn(shown) {
      await frame.waitForFunction(() => window.recentVisitReturn.gate.started);
      await expect(recent).toBeVisible();
      await expect(rows.locator('span')).toHaveText(shown);
      await expect(recent.locator('.vgs-skeleton')).toHaveCount(0);
      await frame.evaluate(() => {
        const probe = window.recentVisitReturn, gate = probe.gate;
        probe.gate = null; gate.release();
      });
      await frame.evaluate(() => new Promise(resolve => { requestAnimationFrame(() => requestAnimationFrame(resolve)); }));
      expect(await frame.evaluate(() => window.recentVisitReturn.skeleton)).toBe(false);
    }

    // Korekta wcześniejszej wizyty Anny (spoza trójki) to zapis karty, tak jak w Bazie pacjentów.
    await choosePatient(frame, 'Anna');
    const corrected = await frame.evaluate(async patientId => {
      const vault = window.VildaVault;
      const [before] = await vault.getPatientVisits(patientId);
      const payload = structuredClone(before.payload);
      payload.user.weight = 43;
      await vault.updateSnapshotPayload(patientId, before.snapshotId, payload, {expectedVisit:{
        patientId, snapshotId:before.snapshotId, visitId:before.visitId, contentDigest:await vault.visitContentDigest(before.payload),
        revision:before.rev, isCurrent:() => sessionStorage.getItem('vildaCurrentPatientId') === patientId}});
      const [after] = await vault.getPatientVisits(patientId);
      return {sameVisit:after.visitId === before.visitId, weight:after.payload.user.weight};
    }, ids.Anna);
    expect(corrected).toEqual({sameVisit:true, weight:43});
    const promoted = ['Anna', 'Ewa', 'Daria'].map(name => 'Fikcyjny ' + name);
    await holdVerification();
    await frame.locator('#vhomeGabinetHeader [data-start]').click();
    // Do końca odczytu kartoteki widać poprzednie kafelki, potem Anna przechodzi na początek.
    await expectWarmReturn(expected);
    await expect(rows.locator('span')).toHaveText(promoted);
    expect(await tiles()).toEqual(await savedDay());

    await (await visibleChromeMenu(page)).locator('a[href="docpro.html"]').click();
    await expect(page.locator('iframe.app-pane[title="DocPro"]')).toBeVisible();
    await shellFrame(page, 'DocPro');
    await holdVerification();
    await page.goBack();
    await expect(page).toHaveURL(/#\/start$/);
    await expectWarmReturn(promoted);
    await expect(rows.locator('span')).toHaveText(promoted);
    expect(await frame.evaluate(() => window.recentVisitReturn.visitReads)).toEqual([]);
  });
});

// Measure every painted frame, including the first one after each change of
// direction. Two settled bounding boxes miss a menu that jumps and snaps back.
async function trackOverviewMenu(menu, which = 'first') {
  return menu.evaluateHandle((nav, which) => {
    const tabs = nav.querySelectorAll('[role="tab"]'), tab = which === 'first' ? tabs[0] : tabs[tabs.length - 1];
    const header = document.querySelector('#gbWorkspaceHeader');
    const footer = document.querySelector('footer.site-footer');
    const samples = [];
    let raf;
    function sample() {
      const rail = nav.getBoundingClientRect(), link = tab.getBoundingClientRect(), foot = footer.getBoundingClientRect();
      // The menu belongs to the Start frame in the shell. Its local y alone
      // cannot detect movement of the whole frame against the browser window.
      const frame = window.frameElement?.getBoundingClientRect();
      const across = Math.min(rail.right, foot.right) - Math.max(rail.left, foot.left);
      const overlap = across > 1 ? Math.min(rail.bottom, foot.bottom, innerHeight) - Math.max(rail.top, foot.top, 0) : 0;
      samples.push({ left: (frame?.left || 0) + rail.left, top: (frame?.top || 0) + rail.top,
        bottom: (frame?.top || 0) + rail.bottom, tab: (frame?.top || 0) + link.top,
        headerGap: rail.top - header.getBoundingClientRect().bottom, overlap: Math.max(0, overlap) });
      raf = requestAnimationFrame(sample);
    }
    sample();
    return { stop() { cancelAnimationFrame(raf); return samples; } };
  }, which);
}

// Reversing a gesture before the element settles can combine consecutive
// wheels in WebKit, including a wheel over the list of tabs itself.
async function waitForWheelToSettle(target) {
  await target.evaluate(node => new Promise(resolve => {
    let previousY = node.getBoundingClientRect().top, still = 0;
    function sample() {
      const y = node.getBoundingClientRect().top;
      still = y === previousY ? still + 1 : 0;
      previousY = y;
      if (still >= 3) resolve();
      else requestAnimationFrame(sample);
    }
    requestAnimationFrame(sample);
  }));
}

async function expectMenuStayedPinned(motion, width) {
  const frames = await motion.evaluate(recorder => recorder.stop());
  await motion.dispose();
  expect(frames.length).toBeGreaterThan(2);
  for (const key of ['left', 'top', 'bottom', 'tab']) {
    const values = frames.map(sample => sample[key]);
    const min = Math.min(...values), max = Math.max(...values);
    expect(max - min, `${width} px · ${key} menu na ekranie: ${min}–${max} px w ${frames.length} klatkach`).toBeLessThanOrEqual(1);
  }
  const deviation = Math.max(...frames.map(sample => Math.abs(sample.headerGap - 1)));
  expect(deviation, 'Menu przylega do nagłówka Karty z uwzględnieniem ramki 1 px').toBeLessThanOrEqual(1);
  expect(Math.max(...frames.map(sample => sample.overlap)), 'Stopka nie zasłania menu w żadnej klatce przewijania').toBeLessThanOrEqual(1);
}

for (const { shell, width, height } of [
  { shell: true, width: 1440, height: 900 },
  { shell: true, width: 1024, height: 600 },
  { shell: false, width: 820, height: 568 },
]) {
  test(`menu sekcji Karty pacjenta pozostaje dostępne podczas przewijania · ${width} px`, { tag: '@gabinet-webkit' }, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.route(url => url.hostname !== '127.0.0.1' && !['data:', 'blob:'].includes(url.protocol), route => route.abort());
    const frame = await createFictionalAccount(page, { shell, waitForAccountReadyBeforeReload: true });
    await frame.evaluate(async patient => {
      const { patientId } = await window.VildaVault.savePatient(patient, { dedup: false });
      for (let i = 1; i <= 18; i++) {
        await window.VildaVault.savePatientNote({ patientId, category: 'observation', title: `Fikcyjna notatka ${i}`, body: 'Fikcyjna obserwacja z wizyty.' });
      }
    }, fictionalPatient());
    await choosePatient(frame, 'Antoni');
    const card = frame.locator('#vhomePatientOverview');
    const menu = card.getByRole('tablist', { name: 'Sekcje karty pacjenta' });
    const firstTab = menu.getByRole('tab', { name: 'Status', exact: true });
    const lastTab = menu.getByRole('tab', { name: 'Przypomnienia', exact: true });
    await menu.getByRole('tab', { name: 'Notatki', exact: true }).click();
    const notes = card.locator('.vilda-patient-note-card');
    await expect(notes).toHaveCount(18);
    const firstNote = notes.first();
    const top = locator => locator.evaluate(node => node.getBoundingClientRect().top);
    async function pointAtNotes() {
      const point = await card.locator('.vhome-b1-panels').evaluate(panel => {
        const rect = panel.getBoundingClientRect(), pane = window.frameElement?.getBoundingClientRect();
        const from = Math.max(rect.top, document.querySelector('#gbWorkspaceHeader').getBoundingClientRect().bottom);
        const to = Math.min(rect.bottom, document.querySelector('footer.site-footer').getBoundingClientRect().top, innerHeight);
        const x = rect.left + rect.width / 2, y = (from + to) / 2;
        return { x: x + (pane?.left || 0), y: y + (pane?.top || 0), hitsPanel: panel.contains(document.elementFromPoint(x, y)) };
      });
      expect(point.hitsPanel, 'Rolki nad treścią notatek odbiera panel pacjenta').toBe(true);
      await page.mouse.move(point.x, point.y);
    }
    async function scrollNotes(delta) {
      const previous = await top(firstNote);
      await page.mouse.wheel(0, delta);
      // The note may move inside its own scroller or with the document.
      await expect.poll(async () => Math.sign(delta) * (previous - await top(firstNote)),
        { message: `Ruch notatki w kierunku rolki (${delta} px)` }).toBeGreaterThan(delta === 260 ? 200 : 1);
      await waitForWheelToSettle(firstNote);
    }

    await frame.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await pointAtNotes();
    const motion = await trackOverviewMenu(menu);
    for (const delta of [24, -12, 32, -16, 260, 260]) await scrollNotes(delta);
    expect((await hitTestPositions(firstTab))[0].visible).toBe(true);

    await notes.last().scrollIntoViewIfNeeded();
    await expectReachableFooter(page, frame);
    await pointAtNotes();
    const footerHeight = await frame.locator('footer.site-footer').evaluate(node => Math.ceil(node.getBoundingClientRect().height));
    for (const delta of [-footerHeight - 16, 24, -12, footerHeight, -24, 12, -32, 16]) await scrollNotes(delta);
    await expectReachableFooter(page, frame);
    await expectMenuStayedPinned(motion, width);

    // In a short window the section list can have its own scroll position.
    // Reach the last tab without moving the patient's notes.
    const notesTop = await top(firstNote);
    const remainingMenuScroll = () => menu.evaluate(node => node.scrollHeight - node.clientHeight - node.scrollTop);
    const remaining = await remainingMenuScroll();
    if (remaining > 1) {
      await menu.hover();
      await page.mouse.wheel(0, Math.ceil(remaining));
      await expect.poll(remainingMenuScroll).toBeLessThanOrEqual(1);
      await waitForWheelToSettle(lastTab);
    }
    await expect.poll(async () => (await hitTestPositions(lastTab))[0].visible).toBe(true);
    expect(Math.abs(await top(firstNote) - notesTop)).toBeLessThanOrEqual(1);
    const lastTabMotion = await trackOverviewMenu(menu, 'last');
    await pointAtNotes();
    for (const delta of [-32, 16]) await scrollNotes(delta);
    await expectReachableFooter(page, frame);
    await expectMenuStayedPinned(lastTabMotion, width);
    expect((await hitTestPositions(lastTab))[0].visible).toBe(true);
    await lastTab.click();
    await expect(card.locator('#vhomePatientRemindersSlot')).toBeVisible();
    await page.keyboard.press('Home');
    await expect(firstTab).toBeFocused();
    await expect(firstTab).toHaveAttribute('aria-selected', 'true');
    await expect.poll(async () => (await hitTestPositions(firstTab))[0].visible).toBe(true);
    await page.keyboard.press('End');
    await expect(lastTab).toBeFocused();
    await expect(lastTab).toHaveAttribute('aria-selected', 'true');
    await expect.poll(async () => (await hitTestPositions(lastTab))[0].visible).toBe(true);
  });
}

async function saveReminderOnly(page) {
  const { frame, ids } = await prepare(page);
  const before = await frame.evaluate(id => window.VildaVault.getPatient(id), ids.a);
  await choosePatient(frame, 'Antoni');
  const header = frame.locator('#vhomeGabinetHeader');
  await header.getByRole('button', { name: 'Nowa wizyta', exact: true }).click();
  const finish = header.getByRole('button', { name: 'Zakończ wizytę', exact: true });
  await expect(finish).toBeVisible({ timeout: 20_000 });
  const visit = await frame.evaluate(() => window.collectUserData().visit);
  expect(visit).toMatchObject({ patientId: ids.a, origin: 'explicit' });
  expect(visit.visitId).toBeTruthy();
  await expect(frame.locator('#weight')).toHaveValue('');
  await expect(frame.locator('#height')).toHaveValue('');

  const workspace = frame.locator('#vhomePatientOverview');
  await workspace.getByRole('tab', { name: 'Przypomnienia', exact: true }).click();
  const trigger = frame.locator('#vhomePatientRemindersSlot').getByRole('button', { name: 'Dodaj przypomnienie', exact: true });
  await trigger.click();
  const dialog = page.locator('dialog.vhome-reminders-dialog');
  await expect(dialog).toBeVisible({ timeout: 15_000 });
  const text = 'Fikcyjna kontrola wizyta bez pomiaru';
  await dialog.getByLabel('Treść przypomnienia', { exact: true }).fill(text);
  const date = new Date().toISOString().slice(0, 10);
  await dialog.getByLabel('Przypomnij w dniu', { exact: true }).fill(date);
  await dialog.getByRole('button', { name: 'Zapisz przypomnienie', exact: true }).click();
  await expect.poll(() => frame.evaluate(async ({ id, text }) => {
    const notes = await window.VildaVault.listPatientNotesForPatient(id);
    return notes.find(note => note.title === text)?.visitContext?.visitId;
  }, { id: ids.a, text }), { timeout: 30_000 }).toBe(visit.visitId);
  if (await dialog.isVisible()) {
    await dialog.getByRole('button', { name: 'Zamknij Przypomnienia', exact: true }).click();
  }
  const revisions = () => frame.evaluate(async ({ id, visitId }) => {
    const patient = await window.VildaVault.getPatient(id);
    return patient.snapshots.filter(snapshot => snapshot.payload?.visit?.visitId === visitId).length;
  }, { id: ids.a, visitId: visit.visitId });
  await expect.poll(revisions).toBe(1);
  return { frame, ids, before, text, visit, revisions };
}

test('reloading right after saving a reminder keeps its measurement-free visit in history', async ({ page }) => {
  const { ids, visit, text } = await saveReminderOnly(page);
  await page.reload({ waitUntil: 'load' });
  const frame = await shellFrame(page);
  await frame.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaAuthUI?.isBootReady());
  const saved = await frame.evaluate(async ({ id, visitId, text }) => {
    const visits = await window.VildaVault.getPatientVisits(id);
    const notes = await window.VildaVault.listPatientNotesForPatient(id);
    return { visits: visits.filter(row => row.visitId === visitId).length,
      reminderVisit: notes.find(row => row.title === text)?.visitContext?.visitId };
  }, { id: ids.a, visitId: visit.visitId, text });
  expect(saved).toEqual({ visits: 1, reminderVisit: visit.visitId });
});

test('Edytuj pacjenta saves identity and guardian independently and preserves the exact historical visits after F5', async ({ page }) => {
  let { frame, ids } = await prepare(page);
  const historical = await frame.evaluate(async patientId => {
    const vault = window.VildaVault;
    const template = (await vault.getPatient(patientId)).snapshots[0].payload;
    let older;
    for (const [date, height, weight, guardian] of [
      ['2025-06-17', 145, 35, 'Fikcyjny opiekun historyczny'],
      ['2026-06-17', 158, 46, 'Fikcyjny opiekun zapisanej wizyty'],
    ]) {
      const payload = structuredClone(template);
      payload.visit = window.VildaVisitContext.create({ patientId, clinicalDateISO: date });
      payload.user = { ...payload.user, measuredAtISO: date, age: date.startsWith('2025') ? 12 : 13,
        ageMonths: 0, height, weight };
      payload.guardian = { name: guardian, relation: 'inny', phone: '', email: '' };
      const receipt = await vault.savePatient(payload, { patientId, dedup: false });
      if (!older) older = { visitId: payload.visit.visitId, snapshotId: receipt.snapshotId, guardian };
    }
    return older;
  }, ids.a);
  await choosePatient(frame, 'Antoni');
  const records = () => frame.evaluate(async id => {
    const patient = await window.VildaVault.getPatient(id);
    return { snapshots: patient.snapshots, count: patient.snapshotCount, latest: patient.latest,
      visits: await window.VildaVault.getPatientVisits(id) };
  }, ids.a);
  const before = await records();
  const clinicalBefore = await frame.evaluate(() => {
    const value = window.VildaDataImportExport.captureCurrentUserDataReadOnly();
    delete value.timestampISO;
    return value;
  });
  const card = frame.locator('#vhomePatientOverview');
  const sharedHeader = frame.locator('#vhomeGabinetHeader');
  await sharedHeader.getByRole('tab', { name: 'Analiza', exact: true }).click();
  await expect(sharedHeader.getByRole('tab', { name: 'Analiza', exact: true })).toHaveAttribute('aria-selected', 'true');
  await sharedHeader.getByRole('button', { name: 'Opcje', exact: true }).click();
  await sharedHeader.getByRole('button', { name: 'Edytuj pacjenta', exact: true }).click();
  const editor = frame.locator('.vilda-edit2');
  await expect(editor).toBeVisible();
  const guardian = 'Fikcyjna opiekunka aktualnej kartoteki';
  const firstName = 'Kartotekowy', dobISO = '2014-06-17';
  await editor.getByPlaceholder('Imię i nazwisko opiekuna', { exact: true }).fill(guardian);
  await editor.getByPlaceholder('Imię', { exact: true }).fill(firstName);
  await editor.getByPlaceholder('DD-MM-RRRR (opcjonalnie)', { exact: true }).fill('17-06-2014');
  await editor.getByRole('button', { name: 'Zapisz zmiany', exact: true }).click();
  await expect(editor).toBeHidden();
  await expect.poll(() => frame.evaluate(async id =>
    (await window.VildaVault.getPatient(id)).profile?.data?.guardian?.name, ids.a)).toBe(guardian);
  await expect(page.locator('#vildaPatientValue')).toContainText(firstName);
  await expect(frame.locator('#vhomeGabinetHeader h1')).toContainText(firstName);
  await expect(card.locator('.vhome-b1-identity')).toHaveCount(0);
  await expect(page.locator('[data-menu-patient-name]').filter({ visible: true })).toContainText(firstName);
  expect(await frame.evaluate(async id =>
    (await window.VildaVault.getPatient(id)).profile.data.user, ids.a)).toMatchObject({ firstName, dobISO });
  expect(await records()).toEqual(before);
  expect(await frame.evaluate(() => {
    const value = window.VildaDataImportExport.captureCurrentUserDataReadOnly();
    delete value.timestampISO;
    return value;
  })).toEqual(clinicalBefore);

  await page.reload({ waitUntil: 'load' });
  frame = await shellFrame(page);
  await readyForPatient(frame);
  const header = frame.locator('#vhomeGabinetHeader');
  if (!await header.isVisible()) await choosePatient(frame, firstName);
  await expect(page.locator('#vildaPatientValue')).toContainText(firstName);
  expect(await frame.evaluate(async id =>
    (await window.VildaVault.getPatient(id)).profile.data.guardian.name, ids.a)).toBe(guardian);
  expect(await frame.evaluate(async id =>
    (await window.VildaVault.getPatient(id)).profile.data.user, ids.a)).toMatchObject({ firstName, dobISO });
  expect(await records()).toEqual(before);

  await header.getByRole('button', { name: 'Nowa wizyta', exact: true }).click();
  await frame.waitForFunction(id => {
    const visit = window.VildaHomeEncounter.state(id);
    return !visit.busy && visit.mode === 'new' && !!visit.visitId && visit.snapshotId === null;
  }, ids.a);
  expect(await frame.evaluate(() =>
    window.lastLoadedData.guardian.name)).toBe(guardian);
  expect(await frame.evaluate(() =>
    window.VildaDataImportExport.captureCurrentUserDataReadOnly().user)).toMatchObject({ firstName, dobISO, sex: 'M' });
  expect(await frame.evaluate(() =>
    window.VildaDataImportExport.captureCurrentUserDataReadOnly().advanced.data.measurements
      .filter(point => point.height === 158 && point.weight === 46)
      .map(point => ({ ageMonths: point.ageMonths, height: point.height, weight: point.weight }))
  // P-WIEK-PO-ZMIANIE-DATY: 17.06.2014 → 17.06.2026 = 144 mies. w szkicu nowej wizyty; zapisana wizyta zostaje (records niżej).
  )).toEqual([{ ageMonths: 144, height: 158, weight: 46 }]);
  await expect(frame.locator('#height')).toHaveValue('');
  await expect(frame.locator('#weight')).toHaveValue('');
  expect(await records()).toEqual(before);

  await openHistoryFromHeader(header);
  const history = frame.locator('#vhomeVisitHistory');
  await history.getByRole('button', { name: 'Lista', exact: true }).click();
  await history.locator(`.vhs-list button[data-visit-id="${historical.visitId}"]`).click();
  const detail = frame.locator('#vhomeVisitDetail');
  await expect(detail).toBeVisible();
  await expect(detail.locator('.vhome-dialog-heading').getByText(/12 lat 0 mies\./u)).toBeVisible();
  await expect(detail.locator('dl').filter({ has: frame.locator('dt', { hasText: /^Płeć$/ }) })).toContainText('Chłopiec / mężczyzna');
  const historicalVisit = before.visits.find(row => row.visitId === historical.visitId);
  const original = historicalVisit.payload.user;
  expect(original).toMatchObject({ firstName: 'Antoni', age: 12, ageMonths: 0, dobISO: '2013-06-17', sex: 'M' });
  expect(await records()).toEqual(before);
  await detail.getByRole('button', { name: 'Edytuj wizytę', exact: true }).click();
  await frame.waitForFunction(({ patientId, visitId, snapshotId, revision }) => {
    const visit = window.VildaHomeEncounter.state(patientId);
    return !visit.busy && visit.mode === 'edit' && visit.visitId === visitId
      && visit.snapshotId === snapshotId && visit.revision === revision;
  }, { patientId: ids.a, visitId: historical.visitId, snapshotId: historical.snapshotId, revision: historicalVisit.rev });
  await header.getByRole('tab', { name: 'Analiza', exact: true }).click();
  await expect(frame.locator('#height')).toHaveValue('145');
  await expect(frame.locator('#weight')).toHaveValue('35');
  expect(await frame.evaluate(() =>
    window.lastLoadedData.guardian.name)).toBe(historical.guardian);
  expect(await frame.evaluate(() =>
    window.VildaDataImportExport.captureCurrentUserDataReadOnly().user)).toMatchObject({
    firstName: original.firstName, age: original.age, ageMonths: original.ageMonths,
    dobISO: original.dobISO, sex: original.sex,
  });
  expect(await frame.evaluate(id => window.VildaHomeEncounter.state(id).snapshotId, ids.a)).toBe(historical.snapshotId);
  expect(await records()).toEqual(before);
});

test('Edytuj wizytę corrects only the chosen historical record and returns to the corrected visit in read-only mode', async ({ page }) => {
  const { frame, ids } = await prepare(page);
  const seed = await frame.evaluate(async patientId => {
    const vault = window.VildaVault;
    const [older] = await vault.getPatientVisits(patientId);
    const date = '2026-11-21';
    for (const weight of [54, 55]) {
      const visit = structuredClone(older.payload);
      visit.visit = window.VildaVisitContext.create({ patientId, clinicalDateISO: date });
      visit.user = { ...visit.user, measuredAtISO: date, weight, height: 160 };
      await vault.savePatient(visit, { patientId, dedup: false });
    }
    const [latest, earlierToday] = await vault.getPatientVisits(patientId);
    return { latestId: latest.visitId, latestSnapshot: latest.snapshotId, latestRevision: latest.rev,
      targetId: earlierToday.visitId, targetSnapshot: earlierToday.snapshotId, revision: earlierToday.rev };
  }, ids.a);
  await choosePatient(frame, 'Antoni');
  const header = frame.locator('#vhomeGabinetHeader');
  const patientCard = frame.locator('#vhomePatientOverview > .vilda-auth-card');
  const notesTab = patientCard.getByRole('tab', { name: 'Notatki', exact: true });
  const addNote = patientCard.getByRole('button', { name: /Dodaj notatkę/ });
  await notesTab.click();
  await expect(addNote).toBeVisible();
  const trigger = header.getByRole('button', { name: 'Opcje', exact: true });
  await openHistoryFromHeader(header);
  const history = frame.locator('#vhomeVisitHistory');
  const historyPanel = frame.getByRole('tabpanel', { name: 'Historia wizyt', exact: true });
  await expect(historyPanel).toBeVisible();
  await expect(patientCard).toBeHidden();
  await returnFromHistory(frame, header, 'Przegląd');
  await expect(notesTab).toHaveAttribute('aria-selected', 'true');
  await expect(addNote).toBeVisible();
  await expect(header.getByRole('tab', { name: 'Przegląd', exact: true })).toBeFocused();
  await openHistoryFromHeader(header);
  const detail = frame.locator('dialog.vhome-history-detail');
  const rail = history.getByRole('tablist');
  const selected = rail.getByRole('tab', { selected: true });
  await expect(historyPanel).toBeVisible();
  await expect(rail.getByRole('tab')).toHaveCount(3);
  await expect(selected).toHaveAttribute('data-visit-id', seed.latestId);
  const raisedPaper = history.locator('.vhs-paper[data-active]');
  await expect(raisedPaper).toHaveAttribute('data-visit-id', seed.latestId);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect(raisedPaper).toHaveCSS('transition-duration', '0.3s');
  const papers = await history.locator('.vhs-paper').evaluateAll(nodes => nodes.map(node => {
    const { x, width } = node.getBoundingClientRect();
    return { center: x + width / 2, width };
  }));
  expect(papers[0].center).toBeLessThan(papers[1].center);
  expect(papers[1].center).toBeLessThan(papers[2].center);
  expect(papers[0].width).toBeGreaterThan(papers[2].width);
  await selected.press('ArrowRight');
  await expect(selected).toHaveAttribute('data-visit-id', seed.targetId);
  await expect(raisedPaper).toHaveAttribute('data-visit-id', seed.targetId);
  await expect(detail).toBeHidden();
  await expect(frame.locator('#weight')).toHaveValue('55');
  const open = history.getByRole('button', { name: 'Otwórz podgląd wizyty' });
  await open.click();
  await expect(detail).toBeVisible();
  await detail.getByRole('button', { name: 'Nowsza wizyta' }).click();
  await expect(detail.getByRole('button', { name: 'Nowsza wizyta' })).toBeDisabled();
  await detail.getByRole('button', { name: 'Starsza wizyta' }).click();
  await detail.press('Escape');
  await expect(open).toBeFocused();
  await expect(selected).toHaveAttribute('data-visit-id', seed.targetId);
  await history.getByRole('button', { name: 'Lista', exact: true }).click();
  await history.locator(`.vhs-list button[data-visit-id="${seed.targetId}"]`).click();
  await detail.getByRole('button', { name: 'Edytuj wizytę' }).click();
  await expect(header).toContainText('Edycja wizyty', { timeout: 15_000 });
  await header.getByRole('tab', { name: 'Przegląd', exact: true }).click();
  await patientCard.getByRole('tab', { name: 'Siatki centylowe', exact: true }).click();
  const charts = patientCard.locator('[role="tabpanel"][data-tab="traj"]');
  const trajectory = charts.getByRole('button', { name: 'Otwórz analizę trajektorii', exact: true });
  await expect(charts.locator('.vtap')).toBeHidden();
  const readEncounter = () => frame.evaluate(id => {
    const state = VildaHomeEncounter.state(id);
    return { mode:state.mode, visitId:state.visitId, snapshotId:state.snapshotId, revision:state.revision };
  }, ids.a);
  const historical = await readEncounter();
  expect(historical).toEqual({ mode:'edit', visitId:seed.targetId, snapshotId:seed.targetSnapshot, revision:seed.revision });
  await trajectory.click();
  const growth = frame.getByRole('dialog', { name: 'Zaawansowane obliczenia wzrostowe', exact: true });
  await expect(growth.getByRole('tab', { name: 'Analiza', exact: true })).toHaveAttribute('aria-selected', 'true');
  await expect(growth.locator('#vhomeGrowthPanel-analysis .vtap')).toBeAttached();
  expect(await readEncounter()).toEqual(historical);
  await growth.getByRole('button', { name: /^(Anuluj|Zamknij)$/ }).click();
  await expect(trajectory).toBeFocused();
  expect(await readEncounter()).toEqual(historical);
  await header.getByRole('tab', { name: 'Analiza', exact: true }).click();
  await expect(frame.locator('#weight')).toHaveValue('54');
  await frame.locator('#weight').fill('44');
  await frame.locator('#weight').press('Control+s');
  await expect.poll(readEncounter).toEqual({ ...historical, revision: seed.revision + 1 });
  await expect(frame.locator('#weight')).toBeEditable();
  await Promise.all([
    expect(frame.locator('#vildaDymek')).toContainText('Zapisano korektę wizyty z 21.11.2026', { timeout: 30_000 }),
    header.getByRole('button', { name: 'Zakończ wizytę', exact: true }).click(),
  ]);
  // The receipt identifies the exact consultation, including two visits on one day.
  await expect(header.getByRole('button', { name: 'Nowa wizyta', exact: true })).toBeVisible({ timeout: 30_000 });
  const saved = await frame.evaluate(async ({ pid, snapshotId }) => {
    const patient = await window.VildaVault.getPatient(pid);
    const edited = patient.snapshots.find(item => item.snapshotId === snapshotId);
    return [patient.snapshots[0].snapshotId, edited.rev, edited.payload.user.weight];
  }, { pid: ids.a, snapshotId: seed.targetSnapshot });
  expect(saved).toEqual([seed.latestSnapshot, seed.revision + 1, 44]);
  await expect(frame.locator('#weight')).toHaveValue('44');

  await expect(frame.locator('#weight')).not.toBeEditable();
  expect(await readEncounter()).toEqual({mode:'browse', visitId:seed.targetId, snapshotId:seed.targetSnapshot, revision:seed.revision + 1});
  await trigger.click();
  await header.getByRole('button', { name: 'Edytuj wizytę z 21.11.2026', exact: true }).click();
  await expect(header.getByRole('tab', { name: 'Analiza', exact: true })).toHaveAttribute('aria-selected', 'true');
  await expect(frame.locator('#weight')).toBeEditable();
  await expect(frame.locator('#weight')).toHaveValue('44');
  const directEdit = await frame.evaluate(id => window.VildaHomeEncounter.state(id), ids.a);
  expect(directEdit).toMatchObject({mode:'edit', visitId:seed.targetId, snapshotId:seed.targetSnapshot, revision:seed.revision + 1});
  await trigger.click();
  for (const name of ['Edytuj pacjenta', 'Historia wersji', 'Przenieś wizytę do kosza']) {
    await expect(header.locator('#gbVisitActions').getByRole('button', { name, exact: true })).toBeVisible();
  }
  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();
});

test('comparison follows clinical visit dates, offers an explicit measured baseline and corrects only the chosen visit', async ({ page }) => {
  const { frame } = await prepare(page);
  const adult = fictionalPatient({ firstName: 'Łucja', sex: 'F', age: 46, height: null, weight: 94 });
  const seed = await frame.evaluate(async ({ version, name, user }) => {
    const vault = window.VildaVault;
    const record = { version, name, user: { ...user, measuredAtISO: '2025-09-18' } };
    const { patientId } = await vault.savePatient(record, { dedup: false });
    // The blank October consultation is imported last, after the November visit.
    for (const [day, weight] of [['2025-11-15', 91.5], ['2025-10-12', null]]) {
      const payload = { ...record, visit: window.VildaVisitContext.create({ patientId, clinicalDateISO: day }),
        user: { ...record.user, measuredAtISO: weight === null ? null : day, weight } };
      await vault.savePatient(payload, { patientId, dedup: false });
    }
    const [november, october, september] = await vault.getPatientVisits(patientId);
    const technical = (await vault.getPatient(patientId)).snapshots[0];
    return { patientId, november: november.visitId, october: october.visitId, september: september.visitId,
      octoberRevision: october.rev, lastSaved: technical.payload.visit.visitId };
  }, adult);
  expect(seed.lastSaved).toBe(seed.october);
  await choosePatient(frame, 'Łucja');
  const header = frame.locator('#vhomeGabinetHeader');
  const analysis = header.getByRole('tab', { name: 'Analiza', exact: true });
  const card = frame.locator('#vhomeVisitComparison');
  const weight = frame.locator('#weight'), metric = card.locator('[data-comparison-metric="weight"]');
  const date = header.locator('.gb-visit-context time');
  const visitIds = () => frame.evaluate(async patientId =>
    (await window.VildaVault.getPatientVisits(patientId)).map(row => row.visitId), seed.patientId);
  await expect(date).toHaveText('15.11.2025');
  await expect(date).toHaveAttribute('datetime', '2025-11-15');
  await analysis.click();
  await expect(weight).toHaveValue('91.5');
  await expect(weight).not.toBeEditable();
  await expect(card.getByRole('heading', { name: 'Zmiana od poprzedniej wizyty' })).toBeVisible();
  await expect(card).toContainText('12.10.2025');
  await expect(card).toContainText('15.11.2025');
  await card.getByRole('button', { name: 'Porównaj z pomiarem z 18.09.2025' }).click();
  await expect(metric).toContainText(/[-−]\s*2,5/);
  await expect(metric).toContainText('94');
  await expect(metric).toContainText('91,5');
  await expect(card.locator('[data-comparison-metric="bmi"]').filter({ hasText: /\d/ })).toHaveCount(0);
  await card.getByRole('button', { name: 'Szczegóły porównania' }).click();
  const modal = frame.locator('#vhomeVisitComparisonDialog');
  await expect(modal).toBeVisible();
  await expect(modal).toContainText('18.09.2025');
  await expect(modal).toContainText('15.11.2025');
  await modal.press('Escape');
  await expect(modal).toBeHidden();
  await card.getByRole('button', { name: 'Wróć do poprzedniej wizyty' }).click();
  await expect(card).toContainText('12.10.2025');
  expect(await visitIds()).toEqual([seed.november, seed.october, seed.september]);

  await openHistoryFromHeader(header);
  const history = frame.locator('#vhomeVisitHistory');
  const openSaved = history.getByRole('button', { name: 'Otwórz podgląd wizyty', exact: true });
  await openSaved.click();
  const sheet = frame.locator('#vhomeVisitDetail');
  const novemberHeading = sheet.getByRole('heading', { name: 'Wizyta z 15.11.2025', exact: true });
  await expect(novemberHeading).toBeVisible();
  await sheet.getByRole('button', { name: 'Zamknij podgląd wizyty', exact: true }).click();
  await expect(openSaved).toBeFocused();
  await returnFromHistory(frame, header, 'Analiza');
  await expect(analysis).toHaveAttribute('aria-selected', 'true');
  await expect(analysis).toBeFocused();
  await openHistoryFromHeader(header);
  await openSaved.click();
  await expect(novemberHeading).toBeVisible();
  await sheet.getByRole('button', { name: 'Starsza wizyta', exact: true }).click();
  await expect(sheet.getByRole('heading', { name: 'Wizyta z 12.10.2025', exact: true })).toBeVisible();
  await sheet.getByRole('button', { name: 'Edytuj wizytę', exact: true }).click();
  await expect(header).toContainText('Edycja wizyty', { timeout: 15_000 });
  await analysis.click();
  await expect(weight).toBeEditable();
  await expect(weight).toHaveValue('');
  await weight.fill('92.5');
  await expect(card).toContainText('18.09.2025');
  await expect(card).not.toContainText('15.11.2025');
  await expect(metric).toContainText(/[-−]\s*1,5/);
  await header.getByRole('button', { name: 'Zakończ wizytę', exact: true }).click();
  await expect(date).toBeVisible();
  await expect(weight).toHaveValue('92.5');
  await analysis.click();
  await expect(weight).not.toBeEditable();
  await expect(date).toHaveAttribute('datetime', '2025-10-12');
  await expect(card).toContainText('18.09.2025');
  await expect(metric).toContainText('94');
  await expect(metric).toContainText(/[-−]\s*1,5/);
  const values = await frame.evaluate(async patientId =>
    (await window.VildaVault.getPatientVisits(patientId)).map(row =>
      ({ visitId: row.visitId, weight: row.payload.user.weight, revision: row.rev, measured: row.payload.user.measuredAtISO || null })), seed.patientId);
  expect(values.map(row => [row.visitId, row.weight])).toEqual([
    [seed.november, 91.5], [seed.october, 92.5], [seed.september, 94],
  ]);
  expect(values[1].revision).toBe(seed.octoberRevision + 1);
  // The date of this measurement was unknown when the visit was recorded.
  expect(values[1].measured).toBeNull();
});

test('browsing visit history from Analysis on a phone preserves the open visit and its unsaved measurements', { tag: '@gabinet-webkit' }, async ({ page }) => {
  const { frame, ids } = await prepare(page);
  const notes = { archived: 'Notatka z fikcyjnej wizyty', general: 'Notatka ogólna Antoniego', other: 'Notatka ogólna Beaty' };
  const treatment = { diagnosis: 'Fikcyjne rozpoznanie aktualne', active: 'Fikcyjne leczenie aktualne',
    closed: 'Fikcyjne leczenie zakończone', foreign: 'Fikcyjne leczenie Beaty', drug: 'Fikcyjny preparat', dose: '0,030 mg/kg/d' };
  await frame.evaluate(async ({ ids, notes, treatment }) => {
    const vault = window.VildaVault;
    const [archived] = await vault.getPatientVisits(ids.a);
    await vault.savePatientNote({ patientId: ids.a, category: 'observation', title: notes.archived,
      visitContext: { version: 1, visitId: archived.visitId, clinicalDateISO: archived.clinicalDateISO } });
    await vault.savePatientNote({ patientId: ids.a, category: 'observation', title: notes.general });
    await vault.savePatientNote({ patientId: ids.b, category: 'observation', title: notes.other });
    const scope = window.VildaPatientTreatmentStore.createScope({vault, patientId:ids.a, isCurrent:()=>true});
    const diagnosis = await scope.createDiagnosis({name:treatment.diagnosis, code:'I10', status:'active', dateISO:'2026-11-20'});
    await scope.createEpisode({title:treatment.active, method:'pharmacological', status:'active',
      medication:treatment.drug, dose:treatment.dose, diagnosisIds:[diagnosis.id], startDateISO:'2026-11-20'});
    await scope.createEpisode({title:treatment.closed, method:'other', status:'closed', endDateISO:'2026-10-31'});
    scope.dispose();
    const foreign = window.VildaPatientTreatmentStore.createScope({vault, patientId:ids.b, isCurrent:()=>true});
    await foreign.createEpisode({title:treatment.foreign, method:'other', status:'active'});foreign.dispose();
  }, { ids, notes, treatment });
  await page.setViewportSize({ width: 320, height: 844 });
  await choosePatient(frame, 'Antoni');
  const header = frame.locator('#vhomeGabinetHeader');
  const context = header.locator('.gb-visit-context');
  const options = header.getByRole('button', { name: 'Opcje', exact: true });
  await expect(context.locator('.gb-visit-source time')).toHaveText('17.06.2026');
  await expect(context.locator('.gb-visit-source time')).toHaveAttribute('datetime', '2026-06-17');
  await expect(context.locator('[data-state-label]')).toHaveText('Wizyta');
  await expect(context.locator('[data-state-label]')).toBeVisible();
  // P-NAGLOWKI-TELEFON-A: a phone shows „Tylko odczyt” in the header pill, and „Nowa wizyta”
  // and „Edytuj wizytę z …” in its popover; the card keeps „⋯” for the rest.
  const readOnly = context.locator('.gb-readonly-badge');
  await expect(readOnly).toHaveText('Tylko odczyt');
  await expect(readOnly).toBeHidden();
  await expect(page.locator('#vildaHeaderSaveStatus [data-header-save-label]')).toHaveText('Tylko odczyt');
  expect(await frame.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
  await page.setViewportSize({ width: 390, height: 844 });
  const optionsBox = await options.boundingBox();
  expect(optionsBox.height).toBe(44);
  expect((await hitTestPositions(options)).every(box => box.visible)).toBe(true);
  const popover = await openPatientPopover(frame);
  await expect(popover.locator('[data-vsp-action="edit"] .vsp-row-title')).toHaveText('Edytuj wizytę z 17.06.2026');
  await popover.locator('[data-vsp-action="start"]').click();
  await expect(page.locator('#vildaHeaderSaveStatus [data-header-save-label]')).not.toHaveText('Tylko odczyt');
  await expect(readOnly).toBeHidden();
  await expect(context.locator('[data-state-label]')).toHaveText('Nowa wizyta');
  const analysis = header.getByRole('tab', { name: 'Analiza', exact: true });
  await analysis.click();
  await frame.locator('#height').fill('159');
  await frame.locator('#weight').fill('49');
  const patientState = () => frame.evaluate(async patientId => ({
    encounter: window.VildaHomeEncounter.state(patientId),
    snapshots: (await window.VildaVault.getPatient(patientId)).snapshots.map(row => [row.snapshotId, row.rev]),
    documents: await window.VildaVault.listPatientNotesForPatient(patientId),
  }), ids.a);
  const before = await patientState();
  expect(before.encounter.mode).toBe('new');
  await openHistoryFromHeader(header);
  const history = frame.locator('#vhomeVisitHistory');
  await expect(history.getByRole('tab')).toHaveCount(1);
  await expect(history.locator('.vhs-paper[data-active]')).toHaveCSS('transition-duration', '0s');
  await history.getByRole('button', { name: 'Otwórz podgląd wizyty' }).click();
  const detail = frame.locator('dialog.vhome-history-detail');
  const access = detail.locator('.vd-access');
  const startFromDetail = access.getByRole('button', { name: 'Rozpocznij nową wizytę', exact: true });
  await expect(access).toContainText('Tylko odczyt');
  await expect(access).toHaveCSS('background-color', 'rgb(255, 248, 236)');
  await expect(access.getByRole('button')).toHaveCount(2);
  await expect(access.getByRole('button', { name: 'Edytuj wizytę', exact: true })).toBeVisible();
  await expect(startFromDetail).toBeVisible();
  const accessGeometry = () => access.evaluate(node => [node, ...node.querySelectorAll('button')].map(item => {
    const { x, y, width, height } = item.getBoundingClientRect();
    return { x, y, width, height };
  }));
  const accessBefore = await accessGeometry();
  expect(accessBefore[1].width).toBeCloseTo(accessBefore[2].width, 0);
  expect(accessBefore[1].height).toBeCloseTo(accessBefore[2].height, 0);
  expect(accessBefore[1].y).toBeCloseTo(accessBefore[2].y, 0);
  async function expectAccessStable() {
    await expect.poll(accessGeometry).toEqual(accessBefore);
    const bounds = await detail.evaluate(node => ({ content: node.scrollWidth, width: node.clientWidth,
      left: node.getBoundingClientRect().left, right: node.getBoundingClientRect().right, viewport: innerWidth }));
    expect(bounds.content).toBeLessThanOrEqual(bounds.width + 1);
    expect(bounds.left).toBeGreaterThanOrEqual(-0.5);
    expect(bounds.right).toBeLessThanOrEqual(bounds.viewport + 0.5);
  }
  const detailBody = detail.locator('.vhome-dialog-body');
  await detailBody.evaluate(node => node.scrollTo({ top: node.scrollHeight, behavior: 'instant' }));
  await expect.poll(() => detailBody.evaluate(node => node.scrollTop)).toBeGreaterThan(0);
  await expectAccessStable();
  await startFromDetail.click();
  const loadGuard = frame.locator('dialog.vug-backdrop');
  await expect(loadGuard).toBeVisible();
  await loadGuard.getByRole('button', { name: 'Anuluj', exact: true }).click();
  await expect(loadGuard).toBeHidden();
  await expect(detail).toBeVisible();
  await expect(startFromDetail).toBeFocused();
  expect(await patientState()).toEqual(before);
  await expect(frame.locator('#height')).toHaveValue('159');
  await expect(frame.locator('#weight')).toHaveValue('49');
  await expectAccessStable();
  await expect(detail.getByRole('tabpanel', { name: 'Wyniki', exact: true })).toContainText('46 kg');
  await expect(detail).toContainText(notes.archived);
  await expect(detail).not.toContainText(notes.general);
  await expect(detail).not.toContainText(treatment.active);
  await detail.getByRole('tab', { name: 'Siatka centylowa' }).click();
  await expect(detail.getByRole('tabpanel', { name: 'Siatka centylowa' }).locator('svg')).toBeVisible();
  await expectAccessStable();
  await detail.getByRole('tab', { name: 'Porównanie' }).click();
  const comparison = detail.getByRole('row', { name: /Masa ciała/ });
  await expect(comparison.getByRole('cell').first()).toHaveText('46 kg');
  await expect(comparison.getByRole('cell').last()).toContainText('49 kg');
  await expectAccessStable();
  await detail.getByRole('tab', { name: 'Informacje ogólne' }).click();
  const general = detail.getByRole('tabpanel', { name: 'Informacje ogólne' });
  await expect(general).toContainText(notes.general);
  await expect(general).not.toContainText(notes.archived);
  await expect(general).not.toContainText(notes.other);
  await expect(general).toContainText('I10 — ' + treatment.diagnosis);
  await expect(general).toContainText(treatment.active);
  await expect(general).toContainText(treatment.drug);
  await expect(general).toContainText(treatment.dose);
  await expect(general).not.toContainText(treatment.closed);
  await expect(general).not.toContainText(treatment.foreign);
  await expect(general.getByRole('button', {name:'Leczenie pacjenta', exact:true})).toBeVisible();
  await expectAccessStable();
  await detail.getByRole('button', { name: 'Zamknij podgląd wizyty' }).click();
  await returnFromHistory(frame, header, 'Analiza');
  await expect(history).toBeHidden();
  await expect(analysis).toHaveAttribute('aria-selected', 'true');
  await expect(analysis).toBeFocused();
  await expect(frame.locator('#height')).toHaveValue('159');
  await expect(frame.locator('#weight')).toHaveValue('49');
  expect(await patientState()).toEqual(before);

  await openHistoryFromHeader(header);
  await history.getByRole('button', { name: 'Otwórz podgląd wizyty' }).click();
  await detail.getByRole('tab', { name: 'Informacje ogólne' }).click();
  await detail.getByRole('button', {name:'Leczenie pacjenta', exact:true}).click();
  await expect(history).toBeHidden();
  const patientCard = frame.locator('#vhomePatientOverview');
  await expect(patientCard.getByRole('combobox', {name:'Sekcja karty', exact:true})).toHaveValue('treatment');
  await expect(patientCard).toContainText(treatment.active);
  await analysis.click();
  await expect(frame.locator('#height')).toHaveValue('159');
  await expect(frame.locator('#weight')).toHaveValue('49');
  expect(await patientState()).toEqual(before);

  const clear = frame.locator('#clearAllDataBtn');
  await expect(clear).toHaveAccessibleName('Zamknij kartę pacjenta');
  await clear.click();
  const warning = frame.locator('.vug[role="dialog"]');
  await warning.getByRole('button', { name: 'Odrzuć niezapisane zmiany i zamknij' }).click();
  await expect(frame.locator('#vhomeGabinetStart')).toBeVisible();
  expect((await patientState()).snapshots).toEqual(before.snapshots);

  await choosePatient(frame, 'Antoni');
  const savedVisits = () => frame.evaluate(async id => ({
    snapshots: (await window.VildaVault.getPatient(id)).snapshots,
    visits: await window.VildaVault.getPatientVisits(id),
  }), ids.a);
  const archived = await savedVisits();
  await openHistoryFromHeader(header);
  await history.getByRole('button', { name: 'Otwórz podgląd wizyty' }).click();
  await expect(startFromDetail).toBeVisible();
  await startFromDetail.click();
  await expect(detail).toBeHidden();
  await expect(history).toBeHidden();
  await expect.poll(() => frame.evaluate(id => window.VildaHomeEncounter.state(id).mode, ids.a)).toBe('new');
  const current = await frame.evaluate(id => ({
    patientId: sessionStorage.getItem('vildaCurrentPatientId'),
    visitId: window.VildaHomeEncounter.state(id).visitId,
  }), ids.a);
  expect(current.patientId).toBe(ids.a);
  expect(current.visitId).toBeTruthy();
  expect(current.visitId).not.toBe(before.encounter.visitId);
  expect(archived.visits.some(row => row.visitId === current.visitId)).toBe(false);
  await analysis.click();
  await expect(frame.locator('#height')).toHaveValue('');
  await expect(frame.locator('#weight')).toHaveValue('');
  await expect(frame.locator('#height')).toBeEditable();
  await expect(frame.locator('#weight')).toBeEditable();
  expect(await savedVisits()).toEqual(archived);
  // On a phone „Zakończ wizytę” is in the patient popover.
  const finishInPopover = async () => (await openPatientPopover(frame)).locator('[data-vsp-action="finish"]');
  await expect(await finishInPopover()).toBeDisabled();
  await page.keyboard.press('Escape');
  expect(await frame.evaluate(id => window.VildaHomeEncounter.save(id), ids.a)).toBe(false);
  expect(await savedVisits()).toEqual(archived);
  await recordTannerGenitalStage(frame, 3);
  const finish = await finishInPopover();
  await expect(finish).toBeEnabled();
  expect(await savedVisits()).toEqual(archived);
  await finish.click();
  await expect.poll(() => frame.evaluate(id => window.VildaHomeEncounter.state(id).mode, ids.a)).toBe('browse');
  const saved = await savedVisits();
  expect(saved.snapshots).toHaveLength(archived.snapshots.length + 1);
  expect(saved.snapshots.filter(row => row.payload?.visit?.visitId !== current.visitId)).toEqual(archived.snapshots);
  expect(saved.visits.filter(row => row.visitId !== current.visitId)).toEqual(archived.visits);
  const fresh = saved.visits.filter(row => row.visitId === current.visitId);
  expect(fresh).toHaveLength(1);
  expect(fresh[0].payload.user.height).toBeNull();
  expect(fresh[0].payload.user.weight).toBeNull();
  expect(fresh[0].payload.user.measuredAtISO ?? null).toBeNull();
  expect(fresh[0].payload.user.pubertyAssessment.observations.G.stage).toBe(3);
});

test('a visit diagnosis shows its destination and can be removed only from its own open visit', async ({ page }) => {
  const { frame, ids } = await prepare(page);
  await choosePatient(frame, 'Antoni');
  const header = frame.locator('#vhomeGabinetHeader');
  const card = frame.locator('#vhomePatientOverview');
  const editor = frame.locator('#vhomePatientTreatmentDialog');
  const treatment = card.getByRole('tab', { name: 'Leczenie', exact: true });
  const name = 'Fikcyjne rozpoznanie powiązane z wizytą';
  const diagnosis = () => frame.evaluate(async ({ patientId, name }) =>
    (await window.VildaVault.listPatientNotesForPatient(patientId))
      .find(note => note.treatmentContext?.kind === 'diagnosis' && note.treatmentContext.name === name) || null,
  { patientId: ids.a, name });

  await header.getByRole('button', { name: 'Nowa wizyta', exact: true }).click();
  await treatment.click();
  const visit = await frame.evaluate(id => window.VildaHomeEncounter.state(id), ids.a);
  const date = visit.date.split('-').reverse().join('.');
  await card.getByRole('button', { name: 'Dodaj rozpoznanie', exact: true }).click();
  await expect(editor.getByText('Zapis z powiązaniem do wizyty z ' + date, { exact: true })).toBeVisible();
  await editor.getByLabel('Nazwa rozpoznania').fill(name);
  await expect(editor).toHaveClass(/\bvpt-compact\b/);
  const query = editor.getByRole('combobox', { name: 'Kod ICD-10 · opcjonalnie', exact: true });
  await query.fill('I10');
  await editor.getByRole('listbox', { name: 'Kody ICD-10', exact: true }).locator('[data-icd10-code="I10"]').click();
  await expect(editor.getByLabel('Nazwa rozpoznania')).toHaveValue(name);
  await expect(editor.locator('.vpt-icd10-selected')).toBeVisible();
  await expect(editor.getByRole('button', { name: 'Użyj nazwy z katalogu', exact: true })).toBeVisible();
  await expect(editor.locator('.vpt-icd10-source')).toBeHidden();
  await expect(editor.locator('.vpt-icd10-status')).toHaveAttribute('aria-live', 'polite');
  for (const [width, height] of [[1440, 1000], [390, 844], [320, 720]]) {
    await page.setViewportSize({ width, height });
    await expect.poll(() => editor.evaluate(dialog => {
      if (!dialog.isConnected) return false;
      const box = dialog.getBoundingClientRect();
      const fields = [...dialog.querySelectorAll('.vpt-field')]
        .filter(node => node.getClientRects().length).map(node => node.getBoundingClientRect());
      const actions = [...dialog.querySelectorAll('.vhome-dialog-footer button')]
        .filter(node => node.getClientRects().length).map(node => node.getBoundingClientRect());
      const separate = rects => rects.every((field, index) => rects.slice(index + 1).every(other =>
        Math.min(field.right, other.right) - Math.max(field.left, other.left) <= 0.5 ||
        Math.min(field.bottom, other.bottom) - Math.max(field.top, other.top) <= 0.5));
      return box.width > 0 && dialog.scrollWidth <= dialog.clientWidth + 1 &&
        [...fields, ...actions].every(field => field.width > 0 && field.left >= box.left && field.right <= box.right + 0.5) &&
        actions.length === 2 && Math.abs(actions[0].width - actions[1].width) <= 0.5 &&
        separate(fields) && separate(actions);
    }), { message: 'Compact diagnosis fields and actions remain separate at ' + width }).toBe(true);
  }
  await editor.getByRole('button', { name: 'Zapisz', exact: true }).click();
  await expect(editor).toBeHidden();
  await expect.poll(diagnosis).toMatchObject({ visitContext: { visitId: visit.visitId, clinicalDateISO: visit.date } });
  const note = await diagnosis();
  // P-NAGLOWKI-TELEFON-A: at 320 px „Zakończ wizytę” and „Tylko odczyt” are in the header pill.
  await runCardAction(frame, 'finish');
  await expect(page.locator('#vildaHeaderSaveStatus [data-header-save-label]')).toHaveText('Tylko odczyt');
  const visits = () => frame.evaluate(id => window.VildaVault.getPatientVisits(id), ids.a);
  const beforeRemoval = await visits();
  const episodeIds = await frame.evaluate(async patientId => {
    const scope = window.VildaPatientTreatmentStore.createScope({ vault: window.VildaVault, patientId, isCurrent: () => true });
    try {
      const first = await scope.createEpisode({ title: 'Fikcyjne leczenie A', method: 'pharmacological', status: 'active',
        medication: 'Fikcyjny preparat QA', dose: 'Fikcyjna dawka QA' });
      const second = await scope.createEpisode({ title: 'Fikcyjne leczenie B', method: 'nonpharmacological', status: 'closed',
        startDateISO: '2026-01-01', endDateISO: '2026-02-01' });
      return [first.id, second.id];
    } finally { scope.dispose(); }
  }, ids.a);
  const section = card.locator('.vhome-b1-mobile-select');
  if (await section.isVisible()) await section.selectOption('treatment');
  else await treatment.click();
  const compact = card.locator('.vhome-treatment.vpt-compact');
  await expect(compact).toBeVisible();
  // P-LECZENIE-WARIANT-A: the diagnosis line with its chip, the „Leczenia” switcher instead of tiles with „Przebieg”,
  // and the selected therapy's details (its own title and „Wpisy”) under the switcher.
  await expect(compact.locator('.vpt-dx-line .vpt-dx-label')).toHaveText('Rozpoznanie');
  for (const title of ['Fikcyjne leczenie A', 'Wpisy']) {
    await expect(compact.getByRole('heading', { name: title, exact: true })).toBeVisible();
  }
  await expect(compact.getByRole('heading', { name: 'Leczenie', exact: true })).toHaveCount(0);
  await expect(compact.locator('.vpt-episode-card')).toHaveCount(0);
  const selectedEpisode = compact.locator(`.vpt-switch[data-treatment-id="${episodeIds[0]}"]`);
  await expect(selectedEpisode).toHaveAttribute('aria-selected', 'true');
  await expect(compact.locator('.vpt-switch')).toHaveText(['Fikcyjne leczenie A· aktywne', 'Zakończone (1)']);
  for (const [width, height] of [[1440, 1000], [390, 844], [320, 720]]) {
    await page.setViewportSize({ width, height });
    // The switcher row scrolls sideways only within itself on a phone; the row itself stays inside the card.
    await expect.poll(() => compact.evaluate(root => {
      if (!root.isConnected) return false;
      const box = root.getBoundingClientRect(), rect = node => node.getBoundingClientRect();
      const inside = r => r.width > 0 && r.left >= box.left - 0.5 && r.right <= box.right + 0.5;
      const apart = rects => rects.every((r, index) => rects.slice(index + 1).every(other =>
        Math.min(r.right, other.right) - Math.max(r.left, other.left) <= 0.5 ||
        Math.min(r.bottom, other.bottom) - Math.max(r.top, other.top) <= 0.5));
      const line = [...root.querySelectorAll('.vpt-dx-chip, .vpt-menu-button')].map(rect);
      const row = root.querySelector('.vpt-switcher-tabs'), tabs = [...row.querySelectorAll('.vpt-switch')].map(rect);
      return line.length === 2 && tabs.length === 2 && line.every(inside) && inside(rect(row)) &&
        root.scrollWidth <= root.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1 && apart(line) && apart(tabs);
    }), { message: 'Diagnosis line and therapy switcher fit without overlap at ' + width }).toBe(true);
  }
  const detail = compact.locator(`[data-treatment-detail-id="${episodeIds[0]}"]`);
  await detail.getByRole('button', { name: 'Edytuj leczenie', exact: true }).click();
  await expect(editor).toHaveClass(/\bvpt-compact\b/);
  await expect(editor.getByLabel('Nazwa leczenia')).toHaveValue('Fikcyjne leczenie A');
  await expect(editor.locator('[data-treatment-medication-fields]')).toBeVisible();
  await editor.getByRole('button', { name: 'Anuluj', exact: true }).click();
  expect(await visits()).toEqual(beforeRemoval);
  await page.setViewportSize({ width: 1440, height: 1000 });
  const edit = card.locator(`.vpt-dx-chip[data-treatment-diagnosis-id="${note.id}"]`);
  await treatment.click();
  await edit.click();
  await expect(editor.getByText('Powiązanie z wizytą z ' + date, { exact: true })).toBeVisible();
  await expect(editor.getByLabel('Nazwa rozpoznania')).not.toBeEditable();
  await expect(editor.getByRole('button', { name: 'Usuń rozpoznanie', exact: true })).toBeDisabled();
  await editor.getByRole('button', { name: 'Anuluj', exact: true }).click();
  expect(await diagnosis()).toEqual(note);

  await header.getByRole('button', { name: 'Opcje', exact: true }).click();
  await header.getByRole('button', { name: 'Edytuj wizytę z ' + date, exact: true }).click();
  await expect(header.getByRole('button', { name: 'Zakończ wizytę', exact: true })).toBeVisible();
  await header.getByRole('tab', { name: 'Przegląd', exact: true }).click();
  await treatment.click();
  await edit.click();
  await expect(editor.getByText('Zapis z powiązaniem do wizyty z ' + date, { exact: true })).toBeVisible();
  const remove = editor.getByRole('button', { name: 'Usuń rozpoznanie', exact: true });
  await expect(remove).toBeEnabled();
  page.once('dialog', confirmation => confirmation.accept());
  await remove.click();
  await expect(editor).toBeHidden();
  await expect.poll(diagnosis).toBeNull();
  expect(await visits()).toEqual(beforeRemoval);

  await header.getByRole('tab', { name: 'Przegląd', exact: true }).click();
  await treatment.click();
  await page.setViewportSize({ width: 320, height: 720 });
  await compact.locator('.vpt-switch[data-treatment-id="closed-group"]').click();
  const editedDetail = compact.locator(`[data-treatment-detail-id="${episodeIds[1]}"]`);
  await editedDetail.getByRole('button', { name: 'Edytuj leczenie', exact: true }).click();
  const previousPanel = await compact.elementHandle();
  const previousCard = await frame.locator('.vhome-native-patient-card').elementHandle();
  await editor.getByLabel('Uwagi i ustalenia').fill('Fikcyjny zapis kontroli drugiej terapii');
  await editor.getByRole('button', { name: 'Zapisz', exact: true }).click();
  await expect(editor).toBeHidden();
  // Zapis przebudowuje Kartę; sekcja „Leczenie” przechodzi do nowej Karty tym samym elementem (F, decyzje właściciela
  // 2026-12-10) — z rozwiniętym „Przebiegiem” edytowanej terapii.
  await expect.poll(() => previousCard.evaluate(node => !node.isConnected)).toBe(true);
  expect(await previousPanel.evaluate(node => node.isConnected
    && node === document.querySelector('.vhome-native-patient-card .vhome-treatment.vpt-compact'))).toBe(true);
  await previousCard.dispose();
  await previousPanel.dispose();
  await expect(editedDetail.getByText('Fikcyjny zapis kontroli drugiej terapii', { exact: true })).toBeVisible();
  expect(await visits()).toEqual(beforeRemoval);
});

async function openDocProForVisit(page) {
  const menu = await visibleChromeMenu(page);
  await menu.locator('a[href="docpro.html"]').click();
  const docpro = await shellFrame(page, 'DocPro');
  await readyForPatient(docpro);
  const confirm = docpro.locator('#professionalConfirmBtn');
  if (await confirm.isVisible()) await confirm.click();
  await expect.poll(() => docpro.evaluate(() => window.VildaDataImportExport.getHomeVisitSaveAction().reason)).toBe(null);
  return docpro;
}

test('mobile DocPro saves its own changed form into the open visit', async ({ page }) => {
  const { frame, ids } = await prepare(page);
  await choosePatient(frame, 'Antoni');
  const header = frame.locator('#vhomeGabinetHeader');
  await header.getByRole('button', { name: 'Nowa wizyta' }).click();
  const visitId = await (await frame.waitForFunction(id => {
    const visit = window.VildaHomeEncounter.state(id);
    return sessionStorage.getItem('vildaCurrentPatientId') === id && !visit.busy && visit.mode === 'new' && visit.visitId;
  }, ids.a)).jsonValue();
  await expect(header.getByRole('button', { name: 'Zakończ wizytę' })).toBeVisible();
  await header.getByRole('tab', { name: 'Analiza', exact: true }).click();
  await frame.locator('#height').fill('159');
  await frame.locator('#weight').fill('43');
  const before = await frame.evaluate(async id => (await window.VildaVault.getPatient(id)).snapshots.map(row => row.snapshotId), ids.a);
  await page.setViewportSize({ width: 390, height: 844 });
  const docpro = await openDocProForVisit(page);
  await expect(docpro.locator('#weight')).toHaveValue('43');
  await docpro.locator('#weight').fill('44');
  const drawer = await visibleChromeMenu(page);
  await drawer.getByRole('button', { name: 'Zapisz zmiany', exact: true }).click();
  await expect.poll(() => docpro.evaluate(async ({ id, visitId }) => {
    const rows = (await window.VildaVault.getPatient(id)).snapshots;
    return rows.filter(row => row.payload.visit?.visitId === visitId).map(row => [row.payload.user.height, row.payload.user.weight]);
  }, { id: ids.a, visitId })).toEqual([[159, 44]]);
  const state = () => frame.evaluate(id => window.VildaHomeEncounter.state(id), ids.a);
  await expect.poll(state).toMatchObject({ mode: 'new', visitId, busy: false });
  const checkpoint = await state();
  await expect(page).toHaveURL(/#\/docpro$/);
  await expect(docpro.locator('#weight')).toBeEditable();
  await finishDocProVisit(docpro);
  await expect.poll(state, { timeout: 30_000 }).toMatchObject({
    mode: 'browse', visitId, snapshotId: checkpoint.snapshotId, revision: checkpoint.revision, busy: false,
  });
  const preserved = await frame.evaluate(async ({ id, before }) => (await window.VildaVault.getPatient(id)).snapshots
    .filter(row => before.includes(row.snapshotId)).map(row => row.snapshotId), { id: ids.a, before });
  expect(preserved).toEqual(before);
});

test('DocPro corrects the chosen historical visit and returns to that same visit in the patient overview', async ({ page }) => {
  const { frame, ids } = await prepare(page);
  const target = await frame.evaluate(async id => {
    const vault = window.VildaVault, [earlier] = await vault.getPatientVisits(id);
    const next = structuredClone(earlier.payload);
    next.visit = window.VildaVisitContext.create({ patientId: id, clinicalDateISO: '2026-10-16' });
    next.user = { ...next.user, measuredAtISO: '2026-10-16', weight: 58, height: 160 };
    const receipt = await vault.savePatient(next, { patientId: id, dedup: false });
    const current = (await vault.getPatient(id)).snapshots.find(row => row.snapshotId === receipt.snapshotId);
    return {
      historical: { snapshotId: earlier.snapshotId, visitId: earlier.visitId, rev: earlier.rev },
      current: { snapshotId: current.snapshotId, visitId: next.visit.visitId, rev: current.rev }
    };
  }, ids.a);
  await choosePatient(frame, 'Antoni');
  const header = frame.locator('#vhomeGabinetHeader');
  await expect(header.locator('.gb-visit-context time')).toHaveText('16.10.2026');
  await openHistoryFromHeader(header);
  await frame.locator('#vhomeVisitHistory').getByRole('button', { name: 'Otwórz podgląd wizyty', exact: true }).click();
  const sheet = frame.locator('#vhomeVisitDetail');
  await sheet.getByRole('button', { name: 'Starsza wizyta', exact: true }).click();
  await expect(sheet.getByRole('heading', { name: 'Wizyta z 17.06.2026', exact: true })).toBeVisible();
  await sheet.getByRole('button', { name: 'Edytuj wizytę', exact: true }).click();
  await expect(header.getByRole('button', { name: 'Zakończ wizytę', exact: true })).toBeEnabled({ timeout: 15_000 });
  const docpro = await openDocProForVisit(page);
  await docpro.locator('#weight').fill('47');
  await docpro.locator('#weight').press('Meta+s');
  await expect.poll(() => frame.evaluate(id => window.VildaHomeEncounter.state(id), ids.a)).toMatchObject({
    mode: 'edit', visitId: target.historical.visitId, snapshotId: target.historical.snapshotId,
    revision: target.historical.rev + 1, busy: false,
  });
  await expect(page).toHaveURL(/#\/docpro$/);
  await expect(docpro.locator('#weight')).toBeEditable();
  await Promise.all([
    expect(frame.locator('#vildaDymek')).toContainText('Zapisano korektę wizyty z 17.06.2026', { timeout: 30_000 }),
    finishDocProVisit(docpro),
  ]);
  await expect(page.locator('iframe.app-pane[title="Start"]')).toBeVisible({ timeout: 15_000 });
  await expect(frame.locator('#vhomeGabinetOverviewTab')).toHaveAttribute('aria-selected', 'true', { timeout: 15_000 });
  await expect(frame.locator('#weight')).toHaveValue('47', { timeout: 15_000 });
  await expect(header.locator('.gb-visit-context time')).toHaveAttribute('datetime', '2026-06-17');
  await expect.poll(() => frame.evaluate(id => VildaHomeEncounter.state(id), ids.a)).toMatchObject({
    mode:'browse', visitId:target.historical.visitId, snapshotId:target.historical.snapshotId, revision:target.historical.rev + 1
  });
  const snapshots = await frame.evaluate(async id => (await window.VildaVault.getPatient(id)).snapshots.map(row => ({
    patientId: row.payload.visit.patientId, visitId: row.payload.visit.visitId, snapshotId: row.snapshotId,
    weight: row.payload.user.weight, rev: row.rev
  })), ids.a);
  expect(snapshots).toEqual([
    { ...target.current, patientId: ids.a, weight: 58 },
    { ...target.historical, patientId: ids.a, weight: 47, rev: target.historical.rev + 1 }
  ]);
});

test('a saved consultation without measurements stays read-only until a new visit is opened', async ({ page }) => {
  const { frame, ids } = await prepare(page);
  await choosePatient(frame, 'Antoni');
  const header = frame.locator('#vhomeGabinetHeader');
  async function openNewVisit() {
    await header.getByRole('button', { name: 'Nowa wizyta', exact: true }).click();
    await frame.waitForFunction(id => {
      const visit = window.VildaHomeEncounter.state(id);
      return visit.mode === 'new' && !visit.busy;
    }, ids.a, { timeout: 30_000 });
    return expectWorkingVisit(frame, ids.a, 'new');
  }
  const snapshots = () => frame.evaluate(async id => (await window.VildaVault.getPatient(id)).snapshots, ids.a);
  const original = await snapshots();
  const consultationId = await openNewVisit();
  const finish = header.getByRole('button', { name: 'Zakończ wizytę' });
  await expect(finish).toBeDisabled();
  expect(await frame.evaluate(id => window.VildaHomeEncounter.save(id), ids.a)).toBe(false);
  expect(await snapshots()).toEqual(original);
  // A consultation can document a clinical assessment without an anthropometric
  // measurement. The empty draft becomes manually saveable after acceptance.
  await header.getByRole('tab', { name: 'Analiza', exact: true }).click();
  await recordTannerGenitalStage(frame, 3);
  await expect(frame.locator('#height')).toHaveValue('');
  await expect(frame.locator('#weight')).toHaveValue('');
  // P-GABINET-PODSUMOWANIE: an open visit invites to enter measurements beside its chart tab.
  const chart = frame.locator('.vilda-centile-live-card svg.vilda-centile-live-preview');
  const invitation = frame.getByText('Wpisz pomiary z wizyty, aby zobaczyć podsumowanie.', { exact: true });
  const summaryTabs = frame.getByRole('tablist', { name: 'Widok wyników pacjenta', exact: true });
  await expect(invitation).toBeVisible();
  await expect(summaryTabs).toBeVisible();
  await expect(finish).toBeEnabled();
  await finish.click();
  await frame.waitForFunction(({ patientId, visitId }) => {
    const visit = window.VildaHomeEncounter.state(patientId);
    return visit.mode === 'browse' && !visit.busy && visit.visitId === visitId && !!visit.snapshotId;
  }, { patientId: ids.a, visitId: consultationId }, { timeout: 30_000 });
  await expect(header.getByRole('button', { name: 'Nowa wizyta' })).toBeVisible();
  // The finished visit is read-only, so it looks like any saved visit: no tabs, no request to
  // enter measurements, and the chart in its own slot.
  await expect(summaryTabs).toBeHidden();
  await expect(invitation).toHaveCount(0);
  await expect(chart).toBeVisible();
  await expect(frame.locator('#vildaSummaryChartPanel #vildaCentileLiveMount')).toHaveCount(0);
  const decision = () => frame.evaluate(() => {
    const state = window.VildaSaveStatusIndicator.getCurrentDecision();
    return state.ready ? state.state : 'pending';
  });
  await expect.poll(decision).toBe('saved');
  const persisted = await frame.evaluate(async id => {
    const [latest] = await window.VildaVault.getPatientVisits(id);
    return { date: latest.clinicalDateISO, measured: latest.payload.user.measuredAtISO || null, stage: latest.payload.user.pubertyAssessment?.observations.G?.stage };
  }, ids.a);
  expect(persisted.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  expect(persisted.measured).toBeNull();
  expect(persisted.stage).toBe(3);
  const afterSave = await snapshots();
  expect(afterSave).toHaveLength(original.length + 1);
  expect(afterSave.filter(row => original.some(previous => previous.snapshotId === row.snapshotId))).toEqual(original);

  await header.getByRole('tab', { name: 'Analiza', exact: true }).click();
  const weight = frame.locator('#weight');
  await expect(weight).not.toBeEditable();
  await expect(frame.locator('#height')).not.toBeEditable();
  await expect(weight).toHaveValue('');
  await expect(header.locator('.gb-visit-context time')).toHaveAttribute('datetime', persisted.date);
  await expect(header.locator('.gb-visit-context [data-state-label]')).toHaveText('Wizyta');
  await expect(header.locator('.gb-visit-context [data-state-label]')).toBeVisible();
  await expect(header.locator('.gb-readonly-badge')).toHaveText('Tylko odczyt');
  await expect(header.locator('.gb-readonly-badge')).toBeVisible();
  expect(await decision()).toBe('saved');

  await frame.locator('#vhomeGrowthExpand').click();
  const growth = frame.getByRole('dialog', { name: 'Zaawansowane obliczenia wzrostowe', exact: true });
  await growth.getByRole('tab', { name: 'Dane i pomiary', exact: true }).click();
  await expect(growth.locator('[data-growth-field="advMotherHeight"]')).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(growth).toBeHidden();
  await frame.locator('#tannerToggleBtn').click();
  const puberty = frame.getByRole('dialog', { name: 'Dane pokwitaniowe', exact: true });
  await expect(puberty.locator('[data-puberty-select-axis]').first()).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(puberty).toBeHidden();

  await openNewVisit();
  await expect(header).toContainText('Nowa wizyta');
  await expect(weight).toBeEditable();
  await weight.fill('43');
  await expect.poll(decision).toBe('dirty');
  await frame.locator('#clearAllDataBtn').click();
  const guard = frame.locator('.vug[role="dialog"]');
  await expect(guard).toBeVisible();
  await guard.getByRole('button', {name:'Wróć do wizyty', exact:true}).click();
  await expect(weight).toHaveValue('43');
  const after = await frame.evaluate(id => window.VildaVault.getPatientVisits(id), ids.a);
  expect(after[0].clinicalDateISO).toBe(persisted.date);
  expect(after[0].payload.user.weight || null).toBeNull();
});

test('a mobile reminder added to an existing plan retains the active visit and its separate future due date', async ({ page }) => {
  await page.setViewportSize({width:390, height:844});
  const {frame, ids} = await prepare(page);
  await choosePatient(frame, 'Antoni');
  const plan = await frame.evaluate(patientId => window.VildaVault.mutateCarePlan({
    patientId, operationId:crypto.randomUUID(), action:'create',
    title:'Fikcyjny plan kontroli przypomnienia', goal:'Fikcyjny scenariusz mobilny'
  }), ids.a);
  expect(plan.saved).toBe(true);
  const header = frame.locator('#vhomeGabinetHeader');
  // P-NAGLOWKI-TELEFON-A: at 390 px „Nowa wizyta” is in the patient pill's popover.
  await runCardAction(frame, 'start');
  await expect.poll(() => frame.evaluate(id => window.VildaHomeEncounter.state(id).mode, ids.a)).toBe('new');
  const visit = await frame.evaluate(() => window.VildaDataImportExport.captureCurrentUserDataReadOnly().visit);
  const origin = {version:1, visitId:visit.visitId, clinicalDateISO:visit.clinicalDateISO};
  const reminderDay = new Date(visit.clinicalDateISO + 'T12:00:00Z');
  reminderDay.setUTCDate(reminderDay.getUTCDate() + 14);
  const dueDateISO = reminderDay.toISOString().slice(0, 10);
  await header.getByRole('tab', {name:'Przegląd', exact:true}).click();
  await frame.locator('#vhomePatientOverview select.vhome-b1-mobile-select').selectOption('reminders');
  await frame.locator('#vhomePatientRemindersSlot').getByRole('button', {name:'Dodaj przypomnienie', exact:true}).click();
  const dialog = page.locator('dialog.vhome-reminders-dialog');
  await dialog.getByLabel('Plan opieki (opcjonalnie)', {exact:true}).selectOption(plan.planId);
  const title = 'Fikcyjne przypomnienie planu z otwartej wizyty';
  await dialog.getByLabel('Treść przypomnienia', {exact:true}).fill(title);
  await dialog.getByLabel('Przypomnij w dniu', {exact:true}).fill(dueDateISO);
  await dialog.getByRole('button', {name:'Zapisz przypomnienie', exact:true}).click();
  const read = () => frame.evaluate(async ({patientId, title, planId, visitId}) => {
    const [notes, plan, visits] = await Promise.all([
      window.VildaVault.listPatientNotesForPatient(patientId), window.VildaVault.getCarePlan(planId),
      window.VildaVault.getPatientVisits(patientId)
    ]);
    return {note:notes.find(note => note.title === title), plan, visit:visits.find(row => row.visitId === visitId)};
  }, {patientId:ids.a, title, planId:plan.planId, visitId:visit.visitId});
  await expect.poll(async () => !!(await read()).note, {message:'Przypomnienie wybranego planu zostało zapisane'}).toBe(true);
  await expect.poll(async () => (await read()).note?.visitContext).toEqual(origin);
  const saved = await read();
  expect(saved.note).toMatchObject({patientId:ids.a, dueDateISO:dueDateISO + 'T00:00:00.000Z', careContext:{planId:plan.planId}, visitContext:origin});
  expect(saved.plan.patientId).toBe(ids.a);
  expect(saved.plan.steps.find(step => step.reminderNoteId === saved.note.id)).toMatchObject({reminderNoteId:saved.note.id, reminderDateISO:dueDateISO});
  expect(saved.plan.log.find(entry => entry.text?.includes(title))?.visitContext).toEqual(origin);
  expect(saved.plan.visitContext).toBeUndefined();
  expect(saved.visit).toMatchObject({patientId:ids.a, visitId:visit.visitId, clinicalDateISO:visit.clinicalDateISO});
  expect(dueDateISO).not.toBe(visit.clinicalDateISO);
});

test('saved Gabinet measurements keep Growth and clinical tools read-only until an explicit new or edit visit', async ({ page }) => {
  const { frame, ids } = await prepare(page);
  await choosePatient(frame, 'Antoni');
  const header = frame.locator('#vhomeGabinetHeader');
  const stored = () => frame.evaluate(async id => ({
    snapshots: (await window.VildaVault.getPatient(id)).snapshots,
    visits: await window.VildaVault.getPatientVisits(id),
  }), ids.a);
  const working = () => frame.evaluate(() => {
    const payload = window.VildaDataImportExport.captureCurrentUserDataReadOnly();
    const session = window.VildaPersistence.readMainSession();
    delete payload.timestampISO;
    if (session) delete session.timestampISO;
    return { payload, session };
  });
  const archived = await stored();
  await header.getByRole('tab', { name: 'Analiza', exact: true }).click();
  await expect(frame.locator('#height')).toHaveValue('158');
  await expect(frame.locator('#weight')).toHaveValue('46');
  await expect.poll(() => frame.evaluate(id => window.VildaHomeEncounter.state(id).mode, ids.a)).toBe('browse');
  const before = await working();
  async function growthData() {
    await frame.locator('#vhomeGrowthExpand').click();
    const dialog = frame.locator('#vhomeGrowthDialog');
    await expect(dialog).toBeVisible();
    await dialog.getByRole('tab', { name: 'Dane i pomiary', exact: true }).click();
    return dialog;
  }
  async function tool(id) {
    const toggle = frame.locator('#vhomeOtherToolsToggle');
    if (await toggle.getAttribute('aria-expanded') === 'false') await toggle.click();
    await frame.locator(`[data-home-tool="${id}"]`).click();
    const dialog = frame.locator('#vhomeToolDialog');
    await expect(dialog).toBeVisible();
    return { dialog, fields: dialog.frameLocator('iframe[data-home-tool-draft]') };
  }
  const readonlyGrowth = await growthData();
  await expect(readonlyGrowth.locator('[data-growth-field="advBoneAge"]')).toBeDisabled();
  await expect(readonlyGrowth.locator('[data-growth-field="advMotherHeight"]')).toBeDisabled();
  await expect(readonlyGrowth.locator('[data-growth-history-field]').first()).toBeVisible();
  await expect(readonlyGrowth.locator('[data-growth-history-field]:enabled')).toHaveCount(0);
  await expect(readonlyGrowth.locator('[data-growth-calendar]')).toHaveCount(0);
  await expect(readonlyGrowth.getByRole('button', { name: '+ Dodaj pomiar', exact: true })).toBeDisabled();
  await expect(readonlyGrowth.locator('.vhome-growth-remove:enabled')).toHaveCount(0);
  await expect(readonlyGrowth.locator('.vhome-dialog-apply')).toBeHidden();
  await readonlyGrowth.getByRole('tab', { name: 'Analiza', exact: true }).click();
  const metrics = readonlyGrowth.locator('[data-growth-metric]');
  await expect(metrics).toHaveCount(3);
  for (const metric of await metrics.all()) await expect(metric).toHaveCSS('backdrop-filter', 'none');
  const weight = metrics.and(readonlyGrowth.getByRole('button', { name: 'Waga', exact: true }));
  await weight.click();
  await expect(weight).toHaveAttribute('aria-pressed', 'true');
  await expect(readonlyGrowth.locator('.vhome-a2-reading')).toContainText('46 kg');
  await readonlyGrowth.locator('.vhome-dialog-cancel').click();
  for (const id of ['whr', 'respiration']) {
    const { dialog, fields } = await tool(id);
    const input = fields.locator('.vhome-tool-fields input, .vhome-tool-fields select');
    expect(await input.count()).toBeGreaterThan(0);
    for (const field of await input.all()) await expect(field).toBeDisabled();
    await expect(dialog.locator('.vhome-dialog-apply')).toBeHidden();
    await dialog.locator('.vhome-dialog-cancel').click();
  }
  expect(await working()).toEqual(before);
  expect(await stored()).toEqual(archived);

  let visitId;
  for (const [mode, boneAge, waist, hip] of [['new', '11.5', '70', '80'], ['edit', '12', '71', '81']]) {
    if (mode === 'new') {
      await header.getByRole('button', { name: 'Nowa wizyta', exact: true }).click();
    } else {
      await header.getByRole('button', { name: 'Opcje', exact: true }).click();
      await header.getByRole('button', { name: /^Edytuj wizytę z / }).click();
    }
    // Check the accepted transition in the page; an expensive native restore
    // can delay protocol round-trips even after the single click was accepted.
    await frame.waitForFunction(({ id, mode }) => window.VildaHomeEncounter.state(id).mode === mode,
      { id: ids.a, mode }, { timeout: 0 });
    const activeId = await frame.evaluate(id => window.VildaHomeEncounter.state(id).visitId, ids.a);
    if (mode === 'new') visitId = activeId;
    else expect(activeId).toBe(visitId);
    await header.getByRole('tab', { name: 'Analiza', exact: true }).click();
    const growth = await growthData();
    const bone = growth.locator('[data-growth-field="advBoneAge"]');
    await expect(bone).toBeEditable();
    // Najnowszy pomiar pochodzi z poprzedniej wizyty. Jego wiek wynika
    // z daty urodzenia i dnia pomiaru, który można zmienić w kalendarzu.
    const dated = growth.locator('[data-growth-source-index]').first();
    await expect(dated.getByRole('button', { name: 'Zmień datę pomiaru 17.06.2026', exact: true })).toBeEnabled();
    for (const [index, value] of ['13', '0'].entries()) {
      const age = dated.locator(`[data-growth-history-field="${index}"]`);
      await expect(age).toHaveValue(value);
      await expect(age).toHaveJSProperty('readOnly', true);
    }
    await expect(dated.locator('[data-growth-history-field="2"]')).toBeEditable();
    await expect(dated.locator('[data-growth-history-field="3"]')).toBeEditable();
    const manual = growth.locator('[data-growth-source-index]:has([data-growth-calendar][aria-label="Wybierz datę pomiaru"])');
    await expect(manual).toHaveCount(4);
    await expect(manual.first().locator('[data-growth-history-field="0"]')).toBeEditable();
    await expect(manual.first().locator('[data-growth-history-field="1"]')).toBeEditable();
    await expect(growth.getByRole('button', { name: '+ Dodaj pomiar', exact: true })).toBeEnabled();
    await bone.fill(boneAge);
    await growth.locator('.vhome-dialog-apply').click();
    await expect(growth).toBeHidden();
    const { dialog, fields } = await tool('whr');
    const waistField = fields.getByRole('spinbutton', { name: 'Obwód talii · cm', exact: true });
    await expect(waistField).toBeEditable();
    await waistField.fill(waist);
    await fields.getByRole('spinbutton', { name: 'Obwód bioder · cm', exact: true }).fill(hip);
    await dialog.locator('.vhome-dialog-apply').click();
    await expect(dialog).toBeHidden();
    await expect.poll(() => frame.evaluate(() => {
      const session = window.VildaPersistence.readMainSession();
      return [session?.advanced?.boneAgeYears, session?.user?.waist, session?.user?.hip];
    })).toEqual([Number(boneAge), Number(waist), Number(hip)]);
    const beforeSave = await stored();
    expect(beforeSave.snapshots.filter(row => row.payload?.visit?.visitId !== visitId)).toEqual(archived.snapshots);
    expect(beforeSave.visits.filter(row => row.visitId !== visitId)).toEqual(archived.visits);
    await header.getByRole('button', { name: 'Zakończ wizytę', exact: true }).click();
    await expect(header.getByRole('button', { name: 'Nowa wizyta', exact: true })).toBeVisible({ timeout: 15_000 });
    await expect.poll(() => frame.evaluate(id => window.VildaHomeEncounter.state(id).mode, ids.a)).toBe('browse');
    const after = await stored();
    expect(after.snapshots).toHaveLength(archived.snapshots.length + 1);
    expect(after.snapshots.filter(row => row.payload?.visit?.visitId !== visitId)).toEqual(archived.snapshots);
    expect(after.visits.filter(row => row.visitId !== visitId)).toEqual(archived.visits);
    const saved = after.visits.find(row => row.visitId === visitId);
    expect(saved.payload.advanced.boneAgeYears).toBe(Number(boneAge));
    expect(saved.payload.user).toMatchObject({ waist: Number(waist), hip: Number(hip) });
  }
});
