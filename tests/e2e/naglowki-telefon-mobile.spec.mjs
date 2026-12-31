import { expect, test } from '@playwright/test';
import { przygotujBaze, ustawSzerokoscBazy } from '../support/baza-pacjentow-lista.mjs';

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

test('baza: wybór „Z bazy” na szerokim ekranie po zwężeniu do telefonu pokazuje całą bazę', async ({ page }) => {
  const { frame, database } = await przygotujBaze(page);
  await ustawSzerokoscBazy(page, frame, 1000);
  await database.locator('.pt-seg [data-filter="base"]').click();
  await expect(database.locator('.pt-list-footer')).toContainText('20 osób');
  await ustawSzerokoscBazy(page, frame, 390);
  await expect(database.locator('.pt-seg')).toBeHidden();
  await expect(database.locator('.pt-list-footer')).toContainText('24 osoby');
});
