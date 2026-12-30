// P-OTYLOSC-WPISY-WIDOK (makieta „Wpisów” przyjęta przez właściciela 2026-12-29): jeden wpis to jedna linia, reszta po dotknięciu wiersza.
// Tu: klawiatura, dotyk, „Popraw” i „Usuń” z rozwinięcia, szerokości 320–1440. Reguły i teksty bez przeglądarki:
// tests/unit/otylosc-wpisy-widok.test.mjs. Sejf efemeryczny, osoby i wpisy WYŁĄCZNIE fikcyjne.
import { expect, test } from '../support/test-czas.mjs';
import { okno, wiersz, zapiszOkno } from '../support/otylosc-kontynuacja.mjs';
import { widok, wpis } from '../support/otylosc-lustro.mjs';
import { CHWILA, DWA_CYKLE, OTYLOSC, SEKCJA, WEGOVY, fokusWidac, leczenie, nastolatek, otworz } from '../support/otylosc-sekcja.mjs';
import { rozwin } from '../support/otylosc-wiersz.mjs';

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' }, chwila: CHWILA });
test.setTimeout(180_000);

const KOMENTARZ = 'Fikcyjny komentarz: nudności po zwiększeniu dawki, ustąpiły po dwóch tygodniach; następna kontrola za trzy miesiące.';
const D = (id, type, dateISO, ageMonths, weight, dose, reszta = {}) => ({ id, type, dateISO, ageYears: 47, ageMonths, weight, height: 168, bmi: +(weight / 1.68 ** 2).toFixed(1), dose, ...WEGOVY, ...reszta });
/** Dorosła: Włączenie 104,6 kg, dziś 98,9 kg (−5,7 kg, −5,4%). */
function dorosla() {
  const p = nastolatek({ otylosc: [D('fikc-d-1', 'start', '2026-06-19', 0, 104.6, '0,25 mg / tydz.'),
    D('fikc-d-2', 'continue', '2026-09-18', 3, 101.8, '1,7 mg / tydz.'), D('fikc-d-3', 'continue', '2026-12-04', 5, 98.9, '2,4 mg / tydz.', { comment: KOMENTARZ })] });
  const kto = { lastName: 'Fikcyjna', firstName: 'Anna-Wpisy', sex: 'F', age: 47, ageMonths: 5, height: 168, weight: 98.9, dobISO: '1979-06-17', measuredAtISO: '2026-12-04' };
  return { ...p, name: 'Fikcyjna Anna-Wpisy', user: kto, advanced: { name: 'Fikcyjna Anna-Wpisy', data: { name: 'Fikcyjna Anna-Wpisy', sex: 'F', currentAgeMonths: 569, currentHeight: 168, currentWeight: 98.9, measurements: [] } } };
}
const OD_PACJENTA = { type: 'continue', dateISO: '2026-12-01', weightSource: 'pacjent', heightSource: 'pacjent' };
const dodajWpis = (dane) => `async (id) => { const D = window.VildaDziennikOtylosci, n = await window.VildaVault.getNewestSnapshot(id);
  await D.zapisz(id, D.planNowego(await D.wczytaj(id, n.payload.obesityTherapyPoints), id, ${JSON.stringify({ ageYears: 13, ageMonths: 5, weight: 68, height: 151, dose: '2,4 mg / tydz.', ...WEGOVY, ...dane })}).wersje); }`;
const guzik = (frame, data) => wiersz(frame, data).locator('.vdo-rozwin');
const otwarte = (frame) => frame.locator(`${SEKCJA} .vdo-rozwin[aria-expanded="true"]`);
async function doWpisow(frame) {
  await widok(frame, 'wpisy').click();
  await expect(widok(frame, 'wpisy')).toHaveAttribute('aria-selected', 'true');
}
async function start(page, patient, opcje) {
  const x = await otworz(page, patient, opcje);
  await doWpisow(x.frame);
  return x;
}

test('klawiatura: Tab dochodzi do wiersza, Enter i spacja go otwierają i zamykają, otwarty jest jeden, dalej są jego przyciski', async ({ page }) => {
  const { frame } = await start(page, nastolatek({ otylosc: OTYLOSC }), { przed: dodajWpis(OD_PACJENTA) });
  const pierwszy = guzik(frame, '2026-12-01'), drugi = guzik(frame, '2026-09-17');
  await expect(otwarte(frame)).toHaveCount(0);
  await expect(frame.locator(`${SEKCJA} .vdo-row-actions .vdo-btn:visible`)).toHaveCount(0);
  await widok(frame, 'wpisy').focus();
  for (let i = 0; i < 12 && !await pierwszy.evaluate((el) => el === document.activeElement); i += 1) await page.keyboard.press('Tab');
  await expect(pierwszy).toBeFocused();
  await expect(pierwszy).toHaveAccessibleName(/^Szczegóły wpisu z 01\.12\.2026, 68,0\s?kg$/u);
  expect(await pierwszy.evaluate((el) => { const s = getComputedStyle(el); return s.outlineStyle !== 'none' || s.boxShadow !== 'none'; }), 'fokus widać').toBe(true);

  await page.keyboard.press('Enter');
  await expect(pierwszy).toHaveAttribute('aria-expanded', 'true');
  await expect(pierwszy).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(wiersz(frame, '2026-12-01').getByRole('button', { name: 'Popraw wpis z 01.12.2026' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(wiersz(frame, '2026-12-01').getByRole('button', { name: 'Usuń wpis z 01.12.2026' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(drugi).toBeFocused();
  expect(await fokusWidac(frame)).toBe(true);

  await page.keyboard.press('Space');
  await expect(drugi).toHaveAttribute('aria-expanded', 'true');
  await expect(pierwszy).toHaveAttribute('aria-expanded', 'false');
  await expect(otwarte(frame)).toHaveCount(1);
  await expect(wiersz(frame, '2026-12-01').locator('.vdo-szcz')).toBeHidden();
  await page.keyboard.press('Space');
  await expect(otwarte(frame)).toHaveCount(0);
  await expect(drugi).toBeFocused();
});

test('„Popraw” i „Usuń” z rozwinięcia: liczby w wierszu się zmieniają, wpis zostaje otwarty, usunięty znika', async ({ page }) => {
  const pytania = [], bledy = [];
  page.on('dialog', (d) => { pytania.push(d.message()); d.accept(); });
  page.on('pageerror', (e) => bledy.push(e.message));
  const { frame, id } = await start(page, nastolatek({ otylosc: OTYLOSC }), { przed: dodajWpis(OD_PACJENTA) });
  const w = wiersz(frame, '2026-12-01');
  await expect(widok(frame, 'wpisy')).toHaveText('Wpisy (4)');
  await expect(w.locator('.vdo-meas')).toHaveText(/^68,0\s?kg$/u);
  await expect(w.locator('.vdo-gl')).toHaveText(/^−4,0\s?kg$/u); // Włączenie 72 kg
  await (await rozwin(w)).getByRole('button', { name: 'Popraw wpis z 01.12.2026' }).click();
  await okno(frame).locator('#vdoW').fill('67,2');
  await zapiszOkno(frame, 'Zapisz poprawkę');
  await expect(w.locator('.vdo-meas')).toHaveText(/^67,2\s?kg$/u);
  await expect(w.locator('.vdo-gl')).toHaveText(/^−4,8\s?kg$/u);
  await expect(guzik(frame, '2026-12-01')).toHaveAttribute('aria-expanded', 'true');
  await expect(w.locator('.vdo-para', { hasText: 'Od poprzedniego' }).locator('dd')).toContainText(/−1,7\s?kg/u); // 17.09.2026: 68,9 kg

  await w.getByRole('button', { name: 'Usuń wpis z 01.12.2026' }).click();
  await expect(w).toHaveCount(0);
  await expect(widok(frame, 'wpisy')).toHaveText('Wpisy (3)');
  expect(pytania.length).toBeGreaterThanOrEqual(1);
  await expect(otwarte(frame)).toHaveCount(0);
  expect(await frame.evaluate(async (pid) => {
    const n = await window.VildaVault.getNewestSnapshot(pid);
    return (await window.VildaDziennikOtylosci.wczytaj(pid, n.payload.obesityTherapyPoints)).punkty.map((p) => p.dateISO);
  }, id)).toEqual(['2026-01-17', '2026-06-17', '2026-09-17']);
  expect(bledy).toEqual([]);
});

test('wpis z innego urządzenia: otwarty wiersz zostaje otwarty, liczby liczą się od nowa', async ({ page }) => {
  const { frame, id } = await start(page, nastolatek({ otylosc: OTYLOSC }));
  await rozwin(wiersz(frame, '2026-09-17'));
  await wpis(frame, id, OD_PACJENTA);
  await leczenie(frame);
  await doWpisow(frame);
  await expect(wiersz(frame, '2026-12-01').locator('.vdo-gl')).toHaveText(/^−4,0\s?kg$/u);
  await expect(guzik(frame, '2026-09-17')).toHaveAttribute('aria-expanded', 'true');
  await expect(otwarte(frame)).toHaveCount(1);
});

test.describe('dotyk', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });
  test('telefon: dotknięcie dowolnego miejsca wiersza otwiera go, drugie zamyka; „Popraw” palcem otwiera okno tego wpisu', async ({ page }) => {
    const { frame } = await start(page, nastolatek({ otylosc: OTYLOSC }), { przed: dodajWpis(OD_PACJENTA) });
    const w = wiersz(frame, '2026-12-01');
    for (const ulamek of [0.04, 0.5, 0.96]) {
      const r = await guzik(frame, '2026-12-01').boundingBox();
      const gdzie = { x: r.width * ulamek, y: r.height / 2 };
      await guzik(frame, '2026-12-01').tap({ position: gdzie });
      await expect(guzik(frame, '2026-12-01')).toHaveAttribute('aria-expanded', 'true');
      await guzik(frame, '2026-12-01').tap({ position: gdzie });
      await expect(guzik(frame, '2026-12-01')).toHaveAttribute('aria-expanded', 'false');
    }
    await guzik(frame, '2026-12-01').tap();
    await guzik(frame, '2026-09-17').tap();
    await expect(otwarte(frame)).toHaveCount(1);
    await guzik(frame, '2026-12-01').tap();
    await w.getByRole('button', { name: 'Popraw wpis z 01.12.2026' }).tap();
    await expect(okno(frame).locator('#vdoW')).toHaveValue(/^68([.,]0)?$/);
    await expect(okno(frame).locator('#vdoDate')).toHaveValue('2026-12-01');
  });
});

/** Nic nie wystaje poza sekcję ani ekran, a cele dotyku mają co najmniej 44 px. Zwraca listę usterek. */
const usterki = (frame) => frame.locator(SEKCJA).evaluate((s) => {
  const zle = [], d = document.documentElement, granice = s.getBoundingClientRect(), opis = (el) => `${el.className} „${(el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 40)}”`;
  for (const okno of new Set([window, window.top])) { const e = okno.document.documentElement; if (e.scrollWidth > e.clientWidth) zle.push(`strona przewija się w bok: ${e.scrollWidth} > ${e.clientWidth}`); }
  if (granice.right > d.clientWidth + 1 || granice.left < -1) zle.push('sekcja wystaje poza ekran');
  for (const el of s.querySelectorAll('.vdo-tab *')) {
    const r = el.getBoundingClientRect();
    if (r.width && (r.right > granice.right + 1 || r.left < granice.left - 1)) zle.push(`wystaje: ${opis(el)}`);
  }
  for (const el of s.querySelectorAll('.vdo-tab .vdo-rozwin, .vdo-tab .vdo-btn, .vdo-tab .vdo-more, button.vdo-cykl-n')) {
    const r = el.getBoundingClientRect();
    if (r.width && (r.height < 43.5 || r.width < 43.5)) zle.push(`cel ${Math.round(r.width)}×${Math.round(r.height)}: ${opis(el)}`);
  }
  // Data, dawka, masa, zmiana i BMI-SDS nie nachodzą na siebie i nie są ucięte.
  for (const w of s.querySelectorAll('.vdo-item')) {
    const cz = ['.vdo-date', '.vdo-type', '.vdo-lek', '.vdo-dawka', '.vdo-src', '.vdo-meas', '.vdo-gl', '.vdo-pct', '.vdo-sds', '.vdo-spor'].map((q) => w.querySelector(q)).filter((el) => el && el.getBoundingClientRect().width);
    cz.forEach((el, i) => {
      if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflow !== 'visible') zle.push(`ucięte: ${opis(el)}`);
      const a = el.getBoundingClientRect();
      for (const inny of cz.slice(i + 1)) { const b = inny.getBoundingClientRect(); if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 3) zle.push(`nachodzą: ${opis(el)} i ${opis(inny)}`); }
    });
  }
  return zle;
});
const SZEROKOSCI = [320, 390, 1024, 1440];

test('szerokości 320, 390, 1024 i 1440 px, dorosła: bez przewijania w bok, cele 44 px, najważniejsze liczby zawsze w wierszu', async ({ page }) => {
  const { frame } = await start(page, dorosla());
  const w = wiersz(frame, '2026-12-04');
  for (const width of SZEROKOSCI) {
    await page.setViewportSize({ width, height: width < 600 ? 844 : 1000 });
    await expect(w).toBeVisible();
    for (const [q, tekst] of [['.vdo-dawka', /^2,4 mg \/ tydz\.$/], ['.vdo-meas', /^98,9\s?kg$/u], ['.vdo-gl', /^−5,7\s?kg$/u]]) {
      await expect(w.locator(q), `${width} px`).toHaveText(tekst);
      await expect(w.locator(q), `${width} px`).toBeVisible();
    }
    expect(await usterki(frame), `${width} px, wiersze zamknięte`).toEqual([]);
    const szczegoly = await rozwin(w);
    await expect(szczegoly.locator('.vdo-comment')).toHaveText(KOMENTARZ);
    await expect(szczegoly.locator('.vdo-para', { hasText: 'Od poprzedniego' }).locator('dd')).toContainText(/−2,9\s?kg/u);
    expect(await usterki(frame), `${width} px, wiersz otwarty`).toEqual([]);
    await expect((await rozwin(wiersz(frame, '2026-06-19'))).getByRole('button', { name: 'Edytuj w DocPro →' })).toBeVisible();
    expect(await usterki(frame), `${width} px, Włączenie otwarte`).toEqual([]);
    await guzik(frame, '2026-06-19').click();
    await expect(otwarte(frame)).toHaveCount(0);
  }
});

test('szerokości 320, 390, 1024 i 1440 px, dziecko z dwoma cyklami i wpisem od pacjenta: bez przewijania w bok, cele 44 px', async ({ page }) => {
  const { frame } = await start(page, nastolatek({ otylosc: DWA_CYKLE }), { przed: dodajWpis({ ...OD_PACJENTA, comment: KOMENTARZ }) });
  const w = wiersz(frame, '2026-12-01');
  for (const width of SZEROKOSCI) {
    await page.setViewportSize({ width, height: width < 600 ? 844 : 1000 });
    await expect(w.locator('.vdo-meas'), `${width} px`).toBeVisible();
    await expect(w.locator('.vdo-sds'), `${width} px`).toBeVisible();
    expect(await usterki(frame), `${width} px, wiersze zamknięte`).toEqual([]);
    const szczegoly = await rozwin(w);
    await expect(szczegoly.getByRole('button')).toHaveText(['Popraw', 'Usuń']);
    expect(await usterki(frame), `${width} px, wiersz otwarty`).toEqual([]);
    const poprzedni = frame.locator(`${SEKCJA} button.vdo-cykl-n`);
    await expect(poprzedni).toHaveAttribute('aria-expanded', 'false');
    await poprzedni.click();
    await expect(poprzedni).toHaveAttribute('aria-expanded', 'true');
    await expect(wiersz(frame, '2025-02-10')).toBeVisible();
    expect(await usterki(frame), `${width} px, poprzedni cykl rozwinięty`).toEqual([]);
    await poprzedni.click();
    await expect(wiersz(frame, '2025-02-10')).toBeHidden();
  }
});

/** Powiększa sam tekst sekcji (jak „powiększ tylko tekst” w przeglądarce), liczony od zwykłego wyglądu przy bieżącej szerokości. */
const tekstRazy = (frame, razy) => frame.locator(SEKCJA).evaluate((s, x) => {
  const elementy = [...s.querySelectorAll('*')];
  for (const el of elementy) for (const p of ['font-size', 'line-height']) el.style.removeProperty(p);
  if (x === 1) return;
  const teraz = elementy.map((el) => { const c = getComputedStyle(el); return [el, parseFloat(c.fontSize), parseFloat(c.lineHeight)]; });
  for (const [el, f, l] of teraz) {
    el.style.setProperty('font-size', `${f * x}px`, 'important');
    if (l) el.style.setProperty('line-height', `${l * x}px`, 'important');
  }
}, razy);

for (const [kto, patient, przed] of [['dorosła', dorosla, null], ['dziecko z dwoma cyklami', () => nastolatek({ otylosc: DWA_CYKLE }), dodajWpis({ ...OD_PACJENTA, comment: KOMENTARZ })]]) {
  test(`sam tekst powiększony dwukrotnie, ${kto}: liczby nie nachodzą na siebie i nic nie wystaje`, async ({ page }) => {
    const { frame } = await start(page, patient(), przed ? { przed } : {});
    for (const width of [390, 1024, 1440]) {
      await page.setViewportSize({ width, height: 1400 });
      await tekstRazy(frame, 1);
      await rozwin(frame.locator(`${SEKCJA} .vdo-item`).first());
      await tekstRazy(frame, 2);
      const zle = await usterki(frame);
      // Na telefonie przy takim tekście szersza bywa reszta strony (nagłówek sekcji); tu liczy się lista.
      expect(width < 600 ? zle.filter((x) => !/^strona przewija|^sekcja wystaje/.test(x)) : zle, `${width} px`).toEqual([]);
    }
  });
}
