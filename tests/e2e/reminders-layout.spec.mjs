import { expect, test } from '@playwright/test';
import { prepareGabinet } from '../support/gabinet-patient-fixture.mjs';
import { openPatientReminders } from '../support/gabinet-reminders-navigation.mjs';

// Regresja układu strony głównej (naprawa awaryjna 2026-08-11): długa,
// niezawijana etykieta w kompaktowej karcie „Przypomnienia" (#remindersInline,
// prawa kolumna gridu #calcForm) rozpychała kolumnę gridu do min-content
// (~812 px), ściskając formularz i wypychając stronę poza viewport.
// Poprawka: #calcForm .half{min-width:0} — kolumna trzyma udział 1fr,
// a etykieta dostaje wielokropek. Test wstrzykuje produkcyjny markup karty z FIKCYJNYMI danymi (AGENTS §5)
// (sam widget jest za bramką PRO/vault) i mierzy realny grid na index.html.
test('REM-LAYOUT: długa etykieta przypomnienia nie rozpycha kolumn formularza', async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/index.html', { waitUntil: 'load' });
  const out = await page.evaluate(() => {
    const host = document.getElementById('remindersInline');
    if (!host) return { error: 'brak #remindersInline' };
    const LONG = 'Obserwacja — Testowska Przykładosława przyjdzie napisać wniosek testowy — wyniki były robione w Przykładowie 11:30';
    host.style.display = 'flex';
    host.innerHTML = `
      <div class="vild-rem-card"><div class="vild-rem-body"><div class="vild-rem-sec">
        <div class="vild-rem-row">
          <div class="vild-rem-av">W</div>
          <div class="vild-rem-meta"><div class="vild-rem-nm">Testowska Przykładosława</div>
            <div class="vild-rem-cat"><span class="vild-rem-dot"></span>${LONG}</div></div>
          <div class="vild-rem-when w-over">2 dni</div>
        </div></div></div></div>`;
    const half = host.parentElement;
    const form = document.getElementById('calcForm');
    const cat = host.querySelector('.vild-rem-cat');
    return {
      halfW: half.getBoundingClientRect().width,
      formW: form.getBoundingClientRect().width,
      formOverflow: form.scrollWidth - form.clientWidth,
      catEllipsized: cat.scrollWidth > cat.clientWidth,
    };
  });
  expect(out.error).toBeUndefined();
  // Kolumna trzyma się udziału gridu (ok. połowa formularza), nie min-content treści:
  expect(out.halfW).toBeLessThan(out.formW * 0.6);
  // Formularz się nie przepełnia, a etykieta jest przycięta wielokropkiem:
  expect(out.formOverflow).toBeLessThanOrEqual(1);
  expect(out.catEllipsized).toBe(true);
});


test('Karta przypomnienia mieści długi tytuł na komputerze i telefonie, a dialog pokazuje pełny tekst', async ({ page }) => {
  test.setTimeout(180_000);
  const { frame, ids } = await prepareGabinet(page);
  const title = 'Obserwacja — Testowska Przykładosława przyjdzie napisać wniosek testowy — wyniki były robione w Przykładowie 11:30';
  await frame.evaluate(async ({ id, title }) => {
    const today = new Date();
    const dueDateISO = [today.getFullYear(), String(today.getMonth() + 1).padStart(2, '0'), String(today.getDate()).padStart(2, '0')].join('-');
    await window.VildaVault.savePatientNote({patientId: id, category: 'reminder-contact', title, dueDateISO});
  }, {id: ids.a, title});
  await openPatientReminders(frame, ids.a);
  const card = frame.locator('#vhomePatientRemindersSlot .vhome-reminders-card');
  async function expectWidthFits(region) {
    await expect(async () => {
      const {width, content} = await region.evaluate(node => ({width: node.clientWidth, content: node.scrollWidth}));
      expect(width).toBeGreaterThan(0);
      expect(content - width).toBeLessThanOrEqual(1);
    }).toPass({timeout: 5000});
  }
  for (const width of [1440, 390]) {
    await page.setViewportSize({width, height: 1000});
    const label = card.getByText(title, {exact: true});
    await expect(label).toBeVisible();
    await expect(label).toHaveCSS('-webkit-line-clamp', '2');
    for (const region of [card, card.locator('.vhome-reminders-entry').filter({hasText: title})]) {
      await expectWidthFits(region);
    }
    await label.click();
    const dialog = page.getByRole('dialog', {name: 'Przypomnienia', exact: true});
    await expect(dialog.getByText(title, {exact: true}).filter({visible: true})).toBeVisible();
    await expectWidthFits(dialog);
    await dialog.getByRole('button', {name: 'Zamknij Przypomnienia', exact: true}).click();
    await expect(dialog).toBeHidden();
  }
});
