/* Read-only visit selection. The vault supplies one current revision per visit,
 * already ordered by clinical day with a deterministic same-day order. */
(function (w) {
  'use strict';
  if (w.__VILDA_HOME_GABINET_PREVIEW__ !== true) return;

  function day(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(value)) return null;
    const midnight = value + 'T00:00:00.000Z';
    const time = Date.parse(midnight);
    return Number.isFinite(time) && new Date(time).toISOString() === midnight ? value : null;
  }

  function confirmedVisitDate(row) {
    return row?.origin === 'explicit' ? day(row.clinicalDateISO) : null;
  }

  function savedTimestamp(row) {
    const stamp = row?.savedAtISO;
    const parts = typeof stamp === 'string' && /^(\d{4}-\d\d-\d\d)T\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/i.exec(stamp);
    if (!parts || !day(parts[1])) return null;
    const time = Date.parse(stamp);
    return Number.isFinite(time) ? time : null;
  }

  function clinicalDate(row) {
    // A recorded measurement day can order a legacy record without confirming
    // when the consultation itself took place.
    return row?.dateSource === 'measuredAt' ? day(row.clinicalDateISO) : confirmedVisitDate(row);
  }

  function measurementDate(row) {
    if (!row || !w.VildaHomeComparisonClinical.hasMeasurements(row)) return null;
    return day(row.payload?.user?.measuredAtISO) || (row.dateSource === 'measuredAt' ? clinicalDate(row) : null);
  }

  function belongs(row, patientId) {
    const visit = row?.payload?.visit;
    return !!patientId && row?.patientId === patientId && !!row.visitId && !!row.snapshotId &&
      visit?.patientId === patientId && visit.visitId === row.visitId;
  }

  function latest(patientId, rows) {
    const own = rows.filter(row => belongs(row, patientId));
    // For an entirely undated legacy chart keep its existing read path. Its
    // technical timestamp is never presented as a confirmed consultation date.
    return own.find(row => clinicalDate(row)) || own[0] || null;
  }

  function select(patientId, rows, encounter, currentPayload, earlierVisitId = null, manualVisit = null) {
    const empty = {current: null, previous: null, reference: null, earlierMeasured: null,
      elapsedDays: null, hasCurrentMeasurements: false, hasReferenceMeasurements: false,
      undatedCount: 0, undatedMeasuredCount: 0, manualCandidates: [], manualReference: null};
    if (!patientId || !Array.isArray(rows) || !encounter?.visitId) return empty;
    const seen = new Set();
    const own = rows.filter(row => {
      if (!belongs(row, patientId) || seen.has(row.visitId) || row.deletedAtISO ||
          row.payload._visitTrashGroup || row.payload._visitPatientIdentityOnly === true) return false;
      seen.add(row.visitId);
      return true;
    });
    const index = own.findIndex(row => row.visitId === encounter.visitId);
    const saved = own[index] || null;
    const exact = saved && saved.snapshotId === encounter.snapshotId && saved.rev === encounter.revision;
    let current;
    if (encounter.mode === 'browse') {
      if (!exact) return empty;
      current = saved;
    } else {
      if (encounter.mode !== 'edit' && encounter.mode !== 'new' ||
          (saved || encounter.snapshotId || encounter.mode === 'edit') && !exact) return empty;
      const visit = currentPayload?.visit;
      if (!visit || visit.patientId !== patientId || visit.visitId !== encounter.visitId) return empty;
      const payload = currentPayload.clinical ? currentPayload : {...currentPayload,
        clinical: {downSyndrome: encounter.sourceDownSyndrome === true}};
      if (!currentPayload.clinical && encounter.sourceDiagnosisCode) {
        w.VildaDsSource?.applyDiagnosisToVisit?.(payload, encounter.sourceDiagnosisCode);
      }
      current = {...saved, ...visit, clinicalDateISO: encounter.date, payload};
    }
    const clinical = w.VildaHomeComparisonClinical;
    const hasCurrentMeasurements = clinical.hasMeasurements(current);
    const currentDay = clinicalDate(current);
    // A provisional new visit may already have been recorded by a reminder.
    // In that case keep its position and exclude its own saved version.
    const earlier = currentDay ? own.slice(index + 1).filter(row => {
      const date = clinicalDate(row);
      return row.visitId !== current.visitId && date && date <= currentDay;
    }) : [];
    const previous = earlier[0] || null;
    const comparable = other => hasCurrentMeasurements ? clinical.sharesMeasurements(current, other) : clinical.hasMeasurements(other);
    const earlierMeasured = previous && !comparable(previous) ? earlier.slice(1).find(comparable) || null : null;
    // An uncertain date on either side gives no chronological ordering. Look
    // across all other visits, including those with a later technical save.
    const others = own.filter(row => row.visitId !== current.visitId);
    const undated = others.filter(row => !clinicalDate(row));
    const undatedMeasured = undated.filter(clinical.hasMeasurements);
    const manualCandidates = !hasCurrentMeasurements ? [] :
      currentDay ? undatedMeasured : others.filter(clinical.hasMeasurements);
    const manualReference = manualVisit && manualCandidates.find(row =>
      row.visitId === manualVisit.visitId && row.snapshotId === manualVisit.snapshotId &&
      Number.isSafeInteger(row.rev) && row.rev >= 0 && row.rev === manualVisit.rev) || null;
    const datedReference = earlierMeasured && earlierVisitId === earlierMeasured.visitId ? earlierMeasured : previous;
    const reference = manualReference || datedReference;
    const visitDay = confirmedVisitDate(current);
    const previousDay = manualReference ? null : confirmedVisitDate(datedReference);
    const elapsedDays = visitDay && previousDay ? (Date.parse(visitDay) - Date.parse(previousDay)) / 86400000 : null;
    return {current, previous, reference, earlierMeasured, elapsedDays, hasCurrentMeasurements,
      hasReferenceMeasurements: !!reference && clinical.hasMeasurements(reference),
      undatedCount: undated.length, undatedMeasuredCount: undatedMeasured.length, manualCandidates, manualReference};
  }

  w.VildaHomeVisitComparisonModel = Object.freeze({confirmedVisitDate, clinicalDate, measurementDate, savedTimestamp, latest, select});
})(window);
