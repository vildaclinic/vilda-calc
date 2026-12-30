import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installUiIntentFixture } from '../fixtures/ui-intent-unit-fixture.mjs';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const exporterSource=fs.readFileSync(path.join(root,'vilda_data_import_export.js'),'utf8');
const panelSource=fs.readFileSync(path.join(root,'vilda_panel_pacjent.js'),'utf8');
const consumerSource=fs.readFileSync(path.join(root,'vilda_skok_docpro.js'),'utf8');
const initSource=fs.readFileSync(path.join(root,'vilda_init.js'),'utf8');
const customSource=fs.readFileSync(path.join(root,'custom-fixes.js'),'utf8');
const visitSource=fs.readFileSync(path.join(root,'vilda_visit_context.js'),'utf8');
const {parse}=createRequire(import.meta.url)('espree');
const canonicalCallbacks=[];
function findCanonical(node,ancestors=[]){
 if(!node||typeof node!=='object')return;
 if(node.type==='CallExpression'&&node.callee?.object?.name==='document'
  &&node.callee?.property?.name==='addEventListener'&&node.arguments[0]?.value==='vilda:patient-loaded'
  &&ancestors.some(parent=>parent.type==='FunctionDeclaration'&&parent.id?.name==='S')){
  const callback=node.arguments[1];
  if(callback?.type==='FunctionExpression'&&customSource.slice(callback.start,callback.end).includes('window._vildaCurrentPatientId=c'))canonicalCallbacks.push(callback);
 }
 for(const value of Object.values(node)){
  if(Array.isArray(value))value.forEach(child=>findCanonical(child,[...ancestors,node]));
  else if(value&&typeof value==='object')findCanonical(value,[...ancestors,node]);
 }
}
findCanonical(parse(customSource,{ecmaVersion:'latest'}));
if(canonicalCallbacks.length!==1)throw new Error('Expected the actual canonical patient-loaded listener inside custom-fixes S');
const canonicalCallback=customSource.slice(canonicalCallbacks[0].start,canonicalCallbacks[0].end);
const clone=value=>value==null?value:JSON.parse(JSON.stringify(value));
const X={version:1,name:'Fikcyjny Start',user:{age:8,ageMonths:0,sex:'M',height:126,weight:25}};
const Y={version:1,name:'Fikcyjny Cel',user:{age:11,ageMonths:0,sex:'F',height:141,weight:36}};
const ID_X='fictional-source-patient',ID_Y='fictional-target-patient',ID_Z='fictional-newer-patient';
function events(target={}){const map=new Map();return Object.assign(target,{
 addEventListener(type,fn){if(!map.has(type))map.set(type,[]);map.get(type).push(fn)},
 removeEventListener(type,fn){map.set(type,(map.get(type)||[]).filter(x=>x!==fn))},
 dispatchEvent(event){for(const fn of [...(map.get(event.type)||[])])fn(event);return true},
})}
function storage(){const map=new Map();return {getItem:key=>map.get(key)??null,setItem:(key,value)=>map.set(key,String(value)),removeItem:key=>map.delete(key),key:i=>[...map.keys()][i]??null,get length(){return map.size}}}
async function flush(){for(let i=0;i<12;i++)await Promise.resolve()}
function environment({session=X,sourcePatient=ID_X,initialPid=null,publisher=true}={}){
 const observers=new Set(),body={},frames=[],appReady=[],ss=storage(),ls=storage();let modal=null,current=clone(session),epoch=1,user='fictional-account',unlocked=true,authReady=true,frameHidden=false;
 const doc=events({readyState:'complete',hidden:false,body,documentElement:{classList:{contains:()=>false,add(){},remove(){}}},getElementById:()=>null,querySelector:s=>s==='.vug-backdrop'?modal:null,querySelectorAll:()=>[]});
 const host=events({document:{},history:{state:{shellNavId:7,shellView:'docpro'}},location:{hash:'#/docpro'}});
 function mutate(target,attribute){for(const o of observers)if(o.target===target&&(!attribute||!o.options.attributeFilter||o.options.attributeFilter.includes(attribute)))Promise.resolve().then(()=>{if(observers.has(o))o.callback([{type:attribute?'attributes':'childList',attributeName:attribute}])})}
 const frame={};Object.defineProperty(frame,'hidden',{get:()=>frameHidden,set:value=>{if(frameHidden!==value){frameHidden=value;mutate(frame,'hidden')}}});
 class Observer{constructor(callback){this.callback=callback}observe(target,options){this.target=target;this.options=options;observers.add(this)}disconnect(){observers.delete(this)}}
 const win=events({document:doc,sessionStorage:ss,localStorage:ls,parent:host,frameElement:frame,location:{href:'http://localhost/docpro.html?embedded=1',pathname:'/docpro.html'},
 setTimeout,clearTimeout,setInterval,clearInterval,Promise,MutationObserver:Observer,CustomEvent:class{constructor(type,options){this.type=type;this.detail=options?.detail}},
 requestAnimationFrame:fn=>{frames.push(fn);return frames.length},cancelAnimationFrame(){},VildaGuestMode:false,_vildaCurrentPatientId:initialPid,
 });win.window=win;win.self=win;
 if(sourcePatient!==null)ss.setItem('vildaCurrentPatientId',sourcePatient);
 const vault={isUnlocked:()=>unlocked,getCurrentUser:()=>unlocked?{userId:user}:null,captureSyncOperationSession:()=>{if(!unlocked)throw new Error('locked');return {epoch,user}},assertSyncOperationSession:ticket=>{if(!unlocked||ticket.epoch!==epoch||ticket.user!==user)throw new Error('stale')},
 onUnlock(fn){this.unlockListeners.push(fn)},onLock(fn){this.lockListeners.push(fn)},unlockListeners:[],lockListeners:[],
 getPatient:vi.fn(async id=>({patientId:id,snapshotCount:1,snapshots:[{savedAtISO:'2026-10-31T12:00:00Z',payload:clone(Y)}]})),savePatient:vi.fn(async()=>({patientId:ID_X,snapshotId:'fictional-snapshot'}))};
 win.VildaVault=vault;win.VildaAuthUI={isBootReady:()=>authReady};
 const persistence={getStorage:()=>ss,readMainSession:vi.fn(()=>clone(current)),writeMainSession:vi.fn(value=>{current=clone(value);return true}),clearMainSession:vi.fn(()=>{current=null;return true}),readClcrSession:()=>null};win.VildaPersistence=persistence;
 new Function('window','globalThis',panelSource)(win,win);
 new Function('window','globalThis',exporterSource)(win,win);const api=win.VildaDataImportExport;
 // Use the real publisher and native registration lifecycle, rather than a
 // synthetic setter that cannot establish the receiver's readiness contract.
 new Function('window','globalThis',initSource)(win,win);
 if(publisher===true)win.VildaInit.safeInit('custom-fixes:sidebar-menu',()=>{
  doc.addEventListener('vilda:patient-loaded',new Function('window','a','return ('+canonicalCallback+');')(win,()=>{}));
 });
 if(publisher==='missing')delete win.VildaInit;
 const initialApply=vi.fn(()=>{win._vildaCurrentPatientId=sourcePatient;return true});
 const options={persistence,collectUserData:()=>clone(current||X),anyDataEntered:()=>false,applyLoadedData:initialApply,vildaAppOnReady:(_name,fn)=>appReady.push(fn)};
 const applied=vi.fn(value=>api.applyLoadedData(value)),highlight=vi.fn();win.applyLoadedData=applied;
 const start=consumerSource.indexOf('// A GH navigation intent waits for the FIRST restore'),end=consumerSource.indexOf('function start() {',start);
 if(start<0||end<0)throw new Error('Actual consumer source missing');
 const N=new Function('window','document','_scrollToGhPoint','setTimeout',consumerSource.slice(start,end)+';return _consumeGhJump;')(win,doc,highlight,setTimeout);
 const calls=[];let guardMode='cancel';
 win.VildaUnsavedGuard={run:vi.fn(opt=>{calls.push(opt);if(guardMode==='cancel')opt.onCancel();else if(guardMode==='proceed')opt.onProceed();else showModal()})};
 function showModal(){modal={isConnected:true,parentNode:body};mutate(body);return modal}
 function removeModal(){const m=modal;if(m){m.isConnected=false;m.parentNode=null;modal=null;mutate(body)}}
 const prepareIntent=installUiIntentFixture(win,vault);
 async function intent(id=ID_Y,point='fictional-point'){return prepareIntent('gh-jump',{patientId:id,ghPointId:point,ts:Date.now()})}
 async function finishBoot(){api.initMainSessionPersistence(options);for(const fn of appReady.splice(0))fn();while(frames.length){frames.shift()();await flush()}vi.advanceTimersByTime(0);await flush()}
 return {win,doc,host,frame,ss,vault,persistence,api,options,initialApply,applied,highlight,N,calls,frames,appReady,
 intent,showModal,removeModal,finishBoot,guardMode:value=>{guardMode=value},runFrame:()=>{const fn=frames.shift();if(!fn)throw new Error('No queued frame');fn()},
 setSession:value=>{current=clone(value)},switchAccount:()=>{user='fictional-other-account';epoch++},lock:()=>{unlocked=false;epoch++},setAuth:(a,b)=>{authReady=a;unlocked=b},
 notifyUnlock:()=>{for(const fn of vault.unlockListeners)fn({userId:user,trigger:'restore'})},observerCount:()=>observers.size,
 };
}
beforeEach(()=>{vi.useFakeTimers();vi.setSystemTime(new Date('2026-10-31T12:00:00Z'))});
afterEach(()=>{vi.clearAllTimers();vi.useRealTimers()});

describe('producer startup settlement from actual Kt/Fe/Mt',()=>{
 it('includes app-ready, both queued frames, restore and finalizer before resolving',async()=>{
  const h=environment(),done=vi.fn();h.api.whenInitialMainSessionRestoreSettled().then(done);await flush();expect(done).not.toHaveBeenCalled();
  h.api.initMainSessionPersistence(h.options);await flush();expect(done).not.toHaveBeenCalled();h.appReady.shift()();
  h.runFrame();await flush();expect(h.initialApply).not.toHaveBeenCalled();expect(done).not.toHaveBeenCalled();
  h.runFrame();await flush();expect(h.initialApply).toHaveBeenCalledTimes(1);expect(h.win.__vildaPersistRestoring).toBe(true);expect(done).not.toHaveBeenCalled();
  h.runFrame();expect(done).not.toHaveBeenCalled();vi.runOnlyPendingTimers();await flush();expect(h.win.__vildaPersistRestoring).toBe(false);expect(done).toHaveBeenCalledWith({ready:true,reason:'restored',waited:true});
  expect(await h.api.whenInitialMainSessionRestoreSettled()).toEqual({ready:true,reason:'restored',waited:false});
 });
 it('settles a genuinely absent session without needing Mt',async()=>{const h=environment({session:null});const p=h.api.whenInitialMainSessionRestoreSettled();await h.finishBoot();expect(await p).toEqual({ready:true,reason:'empty',waited:true});expect(h.initialApply).not.toHaveBeenCalled()});
 it('settles a deliberate anonymous-form skip and preserves the form',async()=>{const h=environment({sourcePatient:null});h.options.anyDataEntered=()=>true;const p=h.api.whenInitialMainSessionRestoreSettled();await h.finishBoot();expect(await p).toEqual({ready:true,reason:'kept-form',waited:true});expect(h.initialApply).not.toHaveBeenCalled()});
 it.each(['reader','storage','throw','missing-apply'])('does not grant readiness after %s failure',async kind=>{const h=environment();if(kind==='reader')delete h.persistence.readMainSession;if(kind==='storage')h.persistence.getStorage=()=>null;if(kind==='throw')h.persistence.readMainSession.mockImplementation(()=>{throw new Error('fictional read failure')});if(kind==='missing-apply'){h.options.applyLoadedData=null;delete h.win.applyLoadedData;}const p=h.api.whenInitialMainSessionRestoreSettled();await h.finishBoot();expect((await p).ready).toBe(false)});
 it('settles explicit false apply only after actual finalizer cleanup',async()=>{const h=environment();h.initialApply.mockReturnValue(false);const p=h.api.whenInitialMainSessionRestoreSettled();await h.finishBoot();expect(await p).toEqual({ready:false,reason:'apply-refused',waited:true});expect(h.win.__vildaPersistRestoring).toBe(false)});
 it('waits for the actual auth resume before its restore attempt',async()=>{const h=environment();h.setAuth(false,false);const p=h.api.whenInitialMainSessionRestoreSettled(),done=vi.fn();p.then(done);h.api.restoreMainSessionIfAny(h.options);await flush();expect(done).not.toHaveBeenCalled();h.setAuth(true,true);h.notifyUnlock();while(h.frames.length){h.runFrame();await flush()}vi.runOnlyPendingTimers();await flush();expect(await p).toMatchObject({ready:true,reason:'restored',waited:true})});
 it('marks real successful own save as supersession for old waiters only',async()=>{const h=environment();const p=h.api.whenInitialMainSessionRestoreSettled();expect((await h.api.saveUserDataWithReceipt({collectUserData:()=>clone(X)})).saved).toBe(true);expect(await p).toEqual({ready:true,reason:'superseded-save',waited:true});expect(await h.api.whenInitialMainSessionRestoreSettled()).toEqual({ready:true,reason:'superseded-save',waited:false})});
 it('settles actual full Clear and does not reopen after a later restore attempt',async()=>{const h=environment();const p=h.api.whenInitialMainSessionRestoreSettled();expect(h.api.clearAllData()).toBe(true);expect(await p).toEqual({ready:true,reason:'superseded-clear',waited:true});await h.finishBoot();expect(await h.api.whenInitialMainSessionRestoreSettled()).toEqual({ready:true,reason:'superseded-clear',waited:false})});
 it('settles scheduling failure instead of leaving the consumer waiting',async()=>{const h=environment();h.win.requestAnimationFrame=()=>{throw new Error('fictional scheduling failure')};const p=h.api.whenInitialMainSessionRestoreSettled();h.api.initMainSessionPersistence(h.options);expect(()=>h.appReady.shift()()).toThrow('fictional scheduling failure');expect(await p).toEqual({ready:false,reason:'schedule-failed',waited:true})});
});

function anonymousVisitStartup(name = '', nativeState = {}) {
  const h = environment({ sourcePatient: null });
  h.win.crypto = { randomUUID: vi.fn(() => '61a61db1-cb49-4c6a-8197-72789ba6dd23') };
  const fields = {
    name, age: '13', ageMonths: '0', sex: 'M', height: '158', weight: '46', advMotherHeight: '167',
  };
  const inputs = new Map(Object.entries(fields).map(([id, value]) => [id, { id, value, tagName: 'INPUT' }]));
  h.doc.getElementById = id => inputs.get(id) || null;
  Object.assign(h.win, nativeState);
  new Function('window', 'globalThis', visitSource)(h.win, h.win);
  const context = h.win.VildaVisitContext;
  const payload = h.api.captureCurrentUserDataReadOnly();
  const visit = context.create({ patientId: null, clinicalDateISO: '2026-10-31' });
  h.win.crypto.randomUUID.mockClear();
  const session = { ...payload, visit };
  h.setSession(session);
  h.options.anyDataEntered = () => true;
  const readVisit = () => context.capture(payload, { patientId: null, readOnly: true });
  return { ...h, session, visit, context, inputs, readVisit };
}

describe('native startup of an unassigned visit with a populated form', () => {
  it.each(['', 'Fikcyjny Niezapisany'])('continues the saved visit for name %j without full apply, field changes or new writes', async name => {
    const h = anonymousVisitStartup(name);
    const before = h.api.captureCurrentUserDataReadOnly();
    expect(h.readVisit()).toBeNull();

    await h.finishBoot();

    expect(h.api.getInitialMainSessionRestoreState()).toEqual({ ready: true, reason: 'kept-form' });
    expect(h.readVisit()).toEqual(h.visit);
    expect(h.api.captureCurrentUserDataReadOnly()).toEqual({ ...before, visit: h.visit });
    expect(h.initialApply).not.toHaveBeenCalled();
    expect(h.persistence.writeMainSession).not.toHaveBeenCalled();
    expect(h.win.crypto.randomUUID).not.toHaveBeenCalled();
  });

  // P-SZKIC-F5-POKWITANIE: the examination comes back from the draft itself, and the growth results depend on it.
  it.each(['same', 'other weight', 'other name', 'other result', 'edited before', 'refused examination', 'other visit examination',
    'session replaced during the restore', 'weight changed during the restore', 'no examination in the draft'])(
    'compares the draft only after its own puberty examination is back in the form (%s)', async cause => {
      const h = anonymousVisitStartup('Fikcyjna Wizyta');
      const examination = { version: 1, sex: 'M', observations: { G: { stage: 3 }, Th: null, P: null } };
      const growth = stage => ({ measurements: [], name: 'Fikcyjna Wizyta', pubertyProfile: stage ? { profile: 'G' + stage } : { missing: ['stage'] } });
      let raw = null, tried = false;
      const captured = () => ({ owned: tried, present: !!raw, raw: clone(raw), visitPresent: false, visitRaw: null });
      h.win.VildaPubertyAssessmentState = {
        captureForUserReadOnly: captured, capture: captured, hasFormData: () => !!raw,
        applyToUser: user => { if (raw) user.pubertyAssessment = clone(raw); },
        restoreSessionIfUninitialized: vi.fn(payload => {
          if (tried) return false;
          tried = true;
          if (cause === 'refused examination' || payload.user.pubertyAssessment === undefined) return false;
          raw = clone(payload.user.pubertyAssessment);
          if (cause === 'other visit examination') raw.observations.G.stage = 4;
          h.win.advancedGrowthData = growth(raw.observations.G.stage);
          if (cause === 'session replaced during the restore') h.setSession({ ...draft, name: 'Nowszy wpis' });
          if (cause === 'weight changed during the restore') h.inputs.get('weight').value = '47';
          return true;
        }),
      };
      const kept = cause === 'no examination in the draft';
      if (!kept) raw = examination;
      h.win.advancedGrowthData = growth(kept ? null : 3);
      const draft = { ...h.api.captureCurrentUserDataReadOnly(), visit: h.visit };
      expect(draft.user.pubertyAssessment).toEqual(kept ? undefined : examination);
      if (cause === 'other result') draft.advanced.data.pubertyProfile.profile = 'G5';
      if (cause === 'other name') draft.name = draft.advanced.data.name = 'Inna Osoba';
      // The reload: fields are back from the shared copy, the examination is not.
      raw = null; h.win.advancedGrowthData = growth(null);
      h.setSession(draft);
      if (cause === 'other weight') h.inputs.get('weight').value = '47';
      if (cause === 'edited before') {
        const input = h.inputs.get('height'); input.matches = () => true;
        h.api.initMainSessionPersistence(h.options);
        h.doc.dispatchEvent({ type: 'input', isTrusted: true, target: input });
      }
      await h.finishBoot();
      expect(h.readVisit()).toEqual(['same', 'no examination in the draft'].includes(cause) ? h.visit : null);
      expect(h.persistence.writeMainSession).not.toHaveBeenCalled();
      expect(h.initialApply).not.toHaveBeenCalled();
      expect(h.win.crypto.randomUUID).not.toHaveBeenCalled();
    },
  );

  function anonymousShell(route = 'start') {
    const h = anonymousVisitStartup('Fikcyjna Wizyta');
    const activation = { route };
    h.host.VildaShell = {
      captureSessionWriter: () => activation,
      isSessionWriterCurrent: token => token === activation,
    };
    delete h.options.collectUserData;
    return h;
  }

  it.each(['same', 'patient', 'age', 'points', 'intake', 'drug', 'dose number', 'account', 'writer', 'manual PAL', 'manual diet', 'diet goal'])(
    'the shell can carry a verified anonymous draft across pane defaults only (%s)', async cause => {
      const h = anonymousShell();
      h.inputs.set('customGoalKg', { id: 'customGoalKg', value: '', tagName: 'INPUT' });
      const stored = { ...h.api.captureCurrentUserDataReadOnly(), visit: h.visit };
      stored.doctor.isDoctor = true;
      stored.bisphos.indication = 'oi';
      stored.bisphos.doseNumber = 'first';
      stored.plan.dietLevel = 'moderate';
      if (cause === 'patient') stored.visit.patientId = ID_Y;
      if (cause === 'age') stored.user.age = 14;
      if (cause === 'points') stored.ghTherapyPoints = [{ id: 'fictional-other' }];
      if (cause === 'intake') stored.intake.history = [{ ageMonths: 144, height: 153, weight: 40 }];
      if (cause === 'drug') stored.bisphos.drug = 'fictional';
      if (cause === 'dose number') stored.bisphos.doseNumber = 'other';
      if (cause === 'manual diet') stored.plan.dietaWybrana = true;
      if (cause === 'diet goal') stored.plan.customGoalKg = 55;
      if (cause === 'manual PAL') Object.assign(stored.plan, { palFactor: 1.8, palWybrany: true });
      h.setSession(stored);
      h.persistence.readMainSession.mockImplementationOnce(() => {
        if (cause === 'account') h.switchAccount();
        if (cause === 'writer') h.host.VildaShell.isSessionWriterCurrent = () => false;
        return clone(stored);
      });

      await h.finishBoot();

      expect(h.readVisit()).toEqual(cause === 'same' ? h.visit : null);
      expect(h.initialApply).not.toHaveBeenCalled();
      expect(h.persistence.writeMainSession).not.toHaveBeenCalled();
      expect(h.persistence.readMainSession()).toEqual(stored);
      if (cause === 'same') {
        h.inputs.get('height').value = '159';
        expect(h.api.saveMainSessionNow({ force: true })).toBe(true);
        expect(h.persistence.readMainSession()).toMatchObject({
          visit: h.visit, user: { height: 159 }, doctor: stored.doctor, bisphos: stored.bisphos,
        });
      }
    },
  );

  it.each(['same', 'manual', 'different plan', 'different intake', 'missing model'])(
    'continues a hidden automatic PAL only for the same calculated pair (%s)', async cause => {
      const h = anonymousShell();
      h.win.energyDefaultPlanPal = () => 1.6;
      if (cause !== 'missing model') h.win.energyNormalizePal = () => ({ pal: 1.6 });
      const stored = clone(h.session);
      stored.plan.palFactor = cause === 'different plan' ? 1.7 : 1.6;
      stored.plan.palWybrany = cause === 'manual';
      stored.intake.pal = cause === 'different intake' ? '1.7' : '1.6';
      h.setSession(stored);
      await h.finishBoot();
      expect(h.readVisit()).toEqual(cause === 'same' ? h.visit : null);
      expect(h.persistence.writeMainSession).not.toHaveBeenCalled();
      expect(h.persistence.readMainSession()).toEqual(stored);
    },
  );

  it.each(['same', 'only choice', 'manual diet', 'manual PAL', 'other goal', 'different PAL', 'different intake',
    'different model', 'not recommended', 'missing model', 'other weight', 'other patient', 'account', 'writer', 'replaced'])(
    'continues a hidden light plan only for the same verified automatic selection (%s)', async cause => {
      const h = anonymousShell();
      h.inputs.get('age').value = '9';
      h.inputs.set('customGoalKg', { id: 'customGoalKg', value: '', tagName: 'INPUT' });
      h.inputs.get('height').value = '135';
      h.inputs.get('weight').value = '40';
      const stored = { ...h.api.captureCurrentUserDataReadOnly(), visit: h.visit };
      Object.assign(stored.plan, {
        palFactor: cause === 'different PAL' ? 1.8 : 1.6, palWybrany: cause === 'manual PAL',
        dietLevel: 'light', dietaWybrana: cause === 'manual diet', customGoalKg: cause === 'other goal' ? 37 : null,
      });
      stored.intake.pal = cause === 'different intake' ? '1.8' : '1.6';
      if (cause === 'other weight') stored.user.weight = 41;
      if (cause === 'other patient') stored.visit.patientId = ID_Y;
      h.win.energyDefaultPlanPal = () => 1.6;
      h.win.energyNormalizePal = () => ({ pal: 1.6 });
      if (cause !== 'missing model') h.win.energyBuildPlanReductionState = vi.fn(() => {
        if (cause === 'account') h.switchAccount();
        if (cause === 'writer') h.host.VildaShell.isSessionWriterCurrent = () => false;
        if (cause === 'replaced') h.setSession({ ...stored, visit: { ...h.visit, visitId: 'c1e2aea8-7e35-49be-b691-beda603793dc' } });
        if (cause === 'only choice') return { diets: [{ key: 'light' }] };
        if (cause === 'different model') return { diets: [{ key: 'moderate' }] };
        return { diets: [{ key: 'moderate' }, { key: 'light', zalecana: cause !== 'not recommended' }] };
      });
      h.setSession(stored);
      await h.finishBoot();
      const accepted = cause === 'same' || cause === 'only choice';
      expect(h.readVisit()).toEqual(accepted ? h.visit : null);
      expect(h.initialApply).not.toHaveBeenCalled();
      expect(h.persistence.writeMainSession).not.toHaveBeenCalled();
      if (accepted) {
        expect(h.win.energyBuildPlanReductionState).toHaveBeenCalledWith(expect.objectContaining({
          ageYears: 9, ageMonthsOpt: 0, sex: 'M', weightKg: 40, heightCm: 135, palInput: 1.6,
          history: stored.intake.history, intakeKcalPerDay: stored.intake.estKcalPerDay,
          renderRisk: false, customGoalKg: null, growthEnded: false,
        }));
        h.inputs.get('weight').value = '41';
        expect(h.api.saveMainSessionNow({ force: true })).toBe(true);
        expect(h.persistence.readMainSession()).toMatchObject({
          visit: h.visit, user: { weight: 41 }, plan: stored.plan, intake: { pal: '1.6' },
        });
      }
    },
  );

  it.each(['same', 'visible', 'no write', 'account', 'owner', 'key', 'panel', 'patient', 'alias', 'unavailable', 'visit', 'session', 'selection', 'form', 'clear'])(
    'the hidden intake value requires the exact confirmed anonymous Start write (%s)', async cause => {
      const h = anonymousShell();
      const home = h.host.VildaShell;
      const writer = home.captureSessionWriter(h.win);
      h.inputs.set('intakePal', { id: 'intakePal', value: '1.8', tagName: 'SELECT' });
      h.setSession({ ...h.api.captureCurrentUserDataReadOnly(), visit: h.visit });
      await h.finishBoot();
      expect(h.readVisit()).toEqual(h.visit);
      if (cause !== 'no write') expect(h.api.saveMainSessionNow({ force: true })).toBe(true);
      const stored = h.persistence.readMainSession();
      expect(stored.intake.pal).toBe('1.8');
      if (cause !== 'visible') h.frame.hidden = true;
      home.captureSessionWriter = () => null;
      home.isSessionWriterCurrent = () => false;
      if (cause === 'account') h.switchAccount();
      if (cause === 'key') { h.lock(); h.setAuth(true, true); }
      if (cause === 'selection') h.inputs.get('intakePal').value = '1.6';
      if (cause === 'form') h.inputs.get('weight').value = '48';
      if (cause === 'alias') h.win._vildaCurrentPatientId = ID_Y;
      if (cause === 'unavailable') h.ss.getItem = () => { throw new Error('Fikcyjna awaria sesji'); };
      if (cause === 'panel') h.win.VildaPanelPacjent.invalidateWriteAuthority();
      if (cause === 'clear') h.win.dispatchEvent({ type: 'vilda:user-state-cleared' });
      if (cause === 'patient') h.ss.setItem('vildaCurrentPatientId', ID_Y);
      if (cause === 'visit') h.context.load({ visit: { ...h.visit, visitId: 'c1e2aea8-7e35-49be-b691-beda603793dc' } });
      if (cause === 'session') h.setSession({ ...stored, user: { ...stored.user, weight: 41 } });
      h.persistence.writeMainSession.mockClear();
      const owner = cause === 'owner' ? 'unrelated-user' : 'fictional-account';
      expect(h.api.confirmedDraftSource(JSON.stringify(stored), owner)).toBe(cause === 'same' ? writer : null);
      expect(h.win.VildaPanelPacjent.canWriteSession()).toBe(false);
      expect(h.persistence.writeMainSession).not.toHaveBeenCalled();
    },
  );

  // P-POWROT-SZKIC: the draft kept by Start can hold values of controls which only DocPro has.
  it.each(['known only to DocPro', 'other value read here', 'other value of a control present here'])(
    'the hidden Start writer confirms a draft with DocPro fields only where it has nothing of its own (%s)', async cause => {
      const h = anonymousShell();
      const shell = h.host.VildaShell, writer = shell.captureSessionWriter(h.win);
      h.inputs.set('intakePal', { id: 'intakePal', value: '1.8', tagName: 'SELECT' });
      const fromDocPro = { ...h.api.captureCurrentUserDataReadOnly(), visit: h.visit };
      expect([fromDocPro.doctor.isDoctor, fromDocPro.bisphos.indication]).toEqual([null, null]);
      fromDocPro.doctor.isDoctor = true;
      fromDocPro.bisphos.indication = 'oi';
      fromDocPro.bisphos.doseNumber = 'first';
      h.setSession(fromDocPro);
      await h.finishBoot();
      expect(h.readVisit()).toEqual(h.visit);
      expect(h.api.saveMainSessionNow({ force: true })).toBe(true);
      const stored = h.persistence.readMainSession();
      expect(stored).toMatchObject({ visit: h.visit, doctor: { isDoctor: true }, bisphos: { indication: 'oi' } });
      h.frame.hidden = true;
      shell.captureSessionWriter = () => null;
      shell.isSessionWriterCurrent = () => false;
      if (cause === 'other value read here') h.win.__vildaPlanPalTouched = true;
      if (cause.endsWith('present here')) h.inputs.set('bisphosIndication', { id: 'bisphosIndication', value: '', tagName: 'SELECT' });
      expect(h.api.confirmedDraftSource(JSON.stringify(stored), 'fictional-account')).toBe(cause === 'known only to DocPro' ? writer : null);
    },
  );

  for (const route of ['start', 'docpro']) it.each(['same', 'no renal section', 'other key', 'other visit', 'other account',
    'other patient', 'other user data', 'other measurement', 'different result', 'different time', 'missing', 'read failed', 'replaced during read'])(
    'the hidden ' + route + ' writer must match both the original record and any separate renal session (%s)', async cause => {
      const h = anonymousShell(route);
      const shell = h.host.VildaShell;
      const writer = shell.captureSessionWriter(h.win);
      if (route === 'start') h.inputs.set('intakePal', { id: 'intakePal', value: '1.8', tagName: 'SELECT' });
      const saved = { ...h.api.captureCurrentUserDataReadOnly(), visit: h.visit };
      if (route === 'docpro') {
        h.win.energyDefaultPlanPal = () => 1.6;
        h.win.energyNormalizePal = (age, months, value) => ({ pal: value });
        shell.confirmsStartDraft = () => true;
        saved.plan.palFactor = 1.6;
        saved.intake.pal = '1.8';
        saved.bp.population = 'healthy';
        Object.assign(saved.adultVitals, { guideline: 'ESC', athlete: false, betaBlocker: false });
        Object.assign(saved.respiratory, { state: 'awake', population: 'healthy' });
      }
      h.setSession(saved);
      await h.finishBoot();
      expect(h.readVisit()).toEqual(h.visit);
      let renal = cause === 'no renal section' ? null
        : { version: 2, inputs: { Scr: '0.7' }, savedAtISO: '2026-10-31T11:30:00Z' };
      h.persistence.readClcrSession = () => clone(renal);
      expect(h.api.saveMainSessionNow({ force: true })).toBe(true);
      const stored = h.persistence.readMainSession();
      expect(stored).toMatchObject({ visit: h.visit, intake: { pal: '1.8' }, clcr: renal });
      h.frame.hidden = true;
      shell.captureSessionWriter = () => null;
      shell.isSessionWriterCurrent = () => false;
      if (cause === 'other key') { h.lock(); h.setAuth(true, true); }
      if (cause === 'other visit') h.context.load({ visit: { ...h.visit, visitId: 'c1e2aea8-7e35-49be-b691-beda603793dc' } });
      if (cause === 'other account') h.switchAccount();
      if (cause === 'other patient') h.ss.setItem('vildaCurrentPatientId', ID_Y);
      if (cause === 'other user data') h.inputs.get('weight').value = '48';
      if (cause === 'other measurement') h.inputs.get('advMotherHeight').value = '172';
      if (cause === 'different result') renal.inputs.Scr = '1.7';
      if (cause === 'different time') renal.savedAtISO = '2026-10-31T11:31:00Z';
      if (cause === 'missing') renal = null;
      if (cause === 'read failed') h.persistence.readClcrSession = () => { throw new Error('Fikcyjna awaria odczytu'); };
      if (cause === 'replaced during read') h.persistence.readMainSession.mockImplementationOnce(() => {
        h.context.load({ visit: { ...h.visit, visitId: 'c1e2aea8-7e35-49be-b691-beda603793dc' } });
        return clone(stored);
      });
      h.persistence.writeMainSession.mockClear();
      const source = h.api.confirmedDraftSource(JSON.stringify(stored), 'fictional-account');
      expect(source).toBe(cause === 'same' || cause === 'no renal section' ? writer : null);
      expect(h.api.confirmedDraftSource(JSON.stringify(stored), 'fictional-account', 'docpro')).toBe(source);
      // Klirens judges its own copy itself. Everything else stays exact for it, too.
      const renalOnly = ['different result', 'different time', 'missing', 'read failed'].includes(cause);
      expect(h.api.confirmedDraftSource(JSON.stringify(stored), 'fictional-account', 'klirens')).toBe(renalOnly ? writer : source);
      expect(h.win.VildaPanelPacjent.canWriteSession()).toBe(false);
      expect(h.persistence.writeMainSession).not.toHaveBeenCalled();
    },
  );

  it.each(['same', 'unconfirmed', 'other visit', 'other user data', 'manual plan', 'invalid PAL', 'writer', 'changed session'])(
    'a missing intake selector uses only the confirmed value of this draft (%s)', async cause => {
      const h = anonymousShell();
      h.win.energyDefaultPlanPal = () => 1.6;
      h.win.energyNormalizePal = (age, months, value) => ({ pal: [1.6, 1.8].includes(value) ? value : 1.6 });
      const stored = clone(h.session);
      Object.assign(stored.plan, { palFactor: 1.6, palWybrany: cause === 'manual plan' });
      stored.intake.pal = cause === 'invalid PAL' ? '3.2' : '1.8';
      const original = JSON.stringify(stored);
      h.host.VildaShell.confirmsStartDraft = (win, json) => {
        if (cause === 'writer') h.host.VildaShell.isSessionWriterCurrent = () => false;
        if (cause === 'changed session') h.setSession({ ...stored, intake: { ...stored.intake, pal: '1.6' } });
        return cause !== 'unconfirmed' && win === h.win && original === json;
      };
      if (cause === 'other visit') stored.visit.visitId = 'c1e2aea8-7e35-49be-b691-beda603793dc';
      if (cause === 'other user data') h.inputs.get('weight').value = '42';
      h.setSession(stored);
      await h.finishBoot();
      expect(h.readVisit()).toEqual(cause === 'same' ? h.visit : null);
      expect(h.persistence.writeMainSession).not.toHaveBeenCalled();
      if (cause === 'same') {
        h.inputs.get('height').value = '159';
        expect(h.api.saveMainSessionNow({ force: true })).toBe(true);
        expect(h.persistence.readMainSession()).toMatchObject({
          visit: h.visit, user: { height: 159 }, plan: { palFactor: 1.6 }, intake: { pal: '1.8' },
        });
      }
    },
  );

  it.each(['child', 'adult', 'confirmed result', 'reading error', 'unconfirmed', 'new session', 'account',
    'person', 'measurement', 'specimen', 'extra result', 'source', 'history', 'changed after read', 'different visit',
    'own empty copy', 'own empty copy of an adult', 'copy with a result', 'copy with zero', 'copy of another person',
    'copy with another weight', 'copy with a selected formula', 'copy with a preserved value', 'copy with an extra field',
    'copy with an extra summary', 'withheld copy', 'own blank copy', 'blank copy with zero', 'blank copy with another weight', 'blank copy with another name', 'result in both the form and the copy',
    'form without age', 'form with a result out of range', 'formula not available at this age', 'formula not restored although it has a result',
    'own blank copy restored at start', 'own blank copy restored at start, also in the draft',
    'blank copy restored at start with a preserved result', 'blank copy restored at start with another preserved name',
    'blank copy restored at start, another weight in the draft copy', 'blank copy restored at start, result in the draft copy'])(
    'a fresh renal pane can only use an authenticated projection of its own draft (%s)', async cause => {
      const h = anonymousShell();
      if (cause === 'adult' || cause === 'own empty copy of an adult') h.inputs.get('age').value = '32';
      const stored = { ...h.api.captureCurrentUserDataReadOnly(), visit: h.visit };
      const renal = {
        version: 2, currentVersion: 'basic', selectedFormula: '', preservedInputs: {},
        inputs: { fullName: stored.name, age: h.inputs.get('age').value, weight: '46', height: '158', sex: 'M' },
        summary: { clcr: [{ text: `Powierzchnia ciała (${cause.endsWith('adult') ? 'Du Bois' : 'Haycock'}) 1.42\u202fm²`, isOut: false }] },
        savedAtISO: '2026-11-04T10:21:11Z',
      };
      h.inputs.set('clcrForm', {});
      h.win.VildaClcrSessionRuntime = { captureCurrentSessionReadOnly: () => clone(renal) };
      Object.assign(stored.plan, { palFactor: 1.6 });
      stored.intake.pal = '1.8';
      if (cause === 'source') stored.user.sex = 'F';
      if (cause === 'history') stored.advanced.data = { measurements: [{ height: 131 }] };
      if (cause === 'measurement') h.inputs.get('height').value = '160';
      if (cause === 'person') h.inputs.get('name').value = 'Inna osoba';
      if (cause === 'specimen') renal.inputs.fullName = 'Inna osoba';
      // An empty form says why nothing was calculated. A result out of range is still a result.
      if (cause === 'form without age') renal.summary.clcr.push({ text: 'Wiek: podaj pełne lata i miesiące.', isOut: true });
      if (cause === 'form with a result out of range') renal.summary.clcr.push({ text: 'ACR 45 mg/g', isOut: true });
      if (cause === 'extra result') renal.summary.clcr.push({ text: 'ACR', isOut: false });
      if (cause === 'confirmed result' || cause === 'different visit') {
        renal.inputs.Scr = '0.72';
        stored.clcr = clone(renal);
        stored.clcr.savedAtISO = '2026-11-04T09:11:10Z';
      }
      if (cause.startsWith('formula not')) {
        renal.inputs.Scr = '0.72';
        renal.inputs.formulaPicker = '';
        stored.clcr = { ...clone(renal), selectedFormula: 'cg' };
        stored.clcr.inputs.formulaPicker = 'cg';
        stored.clcr.summary.clcr.push(cause.endsWith('age') ? { text: 'Nie obliczono: wzór jest dostępny od 18. roku życia.', isOut: true }
          : { text: 'Cockcroft–Gault 90 ml/min', isOut: false });
      }
      // Klirens can store its own form before the main session is compared.
      const copy = { ...clone(renal), savedAtISO: '2026-11-04T10:21:10Z' };
      if (cause === 'result in both the form and the copy') renal.inputs.Scr = copy.inputs.Scr = '0.72';
      if (cause === 'copy with a result') copy.inputs.Scr = '0.72';
      if (cause === 'copy with zero') copy.inputs.Scr = '0';
      if (cause === 'copy of another person') copy.inputs.fullName = 'Inna osoba';
      if (cause === 'copy with another weight') copy.inputs.weight = '47';
      if (cause === 'copy with a selected formula') copy.selectedFormula = 'egfr_cr_cys';
      if (cause === 'copy with a preserved value') copy.preservedInputs = { Scr: '0.72' };
      if (cause === 'copy with an extra field') copy.sampleTakenAt = '2026-11-01';
      if (cause === 'copy with an extra summary') copy.summary.clcr.push({ text: 'ACR', isOut: false });
      if (cause.includes('blank copy')) {
        for (const key of ['fullName', 'age', 'weight', 'height', 'sex']) copy.inputs[key] = '';
        copy.summary.clcr = [];
      }
      if (cause === 'blank copy with zero') copy.inputs.Scr = '0';
      // Restoring any own copy at page start keeps the default control values beside the visible ones.
      if (cause.includes('restored at start')) Object.assign(renal, { preserveAcrossVersions: true,
        preservedInputs: { fullName: '', age: renal.inputs.age, weight: '46', height: '158', sex: 'M' } });
      if (cause.endsWith('with a preserved result')) renal.preservedInputs.Scr = '0.72';
      if (cause.endsWith('with another preserved name')) renal.preservedInputs.fullName = 'Inna osoba';
      if (cause.includes('the draft')) stored.clcr = clone(copy);
      if (cause.endsWith('another weight in the draft copy')) stored.clcr.inputs.weight = '47';
      if (cause.endsWith('result in the draft copy')) stored.clcr.inputs.Scr = '0.72';
      if (cause === 'blank copy with another weight') copy.inputs.weight = '47';
      if (cause === 'blank copy with another name') copy.inputs.fullName = 'Inna osoba';
      const ownCopy = cause.includes('copy');
      h.persistence.readClcrSession = options => {
        if (ownCopy) return options?.fieldsOnly ? { inputs: {}, preservedInputs: {} } : cause === 'withheld copy' ? null : clone(copy);
        if (cause === 'reading error') throw new Error('storage');
        if (cause === 'different visit') return { ...stored.clcr, savedAtISO: '2026-11-03T12:00:00Z' };
        return stored.clcr;
      };
      h.host.VildaShell.confirmsRenalDraft = (win, value) => {
        if (cause === 'account') h.host.VildaShell.isSessionWriterCurrent = () => false;
        if (cause === 'new session') h.setSession({ ...stored, name: 'Nowszy wpis' });
        if (cause === 'changed after read') h.inputs.get('weight').value = '47';
        return cause !== 'unconfirmed' && win === h.win && value === JSON.stringify(stored);
      };
      h.setSession(stored);
      await h.finishBoot();
      const accepted = ['child', 'adult', 'confirmed result', 'form without age', 'formula not available at this age', 'own empty copy', 'own empty copy of an adult', 'own blank copy',
        'own blank copy restored at start', 'own blank copy restored at start, also in the draft'].includes(cause);
      expect(h.readVisit()).toEqual(accepted ? h.visit : null);
      expect(h.persistence.writeMainSession).not.toHaveBeenCalled();
      expect(h.initialApply).not.toHaveBeenCalled();
      expect(h.win.crypto.randomUUID).not.toHaveBeenCalled();
    },
  );

  // P-POWROT-SZKIC: only what the doctor entered decides whose draft it is.
  it.each(['own copy not shown yet', 'the same former value in both forms', 'another former value than in the draft', 'calculated results', 'day unknown to the page', 'former copy of this measurement', 'keys in another order',
    'PAL and diet chosen elsewhere', 'result calculated without the unavailable formula', 'puberty assessment not read yet',
    'other day', 'other weight', 'earlier measurement', 'former copy with a bone age', 'former copy with another height', 'other height of the mother',
    'PAL chosen in the draft only, control on the page', 'PAL chosen on this page only', 'other creatinine under the unavailable formula',
    'extra preserved result', 'preserved result missing here', 'cleared puberty assessment'])(
    'a renal pane compares the entered data of the draft, not results calculated elsewhere (%s)', async cause => {
      const h = anonymousShell();
      const collected = { ...h.api.captureCurrentUserDataReadOnly() };
      const months = collected.user.age * 12 + (collected.user.ageMonths || 0);
      const row = { ageYears: months / 12, ageMonths: months, height: collected.user.height, weight: 45, boneAgeYears: null };
      const stored = { ...clone(collected), visit: h.visit };
      stored.user.dobISO = '2013-01-01';
      stored.user.measuredAtISO = '2026-11-04';
      stored.advanced.data = { measurements: [], midParentalHeight: 178.68, currentWeight: 45 };
      if (cause === 'former copy of this measurement') stored.advanced.data.measurements = [row];
      if (cause === 'former copy with a bone age') stored.advanced.data.measurements = [{ ...row, boneAgeYears: 11 }];
      if (cause === 'earlier measurement') stored.advanced.data.measurements = [{ ...row, ageMonths: months - 12 }];
      if (cause === 'keys in another order') stored.user = Object.fromEntries(Object.entries(stored.user).reverse());
      if (cause === 'former copy with another height') stored.advanced.data.measurements = [{ ...row, height: row.height + 1 }];
      if (cause === 'other weight') h.inputs.get('weight').value = '47';
      // Klirens has no plan controls and collects both marks of a choice as false.
      if (cause === 'PAL and diet chosen elsewhere') Object.assign(stored.plan, { palFactor: 1.8, palWybrany: true, dietLevel: 'intense', dietaWybrana: true });
      if (cause.startsWith('PAL chosen in')) { stored.plan.palWybrany = true; h.inputs.set('palFactor', { id: 'palFactor', value: '', tagName: 'INPUT' }); }
      if (cause.startsWith('PAL chosen on')) h.win.__vildaPlanPalTouched = true;
      if (cause === 'puberty assessment not read yet' || cause === 'cleared puberty assessment') {
        const owned = cause.startsWith('cleared');
        stored.user.pubertyAssessment = { observations: { G: { stage: 3 } } };
        h.win.VildaPubertyAssessmentState = { captureForUserReadOnly: () => ({ owned }), load: vi.fn(), restoreSessionIfUninitialized: () => false, mergeSession() {} };
      }
      if (cause === 'other height of the mother') stored.advanced.motherHeight = 151;
      const renal = { version: 2, currentVersion: 'basic', selectedFormula: 'ckid_u25', preservedInputs: {},
        inputs: { fullName: stored.name, weight: '46', height: '158', sex: 'M', Scr: '0.5' }, summary: { clcr: [] } };
      if (cause === 'preserved result missing here') renal.preservedInputs = { S_Na: '140' };
      // The chosen formula was left out of the visible form, both here and in the draft.
      if (cause.includes('former value')) Object.assign(renal, { preservedInputs: { formulaPicker: 'cg' }, inputs: { ...renal.inputs, formulaPicker: '' } });
      stored.clcr = { ...clone(renal), savedAtISO: '2026-11-04T10:21:11Z' };
      if (cause === 'preserved result missing here') renal.preservedInputs = {};
      if (cause === 'another former value than in the draft') renal.preservedInputs = { formulaPicker: 'egfr' };
      if (cause === 'extra preserved result') renal.preservedInputs = { S_Na: '140' };
      if (cause.endsWith('unavailable formula')) {
        Object.assign(stored.clcr, { selectedFormula: 'cg', summary: { clcr: [{ text: 'Nie obliczono: wzór jest dostępny od 18. roku życia.', isOut: true }] } });
        Object.assign(renal, { selectedFormula: '', summary: { clcr: [{ text: 'CKiD U25 121 ml/min/1,73 m²', isOut: false }] } });
        if (cause.startsWith('other')) renal.inputs.Scr = '0.9';
      }
      let shown = cause === 'own copy not shown yet' ? { ...renal, selectedFormula: '', inputs: { ...renal.inputs, Scr: '' } } : renal;
      h.win.VildaClcrSessionRuntime = { captureCurrentSessionReadOnly: () => clone(shown), restoreAutosavedSession: () => { shown = renal; } };
      h.persistence.readClcrSession = () => clone(stored.clcr);
      h.host.VildaShell.confirmsRenalDraft = (win, payload) => win === h.win && payload === JSON.stringify(stored);
      h.win.VildaDobAge = { readMeasuredAtISO: () => cause === 'day unknown to the page' ? ''
        : cause === 'other day' ? '2026-11-03' : '2026-11-04' };
      h.inputs.set('clcrForm', {});
      h.setSession(stored);
      await h.finishBoot();
      const accepted = ['calculated results', 'day unknown to the page', 'former copy of this measurement', 'keys in another order', 'PAL and diet chosen elsewhere',
        'result calculated without the unavailable formula', 'puberty assessment not read yet', 'the same former value in both forms', 'own copy not shown yet'].includes(cause);
      expect(h.readVisit()).toEqual(accepted ? h.visit : null);
      expect(h.persistence.writeMainSession).not.toHaveBeenCalled();
      if (cause === 'other height of the mother') expect(h.persistence.readMainSession().advanced.motherHeight).toBe(151);
      if (cause === 'PAL and diet chosen elsewhere') {
        h.inputs.get('height').value = '159';
        expect(h.api.saveMainSessionNow({ force: true })).toBe(true);
        const saved = h.persistence.readMainSession();
        expect([saved.visit.visitId, saved.visit.patientId, saved.user.height]).toEqual([h.visit.visitId, null, 159]);
        expect(JSON.stringify(saved.plan)).toBe(JSON.stringify(stored.plan));
      }
    },
  );

  // The page does not know the day of a measurement it only continues.
  it.each(['same measurement', 'other weight', 'other height', 'other visit'])(
    'Klirens keeps the day of the draft only for the same measurement of the same visit (%s)', async cause => {
      const h = anonymousShell();
      const stored = { ...h.api.captureCurrentUserDataReadOnly(), visit: h.visit };
      stored.user.dobISO = '2013-01-01';
      stored.user.measuredAtISO = '2026-11-04';
      const renal = { version: 2, currentVersion: 'basic', selectedFormula: 'ckid_u25', preservedInputs: {}, inputs: { Scr: '0.5' }, summary: { clcr: [] } };
      stored.clcr = { ...clone(renal), savedAtISO: '2026-11-04T10:21:11Z' };
      h.win.VildaClcrSessionRuntime = { captureCurrentSessionReadOnly: () => clone(renal) };
      h.persistence.readClcrSession = () => clone(stored.clcr);
      h.host.VildaShell.confirmsRenalDraft = () => true;
      h.inputs.set('clcrForm', {});
      h.setSession(stored);
      await h.finishBoot();
      expect(h.readVisit()).toEqual(h.visit);
      if (cause === 'other weight') h.inputs.get('weight').value = '47';
      if (cause === 'other height') h.inputs.get('height').value = '159';
      if (cause === 'other visit') h.context.load({ visit: { ...h.visit, visitId: 'c1e2aea8-7e35-49be-b691-beda603793dc' } });
      // A form with another visit does not replace this draft at all.
      expect(h.api.saveMainSessionNow({ force: true })).toBe(cause !== 'other visit');
      if (cause === 'other visit') expect(h.persistence.readMainSession()).toEqual(stored);
      else expect(h.persistence.readMainSession().user.measuredAtISO ?? null).toBe(cause === 'same measurement' ? '2026-11-04' : null);
    },
  );

  // Klirens corrects the weight and stores the former copy of the measurement in the intake table.
  it.each(['former weight', 'other height', 'other age', 'other property', 'no proof'])(
    'Start takes only a copy of the same age and height for the former one (%s)', async cause => {
      const h = anonymousShell();
      const draft = { ...h.api.captureCurrentUserDataReadOnly(), visit: h.visit };
      const months = draft.user.age * 12 + (draft.user.ageMonths || 0);
      const row = { ageMonths: months, ageYears: months / 12, height: draft.user.height, weight: draft.user.weight - 1 };
      if (cause === 'other height') row.height += 1;
      if (cause === 'other age') { row.ageMonths -= 12; row.ageYears -= 1; }
      if (cause === 'other property') row.arrowComment = 'fikcyjny';
      draft.intake.history = [row];
      draft.intake.pal = '1.6';
      draft.clcr = { version: 2, inputs: { Scr: '0.7' }, savedAtISO: '2026-10-31T11:30:00Z' };
      h.inputs.set('intakePal', { id: 'intakePal', value: '1.6', tagName: 'SELECT' });
      h.persistence.readClcrSession = () => clone(draft.clcr);
      h.host.VildaShell.confirmsReturnDraft = (win, payload) => cause !== 'no proof' && win === h.win && payload === JSON.stringify(draft);
      h.setSession(draft);
      await h.finishBoot();
      expect(h.readVisit()).toEqual(cause === 'former weight' ? h.visit : null);
      expect(h.persistence.readMainSession()).toEqual(draft);
    },
  );

  it.each(['same', 'manual intake', 'no proof', 'different weight', 'different account', 'changed result', 'new time',
    'missing', 'error', 'extra field', 'changed draft', 'late renal edit'])(
    'DocPro requires the same confirmed renal draft before retaining its visit (%s)', async cause => {
      const h = anonymousShell('docpro');
      const draft = clone(h.session);
      h.win.energyDefaultPlanPal = () => 1.6;
      h.win.energyNormalizePal = (age, months, value) => ({ pal: value });
      draft.intake.pal = cause === 'manual intake' ? '1.8' : '1.6';
      draft.plan.palFactor = 1.6;
      draft.clcr = { version: 2, inputs: { Scr: '0.7' }, savedAtISO: '2026-10-31T11:30:00Z' };
      const renal = clone(draft.clcr);
      if (cause === 'late renal edit') h.win.energyDefaultPlanPal = () => { renal.inputs.Scr = '0.99'; return 1.6; };
      if (cause === 'different weight') h.inputs.get('weight').value = '48';
      if (cause === 'changed result') renal.inputs.Scr = '1';
      if (cause === 'new time') renal.savedAtISO = '2026-10-31T11:32:00Z';
      if (cause === 'extra field') renal.inputs.additional = '1';
      h.persistence.readClcrSession = () => {
        if (cause === 'error') throw new Error('Fikcyjny błąd odczytu');
        return cause === 'missing' ? null : clone(renal);
      };
      h.host.VildaShell.confirmsDocproDraft = (win, payload) => {
        if (cause === 'different account') h.switchAccount();
        if (cause === 'changed draft') h.setSession({ ...draft, clcr: null });
        return cause !== 'no proof' && win === h.win && payload === JSON.stringify(draft);
      };
      h.setSession(draft);
      await h.finishBoot();
      expect(h.readVisit()).toEqual(cause === 'same' || cause === 'manual intake' ? h.visit : null);
      expect(h.persistence.writeMainSession).not.toHaveBeenCalled();
      expect(h.initialApply).not.toHaveBeenCalled();
      expect(h.win.crypto.randomUUID).not.toHaveBeenCalled();
    },
  );

  it.each(['same', 'other result', 'other timestamp', 'removed', 'failed read', 'late switch'])(
    'DocPro rechecks the separate renal copy before its first draft write (%s)', async cause => {
      const h = anonymousShell('docpro');
      const draft = clone(h.session);
      h.win.energyDefaultPlanPal = () => 1.6;
      h.win.energyNormalizePal = (age, months, value) => ({ pal: value });
      draft.intake.pal = '1.6';
      draft.plan.palFactor = 1.6;
      draft.clcr = { version: 2, inputs: { Scr: '0.7' }, savedAtISO: '2026-10-31T11:30:00Z' };
      const original = clone(draft.clcr);
      h.host.VildaShell.confirmsDocproDraft = (win, payload) => win === h.win && payload === JSON.stringify(draft);
      h.persistence.readClcrSession = () => clone(original);
      h.setSession(draft);
      await h.finishBoot();
      expect(h.readVisit()).toEqual(h.visit);
      expect(h.persistence.writeMainSession).not.toHaveBeenCalled();
      let reads = 0;
      h.persistence.readClcrSession = () => {
        if (cause === 'failed read') throw new Error('Test odczytu Klirensu');
        if (cause === 'removed') return null;
        if (cause === 'other timestamp') return { ...original, savedAtISO: '2026-10-31T11:32:00Z' };
        if (cause === 'other result' || (cause === 'late switch' && ++reads > 2)) {
          return { ...original, inputs: { Scr: '1.7' } };
        }
        return clone(original);
      };
      h.inputs.get('height').value = '159';
      expect(h.api.saveMainSessionNow({ force: true })).toBe(cause === 'same');
      expect(h.api.hasUnconfirmedMainSessionWrite()).toBe(cause !== 'same');
      if (cause !== 'same') expect(h.persistence.writeMainSession).not.toHaveBeenCalled();
      expect(h.persistence.readMainSession()).toMatchObject({
        visit: h.visit, user: { height: cause === 'same' ? 159 : 158 }, clcr: original,
      });
    },
  );

  it.each(['same', 'changed control', 'new property', 'changed time', 'other visit', 'changed session'])(
    'the previous Klirens writer must still match both stored copies and all live fields (%s)', async cause => {
      const h = anonymousShell('klirens');
      const shell = h.host.VildaShell;
      const ticket = shell.captureSessionWriter(h.win);
      const draft = clone(h.session);
      draft.plan.palFactor = 1.6;
      draft.intake.pal = '1.8';
      draft.clcr = { version: 2, inputs: { Scr: '0.7' }, savedAtISO: '2026-10-31T11:30:00Z' };
      const live = { ...clone(draft.clcr), savedAtISO: '2026-10-31T11:31:00Z' };
      const separate = clone(draft.clcr);
      h.inputs.set('clcrForm', {});
      h.win.VildaClcrSessionRuntime = { captureCurrentSessionReadOnly: () => clone(live) };
      h.persistence.readClcrSession = () => clone(separate);
      shell.confirmsRenalDraft = () => true;
      h.setSession(draft);
      await h.finishBoot();
      expect(h.readVisit()).toEqual(h.visit);
      expect(h.api.saveMainSessionNow({ force: true })).toBe(true);
      const stored = h.persistence.readMainSession();
      expect(stored).toMatchObject({ visit: h.visit, clcr: draft.clcr });
      h.frame.hidden = true;
      shell.captureSessionWriter = () => null;
      shell.isSessionWriterCurrent = () => false;
      if (cause === 'changed control') live.inputs.Scr = '1.7';
      if (cause === 'new property') live.inputs.additional = '1';
      if (cause === 'changed time') separate.savedAtISO = live.savedAtISO;
      if (cause === 'other visit') h.context.load({ visit: { ...h.visit, visitId: 'c1e2aea8-7e35-49be-b691-beda603793dc' } });
      if (cause === 'changed session') h.setSession({ ...stored, clcr: null });
      h.persistence.writeMainSession.mockClear();
      expect(h.api.confirmedDraftSource(JSON.stringify(stored), 'fictional-account')).toBe(cause === 'same' ? ticket : null);
      expect(h.win.VildaPanelPacjent.canWriteSession()).toBe(false);
      expect(h.persistence.writeMainSession).not.toHaveBeenCalled();
    },
  );

  function lockedDocPro() {
    const h = anonymousShell();
    // A later native collector must never mint the same test UUID as the saved visit.
    h.win.crypto.randomUUID.mockReturnValue('7a2ce124-836a-4697-90fc-d1fcc9868344');
    const activation = { route: 'docpro', epoch: 2 };
    const shell = h.host.VildaShell;
    shell.captureSessionWriter = () => activation;
    shell.isSessionWriterCurrent = token => token === activation;
    const state = { pro: false, access: 'free', exposed: false };
    h.win.VildaProAccess = { hasAccess: () => state.pro, getDisplayState: () => state.access };
    h.doc.documentElement.classList.contains = name => name === 'vilda-pro-inactive';
    const container = {};
    const banner = { getClientRects: () => [1] };
    h.inputs.set('proGateBanner', banner);
    h.inputs.set('calcForm', { parentElement: container });
    const query = h.doc.querySelector;
    h.doc.querySelector = selector => selector === '.main-content > .container' ? container : query(selector);
    h.win.getComputedStyle = el => ({ display: el === banner ? 'flex' : state.exposed ? 'block' : 'none' });
    h.win.MutationObserver.prototype.takeRecords = () => [];
    const session = clone(h.session);
    session.advanced.data = { currentHeight: 158, measurements: [], calculationFingerprint: 'first' };
    h.setSession(session);
    shell.confirmsStartDraft = vi.fn((frame, payload) => frame === h.win && payload === JSON.stringify(session));
    return { ...h, session, shell, state, activation };
  }

  it('leaves a locked DocPro banner without adopting, creating or writing the incompatible anonymous visit', async () => {
    const h = lockedDocPro();
    await h.finishBoot();
    expect(h.readVisit()).toBeNull();
    for (const force of [false, true]) {
      expect(h.api.saveMainSessionNow({ force })).toBe(false);
      expect(h.api.hasUnconfirmedMainSessionWrite()).toBe(false);
      expect(h.readVisit()).toBeNull();
      expect(h.persistence.readMainSession()).toEqual(h.session);
    }
    expect(h.persistence.writeMainSession).not.toHaveBeenCalled();
    expect(h.win.crypto.randomUUID).not.toHaveBeenCalled();
  });

  // P-SZKIC-F5-POKWITANIE: the first restore call returns true here and the later one false.
  it('leaves a locked DocPro banner also when the draft has a puberty examination', async () => {
    const h = lockedDocPro(), session = clone(h.session);
    session.user.pubertyAssessment = { version: 1, sex: 'M', observations: { G: { stage: 3 }, Th: null, P: null } };
    let raw = null, tried = false;
    const captured = () => ({ owned: tried, present: !!raw, raw: clone(raw), visitPresent: false, visitRaw: null });
    const restore = vi.fn(payload => {
      if (tried) return false;
      tried = true; raw = clone(payload.user.pubertyAssessment); return true;
    });
    h.win.VildaPubertyAssessmentState = {
      captureForUserReadOnly: captured, capture: captured, hasFormData: () => !!raw,
      applyToUser: user => { if (raw) user.pubertyAssessment = clone(raw); }, restoreSessionIfUninitialized: restore,
    };
    h.setSession(session);
    h.shell.confirmsStartDraft = vi.fn((frame, payload) => frame === h.win && payload === JSON.stringify(session));
    await h.finishBoot();
    expect(restore).toHaveBeenCalled();
    expect(raw).toEqual(session.user.pubertyAssessment);
    for (const force of [false, true]) {
      expect(h.api.saveMainSessionNow({ force })).toBe(false);
      expect(h.api.hasUnconfirmedMainSessionWrite()).toBe(false);
      expect(h.persistence.readMainSession()).toEqual(session);
    }
    expect(h.persistence.writeMainSession).not.toHaveBeenCalled();
    expect(h.win.crypto.randomUUID).not.toHaveBeenCalled();
  });

  it.each(['previous', 'payload', 'UUID', 'timestamp', 'reader', 'form', 'edited', 'visible', 'pending', 'plan', 'interrupted'])(
    'cannot park a locked DocPro form when the proof changes (%s)', async reason => {
      const h = lockedDocPro();
      await h.finishBoot();
      const session = clone(h.session);
      if (reason === 'previous') h.shell.confirmsStartDraft.mockReturnValue(false);
      if (reason === 'payload') session.advanced.data.measurements.push({ ageMonths: 12, height: 78 });
      if (reason === 'UUID') session.visit.visitId = '7a2ce124-836a-4697-90fc-d1fcc9868314';
      if (reason === 'timestamp') session.timestampISO = '2026-10-15T10:22:34.000Z';
      if (reason === 'reader') h.persistence.readMainSession.mockImplementationOnce(() => { throw Error('synthetic read failure'); });
      if (reason === 'form') h.inputs.get('height').value = '159';
      if (reason === 'edited') h.doc.dispatchEvent({ type: 'input', isTrusted: true, target: h.inputs.get('height') });
      if (reason === 'visible') h.state.exposed = true;
      if (reason === 'pending') h.state.access = 'unknown';
      if (reason === 'plan') h.state.pro = true;
      if (reason === 'interrupted') h.win.MutationObserver.prototype.takeRecords = () => [{ oldValue: 'vilda-pro-active' }];
      h.setSession(session);

      expect(h.api.saveMainSessionNow({ force: true })).toBe(false);
      expect(h.api.hasUnconfirmedMainSessionWrite()).toBe(true);
      expect(h.readVisit()).toBeNull();
      expect(h.persistence.writeMainSession).not.toHaveBeenCalled();
      expect(h.win.crypto.randomUUID).not.toHaveBeenCalled();
      // Recovery of the original fields cannot clear a recorded failure.
      h.setSession(h.session);
      h.inputs.get('height').value = '158';
      h.api.saveMainSessionNow({ force: true });
      expect(h.api.hasUnconfirmedMainSessionWrite()).toBe(true);
    },
  );

  it.each(['same', 'navigation', 'activation', 'result', 'new owner', 'replaced vault', 'previous event', 'other patient'])(
    'the first DocPro activation after a real reload can decline a hidden PAL write only with the unmodified proof (%s)', async reason => {
      const h = lockedDocPro();
      h.host.VildaVault = h.vault;
      h.host.performance = { getEntriesByType: () => [{ type: reason === 'navigation' ? 'navigate' : 'reload' }] };
      h.activation.epoch = reason === 'activation' ? 2 : 1;
      h.shell.confirmsStartDraft.mockReturnValue(false);
      h.win.energyDefaultPlanPal = () => 1.6;
      h.win.energyNormalizePal = (_age, _months, pal) => ({ pal });
      const saved = { ...h.api.captureCurrentUserDataReadOnly(), visit: h.visit };
      saved.plan.palFactor = 1.6;
      saved.intake.pal = '1.8';
      if (reason === 'result') saved.advanced.data = h.session.advanced.data;
      if (reason === 'other patient') saved.user.firstName = 'Fikcyjna zmiana';
      h.setSession(saved);
      if (reason === 'previous event') {
        h.api.initMainSessionPersistence(h.options);
        h.doc.dispatchEvent({ type: 'change', isTrusted: true, target: { matches: () => true } });
      }
      await h.finishBoot();
      if (reason === 'new owner') h.switchAccount();
      if (reason === 'replaced vault') h.host.VildaVault = { ...h.vault };

      expect(h.api.saveMainSessionNow({ force: true })).toBe(false);
      expect(h.api.hasUnconfirmedMainSessionWrite()).toBe(reason !== 'same');
      if (reason === 'same') {
        expect(h.readVisit()).toBeNull();
        expect(h.win.crypto.randomUUID).not.toHaveBeenCalled();
      }
      expect(h.persistence.writeMainSession).not.toHaveBeenCalled();
      expect(h.persistence.readMainSession()).toEqual(saved);
    },
  );

  it.each(['orphan', 'late', 'missing later', 'read error', 'late error', 'late second read'])(
    'a locked DocPro reload with a renal draft must refuse exit before creating or writing an anonymous visit (%s)', async reason => {
      const h = lockedDocPro();
      h.host.VildaVault = h.vault;
      h.host.performance = { getEntriesByType: () => [{ type: 'reload' }] };
      h.activation.epoch = 1;
      h.shell.confirmsStartDraft.mockReturnValue(false);
      h.win.energyDefaultPlanPal = () => 1.6;
      h.win.energyNormalizePal = (_age, _months, pal) => ({ pal });
      const saved = { ...h.api.captureCurrentUserDataReadOnly(), visit: h.visit };
      saved.plan.palFactor = 1.6;
      saved.intake.pal = '1.8';
      const renal = { version: 2, inputs: { Scr: '0.7' }, savedAtISO: '2026-10-31T11:30:00Z' };
      let separate = ['orphan', 'missing later'].includes(reason) ? clone(renal) : null;
      let settled = false;
      h.persistence.readClcrSession = options => {
        if (options?.fieldsOnly && (reason === 'read error' || (settled && reason === 'late error'))) throw new Error('Fikcyjny błąd odczytu');
        if (settled && reason === 'late second read' && !options?.fieldsOnly) return clone(renal);
        return clone(separate);
      };
      h.setSession(saved);
      await h.finishBoot();
      settled = true;
      if (reason === 'late') separate = clone(renal);
      if (reason === 'missing later') separate = null;
      expect(h.api.saveMainSessionNow({ force: true })).toBe(false);
      expect(h.api.hasUnconfirmedMainSessionWrite()).toBe(true);
      expect(h.readVisit()).toBeNull();
      expect(h.win.crypto.randomUUID).not.toHaveBeenCalled();
      expect(h.persistence.writeMainSession).not.toHaveBeenCalled();
      expect(h.persistence.readMainSession()).toEqual(saved);
    },
  );

  it.each(['current', 'replaced'])('the first write after retaining a shell draft requires the original visit (%s)', async cause => {
    const h = anonymousShell();
    h.inputs.set('intakePal', { id: 'intakePal', value: '1.6', tagName: 'SELECT' });
    const draft = { ...h.api.captureCurrentUserDataReadOnly(), visit: h.visit };
    h.setSession(draft);
    await h.finishBoot();
    expect(h.readVisit()).toEqual(h.visit);

    if (cause === 'replaced') draft.visit = { ...h.visit, visitId: 'c1e2aea8-7e35-49be-b691-beda603793dc' };
    h.setSession(draft);
    h.inputs.get('height').value = '159';
    expect(h.api.saveMainSessionNow({ force: true })).toBe(cause === 'current');
    expect(h.api.hasUnconfirmedMainSessionWrite()).toBe(cause !== 'current');
    expect(h.persistence.readMainSession().visit).toEqual(draft.visit);
    expect(h.persistence.readMainSession().user.height).toBe(cause === 'current' ? 159 : 158);
  });

  it('keeps the active visit even when the saved form values match', async () => {
    const h = anonymousVisitStartup();
    const current = { ...h.visit, visitId: 'c1e2aea8-7e35-49be-b691-beda603793dc' };
    h.context.load({ visit: current });
    await h.finishBoot();
    expect(h.readVisit()).toEqual(current);
    expect(h.initialApply).not.toHaveBeenCalled();
  });

  it.each([
    { name: 'only current and growth mirrors', independent: null },
    { name: 'a nonmatching intake observation', independent: { ageMonths: 144, ageYears: 12, height: 153, weight: 41 } },
    { name: 'an intake observation with metadata', independent: { ageMonths: 144, ageYears: 12, height: 153, weight: 40, annotation: 'fictional' } },
  ])('compares the stored form against $name', async ({ independent }) => {
    const historical = { ageMonths: 144, ageYears: 12, height: 153, weight: 40 };
    const current = { ageMonths: 156, ageYears: 13, height: 158, weight: 46 };
    const h = anonymousVisitStartup('', { advancedGrowthData: { measurements: [{ ...historical, domIndex: 0 }] } });
    const history = [historical, current];
    if (independent) history.push(independent);
    h.setSession({ ...h.session, intake: { ...h.session.intake, history } });

    await h.finishBoot();

    expect(h.readVisit()).toEqual(independent ? null : h.visit);
    expect(h.initialApply).not.toHaveBeenCalled();
    expect(h.persistence.writeMainSession).not.toHaveBeenCalled();
  });

  it('does not attach saved visit metadata after a trusted edit even when final values match', async () => {
    const h = anonymousVisitStartup();
    const input = h.inputs.get('weight');
    input.matches = () => true;
    h.api.initMainSessionPersistence(h.options);
    input.value = '47';
    h.doc.dispatchEvent({ type: 'input', isTrusted: true, target: input });
    input.value = '46';
    h.doc.dispatchEvent({ type: 'input', isTrusted: true, target: input });

    await h.finishBoot();

    expect(h.readVisit()).toBeNull();
    expect(h.initialApply).not.toHaveBeenCalled();
    expect(h.persistence.writeMainSession).not.toHaveBeenCalled();
  });

  it.each(['changed form', 'changed form during read', 'changed form during storage check', 'changed carrier', 'account change', 'renewed key session', 'foreign patient', 'invalid visit'])(
    'does not attach saved visit metadata after %s', async reason => {
      const h = anonymousVisitStartup();
      if (reason === 'changed form') h.inputs.get('height').value = '159';
      if (reason === 'foreign patient') h.setSession({ ...h.session, visit: { ...h.visit, patientId: ID_Y } });
      if (reason === 'invalid visit') h.setSession({ ...h.session, visit: { ...h.visit, visitId: 'fictional-invalid-uuid' } });
      if (reason === 'changed form during read') h.persistence.readMainSession.mockImplementationOnce(() => {
        h.inputs.get('advMotherHeight').value = '168';
        return clone(h.session);
      });
      if (reason === 'changed form during storage check') h.persistence.getStorage = () => {
        if (h.persistence.readMainSession.mock.calls.length) h.inputs.get('advMotherHeight').value = '168';
        return h.ss;
      };
      if (reason === 'account change') h.persistence.readMainSession.mockImplementationOnce(() => {
        h.switchAccount();
        return clone(h.session);
      });
      if (reason === 'renewed key session') h.persistence.readMainSession.mockImplementationOnce(() => {
        h.lock();
        h.setAuth(true, true);
        return clone(h.session);
      });
      if (reason === 'changed carrier') h.persistence.readMainSession.mockImplementationOnce(() => {
        h.setSession({ ...h.session, visit: { ...h.visit, visitId: 'c1e2aea8-7e35-49be-b691-beda603793dc' } });
        return clone(h.session);
      });

      await h.finishBoot();

      if (reason === 'changed form during storage check') expect(h.inputs.get('advMotherHeight').value).toBe('168');
      expect(h.readVisit()).toBeNull();
      expect(h.initialApply).not.toHaveBeenCalled();
      expect(h.persistence.writeMainSession).not.toHaveBeenCalled();
      expect(h.win.crypto.randomUUID).not.toHaveBeenCalled();
    },
  );
});

describe('actual GH N handles one intent before its first guard',()=>{
 it.each(['missing','unready'])('fails closed before fetching when the canonical publisher is %s',async publisher=>{
  const h=environment({publisher});await h.finishBoot();h.guardMode('proceed');await h.intent();await h.N();
  expect(h.vault.getPatient).not.toHaveBeenCalled();expect(h.calls).toHaveLength(0);
  expect(h.applied).not.toHaveBeenCalled();expect(h.highlight).not.toHaveBeenCalled();
  expect(h.win._vildaCurrentPatientId).toBe(ID_X);expect(h.ss.getItem('vildaCurrentPatientId')).toBe(ID_X);
  expect(h.ss.getItem('vilda:gh-jump')).toBeNull();
 });
 it('rejects a replacement publisher module while bootstrap is still pending',async()=>{
  const h=environment();await h.intent();const pending=h.N();await flush();
  expect(h.win.VildaInit.isInitialized('custom-fixes:sidebar-menu')).toBe(true);
  h.win.VildaInit={...h.win.VildaInit};await h.finishBoot();await pending;
  expect(h.vault.getPatient).not.toHaveBeenCalled();expect(h.calls).toHaveLength(0);
  expect(h.applied).not.toHaveBeenCalled();expect(h.highlight).not.toHaveBeenCalled();
  expect(h.ss.getItem('vilda:gh-jump')).toBeNull();
 });
 it('does not fetch or capture a guard during queued or active bootstrap',async()=>{const h=environment();await h.intent();const n=h.N();await flush();expect(h.vault.getPatient).not.toHaveBeenCalled();expect(h.calls).toHaveLength(0);await h.finishBoot();await n;expect(h.calls).toHaveLength(1);expect(h.vault.getPatient).toHaveBeenCalledTimes(1);expect(h.win.__vildaPersistRestoring).toBe(false);expect(h.ss.getItem('vilda:gh-jump')).toBeNull()});
 it('coalesces repeated 350/700 triggers for the same exact intent',async()=>{const h=environment();await h.intent();const p=h.N(),q=h.N();await h.finishBoot();await Promise.all([p,q]);expect(h.vault.getPatient).toHaveBeenCalledTimes(1);expect(h.calls).toHaveLength(1)});
 it('does not consume a replacement from an old waiter',async()=>{const h=environment();await h.intent(ID_Y);const p=h.N();const newer=await h.intent(ID_Z,'fictional-new-point');const q=h.N();expect(h.ss.getItem('vilda:gh-jump')).toBe(newer);await h.finishBoot();await Promise.all([p,q]);expect(h.vault.getPatient).toHaveBeenCalledTimes(1);expect(h.vault.getPatient).toHaveBeenCalledWith(ID_Z);expect(h.calls).toHaveLength(1)});
 it.each(['account','patient','away-back'])('cancels a waiting intent after %s changes',async kind=>{const h=environment();await h.intent();const p=h.N();if(kind==='account')h.switchAccount();if(kind==='patient')h.ss.setItem('vildaCurrentPatientId',ID_Z);if(kind==='away-back'){h.frame.hidden=true;h.frame.hidden=false;await flush()}await h.finishBoot();await p;expect(h.vault.getPatient).not.toHaveBeenCalled();expect(h.calls).toHaveLength(0);expect(h.ss.getItem('vilda:gh-jump')).toBeNull()});
 it('waits before its first guard while an unrelated real backdrop exists',async()=>{const h=environment({initialPid:ID_X});await h.finishBoot();h.showModal();const raw=await h.intent(),p=h.N();await flush();expect(h.calls).toHaveLength(0);expect(h.vault.getPatient).not.toHaveBeenCalled();expect(h.ss.getItem('vilda:gh-jump')).toBe(raw);h.removeModal();await flush();await p;expect(h.calls).toHaveLength(1)});
 it('never applies an old attempt when a distinct new intent waits for its modal',async()=>{const h=environment({initialPid:ID_X});await h.finishBoot();h.guardMode('hold');await h.intent(ID_Y);await h.N();const old=h.calls[0];await h.intent(ID_Z,'fictional-new-point');const next=h.N();await flush();expect(h.calls).toHaveLength(1);old.onProceed();expect(h.applied).not.toHaveBeenCalled();h.guardMode('cancel');h.removeModal();await flush();await next;expect(h.calls).toHaveLength(2);expect(h.vault.getPatient).toHaveBeenLastCalledWith(ID_Z)});
 it('invalid Save removal without callbacks cannot strand the next intent',async()=>{const h=environment({initialPid:ID_X});await h.finishBoot();h.guardMode('hold');await h.intent();await h.N();const old=h.calls[0];h.removeModal();await flush();h.guardMode('cancel');await h.intent();await h.N();expect(h.calls).toHaveLength(2);old.onProceed();expect(h.applied).not.toHaveBeenCalled()});
 it('uses the existing 60s only before the first guard',async()=>{const h=environment();await h.intent();const p=h.N();vi.advanceTimersByTime(60001);await h.finishBoot();await p;expect(h.calls).toHaveLength(0);expect(h.vault.getPatient).not.toHaveBeenCalled()});
 it('keeps a valid shown guard usable after that initial TTL',async()=>{const h=environment({initialPid:ID_X});await h.finishBoot();h.guardMode('hold');await h.intent();await h.N();vi.advanceTimersByTime(61000);h.removeModal();h.calls[0].onProceed();expect(h.applied).toHaveBeenCalledTimes(1);expect(h.win._vildaCurrentPatientId).toBe(ID_Y)});
 it('leaves a verified guard-authorized own-save PID handoff to that guard',async()=>{
  const h=environment({sourcePatient:null});await h.finishBoot();
  const name=events({value:X.name,style:{},dataset:{}});h.doc.getElementById=id=>id==='name'?name:null;
  h.guardMode('hold');await h.intent();await h.N();
  const result={patientId:'fictional-own-new-patient',snapshotId:'fictional-own-new-version',snapshotCount:1};
  h.vault.savePatient.mockResolvedValue(result);h.vault.getCommittedSavePayload=value=>value===result?clone(X):null;
  const receipt=await h.api.saveUserDataWithReceipt({collectUserData:()=>clone(X)});
  expect(receipt).toMatchObject({saved:true,referenceVerified:true});expect(h.ss.getItem('vildaCurrentPatientId')).toBe(result.patientId);
  h.removeModal();h.calls[0].onProceed();expect(h.applied).toHaveBeenCalledTimes(1);expect(h.win._vildaCurrentPatientId).toBe(ID_Y);
 });
 it('refuses an unproved PID switch while the same guard is open',async()=>{
  const h=environment({sourcePatient:null});await h.finishBoot();h.guardMode('hold');await h.intent();await h.N();
  h.ss.setItem('vildaCurrentPatientId','fictional-unproved-patient');h.win._vildaCurrentPatientId='fictional-unproved-patient';
  h.removeModal();h.calls[0].onProceed();expect(h.applied).not.toHaveBeenCalled();expect(h.win._vildaCurrentPatientId).toBe('fictional-unproved-patient');
 });
 it('rejects a late onProceed after the actual session ticket changed',async()=>{const h=environment({initialPid:ID_X});await h.finishBoot();h.guardMode('hold');await h.intent();await h.N();h.lock();h.removeModal();h.calls[0].onProceed();expect(h.applied).not.toHaveBeenCalled()});
 // P-PRO-HISTORY: „Odrzuć” czyści formularz, a wyczyszczony formularz kończy ten skok. Lekarz musi się o tym dowiedzieć.
 it.each(['po pytaniu','bez pytania, gdy formularz był pusty'])('mówi raz, że leczenia nie otwarto, gdy wyjście z konfliktu planu wyczyściło formularz %s',async kind=>{
  const h=environment({initialPid:ID_X});await h.finishBoot();h.win.alert=vi.fn();
  const clear=()=>{h.ss.removeItem('vildaCurrentPatientId');h.win.dispatchEvent({type:'vilda:user-state-cleared'})};
  if(kind==='po pytaniu'){
   h.guardMode('hold');await h.intent();await h.N();expect(h.calls).toHaveLength(1);
   h.removeModal();clear();await flush();h.calls[0].onProceed();
  }else{
   h.win.VildaUnsavedGuard.run=options=>{clear();setTimeout(options.onProceed,0)};
   await h.intent();await h.N();vi.advanceTimersByTime(0);
  }
  await flush();
  expect(h.win.alert.mock.calls).toEqual([['Nie otwarto wybranego leczenia. Wybierz pacjenta ponownie.']]);
  expect(h.applied).not.toHaveBeenCalled();expect(h.highlight).not.toHaveBeenCalled();
  expect(h.ss.getItem('vildaCurrentPatientId')).toBeNull();expect(h.ss.getItem('vilda:gh-jump')).toBeNull();
 });
 it.each(['rezygnacja','czyszczenie przed pytaniem'])('nie pokazuje tego komunikatu, gdy skok kończy %s',async kind=>{
  const h=environment({initialPid:ID_X});h.win.alert=vi.fn();
  if(kind==='rezygnacja'){await h.finishBoot();h.guardMode('cancel');await h.intent();await h.N();expect(h.calls).toHaveLength(1)}
  else{await h.intent();const pending=h.N();await flush();h.win.dispatchEvent({type:'vilda:user-state-cleared'});await h.finishBoot();await pending;expect(h.calls).toHaveLength(0)}
  expect(h.win.alert).not.toHaveBeenCalled();expect(h.applied).not.toHaveBeenCalled();
 });
 it('fails closed when the guard module is absent',async()=>{const h=environment({initialPid:ID_X});await h.finishBoot();delete h.win.VildaUnsavedGuard;await h.intent();await h.N();expect(h.applied).not.toHaveBeenCalled();expect(h.ss.getItem('vilda:gh-jump')).toBeNull()});
});


// Real producer + readonly indicator. Scheduling remains controlled by the
// existing fixture; no copied calculation, restore implementation or budget.
describe('main-session finalizer ownership across explicit Clear/load',()=>{
 function indicator(h){
  h.win.console={debug(){},table(){},log(){}};
  const source=fs.readFileSync(path.join(root,'vilda_save_status_indicator.js'),'utf8');
  new Function('window','globalThis',source)(h.win,h.win);
 }
 function begin(h){h.api.initMainSessionPersistence(h.options);h.appReady.shift()();h.runFrame();h.runFrame();expect(h.win.__vildaPersistRestoring).toBe(true)}
 async function finish(h){while(h.frames.length){h.runFrame();await flush()}vi.advanceTimersByTime(5000);await flush()}
 it.each(['before-finalizer-frame','after-finalizer-frame'])('full Clear releases only its producer at %s and never republishes its session',async phase=>{
  const h=environment();indicator(h);const restored=vi.fn();h.doc.addEventListener('vilda:main-session-restored',restored);
  const settled=h.api.whenInitialMainSessionRestoreSettled();begin(h);
  if(phase==='after-finalizer-frame')h.runFrame();
  expect(h.api.clearAllData()).toBe(true);
  expect(h.win.__vildaPersistRestoring).toBe(false);
  expect(h.win.VildaSaveStatusIndicator.getCurrentDecision().ready).toBe(true);
  expect(await settled).toEqual({ready:true,reason:'superseded-clear',waited:true});
  await finish(h);
  expect(h.win.__vildaPersistRestoring).toBe(false);
  expect(h.persistence.writeMainSession).not.toHaveBeenCalled();
  expect(restored).not.toHaveBeenCalled();
  expect(h.win.VildaSaveStatusIndicator.getCurrentDecision().ready).toBe(true);
 });
 it('preserves a surrounding restore flag when its own finalizer is cancelled',async()=>{
  const h=environment();h.win.__vildaPersistRestoring=true;begin(h);h.runFrame();
  expect(h.api.clearAllData()).toBe(true);expect(h.win.__vildaPersistRestoring).toBe(true);
  await finish(h);expect(h.win.__vildaPersistRestoring).toBe(true);expect(h.persistence.writeMainSession).not.toHaveBeenCalled();
 });
 it('an invalidated frame cannot release the newer explicit restore',async()=>{
  const h=environment(),restored=vi.fn();h.doc.addEventListener('vilda:main-session-restored',restored);begin(h);
  // cancelAnimationFrame is deliberately a no-op in this existing fixture.
  expect(h.win.vildaSession.restore()).toBe(true);
  h.runFrame();expect(h.win.__vildaPersistRestoring).toBe(true);
  await finish(h);expect(h.win.__vildaPersistRestoring).toBe(false);
  expect(h.persistence.writeMainSession).toHaveBeenCalledTimes(1);expect(restored).toHaveBeenCalledTimes(1);
 });
 it('Clear synchronously inside session apply prevents the old Fe from scheduling a finalizer',async()=>{
  const h=environment(),restored=vi.fn();h.doc.addEventListener('vilda:main-session-restored',restored);
  h.initialApply.mockImplementation(()=>{h.api.clearAllData();return true});
  h.api.initMainSessionPersistence(h.options);h.appReady.shift()();h.runFrame();h.runFrame();
  expect(h.win.__vildaPersistRestoring).toBe(false);expect(h.frames).toHaveLength(0);
  await finish(h);expect(restored).not.toHaveBeenCalled();expect(h.persistence.writeMainSession).not.toHaveBeenCalled();
  expect(await h.api.whenInitialMainSessionRestoreSettled()).toMatchObject({ready:true,reason:'superseded-clear'});
 });
 it('an older Fe cannot release a newer restore started synchronously inside its apply',async()=>{
  const h=environment(),restored=vi.fn();h.doc.addEventListener('vilda:main-session-restored',restored);
  h.initialApply.mockImplementationOnce(()=>{h.options.applyLoadedData=vi.fn(()=>true);h.win.vildaSession.restore();return true});
  begin(h);expect(h.frames).toHaveLength(1);expect(h.win.__vildaPersistRestoring).toBe(true);
  await finish(h);expect(h.win.__vildaPersistRestoring).toBe(false);expect(restored).toHaveBeenCalledTimes(1);
 });
 it('a newer ordinary apply invalidates the old finalizer before committing its own fields',async()=>{
  const h=environment(),restored=vi.fn();h.doc.addEventListener('vilda:main-session-restored',restored);begin(h);
  expect(h.api.applyLoadedData(clone(Y),{source:'fictional-newer-load'})).toBe(true);
  const writes=h.persistence.writeMainSession.mock.calls.length;
  while(h.frames.length)h.runFrame();vi.advanceTimersByTime(0);await flush();
  expect(h.win.__vildaPersistRestoring).toBe(false);expect(restored).not.toHaveBeenCalled();
  expect(h.persistence.writeMainSession).toHaveBeenCalledTimes(writes);
 });
 it('failed finalizer scheduling releases its own flags and reports failure',async()=>{
  const h=environment(),settled=h.api.whenInitialMainSessionRestoreSettled();begin(h);
  const originalTimeout=globalThis.setTimeout;
  globalThis.setTimeout=()=>{throw new Error('fictional finalizer scheduling failure')};
  try{expect(()=>h.runFrame()).toThrow('fictional finalizer scheduling failure')}
  finally{globalThis.setTimeout=originalTimeout}
  expect(h.win.__vildaPersistRestoring).toBe(false);
  expect(await settled).toMatchObject({ready:false,reason:'schedule-failed'});
  expect(h.persistence.writeMainSession).not.toHaveBeenCalled();
 });
});


describe('public cancellation and explicit restore recovery outcomes',()=>{
 function begin(h){h.api.initMainSessionPersistence(h.options);h.appReady.shift()();h.runFrame();h.runFrame()}
 async function drain(h){while(h.frames.length){h.runFrame();await flush()}vi.advanceTimersByTime(5000);await flush()}
 it.each(['frame','timer'])('public session clear settles only the active cancelled producer at %s',async phase=>{
  const h=environment(),settled=h.api.whenInitialMainSessionRestoreSettled(),restored=vi.fn();h.doc.addEventListener('vilda:main-session-restored',restored);begin(h);if(phase==='timer')h.runFrame();
  expect(h.win.vildaSession.clear()).toBe(true);
  expect(await settled).toEqual({ready:true,reason:'superseded-session-clear',waited:true});
  expect(h.win.__vildaPersistRestoring).toBe(false);await drain(h);
  expect(restored).not.toHaveBeenCalled();expect(h.persistence.writeMainSession).not.toHaveBeenCalled();
 });
 it.each(['false','throw','unavailable'])('failed public session clear closes its cancelled producer: %s',async mode=>{
  const h=environment(),settled=h.api.whenInitialMainSessionRestoreSettled();begin(h);
  if(mode==='false')h.persistence.clearMainSession.mockReturnValue(false);
  if(mode==='throw')h.persistence.clearMainSession.mockImplementation(()=>{throw new Error('fictional clear failure')});
  if(mode==='unavailable')delete h.persistence.clearMainSession;
  expect(h.win.vildaSession.clear()).toBe(false);
  expect(await settled).toMatchObject({ready:false,reason:'session-clear-failed'});expect(h.win.__vildaPersistRestoring).toBe(false);await drain(h);
  expect(h.persistence.writeMainSession).not.toHaveBeenCalled();
 });
 it.each(['empty','missing-reader','reader-throw','unsupported'])('a newer public restore cancels older deferred output before %s',async mode=>{
  const h=environment(),settled=h.api.whenInitialMainSessionRestoreSettled(),restored=vi.fn();h.doc.addEventListener('vilda:main-session-restored',restored);begin(h);
  if(mode==='empty')h.setSession(null);
  if(mode==='missing-reader')delete h.persistence.readMainSession;
  if(mode==='reader-throw')h.persistence.readMainSession.mockImplementation(()=>{throw new Error('fictional read failure')});
  if(mode==='unsupported')h.setSession({version:999,name:'Fikcyjny błędny format'});
  expect(h.win.vildaSession.restore()).toBe(false);
  expect(await settled).toMatchObject({ready:mode==='empty',reason:mode==='empty'?'superseded-empty':mode==='missing-reader'?'missing-reader':mode==='reader-throw'?'restore-failed':'unsupported-session'});
  await drain(h);expect(h.win.__vildaPersistRestoring).toBe(false);expect(restored).not.toHaveBeenCalled();expect(h.persistence.writeMainSession).not.toHaveBeenCalled();
 });
 it.each([null,17,'fictional invalid payload'])('an actually refused invalid load leaves its original producer intact: %s',async payload=>{
  const h=environment(),settled=h.api.whenInitialMainSessionRestoreSettled();begin(h);
  expect(h.api.applyLoadedData(payload)).toBe(false);expect(h.win.__vildaPersistRestoring).toBe(true);
  await drain(h);expect(await settled).toMatchObject({ready:true,reason:'restored'});expect(h.persistence.writeMainSession).toHaveBeenCalledTimes(1);
 });
 it('an ordinary load that throws after cancelling its producer closes failed without old-session publication',async()=>{
  const h=environment(),settled=h.api.whenInitialMainSessionRestoreSettled();begin(h);
  const options={source:'fictional-failed-load'};
  Object.defineProperty(options,'syncSharedUserDataFromLoadedData',{get(){throw new Error('fictional load option failure')}});
  expect(()=>h.api.applyLoadedData(clone(Y),options)).toThrow('fictional load option failure');
  expect(await settled).toMatchObject({ready:false,reason:'superseded-load-failed'});await drain(h);expect(h.persistence.writeMainSession).not.toHaveBeenCalled();
 });
 it('public three-argument finalization transfers active ownership to its replacement',async()=>{
  const h=environment(),settled=h.api.whenInitialMainSessionRestoreSettled(),restored=vi.fn();h.doc.addEventListener('vilda:main-session-restored',restored);begin(h);
  h.api.finalizeMainSessionRestore(false,h.options,{ready:true,reason:'fictional-public-finalizer'});
  expect(h.win.__vildaPersistRestoring).toBe(true);expect(h.api.isMainSessionAutosavePaused()).toBe(true);
  h.runFrame();expect(h.win.__vildaPersistRestoring).toBe(true);
  await drain(h);expect(h.win.__vildaPersistRestoring).toBe(false);expect(restored).toHaveBeenCalledTimes(1);
  expect(await settled).toMatchObject({ready:true,reason:'fictional-public-finalizer'});
 });
 it('public two-argument finalization inherits the real active producer outcome',async()=>{
  const h=environment(),settled=h.api.whenInitialMainSessionRestoreSettled();begin(h);
  h.api.finalizeMainSessionRestore(false,h.options);expect(h.win.__vildaPersistRestoring).toBe(true);
  await drain(h);expect(await settled).toMatchObject({ready:true,reason:'restored'});expect(h.persistence.writeMainSession).toHaveBeenCalledTimes(1);
 });
 it('an old apply that starts a newer public restore and then throws cannot settle that newer producer',async()=>{
  const h=environment(),done=vi.fn();h.api.whenInitialMainSessionRestoreSettled().then(done);
  h.initialApply.mockImplementationOnce(()=>{h.win.vildaSession.restore();throw new Error('fictional old apply failure')});
  begin(h);await flush();expect(done).not.toHaveBeenCalled();expect(h.win.__vildaPersistRestoring).toBe(true);
  await drain(h);expect(done).toHaveBeenCalledWith({ready:true,reason:'superseded-restored',waited:true});expect(h.persistence.writeMainSession).toHaveBeenCalledTimes(1);
 });
 it('failed Mt rAF fallback scheduling releases its own producer despite the earlier successful apply',async()=>{
  const h=environment(),settled=h.api.whenInitialMainSessionRestoreSettled();
  h.api.initMainSessionPersistence(h.options);h.appReady.shift()();h.runFrame();
  h.initialApply.mockImplementationOnce(()=>{h.win.requestAnimationFrame=()=>{throw new Error('fictional finalizer frame failure')};return true});
  const originalTimeout=globalThis.setTimeout;globalThis.setTimeout=()=>{throw new Error('fictional fallback timer failure')};
  try{h.runFrame()}finally{globalThis.setTimeout=originalTimeout}
  expect(h.win.__vildaPersistRestoring).toBe(false);expect(await settled).toMatchObject({ready:false,reason:'schedule-failed'});
  expect(h.persistence.writeMainSession).not.toHaveBeenCalled();
 });
 it('explicit recovery upgrades new readiness requests while earlier failed waiters stay failed',async()=>{
  const h=environment();h.persistence.readMainSession.mockImplementationOnce(()=>{throw new Error('fictional startup read failure')});
  const old=h.api.whenInitialMainSessionRestoreSettled();begin(h);
  expect(await old).toMatchObject({ready:false,reason:'restore-failed'});
  expect(h.win.vildaSession.restore()).toBe(true);await drain(h);
  expect(await h.api.whenInitialMainSessionRestoreSettled()).toEqual({ready:true,reason:'superseded-restored',waited:false});
  expect(await old).toMatchObject({ready:false,reason:'restore-failed'});
 });

 it('public session clear also settles its sole cancelled auth-deferred producer',async()=>{
  const h=environment(),settled=h.api.whenInitialMainSessionRestoreSettled();h.setAuth(false,false);begin(h);
  expect(h.api.isMainSessionRestorePending()).toBe(true);expect(h.initialApply).not.toHaveBeenCalled();
  expect(h.win.vildaSession.clear()).toBe(true);expect(h.api.isMainSessionRestorePending()).toBe(false);
  expect(await settled).toMatchObject({ready:true,reason:'superseded-session-clear'});h.setAuth(true,true);h.notifyUnlock();await drain(h);expect(h.initialApply).not.toHaveBeenCalled();
 });
 it('a prior reader that starts a newer restore and throws cannot settle the newer producer',async()=>{
  const h=environment(),done=vi.fn();h.api.whenInitialMainSessionRestoreSettled().then(done);
  h.persistence.readMainSession.mockImplementationOnce(()=>{h.win.vildaSession.restore();throw new Error('fictional old reader failure')});
  begin(h);await flush();expect(done).not.toHaveBeenCalled();expect(h.win.__vildaPersistRestoring).toBe(true);
  await drain(h);expect(done).toHaveBeenCalledWith({ready:true,reason:'superseded-restored',waited:true});
 });
 it('public direct session apply closes a superseded sequence without stranding the first waiter',async()=>{
  const h=environment(),settled=h.api.whenInitialMainSessionRestoreSettled(),restored=vi.fn();h.doc.addEventListener('vilda:main-session-restored',restored);begin(h);
  expect(h.api.applyLoadedData(clone(Y),{isSessionRestore:true})).toBe(true);await drain(h);
  expect(await settled).toMatchObject({ready:false,reason:'superseded-restore-sequence'});expect(h.win.__vildaPersistRestoring).toBe(false);expect(restored).not.toHaveBeenCalled();expect(h.persistence.writeMainSession).not.toHaveBeenCalled();
 });
 it('auth deferral preserves explicit recovery intent for later new readiness requests',async()=>{
  const h=environment();h.persistence.readMainSession.mockImplementationOnce(()=>{throw new Error('fictional startup read failure')});
  const old=h.api.whenInitialMainSessionRestoreSettled();begin(h);expect(await old).toMatchObject({ready:false});
  h.setAuth(false,false);expect(h.win.vildaSession.restore()).toBe(false);expect(h.api.isMainSessionRestorePending()).toBe(true);
  h.setAuth(true,true);h.notifyUnlock();await drain(h);
  expect(await h.api.whenInitialMainSessionRestoreSettled()).toMatchObject({ready:true,reason:'superseded-restored',waited:false});expect(await old).toMatchObject({ready:false,reason:'restore-failed'});
 });

 it('a new explicit storage failure cancels the old auth resume before publishing that failure',async()=>{
  const h=environment(),old=h.api.whenInitialMainSessionRestoreSettled();h.setAuth(false,false);begin(h);
  expect(h.api.isMainSessionRestorePending()).toBe(true);
  const getStorage=h.persistence.getStorage;h.persistence.getStorage=()=>null;
  expect(h.win.vildaSession.restore()).toBe(false);expect(h.api.isMainSessionRestorePending()).toBe(false);
  expect(await old).toMatchObject({ready:false,reason:'storage-unavailable'});
  h.persistence.getStorage=getStorage;h.setAuth(true,true);h.notifyUnlock();await drain(h);
  expect(h.initialApply).not.toHaveBeenCalled();expect(h.persistence.writeMainSession).not.toHaveBeenCalled();
  expect(await h.api.whenInitialMainSessionRestoreSettled()).toMatchObject({ready:false,reason:'storage-unavailable'});
  expect(h.win.vildaSession.restore()).toBe(true);await drain(h);
  expect(await h.api.whenInitialMainSessionRestoreSettled()).toMatchObject({ready:true,reason:'superseded-restored'});
  expect(await old).toMatchObject({ready:false,reason:'storage-unavailable'});
 });
});


describe('fresh public main-session finalization preserves caller flags',()=>{
 async function ready(){const h=environment();await h.finishBoot();h.persistence.writeMainSession.mockClear();return h}
 async function drain(h){while(h.frames.length){h.runFrame();await flush()}vi.advanceTimersByTime(0);await flush()}
 it.each([
  [false,false],[false,true],[true,false],[true,true],
 ])('fresh public Mt keeps caller restoring=%s until its historical callback restores e=%s',async(callerFlag,previousFlag)=>{
  const h=await ready(),restored=vi.fn();h.doc.addEventListener('vilda:main-session-restored',restored);
  h.win.__vildaPersistRestoring=callerFlag;
  expect(h.api.isMainSessionAutosavePaused()).toBe(callerFlag);
  expect(h.api.finalizeMainSessionRestore(previousFlag,h.options,{ready:true,reason:'fictional-fresh-finalizer'})).toBe(true);
  expect(h.win.__vildaPersistRestoring).toBe(callerFlag);
  expect(h.api.isMainSessionAutosavePaused()).toBe(callerFlag);
  h.runFrame();
  expect(h.win.__vildaPersistRestoring).toBe(callerFlag);
  expect(h.api.isMainSessionAutosavePaused()).toBe(callerFlag);
  vi.advanceTimersByTime(0);await flush();
  expect(h.win.__vildaPersistRestoring).toBe(previousFlag);
  expect(h.api.isMainSessionAutosavePaused()).toBe(previousFlag);
  expect(h.persistence.writeMainSession).toHaveBeenCalledTimes(previousFlag?0:1);
  expect(restored).toHaveBeenCalledTimes(1);
 });
 it.each([false,true])('replacing a fresh public finalizer preserves caller restoring=%s until the replacement callback',async callerFlag=>{
  const h=await ready(),restored=vi.fn();h.doc.addEventListener('vilda:main-session-restored',restored);
  h.win.__vildaPersistRestoring=callerFlag;
  h.api.finalizeMainSessionRestore(false,h.options,{ready:true,reason:'fictional-fresh-original'});
  h.api.finalizeMainSessionRestore(false,h.options,{ready:true,reason:'fictional-fresh-replacement'});
  expect(h.win.__vildaPersistRestoring).toBe(callerFlag);
  expect(h.api.isMainSessionAutosavePaused()).toBe(callerFlag);
  await drain(h);
  expect(h.win.__vildaPersistRestoring).toBe(false);
  expect(h.persistence.writeMainSession).toHaveBeenCalledTimes(1);
  expect(restored).toHaveBeenCalledTimes(1);
 });
 it.each([[false,true],[true,false]])('cancelling a fresh finalizer preserves caller restoring=%s without applying callback e=%s',async(callerFlag,previousFlag)=>{
  const h=await ready(),restored=vi.fn();h.doc.addEventListener('vilda:main-session-restored',restored);
  h.win.__vildaPersistRestoring=callerFlag;
  h.api.finalizeMainSessionRestore(previousFlag,h.options,{ready:true,reason:'fictional-cancelled-fresh'});
  expect(h.api.clearMainSessionStorage(h.options)).toBe(true);
  expect(h.win.__vildaPersistRestoring).toBe(callerFlag);
  expect(h.api.isMainSessionAutosavePaused()).toBe(callerFlag);
  await drain(h);
  expect(h.win.__vildaPersistRestoring).toBe(callerFlag);
  expect(h.persistence.writeMainSession).not.toHaveBeenCalled();
  expect(restored).not.toHaveBeenCalled();
 });
});
