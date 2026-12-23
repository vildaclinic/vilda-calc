// Playwright installs this helper only in synthetic browser profiles. A test must
// explicitly choose the fictional provider before an unsigned plan grants access.
export function exposeFictionalPlan() {
  if (window.useFictionalPlan) return;
  // Fikcyjny plan nie ma tokenu, więc wewnętrzny weryfikator vilda_pro_access.js (focus, visibilitychange,
  // storage) liczy „unknown” i np. przy pierwszym focusie okna rozsyła vildaProAccessChanged {state:'unknown'},
  // choć plan się nie zmienił; Baza pacjentów przerysowuje wtedy wiersze pod kliknięciem. Zweryfikowany token
  // ogłasza „pro” raz i potem milczy. Dlatego po pierwszym ogłoszeniu aktywnego fikcyjnego planu w dokumencie
  // zatrzymujemy (przechwytywaniem na window) tylko takie sprzeczne zgłoszenia weryfikatora. Zdarzenia bez
  // `state` (setPlan, invalidateCache, dispatchEvent testów) i wszystkie przy nieaktywnym planie przechodzą.
  const providers = new WeakMap();
  let announced = false;
  window.addEventListener('vildaProAccessChanged', event => {
    const access = window.VildaProAccess, active = access && providers.get(access);
    if (!active || access.hasAccess !== active || !active()) { announced = false; return; }
    const state = event.detail?.state;
    if (announced && state !== undefined && state !== 'pro') event.stopImmediatePropagation();
    else announced = true;
  }, true);
  // Seed a template on a fictional paid account, then return to the plan the
  // scenario is exercising (including free and unconfirmed). No plan is saved.
  window.saveFictionalLibraryNote = async note => {
    const vault = window.VildaVault, previous = window.VildaProAccess;
    const userId = vault.getCurrentUser()?.userId;
    if (!userId) throw new Error('Unlock the fictional template owner before seeding.');
    const plan = { userId, plan: 'pro', validUntil: new Date(Date.now() + 3600000).toISOString() };
    const access = window.useFictionalPlan({ getSnapshot: () => plan });
    window.VildaProAccess = access;
    try { return await vault.saveNote(note); }
    finally {
      if (previous === undefined) delete window.VildaProAccess;
      else window.VildaProAccess = previous;
    }
  };
  window.useFictionalPlan = (access = window.VildaProAccess) => {
    const currentUser = () => window.VildaVault?.isUnlocked() && window.VildaVault.getCurrentUser()?.userId;
    if (!access) {
      // The vault-only harness deliberately omits the presentation module.
      let snapshot;
      access = window.VildaProAccess = {
        setPlan(plan, validUntil) { snapshot = { plan, validUntil, userId: currentUser() }; },
        getSnapshot() { return snapshot; },
      };
    }
    const active = () => {
      const user = currentUser(), plan = access.getSnapshot();
      return Boolean(user && plan?.userId === user && plan.plan === 'pro' && Date.parse(plan.validUntil) > Date.now());
    };
    access.hasAccess = active;
    access.ensureEntitled = async () => active();
    access.getDisplayState = () => active() ? 'pro' : 'free';
    access.proDisplayHint = active;
    providers.set(access, active);
    return access;
  };
}

const installed = new WeakSet();
export async function registerFictionalPlan(context) {
  if (installed.has(context)) return;
  await context.addInitScript(exposeFictionalPlan);
  installed.add(context);
}

export async function prepareFictionalPlan({ context }) {
  await registerFictionalPlan(context);
}
