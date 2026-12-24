// P-SPOZYCIE-OKNO: pomiar wpisany w oknie „Szacowane spożycie energii” i zatwierdzony przyciskiem „Zastosuj dane”
// zostaje w formularzu i w zapisanej wizycie. U nowego pacjenta tabela spożycia jest jeszcze pusta, więc pierwsze
// dodanie najpierw ją wypełnia. Dane wyłącznie fikcyjne.
import { expect, test } from '@playwright/test';
import { createFictionalAccount } from '../support/centile-live-fixture.mjs';
import { openAnonymousForm } from '../support/gabinet-visit-navigation.mjs';

test.use({ serviceWorkers: 'block', reducedMotion: 'reduce', actionTimeout: 15_000 });
test.setTimeout(180_000);

const L10 = ['10', '0', '141', '33'], L11 = ['11', '0', '147', '36'], L12 = ['12', '0', '153', '40'];
const POLA = ['Wiek · lata', 'Wiek · miesiące', 'Wzrost · cm', 'Masa · kg'];
const przycisk = (gdzie, name) => gdzie.getByRole('button', { name, exact: true });

// „Szybka ścieżka” w kolejności pól na ekranie: masa przed wzrostem. Karta spożycia zostaje zwinięta, a jej tabela pusta.
async function nowyPacjent(page, opcje) {
  await page.route(url => url.hostname !== '127.0.0.1' && !['data:', 'blob:'].includes(url.protocol), route => route.abort());
  const frame = await createFictionalAccount(page, { waitForAccountReadyBeforeReload: true, ...opcje });
  await openAnonymousForm(frame);
  for (const [id, wartosc] of Object.entries({ firstName: 'Kontrolny', lastName: 'Fikcyjny', age: '13', ageMonths: '0', weight: '46', height: '158' })) {
    await frame.locator('#' + id).fill(wartosc);
  }
  await frame.locator('#sex').selectOption('M');
  await frame.locator('#height').blur();
  await frame.waitForFunction(() => window.VildaDataImportExport.getSaveReadiness().ready);
  return frame;
}
async function wzrastanie(frame, pomiar) {
  await frame.locator('[data-growth-open="data"]').click();
  const okno = frame.getByRole('dialog', { name: 'Zaawansowane obliczenia wzrostowe', exact: true });
  await przycisk(okno, '+ Dodaj pomiar').click();
  for (const [i, wartosc] of pomiar.entries()) await okno.locator(`[data-growth-row^="new-"] [data-growth-history-field="${i}"]`).fill(wartosc);
  await przycisk(okno, 'Zastosuj dane').click();
  await expect(okno).toBeHidden();
}
async function spozycie(frame) {
  const wiecej = frame.locator('#vhomeOtherToolsToggle');
  if (await wiecej.getAttribute('aria-expanded') === 'false') await wiecej.click();
  await frame.locator('[data-home-tool="intake"]').click();
  const okno = frame.locator('#vhomeToolDialog'), tresc = okno.frameLocator('iframe[data-home-tool-draft]');
  await expect(okno).toBeVisible();
  const wiersze = tresc.getByRole('group', { name: 'Pomiar historyczny', exact: true });
  return { okno, wiersze,
    async dodaj(...pomiary) {
      for (const pomiar of pomiary) {
        await przycisk(tresc, 'Dodaj pomiar').click();
        for (const [i, pole] of POLA.entries()) await wiersze.last().getByLabel(pole, { exact: true }).fill(pomiar[i]);
      }
    },
    async zastosuj() {
      await przycisk(okno, 'Zastosuj dane').click();
      await expect(okno).toBeHidden();
    },
    /** Pomiary, które okno pokazuje; pusty wiersz do wpisania nie jest pomiarem. */
    widoczne: () => wiersze.evaluateAll(lista => lista.map(w => [...w.querySelectorAll('input')].map(pole => pole.value).join('/'))
      .filter(tekst => tekst !== '///').sort()) };
}
async function zapisanaWizyta(frame) {
  await frame.waitForFunction(() => window.VildaDataImportExport.getSaveReadiness().ready);
  await przycisk(frame.locator('#vhomeGabinetAnalysis'), 'Zapisz pacjenta').click();
  await expect(frame.locator('[data-rapid-receipt]')).toBeVisible({ timeout: 30_000 });
  return frame.evaluate(async () => {
    const [{ patientId }] = await window.VildaVault.listPatients(), [{ payload }] = await window.VildaVault.getPatientVisits(patientId);
    const opis = lista => (lista || []).map(p => ({ m: p.ageMonths, h: p.height, w: p.weight, uid: p.uid || null }));
    return { wzrastanie: opis(payload.advanced?.data?.measurements).sort((a, b) => a.m - b.m), spozycie: opis(payload.intake?.history), kcal: payload.intake?.estKcalPerDay ?? null };
  });
}
const zapis = ([lata, mies, h, w]) => ({ m: lata * 12 + Number(mies), h: Number(h), w: Number(w), uid: expect.stringMatching(/\S/) });
const BIEZACY = { m: 156, h: 158, w: 46, uid: null };

test('nowy pacjent: pierwszy pomiar dodany w „Szacowanym spożyciu energii” zostaje w oknie, we „Wzrastaniu” i w wizycie', async ({ page }) => {
  const komunikaty = [];
  page.on('dialog', okno => { komunikaty.push(okno.message()); okno.accept(); });
  const frame = await nowyPacjent(page);
  let okno = await spozycie(frame);
  expect(await okno.widoczne()).toEqual([]);
  await okno.dodaj(L11);
  await okno.zastosuj();
  await expect(frame.locator('[data-home-tool="intake"]')).toContainText('Historia · 1 wcześniejszy pomiar');
  okno = await spozycie(frame);
  expect(await okno.widoczne()).toEqual([L11.join('/')]);
  await przycisk(okno.okno, 'Anuluj').click();
  const wizyta = await zapisanaWizyta(frame);
  expect(wizyta).toEqual({ wzrastanie: [zapis(L11)], spozycie: [zapis(L11), BIEZACY], kcal: expect.any(Number) });
  expect(wizyta.spozycie[0].uid).toBe(wizyta.wzrastanie[0].uid);
  expect(komunikaty).toEqual([]);
});

test('jeden pomiar we „Wzrastaniu” i trzy dodane, w tym ten sam: każdy zostaje raz; niepełne zastosowanie zmian ma komunikat', async ({ page }) => {
  const komunikaty = [];
  page.on('dialog', okno => { komunikaty.push(okno.message()); okno.accept(); });
  const frame = await nowyPacjent(page);
  await wzrastanie(frame, L10);
  let okno = await spozycie(frame);
  await okno.dodaj(L11, L10, L12);
  await okno.zastosuj();
  okno = await spozycie(frame);
  expect(await okno.widoczne()).toEqual([L10, L11, L12].map(p => p.join('/')));
  expect(komunikaty).toEqual([]);

  // Tabela odmawia usunięcia, a poprawka z tego samego zatwierdzenia jest już w formularzu. Okno nie zamyka się wtedy bez słowa.
  await frame.evaluate(() => {
    const usun = window.vildaHandleIntakeHistoryRowRemove;
    window.vildaHandleIntakeHistoryRowRemove = () => { window.vildaHandleIntakeHistoryRowRemove = usun; return false; };
  });
  const wiersz = lata => okno.wiersze.evaluateAll((lista, wiek) => lista.findIndex(w => w.querySelector('.intake-ageY').value === wiek), lata);
  await okno.wiersze.nth(await wiersz('12')).getByLabel('Masa · kg', { exact: true }).fill('41');
  await przycisk(okno.wiersze.nth(await wiersz('11')), 'Usuń pomiar').click();
  await okno.zastosuj();
  expect(komunikaty).toEqual(['Nie udało się zastosować wszystkich zmian. Otwórz to okno ponownie i sprawdź wpisane dane.']);
  const poprawiony = ['12', '0', '153', '41'];
  okno = await spozycie(frame);
  expect(await okno.widoczne()).toEqual([L10, L11, poprawiony].map(p => p.join('/')));
  await przycisk(okno.okno, 'Anuluj').click();
  const { wzrastanie: historia, spozycie: wSpozyciu } = await zapisanaWizyta(frame);
  expect(historia).toEqual([L10, L11, poprawiony].map(zapis));
  expect(wSpozyciu).toEqual([...historia, BIEZACY]);
});
