import { expect, test } from '../support/test-czas.mjs';
import { fictionalPatient } from '../support/centile-live-fixture.mjs';
import { naStart, odswiez, pomiary, przygotuj, spozycieStartu, wDocPro, wpisz, zakoncz, zapiszZMenu } from '../support/docpro-cofniety-wpis.mjs';

// P-DOCPRO-COFNIETY-WPIS (docs/clinical/ALGORITHMS.md). Literówka cofnięta w DocPro zostawiała w sejfie wizytę
// z ostateczną masą, ale z historią i energią policzonymi dla wartości pośredniej. Prawdziwa powłoka i sejf,
// osoby fikcyjne. Pozostałe kombinacje: tests/unit/docpro-cofniety-wpis.test.mjs.
test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' }, chwila: '2026-11-18T13:00:00Z' });
test.setTimeout(240_000);

test('wizyta z aplikacji: cofnięte wpisy masy i wzrostu niczego nie zmieniają w sejfie', async ({ page }) => {
  const T = await przygotuj(page, { nowa: { height: '160.4', weight: '47.6' } });
  const przed = await T.zapis();
  expect(pomiary(przed.payload.intake).at(-1)).toEqual([161, 160.4, 47.6]);
  expect(przed.payload.intake.estKcalPerDay).toBe(2428);
  await wDocPro(T);
  await wpisz(T.docpro, { weight: '48' });
  await wpisz(T.docpro, { weight: '47.6' });
  await zapiszZMenu(T);
  expect((await T.zapis()).payload.intake).toEqual(przed.payload.intake);

  await wpisz(T.docpro, { weight: '48' });
  await wpisz(T.docpro, { height: '161' });
  await wpisz(T.docpro, { weight: '49' });
  await wpisz(T.docpro, { height: '160.4' });
  await wpisz(T.docpro, { weight: '47.6' });
  await zakoncz(T);
  const po = await T.zapis();
  expect(po.payload.intake).toEqual(przed.payload.intake);
  expect(po.payload.user).toMatchObject({ height: 160.4, weight: 47.6 });
  expect(T.alerty).toEqual([]);
});

test('zapis zaraz po cofnięciu zachowuje inny prawdziwy pomiar z tego samego wieku', async ({ page }) => {
  const osoba = fictionalPatient();
  const inny = { ageMonths: 156, ageYears: 13, height: 158, weight: 47, uid: 'm-fikc-tydzien', dateISO: '2026-06-24' };
  osoba.advanced.data.measurements.push({ ...inny });
  osoba.intake = { pal: '1.6', estKcalPerDay: null, history: [{ ageMonths: 144, ageYears: 12, height: 153, weight: 40 },
    { ageMonths: 156, ageYears: 13, height: 158, weight: 46 }, inny] };
  const T = await przygotuj(page, { osoba });
  await wDocPro(T);
  const bezZmian = await spozycieStartu(T);
  await wpisz(T.docpro, { weight: '47' });
  await wpisz(T.docpro, { weight: '46' }, 0);
  await zakoncz(T);
  const { payload } = await T.zapis();
  expect(payload.user.weight).toBe(46);
  expect({ history: payload.intake.history, estKcalPerDay: payload.intake.estKcalPerDay }).toEqual(bezZmian);
  expect(pomiary(payload.intake)).toEqual(expect.arrayContaining([[144, 153, 40], [156, 158, 46], [156, 158, 47]]));
  expect(payload.intake.history.filter(row => row.uid === inny.uid)).toEqual([expect.objectContaining(inny)]);
  expect(T.alerty).toEqual([]);
});

test('inna wartość ostateczna i zapis na Starcie: w historii jest tylko ona', async ({ page }) => {
  const T = await przygotuj(page, { nowa: { height: '160.4', weight: '47.6' } });
  const przed = await T.zapis();
  await wDocPro(T);
  for (const weight of ['49', '47.6', '48']) await wpisz(T.docpro, { weight });
  await naStart(T);
  await zapiszZMenu(T);
  const { payload } = await T.zapis();
  expect(payload.user.weight).toBe(48);
  expect(pomiary(payload.intake)).toEqual([...pomiary(przed.payload.intake).slice(0, -1), [161, 160.4, 48]]);
  expect(payload.intake.estKcalPerDay).toBe(2454);
  expect(T.alerty).toEqual([]);
});

test('odświeżenie zaraz po cofnięciu: wartość pośrednia nie wraca do zapisu', async ({ page }) => {
  const T = await przygotuj(page, { nowa: { height: '160.4', weight: '47.6' } });
  const przed = await T.zapis();
  await wDocPro(T);
  await wpisz(T.docpro, { weight: '48' });
  await wpisz(T.docpro, { weight: '47.6' }, 0); // F5, zanim Start dostanie cofnięty wpis
  await odswiez(T);
  await expect(T.docpro.locator('#weight')).toHaveValue('47.6');
  await zakoncz(T);
  expect((await T.zapis()).payload.intake).toEqual(przed.payload.intake);
  expect(T.alerty).toEqual([]);
});
