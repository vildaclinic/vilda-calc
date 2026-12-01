(function(){function fe(e,n,t){if(!e)return!1;const r=n==null?"":String(n);try{return typeof window<"u"&&window.VildaHtml&&typeof window.VildaHtml.setTrustedHtml=="function"?window.VildaHtml.setTrustedHtml(e,r,{context:t||"gh-therapy-monitor"}):(e.textContent=r,!0)}catch(i){return p("Nie uda\u0142o si\u0119 ustawi\u0107 kontrolowanego HTML.",i,{context:t||"gh-monitor:html"}),!1}}function Z(e){if(!e)return!1;try{return typeof window<"u"&&window.VildaHtml&&typeof window.VildaHtml.clearHtml=="function"?window.VildaHtml.clearHtml(e):(e.textContent="",!0)}catch(n){return p("Nie uda\u0142o si\u0119 wyczy\u015Bci\u0107 elementu.",n,{context:"gh-monitor:html"}),!1}}function Ke(e,n,t){try{const r=window.VildaLogger||window.vildaLogger||null;r&&typeof r.error=="function"&&r.error("gh-therapy-monitor",e||"B\u0142\u0105d monitora terapii GH/IGF-1",n||null,t||null)}catch(r){typeof window<"u"&&window.__VILDA_DEBUG&&window.console&&typeof window.console.warn=="function"&&window.console.warn("[VildaLogger][gh-therapy-monitor] Nie uda\u0142o si\u0119 zapisa\u0107 logu diagnostycznego",r)}}function p(e,n,t){try{const r=window.VildaLogger||window.vildaLogger||null;r&&typeof r.warn=="function"&&r.warn("gh-therapy-monitor",e||"Ostrze\u017Cenie monitora terapii GH/IGF-1",n||null,t||null)}catch(r){typeof window<"u"&&window.__VILDA_DEBUG&&window.console&&typeof window.console.warn=="function"&&window.console.warn("[VildaLogger][gh-therapy-monitor] Nie uda\u0142o si\u0119 zapisa\u0107 logu diagnostycznego",r)}}const M=["Omnitrope 5 mg","Omnitrope 10 mg","Genotropin 5,3 mg","Genotropin 12 mg","Ngenla 24 mg","Ngenla 60 mg"],V=["Increlex 40 mg"],R={SNP:M,PNN:M,SGA:M,ZT:M,PWS:M,"IGF-1":V},we="ghTherapyDB",j="ghTherapyPoints";function P(){try{if(typeof window<"u"&&window.VildaPersistence)return window.VildaPersistence}catch(e){p("Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1",e)}return null}function be(){try{const e=P();if(e&&typeof e.readModuleJSON=="function"){const n=e.readModuleJSON("GH_THERAPY_POINTS",[]);return Array.isArray(n)?n:[]}}catch(e){p("Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1",e)}return[]}function ze(){try{const e=P();if(e&&typeof e.removeModuleKey=="function")return e.removeModuleKey("GH_THERAPY_POINTS")}catch(e){p("Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1",e)}return!1}function Ee(){return new Promise((e,n)=>{try{if(typeof indexedDB>"u")return n(new Error("IndexedDB not available"));const t=indexedDB.open(we,1);t.onupgradeneeded=function(r){const i=r.target.result;i.objectStoreNames.contains(j)||i.createObjectStore(j,{keyPath:"id"})},t.onsuccess=function(r){const i=r.target.result;Ie(i,"openTherapyDB"),e(i)},t.onerror=function(r){n(r.target.error)}}catch(t){n(t)}})}function Ie(e,n){try{if(!e)return e;e.onversionchange=function(){te(e,(n||"openTherapyDB")+":onversionchange")}}catch(t){p("Nie uda\u0142o si\u0119 pod\u0142\u0105czy\u0107 obs\u0142ugi onversionchange IndexedDB terapii GH/IGF-1",t,{step:"8O-11a-c",context:n||"gh-therapy-indexeddb-onversionchange"})}return e}function te(e,n){try{e&&typeof e.close=="function"&&e.close()}catch(t){p("Nie uda\u0142o si\u0119 zamkn\u0105\u0107 po\u0142\u0105czenia IndexedDB terapii GH/IGF-1",t,{step:"8O-11a-c",context:n||"gh-therapy-indexeddb-close"})}}async function ne(e){let n=null;try{n=await Ee();const t=n.transaction(j,"readwrite"),r=t.objectStore(j);if(await new Promise((i,a)=>{const o=r.clear();o.onsuccess=()=>i(),o.onerror=()=>a(o.error)}),Array.isArray(e))for(const i of e)await new Promise((a,o)=>{const d=r.put(i);d.onsuccess=()=>a(),d.onerror=()=>o(d.error)});await new Promise((i,a)=>{t.oncomplete=()=>i(),t.onerror=()=>a(t.error),t.onabort=()=>a(t.error||new Error("IndexedDB transaction aborted"))})}catch(t){p("Nie uda\u0142o si\u0119 zsynchronizowa\u0107 punkt\xF3w terapii GH z IndexedDB",t)}finally{te(n,"saveTherapyPointsToDB")}}function usunDawnaBazeGh(e){try{if(typeof indexedDB>"u"||!indexedDB||typeof indexedDB.deleteDatabase!="function")return!1;const n=indexedDB.deleteDatabase(we);return n&&(n.onerror=function(){p("Nie uda\u0142o si\u0119 usun\u0105\u0107 dawnej kopii punkt\xF3w terapii GH z IndexedDB",n.error,{context:e||"gh-therapy-indexeddb-delete"})}),!0}catch(n){return p("Nie uda\u0142o si\u0119 usun\u0105\u0107 dawnej kopii punkt\xF3w terapii GH z IndexedDB",n,{context:e||"gh-therapy-indexeddb-delete"}),!1}}const k=typeof BroadcastChannel<"u"?new BroadcastChannel("gh-therapy-sync"):null;let U=!1;function Se(){return!!(k&&U!==!0)}function xe(e){if(!k||U)return!1;U=!0;try{return typeof k.close=="function"&&k.close(),!0}catch(n){p("Nie uda\u0142o si\u0119 zamkn\u0105\u0107 BroadcastChannel terapii GH/IGF-1",n,{step:"8O-11b",context:e||"gh-therapy-broadcast-channel-close"})}return!1}function Y(e,n){if(!Se()||typeof k.postMessage!="function")return!1;try{if(e&&typeof e=="object"&&!e.tabId)try{const t=typeof window<"u"?window.VildaPersistence:null;t&&typeof t.getTabId=="function"?e.tabId=t.getTabId():typeof window<"u"&&window.sessionStorage&&(e.tabId=window.sessionStorage.getItem("vildaTabIdV1")||"")}catch{}return k.postMessage(e),!0}catch(t){p("Nie uda\u0142o si\u0119 wys\u0142a\u0107 komunikatu BroadcastChannel terapii GH/IGF-1",t,{step:"8O-11b",context:n||"gh-therapy-broadcast-channel-post"})}return!1}function Te(){try{if(!k||typeof window>"u"||typeof window.addEventListener!="function")return!1;const e=function(){xe("gh-therapy-broadcast-channel-page-lifecycle")};return window.addEventListener("pagehide",e,{once:!0}),window.addEventListener("beforeunload",e,{once:!0}),!0}catch(e){p("Nie uda\u0142o si\u0119 podpi\u0105\u0107 lifecycle cleanup BroadcastChannel terapii GH/IGF-1",e,{step:"8O-11b",context:"gh-therapy-broadcast-channel-lifecycle-bind"})}return!1}Te();function $(e,n,t){const r=t||{};try{n.setAttribute("role","dialog"),n.setAttribute("aria-modal","true"),r.labelledBy&&r.labelledBy.id?n.setAttribute("aria-labelledby",r.labelledBy.id):r.label&&n.setAttribute("aria-label",r.label)}catch(o){p("Nie uda\u0142o si\u0119 ustawi\u0107 atrybut\xF3w a11y overlaya GH",o)}function i(o){o&&(o.key==="Escape"||o.keyCode===27)&&(typeof o.preventDefault=="function"&&o.preventDefault(),a())}function a(){try{document.removeEventListener("keydown",i,!0)}catch(o){p("Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1",o)}if(e&&e.parentNode&&e.parentNode.removeChild(e),typeof r.onClose=="function")try{r.onClose()}catch(o){p("Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1",o)}}try{document.addEventListener("keydown",i,!0)}catch(o){p("Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1",o)}try{e.addEventListener("click",function(o){o&&o.target===e&&a()}),n.addEventListener("click",function(o){o&&typeof o.stopPropagation=="function"&&o.stopPropagation()})}catch(o){p("Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1",o)}try{r.primaryBtn&&typeof r.primaryBtn.focus=="function"&&r.primaryBtn.focus()}catch(o){p("Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1",o)}return a}function B(e,n){const t=document.getElementById("ghInfoOverlay");t&&t.parentNode&&t.parentNode.removeChild(t);const r=document.createElement("div");r.id="ghInfoOverlay",r.style.position="fixed",r.style.top="0",r.style.left="0",r.style.width="100%",r.style.height="100%",r.style.background="rgba(0,0,0,0.5)",r.style.display="flex",r.style.alignItems="center",r.style.justifyContent="center",r.style.zIndex="10000";const i=document.createElement("div");i.style.background="#fff",i.style.color="#111",i.style.padding="1.5rem",i.style.borderRadius="12px",i.style.boxShadow="0 4px 12px rgba(0,0,0,0.25)",i.style.maxWidth="90%",i.style.width="360px",i.style.textAlign="center";const a=document.createElement("strong");a.id="ghInfoOverlayHeader",a.textContent=n||"Informacja",a.style.display="block",a.style.fontSize="1.1rem",a.style.marginBottom="0.6rem";const o=document.createElement("p");o.textContent=e==null?"":String(e),o.style.fontSize="1rem",o.style.margin="0 0 1rem",o.style.lineHeight="1.4";const d=document.createElement("button");d.type="button",d.textContent="OK",d.classList.add("btn-accent"),d.style.padding="0.5rem 1rem",d.style.borderRadius="8px",d.style.border="none",d.style.cursor="pointer",i.appendChild(a),i.appendChild(o),i.appendChild(d),r.appendChild(i),document.body.appendChild(r);const l=$(r,i,{labelledBy:a,primaryBtn:d});d.addEventListener("click",function(){l()})}function Ce(e){const n=document.getElementById("ghDeleteOverlay");n&&n.parentNode&&n.parentNode.removeChild(n);const t=document.createElement("div");t.id="ghDeleteOverlay",t.style.position="fixed",t.style.top="0",t.style.left="0",t.style.width="100%",t.style.height="100%",t.style.background="rgba(0,0,0,0.5)",t.style.display="flex",t.style.alignItems="center",t.style.justifyContent="center",t.style.zIndex="10000";const r=document.createElement("div");r.style.background=getComputedStyle(document.documentElement).getPropertyValue("--card")||"#fff";const i=getComputedStyle(document.documentElement).getPropertyValue("--text").trim()||"#111";r.style.color=i,r.style.padding="1.5rem",r.style.borderRadius="12px",r.style.boxShadow="0 4px 12px rgba(0,0,0,0.25)",r.style.maxWidth="90%",r.style.width="360px",r.style.textAlign="center";const a=document.createElement("strong");a.textContent="Czy na pewno usun\u0105\u0107 punkt?",a.style.display="block",a.style.fontSize="1.1rem",a.style.marginBottom="0.6rem",a.style.color=getComputedStyle(document.documentElement).getPropertyValue("--danger").trim()||"#c62828";const o=document.createElement("p");o.textContent="Usuni\u0119ty punkt zostanie trwale usuni\u0119ty z listy. Tego dzia\u0142ania nie mo\u017Cna cofn\u0105\u0107.",o.style.fontSize="1rem",o.style.margin="0 0 1.2rem",o.style.lineHeight="1.4";const d=document.createElement("div");d.style.display="flex",d.style.gap="0.5rem",d.style.justifyContent="center";const l=document.createElement("button");l.type="button",l.textContent="Anuluj",l.style.padding="0.5rem 1rem",l.style.borderRadius="8px",l.style.cursor="pointer";const s=getComputedStyle(document.documentElement).getPropertyValue("--card").trim()||"#fff";l.style.background=s,l.style.border="1px solid #ccc",l.style.color=i;let y=function(){t&&t.parentNode&&t.parentNode.removeChild(t)};l.addEventListener("click",()=>{y()});const g=document.createElement("button");g.type="button",g.textContent="Usu\u0144",g.style.padding="0.5rem 1rem",g.style.borderRadius="8px",g.style.border="none",g.style.cursor="pointer";const v=getComputedStyle(document.documentElement).getPropertyValue("--danger").trim()||"#c62828";g.style.background=v,g.style.color="#fff",g.addEventListener("click",()=>{try{re(e)}catch(h){p("Nie uda\u0142o si\u0119 usun\u0105\u0107 punktu terapii GH z overlaya potwierdzenia",h,{id:e})}y()}),d.appendChild(l),d.appendChild(g),a.id="ghDeleteOverlayHeader",r.appendChild(a),r.appendChild(o),r.appendChild(d),t.appendChild(r),document.body.appendChild(t),y=$(t,r,{labelledBy:a,primaryBtn:l})}function Fe(){const e=document.getElementById("ghEditOverlay");e&&e.parentNode&&e.parentNode.removeChild(e);const n=document.createElement("div");n.id="ghEditOverlay",n.style.position="fixed",n.style.top="0",n.style.left="0",n.style.width="100%",n.style.height="100%",n.style.background="rgba(0, 0, 0, 0.5)",n.style.display="flex",n.style.alignItems="center",n.style.justifyContent="center",n.style.zIndex="10000";const t=document.createElement("div");t.style.background="#fff",t.style.color="#111",t.style.padding="1.5rem",t.style.borderRadius="12px",t.style.boxShadow="0 4px 12px rgba(0,0,0,0.25)",t.style.maxWidth="90%",t.style.width="360px",t.style.textAlign="center";const r=document.createElement("strong");r.textContent="Edytujesz punkt leczenia",r.id="ghEditOverlayHeader",r.style.display="block",r.style.fontSize="1.1rem",r.style.marginBottom="0.6rem";const i=document.createElement("p");i.textContent="Dane z wybranego punktu zosta\u0142y wczytane do formularza. Wprowad\u017A potrzebne zmiany, a nast\u0119pnie zapisz je, klikaj\u0105c odpowiedni przycisk okre\u015Blaj\u0105cy rodzaj wizyty: W\u0142\u0105czenie, Kontynuacja lub Zako\u0144czenie.",i.style.fontSize="1rem",i.style.margin="0 0 1rem",i.style.lineHeight="1.4";const a=document.createElement("button");a.type="button",a.textContent="Rozumiem",a.classList.add("btn-accent"),a.style.padding="0.5rem 1rem",a.style.borderRadius="8px",a.style.border="none",a.style.cursor="pointer",t.appendChild(r),t.appendChild(i),t.appendChild(a),n.appendChild(t),document.body.appendChild(n);const o=$(n,t,{labelledBy:r,primaryBtn:a});a.addEventListener("click",()=>{o()})}function oe(e){const n={start:"btnGhStart",continue:"btnGhContinue",end:"btnGhEnd"};if(["btnGhStart","btnGhContinue","btnGhEnd"].forEach(t=>{const r=document.getElementById(t);r&&r.classList.remove("gh-selected")}),e&&n[e]){const t=document.getElementById(n[e]);t&&t.classList.add("gh-selected")}}function Be(){const e=document.getElementById("ghTherapyBtnBar");if(!e)return;let n=document.getElementById("ghEditNotice");n||(n=document.createElement("div"),n.id="ghEditNotice",n.style.textAlign="center",n.style.color="#c62828",n.style.marginBottom="0.5rem",n.style.fontSize="0.9rem",n.style.fontWeight="500",n.textContent="Edycja punktu: po wprowadzeniu zmian wybierz odpowiedni rodzaj wizyty (W\u0142\u0105czenie, Kontynuacja lub Zako\u0144czenie), aby zapisa\u0107 zmodyfikowany punkt.",e.parentNode.insertBefore(n,e))}function q(){const e=document.getElementById("ghEditNotice");e&&e.parentNode&&e.parentNode.removeChild(e),oe(null)}let x=null;/* P-GH-EDYCJA-LISTA (2026-10-06): edycja punktu GH dotyczy wylacznie punktu z biezacej listy pacjenta sesji karty, przy ktorym ja otwarto. Gdy punktu nie ma na liscie (inna lista, usuniecie) albo pacjent sesji karty jest inny niz przy otwarciu edycji (oba znaczniki niepuste), edycja konczy sie bez zmiany danych: Gek() zeruje tylko stan edycji i chowa formularz - nie dotyka listy, modulu, kanalu ani bazy (to nie jest reset Q()). Zapis edycji takiego punktu konczy sie komunikatem, bez zapisu. Odswiezenie strony u tego samego pacjenta (ta sama lista) zachowuje edycje. */let Gep=null;/* P-GH-EDYCJA-ODCISK (2026-10-07): odcisk edytowanego punktu z chwili otwarcia edycji (Gpfp: JSON z kluczami posortowanymi). Gdy znacznik pacjenta jest pusty przy otwarciu albo przy wczytaniu listy, P-GH-EDYCJA-LISTA nie moze porownac pacjentow; wtedy edycja trwa tylko, gdy punkt o tym id na biezacej liscie jest taki sam jak przy otwarciu. Oba znaczniki niepuste - regula jak dotad. Rejestr: docs/clinical/ALGORITHMS.md, P-GH-EDYCJA-ODCISK. */let Gefp=null;function Gpfp(t){try{return t&&typeof t=="object"?JSON.stringify(t,function(k,v){return v&&typeof v=="object"&&!Array.isArray(v)?Object.keys(v).sort().reduce(function(o,K){o[K]=v[K];return o},{}):v}):null}catch{return null}}/* P-GH-PUNKTY-API rata 2 (2026-10-07): regula punktu (rodzaj, wiek, wartosci, dawka z dawki podawanej, edycja w miejscu, zapis listy) pochodzi z VildaGhPunkty (vilda_gh_punkty.js); bez modulu, przy innej wersji API (np. plik rata 1 z pamieci przegladarki) albo przy module dawki bez funkcji preparat monitor nie zapisuje i prosi o odswiezenie strony (rata 3, D5: stary kod regul punktu usuniety). Kolejnosc, komunikaty, zapis i sygnaly bez zmian; sprawdzenie edycji spoza listy i zmiany pacjenta (P-GH-EDYCJA-LISTA, P-GH-EDYCJA-PACJENT) zostaje w monitorze i idzie pierwsze. Rejestr: docs/clinical/ALGORITHMS.md, P-GH-PUNKTY-API. *//* P-GH-DAWKA-BEZ-MODULU (D6, 2026-10-07): bez modulu dawki (VildaGhDawka z funkcja preparat) monitor nie zapisuje zadnego punktu i prosi o odswiezenie strony (Gpn) - dotad zapisywal Increlex z polowa dawki (bez x 2), a nowy punkt Ngenla z karty z dawka tygodniowa jako dobowa. Ostrzezenie o uszkodzonych wpisach nad tabela (Gpu) nie zapisuje i korzysta z bramki sprzed D6 (Gpb). Rejestr: docs/clinical/ALGORITHMS.md, P-GH-DAWKA-BEZ-MODULU. */function Gpb(){try{const A=window.VildaGhPunkty,E=window.VildaGhDawka;return A&&A.wersja===4&&!(E&&typeof E.preparat!="function")?A:null}catch{return null}}function Gpa(){try{const A=Gpb(),E=window.VildaGhDawka;return A&&E&&typeof E.preparat=="function"?A:null}catch{return null}}function Gpv(e,n){const t=document.getElementById(e);return t?t.value:n}function Gph(e,A){const n=A.polaZPodawanej({typ:e,lata:Gpv("ghEditAge"),miesiace:Gpv("ghEditAgeMonths"),masa:Gpv("ghEditWeight"),wzrost:Gpv("ghEditHeight"),wiekKostny:Gpv("ghEditBoneAge",""),podawana:Gpv("ghEditDose"),preparat:Gpv("ghEditDrug",null),program:Gpv("therProg",null),igf1:Gpv("ghEditIgf1"),dniIgf:Gpv("ghEditIgfDays")},"karta");if(!n.ok){B(n.komunikat);return}if(!A.zmienWMiejscu(window.ghTherapyPoints,x,n.pola).ok){/* P-GH-EDYCJA-LISTA */Gek();try{F()}catch(c){p("Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1",c)}B("Nie zapisano zmian: edytowany punkt nie nale\u017Cy do bie\u017C\u0105cej listy punkt\u00F3w. Otw\u00F3rz edycj\u0119 ponownie.");return}x=null;try{q()}catch(c){p("Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1",c)}Gsch(),L(),F(),J("gh-point-saved")}function Gpn(){B("Nie zapisano: aplikacja nie wczyta\u0142a si\u0119 w ca\u0142o\u015Bci. Od\u015Bwie\u017C stron\u0119 i spr\u00F3buj ponownie.")}/* P-GH-PUNKTY-USZKODZONE (rata 4, 2026-10-07): uszkodzony wpis listy punktow (nie obiekt: null, liczba, napis) nie niesie danych punktu. Tabela, licznik, wyniki monitorowania, lustro w karcie zaawansowanej i otwarcie edycji pomijaja go (Gpo, to samo kryterium co API); lista w oknie i w pamieci modulu zostaje bez zmian (zapis stanu DocPro odtwarza ja z okna). Nad tabela ostrzezenie (Gpu). Zapis z karty, edycja, punkt wsteczny i usuniecie sa wstrzymane z komunikatem (Gpg, Gpz); dane zmienia wylacznie klikniecie przycisku naprawy w komunikacie (Gpx): lista bez uszkodzonych wpisow, ta sama kolejnosc punktow. Kryterium i teksty: VildaGhPunkty.uszkodzone, bezUszkodzonych, komunikatyUszkodzonych. Rejestr: docs/clinical/ALGORITHMS.md, P-GH-PUNKTY-USZKODZONE. */function Gpo(){return Array.isArray(window.ghTherapyPoints)?window.ghTherapyPoints.filter(c=>Object(c)===c):[]}function Gpg(A){const n=A.uszkodzone(window.ghTherapyPoints).length;return n?(Gpz(A,n),!0):!1}function Gpz(A,n){const k=A.komunikatyUszkodzonych(n);B(k.tresc,k.naglowek);const o=document.getElementById("ghInfoOverlay"),l=o&&o.querySelector("button");if(!l)return;l.textContent="Anuluj",l.classList.remove("btn-accent");const g=document.createElement("button");g.type="button",g.id="ghDamagedRemoveBtn",g.className="gh-uszkodzone-napraw",g.textContent=k.przycisk,l.parentNode.appendChild(g),g.addEventListener("click",()=>{l.click();try{Gpx()}catch(c){p("Nie uda\u0142o si\u0119 usun\u0105\u0107 uszkodzonych wpis\u00F3w listy punkt\u00F3w GH",c)}})}function Gpx(){const A=Gpa();if(!A){Gpn();return}try{D()}catch(c){p("Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1",c)}window.ghTherapyPoints=A.bezUszkodzonych(window.ghTherapyPoints),L(),F(),J("gh-damaged-entries-removed")}function Gpu(t){const n=Array.isArray(window.ghTherapyPoints)?window.ghTherapyPoints.length-Gpo().length:0,A=n?Gpb():null;let e=document.getElementById("ghTherapyDamagedNote");if(!A){e&&e.parentNode&&e.parentNode.removeChild(e);return}const w=t.parentNode&&t.parentNode.parentNode;if(!e){if(!w||!w.parentNode)return;e=document.createElement("div"),e.id="ghTherapyDamagedNote",e.className="gh-uszkodzone-ostrzezenie",e.setAttribute("role","status"),w.parentNode.insertBefore(e,w)}e.textContent="\u26A0 "+A.komunikatyUszkodzonych(n).ostrzezenie}function Gpid(){try{return window.sessionStorage&&window.sessionStorage.getItem("vildaCurrentPatientId")||window._vildaCurrentPatientId||null}catch{return window._vildaCurrentPatientId||null}}function Gea(){if(x==null)return!0;const e=Array.isArray(window.ghTherapyPoints)?window.ghTherapyPoints:[];if(!e.some(t=>t&&String(t.id)===String(x)))return!1;const n=Gpid();if(Gep&&n)return String(Gep)===String(n);/* P-GH-EDYCJA-ODCISK */if(Gefp==null)return!0;const Gpt=e.find(t=>t&&String(t.id)===String(x));return Gpfp(Gpt)===Gefp}function Gsch(){try{const e=document.getElementById("ghTherapyEditContainer");e&&(e.style.display="none")}catch(e){p("Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1",e)}}function Gek(){x=null,Gep=null,Gefp=null;try{q()}catch(e){p("Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1",e)}Gsch();try{const e=document.getElementById("ghEditOverlay");if(e){const n=e.querySelector("button");n&&n.click(),e.parentNode&&e.parentNode.removeChild(e)}}catch(e){p("Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1",e)}}function Me(e){e&&[".adv-age-years",".adv-age-months"].forEach(function(n){var t=e.querySelector(n);t&&(t.disabled=!0,t.setAttribute("title","Wiek punktu terapii \u2014 edytuj w module \u201EMonitorowanie leczenia hormonem wzrostu\u201D"))})}function D(){try{window.ghTherapyPoints=be(),Array.isArray(window.ghTherapyPoints)||(window.ghTherapyPoints=[])}catch{window.ghTherapyPoints=[]}/* P-GH-EDYCJA-LISTA */try{Gea()||Gek()}catch(e){p("Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1",e)}/* P-WERDYKT rata 7: konsumenci kontekstu (karta porownania) odswiezaja sie po wczytaniu punktow */try{document.dispatchEvent(new CustomEvent("vilda:therapy-points-changed",{detail:{source:"gh"}}))}catch{}}function L(){/* P-GH-PUNKTY-API rata 3 (D5): zapis listy wylacznie przez VildaGhPunkty.zapisz (pamiec modulu GH_THERAPY_POINTS, bez kopii w IndexedDB ghTherapyDB - P-GH-DOCPRO); bez modulu wolajacy odmawia wczesniej (Gpn) */const Gpk=Gpa();Gpk&&Gpk.zapisz(window.ghTherapyPoints,{nadaj:c=>Y(c,"saveTherapyPoints:update"),blad:c=>p("Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1",c)})}function J(e){try{window.VildaSaveStatusIndicator&&typeof window.VildaSaveStatusIndicator.notifyExternalChange=="function"&&window.VildaSaveStatusIndicator.notifyExternalChange(e)}catch(n){p("Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1",n)}}function re(e){if(Array.isArray(window.ghTherapyPoints)){/* P-GH-PUNKTY-API rata 3 (D5) */const Gpk=Gpa();if(!Gpk){Gpn();return}/* P-GH-PUNKTY-USZKODZONE */if(Gpg(Gpk))return;window.ghTherapyPoints=window.ghTherapyPoints.filter(n=>String(n.id)!==String(e)),L(),F(),J("gh-point-deleted");/* P-GH-EDYCJA-LISTA */try{Gea()||Gek()}catch(n){p("Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1",n)}try{q()}catch(n){p("Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1",n)}}}function O(e){if(!Array.isArray(window.ghTherapyPoints))return;const n=Gpo().find(t=>String(t.id)===String(e));if(n){x=e,Gep=Gpid(),Gefp=Gpfp(n);try{const t=document.getElementById("toggleIgfTests"),r=document.getElementById("ghIgfTherapyCard");t&&(!r||r.style.display==="none")&&t.click()}catch(t){p("Nie uda\u0142o si\u0119 wykona\u0107 pomocniczej operacji monitora GH",t)}try{const t=document.getElementById("ghTherapyEditContainer");t&&(t.style.display="");const r=document.getElementById("ghEditAge");r&&(r.value=n.ageYears!=null?n.ageYears:"");const i=document.getElementById("ghEditAgeMonths");i&&(i.value=n.ageMonths!=null?n.ageMonths:"");const a=document.getElementById("ghEditWeight");a&&(a.value=n.weight!=null?n.weight:"");const o=document.getElementById("ghEditHeight");o&&(o.value=n.height!=null?n.height:"");const d=document.getElementById("ghEditBoneAge");d&&(d.value=n.boneAge!=null?n.boneAge:"");const l=document.getElementById("ghEditDose");l&&(l.value=Gma(n),l.dataset.schemat="");{const Gq=document.getElementById("ghEditDoseInfo");Gq&&delete Gq.dataset.komunikat}const s=document.getElementById("ghEditDrug");if(s){for(;s.firstChild;)s.removeChild(s.firstChild);let u=[];n.program&&R[n.program]?u=R[n.program]:u=M.concat(V),u.forEach(c=>{const f=document.createElement("option");f.value=c,f.textContent=c,s.appendChild(f)}),n.drug&&(s.value=n.drug)}try{const u=document.getElementById("ghEditIgf1");u&&(u.value=n.igf1!=null&&isFinite(n.igf1)?n.igf1:"");const c=document.getElementById("ghEditIgfDays");c&&(c.value=n.igf1DaysSinceDose!=null&&isFinite(n.igf1DaysSinceDose)?n.igf1DaysSinceDose:"")}catch(u){p("Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1",u)}try{typeof window.ghEditDoseLabelUpdate=="function"&&window.ghEditDoseLabelUpdate()}catch{}const y=document.getElementById("therProg");y&&n.program&&(y.value=n.program,y.disabled=!0);/* P-GH-EDYCJA-KARTA (2026-12-01): otwarcie edycji punktu wpisuje do karty terapii tylko program punktu (zapis edycji Gph bierze go z #therProg, P-GH-PROGRAM-EDYCJA). Dotad O() wpisywalo tez lek, dawke na kg i dawke podawana punktu (kotwica "podawana" jak wpis lekarza), a nic ich nie przywracalo po koncu edycji: nastepny punkt z karty ("Kontynuacja leczenia"), obliczenie w wizycie i wizyta kontrolna braly lek i dawke edytowanego punktu. Edycja nie zmienia danych, ktorych lekarz nie dotknal. Rejestr: docs/clinical/ALGORITHMS.md, P-GH-EDYCJA-KARTA. */}catch(t){p("Nie uda\u0142o si\u0119 zaktualizowa\u0107 widoczno\u015Bci powiadomienia edycji GH",t)}F();try{Fe()}catch(t){p("Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1",t)}try{oe(n.type),Be()}catch(t){p("Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1",t)}}}function ke(e){switch(e){case"start":return"W";case"continue":return"K";case"end":return"Z";default:return e}}function T(e,n){return e==null||isNaN(e)?"\u2014":Number(e).toFixed(n).replace(".",",")}/* P-SDS-2 (decyzja 4): SDS zawsze 2 miejsca, znak, przecinek — przez silnik. */function Sd(e){const Ts=typeof window<"u"?window.VildaSdsWzrostu:null;if(Ts&&typeof Ts.fmtSds=="function")return Ts.fmtSds(e);if(e==null||isNaN(e))return"\u2014";const v=Math.round(e*100)/100,a=Math.abs(v).toFixed(2).replace(".",",");return v===0?a:(v<0?"\u2212":"+")+a}function De(){try{const e=typeof window<"u"&&window.VildaPersistence&&typeof window.VildaPersistence.readSharedPersist=="function"?window.VildaPersistence:null;return e?e.readSharedPersist({ensurePersist:!1}):null}catch{return null}}/* P-GH-DAWKA-PODAWANA (2026-10-05): edycja punktu i punkt wsteczny przyjmuja dawke podawana (mg/dobe; Ngenla mg/tydzien), a dawka na kg = podawana / masa ciala, wiec zmiana masy nie zmienia dawki podawanej. Punkt historyczny zapisujemy tak, jak wpisano (bez zaokraglania), z ostrzezeniem, gdy wartosc nie pasuje do kroku wstrzykiwacza. Nowy punkt z karty bierze dawke z wyniku karty (po zaokragleniu do kroku). Stare punkty: dawka podawana z doseAbs (Ngenla x 7), bez przepisywania zapisu. Teksty: vilda_gh_dawka.js. Rejestr: docs/clinical/ALGORITHMS.md, P-GH-DAWKA-PODAWANA. */function Gmdw(){return typeof window<"u"&&window.VildaGhDawka?window.VildaGhDawka:null}/* P-GH-INCRELEX-PODANIE (2026-10-05): Increlex - edycja i punkt wsteczny przyjmuja dawke NA PODANIE (2x na dobe); zapis punktu bez zmian formatu: dose = mg/kg/d (2 x podanie / masa), doseAbs = mg/d (2 x podanie). Tabela: 2 x podanie i mg/kg na podanie. Rejestr: docs/clinical/ALGORITHMS.md, P-GH-INCRELEX-PODANIE. */function Gmpod(d){const E=Gmdw(),P=E&&d?E.preparat(d):null;return!!(P&&P.schemat==="naPodanie")}function Gma(n){if(!n)return"";const W=!!(n.doseUnit&&/tydz/i.test(n.doseUnit)),a=n.doseAbs!=null&&isFinite(n.doseAbs)?parseFloat(n.doseAbs):G(n.dose,n.weight,n.doseUnit);return a==null||!isFinite(a)?"":String(Number((W?a*7:Gmpod(n.drug)?a/2:a).toFixed(3)))}function Gmi(x){const el=document.getElementById(x+"DoseInfo");if(!el)return;const E=Gmdw(),dr=(document.getElementById(x+"Drug")||{}).value||"",v=parseFloat((document.getElementById(x+"Dose")||{}).value),w=parseFloat((document.getElementById(x+"Weight")||{}).value);if(el.dataset.komunikat){el.textContent=el.dataset.komunikat,el.classList.add("gh-dawka-info--uwaga");return}if(!E||!(v>0)){el.textContent="",el.classList.remove("gh-dawka-info--uwaga");return}const o=E.opisPola(dr,v,w,/^Ngenla/.test(dr)?"tygodniowy":"dobowy");el.textContent=o.ostrzezenie?o.naKg+" \u2014 "+o.ostrzezenie:o.naKg,el.classList.toggle("gh-dawka-info--uwaga",!!o.ostrzezenie)}function Gmwpis(x){const el=document.getElementById(x+"DoseInfo");el&&delete el.dataset.komunikat,Gmi(x)}function Gmsch(S){const f=document.getElementById("ghEditDose"),el=document.getElementById("ghEditDoseInfo");if(!f)return;const N={t:"tygodniowy",p:"naPodanie",d:"dobowy"},P=f.dataset.schemat||"";if(P&&P!==S){const E=Gmdw(),v=parseFloat(f.value);f.value="",el&&E&&(el.dataset.komunikat=E.komunikatZmianySchematu(N[P]||"dobowy",N[S]||"dobowy",v))}f.dataset.schemat=S,Gmi("ghEdit")}function Gmcalc(u){const E=Gmdw(),c=typeof window<"u"?window.ghTherapyCalc:null;if(!E||!E.preparat(u.drug))return!1;const W=/tydz/.test(u.doseUnit);return c&&c.drug===u.drug&&isFinite(c.perDayMg)&&c.perDayMg>0&&isFinite(c.weight)&&Math.abs(c.weight-u.weight)<1e-9?(u.dose=(W?c.perWeekMg:c.perDayMg)/u.weight,u.doseAbs=c.perDayMg,!0):W||Gmpod(u.drug)?(u.doseAbs=G(u.dose,u.weight,u.doseUnit),!0):!1}function Gmtyg(dr,s,l){const E=Gmdw();if(!E)return`${T(s,ie(dr))} mg/tydz
${l} mg/kg/tydz`;const n=E.preparat(dr)?E.podzial(dr,s).wstrzykniec:0;return`${E.fmt(s)} mg/tydz`+(n>1?` \xB7 ${E.wstrzykniecia(n)}`:"")+`
${l} mg/kg/tydz`}function Ge(e){if(!e||e.dose==null||e.weight==null)return"\u2014";let n;const t=parseFloat(e.dose);if(!isFinite(t))return"\u2014";const r=!!(e.doseUnit&&e.doseUnit.toLowerCase().includes("tydz"));n=t;const i=parseFloat(e.weight);if(!isFinite(i))return"\u2014";let a;e&&e.doseAbs!=null&&isFinite(e.doseAbs)?a=parseFloat(e.doseAbs):a=n*i;const o=ie(e.drug),d=T(a,o),l=T(n,3);if(r){const s=e.doseAbs!=null&&isFinite(e.doseAbs)?parseFloat(e.doseAbs)*7:t*i;return Gmtyg(e.drug,s,l)}if(Gmpod(e.drug)){const E=Gmdw();return`2 \xD7 ${E.fmt(a/2)} mg
${T(n/2,3)} mg/kg na podanie`}return`${d} mg/d
${l} mg/kg/d`}function G(e,n,t){const r=parseFloat(e),i=parseFloat(n);if(!isFinite(r)||!isFinite(i))return;let a=r;t&&String(t).toLowerCase().includes("tydz")&&(a=r/7);const o=a*i;return isFinite(o)?o:void 0}function ie(e){switch(String(e??"").trim()){case"Omnitrope 10 mg":return 1;case"Genotropin 12 mg":case"Omnitrope 5 mg":case"Genotropin 5,3 mg":return 2;default:return 3}}function Je(e,n){const t=Math.floor(e||0);let r;if(typeof n=="number"&&!isNaN(n))r=Math.round(n);else{const i=(e||0)-t;r=Math.round(i*12)}return`${t}\xA0l. i ${r}\xA0m.`}function Ae(e){const n=e?parseFloat(e.igf1):NaN;if(e==null||e.igf1==null||!isFinite(n))return null;const t=!!(e.doseUnit&&String(e.doseUnit).toLowerCase().includes("tydz"));let r=null;e.igf1DaysSinceDose!=null&&isFinite(parseFloat(e.igf1DaysSinceDose))&&(r=Math.round(parseFloat(e.igf1DaysSinceDose)));let i=T(n,1);r!=null&&(i+=` (d${r})`);let a=!1;return t&&(a=r==null||r<3||r>5),{text:i,warn:a,weekly:t}}/* P-GH-WZNOWIENIE, czesc 2 (decyzje wlasciciela 2026-11-20, W2 i W4; opis: docs/clinical/ALGORITHMS.md, latka:
   docs/ZRODLA_ARTEFAKTOW.md). Leczenie GH wznowione po Zakonczeniu w monitorze DocPro. Kursy z JEDNEGO zrodla —
   VildaTrajectoryAnalysis.ghKursy (vilda_trajectory_analysis.js, ladowany na docpro.html): punkty wg wieku, przy
   rownym wieku Kontynuacja -> Zakonczenie -> Wlaczenie, kurs zamyka Zakonczenie. Tabela punktow wg tej kolejnosci
   (dotad wg rodzaju, potem wieku) z wierszem „Kurs k — …” przed kazdym kursem od drugiego; zmiana preparatu tylko
   w obrebie kursu; program (wiersz i blokada #therProg) z Wlaczenia biezacego kursu (przy edycji — kursu edytowanego
   punktu) [od P-GH-PROGRAM-BIEZACY (2026-11-23): wiersz i #therProg poza edycja — program biezacy biezacego kursu,
   jak Karta; przy edycji bez zmian] [od P-GH-PROGRAM-EDYCJA (2026-11-23): przy edycji — program edytowanego punktu,
   bez niego program biezacy jego kursu z chwili punktu; Wlaczenie kursu edytowanego punktu tylko jako zapas].
   Metryki (hSDS, tempo, hSDS−mpSDS, „od wlaczenia” i „vs poprzednia”) liczone osobno w kazdym kursie: baza =
   Wlaczenie kursu (albo jego pierwszy punkt), para nie laczy punktow z roznych kursow. Ocena B.64 tylko z wierszy
   biezacego kursu (przerwa Zakonczenie -> Wlaczenie nie jest „tempem w trakcie leczenia”). Odcinki lekow dzieli kurs
   (gh_therapy_segments.js). Jeden kurs albo brak modulu kursow — metryki, B.64 i odcinki liczone dokladnie jak dotad;
   bez modulu kursow tabela jak dotad (wg rodzaju), a zapis punktu odmawia (VildaGhPunkty prosi o odswiezenie strony). */
const GH_PODPOWIEDZ_BEZ_STARTU = "Brak punktu włączenia leczenia. Dodaj go (także wstecznie), aby trend i zmiany liczyły się od startu. Punkty można dodawać w dowolnej kolejności.";
const GH_PODPOWIEDZ_WZNOWIENIE = "Aby wznowić leczenie, dodaj „Włączenie leczenia”.";
/** Kursy GH listy i wiersze tabeli w kolejnosci kursow; null bez modulu kursow. Wpis spoza kursow (wiek 0, inny
    rodzaj) idzie w miejsce wg wieku i nalezy do kursu poprzedniego wiersza (przed pierwszym kursem — do kursu 1). */
function ghKursyMonitora(lista) {
  try {
    const G = typeof window < "u" ? window.VildaTrajectoryAnalysis : null;
    if (!G || typeof G.ghKursy != "function") return null;
    const punkty = Array.isArray(lista) ? lista : [];
    const kursy = G.ghKursy(punkty);
    if (!Array.isArray(kursy)) return null;
    const kursPunktu = new Map();
    kursy.forEach((k) => k.punkty.forEach((pk) => kursPunktu.set(pk, k)));
    const wiek = (pk) => (pk.ageYears || 0) * 12 + (pk.ageMonths || 0);
    const poza = punkty.map((pk, j) => ({ pk, j, m: wiek(pk) })).filter((q) => !kursPunktu.has(q.pk)).sort((q, r) => q.m - r.m || q.j - r.j);
    const wiersze = [];
    let z = 0, biezacy = kursy[0] || null;
    kursy.forEach((k) => k.punkty.forEach((pk) => {
      for (; z < poza.length && poza[z].m < wiek(pk); z++) wiersze.push({ p: poza[z].pk, kurs: biezacy });
      biezacy = k;
      wiersze.push({ p: pk, kurs: k });
    }));
    for (; z < poza.length; z++) wiersze.push({ p: poza[z].pk, kurs: biezacy });
    const wgPunktu = new Map();
    let poprzedni = null;
    wiersze.forEach((wr) => {
      wr.nowyKurs = !!wr.kurs && wr.kurs !== poprzedni && wr.kurs.numer > 1;
      wr.kurs && (poprzedni = wr.kurs);
      wgPunktu.has(wr.p) || wgPunktu.set(wr.p, wr);
    });
    return { kursy, wiersze, wgPunktu, wiele: kursy.length > 1, biezacy: kursy.length ? kursy[kursy.length - 1] : null };
  } catch (e) {
    p("Zignorowany błąd pomocniczy w monitorze terapii GH/IGF-1", e);
    return null;
  }
}
/** Wiek punktu jako „10 l. 0 mies.” (pelne miesiace). */
function ghWiekKursuTekst(pk) {
  const m = Math.round(((pk && pk.ageYears) || 0) * 12 + ((pk && pk.ageMonths) || 0));
  return Math.floor(m / 12) + " l. " + (m % 12) + " mies.";
}
/** Tekst wiersza-separatora kursu k >= 2. */
function ghOpisKursu(k) {
  return k.wlaczenie
    ? "Kurs " + k.numer + " — wznowienie w wieku " + ghWiekKursuTekst(k.wlaczenie)
    : "Kurs " + k.numer + " — bez Włączenia (pierwszy punkt w wieku " + ghWiekKursuTekst(k.punkty[0]) + ")";
}
function ghWierszKursu(tbody, kolumny, tekst) {
  const tr = document.createElement("tr");
  tr.classList.add("gh-kurs-row");
  const td = document.createElement("td");
  td.colSpan = kolumny;
  td.textContent = tekst;
  tr.appendChild(td);
  tbody.appendChild(tr);
}
/** Tabela punktow: separator przed pierwszym wierszem kursu k >= 2; true — separator dodany (zmiana preparatu nie
    porownuje sie wtedy z poprzednim kursem). */
function ghSeparatorKursu(tbody, Gwk, pk) {
  const wr = Gwk && Gwk.wiele ? Gwk.wgPunktu.get(pk) : null;
  if (!wr || !wr.nowyKurs) return !1;
  ghWierszKursu(tbody, 9, ghOpisKursu(wr.kurs));
  return !0;
}
/** Program kursu: z jego Wlaczenia, a bez niego z pierwszego punktu kursu. Od P-GH-PROGRAM-BIEZACY — tylko przy
    edycji punktu (#therProg) i jako zapas, gdy kurs nie ma programu biezacego (ghProgramWiersza, ghProgramPola);
    od P-GH-PROGRAM-EDYCJA przy edycji tez tylko zapas: punkt bez programu i bez programu biezacego z chwili punktu
    (ghProgramEdycji). */
function ghProgramKursu(k) {
  if (!k) return null;
  if (k.wlaczenie && k.wlaczenie.program) return k.wlaczenie.program;
  return (k.punkty[0] && k.punkty[0].program) || null;
}
/** Kurs, z ktorego #therProg bierze program: przy edycji — kurs edytowanego punktu, inaczej biezacy (ostatni).
    Od P-GH-PROGRAM-EDYCJA przy edycji tylko zapas (ghProgramEdycji, pkt 3). */
function ghKursProgramu(Gwk) {
  if (x != null) {
    const wr = Gwk.wiersze.find((q) => q.p && String(q.p.id) === String(x));
    if (wr && wr.kurs) return wr.kurs;
  }
  return Gwk.biezacy;
}
/* P-GH-PROGRAM-BIEZACY (decyzja wlasciciela 2026-11-23: „popraw program w formularzu monitora DocPro”; opis:
   docs/clinical/ALGORITHMS.md, wpis P-GH-PROGRAM-BIEZACY; latka: docs/ZRODLA_ARTEFAKTOW.md). Pole „Program terapeutyczny”
   (#therProg) poza edycja punktu i wiersz „Program terapeutyczny: …” nad tabela biora PROGRAM BIEZACY biezacego kursu —
   ta sama regula co Karta pacjenta (Gp_biezacy w vilda_auth_ui.js, P-GH-PREPARAT-BIEZACY), nie program Wlaczenia. Dotad po
   Wlaczeniu Increlex (IGF-1) i Kontynuacjach Genotropin (SNP) pole pokazywalo IGF-1: nowy punkt z karty terapii dostawal
   program IGF-1, a lista preparatow i kalkulator dawki szly za IGF-1.
   - Punkty biezacego kursu: przy kilku kursach — punkty ostatniego kursu (ghKursy, jak Gw_biezacy Karty); przy jednym
     kursie albo bez modulu kursow — cala lista wg wieku (stabilnie, jak Karta).
   - Rodzaj (Increlex czy rhGH): ostatni punkt kursu (od konca) z lekiem albo programem — lek decyduje (/^Increlex/), bez
     leku — program (/^IGF/); bez leku i programu w calym kursie — rhGH.
   - Program: program ostatniego punktu; gdy pusty — ostatni wczesniejszy program tego samego rodzaju (IGF… przy Increlexie,
     inny przy rhGH); brak — program jak dotad (Wlaczenie kursu, pierwszy punkt listy, a bez nich pole bez zmiany).
   - Lek biezacy: lek ostatniego punktu; gdy pusty — ostatni wczesniejszy lek tego samego rodzaju (jak Karta).
   Kurs jednym programem — wynik jak dotad. Edycja punktu (x != null) — bez zmian: pole jak dotad (O i F, kurs edytowanego
   punktu — ghKursProgramu) [od P-GH-PROGRAM-EDYCJA (2026-11-23): przy edycji program edytowanego punktu, bez niego
   program biezacy jego kursu z chwili punktu — ghProgramEdycji]. Lista preparatow karty (#therDrug) idzie za programem pola (poza edycja) tylko wtedy, gdy
   wybrany preparat nie nalezy do programu (R — preparaty programu, jak w edycji i punkcie wstecznym; np. lista innego
   programu po wczytaniu pacjenta) ORAZ program pola zgadza sie z rodzajem biezacego preparatu (IGF… przy Increlexie, inny
   przy rhGH): karta przelicza liste jak po zmianie programu (zdarzenie change pola: lista i preparat domyslny programu,
   dawka zalecana, podpowiedzi — gh_igf_therapy.js), a gdy na nowej liscie jest lek biezacy — wybiera go (zdarzenie change
   preparatu, jak przy zmianie preparatu). Reczna date kontroli i wlasna liczbe dni, ktore te zdarzenia czyszcza, karta
   dostaje z powrotem (restoreState karty, bez zdarzen). Sprzecznosc (np. Genotropin z programem IGF-1, rhGH bez programu
   po Wlaczeniu IGF-1) i preparat nalezacy do programu — bez zdarzen i bez zmiany listy (jak dotad). */
/** Rodzaj punktu GH: true — Increlex, false — rhGH, null — punkt bez leku i bez programu (jak Gp_rodzajPunktu Karty). */
function ghRodzajPunktu(pk) {
  if (!pk) return null;
  if (pk.drug) return /^Increlex/.test(String(pk.drug));
  if (pk.program) return /^IGF/.test(String(pk.program));
  return null;
}
/** Stan biezacy z punktow kursu wg wieku (ostatni = biezacy preparat) — ta sama regula co Gp_biezacy Karty:
    { lek, program, increlex } — rodzaj z ostatniego punktu z lekiem albo programem; lek i program ostatniego punktu,
    a gdy pusty — ostatni wczesniejszy tego samego rodzaju; brak — "". */
function ghBiezacy(punkty) {
  const lista = Array.isArray(punkty)
    ? punkty.filter((pk) => pk && (pk.type === "start" || pk.type === "continue" || pk.type === "end"))
    : [];
  let increlex = !1;
  for (let j = lista.length - 1; j >= 0; j--) {
    const r = ghRodzajPunktu(lista[j]);
    if (r !== null) { increlex = r; break; }
  }
  const ost = lista[lista.length - 1] || null;
  const zgodny = (pole, wzor) => {
    for (let j = lista.length - 1; j >= 0; j--) {
      const w = lista[j][pole];
      if (w && wzor.test(String(w)) === increlex) return String(w);
    }
    return "";
  };
  return {
    lek: ost && ost.drug ? String(ost.drug) : zgodny("drug", /^Increlex/),
    program: ost && ost.program ? String(ost.program) : zgodny("program", /^IGF/),
    increlex
  };
}
/** Program biezacy (ghBiezacy(punkty).program); brak — "". */
function ghProgramBiezacy(punkty) {
  return ghBiezacy(punkty).program;
}
/** Punkty biezacego kursu wg wieku: kilka kursow — ostatni kurs (ghKursy); jeden kurs albo brak modulu kursow — cala
    lista (lista = Gpo()) wg wieku, stabilnie (jak Karta: Gw_punktyProgramu). */
function ghPunktyBiezacegoKursu(Gwk, lista) {
  if (Gwk && Gwk.wiele && Gwk.biezacy) return Gwk.biezacy.punkty;
  const wiek = (pk) => (pk ? (pk.ageYears || 0) * 12 + (pk.ageMonths || 0) : 0);
  return (Array.isArray(lista) ? lista : []).map((pk, j) => ({ pk, j, m: wiek(pk) }))
    .sort((q, r) => q.m - r.m || q.j - r.j).map((q) => q.pk);
}
/** Wiersz „Program terapeutyczny: …” nad tabela: program biezacy biezacego kursu; brak — program jak dotad (dotad). */
function ghProgramWiersza(Gwk, dotad) {
  return ghProgramBiezacy(ghPunktyBiezacegoKursu(Gwk, Gpo())) || dotad;
}
/** #therProg (F, lista z punktami): przy edycji — ghProgramEdycji (od P-GH-PROGRAM-EDYCJA; dotad: kurs edytowanego
    punktu, jak dotad — tylko zapas); inaczej jak wiersz. */
function ghProgramPola(Gwk, dotad) {
  return x != null ? ghProgramEdycji(Gwk, dotad) : ghProgramWiersza(Gwk, dotad);
}
/* P-GH-PROGRAM-EDYCJA (decyzja wlasciciela 2026-11-23: „popraw edycje punktu (pytanie 17)”; opis:
   docs/clinical/ALGORITHMS.md, wpis P-GH-PROGRAM-EDYCJA; latka: docs/ZRODLA_ARTEFAKTOW.md). Przy edycji punktu (x != null)
   pole „Program terapeutyczny” (#therProg), a wiec program zapisany edycja (Gph: program z #therProg), to:
   1. program edytowanego punktu, gdy jest — takze gdy przeczy lekowi punktu (np. dawny zapis Genotropin z programem
      IGF-1): edycja nie poprawia programu po cichu;
   2. bez programu — program biezacy kursu z chwili tego punktu: ghBiezacy (regula P-GH-PROGRAM-BIEZACY, jak Gp_biezacy
      Karty) na punktach kursu edytowanego punktu wg wieku do edytowanego punktu wlacznie (kilka kursow — kurs punktu
      z ghKursy; jeden kurs albo brak modulu kursow — cala lista wg wieku, jak ghPunktyBiezacegoKursu; punkt spoza
      kursow, np. bez wieku — sam punkt), przy czym edytowany punkt ma lek z formularza edycji (#ghEditDrug; pusty —
      lek punktu): rodzaj z ostatniego punktu z lekiem albo programem, wiec z preparatu wybranego w formularzu; program
      — ostatni wczesniejszy program tego rodzaju. Zmiana preparatu w formularzu edycji takiego punktu liczy pole od nowa
      (ghZmianaPreparatuEdycji: jeden sluchacz change na dokumencie, F());
   3. bez tego — jak dotad (dotad: program Wlaczenia kursu edytowanego punktu, bez niego jego pierwszego punktu); takze
      gdy w kursie przed punktem nie ma programu rodzaju wybranego preparatu (np. Increlex w kursie bez programu IGF-1).
   Dotad O() wpisywalo program punktu, a F() zaraz nadpisywalo go programem Wlaczenia: edycja Kontynuacji Genotropin (SNP)
   po Wlaczeniu Increlex (IGF-1) zapisywala ja — takze bez zadnej zmiany — z programem IGF-1. Edytowanego punktu nie ma juz
   na liscie (usuniety w trakcie edycji: F() biegnie przed zakonczeniem edycji, Gek) — edycja sie skonczyla: pole jak poza
   edycja (program biezacy). Blokada pola, lista preparatow formularza edycji (#ghEditDrug: preparaty programu punktu albo
   wszystkie), lista preparatow karty (ghPreparatyKarty nic nie robi przy edycji), zapis, walidacja, kursy i sejf — bez
   zmian; zapisane wczesniej punkty nie sa poprawiane. Koniec edycji liczy pole od nowa jak poza edycja takze tam, gdzie
   dotad pole zostawalo z chwili edycji (ghPoKoncuEdycji: zmiana pacjenta w innej ramce, formularz wsteczny), a formularz wstecznego punktu otwarty w trakcie edycji kopiuje program i lek biezacy kursu — to nowy
   punkt, nie edytowany (ghWstecznyZKarty). */
function ghProgramEdycji(Gwk, dotad) {
  const lista = Gpo();
  const pk = lista.find((q) => String(q.id) === String(x));
  if (!pk) return ghProgramWiersza(Gwk, dotad);
  if (pk.program) return String(pk.program);
  const wr = Gwk && Gwk.wiele ? Gwk.wgPunktu.get(pk) : null;
  const kurs = wr && wr.kurs ? wr.kurs.punkty : ghPunktyBiezacegoKursu(null, lista);
  const j = kurs.indexOf(pk);
  const punkt = Object.assign({}, pk, { drug: Gpv("ghEditDrug", "") || pk.drug });
  return ghProgramBiezacy((j >= 0 ? kurs.slice(0, j) : []).concat([punkt])) || dotad;
}
/** Zmiana preparatu w formularzu edycji punktu bez programu: pole „Program terapeutyczny” od nowa (F(), pkt 2 — rodzaj
    z wybranego preparatu). Punkt z programem (pkt 1) i wpis bez rodzaju punktu (ghBiezacy go pomija, wiec lek nie
    zmienia wyniku) — bez zmian. */
function ghZmianaPreparatuEdycji(ev) {
  const t = ev && ev.target;
  if (x == null || !t || t.id !== "ghEditDrug") return;
  const pk = Gpo().find((q) => String(q.id) === String(x));
  if (!pk || pk.program || !(pk.type === "start" || pk.type === "continue" || pk.type === "end")) return;
  try {
    F();
  } catch (e) {
    p("Zignorowany błąd pomocniczy w monitorze terapii GH/IGF-1", e);
  }
}
try {
  typeof window < "u" && typeof document < "u" && !window.__ghProgramEdycjiBound && typeof document.addEventListener == "function"
    && (window.__ghProgramEdycjiBound = !0, document.addEventListener("change", ghZmianaPreparatuEdycji));
} catch (e) {
  /* bez dokumentu — bez sluchacza */
}
/** Koniec edycji bez F() (wpiecia P-GH-PROGRAM-EDYCJA): pole „Program terapeutyczny” od nowa, jak poza edycja (F()
    z x == null). Dotad Gek() bez F() zostawial pole z chwili edycji, a z nim program nastepnego punktu z karty: zmiana
    pacjenta w innej ramce (zdarzenie storage vildaCurrentPatientId) i odczyt listy D() formularza wstecznego (i() przy
    otwarciu, ghAddRetroPoint), gdy edytowanego punktu nie ma juz na liscie. Tam, gdzie po Gek() idzie F() (D() w
    odswiezeniu, zapis edycji, He), bez zmian. */
function ghPoKoncuEdycji() {
  try {
    F();
  } catch (e) {
    p("Zignorowany błąd pomocniczy w monitorze terapii GH/IGF-1", e);
  }
}
/** Formularz wstecznego punktu (ghOpenRetroForm, wpiecie P-GH-PROGRAM-EDYCJA) kopiuje program pola i preparat karty;
    otwarty w trakcie edycji punktu — program i lek biezacy kursu (ghBiezacy, jak pole poza edycja), nie edytowanego
    punktu: to nowy punkt. Brak programu albo leku biezacego — jak dotad (pole, preparat karty). pole: "program" | "lek". */
function ghWstecznyZKarty(pole, wartosc) {
  if (x == null) return wartosc;
  const lista = Gpo();
  if (pole === "program") return ghProgramPozaEdycji(lista) || wartosc;
  return ghBiezacy(ghPunktyBiezacegoKursu(ghKursyMonitora(lista), lista))[pole] || wartosc;
}
/** Program, ktory pole pokazuje poza edycja (F(), x == null): program biezacy biezacego kursu, a bez niego dawne
    wyrazenie F() — Wlaczenie biezacego kursu przy kilku kursach, inaczej pierwsze Wlaczenie albo pierwszy punkt listy
    (kolejnosc F(): wiersze kursow, bez modulu kursow — rodzaj, potem wiek). Formularz wsteczny otwarty w trakcie edycji
    nie bierze wiec programu edytowanego punktu z zablokowanego pola, gdy kurs nie ma programu biezacego (przeglad
    2026-11-23: W Genotropin SNP → K Genotropin PWS → K Increlex bez programu, edycja K PWS — formularz wsteczny SNP
    jak poza edycja, nie PWS). */
function ghProgramPozaEdycji(lista) {
  const Gwk = ghKursyMonitora(lista);
  const b = ghBiezacy(ghPunktyBiezacegoKursu(Gwk, lista)).program;
  if (b) return b;
  const r = { start: 0, continue: 1, end: 2 };
  const wiek = (pk) => (pk.ageYears || 0) * 12 + (pk.ageMonths || 0);
  const i = Gwk ? Gwk.wiersze.map((w) => w.p)
    : lista.slice().sort((o, d) => ((r[o.type] ?? 1) - (r[d.type] ?? 1)) || (wiek(o) - wiek(d)));
  const s = i.find((y) => y.type === "start");
  let l = s && s.program ? s.program : (i[0] && i[0].program) || "";
  if (Gwk && Gwk.wiele) l = ghProgramKursu(Gwk.biezacy) || l;
  return l ? String(l) : "";
}
/** Reczna data kontroli i wlasna liczba dni karty po zdarzeniach zmiany (u() w gh_igf_therapy.js je czysci): wpisane
    wczesniej wracaja przez restoreState karty (bez zdarzen); dawka w trybie pola, ktore lekarz wypelnia (kg albo podawana). */
function ghPrzywrocDateKarty(przed) {
  const A = typeof window < "u" ? window.vildaGhIgfPersistApi : null;
  if (!przed || !(przed.manualControlDate || przed.customDays) || !A || typeof A.captureState != "function" || typeof A.restoreState != "function") return;
  const s = A.captureState();
  if (!s || (s.manualControlDate === przed.manualControlDate && s.customDays === przed.customDays)) return;
  const abs = document.getElementById("therDailyDoseAbs");
  const podawana = !!(abs && abs.dataset && abs.dataset.vildaDawka === "podawana");
  A.restoreState(Object.assign({}, s, podawana ? { dailyDose: "" } : { dailyDoseAbs: "" },
    { manualControlDate: przed.manualControlDate, customDays: przed.customDays }));
}
/** Lista preparatow karty za programem pola (F, poza edycja): tylko gdy wybrany preparat nie nalezy do programu,
    a program pola zgadza sie z rodzajem biezacego preparatu kursu. */
function ghPreparatyKarty(prog, program, Gwk) {
  if (x != null || !prog || !program || prog.value !== program) return;
  const leki = R[program], lek = document.getElementById("therDrug");
  if (!leki || !lek || leki.indexOf(lek.value) >= 0) return;
  const b = ghBiezacy(ghPunktyBiezacegoKursu(Gwk, Gpo()));
  if (/^IGF/.test(program) !== b.increlex) return;
  try {
    const A = typeof window < "u" ? window.vildaGhIgfPersistApi : null;
    const przed = A && typeof A.captureState == "function" ? A.captureState() : null;
    prog.dispatchEvent(new Event("change", { bubbles: !0 }));
    if (b.lek && lek.value !== b.lek && Array.prototype.some.call(lek.options || [], (op) => op.value === b.lek)) {
      lek.value = b.lek;
      lek.dispatchEvent(new Event("change", { bubbles: !0 }));
    }
    ghPrzywrocDateKarty(przed);
  } catch (e) {
    p("Zignorowany błąd pomocniczy w monitorze terapii GH/IGF-1", e);
  }
}
/** Podpowiedz nad formularzem (#ghTherapyStartHint): tekst albo null (ukryta). Jeden kurs: brak Wlaczenia — jak
    dotad; po Zakonczeniu — prosba o Wlaczenie (wznowienie). Kilka kursow: biezacy kurs bez Wlaczenia (W2) — prosba
    o dopisanie Wlaczenia nie pozniej niz pierwszy punkt kursu; po Zakonczeniu — prosba o Wlaczenie. */
function ghPodpowiedzKursu(Gwk, lista) {
  const k = Gwk.biezacy;
  if (!Gwk.wiele) {
    if (lista.length > 0 && !lista.some((q) => q.type === "start")) return GH_PODPOWIEDZ_BEZ_STARTU;
    return k && k.b != null ? GH_PODPOWIEDZ_WZNOWIENIE : null;
  }
  if (!k.wlaczenie) {
    return "Kurs " + k.numer + " (po „Zakończeniu leczenia”) nie ma punktu „Włączenie leczenia”. Dodaj go (także wstecznie) — w wieku nie późniejszym niż pierwszy punkt tego kursu (" + ghWiekKursuTekst(k.punkty[0]) + ") — aby czas leczenia, tempo i zmiany liczyły się od wznowienia.";
  }
  return k.b != null ? GH_PODPOWIEDZ_WZNOWIENIE : null;
}
/** Metryki: grupy punktow kursow (kazda z polem kurs) w kolejnosci kursow. */
function ghGrupyKursow(Gwk) {
  const grupy = [];
  let ost;
  Gwk.wiersze.forEach((wr) => {
    if (!grupy.length || wr.kurs !== ost) {
      const g = [];
      g.kurs = wr.kurs;
      grupy.push(g);
      ost = wr.kurs;
    }
    grupy[grupy.length - 1].push(wr.p);
  });
  return grupy;
}
/** Metryki kilku kursow: wiersze grupy dostaja numer kursu (Gw_kurs) i opis kursu >= 2 (Gw_naglowek). */
function ghOznaczKurs(metryki, grupa) {
  const k = grupa.kurs;
  if (!k) return;
  for (let j = metryki.length - grupa.length; j < metryki.length; j++) {
    metryki[j].Gw_kurs = k.numer;
    k.numer > 1 && (metryki[j].Gw_naglowek = ghOpisKursu(k));
  }
}
/** Tabela metryk: separator przed pierwszym wierszem kursu k >= 2. */
function ghSeparatorMetryki(tbody, wiersz, poprzedni) {
  if (!wiersz || !wiersz.Gw_naglowek || (poprzedni && poprzedni.Gw_kurs === wiersz.Gw_kurs)) return;
  ghWierszKursu(tbody, 4, wiersz.Gw_naglowek);
}
/** B.64: przy kilku kursach tylko wiersze biezacego (ostatniego) kursu; jeden kurs — wszystkie, jak dotad. */
function ghMetrykiBiezacegoKursu(metryki) {
  if (!Array.isArray(metryki) || !metryki.some((q) => q && q.Gw_kurs != null)) return metryki;
  const ost = Math.max.apply(null, metryki.map((q) => (q && q.Gw_kurs) || 0));
  return metryki.filter((q) => q && q.Gw_kurs === ost);
}
/** Wiek nowego punktu (karta: #age, #ageMonths) albo edytowanego (formularz edycji) dla reguly kursow. */
function ghWiekNowegoPunktu(A, edytowany) {
  return edytowany != null
    ? A.wiekMiesZPol(Gpv("ghEditAge"), Gpv("ghEditAgeMonths"))
    : A.wiekMiesZPol((document.getElementById("age") || {}).value, (document.getElementById("ageMonths") || {}).value);
}
/** Formularz wstecznego punktu: rodzaje mozliwe w jakimkolwiek wieku (VildaGhPunkty.dostepneRodzaje, wsteczny);
    false bez zgodnego modulu punktow (wtedy dotychczasowe opcje, a zapis i tak odmowi). Bramka jak ostrzezenie
    o uszkodzonych wpisach (Gpb): opcje formularza nie zaleza od modulu dawki (bez niego odmawia dopiero zapis, D6). */
function ghRodzajeWsteczne(select, lista) {
  const A = Gpb();
  if (!A) return !1;
  const r = A.dostepneRodzaje(lista, { wsteczny: !0 });
  Array.prototype.forEach.call(select.options || [], (o) => {
    o.value === "start" ? (o.disabled = !r.start) : o.value === "continue" ? (o.disabled = !r.continue) : o.value === "end" && (o.disabled = !r.end);
  });
  select.value = r.domyslny;
  return !0;
}function F(){try{var e=Gpo().length,n=document.getElementById("ghTabMonCount");n&&(n.textContent=String(e)),typeof window.setModuleMonitorBadge=="function"&&window.setModuleMonitorBadge("toggleIgfTests",e)}catch{}const t=document.getElementById("ghTherapyTbody");if(!t)return;/* P-GH-PUNKTY-USZKODZONE */try{Gpu(t)}catch(c){p("Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1",c)}if(Z(t),Gpo().length===0){const o=document.createElement("tr"),d=document.createElement("td");d.colSpan=9,d.style.textAlign="center",d.style.padding="0.8rem",d.textContent="Brak zapisanych punkt\xF3w leczenia.",o.appendChild(d),t.appendChild(o);try{const l=document.getElementById("ghTherapyStartHint");l&&(l.style.display="none")}catch(l){p("Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1",l)}try{de()}catch(l){p("Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1",l)}/* P-GH-DOCPRO: po usunieciu OSTATNIEGO punktu lustro w karcie zaawansowanej tez sie odswieza - wczesniej wiersz usunietego punktu zostawal w advancedGrowthData do przeladowania. */try{typeof ue=="function"&&ue()}catch(l){p("Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1",l)}/* P-GH-PROGRAM-ODBLOKUJ (2026-11-12): pusta lista punktow konczy F() wczesniej, wiec odblokowanie programu z konca F()
   (else o.disabled=!1) nie wykonywalo sie nigdy. Po „Wyczysc wszystkie pola”, usunieciu ostatniego punktu albo wczytaniu
   pacjenta bez punktow GH pole „Program terapeutyczny” zostawalo zablokowane do przeladowania strony. Bez punktow program
   nie wynika z punktu „Wlaczenie”, wiec pole jest znow do wyboru. Wartosc programu i obliczenia bez zmian. */
try{const Gpr=document.getElementById("therProg");Gpr&&(Gpr.disabled=!1)}catch(l){p("Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1",l)}return}/* P-GH-WZNOWIENIE czesc 2 */const Gwk=ghKursyMonitora(Gpo()),r={start:0,continue:1,end:2},i=Gwk?Gwk.wiersze.map(Gww=>Gww.p):Gpo().sort((o,d)=>{const l=r[o.type]??1,s=r[d.type]??1;if(l!==s)return l-s;const y=(o.ageYears||0)*12+(o.ageMonths||0),g=(d.ageYears||0)*12+(d.ageMonths||0);return y-g});if(i.length>0){let o=null;for(const d of i)if(d.type==="start"){o=d.program;break}Gwk&&Gwk.wiele&&(o=ghProgramKursu(Gwk.biezacy));/* P-GH-PROGRAM-BIEZACY */o=ghProgramWiersza(Gwk,o);if(!o&&i[0]&&(o=i[0].program),o){const d=document.createElement("tr");d.classList.add("gh-program-row");const l=document.createElement("td");l.colSpan=9,l.style.fontWeight="600",l.style.background="var(--card, #f3f3f3)",l.style.textAlign="left",l.style.padding="0.5rem",l.textContent="Program terapeutyczny: "+o,d.appendChild(l),t.appendChild(d)}}let a=null;i.forEach(o=>{ghSeparatorKursu(t,Gwk,o)&&(a=null);if(a!=null&&o.drug&&String(o.drug)!==String(a)){const m=document.createElement("tr");m.classList.add("gh-switch-row");const z=document.createElement("td");z.colSpan=9,z.style.fontWeight="600",z.style.background="#FFF4E5",z.style.color="#8A4B08",z.style.textAlign="left",z.style.padding="0.45rem 0.6rem";let E="";if(o.ageYears!=null||o.ageMonths!=null){const I=Math.floor(o.ageYears||0),C=typeof o.ageMonths=="number"&&!isNaN(o.ageMonths)?Math.round(o.ageMonths):0;E=` (od ${I}\xA0l. i ${C}\xA0m.)`}z.textContent=`\u{1F504} Zmiana preparatu: ${a} \u2192 ${o.drug}${E}`,m.appendChild(z),t.appendChild(m)}o.drug&&(a=o.drug);const d=document.createElement("tr");x&&String(o.id)===String(x)&&d.classList.add("editing-gh-pt-row");const l=o.weight!=null?T(o.weight,2):"\u2014",s=o.height!=null?T(o.height,2):"\u2014",y=o.boneAge!=null?T(o.boneAge,2):"\u2014",g=Ge(o);let v="\u2014";if(o.ageYears!=null||o.ageMonths!=null){const m=Math.floor(o.ageYears||0);let z;if(typeof o.ageMonths=="number"&&!isNaN(o.ageMonths))z=Math.round(o.ageMonths);else{const E=(o.ageYears||0)-m;z=Math.round(E*12)}v=`${m}\xA0l. i ${z}\xA0m.`}const h=m=>{const z=document.createElement("td");z.textContent=m==null?"\u2014":String(m),d.appendChild(z)};h(ke(o.type)),h(v),h(l),h(s),h(y),h(o.drug?o.drug:"\u2014"),h(g),d.lastChild&&d.lastChild.classList.add("gh-dawka-komorka");const u=document.createElement("td"),c=Ae(o);if(c==null)u.textContent="\u2014";else if(u.textContent=c.text,c.warn){const m=document.createElement("span");m.textContent=" \u26A0",m.style.color="#B45309",m.title="Dla preparatu tygodniowego IGF-1 pobiera sie ~4 dni po dawce (okno 3-5 dni).",u.appendChild(m)}d.appendChild(u);const f=document.createElement("td"),w=document.createElement("button");w.type="button",w.className="edit-gh-pt-btn",w.setAttribute("data-id",String(o.id)),w.textContent="Edytuj";const b=document.createElement("button");b.type="button",b.className="delete-gh-pt-btn",b.setAttribute("data-id",String(o.id)),b.textContent="Usu\u0144",f.appendChild(w),f.appendChild(document.createTextNode(" ")),f.appendChild(b),d.appendChild(f),t.appendChild(d)}),t.querySelectorAll(".delete-gh-pt-btn").forEach(o=>{o.addEventListener("click",function(d){const l=this.getAttribute("data-id");try{Ce(l)}catch{re(l)}})}),t.querySelectorAll(".edit-gh-pt-btn").forEach(o=>{o.addEventListener("click",function(d){const l=this.getAttribute("data-id");typeof O=="function"&&O(l)})});try{const o=document.getElementById("therProg");if(o)if(i.length>0){let l=null,Gprp=o.value;const s=i.find(y=>y.type==="start");s&&s.program?l=s.program:i[0]&&i[0].program&&(l=i[0].program),Gwk&&Gwk.wiele&&(l=ghProgramKursu(ghKursProgramu(Gwk))||l),/* P-GH-PROGRAM-BIEZACY */l=ghProgramPola(Gwk,l),l&&(o.value=l),o.disabled=!0,ghPreparatyKarty(o,l,Gwk),/* P-GH-DAWKA-DOMYSLNA (2026-12-01): po ustawieniu programu kursu bez zdarzenia karta przelicza propozycje dla tego programu (ghRecalcTherapy -> T() -> Gdks), wiec ekran i punkt z karty maja te sama dawke. */o.value!==Gprp&&typeof window.ghRecalcTherapy=="function"&&window.ghRecalcTherapy()}else o.disabled=!1}catch(o){p("Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1",o)}try{const o=document.getElementById("ghTherapyStartHint");if(o){const d=i.some(l=>l.type==="start"),Gwh=Gwk?ghPodpowiedzKursu(Gwk,i):i.length>0&&!d?GH_PODPOWIEDZ_BEZ_STARTU:null;Gwh&&o.textContent!==Gwh&&(o.textContent=Gwh),o.style.display=Gwh?"":"none"}}catch(o){p("Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1",o)}try{de()}catch(o){p("Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1",o)}try{typeof ue=="function"&&ue()}catch(o){p("Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1",o)}}function ae(){const e=Gpo();e.sort((h,u)=>{const c=(h.ageYears||0)*12+(h.ageMonths||0),f=(u.ageYears||0)*12+(u.ageMonths||0);return c-f});/* P-GH-WZNOWIENIE czesc 2 */const Gwk=ghKursyMonitora(e),Gwg=Gwk&&Gwk.wiele?ghGrupyKursow(Gwk):[e];const n=[];if(e.length===0)return window.ghTherapyMetrics=n,n;let t="M";try{const h=document.getElementById("sex");t=h&&h.value||"M"}catch{t="M"}let r=null;try{/* P-SDS-2: hSDS i mpSDS z rdzenia, ktory stosuje regule siatki silnika (PALCZEWSKA honorowana takze w 18. r.z.). */r=function(u,c,f){if(typeof calcPercentileStats=="function"){/* P-WIEK-POMIARU-2 (polecenie wlasciciela 2026-10-13): punkty terapii GH sa zapisane bez daty pomiaru, wiec licza sie w pelnych miesiacach podanych jawnie ({wiekMies:null}). Bez tego bramka DOB-AGE-4 dawala punktowi z tego samego miesiaca zycia dokladny wiek dzisiejszej wizyty z formularza. */const w=calcPercentileStats(u,t,c,f,{wiekMies:null});return w&&typeof w.sd=="number"?w.sd:null}return null}}catch{r=null}let i=null;try{const h=typeof window<"u"?window.advancedGrowthData:null;if(h&&h.targetHeight!=null&&isFinite(h.targetHeight)&&typeof r=="function"){const u=typeof vildaMpSdsStats=="function"?(function(){const q=vildaMpSdsStats(h.targetHeight,t,null);return q?q.sd:null})():r(h.targetHeight,18,"HT");typeof u=="number"&&isFinite(u)&&(i=u)}if(i===null&&h&&h.targetStats&&typeof h.targetStats.sd=="number"&&isFinite(h.targetStats.sd)&&(i=h.targetStats.sd),i===null){const u=document.getElementById("advMotherHeight"),c=document.getElementById("advFatherHeight");let f=u?parseFloat(u.value):NaN,w=c?parseFloat(c.value):NaN;try{const m=De(),z=m&&m.root&&typeof m.root=="object"?m.root:null,E=m&&m.byId&&typeof m.byId=="object"?m.byId:{};if(isNaN(f)){const I=z&&typeof z.advMotherHeight<"u"?z.advMotherHeight:E.advMotherHeight,C=parseFloat(I);isNaN(C)||(f=C)}if(isNaN(w)){const I=z&&typeof z.advFatherHeight<"u"?z.advFatherHeight:E.advFatherHeight,C=parseFloat(I);isNaN(C)||(w=C)}}catch(m){p("Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1",m)}let b=null;if(!isNaN(f)&&!isNaN(w)&&(t==="F"?b=(w-13+f)/2:b=(f+13+w)/2),b!==null&&!isNaN(b)&&typeof calcPercentileStats=="function"){const m=typeof vildaMpSdsStats=="function"?vildaMpSdsStats(b,t,null):calcPercentileStats(b,t,18,"HT");m&&typeof m.sd=="number"&&isFinite(m.sd)&&(i=m.sd)}}}catch{i=null}let a=null,o=null,d=null;for(const Gwe of Gwg){a=null,o=null,d=null;try{const h=Gwe.find(u=>u&&u.type==="start");if(h&&h.height!=null&&isFinite(h.height)&&r){const u=((h.ageYears||0)*12+(h.ageMonths||0))/12,c=r(h.height,u,"HT");c!==null&&isFinite(c)&&(a=c,i!==null&&isFinite(i)&&(d=c-i))}}catch{}let l=null,s=null,y=null,g=null,v=null;Gwe.forEach((h,u)=>{const c=(h.ageYears||0)*12+(h.ageMonths||0),f=c/12,w=h.height;let b=null;w!=null&&isFinite(w)&&r&&(b=r(w,f,"HT"));let m=null,Bg0=null,Bk0=!1;if(u>0&&v!=null&&w!=null&&isFinite(w)&&g!=null){/* P-TEMPO etap 4: tempo miedzy kolejnymi wizytami liczy WYLACZNIE VildaTempoWzrastania.odcinek(); odstep < 6 mies. niesie flage krotkiego odstepu (pokazywany z oznaczeniem, bez werdyktu). */const Tq=typeof window<"u"&&window.VildaTempoWzrastania&&typeof window.VildaTempoWzrastania.odcinek=="function"?window.VildaTempoWzrastania.odcinek({ageMonths:g,height:v},{ageMonths:c,height:w}):null;Tq&&Tq.cmPerYear!=null&&(m=Tq.cmPerYear,Bg0=Tq.gapM/12,Bk0=!!Tq.krotki)}a===null&&b!==null&&(a=b),o===null&&m!==null&&(o=m);const z=b!==null&&a!==null?b-a:null,E=b!==null&&l!==null?b-l:null,I=m!==null&&o!==null?m-o:null,C=m!==null&&s!==null?m-s:null;let S=null;b!==null&&i!==null&&(S=b-i),d===null&&S!==null&&(d=S);const H=S!==null&&d!==null?S-d:null,ee=S!==null&&y!==null?S-y:null;n.push({id:h.id,ageYears:f,ageMonths:c,hSDS_abs:b,hSDS_deltaBase:z,hSDS_deltaPrev:E,gv_abs:m,gvOknoLat:Bg0,gvKrotki:Bk0,gv_deltaBase:I,gv_deltaPrev:C,hDiff_abs:S,hDiff_deltaBase:H,hDiff_deltaPrev:ee}),b!==null&&(l=b),m!==null&&(s=m),S!==null&&(y=S),g=c,v=w}),Gwk&&Gwk.wiele&&ghOznaczKurs(n,Gwe)}return window.ghTherapyMetrics=n,n}function Pe(){const e=Gpo();e.sort((o,d)=>{const l=(o.ageYears||0)*12+(o.ageMonths||0),s=(d.ageYears||0)*12+(d.ageMonths||0);return l-s});let n=[];try{n=ae()||[]}catch{n=[]}const t={};n.forEach(o=>{o&&o.id!=null&&(t[String(o.id)]=o.hSDS_abs)});/* P-TEMPO etap 4: JEDNA implementacja segmentow wg preparatu (gh_therapy_segments.js), grupowanie po pelnej nazwie preparatu (decyzja wlasciciela 2026-09-15). Do SW 1.0.946 monitor mial wlasna kopie, a Karta pacjenta drugi wariant grupujacy po marce — ten sam pacjent dostawal dwa rozne „Sr. tempo". */const x=typeof window<"u"?window.VildaGhSegments:null,k=x&&typeof x.ghSegmentByDrug=="function"?x.ghSegmentByDrug(e,{hsdsById:t}):null,r=k&&Array.isArray(k.segments)?k.segments:[];return window.ghTherapySegments=r,{segments:r,switches:Math.max(0,r.length-1)}}function Ne(){const e=document.getElementById("ghTherapySegmentsSection");if(!e)return;Z(e);let n;try{n=Pe()}catch{n={segments:[],switches:0}}const t=n&&n.segments?n.segments:[];if(t.length<2){e.style.display="none";return}e.style.display="";const r=document.createElement("h3");r.textContent="Odpowied\u017A na leczenie wg preparatu",r.style.fontSize="1rem",r.style.margin="0 0 0.4rem 0",e.appendChild(r);const i=document.createElement("p");i.textContent="Tempo i zmiana hSDS liczone osobno w obr\u0119bie ka\u017Cdego preparatu; interwa\u0142 przej\u015Bcia mi\u0119dzy preparatami nie jest przypisywany \u017Cadnemu z nich.",i.style.fontSize="0.78rem",i.style.margin="0 0 0.5rem 0",i.style.color="var(--textSecondary, #555)",e.appendChild(i);const a=document.createElement("div");a.className="gh-monitor-tablewrap";const o=document.createElement("table"),d=document.createElement("thead"),l=document.createElement("tr");["Preparat","Okres (wiek)","Punkty","\u015Ar. tempo","\u0394 hSDS","Dawka"].forEach(g=>{const v=document.createElement("th");v.textContent=g,l.appendChild(v)}),d.appendChild(l),o.appendChild(d);const s=document.createElement("tbody"),y=g=>{const v=Math.floor(g),h=Math.round((g-v)*12);return`${v} l. ${h} m.`};t.forEach(g=>{const v=document.createElement("tr"),h=c=>{const f=document.createElement("td");f.textContent=c,v.appendChild(f)};h(g.drug||"\u2014"),h(`${y(g.ageFrom)} \u2013 ${y(g.ageTo)}`),h(String(g.n)),h(g.tempo!=null&&isFinite(g.tempo)?`${T(g.tempo,1)} cm/rok`+(g.tempoOknoMies!=null?` (z ${g.tempoOknoMies} mies.${g.tempoKrotki?", kr\u00F3tki odst\u0119p":""})`:""):"\u2014"),h(g.deltaHsds!=null&&isFinite(g.deltaHsds)?T(g.deltaHsds,2):"\u2014");let u="\u2014";if(g.doseMin!=null){const c=g.doseUnit&&String(g.doseUnit).toLowerCase().includes("tydz")?"mg/kg/tydz":"mg/kg/d";u=g.doseMin===g.doseMax?`${T(g.doseMin,3)} ${c}`:`${T(g.doseMin,3)}\u2013${T(g.doseMax,3)} ${c}`}h(u),s.appendChild(v)}),o.appendChild(s),a.appendChild(o),e.appendChild(a)}function Bg1(e){const n=document.getElementById("ghTherapyMetricsSection");if(!n)return!1;let t=document.getElementById("ghB64ResponseNote");const r=typeof window<"u"?window.VildaGhResponseB64:null;let i;try{i=r&&typeof r.ocenOstatni=="function"?r.ocenOstatni(e):null}catch(a){p("Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1",a),i=null}if(!i||!i.tekst){t&&t.remove();return!1}t||(t=document.createElement("p"),t.id="ghB64ResponseNote",t.setAttribute("role","note"),t.style.cssText="margin:.6rem 0 0 0;font-size:.9rem;line-height:1.45",n.appendChild(t));t.dataset.ponizejProgu=i.ponizejProgu===!0?"1":i.ponizejProgu===!1?"0":"brak",t.style.color=i.ponizejProgu===!0?"#b3261e":"#456",t.textContent=i.tekst;return!0}function de(){try{Ne()}catch{}const e=ae(),n=document.getElementById("ghTherapyMetricsBody");if(!n)return;if(Z(n),!e||e.length===0){const i=document.getElementById("ghTherapyMetricsSection");i&&(i.style.display="none");return}const t=document.getElementById("ghTherapyMetricsSection");t&&(t.style.display=""),e.forEach((i,Gwi)=>{ghSeparatorMetryki(n,i,e[Gwi-1]);const a=document.createElement("tr"),o=document.createElement("td");if(i.ageMonths!=null&&isFinite(i.ageMonths)){const y=Math.round(i.ageMonths),g=Math.floor(y/12),v=y%12;o.textContent=`${g} l. i ${v} m.`}else o.textContent="\u2014";a.appendChild(o);const d=document.createElement("td");d.className="gh-metric-sds",d.dataset.abs=i.hSDS_abs!=null&&isFinite(i.hSDS_abs)?Sd(i.hSDS_abs):"\u2014",d.dataset.delta_base=i.hSDS_deltaBase!=null&&isFinite(i.hSDS_deltaBase)?Sd(i.hSDS_deltaBase):"\u2014",d.dataset.delta_prev=i.hSDS_deltaPrev!=null&&isFinite(i.hSDS_deltaPrev)?Sd(i.hSDS_deltaPrev):"\u2014",a.appendChild(d);const l=document.createElement("td");l.className="gh-metric-gv",l.dataset.abs=i.gv_abs!=null&&isFinite(i.gv_abs)?T(i.gv_abs,1)+(i.gvOknoLat!=null?" (z "+Math.round(i.gvOknoLat*12)+" mies."+(i.gvKrotki?", kr\u00F3tki odst\u0119p":"")+")":""):"\u2014",l.dataset.delta_base=i.gv_deltaBase!=null&&isFinite(i.gv_deltaBase)?T(i.gv_deltaBase,1):"\u2014",l.dataset.delta_prev=i.gv_deltaPrev!=null&&isFinite(i.gv_deltaPrev)?T(i.gv_deltaPrev,1):"\u2014",a.appendChild(l);const s=document.createElement("td");s.className="gh-metric-diff",s.dataset.abs=i.hDiff_abs!=null&&isFinite(i.hDiff_abs)?Sd(i.hDiff_abs):"\u2014",s.dataset.delta_base=i.hDiff_deltaBase!=null&&isFinite(i.hDiff_deltaBase)?Sd(i.hDiff_deltaBase):"\u2014",s.dataset.delta_prev=i.hDiff_deltaPrev!=null&&isFinite(i.hDiff_deltaPrev)?Sd(i.hDiff_deltaPrev):"\u2014",a.appendChild(s),n.appendChild(a)});const r=document.getElementById("ghTherapyViewMode");if(r){try{const i=P(),a=i&&typeof i.readPreferenceRaw=="function"?i.readPreferenceRaw("GH_THERAPY_VIEW_MODE",null):null;a&&["abs","delta_base","delta_prev"].includes(a)&&(r.value=a)}catch(i){p("Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1",i)}r.dataset.listenerAttached||(r.addEventListener("change",()=>{try{const i=P();i&&typeof i.writePreferenceRaw=="function"&&i.writePreferenceRaw("GH_THERAPY_VIEW_MODE",r.value,{force:!0})}catch(i){p("Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1",i)}le()}),r.dataset.listenerAttached="true")}Bg1(ghMetrykiBiezacegoKursu(e)),le()}function le(){const e=document.getElementById("ghTherapyViewMode"),n=e?e.value:"abs",t=document.getElementById("ghTherapyHeaderSDS"),r=document.getElementById("ghTherapyHeaderGV");t&&(n==="abs"?t.textContent="hSDS":n==="delta_base"?t.textContent="\u0394hSDS (od w\u0142\u0105czenia)":t.textContent="\u0394hSDS (vs poprzednia)"),r&&(n==="abs"?r.textContent="Tempo (cm/rok)":n==="delta_base"?r.textContent="\u0394Tempo (cm/rok) (od w\u0142\u0105czenia)":r.textContent="\u0394Tempo (cm/rok) (vs poprzednia)");const i=document.getElementById("ghTherapyHeaderDiff");i&&(n==="abs"?i.textContent="hSDS - mpSDS":n==="delta_base"?i.textContent="\u0394(hSDS - mpSDS) (od w\u0142\u0105czenia)":i.textContent="\u0394(hSDS - mpSDS) (vs poprzednia)"),document.querySelectorAll("#ghTherapyMetricsBody tr").forEach(a=>{const o=a.querySelector(".gh-metric-sds"),d=a.querySelector(".gh-metric-gv"),l=a.querySelector(".gh-metric-diff");if(o){let s=o.dataset[n]||"\u2014";if(n!=="abs"&&s!=="\u2014"&&!s.startsWith("\u0394")){const y=parseFloat(s);isNaN(y)||(s=`${y>0?"+":""}${s}`),s=`\u0394${s}`}o.textContent=s}if(d){let s=d.dataset[n]||"\u2014";if(n!=="abs"&&s!=="\u2014"&&!s.startsWith("\u0394")){const y=parseFloat(s);isNaN(y)||(s=`${y>0?"+":""}${s}`),s=`\u0394${s}`}d.textContent=s}if(l){let s=l.dataset[n]||"\u2014";if(n!=="abs"&&s!=="\u2014"&&!s.startsWith("\u0394")){const y=parseFloat(s);isNaN(y)||(s=`${y>0?"+":""}${s}`),s=`\u0394${s}`}l.textContent=s}})}function He(e){const Geb=x!=null;if(D(),Geb&&x==null){/* P-GH-EDYCJA-LISTA */try{F()}catch(c){p("Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1",c)}B("Nie zapisano zmian: edytowany punkt nie nale\u017Cy do bie\u017C\u0105cej listy punkt\u00F3w. Otw\u00F3rz edycj\u0119 ponownie.");return}/* P-GH-PUNKTY-API rata 3 (D5) */const Gpk=Gpa();if(!Gpk){Gpn();return}/* P-GH-PUNKTY-USZKODZONE */if(Gpg(Gpk))return;{const c=Gpk.sprawdzRodzaj(window.ghTherapyPoints,e,{pomin:x,wiekM:ghWiekNowegoPunktu(Gpk,x)});if(!c.ok){B(c.komunikat);return}}if(x){Gph(e,Gpk);return}let n,t,r,i,a,o,d,l;{try{typeof window.ghRecalcTherapy=="function"&&window.ghRecalcTherapy()}catch{}n=parseFloat((document.getElementById("age")||{}).value),t=parseFloat((document.getElementById("ageMonths")||{}).value)||0,r=parseFloat((document.getElementById("weight")||{}).value),i=parseFloat((document.getElementById("height")||{}).value);const u=(document.getElementById("advBoneAge")||{}).value;a=u!==""&&u!==void 0?parseFloat(u):null;
      // P-WIEK-KOSTNY-WIZYTA: punkt GH dostaje wyłącznie badanie tej wizyty.
      if (window.VildaBoneAge && typeof window.VildaBoneAge.currentYearsFor === "function" && typeof window.VildaBoneAge.capture === "function")
        a = window.VildaBoneAge.currentYearsFor({ boneAgeYears: a, boneAgeContext: window.VildaBoneAge.capture() }, Math.round(n * 12 + t));
      const c=document.getElementById("therDailyDose");if(o=c?parseFloat(c.value):NaN,!o||isNaN(o)||o<=0){const b=c?c.getAttribute("placeholder"):null;o=b?parseFloat(b):NaN}const f=document.getElementById("therDrug");d=f?f.value:null;const w=document.getElementById("therProg");l=w?w.value:null}let s=Gpk.jednostkaDawki(d);let y=null,g=null;const v="ng/mL";g=Gpk.dniIgf(y,g,s);{const c=Gpk.normalizujWiek(n,t);n=c.lata,t=c.miesiace}{const u=Gpk.sprawdzWartosci({lata:n,miesiace:t,masa:r,wzrost:i,dawka:o,preparat:d,program:l},"karta");if(!u.ok){B(u.komunikat);return}}{/* P-GH-NOWE-ID-MONITOR: id nowego punktu z VildaGhPunkty.noweId() (jeden licznik w ramce) */const u={id:Gpk.noweId(),type:e,ageYears:n,ageMonths:t,weight:r,height:i,boneAge:isFinite(a)?a:null,dose:o,doseUnit:s,drug:d,program:l,igf1:y,igf1Unit:v,igf1DaysSinceDose:g};if(!Gmcalc(u))try{const c=document.getElementById("therDailyDoseAbs");let f=null;c&&c.value!==""&&!isNaN(parseFloat(c.value))&&(f=parseFloat(c.value)),u.doseAbs=f!=null&&isFinite(f)?f:G(o,r,s)}catch{u.doseAbs=G(o,r,s)}window.ghTherapyPoints.push(u)}L(),F(),J("gh-point-saved")}function se(){const e=parseFloat((document.getElementById("age")||{}).value),n=parseFloat((document.getElementById("ageMonths")||{}).value),t=parseFloat((document.getElementById("height")||{}).value),r=parseFloat((document.getElementById("weight")||{}).value),a=!isNaN(e)||!isNaN(n)?Math.round((isNaN(e)?0:e)*12+(isNaN(n)?0:n)):null;return{ageMonths:typeof a=="number"&&isFinite(a)?a:null,height:!isNaN(t)&&isFinite(t)?t:null,weight:!isNaN(r)&&isFinite(r)?r:null}}function ce(e,n,t){return typeof e!="number"||!isFinite(e)||typeof n!="number"||!isFinite(n)?!1:Math.abs(e-n)<=(typeof t=="number"?t:.11)}function _e(e,n){const t=n&&typeof n=="object"?n:se();if(!e||t.ageMonths==null||t.height==null||t.weight==null||Math.round((e.ageYears||0)*12+(e.ageMonths||0))!==t.ageMonths)return!1;const i=e.height!=null&&isFinite(e.height)?Number(e.height):null,a=e.weight!=null&&isFinite(e.weight)?Number(e.weight):null;return i==null||a==null?!1:ce(i,t.height,.11)&&ce(a,t.weight,.11)}function ue(){try{const e=document.getElementById("advMeasurements");if(!e||typeof window.addAdvMeasurementRow!="function")return;if(e.querySelectorAll('.measure-row[data-gh-sync="true"]').forEach(a=>{try{a.remove()}catch(o){p("Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1",o)}}),Gpo().length===0){typeof window.updateRemoveButtons=="function"&&window.updateRemoveButtons(),typeof window.calculateGrowthAdvanced=="function"&&window.calculateGrowthAdvanced();return}const t=Gpo().sort((a,o)=>{const d=(a.ageYears||0)*12+(a.ageMonths||0),l=(o.ageYears||0)*12+(o.ageMonths||0);return d-l}),r=se(),i=new Set;e.querySelectorAll(".measure-row").forEach(function(a){const o=a.querySelector(".adv-age-years"),d=a.querySelector(".adv-age-months"),l=o?parseInt(o.value,10):NaN,s=d?parseInt(d.value,10):NaN;(isFinite(l)||isFinite(s))&&i.add(Math.round((isFinite(l)?l:0)*12+(isFinite(s)?s:0)))}),t.forEach(a=>{if(_e(a,r))return;const o=Math.round((a.ageYears||0)*12+(a.ageMonths||0));if(i.has(o))return;/* P-SPOZYCIE-PETLA (P4): wiersz punktu bez przeliczenia - ue() na koncu przelicza karte raz. Dotad kazdy punkt dawal pelne calculateGrowthAdvanced w panelu DocPro (tez w tle powloki). */i.add(o),window.addAdvMeasurementRow({skipInitialRecalc:!0});const d=e.querySelectorAll(".measure-row"),l=d[d.length-1];if(!l)return;l.setAttribute("data-gh-sync","true"),a.id!==void 0&&l.setAttribute("data-gh-id",String(a.id));const s=a.ageYears!=null&&!isNaN(a.ageYears)?a.ageYears:"",y=a.ageMonths!=null&&!isNaN(a.ageMonths)?a.ageMonths:"",g=(v,h)=>{const u=l.querySelector(v);u&&(u.value=h===""||h===null||Number.isNaN(h)?"":String(h))};g(".adv-age-years",s),g(".adv-age-months",y),g(".adv-height",a.height!=null&&!isNaN(a.height)?a.height:""),g(".adv-weight",a.weight!=null&&!isNaN(a.weight)?a.weight:""),"boneAge"in a&&g(".adv-bone-age",a.boneAge!=null&&!isNaN(a.boneAge)?a.boneAge:""),Me(l)}),typeof window.updateRemoveButtons=="function"&&window.updateRemoveButtons(),typeof window.calculateGrowthAdvanced=="function"&&window.calculateGrowthAdvanced()}catch(e){p("Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1",e)}}function Re(){const e=document.createElement("section");return e.id="ghTherapyMonitorCard",e.className="gh-monitor-embedded",e.style.display="none",fe(e,`
      <style>
        /* Layout karty Monitorowania: mobile bez rozje\u017Cd\u017Cania + wide wype\u0142nia kart\u0119. */
        /* KLUCZOWE: kolumna lekarza ma min-width:auto na elementach flex, przez co
           min-content szerokiej tabeli monitora (\u2248560px) rozpycha\u0142 ca\u0142\u0105 stron\u0119 na mobile.
           Pozwalamy tym kontenerom skurczy\u0107 si\u0119 poni\u017Cej tej szeroko\u015Bci \u2014 tabela przewija
           si\u0119 wtedy w swoim wrapperze, a strona nie wychodzi poza ekran. */
        #doctorSection, #doctorContainer, #modulesWrapper{ min-width:0; }
        /* #modulesWrapper to flex-row(wrap); pozosta\u0142e karty modu\u0142\xF3w maj\u0105 flex:0 0 100%
           (pe\u0142na szeroko\u015B\u0107 rz\u0119du), a monitor mia\u0142 flex:0 1 auto (szeroko\u015B\u0107 zawarto\u015Bci) \u2014
           przez co na szerokich ekranach by\u0142 w\u0119\u017Cszy ni\u017C karta GH/IGF. Ujednolicamy do
           pe\u0142nej szeroko\u015Bci rz\u0119du (flex-basis:100%), tak jak inne karty modu\u0142\xF3w. */
        #ghTherapyMonitorCard{ min-width:0; max-width:100%; box-sizing:border-box; overflow-x:hidden; flex:1 1 100%; }
        #ghTherapyMonitorCard *{ box-sizing:border-box; }
        /* P-GH-DAWKA-PODAWANA: linia przeliczenia pod polem dawki podawanej i dwie linie dawki w tabeli. */
        #ghTherapyMonitorCard .gh-dawka-info{ font-size:0.7rem; color:#5a7274; line-height:1.3; }
        #ghTherapyMonitorCard .gh-dawka-info--edycja{ max-width:14rem; }
        #ghTherapyMonitorCard .gh-dawka-info--uwaga{ color:#9a5a00; }
        #ghTherapyMonitorCard .gh-dawka-komorka{ white-space:pre-line; }
        /* P-GH-WZNOWIENIE czesc 2: wiersz „Kurs k — …” przed kazdym kursem od drugiego (tabela punktow i metryk). */
        #ghTherapyMonitorCard tr.gh-kurs-row > td{ font-weight:600; text-align:left; padding:0.45rem 0.6rem; background:#E1F5EE; color:#04342C; border-top:2px solid #0F6E56; }
        #ghTherapyMonitorCard table{ width:100%; border-collapse:collapse; }
        /* Wrappery tabel: poziome przewijanie WEWN\u0104TRZ karty (nie ca\u0142ej strony). */
        #ghTherapyMonitorCard .gh-monitor-tablewrap{ width:100%; max-width:100%; overflow-x:auto; -webkit-overflow-scrolling:touch; }
        #ghTherapyMonitorCard .gh-monitor-tablewrap > table{ min-width:560px; }
        #ghTherapyMonitorCard #ghTherapyMetricsSection .gh-monitor-tablewrap > table{ min-width:420px; }
        /* Pasek przycisk\xF3w: wype\u0142nia szeroko\u015B\u0107, zawija si\u0119 na w\u0105skich ekranach. */
        #ghTherapyMonitorCard #ghTherapyBtnBar > button{ flex:1 1 160px; }
        /* Formularze (edycja / wsteczny punkt): responsywna siatka zamiast sztywnych rem. */
        #ghTherapyMonitorCard .gh-edit-form{ display:grid; grid-template-columns:repeat(auto-fit, minmax(120px, 1fr)); gap:0.6rem; }
        #ghTherapyMonitorCard .gh-edit-form > div{ display:flex; flex-direction:column; min-width:0; }
        #ghTherapyMonitorCard .gh-edit-form input,
        #ghTherapyMonitorCard .gh-edit-form select{ width:100% !important; }
        /* Wsteczny punkt (Wersja 3): dwie kolumny \u2014 opis (selecty) | pomiary. Selecty
           dostaj\u0105 pe\u0142n\u0105 szeroko\u015B\u0107 lewej kolumny, wi\u0119c d\u0142ugie nazwy program\xF3w/preparat\xF3w
           mieszcz\u0105 si\u0119 w ca\u0142o\u015Bci; pomiary liczbowe zwarte po prawej. */
        #ghTherapyRetroContainer .gh-retro-cols{ display:grid; grid-template-columns:minmax(240px, 1fr) 1.5fr; gap:0.9rem; align-items:start; }
        #ghTherapyRetroContainer .gh-retro-desc{ display:flex; flex-direction:column; gap:0.6rem; min-width:0; }
        #ghTherapyRetroContainer .gh-retro-meas{ display:grid; grid-template-columns:repeat(3, minmax(0, 1fr)); gap:0.6rem; align-content:start; min-width:0; }
        #ghTherapyRetroContainer .gh-retro-cols .fld{ display:flex; flex-direction:column; min-width:0; }
        #ghTherapyRetroContainer .gh-retro-cols input,
        #ghTherapyRetroContainer .gh-retro-cols select{ width:100% !important; }
        @media (max-width:760px){
          #ghTherapyRetroContainer .gh-retro-cols{ grid-template-columns:1fr; }
          #ghTherapyRetroContainer .gh-retro-meas{ grid-template-columns:repeat(2, minmax(0, 1fr)); }
        }
        @media (max-width:560px){
          #ghTherapyMonitorCard table{ font-size:12px; }
          #ghTherapyMonitorCard th, #ghTherapyMonitorCard td{ padding:6px 8px; }
          #ghTherapyMonitorCard #ghTherapyBtnBar > button{ flex:1 1 calc(50% - 0.5rem); min-width:0; }
        }
      </style>
      <!-- Zak\u0142adki (2026-07-06): nag\u0142\xF3wek \u201EMonitorowanie leczenia hormonem wzrostu"
           usuni\u0119ty \u2014 jego rol\u0119 pe\u0142ni zak\u0142adka \u{1F4C8} Monitorowanie karty #ghIgfTherapyCard. -->
      <p style="font-size:0.85rem; margin-top:0.3rem;">Dodaj punkty zwi\u0105zane z leczeniem GH/IGF\u20111 \u2013 w\u0142\u0105czenie, kolejne kontrole oraz zako\u0144czenie. Dane zostan\u0105 zapisane lokalnie i do\u0142\u0105czone do pliku danych przy zapisie.</p>

      <!-- Kontener formularza edycji punktu terapii.  Jest ukrywany, gdy nie trwa edycja. -->
      <div id="ghTherapyEditContainer" style="display:none; margin:0.6rem 0; padding:0.6rem; border:1px solid var(--border, #ccc); border-radius:8px; background:var(--card, #f9f9f9);">
        <h3 style="margin-top:0; text-align:center; font-size:1rem;">Edycja punktu terapii</h3>
        <p style="font-size:0.75rem; margin:0.4rem 0 0.6rem 0; text-align:center; color:var(--textSecondary, #555);">Uaktualnij dane w poni\u017Cszych polach i zapisz je przyciskiem W\u0142\u0105czenie, Kontynuacja lub Zako\u0144czenie.</p>
        <div class="gh-edit-form">
          <div style="display:flex; flex-direction:column;">
            <label for="ghEditAge" style="font-size:0.75rem;">Wiek (lata)</label>
            <input id="ghEditAge" type="number" min="0" step="1" style="padding:0.3rem; border:1px solid var(--border,#ccc); border-radius:6px; width:5rem;" />
          </div>
          <div style="display:flex; flex-direction:column;">
            <label for="ghEditAgeMonths" style="font-size:0.75rem;">Miesi\u0105ce</label>
            <input id="ghEditAgeMonths" type="number" min="0" max="11" step="1" style="padding:0.3rem; border:1px solid var(--border,#ccc); border-radius:6px; width:5rem;" />
          </div>
          <div style="display:flex; flex-direction:column;">
            <label for="ghEditWeight" style="font-size:0.75rem;">Waga (kg)</label>
            <input id="ghEditWeight" type="number" min="0" step="0.01" oninput="window.ghEditDoseInfoUpdate && window.ghEditDoseInfoUpdate()" style="padding:0.3rem; border:1px solid var(--border,#ccc); border-radius:6px; width:6rem;" />
          </div>
          <div style="display:flex; flex-direction:column;">
            <label for="ghEditHeight" style="font-size:0.75rem;">Wzrost (cm)</label>
            <input id="ghEditHeight" type="number" min="0" step="0.01" style="padding:0.3rem; border:1px solid var(--border,#ccc); border-radius:6px; width:6rem;" />
          </div>
          <div style="display:flex; flex-direction:column;">
            <label for="ghEditBoneAge" style="font-size:0.75rem;">Wiek kostny</label>
            <input id="ghEditBoneAge" type="number" min="0" step="0.01" style="padding:0.3rem; border:1px solid var(--border,#ccc); border-radius:6px; width:6rem;" />
          </div>
          <div style="display:flex; flex-direction:column;">
            <label id="ghEditDoseLabel" for="ghEditDose" style="font-size:0.75rem;">Dawka podawana (mg/dob\u0119)</label>
            <input id="ghEditDose" type="number" min="0" step="0.001" oninput="window.ghEditDoseInfoUpdate && window.ghEditDoseInfoUpdate()" style="padding:0.3rem; border:1px solid var(--border,#ccc); border-radius:6px; width:7rem;" />
            <small id="ghEditDoseInfo" class="gh-dawka-info gh-dawka-info--edycja"></small>
          </div>
          <div style="display:flex; flex-direction:column;">
            <label for="ghEditDrug" style="font-size:0.75rem;">Preparat</label>
            <select id="ghEditDrug" onchange="window.ghEditDoseLabelUpdate && window.ghEditDoseLabelUpdate()" style="padding:0.3rem; border:1px solid var(--border,#ccc); border-radius:6px; width:10rem;"></select>
          </div>
          <div style="display:flex; flex-direction:column;">
            <label for="ghEditIgf1" style="font-size:0.75rem;">IGF\u20111 (ng/mL)</label>
            <input id="ghEditIgf1" type="number" min="0" step="0.1" placeholder="opc." style="padding:0.3rem; border:1px solid var(--border,#ccc); border-radius:6px; width:7rem;" />
          </div>
          <div style="display:flex; flex-direction:column;">
            <label for="ghEditIgfDays" style="font-size:0.75rem;">Dni od dawki</label>
            <input id="ghEditIgfDays" type="number" min="0" step="1" placeholder="opc." style="padding:0.3rem; border:1px solid var(--border,#ccc); border-radius:6px; width:6rem;" />
          </div>
        </div>
      </div>
      <div id="ghTherapyBtnBar" style="display:flex; gap:0.5rem; flex-wrap:wrap; margin-top:0.6rem; margin-bottom:0.6rem;">
        <!-- U\u017Cywamy atrybutu onclick, aby wywo\u0142a\u0107 funkcj\u0119 globaln\u0105. To obej\u015Bcie pozwala
             dzia\u0142a\u0107 tak\u017Ce wtedy, gdy dynamiczne modyfikacje strony przerywaj\u0105
             zdarzenia rejestrowane w init(). -->
        <button type="button" id="btnGhStart" class="igf-btn" onclick="window.ghAddTherapyPoint && window.ghAddTherapyPoint('start')">W\u0142\u0105czenie leczenia</button>
        <button type="button" id="btnGhContinue" class="igf-btn" onclick="window.ghAddTherapyPoint && window.ghAddTherapyPoint('continue')">Kontynuacja leczenia</button>
        <button type="button" id="btnGhEnd" class="igf-btn" onclick="window.ghAddTherapyPoint && window.ghAddTherapyPoint('end')">Zako\u0144czenie leczenia</button>
        <button type="button" id="btnGhRetro" class="igf-btn" onclick="window.ghOpenRetroForm && window.ghOpenRetroForm()">Wsteczny punkt</button>
      </div>
      <!-- Wariant \u03B1: mi\u0119kkie przypomnienie o braku punktu w\u0142\u0105czenia. Nie blokuje. -->
      <div id="ghTherapyStartHint" style="display:none; margin:0 0 0.6rem 0; padding:9px 11px; border:1px solid #EF9F27; border-radius:8px; background:#FAEEDA; color:#633806; font-size:0.8rem; line-height:1.45;">Brak punktu w\u0142\u0105czenia leczenia. Dodaj go (tak\u017Ce wstecznie), aby trend i zmiany liczy\u0142y si\u0119 od startu. Punkty mo\u017Cna dodawa\u0107 w dowolnej kolejno\u015Bci.</div>
      <!-- Wariant \u03B2: formularz wstecznego punktu historycznego. W\u0142asne pomiary z przesz\u0142o\u015Bci,
           preparat i program podstawione z bie\u017C\u0105cej karty Leczenia (edytowalne). -->
      <div id="ghTherapyRetroContainer" style="display:none; margin:0.6rem 0; padding:0.6rem; border:1px solid var(--border, #ccc); border-radius:8px; background:var(--card, #f9f9f9);">
        <h3 style="margin-top:0; text-align:center; font-size:1rem;">Dodaj wsteczny punkt historyczny</h3>
        <p style="font-size:0.75rem; margin:0.4rem 0 0.6rem 0; text-align:center; color:var(--textSecondary, #555);">Pomiary z przesz\u0142o\u015Bci wpisujesz r\u0119cznie. Punkt trafia na o\u015B i do trendu.</p>
        <!-- Wersja 3: dwie kolumny \u2014 po lewej selecty (pe\u0142na szeroko\u015B\u0107 na d\u0142ugie nazwy),
             po prawej zwarta siatka pomiar\xF3w liczbowych. -->
        <div class="gh-retro-cols">
          <div class="gh-retro-desc">
            <div class="fld">
              <label for="ghRetroType" style="font-size:0.75rem;">Rodzaj wizyty</label>
              <select id="ghRetroType" style="padding:0.3rem; border:1px solid var(--border,#ccc); border-radius:6px;">
                <option value="start">W\u0142\u0105czenie leczenia</option>
                <option value="continue">Kontynuacja</option>
                <option value="end">Zako\u0144czenie</option>
              </select>
            </div>
            <div class="fld">
              <label for="ghRetroProg" style="font-size:0.75rem;">Program</label>
              <select id="ghRetroProg" style="padding:0.3rem; border:1px solid var(--border,#ccc); border-radius:6px;" onchange="window.ghRetroProgramChanged && window.ghRetroProgramChanged()"></select>
            </div>
            <div class="fld">
              <label for="ghRetroDrug" style="font-size:0.75rem;">Preparat</label>
              <select id="ghRetroDrug" style="padding:0.3rem; border:1px solid var(--border,#ccc); border-radius:6px;" onchange="window.ghRetroDoseLabelUpdate && window.ghRetroDoseLabelUpdate()"></select>
            </div>
          </div>
          <div class="gh-retro-meas">
            <div class="fld">
              <label for="ghRetroAge" style="font-size:0.75rem;">Wiek (lata)</label>
              <input id="ghRetroAge" type="number" min="0" step="1" style="padding:0.3rem; border:1px solid var(--border,#ccc); border-radius:6px;" />
            </div>
            <div class="fld">
              <label for="ghRetroAgeMonths" style="font-size:0.75rem;">Miesi\u0105ce</label>
              <input id="ghRetroAgeMonths" type="number" min="0" max="11" step="1" style="padding:0.3rem; border:1px solid var(--border,#ccc); border-radius:6px;" />
            </div>
            <div class="fld">
              <label for="ghRetroWeight" style="font-size:0.75rem;">Waga (kg)</label>
              <input id="ghRetroWeight" type="number" min="0" step="0.01" oninput="window.ghRetroDoseInfoUpdate && window.ghRetroDoseInfoUpdate()" style="padding:0.3rem; border:1px solid var(--border,#ccc); border-radius:6px;" />
            </div>
            <div class="fld">
              <label for="ghRetroHeight" style="font-size:0.75rem;">Wzrost (cm)</label>
              <input id="ghRetroHeight" type="number" min="0" step="0.01" style="padding:0.3rem; border:1px solid var(--border,#ccc); border-radius:6px;" />
            </div>
            <div class="fld">
              <label for="ghRetroBoneAge" style="font-size:0.75rem;">Wiek kostny (opc.)</label>
              <input id="ghRetroBoneAge" type="number" min="0" step="0.01" style="padding:0.3rem; border:1px solid var(--border,#ccc); border-radius:6px;" />
            </div>
            <div class="fld">
              <label id="ghRetroDoseLabel" for="ghRetroDose" style="font-size:0.75rem;">Dawka podawana (mg/dob\u0119)</label>
              <input id="ghRetroDose" type="number" min="0" step="0.01" placeholder="np. 0,9" oninput="window.ghRetroDoseInfoUpdate && window.ghRetroDoseInfoUpdate()" style="padding:0.3rem; border:1px solid var(--border,#ccc); border-radius:6px;" />
              <small id="ghRetroDoseInfo" class="gh-dawka-info"></small>
            </div>
            <div class="fld">
              <label for="ghRetroIgf1" style="font-size:0.75rem;">IGF\u20111 (ng/mL)</label>
              <input id="ghRetroIgf1" type="number" min="0" step="0.1" placeholder="opc." style="padding:0.3rem; border:1px solid var(--border,#ccc); border-radius:6px;" />
            </div>
            <div class="fld">
              <label for="ghRetroIgfDays" style="font-size:0.75rem;">Dni od dawki</label>
              <input id="ghRetroIgfDays" type="number" min="0" step="1" placeholder="opc." style="padding:0.3rem; border:1px solid var(--border,#ccc); border-radius:6px;" />
            </div>
          </div>
        </div>
        <div style="display:flex; gap:0.5rem; justify-content:center; flex-wrap:wrap; margin-top:0.7rem;">
          <button type="button" id="btnGhRetroCancel" class="igf-btn" style="min-width:120px;" onclick="window.ghCancelRetroForm && window.ghCancelRetroForm()">Anuluj</button>
          <button type="button" id="btnGhRetroAdd" class="igf-btn" style="min-width:140px;" onclick="window.ghAddRetroPoint && window.ghAddRetroPoint()">Dodaj punkt</button>
        </div>
      </div>
      <div class="gh-monitor-tablewrap">
        <table>
          <thead>
            <tr>
              <th><span style="display:block;white-space:normal;">Rodzaj<br/>wizyty</span></th>
              <th>Wiek</th>
              <th>Waga (kg)</th>
              <th>Wzrost (cm)</th>
              <th>Wiek kostny (lata)</th>
              <th>Preparat</th>
              <th>Dawka</th>
              <th><span style="display:block;white-space:normal;">IGF\u20111<br/>(dzie\u0144)</span></th>
              <th>Usu\u0144</th>
            </tr>
          </thead>
          <tbody id="ghTherapyTbody"></tbody>
        </table>
      </div>
      <!-- Sekcja wynik\xF3w monitorowania (hSDS i tempo wzrastania) -->
      <!-- R5 (ETAP 3): odpowied\u017A na leczenie wg preparatu (widoczna gdy by\u0142a zmiana preparatu). -->
      <div id="ghTherapySegmentsSection" style="margin-top:1rem; display:none;"></div>
      <div id="ghTherapyMetricsSection" style="margin-top:1rem;">
        <!-- Opis tryb\xF3w widoku: wyja\u015Bnia, co oznaczaj\u0105 poszczeg\xF3lne opcje poni\u017Cej. -->
        <p class="gh-therapy-view-desc" style="font-size:0.85rem; margin:0.4rem 0 0.6rem 0;">
          Wybierz spos\xF3b prezentacji danych: \u201EWarto\u015Bci bezwzgl\u0119dne\u201D pokazuj\u0105 hSDS oraz tempo wzrastania w cm/rok,
          \u201EZmiana od w\u0142\u0105czenia\u201D prezentuje r\xF3\u017Cnice wzgl\u0119dem pierwszej wizyty,
          a \u201EZmiana vs poprzednia wizyta\u201D \u2013 r\xF3\u017Cnice mi\u0119dzy kolejnymi pomiarami.
        </p>
        <div class="view-mode" style="display:flex; gap:.6rem; align-items:center; margin:0.4rem 0 0.6rem 0;">
          <select id="ghTherapyViewMode" style="padding:6px 10px; border-radius:10px;">
            <option value="abs">Warto\u015Bci bezwzgl\u0119dne (hSDS, tempo)</option>
            <option value="delta_base">Zmiana od w\u0142\u0105czenia (\u0394 od pierwszego pomiaru)</option>
            <option value="delta_prev">Zmiana vs poprzednia wizyta (\u0394 mi\u0119dzy wizytami)</option>
          </select>
        </div>
        <div class="gh-monitor-tablewrap">
          <table>
            <thead>
              <tr>
                <th>Wiek</th>
                <th id="ghTherapyHeaderSDS">hSDS</th>
                <th id="ghTherapyHeaderGV">Tempo (cm/rok)</th>
                <th id="ghTherapyHeaderDiff">hSDS - mpSDS</th>
              </tr>
            </thead>
            <tbody id="ghTherapyMetricsBody"></tbody>
          </table>
        </div>
      </div>
    `,"gh-monitor:div"),e}function je(e){const n=document.getElementById("ghTabMonPanel");if(n){n.appendChild(e),e.style.display="";return}const t=document.getElementById("ghIgfTherapyCard");if(t&&t.parentNode){t.parentNode.insertBefore(e,t.nextSibling);return}const r=document.getElementById("doctorBottom");r?r.appendChild(e):document.body.appendChild(e)}function ge(){const e=document.getElementById("ghTherapyMonitorCard");if(!e)return!1;const n=document.getElementById("ghTabMonPanel");if(n){if(e.parentNode!==n)try{n.appendChild(e)}catch(r){return p("Nie uda\u0142o si\u0119 umie\u015Bci\u0107 karty monitora GH w panelu zak\u0142adki",r),!1}return e.style.display="",!0}const t=document.getElementById("ghIgfTherapyCard");if(!t||!t.parentNode)return!1;if(e.previousSibling===t)return!0;try{return t.parentNode.insertBefore(e,t.nextSibling),!0}catch(r){p("Nie uda\u0142o si\u0119 umie\u015Bci\u0107 karty monitora GH pod kart\u0105 terapii",r)}return!1}function Qe(){try{if(document.getElementById("ghTabMonPanel"))return;const e=document.getElementById("ghIgfTherapyCard"),n=document.getElementById("ghTherapyMonitorCard");if(!e||!n||e.querySelector("#toggleGhMonitor"))return;const t=document.createElement("div");t.id="ghMonitorBtnWrapper",t.style.width="100%",t.style.display="flex",t.style.justifyContent="center",t.style.margin="1rem 0";const r=document.createElement("button");r.type="button",r.id="toggleGhMonitor",r.classList.add("igf-btn"),r.classList.add("btn-icon"),r.classList.add("btn-accent"),r.textContent="Monitorowanie leczenia hormonem wzrostu",r.addEventListener("click",function(){if(n.style.display==="none"){n.style.display="",r.classList.add("active-toggle");try{typeof window.refreshGHTherapyMonitor=="function"&&window.refreshGHTherapyMonitor()}catch{}}else n.style.display="none",r.classList.remove("active-toggle")}),t.appendChild(r),e.appendChild(t)}catch(e){p("Nie uda\u0142o si\u0119 wstawi\u0107 przycisku monitora GH",e)}}let W=null,he=!1,A=null;function Le(){try{const e=["modulesWrapper","doctorBottom","advancedGrowthSection"];for(const n of e){const t=document.getElementById(n);if(t)return A=n,t}if(document.body)return A="document.body",document.body}catch(e){p("Nie uda\u0142o si\u0119 wybra\u0107 zakresu obserwatora DOM monitora GH/IGF-1",e,{step:"8O-11c",context:"gh-therapy-monitor-dom-observer-root"})}return A=null,null}function ye(e){const n=W;if(!n)return!1;W=null;try{return typeof n.disconnect=="function"&&n.disconnect(),!0}catch(t){p("Nie uda\u0142o si\u0119 od\u0142\u0105czy\u0107 obserwatora DOM monitora GH/IGF-1",t,{step:"8O-11c",context:e||"gh-therapy-monitor-dom-observer-disconnect"})}return!1}function Oe(){try{if(he)return!0;if(typeof window>"u"||typeof window.addEventListener!="function")return!1;const e=function(){ye("gh-therapy-monitor-dom-observer-page-lifecycle")};return window.addEventListener("pagehide",e,{once:!0}),window.addEventListener("beforeunload",e,{once:!0}),he=!0,!0}catch(e){p("Nie uda\u0142o si\u0119 podpi\u0105\u0107 lifecycle cleanup obserwatora DOM monitora GH/IGF-1",e,{step:"8O-11c",context:"gh-therapy-monitor-dom-observer-lifecycle-bind"})}return!1}function We(e){try{return setTimeout(function(){ge()&&ye(e||"gh-therapy-monitor-dom-observer-target-positioned")},0),!0}catch(n){p("Nie uda\u0142o si\u0119 zaplanowa\u0107 przeniesienia karty monitora GH/IGF-1",n,{step:"8O-11c",context:e||"gh-therapy-monitor-dom-observer-reposition"})}return!1}function Ze(){try{if(W)return!0;if(typeof MutationObserver>"u"||document.getElementById("ghIgfTherapyCard"))return!1;const e=Le();if(!e)return!1;const n=new MutationObserver(t=>{for(const r of t)if(r.addedNodes){for(const i of r.addedNodes)if(i&&i.nodeType===1&&(i.id==="ghIgfTherapyCard"||i.querySelector&&i.querySelector("#ghIgfTherapyCard"))){We("gh-therapy-monitor-dom-observer-card-detected");return}}});return n.observe(e,{childList:!0,subtree:!0}),W=n,A=e.id||(e===document.body?"document.body":A||"unknown"),Oe(),!0}catch(e){p("Nie uda\u0142o si\u0119 uruchomi\u0107 obserwatora DOM monitora GH",e,{step:"8O-11c",rootId:A||null})}return!1}function Ve(){const e=document.getElementById("ghTherapyEditContainer");if(!!!(x&&e&&e.style.display!=="none"))return null;/* P-GH-EDYCJA-LISTA */if(!Gea())return null;const t=r=>{const i=document.getElementById(r);return i?typeof i.value=="string"?i.value:String(i.value==null?"":i.value):""};return{currentEditingId:String(x),fields:{age:t("ghEditAge"),ageMonths:t("ghEditAgeMonths"),weight:t("ghEditWeight"),height:t("ghEditHeight"),boneAge:t("ghEditBoneAge"),dose:t("ghEditDose"),drug:t("ghEditDrug")}}}function Ue(e){if(!e||typeof e!="object"||!e.currentEditingId||typeof O!="function")return!1;O(e.currentEditingId);/* P-GH-EDYCJA-LISTA */if(x==null||String(x)!==String(e.currentEditingId))return!0;try{const r=document.getElementById("ghEditOverlay");r&&r.parentNode&&r.parentNode.removeChild(r)}catch(r){p("Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1",r)}const n=e.fields&&typeof e.fields=="object"?e.fields:{},t=(r,i)=>{if(i==null||i==="")return;const a=document.getElementById(r);if(a){a.value=String(i);try{a.dispatchEvent(new Event("input",{bubbles:!0}))}catch(o){p("Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1",o)}try{a.dispatchEvent(new Event("change",{bubbles:!0}))}catch(o){p("Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1",o)}}};return t("ghEditAge",n.age),t("ghEditAgeMonths",n.ageMonths),t("ghEditWeight",n.weight),t("ghEditHeight",n.height),t("ghEditBoneAge",n.boneAge),t("ghEditDose",n.dose),t("ghEditDrug",n.drug),!0}function Q(e){const n=e&&typeof e=="object"?e:{};try{x=null}catch(t){p("Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1",t)}try{q()}catch(t){p("Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1",t)}try{const t=document.getElementById("ghEditOverlay");t&&t.parentNode&&t.parentNode.removeChild(t)}catch(t){p("Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1",t)}try{const t=document.getElementById("ghDeleteOverlay");t&&t.parentNode&&t.parentNode.removeChild(t)}catch(t){p("Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1",t)}try{window.ghTherapyPoints=[]}catch(t){p("Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1",t)}try{ze()}catch(t){p("Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1",t)}try{usunDawnaBazeGh("resetGhMonitorPersistState")}catch(t){p("Nie uda\u0142o si\u0119 uruchomi\u0107 czyszczenia IndexedDB terapii GH",t)}try{Y({type:"clear"},"resetGhMonitorPersistState:clear")}catch(t){p("Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1",t)}try{F()}catch(t){p("Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1",t)}if(n.hideCard)try{if(typeof window.ghActivateTab=="function")window.ghActivateTab("rec");else if(!document.getElementById("ghTabMonPanel")){const t=document.getElementById("ghTherapyMonitorCard");t&&(t.style.display="none")}}catch(t){p("Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1",t)}return!0}function Ye(){Q({hideCard:!0})}function $e(e){const n=e&&e.detail&&typeof e.detail=="object"?e.detail:{},t=String(n.scope||"all").toLowerCase();(t==="all"||t==="*"||t==="gh")&&Q({hideCard:!0})}try{typeof window<"u"&&(window.vildaGhTherapyMonitorPersistApi={captureState:Ve,restoreState:Ue,resetState:Q},!window.__vildaGhMonitorUserStateClearedBound&&typeof window.addEventListener=="function"&&(window.__vildaGhMonitorUserStateClearedBound=!0,window.addEventListener("vilda:user-state-cleared",Ye),window.addEventListener("vilda:module-state-cleared",$e)))}catch(e){p("Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1",e)}function pe(e){try{try{var n=document.getElementById("ghIgfTherapyCard");if(n&&n.style.display==="none"){var t=document.getElementById("toggleIgfTests");t&&t.click()}typeof window.ghActivateTab=="function"&&window.ghActivateTab("mon")}catch{}var r=document.getElementById("ghTherapyMonitorCard");r&&r.style.display==="none"&&!document.getElementById("ghTabMonPanel")&&(r.style.display="");try{F()}catch{}var i=String(e).replace(/["\\]/g,""),a=document.querySelector('[data-id="'+i+'"]'),o=a?a.closest&&a.closest("tr")||a.parentElement:null;if(o=o||a,o&&o.scrollIntoView){o.scrollIntoView({behavior:"smooth",block:"center"});var d=o.style.background;return o.style.transition="background 0.3s",o.style.background="rgba(0,131,141,0.16)",setTimeout(function(){try{o.style.background=d}catch{}},2600),!0}}catch{}return!1}// A GH navigation intent waits for the FIRST restore, before any guard decision.
// The exact storage string is claimed once; later triggers cannot replay it.
var ghJumpPendingClaim=null,ghJumpAttemptLease=null,ghJumpIntentSerial=0;
function ghJumpRaw(){try{return window.sessionStorage.getItem("vilda:gh-jump")}catch(_){return null}}
function ghJumpSourcePatient(){
  try{const storage=window.sessionStorage;if(!storage||typeof storage.getItem!=="function")return null;
    return {id:storage.getItem("vildaCurrentPatientId")||null};
  }catch(_){return null}
}
function ghJumpConsume(claim){
  try{if(claim.transportLease&&claim.transportLease.consumeExact()){claim.consumed=true;return true}}
  catch(_){}return false;
}
function ghJumpCleanup(claim){
  if(claim.expiry!==null){try{window.clearTimeout(claim.expiry)}catch(_){}claim.expiry=null}
  claim.cleanup.splice(0).forEach(function(fn){try{fn()}catch(_){}});
}
function ghJumpFinish(claim){
  claim.ownImport=null;
  claim.finished=true;ghJumpCleanup(claim);
  if(ghJumpPendingClaim===claim)ghJumpPendingClaim=null;
  if(ghJumpAttemptLease===claim)ghJumpAttemptLease=null;
}
function ghJumpCancel(claim){
  if(claim.finished)return;claim.cancelled=true;
  try{
    if(claim.transportLease)claim.transportLease.discardExact();
    else if(ghJumpRaw()===claim.raw)window.sessionStorage.removeItem("vilda:gh-jump");
  }catch(_){}
  claim.abort.splice(0).forEach(function(fn){try{fn(false)}catch(_){}});
  ghJumpFinish(claim);
}
function ghJumpOwnerCurrent(claim,afterGuard){
  try{
    if(claim.finished||claim.cancelled||claim.serial!==ghJumpIntentSerial||window.document!==claim.document)return false;
    if(window.VildaVault!==claim.vault||!claim.vault.isUnlocked()||claim.vault.getCurrentUser().userId!==claim.userId)return false;
    claim.vault.assertSyncOperationSession(claim.ticket);
    if(!afterGuard){const source=ghJumpSourcePatient();if(!source||source.id!==claim.sourcePatientId)return false}
    if(claim.frame){
      if(window.frameElement!==claim.frame||claim.frame.hidden||claim.host.document!==claim.hostDocument)return false;
      if(String(claim.host.location.hash)!==claim.hash||(claim.host.history.state||{}).shellNavId!==claim.navId)return false;
    }else if(String(window.location.href)!==claim.href||claim.document.hidden===true)return false;
    return true;
  }catch(_){return false}
}
function ghJumpCurrent(claim,afterGuard){
  const raw=ghJumpRaw();
  return (claim.consumed?raw===null:raw===claim.raw)&&ghJumpOwnerCurrent(claim,afterGuard)&&(!claim.transportLease||claim.transportLease.current());
}
// One native apply queues its JSON notification after synchronous publication.
// Its opaque accepted-load authority, not the landing phase, owns this exception.
function ghJumpImportProviderCurrent(context,provider){
  try{return provider.holders.every(function(holder){return holder.root.document===holder.document
    &&holder.root.VildaDataImportExport===context.api&&holder.root.VildaPanelPacjent===provider.panel})
    &&provider.panel.isAcceptedLoadAuthorityApplied===provider.applied}catch(_){return false}
}
function ghJumpCaptureOwnImport(claim,api,token){
  try{
    if(!ghJumpObesity(claim.intent)||!token||window.VildaDataImportExport!==api
      ||typeof api.getApplyLoadedDataSequence!=="function"||typeof api.runAcceptedPatientLoad!=="function")return null;
    const providers=[],roots=[window];
    try{if(window.parent&&window.parent!==window)roots.push(window.parent)}catch(_){}
    roots.forEach(function(root){try{
      if(root.VildaDataImportExport!==api)return;
      const panel=root.VildaPanelPacjent,applied=panel&&panel.isAcceptedLoadAuthorityApplied;
      if(!panel||typeof applied!=="function")return;
      let provider=providers.find(function(value){return value.panel===panel&&value.applied===applied});
      if(!provider){provider={panel:panel,applied:applied,holders:[]};providers.push(provider)}
      provider.holders.push(Object.freeze({root:root,document:root.document}));
    }catch(_){}});
    if(!providers.length)return null;
    return {claim:claim,api:api,getSequence:api.getApplyLoadedDataSequence,run:api.runAcceptedPatientLoad,
      token:token,providers:providers,authority:null,sequence:null,published:false};
  }catch(_){return null}
}
function ghJumpRecordOwnImport(context,detail){
  try{
    if(context.published||!detail||!detail.acceptedLoadAuthority
      ||window.VildaDataImportExport!==context.api||context.api.getApplyLoadedDataSequence!==context.getSequence
      ||context.api.runAcceptedPatientLoad!==context.run)return;
    const sequence=context.getSequence.call(context.api);
    if(!Number.isSafeInteger(sequence)||sequence<=0)return;
    context.authority=detail.acceptedLoadAuthority;context.sequence=sequence;context.published=true;
  }catch(_){}
}
function ghJumpArmOwnImport(claim,context,token){
  try{
    if(!context||context.claim!==claim||context.token!==token||!context.published
      ||window.VildaDataImportExport!==context.api||context.api.getApplyLoadedDataSequence!==context.getSequence
      ||context.api.runAcceptedPatientLoad!==context.run||context.getSequence.call(context.api)!==context.sequence
      ||!ghJumpCurrent(claim,true)||window._vildaCurrentPatientId!==claim.intent.patientId
      ||window.sessionStorage.getItem("vildaCurrentPatientId")!==claim.intent.patientId)return false;
    const matches=context.providers.filter(function(provider){return ghJumpImportProviderCurrent(context,provider)
      &&provider.applied.call(provider.panel,context.authority)===true});
    if(matches.length!==1)return false;
    claim.ownImport={context:context,provider:matches[0]};return true;
  }catch(_){return false}
}
function ghJumpConsumeOwnImport(claim,event){
  const own=claim.ownImport;
  try{
    if(!own||claim.phase!=="landing"||!event||event.target!==claim.document||event.currentTarget!==claim.document)return false;
    const detail=event.detail,source=detail&&Object.getOwnPropertyDescriptor(detail,"source"),sequence=detail&&Object.getOwnPropertyDescriptor(detail,"applySequence");
    if(!source||source.value!=="json-import"||!sequence||!Number.isSafeInteger(sequence.value)
      ||sequence.value!==own.context.sequence)return false;
    const context=own.context;
    if(context.claim!==claim||window.VildaDataImportExport!==context.api
      ||context.api.getApplyLoadedDataSequence!==context.getSequence||context.api.runAcceptedPatientLoad!==context.run
      ||context.getSequence.call(context.api)!==context.sequence||!ghJumpImportProviderCurrent(context,own.provider)
      ||own.provider.applied.call(own.provider.panel,context.authority)!==true||!ghJumpLandingCurrent(claim)
      ||claim.ownImport!==own)return false;
    claim.ownImport=null;return true;
  }catch(_){return false}
}
function ghJumpCapture(raw,intent){
  try{
    const source=ghJumpSourcePatient(),vault=window.VildaVault;
    if(!source||!vault||typeof vault.isUnlocked!=="function"||!vault.isUnlocked()||typeof vault.getCurrentUser!=="function"||typeof vault.captureSyncOperationSession!=="function"||typeof vault.assertSyncOperationSession!=="function")return null;
    const user=vault.getCurrentUser();if(!user||!user.userId)return null;
    const frame=window.frameElement||null,host=frame?window.parent:window,doc=window.document;
    if(frame&&(frame.hidden||String(host.location.hash)!=="#/docpro"))return null;
    if(!frame&&doc.hidden===true)return null;
    const claim={raw:raw,intent:intent,serial:++ghJumpIntentSerial,vault:vault,userId:user.userId,ticket:vault.captureSyncOperationSession(),
      sourcePatientId:source.id,document:doc,frame:frame,host:host,hostDocument:host.document,
      hash:String(host.location.hash),navId:(host.history.state||{}).shellNavId,href:String(window.location.href),
      consumed:false,cancelled:false,finished:false,phase:"waiting",ownImport:null,cleanup:[],abort:[],expiry:null};
    function listen(target,type,fn){if(target&&typeof target.addEventListener==="function"){target.addEventListener(type,fn);claim.cleanup.push(function(){target.removeEventListener(type,fn)})}}
    const cancel=function(){ghJumpCancel(claim)};
    listen(window,"pagehide",cancel);listen(window,"vilda:user-state-cleared",cancel);
    listen(doc,"visibilitychange",function(){if(doc.hidden===true)cancel()});
    listen(host,"hashchange",cancel);listen(host,"popstate",cancel);
    listen(doc,"vilda:patient-loaded",function(){if(claim.phase!=="attempt")cancel()});
    listen(doc,"vilda:json-imported",function(event){if(claim.phase!=="attempt"&&!ghJumpConsumeOwnImport(claim,event))cancel()});
    if(frame&&typeof window.MutationObserver==="function"){
      const observer=new window.MutationObserver(cancel);observer.observe(frame,{attributes:true,attributeFilter:["hidden","src"]});claim.cleanup.push(function(){observer.disconnect()});
    }
    if(intent&&typeof intent.ts==="number")claim.expiry=window.setTimeout(cancel,Math.max(0,Math.min(60000,60000-(Date.now()-intent.ts))));
    return claim;
  }catch(_){return null}
}
function ghJumpOpenGuard(){try{return document.querySelector(".vug-backdrop")}catch(_){return null}}
function ghJumpWaitForGuard(claim){
  const modal=ghJumpOpenGuard();if(!modal)return Promise.resolve(true);
  if(typeof window.MutationObserver!=="function"||!modal.parentNode)return Promise.resolve(false);
  return new Promise(function(resolve){
    let done=false;const parent=modal.parentNode;
    const finish=function(result){if(done)return;done=true;observer.disconnect();const i=claim.abort.indexOf(finish);if(i>=0)claim.abort.splice(i,1);resolve(result)};
    const observer=new window.MutationObserver(function(){if(!modal.isConnected||modal.parentNode!==parent)finish(true)});
    claim.abort.push(finish);observer.observe(parent,{childList:true});
    if(!modal.isConnected||modal.parentNode!==parent)finish(true);
  });
}
function ghJumpWatchAttempt(claim){
  if(claim.phase==="landing")return;
  const modal=ghJumpOpenGuard();if(!modal){ghJumpFinish(claim);return}
  if(typeof window.MutationObserver!=="function"||!modal.parentNode)return;
  const parent=modal.parentNode,observer=new window.MutationObserver(function(){if((!modal.isConnected||modal.parentNode!==parent)&&claim.phase!=="landing")ghJumpFinish(claim)});
  observer.observe(parent,{childList:true});claim.cleanup.push(function(){observer.disconnect()});
}
/* P-OTYLOSC-SKOK (2026-11-19, etap 2 projektu „Leczenie otyłości — wpisy poza wizytą”): ten sam wpis vilda:gh-jump
   niesie skok z Karty pacjenta do monitora leczenia otyłości — {patientId, obesity:{tryb, entryId}, ts}, bez danych klinicznych
   zamiast ghPointId (vilda_cykle_leczenia.js, celSkoku). Wczytanie pacjenta, strażnik niezapisanych zmian i ramki
   powłoki — bez zmian, jak dla punktu GH. Różnice: na miejscu działa monitor otyłości (window.obesityTherapyMonitorSkok
   w obesity_therapy_monitor.js), a tryb „wlaczenie” (nowy cykl) nie wycisza okna „Nowy pomiar / Odtwórz zapis” —
   nowy cykl zwykle zaczyna się na nowej wizycie. „edytuj” i „ponownie” wczytują jak „Odtwórz zapis”, bez pytania. */
function ghJumpObesity(n){const o=n&&n.obesity;return !!(o&&typeof o==="object"&&(o.tryb==="edytuj"||o.tryb==="ponownie"||o.tryb==="wlaczenie"))}
function ghJumpAsksLoadChoice(n){return ghJumpObesity(n)&&n.obesity.tryb==="wlaczenie"}
/* Na tej samej stronie DocPro (Karta pacjenta otwarta nad DocPro) skok nie ma zdarzenia, które by go uruchomiło:
   ani ładowania, ani zdarzenia storage (ten sam dokument), a hash cofa zamknięcie Karty (history.back). Karta woła
   to po zamknięciu i ustaleniu historii. */
window.vildaGhJumpConsumeSoon=function(){try{setTimeout(N,700)}catch(_){}};
function ghJumpLand(n){
  pe(n.ghPointId);
}
function ghJumpLandingCurrent(claim){
  try{return claim.phase==="landing"&&claim.document.hidden!==true&&ghJumpCurrent(claim,true)&&ghJumpObesity(claim.intent)
    &&window._vildaCurrentPatientId===claim.intent.patientId
    &&window.sessionStorage.getItem("vildaCurrentPatientId")===claim.intent.patientId}catch(_){return false}
}
function ghJumpLandOwned(claim,loaded){
  if(!ghJumpCurrent(claim,true)||!ghJumpObesity(claim.intent))return false;
  const monitor=window.obesityTherapyMonitorSkok;
  if(typeof monitor!=="function"||monitor.uiIntentLandingVersion!==1)return false;
  claim.phase="landing";
  if(ghJumpPendingClaim===claim)ghJumpPendingClaim=null;
  ghJumpAttemptLease=claim;
  function land(){
    claim.ownImport=null;
    if(!ghJumpLandingCurrent(claim)||window.obesityTherapyMonitorSkok!==monitor){ghJumpCancel(claim);return}
    try{
      if(loaded)try{typeof window.refreshGHTherapyMonitor==="function"&&window.refreshGHTherapyMonitor()}catch(_){}
      if(!ghJumpLandingCurrent(claim)||window.obesityTherapyMonitorSkok!==monitor){ghJumpCancel(claim);return}
      const target=Object.freeze(Object.assign({},claim.intent.obesity,{patientId:claim.intent.patientId,poWczytaniu:!!loaded}));
      const options=Object.freeze({isCurrent:function(){return window.obesityTherapyMonitorSkok===monitor&&ghJumpLandingCurrent(claim)},onComplete:function(){ghJumpFinish(claim)}});
      if(monitor(target,options)!==true)ghJumpFinish(claim);
    }catch(_){ghJumpFinish(claim)}
  }
  if(loaded){
    const timer=window.setTimeout(land,450);
    claim.cleanup.push(function(){try{window.clearTimeout(timer)}catch(_){}});
  }else land();
  return true;
}
function ghJumpPublisherCurrent(publisher){
  try{return !!(publisher&&window.document===publisher.document&&document===publisher.document
    &&window.VildaInit===publisher.init&&publisher.init.isInitialized===publisher.isInitialized
    &&publisher.isInitialized.call(publisher.init,"custom-fixes:sidebar-menu")===true)}catch(_){return false}
}
function ghJumpCapturePublisher(){
  try{
    const init=window.VildaInit,publisher={document:document,init:init,isInitialized:init&&init.isInitialized};
    return typeof publisher.isInitialized==="function"&&ghJumpPublisherCurrent(publisher)?publisher:null;
  }catch(_){return null}
}
async function N(){
  const e=ghJumpRaw();if(!e)return;
  const auth=window.VildaAuthUI;
  if(auth&&typeof auth.isBootReady==="function"&&!auth.isBootReady())return;
  if(ghJumpPendingClaim&&ghJumpPendingClaim.raw===e)return;
  if(ghJumpPendingClaim)ghJumpCancel(ghJumpPendingClaim);
  if(ghJumpAttemptLease)ghJumpCancel(ghJumpAttemptLease);
  const claim=ghJumpCapture(e,null);if(!claim)return;
  const publisher=ghJumpCapturePublisher();
  ghJumpPendingClaim=claim;
  try{
    const api=window.VildaDataImportExport;
    if(api&&typeof api.whenInitialMainSessionRestoreSettled==="function"){
      const startup=await api.whenInitialMainSessionRestoreSettled();
      if(!startup||startup.ready!==true||startup.waited&&/^superseded-/.test(startup.reason)){ghJumpCancel(claim);return}
    }
    const transport=window.VildaUiIntents;
    if(!transport||transport.version!==1){ghJumpCancel(claim);return}
    const lease=await transport.open("gh-jump",e,function(){return ghJumpOwnerCurrent(claim,claim.phase==="attempt"||claim.phase==="landing")});
    if(!lease||!ghJumpOwnerCurrent(claim,false)){ghJumpCancel(claim);return}
    claim.transportLease=lease;const n=lease.value;claim.intent=n;
    if(typeof n.ts==="number")claim.expiry=window.setTimeout(function(){ghJumpCancel(claim)},Math.max(0,Math.min(60000,60000-(Date.now()-n.ts))));
    // Native point-only intents highlight without replacing the patient.
    if(!n.patientId){if(ghJumpCurrent(claim,false)&&ghJumpConsume(claim))pe(n.ghPointId);ghJumpFinish(claim);return}
    while(ghJumpCurrent(claim,false)){
      if(!await ghJumpWaitForGuard(claim)||!ghJumpCurrent(claim,false)){ghJumpCancel(claim);return}
      const r=window._vildaCurrentPatientId||null;
      if(n.patientId&&r!==n.patientId&&typeof claim.vault.getPatient==="function"&&typeof window.applyLoadedData==="function"){
        if(!ghJumpPublisherCurrent(publisher)){ghJumpCancel(claim);return}
        const requestedPatientId=n.patientId;
        const loadApi=window.VildaDataImportExport;
        const scopedLoad=!!(loadApi&&typeof loadApi.captureAcceptedPatientLoad==="function");
        const acceptedLoad=scopedLoad?loadApi.captureAcceptedPatientLoad({patientId:n.patientId}):null;
        if(scopedLoad&&!acceptedLoad){ghJumpCancel(claim);return}
        const ownImport=ghJumpObesity(n)&&scopedLoad?ghJumpCaptureOwnImport(claim,loadApi,acceptedLoad):null;
        if(ghJumpObesity(n)&&!ownImport){ghJumpCancel(claim);return}
        const i=await claim.vault.getPatient(requestedPatientId),a=i&&i.snapshots&&i.snapshots[0];
        if(!ghJumpCurrent(claim,false)||!ghJumpPublisherCurrent(publisher)||scopedLoad&&!loadApi.isAcceptedPatientLoadCurrent(acceptedLoad)){ghJumpCancel(claim);return}
        const recordPatientId=i&&i.patientId;
        if(typeof recordPatientId!=="string"||!recordPatientId||recordPatientId!==requestedPatientId){ghJumpCancel(claim);return}
        // Another user dialog may have opened during I/O. This intent has not
        // had a guard decision yet; wait for that dialog, then fetch afresh.
        if(ghJumpOpenGuard())continue;
        if(a&&a.payload){
          const o=function(){
            if(!ghJumpCurrent(claim,true)||!ghJumpPublisherCurrent(publisher)){ghJumpFinish(claim);return}
            try{
const apply=function(){if(!ghJumpCurrent(claim,true)||!ghJumpPublisherCurrent(publisher))throw new Error("Patient publisher changed before apply");return window.applyLoadedData(a.payload)};
const publish=function(operationDetail){if(!ghJumpCurrent(claim,true)||!ghJumpPublisherCurrent(publisher))throw new Error("Patient publisher changed before publication");if(ownImport)ghJumpRecordOwnImport(ownImport,operationDetail);/* P-NOTATKI-3 (G27b, odlozone z raty 1): skok wczytywal pacjenta do formularza, ale NIC o tym
   nie mowil. Zdarzenia vilda:patient-loaded slucha 24 rejestracji w 21 plikach, z czego 19 jest
   aktywnych na docpro - m.in. cache sekcji okoloporodowej, zespolu Downa i pokwitania, korekta
   nazwiska, data urodzenia i wskaznik zapisu. Bez sygnalu zostawaly przy POPRZEDNIM dziecku,
   a wskaznik spadal na "Nowy pacjent" mimo zapisanego pacjenta w formularzu. Ksztalt detalu
   1:1 ze sciezkami source:"pick" w vilda_auth_ui.js, razem z odswiezeniem chipa pacjenta -
   robia to wszystkie trzy istniejace sciezki, a chip inaczej zostalby przy poprzednim nazwisku.
   skipLoadChoice wycisza JEDEN nasluch: modal "Co chcesz zrobic?" w custom-fixes.js, ktory
   zasloniby wiersz podswietlany 450 ms pozniej i wymusil wybor, o ktory lekarz nie prosil.
   Rozgloszenie MUSI byc synchroniczne: setTimeout zepsulby okno wyciszenia vilda:json-imported
   we wskazniku zapisu. UWAGA: przycisk "Odtworz zapisany stan" zostaje po skoku widoczny -
   modal chowal go sam przy otwarciu, a tu modalu nie ma. To jest zamierzone: droga reczna
   zostaje otwarta. Canonical custom-fixes publisher synchronously selects both
   current-patient contexts; this receiver never writes either context itself. */document.dispatchEvent(new window.CustomEvent("vilda:patient-loaded",{detail:{savedAtISO:a&&a.savedAtISO||null,snapshotCount:i&&(i.snapshotCount||i.snapshots&&i.snapshots.length)||null,name:a&&a.payload&&a.payload.name||null,source:"pick",skipLoadChoice:!ghJumpAsksLoadChoice(n)||window.VildaDataImportExport?.usesHomeVisitForm?.()===true,...operationDetail,patientId:recordPatientId}}));
if(!ghJumpCurrent(claim,true)||!ghJumpPublisherCurrent(publisher)||window._vildaCurrentPatientId!==recordPatientId||window.sessionStorage.getItem("vildaCurrentPatientId")!==recordPatientId)throw new Error("Patient publication did not select the accepted record");};
if(scopedLoad){
  if(ownImport&&(window.VildaDataImportExport!==loadApi||loadApi.getApplyLoadedDataSequence!==ownImport.getSequence||loadApi.runAcceptedPatientLoad!==ownImport.run)){ghJumpCancel(claim);return}
  const completed=loadApi.runAcceptedPatientLoad(acceptedLoad,a.payload,{apply:apply,publish:publish});
  if(!completed)return;
  if(ownImport&&(completed!==true||!ghJumpArmOwnImport(claim,ownImport,acceptedLoad))){ghJumpCancel(claim);return}
}
else{try{apply()}catch{}publish({})}
try{window.VildaChrome&&typeof window.VildaChrome.refreshPatientChip==="function"&&window.VildaChrome.refreshPatientChip()}catch{}
if(ghJumpObesity(n)){if(!ghJumpLandOwned(claim,true))ghJumpFinish(claim)}
else setTimeout(function(){try{typeof window.refreshGHTherapyMonitor==="function"&&window.refreshGHTherapyMonitor()}catch{}ghJumpLand(n,true)},450)
            }finally{if(claim.phase!=="landing")ghJumpFinish(claim)}
          },d=window.VildaUnsavedGuard;
          claim.phase="attempt";
          if(claim.expiry!==null){window.clearTimeout(claim.expiry);claim.expiry=null}
          if(!ghJumpConsume(claim)){ghJumpCancel(claim);return}
          ghJumpPendingClaim=null;ghJumpAttemptLease=claim;
          if(d&&typeof d.run==="function")d.run({reason:"load",onProceed:o,onCancel:function(){ghJumpFinish(claim)}});else{ghJumpCancel(claim);return}
          // invalid Save can close the real modal without either callback.
          // Release its lease on removal; the consumed intent is never replayed.
          if(!claim.finished)ghJumpWatchAttempt(claim);
          return;
        }
      }
      if(ghJumpObesity(n)){
        if(!ghJumpCurrent(claim,false)||!ghJumpConsume(claim)){ghJumpCancel(claim);return}
        if(!ghJumpLandOwned(claim,false))ghJumpFinish(claim);
        return;
      }
      if(ghJumpCurrent(claim,false))ghJumpLand(n,false);
      ghJumpConsume(claim);ghJumpFinish(claim);return;
    }
    ghJumpCancel(claim);
  }catch(_){ghJumpCancel(claim)}
}function X(){/* P-GH-DOCPRO: dawna kopia punktow w IndexedDB (ghTherapyDB) jest usuwana przy starcie monitora. Zapisu zwrotnego z wierszy ukrytej karty zaawansowanej (wiersz -> punkt, z przeliczeniem dawki w mg/d) juz nie ma: punkt zmienia sie wylacznie w monitorze. */usunDawnaBazeGh("initGhTherapyMonitor"),D();const e=Re();je(e),D(),F(),window.refreshGHTherapyMonitor=function(){D(),F()},window.ghAddTherapyPoint=function(a){He(a)},!window.__ghStorageSyncBound&&typeof window.addEventListener=="function"&&(window.__ghStorageSyncBound=!0,window.addEventListener("storage",function(a){try{if(!a)return;var o=a.key;/* P-NOTATKI-3 (G27c): zamiar skoku zapisuje inna ramka powloki (np. Terminarz), a monitor GH
   zyje wylacznie w ramce docpro. Ramki tego samego pochodzenia dziela sessionStorage i dostaja
   o jego zmianie zdarzenie storage - zmierzone w Chromium: key "vilda:gh-jump", storageArea
   rowne sessionStorage. To jedyna droga, ktora dziala, gdy ramka docpro jest juz zamontowana
   (wtedy nie ma ani ladowania, ani hashchange). Podwojne wejscie w N() jest nieszkodliwe:
   pierwsze kasuje wpis, drugie nie ma czego konsumowac. */if(o==="vilda:gh-jump"){setTimeout(N,700);return}/* P-GH-EDYCJA-PACJENT (2026-10-06): zmiana pacjenta sesji karty w innej ramce (vildaCurrentPatientId) od razu konczy edycje punktu GH otwarta przy innym pacjencie (P-GH-EDYCJA-LISTA: oba znaczniki niepuste i rozne), razem z nakladka "Edytujesz punkt leczenia" (w body, poza karta). Karte GH chowa przy tym P-TOZSAMOSC-RAMEK (docpro_state_persist.js), ale stan edycji monitora i nakladka zostawaly do najblizszego wczytania listy, zapisu albo usuniecia (zapis i tak byl odmawiany). Bez zmiany danych, modulu i kanalu. */if(o==="vildaCurrentPatientId"){try{Gea()||(Gek(),/* P-GH-PROGRAM-EDYCJA */ghPoKoncuEdycji())}catch(d){p("Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1",d)}return}(o==null||/ghTherapyPoints/.test(String(o)))&&typeof window.refreshGHTherapyMonitor=="function"&&window.refreshGHTherapyMonitor()}catch{}}));function n(a,o){var d=document.getElementById("ghRetroDrug");if(d){for(;d.firstChild;)d.removeChild(d.firstChild);var l=a&&R[a]?R[a]:M.concat(V);l.forEach(function(s){var y=document.createElement("option");y.value=s,y.textContent=s,d.appendChild(y)}),o&&l.indexOf(o)>=0&&(d.value=o),t()}}function t(){var a=(document.getElementById("ghRetroDrug")||{}).value||"",o=/^Ngenla/.test(String(a)),p=Gmpod(a),d=document.getElementById("ghRetroDoseLabel");d&&(d.textContent=o?"Dawka podawana (mg/tydzie\u0144)":p?"Dawka na podanie, 2\xD7 na dob\u0119 (mg)":"Dawka podawana (mg/dob\u0119)");var l=document.getElementById("ghRetroDose");l&&l.setAttribute("placeholder",o?"np. 4,9":p?"np. 0,8":"np. 0,9"),Gmi("ghRetro")}window.ghRetroDoseLabelUpdate=t;function r(){var a=(document.getElementById("ghEditDrug")||{}).value||"",o=/^Ngenla/.test(String(a)),p=Gmpod(a),d=document.getElementById("ghEditDoseLabel");d&&(d.textContent=o?"Dawka podawana (mg/tydzie\u0144)":p?"Dawka na podanie, 2\xD7 na dob\u0119 (mg)":"Dawka podawana (mg/dob\u0119)");var l=document.getElementById("ghEditIgfDays");l&&l.setAttribute("placeholder",o?"4":"opc."),Gmsch(o?"t":p?"p":"d")}window.ghEditDoseLabelUpdate=r,window.ghEditDoseInfoUpdate=function(){Gmwpis("ghEdit")},window.ghRetroDoseInfoUpdate=function(){Gmwpis("ghRetro")},window.ghRetroProgramChanged=function(){var a=document.getElementById("ghRetroProg");n(a?a.value:"",null)};function i(){var a=document.getElementById("ghRetroType");if(a){const Gxe=x!=null;try{D()}catch{}/* P-GH-PROGRAM-EDYCJA */Gxe&&x==null&&ghPoKoncuEdycji();var o=window.ghTherapyPoints||[],d=o.some(function(s){return s&&s.type==="start"}),l=o.some(function(s){return s&&s.type==="end"});/* P-GH-WZNOWIENIE czesc 2 */if(ghRodzajeWsteczne(a,o))return;Array.prototype.forEach.call(a.options||[],function(s){s.value==="start"?s.disabled=d:s.value==="end"&&(s.disabled=l)}),a.value=d?"continue":"start"}}window.ghRetroSyncTypeOptions=i,window.ghOpenRetroForm=function(){var a=document.getElementById("ghTherapyRetroContainer");if(a){var o=document.getElementById("ghRetroProg"),d=document.getElementById("therProg");if(o&&d){for(;o.firstChild;)o.removeChild(o.firstChild);Array.prototype.forEach.call(d.options||[],function(s){var y=document.createElement("option");y.value=s.value,y.textContent=s.textContent,o.appendChild(y)}),o.value=/* P-GH-PROGRAM-EDYCJA */ghWstecznyZKarty("program",d.value||"")}var l=document.getElementById("therDrug");n(o?o.value:"",ghWstecznyZKarty("lek",l?l.value:null)),["ghRetroAge","ghRetroAgeMonths","ghRetroWeight","ghRetroHeight","ghRetroBoneAge","ghRetroDose"].forEach(function(s){var y=document.getElementById(s);y&&(y.value="")}),i(),a.style.display=""}},window.ghCancelRetroForm=function(){var a=document.getElementById("ghTherapyRetroContainer");a&&(a.style.display="none")},window.ghAddRetroPoint=function(){const Gxe=x!=null;D();/* P-GH-PROGRAM-EDYCJA */Gxe&&x==null&&ghPoKoncuEdycji();var a=document.getElementById("ghRetroType"),o=a?a.value:"continue";/* P-GH-PUNKTY-API rata 3 (D5) */var Gpk=Gpa();if(!Gpk){Gpn();return}/* P-GH-PUNKTY-USZKODZONE */if(Gpg(Gpk))return;{var Gpr=Gpk.sprawdzRodzaj(window.ghTherapyPoints,o,{wiekM:Gpk.wiekMiesZPol((document.getElementById("ghRetroAge")||{}).value,(document.getElementById("ghRetroAgeMonths")||{}).value)});if(!Gpr.ok){B(Gpr.komunikat);return}var Gpw=Gpk.polaZPodawanej({typ:o,lata:(document.getElementById("ghRetroAge")||{}).value,miesiace:(document.getElementById("ghRetroAgeMonths")||{}).value,masa:(document.getElementById("ghRetroWeight")||{}).value,wzrost:(document.getElementById("ghRetroHeight")||{}).value,wiekKostny:(document.getElementById("ghRetroBoneAge")||{}).value,podawana:(document.getElementById("ghRetroDose")||{}).value,preparat:(document.getElementById("ghRetroDrug")||{}).value||null,program:(document.getElementById("ghRetroProg")||{}).value||null,igf1:(document.getElementById("ghRetroIgf1")||{}).value,dniIgf:(document.getElementById("ghRetroIgfDays")||{}).value},"wsteczny");if(!Gpw.ok){B(Gpw.komunikat);return}/* P-GH-NOWE-ID-MONITOR */window.ghTherapyPoints.push(Gpk.punkt(Gpk.noweId(),Gpw.pola)),L(),F(),J("gh-retro-point-added"),typeof window.ghCancelRetroForm=="function"&&window.ghCancelRetroForm()}},ge()||Ze()}function qe(){if(typeof window<"u"&&typeof window.vildaOnReady=="function"){window.vildaOnReady("gh-therapy-monitor:init",X);return}document.readyState==="loading"?document.addEventListener("DOMContentLoaded",X,{once:!0}):X()}qe();try{document.addEventListener("vilda:patient-loaded",function(){setTimeout(N,350)}),document.addEventListener("vilda:auth-boot-settled",function(){setTimeout(N,700)}),typeof window<"u"&&typeof window.vildaOnReady=="function"?window.vildaOnReady("gh-jump:consume",function(){setTimeout(N,700)}):document.readyState==="loading"?document.addEventListener("DOMContentLoaded",function(){setTimeout(N,700)},{once:!0}):setTimeout(N,700),window.addEventListener("hashchange",function(){try{String(location.hash||"").indexOf("docpro")>=0&&setTimeout(N,700)}catch{}})}catch{}})();
