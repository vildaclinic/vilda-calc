// Steruje wyłącznie momentem przyjęcia DOB. Oryginalne funkcje produkcyjne,
// zdarzenia, zegar, obliczenia i pozostałe timery wykonują się bez zmian.
export function prepareDobRestoreGate() {
  const key = 'e2e-delay-dob-restore';
  let paused = window.sessionStorage.getItem(key) === '1';
  const pending = [];
  let dateCalls = 0;
  let wrappedModel;

  function wrapSessionDate() {
    const model = window.VildaDobAge;
    if (!paused || !model || wrappedModel === model) return;
    wrappedModel = model;
    const native = model.setFromSession;
    model.setFromSession = function (...args) {
      if (!paused) return native.apply(this, args);
      dateCalls++;
      pending.push(() => native.apply(this, args));
      return false;
    };
  }
  document.addEventListener('DOMContentLoaded', wrapSessionDate, { once: true });
  const originalTimeout = window.setTimeout;
  window.setTimeout = function (callback, delay, ...args) {
    if (paused && typeof callback === 'function' && callback.name === 'przyjmijIOglos') {
      pending.push(() => callback.apply(window, args));
      return originalTimeout.call(window, () => {}, delay);
    }
    return originalTimeout.call(window, callback, delay, ...args);
  };

  window.__vildaDobRestoreGate = {
    pause() {
      paused = true;
      window.sessionStorage.setItem(key, '1');
      wrapSessionDate();
    },
    release() {
      paused = false;
      dateCalls = 0;
      window.sessionStorage.removeItem(key);
      const count = pending.length;
      while (pending.length) pending.shift()();
      return count;
    },
    pending: () => pending.length,
    pendingSessionDate: () => dateCalls,
  };
}
