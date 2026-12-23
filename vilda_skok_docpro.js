/* P-GH-DO-KARTY 5b (decyzja właściciela 2026-12-13, „Pierwszy krok 5b”): odbiornik skoku z Karty pacjenta do DocPro.
   Do 2026-12-22 część monitora GH (gh_therapy_monitor.js); osobny plik, żeby skok do leczenia otyłości działał także bez
   tego monitora (etap 5b zdejmuje go ze strony). Kod odbiornika przeniesiony bez zmian.
   Karta zapisuje zaszyfrowany zamiar w sessionStorage „vilda:gh-jump” (VildaUiIntents, vilda_ui_intents.js) i przechodzi do
   DocPro albo — gdy jest otwarta nad DocPro — woła window.vildaGhJumpConsumeSoon. Tutaj, po odtworzeniu sesji: strażnik
   niezapisanych zmian, wczytanie pacjenta i przejście do miejsca w monitorze.
   • obesity — skok do leczenia otyłości (vilda_cykle_leczenia.js → window.obesityTherapyMonitorSkok w obesity_therapy_monitor.js);
   • ghPointId — dawny skok do punktu GH (→ window.ghTherapyMonitorSkok w gh_therapy_monitor.js). Od 5a nikt go nie wysyła:
     skoki do punktu GH otwierają Kartę pacjenta. Ta gałąź zniknie razem z monitorem GH.
   Zasady: docs/clinical/ALGORITHMS.md, P-NOTATKI-3 (G27b, G27c), P-OTYLOSC-SKOK. */
(function () {
  /* Wiersz punktu rysuje i podświetla monitor GH; bez niego (nie ma go na stronie) nie ma dokąd przewijać. */
  function _scrollToGhPoint(id) {
    return typeof window.ghTherapyMonitorSkok === 'function' ? window.ghTherapyMonitorSkok(id) : false;
  }
  // A GH navigation intent waits for the FIRST restore, before any guard decision.
  // The exact storage string is claimed once; later triggers cannot replay it.
  var ghJumpPendingClaim = null,
    ghJumpAttemptLease = null,
    ghJumpIntentSerial = 0;
  function ghJumpRaw() {
    try {
      return window.sessionStorage.getItem('vilda:gh-jump');
    } catch {
      return null;
    }
  }
  function ghJumpSourcePatient() {
    try {
      const storage = window.sessionStorage;
      return !storage || typeof storage.getItem !== 'function'
        ? null
        : {
            id: storage.getItem('vildaCurrentPatientId') || null,
          };
    } catch {
      return null;
    }
  }
  function ghJumpConsume(claim) {
    try {
      if (claim.transportLease && claim.transportLease.consumeExact()) {
        claim.consumed = true;
        return true;
      }
    } catch {}
    return false;
  }
  function ghJumpCleanup(claim) {
    if (claim.expiry !== null) {
      try {
        window.clearTimeout(claim.expiry);
      } catch {}
      claim.expiry = null;
    }
    claim.cleanup.splice(0).forEach(function (fn) {
      try {
        fn();
      } catch {}
    });
  }
  function ghJumpFinish(claim) {
    claim.ownImport = null;
    claim.finished = true;
    ghJumpCleanup(claim);
    if (ghJumpPendingClaim === claim) {
      ghJumpPendingClaim = null;
    }
    if (ghJumpAttemptLease === claim) {
      ghJumpAttemptLease = null;
    }
  }
  function ghJumpCancel(claim) {
    if (!claim.finished) {
      claim.cancelled = true;
      try {
        if (claim.transportLease) {
          claim.transportLease.discardExact();
        } else {
          if (ghJumpRaw() === claim.raw) {
            window.sessionStorage.removeItem('vilda:gh-jump');
          }
        }
      } catch {}
      claim.abort.splice(0).forEach(function (fn) {
        try {
          fn(false);
        } catch {}
      });
      ghJumpFinish(claim);
    }
  }
  function ghJumpOwnerCurrent(claim, afterGuard) {
    try {
      if (
        claim.finished ||
        claim.cancelled ||
        claim.serial !== ghJumpIntentSerial ||
        window.document !== claim.document ||
        window.VildaVault !== claim.vault ||
        !claim.vault.isUnlocked() ||
        claim.vault.getCurrentUser().userId !== claim.userId
      ) {
        return false;
      }
      claim.vault.assertSyncOperationSession(claim.ticket);
      if (!afterGuard) {
        const source = ghJumpSourcePatient();
        if (!source || source.id !== claim.sourcePatientId) {
          return false;
        }
      }
      if (claim.frame) {
        if (
          window.frameElement !== claim.frame ||
          claim.frame.hidden ||
          claim.host.document !== claim.hostDocument ||
          String(claim.host.location.hash) !== claim.hash ||
          (claim.host.history.state || {}).shellNavId !== claim.navId
        ) {
          return false;
        }
      } else if (String(window.location.href) !== claim.href || claim.document.hidden === true) {
        return false;
      }
      return true;
    } catch {
      return false;
    }
  }
  function ghJumpCurrent(claim, afterGuard) {
    const raw = ghJumpRaw();
    return (
      (claim.consumed ? raw === null : raw === claim.raw) &&
      ghJumpOwnerCurrent(claim, afterGuard) &&
      (!claim.transportLease || claim.transportLease.current())
    );
  }
  // One native apply queues its JSON notification after synchronous publication.
  // Its opaque accepted-load authority, not the landing phase, owns this exception.
  function ghJumpImportProviderCurrent(context, provider) {
    try {
      return (
        provider.holders.every(function (holder) {
          return (
            holder.root.document === holder.document &&
            holder.root.VildaDataImportExport === context.api &&
            holder.root.VildaPanelPacjent === provider.panel
          );
        }) && provider.panel.isAcceptedLoadAuthorityApplied === provider.applied
      );
    } catch {
      return false;
    }
  }
  function ghJumpCaptureOwnImport(claim, api, token) {
    try {
      if (
        !ghJumpObesity(claim.intent) ||
        !token ||
        window.VildaDataImportExport !== api ||
        typeof api.getApplyLoadedDataSequence !== 'function' ||
        typeof api.runAcceptedPatientLoad !== 'function'
      ) {
        return null;
      }
      const providers = [],
        roots = [window];
      try {
        if (window.parent && window.parent !== window) {
          roots.push(window.parent);
        }
      } catch {}
      roots.forEach(function (root) {
        try {
          if (root.VildaDataImportExport !== api) {
            return;
          }
          const panel = root.VildaPanelPacjent,
            applied = panel && panel.isAcceptedLoadAuthorityApplied;
          if (!panel || typeof applied !== 'function') {
            return;
          }
          let provider = providers.find(function (value) {
            return value.panel === panel && value.applied === applied;
          });
          if (!provider) {
            provider = {
              panel,
              applied,
              holders: [],
            };
            providers.push(provider);
          }
          provider.holders.push(
            Object.freeze({
              root,
              document: root.document,
            }),
          );
        } catch {}
      });
      return providers.length
        ? {
            claim,
            api: api,
            getSequence: api.getApplyLoadedDataSequence,
            run: api.runAcceptedPatientLoad,
            token,
            providers,
            authority: null,
            sequence: null,
            published: false,
          }
        : null;
    } catch {
      return null;
    }
  }
  function ghJumpRecordOwnImport(context, detail) {
    try {
      if (
        context.published ||
        !detail ||
        !detail.acceptedLoadAuthority ||
        window.VildaDataImportExport !== context.api ||
        context.api.getApplyLoadedDataSequence !== context.getSequence ||
        context.api.runAcceptedPatientLoad !== context.run
      ) {
        return;
      }
      const sequence = context.getSequence.call(context.api);
      if (!Number.isSafeInteger(sequence) || sequence <= 0) {
        return;
      }
      context.authority = detail.acceptedLoadAuthority;
      context.sequence = sequence;
      context.published = true;
    } catch {}
  }
  function ghJumpArmOwnImport(claim, context, token) {
    try {
      if (
        !context ||
        context.claim !== claim ||
        context.token !== token ||
        !context.published ||
        window.VildaDataImportExport !== context.api ||
        context.api.getApplyLoadedDataSequence !== context.getSequence ||
        context.api.runAcceptedPatientLoad !== context.run ||
        context.getSequence.call(context.api) !== context.sequence ||
        !ghJumpCurrent(claim, true) ||
        window._vildaCurrentPatientId !== claim.intent.patientId ||
        window.sessionStorage.getItem('vildaCurrentPatientId') !== claim.intent.patientId
      ) {
        return false;
      }
      const matches = context.providers.filter(function (provider) {
        return (
          ghJumpImportProviderCurrent(context, provider) &&
          provider.applied.call(provider.panel, context.authority) === true
        );
      });
      return matches.length !== 1
        ? false
        : ((claim.ownImport = {
            context,
            provider: matches[0],
          }),
          true);
    } catch {
      return false;
    }
  }
  function ghJumpConsumeOwnImport(claim, event) {
    const own = claim.ownImport;
    try {
      if (
        !own ||
        claim.phase !== 'landing' ||
        !event ||
        event.target !== claim.document ||
        event.currentTarget !== claim.document
      ) {
        return false;
      }
      const detail = event.detail,
        source = detail && Object.getOwnPropertyDescriptor(detail, 'source'),
        sequence = detail && Object.getOwnPropertyDescriptor(detail, 'applySequence');
      if (
        !source ||
        source.value !== 'json-import' ||
        !sequence ||
        !Number.isSafeInteger(sequence.value) ||
        sequence.value !== own.context.sequence
      ) {
        return false;
      }
      const context = own.context;
      if (
        context.claim !== claim ||
        window.VildaDataImportExport !== context.api ||
        context.api.getApplyLoadedDataSequence !== context.getSequence ||
        context.api.runAcceptedPatientLoad !== context.run ||
        context.getSequence.call(context.api) !== context.sequence ||
        !ghJumpImportProviderCurrent(context, own.provider) ||
        own.provider.applied.call(own.provider.panel, context.authority) !== true ||
        !ghJumpLandingCurrent(claim) ||
        claim.ownImport !== own
      ) {
        return false;
      }
      claim.ownImport = null;
      return true;
    } catch {
      return false;
    }
  }
  function ghJumpCapture(raw, intent) {
    try {
      let listen2 = function (target, type, fn) {
        if (target && typeof target.addEventListener === 'function') {
          target.addEventListener(type, fn);
          claim.cleanup.push(function () {
            target.removeEventListener(type, fn);
          });
        }
      };
      var listen = listen2;
      const source = ghJumpSourcePatient(),
        vault = window.VildaVault;
      if (
        !source ||
        !vault ||
        typeof vault.isUnlocked !== 'function' ||
        !vault.isUnlocked() ||
        typeof vault.getCurrentUser !== 'function' ||
        typeof vault.captureSyncOperationSession !== 'function' ||
        typeof vault.assertSyncOperationSession !== 'function'
      ) {
        return null;
      }
      const user = vault.getCurrentUser();
      if (!user || !user.userId) {
        return null;
      }
      const frame = window.frameElement || null,
        host = frame ? window.parent : window,
        doc = window.document;
      if (
        (frame && (frame.hidden || String(host.location.hash) !== '#/docpro')) ||
        (!frame && doc.hidden === true)
      ) {
        return null;
      }
      const claim = {
          raw: raw,
          intent,
          serial: ++ghJumpIntentSerial,
          vault,
          userId: user.userId,
          ticket: vault.captureSyncOperationSession(),
          sourcePatientId: source.id,
          document: doc,
          frame,
          host,
          hostDocument: host.document,
          hash: String(host.location.hash),
          navId: (host.history.state || {}).shellNavId,
          href: String(window.location.href),
          consumed: false,
          cancelled: false,
          finished: false,
          phase: 'waiting',
          ownImport: null,
          cleanup: [],
          abort: [],
          expiry: null,
        },
        cancel = function () {
          ghJumpCancel(claim);
        };
      listen2(window, 'pagehide', cancel);
      listen2(window, 'vilda:user-state-cleared', function () {
        // P-PRO-HISTORY: the clear can come from the question asked for this very jump.
        claim.clearedByQuestion = claim.phase === 'attempt';
        cancel();
      });
      listen2(doc, 'visibilitychange', function () {
        if (doc.hidden === true) {
          cancel();
        }
      });
      listen2(host, 'hashchange', cancel);
      listen2(host, 'popstate', cancel);
      listen2(doc, 'vilda:patient-loaded', function () {
        if (claim.phase !== 'attempt') {
          cancel();
        }
      });
      listen2(doc, 'vilda:json-imported', function (event) {
        if (claim.phase !== 'attempt' && !ghJumpConsumeOwnImport(claim, event)) {
          cancel();
        }
      });
      if (frame && typeof window.MutationObserver === 'function') {
        const observer = new window.MutationObserver(cancel);
        observer.observe(frame, {
          attributes: true,
          attributeFilter: ['hidden', 'src'],
        });
        claim.cleanup.push(function () {
          observer.disconnect();
        });
      }
      if (intent && typeof intent.ts === 'number') {
        claim.expiry = window.setTimeout(cancel, Math.max(0, Math.min(60000, 60000 - (Date.now() - intent.ts))));
      }
      return claim;
    } catch {
      return null;
    }
  }
  function ghJumpOpenGuard() {
    try {
      return document.querySelector('.vug-backdrop');
    } catch {
      return null;
    }
  }
  function ghJumpWaitForGuard(claim) {
    const modal = ghJumpOpenGuard();
    return modal
      ? typeof window.MutationObserver !== 'function' || !modal.parentNode
        ? Promise.resolve(false)
        : new Promise(function (resolve) {
            let done = false;
            const parent = modal.parentNode,
              finish = function (result) {
                if (done) {
                  return;
                }
                done = true;
                observer.disconnect();
                const i = claim.abort.indexOf(finish);
                if (i >= 0) {
                  claim.abort.splice(i, 1);
                }
                resolve(result);
              },
              observer = new window.MutationObserver(function () {
                if (!modal.isConnected || modal.parentNode !== parent) {
                  finish(true);
                }
              });
            claim.abort.push(finish);
            observer.observe(parent, {
              childList: true,
            });
            if (!modal.isConnected || modal.parentNode !== parent) {
              finish(true);
            }
          })
      : Promise.resolve(true);
  }
  function ghJumpWatchAttempt(claim) {
    if (claim.phase === 'landing') {
      return;
    }
    const modal = ghJumpOpenGuard();
    if (!modal) {
      ghJumpFinish(claim);
      return;
    }
    if (typeof window.MutationObserver !== 'function' || !modal.parentNode) {
      return;
    }
    const parent = modal.parentNode,
      observer = new window.MutationObserver(function () {
        if ((!modal.isConnected || modal.parentNode !== parent) && claim.phase !== 'landing') {
          ghJumpFinish(claim);
        }
      });
    observer.observe(parent, {
      childList: true,
    });
    claim.cleanup.push(function () {
      observer.disconnect();
    });
  }
  /* P-OTYLOSC-SKOK (2026-11-19, etap 2 projektu „Leczenie otyłości — wpisy poza wizytą”): ten sam wpis vilda:gh-jump
   niesie skok z Karty pacjenta do monitora leczenia otyłości — {patientId, obesity:{tryb, entryId}, ts}, bez danych klinicznych
   zamiast ghPointId (vilda_cykle_leczenia.js, celSkoku). Wczytanie pacjenta, strażnik niezapisanych zmian i ramki
   powłoki — bez zmian, jak dla punktu GH. Różnice: na miejscu działa monitor otyłości (window.obesityTherapyMonitorSkok
   w obesity_therapy_monitor.js), a tryb „wlaczenie” (nowy cykl) nie wycisza okna „Nowy pomiar / Odtwórz zapis” —
   nowy cykl zwykle zaczyna się na nowej wizycie. „edytuj” i „ponownie” wczytują jak „Odtwórz zapis”, bez pytania. */
  function ghJumpObesity(n) {
    const o = n && n.obesity;
    return !!(
      o &&
      typeof o === 'object' &&
      (o.tryb === 'edytuj' || o.tryb === 'ponownie' || o.tryb === 'wlaczenie')
    );
  }
  function ghJumpAsksLoadChoice(n) {
    return ghJumpObesity(n) && n.obesity.tryb === 'wlaczenie';
  }
  /* Na tej samej stronie DocPro (Karta pacjenta otwarta nad DocPro) skok nie ma zdarzenia, które by go uruchomiło:
   ani ładowania, ani zdarzenia storage (ten sam dokument), a hash cofa zamknięcie Karty (history.back). Karta woła
   to po zamknięciu i ustaleniu historii. */
  window.vildaGhJumpConsumeSoon = function () {
    try {
      setTimeout(_consumeGhJump, 700);
    } catch {}
  };
  function ghJumpLand(n) {
    _scrollToGhPoint(n.ghPointId);
  }
  function ghJumpLandingCurrent(claim) {
    try {
      return (
        claim.phase === 'landing' &&
        claim.document.hidden !== true &&
        ghJumpCurrent(claim, true) &&
        ghJumpObesity(claim.intent) &&
        window._vildaCurrentPatientId === claim.intent.patientId &&
        window.sessionStorage.getItem('vildaCurrentPatientId') === claim.intent.patientId
      );
    } catch {
      return false;
    }
  }
  function ghJumpLandOwned(claim, loaded) {
    if (!ghJumpCurrent(claim, true) || !ghJumpObesity(claim.intent)) {
      return false;
    }
    const monitor = window.obesityTherapyMonitorSkok;
    if (typeof monitor !== 'function' || monitor.uiIntentLandingVersion !== 1) {
      return false;
    }
    claim.phase = 'landing';
    if (ghJumpPendingClaim === claim) {
      ghJumpPendingClaim = null;
    }
    ghJumpAttemptLease = claim;
    function land() {
      claim.ownImport = null;
      if (!ghJumpLandingCurrent(claim) || window.obesityTherapyMonitorSkok !== monitor) {
        ghJumpCancel(claim);
        return;
      }
      try {
        if (loaded) {
          try {
            if (typeof window.refreshGHTherapyMonitor === 'function') {
              window.refreshGHTherapyMonitor();
            }
          } catch {}
        }
        if (!ghJumpLandingCurrent(claim) || window.obesityTherapyMonitorSkok !== monitor) {
          ghJumpCancel(claim);
          return;
        }
        const target = Object.freeze(
            Object.assign({}, claim.intent.obesity, {
              patientId: claim.intent.patientId,
              poWczytaniu: !!loaded,
            }),
          ),
          options = Object.freeze({
            isCurrent: function () {
              return window.obesityTherapyMonitorSkok === monitor && ghJumpLandingCurrent(claim);
            },
            onComplete: function () {
              ghJumpFinish(claim);
            },
          });
        if (monitor(target, options) !== true) {
          ghJumpFinish(claim);
        }
      } catch {
        ghJumpFinish(claim);
      }
    }
    if (loaded) {
      const timer = window.setTimeout(land, 450);
      claim.cleanup.push(function () {
        try {
          window.clearTimeout(timer);
        } catch {}
      });
    } else {
      land();
    }
    return true;
  }
  function ghJumpPublisherCurrent(publisher) {
    try {
      return !!(
        publisher &&
        window.document === publisher.document &&
        document === publisher.document &&
        window.VildaInit === publisher.init &&
        publisher.init.isInitialized === publisher.isInitialized &&
        publisher.isInitialized.call(publisher.init, 'custom-fixes:sidebar-menu') === true
      );
    } catch {
      return false;
    }
  }
  function ghJumpCapturePublisher() {
    try {
      const init_2 = window.VildaInit,
        publisher = {
          document,
          init: init_2,
          isInitialized: init_2 && init_2.isInitialized,
        };
      return typeof publisher.isInitialized === 'function' && ghJumpPublisherCurrent(publisher) ? publisher : null;
    } catch {
      return null;
    }
  }
  async function _consumeGhJump() {
    const raw = ghJumpRaw();
    if (!raw) {
      return;
    }
    const auth = window.VildaAuthUI;
    if (
      (auth && typeof auth.isBootReady === 'function' && !auth.isBootReady()) ||
      (ghJumpPendingClaim && ghJumpPendingClaim.raw === raw)
    ) {
      return;
    }
    if (ghJumpPendingClaim) {
      ghJumpCancel(ghJumpPendingClaim);
    }
    if (ghJumpAttemptLease) {
      ghJumpCancel(ghJumpAttemptLease);
    }
    const claim = ghJumpCapture(raw, null);
    if (!claim) {
      return;
    }
    const publisher = ghJumpCapturePublisher();
    ghJumpPendingClaim = claim;
    try {
      const api = window.VildaDataImportExport;
      if (api && typeof api.whenInitialMainSessionRestoreSettled === 'function') {
        const startup = await api.whenInitialMainSessionRestoreSettled();
        if (!startup || startup.ready !== true || (startup.waited && /^superseded-/.test(startup.reason))) {
          ghJumpCancel(claim);
          return;
        }
      }
      const transport = window.VildaUiIntents;
      if (!transport || transport.version !== 1) {
        ghJumpCancel(claim);
        return;
      }
      const lease = await transport.open('gh-jump', raw, function () {
        return ghJumpOwnerCurrent(claim, claim.phase === 'attempt' || claim.phase === 'landing');
      });
      if (!lease || !ghJumpOwnerCurrent(claim, false)) {
        ghJumpCancel(claim);
        return;
      }
      claim.transportLease = lease;
      const intent = lease.value;
      claim.intent = intent;
      if (typeof intent.ts === 'number') {
        claim.expiry = window.setTimeout(
          function () {
            ghJumpCancel(claim);
          },
          Math.max(0, Math.min(60000, 60000 - (Date.now() - intent.ts))),
        );
      }
      // Native point-only intents highlight without replacing the patient.
      if (!intent.patientId) {
        if (ghJumpCurrent(claim, false) && ghJumpConsume(claim)) {
          _scrollToGhPoint(intent.ghPointId);
        }
        ghJumpFinish(claim);
        return;
      }
      for (; ghJumpCurrent(claim, false); ) {
        if (!(await ghJumpWaitForGuard(claim)) || !ghJumpCurrent(claim, false)) {
          ghJumpCancel(claim);
          return;
        }
        const currentPatientId = window._vildaCurrentPatientId || null;
        if (
          intent.patientId &&
          currentPatientId !== intent.patientId &&
          typeof claim.vault.getPatient === 'function' &&
          typeof window.applyLoadedData === 'function'
        ) {
          if (!ghJumpPublisherCurrent(publisher)) {
            ghJumpCancel(claim);
            return;
          }
          const requestedPatientId = intent.patientId,
            loadApi = window.VildaDataImportExport,
            scopedLoad = !!(loadApi && typeof loadApi.captureAcceptedPatientLoad === 'function'),
            acceptedLoad = scopedLoad
              ? loadApi.captureAcceptedPatientLoad({
                  patientId: intent.patientId,
                })
              : null;
          if (scopedLoad && !acceptedLoad) {
            ghJumpCancel(claim);
            return;
          }
          const ownImport =
            ghJumpObesity(intent) && scopedLoad ? ghJumpCaptureOwnImport(claim, loadApi, acceptedLoad) : null;
          if (ghJumpObesity(intent) && !ownImport) {
            ghJumpCancel(claim);
            return;
          }
          const record = await claim.vault.getPatient(requestedPatientId),
            snapshot = record && record.snapshots && record.snapshots[0];
          if (
            !ghJumpCurrent(claim, false) ||
            !ghJumpPublisherCurrent(publisher) ||
            (scopedLoad && !loadApi.isAcceptedPatientLoadCurrent(acceptedLoad))
          ) {
            ghJumpCancel(claim);
            return;
          }
          const recordPatientId = record && record.patientId;
          if (typeof recordPatientId !== 'string' || !recordPatientId || recordPatientId !== requestedPatientId) {
            ghJumpCancel(claim);
            return;
          }
          // Another user dialog may have opened during I/O. This intent has not
          // had a guard decision yet; wait for that dialog, then fetch afresh.
          if (ghJumpOpenGuard()) {
            continue;
          }
          if (snapshot && snapshot.payload) {
            const proceed = function () {
                if (!ghJumpCurrent(claim, true) || !ghJumpPublisherCurrent(publisher)) {
                  ghJumpFinish(claim);
                  // The cleared form ended this jump, so the doctor has to choose the point again.
                  if (claim.clearedByQuestion && typeof window.alert === 'function') {
                    window.alert('Nie otwarto wybranego leczenia. Wybierz pacjenta ponownie.');
                  }
                  return;
                }
                try {
                  const apply = function () {
                      if (!ghJumpCurrent(claim, true) || !ghJumpPublisherCurrent(publisher)) {
                        throw new Error('Patient publisher changed before apply');
                      }
                      return window.applyLoadedData(snapshot.payload);
                    },
                    publish = function (operationDetail) {
                      if (!ghJumpCurrent(claim, true) || !ghJumpPublisherCurrent(publisher)) {
                        throw new Error('Patient publisher changed before publication');
                      }
                      if (ownImport) {
                        ghJumpRecordOwnImport(ownImport, operationDetail);
                      }
                      /* P-NOTATKI-3 (G27b, odlozone z raty 1): skok wczytywal pacjenta do formularza, ale NIC o tym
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
                      current-patient contexts; this receiver never writes either context itself. */
                      document.dispatchEvent(
                        new window.CustomEvent('vilda:patient-loaded', {
                          detail: {
                            savedAtISO: (snapshot && snapshot.savedAtISO) || null,
                            snapshotCount:
                              (record && (record.snapshotCount || (record.snapshots && record.snapshots.length))) ||
                              null,
                            name: (snapshot && snapshot.payload && snapshot.payload.name) || null,
                            source: 'pick',
                            skipLoadChoice:
                              !ghJumpAsksLoadChoice(intent) ||
                              window.VildaDataImportExport?.usesHomeVisitForm?.() === true,
                            ...operationDetail,
                            patientId: recordPatientId,
                          },
                        }),
                      );
                      if (
                        !ghJumpCurrent(claim, true) ||
                        !ghJumpPublisherCurrent(publisher) ||
                        window._vildaCurrentPatientId !== recordPatientId ||
                        window.sessionStorage.getItem('vildaCurrentPatientId') !== recordPatientId
                      ) {
                        throw new Error('Patient publication did not select the accepted record');
                      }
                    };
                  if (scopedLoad) {
                    if (
                      ownImport &&
                      (window.VildaDataImportExport !== loadApi ||
                        loadApi.getApplyLoadedDataSequence !== ownImport.getSequence ||
                        loadApi.runAcceptedPatientLoad !== ownImport.run)
                    ) {
                      ghJumpCancel(claim);
                      return;
                    }
                    const completed = loadApi.runAcceptedPatientLoad(acceptedLoad, snapshot.payload, {
                      apply,
                      publish,
                    });
                    if (!completed) {
                      return;
                    }
                    if (ownImport && (completed !== true || !ghJumpArmOwnImport(claim, ownImport, acceptedLoad))) {
                      ghJumpCancel(claim);
                      return;
                    }
                  } else {
                    try {
                      apply();
                    } catch {}
                    publish({});
                  }
                  try {
                    if (window.VildaChrome && typeof window.VildaChrome.refreshPatientChip === 'function') {
                      window.VildaChrome.refreshPatientChip();
                    }
                  } catch {}
                  if (ghJumpObesity(intent)) {
                    if (!ghJumpLandOwned(claim, true)) {
                      ghJumpFinish(claim);
                    }
                  } else {
                    setTimeout(function () {
                      try {
                        if (typeof window.refreshGHTherapyMonitor === 'function') {
                          window.refreshGHTherapyMonitor();
                        }
                      } catch {}
                      ghJumpLand(intent, true);
                    }, 450);
                  }
                } finally {
                  if (claim.phase !== 'landing') {
                    ghJumpFinish(claim);
                  }
                }
              },
              unsavedGuard = window.VildaUnsavedGuard;
            claim.phase = 'attempt';
            if (claim.expiry !== null) {
              window.clearTimeout(claim.expiry);
              claim.expiry = null;
            }
            if (!ghJumpConsume(claim)) {
              ghJumpCancel(claim);
              return;
            }
            ghJumpPendingClaim = null;
            ghJumpAttemptLease = claim;
            if (unsavedGuard && typeof unsavedGuard.run === 'function') {
              unsavedGuard.run({
                reason: 'load',
                onProceed: proceed,
                onCancel: function () {
                  ghJumpFinish(claim);
                },
              });
            } else {
              ghJumpCancel(claim);
              return;
            }
            // invalid Save can close the real modal without either callback.
            // Release its lease on removal; the consumed intent is never replayed.
            if (!claim.finished) {
              ghJumpWatchAttempt(claim);
            }
            return;
          }
        }
        if (ghJumpObesity(intent)) {
          if (!ghJumpCurrent(claim, false) || !ghJumpConsume(claim)) {
            ghJumpCancel(claim);
            return;
          }
          if (!ghJumpLandOwned(claim, false)) {
            ghJumpFinish(claim);
          }
          return;
        }
        if (ghJumpCurrent(claim, false)) {
          ghJumpLand(intent, false);
        }
        ghJumpConsume(claim);
        ghJumpFinish(claim);
        return;
      }
      ghJumpCancel(claim);
    } catch {
      ghJumpCancel(claim);
    }
  }
  function start() {
    window.addEventListener('storage', function (ev) {
      /* P-NOTATKI-3 (G27c): zamiar skoku zapisuje inna ramka powloki (np. Terminarz), a odbiornik zyje wylacznie
      w ramce docpro. Ramki tego samego pochodzenia dziela sessionStorage i dostaja o jego zmianie zdarzenie
      storage - zmierzone w Chromium: key "vilda:gh-jump", storageArea rowne sessionStorage. To jedyna droga,
      ktora dziala, gdy ramka docpro jest juz zamontowana (wtedy nie ma ani ladowania, ani hashchange). Podwojne
      wejscie w _consumeGhJump() jest nieszkodliwe: pierwsze kasuje wpis, drugie nie ma czego konsumowac. */
      if (ev.key === 'vilda:gh-jump') {
        setTimeout(_consumeGhJump, 700);
      }
    });
    setTimeout(_consumeGhJump, 700);
  }
  try {
    document.addEventListener('vilda:patient-loaded', function () {
      setTimeout(_consumeGhJump, 350);
    });
    document.addEventListener('vilda:auth-boot-settled', function () {
      setTimeout(_consumeGhJump, 700);
    });
    if (typeof window.vildaOnReady === 'function') {
      window.vildaOnReady('gh-jump:consume', start);
    } else if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', start, { once: true });
    } else {
      start();
    }
    window.addEventListener('hashchange', function () {
      try {
        if (String(location.hash || '').indexOf('docpro') >= 0) {
          setTimeout(_consumeGhJump, 700);
        }
      } catch {}
    });
  } catch {}
})();
