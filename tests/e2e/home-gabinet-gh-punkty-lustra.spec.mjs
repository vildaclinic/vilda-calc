// P-GH-DO-KARTY etap 4a, rata 3 (P-GH-PUNKTY-KARTA), decyzje właściciela z 2026-12-04: 10 A — kopia pomiaru punktu
// w historii pomiarów (payload.intake.history) poprawiana w tym samym zapisie co
// punkt (otwarta wizyta: dane okna Startu); 12 A — punkt w miesiącu wieku
// z innym pomiarem odmawiany. Fikstura jak sonda K0: punkty 9;3–12;3 bez pokrycia w pomiarach, zwykła wizyta 13;5
// (zapisuje kopie punktów w historii), potem zmiana w Karcie; sprawdzenie zapisanego wiersza, osi czasu Karty,
// kalkulatora spożycia w kolejnej wizycie i braku okna „Ktoś inny zmienił ten rekord”. Wszystkie osoby, pomiary i punkty
// leczenia są fikcyjne; sejf efemeryczny.
import { expect, test } from '../support/test-czas.mjs';
import { openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import {
  BLOCK,
  DIALOG,
  HEADER,
  NATIVE,
  point,
  setup,
  newVisit,
  editVisit,
  encounter,
  quiet,
  measure,
  fill,
  openEdit,
  openRetro,
  historyRows,
  finishVisit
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
// Wariant modułu bez unieważniania punktów z wcześniejszych wizyt (krok 3, R-02).
async function przygotuj(page, imie, punkty = POINTS) {
  const { frame, id } = await setup(page, { points: punkty, firstName: imie, usuwanieWczesniejszych: true });
  await newVisit(frame, id);
  await finishVisit(frame, id);
  await quiet(frame, id);
  const h = await historia(frame, id);
  expect(wMiesiacu(h, 135), 'kopia punktu 11;3 po zwykłej wizycie').toEqual({ intake: [[135, 142, 33]], basic: false });
  return { frame, id };
}
// Kanał: 'nowa' (nowa wizyta, ten sam pomiar 13;5 co zwykła wizyta) albo 'edycja' (edycja najnowszej).
async function otworzKanal(frame, id, kanal) {
  if (kanal === 'nowa') await newVisit(frame, id);
  else await editVisit(frame, id);
  await expect(frame.locator(BLOCK).getByRole('button', { name: 'Dodaj punkt wsteczny' })).toBeEnabled({ timeout: 20_000 });
}
// Po zamknięciu okna: wynik w bloku (aktor zapisu wizyty), potem sprawdzenie izolacji formularza PRO przed zakończeniem wizyty.
async function domknij(frame, id, wynik) {
  await expect(frame.locator(DIALOG)).toHaveCount(0);
  await expect(frame.locator(STATUS)).toHaveText(wynik, { timeout: 30_000 });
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
// WK6 w. 5–6 (decyzja właściciela 2026-12-11): konkretny wiek zamiast „w tym miesiącu wieku”.
const TEKST_HISTORIA = (w, h, m) => `W wieku ${w} pacjent ma już pomiar ${h} cm, ${m} kg. Wybierz go z historii pomiarów albo zmień wiek.`;
const TEKST_WPISZ = (w, h, m) => `W wieku ${w} pacjent ma już pomiar ${h} cm, ${m} kg. Wpisz te same wartości albo zmień wiek.`;

test('10 A (a), nowa: edycja wzrostu i masy punktu bez pokrycia — jedna kopia z nowymi wartościami; oś czasu, kalkulator spożycia i kolejna wizyta bez konfliktu', async ({ page }) => {
  const { frame, id } = await przygotuj(page, 'Lustro-Edycja-nowa');
  await otworzKanal(frame, id, 'nowa');
  const dialog = await openEdit(frame, 'fikc-lu-3');
  await fill(dialog, { wzrost: '143,7', masa: '34,6' });
  await dialog.getByRole('button', { name: 'Zapisz zmiany' }).click();
  await domknij(frame, id, `Zapisano zmiany punktu „Kontynuacja leczenia” (11 l. 3 mies., 1,0 mg/d).${zakonczenie()}`);
  expect(wMiesiacu(await historia(frame, id), 135)).toEqual({ intake: [[135, 143.7, 34.6]], basic: false });
  const wpisy = await osCzasu(frame);
  const wiek = wpisyWieku(wpisy, '11 lat 3 mies.');
  expect(wiek).toEqual({ pomiary: ['Wzrost 143.7 cm · Waga 34.6 kg'], leczenie: 1 });
  // Nowa wizyta: drugi jawny pomiar 160,4 / 47,6 w tym samym dniu.
  // Dwa wpisy z osobnych wizyt, ale jeden punkt do obliczeń tempa.
  expect(wpisy.flatMap(w => w.pomiary)).toHaveLength(11);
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
  expect(new Set(potwierdzenie.zWizyt).size).toBe(2);
  expect(potwierdzenie.zHistorii).toEqual(potwierdzenie.zWizyt);
  expect(potwierdzenie.doObliczen).toBe(1);
  expect(potwierdzenie.razem).toBe(10);
  const kalk = await kolejnaWizyta(frame, id);
  const w113 = kalk.filter(w => w.v[0] === '11' && w.v[1] === '3');
  expect(w113).toEqual([{ grupa: 'Pomiar z leczenia GH', v: ['11', '3', '143.7', '34.6'] }]);
  expect(kalk.filter(w => w.grupa === 'Pomiar historyczny' && w.v[2] === '142')).toEqual([]);
  expect(wMiesiacu(await historia(frame, id), 135)).toEqual({ intake: [[135, 143.7, 34.6]], basic: false });
});

test('10 A (b), nowa: zmiana wieku punktu — kopia przechodzi do nowego miesiąca, w starym nic', async ({ page }) => {
  const { frame, id } = await przygotuj(page, 'Lustro-Wiek-nowa');
  await otworzKanal(frame, id, 'nowa');
  const dialog = await openEdit(frame, 'fikc-lu-3');
  await fill(dialog, { miesiace: '6' });
  await dialog.getByRole('button', { name: 'Zapisz zmiany' }).click();
  await domknij(frame, id, `Zapisano zmiany punktu „Kontynuacja leczenia” (11 l. 6 mies., 1,0 mg/d).${zakonczenie()}`);
  const h = await historia(frame, id);
  expect(wMiesiacu(h, 135)).toEqual({ intake: [], basic: false });
  expect(wMiesiacu(h, 138)).toEqual({ intake: [[138, 142, 33]], basic: false });
  const wpisy = await osCzasu(frame);
  expect(wpisyWieku(wpisy, '11 lat 3 mies.')).toEqual({ pomiary: [], leczenie: 0 });
  expect(wpisyWieku(wpisy, '11 lat 6 mies.')).toEqual({ pomiary: ['Wzrost 142 cm · Waga 33 kg'], leczenie: 1 });
});

test('12 A (e), nowa: punkt wsteczny w miesiącu z innym pomiarem wizyty — odmowa z tekstem zatwierdzonym; wybór z historii — zapis', async ({ page }) => {
  const { frame, id } = await przygotuj(page, 'Kolizja-Wizyta-nowa');
  await otworzKanal(frame, id, 'nowa');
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
  await domknij(frame, id, `Zapisano punkt „Kontynuacja leczenia” (13 l. 0 mies., 1,2 mg/d).${zakonczenie()}`);
  const h = await historia(frame, id);
  expect(h.points).toHaveLength(5);
  expect(wMiesiacu(h, 156)).toEqual({ intake: [[156, 158, 46]], basic: false });
});

test('12 A (g), edycja: edycja wzrostu punktu z pomiaru zapisanej wizyty — odmowa z wariantem, nic nie zapisano', async ({ page }) => {
  const { frame, id } = await przygotuj(page, 'Kolizja-Edycja-edycja', [...POINTS, Z_WIZYTY]);
  await otworzKanal(frame, id, 'edycja');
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
  await domknij(frame, id, 'Zapisano zmiany punktu „Kontynuacja leczenia” (13 l. 0 mies., 1,3 mg/d). Wskaźniki przeliczone.');
  const po = await historia(frame, id);
  expect(po.points).toEqual(przed.points);
  expect(wMiesiacu(po, 156)).toEqual({ intake: [[156, 158, 46]], basic: false });
});

test('12 A (h), nowa: punkt wsteczny z tymi samymi wartościami (±0,05) co pomiar miesiąca — zapis; kolejna wizyta bez okna konfliktu', async ({ page }) => {
  const { frame, id } = await przygotuj(page, 'Kolizja-Zgodny-nowa');
  await otworzKanal(frame, id, 'nowa');
  const dialog = await openRetro(frame);
  // 10 l. 0 mies.: wiersz karty zaawansowanej 141 cm, 33 kg (fikstura).
  await fill(dialog, { lata: '10', miesiace: '0', wzrost: '141,03', masa: '33,0', dawka: '0,9' });
  await dialog.getByRole('button', { name: 'Zapisz punkt' }).click();
  await domknij(frame, id, `Zapisano punkt „Kontynuacja leczenia” (10 l. 0 mies., 0,9 mg/d).${zakonczenie()}`);
  expect((await historia(frame, id)).points).toHaveLength(5);
  await kolejnaWizyta(frame, id);
  expect((await historia(frame, id)).points).toHaveLength(5);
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
  await domknij(frame, id, `Zapisano punkt „Kontynuacja leczenia” (11 l. 9 mies., 1,2 mg/d).${zakonczenie('nowa')}`);
  expect((await historia(frame, id)).points).toHaveLength(5);
});
