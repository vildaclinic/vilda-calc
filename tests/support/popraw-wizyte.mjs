// „Edytuj wizytę” w drugim oknie: najnowsza wizyta zapisana w miejscu, z kontrolą wersji. Rekord ma nadal jeden zapis tej wizyty,
// więc brak pomiaru dowodzi usunięcia. Ponowny zapis tej samej wizyty (savePatient) tworzy osobny zapis i niczego nie dowodzi (P-BRAMA-USUNIETY).
export const poprawWizyte = zmien => async (v, patientId) => {
  const [row] = await v.getPatientVisits(patientId), payload = structuredClone(row.payload);
  delete payload._visitCorrection;
  zmien(payload.advanced.data.measurements, payload);
  await v.updateSnapshotPayload(patientId, row.snapshotId, payload, { expectedVisit: { patientId, snapshotId: row.snapshotId,
    visitId: row.visitId, revision: row.rev, contentDigest: await v.visitContentDigest(row.payload), isCurrent: () => true } });
};
