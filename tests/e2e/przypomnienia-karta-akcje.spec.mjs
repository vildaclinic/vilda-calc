import { fixturePreferences } from '../support/centile-live-fixture.mjs';
import { withPreviousHomeRelease } from '../support/home-rollout-server.mjs';
import { openReminders } from '../support/reminders-header-fixture.mjs';
import { expect, test } from '../support/test-czas.mjs';

// Karta „Przypomnienia” obok głównego formularza (index.html, vilda_auth_ui.js) — życzenie
// właściciela 2026-09-11: pozycja karty była tylko napisem („Obserwacja — Umówić densytometr…”),
// bez podglądu pełnej treści i bez akcji; akcje (Otwórz kartę pacjenta / Zrobione / Przełóż… /
// Nie zgłosił się) istniały wyłącznie w widoku pełnoekranowym, pod długim naciśnięciem albo „⋮”.
// Teraz (wariant A, wybór właściciela 2026-09-12): klik w pozycję ORAZ przycisk „⋮” przy pozycji
// otwierają to samo okno na środku ekranu — pełna treść zdarzenia i przyciski akcji z tego samego
// silnika co widok pełnoekranowy (remAkcje). Pierwsze wydanie wpisało style do bloku
// @media (max-width:699px), więc na komputerze okno lądowało nieostylowane na dole strony —
// stąd asercje geometrii (rozmiar „⋮”, position:fixed, wyśrodkowanie) przy szerokości 1440 px.
test.use({ serviceWorkers: 'block' });

const previousCardTest = test.extend({baseURL:withPreviousHomeRelease});

const HASLO = 'E2e#RemKarta!26aa';
const DLUGA_TRESC =
  'Umówić densytometrię w Pracowni Densytometrii (budynek C, II piętro), skierowanie w teczce. ' +
  'Przed badaniem odstawić wapń na 24 h. Wynik omówić z rodzicami na następnej wizycie, ' +
  'porównać z poprzednim badaniem z marca.';

// Daty liczy PRZEGLĄDARKA (test-czas.mjs może trzymać jej zegar w innym dniu niż Node).
const dataWPrzegladarce = (page, przesuniecieDni) => page.evaluate((n) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  const p = (x) => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}, przesuniecieDni);

async function otworzZDanymi(page, previous = false) {
  if (!previous) await fixturePreferences(page);
  await page.addInitScript(() => {
    try {
      window.localStorage.setItem(
        'vilda-terms-accepted-v1',
        JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() }),
      );
      // Dzienny modal przypomnień nie ma przechwytywać kliknięć.
      const d = new Date();
      const p = (n) => String(n).padStart(2, '0');
      const t = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
      window.localStorage.setItem('vilda-reminders-shown-v1', `${t}|${Date.now()}`);
      window.localStorage.setItem('vilda-reminders-closed-v1', `${t}|${Date.now()}`);
    } catch (_) { /* brak storage — pomiń */ }
  });
  await page.goto('/index.html', { waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.VildaVault));
  const zalegla = await dataWPrzegladarce(page, -3);
  const dzis = await dataWPrzegladarce(page, 0);
  await page.evaluate((pw) => window.VildaVault.createUser(pw, { label: 'e2e', iterations: 10000 }), HASLO);
  // Sejf przyjmuje zapis pacjenta dopiero po ustaleniu planu konta (P-PRO-HISTORY, #1362):
  // nowe konto bez planu zapisuje po zamontowaniu formularza Free. Bramkę PRO karty podmieniamy
  // dopiero po przeładowaniu (niżej). Poprzednie wydanie nie ma VildaGrowthMode.
  if (!previous) await page.waitForFunction(() => window.VildaGrowthMode?.free());
  const ids = await page.evaluate(
    async (a) => {
      const pid = (await window.VildaVault.savePatient({ name: 'Densyta Dorota', user: { age: 9, sex: 'F' } })).patientId;
      const obs = (await window.VildaVault.savePatientNote({
        patientId: pid, title: 'Umówić densytometr', body: a.tresc, category: 'observation', dueDateISO: a.zalegla, dueTime: null,
      })).id;
      const kontrola = (await window.VildaVault.savePatientNote({
        patientId: pid, title: 'Wizyta kontrolna', body: '', category: 'followup', dueDateISO: a.dzis, dueTime: '11:30',
      })).id;
      return { pid, obs, kontrola };
    },
    { pw: HASLO, tresc: DLUGA_TRESC, zalegla, dzis },
  );
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.VildaVault) && window.VildaVault.isUnlocked());
  await page.waitForFunction(() => !document.documentElement.classList.contains('vilda-auth-locked'));
  await page.evaluate(() => {
    // Karta jest za bramką PRO (podpisany token, którego w teście nie podrabiamy) — podmieniamy
    // wyłącznie tę bramkę, jak w przypomnienia-zwijanie.spec.mjs; reszta ścieżki jest prawdziwa.
    window.VildaProAccess.hasAccess = () => true;
    window.dispatchEvent(new CustomEvent('vildaProAccessChanged', { detail: { plan: 'pro' } }));
  });
  const consentDecline = page.locator('#consent-decline');
  if (await consentDecline.isVisible().catch(() => false)) {
    await consentDecline.click();
  }
  if (await page.evaluate(() => window.__VILDA_HOME_GABINET_PREVIEW__ === true)) {
    await page.waitForFunction(() => window.VildaAuthUI?.isBootReady() && window.VildaVault?.isUnlocked());
    await openReminders(page);
    await expect(page.locator('dialog.vb22-modal .vild-rem-row').first()).toBeVisible();
  } else {
    await page.waitForSelector('#remindersInline .vild-rem-row', {state:'attached', timeout:20_000});
  }
  // Baner cookies (fixed, u dołu) przykrywa dolne wiersze karty i menu — odrzucamy jak w innych
  // specyfikacjach (klirens-ui-*.spec.mjs).
  return ids;
}

const notatka = (page, id) => page.evaluate(async (i) => {
  const n = await window.VildaVault.getPatientNote(i);
  return { body: n.body, completedAtISO: n.completedAtISO || null, dueDateISO: String(n.dueDateISO || '').slice(0, 10) };
}, id);

const wierszObs = (page, previous = false) => page.locator((previous ? '#remindersInline' : 'dialog.vb22-modal[open]') + ' .vild-rem-row', { hasText:'Umówić densytometr' });
const sprawdzAkcje = async dialog => {
  for (const name of ['Oznacz jako wykonane', 'Przełóż termin', 'Edytuj treść przypomnienia']) await expect(dialog.getByRole('button', { name, exact: true })).toBeVisible();
  const more = dialog.locator('.vb22-action-more');
  await more.locator('summary').click();
  await expect(more.getByRole('button', { name: 'Nie zgłosił się', exact: true })).toBeVisible();
  await more.locator('summary').click();
  await expect(more.getByRole('button', { name: 'Nie zgłosił się', exact: true })).toBeHidden();
};

test('B2.2: wykonanie zachowuje opis, a przełożenie zachowuje zadanie z nowym terminem', async ({ page }) => {
  const ids=await otworzZDanymi(page); await wierszObs(page).click(); const dialog=page.locator('dialog.vb22-modal');
  await expect(dialog).toContainText(DLUGA_TRESC);
  await sprawdzAkcje(dialog);
  await dialog.getByRole('button',{name:'Oznacz jako wykonane',exact:true}).click();
  await page.locator('dialog.vb22-outcome').getByLabel('Co zostało zrobione? (opcjonalnie)',{exact:true}).fill('Fikcyjny zapis wykonania densytometrii.');
  await page.locator('dialog.vb22-outcome').getByRole('button',{name:'Zapisz wykonanie',exact:true}).click();
  await expect.poll(async()=>!!(await notatka(page,ids.obs)).completedAtISO).toBe(true);
  expect((await notatka(page,ids.obs)).body).toContain(DLUGA_TRESC); expect((await notatka(page,ids.obs)).body).toContain('Fikcyjny zapis wykonania');
  await expect(wierszObs(page)).toHaveCount(0);
  const control=page.locator('dialog.vb22-modal[open] .vild-rem-row',{hasText:'Wizyta kontrolna'}); await expect(control).toHaveCount(1); await control.click();
  await dialog.getByRole('button',{name:'Przełóż termin',exact:true}).click();
  const tomorrow=await dataWPrzegladarce(page,1); await page.locator('dialog.vb22-outcome').getByLabel('Nowy termin',{exact:true}).fill(tomorrow.slice(0,10));
  await page.locator('dialog.vb22-outcome').getByLabel('Powód zmiany (opcjonalnie)',{exact:true}).fill('Fikcyjnie ustalony nowy termin.');
  await page.locator('dialog.vb22-outcome').getByRole('button',{name:'Zapisz nowy termin',exact:true}).click();
  await expect.poll(async()=>(await notatka(page,ids.kontrola)).dueDateISO).toBe(tomorrow);
  expect((await notatka(page,ids.kontrola)).completedAtISO).toBeNull(); expect((await notatka(page,ids.kontrola)).body).toContain('Fikcyjnie ustalony nowy termin.');
  await expect(control).toHaveCount(0); // Przyszły termin pozostaje przy pacjencie; aktywne przypomnienia obejmują dziś i zaległe.
  await dialog.locator('[data-filter=today]').click(); await expect(control).toHaveCount(0);
});

