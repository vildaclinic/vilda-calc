import { test } from '../support/test-czas.mjs';
import { otworzPowloke, pacjentNaStart, powrotNaStart } from '../support/powloka-przewiniecie.mjs';

// P-PANEL-PRZEWINIECIE (decyzja właściciela 2026-10-12): panel powłoki wraca tam, gdzie go zostawiono.
//
// Zmierzone przed zmianą (Chromium, prawdziwa powłoka, ramka Start): powłoka ukrywa nieaktywny panel przez
// display:none, a to zeruje przewinięcie jego dokumentu — scrollY 679 → 0 na desktopie 1440×1000 (513 → 0 na
// telefonie); wystarcza samo hidden ramki. Po zmianie powłoka zapamiętuje przewinięcie przed ukryciem i odtwarza je
// przed pierwszą klatką. Cel nawigacji (sekcja konta) ma pierwszeństwo. Telefon, w tym przebudowa wyników nad oknem
// i dół strony: powloka-przewiniecie-panelu-mobile.spec.mjs. Dane wyłącznie FIKCYJNE.
test.use({ serviceWorkers: 'block' });

const HASLO = 'E2e#PanelPrzewiniecie!26';

test('powrót na Start po zmianie panelu: strona stoi tam, gdzie ją zostawiono, od pierwszej widocznej klatki', async ({ page }) => {
  test.setTimeout(150_000);
  const start = await otworzPowloke(page, HASLO);
  await pacjentNaStart(start);
  // Pierwszy powrót po wpisaniu pacjenta zawsze odtwarza sesję w Start (Gp_p) i przebudowuje wyniki pod oknem.
  await powrotNaStart(page, start, 679, 'Start, 679 px jak w pomiarze');
});

