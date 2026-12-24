// P-TEMPO-GH-KOPIA (2026-12-21). Zgłoszenie właściciela: u pacjentki leczonej GH moduł leczenia liczy tempo
// wzrastania, a „Podsumowanie wyników” w Analizie pokazuje „Tempo wzrastania: Brak wcześniejszego pomiaru”.
//
// Przyczyna: dawny punkt GH bez measurementUid i bez dnia stoi obok ręcznej kopii tego samego badania, która ma UID
// (kopia archiwalna wizyty, przegląd „Sprawdź pomiary”, korekta). Od #1363 mostek GH przestał chować taki punkt
// za ręcznym wierszem, więc w tym samym miesiącu wieku powstawały dwa pomiary, a reguła remisu silnika tempa
// (P-TEMPO-DATY) nie wybierała pary. Po tej poprawce ręczny wiersz o tych samych wymiarach (±0,11) i dawny punkt GH
// to w obliczeniach jeden pomiar.
//
// Wszystkie osoby, pomiary i punkty leczenia są fikcyjne („Testowa Ala”); sejf efemeryczny.
import { expect, test } from '../support/test-czas.mjs';
import { createFictionalAccount, fictionalPatient, readyForPatient } from '../support/centile-live-fixture.mjs';
import { openPatientOverview, openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { point } from '../support/gh-punkty-karta-r3.mjs';
import { saveVisit } from '../support/visit-identity-fixture.mjs';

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
    // Pomiary, z których liczy Analiza: miesiąc wieku i wzrost.
    pomiary: window.VildaBoneAge.measurementsForReading(a.measurements || []).map(m => [m.ageMonths, m.height]).sort((x, y) => x[0] - y[0]),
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

function sprawdzTempo(s, pomiary = GH.map(p => [ageM(p), p.height])) {
  expect(s.oczekuje).toBe(false);
  expect(s.tempo).toBeCloseTo(6.5, 8);
  expect(s.karta).toMatch(/^6,5\s*cm\/rok$/);
  expect(s.podsumowanie).toContain('Tempo wzrastania: 6,5 cm/rok');
  expect(s.podsumowanie).not.toContain('Brak wcześniejszego pomiaru');
  // Moduł GH nadal liczy z samych punktów leczenia: 10 l. 6 mies. → 11 l. 0 mies.
  expect(s.tempoGh).toBeCloseTo(6.6, 8);
  // Ręczna kopia i dawny punkt GH to jeden pomiar, więc każdy miesiąc wieku występuje raz.
  expect(s.pomiary).toEqual(pomiary);
}

test('kopie archiwalne wizyt z UID nie zerują tempa obok dawnych punktów GH', async ({ page }) => {
  const frame = await createFictionalAccount(page);
  const id = await zapisz(frame, ala({ rows: kopie(p => ({ uid: 'm-visit-fikc-' + p.id })) }));
  sprawdzTempo(await otworz(frame, id));
});

// Dawny zapis: ręczne kopie punktów GH bez UID w historii PRO i w kalkulatorze Free.
const DAWNE = [{ ageMonths: 114, height: 124.5, weight: 23 }, ...kopie()];
const PUNKTY = [[114, 124.5], ...GH.map(p => [ageM(p), p.height])];

test('takie same kopie bez UID w obu dawnych tabelach nie wymagają pytania, dostają UID, a tempo jest w Analizie', async ({ page }) => {
  const frame = await createFictionalAccount(page);
  const id = await zapisz(frame, ala({ rows: DAWNE, growthBasic: structuredClone(DAWNE) }), { przedRozdzieleniem: true });
  const zapisane = await frame.evaluate(async pid => (await window.VildaVault.getPatient(pid)).snapshots[0].payload, id);
  expect(zapisane).not.toHaveProperty('growthHistoryReviewRequired');
  expect(zapisane.advanced.data.measurements.map(r => [r.ageMonths, r.uid ?? null])).toEqual(DAWNE.map(r => [r.ageMonths, expect.stringMatching(/^m-para-/)]));
  sprawdzTempo(await otworz(frame, id), PUNKTY);
});

test('po przeglądzie „Sprawdź pomiary” z odpowiedzią „To jeden pomiar” tempo pozostaje w Analizie', async ({ page }) => {
  const frame = await createFictionalAccount(page);
  // Wiek kostny ma tylko dawny zapis, więc każdy pomiar wymaga odpowiedzi.
  const id = await zapisz(frame, ala({ rows: DAWNE, growthBasic: DAWNE.map(r => ({ ...r, boneAgeYears: 9 })) }), { przedRozdzieleniem: true });
  // Ten sam zapis decyzji co „Zatwierdź pomiary” w oknie przeglądu (vilda_home_encounter.js, prepareGrowthReview).
  const odpowiedzi = await frame.evaluate(async pid => {
    const snapshotId = (await window.VildaVault.getPatient(pid)).snapshots[0].snapshotId;
    const current = { isCurrent: () => true };
    const review = await window.VildaVault.getGrowthReview(pid, snapshotId, current);
    const choices = review.items.map(item => ({ action: 'one', target: item.candidates[0].index }));
    await window.VildaVault.resolveGrowthHistory(pid, review.ref, choices, current);
    return choices.length;
  }, id);
  expect(odpowiedzi).toBe(4);
  const zapisane = await frame.evaluate(async pid => (await window.VildaVault.getPatient(pid)).snapshots[0].payload, id);
  expect(zapisane.growthHistoryReviewRequired).toBeUndefined();
  expect(zapisane.advanced.data.measurements.every(r => /^m-review-/.test(r.uid))).toBe(true);
  sprawdzTempo(await otworz(frame, id), PUNKTY);
});

// Karta pacjenta, Historia i porównanie wizyt PRO czytają pomiary z sejfu (VildaGrowthHistory.tempoMeasurements),
// nie z Analizy. Ta sama reguła P-TEMPO-GH-KOPIA obowiązuje tam od warstwy tools/tempo-gh-kopia-vault-delta.mjs.
const kafelki = frame => frame.evaluate(() => {
  const pane = [...document.querySelectorAll('.vilda-patient-tab-content')]
    .find(x => !x.classList.contains('vilda-patient-tab-content--hidden'));
  const tekst = e => ((e && e.textContent) || '').replace(/\s+/g, ' ').trim();
  return [...pane.querySelectorAll('.vilda-patient-stat')].map(t => {
    const etykieta = t.querySelector(':scope > .vilda-patient-stat-label');
    const wartosc = t.querySelector(':scope > .vilda-patient-stat-value');
    return { tekst: tekst(t), etykieta: tekst(etykieta), wartosc: tekst(wartosc),
      podpisy: [...t.children].filter(d => d !== etykieta && d !== wartosc).map(tekst) };
  });
});

const sejf = (frame, id) => frame.evaluate(async pid => {
  const payload = (await window.VildaVault.getPatient(pid)).snapshots[0].payload;
  return {
    punkty: window.VildaGrowthHistory.tempoMeasurements(payload).map(p => [p.ageMonths, p.uid]),
    historia: (await window.VildaVault.listPatientTimelineEvents(pid)).filter(e => e.type === 'measurement')
      .map(e => [e.ageMonths, e.uid ?? null, e.growthVelocity ?? null]),
  };
}, id);

async function sprawdzKarte(frame, id, uid) {
  await openPatientOverview(frame, id);
  await expect(frame.locator('.vhome-native-patient-card')).toHaveAttribute('data-home-patient-id', id);
  // Bez poprawki kafelków tempa i SDS tempa nie ma wcale, więc nie czekamy na .vhv-tile.
  await expect(frame.locator('.vilda-patient-tab-content:not(.vilda-patient-tab-content--hidden) .vilda-patient-stat').first()).toBeVisible();
  await expect.poll(async () => (await kafelki(frame)).find(t => t.etykieta === 'Tempo wzrastania')?.wartosc ?? null,
    { timeout: 30_000 }).toBe('6,5 cm/rok');
  const tiles = await kafelki(frame);
  expect(tiles.find(t => t.etykieta === 'Tempo wzrastania').podpisy).toEqual(['z 12 mies. · wg wieku']);
  expect(tiles.some(t => t.etykieta === 'SDS tempa')).toBe(true);
  const s = await sejf(frame, id);
  expect(s.punkty).toEqual(GH.map(p => [ageM(p), uid(p)]));
  // Historia: jedna obserwacja na miesiąc wieku, bez kopii punktu GH i z tempem przy każdym wierszu poza pierwszym.
  expect(s.historia.map(r => r[0])).toEqual([138, 132, 126, 120]);
  expect(s.historia.some(r => /^gh-/.test(r[1] ?? ''))).toBe(false);
  expect(s.historia.slice(0, 3).every(r => Number.isFinite(r[2]))).toBe(true);
}

test('Karta pacjenta liczy tempo obok dawnych punktów GH i kopii archiwalnych z UID', async ({ page }) => {
  const frame = await createFictionalAccount(page);
  const id = await zapisz(frame, ala({ rows: kopie(p => ({ uid: 'm-visit-fikc-' + p.id })) }));
  await sprawdzKarte(frame, id, p => 'm-visit-fikc-' + p.id);
});

test('Karta pacjenta liczy tempo obok dawnych punktów GH i ręcznych wierszy bez UID', async ({ page }) => {
  const frame = await createFictionalAccount(page);
  const id = await zapisz(frame, ala({ rows: kopie() }));
  await sprawdzKarte(frame, id, () => null);
});

// Punkt poprawiony tylko w jednej z dwóch kart dziecka: „Scal pacjentów” zostawia obie wersje z jednym identyfikatorem,
// do naprawy w Karcie (P-GH-NAPRAWA). Wersja 9 l. 9 mies. jest kopią wiersza historii, a 10 l. 6 mies. to osobny pomiar.
// Robocza wersja reguły brała go w Analizie i w DocPro za powtórkę: 3,7 cm/rok z 21 mies. zamiast 6,5 z 12.
test('dwie wersje punktu GH z jednym identyfikatorem po scaleniu kart: Karta, Analiza i DocPro podają to samo tempo', async ({ page }) => {
  const frame = await createFictionalAccount(page);
  const wersja = (lata, miesiace) => [point('fikc-w', 'start', lata, miesiace, 26.5, 131.5, 0.75)];
  const rows = [{ ageMonths: 117, height: 131.5, weight: 26.5, uid: 'm-visit-fikc-w' }];
  const zrodlo = await zapisz(frame, ala({ rows, gh: wersja(9, 9) })), id = await zapisz(frame, ala({ rows, gh: wersja(10, 6) }));
  await frame.evaluate(([a, b]) => window.VildaVault.mergePatients(a, b), [zrodlo, id]);
  const zapisane = await frame.evaluate(async pid => (await window.VildaVault.getPatient(pid)).snapshots[0].payload, id);
  expect(zapisane.ghTherapyPoints.map(p => [p.id, ageM(p)]).sort((a, b) => a[1] - b[1])).toEqual([['fikc-w', 117], ['fikc-w', 126]]);

  await openPatientOverview(frame, id);
  await expect(frame.locator('.vilda-patient-tab-content:not(.vilda-patient-tab-content--hidden) .vilda-patient-stat').first()).toBeVisible();
  await expect.poll(async () => (await kafelki(frame)).find(t => t.etykieta === 'Tempo wzrastania') ?? null, { timeout: 30_000 })
    .toMatchObject({ wartosc: '6,5 cm/rok', podpisy: ['z 12 mies. · wg wieku'] });
  expect((await sejf(frame, id)).punkty).toEqual([[117, 'm-visit-fikc-w'], [126, 'gh-fikc-w']]);

  const sprawdz = (okno, czesc) => expect.poll(async () => {
    const { tempo, pomiary } = await stan(okno);
    return { tempo: tempo && Number(tempo.toFixed(6)), pomiary };
  }, { timeout: 30_000, message: czesc }).toEqual({ tempo: 6.5, pomiary: [[117, 131.5], [126, 131.5]] });
  await openVisitAnalysis(frame, 'restore');
  await sprawdz(frame, 'Analiza');
  await frame.locator('#weight').fill('29.6');
  await frame.locator('#weight').blur();
  await frame.waitForFunction(() => window.VildaDataImportExport.getSaveReadiness().ready &&
    window.VildaSaveStatusIndicator.getCurrentDecision().state === 'dirty');
  const zapis = (await saveVisit(page, frame, id)).payload;
  expect(zapis.ghTherapyPoints).toHaveLength(2);
  // „Spożycie” ma oba pomiary, a ostatni wiersz to bieżący pomiar.
  expect([...new Set(zapis.intake.history.map(r => r.ageMonths))]).toEqual([117, 126, 138]);

  await page.goto('/docpro.html', { waitUntil: 'load' });
  await readyForPatient(page);
  const potwierdz = page.locator('#professionalConfirmBtn');
  if (await potwierdz.isVisible()) await potwierdz.click();
  await sprawdz(page, 'DocPro z pacjentem otwartym w Gabinecie');
  await page.reload({ waitUntil: 'load' });
  await readyForPatient(page);
  await sprawdz(page, 'DocPro po F5');
});
