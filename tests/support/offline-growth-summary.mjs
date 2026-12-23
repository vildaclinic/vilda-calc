import { expect } from '@playwright/test';

// This historical patient has a one-method consensus. The old summary also
// repeated the same Khamis–Roche estimate in its extended list. The doctor can
// still see the precise consensus in the summary and open the method offline.
export async function expectOfflineGrowthSummary(owner, before, readCurrent) {
  const legacy = before.rows.filter(row => row.key === 'prediction' && row.text.includes('metoda Khamis-Roche'));
  expect(legacy).toHaveLength(1);
  const values = /: ([\d,]+) cm \(±([\d,]+) cm\)/u.exec(legacy[0].text);
  expect(values).toBeTruthy();
  const [, value, error] = values;
  // #1363 (P-TEMPO-DATY): podsumowanie podaje parę pomiarów użytą do tempa.
  // Fikcyjna historia nie ma dni pomiaru, więc okres 144 → 156 mies. jest „wg wieku”.
  const tempoPair = 'Pomiary do oceny tempa · wg wieku · 12 lat – 13 lat';
  expect(before.lines).not.toContain(tempoPair);
  const tempoLine = before.lines.findIndex(line => line.startsWith('SDS tempa:'));
  expect(tempoLine).toBeGreaterThan(-1);
  const tempoRow = { key: 'extra', tone: 'normal', assessment: 'unassessed', text: tempoPair,
    ...('background' in legacy[0] ? { background: 'rgb(255, 255, 255)' } : {}) };
  const after = { ...before,
    lines: before.lines.toSpliced(tempoLine + 1, 0, tempoPair),
    rows: [...before.rows.filter(row => row !== legacy[0]), tempoRow] };
  const consensus = after.rows.find(row => row.key === 'prediction');
  expect(consensus.text.replaceAll('\u00a0', ' ')).toContain(value + ' cm');
  expect(consensus.text.replaceAll('\u00a0', ' ')).toContain('±' + error + ' cm');
  expect(before.lines).toContain(legacy[0].text);
  await expect.poll(() => readCurrent(owner)).toEqual(after);
  await owner.locator('[data-growth-open="analysis"]').click();
  const dialog = owner.locator('#vhomeGrowthDialog');
  await dialog.getByRole('tab', { name: 'Prognozy', exact: true }).click();
  const methods = dialog.locator('#vhomeGrowthPanel-methods');
  await expect(methods).toContainText('Khamis–Roche');
  await expect(methods).toContainText('≈ ' + Math.round(Number(value.replace(',', '.'))) + ' cm');
  await expect(methods).toContainText('±' + error + ' cm');
  await dialog.locator('.vhome-dialog-cancel').click();
  await expect(dialog).toBeHidden();
  return after;
}
