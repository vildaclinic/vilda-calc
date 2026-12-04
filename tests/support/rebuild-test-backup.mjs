// Re-export synthetic test data with the published backup API. Callers change
// clinical fixture contents; both encrypted components belong to one new export.
export async function rebuildTestBackup(crypto, envelope, password, change) {
  const parsed = crypto.parseEnvelope(envelope);
  const key = await crypto.unwrapMasterFromEnvelope(parsed, password);
  const { header, payload } = await crypto.readEnvelopeContents(parsed, key);
  await change(payload);
  const rebuilt = await crypto.buildVerifiedEnvelope({ ...parsed, header, payload,
    salt: parsed.kdf.salt, iterations: parsed.kdf.iterations }, key);
  return typeof envelope === 'string' ? JSON.stringify(rebuilt) : rebuilt;
}
