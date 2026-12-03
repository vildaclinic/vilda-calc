// Playwright installs this helper only in synthetic browser profiles. A test must
// explicitly choose the fictional provider before an unsigned plan grants access.
export function exposeFictionalPlan() {
  if (window.useFictionalPlan) return;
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
