import { expect } from '@playwright/test';

export async function expectVaultUnchanged(owner, patientId, original, snapshotCount) {
  const { record, raw, prior } = await owner.evaluate(async ({ id, original }) => {
    const vault = window.VildaVault;
    const record = await vault.getPatient(id);
    // Odczyt kliniczny pomija dawną tabelę. Skrót wersji uwzględnia cały
    // oryginał z poprzedniego wydania, w tym niewidoczne już pola.
    const migrated = Object.hasOwn(original, 'growthBasic');
    return {
      record,
      raw: migrated ? await vault.visitContentDigest(record.snapshots[0].payload) : null,
      prior: migrated ? await vault.visitContentDigest(original) : null,
    };
  }, { id: patientId, original });
  const expected = { ...original };
  delete expected.growthBasic;
  expect(record.snapshots, 'nawigacja nie tworzy nowej wersji w sejfie').toHaveLength(snapshotCount);
  expect(record.snapshots[0].payload, 'nawigacja nie zmienia danych klinicznych').toEqual(expected);
  if (Object.hasOwn(original, 'growthBasic')) {
    expect(raw).toMatch(/^[a-f0-9]{64}$/u);
    expect(raw, 'nawigacja zachowuje także oryginał sprzed aktualizacji').toBe(prior);
  }
}
