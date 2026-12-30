import { webcrypto } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { utworzAtrapeWorkera } from '../support/atrapa-workera-sync.mjs';
import { podlaczAtrapeDoKontekstu } from '../support/atrapa-workera-route.mjs';
import { createFictionalAccount, readyForPatient, shellFrame } from '../support/centile-live-fixture.mjs';
import { signIn } from '../support/bezczynnosc-karta.mjs';
import { clickSignOut, expectSignedOut, openSavedVisit, signOutQuestion } from '../support/wylogowanie.mjs';

// P-WYSLANIE-POTWIERDZONE (docs/clinical/ALGORITHMS.md): „Komputer w pracy” pamięta zapis do potwierdzenia przez
// serwer, w każdym panelu osobno. Serwer to atrapa bez szybkich zdarzeń. Wyłącznie fikcyjne konto i pacjenci.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce', actionTimeout: 20_000 });
test.setTimeout(150_000);
const WAITING = 'Dane czekają na wysłanie do chmury', ACK = 'Fikcyjna notatka', PASSWORD = 'E2e#SiatkaNowyPomiar!2026';

// Plan potwierdza prawdziwy vilda_pro_access.js: atrapa serwera podpisuje go kluczem utworzonym w teście, a przeglądarka
// dostaje ten sam moduł z publiczną częścią tego klucza. Panele i drugi komputer nie dostają planu żadną inną drogą.
async function signedPlans() {
  const keys = await webcrypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const publicKey = Buffer.from(await webcrypto.subtle.exportKey('raw', keys.publicKey)).toString('base64url');
  const source = await readFile(new URL('../../vilda_pro_access.js', import.meta.url), 'utf8');
  const body = source.replace(/const PUBLIC_KEY='[^']+'/, () => `const PUBLIC_KEY='${publicKey}'`);
  expect(body).not.toBe(source);
  return {
    join: target => target.route(/\/vilda_pro_access\.js/, route => route.fulfill({ body, contentType: 'text/javascript; charset=utf-8' })),
    async answer(slotId, pro) {
      if (!pro) return { plan: 'free' };
      const text = Buffer.from(JSON.stringify({ slotId, plan: 'pro', exp: Math.floor(Date.now() / 1000) + 86_400 })).toString('base64url');
      const signature = await webcrypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, keys.privateKey, Buffer.from(text));
      return { plan: 'pro', token: text + '.' + Buffer.from(signature).toString('base64url') };
    },
  };
}
// Serwer i łącze. `join` podłącza do niego także drugą przeglądarkę.
async function server(context, info) {
  const worker = utworzAtrapeWorkera({ tryb: 'v37a', eventsEnabled: false, originy: [new URL(info.project.use.baseURL).origin], zegar: () => Date.now(), nieznanaTrasa: 'odpowiedz' });
  const net = { online: true, pro: true }, plans = await signedPlans();
  net.join = async target => { await plans.join(target); await podlaczAtrapeDoKontekstu(target, { obsluz: async request => {
    await new Promise(done => { setTimeout(done, 150); }); // zwykłe opóźnienie łącza
    if (!net.online) throw new Error('offline');
    const answer = await worker.obsluz(request), slot = request.metoda === 'GET' && /\/slots\/([^/]+)\/entitlement$/.exec(new URL(request.url).pathname);
    return slot ? { ...answer, status: 200, naglowki: { ...answer.naglowki, 'content-type': 'application/json' }, cialo: JSON.stringify(await plans.answer(slot[1], net.pro)) } : answer;
  } }); };
  await net.join(context);
  return net;
}
async function workComputer(page, context, info) {
  const net = await server(context, info);
  let frame = await createFictionalAccount(page, { shell: true, pro: true });
  await frame.evaluate(async () => {
    localStorage.setItem('vilda-sync-enabled-v1', 'true');
    await window.VildaVault.setStorageMode(window.VildaVault.getCurrentUser().userId, 'cloud-only');
  });
  await clickSignOut(page); await expectSignedOut(page); await signIn(page);
  frame = await shellFrame(page); await readyForPatient(frame);
  expect(await frame.evaluate(() => window.VildaVault.isCloudOnlyMode())).toBe(true);
  const { id } = await openSavedVisit(frame);
  const second = await frame.evaluate(() => window.VildaVault.savePatient({ name: 'Zmyslona Ola',
    user: { lastName: 'Zmyslona', firstName: 'Ola', sex: 'F', age: 9, height: 130, weight: 26 } }, { dedup: false }).then(result => result.patientId));
  // Oba dokumenty mają te same, potwierdzone przez serwer dane.
  await expect.poll(() => frame.evaluate(() => window.VildaSync.syncPush().then(result => result.action, () => null)), { timeout: 20_000 }).toBe('uploaded');
  return { frame, id, second, net };
}
// Plan się skończył: po następnym logowaniu serwer i ta przeglądarka znają już tylko konto bez PRO.
async function endPlan(page, net) {
  net.pro = false; await page.addInitScript(() => { window.__e2ePlanPowloki = 'free'; });
  await clickSignOut(page); await expectSignedOut(page);
  await page.evaluate(() => Object.keys(localStorage).filter(key => /^vilda-pro-(token|ui-hint|plan)-v1/.test(key)).forEach(key => localStorage.removeItem(key)));
  net.ended = true; await page.reload(); await signIn(page);
  await readyForPatient(await shellFrame(page));
}
// Dane z serwera po ponownym zalogowaniu: masy i liczba notatek.
async function cloud(page) {
  await signIn(page);
  const frame = await shellFrame(page); await readyForPatient(frame);
  // Test robi w kilkanaście sekund to, co lekarz w kilka minut, więc może wyczerpać limit zapytań serwera na minutę (429).
  // Ten kontrolny odczyt czeka wtedy na następną minutę; to, co jest na serwerze, się od tego nie zmienia.
  const limited = await frame.evaluate(() => window.VildaSync.syncPull().then(() => false, error => { if (/\(429\)/.test(error.message)) return true; throw error; }));
  if (limited) await new Promise(done => { setTimeout(done, 61_000 - Date.now() % 60_000); });
  return frame.evaluate(async () => {
    await window.VildaSync.syncPull();
    const people = await window.VildaVault.listPatients(), result = {};
    for (const { patientId } of people) result[patientId] = [(await window.VildaVault.getPatient(patientId)).snapshots[0].payload.user.weight,
      (await window.VildaVault.listPatientNotesForPatient(patientId)).length];
    return result;
  });
}
const signOutNow = page => page.evaluate(() => [...document.querySelectorAll('button.chrome-menu-logout')].find(node => node.getClientRects().length).click());
async function correctWeight(page, frame) {
  await frame.locator('#weight').click({ clickCount: 3 });
  await page.keyboard.type('31.5'); await page.keyboard.press('Tab');
  await expect.poll(() => frame.evaluate(() => window.VildaSaveStatusIndicator.getCurrentDecision().state)).toBe('dirty');
  await page.locator('#saveDataBtnSidebar:visible, .chrome-menu-save:visible').first().click();
  await expect.poll(() => frame.evaluate(() => { const now = window.VildaSaveStatusIndicator.getCurrentDecision(); return now.ready && now.state; }), { timeout: 20_000 }).toBe('saved');
  await expect.poll(() => page.evaluate(() => window.VildaShell.isMenuSaving())).toBe(false);
}
async function openTool(page, route, title, pro = true) {
  await page.evaluate(to => window.VildaShell.navigate(to), route);
  const tool = await shellFrame(page, title);
  await tool.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaAuthUI?.isBootReady() && window.VildaProAccess);
  if (pro) await tool.waitForFunction(() => window.VildaProAccess.hasAccess());
  return tool;
}
const saveNote = (frame, patientId) => frame.evaluate(({ patientId, text }) => window.VildaVault.savePatientNote({ patientId, category: 'other', title: text, text }).then(() => true), { patientId, text: ACK });

test('korekta wizyty zakończona chwilę przed wylogowaniem dociera do serwera', async ({ page, context }, info) => {
  const { frame, id } = await workComputer(page, context, info);
  await correctWeight(page, frame);
  await signOutNow(page);
  await expect(signOutQuestion(page)).toHaveAccessibleName(WAITING);
  await expectSignedOut(page);
  expect(await page.evaluate(() => Object.keys(sessionStorage).filter(key => key.startsWith('vilda-session-unsent')))).toEqual([]);
  expect((await cloud(page))[id]).toEqual([31.5, 0]);
});

test('usunięcie pacjenta w Karcie i zapis w „Jednostkach lab.” wysyłają dwa różne dokumenty', async ({ page, context }, info) => {
  const { frame, id, second } = await workComputer(page, context, info);
  const lab = await openTool(page, 'lab', 'Jednostki laboratoryjne');
  await frame.evaluate(patientId => window.VildaVault.removePatient(patientId), second);
  expect(await saveNote(lab, id)).toBe(true);
  await signOutNow(page);
  await expectSignedOut(page);
  expect(await cloud(page)).toEqual({ [id]: [29.5, 1] });
});

test('zapis w „Jednostkach lab.” dociera do serwera i do Gabinetu także bez wylogowania', async ({ page, context }, info) => {
  const { frame, id } = await workComputer(page, context, info);
  const lab = await openTool(page, 'lab', 'Jednostki laboratoryjne');
  expect(await saveNote(lab, id)).toBe(true);
  await expect.poll(() => frame.evaluate(async patientId => { await window.VildaSync.syncPull(); return (await window.VildaVault.listPatientNotesForPatient(patientId)).length; }, id).catch(() => null), { timeout: 30_000 }).toBe(1);
});

// Listy oczekujących i ich terminy na serwerze, odczytane po ponownym zalogowaniu.
const LISTA = 'Fikcyjna procedura';
async function cloudLists(page) {
  await signIn(page);
  const frame = await shellFrame(page); await readyForPatient(frame);
  return frame.evaluate(async () => {
    await window.VildaSync.syncPull();
    const [lists, dates] = await Promise.all([window.VildaVault.getWaitlistLists(), window.VildaVault.getWaitlistSchedules()]);
    return [Object.values(lists).map(list => list.label), Object.values(dates).map(date => `${date.dateISO} ${date.time}`)];
  });
}
async function openLists(page) {
  await page.evaluate(() => localStorage.setItem('vilda-terminarz-view-v1', 'waitlist'));
  return openTool(page, 'terminarz', 'Terminarz');
}

test('Terminarz: nowa lista oczekujących z terminem dociera do serwera przed wylogowaniem', async ({ page, context }, info) => {
  await workComputer(page, context, info);
  const calendar = await openLists(page);
  await calendar.locator('#tzWlNewList').click();
  await calendar.locator('#tzNlName').fill(LISTA);
  await calendar.locator('#tzNlDate').fill('2027-04-12'); await calendar.locator('#tzNlTime').fill('10:30');
  await calendar.getByRole('button', { name: 'Utwórz', exact: true }).click();
  await expect(calendar.locator('#tzNewListOverlay')).toHaveCount(0);
  await signOutNow(page);
  await expect(signOutQuestion(page)).toHaveAccessibleName(WAITING);
  await expectSignedOut(page);
  expect(await cloudLists(page)).toEqual([[LISTA], ['2027-04-12 10:30']]);
});

test('Terminarz: usunięta lista oczekujących znika z serwera przed wylogowaniem', async ({ page, context }, info) => {
  page.on('dialog', dialog => dialog.accept().catch(() => {}));
  const { frame } = await workComputer(page, context, info);
  await frame.evaluate(async label => {
    await window.VildaVault.addWaitlistList(label, { schedule: { dateISO: '2027-04-12', time: '10:30' } });
    await window.VildaSync.syncPush();
  }, LISTA);
  const calendar = await openLists(page);
  await calendar.locator('[data-wl-dellist]').click();
  await expect(calendar.locator('[data-wl-dellist]')).toHaveCount(0);
  await signOutNow(page); await expectSignedOut(page);
  expect(await cloudLists(page)).toEqual([[], []]);
});

test('bez internetu: okno nie blokuje wylogowania, odświeżenie nie gubi zapisu, a po powrocie sieci wychodzi sam', async ({ page, context }, info) => {
  const { frame, id, net } = await workComputer(page, context, info);
  net.online = false;
  await correctWeight(page, frame);
  await signOutNow(page);
  const question = signOutQuestion(page);
  await expect(question.getByRole('button', { name: 'Wyślij ponownie i wyloguj się' })).toBeEnabled({ timeout: 25_000 });
  await question.getByRole('button', { name: 'Wróć', exact: true }).click();
  await page.reload();
  const after = await shellFrame(page); await readyForPatient(after);
  net.online = true;
  await expect.poll(() => page.evaluate(() => window.VildaSession.getUnsentWindows().length), { timeout: 60_000 }).toBe(0);
  await signOutNow(page);
  await expectSignedOut(page);
  expect((await cloud(page))[id]).toEqual([31.5, 0]);
  // Wybór „mimo to” zawsze kończy sesję i niczego po niej nie zostawia.
  const pane = await shellFrame(page); net.online = false;
  expect(await saveNote(pane, id)).toBe(true);
  await signOutNow(page);
  await question.getByRole('button', { name: 'Wyloguj się mimo to' }).click({ timeout: 25_000 });
  await expectSignedOut(page);
  expect(await page.evaluate(() => Object.keys(sessionStorage).filter(key => key.startsWith('vilda-session-unsent')))).toEqual([]);
});

// Próba zamknięcia karty: true, gdy przeglądarka pyta „Opuścić stronę?”. Odpowiedź „Zostań” zostawia stronę otwartą.
async function asksBeforeClose(page) {
  const dialog = page.waitForEvent('dialog', { timeout: 3000 }).then(async shown => { const type = shown.type(); await shown.dismiss(); return type; }, () => null);
  await page.evaluate(() => { setTimeout(() => location.reload(), 0); });
  return await dialog === 'beforeunload';
}

test('przeglądarka ostrzega przed zamknięciem lub odświeżeniem tylko wtedy, gdy zapis czeka na wysłanie', async ({ page, context }, info) => {
  const { id, net } = await workComputer(page, context, info);
  const lab = await openTool(page, 'lab', 'Jednostki laboratoryjne');
  await lab.locator('body').click({ position: { x: 5, y: 5 } }); // przeglądarka pyta tylko na stronie, której ktoś dotknął
  net.online = false;
  expect(await saveNote(lab, id)).toBe(true);
  expect(await asksBeforeClose(page)).toBe(true);
  expect(await lab.evaluate(() => window.VildaVault.isUnlocked())).toBe(true);
  net.online = true;
  await expect.poll(() => page.evaluate(() => window.VildaSession.getUnsentWindows().length), { timeout: 90_000 }).toBe(0);
  expect(await asksBeforeClose(page)).toBe(false);
});

test('konto bez PRO: „Jednostki lab.” nie łączą się z serwerem, nie ma śladu, ostrzeżenia ani nowego okna', async ({ page, context }, info) => {
  const { id, net } = await workComputer(page, context, info);
  const requests = [];
  page.on('request', request => {
    const address = new URL(request.url());
    if (net.ended && /vilda-sync|vildasync/.test(address.host) && request.frame().url().includes('przelicznik-jednostek')) requests.push(address.pathname.replace(/slots\/[^/]+/, 'slots/…'));
  });
  await endPlan(page, net);
  // Po wygaśnięciu PRO aplikacja raz pokazuje o tym ekran.
  await page.getByRole('button', { name: 'Rozumiem, przejdź dalej' }).click();
  const lab = await openTool(page, 'lab', 'Jednostki laboratoryjne', false);
  await lab.locator('body').click({ position: { x: 5, y: 5 } });
  expect(await saveNote(lab, id)).toBe(true);
  await page.waitForTimeout(6000);
  expect(requests).toEqual([]);
  expect(await lab.evaluate(() => [Boolean(window.VildaSync), window.VildaSession.hasUnsentChanges(), window.VildaProAccess.hasAccess()])).toEqual([false, false, false]);
  expect(await page.evaluate(() => Object.keys(sessionStorage).filter(key => key.startsWith('vilda-session-unsent')))).toEqual([]);
  expect(await asksBeforeClose(page)).toBe(false);
  await shellFrame(page).then(readyForPatient);
  await signOutNow(page);
  await expectSignedOut(page);
});

test('samodzielne „Jednostki lab.” bez zalogowania: logowanie z serwera nie rusza, tak jak dotąd', async ({ page, context }, info) => {
  await server(context, info);
  const requests = []; page.on('request', request => { if (/vilda-sync|vildasync/.test(new URL(request.url()).host)) requests.push(request.url()); });
  await page.goto('/przelicznik-jednostek.html', { waitUntil: 'load' });
  await page.evaluate(() => window.VildaSession.ensureAuthLoaded());
  for (const options of [{}, { ephemeral: true }])
    expect(await page.evaluate(choice => window.VildaVault.initiateQRLogin(choice).then(() => 'kod', () => 'błąd sieci'), options)).toBe('błąd sieci');
  expect(requests).toEqual([]);
});

// Przekazanie logowania kodem QR między dwiema przeglądarkami (tylko trasy /v3/transfer).
function qrRelay() {
  const token = 'A'.repeat(43), state = {};
  return async route => {
    const request = route.request(), method = request.method(), headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    if (method === 'OPTIONS') return route.fulfill({ status: 204, headers });
    let json = { ok: true, payloadVersion: 3 };
    if (method === 'POST') { state.request = request.postDataJSON(); state.expiresAt = Date.now() + 120_000; json = { transferToken: token, expiresAt: state.expiresAt, payloadVersion: 3 }; }
    else if (method === 'PUT') state.delivery = request.postDataJSON();
    else json = state.delivery ? { status: 'ready', payloadVersion: 3, expiresAt: state.expiresAt, encryptedPayload: state.delivery, accountLabel: state.delivery.accountLabel }
      : { status: 'pending', ...state.request, expiresAt: state.expiresAt };
    return route.fulfill({ json, headers });
  };
}

test('„Zaloguj jednorazowo” na obcym komputerze: zapis wychodzi sam, a ostatni przed wylogowaniem też dociera na komputer lekarza', async ({ page, context, browser }, info) => {
  const net = await server(context, info), relay = qrRelay();
  const other = await browser.newContext({ baseURL: info.project.use.baseURL, serviceWorkers: 'block' });
  try {
    await net.join(other);
    for (const target of [context, other]) await target.route('**/v3/transfer**', relay);
    // Komputer lekarza: konto z jednym pacjentem, wysłane na serwer.
    const own = await createFictionalAccount(page, { shell: false, pro: true });
    const id = await own.evaluate(async () => {
      localStorage.setItem('vilda-sync-enabled-v1', 'true');
      const { patientId } = await window.VildaVault.savePatient({ name: 'Zmyslona Ola', user: { lastName: 'Zmyslona', firstName: 'Ola', sex: 'F', age: 9, height: 130, weight: 26 } }, { dedup: false });
      await window.VildaSync.syncPush();
      return patientId;
    });
    // Obcy komputer: prawdziwe logowanie jednorazowe. Nikt nie włącza tu synchronizacji.
    const guest = await other.newPage();
    await guest.goto('/app.html#/start', { waitUntil: 'load' });
    await guest.waitForFunction(() => Boolean(window.VildaVault && window.VildaSync));
    const code = await guest.evaluate(() => window.VildaVault.initiateQRLogin({ ephemeral: true }));
    await own.evaluate(([qr, password]) => window.VildaVault.approveQRLogin(qr, password, 'temporary-session'), [code.qrData, PASSWORD]);
    await guest.evaluate(async token => {
      const answer = await window.VildaVault.pollQRLoginStatus(token);
      await window.VildaVault.completeQRLoginEphemeral(token, answer.encryptedPayload, answer.label);
    }, code.transferToken);
    expect(await guest.evaluate(() => [window.VildaVault.isEphemeralMode(), localStorage.getItem('vilda-sync-enabled-v1')])).toEqual([true, null]);
    const pane = await shellFrame(guest);
    await pane.waitForFunction(() => window.VildaVault?.isUnlocked() && window.VildaAuthUI?.isBootReady());
    await expect.poll(() => pane.evaluate(async () => { await window.VildaSync.syncPull(); return (await window.VildaVault.listPatients()).length; }).catch(() => null), { timeout: 30_000 }).toBe(1);
    await pane.waitForFunction(() => window.VildaProAccess.hasAccess());
    const onServer = () => own.evaluate(async patientId => { await window.VildaSync.syncPull(); return (await window.VildaVault.listPatientNotesForPatient(patientId)).length; }, id).catch(() => null);
    expect(await saveNote(pane, id)).toBe(true);
    await expect.poll(onServer, { timeout: 30_000 }).toBe(1);
    expect(await saveNote(pane, id)).toBe(true);
    await guest.evaluate(() => [...document.querySelectorAll('button.chrome-menu-logout')].find(node => node.getClientRects().length).click());
    await expect.poll(() => guest.evaluate(() => window.VildaVault?.isUnlocked() === true).catch(() => null), { timeout: 30_000 }).toBe(false);
    await expect.poll(onServer).toBe(2);
  } finally { await other.close(); }
});
