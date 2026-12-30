// „Edytuj wizytę” w drugim oknie: najnowsza wizyta zapisana w miejscu, z kontrolą wersji. To nadal ten sam zapis, więc gdy z niego
// otwarto formularz, brak pomiaru dowodzi usunięcia. Ponowny zapis tej samej wizyty (savePatient) tworzy osobny zapis i niczego nie dowodzi (P-BRAMA-USUNIETY).
export const poprawWizyte = zmien => async (v, patientId) => {
  const [row] = await v.getPatientVisits(patientId), payload = structuredClone(row.payload);
  delete payload._visitCorrection;
  zmien(payload.advanced.data.measurements, payload);
  await v.updateSnapshotPayload(patientId, row.snapshotId, payload, { expectedVisit: { patientId, snapshotId: row.snapshotId,
    visitId: row.visitId, revision: row.rev, contentDigest: await v.visitContentDigest(row.payload), isCurrent: () => true } });
};

// Nowa wizyta w Gabinecie i w DocPro mówi sejfowi, z którego zapisu otwarto formularz (`zrodloWizyty`). Tylko wtedy sejf orzeka usunięcie.
// Wywołanie przy otwarciu formularza; zwrócona funkcja wpisuje pacjenta do nowej wizyty i daje opcje zapisu.
export const otworzZrodlo = async (v, patientId) => {
  const row = await v.getLatestSnapshot(patientId), profileRevisionId = (await v.getPatient(patientId)).profile?.revisionId;
  const zrodloWizyty = { snapshotId: row.snapshotId, rev: row.rev, updatedAtISO: row.updatedAtISO || row.savedAtISO,
    contentDigest: await v.visitContentDigest(row.payload), versionId: await v.visitVersionId?.(row.payload), profileRevisionId };
  return payload => {
    payload.visit.patientId = patientId;
    return { firstVisit: { patientId, visitId: payload.visit.visitId, isCurrent: () => true }, zrodloWizyty };
  };
};
