import { expect } from '@playwright/test';

export function installOwnerTimers() {
  if (window.__ownerTimers) return;
  // A native patient load schedules the owner's 3200ms mirror replay. Its
  // real change events also queue main/shared persistence and status work.
  // Observe their completion without holding, flushing or retiming callbacks.
  const pending = new Set();
  const setTimer = window.setTimeout.bind(window), clearTimer = window.clearTimeout.bind(window);
  const probe = window.__ownerTimers = { pending: () => pending.size, completed: 0 };
  window.setTimeout = function (callback, delay, ...args) {
    const ms = Number(delay);
    if (typeof callback !== 'function' || ![120, 250, 300, 400, 3200].includes(ms)) return setTimer(callback, delay, ...args);
    const stack = new Error().stack || '';
    const replay = ms === 3200 && /\/custom-fixes\.js(?:\?|:)/.test(stack);
    const followup = ([120, 250].includes(ms) && /\/vilda_persist_runtime\.js(?:\?|:)/.test(stack))
      || (ms === 300 && /\/vilda_data_import_export\.js(?:\?|:)/.test(stack))
      || (ms === 400 && /\/vilda_save_status_indicator\.js(?:\?|:)/.test(stack));
    if (!replay && !followup) return setTimer(callback, delay, ...args);
    const id = setTimer(function () {
      try { return callback.apply(this, args); }
      finally {
        pending.delete(id);
        if (replay) probe.completed++;
      }
    }, delay);
    pending.add(id);
    return id;
  };
  window.clearTimeout = function (id) { pending.delete(id); return clearTimer(id); };
}

export async function observeOwnerTimers(frame) {
  await frame.evaluate(installOwnerTimers);
}

export async function waitForOwnerTimers(frame) {
  await frame.waitForFunction(() => window.__ownerTimers.completed > 0 && window.__ownerTimers.pending() === 0,
    undefined, { timeout: 30_000 });
}

// A clean preview preserves the entire snapshot, including the copy token.
// Explicitly writing the form must mint a *new* token for this same visit.
// The generation, patient, visit, activity and every clinical value still count.
export function expectNewCopy(before, after) {
  const marker = before.session._vildaVisitDraft;
  const copy = after.session._vildaVisitDraft.copy;
  expect(marker.base).toMatch(/^[a-f0-9]{32}$/);
  expect(marker.copy).toMatch(/^[a-f0-9]{32}$/);
  expect(copy).toMatch(/^[a-f0-9]{32}$/);
  expect(copy).not.toBe(marker.copy);
  expect(copy).not.toBe(marker.base);
  expect(after).toEqual({ ...before, session: { ...before.session, _vildaVisitDraft: { ...marker, copy } } });
}
