import { expect } from '@playwright/test';
import { createFictionalVault, fictionalPatient, NOTE_B, readyForPatient, shellFrame } from './centile-live-fixture.mjs';
import { openPatientOverview, openVisitAnalysis } from './gabinet-visit-navigation.mjs';
import { visibleChromeMenu } from './chrome-menu-fixture.mjs';

// P-DOCPRO-ZAPISZ-ZAMKNIJ: Gabinet (PRO), otwarta karta, nowa wizyta z niezapisanym
// pomiarem, potem DocPro → „Zamknij kartę pacjenta” → „Zapisz i zamknij”.
// Wyłącznie fikcyjne dane, efemeryczny sejf, sieć tylko do 127.0.0.1.

export const MASA = '40.2';
export const WZROST = '152';

// Fikcyjna Celina (12 lat): w tabeli wzrastania obok pomiaru karty z 12. urodzin
// (149 cm, 38 kg) jest pomiar zewnętrzny z tego samego miesiąca życia (148,6 cm,
// 37,7 kg). Tabela zostawia z tego miesiąca tylko pomiar karty, a historia spożycia
// Startu zachowuje oba. Wiersz 148,6/37,7 nie jest więc lustrem tabel wzrastania
// i strażnik niezapisanych zmian porównuje go przed zapisem i po nim.
export const POMIAR_ZEWNETRZNY = { ageMonths: 144, height: 148.6, weight: 37.7 };

export function pacjentka() {
  const patient = fictionalPatient({ firstName: 'Celina', sex: 'F', age: 12, height: 149, weight: 38 });
  patient.advanced.data.measurements = patient.advanced.data.measurements.map(row =>
    row.ageMonths === POMIAR_ZEWNETRZNY.ageMonths ? { ...row, ...POMIAR_ZEWNETRZNY } : row);
  return patient;
}

// Tylko lokalny serwer testu; żadne żądanie nie wychodzi poza 127.0.0.1.
export async function tylkoLokalnie(page) {
  await page.route(url => url.hostname !== '127.0.0.1' && !['data:', 'blob:'].includes(url.protocol), route => route.abort());
}

export function rekordyWizyt(owner, patientId) {
  return owner.evaluate(async id => (await window.VildaVault.getPatient(id)).snapshots.map(row => ({
    snapshotId: row.snapshotId, visitId: row.payload?.visit?.visitId ?? null, rev: row.rev ?? null,
    weight: row.payload?.user?.weight ?? null, height: row.payload?.user?.height ?? null,
    intake: (row.payload?.intake?.history || []).map(item => [item.ageMonths, item.height, item.weight]),
  })), patientId);
}

// Pomiar wpisany na Starcie, potem DocPro z menu powłoki. Zwraca ramki,
// identyfikatory i stan sejfu przed zapisem.
// - wariant 'natychmiast': wpis i kliknięcie DocPro w jednym zadaniu przeglądarki,
//   jak u lekarza, który otwiera DocPro, zanim kalkulator spożycia Startu
//   (opóźnienie 200 ms) przeliczy historię. Przed P-SPOZYCIE-SESJA sesja główna zostawała
//   wtedy z historią null (warunek błędu za każdym razem, 6 z 6). Od P-SPOZYCIE-SESJA powłoka
//   kończy obliczenie przed zapisem przy przejściu, więc ten wariant sprawdza całą drogę
//   lekarza, ale warunku błędu już nie wywołuje.
// - wariant 'odtworzenie': to samo w chwili, gdy Start liczy spożycie po odtworzeniu stanu
//   (bariera vildaBeginIntakeRestoreCalculation / vildaFinishIntakeRestoreCalculation, jak po
//   wczytaniu wizyty). Takiego obliczenia przejście nie kończy (P-SPOZYCIE-SESJA, granica).
//   Od P-SPOZYCIE-F5 sesja główna dostaje wtedy wiersze z tabeli. Warunek
//   P-DOCPRO-ZAPISZ-ZAMKNIJ (historia null) test ustawia więc sam: na czas zapisu przy
//   przejściu tabeli nie da się odczytać. Taką sesję mogła też zostawić wcześniejsza wersja.
// - wariant 'gotowosc': przepis ze zgłoszenia — czekanie na gotowość zapisu przed
//   przejściem. Wynik na `audyt` zależy od wyścigu z kalkulatorem (w pomiarach
//   padał od 0 z 3 do 8 z 8 przebiegów); test pilnuje, że poprawka go nie psuje.
export async function przygotujDocPro(page, { wariant = 'natychmiast' } = {}) {
  await tylkoLokalnie(page);
  const dialogi = [];
  page.on('dialog', dialog => { dialogi.push(dialog.message()); dialog.dismiss().catch(() => {}); });
  const pacjenci = {
    a: pacjentka(),
    b: fictionalPatient({ firstName: 'Beata', sex: 'F', age: 12, height: 150, weight: 41, note: NOTE_B }),
  };
  const { frame: start, ids } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true }, pacjenci);
  await openPatientOverview(start, ids.a);
  await openVisitAnalysis(start, 'new');
  const visitId = await start.evaluate(id => window.VildaHomeEncounter.state(id).visitId, ids.a);
  expect(visitId).toBeTruthy();
  const przed = await rekordyWizyt(start, ids.a);
  expect(przed.map(row => row.visitId)).not.toContain(visitId);
  const link = async () => (await visibleChromeMenu(page)).locator('a[href="docpro.html"]');
  if (wariant === 'natychmiast' || wariant === 'odtworzenie') {
    // Wpis i kliknięcie DocPro w jednym zadaniu przeglądarki.
    const target = await (await link()).elementHandle();
    const wSesji = await page.evaluate(([element, masa, wzrost, odtworzenie]) => {
      const pane = [...document.querySelectorAll('iframe.app-pane')].find(el => el.title === 'Start').contentWindow;
      const token = odtworzenie ? pane.vildaBeginIntakeRestoreCalculation() : null;
      for (const [id, value] of [['weight', masa], ['height', wzrost]]) {
        const field = pane.document.getElementById(id);
        field.value = value;
        field.dispatchEvent(new pane.Event('input', { bubbles: true }));
        field.dispatchEvent(new pane.Event('change', { bubbles: true }));
      }
      if (odtworzenie) pane.vildaFinishIntakeRestoreCalculation(token);
      const tabela = pane.VildaEstimatedIntake;
      if (odtworzenie) pane.VildaEstimatedIntake = null;
      element.click();
      pane.VildaEstimatedIntake = tabela;
      return pane.VildaPersistence.readMainSession()?.intake?.history ?? null;
    }, [target, MASA, WZROST, wariant === 'odtworzenie']);
    if (wariant === 'odtworzenie') expect(wSesji, 'warunek P-DOCPRO-ZAPISZ-ZAMKNIJ: sesja główna bez historii spożycia').toBeNull();
  } else {
    expect(wariant).toBe('gotowosc');
    for (const [selector, value] of [['#weight', MASA], ['#height', WZROST]]) {
      await start.locator(selector).fill(value);
      await start.locator(selector).dispatchEvent('change');
    }
    await start.waitForFunction(() => window.VildaDataImportExport.getSaveReadiness().ready &&
      window.VildaSaveStatusIndicator.getCurrentDecision().ready);
    await (await link()).click();
  }
  const docpro = await shellFrame(page, 'DocPro');
  await readyForPatient(docpro);
  const potwierdz = docpro.locator('#professionalConfirmBtn');
  if (await potwierdz.isVisible()) await potwierdz.click();
  await expect(docpro.locator('#weight')).toHaveValue(MASA);
  await expect(docpro.locator('#height')).toHaveValue(WZROST);
  await expect(docpro.locator('[data-docpro-clear-label]')).toHaveText('Zamknij kartę pacjenta');
  await expect.poll(() => docpro.evaluate(() => window.VildaSaveStatusIndicator.getCurrentDecision()))
    .toMatchObject({ ready: true, state: 'dirty' });
  return { start, docpro, ids, visitId, przed, dialogi };
}

export async function zapiszIZamknij(docpro) {
  await docpro.locator('#clearAllDataBtn').click();
  const okno = docpro.locator('.vug-backdrop .vug[role="dialog"]');
  await expect(okno).toBeVisible();
  await expect(okno).toHaveAttribute('aria-label', 'Zamknąć kartę pacjenta?');
  const zapisz = okno.locator('button.vug-primary');
  await expect(zapisz).toHaveText('Zapisz i zamknij');
  await zapisz.click();
}

// Każda ramka Start i DocPro (i sama powłoka) bez otwartej karty, bez natywnych
// okien (alert „Formularz zmienił się…” trafia do komunikatu porażki).
export async function kartaZamknieta(page, dialogi, timeout = 60_000) {
  await expect.poll(async () => ({
    ...await page.evaluate(() => {
      const frames = [...document.querySelectorAll('iframe.app-pane')].filter(el => ['Start', 'DocPro'].includes(el.title));
      return {
        shell: sessionStorage.getItem('vildaCurrentPatientId'),
        frames: frames.map(el => [el.title, el.contentWindow?.sessionStorage.getItem('vildaCurrentPatientId') ?? null]),
      };
    }),
    dialogi: [...dialogi],
  }), { timeout }).toEqual({ shell: null, frames: [['Start', null], ['DocPro', null]], dialogi: [] });
}

// Pełny scenariusz zgłoszenia z oczekiwanym wynikiem po poprawce.
export async function scenariuszZapiszIZamknij(page, opcje) {
  const { docpro, ids, visitId, przed, dialogi } = await przygotujDocPro(page, opcje);
  await zapiszIZamknij(docpro);
  await kartaZamknieta(page, dialogi);
  await expect(page.locator('iframe.app-pane[title="Start"]')).toBeVisible();
  expect(dialogi).toEqual([]);
  const start = await shellFrame(page);
  const po = await rekordyWizyt(start, ids.a);
  // Wcześniejsze rekordy nietknięte, jedna nowa wizyta z jedną rewizją.
  expect(po.filter(row => row.visitId !== visitId)).toEqual(przed);
  const nowe = po.filter(row => row.visitId === visitId);
  expect(nowe).toHaveLength(1);
  expect(nowe[0]).toMatchObject({ rev: 0, weight: Number(MASA), height: Number(WZROST) });
  // Historia spożycia z kalkulatora Startu zapisana z wizytą: pomiar zewnętrzny i bieżący.
  expect(nowe[0].intake).toContainEqual([POMIAR_ZEWNETRZNY.ageMonths, POMIAR_ZEWNETRZNY.height, POMIAR_ZEWNETRZNY.weight]);
  expect(nowe[0].intake.some(([, height, weight]) => height === Number(WZROST) && weight === Number(MASA))).toBe(true);
}
