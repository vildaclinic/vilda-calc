import { expect, test } from '../support/test-czas.mjs';
import { zaakceptujRegulamin } from '../support/atrapa-synchronizacji.mjs';

// Test nie dotyczy regulaminu: bez zapisanej zgody jego okno zasłoniłoby stronę (P-NOWE-WEJSCIE).
test.beforeEach(({ context }) => zaakceptujRegulamin(context));

// Audyt sekcji „Ustawienia" 2026-09-05, znalezisko U1 (+ U7).
//
// U1 — pole liczbowe w „Technicznym panelu siatek centylowych" normalizowało wartość na zdarzeniu
//      `input`, czyli po KAŻDYM znaku, i wpisywało wynik z powrotem do pola. Ciąg „2.5" przechodził
//      przez: „2" → „2" (Number("2.") === 2, kropka zjadana) → „25" → clamp do maksimum 20.
//      Do tego pole miało `type="number"`, przy którym przeglądarka wycina przecinek dziesiętny
//      ZANIM kod go zobaczy — polskie „2,5" wracało z pola jako „25", też obcinane do 20.
//      Obie drogi kończyły się tym samym: lekarz prosił o krzywą 2,5 px, dostawał 20 px, a wartość
//      lądowała w `centileChartLineStyles` — kluczu synchronizowanym w chmurze, więc rozjeżdżała
//      siatki i PDF-y na wszystkich urządzeniach konta.
//
// U7 — zapis szedł przy każdym zdarzeniu `input` suwaka, czyli kilkadziesiąt razy na jedno
//      przeciągnięcie, do tego samego klucza chmurowego. Teraz jest dławik 400 ms.
//
// Testy jadą po prawdziwej stronie Ustawień i prawdziwej klawiaturze — nie podmieniamy niczego
// poza odczytem localStorage w asercjach.

// Budżet czasu na test podniesiony z domyślnych 60 s.
//
// HISTORIA (2026-09-18): ten plik był kosztowny nie z własnej winy — 99% czasu zjadało jedno
// czekanie w `otworzPanel` na zniknięcie nakładki logowania (~40 s na test, rozbicie w komentarzu
// przy tamtym miejscu). Osiem testów po ~41 s ocierało się o budżet i na obciążonym runnerze
// losowo jeden z nich w niego nie trafiał — za każdym razem inny. Po zdjęciu nakładki z drogi
// cały plik chodzi ~15 s (zmierzone trzykrotnie: 14,7 / 15,3 / 14,7 s).
//
// Podwyższony budżet ZOSTAJE mimo to: kosztuje zero, gdy testy są zielone, a jest zapasem dla
// prawdziwie obciążonego runnera. Poprzednia treść tego komentarza mówiła, że „120 s to zapas,
// nie zamiatanie problemu" — było to prawdą co do intencji, ale problem leżał gdzie indziej
// i zapas go tylko maskował.
test.describe.configure({ timeout: 120_000 });

const POLE = '#centileLineSettingsGrid .tech-chart-setting-row';
const HASLO = 'E2e#Ustawienia!2026';

async function otworzPanel(page) {
  await page.goto('/ustawienia.html', { waitUntil: 'load' });
  // Cała `.desktop-layout` jest schowana pod `html.vilda-auth-locked`, dopóki sejf jest
  // zamknięty — bez konta panel istnieje w DOM-ie, ale jest niewidoczny.
  await page.waitForFunction(() => Boolean(window.VildaVault));
  await page.evaluate(
    async (pw) => window.VildaVault.createUser(pw, { label: 'e2e', iterations: 10000 }),
    HASLO,
  );
  await page.waitForFunction(() => window.VildaVault.isUnlocked());
  await page.waitForFunction(
    () => !document.documentElement.classList.contains('vilda-auth-locked'),
  );
  // Nakładka logowania przechwytuje kliknięcia myszą, więc trzeba ją usunąć z drogi. Do
  // 2026-09-18 czekaliśmy, aż zniknie sama — i to była najdroższa linijka w całym pliku.
  //
  // ZMIERZONE (rozbicie czasu jednego `otworzPanel`, Chromium, ten sam kod na origin/audyt):
  //   goto 464 ms · createUser (10 000 iteracji PBKDF2) 156 ms · odblokowanie sejfu 95 ms ·
  //   akordeon 121 ms · **zniknięcie nakładki 39 914 ms**.
  // Czyli 99% kosztu to jedno czekanie, a PBKDF2 — wbrew pierwszemu przypuszczeniu — nie ma
  // z tym nic wspólnego (2000 i 600 iteracji dają ten sam czas). Blokada sieci zewnętrznej
  // też niczego nie zmienia (39,7 / 40,2 / 40,2 s w trzech wariantach). Przez te ~40 s
  // nakładka pokazuje ekran powitalny „Witamy…", mimo że sejf jest odblokowany od pierwszej
  // sekundy, po czym element znika z DOM-u w całości.
  //
  // ROZSTRZYGNIĘTE (pomiar tego samego dnia, na żądanie właściciela): lekarza to NIE dotyczy.
  // Kreator przeprowadzony tak, jak robi to człowiek — „Załóż konto", imię i hasło, „Dalej",
  // zaznaczenie „Zapisałem klucz odzyskiwania", „Dalej", „Nie, tylko to urządzenie",
  // „Przejdź do aplikacji" — trwa **2378 ms**, a nakładka znika **86 ms** po ostatnim
  // kliknięciu. Powrót na stronę z odtworzoną sesją: **474 ms**. Sejf jest odblokowany już
  // na kroku 3 z 4, w ok. 1,5 s od startu.
  //
  // Te ~40 s pojawiają się WYŁĄCZNIE wtedy, gdy sejf zostanie odblokowany za plecami nakładki:
  // wtedy zostaje ona na ekranie, na którym stała (powitalnym albo nieodpowiedzianym kroku
  // kreatora), i zamyka się dopiero automatycznie po ok. 38–40 s. Zmierzone w obu wariantach:
  // przy programowym `createUser` (ekran powitalny) i przy kreatorze zatrzymanym na
  // nieodpowiedzianym kroku 3 (38,0 s). W produkcie nie ma tu nic do naprawy — jest to koszt
  // wyłącznie testowej ścieżki na skróty, którą ten plik świadomie wybiera.
  //
  // Skutek dla testów był taki, że każdy z ośmiu zjadał ~41 s z budżetu 120 s, a na obciążonym
  // runnerze losowo jeden z nich w ten budżet nie trafiał — za każdym razem inny (zmierzone:
  // pięć różnych testów w sześciu przebiegach, w tym raz na czystym origin/audyt).
  //
  // Te testy sprawdzają panel siatek, nie nakładkę logowania, więc zdejmujemy ją z drogi tak
  // samo, jak robią to specy Terminarza (`terminarz-transakcje.spec.mjs`): jedna linijka
  // stylu, bez czekania.
  await page.evaluate(() => {
    const root = document.getElementById('vilda-auth-ui-root');
    if (root) root.style.display = 'none';
  });

  // Akordeony są zamykane przez bootstrap strony (blok `sections.forEach(s => s.open = false)`
  // plus przebudowa po odblokowaniu sejfu), więc jednorazowe `open = true` bywa cofnięte.
  // Zamiast czekać odmierzony czas, otwieramy w pętli aż wiersz naprawdę ma wysokość.
  await expect.poll(
    () => page.evaluate((sel) => {
      const d = document.getElementById('settings-section-chart');
      if (!d) return false;
      if (!d.open) d.open = true;
      const row = document.querySelector(sel);
      return Boolean(row && row.getBoundingClientRect().height > 0);
    }, POLE),
    { message: 'panel techniczny musi być otwarty i widoczny', timeout: 20000 },
  ).toBe(true);
}

// Pierwszy wiersz pierwszej grupy to „Pionowe linie główne siatki" (klucz majorVerticalGrid,
// domyślnie 3.25 px) — bierzemy go po pozycji, żeby test nie zależał od polskiego tekstu etykiety.
const pierwszePole = (page) => page.locator(POLE).first().locator('input[type="text"], input[type="number"]');

// Zapisane ustawienie tak, jak czyta je aplikacja: przez adapter. Od P-USTAWIENIA-KONTA zalogowane konto ma
// na urządzeniu własną kopię (`centileChartLineStyles::<konto>`), więc sam klucz w localStorage to kopia gościa.
const zapisane = (page, klucz) => page.evaluate((k) => {
  try {
    const parsed = window.VildaPersistence.readPreferenceJSON('CENTILE_CHART_LINE_STYLES', null);
    return parsed && typeof parsed === 'object' ? parsed[k] : null;
  } catch (_) { return null; }
}, klucz);

// Zapis jest dławiony (400 ms), więc asercja MUSI czekać na stan, a nie czytać go raz.
// Odmierzanie `waitForTimeout(500)` dawałoby test kruchy czasowo — polling czeka na warunek.
const oczekujZapisu = (page, klucz, wartosc, opis) => expect
  .poll(() => zapisane(page, klucz), { message: opis, timeout: 5000 })
  .toBe(wartosc);

async function wpisz(page, tekst) {
  const pole = pierwszePole(page);
  await pole.click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type(tekst, { delay: 15 });
}

test.describe('Ustawienia — techniczny panel siatek centylowych', () => {
  test('wpisane 2.5 px zostaje 2,5 px, a nie maksimum', async ({ page }) => {
    await otworzPanel(page);
    await wpisz(page, '2.5');
    await page.keyboard.press('Enter');

    await expect(pierwszePole(page)).toHaveValue('2.5');
    await oczekujZapisu(page, 'majorVerticalGrid', 2.5, 'zapis do stanu, nie tylko widok');
  });

});
