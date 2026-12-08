/* vilda_przerwana_praca.js — wznowienie pracy tej samej karty i potwierdzane przywracanie na iOS.
 *
 * P-PRZERWANA-PRACA (P0-1), decyzja właściciela 2026-12-02: „Zapytać po zalogowaniu”.
 *
 * iOS zamyka aplikację z ekranu początkowego w tle. Po ponownym uruchomieniu sessionStorage jest pusty:
 * nie ma rekordu sesji sejfu, pacjenta karty (vildaCurrentPatientId), sesji formularza ani zamiaru
 * otwarcia wizyty. Stan formularza w localStorage (sharedUserData, stan DocPro, klucze modułów) zostawał
 * wtedy bez swojej karty.
 * Adapter (vilda_persistence_adapter.js, blok P-PRZERWANA-PRACA) usuwa go teraz przy pierwszym dokumencie
 * nowego kontekstu, zanim wystartują skrypty. Ten moduł chroni niezapisaną wizytę:
 *
 * 1. ZAPIS. Dopóki w tej karcie jest otwarty pacjent z kartoteki i któryś formularz ma niezapisane zmiany,
 *    moduł trzyma w localStorage „kopertę”: stan karty (klucze VildaPersistence.TAB_WORK_KEYS i zamiar
 *    otwarcia wizyty) zaszyfrowany kluczem konta (VildaVault.encryptPayloadForCurrentUser). Na zewnątrz
 *    koperty jest tylko konto, karta, czas zapisu i termin ważności — bez pacjenta i danych. Termin to
 *    chwila, w której sesja zablokowałaby się z bezczynności (rekord sesji sejfu; najwyżej 7 dni).
 *    Kopertę usuwa: zapis wizyty, zamknięcie karty, każda blokada sejfu tej karty, „Wyloguj się”
 *    i usunięcie konta (wszystkie koperty konta), upływ terminu (adapter i ten moduł).
 * 2. PYTANIE. Po zalogowaniu (tylko to samo konto — koperty innych kont są dla niego nieczytelne
 *    i niewidoczne), gdy ekran logowania i inne okna zniknęły, a karta jest pusta: „Przywrócić
 *    niezapisane dane pacjenta X?”. Nazwisko pochodzi z kartoteki, nie z koperty. Koperta pacjenta,
 *    którego już nie ma w kartotece, znika bez pytania.
 * 3. „PRZYWRÓĆ”. Po potwierdzeniu przez zalogowanego właściciela adapter wpisuje zweryfikowane
 *    dane do kluczy bieżącej karty. Zamiar otwarcia wizyty należy do tej karty. Działające widoki
 *    wznawiają formularz i sprawdzają podstawę edycji bez ponownego przeładowania powłoki.
 *    „ODRZUĆ” usuwa koperty konta bez przeładowania.
 *
 * Po przeładowaniu tej samej karty konto lokalne i „Komputer w pracy” wznawiają roboczy formularz
 * z krótkotrwałej szyfrowanej koperty w sessionStorage po uwierzytelnieniu właściciela. Powłoka
 * powiadamia o odtworzeniu własne uwierzytelnione panele. Gość i sesja jednorazowa pomijają tę kopertę.
 * Moduł nigdy nie zapisuje danych pacjenta w dzienniku.
 *
 * Bramka banera aktualizacji (ios26-ui.js) pyta `VildaPrzerwanaPraca.czyAktywne()`: baner nie pojawia się,
 * dopóki pytanie jest otwarte albo trwa przywracanie.
 */
(function (w) {
  "use strict";

  if (!w || (w.VildaPrzerwanaPraca && w.VildaPrzerwanaPraca.__vildaPrzerwanaPraca)) return;

  var WERSJA = "1";
  var PRZESTRZEN = "vilda-przerwana-praca";
  var RODZAJ_INTENCJI = "open-encounter";
  var EPOKA_INTENCJI = "vilda:ui-intent-epoch:v1";
  var KLUCZ_PACJENTA = "vildaCurrentPatientId";
  var KLUCZ_SESJI_FORMULARZA = "vildaMainSessionV1";
  var MAX_ZYCIE_MS = 7 * 24 * 60 * 60 * 1000;
  var DOMYSLNA_BEZCZYNNOSC_MS = 20 * 60 * 1000;
  var MIN_SESJA_MS = 2 * 60 * 1000;
  var NIEZAPISANE = ["dirty", "new_patient", "error", "saving"];
  var ID_OKNA = "vilda-przerwana-praca";
  var CZEKAJ_MS = 300;
  var CZEKAJ_MAX_MS = 120000;
  var CZEKAJ_RZADKO_MS = 2000;
  var ODSTEP_MS = 5000;
  var ZWLOKA_MS = 1000;
  var ZWLOKA_MAX_MS = 3000;

  var nazwy = null;
  var klucze = null;
  var obserwowane = null;
  // Konto ostatniego odblokowania: w chwili onLock sejf nie zna już użytkownika.
  var konto = null;
  var ostatni = null;
  var zapisTrwa = null;
  var zapisPonow = false;
  // Każda blokada podnosi pokolenie: zapis, pytanie i przywracanie z poprzedniej sesji nie kończą się.
  var pokolenie = 0;
  var zwloka = null;
  var pierwszaZmiana = 0;
  var odstep = null;
  var pytanie = null;
  var okno = null;
  var przywracanie = false;

  function dok() {
    try {
      return w.document || null;
    } catch (e) {
      return null;
    }
  }

  // Dokument najwyższego poziomu reprezentuje kartę przy trwałym zapisie iOS
  // i wyświetla pytanie o przywrócenie nad wszystkimi panelami.
  function osadzony() {
    try {
      var html = dok() && dok().documentElement;
      if (html && html.classList && html.classList.contains("vilda-embedded")) return true;
    } catch (e) {
      /* pomiń */
    }
    try {
      return w.self !== w.top;
    } catch (e) {
      return true;
    }
  }

  /* ---------- magazyny ---------- */

  function lokalny() {
    try {
      return w.localStorage || null;
    } catch (e) {
      return null;
    }
  }

  function sesyjny() {
    try {
      return w.sessionStorage || null;
    } catch (e) {
      return null;
    }
  }

  function czytaj(magazyn, klucz) {
    try {
      return magazyn ? magazyn.getItem(klucz) : null;
    } catch (e) {
      return null;
    }
  }

  function usun(magazyn, klucz) {
    try {
      if (magazyn) magazyn.removeItem(klucz);
    } catch (e) {
      /* pomiń */
    }
  }

  function kluczeMagazynu(magazyn) {
    var wynik = [];
    try {
      for (var i = 0; i < magazyn.length; i += 1) {
        var k = magazyn.key(i);
        if (k != null) wynik.push(k);
      }
    } catch (e) {
      /* pomiń */
    }
    return wynik;
  }

  function persist() {
    return w.VildaPersistence || null;
  }

  function sejf() {
    return w.VildaVault || null;
  }

  // Tylko aplikacja z ekranu początkowego, w której dane pacjenta trafiają do localStorage.
  function aplikacjaTelefonu() {
    var p = persist();
    try {
      return !!(p && p.TAB_WORK_KEYS && p.DRAFT_KEYS && typeof p.getTabId === "function"
        && typeof p.isIosStandalonePwa === "function" && p.isIosStandalonePwa()
        && typeof p.patientScopedStorageType === "function" && p.patientScopedStorageType() === "local"
        && !(typeof p.isMemoryPersistenceActive === "function" && p.isMemoryPersistenceActive()));
    } catch (e) {
      return false;
    }
  }

  function gosc() {
    try {
      var auth = w.VildaAuthUI;
      return w.VildaGuestMode === true || !!(auth && typeof auth.isGuestMode === "function" && auth.isGuestMode());
    } catch (e) {
      return true;
    }
  }

  // Konto odblokowanego sejfu w zwykłym trybie (nie gość, nie chmura, nie jednorazowo); inaczej null.
  function biezaceKonto() {
    var v = sejf();
    try {
      if (!aplikacjaTelefonu() || !v || typeof v.isUnlocked !== "function" || !v.isUnlocked() || gosc()) return null;
      if (typeof v.isCloudOnlyMode === "function" && v.isCloudOnlyMode()) return null;
      if (typeof v.isEphemeralMode === "function" && v.isEphemeralMode()) return null;
      if (typeof v.encryptPayloadForCurrentUser !== "function" || typeof v.decryptPayloadForCurrentUser !== "function"
        || typeof v.captureSyncOperationSession !== "function" || typeof v.assertSyncOperationSession !== "function") return null;
      var u = typeof v.getCurrentUser === "function" ? v.getCurrentUser() : null;
      return u && typeof u.userId === "string" && u.userId ? u.userId : null;
    } catch (e) {
      return null;
    }
  }

  // Właściciel i termin rekordu sesji sejfu tej karty. Materiał klucza nigdy nie jest kopiowany.
  function rekord() {
    try {
      var r = JSON.parse(czytaj(sesyjny(), nazwy.sessionRecordKey));
      if (!r || typeof r.userId !== "string" || !r.userId) return null;
      var t = r.expiresAtISO ? Date.parse(r.expiresAtISO) : NaN;
      return { userId: r.userId, expiresAt: Number.isFinite(t) ? t : null };
    } catch (e) {
      return null;
    }
  }

  function karta() {
    try {
      var id = persist().getTabId();
      return typeof id === "string" && id ? id : null;
    } catch (e) {
      return null;
    }
  }

  function kluczKoperty(uid, tid) {
    return nazwy.envelopePrefix + uid + "::" + tid;
  }

  function termin(rec, teraz) {
    var koniec = rec && rec.expiresAt ? rec.expiresAt : teraz + DOMYSLNA_BEZCZYNNOSC_MS;
    return Math.min(koniec, teraz + MAX_ZYCIE_MS);
  }

  // Ważne koperty konta, najnowsza pierwsza. Wygasłe i uszkodzone znikają przy okazji.
  function koperty(uid) {
    var l = lokalny(), prefix = nazwy.envelopePrefix + uid + "::", teraz = Date.now(), wynik = [];
    if (!l) return wynik;
    kluczeMagazynu(l).filter(function (k) { return k.indexOf(prefix) === 0; }).forEach(function (k) {
      var surowy = czytaj(l, k), e;
      try {
        e = JSON.parse(surowy);
      } catch (x) {
        e = null;
      }
      var wygasa = e && typeof e.expiresAtISO === "string" ? Date.parse(e.expiresAtISO) : NaN;
      var zapisano = e && typeof e.capturedAtISO === "string" ? Date.parse(e.capturedAtISO) : NaN;
      if (!e || e.v !== 1 || e.userId !== uid || typeof e.sourceTabId !== "string" || k !== kluczKoperty(uid, e.sourceTabId)
        || !(wygasa > teraz) || !Number.isFinite(zapisano) || typeof e.iv !== "string" || !e.iv
        || typeof e.data !== "string" || !e.data) {
        usun(l, k);
        return;
      }
      wynik.push({ klucz: k, surowy: surowy, koperta: e, zapisano: zapisano });
    });
    wynik.sort(function (a, b) { return b.zapisano - a.zapisano; });
    return wynik;
  }

  function usunKopertyKonta(uid, opcjonalnieZostaw) {
    var l = lokalny(), prefix = nazwy.envelopePrefix + uid + "::";
    if (!l || !uid) return;
    kluczeMagazynu(l).forEach(function (k) {
      if (k.indexOf(prefix) === 0 && k !== opcjonalnieZostaw) usun(l, k);
    });
  }

  /* ---------- zapis koperty ---------- */

  function okna() {
    var lista = [w];
    try {
      for (var i = 0; i < w.frames.length; i += 1) lista.push(w.frames[i]);
    } catch (e) {
      /* pomiń */
    }
    return lista;
  }

  // Stan zapisu formularzy pacjenta `pid` w dokumentach tej karty. Dokument nieaktualny albo innego
  // pacjenta nie świadczy o niczym. „Zapisane” wymaga gotowej decyzji wskaźnika, nie tylko etykiety.
  function stanFormularzy(pid, potwierdzZapis) {
    var niezapisane = false, zapisane = false, puste = true;
    okna().forEach(function (o) {
      try {
        var panel = o.VildaPanelPacjent;
        if (panel && typeof panel.nieaktualny === "function" && panel.nieaktualny()) return;
        var wlasciciel = panel && typeof panel.wlasciciel === "function" ? panel.wlasciciel() : null;
        if (pid && wlasciciel && wlasciciel !== pid) return;
        var wskaznik = o.VildaSaveStatusIndicator;
        if (!wskaznik || typeof wskaznik.getState !== "function") return;
        var s = wskaznik.getState();
        if (s !== "hidden") puste = false;
        if (NIEZAPISANE.indexOf(s) >= 0) {
          niezapisane = true;
          return;
        }
        if (s === "saved" && potwierdzZapis && typeof wskaznik.getCurrentDecision === "function") {
          var d = wskaznik.getCurrentDecision();
          if (d && d.ready === true && d.state === "saved") zapisane = true;
        }
      } catch (e) {
        /* pomiń */
      }
    });
    return { niezapisane: niezapisane, zapisane: zapisane && !niezapisane, puste: puste };
  }

  function dataKliniczna(surowaSesja) {
    try {
      var s = JSON.parse(surowaSesja);
      var v = s && (s.visit || (s.user && s.user.visit));
      var d = v && v.clinicalDateISO;
      return typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : null;
    } catch (e) {
      return null;
    }
  }

  function trybMagazynu() {
    try {
      var v = sejf();
      return typeof v.getCurrentStorageModeSync === "function" ? v.getCurrentStorageModeSync() || null : null;
    } catch (e) {
      return null;
    }
  }

  function migawka(uid, pid) {
    var s = sesyjny(), l = lokalny(), sesja = {}, lok = {}, intencja = null;
    klucze.session.forEach(function (k) { sesja[k] = czytaj(s, k); });
    // Gdyby ramki WebKitu nie były „standalone”, ich kopie trafiłyby do sessionStorage: ta ma pierwszeństwo.
    klucze.scoped.forEach(function (k) {
      var v = czytaj(s, k);
      lok[k] = v != null ? v : czytaj(l, k);
    });
    try {
      var ui = w.VildaUiIntents;
      var raw = ui && typeof ui.peek === "function" ? ui.peek(RODZAJ_INTENCJI) : null;
      if (raw) {
        intencja = { raw: raw, reservation: czytaj(s, ui.reservationKey(RODZAJ_INTENCJI)), epoch: czytaj(s, EPOKA_INTENCJI) };
      }
    } catch (e) {
      intencja = null;
    }
    return {
      namespace: PRZESTRZEN, version: 1, accountId: uid, patientId: pid, storageMode: trybMagazynu(),
      clinicalDateISO: dataKliniczna(sesja[KLUCZ_SESJI_FORMULARZA]), session: sesja, scoped: lok, intent: intencja,
    };
  }

  function usunWlasna(uid, tid) {
    if (uid && tid) usun(lokalny(), kluczKoperty(uid, tid));
    ostatni = null;
  }

  // Sesja przedłużona aktywnością przesuwa termin koperty bez ponownego szyfrowania.
  function przedluz(uid, tid, rec) {
    var l = lokalny(), k = kluczKoperty(uid, tid), surowy = czytaj(l, k);
    if (!surowy) return;
    try {
      var e = JSON.parse(surowy), nowy = termin(rec, Date.now()), stary = Date.parse(e.expiresAtISO);
      if (!e || e.v !== 1 || e.userId !== uid || !(Math.abs(nowy - stary) > 30000)) return;
      e.expiresAtISO = new Date(nowy).toISOString();
      var tekst = JSON.stringify(e);
      l.setItem(k, tekst);
      if (ostatni && ostatni.klucz === k) ostatni.surowy = tekst;
    } catch (x) {
      /* pomiń */
    }
  }

  function wstrzymanyZapis() {
    if (przywracanie || czytaj(sesyjny(), nazwy.restoreKey) != null) return true;
    try {
      var shell = w.VildaShell;
      return !!(shell && typeof shell.isAppUpdateReloadPending === "function" && shell.isAppUpdateReloadPending());
    } catch (e) {
      return false;
    }
  }

  async function zapiszRaz() {
    var uid = biezaceKonto(), tid = karta(), rec = rekord(), s = sesyjny(), l = lokalny();
    if (!uid || !tid || !rec || rec.userId !== uid || !l || wstrzymanyZapis()) return;
    konto = uid;
    var pid = czytaj(s, KLUCZ_PACJENTA);
    if (!pid) {
      usunWlasna(uid, tid);
      return;
    }
    var k = kluczKoperty(uid, tid), istnieje = czytaj(l, k) != null;
    var stan = stanFormularzy(pid, istnieje);
    if (stan.zapisane) {
      usunWlasna(uid, tid);
      return;
    }
    if (!stan.niezapisane) {
      // Bez dowodu zapisu (np. wskaźniki tuż po F5 jeszcze się nie ustaliły) koperta zostaje.
      if (istnieje) przedluz(uid, tid, rec);
      return;
    }
    var tresc = migawka(uid, pid), tekst = JSON.stringify(tresc);
    if (ostatni && ostatni.klucz === k && ostatni.tekst === tekst && czytaj(l, k) === ostatni.surowy) {
      przedluz(uid, tid, rec);
      return;
    }
    var v = sejf(), gen = pokolenie, token = v.captureSyncOperationSession();
    var zapisanoISO = new Date().toISOString();
    var szyfr = await v.encryptPayloadForCurrentUser(Object.assign({ capturedAtISO: zapisanoISO }, tresc));
    v.assertSyncOperationSession(token);
    var rec2 = rekord();
    if (gen !== pokolenie || biezaceKonto() !== uid || karta() !== tid || czytaj(s, KLUCZ_PACJENTA) !== pid
      || !rec2 || rec2.userId !== uid || wstrzymanyZapis()) return;
    if (!szyfr || typeof szyfr.iv !== "string" || !szyfr.iv || typeof szyfr.data !== "string" || !szyfr.data) return;
    var koperta = {
      v: 1, userId: uid, sourceTabId: tid, capturedAtISO: zapisanoISO,
      expiresAtISO: new Date(termin(rec2, Date.now())).toISOString(), iv: szyfr.iv, data: szyfr.data,
    };
    var surowy = JSON.stringify(koperta);
    try {
      l.setItem(k, surowy);
      if (l.getItem(k) !== surowy) throw new Error("zapis");
    } catch (e) {
      // Brak miejsca: lepiej żadna koperta niż starsza wersja udająca bieżącą.
      usunWlasna(uid, tid);
      return;
    }
    ostatni = { klucz: k, tekst: tekst, surowy: surowy };
  }

  function zapiszTeraz() {
    if (!nazwy) return Promise.resolve();
    if (zapisTrwa) {
      zapisPonow = true;
      return zapisTrwa;
    }
    zapisTrwa = zapiszRaz().catch(function () { /* koperta zostaje taka, jaka była */ }).then(function () {
      zapisTrwa = null;
      if (zapisPonow) {
        zapisPonow = false;
        return zapiszTeraz();
      }
      return undefined;
    });
    return zapisTrwa;
  }

  function zaplanuj() {
    var teraz = Date.now();
    if (!zwloka) pierwszaZmiana = teraz;
    else w.clearTimeout(zwloka);
    var za = Math.max(0, Math.min(ZWLOKA_MS, pierwszaZmiana + ZWLOKA_MAX_MS - teraz));
    zwloka = w.setTimeout(function () {
      zwloka = null;
      zapiszTeraz();
    }, za);
  }

  function ukryty() {
    try {
      return dok().visibilityState === "hidden";
    } catch (e) {
      return false;
    }
  }

  function poZmianieMagazynu(zdarzenie) {
    if (!zdarzenie || zdarzenie.key == null || !obserwowane[zdarzenie.key]) return;
    if (ukryty()) zapiszTeraz();
    else zaplanuj();
  }

  function poZmianieWidocznosci() {
    if (!ukryty()) return;
    zapiszTeraz();
    w.setTimeout(zapiszTeraz, 300);
  }

  /* ---------- blokada ---------- */

  function poBlokadzie(powod) {
    pokolenie += 1;
    if (zwloka) w.clearTimeout(zwloka);
    zwloka = null;
    var uid = konto;
    usunWlasna(uid, karta());
    // „Wyloguj się” (menu i nagłówek: "manual"; ekran ustawiania hasła: "user") i usunięcie konta kończą wszystkie kopie konta.
    if (uid && (powod === "manual" || powod === "user" || powod === "user-removed" || powod === "user-removed-elsewhere")) usunKopertyKonta(uid);
    // Inna blokada zamyka pytanie; koperta wraca przy następnym zalogowaniu, dopóki nie wygaśnie.
    zamknijOkno();
    przywracanie = false;
    pytanie = null;
    // Kolejna blokada dotyczy już innej sesji: nie może usuwać kopert tego konta.
    konto = null;
  }

  /* ---------- pytanie po zalogowaniu ---------- */

  function widoczny(el) {
    try {
      if (!el || el.hidden) return false;
      if (el.getAttribute && el.getAttribute("aria-hidden") === "true") return false;
      var r = el.getClientRects ? el.getClientRects() : null;
      return !r || r.length > 0;
    } catch (e) {
      return false;
    }
  }

  function inneOkno() {
    var d = dok();
    if (!d) return true;
    try {
      var lista = d.querySelectorAll(".vilda-auth-overlay, [aria-modal=\"true\"], #vilda-terms-gate");
      for (var i = 0; i < lista.length; i += 1) {
        if (okno && (lista[i] === okno || okno.contains(lista[i]))) continue;
        if (widoczny(lista[i])) return true;
      }
    } catch (e) {
      return true;
    }
    return false;
  }

  function gotowe(uid) {
    if (biezaceKonto() !== uid) return false;
    var rec = rekord();
    if (!rec || rec.userId !== uid) return false;
    try {
      var auth = w.VildaAuthUI;
      if (auth && typeof auth.isBootReady === "function" && !auth.isBootReady()) return false;
      var html = dok().documentElement;
      if (html.classList.contains("vilda-auth-locked")) return false;
      var nowe = w.VildaNoweUrzadzenie;
      if (nowe && typeof nowe.czyAktywne === "function" && nowe.czyAktywne()) return false;
    } catch (e) {
      return false;
    }
    if (inneOkno()) return false;
    if (czytaj(sesyjny(), KLUCZ_PACJENTA)) return false;
    return stanFormularzy(null, false).puste;
  }

  function kopertyInnychKart(uid) {
    var tid = karta();
    return koperty(uid).filter(function (x) { return x.koperta.sourceTabId !== tid; });
  }

  // Pytanie czeka na pusty Start bez otwartej karty i bez innego okna. Po CZEKAJ_MAX_MS
  // sprawdza rzadziej, dopóki to samo konto jest zalogowane i ma kopertę z innej karty —
  // np. lekarz otworzył kartę, zanim pytanie zdążyło się pokazać, i zamknął ją później.
  function czekaj(uid, gen) {
    var start = Date.now();
    return new Promise(function (dalej) {
      (function sprawdz() {
        if (gen !== pokolenie || biezaceKonto() !== uid) return dalej(false);
        if (gotowe(uid)) return dalej(true);
        if (Date.now() - start <= CZEKAJ_MAX_MS) return void w.setTimeout(sprawdz, CZEKAJ_MS);
        if (!kopertyInnychKart(uid).length) return dalej(false);
        w.setTimeout(sprawdz, CZEKAJ_RZADKO_MS);
      })();
    });
  }

  function poprawnaTresc(t, uid) {
    return !!(t && t.namespace === PRZESTRZEN && t.version === 1 && t.accountId === uid
      && typeof t.patientId === "string" && t.patientId && t.session && typeof t.session === "object"
      && t.scoped && typeof t.scoped === "object" && t.session[KLUCZ_PACJENTA] === t.patientId
      && (t.storageMode == null || t.storageMode === trybMagazynu()));
  }

  async function intencjaZKoperty(t, uid, zrodlo) {
    var i = t.intent;
    if (!i || typeof i.raw !== "string" || !i.raw) return null;
    try {
      var c = JSON.parse(i.raw);
      var p = await sejf().decryptPayloadForCurrentUser(c.iv, c.data);
      if (!p || p.namespace !== "vilda-ui-intent" || p.version !== 1 || p.purpose !== RODZAJ_INTENCJI
        || p.accountId !== uid || p.tabId !== zrodlo || p.epoch !== i.epoch || p.nonce !== i.reservation
        || !p.value || p.value.patientId !== t.patientId) return null;
      return p.value;
    } catch (e) {
      return null;
    }
  }

  function nazwaPacjenta(rekordPacjenta) {
    var h = rekordPacjenta && rekordPacjenta.header;
    if (!h || typeof h !== "object") return "";
    var imie = typeof h.firstName === "string" ? h.firstName : "";
    var nazwisko = typeof h.lastName === "string" ? h.lastName : "";
    return [imie, nazwisko].filter(Boolean).join(" ") || (typeof h.name === "string" ? h.name : "");
  }

  async function zaproponuj(uid, gen) {
    var lista = kopertyInnychKart(uid);
    if (!lista.length) return;
    var wybrana = lista[0], v = sejf(), token = v.captureSyncOperationSession(), tresc;
    try {
      tresc = await v.decryptPayloadForCurrentUser(wybrana.koperta.iv, wybrana.koperta.data);
    } catch (e) {
      tresc = null;
    }
    v.assertSyncOperationSession(token);
    if (gen !== pokolenie || biezaceKonto() !== uid) return;
    if (!poprawnaTresc(tresc, uid)) {
      usun(lokalny(), wybrana.klucz);
      return zaproponuj(uid, gen);
    }
    var pacjent;
    try {
      pacjent = await v.getPatient(tresc.patientId);
    } catch (e) {
      return;
    }
    v.assertSyncOperationSession(token);
    if (gen !== pokolenie || biezaceKonto() !== uid) return;
    if (!pacjent || pacjent.patientId !== tresc.patientId) {
      // Pacjenta nie ma już w kartotece tego konta: koperta znika bez pytania.
      usun(lokalny(), wybrana.klucz);
      return zaproponuj(uid, gen);
    }
    var wizyta = await intencjaZKoperty(tresc, uid, wybrana.koperta.sourceTabId);
    v.assertSyncOperationSession(token);
    if (gen !== pokolenie || biezaceKonto() !== uid || czytaj(lokalny(), wybrana.klucz) !== wybrana.surowy) return;
    if (!(await czekaj(uid, gen))) return;
    // Czekanie mogło trwać długo: pytanie dotyczy tylko koperty w niezmienionej postaci.
    if (czytaj(lokalny(), wybrana.klucz) !== wybrana.surowy) return zaproponuj(uid, gen);
    pokazOkno({
      uid: uid, gen: gen, wybrana: wybrana, tresc: tresc, wizyta: wizyta,
      nazwa: nazwaPacjenta(pacjent), zapisano: wybrana.zapisano,
    });
  }

  function poOdblokowaniu() {
    var uid = biezaceKonto();
    // Sesja bez kopert (gość, w pamięci karty, tylko w chmurze) też zastępuje poprzednie konto.
    konto = uid;
    if (!uid) return;
    zapiszTeraz();
    if (pytanie || okno) return;
    var gen = pokolenie, biezace = { gen: gen };
    pytanie = biezace;
    czekaj(uid, gen).then(function (ok) {
      return ok ? zaproponuj(uid, gen) : undefined;
    }).catch(function () { /* niedostępny sejf: koperta czeka do następnego logowania */ }).then(function () {
      if (pytanie === biezace) pytanie = null;
    });
  }

  /* ---------- okno ---------- */

  function el(tag, klasa, tekst, atrybuty) {
    var e = dok().createElement(tag);
    if (klasa) e.className = klasa;
    if (tekst != null) e.textContent = tekst;
    Object.keys(atrybuty || {}).forEach(function (k) { e.setAttribute(k, atrybuty[k]); });
    return e;
  }

  function dzien(data) {
    return new Date(data.getFullYear(), data.getMonth(), data.getDate()).getTime();
  }

  function kiedy(ms) {
    var data = new Date(ms), dzis = dzien(new Date()), godzina;
    try {
      godzina = data.toLocaleTimeString("pl-PL", { hour: "2-digit", minute: "2-digit" });
    } catch (e) {
      godzina = String(data.getHours()).padStart(2, "0") + ":" + String(data.getMinutes()).padStart(2, "0");
    }
    if (dzien(data) === dzis) return "dziś, " + godzina;
    if (dzien(data) === dzis - 86400000 || dzis - dzien(data) === 86400000) return "wczoraj, " + godzina;
    return dataSlownie(data) + ", " + godzina;
  }

  function dataSlownie(data) {
    try {
      return data.toLocaleDateString("pl-PL", { day: "numeric", month: "long", year: "numeric" });
    } catch (e) {
      return data.getFullYear() + "-" + String(data.getMonth() + 1).padStart(2, "0") + "-" + String(data.getDate()).padStart(2, "0");
    }
  }

  function opisWizyty(stan) {
    var w2 = stan.wizyta;
    if (!w2) return "";
    var d = stan.tresc.clinicalDateISO;
    var z = d ? " z dnia " + dataSlownie(new Date(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10)))) : "";
    return (w2.mode === "edit" ? "Edycja wizyty" : "Nowa wizyta") + z + ". ";
  }

  function zamknijOkno() {
    var o = okno;
    okno = null;
    if (!o) return;
    try {
      if (o.__vildaKlawisze) dok().removeEventListener("keydown", o.__vildaKlawisze, true);
    } catch (e) {
      /* pomiń */
    }
    try {
      if (o.parentNode) o.parentNode.removeChild(o);
    } catch (e) {
      /* pomiń */
    }
    try {
      if (!dok().querySelector(".vilda-auth-overlay-sheet")) dok().body.classList.remove("vilda-modal-alert-open");
    } catch (e) {
      /* pomiń */
    }
  }

  function pokazOkno(stan) {
    var d = dok();
    if (!d || !d.body || okno || stan.gen !== pokolenie) return;
    try {
      if (d.documentElement.classList.contains("vilda-auth-locked")) return;
    } catch (e) {
      return;
    }
    var nazwa = stan.nazwa || "z kartoteki";
    var tytul = "Przywrócić niezapisane dane pacjenta " + nazwa + "?";
    var tytulId = ID_OKNA + "-tytul", trescId = ID_OKNA + "-tresc";
    var arkusz = el("div", "vilda-auth-sheet vilda-przerwana-praca-arkusz", null, {
      role: "alertdialog", "aria-modal": "true", "aria-labelledby": tytulId, "aria-describedby": trescId,
    });
    arkusz.appendChild(el("h3", "vilda-auth-sheet-title", tytul, { id: tytulId }));
    var tresc = el("p", "vilda-auth-sheet-body", null, { id: trescId });
    tresc.textContent = "Aplikacja zamknęła się, zanim zapisano zmiany. Ostatnia zmiana: " + kiedy(stan.zapisano) + ". "
      + opisWizyty(stan)
      + "„Przywróć” otworzy kartę pacjenta z tymi danymi jako niezapisanymi. „Odrzuć” usunie je z tego urządzenia.";
    arkusz.appendChild(tresc);
    var blad = el("p", "vilda-auth-sheet-body vilda-przerwana-praca-blad", null, { role: "alert" });
    blad.hidden = true;
    arkusz.appendChild(blad);
    var akcje = el("div", "vilda-auth-sheet-actions");
    var przywrocBtn = el("button", "vilda-auth-btn vilda-auth-btn-primary", "Przywróć", { type: "button" });
    var odrzucBtn = el("button", "vilda-auth-btn vilda-auth-btn-ghost", "Odrzuć", { type: "button" });
    // Wygląd przycisków (poza .vilda-auth-root, pod skórką szkła): vilda_auth_ui.css, .vilda-przerwana-praca-arkusz.
    akcje.appendChild(przywrocBtn);
    akcje.appendChild(odrzucBtn);
    arkusz.appendChild(akcje);
    var nakladka = el("div", "vilda-auth-overlay vilda-auth-overlay-sheet", null, { id: ID_OKNA });
    nakladka.appendChild(arkusz);

    function zajety(tak) {
      przywrocBtn.disabled = tak;
      odrzucBtn.disabled = tak;
      if (tak) przywrocBtn.setAttribute("aria-busy", "true");
      else przywrocBtn.removeAttribute("aria-busy");
      przywrocBtn.textContent = tak ? "Przywracanie…" : "Przywróć";
    }
    function pokazBlad() {
      zajety(false);
      blad.textContent = "Nie udało się przywrócić danych. Spróbuj ponownie albo wybierz „Odrzuć”.";
      blad.hidden = false;
      try {
        przywrocBtn.focus();
      } catch (e) {
        /* pomiń */
      }
    }
    przywrocBtn.addEventListener("click", function () {
      if (przywrocBtn.disabled) return;
      blad.hidden = true;
      zajety(true);
      przywroc(stan).then(function (ok) {
        if (!ok && okno === nakladka) pokazBlad();
      }, function () {
        if (okno === nakladka) pokazBlad();
      });
    });
    odrzucBtn.addEventListener("click", function () {
      if (odrzucBtn.disabled) return;
      if (biezaceKonto() === stan.uid) usunKopertyKonta(stan.uid, ostatni && ostatni.klucz);
      zamknijOkno();
    });
    // Tylko odpowiedź zamyka pytanie: Escape i dotknięcie tła nic nie robią, Tab krąży po przyciskach.
    nakladka.__vildaKlawisze = function (e) {
      if (!okno || okno !== nakladka) return;
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
      } else if (e.key === "Tab") {
        var przyciski = [przywrocBtn, odrzucBtn].filter(function (b) { return !b.disabled; });
        if (!przyciski.length) {
          e.preventDefault();
          return;
        }
        var i = przyciski.indexOf(d.activeElement);
        e.preventDefault();
        przyciski[(i + (e.shiftKey ? przyciski.length - 1 : 1)) % przyciski.length].focus();
      }
    };
    d.addEventListener("keydown", nakladka.__vildaKlawisze, true);
    okno = nakladka;
    d.body.appendChild(nakladka);
    try {
      d.body.classList.add("vilda-modal-alert-open");
    } catch (e) {
      /* pomiń */
    }
    try {
      przywrocBtn.focus();
    } catch (e) {
      /* pomiń */
    }
  }

  async function przywroc(stan) {
    var uid = stan.uid, gen = stan.gen, s = sesyjny(), l = lokalny(), v = sejf();
    if (gen !== pokolenie || biezaceKonto() !== uid || !s || !l) return false;
    var rec = rekord();
    if (!rec || rec.userId !== uid || !(rec.expiresAt == null || rec.expiresAt - Date.now() > MIN_SESJA_MS)) return false;
    if (czytaj(s, KLUCZ_PACJENTA) || czytaj(l, stan.wybrana.klucz) !== stan.wybrana.surowy) return false;
    przywracanie = true;
    try {
      var token = v.captureSyncOperationSession();
      var pacjent = await v.getPatient(stan.tresc.patientId);
      v.assertSyncOperationSession(token);
      if (gen !== pokolenie || biezaceKonto() !== uid || !pacjent || czytaj(s, KLUCZ_PACJENTA)) return false;
      if (stan.wizyta && w.VildaUiIntents && typeof w.VildaUiIntents.prepare === "function") {
        try {
          // Zamiar sprzed zamknięcia należał do poprzedniej karty; wznowienie wymaga zamiaru tej karty.
          await w.VildaUiIntents.prepare(RODZAJ_INTENCJI, stan.wizyta, function () {
            return gen === pokolenie && biezaceKonto() === uid;
          });
        } catch (e) {
          /* Bez zamiaru karta wraca jako formularz bez wznowionej wizyty. */
        }
      }
      if (gen !== pokolenie || biezaceKonto() !== uid || czytaj(l, stan.wybrana.klucz) !== stan.wybrana.surowy) return false;
      var tid = karta();
      if (!tid) return false;
      v.assertSyncOperationSession(token);
      if (czytaj(s, KLUCZ_PACJENTA)) return false;
      const adapter = persist();
      const restored = adapter.applyConfirmedInterruptedWork({
        v: 1, userId: uid, tabId: tid, patientId: stan.tresc.patientId, envelopeKey: stan.wybrana.klucz,
        envelopeCapturedAtISO: stan.wybrana.koperta.capturedAtISO, createdAtISO: new Date().toISOString(),
        session: stan.tresc.session, scoped: stan.tresc.scoped,
      });
      if (!restored) return false;
      usunKopertyKonta(uid);
      zamknijOkno();
      if (/\/app\.html$/.test(w.location.pathname) && w.location.hash !== "#/start") {
        w.location.hash = "#/start";
      }
      notifyRestored();
      return true;
    } catch (e) {
      return false;
    } finally {
      przywracanie = false;
    }
  }

  /* ---------- start ---------- */

  function czyAktywne() {
    return !!okno || przywracanie;
  }

  function stanModulu() {
    var uid = konto, l = lokalny();
    var liczba = 0;
    if (nazwy && l && uid) {
      var prefix = nazwy.envelopePrefix + uid + "::";
      liczba = kluczeMagazynu(l).filter(function (k) { return k.indexOf(prefix) === 0; }).length;
    }
    return Object.freeze({
      wlaczony: !!nazwy, pytanie: !!okno, przywracanie: przywracanie, kopertyKonta: liczba,
      wlasnaKoperta: !!(nazwy && uid && karta() && czytaj(l, kluczKoperty(uid, karta())) != null),
    });
  }

  function start() {
    if (osadzony() || !aplikacjaTelefonu()) return;
    var p = persist();
    nazwy = p.DRAFT_KEYS;
    klucze = p.TAB_WORK_KEYS;
    if (!nazwy || !klucze || !nazwy.envelopePrefix || !Array.isArray(klucze.session) || !Array.isArray(klucze.scoped)) {
      nazwy = null;
      return;
    }
    obserwowane = Object.create(null);
    klucze.session.concat(klucze.scoped, ["vilda:openEncounter"]).forEach(function (k) { obserwowane[k] = true; });
    w.addEventListener("storage", poZmianieMagazynu);
    try {
      dok().addEventListener("visibilitychange", poZmianieWidocznosci);
    } catch (e) {
      /* pomiń */
    }
    w.addEventListener("pagehide", function () { zapiszTeraz(); });
    try {
      dok().addEventListener("freeze", function () { zapiszTeraz(); });
    } catch (e) {
      /* pomiń */
    }
    odstep = w.setInterval(function () {
      if (!ukryty()) zapiszTeraz();
    }, ODSTEP_MS);
    function podlacz() {
      var v = sejf();
      if (!v || typeof v.onUnlock !== "function" || typeof v.onLock !== "function") return false;
      v.onUnlock(function () {
        poOdblokowaniu();
      });
      v.onLock(function (powod) {
        poBlokadzie(powod);
      });
      if (typeof v.isUnlocked === "function" && v.isUnlocked()) poOdblokowaniu();
      return true;
    }
    if (!podlacz()) {
      var d = dok();
      var raz = function () {
        if (d) d.removeEventListener("DOMContentLoaded", raz);
        podlacz();
      };
      if (d && d.readyState === "loading") d.addEventListener("DOMContentLoaded", raz);
      else w.setTimeout(podlacz, 0);
    }
  }

  /* The normal tab already has working fields while unlocked. Keep a sealed checkpoint of
   * precisely those fields for the password gate after a full-document navigation. It is
   * scoped to this tab and its existing idle deadline. The independent iOS recovery prompt
   * above still owns its cross-launch envelopes. */
  const coldKey = "vilda-cold-tab-work-v1";
  let coldReady = false, coldRevision = 0, lastContents = null, lastExpires = 0;
  let sealing = null, captureAgain = false;
  let restoreAttempt = null, lastRestored = null, scheduleCapture = null, restoredTab = null;
  // Revisions contain no patient or account material. All same-tab writers share
  // the top document's serial so a slower panel cannot commit after a newer one.
  const orderKey = Symbol.for("vilda.coldTabWorkOrder");
  let recorder = {revision:0};
  try {
    const doc = w.top.document;
    if (!doc[orderKey]) Object.defineProperty(doc, orderKey, {value:recorder});
    recorder = doc[orderKey];
  } catch (_) { /* Only a standalone or same-origin reachable tab shares writers. */ }

  function activeIdentity() {
    const vault = sejf(), p = persist();
    if (!vault || !p || !vault.isUnlocked() || gosc() || vault.isEphemeralMode?.() ||
        p.isEphemeralMode?.() || (p.isMemoryPersistenceActive?.() && !vault.isCloudOnlyMode?.())) return null;
    const user = vault.getCurrentUser();
    return user && user.userId || null;
  }

  function coldStored() {
    try { return JSON.parse(czytaj(sesyjny(), coldKey)); } catch (_) { return null; }
  }

  function forgetCold() {
    coldRevision++; recorder.revision++;
    coldReady = false;
    restoreAttempt = lastRestored = lastContents = restoredTab = null;
    lastExpires = 0;
    usun(sesyjny(), coldKey);
  }

  function captureTabWork(force) {
    if (!coldReady || restoreAttempt || !persist()?.TAB_WORK_KEYS) return;
    if (sealing) { captureAgain = true; return; }
    let uid, vault, snapshot, tabId, expiry, generation, order, token;
    try {
      uid = activeIdentity(); if (!uid) return;
      const s = sesyjny(), hint = JSON.parse(s.getItem(persist().DRAFT_KEYS.sessionRecordKey));
      expiry = hint?.userId === uid ? Math.min(Date.parse(hint.expiresAtISO), Date.now() + MAX_ZYCIE_MS) : 0;
      if (!(expiry > Date.now())) return;
      tabId = karta(); if (!tabId) return;
      snapshot = persist().readColdTabWork();
      const contents = JSON.stringify(snapshot);
      if (force !== true && contents === lastContents && Math.abs(expiry - lastExpires) < 30000) return;
      lastContents = contents; lastExpires = expiry; generation = ++coldRevision; order = ++recorder.revision;
      vault = sejf(); token = vault.captureSyncOperationSession();
      const payload = {namespace:coldKey, version:1, userId:uid, tabId, expires:expiry, mode:trybMagazynu(), ...snapshot};
      const encrypted = vault.encryptPayloadForCurrentUser(payload);
      sealing = encrypted.then(box => {
        vault.assertSyncOperationSession(token);
        if (generation !== coldRevision || order !== recorder.revision || uid !== activeIdentity() || tabId !== karta()) return;
        const row = JSON.stringify({v:1, userId:uid, tabId, expiresAtISO:new Date(expiry).toISOString(),
          iv:box.iv, data:box.data});
        s.setItem(coldKey, row);
        return s.getItem(coldKey) === row;
      }).catch(() => {
        if (generation === coldRevision) lastContents = null;
        return false;
      }).finally(() => {
        sealing = null;
        if (captureAgain) { captureAgain = false; captureTabWork(); }
      });
      return sealing;
    } catch (_) {
      if (generation === coldRevision) lastContents = null;
    }
  }

  // A deliberate full-document handoff must commit its newly prepared ticket
  // and current form before navigation can destroy this document's crypto work.
  async function sealTabBeforeNavigation(isCurrent) {
    if (typeof isCurrent !== "function" || !isCurrent()) return false;
    // Finishing one encryption can start the next queued capture in finally.
    for (let pending = sealing; pending; pending = sealing) {
      await pending;
      if (!isCurrent()) return false;
    }
    if (await captureTabWork(true) !== true) return false;
    for (let pending = sealing; pending; pending = sealing) {
      if (await pending !== true || !isCurrent()) return false;
    }
    return isCurrent();
  }

  // An explicit save can finish before the ordinary form autosave. Only the
  // current writer may materialize that form for this authenticated tab.
  function sealAfterPatientSave(isCurrent) {
    if (!coldReady || restoreAttempt || !activeIdentity() || typeof isCurrent !== "function" ||
        !isCurrent() || !w.vildaSession?.saveNow?.()) return false;
    return sealTabBeforeNavigation(isCurrent);
  }

  function deliverRestoredView(peer, receipt) {
    const doc = peer.document;
    if (receipt.delivered.has(doc)) return true;
    if (!peer.VildaVault?.isUnlocked() || peer.VildaVault.getCurrentUser()?.userId !== receipt.userId) return false;
    const panel = peer.VildaPanelPacjent;
    // A full navigation began with an empty panel. Bind its verified owner
    // before the native form resumes. A panel belonging to a different patient
    // retains its own write guard.
    if (receipt.patient && panel) {
      if (panel.nieaktualny?.() || (panel.wlasciciel?.() && panel.wlasciciel() !== receipt.patient)) return false;
      if (typeof panel.wczytanie === "function" && panel.wlasciciel?.() === null) panel.wczytanie();
    }
    receipt.delivered.add(doc);
    doc.dispatchEvent(new peer.CustomEvent("vilda:tab-work-restored", {detail:{userId:receipt.userId}}));
    return true;
  }

  // The shell can finish restoring before its active frame has loaded login.
  // Give the real frame one notification when it joins this live session.
  function replayForPanel(peer) {
    try {
      const receipt = restoredTab, el = peer?.frameElement;
      // The panel can read its identity while native unlock is still arming
      // the session fence. Only the final notification can authorize its form.
      if (w.top !== w || !receipt || !peer?.VildaAuthUI?.isBootReady?.() || !peer.VildaVault?.isUnlockSettled?.() ||
          !el || !el.isConnected || el.hidden || el.getAttribute("aria-hidden") === "true" ||
          el.ownerDocument !== dok() || el.contentWindow !== peer || Date.now() >= receipt.until ||
          activeIdentity() !== receipt.userId || karta() !== receipt.tabId ||
          czytaj(sesyjny(), KLUCZ_PACJENTA) !== receipt.patient) return false;
      sejf().assertSyncOperationSession(receipt.token);
      return deliverRestoredView(peer,receipt);
    } catch (_) { return false; }
  }

  // The form's normal startup can consume the authenticated draft before the
  // explicit post-login callback runs. Identify only that same restored visit.
  function matchesRestoredMainSession(doc, record) {
    try {
      const receipt = restoredTab, peer = doc?.defaultView;
      if (!receipt || !receipt.delivered.has(doc) || peer?.document !== doc ||
          !receipt.visitId || !receipt.timestampISO || record?.version !== 1 ||
          record.visit?.visitId !== receipt.visitId || record.timestampISO !== receipt.timestampISO ||
          Date.now() >= receipt.until || activeIdentity() !== receipt.userId || karta() !== receipt.tabId ||
          !peer.VildaVault?.isUnlockSettled?.() || peer.VildaVault.getCurrentUser()?.userId !== receipt.userId ||
          czytaj(sesyjny(), KLUCZ_PACJENTA) !== receipt.patient) return false;
      if (peer !== w) {
        const frame = peer.frameElement;
        if (!frame?.isConnected || frame.hidden || frame.getAttribute("aria-hidden") === "true" ||
            frame.ownerDocument !== dok() || frame.contentWindow !== peer) return false;
      }
      sejf().assertSyncOperationSession(receipt.token);
      return true;
    } catch (_) { return false; }
  }

  function notifyRestored(session) {
    const uid = activeIdentity();
    if (!uid) return;
    const savedForm = session?.[persist()?.KEYS?.MAIN_SESSION];
    let main;
    if (typeof savedForm === "string") {
      try { main = JSON.parse(savedForm); } catch (_) { /* No valid clinical form in this copy. */ }
    }
    const receipt = {userId:uid,tabId:karta(),patient:czytaj(sesyjny(),KLUCZ_PACJENTA),
      visitId:main?.visit?.visitId,timestampISO:main?.timestampISO,
      token:sejf().captureSyncOperationSession(),until:Date.now()+120000,delivered:new WeakSet()};
    restoredTab = receipt;
    deliverRestoredView(w,receipt);
    for (const peer of okna()) if (peer !== w) replayForPanel(peer);
  }

  async function openColdSnapshot(uid, tabId, raw) {
    const s = sesyjny(), envelope = coldStored(), vault = sejf(), token = vault.captureSyncOperationSession();
    const valid = () => uid === activeIdentity() && karta() === tabId && s.getItem(coldKey) === raw;
    let invalid = false;
    try {
      if (!envelope || envelope.v !== 1 || envelope.userId !== uid || envelope.tabId !== tabId ||
          !(Date.parse(envelope.expiresAtISO) > Date.now())) { invalid = true; return false; }
      const data = await vault.decryptPayloadForCurrentUser(envelope.iv, envelope.data);
      vault.assertSyncOperationSession(token);
      if (!valid()) return false;
      if (data?.namespace !== coldKey || data.version !== 1 || data.userId !== uid ||
          data.tabId !== tabId || data.mode !== trybMagazynu() || !(data.expires > Date.now()) ||
          data.expires !== Date.parse(envelope.expiresAtISO) || !data.session || !data.scoped) { invalid = true; return false; }
      const pid = data.session[KLUCZ_PACJENTA];
      if (pid && (await vault.getPatient(pid))?.patientId !== pid) { invalid = true; return false; }
      vault.assertSyncOperationSession(token);
      if (!valid()) return false;
      const p = persist(), keys = p.TAB_WORK_KEYS, fields = p.COLD_WORK_KEYS, scoped = p.getStorage("patient-scoped");
      const changes = [];
      function collect(storage, names, source) {
        for (const key of names) {
          const value = source[key] ?? null;
          if (value !== null && typeof value !== "string") throw Error("snapshot");
          const previous = storage.getItem(key);
          if (value !== previous) changes.push({ storage, key, value, previous });
        }
      }
      function write(storage, key, value) {
        if (value === null) storage.removeItem(key); else storage.setItem(key, value);
      }
      let applied = 0;
      try {
        collect(s, fields.markers, data.session);
        collect(p.getStorage("session"), fields.forms, data.session);
        collect(scoped, keys.scoped, data.scoped);
        for (const {storage,key,value} of changes) {
          write(storage, key, value);
          applied++;
        }
      } catch (_) {
        // Web Storage writes are individually atomic; a later key can still
        // fail. Restore exactly the values changed by this attempt.
        while (applied > 0) {
          const {storage,key,previous} = changes[--applied];
          try { write(storage, key, previous); } catch (_) { /* Storage access was revoked. */ }
        }
        return null;
      }
      lastRestored = token;
      notifyRestored(data.session);
      return true;
    } catch (_) { return false; }
    finally { if (invalid && valid()) usun(s, coldKey); }
  }

  // Read-only, for the sign-in reset: this tab holds a sealed checkpoint of this
  // account's work that restoreTabAfterUnlock will open. Nothing is decrypted or consumed.
  // Like that restore, only the unlocked account's sealed-work session continues it:
  // a one-time session or a guest does not.
  function continuesTabWork(userId) {
    const envelope = coldStored();
    return !!userId && activeIdentity() === userId && envelope?.v === 1 && envelope.userId === userId &&
      envelope.tabId === karta() && Date.parse(envelope.expiresAtISO) > Date.now();
  }

  function restoreTabAfterUnlock() {
    if (restoreAttempt) return restoreAttempt;
    const uid = activeIdentity(), tabId = karta(), s = sesyjny();
    if (!uid || !tabId || !s) { forgetCold(); return Promise.resolve(false); }
    if (lastRestored) {
      try { sejf().assertSyncOperationSession(lastRestored); return Promise.resolve(true); }
      catch (_) { lastRestored = null; }
    }
    const legacy = persist()?.awaitLegacyTabSeal?.();
    if (legacy) {
      const token = sejf().captureSyncOperationSession();
      return legacy.then(() => {
        try { sejf().assertSyncOperationSession(token); } catch (_) { return false; }
        return restoreTabAfterUnlock();
      });
    }
    const raw = s.getItem(coldKey);
    if (!raw || coldReady) { coldReady = true; return Promise.resolve(false); }
    const attempt = openColdSnapshot(uid, tabId, raw).catch(() => null).then(result => {
      if (restoreAttempt === attempt) {
        restoreAttempt = null;
        // A storage failure leaves the sealed checkpoint available for retry.
        // A normal invalid/expired checkpoint can be replaced by current work.
        coldReady = result !== null && activeIdentity() === uid;
      }
      return result === true;
    });
    restoreAttempt = attempt;
    return attempt;
  }

  function startCold() {
    const p = persist(), s = sesyjny();
    if (!p?.TAB_WORK_KEYS || !p.DRAFT_KEYS || !p.COLD_WORK_KEYS || !s) return;
    const old = coldStored();
    if (s.getItem(coldKey) && (!old || !(Date.parse(old.expiresAtISO) > Date.now()) || old.tabId !== karta())) forgetCold();
    const vault = sejf();
    if (!vault?.onLock || !vault.onUnlock) return;
    vault.onLock(forgetCold);
    vault.onUnlock(function() {
      lastRestored = null;
      if (!s.getItem(coldKey)) coldReady = true;
    });
    coldReady = !!activeIdentity() && !s.getItem(coldKey);
    let queued = false;
    const captureSoon = () => {
      if (queued || !coldReady) return;
      queued = true;
      Promise.resolve().then(() => { queued = false; captureTabWork(); });
    };
    const d = dok();
    d?.addEventListener?.("change", event => {
      if (!event.isTrusted || !event.target?.matches?.("#dobInput, #weight, #height") ||
          !d.getElementById("advMeasurements") || !coldReady || restoreAttempt || !activeIdentity()) return;
      // A full form normally debounces its local draft. Materialize a committed
      // measurement before this tab seals it, even if F5 follows immediately.
      w.vildaSession?.saveNow?.();
    });
    for (const name of ["input", "change", "focusout", "click", "vilda:patient-loaded", "vilda:home-encounter-changed",
      "vilda:main-session-restored", "vilda:session-changed"]) d?.addEventListener?.(name, captureSoon);
    scheduleCapture = captureSoon;
    // A cleared form has nothing to resume. Drop the previous sealed copy at once, so a navigation that follows
    // the clear (DocPro „Zamknij pacjenta” → Start) cannot bring the cleared patient back after sign-in; then seal
    // the current state again. A copy still waiting for its restore after sign-in (coldReady false) is untouched.
    const forgetAfterClear = () => {
      if (!coldReady || restoreAttempt || !activeIdentity()) return;
      coldRevision++; recorder.revision++; lastContents = null;
      usun(sesyjny(), coldKey);
      captureSoon();
    };
    w.addEventListener?.("vilda:user-state-cleared", forgetAfterClear);
    if (d && d !== w) d.addEventListener?.("vilda:user-state-cleared", forgetAfterClear);
    w.addEventListener?.("storage", event => {
      if (event.key && event.key !== coldKey && (p.TAB_WORK_KEYS.session.includes(event.key) ||
          p.TAB_WORK_KEYS.scoped.includes(event.key) || p.COLD_WORK_KEYS.markers.includes(event.key) || p.COLD_WORK_KEYS.forms.includes(event.key))) captureSoon();
    });
    d?.addEventListener?.("visibilitychange", captureSoon);
    w.addEventListener?.("beforeunload", captureTabWork);
    w.addEventListener?.("pagehide", () => {
      coldReady = false; coldRevision++; lastContents = lastRestored = restoreAttempt = restoredTab = null;
    });
  }

  w.VildaPrzerwanaPraca = Object.freeze({
    restoreTabAfterUnlock: restoreTabAfterUnlock,
    continuesTabWork,
    replayForPanel: replayForPanel,
    matchesRestoredMainSession,
    tabWorkWritten: () => scheduleCapture?.(),
    sealTabBeforeNavigation,
    sealAfterPatientSave,
    __vildaPrzerwanaPraca: true,
    wersja: WERSJA,
    czyAktywne: czyAktywne,
    stan: stanModulu,
    zapiszTeraz: function () {
      return zapiszTeraz().then(function () { return stanModulu(); });
    },
  });

  startCold();
  start();
})(typeof window !== "undefined" ? window : null);
