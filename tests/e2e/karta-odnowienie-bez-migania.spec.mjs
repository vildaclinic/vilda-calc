import { expect, test } from '@playwright/test';
import { fictionalCareCloud } from '../support/care-plans-sync-fixture.mjs';
import { createFictionalVault } from '../support/centile-live-fixture.mjs';
import { openPatientOverview } from '../support/gabinet-visit-navigation.mjs';
import { openPatientDocuments } from '../support/patient-documents-ui.mjs';

test.setTimeout(150_000);

// Śledzimy oryginalne elementy i ich przodków aż do powłoki. Same asercje
// końcowe przepuszczałyby ukrycie karty i przywrócenie jej w następnej klatce.
function observe(focused, panel) {
  const vault = window.VildaVault;
  const key = 'vilda-pro-token-v1:' + vault.getCurrentUser().userId;
  const previous = localStorage.getItem(key);
  const nodes = new Set();
  for (const root of [focused, document.querySelector(panel), document.querySelector('.vhome-native-patient-card'),
    document.querySelector('#vhomeGabinetHeader'), window.frameElement]) {
    if (!root) throw new Error('Brak obserwowanego elementu karty');
    for (let node = root; node; node = node.parentElement) nodes.add(node);
  }
  const problems = new Set();
  const blur = () => problems.add('utrata fokusu');
  focused.addEventListener('blur', blur);
  function inspect() {
    if (document.activeElement !== focused || parent.document.activeElement !== window.frameElement) blur();
    for (const node of nodes) {
      const style = node.ownerDocument.defaultView.getComputedStyle(node);
      const name = node.id || node.localName;
      if (!node.isConnected) problems.add('odłączenie ' + name);
      if (node.inert || node.hidden || style.display === 'none' || style.visibility !== 'visible') problems.add('ukrycie ' + name);
      if (style.opacity !== '1') problems.add('przezroczystość ' + name);
    }
  }
  const observer = new MutationObserver(records => {
    for (const record of records) {
      for (const removed of record.removedNodes) if (nodes.has(removed)) problems.add('wymiana elementu');
      // Również ustawienie i zdjęcie osłony w tym samym obrocie pętli.
      if (record.attributeName === 'inert' || record.attributeName === 'hidden') problems.add(record.attributeName);
      if (record.attributeName === 'style' && /(?:^|;)\s*opacity:\s*0\b/.test(record.oldValue)) problems.add('chwilowa przezroczystość');
    }
    inspect();
  });
  for (const node of nodes) observer.observe(node, { childList: true, attributeOldValue: true,
    attributeFilter: ['class', 'style', 'hidden', 'inert'] });

  let replacement, waiting = 0;
  const probe = window.cardProbe = { frames: 0, received: false };
  function sample() {
    inspect();
    if (waiting) probe.frames++;
    probe.tick = requestAnimationFrame(sample);
  }
  sample();
  function received(event) {
    if (event.key === key && event.oldValue === previous && event.newValue && event.newValue !== previous &&
      new URL(event.url).pathname === '/app.html') {
      replacement = event.newValue;
      probe.received = true;
    }
  }
  window.addEventListener('storage', received);
  const slot = vault.getEntitlementSlotId;
  vault.getEntitlementSlotId = async function (...args) {
    const value = await slot.apply(this, args);
    waiting++;
    await new Promise(resolve => { setTimeout(resolve, 480); });
    waiting--;
    return value;
  };
  probe.finish = async () => {
    await new Promise(resolve => { requestAnimationFrame(() => requestAnimationFrame(resolve)); });
    cancelAnimationFrame(probe.tick);
    observer.disconnect();
    focused.removeEventListener('blur', blur);
    window.removeEventListener('storage', received);
    vault.getEntitlementSlotId = slot;
    const token = localStorage.getItem(key);
    const verified = await window.VildaProAccess.verifyToken(token, await vault.getEntitlementSlotId());
    return { frames: probe.frames, problems: [...problems],
      accepted: token === replacement && verified.valid && window.VildaProAccess.hasAccess() };
  };
}

for (const [view, rate] of [['Leczenie', 6], ['Epikryza', 4]]) {
  test(`${view} bez migania przy odnowieniu PRO z powłoki (CPU ${rate}×)`, async ({ page }) => {
    await fictionalCareCloud().attach(page.context());
    const { frame, ids } = await createFictionalVault(page, {
      shell: true, pro: false, waitForAccountReadyBeforeReload: true,
    });
    for (const owner of [page, frame]) await owner.waitForFunction(() => window.VildaProAccess.hasAccess());
    await openPatientOverview(frame, ids.a);
    const read = () => frame.evaluate(id => Promise.all([
      window.VildaVault.getPatient(id), window.VildaVault.listPatientNotesForPatient(id),
    ]), ids.a);
    const before = await read();
    const epicrisis = view === 'Epikryza';
    const panel = epicrisis ? '#vilda-epicrisis-overlay' : '[data-treatment-root]';
    const target = frame.locator(epicrisis ? '#epi-birth-weight' : '#vhomePatientOverview .vhome-b1-nav [data-tab="treatment"]');
    if (epicrisis) {
      const docs = await openPatientDocuments(page);
      await docs.locator('[data-patient-documents-epicrisis]').click();
      await frame.locator(panel).getByRole('button', { name: /Dalej/ }).click();
      await target.fill('1234');
    } else await target.click();
    await expect(frame.locator(panel)).toBeVisible();
    await expect(target).toBeFocused();
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate });
    try {
      await target.evaluate(observe, panel);
      expect(await page.evaluate(() => window.VildaProAccess.refreshEntitlement())).toEqual({ ok: true, plan: 'pro' });
      await frame.waitForFunction(() => window.cardProbe.received && window.VildaProAccess.hasAccess(), null, { timeout: 20_000 });
      const result = await frame.evaluate(() => window.cardProbe.finish());
      expect(result.accepted).toBe(true);
      expect(result.frames).toBeGreaterThan(0);
      expect(await page.evaluate(() => window.VildaProAccess.hasAccess())).toBe(true);
      expect(result.problems).toEqual([]);
    } finally {
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    }
    await expect(target).toBeFocused();
    if (epicrisis) await expect(target).toHaveValue('1234');
    else await expect(target).toHaveAttribute('aria-selected', 'true');
    expect(await read()).toEqual(before);
  });
}
