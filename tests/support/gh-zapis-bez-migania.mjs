// Pomocniki e2e F (decyzje właściciela 2026-12-10, „F 1–5 według rekomendacji”; makieta etapu 4c, plansze F1–F3): zapis
// w otwartej wizycie nie przebudowuje sekcji „Leczenie” od nowa. Obserwator co klatkę (requestAnimationFrame — odczyt między
// zadaniami aplikacji, więc pomiar nie wymusza układu w połowie przebudowy): czy sekcja GH jest tym samym elementem i widać ją,
// czy pokazała „Wczytywanie…”, która zakładka karty GH jest wybrana, o ile przesunęła się sekcja na ekranie i gdzie jest fokus.
// Scenariusze wspólne dla komputera i telefonu (home-gabinet-gh-zapis-bez-migania*.spec.mjs). Dane fikcyjne.
import { expect } from './test-czas.mjs';
import { visibleChromeMenu } from './chrome-menu-fixture.mjs';
import { openVisitAnalysis } from './gabinet-visit-navigation.mjs';
import { BLOCK, DIALOG, HEADER, NATIVE, point, setup, quiet, measure, openEdit, finishVisit, startDeliveryLog, deliveries,
  showGhBlock, analysis } from './gh-punkty-karta-r3.mjs';

export const CPU = 4; // F5: spowolniony procesor (Chrome DevTools Protocol, Emulation.setCPUThrottlingRate)
export const POINTS = [point('fikc-fm-1', 'start', 9, 3, 26, 130, 0.8), point('fikc-fm-2', 'continue', 10, 3, 29, 136, 0.9),
  point('fikc-fm-3', 'continue', 11, 3, 33, 142, 1.0), point('fikc-fm-4', 'continue', 12, 3, 38, 149, 1.1)];

export const obserwujSekcje = frame => frame.evaluate(() => {
  const stary = window.__fmSekcja;
  if (stary) stary.koniec = true;
  const S = window.__fmSekcja = { koniec: false, y0: null, przesuniecie: 0, odslona: null, wczytywanie: 0, bezSekcji: 0, sekcje: new Set(),
    zakladki: new Set(), fokusy: [], status: null, fokusNaStatusie: true, klatki: 0, plakietka: null, plakietkaZnikla: false,
    plakietkaWraca: 0 };
  let n = 0;
  const znacz = el => el.__fmId || (el.__fmId = ++n);
  document.addEventListener('focusin', event => {
    if (S.koniec) return;
    const t = event.target;
    S.fokusy.push(t.matches('.vpt-ghp-status') ? 'status' : String(t.className || t.tagName).slice(0, 40));
  }, true);
  const klatka = () => {
    if (S.koniec) return;
    S.klatki += 1;
    const root = document.querySelector('.vhome-native-patient-card [data-treatment-root]');
    const gh = root && root.querySelector('[data-treatment-module="gh-igf"]');
    if (root && /Wczytywanie (dokumentacji leczenia|punktów leczenia)/.test(root.textContent)) S.wczytywanie += 1;
    if (!gh || !gh.getClientRects().length) S.bezSekcji += 1;
    else S.sekcje.add(znacz(gh));
    const tab = gh && gh.querySelector('.vilda-kg-seg [role="tab"][aria-selected="true"]');
    if (tab) S.zakladki.add(tab.textContent.trim());
    // Plakietka „ta wizyta” nie znika na czas zapisu, żeby zaraz wrócić (F1: lista zmienia się raz); zniknięcie na stałe
    // (usunięcie punktu tej wizyty) — dozwolone.
    const plakietka = !!(gh && gh.querySelector('.vpt-ghp-table tbody tr.is-this-visit .vpt-ghp-badge'));
    if (plakietka && S.plakietkaZnikla) { S.plakietkaWraca += 1; S.plakietkaZnikla = false; }
    if (!plakietka && S.plakietka) S.plakietkaZnikla = true;
    S.plakietka = plakietka;
    // Położenie sekcji na ekranie (nie scrollY: okno punktu blokuje przewijanie strony i zmienia scrollY bez ruchu treści),
    // bez wysokości przypiętego nagłówka Gabinetu, pod który strona rezerwuje miejsce (--gb-workspace-header-height, ta sama
    // klatka co przesunięcie treści) — nagłówek rośnie z treścią (opis wizyty po „Zakończ wizytę”: +4 px), a to nie
    // przewinięcie strony.
    if (gh && gh.getClientRects().length) {
      const naglowek = parseFloat(document.documentElement.style.getPropertyValue('--gb-workspace-header-height')) || 0;
      const y = gh.getBoundingClientRect().top - naglowek;
      if (S.y0 == null) S.y0 = y;
      // Linia stanu z fokusem wychodzi spod nagłówka i znad dolnego menu (scrollIntoView, block: nearest, marginesy
      // przewijania z CSS) — o tyle strona może się przesunąć: liczone z położenia sprzed przesunięcia i z bieżącej wysokości
      // linii (komunikat „Zapisano…” ją powiększa).
      const status = gh.querySelector('.vpt-ghp-status');
      if (status && status.getClientRects().length) {
        const html = getComputedStyle(document.documentElement), css = getComputedStyle(status), box = status.getBoundingClientRect();
        const gora = parseFloat(html.scrollPaddingTop) + parseFloat(css.scrollMarginTop);
        const dol = window.innerHeight - (parseFloat(html.scrollPaddingBottom) || 0) - parseFloat(css.scrollMarginBottom);
        const ruch = y - S.y0;
        S.odslona = Math.max(S.odslona || 0, gora - (box.top - ruch), box.bottom - ruch - dol);
      }
      S.przesuniecie = Math.max(S.przesuniecie, Math.abs(y - S.y0));
    }
    const a = document.activeElement;
    if (a && a.matches && a.matches('.vpt-ghp-status')) {
      if (S.status == null) S.status = znacz(a);
      else if (S.status !== znacz(a)) S.fokusNaStatusie = false;
    } else if (S.status != null) S.fokusNaStatusie = false;
    requestAnimationFrame(klatka);
  };
  requestAnimationFrame(klatka);
});
export const wynikSekcji = frame => frame.evaluate(() => {
  const S = window.__fmSekcja;
  S.koniec = true;
  return { wczytywanie: S.wczytywanie, bezSekcji: S.bezSekcji, sekcje: S.sekcje.size, zakladki: [...S.zakladki],
    przesuniecie: Math.round(S.przesuniecie), odslona: Math.round(S.odslona || 0), fokusy: S.fokusy, fokusNaStatusie: S.status != null && S.fokusNaStatusie, klatki: S.klatki,
    plakietkaWraca: S.plakietkaWraca };
});

// Nowa wizyta z pomiarem, Karta → Leczenie → zakładka „Punkty leczenia”; potem procesor spowolniony CPU razy (F5).
// telefon — wybór zakładki Karty z listy (dolne menu i lista zamiast paska zakładek).
export async function przygotuj(page, firstName, { telefon = false } = {}) {
  const { frame, id } = await setup(page, { points: POINTS, firstName, shell: true });
  await openVisitAnalysis(frame, 'new');
  await quiet(frame, id);
  await measure(frame, '160.4', '47.6');
  await quiet(frame, id);
  await otworzLeczenie(frame, telefon);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU });
  return { frame, id };
}
async function otworzLeczenie(frame, telefon) {
  await frame.locator(HEADER).getByRole('tab', { name: 'Przegląd', exact: true }).click();
  await expect(frame.locator(NATIVE)).toBeVisible();
  if (telefon) await frame.locator(`${NATIVE} .vhome-b1-mobile-select`).selectOption('treatment');
  else await frame.locator(`${NATIVE} .vhome-b1-nav [data-tab="treatment"]`).click();
  await showGhBlock(frame, 'Punkty leczenia');
}
// Przycisk z klawiatury: fokus, Enter — jak lekarz bez myszy (fokus wraca potem do bloku).
export async function nacisnij(page, locator) { await locator.focus(); await page.keyboard.press('Enter'); }
// Okno punktu zamknięte, komunikat w linii stanu, wizyta zapisana, a Karta po przebudowach po zapisie w spoczynku.
async function poZapisie(frame, id, tekst) {
  await expect(frame.locator(DIALOG)).toHaveCount(0);
  await expect(frame.locator(`${BLOCK} .vpt-ghp-status`)).toContainText(tekst, { timeout: 60_000 });
  await quiet(frame, id);
  await frame.waitForTimeout(3_000);
}
// F1, F2 (prog — zaokrąglenia; strona przesuwa się poza tym tylko o odsłonięcie linii stanu z fokusem spod nagłówka albo
// znad dolnego menu, jak dotąd), F3.
async function sprawdz(frame, prog, tekst) {
  const wynik = await wynikSekcji(frame);
  // Obserwator patrzy przed każdym malowaniem (requestAnimationFrame), więc widzi każdą klatkę, którą zobaczy lekarz; przy
  // spowolnionym procesorze klatek bywa mało (kilka na sekundę) — tu tylko sprawdzenie, że działał.
  expect(wynik.klatki, 'obserwator klatek działał').toBeGreaterThanOrEqual(3);
  expect(wynik, 'sekcja GH ta sama, bez „Wczytywanie”, zakładka bez zmian, plakietka „ta wizyta” bez migania')
    .toMatchObject({ wczytywanie: 0, sekcje: 1, bezSekcji: 0, zakladki: ['Punkty leczenia'], plakietkaWraca: 0 });
  const odslona = tekst ? wynik.odslona : 0; // tylko linia stanu z fokusem (komunikat zapisu) się odsłania
  expect(wynik.przesuniecie, 'strona się nie przewija (poza odsłonięciem linii stanu z fokusem: ' + odslona + ' px)')
    .toBeLessThanOrEqual(prog + odslona);
  if (!tekst) return wynik;
  expect(wynik.fokusNaStatusie, 'fokus cały czas na linii stanu (' + wynik.fokusy.join(' → ') + ')').toBe(true);
  expect(wynik.fokusy.filter(f => f === 'status'), 'fokus wchodzi na linię stanu raz').toHaveLength(1);
  expect((await deliveries(frame, tekst)).map(d => d.via), `„${tekst}” dociera do czytnika raz`).toHaveLength(1);
  return wynik;
}

export async function dodanie(page, frame, id, prog) {
  const add = frame.locator(BLOCK).getByRole('button', { name: 'Dodaj punkt z tej wizyty' });
  await add.evaluate(n => n.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await nacisnij(page, add);
  const dialog = frame.locator(DIALOG);
  await nacisnij(page, dialog.getByRole('button', { name: 'Dalej', exact: true }));
  await dialog.getByLabel('Dawka podawana (mg/dobę)').fill('1,2');
  await obserwujSekcje(frame); await startDeliveryLog(frame);
  await nacisnij(page, dialog.getByRole('button', { name: 'Zapisz punkt', exact: true }));
  await poZapisie(frame, id, 'Zapisano punkt');
  await sprawdz(frame, prog, 'Zapisano punkt');
}
export async function poprawa(page, frame, id, prog) {
  const dialog = await openEdit(frame, 'fikc-fm-4');
  await dialog.locator('[data-gh-field="podawana"]').fill('1,15');
  await obserwujSekcje(frame); await startDeliveryLog(frame);
  await nacisnij(page, dialog.getByRole('button', { name: 'Zapisz zmiany', exact: true }));
  await poZapisie(frame, id, 'Zapisano zmiany punktu');
  await sprawdz(frame, prog, 'Zapisano zmiany punktu');
}
export async function uniewaznienie(page, frame, id, prog) {
  const dialog = await openEdit(frame, 'fikc-fm-3');
  await nacisnij(page, dialog.getByRole('button', { name: 'Unieważnij punkt' }));
  const bar = dialog.getByRole('alertdialog', { name: 'Potwierdź unieważnienie' });
  await bar.getByRole('radio', { name: 'Wpis omyłkowy' }).check();
  await obserwujSekcje(frame); await startDeliveryLog(frame);
  await nacisnij(page, bar.getByRole('button', { name: 'Unieważnij punkt' }));
  await poZapisie(frame, id, 'Unieważniono punkt');
  await sprawdz(frame, prog, 'Unieważniono punkt');
}
// Punkt dodany w tej wizycie się usuwa (punkty wcześniejszych wizyt — unieważnia).
export async function usuniecie(page, frame, id, prog) {
  const block = frame.locator(BLOCK);
  await nacisnij(page, block.getByRole('button', { name: 'Dodaj punkt z tej wizyty' }));
  const okno = frame.locator(DIALOG);
  await nacisnij(page, okno.getByRole('button', { name: 'Dalej', exact: true }));
  await okno.getByLabel('Dawka podawana (mg/dobę)').fill('1,2');
  await nacisnij(page, okno.getByRole('button', { name: 'Zapisz punkt', exact: true }));
  await poZapisie(frame, id, 'Zapisano punkt');
  const nowy = await block.locator('tbody tr.is-this-visit').getAttribute('data-gh-point-id');
  const dialog = await openEdit(frame, nowy);
  await nacisnij(page, dialog.getByRole('button', { name: 'Usuń punkt' }));
  await obserwujSekcje(frame); await startDeliveryLog(frame);
  await nacisnij(page, dialog.getByRole('alertdialog').getByRole('button', { name: 'Usuń punkt' }));
  await poZapisie(frame, id, 'Usunięto punkt');
  await sprawdz(frame, prog, 'Usunięto punkt');
}
// „Zapisz zmiany” z menu aplikacji po zmianie pomiaru (fokus w menu — bez sprawdzania fokusu bloku).
export async function zapiszZmiany(page, frame, id, prog, { telefon = false } = {}) {
  await analysis(frame);
  await measure(frame, '160.6', '47.6');
  await quiet(frame, id);
  await otworzLeczenie(frame, telefon);
  await obserwujSekcje(frame);
  await (await visibleChromeMenu(page)).getByRole('button', { name: 'Zapisz zmiany', exact: true }).click();
  await expect.poll(() => frame.evaluate(() => window.VildaSaveStatusIndicator.getCurrentDecision().ready), { timeout: 60_000 }).toBe(true);
  await quiet(frame, id);
  await frame.waitForTimeout(3_000);
  await sprawdz(frame, prog, null);
}
export async function zakonczenie(page, frame, id, prog, { telefon = false } = {}) {
  await otworzLeczenie(frame, telefon);
  await obserwujSekcje(frame);
  await finishVisit(frame, id);
  await frame.waitForTimeout(3_000);
  await sprawdz(frame, prog, null);
}

