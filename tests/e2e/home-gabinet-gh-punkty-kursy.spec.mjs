// Krok 5-0, A i B (decyzje właściciela K5 1–13, 2026-12-12; makieta etapu 4c, plansze K5-3, K5-4, K5-6): w otwartej wizycie
// punkt kursu zamkniętego Zakończeniem, po którym jest kolejny kurs, którego nie da się unieważnić osobno, dostaje pasek
// „Unieważnij cały kurs” (A), a Zakończenie z Włączeniem kolejnego kursu — wybór „połącz kursy” / „unieważnij kurs” bez
// wyboru domyślnego (B). Jedna przyczyna, notatka „Leczenie” przy każdym unieważnionym punkcie, jeden zapis listy i wizyty;
// po „Zakończ wizytę” i ponownym otwarciu ten sam stan. „Edytuj” Włączenia kolejnego kursu na Kontynuację — odmowa
// z podpowiedzią drogi przez „Połącz kursy”. Wszystkie osoby i punkty leczenia są fikcyjne; sejf efemeryczny.
import { devices } from '@playwright/test';
import { expect, test } from '../support/test-czas.mjs';
import { openVisitAnalysis } from '../support/gabinet-visit-navigation.mjs';
import {
  BLOCK, DIALOG, HEADER, NATIVE, point, setup, newVisit, visitRow, finishVisit, openEdit, openTreatment, quiet, measure,
  showGhBlock, fill
} from '../support/gh-punkty-karta-r3.mjs';

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' }, viewport: { width: 1440, height: 1000 },
  chwila: '2026-12-12T10:00:00Z' });
test.setTimeout(240_000);

// Makieta K5-3 i K5-4: kurs 1 — 7 l. 0 mies. – 9 l. 0 mies.; kurs 2 — od 10 l. 0 mies.
const POINTS = [point('fikc-k50-w7', 'start', 7, 0, 21, 115, 0.6), point('fikc-k50-k8', 'continue', 8, 0, 23, 121, 0.7),
  point('fikc-k50-z9', 'end', 9, 0, 25, 126, 0.7), point('fikc-k50-w10', 'start', 10, 0, 28, 131, 0.8),
  point('fikc-k50-k11', 'continue', 11, 0, 31, 137, 0.9)];
const KURS = ['fikc-k50-w7', 'fikc-k50-k8', 'fikc-k50-z9'];
const PRZYCZYNY = 'Przyczyna unieważnienia (wymagana)';
const notes = (frame, id) => frame.evaluate(async patientId => (await window.VildaVault.listPatientNotesForPatient(patientId))
  .filter(note => String(note.id).startsWith('gh-uniewaznienie-'))
  .map(note => ({ id: note.id, category: note.category, title: note.title, body: note.body })), id);
const noteId = (visitId, pointId) => `gh-uniewaznienie-${String(visitId).replace(/[^A-Za-z0-9_.-]/g, '_')}-${pointId}`;
const invalidatedIds = frame => frame.locator(`${BLOCK} tbody tr.is-invalidated`).evaluateAll(rows => rows.map(row => row.dataset.ghInvalidatedId));
const activeIds = frame => frame.locator(`${BLOCK} tbody tr[data-gh-point-id]`).evaluateAll(rows => rows.map(row => row.dataset.ghPointId));
const working = frame => frame.evaluate(() => window.VildaGhPunkty.wczytaj().map(p => [p.id, p.type]));
const savedTypes = async (frame, id, visitId) => ((await visitRow(frame, id, visitId))?.points || []).map(p => [p.id, p.type]);

async function courseBar(dialog) {
  await dialog.getByRole('button', { name: 'Unieważnij punkt' }).click();
  const bar = dialog.getByRole('alertdialog', { name: 'Potwierdź unieważnienie' });
  await expect(bar).toBeVisible();
  return bar;
}

test('A: „Unieważnij cały kurs” na Włączeniu zakończonego kursu — lista punktów, przyczyna wymagana, trzy notatki, kurs przekreślony; po „Zakończ wizytę” bez zmian', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  const { frame, id } = await setup(page, { points: POINTS, firstName: 'Kursy-A' });
  const visitId = await newVisit(frame, id);
  const block = frame.locator(BLOCK);
  const dialog = await openEdit(frame, 'fikc-k50-w7');
  const bar = await courseBar(dialog);
  await expect(bar).toHaveAccessibleDescription('Unieważnić cały kurs leczenia 7 l. 0 mies. – 9 l. 0 mies.? Tego punktu nie da się '
    + 'unieważnić osobno — kurs zostałby bez „Włączenia leczenia”. Można unieważnić cały kurs: jego punkty zostaną na liście '
    + 'przekreślone i przestaną liczyć się do wskaźników — zostaną przeliczone. Kurs od 10 l. 0 mies. zostaje bez zmian. Przyczyna '
    + 'zapisze się w Notatkach przy każdym punkcie. Pomiary tych punktów znikną z historii pomiarów.');
  await expect(bar.locator('.vpt-ghp-course-points li')).toHaveText(['Włączenie leczenia · 7 l. 0 mies. · 115,0 cm · 21,0 kg',
    'Kontynuacja leczenia · 8 l. 0 mies. · 121,0 cm · 23,0 kg', 'Zakończenie leczenia · 9 l. 0 mies. · 126,0 cm · 25,0 kg']);
  await expect(bar.getByRole('button', { name: 'Nie unieważniaj' })).toBeFocused();
  const confirm = bar.getByRole('button', { name: 'Unieważnij cały kurs (3 punkty)' });
  await expect(bar.locator('.vpt-ghp-inv-buttons button')).toHaveText(['Nie unieważniaj', 'Unieważnij cały kurs (3 punkty)']);
  const group = bar.getByRole('group', { name: PRZYCZYNY });
  await expect(bar.getByRole('group', { name: 'Wybierz, co się stało:' })).toHaveCount(0);

  // Bez przyczyny — odmowa w oknie, pasek zostaje, bez notatki.
  await confirm.click();
  await expect(dialog.locator('.vpt-ghp-alert')).toHaveText('Nie unieważniono: wybierz przyczynę unieważnienia.');
  await expect(group.getByRole('radio', { name: 'Wpis omyłkowy' })).toBeFocused();
  expect(await notes(frame, id)).toEqual([]);

  await group.getByRole('radio', { name: 'Wpis omyłkowy' }).check();
  await confirm.click();
  await expect(frame.locator(DIALOG)).toHaveCount(0);
  await expect(block.locator('.vpt-ghp-status')).toHaveText('Unieważniono kurs leczenia 7 l. 0 mies. – 9 l. 0 mies. (3 punkty). '
    + 'Przyczyna zapisana w Notatkach. Wskaźniki przeliczone.', { timeout: 20_000 });
  expect(await working(frame)).toEqual([['fikc-k50-w10', 'start'], ['fikc-k50-k11', 'continue']]);
  const saved = await notes(frame, id);
  expect(saved.map(n => n.id).sort()).toEqual(KURS.map(p => noteId(visitId, p)).sort());
  for (const n of saved) {
    expect(n.category).toBe('treatment');
    expect(n.body.split('\n')[1]).toBe('Przyczyna: Wpis omyłkowy.');
  }
  await expect.poll(() => invalidatedIds(frame), { timeout: 15_000 }).toEqual(['fikc-k50-z9', 'fikc-k50-k8', 'fikc-k50-w7']);
  await expect.poll(() => activeIds(frame)).toEqual(['fikc-k50-k11', 'fikc-k50-w10']);
  await expect.poll(() => savedTypes(frame, id, visitId), { timeout: 20_000 })
    .toEqual([['fikc-k50-w10', 'start'], ['fikc-k50-k11', 'continue']]);

  await finishVisit(frame, id);
  expect(await savedTypes(frame, id, visitId)).toEqual([['fikc-k50-w10', 'start'], ['fikc-k50-k11', 'continue']]);
  await openTreatment(frame);
  await expect.poll(() => invalidatedIds(frame), { timeout: 15_000 }).toEqual(['fikc-k50-z9', 'fikc-k50-k8', 'fikc-k50-w7']);
  await expect.poll(() => activeIds(frame)).toEqual(['fikc-k50-k11', 'fikc-k50-w10']);
  expect(await notes(frame, id)).toHaveLength(3);
  expect(errors).toEqual([]);
});

test('B: na Zakończeniu wybór bez domyślnego — odmowa bez wyboru, napis przycisku za wyborem; „Połącz kursy” unieważnia Zakończenie i zmienia Włączenie kolejnego kursu na Kontynuację; po „Zakończ wizytę” bez zmian', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  const { frame, id } = await setup(page, { points: POINTS, firstName: 'Kursy-B' });
  const visitId = await newVisit(frame, id);
  const block = frame.locator(BLOCK);
  const dialog = await openEdit(frame, 'fikc-k50-z9');
  const bar = await courseBar(dialog);
  await expect(bar).toHaveAccessibleDescription('Tego „Zakończenia leczenia” nie da się unieważnić osobno Po nim jest „Włączenie '
    + 'leczenia” (10 l. 0 mies.) kolejnego kursu — bez Zakończenia oba Włączenia trafiłyby do jednego kursu.');
  const choice = bar.getByRole('group', { name: 'Wybierz, co się stało:' });
  const polacz = choice.getByRole('radio', { name: /^Przerwy w leczeniu nie było — połącz kursy/ });
  const caly = choice.getByRole('radio', { name: /^Cały kurs 7 l\. 0 mies\. – 9 l\. 0 mies\. wpisano omyłkowo — unieważnij kurs/ });
  await expect(choice.getByRole('radio')).toHaveCount(2);
  await expect(polacz).not.toBeChecked();
  await expect(caly).not.toBeChecked();
  await expect(choice.locator('.vpt-ghp-course-card-detail')).toHaveText(['Zakończenie 9 l. 0 mies. zostanie unieważnione, a Włączenie '
    + '10 l. 0 mies. zmieni się na Kontynuację. Leczenie liczy się od 7 l. 0 mies. Pomiar 126,0 cm, 25,0 kg zniknie z historii pomiarów.',
  'Unieważnione zostaną 3 punkty: Włączenie 7 l. 0 mies., Kontynuacja 8 l. 0 mies., Zakończenie 9 l. 0 mies.']);
  const action = bar.locator('[data-gh-point-action="confirm-course"]');
  await expect(action).toHaveText('Połącz kursy');

  // Bez wyboru — odmowa, oba pola oznaczone, fokus na pierwszym; bez notatki.
  await bar.getByRole('group', { name: PRZYCZYNY }).getByRole('radio', { name: 'Wpis omyłkowy' }).check();
  await action.click();
  await expect(dialog.locator('.vpt-ghp-alert')).toHaveText('Nie unieważniono: wybierz, co się stało — połączyć kursy czy unieważnić cały kurs.');
  await expect(polacz).toBeFocused();
  await expect(polacz).toHaveAttribute('aria-invalid', 'true');
  await expect(caly).toHaveAttribute('aria-invalid', 'true');
  expect(await notes(frame, id)).toEqual([]);

  await caly.check();
  await expect(action).toHaveText('Unieważnij cały kurs (3 punkty)');
  await expect(polacz).not.toHaveAttribute('aria-invalid', 'true');
  await polacz.check();
  await expect(action).toHaveText('Połącz kursy');
  await action.click();
  await expect(frame.locator(DIALOG)).toHaveCount(0);
  await expect(block.locator('.vpt-ghp-status')).toHaveText('Połączono kursy: unieważniono „Zakończenie leczenia” (9 l. 0 mies.), '
    + 'punkt z 10 l. 0 mies. jest teraz Kontynuacją. Przyczyna zapisana w Notatkach. Wskaźniki przeliczone.', { timeout: 20_000 });
  const po = [['fikc-k50-w7', 'start'], ['fikc-k50-k8', 'continue'], ['fikc-k50-w10', 'continue'], ['fikc-k50-k11', 'continue']];
  expect(await working(frame)).toEqual(po);
  expect((await notes(frame, id)).map(n => n.id)).toEqual([noteId(visitId, 'fikc-k50-z9')]);
  await expect.poll(() => invalidatedIds(frame), { timeout: 15_000 }).toEqual(['fikc-k50-z9']);
  await expect.poll(() => savedTypes(frame, id, visitId), { timeout: 20_000 }).toEqual(po);

  await finishVisit(frame, id);
  expect(await savedTypes(frame, id, visitId)).toEqual(po);
  await openTreatment(frame);
  await expect.poll(() => invalidatedIds(frame), { timeout: 15_000 }).toEqual(['fikc-k50-z9']);
  await expect.poll(() => activeIds(frame)).toEqual(['fikc-k50-k11', 'fikc-k50-w10', 'fikc-k50-k8', 'fikc-k50-w7']);
  expect(errors).toEqual([]);
});

test('K5 5: „Edytuj” Włączenia kolejnego kursu na Kontynuację — odmowa z podpowiedzią „Połącz kursy”; Kontynuacja środka kursu unieważnia się osobno jak dotąd', async ({ page }) => {
  const { frame, id } = await setup(page, { points: POINTS, firstName: 'Kursy-Podpowiedz' });
  await newVisit(frame, id);
  let dialog = await openEdit(frame, 'fikc-k50-w10');
  await fill(dialog, { typ: 'continue' });
  // Makieta K5-4: bez linii L 8 „To Włączenie stanie się Kontynuacją…” — taki zapis dostaje odmowę.
  await expect(dialog.locator('.vpt-ghp-typ-warn')).toBeHidden();
  await dialog.getByRole('button', { name: 'Zapisz zmiany' }).click();
  await expect(dialog.locator('.vpt-ghp-alert')).toHaveText('Po „Zakończeniu leczenia” dodaj najpierw „Włączenie leczenia” '
    + '(wznowienie leczenia). Jeśli przerwy w leczeniu nie było, otwórz „Zakończenie leczenia” (9 l. 0 mies.) i wybierz '
    + '„Unieważnij punkt” › „Połącz kursy”.');
  expect(await working(frame)).toEqual(POINTS.map(p => [p.id, p.type]));
  // Zmienione pole — pytanie przed zamknięciem (window.confirm), lekarz odrzuca zmiany.
  const asked = new Promise(resolve => { page.once('dialog', confirm => { resolve(confirm.message()); confirm.accept(); }); });
  await dialog.getByRole('button', { name: 'Anuluj' }).click();
  expect(await asked).toBe('Masz niezapisane zmiany. Odrzucić je i zamknąć formularz?');
  await expect(frame.locator(DIALOG)).toHaveCount(0);
  dialog = await openEdit(frame, 'fikc-k50-k8');
  await dialog.getByRole('button', { name: 'Unieważnij punkt' }).click();
  const bar = dialog.getByRole('alertdialog', { name: 'Potwierdź unieważnienie' });
  await expect(bar.locator('[data-gh-point-action="confirm-invalidate"]')).toHaveText('Unieważnij punkt');
  await expect(bar.locator('.vpt-ghp-course-points')).toHaveCount(0);
});

const { defaultBrowserType: _browser, ...iphone } = devices['iPhone 15 Pro'] || devices['iPhone 14 Pro'] || devices['iPhone 13'];
test.describe('telefon', () => {
  test.use({ ...iphone });
  test('telefon (K5-6): pasek „Połącz kursy” — krótkie opcje jedna pod drugą bez opisów, przyczyny w jednej kolumnie, para przycisków, cele dotyku ≥ 44 px, bez przewijania w bok', async ({ page }) => {
    const { frame, id } = await setup(page, { points: POINTS, firstName: 'Kursy-Telefon', shell: true });
    await openVisitAnalysis(frame, 'new');
    await quiet(frame, id);
    await measure(frame, '160.4', '47.6');
    await quiet(frame, id);
    await frame.locator(HEADER).getByRole('tab', { name: 'Przegląd', exact: true }).click();
    await expect(frame.locator(NATIVE)).toBeVisible();
    await frame.locator(`${NATIVE} .vhome-b1-mobile-select`).selectOption('treatment');
    await showGhBlock(frame, 'Punkty leczenia');
    const dialog = await openEdit(frame, 'fikc-k50-z9');
    const bar = await courseBar(dialog);
    const layout = await bar.evaluate(node => {
      const box = x => { const r = x.getBoundingClientRect(); return { top: Math.round(r.top), w: r.width, h: r.height }; };
      const visible = x => !!x && getComputedStyle(x).display !== 'none' && x.getBoundingClientRect().height > 0;
      return { q: node.querySelector('.vpt-ghp-inv-q').innerText,
        options: [...node.querySelectorAll('.vpt-ghp-course-card')].map(x => ({ text: x.innerText.trim(), ...box(x) })),
        details: [...node.querySelectorAll('.vpt-ghp-course-card-detail')].filter(visible).length,
        effect: visible(node.querySelector('.vpt-ghp-inv-effect .vpt-ghp-long')),
        reasons: [...node.querySelectorAll('.vpt-ghp-reason:not(.vpt-ghp-course-card)')].map(box),
        buttons: [...node.querySelectorAll('.vpt-ghp-inv-buttons button')].map(x => ({ text: x.innerText, ...box(x) })) };
    });
    expect(layout.q).toBe('Tego „Zakończenia leczenia” nie da się unieważnić osobno');
    expect(layout.options.map(o => o.text)).toEqual(['Przerwy nie było — połącz kursy', 'Kurs 7 l. 0 mies. – 9 l. 0 mies. omyłkowy — unieważnij kurs']);
    expect(layout.options[1].top).toBeGreaterThan(layout.options[0].top);
    expect([layout.details, layout.effect]).toEqual([0, false]);
    expect(layout.reasons).toHaveLength(3);
    expect(layout.reasons[0].top).toBeGreaterThan(layout.options[1].top);
    expect(layout.reasons[2].top).toBeGreaterThan(layout.reasons[1].top);
    expect(layout.buttons.map(b => b.text)).toEqual(['Nie unieważniaj', 'Połącz kursy']);
    expect(layout.buttons[0].top).toBe(layout.buttons[1].top);
    for (const target of [...layout.options, ...layout.reasons, ...layout.buttons]) expect(Math.min(target.w, target.h)).toBeGreaterThanOrEqual(43.5);
    expect(await frame.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    await bar.getByRole('radio', { name: 'Przerwy nie było — połącz kursy' }).check();
    await bar.getByRole('radio', { name: 'Wpis omyłkowy' }).check();
    await bar.getByRole('button', { name: 'Połącz kursy' }).click();
    await expect(frame.locator(DIALOG)).toHaveCount(0);
    await expect.poll(() => working(frame), { timeout: 20_000 }).toEqual([['fikc-k50-w7', 'start'], ['fikc-k50-k8', 'continue'],
      ['fikc-k50-w10', 'continue'], ['fikc-k50-k11', 'continue']]);
    expect(await frame.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  });
});
