import { expect } from '@playwright/test';

// P-PRO-HISTORY (#1362): Steroidy, HOMA-IR i Cukrzyca czytają szkic wizyty konta
// PRO tylko przy rozstrzygniętym planie, a ponownie dopiero przy zdarzeniu sesji
// (vilda:auth-boot-settled, vilda:session-changed, focus, pokazanie panelu).
// Prawdziwy podpisany token PRO nowy dokument sprawdza sam, zaraz po otwarciu
// sejfu i wczytaniu vilda_pro_access.js. Fikcyjny plan zapisany w profilu
// potwierdzamy w tej samej chwili: w nowym dokumencie wskazanego panelu, przy
// vilda:auth-boot-settled albo zaraz po późniejszym wczytaniu modułu planu.
// Wymaga fixturePreferences z planem PRO.
const zarejestrowane = new WeakSet();

export async function planPaneluPrzyStarcie(page, sciezki) {
  if (zarejestrowane.has(page)) return;
  zarejestrowane.add(page);
  await page.addInitScript(paths => {
    if (window === window.top) return;
    const potwierdz = () => {
      const access = window.VildaProAccess;
      if (!window.useFictionalPlan || !access || !window.VildaVault?.isUnlocked()) return false;
      const plan = access.getSnapshot();
      window.useFictionalPlan(access);
      if (plan?.plan !== 'pro' || !access.hasAccess()) {
        window.__vildaPlanPrzyStarcie = 'brak-planu';
        return true;
      }
      document.dispatchEvent(new CustomEvent('vildaProAccessChanged', { detail: plan }));
      window.__vildaPlanPrzyStarcie = window.VildaGrowthMode?.pro() ? 'pro' : 'pending';
      return true;
    };
    // Ramka powłoki zaczyna od about:blank i zachowuje obiekt window,
    // więc ścieżkę sprawdzamy dopiero w chwili zdarzenia.
    window.addEventListener('vilda:auth-boot-settled', () => {
      if (!paths.some(path => location.pathname.endsWith('/' + path)) || potwierdz()) return;
      // Moduł planu bywa doczytywany po starcie konta (np. Cukrzyca).
      const timer = setInterval(() => { if (potwierdz()) clearInterval(timer); }, 25);
      setTimeout(() => clearInterval(timer), 15_000);
    }, true);
  }, sciezki);
}

export async function oczekujPlanuPanelu(frame) {
  await expect.poll(() => frame.evaluate(() => window.__vildaPlanPrzyStarcie ?? null),
    { message: 'fikcyjny plan PRO potwierdzony przy starcie panelu' }).toBe('pro');
}
