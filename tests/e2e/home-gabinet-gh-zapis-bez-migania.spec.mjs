// F (decyzje właściciela 2026-12-10, „F 1–5 według rekomendacji”; makieta etapu 4c, plansze F1–F3) na komputerze: zapis
// w otwartej wizycie nie przebudowuje sekcji „Leczenie” od nowa — bez „Wczytywanie dokumentacji leczenia…”, ta sama sekcja
// GH (F1); strona się nie przewija, wybrana zakładka karty GH zostaje (F2); fokus zostaje na linii stanu przez cały zapis,
// komunikat dociera do czytnika raz (F3); dodanie, poprawa, unieważnienie i usunięcie punktu, „Zapisz zmiany”, „Zakończ
// wizytę” (F4); procesor spowolniony 4× (F5). Telefon: home-gabinet-gh-zapis-bez-migania-mobile.spec.mjs.
// Wszystkie osoby i punkty leczenia są fikcyjne; sejf efemeryczny.
import { expect, test } from '../support/test-czas.mjs';
import { przygotuj, dodanie, poprawa, uniewaznienie, usuniecie, zapiszZmiany, zakonczenie } from '../support/gh-zapis-bez-migania.mjs';
import { GH, finishVisit, quiet, showGhBlock } from '../support/gh-punkty-karta-r3.mjs';

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' }, viewport: { width: 1440, height: 1000 },
  chwila: '2026-12-03T10:00:00Z' });
test.setTimeout(300_000);
const PROG = 2; // px: na komputerze linia stanu stoi w widoku, strona się nie przesuwa

test('dodanie, poprawa i unieważnienie punktu: sekcja ta sama i bez „Wczytywanie”, zakładka i miejsce na stronie zostają, fokus na linii stanu, komunikat raz', async ({ page }) => {
  const { frame, id } = await przygotuj(page, 'Migotanie-Punkty');
  await dodanie(page, frame, id, PROG);
  await poprawa(page, frame, id, PROG);
  await uniewaznienie(page, frame, id, PROG);
});

test('usunięcie punktu dodanego w tej wizycie, „Zapisz zmiany” i „Zakończ wizytę”: sekcja bez migania', async ({ page }) => {
  const { frame, id } = await przygotuj(page, 'Migotanie-Wizyta');
  await usuniecie(page, frame, id, PROG);
  await zapiszZmiany(page, frame, id, PROG);
  await zakonczenie(page, frame, id, PROG);
});

// Przegląd PR #1257: blok „Dawka i wydanie leku” zostaje przy „Zakończ wizytę” (ten sam element), a masę podpisuje datą
// zakończonej wizyty — kontekst bloku czyta datę pokazanej wizyty na bieżąco, nie z chwili montażu.
test('„Zakończ wizytę” w zakładce „Wydanie leku”: blok zostaje i podpisuje masę datą zakończonej wizyty', async ({ page }) => {
  const { frame, id } = await przygotuj(page, 'Migotanie-Wydanie');
  await showGhBlock(frame, 'Wydanie leku');
  const blok = frame.locator(`${GH} .vpt-gw`);
  const data = await frame.evaluate(patientId => {
    const [r, m, d] = String(window.VildaHomeEncounter.state(patientId).date).slice(0, 10).split('-');
    return `${d}.${m}.${r}`;
  }, id);
  await expect(blok).toContainText(`Masa 47,6 kg · pomiar z tej wizyty (${data})`);
  await blok.evaluate(node => { node.__fmTenSam = true; });
  await finishVisit(frame, id);
  await quiet(frame, id);
  await expect(blok).toContainText(`Masa 47,6 kg · pomiar z wizyty ${data}`, { timeout: 30_000 });
  expect(await blok.evaluate(node => node.__fmTenSam === true), 'blok zachowany (F1)').toBe(true);
});
