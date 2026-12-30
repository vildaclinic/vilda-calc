// P-OTYLOSC-DO-KARTY, etap 5, PR 5a: Włączenie, Zakończenie i zmiana leku przez VildaDziennikOtylosciUI.zdarzenie na prawdziwej stronie —
// dziennik, zapis wizyty i listy pacjentów. Okien jeszcze nie ma (PR 5c i 5d), więc test woła API. Przełącznik jest wyłączony w aplikacji;
// tu włącza go podmiana jednej linii prawdziwego pliku. Pozostałe przypadki, także awarie i wyścigi: tests/unit/otylosc-zdarzenia-*.
// Sejf efemeryczny, osoby i wpisy WYŁĄCZNIE fikcyjne.
import { expect, test } from '../support/test-czas.mjs';
import { nowaWizyta, zakonczPoZmianie } from '../support/otylosc-kontynuacja.mjs';
import { doLeczenia, linia, otworzOstatnia, otworzZDnia, starszaWizyta, tryb, wSejfie } from '../support/otylosc-lustro.mjs';
import { CHWILA, OTYLOSC, WEGOVY, nastolatek, otworz } from '../support/otylosc-sekcja.mjs';
import { trescZeZdarzeniami } from '../support/przelacznik-zdarzen-otylosci.mjs';
import { runCardAction } from '../support/gabinet-visit-navigation.mjs';

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' }, chwila: CHWILA });
test.setTimeout(180_000);
const DZIS = '2026-12-10', SAXENDA = { drug: 'Saxenda (liraglutyd) – s.c. 1×/dobę', substance: 'Liraglutyd (agonista receptora GLP‑1)', dose: '0,6 mg / dobę' };
const dane = (type, nad) => ({ type, dateISO: DZIS, ageYears: 13, ageMonths: 5, weight: 67.4, height: 151.6, weightSource: 'gabinet', heightSource: 'gabinet', dose: '2,4 mg / tydz.', ...WEGOVY, ...nad });
const OD_PACJENTA = { weight: 66.2, weightSource: 'pacjent', heightSource: 'pacjent' };
const DAWNE = OTYLOSC.map((p) => `${p.type} ${p.dateISO}`), ZMIANA = [`end ${DZIS}`, `start ${DZIS}`];

async function strona(page, wlaczone = true) {
  page.on('dialog', (d) => d.accept());
  if (wlaczone) await page.context().route('**/vilda_cykle_leczenia.js*', (r) => r.fulfill({ contentType: 'text/javascript; charset=utf-8', body: trescZeZdarzeniami() }));
  return otworz(page, nastolatek({ otylosc: OTYLOSC }));
}
/** Nowa akcja (zostaje w window.akcja) i jej `zapisz()`. `psuj` — który nowy wpis kończy się błędem przed zapisem. */
const zapisz = (frame, id, wpisy, { prezentacja = 'gabinet', psuj = 0 } = {}) => frame.evaluate(async ({ pid, lista, prez, ktory }) => {
  const V = window.VildaVault, ctx = { patientId: pid, prezentacja: prez, homeContext: null, captureVisitBinding: (i) => window.VildaHomeEncounter.captureDocumentationBinding(i) };
  if (ktory) { // ten sam obiekt sejfu: Karta i wizyta nie działają po jego podmianie
    const prawdziwa = V.savePatientNoteOnce;
    let ile = 0;
    V.savePatientNoteOnce = (n, ...a) => {
      if (n.id.startsWith('otylm-') || ++ile !== ktory) return prawdziwa(n, ...a);
      V.savePatientNoteOnce = prawdziwa;
      return Promise.reject(new Error('fikcyjna awaria'));
    };
  }
  window.akcja = window.VildaDziennikOtylosciUI.zdarzenie(ctx, { otwarta: window.VildaOtyloscKartaUI.stanWizyty(ctx), wpisy: lista });
  return window.akcja.zapisz();
}, { pid: id, lista: wpisy, prez: prezentacja, ktory: psuj });
const ponow = (frame) => frame.evaluate(() => window.akcja.zapisz());
const zakoncz = (frame) => frame.evaluate(() => window.akcja.zakoncz());
const leczony = (frame, id) => frame.evaluate(async (pid) => {
  const na = async (drugKey) => (await window.VildaVault.previewPatientListRule({ type: 'obesity', drugKey, scope: 'active' })).patientIds.includes(pid);
  return { aktualnie: await na(''), wegovy: await na('wegovy'), saxenda: await na('saxenda') };
}, id);
const wpisyDziennika = (frame, id) => frame.evaluate(async (pid) => (await window.VildaVault.listPatientNotesForPatient(pid)).map(window.VildaDziennikOtylosci.odkoduj).filter((v) => v && v.op === 'zapis').map((v) => [v.dane.type, v.wizyta]), id);
const ostatnia = async (frame, id) => (await wSejfie(frame, id)).wizyty.at(-1);
const spokojna = (frame, id) => frame.waitForFunction((i) => !window.VildaHomeEncounter.state(i).busy && window.VildaSaveStatusIndicator.getCurrentDecision()?.ready
  && window.VildaDataImportExport.getSaveReadiness().ready, id);

test('nowa wizyta z pomiarem: Kontynuacja i zmiana leku obok siebie, listy od razu, potem Zakończenie', async ({ page }) => {
  const { frame, id } = await strona(page);
  await nowaWizyta(frame, id, '67.4', '151.6');
  await spokojna(frame, id);
  expect(await leczony(frame, id)).toEqual({ aktualnie: true, wegovy: true, saxenda: false });
  // Kontynuacja z pomiarem tej wizyty zapisana zwykłą drogą okna.
  await frame.locator('[data-treatment-module="otylosc"]').getByRole('button', { name: /Kontynuacja/ }).first().click();
  await frame.locator('.vdo-dialog').getByRole('button', { name: 'Zapisz wpis', exact: true }).click();
  await expect(frame.locator('.vdo-dialog')).toHaveCount(0, { timeout: 30_000 });
  await spokojna(frame, id);
  const r = await zapisz(frame, id, [{ dane: dane('end'), zWizyty: true, cykl: 1 }, { dane: dane('start', SAXENDA), zWizyty: true, cykl: 2 }]);
  expect(r).toMatchObject({ stan: 'wpis', kod: null, wpisy: { brakujace: [] } });
  expect(await zakoncz(frame)).toMatchObject({ stan: 'calosc', kod: null });
  expect(await leczony(frame, id)).toEqual({ aktualnie: true, wegovy: false, saxenda: true });
  expect((await ostatnia(frame, id)).lista).toEqual([...DAWNE, `continue ${DZIS}`, ...ZMIANA]);
  await expect(linia(frame)).toBeHidden();
  // Zakończenie nowego leku w tej samej, już zapisanej wizycie.
  await spokojna(frame, id);
  expect(await zapisz(frame, id, [{ dane: dane('end', { ...SAXENDA, ...OD_PACJENTA }) }])).toMatchObject({ stan: 'wpis' });
  expect(await zakoncz(frame)).toMatchObject({ stan: 'calosc' });
  expect(await leczony(frame, id)).toEqual({ aktualnie: false, wegovy: false, saxenda: false });
  await zakonczPoZmianie(frame, id);
  expect((await wSejfie(frame, id)).wizyty).toHaveLength(2);
});

test('zdarzenie od pacjenta w pustej nowej wizycie: wizyta powstaje, wpis ma jej oznaczenie i jest w ostrzeżeniu przed Koszem', async ({ page }) => {
  const { frame, id } = await strona(page);
  await nowaWizyta(frame, id);
  await spokojna(frame, id);
  expect(await zapisz(frame, id, [{ dane: dane('end', OD_PACJENTA) }])).toMatchObject({ stan: 'wpis' });
  expect(await zakoncz(frame)).toMatchObject({ stan: 'calosc' });
  const w = await ostatnia(frame, id), visitId = await frame.evaluate((i) => window.VildaHomeEncounter.state(i).visitId, id);
  expect([w.data, w.masa ?? null, w.lista]).toEqual([DZIS, null, [...DAWNE, `end ${DZIS}`]]);
  expect(await leczony(frame, id)).toMatchObject({ aktualnie: false });
  expect(await wpisyDziennika(frame, id)).toEqual([['end', { visitId, clinicalDateISO: DZIS }]]);
  expect(await frame.evaluate(async ({ pid, v }) => window.VildaDziennikOtylosci.wpisyWizyty(await window.VildaDziennikOtylosci.wczytaj(pid, []), v).length, { pid: id, v: visitId })).toBe(1);
});

test('połowa zmiany leku: ponowienie bez powtórzeń; nieudany zapis wizyty zostawia wpis i żółtą linię', async ({ page }) => {
  const { frame, id } = await strona(page), plan = [{ dane: dane('end', OD_PACJENTA) }, { dane: dane('start', { ...SAXENDA, ...OD_PACJENTA }) }];
  await otworzOstatnia(frame, id);
  await doLeczenia(frame);
  await spokojna(frame, id);
  const przed = await wSejfie(frame, id);
  expect(await zapisz(frame, id, plan, { psuj: 2 })).toMatchObject({ stan: 'polowa', kod: 'blad-zapisu', pewne: true });
  expect((await wpisyDziennika(frame, id)).map((v) => v[0])).toEqual(['end']);
  expect(await ponow(frame)).toMatchObject({ stan: 'wpis', wpisy: { brakujace: [] } });
  // Zapis wizyty nie dochodzi do skutku.
  await frame.evaluate(() => { const X = window.VildaDataImportExport; window.prawdziwy = X; window.VildaDataImportExport = { ...X, saveUserDataWithReceipt: async () => ({ saved: false, reason: 'not-confirmed' }) }; });
  expect(await zakoncz(frame)).toMatchObject({ stan: 'bez-wizyty', kod: 'wizyta-odmowa' });
  await frame.evaluate(() => { window.VildaDataImportExport = window.prawdziwy; });
  expect(await wSejfie(frame, id)).toEqual(przed);
  expect((await wpisyDziennika(frame, id)).map((v) => v[0]).sort()).toEqual(['end', 'start']);
  await expect(linia(frame)).toBeVisible({ timeout: 30_000 });
  await spokojna(frame, id);
  expect(await zakoncz(frame)).toMatchObject({ stan: 'calosc' });
  expect(await leczony(frame, id)).toEqual({ aktualnie: true, wegovy: false, saxenda: true });
  expect((await ostatnia(frame, id)).lista).toEqual([...DAWNE, ...ZMIANA]);
});

test('połowa i zamknięte okno: listy znają zakończenie, a nowy lek dodaje się osobno', async ({ page }) => {
  const { frame, id } = await strona(page);
  await nowaWizyta(frame, id, '67.4', '151.6');
  await spokojna(frame, id);
  expect(await zapisz(frame, id, [{ dane: dane('end'), zWizyty: true }, { dane: dane('start', SAXENDA), zWizyty: true }], { psuj: 2 })).toMatchObject({ stan: 'polowa' });
  const r = await zakoncz(frame);
  expect([r.stan, r.wpisy.brakujace.length]).toEqual(['calosc', 1]);
  expect(await leczony(frame, id)).toMatchObject({ aktualnie: false });
  await spokojna(frame, id);
  expect(await zapisz(frame, id, [{ dane: dane('start', SAXENDA), zWizyty: true }])).toMatchObject({ stan: 'wpis' });
  expect(await zakoncz(frame)).toMatchObject({ stan: 'calosc' });
  expect((await ostatnia(frame, id)).lista).toEqual([...DAWNE, ...ZMIANA]);
});

test('bez żadnego zapisu: „Tylko odczyt”, Karta w oknie, brak wieku, starsza wizyta', async ({ page }) => {
  const { frame, id } = await strona(page), koniec = [{ dane: dane('end', OD_PACJENTA) }];
  await frame.evaluate(starszaWizyta, id);
  await doLeczenia(frame);
  await spokojna(frame, id);
  const migawka = async () => [await wSejfie(frame, id), await frame.evaluate(async (i) => (await window.VildaVault.listPatientNotesForPatient(i)).length, id)];
  const przed = await migawka();
  expect(await zapisz(frame, id, koniec)).toMatchObject({ stan: 'nic', kod: 'poza-wizyta' });
  await runCardAction(frame, 'start');
  await tryb(frame, id, 'new');
  await spokojna(frame, id);
  expect(await zapisz(frame, id, koniec, { prezentacja: 'okno' })).toMatchObject({ stan: 'nic', kod: 'okno' });
  expect(await zapisz(frame, id, [{ dane: dane('end', { ...OD_PACJENTA, ageYears: null, ageMonths: null }) }])).toMatchObject({ stan: 'nic', kod: 'wiek' });
  expect(await migawka()).toEqual(przed);
  await otworzZDnia(frame, id, '2026-09-18');
  await spokojna(frame, id);
  expect(await zapisz(frame, id, koniec)).toMatchObject({ stan: 'nic', kod: 'starsza' });
  expect(await zakoncz(frame)).toMatchObject({ stan: 'nic' });
  expect(await migawka()).toEqual(przed);
});

test('przełącznik jak w aplikacji: droga zdarzeń jest niedostępna', async ({ page }) => {
  const { frame, id } = await strona(page, false);
  await nowaWizyta(frame, id, '67.4', '151.6');
  await spokojna(frame, id);
  // Na ekranie zostaje sama „+ Kontynuacja”: bez „Więcej”, „+ Włączenie” i okien zdarzeń.
  await expect(frame.locator('[data-treatment-module="otylosc"] .vdo-head-actions').getByRole('button')).toHaveText([/Kontynuacja/]);
  await expect(frame.locator('.vdo-zdarzenia, .vdo-wiecej, [data-zdarzenie], [data-treatment-action="slot-wlaczenie"]')).toHaveCount(0);
  const przed = await wSejfie(frame, id);
  expect(await zapisz(frame, id, [{ dane: dane('end'), zWizyty: true }])).toMatchObject({ stan: 'nic', kod: 'wylaczone' });
  expect([await wSejfie(frame, id), await wpisyDziennika(frame, id)]).toEqual([przed, []]);
});
