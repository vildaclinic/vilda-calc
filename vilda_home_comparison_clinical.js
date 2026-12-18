/* Read-only comparison of two distinct observations. Reference selection
 * and trajectory verdicts belong to the same native engines as the patient report. */
(function (w) {
  'use strict';
  if (w.__VILDA_HOME_GABINET_PREVIEW__ !== true) return;

  const fields = {
    height: ['Wzrost', 'cm', 1], weight: ['Masa ciała', 'kg', 1], bmi: ['BMI', 'kg/m²', 1],
    waist: ['Obwód talii', 'cm', 1], hip: ['Obwód bioder', 'cm', 1], whr: ['WHR', '', 2],
    cole: ['Wskaźnik Cole’a', '%', 1]
  };
  const direct = ['height', 'weight', 'waist', 'hip'];
  const references = ['OLAF', 'PALCZEWSKA', 'WHO', 'DS'];
  const tones = {bad: 'alert', warn: 'warn', stable: 'ok', good: 'ok'};

  const percentage = new Intl.NumberFormat('pl-PL', {
    maximumFractionDigits: 1, minimumFractionDigits: 1, signDisplay: 'exceptZero'
  });

  function positive(value) {
    if (typeof value !== 'number' && typeof value !== 'string') return null;
    const numeric = Number(String(value).trim().replace(',', '.'));
    return Number.isFinite(numeric) && numeric > 0 ? numeric : null;
  }

  function hasMeasurements(row) {
    return direct.some(key => positive(row?.payload?.user?.[key]) !== null);
  }

  function recordMeasurements(row) {
    const result = [];
    for (const key of direct) {
      const value = positive(row?.payload?.user?.[key]);
      if (value !== null) {
        const [label, unit, digits] = fields[key];
        result.push({label, unit, digits, value});
      }
    }
    return result;
  }

  function sharesMeasurements(before, after) {
    return direct.some(key => positive(before?.payload?.user?.[key]) !== null &&
      positive(after?.payload?.user?.[key]) !== null);
  }

  function dimensions(user) {
    return Object.fromEntries(direct.map(key => [key, positive(user[key])]));
  }

  function point(row) {
    const payload = row.payload, user = payload.user || {};
    const measured = w.VildaHomeVisitComparisonModel.measurementDate(row);
    const age = w.VildaHomeVisitProjection.project({...row, clinicalDateISO: measured});
    const sex = user.sex === 'K' ? 'F' : user.sex === 'F' || user.sex === 'M' ? user.sex : null;
    const zemel = w.VildaDsSource?.usesZemel?.(payload) ?? payload.clinical?.downSyndrome === true;
    const source = zemel ? 'DS' : String(payload.zscore?.dataSource || '').trim().toUpperCase();
    const population = source === 'DS' ? 'DS' : 'OGOLNA';
    const full = age.ageMonths;
    const precise = age.exactAgeMonths ?? full;
    // At the 36/216/240 month boundaries keep the native age gate consistent
    // with the form even when the exact WHO/LMS age straddles a birthday.
    const months = Number.isFinite(precise) && typeof w.vildaWiekDoSiatek === 'function'
      ? w.vildaWiekDoSiatek(precise, full, population) : precise;
    const adult = full === null || !w.VildaBmi ? null : w.VildaBmi.dorosly(full, population);
    const values = dimensions(user);
    values.bmi = values.weight && values.height ? positive(w.BMI?.(values.weight, values.height)) : null;
    values.whr = values.waist && values.hip ? values.waist / values.hip : null;
    return {row, user, measured, full, months, sex, source, population, adult, values};
  }

  // Palczewska supplies native weight centiles across childhood (the same
  // accessor used in the summary). For uncovered ages use the mass engine's
  // explicit candidates. Never consult the current patient's population here.
  function weightStat(p) {
    const candidates = p.population === 'DS' ? ['DS']
      : new Set([p.source, ...(w.VildaMasa?.kandydaci(p.source, p.full, p.population) || [])]);
    for (const source of candidates) {
      const age = source === 'WHO' && p.full < w.VildaMasa?.G.OLAF_MIN_M ? p.months : p.full;
      const stat = w.advHistoryCalcAnthroStatsForSource?.(p.values.weight, p.sex, age / 12, 'WT', source);
      if (Number.isFinite(stat?.sd) && Number.isFinite(stat.percentile)) {
        return {sds: stat.sd, centyl: stat.percentile, siatka: source};
      }
    }
    return null;
  }

  function stat(p, key) {
    const options = {plec: p.sex, wiekMies: p.months, zrodlo: p.source, populacja: p.population};
    if (key === 'height') return w.VildaSdsWzrostu?.policz({...options, wzrost: p.values.height});
    if (key === 'weight') return weightStat(p);
    if (key === 'bmi') return w.VildaBmi?.ocen({...options, bmi: p.values.bmi, dorosly: false});
    return w.VildaBmi?.cole({...options, bmi: p.values.bmi});
  }

  function interpretation(verdict) {
    return verdict?.l ? {text: verdict.l, tone: tones[verdict.t] || null} : null;
  }

  function velocity(a, b, result, selected) {
    const engine = w.VildaTempoWzrastania;
    if (!engine) return null;
    const pairedHeights = !a.adult && !b.adult && a.values.height && b.values.height;
    if (!a.measured || !b.measured) {
      if (pairedHeights) result.velocityReason = 'Brak daty pomiaru';
      return null;
    }
    if (b.measured < a.measured) return null;
    const observation = p => ({ageMonths: p.full, height: p.values.height, dateISO: p.measured,
      uid: w.VildaHomeVisitComparisonModel.measurementUid(p.row)});
    const interval = selected ? selected.interval :
      pairedHeights ? engine.odcinek(observation(a), observation(b)) : engine.odstep(observation(a), observation(b));
    if (Number.isFinite(interval?.gapDays)) result.measurementDays = interval.gapDays;
    if (!pairedHeights) return null;
    if (interval?.krotki) {
      result.velocityReason = 'Odstęp poniżej 6 mies.';
      return null;
    }
    if (!Number.isFinite(interval?.cmPerYear) || a.adult !== false || b.adult !== false || !a.sex || a.sex !== b.sex) return null;
    const growth = w.VildaPubertyAssessment?.gonadalContext(b.user, {scope: 'growth', sex: b.sex,
      currentAgeMonths: b.full, patientId: b.row.patientId, measuredAtISO: b.measured});
    const assessment = engine.ocenWartosc(interval.cmPerYear, interval.gapM, b.full, b.sex, {
      tannerStage: growth?.usableForGrowth ? growth.stage : null, tannerKind: growth?.kind, tannerAtAgeMonths: growth?.ageMonths
    }, interval);
    const formatted = engine.formatuj(assessment);
    if (!formatted) return null;
    const value = formatted.wartosc;
    const details = formatted.opisPary ? ' · ' + formatted.opisPary : '';
    // The native tempo engine has general-population screening standards only.
    if (a.population === 'DS' || b.population === 'DS' || !references.includes(a.source) || !references.includes(b.source)) {
      return {text: 'Tempo wzrastania · ' + value + details, value, tone: null};
    }
    const cls = formatted.ocena?.cls;
    const period = [formatted.odstep, formatted.pozaOknem ? 'poza oknem oceny normy' : ''].filter(Boolean).join(', ');
    return {text: formatted.zdanie + details, value, period, assessment: formatted.ocena?.short,
      tone: cls === 'stable' ? null : tones[cls] || null};
  }

  function visitContext(p, familyEligible) {
    const data = p.row.payload, family = data.advanced || {};
    const trajectory = w.VildaTrajectoryAnalysis;
    const target = familyEligible && trajectory?.mphFromParents(positive(family.motherHeight), positive(family.fatherHeight), p.sex);
    // The report projects midparental height at age 18. Give the height engine
    // the historical population explicitly, even when the live chart has changed.
    const reference = target ? w.VildaSdsWzrostu?.policz({wzrost: target, wiekMies: 18 * 12,
      plec: p.sex, zrodlo: p.source, populacja: p.population}) : null;
    const context = trajectory?.buildClinicalContext({ghTherapyPoints: data.ghTherapyPoints,
      obesityTherapyPoints: data.obesityTherapyPoints, mpSds: reference?.sds});
    return context && {...context, mphReference: reference?.siatka};
  }

  function metricRow(key, before, after) {
    const [label, unit, digits] = fields[key];
    return {key, label, unit, digits, before, after, delta: after - before,
      sdsBefore: null, sdsAfter: null, deltaSds: null, percentileBefore: null, percentileAfter: null,
      reference: null, interpretation: null, detail: ''};
  }

  function comparePair(previous, current, measurementsOnly) {
    const result = {rows: [], velocity: null, context: [], referenceNote: ''};
    const selected = w.VildaHomeVisitComparisonModel.selectedMeasurement(previous, current);
    if (!previous?.visitId || !current?.visitId || !current.patientId || !previous.payload || !current.payload ||
        previous.patientId !== current.patientId || previous.visitId === current.visitId && !selected) return result;
    const a = point(previous), b = point(current);
    result.velocity = velocity(a, b, result, selected);
    if (measurementsOnly || selected && (!a.measured || !b.measured || a.measured >= b.measured)) {
      // A manually chosen record may have only a save date. The two columns
      // have an explicit order of subtraction, but imply no clinical sequence.
      for (const key of Object.keys(a.values)) {
        if (Number.isFinite(a.values[key]) && Number.isFinite(b.values[key]))
          result.rows.push(metricRow(key, a.values[key], b.values[key]));
      }
      return result;
    }
    const trajectory = w.VildaTrajectoryAnalysis;
    const children = a.adult === false && b.adult === false;
    const sameBasis = children && a.sex && a.sex === b.sex && references.includes(a.source) && a.source === b.source;
    const context = visitContext(b, sameBasis && b.population === 'OGOLNA');
    const intervals = {}, contextLabels = new Set();
    if (context && a.measured && b.measured > a.measured && a.months !== null && b.months > a.months) {
      const overlaps = course => trajectory.overlapM(course, a.months, b.months) > 0;
      if (context.ghKursy?.some(overlaps)) contextLabels.add('Leczenie hormonem wzrostu');
      for (const course of context.redKursy || []) {
        if (overlaps(course)) contextLabels.add('Leczenie otyłości' +
          (course.label && course.label !== 'otyłość' ? ' · ' + course.label : ''));
      }
    }
    let differentSources = children && a.source && b.source && a.source !== b.source;
    for (const key of Object.keys(fields)) {
      let before = a.values[key], after = b.values[key];
      if (key === 'cole') {
        if (!sameBasis || !a.values.bmi || !b.values.bmi) continue;
        const first = stat(a, key), last = stat(b, key);
        if (!first?.siatka || first.siatka !== last?.siatka) {
          if (first?.siatka && last?.siatka) differentSources = true;
          continue;
        }
        before = first.cole; after = last.cole;
      }
      if (!Number.isFinite(before) || !Number.isFinite(after)) continue;
      const row = metricRow(key, before, after);
      if (key === 'weight') {
        const percent = row.delta / before * 100;
        row.detail = percentage.format(percent) + '% masy wyjściowej';
        const diary = w.VildaDziennikOtylosci;
        if (diary && Number.isFinite(a.full) && Number.isFinite(b.full)) {
          const visits = [{ageMonths: a.full, weight: before}, {ageMonths: b.full, weight: after}];
          const reported = diary.pomiaryOdcinka(visits, a.full, b.full, {patientId: current.patientId, doWiekuMies: b.full});
          if (reported.length) row.patientWeights = {
            count: diary.opisOdcinka(reported.length),
            latest: diary.opisMasyOdPacjenta(reported[reported.length - 1])
          };
        }
      } else if (key === 'bmi' && a.adult && b.adult) {
        const from = w.VildaBmi.kategoriaDorosly(before), to = w.VildaBmi.kategoriaDorosly(after);
        if (from?.etykieta && to?.etykieta) {
          row.interpretation = {text: from.etykieta === to.etykieta ? to.etykieta : from.etykieta + ' → ' + to.etykieta,
            tone: to.kolor === 'alert' ? 'alert' : to.kolor === 'improve' ? 'warn' : 'ok'};
        }
      }
      if (sameBasis && ['height', 'weight', 'bmi'].includes(key)) {
        const first = stat(a, key), last = stat(b, key);
        if (first?.siatka && last?.siatka && first.siatka !== last.siatka) differentSources = true;
        else if (first?.siatka && first.siatka === last?.siatka && Number.isFinite(first.sds) && Number.isFinite(last.sds)) {
          Object.assign(row, {reference: first.siatka, sdsBefore: first.sds, sdsAfter: last.sds,
            deltaSds: last.sds - first.sds, percentileBefore: first.centyl, percentileAfter: last.centyl});
          if (a.measured && b.measured > a.measured && b.full > a.full) {
            const basis = context?.mpSds != null && context.mphReference !== first.siatka ? {...context, mpSds: null} : context;
            const interval = trajectory?.pairVerdictInContext(key,
              {sd: first.sds, c: first.centyl, ageMonths: a.full, value: before},
              {sd: last.sds, c: last.centyl, ageMonths: b.full, value: after}, basis);
            if (interval) {
              intervals[key] = interval;
              row.interpretation = interpretation(interval.v);
              if (interval.mphOn) contextLabels.add('Kanał rodzicielski (MPH)');
            }
          }
        }
      }
      result.rows.push(row);
    }
    // The native weight verdict also takes a simultaneous BMI change into account.
    if (intervals.weight?.v && intervals.bmi?.v) {
      const weight = result.rows.find(row => row.key === 'weight'), bmi = result.rows.find(row => row.key === 'bmi');
      let verdict = trajectory.weightBmiOverlayVerdict(intervals.weight.v, weight.deltaSds, intervals.bmi.v, bmi.deltaSds);
      const addition = intervals.weight.dopisek;
      if (addition && verdict && !verdict.l.includes(addition)) verdict = w.VildaWerdykt?.zOgonem(verdict, addition) || verdict;
      weight.interpretation = interpretation(verdict);
    }
    if (differentSources) result.referenceNote = 'Różne siatki odniesienia. Dla tych pomiarów dostępna jest zmiana wartości bez różnicy SDS.';
    else if (children && (!a.sex || !b.sex || a.sex !== b.sex || !sameBasis))
      result.referenceNote = 'Do porównania SDS potrzebne są zgodne dane o płci i siatce odniesienia.';
    result.context = Array.from(contextLabels);
    return result;
  }

  w.VildaHomeComparisonClinical = Object.freeze({
    compare(previous, current) { return comparePair(previous, current, false); },
    compareUnordered(selected, current) { return comparePair(selected, current, true); },
    dimensions, recordMeasurements, hasMeasurements, sharesMeasurements
  });
})(window);
