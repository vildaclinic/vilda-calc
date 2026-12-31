/* Full-state sync. The authenticated live head and the device's durable high-water
   mark both fence reads. No legacy transport is selected inside an epoch operation. */
(function (root) {
  'use strict';
  const hex64 = /^[0-9a-f]{64}$/;
  let runtime;
  // A durable checkpoint protects the profile. A newly opened vault (including
  // a cloud-only tab with its own empty store) must first hydrate its own data.
  const hydrated = new WeakMap();
  const observed = new WeakSet();
  const passwordMerges = new WeakSet();
  const patientRecordSources=new WeakMap();
  function patientRecordSource(payload) {
    const source=patientRecordSources.get(payload);
    if (!source) return null;
    source.check(); return source.head;
  }
  async function mergeVerified(vault,payload,head,check,options) {
    check(); patientRecordSources.set(payload,{head,check});
    try { return await vault.mergeSyncPayload(payload,options); }
    finally { patientRecordSources.delete(payload); }
  }
  function verifiedPasswordMerge(options) {
    const proof = options?.epochPasswordProof;
    return passwordMerges.has(proof) ? proof : null;
  }
  function rememberHydration(vault,head,check,credential) {
    if (!observed.has(vault)) {
      observed.add(vault);
      const clear = () => hydrated.delete(vault);
      vault.onLock?.(clear); vault.onUnlock?.(clear);
    }
    hydrated.set(vault,{head,check,credential});
  }
  function sameLocalSession(vault,head) {
    const local = hydrated.get(vault);
    if (!local || !same(local.head,head)) return false;
    try { local.check(); return true; } catch { return false; }
  }
  function error(code, message, status) {
    return Object.assign(new Error(message), {code, httpStatus: status});
  }
  function protocol(ok) {
    if (!ok) throw error('SYNC_EPOCH_INVALID', 'Nieprawidłowa odpowiedź serwera synchronizacji.');
  }
  function repair() { return error('REPAIR_REQUIRED', 'To urządzenie wymaga aktualnego kodu odzyskiwania lub ponownego sparowania.'); }
  function conflict() { return error('SYNC_EPOCH_CONFLICT', 'Stan synchronizacji uległ zmianie.'); }
  // A device admitted by the written code alone has fewer rights for a time. This is not a lost link: the device stays.
  function restricted(readOnly) {
    return error('SYNC_DEVICE_RESTRICTED', readOnly
      ? 'To urządzenie tylko czyta kartotekę. Nowe zmiany nie wysyłają się na serwer. Potwierdź je na innym swoim urządzeniu.'
      : 'To urządzenie dodano samym kodem odzyskiwania. Ta czynność będzie możliwa po 7 dniach od dodania albo po potwierdzeniu urządzenia na innym Twoim urządzeniu.', 423);
  }
  // P-OSTRZEZENIE-KODU. The main window keeps the last answer about this account: a pane has no timer of its own
  // and can be closed at any moment.
  let reader = null, announced = false;
  const pendingNotices = new Map();
  function mainWindow(userId) {
    try {
      const top = root.top;
      if (top && top !== root && top.VildaEpochSync?.noteState && top.VildaVault?.isUnlocked?.() === true && top.VildaVault.getCurrentUser()?.userId === userId) return top;
    } catch { /* A foreign frame keeps its own answer. */ }
    return root;
  }
  // False when the server lets this account only read here.
  function publicationAllowed(vault) {
    try {
      const userId = vault.getCurrentUser()?.userId, host = mainWindow(userId);
      return host === root ? !userId || reader !== userId : host.VildaEpochSync.publicationAllowed(host.VildaVault);
    } catch { return true; }
  }
  function announce(vault, ctx, head) {
    try {
      const userId = vault.getCurrentUser?.()?.userId;
      if (!userId || ctx.ephemeral) return;
      mainWindow(userId).VildaEpochSync.noteState({userId,notice:head.recoveryNotice || null,restrictedUntil:head.restrictedUntil,readOnly:head.readOnly === true});
    } catch { /* A notice must never stop reading the patient record. */ }
  }
  function noteState(state) {
    // Changes made while the device could only read may come from an earlier page or from a pane: send the account once.
    const resumed = reader === state.userId && !state.readOnly;
    reader = state.readOnly ? state.userId : null;
    if (resumed) root.VildaSyncIntegration?.sendWaitingChanges?.();
    const relevant = !!state.notice || state.restrictedUntil !== undefined;
    if (!root.document || (!relevant && !announced)) return;
    announced = relevant;
    notify('stan',state);
  }
  // P-PONOWNE-POLACZENIE. This device lost its link: the main window offers a new one for the profile that is open.
  function noteRelink(vault, open) {
    try {
      const userId = vault.getCurrentUser()?.userId, host = mainWindow(userId);
      if (!userId || !root.document) return;
      if (host !== root) { host.VildaEpochSync.noteRelink(host.VildaVault,open); return; }
      notify('rozlaczenie',{userId,otworz:open === true || pendingNotices.get('rozlaczenie')?.otworz === true});
    } catch { /* A notice must never stop work with the patient record. */ }
  }
  // P-ZMIANA-KODU. The change runs in the main window, also when Settings are open in a pane. Without `step` it only reports
  // that a change started earlier has not been finished: until then this account neither sends nor receives.
  function noteCodeChange(vault, step) {
    try {
      const userId = vault.getCurrentUser()?.userId, host = mainWindow(userId);
      if (!userId || !root.document) return;
      if (host !== root) { host.VildaEpochSync.noteCodeChange(host.VildaVault,step); return; }
      notify('zmiana',{userId,krok:step || pendingNotices.get('zmiana')?.krok || ''});
    } catch { /* A notice must never stop work with the patient record. */ }
  }
  // P-STARSZE-WERSJE: the list, the comparison and the restore open in the main window.
  function noteOlderVersions(vault) {
    try {
      const userId = vault.getCurrentUser()?.userId, host = mainWindow(userId);
      if (!userId || !root.document) return;
      if (host !== root) { host.VildaEpochSync.noteOlderVersions(host.VildaVault); return; }
      notify('starsze',{userId});
    } catch { /* A notice must never stop work with the patient record. */ }
  }
  function notify(name, value) {
    if (root.VildaOstrzezenieKodu) { root.VildaOstrzezenieKodu[name](value); return; }
    const loading = pendingNotices.size > 0;
    pendingNotices.set(name,value);
    if (loading) return;
    const script = root.document.createElement('script');
    script.src = 'vilda_ostrzezenie_kodu.js?v=4';
    script.onload = () => { const last = [...pendingNotices]; pendingNotices.clear(); for (const [key,item] of last) root.VildaOstrzezenieKodu?.[key](item); };
    script.onerror = () => { pendingNotices.clear(); script.remove(); }; // The next read tries again.
    root.document.head.append(script);
  }
  async function deviceRequest(vault, action, body) {
    const session = vault.captureSyncOperationSession(), ctx = await vault.getEpochSyncContext({forTransport:true});
    const check = () => { vault.assertSyncOperationSession(session); ctx.assertCurrent(); };
    if (!ctx) throw repair();
    const answer = await request(path(ctx.slotId,action),ctx.deviceCapability,check,body === undefined ? {} :
      {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
    return {...answer,ownDevice:ctx.deviceId,currentEpoch:ctx.epoch};
  }
  const recoveryDevices = vault => deviceRequest(vault,'recovery-devices');
  const olderVersions = vault => deviceRequest(vault,'versions');
  // Whether to offer older versions at all. After the server stops keeping new ones, those already kept can still be read.
  async function olderVersionsKept(vault) {
    try {
      const response = await (root.fetch || fetch)(runtime.base() + '/v1/health',{cache:'no-store',credentials:'omit'});
      const mode = response.ok && (await root.VildaNetworkBody.json(response,root.VildaNetworkBody.limits.control))?.v4Archive;
      return mode === 'on' || mode === 'off' && (await olderVersions(vault)).versions?.some(item => item?.kind !== 'last') === true;
    } catch { return false; }
  }
  // Reads one older version; nothing is written here or on the server. A version from before a change of the code is opened
  // only by that code, on this device: `previous` = {code,capsule}. The server is not told about the attempt.
  async function readOlderVersion(vault, version, previous) {
    const session = vault.captureSyncOperationSession(), ctx = await vault.getEpochSyncContext({forTransport:true});
    if (!ctx) throw repair();
    const check = () => { vault.assertSyncOperationSession(session); ctx.assertCurrent(); }; check();
    const {epoch,sequence,digest:expected} = version;
    protocol(positive(epoch) && positive(sequence) && hex64.test(expected) && epoch <= ctx.epoch);
    let key = ctx.syncEncKey;
    if (epoch !== ctx.epoch) {
      const service = root.VildaSyncEpoch;
      let secrets;
      if (!previous?.code) throw error('SYNC_PREVIOUS_CODE_REQUIRED','Tę wersję otworzy tylko poprzedni kod odzyskiwania.');
      try { secrets = await service.decodeRecovery(previous.code,{slotId:ctx.slotId,epoch,sequence,digest:expected},previous.capsule); }
      catch (failure) {
        if (failure?.code === 'SYNC_RECOVERY_INVALID') throw failure;
        throw error('SYNC_PREVIOUS_CODE_OTHER','Ten kod nie otwiera tej wersji. Potrzebny jest kod, który działał przed zmianą.');
      }
      try { key = await service.contentKey(secrets.epochKey); }
      finally { for (const part of Object.values(secrets)) part.fill(0); }
      check();
    }
    const bytes = await request(path(ctx.slotId,'version',{epoch,sequence,digest:expected}),ctx.deviceCapability,check,{format:'bytes'});
    const payload = await open({slotId:ctx.slotId,epoch,sequence,digest:expected},key,bytes); check();
    return payload;
  }
  const objectRecovery = vault => deviceRequest(vault,'object-recovery',{});
  const reviewRecoveryDevice = (vault,deviceHash,decision) => deviceRequest(vault,'review-recovery-device',{deviceHash,decision});
  function hex(bytes) { return Array.from(new Uint8Array(bytes), x => x.toString(16).padStart(2, '0')).join(''); }
  function randomId() { return hex(root.crypto.getRandomValues(new Uint8Array(32))); }
  async function digest(bytes) { return hex(await root.crypto.subtle.digest('SHA-256', bytes)); }
  function positive(n) { return Number.isSafeInteger(n) && n > 0; }
  function aad(slotId, epoch, sequence) {
    protocol(hex64.test(slotId) && positive(epoch) && positive(sequence));
    return new TextEncoder().encode(JSON.stringify(['vilda-full-state', 4, slotId, epoch, sequence]));
  }
  async function seal(slotId, epoch, sequence, key, payload) {
    const plain = new TextEncoder().encode(JSON.stringify(payload));
    const iv = root.crypto.getRandomValues(new Uint8Array(12));
    const packed = await runtime.pack(plain);
    const encrypted = await root.crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad(slotId,epoch,sequence)},key,packed);
    const bytes = new Uint8Array(12 + encrypted.byteLength);
    if (bytes.length > root.VildaNetworkBody.limits.blob) throw error('SYNC_PAYLOAD_TOO_LARGE', 'Dane przekraczają limit pełnej synchronizacji.');
    bytes.set(iv); bytes.set(new Uint8Array(encrypted),12);
    return {bytes,digest:await digest(bytes)};
  }
  async function open(head, key, bytes) {
    protocol(bytes.length >= 28 && await digest(bytes) === head.digest);
    const plain = await root.crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.subarray(0,12),
      additionalData:aad(head.slotId,head.epoch,head.sequence)},key,bytes.subarray(12));
    return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await runtime.unpack(plain)));
  }
  function checkpoint(state, slotId) {
    protocol(state && state.protocol === 4 && state.slotId === slotId);
    protocol((state.epoch === 0 && state.sequence === 0 && state.digest === null) ||
      (positive(state.epoch) && positive(state.sequence) && hex64.test(state.digest)));
    return state;
  }
  function same(a,b) { return !!(a && b && a.epoch === b.epoch && a.sequence === b.sequence && a.digest === b.digest); }
  function verifyFloor(head, floor) {
    if (floor && (head.epoch < floor.epoch || head.sequence < floor.sequence ||
        (head.sequence === floor.sequence && !same(head,floor)))) {
      throw error('SYNC_EPOCH_ROLLBACK', 'Serwer zwrócił starszą lub niespójną wersję danych.');
    }
  }
  function path(slotId, action, query, version = 4) {
    protocol(hex64.test(slotId));
    const search = new URLSearchParams(query).toString();
    return runtime.base() + '/v' + version + '/slots/' + slotId + '/' + action + (search ? '?' + search : '');
  }
  async function request(url, credential, check, options = {}) {
    protocol(options.legacy ? /^[A-Za-z0-9_-]{43}$/.test(credential) : hex64.test(credential)); check();
    const network = root.VildaNetworkBody, binary = options.format === 'bytes';
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), binary || options.body ? 180000 : 30000);
    try {
      const response = await (root.fetch || fetch)(url, {method:options.method || 'GET',body:options.body,
        cache:'no-store',credentials:'omit',redirect:'error',signal:controller.signal,
        headers:Object.assign({Authorization:'Bearer ' + credential}, options.headers)});
      check();
      if (!response.ok) {
        if (response.status === 404 || response.status === 410) {
          const problem = await network.json(response,network.limits.control); check();
          throw Object.assign(error('SYNC_EPOCH_HTTP','Nie znaleziono danych synchronizacji.',response.status),{remoteCode:problem?.error?.code});
        }
        if (response.status === 402) {
          root.VildaProAccess?.clearEntitlementToken?.();
          root.VildaSyncIntegration?.warnCloudPublicationRefused?.();
          throw error('PRO_REQUIRED','Chmura nie przyjęła zmian. Po odnowieniu planu PRO ponów synchronizację.',402);
        }
        if (response.status === 428) throw error('SYNC_BILLING_IDENTITY_REQUIRED','Serwer nie potwierdził konta subskrypcji dla tej synchronizacji. Otwórz ponownie sejf i spróbuj ponownie.',428);
        if (response.status === 401 || response.status === 403 || response.status === 426) throw repair();
        if (response.status === 409 || response.status === 412) throw conflict();
        if (response.status === 423) throw restricted(false);
        let remoteCode;
        if ([429,503,507].includes(response.status)) {
          try { remoteCode = (await network.json(response,network.limits.control))?.error?.code; } catch { /* The status is enough. */ }
          check();
        }
        throw Object.assign(error(response.status === 429 ? 'RATE_LIMITED' : 'SYNC_EPOCH_HTTP',
          'Nie udało się uzyskać potwierdzenia synchronizacji (' + response.status + ').', response.status),{remoteCode});
      }
      const result = binary ? await network.bytes(response,network.limits.blob) :
        await network.json(response, options.limit || network.limits.control);
      check();
      return options.withHeaders ? {result,headers:response.headers} : result;
    } catch (failure) {
      check();
      if (failure.name === 'AbortError') throw error('TIMEOUT', 'Upłynął czas oczekiwania na synchronizację.');
      throw failure;
    } finally { clearTimeout(timer); }
  }
  async function readState(slotId, credential, check, options = {}) {
    try { return checkpoint(await request(path(slotId,'state'),credential,check),slotId); }
    catch (failure) {
      check();
      if (!options.quiet && (failure.code === 'REPAIR_REQUIRED' || failure.httpStatus === 410)) {
        const tag = await digest(new TextEncoder().encode(credential)); check();
        await runtime.relink?.(tag,check);
      }
      throw failure;
    }
  }
  function exclusive(slotId, check, job) {
    check();
    const locks = root.navigator && root.navigator.locks;
    if (!locks || typeof locks.request !== 'function') throw error('SYNC_EPOCH_LOCK_UNAVAILABLE','Ta przeglądarka nie obsługuje blokady bezpiecznej synchronizacji.');
    return locks.request('vilda-epoch-sync:' + slotId,{mode:'exclusive'},() => { check(); return job(); });
  }
  async function pull(vault, ctx, check, beginPoll) {
    await vault.ensurePatientRecordHistory?.(); check();
    // An automatic probe may have waited behind another tab or local migration.
    if (beginPoll && !beginPoll()) return null;
    const head = await readState(ctx.slotId,ctx.deviceCapability,check);
    if (head.epoch !== ctx.epoch) throw repair();
    const saved = await ctx.readCheckpoint(); check();
    verifyFloor(head,saved.floor);
    // Persist the authenticated head before any slow fetch, decrypt or local write.
    await ctx.pinCheckpoint(head); check();
    announce(vault,ctx,head);
    if (same(head,saved.applied) && sameLocalSession(vault,head)) return {head,result:{action:'up-to-date',etag:head.digest}};
    const query = {epoch:head.epoch,sequence:head.sequence,digest:head.digest};
    const bytes = await request(path(head.slotId,'blob',query),ctx.deviceCapability,check,{format:'bytes'});
    const payload = await open(head,ctx.syncEncKey,bytes); check();
    const fresh = await readState(ctx.slotId,ctx.deviceCapability,check);
    if (!same(fresh,head)) { verifyFloor(fresh,head); throw conflict(); }
    const beforeApply = await ctx.readCheckpoint(); check(); verifyFloor(head,beforeApply.floor);
    const proof = {check,enrolled:ctx.enrolledPassword};
    passwordMerges.add(proof);
    let mergeResult;
    try { mergeResult = await mergeVerified(vault,payload,head,check,{onProgress:runtime.progress,epochPasswordProof:proof}); }
    finally { passwordMerges.delete(proof); }
    check();
    await ctx.markApplied(head); check();
    rememberHydration(vault,head,check,ctx.ephemeral ? payload.credential ?? null : null);
    runtime.merged(mergeResult);
    return {head,result:{action:'merged',etag:head.digest,mergeResult,staleDevice:mergeResult && mergeResult.staleDevice || null}};
  }
  // The billing identity survives data-line rotation. Only an authenticated publication
  // carries this proof, in headers to the same worker as the device credential.
  function billingHeaders(material) {
    if(!hex64.test(material?.slotId) || !/^[A-Za-z0-9_-]{43}$/.test(material?.authToken))
      throw error('SYNC_BILLING_IDENTITY_REQUIRED','Nie udało się potwierdzić konta subskrypcji. Otwórz ponownie sejf.');
    return {'X-Billing-Slot':material.slotId,'X-Billing-Token':material.authToken};
  }
  async function push(vault, ctx, check, head) {
    const confirmedPublication = root.VildaSyncIntegration?.beginCloudPublication?.();
    const payload = await vault.exportSyncPayload({epochFullState:true}); check();
    if (ctx.ephemeral) {
      // A temporary session has no persistent password wrapper of its own.
      // Carry the credential from the precise head this write replaces.
      const current = hydrated.get(vault);
      protocol(same(current?.head,head)); current.check();
      payload.credential = current.credential;
    }
    const sequence = head.sequence + 1;
    const draft = await seal(ctx.slotId,ctx.epoch,sequence,ctx.syncEncKey,payload); check();
    const query = {epoch:ctx.epoch,sequence,previous:head.digest,op:randomId(),digest:draft.digest};
    const billing=await vault.getSyncMaterial(); check();
    const ack = checkpoint(await request(path(ctx.slotId,'commit',query),ctx.deviceCapability,check,
      {method:'POST',headers:{'Content-Type':'application/octet-stream',...billingHeaders(billing)},body:draft.bytes}),ctx.slotId);
    protocol(same(ack,{epoch:ctx.epoch,sequence,digest:draft.digest}));
    await ctx.pinCheckpoint(ack); check(); await ctx.markApplied(ack); check();
    rememberHydration(vault,ack,check,ctx.ephemeral ? payload.credential : null);
    confirmedPublication?.();
    return {action:'uploaded',bytes:draft.bytes.length,etag:ack.digest};
  }
  async function cycle(vault, ctx, operation, check, beginPoll) {
    for (let attempt = 0; ; attempt++) {
      try {
        const pulled = await pull(vault,ctx,check,attempt===0 ? beginPoll : undefined);
        if (!pulled) return;
        if (operation === 'pull') return pulled.result;
        if (pulled.result.action === 'merged') runtime.notifyPull?.(pulled.result);
        if (pulled.head.readOnly === true) throw restricted(true);
        const pushed = await push(vault,ctx,check,pulled.head);
        return operation === 'full' ? {pull:pulled.result,push:pushed} : pushed;
      } catch (failure) {
        check();
        if (failure.code !== 'SYNC_EPOCH_CONFLICT' || attempt >= 2) throw failure;
      }
    }
  }
  async function run(vault, operation, session, bindPull, beginPoll) {
    const ctx = await vault.getEpochSyncContext({forTransport:true}); session();
    if (!ctx) throw repair();
    const check = () => { session(); ctx.assertCurrent(); };
    if (bindPull) bindPull(ctx.slotId);
    return exclusive(ctx.slotId,check,async () => {
      if (beginPoll && ctx.retirement) return;
      if (ctx.retirement) await retire(vault,ctx,check);
      return cycle(vault,ctx,operation,check,beginPoll);
    });
  }
  // Only the explicit cutover reads v1 data once the pending marker has been set.
  // Read every committed entry beyond the full snapshot, including local edits merged
  // by other clients. Missing or unreadable rows never authorize retirement.
  async function sourceState(material, check) {
    let state;
    try {
      state = checkpoint(await request(path(material.slotId,'state'),material.authToken,check,{legacy:true}),material.slotId);
    } catch (failure) {
      if (failure.remoteCode !== 'slot_not_found') {
        if (failure.code === 'REPAIR_REQUIRED' || failure.httpStatus === 410) {
          check(); await runtime.relink?.('legacy',check);
          if (failure.remoteCode === 'slot_retired') {
            if (typeof root.VildaVault?.requireSyncEpoch === 'function') { await root.VildaVault.requireSyncEpoch(); check(); }
            throw repair();
          }
        }
        throw failure;
      }
      state = {epoch:0,legacyEtag:'none',legacyHead:0,legacyBlobSequence:0};
    }
    protocol(state.epoch === 0 && (state.legacyEtag === 'none' || /^[0-9a-f]{32}$/.test(state.legacyEtag)) &&
      Number.isSafeInteger(state.legacyHead) && Number.isSafeInteger(state.legacyBlobSequence) &&
      state.legacyBlobSequence >= 0 && state.legacyHead >= state.legacyBlobSequence);
    if (state.legacyOldestSequence !== undefined) protocol(positive(state.legacyOldestSequence) && state.legacyOldestSequence <= state.legacyHead + 1);
    if (state.legacyEtag !== 'none') {
      state.snapshot = await runtime.legacyHead(material,check);
      if (state.snapshot.etag !== state.legacyEtag) throw conflict();
      state.legacyBlobSequence = state.snapshot.coveredThrough;
      protocol(state.legacyBlobSequence <= state.legacyHead);
    } else state.legacyBlobSequence = 0;
    return state;
  }
  async function sourcePayload(material,state,check) {
    const {result:bytes,headers} = await request(path(material.slotId,'blob',{},1),material.authToken,check,
      {legacy:true,format:'bytes',withHeaders:true});
    if ((headers.get('ETag') || '').replace(/^"|"$/g,'') !== state.legacyEtag) throw conflict();
    await runtime.legacyValidate(material,state.snapshot,bytes,headers,check);
    const plain = await runtime.legacyDecrypt(bytes,material.syncEncKey);
    const payload = JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await runtime.unpack(plain))); check();
    protocol(Array.isArray(payload?.patients));
    runtime.legacyCheckPayload(payload,state.snapshot,material.slotId);
    await runtime.legacyCurrent(material,state.snapshot,check);
    return {payload,headers};
  }
  function reviewTuple(material,state) {
    const local = runtime.localSource(material.slotId);
    return {sourceSlotId:material.slotId,sourceEtag:state.legacyEtag,sourceHead:state.legacyHead,
      localEtag:local.localEtag || 'none',localHead:local.localHead,
      requiresReview:(local.localEtag || 'none') !== state.legacyEtag || local.localHead !== state.legacyHead ||
        (local.cloudOnly === true && (state.legacyEtag !== 'none' || state.legacyHead > 0)),
      deltaCount:state.legacyHead-state.legacyBlobSequence,
      retainedDeltaCount:state.legacyHead-Math.min(state.legacyOldestSequence ? state.legacyOldestSequence-1 : state.legacyBlobSequence,state.legacyBlobSequence)};
  }
  async function review(vault,check) {
    const material = await vault.getSyncMaterial(); check();
    const state = await sourceState(material,check), tuple = reviewTuple(material,state);
    if (state.legacyEtag !== 'none') {
      const {payload,headers} = await sourcePayload(material,state,check);
      tuple.patientCount = payload.patients.length;
      if (payload.patients.every(p => Array.isArray(p?.snapshots))) {
        tuple.visitCount = payload.patients.reduce((sum,p) => sum + p.snapshots.length,0);
      }
      const updated = headers.get('Last-Modified') || headers.get('X-Slot-Updated-At');
      if (updated && Number.isFinite(Date.parse(updated))) tuple.updatedAt = new Date(updated).toISOString();
    }
    return tuple;
  }
  function stagedHead(ack,draft,staged) {
    return ack.epoch === draft.epoch && (ack.sequence > staged.sequence ||
      (ack.sequence === staged.sequence && ack.digest === staged.digest));
  }
  function matchingSource(a,b) { return !!(a && b && a.sourceSlotId === b.sourceSlotId && a.sourceEtag === b.sourceEtag && a.sourceHead === b.sourceHead); }
  function reviewNeeded(tuple) {
    return Object.assign(error('SYNC_EPOCH_SOURCE_REVIEW','Stan dotychczasowej synchronizacji wymaga przeglądu w Ustawieniach.'),{review:tuple});
  }
  function incompleteSource() {
    return error('SYNC_EPOCH_SOURCE_INCOMPLETE','Dotychczasowa kopia nie obejmuje wszystkich potwierdzonych zmian. Zaktualizuj aplikację na urządzeniu, na którym je zapisano, i zsynchronizuj je przed przełączeniem.');
  }
  async function confirmSource(vault,material,check,approved,requireReview,applySourceEvent,previousSource) {
    const {slotId,authToken} = material;
    const state = await sourceState(material,check), tuple = reviewTuple(material,state);
    const source = {sourceEtag:tuple.sourceEtag,sourceHead:tuple.sourceHead};
    // Only the verified full copy and a source position already committed to
    // this vault's new line attest coverage. The legacy UI cursor is a hint.
    let cursor = state.legacyBlobSequence;
    if (previousSource) {
      if (previousSource.sourceSlotId !== slotId || previousSource.sourceHead > state.legacyHead) throw conflict();
      cursor = Math.max(cursor, previousSource.sourceHead);
    }
    if (!requireReview && !tuple.requiresReview && cursor === state.legacyHead &&
        (!state.snapshot || state.snapshot.applied)) return source;
    if ((requireReview || tuple.requiresReview) && !matchingSource(approved,tuple)) throw reviewNeeded(tuple);
    if (state.legacyEtag !== 'none' && previousSource?.sourceEtag !== state.legacyEtag) {
      const {payload} = await sourcePayload(material,state,check);
      await mergeVerified(vault,payload,state.snapshot,check,{onProgress:runtime.progress}); check();
    }
    if (cursor < state.legacyHead && (state.legacyOldestSequence !== 1 || typeof applySourceEvent !== 'function')) {
      throw incompleteSource();
    }
    while (cursor < state.legacyHead) {
      const page = await request(path(slotId,'changes',{since:cursor,limit:200},1),authToken,check,
        {legacy:true,limit:root.VildaNetworkBody.limits.page});
      if (!runtime.allowSourcePage(page,slotId,cursor)) throw incompleteSource();
      protocol(Array.isArray(page.deltas) && page.deltas.length > 0 && page.deltas.length <= 200 &&
        Number.isSafeInteger(page.headSeq) && page.headSeq >= state.legacyHead);
      for (const entry of page.deltas) {
        if (cursor === state.legacyHead) break;
        protocol(entry && entry.seq === cursor + 1);
        if (!entry.payload || entry.gap) throw incompleteSource();
        const applied = await applySourceEvent(entry.payload,{slotId,eid:entry.eid,epoch:0}); check();
        if (!applied || applied.status !== 'applied') {
          throw incompleteSource();
        }
        cursor = entry.seq;
      }
    }
    return source;
  }
  async function retire(vault,ctx,check,approved) {
    const source = await vault.getSyncMaterial(); check();
    protocol(source.slotId === ctx.retirement.sourceSlotId && source.slotId !== ctx.slotId);
    let cursor = ctx.retirement;
    for (let attempt = 0; ; attempt++) {
      // Verify that the independent line is reachable using the new device's proof.
      await pull(vault,ctx,check);
      const continueSource = await runtime.guardSource(source.slotId,source.authToken); check();
      try {
        continueSource();
        const result = await request(path(source.slotId,'retire',{etag:cursor.sourceEtag,head:cursor.sourceHead}),
          source.authToken,check,{legacy:true,method:'POST'});
        protocol(result.retired === true);
      } catch (failure) {
        if (failure.remoteCode === 'slot_not_found' && cursor.sourceEtag === 'none' && cursor.sourceHead === 0 && attempt < 2) {
          protocol(hex64.test(source.authTokenHash));
          const identity = await request(path(source.slotId,'register-identity',{},1),source.authToken,check,
            {legacy:true,method:'POST',headers:{'X-Auth-Token-Hash':source.authTokenHash}});
          protocol(identity.ok === true && identity.slotId === source.slotId);
          continue;
        }
        if (failure.code !== 'SYNC_EPOCH_CONFLICT' || attempt >= 2) throw failure;
        cursor = await confirmSource(vault,source,check,approved,true,ctx.applyLegacySourceEvent,ctx.retirement);
        await cycle(vault,ctx,'push',check);
        await ctx.setRetirementSource(cursor); check(); continue;
      }
      await ctx.finishRetirement(); check(); return;
    }
  }
  async function erase(vault,session) {
    const status = await vault.getSyncEpochStatus(); session();
    if (status.erased) return {action:'deleted'};
    if (status.started || status.retirementPending) throw error('SYNC_EPOCH_PENDING','Najpierw dokończ rozpoczęte przełączenie synchronizacji.');
    const ctx = await vault.getEpochSyncContext({forTransport:true}); session();
    if (!ctx) throw repair();
    const check = () => { session(); ctx.assertCurrent(); };
    return exclusive(ctx.slotId,check,async () => {
      const saved = await ctx.readCheckpoint(); check();
      let head;
      try { head = await readState(ctx.slotId,ctx.deviceCapability,check,{quiet:true}); }
      catch (failure) {
        if (failure.httpStatus !== 410 || failure.remoteCode !== 'slot_erased') {
          if (failure.code === 'REPAIR_REQUIRED') { check(); await runtime.relink?.(ctx.deviceId,check); }
          throw failure;
        }
        // The tombstone can precede physical cleanup. Resume the same command
        // using the durable tuple pinned before the first deletion request.
        if (!saved.floor) throw failure;
        head = saved.floor;
      }
      if (head.epoch !== ctx.epoch) throw repair();
      verifyFloor(head,saved.floor);
      await ctx.pinCheckpoint(head); check();
      const query = {epoch:head.epoch,sequence:head.sequence,digest:head.digest};
      const removed = await request(path(ctx.slotId,'erase',query),ctx.deviceCapability,check,{method:'POST'});
      protocol(removed.erased === true);
      await ctx.markErased(); hydrated.delete(vault); session(); return {action:'deleted'};
    });
  }
  // Answers after which the server surely keeps the old code. 503 counts only with a reason given before anything is written.
  function refusedChange(failure) {
    return ['SYNC_EPOCH_CONFLICT','PRO_REQUIRED','SYNC_BILLING_IDENTITY_REQUIRED','SYNC_DEVICE_RESTRICTED','RATE_LIMITED'].includes(failure?.code)
      || [400,413,507].includes(failure?.httpStatus) || ['archive_unavailable','quota_freeze','quota_inventory_required','billing_unavailable'].includes(failure?.remoteCode);
  }
  async function activate(vault,password,code,session,options = {}) {
    const legacy = await vault.getSyncMaterial(); session();
    const status = await vault.getSyncEpochStatus(); session();
    if (status.retirementPending && !status.pending) {
      const ctx = await vault.getEpochSyncContext({forTransport:true}); session();
      const check = () => { session(); ctx.assertCurrent(); };
      await exclusive(ctx.slotId,check,() => retire(vault,ctx,check,options.reviewedSource)); return {action:'activated'};
    }
    let previous;
    if (status.active && !status.started) {
      const ctx = await vault.getEpochSyncContext({forTransport:true}); session();
      const check = () => { session(); ctx.assertCurrent(); };
      previous = await exclusive(ctx.slotId,check,async () => (await pull(vault,ctx,check)).head);
      // Refused later, a started change would stop the ordinary synchronization.
      if (previous.restrictedUntil !== undefined) throw restricted(previous.readOnly === true);
    }
    if (!status.active && !status.erased) {
      await runtime.guardSource(legacy.slotId,legacy.authToken); session();
      if (!status.started) {
        const observed = reviewTuple(legacy,await sourceState(legacy,session));
        if (observed.requiresReview && !matchingSource(options.reviewedSource,observed)) throw reviewNeeded(observed);
      }
    }
    const draft = await vault.beginSyncEpochTransition(password,code,options.keepRecoveryPasskeys); session();
    const check = () => { session(); draft.assertCurrent(); };
    return exclusive(draft.slotId,check,async () => {
      const rotate = draft.previousEpoch > 0;
      let staged = await draft.readSubmission(); check();
      let old, ack, sent = !!staged, taken = false;
      // Lost response: accept only the new credential and the exact durable candidate.
      const accepted = async () => {
        let head;
        try { head = await readState(draft.slotId,draft.deviceCapability,check,{quiet:true}); }
        catch (failure) { if (failure.code !== 'REPAIR_REQUIRED' && failure.httpStatus !== 404) throw failure; }
        if (head) protocol(stagedHead(head,draft,staged));
        return head;
      };
      if (staged) ack = await accepted();
      if (!ack) try {
        if (rotate) {
          old = await readState(draft.slotId,draft.previousDeviceCapability,check);
          if (old.epoch !== draft.previousEpoch) throw repair();
          if (staged ? old.digest !== staged.previous || old.sequence + 1 !== staged.sequence : !same(old,previous)) throw conflict();
        }
        if (!staged) {
          const source = rotate || draft.sourceRetired ? {} : await confirmSource(vault,legacy,check,options.reviewedSource,false,draft.applyLegacySourceEvent);
          const sequence = rotate ? old.sequence + 1 : 1;
          const payload = await vault.exportSyncPayload({epochFullState:true}); check();
          const sealed = await seal(draft.slotId,draft.epoch,sequence,draft.syncEncKey,payload); check();
          staged = await draft.stageSubmission({...source,...sealed,sequence,previous:rotate ? old.digest : null,
            keepRecoveryPasskeys:options.keepRecoveryPasskeys === true || options.keepRecoveryPasskeys === undefined && draft.keepRecoveryPasskeys === true}); check();
        }
        const query = {epoch:draft.epoch,sequence:staged.sequence,digest:staged.digest,op:draft.operationId,deviceHash:draft.deviceHash};
        if (rotate) {
          protocol(Array.isArray(old.recoveryRecipients));
          if (staged.keepRecoveryPasskeys === true) {
            const recipients = await draft.prepareRecipients(old.recoveryRecipients); check();
            const prepared = await request(path(draft.slotId,'prepare-recovery'),draft.previousDeviceCapability,check,{method:'POST',
              headers:{'Content-Type':'application/json'},body:JSON.stringify({epoch:draft.epoch,op:draft.operationId,keepRecoveryPasskeys:true,recipients})});
            protocol(same(checkpoint(prepared,draft.slotId),old));
            query.keepRecoveryPasskeys = '1';
          }
          query.previous = staged.previous;
        }
        const endpoint = rotate ? 'rotate' : 'create', credential = rotate ? draft.previousDeviceCapability : draft.creationSeed;
        sent = true;
        const post = await request(path(draft.slotId,endpoint,query),credential,check,{method:'POST',body:staged.bytes,
          headers:{'Content-Type':'application/octet-stream','X-Recovery-Hash':draft.recoveryHash,'X-Recovery-Capsule':draft.recoveryCapsule,...billingHeaders(legacy)}});
        taken = true;
        protocol(same(checkpoint(post,draft.slotId),{epoch:draft.epoch,sequence:staged.sequence,digest:staged.digest}));
        ack = await readState(draft.slotId,draft.deviceCapability,check);
        protocol(stagedHead(ack,draft,staged));
      } catch (failure) {
        check();
        // A started change stops the ordinary synchronization, so one that surely did not happen is taken back.
        // Without a clear answer it stays started: only finishing it tells which code works.
        if (!rotate || taken || sent && !refusedChange(failure)) throw failure;
        // An earlier request of the same change may have arrived in the meantime.
        if (sent) try { ack = await accepted(); } catch { check(); throw failure; }
        check();
        if (!ack) { await draft.retryRotation(!sent).catch(() => {}); check(); throw failure; }
      }
      await draft.commit(ack); session();
      const current = await vault.getEpochSyncContext({forTransport:true}); session();
      const currentCheck = () => { session(); current.assertCurrent(); };
      if (current.retirement) await retire(vault,current,currentCheck,options.reviewedSource);
      return {action:rotate ? 'rotated' : 'activated',epoch:ack.epoch,sequence:ack.sequence};
    });
  }
  root.VildaEpochSync = Object.freeze({configure(helpers) { runtime = helpers; },seal,readState,run,erase,activate,review,verifiedPasswordMerge,patientRecordSource,
    publicationAllowed,noteState,noteRelink,noteCodeChange,noteOlderVersions,recoveryDevices,olderVersions,olderVersionsKept,readOlderVersion,objectRecovery,reviewRecoveryDevice});
})(typeof window !== 'undefined' ? window : globalThis);
