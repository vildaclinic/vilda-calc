(function(){function Z(e,t,n){if(!e)return!1;const o=t==null?"":String(t);try{return typeof window<"u"&&window.VildaHtml&&typeof window.VildaHtml.setTrustedHtml=="function"?window.VildaHtml.setTrustedHtml(e,o,{context:n||"ios26-ui"}):(e.textContent=o,!0)}catch(r){return logIosWarn("ios26-ui:html","Nie uda\u0142o si\u0119 ustawi\u0107 kontrolowanego HTML.",{context:n||"",error:r&&r.message?r.message:String(r||"")}),!1}}const y=(e,t,n,o)=>e&&e.addEventListener(t,n,o),M=(e,t=document)=>t.querySelector(e),C=(e,t=document)=>Array.from(t.querySelectorAll(e)),Le=()=>window.matchMedia("(prefers-reduced-motion: reduce)").matches,Ee=[0,1,2],Qe=[0,1,2,3,4],Vt=[0,1,2,3],jt=[1,2,3],Ut=!0,et="showMobileDock",tt="showNavigationArrow",N="materialy-edukacyjne.html",Gt="przelicznik-jednostek.html",V="Wiedza",Te="Wiedza",qt=["cukrzyca.html"];function nt(e){return qt.indexOf(e)!==-1}const Kt="docpro.html|kalkulator-klirens.html|cukrzyca.html|steroidy.html|materialy-edukacyjne.html",Kn="mobileTopNavFontCache",ot="v4",de=.72,it=.98,Yt=.01,rt=4,$t=120,Jt=180;function G(){try{return window&&window.VildaPersistence?window.VildaPersistence:null}catch{return null}}function f(e,t){try{return typeof t=="function"?t():void 0}catch(n){console.warn(`[ios26-ui] ${e} failed`,n);return}}function Xt(){if(!window.lucide)return!1;try{if(typeof window.lucide.createIcons=="function")return window.lucide.createIcons({attrs:{"stroke-width":1.75}}),!0;if(typeof window.lucide.replace=="function")return window.lucide.replace(),!0}catch(e){console.warn("Lucide icons initialization failed",e)}return!1}function Zt(){return`
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width="24"
        height="24"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.75"
        stroke-linecap="round"
        stroke-linejoin="round"
        class="lucide lucide-arrow-up"
        aria-hidden="true"
        focusable="false"
      >
        <path d="M12 19V5"></path>
        <path d="m5 12 7-7 7 7"></path>
      </svg>
    `}function at(){if(typeof window.scrollToTop=="function")return window.scrollToTop;const e=()=>{const t=Le()?"auto":"smooth",n=a=>{if(a)try{if(a===window){try{window.scrollTo({top:0,left:0,behavior:t})}catch{window.scrollTo(0,0)}return}if(typeof a.scrollTo=="function"){try{a.scrollTo({top:0,left:0,behavior:t})}catch{a.scrollTo(0,0)}return}typeof a.scrollTop=="number"&&(a.scrollTop=0)}catch{a&&typeof a.scrollTop=="number"&&(a.scrollTop=0)}},o=new Set,r=[],i=a=>{a&&(o.has(a)||(o.add(a),r.push(a)))},l=f("getPreferredDockScrollSnapshot(scrollTop)",St);i(l&&l.target?l.target:null),f("collectDockScrollCandidates(scrollTop)",()=>{$e().forEach(i)}),i(Ye()),i(document.documentElement),i(document.body),i(window),r.forEach(n),document.documentElement&&(document.documentElement.scrollTop=0),document.body&&(document.body.scrollTop=0)};return window.scrollToTop=e,e}function Qt(){if(!document.body)return null;const e=document.createElement("button");return e.id="scrollTopBtn",e.type="button",e.setAttribute("aria-label","Powr\xF3t na g\xF3r\u0119 strony"),Z(e,'<i data-lucide="arrow-up"></i>',"ios26-ui:btn"),e.dataset.ios26Injected="true",document.body.appendChild(e),e}function ue(){const e=M("#scrollTopBtn")||Qt();if(!e)return null;e.type="button",e.getAttribute("aria-label")||e.setAttribute("aria-label","Powr\xF3t na g\xF3r\u0119 strony");const t=lt();return e.setAttribute("aria-hidden",t?"false":"true"),t?e.getAttribute("tabindex")==="-1"&&e.removeAttribute("tabindex"):e.setAttribute("tabindex","-1"),e.dataset.ios26Injected==="true"&&e.dataset.scrollTopBound!=="true"&&(e.dataset.scrollTopBound="true",e.addEventListener("click",n=>{n.preventDefault();const o=at();typeof o=="function"&&o()})),e}function en(){ue()&&C("#scrollTopBtn").forEach(t=>{if(t.querySelector("svg"))return;const n=t.querySelector("[data-lucide], i, span");n&&n.querySelector("svg")||Z(t,Zt(),"ios26-ui:currentBtn")})}function pe(){ue(),Xt(),en()}function _e(e,t=0,n=Ee){try{const o=G(),r=o&&typeof o.readPreferenceRaw=="function"?o.readPreferenceRaw(e,null):null;if(r==null||r==="")return t;const i=parseInt(r,10);return n.includes(i)?i:t}catch{return t}}function Q(){const e=document.body;if(!e)return{dark:0,glass:0,contrast:0};const t=_e("darkBgLevel",0,Ee),n=_e("glassLevel",0,Qe),o=Ae("highContrastEnabled",!1),r=_e("highContrastLevel",2,jt),i=o?r:0;return Ee.forEach(l=>{e.classList.remove(`dark-bg-level-${l}`)}),Qe.forEach(l=>{e.classList.remove(`glass-level-${l}`)}),Vt.forEach(l=>{e.classList.remove(`high-contrast-level-${l}`)}),e.classList.add(`dark-bg-level-${t}`),e.classList.add(`glass-level-${n}`),e.classList.add(`high-contrast-level-${i}`),{dark:t,glass:n,contrast:i}}window.applyThemeCustom=Q;function Ae(e,t=!0){try{const n=G();return n&&typeof n.readBooleanPreference=="function"?n.readBooleanPreference(e,t):t}catch{return t}}function Me(){try{return new URLSearchParams(window.location.search).get("embedded")==="1"}catch{return!1}}function st(){return Me()?!1:Ae(et,!0)}function lt(){return Me()?!1:Ae(tt,!0)}function ct(){if(!document.documentElement||document.getElementById("vildaNavigationVisibilityPrefsStyle"))return;const e=document.createElement("style");e.id="vildaNavigationVisibilityPrefsStyle",e.textContent=`
      body.user-hides-mobile-dock #mobileBottomDock {
        display: none !important;
        opacity: 0 !important;
        pointer-events: none !important;
        transform: translateY(calc(100% + env(safe-area-inset-bottom, 0px) + 1.2rem)) !important;
      }

      body.user-hides-nav-arrow #scrollTopBtn {
        display: none !important;
        opacity: 0 !important;
        pointer-events: none !important;
        transform: none !important;
      }
    `,(document.head||document.documentElement).appendChild(e)}function dt(){if(!document.documentElement||document.getElementById("vildaLockedMobileNavigationStyle"))return;const e=document.createElement("style");e.id="vildaLockedMobileNavigationStyle",e.textContent=`
      body.mobile-nav-ui-locked #mobileBottomDock,
      body.mobile-nav-ui-locked #scrollTopBtn {
        transition: none !important;
        animation: none !important;
      }

      body.mobile-nav-ui-locked #scrollTopBtn {
        transform: none !important;
      }
    `,(document.head||document.documentElement).appendChild(e)}function xe(e=!1){const t=document.body;return t&&(dt(),t.classList.toggle("mobile-nav-ui-locked",!!e)),!!e}function ee(){const e=document.body;if(!e)return{dock:!0,arrow:!0};ct();const t=st(),n=lt();e.classList.toggle("user-hides-mobile-dock",!t),e.classList.toggle("user-hides-nav-arrow",!n);const o=ue();return o&&(o.setAttribute("aria-hidden",n?"false":"true"),n?o.getAttribute("tabindex")==="-1"&&o.removeAttribute("tabindex"):o.setAttribute("tabindex","-1")),typeof window.__vildaDockSyncMode=="function"?f("window.__vildaDockSyncMode(visibility-prefs)",()=>{window.__vildaDockSyncMode({preserveVisibility:!1})}):typeof window.__vildaDockUpdate=="function"&&f("window.__vildaDockUpdate(visibility-prefs)",()=>{window.__vildaDockUpdate("visibility-prefs")}),window.requestAnimationFrame(()=>{f("auditNavigationCoverage(applyNavigationVisibilityPreferences)",K)}),{dock:t,arrow:n}}window.applyNavigationVisibilityPreferences=ee,window.addEventListener("pageshow",Q),window.addEventListener("storage",Q),document.addEventListener("visibilitychange",()=>{document.hidden||Q()}),window.addEventListener("pageshow",Ge),window.addEventListener("resize",Ge,{passive:!0}),window.addEventListener("pageshow",ee),window.addEventListener("storage",e=>{const t=e?.key||"";(!t||t===et||t===tt)&&ee()}),window.addEventListener("vilda-ui-visibility-change",ee);let ut=!1,pt=0,fe=0,me=null,Be="";function Ne(){if(ut)return;ut=!0,f("migrateIfNeeded",Et),f("setupSW",Fn),document.body&&document.body.classList.add("liquid-ios26"),f("syncStandaloneDisplayModeClass",Ge),f("applyMobileBrowserUiOptimization",ye),f("setupTransientViewportResizeGuard",An),f("applyThemeCustom",Q),f("ensureNavigationVisibilityPreferenceStyle",ct),f("ensureLockedMobileNavigationStyle",dt),f("applyNavigationVisibilityPreferences",ee),f("glassify",tn),f("setupPressFeedback",nn),f("observeAppear",on),f("ensureGlobalScrollTopHandler",at),f("syncSingleColumnTopNavOrder",We),f("setupMobileBottomDock",Ct),f("syncCompactEducationLabels",be),f("auditNavigationCoverage",K),f("syncMobileTopNavFontSize",De),f("refreshIconsAndFallbacks",pe);let e=0,t=E();const n=()=>f("refreshIconsAndFallbacks",pe),o=()=>f("setupMobileBottomDock(retry)",Ct),r=()=>f("syncSingleColumnTopNavOrder",We),i=()=>f("syncCompactEducationLabels",be),l=()=>f("auditNavigationCoverage",K),a=()=>mn(0),d=()=>f("applyMobileBrowserUiOptimization",ye),c=()=>f("primeMobileBrowserUiChrome",Mn);window.setTimeout(n,150),window.setTimeout(r,0),window.setTimeout(i,0),window.setTimeout(l,0),window.setTimeout(a,30),window.setTimeout(n,900),window.setTimeout(o,250),window.setTimeout(r,280),window.setTimeout(i,280),window.setTimeout(l,300),window.setTimeout(a,320),window.setTimeout(d,0),window.setTimeout(c,120),window.setTimeout(d,360),window.setTimeout(c,460),y(window,"load",()=>{r(),o(),n(),i(),l(),a(),d(),window.setTimeout(c,80)},{passive:!0,once:!0}),y(window,"pageshow",()=>{r(),o(),n(),i(),l(),a(),d(),window.setTimeout(c,80)},{passive:!0}),y(window,"orientationchange",()=>{window.setTimeout(d,60),window.setTimeout(r,90),window.setTimeout(i,90),window.setTimeout(l,100),window.setTimeout(a,110),window.setTimeout(c,180)},{passive:!0}),y(window,"resize",r,{passive:!0}),y(window,"resize",i,{passive:!0}),y(window,"resize",l,{passive:!0}),y(window,"resize",a,{passive:!0}),window.visualViewport&&y(window.visualViewport,"resize",()=>{const p=E();if(Math.abs(p-t)>2||!qe()){t=p,window.setTimeout(r,0),window.setTimeout(i,0),window.setTimeout(l,0),window.setTimeout(a,0),window.setTimeout(d,0);return}window.clearTimeout(e),e=window.setTimeout(()=>{t=E(),f("syncSingleColumnTopNavOrder(settled)",We),f("syncCompactEducationLabels(settled)",be),f("auditNavigationCoverage(settled)",K),f("syncMobileTopNavFontSize(settled)",De),f("applyMobileBrowserUiOptimization(settled)",ye)},180)},{passive:!0}),document.fonts&&document.fonts.ready&&typeof document.fonts.ready.then=="function"&&document.fonts.ready.then(()=>{const p=we();if(Pe(p)!==null){f("applyCachedMobileTopNavFontSize(document.fonts.ready)",()=>ze(M(".main-nav"),p));return}ht(0,{forceMeasure:!0})}).catch(()=>{}),document.addEventListener("touchstart",c,{passive:!0,once:!0})}function tn(){C(["header",".card",".plan-card",".result-card",".data-card","fieldset","#timesCard","#intakeCard"].join(",")).forEach(t=>{t.classList.add("_glass"),Le()||t.classList.add("_enter")}),C('input[type="text"], input[type="number"], select').forEach(t=>{t.classList.add("_glass-input"),t.style.backdropFilter="none",t.style.webkitBackdropFilter="none",(!t.style.background||t.style.background==="")&&(t.style.background="rgba(255, 255, 255, 0.85)"),t.style.border="1px solid rgba(0, 0, 0, 0.12)",t.style.borderRadius="12px"}),["#generateCentileChart","#generateDsCentileChart","#generateCentileChartAdv","#toggleAdvancedGrowth","#toggleIntakeCard"].forEach(t=>{const n=M(t);n&&n.classList.add("btn-accent")}),["#toggleIgfTests","#toggleSnp","#toggleTurner","#togglePws","#toggleSga","#toggleIgf1"].forEach(t=>{const n=M(t);n&&n.classList.add("btn-icon")})}function nn(){C('button, input[type="button"], input[type="submit"]').forEach(t=>{const n=()=>t.classList.add("_pressed"),o=()=>t.classList.remove("_pressed");["pointerdown","touchstart","mousedown"].forEach(r=>y(t,r,n,{passive:!0})),["pointerup","pointercancel","mouseleave","touchend","mouseup","blur"].forEach(r=>y(t,r,o,{passive:!0}))})}function on(){if(Le())return;const e=new IntersectionObserver(n=>{n.forEach(o=>{o.isIntersecting&&(o.target.classList.add("_enter"),e.unobserve(o.target))})},{root:null,threshold:.06});(()=>{C(".card, .plan-card, .result-card, .data-card, fieldset, #timesCard, #intakeCard").forEach(n=>e.observe(n))})()}const ft="(max-width: 1100px), (pointer: coarse)",rn=[{path:"index.html",href:"index.html",label:"Start",icon:"home"},{path:"docpro.html",href:"docpro.html",label:"DocPro",icon:"stethoscope"},{path:"notatki.html",href:"notatki.html",label:"Notatnik",icon:"file-text"},{path:"terminarz.html",href:"terminarz.html",label:"Terminarz",icon:"calendar"},{path:"przelicznik-jednostek.html",href:"przelicznik-jednostek.html",label:"Lab",fullLabel:"Jednostki laboratoryjne",accessibleLabel:"Jednostki laboratoryjne",forceCompactLabel:!0,icon:"flask-conical"}],an=[{path:"docpro.html",href:"docpro.html",label:"DocPro",className:"pro-link"},{path:"kalkulator-klirens.html",href:"kalkulator-klirens.html",label:"Klirens"},{path:"steroidy.html",href:"steroidy.html",label:"Steroidy"},{path:N,href:N,label:Te,fullLabel:V,accessibleLabel:V,forceCompactLabel:!0}],he={"index.html":{href:"index.html",label:"Start",icon:"home"},"docpro.html":{href:"docpro.html",label:"DocPro",icon:"stethoscope"},"homa-ir.html":{href:"homa-ir.html",label:"HOMA\u2011IR",icon:"calculator"},"przelicznik-jednostek.html":{href:"przelicznik-jednostek.html",label:"Jednostki laboratoryjne",icon:"flask-conical"},"kalkulator-klirens.html":{href:"kalkulator-klirens.html",label:"Klirens",icon:"droplets"},"cukrzyca.html":{href:"cukrzyca.html",label:"Cukrzyca",icon:"syringe"},"terminarz.html":{href:"terminarz.html",label:"Terminarz",icon:"calendar"},"steroidy.html":{href:"steroidy.html",label:"Steroidy",icon:"pill"},"materialy-edukacyjne.html":{href:"materialy-edukacyjne.html",label:V,icon:"book-open"},"notatki.html":{href:"notatki.html",label:"Notatnik",icon:"file-text"},"ustawienia.html":{href:"ustawienia.html",label:"Ustawienia",icon:"settings"}},Re=[{path:"index.html",href:"index.html",label:"Start",icon:"home"},{path:"docpro.html",href:"docpro.html",label:"DocPro",icon:"stethoscope",className:"pro-link"},{path:"homa-ir.html",href:"homa-ir.html",label:"HOMA\u2011IR",icon:"calculator"},{path:"kalkulator-klirens.html",href:"kalkulator-klirens.html",label:"Klirens",icon:"droplets"},{path:"steroidy.html",href:"steroidy.html",label:"Steroidy",icon:"pill"},{path:"przelicznik-jednostek.html",href:"przelicznik-jednostek.html",label:"Jednostki laboratoryjne",icon:"flask-conical"},{path:N,href:N,label:V,icon:"book-open"},{path:"ustawienia.html",href:"ustawienia.html",label:"Ustawienia",icon:"settings"}],sn=Re.filter(e=>h(e.path)!==N).map(e=>h(e.path));function q(e=E()){const t=Math.round(Number(e)||0);return t>0?t:0}function we(){const e=Number(window.innerWidth)||0,t=Number(document.documentElement?.clientWidth)||0,n=Number(window.visualViewport?.width)||0,o=Math.max(e,t)||n;return q(o)}function te(){return Kt}function ln(){try{const e=G(),t=e&&typeof e.readPreferenceJSON=="function"?e.readPreferenceJSON("MOBILE_TOP_NAV_FONT_CACHE",null):null;return!t||!t||typeof t!="object"||t.version!==ot?null:t}catch{return null}}function Pe(e=E()){const t=ln();if(!t)return null;const n=q(e),o=q(t.width),r=Number(t.fontRem),i=String(t.signature||"").trim();return!n||o!==n||i!==te()||!Number.isFinite(r)||r<de||r>it?null:Number(r.toFixed(2))}function cn(e,t){const n=q(e),o=Number(t);if(!n||!Number.isFinite(o))return null;const r={version:ot,width:n,fontRem:Number(o.toFixed(2)),signature:te()};try{const i=G();return!i||typeof i.writePreferenceJSON!="function"?null:i.writePreferenceJSON("MOBILE_TOP_NAV_FONT_CACHE",r,{force:!0})?r:null}catch{return null}}function ne(e,t,n=E()){if(!e||!e.style)return null;const o=Number(t);if(!Number.isFinite(o))return null;const r=q(n),i=Number(o.toFixed(2));return e.style.setProperty("--mobile-top-nav-font-size",`${i.toFixed(2)}rem`),e.dataset.mobileTopNavFontWidth=String(r||""),e.dataset.mobileTopNavFontRem=i.toFixed(2),fe=r,me=i,Be=te(),i}function mt(e){!e||!e.style||(e.style.removeProperty("--mobile-top-nav-font-size"),delete e.dataset.mobileTopNavFontWidth,delete e.dataset.mobileTopNavFontRem,me=null)}function ze(e,t=E()){const n=Pe(t);return n==null?null:ne(e,n,t)}function I(e){if(!e)return!1;let t;try{t=window.getComputedStyle(e)}catch{t=null}if(t&&(t.display==="none"||t.visibility==="hidden"))return!1;const n=typeof e.getBoundingClientRect=="function"?e.getBoundingClientRect():null;return!!(n&&n.width>0&&n.height>0)}function dn(e){return C(".main-nav > ul > li > a[href]",e?.ownerDocument||document).filter(t=>!e||!e.contains(t)||!I(t)?!1:!!(t.textContent||"").replace(/\s+/g," ").trim())}function un(e){return e.every(t=>{if(!t||t.clientWidth<=0||t.clientHeight<=0)return!0;const n=t.scrollWidth<=t.clientWidth+1,o=t.scrollHeight<=t.clientHeight+1;return n&&o})}function pn(){try{return!document.fonts||!("status"in document.fonts)?!0:document.fonts.status==="loaded"}catch{return!0}}function fn(e,t=we()){if(!e)return!1;const n=q(t);if(!n)return!1;const o=Fe(e);if(!o)return!1;try{if(window.getComputedStyle(o)?.display==="grid")return!0}catch(r){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("ios26-ui.js",r,{line:878})}return n<=600}function De(e={}){const t=M(".main-nav");if(!t)return null;const n=we(),o=fn(t,n),r=e.forceMeasure===!0;if(!o)return mt(t),fe=n,Be=te(),null;if(!r){const a=ze(t,n);if(a!=null)return a;if(!pn())return null}if(!I(t))return null;const i=dn(t);if(!i.length)return mt(t),null;let l=de;ne(t,de,n);for(let a=it;a>=de-1e-4;a-=Yt){const d=Number(a.toFixed(2));if(ne(t,d,n),un(i)){l=d;break}}return ne(t,l,n),cn(n,l),l}function ht(e=0,t={}){window.clearTimeout(pt),pt=window.setTimeout(()=>{f("syncMobileTopNavFontSize",()=>De(t))},Math.max(0,Number(e)||0))}function mn(e=0,t={}){const n=we(),o=Pe(n),r=n&&n===fe&&Number.isFinite(me)&&Be===te();if(!t.forceMeasure&&n&&n===fe){if(o!=null){f("applyCachedMobileTopNavFontSize(width-stable)",()=>ze(M(".main-nav"),n));return}if(r){f("applyMobileTopNavFontSizeValue(width-stable)",()=>ne(M(".main-nav"),me,n));return}}ht(e,t)}function Oe(){if(!vt())return!1;let e=0;try{const n=Number(window.screen?.width)||0,o=Number(window.screen?.height)||0;n>0&&o>0&&(e=Math.min(n,o))}catch{e=0}if(e>0)return e<=500;const t=E();return t>0&&t<=820}function oe(e,t){return h(e)===N?V:t||""}function Ie(e,t){const n=t||"";return h(e)===N&&Oe()?Te:n}function Fe(e){return e&&Array.from(e.children||[]).find(t=>t&&t.tagName==="UL")||null}function wt(e){return e&&Array.from(e.children||[]).find(t=>t&&t.tagName==="A"&&t.hasAttribute("href"))||null}function hn(e,t,n){const o=h(e.path||e.href),r=he[o]||{},i=e.label||r.label||t?.textContent?.replace(/\s+/g," ").trim()||o,l=e.fullLabel||r.label||t?.dataset?.fullLabel||i,a=e.accessibleLabel||oe(o,l),d=t?.parentElement&&t.parentElement.tagName==="LI"?t.parentElement:document.createElement("li");let c=t;return(!c||c.parentElement!==d)&&(c=document.createElement("a"),d.textContent="",d.appendChild(c)),c.setAttribute("href",e.href||r.href||o),c.textContent=i,c.dataset.fullLabel=l,e.forceCompactLabel?c.dataset.forceCompactLabel="true":delete c.dataset.forceCompactLabel,e.className?(c.className="",e.className.split(/\s+/).filter(Boolean).forEach(p=>c.classList.add(p))):t||c.removeAttribute("class"),c.setAttribute("aria-label",a),e.forceCompactLabel||i!==a?c.title=a:c.removeAttribute("title"),o===n||o===h(N)&&nt(n)?(c.setAttribute("aria-current","page"),d.classList.add("is-active")):(c.removeAttribute("aria-current"),d.classList.remove("is-active")),d}function We(){const e=M(".main-nav"),t=Fe(e);if(!e||!t||!I(e))return;const n=Array.from(t.children||[]).find(i=>i?.classList?.contains("menu-toggle"));if(!n)return;const o=h(window.location.pathname),r=new Map;Array.from(t.children||[]).forEach(i=>{if(!i||i===n)return;const l=wt(i);if(!l)return;const a=h(l.getAttribute("href"));r.has(a)||r.set(a,l)}),Array.from(t.children||[]).forEach(i=>{i&&i!==n&&i.remove()}),an.forEach(i=>{const l=r.get(h(i.path||i.href))||null,a=hn(i,l,o);t.appendChild(a)})}function be(){const e=Oe();C(".main-nav > ul > li > a[href]").forEach(t=>{const n=h(t.getAttribute("href"));if(n!==N)return;const o=t.dataset.fullLabel||t.textContent.replace(/\s+/g," ").trim()||V;t.dataset.fullLabel||(t.dataset.fullLabel=o);const r=t.dataset.forceCompactLabel==="true",i=r?Te:Ie(n,t.dataset.fullLabel||o);t.textContent!==i&&(t.textContent=i);const l=oe(n,t.dataset.fullLabel||o);t.setAttribute("aria-label",l),r||e?t.title=l:t.removeAttribute("title")}),C("#mobileBottomDock .mobile-bottom-dock__item[href]").forEach(t=>{const n=h(t.getAttribute("href"));if(n!==N)return;const o=t.querySelector(".mobile-bottom-dock__label");if(!o)return;const r=o.dataset.fullLabel||o.textContent.replace(/\s+/g," ").trim()||V;o.dataset.fullLabel||(o.dataset.fullLabel=r);const i=Ie(n,o.dataset.fullLabel||r);o.textContent!==i&&(o.textContent=i);const l=oe(n,o.dataset.fullLabel||r);t.setAttribute("aria-label",l),e?t.title=l:t.removeAttribute("title")})}function h(e){if(!e)return"index.html";let t=e;try{t=new URL(e,window.location.origin).pathname||e}catch{t=String(e)}const n=String(t).split("#")[0].split("?")[0].trim();return!n||n==="/"?"index.html":(n.replace(/\\/g,"/").split("/").filter(Boolean).pop()||"index.html").toLowerCase()}function wn(e,t){const n=h(e);if(t.has(n))return t.get(n);const o=he[n];return o?{path:n,href:o.href||n,label:o.label,icon:o.icon||"circle"}:null}function bn(){const e=new Map;return C(".sidebar-nav a[href], .main-nav > ul > li > a[href]").filter(t=>{const n=(t.getAttribute("href")||"").trim();return n&&n!=="#"&&!n.startsWith("javascript:")&&!t.hasAttribute("disabled")&&t.getAttribute("aria-disabled")!=="true"}).forEach(t=>{const n=h(t.getAttribute("href"));if(e.has(n))return;const o=he[n]||{},r=o.label||t.querySelector(".sidebar-label")?.textContent?.trim()||t.textContent.replace(/\s+/g," ").trim(),i=t.querySelector("[data-lucide]")?.getAttribute("data-lucide")||o.icon||"circle";e.set(n,{path:n,href:t.getAttribute("href"),label:r,icon:i})}),e}function Yn(e){const t=h(e);return Re.find(n=>h(n.path||n.href)===t)||null}function He(e,t=!0){if(!(e instanceof Element))return!1;const n=(e.getAttribute("href")||"").trim();return!(!n||n==="#"||n.startsWith("javascript:")||!t&&e.dataset.routeFallback==="true"||e.hasAttribute("disabled")||e.getAttribute("aria-disabled")==="true")}function Ve(e,t,n=!0){(e||[]).forEach(o=>{He(o,n)&&t.add(h(o.getAttribute("href")))})}function bt(e={}){const t=e.includeManagedFallbacks!==!1,n=new Set,o=M(".main-nav"),r=Fe(o),i=r?Array.from(r.children||[]).find(T=>T?.classList?.contains("menu-toggle")):null,l=i?M("label",i):null,a=i?M(".vertical-menu",i):null,d=!!(o&&r&&I(o)),c=!!(i&&l&&I(l)&&a);d&&r&&Array.from(r.children||[]).forEach(T=>{if(!T||T===i)return;const j=wt(T);He(j,t)&&n.add(h(j.getAttribute("href")))}),c&&a&&Ve(C("a[href]",a),n,t);const p=M(".sidebar-nav"),k=!!(p&&I(p));k&&p&&Ve(C("a[href]",p),n,t);
/* The menu footer is part of the same navigation, including when the drawer is closed. */
Ve(C(".chrome-menu-footer a[href]"),n,t);const w=M("#mobileBottomDock"),b=!!(w&&!w.hidden&&!w.classList.contains("is-hidden")&&!w.classList.contains("is-keyboard-hidden")&&I(w));return b&&w&&Ve(C(".mobile-bottom-dock__item[href]",w),n,t),{coverage:n,mainNav:o,rootList:r,menuToggleItem:i,verticalMenu:a,hamburgerAvailable:c,sidebarNav:p,sidebarVisible:k,dock:w,dockVisible:b}}function gt(e,t={}){const n=h(e);return n===N?!1:n===Gt?!t.dockVisible:!0}function gn(e={}){const t=e.verticalMenu;if(!t)return!1;let n=!1;return C("a[href]",t).forEach(o=>{if(!He(o,!0))return;const r=h(o.getAttribute("href"));gt(r,e)||(o.parentElement?.remove(),n=!0)}),n}function yn(e,t){const n=document.createElement("li");n.dataset.routeFallback="true";const o=document.createElement("a"),r=h(e.path||e.href);return o.setAttribute("href",e.href||r),o.dataset.routeFallback="true",o.textContent=e.label||r,(r===t||r===h(N)&&nt(t))&&o.setAttribute("aria-current","page"),n.appendChild(o),n}function vn(e,t){if(!e)return null;const n=h(t);return Array.from(e.children||[]).find(o=>{if(!(o instanceof Element)||o.tagName!=="LI")return!1;const r=o.querySelector("a[href]");return!r||r.dataset.routeFallback!=="true"?!1:h(r.getAttribute("href"))===n})||null}function kn(e,t,n){if(!e||!t)return null;const o=h(t.path||t.href),r=C("a[href]",e).find(p=>h(p.getAttribute("href"))===o)||null;if(r)return r.dataset.routeFallback==="true"&&(r.textContent=t.label||o,o===n?r.setAttribute("aria-current","page"):r.removeAttribute("aria-current")),r;const i=yn(t,n),l=sn,a=l.indexOf(o),d=Array.from(e.children||[]).filter(p=>p instanceof Element&&p.tagName==="LI");let c=null;return a>=0&&(c=d.find(p=>{const k=p.querySelector("a[href]");if(!k)return!1;const w=h(k.getAttribute("href")),b=l.indexOf(w);return b>=0&&b>a})||null),e.insertBefore(i,c),i.querySelector("a[href]")}function $n(e,t){const n=vn(e,t);n&&n.remove()}function Sn(e,t,n){if(!e||!t)return null;const o=h(t.path||t.href),r=C("a[href]",e).find(p=>h(p.getAttribute("href"))===o)||null;if(r)return o===n&&r.setAttribute("aria-current","page"),r;const i=M("ul",e);if(!i)return null;const l=document.createElement("li");l.dataset.routeFallback="true";const a=document.createElement("a");a.setAttribute("href",t.href||o),a.dataset.routeFallback="true",t.className&&(a.className=t.className);const d=document.createElement("span");d.className="sidebar-icon",d.setAttribute("data-lucide",t.icon||"circle");const c=document.createElement("span");return c.className="sidebar-label",c.textContent=t.label||o,o===n&&a.setAttribute("aria-current","page"),a.appendChild(d),a.appendChild(c),l.appendChild(a),i.appendChild(l),a}function Cn(e,t,n=new Set){C('.vertical-menu a[href][data-route-fallback="true"]').forEach(o=>{const r=h(o.getAttribute("href"));n.has(r)||o.parentElement?.remove()}),C('.sidebar-nav a[href][data-route-fallback="true"]').forEach(o=>{const r=h(o.getAttribute("href"));n.has(r)||o.parentElement?.remove()})}function K(){const e=h(window.location.pathname);let t=bt({includeManagedFallbacks:!1});const n=gn(t);n&&(t=bt({includeManagedFallbacks:!1}));const o=Re.filter(l=>{const a=h(l.path||l.href);return a===e?!1:!t.coverage.has(a)}),r=new Set;let i=n;o.forEach(l=>{const a=h(l.path||l.href);if(t.hamburgerAvailable&&t.verticalMenu&&gt(a,t)?kn(t.verticalMenu,l,e):null){r.add(a),i=!0;return}(t.sidebarNav?Sn(t.sidebarNav,l,e):null)?(r.add(a),i=!0):console.warn("[ios26-ui] Navigation coverage gap for route:",a)}),Cn(t.verticalMenu,t.sidebarNav,r),i&&(f("syncCompactEducationLabels(auditNavigationCoverage)",be),f("refreshIconsAndFallbacks(auditNavigationCoverage)",pe))}function Y(e){if(!(e instanceof Element))return!1;if(e.matches('textarea, select, [contenteditable=""], [contenteditable="true"]'))return!0;if(!e.matches("input"))return!1;const t=(e.getAttribute("type")||"text").toLowerCase();return!["button","submit","reset","checkbox","radio","range","file","color","image","hidden"].includes(t)}function Ln(){const e=P();return C(".cookie-banner, #cookieBanner").reduce((t,n)=>{if(!n)return t;const o=window.getComputedStyle(n);if(o.display==="none"||o.visibility==="hidden")return t;const r=n.getBoundingClientRect();return r.height&&(o.position==="fixed"||o.position==="sticky")&&r.bottom>=e-2?Math.max(t,Math.ceil(r.height)):t},0)}function yt(){const e=parseFloat(window.getComputedStyle(document.documentElement).fontSize||"16");return Number.isFinite(e)&&e>0?e:16}function je(){try{const e=navigator.userAgent||"";return/iPhone|iPad|iPod/i.test(e)||navigator.platform==="MacIntel"&&(navigator.maxTouchPoints||0)>1}catch{return!1}}function Ue(){try{return!!(window.matchMedia?.("(display-mode: standalone)").matches||window.navigator.standalone===!0)}catch{return!1}}function Ge(){const e=Ue();return document.documentElement?.classList.toggle("display-mode-standalone",e),document.body?.classList.toggle("display-mode-standalone",e),e}function qe(){if(!document.documentElement||!document.body||!je()||Ue())return!1;const e=window.matchMedia?.("(pointer: coarse)").matches,t=E();return!!(e||t>0&&t<=1100)}function vt(){try{const n=navigator.userAgent||"";if(/Android|webOS|iPhone|iPod|Mobile|Tablet|Silk|Kindle|Opera Mini|IEMobile/i.test(n))return!0}catch(n){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("ios26-ui.js",n,{line:1621})}if(je())return!0;const e=window.matchMedia?.("(pointer: coarse)").matches,t=window.matchMedia?.("(hover: none)").matches;return!!(e&&t)}function $(){if(!Ut||!vt())return!1;const e=E();return e>0&&e<=1366}function Jn(){return $()}function kt(e=$()){const t=ue();if(t){if(e){t.style.setProperty("transition","none","important"),t.style.setProperty("transform","none","important");return}t.style.removeProperty("transition"),t.style.removeProperty("transform")}}function ge(e,t=0){const n=parseFloat(e);return Number.isFinite(n)?n:t}function Ke(){return window.innerHeight||document.documentElement?.clientHeight||P()}function En(e){if(!e)return{bottomGap:0,height:0,visibleLift:0,scrollTopBottom:0};const t=window.getComputedStyle?window.getComputedStyle(e):null,n=e.getBoundingClientRect?e.getBoundingClientRect():null,o=n?Math.max(0,Math.round(n.height)):0,r=Math.max(0,Math.round(ge(t?.bottom,0))),i=Math.max(Ke(),1),l=n?Math.max(0,Math.round(i-n.bottom)):r,a=Math.max(0,Math.round(e.offsetHeight||ge(t?.height,0)||o||0)),d=o>0?o:a,c=r>0?r:l,p=Math.max(0,d+c),k=Math.max(0,p+rt);return{bottomGap:c,height:d,visibleLift:p,scrollTopBottom:k}}function Tn(e,t=P()){if(!e)return{bottomGap:0,height:0,visibleLift:0,scrollTopBottom:0};const n=window.getComputedStyle?window.getComputedStyle(e):null,o=e.getBoundingClientRect?e.getBoundingClientRect():null,r=o?Math.max(0,Math.round(o.height)):0,i=!!(o&&r>0),l=Math.max(0,Math.round(ge(n?.bottom,0))),a=Math.max(0,Math.round(e.offsetHeight||ge(n?.height,0)||r||0)),d=i?Math.max(0,Math.round(t-o.bottom)):l,c=i?Math.max(0,Math.round(t-o.top)):Math.max(0,a+l),p=i?c:Math.max(0,a+l),k=i?d:l,w=i?r:a,b=Math.max(0,p+rt);return{bottomGap:k,height:w,visibleLift:p,scrollTopBottom:b}}function _n(){if(!document.documentElement||!document.body||Ue())return!1;const e=window.matchMedia?.("(pointer: coarse)").matches,t=E();return!!(e||t>0&&t<=1100)}function An(){if(window.__vildaTransientViewportResizeGuardInstalled)return;window.__vildaTransientViewportResizeGuardInstalled=!0;let e=E(),t=P(),n=0,o=0;const r=()=>{e=E(),t=P()};y(window,"orientationchange",()=>{n=Date.now()+1200,window.clearTimeout(o),window.setTimeout(r,180)},{passive:!0}),window.addEventListener("resize",i=>{const l=E(),a=P(),d=Math.abs(l-e),c=Math.abs(a-t),p=Y(document.activeElement)||c>220,k=_n()&&Date.now()>n&&d<=2&&c>=20&&c<=180&&!p;e=l,t=a,k&&(i&&typeof i.stopImmediatePropagation=="function"&&i.stopImmediatePropagation(),i&&typeof i.stopPropagation=="function"&&i.stopPropagation(),window.clearTimeout(o),o=window.setTimeout(()=>{f("applyMobileBrowserUiOptimization(settled)",ye),typeof window.__vildaDockUpdate=="function"&&window.__vildaDockUpdate("browser-ui-resize")},120))},!0)}function ye(){const e=qe(),t=$(),n=document.documentElement,o=document.body;return!n||!o?!1:(xe(t),n.classList.toggle("mobile-browser-ui-optimized",e),o.classList.toggle("mobile-browser-ui-optimized",e),e?(n.style.height="auto",o.style.height="auto",n.style.minHeight="100%",o.style.minHeight="100%",n.style.overscrollBehaviorY="auto",o.style.overscrollBehaviorY="auto",n.style.webkitOverflowScrolling="touch",o.style.webkitOverflowScrolling="touch",window.CSS?.supports?.("min-height: 100svh")?o.style.minHeight="100svh":window.CSS?.supports?.("min-height: 100dvh")&&(o.style.minHeight="100dvh"),!0):(n.style.height="",o.style.height="",n.style.minHeight="",o.style.minHeight="",n.style.overscrollBehaviorY="",o.style.overscrollBehaviorY="",n.style.webkitOverflowScrolling="",o.style.webkitOverflowScrolling="",!1))}function Mn(){if(!qe()||window.location.hash||document.activeElement&&Y(document.activeElement))return!1;const e=ve();return(e.max||0)<64||(e.top||0)>.5?!1:(window.requestAnimationFrame(()=>{
// A newer navigation or input focus takes precedence over this queued correction.
if(!qe()||window.location.hash||document.activeElement&&Y(document.activeElement))return;
const current=ve();
if((current.max||0)<64||(current.top||0)>.5)return;
try{window.scrollTo(0,Math.min(1,current.max||0))}catch(t){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("ios26-ui.js",t,{line:1875})}}),!0)}function Ye(){return document.scrollingElement||document.documentElement||document.body||null}function E(){const e=window.visualViewport?.width||0;return e>0?e:window.innerWidth||document.documentElement?.clientWidth||0}function P(){const e=window.visualViewport?.height||0;return e>0?e:window.innerHeight||document.documentElement?.clientHeight||0}function ve(){const e=Ye(),t=P(),n=Math.max(window.scrollY||0,window.pageYOffset||0,e?.scrollTop||0,document.documentElement?.scrollTop||0,document.body?.scrollTop||0),o=Math.max(e?.scrollHeight||0,document.documentElement?.scrollHeight||0,document.body?.scrollHeight||0),r=t||e?.clientHeight||document.documentElement?.clientHeight||document.body?.clientHeight||0;return{target:window,top:Math.max(n,0),max:Math.max(o-r,0)}}function xn(e){if(!(e instanceof Element))return!1;const t=window.getComputedStyle(e),n=`${t.overflowY||""} ${t.overflow||""}`.toLowerCase();return/(auto|scroll|overlay)/.test(n)?e.scrollHeight-e.clientHeight>16:!1}function Bn(e){return xn(e)?{target:e,top:Math.max(e.scrollTop||0,0),max:Math.max((e.scrollHeight||0)-(e.clientHeight||0),0)}:null}function $e(){const e=new Set,t=[],n=o=>{if(!o)return;const r=o===document?window:o;e.has(r)||(e.add(r),t.push(r))};return n(window),n(Ye()),n(document.documentElement),n(document.body),C("[data-mobile-dock-scroll], .main-content, .main-content > .container, main, .container").forEach(n),t}function St(e=null){const t=[],n=r=>{if(!r)return;const i=r===document?window:r;t.includes(i)||t.push(i)};n(e),$e().forEach(n);let o=ve();return t.forEach(r=>{const i=r===window?ve():Bn(r);if(!i)return;const l=o.target===window&&o.max<=0&&o.top<=0,a=i.top>0||i.max>0,d=o.max+(o.top>0?1e6:0),c=i.max+(i.top>0?1e6:0);if(l&&a){o=i;return}c>d+4&&(o=i)}),o}function Nn(){const e=E();return window.matchMedia&&window.matchMedia(ft).matches||je()&&e>0&&e<=1366?!0:e>0&&e<=1100}function J(){return st()?Nn():!1}function Ct(){if(Me()||!document.body||M("#mobileBottomDock"))return;const e=bn(),t=h(window.location.pathname),n={"terminarz.html":"app.html#/terminarz","przelicznik-jednostek.html":"app.html#/lab","notatki.html":"app.html#/notatki","kalkulator-klirens.html":"app.html#/klirens","docpro.html":"app.html#/docpro","index.html":"app.html#/start"};let o=!0,Sd_off=!1;try{o=window.localStorage.getItem("vilda-spa-shell-v1")!=="off"}catch{o=!0}/* P-POWLOKA-DOMYSLNA: the dock Start follows this device's main-page choice (Settings) or this tab's (?standalone=1); with 'off' it keeps index.html, which then stays standalone. The choice is read again whenever the link is used (Sd_sync below), so a change made on this page, in another tab or before a back/forward restore applies at once. Other tools keep their shell links. */const Sd_read=()=>{let k,f;try{k=window.localStorage.getItem("vilda-spa-shell-v1")!=="off"}catch{k=!0}try{f=window.localStorage.getItem("vilda-start-shell-v1")==="off"||window.sessionStorage.getItem("vilda-start-shell-v1")==="off"}catch{f=!1}return k&&!f};Sd_off=!Sd_read();const r=rn.map(s=>{const u=h(s.path||s.href),m=wn(u,e)||{},v=he[u]||{};let L=s.href||m.href||v.href||u;return o&&!(Sd_off&&u==="index.html")&&Object.prototype.hasOwnProperty.call(n,u)&&(L=n[u]),{path:u,href:L,label:s.label||m.label||v.label||u,icon:s.icon||m.icon||v.icon||"circle"}}).filter(Boolean);if(!r.length)return;const i=document.createElement("nav");i.id="mobileBottomDock",i.className="mobile-bottom-dock",i.setAttribute("aria-label","Szybka nawigacja");const l=document.createElement("div");l.className="mobile-bottom-dock__list",r.forEach(s=>{const u=document.createElement("a");u.className="mobile-bottom-dock__item",u.href=s.href,s.path==="index.html"&&o&&Object.prototype.hasOwnProperty.call(n,"index.html")&&(()=>{const Sd_plain=h(s.href)==="index.html"?s.href:"index.html",Sd_sync=()=>{u.setAttribute("href",Sd_read()?n["index.html"]:Sd_plain)};["pointerdown","focus","click","auxclick","contextmenu"].forEach(f=>u.addEventListener(f,Sd_sync,!0)),window.addEventListener("pageshow",Sd_sync),window.addEventListener("storage",f=>{(!f?.key||f.key==="vilda-start-shell-v1"||f.key==="vilda-spa-shell-v1")&&Sd_sync()})})(),h(s.href)===t&&(u.classList.add("is-active"),u.setAttribute("aria-current","page"));const m=document.createElement("span");m.className="mobile-bottom-dock__icon",m.setAttribute("aria-hidden","true");const v=document.createElement("span");v.setAttribute("data-lucide",s.icon||"circle"),m.appendChild(v);const L=document.createElement("span");L.className="mobile-bottom-dock__label",L.dataset.fullLabel=s.label,L.textContent=Ie(s.path,s.label),u.setAttribute("aria-label",oe(s.path,s.label)),h(s.path)===N&&Oe()&&(u.title=oe(s.path,s.label)),u.append(m,L),l.appendChild(u)}),i.appendChild(l),document.body.appendChild(i);const a=window.matchMedia(ft);let d=window,c=0,p=!1,k=!1,w=E(),b=P(),T=0,j=0,z=0,X=0;const F=[],W=()=>$();function g(s){return String(s||"").split(",").map(u=>u.trim()).reduce((u,m)=>{if(!m)return u;const v=parseFloat(m);if(!Number.isFinite(v))return u;const L=/ms$/i.test(m)?v:v*1e3;return Math.max(u,L)},0)}function S(){let s=null;try{s=window.getComputedStyle(i)}catch{s=null}const u=g(s?.transitionDuration),m=g(s?.transitionDelay);return Math.max(0,Math.round(u+m+48))}function x(){return!i.hidden&&!i.classList.contains("is-keyboard-hidden")&&I(i)}function B(){if(!x())return!1;const s=i.getBoundingClientRect?.(),u=Math.max(P(),1),m=Math.max(E(),1);return!!(s&&s.width>0&&s.height>0&&s.bottom>0&&s.right>0&&s.top<u&&s.left<m)}function _({finalize:s=!0}={}){X=0,z&&(window.cancelAnimationFrame(z),z=0),document.body.classList.remove("mobile-bottom-dock-transitioning"),s&&(R(),A())}function U(){z=0,R(),A();const s=window.performance?.now?.()??Date.now();if(X>s){z=window.requestAnimationFrame(U);return}_({finalize:!0})}function re(s=S()){if(!s){_({finalize:!0});return}const u=window.performance?.now?.()??Date.now();X=Math.max(X,u+s),document.body.classList.add("mobile-bottom-dock-transitioning"),!z&&(z=window.requestAnimationFrame(U))}function R(){document.body.classList.toggle("has-mobile-bottom-dock-visible",B())}function H(s){const u=W()&&!i.classList.contains("is-keyboard-hidden"),m=!s&&!u;if(i.classList.contains("is-hidden")===m){R(),A();return}i.classList.toggle("is-hidden",m),R(),A(),re()}function A(){const s=J(),u=$(),m=s?Ln():0,v=document.documentElement.style,L=s?Math.max(0,Math.round(i.getBoundingClientRect?.().height||i.offsetHeight||0)):0,le=Math.round(yt()+Math.max(0,m));let ce=0,Ft=le;xe(u),kt(u),v.setProperty("--mobile-dock-extra-offset",`${Math.max(0,m)}px`),L>0?L!==T&&(v.setProperty("--mobile-dock-measured-height",`${L}px`),T=L):T!==0&&(v.removeProperty("--mobile-dock-measured-height"),T=0);const Wt=s&&x();if(Wt){const Ht=u?En(i):Tn(i,P());ce=Ht.visibleLift,Ft=Math.max(le,Ht.scrollTopBottom)}document.body.classList.toggle("has-mobile-bottom-dock-visible",Wt&&ce>0),v.setProperty("--mobile-dock-visible-lift",`${Math.max(0,ce)}px`),v.setProperty("--scroll-top-btn-bottom",`${Math.max(0,Ft)}px`);/* P-DYMKI: jeden dol dla dymkow. Publikujemy, ile pikseli od dolu okna zajmuja pasek bezpieczenstwa, dock i strzalka "na gore" — dymki (.vilda-dymek w style.css) stawiaja sie tuz nad ta linia. Strzalke rezerwujemy ZAWSZE, gdy jej ustawienie jest wlaczone i przycisk istnieje (nie tylko, gdy akurat widac): inaczej dymek skakalby przy kazdym pokazaniu/schowaniu strzalki, a przez chwile przed odswiezeniem geometrii i tak by pod nia wjezdzal. Poza trybem docka zmienna znika — na komputerze dymek stoi tam, gdzie stal. W ramce powloki (embedded=1) nie publikujemy: tam dol zna vilda_shell.js. */try{if(!Me()){const Sb=document.getElementById("scrollTopBtn"),hS=lt()&&Sb?Math.max(Sb.offsetHeight||0,4*yt()):0,dolW=s?Math.max(0,Ft)+(hS>0?hS+4:0):0;dolW>0?v.setProperty("--vilda-dol-wolny",`${Math.round(dolW)}px`):v.removeProperty("--vilda-dol-wolny")}}catch(eDw){typeof globalThis<"u"&&typeof globalThis.vildaLogSwallowedCatch=="function"&&globalThis.vildaLogSwallowedCatch("ios26-ui.js",eDw,{feature:"dymki:dol-wolny"})}}function Vn(s){if(!s)return;const u=s===document?window:s,m=()=>{u!==window&&u instanceof Element&&(d=u),Bt()};y(u,"scroll",m,{passive:!0}),F.push(()=>u.removeEventListener("scroll",m))}function jn(){for(;F.length;){const s=F.pop();typeof s=="function"&&s()}$e().forEach(Vn)}function xt(){const s=St(d);return d=s.target,s}function O(s={}){const u=s.preserveVisibility!==!1;jn();const m=J(),v=xe($()),L=m&&W();if(i.hidden=!m,document.body.classList.toggle("has-mobile-bottom-dock",m),document.body.classList.toggle("ios-safari-dock-pinned",L),document.body.classList.toggle("mobile-dock-pinned",L),kt(v),!m){_({finalize:!1}),i.classList.remove("is-hidden","is-keyboard-hidden"),document.body.classList.remove("has-mobile-bottom-dock-visible"),document.body.classList.remove("ios-safari-dock-pinned"),document.body.classList.remove("mobile-dock-pinned"),document.documentElement.style.setProperty("--mobile-dock-extra-offset","0px"),document.documentElement.style.removeProperty("--mobile-dock-measured-height"),document.documentElement.style.setProperty("--mobile-dock-visible-lift","0px"),document.documentElement.style.setProperty("--scroll-top-btn-bottom",`${Math.round(yt())}px`),T=0,c=ve().top,d=window,k=!1,f("auditNavigationCoverage(syncDockMode:disabled)",K);return}c=xt().top,!k||!u||W()?H(!0):(R(),A()),k=!0,f("auditNavigationCoverage(syncDockMode:enabled)",K)}function ae(s=!1){const u=E(),m=P(),v=Math.abs(u-w),L=Math.abs(m-b),le=v>4,ce=!s&&v<=2&&L>=18&&L<=220&&!i.classList.contains("is-keyboard-hidden");if(w=u,b=m,s||le){O({preserveVisibility:!s});return}A(),ce&&(window.clearTimeout(j),j=window.setTimeout(()=>{A()},120))}function Un(){if(!J()||i.classList.contains("is-keyboard-hidden"))return;const s=xt(),u=s.top,m=u-c,v=s.max-u<=28;if(W()){i.classList.contains("is-hidden")?H(!0):R(),c=u;return}if(s.max<=20){H(!0),c=u,A();return}if(Math.abs(m)<12){c=u,A();return}u<=24?H(!0):m>14&&u>120?H(!1):m<-18?H(!0):v&&A(),c=u,A()}function Bt(){p||(p=!0,window.requestAnimationFrame(()=>{Un(),p=!1}))}y(window,"resize",()=>ae(!1),{passive:!0}),y(window,"orientationchange",()=>ae(!0),{passive:!0}),y(window,"load",()=>O({preserveVisibility:!1}),{passive:!0,once:!0}),y(window,"pageshow",()=>O({preserveVisibility:!0}),{passive:!0}),window.visualViewport&&(y(window.visualViewport,"resize",()=>ae(!1),{passive:!0}),y(window.visualViewport,"scroll",()=>{W()||A()},{passive:!0}));const Nt=s=>{s.target===i&&(s.propertyName&&!["transform","opacity"].includes(s.propertyName)||re())},Rt=s=>{s.target===i&&(s.propertyName&&!["transform","opacity"].includes(s.propertyName)||_({finalize:!0}))};y(i,"transitionrun",Nt),y(i,"transitionstart",Nt),y(i,"transitionend",Rt),y(i,"transitioncancel",Rt),document.addEventListener("focusin",s=>{J()&&Y(s.target)&&(i.classList.add("is-keyboard-hidden"),R(),A())}),document.addEventListener("focusout",()=>{J()&&window.setTimeout(()=>{Y(document.activeElement)||(i.classList.remove("is-keyboard-hidden"),H(!0),R()),ae(!1)},120)});let se=0,Pt=0,zt=0;function Dt(){const s=window.visualViewport?.height||0;return Math.round(s>0?s:Ke())}function Ot(){const s=Math.round(E()),u=Dt();if(!u)return;const m=Math.abs(s-Pt)>4;if(!se||m){se=u,Pt=s;return}!Y(document.activeElement)&&u>se&&(se=u)}function Gn(){const s=Dt();return s?(Ot(),Math.max(se,Ke())-s>$t):!1}function qn(){if(!J())return;const s=Gn(),u=i.classList.contains("is-keyboard-hidden");if(u&&!s){i.classList.remove("is-keyboard-hidden"),H(!0),R(),A();return}!u&&s&&Y(document.activeElement)&&(i.classList.add("is-keyboard-hidden"),R(),A())}function It(){window.clearTimeout(zt),zt=window.setTimeout(qn,Jt)}if(Ot(),window.visualViewport?y(window.visualViewport,"resize",It,{passive:!0}):y(window,"resize",It,{passive:!0}),"MutationObserver"in window){const s=new MutationObserver(()=>{A()});C(".cookie-banner, #cookieBanner").forEach(u=>{s.observe(u,{attributes:!0,childList:!0,subtree:!0})})}if(typeof ResizeObserver<"u"){const s=new ResizeObserver(()=>{A()});s.observe(i),s.observe(l)}typeof a.addEventListener=="function"?a.addEventListener("change",()=>O({preserveVisibility:!1})):typeof a.addListener=="function"&&a.addListener(()=>O({preserveVisibility:!1})),window.__vildaDockUpdate=s=>{if(s==="browser-ui-resize"){ae(!1),Bt();return}R(),A()},window.__vildaDockSyncMode=O,O({preserveVisibility:!1}),window.setTimeout(()=>O({preserveVisibility:!0}),250),window.setTimeout(()=>O({preserveVisibility:!0}),1200),window.setTimeout(pe,0)}const Lt=1;function Rn(){try{const e=G(),t=e&&typeof e.readPreferenceJSON=="function"?e.readPreferenceJSON("WAGAIWZROST_STATE",{}):{};return t&&typeof t=="object"&&!Array.isArray(t)?t:{}}catch{return{}}}function Et(){const e=Rn(),t=Number(e?.schemaVersion??0);if(t===Lt)return;let n={...e};t<=0&&n.height_cm&&!n.height&&(n.height=n.height_cm,delete n.height_cm),n.schemaVersion=Lt;try{const o=G();o&&typeof o.writePreferenceJSON=="function"&&o.writePreferenceJSON("WAGAIWZROST_STATE",n,{force:!0})}catch(o){console.warn("State migration could not be persisted",o)}}function Pn(){if(document.getElementById("ww-sw-update-banner-styles"))return;const e=document.createElement("style");e.id="ww-sw-update-banner-styles",e.textContent=`
      @keyframes wwHelpPulsePurple {
        0% {
          box-shadow: 0 0 0 0 rgba(153, 0, 255, 0.26);
        }
        70% {
          box-shadow: 0 0 0 10px rgba(153, 0, 255, 0.08);
        }
        100% {
          box-shadow: 0 0 0 0 rgba(153, 0, 255, 0);
        }
      }

      #sw-update-confirmation {
        position: fixed;
        top: calc(env(safe-area-inset-top, 0px) + 12px);
        left: 50%;
        transform: translateX(-50%);
        z-index: 2147483000;
        box-sizing: border-box;
        width: max-content;
        max-width: calc(100% - 24px);
        overflow-wrap: anywhere;
        pointer-events: none;
        background: #095e5c;
        color: white;
        border-radius: 12px;
        padding: 12px 16px;
        font-size: 14px;
        box-shadow: 0 6px 24px #00283024;
      }

      #sw-update-banner {
        box-sizing: border-box;
        flex-wrap: wrap;
        row-gap: .65rem;
      }

      #sw-update-banner .ww-sw-update-banner__ico {
        flex: 0 0 auto;
        width: 34px;
        height: 34px;
        border-radius: 50%;
        background: #E0EBFF;
        color: #073F94;
        display: flex;
        align-items: center;
        justify-content: center;
      }

      #sw-update-banner .ww-sw-update-banner__message {
        flex: 1 1 14rem;
        min-width: 0;
        overflow-wrap: anywhere;
        line-height: 1.35;
      }

      #sw-update-banner .ww-sw-update-banner__title { display: block; font-size: 14px; color: #0f2b33; }
      #sw-update-banner .ww-sw-update-banner__sub { display: block; font-size: 12.5px; color: #5b6672; margin-top: 1px; }

      #sw-update-banner .ww-sw-update-banner__notes { margin-top: 6px; font-size: 12.5px; color: #5b6672; }
      #sw-update-banner .ww-sw-update-banner__notes > summary { cursor: pointer; color: #00838d; font-weight: 600; list-style: none; }
      #sw-update-banner .ww-sw-update-banner__notes > summary::-webkit-details-marker { display: none; }
      #sw-update-banner .ww-sw-update-banner__notes ul { margin: 5px 0 0; padding-left: 1.1rem; }
      #sw-update-banner .ww-sw-update-banner__notes li { margin: 2px 0; }

      #sw-update-banner .ww-sw-update-banner__actions {
        display: flex;
        gap: .5rem;
        flex: 0 0 auto;
        align-items: center;
        margin-left: auto;
      }

      #sw-update-banner #sw-refresh {
        position: relative;
        isolation: isolate;
        overflow: visible;
        white-space: normal;
        min-width: 0;
      }

      #sw-update-banner #sw-refresh::after {
        content: "";
        position: absolute;
        inset: 0;
        border-radius: inherit;
        border: 1.5px solid rgba(153, 0, 255, 0.72);
        box-shadow: 0 0 0 0 rgba(153, 0, 255, 0);
        pointer-events: none;
      }

      #sw-update-banner #sw-refresh.ww-sw-refresh--pulse::after {
        animation: wwHelpPulsePurple 1.333333s ease-in-out infinite;
      }

      @media (max-width: 560px) {
        #sw-update-banner {
          align-items: stretch;
        }

        #sw-update-banner .ww-sw-update-banner__actions {
          width: 100%;
          align-items: stretch;
        }

        #sw-update-banner .ww-sw-update-banner__actions #sw-refresh { flex-grow: 1.6; }

        #sw-update-banner .ww-sw-update-banner__actions .btn {
          flex: 1 1 0;
          display: inline-flex;
          align-items: center;
          justify-content: center;
        }
      }

      @media (prefers-reduced-motion: reduce) {
        #sw-update-banner #sw-refresh.ww-sw-refresh--pulse::after {
          animation: none;
        }
      }
    `,document.head.appendChild(e)}function zn(e,t,n){const o=D(),r=t&&t.reason?String(t.reason):"service-worker-update-banner";if(o.updateBannerShowRequestCount+=1,o.updateBannerLastReason=r,document.getElementById("sw-update-banner")){o.updateBannerDuplicateRequestCount+=1,o.updateBannerActive=!0;return}Pn();const i=document.createElement("div");i.id="sw-update-banner",i.dataset||(i.dataset={}),i.dataset.vildaSwUpdateBannerStep=ie,i.setAttribute("role","alert"),i.setAttribute("aria-live","polite"),i.setAttribute("aria-atomic","true"),i.style.cssText=`
      position:fixed;
      top:calc(env(safe-area-inset-top, 0px) + 0.75rem);
      left:50%;
      transform:translateX(-50%);
      width:min(540px, calc(100% - 1.5rem));
      z-index:2147483000;
      padding:12px 14px;
      border-radius:.75rem;
      box-shadow:0 10px 30px rgba(0,0,0,.15);
      background:#fff;
      display:flex;
      gap:12px;
      align-items:center;
      font-size:1rem;
    `;var l=t&&Array.isArray(t.notes)?t.notes.filter(function(w){return typeof w=="string"&&w.trim()}):null;function a(w){return String(w).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;")}var d=l&&l.length?'<details class="ww-sw-update-banner__notes"><summary>Co nowego</summary><ul>'+l.map(function(w){return"<li>"+a(w)+"</li>"}).join("")+"</ul></details>":"";Z(i,`
      <span class="ww-sw-update-banner__ico" aria-hidden="true"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12"/><path d="M7 11l5 5 5-5"/><path d="M5 21h14"/></svg></span>
      <span class="ww-sw-update-banner__message">
        <span class="ww-sw-update-banner__title"><strong>Dost\u0119pna nowa wersja aplikacji</strong></span>
        <span class="ww-sw-update-banner__sub" data-update-versions></span>
        <span class="ww-sw-update-banner__sub" data-update-explanation></span>
        ${d}
      </span>
      <div class="ww-sw-update-banner__actions">
        <button id="sw-refresh" type="button" class="btn ww-sw-refresh--pulse" data-vilda-sw-update-action="refresh" aria-label="Zaktualizuj aplikacj\u0119 do najnowszej wersji">Aktualizuj</button>
        <button id="sw-dismiss" type="button" class="btn" style="opacity:.8" data-vilda-sw-update-action="dismiss" aria-label="Od\u0142\xF3\u017C aktualizacj\u0119 aplikacji na p\xF3\u017Aniej">P\xF3\u017Aniej</button>
      </div>
    `,"ios26-ui:bar"),document.body.appendChild(i),o.updateBannerShowCount+=1,o.updateBannerActive=!0,o.updateBannerPendingReload=!1,o.updateBannerLastAction="shown";const c=i.querySelector("#sw-refresh"),p=i.querySelector("#sw-dismiss"),k=w=>{o.updateBannerActive&&(o.updateBannerActive=!1,o.updateBannerRemoveCount+=1,o.updateBannerLastAction=w||o.updateBannerLastAction||"removed")};c?.addEventListener("click",async()=>{
      o.updateBannerRefreshClickCount+=1;
      if(o.updateBannerPendingReload){o.updateBannerDuplicateRefreshClickCount+=1;return}
      o.updateBannerPendingReload=true;
      o.updateBannerRefreshHandledCount+=1;
      o.updateBannerLastAction="refresh";
      c.setAttribute("aria-busy","true");
      c.setAttribute("disabled","disabled");
      c.textContent="Aktualizuj\u0119\u2026";
      p?.setAttribute("disabled","disabled");
      const accepted=await e();
      o.updateBannerRefreshPostedSkipWaiting=accepted;
      if(!accepted)return;
      // Only a confirmed activation can arm the fallback reload.
      var b=function(){
        if(!o.reloadedAfterControllerChange){
          o.reloadedAfterControllerChange=true;
          o.updateBannerWatchdogReloadCount=(o.updateBannerWatchdogReloadCount||0)+1;
          if(!reloadForServiceWorkerUpdate("update-banner-watchdog"))o.reloadedAfterControllerChange=false;
        }
      };
      setTimeout(() => {
        // A slow activation must never reload the same cached page.
        if (navigator.serviceWorker.controller === t.prompt.worker) b();
      }, 2500);
    }),p?.addEventListener("click",()=>{if(o.updateBannerDismissClickCount+=1,!o.updateBannerActive){o.updateBannerDuplicateDismissClickCount+=1;return}if(o.updateBannerDismissHandledCount+=1,k("dismiss"),typeof i.remove=="function"&&i.remove(),typeof n=="function")try{n()}catch{}})}function Tt(){if(document.getElementById("ww-sw-update-indicator-styles"))return;const e=document.createElement("style");e.id="ww-sw-update-indicator-styles",e.textContent=`
      @keyframes wwUpdIndPulse { 0%{box-shadow:0 0 0 0 rgba(14,133,127,.30)} 70%{box-shadow:0 0 0 7px rgba(14,133,127,.04)} 100%{box-shadow:0 0 0 0 rgba(14,133,127,0)} }
      @keyframes wwUpdDotPulse { 0%,100%{ transform:scale(1); opacity:1; } 50%{ transform:scale(1.22); opacity:.78; } }
      #sw-update-indicator{ position:fixed; top:calc(env(safe-area-inset-top,0px) + .6rem); right:.75rem; z-index:2147483000; width:36px; height:36px; border-radius:50% !important; border:0.5px solid #cfe2e5 !important; background:#fff !important; color:#0e857f !important; display:flex; align-items:center; justify-content:center; cursor:pointer; box-shadow:0 4px 14px rgba(0,40,48,.14); animation:wwUpdIndPulse 1.6s ease-in-out infinite; -webkit-backdrop-filter:none !important; backdrop-filter:none !important; }
      #sw-update-indicator .ww-upd-ind__dot{ position:absolute; top:-1px; right:-1px; width:11px; height:11px; border-radius:50%; background:#0e857f !important; border:2px solid #fff; transform-origin:center; animation:wwUpdDotPulse 1.7s ease-in-out infinite; }
      /* FIX: w niekt\xF3rych motywach inline-SVG kolapsowa\u0142 do width:0 (atrybut width
         by\u0142 nadpisywany), przez co k\xF3\u0142ko wygl\u0105da\u0142o na puste. Wymuszamy wymiary. */
      #sw-update-indicator svg{ width:19px !important; height:19px !important; flex:0 0 auto !important; display:block; }
      #sw-update-popover{ position:fixed; top:calc(env(safe-area-inset-top,0px) + .6rem + 44px); right:.75rem; width:270px; max-width:calc(100vw - 1.5rem); z-index:2147483000; background:#fff; border:0.5px solid #cfe2e5; border-radius:12px; box-shadow:0 12px 30px rgba(0,40,48,.18); padding:12px 13px; font-size:1rem; }
      #sw-update-popover .ww-upd-pop__t{ font-size:14px; font-weight:500; color:#0f2b33; }
      #sw-update-popover .ww-upd-pop__s{ font-size:12.5px; color:#5b6672; margin-top:2px; line-height:1.4; overflow-wrap:anywhere; }
      #sw-update-popover .ww-upd-pop__notes{ margin-top:10px; font-size:12.5px; color:#5b6672; }
      #sw-update-popover .ww-upd-pop__notes>summary{ cursor:pointer; color:#00838d; font-weight:600; list-style:none; }
      #sw-update-popover .ww-upd-pop__notes>summary::-webkit-details-marker{ display:none; }
      #sw-update-popover .ww-upd-pop__notes ul{ margin:6px 0 0; padding-left:1.05rem; }
      #sw-update-popover .ww-upd-pop__notes li{ margin:3px 0; }
      #sw-update-popover .ww-upd-pop__upd{ margin-top:10px; border:0; border-radius:8px; background:#0e857f !important; color:#fff !important; font-weight:500; font-size:13px; padding:8px 16px; cursor:pointer; -webkit-backdrop-filter:none !important; backdrop-filter:none !important; }
      @media (prefers-reduced-motion: reduce){ #sw-update-indicator, #sw-update-indicator .ww-upd-ind__dot{ animation:none; } }
    `,document.head.appendChild(e)}function _t(){try{for(var e=document.querySelectorAll('header, [role="banner"], .app-header, .app-shell__header, .topbar, .vilda-header, .site-header'),t=0,n=0;n<e.length;n++){var o=e[n].getBoundingClientRect();o.top<=6&&o.height>0&&o.width>window.innerWidth*.5&&o.bottom>t&&(t=o.bottom)}if(t>0)return Math.round(t+8)}catch{}return 64}function Dn(e,t){const n=D();if(n.updateIndicatorOnReload=typeof e=="function"?e:n.updateIndicatorOnReload,n.updateIndicatorNotes=t&&Array.isArray(t.notes)?t.notes:n.updateIndicatorNotes||null,document.getElementById("sw-update-indicator")){n.updateIndicatorActive=!0;return}Tt();const o=document.createElement("button");o.id="sw-update-indicator",o.type="button",o.setAttribute("aria-label","Dost\u0119pna aktualizacja aplikacji \u2014 kliknij, aby zaktualizowa\u0107"),Z(o,'<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="#0e857f" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12"/><path d="M7 11l5 5 5-5"/><path d="M5 21h14"/></svg><span class="ww-upd-ind__dot"></span>',"ios26-ui:upd-ind"),document.body.appendChild(o);try{o.style.top=_t()+"px"}catch{}n.updateIndicatorReposBound||(n.updateIndicatorReposBound=!0,window.addEventListener("resize",function(){var d=document.getElementById("sw-update-indicator");if(d)try{d.style.top=_t()+"px"}catch{}})),n.updateIndicatorActive=!0;function r(){const d=document.getElementById("sw-update-popover");d&&typeof d.remove=="function"&&d.remove(),document.removeEventListener("click",i,!0)}function i(d){const c=document.getElementById("sw-update-popover");c&&!c.contains(d.target)&&d.target!==o&&!o.contains(d.target)&&r()}function l(d){return String(d).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;")}function a(){if(document.getElementById("sw-update-popover")){r();return}Tt();const d=Array.isArray(n.updateIndicatorNotes)?n.updateIndicatorNotes.filter(function(b){return typeof b=="string"&&b.trim()}):typeof Ze=="function"?Ze():null,c=d&&d.length?'<details class="ww-upd-pop__notes"><summary>Co nowego</summary><ul>'+d.map(function(b){return"<li>"+l(b)+"</li>"}).join("")+"</ul></details>":"",p=document.createElement("div");p.id="sw-update-popover",p.setAttribute("role","dialog"),p.setAttribute("aria-label","Dost\u0119pna nowa wersja aplikacji"),Z(p,'<div class="ww-upd-pop__t">Dost\u0119pna nowa wersja</div><div class="ww-upd-pop__s" data-update-versions></div><div class="ww-upd-pop__s" role="status" data-update-explanation></div>'+c+'<button id="sw-ind-refresh" type="button" class="ww-upd-pop__upd" aria-label="Zaktualizuj aplikacj\u0119 do najnowszej wersji">Aktualizuj</button>',"ios26-ui:upd-pop"),document.body.appendChild(p);try{var k=o.getBoundingClientRect();p.style.top=Math.round(k.bottom+8)+"px"}catch{}renderUpdateFeedback(t.prompt);const w=p.querySelector("#sw-ind-refresh");w&&w.addEventListener("click",function(){w.setAttribute&&(w.setAttribute("aria-busy","true"),w.setAttribute("disabled","disabled"));const b=n.updateIndicatorOnReload;if(typeof b=="function")try{b()}catch{}}),setTimeout(function(){document.addEventListener("click",i,!0)},0)}n.removeUpdatePopover=r;o.addEventListener("click",function(d){d.stopPropagation(),a()})}const ie="8O-11k",ke="1.1.0";function Je(){return typeof WeakSet=="function"?new WeakSet:[]}function Se(e,t){return!e||!t?!1:typeof e.has=="function"?e.has(t):e.indexOf(t)!==-1}function Xe(e,t){!e||!t||Se(e,t)||(typeof e.add=="function"?e.add(t):e.push(t))}function D(){const e=window||{};return e.__vildaServiceWorkerClientLifecycle||(e.__vildaServiceWorkerClientLifecycle={step:ie,version:ke,registrationPromise:null,registrationAttempted:!1,registrationSucceeded:!1,registrationFailed:!1,registrationRequestCount:0,lastScope:null,lastError:null,updatefoundListenerCount:0,statechangeListenerCount:0,waitingPromptCount:0,skipWaitingMessageCount:0,updateBannerShowRequestCount:0,updateBannerShowCount:0,updateBannerDuplicateRequestCount:0,updateBannerRefreshClickCount:0,updateBannerRefreshHandledCount:0,updateBannerDuplicateRefreshClickCount:0,updateBannerRefreshPostedSkipWaiting:!1,updateBannerDismissClickCount:0,updateBannerDismissHandledCount:0,updateBannerDuplicateDismissClickCount:0,updateBannerRemoveCount:0,updateBannerActive:!1,updateBannerPendingReload:!1,updateBannerLastAction:null,updateBannerLastReason:null,controllerchangeListenerRegistered:!1,controllerchangeHandledCount:0,reloadedAfterControllerChange:!1,controllerchangeFirstClaimCount:0,controllerchangeHadControllerAtStart:null,updatefoundRegistrations:Je(),statechangeWorkers:Je(),promptedWorkers:Je()}),e.__vildaServiceWorkerClientLifecycle}function Ce(){const e=D();return{step:ie,version:ke,readOnly:!0,registeredServiceWorkerFromSnapshot:!1,postedSkipWaitingFromSnapshot:!1,reloadedPageFromSnapshot:!1,registrationAttempted:!!e.registrationAttempted,registrationSucceeded:!!e.registrationSucceeded,registrationFailed:!!e.registrationFailed,registrationRequestCount:e.registrationRequestCount||0,lastScope:e.lastScope||null,lastError:e.lastError||null,updatefoundListenerCount:e.updatefoundListenerCount||0,statechangeListenerCount:e.statechangeListenerCount||0,waitingPromptCount:e.waitingPromptCount||0,skipWaitingMessageCount:e.skipWaitingMessageCount||0,updateBannerShowRequestCount:e.updateBannerShowRequestCount||0,updateBannerShowCount:e.updateBannerShowCount||0,updateBannerDuplicateRequestCount:e.updateBannerDuplicateRequestCount||0,updateBannerRefreshClickCount:e.updateBannerRefreshClickCount||0,updateBannerRefreshHandledCount:e.updateBannerRefreshHandledCount||0,updateBannerDuplicateRefreshClickCount:e.updateBannerDuplicateRefreshClickCount||0,updateBannerRefreshPostedSkipWaiting:!!e.updateBannerRefreshPostedSkipWaiting,updateBannerDismissClickCount:e.updateBannerDismissClickCount||0,updateBannerDismissHandledCount:e.updateBannerDismissHandledCount||0,updateBannerDuplicateDismissClickCount:e.updateBannerDuplicateDismissClickCount||0,updateBannerRemoveCount:e.updateBannerRemoveCount||0,updateBannerActive:!!e.updateBannerActive,updateBannerPendingReload:!!e.updateBannerPendingReload,updateBannerLastAction:e.updateBannerLastAction||null,updateBannerLastReason:e.updateBannerLastReason||null,controllerchangeListenerRegistered:!!e.controllerchangeListenerRegistered,controllerchangeHandledCount:e.controllerchangeHandledCount||0,reloadedAfterControllerChange:!!e.reloadedAfterControllerChange,controllerchangeFirstClaimCount:e.controllerchangeFirstClaimCount||0,controllerchangeHadControllerAtStart:e.controllerchangeHadControllerAtStart==null?null:!!e.controllerchangeHadControllerAtStart,controllerchangeFirstClaimNoReloadGuard:!0,singletonRegistrationGuard:!0,duplicateUpdatefoundListenerGuard:!0,duplicateStatechangeListenerGuard:!0,duplicateWaitingPromptGuard:!0,controllerchangeReloadGuard:!0,updateBannerSingletonGuard:!0,updateBannerAccessibleAlert:!0,updateBannerButtonTypeGuard:!0,updateBannerAriaLabelGuard:!0,updateBannerRefreshSinglePostGuard:!0,updateBannerDismissNoSkipWaitingGuard:!0}}window.VildaServiceWorkerClientLifecycle=window.VildaServiceWorkerClientLifecycle||{},window.VildaServiceWorkerClientLifecycle.step=ie,window.VildaServiceWorkerClientLifecycle.version=ke,window.VildaServiceWorkerClientLifecycle.updateUxStep=ie,window.VildaServiceWorkerClientLifecycle.updateUxVersion=ke,window.VildaServiceWorkerClientLifecycle.getSnapshot=Ce,window.VildaServiceWorkerClientLifecycle.getUpdateUxSnapshot=Ce,window.vildaGetServiceWorkerClientLifecycleSnapshot=Ce,window.vildaGetServiceWorkerUpdateUxSnapshot=Ce;
// BEGIN VILDA UPDATE WORK
// A saved card and a draft without a patient ID both belong to the current
// tab. Inspect the live forms without saving, allocating a visit or asking
// for confirmation. Inactive panes may still own editors or lab results.
function updateWorkPending(root, work = {}) {
  function statusReason(state) {
    if (state === 'saving') return 'zapis';
    if (state === 'error') return 'blad-zapisu';
    if (state === 'dirty' || state === 'new_patient') return 'formularz';
    return state === 'saved' ? 'praca' : 'niegotowa';
  }
  function pending(win, frame) {
    const doc = win.document;
    if (doc.readyState !== 'complete' ||
        win.__vildaPersistRestoring || win.__vildaLustroWpis || win.VildaDobAge?.restorePending?.() ||
        win.VildaAuthUI?.isBootReady?.() === false) return 'wczytywanie';
    if (win.VildaShell?.isMenuSaving?.() || win.VildaLabPinResult?.isSaving?.()) return 'zapis';

    const home = win.VildaHomeGabinet, visit = win.VildaHomeEncounter?.state(null);
    if (home?.isRapidIntake?.() || home?.hasRapidDraft?.()) return 'szybka-sciezka';
    if (home?.getHeaderPatient?.() || visit?.busy || visit?.visitId || visit?.requiresLatest ||
        visit && visit.mode !== 'browse') return 'praca';
    if (home?.getVisibleFormContext?.() === 'preparing') return 'niegotowa';
    if (win.VildaHomePatientNative?.hasOpenInlineEditor?.() ||
        doc.querySelector('dialog[open],.vilda-edit2,[data-vhome-screen="registration"],[data-pne-dirty="1"],' +
        '#noteEditorOverlay.is-open,#tzNewTermOverlay,#tzWlOverlay,#tzEpOverlay,#tzWlBatchOverlay,' +
        '#tzNoteEditorOverlay,#tzNewListOverlay,#vilda-epicrisis-overlay,.vilda-patient-note-editor-overlay')) return 'edytor';

    const lab = win.VildaLabClearState;
    if (lab || doc.getElementById('labPackageCard')) {
      const state = lab?.read?.();
      if (state === 'pending') return 'lab-wynik';
      if (state !== 'ready') return 'lab';
    }
    if (win.ClcrVisitSave?.hasUnsavedMeasurement?.()) return 'klirens';

    const data = win.VildaDataImportExport, status = win.VildaSaveStatusIndicator;
    if (data?.isSaveUserDataPending?.()) return 'zapis';
    if (data?.hasRejectedSaveRetry?.() || data?.hasUnconfirmedMainSessionWrite?.()) return 'blad-zapisu';
    if (data?.isMainSessionRestorePending?.()) return 'wczytywanie';
    if (data?.isCurrentAnonymousFile?.()) return 'formularz';
    const state = status && status.getState();
    // A previous patient's saved form is still a blocker. Only the shell
    // can confirm it is safe to remove when an update is actually waiting.
    if (frame?.hidden && win._vildaCurrentPatientId && data && state === 'saved' &&
        !root.VildaGuestMode && !win.VildaGuestMode) {
      if (frame.title === 'DocPro') return 'docpro';
      if (frame.title === 'Kalkulator klirensu') return 'klirens-panel';
    }
    if (win._vildaCurrentPatientId) return 'praca';
    if (status && state !== 'hidden') return statusReason(state);
    if (!data) return doc.getElementById('clearAllDataBtn') || doc.getElementById('clcrForm') ? 'niegotowa' : null;
    if (['firstName','lastName','dobInput','age','ageMonths','weight','height'].some(id => doc.getElementById(id)?.value?.trim())) return 'formularz';
    const readiness = data.getSaveReadiness();
    // A pane that started before the host entered guest mode may still
    // report a locked vault. Inspect its actual anonymous form as well.
    if (readiness.reason === 'guest' ||
        (win !== root && root.VildaGuestMode === true && readiness.reason === 'vault-locked')) {
      // The status indicator is always hidden for a guest. Ignore preferences
      // and the independent renal calculator's defaults on a blank form.
      const current = data.captureCurrentUserDataReadOnly();
      if (!current) return 'niegotowa';
      const snapshot = {...current};
      for (const key of ['doctor','zscore','bpDataToggle','bisphos','clcr','steroid']) delete snapshot[key];
      return data.hasMeaningfulMainSessionData(snapshot) ? 'formularz' : null;
    }
    if (!readiness.ready) return 'niegotowa';
    const decision = status?.getCurrentDecision();
    if (!decision?.ready) return 'niegotowa';
    return decision.state === 'hidden' ? null : statusReason(decision.state);
  }
  function scan() {
    const storage = root.sessionStorage;
    if (['vildaCurrentPatientId','vilda:openEncounter','vilda:pendingPatientLoad','vilda:docproVisit']
        .some(key => storage.getItem(key))) return 'praca';
    if (storage.getItem('vilda:rapidDraft')) return 'szybka-sciezka';
    const session = root.VildaPersistence?.readMainSession?.();
    const user = session?.user;
    if (session?.patientId || session?.visit?.patientId) return 'praca';
    if (session?.name || user?.firstName || user?.lastName || user?.dobISO ||
        user?.weight || user?.height || user?.age != null && user.age !== '') return 'formularz';

    const reason = pending(root);
    if (reason) return reason;
    const panes = root.document.getElementById('appPanes');
    if (!panes) return null;
    const frames = panes.querySelectorAll('iframe.app-pane');
    let active = false, candidate = null;
    for (const frame of frames) {
      const win = frame.contentWindow;
      if (!win || !frame.contentDocument || win.document !== frame.contentDocument) return 'niegotowa';
      if (win.document.readyState !== 'complete') return 'wczytywanie';
      if (!win.document.documentElement.classList.contains('vilda-embedded')) return 'niegotowa';
      const reason = pending(win, frame);
      if (reason === 'docpro' || reason === 'klirens-panel') {
        if (!candidate) candidate = { frame, reason };
      } else if (reason) return reason;
      if (!frame.hidden) active = true;
    }
    if (!active) return 'niegotowa';
    if (candidate) { work.frame = candidate.frame; return candidate.reason; }
    return null;
  }
  try {
    work.reason = scan();
  } catch {
    work.reason = 'niegotowa';
  }
  return !!work.reason;
}
// END VILDA UPDATE WORK

// P-AKTUALIZACJA-BEZ-PACJENTA. Only the top window owns the prompt. A worker
// checks all open app windows before activation, even for an older caller.
const updateLifecycle = window.VildaServiceWorkerClientLifecycle;
let updatePrompt = null;
function Bab_widoczny(element) {
  return !!element && window.getComputedStyle(element).display !== 'none';
}
function localUpdateReasons(work = {}) {
  const reasons = [];
  try {
    if (document.documentElement.classList.contains('vilda-auth-locked') ||
        Bab_widoczny(document.querySelector('.vilda-auth-root')) ||
        [...document.querySelectorAll('iframe.app-pane')].some(frame =>
          frame.contentDocument?.body?.classList.contains('vilda-auth-embedded-open'))) reasons.push('logowanie');
    if (window.VildaSyncIntegration?.isStartupSyncInProgress?.()) reasons.push('start-synchronizacji');
    if (window.VildaNoweUrzadzenie?.czyAktywne?.()) reasons.push('nowe-urzadzenie');
    if (window.VildaPrzerwanaPraca?.czyAktywne?.()) reasons.push('przerwana-praca');
    if (Bab_widoczny(document.getElementById('vildaCloudOnlyLoading'))) reasons.push('tryb-chmurowy');
    // A reload keeps one copy of the account, so with more pages waiting it lets them send first.
    if (window.VildaSession?.getUnsentWindows?.().length > 1) reasons.push('wysylanie-zmian');
    if (updateWorkPending(window, work)) reasons.push(work.reason);
  } catch {
    reasons.push('niegotowa');
  }
  return reasons;
}
updateLifecycle.canReloadForUpdate = () => localUpdateReasons().length === 0;
const remoteUpdateReasons = new Set(['inne-okno', 'limit-czasu', 'brak-odpowiedzi']);
updateLifecycle.updateBannerGateReasons = function(expectsWaitingWorker = false) {
  const reasons = localUpdateReasons();
  // Settings can discover a waiting worker in its own frame before the host
  // has attached to the registration. Only the host can handle the click.
  if (!reasons.length && expectsWaitingWorker &&
      (!updatePrompt || updatePrompt.registration.waiting !== updatePrompt.worker)) reasons.push('niegotowa');
  if (!reasons.length && updatePrompt && !updatePrompt.ready) {
    const last = D().updateBannerDeferReasons?.[0];
    reasons.push(remoteUpdateReasons.has(last) ? last : 'sprawdzanie-okien');
  }
  return reasons;
};
if (window.top === window) {
  try {
    navigator.serviceWorker?.addEventListener('message', event => {
      if (event.data?.type !== 'VILDA_UPDATE_IDLE' || !event.ports?.[0]) return;
      const reply = event.ports[0];
      const ready = updateLifecycle.canReloadForUpdate();
      if (!ready || event.source?.state !== 'installed') {
        reply.postMessage(ready);
        return;
      }
      // A pane may start opening a chart during this event. Check again in
      // the next task, without waiting on timers throttled in background tabs.
      const turn = new MessageChannel();
      turn.port1.onmessage = () => {
        turn.port1.close();
        turn.port2.close();
        reply.postMessage(updateLifecycle.canReloadForUpdate());
      };
      turn.port2.postMessage(null);
    });
    // The existing controller may already have a pending update even when
    // register() runs late or fails to refresh the script offline.
    if (navigator.serviceWorker?.controller) {
      navigator.serviceWorker.ready?.then(registration => {
        if (registration.scope === new URL('./', document.baseURI).href) On(registration);
      }).catch(() => { /* register() still has its own listener. */ });
    }
  } catch { /* An unavailable channel cannot authorize a worker. */ }
}

const updateReceiptKey = 'vilda:pendingUpdateVersion';
const validUpdateVersion = value => typeof value === 'string' && /^[0-9A-Za-z][0-9A-Za-z.+_-]{0,63}$/.test(value);
function askUpdateWorker(worker, type, feedback) {
  const version = type === 'VILDA_WERSJA';
  return new Promise(resolve => {
    let channel, timer;
    function finish(result) {
      clearTimeout(timer);
      channel?.port1.close();
      resolve(result);
    }
    try {
      channel = new MessageChannel();
      timer = setTimeout(() => finish(null), version ? 2000 : 3500);
      channel.port1.onmessage = ({ data }) => {
        if (version) finish(data?.type === type && validUpdateVersion(data.wersja) ? data.wersja : null);
        else {
          const valid = data?.type === 'VILDA_UPDATE_RESULT';
          if (feedback && valid && data.timedOut === true) feedback.reason = 'limit-czasu';
          finish(valid && data.allowed === true && data.timedOut !== true);
        }
      };
      channel.port1.onmessageerror = () => finish(version ? null : false);
      const request = {type};
      if (feedback) request.reportTimeout = true;
      if (type === 'SKIP_WAITING' && Number.isFinite(globalThis.performance?.timeOrigin)) {
        request.requestedAt = performance.timeOrigin + performance.now();
      }
      worker.postMessage(request, [channel.port2]);
    } catch {
      finish(version ? null : false);
    }
  });
}

// controllerchange can precede the reply to SKIP_WAITING. Only the next
// document in this tab can confirm which version actually serves it.
function markUpdateTarget(version) {
  try {
    if (version) window.sessionStorage.setItem(updateReceiptKey, version);
    else window.sessionStorage.removeItem(updateReceiptKey);
  } catch { /* Optional feedback must not affect the safety checks. */ }
}

async function confirmUpdateVersion() {
  let expected;
  try {
    expected = window.sessionStorage.getItem(updateReceiptKey);
    if (!expected) return;
    window.sessionStorage.removeItem(updateReceiptKey);
  } catch { return; }
  const controller = navigator.serviceWorker?.controller;
  if (!controller || !validUpdateVersion(expected)) return;
  const current = await askUpdateWorker(controller, 'VILDA_WERSJA');
  if (current !== expected || controller !== navigator.serviceWorker.controller) return;
  Pn();
  const notice = document.createElement('div');
  notice.id = 'sw-update-confirmation';
  notice.setAttribute('role', 'status');
  document.body.appendChild(notice);
  notice.textContent = 'Zaktualizowano aplikację do wersji ' + current;
  setTimeout(() => notice.remove(), 8000);
}
if (window.top === window) {
  if (document.readyState === 'complete') confirmUpdateVersion();
  else window.addEventListener('load', confirmUpdateVersion, { once: true });
}

async function readUpdateVersions(prompt) {
  const controller = navigator.serviceWorker.controller;
  const [current, next] = await Promise.all([
    controller && askUpdateWorker(controller, 'VILDA_WERSJA'),
    askUpdateWorker(prompt.worker, 'VILDA_WERSJA'),
  ]);
  if (prompt !== updatePrompt) return;
  prompt.current = controller === navigator.serviceWorker.controller ? current : null;
  prompt.next = next;
  renderUpdateFeedback(prompt);
}

function updateFailureMessage(reason) {
  if (reason === 'limit-czasu') return 'Nie udało się potwierdzić gotowości wszystkich okien na czas. Spróbuj ponownie. Jeśli problem wraca, zapisz pracę i zamknij pozostałe okna aplikacji.';
  if (reason === 'inne-okno') return 'Nie udało się potwierdzić gotowości wszystkich okien. Zapisz pracę i zamknij pozostałe karty oraz okna aplikacji.';
  if (reason === 'brak-odpowiedzi') return 'Aplikacja nie potwierdziła aktualizacji. Zapisz pracę, zamknij wszystkie okna aplikacji i otwórz ją ponownie.';
  if (reason === 'start-synchronizacji') return 'W chwili aktualizacji trwała synchronizacja. Poczekaj na jej zakończenie.';
  if (reason === 'zapis' || reason === 'blad-zapisu') return 'Zapis danych nie był potwierdzony. Sprawdź, czy zmiany zostały zapisane.';
  if (reason === 'praca') return 'Karta pacjenta była otwarta. Przed ponowieniem zapisz pracę i zamknij kartę pacjenta.';
  return 'W tym oknie trwała praca lub aplikacja nie była jeszcze gotowa. Sprawdź zapis zmian i spróbuj ponownie.';
}
updateLifecycle.updateRetryMessage = () => updatePrompt?.failure || '';

function renderUpdateFeedback(prompt) {
  if (prompt !== updatePrompt || prompt.applying) return;
  const versions = 'Obecna wersja ' + (prompt.current || 'nieznana') + ' · Pobrana wersja ' + (prompt.next || 'nieznana');
  const panel = document.getElementById('sw-update-banner') || document.getElementById('sw-update-popover');
  if (!panel) return;
  panel.querySelector('[data-update-versions]').textContent = versions;
  if (!prompt.failure) return;
  const title = 'Aktualizacja wstrzymana';
  panel.querySelector('.ww-sw-update-banner__title strong, .ww-upd-pop__t').textContent = title;
  if (panel.id === 'sw-update-popover') panel.setAttribute('aria-label', title);
  panel.querySelector('[data-update-explanation]').textContent = prompt.failure;
  const retry = panel.querySelector('#sw-refresh, #sw-ind-refresh');
  retry.classList.remove('ww-sw-refresh--pulse');
  retry.textContent = 'Spróbuj ponownie';
  retry.setAttribute('aria-label', 'Spróbuj ponownie zaktualizować aplikację');
  retry.removeAttribute('aria-busy');
  retry.disabled = !prompt.ready;
  panel.querySelector('#sw-dismiss')?.removeAttribute('disabled');
}

async function checkUpdateReadiness(prompt, feedback) {
  // During a rollout the new page may still have the previous controller.
  // An explicit refusal always wins. Only an unsupported protocol may retry
  // with the other worker, which independently checks every open window.
  const worker = prompt.checkWorker || prompt.registration.active || prompt.worker;
  let answer = await askUpdateWorker(worker, 'VILDA_UPDATE_CHECK', feedback);
  if (answer === null && worker !== prompt.worker && prompt === updatePrompt) {
    prompt.checkWorker = prompt.worker;
    answer = await askUpdateWorker(prompt.worker, 'VILDA_UPDATE_CHECK', feedback);
  }
  if (answer === null) feedback.reason = 'brak-odpowiedzi';
  return answer === true;
}

function hideUpdatePrompt() {
  const state = D();
  if (state.updateBannerActive) {
    state.updateBannerDeferredHideCount = (state.updateBannerDeferredHideCount || 0) + 1;
  }
  state.updateBannerActive = state.updateIndicatorActive = false;
  state.removeUpdatePopover?.();
  state.removeUpdatePopover = null;
  for (const id of ['sw-update-indicator', 'sw-update-banner']) document.getElementById(id)?.remove();
}

function stopUpdatePrompt() {
  clearInterval(updatePrompt?.timer);
  updatePrompt = null;
  D().updateBannerPendingReload = false;
  hideUpdatePrompt();
}

// Wait for 1.5 s of quiet. Elapsed time never overrides a busy window.
async function updatePromptTick(prompt) {
  if (prompt !== updatePrompt || prompt.checking || prompt.applying) return;
  if (prompt.worker.state === 'redundant' || prompt.worker.state === 'activated') {
    stopUpdatePrompt();
    return;
  }
  const state = D();
  const work = {};
  let reasons = localUpdateReasons(work);
  // Queries from Settings, the worker and the reload gate remain read-only.
  // Retire at most one pane per tick, then check every remaining pane again.
  if (work.frame && reasons.length === 1 && prompt.worker.state === 'installed' && prompt.registration.waiting === prompt.worker) {
    try {
      const frame = work.frame;
      if (frame.hidden && frame.contentWindow.VildaPanelPacjent?.isPatientOwnershipStale?.() === true &&
          window.VildaShell?.discardSavedPaneForUpdate?.(frame) === true) reasons = localUpdateReasons();
    } catch { /* Keep the blocker if the previous form cannot be verified. */ }
  }
  if (!reasons.length) {
    prompt.checking = true;
    const feedback = {};
    const ready = await checkUpdateReadiness(prompt, feedback);
    prompt.checking = false;
    if (prompt !== updatePrompt || prompt.applying) return;
    reasons = localUpdateReasons();
    if (!ready && !reasons.length) reasons.push(feedback.reason || 'inne-okno');
  }
  state.updateBannerDeferReasons = reasons;
  const wasReady = prompt.ready;
  prompt.ready = !reasons.length;
  // Keep the explanation in place while other windows are checked. Local
  // work, login and sync still take priority over both update controls.
  if (prompt.failure && (state.updateBannerActive || state.updateIndicatorActive) &&
      (prompt.ready || remoteUpdateReasons.has(reasons[0]))) {
    if (wasReady !== prompt.ready) renderUpdateFeedback(prompt);
    return;
  }
  if (!prompt.ready) {
    prompt.quietSince = 0;
    hideUpdatePrompt();
    return;
  }
  if (!prompt.quietSince) prompt.quietSince = Date.now();
  if (Date.now() - prompt.quietSince < 1500 || state.updateBannerActive || state.updateIndicatorActive) return;
  const apply = () => updateLifecycle.requestAppUpdate(prompt.registration, prompt.reason);
  const options = { reason: prompt.reason, notes: Ze(), prompt };
  const later = () => {
    prompt.later = true;
    Dn(apply, options);
  };
  if (prompt.later) later();
  else {
    zn(apply, options, later);
    renderUpdateFeedback(prompt);
  }
}

updateLifecycle.requestAppUpdate = async function(registration, reason) {
  const prompt = updatePrompt, worker = registration?.waiting, state = D();
  if (!prompt || prompt.applying || !worker || worker !== prompt.worker) return false;
  prompt.applying = true;
  const feedback = { reason: 'inne-okno' };
  try {
    // Re-check at click time, including after an asynchronous registration lookup.
    const local = localUpdateReasons();
    if (local.length) {
      feedback.reason = local[0];
      return false;
    }
    await prompt.versions;
    if (updatePrompt !== prompt || registration.waiting !== worker ||
        !await checkUpdateReadiness(prompt, feedback) || updatePrompt !== prompt ||
        registration.waiting !== worker || !updateLifecycle.canReloadForUpdate()) return false;
    state.skipWaitingMessageCount += 1;
    state.lastSkipWaitingReason = reason;
    markUpdateTarget(prompt.next !== prompt.current ? prompt.next : null);
    const accepted = await askUpdateWorker(worker, 'SKIP_WAITING', feedback);
    if (prompt !== updatePrompt) return false;
    if (accepted === true) {
      stopUpdatePrompt();
      return true;
    }
    markUpdateTarget(null);
    if (accepted === null) feedback.reason = 'brak-odpowiedzi';
    return false;
  } finally {
    if (prompt === updatePrompt) {
      prompt.applying = false;
      prompt.ready = false;
      prompt.quietSince = 0;
      state.updateBannerPendingReload = false;
      const local = localUpdateReasons();
      prompt.failure = updateFailureMessage(local[0] || feedback.reason);
      state.updateBannerDeferReasons = local.length ? local : [feedback.reason];
      if (local.length) hideUpdatePrompt();
      else renderUpdateFeedback(prompt);
    }
  }
};

function Mt(registration, worker, reason) {
  if (window.top !== window || !registration || !worker) return;
  const state = D();
  if (Se(state.promptedWorkers, worker)) return;
  Xe(state.promptedWorkers, worker);
  state.waitingPromptCount += 1;
  state.lastWaitingPromptReason = reason;
  state.updateBannerGateRequestCount = (state.updateBannerGateRequestCount || 0) + 1;
  if (localUpdateReasons().length) state.updateBannerDeferredCount = (state.updateBannerDeferredCount || 0) + 1;
  stopUpdatePrompt();
  const prompt = {registration, worker, reason, ready: false, quietSince: 0};
  updatePrompt = prompt;
  state.updateBannerDeferReasons = [];
  prompt.versions = readUpdateVersions(prompt);
  prompt.timer = setInterval(() => updatePromptTick(prompt), 1000);
  updatePromptTick(prompt);
}
function Ze(){try{var e=window&&window.VILDA_UPDATE_NOTES;if(Array.isArray(e)&&e.length)return e.filter(function(t){return typeof t=="string"&&t.trim()})}catch{}return null}
function On(registration) {
  if (!registration || typeof registration.addEventListener !== 'function') return;
  const state = D();
  function observeInstallation() {
    const worker = registration.installing;
    if (!worker || typeof worker.addEventListener !== 'function' || Se(state.statechangeWorkers, worker)) return;
    Xe(state.statechangeWorkers, worker);
    state.statechangeListenerCount += 1;
    worker.addEventListener('statechange', () => {
      if (worker.state === 'installed' && navigator.serviceWorker?.controller) {
        Mt(registration, registration.waiting || worker, 'installed-with-controller');
      }
    });
  }
  if (!Se(state.updatefoundRegistrations, registration)) {
    Xe(state.updatefoundRegistrations, registration);
    state.updatefoundListenerCount += 1;
    registration.addEventListener('updatefound', observeInstallation);
  }
  // Another document may have started installation before register() settled.
  // updatefound is not replayed for a listener added after that event.
  observeInstallation();
  Mt(registration, registration.waiting, 'registration-waiting');
}
// P-PWA-PACJENT: the shell flushes its active pane before quarantining old
// documents. Hidden same-patient forms must not overwrite that draft on unload.
function reloadForServiceWorkerUpdate(reason){
  var host=null;
  try{
    var parent=window.parent;
    if(parent&&parent!==window&&parent.VildaShell&&parent.VildaShell.protokolPanelu>=1
      &&typeof parent.VildaShell.reloadForAppUpdate==="function")host=parent;
    else if(window.VildaShell&&typeof window.VildaShell.reloadForAppUpdate==="function")host=window;
  }catch(error){}
  try{
    if(host)return host.VildaShell.reloadForAppUpdate(reason)!==false;
    if(window.VildaServiceWorkerClientLifecycle?.canReloadForUpdate?.()!==true)return false;
    window.location.reload();
    return true;
  }catch(error){
    D().lastError=error&&error.message?error.message:String(error||"reload-error");
    return false;
  }
}
function In(e){if(!e||typeof e.addEventListener!="function")return;const t=D();if(t.controllerchangeListenerRegistered)return;t.controllerchangeListenerRegistered=!0;let o=!!e.controller;t.controllerchangeHadControllerAtStart=o,e.addEventListener("controllerchange",()=>{const r=o;if(o=!!e.controller,t.controllerchangeHandledCount+=1,!r){t.controllerchangeFirstClaimCount=(t.controllerchangeFirstClaimCount||0)+1;try{Et()}catch(n){t.lastError=n&&n.message?n.message:String(n||"migration-error")}return}if(!t.reloadedAfterControllerChange){t.reloadedAfterControllerChange=!0;try{Et()}catch(n){t.lastError=n&&n.message?n.message:String(n||"migration-error")}if(!reloadForServiceWorkerUpdate("controllerchange"))t.reloadedAfterControllerChange=!1}})}async function Fn(){const e=navigator&&navigator.serviceWorker?navigator.serviceWorker:null;if(!e||typeof e.register!="function")return null;const t=D();return In(e),t.registrationPromise||(t.registrationAttempted=!0,t.registrationRequestCount+=1,t.registrationPromise=(async()=>{try{const n=await e.register("service-worker-kalorii.js");return t.registrationSucceeded=!0,t.registrationFailed=!1,t.lastScope=n&&n.scope?n.scope:null,On(n),Hn(n),n}catch(n){return t.registrationFailed=!0,t.lastError=n&&n.message?n.message:String(n||"Service Worker registration failed"),t.registrationPromise=null,console.warn("Service Worker registration failed",n),null}})()),t.registrationPromise}const Wn=6e4;function Hn(e){const t=D();t.resumeUpdateCheckBound||!e||typeof e.update!="function"||(t.resumeUpdateCheckBound=!0,t.lastResumeUpdateCheckAt=0,document.addEventListener("visibilitychange",()=>{if(document.hidden)return;const n=Date.now();if(!(n-(t.lastResumeUpdateCheckAt||0)<Wn)){t.lastResumeUpdateCheckAt=n;try{e.update().catch(()=>{})}catch{}}},{passive:!0}))}typeof window.vildaOnReady=="function"?window.vildaOnReady("ios26-ui:init-liquid-ui",Ne):document.readyState==="loading"?document.addEventListener("DOMContentLoaded",Ne,{once:!0}):Ne(),function(){var t="vilda-dockdiag",n=null,o=0,r=null,i=[];function l(){var g=new Date;return g.toTimeString().slice(0,8)+"."+("00"+g.getMilliseconds()).slice(-3,-1)}function a(g){i.push(l()+" "+g),i.length>12&&i.shift()}var d=!1,c=null;function p(){if(d)return;d=!0;try{a("sesja@start="+(window.sessionStorage&&window.sessionStorage.getItem("vilda-vault-session-v2")?"JEST":"brak"))}catch{}function g(){var B=window.VildaVault;return!B||typeof B.onUnlock!="function"?!1:(B.onUnlock(function(_){a("UNLOCK trig="+(_&&_.trigger||"?")),b()}),B.onLock(function(_){a("LOCK pow\xF3d="+(_==null?"?":_.reason||_)),b()}),!0)}if(!g())var S=window.setInterval(function(){g()&&window.clearInterval(S)},400);try{var x=new MutationObserver(function(){var B=document.querySelector(".vilda-auth-root");if(B){var _="";try{_=window.getComputedStyle(B).display}catch{return}if(_!==c){c=_;var U=B.querySelector(".vilda-auth-title, .vilda-auth-sheet-title, h2, h1");a(_==="none"?"AUTH ukryty":"AUTH EKRAN: "+(U&&U.textContent||"?").slice(0,22)),b()}}});x.observe(document.body,{attributes:!0,subtree:!0,attributeFilter:["style"]})}catch{}}function k(){return document.getElementById("mobileBottomDock")}function w(){var g=k();if(!g)return["BRAK #mobileBottomDock w tym dokumencie"+(document.documentElement.classList.contains("vilda-embedded")?" (panel-iframe \u2014 dock \u017Cyje w shellu)":""),"\u2014 log zmian \u2014"].concat(i).join(`
`);var S=null;try{S=window.getComputedStyle(g)}catch{}var x=g.getBoundingClientRect(),B=window.visualViewport,_=(document.body.className.match(/[a-z-]*dock[a-z-]*/gi)||[]).join(" "),U=(g.className||"").replace("mobile-bottom-dock","").trim()||"(czyste)",re=!g.hidden&&S&&S.display!=="none"&&S.visibility!=="hidden"&&parseFloat(S.opacity||"1")>.05&&x.height>0&&x.top<(window.innerHeight||1);return["DOCK klasy: "+U+(g.hidden?" [hidden]":""),"css: op="+(S?S.opacity:"?")+" disp="+(S?S.display:"?")+" tr="+(S?String(S.transform).slice(0,28):"?"),"rect: top="+Math.round(x.top)+" h="+Math.round(x.height)+" | inH="+window.innerHeight+" vv="+(B?Math.round(B.height):"-")+" scrY="+Math.round(window.scrollY||0),"body: "+(_||"(brak klas dock)"),"WERDYKT: wg stanu powinien by\u0107 "+(re?"WIDOCZNY \u2014 je\u015Bli go nie wida\u0107, to compositor iOS":"SCHOWANY (klasa/geometria)"),"\u2014 log zmian \u2014"].concat(i).join(`
`)}function b(){n&&(n.textContent=w())}function T(){if(!n){n=document.createElement("div"),n.id="vildaDockDiag",n.style.cssText="position:fixed;top:0;left:0;right:0;z-index:2147483000;background:rgba(10,20,24,0.92);color:#9fe1cb;font:10px/1.45 ui-monospace,Menlo,monospace;padding:6px 8px;pointer-events:none;white-space:pre-wrap;word-break:break-all;",document.body.appendChild(n);var g=k();g&&typeof MutationObserver=="function"&&(r=new MutationObserver(function(S){S.forEach(function(x){x.attributeName==="class"?a("class\u2192 "+((g.className||"").replace("mobile-bottom-dock","").trim()||"(czyste)")):a(x.attributeName+" zmienione")}),b()}),r.observe(g,{attributes:!0,attributeFilter:["class","style","hidden"]})),a("diag START"),p(),o=window.setInterval(b,400),b()}}function j(){if(o&&(window.clearInterval(o),o=0),r){try{r.disconnect()}catch{}r=null}if(n){try{n.remove()}catch{}n=null}i=[]}function z(){try{return window.localStorage.getItem(t)==="1"}catch{return!1}}function X(g){try{window.localStorage.setItem(t,g?"1":"0")}catch{}}var F=0,W=0;document.addEventListener("click",function(g){var S=g.target;if(!(!S||!S.closest)&&S.closest(".chrome-mobile-brand-bar, .chrome-brand, .vilda-auth-brand")&&(F+=1,window.clearTimeout(W),W=window.setTimeout(function(){F=0},1800),F>=5)){F=0;var x=!z();X(x),x?T():j()}},!0),document.readyState==="loading"?document.addEventListener("DOMContentLoaded",function(){z()&&T()},{once:!0}):z()&&T()}()})();
