import { withPreviousHomeRelease } from '../support/home-rollout-server.mjs';
import { openReminders } from '../support/reminders-header-fixture.mjs';
import { CHWILE } from '../support/czas.mjs';
import { expect, test } from '../support/test-czas.mjs';
import { czekajNaPlanKonta } from '../support/sesja-czekanie.mjs';

// Audyt karty „Przypomnienia” (2026-09-03), etap 1 — P1, P2, P3.
//
// P1 — gn() wyznaczała „dziś” z Date.UTC(now.getUTC*), a podział na sekcje robi Fa() z lokalnych
//      składników daty. Na wschód od UTC wiersz stał w sekcji „Zaległe” z etykietą „dziś”
//      (zmierzone w Pacific/Auckland: lokalnie 2026-09-04, UTC 2026-09-03). gn() jest wspólna dla
//      karty „Przypomnienia”, modalu spod dzwoneczka i listy notatek w karcie pacjenta, więc
//      poprawka dotyczy wszystkich trzech.
// P2 — pętla licząca w odznace miała `break` w pętli ZEWNĘTRZNEJ i przerywała sumowanie notatek po
//      pierwszej grupie z zaległością: 2 grupy / 4 notatki dawały „(3 notatki)”.
// P3 — sejf sortuje notatki po dueDateISO i ignoruje dueTime, więc w obrębie doby kolejność brała
//      się z magazynu: wizyta 09:00 lądowała po czterech wpisach całodniowych. Karta sortuje teraz
//      sama: data rosnąco, a w obrębie doby wpisy całodniowe przed godzinowymi (decyzja właściciela
//      2026-09-03 — tak samo, jak siatka Terminarza rysuje żetony całodniowe nad siatką godzin).

const previousCardTest = test.extend({baseURL:withPreviousHomeRelease});

const HASLO = 'E2e#Karta!2026rem';

// Wszystkie testy w tym pliku startują z ustalonej chwili — patrz tests/support/czas.mjs.
// Domyślna (17 czerwca 2026, 13:00 UTC) jest tak dobrana, by w Pacific/Auckland (UTC+12) był
// już NASTĘPNY dzień: bloki P1 właśnie tego rozjazdu dowodzą, więc nie potrzebują własnej chwili.

/**
 * Otwiera stronę główną, zakłada użytkownika sejfu, zasiewa wpisy i pokazuje kartę.
 * Terminy podaje się jako `dniTemu` (0 = dziś) — daty liczy PRZEGLĄDARKA, bo tylko ona zna
 * strefę wymuszoną przez test; kontener testowy chodzi w UTC i policzyłby inną dobę.
 */
async function otworz(page, wpisy, opcje) {
  await page.addInitScript(()=>localStorage.setItem('vilda-terms-accepted-v1',JSON.stringify({version:1,acceptedAtISO:new Date().toISOString()})));
  await page.route('**/*', (route) => {
    const u = route.request().url();
    if (u.startsWith('http://127.0.0.1:') || u.startsWith('data:') || u.startsWith('blob:')) {
      return route.continue();
    }
    return route.abort();
  });
  await page.goto('/index.html', { waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.VildaVault));
  await page.evaluate(
    async (pw) => window.VildaVault.createUser(pw, { label: 'e2e', iterations: 10000 }),
    HASLO,
  );
  await page.waitForFunction(() => window.VildaVault.isUnlocked());
  await czekajNaPlanKonta(page);
  await page.evaluate(async ({ lista, opts }) => {
    const V = window.VildaVault;
    const p = (n) => String(n).padStart(2, '0');
    const dzien = (ile) => {
      const d = new Date();
      d.setDate(d.getDate() - ile);
      return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
    };
    let wspolny = null;
    for (const w of lista) {
      let pid = wspolny;
      if (!pid) {
        const pac = await V.savePatient({ name: w.name });
        pid = pac.id || pac.patientId;
        if (opts && opts.tenSamPacjent) wspolny = pid;
      }
      await V.savePatientNote({
        patientId: pid, title: w.title, body: '',
        category: w.category || 'followup', dueDateISO: dzien(w.dniTemu), dueTime: w.time || null,
      });
    }
    if (opts && opts.rezerwacja) {
      // Rezerwacja terminu procedury — Terminarz zapisuje ją pod pseudopacjentem aktywności.
      await V.savePatientNote({
        patientId: V.ACTIVITY_PATIENT_ID || '__vilda_activity__', externalName: 'RTG klatki',
        title: '', category: 'reservation', dueDateISO: dzien(0), dueTime: '10:00',
      });
    }
    if (opts && opts.dyzur) {
      // Dyżur pod pseudopacjentem aktywności, bez miejsca — tak zapisuje go Terminarz.
      await V.savePatientNote({
        patientId: V.ACTIVITY_PATIENT_ID || '__vilda_activity__', externalName: '',
        title: 'Dyżur nocny', category: 'duty', dueDateISO: dzien(0), dueTime: '23:55',
      });
    }
  }, { lista: wpisy, opts: opcje || {} });

  // Wejście na stronę z gotowymi danymi — odznaka dzwoneczka liczy się przy starcie.
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => window.VildaVault && window.VildaVault.isUnlocked());
  await page.evaluate(() => {
    const a = document.getElementById('vilda-auth-ui-root');
    if (a) a.style.display = 'none';
    // Karta jest za bramką PRO (podpisany token, którego w teście nie podrabiamy) — podmieniamy
    // wyłącznie tę bramkę; cała reszta ścieżki renderowania jest prawdziwa.
    window.VildaProAccess.hasAccess = () => true;
    window.dispatchEvent(new CustomEvent('vildaProAccessChanged', { detail: { plan: 'pro' } }));
  });
  if (await page.evaluate(() => window.__VILDA_HOME_GABINET_PREVIEW__ === true)) {
    await openReminders(page);
    await expect(page.locator('dialog.vb22-modal .vild-rem-row').first()).toBeVisible();
    return;
  }
  await page.waitForFunction(() => {
    const el = document.getElementById('remindersInline');
    return !!el && el.style.display !== 'none' && el.textContent.includes('Przypomnienia');
  }, null, { timeout: 20000 });
}

const wiersze = (page) => page.evaluate(() => Array.from(
  document.querySelectorAll('dialog.vb22-modal[open] .vild-rem-row'),
).map((r) => ({
  nazwa: r.querySelector('.vild-rem-nm')?.textContent,
  kiedy: r.querySelector('.vild-rem-when')?.textContent,
  sekcja: r.dataset.period,
  termin: r.querySelector('.vb22-row-date')?.textContent,
})));

test.describe('P1 — Pacific/Auckland: lokalna doba wyprzedza UTC', () => {
  // Ten blok WYMAGA chwili o godzinie UTC >= 12 — inaczej Auckland (UTC+12) jest jeszcze w tej
  // samej dobie co UTC i test nie ma czego dowodzić. Przypinamy ją wprost, zamiast polegać na
  // wartości domyślnej: dzięki temu przebiegi macierzowe (VILDA_CHWILA=niedziela, doba_25h…)
  // nie unieważniają tego bloku, tylko go omijają.
  test.use({ timezoneId: 'Pacific/Auckland', chwila: CHWILE.zwykla });

  test('etykieta wiersza zgadza się z sekcją, w której ten wiersz stoi', async ({ page }) => {
    await otworz(page, [
      { name: 'Anna Wczorajsza', title: 'Kontrola', dniTemu: 1 },
      { name: 'Bogdan Dzisiejszy', title: 'Kontrola', dniTemu: 0 },
    ]);

    const doby = await page.evaluate(() => ({
      lokalna: new Date().toLocaleDateString('sv'),
      utc: new Date().toISOString().slice(0, 10),
    }));
    // Test ma sens tylko wtedy, gdy obie doby są różne — inaczej nie odróżnia poprawki od jej
    // braku. Dzięki wspólnej wstrzykiwanej chwili jest to gwarantowane o każdej porze,
    // a nie zależne od tego, o której godzinie akurat ruszyło CI.
    expect(doby.lokalna, 'strefa musi rozjeżdżać dobę lokalną z UTC').not.toBe(doby.utc);
    expect(doby.utc, 'zegar strony stoi na ustalonej chwili').toBe('2026-06-17');
    expect(doby.lokalna, 'a lokalnie jest już następny dzień').toBe('2026-06-18');

    const w = await wiersze(page);
    const zalegly = w.find((x) => x.sekcja === 'overdue');
    const dzisiejszy = w.find((x) => x.sekcja === 'today');

    expect(zalegly?.nazwa).toBe('Anna Wczorajsza');
    expect(zalegly?.kiedy, 'wpis w sekcji „Zaległe” nie może twierdzić, że termin jest dziś')
      .toBe('1 dzień po terminie');
    expect(dzisiejszy?.nazwa).toBe('Bogdan Dzisiejszy');
  });
});

test.describe('P1 — kontrola pozytywna w Europe/Warsaw', () => {
  // Ta sama chwila co blok wyżej — na tym polega kontrola: identyczny moment, inna strefa.
  test.use({ timezoneId: 'Europe/Warsaw', chwila: CHWILE.zwykla });

});

// Od PR 17 sekcja czasowa dzieli się jeszcze na kategorie, więc to sortowanie obowiązuje
// W OBRĘBIE kategorii; kolejność samych kategorii pilnuje Z6 w przypomnienia-zwijanie.spec.mjs.
test('P3 — kolejność: data rosnąco, a w obrębie doby całodniowe przed godzinowymi', async ({ page }) => {
  // Kolejność zapisu przeplatana celowo tak, żeby oczekiwany wynik nie był ani nią, ani jej
  // odwrotnością — inaczej test przechodziłby także na kodzie sprzed poprawki.
  await otworz(page, [
    { name: 'Celina Poranna', title: 'Kontrola', dniTemu: 0, time: '09:00' },
    { name: 'Adam Przedwczorajszy', title: 'Kontrola', dniTemu: 2 },
    { name: 'Ewa Popoludniowa', title: 'Kontrola', dniTemu: 0, time: '15:30' },
    { name: 'Dorota Calodniowa', title: 'Kontrola', dniTemu: 0 },
    { name: 'Beata Wczorajsza', title: 'Kontrola', dniTemu: 1 },
  ]);

  const w = await wiersze(page);
  expect(w.map((x) => x.nazwa), 'najstarsze zaległości pierwsze, dziś: całodniowe → 09:00 → 15:30')
    .toEqual([
      'Adam Przedwczorajszy',
      'Beata Wczorajsza',
      'Dorota Calodniowa',
      'Celina Poranna',
      'Ewa Popoludniowa',
    ]);
  expect(w.slice(0, 2).map((x) => x.kiedy)).toEqual(['2 dni po terminie', '1 dzień po terminie']);
  const today = await page.evaluate(() => new Date().toLocaleDateString('pl-PL'));
  expect(w[2].termin.startsWith('Dziś') || w[2].termin.startsWith(today), 'dzisiejszy wpis ma dzisiejszą datę lokalną').toBe(true);
  expect(w[3].termin).toContain('09:00'); expect(w[4].termin).toContain('15:30');
});

test('P2 — licznik i etykieta dostępności odznaki liczą wszystkie notatki, także po grupie z zaległością', async ({ page }) => {
  await page.route('**/*', (route) => {
    const u = route.request().url();
    if (u.startsWith('http://127.0.0.1:') || u.startsWith('data:') || u.startsWith('blob:')) {
      return route.continue();
    }
    return route.abort();
  });
  await page.goto('/index.html', { waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.VildaVault));
  await page.evaluate(
    async (pw) => window.VildaVault.createUser(pw, { label: 'e2e', iterations: 10000 }),
    HASLO,
  );
  await page.waitForFunction(() => window.VildaVault.isUnlocked());
  await czekajNaPlanKonta(page);
  // Pierwsza grupa ma zaległość i trzy notatki, druga — jedną. Przed poprawką sumowanie
  // przerywało się na pierwszej grupie i tytuł mówił „(3 notatki)” zamiast „(4 notatki)”.
  await page.evaluate(async () => {
    const V = window.VildaVault;
    const p = (n) => String(n).padStart(2, '0');
    const d = new Date();
    const dzis = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
    // arytmetyka kalendarzowa: „minus 864e5 ms" cofa się o dwie doby w nocy po zmianie
    // czasu na letni, więc pod VILDA_CHWILA=doba_23h zasiew rozjeżdżałby się o dzień
    const y = new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1);
    const wczoraj = `${y.getFullYear()}-${p(y.getMonth() + 1)}-${p(y.getDate())}`;
    const a = await V.savePatient({ name: 'Jan Trójnotatkowy' });
    const aid = a.id || a.patientId;
    await V.savePatientNote({ patientId: aid, title: 'W1', body: '', category: 'followup', dueDateISO: wczoraj });
    await V.savePatientNote({ patientId: aid, title: 'W2', body: '', category: 'followup', dueDateISO: dzis, dueTime: '08:00' });
    await V.savePatientNote({ patientId: aid, title: 'W3', body: '', category: 'followup', dueDateISO: dzis, dueTime: '15:00' });
    const b = await V.savePatient({ name: 'Anna Jednonotatkowa' });
    await V.savePatientNote({ patientId: b.id || b.patientId, title: 'W4', body: '', category: 'followup', dueDateISO: dzis });
  });
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => window.VildaVault && window.VildaVault.isUnlocked());

  const przycisk = page.locator('#vildaRemindersBtn');
  // Po decyzji właściciela D2 (2026-09-03) wszystkie liczniki liczą notatki, nie grupy pacjentów.
  // Przed poprawką P2 sumowanie przerywało się na pierwszej grupie z zaległością i wychodziło 3.
  await expect(przycisk, 'odznaka liczy notatki').toHaveAttribute('data-count', '4');
  await expect(przycisk, 'etykieta dostępności nazywa pełną liczbę przypomnień').toHaveAttribute('aria-label', '4 przypomnienia do sprawdzenia');
  await expect(przycisk, 'stała podpowiedź opisuje działanie przycisku').toHaveAttribute('title', 'Otwórz przypomnienia');
});

test.describe('P10 — filtr pory doby: dyżur, który już się skończył, znika z przypomnień', () => {
  // Domyślna chwila (15:00 w Warszawie) nie wykonuje gałęzi `s >= h` w _o() (vilda_vault.js):
  // wpisy kategorii duty/clinic/clinic-nfz z dzisiejszą datą są odsiewane dopiero wtedy, gdy
  // ich godzina zakończenia już minęła. Bez tego bloku ustalona chwila ZABRAŁABY pokrycie tej
  // gałęzi — świadomie tego nie robimy, więc jeden blok stoi tuż przed północą.
  test.use({ chwila: CHWILE.przed_polnoca });

  test('dyżur o 23:55 przepada o 23:58, a wizyta pacjenta zostaje', async ({ page, chwila }) => {
    await page.clock.setFixedTime(new Date(chwila));
    await otworz(page, [
      { name: 'Klara Wieczorna', title: 'Kontrola', dniTemu: 0 },
    ], { dyzur: true });

    const pora = await page.evaluate(() => {
      const d = new Date();
      return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    });
    expect(pora, 'blok stoi tuż przed północą — inaczej nie sprawdza tej gałęzi').toBe('23:58');

    const wiersze = await page.evaluate(() => Array.from(
      document.querySelectorAll('dialog.vb22-modal[open] .vild-rem-nm'),
    ).map((n) => n.textContent));

    expect(wiersze, 'wizyta pacjenta nadal czeka').toContain('Klara Wieczorna');
    expect(wiersze, 'dyżur zakończony o 23:55 nie jest już przypomnieniem').not.toContain('Dyżur nocny');
  });
});
