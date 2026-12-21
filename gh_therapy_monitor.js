(function () {
  function ghMonitorSetTrustedHtml(element, markup, context) {
    if (!element) return false;
    const html = markup == null ? '' : String(markup);
    try {
      if (typeof window !== 'undefined' && window.VildaHtml && typeof window.VildaHtml.setTrustedHtml === 'function') {
        return window.VildaHtml.setTrustedHtml(element, html, { context: context || 'gh-therapy-monitor' });
      }
      element.textContent = html;
      return true;
    } catch (error) {
      logGhMonitorWarn('Nie udało się ustawić kontrolowanego HTML.', error, { context: context || 'gh-monitor:html' });
      return false;
    }
  }
  function ghMonitorClearHtml(element) {
    if (!element) return false;
    try {
      if (typeof window !== 'undefined' && window.VildaHtml && typeof window.VildaHtml.clearHtml === 'function') return window.VildaHtml.clearHtml(element);
      element.textContent = '';
      return true;
    } catch (error) {
      logGhMonitorWarn('Nie udało się wyczyścić elementu.', error, { context: 'gh-monitor:html' });
      return false;
    }
  }
  function logGhMonitorError(message, error, meta) {
    try {
      const logger = window.VildaLogger || window.vildaLogger || null;
      if (logger && typeof logger.error === 'function') {
        logger.error('gh-therapy-monitor', message || 'Błąd monitora terapii GH/IGF-1', error || null, meta || null);
      }
    } catch (loggingError) {
      if (typeof window !== 'undefined' && window.__VILDA_DEBUG && window.console && typeof window.console.warn === 'function') {
        window.console.warn('[VildaLogger][gh-therapy-monitor] Nie udało się zapisać logu diagnostycznego', loggingError);
      }
    }
  }
  function logGhMonitorWarn(message, error, meta) {
    try {
      const logger = window.VildaLogger || window.vildaLogger || null;
      if (logger && typeof logger.warn === 'function') {
        logger.warn('gh-therapy-monitor', message || 'Ostrzeżenie monitora terapii GH/IGF-1', error || null, meta || null);
      }
    } catch (loggingError) {
      if (typeof window !== 'undefined' && window.__VILDA_DEBUG && window.console && typeof window.console.warn === 'function') {
        window.console.warn('[VildaLogger][gh-therapy-monitor] Nie udało się zapisać logu diagnostycznego', loggingError);
      }
    }
  }
  const GH_DRUGS_EDIT = [
      'Omnitrope 5 mg',
      'Omnitrope 10 mg',
      'Genotropin 5,3 mg',
      'Genotropin 12 mg',
      'Ngenla 24 mg',
      'Ngenla 60 mg',
    ],
    IGF_DRUGS_EDIT = ['Increlex 40 mg'],
    DRUGS_BY_PROGRAM_EDIT = {
      SNP: GH_DRUGS_EDIT,
      PNN: GH_DRUGS_EDIT,
      SGA: GH_DRUGS_EDIT,
      ZT: GH_DRUGS_EDIT,
      PWS: GH_DRUGS_EDIT,
      'IGF-1': IGF_DRUGS_EDIT,
    },
    GH_DB_NAME = 'ghTherapyDB',
    GH_STORE_NAME = 'ghTherapyPoints';
  function getGhPersistenceAdapter(){
    try {
      if (typeof window !== 'undefined' && window.VildaPersistence) return window.VildaPersistence;
    } catch (error) { logGhMonitorWarn('Zignorowany błąd pomocniczy w monitorze terapii GH/IGF-1', error); }
    return null;
  }
  function readGhTherapyPointsFromStorage(){
    try {
      const persistence = getGhPersistenceAdapter();
      if (persistence && typeof persistence.readModuleJSON === 'function') {
        const value = persistence.readModuleJSON('GH_THERAPY_POINTS', []);
        return Array.isArray(value) ? value : [];
      }
    } catch (error) { logGhMonitorWarn('Zignorowany błąd pomocniczy w monitorze terapii GH/IGF-1', error); }
    return [];
  }
  function clearGhTherapyPointsStorage(){
    try {
      const persistence = getGhPersistenceAdapter();
      if (persistence && typeof persistence.removeModuleKey === 'function') {
        return persistence.removeModuleKey('GH_THERAPY_POINTS');
      }
    } catch (error) { logGhMonitorWarn('Zignorowany błąd pomocniczy w monitorze terapii GH/IGF-1', error); }
    return false;
  }
  function openTherapyDB(){
    return new Promise((resolve, reject) => {
      try {
        if (typeof indexedDB === 'undefined') {
          return reject(new Error('IndexedDB not available'));
        }
        const req = indexedDB.open(GH_DB_NAME, 1);
        req.onupgradeneeded = function(ev){
          const db = ev.target.result;
          // Utwórz sklep, jeśli nie istnieje
          if (!db.objectStoreNames.contains(GH_STORE_NAME)) {
            db.createObjectStore(GH_STORE_NAME, { keyPath: 'id' });
          }
        };
        req.onsuccess = function(ev){
          const db = ev.target.result;
          attachTherapyDBVersionChangeHandler(db, 'openTherapyDB');
          resolve(db);
        };
        req.onerror = function(ev){
          reject(ev.target.error);
        };
      } catch(error) {
        reject(error);
      }
    });
  }
  function attachTherapyDBVersionChangeHandler(db, contextLabel){
    try {
      if (!db) return db;
      db.onversionchange = function(){
        closeTherapyDBConnection(db, (contextLabel || 'openTherapyDB') + ':onversionchange');
      };
    } catch (error) {
      logGhMonitorWarn('Nie udało się podłączyć obsługi onversionchange IndexedDB terapii GH/IGF-1', error, { step: '8O-11a-c', context: contextLabel || 'gh-therapy-indexeddb-onversionchange' });
    }
    return db;
  }
  function closeTherapyDBConnection(db, contextLabel){
    try {
      if (db && typeof db.close === 'function') db.close();
    } catch (error) {
      logGhMonitorWarn('Nie udało się zamknąć połączenia IndexedDB terapii GH/IGF-1', error, { step: '8O-11a-c', context: contextLabel || 'gh-therapy-indexeddb-close' });
    }
  }
  async function saveTherapyPointsToDB(pts){
    let db = null;
    try {
      db = await openTherapyDB();
      const tx = db.transaction(GH_STORE_NAME, 'readwrite');
      const store = tx.objectStore(GH_STORE_NAME);
      // Wyczyść istniejące dane
      await new Promise((res, rej) => {
        const clearReq = store.clear();
        clearReq.onsuccess = () => res();
        clearReq.onerror = () => rej(clearReq.error);
      });
      if (Array.isArray(pts)) {
        for (const pt of pts) {
          // Używamy put, aby zastąpić istniejące rekordy o tym samym id
          await new Promise((res, rej) => {
            const putReq = store.put(pt);
            putReq.onsuccess = () => res();
            putReq.onerror = () => rej(putReq.error);
          });
        }
      }
      // Zakończ transakcję
      await new Promise((res, rej) => {
        tx.oncomplete = () => res();
        tx.onerror = () => rej(tx.error);
        tx.onabort = () => rej(tx.error || new Error('IndexedDB transaction aborted'));
      });
    } catch(error) {
      logGhMonitorWarn('Nie udało się zsynchronizować punktów terapii GH z IndexedDB', error);
    } finally {
      closeTherapyDBConnection(db, 'saveTherapyPointsToDB');
    }
  }
  function usunDawnaBazeGh(e) {
    try {
      if (typeof indexedDB === 'undefined' || !indexedDB || typeof indexedDB.deleteDatabase !== 'function') {
        return false;
      }
      const n = indexedDB.deleteDatabase(GH_DB_NAME);
      if (n) {
        n.onerror = function () {
          logGhMonitorWarn(
            'Nie uda\u0142o si\u0119 usun\u0105\u0107 dawnej kopii punkt\xF3w terapii GH z IndexedDB',
            n.error,
            {
              context: e || 'gh-therapy-indexeddb-delete',
            },
          );
        };
      }
      return true;
    } catch (error) {
      logGhMonitorWarn(
        'Nie uda\u0142o si\u0119 usun\u0105\u0107 dawnej kopii punkt\xF3w terapii GH z IndexedDB',
        error,
        {
          context: e || 'gh-therapy-indexeddb-delete',
        },
      );
      return false;
    }
  }
  const ghTherapyBroadcastChannel = (typeof BroadcastChannel !== 'undefined') ? new BroadcastChannel('gh-therapy-sync') : null;
  let ghTherapyBroadcastChannelClosed = false;
  function isGHTherapyBroadcastChannelOpen(){
    return !!(ghTherapyBroadcastChannel && ghTherapyBroadcastChannelClosed !== true);
  }
  function closeGHTherapyBroadcastChannel(contextLabel){
    if (!ghTherapyBroadcastChannel || ghTherapyBroadcastChannelClosed) return false;
    ghTherapyBroadcastChannelClosed = true;
    try {
      if (typeof ghTherapyBroadcastChannel.close === 'function') ghTherapyBroadcastChannel.close();
      return true;
    } catch (error) {
      logGhMonitorWarn('Nie udało się zamknąć BroadcastChannel terapii GH/IGF-1', error, { step: '8O-11b', context: contextLabel || 'gh-therapy-broadcast-channel-close' });
    }
    return false;
  }
  function postGHTherapyBroadcastMessage(message, contextLabel) {
    if (!isGHTherapyBroadcastChannelOpen() || typeof ghTherapyBroadcastChannel.postMessage !== 'function') {
      return false;
    }
    try {
      if (message && typeof message === 'object' && !message.tabId) {
        try {
          const t = typeof window !== 'undefined' ? window.VildaPersistence : null;
          if (t && typeof t.getTabId === 'function') {
            message.tabId = t.getTabId();
          } else {
            if (typeof window !== 'undefined' && window.sessionStorage) {
              message.tabId = window.sessionStorage.getItem('vildaTabIdV1') || '';
            }
          }
        } catch {}
      }
      ghTherapyBroadcastChannel.postMessage(message);
      return true;
    } catch (error) {
      logGhMonitorWarn('Nie uda\u0142o si\u0119 wys\u0142a\u0107 komunikatu BroadcastChannel terapii GH/IGF-1', error, {
        step: '8O-11b',
        context: contextLabel || 'gh-therapy-broadcast-channel-post',
      });
    }
    return false;
  }
  function registerGHTherapyBroadcastChannelLifecycleCleanup(){
    try {
      if (!ghTherapyBroadcastChannel || typeof window === 'undefined' || typeof window.addEventListener !== 'function') return false;
      const cleanup = function(){ closeGHTherapyBroadcastChannel('gh-therapy-broadcast-channel-page-lifecycle'); };
      window.addEventListener('pagehide', cleanup, { once: true });
      window.addEventListener('beforeunload', cleanup, { once: true });
      return true;
    } catch (error) {
      logGhMonitorWarn('Nie udało się podpiąć lifecycle cleanup BroadcastChannel terapii GH/IGF-1', error, { step: '8O-11b', context: 'gh-therapy-broadcast-channel-lifecycle-bind' });
    }
    return false;
  }
  registerGHTherapyBroadcastChannelLifecycleCleanup();
  function attachOverlayA11y(overlay, modal, opts){
    const o = opts || {};
    try {
      modal.setAttribute('role', 'dialog');
      modal.setAttribute('aria-modal', 'true');
      if (o.labelledBy && o.labelledBy.id) {
        modal.setAttribute('aria-labelledby', o.labelledBy.id);
      } else if (o.label) {
        modal.setAttribute('aria-label', o.label);
      }
    } catch (error) { logGhMonitorWarn('Nie udało się ustawić atrybutów a11y overlaya GH', error); }
    function onKey(ev){
      if (ev && (ev.key === 'Escape' || ev.keyCode === 27)) {
        if (typeof ev.preventDefault === 'function') ev.preventDefault();
        close();
      }
    }
    function close(){
      try { document.removeEventListener('keydown', onKey, true); } catch (error) { logGhMonitorWarn('Zignorowany błąd pomocniczy w monitorze terapii GH/IGF-1', error); }
      if (overlay && overlay.parentNode) overlay.parentNode.removeChild(overlay);
      if (typeof o.onClose === 'function') { try { o.onClose(); } catch (error) { logGhMonitorWarn('Zignorowany błąd pomocniczy w monitorze terapii GH/IGF-1', error); } }
    }
    try { document.addEventListener('keydown', onKey, true); } catch (error) { logGhMonitorWarn('Zignorowany błąd pomocniczy w monitorze terapii GH/IGF-1', error); }
    try {
      overlay.addEventListener('click', function(ev){ if (ev && ev.target === overlay) close(); });
      modal.addEventListener('click', function(ev){ if (ev && typeof ev.stopPropagation === 'function') ev.stopPropagation(); });
    } catch (error) { logGhMonitorWarn('Zignorowany błąd pomocniczy w monitorze terapii GH/IGF-1', error); }
    try { if (o.primaryBtn && typeof o.primaryBtn.focus === 'function') o.primaryBtn.focus(); } catch (error) { logGhMonitorWarn('Zignorowany błąd pomocniczy w monitorze terapii GH/IGF-1', error); }
    return close;
  }
  function showInfoOverlay(message, header){
    const existing = document.getElementById('ghInfoOverlay');
    if (existing && existing.parentNode) existing.parentNode.removeChild(existing);
    const overlay = document.createElement('div');
    overlay.id = 'ghInfoOverlay';
    overlay.style.position = 'fixed';
    overlay.style.top = '0';
    overlay.style.left = '0';
    overlay.style.width = '100%';
    overlay.style.height = '100%';
    overlay.style.background = 'rgba(0,0,0,0.5)';
    overlay.style.display = 'flex';
    overlay.style.alignItems = 'center';
    overlay.style.justifyContent = 'center';
    overlay.style.zIndex = '10000';
    const modal = document.createElement('div');
    modal.style.background = '#fff';
    modal.style.color = '#111';
    modal.style.padding = '1.5rem';
    modal.style.borderRadius = '12px';
    modal.style.boxShadow = '0 4px 12px rgba(0,0,0,0.25)';
    modal.style.maxWidth = '90%';
    modal.style.width = '360px';
    modal.style.textAlign = 'center';
    const hdr = document.createElement('strong');
    hdr.id = 'ghInfoOverlayHeader';
    hdr.textContent = header || 'Informacja';
    hdr.style.display = 'block';
    hdr.style.fontSize = '1.1rem';
    hdr.style.marginBottom = '0.6rem';
    const msg = document.createElement('p');
    msg.textContent = message == null ? '' : String(message);
    msg.style.fontSize = '1rem';
    msg.style.margin = '0 0 1rem';
    msg.style.lineHeight = '1.4';
    const okBtn = document.createElement('button');
    okBtn.type = 'button';
    okBtn.textContent = 'OK';
    okBtn.classList.add('btn-accent');
    okBtn.style.padding = '0.5rem 1rem';
    okBtn.style.borderRadius = '8px';
    okBtn.style.border = 'none';
    okBtn.style.cursor = 'pointer';
    modal.appendChild(hdr);
    modal.appendChild(msg);
    modal.appendChild(okBtn);
    overlay.appendChild(modal);
    document.body.appendChild(overlay);
    const close = attachOverlayA11y(overlay, modal, { labelledBy: hdr, primaryBtn: okBtn });
    okBtn.addEventListener('click', function(){ close(); });
  }
  function showDeleteConfirmOverlay(id){
    if (ghTylkoOdczyt()) {
      return; /* P-GH-DO-KARTY 5a: zmiany punktów tylko w Karcie pacjenta */
    }
    // Jeżeli istnieje już overlay usuwania, usuń go przed utworzeniem nowego
    const existing = document.getElementById('ghDeleteOverlay');
    if (existing && existing.parentNode) {
      existing.parentNode.removeChild(existing);
    }
    // Utwórz kontener overlay – przykrywa całą stronę lekko przyciemnionym tłem
    const overlay = document.createElement('div');
    overlay.id = 'ghDeleteOverlay';
    overlay.style.position = 'fixed';
    overlay.style.top = '0';
    overlay.style.left = '0';
    overlay.style.width = '100%';
    overlay.style.height = '100%';
    // Półprzezroczyste tło zaciemniające – wykorzystujemy czarny z przezroczystością
    overlay.style.background = 'rgba(0,0,0,0.5)';
    overlay.style.display = 'flex';
    overlay.style.alignItems = 'center';
    overlay.style.justifyContent = 'center';
    overlay.style.zIndex = '10000';
    // Utwórz okno modalne z komunikatem
    const modal = document.createElement('div');
    // Tło modalu zależy od aktywnego motywu – jeżeli istnieją zmienne CSS, użyj ich, inaczej kolor biały
    modal.style.background = getComputedStyle(document.documentElement).getPropertyValue('--card') || '#fff';
    // Kolor tekstu z motywu lub ciemny
    const textColor = getComputedStyle(document.documentElement).getPropertyValue('--text').trim() || '#111';
    modal.style.color = textColor;
    modal.style.padding = '1.5rem';
    modal.style.borderRadius = '12px';
    modal.style.boxShadow = '0 4px 12px rgba(0,0,0,0.25)';
    modal.style.maxWidth = '90%';
    modal.style.width = '360px';
    modal.style.textAlign = 'center';
    // Nagłówek ostrzeżenia
    const header = document.createElement('strong');
    header.textContent = 'Czy na pewno usunąć punkt?';
    header.style.display = 'block';
    header.style.fontSize = '1.1rem';
    header.style.marginBottom = '0.6rem';
    header.style.color = getComputedStyle(document.documentElement).getPropertyValue('--danger').trim() || '#c62828';
    // Treść ostrzeżenia
    const msg = document.createElement('p');
    msg.textContent = 'Usunięty punkt zostanie trwale usunięty z listy. Tego działania nie można cofnąć.';
    msg.style.fontSize = '1rem';
    msg.style.margin = '0 0 1.2rem';
    msg.style.lineHeight = '1.4';
    // Kontener na przyciski – rozmieszcza je obok siebie
    const btnWrap = document.createElement('div');
    btnWrap.style.display = 'flex';
    btnWrap.style.gap = '0.5rem';
    btnWrap.style.justifyContent = 'center';
    // Przycisk anulowania
    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.textContent = 'Anuluj';
    /*
     * Nie używamy klasy `.btn-accent` dla przycisku anulowania.  Zamiast tego
     * stylujemy go neutralnie: jasne tło, delikatna ramka i kolor tekstu
     * zgodny z motywem.  Dzięki temu przycisk „Anuluj” nie wygląda jak
     * główny przycisk akcji i jest wyraźnie odróżniony od czerwonego
     * przycisku potwierdzającego.
     */
    cancelBtn.style.padding = '0.5rem 1rem';
    cancelBtn.style.borderRadius = '8px';
    cancelBtn.style.cursor = 'pointer';
    // Jasne tło – użyj koloru karty lub domyślnego białego, co zapewnia
    // kontrast na przyciemnionym overlayu.
    const cardBg = getComputedStyle(document.documentElement).getPropertyValue('--card').trim() || '#fff';
    cancelBtn.style.background = cardBg;
    // Delikatna ramka, aby przycisk był widoczny na różnych tłach
    cancelBtn.style.border = '1px solid #ccc';
    // Kolor tekstu zgodny z motywem; tekstColor został obliczony wcześniej
    cancelBtn.style.color = textColor;
    let closeOverlay = function(){ if (overlay && overlay.parentNode) overlay.parentNode.removeChild(overlay); };
    cancelBtn.addEventListener('click', () => { closeOverlay(); });
    // Przycisk potwierdzający usunięcie
    const confirmBtn = document.createElement('button');
    confirmBtn.type = 'button';
    confirmBtn.textContent = 'Usuń';
    confirmBtn.style.padding = '0.5rem 1rem';
    confirmBtn.style.borderRadius = '8px';
    confirmBtn.style.border = 'none';
    confirmBtn.style.cursor = 'pointer';
    // Kolor tła: użyj zmiennej --danger (czerwony) jeśli dostępna, w innym wypadku domyślna wartość
    const dangerColor = getComputedStyle(document.documentElement).getPropertyValue('--danger').trim() || '#c62828';
    confirmBtn.style.background = dangerColor;
    confirmBtn.style.color = '#fff';
    confirmBtn.addEventListener('click', () => {
      // Usuń punkt leczenia i zamknij overlay
      try {
        removeTherapyPoint(id);
      } catch(error) {
        logGhMonitorWarn('Nie udało się usunąć punktu terapii GH z overlaya potwierdzenia', error, { id });
      }
      closeOverlay();
    });
    // Dodaj przyciski do kontenera
    btnWrap.appendChild(cancelBtn);
    btnWrap.appendChild(confirmBtn);
    // Złóż elementy modalu
    header.id = 'ghDeleteOverlayHeader';
    modal.appendChild(header);
    modal.appendChild(msg);
    modal.appendChild(btnWrap);
    overlay.appendChild(modal);
    // Dodaj overlay do dokumentu
    document.body.appendChild(overlay);
    // a11y + zamykanie Esc/tło; fokus na przycisku Anuluj (bezpieczny domyślny).
    closeOverlay = attachOverlayA11y(overlay, modal, { labelledBy: header, primaryBtn: cancelBtn });
  }
  function showEditInfoOverlay(){
    // Usuń istniejący overlay, jeśli występuje
    const existing = document.getElementById('ghEditOverlay');
    if (existing && existing.parentNode) {
      existing.parentNode.removeChild(existing);
    }
    // Utwórz kontener overlay
    const overlay = document.createElement('div');
    overlay.id = 'ghEditOverlay';
    overlay.style.position = 'fixed';
    overlay.style.top = '0';
    overlay.style.left = '0';
    overlay.style.width = '100%';
    overlay.style.height = '100%';
    overlay.style.background = 'rgba(0, 0, 0, 0.5)';
    overlay.style.display = 'flex';
    overlay.style.alignItems = 'center';
    overlay.style.justifyContent = 'center';
    overlay.style.zIndex = '10000';
    // Stwórz okno modalne
    const modal = document.createElement('div');
    modal.style.background = '#fff';
    modal.style.color = '#111';
    modal.style.padding = '1.5rem';
    modal.style.borderRadius = '12px';
    modal.style.boxShadow = '0 4px 12px rgba(0,0,0,0.25)';
    modal.style.maxWidth = '90%';
    modal.style.width = '360px';
    modal.style.textAlign = 'center';
    // Nagłówek komunikatu
    const header = document.createElement('strong');
    // W trybie edycji chcemy zakomunikować użytkownikowi, że pracuje
    // nad istniejącym punktem, a nie wczytuje nowe dane. Nadajemy
    // bardziej profesjonalny tytuł.
    header.textContent = 'Edytujesz punkt leczenia';
    header.id = 'ghEditOverlayHeader';
    header.style.display = 'block';
    header.style.fontSize = '1.1rem';
    header.style.marginBottom = '0.6rem';
    // Treść komunikatu
    const msg = document.createElement('p');
    // Wskazujemy użytkownikowi, jak zakończyć edycję – należy wybrać
    // odpowiedni rodzaj wizyty, aby zapisać zmodyfikowane dane. Używamy
    // prostej, profesjonalnej formy.
    msg.textContent = 'Dane z wybranego punktu zostały wczytane do formularza. Wprowadź potrzebne zmiany, a następnie zapisz je, klikając odpowiedni przycisk określający rodzaj wizyty: Włączenie, Kontynuacja lub Zakończenie.';
    msg.style.fontSize = '1rem';
    msg.style.margin = '0 0 1rem';
    msg.style.lineHeight = '1.4';
    // Przycisk zamykający
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.textContent = 'Rozumiem';
    // Dodaj klasę akcentową, jeśli istnieje stylizacja Liquid Glass
    closeBtn.classList.add('btn-accent');
    closeBtn.style.padding = '0.5rem 1rem';
    closeBtn.style.borderRadius = '8px';
    closeBtn.style.border = 'none';
    closeBtn.style.cursor = 'pointer';
    // Złóż elementy
    modal.appendChild(header);
    modal.appendChild(msg);
    modal.appendChild(closeBtn);
    overlay.appendChild(modal);
    // Dodaj overlay do dokumentu
    document.body.appendChild(overlay);
    // a11y + zamykanie Esc/tło; fokus na przycisku „Rozumiem".
    const closeEditInfo = attachOverlayA11y(overlay, modal, { labelledBy: header, primaryBtn: closeBtn });
    closeBtn.addEventListener('click', () => { closeEditInfo(); });
  }
  function highlightTherapyButton(type){
    const ids = { start: 'btnGhStart', continue: 'btnGhContinue', end: 'btnGhEnd' };
    ['btnGhStart', 'btnGhContinue', 'btnGhEnd'].forEach((id) => {
      const b = document.getElementById(id);
      if (b) {
        b.classList.remove('gh-selected');
      }
    });
    if (type && ids[type]){
      const btn = document.getElementById(ids[type]);
      if (btn) {
        btn.classList.add('gh-selected');
      }
    }
  }
  function showEditNotice(){
    const bar = document.getElementById('ghTherapyBtnBar');
    if (!bar) return;
    let notice = document.getElementById('ghEditNotice');
    if (!notice){
      notice = document.createElement('div');
      notice.id = 'ghEditNotice';
      notice.style.textAlign = 'center';
      // Używamy czerwonego koloru zbliżonego do tonu ostrzeżenia; var(--danger)
      // może nie być dostępne w stylu inline, dlatego wskazujemy konkretną wartość.
      notice.style.color = '#c62828';
      notice.style.marginBottom = '0.5rem';
      notice.style.fontSize = '0.9rem';
      notice.style.fontWeight = '500';
      // Profesjonalny komunikat dla użytkownika, opisujący krok końcowy w edycji.
      notice.textContent = 'Edycja punktu: po wprowadzeniu zmian wybierz odpowiedni rodzaj wizyty (Włączenie, Kontynuacja lub Zakończenie), aby zapisać zmodyfikowany punkt.';
      bar.parentNode.insertBefore(notice, bar);
    }
  }
  function hideEditNotice(){
    const notice = document.getElementById('ghEditNotice');
    if (notice && notice.parentNode){
      notice.parentNode.removeChild(notice);
    }
    // Usuń podświetlenie z przycisków
    highlightTherapyButton(null);
  }
  let currentEditingId = null;
  /* P-GH-EDYCJA-LISTA (2026-10-06): edycja punktu GH dotyczy wylacznie punktu z biezacej listy pacjenta sesji karty, przy ktorym ja otwarto. Gdy punktu nie ma na liscie (inna lista, usuniecie) albo pacjent sesji karty jest inny niz przy otwarciu edycji (oba znaczniki niepuste), edycja konczy sie bez zmiany danych: endPointEdit() zeruje tylko stan edycji i chowa formularz - nie dotyka listy, modulu, kanalu ani bazy (to nie jest reset resetGhMonitorPersistState()). Zapis edycji takiego punktu konczy sie komunikatem, bez zapisu. Odswiezenie strony u tego samego pacjenta (ta sama lista) zachowuje edycje. */
  let editPatientId = null;
  /* P-GH-EDYCJA-ODCISK (2026-10-07): odcisk edytowanego punktu z chwili otwarcia edycji (pointFingerprint: JSON z kluczami posortowanymi). Gdy znacznik pacjenta jest pusty przy otwarciu albo przy wczytaniu listy, P-GH-EDYCJA-LISTA nie moze porownac pacjentow; wtedy edycja trwa tylko, gdy punkt o tym id na biezacej liscie jest taki sam jak przy otwarciu. Oba znaczniki niepuste - regula jak dotad. Rejestr: docs/clinical/ALGORITHMS.md, P-GH-EDYCJA-ODCISK. */
  let editPointFingerprint = null;
  function pointFingerprint(t) {
    try {
      return t && typeof t === 'object'
        ? JSON.stringify(t, function (key, v) {
            return v && typeof v === 'object' && !Array.isArray(v)
              ? Object.keys(v)
                  .sort()
                  .reduce(function (o, K) {
                    o[K] = v[K];
                    return o;
                  }, {})
              : v;
          })
        : null;
    } catch {
      return null;
    }
  }
  /* P-GH-PUNKTY-API rata 2 (2026-10-07): regula punktu (rodzaj, wiek, wartosci, dawka z dawki podawanej, edycja w miejscu, zapis listy) pochodzi z VildaGhPunkty (vilda_gh_punkty.js); bez modulu, przy innej wersji API (np. plik rata 1 z pamieci przegladarki) albo przy module dawki bez funkcji preparat monitor nie zapisuje i prosi o odswiezenie strony (rata 3, D5: stary kod regul punktu usuniety). Kolejnosc, komunikaty, zapis i sygnaly bez zmian; sprawdzenie edycji spoza listy i zmiany pacjenta (P-GH-EDYCJA-LISTA, P-GH-EDYCJA-PACJENT) zostaje w monitorze i idzie pierwsze. Rejestr: docs/clinical/ALGORITHMS.md, P-GH-PUNKTY-API. */
  /* P-GH-DAWKA-BEZ-MODULU (D6, 2026-10-07): bez modulu dawki (VildaGhDawka z funkcja preparat) monitor nie zapisuje zadnego punktu i prosi o odswiezenie strony (showAppNotLoadedNotice) - dotad zapisywal Increlex z polowa dawki (bez x 2), a nowy punkt Ngenla z karty z dawka tygodniowa jako dobowa. Ostrzezenie o uszkodzonych wpisach nad tabela (updateDamagedPointsNote) nie zapisuje i korzysta z bramki sprzed D6 (ghPointsApi). Rejestr: docs/clinical/ALGORITHMS.md, P-GH-DAWKA-BEZ-MODULU. */
  /* P-GH-DO-KARTY etap 4a, rata 1 (2026-12-02): monitor przyjmuje tylko API wersji 5 (wersja 4 + regula zmiany listy sprawdzZmiane/sprawdzUsuniecie, usun, podawanaZPunktu - monitor ich nie wola; edycja i usuwanie w DocPro bez zmian do etapu 5). Rejestr: docs/clinical/ALGORITHMS.md, P-GH-PUNKTY-ZMIANA. */
  function ghPointsApi() {
    try {
      const pointsApi = window.VildaGhPunkty,
        doseModule = window.VildaGhDawka;
      return pointsApi && pointsApi.wersja === 5 && !(doseModule && typeof doseModule.preparat !== 'function') ? pointsApi : null;
    } catch {
      return null;
    }
  }
  function ghPointsApiForSave() {
    try {
      const pointsApi = ghPointsApi(),
        doseModule = window.VildaGhDawka;
      return pointsApi && doseModule && typeof doseModule.preparat === 'function' ? pointsApi : null;
    } catch {
      return null;
    }
  }
  function editFieldValue(e, n) {
    const t = document.getElementById(e);
    return t ? t.value : n;
  }
  function saveEditedPointWithApi(e, pointsApi) {
    const n = pointsApi.polaZPodawanej(
      {
        typ: e,
        lata: editFieldValue('ghEditAge'),
        miesiace: editFieldValue('ghEditAgeMonths'),
        masa: editFieldValue('ghEditWeight'),
        wzrost: editFieldValue('ghEditHeight'),
        wiekKostny: editFieldValue('ghEditBoneAge', ''),
        podawana: editFieldValue('ghEditDose'),
        preparat: editFieldValue('ghEditDrug', null),
        program: editFieldValue('therProg', null),
        igf1: editFieldValue('ghEditIgf1'),
        dniIgf: editFieldValue('ghEditIgfDays'),
      },
      'karta',
    );
    if (!n.ok) {
      showInfoOverlay(n.komunikat);
      return;
    }
    if (!pointsApi.zmienWMiejscu(window.ghTherapyPoints, currentEditingId, n.pola).ok) {
      /* P-GH-EDYCJA-LISTA */
      endPointEdit();
      try {
        renderTherapyTable();
      } catch (error) {
        logGhMonitorWarn('Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1', error);
      }
      showInfoOverlay(
        'Nie zapisano zmian: edytowany punkt nie nale\u017Cy do bie\u017C\u0105cej listy punkt\xF3w. Otw\xF3rz edycj\u0119 ponownie.',
      );
      return;
    }
    currentEditingId = null;
    try {
      hideEditNotice();
    } catch (error) {
      logGhMonitorWarn('Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1', error);
    }
    hideEditContainer();
    saveTherapyPoints();
    renderTherapyTable();
    notifyGhPointsChanged('gh-point-saved');
  }
  function showAppNotLoadedNotice() {
    showInfoOverlay(
      'Nie zapisano: aplikacja nie wczyta\u0142a si\u0119 w ca\u0142o\u015Bci. Od\u015Bwie\u017C stron\u0119 i spr\xF3buj ponownie.',
    );
  }
  /* P-GH-PUNKTY-USZKODZONE (rata 4, 2026-10-07): uszkodzony wpis listy punktow (nie obiekt: null, liczba, napis) nie niesie danych punktu. Tabela, licznik, wyniki monitorowania, lustro w karcie zaawansowanej i otwarcie edycji pomijaja go (validTherapyPoints, to samo kryterium co API); lista w oknie i w pamieci modulu zostaje bez zmian (zapis stanu DocPro odtwarza ja z okna). Nad tabela ostrzezenie (updateDamagedPointsNote). Zapis z karty, edycja, punkt wsteczny i usuniecie sa wstrzymane z komunikatem (blockIfDamagedPoints, showDamagedPointsDialog); dane zmienia wylacznie klikniecie przycisku naprawy w komunikacie (removeDamagedPoints): lista bez uszkodzonych wpisow, ta sama kolejnosc punktow. Kryterium i teksty: VildaGhPunkty.uszkodzone, bezUszkodzonych, komunikatyUszkodzonych. Rejestr: docs/clinical/ALGORITHMS.md, P-GH-PUNKTY-USZKODZONE. */
  function validTherapyPoints() {
    return Array.isArray(window.ghTherapyPoints)
      ? window.ghTherapyPoints.filter((c) => Object(c) === c)
      : [];
  }
  /* P-GH-UNIEWAZNIENIE (krok 3, R-02; decyzja właściciela 2026-12-08, E): w otwartej wizycie Gabinetu (ta ramka DocPro
     prowadzi bieżącą wizytę) punktu z wcześniejszej wizyty się nie usuwa — unieważnia się go w Karcie pacjenta (Edytuj ›
     Unieważnij punkt), z wymaganą przyczyną zapisaną w Notatkach. „Usuń” takiego punktu jest nieaktywny (aria-disabled — zostaje
     w kolejności fokusu), powód w dymku: po najechaniu, przy fokusie i po dotknięciu; Escape chowa dymek. Punkt z wcześniejszej
     wizyty = jego id jest na liście ghTherapyPoints zapisanej wizyty pacjenta innej niż otwarta (ta sama reguła co Karta,
     VildaGhPunktyKarta.model.wczesniejszePunkty). Punkt dodany w tej wizycie usuwa się jak dotąd. Odczyt wizyt asynchroniczny
     (VildaVault.getPatientVisits), z pamięcią dla pacjenta i wizyty; zanim się skończy (albo po błędzie) usunięcie w otwartej
     wizycie odmawia (GH_WCZESNIEJSZY_BLAD) i czyta od nowa. Poza otwartą wizytą (samodzielny DocPro, kalkulator bez pacjenta,
     podgląd wizyty) bez zmian. Rejestr: docs/clinical/ALGORITHMS.md, P-GH-UNIEWAZNIENIE.
     Przełącznik GH_UNIEWAZNIANIE_WCZESNIEJSZYCH = false przywraca usuwanie jak przed krokiem 3 (wariant w testach e2e
     zapisu wizyty po usunięciu w DocPro; jak DECYZJE.uniewaznianieWczesniejszych w vilda_gh_punkty_karta.js). */
  const GH_UNIEWAZNIANIE_WCZESNIEJSZYCH = true;
  const GH_WCZESNIEJSZY_POWOD = 'Punkt z wcześniejszej wizyty. Unieważnisz go w Karcie pacjenta: Edytuj › Unieważnij punkt.';
  const GH_WCZESNIEJSZY_ODMOWA = 'Nie usunięto: ten punkt jest z wcześniejszej wizyty — unieważnij go w Karcie pacjenta (Edytuj › Unieważnij punkt).';
  const GH_WCZESNIEJSZY_BLAD = 'Nie usunięto: nie udało się sprawdzić, z której wizyty jest punkt. Spróbuj ponownie.';
  /* Decyzja właściciela M 10 (2026-12-11): dwa punkty o tym samym identyfikatorze — „Usuń” w jednym wierszu usuwał oba
     (filtr po id). „Usuń” takich punktów nieaktywny z dymkiem (w każdym kontekście DocPro, także bez otwartej wizyty);
     naprawa — „Napraw identyfikatory” w Karcie pacjenta (decyzje M 4–5). Poza tym DocPro bez zmian. */
  const GH_POWTORZONE_POWOD = 'Dwa punkty mają ten sam identyfikator — napraw je w Karcie pacjenta.';
  const GH_POWTORZONE_ODMOWA = 'Nie usunięto: dwa punkty mają ten sam identyfikator — napraw je w Karcie pacjenta.';
  let ghWczesniejsze = null; // { klucz: 'pacjent|wizyta', stan: 'czeka' | 'ok' | 'blad', ids: Set }
  // Identyfikatory (String) powtórzone na liście punktów (wpisy niebędące obiektem pomijane).
  function ghPowtorzoneIds() {
    const ile = new Map();
    validTherapyPoints().forEach((pt) => {
      const k = String(pt.id);
      ile.set(k, (ile.get(k) || 0) + 1);
    });
    return new Set([...ile].filter(([, n]) => n > 1).map(([k]) => k));
  }
  /* M 6: punkt z wcześniejszej wizyty — jego id albo id sprzed „Napraw identyfikatory” w Karcie (identyfikator z naprawy:
     pierwotny + „~n” + numer, np. „x~n1”, po kolejnej naprawie „x~n1~n1”) jest na liście wcześniejszej wizyty. Ta sama reguła
     co Karta (VildaGhPunktyKarta.model.wczesniejszePunkty, idPrzedNaprawa); nie zależy od danych punktu, więc poprawka dawki
     czy pomiaru w tej wizycie jej nie zmienia. */
  const GH_ID_NAPRAWY = /^([\s\S]*?)~n\d+$/;
  function ghZWczesniejszej(wpis, id) {
    for (let k = String(id); k != null; ) {
      if (wpis.ids.has(k)) {
        return true;
      }
      const m = GH_ID_NAPRAWY.exec(k);
      k = m ? m[1] : null;
    }
    return false;
  }
  function ghWizytaOtwarta() {
    if (!GH_UNIEWAZNIANIE_WCZESNIEJSZYCH) {
      return null;
    }
    try {
      const writer = window.parent?.VildaShell?.captureHomeVisitWriter?.(window);
      if (writer?.isCurrent?.() !== true) {
        return null;
      }
      const pid = currentSessionPatientId();
      const st = pid ? writer.encounter?.state?.(pid) : null;
      return st && st.visitId ? { pid: String(pid), visitId: st.visitId } : null;
    } catch {
      return null;
    }
  }
  function ghWczesniejszeWizyty(wizyta, odNowa) {
    const klucz = wizyta.pid + '|' + wizyta.visitId;
    // Błąd odczytu zostaje do ponowienia przy kliknięciu „Usuń” albo zmiany wizyty (bez pętli odczytów przy trwałym błędzie).
    if (!odNowa && ghWczesniejsze && ghWczesniejsze.klucz === klucz) {
      return ghWczesniejsze;
    }
    // Odczyt od nowa tej samej wizyty (zapis, zmiana stanu wizyty) zostawia do odpowiedzi poprzedni wynik — bez mignięcia
    // dymków; błąd ponownego odczytu go nie kasuje (jak „Najnowsza wizyta” w Karcie, vilda_gh_punkty_karta.js).
    const stary = ghWczesniejsze && ghWczesniejsze.klucz === klucz && ghWczesniejsze.stan === 'ok' ? ghWczesniejsze : null;
    const wpis = { klucz, stan: stary ? 'ok' : 'czeka', ids: stary ? stary.ids : new Set() };
    ghWczesniejsze = wpis;
    Promise.resolve()
      .then(() => window.VildaVault.getPatientVisits(wizyta.pid))
      .then(
        (rows) => {
          if (ghWczesniejsze !== wpis) {
            return;
          }
          const ids = new Set();
          (Array.isArray(rows) ? rows : []).forEach((row) => {
            const p = row && row.payload, v = p ? p.visit : null;
            if (!v || row.patientId !== wizyta.pid || !row.visitId || !row.snapshotId || v.patientId !== wizyta.pid
              || v.visitId !== row.visitId || row.visitId === wizyta.visitId || row.deletedAtISO || p._visitTrashGroup
              || p._visitPatientIdentityOnly === true || !Array.isArray(p.ghTherapyPoints)) {
              return;
            }
            p.ghTherapyPoints.forEach((pt) => {
              if (Object(pt) === pt) {
                ids.add(String(pt.id));
              }
            });
          });
          wpis.ids = ids;
          wpis.stan = 'ok';
          ghOdswiezUsuwanieWczesniejszych();
        },
        () => {
          if (ghWczesniejsze === wpis && !stary) {
            wpis.stan = 'blad';
            ghOdswiezUsuwanieWczesniejszych();
          }
        },
      );
    return wpis;
  }
  // Odmowa usunięcia w otwartej wizycie: punkt z wcześniejszej wizyty albo nieznane pochodzenie (odczyt w toku, błąd).
  function ghOdmowUsunieciaWczesniejszego(id) {
    const wizyta = ghWizytaOtwarta();
    if (!wizyta) {
      return false;
    }
    const wpis = ghWczesniejszeWizyty(wizyta, false);
    if (wpis.stan === 'ok' && !ghZWczesniejszej(wpis, id)) {
      return false;
    }
    if (wpis.stan !== 'ok') {
      ghWczesniejszeWizyty(wizyta, true);
    }
    showInfoOverlay(wpis.stan === 'ok' ? GH_WCZESNIEJSZY_ODMOWA : GH_WCZESNIEJSZY_BLAD);
    return true;
  }
  function ghStylDymku() {
    if (document.getElementById('ghWczesniejszyStyl')) {
      return;
    }
    const st = document.createElement('style');
    st.id = 'ghWczesniejszyStyl';
    // position: fixed — tabela monitora przewija się w poziomie (overflow-x: auto), więc dymek pod ostatnim wierszem
    // byłby ucięty; miejsce dymku liczy ghUmiescDymek z położenia przycisku (pod nim, a bez miejsca w oknie — nad nim).
    st.textContent = '.gh-tipwrap{position:relative;display:inline-block}'
      + '.gh-tipwrap>button[aria-disabled="true"]{opacity:.5;cursor:default}'
      + '.gh-tip{position:fixed;z-index:1000;top:0;left:0;box-sizing:border-box;width:max-content;'
      + 'max-width:min(320px,calc(100vw - 32px));padding:8px 12px;border-radius:8px;background:#14393d;color:#fff;'
      + 'box-shadow:0 6px 18px rgba(20,57,61,.2);font-size:14px;font-weight:400;line-height:1.45;text-align:left;'
      + 'white-space:normal;visibility:hidden;opacity:0;pointer-events:none}'
      + '.gh-tip::after{content:"";position:absolute;left:0;right:0;top:-10px;height:10px}'
      + '.gh-tip.gh-tip--nad::after{top:auto;bottom:-10px}'
      + '.gh-tipwrap:is(:hover,:focus-within,.is-tip-open):not(.is-tip-closed)>.gh-tip{visibility:visible;opacity:1;pointer-events:auto}';
    (document.head || document.documentElement).appendChild(st);
  }
  function ghZdejmijDymek(btn) {
    const wrap = btn.parentNode;
    btn.removeAttribute('data-gh-powtorzone');
    if (btn.hasAttribute('data-gh-wczesniejszy')) {
      btn.removeAttribute('data-gh-wczesniejszy');
      btn.removeAttribute('aria-describedby');
      // Strażnik wizyty DocPro (podgląd wizyty) zarządza wtedy aria-disabled sam.
      if (!btn.hasAttribute('data-docpro-visit-readonly')) {
        btn.removeAttribute('aria-disabled');
      }
    }
    if (wrap && wrap.classList && wrap.classList.contains('gh-tipwrap')) {
      wrap.parentNode.insertBefore(btn, wrap);
      wrap.parentNode.removeChild(wrap);
    }
  }
  // Przycisk nieaktywny z dymkiem: opakowanie .gh-tipwrap, aria-disabled, aria-describedby i znacznik data-gh-wczesniejszy
  // (klik pokazuje dymek zamiast działania). Wspólne dla „Usuń” punktu z wcześniejszej wizyty (P-GH-UNIEWAZNIENIE), przy
  // powtórzonym identyfikatorze (M 10) i dla przycisków zmian punktów w trybie tylko do odczytu (5a).
  function ghZalozDymek(btn, powod, tipId) {
    ghStylDymku();
    let wrap = btn.parentNode;
    if (!wrap.classList || !wrap.classList.contains('gh-tipwrap')) {
      wrap = document.createElement('span');
      wrap.className = 'gh-tipwrap';
      btn.parentNode.insertBefore(wrap, btn);
      wrap.appendChild(btn);
      const tip = document.createElement('span');
      tip.className = 'gh-tip';
      tip.setAttribute('role', 'tooltip');
      wrap.appendChild(tip);
    }
    const tipEl = wrap.querySelector('.gh-tip');
    if (tipEl && tipEl.id !== tipId) {
      tipEl.id = tipId;
    }
    if (tipEl && tipEl.textContent !== powod) {
      tipEl.textContent = powod;
    }
    if (btn.getAttribute('aria-disabled') !== 'true') {
      btn.setAttribute('aria-disabled', 'true');
    }
    if (tipEl && btn.getAttribute('aria-describedby') !== tipEl.id) {
      btn.setAttribute('aria-describedby', tipEl.id);
    }
    if (!btn.hasAttribute('data-gh-wczesniejszy')) {
      btn.setAttribute('data-gh-wczesniejszy', '');
    }
  }
  function ghOdswiezUsuwanieWczesniejszych() {
    const tbody = document.getElementById('ghTherapyTbody');
    if (!tbody) {
      return;
    }
    /* P-GH-DO-KARTY 5a (E5 3): wszystkie zmiany punktów — w Karcie pacjenta; „Usuń”, „Edytuj” i pasek przycisków
       nieaktywne z jednym dymkiem, w każdym kontekście (powłoka aplikacji i samodzielny docpro.html). */
    if (ghTylkoOdczyt()) {
      ghOdczytPrzyciski(tbody);
      return;
    }
    const wizyta = ghWizytaOtwarta(), wpis = wizyta ? ghWczesniejszeWizyty(wizyta, false) : null;
    const powtorzone = ghPowtorzoneIds();
    // M 10: powtórzony identyfikator — w każdym kontekście (przed powodem „z wcześniejszej wizyty”: najpierw naprawa listy).
    // Atrybut data-gh-wczesniejszy oznacza „Usuń” nieaktywny z dymkiem (klik pokazuje dymek) dla obu powodów.
    tbody.querySelectorAll('.delete-gh-pt-btn').forEach((btn, i) => {
      const id = btn.getAttribute('data-id');
      const powtorzony = powtorzone.has(String(id));
      const powod = powtorzony ? GH_POWTORZONE_POWOD
        : (wpis && wpis.stan === 'ok' && ghZWczesniejszej(wpis, id) ? GH_WCZESNIEJSZY_POWOD : null);
      if (!powod) {
        ghZdejmijDymek(btn);
        return;
      }
      // Powtórzony identyfikator: dwa dymki — numer wiersza w id elementu (aria-describedby wskazuje własny dymek); id
      // ustawiany przy każdym odświeżeniu, bo powód może zmienić się z „wcześniejszej wizyty” na powtórzony identyfikator.
      ghZalozDymek(btn, powod, 'ghWczesniejszyTip-' + String(id).replace(/[^A-Za-z0-9_-]/g, '_') + (powtorzony ? '-' + i : ''));
      if (powtorzony && !btn.hasAttribute('data-gh-powtorzone')) {
        btn.setAttribute('data-gh-powtorzone', '');
      } else if (!powtorzony && btn.hasAttribute('data-gh-powtorzone')) {
        btn.removeAttribute('data-gh-powtorzone');
      }
    });
  }
  /* P-GH-DO-KARTY 5a (decyzje właściciela E5 3–4, 2026-12-12; makieta E5-5, E5-10): GH w DocPro tylko do odczytu.
     Punkty leczenia dodaje się i poprawia w Karcie pacjenta w Gabinecie, w otwartej wizycie. Tu: Włączenie, Kontynuacja,
     Zakończenie, Wsteczny punkt, Edytuj i Usuń nieaktywne z dymkiem; funkcje zmian punktów nic nie robią. Lista i wskaźniki
     zostają do podglądu. Belkę nad zakładkami i wpis kontrolny w Terminarzu obsługuje karta (gh_igf_therapy.js). Cofnięcie
     5a: ghTylkoOdczyt() → false (i GH_TYLKO_ODCZYT w gh_igf_therapy.js). */
  const GH_ODCZYT_POWOD = 'Punkty dodasz i poprawisz w Karcie pacjenta w Gabinecie.';
  function ghTylkoOdczyt() {
    return true;
  }
  function ghOdczytPrzyciski(tbody) {
    const karta = document.getElementById('ghTherapyMonitorCard');
    if (karta && !karta.classList.contains('gh-odczyt')) {
      karta.classList.add('gh-odczyt');
    }
    const pasek = document.getElementById('ghTherapyBtnBar');
    const przyciski = [];
    if (pasek) {
      pasek.querySelectorAll('#btnGhStart, #btnGhContinue, #btnGhEnd, #btnGhRetro').forEach((btn) => przyciski.push([btn, btn.id]));
    }
    tbody.querySelectorAll('.edit-gh-pt-btn, .delete-gh-pt-btn').forEach((btn, i) => {
      przyciski.push([btn, (btn.classList.contains('edit-gh-pt-btn') ? 'edytuj-' : 'usun-') + i]);
    });
    przyciski.forEach(([btn, klucz]) => {
      btn.removeAttribute('data-gh-powtorzone');
      ghZalozDymek(btn, GH_ODCZYT_POWOD, 'ghOdczytTip-' + klucz);
    });
  }
  // Widoczny obszar dymku (współrzędne okna): okno, a gdy przodek jest blokiem zawierającym position: fixed (transform,
  // filter, backdrop-filter, contain…) i obcina zawartość (overflow ≠ visible) — także jego pole wewnętrzne. Karta GH
  // w DocPro ma backdrop-filter i overflow: hidden: bez tego dymek przy lewym przycisku paska (5a) wychodził poza kartę
  // i był ucięty (na komputerze z menu bocznym — początek zdania, na telefonie — 1 px), a przy ostatnim wierszu tabeli
  // dymek pod przyciskiem mógł wyjść poza dół karty.
  function ghObszarDymku(tip) {
    const o = { left: 0, top: 0, right: document.documentElement.clientWidth || window.innerWidth, bottom: window.innerHeight };
    for (let el = tip.parentElement; el && el !== document.body && el !== document.documentElement; el = el.parentElement) {
      const cs = getComputedStyle(el), tlo = cs.backdropFilter || cs.webkitBackdropFilter || 'none';
      const blok = cs.transform !== 'none' || cs.perspective !== 'none' || cs.filter !== 'none' || tlo !== 'none'
        || /paint|layout|strict|content/.test(cs.contain || '') || /transform|perspective|filter/.test(cs.willChange || '');
      if (!blok) {
        continue;
      }
      const r = el.getBoundingClientRect(), l = r.left + el.clientLeft, t = r.top + el.clientTop;
      if (cs.overflowX !== 'visible') {
        o.left = Math.max(o.left, l);
        o.right = Math.min(o.right, l + el.clientWidth);
      }
      if (cs.overflowY !== 'visible') {
        o.top = Math.max(o.top, t);
        o.bottom = Math.min(o.bottom, t + el.clientHeight);
      }
      break;
    }
    return o;
  }
  // Dymek pod przyciskiem (wyrównany do jego prawej krawędzi), a gdy pod nim brak miejsca — nad nim; zawsze w widocznym
  // obszarze (okno i karta, która obcina zawartość), z marginesem 8 px.
  function ghUmiescDymek(wrap) {
    const tip = wrap && wrap.querySelector ? wrap.querySelector('.gh-tip') : null;
    const btn = wrap && wrap.querySelector ? wrap.querySelector('button') : null;
    if (!tip || !btn) {
      return;
    }
    const b = btn.getBoundingClientRect(), o = ghObszarDymku(tip);
    const w = tip.offsetWidth, h = tip.offsetHeight, ODSTEP = 8, MARGINES = 8;
    const nad = b.bottom + ODSTEP + h > o.bottom - MARGINES && b.top - ODSTEP - h >= o.top + MARGINES;
    const top = nad ? b.top - ODSTEP - h : b.bottom + ODSTEP;
    const left = Math.max(o.left + MARGINES, Math.min(b.right - w, o.right - MARGINES - w));
    // Przodek z transform albo filter zmienia blok zawierający position: fixed — przesunięcie tego bloku względem okna.
    const r = tip.getBoundingClientRect(), cs = getComputedStyle(tip);
    const dx = r.left - (parseFloat(cs.left) || 0), dy = r.top - (parseFloat(cs.top) || 0);
    tip.classList.toggle('gh-tip--nad', nad);
    // Jedyny zapis stylu elementu w dymku: współrzędne zależą od położenia przycisku (P-STYLE: wyjątek — klasa ich nie poda).
    tip.style.cssText = 'left:' + Math.round(left - dx) + 'px;top:' + Math.round(top - dy) + 'px';
  }
  function ghUmiescWidoczneDymki() {
    document.querySelectorAll('.gh-tipwrap').forEach((wrap) => {
      if (wrap.matches(':hover, :focus-within, .is-tip-open')) {
        ghUmiescDymek(wrap);
      }
    });
  }
  // Klik w „Usuń” punktu z wcześniejszej wizyty (mysz, dotknięcie, Enter, spacja) pokazuje albo chowa dymek; Escape chowa.
  function ghPrzelaczDymek(btn) {
    const wrap = btn.parentNode;
    if (!wrap || !wrap.classList || !wrap.classList.contains('gh-tipwrap')) {
      return;
    }
    ghUmiescDymek(wrap);
    const otwarty = wrap.classList.contains('is-tip-open');
    document.querySelectorAll('.gh-tipwrap.is-tip-open').forEach((x) => x.classList.remove('is-tip-open'));
    wrap.classList.remove('is-tip-closed');
    if (!otwarty) {
      wrap.classList.add('is-tip-open');
    }
  }
  try {
    // 5a: przycisk paska i „Edytuj” nieaktywne z dymkiem — klik (także wywołanie z atrybutu onclick) pokazuje dymek zamiast
    // działania. Faza przechwytywania w dokumencie: przed obsługą przycisku. „Usuń” ma własną obsługę z tym samym skutkiem.
    document.addEventListener('click', (ev) => {
      const btn = ev.target && ev.target.closest ? ev.target.closest('.gh-tipwrap > button[data-gh-wczesniejszy]') : null;
      if (!btn || !ghTylkoOdczyt() || !btn.closest('#ghTherapyMonitorCard')) {
        return;
      }
      ev.preventDefault();
      ev.stopImmediatePropagation();
      ghPrzelaczDymek(btn);
    }, true);
    document.addEventListener('keydown', (ev) => {
      if (ev.key !== 'Escape') {
        return;
      }
      const wrap = ev.target && ev.target.closest ? ev.target.closest('.gh-tipwrap') : null;
      if (!wrap || wrap.classList.contains('is-tip-closed')) {
        return;
      }
      ev.preventDefault();
      ev.stopPropagation();
      wrap.classList.remove('is-tip-open');
      wrap.classList.add('is-tip-closed');
    });
    ['mouseout', 'focusout'].forEach((typ) => document.addEventListener(typ, (ev) => {
      const wrap = ev.target && ev.target.closest ? ev.target.closest('.gh-tipwrap.is-tip-closed') : null;
      if (wrap && !wrap.contains(ev.relatedTarget)) {
        wrap.classList.remove('is-tip-closed');
      }
    }));
    document.addEventListener('pointerdown', (ev) => {
      const wrap = ev.target && ev.target.closest ? ev.target.closest('.gh-tipwrap') : null;
      document.querySelectorAll('.gh-tipwrap.is-tip-open').forEach((x) => {
        if (x !== wrap) {
          x.classList.remove('is-tip-open');
        }
      });
    }, true);
    ['mouseover', 'focusin'].forEach((typ) => document.addEventListener(typ, (ev) => {
      const wrap = ev.target && ev.target.closest ? ev.target.closest('.gh-tipwrap') : null;
      if (wrap) {
        ghUmiescDymek(wrap);
      }
    }));
    window.addEventListener('scroll', ghUmiescWidoczneDymki, { capture: true, passive: true });
    window.addEventListener('resize', ghUmiescWidoczneDymki, { passive: true });
  } catch (error) {
    logGhMonitorWarn('Zignorowany błąd pomocniczy w monitorze terapii GH/IGF-1', error);
  }
  function blockIfDamagedPoints(pointsApi) {
    const n = pointsApi.uszkodzone(window.ghTherapyPoints).length;
    if (!n) {
      return false;
    }
    showDamagedPointsDialog(pointsApi, n);
    return true;
  }
  function showDamagedPointsDialog(pointsApi, count) {
    const texts = pointsApi.komunikatyUszkodzonych(count);
    showInfoOverlay(texts.tresc, texts.naglowek);
    const overlay = document.getElementById('ghInfoOverlay'),
      cancelBtn = overlay && overlay.querySelector('button');
    if (!cancelBtn) {
      return;
    }
    cancelBtn.textContent = 'Anuluj';
    cancelBtn.classList.remove('btn-accent');
    const removeBtn = document.createElement('button');
    removeBtn.type = 'button';
    removeBtn.id = 'ghDamagedRemoveBtn';
    removeBtn.className = 'gh-uszkodzone-napraw';
    removeBtn.textContent = texts.przycisk;
    cancelBtn.parentNode.appendChild(removeBtn);
    removeBtn.addEventListener('click', () => {
      cancelBtn.click();
      try {
        removeDamagedPoints();
      } catch (error) {
        logGhMonitorWarn('Nie uda\u0142o si\u0119 usun\u0105\u0107 uszkodzonych wpis\xF3w listy punkt\xF3w GH', error);
      }
    });
  }
  function removeDamagedPoints() {
    if (ghTylkoOdczyt()) {
      return; /* P-GH-DO-KARTY 5a: zmiany punktów tylko w Karcie pacjenta */
    }
    const pointsApi = ghPointsApiForSave();
    if (!pointsApi) {
      showAppNotLoadedNotice();
      return;
    }
    try {
      loadTherapyPoints();
    } catch (error) {
      logGhMonitorWarn('Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1', error);
    }
    window.ghTherapyPoints = pointsApi.bezUszkodzonych(window.ghTherapyPoints);
    saveTherapyPoints();
    renderTherapyTable();
    notifyGhPointsChanged('gh-damaged-entries-removed');
  }
  function updateDamagedPointsNote(table) {
    const damagedCount = Array.isArray(window.ghTherapyPoints) ? window.ghTherapyPoints.length - validTherapyPoints().length : 0,
      pointsApi = damagedCount ? ghPointsApi() : null;
    let note = document.getElementById('ghTherapyDamagedNote');
    if (!pointsApi) {
      if (note && note.parentNode) {
        note.parentNode.removeChild(note);
      }
      return;
    }
    const tableWrap = table.parentNode && table.parentNode.parentNode;
    if (!note) {
      if (!tableWrap || !tableWrap.parentNode) {
        return;
      }
      note = document.createElement('div');
      note.id = 'ghTherapyDamagedNote';
      note.className = 'gh-uszkodzone-ostrzezenie';
      note.setAttribute('role', 'status');
      tableWrap.parentNode.insertBefore(note, tableWrap);
    }
    note.textContent = '\u26A0 ' + pointsApi.komunikatyUszkodzonych(damagedCount).ostrzezenie;
  }
  function currentSessionPatientId() {
    try {
      return (
        (window.sessionStorage && window.sessionStorage.getItem('vildaCurrentPatientId')) ||
        window._vildaCurrentPatientId ||
        null
      );
    } catch {
      return window._vildaCurrentPatientId || null;
    }
  }
  function editStillValid() {
    if (currentEditingId == null) {
      return true;
    }
    const e = Array.isArray(window.ghTherapyPoints) ? window.ghTherapyPoints : [];
    if (!e.some((t) => t && String(t.id) === String(currentEditingId))) {
      return false;
    }
    const n = currentSessionPatientId();
    if (editPatientId && n) {
      return String(editPatientId) === String(n);
    }
    /* P-GH-EDYCJA-ODCISK */
    if (editPointFingerprint == null) {
      return true;
    }
    const editedPoint = e.find((t) => t && String(t.id) === String(currentEditingId));
    return pointFingerprint(editedPoint) === editPointFingerprint;
  }
  function hideEditContainer() {
    try {
      const e = document.getElementById('ghTherapyEditContainer');
      if (e) {
        e.style.display = 'none';
      }
    } catch (error) {
      logGhMonitorWarn('Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1', error);
    }
  }
  function endPointEdit() {
    currentEditingId = null;
    editPatientId = null;
    editPointFingerprint = null;
    try {
      hideEditNotice();
    } catch (error) {
      logGhMonitorWarn('Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1', error);
    }
    hideEditContainer();
    try {
      const overlay = document.getElementById('ghEditOverlay');
      if (overlay) {
        const closeBtn = overlay.querySelector('button');
        if (closeBtn) {
          closeBtn.click();
        }
        if (overlay.parentNode) {
          overlay.parentNode.removeChild(overlay);
        }
      }
    } catch (error) {
      logGhMonitorWarn('Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1', error);
    }
  }
  function _ghLockRowAge(row){
    if (!row) return;
    ['.adv-age-years', '.adv-age-months'].forEach(function(sel){
      var el = row.querySelector(sel);
      if (el) { el.disabled = true; el.setAttribute('title', 'Wiek punktu terapii — edytuj w module „Monitorowanie leczenia hormonem wzrostu”'); }
    });
  }
  /**
   * Ładuje zapisane punkty leczenia z localStorage do zmiennej globalnej.
   * Jeżeli rekord nie istnieje lub wystąpi błąd parsowania, inicjuje pustą tablicę.
   */
  function loadTherapyPoints() {
    try {
      window.ghTherapyPoints = readGhTherapyPointsFromStorage();
      if (!Array.isArray(window.ghTherapyPoints)) {
        window.ghTherapyPoints = [];
      }
    } catch {
      window.ghTherapyPoints = [];
    }
    /* P-GH-EDYCJA-LISTA */
    try {
      if (!editStillValid()) {
        endPointEdit();
      }
    } catch (error) {
      logGhMonitorWarn('Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1', error);
    }
    /* P-WERDYKT rata 7: konsumenci kontekstu (karta porownania) odswiezaja sie po wczytaniu punktow */
    try {
      document.dispatchEvent(
        new CustomEvent('vilda:therapy-points-changed', {
          detail: {
            source: 'gh',
          },
        }),
      );
    } catch {}
  }
  /**
   * Zapisuje aktualną tablicę `ghTherapyPoints` do localStorage.
   */
  function saveTherapyPoints() {
    /* P-GH-PUNKTY-API rata 3 (D5): zapis listy wylacznie przez VildaGhPunkty.zapisz (pamiec modulu GH_THERAPY_POINTS, bez kopii w IndexedDB ghTherapyDB - P-GH-DOCPRO); bez modulu wolajacy odmawia wczesniej (showAppNotLoadedNotice) */
    const pointsApi =
      ghPointsApiForSave();
    if (pointsApi) {
      pointsApi.zapisz(window.ghTherapyPoints, {
        nadaj: (c) => postGHTherapyBroadcastMessage(c, 'saveTherapyPoints:update'),
        blad: (c) =>
          logGhMonitorWarn('Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1', c),
      });
    }
  }
  /**
   * Renderuje tabelę punktów leczenia w UI.  Odczytuje globalną tablicę
   * `ghTherapyPoints`, sortuje ją i wstawia wiersze do <tbody>.
   */
  function notifyGhPointsChanged(e) {
    try {
      if (
        window.VildaSaveStatusIndicator &&
        typeof window.VildaSaveStatusIndicator.notifyExternalChange === 'function'
      ) {
        window.VildaSaveStatusIndicator.notifyExternalChange(e);
      }
    } catch (error) {
      logGhMonitorWarn('Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1', error);
    }
  }
  /**
   * Usuwa punkt leczenia o podanym identyfikatorze, aktualizuje zapis
   * i renderuje tabelę ponownie.
   * @param {string} id
   */
  function removeTherapyPoint(id) {
    if (ghTylkoOdczyt()) {
      return; /* P-GH-DO-KARTY 5a: zmiany punktów tylko w Karcie pacjenta */
    }
    if (Array.isArray(window.ghTherapyPoints)) {
      /* P-GH-PUNKTY-API rata 3 (D5) */
      const pointsApi = ghPointsApiForSave();
      if (!pointsApi) {
        showAppNotLoadedNotice();
        return;
      }
      /* P-GH-PUNKTY-USZKODZONE */
      if (blockIfDamagedPoints(pointsApi)) {
        return;
      }
      /* M 10: filtr po id usunąłby oba punkty o tym samym identyfikatorze. */
      if (ghPowtorzoneIds().has(String(id))) {
        showInfoOverlay(GH_POWTORZONE_ODMOWA);
        return;
      }
      /* P-GH-UNIEWAZNIENIE: także po potwierdzeniu (wizyta mogła się otworzyć, gdy okno potwierdzenia było na ekranie). */
      if (ghOdmowUsunieciaWczesniejszego(id)) {
        return;
      }
      window.ghTherapyPoints = window.ghTherapyPoints.filter((pt) => String(pt.id) !== String(id));
      saveTherapyPoints();
      renderTherapyTable();
      notifyGhPointsChanged('gh-point-deleted');
      /* P-GH-EDYCJA-LISTA */
      try {
        if (!editStillValid()) {
          endPointEdit();
        }
      } catch (error) {
        logGhMonitorWarn('Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1', error);
      }
      try {
        hideEditNotice();
      } catch (error) {
        logGhMonitorWarn('Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1', error);
      }
    }
  }
  /**
   * Inicjuje tryb edycji punktu leczenia.  Odszukuje punkt po identyfikatorze,
   * przenosi dane do formularzy wejściowych (wiek, waga, wzrost, wiek kostny,
   * dawka, preparat, program), usuwa punkt z listy i odświeża tabelę.
   * Użytkownik może następnie zmodyfikować wartości i ponownie dodać
   * punkt poprzez odpowiedni przycisk (W, K lub Z).
   *
   * @param {string} id identyfikator punktu do edycji
   */
  function editTherapyPoint(id) {
    if (ghTylkoOdczyt()) {
      return; /* P-GH-DO-KARTY 5a: zmiany punktów tylko w Karcie pacjenta */
    }
    if (!Array.isArray(window.ghTherapyPoints)) {
      return;
    }
    const pt = validTherapyPoints().find((p) => String(p.id) === String(id));
    if (pt) {
      currentEditingId = id;
      editPatientId = currentSessionPatientId();
      editPointFingerprint = pointFingerprint(pt);
      try {
        const therapyBtn = document.getElementById('toggleIgfTests'),
          therapyCard = document.getElementById('ghIgfTherapyCard');
        if (therapyBtn && (!therapyCard || therapyCard.style.display === 'none')) {
          therapyBtn.click();
        }
      } catch (error) {
        logGhMonitorWarn('Nie uda\u0142o si\u0119 wykona\u0107 pomocniczej operacji monitora GH', error);
      }
      try {
        const editContainer = document.getElementById('ghTherapyEditContainer');
        if (editContainer) {
          editContainer.style.display = '';
        }
        const ageInput = document.getElementById('ghEditAge');
        if (ageInput) {
          ageInput.value = pt.ageYears != null ? pt.ageYears : '';
        }
        const ageMonthsInput = document.getElementById('ghEditAgeMonths');
        if (ageMonthsInput) {
          ageMonthsInput.value = pt.ageMonths != null ? pt.ageMonths : '';
        }
        const weightInput = document.getElementById('ghEditWeight');
        if (weightInput) {
          weightInput.value = pt.weight != null ? pt.weight : '';
        }
        const heightInput = document.getElementById('ghEditHeight');
        if (heightInput) {
          heightInput.value = pt.height != null ? pt.height : '';
        }
        const boneAgeInput = document.getElementById('ghEditBoneAge');
        if (boneAgeInput) {
          boneAgeInput.value = pt.boneAge != null ? pt.boneAge : '';
        }
        const doseInput = document.getElementById('ghEditDose');
        if (doseInput) {
          doseInput.value = editDoseFieldValue(pt);
          doseInput.dataset.schemat = '';
        }
        {
          const doseInfoEl = document.getElementById('ghEditDoseInfo');
          if (doseInfoEl) {
            delete doseInfoEl.dataset.komunikat;
          }
        }
        const drugSelect = document.getElementById('ghEditDrug');
        if (drugSelect) {
          for (; drugSelect.firstChild; ) drugSelect.removeChild(drugSelect.firstChild);
          let available = [];
          if (pt.program && DRUGS_BY_PROGRAM_EDIT[pt.program]) {
            available = DRUGS_BY_PROGRAM_EDIT[pt.program];
          } else {
            available = GH_DRUGS_EDIT.concat(IGF_DRUGS_EDIT);
          }
          available.forEach((drugName) => {
            const opt = document.createElement('option');
            opt.value = drugName;
            opt.textContent = drugName;
            drugSelect.appendChild(opt);
          });
          if (pt.drug) {
            drugSelect.value = pt.drug;
          }
        }
        try {
          const igfInput = document.getElementById('ghEditIgf1');
          if (igfInput) {
            igfInput.value = pt.igf1 != null && isFinite(pt.igf1) ? pt.igf1 : '';
          }
          const igfDaysInput = document.getElementById('ghEditIgfDays');
          if (igfDaysInput) {
            igfDaysInput.value = pt.igf1DaysSinceDose != null && isFinite(pt.igf1DaysSinceDose) ? pt.igf1DaysSinceDose : '';
          }
        } catch (error) {
          logGhMonitorWarn('Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1', error);
        }
        try {
          if (typeof window.ghEditDoseLabelUpdate === 'function') {
            window.ghEditDoseLabelUpdate();
          }
        } catch {}
        const progSel = document.getElementById('therProg');
        if (progSel && pt.program) {
          progSel.value = pt.program;
          progSel.disabled = true;
        }
        /* P-GH-EDYCJA-KARTA (2026-12-01): otwarcie edycji punktu wpisuje do karty terapii tylko program punktu (zapis edycji saveEditedPointWithApi bierze go z #therProg, P-GH-PROGRAM-EDYCJA). Dotad editTherapyPoint() wpisywalo tez lek, dawke na kg i dawke podawana punktu (kotwica "podawana" jak wpis lekarza), a nic ich nie przywracalo po koncu edycji: nastepny punkt z karty ("Kontynuacja leczenia"), obliczenie w wizycie i wizyta kontrolna braly lek i dawke edytowanego punktu. Edycja nie zmienia danych, ktorych lekarz nie dotknal. Rejestr: docs/clinical/ALGORITHMS.md, P-GH-EDYCJA-KARTA. */
      } catch (error) {
        logGhMonitorWarn('Nie uda\u0142o si\u0119 zaktualizowa\u0107 widoczno\u015Bci powiadomienia edycji GH', error);
      }
      renderTherapyTable();
      try {
        showEditInfoOverlay();
      } catch (error) {
        logGhMonitorWarn('Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1', error);
      }
      try {
        highlightTherapyButton(pt.type);
        showEditNotice();
      } catch (error) {
        logGhMonitorWarn('Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1', error);
      }
    }
  }
  function translateType(type){
    switch(type){
      case 'start': return 'W';      // Włączenie leczenia
      case 'continue': return 'K';   // Kontynuacja leczenia
      case 'end': return 'Z';        // Zakończenie leczenia
      default: return type;
    }
  }
  function fmtNum(value, decimals){
    if (value == null || isNaN(value)) return '—';
    return Number(value).toFixed(decimals).replace('.', ',');
  }
  /* P-SDS-2 (decyzja 4): SDS zawsze 2 miejsca, znak, przecinek — przez silnik. */
  function fmtSdsValue(e) {
    const Ts = typeof window !== 'undefined' ? window.VildaSdsWzrostu : null;
    if (Ts && typeof Ts.fmtSds === 'function') {
      return Ts.fmtSds(e);
    }
    if (e == null || isNaN(e)) {
      return '\u2014';
    }
    const v = Math.round(e * 100) / 100,
      a = Math.abs(v).toFixed(2).replace('.', ',');
    return v === 0 ? a : (v < 0 ? '\u2212' : '+') + a;
  }
  function readSharedPersistSnapshot(){
    try {
      const adapter = (typeof window !== 'undefined' && window.VildaPersistence && typeof window.VildaPersistence.readSharedPersist === 'function')
        ? window.VildaPersistence
        : null;
      if (!adapter) return null;
      return adapter.readSharedPersist({ ensurePersist: false });
    } catch (error) {
      return null;
    }
  }
  /* P-GH-DAWKA-PODAWANA (2026-10-05): edycja punktu i punkt wsteczny przyjmuja dawke podawana (mg/dobe; Ngenla mg/tydzien), a dawka na kg = podawana / masa ciala, wiec zmiana masy nie zmienia dawki podawanej. Punkt historyczny zapisujemy tak, jak wpisano (bez zaokraglania), z ostrzezeniem, gdy wartosc nie pasuje do kroku wstrzykiwacza. Nowy punkt z karty bierze dawke z wyniku karty (po zaokragleniu do kroku). Stare punkty: dawka podawana z doseAbs (Ngenla x 7), bez przepisywania zapisu. Teksty: vilda_gh_dawka.js. Rejestr: docs/clinical/ALGORITHMS.md, P-GH-DAWKA-PODAWANA. */
  function ghDoseModule() {
    return typeof window !== 'undefined' && window.VildaGhDawka ? window.VildaGhDawka : null;
  }
  /* P-GH-INCRELEX-PODANIE (2026-10-05): Increlex - edycja i punkt wsteczny przyjmuja dawke NA PODANIE (2x na dobe); zapis punktu bez zmian formatu: dose = mg/kg/d (2 x podanie / masa), doseAbs = mg/d (2 x podanie). Tabela: 2 x podanie i mg/kg na podanie. Rejestr: docs/clinical/ALGORITHMS.md, P-GH-INCRELEX-PODANIE. */
  function isPerDoseDrug(d) {
    const doseModule = ghDoseModule(),
      drugRules = doseModule && d ? doseModule.preparat(d) : null;
    return !!(drugRules && drugRules.schemat === 'naPodanie');
  }
  function editDoseFieldValue(n) {
    if (!n) {
      return '';
    }
    const weekly = !!(n.doseUnit && /tydz/i.test(n.doseUnit)),
      a =
        n.doseAbs != null && isFinite(n.doseAbs)
          ? parseFloat(n.doseAbs)
          : computeDoseAbs(n.dose, n.weight, n.doseUnit);
    return a == null || !isFinite(a)
      ? ''
      : String(Number((weekly ? a * 7 : isPerDoseDrug(n.drug) ? a / 2 : a).toFixed(3)));
  }
  function updateDoseInfo(fieldPrefix) {
    const el = document.getElementById(fieldPrefix + 'DoseInfo');
    if (!el) {
      return;
    }
    const doseModule = ghDoseModule(),
      drug = (document.getElementById(fieldPrefix + 'Drug') || {}).value || '',
      dose = parseFloat((document.getElementById(fieldPrefix + 'Dose') || {}).value),
      weight = parseFloat((document.getElementById(fieldPrefix + 'Weight') || {}).value);
    if (el.dataset.komunikat) {
      el.textContent = el.dataset.komunikat;
      el.classList.add('gh-dawka-info--uwaga');
      return;
    }
    if (!doseModule || !(dose > 0)) {
      el.textContent = '';
      el.classList.remove('gh-dawka-info--uwaga');
      return;
    }
    const desc = doseModule.opisPola(drug, dose, weight, /^Ngenla/.test(drug) ? 'tygodniowy' : 'dobowy');
    el.textContent = desc.ostrzezenie ? desc.naKg + ' \u2014 ' + desc.ostrzezenie : desc.naKg;
    el.classList.toggle('gh-dawka-info--uwaga', !!desc.ostrzezenie);
  }
  function onDoseFieldInput(fieldPrefix) {
    const el = document.getElementById(fieldPrefix + 'DoseInfo');
    if (el) {
      delete el.dataset.komunikat;
    }
    updateDoseInfo(fieldPrefix);
  }
  function setEditDoseSchedule(S) {
    const f = document.getElementById('ghEditDose'),
      el = document.getElementById('ghEditDoseInfo');
    if (!f) {
      return;
    }
    const scheduleNames = {
        t: 'tygodniowy',
        p: 'naPodanie',
        d: 'dobowy',
      },
      prevSchedule = f.dataset.schemat || '';
    if (prevSchedule && prevSchedule !== S) {
      const doseModule = ghDoseModule(),
        v = parseFloat(f.value);
      f.value = '';
      if (el && doseModule) {
        el.dataset.komunikat = doseModule.komunikatZmianySchematu(
          scheduleNames[prevSchedule] || 'dobowy',
          scheduleNames[S] || 'dobowy',
          v,
        );
      }
    }
    f.dataset.schemat = S;
    updateDoseInfo('ghEdit');
  }
  function applyCardCalculation(u) {
    const doseModule = ghDoseModule(),
      c = typeof window !== 'undefined' ? window.ghTherapyCalc : null;
    if (!doseModule || !doseModule.preparat(u.drug)) {
      return false;
    }
    const weekly = /tydz/.test(u.doseUnit);
    if (c && c.drug === u.drug && isFinite(c.perDayMg) && c.perDayMg > 0 && isFinite(c.weight) && Math.abs(c.weight - u.weight) < 1e-9) {
      u.dose = (weekly ? c.perWeekMg : c.perDayMg) / u.weight;
      u.doseAbs = c.perDayMg;
      return true;
    }
    if (weekly || isPerDoseDrug(u.drug)) {
      u.doseAbs = computeDoseAbs(u.dose, u.weight, u.doseUnit);
      return true;
    }
    return false;
  }
  function formatWeeklyDose(dr, s, l) {
    const doseModule = ghDoseModule();
    if (!doseModule) {
      return `${fmtNum(s, doseDecimals(dr))} mg/tydz
${l} mg/kg/tydz`;
    }
    const n = doseModule.preparat(dr) ? doseModule.podzial(dr, s).wstrzykniec : 0;
    return (
      `${doseModule.fmt(s)} mg/tydz` +
      (n > 1 ? ` \xB7 ${doseModule.wstrzykniecia(n)}` : '') +
      `
${l} mg/kg/tydz`
    );
  }
  /**
   * Oblicza opis dawki w formacie „X mg = Y mg/kg/d”, gdzie X to dawka
   * bezwzględna na dobę (mg), a Y to dawka przeliczona na mg/kg/d.  Jeśli
   * dawka jest tygodniowa (mg/kg/tydz), zostaje przeliczona na dawkę
   * dzienną poprzez podzielenie przez 7.  W przypadku braku danych
   * dotyczących wagi lub dawki zwraca pauzę (—).
   *
   * @param {object} pt Obiekt punktu leczenia
   * @returns {string}
   */
  function formatDoseForDisplay(pt) {
    if (!pt || pt.dose == null || pt.weight == null) {
      return '\u2014';
    }
    let dosePerKgPerDay;
    const doseValue = parseFloat(pt.dose);
    if (!isFinite(doseValue)) {
      return '\u2014';
    }
    const r = !!(pt.doseUnit && pt.doseUnit.toLowerCase().includes('tydz'));
    dosePerKgPerDay = doseValue;
    const weight = parseFloat(pt.weight);
    if (!isFinite(weight)) {
      return '\u2014';
    }
    let dosePerDayMg;
    if (pt && pt.doseAbs != null && isFinite(pt.doseAbs)) {
      dosePerDayMg = parseFloat(pt.doseAbs);
    } else {
      dosePerDayMg = dosePerKgPerDay * weight;
    }
    const absDec = doseDecimals(pt.drug),
      absFormatted = fmtNum(dosePerDayMg, absDec),
      perKgFormatted = fmtNum(dosePerKgPerDay, 3);
    if (r) {
      const s = pt.doseAbs != null && isFinite(pt.doseAbs) ? parseFloat(pt.doseAbs) * 7 : doseValue * weight;
      return formatWeeklyDose(pt.drug, s, perKgFormatted);
    }
    return isPerDoseDrug(pt.drug)
      ? `2 \xD7 ${ghDoseModule().fmt(dosePerDayMg / 2)} mg
${fmtNum(dosePerKgPerDay / 2, 3)} mg/kg na podanie`
      : `${absFormatted} mg/d
${perKgFormatted} mg/kg/d`;
  }
  function computeDoseAbs(dose, weight, doseUnit){
    const d = parseFloat(dose);
    const w = parseFloat(weight);
    if (!isFinite(d) || !isFinite(w)) return undefined;
    let mgKgPerDay = d;
    if (doseUnit && String(doseUnit).toLowerCase().includes('tydz')) {
      mgKgPerDay = d / 7;
    }
    const val = mgKgPerDay * w;
    return isFinite(val) ? val : undefined;
  }
  function doseDecimals(drug){
    switch (String(drug == null ? '' : drug).trim()) {
      case 'Omnitrope 10 mg':
        return 1;
      case 'Genotropin 12 mg':
      case 'Omnitrope 5 mg':
      case 'Genotropin 5,3 mg':
        return 2;
      default:
        return 3;
    }
  }
  function formatAge(years, months){
    // Przyjmujemy całkowite lata z części całkowitej
    const y = Math.floor(years || 0);
    // Jeżeli miesiące są jawnie przekazane, użyj ich; w przeciwnym razie oblicz z części ułamkowej
    let m;
    if (typeof months === 'number' && !isNaN(months)) {
      m = Math.round(months);
    } else {
      const frac = (years || 0) - y;
      m = Math.round(frac * 12);
    }
    // Zwróć wiek w formacie „X l. i Y m.” zgodnie z nowymi wymaganiami (lata i miesiące)
    return `${y}\u00a0l. i ${m}\u00a0m.`;
  }
  function igf1CellInfo(point) {
    const value = point ? parseFloat(point.igf1) : NaN;
    if (point == null || point.igf1 == null || !isFinite(value)) {
      return null;
    }
    const weekly = !!(point.doseUnit && String(point.doseUnit).toLowerCase().includes('tydz'));
    let daysSinceDose = null;
    if (point.igf1DaysSinceDose != null && isFinite(parseFloat(point.igf1DaysSinceDose))) {
      daysSinceDose = Math.round(parseFloat(point.igf1DaysSinceDose));
    }
    let text = fmtNum(value, 1);
    if (daysSinceDose != null) {
      text += ` (d${daysSinceDose})`;
    }
    let warn = false;
    if (weekly) {
      warn = daysSinceDose == null || daysSinceDose < 3 || daysSinceDose > 5;
    }
    return {
      text: text,
      warn: warn,
      weekly: weekly,
    };
  }
  /* P-GH-WZNOWIENIE, czesc 2 (decyzje wlasciciela 2026-11-20, W2 i W4; opis: docs/clinical/ALGORITHMS.md, latka:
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
  const GH_PODPOWIEDZ_BEZ_STARTU =
      'Brak punktu w\u0142\u0105czenia leczenia. Dodaj go (tak\u017Ce wstecznie), aby trend i zmiany liczy\u0142y si\u0119 od startu. Punkty mo\u017Cna dodawa\u0107 w dowolnej kolejno\u015Bci.',
    GH_PODPOWIEDZ_WZNOWIENIE = 'Aby wznowi\u0107 leczenie, dodaj \u201EW\u0142\u0105czenie leczenia\u201D.';
  /** Kursy GH listy i wiersze tabeli w kolejnosci kursow; null bez modulu kursow. Wpis spoza kursow (wiek 0, inny
    rodzaj) idzie w miejsce wg wieku i nalezy do kursu poprzedniego wiersza (przed pierwszym kursem — do kursu 1). */
  function ghKursyMonitora(lista) {
    try {
      const trajectory = typeof window !== 'undefined' ? window.VildaTrajectoryAnalysis : null;
      if (!trajectory || typeof trajectory.ghKursy !== 'function') {
        return null;
      }
      const punkty = Array.isArray(lista) ? lista : [],
        kursy = trajectory.ghKursy(punkty);
      if (!Array.isArray(kursy)) {
        return null;
      }
      const kursPunktu = new Map();
      kursy.forEach((course) => course.punkty.forEach((point) => kursPunktu.set(point, course)));
      const wiek = (point) => (point.ageYears || 0) * 12 + (point.ageMonths || 0),
        poza = punkty
          .map((point, idx) => ({
            pk: point,
            j: idx,
            m: wiek(point),
          }))
          .filter((item) => !kursPunktu.has(item.pk))
          .sort((item, r) => item.m - r.m || item.j - r.j),
        wiersze = [];
      let z = 0,
        biezacy = kursy[0] || null;
      for (
        kursy.forEach((course) =>
          course.punkty.forEach((point) => {
            for (; z < poza.length && poza[z].m < wiek(point); z++)
              wiersze.push({
                p: poza[z].pk,
                kurs: biezacy,
              });
            biezacy = course;
            wiersze.push({
              p: point,
              kurs: course,
            });
          }),
        );
        z < poza.length;
        z++
      )
        wiersze.push({
          p: poza[z].pk,
          kurs: biezacy,
        });
      const wgPunktu = new Map();
      let poprzedni = null;
      wiersze.forEach((courseRow) => {
        courseRow.nowyKurs = !!courseRow.kurs && courseRow.kurs !== poprzedni && courseRow.kurs.numer > 1;
        if (courseRow.kurs) {
          poprzedni = courseRow.kurs;
        }
        if (!wgPunktu.has(courseRow.p)) {
          wgPunktu.set(courseRow.p, courseRow);
        }
      });
      return {
        kursy,
        wiersze,
        wgPunktu,
        wiele: kursy.length > 1,
        biezacy: kursy.length ? kursy[kursy.length - 1] : null,
      };
    } catch (error) {
      logGhMonitorWarn('Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1', error);
      return null;
    }
  }
  /** Wiek punktu jako „10 l. 0 mies.” (pelne miesiace). */
  function ghWiekKursuTekst(point) {
    const m = Math.round(((point && point.ageYears) || 0) * 12 + ((point && point.ageMonths) || 0));
    return Math.floor(m / 12) + ' l. ' + (m % 12) + ' mies.';
  }
  /** Tekst wiersza-separatora kursu k >= 2. */
  function ghOpisKursu(course) {
    return course.wlaczenie
      ? 'Kurs ' + course.numer + ' \u2014 wznowienie w wieku ' + ghWiekKursuTekst(course.wlaczenie)
      : 'Kurs ' +
          course.numer +
          ' \u2014 bez W\u0142\u0105czenia (pierwszy punkt w wieku ' +
          ghWiekKursuTekst(course.punkty[0]) +
          ')';
  }
  function ghWierszKursu(tbody, kolumny, tekst) {
    const tr = document.createElement('tr');
    tr.classList.add('gh-kurs-row');
    const td = document.createElement('td');
    td.colSpan = kolumny;
    td.textContent = tekst;
    tr.appendChild(td);
    tbody.appendChild(tr);
  }
  /** Tabela punktow: separator przed pierwszym wierszem kursu k >= 2; true — separator dodany (zmiana preparatu nie
    porownuje sie wtedy z poprzednim kursem). */
  function ghSeparatorKursu(tbody, courses, point) {
    const courseRow = courses && courses.wiele ? courses.wgPunktu.get(point) : null;
    if (!courseRow || !courseRow.nowyKurs) {
      return false;
    }
    ghWierszKursu(tbody, 9, ghOpisKursu(courseRow.kurs));
    return true;
  }
  /** Program kursu: z jego Wlaczenia, a bez niego z pierwszego punktu kursu. Od P-GH-PROGRAM-BIEZACY — tylko przy
    edycji punktu (#therProg) i jako zapas, gdy kurs nie ma programu biezacego (ghProgramWiersza, ghProgramPola);
    od P-GH-PROGRAM-EDYCJA przy edycji tez tylko zapas: punkt bez programu i bez programu biezacego z chwili punktu
    (ghProgramEdycji). */
  function ghProgramKursu(course) {
    return course
      ? course.wlaczenie && course.wlaczenie.program
        ? course.wlaczenie.program
        : (course.punkty[0] && course.punkty[0].program) || null
      : null;
  }
  /** Kurs, z ktorego #therProg bierze program: przy edycji — kurs edytowanego punktu, inaczej biezacy (ostatni).
    Od P-GH-PROGRAM-EDYCJA przy edycji tylko zapas (ghProgramEdycji, pkt 3). */
  function ghKursProgramu(courses) {
    if (currentEditingId != null) {
      const courseRow = courses.wiersze.find(
        (item) => item.p && String(item.p.id) === String(currentEditingId),
      );
      if (courseRow && courseRow.kurs) {
        return courseRow.kurs;
      }
    }
    return courses.biezacy;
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
   po Wlaczeniu IGF-1) i preparat nalezacy do programu — bez zdarzen i bez zmiany listy (jak dotad). */ /** Rodzaj punktu GH: true — Increlex, false — rhGH, null — punkt bez leku i bez programu (jak Gp_rodzajPunktu Karty). */
  function ghRodzajPunktu(point) {
    return point
      ? point.drug
        ? /^Increlex/.test(String(point.drug))
        : point.program
          ? /^IGF/.test(String(point.program))
          : null
      : null;
  }
  /** Stan biezacy z punktow kursu wg wieku (ostatni = biezacy preparat) — ta sama regula co Gp_biezacy Karty:
    { lek, program, increlex } — rodzaj z ostatniego punktu z lekiem albo programem; lek i program ostatniego punktu,
    a gdy pusty — ostatni wczesniejszy tego samego rodzaju; brak — "". */
  function ghBiezacy(punkty) {
    const lista = Array.isArray(punkty)
      ? punkty.filter(
          (point) => point && (point.type === 'start' || point.type === 'continue' || point.type === 'end'),
        )
      : [];
    let increlex = false;
    for (let idx = lista.length - 1; idx >= 0; idx--) {
      const r = ghRodzajPunktu(lista[idx]);
      if (r !== null) {
        increlex = r;
        break;
      }
    }
    const ost = lista[lista.length - 1] || null,
      zgodny = (pole, wzor) => {
        for (let idx = lista.length - 1; idx >= 0; idx--) {
          const w = lista[idx][pole];
          if (w && wzor.test(String(w)) === increlex) {
            return String(w);
          }
        }
        return '';
      };
    return {
      lek: ost && ost.drug ? String(ost.drug) : zgodny('drug', /^Increlex/),
      program: ost && ost.program ? String(ost.program) : zgodny('program', /^IGF/),
      increlex,
    };
  }
  /** Program biezacy (ghBiezacy(punkty).program); brak — "". */
  function ghProgramBiezacy(punkty) {
    return ghBiezacy(punkty).program;
  }
  /** Punkty biezacego kursu wg wieku: kilka kursow — ostatni kurs (ghKursy); jeden kurs albo brak modulu kursow — cala
    lista (lista = validTherapyPoints()) wg wieku, stabilnie (jak Karta: Gw_punktyProgramu). */
  function ghPunktyBiezacegoKursu(courses, lista) {
    if (courses && courses.wiele && courses.biezacy) {
      return courses.biezacy.punkty;
    }
    const wiek = (point) => (point ? (point.ageYears || 0) * 12 + (point.ageMonths || 0) : 0);
    return (Array.isArray(lista) ? lista : [])
      .map((point, idx) => ({
        pk: point,
        j: idx,
        m: wiek(point),
      }))
      .sort((item, r) => item.m - r.m || item.j - r.j)
      .map((item) => item.pk);
  }
  /** Wiersz „Program terapeutyczny: …” nad tabela: program biezacy biezacego kursu; brak — program jak dotad (dotad). */
  function ghProgramWiersza(courses, dotad) {
    return ghProgramBiezacy(ghPunktyBiezacegoKursu(courses, validTherapyPoints())) || dotad;
  }
  /** #therProg (F, lista z punktami): przy edycji — ghProgramEdycji (od P-GH-PROGRAM-EDYCJA; dotad: kurs edytowanego
    punktu, jak dotad — tylko zapas); inaczej jak wiersz. */
  function ghProgramPola(courses, dotad) {
    return currentEditingId != null ? ghProgramEdycji(courses, dotad) : ghProgramWiersza(courses, dotad);
  }
  /* P-GH-PROGRAM-EDYCJA (decyzja wlasciciela 2026-11-23: „popraw edycje punktu (pytanie 17)”; opis:
   docs/clinical/ALGORITHMS.md, wpis P-GH-PROGRAM-EDYCJA; latka: docs/ZRODLA_ARTEFAKTOW.md). Przy edycji punktu (x != null)
   pole „Program terapeutyczny” (#therProg), a wiec program zapisany edycja (saveEditedPointWithApi: program z #therProg), to:
   1. program edytowanego punktu, gdy jest — takze gdy przeczy lekowi punktu (np. dawny zapis Genotropin z programem
      IGF-1): edycja nie poprawia programu po cichu;
   2. bez programu — program biezacy kursu z chwili tego punktu: ghBiezacy (regula P-GH-PROGRAM-BIEZACY, jak Gp_biezacy
      Karty) na punktach kursu edytowanego punktu wg wieku do edytowanego punktu wlacznie (kilka kursow — kurs punktu
      z ghKursy; jeden kurs albo brak modulu kursow — cala lista wg wieku, jak ghPunktyBiezacegoKursu; punkt spoza
      kursow, np. bez wieku — sam punkt), przy czym edytowany punkt ma lek z formularza edycji (#ghEditDrug; pusty —
      lek punktu): rodzaj z ostatniego punktu z lekiem albo programem, wiec z preparatu wybranego w formularzu; program
      — ostatni wczesniejszy program tego rodzaju. Zmiana preparatu w formularzu edycji takiego punktu liczy pole od nowa
      (ghZmianaPreparatuEdycji: jeden sluchacz change na dokumencie, renderTherapyTable());
   3. bez tego — jak dotad (dotad: program Wlaczenia kursu edytowanego punktu, bez niego jego pierwszego punktu); takze
      gdy w kursie przed punktem nie ma programu rodzaju wybranego preparatu (np. Increlex w kursie bez programu IGF-1).
   Dotad editTherapyPoint() wpisywalo program punktu, a renderTherapyTable() zaraz nadpisywalo go programem Wlaczenia: edycja Kontynuacji Genotropin (SNP)
   po Wlaczeniu Increlex (IGF-1) zapisywala ja — takze bez zadnej zmiany — z programem IGF-1. Edytowanego punktu nie ma juz
   na liscie (usuniety w trakcie edycji: renderTherapyTable() biegnie przed zakonczeniem edycji, endPointEdit) — edycja sie skonczyla: pole jak poza
   edycja (program biezacy). Blokada pola, lista preparatow formularza edycji (#ghEditDrug: preparaty programu punktu albo
   wszystkie), lista preparatow karty (ghPreparatyKarty nic nie robi przy edycji), zapis, walidacja, kursy i sejf — bez
   zmian; zapisane wczesniej punkty nie sa poprawiane. Koniec edycji liczy pole od nowa jak poza edycja takze tam, gdzie
   dotad pole zostawalo z chwili edycji (ghPoKoncuEdycji: zmiana pacjenta w innej ramce, formularz wsteczny), a formularz wstecznego punktu otwarty w trakcie edycji kopiuje program i lek biezacy kursu — to nowy
   punkt, nie edytowany (ghWstecznyZKarty). */
  function ghProgramEdycji(courses, dotad) {
    const lista = validTherapyPoints(),
      point = lista.find((item) => String(item.id) === String(currentEditingId));
    if (!point) {
      return ghProgramWiersza(courses, dotad);
    }
    if (point.program) {
      return String(point.program);
    }
    const courseRow = courses && courses.wiele ? courses.wgPunktu.get(point) : null,
      kurs = courseRow && courseRow.kurs ? courseRow.kurs.punkty : ghPunktyBiezacegoKursu(null, lista),
      idx = kurs.indexOf(point),
      punkt = Object.assign({}, point, {
        drug: editFieldValue('ghEditDrug', '') || point.drug,
      });
    return ghProgramBiezacy((idx >= 0 ? kurs.slice(0, idx) : []).concat([punkt])) || dotad;
  }
  /** Zmiana preparatu w formularzu edycji punktu bez programu: pole „Program terapeutyczny” od nowa (renderTherapyTable(), pkt 2 — rodzaj
    z wybranego preparatu). Punkt z programem (pkt 1) i wpis bez rodzaju punktu (ghBiezacy go pomija, wiec lek nie
    zmienia wyniku) — bez zmian. */
  function ghZmianaPreparatuEdycji(ev) {
    const t = ev && ev.target;
    if (currentEditingId == null || !t || t.id !== 'ghEditDrug') {
      return;
    }
    const point = validTherapyPoints().find((item) => String(item.id) === String(currentEditingId));
    if (
      !(
        !point ||
        point.program ||
        !(point.type === 'start' || point.type === 'continue' || point.type === 'end')
      )
    ) {
      try {
        renderTherapyTable();
      } catch (error) {
        logGhMonitorWarn('Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1', error);
      }
    }
  }
  try {
    if (
      typeof window !== 'undefined' &&
      typeof document !== 'undefined' &&
      !window.__ghProgramEdycjiBound &&
      typeof document.addEventListener === 'function'
    ) {
      window.__ghProgramEdycjiBound = true;
      document.addEventListener('change', ghZmianaPreparatuEdycji);
    }
  } catch {
    /* bez dokumentu — bez sluchacza */
  }
  /** Koniec edycji bez renderTherapyTable() (wpiecia P-GH-PROGRAM-EDYCJA): pole „Program terapeutyczny” od nowa, jak poza edycja (renderTherapyTable()
    z x == null). Dotad endPointEdit() bez renderTherapyTable() zostawial pole z chwili edycji, a z nim program nastepnego punktu z karty: zmiana
    pacjenta w innej ramce (zdarzenie storage vildaCurrentPatientId) i odczyt listy loadTherapyPoints() formularza wstecznego (i() przy
    otwarciu, ghAddRetroPoint), gdy edytowanego punktu nie ma juz na liscie. Tam, gdzie po endPointEdit() idzie renderTherapyTable() (loadTherapyPoints() w
    odswiezeniu, zapis edycji, He), bez zmian. */
  function ghPoKoncuEdycji() {
    try {
      renderTherapyTable();
    } catch (error) {
      logGhMonitorWarn('Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1', error);
    }
  }
  /** Formularz wstecznego punktu (ghOpenRetroForm, wpiecie P-GH-PROGRAM-EDYCJA) kopiuje program pola i preparat karty;
    otwarty w trakcie edycji punktu — program i lek biezacy kursu (ghBiezacy, jak pole poza edycja), nie edytowanego
    punktu: to nowy punkt. Brak programu albo leku biezacego — jak dotad (pole, preparat karty). pole: "program" | "lek". */
  function ghWstecznyZKarty(pole, wartosc) {
    if (currentEditingId == null) {
      return wartosc;
    }
    const lista = validTherapyPoints();
    return pole === 'program'
      ? ghProgramPozaEdycji(lista) || wartosc
      : ghBiezacy(ghPunktyBiezacegoKursu(ghKursyMonitora(lista), lista))[pole] || wartosc;
  }
  /** Program, ktory pole pokazuje poza edycja (renderTherapyTable(), x == null): program biezacy biezacego kursu, a bez niego dawne
    wyrazenie renderTherapyTable() — Wlaczenie biezacego kursu przy kilku kursach, inaczej pierwsze Wlaczenie albo pierwszy punkt listy
    (kolejnosc renderTherapyTable(): wiersze kursow, bez modulu kursow — rodzaj, potem wiek). Formularz wsteczny otwarty w trakcie edycji
    nie bierze wiec programu edytowanego punktu z zablokowanego pola, gdy kurs nie ma programu biezacego (przeglad
    2026-11-23: W Genotropin SNP → K Genotropin PWS → K Increlex bez programu, edycja K PWS — formularz wsteczny SNP
    jak poza edycja, nie PWS). */
  function ghProgramPozaEdycji(lista) {
    const courses = ghKursyMonitora(lista),
      currentProgram = ghBiezacy(ghPunktyBiezacegoKursu(courses, lista)).program;
    if (currentProgram) {
      return currentProgram;
    }
    const typeOrder = {
        start: 0,
        continue: 1,
        end: 2,
      },
      wiek = (point) => (point.ageYears || 0) * 12 + (point.ageMonths || 0),
      ordered = courses
        ? courses.wiersze.map((w) => w.p)
        : lista
            .slice()
            .sort(
              (o, d) =>
                (typeOrder[o.type] ?? 1) - (typeOrder[d.type] ?? 1) || wiek(o) - wiek(d),
            ),
      startPoint = ordered.find((y) => y.type === 'start');
    let program = startPoint && startPoint.program ? startPoint.program : (ordered[0] && ordered[0].program) || '';
    if (courses && courses.wiele) {
      program = ghProgramKursu(courses.biezacy) || program;
    }
    return program ? String(program) : '';
  }
  /** Reczna data kontroli i wlasna liczba dni karty po zdarzeniach zmiany (u() w gh_igf_therapy.js je czysci): wpisane
    wczesniej wracaja przez restoreState karty (bez zdarzen); dawka w trybie pola, ktore lekarz wypelnia (kg albo podawana). */
  function ghPrzywrocDateKarty(przed) {
    const cardApi = typeof window !== 'undefined' ? window.vildaGhIgfPersistApi : null;
    if (
      !przed ||
      !(przed.manualControlDate || przed.customDays) ||
      !cardApi ||
      typeof cardApi.captureState !== 'function' ||
      typeof cardApi.restoreState !== 'function'
    ) {
      return;
    }
    const s = cardApi.captureState();
    if (!s || (s.manualControlDate === przed.manualControlDate && s.customDays === przed.customDays)) {
      return;
    }
    const abs = document.getElementById('therDailyDoseAbs'),
      podawana = !!(abs && abs.dataset && abs.dataset.vildaDawka === 'podawana');
    cardApi.restoreState(
      Object.assign(
        {},
        s,
        podawana
          ? {
              dailyDose: '',
            }
          : {
              dailyDoseAbs: '',
            },
        {
          manualControlDate: przed.manualControlDate,
          customDays: przed.customDays,
        },
      ),
    );
  }
  /** Lista preparatow karty za programem pola (F, poza edycja): tylko gdy wybrany preparat nie nalezy do programu,
    a program pola zgadza sie z rodzajem biezacego preparatu kursu. */
  function ghPreparatyKarty(prog, program, courses) {
    if (currentEditingId != null || !prog || !program || prog.value !== program) {
      return;
    }
    const leki = DRUGS_BY_PROGRAM_EDIT[program],
      lek = document.getElementById('therDrug');
    if (!leki || !lek || leki.indexOf(lek.value) >= 0) {
      return;
    }
    const b = ghBiezacy(ghPunktyBiezacegoKursu(courses, validTherapyPoints()));
    if (/^IGF/.test(program) === b.increlex) {
      try {
        const cardApi = typeof window !== 'undefined' ? window.vildaGhIgfPersistApi : null,
          przed = cardApi && typeof cardApi.captureState === 'function' ? cardApi.captureState() : null;
        prog.dispatchEvent(
          new Event('change', {
            bubbles: true,
          }),
        );
        if (
          b.lek &&
          lek.value !== b.lek &&
          Array.prototype.some.call(lek.options || [], (op) => op.value === b.lek)
        ) {
          lek.value = b.lek;
          lek.dispatchEvent(
            new Event('change', {
              bubbles: true,
            }),
          );
        }
        ghPrzywrocDateKarty(przed);
      } catch (error) {
        logGhMonitorWarn('Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1', error);
      }
    }
  }
  /** Podpowiedz nad formularzem (#ghTherapyStartHint): tekst albo null (ukryta). Jeden kurs: brak Wlaczenia — jak
    dotad; po Zakonczeniu — prosba o Wlaczenie (wznowienie). Kilka kursow: biezacy kurs bez Wlaczenia (W2) — prosba
    o dopisanie Wlaczenia nie pozniej niz pierwszy punkt kursu; po Zakonczeniu — prosba o Wlaczenie. */
  function ghPodpowiedzKursu(courses, lista) {
    const course = courses.biezacy;
    return courses.wiele
      ? course.wlaczenie
        ? course.b != null
          ? GH_PODPOWIEDZ_WZNOWIENIE
          : null
        : 'Kurs ' +
          course.numer +
          ' (po \u201EZako\u0144czeniu leczenia\u201D) nie ma punktu \u201EW\u0142\u0105czenie leczenia\u201D. Dodaj go (tak\u017Ce wstecznie) \u2014 w wieku nie p\xF3\u017Aniejszym ni\u017C pierwszy punkt tego kursu (' +
          ghWiekKursuTekst(course.punkty[0]) +
          ') \u2014 aby czas leczenia, tempo i zmiany liczy\u0142y si\u0119 od wznowienia.'
      : lista.length > 0 && !lista.some((item) => item.type === 'start')
        ? GH_PODPOWIEDZ_BEZ_STARTU
        : course && course.b != null
          ? GH_PODPOWIEDZ_WZNOWIENIE
          : null;
  }
  /** Metryki: grupy punktow kursow (kazda z polem kurs) w kolejnosci kursow. */
  function ghGrupyKursow(courses) {
    const grupy = [];
    let ost;
    courses.wiersze.forEach((courseRow) => {
      if (!grupy.length || courseRow.kurs !== ost) {
        const g = [];
        g.kurs = courseRow.kurs;
        grupy.push(g);
        ost = courseRow.kurs;
      }
      grupy[grupy.length - 1].push(courseRow.p);
    });
    return grupy;
  }
  /** Metryki kilku kursow: wiersze grupy dostaja numer kursu (Gw_kurs) i opis kursu >= 2 (Gw_naglowek). */
  function ghOznaczKurs(metryki, grupa) {
    const course = grupa.kurs;
    if (course) {
      for (let idx = metryki.length - grupa.length; idx < metryki.length; idx++) {
        metryki[idx].Gw_kurs = course.numer;
        if (course.numer > 1) {
          metryki[idx].Gw_naglowek = ghOpisKursu(course);
        }
      }
    }
  }
  /** Tabela metryk: separator przed pierwszym wierszem kursu k >= 2. */
  function ghSeparatorMetryki(tbody, wiersz, poprzedni) {
    if (!(!wiersz || !wiersz.Gw_naglowek || (poprzedni && poprzedni.Gw_kurs === wiersz.Gw_kurs))) {
      ghWierszKursu(tbody, 4, wiersz.Gw_naglowek);
    }
  }
  /** Wiek nowego punktu (karta: #age, #ageMonths) albo edytowanego (formularz edycji) dla reguly kursow. */
  /* ZM 5–7 (decyzja właściciela 2026-12-11, makieta etapu 4c, WK3 i WK6 w. 3): jeden punkt leczenia na wiek w latach
     i miesiącach — jak w Karcie pacjenta (VildaGhPunktZWiersza.zajetyMiesiac, wiek punktu = round(lata × 12 + miesiące)).
     DocPro do etapu 5 odmawia przycisków Włączenie / Kontynuacja / Zakończenie leczenia, punktu wstecznego i „Edytuj”
     ze zmianą wieku na wiek zajęty przez inny punkt — oknem „Informacja” z tekstem ogólnym, tym samym co w Karcie. Edycja
     bez zmiany wieku nie jest sprawdzana (dawne pary z jednego wieku nie blokują poprawki wartości). */
  function ghWiekPunktuMies(p) {
    return Math.round((Number(p.ageYears) || 0) * 12 + (Number(p.ageMonths) || 0));
  }
  function ghTekstZajetegoWieku(wiekM) {
    const m = Math.round(Number(wiekM) || 0);
    return `W wieku ${Math.floor(m / 12)} l. ${m % 12} mies. pacjent ma już punkt leczenia GH.`;
  }
  function ghZajetyWiek(wiekNowy, edytowany) {
    if (!(wiekNowy > 0)) {
      return false;
    }
    const m = Math.round(wiekNowy);
    const lista = (Array.isArray(window.ghTherapyPoints) ? window.ghTherapyPoints : []).filter(
      (p) => p && typeof p === 'object',
    );
    if (edytowany != null) {
      const stary = lista.find((p) => String(p.id) === String(edytowany));
      if (stary && ghWiekPunktuMies(stary) === m) {
        return false;
      }
    }
    return lista.some((p) => (edytowany == null || String(p.id) !== String(edytowany)) && ghWiekPunktuMies(p) === m);
  }
  function ghWiekNowegoPunktu(pointsApi, edytowany) {
    return edytowany != null
      ? pointsApi.wiekMiesZPol(editFieldValue('ghEditAge'), editFieldValue('ghEditAgeMonths'))
      : pointsApi.wiekMiesZPol(
          (document.getElementById('age') || {}).value,
          (document.getElementById('ageMonths') || {}).value,
        );
  }
  /** Formularz wstecznego punktu: rodzaje mozliwe w jakimkolwiek wieku (VildaGhPunkty.dostepneRodzaje, wsteczny);
    false bez zgodnego modulu punktow (wtedy dotychczasowe opcje, a zapis i tak odmowi). Bramka jak ostrzezenie
    o uszkodzonych wpisach (ghPointsApi): opcje formularza nie zaleza od modulu dawki (bez niego odmawia dopiero zapis, D6). */
  function ghRodzajeWsteczne(select, lista) {
    const pointsApi = ghPointsApi();
    if (!pointsApi) {
      return false;
    }
    const r = pointsApi.dostepneRodzaje(lista, {
      wsteczny: true,
    });
    Array.prototype.forEach.call(select.options || [], (o) => {
      if (o.value === 'start') {
        o.disabled = !r.start;
      } else {
        if (o.value === 'continue') {
          o.disabled = !r.continue;
        } else {
          if (o.value === 'end') {
            o.disabled = !r.end;
          }
        }
      }
    });
    select.value = r.domyslny;
    return true;
  }
  function renderTherapyTable() {
    try {
      var _ghCnt = validTherapyPoints().length,
        _ghCntEl = document.getElementById('ghTabMonCount');
      if (_ghCntEl) {
        _ghCntEl.textContent = String(_ghCnt);
      }
      if (typeof window.setModuleMonitorBadge === 'function') {
        window.setModuleMonitorBadge('toggleIgfTests', _ghCnt);
      }
    } catch {}
    const tbody = document.getElementById('ghTherapyTbody');
    if (!tbody) {
      return;
    }
    /* P-GH-PUNKTY-USZKODZONE */
    try {
      updateDamagedPointsNote(tbody);
    } catch (error) {
      logGhMonitorWarn('Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1', error);
    }
    ghMonitorClearHtml(tbody);
    if (validTherapyPoints().length === 0) {
      const tr = document.createElement('tr'),
        td = document.createElement('td');
      td.colSpan = 9;
      td.style.textAlign = 'center';
      td.style.padding = '0.8rem';
      td.textContent = 'Brak zapisanych punkt\xF3w leczenia.';
      tr.appendChild(td);
      tbody.appendChild(tr);
      try {
        const hint0 = document.getElementById('ghTherapyStartHint');
        if (hint0) {
          hint0.style.display = 'none';
        }
      } catch (error) {
        logGhMonitorWarn('Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1', error);
      }
      try {
        renderTherapyMetrics();
      } catch (error) {
        logGhMonitorWarn('Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1', error);
      }
      /* P-GH-DOCPRO: po usunieciu OSTATNIEGO punktu lustro w karcie zaawansowanej tez sie odswieza - wczesniej wiersz usunietego punktu zostawal w advancedGrowthData do przeladowania. */
      try {
        if (typeof syncTherapyToAdvancedGrowth === 'function') {
          syncTherapyToAdvancedGrowth();
        }
      } catch (error) {
        logGhMonitorWarn('Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1', error);
      }
      /* P-GH-PROGRAM-ODBLOKUJ (2026-11-12): pusta lista punktow konczy renderTherapyTable() wczesniej, wiec odblokowanie programu z konca renderTherapyTable()
      (else o.disabled=!1) nie wykonywalo sie nigdy. Po „Wyczysc wszystkie pola”, usunieciu ostatniego punktu albo wczytaniu
      pacjenta bez punktow GH pole „Program terapeutyczny” zostawalo zablokowane do przeladowania strony. Bez punktow program
      nie wynika z punktu „Wlaczenie”, wiec pole jest znow do wyboru. Wartosc programu i obliczenia bez zmian. */
      try {
        const progSel = document.getElementById('therProg');
        if (progSel) {
          progSel.disabled = false;
        }
      } catch (error) {
        logGhMonitorWarn('Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1', error);
      }
      /* P-GH-DO-KARTY 5a (E5 3, plansza 5A1): tryb tylko do odczytu także przy pustej liście — pasek przycisków nieaktywny
         z dymkiem, karta z klasą gh-odczyt (opis „Dodaj punkty…” ukryty). Wcześniej ta gałąź kończyła się przed wywołaniem
         z końca funkcji, więc u pacjenta bez punktów (i bez pacjenta) przyciski wyglądały na aktywne, a klik nic nie robił. */
      try {
        ghOdswiezUsuwanieWczesniejszych();
      } catch (error) {
        logGhMonitorWarn('Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1', error);
      }
      return;
    }
    /* P-GH-WZNOWIENIE czesc 2 */
    const courses = ghKursyMonitora(validTherapyPoints()),
      order = {
        start: 0,
        continue: 1,
        end: 2,
      },
      pts = courses
        ? courses.wiersze.map((row) => row.p)
        : validTherapyPoints().sort((a, b) => {
            const oa = order[a.type] ?? 1,
              ob = order[b.type] ?? 1;
            if (oa !== ob) {
              return oa - ob;
            }
            const ta = (a.ageYears || 0) * 12 + (a.ageMonths || 0),
              tb = (b.ageYears || 0) * 12 + (b.ageMonths || 0);
            return ta - tb;
          });
    if (pts.length > 0) {
      let programName = null;
      for (const startPoint of pts)
        if (startPoint.type === 'start') {
          programName = startPoint.program;
          break;
        }
      if (courses && courses.wiele) {
        programName = ghProgramKursu(courses.biezacy);
      }
      /* P-GH-PROGRAM-BIEZACY */
      programName = ghProgramWiersza(courses, programName);
      if (!programName && pts[0]) {
        programName = pts[0].program;
      }
      if (programName) {
        const progTr = document.createElement('tr');
        progTr.classList.add('gh-program-row');
        const progTd = document.createElement('td');
        progTd.colSpan = 9;
        progTd.style.fontWeight = '600';
        progTd.style.background = 'var(--card, #f3f3f3)';
        progTd.style.textAlign = 'left';
        progTd.style.padding = '0.5rem';
        progTd.textContent = 'Program terapeutyczny: ' + programName;
        progTr.appendChild(progTd);
        tbody.appendChild(progTr);
      }
    }
    let prevDrug = null;
    pts.forEach((pt) => {
      if (ghSeparatorKursu(tbody, courses, pt)) {
        prevDrug = null;
      }
      if (prevDrug != null && pt.drug && String(pt.drug) !== String(prevDrug)) {
        const extraEl = document.createElement('tr');
        extraEl.classList.add('gh-switch-row');
        const switchTd = document.createElement('td');
        switchTd.colSpan = 9;
        switchTd.style.fontWeight = '600';
        switchTd.style.background = '#FFF4E5';
        switchTd.style.color = '#8A4B08';
        switchTd.style.textAlign = 'left';
        switchTd.style.padding = '0.45rem 0.6rem';
        let switchAgeText = '';
        if (pt.ageYears != null || pt.ageMonths != null) {
          const switchYears = Math.floor(pt.ageYears || 0),
            switchMonths = typeof pt.ageMonths === 'number' && !isNaN(pt.ageMonths) ? Math.round(pt.ageMonths) : 0;
          switchAgeText = ` (od ${switchYears}\xA0l. i ${switchMonths}\xA0m.)`;
        }
        switchTd.textContent = `\u{1F504} Zmiana preparatu: ${prevDrug} \u2192 ${pt.drug}${switchAgeText}`;
        extraEl.appendChild(switchTd);
        tbody.appendChild(extraEl);
      }
      if (pt.drug) {
        prevDrug = pt.drug;
      }
      const tr = document.createElement('tr');
      if (currentEditingId && String(pt.id) === String(currentEditingId)) {
        tr.classList.add('editing-gh-pt-row');
      }
      const weightStr = pt.weight != null ? fmtNum(pt.weight, 2) : '\u2014',
        heightStr = pt.height != null ? fmtNum(pt.height, 2) : '\u2014',
        boneAgeStr = pt.boneAge != null ? fmtNum(pt.boneAge, 2) : '\u2014',
        doseStr = formatDoseForDisplay(pt);
      let ageDisplay = '\u2014';
      if (pt.ageYears != null || pt.ageMonths != null) {
        const yVal = Math.floor(pt.ageYears || 0);
        let mVal;
        if (typeof pt.ageMonths === 'number' && !isNaN(pt.ageMonths)) {
          mVal = Math.round(pt.ageMonths);
        } else {
          const frac = (pt.ageYears || 0) - yVal;
          mVal = Math.round(frac * 12);
        }
        ageDisplay = `${yVal}\xA0l. i ${mVal}\xA0m.`;
      }
      const appendTextCell = (text) => {
        const td = document.createElement('td');
        td.textContent = text == null ? '\u2014' : String(text);
        tr.appendChild(td);
      };
      appendTextCell(translateType(pt.type));
      appendTextCell(ageDisplay);
      appendTextCell(weightStr);
      appendTextCell(heightStr);
      appendTextCell(boneAgeStr);
      appendTextCell(pt.drug ? pt.drug : '\u2014');
      appendTextCell(doseStr);
      if (tr.lastChild) {
        tr.lastChild.classList.add('gh-dawka-komorka');
      }
      const igfTd = document.createElement('td'),
        igfInfo = igf1CellInfo(pt);
      if (igfInfo == null) {
        igfTd.textContent = '\u2014';
      } else if (((igfTd.textContent = igfInfo.text), igfInfo.warn)) {
        const extraEl = document.createElement('span');
        extraEl.textContent = ' \u26A0';
        extraEl.style.color = '#B45309';
        extraEl.title = 'Dla preparatu tygodniowego IGF-1 pobiera sie ~4 dni po dawce (okno 3-5 dni).';
        igfTd.appendChild(extraEl);
      }
      tr.appendChild(igfTd);
      const actionTd = document.createElement('td'),
        editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'edit-gh-pt-btn';
      editBtn.setAttribute('data-id', String(pt.id));
      editBtn.textContent = 'Edytuj';
      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'delete-gh-pt-btn';
      delBtn.setAttribute('data-id', String(pt.id));
      delBtn.textContent = 'Usu\u0144';
      actionTd.appendChild(editBtn);
      actionTd.appendChild(document.createTextNode(' '));
      actionTd.appendChild(delBtn);
      tr.appendChild(actionTd);
      tbody.appendChild(tr);
    });
    tbody.querySelectorAll('.delete-gh-pt-btn').forEach((btn) => {
      btn.addEventListener('click', function (ev) {
        const id = this.getAttribute('data-id');
        /* P-GH-UNIEWAZNIENIE: „Usuń” punktu z wcześniejszej wizyty — tylko dymek z powodem. */
        if (this.hasAttribute('data-gh-wczesniejszy')) {
          ghPrzelaczDymek(this);
          return;
        }
        if (ghOdmowUsunieciaWczesniejszego(id)) {
          return;
        }
        try {
          showDeleteConfirmOverlay(id);
        } catch {
          removeTherapyPoint(id);
        }
      });
    });
    /* P-GH-UNIEWAZNIENIE */
    try {
      ghOdswiezUsuwanieWczesniejszych();
    } catch (error) {
      logGhMonitorWarn('Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1', error);
    }
    tbody.querySelectorAll('.edit-gh-pt-btn').forEach((btn) => {
      btn.addEventListener('click', function (ev) {
        const id = this.getAttribute('data-id');
        if (typeof editTherapyPoint === 'function') {
          editTherapyPoint(id);
        }
      });
    });
    try {
      const progEl = document.getElementById('therProg');
      if (progEl) {
        if (pts.length > 0) {
          let programName = null,
            progBefore = progEl.value;
          const startPtForProg = pts.find((p) => p.type === 'start');
          if (startPtForProg && startPtForProg.program) {
            programName = startPtForProg.program;
          } else {
            if (pts[0] && pts[0].program) {
              programName = pts[0].program;
            }
          }
          if (courses && courses.wiele) {
            programName = ghProgramKursu(ghKursProgramu(courses)) || programName;
          }
          /* P-GH-PROGRAM-BIEZACY */
          programName = ghProgramPola(courses, programName);
          if (programName) {
            progEl.value = programName;
          }
          progEl.disabled = true;
          ghPreparatyKarty(progEl, programName, courses);
          /* P-GH-DAWKA-DOMYSLNA (2026-12-01): po ustawieniu programu kursu bez zdarzenia karta przelicza propozycje dla tego programu (ghRecalcTherapy -> recalc() -> refreshProposalForProgram), wiec ekran i punkt z karty maja te sama dawke. */
          if (progEl.value !== progBefore && typeof window.ghRecalcTherapy === 'function') {
            window.ghRecalcTherapy();
          }
        } else {
          progEl.disabled = false;
        }
      }
    } catch (error) {
      logGhMonitorWarn('Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1', error);
    }
    try {
      const hint = document.getElementById('ghTherapyStartHint');
      if (hint) {
        const hasStart = pts.some((p) => p.type === 'start'),
          hintText = courses
            ? ghPodpowiedzKursu(courses, pts)
            : pts.length > 0 && !hasStart
              ? GH_PODPOWIEDZ_BEZ_STARTU
              : null;
        if (hintText && hint.textContent !== hintText) {
          hint.textContent = hintText;
        }
        hint.style.display = hintText ? '' : 'none';
      }
    } catch (error) {
      logGhMonitorWarn('Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1', error);
    }
    try {
      renderTherapyMetrics();
    } catch (error) {
      logGhMonitorWarn('Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1', error);
    }
    try {
      if (typeof syncTherapyToAdvancedGrowth === 'function') {
        syncTherapyToAdvancedGrowth();
      }
    } catch (error) {
      logGhMonitorWarn('Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1', error);
    }
  }
  /**
   * Oblicza metryki (hSDS i tempo wzrastania) dla zapisanych punktów terapii.
   * Metryki są sortowane chronologicznie po wieku dziecka. Dla każdego punktu
   * obliczamy absolutne wartości hSDS oraz tempa wzrastania, a także zmiany
   * względem pierwszego punktu (delta_base) oraz względem poprzedniej wizyty
   * (delta_prev). Zapisujemy wynik w globalnym window.ghTherapyMetrics.
   */
  function computeTherapyMetrics() {
    const pts = validTherapyPoints();
    pts.sort((a, b) => {
      const ta = (a.ageYears || 0) * 12 + (a.ageMonths || 0),
        tb = (b.ageYears || 0) * 12 + (b.ageMonths || 0);
      return ta - tb;
    });
    /* P-GH-WZNOWIENIE czesc 2 */
    const metrics = ghKursyMonitora(pts),
      courseGroups = metrics && metrics.wiele ? ghGrupyKursow(metrics) : [pts],
      results = [];
    if (pts.length === 0) {
      window.ghTherapyMetrics = results;
      return results;
    }
    let sex = 'M';
    try {
      const sexEl = document.getElementById('sex');
      sex = (sexEl && sexEl.value) || 'M';
    } catch {
      sex = 'M';
    }
    let sdsFunc = null;
    try {
      /* P-SDS-2: hSDS i mpSDS z rdzenia, ktory stosuje regule siatki silnika (PALCZEWSKA honorowana takze w 18. r.z.). */
      sdsFunc =
        function (height, ageY, param) {
          if (typeof calcPercentileStats === 'function') {
            /* P-WIEK-POMIARU-2 (polecenie wlasciciela 2026-10-13): punkty terapii GH sa zapisane bez daty pomiaru, wiec licza sie w pelnych miesiacach podanych jawnie ({wiekMies:null}). Bez tego bramka DOB-AGE-4 dawala punktowi z tego samego miesiaca zycia dokladny wiek dzisiejszej wizyty z formularza. */
            const stats =
              calcPercentileStats(height, sex, ageY, param, {
                wiekMies: null,
              });
            return stats && typeof stats.sd === 'number' ? stats.sd : null;
          }
          return null;
        };
    } catch {
      sdsFunc = null;
    }
    let mpSds = null;
    try {
      const agd = typeof window !== 'undefined' ? window.advancedGrowthData : null;
      if (agd && agd.targetHeight != null && isFinite(agd.targetHeight) && typeof sdsFunc === 'function') {
        const motherEl =
          typeof vildaMpSdsStats === 'function'
            ? (function () {
                const mpStats = vildaMpSdsStats(agd.targetHeight, sex, null);
                return mpStats ? mpStats.sd : null;
              })()
            : sdsFunc(agd.targetHeight, 18, 'HT');
        if (typeof motherEl === 'number' && isFinite(motherEl)) {
          mpSds = motherEl;
        }
      }
      if (
        mpSds === null &&
        agd &&
        agd.targetStats &&
        typeof agd.targetStats.sd === 'number' &&
        isFinite(agd.targetStats.sd)
      ) {
        mpSds = agd.targetStats.sd;
      }
      if (mpSds === null) {
        const motherEl = document.getElementById('advMotherHeight'),
          fatherEl = document.getElementById('advFatherHeight');
        let mVal = motherEl ? parseFloat(motherEl.value) : NaN,
          fVal = fatherEl ? parseFloat(fatherEl.value) : NaN;
        try {
          const sharedSnapshot = readSharedPersistSnapshot(),
            shared =
              sharedSnapshot && sharedSnapshot.root && typeof sharedSnapshot.root === 'object'
                ? sharedSnapshot.root
                : null,
            sharedById =
              sharedSnapshot && sharedSnapshot.byId && typeof sharedSnapshot.byId === 'object'
                ? sharedSnapshot.byId
                : {};
          if (isNaN(mVal)) {
            const mvRaw =
                shared && typeof shared.advMotherHeight !== 'undefined'
                  ? shared.advMotherHeight
                  : sharedById.advMotherHeight,
              mv = parseFloat(mvRaw);
            if (!isNaN(mv)) {
              mVal = mv;
            }
          }
          if (isNaN(fVal)) {
            const fvRaw =
                shared && typeof shared.advFatherHeight !== 'undefined'
                  ? shared.advFatherHeight
                  : sharedById.advFatherHeight,
              fv2 = parseFloat(fvRaw);
            if (!isNaN(fv2)) {
              fVal = fv2;
            }
          }
        } catch (error) {
          logGhMonitorWarn('Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1', error);
        }
        let targetHeight = null;
        if (!isNaN(mVal) && !isNaN(fVal)) {
          if (sex === 'F') {
            targetHeight = (fVal - 13 + mVal) / 2;
          } else {
            targetHeight = (mVal + 13 + fVal) / 2;
          }
        }
        if (targetHeight !== null && !isNaN(targetHeight) && typeof calcPercentileStats === 'function') {
          const targetStats =
            typeof vildaMpSdsStats === 'function'
              ? vildaMpSdsStats(targetHeight, sex, null)
              : calcPercentileStats(targetHeight, sex, 18, 'HT');
          if (targetStats && typeof targetStats.sd === 'number' && isFinite(targetStats.sd)) {
            mpSds = targetStats.sd;
          }
        }
      }
    } catch {
      mpSds = null;
    }
    let baseHsd = null,
      baseGv = null,
      baseDiff = null;
    for (const groupPoints of courseGroups) {
      const indicators = window.VildaGhWskazniki;
      if (indicators && typeof indicators.porownajPunktyKursu === 'function') {
        groupPoints.sort(indicators.porownajPunktyKursu);
      }
      baseHsd = null;
      baseGv = null;
      baseDiff = null;
      try {
        const startPt = groupPoints.find((p) => p && p.type === 'start');
        if (startPt && startPt.height != null && isFinite(startPt.height) && sdsFunc) {
          const startAgeY = ((startPt.ageYears || 0) * 12 + (startPt.ageMonths || 0)) / 12,
            startHsd = sdsFunc(startPt.height, startAgeY, 'HT');
          if (startHsd !== null && isFinite(startHsd)) {
            baseHsd = startHsd;
            if (mpSds !== null && isFinite(mpSds)) {
              baseDiff = startHsd - mpSds;
            }
          }
        }
      } catch {}
      let prevHsd = null,
        prevGv = null,
        prevDiff = null,
        prevAgeM = null,
        prevHeight = null;
      groupPoints.forEach((pt, idx) => {
        const ageM = (pt.ageYears || 0) * 12 + (pt.ageMonths || 0),
          ageY = ageM / 12,
          hVal = pt.height;
        let hSDS = null;
        if (hVal != null && isFinite(hVal) && sdsFunc) {
          hSDS = sdsFunc(hVal, ageY, 'HT');
        }
        let gv = null,
          gvWindowYears = null,
          gvWindowDays = null,
          gvPeriod = null,
          gvShortGap = false;
        if (idx > 0 && prevHeight != null && hVal != null && isFinite(hVal) && prevAgeM != null) {
          /* P-TEMPO etap 4: tempo miedzy kolejnymi wizytami liczy WYLACZNIE VildaTempoWzrastania.odcinek(); odstep < 6 mies. niesie flage krotkiego odstepu (pokazywany z oznaczeniem, bez werdyktu). */
          const tempoSegment =
            typeof window !== 'undefined' &&
            window.VildaTempoWzrastania &&
            typeof window.VildaTempoWzrastania.odcinek === 'function'
              ? window.VildaTempoWzrastania.odcinek(
                  {
                    ageMonths: prevAgeM,
                    height: prevHeight,
                    dateISO: groupPoints[idx - 1].dateISO,
                    uid: groupPoints[idx - 1].measurementUid,
                  },
                  {
                    ageMonths: ageM,
                    height: hVal,
                    dateISO: pt.dateISO,
                    uid: pt.measurementUid,
                  },
                )
              : null;
          if (tempoSegment && tempoSegment.cmPerYear != null) {
            gv = tempoSegment.cmPerYear;
            gvWindowYears = tempoSegment.gapM / 12;
            gvWindowDays = tempoSegment.gapDays;
            gvPeriod = window.VildaTempoWzrastania.opisPary(tempoSegment);
            gvShortGap = !!tempoSegment.krotki;
          }
        }
        if (baseHsd === null && hSDS !== null) {
          baseHsd = hSDS;
        }
        if (baseGv === null && gv !== null) {
          baseGv = gv;
        }
        const deltaBaseH = hSDS !== null && baseHsd !== null ? hSDS - baseHsd : null,
          deltaPrevH = hSDS !== null && prevHsd !== null ? hSDS - prevHsd : null,
          gvDeltaBase = gv !== null && baseGv !== null ? gv - baseGv : null,
          gvDeltaPrev = gv !== null && prevGv !== null ? gv - prevGv : null;
        let hDiff = null;
        if (hSDS !== null && mpSds !== null) {
          hDiff = hSDS - mpSds;
        }
        if (baseDiff === null && hDiff !== null) {
          baseDiff = hDiff;
        }
        const deltaBaseDiff = hDiff !== null && baseDiff !== null ? hDiff - baseDiff : null,
          deltaPrevDiff = hDiff !== null && prevDiff !== null ? hDiff - prevDiff : null;
        results.push({
          id: pt.id,
          ageYears: ageY,
          ageMonths: ageM,
          hSDS_abs: hSDS,
          hSDS_deltaBase: deltaBaseH,
          hSDS_deltaPrev: deltaPrevH,
          gv_abs: gv,
          gvOknoLat: gvWindowYears,
          gvOknoDni: gvWindowDays,
          gvOpisPary: gvPeriod,
          gvKrotki: gvShortGap,
          gv_deltaBase: gvDeltaBase,
          gv_deltaPrev: gvDeltaPrev,
          hDiff_abs: hDiff,
          hDiff_deltaBase: deltaBaseDiff,
          hDiff_deltaPrev: deltaPrevDiff,
        });
        if (hSDS !== null) {
          prevHsd = hSDS;
        }
        if (gv !== null) {
          prevGv = gv;
        }
        if (hDiff !== null) {
          prevDiff = hDiff;
        }
        prevAgeM = ageM;
        prevHeight = hVal;
      });
      if (metrics && metrics.wiele) {
        ghOznaczKurs(results, groupPoints);
      }
    }
    window.ghTherapyMetrics = results;
    return results;
  }
  function computeDrugSegments() {
    const points = validTherapyPoints();
    points.sort((pa, pb) => {
      const ageA = (pa.ageYears || 0) * 12 + (pa.ageMonths || 0),
        ageB = (pb.ageYears || 0) * 12 + (pb.ageMonths || 0);
      return ageA - ageB;
    });
    let metrics = [];
    try {
      metrics = computeTherapyMetrics() || [];
    } catch {
      metrics = [];
    }
    const hsdsById = {};
    metrics.forEach((pa) => {
      if (pa && pa.id != null) {
        hsdsById[String(pa.id)] = pa.hSDS_abs;
      }
    });
    /* P-TEMPO etap 4: JEDNA implementacja segmentow wg preparatu (gh_therapy_segments.js), grupowanie po pelnej nazwie preparatu (decyzja wlasciciela 2026-09-15). Do SW 1.0.946 monitor mial wlasna kopie, a Karta pacjenta drugi wariant grupujacy po marce — ten sam pacjent dostawal dwa rozne „Sr. tempo". */
    const segmentsModule = typeof window !== 'undefined' ? window.VildaGhSegments : null,
      segmentsResult =
        segmentsModule && typeof segmentsModule.ghSegmentByDrug === 'function'
          ? segmentsModule.ghSegmentByDrug(points, {
              hsdsById: hsdsById,
            })
          : null,
      segments = segmentsResult && Array.isArray(segmentsResult.segments) ? segmentsResult.segments : [];
    window.ghTherapySegments = segments;
    return {
      segments: segments,
      switches: Math.max(0, segments.length - 1),
    };
  }
  function renderDrugSegments() {
    const section = document.getElementById('ghTherapySegmentsSection');
    if (!section) {
      return;
    }
    ghMonitorClearHtml(section);
    let result;
    try {
      result = computeDrugSegments();
    } catch {
      result = {
        segments: [],
        switches: 0,
      };
    }
    const segments = result && result.segments ? result.segments : [];
    if (segments.length < 2) {
      section.style.display = 'none';
      return;
    }
    section.style.display = '';
    const heading = document.createElement('h3');
    heading.textContent = 'Odpowied\u017A na leczenie wg preparatu';
    heading.style.fontSize = '1rem';
    heading.style.margin = '0 0 0.4rem 0';
    section.appendChild(heading);
    const note = document.createElement('p');
    note.textContent =
      'Tempo i zmiana hSDS liczone osobno w obr\u0119bie ka\u017Cdego preparatu; interwa\u0142 przej\u015Bcia mi\u0119dzy preparatami nie jest przypisywany \u017Cadnemu z nich.';
    note.style.fontSize = '0.78rem';
    note.style.margin = '0 0 0.5rem 0';
    note.style.color = 'var(--textSecondary, #555)';
    section.appendChild(note);
    const wrap = document.createElement('div');
    wrap.className = 'gh-monitor-tablewrap';
    const table = document.createElement('table'),
      thead = document.createElement('thead'),
      headRow = document.createElement('tr');
    ['Preparat', 'Okres (wiek)', 'Punkty', '\u015Ar. tempo', '\u0394 hSDS', 'Dawka'].forEach((item) => {
      const cell = document.createElement('th');
      cell.textContent = item;
      headRow.appendChild(cell);
    });
    thead.appendChild(headRow);
    table.appendChild(thead);
    const tbody = document.createElement('tbody'),
      ageText = (item) => {
        const cell = Math.floor(item),
          addCell = Math.round((item - cell) * 12);
        return `${cell} l. ${addCell} m.`;
      };
    segments.forEach((item) => {
      const cell = document.createElement('tr'),
        addCell = (text) => {
          const td = document.createElement('td');
          td.textContent = text;
          cell.appendChild(td);
        };
      addCell(item.drug || '\u2014');
      addCell(`${ageText(item.ageFrom)} \u2013 ${ageText(item.ageTo)}`);
      addCell(String(item.n));
      addCell(
        item.tempo != null && isFinite(item.tempo)
          ? `${fmtNum(item.tempo, 1)} cm/rok` +
              (item.tempoOknoMies != null
                ? ` (z ${item.tempoOknoDni != null ? item.tempoOknoDni + ' dni' : item.tempoOknoMies + ' mies.'}${item.tempoKrotki ? ', kr\xF3tki odst\u0119p' : ''})`
                : '')
          : '\u2014',
      );
      addCell(item.deltaHsds != null && isFinite(item.deltaHsds) ? fmtNum(item.deltaHsds, 2) : '\u2014');
      let doseRange = '\u2014';
      if (item.doseMin != null) {
        const unit =
          item.doseUnit && String(item.doseUnit).toLowerCase().includes('tydz') ? 'mg/kg/tydz' : 'mg/kg/d';
        doseRange =
          item.doseMin === item.doseMax
            ? `${fmtNum(item.doseMin, 3)} ${unit}`
            : `${fmtNum(item.doseMin, 3)}\u2013${fmtNum(item.doseMax, 3)} ${unit}`;
      }
      addCell(doseRange);
      tbody.appendChild(cell);
    });
    table.appendChild(tbody);
    wrap.appendChild(table);
    section.appendChild(wrap);
  }
  function renderB64ResponseNote(points) {
    const section = document.getElementById('ghTherapyMetricsSection');
    if (!section) {
      return false;
    }
    let noteEl = document.getElementById('ghB64ResponseNote');
    const b64Module = typeof window !== 'undefined' ? window.VildaGhResponseB64 : null;
    let assessment;
    try {
      assessment = b64Module && typeof b64Module.ocenPunktyGH === 'function' ? b64Module.ocenPunktyGH(points) : null;
    } catch (error) {
      logGhMonitorWarn('Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1', error);
      assessment = null;
    }
    if (!assessment || !assessment.tekst) {
      if (noteEl) {
        noteEl.remove();
      }
      return false;
    }
    if (!noteEl) {
      noteEl = document.createElement('p');
      noteEl.id = 'ghB64ResponseNote';
      noteEl.setAttribute('role', 'note');
      noteEl.style.cssText = 'margin:.6rem 0 0 0;font-size:.9rem;line-height:1.45';
      section.appendChild(noteEl);
    }
    noteEl.dataset.ponizejProgu = assessment.ponizejProgu === true ? '1' : assessment.ponizejProgu === false ? '0' : 'brak';
    noteEl.style.color = assessment.ponizejProgu === true ? '#b3261e' : '#456';
    noteEl.textContent = assessment.tekst;
    return true;
  }
  /**
   * Renderuje tabelę metryk hSDS i tempa wzrastania w sekcji
   * #ghTherapyMetricsSection. Funkcja oblicza metryki, buduje
   * wiersze i ustawia atrybuty danych potrzebne do przełączania
   * widoku (absolutny vs delta). Po wyrenderowaniu wywołuje
   * updateTherapyMetricsDisplay(), aby dostosować widok do
   * bieżącego wyboru w selektorze.
   */
  function renderTherapyMetrics() {
    try {
      renderDrugSegments();
    } catch {}
    const metrics = computeTherapyMetrics(),
      body = document.getElementById('ghTherapyMetricsBody');
    if (!body) {
      return;
    }
    ghMonitorClearHtml(body);
    if (!metrics || metrics.length === 0) {
      renderB64ResponseNote([]);
      const sec2 = document.getElementById('ghTherapyMetricsSection');
      if (sec2) {
        sec2.style.display = 'none';
      }
      return;
    }
    const sec = document.getElementById('ghTherapyMetricsSection');
    if (sec) {
      sec.style.display = '';
    }
    metrics.forEach((m, m_2) => {
      ghSeparatorMetryki(body, m, metrics[m_2 - 1]);
      const tr = document.createElement('tr'),
        ageCell = document.createElement('td');
      if (m.ageMonths != null && isFinite(m.ageMonths)) {
        const totalM = Math.round(m.ageMonths),
          yrs = Math.floor(totalM / 12),
          mons = totalM % 12;
        ageCell.textContent = `${yrs} l. i ${mons} m.`;
      } else {
        ageCell.textContent = '\u2014';
      }
      tr.appendChild(ageCell);
      const sdsCell = document.createElement('td');
      sdsCell.className = 'gh-metric-sds';
      sdsCell.dataset.abs = m.hSDS_abs != null && isFinite(m.hSDS_abs) ? fmtSdsValue(m.hSDS_abs) : '\u2014';
      sdsCell.dataset.delta_base =
        m.hSDS_deltaBase != null && isFinite(m.hSDS_deltaBase) ? fmtSdsValue(m.hSDS_deltaBase) : '\u2014';
      sdsCell.dataset.delta_prev =
        m.hSDS_deltaPrev != null && isFinite(m.hSDS_deltaPrev) ? fmtSdsValue(m.hSDS_deltaPrev) : '\u2014';
      tr.appendChild(sdsCell);
      const gvCell = document.createElement('td');
      gvCell.className = 'gh-metric-gv';
      if (m.gvOpisPary) gvCell.title = m.gvOpisPary;
      gvCell.dataset.abs =
        m.gv_abs != null && isFinite(m.gv_abs)
          ? fmtNum(m.gv_abs, 1) +
            (m.gvOknoLat != null
              ? ' (z ' + (m.gvOknoDni != null ? m.gvOknoDni + ' dni' : Math.round(m.gvOknoLat * 12) + ' mies.') + (m.gvKrotki ? ', kr\xF3tki odst\u0119p' : '') + ')'
              : '')
          : '\u2014';
      gvCell.dataset.delta_base =
        m.gv_deltaBase != null && isFinite(m.gv_deltaBase) ? fmtNum(m.gv_deltaBase, 1) : '\u2014';
      gvCell.dataset.delta_prev =
        m.gv_deltaPrev != null && isFinite(m.gv_deltaPrev) ? fmtNum(m.gv_deltaPrev, 1) : '\u2014';
      tr.appendChild(gvCell);
      const diffCell = document.createElement('td');
      diffCell.className = 'gh-metric-diff';
      diffCell.dataset.abs = m.hDiff_abs != null && isFinite(m.hDiff_abs) ? fmtSdsValue(m.hDiff_abs) : '\u2014';
      diffCell.dataset.delta_base =
        m.hDiff_deltaBase != null && isFinite(m.hDiff_deltaBase) ? fmtSdsValue(m.hDiff_deltaBase) : '\u2014';
      diffCell.dataset.delta_prev =
        m.hDiff_deltaPrev != null && isFinite(m.hDiff_deltaPrev) ? fmtSdsValue(m.hDiff_deltaPrev) : '\u2014';
      tr.appendChild(diffCell);
      body.appendChild(tr);
    });
    const modeSelect = document.getElementById('ghTherapyViewMode');
    if (modeSelect) {
      try {
        const persistence = getGhPersistenceAdapter(),
          savedMode =
            persistence && typeof persistence.readPreferenceRaw === 'function'
              ? persistence.readPreferenceRaw('GH_THERAPY_VIEW_MODE', null)
              : null;
        if (savedMode && ['abs', 'delta_base', 'delta_prev'].includes(savedMode)) {
          modeSelect.value = savedMode;
        }
      } catch (error) {
        logGhMonitorWarn('Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1', error);
      }
      if (!modeSelect.dataset.listenerAttached) {
        modeSelect.addEventListener('change', () => {
          try {
            const persistence = getGhPersistenceAdapter();
            if (persistence && typeof persistence.writePreferenceRaw === 'function') {
              persistence.writePreferenceRaw('GH_THERAPY_VIEW_MODE', modeSelect.value, {
                force: true,
              });
            }
          } catch (error) {
            logGhMonitorWarn('Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1', error);
          }
          updateTherapyMetricsDisplay();
        });
        modeSelect.dataset.listenerAttached = 'true';
      }
    }
    // B.64 używa okresu z Karty. Tabela powyżej nadal porównuje sąsiednie wizyty.
    renderB64ResponseNote(validTherapyPoints());
    updateTherapyMetricsDisplay();
  }
  function updateTherapyMetricsDisplay() {
    const modeSelect = document.getElementById('ghTherapyViewMode');
    const mode = modeSelect ? modeSelect.value : 'abs';
    // Aktualizuj nagłówki
    const hdrSds = document.getElementById('ghTherapyHeaderSDS');
    const hdrGv  = document.getElementById('ghTherapyHeaderGV');
    if (hdrSds) {
      if (mode === 'abs') hdrSds.textContent = 'hSDS';
      else if (mode === 'delta_base') hdrSds.textContent = 'ΔhSDS (od włączenia)';
      else hdrSds.textContent = 'ΔhSDS (vs poprzednia)';
    }
    if (hdrGv) {
      if (mode === 'abs') hdrGv.textContent = 'Tempo (cm/rok)';
      else if (mode === 'delta_base') hdrGv.textContent = 'ΔTempo (cm/rok) (od włączenia)';
      else hdrGv.textContent = 'ΔTempo (cm/rok) (vs poprzednia)';
    }

    // Aktualizuj nagłówek różnicy hSDS - mpSDS, jeśli istnieje.  Używamy
    // analogicznego schematu do hSDS: w trybie delta dodajemy symbol Δ
    // i opis typu zmiany.
    const hdrDiff = document.getElementById('ghTherapyHeaderDiff');
    if (hdrDiff) {
      if (mode === 'abs') hdrDiff.textContent = 'hSDS - mpSDS';
      else if (mode === 'delta_base') hdrDiff.textContent = 'Δ(hSDS - mpSDS) (od włączenia)';
      else hdrDiff.textContent = 'Δ(hSDS - mpSDS) (vs poprzednia)';
    }
    // Dla każdej komórki ustaw tekst na podstawie dataset
    document.querySelectorAll('#ghTherapyMetricsBody tr').forEach(tr => {
      const sdsCell = tr.querySelector('.gh-metric-sds');
      const gvCell  = tr.querySelector('.gh-metric-gv');
      const diffCell = tr.querySelector('.gh-metric-diff');
      if (sdsCell) {
        let val = sdsCell.dataset[mode] || '—';
        // Dodaj prefix Δ dla wartości delta (jeżeli jest liczbą)
        if (mode !== 'abs' && val !== '—' && !val.startsWith('Δ')) {
          // Dodaj znak plus do dodatnich wartości
          const n = parseFloat(val);
          if (!isNaN(n)) {
            const sign = (n > 0 ? '+' : '');
            val = `${sign}${val}`;
          }
          val = `Δ${val}`;
        }
        sdsCell.textContent = val;
      }
      if (gvCell) {
        let val = gvCell.dataset[mode] || '—';
        if (mode !== 'abs' && val !== '—' && !val.startsWith('Δ')) {
          const n = parseFloat(val);
          if (!isNaN(n)) {
            const sign = (n > 0 ? '+' : '');
            val = `${sign}${val}`;
          }
          val = `Δ${val}`;
        }
        gvCell.textContent = val;
      }

      // Różnica hSDS - mpSDS
      if (diffCell) {
        let val = diffCell.dataset[mode] || '—';
        if (mode !== 'abs' && val !== '—' && !val.startsWith('Δ')) {
          const n = parseFloat(val);
          if (!isNaN(n)) {
            const sign = (n > 0 ? '+' : '');
            val = `${sign}${val}`;
          }
          val = `Δ${val}`;
        }
        diffCell.textContent = val;
      }
    });
  }
  /**
   * Dodaje nowy punkt leczenia do tablicy.  Sprawdza podstawowe warunki
   * (np. czy istnieje już punkt włączenia lub zakończenia) i czy
   * wprowadzono wymagane dane (wiek, waga, wzrost, dawka).
   * @param {string} type Typ punktu: 'start', 'continue' lub 'end'
   */
  function addTherapyPoint(type) {
    if (ghTylkoOdczyt()) {
      return; /* P-GH-DO-KARTY 5a: zmiany punktów tylko w Karcie pacjenta */
    }
    const wasEditing = currentEditingId != null;
    loadTherapyPoints();
    if (wasEditing && currentEditingId == null) {
      /* P-GH-EDYCJA-LISTA */
      try {
        renderTherapyTable();
      } catch (error) {
        logGhMonitorWarn('Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1', error);
      }
      showInfoOverlay(
        'Nie zapisano zmian: edytowany punkt nie nale\u017Cy do bie\u017C\u0105cej listy punkt\xF3w. Otw\xF3rz edycj\u0119 ponownie.',
      );
      return;
    }
    /* P-GH-PUNKTY-API rata 3 (D5) */
    const pointsApi = ghPointsApiForSave();
    if (!pointsApi) {
      showAppNotLoadedNotice();
      return;
    }
    /* P-GH-PUNKTY-USZKODZONE */
    if (blockIfDamagedPoints(pointsApi)) {
      return;
    }
    /* ZM 5–6: wiek zajęty przez inny punkt (ten sam wiek idzie potem do reguły kursów) */
    const wiekNowy = ghWiekNowegoPunktu(pointsApi, currentEditingId);
    if (ghZajetyWiek(wiekNowy, currentEditingId)) {
      showInfoOverlay(ghTekstZajetegoWieku(wiekNowy));
      return;
    }
    {
      const check = pointsApi.sprawdzRodzaj(window.ghTherapyPoints, type, {
        pomin: currentEditingId,
        wiekM: wiekNowy,
      });
      if (!check.ok) {
        showInfoOverlay(check.komunikat);
        return;
      }
    }
    if (currentEditingId) {
      saveEditedPointWithApi(type, pointsApi);
      return;
    }
    let ageYears, ageMonthsVal, weight, height, boneAge, dose, drug, program;
    {
      try {
        if (typeof window.ghRecalcTherapy === 'function') {
          window.ghRecalcTherapy();
        }
      } catch {}
      ageYears = parseFloat((document.getElementById('age') || {}).value);
      ageMonthsVal = parseFloat((document.getElementById('ageMonths') || {}).value) || 0;
      weight = parseFloat((document.getElementById('weight') || {}).value);
      height = parseFloat((document.getElementById('height') || {}).value);
      const boneAgeValRaw = (document.getElementById('advBoneAge') || {}).value;
      boneAge = boneAgeValRaw !== '' && boneAgeValRaw !== undefined ? parseFloat(boneAgeValRaw) : null;
      // P-WIEK-KOSTNY-WIZYTA: punkt GH dostaje wyłącznie badanie tej wizyty.
      if (
        window.VildaBoneAge &&
        typeof window.VildaBoneAge.currentYearsFor === 'function' &&
        typeof window.VildaBoneAge.capture === 'function'
      ) {
        boneAge = window.VildaBoneAge.currentYearsFor(
          {
            boneAgeYears: boneAge,
            boneAgeContext: window.VildaBoneAge.capture(),
          },
          Math.round(ageYears * 12 + ageMonthsVal),
        );
      }
      const doseInput = document.getElementById('therDailyDose');
      dose = doseInput ? parseFloat(doseInput.value) : NaN;
      if (!dose || isNaN(dose) || dose <= 0) {
        const placeholder = doseInput ? doseInput.getAttribute('placeholder') : null;
        dose = placeholder ? parseFloat(placeholder) : NaN;
      }
      const drugEl = document.getElementById('therDrug');
      drug = drugEl ? drugEl.value : null;
      const progEl = document.getElementById('therProg');
      program = progEl ? progEl.value : null;
    }
    let doseUnit = pointsApi.jednostkaDawki(drug),
      igf1 = null,
      igfDays = null;
    const igf1Unit = 'ng/mL';
    igfDays = pointsApi.dniIgf(igf1, igfDays, doseUnit);
    {
      const check = pointsApi.normalizujWiek(ageYears, ageMonthsVal);
      ageYears = check.lata;
      ageMonthsVal = check.miesiace;
    }
    {
      const valuesCheck = pointsApi.sprawdzWartosci(
        {
          lata: ageYears,
          miesiace: ageMonthsVal,
          masa: weight,
          wzrost: height,
          dawka: dose,
          preparat: drug,
          program: program,
        },
        'karta',
      );
      if (!valuesCheck.ok) {
        showInfoOverlay(valuesCheck.komunikat);
        return;
      }
    }
    {
      /* P-GH-NOWE-ID-MONITOR: id nowego punktu z VildaGhPunkty.noweId() (jeden licznik w ramce) */
      const point = {
        id: pointsApi.noweId(),
        type: type,
        ageYears: ageYears,
        ageMonths: ageMonthsVal,
        weight: weight,
        height: height,
        boneAge: isFinite(boneAge) ? boneAge : null,
        dose: dose,
        doseUnit: doseUnit,
        drug: drug,
        program: program,
        igf1: igf1,
        igf1Unit: igf1Unit,
        igf1DaysSinceDose: igfDays,
      };
      if (!applyCardCalculation(point)) {
        try {
          const doseAbsField = document.getElementById('therDailyDoseAbs');
          let val = null;
          if (doseAbsField && doseAbsField.value !== '' && !isNaN(parseFloat(doseAbsField.value))) {
            val = parseFloat(doseAbsField.value);
          }
          point.doseAbs = val != null && isFinite(val) ? val : computeDoseAbs(dose, weight, doseUnit);
        } catch {
          point.doseAbs = computeDoseAbs(dose, weight, doseUnit);
        }
      }
      window.ghTherapyPoints.push(point);
    }
    saveTherapyPoints();
    renderTherapyTable();
    notifyGhPointsChanged('gh-point-saved');
  }
  function getCurrentUserMeasurementBasics(){
    const ageYearsRaw = parseFloat((document.getElementById('age') || {}).value);
    const ageMonthsRaw = parseFloat((document.getElementById('ageMonths') || {}).value);
    const heightRaw = parseFloat((document.getElementById('height') || {}).value);
    const weightRaw = parseFloat((document.getElementById('weight') || {}).value);
    const hasAge = !isNaN(ageYearsRaw) || !isNaN(ageMonthsRaw);
    const totalAgeMonths = hasAge
      ? Math.round(((isNaN(ageYearsRaw) ? 0 : ageYearsRaw) * 12) + (isNaN(ageMonthsRaw) ? 0 : ageMonthsRaw))
      : null;
    return {
      ageMonths: (typeof totalAgeMonths === 'number' && isFinite(totalAgeMonths)) ? totalAgeMonths : null,
      height: (!isNaN(heightRaw) && isFinite(heightRaw)) ? heightRaw : null,
      weight: (!isNaN(weightRaw) && isFinite(weightRaw)) ? weightRaw : null,
      uid: window.VildaDataImportExport?.currentMeasurementUid?.(),
      dateISO: window.VildaDobAge?.measurementDayForVelocity?.()
    };
  }
  function approxEqualMeasurement(a, b, tolerance){
    if (typeof a !== 'number' || !isFinite(a) || typeof b !== 'number' || !isFinite(b)) return false;
    return Math.abs(a - b) <= (typeof tolerance === 'number' ? tolerance : 0.11);
  }
  /**
   * P-TEMPO-GH-KOPIA: które punkty terapii są kopiami ręcznych wierszy historii.
   * Wynik nie zależy od kolejności punktów ani wierszy. Wiersz, którego UID nosi
   * punkt, należy do tego punktu. Punkt bez UID jest kopią tylko wtedy, gdy pasuje
   * do dokładnie jednego wolnego wiersza i żaden inny punkt bez UID nie pasuje do
   * tego wiersza. W każdym innym razie pozostaje osobnym pomiarem.
   */
  function therapyCopyPoints(points, rows, matches){
    const carried = new Set(points.map((pt) => pt && pt.measurementUid).filter(Boolean)),
      options = new Map(),
      claims = new Map(),
      copies = new Set();
    points.forEach((pt) => {
      if (!pt) return;
      if (pt.measurementUid) {
        if (rows.some((r) => r.uid === pt.measurementUid && matches(pt, r))) copies.add(pt);
        return;
      }
      const found = rows.filter((r) => !carried.has(r.uid) && matches(pt, r));
      options.set(pt, found);
      found.forEach((r) => claims.set(r, (claims.get(r) || 0) + 1));
    });
    options.forEach((found, pt) => {
      if (found.length === 1 && claims.get(found[0]) === 1) copies.add(pt);
    });
    return copies;
  }
  function isTherapyPointCurrentMeasurement(point, basics){
    const current = (basics && typeof basics === 'object') ? basics : getCurrentUserMeasurementBasics();
    if (!point || current.ageMonths == null || current.height == null || current.weight == null) return false;
    const pointAgeMonths = Math.round(((point.ageYears || 0) * 12) + (point.ageMonths || 0));
    if (pointAgeMonths !== current.ageMonths) return false;
    if (point.measurementUid && point.measurementUid !== current.uid) return false;
    if (point.dateISO && point.dateISO !== current.dateISO) return false;
    const pointHeight = (point.height != null && isFinite(point.height)) ? Number(point.height) : null;
    const pointWeight = (point.weight != null && isFinite(point.weight)) ? Number(point.weight) : null;
    if (pointHeight == null || pointWeight == null) return false;
    return approxEqualMeasurement(pointHeight, current.height, 0.11)
      && approxEqualMeasurement(pointWeight, current.weight, 0.11);
  }
  /**
   * Synchronizuje punkty leczenia hormonem wzrostu z kartą „Zaawansowane obliczenia wzrostowe”.
   * Funkcja ta jest wywoływana po każdym odświeżeniu tabeli punktów leczenia.  Jeżeli karta
   * zaawansowanych obliczeń wzrostowych (#advMeasurements) jest dostępna w DOM, wiersze
   * pomiarowe oznaczone atrybutem `data-gh-sync="true"` zostaną usunięte, a następnie
   * ponownie utworzone na podstawie aktualnej zawartości tablicy `window.ghTherapyPoints`.
   * Wiersze te wypełnione są odpowiednimi wartościami wieku (lata i miesiące), wzrostu,
   * wagi i wieku kostnego (jeżeli jest dostępny w punkcie). Synchronizacja odbywa się
   * jednokierunkowo: modyfikacje danych w karcie zaawansowanych obliczeń wzrostowych nie
   * wpływają na moduł monitorowania terapii.
   */
  function syncTherapyToAdvancedGrowth() {
    try {
      const advContainer = document.getElementById('advMeasurements');
      if (!advContainer || typeof window.addAdvMeasurementRow !== 'function') {
        return;
      }
      advContainer.querySelectorAll('.measure-row[data-gh-sync="true"]').forEach((row) => {
        try {
          row.remove();
        } catch (error) {
          logGhMonitorWarn('Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1', error);
        }
      });
      if (validTherapyPoints().length === 0) {
        if (typeof window.updateRemoveButtons === 'function') {
          window.updateRemoveButtons();
        }
        if (typeof window.calculateGrowthAdvanced === 'function') {
          window.calculateGrowthAdvanced();
        }
        return;
      }
      const pts = validTherapyPoints().sort((a, b) => {
          const ta = (a.ageYears || 0) * 12 + (a.ageMonths || 0),
            tb = (b.ageYears || 0) * 12 + (b.ageMonths || 0);
          return ta - tb;
        }),
        current = getCurrentUserMeasurementBasics(),
        previousRows = [];
      advContainer.querySelectorAll('.measure-row').forEach(function (a) {
        const ageM = a.querySelector('.adv-age-years'),
          monthsInput = a.querySelector('.adv-age-months'),
          years = ageM ? parseInt(ageM.value, 10) : NaN,
          months = monthsInput ? parseInt(monthsInput.value, 10) : NaN;
        if (isFinite(years) || isFinite(months)) {
          previousRows.push({
            age: Math.round((isFinite(years) ? years : 0) * 12 + (isFinite(months) ? months : 0)),
            uid: a.dataset?.measurementUid, dateISO: a.dataset?.measurementDate,
            height: parseFloat(a.querySelector('.adv-height')?.value),
            weight: parseFloat(a.querySelector('.adv-weight')?.value),
          });
        }
      });
      // Ten sam miesiąc nie wystarcza do wykluczenia samodzielnego pomiaru.
      // Zachowujemy tolerancję starszych wierszy jak w mostku karty zaawansowanej.
      // P-TEMPO-GH-KOPIA: dawny punkt bez UID ustępuje wierszowi o tych samych
      // wymiarach także wtedy, gdy wiersz dostał później UID albo dzień.
      const shown = pts.filter((pt) => !isTherapyPointCurrentMeasurement(pt, current)),
        copies = therapyCopyPoints(shown, previousRows, (pt, r) =>
          r.age === Math.round((pt.ageYears || 0) * 12 + (pt.ageMonths || 0)) &&
          (!pt.measurementUid || pt.measurementUid === r.uid) &&
          (!pt.dateISO || pt.dateISO === r.dateISO) &&
          approxEqualMeasurement(pt.height, r.height) &&
          (pt.weight == null || !isFinite(r.weight) || approxEqualMeasurement(pt.weight, r.weight)));
      shown.forEach((pt) => {
        if (copies.has(pt)) {
          return;
        }
        /* P-SPOZYCIE-PETLA (P4): wiersz punktu bez przeliczenia - syncTherapyToAdvancedGrowth() na koncu przelicza karte raz. Dotad kazdy punkt dawal pelne calculateGrowthAdvanced w panelu DocPro (tez w tle powloki). */
        window.addAdvMeasurementRow({
          skipInitialRecalc: true,
        });
        const rows = advContainer.querySelectorAll('.measure-row'),
          row = rows[rows.length - 1];
        if (!row) {
          return;
        }
        row.setAttribute('data-gh-sync', 'true');
        if (pt.dateISO) row.setAttribute('data-measurement-date', pt.dateISO);
        if (pt.measurementUid) row.setAttribute('data-measurement-uid', pt.measurementUid);
        if (pt.id !== undefined) {
          row.setAttribute('data-gh-id', String(pt.id));
        }
        const ageY = pt.ageYears != null && !isNaN(pt.ageYears) ? pt.ageYears : '',
          ageM = pt.ageMonths != null && !isNaN(pt.ageMonths) ? pt.ageMonths : '',
          setVal = (selector, value) => {
            const el = row.querySelector(selector);
            if (el) {
              el.value = value === '' || value === null || Number.isNaN(value) ? '' : String(value);
            }
          };
        setVal('.adv-age-years', ageY);
        setVal('.adv-age-months', ageM);
        setVal('.adv-height', pt.height != null && !isNaN(pt.height) ? pt.height : '');
        setVal('.adv-weight', pt.weight != null && !isNaN(pt.weight) ? pt.weight : '');
        if ('boneAge' in pt) {
          setVal('.adv-bone-age', pt.boneAge != null && !isNaN(pt.boneAge) ? pt.boneAge : '');
        }
        _ghLockRowAge(row);
      });
      if (typeof window.updateRemoveButtons === 'function') {
        window.updateRemoveButtons();
      }
      if (typeof window.calculateGrowthAdvanced === 'function') {
        window.calculateGrowthAdvanced();
      }
    } catch (error) {
      logGhMonitorWarn('Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1', error);
    }
  }
  /**
   * Tworzy i zwraca element HTML z kartą monitorowania terapii GH.
   * Karta zawiera nagłówek, opis, przyciski dodawania punktów oraz tabelę.
   * @returns {HTMLElement}
   */
  function createCard() {
    const div = document.createElement('section');
    div.id = 'ghTherapyMonitorCard';
    div.className = 'gh-monitor-embedded';
    div.style.display = 'none';
    ghMonitorSetTrustedHtml(
      div,
      `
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
        /* P-GH-WZNOWIENIE czesc 2: wiersz \u201EKurs k \u2014 \u2026\u201D przed kazdym kursem od drugiego (tabela punktow i metryk). */
        #ghTherapyMonitorCard tr.gh-kurs-row > td{ font-weight:600; text-align:left; padding:0.45rem 0.6rem; background:#E1F5EE; color:#04342C; border-top:2px solid #0F6E56; }
        #ghTherapyMonitorCard table{ width:100%; border-collapse:collapse; }
        /* Wrappery tabel: poziome przewijanie WEWN\u0104TRZ karty (nie ca\u0142ej strony). */
        #ghTherapyMonitorCard .gh-monitor-tablewrap{ width:100%; max-width:100%; overflow-x:auto; -webkit-overflow-scrolling:touch; }
        #ghTherapyMonitorCard .gh-monitor-tablewrap > table{ min-width:560px; }
        #ghTherapyMonitorCard #ghTherapyMetricsSection .gh-monitor-tablewrap > table{ min-width:420px; }
        /* Pasek przycisk\xF3w: wype\u0142nia szeroko\u015B\u0107, zawija si\u0119 na w\u0105skich ekranach. */
        #ghTherapyMonitorCard #ghTherapyBtnBar > button{ flex:1 1 160px; }
        /* P-GH-DO-KARTY 5a: przycisk paska nieaktywny z dymkiem (opakowanie .gh-tipwrap) zajmuje to samo miejsce. */
        #ghTherapyMonitorCard #ghTherapyBtnBar > .gh-tipwrap{ flex:1 1 160px; display:flex; }
        #ghTherapyMonitorCard #ghTherapyBtnBar > .gh-tipwrap > button{ flex:1 1 auto; min-width:0; }
        /* 5a: zdanie \u201EDodaj punkty\u2026\u201D nie pasuje do podgl\u0105du \u2014 belka nad zak\u0142adkami m\xF3wi, gdzie doda\u0107 punkt. */
        #ghTherapyMonitorCard.gh-odczyt .gh-monitor-opis{ display:none; }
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
          #ghTherapyMonitorCard #ghTherapyBtnBar > .gh-tipwrap{ flex:1 1 calc(50% - 0.5rem); min-width:0; }
          /* P-GH-DO-KARTY 5a (makieta E5-10): na telefonie tabela punkt\xF3w tylko z rodzajem, wiekiem i dawk\u0105 \u2014 pe\u0142na w Karcie. */
          #ghTherapyMonitorCard.gh-odczyt table:has(> #ghTherapyTbody){ min-width:0; }
          #ghTherapyMonitorCard.gh-odczyt table:has(> #ghTherapyTbody) :is(th, td):is(:nth-child(3), :nth-child(4), :nth-child(5), :nth-child(6), :nth-child(8), :nth-child(9)){ display:none; }
        }
      </style>
      <!-- Zak\u0142adki (2026-07-06): nag\u0142\xF3wek \u201EMonitorowanie leczenia hormonem wzrostu"
           usuni\u0119ty \u2014 jego rol\u0119 pe\u0142ni zak\u0142adka \u{1F4C8} Monitorowanie karty #ghIgfTherapyCard. -->
      <p class="gh-monitor-opis" style="font-size:0.85rem; margin-top:0.3rem;">Dodaj punkty zwi\u0105zane z leczeniem GH/IGF\u20111 \u2013 w\u0142\u0105czenie, kolejne kontrole oraz zako\u0144czenie. Dane zostan\u0105 zapisane lokalnie i do\u0142\u0105czone do pliku danych przy zapisie.</p>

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
    `,
      'gh-monitor:div',
    );
    return div;
  }
  function placeCard(card){
    // Zakładki (2026-07-06): jeśli istnieje panel Monitorowanie — wstaw kartę DO
    // niego; widocznością steruje panel/zakładka (nie osobny przycisk).
    const monPanel = document.getElementById('ghTabMonPanel');
    if (monPanel) {
      monPanel.appendChild(card);
      card.style.display = '';
      return;
    }
    // Fallback (układ bez zakładek): umieść za kartą GH/IGF.
    const ghCard = document.getElementById('ghIgfTherapyCard');
    if (ghCard && ghCard.parentNode) {
      ghCard.parentNode.insertBefore(card, ghCard.nextSibling);
      // Nie pokazuj karty od razu – pozostaje ukryta do czasu wciśnięcia przycisku.
      return;
    }
    // W przeciwnym razie dodaj do doctorBottom
    const container = document.getElementById('doctorBottom');
    if (container) {
      container.appendChild(card);
      // Nie pokazuj karty od razu
    } else {
      // Jako ostateczny fallback dodaj do body
      document.body.appendChild(card);
      // Nie pokazuj karty od razu
    }
  }
  function repositionCardIfNeeded(){
    const monitorCard = document.getElementById('ghTherapyMonitorCard');
    if (!monitorCard) return false;
    // Zakładki (2026-07-06): docelowe miejsce karty to panel #ghTabMonPanel
    // (wewnątrz #ghIgfTherapyCard). Bez wstrzykiwania przycisku — zastąpiła go zakładka.
    const monPanel = document.getElementById('ghTabMonPanel');
    if (monPanel) {
      if (monitorCard.parentNode !== monPanel) {
        try { monPanel.appendChild(monitorCard); }
        catch(error){ logGhMonitorWarn('Nie udało się umieścić karty monitora GH w panelu zakładki', error); return false; }
      }
      monitorCard.style.display = ''; // widocznością steruje panel/zakładka
      return true;
    }
    // Fallback (układ bez zakładek): tuż po karcie GH/IGF (dawne zachowanie).
    const ghCard = document.getElementById('ghIgfTherapyCard');
    if (!ghCard || !ghCard.parentNode) return false;
    if (monitorCard.previousSibling === ghCard) return true;
    try {
      ghCard.parentNode.insertBefore(monitorCard, ghCard.nextSibling);
      return true;
    } catch(error){
      logGhMonitorWarn('Nie udało się umieścić karty monitora GH pod kartą terapii', error);
    }
    return false;
  }
  function injectMonitorToggleButton(){
    try {
      // Zakładki (2026-07-06): w układzie z zakładkami przycisk „Monitorowanie…"
      // został zastąpiony zakładką 📈 Monitorowanie — nie wstrzykujemy go.
      if (document.getElementById('ghTabMonPanel')) return;
      const ghCard = document.getElementById('ghIgfTherapyCard');
      const monitorCard = document.getElementById('ghTherapyMonitorCard');
      if (!ghCard || !monitorCard) return;
      // Nie wstawiaj przycisku, jeśli już istnieje
      if (ghCard.querySelector('#toggleGhMonitor')) return;
      // Utwórz kontener, aby wyrównać przycisk do środka
      const wrapper = document.createElement('div');
      wrapper.id = 'ghMonitorBtnWrapper';
      wrapper.style.width = '100%';
      wrapper.style.display = 'flex';
      wrapper.style.justifyContent = 'center';
      wrapper.style.margin = '1rem 0';
      // Utwórz przycisk
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.id = 'toggleGhMonitor';
      // Dodaj klasy stylistyczne – igf-btn dla spójności oraz btn-icon i btn-accent dla stylu
      btn.classList.add('igf-btn');
      btn.classList.add('btn-icon');
      btn.classList.add('btn-accent');
      btn.textContent = 'Monitorowanie leczenia hormonem wzrostu';
      // Nasłuchuj kliknięcia w przycisk; przełącz widoczność karty
      btn.addEventListener('click', function(){
        // Jeśli monitorCard jest ukryty, pokaż go; w przeciwnym razie ukryj
        // Determine if the monitoring card is currently hidden.
        // Treat only explicit 'none' as hidden; an empty string ('') means the card
        // is visible and should not be interpreted as hidden again.  This
        // prevents the toggle from always displaying the card when the
        // display property is empty.
        const isHidden = monitorCard.style.display === 'none';
        if (isHidden) {
          // Show the card by clearing the display override
          monitorCard.style.display = '';
          // Add highlight class to indicate active state
          btn.classList.add('active-toggle');
          // Odśwież tabelę ze storage przy każdym pokazaniu — po wczytaniu pacjenta
          // punkty mogły zostać zapisane, zanim karta była zamontowana/widoczna.
          try { if (typeof window.refreshGHTherapyMonitor === 'function') window.refreshGHTherapyMonitor(); } catch (error) {}
        } else {
          // Hide the card by explicitly setting display to 'none'
          monitorCard.style.display = 'none';
          // Remove highlight class when the card is hidden
          btn.classList.remove('active-toggle');
        }
      });
      wrapper.appendChild(btn);
      // Wstaw kontener na końcu karty GH
      ghCard.appendChild(wrapper);
    } catch (error) {
      logGhMonitorWarn('Nie udało się wstawić przycisku monitora GH', error);
    }
  }
  let ghTherapyMonitorDomObserver = null,
    ghTherapyMonitorDomObserverLifecycleBound = false,
    ghTherapyMonitorDomObserverRootId = null;
  function getGHTherapyMonitorMutationObserverRoot(){
    try {
      const preferredRootIds = ['modulesWrapper', 'doctorBottom', 'advancedGrowthSection'];
      for (const rootId of preferredRootIds) {
        const root = document.getElementById(rootId);
        if (root) {
          ghTherapyMonitorDomObserverRootId = rootId;
          return root;
        }
      }
      if (document.body) {
        ghTherapyMonitorDomObserverRootId = 'document.body';
        return document.body;
      }
    } catch (error) {
      logGhMonitorWarn('Nie udało się wybrać zakresu obserwatora DOM monitora GH/IGF-1', error, { step: '8O-11c', context: 'gh-therapy-monitor-dom-observer-root' });
    }
    ghTherapyMonitorDomObserverRootId = null;
    return null;
  }
  function disconnectGHTherapyMonitorDomObserver(contextLabel){
    const observer = ghTherapyMonitorDomObserver;
    if (!observer) return false;
    ghTherapyMonitorDomObserver = null;
    try {
      if (typeof observer.disconnect === 'function') observer.disconnect();
      return true;
    } catch (error) {
      logGhMonitorWarn('Nie udało się odłączyć obserwatora DOM monitora GH/IGF-1', error, { step: '8O-11c', context: contextLabel || 'gh-therapy-monitor-dom-observer-disconnect' });
    }
    return false;
  }
  function registerGHTherapyMonitorMutationObserverLifecycleCleanup(){
    try {
      if (ghTherapyMonitorDomObserverLifecycleBound) return true;
      if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return false;
      const cleanup = function(){ disconnectGHTherapyMonitorDomObserver('gh-therapy-monitor-dom-observer-page-lifecycle'); };
      window.addEventListener('pagehide', cleanup, { once: true });
      window.addEventListener('beforeunload', cleanup, { once: true });
      ghTherapyMonitorDomObserverLifecycleBound = true;
      return true;
    } catch (error) {
      logGhMonitorWarn('Nie udało się podpiąć lifecycle cleanup obserwatora DOM monitora GH/IGF-1', error, { step: '8O-11c', context: 'gh-therapy-monitor-dom-observer-lifecycle-bind' });
    }
    return false;
  }
  function scheduleGHTherapyMonitorRepositionFromObserver(contextLabel){
    try {
      setTimeout(function(){
        const positioned = repositionCardIfNeeded();
        if (positioned) disconnectGHTherapyMonitorDomObserver(contextLabel || 'gh-therapy-monitor-dom-observer-target-positioned');
      }, 0);
      return true;
    } catch (error) {
      logGhMonitorWarn('Nie udało się zaplanować przeniesienia karty monitora GH/IGF-1', error, { step: '8O-11c', context: contextLabel || 'gh-therapy-monitor-dom-observer-reposition' });
    }
    return false;
  }
  function startGHTherapyMonitorDomObserver(){
    try {
      if (ghTherapyMonitorDomObserver) return true;
      if (typeof MutationObserver === 'undefined') return false;
      if (document.getElementById('ghIgfTherapyCard')) return false;
      const root = getGHTherapyMonitorMutationObserverRoot();
      if (!root) return false;
      const observer = new MutationObserver((mutationsList) => {
        for (const mut of mutationsList) {
          if (!mut.addedNodes) continue;
          for (const node of mut.addedNodes) {
            if (node && node.nodeType === 1) {
              // Sprawdź, czy dodano kartę GH lub kontener ją zawierający.
              if (node.id === 'ghIgfTherapyCard' || node.querySelector && node.querySelector('#ghIgfTherapyCard')) {
                scheduleGHTherapyMonitorRepositionFromObserver('gh-therapy-monitor-dom-observer-card-detected');
                return;
              }
            }
          }
        }
      });
      observer.observe(root, { childList: true, subtree: true });
      ghTherapyMonitorDomObserver = observer;
      ghTherapyMonitorDomObserverRootId = root.id || (root === document.body ? 'document.body' : ghTherapyMonitorDomObserverRootId || 'unknown');
      registerGHTherapyMonitorMutationObserverLifecycleCleanup();
      return true;
    } catch(error) {
      logGhMonitorWarn('Nie udało się uruchomić obserwatora DOM monitora GH', error, { step: '8O-11c', rootId: ghTherapyMonitorDomObserverRootId || null });
    }
    return false;
  }
  /**
   * Inicjalizacja modułu: tworzy kartę, podłącza obsługę przycisków oraz
   * ładuje istniejące punkty leczenia.  Eksportuje funkcję
   * `refreshGHTherapyMonitor` w globalnym obiekcie window, tak aby
   * app.js mógł odświeżać tabelę po wczytaniu lub wyczyszczeniu danych.
   */
  function captureGhMonitorPersistState() {
    const editContainer = document.getElementById('ghTherapyEditContainer');
    if (!(currentEditingId && editContainer && editContainer.style.display !== 'none')) {
      return null;
    }
    /* P-GH-EDYCJA-LISTA */
    if (!editStillValid()) {
      return null;
    }
    const getValue = (id) => {
      const el = document.getElementById(id);
      return el ? (typeof el.value === 'string' ? el.value : String(el.value == null ? '' : el.value)) : '';
    };
    return {
      currentEditingId: String(currentEditingId),
      fields: {
        age: getValue('ghEditAge'),
        ageMonths: getValue('ghEditAgeMonths'),
        weight: getValue('ghEditWeight'),
        height: getValue('ghEditHeight'),
        boneAge: getValue('ghEditBoneAge'),
        dose: getValue('ghEditDose'),
        drug: getValue('ghEditDrug'),
      },
    };
  }
  function restoreGhMonitorPersistState(state) {
    if (!state || typeof state !== 'object' || !state.currentEditingId || typeof editTherapyPoint !== 'function') {
      return false;
    }
    editTherapyPoint(state.currentEditingId);
    /* P-GH-EDYCJA-LISTA */
    if (currentEditingId == null || String(currentEditingId) !== String(state.currentEditingId)) {
      return true;
    }
    try {
      const overlay = document.getElementById('ghEditOverlay');
      if (overlay && overlay.parentNode) {
        overlay.parentNode.removeChild(overlay);
      }
    } catch (error) {
      logGhMonitorWarn('Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1', error);
    }
    const fields = state.fields && typeof state.fields === 'object' ? state.fields : {},
      setValue = (id, value) => {
        if (value == null || value === '') {
          return;
        }
        const el = document.getElementById(id);
        if (el) {
          el.value = String(value);
          try {
            el.dispatchEvent(
              new Event('input', {
                bubbles: true,
              }),
            );
          } catch (error) {
            logGhMonitorWarn('Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1', error);
          }
          try {
            el.dispatchEvent(
              new Event('change', {
                bubbles: true,
              }),
            );
          } catch (error) {
            logGhMonitorWarn('Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1', error);
          }
        }
      };
    setValue('ghEditAge', fields.age);
    setValue('ghEditAgeMonths', fields.ageMonths);
    setValue('ghEditWeight', fields.weight);
    setValue('ghEditHeight', fields.height);
    setValue('ghEditBoneAge', fields.boneAge);
    setValue('ghEditDose', fields.dose);
    setValue('ghEditDrug', fields.drug);
    return true;
  }
  function resetGhMonitorPersistState(options) {
    const opts = options && typeof options === 'object' ? options : {};
    try {
      currentEditingId = null;
    } catch (error) {
      logGhMonitorWarn('Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1', error);
    }
    try {
      hideEditNotice();
    } catch (error) {
      logGhMonitorWarn('Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1', error);
    }
    try {
      const overlay = document.getElementById('ghEditOverlay');
      if (overlay && overlay.parentNode) {
        overlay.parentNode.removeChild(overlay);
      }
    } catch (error) {
      logGhMonitorWarn('Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1', error);
    }
    try {
      const deleteOverlay = document.getElementById('ghDeleteOverlay');
      if (deleteOverlay && deleteOverlay.parentNode) {
        deleteOverlay.parentNode.removeChild(deleteOverlay);
      }
    } catch (error) {
      logGhMonitorWarn('Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1', error);
    }
    try {
      window.ghTherapyPoints = [];
    } catch (error) {
      logGhMonitorWarn('Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1', error);
    }
    try {
      clearGhTherapyPointsStorage();
    } catch (error) {
      logGhMonitorWarn('Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1', error);
    }
    try {
      usunDawnaBazeGh('resetGhMonitorPersistState');
    } catch (error) {
      logGhMonitorWarn('Nie uda\u0142o si\u0119 uruchomi\u0107 czyszczenia IndexedDB terapii GH', error);
    }
    try {
      postGHTherapyBroadcastMessage(
        {
          type: 'clear',
        },
        'resetGhMonitorPersistState:clear',
      );
    } catch (error) {
      logGhMonitorWarn('Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1', error);
    }
    try {
      renderTherapyTable();
    } catch (error) {
      logGhMonitorWarn('Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1', error);
    }
    if (opts.hideCard) {
      try {
        if (typeof window.ghActivateTab === 'function') {
          window.ghActivateTab('rec');
        } else if (!document.getElementById('ghTabMonPanel')) {
          const monitorCard = document.getElementById('ghTherapyMonitorCard');
          if (monitorCard) {
            monitorCard.style.display = 'none';
          }
        }
      } catch (error) {
        logGhMonitorWarn('Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1', error);
      }
    }
    return true;
  }
  function handleGhMonitorUserStateCleared(){
    resetGhMonitorPersistState({ hideCard: true });
  }
  function handleGhMonitorModuleStateCleared(event){
    const detail = event && event.detail && typeof event.detail === 'object' ? event.detail : {};
    const scope = String(detail.scope || 'all').toLowerCase();
    if (scope === 'all' || scope === '*' || scope === 'gh') {
      resetGhMonitorPersistState({ hideCard: true });
    }
  }
  try {
    if (typeof window !== 'undefined') {
      window.vildaGhTherapyMonitorPersistApi = {
        captureState: captureGhMonitorPersistState,
        restoreState: restoreGhMonitorPersistState,
        resetState: resetGhMonitorPersistState,
      };
      if (!window.__vildaGhMonitorUserStateClearedBound && typeof window.addEventListener === 'function') {
        window.__vildaGhMonitorUserStateClearedBound = true;
        window.addEventListener('vilda:user-state-cleared', handleGhMonitorUserStateCleared);
        window.addEventListener('vilda:module-state-cleared', handleGhMonitorModuleStateCleared);
      }
    }
  } catch (error) {
    logGhMonitorWarn('Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1', error);
  }
  // GH→Terminarz (Etap 3): konsument „dokładnego przeskoku". Z Terminarza/edytora
  // zapisujemy {patientId, ghPointId} do sessionStorage i nawigujemy do #/docpro.
  // Tu, po wczytaniu, w razie potrzeby AUTO-WCZYTUJEMY pacjenta (applyLoadedData
  // najnowszego snapshotu), renderujemy monitor i przewijamy do wiersza punktu.
  function _scrollToGhPoint(id) {
    try {
      try {
        var ghCard = document.getElementById('ghIgfTherapyCard');
        if (ghCard && ghCard.style.display === 'none') {
          var igfToggle = document.getElementById('toggleIgfTests');
          if (igfToggle) {
            igfToggle.click();
          }
        }
        if (typeof window.ghActivateTab === 'function') {
          window.ghActivateTab('mon');
        }
      } catch {}
      var card = document.getElementById('ghTherapyMonitorCard');
      if (card && card.style.display === 'none' && !document.getElementById('ghTabMonPanel')) {
        card.style.display = '';
      }
      try {
        renderTherapyTable();
      } catch {}
      var sel = String(id).replace(/["\\]/g, ''),
        btn = document.querySelector('[data-id="' + sel + '"]'),
        target = btn ? (btn.closest && btn.closest('tr')) || btn.parentElement : null;
      target = target || btn;
      if (target && target.scrollIntoView) {
        target.scrollIntoView({
          behavior: 'smooth',
          block: 'center',
        });
        var prev = target.style.background;
        target.style.transition = 'background 0.3s';
        target.style.background = 'rgba(0,131,141,0.16)';
        setTimeout(function () {
          try {
            target.style.background = prev;
          } catch {}
        }, 2600);
        return true;
      }
    } catch {}
    return false;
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
      listen2(window, 'vilda:user-state-cleared', cancel);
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
  function init() {
    /* P-GH-DOCPRO: dawna kopia punktow w IndexedDB (ghTherapyDB) jest usuwana przy starcie monitora. Zapisu zwrotnego z wierszy ukrytej karty zaawansowanej (wiersz -> punkt, z przeliczeniem dawki w mg/d) juz nie ma: punkt zmienia sie wylacznie w monitorze. */
    usunDawnaBazeGh('initGhTherapyMonitor');
    loadTherapyPoints();
    const card = createCard();
    placeCard(card);
    loadTherapyPoints();
    renderTherapyTable();
    window.refreshGHTherapyMonitor = function () {
      loadTherapyPoints();
      renderTherapyTable();
    };
    window.ghAddTherapyPoint = function (type) {
      addTherapyPoint(type);
    };
    if (!window.__ghStorageSyncBound && typeof window.addEventListener === 'function') {
      window.__ghStorageSyncBound = true;
      window.addEventListener('storage', function (ev) {
        try {
          if (!ev) {
            return;
          }
          var key = ev.key;
          /* P-NOTATKI-3 (G27c): zamiar skoku zapisuje inna ramka powloki (np. Terminarz), a monitor GH
          zyje wylacznie w ramce docpro. Ramki tego samego pochodzenia dziela sessionStorage i dostaja
          o jego zmianie zdarzenie storage - zmierzone w Chromium: key "vilda:gh-jump", storageArea
          rowne sessionStorage. To jedyna droga, ktora dziala, gdy ramka docpro jest juz zamontowana
          (wtedy nie ma ani ladowania, ani hashchange). Podwojne wejscie w _consumeGhJump() jest nieszkodliwe:
          pierwsze kasuje wpis, drugie nie ma czego konsumowac. */
          if (key === 'vilda:gh-jump') {
            setTimeout(_consumeGhJump, 700);
            return;
          }
          /* P-GH-EDYCJA-PACJENT (2026-10-06): zmiana pacjenta sesji karty w innej ramce (vildaCurrentPatientId) od razu konczy edycje punktu GH otwarta przy innym pacjencie (P-GH-EDYCJA-LISTA: oba znaczniki niepuste i rozne), razem z nakladka "Edytujesz punkt leczenia" (w body, poza karta). Karte GH chowa przy tym P-TOZSAMOSC-RAMEK (docpro_state_persist.js), ale stan edycji monitora i nakladka zostawaly do najblizszego wczytania listy, zapisu albo usuniecia (zapis i tak byl odmawiany). Bez zmiany danych, modulu i kanalu. */
          if (key === 'vildaCurrentPatientId') {
            try {
              if (!editStillValid()) {
                endPointEdit();
                /* P-GH-PROGRAM-EDYCJA */
                ghPoKoncuEdycji();
              }
            } catch (error) {
              logGhMonitorWarn('Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1', error);
            }
            return;
          }
          if (
            (key == null || /ghTherapyPoints/.test(String(key))) &&
            typeof window.refreshGHTherapyMonitor === 'function'
          ) {
            window.refreshGHTherapyMonitor();
          }
        } catch {}
      });
    }
    function _ghRetroFillDrugs(program, preferDrug) {
      var sel = document.getElementById('ghRetroDrug');
      if (sel) {
        for (; sel.firstChild; ) sel.removeChild(sel.firstChild);
        var available =
          program && DRUGS_BY_PROGRAM_EDIT[program]
            ? DRUGS_BY_PROGRAM_EDIT[program]
            : GH_DRUGS_EDIT.concat(IGF_DRUGS_EDIT);
        available.forEach(function (d) {
          var o = document.createElement('option');
          o.value = d;
          o.textContent = d;
          sel.appendChild(o);
        });
        if (preferDrug && available.indexOf(preferDrug) >= 0) {
          sel.value = preferDrug;
        }
        _ghRetroUpdateDoseLabel();
      }
    }
    function _ghRetroUpdateDoseLabel() {
      var drug = (document.getElementById('ghRetroDrug') || {}).value || '',
        weekly = /^Ngenla/.test(String(drug)),
        lab = isPerDoseDrug(drug),
        d = document.getElementById('ghRetroDoseLabel');
      if (d) {
        d.textContent = weekly
          ? 'Dawka podawana (mg/tydzie\u0144)'
          : lab
            ? 'Dawka na podanie, 2\xD7 na dob\u0119 (mg)'
            : 'Dawka podawana (mg/dob\u0119)';
      }
      var l = document.getElementById('ghRetroDose');
      if (l) {
        l.setAttribute('placeholder', weekly ? 'np. 4,9' : lab ? 'np. 0,8' : 'np. 0,9');
      }
      updateDoseInfo('ghRetro');
    }
    window.ghRetroDoseLabelUpdate = _ghRetroUpdateDoseLabel;
    function updateEditDoseLabel() {
      var a = (document.getElementById('ghEditDrug') || {}).value || '',
        o = /^Ngenla/.test(String(a)),
        p2 = isPerDoseDrug(a),
        d = document.getElementById('ghEditDoseLabel');
      if (d) {
        d.textContent = o
          ? 'Dawka podawana (mg/tydzie\u0144)'
          : p2
            ? 'Dawka na podanie, 2\xD7 na dob\u0119 (mg)'
            : 'Dawka podawana (mg/dob\u0119)';
      }
      var l = document.getElementById('ghEditIgfDays');
      if (l) {
        l.setAttribute('placeholder', o ? '4' : 'opc.');
      }
      setEditDoseSchedule(o ? 't' : p2 ? 'p' : 'd');
    }
    window.ghEditDoseLabelUpdate = updateEditDoseLabel;
    window.ghEditDoseInfoUpdate = function () {
      onDoseFieldInput('ghEdit');
    };
    window.ghRetroDoseInfoUpdate = function () {
      onDoseFieldInput('ghRetro');
    };
    window.ghRetroProgramChanged = function () {
      var progSel = document.getElementById('ghRetroProg');
      _ghRetroFillDrugs(progSel ? progSel.value : '', null);
    };
    function _ghRetroSyncTypeOptions() {
      var sel = document.getElementById('ghRetroType');
      if (sel) {
        const wasEditing = currentEditingId != null;
        try {
          loadTherapyPoints();
        } catch {}
        /* P-GH-PROGRAM-EDYCJA */
        if (wasEditing && currentEditingId == null) {
          ghPoKoncuEdycji();
        }
        var pts = window.ghTherapyPoints || [],
          hasStart = pts.some(function (pt) {
            return pt && pt.type === 'start';
          }),
          hasEnd = pts.some(function (pt) {
            return pt && pt.type === 'end';
          });
        /* P-GH-WZNOWIENIE czesc 2 */
        if (ghRodzajeWsteczne(sel, pts)) {
          return;
        }
        Array.prototype.forEach.call(sel.options || [], function (op) {
          if (op.value === 'start') {
            op.disabled = hasStart;
          } else {
            if (op.value === 'end') {
              op.disabled = hasEnd;
            }
          }
        });
        sel.value = hasStart ? 'continue' : 'start';
      }
    }
    window.ghRetroSyncTypeOptions = _ghRetroSyncTypeOptions;
    window.ghOpenRetroForm = function () {
      if (ghTylkoOdczyt()) {
        return; /* P-GH-DO-KARTY 5a: zmiany punktów tylko w Karcie pacjenta */
      }
      var cont = document.getElementById('ghTherapyRetroContainer');
      if (cont) {
        var progSel = document.getElementById('ghRetroProg'),
          cardProg = document.getElementById('therProg');
        if (progSel && cardProg) {
          for (; progSel.firstChild; ) progSel.removeChild(progSel.firstChild);
          Array.prototype.forEach.call(cardProg.options || [], function (op) {
            var optionEl = document.createElement('option');
            optionEl.value = op.value;
            optionEl.textContent = op.textContent;
            progSel.appendChild(optionEl);
          });
          /* P-GH-PROGRAM-EDYCJA */
          progSel.value = ghWstecznyZKarty('program', cardProg.value || '');
        }
        var drugSel = document.getElementById('therDrug');
        _ghRetroFillDrugs(progSel ? progSel.value : '', ghWstecznyZKarty('lek', drugSel ? drugSel.value : null));
        ['ghRetroAge', 'ghRetroAgeMonths', 'ghRetroWeight', 'ghRetroHeight', 'ghRetroBoneAge', 'ghRetroDose'].forEach(
          function (id) {
            var el = document.getElementById(id);
            if (el) {
              el.value = '';
            }
          },
        );
        _ghRetroSyncTypeOptions();
        cont.style.display = '';
      }
    };
    window.ghCancelRetroForm = function () {
      var cont = document.getElementById('ghTherapyRetroContainer');
      if (cont) {
        cont.style.display = 'none';
      }
    };
    window.ghAddRetroPoint = function () {
      if (ghTylkoOdczyt()) {
        return; /* P-GH-DO-KARTY 5a: zmiany punktów tylko w Karcie pacjenta */
      }
      const wasEditing = currentEditingId != null;
      loadTherapyPoints();
      /* P-GH-PROGRAM-EDYCJA */
      if (wasEditing && currentEditingId == null) {
        ghPoKoncuEdycji();
      }
      var typeSel = document.getElementById('ghRetroType'),
        pointType = typeSel ? typeSel.value : 'continue';
      /* P-GH-PUNKTY-API rata 3 (D5) */
      var pointsApi = ghPointsApiForSave();
      if (!pointsApi) {
        showAppNotLoadedNotice();
        return;
      }
      /* P-GH-PUNKTY-USZKODZONE */
      if (blockIfDamagedPoints(pointsApi)) {
        return;
      }
      /* ZM 5: punkt wsteczny w wieku zajętym przez inny punkt */
      var wiekWsteczny = pointsApi.wiekMiesZPol(
        (document.getElementById('ghRetroAge') || {}).value,
        (document.getElementById('ghRetroAgeMonths') || {}).value,
      );
      if (ghZajetyWiek(wiekWsteczny, null)) {
        showInfoOverlay(ghTekstZajetegoWieku(wiekWsteczny));
        return;
      }
      var typeCheck = pointsApi.sprawdzRodzaj(window.ghTherapyPoints, pointType, {
        wiekM: wiekWsteczny,
      });
      if (!typeCheck.ok) {
        showInfoOverlay(typeCheck.komunikat);
        return;
      }
      var fields = pointsApi.polaZPodawanej(
        {
          typ: pointType,
          lata: (document.getElementById('ghRetroAge') || {}).value,
          miesiace: (document.getElementById('ghRetroAgeMonths') || {}).value,
          masa: (document.getElementById('ghRetroWeight') || {}).value,
          wzrost: (document.getElementById('ghRetroHeight') || {}).value,
          wiekKostny: (document.getElementById('ghRetroBoneAge') || {}).value,
          podawana: (document.getElementById('ghRetroDose') || {}).value,
          preparat: (document.getElementById('ghRetroDrug') || {}).value || null,
          program: (document.getElementById('ghRetroProg') || {}).value || null,
          igf1: (document.getElementById('ghRetroIgf1') || {}).value,
          dniIgf: (document.getElementById('ghRetroIgfDays') || {}).value,
        },
        'wsteczny',
      );
      if (!fields.ok) {
        showInfoOverlay(fields.komunikat);
        return;
      }
      /* P-GH-NOWE-ID-MONITOR */
      window.ghTherapyPoints.push(pointsApi.punkt(pointsApi.noweId(), fields.pola));
      saveTherapyPoints();
      renderTherapyTable();
      notifyGhPointsChanged('gh-retro-point-added');
      if (typeof window.ghCancelRetroForm === 'function') {
        window.ghCancelRetroForm();
      }
    };
    if (!repositionCardIfNeeded()) {
      startGHTherapyMonitorDomObserver();
    }
  }
  function bootGhTherapyMonitorModule() {
    if (typeof window !== 'undefined' && typeof window.vildaOnReady === 'function') {
      window.vildaOnReady('gh-therapy-monitor:init', init);
      return;
    }
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', init, { once: true });
    } else {
      // DOM jest już załadowany
      init();
    }
  }
  bootGhTherapyMonitorModule();
  /* P-GH-UNIEWAZNIENIE: wizyta otwarta, zapisana albo zakończona przy narysowanej tabeli — pochodzenie punktów od nowa.
     Strażnik wizyty DocPro zmienia data-docpro-visit-mode przy każdej zmianie wizyty na Starcie. Strażnik wpisuje ten atrybut
     także bez zmiany wartości, przy każdym przemalowaniu po zmianie kontrolek ramki (np. dymek tutaj) — liczy się tylko zmiana
     wartości, inaczej dymek i strażnik pobudzałyby się nawzajem bez końca. */
  try {
    const ghOdNowa = function () {
      const wizyta = ghWizytaOtwarta();
      if (wizyta) {
        ghWczesniejszeWizyty(wizyta, true);
      } else {
        ghWczesniejsze = null;
      }
      ghOdswiezUsuwanieWczesniejszych();
    };
    document.addEventListener('vilda:home-encounter-changed', ghOdNowa);
    if (typeof MutationObserver === 'function' && document.documentElement) {
      let ghTrybWizyty = document.documentElement.getAttribute('data-docpro-visit-mode');
      new MutationObserver(() => {
        const tryb = document.documentElement.getAttribute('data-docpro-visit-mode');
        if (tryb !== ghTrybWizyty) {
          ghTrybWizyty = tryb;
          ghOdNowa();
        }
      }).observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['data-docpro-visit-mode'],
      });
    }
  } catch (error) {
    logGhMonitorWarn('Zignorowany b\u0142\u0105d pomocniczy w monitorze terapii GH/IGF-1', error);
  }
  try {
    document.addEventListener('vilda:patient-loaded', function () {
      setTimeout(_consumeGhJump, 350);
    });
    document.addEventListener('vilda:auth-boot-settled', function () {
      setTimeout(_consumeGhJump, 700);
    });
    if (typeof window !== 'undefined' && typeof window.vildaOnReady === 'function') {
      window.vildaOnReady('gh-jump:consume', function () {
        setTimeout(_consumeGhJump, 700);
      });
    } else {
      if (document.readyState === 'loading') {
        document.addEventListener(
          'DOMContentLoaded',
          function () {
            setTimeout(_consumeGhJump, 700);
          },
          {
            once: true,
          },
        );
      } else {
        setTimeout(_consumeGhJump, 700);
      }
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
