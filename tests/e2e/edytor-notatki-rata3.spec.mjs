import { expect, test } from '../support/test-czas.mjs';
import { czekajNaPlanKonta } from '../support/sesja-czekanie.mjs';

// P-NOTATKI rata 3b (audyt „Dodaj notatkę do wizyty" 2026-09-18).
//
// G14b (decyzja właściciela D10). Sejf wykrywał tylko jeden rodzaj kolizji — zapis notatki
//     skasowanej gdzie indziej. Zwykła równoległa edycja przechodziła bez słowa: kto zapisał
//     drugi, ten wygrywał, a tekst pierwszego znikał bez śladu. Arkusz podaje teraz `baseRev`
//     (wersję, z którą się otworzył), sejf zatrzymuje zapis, a lekarz wybiera wersję.
// G21 (decyzja właściciela D12). Zamknięcie arkusza wyrzucało wpisany tekst bez pytania —
//     „Anuluj", Escape, kolejne wywołanie edytora i zamknięcie karty tak samo.
// G18. Arkusz notatki był jedynym ekranem bez nazwiska pacjenta, a otwiera go przycisk z menu,
//     który pacjenta nie pokazuje w żaden inny sposób.
//
// Service worker zablokowany: przy pierwszej wizycie instaluje się i robi `location.reload()`
// na `controllerchange`, co przerywa nawigację testu.
test.use({ serviceWorkers: 'block' });

const HASLO = 'E2e#Rata3b!2026';

const NAZWISKO = 'Testowy';
const IMIE = 'Jan';

async function otworzZKontem(page) {
  // Bramka regulaminu to modal przechwytujący kliknięcia; akceptacja fikcyjna, na potrzeby testu.
  await page.addInitScript(() => {
    try {
      window.localStorage.setItem(
        'vilda-terms-accepted-v1',
        JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() }),
      );
    } catch { /* brak storage — pomiń */ }
  });
  await page.goto('/index.html', { waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.VildaVault));
  await page.evaluate(
    async (pw) => window.VildaVault.createUser(pw, { label: 'e2e', iterations: 10000 }),
    HASLO,
  );
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.VildaVault) && window.VildaVault.isUnlocked());
  await page.waitForFunction(
    () => !document.documentElement.classList.contains('vilda-auth-locked'),
  );
  await czekajNaPlanKonta(page);
  await page.waitForFunction(() => Boolean(window.VildaAuthUI));
}

const zalozPacjenta = (page) => page.evaluate(async (d) => {
  const wynik = await window.VildaVault.savePatient({
    name: `${d.nazwisko} ${d.imie}`,
    user: {
      lastName: d.nazwisko, firstName: d.imie, sex: 'M',
      age: 5, ageMonths: 6, height: 110, weight: 19,
    },
  }, { dedup: false });
  return wynik.patientId;
}, { nazwisko: NAZWISKO, imie: IMIE });

const notatki = (page, patientId) => page.evaluate(
  (id) => window.VildaVault.listPatientNotesForPatient(id),
  patientId,
);

const arkusz = (page) => page.locator('.vilda-patient-note-editor-overlay .vilda-pne');
const tresc = (page) => page.locator('.vilda-patient-note-editor-overlay textarea').first();

async function otworzNowa(page, patientId) {
  await page.evaluate((id) => window.VildaAuthUI.showPatientNoteEditor({ patientId: id }), patientId);
  await expect(arkusz(page)).toBeVisible();
}

// Notatka w sejfie + arkusz otwarty na niej. Zwraca `{ noteId, rev }` z chwili otwarcia.
async function otworzIstniejaca(page, patientId) {
  await page.evaluate(async (id) => {
    await window.VildaVault.savePatientNote({
      patientId: id, title: 'Notatka kontrolna', body: 'Treść pierwotna.', category: 'observation',
    });
  }, patientId);
  const lista = await notatki(page, patientId);
  expect(lista.length, 'notatka założona').toBe(1);
  expect(typeof lista[0].rev, 'sejf podaje wersję notatki').toBe('number');

  await page.evaluate((d) => window.VildaAuthUI.showPatientNoteEditor({
    patientId: d.patientId, note: d.note,
  }), { patientId, note: lista[0] });
  await expect(page.getByRole('button', { name: 'Zapisz zmiany' })).toBeVisible();
  return { noteId: lista[0].id, rev: lista[0].rev };
}

// Zapis „z innego urządzenia" — bez `baseRev`, więc przechodzi i podnosi wersję notatki.
const inneUrzadzenie = (page, patientId, noteId, body) => page.evaluate((d) => window.VildaVault
  .savePatientNote({
    id: d.noteId, patientId: d.patientId, title: 'Notatka kontrolna', body: d.body,
    category: 'observation',
  }), { patientId, noteId, body });

// E3-PR0b2a: zapis z innego urządzenia, który dociera scaleniem PRZY TYM SAMYM numerze wersji.
// Ładunek niesie nową treść i późniejszą chwilę zapisu, rev zostaje ten sam; scalanie przyjmuje
// późniejszą wersję. Sam baseRev tego nie widział — arkusz zapisywał bez konfliktu.
const inneUrzadzenieTenSamNumer = (page, noteId, body) => page.evaluate(async (d) => {
  const v = window.VildaVault;
  const ladunek = JSON.parse(JSON.stringify(await v.exportSyncPayload()));
  const n = ladunek.patientNotes.find((x) => x.id === d.noteId);
  n.body = d.body;
  n.updatedAtISO = new Date(Math.max(Date.parse(n.updatedAtISO) + 1, Date.now())).toISOString();
  await v.mergeSyncPayload(ladunek);
  const po = await v.getPatientNote(d.noteId);
  return { rev: po.rev, body: po.body };
}, { noteId, body });

test.describe('G14b — równoległa edycja tej samej notatki', () => {
  test('zapis zatrzymuje się i pokazuje wybór, a sejf zostaje nietknięty', async ({ page }) => {
    await otworzZKontem(page);
    const patientId = await zalozPacjenta(page);
    const { noteId } = await otworzIstniejaca(page, patientId);

    await tresc(page).fill('Moja wersja z tego urządzenia.');
    await inneUrzadzenie(page, patientId, noteId, 'Wersja z innego urządzenia.');

    await page.getByRole('button', { name: 'Zapisz zmiany' }).click();

    await expect(page.getByText('Nowsza wersja tej notatki jest już w sejfie.'),
      'lekarz musi zobaczyć, że ktoś zapisał w międzyczasie').toBeVisible();
    await expect(page.getByRole('button', { name: 'Wczytaj nowszą (porzuci Twój tekst)' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Nadpisz moją wersją' })).toBeVisible();
    await expect(arkusz(page), 'arkusz zostaje otwarty z moim tekstem').toBeVisible();

    const wSejfie = await notatki(page, patientId);
    expect(wSejfie.length).toBe(1);
    expect(wSejfie[0].body, 'zapis nie przeszedł — cudza wersja nietknięta')
      .toBe('Wersja z innego urządzenia.');
  });

  test('„Nadpisz moją wersją" zapisuje mój tekst', async ({ page }) => {
    await otworzZKontem(page);
    const patientId = await zalozPacjenta(page);
    const { noteId } = await otworzIstniejaca(page, patientId);

    await tresc(page).fill('Moja wersja z tego urządzenia.');
    await inneUrzadzenie(page, patientId, noteId, 'Wersja z innego urządzenia.');
    await page.getByRole('button', { name: 'Zapisz zmiany' }).click();
    await page.getByRole('button', { name: 'Nadpisz moją wersją' }).click();

    await expect(page.getByRole('button', { name: 'Zapisz zmiany' }),
      'po wyborze arkusz zamyka się jak przy zwykłym zapisie').toHaveCount(0);
    const wSejfie = await notatki(page, patientId);
    expect(wSejfie.length, 'nadal jedna notatka — nie powstał duplikat').toBe(1);
    expect(wSejfie[0].body).toBe('Moja wersja z tego urządzenia.');
  });

  test('„Wczytaj nowszą" otwiera arkusz na cudzej wersji', async ({ page }) => {
    await otworzZKontem(page);
    const patientId = await zalozPacjenta(page);
    const { noteId } = await otworzIstniejaca(page, patientId);

    await tresc(page).fill('Moja wersja z tego urządzenia.');
    await inneUrzadzenie(page, patientId, noteId, 'Wersja z innego urządzenia.');
    await page.getByRole('button', { name: 'Zapisz zmiany' }).click();
    await page.getByRole('button', { name: 'Wczytaj nowszą (porzuci Twój tekst)' }).click();

    await expect(arkusz(page), 'arkusz wraca — na nowszej wersji').toBeVisible();
    await expect(tresc(page)).toHaveValue('Wersja z innego urządzenia.');
    await expect(page.locator('.vilda-patient-note-editor-overlay'),
      'jedna nakładka, nie dwie').toHaveCount(1);
    const wSejfie = await notatki(page, patientId);
    expect(wSejfie[0].body, 'nic nie zapisano po drodze').toBe('Wersja z innego urządzenia.');
  });

  test('inne urządzenie zapisuje później przy tym samym numerze wersji: zapis zatrzymuje się, „Nadpisz moją wersją” zapisuje mój tekst', async ({ page }) => {
    await otworzZKontem(page);
    const patientId = await zalozPacjenta(page);
    const { noteId, rev } = await otworzIstniejaca(page, patientId);

    await tresc(page).fill('Moja wersja z tego urządzenia.');
    const po = await inneUrzadzenieTenSamNumer(page, noteId, 'Wersja z innego urządzenia przy tym samym numerze.');
    expect(po.rev, 'scalenie nie zmienia numeru wersji').toBe(rev);
    expect(po.body, 'scalenie przyjęło późniejszą wersję').toBe('Wersja z innego urządzenia przy tym samym numerze.');

    await page.getByRole('button', { name: 'Zapisz zmiany' }).click();
    await expect(page.getByText('Nowsza wersja tej notatki jest już w sejfie.'),
      'arkusz zna chwilę zapisu wersji, z którą się otworzył').toBeVisible();
    expect((await notatki(page, patientId))[0].body, 'późniejsza wersja nietknięta')
      .toBe('Wersja z innego urządzenia przy tym samym numerze.');

    await page.getByRole('button', { name: 'Nadpisz moją wersją' }).click();
    await expect(page.getByRole('button', { name: 'Zapisz zmiany' }),
      '„Nadpisz” podnosi też chwilę zapisu — drugi zapis nie wraca konfliktem').toHaveCount(0);
    const wSejfie = await notatki(page, patientId);
    expect(wSejfie.length).toBe(1);
    expect(wSejfie[0].body).toBe('Moja wersja z tego urządzenia.');
  });

  test('druga zmiana przy tym samym numerze wersji między konfliktem a „Nadpisz moją wersją” znowu zatrzymuje zapis', async ({ page }) => {
    // E3-PR0b2a: „Nadpisz moją wersją” podnosi chwilę zapisu do wersji pokazanej w konflikcie, a nie
    // wyłącza porównania chwil. Kolejna wersja, która dotrze w tym czasie, też musi zatrzymać zapis.
    await otworzZKontem(page);
    const patientId = await zalozPacjenta(page);
    const { noteId, rev } = await otworzIstniejaca(page, patientId);

    await tresc(page).fill('Moja wersja z tego urządzenia.');
    await inneUrzadzenieTenSamNumer(page, noteId, 'Druga wersja z innego urządzenia.');
    await page.getByRole('button', { name: 'Zapisz zmiany' }).click();
    await expect(page.getByRole('button', { name: 'Nadpisz moją wersją' })).toBeVisible();

    const trzecia = await inneUrzadzenieTenSamNumer(page, noteId, 'Trzecia wersja z innego urządzenia.');
    expect(trzecia.rev, 'nadal ten sam numer wersji').toBe(rev);
    await page.getByRole('button', { name: 'Nadpisz moją wersją' }).click();
    await expect(page.getByRole('button', { name: 'Nadpisz moją wersją' }),
      'drugi konflikt — wybór pokazany ponownie').toBeVisible();
    expect((await notatki(page, patientId))[0].body, 'trzecia wersja nietknięta')
      .toBe('Trzecia wersja z innego urządzenia.');
  });

  test('notatka poprawiona przed otwarciem arkusza: zwykła edycja zapisuje się bez pytania', async ({ page }) => {
    // E3-PR0b2a: arkusz zapamiętuje chwilę ZAPISU otwartej wersji (updatedAtISO), nie chwilę jej
    // utworzenia. Notatka poprawiana wcześniej ma te chwile różne — pomylenie ich dawałoby fałszywy
    // konflikt przy każdej edycji takiej notatki.
    await otworzZKontem(page);
    const patientId = await zalozPacjenta(page);
    await page.evaluate(async (id) => {
      const n = await window.VildaVault.savePatientNote({ patientId: id, title: 'Notatka kontrolna', body: 'Treść pierwotna.', category: 'observation' });
      await new Promise((r) => { setTimeout(r, 20); });
      await window.VildaVault.savePatientNote({ id: n.id, patientId: id, title: 'Notatka kontrolna', body: 'Treść poprawiona wcześniej.' });
    }, patientId);
    const lista = await notatki(page, patientId);
    expect(lista[0].updatedAtISO, 'notatka była poprawiana po utworzeniu').not.toBe(lista[0].createdAtISO);
    await page.evaluate((d) => window.VildaAuthUI.showPatientNoteEditor({ patientId: d.patientId, note: d.note }), { patientId, note: lista[0] });
    await expect(page.getByRole('button', { name: 'Zapisz zmiany' })).toBeVisible();

    await tresc(page).fill('Treść poprawiona drugi raz.');
    await page.getByRole('button', { name: 'Zapisz zmiany' }).click();

    await expect(page.getByRole('button', { name: 'Zapisz zmiany' })).toHaveCount(0);
    await expect(page.getByText('Nowsza wersja tej notatki jest już w sejfie.')).toHaveCount(0);
    expect((await notatki(page, patientId))[0].body).toBe('Treść poprawiona drugi raz.');
  });

  test('zwykła edycja bez kolizji zapisuje się bez pytania', async ({ page }) => {
    // Kontrola negatywna: `baseRev` nie może utrudniać normalnej pracy.
    await otworzZKontem(page);
    const patientId = await zalozPacjenta(page);
    await otworzIstniejaca(page, patientId);

    await tresc(page).fill('Treść poprawiona.');
    await page.getByRole('button', { name: 'Zapisz zmiany' }).click();

    await expect(page.getByRole('button', { name: 'Zapisz zmiany' })).toHaveCount(0);
    await expect(page.getByText('Nowsza wersja tej notatki jest już w sejfie.')).toHaveCount(0);
    const wSejfie = await notatki(page, patientId);
    expect(wSejfie.length).toBe(1);
    expect(wSejfie[0].body).toBe('Treść poprawiona.');
  });
});

// E3-PR0b2b (P-NOTATKA-POZNIEJSZA): zmiana, która dociera scaleniem pod otwarty arkusz. Dotknięcie techniczne
// (ratunek D-21 albo import karty na innym urządzeniu: ta sama treść, nowa chwila zapisu, chwila treści zachowana)
// nie jest widoczną zmianą — bez banera i bez okna wyboru. Zmiana treści lub „wykonane” na tej samej
// karcie daje wybór wersji. Przeniesienie wpisu do innej kartoteki wyklucza nadpisanie z poprzedniej.
const BANER = 'Ta notatka zmieniła się na innym urządzeniu.';
const KONFLIKT = 'Nowsza wersja tej notatki jest już w sejfie.';
const zmianaScaleniem = (page, noteId, zmiana) => page.evaluate(async (d) => {
  const v = window.VildaVault;
  const ladunek = JSON.parse(JSON.stringify(await v.exportSyncPayload()));
  const n = ladunek.patientNotes.find((x) => x.id === d.noteId);
  const u = new Date(Math.max(Date.parse(n.updatedAtISO) + 1000, Date.now())).toISOString();
  if (d.zmiana.rodzaj === 'dotkniecie') { n.contentAtISO = n.updatedAtISO; n.contentForISO = u; }
  if (d.zmiana.rodzaj === 'karta') {
    n.patientId = d.zmiana.patientId;
    n.body = d.zmiana.body;
  }
  if (d.zmiana.rodzaj === 'tresc') n.body = d.zmiana.body;
  if (d.zmiana.rodzaj === 'wykonane') n.completedAtISO = u;
  n.updatedAtISO = u;
  await v.mergeSyncPayload(ladunek);
  const po = await v.getPatientNote(d.noteId);
  return { updatedAtISO: po.updatedAtISO, patientId: po.patientId, body: po.body, wykonane: !!po.completedAtISO };
}, { noteId, zmiana });
// Baner pojawia się po odczycie notatki po zdarzeniu scalenia — przy braku banera czekamy, aż ten odczyt minie.
const bezBanera = async (page) => { await page.waitForTimeout(1500); await expect(page.getByText(BANER)).toBeHidden(); };

test.describe('E3-PR0b2b — zmiana z innego urządzenia pod otwartym arkuszem', () => {
  test('dotknięcie techniczne (jak ratunek albo import karty na innym urządzeniu): bez banera, zapis bez okna wyboru', async ({ page }) => {
    await otworzZKontem(page);
    const patientId = await zalozPacjenta(page);
    const { noteId } = await otworzIstniejaca(page, patientId);
    await tresc(page).fill('Moja wersja z tego urządzenia.');
    const po = await zmianaScaleniem(page, noteId, { rodzaj: 'dotkniecie' });
    expect(po.body, 'treść w sejfie bez zmian').toBe('Treść pierwotna.');
    await bezBanera(page);
    await page.getByRole('button', { name: 'Zapisz zmiany' }).click();
    await expect(page.getByRole('button', { name: 'Zapisz zmiany' }), 'zapis przeszedł bez okna wyboru').toHaveCount(0);
    await expect(page.getByText(KONFLIKT)).toHaveCount(0);
    expect((await notatki(page, patientId))[0].body).toBe('Moja wersja z tego urządzenia.');
  });

  for (const [wariant, body] of [
    ['tylko zmiana karty', 'Treść pierwotna.'],
    ['zmiana karty i treści', 'Odrębna treść na drugiej karcie.'],
  ]) {
    test('inna karta pacjenta z innego urządzenia (' + wariant + ') — baner i odmowa nadpisania', async ({ page }) => {
      await otworzZKontem(page);
      const patientId = await zalozPacjenta(page);
      const druga = await page.evaluate(async () => (await window.VildaVault.savePatient({ name: 'Fikcyjna Druga', user: { lastName: 'Fikcyjna', firstName: 'Druga', sex: 'F', age: 6, height: 115, weight: 20 } }, { dedup: false })).patientId);
      const { noteId } = await otworzIstniejaca(page, patientId);
      await tresc(page).fill('Moja wersja z tego urządzenia.');
      const po = await zmianaScaleniem(page, noteId, { rodzaj: 'karta', patientId: druga, body });
      expect(po.patientId, 'scalenie przyjęło nową kartę').toBe(druga);
      expect(po.body).toBe(body);
      const odczyt = () => page.evaluate(id => window.VildaVault.getPatientNote(id), noteId);
      const wpisNaDrugiejKarcie = await odczyt();
      await expect(page.getByText(BANER), 'zmiana karty jest widoczna dla lekarza').toBeVisible();
      await page.getByRole('button', { name: 'Zapisz zmiany' }).click();
      await expect(page.getByText(/Ten wpis należy do innej osoby/)).toBeVisible();
      await expect(page.getByText(KONFLIKT)).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Nadpisz moją wersją' })).toHaveCount(0);
      if (body !== 'Treść pierwotna.') await expect(page.getByText(body, { exact: false })).toHaveCount(0);
      await expect(tresc(page)).toHaveValue('Moja wersja z tego urządzenia.');
      expect(await odczyt(), 'cały wpis, w tym aktualna karta i wersja, pozostaje bez zmian').toEqual(wpisNaDrugiejKarcie);
      expect(await notatki(page, patientId)).toHaveLength(0);
    });
  }

  test('„wykonane” z innego urządzenia: baner i okno wyboru, „Nadpisz moją wersją” zapisuje mój tekst i zostawia „wykonane”', async ({ page }) => {
    await otworzZKontem(page);
    const patientId = await zalozPacjenta(page);
    const { noteId } = await otworzIstniejaca(page, patientId);
    await tresc(page).fill('Moja wersja z tego urządzenia.');
    const po = await zmianaScaleniem(page, noteId, { rodzaj: 'wykonane' });
    expect(po.wykonane).toBe(true);
    await expect(page.getByText(BANER)).toBeVisible();
    await page.getByRole('button', { name: 'Zapisz zmiany' }).click();
    await expect(page.getByText(KONFLIKT)).toBeVisible();
    await page.getByRole('button', { name: 'Nadpisz moją wersją' }).click();
    await expect(page.getByRole('button', { name: 'Zapisz zmiany' })).toHaveCount(0);
    const n = await page.evaluate((id) => window.VildaVault.getPatientNote(id), noteId);
    expect([n.body, !!n.completedAtISO]).toEqual(['Moja wersja z tego urządzenia.', true]);
  });

  test('po oknie wyboru dotknięcie techniczne przed „Nadpisz moją wersją”: zapis bez drugiego okna wyboru', async ({ page }) => {
    await otworzZKontem(page);
    const patientId = await zalozPacjenta(page);
    const { noteId } = await otworzIstniejaca(page, patientId);
    await tresc(page).fill('Moja wersja z tego urządzenia.');
    await zmianaScaleniem(page, noteId, { rodzaj: 'tresc', body: 'Wersja z innego urządzenia.' });
    await page.getByRole('button', { name: 'Zapisz zmiany' }).click();
    await expect(page.getByRole('button', { name: 'Nadpisz moją wersją' })).toBeVisible();
    await zmianaScaleniem(page, noteId, { rodzaj: 'dotkniecie' });
    await page.getByRole('button', { name: 'Nadpisz moją wersją' }).click();
    await expect(page.getByRole('button', { name: 'Zapisz zmiany' }), 'wersja pokazana w oknie wyboru jest tą samą widoczną wersją').toHaveCount(0);
    expect((await notatki(page, patientId))[0].body).toBe('Moja wersja z tego urządzenia.');
  });
});

test.describe('G21 — arkusz pyta, zanim wyrzuci niezapisany tekst', () => {
  test('„Anuluj" pyta, a odmowa zostawia tekst na miejscu', async ({ page }) => {
    await otworzZKontem(page);
    const patientId = await zalozPacjenta(page);
    await otworzNowa(page, patientId);

    const pytania = [];
    page.on('dialog', (d) => { pytania.push(d.message()); d.dismiss(); });

    await tresc(page).fill('Wywiad: kaszel od tygodnia.');
    await page.locator('.vilda-patient-note-editor-overlay')
      .getByRole('button', { name: 'Anuluj', exact: true }).click();

    await expect.poll(() => pytania.length, { timeout: 5000 }).toBe(1);
    expect(pytania[0]).toContain('niezapisan');
    await expect(arkusz(page), 'odmowa = zostajemy w arkuszu').toBeVisible();
    await expect(tresc(page), 'tekst nietknięty').toHaveValue('Wywiad: kaszel od tygodnia.');
  });

  test('Escape pyta tak samo, a zgoda zamyka arkusz', async ({ page }) => {
    await otworzZKontem(page);
    const patientId = await zalozPacjenta(page);
    await otworzNowa(page, patientId);

    const pytania = [];
    page.on('dialog', (d) => { pytania.push(d.message()); d.accept(); });

    await tresc(page).fill('Wywiad: kaszel od tygodnia.');
    await page.keyboard.press('Escape');

    await expect(page.locator('.vilda-patient-note-editor-overlay')).toHaveCount(0);
    expect(pytania.length, 'Escape też pyta').toBe(1);
    expect((await notatki(page, patientId)).length, 'nic nie zapisano').toBe(0);
  });

  test('pusty arkusz zamyka się bez pytania', async ({ page }) => {
    // Kontrola negatywna: pytanie tylko wtedy, gdy jest o co pytać.
    await otworzZKontem(page);
    const patientId = await zalozPacjenta(page);
    await otworzNowa(page, patientId);

    const pytania = [];
    page.on('dialog', (d) => { pytania.push(d.message()); d.accept(); });

    await page.keyboard.press('Escape');
    await expect(page.locator('.vilda-patient-note-editor-overlay')).toHaveCount(0);
    expect(pytania, 'bez zmian nie ma o co pytać').toEqual([]);
  });

  test('kolejne wywołanie edytora pyta o porzucaną nakładkę', async ({ page }) => {
    await otworzZKontem(page);
    const patientId = await zalozPacjenta(page);
    await otworzNowa(page, patientId);

    const pytania = [];
    page.on('dialog', (d) => { pytania.push(d.message()); d.accept(); });

    await tresc(page).fill('Wywiad: kaszel od tygodnia.');
    await page.evaluate((id) => window.VildaAuthUI.showPatientNoteEditor({ patientId: id }), patientId);

    await expect.poll(() => pytania.length, { timeout: 5000 }).toBe(1);
    await expect(page.locator('.vilda-patient-note-editor-overlay'),
      'stara nakładka ustępuje nowej, nie zostaje obok').toHaveCount(1);
    await expect(tresc(page), 'nowy arkusz jest pusty').toHaveValue('');
  });
});

test('G18 — nagłówek arkusza mówi, czyja to notatka', async ({ page }) => {
  await otworzZKontem(page);
  const patientId = await zalozPacjenta(page);
  await otworzNowa(page, patientId);

  const naglowek = page.locator('#vilda-pne-title');
  await expect(naglowek).toBeVisible();
  await expect(naglowek, 'nazwisko dociągane po otwarciu, z nagłówków sejfu')
    .toContainText(NAZWISKO, { timeout: 10000 });
  await expect(naglowek).toContainText('Nowa notatka');
});
