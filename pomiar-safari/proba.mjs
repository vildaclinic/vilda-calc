import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import fs from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const output = process.env.OUTPUT;
const record = (type, data) => {
  const line = JSON.stringify({ at: new Date().toISOString(), type, ...data });
  fs.appendFileSync(path.join(output, 'dowody.jsonl'), line + '\n');
  console.log(line);
};
const helper = (...args) => JSON.parse(execFileSync(process.env.SAFARI_HELPER, args, { encoding: 'utf8', timeout: 10000 }));
const list = () => helper('lista');
const token = randomBytes(16).toString('hex');
const marker = token + '!';
assert.equal(Buffer.byteLength(marker), 33);
const markerStore = 'prywatny-znacznik-' + token;
const shellStore = 'prywatny-dokument-' + token;
let origin, channel, onlineCount = 0;
const received = new Map();
const status = (r, code, mime, contents, extra = {}) => { r.writeHead(code, { 'Content-Type': mime, 'Cache-Control': 'no-store', ...extra }); r.end(contents); };
async function listen(server) {
  const ready = once(server, 'listening'); server.listen(0, '127.0.0.1'); await ready;
  return 'http://127.0.0.1:' + server.address().port;
}
async function stop(server) {
  if (!server.listening) return;
  const closed = once(server, 'close'); server.close(); server.closeAllConnections(); await closed;
}
const reporter = createServer(async (req, res) => {
  if (req.url !== '/przebieg/' + token || req.method !== 'POST' || req.headers.origin !== origin)
    return status(res, 403, 'text/plain', 'odmowa');
  const chunks = []; let len = 0;
  for await (const chunk of req) { len += chunk.length; if (len > 65536) return status(res, 413, 'text/plain', 'za duże'); chunks.push(chunk); }
  const row = JSON.parse(Buffer.concat(chunks));
  record('okno-safari', row);
  if (row.step && !received.has(row.step)) received.set(row.step, row);
  status(res, 200, 'text/plain', 'ok', { 'Access-Control-Allow-Origin': origin });
});

function worker() {
  return `const SHELL = ${JSON.stringify(shellStore)};
self.addEventListener('install', event => event.waitUntil((async () => { const cache=await caches.open(SHELL); await cache.add('/kontrola.html'); await self.skipWaiting(); })()));
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', event => {
  const url=new URL(event.request.url);
  if (event.request.mode==='navigate' && url.origin===self.location.origin && url.pathname==='/kontrola.html')
    event.respondWith((async () => (await caches.match('/kontrola.html', { cacheName:SHELL })) || Response.error())());
});`;
}
function html() {
  const config = JSON.stringify({ token, marker, markerStore, shellStore, channel: channel + '/przebieg/' + token });
  return `<!doctype html><html lang="pl"><meta charset="utf-8"><title>Próba trwałego profilu Safari</title><p id="stan">Odczyt</p><script>
(async () => {
 const cfg=${config};
 const step=new URL(location.href).searchParams.get('krok');
 if(!['pierwszy','zimny'].includes(step)) return;
 const row={step,url:location.href,topLevel:window.top===window,ua:navigator.userAgent,
   navType:performance.getEntriesByType('navigation')[0]?.type, secure:isSecureContext};
 try {
  if(step==='pierwszy'){
    await navigator.serviceWorker.register('/kontrola-sw.js',{scope:'/'});
    await navigator.serviceWorker.ready;
    const bound=performance.now()+30000;
    while(!navigator.serviceWorker.controller && performance.now()<bound)await new Promise(r=>setTimeout(r,100));
    if(!navigator.serviceWorker.controller)throw new Error('Brak kontrolera po aktywacji');
    await (await caches.open(cfg.markerStore)).put('/znacznik-'+cfg.token,new Response(cfg.marker));
  }
  const reg=await navigator.serviceWorker.getRegistration();
  row.registration=reg?{scope:reg.scope,worker:reg.active?.scriptURL,state:reg.active?.state}:null;
  row.controller=navigator.serviceWorker.controller?.scriptURL||null;
  row.cacheNames=await caches.keys();
  row.marker=await (await caches.match('/znacznik-'+cfg.token,{cacheName:cfg.markerStore}))?.text()||null;
  const shell=await caches.match('/kontrola.html',{cacheName:cfg.shellStore});
  row.shellStatus=shell?.status||null;
  if(shell)row.shellSha=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await shell.arrayBuffer())),b=>b.toString(16).padStart(2,'0')).join('');
  row.scriptCount=document.scripts.length;
 } catch(error){row.error=String(error);}
 document.getElementById('stan').textContent=JSON.stringify(row);
 await fetch(cfg.channel,{method:'POST',headers:{'Content-Type':'text/plain'},body:JSON.stringify(row)});
})();
</script></html>`;
}
const app = createServer((req, res) => {
  const u = new URL(req.url, origin);
  onlineCount++;
  record('serwer-kontrolny', { path: u.pathname, search: u.search, method: req.method });
  if (u.pathname === '/kontrola-sw.js') return status(res, 200, 'text/javascript', worker(), { 'Service-Worker-Allowed': '/' });
  if (u.pathname === '/kontrola.html') return status(res, 200, 'text/html; charset=utf-8', html(),
    { 'Content-Security-Policy': "default-src 'none'; script-src 'self' 'unsafe-inline'; worker-src 'self'; connect-src 'self' " + channel + "; base-uri 'none'" });
  return status(res, 404, 'text/plain', '404');
});
async function until(label, f, timeout) {
  const end = Date.now()+timeout;
  let data;
  while(Date.now()<end) {
    data = f();
    if(data) return data;
    await delay(320);
  }
  throw new Error(label + ': brak potwierdzenia po '+timeout+' ms');
}
let owned;
async function open(step) {
  assert.equal(list().instances.length, 0, 'Przed uruchomieniem standardowego Safari lista musi być pusta');
  const url = origin + '/kontrola.html?krok=' + step + '&proba=' + token;
  execFileSync('/usr/bin/open', ['-b','com.apple.Safari',url], { timeout:15000 });
  owned = await until('Nowy PID Safari',() => {
    const live=list().instances;
    if(live.length>1) throw Error('Niejednoznaczna instancja');
    return live[0]?.finishedLaunching ? live[0] : null;
  },30000);
  const ps = execFileSync('/bin/ps',['-ww','-p',String(owned.pid),'-o','command='],{encoding:'utf8'}).trim();
  record('otwarto-przez-launchservices',{step,url,ps,...owned});
  return await until('Odpowiedź zwykłej karty '+step,()=>received.get(step),60000);
}
async function quit() {
  if(!owned) return;
  const old=owned;
  const answer=helper('zamknij',String(old.pid),String(old.launchAt));
  record('zwykle-zamkniecie',{pid:old.pid,answer});
  await until('Całkowity koniec procesu '+old.pid,()=>{
    const code = (()=>{try{execFileSync('/bin/ps',['-p',String(old.pid),'-o','pid='],{stdio:'ignore'});return 0;}catch(e){return e.status;}})();
    return code===1 && list().instances.length===0;
  },30000);
  record('brak-procesu',{pid:old.pid}); owned=null;
}
try {
  const preflight=list();
  record('profil-systemowy', preflight);
  assert.equal(preflight.instances.length,0,'Własny prywatny runner musi zaczynać od pustej listy Safari');
  assert.ok(preflight.version && preflight.installedBundle);
  channel=await listen(reporter); origin=await listen(app);
  const first=await open('pierwszy');
  assert.ok(!first.error, first.error);
  assert.equal(first.topLevel,true);
  assert.equal(first.marker,marker);
  assert.equal(first.registration?.state,'activated');
  assert.equal(first.controller,origin+'/kontrola-sw.js');
  assert.equal(first.shellStatus,200);
  const firstPid=owned.pid;
  await quit();
  await stop(app);
  const req=await fetch(origin+'/kontrola.html',{signal:AbortSignal.timeout(3000)}).then(r=>({status:r.status}),e=>({error:e.cause?.code||e.name}));
  record('origin-zatrzymany',{origin,req,onlineCount,channel});
  assert.ok(req.error,'Serwer dokumentu ma zostać fizycznie wyłączony');
  const cold=await open('zimny');
  assert.notEqual(owned.pid,firstPid);
  assert.equal(cold.error,undefined);
  assert.equal(cold.topLevel,true);
  assert.equal(cold.marker,marker);
  assert.deepEqual([...cold.cacheNames].sort(),[...first.cacheNames].sort());
  assert.equal(cold.controller,first.controller);
  assert.deepEqual(cold.registration,first.registration);
  assert.equal(cold.shellSha,first.shellSha);
  assert.equal(cold.shellStatus,200);
  record('wynik',{pass:true,firstPid,secondPid:owned.pid,markerBytes:33,sha256:cold.shellSha});
} catch(error) {
  record('wynik',{pass:false,error:String(error),stack:error.stack});
  process.exitCode=1;
} finally {
  try { await quit(); } catch(error) { record('zamkniecie-niedostepne',{error:String(error)}); process.exitCode=1; }
  await Promise.all([stop(app), stop(reporter)]);
}
