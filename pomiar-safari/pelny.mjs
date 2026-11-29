import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { once } from 'node:events';
import fs from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const root=process.env.GITHUB_WORKSPACE;
const output=path.join(root,'dowody');
const files=path.dirname(fileURLToPath(import.meta.url));
const read=f=>fs.readFileSync(path.join(files,f),'utf8');
const hash=data=>createHash('sha256').update(data).digest('hex');
const previous=path.join(root,'poprzedni'), candidate=path.join(root,'kandydat');
let served=previous, origin, channel, port=0, born, epoch, stage='poczatek', sequence=0;
const records=[],queue=[],answers=new Map(),ready=new Map();
const token=randomBytes(16).toString('hex');
const marker=token+'!';
const markerStore='niezalezny-wpis-'+token, markerPath='/__kontrola__/'+token;
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.jpg':'image/jpeg','.webp':'image/webp','.ico':'image/x-icon','.woff2':'font/woff2'};
const policy="default-src 'self' data: blob: 'unsafe-inline' 'unsafe-eval'; connect-src 'self' data: blob:; worker-src 'self' blob:; form-action 'self'; base-uri 'self'; object-src 'none'";
const emit=(type,value) => {
  const evt={at:new Date().toISOString(),stage,type,...value};
  fs.appendFileSync(path.join(output,'dowody.jsonl'),JSON.stringify(evt)+'\n');
  if(type==='kartoteki') console.log(JSON.stringify({at:evt.at,type,stage,ids:evt.patients.map(r=>r.patientId),fingerprints:evt.fingerprints}));
  else console.log(JSON.stringify(evt).slice(0,2200));
};
const native=(bin,args)=>JSON.parse(execFileSync(bin,args,{encoding:'utf8',timeout:20000}));
const procs=()=>native(process.env.SAFARI_HELPER,['lista']);
const ax=(action,...args)=>native(process.env.SAFARI_AX,[action,String(born.pid),...args]);
const send=(res,status,mime,body,headers={})=>{res.writeHead(status,{'Content-Type':mime,'Cache-Control':'no-store',...headers});res.end(body);};
async function start(server, number=0) {
  if(server.listening)return;const ok=once(server,'listening');server.listen(number,'127.0.0.1');await ok;
}
async function stop(server) {
  if(!server.listening)return;const closed=once(server,'close');server.close();server.closeAllConnections();await closed;
}
async function until(label, probe, timeout) {
  const end=Date.now()+timeout;
  while(Date.now()<end){const result=await probe();if(result)return result;await delay(240);}
  throw Error('Przekroczono czas '+timeout+' ms: '+label);
}
const remote=createServer(async(req,res)=>{
  const u=new URL(req.url,'http://127.0.0.1');
  const cors={'Access-Control-Allow-Origin':origin,'Vary':'Origin'};
  if(req.headers.origin!==origin||!u.pathname.startsWith('/'+token+'/'))return send(res,403,'text/plain','403');
  const given=u.searchParams.get('etap');
  if(req.method==='GET'&&u.pathname==='/'+token+'/kolejne'){
    const i=queue.findIndex(c=>c.epoch===given);
    if(i<0)return send(res,204,'text/plain','',cors);
    const [cmd]=queue.splice(i,1);return send(res,200,'application/json',JSON.stringify(cmd),cors);
  }
  if(req.method==='POST'&&u.pathname==='/'+token+'/raport'){
    const pieces=[];let size=0;for await(const buf of req){size+=buf.length;if(size>3000000)return send(res,413,'text/plain','413',cors);pieces.push(buf);}
    const evt=JSON.parse(Buffer.concat(pieces));assert.equal(evt.epoch,given);
    if(evt.kind==='odpowiedz'){
      answers.set(evt.seq,evt);
      if(!evt.success)emit('blad-odpowiedzi',evt);
    }else{
      if(evt.kind==='gotowy')ready.set(given,evt);
      emit('karta-sterujaca',evt);
    }
    return send(res,200,'text/plain','ok',cors);
  }
  send(res,404,'text/plain','404',cors);
});
function doc() {
  const cfg={origin,channel,token,marker,markerStore,markerPath};
  return '<!doctype html><html lang="pl"><meta charset="utf-8"><title>Próba rzeczywistej karty Safari</title>'
    +'<style>html,body{margin:0;height:100%}button{width:100%;height:100%;font:36px sans-serif}</style>'
    +'<button id="otworz-pomiar" type="button" aria-label="Otwórz pomiar">Otwórz pomiar</button>'
    +'<script>window.konfiguracjaPomiaru='+JSON.stringify(cfg)+';window.kliniczneKroki='+JSON.stringify(JSON.parse(read('dane.json')))+';</script>'
    +'<script>'+read('klinika.js')+'</script><script>'+read('sterownik.js')+'</script></html>';
}
function neutralWorker() {
  return `const name=${JSON.stringify('neutralny-'+token)},url='/_pomiar/sterownik.html';
self.addEventListener('install',e=>e.waitUntil((async()=>{await(await caches.open(name)).add(url);await self.skipWaiting();})()));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{if(e.request.mode==='navigate'&&new URL(e.request.url).pathname===url)e.respondWith((async()=>await caches.match(url,{cacheName:name})||Response.error())());});`;
}
const traffic={};
const service=createServer((req,res)=>{
  const pathname=decodeURIComponent(new URL(req.url,origin).pathname);
  if(pathname==='/_pomiar/sterownik.html')return send(res,200,'text/html; charset=utf-8',doc(),{'Content-Security-Policy':"default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'unsafe-inline'; worker-src 'self'; connect-src 'self' "+new URL(channel).origin+"; base-uri 'none'"});
  if(pathname==='/_pomiar/neutralny-sw.js')return send(res,200,'text/javascript',neutralWorker(),{'Service-Worker-Allowed':'/_pomiar/'});
  const name=pathname==='/'?'index.html':pathname.slice(1), f=path.resolve(served,name);
  if(!f.startsWith(served+path.sep)||!fs.statSync(f,{throwIfNoEntry:false})?.isFile())return send(res,404,'text/plain','404');
  const stageStats=traffic[stage]||=(Object.create(null));stageStats.requests=(stageStats.requests||0)+1;
  if(['app.html','service-worker-kalorii.js'].includes(name))stageStats[name]=(stageStats[name]||0)+1;
  res.writeHead(200,{'Content-Type':mime[path.extname(name)]||'application/octet-stream','Cache-Control':'no-cache',
    'Content-Security-Policy':policy,'X-DNS-Prefetch-Control':'off'});
  const stream=fs.createReadStream(f);stream.on('error',e=>res.destroy(e));res.once('close',()=>stream.destroy());stream.pipe(res);
});
async function command(name,args={},timeout=100000) {
  const seq=++sequence;queue.push({epoch,seq,name,args});
  const response=await until('Polecenie '+name,()=>answers.get(seq),timeout);
  answers.delete(seq);assert.equal(response.success,true,response.error||name);return response.result;
}
async function openDriver(label) {
  const before=procs();assert.equal(before.instances.length,0,'Zastany proces Safari');
  epoch=label+'-'+randomBytes(5).toString('hex');
  const url=origin+'/_pomiar/sterownik.html?etap='+epoch;
  execFileSync('/usr/bin/open',['-b','com.apple.Safari',url],{timeout:15000});
  born=await until('Nowy PID Safari',()=>{
    const live=procs().instances;if(live.length>1)throw Error('Niejednoznaczny proces Safari');
    return live[0]?.finishedLaunching?live[0]:null;
  },30000);
  const ps=execFileSync('/bin/ps',['-ww','-p',String(born.pid),'-o','command='],{encoding:'utf8'}).trim();
  emit('uruchomienie',{epoch,url,ps,...born});
  await until('Sterownik neutralny nowej sesji',()=>ready.has(epoch),50000);
  const hasControl=current=>current.webArea&&current.url===url&&current.loaded!==false&&
    current.controls?.some(button=>button.id==='otworz-pomiar'||button.labels?.includes('Otwórz pomiar'));
  const axReady=await until('AX: dokument pomiaru, bieżący nonce i fizyczny przycisk',()=>{
    try {const current=ax('odczyt');return hasControl(current)&&current;}catch{return false;}
  },30000);
  emit('gotowy-przycisk-AX',{url:axReady.url,controls:axReady.controls});
  const physicalClick=await until('Zaufane kliknięcie w zidentyfikowanej karcie pomiaru',()=>{
    try {
      const current=ax('odczyt');
      if(!hasControl(current))return null;
      return ax('klik','otworz-pomiar');
    } catch(e) {
      // Ta odmowa występuje przed utworzeniem albo wysłaniem jakiegokolwiek zdarzenia myszy.
      if(String(e).includes('Bieżąca karta nie wskazuje jednoznacznego lokalnego adresu próby'))return null;
      throw e;
    }
  },18000);
  emit('klik-sprzetowy',physicalClick);
  const opened=await command('otwarta');
  emit('prawdziwe-okno',opened);assert.equal(opened.topLevel,true);assert.equal(opened.opener,true);
  assert.equal(opened.opened.trusted,true);assert.equal(opened.opened.active,true);
  let visible=await command('widocznosc');
  for(let i=0;i<6&&visible.document!=='visible';i++){
    emit('przelaczenie-karty',ax('nastepna'));
    await delay(450);
    visible=await command('widocznosc');
  }
  const front=ax('odczyt');
  emit('widoczna-karta-aplikacji',{web:visible,front});
  assert.equal(visible.document,'visible');
  assert.equal(new URL(front.url).pathname,'/app.html');
}
async function quit() {
  if(!born)return;
  const old=born, request=native(process.env.SAFARI_HELPER,['zamknij',String(old.pid),String(old.launchAt)]);
  emit('zamkniecie',{pid:old.pid,request});
  await until('Całkowity brak starego Safari',()=>{
    const code=(()=>{try{execFileSync('/bin/ps',['-p',String(old.pid),'-o','pid='],{stdio:'ignore'});return 0;}catch(e){return e.status;}})();
    return code===1&&procs().instances.length===0;
  },30000);
  emit('proces-zakonczony',{pid:old.pid});born=null;
}
const expectedVersions={pr1:'1.1.598',pr2:'1.1.599'};
async function source(tree) {
  const result={};
  for(const name of ['service-worker-kalorii.js','app.html']){
    const response=await fetch(origin+'/'+name,{cache:'no-store'});assert.equal(response.status,200);
    const servedHash=hash(Buffer.from(await response.arrayBuffer())), fileHash=hash(fs.readFileSync(path.join(tree,name)));
    result[name]={status:response.status,servedHash,fileHash};assert.equal(servedHash,fileHash);
  }
  emit('bajty-wydania',{result});return result;
}
async function verifyState(which,bytes,updateAccepted=false) {
  // Przyjęcie banera wyprzedza czasem zdarzenie kończące activate. Nawigacje po odświeżeniu
  // i pełnym restarcie wymagają już zakończonej aktywacji zarówno kontrolera, jak i rejestracji.
  if(!updateAccepted)await command('aktywowany');
  const actual=await command('stan');emit('stan',actual);
  const states=updateAccepted?['activating','activated']:['activated'];
  assert.ok(states.includes(actual.controller?.state),'Stan aktualnego kontrolera: '+actual.controller?.state);
  assert.ok(states.includes(actual.registration?.active?.state),'Stan zarejestrowanego workera: '+actual.registration?.active?.state);
  assert.equal(actual.topLevel,true);assert.equal(actual.version,expectedVersions[which]);
  const on=which==='pr2';assert.deepEqual(actual.shell,[on,on]);assert.deepEqual(actual.frame,[on,on]);
  const cache='pwa-kalorii-shell-v'+actual.version;
  assert.ok(actual.caches[cache]>0,'Cache aplikacji nie zawiera wpisów');
  assert.equal(actual.shellApp[cache]?.sha256,bytes['app.html'].fileHash);
  return actual;
}
let initial, screenFailure;
async function cards(ids) {
  const pts=await command('czytaj',{ids});
  emit('kartoteki',{patients:pts,fingerprints:pts.map(row=>hash(JSON.stringify(row)))});
  assert.deepEqual(pts.map(p=>p.patientId),ids);
  assert.equal(new Set(ids).size,2);
  for(const pt of pts){assert.ok(pt.snapshots.length>0);for(const s of pt.snapshots){assert.ok(s.snapshotId);assert.ok(s.payload&&typeof s.payload==='object');}}
  if(initial)assert.deepEqual(pts,initial);
  else initial=pts;
}
async function serverDown() {
  const probe=await fetch(origin+'/app.html',{signal:AbortSignal.timeout(4000)}).then(response=>({status:response.status}),error=>({error:error.cause?.code||error.name}));
  emit('brak-polaczenia',{origin,probe});assert.ok(probe.error);
}
try {
  const preflight=procs();emit('profil-systemowy',preflight);assert.equal(preflight.instances.length,0);
  assert.equal(preflight.accessibilityTrusted,true,'Wymagana istniejąca zgoda AX dostarczona przez runner');
  await start(remote);channel='http://127.0.0.1:'+remote.address().port+'/'+token;
  await start(service);port=service.address().port;origin='http://127.0.0.1:'+port;
  stage='PR1 online';const oldBytes=await source(previous);
  await openDriver('pierwszy');
  const {userId,ids}=await command('utworz',{},150000);assert.ok(userId);assert.equal(ids.length,2);
  await command('gotowy',{userId});
  await command('kontroler-poczatkowy',{},150000);
  await verifyState('pr1',oldBytes);await cards(ids);
  stage='PR2 rzeczywista aktualizacja';served=candidate;const newBytes=await source(candidate);
  emit('baner-aktualizacji',{result:await command('zmiana',{nowa:true},190000)});
  await command('gotowy',{userId});await verifyState('pr2',newBytes,true);await cards(ids);
  assert.equal(await command('malutki-zapis'),marker);
  stage='PR2 rzeczywiste odświeżenie offline';await stop(service);await serverDown();
  emit('przed-odswiezeniem',await command('przed-f5'));
  emit('command-r',ax('odswiez'));emit('po-odswiezeniu',await command('po-f5'));
  emit('aktywny-dokument-po-odswiezeniu',ax('odczyt'));
  await command('gotowy',{userId});await verifyState('pr2',newBytes);await cards(ids);
  assert.equal(await command('malutki-odczyt'),marker);
  try {
    const screens=await command('ekrany',{ids},200000);
    emit('ekrany-po-f5-offline',{screens});
  } catch(error) {
    screenFailure=String(error);
    emit('blad-ekranow-offline',{error:screenFailure});
    try { emit('widoczny-stan-przy-bledzie',await command('stan')); } catch(e) { emit('stan-niedostepny',{error:String(e)}); }
  }
  const firstPid=born.pid;
  await command('zamknij-karte');await quit();
  stage='PR2 nowe Safari offline';await serverDown();await openDriver('zimny');
  assert.notEqual(born.pid,firstPid);const secondPid=born.pid;
  await verifyState('pr2',newBytes);
  assert.equal(await command('malutki-odczyt'),marker);
  emit('logowanie',{sameUser:await command('odblokuj',{userId},110000)});
  await command('gotowy',{userId});await cards(ids);
  stage='PR1 zaakceptowany rollback';served=previous;await start(service,port);await source(previous);
  emit('baner-rollbacku',{result:await command('zmiana',{nowa:false},190000)});
  await command('gotowy',{userId});await verifyState('pr1',oldBytes,true);await cards(ids);
  stage='PR1 po fizycznym odświeżeniu po rollbacku';
  emit('przed-odswiezeniem',await command('przed-f5'));
  emit('command-r',ax('odswiez'));emit('po-odswiezeniu',await command('po-f5'));
  await command('gotowy',{userId});await verifyState('pr1',oldBytes);await cards(ids);
  assert.equal(screenFailure,undefined,'Ścieżka ekranów offline: '+screenFailure);
  emit('wynik',{pass:true,userId,ids,firstPid,secondPid,traffic});
} catch(error) {
  emit('wynik',{pass:false,error:String(error),stack:error.stack,traffic});
  try{if(born)emit('interfejs-po-bledzie',ax('odczyt'));}catch(e){emit('blad-interfejsu',{error:String(e)});}
  process.exitCode=1;
} finally {
  try{await quit();}catch(e){emit('zamkniecie-niedostepne',{error:String(e)});process.exitCode=1;}
  await Promise.all([stop(service),stop(remote)]);
}
