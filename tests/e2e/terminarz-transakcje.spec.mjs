import { expect, test } from '../support/test-czas.mjs';
import { zaakceptujRegulamin } from '../support/atrapa-synchronizacji.mjs';

// Test nie dotyczy regulaminu: bez zapisanej zgody jego okno zasłoniłoby stronę (P-NOWE-WEJSCIE).
test.beforeEach(({ context }) => zaakceptujRegulamin(context));

// Testy strażnicze integralności zapisów w Terminarzu (vilda_terminarz.js) — pochodzą z audytu
// Terminarza z 2026-09-02 (znaleziska I3–I8, naprawione w PR 2). Każdy test odtwarza zmierzony
// scenariusz na REALNEJ stronie terminarz.html z prawdziwym sejfem (VildaVault, IndexedDB):
// użytkownik tworzony w stronie przez VildaVault.createUser, awarie zapisu wstrzykiwane przez
// jednorazową podmianę metody sejfu (savePatientNote / setWaitlistSchedule / removePatientNote)
// na funkcję odrzucającą N-te wywołanie, po czym wraca oryginał. Terminarz pobiera sejf przez
// window.VildaVault przy każdym otwarciu modala, więc podmiana metody na obiekcie działa.
//
// Kliknięcia wykonujemy przez el.click() w page.evaluate (jak w skryptach smoke audytu): elementy
// terminarza (popover, przyciski w overlay'ach o wysokim z-index) są nasłuchiwane na zdarzeniu
// click, a warstwa auth-ui/chrome ukryta stylami nie przeszkadza w dyspozycji zdarzenia.

const HASLO = 'E2e#Terminarz!2026x';

function addDays(iso, n) {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + n);
  const p = (x) => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

const d10 = (s) => String(s || '').slice(0, 10);
const uniq = (arr) => [...new Set(arr)];

/** Otwiera /terminarz.html, tworzy użytkownika sejfu w stronie i zwraca pomocniki. */
async function otworzTerminarz(page) {
  const dialogi = [];
  page.on('dialog', async (d) => {
    dialogi.push({ typ: d.type(), tekst: d.message() });
    await d.accept();
  });
  // Bez sieci zewnętrznej (sync/cloud) — deterministycznie i szybko.
  await page.context().route('**/*', (route) => {
    const u = route.request().url();
    if (u.startsWith('http://127.0.0.1:') || u.startsWith('data:') || u.startsWith('blob:')) {
      return route.continue();
    }
    return route.abort();
  });
  await page.addInitScript(() => {
    // Wyłącz dzienny modal przypomnień, by nie przechwytywał kliknięć (tylko na potrzeby testu).
    try {
      const d = new Date();
      const p = (n) => String(n).padStart(2, '0');
      const iso = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
      localStorage.setItem('vilda-reminders-shown-v1', `${iso}|${Date.now()}`);
      localStorage.setItem('vilda-reminders-closed-v1', `${iso}|${Date.now()}`);
    } catch (_) {
      /* brak storage — pomiń */
    }
  });
  await page.goto('/terminarz.html', { waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.VildaVault && window.VildaTerminarz));
  const userId = await page.evaluate(
    async (pw) => (await window.VildaVault.createUser(pw, { label: 'e2e', iterations: 10000 })).userId,
    HASLO,
  );
  await czekajNaTerminarz(page);

  const today = await page.evaluate(() => {
    const d = new Date();
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  });
  // Najbliższy przyszły poniedziałek — stały tydzień roboczy dla scenariuszy (bez weekendów).
  const dow = new Date(`${today}T12:00:00`).getDay();
  const D1 = addDays(today, (8 - dow) % 7 || 7);
  const D = (n) => addDays(D1, n - 1);

  return { dialogi, userId, today, D1, D };
}

async function czekajNaTerminarz(page) {
  await page.waitForFunction(
    () => window.VildaVault.isUnlocked() && Boolean(document.getElementById('terminarzRoot')),
  );
  await page.evaluate(() => {
    const a = document.getElementById('vilda-auth-ui-root');
    if (a) a.style.display = 'none';
  });
  // Test odblokowuje sejf programowo, z pominięciem ekranu logowania. W aplikacji zamknięcie tego
  // ekranu ogłasza `vilda:auth-hidden` i Terminarz odświeża wtedy kalendarz. Bez tego sygnału odczyt
  // rozpoczęty w trakcie odblokowania bywa porzucany: sejf zmienia token sesji synchronizacji
  // w tym samym przebiegu powiadomień `onUnlock`, w którym Terminarz zaczyna czytać, a porzuconego
  // odczytu nic nie ponawia — strona zostaje na ekranie „Zaloguj się, aby zobaczyć terminarz”
  // (ok. 3% uruchomień pod obciążeniem; scenariusze bez `idzDoTygodnia` czekały wtedy 60 s na
  // `#tzAddBtn`). Ogłaszamy więc ten sam sygnał co aplikacja i czekamy na narysowany kalendarz.
  await page.evaluate(() => document.dispatchEvent(new CustomEvent('vilda:auth-hidden')));
  await page.waitForFunction(
    () =>
      !document.querySelector('#terminarzRoot .terminarz-locked') &&
      Boolean(document.querySelector('#terminarzRoot .tz-vbody')),
  );
  await page.waitForTimeout(300);
}

/** Po przeładowaniu: sesja wraca z sessionStorage (tryRestoreSession) albo odblokowujemy hasłem. */
async function odblokujPoReload(page, userId) {
  await page.waitForFunction(() => Boolean(window.VildaVault && window.VildaTerminarz));
  const restored = await page
    .waitForFunction(() => window.VildaVault.isUnlocked(), null, { timeout: 4000 })
    .then(() => true)
    .catch(() => false);
  if (!restored) {
    await page.evaluate(
      async (a) => {
        await window.VildaVault.unlockUser(a.userId, a.pw);
      },
      { userId, pw: HASLO },
    );
  }
  await czekajNaTerminarz(page);
}

/** N-te wywołanie odrzuca raz, przed zapisem lub po zapisie przy utracie potwierdzenia. */
async function uzbrojAwarie(page, metoda, ktoreWywolanie, { poZapisie = false } = {}) {
  await page.evaluate(
    ({ metoda: m, at, poZapisie }) => {
      const v = window.VildaVault;
      const orig = v[m];
      let n = 0;
      v[m] = function () {
        n += 1;
        if (n === at) {
          v[m] = orig;
          const blad = new Error(`SYMULOWANA AWARIA ${m} #${n}`);
          if (poZapisie) return orig.apply(v, arguments).then(() => { throw blad; });
          return Promise.reject(blad);
        }
        return orig.apply(v, arguments);
      };
    },
    { metoda, at: ktoreWywolanie, poZapisie },
  );
}

async function klik(page, sel) {
  await page.locator(sel).first().waitFor({ state: 'attached' });
  await page.evaluate((q) => {
    const el = document.querySelector(q);
    if (!el) throw new Error(`brak ${q}`);
    el.click();
  }, sel);
}

async function ustaw(page, sel, val) {
  await page.locator(sel).first().waitFor({ state: 'attached' });
  await page.evaluate(
    (a) => {
      const el = document.querySelector(a.sel);
      if (!el) throw new Error(`brak ${a.sel}`);
      el.value = a.val;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    },
    { sel, val },
  );
}

const wszystkieNotatki = (page) =>
  page.evaluate(async () =>
    (await window.VildaVault.listAllPatientNotes()).map((n) => ({
      id: n.id,
      title: n.title,
      category: n.category,
      dueDateISO: n.dueDateISO || null,
      dueTime: n.dueTime || null,
      seriesId: n.seriesId || null,
      completedAtISO: n.completedAtISO || null,
      patientId: n.patientId,
    })),
  );

const odswiez = async (page) => {
  await page.evaluate(() => window.VildaTerminarz.refresh());
  await page.waitForTimeout(700);
};

const zapiszPacjenta = (page, name) =>
  page.evaluate(
    async (n) => (await window.VildaVault.savePatient({ name: n, user: { age: 9, sex: 'M' } })).patientId,
    name,
  );

/** Widok tygodnia zawierający dzień D1 (od „Dziś” maks. 3 kroki w przód). */
async function idzDoTygodnia(page, D1) {
  await page.evaluate(() => window.VildaTerminarz.setView('week'));
  await page.waitForTimeout(300);
  await klik(page, '#tzToday');
  await page.waitForTimeout(400);
  for (let k = 0; k < 3; k += 1) {
    const jest = await page.evaluate(
      (d) => Boolean(document.querySelector(`.tz-wx__cell[data-add-day="${d}"]`)),
      D1,
    );
    if (jest) return;
    await klik(page, '#tzNext');
    await page.waitForTimeout(500);
  }
  throw new Error(`Nie znaleziono tygodnia z dniem ${D1}`);
}

async function otworzNowyTermin(page) {
  await klik(page, '#tzAddBtn');
  await page.locator('#tzNewTermOverlay').waitFor({ state: 'attached' });
}

async function wybierzPacjentaWModalu(page, fragmentNazwiska) {
  await page.locator('.tz-nt-item[data-pid]').first().waitFor({ state: 'attached' });
  await ustaw(page, '#tzNtSearch', fragmentNazwiska);
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    const el = document.querySelector('.tz-nt-item[data-pid]');
    if (!el) throw new Error('brak pacjenta na liście modala');
    el.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
  });
}

const czyIsAbsence = (page, dzien) =>
  page.evaluate(
    (d) => Boolean(document.querySelector(`.tz-wx__cell[data-add-day="${d}"].is-absence`)),
    dzien,
  );

// ---------------------------------------------------------------------------------------------

test('I3 — seria nieobecności: awaria w środku i ponowny „Zapisz” nie tworzą duplikatów', async ({
  page,
}) => {
  // Audyt 2026-09-02, I3: seria zapisywana łańcuchem savePatientNote bez id; po błędzie ponowny
  // klik generował nowy seriesId i zapisywał od początku (8 wpisów zamiast 5, 3 nieusuwalne sieroty).
  const { D } = await otworzTerminarz(page);

  await page.evaluate(() => window.VildaTerminarz.setView('week'));
  await otworzNowyTermin(page);
  await klik(page, '#tzNtMode button[data-mode="absence"]');
  await ustaw(page, '#tzNtAbsFrom', D(1));
  await ustaw(page, '#tzNtAbsTo', D(5));

  await uzbrojAwarie(page, 'savePatientNote', 4);
  await klik(page, '#tzNtSave');
  await expect(page.locator('#tzNtErr')).toContainText('Nie udało się zapisać nieobecności');
  await expect(page.locator('#tzNewTermOverlay')).toBeAttached();
  const po1 = (await wszystkieNotatki(page)).filter((n) => n.category === 'absence');
  expect(po1.length).toBe(3);

  // Skrócenie planu po przerwanym zapisie nie może usunąć trzeciego dnia.
  await ustaw(page, '#tzNtAbsTo', D(2));
  await klik(page, '#tzNtSave');
  await expect(page.locator('#tzNtErr')).toContainText('Zmieniono parametry serii');
  expect((await wszystkieNotatki(page)).filter((n) => n.category === 'absence')).toEqual(po1);
  await ustaw(page, '#tzNtAbsTo', D(5));

  // Ponowny „Zapisz” w tym samym modalu — dokończenie serii.
  await klik(page, '#tzNtSave');
  await expect(page.locator('#tzNewTermOverlay')).toHaveCount(0);
  await page.waitForTimeout(500);
  const po2 = (await wszystkieNotatki(page)).filter((n) => n.category === 'absence');
  expect(po2.length).toBe(5);
  expect(uniq(po2.map((n) => n.seriesId)).length).toBe(1);
  expect(po2.every((n) => Boolean(n.seriesId))).toBe(true);
  expect(uniq(po2.map((n) => n.id)).length).toBe(5);
  expect(uniq(po2.map((n) => d10(n.dueDateISO))).sort()).toEqual([D(1), D(2), D(3), D(4), D(5)]);
});

test('I4 — partia z listy oczekujących: awaria procedury w środku, ponowny „Umów” bez drugiego follow-upu', async ({
  page,
}) => {
  // Audyt 2026-09-02, I4: błąd zapisu procedury w środku partii + ponowny „Umów” tworzył DRUGIE
  // przypomnienie „Wynik: …” dla pacjentów sprzed miejsca błędu.
  const { dialogi, D } = await otworzTerminarz(page);
  const pacjenci = [];
  for (const name of ['Adam Partiowy', 'Bartek Partiowy', 'Cezary Partiowy']) {
    const pid = await zapiszPacjenta(page, name);
    await page.evaluate(
      async (a) =>
        window.VildaVault.savePatientNote({
          patientId: a.pid,
          title: 'Gastroskopia',
          body: '',
          category: 'procedura',
          procedureType: 'Gastroskopia',
        }),
      { pid },
    );
    pacjenci.push(pid);
  }
  await page.evaluate(() => window.VildaTerminarz.setView('waitlist'));
  await odswiez(page);
  await page.locator('.tz-wl__chk[data-wl-sel]').first().waitFor({ state: 'attached' });
  await page.evaluate(() =>
    document.querySelectorAll('.tz-wl__chk[data-wl-sel]').forEach((c) => {
      if (!c.checked) c.click();
    }),
  );
  await klik(page, '#tzWlSchedule');
  await page.locator('#tzWlBatchOverlay').waitFor({ state: 'attached' });
  await ustaw(page, '#tzWlbDate', D(4));
  await klik(page, '#tzWlbPendChk');

  // Kolejność zapisów: 1 = procedura A, 2 = wynik A, 3 = procedura B → awaria.
  await uzbrojAwarie(page, 'savePatientNote', 3);
  await klik(page, '#tzWlbSave');
  await expect.poll(() => dialogi.length).toBeGreaterThan(0);
  expect(dialogi[0].tekst).toContain('Nie udało się umówić');
  await expect(page.locator('#tzWlBatchOverlay')).toBeAttached();
  await expect(page.locator('#tzWlbSave')).toBeEnabled();

  await klik(page, '#tzWlbSave');
  await expect(page.locator('#tzWlBatchOverlay')).toHaveCount(0);
  await page.waitForTimeout(500);
  const all = await wszystkieNotatki(page);
  const naPacjenta = pacjenci.map((pid) => ({
    procZTerminem: all.filter((n) => n.patientId === pid && n.category === 'procedura' && n.dueDateISO).length,
    procBezTerminu: all.filter((n) => n.patientId === pid && n.category === 'procedura' && !n.dueDateISO).length,
    wynik: all.filter((n) => n.patientId === pid && n.category === 'wynik-badania').length,
  }));
  expect(naPacjenta).toEqual([
    { procZTerminem: 1, procBezTerminu: 0, wynik: 1 },
    { procZTerminem: 1, procBezTerminu: 0, wynik: 1 },
    { procZTerminem: 1, procBezTerminu: 0, wynik: 1 },
  ]);
});

test('I4 — partia z listy oczekujących: awaria follow-upu „wynik-badania” jest sygnalizowana, pacjent umówiony', async ({
  page,
}) => {
  // Audyt 2026-09-02, I4 (klinicznie najgroźniejsze): błąd zapisu samego follow-upu był połykany
  // cichym catch — pacjent umówiony bez przypomnienia o wyniku i bez sygnału dla lekarza.
  const { dialogi, D } = await otworzTerminarz(page);
  const pacjenci = [];
  for (const name of ['Daniel Wynikowy', 'Emil Wynikowy']) {
    const pid = await zapiszPacjenta(page, name);
    await page.evaluate(
      async (a) =>
        window.VildaVault.savePatientNote({
          patientId: a.pid,
          title: 'Kolonoskopia',
          body: '',
          category: 'procedura',
          procedureType: 'Kolonoskopia',
        }),
      { pid },
    );
    pacjenci.push(pid);
  }
  await page.evaluate(() => window.VildaTerminarz.setView('waitlist'));
  await odswiez(page);
  await page.locator('.tz-wl__chk[data-wl-sel]').first().waitFor({ state: 'attached' });
  await page.evaluate(() =>
    document.querySelectorAll('.tz-wl__chk[data-wl-sel]').forEach((c) => {
      if (!c.checked) c.click();
    }),
  );
  await klik(page, '#tzWlSchedule');
  await page.locator('#tzWlBatchOverlay').waitFor({ state: 'attached' });
  await ustaw(page, '#tzWlbDate', D(5));
  await klik(page, '#tzWlbPendChk');

  // 2. wywołanie = follow-up „Wynik” pierwszego pacjenta → awaria.
  await uzbrojAwarie(page, 'savePatientNote', 2);
  await klik(page, '#tzWlbSave');
  await expect(page.locator('#tzWlBatchOverlay')).toHaveCount(0);
  await expect.poll(() => dialogi.length).toBeGreaterThan(0);
  expect(dialogi.length).toBe(1);
  expect(dialogi[0].tekst).toContain('Daniel Wynikowy');
  expect(dialogi[0].tekst).toMatch(/Wynik/);

  await page.waitForTimeout(400);
  const all = await wszystkieNotatki(page);
  const naPacjenta = pacjenci.map((pid) => ({
    procZTerminem: all.filter((n) => n.patientId === pid && n.category === 'procedura' && n.dueDateISO).length,
    wynik: all.filter((n) => n.patientId === pid && n.category === 'wynik-badania').length,
  }));
  // Pacjent 1 umówiony (bez follow-upu — lekarz dostał komunikat), pacjent 2 w komplecie.
  expect(naPacjenta).toEqual([
    { procZTerminem: 1, wynik: 0 },
    { procZTerminem: 1, wynik: 1 },
  ]);
  // Umówieni pacjenci zniknęli z listy oczekujących — ponowny „Umów” nie ma czego zdublować.
  await odswiez(page);
  await expect(page.locator('.tz-wl__chk[data-wl-sel]')).toHaveCount(0);
});

test('I5 — „Usuń całą serię” zachowuje odnotowane (wykonane) podania leku', async ({ page }) => {
  // Audyt 2026-09-02, I5: Sa(t,null) kasowało też wpisy z completedAtISO (podane dawki) —
  // trwała utrata historii dawek, potwierdzenie „Na pewno usunąć całą serię?” nie uprzedzało.
  const { dialogi, D, D1 } = await otworzTerminarz(page);
  const pid = await zapiszPacjenta(page, 'Ola Seriowa');
  const ids = [];
  for (let k = 1; k <= 3; k += 1) {
    const id = await page.evaluate(
      async (a) =>
        (
          await window.VildaVault.savePatientNote(
            Object.assign(
              {
                patientId: a.pid,
                title: 'Lek X',
                body: '',
                category: 'treatment',
                dueDateISO: a.d,
                dueTime: '09:00',
                seriesId: 'S-I5-e2e',
              },
              a.done ? { completedAtISO: new Date().toISOString() } : {},
            )
          )
        ).id,
      { pid, d: D(k), done: k === 1 },
    );
    ids.push(id);
  }
  await idzDoTygodnia(page, D1);
  await odswiez(page);
  await page.locator(`.tz-wb[data-note-id="${ids[2]}"]`).waitFor({ state: 'attached' });
  await klik(page, `.tz-wb[data-note-id="${ids[2]}"]`);
  await page.locator('.tz-pop button[data-pop="delseries"]').waitFor({ state: 'attached' });
  await klik(page, '.tz-pop button[data-pop="delseries"]'); // uzbrojenie („Na pewno…?”)
  await klik(page, '.tz-pop button[data-pop="delseries"]'); // wykonanie

  await expect.poll(() => dialogi.length).toBeGreaterThan(0);
  const potwierdzenie = dialogi.find((d) => d.typ === 'confirm');
  expect(potwierdzenie, JSON.stringify(dialogi)).toBeTruthy();
  expect(potwierdzenie.tekst).toMatch(/zachowan/i);
  expect(potwierdzenie.tekst).toMatch(/2 zaplanowane wpisy/);

  await expect
    .poll(async () => (await wszystkieNotatki(page)).filter((n) => n.seriesId === 'S-I5-e2e').length)
    .toBe(1);
  const zostaly = (await wszystkieNotatki(page)).filter((n) => n.seriesId === 'S-I5-e2e');
  expect(zostaly[0].id).toBe(ids[0]);
  expect(Boolean(zostaly[0].completedAtISO)).toBe(true);
  expect(d10(zostaly[0].dueDateISO)).toBe(D(1));
});

test('Przełóż o … liczy nową datę z rekordu w sejfie, nie z kopii w widoku', async ({ page }) => {
  // Krawędź „a” z kontroli PR 5 (#170): Mn() brało datę bazową z kopii wpisu trzymanej przez
  // widok/popover (pt(t) || Q()), więc gdy wizyta została w tle przesunięta (scalanie z innego
  // urządzenia, którego moduł jeszcze nie zdążył pokazać), „+1 tydzień” liczyło od NIEAKTUALNEJ
  // daty i zapisywało stary termin — zapis bez widocznego skutku (payload jest intencyjny, więc
  // pozostałe pola ocalały). Nieaktualność kopii odtwarzamy zamrażając listę, z której moduł
  // buduje widok; sam odczyt pojedynczej notatki (getPatientNote) zostaje prawdziwy.
  const { D, D1 } = await otworzTerminarz(page);
  const pid = await zapiszPacjenta(page, 'Renata Przekladana');
  // „Przełóż” jest we wszystkich kategoriach pacjenta (od 2026-09-11 obok „Nie zgłosił się”).
  const id = await page.evaluate(
    async (a) =>
      (
        await window.VildaVault.savePatientNote({
          patientId: a.pid,
          title: 'Obserwacja',
          body: '',
          category: 'observation',
          dueDateISO: a.d,
          dueTime: '09:00',
        })
      ).id,
    { pid, d: D(1) },
  );

  await idzDoTygodnia(page, D1);
  await odswiez(page);
  await page.locator(`.tz-wb[data-note-id="${id}"]`).waitFor({ state: 'attached' });

  // Od tej chwili moduł widzi zamrożoną listę — jego kopia wpisu przestaje nadążać za sejfem.
  await page.evaluate(() => {
    const v = window.VildaVault;
    const methods = ['listPatientNotesInRange', 'listPatientNotesDueByDate'];
    const caches = new Map(methods.map(name => [name, new Map()]));
    window.__frozenCalendarReadHits = 0;
    function freezeReads(source) {
      const frozen = { ...source };
      methods.forEach(name => {
        const original = source[name], cache = caches.get(name);
        frozen[name] = async function (...args) {
          const key = JSON.stringify(args);
          if (!cache.has(key)) cache.set(key, await original.apply(source, args));
          else window.__frozenCalendarReadHits += 1;
          return cache.get(key);
        };
      });
      return Object.freeze(frozen);
    }
    const create = v.createCalendarReader;
    if (typeof create === 'function') {
      // Preserve the reader's lifetime/session arguments while freezing the
      // UI snapshot across refreshes; getPatientNote remains the real vault API.
      v.createCalendarReader = function (...args) { return freezeReads(create.apply(this, args)); };
    } else {
      const frozen = freezeReads(v);
      methods.forEach(name => { v[name] = frozen[name]; });
    }
  });
  // Jedno odświeżenie JESZCZE przed zmianą w tle — od teraz moduł widzi tylko tę migawkę.
  await odswiez(page);

  // W TLE (jak scalanie z innego urządzenia) wizyta przenosi się o dwa dni.
  await page.evaluate(
    async (a) => {
      await window.VildaVault.savePatientNote({ id: a.id, patientId: a.pid, dueDateISO: a.d });
    },
    { id, pid, d: D(3) },
  );
  await expect
    .poll(async () =>
      page.evaluate(
        async (i) => String((await window.VildaVault.getPatientNote(i)).dueDateISO).slice(0, 10),
        id,
      ),
    )
    .toBe(D(3));
  await expect.poll(() => page.evaluate(() => window.__frozenCalendarReadHits)).toBeGreaterThan(0);
  // Widok nadal pokazuje wpis w starym dniu — dokładnie ta sytuacja, w której klika lekarz.
  expect(
    await page.evaluate(
      (noteId) => Boolean(document.querySelector(`.tz-wb[data-note-id="${noteId}"]`)),
      id,
    ),
    'widok trzyma nieaktualną kopię wpisu',
  ).toBe(true);

  // Popover → „Przełóż” → „+1 tydzień”, wszystko na nieaktualnej kopii.
  await page.evaluate((noteId) => {
    document.querySelector(`.tz-wb[data-note-id="${noteId}"]`).click();
    const b = document.querySelector('.tz-pop button[data-pop="postpone"]');
    if (!b) throw new Error('brak przycisku „Przełóż” w popoverze');
    b.click();
    const plus = Array.from(document.querySelectorAll('.tz-postpone-menu button')).find(
      (x) => (x.textContent || '').indexOf('+1 tydzie') === 0,
    );
    if (!plus) throw new Error('brak przycisku „+1 tydzień” w menu');
    plus.click();
  }, id);

  // +1 tydzień ma być liczone od D(3) — aktualnej daty w sejfie — a nie od D(1) z kopii.
  await expect
    .poll(
      async () =>
        page.evaluate(
          async (i) => String((await window.VildaVault.getPatientNote(i)).dueDateISO).slice(0, 10),
          id,
        ),
      { timeout: 8000 },
    )
    .toBe(D(10));
  const po = await page.evaluate(async (i) => window.VildaVault.getPatientNote(i), id);
  expect(po.title, 'reszta pól nietknięta').toBe('Obserwacja');
  expect(po.dueTime, 'godzina nietknięta').toBe('09:00');
});

test('Po awarii trzeciego zapisu seria B nie korzysta z identyfikatorów serii A', async ({ page }) => {
  const { dialogi } = await otworzTerminarz(page);
  const a = await zapiszPacjenta(page, 'Fikcyjny Antoni');
  const b = await zapiszPacjenta(page, 'Fikcyjna Beata');
  expect(a).not.toBe(b);
  const wpisy = () => page.evaluate(async () =>
    (await window.VildaVault.listAllPatientNotes()).sort((x, y) => x.dueDateISO.localeCompare(y.dueDateISO))
  );
  // Ten sam pierwszy poniedziałek. Stary formularz uznawał pierwsze podanie B za
  // zapisane i nadpisywał drugie podanie A, bo pamiętał pozycje w poprzedniej serii.
  const przygotujSerie = async (osoba, odstep) => {
    await klik(page, '#tzNtCats [data-cat="treatment"]');
    await ustaw(page, '#tzNtTitle', 'Seria fikcyjna ' + osoba);
    await ustaw(page, '#tzNtDate', '2027-01-11');
    await klik(page, '#tzNtClinToggle');
    await ustaw(page, '#tzNtBody', 'Opis ' + osoba);
    await klik(page, '#tzNtClinToggle');
    await klik(page, `#tzNtRxStep [data-step="${odstep}"]`);
    await klik(page, '#tzNtRxHorizon [data-mon="3"]');
    await klik(page, '#tzNtSave');
    await expect(page.locator('#tzRxDlg #tzRxSave')).toBeVisible();
  };
  await otworzNowyTermin(page);
  await wybierzPacjentaWModalu(page, 'Antoni');
  await przygotujSerie('A', 7);
  await uzbrojAwarie(page, 'savePatientNote', 3);
  await klik(page, '#tzRxDlg #tzRxSave');
  await expect.poll(() => dialogi.map(d => d.tekst)).toEqual([
    expect.stringContaining('SYMULOWANA AWARIA savePatientNote #3'),
  ]);
  const zapisaneA = await wpisy();
  expect(zapisaneA.map(n => d10(n.dueDateISO))).toEqual(['2027-01-11', '2027-01-18']);
  const seriaA = zapisaneA[0].seriesId;
  expect(seriaA).toBeTruthy();
  for (const n of zapisaneA) {
    expect(n).toMatchObject({ patientId: a, seriesId: seriaA, title: 'Seria fikcyjna A', body: 'Opis A' });
  }

  await klik(page, '#tzRxDlg #tzRxCancel');
  await wybierzPacjentaWModalu(page, 'Beata');
  await expect(page.locator('#tzNtSearch')).toHaveValue('Fikcyjna Beata');
  await expect(page.locator('#tzNtTitle')).toHaveValue('Wizyta kontrolna');
  await expect(page.locator('#tzNtBody')).toHaveValue('');
  await expect(page.locator('#tzNtCats [data-cat="followup"]')).toHaveClass(/is-on/);
  await expect(page.locator('#tzNtRxStep [data-step="0"]')).toHaveClass(/is-on/);
  await expect(page.locator('#tzNtRxHorizon [data-mon="12"]')).toHaveClass(/is-on/);
  await przygotujSerie('B', 28);
  await klik(page, '#tzRxDlg #tzRxSave');
  await expect(page.locator('#tzNewTermOverlay')).toHaveCount(0, { timeout: 15_000 });

  const razem = await wpisy();
  expect(razem.filter(n => n.patientId === a)).toEqual(zapisaneA);
  const zapisaneB = razem.filter(n => n.patientId === b);
  expect(zapisaneB.map(n => d10(n.dueDateISO))).toEqual(['2027-01-11', '2027-02-08', '2027-03-08', '2027-04-05']);
  const seriaB = zapisaneB[0].seriesId;
  expect(seriaB).toBeTruthy();
  expect(seriaB).not.toBe(seriaA);
  for (const n of zapisaneB) {
    expect(n).toMatchObject({
      patientId: b, seriesId: seriaB, seriesRule: { stepDays: 28, horizonMonths: 3 },
      title: 'Seria fikcyjna B', body: 'Opis B',
    });
  }
  expect(razem).toHaveLength(6);
  expect(uniq(razem.map(n => n.id))).toHaveLength(6);
  expect(dialogi).toHaveLength(1);
});

test.describe('Ponowienie niepełnej serii A', () => {
  // Podania co cztery tygodnie wypadają w soboty. Podgląd domyślnie
  // przenosi każde z nich na piątek, bez przesuwania pozostałych.
  const daty = ['2027-01-08', '2027-02-05', '2027-03-05', '2027-04-02'];
  const poczatek = '2027-01-09';
  const tytul = 'Seria fikcyjna A';
  const dawka = 'Dawka A';
  const zapisz = '#tzRxDlg #tzRxSave';

  async function przerwijSerie(page, { poZapisie = false } = {}) {
    const { dialogi } = await otworzTerminarz(page);
    const patientId = await zapiszPacjenta(page, 'Fikcyjny Antoni');
    await otworzNowyTermin(page);
    await wybierzPacjentaWModalu(page, 'Antoni');
    await klik(page, '#tzNtCats [data-cat="treatment"]');
    await ustaw(page, '#tzNtTitle', tytul);
    await ustaw(page, '#tzNtDate', poczatek);
    await klik(page, '#tzNtClinToggle');
    await ustaw(page, '#tzNtTpl', 'med-start');
    await ustaw(page, '#tzNtMedName', 'Fikcyjny lek A');
    await ustaw(page, '#tzNtMedDose', dawka);
    await klik(page, '#tzNtRxStep [data-step="28"]');
    await klik(page, '#tzNtRxHorizon [data-mon="3"]');
    await klik(page, '#tzNtSave');
    await uzbrojAwarie(page, 'savePatientNote', 3, { poZapisie });
    await klik(page, zapisz);
    await expect.poll(() => dialogi.map(d => d.tekst)).toEqual([
      expect.stringContaining('SYMULOWANA AWARIA savePatientNote #3'),
    ]);

    const wpisy = () => page.evaluate(async () =>
      (await window.VildaVault.listAllPatientNotes()).sort((x, y) => x.dueDateISO.localeCompare(y.dueDateISO))
    );
    const przed = await wpisy();
    expect(przed.map(n => d10(n.dueDateISO))).toEqual(daty.slice(0, poZapisie ? 3 : 2));
    const seriesId = przed[0].seriesId;
    expect(seriesId).toBeTruthy();

    async function sprawdzOdmowe() {
      const index = dialogi.length;
      await klik(page, zapisz);
      await expect.poll(() => dialogi.slice(index).map(d => d.tekst)).toEqual([
        expect.stringContaining('Zmieniono parametry serii'),
      ]);
      await expect(page.locator(zapisz)).toBeVisible();
      // Całe rekordy, łącznie z identyfikatorami, wersjami, datami i dawkami.
      expect(await wpisy()).toEqual(przed);
    }

    async function dokonczSerie() {
      const liczbaDialogow = dialogi.length;
      await klik(page, zapisz);
      await expect(page.locator('#tzNewTermOverlay')).toHaveCount(0, { timeout: 15_000 });
      expect(dialogi).toHaveLength(liczbaDialogow);
      const po = await wpisy();
      expect(po.slice(0, przed.length)).toEqual(przed);
      expect(po.map(n => d10(n.dueDateISO))).toEqual(daty);
      expect(uniq(po.map(n => n.id))).toHaveLength(4);
      for (const n of po) {
        expect(n).toMatchObject({
          patientId, seriesId, title: tytul, category: 'treatment',
          medication: { action: 'start', name: 'Fikcyjny lek A', dose: dawka },
          seriesRule: { stepDays: 28, horizonMonths: 3, anchorISO: poczatek },
        });
      }
    }
    return { sprawdzOdmowe, dokonczSerie, przed, wpisy, dialogi };
  }

  test('zmiana tytułu, dawki, odstępu lub daty w tym samym formularzu wstrzymuje zapis', async ({ page }) => {
    const { sprawdzOdmowe, dokonczSerie } = await przerwijSerie(page);
    await klik(page, '#tzRxDlg #tzRxCancel');
    for (const [pole, zmiana, oryginal] of [
      ['#tzNtTitle', 'Zmieniony tytuł', tytul],
      ['#tzNtMedDose', 'Zmieniona dawka', dawka],
      ['#tzNtDate', '2027-01-12', poczatek],
    ]) {
      await test.step(pole, async () => {
        await ustaw(page, pole, zmiana);
        await klik(page, '#tzNtSave');
        await sprawdzOdmowe();
        await klik(page, '#tzRxDlg #tzRxCancel');
        await ustaw(page, pole, oryginal);
      });
    }
    await klik(page, '#tzNtRxStep [data-step="14"]');
    await klik(page, '#tzNtSave');
    await sprawdzOdmowe();
    await klik(page, '#tzRxDlg #tzRxCancel');
    await klik(page, '#tzNtRxStep [data-step="28"]');
    await klik(page, '#tzNtSave');
    await dokonczSerie();
  });

  test('po utracie potwierdzenia trzeciego podania ponowienie dopisuje tylko czwarte', async ({ page }) => {
    const { przed, dokonczSerie } = await przerwijSerie(page, { poZapisie: true });
    expect(przed[2].createdAtISO).toBeTruthy();
    expect(przed[2].updatedAtISO).toBeTruthy();
    await dokonczSerie();
  });

  for (const usun of [false, true]) {
    test(`ponowienie wstrzymuje zapis po ${usun ? 'usunięciu' : 'korekcie'} wcześniejszego terminu`, async ({ page }) => {
      const { przed, wpisy, dialogi } = await przerwijSerie(page);
      const { id, patientId } = przed[0];
      await page.evaluate(({ id, patientId, usun }) => usun
        ? window.VildaVault.removePatientNote(id)
        : window.VildaVault.savePatientNote({ id, patientId, title: 'Fikcyjna korekta' }),
      { id, patientId, usun });
      const stanPoZmianie = await wpisy();
      if (usun) expect(stanPoZmianie).toEqual(przed.slice(1));
      else expect(stanPoZmianie[0].title).toBe('Fikcyjna korekta');
      await klik(page, zapisz);
      await expect.poll(() => dialogi[1]?.tekst).toContain('Seria zmieniła się');
      expect(await wpisy()).toEqual(stanPoZmianie);
    });
  }

  for (const [nazwa, przycisk] of [['Jednorazowo', '#tzNtSave'], ['Pełny edytor', '#tzNtFull']]) {
    test(`„${nazwa}” nie pozwala ominąć blokady`, async ({ page }) => {
      const { wpisy, przed } = await przerwijSerie(page);
      await klik(page, '#tzRxDlg #tzRxCancel');
      if (przycisk === '#tzNtSave') await klik(page, '#tzNtRxStep [data-step="0"]');
      await klik(page, przycisk);
      await expect(page.locator('#tzNtErr')).toBeVisible();
      await expect(page.locator('#tzNtErr')).toContainText('Zmieniono parametry serii');
      await expect(page.locator('#tzRxDlg, #tzNoteEditorOverlay')).toHaveCount(0);
      expect(await wpisy()).toEqual(przed);
    });
  }

  test('podgląd chroni zarówno zapisany termin, jak i termin oczekujący na zapis', async ({ page }) => {
    const { sprawdzOdmowe, dokonczSerie } = await przerwijSerie(page);
    for (const sobota of ['2027-02-06', '2027-03-06']) {
      const wiersz = `#tzRxDlg [data-sched="${sobota}"]`;
      await klik(page, wiersz + ' [data-act="leave"]');
      await sprawdzOdmowe();
      await klik(page, wiersz + ' [data-act="shift"]');
    }
    await dokonczSerie();
  });
});

test('Seria podań leku: chip „Przelicz kolejne od nowej daty” nie kasuje przesunięcia na dzień roboczy', async ({
  page,
}) => {
  // Krawędź „b” z kontroli PR 5 (#170), wada zastana (kod sprzed PR 1): handler chipa
  // `.tzrx-reb` zapisywał decyzję jako `e[dzien] = { rebase }` — bez pola `mode`. Domyślne
  // przesunięcie kolizji na najbliższy dzień roboczy powstaje dopiero przy liczeniu dat, więc
  // sam klik w chip (bez wyboru trybu) kasował je i podanie zostawało w sobotę, mimo że dialog
  // przez cały czas pokazywał datę roboczą.
  const { D, D1, dialogi } = await otworzTerminarz(page);
  await zapiszPacjenta(page, 'Lucjan Sobotni');

  await otworzNowyTermin(page);
  await wybierzPacjentaWModalu(page, 'Sobotni');
  await klik(page, '#tzNtCats .tz-ntcat[data-cat="treatment"]');
  await ustaw(page, '#tzNtDate', D1);
  await klik(page, '#tzNtRxStep .tz-ntcat[data-step="custom"]');
  await ustaw(page, '#tzNtRxStepInput', '5'); // poniedziałek + 5 dni = sobota
  await klik(page, '#tzNtSave');

  const sobota = D(6); // D1 + 5 dni
  await page.locator(`#tzRxDlg [data-sched="${sobota}"]`).waitFor({ state: 'attached' });

  const stanChipow = (dzien) =>
    page.evaluate(
      (d) => {
        const wiersz = document.querySelector(`#tzRxDlg [data-sched="${d}"]`);
        if (!wiersz) return null;
        const chip = (sel) => {
          const el = wiersz.querySelector(sel);
          return el ? el.className.indexOf(' on') >= 0 || el.classList.contains('on') : null;
        };
        return {
          zostaw: chip('.tzrx-act[data-act="leave"]'),
          roboczy: chip('.tzrx-act[data-act="shift"]'),
          przenies: chip('.tzrx-act[data-act="manual"]'),
        };
      },
      dzien,
    );

  expect(await stanChipow(sobota), 'domyślnie zaznaczone przesunięcie na dzień roboczy').toEqual({
    zostaw: false,
    roboczy: true,
    przenies: false,
  });

  // Klik w chip przeliczania — BEZ dotykania chipów trybu.
  await klik(page, `#tzRxDlg [data-sched="${sobota}"] .tzrx-reb[data-reb="single"]`);
  expect(
    await stanChipow(sobota),
    'chip przeliczania nie może skasować wyboru „najbliższy roboczy”',
  ).toEqual({ zostaw: false, roboczy: true, przenies: false });

  await klik(page, '#tzRxDlg #tzRxSave');
  await expect
    .poll(async () => (await wszystkieNotatki(page)).filter((n) => n.category === 'treatment').length)
    .toBeGreaterThan(1);
  const podania = (await wszystkieNotatki(page))
    .filter((n) => n.category === 'treatment')
    .map((n) => d10(n.dueDateISO));
  const weekendy = podania.filter((d) => {
    const dow = new Date(`${d}T12:00:00`).getDay();
    return dow === 0 || dow === 6;
  });
  expect(weekendy, `podania w weekend: ${JSON.stringify(podania)}`).toEqual([]);
  expect(podania, 'sobotnia kolizja nie została zapisana w sobotę').not.toContain(sobota);
  expect(podania, 'kolizja wylądowała w najbliższym dniu roboczym (piątek — reguła remisu silnika)')
    .toContain(D(5));
  expect(dialogi.filter((x) => x.typ === 'alert'), JSON.stringify(dialogi)).toEqual([]);
});

test('Widok serii ostrzega o nierównych odstępach i czyści martwy klucz po PR 3', async ({ page }) => {
  // Serie miesięczne zapisane przed poprawką silnika dat (PR 3) mają luki — daty są
  // materializowane przy zapisie, więc nic ich później nie przelicza, a reguła serii nie jest
  // przechowywana dla serii nieobecności/zajęć (tylko seriesId), więc automatyczna naprawa
  // musiałaby zgadywać intencję. Zamiast tego widok serii liczy rozrzut odstępów i ostrzega.
  const { D, D1 } = await otworzTerminarz(page);
  const pid = await zapiszPacjenta(page, 'Seweryn Nierowny');
  const dni = [D(1), D(32), D(93)]; // odstępy 31 i 61 dni — luka po pominiętym miesiącu
  const ids = [];
  for (let k = 0; k < dni.length; k += 1) {
    const id = await page.evaluate(
      async (a) =>
        (
          await window.VildaVault.savePatientNote({
            patientId: a.pid,
            title: 'Lek Y',
            body: '',
            category: 'treatment',
            dueDateISO: a.d,
            dueTime: '09:00',
            seriesId: 'S-LUKA-e2e',
          })
        ).id,
      { pid, d: dni[k] },
    );
    ids.push(id);
  }

  // Martwy klucz sprzed PR 3 znika przy starcie modułu.
  await page.evaluate(() => localStorage.setItem('vilda-tz-rx-rebase-v1', 'full'));
  await page.reload({ waitUntil: 'load' });
  await odblokujPoReload(page, (await page.evaluate(() => window.VildaVault.getCurrentUser().userId)));
  expect(
    await page.evaluate(() => localStorage.getItem('vilda-tz-rx-rebase-v1')),
    'nieużywany od PR 3 klucz jest sprzątany',
  ).toBe(null);

  await idzDoTygodnia(page, D1);
  await odswiez(page);
  await page.locator(`.tz-wb[data-note-id="${ids[0]}"]`).waitFor({ state: 'attached' });
  await page.evaluate((noteId) => {
    document.querySelector(`.tz-wb[data-note-id="${noteId}"]`).click();
    const b = document.querySelector('.tz-pop button[data-pop="series"]');
    if (!b) throw new Error('brak przycisku „Pokaż całą serię”');
    b.click();
  }, ids[0]);

  await page.locator('#tzSeriesDlg').waitFor({ state: 'attached' });
  await expect
    .poll(async () => page.evaluate(() => document.querySelector('#tzSeriesDlg').textContent))
    .toContain('Odstępy w tej serii są nierówne');
  const tekst = await page.evaluate(() => document.querySelector('#tzSeriesDlg').textContent);
  expect(tekst, 'ostrzeżenie podaje zmierzony rozrzut').toContain('od 31 do 61 dni');
});

test('I6 — rezerwacja terminu listy: awaria harmonogramu i ponowny „Zapisz” dają dokładnie jedną notatkę', async ({
  page,
}) => {
  // Audyt 2026-09-02, I6: najpierw zapis notatki-rezerwacji, potem setWaitlistSchedule — porażka
  // harmonogramu zostawiała blok 🔒 bez harmonogramu, a retry tworzył KOLEJNĄ notatkę.
  const { dialogi, D } = await otworzTerminarz(page);
  await page.evaluate(async () => {
    await window.VildaVault.addWaitlistList('Biopsja tarczycy');
  });
  await page.evaluate(() => window.VildaTerminarz.setView('waitlist'));
  await odswiez(page);
  await page.locator('[data-wl-sched]').first().waitFor({ state: 'attached' });
  await page.evaluate(() => {
    const b =
      [...document.querySelectorAll('[data-wl-sched]')].find((x) =>
        /Biopsja/i.test(x.getAttribute('data-wl-sched') || ''),
      ) || document.querySelector('[data-wl-sched]');
    b.click();
  });
  await page.locator('#tzSchedOverlay').waitFor({ state: 'attached' });
  await ustaw(page, '#tzSchedDate', D(3));
  await ustaw(page, '#tzSchedTime', '10:00');
  await page.evaluate(() => {
    const c = document.querySelector('#tzSchedResv');
    if (!c.checked) c.click();
  });

  const rezerwacje = async () => (await wszystkieNotatki(page)).filter((n) => n.category === 'reservation');
  const harmonogramy = () => page.evaluate(async () => window.VildaVault.getWaitlistSchedules());

  await uzbrojAwarie(page, 'setWaitlistSchedule', 1);
  await klik(page, '#tzSchedSave');
  await expect.poll(() => dialogi.length).toBeGreaterThan(0);
  expect(dialogi[0].tekst).toMatch(/Nie udało się/);
  await expect(page.locator('#tzSchedOverlay')).toBeAttached();
  await page.waitForTimeout(300);
  // Sedno I6: porażka harmonogramu nie może zostawić osieroconej notatki-rezerwacji (blok 🔒).
  expect((await rezerwacje()).length).toBe(0);
  expect(Object.keys((await harmonogramy()) || {}).length).toBe(0);

  await klik(page, '#tzSchedSave');
  await expect(page.locator('#tzSchedOverlay')).toHaveCount(0);
  await page.waitForTimeout(500);
  const rez = await rezerwacje();
  const harm = (await harmonogramy()) || {};
  expect(rez.length).toBe(1);
  const klucze = Object.keys(harm);
  expect(klucze.length).toBe(1);
  expect(harm[klucze[0]].reservationNoteId).toBe(rez[0].id);
  expect(harm[klucze[0]].dateISO).toBe(D(3));
  expect(rez[0].dueTime).toBe('10:00');
});

test('I7 — cache dni nieobecności: brak fantomu po odrzuconym zapisie i po usunięciu na innym urządzeniu', async ({
  page,
}) => {
  // Audyt 2026-09-02, I7: cache bt mutowany PRZED rozstrzygnięciem promes bez rollbacku; In()
  // czyścił bt tylko dla dni obecnych w notesByDay → fantomowy „dzień wolny” (fałszywe ostrzeżenie
  // „Dzień nieobecności” przy umawianiu, oznaczenie w widoku tygodnia) aż do przeładowania strony.
  const { D, D1 } = await otworzTerminarz(page);
  const pid = await zapiszPacjenta(page, 'Filip Fantomowy');

  // (a) prawdziwa nieobecność D2–D3, potem usunięcie D2 „na innym urządzeniu” + refresh.
  await idzDoTygodnia(page, D1);
  await otworzNowyTermin(page);
  await klik(page, '#tzNtMode button[data-mode="absence"]');
  await ustaw(page, '#tzNtAbsFrom', D(2));
  await ustaw(page, '#tzNtAbsTo', D(3));
  await klik(page, '#tzNtSave');
  await expect(page.locator('#tzNewTermOverlay')).toHaveCount(0);
  await odswiez(page);
  expect(await czyIsAbsence(page, D(2))).toBe(true);
  expect(await czyIsAbsence(page, D(3))).toBe(true);

  const n2 = (await wszystkieNotatki(page)).find(
    (n) => n.category === 'absence' && d10(n.dueDateISO) === D(2),
  );
  expect(n2).toBeTruthy();
  await page.evaluate((id) => window.VildaVault.removePatientNote(id), n2.id);
  await odswiez(page);
  expect(await czyIsAbsence(page, D(2))).toBe(false);
  expect(await czyIsAbsence(page, D(3))).toBe(true);

  // (b) odrzucony zapis nieobecności D5 → umawianie pacjenta na D5 nie może pytać o „Dzień nieobecności”.
  await otworzNowyTermin(page);
  await klik(page, '#tzNtMode button[data-mode="absence"]');
  await ustaw(page, '#tzNtAbsFrom', D(5));
  await ustaw(page, '#tzNtAbsTo', D(5));
  await uzbrojAwarie(page, 'savePatientNote', 1);
  await klik(page, '#tzNtSave');
  await expect(page.locator('#tzNtErr')).toContainText('Nie udało się zapisać nieobecności');
  await klik(page, '#tzNtCancel');
  await expect(page.locator('#tzNewTermOverlay')).toHaveCount(0);
  await odswiez(page);
  expect(await czyIsAbsence(page, D(5))).toBe(false);

  await otworzNowyTermin(page);
  await wybierzPacjentaWModalu(page, 'Fantomowy');
  await ustaw(page, '#tzNtTitle', 'Kontrola wzrostu');
  await ustaw(page, '#tzNtDate', D(5));
  await klik(page, '#tzNtSave');
  await expect(page.locator('#tzNewTermOverlay')).toHaveCount(0);
  expect(await page.locator('#tzAbsWarn').count()).toBe(0);
  const wizyty = (await wszystkieNotatki(page)).filter(
    (n) => n.patientId === pid && d10(n.dueDateISO) === D(5),
  );
  expect(wizyty.length).toBe(1);
});

test('K3 — usunięcie listy oczekujących: awaria sprzątania rezerwacji jest zgłaszana, lista nie znika, a ponowna próba domyka', async ({
  page,
}) => {
  // Kontrola końcowa audytu 2026-09-02, K3 (z I6): removeWaitlistList opakowywało sprzątanie
  // w try{}catch{} — przy awarii kasowania notatki-rezerwacji kończyło się CICHYM SUKCESEM:
  // lista znikała, a w kalendarzu zostawała osierocona rezerwacja (blok z kłódką) bez komunikatu
  // i bez ścieżki sprzątnięcia z UI. Awaria wstrzykiwana NAJNIŻEJ, jak się da (pierwsze
  // IDBObjectStore.delete rzuca), więc idzie przez całą ścieżkę sejfu, nie przez podmianę API.
  const { dialogi, D } = await otworzTerminarz(page);
  const rezerwacje = async () => (await wszystkieNotatki(page)).filter((n) => n.category === 'reservation');
  const harmonogramy = async () =>
    Object.keys((await page.evaluate(() => window.VildaVault.getWaitlistSchedules())) || {});
  const listy = async () => Object.keys(await page.evaluate(() => window.VildaVault.getWaitlistLists()));

  // Pusta lista z terminem i zarezerwowanym miejscem w kalendarzu (przycisk „Usuń listę”
  // pokazuje się tylko przy liście bez pacjentów).
  await page.evaluate(async () => {
    await window.VildaVault.addWaitlistList('Rezonans');
  });
  await page.evaluate(() => window.VildaTerminarz.setView('waitlist'));
  await odswiez(page);
  await page.locator('[data-wl-sched]').first().waitFor({ state: 'attached' });
  await page.evaluate(() => document.querySelector('[data-wl-sched]').click());
  await page.locator('#tzSchedOverlay').waitFor({ state: 'attached' });
  await ustaw(page, '#tzSchedDate', D(3));
  await ustaw(page, '#tzSchedTime', '15:00');
  await page.evaluate(() => {
    const c = document.querySelector('#tzSchedResv');
    if (!c.checked) c.click();
  });
  await klik(page, '#tzSchedSave');
  await expect(page.locator('#tzSchedOverlay')).toHaveCount(0);
  await page.waitForTimeout(600);
  expect((await rezerwacje()).length).toBe(1);
  await odswiez(page);

  // Pierwsze delete() w IndexedDB rzuca — to dokładnie krok kasowania notatki-rezerwacji.
  await page.evaluate(() => {
    const proto = IDBObjectStore.prototype;
    const orig = proto.delete;
    let uzyte = false;
    proto.delete = function (...a) {
      if (!uzyte) {
        uzyte = true;
        proto.delete = orig;
        throw new Error('SYMULOWANA AWARIA IndexedDB.delete');
      }
      return orig.apply(this, a);
    };
  });
  const dialogowPrzed = dialogi.length;
  await page.locator('[data-wl-dellist]').first().waitFor({ state: 'attached' });
  await page.evaluate(() => document.querySelector('[data-wl-dellist]').click());
  await expect.poll(() => dialogi.length).toBeGreaterThan(dialogowPrzed + 1); // confirm + alert
  await page.waitForTimeout(800);

  const komunikat = dialogi.slice(dialogowPrzed).map((d) => d.tekst).join(' || ');
  expect(komunikat, 'lekarz dostaje jawny komunikat zamiast cichego sukcesu').toContain(
    'Nie udało się usunąć listy',
  );
  expect(komunikat, 'komunikat mówi, czego nie udało się usunąć').toContain('rezerwacji');
  expect(komunikat, 'komunikat mówi, że reszta została bez zmian').toContain('pozostają bez zmian');

  // Stan po awarii jest spójny: nic nie znikło, w kalendarzu nie ma sieroty.
  expect(await listy(), 'lista NIE znika przy nieudanym sprzątaniu').toHaveLength(1);
  expect(await harmonogramy(), 'termin listy zostaje').toHaveLength(1);
  expect((await rezerwacje()).length, 'rezerwacja zostaje (brak sieroty i brak cichej utraty)').toBe(1);

  // Widok odświeżony po błędzie — przycisk „Usuń listę” znowu klikalny.
  await page.locator('[data-wl-dellist]').first().waitFor({ state: 'attached' });
  expect(await page.evaluate(() => document.querySelector('[data-wl-dellist]').disabled)).toBe(false);

  // Ponowne kliknięcie po ustaniu awarii domyka sprzątanie.
  await page.evaluate(() => document.querySelector('[data-wl-dellist]').click());
  await expect.poll(async () => (await listy()).length, { timeout: 8000 }).toBe(0);
  await page.waitForTimeout(400);
  expect(await harmonogramy(), 'termin listy sprzątnięty przy ponownej próbie').toHaveLength(0);
  expect((await rezerwacje()).length, 'rezerwacja sprzątnięta przy ponownej próbie').toBe(0);
});

test('K4 — partia z listy oczekujących: awaria procedury nie kasuje komunikatu o braku przypomnienia „Wynik”', async ({
  page,
}) => {
  // Kontrola końcowa audytu 2026-09-02, K4 (z I4): catch od awarii PROCEDURY zerował listę
  // nieudanych follow-upów, więc zgłoszony wcześniej w tej samej partii brak przypomnienia
  // „Wynik” przepadał. Po rezygnacji z ponownego „Umów” pacjentka zostawała umówiona na
  // procedurę bez przypomnienia o wyniku i BEZ JAKIEJKOLWIEK INFORMACJI dla lekarza.
  const { dialogi, D } = await otworzTerminarz(page);
  const pacjenci = [];
  for (const name of ['Ala Cicha', 'Basia Cicha']) {
    const pid = await zapiszPacjenta(page, name);
    await page.evaluate(
      async (a) =>
        window.VildaVault.savePatientNote({
          patientId: a.pid,
          title: 'RTG',
          body: '',
          category: 'procedura',
          procedureType: 'RTG',
        }),
      { pid },
    );
    pacjenci.push(pid);
  }
  await page.evaluate(() => window.VildaTerminarz.setView('waitlist'));
  await odswiez(page);
  await page.locator('.tz-wl__chk[data-wl-sel]').first().waitFor({ state: 'attached' });
  await page.evaluate(() =>
    document.querySelectorAll('.tz-wl__chk[data-wl-sel]').forEach((c) => {
      if (!c.checked) c.click();
    }),
  );
  await klik(page, '#tzWlSchedule');
  await page.locator('#tzWlBatchOverlay').waitFor({ state: 'attached' });
  await ustaw(page, '#tzWlbDate', D(4));
  await klik(page, '#tzWlbPendChk');

  // Kolejność zapisów: 1 = procedura Ali, 2 = „Wynik” Ali (awaria), 3 = procedura Basi (awaria).
  await page.evaluate(() => {
    const v = window.VildaVault;
    const orig = v.savePatientNote;
    let n = 0;
    v.savePatientNote = function () {
      n += 1;
      if (n === 2 || n === 3) return Promise.reject(new Error(`SYMULOWANA AWARIA #${n}`));
      return orig.apply(v, arguments);
    };
  });
  await klik(page, '#tzWlbSave');
  await expect.poll(() => dialogi.length).toBeGreaterThan(0);
  await page.waitForTimeout(400);

  const komunikat = dialogi.map((d) => d.tekst).join(' || ');
  expect(komunikat, 'awaria procedury zgłoszona').toContain('Nie udało się umówić (Basia Cicha)');
  expect(komunikat, 'pacjentka bez przypomnienia „Wynik” wymieniona w tym samym komunikacie').toContain(
    'Ala Cicha',
  );
  expect(komunikat, 'komunikat nazywa brakujące przypomnienie').toMatch(/Wynik/);

  // Rezygnacja z ponownego „Umów” — Ala ma procedurę bez przypomnienia, ale lekarz o tym wie.
  await klik(page, '#tzWlbCancel');
  await page.waitForTimeout(400);
  const all = await wszystkieNotatki(page);
  const bilans = pacjenci.map((pid) => ({
    proc: all.filter((n) => n.patientId === pid && n.category === 'procedura' && n.dueDateISO).length,
    wynik: all.filter((n) => n.patientId === pid && n.category === 'wynik-badania').length,
  }));
  expect(bilans).toEqual([
    { proc: 1, wynik: 0 },
    { proc: 0, wynik: 0 },
  ]);
});

// ---------------------------------------------------------------------------------------------
// I8 — tryb wąski (swipe z UNDO istnieje tylko dla szerokości ≤700 px). Uruchamiane w projekcie
// desktop-chromium z nadpisanym kontekstem (viewport 390×844, dotyk). Headless Chromium nie ma
// gestu „przesuń” w page.touchscreen (tylko tap), więc swipe odtwarzamy syntetycznymi TouchEvent
// (touchstart → touchmove ×6 → touchend, >55% szerokości wiersza) — dokładnie tak jak repro audytu.

test.describe('I8 — usuwanie z UNDO w trybie wąskim', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  async function dodajCalodniowa(page, pid, today, tytul) {
    // Wpis BEZ godziny: tylko całodniowe renderują się jako .tz-row ze swipe w mobilnym widoku dnia.
    return page.evaluate(
      async (a) =>
        (
          await window.VildaVault.savePatientNote({
            patientId: a.pid,
            title: a.t,
            body: 'x',
            category: 'followup',
            dueDateISO: a.iso,
            dueTime: null,
          })
        ).id,
      { pid, t: tytul, iso: today },
    );
  }

  async function pokazWiersz(page, id) {
    await page.evaluate(() => window.VildaTerminarz.setView('day'));
    await page.evaluate(() => window.VildaTerminarz.refresh());
    await page.locator(`.tz-row[data-note-id="${id}"]`).waitFor({ state: 'attached', timeout: 10000 });
  }

  async function swipeUsun(page, id) {
    return page.evaluate(async (noteId) => {
      const row = document.querySelector(`.tz-row[data-note-id="${noteId}"]`);
      if (!row) return { ok: false, err: 'brak wiersza' };
      const wrap = row.parentNode;
      const rect = row.getBoundingClientRect();
      const startX = rect.left + rect.width * 0.9;
      const y = rect.top + rect.height / 2;
      const mk = (type, x, target) => {
        const touch = new Touch({ identifier: 1, target, clientX: x, clientY: y, pageX: x, pageY: y });
        return new TouchEvent(type, {
          bubbles: true,
          cancelable: true,
          touches: type === 'touchend' ? [] : [touch],
          targetTouches: type === 'touchend' ? [] : [touch],
          changedTouches: [touch],
        });
      };
      const target = row.querySelector('.tz-row__main') || row;
      const w = wrap.offsetWidth || 320;
      target.dispatchEvent(mk('touchstart', startX, target));
      for (let i = 1; i <= 6; i += 1) {
        document.dispatchEvent(mk('touchmove', startX - w * 0.75 * (i / 6), target));
      }
      document.dispatchEvent(mk('touchend', startX - w * 0.75, target));
      await new Promise((r) => {
        setTimeout(r, 150);
      });
      return { ok: true, toast: Boolean(document.querySelector('.tz-undo-toast')), t: Date.now() };
    }, id);
  }

  const istnieje = (page, id) =>
    page.evaluate(async (i) => Boolean(await window.VildaVault.getPatientNote(i)), id);

  const review = page => page.locator('.tz-delete-review');
  const refreshPage = async (page, userId) => {
    await page.reload({ waitUntil: 'load' });
    await odblokujPoReload(page, userId);
  };

  test('potwierdzony gest usuwa tylko pokazaną wersję notatki i emituje jedno usunięcie', async ({ page }) => {
    const { userId, today } = await otworzTerminarz(page);
    const pid = await zapiszPacjenta(page, 'Mobilny Pacjent');
    const id = await dodajCalodniowa(page, pid, today, 'Usuwana notatka');
    const druga = await dodajCalodniowa(page, pid, today, 'Pozostawiona notatka');
    await pokazWiersz(page, id);
    await page.evaluate(() => {
      window.usunieciaTestu = [];
      window.VildaVault.onPatientNoteChanged(event => {
        if (event.action === 'delete') window.usunieciaTestu.push(event.id);
      });
    });
    expect((await swipeUsun(page, id)).toast).toBe(true);
    expect(await istnieje(page, id)).toBe(true);
    await expect.poll(() => istnieje(page, id), {timeout: 10000}).toBe(false);
    expect(await page.evaluate(() => window.usunieciaTestu)).toEqual([id]);
    await refreshPage(page, userId);
    expect(await istnieje(page, druga)).toBe(true);
    expect(await istnieje(page, id)).toBe(false);
    await expect(review(page)).toHaveCount(0);
  });

  test('Cofnij i ponowne otwarcie pozostawiają notatkę; starszy gest nie usuwa zmienionej wersji', async ({ page }) => {
    const { userId, today, dialogi } = await otworzTerminarz(page);
    const pid = await zapiszPacjenta(page, 'Mobilny Pacjent');
    const id = await dodajCalodniowa(page, pid, today, 'Pierwotna treść');
    await pokazWiersz(page, id);
    expect((await swipeUsun(page, id)).toast).toBe(true);
    await klik(page, '#tzUndoBtn');
    await refreshPage(page, userId);
    await expect(review(page)).toHaveCount(0);
    await pokazWiersz(page, id);
    expect((await swipeUsun(page, id)).toast).toBe(true);
    await page.evaluate(async noteId => {
      const v = window.VildaVault, note = await v.getPatientNote(noteId);
      await v.updateExistingPatientNote({...note, baseRev: note.rev, title: 'Poprawiona treść'});
    }, id);
    await expect.poll(() => dialogi.some(dialog => dialog.tekst.includes('Wpis zmienił się'))).toBe(true);
    expect(await page.evaluate(async noteId => (await window.VildaVault.getPatientNote(noteId)).title, id)).toBe('Poprawiona treść');
  });

  test('blokada sejfu unieważnia potwierdzenie czekające na zapis rekordu', async ({ page }) => {
    const {userId, today} = await otworzTerminarz(page);
    const pid = await zapiszPacjenta(page, 'Oczekiwanie na zapis');
    const id = await dodajCalodniowa(page, pid, today, 'Wizyta przed blokadą');
    await pokazWiersz(page, id);
    const lock = 'vilda-note-' + id;
    await page.evaluate(key => new Promise(ready => {
      navigator.locks.request(key, () => new Promise(release => {
        window.zwolnijZapisTestu = release;
        ready();
      }));
    }), lock);
    expect((await swipeUsun(page, id)).toast).toBe(true);
    await expect.poll(
      () => page.evaluate(async key => (await navigator.locks.query()).pending.some(row => row.name === key), lock),
      { timeout: 10000, message: 'potwierdzone usunięcie oczekuje na blokadę tego wpisu' },
    ).toBe(true);
    await page.evaluate(async () => {
      try { await window.VildaVault.lock(); } finally { window.zwolnijZapisTestu(); }
    });
    const kontrola = await page.context().newPage();
    await kontrola.goto('/terminarz.html', {waitUntil:'load'});
    await odblokujPoReload(kontrola, userId);
    await kontrola.evaluate(key => navigator.locks.request(key, () => undefined), lock);
    expect(await istnieje(kontrola, id)).toBe(true);
    await kontrola.close();
  });

  test('wznowienie wstrzymanego zegara zostawia wpis do ponownego potwierdzenia', async ({ page }) => {
    const {today} = await otworzTerminarz(page);
    const pid = await zapiszPacjenta(page, 'Powrót do aplikacji');
    const id = await dodajCalodniowa(page, pid, today, 'Nieprzerwana wizyta');
    await pokazWiersz(page, id);
    expect((await swipeUsun(page, id)).toast).toBe(true);
    await page.clock.fastForward(15000);
    await expect(review(page)).toBeVisible();
    expect(await istnieje(page, id)).toBe(true);
    await review(page).getByRole('button', {name:'Zamknij'}).click();
    await expect(review(page)).toHaveCount(0);
    expect(await istnieje(page, id)).toBe(true);
  });

  for (const transition of ['F5', 'nawigacja']) {
    test(transition + ' w oknie Cofnij pozwala ponownie otworzyć wpis i wymaga nowego gestu', async ({ page }) => {
      const { userId, today } = await otworzTerminarz(page);
      const pid = await zapiszPacjenta(page, 'Fikcyjna Wizyta');
      const id = await dodajCalodniowa(page, pid, today, 'Przerwane usuwanie');
      await pokazWiersz(page, id);
      expect((await swipeUsun(page, id)).toast).toBe(true);
      if (transition === 'nawigacja') {
        await page.goto('/index.html', {waitUntil:'domcontentloaded'});
        await page.goto('/terminarz.html', {waitUntil:'load'});
        await odblokujPoReload(page, userId);
      } else await refreshPage(page, userId);
      await expect(review(page)).toBeVisible();
      expect(await istnieje(page, id)).toBe(true);
      await review(page).getByRole('button', {name:'Pokaż wpis'}).click();
      await expect(page.locator('.tz-event-selected[data-note-id="'+id+'"]').first()).toBeVisible();
      expect(await istnieje(page, id)).toBe(true);
      expect((await swipeUsun(page, id)).toast).toBe(true);
      await expect.poll(() => istnieje(page, id), {timeout:10000}).toBe(false);
    });
  }

  test('zmiana konta unieważnia gest; dane dawnego formatu nie zlecają zapisu', async ({ page }) => {
    const { userId, today } = await otworzTerminarz(page);
    const pid = await zapiszPacjenta(page, 'Fikcyjny Pacjent A');
    const id = await dodajCalodniowa(page, pid, today, 'Wizyta konta A');
    await pokazWiersz(page, id);
    expect((await swipeUsun(page, id)).toast).toBe(true);
    expect(await istnieje(page, id)).toBe(true);
    await page.evaluate(async ({pw, id, today}) => {
      const v = window.VildaVault;
      await v.createUser(pw, {label:'Fikcyjne B', iterations:10000});
      const p = await v.savePatient({name:'Fikcyjny Pacjent B', user:{age:8, sex:'M'}});
      await v.savePatientNote({id, patientId:p.patientId, title:'Wizyta konta B', dueDateISO:today, category:'followup'});
    }, {pw: HASLO, id, today});
    await czekajNaTerminarz(page);
    await expect(review(page)).toHaveCount(0);
    expect(await page.evaluate(async noteId => (await window.VildaVault.getPatientNote(noteId)).title, id)).toBe('Wizyta konta B');
    await page.evaluate(async ({u, pw}) => {
      const v = window.VildaVault;
      await v.unlockUser(u, pw);
      // Upgrade from the previously published calendar: a recorded hint may outlive its tab.
      sessionStorage.removeItem('vilda-tz-delete-review-v2');
      localStorage.setItem('vilda-tz-pending-del-v1', 'obsolete');
    }, {u:userId, pw:HASLO});
    await refreshPage(page, userId);
    expect(await istnieje(page, id)).toBe(true);
    expect(await page.evaluate(() => localStorage.getItem('vilda-tz-pending-del-v1'))).toBeNull();
    await expect(review(page)).toHaveCount(0);
  });
});

test('Osoba spoza kartoteki — korekta i usunięcie jednego terminu zachowują pozostałe wpisy', async ({ page }) => {
  const { D1, D, dialogi } = await otworzTerminarz(page);
  const { id, drugi } = await page.evaluate(async dates => {
    const vault = window.VildaVault;
    const common = {
      patientId: vault.EXTERNAL_PATIENT_ID, externalName: 'Fikcyjna Osoba Alfa',
      title: 'Termin testowy', category: 'followup', dueTime: '10:00', seriesId: 'seria-osoby-alfa',
    };
    const first = await vault.savePatientNote({ ...common, dueDateISO: dates[0] });
    const second = await vault.savePatientNote({ ...common, dueDateISO: dates[1] });
    return { id: first.id, drugi: await vault.getPatientNote(second.id) };
  }, [D1, D(2)]);
  await idzDoTygodnia(page, D1);
  await odswiez(page);
  const termin = `.tz-wb[data-note-id="${id}"]`;
  await page.locator(termin).waitFor({ state: 'attached' });
  await klik(page, termin);
  await klik(page, '.tz-pop [data-pop="edit"]');
  await ustaw(page, '#tzNtTitle', 'Poprawiony termin testowy');
  await klik(page, '#tzNtSave');
  await expect(page.locator('#tzNewTermOverlay')).toHaveCount(0);
  const wpis = () => page.evaluate(id => window.VildaVault.getPatientNote(id), id);
  expect(await wpis()).toMatchObject({
    title: 'Poprawiony termin testowy', externalName: drugi.externalName, seriesId: drugi.seriesId,
  });
  await odswiez(page);
  await klik(page, termin);
  await klik(page, '.tz-pop [data-pop="del"]');
  await klik(page, '.tz-pop [data-pop="del"]');
  await expect.poll(wpis).toBeFalsy();
  expect((await wszystkieNotatki(page)).map(n => n.id)).toEqual([drugi.id]);
  expect(await page.evaluate(id => window.VildaVault.getPatientNote(id), drugi.id)).toEqual(drugi);
  expect(dialogi).toEqual([]);
});

test('Nieobecność — zbyt długi zakres nie usuwa ostatnich dni przy edycji', async ({ page }) => {
  const { D1, D } = await otworzTerminarz(page);
  await idzDoTygodnia(page, D1);
  await otworzNowyTermin(page);
  await klik(page, '#tzNtMode button[data-mode="absence"]');
  await ustaw(page, '#tzNtAbsFrom', D1);
  await ustaw(page, '#tzNtAbsTo', D(3));
  await klik(page, '#tzNtSave');
  await expect(page.locator('#tzNewTermOverlay')).toHaveCount(0);
  await odswiez(page);
  const dni = () => page.evaluate(async () =>
    (await window.VildaVault.listAllPatientNotes()).sort((a, b) => a.dueDateISO.localeCompare(b.dueDateISO)));
  const przed = await dni();
  expect(przed).toHaveLength(3);
  await klik(page, `[data-abs-day="${D1}"]`);
  await page.getByRole('button', { name: /Edytuj nieobecność/ }).click();
  await expect(page.locator('#tzNtAbsTo')).toHaveValue(D(3));
  await ustaw(page, '#tzNtAbsFrom', addDays(D1, -120));
  await expect(page.locator('#tzNtAbsSum')).toContainText('maksymalnie 120 dni');
  await klik(page, '#tzNtSave');
  await expect(page.locator('#tzNtErr')).toContainText('maksymalnie 120 dni');
  expect(await dni()).toEqual(przed);
  await ustaw(page, '#tzNtAbsFrom', D(2));
  await klik(page, '#tzNtSave');
  await expect(page.locator('#tzNewTermOverlay')).toHaveCount(0);
  expect((await dni()).map(n => n.id)).toEqual(przed.slice(1).map(n => n.id));
});
