import { expect, test } from '@playwright/test';
import { choosePatient, prepareGabinet } from '../support/gabinet-patient-fixture.mjs';
import { PICKER, bezPrzewijaniaPoziomego, przygotujBaze, ustawSzerokoscBazy } from '../support/baza-pacjentow-lista.mjs';

// P-NAGLOWKI-TELEFON-A (decyzja właściciela 2026-12-12, makieta „Nagłówki na telefonie”, wariant A
// dla obu ekranów; w Bazie bez przycisków „Wszyscy / Z bazy / Spoza bazy”).
// Karta pacjenta: przypięte zostają same zakładki; „‹” (Gabinet), imię, linia wizyty i „⋯” (Opcje)
// przewijają się z kartą. Nagłówek karty nie powtarza tego, co ma okienko pacjenta w nagłówku
// aplikacji („Nowa wizyta”, „Edytuj wizytę z …”, „Zamknij kartę pacjenta”, „Tylko odczyt”).
// „Gabinet” nie jest powtórzeniem — wraca do Gabinetu i zostawia pacjenta — więc zostaje jako
// „‹” obok imienia (decyzja właściciela 2026-12-13).
// Baza pacjentów: dwa rzędy nagłówka (powrót, tytuł, Statystyki, Dodaj; wyszukiwarka, sortowanie,
// Listy), więc lista dostaje ekran. Telefon zawsze pokazuje całą bazę. Dane są fikcyjne.

test.use({ serviceWorkers: 'block' });

const rect = (locator) => locator.evaluate((node) => {
  const box = node.getBoundingClientRect();
  return { top: Math.round(box.top) + 0, bottom: Math.round(box.bottom) + 0, width: Math.round(box.width), height: Math.round(box.height) };
});

test('karta: przypięte same zakładki, nagłówek bez działań okienka pacjenta, „‹” i „⋯” przy imieniu', async ({ page }) => {
  const { frame, ids } = await prepareGabinet(page);
  await choosePatient(frame, 'Antoni');
  const header = frame.locator('#vhomeGabinetHeader');
  await expect(header.locator('h1')).toBeVisible();
  for (const duplicate of ['[data-home-encounter]', '.gb-readonly-badge', '[data-close-patient]', '[aria-current="page"]']) {
    await expect(header.locator(duplicate), duplicate).toBeHidden();
  }
  const options = header.getByRole('button', { name: 'Opcje', exact: true });
  const back = header.getByRole('button', { name: 'Wróć do: Gabinet', exact: true });
  await expect(options).toBeVisible();
  await expect(back).toBeVisible();
  expect(await rect(options)).toMatchObject({ width: 44, height: 44 });
  expect(await rect(back)).toMatchObject({ width: 40, height: 44 });
  // „‹” i „⋯” stoją w rzędzie imienia, nad zakładkami: „‹” po lewej, „⋯” po prawej.
  const tabs = header.locator('.gb-patient-nav');
  const name = await rect(header.locator('h1'));
  for (const control of [back, options]) expect((await rect(control)).bottom).toBeLessThanOrEqual((await rect(tabs)).top);
  expect((await back.evaluate(node => node.getBoundingClientRect().right))).toBeLessThanOrEqual(
    await header.locator('h1').evaluate(node => node.getBoundingClientRect().left));
  expect(Math.abs((await rect(back)).top + 22 - (name.top + name.height / 2))).toBeLessThanOrEqual(24);

  await options.click();
  const menu = frame.locator('#gbVisitActions');
  await expect(menu).toBeVisible();
  expect(await menu.locator('button').evaluateAll((nodes) => nodes.filter((node) => node.getClientRects().length).map((node) => node.textContent.trim())))
    .toEqual(['Edytuj pacjenta', 'Historia wersji']);
  await expect(menu.getByRole('button', { name: 'Edytuj pacjenta', exact: true })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await expect(options).toBeFocused();

  // Działania, których nagłówek karty nie powtarza, są w okienku pacjenta.
  await page.locator('#vildaHeaderSaveStatus').click();
  const popover = page.getByRole('dialog', { name: 'Pacjent i wizyta', exact: true });
  await expect(popover).toBeVisible();
  expect(await popover.locator('[data-vsp-action]').evaluateAll((nodes) => nodes.map((node) => node.dataset.vspAction)))
    .toEqual(['start', 'edit', 'documents', 'close']);
  await page.keyboard.press('Escape');
  await expect(popover).toBeHidden();

  // Na górze karty nagłówek zajmuje mniej niż dotąd (165 px); po przewinięciu zostają same zakładki.
  expect((await rect(frame.locator('#gbWorkspaceHeader'))).height).toBeLessThanOrEqual(120);
  await frame.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect.poll(async () => (await rect(tabs)).top).toBe(0);
  expect((await rect(header.locator('h1'))).bottom).toBeLessThanOrEqual(0);
  await expect(tabs.getByRole('tab', { name: 'Analiza' })).toBeVisible();
  await tabs.getByRole('tab', { name: 'Analiza' }).click();
  await expect(tabs.getByRole('tab', { name: 'Analiza' })).toHaveAttribute('aria-selected', 'true');

  // „‹” wraca do Gabinetu i zostawia pacjenta wybranego, jak dotąd „Gabinet”.
  await back.click();
  await expect(frame.locator('[data-vhome-screen="office"]')).toBeVisible();
  expect(await frame.evaluate(() => sessionStorage.getItem('vildaCurrentPatientId'))).toBe(ids.a);
});

test('baza: dwa rzędy nagłówka bez przycisków źródła; lista ma co najmniej 4 pełne wiersze (dotąd 0)', async ({ page }) => {
  const { frame, database } = await przygotujBaze(page);
  await expect(database.locator('.pt-row').first()).toBeVisible();
  await expect(database.locator('.pt-seg')).toBeHidden();
  await expect(database.locator('.pt-total')).toBeHidden();
  // „Wyświetlono” zostaje dla czytnika ekranu, a „N osób” stoi pod listą.
  await expect(database.locator('.pt-count')).toHaveText('Wyświetlono: 24');
  await expect(database.locator('.pt-list-footer')).toContainText('24 osoby');

  const head = await rect(database.locator('.pt-head'));
  expect(head.height).toBeLessThanOrEqual(110);
  const first = await rect(database.locator('.vilda-auth-title'));
  for (const name of ['Statystyki', 'Dodaj pacjenta']) {
    const box = await rect(database.getByRole('button', { name, exact: true }));
    expect(Math.abs(box.top - first.top), name).toBeLessThanOrEqual(12);
  }
  const search = await rect(database.locator('.pt-search'));
  for (const name of ['Sortowanie: Ostatnio zapisani', 'Listy']) {
    const box = await rect(database.getByRole('button', { name, exact: true }));
    expect(box, name).toMatchObject({ top: search.top, width: 48, height: 48 });
  }
  await expect(database.getByRole('button', { name: 'Lista', exact: true })).toBeHidden();
  const visibleRows = await database.evaluate((root) => {
    const list = root.querySelector('.pt-scroll').getBoundingClientRect();
    return [...root.querySelectorAll('.pt-row')].filter((row) => {
      const box = row.getBoundingClientRect();
      return box.top >= list.top - 1 && box.bottom <= list.bottom + 1;
    }).length;
  });
  expect(visibleRows).toBeGreaterThanOrEqual(4);
  await bezPrzewijaniaPoziomego(page, frame);

  // Sortowanie: menu otwiera się w ekranie.
  await database.getByRole('button', { name: 'Sortowanie: Ostatnio zapisani', exact: true }).click();
  const menu = database.locator('.pt-sortmenu');
  await expect(menu).toBeVisible();
  expect(await menu.evaluate((node) => { const box = node.getBoundingClientRect(); return box.left >= 0 && box.right <= innerWidth; })).toBe(true);
  await menu.locator('.pt-sortopt[data-s="name-asc"]').click();
  await expect(database.getByRole('button', { name: 'Sortowanie: Alfabetycznie A–Z', exact: true })).toBeVisible();

  // Statystyki ↔ Lista: widać zawsze drugi widok.
  await database.getByRole('button', { name: 'Statystyki', exact: true }).click();
  await expect(database).toHaveAttribute('data-view', 'stats');
  await expect(database.locator('.pt-search')).toBeHidden();
  await database.getByRole('button', { name: 'Lista', exact: true }).click();
  await expect(database).toHaveAttribute('data-view', 'list');

  // Listy otwierają arkusz z „Cała baza”.
  await database.getByRole('button', { name: 'Listy', exact: true }).click();
  const picker = frame.locator(PICKER);
  await expect(picker).toBeVisible();
  await picker.getByRole('button', { name: 'Cała baza', exact: true }).click();
  await expect(picker).toHaveCount(0);
  await expect(database.locator('.pt-list-footer')).toContainText('24 osoby');
});

test('baza: wybór „Z bazy” na szerokim ekranie po zwężeniu do telefonu pokazuje całą bazę', async ({ page }) => {
  const { frame, database } = await przygotujBaze(page);
  await ustawSzerokoscBazy(page, frame, 1000);
  await database.locator('.pt-seg [data-filter="base"]').click();
  await expect(database.locator('.pt-list-footer')).toContainText('20 osób');
  await ustawSzerokoscBazy(page, frame, 390);
  await expect(database.locator('.pt-seg')).toBeHidden();
  await expect(database.locator('.pt-list-footer')).toContainText('24 osoby');
});
