// P-LECZENIE-WARIANT-A (makieta „Wariant A”, wybór właściciela 2026-12-10): w Karcie pacjenta w Gabinecie (układ
// kompaktowy) „Dodaj rozpoznanie”, „Edytuj rozpoznanie …” i „Dodaj leczenie” są w menu „⋯” linii rozpoznań, rozpoznanie
// otwiera się kliknięciem jego chipu, a kafle z „Przebiegiem” zastąpił przełącznik leczeń. U pacjenta bez zapisów
// „Dodaj rozpoznanie” i „Dodaj leczenie” zostają widocznymi przyciskami. Te pomocniki klikają działanie tam, gdzie
// jest w bieżącym układzie; w pełnym układzie (poza Gabinetem) — przycisk jak dotąd.
import { expect } from './test-czas.mjs';

const compact = async (frame, root) => (await frame.locator(`${root}.vpt-compact`).count()) > 0;

/** Kliknięcie pozycji menu „⋯” zakładki „Leczenie” (Karta w Gabinecie). Menu zamyka przebudowa widoku — wtedy od nowa. */
export async function treatmentMenuAction(frame, root, action, id = null) {
  const button = frame.locator(`${root} .vpt-menu-button`), menu = frame.locator(`${root} .vpt-menu`);
  const item = menu.locator(`[data-menu-action="${action}"]${id ? `[data-menu-id="${id}"]` : ''}`);
  await expect(async () => {
    if (!await menu.isVisible()) await button.click({ timeout: 2000 });
    await item.click({ timeout: 2000 });
  }).toPass({ timeout: 20_000 });
}

/** „Dodaj rozpoznanie” / „Dodaj leczenie”: widoczny przycisk (pusta karta albo pełny układ) albo pozycja menu „⋯”. */
export async function treatmentAdd(frame, root, action) {
  if (!await compact(frame, root)) { await frame.locator(`${root} [data-treatment-action="${action}"]`).first().click(); return; }
  const direct = frame.locator(`${root} :is(.vpt-dx-line, .vpt-no-therapy) [data-treatment-action="${action}"]`);
  await expect(async () => {
    if (await direct.isVisible()) { await direct.click({ timeout: 2000 }); return; }
    await treatmentMenuAction(frame, root, action);
  }).toPass({ timeout: 20_000 });
}

/** Okno rozpoznania: chip w linii rozpoznań (Gabinet) albo „Edytuj” w wierszu rozpoznania (pełny układ). */
export async function editDiagnosis(frame, root, id) {
  if (await compact(frame, root)) await frame.locator(`${root} .vpt-dx-chip[data-treatment-diagnosis-id="${id}"]`).click();
  else await frame.locator(`${root} [data-treatment-diagnosis-id="${id}"] [data-treatment-action="edit-diagnosis"]`).click();
}

/** Szczegóły leczenia: pozycja przełącznika (także w grupie „Zakończone”) albo „Przebieg” na kaflu (pełny układ).
 * Po zapisie widok może przebudować się jeszcze raz (zdarzenie zmiany notatki z sejfu przychodzi po zamknięciu okna):
 * na chwilę znika wtedy przełącznik, a kliknięcie trafione w tej chwili przepada. Dlatego klik i sprawdzenie idą razem
 * w ponawianej próbie, po zakończonym wczytywaniu (`aria-busy`). */
export async function showTherapy(frame, root, id) {
  const detail = frame.locator(`${root} [data-treatment-detail-id="${id}"]`);
  if (!await compact(frame, root)) {
    await frame.locator(`${root} [data-treatment-therapy-id="${id}"] [data-treatment-action="show-therapy"]`).click();
    await expect(detail).toBeVisible();
    return;
  }
  const tab = frame.locator(`${root} .vpt-switch[data-treatment-id="${id}"]`);
  const closedGroup = frame.locator(`${root} .vpt-switch[data-treatment-id="closed-group"]`);
  await expect(async () => {
    await expect(frame.locator(root)).not.toHaveAttribute('aria-busy', 'true', { timeout: 2000 });
    // Jedno leczenie — bez przełącznika, szczegóły już widać.
    if (await detail.isVisible()) return;
    if (!await tab.count() && await closedGroup.count()) await closedGroup.click({ timeout: 2000 });
    await tab.click({ timeout: 2000 });
    await expect(detail).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: 20_000 });
}
