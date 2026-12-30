import { prepareFictionalPlan } from '../support/fictional-pro-fixture.mjs';
import { expect, test } from '../support/test-czas.mjs';
import { czekajNaPlanKonta } from '../support/sesja-czekanie.mjs';

test.beforeEach(prepareFictionalPlan);

// P-PRZYPOMNIENIA-B22: approved filters replace category folding.
// Preserve checks for note counts, category labels, dates, reload and sync data.
// Only fictional test records; native vault and event/render paths.

const HASLO = 'E2e#Zwijanie!2026rem';

/** Zakłada użytkownika sejfu, zasiewa wpisy na dziś i pokazuje kartę. */
async function otworz(page, wpisy) {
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
  await page.evaluate(async (lista) => {
    const V = window.VildaVault;
    const p = (n) => String(n).padStart(2, '0');
    // Datę liczy PRZEGLĄDARKA — kontener testowy chodzi w UTC i policzyłby inną dobę.
    const d = new Date();
    void d;
    for (const w of lista) {
      const pac = await V.savePatient({ name: w.name });
      await V.savePatientNote({
        patientId: pac.id || pac.patientId,
        title: w.title,
        body: '',
        category: w.category,
        dueDateISO: (()=>{const day=new Date();day.setDate(day.getDate()+(w.offset||0));return `${day.getFullYear()}-${p(day.getMonth()+1)}-${p(day.getDate())}`;})(),
        dueTime: null,
      });
    }
  }, wpisy);
  await pokazKarte(page);
}

/** Przeładowanie strony z gotowymi danymi + otwarcie bramki PRO. */
async function pokazKarte(page) {
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => window.VildaVault && window.VildaVault.isUnlocked());
  await page.evaluate(() => {
    window.useFictionalPlan(window.VildaProAccess);
    window.VildaProAccess.setPlan('pro', '2099-12-31T23:59:59.000Z');
  });
  const bell = page.locator('#vildaRemindersBtn');
  await expect(bell).toHaveAttribute('data-count', '4');
  await bell.click();
  await expect(card(page)).toBeVisible();
}

const DATA = [
  {name:'Fikcyjna Ewa',title:'Zaległa procedura',category:'procedura',offset:-2},
  {name:'Fikcyjny Filip',title:'Zaległa kontrola',category:'followup',offset:-1},
  {name:'Fikcyjna Gabriela',title:'Wynik oczekiwany dziś',category:'wynik-badania',offset:0},
  {name:'Fikcyjny Hubert',title:'Kontrola dzisiaj',category:'followup',offset:0},
  {name:'Fikcyjna Irena',title:'Przyszła kontrola',category:'followup',offset:7},
];
const card = page => page.locator('dialog.vb22-modal');
test('A7 filtry i dzwonek obejmują sprawy do dziś; przyszłe przypomnienie pozostaje zapisane',async({page})=>{
 await otworz(page,DATA);await expect(card(page).locator('.vb22-row:not(.vgs-row)')).toHaveCount(4);
 await expect(card(page)).not.toContainText('Przyszła kontrola');
 expect(await page.evaluate(async()=>{const records=await window.VildaVault.listPatients();for(const record of records){const notes=await window.VildaVault.listPatientNotesForPatient(record.patientId);if(notes.some(note=>note.title==='Przyszła kontrola'))return true;}return false;})).toBe(true);
 await expect(page.locator('#vildaRemindersBtn')).toHaveAttribute('data-count','4');
 await card(page).locator('[data-filter=today]').click();await expect(card(page).locator('.vb22-row:not(.vgs-row)')).toHaveCount(2);
 await expect(card(page)).not.toContainText('Przyszła kontrola');await pokazKarte(page);
 await expect(card(page).locator('.vb22-row:not(.vgs-row)')).toHaveCount(4);await expect(card(page).locator('.vb22-count')).toHaveText(['4','2','2','1']);
 await expect(page.locator('#vildaRemindersBtn')).toHaveAttribute('data-count','4');
});

test('A7 wyszukiwanie pacjenta aktualizuje licznik i nie miesza szczegółów innej osoby',async({page})=>{
 await otworz(page,DATA);const dialog=card(page);
 await dialog.getByRole('searchbox',{name:'Szukaj pacjenta lub sprawy'}).fill('Gabriela');await expect(dialog.locator('.vb22-row:not(.vgs-row)')).toHaveCount(1);
 await expect(dialog.locator('.vb22-count')).toHaveText(['1','0','1','1']);await expect(dialog.locator('.vb22-detail-title')).toHaveText('Wynik oczekiwany dziś');
 await expect(dialog.locator('.vb22-detail')).toContainText('Fikcyjna Gabriela');await expect(dialog.locator('.vb22-detail')).not.toContainText('Filip');
 await dialog.getByRole('searchbox').fill('nieistniejący fikcyjny pacjent');await expect(dialog.locator('.vb22-row:not(.vgs-row)')).toHaveCount(0);
 await expect(dialog.locator('.vb22-count')).toHaveText(['0','0','0','0']);await expect(dialog.locator('.vb22-detail')).toContainText('Wybierz sprawę');
});

