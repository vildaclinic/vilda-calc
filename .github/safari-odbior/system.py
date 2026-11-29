"""Pomiar dwóch pełnych lokalnych wydań w systemowym Safari. Bez zewnętrznych pakietów."""
import contextlib
import hashlib
import http.server
import json
import os
from pathlib import Path
import shutil
import socket
import subprocess
import threading
import time
import urllib.error
import urllib.parse
import urllib.request

BASE = Path(os.environ["GITHUB_WORKSPACE"])
TEST = Path(__file__).resolve().parent
RELEASES = {"1.1.598": BASE / "poprzednie", "1.1.599": BASE / "kandydat"}
MARK = "System Safari local cache probe.\n"
assert len(MARK.encode()) == 33

def log(stage, value=None):
    print(stage, json.dumps(value, ensure_ascii=False, separators=(",", ":")), flush=True)

def fingerprint(value):
    content = json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(content.encode()).hexdigest()

class HTTP(http.server.ThreadingHTTPServer):
    allow_reuse_address = True
    request_queue_size = 64
    daemon_threads = True

class Origin:
    def __init__(self, root):
        self.root = root
        self.site = None
        self.port = 0
        self.clients = set()
        self.lock = threading.RLock()
        self.sent = 0
        self.start()

    def start(self):
        origin = self
        class Files(http.server.SimpleHTTPRequestHandler):
            protocol_version = "HTTP/1.1"
            def setup(self):
                super().setup()
                with origin.lock:
                    origin.clients.add(self.request)
            def finish(self):
                try:
                    super().finish()
                finally:
                    with origin.lock:
                        origin.clients.discard(self.request)
            def log_message(self, *args):
                pass
            def end_headers(self):
                self.send_header("Cache-Control", "no-cache")
                self.send_header("X-DNS-Prefetch-Control", "off")
                self.send_header("Content-Security-Policy","default-src 'self' blob: data: 'unsafe-inline' 'unsafe-eval'; connect-src 'self'; form-action 'self'; base-uri 'self'")
                super().end_headers()
            def do_GET(self):
                with origin.lock:
                    origin.sent += 1
                if urllib.parse.urlsplit(self.path).path == "/__safari_test__":
                    page = b"<!doctype html><meta charset=utf-8><title>Safari storage control</title><p>Local control</p>"
                    self.send_response(200)
                    self.send_header("Content-Type","text/html; charset=utf-8")
                    self.send_header("Content-Length",str(len(page)))
                    self.end_headers()
                    self.wfile.write(page)
                    return
                self.directory = str(origin.root)
                super().do_GET()
        self.site = HTTP(("127.0.0.1", self.port), Files)
        self.port = self.site.server_port
        self.url = "http://127.0.0.1:" + str(self.port)
        self.thread = threading.Thread(target=self.site.serve_forever, daemon=True)
        self.thread.start()

    def stop(self):
        if self.site is None:
            return
        self.site.shutdown()
        self.site.server_close()
        with self.lock:
            for client in list(self.clients):
                with contextlib.suppress(OSError):
                    client.shutdown(socket.SHUT_RDWR)
                client.close()
        self.thread.join()
        self.site = None
        with socket.socket() as check:
            assert check.connect_ex(("127.0.0.1",self.port)) != 0, "port nadal nasłuchuje"

class Driver:
    def __init__(self):
        with socket.socket() as sock:
            sock.bind(("127.0.0.1",0))
            port = sock.getsockname()[1]
        self.base = "http://127.0.0.1:" + str(port)
        self.opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
        self.process = subprocess.Popen(["/usr/bin/safaridriver","-p",str(port)])
        self.session = None
        self.wait(lambda: self.command("GET","/status"), "gotowość systemowego WebDriver", 20)

    def command(self, method, path, body=None):
        req = urllib.request.Request(self.base+path, method=method,
            data=None if body is None else json.dumps(body).encode(),headers={"Content-Type":"application/json"})
        try:
            with self.opener.open(req,timeout=75) as response:
                return json.load(response)["value"]
        except urllib.error.HTTPError as e:
            info = json.loads(e.read().decode("utf-8","replace"))["value"]
            raise RuntimeError(f"WebDriver {e.code}: {info.get('error')} - {info.get('message')}") from None

    def new(self):
        caps={"browserName":"safari","pageLoadStrategy":"eager"}
        got=self.command("POST","/session",{"capabilities":{"alwaysMatch":caps}})
        self.session="/session/"+got["sessionId"]
        log("Systemowe Safari",{k:got["capabilities"].get(k) for k in caps|{"browserVersion":None,"platformName":None}})
        self.call("POST","/timeouts",{"script":45000,"pageLoad":60000,"implicit":0})

    def call(self, method, suffix, body=None):
        return self.command(method,self.session+suffix,body)

    def js(self, fn, data=None):
        script="const done=arguments[arguments.length-1]; Promise.resolve(("+fn+")(arguments[0])).then(result=>done({result}),e=>done({exception:String(e)}));"
        got=self.call("POST","/execute/async",{"script":script,"args":[data]})
        if "exception" in got:
            raise RuntimeError("Safari JS: "+got["exception"])
        return got.get("result")

    def wait(self, fn, label, seconds=70):
        until=time.monotonic()+seconds
        error=None
        while time.monotonic()<until:
            try:
                value=fn()
                if value:
                    return value
            except (RuntimeError,OSError) as e:
                error=str(e)[:350]
            time.sleep(.35)
        raise RuntimeError(f"Timeout {label}. Last error: {error}")

    def navigate(self, url):
        self.call("POST","/url",{"url":url})

    def refresh(self):
        self.call("POST","/refresh",{})

    def click(self, selector):
        el=self.call("POST","/element",{"using":"css selector","value":selector})
        key=el["element-6066-11e4-a52e-4f735466cecf"]
        self.call("POST","/element/"+key+"/click",{})

    def finish(self):
        if self.session:
            self.command("DELETE",self.session)
            self.session=None

    def close(self):
        try:
            self.finish()
        finally:
            self.process.terminate()
            self.process.wait(timeout=5)

MARKER = """async input => {
 const {write,body}=input,name="system-safari-profile-check",url=new URL('/profile-33-bytes',location.href).href;
 const value={secure:isSecureContext,origin:location.origin};
 if(write)await (await caches.open(name)).put(url,new Response(body));
 const cached=await caches.match(url,{cacheName:name});value.cache=cached?await cached.text():null;
 const found=(await indexedDB.databases()).some(db=>db.name===name);
 if(write||found){
   const db=await new Promise((ok,bad)=>{const r=indexedDB.open(name,1);r.onupgradeneeded=()=>r.result.createObjectStore("markers");r.onsuccess=()=>ok(r.result);r.onerror=()=>bad(r.error);});
   try{
     if(write)await new Promise((ok,bad)=>{const tx=db.transaction("markers","readwrite");tx.objectStore("markers").put(body,"sentinel");tx.oncomplete=ok;tx.onerror=()=>bad(tx.error);});
     value.indexedDB=await new Promise((ok,bad)=>{const r=db.transaction("markers").objectStore("markers").get("sentinel");r.onsuccess=()=>ok(r.result??null);r.onerror=()=>bad(r.error);});
   }finally{db.close();}
 } else value.indexedDB=null;
 return value;
}"""
STATE = """async () => {
 const reg=await navigator.serviceWorker.getRegistration(), ctl=navigator.serviceWorker.controller, f=document.querySelector('iframe.app-pane[title="Start"]');
 const ver=ctl&&await new Promise(ok=>{const c=new MessageChannel(),timer=setTimeout(()=>{c.port1.close();ok(null)},1000);
   c.port1.onmessage=e=>{clearTimeout(timer);c.port1.close();ok(e.data.wersja)};ctl.postMessage({type:'VILDA_WERSJA'},[c.port2]);});
 const cachesSeen={}; for(const name of await caches.keys()){const cache=await caches.open(name);cachesSeen[name]=(await cache.keys()).length;}
 return {location:location.pathname,hostMode:window.__VILDA_HOME_WORKSPACE_PREVIEW__===true,frameMode:f?.contentWindow?.__VILDA_HOME_WORKSPACE_PREVIEW__===true,
   gabinet:!!f?.contentDocument?.querySelector('#vhomeGabinetStart [data-entry="office"]')?.getClientRects().length,
   version:ver||null,reg:reg?.active?.state,waiting:reg?.waiting?.state,script:ctl?.scriptURL,caches:cachesSeen,
   dbs:(await indexedDB.databases()).map(db=>db.name).sort(),authReady:f?.contentWindow?.VildaAuthUI?.isBootReady?.(),unlocked:f?.contentWindow?.VildaVault?.isUnlocked?.()};
}"""
MODES="""expected => {
 const f=document.querySelector('iframe.app-pane[title="Start"]');if(!f?.contentWindow?.VildaVault||f.contentDocument.readyState!=='complete')return false;
 return [window,f.contentWindow].every(w=>(w.__VILDA_HOME_WORKSPACE_PREVIEW__===true)===expected && (w.__VILDA_HOME_GABINET_PREVIEW__===true)===expected);
}"""
def attest(driver, stage, version):
    current=version=="1.1.599"
    driver.wait(lambda:driver.js(MODES,current),stage+" rzeczywista powłoka i Start")
    def controlled():
        state=driver.js(STATE)
        return state if state["version"]==version and state["caches"].get("pwa-kalorii-shell-v"+version,0)>900 else False
    state=driver.wait(controlled,stage+" kontroler i prawdziwy precache",170)
    assert state["hostMode"]==state["frameMode"]==current
    log(stage,state)

def update(driver, origin, old, new):
    origin.root=RELEASES[new]
    driver.js("async () => {const r=await navigator.serviceWorker.getRegistration();await r.update();return true;}")
    driver.wait(lambda:driver.js("""()=>{const b=document.querySelector('#sw-update-banner #sw-refresh');return !!b && !!b.getClientRects().length && !b.disabled;}"""),"widoczny baner "+new,220)
    assert driver.js(MODES,old=="1.1.599")
    log("Widoczny baner",{"from":old,"to":new,"label":driver.js("()=>document.querySelector('#sw-update-banner #sw-refresh').innerText")})
    driver.click("#sw-update-banner #sw-refresh")
    attest(driver,"Po przyjęciu aktualizacji",new)

def measure():
    releases = {"1.1.598": os.environ["PREVIOUS_SHA"], "1.1.599": os.environ["CANDIDATE_SHA"]}
    for version, path in RELEASES.items():
        sha = subprocess.check_output(["git", "-C", str(path), "rev-parse", "HEAD"], text=True).strip()
        worker = (path / "service-worker-kalorii.js").read_bytes()
        assert sha == releases[version]
        assert f"const SW_VERSION = '{version}'".encode() in worker
        log("Drzewo wydania", {"version":version, "sha":sha, "workerSHA256":hashlib.sha256(worker).hexdigest()})

    fixture = json.loads((TEST / "kliniczne-kroki.json").read_text())
    driver = Driver()
    marker = Origin(TEST)
    origin = Origin(RELEASES["1.1.598"])
    stage = "wykrywanie profilu"
    def clinical(name, *args):
        fn = fixture["functions"][name]
        return driver.js("args=>("+fn+")(...args)", list(args))
    def ready():
        driver.wait(lambda:clinical("ready_both", uid),"odblokowane konto w obu dokumentach",100)
    def verify(stage, version):
        ready()
        driver.wait(lambda:clinical("use_saved_plan", uid), "aktywny zapisany plan")
        records = clinical("read_records", uid, ids)
        assert records == baseline, "Różnica w pełnej treści wizyty przy " + stage
        evidence = [{"visits":len(row["snapshots"]), "hash":fingerprint(row)} for row in records]
        log("Porównanie obu kart "+stage, {"version":version,"cards":evidence})
    def marker_test(write):
        observed = driver.js(MARKER, {"write":write,"body":MARK})
        assert observed["secure"] and observed["origin"]==marker.url
        return {k: observed[k]==MARK for k in ("cache","indexedDB")}

    try:
        driver.new()
        driver.navigate(marker.url+"/__safari_test__")
        assert all(marker_test(True).values())
        driver.refresh()
        assert all(marker_test(False).values())
        log("Ten sam profil po odświeżeniu", {"cache33":True,"indexedDB33":True})
        driver.finish()
        driver.new()
        driver.navigate(marker.url+"/__safari_test__")
        continued = marker_test(False)
        log("Nowa sesja SafariDriver po zamknięciu poprzedniej",continued)
        log("Możliwy pomiar tego samego profilu przez W3C",all(continued.values()))

        stage = "założenie konta i zapis dwóch pacjentów PR1"
        driver.navigate(origin.url+"/__safari_test__")
        clinical("prepare")
        driver.navigate(origin.url+"/app.html#/start")
        driver.wait(lambda:clinical("ready_to_create"),"pierwsze otwarcie wydania PR1",100)
        uid = clinical("create_once",fixture["password"],fixture["label"])
        assert uid
        ready()
        driver.refresh()
        ready()
        clinical("seed_fixture_plan",uid)
        ids = clinical("save_two_once",uid,fixture["input"])
        assert len(ids)==len(set(ids))==2
        baseline = clinical("read_records",uid,ids)
        assert [row["patientId"] for row in baseline]==ids
        assert len({s["snapshotId"] for row in baseline for s in row["snapshots"]})==2
        attest(driver, "PR1 z gotowym kontrolerem", "1.1.598")
        driver.refresh()
        verify("PR1 po F5", "1.1.598")
        stage = "aktualizacja do PR2 przez baner"
        update(driver,origin,"1.1.598","1.1.599")
        verify("PR2 po banerze","1.1.599")
        driver.wait(lambda:clinical("visible_office"),"widoczny start Gabinetu")

        stage = "F5 PR2 przy zamkniętym serwerze"
        origin.stop()
        count = origin.sent
        log("Odmowa połączenia TCP",{"origin":origin.url,"requests":count})
        driver.refresh()
        attest(driver,"Gabinet po F5 offline","1.1.599")
        verify("PR2 po F5 offline","1.1.599")
        assert clinical("visible_office")
        assert count==origin.sent

        stage = "powrót do PR1 przez baner"
        origin.root = RELEASES["1.1.598"]
        origin.start()
        update(driver,origin,"1.1.599","1.1.598")
        verify("PR1 po powrocie przez baner","1.1.598")
        assert not clinical("visible_office")
        log("Aktualizacja + pełne F5 bez serwera + wycofanie", "OK")

        if all(continued.values()):
            stage="ponowne uruchomienie z profilem WebDriver zachowującym oba znaczniki"
            update(driver,origin,"1.1.598","1.1.599")
            verify("PR2 przed ponownym otwarciem", "1.1.599")
            origin.stop()
            driver.finish()
            driver.new()
            driver.navigate(origin.url+"/app.html#/start")
            attest(driver,"Ponowne otwarcie offline","1.1.599")
            if not clinical("ready_both",uid):
                driver.wait(lambda:driver.js("label => [...document.querySelectorAll('#vilda-auth-ui-root .vilda-auth-user-card')].some(e=>e.innerText.includes(label)&&e.getClientRects().length)",fixture["label"]), "konto przypisane do testu")
                driver.click("#vilda-auth-ui-root .vilda-auth-user-card")
                field=driver.call("POST","/element",{"using":"css selector","value":"#vilda-auth-ui-root input[type=password]"})
                key=field['element-6066-11e4-a52e-4f735466cecf']
                driver.call("POST","/element/"+key+"/value",{"text":fixture["password"]})
                driver.js("""()=>{const b=[...document.querySelectorAll('#vilda-auth-ui-root button')].find(b=>b.getClientRects().length&&b.innerText.trim()==='Zaloguj się');if(!b)throw Error('Brak przycisku logowania');b.click();}""")
            verify("PR2 po ponownym otwarciu offline", "1.1.599")
            origin.root = RELEASES["1.1.598"]
            origin.start()
            update(driver,origin,"1.1.599","1.1.598")
            verify("PR1 po ponownym otwarciu i wycofaniu","1.1.598")
        else:
            log("Zimny start w tym samym profilu przez SafariDriver","Oddzielne sesje nie zachowują obu znaczników. Zwykły profil Safari wymaga oddzielnego pomiaru.")
    except Exception:
        log("Błąd etapu",stage)
        for label, operation in [("Stan wydania",lambda:driver.js(STATE)),("Stan konta",lambda:clinical("startup_state")),("Bieżący dokument",lambda:driver.js("()=>({url:location.href,title:document.title,frame:document.querySelector('iframe.app-pane[title=Start]')?.getAttribute('src')})"))]:
            with contextlib.suppress(Exception):
                log(label, operation())
        raise
    finally:
        origin.stop()
        marker.stop()
        driver.close()

if __name__=="__main__":
    measure()
