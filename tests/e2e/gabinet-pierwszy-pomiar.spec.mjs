// Pierwszy wcześniejszy pomiar w ponownie otwartej wizycie. Wizyta bez wcześniejszych pomiarów wczytuje dwie puste historie
// i po jednym pustym wierszu w „Zaawansowanych obliczeniach wzrostowych” i „Szacowanym spożyciu energii”. Pierwszy pomiar
// zajmuje ten pusty wiersz, więc nie dostawał kopii w drugim miejscu; każdy następny („+ Dodaj pomiar”) dostawał.
import { expect, test } from '../support/test-czas.mjs';
import { createFictionalVault, fictionalPatient, readyForPatient } from '../support/centile-live-fixture.mjs';
import { openPatientOverview, openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { HEADER, encounter, measure, quiet } from '../support/gh-punkty-karta-r3.mjs';
import { CHWILA, analiza, edytujWizyte, oknoPomiarow, pomiaryW, zakoncz, zapisW, zastosuj } from '../support/gabinet-poprawka-historii.mjs';

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' }, chwila: CHWILA });
test.setTimeout(240_000);

const UID = expect.stringMatching(/\S/);

// Jedyna wizyta pacjenta, zapisana z aplikacji bez wcześniejszych pomiarów i otwarta ponownie przyciskiem „Edytuj wizytę”.
// luka — pomiar, który wcześniejsza wersja aplikacji zostawiła tylko we „Wzrastaniu”.
async function wizytaBezPomiarow(page, luka = null) {
  const { frame } = await createFictionalVault(page, { waitForAccountReadyBeforeReload: true });
  const zapis = fictionalPatient({ firstName: 'Pierwszy-Pomiar', age: 13, height: 160.4, weight: 47.6 });
  zapis.advanced.data.measurements = [];
  const id = await frame.evaluate(async dane => (await window.VildaVault.savePatient(dane, { dedup: false })).patientId, zapis);
  await openPatientOverview(frame, id);
  const [{ visitId }] = await frame.evaluate(async pid => (await window.VildaVault.getPatientVisits(pid)).map(row => ({ visitId: row.visitId })), id);
  await edytujWizyte(frame, id, visitId);
  await measure(frame, '160.6', '47.8');
  await quiet(frame, id);
  await zakoncz(frame, id);
  expect(await historie(frame, id)).toEqual({ wzrastanie: [], spozycie: true });
  if (luka) {
    await frame.evaluate(async ([patientId, pomiar]) => {
      const [row] = await window.VildaVault.getPatientVisits(patientId), payload = structuredClone(row.payload);
      payload.advanced.data.measurements.push(pomiar);
      await window.VildaVault.updateSnapshotPayload(patientId, row.snapshotId, payload,
        { expectedVisit: { patientId, snapshotId: row.snapshotId, visitId: row.visitId, revision: row.rev,
          contentDigest: await window.VildaVault.visitContentDigest(row.payload), isCurrent: () => true } });
    }, [id, luka]);
    // Karta pokazuje jeszcze wersję sprzed dopisania, a „Edytuj wizytę” otwiera tylko tę, którą widać.
    await page.reload();
    await readyForPatient(frame);
    await openPatientOverview(frame, id);
  }
  await edytujWizyte(frame, id, visitId);
  return { frame, id, visitId };
}
// F5 w otwartej wizycie i powrót do niej.
async function odswiez(page, frame, id) {
  await page.reload({ waitUntil: 'load' });
  await readyForPatient(frame);
  const wroc = frame.getByRole('button', { name: 'Wróć do wizyty', exact: true });
  // Ukryty nagłówek wizyty jest na stronie także przy „Wróć do wizyty”.
  await expect(wroc.or(frame.locator(HEADER)).filter({ visible: true })).toBeVisible();
  if (await wroc.isVisible()) await wroc.click();
  await quiet(frame, id);
}
const historie = (frame, id) => frame.evaluate(async pid => {
  const [{ payload }] = await window.VildaVault.getPatientVisits(pid);
  return { wzrastanie: payload.advanced.data.measurements, spozycie: Array.isArray(payload.intake.history) };
}, id);

async function dodaj(dialog, wartosci) {
  await dialog.getByRole('button', { name: '+ Dodaj pomiar', exact: true }).click();
  const nowy = dialog.locator('[data-growth-row^="new-"]').last();
  for (const [i, wartosc] of wartosci.entries()) await nowy.locator(`[data-growth-history-field="${i}"]`).fill(wartosc);
}

async function spozycie(frame) {
  await analiza(frame);
  const tools = frame.locator('#vhomeOtherToolsToggle');
  if (await tools.getAttribute('aria-expanded') === 'false') await tools.click();
  await frame.locator('[data-home-tool="intake"]').click();
  const dialog = frame.locator('#vhomeToolDialog');
  return { dialog, wiersze: dialog.frameLocator('iframe[data-home-tool-draft]').getByRole('group', { name: 'Pomiar historyczny', exact: true }) };
}

test('pierwszy pomiar z okna Gabinetu trafia też do „Spożycia”, tak jak następny; oba zostają w zapisie wizyty', async ({ page }) => {
  const { frame, id, visitId } = await wizytaBezPomiarow(page);
  let dialog = await oknoPomiarow(frame);
  await dodaj(dialog, ['10', '0', '141', '33']);
  await zastosuj(frame, dialog);
  const pierwszy = [{ h: 141, w: 33, uid: UID, gh: '' }];
  await expect.poll(() => pomiaryW(frame, 120)).toMatchObject({ wzrastanie: pierwszy, spozycie: pierwszy, kalkulator: pierwszy });
  const { wzrastanie: [dodany], spozycie: [kopia] } = await pomiaryW(frame, 120);
  expect(kopia.uid).toBe(dodany.uid);
  dialog = await oknoPomiarow(frame);
  await dodaj(dialog, ['11', '0', '147', '37']);
  await zastosuj(frame, dialog);
  const nastepny = [{ h: 147, w: 37, uid: UID, gh: '' }];
  await expect.poll(() => pomiaryW(frame, 132)).toMatchObject({ wzrastanie: nastepny, spozycie: nastepny, kalkulator: nastepny });
  await zakoncz(frame, id);
  expect(await zapisW(frame, id, visitId, 120)).toEqual({ wzrastanie: pierwszy, spozycie: pierwszy });
  expect(await zapisW(frame, id, visitId, 132)).toEqual({ wzrastanie: nastepny, spozycie: nastepny });
});

test('po F5 pierwszy pomiar wpisany w „Szacowanym spożyciu energii” trafia też do „Wzrastania”, a poprawka obejmuje oba', async ({ page }) => {
  const { frame, id, visitId } = await wizytaBezPomiarow(page);
  await odswiez(page, frame, id);
  let okno = await spozycie(frame);
  await expect(okno.wiersze).toHaveCount(1);
  for (const [i, wartosc] of ['10', '0', '141', '33'].entries()) await okno.wiersze.locator('input').nth(i).fill(wartosc);
  await zastosuj(frame, okno.dialog);
  const pomiar = [{ h: 141, w: 33, uid: UID, gh: '' }];
  await expect.poll(() => pomiaryW(frame, 120)).toMatchObject({ wzrastanie: pomiar, spozycie: pomiar, kalkulator: pomiar });
  okno = await spozycie(frame);
  await okno.wiersze.locator('input.intake-wt').fill('34');
  await zastosuj(frame, okno.dialog);
  const poprawiony = [{ h: 141, w: 34, uid: UID, gh: '' }];
  await expect.poll(() => pomiaryW(frame, 120)).toMatchObject({ wzrastanie: poprawiony, spozycie: poprawiony, kalkulator: poprawiony });
  await zakoncz(frame, id);
  expect(await zapisW(frame, id, visitId, 120)).toEqual({ wzrastanie: poprawiony, spozycie: poprawiony });
});

test('uzupełnienie luki: pomiar zapisany tylko we „Wzrastaniu”, wpisany w „Spożyciu”, jest w obu miejscach raz', async ({ page }) => {
  const { frame, id, visitId } = await wizytaBezPomiarow(page, { ageYears: 10, ageMonths: 120, height: 141, weight: 33 });
  const pomiar = [{ h: 141, w: 33 }];
  await expect.poll(() => pomiaryW(frame, 120)).toMatchObject({ wzrastanie: pomiar, spozycie: [] });
  const okno = await spozycie(frame);
  await expect(okno.wiersze).toHaveCount(1);
  for (const [i, wartosc] of ['10', '0', '141', '33'].entries()) await okno.wiersze.locator('input').nth(i).fill(wartosc);
  await zastosuj(frame, okno.dialog);
  await expect.poll(() => pomiaryW(frame, 120)).toMatchObject({ wzrastanie: pomiar, spozycie: pomiar, kalkulator: pomiar });
  await zakoncz(frame, id);
  expect(await zapisW(frame, id, visitId, 120)).toMatchObject({ wzrastanie: pomiar, spozycie: pomiar });
});

// Pacjent, którego jedyna wizyta jest w koszu: nowa wizyta nie ma wizyty źródłowej. Zmiana masy ciała czyściła wtedy
// „Spożycie”, więc pomiar był tylko we „Wzrastaniu”, a po F5 para bez drugiej połowy blokowała „Zakończ wizytę”.
test('jedyna wizyta w koszu: po F5 pierwszy pomiar zostaje w obu miejscach mimo zmiany masy ciała, a nowa wizyta się zapisuje', async ({ page }) => {
  const { frame, id } = await wizytaBezPomiarow(page);
  const header = frame.locator(HEADER);
  await header.getByRole('button', { name: 'Opcje', exact: true }).click();
  await header.getByText('Przenieś wizytę do kosza', { exact: true }).click();
  await frame.getByRole('dialog', { name: 'Przenieść wizytę do kosza?' }).getByRole('button', { name: 'Przenieś do kosza', exact: true }).click();
  await expect.poll(() => frame.evaluate(async pid => (await window.VildaVault.getPatientVisits(pid)).length, id)).toBe(0);
  await openVisitAnalysis(frame, 'new');
  await measure(frame, '160.4', '47.6');
  await quiet(frame, id);
  const { mode, visitId, sourceSnapshotId } = await encounter(frame, id);
  expect({ mode, sourceSnapshotId }).toEqual({ mode: 'new', sourceSnapshotId: null });
  await odswiez(page, frame, id);
  const dialog = await oknoPomiarow(frame);
  await dodaj(dialog, ['10', '0', '141', '33']);
  await zastosuj(frame, dialog);
  const pomiar = [{ h: 141, w: 33, uid: UID, gh: '' }];
  await expect.poll(() => pomiaryW(frame, 120)).toMatchObject({ wzrastanie: pomiar, spozycie: pomiar, kalkulator: pomiar });
  await measure(frame, '160.4', '48');
  await quiet(frame, id);
  await expect.poll(() => pomiaryW(frame, 120)).toMatchObject({ wzrastanie: pomiar, spozycie: pomiar, kalkulator: pomiar });
  await zakoncz(frame, id);
  expect(await zapisW(frame, id, visitId, 120)).toEqual({ wzrastanie: pomiar, spozycie: pomiar });
});
