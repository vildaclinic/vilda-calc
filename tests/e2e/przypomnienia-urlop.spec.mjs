import { fixturePreferences } from '../support/centile-live-fixture.mjs';
import { withPreviousHomeRelease } from '../support/home-rollout-server.mjs';
import { openReminders } from '../support/reminders-header-fixture.mjs';
import { expect, test } from '../support/test-czas.mjs';

// PR 11 (zgłoszenie właściciela 2026-09-03) — nieobecność lekarza („Urlop”) nie jest przypomnieniem.
//
// Terminarz zapisuje urlop jako jedną notatkę category:"absence" NA KAŻDY DZIEŃ, pod
// pseudopacjentem __vilda_activity__ z pustą nazwą. Sejf grupuje wpisy aktywności per notatka,
// więc tydzień urlopu to siedem osobnych „pacjentów” w kanale przypomnień. Modal spod dzwoneczka
// odfiltrowywał je u siebie, ale karta „Przypomnienia” na stronie głównej, odznaka dzwoneczka
// i panel „⚠ Zaległe” w Terminarzu — nie. Filtr stoi teraz w sejfie
// (listPatientNotesDueByDate), więc wszystkie cztery powierzchnie widzą to samo.
//
// Zmierzone przed poprawką: karta „Przypomnienia 3 · Zaległe 1 (Urlop wczoraj) · Dziś 2
// (pacjent + Urlop dziś)”, odznaka data-count="3", Terminarz „⚠ Zaległe: 1 wydarzenie — Urlop”,
// a modal pokazywał tylko jeden wiersz — czyli licznik i lista mówiły co innego.

const previousCardTest = test.extend({baseURL:withPreviousHomeRelease});

const HASLO = 'E2e#Urlop!2026guard';


async function otworz(page, strona) {
  await page.route('**/*', (route) => {
    const u = route.request().url();
    if (u.startsWith('http://127.0.0.1:') || u.startsWith('data:') || u.startsWith('blob:')) {
      return route.continue();
    }
    return route.abort();
  });
  await page.goto(strona, { waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.VildaVault));
  await page.evaluate(
    async (pw) => window.VildaVault.createUser(pw, { label: 'e2e', iterations: 10000 }),
    HASLO,
  );
  await page.waitForFunction(() => window.VildaVault.isUnlocked());
  await page.evaluate(() => {
    const a = document.getElementById('vilda-auth-ui-root');
    if (a) a.style.display = 'none';
  });
}

/**
 * Urlop na wczoraj i dziś + jedna zwykła wizyta jako kontrola pozytywna.
 *
 * Daty liczy PRZEGLĄDARKA, nie kontener testowy. Kontener chodzi w UTC, a strona w strefie
 * z konfiguracji Playwrighta (Europe/Warsaw), więc między 22:00 a 24:00 UTC obie doby się
 * rozjeżdżały: zasiew mówił „dziś = 3 września”, a strona liczyła już 4 września i ta sama
 * wizyta lądowała w „Zaległe” jako „wczoraj”. Test padał wtedy niezależnie od kodu — zmierzone
 * na gałęzi bazowej o 22:19 UTC, 2 z 2.
 */
async function zasiej(page) {
  return page.evaluate(async () => {
    const V = window.VildaVault;
    const pad = (n) => String(n).padStart(2, '0');
    const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const dzis = iso(new Date());
    // arytmetyka kalendarzowa, nie „minus 24 h": w dobie 23-godzinnej (VILDA_CHWILA=doba_23h)
    // odjęcie doby cofa się o dwa dni kalendarzowe
    const oDni = (ile) => {
      const d = new Date();
      d.setDate(d.getDate() + ile);
      return iso(d);
    };
    const wczoraj = oDni(-1);
    const AID = V.ACTIVITY_PATIENT_ID || '__vilda_activity__';
    for (const dzien of [wczoraj, dzis]) {
      await V.savePatientNote({
        patientId: AID, externalName: '', title: 'Urlop',
        category: 'absence', dueDateISO: dzien, dueTime: null, seriesId: 'urlop-1',
      });
    }
    const pac = await V.savePatient({ name: 'Jan Kontrolny' });
    await V.savePatientNote({
      patientId: pac.id || pac.patientId, title: 'Kontrola', body: '',
      category: 'followup', dueDateISO: dzis,
    });
  });
}

test('globalne Przypomnienia i odznaka pomijają miniony urlop', async ({page}) => {
  await fixturePreferences(page);
  await otworz(page, '/index.html');
  await zasiej(page);
  await page.reload({waitUntil:'load'});
  await page.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaAuthUI?.isBootReady());
  const bell = page.locator('#vildaRemindersBtn');
  const workspace = await openReminders(page);
  await expect(workspace.locator('[data-filter=overdue] .vb22-count')).toHaveText('0');
  const rows = workspace.locator('.vilda-reminders-row');
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText('Jan Kontrolny');
  await expect(workspace).not.toContainText('Urlop');
  await expect(bell).toHaveAttribute('data-count','1');
  await expect(bell).toHaveAttribute('aria-label','1 przypomnienie do sprawdzenia');
});

test('panel „⚠ Zaległe" w Terminarzu nie traktuje minionego urlopu jak zaległości', async ({ page }) => {
  await otworz(page, '/terminarz.html');
  await zasiej(page);
  await page.evaluate(() => window.VildaTerminarz.refresh());
  await page.waitForTimeout(1500);

  const stan = await page.evaluate(() => {
    const o = document.getElementById('tzOverdue');
    return {
      panel: o ? o.textContent.replace(/\s+/g, ' ').trim() : null,
      // Urlop ma nadal być widoczny w samym kalendarzu — filtr dotyczy tylko przypomnień.
      wSiatce: document.body.textContent.includes('Urlop'),
    };
  });

  expect(stan.panel, 'miniony dzień urlopu nie jest zaległością').toBe(null);
  expect(stan.wSiatce, 'kontrola pozytywna: urlop nadal jest w kalendarzu').toBe(true);
});
