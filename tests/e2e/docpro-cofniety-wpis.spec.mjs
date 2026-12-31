import { expect, test } from '../support/test-czas.mjs';
import { odswiez, pomiary, przygotuj, wDocPro, wpisz, zakoncz, zapiszZMenu } from '../support/docpro-cofniety-wpis.mjs';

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
