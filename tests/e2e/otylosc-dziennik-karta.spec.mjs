import { expect, test } from '../support/test-czas.mjs';
import { czekajNaPlanKonta } from '../support/sesja-czekanie.mjs';
import { rozwin } from '../support/otylosc-wiersz.mjs';

// P-OTYLOSC-DZIENNIK (etapy 3 i 4 projektu „Leczenie otyłości — wpisy poza wizytą”; decyzje właściciela 2026-11-17/18,
// „Etap 3 + 4 razem” 2026-11-18). Karta pacjenta na PRAWDZIWEJ stronie: sekcja „Wpisy leczenia” z dziennika,
// „+ Kontynuacja” bez wczytywania pacjenta (masa od pacjenta NIE tworzy wersji wizyty), poprawka, usunięcie
// z „Cofnij”, konflikt dwóch wersji z wyborem i wstrzymaniem oceny wg ChPL w oknie oceny. P-OTYLOSC-PORZADEK (makieta
// K1–K3, zaakceptowana 2026-12-22): pasek z wyborem wersji w każdym widoku karty, dopisek o brakującej wersji i powtórki.
// P-OTYLOSC-PRZYWROC (K4 i K5): „Przywróć” z powodem odmowy i pytanie, gdy nowa data przenosi wpis do innego cyklu.
// Dane pacjentów wyłącznie FIKCYJNE (przykład z makiety: Testowa Zuzanna, 13 l., Wegovy); sejf zakładany w teście.
test.use({ serviceWorkers: 'block', chwila: '2026-11-18T12:00:00Z' });

const HASLO = 'E2e#DziennikKarta!26';
const WEGOVY = 'Wegovy (semaglutyd) – s.c. 1×/tydz.';
const P = (id, type, dateISO, mies, weight, height, dose = '2,4 mg / tydz.') => ({
  id, type, dateISO, ageYears: 13, ageMonths: mies, weight, height,
  bmi: height > 0 ? +(weight / Math.pow(height / 100, 2)).toFixed(1) : null, drug: WEGOVY, substance: '', dose,
});
const MIGAWKA = [
  // 2,4 mg od Włączenia: okno oceny zaczyna się wtedy wg schematu, 27.10.2026 (P-OCENA-OD-DAWKI, Z32: liczy się dawka z wpisów).
  P('p-start', 'start', '2026-04-14', 0, 80, 160),
  P('p-paz', 'continue', '2026-10-13', 6, 75.2, 162.9),
];

async function otworz(page) {
  await page.addInitScript(() => {
    try {
      window.localStorage.setItem('vilda-terms-accepted-v1', JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() }));
    } catch (_) { /* brak storage — pomiń */ }
  });
  await page.goto('/index.html', { waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.VildaVault));
  await page.evaluate(async (pw) => window.VildaVault.createUser(pw, { label: 'e2e', iterations: 10000 }), HASLO);
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.VildaVault) && window.VildaVault.isUnlocked());
  await page.waitForFunction(() => !document.documentElement.classList.contains('vilda-auth-locked'));
  await czekajNaPlanKonta(page);
  await page.waitForFunction(() => Boolean(window.VildaAuthUI) && Boolean(window.VildaDziennikOtylosciUI) && Boolean(window.ObesityResponseCriteria));
}

async function pacjentka(page, punkty = MIGAWKA) {
  return page.evaluate(async (pts) => (await window.VildaVault.savePatient({
    name: 'Testowa Zuzanna',
    user: { lastName: 'Testowa', firstName: 'Zuzanna', sex: 'F', age: 13, ageMonths: 6, height: 162.9, weight: 75.2, dobISO: '2013-04-11' },
    obesityTherapyPoints: pts,
  }, { dedup: false })).patientId, punkty);
}

async function karta(page, pid) {
  await page.evaluate((id) => window.VildaAuthUI.showPatientCard(id), pid);
  // P-KARTA-LECZENIE (etap 1): bloki leczenia stoją w zakładce „Leczenie” (druga, po „Status”).
  await page.locator('.vilda-patient-tab[data-tab="leczenie"]').click();
  // P-KARTA-LECZENIE (etap 2): „Wpisy leczenia” to widok „Wpisy” karty leczenia (domyślnie „Przegląd”).
  await widok(page, /^Wpisy/).click();
  await expect(page.locator('.vdo')).toBeVisible({ timeout: 15000 });
}
// P-KARTA-LECZENIE (etap 2): przełącznik karty leczenia otyłości; panel „Dane analityczne — otyłość” to widok „Analiza”.
const widok = (page, nazwa) => page.locator('.vilda-ko-seg').getByRole('tab', { name: nazwa });
const wiersze = (page) => page.locator('.vdo-list:not(.vdo-list-deleted):not(.vdo-list-copies) > .vdo-item');
const wersjeWizyty = (page, pid) => page.evaluate(async (id) => {
  const p = await window.VildaVault.getPatient(id);
  return p.snapshotCount || (p.snapshots || []).length;
}, pid);
/** Wpisy dopisane do dziennika poza ekranem Karty (np. w DocPro), z lekiem i dawką pacjentki. */
const dopisz = (page, pid, wpisy) => page.evaluate(async ([id, dane]) => {
  const D = window.VildaDziennikOtylosci, migawka = (await window.VildaVault.getPatient(id)).snapshots[0].payload.obesityTherapyPoints;
  for (const d of dane) await D.zapisz(id, D.planNowego(await D.wczytaj(id, migawka), id, { drug: migawka[0].drug, dose: '2,4 mg / tydz.', ...d }).wersje);
}, [pid, wpisy]);
const notatkiDziennika = (page, pid) => page.evaluate(async (id) => (await window.VildaVault.listPatientNotesForPatient(id))
  .filter((n) => n.category === 'leczenie-otylosci').map((n) => ({ title: n.title, clinicalDateISO: n.clinicalDateISO })), pid);

async function kontynuacja(page, { data, masa, wzrost = '' }) {
  await page.getByRole('button', { name: 'Kontynuacja' }).click();
  const okno = page.getByRole('dialog', { name: /Nowy wpis leczenia/ });
  await expect(okno).toBeVisible();
  if (data) await okno.locator('#vdoDate').fill(data);
  await okno.locator('#vdoW').fill(masa);
  // Karta bez otwartej wizyty: źródła się nie wybiera (P-OTYLOSC-DO-KARTY, etap 4, PR C).
  await expect(okno).toContainText('Pomiar podany przez pacjenta. Pomiar z gabinetu wpiszesz w Karcie pacjenta w Gabinecie, w otwartej wizycie.');
  await expect(okno.getByRole('radio')).toHaveCount(0);
  if (wzrost) await okno.locator('#vdoH').fill(wzrost);
  return okno;
}

test.describe('Karta pacjenta — dziennik leczenia otyłości', () => {
  test('DZ-1: dawne punkty widać jako wpisy „gabinet”; „+ Kontynuacja” z masą od pacjenta nie tworzy wersji wizyty', async ({ page }) => {
    test.setTimeout(120_000);
    await otworz(page);
    const pid = await pacjentka(page);
    await karta(page, pid);
    await expect(wiersze(page)).toHaveCount(2);
    await expect(wiersze(page).first()).toContainText('13.10.2026');
    await expect(wiersze(page).first()).toContainText('75,2 kg');
    // Dwa znaki „gabinet” (przy masie i wzroście) zastąpił jeden wiersz „Pomiar”, a w zwiniętym wierszu stoi tylko „pacjent”.
    const szczegoly = await rozwin(wiersze(page).first());
    await expect(szczegoly.locator('.vdo-para', { hasText: 'Pomiar' }).locator('dd')).toHaveText('gabinet');
    await expect(szczegoly.locator('.vdo-para', { hasText: 'Wzrost' }).locator('dd')).toHaveText('162,9\u00a0cm · BMI\u00a028,3');
    await expect(wiersze(page).first().locator('.vdo-src')).toHaveCount(0);
    await expect(page.locator('.vdo')).toContainText('Wpisy z dawnych wizyt przeniesione ze źródłem „gabinet”.');
    const wersjePrzed = await wersjeWizyty(page, pid);

    const okno = await kontynuacja(page, { data: '2026-11-10', masa: '74,6' });
    await expect(okno).toContainText('Od wpisu z 13.10.2026: −0,6 kg.');
    await expect(okno.locator('#vdoHInfo')).toContainText('Trwa okno oceny ChPL (od 27.10.2026). Ostatni wzrost: 162,9 cm z 13.10.2026 — przed oknem.');
    await expect(okno.locator('#vdoDose')).toHaveValue('2,4 mg / tydz.');
    await okno.getByRole('button', { name: 'Zapisz wpis' }).click();
    await expect(okno).toBeHidden();

    await expect(wiersze(page)).toHaveCount(3);
    await expect(wiersze(page).first()).toContainText('10.11.2026');
    await expect(wiersze(page).first()).toContainText('74,6 kg');
    await expect(wiersze(page).first().locator('.vdo-src-pacjent')).toHaveCount(1);
    await expect((await rozwin(wiersze(page).first())).locator('.vdo-para', { hasText: 'Wzrost' }).locator('dd')).toHaveText('nie podano');
    await expect(wiersze(page).first().locator('.vdo-para', { hasText: 'Pomiar' }).locator('dd')).toHaveText('pacjent');
    // Zapis wpisu: przeniesione dawne punkty + nowy wpis; wizyta bez nowej wersji.
    expect(await wersjeWizyty(page, pid)).toBe(wersjePrzed);
    expect((await notatkiDziennika(page, pid)).map((n) => n.title).sort()).toEqual([
      'Leczenie otyłości — Kontynuacja 10.11.2026', 'Leczenie otyłości — Kontynuacja 13.10.2026', 'Leczenie otyłości — Włączenie 14.04.2026',
    ]);
    // Ocena wg ChPL z dziennika: okno trwa, w oknie brak wzrostu — „Potrzebny pomiar wzrostu”.
    await widok(page, 'Analiza').click();
    await expect(page.locator('.vilda-oba-verdict .vilda-oba-vt')).toHaveText('Potrzebny pomiar wzrostu do oceny ChPL');
  });

  test('DZ-2: walidacja okna — data obowiązkowa, zły wzrost, duplikat z wyborem; ponowiony zapis nie tworzy drugiego wpisu', async ({ page }) => {
    test.setTimeout(120_000);
    await otworz(page);
    const pid = await pacjentka(page);
    await karta(page, pid);
    let okno = await kontynuacja(page, { masa: '74,6' });
    await okno.getByRole('button', { name: 'Zapisz wpis' }).click();
    await expect(okno.locator('#vdoDateErr')).toHaveText('Podaj datę pomiaru, np. 18.11.2026.');
    await expect(okno.locator('#vdoDate')).toHaveAttribute('aria-invalid', 'true');
    await okno.locator('#vdoDate').fill('2026-10-13');
    await okno.locator('#vdoW').fill('75,2');
    await okno.locator('#vdoH').fill('abc');
    await okno.getByRole('button', { name: 'Zapisz wpis' }).click();
    await expect(okno.locator('#vdoHErr')).toContainText('Wzrost: wpisz liczbę w cm');
    await okno.locator('#vdoH').fill('');
    await okno.getByRole('button', { name: 'Zapisz wpis' }).click();
    await expect(okno.locator('.vdo-msg-warn')).toContainText('Możliwy duplikat — 13.10.2026 jest już wpis 75,2 kg (gabinet).');
    await okno.getByRole('button', { name: 'Nie zapisuj' }).click();
    await expect(okno).toBeHidden();
    await expect(wiersze(page)).toHaveCount(2);
    expect(await notatkiDziennika(page, pid)).toEqual([]);
    // Ta sama masa innego dnia — bez ostrzeżenia.
    okno = await kontynuacja(page, { data: '2026-11-17', masa: '74,3', wzrost: '163,4' });
    // Wpis się zapisał, ale potwierdzenie nie dotarło: „Spróbuj ponownie” zapisuje ten sam wpis, a nie drugi.
    await page.evaluate(() => {
      const V = window.VildaVault, zapisz = V.savePatientNoteOnce;
      V.savePatientNoteOnce = async function (n, ...reszta) {
        const wynik = await Reflect.apply(zapisz, this, [n, ...reszta]);
        if (!n.title.includes('17.11.2026')) return wynik;
        V.savePatientNoteOnce = zapisz;
        throw new Error('Fikcyjna przerwa po zapisie.');
      };
    });
    await okno.getByRole('button', { name: 'Zapisz wpis' }).click();
    await expect(okno.locator('.vdo-msg-err')).toHaveText('Nie zapisano wpisu: Fikcyjna przerwa po zapisie. Spróbuj ponownie.');
    await okno.getByRole('button', { name: 'Zapisz wpis' }).click();
    await expect(okno).toBeHidden();
    await expect(wiersze(page)).toHaveCount(3);
    expect(await notatkiDziennika(page, pid)).toHaveLength(3);
    await expect(wiersze(page).first()).toContainText('163,4 cm');
    await widok(page, 'Analiza').click();
    await expect(page.locator('.vilda-oba-verdict .vilda-oba-vt')).toHaveText('Odpowiedź wystarczająca — kontynuować leczenie');
  });

  test('DZ-3: poprawka i usunięcie z „Cofnij” — usunięty wpis znika z oceny i wraca po cofnięciu', async ({ page }) => {
    test.setTimeout(120_000);
    await otworz(page);
    const pid = await pacjentka(page);
    await karta(page, pid);
    let okno = await kontynuacja(page, { data: '2026-11-10', masa: '74,6' });
    await okno.getByRole('button', { name: 'Zapisz wpis' }).click();
    await expect(wiersze(page)).toHaveCount(3);
    await (await rozwin(wiersze(page).first())).getByRole('button', { name: /Popraw wpis z 10.11.2026/ }).click();
    okno = page.getByRole('dialog', { name: /Popraw wpis/ });
    await okno.locator('#vdoW').fill('74,1');
    await okno.getByRole('button', { name: 'Zapisz poprawkę' }).click();
    await expect(okno).toBeHidden();
    await expect(wiersze(page).first()).toContainText('74,1 kg');
    await expect(wiersze(page)).toHaveCount(3);

    page.once('dialog', (d) => d.accept());
    await (await rozwin(wiersze(page).first())).getByRole('button', { name: /Usuń wpis z 10.11.2026/ }).click();
    await expect(wiersze(page)).toHaveCount(2);
    await expect(page.locator('.vdo .vdo-msg-info')).toContainText('Wpis z 10.11.2026 usunięty z dziennika.');
    await page.locator('.vdo .vdo-msg-info').getByRole('button', { name: 'Cofnij' }).click();
    await expect(wiersze(page)).toHaveCount(3);
    await expect(wiersze(page).first()).toContainText('74,1 kg');
  });

  test('DZ-4: dwie wersje wpisu z dwóch urządzeń — konflikt, wstrzymana ocena, wybór wersji', async ({ page }) => {
    test.setTimeout(120_000);
    await otworz(page);
    const pid = await pacjentka(page);
    // Dziennik zapisany „z dwóch urządzeń”: wpis z 10.11 i dwie równoległe poprawki tej samej wersji.
    await page.evaluate(async (id) => {
      const D = window.VildaDziennikOtylosci;
      const migawka = (await window.VildaVault.getPatient(id)).snapshots[0].payload.obesityTherapyPoints;
      const dane = { type: 'continue', dateISO: '2026-11-10', ageYears: 13, ageMonths: 6, weight: 74.6, weightSource: 'pacjent', drug: 'Wegovy (semaglutyd) – s.c. 1×/tydz.', dose: '2,4 mg / tydz.' };
      const p0 = D.planNowego(await D.wczytaj(id, migawka), id, dane);
      await D.zapisz(id, p0.wersje);
      const baza = await D.wczytaj(id, migawka);
      const tel = D.planPoprawki(baza, id, p0.entryId, { ...dane, weight: 74.6, comment: 'od rodzica' }, { urzadzenie: 'telefon' });
      const kom = D.planPoprawki(baza, id, p0.entryId, { ...dane, weight: 74.1, weightSource: 'gabinet' }, { urzadzenie: 'komputer' });
      await D.zapisz(id, tel.wersje);
      await D.zapisz(id, kom.wersje);
    }, pid);
    await karta(page, pid);
    // Makieta K1: zdanie i przycisk pod nagłówkiem karty, widoczne w każdym widoku; we „Wpisach” przycisk ma też sam wpis.
    const pasek = page.locator('.vilda-ko-karta > .vdo-wersje');
    await expect(pasek).toHaveText(/^Wpis z 10\.11\.2026 ma dwie różne wersje: (74,6\skg i 74,1\skg|74,1\skg i 74,6\skg)\.\s*Wybierz wersję$/);
    const konfl = page.locator('.vdo-item-conflict');
    await expect(konfl).toHaveCount(1);
    const okno = page.getByRole('dialog', { name: 'Ten wpis ma dwie różne wersje', exact: true });
    await expect(konfl.locator('.vdo-spor')).toHaveText('dwie wersje');
    await (await rozwin(konfl)).getByRole('button', { name: 'Wybierz wersję' }).click();
    await expect(okno).toContainText('Testowa Zuzanna · wpis z 10.11.2026');
    await okno.getByRole('button', { name: 'Zamknij' }).click();
    await expect(okno).toBeHidden();
    await widok(page, 'Analiza').click();
    await expect(pasek).toBeVisible();
    await expect(page.locator('.vilda-oba-verdict .vilda-oba-vt')).toHaveText('Ocena wstrzymana — dwie wersje wpisu z 10.11.2026');
    await expect(page.locator('.vilda-oba-verdict .vilda-oba-vd')).toContainText(/\((74,6 kg i 74,1 kg|74,1 kg i 74,6 kg)\)/);
    await expect(page.locator('.vilda-gha-k', { hasText: 'Redukcja BMI' })).toHaveCount(1);
    await expect(page.locator('.vilda-gha-k', { hasText: /Redukcja do oceny|Próg ChPL/ }), 'niepewna redukcja nie stoi obok progu').toHaveCount(0);
    await expect(page.locator('.vilda-kl-pasek').first()).not.toContainText('%');

    await widok(page, 'Przegląd').click();
    await expect(page.locator('.vilda-ko-werdykt')).toHaveText(/Ocena wstrzymana — dwie wersje wpisu z 10\.11\.2026\s*Szczegóły oceny/);
    await expect(page.locator('.vilda-ko-karta')).not.toContainText('próg ChPL');
    await pasek.getByRole('button', { name: 'Wybierz wersję wpisu z 10.11.2026' }).click();
    await expect(okno.locator('.vdo-version')).toHaveCount(2);
    // Kolejność kart zależy od chwili zapisu, więc sprawdzana jest każda wersja osobno.
    const wersja = (urzadzenie) => okno.locator('.vdo-version', { hasText: urzadzenie });
    await expect(wersja('Telefon').locator('.vdo-diff')).toHaveText(['74,6 kg · pacjent', 'od rodzica']);
    await expect(wersja('Komputer').locator('.vdo-diff')).toHaveText(['74,1 kg · gabinet', '—']);
    // Różnicę widać dzięki tłu — token, którego okno używało wcześniej, jest biały.
    expect(await okno.locator('.vdo-diff').first().evaluate((x) => getComputedStyle(x).backgroundColor)).not.toBe('rgb(255, 255, 255)');
    await wersja('Komputer').getByRole('button', { name: 'Zostaw tę wersję' }).click();
    await expect(okno).toBeHidden();
    await expect(pasek).toHaveCount(0);
    await expect(widok(page, 'Przegląd'), 'wybór nie zmienia widoku').toHaveAttribute('aria-selected', 'true');
    await widok(page, /^Wpisy/).click();
    await expect(page.locator('.vdo-item-conflict')).toHaveCount(0);
    await expect(wiersze(page).first()).toContainText('74,1 kg');
    await widok(page, 'Analiza').click();
    await expect(page.locator('.vilda-oba-verdict .vilda-oba-vt')).toHaveText('Potrzebny pomiar wzrostu do oceny ChPL');
  });

  // P-OTYLOSC-PORZADEK (DO14 e). Zwykły zapis wizyty nie odświeża jej listy (robi to dziś tylko monitor w DocPro), więc
  // wyjściem z oczekiwania jest sprawdzenie i zapisanie wpisu — także bez zmian. Pomiar od pacjenta: wpis z gabinetu poprawia
  // się tylko w otwartej wizycie (P-OTYLOSC-DO-KARTY, etap 4, PR C).
  test('DZ-4a: zapis wizyty zna poprawkę, której nie ma na urządzeniu — ocena czeka, a po zapisaniu wpisu wraca', async ({ page }) => {
    test.setTimeout(120_000);
    await otworz(page);
    const pid = await page.evaluate(async (pts) => {
      const D = window.VildaDziennikOtylosci, V = window.VildaVault;
      const zapiszWizyte = async (id, punkty) => (await V.savePatient({
        name: 'Testowa Zuzanna',
        user: { lastName: 'Testowa', firstName: 'Zuzanna', sex: 'F', age: 13, ageMonths: 6, height: 162.9, weight: 75.2, dobISO: '2013-04-11' },
        obesityTherapyPoints: punkty,
      }, { ...(id && { patientId: id }), dedup: false })).patientId;
      const id = await zapiszWizyte(null, pts);
      const dane = { type: 'continue', dateISO: '2026-11-10', ageYears: 13, ageMonths: 6, weight: 74.6, height: 163.4, weightSource: 'pacjent', heightSource: 'pacjent', drug: pts[0].drug, dose: '2,4 mg / tydz.' };
      const nowy = D.planNowego(await D.wczytaj(id, pts), id, dane);
      await D.zapisz(id, nowy.wersje);
      const stan = await D.wczytaj(id, pts);
      // Poprawka zapisana na drugim urządzeniu: tu dociera sama wizyta z jej treścią, bez notatki.
      const poprawka = D.planPoprawki(stan, id, nowy.entryId, { ...dane, weight: 79 }).wersje[0];
      await zapiszWizyte(id, stan.punkty.map((p) => (p.id === nowy.entryId
        ? { ...p, weight: 79, dziennik: { ...p.dziennik, versionId: poprawka.id } } : p)));
      return id;
    }, MIGAWKA);
    await karta(page, pid);
    await expect(wiersze(page)).toHaveCount(3);
    await expect(wiersze(page).first()).toContainText('74,6 kg');
    const dopisek = wiersze(page).first().locator('.vdo-dop');
    await expect(dopisek).toHaveText('Na tym urządzeniu brakuje innej wersji tego wpisu (79 kg w zapisie wizyty). Zwykle dociera z synchronizacją. '
      + 'Jeżeli się nie pojawi, sprawdź wpis i zapisz go, nawet bez zmian. Wtedy ocena policzy się sama.');
    await expect(dopisek).toBeHidden(); // w zwiniętym wierszu widać krótki znak, zdanie po dotknięciu
    await expect(wiersze(page).first().locator('.vdo-tag')).toHaveText('brakuje innej wersji');
    await expect(wiersze(page).first().locator('.vdo-tag')).toBeVisible();
    await rozwin(wiersze(page).first());
    await expect(dopisek).toBeVisible();
    await expect(page.locator('.vdo-wersje'), 'wybierać nie ma czego').toHaveCount(0);
    const ocena = page.locator('.vilda-oba-verdict .vilda-oba-vt');
    await widok(page, 'Analiza').click();
    await expect(ocena).toHaveText('Ocena wstrzymana — brakuje wersji wpisu z 10.11.2026');
    await expect(page.locator('.vilda-oba-verdict .vilda-oba-vd')).toContainText('jest inna wersja tego wpisu (79 kg)');

    await widok(page, /^Wpisy/).click();
    await (await rozwin(wiersze(page).first())).getByRole('button', { name: /Popraw wpis z 10.11.2026/ }).click();
    const okno = page.getByRole('dialog', { name: /Popraw wpis/ });
    await okno.getByRole('button', { name: 'Zapisz poprawkę' }).click();
    await expect(okno).toBeHidden();
    await expect(wiersze(page)).toHaveCount(3);
    await expect(dopisek).toHaveCount(0);
    await widok(page, 'Analiza').click();
    await expect(ocena).toHaveText(/^Odpowiedź wystarczająca/);
  });

  // Makieta K3. Powtórki robiła wcześniejsza wersja aplikacji: punkt z zapisu wizyty przeniesiony do dziennika drugi raz.
  test('DZ-4b: powtórka z synchronizacji liczy się raz i widać ją na dole; inna data — osobny wpis z dopiskiem do sprawdzenia', async ({ page }) => {
    test.setTimeout(120_000);
    await otworz(page);
    const pid = await pacjentka(page);
    await page.evaluate(async (id) => {
      const D = window.VildaDziennikOtylosci;
      const migawka = (await window.VildaVault.getPatient(id)).snapshots[0].payload.obesityTherapyPoints;
      const dane = { type: 'continue', ageYears: 13, ageMonths: 6, height: 163.4, weightSource: 'pacjent', heightSource: 'pacjent', drug: migawka[0].drug, dose: '2,4 mg / tydz.' };
      const powtorz = async (entryId, inaczej) => {
        const p = (await D.wczytaj(id, migawka)).punkty.find((x) => x.id === entryId);
        await D.zapisz(id, D.planMigracji({ niezmigrowane: [{ id: String(p.id), punkt: { ...p, ...inaczej } }] }, id));
      };
      for (const [wpis, inaczej] of [[{ ...dane, dateISO: '2026-11-10', weight: 74.1 }, {}], [{ ...dane, dateISO: '2026-11-03', weight: 74.8 }, { dateISO: '2026-11-04' }]]) {
        const plan = D.planNowego(await D.wczytaj(id, migawka), id, wpis);
        await D.zapisz(id, plan.wersje);
        await powtorz(plan.entryId, inaczej);
      }
    }, pid);
    await karta(page, pid);
    await expect(widok(page, /^Wpisy/)).toHaveText('Wpisy (5)');
    await expect(wiersze(page).locator('.vdo-date')).toHaveText(['10.11.2026', '04.11.2026', '03.11.2026', '13.10.2026', '14.04.2026']);
    const dopisek = wiersze(page).locator('.vdo-dop');
    await expect(dopisek).toHaveText(['Możliwa powtórka wpisu z 03.11.2026. Jeżeli to ten sam pomiar, usuń jeden z nich.']);
    await expect(wiersze(page).locator('.vdo-tag:visible')).toHaveText(['możliwa powtórka']);

    await page.getByRole('button', { name: 'Połączone powtórki (1) ▾' }).click();
    const polaczone = page.locator('.vdo-list-copies > .vdo-item');
    await expect(polaczone).toHaveCount(1);
    await expect(polaczone).toContainText('10.11.2026 · Kontynuacja · 74,1 kg');
    await expect(polaczone).toContainText('Zapisana drugi raz przy synchronizacji. Liczy się raz, jako wpis z 10.11.2026. Żaden zapis nie został usunięty.');
    await expect(polaczone.getByRole('button')).toHaveCount(0);
    await expect(widok(page, /^Wpisy/), 'rozwinięcie zostawia lekarza we „Wpisach”').toHaveAttribute('aria-selected', 'true');

    page.once('dialog', (d) => d.accept());
    // Przeniesiony punkt ma źródło „gabinet”, więc poza wizytą usuwa się wpis od pacjenta (P-OTYLOSC-DO-KARTY, etap 4, PR C).
    await (await rozwin(wiersze(page).nth(2))).getByRole('button', { name: /Usuń wpis z 03.11.2026/ }).click();
    await expect(wiersze(page)).toHaveCount(4);
    await expect(dopisek).toHaveCount(0);
    await expect(polaczone, 'usunięcie jednego wpisu nie rusza połączonej powtórki').toHaveCount(1);
  });

  test('DZ-5: bez aktywnego cyklu (po Zakończeniu) — „+ Kontynuacja” wyjaśnia, że nowy cykl zaczyna Włączenie w DocPro', async ({ page }) => {
    test.setTimeout(120_000);
    await otworz(page);
    const pid = await pacjentka(page, [...MIGAWKA, P('p-end', 'end', '2026-11-03', 6, 74.9, 163)]);
    await karta(page, pid);
    await expect(page.getByRole('button', { name: 'Kontynuacja' })).toHaveAttribute('aria-disabled', 'true');
    await expect(page.locator('#vdoAddWhy')).toHaveText('Brak aktywnego cyklu — nowy cykl zaczyna się od Włączenia przy wizycie.');
    // P-OTYLOSC-SKOK (etap 2): obok — przycisk do monitora DocPro (nowy cykl zaczyna Włączenie przy wizycie).
    await expect(page.getByRole('button', { name: 'Włączenie w DocPro →' })).toBeVisible();
    // aria-disabled: przycisk zostaje w kolejności klawiatury i po kliknięciu wyjaśnia powód (jak przyciski monitora).
    await page.getByRole('button', { name: 'Kontynuacja' }).click({ force: true });
    // P-KARTA-LECZENIE (etap 2): „+ Kontynuacja” stoi w nagłówku karty leczenia (widoczny w każdym widoku), więc jego
    // wyjaśnienie — w komunikacie pod nagłówkiem karty, nie w sekcji (dotąd: .vdo .vdo-msg-warn). Ten sam tekst.
    await expect(page.locator('.vilda-ko-karta .vdo-msg-warn')).toContainText('nowy cykl zaczyna się od Włączenia');
    await expect(page.locator('.vdo-dialog')).toHaveCount(0);
  });

  // P-OTYLOSC-PRZYWROC (makieta K4): wpis usunięto, a potem leczenie zakończono przed jego datą.
  test('DZ-5a: usunięty wpis, który nie pasuje już do cyklu — „Przywróć” nieaktywne, pod nim powód; pasujący wraca', async ({ page }) => {
    test.setTimeout(120_000);
    await otworz(page);
    const pid = await pacjentka(page);
    await dopisz(page, pid, [
      { type: 'continue', dateISO: '2026-11-10', ageYears: 13, ageMonths: 6, weight: 74.6, weightSource: 'pacjent' }, { type: 'continue', dateISO: '2026-08-11', ageYears: 13, ageMonths: 4, weight: 77.4, weightSource: 'pacjent' },
    ]);
    await karta(page, pid);
    for (const dzien of ['10.11.2026', '11.08.2026']) {
      page.once('dialog', (d) => d.accept());
      await (await rozwin(wiersze(page).filter({ hasText: dzien }))).getByRole('button', { name: `Usuń wpis z ${dzien}` }).click();
      await expect(page.locator('.vdo .vdo-msg-info')).toContainText(`Wpis z ${dzien} usunięty z dziennika.`);
    }
    await dopisz(page, pid, [{ type: 'end', dateISO: '2026-11-03', ageYears: 13, ageMonths: 6, weight: 74.9, height: 163 }]);
    await karta(page, pid);
    await page.getByRole('button', { name: /^Usunięte wpisy \(2\)/ }).click();
    const usuniety = (tekst) => page.locator('.vdo-list-deleted > .vdo-item', { hasText: tekst });
    const listopad = usuniety('10.11.2026 · Kontynuacja · 74,6 kg');
    await expect(listopad.getByRole('button', { name: 'Przywróć' })).toBeDisabled();
    await expect(listopad.getByRole('button', { name: 'Przywróć' })).toHaveAccessibleDescription(
      'Nie można przywrócić: 10.11.2026 jest po Zakończeniu leczenia (03.11.2026). Nowy cykl zaczyna się od Włączenia.');
    await expect(listopad.locator('.vdo-dop')).toBeVisible();

    await usuniety('11.08.2026 · Kontynuacja · 77,4 kg').getByRole('button', { name: 'Przywróć' }).click();
    await expect(wiersze(page).locator('.vdo-date')).toHaveText(['03.11.2026', '13.10.2026', '11.08.2026', '14.04.2026']);
    await expect(page.getByRole('button', { name: /^Usunięte wpisy \(1\)/ })).toBeVisible();
  });

  // P-OTYLOSC-PRZYWROC (makieta K5): pomyłka w dacie przenosi wpis do poprzedniego cyklu.
  test('DZ-5b: „Popraw” z datą z innego cyklu pyta przed zapisem; „Popraw datę” wraca do pola', async ({ page }) => {
    test.setTimeout(120_000);
    await otworz(page);
    const pid = await pacjentka(page, [
      { ...P('p-1', 'start', '2026-01-10', 0, 82, 159, '0,25 mg / tydz.'), ageYears: 12, ageMonths: 9 }, { ...P('p-2', 'end', '2026-03-01', 0, 80, 159.5), ageYears: 12, ageMonths: 10 }, MIGAWKA[0],
    ]);
    await dopisz(page, pid, [{ type: 'continue', dateISO: '2026-10-13', ageYears: 13, ageMonths: 6, weight: 75.2, height: 162.9, weightSource: 'pacjent', heightSource: 'pacjent' }]);
    const notatki = await notatkiDziennika(page, pid);
    await karta(page, pid);
    await (await rozwin(wiersze(page).filter({ hasText: '13.10.2026' }))).getByRole('button', { name: 'Popraw wpis z 13.10.2026' }).click();
    const okno = page.getByRole('dialog', { name: /Popraw wpis/ }), pytanie = okno.locator('.vdo-msg-warn');
    await okno.locator('#vdoDate').fill('2026-02-13');
    await okno.getByRole('button', { name: 'Zapisz poprawkę' }).click();
    await expect(pytanie.locator('.vdo-msg-t')).toHaveText('Nowa data przenosi wpis z cyklu 2 do cyklu 1 (Wegovy, 10.01–01.03.2026). Zapisać poprawkę?');
    await expect(pytanie.getByRole('button')).toHaveText(['Popraw datę', 'Zapisz mimo to']);
    await expect(pytanie.getByRole('button', { name: 'Zapisz mimo to' }), 'przycisk w kolorze, jak na planszy K5').toHaveCSS('background-color', /^rgb\(0, (131, 141|109, 117)\)$/); // druga wartość: kursor nad przyciskiem
    await pytanie.getByRole('button', { name: 'Popraw datę' }).click();
    await expect(pytanie).toBeHidden();
    await expect(okno.locator('#vdoDate')).toBeFocused();
    expect(await notatkiDziennika(page, pid), 'bez zgody nic się nie zapisało').toEqual(notatki);
    await okno.locator('#vdoDate').fill('2026-10-12');
    await okno.getByRole('button', { name: 'Zapisz poprawkę' }).click();
    await expect(okno).toBeHidden();
    await expect(wiersze(page).locator('.vdo-date')).toHaveText(['12.10.2026', '14.04.2026', '01.03.2026', '10.01.2026']);
  });

  test('DZ-6: Notatki chowają wpisy dziennika za jedną linią; Historia pokazuje „Leczenie otyłości” z masą od pacjenta', async ({ page }) => {
    test.setTimeout(120_000);
    await otworz(page);
    const pid = await pacjentka(page);
    await page.evaluate(async (id) => {
      await window.VildaVault.savePatientNote({ patientId: id, title: 'Fikcyjna obserwacja', body: 'Dobra tolerancja.', category: 'observation', clinicalDateISO: '2026-08-11' });
    }, pid);
    await karta(page, pid);
    const okno = await kontynuacja(page, { data: '2026-11-10', masa: '74,6' });
    await okno.getByRole('button', { name: 'Zapisz wpis' }).click();
    await expect(wiersze(page)).toHaveCount(3);

    await page.locator('.vilda-patient-tab[data-tab="notes"]').click();
    const notatki = page.locator('.vilda-patient-tab-content[data-tab="notes"]');
    await expect(notatki.getByRole('button', { name: 'Wpisy leczenia otyłości (3) — Leczenie →' })).toBeVisible();
    await expect(notatki.locator('.vilda-patient-note-card')).toHaveCount(1);
    await expect(notatki).toContainText('Fikcyjna obserwacja');
    await expect(notatki).not.toContainText('vildaOtylosc');
    await notatki.getByRole('button', { name: 'Wpisy leczenia otyłości (3) — Leczenie →' }).click();
    await expect(page.locator('.vdo')).toBeInViewport();

    await page.locator('.vilda-patient-tab[data-tab="timeline"]').click();
    const historia = page.locator('.vilda-patient-tab-content[data-tab="timeline"]');
    await expect(historia).toContainText('Masa: 74,6 kg (pacjent)');
    await expect(historia).toContainText('Masa: 80 kg (gabinet), wzrost 160 cm (gabinet)');
    await expect(historia).toContainText('z dziennika leczenia — poprawka w „Wpisy leczenia”');
    await expect(historia).not.toContainText('z monitora DocPro');
    await expect(historia).not.toContainText('vildaOtylosc');
    await expect(historia).not.toContainText('Wpis dziennika leczenia otyłości');
  });
});
