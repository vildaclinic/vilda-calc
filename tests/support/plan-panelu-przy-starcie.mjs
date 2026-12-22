import { expect } from '@playwright/test';

// P-PRO-HISTORY (#1362): Steroidy, HOMA-IR i Cukrzyca czytają szkic wizyty konta
// PRO tylko przy rozstrzygniętym planie, a ponownie dopiero przy zdarzeniu sesji
// (m.in. vilda:auth-boot-settled, vilda:session-changed, pageshow, focus, pokazanie
// panelu; Cukrzyca także przy vilda:growth-mode-changed).
// Prawdziwy podpisany token PRO nowy dokument weryfikuje asynchronicznie, już po
// vilda:auth-boot-settled. Steroidy i HOMA-IR nie słuchają vilda:growth-mode-changed,
// więc przy prawdziwym tokenie wizytę wczytują dopiero przy pageshow albo focus.
// Ten pomocnik potwierdza fikcyjny plan zapisany w profilu wcześniej, synchronicznie:
// w fazie przechwytywania vilda:auth-boot-settled (przed obsługą zdarzenia w panelu)
// w nowym dokumencie wskazanego panelu albo zaraz po późniejszym wczytaniu modułu
// planu. Ścieżki z planem rozstrzygniętym po vilda:auth-boot-settled nie sprawdza.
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
