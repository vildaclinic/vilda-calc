// P-TEMPO-GH-KOPIA, kolejność punktów (2026-12-21). Przegląd #1371: sama zamiana kolejności dwóch punktów GH
// w ghTherapyPoints dawała 6,5 cm/rok albo brak wyniku i zmieniała, czy wiersz historii przejmował wiek kostny
// 9,5 roku. Dopasowanie dawnego punktu GH do ręcznego wiersza nie może zależeć od kolejności: wiersz, którego UID
// nosi punkt, należy do tego punktu; punkt bez UID jest kopią tylko przy jednoznacznym dopasowaniu (jeden wolny
// wiersz i żaden inny punkt bez UID do niego nie pasuje). Przy niejednoznacznym dopasowaniu wiersz nie przejmuje
// wieku kostnego punktu; jednoznaczne sprawdza wiek-kostny-punktu-gh.spec.mjs.
//
// Ten plik sprawdza w przeglądarce obie kolejności punktów: Kartę pacjenta, Historię (dane i zakładka), Analizę
// (mostek Gabinetu) i porównanie wizyt PRO, także po zapisie wizyty przez aplikację i po odświeżeniu strony (F5).
//
// Wszystkie osoby, pomiary i punkty leczenia są fikcyjne („Testowa Ala” i inne); sejf efemeryczny.
import { expect, test } from '../support/test-czas.mjs';
import { createFictionalAccount, fictionalPatient, readyForPatient } from '../support/centile-live-fixture.mjs';
import { openPatientOverview, openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import { point } from '../support/gh-punkty-karta-r3.mjs';
import { saveVisit } from '../support/visit-identity-fixture.mjs';

test.use({ serviceWorkers: 'block', viewport: { width: 1440, height: 1000 }, chwila: '2026-06-17T10:00:00Z' });
test.setTimeout(420_000);
test.beforeEach(async ({ page }) => {
  await page.route(url => url.protocol.startsWith('http') && url.hostname !== '127.0.0.1', route => route.abort());
});

// Dawne punkty GH: bez measurementUid i bez dnia (jak w tempo-gh-dawny-punkt-kopia.spec.mjs).
const GH = [point('fikc-1', 'start', 10, 0, 25, 128.0, 0.7), point('fikc-2', 'continue', 10, 6, 26.5, 131.5, 0.75),
  point('fikc-3', 'continue', 11, 0, 28, 134.8, 0.8)];
const ageM = p => p.ageYears * 12 + p.ageMonths;
const kopie = (extra = () => ({})) => GH.map(p => ({ ageMonths: ageM(p), height: p.height, weight: p.weight, ...extra(p) }));
const uidWizyty = p => 'm-visit-fikc-' + p.id;

// Przypadek przeglądu: jeden ręczny wiersz m-review-fikc-2 (10 l. 6 mies., 131,5 cm, 26,5 kg) i dwa punkty GH z tego
// samego miesiąca o tych samych wymiarach: jeden z measurementUid tego wiersza, drugi dawny (bez UID) z wiekiem
// kostnym 9,5 roku. Pozostałe miesiące jak w przypadku 1.
const RECZNE_PRZEGLAD = [{ ageMonths: 120, height: 128.0, weight: 25, uid: 'm-visit-fikc-1' },
  { ageMonths: 126, height: 131.5, weight: 26.5, uid: 'm-review-fikc-2' },
  { ageMonths: 132, height: 134.8, weight: 28, uid: 'm-visit-fikc-3' }];
const GH_Z_UID = { ...GH[1], id: 'fikc-2-uid', measurementUid: 'm-review-fikc-2' };
const GH_DAWNY = { ...GH[1], id: 'fikc-2-dawny', boneAge: 9.5 };
const PRZEGLAD_A = [GH[0], GH_Z_UID, GH_DAWNY, GH[2]];
const PRZEGLAD_B = [GH[0], GH_DAWNY, GH_Z_UID, GH[2]];

// Wizyta 17.06.2026: 11 lat 6 mies., 138,0 cm, 29,5 kg. Para roczna: 126 mies. (131,5 cm) → 6,5 cm/rok wg wieku.
function pacjentka({ imie, rows, gh }) {
  const r = fictionalPatient({ firstName: imie, sex: 'F', age: 11, height: 138.0, weight: 29.5 });
  r.name = 'Testowa ' + imie;
  Object.assign(r.user, { lastName: 'Testowa', firstName: imie, ageMonths: 6, dobISO: '2014-12-10', measuredAtISO: '2026-06-17' });
  r.advanced.name = r.advanced.data.name = 'Testowa ' + imie;
  r.advanced.data.currentAgeMonths = 138;
  r.advanced.data.currentHeight = 138.0;
  r.advanced.data.currentWeight = 29.5;
  r.advanced.data.measurements = structuredClone(rows);
  r.ghTherapyPoints = structuredClone(gh);
  delete r.chartCreator;
  return r;
}

async function zapisz(frame, payload) {
  return frame.evaluate(async data => {
    data.visit = window.VildaVisitContext.create({ clinicalDateISO: data.user.measuredAtISO });
    return (await window.VildaVault.savePatient(data, { dedup: false })).patientId;
  }, payload);
}

// Odczyt, który ma się ustalić: ten sam wynik trzy razy z rzędu co sekundę (kafelki i listy liczą się w tle).
async function stabilnie(odczyt, gotowe = () => true, { timeout = 30_000 } = {}) {
  const koniec = Date.now() + timeout;
  let poprzedni = null, zgodne = 0;
  for (;;) {
    const wynik = await odczyt();
    const klucz = gotowe(wynik) ? JSON.stringify(wynik) : null;
    zgodne = klucz !== null && klucz === poprzedni ? zgodne + 1 : klucz === null ? 0 : 1;
    poprzedni = klucz;
    if (zgodne >= 3) return wynik;
    if (Date.now() > koniec) throw new Error('odczyt się nie ustalił: ' + JSON.stringify(wynik));
    await new Promise(r => { setTimeout(r, 1000); });
  }
}

const notuj = (opis, wartosc) => test.info().annotations.push({ type: 'obserwacja', description: opis + ': ' + JSON.stringify(wartosc) });

// ---------- Karta pacjenta ----------
const STAT = '.vilda-patient-tab-content:not(.vilda-patient-tab-content--hidden) .vilda-patient-stat';
const kafelki = frame => frame.evaluate(() => {
  const pane = [...document.querySelectorAll('.vilda-patient-tab-content')]
    .find(x => !x.classList.contains('vilda-patient-tab-content--hidden'));
  const tekst = e => ((e && e.textContent) || '').replace(/\s+/g, ' ').trim();
  return [...(pane ? pane.querySelectorAll('.vilda-patient-stat') : [])].map(t => {
    const etykieta = t.querySelector(':scope > .vilda-patient-stat-label');
    const wartosc = t.querySelector(':scope > .vilda-patient-stat-value');
    return { etykieta: tekst(etykieta), wartosc: tekst(wartosc),
      podpisy: [...t.children].filter(d => d !== etykieta && d !== wartosc).map(tekst) };
  });
});
const kafel = (tiles, etykieta) => {
  const t = tiles.find(x => x.etykieta === etykieta);
  return t ? { wartosc: t.wartosc, podpisy: t.podpisy } : null;
};

// Sejf: punkty tempa (VildaGrowthHistory.tempoMeasurements) i Historia (listPatientTimelineEvents) zapisanej wizyty.
// UID bieżącej wizyty (m-visit-<visitId>) różni się między pacjentkami, więc zastępujemy go stałą.
const sejf = (frame, id) => frame.evaluate(async pid => {
  const head = (await window.VildaVault.getPatient(pid)).snapshots[0];
  const payload = head.payload, biezaca = 'm-visit-' + payload.visit.visitId;
  const uid = u => (u === biezaca ? 'BIEZACA' : u ?? null);
  const zdarzenia = await window.VildaVault.listPatientTimelineEvents(pid);
  return {
    rev: head.rev,
    zapisanePunkty: (payload.ghTherapyPoints || []).map(p => p.id),
    zapisaneWiersze: (payload.advanced?.data?.measurements || []).map(r => [r.ageMonths, r.uid ?? null, r.ghId ?? null]),
    punkty: window.VildaGrowthHistory.tempoMeasurements(payload)
      .map(p => [p.ageMonths, p.uid ?? null, p.ghId ?? null, p.height, p.boneAgeYears ?? null]),
    historia: zdarzenia.filter(e => e.type === 'measurement')
      .map(e => [e.ageMonths, uid(e.uid), e.height, e.growthVelocity ?? null, e.boneAgeYears ?? null]),
    obserwacje: zdarzenia.filter(e => e.type === 'observation').map(e => [e.observationType, e.linkedAgeMonths ?? null, e.title]),
  };
}, id);
const posortowane = rows => [...rows].sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));

// Zakładka Historia w Karcie: wpisy „Pomiar” (tekst bez daty wyliczonej, z wiekiem i wymiarami).
async function historiaUi(frame) {
  const card = frame.locator('.vhome-native-patient-card');
  await card.getByRole('tab', { name: 'Historia', exact: true }).click();
  const list = frame.locator('.vilda-patient-timeline-list');
  await expect(list).toBeVisible();
  const wpisy = await stabilnie(() => list.evaluate(el => [...el.children]
    .map(c => (c.textContent || '').replace(/\s+/g, ' ').trim()).filter(t => /PomiarWzrost/.test(t))
    .map(t => t.replace(/⋮$/, ''))), w => w.length > 0);
  await card.getByRole('tab', { name: 'Status', exact: true }).click();
  await expect(frame.locator(STAT).first()).toBeVisible();
  return wpisy;
}
const wiekWpisu = t => t.split(' · ')[0];

async function karta(frame, id, { tempo = null } = {}) {
  await openPatientOverview(frame, id);
  await expect(frame.locator('.vhome-native-patient-card')).toHaveAttribute('data-home-patient-id', id);
  await expect(frame.locator(STAT).first()).toBeVisible();
  if (tempo) {
    await expect.poll(async () => kafel(await kafelki(frame), 'Tempo wzrastania')?.wartosc ?? null, { timeout: 30_000 }).toBe(tempo);
  }
  const tiles = await stabilnie(() => kafelki(frame), t => t.some(x => x.etykieta === 'Wzrost'));
  const historia = await historiaUi(frame);
  return { tiles, tempo: kafel(tiles, 'Tempo wzrastania'), sds: kafel(tiles, 'SDS tempa'), historiaUi: historia,
    ...(await sejf(frame, id)) };
}

// ---------- Analiza (mostek Gabinetu) i porównanie wizyt PRO ----------
const analizaStan = frame => frame.evaluate(() => {
  const txt = el => (el ? (el.innerText || el.textContent || '') : '').replace(/\s+/g, ' ').trim();
  const a = window.advancedGrowthData || {};
  const podsumowanie = txt(document.getElementById('currentSummaryCard'));
  return {
    wiersze: [...document.querySelectorAll('#advMeasurements .measure-row')]
      .map(r => [Number(r.querySelector('.adv-age-years')?.value) * 12 + Number(r.querySelector('.adv-age-months')?.value || 0),
        r.querySelector('.adv-height')?.value, r.getAttribute('data-gh-id'), r.getAttribute('data-measurement-uid')])
      .filter(r => r[1]),
    tempo: a.growthVelocity ?? null,
    kartaTempa: txt(document.getElementById('vhomeGrowth-velocity')),
    tempoPodsumowania: (podsumowanie.match(/Tempo wzrastania: .*?(?= SDS tempa:| Ocena:| MPH:|$)/) || [''])[0].trim(),
    sdsPodsumowania: (podsumowanie.match(/SDS tempa: .*?(?= Ocena:| MPH:|$)/) || [''])[0].trim(),
  };
});

const porownanieModel = (frame, id) => frame.evaluate(async pid => {
  const rows = await window.VildaVault.getPatientVisits(pid);
  const encounter = window.VildaHomeEncounter.state(pid);
  const draft = encounter.mode !== 'browse' ? window.VildaDataImportExport.captureCurrentUserDataReadOnly() : null;
  // Te same dane wejściowe co karta #vhomeVisitComparison (vilda_home_visit_comparison.js, update()).
  const pair = window.VildaHomeVisitComparisonModel.select(pid, rows, encounter, draft);
  return { tryb: encounter.mode, pomiary: pair.measurements.map(m => [m.ageMonths, m.uid ?? null, m.source, m.height, m.dateISO ?? null]) };
}, id);

async function analiza(frame, id, { tempo = null } = {}) {
  await openVisitAnalysis(frame, 'restore');
  if (tempo != null) await expect.poll(async () => (await analizaStan(frame)).tempo, { timeout: 30_000 }).not.toBeNull();
  const stan = await stabilnie(() => analizaStan(frame), s => s.wiersze.length > 0);
  const card = frame.locator('#vhomeVisitComparison');
  await expect(card).toBeVisible();
  const model = await stabilnie(() => porownanieModel(frame, id));
  // Wybór „Inny pomiar” pokazuje te same pomiary co model; bez pomiarów przełącznik jest ukryty.
  const other = card.getByRole('button', { name: 'Inny pomiar', exact: true });
  let opcje = [];
  if (await other.isVisible()) {
    await other.click();
    const picker = frame.getByRole('dialog', { name: 'Wybierz pomiar', exact: true });
    await expect(picker).toBeVisible();
    opcje = await picker.locator('.vcomp-option').allTextContents();
    opcje = opcje.map(t => t.replace(/\s+/g, ' ').trim());
    await (typeof frame.page === 'function' ? frame.page() : frame).keyboard.press('Escape');
    await expect(picker).toBeHidden();
  }
  return { ...stan, porownanie: model.pomiary, opcjePorownania: opcje, tryb: model.tryb };
}

// ---------- Oczekiwania przypadku 1 ----------
function sprawdzKarte1(k, uid) {
  expect(k.tempo).toEqual({ wartosc: '6,5 cm/rok', podpisy: ['z 12 mies. · wg wieku'] });
  expect(k.sds).not.toBeNull();
  // Sejf: jeden punkt tempa na miesiąc, ręczna kopia zastępuje dawny punkt GH w każdej kolejności.
  expect(k.punkty).toEqual(GH.map(p => [ageM(p), uid(p), null, p.height, null]));
  // Historia (dane): jedna obserwacja na miesiąc, bez kopii punktu GH, z tempem przy każdym wierszu poza pierwszym.
  expect(k.historia.map(r => r[0])).toEqual([138, 132, 126, 120]);
  expect(k.historia.some(r => /^gh-/.test(r[1] ?? ''))).toBe(false);
  expect(k.historia.slice(0, 3).every(r => Number.isFinite(r[3]))).toBe(true);
  // Historia (zakładka): jeden wpis „Pomiar” na miesiąc wieku.
  expect(k.historiaUi.map(wiekWpisu)).toEqual(['11 lat 6 mies.', '11 lat', '10 lat 6 mies.', '10 lat']);
}
function sprawdzAnalize1(a, uid) {
  expect(a.tempo).toBeCloseTo(6.5, 8);
  expect(a.kartaTempa).toMatch(/^6,5\s*cm\/rok$/);
  expect(a.tempoPodsumowania).toContain('Tempo wzrastania: 6,5 cm/rok');
  // W każdym miesiącu jeden wiersz Analizy, bez wiersza punktu GH.
  expect(a.wiersze).toEqual(GH.map(p => [ageM(p), String(p.height), null, uid(p)]));
  // Porównanie wizyt PRO: jeden pomiar na miesiąc wieku.
  expect(a.porownanie.map(r => r[0])).toEqual([132, 126, 120]);
  expect(a.opcjePorownania).toHaveLength(a.porownanie.length);
}
// Kopie z UID m-visit-… (kopie archiwalnych wizyt) model porównania pomija, gdy nie ma takiej wizyty
// (vilda_home_visit_comparison_model.js: „An archived visit copy cannot resurrect a removed visit”). Punkt leczenia
// jest osobnym zapisem tego pomiaru, więc porównanie proponuje go pod identyfikatorem punktu, jak przed tą regułą.
const POROWNANIE_UID = [[132, 'gh-fikc-3', 'history', 134.8, null], [126, 'gh-fikc-2', 'history', 131.5, null],
  [120, 'gh-fikc-1', 'history', 128, null]];
const POROWNANIE_BEZ_UID = [[132, null, 'history', 134.8, null], [126, null, 'history', 131.5, null], [120, null, 'history', 128, null]];

const PRZYPADEK1 = [
  { imie: 'Ala', opis: 'kopie z UID, kolejność punktów 1-2-3', rows: kopie(p => ({ uid: uidWizyty(p) })), gh: GH, uid: uidWizyty, por: POROWNANIE_UID },
  { imie: 'Ola', opis: 'kopie z UID, kolejność punktów 3-2-1', rows: kopie(p => ({ uid: uidWizyty(p) })), gh: [...GH].reverse(), uid: uidWizyty, por: POROWNANIE_UID },
  { imie: 'Ela', opis: 'kopie bez UID, kolejność punktów 1-2-3', rows: kopie(), gh: GH, uid: () => null, por: POROWNANIE_BEZ_UID },
  { imie: 'Iza', opis: 'kopie bez UID, kolejność punktów 3-2-1', rows: kopie(), gh: [...GH].reverse(), uid: () => null, por: POROWNANIE_BEZ_UID },
];

// ---------- Oczekiwania przypadku 2 ----------
// Kolejność nie zmienia żadnego wyniku. Z reguły: wiersz m-review-fikc-2 należy do punktu z jego UID, więc dawny punkt
// nie ma wolnego wiersza i zostaje osobnym pomiarem z własnym wiekiem kostnym; wiersz wieku kostnego nie przejmuje.
function sprawdzRegule2(k) {
  expect(k.punkty.find(p => p[1] === 'm-review-fikc-2')).toEqual([126, 'm-review-fikc-2', null, 131.5, null]);
  expect(k.punkty.find(p => p[2] === 'fikc-2-dawny')).toEqual([126, 'gh-fikc-2-dawny', 'fikc-2-dawny', 131.5, 9.5]);
  expect(k.punkty.some(p => p[2] === 'fikc-2-uid' || p[1] === 'gh-fikc-2-uid')).toBe(false);
}
const widokKarty2 = k => ({ tiles: k.tiles, punkty: posortowane(k.punkty), historia: k.historia, obserwacje: k.obserwacje,
  historiaUi: k.historiaUi });
const widokAnalizy2 = a => ({ wiersze: posortowane(a.wiersze), tempo: a.tempo, kartaTempa: a.kartaTempa,
  tempoPodsumowania: a.tempoPodsumowania, sdsPodsumowania: a.sdsPodsumowania, porownanie: a.porownanie, opcje: a.opcjePorownania });

const PRZYPADEK2 = [{ imie: 'Ula', opis: 'punkt z UID przed dawnym', gh: PRZEGLAD_A },
  { imie: 'Ewa', opis: 'dawny punkt przed punktem z UID', gh: PRZEGLAD_B }];

async function utworz(page, lista, rows = null) {
  const frame = await createFictionalAccount(page);
  const ids = [];
  for (const p of lista) ids.push(await zapisz(frame, pacjentka({ imie: p.imie, rows: rows || p.rows, gh: p.gh })));
  return { frame, ids };
}

test('przypadek 1: Karta pacjenta, Historia, Analiza i porównanie wizyt PRO nie zależą od kolejności dawnych punktów GH', async ({ page }) => {
  const { frame, ids } = await utworz(page, PRZYPADEK1);
  const wyniki = [];
  for (const [i, p] of PRZYPADEK1.entries()) {
    const k = await karta(frame, ids[i], { tempo: '6,5 cm/rok' });
    notuj(`Karta ${p.opis}`, { tempo: k.tempo, sds: k.sds, punkty: k.punkty, historia: k.historia, historiaUi: k.historiaUi });
    sprawdzKarte1(k, p.uid);
    const a = await analiza(frame, ids[i], { tempo: 6.5 });
    notuj(`Analiza ${p.opis}`, a);
    sprawdzAnalize1(a, p.uid);
    expect(a.porownanie).toEqual(p.por);
    wyniki.push({ k: widokKarty2(k), a: widokAnalizy2(a) });
  }
  // Ta sama treść w obu kolejnościach.
  expect(wyniki[1]).toEqual(wyniki[0]);
  expect(wyniki[3]).toEqual(wyniki[2]);
});

// Test porównuje obie kolejności między sobą; nie przesądza, czy tempo ma być policzone. Obserwowane wartości
// (kafelki, punkty tempa, Historia, Analiza, porównanie) trafiają do adnotacji „obserwacja” raportu.
test('przypadek 2 (przegląd #1371): zamiana punktu z UID i dawnego punktu z wiekiem kostnym daje identyczny wynik', async ({ page }) => {
  const { frame, ids } = await utworz(page, PRZYPADEK2, RECZNE_PRZEGLAD);
  const wyniki = [];
  for (const [i, p] of PRZYPADEK2.entries()) {
    const k = await karta(frame, ids[i]);
    notuj(`Karta ${p.opis}`, { tempo: k.tempo, sds: k.sds, punkty: k.punkty, historia: k.historia, historiaUi: k.historiaUi,
      obserwacje: k.obserwacje });
    sprawdzRegule2(k);
    const a = await analiza(frame, ids[i]);
    notuj(`Analiza ${p.opis}`, a);
    wyniki.push({ k: widokKarty2(k), a: widokAnalizy2(a) });
  }
  expect(wyniki[1].k).toEqual(wyniki[0].k);
  expect(wyniki[1].a).toEqual(wyniki[0].a);
});

// Zapis wizyty przez aplikację: Analiza z mostkiem Gabinetu, zmiana masy na 29,6 kg (bez zmiany formularz jest
// „zapisany” i zapis nie tworzy rewizji), „Zapisz” i „Zakończ wizytę”, potem ponowne otwarcie Karty, Historii
// i porównania wizyt, a na końcu to samo po odświeżeniu strony (F5).
async function zapiszWizyte(page, frame, id, p) {
  await openPatientOverview(frame, id);
  await openVisitAnalysis(frame, 'restore');
  await frame.locator('#weight').fill('29.6');
  await frame.locator('#weight').blur();
  await frame.waitForFunction(() => window.VildaDataImportExport.getSaveReadiness().ready &&
    window.VildaSaveStatusIndicator.getCurrentDecision().state === 'dirty');
  const saved = await saveVisit(page, frame, id);
  expect(saved.rev).toBe(1);
  expect(saved.payload.user.weight).toBe(29.6);
  // Zapis nie przestawia punktów ani nie dopisuje wierszy z punktów GH do historii.
  expect(saved.payload.ghTherapyPoints.map(x => x.id)).toEqual(p.gh.map(x => x.id));
  expect(saved.payload.advanced.data.measurements.map(r => [r.ageMonths, r.uid ?? null, r.ghId ?? null]))
    .toEqual((p.rows || RECZNE_PRZEGLAD).map(r => [r.ageMonths, r.uid ?? null, null]));
}

test('przypadek 1 po zapisie wizyty i po F5: obie kolejności nadal dają 6,5 cm/rok i jeden pomiar na miesiąc', async ({ page }) => {
  const lista = [PRZYPADEK1[0], PRZYPADEK1[1]];
  const { frame, ids } = await utworz(page, lista);
  for (const [i, p] of lista.entries()) await zapiszWizyte(page, frame, ids[i], p);
  for (const etap of ['po zapisie', 'po F5']) {
    if (etap === 'po F5') {
      await page.reload({ waitUntil: 'load' });
      await readyForPatient(page);
    }
    const wyniki = [];
    for (const [i, p] of lista.entries()) {
      const k = await karta(frame, ids[i], { tempo: '6,5 cm/rok' });
      notuj(`Karta ${etap}, ${p.opis}`, { tempo: k.tempo, sds: k.sds, rev: k.rev, punkty: k.punkty, historia: k.historia });
      expect(k.rev).toBe(1);
      sprawdzKarte1(k, p.uid);
      const a = await analiza(frame, ids[i], { tempo: 6.5 });
      notuj(`Analiza ${etap}, ${p.opis}`, a);
      sprawdzAnalize1(a, p.uid);
      expect(a.porownanie).toEqual(p.por);
      wyniki.push({ k: widokKarty2(k), a: widokAnalizy2(a) });
    }
    expect(wyniki[1]).toEqual(wyniki[0]);
  }
});

test('przypadek 2 po zapisie wizyty i po F5: obie kolejności nadal dają identyczny wynik', async ({ page }) => {
  const { frame, ids } = await utworz(page, PRZYPADEK2, RECZNE_PRZEGLAD);
  for (const [i, p] of PRZYPADEK2.entries()) await zapiszWizyte(page, frame, ids[i], p);
  for (const etap of ['po zapisie', 'po F5']) {
    if (etap === 'po F5') {
      await page.reload({ waitUntil: 'load' });
      await readyForPatient(page);
    }
    const wyniki = [];
    for (const [i, p] of PRZYPADEK2.entries()) {
      const k = await karta(frame, ids[i]);
      notuj(`Karta ${etap}, ${p.opis}`, { tempo: k.tempo, sds: k.sds, rev: k.rev, punkty: k.punkty, historia: k.historia });
      expect(k.rev).toBe(1);
      sprawdzRegule2(k);
      const a = await analiza(frame, ids[i]);
      notuj(`Analiza ${etap}, ${p.opis}`, a);
      wyniki.push({ k: widokKarty2(k), a: widokAnalizy2(a) });
    }
    expect(wyniki[1].k).toEqual(wyniki[0].k);
    expect(wyniki[1].a).toEqual(wyniki[0].a);
  }
});
