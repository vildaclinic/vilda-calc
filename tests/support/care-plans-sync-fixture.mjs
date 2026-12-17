import { fictionalSnapshotCommit, fictionalSnapshotHead, fictionalSnapshotResponse } from './fictional-snapshot.mjs';
import { createHash, randomUUID, webcrypto } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { devices, expect, test } from '@playwright/test';
import { readyForPatient } from './centile-live-fixture.mjs';

// Fresh synthetic accounts only. Every request to the production worker URL is
// intercepted, including WebSocket; no request reaches an account or server.
const WORKER = 'https://sync.vildasync.com';
const PASSWORD = 'Fikcyjny#CareSync2026!aA';
const CORS = {
  'access-control-allow-origin': '*', 'access-control-allow-headers': '*',
  'access-control-allow-methods': 'GET,POST,PUT,DELETE,OPTIONS',
  'access-control-expose-headers': 'ETag',
};

// Keep the released verifier in both browser contexts. Only the local test
// server's public verification key is substituted, also for the older desktop.
const productionProPin = readFileSync(new URL('../../vilda_pro_access.js', import.meta.url), 'utf8')
  .match(/const PUBLIC_KEY='([^']+)'/)[1];
async function fictionalBilling(independentDocuments) {
  const key = await webcrypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const pin = Buffer.from(await webcrypto.subtle.exportKey('raw', key.publicKey)).toString('base64url');
  return {
    async attach(context) {
      await context.route(url => url.hostname === '127.0.0.1' && url.pathname.endsWith('/vilda_pro_access.js'), async route => {
        const response = await route.fetch();
        const script = await response.text();
        expect(script.split(productionProPin), 'one verifier key in the local client').toHaveLength(2);
        // Simulate a peer from before coordinated renewal. Only the public
        // method is missing. Each document still verifies the signed grant.
        let body = script.replace(productionProPin, pin);
        if (independentDocuments) body += '\n;delete window.VildaProAccess.prepareReplacement;\n';
        await route.fulfill({ response, body });
      });
    },
    async grant(slotId) {
      const exp = Math.floor(Date.now() / 1000) + 3600;
      const payload = Buffer.from(JSON.stringify({ plan: 'pro', slotId, exp })).toString('base64url');
      const signature = await webcrypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key.privateKey, new TextEncoder().encode(payload));
      return { plan: 'pro', token: payload + '.' + Buffer.from(signature).toString('base64url') };
    },
  };
}

export function fictionalCareCloud({ preserveSyncPreference = false, onRegistered, independentDocuments = false } = {}) {
  const cloud = { blob: null, etag: 'none', revision: 0, deltas: [], requests: [], pendingUploads: 0 };
  const billing = fictionalBilling(independentDocuments);
  let gate = null, release = null, identity = null;
  cloud.pauseUploads = () => { gate = new Promise(resolve => { release = resolve; }); };
  cloud.resumeUploads = () => { const done = release; gate = null; release = null; if (done) done(); };
  // Only a committed registration can seed another service's identity lookup.
  // Never publish the token itself or refresh the registration on later writes.
  const register = (slot, hash) => {
    identity = { slot, hash };
    onRegistered?.(slot, hash);
  };
  const upload = body => { cloud.blob = body; cloud.etag = (++cloud.revision).toString(16).padStart(32,'0'); };
  cloud.attach = async context => {
    const provider = await billing;
    await provider.attach(context);
    // No clinical account enrollment is needed for these fictional devices.
    await context.route('https://vilda-sync.maciej-4b9.workers.dev/**', route => route.abort());
    await context.route(`${WORKER}/**`, async route => {
      const request = route.request(), method = request.method();
      if (method === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
      const url = new URL(request.url()), endpoint = url.pathname.replace(/^\/v[14]\/slots\/[^/]+\/?/, '');
      const headers = request.headers();
      const item = { method, endpoint, kind: request.resourceType(), body: request.postData() };
      cloud.requests.push(item);
      const json = (status, body) => route.fulfill({ status,
        headers: { ...CORS, 'content-type': 'application/json' }, body: JSON.stringify(body) });
      const slot = url.pathname.split('/')[3];
      const token = /^Bearer ([A-Za-z0-9_-]{43})$/.exec(headers.authorization || '')?.[1];
      const tokenHash = token && createHash('sha256').update(token).digest('hex');
      if (['snapshot','snapshot-commit','blob','status','changes','deltas'].includes(endpoint) &&
          (!tokenHash || (identity && (slot !== identity.slot || tokenHash !== identity.hash)))) return json(401,{});
      if (endpoint === 'snapshot' || endpoint === 'snapshot-commit') {
        const current = () => cloud.head || fictionalSnapshotHead(slot,cloud.blob,{etag:cloud.etag});
        if (endpoint === 'snapshot') {
          // The released Worker anchors the existing legacy bytes on the first authenticated read.
          if (cloud.blob && !cloud.head) cloud.head=current();
          return json(200,await fictionalSnapshotResponse(url,current()).json());
        }
        cloud.pendingUploads++;
        try {
          if (gate) await gate;
          const body = request.postDataBuffer(), next = fictionalSnapshotCommit(url,body,current());
          if (!next) return json(412,{});
          const initial = !cloud.blob;
          cloud.head = next;
          cloud.blob = body; cloud.revision = next.revision; cloud.etag = next.etag;
          if (!identity) register(slot, tokenHash);
          return json(initial ? 201 : 200,{etag:cloud.etag});
        } finally { cloud.pendingUploads--; }
      }
      if (endpoint === 'register' && method === 'POST') {
        if (cloud.blob) return json(409, {});
        const hash = headers['x-auth-token-hash'];
        if (!/^[a-f0-9]{64}$/.test(hash || '')) return json(400,{});
        upload(request.postDataBuffer());
        register(slot, hash);
        return json(201, { etag: cloud.etag });
      }
      if (endpoint === 'status') return json(cloud.blob ? 200 : 404,
        { etag: cloud.etag, size: cloud.blob?.length || 0 });
      if (endpoint === 'blob' && method === 'GET') {
        if (!cloud.blob) return json(404, {});
        if (headers['if-none-match'] === `"${cloud.etag}"`) return route.fulfill({ status: 304, headers: CORS });
        return route.fulfill({ status: 200, headers: { ...CORS, etag: `"${cloud.etag}"`,
          'content-type': 'application/octet-stream' }, body: cloud.blob });
      }
      if (endpoint === 'blob' && method === 'PUT') {
        if (cloud.head) return json(428,{error:{code:'snapshot_update_required',message:'Zaktualizuj aplikację, aby zapisywać pełne kopie tego konta.'}});
        cloud.pendingUploads += 1;
        try {
          if (gate) await gate;
          if (headers['if-match'] && headers['if-match'] !== `"${cloud.etag}"`) return json(412, {});
          upload(request.postDataBuffer()); return json(200, { etag: cloud.etag });
        } finally { cloud.pendingUploads -= 1; }
      }
      if (url.pathname === '/v1/health') {
        return json(200,{api:37,sqlite:true,features:['events','changes-paged','aad']});
      }
      if ((endpoint === 'events' || endpoint === 'delta') && method === 'POST') {
        const body = JSON.parse(request.postData());
        const hash = createHash('sha256').update(token || body.token || '').digest('hex');
        if (slot !== identity?.slot || hash !== identity.hash) return json(401,{});
        const events = endpoint === 'events' ? body.events : [{ ...body.payload, eid:'d:'+randomUUID() }];
        if (!Array.isArray(events) || !events.length || events.length > 200) return json(400,{});
        const accepted = [];
        for (const {eid, ...payload} of events) {
          if (endpoint === 'events' && !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(eid)) return json(400,{});
          const known = cloud.deltas.find(row => row.eid === eid);
          const seq = known?.seq ?? cloud.deltas.length + 1;
          if (!known) cloud.deltas.push({seq,eid,payload});
          accepted.push({seq,eid,dup:!!known});
        }
        if (endpoint === 'delta') return route.fulfill({ status:204, headers:CORS });
        return json(200,{ok:true,accepted,rejected:[],headSeq:cloud.deltas.length,ts:new Date().toISOString()});
      }
      if (endpoint === 'deltas') return json(200,{deltas:cloud.deltas.map(row=>({key:String(row.seq),payload:row.payload}))});
      if (endpoint === 'changes') {
        const since = Number(url.searchParams.get('since') || 0), limit = Number(url.searchParams.get('limit'));
        const rows = cloud.deltas.filter(row => row.seq > since), headSeq = cloud.deltas.length;
        if (!limit) return json(200,{deltas:rows.map(({seq,payload})=>({seq,payload})),count:rows.length,headSeq,snapshotSeq:0});
        const deltas = rows.slice(0,limit), nextSince = deltas.at(-1)?.seq ?? since;
        return json(200,{deltas,count:deltas.length,headSeq,nextSince,truncated:nextSince < headSeq,
          snapshotSeq:0,oldestSeq:1,requiresBase:false,cursorAhead:since > headSeq,blobSeq:0,checkpoint:null,format:'sql'});
      }
      if (endpoint === 'entitlement') {
        const slot = url.pathname.split('/')[3];
        if (method !== 'GET' || !/^Bearer [A-Za-z0-9_-]{43}$/.test(headers.authorization || '') || !/^[a-f0-9]{64}$/.test(slot)) return json(401, {});
        return json(200, await provider.grant(slot));
      }
      return json(404, {});
    });
    await context.routeWebSocket(/vilda-sync\.maciej-4b9\.workers\.dev|sync\.vildasync\.com/, ws => ws.close());
    await context.addInitScript(({ preserveSyncPreference }) => {
      localStorage.setItem('vilda-terms-accepted-v1', JSON.stringify({ version: 1, acceptedAtISO: new Date().toISOString() }));
      localStorage.setItem('analyticsConsent', 'denied');
      localStorage.setItem('pwzNumber', '0000000');
      // Startup/new-device dialogs are outside this scenario. Explicit pulls
      // below still execute the production synchronizer and merge guards.
      if (!preserveSyncPreference || localStorage.getItem('vilda-sync-enabled-v1') === null) localStorage.setItem('vilda-sync-enabled-v1', 'false');
      sessionStorage.setItem('vilda-new-device-restore-shown-v1', '1');
      sessionStorage.setItem('vilda-probe-done-v1', '1');
      // The preceding home release used the account's plan snapshot for its
      // legacy display mode. Current releases derive access from the signed grant.
      const legacyPlan = () => {
        const access = window.VildaProAccess;
        if (access && !access.hasCurrentPlanHint && window.VildaVault?.isUnlocked() && !access.getSnapshot()?.plan) {
          access.setPlan('pro', new Date(Date.now() + 3600_000).toISOString());
        }
      };
      document.addEventListener('DOMContentLoaded', legacyPlan, { once: true });
      document.addEventListener('vilda:session-changed', legacyPlan);
    }, { preserveSyncPreference });
  };
  return cloud;
}

async function openDevice(page, code) {
  await page.goto('/index.html', { waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.VildaVault && window.VildaSync && window.VildaSyncIntegration));
  await page.evaluate(async ({ code, password }) => {
    if (code) await window.VildaVault.importSyncCode(code, password, { label: 'Fikcyjny telefon planów opieki' });
    else await window.VildaVault.createUser(password, { label: 'Fikcyjny komputer planów opieki', iterations: 10000 });
    sessionStorage.setItem('vilda-sync-pulled-v1', '1');
  }, { code, password: PASSWORD });
  // Like the shared synthetic-vault fixture, start a fresh document with the
  // persisted session. Creating an account during the initial guest UI boot
  // would leave its late welcome overlay above the unlocked application.
  await page.reload({ waitUntil: 'load' });
  await readyForPatient(page, { entitlementFromServer: true });
  await page.waitForFunction(() => Boolean(window.VildaCarePlans?.mount));
}

export async function careSyncPair({ page, context, browser, baseURL, mobileTimezoneId = 'Europe/Warsaw', beforeFirstPull }) {
  const cloud = fictionalCareCloud();
  const mobileContext = await browser.newContext({ ...devices['iPhone 15 Pro'], baseURL,
    locale: 'pl-PL', timezoneId: mobileTimezoneId, serviceWorkers: 'block', reducedMotion: 'reduce' });
  try {
    await cloud.attach(context); await cloud.attach(mobileContext);
    await openDevice(page);
    const patientId = await page.evaluate(async () => (await window.VildaVault.savePatient({
      name: 'Fikcyjna Alicja Synchronizacja', user: { lastName: 'Fikcyjna', firstName: 'Alicja', sex: 'F', age: 12, height: 155, weight: 44 },
    }, { dedup: false })).patientId);
    await page.evaluate(() => window.VildaSync.syncPush());
    const code = await page.evaluate(password => window.VildaVault.exportSyncCode(password), PASSWORD);
    const phone = await mobileContext.newPage(); await openDevice(phone, code);
    const slots = await Promise.all([page, phone].map(device => device.evaluate(async () => (await window.VildaVault.getSyncMaterial()).slotId)));
    expect(slots[0]).toBe(slots[1]);
    if (beforeFirstPull) await beforeFirstPull({desktop: page, phone, patientId, cloud, password: PASSWORD});
    await phone.evaluate(() => window.VildaSync.syncPull());
    // A sync-code import creates local credential metadata. The first shared
    // blob adopts the original account metadata and shows this native notice.
    // Acknowledge it exactly as the synthetic account owner would.
    const credentialNotice = phone.getByRole('button', { name: 'Rozumiem', exact: true });
    await expect(credentialNotice).toBeVisible();
    await credentialNotice.click();
    expect(await phone.evaluate(id => window.VildaVault.getPatient(id).then(Boolean), patientId)).toBe(true);
    return { desktop: page, phone, cloud, patientId, close: async () => { cloud.resumeUploads(); await mobileContext.close(); } };
  } catch (error) { cloud.resumeUploads(); await mobileContext.close(); throw error; }
}

export async function pullUntilPlan(page, id, check) {
  // Read every received event through the released paged journal.
  await page.evaluate(() => { delete window.VILDA_SYNC_PAGED; });
  try {
    await expect.poll(async () => {
      await page.evaluate(() => window.VildaSync.syncPull());
      const plan = await page.evaluate(id => window.VildaVault.getCarePlan(id), id);
      return check(plan);
    }, { timeout: 15000, intervals: [100, 250, 500] }).toBe(true);
  } catch (error) {
    // Observe a stalled pull before the caller closes its fictional devices.
    // Do not acquire a writer lock, retry a pull or alter the failed assertion.
    let diagnostic, timer;
    try {
      diagnostic = await Promise.race([page.evaluate(async () => {
        const states = [];
        for (let index = 0; index < localStorage.length; index++) {
          const key = localStorage.key(index);
          if (!key.startsWith('vilda-sync-state-v1:')) continue;
          try {
            const state = JSON.parse(localStorage.getItem(key));
            states.push(Object.fromEntries(['registered', 'localEtag', 'lastSyncAt', 'lastError', 'changesSeq', 'headSeq']
              .filter(field => Object.prototype.hasOwnProperty.call(state, field)).map(field => [field, state[field]])));
          } catch { states.push({ unreadable: true }); }
        }
        const sync = window.VildaSyncIntegration;
        return { locks: await navigator.locks.query(), states,
          syncEnabled: sync?.isSyncEnabled?.(), startupSyncInProgress: sync?.isStartupSyncInProgress?.() };
      }), new Promise(resolve => { timer = setTimeout(() => resolve({ diagnostic: 'page-read-pending' }), 1000); })]);
    } catch (diagnosticError) { diagnostic = { diagnosticError: diagnosticError.message }; }
    finally { clearTimeout(timer); }
    console.warn('Care-plan pull failure, read-only diagnostic:', JSON.stringify(diagnostic));
    try { await test.info().attach('care-plan-pull-diagnostic', { body: JSON.stringify(diagnostic, null, 2), contentType: 'application/json' }); }
    catch { /* Diagnostic attachment must not replace the original error. */ }
    throw error;
  }
}

export async function watchCareBeacons(page, rejectLarge) {
  await page.evaluate(rejectLarge => {
    // Select the supported direct sender, while the other device retains its paged reader.
    window.VILDA_SYNC_PAGED = false;
    const send = navigator.sendBeacon.bind(navigator);
    window.__careSyncBeacons = [];
    navigator.sendBeacon = function (url, body) {
      if (!String(url).endsWith('/events')) return send(url, body);
      const attempt = { size: body?.size || 0, rejected: !!(rejectLarge && body?.size > 65536), text: null };
      window.__careSyncBeacons.push(attempt);
      if (body?.text) body.text().then(text => { attempt.text = text; });
      return attempt.rejected ? false : send(url, body);
    };
  }, rejectLarge);
}
