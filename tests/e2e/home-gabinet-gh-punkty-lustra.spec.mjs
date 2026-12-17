// P-GH-DO-KARTY etap 4a, rata 3 (P-GH-PUNKTY-KARTA), decyzje właściciela z 2026-12-04: 10 A — kopia pomiaru punktu
// w historii pomiarów (payload.intake.history) poprawiana w tym samym zapisie co
// punkt, w obu kanałach (otwarta wizyta: dane okna Startu; „Tylko odczyt”: ładunek poprawki); 12 A — punkt w miesiącu wieku
// z innym pomiarem odmawiany. Fikstura jak sonda K0: punkty 9;3–12;3 bez pokrycia w pomiarach, zwykła wizyta 13;5
// (zapisuje kopie punktów w historii), potem zmiana w Karcie; sprawdzenie zapisanego wiersza, osi czasu Karty,
// kalkulatora spożycia w kolejnej wizycie i braku okna „Ktoś inny zmienił ten rekord”. Wszystkie osoby, pomiary i punkty
// leczenia są fikcyjne; sejf efemeryczny.
import { expect, test } from '../support/test-czas.mjs';
import { openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import {
  BLOCK, DIALOG, HEADER, NATIVE, point, setup, newVisit, editVisit, openTreatment, encounter, quiet, measure, fill, openEdit,
  openRetro, historyRows, finishVisit, analysis
} from '../support/gh-punkty-karta-r3.mjs';

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' }, viewport: { width: 1440, height: 1000 },
  chwila: '2026-12-03T10:00:00Z' });
test.setTimeout(300_000);

const POINTS = [point('fikc-lu-1', 'start', 9, 3, 26, 130, 0.8), point('fikc-lu-2', 'continue', 10, 3, 29, 136, 0.9),
  point('fikc-lu-3', 'continue', 11, 3, 33, 142, 1.0), point('fikc-lu-4', 'continue', 12, 3, 38, 149, 1.1)];
// Punkt z pomiaru zapisanej wizyty (17.06.2026, 13 l. 0 mies., 158 cm, 46 kg — fikstura) — prawdziwy pomiar.
const Z_WIZYTY = point('fikc-lu-5', 'continue', 13, 0, 46, 158, 1.2);
const KONFLIKT = 'Ktoś inny zmienił ten rekord po wczytaniu danych';
const STATUS = `${BLOCK} .vpt-ghp-status`;

// Historia pomiarów najnowszej wizyty: [miesiąc wieku, wzrost, masa] z intake.history i ręcznej historii PRO.
const historia = (frame, id) => frame.evaluate(async patientId => {
  const rows = await window.VildaVault.getPatientVisits(patientId);
  const row = window.VildaHomeVisitComparisonModel.latest(patientId, rows), p = row.payload || {};
  const krotko = list => (Array.isArray(list) ? list : []).map(r => [r.ageMonths, r.height, r.weight]);
  return { intake: krotko(p.intake && p.intake.history), advanced: krotko(p.advanced?.data?.measurements),
    basic: Object.hasOwn(p, 'growthBasic'),
    points: (p.ghTherapyPoints || []).map(x => x.id) };
}, id);
const wMiesiacu = (h, m) => ({ intake: h.intake.filter(r => r[0] === m), basic: h.basic });

// Po odłączeniu punktu GH przechowany wpis PRO należy do konkretnej
// wcześniejszej wizyty, także gdy bieżąca miała identyczny pomiar.
async function sprawdzPomiarWizyty(frame, id, punktId, miesiace) {
  const { zrodla, wpisy } = await frame.evaluate(async ({ id, punktId, miesiace }) => {
    const wizyty = await window.VildaVault.getPatientVisits(id);
    const obecna = window.VildaHomeVisitComparisonModel.latest(id, wizyty);
    const zrodla = wizyty.filter(v => {
      const { user, ghTherapyPoints } = v.payload;
      return v.visitId !== obecna.visitId && user.age * 12 + user.ageMonths === miesiace &&
        ghTherapyPoints.some(p => p.id === punktId && p.height === user.height && p.weight === user.weight);
    }).map(({ visitId, payload: {user} }) => ({
      uid: user.measurementUid || 'm-visit-' + visitId, dateISO: user.measuredAtISO, height: user.height, weight: user.weight
    }));
    const wpisy = obecna.payload.advanced.data.measurements.filter(r => r.ageMonths === miesiace)
      .map(({uid, dateISO, height, weight}) => ({uid, dateISO, height, weight}));
    return { zrodla, wpisy };
  }, { id, punktId, miesiace });
  expect(zrodla).toHaveLength(1);
  expect(wpisy).toEqual(zrodla);
}

// Zapis i zakończenie otwartej wizyty („Zapisz zmiany” albo „Zakończ wizytę”, aż do „Tylko odczyt”); każde okno konfliktu
// zapisu („Ktoś inny zmienił ten rekord…”) trafia do listy i kończy test porażką w miejscu wywołania.
async function zakoncz(frame, id) {
  const konflikty = [];
  for (let krok = 0; krok < 5; krok += 1) {
    const s = await encounter(frame, id);
    if (s.mode === 'browse' && !s.busy) break;
    await frame.locator(HEADER).getByRole('button', { name: /^(Zapisz zmiany|Zakończ wizytę)$/ }).click();
    await expect.poll(async () => {
      const okno = frame.getByRole('alertdialog', { name: KONFLIKT });
      if (await okno.isVisible().catch(() => false)) {
        konflikty.push((await okno.innerText()).split('\n').filter(l => /gdzie indziej:/.test(l)).join(' | '));
        await okno.getByRole('button', { name: 'Anuluj zapis', exact: true }).click();
        return 'konflikt';
      }
      return frame.evaluate(patientId => !window.VildaHomeEncounter.state(patientId).busy
        && window.VildaSaveStatusIndicator.getCurrentDecision().ready ? 'gotowe' : 'czeka', id);
    }, { timeout: 40_000 }).not.toBe('czeka');
    expect(konflikty, 'okno „Ktoś inny zmienił ten rekord”').toEqual([]);
  }
  await expect.poll(async () => (await encounter(frame, id)).mode, { timeout: 30_000 }).toBe('browse');
  await quiet(frame, id);
}

// Pacjent z punktami i zwykłą wizytą 13;5 (160,4 cm, 47,6 kg): po niej historia wizyty ma kopie punktów (9;3–12;3).
// Kanał „odczyt” (imię z końcówką „-odczyt”): wariant modułu z kanałem „poprawka” (R-01, DECYZJE.zmianyPozaWizyta = true).
// Krok 3 (R-02): po zwykłej wizycie punkty są też w wcześniejszej wizycie (także dla edycji najnowszej), a w otwartej wizycie
// takie punkty się unieważnia — kopie pomiaru przy usuwaniu sprawdzamy na wariancie bez unieważniania.
async function przygotuj(page, imie, punkty = POINTS) {
  const { frame, id } = await setup(page, { points: punkty, firstName: imie, kanalPoprawki: imie.endsWith('-odczyt'),
    usuwanieWczesniejszych: true });
  await newVisit(frame, id);
  await finishVisit(frame, id);
  await quiet(frame, id);
  const h = await historia(frame, id);
  expect(wMiesiacu(h, 135), 'kopia punktu 11;3 po zwykłej wizycie').toEqual({ intake: [[135, 142, 33]], basic: false });
  return { frame, id };
}
// Kanał: 'nowa' (nowa wizyta, ten sam pomiar 13;5 co zwykła wizyta), 'edycja' (edycja najnowszej), 'odczyt' („Tylko odczyt”
// najnowszej — kanał „poprawka”).
async function otworzKanal(frame, id, kanal) {
  if (kanal === 'nowa') await newVisit(frame, id);
  else if (kanal === 'edycja') await editVisit(frame, id);
  else await openTreatment(frame);
  await expect(frame.locator(BLOCK).getByRole('button', { name: 'Dodaj punkt wsteczny' })).toBeEnabled({ timeout: 20_000 });
}
// Po zamknięciu okna: wynik w bloku (aktor zapisu wizyty albo przeładowanie po poprawce), potem — w otwartej wizycie —
// sprawdzenie izolacji formularza PRO przed zakończeniem wizyty.
async function domknij(frame, id, kanal, wynik) {
  await expect(frame.locator(DIALOG)).toHaveCount(0);
  await expect(frame.locator(STATUS)).toHaveText(wynik, { timeout: 30_000 });
  if (kanal === 'odczyt') return;
  expect(await frame.evaluate(() => ({
    dane: Object.hasOwn(window, 'basicGrowthData'), formularz: !!document.querySelector('#basicGrowthMeasurements'),
    przeliczenie: typeof window.calculateBasicGrowth
  }))).toEqual({dane: false, formularz: false, przeliczenie: 'undefined'});
  await zakoncz(frame, id);
}
// 4c-3 (decyzja 4, 2026-12-10): nowa wizyta kończy komunikat jak edycja wizyty.
const zakonczenie = () => ' Wskaźniki przeliczone.';

// Oś czasu Karty: wpisy z nagłówkiem „{wiek} · {data}” — pomiary („Wzrost … · Waga …”) i liczba zdarzeń „Leczenie rhGH”.
async function osCzasu(frame) {
  await frame.locator(HEADER).getByRole('tab', { name: 'Przegląd', exact: true }).click();
  await expect(frame.locator(NATIVE)).toBeVisible();
  await frame.locator(`${NATIVE} .vhome-b1-nav [data-tab="timeline"]`).click();
  const panel = frame.locator(`${NATIVE} .vilda-patient-tab-content[data-tab="timeline"]`);
  await expect(panel).toContainText('Leczenie rhGH', { timeout: 15_000 });
  const linie = (await panel.innerText()).split('\n').map(l => l.trim());
  const wpisy = [];
  for (const l of linie) {
    if (/^\d+ lat(?: \d+ mies\.)? · (?:\d\d-\d\d-\d{4}|brak daty pomiaru)$/.test(l)) { wpisy.push({ naglowek: l, pomiary: [], leczenie: 0 }); continue; }
    const ost = wpisy[wpisy.length - 1];
    if (!ost) continue;
    if (/^Wzrost .* cm · Waga .* kg$/.test(l)) ost.pomiary.push(l);
    if (l === 'Leczenie rhGH') ost.leczenie += 1;
  }
  return wpisy;
}
const wpisyWieku = (wpisy, wiek) => {
  const tu = wpisy.filter(w => w.naglowek.startsWith(wiek + ' · '));
  return { pomiary: tu.flatMap(w => w.pomiary), leczenie: tu.reduce((s, w) => s + w.leczenie, 0) };
};
// Kalkulator „Szacowane spożycie energii” (narzędzie Gabinetu) w otwartej wizycie: wiersze historii z nazwą grupy.
async function kalkulatorSpozycia(frame) {
  const narzedzia = frame.locator('#vhomeOtherToolsToggle');
  if (await narzedzia.getAttribute('aria-expanded') === 'false') await narzedzia.click();
  await frame.locator('[data-home-tool="intake"]').click();
  const calc = frame.locator('#vhomeToolDialog').frameLocator('iframe[data-home-tool-draft]');
  await expect(calc.locator('.intake-ht').first()).toBeAttached({ timeout: 15_000 });
  let wiersze = [];
  await expect.poll(async () => {
    wiersze = await calc.locator('[role="group"]').evaluateAll(gs => gs.filter(g => g.querySelector('.intake-ht')).map(g => ({
      grupa: g.getAttribute('aria-label') || (g.getAttribute('aria-labelledby')
        && document.getElementById(g.getAttribute('aria-labelledby'))?.textContent.trim()) || '',
      v: ['.intake-ageY', '.intake-ageM', '.intake-ht', '.intake-wt'].map(s => g.querySelector(s)?.value) })));
    return wiersze.some(w => w.grupa === 'Pomiar z leczenia GH');
  }, { timeout: 15_000 }).toBe(true);
  await frame.locator('#vhomeToolDialog .vhome-dialog-cancel').click();
  await expect(frame.locator('#vhomeToolDialog')).toBeHidden();
  return wiersze;
}
// Kolejna nowa wizyta (ten sam pomiar 13;5): kalkulator spożycia, zapis i zakończenie bez okna konfliktu.
async function kolejnaWizyta(frame, id) {
  await openVisitAnalysis(frame, 'new');
  await quiet(frame, id);
  await measure(frame, '160.4', '47.6');
  await quiet(frame, id);
  const kalk = await kalkulatorSpozycia(frame);
  await zakoncz(frame, id);
  return kalk;
}
// Zmiana najnowszej wizyty prosto w sejfie strony: dodatkowe wiersze historii (intake.history) — jak ręczny
// wiersz wzrastania spoza karty zaawansowanej (dane fikcyjne).
const dopiszWierszHistorii = (frame, id, wiersz) => frame.evaluate(async ({ patientId, wiersz }) => {
  const rows = await window.VildaVault.getPatientVisits(patientId);
  const row = window.VildaHomeVisitComparisonModel.latest(patientId, rows), payload = structuredClone(row.payload);
  payload.intake.history.push({ ...wiersz });
  await window.VildaVault.updateSnapshotPayload(patientId, row.snapshotId, payload,
    { expectedVisit: { patientId, snapshotId: row.snapshotId, visitId: row.visitId, revision: row.rev,
      contentDigest: await window.VildaVault.visitContentDigest(row.payload), isCurrent: () => true } });
}, { patientId: id, wiersz });

// WK6 w. 5–6 (decyzja właściciela 2026-12-11): konkretny wiek zamiast „w tym miesiącu wieku”.
const TEKST_HISTORIA = (w, h, m) => `W wieku ${w} pacjent ma już pomiar ${h} cm, ${m} kg. Wybierz go z historii pomiarów albo zmień wiek.`;
const TEKST_WPISZ = (w, h, m) => `W wieku ${w} pacjent ma już pomiar ${h} cm, ${m} kg. Wpisz te same wartości albo zmień wiek.`;
const ZDANIE_KOPII = 'Pomiar 142,0 cm, 33,0 kg z 11 l. 3 mies. zniknie też z historii pomiarów.';

for (const kanal of ['nowa', 'edycja', 'odczyt']) {
  test(`10 A (a), ${kanal}: edycja wzrostu i masy punktu bez pokrycia — jedna kopia z nowymi wartościami; oś czasu, kalkulator spożycia i kolejna wizyta bez konfliktu`, async ({ page }) => {
    const { frame, id } = await przygotuj(page, `Lustro-Edycja-${kanal}`);
    await otworzKanal(frame, id, kanal);
    const dialog = await openEdit(frame, 'fikc-lu-3');
    await fill(dialog, { wzrost: '143,7', masa: '34,6' });
    await dialog.getByRole('button', { name: 'Zapisz zmiany' }).click();
    await domknij(frame, id, kanal, `Zapisano zmiany punktu „Kontynuacja leczenia” (11 l. 3 mies., 1,0 mg/d).${zakonczenie()}`);
    expect(wMiesiacu(await historia(frame, id), 135)).toEqual({ intake: [[135, 143.7, 34.6]], basic: false });
    const wpisy = await osCzasu(frame);
    const wiek = wpisyWieku(wpisy, '11 lat 3 mies.');
    expect(wiek).toEqual({ pomiary: ['Wzrost 143.7 cm · Waga 34.6 kg'], leczenie: 1 });
    // Nowa wizyta: drugi jawny pomiar 160,4 / 47,6 w tym samym dniu.
    // Dwa wpisy z osobnych wizyt, ale jeden punkt do obliczeń tempa.
    const liczbaWizytZPomiarem = kanal === 'nowa' ? 2 : 1;
    expect(wpisy.flatMap(w => w.pomiary)).toHaveLength(9 + liczbaWizytZPomiarem);
    expect(wpisy.filter(w => w.naglowek === '13 lat · 17-06-2026').flatMap(w => w.pomiary))
      .toEqual(['Wzrost 158 cm · Waga 46 kg']);
    const potwierdzenie = await frame.evaluate(async id => {
      const {VildaVault: vault} = window;
      const timeline = await vault.listPatientTimelineEvents(id);
      const wizyty = await vault.getPatientVisits(id);
      const pomiar = p => p?.height === 160.4 && p?.weight === 47.6;
      return {
        zWizyt: wizyty.filter(v => pomiar(v.payload?.user)).map(v => 'm-visit-' + v.visitId).sort(),
        zHistorii: timeline.filter(e => e.type === 'measurement' && pomiar(e)).map(e => e.uid).sort(),
        doObliczen: timeline.clinicalMeasurements.filter(pomiar).length,
        razem: timeline.clinicalMeasurements.length,
      };
    }, id);
    expect(new Set(potwierdzenie.zWizyt).size).toBe(liczbaWizytZPomiarem);
    expect(potwierdzenie.zHistorii).toEqual(potwierdzenie.zWizyt);
    expect(potwierdzenie.doObliczen).toBe(1);
    expect(potwierdzenie.razem).toBe(10);
    const kalk = await kolejnaWizyta(frame, id);
    const w113 = kalk.filter(w => w.v[0] === '11' && w.v[1] === '3');
    expect(w113).toEqual([{ grupa: 'Pomiar z leczenia GH', v: ['11', '3', '143.7', '34.6'] }]);
    expect(kalk.filter(w => w.grupa === 'Pomiar historyczny' && w.v[2] === '142')).toEqual([]);
    expect(wMiesiacu(await historia(frame, id), 135)).toEqual({ intake: [[135, 143.7, 34.6]], basic: false });
  });
}

for (const kanal of ['nowa', 'odczyt']) {
  test(`10 A (b), ${kanal}: zmiana wieku punktu — kopia przechodzi do nowego miesiąca, w starym nic`, async ({ page }) => {
    const { frame, id } = await przygotuj(page, `Lustro-Wiek-${kanal}`);
    await otworzKanal(frame, id, kanal);
    const dialog = await openEdit(frame, 'fikc-lu-3');
    await fill(dialog, { miesiace: '6' });
    await dialog.getByRole('button', { name: 'Zapisz zmiany' }).click();
    await domknij(frame, id, kanal, `Zapisano zmiany punktu „Kontynuacja leczenia” (11 l. 6 mies., 1,0 mg/d).${zakonczenie()}`);
    const h = await historia(frame, id);
    expect(wMiesiacu(h, 135)).toEqual({ intake: [], basic: false });
    expect(wMiesiacu(h, 138)).toEqual({ intake: [[138, 142, 33]], basic: false });
    const wpisy = await osCzasu(frame);
    expect(wpisyWieku(wpisy, '11 lat 3 mies.')).toEqual({ pomiary: [], leczenie: 0 });
    expect(wpisyWieku(wpisy, '11 lat 6 mies.')).toEqual({ pomiary: ['Wzrost 142 cm · Waga 33 kg'], leczenie: 1 });
  });
}

for (const kanal of ['edycja', 'odczyt']) {
  test(`10 A (c), ${kanal}: usunięcie punktu bez pokrycia — zdanie o kopii w pasku potwierdzenia, kopia znika z obu pól`, async ({ page }) => {
    const { frame, id } = await przygotuj(page, `Lustro-Usun-${kanal}`);
    await otworzKanal(frame, id, kanal);
    const dialog = await openEdit(frame, 'fikc-lu-3');
    await dialog.getByRole('button', { name: 'Usuń punkt' }).click();
    const bar = dialog.getByRole('alertdialog');
    await expect(bar).toHaveAccessibleDescription(`Usunąć punkt „Kontynuacja leczenia”, 11 l. 3 mies.? Wskaźniki zostaną przeliczone. ${ZDANIE_KOPII}`);
    await expect(bar.locator('.vpt-ghp-confirm-text')).toHaveText(`Usunąć punkt „Kontynuacja leczenia”, 11 l. 3 mies.? Wskaźniki zostaną przeliczone. ${ZDANIE_KOPII}`);
    await bar.getByRole('button', { name: 'Usuń punkt' }).click();
    await domknij(frame, id, kanal, 'Usunięto punkt „Kontynuacja leczenia” (11 l. 3 mies.). Wskaźniki przeliczone.');
    const h = await historia(frame, id);
    expect(h.points).toEqual(['fikc-lu-1', 'fikc-lu-2', 'fikc-lu-4']);
    expect(wMiesiacu(h, 135)).toEqual({ intake: [], basic: false });
    expect(wpisyWieku(await osCzasu(frame), '11 lat 3 mies.')).toEqual({ pomiary: [], leczenie: 0 });
  });
}

for (const kanal of ['nowa', 'odczyt']) {
  test(`10 A (d), ${kanal}: usunięcie punktu z pomiaru zapisanej wizyty — bez zdania o kopii, pomiar zostaje jako zwykły`, async ({ page }) => {
    const { frame, id } = await przygotuj(page, `Lustro-Prawdziwy-${kanal}`, [...POINTS, Z_WIZYTY]);
    expect(wMiesiacu(await historia(frame, id), 156)).toEqual({ intake: [[156, 158, 46]], basic: false });
    await otworzKanal(frame, id, kanal);
    const dialog = await openEdit(frame, 'fikc-lu-5');
    await dialog.getByRole('button', { name: 'Usuń punkt' }).click();
    const bar = dialog.getByRole('alertdialog');
    await expect(bar).toHaveAccessibleDescription('Usunąć punkt „Kontynuacja leczenia”, 13 l. 0 mies.? Wskaźniki zostaną przeliczone.');
    await bar.getByRole('button', { name: 'Usuń punkt' }).click();
    await domknij(frame, id, kanal, `Usunięto punkt „Kontynuacja leczenia” (13 l. 0 mies.).${zakonczenie()}`);
    const h = await historia(frame, id);
    expect(h.points).not.toContain('fikc-lu-5');
    await sprawdzPomiarWizyty(frame, id, 'fikc-lu-5', 156);
    expect(wMiesiacu(h, 156)).toEqual({ intake: [[156, 158, 46]], basic: false });
    expect(wpisyWieku(await osCzasu(frame), '13 lat')).toEqual({ pomiary: ['Wzrost 158 cm · Waga 46 kg'], leczenie: 0 });
  });
}

for (const kanal of ['odczyt', 'nowa']) {
  test(`12 A (e), ${kanal}: punkt wsteczny w miesiącu z innym pomiarem wizyty — odmowa z tekstem zatwierdzonym; wybór z historii — zapis`, async ({ page }) => {
    const { frame, id } = await przygotuj(page, `Kolizja-Wizyta-${kanal}`);
    await otworzKanal(frame, id, kanal);
    const dialog = await openRetro(frame);
    await fill(dialog, { lata: '13', miesiace: '0', wzrost: '157,0', masa: '45,0', dawka: '1,2' });
    await dialog.getByRole('button', { name: 'Zapisz punkt' }).click();
    await expect(dialog.locator('.vpt-ghp-alert')).toHaveText(TEKST_HISTORIA('13 l. 0 mies.', '158,0', '46,0'));
    expect(await dialog.evaluate(n => [...n.querySelectorAll('[data-gh-field][aria-invalid="true"]')].map(f => f.dataset.ghField)))
      .toEqual(['lata', 'miesiace', 'wzrost', 'masa']);
    await expect(frame.locator(DIALOG)).toHaveCount(1);
    expect((await historia(frame, id)).points).toHaveLength(4);
    await dialog.getByRole('button', { name: 'Wybierz z historii pomiarów' }).click();
    await expect.poll(async () => (await historyRows(dialog)).map(r => r.text)).toContain('17.06.2026 · 13 l. 0 mies. · 158,0 cm · 46,0 kg');
    const indeks = (await historyRows(dialog)).findIndex(r => r.text === '17.06.2026 · 13 l. 0 mies. · 158,0 cm · 46,0 kg');
    await dialog.locator('.vpt-ghp-history-row').nth(indeks).click();
    await dialog.getByRole('button', { name: 'Zapisz punkt' }).click();
    await domknij(frame, id, kanal, `Zapisano punkt „Kontynuacja leczenia” (13 l. 0 mies., 1,2 mg/d).${zakonczenie()}`);
    const h = await historia(frame, id);
    expect(h.points).toHaveLength(5);
    expect(wMiesiacu(h, 156)).toEqual({ intake: [[156, 158, 46]], basic: false });
  });
}

for (const kanal of ['odczyt', 'nowa']) {
  test(`12 A (f), ${kanal}: punkt wsteczny w miesiącu z innym ręcznym wierszem wzrastania (spoza listy historii) — odmowa z wariantem`, async ({ page }) => {
    const { frame, id } = await przygotuj(page, `Kolizja-Reczny-${kanal}`);
    await dopiszWierszHistorii(frame, id, { ageMonths: 141, ageYears: 141 / 12, height: 145, weight: 35 });
    if (kanal === 'odczyt') {
      // Widok najnowszej wizyty w nowej rewizji (jak ponowne otwarcie z historii).
      await frame.evaluate(async patientId => {
        const rows = await window.VildaVault.getPatientVisits(patientId), row = window.VildaHomeVisitComparisonModel.latest(patientId, rows);
        return window.VildaHomeEncounter.load(patientId, 'restore', { visitId: row.visitId, snapshotId: row.snapshotId, rev: row.rev }, () => true);
      }, id);
      await quiet(frame, id);
    }
    await otworzKanal(frame, id, kanal);
    const dialog = await openRetro(frame);
    await fill(dialog, { lata: '11', miesiace: '9', wzrost: '146,0', masa: '36,0', dawka: '1,0' });
    await dialog.getByRole('button', { name: 'Zapisz punkt' }).click();
    await expect(dialog.locator('.vpt-ghp-alert')).toHaveText(TEKST_WPISZ('11 l. 9 mies.', '145,0', '35,0'));
    // Te same wartości (±0,05) — ten sam pomiar: zapis.
    await fill(dialog, { wzrost: '145,04', masa: '35,0' });
    await dialog.getByRole('button', { name: 'Zapisz punkt' }).click();
    await domknij(frame, id, kanal, `Zapisano punkt „Kontynuacja leczenia” (11 l. 9 mies., 1,0 mg/d).${zakonczenie()}`);
    expect((await historia(frame, id)).points).toHaveLength(5);
  });
}

for (const kanal of ['edycja', 'odczyt']) {
  test(`12 A (g), ${kanal}: edycja wzrostu punktu z pomiaru zapisanej wizyty — odmowa z wariantem, nic nie zapisano`, async ({ page }) => {
    const { frame, id } = await przygotuj(page, `Kolizja-Edycja-${kanal}`, [...POINTS, Z_WIZYTY]);
    await otworzKanal(frame, id, kanal);
    const przed = await historia(frame, id);
    const dialog = await openEdit(frame, 'fikc-lu-5');
    await fill(dialog, { wzrost: '158,5' });
    await dialog.getByRole('button', { name: 'Zapisz zmiany' }).click();
    await expect(dialog.locator('.vpt-ghp-alert')).toHaveText(TEKST_WPISZ('13 l. 0 mies.', '158,0', '46,0'));
    expect(await dialog.evaluate(n => [...n.querySelectorAll('[data-gh-field][aria-invalid="true"]')].map(f => f.dataset.ghField)))
      .toEqual(['lata', 'miesiace', 'wzrost', 'masa']);
    await expect(frame.locator(DIALOG)).toHaveCount(1);
    // Sama dawka (bez zmiany miesiąca, wzrostu i masy) — zapis bez sprawdzenia pomiaru.
    await fill(dialog, { wzrost: '158,0', dawka: '1,3' });
    await dialog.getByRole('button', { name: 'Zapisz zmiany' }).click();
    await domknij(frame, id, kanal, 'Zapisano zmiany punktu „Kontynuacja leczenia” (13 l. 0 mies., 1,3 mg/d). Wskaźniki przeliczone.');
    const po = await historia(frame, id);
    expect(po.points).toEqual(przed.points);
    expect(wMiesiacu(po, 156)).toEqual({ intake: [[156, 158, 46]], basic: false });
  });
}

for (const [kanal, wzrost] of [['odczyt', '141,0'], ['nowa', '141,03']]) {
  test(`12 A (h), ${kanal}: punkt wsteczny z tymi samymi wartościami (±0,05) co pomiar miesiąca — zapis; kolejna wizyta bez okna konfliktu`, async ({ page }) => {
    const { frame, id } = await przygotuj(page, `Kolizja-Zgodny-${kanal}`);
    await otworzKanal(frame, id, kanal);
    const dialog = await openRetro(frame);
    // 10 l. 0 mies.: wiersz karty zaawansowanej 141 cm, 33 kg (fikstura).
    await fill(dialog, { lata: '10', miesiace: '0', wzrost, masa: '33,0', dawka: '0,9' });
    await dialog.getByRole('button', { name: 'Zapisz punkt' }).click();
    await domknij(frame, id, kanal, `Zapisano punkt „Kontynuacja leczenia” (10 l. 0 mies., 0,9 mg/d).${zakonczenie()}`);
    expect((await historia(frame, id)).points).toHaveLength(5);
    await kolejnaWizyta(frame, id);
    expect((await historia(frame, id)).points).toHaveLength(5);
  });
}

for (const kanal of ['odczyt', 'nowa']) {
  test(`10 A (b″), ${kanal}: zmiana wieku punktu do miesiąca pomiaru wizyty z tymi samymi wartościami — stara kopia znika, bez sekcji Free`, async ({ page }) => {
    const { frame, id } = await przygotuj(page, `Lustro-Biezacy-${kanal}`);
    const przed = await historia(frame, id);
    expect(wMiesiacu(przed, 147)).toEqual({ intake: [[147, 149, 38]], basic: false });
    expect(przed.basic).toBe(false);
    await otworzKanal(frame, id, kanal);
    const dialog = await openEdit(frame, 'fikc-lu-4');
    await fill(dialog, { lata: '13', miesiace: '5', wzrost: '160,4', masa: '47,6' });
    await dialog.getByRole('button', { name: 'Zapisz zmiany' }).click();
    await domknij(frame, id, kanal, `Zapisano zmiany punktu „Kontynuacja leczenia” (13 l. 5 mies., 1,1 mg/d).${zakonczenie()}`);
    const po = await historia(frame, id);
    expect(wMiesiacu(po, 147)).toEqual({ intake: [], basic: false });
    expect(po.basic).toBe(false);
    expect(wMiesiacu(po, 161).intake.every(r => r[1] === 160.4 && r[2] === 47.6)).toBe(true);
    if (kanal === 'odczyt') expect(wMiesiacu(po, 161).intake).toEqual([[161, 160.4, 47.6]]);
  });
}

test('10 A (i), nowa: pomiar wcześniejszej wizyty scalony na liście historii z zapisanym pomiarem otwartej wizyty — po zmianie pomiaru w formularzu usunięcie punktu z tego pomiaru bez zdania o kopii, pomiar zostaje', async ({ page }) => {
  // Punkt PW równy pomiarowi zwykłej wizyty 13;5 (160,4 cm, 47,6 kg); nowa wizyta w tym samym miesiącu z tym samym pomiarem.
  const PW = point('fikc-lu-pw', 'continue', 13, 5, 47.6, 160.4, 1.2);
  const { frame, id } = await setup(page, { points: [...POINTS, PW], firstName: 'Lustro-Scalenie', usuwanieWczesniejszych: true });
  await newVisit(frame, id);
  await finishVisit(frame, id);
  await quiet(frame, id);
  await otworzKanal(frame, id, 'nowa');
  // Najpierw zmiana innego punktu: aktor zapisuje otwartą wizytę (jej pomiar trafia na listę historii, scalony z pomiarem
  // wcześniejszej wizyty).
  const pierwsze = await openEdit(frame, 'fikc-lu-1');
  await fill(pierwsze, { dawka: '0,85' });
  await pierwsze.getByRole('button', { name: 'Zapisz zmiany' }).click();
  await expect(frame.locator(DIALOG)).toHaveCount(0, { timeout: 20_000 });
  await expect(frame.locator(STATUS)).toHaveText(/^Zapisano zmiany punktu/, { timeout: 30_000 });
  await expect.poll(async () => (await encounter(frame, id)).busy, { timeout: 30_000 }).toBe(false);
  await quiet(frame, id);
  // Lekarz poprawia pomiar otwartej wizyty na 160,9 cm.
  await analysis(frame);
  await measure(frame, '160.9', '47.6');
  await quiet(frame, id);
  await openTreatment(frame);
  await expect(frame.locator(BLOCK).getByRole('button', { name: 'Dodaj punkt wsteczny' })).toBeEnabled({ timeout: 20_000 });
  const dialog = await openEdit(frame, 'fikc-lu-pw');
  await dialog.getByRole('button', { name: 'Usuń punkt' }).click();
  const bar = dialog.getByRole('alertdialog');
  await expect(bar).toHaveAccessibleDescription('Usunąć punkt „Kontynuacja leczenia”, 13 l. 5 mies.? Wskaźniki zostaną przeliczone.');
  await bar.getByRole('button', { name: 'Usuń punkt' }).click();
  await expect(frame.locator(DIALOG)).toHaveCount(0, { timeout: 20_000 });
  // Pomiar wcześniejszej wizyty pozostaje w historii PRO.
  expect(await frame.evaluate(() => [...document.querySelectorAll('#advMeasurements .measure-row:not([data-gh-id])')]
    .map(r => ['.adv-age-years', '.adv-age-months', '.adv-height', '.adv-weight'].map(s => r.querySelector(s)?.value))
    .filter(v => v[0] === '13' && v[1] === '5'))).toEqual([['13', '5', '160.4', '47.6']]);
  await domknij(frame, id, 'nowa', 'Usunięto punkt „Kontynuacja leczenia” (13 l. 5 mies.). Wskaźniki przeliczone.');
  const h = await historia(frame, id);
  expect(h.points).not.toContain('fikc-lu-pw');
  await sprawdzPomiarWizyty(frame, id, 'fikc-lu-pw', 161);
  expect(h.basic).toBe(false);
  expect(h.advanced.filter(r => r[0] === 161)).toEqual([[161, 160.4, 47.6]]);
});

test('12 A (j), nowa: w miesiącu wieku pomiar zapisanej wizyty i inny pomiar w formularzu — wariant „różne pomiary … Zmień wiek.”, także po wyborze pomiaru z historii; inny wiek — zapis', async ({ page }) => {
  const { frame, id } = await przygotuj(page, 'Kolizja-Rozne');
  // Nowa wizyta w tym samym miesiącu wieku (13;5) z innym pomiarem niż zapisana wizyta (160,4 cm, 47,6 kg).
  await newVisit(frame, id, '161.2', '48.3');
  await expect(frame.locator(BLOCK).getByRole('button', { name: 'Dodaj punkt wsteczny' })).toBeEnabled({ timeout: 20_000 });
  const ROZNE = 'W wieku 13 l. 5 mies. pacjent ma już dwa różne pomiary: 160,4 cm, 47,6 kg oraz 161,2 cm, 48,3 kg. Zmień wiek.';
  const dialog = await openRetro(frame);
  await fill(dialog, { lata: '13', miesiace: '5', wzrost: '161,0', masa: '47,6', dawka: '1,2' });
  await dialog.getByRole('button', { name: 'Zapisz punkt' }).click();
  await expect(dialog.locator('.vpt-ghp-alert')).toHaveText(ROZNE);
  expect(await dialog.evaluate(n => [...n.querySelectorAll('[data-gh-field][aria-invalid="true"]')].map(f => f.dataset.ghField)))
    .toEqual(['lata', 'miesiace', 'wzrost', 'masa']);
  // Wybór zapisanego pomiaru z historii nie usuwa odmowy (koliduje z pomiarem w formularzu) — ten sam tekst, bez „Wybierz go…”.
  await dialog.getByRole('button', { name: 'Wybierz z historii pomiarów' }).click();
  const wiersz = '03.12.2026 · 13 l. 5 mies. · 160,4 cm · 47,6 kg';
  await expect.poll(async () => (await historyRows(dialog)).map(r => r.text)).toContain(wiersz);
  await dialog.locator('.vpt-ghp-history-row').nth((await historyRows(dialog)).findIndex(r => r.text === wiersz)).click();
  await dialog.getByRole('button', { name: 'Zapisz punkt' }).click();
  await expect(dialog.locator('.vpt-ghp-alert')).toHaveText(ROZNE);
  await expect(frame.locator(DIALOG)).toHaveCount(1);
  // Inny miesiąc wieku — zapis.
  await fill(dialog, { lata: '11', miesiace: '9', wzrost: '144,6', masa: '35,1', dawka: '1,2' });
  await dialog.getByRole('button', { name: 'Zapisz punkt' }).click();
  await domknij(frame, id, 'nowa', `Zapisano punkt „Kontynuacja leczenia” (11 l. 9 mies., 1,2 mg/d).${zakonczenie('nowa')}`);
  expect((await historia(frame, id)).points).toHaveLength(5);
});
