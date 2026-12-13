// P-GH-DO-KARTY etap 4a, rata 3 (P-GH-PUNKTY-KARTA): wynik zapisu wizyty po zmianie listy punktów w oknie Karty (aktor
// zapisu wizyty, kanał „wizyta”) i wynik przeładowania widoku po poprawce („Tylko odczyt”, kanał „poprawka”) — przypadki
// regresyjne z recenzji raty 3: błąd „Wizyta zapisała się bez zmiany punktów…” zostaje widoczny po „Zakończ wizytę”
// (decyzja 11 A: utrata zmiany nie może przejść po cichu) i wynik zapisu zamiast „wizyty nie zapisano”, gdy sejf zapisał wizytę,
// a sprawdzenie ekranu po zapisie nie przeszło (DocPro w powłoce w trakcie zapisu). Zatrzymanie sprawdzenia po zamknięciu
// wizyty (vilda:user-state-cleared) i panel pacjenta po przeładowaniu widoku — testy na źródle w gh-punkty-karta-model.test.mjs
// (w aplikacji zdarzenie czyszczenia zmienia też pacjenta karty, więc skutku nie da się odtworzyć bez podmiany modułów).
// Wszystkie osoby i punkty leczenia są fikcyjne; sejf efemeryczny (w części testów sejf strony celowo zapisuje listę sprzed
// zmiany — jak zapis gubiący zmianę).
import { expect, test } from '../support/test-czas.mjs';
import { readyForPatient, shellFrame } from '../support/centile-live-fixture.mjs';
import { visibleChromeMenu } from '../support/chrome-menu-fixture.mjs';
import {
  BLOCK, DIALOG, HEADER, point, setup, newVisit, editVisit, openTreatment, encounter, visitRow, fill, openEdit, openRetro,
  watchBlock, blockLog
} from '../support/gh-punkty-karta-r3.mjs';

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' }, viewport: { width: 1440, height: 1000 },
  chwila: '2026-12-03T10:00:00Z' });
test.setTimeout(240_000);

const POINTS = [point('fikc-ak-1', 'start', 9, 3, 26, 130, 0.8), point('fikc-ak-2', 'continue', 10, 3, 29, 136, 0.9),
  point('fikc-ak-3', 'continue', 11, 3, 33, 142, 1.0)];
const BEZ_ZMIANY = 'Wizyta zapisała się bez zmiany punktów. Sprawdź listę i wprowadź zmianę ponownie.';
const NIE_ZAPISANO = 'Punkt jest w tej wizycie, ale wizyty nie zapisano. Użyj „Zapisz zmiany”.';

// Sejf strony zapisuje wizytę (savePatient / updateSnapshotPayload) z listą punktów sprzed zmiany; licznik zapisów.
const loseChange = (frame, list) => frame.evaluate(list => {
  const V = window.VildaVault;
  window.__ghpZapisy = 0;
  for (const name of ['savePatient', 'updateSnapshotPayload']) {
    const original = V[name];
    V[name] = function (...args) {
      const i = name === 'savePatient' ? 0 : 2;
      if (args[i] && Array.isArray(args[i].ghTherapyPoints)) args[i] = { ...args[i], ghTherapyPoints: structuredClone(list) };
      window.__ghpZapisy += 1;
      return original.apply(this, args);
    };
  }
}, list);
const saves = frame => frame.evaluate(() => window.__ghpZapisy || 0);
// Wywołanie metody sejfu wstrzymane do zwolnienia (licznik wstrzymanych).
const pauseVault = (frame, method) => frame.evaluate(method => {
  const vault = window.VildaVault, original = vault[method];
  let open; const gate = new Promise(resolve => { open = resolve; });
  window.__ghpWstrzymanie = { paused: 0, release: () => { vault[method] = original; open(); } };
  vault[method] = function (...args) {
    window.__ghpWstrzymanie.paused += 1;
    vault[method] = original;
    return gate.then(() => original.apply(vault, args));
  };
}, method);
const paused = frame => frame.evaluate(() => window.__ghpWstrzymanie ? window.__ghpWstrzymanie.paused : -1);
const release = frame => frame.evaluate(() => window.__ghpWstrzymanie.release());
const status = frame => frame.locator(`${BLOCK} .vpt-ghp-status`);

for (const tryb of ['new', 'edit']) {
  test(`${tryb === 'new' ? 'nowa wizyta' : 'edycja najnowszej'}: zapis wizyty przez aktora bez zmiany listy (sejf zapisał listę sprzed zmiany), zaraz potem „Zakończ wizytę” — błąd „bez zmiany punktów” zostaje widoczny w „Tylko odczyt”`, async ({ page }) => {
    page.on('dialog', d => d.accept());
    const { frame, id } = await setup(page, { points: POINTS, firstName: 'Aktor-Bez-Zmiany-' + tryb });
    let visitId;
    if (tryb === 'new') visitId = await newVisit(frame, id);
    else { await openTreatment(frame); await editVisit(frame, id); visitId = (await encounter(frame, id)).visitId; }
    await loseChange(frame, POINTS);
    await watchBlock(frame);
    const dialog = await openEdit(frame, 'fikc-ak-3');
    await fill(dialog, { masa: '33,45' });
    await dialog.getByRole('button', { name: 'Zapisz zmiany' }).click();
    await expect(frame.locator(DIALOG)).toHaveCount(0);
    // Aktor zaczął zapis wizyty (pierwszy zapis sejfu) — lekarz od razu kończy wizytę.
    await expect.poll(() => saves(frame), { timeout: 20_000 }).toBeGreaterThan(0);
    const zakoncz = frame.locator(HEADER).getByRole('button', { name: 'Zakończ wizytę', exact: true });
    await zakoncz.click();
    // „Zakończ wizytę” w trakcie zapisu aktora: przycisk jeszcze aktywny — zakończenie czeka na ten zapis
    // (P-ZAKONCZ-W-TRAKCIE-ZAPISU, test niżej); przycisk już wyłączony na czas zapisu — klik przepada i lekarz klika
    // ponownie, gdy zapis się skończy. Tak samo test: kolejne kliknięcie tylko poza zapisem i trybem „browse”.
    await expect.poll(async () => {
      const st = await encounter(frame, id);
      if (st.mode !== 'browse' && !st.busy && await zakoncz.isEnabled().catch(() => false)) await zakoncz.click().catch(() => {});
      return st.mode;
    }, { timeout: 30_000, intervals: [500, 1_000, 2_000] }).toBe('browse');
    await page.waitForTimeout(6_000);
    const row = await visitRow(frame, id, visitId);
    expect(row.points.find(p => p.id === 'fikc-ak-3').weight, 'warunek testu: zapis zgubił zmianę').toBe(33);
    await expect(status(frame)).toHaveText(BEZ_ZMIANY);
    await expect(status(frame)).toHaveClass(/is-error/);
    // Błąd widoczny od wyniku aktora aż do teraz (tryb „browse”) — nie znika przy zakończeniu wizyty.
    const log = await blockLog(frame), first = log.findIndex(x => x.status === BEZ_ZMIANY);
    expect(first, JSON.stringify(log)).toBeGreaterThanOrEqual(0);
    // (Pusty status na chwilę to wpis regionu w następnej klatce przy przebudowie bloku — wzorzec oglos.)
    expect(log.slice(first).filter(x => x.state !== 'brak' && x.status && x.status !== BEZ_ZMIANY), JSON.stringify(log)).toEqual([]);
  });
}

test('powłoka: zapis wizyty przez aktora wstrzymany w sejfie, lekarz przechodzi w tym czasie do DocPro — sejf zapisuje wizytę z punktem (VildaHomeEncounter.save zwraca false po zapisie): w bloku wynik zapisu, nie „wizyty nie zapisano”', async ({ page }) => {
  page.on('dialog', d => d.accept());
  const { frame, id } = await setup(page, { points: POINTS, firstName: 'Aktor-DocPro', shell: true });
  const visitId = await newVisit(frame, id);
  const dialog = await openRetro(frame);
  // 12 l. 1 mies. — miesiąc bez innego pomiaru (w 12 l. 0 mies. fikstura ma pomiar 153 cm, 40 kg: odmowa 12 A).
  await fill(dialog, { lata: '12', miesiace: '1', wzrost: '150,1', masa: '39,5', dawka: '1,1' });
  await pauseVault(frame, 'savePatient');
  await watchBlock(frame);
  await dialog.getByRole('button', { name: 'Zapisz punkt' }).click();
  await expect(frame.locator(DIALOG)).toHaveCount(0);
  await expect.poll(() => paused(frame), { timeout: 20_000 }).toBe(1);
  // DocPro w powłoce (jak home-gabinet-gh-punkty-edycja.spec.mjs: ramka gotowa, moduł profesjonalny), potem zwolnienie zapisu.
  await (await visibleChromeMenu(page)).locator('a[href="docpro.html"]').click();
  await expect(page.locator('iframe.app-pane[title="DocPro"]')).toBeVisible();
  const docpro = await shellFrame(page, 'DocPro');
  await docpro.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaAuthUI?.isBootReady()
    && window.VildaDataImportExport && !window.VildaDataImportExport.isMainSessionRestorePending()
    && !window.__vildaPersistRestoring && !window.__vildaLustroWpis && !window.VildaDobAge?.restorePending(), null, { timeout: 60_000 });
  await readyForPatient(docpro);
  await docpro.waitForFunction(() => window.VildaInit?.isInitialized('app:professional-module')
    && window.VildaDocproStatePersistence?.isReady(), null, { timeout: 60_000 });
  const confirm = docpro.locator('#professionalConfirmBtn');
  if (await confirm.isVisible()) await confirm.click();
  await release(frame);
  await expect.poll(async () => (await visitRow(frame, id, visitId))?.points.map(p => p.id).length ?? 0, { timeout: 20_000 }).toBe(4);
  // Wynik aktora w bloku Karty (ramka Startu w tle; obserwator stanu bloku od chwili przed zapisem).
  const ZAPISANO = 'Zapisano punkt „Kontynuacja leczenia” (12 l. 1 mies., 1,1 mg/d). Wskaźniki przeliczone.';
  await expect.poll(async () => (await blockLog(frame)).map(x => x.status), { timeout: 20_000 }).toContain(ZAPISANO);
  await page.waitForTimeout(2_000);
  const statuses = (await blockLog(frame)).map(x => x.status);
  expect(statuses, JSON.stringify(statuses)).not.toContain(NIE_ZAPISANO);
  expect(statuses.filter(x => x && x !== ZAPISANO && x !== 'Zapisywanie wizyty…'), JSON.stringify(statuses)).toEqual([]);
  const row = await visitRow(frame, id, visitId);
  expect(row.points.at(-1)).toMatchObject({ age: [12, 1], weight: 39.5, height: 150.1, doseAbs: 1.1 });
});

// P-ZAKONCZ-W-TRAKCIE-ZAPISU (sonda 2026-12-12, test L 8): aktor Karty zaczyna zapis wizyty ok. 0,35 s po zamknięciu okna
// punktu, a nagłówek wyłącza „Zakończ wizytę” dopiero w następnej klatce. Kliknięcie w tej przerwie trafiało w aktywny przycisk,
// a VildaHomeEncounter.finish wracało od razu z false (zapis w toku) — bez skutku i bez komunikatu. Test klika przycisk
// nagłówka dokładnie w tej przerwie (pierwsza zmiana stanu wizyty na „zajęta” po zapisie punktu, przycisk jeszcze aktywny)
// i raz: wizyta ma się zakończyć po zapisie aktora, z nowym punktem.
for (const tryb of ['new', 'edit']) {
  test(`${tryb === 'new' ? 'nowa wizyta' : 'edycja najnowszej'}: „Zakończ wizytę” kliknięte, gdy aktor Karty już zapisuje wizytę, a przycisk nagłówka jest jeszcze aktywny — jedno kliknięcie kończy wizytę po tym zapisie, z punktem`, async ({ page }) => {
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    const { frame, id } = await setup(page, { points: POINTS, firstName: 'Aktor-Zakoncz-' + tryb });
    let visitId;
    if (tryb === 'new') visitId = await newVisit(frame, id);
    else { await openTreatment(frame); await editVisit(frame, id); visitId = (await encounter(frame, id)).visitId; }
    const dialog = await openRetro(frame);
    // 12 l. 1 mies. — miesiąc bez innego pomiaru (jak test powłoki wyżej).
    await fill(dialog, { lata: '12', miesiace: '1', wzrost: '150,1', masa: '39,5', dawka: '1,1' });
    await watchBlock(frame);
    await frame.evaluate(patientId => {
      const button = document.querySelector('#vhomeGabinetHeader [data-home-encounter]');
      window.__ghpKlik = null;
      const listener = () => {
        const state = window.VildaHomeEncounter.state(patientId);
        if (!state.busy || window.__ghpKlik) return;
        document.removeEventListener('vilda:home-encounter-changed', listener);
        // Jak klik lekarza tuż po zmianie stanu (osobny krok, przed klatką, w której nagłówek wyłącza przycisk).
        queueMicrotask(() => {
          window.__ghpKlik = { busy: window.VildaHomeEncounter.state(patientId).busy, disabled: button.disabled,
            action: button.dataset.homeEncounter, mode: window.VildaHomeEncounter.state(patientId).mode };
          button.click();
        });
      };
      document.addEventListener('vilda:home-encounter-changed', listener);
    }, id);
    await dialog.getByRole('button', { name: 'Zapisz punkt' }).click();
    await expect(frame.locator(DIALOG)).toHaveCount(0);
    await expect.poll(() => frame.evaluate(() => window.__ghpKlik), { timeout: 20_000 })
      .toEqual({ busy: true, disabled: false, action: 'finish', mode: tryb });
    // Jedno kliknięcie: wizyta kończy się bez ponawiania.
    await expect.poll(async () => (await encounter(frame, id)).mode, { timeout: 30_000 }).toBe('browse');
    const row = await visitRow(frame, id, visitId);
    expect(row.points.map(p => p.id).slice(0, 3)).toEqual(POINTS.map(p => p.id));
    expect(row.points).toHaveLength(4);
    expect(row.points.at(-1)).toMatchObject({ age: [12, 1], weight: 39.5, height: 150.1, doseAbs: 1.1 });
    await page.waitForTimeout(2_000);
    const statuses = (await blockLog(frame)).map(x => x.status);
    expect(statuses, JSON.stringify(statuses)).not.toContain(NIE_ZAPISANO);
    expect(statuses, JSON.stringify(statuses)).not.toContain(BEZ_ZMIANY);
    expect(errors).toEqual([]);
  });
}
