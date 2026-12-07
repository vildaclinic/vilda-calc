import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';

const xlsx = createRequire(import.meta.url)('../../xlsx.full.min.js');
const name = '  +Grupa testowa; "Łódź"';
test.use({ serviceWorkers: 'block' });

const scenarios = [
  { pagePath: '/index.html', mode: 'xlsx', format: 'xlsx' },
  { pagePath: '/index.html', mode: 'bez biblioteki', format: 'csv' },
  { pagePath: '/docpro.html', mode: 'błąd zapisu XLSX', format: 'csv' }
];

for (const { pagePath, mode, format } of scenarios) {
  test(`arkusz kohorty zachowuje typ identyfikatora i pomiaru — ${pagePath}, ${mode}`, async ({ page }) => {
    await page.goto(pagePath);
    await page.waitForFunction(() => !!window.VildaGrowthPredictionValidation);
    if (mode !== 'bez biblioteki') {
      await page.addScriptTag({ url: '/xlsx.full.min.js?v=1' });
    }
    const [download, result] = await Promise.all([
      page.waitForEvent('download'),
      page.evaluate(({ mode, name }) => {
        if (mode === 'bez biblioteki') window.XLSX = undefined;
        if (mode === 'błąd zapisu XLSX') {
          window.XLSX.writeFile = () => { throw new Error('Symulowany błąd zapisu'); };
        }
        const validation = window.VildaGrowthPredictionValidation;
        const model = validation.computeForPayload({
          user: { sex: 'M', age: 18, ageMonths: 216, height: 171, weight: 62 },
          advanced: {
            motherHeight: 158, fatherHeight: 172, boneAgeYears: 18,
            data: { measurements: [
              { ageMonths: 120, height: 125, weight: 25, boneAgeYears: 7.5 },
              { ageMonths: 144, height: 137, weight: 32, boneAgeYears: 9.5 },
              { ageMonths: 168, height: 148, weight: 40, boneAgeYears: 11.5 }
            ] }
          }
        });
        return validation.exportCohort([{ id: 17, name, model }], 'test');
      }, { mode, name })
    ]);
    expect(result).toBe(format);
    expect(download.suggestedFilename()).toBe(`walidacja_prognoz_zbiorczy_test.${format}`);

    const bytes = await readFile(await download.path());
    const book = format === 'xlsx'
      ? xlsx.read(bytes, { type: 'buffer' })
      : xlsx.read(new TextDecoder().decode(bytes), { type: 'string', FS: ';' });
    const sheet = book.Sheets[book.SheetNames[0]];
    expect(sheet.A1.v).toBe('id_pacjenta');
    expect(sheet.A2).toMatchObject({ t: 's', v: format === 'xlsx' ? '17' : "'17" });
    expect(sheet.B2).toMatchObject({ t: 's', v: format === 'xlsx' ? name : "'" + name });
    expect(sheet.B2.f).toBeUndefined();
    expect(sheet.E1.v).toBe('wiek_metr_mies');
    expect(sheet.E2).toMatchObject({ t: 'n', v: 120 });
  });
}
