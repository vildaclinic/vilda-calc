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

  // A historical observation can be part of the very same visit as today's
  // measurement. Only a reference projected by this selection for this exact
  // current record may bypass the ordinary two-distinct-visits rule.
  const selectedReferences = new WeakMap();
  function selectedMeasurement(reference, current) {
    const selection = selectedReferences.get(reference);
    return current && selection?.current === current ? selection : null;
  }

  function measurementUid(row) {
    const uid = row.payload.user?.measurementUid;
    if (typeof uid === 'string' && uid.trim()) return uid;
    return row.payload.visit ? 'm-visit-' + row.visitId : null;
  }

  function visitMeasurement(row) {
    const user = row.payload.user || {};
    const dateISO = measurementDate(row);
    const ageMonths = w.VildaHomeVisitProjection?.project({...row, clinicalDateISO: dateISO}).ageMonths ?? null;
    return {uid: measurementUid(row), dateISO, ageMonths, ...w.VildaHomeComparisonClinical.dimensions(user)};
  }

  // P-WIEK-PO-ZMIANIE-DATY: a visit saved with another date of birth keeps its age, while its copy in the open
  // history has the age for the current date. Only that exact age on the measured day explains the difference.
  function sameUnderOtherBirthDate(peer, point, dobISO) {
    const saved = peer.row.payload.user?.dobISO || null;
    if (peer.source !== 'visit' || !dobISO || saved === dobISO || !point.dateISO || point.dateISO !== peer.dateISO ||
        point.height !== peer.height || point.weight !== peer.weight) return false;
    const [year, month, date] = point.dateISO.split('-').map(Number);
    return w.VildaDobAge?.ageFromDobISO?.(dobISO, new Date(year, month - 1, date))?.totalMonths === point.ageMonths;
  }

  function historicalReference(current, point) {
    const {user, clinical, zscore} = current.payload;
    const age = point.ageMonths;
    // Whitelist the actual dimensions of this observation. In particular
    // today's waist, hips or weight must not leak into a historical BMI/WHR.
    const measured = {sex: user.sex, dobISO: user.dobISO, measuredAtISO: point.dateISO,
      measurementUid: point.uid, height: point.height, weight: point.weight,
      age: age == null ? null : Math.floor(age / 12), ageMonths: age == null ? null : age % 12};
    return {patientId: current.patientId, visitId: current.visitId, snapshotId: current.snapshotId, rev: current.rev,
      payload: {user: measured, clinical, zscore}};
  }

  function withdrawn(record) {
    return !!(record?.deletedAtISO || record?.invalidatedAtISO || record?.voidedAtISO);
  }

  function measurementChoices(current, earlier, previous, unavailable) {
    const clinical = w.VildaHomeComparisonClinical;
    const compare = w.VildaTempoWzrastania?.porownaj;
    const end = visitMeasurement(current);
    const limit = end.dateISO || clinicalDate(current);
    const measurements = [];
    const identified = new Map(), conflicts = new Set(), candidates = [];
    // A projected historical row uses the current visit for clinical context.
    // Keep the actual source revisions in the selection key as well, even if
    // the same snapshot was corrected and the archived values did not change.
    const sourceRevisions = new Map();
    function bindSource(item, origin) {
      if (!origin) return;
      if (!sourceRevisions.has(item)) sourceRevisions.set(item, []);
      sourceRevisions.get(item).push([origin.visitId, origin.snapshotId, origin.rev]);
    }
    function add(row, point, source, index, origin) {
      if (point.uid && (point.uid === end.uid || source === 'history' && unavailable.has(point.uid))) return;
      const peer = identified.get(point.uid);
      if (peer) {
        // A corrected visit is authoritative for the dimensions still present.
        // Never reconstruct a removed height, weight or BMI from an older mirror.
        if (source === 'history' && peer.source === 'visit' &&
            (point.height != null && peer.height == null || point.weight != null && peer.weight == null)) return;
        // A copy in history may add a measured day, while the actual visit
        // can also carry waist and hip. Only a shared UID can link the two.
        const keys = ['ageMonths', 'height', 'weight', 'waist', 'hip', 'dateISO'];
        const otherAge = source === 'history' && sameUnderOtherBirthDate(peer, point, current.payload.user?.dobISO);
        if (keys.every(key => key === 'ageMonths' && otherAge || point[key] == null || peer[key] == null || point[key] === peer[key])) {
          for (const key of keys) peer[key] ??= point[key];
          if (otherAge) peer.ageMonths = point.ageMonths;
          const payload = peer.row.payload;
          const user = {...payload.user, height: peer.height, weight: peer.weight, waist: peer.waist,
            hip: peer.hip, measuredAtISO: peer.dateISO};
          if (peer.ageMonths != null) {
            user.age = Math.floor(peer.ageMonths / 12);
            user.ageMonths = peer.ageMonths % 12;
          }
          if (otherAge) Object.assign(user, {dobISO: current.payload.user.dobISO, ageWeeks: null});
          peer.row = {...peer.row, payload: {...payload, user}};
          bindSource(peer, origin);
          return;
        }
        // Different facts with the same identity can reflect a correction.
        // Retain both sources, without automatically picking either version.
        conflicts.add(point.uid);
      } else if (source === 'history' && point.uid?.startsWith('m-visit-')) {
        // An archived visit copy cannot resurrect a removed visit.
        return;
      }
      const item = {...point, row, source, previous: row === previous, index};
      bindSource(item, origin);
      if (source === 'history' && peer?.source === 'visit') bindSource(item, peer.row);
      if (point.uid && !peer) identified.set(point.uid, item);
      candidates.push(item);
    }
    for (const row of earlier) {
      if (!Number.isSafeInteger(row.rev) || row.rev < 0 || row.payload._visitCorrection?.alternatives?.length ||
          !clinical.hasMeasurements(row)) {
        unavailable.add(measurementUid(row));
        continue;
      }
      add(row, visitMeasurement(row), 'visit');
    }
    // The open revision owns its history. Walking the history of every old
    // payload as well could resurrect a row removed since an earlier visit.
    const copied = new Map();
    const history = w.VildaGrowthHistory?.tempoMeasurements?.(current.payload, copied) || [];
    // P-TEMPO-GH-KOPIA: a row can also be a treatment record of its own.
    const treated = new Map([...copied].filter(([p]) => !p.measurementUid && p.id != null).map(([p, {row}]) => [row, p]));
    const revisions = [current, ...earlier];
    history.forEach((entry, index) => {
      const linked = entry.visitId || entry.snapshotId;
      const origin = linked && revisions.find(row =>
        (!entry.visitId || row.visitId === entry.visitId) && (!entry.snapshotId || row.snapshotId === entry.snapshotId));
      const offer = (uid, height, weight) => {
        const point = {uid, dateISO: day(entry.dateISO), ageMonths: entry.ageMonths, ...clinical.dimensions({height, weight})};
        add(historicalReference(current, point), point, 'history', index, origin);
      };
      // The same measurement may keep its weight only in the treatment record.
      const height = entry.height ?? entry.ghHeight, weight = entry.weight ?? entry.ghWeight;
      const visit = identified.get(entry.uid), record = treated.get(entry);
      // The copy of a visit that cannot be compared stays hidden, and a visit without a height
      // or weight never takes it from its history. The treatment record stays in both cases.
      const hidden = entry.dateISO && !day(entry.dateISO) ||
        linked && (!origin || origin.payload._visitCorrection?.alternatives?.length) ||
        entry.uid && entry.uid !== end.uid && (unavailable.has(entry.uid) || !visit && entry.uid.startsWith('m-visit-'));
      const lacks = visit?.source === 'visit' && (visit.height == null && height != null || visit.weight == null && weight != null);
      if (record && (hidden || lacks)) offer('gh-' + record.id, record.height, record.weight);
      if (!hidden) offer(entry.uid || null, lacks ? entry.height : height, lacks ? entry.weight : weight);
    });
    for (const item of candidates) {
      const {row, source, uid, index, dateISO, ageMonths, height, weight, waist, hip} = item;
      if (!clinical.sharesMeasurements(row, current) || dateISO && limit && dateISO > limit ||
          compare && compare(item, end) > 0) continue;
      // The key stays in the view. A correction in the unsaved draft also
      // invalidates a prior selection, even before a new revision exists.
      item.conflict = conflicts.has(uid);
      item.id = JSON.stringify([current.patientId, current.visitId, current.snapshotId, current.rev, end.uid,
        source, row.visitId, row.snapshotId, row.rev, uid, item.conflict, !uid || item.conflict ? [index, history.length] : null,
        dateISO, ageMonths, height, weight, waist, hip, sourceRevisions.get(item)]);
      measurements.push(item);
    }
    // A display order (including the special first row) is never proof of
    // chronology. A unique last measurement must be later than *all* others.
    measurements.sort((a, b) => Number(b.previous) - Number(a.previous) ||
      (b.dateISO || '').localeCompare(a.dateISO || '') || (b.ageMonths ?? -1) - (a.ageMonths ?? -1));
    let latestMeasurement = null;
    if (measurements.length && compare) {
      const candidate = measurements.reduce((best, item) => compare(item, best) > 0 ? item : best);
      if (!candidate.conflict && compare(candidate, end) < 0 &&
          measurements.every(item => item === candidate || compare(item, candidate) < 0))
        latestMeasurement = candidate;
    }
    return {measurements, latestMeasurement, end};
  }

  function select(patientId, rows, encounter, currentPayload, earlierVisitId = null, manualVisit = null, choice = null) {
    const empty = {current: null, previous: null, reference: null, earlierMeasured: null,
      elapsedDays: null, hasCurrentMeasurements: false, hasReferenceMeasurements: false,
      measurements: [], latestMeasurement: null, measurement: null, measurementMissing: choice !== null,
      undatedCount: 0, undatedMeasuredCount: 0, manualCandidates: [], manualReference: null};
    if (!patientId || !Array.isArray(rows) || !encounter?.visitId) return empty;
    const seen = new Set(), unavailable = new Set();
    const own = rows.filter(row => {
      if (!belongs(row, patientId) || seen.has(row.visitId)) return false;
      seen.add(row.visitId);
      if (withdrawn(row) || withdrawn(row.payload) || withdrawn(row.payload.user) ||
          row.payload._visitTrashGroup || row.payload._visitPatientIdentityOnly === true) {
        // Promoted observations can carry a custom UID instead of m-visit-*.
        // Excluding the visit alone would leave that copy in the chooser.
        unavailable.add(measurementUid(row));
        return false;
      }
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
    const manualReference = choice === null && manualVisit && manualCandidates.find(row =>
      row.visitId === manualVisit.visitId && row.snapshotId === manualVisit.snapshotId &&
      Number.isSafeInteger(row.rev) && row.rev >= 0 && row.rev === manualVisit.rev) || null;
    const datedReference = earlierMeasured && earlierVisitId === earlierMeasured.visitId ? earlierMeasured : previous;
    const conflict = current.payload._visitCorrection?.alternatives?.length || saved?.payload._visitCorrection?.alternatives?.length;
    const {measurements, latestMeasurement, end} = hasCurrentMeasurements && !conflict ? measurementChoices(current, earlier, previous, unavailable) : empty;
    const measurement = choice === 'latest' ? latestMeasurement : measurements.find(item => item.id === choice) || null;
    const measurementMissing = choice !== null && !measurement;
    const reference = measurement ? {...measurement.row} : manualReference || datedReference;
    let elapsedDays = null;
    if (measurement) {
      // Reuse the one dated segment for the interval label and the clinical
      // assessment. With no paired heights, only the elapsed time is needed.
      const engine = w.VildaTempoWzrastania;
      const interval = measurement.dateISO && end.dateISO && engine
        ? measurement.height && end.height ? engine.odcinek(measurement, end) : engine.odstep(measurement, end)
        : null;
      elapsedDays = interval?.gapDays ?? null;
      selectedReferences.set(reference, {current, interval});
    } else if (!manualReference) {
      const visitDay = confirmedVisitDate(current), previousDay = confirmedVisitDate(datedReference);
      if (visitDay && previousDay) elapsedDays = (Date.parse(visitDay) - Date.parse(previousDay)) / 86400000;
    }
    return {current, previous, reference, earlierMeasured, elapsedDays, hasCurrentMeasurements,
      measurements, latestMeasurement, measurement, measurementMissing,
      hasReferenceMeasurements: !!reference && clinical.hasMeasurements(reference),
      undatedCount: undated.length, undatedMeasuredCount: undatedMeasured.length, manualCandidates, manualReference};
  }

  w.VildaHomeVisitComparisonModel = Object.freeze({confirmedVisitDate, clinicalDate, measurementDate, measurementUid, savedTimestamp, latest,
    selectedMeasurement, select});
})(window);
