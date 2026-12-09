const storageKey = 'e2e-gabinet-performance-v1';

// Runs in the shell and each app frame before the application scripts, also after F5.
// Only counters and timings survive document replacement. Cipher IVs stay within
// the measured document and phase. Neither ciphertext nor decrypted values are logged.
function instrument(key) {
  // A same-origin shell pane starts as about:blank. Chromium can install this
  // script there before exposing the final URL on the very same Window.
  try {
    if (window !== window.top && !window.frameElement) return;
    if (!window.sessionStorage || !window.SubtleCrypto) return;
  } catch { return; }
  const clock = () => performance.timeOrigin + performance.now();
  const read = () => JSON.parse(sessionStorage.getItem(key) || 'null');
  let sample = null;
  const ciphers = new Map(), seenCiphers = new Set();
  let activeCalls = 0, activeReaders = 0, strictDirectories = 0, lastActivity = 0;
  let recentStart = null, recentEnd = null;

  function begin() {
    ciphers.clear();
    seenCiphers.clear();
    activeCalls = activeReaders = strictDirectories = 0;
    recentStart = recentEnd = null;
    lastActivity = clock();
    sample = {
      document: location.pathname.split('/').pop(), role: window === window.top ? 'shell' : 'frame',
      directoryCalls: 0, strictDirectoryCalls: 0, directoryReadMs: 0, recentCalls: 0, recentReadSpanMs: 0,
      recentBatchSupported: false, recentBatchCalls: 0, recentBatchPatients: 0, largestRecentBatchRequest: 0,
      recentSortCalls: 0, recentSortCandidateCounts: [], recentSortMs: 0,
      carePlanCalls: 0, calendarReaders: 0, calendarDisposals: 0, reminderCalls: 0,
      getPatientCalls: 0, decryptCalls: 0, cryptoBytes: 0,
      sha256Calls: 0, sha256Bytes: 0,
      headerDecrypts: 0, snapshotDecrypts: 0, snapshotBytes: 0, noteDecrypts: 0, otherDecrypts: 0,
      recentIndexReads: 0, recentIndexWrites: 0, recentIndexCommits: 0, recentIndexLastCommitMs: null,
      recentIndexDecrypts: 0, recentIndexBytes: 0, recentReaderFinishes: 0,
      distinctDecrypts: 0, repeatedDecrypts: 0, repeatsByType: { headerDecrypts: 0, snapshotDecrypts: 0, noteDecrypts: 0, recentIndexDecrypts: 0, otherDecrypts: 0 },
      patientStoreReads: 0, snapshotStoreReads: 0, noteStoreReads: 0,
    };
  }
  function finish() {
    const previous = sample;
    if (previous) previous.document = location.pathname.split('/').pop();
    if (previous && recentEnd !== null) previous.recentReadSpanMs = Math.round(recentEnd - recentStart);
    sample = null;
    ciphers.clear();
    seenCiphers.clear();
    return previous;
  }
  window.__e2eGabinetMeter = {
    begin, finish,
    directoryState() {
      if (strictDirectories > 0) return 'reading';
      return sample?.strictDirectoryCalls ? 'settled' : 'not-started';
    },
    observeQuietWindow() { lastActivity = clock(); },
    settled(requireRead) {
      return !!sample && activeCalls === 0 && activeReaders === 0 &&
        (!requireRead || sample.calendarDisposals > 0) && clock() - lastActivity >= 200;
    },
  };
  function resumePhase() {
    if (!sample && read()) begin();
  }
  resumePhase();
  // An early about:blank window may not yet see the final document's storage.
  // Resume again when the vault is published, before any of its callers run.
  document.addEventListener('DOMContentLoaded', resumePhase, { once: true });
  window.addEventListener('pageshow', event => { if (event.persisted) resumePhase(); });
  window.addEventListener('pagehide', () => {
    const session = read(), final = finish();
    if (session && final) {
      session.finished.push(final);
      sessionStorage.setItem(key, JSON.stringify(session));
    }
  });

  // The Gabinet ranking (P-OSTATNIO-PRZYJECI) sorts the directory's cards with a
  // visit by their last save, immediately before the three displayed rows are
  // taken. Verify the initiating module only for that row shape. Record lengths
  // and elapsed time, never row values.
  const sort = Array.prototype.sort;
  Array.prototype.sort = function (...args) {
    const current = sample;
    if (!current) return sort.apply(this, args);
    const first = this?.[0];
    if (!first || typeof first !== 'object' || !Object.hasOwn(first, 'person') || !Object.hasOwn(first, 'time') ||
        !new Error().stack?.includes('/vilda_home_gabinet_start.js')) return sort.apply(this, args);
    current.recentSortCalls++;
    current.recentSortCandidateCounts.push(this.length);
    const start = performance.now();
    try { return sort.apply(this, args); }
    finally { current.recentSortMs += performance.now() - start; }
  };

  // IDB retrieval lets us classify subsequent AES-GCM attempts even when
  // other panels read concurrently. Calls whose cipher was not observed stay "other".
  const stores = {
    patients: ['headerCipher', 'headerDecrypts', 'patientStoreReads'],
    snapshots: ['payloadCipher', 'snapshotDecrypts', 'snapshotStoreReads'],
    patientNotes: ['bodyCipher', 'noteDecrypts', 'noteStoreReads'],
  };
  const isRecentIndex = (store, id) => store.name === 'meta' && id === 'recent-visit-index-v1' &&
    store.transaction.db.name.startsWith('vilda_recent_visits_v1_');
  for (const prototype of [IDBObjectStore.prototype, IDBIndex.prototype]) {
    for (const method of ['get', 'getAll']) {
      const original = prototype[method];
      prototype[method] = function (...args) {
        const request = original.apply(this, args);
        const current = sample;
        const store = this.objectStore || this;
        const fields = method === 'get' && isRecentIndex(store, args[0])
          ? ['cipher', 'recentIndexDecrypts', 'recentIndexReads'] : stores[store.name];
        if (current && fields) {
          const [field, category, counter] = fields;
          current[counter]++;
          request.addEventListener('success', () => {
            if (sample !== current) return;
            const rows = Array.isArray(request.result) ? request.result : [request.result];
            for (const row of rows) if (row?.[field]?.iv) ciphers.set(row[field].iv, category);
          }, { once: true });
        }
        return request;
      };
    }
  }
  for (const method of ['put', 'add']) {
    const original = IDBObjectStore.prototype[method];
    IDBObjectStore.prototype[method] = function (...args) {
      const request = original.apply(this, args);
      const current = sample;
      if (current && isRecentIndex(this, args[0]?.id)) {
        current.recentIndexWrites++;
        this.transaction.addEventListener('complete', () => {
          if (current !== sample) return;
          current.recentIndexCommits++;
          current.recentIndexLastCommitMs = Math.round(clock() - read().start);
        }, { once: true });
      }
      return request;
    };
  }
  const bytesOf = buffer => ArrayBuffer.isView(buffer)
    ? new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength) : new Uint8Array(buffer);
  const encode = bytes => btoa(String.fromCharCode(...bytes));
  // The persisted projection still verifies the encrypted source version.
  // Report its remaining hashing cost alongside the saved AES decryptions.
  const digest = SubtleCrypto.prototype.digest;
  SubtleCrypto.prototype.digest = function (algorithm, data) {
    if (sample && (algorithm?.name || algorithm) === 'SHA-256') {
      sample.sha256Calls++;
      sample.sha256Bytes += data.byteLength;
    }
    return digest.apply(this, arguments);
  };
  const decrypt = SubtleCrypto.prototype.decrypt;
  SubtleCrypto.prototype.decrypt = function (...args) {
    if (sample && args[0]?.name === 'AES-GCM') {
      const iv = encode(bytesOf(args[0].iv)), category = ciphers.get(iv) || 'otherDecrypts';
      const data = bytesOf(args[2]);
      // Identify repeated encrypted inputs without retaining full snapshot buffers
      // or hashing their contents on the application's critical path.
      const tagBytes = (args[0].tagLength || 128) / 8;
      const fingerprint = iv + ':' + data.byteLength + ':' + encode(data.subarray(-tagBytes));
      if (seenCiphers.has(fingerprint)) {
        sample.repeatedDecrypts++;
        sample.repeatsByType[category]++;
      } else {
        seenCiphers.add(fingerprint);
        sample.distinctDecrypts++;
      }
      sample[category]++;
      sample.decryptCalls++;
      sample.cryptoBytes += args[2].byteLength;
      if (category === 'snapshotDecrypts') sample.snapshotBytes += data.byteLength;
      if (category === 'recentIndexDecrypts') sample.recentIndexBytes += data.byteLength;
    }
    return decrypt.apply(this, args);
  };

  function wrapVault(vault) {
    if (!vault) return;
    resumePhase();
    function observeMethod(target, name, counter) {
      const original = target[name];
      if (typeof original !== 'function') return;
      target[name] = function (...args) {
        const current = sample;
        if (!current) return original.apply(this, args);
        const start = clock();
        const strictDirectory = name === 'listPatients' && args[0]?.strict === true && typeof args[0].isCurrent === 'function';
        if (strictDirectory) { strictDirectories++; current.strictDirectoryCalls++; }
        activeCalls++;
        current[counter]++;
        const readsRecent = name === 'getRecentVisit' || name === 'getRecentVisitBatch';
        if (readsRecent) recentStart ??= start;
        if (name === 'getRecentVisitBatch') current.largestRecentBatchRequest = Math.max(current.largestRecentBatchRequest, args[0].length);
        function done(result) {
          if (current !== sample) return;
          activeCalls--;
          if (strictDirectory) strictDirectories--;
          lastActivity = clock();
          if (name === 'listPatients') current.directoryReadMs += Math.round(lastActivity - start);
          if (readsRecent) recentEnd = lastActivity;
          // A time-limited batch may return only the processed prefix. Count its
          // answers, so patients submitted again in the next request count once.
          if (name === 'getRecentVisitBatch' && Array.isArray(result)) current.recentBatchPatients += result.length;
        }
        try {
          const value = original.apply(this, args);
          Promise.resolve(value).then(done, done);
          return value;
        } catch (error) { done(); throw error; }
      };
    }
    const methods = { listPatients: 'directoryCalls', getRecentVisit: 'recentCalls', listCarePlans: 'carePlanCalls',
      listPatientNotesDueByDate: 'reminderCalls', getPatient: 'getPatientCalls' };
    for (const [name, counter] of Object.entries(methods)) observeMethod(vault, name, counter);
    const recentFactory = vault.createRecentVisitReader;
    if (typeof recentFactory === 'function') vault.createRecentVisitReader = function (...args) {
      const reader = recentFactory.apply(this, args);
      if (!reader) return reader;
      const wrapped = { ...reader };
      if (sample && typeof reader.getRecentVisitBatch === 'function') sample.recentBatchSupported = true;
      observeMethod(wrapped, 'getRecentVisit', 'recentCalls');
      observeMethod(wrapped, 'getRecentVisitBatch', 'recentBatchCalls');
      observeMethod(wrapped, 'finish', 'recentReaderFinishes');
      return wrapped;
    };
    const factory = vault.createCalendarReader;
    if (typeof factory !== 'function') return;
    vault.createCalendarReader = function (...args) {
      const reader = factory.apply(this, args), current = sample;
      if (!current) return reader;
      activeReaders++;
      current.calendarReaders++;
      let disposed = false;
      return { ...reader, dispose() {
        try { return reader.dispose(); }
        finally {
          if (!disposed && current === sample) { lastActivity = clock(); activeReaders--; current.calendarDisposals++; }
          disposed = true;
        }
      } };
    };
  }
  // The vault publishes its public instance after installing native wrappers.
  // Intercept the assignment so early startup calls do not escape the probe.
  Object.defineProperty(window, 'VildaVault', { configurable: true, set(vault) {
    Object.defineProperty(window, 'VildaVault', { value: vault, configurable: true, enumerable: true, writable: true });
    wrapVault(vault);
  } });
}

// Call before the first navigation. Each begin/end pair measures one user action.
// waitForOfficeSettled is optional for phases that do not enter the office.
export async function installGabinetMetrics(page) {
  await page.addInitScript(instrument, storageKey);
  const mark = () => page.evaluate(key => {
    const session = JSON.parse(sessionStorage.getItem(key));
    return Math.round(performance.timeOrigin + performance.now() - session.start);
  }, storageKey);
  return {
    async begin() {
      await page.evaluate(key => {
        if (sessionStorage.getItem(key)) throw new Error('An existing Gabinet measurement is still active.');
        sessionStorage.setItem(key, JSON.stringify({ start: performance.timeOrigin + performance.now(), finished: [] }));
        for (const win of [window, ...Array.from(document.querySelectorAll('iframe'), pane => pane.contentDocument?.defaultView).filter(Boolean)]) win.__e2eGabinetMeter?.begin();
      }, storageKey);
    },
    mark,
    async waitForThree(frame) {
      const result = await frame.waitForFunction(key => {
        if (document.hidden || window.frameElement?.hidden) return;
        const root = document.querySelector('.vhome-gabinet-start')?.shadowRoot;
        // P-OSTATNIO-PRZYJECI-6: the first row always shows three cards. A second row
        // of up to three more appears only when the window is tall enough for it.
        const buttons = root?.querySelectorAll('li:not([data-second-row]) > button.vgs-recent-row[title]');
        if (buttons?.length !== 3) return;
        for (const button of buttons) {
          if (!button.title || !button.querySelector('time')?.dateTime || !button.getClientRects().length ||
              getComputedStyle(button).visibility !== 'visible') return;
        }
        const session = JSON.parse(sessionStorage.getItem(key));
        return { ms: Math.round(performance.timeOrigin + performance.now() - session.start) };
      }, storageKey, { polling: 'raf', timeout: 120_000 });
      const { ms } = await result.jsonValue();
      await result.dispose();
      return ms;
    },
    async waitForOfficeSettled(frame, { expectRead = false } = {}) {
      // A save/visibility event can schedule a debounce just before this call.
      await frame.evaluate(() => window.__e2eGabinetMeter.observeQuietWindow());
      await frame.waitForFunction(required => window.__e2eGabinetMeter?.settled(required), expectRead, { timeout: 120_000 });
    },
    async openPatient(locator, ready) {
      // Playwright may wait for actionability. Timestamp the trusted DOM click
      // itself, and require the caller's patient-specific ready assertion.
      await locator.evaluate((element, key) => {
        const document = element.ownerDocument;
        const prior = JSON.parse(sessionStorage.getItem(key));
        delete prior.click;
        sessionStorage.setItem(key, JSON.stringify(prior));
        document.addEventListener('click', event => {
          if (!event.isTrusted) return;
          const session = JSON.parse(sessionStorage.getItem(key));
          const directoryStateAtClick = window.__e2eGabinetMeter.directoryState();
          session.click = {
            clickMs: Math.round(performance.timeOrigin + performance.now() - session.start),
            directoryStateAtClick,
            directoryPendingAtClick: directoryStateAtClick === 'reading',
          };
          sessionStorage.setItem(key, JSON.stringify(session));
        }, { capture: true, once: true });
      }, storageKey);
      await locator.click({ timeout: 120_000 });
      await ready();
      return page.evaluate(key => {
        const session = JSON.parse(sessionStorage.getItem(key));
        if (!session.click) throw new Error('A trusted click in the chosen patient frame was not observed.');
        return { ...session.click, readyMs: Math.round(performance.timeOrigin + performance.now() - session.start) };
      }, storageKey);
    },
    async end() {
      return page.evaluate(key => {
        const session = JSON.parse(sessionStorage.getItem(key));
        const elapsedMs = Math.round(performance.timeOrigin + performance.now() - session.start);
        const documents = session.finished;
        for (const win of [window, ...Array.from(document.querySelectorAll('iframe'), pane => pane.contentDocument?.defaultView).filter(Boolean)]) {
          const current = win.__e2eGabinetMeter?.finish();
          if (current) documents.push(current);
        }
        sessionStorage.removeItem(key);
        return { elapsedMs, documents };
      }, storageKey);
    },
  };
}
