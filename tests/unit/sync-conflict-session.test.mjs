import { afterEach, describe, expect, it, vi } from 'vitest';
import { fictionalSnapshotHead } from '../support/fictional-snapshot.mjs';
import { atrapaChmury, naglowek, sprzatnij, urzadzenie, zaladujSync } from './sesja-zapisu-uprzaz.mjs';

afterEach(sprzatnij);

describe('Oczekujące operacje synchronizacji pozostają w sesji, która je rozpoczęła', () => {
  it.each(['B', 'A'])('zmiana sesji na %s podczas konfliktu anuluje wysyłkę i jej kolejkę', async (konto) => {
    const d = await urzadzenie();
    await d.v.savePatient(naglowek(1), {dedup: false});
    const material = await d.v.getSyncMaterial();
    const server = atrapaChmury();
    const { etag } = await server.wgrajKonto(d);
    const before = { registered: true, localEtag: etag };
    const attempted = Promise.withResolvers();
    const response = Promise.withResolvers();
    const fetch = vi.fn((url, opts) => {
      if (!new URL(url).pathname.endsWith('/snapshot-commit')) return server.fetch(url, opts);
      attempted.resolve();
      return response.promise;
    });
    zaladujSync(d, { fetch });
    await d.v.confirmLegacySnapshot(fictionalSnapshotHead(material.slotId, server.sloty.get(material.slotId).body, {etag}), true);
    d.sync._saveSyncState(material.slotId, before);
    d.win.sessionStorage.setItem('vilda-sync-pulled-v1', '1');
    const running = d.sync.syncPush();
    await attempted.promise;
    const queued = d.sync.syncPush({keepalive: false});
    const settled = Promise.allSettled([running, queued]);
    response.resolve(new Response(null, {status: 412}));
    // Let the response reach the retry delay before ending the original session.
    await new Promise(resolve => { setImmediate(resolve); });
    await d.przelacz(konto);
    const cancelled = await settled;
    expect(cancelled.map(x => x.reason?.code)).toEqual(['SESSION_CHANGED', 'SESSION_CHANGED']);
    const base = '/v4/slots/' + material.slotId;
    expect(fetch.mock.calls.map(([url, opts]) => [new URL(url).pathname, opts?.method])).toEqual([[base + '/snapshot', 'GET'], [base + '/snapshot-commit', 'POST']]);
    expect(d.sync._loadSyncState(material.slotId)).toEqual(before);
    expect(d.po().zapisy).toEqual([]);
  });

  it('eksport przerywa odczyt danych po przełączeniu konta', async () => {
    const d = await urzadzenie();
    d.przelaczPo({metoda: 'listPatientsForUser', konto: 'A'}, 'B');
    await expect(d.v.exportSyncPayload()).rejects.toMatchObject({code: 'SESSION_CHANGED'});
    expect(d.po().wyw).toEqual([]);
  });
});
