import { expect, test } from '../support/test-czas.mjs';
import { createFictionalAccount, useSavedFixturePlan } from '../support/centile-live-fixture.mjs';

// P-GH-EDYCJA-ODCISK, test kontrolny w powłoce app.html: edycja punktu terapii GH otwarta w DocPro u pacjenta bez
// sejfu (pusty znacznik pacjenta sesji karty) przeżywa przejścia Start ↔ DocPro i zapisuje punkt w miejscu. Przy pustym
// znaczniku edycja trwa tylko, gdy edytowany punkt na liście jest taki sam jak przy otwarciu — ten test pilnuje, żeby
// przejścia paneli (mostek na Start, odtworzenie sesji w DocPro) nie zmieniały punktu i nie kończyły edycji.
// Dane wyłącznie FIKCYJNE; własne konto sejfu w efemerycznym profilu.
// 5a (E5 3–4): monitor GH w DocPro jest tylko do odczytu; test sprawdza logikę dodania i edycji punktu w monitorze
// (droga cofnięcia do etapu 5b), więc biegnie w trybie edycji DocPro.
test.use({ serviceWorkers: 'block', ghDocProTrybEdycji: true });

const PO_PRZEJSCIU_MS = 2600; // panel docelowy odtwarza wspólny stan i sesję główną po przełączeniu
const NIE_ZAPISANO = 'Nie zapisano zmian: edytowany punkt nie należy do bieżącej listy punktów. Otwórz edycję ponownie.';

async function ramka(page, tytul) {
  await page.waitForFunction((n) => {
    const f = [...document.querySelectorAll('iframe.app-pane')].find((x) => x.title === n);
    return Boolean(f && f.contentWindow && f.contentWindow.VildaPersistence);
  }, tytul, { timeout: 30000 });
  const uchwyt = await page.$(`iframe.app-pane[title="${tytul}"]`);
  return uchwyt.contentFrame();
}

const TYTULY = { start: 'Start', docpro: 'DocPro' };
async function przejdz(page, cel) {
  await page.evaluate((p) => window.VildaShell.navigate(p), cel);
  const fr = await ramka(page, TYTULY[cel]);
  await expect(page.locator(`iframe.app-pane[title="${TYTULY[cel]}"]`)).toBeVisible();
  // Od P-PRO-HISTORY (#1362) DocPro odtwarza sesję dopiero przy potwierdzonym planie w swoim dokumencie. Nowy dokument
  // DocPro (pierwsze wejście) dostaje fikcyjny plan konta przed czekaniem na odtworzenie; powłoka trzyma go potem w pamięci.
  if (cel === 'docpro') {
    await fr.waitForFunction(() => window.VildaAuthUI?.isBootReady() && Boolean(window.VildaGrowthMode));
    if (!await fr.evaluate(() => window.VildaGrowthMode.pro())) await useSavedFixturePlan(fr);
  }
  await fr.waitForFunction(() => window.VildaAuthUI?.isBootReady() && window.VildaVault?.isUnlocked()
    && window.VildaDataImportExport?.getInitialMainSessionRestoreState()?.ready
    && !window.VildaDataImportExport.isMainSessionRestorePending());
  await page.waitForTimeout(PO_PRZEJSCIU_MS);
  return fr;
}

const wpisz = (fr, pola) => fr.evaluate((p) => {
  Object.keys(p).forEach((id) => {
    const el = document.getElementById(id);
    if (!el) throw new Error('brak pola ' + id);
    el.value = p[id];
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  });
}, pola);

async function otworzPowloke(page) {
  // Plan PRO dotyczy konta lekarza. Szkic wizyty nadal nie ma przypisanej karty pacjenta.
  const start = await createFictionalAccount(page, { shell: true, waitForAccountReadyBeforeReload: true });
  await useSavedFixturePlan(page, start);
  await start.waitForFunction(() => window.VildaAuthUI?.isBootReady() && window.VildaVault?.isUnlocked()
    && window.VildaDataImportExport?.getInitialMainSessionRestoreState()?.ready
    && !window.VildaDataImportExport.isMainSessionRestorePending()
    && typeof window.applyLoadedData === 'function' && !document.documentElement.classList.contains('vilda-auth-locked'));
  await wpisz(start, { name: 'Fikcyjna Ewa', age: '13', ageMonths: '0', sex: 'F', height: '146.2', weight: '44' });
  await start.waitForFunction(() => {
    const draft = window.VildaPersistence.readMainSession();
    return draft?.visit?.patientId === null && draft.visit.visitId
      && draft.user?.height === 146.2 && draft.user.weight === 44;
  });
  return start;
}

// Karta GH/IGF-1 z monitorem siedzi na DocPro w ukrytej sekcji modułów — do klikania jak lekarz przenosimy ją na wierzch.
const kartaNaWierzch = (docpro) => docpro.evaluate(() => {
  window.vildaGhIgfPersistApi.ensureMounted();
  const k = document.getElementById('ghIgfTherapyCard');
  if (!k.parentNode || k.parentNode.id !== 'e2e-pudlo') {
    const pudlo = document.createElement('div');
    pudlo.id = 'e2e-pudlo';
    pudlo.style.cssText = 'position:relative;z-index:99999;background:#fff;padding:8px';
    document.body.prepend(pudlo);
    pudlo.appendChild(k);
  }
  k.style.display = 'block';
  window.ghActivateTab('mon');
});

const stan = (fr) => fr.evaluate(() => ({
  pacjent: window.sessionStorage.getItem('vildaCurrentPatientId'),
  edycja: window.vildaGhTherapyMonitorPersistApi.captureState(),
  modul: window.VildaPersistence.readModuleJSON('GH_THERAPY_POINTS', null),
}));

test('pacjent bez sejfu: edycja punktu GH w DocPro przeżywa przejścia Start ↔ DocPro i zapisuje punkt w miejscu', async ({ page }) => {
  test.setTimeout(180_000);
  const bledy = [];
  page.on('pageerror', (e) => bledy.push(String(e && e.message)));
  await otworzPowloke(page);
  let docpro = await przejdz(page, 'docpro');
  await docpro.waitForFunction(() => typeof window.ghAddTherapyPoint === 'function' && Boolean(window.vildaGhIgfPersistApi), null, { timeout: 30000 });
  await expect(docpro.locator('#proGateBanner')).toBeHidden();
  // Lekarz zmienia punkty GH dopiero, gdy DocPro skończy odtwarzać sesję: do tej chwili blokada wizyty
  // (vilda_docpro_visit_guard.js) wyłącza przyciski GH. Test przenosi kartę poza obszar blokady i dodaje punkt z kodu,
  // więc na tę chwilę czeka sam (decyzja właściciela GT 2, 2026-12-14; blokadę pilnuje
  // tests/e2e/docpro-blokada-przed-odtworzeniem.spec.mjs).
  await docpro.waitForFunction(() => !window.VildaDataImportExport.isMainSessionRestorePending()
    && window.VildaDocproVisitGuard && !window.VildaDocproVisitGuard.isReadOnly(), null, { timeout: 30000 });
  await kartaNaWierzch(docpro);
  await wpisz(docpro, { therProg: 'SNP', therDrug: 'Omnitrope 10 mg' });
  await docpro.evaluate(() => window.ghAddTherapyPoint('start'));
  await expect.poll(() => docpro.evaluate(() => (window.ghTherapyPoints || []).length)).toBe(1);
  const punkt = await docpro.evaluate(() => window.ghTherapyPoints[0]);

  // Edycja punktu: nowa masa w formularzu edycji.
  await docpro.click(`.edit-gh-pt-btn[data-id="${punkt.id}"]`);
  await docpro.evaluate(() => {
    const o = document.getElementById('ghEditOverlay');
    const b = o && Array.from(o.querySelectorAll('button')).find((x) => x.textContent === 'Rozumiem');
    if (b) b.click();
  });
  await docpro.fill('#ghEditWeight', '44.6');
  const przed = await stan(docpro);
  expect(przed.pacjent).toBeNull();
  expect(przed.edycja).toMatchObject({ currentEditingId: String(punkt.id) });

  // Przejścia Start ↔ DocPro: edycja trwa, punkt na liście bez zmian.
  await przejdz(page, 'start');
  docpro = await przejdz(page, 'docpro');
  await przejdz(page, 'start');
  docpro = await przejdz(page, 'docpro');
  const po = await stan(docpro);
  expect(po.edycja).toMatchObject({ currentEditingId: String(punkt.id), fields: { weight: '44.6' } });
  expect(po.modul).toEqual([punkt]);

  // Zapis edycji: ten sam id i pozycja, nowa masa, bez komunikatu odmowy.
  await kartaNaWierzch(docpro);
  await docpro.click('#btnGhStart');
  await expect.poll(() => docpro.evaluate(() => window.vildaGhTherapyMonitorPersistApi.captureState())).toBeNull();
  const lista = await docpro.evaluate(() => window.VildaPersistence.readModuleJSON('GH_THERAPY_POINTS', null));
  expect(lista.map((p) => p.id)).toEqual([punkt.id]);
  expect(lista[0]).toMatchObject({ weight: 44.6, type: 'start', drug: 'Omnitrope 10 mg' });
  expect(await docpro.evaluate(() => {
    const o = document.getElementById('ghInfoOverlay');
    return o ? o.textContent : '';
  })).not.toContain(NIE_ZAPISANO);
  expect(bledy, `pageerror:\n${bledy.join('\n')}`).toEqual([]);
});
