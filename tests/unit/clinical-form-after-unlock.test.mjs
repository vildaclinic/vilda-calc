import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { describe, expect, it, vi } from 'vitest';

function sourceBetween(file, start, end) {
  const source = readFileSync(new URL('../../' + file, import.meta.url), 'utf8');
  const first = source.indexOf(start), last = source.indexOf(end, first + start.length);
  if (first < 0 || last < first || source.indexOf(start, first + start.length) >= 0) throw Error(file);
  return source.slice(first, last);
}

const formGate = sourceBetween('vilda_auth_ui.js', 'var freshLoginForm = null;', 'function qa(');
function gate({ inert = false, mounted = true, calculator = 'calcForm' } = {}) {
  const form = { inert, isConnected: true };
  const state = { user: 'fictional-a', now: 0 };
  const timers = new Map();
  const view = Object.assign(new EventTarget(), {
    document: { getElementById: id => id === calculator && mounted ? form : null },
    VildaPersistence: { isClearInProgress: () => state.now < view.__vildaPersistClearUntil },
    __vildaPersistClearUntil: 1500,
    setTimeout(fn, delay) { timers.set(fn, delay); return fn; },
    clearTimeout(fn) { timers.delete(fn); },
  });
  const api = vm.runInNewContext(formGate + '({hold:holdFreshLoginForm,release:releaseFreshLoginForm})', {
    i: view, jt: () => ({ getCurrentUser: () => ({ userId: state.user }) }), Date: { now: () => state.now },
  });
  return { form, state, timers, view, ...api };
}

describe('Editing after local credential verification', () => {
  it.each(['calcForm', 'clcrForm'])('blocks %s through an extended reset, then restores interaction', calculator => {
    const e = gate({ calculator });
    e.hold();
    expect(e.form.inert).toBe(true);
    const [update, delay] = [...e.timers.entries()][0];
    expect(delay).toBe(1500);
    e.state.now = 1500;
    e.view.__vildaPersistClearUntil = 2400;
    update();
    expect(e.timers.get(update)).toBe(900);
    expect(e.form.inert).toBe(true);
    e.state.now = 2600;
    update();
    expect(e.form.inert).toBe(false);
  });

  it('an earlier deadline cannot release the next owner, and pagehide drops the timer', () => {
    const e = gate();
    e.hold();
    const [earlier] = e.timers.keys();
    e.release();
    e.state.user = 'fictional-b';
    e.hold();
    earlier();
    expect(e.form.inert).toBe(true);
    e.view.dispatchEvent(new Event('pagehide'));
    expect(e.form.inert).toBe(false);
    expect(e.timers.size).toBe(0);
  });

  it('leaves a separately disabled or absent form alone', () => {
    for (const options of [{ inert: true }, { mounted: false }]) {
      const e = gate(options);
      e.hold();
      e.release();
      expect(e.form.inert).toBe(options.inert === true);
      expect(e.timers.size).toBe(0);
    }
  });
});

const birthDate = sourceBetween('vilda_persist_runtime.js', 'function flushEnteredBirthDate(', 'function comparisonRestorePending(');
it('commits only a valid, owned calendar edit or an explicit clear before navigation', () => {
  const input = { id: 'dobInput', value: '15-06-2015' }, clear = { closest: id => id === '#dobClear' };
  const handlers = {}, write = vi.fn(), flush = vi.fn();
  let current = true;
  vm.runInNewContext(birthDate, {
    document: { getElementById: () => input, addEventListener: (name, fn) => { handlers[name] = fn; } },
    window: { VildaDobAge: { parseDobInput: raw => ({ status: raw === '15-06-2015' ? 'ok' : 'incomplete' }) } },
    Pp_przyjmij: () => current, ce: write, x: flush,
  });
  const change = trusted => handlers.input({type:'input', target:input, isTrusted:trusted});
  change(false);
  current = false;
  change(true);
  current = true;
  input.value = '15-';
  change(true);
  input.value = '15-06-2015';
  input.readOnly = true;
  change(true);
  input.readOnly = false;
  handlers.click({type:'click', target:clear, isTrusted:true});
  expect(flush).not.toHaveBeenCalled();
  change(true);
  input.value = '';
  handlers.click({type:'click', target:clear, isTrusted:true});
  expect(write).toHaveBeenCalledTimes(2);
  expect(flush.mock.calls).toEqual([[{force:true}], [{force:true}]]);
});
