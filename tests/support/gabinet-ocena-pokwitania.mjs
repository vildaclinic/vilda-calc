import { expect } from '@playwright/test';

export async function ustawOcenePokwitania(frame, oceny) {
  await frame.locator('#tannerToggleBtn').click();
  const dialog = frame.getByRole('dialog', { name: 'Dane pokwitaniowe', exact: true });
  for (const [os, stadium] of Object.entries(oceny)) {
    await dialog.locator(`[data-puberty-select-axis="${os}"]`).selectOption(String(stadium));
  }
  await dialog.getByRole('button', { name: 'Zastosuj dane pokwitaniowe', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect.poll(() => frame.evaluate(osie => {
    const ocena = window.VildaPubertyAssessmentState.read().assessment;
    return Object.fromEntries(osie.map(os => [os, ocena?.observations?.[os]?.stage]));
  }, Object.keys(oceny))).toEqual(oceny);
}
