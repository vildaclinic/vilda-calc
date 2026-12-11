// F (decyzje właściciela 2026-12-10, „F 1–5 według rekomendacji”; makieta etapu 4c, plansze F1–F3) na telefonie, w powłoce
// app.html: te same scenariusze co na komputerze (home-gabinet-gh-zapis-bez-migania.spec.mjs), procesor spowolniony 4×.
// Strona przesuwa się najwyżej o tyle, ile trzeba, żeby linia stanu z fokusem wyszła spod nagłówka Gabinetu, jak dotąd.
// Wszystkie osoby i punkty leczenia są fikcyjne; sejf efemeryczny.
import { devices } from '@playwright/test';
import { test } from '../support/test-czas.mjs';
import { przygotuj, dodanie, poprawa, uniewaznienie, usuniecie, zapiszZmiany, zakonczenie } from '../support/gh-zapis-bez-migania.mjs';

const { defaultBrowserType: _browser, ...iphone } = devices['iPhone 15 Pro'] || devices['iPhone 14 Pro'] || devices['iPhone 13'];
test.use({ ...iphone, serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' }, chwila: '2026-12-03T10:00:00Z' });
test.setTimeout(300_000);
const PROG = 2; // px: zaokrąglenia; odsłonięcie linii stanu spod nagłówka Gabinetu liczy pomocnik (dawniej strona skakała na górę)
const TEL = { telefon: true };

test('telefon: dodanie, poprawa i unieważnienie punktu bez migania sekcji, fokus na linii stanu, komunikat raz', async ({ page }) => {
  const { frame, id } = await przygotuj(page, 'Migotanie-Tel-Punkty', TEL);
  await dodanie(page, frame, id, PROG);
  await poprawa(page, frame, id, PROG);
  await uniewaznienie(page, frame, id, PROG);
});

test('telefon: usunięcie punktu dodanego w tej wizycie, „Zapisz zmiany” i „Zakończ wizytę” bez migania sekcji', async ({ page }) => {
  const { frame, id } = await przygotuj(page, 'Migotanie-Tel-Wizyta', TEL);
  await usuniecie(page, frame, id, PROG);
  await zapiszZmiany(page, frame, id, PROG, TEL);
  await zakonczenie(page, frame, id, PROG, TEL);
});
