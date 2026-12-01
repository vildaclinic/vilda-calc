import { fictionalPatient } from './centile-live-fixture.mjs';

// Wywołuj na ekranie startowym odblokowanego, pustego sejfu testowego.
// Każdy zapis przechodzi przez te same publiczne API i szyfrowanie co w aplikacji.
export async function seedGabinetPerformanceData(frame) {
  const patients = Array.from({ length: 900 }, (_, index) =>
    fictionalPatient({ firstName: 'Pomiar ' + String(index + 1).padStart(3, '0') }));

  return frame.evaluate(async records => {
    const vault = window.VildaVault;
    if (!vault?.isUnlocked() || (await vault.listPatients({ strict: true })).length) {
      throw new Error('Dane pomiarowe Gabinetu wymagają odblokowanego, pustego sejfu testowego.');
    }

    const today = new Date();
    function daysAgo(offset) {
      const date = new Date(today);
      date.setDate(date.getDate() - offset);
      return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'),
        String(date.getDate()).padStart(2, '0')].join('-');
    }

    const day = daysAgo(0);
    // Najnowsze daty należą do kart z różnych miejsc kartoteki. Kolejność zapisu
    // ani kolejność alfabetyczna nie wystarczy do odtworzenia oczekiwanej trójki.
    const rankedNumbers = [419, 18, 673, 114];
    const expectedRecents = [];
    let promotionCandidate;
    let snapshotCount = 0, appointmentCount = 0, carePlanCount = 0;

    for (const [index, patient] of records.entries()) {
      const number = index + 1;
      const rank = rankedNumbers.indexOf(number);
      const lastVisitDaysAgo = rank < 0 ? 7 + number % 30 : rank + 1;
      let patientId;
      for (const offset of [60, 30, 0]) {
        const clinicalDateISO = daysAgo(lastVisitDaysAgo + offset);
        const saved = await vault.savePatient({
          ...patient,
          user: { ...patient.user, measuredAtISO: clinicalDateISO },
          visit: {
            version: 1, visitId: crypto.randomUUID(), patientId: patientId ?? null,
            clinicalDateISO, createdAtISO: clinicalDateISO + 'T12:00:00.000Z', origin: 'explicit',
          },
        }, { dedup: false, ...(patientId ? { patientId } : {}) });
        if (!saved?.snapshotId || !saved.patientId || (patientId && saved.patientId !== patientId)) {
          throw new Error('Nie udało się zapisać fikcyjnej wizyty dla karty ' + number);
        }
        patientId = saved.patientId;
        snapshotCount++;
      }

      if (rank >= 0 && rank < 3) {
        expectedRecents[rank] = { patientId, name: patient.name, date: daysAgo(lastVisitDaysAgo) };
      } else if (rank === 3) {
        promotionCandidate = {
          patientId, name: patient.name, firstName: patient.user.firstName, lastName: patient.user.lastName,
        };
      }
      if (number <= 30) {
        const note = await vault.savePatientNote({
          patientId, category: 'followup', title: 'Fikcyjna kontrola ' + number, dueDateISO: day,
        });
        if (!note?.id) throw new Error('Nie udało się zapisać fikcyjnej kontroli dla karty ' + number);
        appointmentCount++;
      }
      if (number <= 10) {
        const plan = await vault.mutateCarePlan({
          patientId, operationId: 'fikcyjny-pomiar-gabinetu-plan-' + number, action: 'create',
          title: 'Fikcyjny plan ' + number, goal: 'Fikcyjny cel kontroli',
        });
        if (!plan.saved) throw new Error('Nie udało się zapisać fikcyjnego planu dla karty ' + number);
        carePlanCount++;
      }
    }
    return { day, patientCount: records.length, snapshotCount, appointmentCount, carePlanCount,
      expectedRecents, promotionCandidate };
  }, patients);
}
