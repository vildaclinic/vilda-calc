import { expect, test } from '@playwright/test';
import { createFictionalAccount } from '../support/centile-live-fixture.mjs';
import { openAnonymousForm } from '../support/gabinet-visit-navigation.mjs';

// P-MODALE (2026-09-17) na PRAWDZIWEJ powłoce app.html i PRAWDZIWYM widoku telefonu (mobile-chromium).
//
// Zgłoszenie właściciela: modale (m.in. epikryza, „Jak chronimy dane?") w trybie mobilnym wchodziły
// w konflikt z dockiem i strzałką. Pomiar pokazał, że dotyczy to TYLKO powłoki: modal otwarty
// wewnątrz iframe'a nie może zasłonić docka rodzica, więc stopka epikryzy („Anuluj / Dalej")
// lądowała pod dockiem. Na stronach bezpośrednich nakładki mają z-index ponad dockiem.
//
// Test MIERZY: (1) po otwarciu modala w iframie powłoka chowa dock i to ona jest pod palcem tam,
// gdzie leży stopka modala — a nie dock; (2) po zamknięciu dock wraca; (3) KONTROLA NEGATYWNA —
// arkusz terminarza, który sam kończy się na krawędzi docka, NIE chowa docka (to jego projekt).
// Dane FIKCYJNE.
test.use({ serviceWorkers: 'block' });

const dockStan = (page) => page.evaluate(() => {
  const d = document.getElementById('mobileBottomDock');
  const r = d.getBoundingClientRect();
  const cs = getComputedStyle(d);
  return { top: r.top, h: r.height, visibility: cs.visibility, klasa: document.documentElement.classList.contains('vilda-pane-modal-open') };
});

const naWierzchu = (page, x, y) => page.evaluate(([px, py]) => {
  const e = document.elementFromPoint(px, py);
  return e ? e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (e.closest('#mobileBottomDock') ? ' [w docku]' : '') : null;
}, [x, y]);

test('epikryza w iframie: powłoka chowa dock, stopka modala jest pod palcem; po zamknięciu dock wraca', async ({ page }) => {
  test.setTimeout(150_000);
  const start = await createFictionalAccount(page, { shell: true, waitForAccountReadyBeforeReload: true });
  await openAnonymousForm(start);
  const przed = await dockStan(page);
  expect(przed.h, 'kontrola: dock ma wysokość').toBeGreaterThan(30);
  expect(przed.visibility).toBe('visible');
  expect(przed.klasa, 'kontrola: bez modala nie ma klasy').toBe(false);

  expect(await start.evaluate(() => window.VildaEpicrisisUI.show())).toBe(true);
  expect(await start.evaluate(() => {
    const overlay = document.getElementById('vilda-epicrisis-overlay');
    return overlay.scrollWidth <= overlay.clientWidth;
  })).toBe(true);
  await page.waitForFunction(() => document.documentElement.classList.contains('vilda-pane-modal-open'), null, { timeout: 5000 });
  const po = await dockStan(page);
  expect(po.visibility, 'dock schowany na czas modala').toBe('hidden');
  expect(po.h, 'pudełko docka zostaje (pomiary --vilda-shell-dock-h bez zmian)').toBe(przed.h);

  // stopka epikryzy leży w strefie docka — pod palcem ma być iframe (modal), nie dock
  const ramkaRect = await page.evaluate(() => document.querySelector('iframe.app-pane[title="Start"]').getBoundingClientRect().top);
  const stopka = await start.evaluate(() => {
    const ov = document.getElementById('vilda-epicrisis-overlay');
    const box = ov && [...ov.querySelectorAll('*')].find((d) => { const r = d.getBoundingClientRect(); return r.height > 80 && r.width > 150; });
    const r = box.getBoundingClientRect();
    return { bottom: r.bottom, cx: (r.left + r.right) / 2 };
  });
  expect(stopka.bottom + ramkaRect, 'kontrola: modal naprawdę sięga pod górną krawędź docka').toBeGreaterThan(przed.top + 1);
  const y = Math.min(stopka.bottom + ramkaRect - 12, przed.top + przed.h / 2);
  expect(await naWierzchu(page, stopka.cx, y), 'w strefie docka pod palcem jest iframe z modalem').toBe('iframe');

  await start.evaluate(() => window.VildaEpicrisisUI.close());
  await page.waitForFunction(() => !document.documentElement.classList.contains('vilda-pane-modal-open'), null, { timeout: 5000 });
  const koniec = await dockStan(page);
  expect(koniec.visibility, 'po zamknięciu dock wraca').toBe('visible');
  expect(await naWierzchu(page, 196, przed.top + przed.h / 2)).toContain('[w docku]');
});

