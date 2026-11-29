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
  const after = { ...before, rows: before.rows.filter(row => row !== legacy[0]) };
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
