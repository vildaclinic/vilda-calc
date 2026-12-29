import { expect, test } from '../support/test-czas.mjs';
import { rozwin } from '../support/otylosc-wiersz.mjs';

// P-OTYLOSC-SKOK (etap 2 projektu „Leczenie otyłości — wpisy poza wizytą”; decyzje właściciela 2026-11-19).
// Włączenie, Zakończenie i zmianę leku edytuje się w monitorze DocPro. Karta pacjenta ma przy takich wpisach przyciski,
// które przenoszą tam od razu (wpis „vilda:gh-jump”, strażnik niezapisanych zmian; od 5a tą drogą idzie już tylko skok
// do leczenia otyłości — skok do punktu GH otwiera Kartę pacjenta bez „vilda:gh-jump”):
//   SK-1 „Edytuj w DocPro →” — pacjentka wczytana jak „Odtwórz zapis” (bez okna wyboru, bez nowej wizyty), punkt
//        Włączenia otwarty do edycji; zapis poprawki mówi, że listy pacjentów zobaczą zmianę po „Zapisz dane”;
//   SK-2 „Dodaj ponownie w DocPro →” — pola monitora wypełnione z usuniętego Zakończenia;
//   SK-3 „Włączenie w DocPro →” (brak aktywnego cyklu) — zwykłe okno „Nowy pomiar / Odtwórz zapis”, potem monitor
//        gotowy do nowego Włączenia;
//   SK-4 wygląd sekcji jak na makiecie (małe przyciski, białe tło, kolory odznak źródła; telefon bez poziomego przewijania).
//   SK-6 skok działa bez monitora GH na stronie (P-GH-DO-KARTY 5b: odbiornik skoku w osobnym vilda_skok_docpro.js).
// Dane pacjentów wyłącznie FIKCYJNE; sejf zakładany na potrzeby testu.
test.use({ serviceWorkers: 'block', chwila: '2026-11-18T12:00:00Z' });

const HASLO = 'E2e#SkokDocPro!26';
const WEGOVY = 'Wegovy (semaglutyd) – s.c. 1×/tydz.';
const P = (id, type, dateISO, mies, weight, height, dose = '2,4 mg / tydz.') => ({
  id, type, dateISO, ageYears: 13, ageMonths: mies, weight, height,
  bmi: height > 0 ? +(weight / Math.pow(height / 100, 2)).toFixed(1) : null, drug: WEGOVY, substance: '', dose,
});
const MIGAWKA = [P('p-start', 'start', '2026-04-14', 0, 80, 160, '0,25 mg / tydz.'), P('p-paz', 'continue', '2026-10-13', 6, 75.2, 162.9)];
const ZAKONCZENIE = P('p-end', 'end', '2026-11-03', 6, 72.4, 163.6);

async function docpro(page) {
  await page.addInitScript(() => {
    try {
      window.localStorage.setItem('vilda-terms-accepted-v1', JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() }));
      window.localStorage.setItem('pwzNumber', '6000001');
    } catch (_) { /* brak storage — pomiń */ }
  });
  await page.goto('/docpro.html', { waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.VildaVault));
  await page.evaluate(async (pw) => window.VildaVault.createUser(pw, { label: 'e2e', iterations: 10000 }), HASLO);
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.VildaVault) && window.VildaVault.isUnlocked() && Boolean(window.VildaProAccess)
    && typeof window.obesityTherapyMonitorSkok === 'function' && Boolean(window.VildaDziennikOtylosciUI));
  await page.waitForFunction(() => !document.documentElement.classList.contains('vilda-auth-locked'));
  await page.evaluate(() => {
    window.VildaProAccess.hasAccess = () => true;
    document.dispatchEvent(new CustomEvent('vildaProAccessChanged', { detail: { plan: 'pro' } }));
    const tryb = document.getElementById('resultsModeToggle');
    if (tryb && !tryb.checked) { tryb.checked = true; tryb.dispatchEvent(new Event('change', { bubbles: true })); }
  });
  await page.waitForTimeout(1200);
  const potwierdzam = page.locator('#professionalConfirmBtn');
  if (await potwierdzam.isVisible()) await potwierdzam.click();
  const bezAnalityki = page.getByRole('button', { name: 'Nie zgadzam się', exact: true });
  if (await bezAnalityki.isVisible()) await bezAnalityki.click();
}

async function pacjentka(page, punkty = MIGAWKA) {
  return page.evaluate(async (pts) => (await window.VildaVault.savePatient({
    name: 'Testowa Zuzanna',
    user: { lastName: 'Testowa', firstName: 'Zuzanna', sex: 'F', age: 13, ageMonths: 7, height: 163.6, weight: 72.4, dobISO: '2013-04-11' },
    obesityTherapyPoints: pts,
  }, { dedup: false })).patientId, punkty);
}

async function karta(page, pid) {
  await page.evaluate((id) => window.VildaAuthUI.showPatientCard(id), pid);
  // P-KARTA-LECZENIE (etap 1): bloki leczenia stoją w zakładce „Leczenie” (druga, po „Status”).
  await page.locator('.vilda-patient-tab[data-tab="leczenie"]').click();
  // P-KARTA-LECZENIE (etap 2): „Wpisy leczenia” — widok „Wpisy” karty leczenia (domyślnie „Przegląd”).
  await page.locator('.vilda-ko-seg').getByRole('tab', { name: /^Wpisy/ }).click();
  await expect(page.locator('.vdo')).toBeVisible({ timeout: 15000 });
  await page.waitForFunction(() => history.state?.vildaNavSentinel === true);
}

const wiersz = (page, dateISO) => page.locator(`.vdo-list:not(.vdo-list-deleted) > .vdo-item[data-date="${dateISO}"]`);
const komunikat = (page) => page.locator('#obesityTherapyActionMsg');
const przycisk = (page, nazwa) => page.locator('#obesityMonitorSection .obm-visit button', { hasText: nazwa });
const pole = (page, id) => page.locator(`#${id}`);
const wersjeWizyty = (page, pid) => page.evaluate(async (id) => ((await window.VildaVault.getPatient(id)).snapshots || []).length, pid);
const punktyDziennika = (page, pid) => page.evaluate(async (id) => {
  const D = window.VildaDziennikOtylosci;
  const migawka = (await window.VildaVault.getPatient(id)).snapshots[0].payload.obesityTherapyPoints;
  return (await D.wczytaj(id, migawka)).punkty.map((p) => [p.type, p.dateISO, p.weight]);
}, pid);

test.describe('Karta pacjenta → monitor leczenia otyłości w DocPro', () => {
  test('SK-1: „Edytuj w DocPro →” otwiera Włączenie do edycji, bez okna wyboru i bez nowej wizyty', async ({ page }) => {
    test.setTimeout(150_000);
    const okna = [];
    page.on('dialog', (d) => { okna.push(d.message()); d.accept(); });
    await docpro(page);
    const pid = await pacjentka(page);
    await karta(page, pid);
    const start = wiersz(page, '2026-04-14');
    await expect(await rozwin(start)).toContainText('Od Włączenia zależą cykl, ocena wg ChPL i listy pacjentów.');
    await start.getByRole('button', { name: 'Edytuj w DocPro →' }).click();

    await expect(page.locator('.vdo')).toBeHidden();
    await page.waitForFunction((id) => window._vildaCurrentPatientId === id, pid, { timeout: 20000 });
    await expect(page.locator('#obesityEditBar')).toContainText('Edytujesz punkt: Włączenie', { timeout: 20000 });
    await expect(page.locator('#obesityMonitorSection')).toBeVisible();
    await expect(pole(page, 'obesityWeight')).toHaveValue('80');
    await expect(pole(page, 'obesityDate')).toHaveValue('2026-04-14');
    await expect(page.locator('#vildaLoadChoiceModal'), 'wczytanie jak „Odtwórz zapis” — bez okna wyboru').toHaveCount(0);

    await pole(page, 'obesityWeight').fill('79,6');
    await przycisk(page, 'Włączenie leczenia').click();
    await expect(komunikat(page)).toHaveText('Zapisano w dzienniku leczenia — wpis widać w Karcie pacjenta i na innych urządzeniach. Listy pacjentów zobaczą zmianę po „Zapisz dane”.');
    expect(okna.some((t) => /odniesieniem/.test(t)), 'monitor pyta jak dotąd przy zmianie punktu odniesienia').toBe(true);
    expect((await punktyDziennika(page, pid))[0]).toEqual(['start', '2026-04-14', 79.6]);
    expect(await wersjeWizyty(page, pid), 'poprawka w dzienniku nie tworzy wersji wizyty').toBe(1);
  });

  // P-OTYLOSC-PORZADEK (DO14 e). Karta prosi: „otwórz ten wpis, sprawdź go i zapisz”. Gdy pacjentka była już wczytana,
  // monitor nie znał jeszcze zapisu wizyty z synchronizacji i jego zapis nie kończył oczekiwania.
  test('SK-1a: poprawkę Włączenia zna tylko zapis wizyty, który dotarł po wczytaniu pacjentki — zapis z DocPro kończy oczekiwanie oceny', async ({ page }) => {
    test.setTimeout(150_000);
    page.on('dialog', (d) => d.accept());
    await docpro(page);
    const pid = await pacjentka(page, [MIGAWKA[0], P('p-lis', 'continue', '2026-11-03', 6, 75.2, 162.9)]);
    const doDocPro = async () => {
      await karta(page, pid);
      await (await rozwin(wiersz(page, '2026-04-14'))).getByRole('button', { name: 'Edytuj w DocPro →' }).click();
      await expect(page.locator('#obesityEditBar')).toContainText('Edytujesz punkt: Włączenie', { timeout: 20000 });
    };
    const ocena = async () => {
      await karta(page, pid);
      await page.locator('.vilda-ko-seg').getByRole('tab', { name: 'Analiza' }).click();
      return page.locator('.vilda-oba-verdict .vilda-oba-vt');
    };
    await doDocPro();
    await przycisk(page, 'Włączenie leczenia').click();
    await expect(komunikat(page)).toContainText('Zapisano w dzienniku leczenia');
    // Synchronizacja przynosi sam zapis wizyty z drugiego urządzenia: jest w nim poprawka, której notatki tu nie ma.
    await page.evaluate(async (id) => {
      const D = window.VildaDziennikOtylosci, V = window.VildaVault;
      const wizyta = (await V.getPatient(id)).snapshots[0].payload;
      const stan = await D.wczytaj(id, wizyta.obesityTherapyPoints), start = stan.punkty.find((p) => p.type === 'start');
      const poprawka = D.planPoprawki(stan, id, start.id, { ...start, weight: 82.4 }).wersje[0];
      await V.savePatient({ ...wizyta, obesityTherapyPoints: stan.punkty.map((p) => (p === start
        ? { ...p, weight: 82.4, dziennik: { ...p.dziennik, versionId: poprawka.id } } : p)) }, { patientId: id, dedup: false });
    }, pid);
    await expect(await ocena()).toHaveText('Ocena wstrzymana — brakuje wersji wpisu z 14.04.2026');

    await doDocPro();
    await przycisk(page, 'Włączenie leczenia').click();
    await expect(komunikat(page)).toContainText('Zapisano w dzienniku leczenia');
    await expect(await ocena()).toHaveText(/^Odpowiedź wystarczająca/);
  });

  test('SK-2: „Dodaj ponownie w DocPro →” wypełnia monitor z usuniętego Zakończenia', async ({ page }) => {
    test.setTimeout(150_000);
    await docpro(page);
    const pid = await pacjentka(page, [...MIGAWKA, ZAKONCZENIE]);
    await page.evaluate(async (id) => {
      const D = window.VildaDziennikOtylosci;
      const migawka = (await window.VildaVault.getPatient(id)).snapshots[0].payload.obesityTherapyPoints;
      const stan = await D.wczytaj(id, migawka);
      const plan = D.planDzialania(stan, id, { rodzaj: 'usun', id: 'p-end' });
      await D.zapisz(id, plan.wersje);
    }, pid);
    await karta(page, pid);
    await page.getByRole('button', { name: /Usunięte wpisy \(1\)/ }).click();
    await page.getByRole('button', { name: 'Dodaj ponownie w DocPro →' }).click();

    await expect(komunikat(page)).toContainText('Uzupełniono z usuniętego wpisu: Zakończenie, 03.11.2026. Sprawdź pola i zapisz przyciskiem „Zakończenie leczenia”.', { timeout: 20000 });
    await expect(pole(page, 'obesityWeight')).toHaveValue('72.4');
    await expect(pole(page, 'obesityHeight')).toHaveValue('163.6');
    await expect(pole(page, 'obesityDate')).toHaveValue('2026-11-03');
    await expect(page.locator('#obesityEditBar')).toBeHidden();
    await expect(page.locator('#vildaLoadChoiceModal')).toHaveCount(0);
    await komunikat(page).getByRole('button', { name: 'Wyczyść pola' }).click();
    await expect(pole(page, 'obesityWeight')).toHaveValue('');
    expect(await wersjeWizyty(page, pid)).toBe(1);
  });

  test('SK-3: „Włączenie w DocPro →” pyta „Nowy pomiar / Odtwórz zapis”, potem monitor gotowy do nowego cyklu', async ({ page }) => {
    test.setTimeout(150_000);
    await docpro(page);
    const pid = await pacjentka(page, [...MIGAWKA, ZAKONCZENIE]);
    await karta(page, pid);
    await expect(page.getByRole('button', { name: 'Kontynuacja' })).toHaveAttribute('aria-disabled', 'true');
    await page.getByRole('button', { name: 'Włączenie w DocPro →' }).click();

    await expect(page.locator('#vildaLoadChoiceModal')).toBeVisible({ timeout: 20000 });
    await expect(komunikat(page)).not.toContainText('Nowy cykl leczenia otyłości');
    await page.locator('#vildaLcmNew').click();
    await expect(page.locator('#vildaLoadChoiceModal')).toHaveCount(0);
    await expect(komunikat(page)).toHaveText('Nowy cykl leczenia otyłości. Wpisz pomiary z tej wizyty, lek, dawkę i datę, potem wybierz „Włączenie leczenia”.', { timeout: 20000 });
    await expect(page.locator('#obesityMonitorSection')).toBeVisible();
    await expect(pole(page, 'obesityWeight')).toHaveValue('');
    await expect(pole(page, 'obesityDate')).toHaveValue('');
  });

  test('SK-5: powłoka — Karta na Start, „Edytuj w DocPro →” przenosi do panelu DocPro z punktem w edycji', async ({ page }) => {
    test.setTimeout(180_000);
    page.on('dialog', (d) => d.accept());
    await page.addInitScript(() => {
      try {
        window.localStorage.setItem('vilda-terms-accepted-v1', JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() }));
        window.localStorage.setItem('pwzNumber', '6000001');
        const d = new Date();
        const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        window.localStorage.setItem('vilda-reminders-shown-v1', `${iso}|${Date.now()}`);
        window.localStorage.setItem('vilda-reminders-closed-v1', `${iso}|${Date.now()}`);
      } catch (_) { /* brak storage — pomiń */ }
    });
    const ramka = async (tytul) => {
      await page.waitForFunction((n) => {
        const f = [...document.querySelectorAll('iframe.app-pane')].find((x) => x.title === n);
        return Boolean(f && f.contentWindow && f.contentWindow.VildaVault && typeof f.contentWindow.applyLoadedData === 'function');
      }, tytul, { timeout: 30000 });
      return (await page.$(`iframe.app-pane[title="${tytul}"]`)).contentFrame();
    };
    await page.goto('/app.html', { waitUntil: 'load' });
    let start = await ramka('Start');
    await start.evaluate(async (pw) => window.VildaVault.createUser(pw, { label: 'e2e', iterations: 10000 }), HASLO);
    await page.reload({ waitUntil: 'load' });
    start = await ramka('Start');
    await start.waitForFunction(() => window.VildaVault.isUnlocked() && Boolean(window.VildaDziennikOtylosciUI));
    await page.waitForTimeout(1500);
    const zgoda = page.locator('#consent-decline');
    if (await zgoda.isVisible().catch(() => false)) await zgoda.click();
    const pid = await start.evaluate(async (pts) => (await window.VildaVault.savePatient({
      name: 'Testowa Zuzanna',
      user: { lastName: 'Testowa', firstName: 'Zuzanna', sex: 'F', age: 13, ageMonths: 7, height: 163.6, weight: 72.4, dobISO: '2013-04-11' },
      obesityTherapyPoints: pts,
    }, { dedup: false })).patientId, MIGAWKA);
    await start.evaluate((id) => window.VildaAuthUI.showPatientCard(id), pid);
    // P-KARTA-LECZENIE (etap 1): bloki leczenia stoją w zakładce „Leczenie” (druga, po „Status”).
    await start.locator('.vilda-patient-tab[data-tab="leczenie"]').click();
    // P-KARTA-LECZENIE (etap 2): „Wpisy leczenia” — widok „Wpisy” karty leczenia (domyślnie „Przegląd”).
    await start.locator('.vilda-ko-seg').getByRole('tab', { name: /^Wpisy/ }).click();
    await expect(start.locator('.vdo')).toBeVisible({ timeout: 15000 });
    await (await rozwin(start.locator('.vdo-item[data-date="2026-04-14"]'))).getByRole('button', { name: 'Edytuj w DocPro →' }).click();

    const docpro = await ramka('DocPro');
    await docpro.waitForFunction(() => Boolean(window.VildaProAccess) && typeof window.obesityTherapyMonitorSkok === 'function');
    await docpro.evaluate(() => {
      window.VildaProAccess.hasAccess = () => true;
      document.dispatchEvent(new CustomEvent('vildaProAccessChanged', { detail: { plan: 'pro' } }));
      const tryb = document.getElementById('resultsModeToggle');
      if (tryb && !tryb.checked) { tryb.checked = true; tryb.dispatchEvent(new Event('change', { bubbles: true })); }
    });
    const potwierdzam = docpro.locator('#professionalConfirmBtn');
    if (await potwierdzam.isVisible().catch(() => false)) await potwierdzam.click();
    await docpro.waitForFunction((id) => window._vildaCurrentPatientId === id, pid, { timeout: 20000 });
    await expect(docpro.locator('#obesityEditBar')).toContainText('Edytujesz punkt: Włączenie', { timeout: 20000 });
    await expect(docpro.locator('#obesityWeight')).toHaveValue('80');
    await expect(docpro.locator('#vildaLoadChoiceModal')).toHaveCount(0);
    expect(await page.evaluate(() => location.hash)).toBe('#/docpro');
  });

  test('SK-6: „Edytuj w DocPro →” działa bez monitora GH na stronie', async ({ page }) => {
    test.setTimeout(150_000);
    // Etap 5b zdejmuje monitor GH z DocPro. Tu nie dochodzi jego plik, a skok ma skończyć się jak w SK-1.
    await page.route(/\/gh_therapy_monitor\.js(\?|$)/, (route) => route.abort());
    await docpro(page);
    expect(await page.evaluate(() => typeof window.refreshGHTherapyMonitor), 'monitora GH nie ma').toBe('undefined');
    const pid = await pacjentka(page);
    await karta(page, pid);
    await (await rozwin(wiersz(page, '2026-04-14'))).getByRole('button', { name: 'Edytuj w DocPro →' }).click();

    await page.waitForFunction((id) => window._vildaCurrentPatientId === id, pid, { timeout: 20000 });
    await expect(page.locator('#obesityEditBar')).toContainText('Edytujesz punkt: Włączenie', { timeout: 20000 });
    await expect(pole(page, 'obesityWeight')).toHaveValue('80');
    await expect(pole(page, 'obesityDate')).toHaveValue('2026-04-14');
    await expect(page.locator('#vildaLoadChoiceModal')).toHaveCount(0);
    expect(await page.evaluate(() => window.sessionStorage.getItem('vilda:gh-jump')), 'zamiar zużyty').toBeNull();
    expect(await wersjeWizyty(page, pid), 'sam skok niczego nie zapisuje').toBe(1);
  });

  test('SK-4: wygląd sekcji jak na makiecie — komputer i telefon', async ({ page }) => {
    test.setTimeout(150_000);
    await docpro(page);
    const pid = await pacjentka(page);
    await page.evaluate(async ({ id, lek }) => {
      const D = window.VildaDziennikOtylosci;
      const migawka = (await window.VildaVault.getPatient(id)).snapshots[0].payload.obesityTherapyPoints;
      const plan = D.planNowego(await D.wczytaj(id, migawka), id, { type: 'continue', dateISO: '2026-11-10', ageYears: 13, ageMonths: 7, weight: 74.6, weightSource: 'pacjent', drug: lek, dose: '2,4 mg / tydz.' });
      await D.zapisz(id, plan.wersje);
    }, { id: pid, lek: WEGOVY });
    await karta(page, pid);
    const styl = () => page.evaluate(() => {
      const q = (s) => document.querySelector(s);
      const cs = (el) => { const s = getComputedStyle(el); return { h: Math.round(el.getBoundingClientRect().height), bg: s.backgroundColor, color: s.color, shadow: s.boxShadow }; };
      return {
        sekcja: cs(q('.vdo')), karta: cs(q('.vilda-ko-karta')), wiersz: cs(q('.vdo-item:not(.vdo-otwarty)')), otwarty: cs(q('.vdo-otwarty')), dodaj: cs(q('.vdo-add')), popraw: cs(q('.vdo-otwarty .vdo-row-actions .vdo-btn')),
        rozwin: cs(q('.vdo-rozwin')), pacjent: cs(q('.vdo-item .vdo-src-pacjent')), gabinet: document.querySelectorAll('.vdo-src-gabinet').length,
        przewijanie: document.documentElement.scrollWidth > document.documentElement.clientWidth,
      };
    });
    /** Otwarty jest jeden wpis naraz: przyciski wpisu od pacjenta i „Edytuj w DocPro →” mierzymy po kolei. */
    const docproPrzy = async () => { await rozwin(wiersz(page, '2026-04-14')); const p = (await styl()).popraw; await rozwin(wiersz(page, '2026-11-10')); return p; };
    await rozwin(wiersz(page, '2026-11-10'));
    await expect(page.locator('.vdo-otwarty .vdo-row-actions .vdo-btn')).toHaveText(['Popraw', 'Usuń']);
    let s = await styl(), docpro_ = await docproPrzy();
    // P-KARTA-LECZENIE, etap 2 (makieta hybrydy 2026-11-19): w karcie leczenia sekcja nie ma własnego pudełka — białe
    // wpisy stoją na miętowym tle karty (dotąd: białe tło sekcji). Wpisy i przyciski bez zmian.
    expect(s.sekcja.bg, 'sekcja bez własnego tła').toBe('rgba(0, 0, 0, 0)');
    expect(s.karta.bg, 'miętowe tło karty leczenia').toBe('rgb(225, 245, 238)');
    expect(s.wiersz.bg).toBe('rgb(255, 255, 255)');
    expect(s.otwarty.bg, 'otwarty wpis: ledwie widoczne tło').toBe('rgb(247, 250, 250)');
    expect(s.dodaj.h, '„+ Kontynuacja” mniejszy niż przyciski ekranu konta').toBeLessThanOrEqual(36);
    expect(s.dodaj.shadow).toBe('none');
    // P-OTYLOSC-WPISY-WIDOK (makieta przyjęta 2026-12-29): przyciski wpisu mają 44 px na każdej szerokości i ciemniejszy tekst,
    // „pacjent” to mały napis bez ramki i tła, a znaku „gabinet” nie ma.
    for (const [co, x] of [['Popraw', s.popraw], ['Edytuj w DocPro', docpro_], ['cały wiersz', s.rozwin]]) expect(x.h, co).toBeGreaterThanOrEqual(44);
    for (const x of [s.popraw, docpro_]) expect(x.color, 'turkusowy tekst przycisku').toBe('rgb(0, 107, 114)');
    expect(s.gabinet).toBe(0);
    expect([s.pacjent.bg, s.pacjent.color]).toEqual(['rgba(0, 0, 0, 0)', 'rgb(138, 75, 0)']);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(300);
    s = await styl(); docpro_ = await docproPrzy();
    for (const x of [s.popraw, docpro_, s.rozwin]) expect(x.h, 'telefon: cel dotyku').toBeGreaterThanOrEqual(44);
    expect(s.dodaj.h, 'telefon: cel dotyku').toBeGreaterThanOrEqual(44);
    expect(s.przewijanie, 'telefon bez poziomego przewijania').toBe(false);
  });
});
