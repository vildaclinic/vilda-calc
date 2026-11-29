from pathlib import Path
import sys, json
product=Path(sys.argv[1]).resolve();files=product/'tests/e2e'; text=(files/'navigation-performance-offline.spec.mjs').read_text(); sha='e96592ef9d64eabcf307b9615ec6ccf94616fa7ae698c549a0035a268c7c5e0d'
def add(token,addition):
 global text
 assert text.count(token)==1;text=text.replace(token,token+'\n'+addition)
add('    const page = await context.newPage();', r'''    const oxUrl='/clcr_oxcr_ui.js?v=1';
    const log=(type,payload)=>console.log('OXCR_DIAG '+JSON.stringify({type,at:Date.now(),...payload}));
    await context.addInitScript(() => {
      const selected = e => e.target instanceof HTMLScriptElement && new URL(e.target.src).pathname==='/clcr_oxcr_ui.js';
      for(const type of ['load','error']) document.addEventListener(type,e=>{if(selected(e)) console.info('OXCR_PARSER '+JSON.stringify({type,url:location.href,src:e.target.src,api:typeof window.ClcrOxcrUi?.sync}));},true);
    });
    page.on('console',e=>{if(e.text().startsWith('OXCR_PARSER'))log('parser',{message:e.text()});});
    const inspect=async(owner,stage)=>{
      const snapshot=await owner.evaluate(async ({oxUrl,version})=>{
        const reg=await navigator.serviceWorker.getRegistration(), cache=await caches.open('pwa-kalorii-shell-v'+version),entry=await cache.match(oxUrl);
        return {href:location.href,controller:navigator.serviceWorker.controller?.state,registration:reg?.active?.state,scope:reg?.scope,status:entry?.status,sha256:entry?Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await entry.arrayBuffer())),n=>n.toString(16).padStart(2,'0')).join(''):null,
          oxModule:typeof window.ClcrOxcrUi?.sync,
          resource:performance.getEntriesByType('resource').filter(e=>new URL(e.name).pathname==='/clcr_oxcr_ui.js').map(e=>({duration:e.duration,requestStart:e.requestStart,responseStart:e.responseStart,responseEnd:e.responseEnd,deliveryType:e.deliveryType,initiator:e.initiatorType}))};
      },{oxUrl,version:site.currentVersion});log('state',{stage,...snapshot});expect(snapshot.sha256).toBe('e96592ef9d64eabcf307b9615ec6ccf94616fa7ae698c549a0035a268c7c5e0d');return snapshot;
    };
    const cdp=await context.newCDPSession(page);await cdp.send('Page.enable');await cdp.send('Network.enable');const tracks=new Set();
    cdp.on('Page.frameNavigated',({frame})=>{if(/klirens|terminarz/.test(frame.url))log('navigation',{id:frame.id,url:frame.url});});
    cdp.on('Network.requestWillBeSent',e=>{if(e.request.url.endsWith(oxUrl)){tracks.add(e.requestId);log('request',{id:e.requestId,loader:e.loaderId,frame:e.frameId,initiator:e.initiator.type,document:e.documentURL,url:e.request.url});}});
    cdp.on('Network.responseReceived',e=>{if(tracks.has(e.requestId))log('response',{id:e.requestId,code:e.response.status,fromSW:e.response.fromServiceWorker,source:e.response.serviceWorkerResponseSource});});
    cdp.on('Network.loadingFailed',e=>{if(tracks.has(e.requestId))log('failed',e);});
    cdp.on('Network.loadingFinished',e=>{if(tracks.has(e.requestId))log('finished',e);});''')
add("    owner = await navigate(page, 'klirens', 'Kalkulator klirensu');", "    const inspected=await inspect(owner,'active-klirens-loaded');expect(inspected.oxModule).toBe('function');")
add("    const afterUpgrade = await captureColdUpgradeRecords(owner, ids);", "    await inspect(page,'after-complete-roundtrip');")
(files/'pomiar-offline-oxcr.spec.mjs').write_text(text)
