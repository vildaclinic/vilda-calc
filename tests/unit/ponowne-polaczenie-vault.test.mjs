import { afterEach, expect, it, vi } from 'vitest';
import { okno, HASLO_A } from './sesja-zapisu-uprzaz.mjs';
import { utworzIndexedDB } from '../support/atrapa-indexeddb.mjs';

// P-PONOWNE-POLACZENIE: nowe uprawnienia trafiają do otwartego profilu. Dane i konta fikcyjne.
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const znak = z => z.repeat(64);
async function para(etap) {
  const urzadzenie = () => {
    const { win } = okno({ krypto: false, dodatki: { VILDA_SYNC_WORKER_URL: 'https://pair.example.invalid', indexedDB: utworzIndexedDB() } });
    const adapter = win.VildaVault.createInMemoryAdapter();
    win.VildaVault.setStorageAdapter(adapter);
    return { win, vault: win.VildaVault, adapter };
  };
  const nowe = urzadzenie(), stare = urzadzenie(), expiresAt = Date.now() + 120000;
  const konto = await nowe.vault.createUser(HASLO_A, { label: 'Konto fikcyjne', iterations: 1000 });
  await nowe.vault.unlockUser(konto.userId, HASLO_A);
  let glowa = null, prosba = null, odpowiedz = null, token = '', numer = 0;
  vi.stubGlobal('fetch', async (url, opcje) => {
    const sciezka = new URL(url).pathname;
    if (sciezka.endsWith('/grant')) return Response.json(glowa);
    if (opcje.method === 'POST') { prosba = JSON.parse(opcje.body); odpowiedz = null; token = String.fromCharCode(65 + numer++).repeat(43); return Response.json({ transferToken: token, expiresAt, payloadVersion: 3 }); }
    if (opcje.method === 'PUT') { odpowiedz = JSON.parse(opcje.body); return Response.json({ ok: true, payloadVersion: 3 }); }
    if (opcje.method === 'DELETE') return Response.json({ ok: true });
    return Response.json(odpowiedz ? { status: 'ready', payloadVersion: 3, expiresAt, encryptedPayload: odpowiedz, accountLabel: odpowiedz.accountLabel } : { status: 'pending', ...prosba, expiresAt });
  });
  for (const u of [nowe, stare]) u.win.VildaEpochSync = { readState: async () => glowa };
  // Drugie urządzenie dostaje to samo konto zwykłym kodem QR, jeszcze przed nową synchronizacją.
  const p = await stare.vault.initiateQRLogin();
  await nowe.vault.approveQRLogin(p.qrData, HASLO_A, 'add-device');
  const z = await stare.vault.pollQRLoginStatus(p.transferToken);
  const { userId } = await stare.vault.completeQRLogin(p.transferToken, z.encryptedPayload, { newPassword: HASLO_A });
  async function wlacz(u) {
    const { recoveryCode } = await u.vault.prepareSyncEpoch(HASLO_A), draft = await u.vault.beginSyncEpochTransition(HASLO_A, recoveryCode);
    const head = { protocol: 4, slotId: draft.slotId, epoch: draft.epoch, sequence: (glowa?.sequence || 0) + 1, digest: znak(String(draft.epoch)) };
    return { draft, head };
  }
  const zakoncz = async ({ draft, head }) => {
    await draft.stageSubmission({ bytes: new Uint8Array([7]), sequence: head.sequence, digest: head.digest, sourceEtag: 'none', sourceHead: 0 });
    glowa = head;
    await draft.commit(head);
    return draft;
  };
  if (etap !== 'bez') await zakoncz(await wlacz(nowe));
  return { nowe, stare, userId, wlacz, zakoncz, async polacz() {
    const prosbaQr = await stare.vault.initiateQRLogin({ relink: true });
    await nowe.vault.approveQRLogin(prosbaQr.qrData, HASLO_A, 'add-device');
    const zgoda = await stare.vault.pollQRLoginStatus(prosbaQr.transferToken);
    return { zgoda, token: prosbaQr.transferToken, wynik: stare.vault.relinkQRLogin(prosbaQr.transferToken, zgoda.encryptedPayload) };
  } };
}

it('profil ze starszą synchronizacją przechodzi na nową bez drugiego profilu i bez zmiany hasła', async () => {
  const { stare, userId, polacz } = await para();
  await stare.vault.requireSyncEpoch();
  expect(await stare.vault.markSyncRelinkRequired(userId, 'legacy')).toBe(true);
  const przed = await stare.adapter.getUserMeta(userId), { zgoda, token, wynik } = await polacz();
  await expect(wynik).resolves.toEqual({ userId });
  expect(await stare.vault.getSyncEpochStatus()).toMatchObject({ active: true, relinkRequired: false, started: false });
  expect(await stare.adapter.getUserMeta(userId)).toEqual(przed);
  expect((await stare.vault.listUsers()).map(x => x.userId)).toEqual([userId]);
  await expect(stare.vault.relinkQRLogin(token, zgoda.encryptedPayload)).rejects.toMatchObject({ code: 'QR_ALREADY_USED' });
  await expect(stare.vault.initiateQRLogin({ relink: true })).rejects.toMatchObject({ code: 'QR_NOT_NEEDED' });
}, 20000);

it('zwykły kod QR i kod ponownego połączenia nie zastępują się nawzajem; blokada konta unieważnia prośbę', async () => {
  const { nowe, stare, userId } = await para();
  await stare.vault.requireSyncEpoch();
  await stare.vault.markSyncRelinkRequired(userId, 'legacy');
  const p = await stare.vault.initiateQRLogin({ relink: true });
  await nowe.vault.approveQRLogin(p.qrData, HASLO_A, 'add-device');
  const token = p.transferToken, { encryptedPayload } = await stare.vault.pollQRLoginStatus(token);
  stare.vault.lock();
  await expect(stare.vault.completeQRLogin(token, encryptedPayload, { newPassword: HASLO_A })).rejects.toThrow();
  await stare.vault.unlockUser(userId, HASLO_A);
  await expect(stare.vault.relinkQRLogin(token, encryptedPayload)).rejects.toThrow();
  expect((await stare.vault.getSyncEpochStatus()).relinkRequired).toBe(true);
  stare.vault.lock();
  const zwykly = await stare.vault.initiateQRLogin();
  await nowe.vault.approveQRLogin(zwykly.qrData, HASLO_A, 'add-device');
  const druga = await stare.vault.pollQRLoginStatus(zwykly.transferToken);
  await stare.vault.unlockUser(userId, HASLO_A);
  await expect(stare.vault.relinkQRLogin(zwykly.transferToken, druga.encryptedPayload)).rejects.toThrow();
  expect((await stare.vault.getSyncEpochStatus()).active).toBe(false);
}, 20000);

it('urządzenie bez nowej synchronizacji nie może przywrócić powiązania', async () => {
  const { stare, userId, polacz } = await para('bez');
  await stare.vault.requireSyncEpoch();
  await stare.vault.markSyncRelinkRequired(userId, 'legacy');
  const { wynik } = await polacz();
  await expect(wynik).rejects.toMatchObject({ code: 'QR_DEVICE_NOT_LINKED' });
  expect((await stare.vault.getSyncEpochStatus()).relinkRequired).toBe(true);
}, 20000);

it('niedokończone zamykanie starej synchronizacji przechodzi do nowego powiązania', async () => {
  const { nowe, stare, userId, wlacz, zakoncz } = await para();
  // „nowe” przełączyło konto i nie zamknęło jeszcze starej linii; telefon dołącza, a potem zmienia kod.
  expect((await nowe.vault.getSyncEpochStatus()).retirementPending).toBe(true);
  await stare.vault.requireSyncEpoch();
  await stare.vault.markSyncRelinkRequired(userId, 'legacy');
  const pierwszy = await stare.vault.initiateQRLogin({ relink: true });
  await nowe.vault.approveQRLogin(pierwszy.qrData, HASLO_A, 'add-device');
  await stare.vault.relinkQRLogin(pierwszy.transferToken, (await stare.vault.pollQRLoginStatus(pierwszy.transferToken)).encryptedPayload);
  await zakoncz(await wlacz(stare));
  const komputer = nowe.vault.getCurrentUser().userId, tag = (await nowe.vault.getSyncEpochStatus()).deviceTag;
  expect(await nowe.vault.markSyncRelinkRequired(komputer, tag)).toBe(true);
  const drugi = await nowe.vault.initiateQRLogin({ relink: true });
  await stare.vault.approveQRLogin(drugi.qrData, HASLO_A, 'add-device');
  await nowe.vault.relinkQRLogin(drugi.transferToken, (await nowe.vault.pollQRLoginStatus(drugi.transferToken)).encryptedPayload);
  expect(await nowe.vault.getSyncEpochStatus()).toMatchObject({ active: true, relinkRequired: false, retirementPending: true });
  const kontekst = await nowe.vault.getEpochSyncContext();
  expect(kontekst.epoch).toBe(2);
  expect(typeof kontekst.applyLegacySourceEvent).toBe('function');
  await kontekst.finishRetirement();
  expect((await nowe.vault.getSyncEpochStatus()).retirementPending).toBe(false);
}, 20000);
