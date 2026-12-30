// P-OTYLOSC-DO-KARTY, etap 2, telefon: sekcja „Leczenie otyłości”, lista leczeń i pasek oceny ChPL w Gabinecie (makieta przyjęta
// 2026-12-23; pytanie 6 — „Szczegóły oceny” pod tekstem paska, jak w Karcie w oknie). Dane WYŁĄCZNIE fikcyjne.
import { expect, test } from '../support/test-czas.mjs';
import { GH, NATIVE, ROOT, showCardTab } from '../support/leczenie-wariant-a.mjs';
import { treatmentAdd } from '../support/leczenie-dzialania.mjs';
import { CHOOSER, CHWILA, DIETA, NAGLOWEK, OKNO, OTYLOSC, SEKCJA, WPISY_I_ROZPOZNANIA, ZAKONCZONE_DWIE_WERSJE, fokusWidac, naLiscie, nastolatek, otworz, otworzOkno,
  wKarcieWOknie, wOknie } from '../support/otylosc-sekcja.mjs';

test.use({ contextOptions: { reducedMotion: 'reduce' }, chwila: CHWILA });
test.setTimeout(180_000);

/** Nic nie wystaje poza sekcję ani poza ekran. */
const wystaje = frame => frame.evaluate(sel => {
  const sekcja = document.querySelector(sel), ramka = sekcja.getBoundingClientRect();
  return { strona: document.documentElement.scrollWidth - innerWidth,
    poza: [...sekcja.querySelectorAll('*')].filter(el => el.getClientRects().length && el.getBoundingClientRect().right > ramka.right + 1 && !el.closest('svg, canvas'))
      .map(el => String(el.className)).slice(0, 5) };
}, SEKCJA);

test('telefon, GH i otyłość: obie pozycje listy na ekranie, sekcja bez przewijania w bok, pasek oceny w dwóch wierszach', async ({ page }) => {
  const { frame } = await otworz(page, nastolatek({ gh: true, otylosc: OTYLOSC }));
  await expect(frame.locator(GH)).toBeVisible();
  const pozycja = await naLiscie(frame, 'Wegovy').boundingBox();
  expect(pozycja.x + pozycja.width).toBeLessThanOrEqual(page.viewportSize().width);
  expect(pozycja.height).toBeGreaterThanOrEqual(44);
  await naLiscie(frame, 'Wegovy').tap();
  await expect(frame.locator(SEKCJA)).toBeVisible();
  await expect(frame.locator(`${NAGLOWEK} .vpt-meta`)).toHaveText('Wegovy · od 17.01.2026');
  await expect(frame.locator(`${SEKCJA} [data-widok="wpisy"]`)).toHaveText('Wpisy (3)'); // liczba wpisów stoi na zakładce, nie w nagłówku
  expect(await wystaje(frame)).toEqual({ strona: 0, poza: [] });
  const pasek = await frame.locator(`${SEKCJA} .vilda-ko-werdykt`).evaluate(node => {
    const tekst = node.querySelector('.vilda-ko-werdykt-txt').getBoundingClientRect(), link = node.querySelector('.vilda-ko-werdykt-link'), ramka = node.getBoundingClientRect(), l = link.getBoundingClientRect(), styl = getComputedStyle(link);
    return { szerokoscTekstu: tekst.width / ramka.width, podTekstem: l.top >= tekst.bottom - 12, lewa: Math.abs(l.left - tekst.left), cel: l.height, tlo: styl.backgroundColor, cien: styl.boxShadow };
  });
  expect(pasek.szerokoscTekstu).toBeGreaterThan(0.7);
  expect(pasek).toMatchObject({ podTekstem: true, tlo: 'rgba(0, 0, 0, 0)', cien: 'none' });
  expect(pasek.lewa).toBeLessThanOrEqual(1); expect(pasek.cel).toBeGreaterThanOrEqual(44);
});

test('telefon 320 px: sekcja i okno wyboru mieszczą się na szerokość', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const { frame } = await otworz(page, nastolatek({ gh: true, otylosc: OTYLOSC }));
  await naLiscie(frame, 'Wegovy').tap();
  await expect(frame.locator(SEKCJA)).toBeVisible();
  expect(await wystaje(frame)).toEqual({ strona: 0, poza: [] });
  await treatmentAdd(frame, ROOT, 'new-therapy');
  const okno = await frame.locator(CHOOSER).evaluate(node => ({ bok: node.scrollWidth - node.clientWidth, dol: innerHeight - node.getBoundingClientRect().bottom, gora: node.getBoundingClientRect().top }));
  expect(okno.bok).toBeLessThanOrEqual(1); expect(okno.gora).toBeGreaterThanOrEqual(0); expect(okno.dol).toBeGreaterThanOrEqual(0);
  await wOknie(frame, 'Inne leczenie').scrollIntoViewIfNeeded();
  await expect(wOknie(frame, 'Inne leczenie')).toBeInViewport();
});

test('telefon, pacjent bez wpisów: pusta sekcja na początku ekranu, przyciski na całą szerokość', async ({ page }) => {
  const { frame } = await otworz(page, nastolatek());
  await treatmentAdd(frame, ROOT, 'new-therapy'); await wOknie(frame).tap();
  const sekcja = frame.locator(SEKCJA);
  await expect(sekcja).toBeFocused();
  await expect(sekcja).toContainText('Nie zapisano jeszcze wpisów leczenia.');
  expect(await wystaje(frame)).toEqual({ strona: 0, poza: [] });
  const gora = await sekcja.evaluate(node => node.getBoundingClientRect().top / innerHeight);
  expect(gora).toBeGreaterThanOrEqual(0); expect(gora).toBeLessThan(0.5);
  for (const nazwa of ['Włączenie w DocPro →', 'Anuluj']) expect((await sekcja.getByRole('button', { name: nazwa }).boundingBox()).height).toBeGreaterThanOrEqual(44);
});

test('telefon, dwie wersje wpisu w zakończonym leczeniu: „!” i „sprawdź” widać bez przewijania listy leczeń', async ({ page }) => {
  const { frame } = await otworz(page, nastolatek({ gh: true }), { przed: ZAKONCZONE_DWIE_WERSJE, episodes: [DIETA] });
  await expect(frame.locator(GH)).toBeVisible();
  for (const width of [430, 393, 360, 320]) {
    await page.setViewportSize({ width, height: 700 });
    const pozycja = naLiscie(frame, 'Zakończone (1)');
    await expect(pozycja).toHaveText('!Zakończone (1)· sprawdź');
    const widac = await pozycja.evaluate(node => {
      const lista = node.parentElement, ramka = lista.getBoundingClientRect(), prawa = Math.min(ramka.right, innerWidth) + 1;
      return { znak: node.querySelector('.vpt-switch-alert').getBoundingClientRect().right <= prawa, slowo: node.querySelector('.vpt-switch-warn').getBoundingClientRect().right <= prawa,
        przewijanie: lista.scrollWidth - lista.clientWidth, strona: document.documentElement.scrollWidth - innerWidth };
    });
    expect(widac, `${width} px`).toEqual({ znak: true, slowo: true, przewijanie: 0, strona: 0 });
  }
});

test('telefon, duży tekst i powiększona strona: „+ Kontynuacja” nie zasłania nazwy leczenia', async ({ page }) => {
  const { frame } = await otworz(page, nastolatek({ otylosc: OTYLOSC }));
  const nachodzi = () => frame.evaluate(sel => {
    const h = document.querySelector(`${sel} > .vpt-heading h4`), b = document.querySelector(`${sel} .vdo-btn-add`).getBoundingClientRect(), zakres = document.createRange();
    zakres.selectNodeContents(h);
    return [...zakres.getClientRects()].filter(r => r.right > b.left + 1 && r.left < b.right - 1 && r.bottom > b.top + 1 && r.top < b.bottom - 1).length;
  }, SEKCJA);
  // Powiększenie strony w przeglądarce telefonu zwęża układ.
  for (const [width, skala] of [[393, 1], [393, 1.5], [393, 2], [360, 2]]) {
    await page.setViewportSize({ width: Math.round(width / skala), height: Math.round(800 / skala) });
    await expect(frame.locator(`${SEKCJA} .vdo-btn-add`)).toBeVisible();
    expect(await nachodzi(), `${width} px, strona ×${skala}`).toBe(0);
  }
  await page.setViewportSize({ width: 393, height: 800 });
  const wiersz = () => frame.evaluate(sel => Math.abs(document.querySelector(`${sel} .vdo-btn-add`).getBoundingClientRect().top - document.querySelector(`${sel} > .vpt-heading`).getBoundingClientRect().top), SEKCJA);
  expect(await wiersz(), 'zwykły tekst: przycisk w wierszu nagłówka').toBeLessThan(12);
  for (const width of [393, 360]) {
    await page.setViewportSize({ width, height: 800 });
    await frame.evaluate(sel => {
      const sekcja = document.querySelector(sel), el = [sekcja, ...sekcja.querySelectorAll('*')].filter(n => !n.closest('svg')).map(n => ({ n, f: parseFloat(getComputedStyle(n).fontSize) }));
      if (!sekcja.dataset.duzy) el.forEach(({ n, f }) => { n.style.setProperty('font-size', `${f * 2}px`, 'important'); n.style.setProperty('line-height', '1.4', 'important'); });
      sekcja.dataset.duzy = '1';
    }, SEKCJA);
    expect(await nachodzi(), `${width} px, tekst ×2`).toBe(0);
  }
  // Powiększenie samego tekstu przez przeglądarkę (text-size-adjust) nie zmienia font-size, więc próg w em go nie widzi.
  await frame.evaluate(sel => {
    const sekcja = document.querySelector(sel); [sekcja, ...sekcja.querySelectorAll('*')].forEach(n => { n.style.removeProperty('font-size'); n.style.removeProperty('line-height'); });
    [document.documentElement, document.body].forEach(n => { n.style.setProperty('text-size-adjust', '200%', 'important'); n.style.setProperty('-webkit-text-size-adjust', '200%', 'important'); });
  }, SEKCJA);
  for (const width of [393, 360]) { await page.setViewportSize({ width, height: 800 }); expect(await nachodzi(), `${width} px, text-size-adjust 200%`).toBe(0); }
});

test('telefon, łącze z Notatek: wpisy otyłości na ekranie w Gabinecie (trzy rozpoznania) i w Karcie w oknie', async ({ page }) => {
  const { frame, id } = await otworz(page, nastolatek({ gh: true }), { przed: WPISY_I_ROZPOZNANIA });
  await expect(frame.locator(`${ROOT} .vpt-dx-chip`)).toHaveCount(3);
  await showCardTab(frame, 'notes');
  await frame.locator(`${NATIVE} .vilda-ob-dz-notes-link button`).tap();
  await expect(frame.locator(SEKCJA).getByRole('tab', { name: /^Wpisy/ })).toBeFocused();
  await expect.poll(() => fokusWidac(frame)).toBe(true); await expect(frame.locator(`${NAGLOWEK} h4`)).toBeInViewport();
  await otworzOkno(frame, id, 'notes');
  await frame.locator(`${OKNO} .vilda-ob-dz-notes-link button`).tap();
  await expect(wKarcieWOknie(frame).getByRole('tab', { name: /^Wpisy/ })).toBeFocused();
  await expect.poll(() => fokusWidac(frame)).toBe(true); await expect(wKarcieWOknie(frame).locator('.vpt-heading h4')).toBeInViewport();
});

test('telefon z niskim ekranem, Karta w oknie: po skoku z Notatek „Wpisy” nie chowają się pod stopką okna', async ({ page }) => {
  const { frame, id } = await otworz(page, nastolatek({ gh: true }), { przed: WPISY_I_ROZPOZNANIA, episodes: [DIETA] });
  await page.setViewportSize({ width: 375, height: 553 });
  await otworzOkno(frame, id, 'notes');
  await frame.locator(`${OKNO} .vilda-ob-dz-notes-link button`).tap();
  await expect(wKarcieWOknie(frame).getByRole('tab', { name: /^Wpisy/ })).toBeFocused();
  await expect.poll(() => fokusWidac(frame)).toBe(true);
  await page.waitForTimeout(1200); expect(await fokusWidac(frame)).toBe(true);
});
