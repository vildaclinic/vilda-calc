import { createFictionalVault, fictionalPatient } from './centile-live-fixture.mjs';

// P-PLANY-KAFEL: seven fictional open plans in every state the Gabinet tile shows.
// The browser runs in Europe/Warsaw (playwright.config.mjs), so days are counted
// there too, not in the test runner's zone (which differ around midnight).
export function civil(offset) {
  const [year, month, day] = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Warsaw' }).split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + offset)).toISOString().slice(0, 10);
}

function named(firstName, lastName, sex, age) {
  const record = fictionalPatient({ firstName, sex, age });
  record.name = record.advanced.name = record.advanced.data.name = `${lastName} ${firstName}`;
  record.user.lastName = lastName;
  return record;
}

// [patient, plan title, steps: [title, kind, state, day offset, done]]
const PLANS = [
  ['a', 'Fikcyjny guzek tarczycy', [['Fikcyjne USG tarczycy', 'Badanie', 'pending', -40, true],
    ['Fikcyjna biopsja tarczycy', 'Badanie', 'pending', -12], ['Fikcyjna konsultacja', 'Konsultacja', 'pending', 30]]],
  ['b', 'Fikcyjna kwalifikacja do GH', [['Fikcyjny test stymulacyjny', 'Badanie', 'pending', 0],
    ['Fikcyjny wiek kostny', 'Badanie', 'pending', 14]]],
  ['c', 'Fikcyjny plan leczenia otyłości', [['Fikcyjna konsultacja dietetyczna', 'Konsultacja', 'pending', -30, true]]],
  ['d', 'Fikcyjna diagnostyka celiakii', [['Fikcyjne przeciwciała', 'Badanie', 'pending', -30, true],
    ['Fikcyjny wynik biopsji jelita', 'Oczekujący wynik', 'waiting', 5]]],
  ['e', 'Fikcyjna kontrola niedoczynności', [['Fikcyjne TSH', 'Badanie', 'pending', -60, true],
    ['Fikcyjne TSH po zmianie dawki', 'Badanie', 'pending', -30, true], ['Fikcyjna kontrola w poradni', 'Kontrola', 'pending', 14],
    ['Fikcyjne TSH za 3 miesiące', 'Badanie', 'pending', 90]]],
  ['f', 'Fikcyjna obserwacja ciśnienia', [['Fikcyjne ABPM', 'Badanie', 'pending', 45]]],
  ['g', 'Fikcyjna kontrola po zabiegu', [['Fikcyjna kontrola rany', 'Kontrola', 'pending', -3]]],
];

export async function openGabinetWithPlans(page) {
  await page.route(url => url.hostname !== '127.0.0.1' && !['data:', 'blob:'].includes(url.protocol), route => route.abort());
  const { frame: start, ids } = await createFictionalVault(page, { shell: true, waitForAccountReadyBeforeReload: true }, {
    a: named('Amelia', 'Fikcyjna', 'F', 15), b: named('Bartosz', 'Testowy', 'M', 9), c: named('Celina', 'Przykładowa', 'F', 12),
    d: named('Dawid', 'Fikcyjny', 'M', 7), e: named('Ewa', 'Testowa', 'F', 14), f: named('Filip', 'Przykładowy', 'M', 16),
    g: named('Gabriela', 'Fikcyjna', 'F', 11),
  });
  const plans = PLANS.map(([patient, title, steps]) => [patient, title,
    steps.map(([name, kind, state, offset, done]) => [name, kind, state, civil(offset), Boolean(done)])]);
  await start.evaluate(async ({ ids, plans, doneOn }) => {
    const vault = window.VildaVault;
    let serial = 0;
    for (const [patient, title, steps] of plans) {
      const patientId = ids[patient];
      let saved = await vault.mutateCarePlan({ patientId, action: 'create', operationId: 'fikcyjny-plan-kafla-' + (++serial), title });
      const planId = saved.planId;
      for (const [name, kind, state, date, done] of steps) {
        saved = await vault.mutateCarePlan({ patientId, planId, baseRev: saved.plan.rev, operationId: 'fikcyjny-krok-kafla-' + (++serial),
          action: 'addStep', step: { title: name, kind, state, reminderDateISO: date } });
        if (!done) continue;
        const step = saved.plan.steps[saved.plan.steps.length - 1];
        saved = await vault.mutateCarePlan({ patientId, planId, baseRev: saved.plan.rev, operationId: 'fikcyjne-wykonanie-kafla-' + (++serial),
          action: 'complete', stepId: step.id, dateISO: doneOn, text: 'Fikcyjnie wykonano.' });
      }
    }
  }, { ids, plans, doneOn: civil(-30) });
  await start.locator('#vhomeGabinetStart [data-entry="office"]').click();
  const tile = start.locator('#vhomeGabinetStart .vgs-care');
  await tile.locator('.vgs-plan-item').first().waitFor({ timeout: 30_000 });
  return { start, ids, tile };
}

// The rows from the top of the tile: patient, badge, next step, progress ring.
export const EXPECTED_ROWS = [
  ['Przykładowa Celina', 'dziś', 'Dalsze postępowanie do ustalenia', '1/1'],
  ['Testowy Bartosz', 'dziś', 'Fikcyjny test stymulacyjny', '0/2'],
  ['Fikcyjna Gabriela', '3 dni po terminie', 'Fikcyjna kontrola rany', '0/1'],
  ['Fikcyjna Amelia', '12 dni po terminie', 'Fikcyjna biopsja tarczycy', '1/3'],
  ['Fikcyjny Dawid', 'Oczekuję na wynik', 'Fikcyjny wynik biopsji jelita', '1/2'],
  ['Testowa Ewa', null, 'Fikcyjna kontrola w poradni', '2/4'],
  ['Przykładowy Filip', null, 'Fikcyjne ABPM', '0/1'],
];
