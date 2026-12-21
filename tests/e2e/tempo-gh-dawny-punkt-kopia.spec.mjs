// P-TEMPO-GH-KOPIA (2026-12-21). Zgłoszenie właściciela: u pacjentki leczonej GH moduł leczenia liczy tempo
// wzrastania, a „Podsumowanie wyników” w Analizie pokazuje „Tempo wzrastania: Brak wcześniejszego pomiaru”.
//
// Przyczyna: dawny punkt GH bez measurementUid i bez dnia stoi obok ręcznej kopii tego samego badania, która ma UID
// (kopia archiwalna wizyty, przegląd „Sprawdź pomiary”, korekta). Od #1363 mostek GH przestał chować taki punkt
// za ręcznym wierszem, więc w tym samym miesiącu wieku powstawały dwa wiersze, a reguła remisu silnika tempa
// (P-TEMPO-DATY) nie wybierała pary. Wcześniej i po tej poprawce ręczny wiersz o tych samych wymiarach (±0,11)
// zastępuje dawny punkt GH w historii pomiarów, jak w GROWTH-HV-UI10.
//
// Wszystkie osoby, pomiary i punkty leczenia są fikcyjne („Testowa Ala”); sejf efemeryczny.
import { expect, test } from '../support/test-czas.mjs';
import { createFictionalAccount, fictionalPatient } from '../support/centile-live-fixture.mjs';
import { openPatientOverview, openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { point } from '../support/gh-punkty-karta-r3.mjs';

test.use({ serviceWorkers: 'block', viewport: { width: 1440, height: 1000 }, chwila: '2026-06-17T10:00:00Z' });
test.setTimeout(240_000);
test.beforeEach(async ({ page }) => {
  await page.route(url => url.protocol.startsWith('http') && url.hostname !== '127.0.0.1', route => route.abort());
});

// Dawne punkty GH: bez measurementUid i bez dnia, jak z monitora DocPro sprzed #1363.
const GH = [point('fikc-1', 'start', 10, 0, 25, 128.0, 0.7), point('fikc-2', 'continue', 10, 6, 26.5, 131.5, 0.75),
  point('fikc-3', 'continue', 11, 0, 28, 134.8, 0.8)];
const ageM = p => p.ageYears * 12 + p.ageMonths;
const kopie = (extra = () => ({})) => GH.map(p => ({ ageMonths: ageM(p), height: p.height, weight: p.weight, ...extra(p) }));

// Wizyta 17.06.2026: 11 lat 6 mies., 138,0 cm, 29,5 kg. Para roczna: 126 mies. (131,5 cm) → 6,5 cm/rok wg wieku.
function ala({ rows, gh = GH, growthBasic = null }) {
  const r = fictionalPatient({ firstName: 'Ala', sex: 'F', age: 11, height: 138.0, weight: 29.5 });
  r.name = 'Testowa Ala';
  Object.assign(r.user, { lastName: 'Testowa', firstName: 'Ala', ageMonths: 6, dobISO: '2014-12-10', measuredAtISO: '2026-06-17' });
  r.advanced.name = r.advanced.data.name = 'Testowa Ala';
  r.advanced.data.currentAgeMonths = 138;
  r.advanced.data.currentHeight = 138.0;
  r.advanced.data.currentWeight = 29.5;
  r.advanced.data.measurements = rows;
  r.ghTherapyPoints = gh;
  delete r.chartCreator;
  if (growthBasic) r.growthBasic = { data: { measurements: growthBasic } };
  return r;
}

async function zapisz(frame, payload, { przedRozdzieleniem = false } = {}) {
  return frame.evaluate(async ({ data, legacy }) => {
    const mode = window.VildaGrowthMode;
    try {
      // Zapis sprzed rozdzielenia Free i PRO (#1362), jak olderVisit() w pro-historia-izolacja.spec.mjs.
      if (legacy) delete window.VildaGrowthMode;
      data.visit = window.VildaVisitContext.create({ clinicalDateISO: data.user.measuredAtISO });
      return (await window.VildaVault.savePatient(data, { dedup: false })).patientId;
    } finally { window.VildaGrowthMode = mode; }
  }, { data: payload, legacy: przedRozdzieleniem });
}

const stan = frame => frame.evaluate(() => {
  const txt = el => (el ? (el.innerText || el.textContent || '') : '').replace(/\s+/g, ' ').trim();
  const a = window.advancedGrowthData || {};
  return {
    wiersze: [...document.querySelectorAll('#advMeasurements .measure-row')]
      .map(r => ({ wiek: Number(r.querySelector('.adv-age-years')?.value) * 12 + Number(r.querySelector('.adv-age-months')?.value || 0),
        h: r.querySelector('.adv-height')?.value, gh: r.hasAttribute('data-gh-id'), uid: r.getAttribute('data-measurement-uid') }))
      .filter(r => r.h),
    tempo: a.growthVelocity ?? null,
    oczekuje: window.VildaGrowthHistory.pending(),
    karta: txt(document.getElementById('vhomeGrowth-velocity')),
    podsumowanie: txt(document.getElementById('currentSummaryCard')),
    tempoGh: window.VildaGhWskazniki.oknoBiezacegoKursu(window.ghTherapyPoints || [])?.cmPerYear ?? null,
  };
});

async function otworz(frame, id) {
  await openPatientOverview(frame, id);
  await openVisitAnalysis(frame, 'restore');
  await expect.poll(async () => (await stan(frame)).tempo, { timeout: 30_000 }).not.toBeNull();
  return stan(frame);
}

function sprawdzTempo(s) {
  expect(s.oczekuje).toBe(false);
  expect(s.tempo).toBeCloseTo(6.5, 8);
  expect(s.karta).toMatch(/^6,5\s*cm\/rok$/);
  expect(s.podsumowanie).toContain('Tempo wzrastania: 6,5 cm/rok');
  expect(s.podsumowanie).not.toContain('Brak wcześniejszego pomiaru');
  // Moduł GH nadal liczy z samych punktów leczenia: 10 l. 6 mies. → 11 l. 0 mies.
  expect(s.tempoGh).toBeCloseTo(6.6, 8);
  // W każdym miesiącu wieku jeden wiersz: ręczna kopia zastępuje dawny punkt GH.
  const wiek = s.wiersze.map(r => r.wiek);
  expect(new Set(wiek).size).toBe(wiek.length);
}

test('kopie archiwalne wizyt z UID nie zerują tempa obok dawnych punktów GH', async ({ page }) => {
  const frame = await createFictionalAccount(page);
  const id = await zapisz(frame, ala({ rows: kopie(p => ({ uid: 'm-visit-fikc-' + p.id })) }));
  const s = await otworz(frame, id);
  expect(s.wiersze).toEqual(GH.map(p => ({ wiek: ageM(p), h: String(p.height), gh: false, uid: 'm-visit-fikc-' + p.id })));
  sprawdzTempo(s);
});

test('po przeglądzie „Sprawdź pomiary” z odpowiedzią „To jeden pomiar” tempo pozostaje w Analizie', async ({ page }) => {
  const frame = await createFictionalAccount(page);
  // Dawny zapis: ręczne kopie punktów GH bez UID w historii PRO i w kalkulatorze Free.
  const rows = [{ ageMonths: 114, height: 124.5, weight: 23 }, ...kopie()];
  const id = await zapisz(frame, ala({ rows, growthBasic: structuredClone(rows) }), { przedRozdzieleniem: true });
  // Ten sam zapis decyzji co „Zatwierdź pomiary” w oknie przeglądu (vilda_home_encounter.js, prepareGrowthReview).
  const odpowiedzi = await frame.evaluate(async pid => {
    const snapshotId = (await window.VildaVault.getPatient(pid)).snapshots[0].snapshotId;
    const current = { isCurrent: () => true };
    const review = await window.VildaVault.getGrowthReview(pid, snapshotId, current);
    const choices = review.items.map(item => {
      const same = item.candidates.find(c => c.same);
      return { action: 'one', target: same.index };
    });
    await window.VildaVault.resolveGrowthHistory(pid, review.ref, choices, current);
    return choices.length;
  }, id);
  expect(odpowiedzi).toBe(4);
  const zapisane = await frame.evaluate(async pid => (await window.VildaVault.getPatient(pid)).snapshots[0].payload, id);
  expect(zapisane.growthHistoryReviewRequired).toBeUndefined();
  expect(zapisane.advanced.data.measurements.every(r => /^m-review-/.test(r.uid))).toBe(true);
  const s = await otworz(frame, id);
  expect(s.wiersze.map(r => [r.wiek, r.gh])).toEqual([[114, false], [120, false], [126, false], [132, false]]);
  sprawdzTempo(s);
});
