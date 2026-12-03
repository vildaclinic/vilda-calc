import { createHash } from 'node:crypto';

// For focused full-state transport fixtures. The bytes are the complete encrypted blob.
export function fictionalSnapshotHead(slotId, bytes = null, options = {}) {
  const revision = options.revision ?? (bytes ? 1 : 0);
  return { protocol:1, purpose:'vilda-full-state', slotId, epoch:0, revision,
    etag:bytes ? options.etag ?? revision.toString(16).padStart(32,'0') : 'none',
    digest:bytes ? createHash('sha256').update(new Uint8Array(bytes)).digest('hex') : null,
    bound:options.bound ?? false, coveredThrough:options.coveredThrough ?? 0,
    registered:options.registered ?? !!bytes, archive:options.archive ?? null };
}

export function fictionalSnapshotResponse(url, head) {
  const request = new URL(url);
  if (request.pathname !== '/v4/slots/'+head.slotId+'/snapshot') throw new Error('Unexpected fictional snapshot slot');
  const challenge = request.searchParams.get('challenge');
  if (!/^[0-9a-f]{64}$/.test(challenge || '')) throw new Error('Missing fictional snapshot challenge');
  return Response.json({...head,challenge});
}

// Returns the next head only if the submitted bytes and CAS reference match.
export function fictionalSnapshotCommit(url, bytes, previous) {
  const request = new URL(url), query = request.searchParams;
  if (request.pathname !== '/v4/slots/'+previous.slotId+'/snapshot-commit' ||
      Number(query.get('revision')) !== previous.revision+1 || query.get('previous') !== previous.etag) return null;
  const coveredThrough = Number(query.get('coveredThrough'));
  if (!Number.isSafeInteger(coveredThrough) || coveredThrough < previous.coveredThrough) return null;
  const archive = previous.digest ? Object.fromEntries(['revision','etag','digest','bound','coveredThrough'].map(key => [key,previous[key]])) : null;
  const next = fictionalSnapshotHead(previous.slotId,bytes,{revision:previous.revision+1,bound:true,coveredThrough,archive});
  return query.get('digest') === next.digest ? next : null;
}
