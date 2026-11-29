(() => {
  const cfg=window.konfiguracjaPomiaru;
  const epoch=new URL(location.href).searchParams.get('etap');
  const button=document.getElementById('otworz-pomiar');
  let app,previousDocument,previousStart,opened;
  const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  async function report(kind, fields={}) {
    await fetch(cfg.channel+'/raport?etap='+encodeURIComponent(epoch),{
      method:'POST',headers:{'Content-Type':'text/plain'},body:JSON.stringify({kind,epoch,...fields})});
  }
  async function until(name,probe,ms) {
    const end=Date.now()+ms;
    while(Date.now()<end) { try {const ready=probe(); if(ready)return ready;}catch{} await wait(250); }
    throw Error('Brak potwierdzenia: '+name);
  }
  button.addEventListener('click',event=>{
    if(app&&!app.closed) return;
    opened={trusted:event.isTrusted,active:navigator.userActivation?.isActive,at:Date.now()};
    if(!opened.trusted || opened.active!==true) {report('klik-odrzucony',opened);return;}
    app=window.open(cfg.origin+'/app.html#/start','_blank');
    if(app)app.focus();
    report('klik',{...opened,opened:!!app});
  });
  const api=window.pomiarKliniczny;
  async function command(name,args) {
    switch(name) {
    case 'otwarta':
      await until('oryginalna karta app.html',()=>app&&!app.closed&&app.location.pathname==='/app.html'&&app.document.readyState==='complete',80000);
      return {opened, url:app.location.href, topLevel:app.top===app, opener:app.opener===window, ready:app.document.readyState, visibility:app.document.visibilityState};
    case 'widocznosc':
      return {url:app.location.href,document:app.document.visibilityState,
        frame:app.document.querySelector('iframe.app-pane[title="Start"]')?.contentWindow?.document.visibilityState,
        focus:app.document.hasFocus()};
    case 'utworz': return await api.utworz(app);
    case 'gotowy': await api.gotowy(app,args.userId);return true;
    case 'odblokuj': await api.odblokuj(app,args.userId);return true;
    case 'czytaj': return await api.czytaj(app,args.ids);
    case 'ekrany': return await api.ekrany(app,args.ids);
    case 'stan': return await api.stan(app);
    case 'zmiana': {
      const previous=app.navigator.serviceWorker.controller;
      const oldReg=await app.navigator.serviceWorker.getRegistration(app.location.href);
      const describe=worker=>worker?{state:worker.state,scriptURL:worker.scriptURL}:null;
      const before={previous:describe(previous),registered:describe(oldReg?.active)};
      await api.modal(app,args.nowa);
      const after=await api.stan(app);
      return {...after,before,previousAfter:describe(previous),previousRegistrationAfter:describe(oldReg?.active),
        neutralController:describe(navigator.serviceWorker.controller)};
    }
    case 'aktywowany':
      await until('aktywny stan kontrolera dokumentu',()=>app.navigator.serviceWorker.controller?.state==='activated',30000);
      return true;
    case 'kontroler-poczatkowy':
      await until('kontroler pierwszej wersji',()=>app.navigator.serviceWorker.controller,120000);
      return true;
    case 'przed-f5':
      previousDocument=app.document; previousStart=app.performance.timeOrigin;
      return {url:app.location.href,timeOrigin:previousStart,visibility:app.document.visibilityState};
    case 'po-f5':
      await until('nowy document po fizycznym Command+R',()=>app.document!==previousDocument&&app.document.readyState==='complete'
        &&app.performance.timeOrigin!==previousStart&&app.performance.getEntriesByType('navigation')[0]?.type==='reload',65000);
      return {url:app.location.href,timeOrigin:app.performance.timeOrigin,navType:app.performance.getEntriesByType('navigation')[0].type};
    case 'malutki-zapis': {
      const cache=await app.caches.open(cfg.markerStore);
      await cache.put(cfg.markerPath,new app.Response(cfg.marker));
      return await (await app.caches.match(cfg.markerPath,{cacheName:cfg.markerStore}))?.text()??null;
    }
    case 'malutki-odczyt': return await (await app.caches.match(cfg.markerPath,{cacheName:cfg.markerStore}))?.text()??null;
    case 'zamknij-karte':
      app.close(); await until('zamknięta karta aplikacji',()=>app.closed,10000);return true;
    default: throw Error('Nieznane polecenie');
    }
  }
  (async()=>{
    try {
      let reg=await navigator.serviceWorker.getRegistration(location.href);
      if(!reg){await navigator.serviceWorker.register('/_pomiar/neutralny-sw.js',{scope:'/_pomiar/'});reg=await navigator.serviceWorker.ready;}
      await until('kontroler karty diagnostycznej',()=>navigator.serviceWorker.controller?.scriptURL.endsWith('/_pomiar/neutralny-sw.js'),30000);
      await report('gotowy',{url:location.href,topLevel:window===window.top,own:reg.scope,controller:navigator.serviceWorker.controller.scriptURL});
      for(;;) {
        let cmd;
        try{
          const res=await fetch(cfg.channel+'/kolejne?etap='+encodeURIComponent(epoch),{cache:'no-store'});
          if(res.status===204){await wait(350);continue;}
          cmd=await res.json();
        }catch{await wait(400);continue;}
        try {const result=await command(cmd.name,cmd.args||{});await report('odpowiedz',{seq:cmd.seq,name:cmd.name,success:true,result});}
        catch(error){await report('odpowiedz',{seq:cmd.seq,name:cmd.name,success:false,error:String(error),stack:error?.stack});}
      }
    }catch(error){await report('blad-sterownika',{error:String(error),stack:error?.stack});}
  })();
})();
