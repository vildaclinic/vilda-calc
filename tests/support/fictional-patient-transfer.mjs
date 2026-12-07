// Independent encoder for a fictional, explicitly authored wire projection.
// Ordinary device-to-device fixtures should use the vault's real exporter/builders.
export async function signFictionalTransfer(context, kind, payload) {
  const projection = structuredClone(payload);
  const fields = ['patient-record-transfer', 1, kind, projection.event ?? null,
    projection.patients ?? null, projection.tombstones ?? null, projection.snapshotTombstones ?? null];
  const profiles = ['patientNotes','patientNoteTombstones'].map(field =>
    (projection[field] ?? []).filter(row => typeof row?.id === 'string' && row.id.startsWith('prf-')));
  if (profiles.some(rows => rows.length)) fields.push(profiles);
  const mac = await (await context).signTransfer(JSON.stringify(fields));
  return Object.assign(projection, { patientRecordProof: { version: 1, kind, mac } });
}

const testAccounts = new WeakMap(), testWindows = new WeakMap();

export async function createFictionalRecordUser(win, account, password, options, fixtureKey) {
  const crypto = win.VildaCrypto, key = fixtureKey ?? crypto.generateMasterKeyBytes();
  let first = true;
  win.VildaCrypto = {...crypto, generateMasterKeyBytes() {
    if (!first) return crypto.generateMasterKeyBytes();
    first = false;
    return key.slice();
  }};
  try {
    const user = await win.VildaVault.createUser(password, options);
    testAccounts.set(account,{uid:user.userId,key});
    bindFictionalRecordDevice(win, account);
    return user;
  } finally { win.VildaCrypto = crypto; }
}

export function bindFictionalRecordDevice(win, account) {
  const existing = testAccounts.get(account);
  if (!existing) return;
  if (!testWindows.has(win)) testWindows.set(win,new Map());
  testWindows.get(win).set(existing.uid,existing.key);
}

export async function fictionalRecordContext(win) {
  const uid=win.VildaVault.getCurrentUser()?.userId;
  const key=testWindows.get(win)?.get(uid);
  if (!key) throw new Error('Brak klucza fikcyjnego konta utworzonego przez tę fabrykę.');
  return win.VildaPatientRecordCrypto.forAccount(key.slice(), () => {
    if (win.VildaVault.getCurrentUser()?.userId !== uid) throw new Error('Zmiana fikcyjnej sesji.');
  });
}
